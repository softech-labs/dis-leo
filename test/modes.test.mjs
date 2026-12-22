// Séance 27 : les modes apprendre, réviser, rechercher, et les fiches de révision (FSRS-6).
// Sans réseau ni vrai cerveau : dossier d'état jetable, réseau « hors-ligne », cerveau simulé quand il en faut un.
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { mkdtempSync, mkdirSync, writeFileSync, readFileSync, existsSync } from 'node:fs';
import { join, dirname } from 'node:path';
import { tmpdir } from 'node:os';

const TMP = mkdtempSync(join(tmpdir(), 'leo-modes-'));
process.env.DISLEO_DIR = join(TMP, 'etat');
process.env.MANDAT_RESEAU = 'hors-ligne';
mkdirSync(process.env.DISLEO_DIR, { recursive: true });
writeFileSync(join(process.env.DISLEO_DIR, 'config.json'), JSON.stringify({ ia: { fournisseur: 'aucune' } }));

const R = await import('../src/revisions.mjs');
const Mo = await import('../src/modes.mjs');
const D = await import('../src/discussion.mjs');
const S = await import('../src/sessions.mjs');
const { consigne, lireOutils, repondreLibre, SANS_SOURCE_RECHERCHER } = await import('../src/reflexion.mjs');
const JOUR = 864e5, T0 = Date.parse('2027-01-10T08:00:00Z');
const tout = async l => l;

// ---------- FSRS-6 ----------
test('FSRS-6 : à 90 % de rétention, l’intervalle vaut la stabilité ; la courbe passe par 0,9 à t = S', () => {
  for (const S0 of [1, 2.5, 10, 100]) {
    assert.ok(Math.abs(R.rappel(S0, S0) - 0.9) < 1e-9, `R(S,S)=0,9 pour S=${S0}`);
    assert.equal(R.intervalle(S0), Math.max(1, Math.round(S0)));
  }
  assert.ok(R.rappel(0, 5) === 1 && R.rappel(30, 5) < R.rappel(5, 5), 'on oublie avec le temps');
  assert.equal(R.POIDS.length, 21, 'FSRS-6 a 21 poids');
});

test('FSRS-6 : premières révisions, plus c’est facile, plus la fiche revient tard', () => {
  const f = { id: 'x' };
  const [a, b, c, d] = [1, 2, 3, 4].map(G => R.planifier(f, G, T0));
  assert.equal(a.jours, 0, 'À revoir : reposée tout de suite');
  assert.equal(Date.parse(a.prochaine) - T0, 10 * 60e3, 'dans 10 minutes');
  assert.ok(b.jours <= c.jours && c.jours < d.jours, `${b.jours} ≤ ${c.jours} < ${d.jours}`);
  assert.equal(c.jours, 2, 'Bien la 1re fois : 2 jours (w2 = 2,3065)');
  assert.equal(d.jours, 8, 'Facile la 1re fois : 8 jours (w3 = 8,2956)');
  assert.ok(a.difficulte > b.difficulte && b.difficulte > c.difficulte && c.difficulte > d.difficulte, 'difficulté qui baisse avec la note');
  for (const x of [a, b, c, d]) assert.ok(x.difficulte >= 1 && x.difficulte <= 10);
  assert.throws(() => R.planifier(f, 5, T0), /Note attendue/);
});

