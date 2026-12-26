import { spawnSync } from 'node:child_process';
import { mkdirSync, writeFileSync, readFileSync, existsSync, statSync } from 'node:fs'; import { join } from 'node:path'; import { tmpdir } from 'node:os';
const d = join(tmpdir(), 'Léo é essai voix'); mkdirSync(d, { recursive: true }); mkdirSync('sorties', { recursive: true });
const prendre = async (u, f) => { const r = await fetch(u); const b = Buffer.from(await r.arrayBuffer()); writeFileSync(join(d, f), b); return b; };
await prendre('https://github.com/rhasspy/piper/releases/download/2023.11.14-2/piper_windows_amd64.zip', 'p.zip'); spawnSync('tar', ['-xf', 'p.zip'], { cwd: d });
const H = 'https://huggingface.co/rhasspy/piper-voices/resolve/main/fr/fr_FR/';
for (const v of ['siwis/medium/fr_FR-siwis-medium', 'gilles/medium/fr_FR-gilles-medium', 'upmc/medium/fr_FR-upmc-medium']) {
  const n = v.split('/').pop(); await prendre(H + v + '.onnx', n + '.onnx'); const j = JSON.parse(await prendre(H + v + '.onnx.json', n + '.origine.json'));
  j.phoneme_id_map = Object.fromEntries(Object.entries(j.phoneme_id_map).filter(([k]) => [...k].length === 1)); delete j.phoneme_counts; delete j.vowel_clusters; writeFileSync(join(d, n + '.onnx.json'), JSON.stringify(j));
  for (let spk = 0; spk < j.num_speakers; spk++) {
  const lignes = ["L’intelligence artificielle, c’est un programme qui apprend avec des exemples. Le bon vin blanc.", "Où est-ce qu’on la trouve ? Dans ton téléphone, à l’hôpital, même au cinéma !"].map((text, i) => JSON.stringify({ text, speaker_id: spk, output_file: `${n}-${spk}-${i}.wav` })).join('\n') + '\n';
  const t0 = Date.now(), r = spawnSync(join(d, 'piper', 'piper.exe'), ['--model', n + '.onnx', '--espeak_data', join('piper', 'espeak-ng-data'), '--json-input'], { cwd: d, input: lignes, timeout: 60000 });
  console.log(n, spk, 'code', r.status, 'ms', Date.now() - t0, String(r.stderr).slice(-700));
  for (const i of [0, 1]) { const f = join(d, `${n}-${spk}-${i}.wav`); if (existsSync(f)) { writeFileSync(join('sorties', `${n}-${spk}-${i}.wav`), readFileSync(f)); console.log('  wav', i, statSync(f).size); } }
} }
