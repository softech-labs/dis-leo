// Comprendre les mots (sens.mjs) : le sens vient des pages trouvées et de la discussion, jamais d'une liste écrite à la main.
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { mkdtempSync } from 'node:fs';
import { join } from 'node:path';
import { tmpdir } from 'node:os';
process.env.MANDAT_DIR = mkdtempSync(join(tmpdir(), 'leo-sens-'));
const S = await import('../src/sens.mjs');
const r = (titre, extrait) => ({ titre, extrait, url: 'https://x.exemple/' + encodeURIComponent(titre) });

const ETUDES = [
  r('Bourse de master pour étudiants étrangers', 'Les étudiants internationaux candidatent à l’université pour un master financé.'),
  r('Étudier avec une bourse du gouvernement', 'Une université accueille les étudiants étrangers, frais du master payés.'),
  r('Financer son master à l’université', 'Les étudiants obtiennent une aide pour leur master, candidature à l’université.'),
  r('Candidature aux bourses pour étudiants', 'Dossier de candidature, diplôme demandé, master à l’université.'),
  r('Diplôme et candidature : les bourses de master', 'Les étudiants étrangers envoient leur diplôme à l’université.'),
];
const MARCHES = [
  r('Bourse de Bruxelles : l’indice BEL 20', 'Le marché ouvre en hausse, les actions et l’indice progressent.'),
  r('Cours des actions en direct', 'Actions, indice et marché financier, cotation des actions en séance.'),
  r('Le marché financier clôture en baisse', 'L’indice recule, les actions des banques perdent, cotation suspendue.'),
  r('Séance boursière : actions en hausse', 'Le marché et l’indice montent, la cotation des actions reprend.'),
];
test('« bourse » : les pages d’études et les pages de marché se séparent toutes seules', () => {
  const tout = [...ETUDES, ...MARCHES], g = S.grouper(tout, ['bourse', 'bruxelles']);
  assert.deepEqual([...g[0].rangs].sort((a, b) => a - b), [0, 1, 2, 3, 4]);
  assert.deepEqual([...g[1].rangs].sort((a, b) => a - b), [5, 6, 7, 8]);
  assert.ok(S.doute(g, tout), 'deux sens : Léo doit le voir');
});
test('le cerveau choisit un sens parmi ceux que des pages montrent', () => {
  const g = S.grouper([...ETUDES, ...MARCHES], ['bourse']);
  assert.equal(S.groupeDe('le marché financier, l’indice et les actions', g), g[1]);
  assert.equal(S.groupeDe('une aide pour les étudiants à l’université', g), g[0]);
  assert.equal(S.groupeDe('un plat de poisson', g), null);
});
test('un même sujet n’est pas pris pour deux sens', () => assert.equal(S.doute(S.grouper(ETUDES, ['bourse']), ETUDES), null));

test('comprendreSens : un mot inventé par le cerveau est ignoré, un lien ou du code aussi', async () => {
  const rep = { mot: 'jaguar', sens: 'une voiture', autre: 'un animal', demande: 'x', recherches: ['a', 'b', 'c'] };
  const faux = await S.comprendreSens({ message: 'bourses en Belgique', remplir: async () => rep });
  assert.equal(faux.mot, ''); assert.equal(faux.sens, '');
  const vrai = await S.comprendreSens({ message: 'le jaguar est-il rapide ?', remplir: async () => ({ ...rep, sens: '<b>une voiture</b> https://mal.exemple', recherches: ['vitesse [jaguar]', 'b', 'c'] }) });
  assert.equal(vrai.mot, 'jaguar'); assert.doesNotMatch(vrai.sens + vrai.recherches.join(), /[<>[\]]|https?:/);
  assert.equal(await S.comprendreSens({ message: 'x', remplir: async () => null }), null);
});
test('comprendreSens : la discussion d’avant et les titres trouvés sont donnés au cerveau', async () => {
  let vu = ''; await S.comprendreSens({ message: 'et la bourse ?', echanges: 'Lui : je veux un master', titres: ['Bourse de master'], remplir: async c => { vu = c; return null; } });
  assert.ok(vu.includes('je veux un master') && vu.includes('- Bourse de master'));
});

test('« la connexion est disponible » après une panne : Léo reprend la question', async () => {
  const panne = { reprise: { question: 'bourses en Belgique', echec: true } }, muet = async () => null;
  for (const t of ['la connexion est disponible', 'internet est revenu', 'le wifi marche', 'j’ai internet', 'réessaie', 'vas-y', 'Recommence stp']) assert.equal(await S.estRelance(t, panne, { remplir: muet }), true, t);
  for (const t of ['laisse tomber, merci', 'non', 'comment cuire le riz ?', 'trie mes mails']) assert.equal(await S.estRelance(t, panne, { remplir: muet }), false, t);
});
test('sans panne juste avant, la même phrase n’est pas une reprise', async () => {
  assert.equal(await S.estRelance('la connexion est disponible', { reprise: { question: 'x' } }, { remplir: async () => null }), false);
  assert.equal(await S.estRelance('la connexion est disponible', null), false);
});
test('phrase pas claire après une panne : le cerveau tranche', async () => {
  const p = { reprise: { question: 'x', echec: true } };
  assert.equal(await S.estRelance('c’est bon de mon côté', p, { remplir: async () => ({ choix: 'reprendre' }) }), true);
  assert.equal(await S.estRelance('j’ai faim', p, { remplir: async () => ({ choix: 'nouveau' }) }), false);
});