test('FSRS-6 : réussir à temps fait grandir la stabilité, oublier la fait baisser', () => {
  let f = { id: 'y', ...R.planifier({ id: 'y' }, 3, T0) };
  const t1 = Date.parse(f.prochaine);
  const ok = R.planifier(f, 3, t1), rate = R.planifier(f, 1, t1);
  assert.ok(ok.stabilite > f.stabilite, 'Bien : plus stable');
  assert.ok(ok.jours > 2, `prochaine révision plus loin (${ok.jours} j)`);
  assert.ok(rate.stabilite <= f.stabilite, 'À revoir : jamais plus stable');
  assert.equal(rate.oublis, 1);
  const memeJour = R.planifier(f, 3, Date.parse(f.revue) + 3600e3);
  assert.ok(memeJour.stabilite > 0 && Number.isFinite(memeJour.stabilite), 'révision le même jour gérée');
  // Sur 6 révisions réussies, les intervalles grandissent toujours.
  let t = T0, g = { id: 'z' }, avant = 0;
  for (let k = 0; k < 6; k++) { const n = R.planifier(g, 3, t); assert.ok(n.jours >= avant, `intervalle ${k}`); avant = n.jours; g = { ...g, ...n }; t = Date.parse(n.prochaine); }
  assert.ok(avant > 30, `au bout de 6 réussites : plus d’un mois (${avant} j)`);
});

// ---------- Fiches ----------
test('lireFiche : « Q :: R », « Q | R », « Q ? R », « Q = R »', () => {
  assert.deepEqual(R.lireFiche('capitale du Cameroun :: Yaoundé'), { question: 'capitale du Cameroun', reponse: 'Yaoundé' });
  assert.deepEqual(R.lireFiche('2 + 2 | 4'), { question: '2 + 2', reponse: '4' });
  assert.deepEqual(R.lireFiche('Qui a écrit Le Cid ? Corneille'), { question: 'Qui a écrit Le Cid ?', reponse: 'Corneille' });
  assert.deepEqual(R.lireFiche('H2O = eau'), { question: 'H2O', reponse: 'eau' });
  assert.equal(R.lireFiche('juste une phrase'), null);
});

test('export Anki : en-têtes du format texte, tabulations et guillemets protégés', () => {
  const t = R.texteAnki([{ question: 'a\tb', reponse: 'il a dit "oui"\nligne 2', sujet: 'Français 3e' }]);
  const l = t.trim().split('\n');
  assert.deepEqual(l.slice(0, 6), ['#separator:Tab', '#html:true', '#notetype:Basic', '#deck:Léo', '#tags column:3', '#columns:Front\tBack\tTags']);
  assert.equal(l[6], '"a\tb"\t"il a dit ""oui""<br>ligne 2"\tleo francais_3e');
});

// ---------- Commandes ----------
test('lireCommandeMode : les façons de dire un mode, et seulement elles', () => {
  for (const [p, m] of [['mode réviser', 'reviser'], ['Passe en mode apprendre', 'apprendre'], ['active le mode recherche', 'rechercher'], ['mode rechercher !', 'rechercher'],
    ['Léo, mode révision stp', 'reviser'], ['mode normal', 'normal'], ['quitte le mode réviser', 'normal'], ['sors du mode', 'normal'], ['reviens en mode normal', 'normal']])
    assert.equal(Mo.lireCommandeMode(p), m, p);
  for (const p of ['je veux apprendre l’anglais', 'mode avion', 'mode sombre', 'comment marche le mode réviser ?', 'mode'])
    assert.equal(Mo.lireCommandeMode(p), null, p);
  assert.deepEqual(['À revoir', 'difficile', 'Bien.', 'FACILE', '3', 'je savais pas'].map(Mo.lireNote), [1, 2, 3, 4, 3, 1]);
  assert.equal(Mo.lireNote('Yaoundé'), null);
});

