// Quatre demandes dites de cent façons : ce qu'il manque à Léo, ce qu'il coûte, ce qu'il a à faire, réviser. Et ce qui leur ressemble sans l'être.
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { mkdtempSync, readFileSync } from 'node:fs';
import { join } from 'node:path';
import { tmpdir } from 'node:os';
import { dansLeTemps } from './aide-vitesse.mjs';
process.env.DISLEO_DIR = process.env.MANDAT_DIR = mkdtempSync(join(tmpdir(), 'leo-familles-')); process.env.MANDAT_RESEAU = 'hors-ligne';
const { famille, auSon } = await import('../src/entraineur/familles.mjs'), { certain } = await import('../src/entraineur/entraineur.mjs');
const { repondre } = await import('../src/discussion.mjs'), { comprendre } = await import('../src/comprendre.mjs'), { fauxCerveau } = await import('../eval/foule/bac.mjs');
const Q = JSON.parse(readFileSync(new URL('../eval/foule/questions-familles.json', import.meta.url), 'utf8'));

test('la phrase est lue au son', () => {
  assert.equal(auSon('tu a tous se kil te fau'), 'tu a tout ce qu il te faut'); assert.equal(auSon('c payan ton truk ?'), 'c payant ton truc');
  assert.equal(auSon('c koi se que tu fé'), 'c quoi ce que tu fais');
});
test('l’examen écrit par un autre modèle : les quatre demandes reconnues, aucun piège', () => {
  const rates = Q.questions.filter(q => famille(q.phrase, { debut: true }) !== q.fonction).map(q => q.phrase);
  assert.ok(Q.questions.length >= 90 && rates.length <= 2, rates.join(' ; '));
  assert.deepEqual(Q.pieges.filter(p => famille(p, { debut: true })), []);
});
test('les phrases du rapport du 29 décembre', () => {
  for (const [p, f] of [['tu as tout ce qu’il te faut', 'boutique'], ['tu as tt ce qu il te faut', 'boutique'], ['ça va me coûter combien de t’utiliser', 'prix-ia'], ['c’est quoi la liste de ce que tu dois faire', 'taches'], ['j’ai un examen lundi, aide-moi à réviser', 'reviser'], ['Léo, combien coûte vraiment un assistant comme toi ?', 'prix-ia'], ['montre-moi les tâches que tu as faites ce matin', 'taches']]) assert.equal(certain(p)?.but, f, p);
});
test('ce qui parle de moi, d’un objet ou d’un texte n’est pas pris', () => {
  for (const p of ['il me manque une page dans mon contrat', 'il te manque une case', 'révise mon CV', 'corrige ma copie d’examen', 'rappelle-moi de réviser mon examen demain à 9h', 'supprime tes tâches en cours', 'fais la liste de ce que je dois faire demain', 'combien coûte un abonnement internet', 'qu’est-ce que tu peux faire pour moi', 'tu as besoin de vacances', 'je dois installer un logiciel de dessin', 'paie mon abonnement netflix', 'pose une question à mon voisin']) assert.equal(famille(p, { debut: true }), null, p);
  assert.notEqual(comprendre('il manque un boulon sur mon meuble').meilleure.id === 'boutique' && comprendre('il manque un boulon sur mon meuble').certitude, 'sur');
});
test('« ça coûte combien ? » au milieu d’une discussion peut parler d’autre chose : Léo ne donne pas le prix des IA', () => {
  assert.equal(famille('ça coûte combien ?', { debut: true }), 'prix-ia'); assert.equal(famille('ça coûte combien ?'), null); assert.equal(famille('ça coûte combien de t’utiliser ?'), 'prix-ia');
});
test('de bout en bout, même avec un cerveau allumé qui répond à côté', async () => {
  const vrai = globalThis.fetch, reseau = process.env.MANDAT_RESEAU, faux = fauxCerveau('Une branche est une copie.');
  const essais = async () => { for (const [p, r] of [['tu as tout c kil te fo', /tout ce qu’il me faut|regardé ta machine/], ['c payan ton app ?', /ce que coûtent les IA/], ['tu dois faire koi la ?', /^Tes tâches/]]) assert.match((await repondre(p, { nouvelle: true })).texte, r, p); };
  await essais();
  globalThis.fetch = faux.fetch; delete process.env.MANDAT_RESEAU;
  try { await essais(); assert.equal(faux.recu.length, 0); assert.equal((await repondre('aide moi a reviser mes cours de droit', { nouvelle: true })).appris, 'reviser'); }
  finally { globalThis.fetch = vrai; if (reseau) process.env.MANDAT_RESEAU = reseau; }
});
test('une très longue phrase ne bloque pas Léo', () => { for (const p of ['tu as tout ce que tu '.repeat(2000), 'te manque '.repeat(2000), 'a'.repeat(50000)]) dansLeTemps(() => famille(p, { debut: true }), 1000, 'famille'); });
