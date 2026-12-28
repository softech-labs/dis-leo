// Facile à comprendre : une phrase simple par étape, jamais sans le fait lu à côté ; aucun mot inventé.
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { GABARITS } from '../src/animation/gabarits.mjs';
import { PHRASES, phraseSimple } from '../src/animation/phrases-simples.mjs';
import { dure } from '../src/animation/lexique.mjs';
import { mettreEnScene } from '../src/animation/metteur.mjs';
import { invente, nettoyer } from '../src/animation/scenario.mjs';
import { fidele } from '../src/animation/fidele.mjs';
import { motConnu, rangDuMot } from '../src/orthographe/orthographe.mjs';

const fait = texte => ({ n: 1, texte }), scene = (texte, plus = {}) => ({ qui: 'leo', action: 'explique', decor: 'classe', objet: 'livre', texte, court: 'x', chiffre: '', fait: fait(texte), ...plus });
const question = 'comment un volcan entre en éruption ?', jouer = (scenes, q = question) => mettreEnScene([{ ...scene(q), fait: null }, ...scenes], { question: q, titres: 38 });

test('Chaque étape de chaque mécanisme a sa phrase simple : courte, sans nombre, sans promesse', () => {
  for (const g of GABARITS) for (const e of [...g.etapes, ...(g.retenir ? [g.retenir] : [])]) assert.ok(phraseSimple(g.id, e.id), `${g.id} / ${e.id}`);
  for (const [g, l] of Object.entries(PHRASES)) for (const [e, p] of Object.entries(l)) { assert.ok(p.length <= 140 && /[.!]$/.test(p), `${g}/${e} : ${p.length}`); assert.doesNotMatch(p, /\d|toujours malade|garanti|\bjamais malade/, `${g}/${e}`); assert.ok(!/[—–]/.test(p)); assert.doesNotMatch(p, /^(?:Ils?|Elles?|Cet?t?e?s?|Cela|Ça|Voilà|Puis|Résultat|Là)(?!\p{L}|[’'](?:est|était))/u, `${g}/${e} se comprend toute seule`); }
});
test('dure : un mot savant, une phrase trop longue, « ce magma… » ; une phrase claire reste', () => {
  for (const t of ['Ce magma remonte vers la surface.', 'Le magma traverse la lithosphère chevauchante.', 'La réaction immunitaire primaire met en mémoire l’antigène menaçant présenté.']) assert.ok(dure(t), t);
  for (const t of ['Les globules blancs fabriquent des anticorps pour chaque microbe.', 'Quand il y a manque de produits, les prix augmentent.', 'C’est le magma qui monte.', 'La lave sort à 1 200 °C.']) assert.ok(!dure(t), t);
});
test('Une phrase savante laisse la place à la phrase simple ; le fait lu et sa page restent', () => {
  const lu = 'Ce magma remonte et traverse la lithosphère chevauchante, créant des volcans.', s = jouer([scene(lu)])[1];
  assert.equal(s.texte, PHRASES.volcan.monte); assert.equal(s.dit, true); assert.equal(s.fait.texte, lu); assert.ok(s.tableau.gestes.length);
  const clair = 'Le magma monte vers la surface.', c = jouer([scene(clair)])[1]; assert.equal(c.texte, clair); assert.equal(c.dit, undefined);
  const moi = jouer([scene('Le magma file dans la lithosphère.', { modifie: true })])[1]; assert.equal(moi.texte, 'Le magma file dans la lithosphère.', 'tes mots restent les tiens');
  const fin = jouer([scene(lu), scene(`À retenir : ${lu}`, { court: 'À retenir', fait: fait(lu) })])[2]; assert.equal(fin.texte, `À retenir : ${PHRASES.volcan.monte}`);
});
test('Un vaccin à ARN n’apporte pas de microbe affaibli : sa phrase reste', () => {
  const lu = 'Un vaccin à ARN contient une molécule d’ARN messager encapsulée qui est introduite dans les cellules.', s = jouer([scene(lu)], 'comment fonctionne un vaccin ?')[1]; assert.equal(s.texte, lu); assert.equal(s.dit, undefined);
});
test('« dit » passe la liste blanche, seulement avec un fait et seulement s’il est vrai', () => {
  const s = nettoyer({ sources: [{ n: 1, url: 'https://fr.vikidia.org/wiki/Volcan', titre: 'Volcan' }], scenes: [{ ...scene('Q ?'), fait: null, dit: true }, scene('Le magma monte.', { dit: true }), scene('La lave sort.', { dit: 'oui' })] });
  assert.deepEqual(s.scenes.map(x => x.dit), [undefined, true, undefined]);
});
test('Un mot inventé par le cerveau est refusé ; un mot du fait ou du français passe', () => {
  assert.ok(invente('Le magma sort pour érupter.', 'Une éruption volcanique.')); assert.ok(!invente('Les racines puisent l’eau.', 'x')); assert.ok(!invente('Le zorglube avance.', 'Un zorglube est un animal.'));
  assert.ok(motConnu('fabriquent') && motConnu('coulées') && !motConnu('érupter')); assert.ok(rangDuMot('fabriquent') < 12_000 && rangDuMot('lithosphère') > 12_000);
});
test('« qui ne présente aucun danger » et « sans danger » disent la même chose', () => {
  assert.notEqual(fidele('Un vaccin contient un microbe affaibli, sans danger.', 'Un vaccin contient un microbe affaibli, qui ne présente aucun danger.'), 'négation');
  assert.equal(fidele('Un vaccin contient un microbe affaibli dangereux.', 'Un vaccin contient un microbe affaibli, qui ne présente aucun danger.') === null, false);
});
