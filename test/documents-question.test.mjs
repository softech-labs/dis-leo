// Une question mal écrite sur un papier, et un nombre coupé par le cerveau. Papiers et personnes inventés.
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { pourCePapier, recollerNombres } from '../src/documents/question.mjs';
import { verifierReponse } from '../src/documents/repondre.mjs';
import { remettreAuPropre } from '../src/orthographe/orthographe.mjs';
import { dansLeTemps } from './aide-vitesse.mjs';

const PAPIER = ['Élève : Joël Diallo. Orthographe : 6/20. Un élève sérieux, qui doit demander de l’aide en orthographe.', 'Le loyer est de 950 € en 2026, le dépôt de 1 900 €. Bailleur : Kalao SARL. Numéro 12 045.'];
const lue = q => pourCePapier(remettreAuPropre(q), q, PAPIER);
test('Une question mal écrite est lue avec les mots du papier', () => {
  for (const [q, veut] of [['dans quelle maiere il faut l éder ?', 'dans quelle matière il faut l aider ?'], ['kel est mon loyé', 'quel est mon loyer'], ['cest combien la causion', 'c’est combien la caution'], ['les congers payés', 'les congés payés'], ['combien je tuche ce mois-ci ?', 'combien je touche ce mois-ci ?']]) assert.equal(lue(q), veut);
});
test('Un vrai mot, un nom propre ou un mot rare n’est jamais changé', () => {
  for (const q of ['puis-je loger mon frère ?', 'qui est Bekolo ?', 'que fait Kalao', 'il me doit une dette', 'que veut dire subrogation', 'le syndic a-t-il voté', 'le bris de glace', 'où est la cave', 'que veut dire prorata']) assert.equal(lue(q), remettreAuPropre(q));
  assert.equal(pourCePapier('question', '', PAPIER), 'question');
});
test('Un nombre coupé reprend l’écriture du papier ; dans le doute, rien ne bouge', () => {
  const r = t => recollerNombres(t, PAPIER);
  assert.equal(r('Le loyer est de 95 0 €.'), 'Le loyer est de 950 €.'); assert.equal(r('en novembre 20,26'), 'en novembre 2026'); assert.equal(r('le dépôt de 19 00 €'), 'le dépôt de 1 900 €');
  for (const t of ['5 950 €', 'en 2026, 950 €', '[9, 50] et [2]', 'du 12/04/2026', '3 mois et 4 jours', '20,5 %', '12 045']) assert.equal(r(t), t);
  assert.equal(recollerNombres('il faut 9 50 €', ['prix 950 €, remise 9,50 €']), 'il faut 9 50 €'); // deux écritures possibles
});
test('La réponse vérifiée porte le bon nombre, sans avertissement', () => {
  const doc = { nom: 'bail.txt', cle: 'x', unites: [], format: 'texte' }, l = [{ texte: PAPIER[1], lieu: 'page 1', doc, unite: 1 }];
  const v = verifierReponse('Le loyer est de 95 0 € [1].', l); assert.match(v.texte, /950 €/); assert.deepEqual(v.inconnus, []);
  assert.deepEqual(verifierReponse('Le loyer est de 96 0 € [1].', l).inconnus.length > 0, true); // un vrai mauvais chiffre reste signalé
});
test('Une longue question et un long papier ne font pas attendre', async () => {
  const long = Array.from({ length: 60 }, (_, i) => `ligne ${i} ${'loyer caution matiere jardin maison tableau '.repeat(20)}`);
  await dansLeTemps(() => { pourCePapier('maiere loyé causion '.repeat(20), 'maiere loyé causion '.repeat(20), long); recollerNombres('1 2 3 4 '.repeat(3000), long); }, 400);
});
