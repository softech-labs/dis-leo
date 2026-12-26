import { spawn, execFileSync, spawnSync } from 'node:child_process'; import { createHash } from 'node:crypto';
import { mkdirSync, writeFileSync, readFileSync, existsSync, statSync, readdirSync } from 'node:fs'; import { join } from 'node:path'; import { tmpdir } from 'node:os'; import http from 'node:http';
const d = join(tmpdir(), 'Léo é essai voix'); mkdirSync(d, { recursive: true }); mkdirSync('sorties', { recursive: true });
const sha = b => createHash('sha256').update(b).digest('hex');
const prendre = async (u, f) => { const r = await fetch(u); console.log(r.status, u, r.url.split('?')[0].slice(0, 80), r.headers.get('content-length')); if (!r.ok) return false; const b = Buffer.from(await r.arrayBuffer()); writeFileSync(join(d, f), b); console.log('  sha256', sha(b), b.length); return true; };
await prendre('https://github.com/rhasspy/piper/releases/download/2023.11.14-2/piper_windows_amd64.zip', 'p.zip');
console.log(spawnSync('tar', ['-xf', 'p.zip'], { cwd: d }).status, readdirSync(d));
const H = 'https://huggingface.co/rhasspy/piper-voices/resolve/main/fr/fr_FR/';
for (const v of ['siwis/medium/fr_FR-siwis-medium', 'gilles/medium/fr_FR-gilles-medium', 'tom/medium/fr_FR-tom-medium', 'upmc/medium/fr_FR-upmc-medium']) {
  const n = v.split('/').pop(); const ok = await prendre(H + v + '.onnx', n + '.onnx') && await prendre(H + v + '.onnx.json', n + '.onnx.json');
  await prendre(H + v.split('/').slice(0, 2).join('/') + '/MODEL_CARD', n + '.card') && console.log(readFileSync(join(d, n + '.card'), 'utf8'));
  if (!ok) continue;
  const t0 = Date.now();
  const lignes = ["L’intelligence artificielle, c’est un programme qui apprend avec des exemples.", "Où est-ce qu’on la trouve ? Dans ton téléphone, à l’hôpital, même au cinéma !"].map((text, i) => JSON.stringify({ text, output_file: `${n}-${i}.wav` })).join('\n') + '\n';
  const r = spawnSync(join(d, 'piper', 'piper.exe'), ['--model', n + '.onnx', '--espeak_data', join('piper', 'espeak-ng-data'), '--json-input', '-q'], { cwd: d, input: lignes, timeout: 60000 });
  console.log(n, 'code', r.status, r.signal, 'ms', Date.now() - t0, String(r.stderr).slice(0, 600));
  for (const i of [0, 1]) { const f = join(d, `${n}-${i}.wav`); if (existsSync(f)) { writeFileSync(join('sorties', `${n}-${i}.wav`), readFileSync(f)); console.log('  wav', i, statSync(f).size); } }
}
// WebCodecs dans Chrome et Edge
const navs = ['C:/Program Files/Google/Chrome/Application/chrome.exe', 'C:/Program Files (x86)/Microsoft/Edge/Application/msedge.exe', 'C:/Program Files/Mozilla Firefox/firefox.exe'].filter(existsSync); console.log(navs);
const s = http.createServer((q, r) => { if (q.method === 'POST') { let b = ''; q.on('data', c => b += c); q.on('end', () => { console.log('codecs', b); r.end('ok'); }); return; } r.setHeader('content-type', 'text/html'); r.end(`<script>(async()=>{const o={ua:navigator.userAgent};for(const c of ['avc1.42001f','avc1.640028','vp09.00.10.08'])o[c]=(await VideoEncoder.isConfigSupported({codec:c,width:1280,height:720,bitrate:3e6}).catch(e=>({supported:String(e)}))).supported;for(const c of ['mp4a.40.2','opus'])o[c]=(await AudioEncoder.isConfigSupported({codec:c,sampleRate:48000,numberOfChannels:1,bitrate:96000}).catch(e=>({supported:String(e)}))).supported;await fetch('/',{method:'POST',body:JSON.stringify(o)})})()</script>`); }).listen(8123, '127.0.0.1');
for (const n of navs) { const ff = /firefox/.test(n); const p = spawn(n, ff ? ['--headless', '--no-remote', '-profile', (mkdirSync(join(d, 'ff'), { recursive: true }), join(d, 'ff')), 'http://127.0.0.1:8123/'] : ['--headless=new', '--no-first-run', '--user-data-dir=' + join(d, 'prof' + navs.indexOf(n)), 'http://127.0.0.1:8123/'], { stdio: 'ignore' }); await new Promise(o => setTimeout(o, 12000)); try { execFileSync('taskkill', ['/PID', String(p.pid), '/T', '/F'], { stdio: 'ignore' }); } catch {} }
s.close(); process.exit(0);
