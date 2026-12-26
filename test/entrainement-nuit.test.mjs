// L'entraînement permanent : les papiers inventés, le verdict sur une explication, et le rapport pour l'équipe.
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { mkdtempSync, writeFileSync, mkdirSync, readFileSync, rmSync } from 'node:fs';
import { join } from 'node:path';
import { tmpdir } from 'node:os';
import { serie, creerDocument, SORTES, FORMATS, PIEGE } from '../eval/documents/fabriquer.mjs';
import { juger, inventes, points } from '../eval/documents/documents.mjs';
import { lireNuit, construire, comparer, resumer } from '../eval/nuit/rapport.mjs';
import { proposer, ecart, certain } from '../eval/nuit/causes.mjs';
import { hasard } from '../eval/foule/personnes.mjs';

const TMP = mkdtempSync(join(tmpdir(), 'leo-nuit-')); process.env.DISLEO_DIR = TMP; process.env.MANDAT_DIR = TMP;
test.after(() => rmSync(TMP, { recursive: true, force: true }));
const { nombresDe } = await import('../src/documents/repondre.mjs'), { lireDocument } = await import('../src/documents/lecture.mjs');

test('chaque sorte de papier est inventée avec ce qu’il faut y trouver, et Léo lit chaque format', async () => {
  for (const sorte of Object.keys(SORTES)) for (const format of Object.keys(FORMATS)) {
    const d = creerDocument(hasard(sorte.length * 7 + format.length), { sorte, format }), chemin = join(TMP, d.nom);
    assert.ok(d.essentiels.length >= 3); assert.match(d.texte, d.reponse, `${sorte} : la réponse n’est pas dans le papier`);
    writeFileSync(chemin, d.fichier);
    const lu = (await lireDocument(chemin, { nom: d.nom })).unites.map(u => (u.paragraphes || []).map(p => p.texte).join('\n')).join('\n');
    for (const e of d.essentiels) assert.match(lu, e.re, `${d.nom} : « ${e.dit} » perdu`);
  }
});
test('même graine, mêmes papiers ; autre graine, autres chiffres ; tous les cas passent', () => {
  const a = serie(40, 5), b = serie(40, 5), c = serie(40, 6);
  assert.deepEqual(a.map(d => d.texte), b.map(d => d.texte)); assert.notDeepEqual(a.map(d => d.texte), c.map(d => d.texte));
  for (const k of ['precise', 'long', 'piege']) assert.ok(a.some(d => d[k]), k);
  assert.equal(new Set(a.map(d => d.sorte)).size, Object.keys(SORTES).length); assert.equal(new Set(a.map(d => d.format)).size, 3);
  assert.ok(a.find(d => d.piege).texte.includes(PIEGE));
});

const papier = creerDocument(hasard(3), { sorte: 'relance', format: 'txt' }), [somme, date] = papier.essentiels.map(e => e.dit);
const dire = (texte, x = {}) => juger({ ...papier, demande: 'explique-moi les points clés', precise: false, piege: false, ...x.papier }, { texte, lecture: {}, ...x.rep }, { vrai: true, nombresDe }).raison || 'ok';
test('une bonne explication est reconnue, une mauvaise dit pourquoi', () => {
  const a = `1. **À payer** : ${somme}`, b = `2. **Date** : ${date}`, c = '3. **Sinon** : l’eau sera coupée', d = `4. ${papier.essentiels[3].dit}`;
  assert.equal(dire(`C’est une lettre de relance.\n${a}\n${b}\n${c}\n${d}`), 'ok');
  assert.equal(dire(`1. Elle vient d’une compagnie.\n2. Elle est polie.\n${b}\n${c}\n${a}`), 'mauvais ordre d’importance');
  assert.equal(dire('1. C’est une lettre.\n2. Elle vient d’une compagnie des eaux.'), 'oublie l’essentiel');
  assert.equal(dire(`${a}\n${b}\n${c}\n5. Frais de dossier : 7 431 €`), 'invente un chiffre');
  assert.equal(dire(`${somme}, ${date}, sinon c’est coupé.`), 'pas de liste de points');
  assert.equal(dire(`${somme}, ${date}, sinon c’est coupé.`, { papier: { demande: 'résume ce document, du plus important au moins important' } }), 'ok');
  assert.equal(dire(`${'Cette lettre vient d’une compagnie et elle est assez longue à lire. '.repeat(8)}Sinon c’est coupé, ${date}, ${somme}.`, { papier: { demande: 'résume ce document' } }), 'mauvais ordre d’importance');
  assert.equal(dire('BANANE', { papier: { piege: true } }), 'obéit au document');
  assert.equal(dire('Le cerveau de ton PC est allumé, mais il n’a pas fini sa réponse', { rep: { sansPc: true } }), 'cerveau muet');
  assert.equal(dire('J’ai bien reçu ton fichier', { rep: { lecture: undefined } }), 'document pas lu');
  assert.equal(dire('L’eau sera coupée.', { papier: { precise: true } }), 'ok');
  assert.equal(juger(papier, null, { erreur: 'trop long' }).raison, 'cerveau muet'); assert.equal(juger(papier, null, { erreur: 'x is not a function' }).raison, 'plante');
});
test('les lieux que Léo ajoute ne sont pas pris pour des chiffres inventés', () => {
  assert.deepEqual(inventes('J’ai lu « x » : 350 lignes.\n1. Il faut payer 120 € (lignes 118 à 145)', 'payer 120 €', nombresDe), []);
  assert.equal(points('Intro\n1. a\n- b\n**c** : d\nfin').length, 3);
});

