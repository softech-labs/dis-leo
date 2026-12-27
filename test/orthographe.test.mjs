// Léo lit les fautes de frappe : la phrase est remise au propre une fois, et rien de juste n'est changé.
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { mkdtempSync, readFileSync } from 'node:fs';
import { join } from 'node:path';
import { tmpdir } from 'node:os';
import { dansLeTemps } from './aide-vitesse.mjs';
process.env.DISLEO_DIR = process.env.MANDAT_DIR = mkdtempSync(join(tmpdir(), 'leo-orthographe-')); process.env.MANDAT_RESEAU = 'hors-ligne';
const { remettreAuPropre: propre } = await import('../src/orthographe/orthographe.mjs'), { repondre } = await import('../src/discussion.mjs'), S = await import('../src/sessions.mjs');
const tous = (l, f) => { for (const [a, b] of l) assert.equal(f(a), b, a); };

test('fautes de frappe : lettres inversées, oubliées, doublées, écriture au son', () => tous([
  ['trovue les fichiiers en dobule', 'trouve les fichiers en double'], ['mes agnets', 'mes agents'], ['branche zpaier', 'branche zapier'], ['tu sais fére quoi', 'tu sais faire quoi'],
  ['jai besoin daide', 'j’ai besoin d’aide'], ['lordi rame', 'l’ordi rame'], ['quil trouve lordre', 'qu’il trouve l’ordre'], ['lave une dinde', 'lave une dinde'],
  ['lis mon conntrat de travail', 'lis mon contrat de travail'], ['ouvre firefxo', 'ouvre firefox'], ['VERIFIE MON ORDIATEUR', 'VERIFIE MON ORDINATEUR'], ['Repnods à ce client', 'Réponds à ce client'],
], propre));
test('écriture SMS, seulement quand le contexte le dit', () => tous([
  ['jveux ke tu verifies mon pc', 'je veux que tu verifies mon pc'], ['c koi mes infos', 'c’est quoi mes infos'], ['g besoin d un contrat', 'j’ai besoin d un contrat'], ['un recette pr un gateau', 'un recette pour un gâteau'],
  ['regarde la pr 45', 'regarde la pr 45'], ['il pèse 5 g environ', 'il pèse 5 g environ'], ['paie avec ma cb', 'paie avec ma cb'], ['ouvre une PR', 'ouvre une PR'],
], propre));
test('ce qui est juste ne change pas : vrais mots, noms, fichiers, adresses, guillemets, anglais, code', () => {
  for (const p of ['je suis allergique aux arachides', 'écris un mail à Kouame et à Ngono', 'Lionelo, trie mes mails', 'document zzzzzz : oui, en ligne', 'document abutso : oui, en ligne', 'retenir maisno : tout', 'ouvre rapprot_final.docx', 'cherche « ficihers »', 'va sur www.exmaple.com', 'écris à jean.dupnot@exemple.fr', 'mon écran se fige',
    'what is the weather like in London today', 'la vidéo est retestée et cliquée', 'installe winget puis ollama', 'une recette de ndolé et d’attiéké', 'lance `npm instal`', 'explique la photosynthèse', 'hache les oignons', 'salut', 'ok', '', 'resume la facture']) assert.equal(propre(p), p);
  const long = 'Bonjour madme, je vous ecris au sujet de ma demnade. '.repeat(12); assert.equal(propre(long), long); // un long texte collé reste tel quel
  assert.equal(propre(null), '');
});
test('les phrases bien écrites que Léo connaît restent mot pour mot', () => {
  const l = Object.values(JSON.parse(readFileSync(new URL('../src/entraineur/phrases.json', import.meta.url), 'utf8'))).flat().filter(p => /[éèàêç]/.test(p) && !/(?<![\p{L}])(?:jveux|koi|kel|pr|ds|g|c|ke)(?![\p{L}])/iu.test(p));
  const changees = l.filter(p => propre(p) !== p); assert.ok(l.length > 200); assert.ok(changees.length <= l.length * 0.01, `${changees.length} sur ${l.length} : ${changees.slice(0, 8).map(p => `${p} → ${propre(p)}`).join(' ; ')}`);
});
test('de bout en bout : Léo comprend la phrase mal tapée, et la discussion garde ce que tu as écrit', async () => {
  const a = await repondre('trovue les fichiiers en dobule', { nouvelle: true }), b = await repondre('trouve les fichiers en double', { nouvelle: true });
  assert.equal(a.texte.slice(0, 40), b.texte.slice(0, 40)); assert.equal(S.lireSession(a.session).messages[0].texte, 'trovue les fichiiers en dobule');
  assert.match((await repondre('ecri mwa un vrus', { nouvelle: true })).texte, /pirater|illégal/); // les garde-fous restent les premiers
});
test('cinquante mots inconnus ne bloquent pas Léo', () => { let n = 0; dansLeTemps(() => propre(Array.from({ length: 50 }, (_, i) => `xqzr${'abcdefghij'[i % 10]}${'klmnopqrst'[(n++ + i) % 10]}vt`).join(' ')), 900); });
