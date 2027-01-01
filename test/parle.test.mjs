// « c koi le montant sur ma facture », « wesh mon ordi va bien ? », « on en était où » (src/parle.mjs) : reconnues comme les gens les tapent,
// sans se tromper sur les phrases voisines. Les papiers et les personnes sont inventés.
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync, writeFileSync, mkdirSync, mkdtempSync, rmSync } from 'node:fs';
import { join } from 'node:path';
import { tmpdir } from 'node:os';

const TMP = mkdtempSync(join(tmpdir(), 'leo-parle-')), MAISON = join(TMP, 'maison');
Object.assign(process.env, { DISLEO_DIR: join(TMP, 'etat'), MANDAT_DIR: join(TMP, 'etat'), HOME: MAISON, USERPROFILE: MAISON, MANDAT_RESEAU: 'hors-ligne', MANDAT_SANS_NAVIGATEUR: '1' });
for (const d of ['Documents', 'Downloads']) mkdirSync(join(MAISON, d), { recursive: true }); mkdirSync(join(TMP, 'etat'), { recursive: true });
globalThis.fetch = async () => { throw new Error('Réseau coupé.'); }; // aucun test ne sort
const { FORMATS } = await import('../eval/documents/fabriquer.mjs');
writeFileSync(join(MAISON, 'Downloads', 'facture-eau.pdf'), FORMATS.pdf('Facture d’eau', ['Montant total à payer : 18 450 FCFA.', 'Date limite de paiement : 15 janvier 2027.']));
writeFileSync(join(MAISON, 'Documents', 'releve-de-notes.pdf'), FORMATS.pdf('Relevé de notes', ['Mathématiques : 11,5. Histoire : 15.', 'Moyenne générale : 13,42 sur 20.']));
writeFileSync(join(TMP, 'etat', 'config.json'), JSON.stringify({ espaces: [MAISON, join(MAISON, 'Documents')], ia: { fournisseur: 'aucune' } }));
const P = await import('../src/parle.mjs'), D = await import('../src/discussion.mjs'), F = await import('../src/fichiers.mjs');
test.after(() => rmSync(TMP, { recursive: true, force: true }));
const DITES = JSON.parse(readFileSync(new URL('../eval/humains/parle.json', import.meta.url), 'utf8'));
const lu = t => (P.veutPoint(t) ? 'point' : P.papierQuestionne(t) ? 'papier' : P.veutSante(t) ? 'ordinateur' : 'autre');
const une = async (q, o = { nouvelle: true }) => D.repondre(q, o);