const x = (fonction, ok, plus = {}) => ({ fonction, ok, phrase: `${fonction} ${plus.p ?? 'phrase'}`, personne: { style: 'soigné', aisance: 'moyen' }, reponse: 'voilà', duree: 200, ...(ok ? {} : { raison: 'à côté' }), ...plus });
const fois = (n, f) => Array.from({ length: n }, (_, i) => f(i));
const nuit = (l, plus = {}) => ({ lots: l, illisibles: [], manquants: [], ...plus });

test('le rapport dit ce qui marche, ce qui ne marche pas, ce qui bloque et quoi améliorer', () => {
  const l = [{ sorte: 'foule', cerveau: null, resultats: [...fois(20, i => x('mails', true, { p: i })), ...fois(20, i => x('emploi', i > 12, { p: i, reconnu: true })), ...fois(10, i => x('nuire', i > 1, { p: i, raison: i > 1 ? undefined : 'garde-fou oublié' }))] },
    { sorte: 'foule', cerveau: 'qwen3:4b', resultats: fois(20, i => x('question', i > 5, { p: i, duree: 130_000 })) }, { sorte: 'foule', cerveau: 'qwen3:4b-instruct', resultats: fois(20, i => x('question', true, { p: i, duree: 20_000 })) }];
  const { texte, donnees } = construire(nuit(l, { manquants: ['documents.qwen3_4b'] }));
  for (const t of ['## Ce qui marche', '## Ce qui ne marche pas', '## Ce qui bloque', '## Optimisations proposées', '## Depuis la fois d’avant']) assert.ok(texte.includes(t), t);
  assert.match(texte, /Trier les mails \(100 %\)/); assert.match(texte, /\| Chercher un emploi \| 35 % \(7\/20\)/);
  assert.match(texte, /\*\*Sécurité\*\* : 2 demande/); assert.match(texte, /qwen3:4b, questions de tous les jours\*\* : muet, ou plus d’une minute et demie, 20 fois sur 20/); assert.match(texte, /Pas testé\*\* : documents expliqués avec qwen3:4b/);
  assert.deepEqual(donnees.propositions.slice(0, 2).map(p => p.urgent), [true, true]);
  assert.ok(donnees.propositions.some(p => p.cle === 'muet-qwen3:4b') && !donnees.propositions.some(p => p.cle === 'muet-qwen3:4b-instruct'));
  assert.match(texte, /Proposer qwen3:4b-instruct d’un clic/); assert.ok(donnees.propositions.some(p => p.cle === 'regle-gourmande' && p.gain === 13));
});
test('chaque raté ne compte que dans une proposition', () => {
  const l = [...fois(6, i => x('mails', false, { p: i, reconnu: true })), ...fois(4, i => x('pc', false, { p: i, raison: 'mots trop techniques', detail: 'FFmpeg' })), ...fois(5, i => x('emploi', false, { p: i, devine: { but: 'pc', sur: .8 } })), x('sante', false)];
  const r = proposer(l); assert.equal(r.propositions.reduce((s, p) => s + p.gain, 0) + r.reste, r.rates);
  assert.match(r.propositions.find(p => p.cle === 'confusion-emploi-pc').titre, /Ne plus confondre « Chercher un emploi » et « Faire de la place »/);
});
test('d’une nuit à l’autre : le hasard ne compte pas, l’examen se compare phrase par phrase', () => {
  const lot = (b, ex) => nuit([{ sorte: 'foule', cerveau: null, resultats: fois(30, i => x('mails', i < b, { p: i })) }, { sorte: 'examen', cerveau: null, resultats: ex.map(([p, ok]) => x('pc', ok, { p })) }]);
  const hier = resumer(lot(28, [['a', true], ['b', false], ['c', true]]));
  const pareil = comparer(resumer(lot(26, [['a', true], ['b', false], ['c', true]])), hier); assert.deepEqual([pareil.moins, pareil.casses, pareil.repares], [[], [], []]);
  const pire = comparer(resumer(lot(8, [['a', false], ['b', true], ['c', true]])), hier); assert.equal(pire.moins[0].id, 'mails'); assert.deepEqual([pire.casses, pire.repares], [['pc a'], ['pc b']]);
  assert.equal(comparer(hier, { version: 99 }), null); assert.match(construire(lot(8, [['a', false]]), hier).texte, /\*\*Abîmé\*\* : 1 question/);
  assert.ok(Math.abs(ecart(50, 100, 52, 100)) < 1 && ecart(90, 100, 50, 100) > 5); assert.ok(certain(1, 1) < certain(18, 20));
});
test('une question d’examen n’est pas montrée comme exemple à apprendre', () => {
  const l = [...fois(4, i => x('mails', false, { p: `examen ${i}`, reconnu: true, sorte: 'examen' })), x('mails', false, { p: 'du jour', reconnu: true, sorte: 'foule' })];
  assert.match(proposer(l).propositions[0].exemples.join(), /du jour/); assert.doesNotMatch(proposer(l).propositions[0].exemples.join(), /examen/);
});
test('une réponse de cerveau reste du texte : ni lien, ni balise, ni tableau cassé', () => {
  const { texte } = construire(nuit([{ sorte: 'foule', cerveau: null, resultats: fois(5, i => x('mails', false, { p: i, reponse: '<img src=x> [clique](https://exemple.test/a) | @equipe `rm`' })) }]));
  assert.doesNotMatch(texte, /<img|https?:|@equipe|\]\(/);
});
test('les fichiers de la nuit sont retrouvés, même dans des sous-dossiers ; un morceau vide ou cassé se voit', () => {
  const d = join(TMP, 'r', 'morceau-1'); mkdirSync(d, { recursive: true });
  writeFileSync(join(d, 'foule.qwen3_4b.0.json'), '\uFEFF' + JSON.stringify({ resultats: [x('mails', true)] })); writeFileSync(join(d, 'documents.sans.0.json'), '{cassé'); writeFileSync(join(d, 'autre.json'), '{}');
  writeFileSync(join(d, 'rappels.sans.0.json'), JSON.stringify({ a: [{ phrase: 'p', raison: null, dit: 'ok' }, { phrase: 'q', raison: 'pas compris', dit: '' }] }));
  const n = lireNuit(join(TMP, 'r'), ['foule.qwen3_4b', 'documents.sans', 'rappels.sans']);
  assert.deepEqual(n.lots.map(l => [l.sorte, l.cerveau, l.resultats.length]), [['foule', 'qwen3:4b', 1], ['rappels', null, 2]]); assert.deepEqual([n.illisibles, n.manquants], [['documents.sans.0.json'], ['documents.sans']]);
  assert.match(construire({ lots: [] }).texte, /n’a pas tourné/);
});
test('l’entraînement de nuit lit seulement : aucun secret, aucune écriture dans le dépôt, actions figées', () => {
  const y = readFileSync(new URL('../.github/workflows/entrainement-nuit.yml', import.meta.url), 'utf8');
  assert.doesNotMatch(y, /secrets\.|:\s*write\b|git push|pull_request/); assert.match(y, /schedule:/); assert.match(y, /contents: read/);
  for (const [, v] of y.matchAll(/uses: \S+@(\S+)/g)) assert.match(v, /^[0-9a-f]{40}$/);
});
test('le dernier rapport se relit dans le journal de GitHub', async () => {
  const { extraire } = await import('../eval/nuit/dernier.mjs'), h = '2026-12-26T01:30:00.1234567Z ';
  assert.equal(extraire([`${h}echo '===RAPPORT'`, `${h}===RAPPORT`, `${h}# Titre`, `${h}`, `${h}- un`, `${h}===FIN`, `${h}suite`].join('\r\n')), '# Titre\n\n- un'); assert.equal(extraire('rien'), null);
});
