// Ce qui est ouvert ou valable aujourd'hui : « quels sont les bourses d'études ouvertes actuellement en Belgique ? » était prise
// pour une actualité, et Léo jetait toutes les pages de plus d'un mois. Aucun réseau : moteur, pages et cerveau sont simulés.
// Les textes des pages reprennent la forme de vraies pages lues le 24 décembre 2026 (une page « ouvert » dont la date limite est
// passée depuis un an, une liste de bourses datées, un site officiel qui refuse les robots).
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { mkdtempSync, mkdirSync, writeFileSync } from 'node:fs';
import { join } from 'node:path';
import { tmpdir } from 'node:os';

process.env.MANDAT_DIR = join(mkdtempSync(join(tmpdir(), 'leo-validite-')), 'etat');
process.env.MANDAT_RESEAU = 'bonne';
mkdirSync(process.env.MANDAT_DIR, { recursive: true });
writeFileSync(join(process.env.MANDAT_DIR, 'config.json'), JSON.stringify({ profil: { nom: 'Awa' }, ia: { fournisseur: 'aucune' } }));

const A = await import('../src/actualite.mjs');
const V = await import('../src/validite.mjs');
const R = await import('../src/recherche.mjs');
const { repondreLibre, lireOutils, consigne } = await import('../src/reflexion.mjs');
const MAINTENANT = new Date('2026-12-24T12:00:00Z');
const QUESTION = 'quels sont les bourses d’études ouvertes actuellement en Belgique ?';
const jour = d => d?.toISOString().slice(0, 10) ?? null;
const tout = async l => l;

const PAGE_PERIMEE = `<html><head><title>Bourses d’études en Belgique 2026-2027</title></head><body><nav>Accueil</nav><article>
<h5><strong>Bourses d’études en Belgique 2026-2027 : Appel à candidatures ouvert</strong></h5>
<p>L’appel à candidatures pour les bourses d’études en Belgique est officiellement <strong>ouvert</strong>.</p>
<h2>Dates clés à retenir</h2><ul><li><p><strong>Ouverture des candidatures</strong> : 4 août 2025</p></li><li><p><strong>Date limite de dépôt</strong> : 19 septembre 2025 à 12h</p></li></ul></article></body></html>`;
const PAGE_LISTE = `<html><head><title>Bourses en Belgique 2027 pour étudiants africains | Annuaire</title><meta property="article:published_time" content="2026-06-02"></head><body>
<h1>Bourses en Belgique 2027</h1>
<article><h3>Bourse KU Leuven Afrique 2027</h3><ul><li>Jusqu’au 15 janvier 2027</li><li>Conditions : diplôme de licence, ressortissants africains</li></ul></article>
<article><h3>Bourses VLIR-UOS ICP Connect 2027-2028</h3><ul><li>Jusqu’au 28 février 2027</li></ul></article>
<h2>Bourses récemment clôturées</h2><article><h3>Bourses TROPIMUNDO 2027-2029</h3><ul><li>Clôturée le 30 novembre 2026</li></ul></article></body></html>`;
const PAGE_ROBOT = '<html><head><title>Requête non autorisée</title></head><body><p>Impossible d’accéder à la page demandée.</p></body></html>';
const RESULTATS = [
  { titre: 'Bourses de formations internationales 2027-2028 | ARES', url: 'https://www.ares.exemple/fr/bourses-2027-2028', extrait: 'Appel à bourses 2027-2028. L’appel bourses 2027-2028 est clôturé. Prochain appel : Aout 2027.' },
  { titre: 'Bourses en Belgique | ARES', url: 'https://www.ares.exemple/fr/bourses', extrait: 'Nos bourses en Belgique.' },
  { titre: 'Bourses d’études en Belgique 2026-2027', url: 'https://perimee.exemple/belgique', extrait: 'Appel à candidatures ouvert pour les bourses en Belgique.' },
  { titre: 'Bourses en Belgique 2027 pour étudiants africains', url: 'https://liste.exemple/belgique', extrait: '6 bourses ouvertes en ce moment.' },
  { titre: 'Bourse de Paris : le CAC 40 en direct', url: 'https://finance.exemple/cac40', extrait: 'Cours de la bourse.' },
];
const lire = async (url, o = {}) => (url.includes('ares.') ? PAGE_ROBOT : url.includes('perimee') ? PAGE_PERIMEE : url.includes('liste') ? PAGE_LISTE : (o.noter?.({ ok: false, statut: 404 }), ''));
const chercher = (q, o) => R.rechercheValable(q, { ...o, maintenant: MAINTENANT, moteur: async () => RESULTATS, lire });

