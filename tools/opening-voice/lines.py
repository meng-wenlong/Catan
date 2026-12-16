"""第二步：用 Qwen3-TTS Base 克隆每个角色的定妆音，生成全部台词并自动挑选。

用法：python lines.py [每句候选数=4] [台词id ...]
- refs/<角色>.wav 是选定的定妆音（没有时从 refs/<角色>_<k>.wav 里按识别准确度自动挑一个）。
- 每句生成若干候选 → 去首尾静音 → Whisper 识别（错字率）+ 与定妆音的声纹相似度 + 时长是否塞得进窗口，
  综合打分选最优，写到 lines/<id>.wav，打分表写到 lines/report.txt。
"""
import sys, pathlib, difflib, re
import numpy as np, soundfile as sf, mlx.core as mx
from cast import CAST, LINES

HERE = pathlib.Path(__file__).parent
REFS, OUT = HERE / 'refs', HERE / 'lines'
OUT.mkdir(exist_ok=True)
SR = 24000
takes = int(sys.argv[1]) if len(sys.argv) > 1 else 4
only = set(sys.argv[2:])

PUNCT = re.compile(r'[\s，。！？、…,.!?「」"“”：:；;~～-]')
T2S = str.maketrans('島見圍頭點讓鋪約幣門們還來誰醒標進漲帆騎', '岛见围头点让铺约币门们还来谁醒标进涨帆骑')


def norm(s):
    return PUNCT.sub('', s).translate(T2S)


def cer(ref, hyp):
    # 按拼音（不带声调）比较：Whisper 常把同音字写错（沿河而居→言和而聚），那不算念错
    from pypinyin import lazy_pinyin
    py = lambda s: lazy_pinyin(norm(s))
    return 1 - difflib.SequenceMatcher(None, py(ref), py(hyp)).ratio()


def trim(a, thr_db=-42, pad=0.04):
    """去掉首尾静音（按 10ms 帧能量），各留 40ms。"""
    hop = SR // 100
    frames = a[: len(a) // hop * hop].reshape(-1, hop)
    db = 20 * np.log10(np.sqrt((frames ** 2).mean(1)) + 1e-9)
    loud = np.where(db > db.max() + thr_db)[0]
    if not len(loud):
        return a
    s = max(0, loud[0] * hop - int(pad * SR))
    e = min(len(a), (loud[-1] + 1) * hop + int(pad * SR))
    return a[s:e]


def load(p):
    a, sr = sf.read(p, dtype='float32')
    assert sr == SR, (p, sr)
    return a if a.ndim == 1 else a.mean(1)


from mlx_audio.stt.utils import load_model as load_stt
from mlx_audio.tts.utils import load_model as load_tts

asr = load_stt('mlx-community/whisper-large-v3-turbo')
if getattr(asr, '_processor', None) is None:  # MLX 仓库不带分词器，取官方仓库的（几 MB）
    from transformers import WhisperProcessor
    asr._processor = WhisperProcessor.from_pretrained('openai/whisper-large-v3-turbo')


def transcribe(a):
    return asr.generate(a, language='zh', initial_prompt='以下是普通话的句子。').text


# 1) 定妆音：没选定的话按识别准确度挑
for role, c in CAST.items():
    chosen = REFS / f'{role}.wav'
    if chosen.exists():
        continue
    cands = sorted(REFS.glob(f'{role}_*.wav'))
    # 识别准确的候选里挑语速最快的（片中台词窗口都很紧，参考音的语速会被克隆继承）
    scored = []
    for p in cands:
        a = trim(load(p))
        scored.append((cer(c['ref'], transcribe(a)), len(a) / SR, p))
    ok = min(s[0] for s in scored) + 0.05
    best = min((s for s in scored if s[0] <= ok), key=lambda s: s[1])[2]
    sf.write(chosen, trim(load(best)), SR)
    print('ref', role, '<-', best.name, [f'{p.stem}:cer={e:.2f},{d:.1f}s' for e, d, p in scored], flush=True)

tts = load_tts('mlx-community/Qwen3-TTS-12Hz-1.7B-Base-bf16')


def embed(a):
    e = np.array(tts.extract_speaker_embedding(mx.array(a), sr=SR)).reshape(-1)
    return e / np.linalg.norm(e)


ref_emb = {role: embed(load(REFS / f'{role}.wav')) for role in CAST}

report = []
for lid, role, text, start, end in LINES:
    if only and lid not in only:
        continue
    window = end - start
    cands = []
    for k in range(takes):
        mx.random.seed(2000 + k)
        res = list(tts.generate(text=text, ref_audio=str(REFS / f'{role}.wav'),
                                ref_text=CAST[role]['ref'], lang_code='chinese'))
        a = trim(np.concatenate([np.array(r.audio) for r in res]).astype('float32'))
        hyp = transcribe(a)
        e, sim, dur = cer(text, hyp), float(embed(a) @ ref_emb[role]), len(a) / SR
        over = max(0.0, dur - window)  # 超出窗口的秒数（混音时最多可加速 ~12%）
        score = e * 3 + (1 - sim) + over * 0.6
        cands.append((score, k, a, hyp, e, sim, dur))
        sf.write(OUT / f'{lid}_take{k}.wav', a, SR)
        print(f'{lid} take{k} cer={e:.2f} sim={sim:.3f} dur={dur:.2f}/{window:.2f} 「{hyp}」', flush=True)
    best = min(cands, key=lambda c: c[0])
    sf.write(OUT / f'{lid}.wav', best[2], SR)
    report.append(f'{lid} {CAST[role]["name"]} take{best[1]} cer={best[4]:.2f} sim={best[5]:.3f} '
                  f'dur={best[6]:.2f}/{window:.2f} 「{best[3]}」')
    print('>>', report[-1], flush=True)

# 打分表按台词 id 合并（只重做部分台词时保留其余行）
rp = OUT / 'report.txt'
rows = {r.split()[0]: r for r in (rp.read_text().splitlines() if rp.exists() else []) if r.strip()}
rows.update({r.split()[0]: r for r in report})
rp.write_text('\n'.join(rows[k] for k in sorted(rows)) + '\n')
