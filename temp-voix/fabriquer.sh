set -euo pipefail
B=https://huggingface.co/kyutai/pocket-tts-without-voice-cloning/resolve/0fc18535ef60b43603130f82832a2b6dbbe6b04b/languages/french
mkdir -p t s && cd t
curl -fsSL -o p.tgz https://github.com/kyutai-labs/pocket-tts/releases/download/v4.0.1/pocket-tts-3.3.0-x86_64-unknown-linux-gnu.tar.gz
echo "9abff0aa138a804e44052952d8c3bdaae247fb267ca8f4b83fe178897d1a0559  p.tgz" | sha256sum -c
tar xzf p.tgz --strip-components=1
curl -fsSL -o modele.safetensors $B/model.safetensors
echo "56366cfed6c25bfcd3bf4c61e66e06efaf52e78a5d06e1dcade1c588495bc699  modele.safetensors" | sha256sum -c
curl -fsSL -o tokenizer.json $B/tokenizer.json
for v in giovanni estelle daan michael charles jane mary fantine; do curl -fsSL -o $v.safetensors $B/embeddings/$v.safetensors || { rm -f $v.safetensors; echo "pas de voix $v"; }; done
cp ../temp-voix/reglages.yaml reglages.yaml
python3 - <<'P'
import json,subprocess,os
from concurrent.futures import ThreadPoolExecutor
m=int(os.environ['MORCEAU']); l=json.load(open('../temp-voix/phrases.json'))[m::4]
def f(a):
    x,k=a; subprocess.run(['./pocket-tts','generate','-q','--config','reglages.yaml','--voice',x['voix']+'.safetensors','--text','-','--output-path',f"../s/{x['id']}-{x['voix']}-{k}.wav"],input=x['v'].encode(),check=True)
with ThreadPoolExecutor(3) as e: list(e.map(f,[(x,k) for x in l if os.path.exists(x['voix']+'.safetensors') for k in range(4)]))
P
cd ..
python3 -m venv e && e/bin/pip install -q faster-whisper
e/bin/python - <<'P'
import json,glob,wave,os,numpy as np
from faster_whisper import WhisperModel
m=WhisperModel('large-v3-turbo',device='cpu',compute_type='int8'); r={}
for f in sorted(glob.glob('s/*.wav')):
    w=wave.open(f); a=np.frombuffer(w.readframes(w.getnframes()),dtype=np.int16).astype(np.float32)/32768; n=int(len(a)*16000/w.getframerate()); a=np.interp(np.linspace(0,len(a)-1,n),np.arange(len(a)),a).astype(np.float32)
    seg,_=m.transcribe(a,language='fr',beam_size=1,word_timestamps=True)
    l=[(x.word,round(float(x.start),2),round(float(x.end),2)) for g in seg for x in g.words]; r[f[2:-4]]=l; print(f,''.join(z[0] for z in l),flush=True)
json.dump(r,open(f"s/ecoute-{os.environ['MORCEAU']}.json",'w'),ensure_ascii=False)
P
