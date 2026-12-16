"""第三步：把 lines/<id>.wav 按时间排进原配乐（music.m4a），人声出现时配乐自动压低，
封装回 public/assets/opening/tide.mp4（视频流直接复制），并打印 opening.js 用的字幕时间表。

用法：python mix.py   （需要 ffmpeg）
"""
import json, pathlib, subprocess, tempfile
import numpy as np, soundfile as sf
from cast import LINES

HERE = pathlib.Path(__file__).parent
ROOT = HERE.parent.parent
VIDEO = ROOT / 'public/assets/opening/tide.mp4'
SR = 24000
GAP = 0.15        # 同一角色/相邻两句之间至少留的空隙
MAX_TEMPO = 1.12  # 超出窗口时最多加速这么多（atempo，不变调）
TAIL = 0.35       # 字幕在人声结束后多留的时间
VOICE_RMS = -20.0 # 每句人声的统一响度（dBFS RMS）


def dur(p):
    return sf.info(p).duration


tmp = pathlib.Path(tempfile.mkdtemp())
placed, cursor = [], 0.0
for i, (lid, role, text, start, end) in enumerate(LINES):
    src = HERE / 'lines' / f'{lid}.wav'
    d = dur(src)
    t0 = max(start, cursor)
    next_start = LINES[i + 1][3] if i + 1 < len(LINES) else end
    room = max(end, next_start) - t0
    tempo = min(MAX_TEMPO, d / room) if d > room else 1.0
    out = tmp / f'{lid}.wav'
    subprocess.run(['ffmpeg', '-v', 'error', '-y', '-i', src, '-af', f'atempo={tempo:.4f}', '-ar', '44100', '-ac', '2', out], check=True)
    d = dur(out)
    placed.append((lid, text, t0, d, out, tempo))
    cursor = t0 + d + GAP

# 人声轨：各句按起点叠到 26 秒的静音上
voice = np.zeros((int(26.1 * 44100), 2), dtype='float32')
for lid, text, t0, d, out, tempo in placed:
    a, _ = sf.read(out, dtype='float32')
    a *= 10 ** (VOICE_RMS / 20) / np.sqrt((a ** 2).mean())  # 每句统一响度（旁白本身偏轻）
    s = int(t0 * 44100)
    voice[s:s + len(a)] += a[: len(voice) - s]
sf.write(tmp / 'voice.wav', voice, 44100)

# 混音：配乐 MUSIC_GAIN 打底，人声轻压缩（VOICE_FX）后经 sidechain 把配乐再压低（DUCK）；结尾限幅
MUSIC_GAIN = '-6dB'
VOICE_FX = 'acompressor=threshold=-20dB:ratio=3:attack=5:release=120:makeup=2'
DUCK = 'sidechaincompress=threshold=0.025:ratio=4:attack=30:release=500'
graph = (f'[1:a]{VOICE_FX},asplit=2[v][sc];[0:a]volume={MUSIC_GAIN}[m];[m][sc]{DUCK}[md];'
         '[md][v]amix=inputs=2:duration=first:normalize=0,alimiter=limit=0.93[out]')
stems = {  # 自检用分轨：处理后的人声 / 被压低的配乐
    'voice': f'[1:a]{VOICE_FX}[out]',
    'music': f'[1:a]{VOICE_FX}[sc];[0:a]volume={MUSIC_GAIN}[m];[m][sc]{DUCK}[out]',
}


def render(g, dst, *extra):
    subprocess.run(['ffmpeg', '-v', 'error', '-y', '-i', HERE / 'music.m4a', '-i', tmp / 'voice.wav',
                    '-filter_complex', g, '-map', '[out]', *extra, dst], check=True)


mixed = tmp / 'mixed.m4a'
render(graph, mixed, '-c:a', 'aac', '-b:a', '160k')

# 自检：每句期间人声比配乐高多少（对白清晰一般要 ≥ 8 dB）
for name, g in stems.items():
    render(g, tmp / f'{name}_stem.wav', '-ac', '1', '-ar', '16000')
vs, _ = sf.read(tmp / 'voice_stem.wav')
ms, _ = sf.read(tmp / 'music_stem.wav')
rms = lambda a: 20 * np.log10(np.sqrt((a ** 2).mean()) + 1e-9)
for lid, text, t0, d, out, tempo in placed:
    s, e = int(t0 * 16000), int((t0 + d) * 16000)
    print(f'{lid} 人声 {rms(vs[s:e]):6.1f} dB / 配乐 {rms(ms[s:e]):6.1f} dB  差 {rms(vs[s:e]) - rms(ms[s:e]):+.1f} dB')

outv = tmp / 'tide.mp4'
subprocess.run(['ffmpeg', '-v', 'error', '-y', '-i', VIDEO, '-i', mixed, '-map', '0:v', '-map', '1:a',
                '-c:v', 'copy', '-c:a', 'copy', '-movflags', '+faststart', outv], check=True)
outv.replace(VIDEO)

caps = []
for i, (lid, text, t0, d, out, tempo) in enumerate(placed):
    nxt = placed[i + 1][2] if i + 1 < len(placed) else 99
    role = LINES[i][1]
    shown = text if role == 'narrator' else f'「{text}」'
    caps.append([round(t0 - 0.1, 2), round(min(t0 + d + TAIL, nxt - 0.1), 2), shown])
    print(f'{lid} {t0:5.2f}–{t0 + d:5.2f}s tempo={tempo:.3f} {text}')
print(json.dumps(caps, ensure_ascii=False))
