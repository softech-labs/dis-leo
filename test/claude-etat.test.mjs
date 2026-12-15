// Vérification de Claude Code : un « pas connecté » n'est jamais gardé en mémoire,
// et le tableau affiche la vraie raison.
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { mkdtempSync, writeFileSync, readFileSync, readdirSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';

process.env.MANDAT_DIR = mkdtempSync(join(tmpdir(), 'mandat-claude-etat-'));
const { etat, lireEtat, premiereLigne, modeleClaude } = await import('../src/claude-equipe.mjs');

// Faux « claude » : rend les réponses prévues, dans l'ordre, et compte les appels.
function faux(...reponses) {
  const f = async () => { f.appels++; return reponses.shift() || { ok: true, sortie: 'ok' }; };
  f.appels = 0;
  return f;
}
const VERSION = { ok: true, sortie: '2.1.197 (Claude Code)' };

test('lireEtat : réponse « ok » = connecté', () => {
  assert.deepEqual(lireEtat(VERSION, { ok: true, sortie: 'ok' }), { connecte: true, detail: '' });
});

test('lireEtat : pas installé, pas connecté, crédit, délai', () => {
  assert.match(lireEtat({ ok: false, sortie: '' }, {}).detail, /pas installé/);
  assert.match(lireEtat(VERSION, { ok: false, sortie: 'Invalid API key · Please run /login' }).detail, /Pas connecté/);
  assert.match(lireEtat(VERSION, { ok: false, sortie: 'Credit balance is too low' }).detail, /Crédit épuisé/);
  assert.match(lireEtat(VERSION, { ok: false, sortie: '\n(temps dépassé)' }).detail, /60 s/);
});

test('lireEtat : une autre erreur est montrée telle quelle, pas « Pas connecté »', () => {
  const e = lireEtat(VERSION, { ok: false, sortie: 'API Error: model not found\nstack...' });
  assert.equal(e.connecte, false);
  assert.equal(e.detail, 'Claude Code a répondu : « API Error: model not found »');
});

test('premiereLigne : masque une clé et coupe à 200 caractères', () => {
  assert.equal(premiereLigne('\n  erreur sk-ant-api03-ABCDEFGHIJKL ici'), 'erreur sk-… ici');
  assert.equal(premiereLigne('x'.repeat(500)).length, 200);
});

test('etat : un « pas connecté » n’est pas gardé, la vérification suivante repart', async () => {
  const f = faux(VERSION, { ok: false, sortie: 'Not logged in · Please run /login' }, VERSION, { ok: true, sortie: 'ok' });
  const a = await etat(false, f);
  assert.equal(a.connecte, false);
  const b = await etat(false, f); // comme une réouverture de l'onglet, sans forcer
  assert.equal(b.connecte, true);
  assert.equal(f.appels, 4);
});

test('etat : un « connecté » est gardé (pas de nouvel appel), sauf si on force', async () => {
  const f = faux();
  const a = await etat(false, f);
  assert.equal(a.connecte, true);
  assert.equal(f.appels, 0);
  await etat(true, f);
  assert.equal(f.appels, 2);
});

test('etat : deux demandes en même temps = une seule vérification', async () => {
  const f = faux(VERSION, { ok: true, sortie: 'ok' });
  const [a, b] = await Promise.all([etat(true, f), etat(true, f)]);
  assert.equal(a, b);
  assert.equal(f.appels, 2);
});

test('modeleClaude : « sonnet » par défaut, réglable, valeur bizarre refusée', () => {
  assert.equal(modeleClaude(), 'sonnet'); // crée aussi config.json s'il manque
  const cfg = join(process.env.MANDAT_DIR, 'config.json');
  const avant = readFileSync(cfg, 'utf8');
  writeFileSync(cfg, JSON.stringify({ ...JSON.parse(avant), claude: { modele: 'opus' } }));
  assert.equal(modeleClaude(), 'opus');
  writeFileSync(cfg, JSON.stringify({ ...JSON.parse(avant), claude: { modele: 'opus & calc' } }));
  assert.equal(modeleClaude(), 'sonnet');
  writeFileSync(cfg, avant);
});

test('aucun identifiant de modèle Claude écrit en dur dans src/', () => {
  const fichiers = readdirSync('src', { recursive: true }).filter(f => String(f).endsWith('.mjs'));
  for (const f of fichiers) assert.doesNotMatch(readFileSync(join('src', String(f)), 'utf8'), /claude-(sonnet|opus|haiku)-\d/, String(f));
});
