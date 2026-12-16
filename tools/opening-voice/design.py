"""第一步：用 VoiceDesign 为每个角色生成定妆参考音 refs/<角色>_<k>.wav（每人若干候选）。"""
import sys, pathlib
import numpy as np, soundfile as sf, mlx.core as mx
from mlx_audio.tts.utils import load_model
from cast import CAST

out = pathlib.Path(__file__).parent / 'refs'
out.mkdir(exist_ok=True)
takes = int(sys.argv[1]) if len(sys.argv) > 1 else 3
only = sys.argv[2:] or list(CAST)
model = load_model('mlx-community/Qwen3-TTS-12Hz-1.7B-VoiceDesign-bf16')
for role in only:
    c = CAST[role]
    for k in range(takes):
        mx.random.seed(1000 + k)
        res = list(model.generate(text=c['ref'], instruct=c['design'], lang_code='chinese'))
        audio = np.concatenate([np.array(r.audio) for r in res])
        sf.write(out / f'{role}_{k}.wav', audio, model.sample_rate)
        print(role, k, f'{len(audio) / model.sample_rate:.2f}s', flush=True)