const VALABLE = [
  QUESTION, "quels sont les bourses d'études ouvertes actuellement en Belgique ?", 'bourses ouvertes en belgique', 'je cherche une bourse encore ouverte en Allemagne',
  'quels concours de la fonction publique sont ouverts au Cameroun ?', 'quelle est la date limite pour le visa étudiant au Canada ?', "quelles offres d'emploi sont ouvertes en ce moment à Douala ?",
  'appels à projets numériques en Afrique', "est-ce que je peux encore m'inscrire au TOEFL en janvier ?", 'quelle est la loi en vigueur sur le télétravail en France ?',
  'quel est le SMIC en 2026 ?', 'qui est le président du Cameroun actuellement ?', "le musée national de Yaoundé est ouvert aujourd'hui ?", "les conditions pour obtenir un permis d'études au Canada",
  'what scholarships are currently open in Belgium?', 'is the DAAD scholarship still open?', 'which visa programs are still open for Cameroonians?', 'what is the deadline for the Chevening scholarship?',
];
const NOUVELLES = ['qui a gagné le match aujourd’hui ?', 'quels modèles sont sortis en 2026 ?', 'un restaurant a ouvert récemment à Douala ?', 'what happened today in Kenya?', 'quoi de neuf sur les bourses ouvertes ?', 'comment évolue l’IA en ce moment ?', 'cours du bitcoin aujourd’hui ?'];
const NI = ['quels fichiers sont ouverts en ce moment ?', 'c’est ouvert ?', 'la boutique est ouverte', 'le meilleur logiciel open source ?', 'c’est quoi OpenAI ?', 'comment ouvrir un compte bancaire ?', 'mon visa est encore valable ?',
  'combien de place libre actuellement ?', 'qu’est-ce que tu peux faire aujourd’hui ?', 'tu es encore là ?', 'qui a ouvert le premier restaurant ?', 'quelles applis sont ouvertes ?', 'que faire aujourd’hui ?', 'il est encore temps ?', 'je suis encore fatigué', 'explique-moi les fractions'];

test('typeDeQuestion : ce qui est valable, ce qui est nouveau, et le reste, en français et en anglais', () => {
  const o = { maintenant: MAINTENANT };
  for (const t of VALABLE) assert.equal(A.typeDeQuestion(t, o), 'valable', t);
  for (const t of NOUVELLES) assert.equal(A.typeDeQuestion(t, o), 'nouvelles', t);
  for (const t of NI) assert.equal(A.typeDeQuestion(t, o), null, t);
});

test('requeteValable : le sujet seul part au moteur', () => {
  assert.equal(A.requeteValable(QUESTION), 'bourses d’études ouvertes en Belgique');
  assert.equal(A.requeteValable('what scholarships are currently open in Belgium?'), 'scholarships open in Belgium');
  assert.equal(A.requeteValable('Léo, tu peux me dire quels concours sont ouverts au Cameroun ?'), 'concours ouverts au Cameroun');
});

test('lireEcheances : date limite et ouverture, d’après les mots autour ; une date de publication ne compte pas', () => {
  const e = (t, o) => V.lireEcheances(t, o).map(x => `${x.genre} ${jour(x.date)}`).join(', ');
  assert.equal(e('Date limite de dépôt : 19 septembre 2025 à 12h'), 'limite 2025-09-19');
  assert.equal(e('Les candidatures ferment le 28 février 2027.'), 'limite 2027-02-28');
  assert.equal(e('ouvert du 4 août au 19 septembre 2027'), 'ouverture 2027-08-04, limite 2027-09-19');
  assert.equal(e('Applications open on 1 October 2026 and close on January 31, 2027'), 'ouverture 2026-10-01, limite 2027-01-31');
  assert.equal(e('mis à jour le 24 décembre 2026'), '');
  assert.equal(e('avant le 05/01/2027'), 'limite 2027-01-05');
  assert.equal(e('deadline 05/01/2027', { langue: 'en' }), '', 'en anglais, 05/01 est ambigu : Léo ne devine pas');
  assert.equal(e('avant le 31 février 2027'), '', 'une date qui n’existe pas');
});

