// Vérification de Claude Code : un « pas connecté » n'est jamais gardé en mémoire,
// et le tableau affiche la vraie raison.
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { mkdtempSync, writeFileSync, readFileSync, readdirSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';

process.env.MANDAT_DIR = mkdtempSync(join(tmpdir(), 'mandat-claude-etat-'));
const { etat, lireEtat, premiereLigne, modeleClaude, argsModele } = await import('../src/claude-equipe.mjs');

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

test('lireEtat : limite atteinte = on propose de continuer gratuitement, pas « pas connecté »', () => {
  assert.match(lireEtat(VERSION, { ok: false, sortie: 'You\'ve hit your session limit · resets 3:45pm' }).detail, /atteint sa limite.*continue gratuitement/);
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

test('modeleClaude : aucun par défaut (modèle du compte), réglable, valeur bizarre refusée', () => {
  assert.equal(modeleClaude(), ''); // crée aussi config.json s'il manque
  assert.deepEqual(argsModele(), []);
  const cfg = join(process.env.MANDAT_DIR, 'config.json');
  const avant = readFileSync(cfg, 'utf8');
  writeFileSync(cfg, JSON.stringify({ ...JSON.parse(avant), claude: { modele: 'opus' } }));
  assert.deepEqual(argsModele(), ['--model', 'opus']);
  writeFileSync(cfg, JSON.stringify({ ...JSON.parse(avant), claude: { modele: 'opus & calc' } }));
  assert.equal(modeleClaude(), '');
  writeFileSync(cfg, avant);
});

test('lireEtat : modèle refusé par le compte = message clair avec son nom', () => {
  const e = lireEtat(VERSION, { ok: false, sortie: "There's an issue with the selected model (claude-sonnet-5-5). It may not exist or you may not have access to it." });
  assert.equal(e.connecte, false);
  assert.match(e.detail, /pas accès au modèle « claude-sonnet-5-5 »/);
  assert.match(e.detail, /\/model/);
});

test('aucun identifiant de modèle Claude écrit en dur dans src/', () => {
  const fichiers = readdirSync('src', { recursive: true }).filter(f => String(f).endsWith('.mjs'));
  for (const f of fichiers) assert.doesNotMatch(readFileSync(join('src', String(f)), 'utf8'), /claude-(sonnet|opus|haiku)-\d/, String(f));
});

test('Alerte : Claude Code redirigé hors d’Anthropic, on ne montre que l’hôte', async () => {
  const { redirection } = await import('../src/claude-equipe.mjs');
  assert.equal(redirection({}), null);
  assert.equal(redirection({ ANTHROPIC_BASE_URL: '' }), null);
  assert.equal(redirection({ ANTHROPIC_BASE_URL: 'https://api.anthropic.com' }), null);
  const r = redirection({ anthropic_base_url: 'https://moi:motdepasse-secret@integrate.api.nvidia.com/v1?cle=abc123' });
  assert.equal(r.hote, 'integrate.api.nvidia.com');
  assert.match(r.detail, /integrate\.api\.nvidia\.com/);
  assert.match(r.detail, /supprime ANTHROPIC_BASE_URL/);
  assert.doesNotMatch(r.detail, /motdepasse|abc123|moi:/);
  assert.equal(redirection({ ANTHROPIC_BASE_URL: 'https://evil-anthropic.com' }).hote, 'evil-anthropic.com');
  assert.match(redirection({ ANTHROPIC_BASE_URL: 'pas une adresse' }).detail, /adresse illisible/);
  assert.notEqual(redirection({ ANTHROPIC_BASE_URL: 'https://' + 'a'.repeat(86) + '.anthropic.com.evil.net' }), null);
  assert.notEqual(redirection({ ANTHROPIC_BASE_URL: 'https://evil.net', anthropic_base_url: 'https://api.anthropic.com' }), null);
});

test('Formations : les fiches des séances du dépôt s’ajoutent à celles du PC', async () => {
  const C = await import('../src/claude-equipe.mjs');
  const d = mkdtempSync(join(tmpdir(), 'fiches-'));
  writeFileSync(join(d, 'seance-01.json'), JSON.stringify({ seance: 1, formations: [{ agent: 'leo-testeur', de: 'testeur', regles: ['vieille règle'] }] }));
  writeFileSync(join(d, 'seance-02.json'), JSON.stringify({ seance: 2, formations: [{ agent: 'leo-testeur', de: 'testeur', regles: ['nouvelle règle'], piege: 'p' }, { regles: ['sans agent'] }] }));
  writeFileSync(join(d, 'seance-03.json'), '{ pas du json');
  const f = C.fichesSeances(d);
  assert.deepEqual(f['leo-testeur'].regles, ['nouvelle règle', 'vieille règle']);
  assert.equal(Object.keys(f).length, 1);
  // Les vraies fiches du dépôt sont valides et visées sur des agents de Léo qui existent.
  const vraies = C.fichesSeances();
  assert.ok(vraies['leo-securite']?.regles.length >= 3);
  const { CATALOGUE } = await import('../src/agents.mjs'); const ids = new Set(CATALOGUE.map(a => a.id));
  for (const id of Object.keys(vraies)) assert.ok(ids.has(id), 'agent inconnu : ' + id);
  // Le PC garde ses fiches en tête ; celles du dépôt viennent après, sans doublon.
  writeFileSync(join(process.env.MANDAT_DIR, 'formations.json'), JSON.stringify({ 'leo-securite': { de: 'securite', regles: ['règle du PC'] } }));
  const tout = C.formations();
  assert.equal(tout['leo-securite'].regles[0], 'règle du PC');
  assert.ok(tout['leo-securite'].regles.length > 1);
  assert.match(C.formationPour('leo-testeur'), /Formation reçue de testeur/);
});
