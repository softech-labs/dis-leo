set -euo pipefail
B=https://huggingface.co/kyutai/pocket-tts-without-voice-cloning/resolve/0fc18535ef60b43603130f82832a2b6dbbe6b04b/languages/french
mkdir -p t s && cd t
curl -fsSL -o p.tgz https://github.com/kyutai-labs/pocket-tts/releases/download/v4.0.1/pocket-tts-3.3.0-x86_64-unknown-linux-gnu.tar.gz
echo "9abff0aa138a804e44052952d8c3bdaae247fb267ca8f4b83fe178897d1a0559  p.tgz" | sha256sum -c
tar xzf p.tgz --strip-components=1
curl -fsSL -o modele.safetensors $B/model.safetensors
echo "56366cfed6c25bfcd3bf4c61e66e06efaf52e78a5d06e1dcade1c588495bc699  modele.safetensors" | sha256sum -c
curl -fsSL -o tokenizer.json $B/tokenizer.json
for v in giovanni estelle; do curl -fsSL -o $v.safetensors $B/embeddings/$v.safetensors; done
cp ../temp-voix/reglages.yaml reglages.yaml
python3 - <<'P'
import json,subprocess
for x in json.load(open('../temp-voix/phrases.json')):
    for k in range(4):
        subprocess.run(['./pocket-tts','generate','-q','--config','reglages.yaml','--voice',('estelle' if x['q']=='ines' else 'giovanni')+'.safetensors','--text','-','--output-path',f"../s/{x['id']}-{k}.wav"],input=x['v'].encode(),check=True)
P
cd ..
python3 -m venv e && e/bin/pip install -q faster-whisper
e/bin/python - <<'P'
import json,glob
from faster_whisper import WhisperModel
m=WhisperModel('large-v3-turbo',device='cpu',compute_type='int8'); r={}
for f in sorted(glob.glob('s/*.wav')):
    seg,_=m.transcribe(f,language='fr',beam_size=1,word_timestamps=True)
    w=[(x.word,round(x.start,2),round(x.end,2)) for g in seg for x in g.words]; r[f[2:-4]]=w; print(f,''.join(a[0] for a in w),flush=True)
json.dump(r,open('s/ecoute.json','w'),ensure_ascii=False)
P