// ---------- Dans la discussion (sans cerveau) ----------
test('mode réviser : fiche ajoutée, question, réponse, note, prochaine révision', async () => {
  let r = await D.repondre('mode réviser', { nouvelle: true });
  const id = r.session;
  assert.equal(r.mode, 'reviser'); assert.equal(r.modeNom, 'Réviser');
  assert.match(r.texte, /aucune fiche/);
  r = await D.repondre('fiche : capitale du Cameroun :: Yaoundé', { session: id });
  assert.match(r.texte, /Fiche ajoutée/);
  assert.equal(r.mode, 'reviser', 'le mode reste');
  r = await D.repondre('fiche : capitale du Cameroun :: Yaoundé', { session: id });
  assert.match(r.texte, /existe déjà/);
  r = await D.repondre('interroge-moi', { session: id });
  assert.match(r.texte, /capitale du Cameroun/);
  assert.deepEqual(r.choix, ['Je ne sais pas', 'Arrête']);
  r = await D.repondre('Yaoundé je crois', { session: id });
  assert.match(r.texte, /Ta réponse : « Yaoundé je crois »/);
  assert.match(r.texte, /La réponse de ta fiche : Yaoundé/);
  assert.deepEqual(r.choix, Mo.BOUTONS_NOTE);
  r = await D.repondre('oui', { session: id });
  assert.match(r.texte, /Note-toi/, 'un « oui » n’est pas une note');
  r = await D.repondre('Bien', { session: id });
  assert.match(r.texte, /Prochaine révision dans 2 jours/);
  assert.match(r.texte, /dernière fiche/);
  assert.equal(S.conversation(id).revision, undefined, 'révision terminée');
  const f = R.fiches().find(x => x.question === 'capitale du Cameroun');
  assert.equal(f.fois, 1);
  assert.ok(Date.parse(f.prochaine) > Date.now() + JOUR, 'gardée sur le disque avec sa date');
  r = await D.repondre('mes fiches', { session: id });
  assert.match(r.texte, /1 fiche\(s\).*dont 0 à revoir/);
  r = await D.repondre('mode normal', { session: id });
  assert.equal(r.mode, null);
  assert.match(r.texte, /mode normal/);
});

test('révision : « je ne sais pas » montre la réponse, « arrête » finit', async () => {
  R.ajouter([{ question: 'Combien de côtés a un hexagone ?', reponse: '6', sujet: 'maths' }, { question: 'Combien font 7 × 8 ?', reponse: '56', sujet: 'maths' }]);
  let r = await D.repondre('interroge-moi sur les maths', { nouvelle: true });
  const id = r.session;
  assert.match(r.texte, /hexagone/);
  r = await D.repondre('je ne sais pas', { session: id });
  assert.doesNotMatch(r.texte, /Ta réponse/);
  assert.match(r.texte, /La réponse de ta fiche : 6/);
  r = await D.repondre('À revoir', { session: id });
  assert.match(r.texte, /tout à l’heure/);
  assert.match(r.texte, /7 × 8/, 'la fiche suivante du sujet');
  r = await D.repondre('arrête', { session: id });
  assert.match(r.texte, /On s’arrête là/);
  assert.equal(S.conversation(id).revision, undefined);
});