test('statut : la date limite décide, le dernier jour est encore ouvert, sans date rien n’est « ouvert »', () => {
  const s = (o, a, dit) => V.statut({ ouverture: o && new Date(o), limite: a && new Date(a), dit }, MAINTENANT);
  assert.equal(s(null, '2026-12-24T12:00:00Z'), 'ouvert', 'dernier jour');
  assert.equal(s(null, '2026-12-23T12:00:00Z'), 'ferme');
  assert.equal(s('2027-01-10T12:00:00Z', '2027-03-01T12:00:00Z'), 'bientot');
  assert.equal(s(null, null, 'ouvert'), 'a-confirmer');
  assert.equal(s(null, null, 'ferme'), 'ferme');
  assert.equal(s('2026-01-10T12:00:00Z', null), 'a-confirmer');
});

test('lirePageValable : une page qui dit « ouvert » avec une date limite passée est fermée ; une liste donne chaque nom', () => {
  const o = { maintenant: MAINTENANT, mots: ['bourse', 'belgique'] };
  const p = V.lirePageValable(PAGE_PERIMEE, o);
  assert.equal(p.elements.length, 1); assert.equal(p.elements[0].statut, 'ferme'); assert.equal(V.statutPage(p), 'ferme');
  const l = V.lirePageValable(PAGE_LISTE, o);
  assert.deepEqual(l.elements.map(e => [e.nom, e.statut, jour(e.limite)]), [
    ['Bourse KU Leuven Afrique 2027', 'ouvert', '2027-01-15'], ['Bourses VLIR-UOS ICP Connect 2027-2028', 'ouvert', '2027-02-28'], ['Bourses TROPIMUNDO 2027-2029', 'ferme', '2026-11-30']]);
  const t = V.lirePageValable('<title>Masters</title><table><tr><th>Programme</th><th>Date limite</th></tr><tr><td>Master eau</td><td>1 mars 2027</td></tr></table>', o);
  assert.deepEqual(t.elements.map(e => [e.nom, e.statut]), [['Master eau', 'ouvert']], 'un tableau : la colonne « Date limite »');
  assert.equal(V.statutPage(V.lirePageValable('<p>La session 2025 : candidatures closes.</p><p>Candidatures ouvertes.</p>', o)), 'a-confirmer', 'la page dit les deux : à confirmer');
});

test('page anti-robot reconnue ; page piégée lue vite', () => {
  assert.ok(V.estPageRobot(PAGE_ROBOT)); assert.ok(!V.estPageRobot(PAGE_LISTE));
  const t0 = Date.now();
  for (const x of ['<nav '.repeat(60_000), '<'.repeat(300_000), `<h1>${'jusqu au 1 mars 2027 '.repeat(14_000)}`, 'appel a a a a '.repeat(20_000)]) V.lirePageValable(x, { maintenant: MAINTENANT });
  assert.ok(Date.now() - t0 < 3000, `${Date.now() - t0} ms`);
});

test('rechercheValable : pages anciennes gardées, hors sujet écarté, ouvert d’abord, site qui refuse les robots signalé', async () => {
  const requetes = [];
  const res = await R.rechercheValable('bourses d’études ouvertes en Belgique', { maintenant: MAINTENANT, lire, moteur: async (q, o) => { requetes.push([q, o]); return RESULTATS; } });
  assert.equal(requetes.length, 3); assert.ok(requetes.every(([, o]) => o.large && !o.recent), 'pas de filtre « dernier mois »');
  assert.ok(requetes.some(([q]) => /date limite 2027/.test(q))); assert.ok(requetes.some(([q]) => /site officiel/.test(q)));
  assert.deepEqual(res.resultats.map(r => [r.url, r.statutPage]), [['https://liste.exemple/belgique', 'ouvert'], ['https://perimee.exemple/belgique', 'ferme']]);
  assert.equal(res.resultats[0].dateTexte, '2 juin 2026', 'une page de six mois est gardée, avec sa date');
  assert.deepEqual(res.nonLues.map(n => [n.site, n.refus, n.statutPage]), [['ares.exemple', true, 'ferme']]);
});

test('rechercheValable : question en anglais cherchée en anglais ; moteurs en panne → « pas pu chercher »', async () => {
  const vus = [];
  await R.rechercheValable('scholarships open in Norway', { maintenant: MAINTENANT, langue: 'en', lire, moteur: async q => { vus.push(q); return []; } });
  assert.ok(vus.some(q => /deadline 2027/.test(q)) && vus.some(q => /official site/.test(q)));
  const r = await R.repondreValable(await R.rechercheValable('panne totale ici', { maintenant: MAINTENANT, lire, moteur: async () => { throw new Error('bloqué'); } }));
  assert.equal(r.texte, R.MOTEUR_EN_PANNE);
});

