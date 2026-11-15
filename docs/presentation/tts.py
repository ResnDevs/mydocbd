# Kokoro narration: python tts.py <voice> <speed> < jobs.tsv   (each line: outfile \t text)
import sys, warnings, numpy as np, soundfile as sf
warnings.filterwarnings('ignore')
from kokoro import KPipeline
voice, speed = sys.argv[1], float(sys.argv[2])
pipes = {}
for line in sys.stdin:
    out, text = line.rstrip('\n').split('\t', 1)
    lang = 'b' if voice.startswith('b') else 'a'
    pipe = pipes.setdefault(lang, KPipeline(lang_code=lang, repo_id='hexgrad/Kokoro-82M'))
    chunks = [a for _, _, a in pipe(text, voice=voice, speed=speed)]
    audio = np.concatenate([c.numpy() if hasattr(c, 'numpy') else c for c in chunks])
    sf.write(out, audio, 24000)
    print(out, f'{len(audio)/24000:.1f}s', flush=True)