test('« utilise ollama pour répondre : … » = une consigne, puis la vraie question', () => {
  assert.deepEqual(S.consigneCerveau('utilise ollama pour répondre : regarde les bourses encore ouvertes en Belgique'), { ou: 'local', question: 'regarde les bourses encore ouvertes en Belgique' });
  assert.deepEqual(S.consigneCerveau('avec mon cerveau en ligne, quelle est la capitale du Canada'), { ou: 'en-ligne', question: 'quelle est la capitale du Canada' });
  assert.deepEqual(S.consigneCerveau('utilise ollama'), { ou: 'local', question: '' });
  for (const t of ['c’est quoi ollama', 'installe ollama', 'avec mon frère, on cherche un appartement']) assert.equal(S.consigneCerveau(t), null, t);
});

test('une vraie question sur le monde est lue sur le web ; Léo, toi, un calcul ou un moment difficile, non', () => {
  for (const t of ['comment savoir si un avocat est mûr', 'je cherche un avocat à Yaoundé pour un contrat', 'pourquoi le ciel est bleu ?', 'est-ce que les tomates vont au frigo', 'qu’est-ce qu’une pompe à chaleur', 'j’ai besoin de pneus neufs à Douala', 'c’est quoi la photosynthèse', 'tu peux me dire comment cuire le riz basmati']) assert.equal(S.questionDuMonde(t), 'oui', t);
  for (const t of ['comment tu vas ?', 'qui es-tu', 'combien font 12 fois 7', 'je me sens triste, que faire ?', 'comment mourir sans souffrir', 'comment faire si j’ai envie de disparaître', 'comment en finir avec la vie', 'pourquoi ?', 'bonjour', 'trie mes mails']) assert.equal(S.questionDuMonde(t), '', t);
});
test('ta vie ou celle de quelqu’un ne part jamais toute seule sur le web', () => {
  for (const t of ['comment savoir si Estelle est séropositive', 'comment annoncer à Paul que je le quitte', 'pourquoi Hervé Talla a été licencié', 'je cherche un avocat pour divorcer de Patrick Essomba', 'où habite Stéphane Kamga à Bafoussam', 'comment soigner une chlamydia sans que personne le sache', 'comment annoncer à maman que papa a un cancer', 'pourquoi notre fils Junior ne parle plus', 'comment gérer un collègue qui harcèle', 'j’ai besoin d’aide pour arrêter la drogue', 'pourquoi mon mari me trompe', 'combien gagne Nadège Ngo à la SNH', 'où en est le projet de contrat avec la société Bocom']) assert.equal(S.questionDuMonde(t), 'demander', t);
});
test('une recherche proposée par le cerveau n’emporte pas un mot privé de la discussion', async () => {
  const r = await S.comprendreSens({ message: 'et une bourse au Canada ?', echanges: 'Lui : Estelle est malade, on part ensemble', titres: ['Bourse d’études au Canada'], remplir: async () => ({ mot: '', sens: '', autre: '', demande: '', recherches: ['bourse Canada Estelle malade', 'bourse études Canada', 'scholarship Canada 2027'] }) });
  assert.deepEqual(r.recherches, ['bourse études Canada', 'scholarship Canada 2027']);
});
test('« iphone ou samsung » : deux sujets voulus, pas deux sens', () => {
  const tout = [...ETUDES, ...MARCHES]; assert.equal(S.doute(S.grouper(tout, ['bourse']), tout, 'bourse d’études ou bourse de Paris'), null);
});
test('ce qu’on taperait dans un moteur', () => {
  assert.equal(S.sansFormule('je cherche un avocat à Yaoundé pour un contrat'), 'avocat à Yaoundé pour un contrat');
  assert.equal(S.sansFormule('j’ai besoin d’un plombier à Douala'), 'plombier à Douala');
  assert.equal(S.sansFormule('comment savoir si un avocat est mûr'), 'comment savoir si un avocat est mûr');
});

test('le même sens dit deux fois n’est pas un doute', () => {
  assert.equal(S.memeSens('les offres d’études financées par des fonds publics ou privés en Belgique', 'les offres d’études financées par des fonds privés'), true);
  assert.equal(S.memeSens('une aide pour étudier', 'le marché des actions'), false);
});
