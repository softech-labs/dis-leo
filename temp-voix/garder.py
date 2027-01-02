# Garde la prise la plus fidèle de chaque phrase, pour chaque voix essayée
import json,glob,wave,re,unicodedata,subprocess,os,numpy as np
T={x['id']:x for x in json.load(open('temp-voix/toutes.json'))}; G={}
for d in ('ancien','nouveau'):
    ec={}
    for f in glob.glob(f'{d}/*/ecoute-*.json'): ec.update(json.load(open(f)))
    for f in glob.glob(f'{d}/*/*.wav'):
        n=os.path.basename(f)[:-4]; p=n.split('-'); i=p[0]
        if i not in T or (d=='ancien')==T[i]['neuf']: continue
        G.setdefault((i,p[1] if d=='nouveau' else 'base'),[]).append((n,f,ec[n]))
def norm(s):
    s=s.lower().replace('’',"'").replace('œ','oe'); s=''.join(c for c in unicodedata.normalize('NFD',s) if unicodedata.category(c)!='Mn'); s=re.sub(r"(\d)[ .\u202f\u00a0](?=\d{3})",r"\1",s); return re.sub(r"[^a-z0-9% ]+",' ',s).split()
def dist(a,b):
    d=list(range(len(b)+1))
    for i,x in enumerate(a,1):
        p=d[0]; d[0]=i
        for j,y in enumerate(b,1): p,d[j]=d[j],min(d[j]+1,d[j-1]+1,p+(x!=y))
    return d[-1]
os.makedirs('temp-voix/sons',exist_ok=True); out={}
for (i,v),l0 in G.items():
    l=[]
    for n,f,e in l0:
        w=wave.open(f); a=np.frombuffer(w.readframes(w.getnframes()),np.int16)/32768; act=np.where(abs(a)>.012)[0]
        if len(act)<2: continue
        r=len(T[i]['v'])/((act[-1]-act[0])/w.getframerate()); dit=norm(''.join(z[0] for z in e)); l.append((min(dist(norm(T[i]['v']),dit),dist(norm(T[i]['t']),dit)),abs(r-14.5),n,f,r,e))
    if not l: continue
    l.sort(key=lambda z:z[:3]); e,_,n,f,r,m=l[0]; out[f'{i}@{v}']={'prise':n,'ecarts':e,'debit':round(r,1),'mots':m,'tous':[z[0] for z in l]}
    subprocess.run(['ffmpeg','-v','error','-y','-i',f,'-c:a','libopus','-b:a','96k',f"temp-voix/sons/{i}@{v}.opus"],check=True)
json.dump(out,open('temp-voix/sons/ecoute.json','w'),ensure_ascii=False); print(len(out))
