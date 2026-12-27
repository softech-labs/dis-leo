// Deux Léo ouverts en même temps (double-clic, ancienne fenêtre) : l'un lit pendant que l'autre écrit.
// Windows refuse alors un instant de remplacer le fichier (EPERM) ; Linux et macOS, jamais. La CI Windows essaie donc pour de vrai.
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { spawn } from 'node:child_process';
import { mkdtempSync, mkdirSync, readFileSync, readdirSync } from 'node:fs';
import { join, sep } from 'node:path';
import { tmpdir } from 'node:os';
import { fileURLToPath } from 'node:url';

const ETAT = join(mkdtempSync(join(tmpdir(), 'leo-deux-')), 'etat');
process.env.DISLEO_DIR = ETAT; mkdirSync(ETAT, { recursive: true });
const S = await import('../src/sessions.mjs'), A = await import('../src/artefacts.mjs'), St = await import('../src/store.mjs'), B = await import('../src/bureau.mjs');

// L'autre Léo : il relit sans arrêt les fichiers donnés, et s'arrête tout seul quand ce test ferme son entrée.
const LECTEUR = `const { readFileSync } = require('node:fs'); let fini = false; process.stdin.on('end', () => { fini = true; }).resume();
const tour = () => { for (let i = 0; i < 200; i++) for (const f of process.argv.slice(1)) try { readFileSync(f); } catch {} if (!fini) setImmediate(tour); }; tour(); console.log('pret');`;
async function pendantQuUnAutreLit(fichiers, faire) {
  const p = spawn(process.execPath, ['-e', LECTEUR, ...fichiers], { stdio: ['pipe', 'pipe', 'inherit'], windowsHide: true });
  const fin = new Promise(ok => p.on('close', ok));
  await new Promise((ok, ko) => { p.stdout.once('data', ok); p.once('error', ko); p.once('close', () => ko(new Error('le lecteur s’est arrêté'))); });
  try { faire(); } finally { p.stdin.end(); await fin; }
}

test('un autre Léo lit mes fichiers : discussions, documents, réglages et journal s’écrivent quand même, sans rien perdre', async () => {
  const s = S.creer().id, a = A.creer({ contenu: '# Essai', session: s }).id, dans = (...x) => join(ETAT, ...x);
  St.ecrireJson('essai.json', { n: 0 }); B.noter({ qui: 'leo', quoi: 'mission-debut', texte: 'début' });
  const fichiers = [dans('sessions', `${s}.json`), dans('sessions', 'index.json'), dans('artefacts', `${a}.json`), dans('essai.json')];
  for (const f of fichiers) readFileSync(f); // les bons noms : sinon l'autre Léo ne lirait rien et l'essai ne prouverait rien
  await pendantQuUnAutreLit(fichiers, () => {
    for (let n = 1; n <= 40; n++) { S.renommer(s, `Titre ${n}`); A.renommer(a, `Document ${n}`); St.ecrireJson('essai.json', { n }); }
  });
  assert.equal(S.lireSession(s).titre, 'Titre 40'); assert.equal(A.lire(a).titre, 'Document 40'); assert.deepEqual(St.lireJson('essai.json', null), { n: 40 });
  assert.deepEqual([ETAT, dans('sessions'), dans('artefacts')].flatMap(d => readdirSync(d)).filter(n => n.endsWith('.tmp')), [], 'aucun fichier provisoire oublié');
});

test('aucun fichier de Léo n’est remplacé par renameSync seul (il échoue sous Windows quand un autre lit : PR n° 37 et 44)', () => {
  // (annuler.mjs déplace TES fichiers, avec ses propres messages.) store.mjs : remplacer() lui-même, et l'ancien dossier renommé une fois. nettoyage.mjs : il s'arrête exprès si un autre Léo touche au fichier.
  const permis = ['store.mjs', 'nettoyage.mjs'], src = fileURLToPath(new URL('../src', import.meta.url)), trouves = [];
  for (const f of readdirSync(src, { recursive: true }).map(String).filter(n => n.endsWith('.mjs') && !n.split(sep).includes('tiers'))) {
    if (!permis.includes(f) && /\brenameSync\s*\(/.test(readFileSync(join(src, f), 'utf8'))) trouves.push(f);
  }
  assert.deepEqual(trouves, [], 'utilise remplacer (src/store.mjs)');
});
