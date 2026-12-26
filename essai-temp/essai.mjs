import { spawnSync } from 'node:child_process';
import { mkdirSync, writeFileSync, readFileSync, existsSync, statSync } from 'node:fs'; import { join } from 'node:path'; import { tmpdir } from 'node:os';
const d = join(tmpdir(), 'Léo é essai voix'); mkdirSync(d, { recursive: true }); mkdirSync('sorties', { recursive: true });
const prendre = async (u, f) => { const r = await fetch(u); const b = Buffer.from(await r.arrayBuffer()); writeFileSync(join(d, f), b); return b; };
await prendre('https://github.com/rhasspy/piper/releases/download/2023.11.14-2/piper_windows_amd64.zip', 'p.zip'); spawnSync('tar', ['-xf', 'p.zip'], { cwd: d });
console.log(spawnSync('tar', ['--version']).stdout + '');
const H = 'https://huggingface.co/rhasspy/piper-voices/resolve/main/fr/fr_FR/';
// opset : lu dans la fin du fichier ONNX (champ 8 : opset_import)
for (const v of ['siwis/medium/fr_FR-siwis-medium', 'gilles/medium/fr_FR-gilles-medium']) {
  const n = v.split('/').pop(), m = await prendre(H + v + '.onnx', n + '.onnx'); const js = await prendre(H + v + '.onnx.json', n + '.onnx.json');
  const j = JSON.parse(js); console.log(n, 'tete', m.subarray(0, 24).toString('hex'), 'queue', m.subarray(-90).toString('hex'), JSON.stringify({ ...j, phoneme_id_map: Object.keys(j.phoneme_id_map).length }));
  const lignes = ["L’intelligence artificielle, c’est un programme qui apprend avec des exemples. Le bon vin blanc.", "Où est-ce qu’on la trouve ? Dans ton téléphone, à l’hôpital, même au cinéma !"].map((text, i) => JSON.stringify({ text, output_file: `${n}-${i}.wav` })).join('\n') + '\n';
  for (const ir of [0, 8]) {
    if (ir && m[0] === 8) { m[1] = ir; writeFileSync(join(d, n + '.onnx'), m); }
    const t0 = Date.now(), r = spawnSync(join(d, 'piper', 'piper.exe'), ['--model', n + '.onnx', '--espeak_data', join('piper', 'espeak-ng-data'), '--json-input', '--debug'], { cwd: d, input: lignes, timeout: 60000 });
    console.log(n, 'ir', ir, 'code', r.status, 'ms', Date.now() - t0, String(r.stderr).slice(-1500));
    for (const i of [0, 1]) { const f = join(d, `${n}-${i}.wav`); if (existsSync(f)) { writeFileSync(join('sorties', `${n}-${i}.wav`), readFileSync(f)); console.log('  wav', i, statSync(f).size); } }
  }
}
// L'autre voie : sherpa-onnx (Apache-2.0) avec la voix d'origine
await prendre('https://github.com/k2-fsa/sherpa-onnx/releases/download/v1.12.40/sherpa-onnx-v1.12.40-win-x64-shared-MT-Release.tar.bz2', 's.tbz'); const x = spawnSync('C:/Windows/System32/tar.exe', ['-xf', 's.tbz'], { cwd: d }); console.log('tar bz2', x.status, String(x.stderr).slice(0, 300));
const vi = n => { const o = []; do { o.push((n & 127) | (n > 127 ? 128 : 0)); n >>= 7; } while (n); return Buffer.from(o); }, ch = (k, b) => Buffer.concat([vi(k << 3 | 2), vi(b.length), b]);
for (const v of ['siwis', 'gilles']) {
  const n = `fr_FR-${v}-medium`, m = await prendre(`${H}${v}/medium/${n}.onnx`, 'x.onnx'), j = JSON.parse(readFileSync(join(d, n + '.onnx.json')));
  const meta = { model_type: 'vits', comment: 'piper', language: 'French', voice: j.espeak.voice, has_espeak: 1, n_speakers: j.num_speakers, sample_rate: j.audio.sample_rate };
  writeFileSync(join(d, n + '-s.onnx'), Buffer.concat([m, ...Object.entries(meta).map(([k, w]) => ch(14, Buffer.concat([ch(1, Buffer.from(k)), ch(2, Buffer.from(String(w)))])))]));
  writeFileSync(join(d, n + '-tokens.txt'), Object.entries(j.phoneme_id_map).map(([k, i]) => `${k} ${i[0]}`).join('\n') + '\n');
  const t0 = Date.now(), r = spawnSync(join(d, 'sherpa-onnx-v1.12.40-win-x64-shared-MT-Release', 'bin', 'sherpa-onnx-offline-tts.exe'), [`--vits-model=${n}-s.onnx`, `--vits-tokens=${n}-tokens.txt`, '--vits-data-dir=piper/espeak-ng-data', `--output-filename=${n}-sherpa.wav`, "L’intelligence artificielle, c’est un programme qui apprend avec des exemples. Le bon vin blanc."], { cwd: d, timeout: 60000 });
  console.log('sherpa', n, r.status, Date.now() - t0, String(r.stderr).slice(-900)); const f = join(d, n + '-sherpa.wav'); if (existsSync(f)) { writeFileSync(join('sorties', n + '-sherpa.wav'), readFileSync(f)); console.log('  wav', statSync(f).size); }
}