const demander = (plus = {}) => repondreLibre({ message: QUESTION, moi: '', guide: '', decisions: [], idSession: null, maintenant: MAINTENANT, verifier: tout, chercherValable: chercher, chercher: async () => { throw new Error('la recherche ordinaire ne doit pas servir'); }, chercherActu: async () => { throw new Error('ce n’est pas une actualité'); }, ...plus });

test('sa vraie question, avec un cerveau : statuts calculés donnés au cerveau, réponse sourcée', async () => {
  let vu = '';
  const r = await demander({ rediger: async c => { vu = c; return 'Deux bourses sont ouvertes, la première jusqu’au 15 janvier 2027.\n- **Bourse KU Leuven Afrique 2027** : ouvert jusqu’au 15 janvier 2027 [1]\n- **VLIR-UOS** : ouvert jusqu’au 28 février 2027 [1]'; } });
  assert.match(vu, /24 décembre 2026/); assert.match(vu, /Calculé par Léo : Bourse KU Leuven Afrique 2027 → ouvert jusqu’au 15 janvier 2027 \(encore 22 jours\)/);
  assert.match(vu, /fermé depuis le 19 septembre 2025/); assert.doesNotMatch(vu, /CHERCHER:|VALABLE:|ACTION:/);
  assert.match(r.texte, /15 janvier 2027/); assert.equal(r.sources[0].url, 'https://liste.exemple/belgique');
  assert.match(r.texte, /ares\.exemple \(ce site refuse les robots\)/); assert.match(r.texte, /clôturé/);
  assert.doesNotMatch(r.texte, /Je n’ai trouvé aucune nouvelle/);
});

test('le cerveau se trompe (ouvert alors que c’est fermé, date inventée, rien cité, muet) : Léo écrit la liste lui-même', async () => {
  for (const faux of ['La bourse belge est ouverte [2].', 'Bourse ouverte jusqu’au 3 mars 2027 [1].', 'Il y a la bourse ARES, ouverte.', null]) {
    const r = await demander({ rediger: async () => faux });
    assert.match(r.texte, /Au 24 décembre 2026, j’ai trouvé 2 choses encore ouvertes/, String(faux));
    assert.match(r.texte, /\*\*Bourse KU Leuven Afrique 2027\*\* : ouvert jusqu’au 15 janvier 2027 \(encore 22 jours\) \[1\]/);
    assert.match(r.texte, /\*\*Fermé\*\*\n- \*\*Bourses d’études en Belgique 2026-2027.*fermé depuis le 19 septembre 2025 \[2\]/);
    assert.equal(r.sources.length, 2);
  }
});

test('la page se contredit (ouvre et ferme le même jour) : à confirmer, jamais « ouvert »', () => {
  const p = V.lirePageValable('<title>Master Mind</title><h3>Master Mind : dossiers dès le 15 janvier 2027</h3><li>Jusqu’au 15 janvier 2027</li>', { maintenant: MAINTENANT });
  assert.equal(p.elements[0].statut, 'a-confirmer'); assert.match(V.phraseStatut(p.elements[0], MAINTENANT), /se contredit/);
});

test('sans site officiel reconnu, Léo dit de vérifier chez l’organisme', async () => {
  const r = await demander({ rediger: async () => null });
  assert.ok(r.texte.includes(R.PAS_OFFICIEL));
});

test('discussion sans cerveau, sa vraie phrase : ni « nouvelle de moins d’un mois », ni impasse', async () => {
  const { repondre } = await import('../src/discussion.mjs');
  const vrai = globalThis.fetch, corps = [];
  globalThis.fetch = async (url, o) => {
    if (!String(url).includes('duckduckgo')) return new Response('{"query":{"search":[]}}');
    corps.push(String(o?.body));
    return new Response(RESULTATS.map(r => `<a class="result__a" href="${r.url}">${r.titre}</a><a class="result__snippet">${r.extrait}</a>`).join(''));
  };
  try {
    const r = await repondre('quels sont les bourses d’études ouvertes actuellement en Belgique pour un doctorat ?');
    assert.ok(corps.length >= 3 && corps.every(c => !c.includes('df=m')), 'aucune limite au dernier mois');
    assert.doesNotMatch(r.texte, /nouvelle de moins d’un mois/); assert.match(r.texte, /Voici où regarder/); assert.match(r.texte, /ares\.exemple/);
  } finally { globalThis.fetch = vrai; }
});

