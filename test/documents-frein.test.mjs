// Arrêter une lecture ne ferme jamais Léo. Sans le frein, Node tombe en entier quand un fil est arrêté pendant qu'il prépare une
// décompression (29 déc. 2026, tests Windows de main). L'essai se fait dans un autre programme : une chute se voit à son code de sortie.
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { spawn } from 'node:child_process';
import { fileURLToPath } from 'node:url';
import { Worker } from 'node:worker_threads';
import { creerFrein, arreter } from '../src/documents/frein.mjs';

const FREIN = new URL('../src/documents/frein.mjs', import.meta.url).href;
const enFil = suite => new URL('data:text/javascript,' + encodeURIComponent(`import { workerData, parentPort } from 'node:worker_threads'; import * as Z from 'node:zlib'; import { poserFrein } from ${JSON.stringify(FREIN)}; poserFrein(workerData); const { deflateRawSync, inflateRawSync } = (await import('node:module')).createRequire(${JSON.stringify(fileURLToPath(import.meta.url))})('node:zlib'); ${suite}`));

test('Des centaines d’arrêts en pleine décompression : le programme reste vivant', async () => {
  const fil = enFil("const z = deflateRawSync(Buffer.alloc(20)); parentPort.postMessage(1); for (;;) { inflateRawSync(z); new DecompressionStream('deflate-raw'); }").href;
  const code = `import { Worker } from 'node:worker_threads'; import { creerFrein, arreter } from ${JSON.stringify(FREIN)};
    const fin = Date.now() + 4000; let n = 0;
    while (Date.now() < fin) { await Promise.all([1, 2, 3].map(() => new Promise((ok, ko) => { const f = creerFrein(), w = new Worker(new URL(${JSON.stringify(fil)}), { workerData: f }); w.on('error', ko); w.once('message', () => setTimeout(() => arreter(w, f).then(ok, ko), Math.random() * 8)); }))); n += 3; }
    console.log('vivant', n);`;
  const p = spawn(process.execPath, ['--input-type=module', '-e', code], { stdio: ['ignore', 'pipe', 'pipe'] }); let dit = '', err = '';
  p.stdout.on('data', x => { dit += x; }); p.stderr.on('data', x => { err += x; });
  const sortie = await new Promise(ok => p.on('close', ok)); assert.equal(sortie, 0, err.slice(0, 600)); assert.match(dit, /^vivant \d+/);
});
test('Une décompression sans fin est quand même arrêtée', async () => {
  const f = creerFrein(), w = new Worker(enFil("const gros = deflateRawSync(Buffer.alloc(300e6)); parentPort.postMessage(1); for (;;) inflateRawSync(gros);"), { workerData: f });
  await new Promise((ok, ko) => { w.on('error', ko); w.once('message', ok); }); await arreter(w, f, { patience: 100 }); assert.equal(w.threadId, -1);
});