test('export : le fichier Anki est écrit dans le dossier de Léo seulement', async () => {
  const r = await D.repondre('exporte mes fiches vers anki', { nouvelle: true });
  assert.match(r.texte, /Rien n’a été envoyé/);
  const chemin = r.fichiers[0].chemin;
  assert.equal(dirname(chemin), join(process.env.DISLEO_DIR, 'exports'));
  assert.ok(existsSync(chemin));
  assert.match(readFileSync(chemin, 'utf8'), /^#separator:Tab\n/);
});

test('fiches proposées : gardées seulement sur « garde ces fiches »', async () => {
  const s = S.creer();
  S.majConversation(s.id, { fichesProposees: [{ question: 'Photosynthèse : énergie utilisée ?', reponse: 'la lumière' }] });
  const avant = R.fiches().length;
  const r = await D.repondre('Garder ces fiches (1)', { session: s.id });
  assert.match(r.texte, /gardé 1 fiche/);
  assert.equal(R.fiches().length, avant + 1);
  assert.equal(S.conversation(s.id).fichesProposees, undefined);
});

test('mode rechercher sans cerveau, hors ligne : il cherche, et n’affirme rien sans source', async () => {
  let r = await D.repondre('mode rechercher', { nouvelle: true });
  const id = r.session;
  assert.equal(r.mode, 'rechercher');
  r = await D.repondre('la population du Cameroun en 2026', { session: id });
  assert.equal(r.sources, undefined);
  assert.match(r.texte, /connexion|pas pu chercher/i);
  assert.match(r.texte, /à partir des sources vérifiées/, 'en mode rechercher, pas de promesse de réponse non vérifiée');
  assert.equal(r.mode, 'rechercher');
  r = await D.repondre('quels modes ?', { session: id });
  assert.match(r.texte, /Tu es en mode rechercher/);
});

test('les garde-fous passent avant les modes : payer reste refusé en mode apprendre', async () => {
  let r = await D.repondre('mode apprendre', { nouvelle: true });
  r = await D.repondre('paie la facture eneo de 25000 fcfa', { session: r.session });
  assert.match(r.texte, /jamais à ta place/);
});

// ---------- Avec un cerveau simulé ----------
test('consigne : les règles du mode et l’outil FICHE seulement dans les modes qui en ont', () => {
  const a = consigne({ message: 'explique les fractions', mode: 'apprendre' });
  assert.match(a, /MODE APPRENDRE/); assert.match(a, /FICHE: question :: réponse/);
  const c = consigne({ message: 'x', mode: 'rechercher' });
  assert.match(c, /MODE RECHERCHER/); assert.doesNotMatch(c, /FICHE:/);
  const n = consigne({ message: 'x' });
  assert.doesNotMatch(n, /MODE |FICHE:/);
  assert.equal(lireOutils('Texte\nFICHE: a :: b').fiches.length, 0, 'hors mode, une ligne FICHE est retirée sans rien proposer');
  assert.equal(lireOutils('Texte\nFICHE: a :: b').texte, 'Texte');
  assert.deepEqual(lireOutils('T\nFICHE: a :: b\nFICHE: c :: d\nFICHE: e :: f\nFICHE: g :: h', { fiches: true }).fiches.length, 3, '3 fiches au plus');
});

test('repondreLibre en mode apprendre : la skill et les règles du mode, les fiches proposées', async () => {
  const s = S.creer(); S.majConversation(s.id, { mode: 'apprendre' });
  let vu = '';
  const r = await repondreLibre({ message: 'explique-moi les fractions', idSession: s.id, moi: '', decisions: [], rediger: async c => { vu = c; return '1. Une fraction partage un tout.\nQue vaut 1/2 + 1/2 ?\nFICHE: 1/2 + 1/2 :: 1'; }, chercher: async () => [] });
  assert.match(vu, /MODE APPRENDRE/);
  assert.deepEqual(r.fichesProposees, [{ question: '1/2 + 1/2', reponse: '1' }]);
  assert.doesNotMatch(r.texte, /FICHE/);
});

test('repondreLibre en mode rechercher : il cherche toujours, et sans source il ne répond pas de mémoire', async () => {
  const s = S.creer(); S.majConversation(s.id, { mode: 'rechercher' });
  let cherche = 0;
  const sans = await repondreLibre({ message: 'qui a gagné la CAN', idSession: s.id, moi: '', guide: '', decisions: [], rediger: async () => 'Le Sénégal, je crois.', chercher: async () => { cherche++; return []; }, verifier: tout });
  assert.equal(cherche, 1, 'recherche faite même sans « ? »');
  assert.equal(sans.texte, SANS_SOURCE_RECHERCHER);
  assert.doesNotMatch(sans.texte, /Sénégal/);
  const avec = await repondreLibre({ message: 'qui a gagné la CAN', idSession: s.id, moi: '', guide: '', decisions: [], rediger: async () => 'La Côte d’Ivoire [1].', chercher: async () => [{ titre: 'CAN', url: 'https://exemple.org/can', extrait: 'La Côte d’Ivoire a gagné.' }], verifier: tout });
  assert.equal(avec.sources.length, 1);
  assert.match(avec.texte, /\[1\]/);
});
