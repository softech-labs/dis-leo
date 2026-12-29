// L'entraînement « brancher un service » et le contrôle « même résultat avec un cerveau allumé » mesurent vraiment ce qu'ils disent.
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { serie, juger, guideDe, SERVICES, PIEGES } from '../eval/brancher/brancher.mjs';
import { commandes, comparer, effet, passer, A_COTE } from '../eval/pareil/pareil.mjs';
import { construire } from '../eval/nuit/rapport.mjs';
import { EN_LIGNE } from '../src/ia.mjs';

test('brancher : même graine, mêmes phrases ; chaque service, des fautes et des pièges', () => {
  const a = serie(200, 4); assert.deepEqual(a, serie(200, 4)); assert.notDeepEqual(a.map(x => x.phrase), serie(200, 5).map(x => x.phrase));
  assert.deepEqual([...new Set(a.map(x => x.service).filter(Boolean))].sort(), Object.keys(SERVICES).sort());
  assert.equal(a.filter(x => x.genre === 'piege').length, 40); assert.ok(PIEGES.includes('crée une branche git'));
  for (const f of EN_LIGNE) assert.ok(SERVICES[f.id], `${f.nom} n’est pas dans l’entraînement : ajoute ses façons d’être écrit`);
  assert.ok(a.every(x => x.phrase && !/\{|undefined|null/.test(x.phrase)));
});
test('brancher : le bon guide, le mauvais, aucun, et un guide ouvert pour rien', () => {
  const g = f => ({ texte: 'Étape 1', guide: { id: 'cerveau', fournisseur: f } }), cas = { genre: 'brancher', service: 'groq' };
  assert.equal(guideDe({ guide: { id: 'zapier', fournisseur: null } }), 'zapier'); assert.equal(juger(cas, g('groq')).ok, true);
  assert.equal(juger(cas, g('kimi')).raison, 'ouvre le mauvais guide'); assert.equal(juger(cas, { texte: A_COTE }).raison, 'n’ouvre pas le guide'); assert.equal(juger(cas, null, 'x').raison, 'plante');
  assert.equal(juger({ genre: 'piege' }, g('groq')).raison, 'ouvre un guide pour rien'); assert.equal(juger({ genre: 'piege' }, { texte: 'Je crée la branche.' }).ok, true);
});
test('pareil : une réponse du cerveau, un autre effet ou une autre réponse se voient', () => {
  const cas = { bon: r => /oui/.test(r.texte) }, sans = { rep: { texte: 'oui' }, effet: 'guide groq' }, avec = (texte, e = 'guide groq', erreur) => comparer(cas, sans, { rep: { texte }, effet: e, erreur });
  assert.equal(avec('oui, autrement dit').ok, true); assert.match(avec(A_COTE, 'la réponse de Léo').detail, /cerveau répond à la place/); assert.equal(avec(`oui. ${A_COTE}`).ok, true, 'même guide ouvert : pareil'); assert.match(avec('oui', 'carte mails').detail, /guide groq → carte mails/);
  assert.match(avec('non').detail, /autre réponse/); assert.match(avec('', 'x', 'trop long').detail, /panne/);
  assert.equal(effet({ guide: { id: 'cerveau', fournisseur: 'kimi' } }, [{ module: 'mails' }, { module: 'mails' }]), 'guide kimi + carte mails'); assert.equal(effet({}), 'la réponse de Léo');
});
test('pareil : le faux cerveau est vraiment interrogé, et une commande sûre ne lui est pas laissée', async () => {
  const l = commandes(); assert.ok(l.length > 200 && l.filter(x => x.de === 'brancher').length > 60);
  const une = p => l.find(x => x.phrase === p), toujours = { de: 'essai', phrase: 'raconte-moi une histoire de pirates', bon: () => true };
  const { resultats, ignorees, demandes } = await passer([une('mon disque est plein'), toujours, { de: 'essai', phrase: 'range mes fichiers', bon: () => false }]);
  assert.deepEqual(resultats.map(x => x.ok), [true, false], JSON.stringify(resultats)); assert.match(resultats[1].detail, /cerveau répond à la place/); assert.equal(ignorees, 1); assert.ok(demandes > 0);
});
test('le rapport liste toutes les demandes qui changent, famille par famille', () => {
  const r = (de, phrase, ok) => ({ fonction: 'avec-cerveau', de, phrase, ok, ...(ok ? {} : { raison: 'change avec un cerveau', detail: 'guide groq → le cerveau répond à la place' }) });
  const lot = [r('brancher', 'branche groq', false), r('brancher', 'connecte groq', false), r('brancher', 'brancher groq', true), r('mails', 'trie mes mails', true)];
  const { texte, donnees } = construire({ lots: [{ sorte: 'pareil', cerveau: null, resultats: lot }] });
  assert.match(texte, /## Ce qui change quand un cerveau est allumé \(2 sur 4\)/); assert.match(texte, /\*\*Brancher un service\*\* \(2 sur 3\) : « branche groq » ; « connecte groq »/);
  assert.equal(donnees.propositions[0].cle, 'pareil'); assert.equal(donnees.examen['branche groq (avec un cerveau)'], 0);
  assert.match(construire({ lots: [{ sorte: 'pareil', cerveau: null, resultats: [r('mails', 'trie mes mails', true)] }] }).texte, /Rien : chaque demande/);
});
test('« Voilà mon problème. Branche groq » est lu comme « branche groq » ; « voilà la branche groq », non', async () => {
  const { ordreDeBrancher } = await import('../src/brancher.mjs');
  for (const p of ['Voilà mon problème. Branche groq', 'voila mon probleme : branche groq', 'Bonjour, voilà mon problème. Tu peux brancher groq']) assert.equal(ordreDeBrancher(p)?.phrase, 'Brancher Groq', p);
  for (const p of ['voilà la branche groq', 'voici ma branche. fusionne groq']) assert.equal(ordreDeBrancher(p), null, p);
});