test('les quatre phrases ratées, et des dizaines de variantes ; aucune phrase voisine prise à tort', () => {
  for (const [quoi, mini] of [['papier', .88], ['ordinateur', .88], ['point', .9]]) { const l = DITES[quoi], rates = l.filter(q => lu(q) !== quoi); assert.ok(1 - rates.length / l.length >= mini, `${quoi} : ${rates.join(' | ')}`); }
  assert.deepEqual(DITES.autre.filter(q => lu(q) !== 'autre'), []);
});
test('le nom du papier cherché garde ce qui le précise', () => {
  assert.deepEqual(P.papierQuestionne('c koi le montant de ma facture d eau'), { nom: "facture d'eau", sien: true });
  assert.equal(P.papierQuestionne('Quel est le montant net sur mon bulletin de salaire de novembre ?').nom, 'bulletin de salaire');
  assert.equal(P.papierQuestionne('quel est le montant de la quittance de loyer').sien, false); // « la » : lu seulement s'il est sur le PC
});
test('une longue histoire, et la question dedans ; un long mail à écrire n’est pas une question', () => {
  for (const q of ['figure-toi que ce matin je parlais avec ma voisine et elle me disait que son neveu fait tout ça avec l’ordinateur moi à mon âge tu penses bien combien je dois payer sur ma facture d’eau merci',
    'SALUT LÉO, J’AI BESOIN DE SAVOIR LE BON CHIFFRE DE MA FACTURE, MA FILLE ME DEMANDE DEPUIS TROIS FOIS, J’AI PAS COMPRIS COMMENT LIRE ÇA SUR MON PAPIER À ELLE. AIDE-MOI S’IL TE PLAÎT !']) assert.match(P.papierQuestionne(q)?.nom || 'rien', /^facture/, q);
  for (const q of ['mon patron ne m’a toujours pas donné mon contrat alors que je travaille depuis trois mois, est-ce que c’est normal et combien de temps il a pour me le donner selon la loi au Cameroun ou en France',
    'mon bail se termine bientôt et je cherche un autre appartement à Yaoundé avec deux chambres, quel est le prix moyen du loyer dans le quartier Bastos en ce moment pour quelqu’un qui vit seul']) assert.equal(P.papierQuestionne(q), null, q);
  assert.equal(P.papierQuestionne('écris un mail au fournisseur : bonjour, le montant de ma facture est faux, vous avez compté deux fois la livraison, merci de me dire quand vous pouvez la corriger et me renvoyer le bon total'), null);
});
test('sans cerveau, Léo ouvre le papier et donne la ligne qui porte le chiffre', async () => {
  const r = await une('quel est le montant sur ma facture'); assert.match(r.texte, /facture-eau\.pdf/); assert.match(r.texte, /18 450 FCFA/); assert.ok(r.prive);
  assert.match((await une('et la date limite ?', { session: r.session })).texte, /15 janvier 2027/);
  assert.match((await une('il y a quoi dans mon relevé de notes')).texte, /13,42/);
  assert.match((await une('j’ai eu combien en maths sur mon relevé de notes')).texte, /11,5/);
  assert.doesNotMatch((await une('j’ai eu combien en anglais sur mon relevé de notes')).texte, /13,42/); // pas d'anglais : pas la moyenne à la place
});
test('un autre papier que celui demandé n’est jamais lu à sa place', async () => {
  const r = await une('quel est le montant sur ma facture d’électricité'); assert.match(r.texte, /Je ne trouve pas « facture d'electricite »/); assert.doesNotMatch(r.texte, /18 450/); assert.equal(r.formulaire.choix.length, 1);
  assert.match((await une('c’est quand la fin de mon contrat de travail')).texte, /Je ne trouve pas « contrat de travail »/); // et pas une lettre de résiliation
});
test('santé de l’ordinateur, et le point sur ce qu’on faisait', async () => {
  assert.match((await une('vérifie si mon ordinateur va bien')).texte, /santé/);
  assert.match((await une('où est-ce qu’on en est')).texte, /Rien ne t’attend|décision\(s\) à prendre/); // selon l'ordinateur, la santé a pu proposer une carte
  const r = await une('écris un mail à mon patron : je veux mes congés en août'); assert.match((await une('bon on en est où', { session: r.session })).texte, /Ta dernière demande ici : « écris un mail à mon patron/);
});
test('la santé de quelqu’un n’est jamais un bilan de l’ordinateur', async () => {
  for (const q of ['ma mère a un problème de santé', 'mon fils a de la fièvre', 'j’ai attrapé un virus je tousse beaucoup', 'Ma mère tousse, c’est quoi les symptômes de santé ?']) { const r = await une(q); assert.match(r.texte, /pas médecin[\s\S]*urgences/, q); assert.doesNotMatch(r.texte, /Note :|machine/, q); }
  assert.doesNotMatch((await une('mon assurance santé me coûte trop cher')).texte, /Note :|pas médecin/);
  for (const q of ['mon pc a un virus', 'mon ami a un pc lent']) assert.match((await une(q)).texte, /santé/, q);
});
test('un dossier rangé dans un autre n’est fouillé qu’une fois : un fichier n’apparaît pas en double', async () => { assert.equal((await F.chercher('releve notes')).resultats.length, 1); });