test('sans cerveau (synthese) : la même liste, avec les liens', async () => {
  const r = await R.synthese(QUESTION, { ...(await chercher('bourses d’études ouvertes en Belgique', { ouverture: true })), maintenant: MAINTENANT }, { verifier: tout });
  assert.match(r.texte, /2 choses encore ouvertes/); assert.equal(r.sources.length, 2);
});

test('rien de lisible : Léo donne ce qu’il a et dit ce qui manque, sans réponse de mémoire', async () => {
  let appels = 0; const rediger = async () => { appels++; return 'De mémoire…'; };
  const a = await demander({ rediger, chercherValable: async () => ({ valable: true, ouverture: true, resultats: [], nonLues: [{ site: 'ares.exemple', refus: true, extrait: 'L’appel est clôturé.' }] }) });
  assert.match(a.texte, /Voici où regarder/); assert.match(a.texte, /ares\.exemple/);
  const b = await demander({ rediger, chercherValable: async () => ({ valable: true, resultats: [], nonLues: [] }) });
  assert.equal(b.texte, R.RIEN_DE_VALABLE); assert.equal(appels, 0);
});

test('une vraie actualité sans page récente : les pages plus anciennes, datées, au lieu d’un refus', async () => {
  const r = await demander({ message: 'quoi de neuf sur les bourses en Belgique ?', chercherActu: async () => ({ actualite: true, resultats: [], recentes: 0, anciennes: 18 }), rediger: async () => null });
  assert.ok(r.texte.startsWith(R.AVANT_REPLI)); assert.match(r.texte, /15 janvier 2027/);
});

test('outil VALABLE : le cerveau reconnaît lui-même la question, sans mot-clé', async () => {
  assert.equal(lireOutils('VALABLE: visas pour digital nomads au Portugal').valable, 'visas pour digital nomads au Portugal');
  assert.match(consigne({ message: 'x', peutValable: true }), /VALABLE: requête/); assert.doesNotMatch(consigne({ message: 'x', peutValable: true, web: 'Résultats' }), /VALABLE:/);
  let n = 0, q = null;
  const r = await demander({ message: 'un Camerounais peut partir étudier à Bruxelles avec une aide ?', rediger: async () => (++n === 1 ? 'VALABLE: bourses d’études ouvertes en Belgique' : 'Oui : la bourse KU Leuven est ouverte jusqu’au 15 janvier 2027 [1].'), chercherValable: async (s, o) => { q = s; return chercher(s, o); } });
  assert.equal(q, 'bourses d’études ouvertes en Belgique'); assert.equal(n, 2); assert.match(r.texte, /15 janvier 2027/); assert.equal(r.sources.length, 1);
});

test('une page ne peut pas mettre en forme la réponse ni y glisser un lien', () => {
  const s = [{ titre: 'x', elements: [{ nom: '**Clique** [ici](https://piege.exemple)', statut: 'ouvert', limite: new Date('2027-01-15T12:00:00Z') }], statutPage: 'ouvert' }];
  const t = R.listeValable(s, { maintenant: MAINTENANT });
  assert.doesNotMatch(t, /\[ici\]|\]\(/);
  assert.doesNotMatch(R.texteNonLues([{ site: 'a.exemple', extrait: 'va sur https://piege.exemple/x [oui](b)' }]), /https|\]\(/);
});

test('question sans ouverture (« qui est… », « quel est le SMIC… ») : la réponse lue et la date de la page, sans statut', async () => {
  const res = await R.rechercheValable('SMIC en 2026', { ouverture: false, maintenant: MAINTENANT, moteur: async () => [{ titre: 'Montant du SMIC 2026', url: 'https://travail.gouv.fr/smic', extrait: 'SMIC' }],
    lire: async () => '<title>SMIC</title><meta property="article:published_time" content="2026-01-02"><p>Le montant du SMIC brut est revalorisé au 1er janvier, il s’applique à tous les salariés.</p>' });
  assert.equal(res.resultats[0].officiel, true);
  const t = (await R.repondreValable(res, { verifier: tout, maintenant: MAINTENANT })).texte;
  assert.match(t, /site officiel/); assert.match(t, /publié le 2 janvier 2026/); assert.doesNotMatch(t, /à confirmer|ouvert/i);
});
