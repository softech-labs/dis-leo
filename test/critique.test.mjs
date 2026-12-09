import { test } from 'node:test';
import assert from 'node:assert/strict';
import { mkdtempSync, mkdirSync, writeFileSync } from 'node:fs';
import { join } from 'node:path';
import { tmpdir } from 'node:os';

const TMP = mkdtempSync(join(tmpdir(), 'leo-critique-'));
process.env.MANDAT_DIR = TMP; process.env.MANDAT_RESEAU = 'hors-ligne';
mkdirSync(TMP, { recursive: true });
writeFileSync(join(TMP, 'config.json'), JSON.stringify({ ia: { fournisseur: 'aucune' } }));
const C = await import('../src/critique.mjs');

test('Contrôles gratuits : bouts de code, trous, clé, répétition, anglais, leçon', () => {
  assert.match(C.verifier('Bonjour undefined').problemes[0], /code/);
  assert.ok(C.verifier('Cher [Nom], merci pour votre offre.').problemes.some(p => /trous/.test(p)));
  const k = C.verifier('Ta clé est sk-or-v1-abcdefabcdef0123456789');
  assert.ok(k.problemes.some(p => /clé/.test(p))); assert.doesNotMatch(k.texte, /abcdef0123/);
  assert.ok(C.verifier('Voici ton message pour le recruteur. Voici ton message pour le recruteur.').problemes.some(p => /répétée/.test(p)));
  assert.ok(C.verifier('Thanks for your message, I will send you the file with this link and you have it.').problemes.some(p => /anglais/.test(p)));
  assert.ok(C.verifier('Je te propose un fond jaune vif.', { lecons: [{ texte: 'Jamais de jaune dans le design' }] }).problemes.some(p => /leçon/.test(p)));
  assert.deepEqual(C.verifier('Tout est prêt pour ta lettre.').problemes, []);
});

test('Relecture : le cerveau corrige quand il y a un problème ; une bonne réponse courte ne coûte rien', async () => {
  let appels = 0;
  const demander = async () => { appels++; return 'Cher Monsieur Dupont, merci pour votre offre.'; };
  const t = await C.relire('Cher [Nom], merci pour votre offre.', 'Écris un remerciement à M. Dupont', demander);
  assert.equal(t, 'Cher Monsieur Dupont, merci pour votre offre.'); assert.equal(appels, 1);
  const ok = await C.relire('Tout est prêt.', 'Dis que c’est prêt', demander);
  assert.equal(ok, 'Tout est prêt.'); assert.equal(appels, 1, 'pas d’appel pour une réponse courte sans problème');
});

test('Relecture : jamais de JSON réécrit, et une correction tronquée est refusée', async () => {
  const json = '{"outil":"x","arguments":{}}';
  assert.equal(await C.relire(json, 'plan', async () => 'autre chose'), json);
  const long = 'Bonjour, voici ta lettre complète. '.repeat(25);
  const t = await C.relire(long + ' [Nom]', 'lettre', async () => 'Ok.');
  assert.ok(t.length > 300, 'la version tronquée du cerveau est ignorée');
  assert.ok(C.stats().relues >= 3);
});
