// Recherche approfondie (approfondie.mjs, dossier.mjs) : plusieurs tours, dossier classé, vie privée, pannes, arrêt.
// Aucun réseau : moteur, pages, vérification et cerveau sont simulés. Les organisations sont inventées (.exemple, .test).
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { mkdtempSync, mkdirSync, writeFileSync } from 'node:fs';
import { EventEmitter } from 'node:events';
import { syncBuiltinESMExports } from 'node:module';
import { join } from 'node:path';
import { tmpdir } from 'node:os';
import dns from 'node:dns/promises';
import https from 'node:https';

const DIR = join(mkdtempSync(join(tmpdir(), 'leo-approfondie-')), 'etat');
process.env.MANDAT_DIR = DIR;
process.env.MANDAT_RESEAU = 'bonne';
mkdirSync(DIR, { recursive: true });
writeFileSync(join(DIR, 'config.json'), JSON.stringify({ ia: { fournisseur: 'aucune' } }));

// Le vrai réseau est coupé : une requête oubliée se voit tout de suite. PAGES_WEB sert au test « Arrêter ».
const PAGES_WEB = new Map();
dns.lookup = async () => [{ address: '93.184.215.14', family: 4 }];
https.request = (o, fn) => {
  const req = new EventEmitter(), page = PAGES_WEB.get(`https://${o.hostname}${o.path}`);
  req.destroy = () => {}; req.end = () => setImmediate(() => {
    if (page === undefined) return req.emit('error', new Error('pas de réseau dans ce test'));
    const res = Object.assign(new EventEmitter(), { statusCode: 200, headers: { 'content-type': 'text/html' }, destroy() {} });
    fn(res); res.emit('data', Buffer.from(page)); res.emit('end');
  });
  return req;
};
syncBuiltinESMExports();
globalThis.fetch = async url => { throw new Error(`réseau interdit dans ce test : ${url}`); };

const A = await import('../src/approfondie.mjs');
const D = await import('../src/dossier.mjs');
const F = await import('../src/flux.mjs');
const R = await import('../src/recherche.mjs');
const S = await import('../src/sessions.mjs');
const { masquer } = await import('../src/memoire.mjs');

// ---------- Outils ----------
const MAINTENANT = new Date(2026, 11, 24, 13, 0); // midi passé, heure locale : pareil dans tous les fuseaux
const SUJET = 'bourses ouvertes en Belgique', MOTS = A.motsSujet(SUJET);
const page = (titre, corps) => `<html><head><title>${titre}</title></head><body><main><h1>${titre}</h1>${corps}</main></body></html>`;
const REMPLIR = '<p>Cette bourse aide des étudiants à venir étudier en Belgique pendant une année entière, avec un suivi par l’équipe du programme.</p>';
const resultat = (url, titre, extrait = 'Bourse d’études en Belgique.') => ({ url, titre, extrait });
// Un petit web : pages = { adresse: html | code d'erreur }, resultats = liste, ou fonction de la recherche.
function web(pages, resultats) {
  const requetes = [], lues = [];
  return { requetes, lues,
    moteur: async q => { requetes.push(q); return typeof resultats === 'function' ? resultats(q, requetes.length) : resultats; },
    lire: async (url, o = {}) => { lues.push(url); const p = pages[url]; if (typeof p === 'string') { o.noter?.({ ok: true, statut: 200, finale: url }); return p; } o.noter?.({ ok: false, statut: p || 404 }); return ''; },
    verifier: async l => l };
}
const chercher = (w, plus = {}) => A.rechercheApprofondie(SUJET, { maintenant: MAINTENANT, moteur: w.moteur, lire: w.lire, verifier: w.verifier, attenteMaj: 0, ...plus });
const infos = (url, html, plus = {}) => D.lireInfos(html, url, { mots: MOTS, maintenant: MAINTENANT, ...plus });
const assembler = (pages, plus = {}) => D.assembler(pages, { sujet: SUJET, mots: MOTS, maintenant: MAINTENANT, ...plus });
const fiches = d => D.toutesFiches(d);

const LISTE = 'https://annuaire.exemple/belgique', DETAIL = 'https://annuaire.exemple/bourse-koralia', OFFICIEL = 'https://www.koralia.ac.test/bourse-koralia';
const PAGE_KORALIA = page('Bourse Koralia 2027-2028', `${REMPLIR}<p>Date limite de candidature : 28 février 2027.</p><h2>Montant</h2><p>La bourse couvre une allocation de 1 150 € par mois.</p><h2>Conditions</h2><p>Être titulaire d’un diplôme de licence reconnu.</p><h2>Comment postuler</h2><p>Déposer sa candidature en ligne sur la plateforme de Koralia.</p>`);
const PAGE_LISTE = page('Bourses en Belgique pour étudiants', `<article><h3>Bourse Koralia 2027-2028</h3><p>Date limite : 28 février 2027.</p><p><a href="/bourse-koralia">Bourse Koralia, tous les détails</a></p></article>
<article><h3>Bourse Zéphyrine 2027</h3><p>Date limite : 15 janvier 2027.</p></article><article><h3>Bourse Ondulys 2026</h3><p>Clôturée le 30 novembre 2026.</p></article>${REMPLIR}`);
const PAGE_DETAIL = page('Bourse Koralia', `${REMPLIR}<p>Date limite de candidature : 28 février 2027.</p><p><a href="${OFFICIEL}">Site officiel de la bourse Koralia</a></p>`);
const WEB_KORALIA = { [LISTE]: PAGE_LISTE, [DETAIL]: PAGE_DETAIL, [OFFICIEL]: PAGE_KORALIA };

// ---------- 1. Plusieurs tours ----------
test('Plusieurs tours : la liste, puis la page suivie par son lien, puis le site officiel', async () => {
  const w = web(WEB_KORALIA, [resultat(LISTE, 'Bourses en Belgique')]);
  const { dossier: d } = await chercher(w);
  assert.deepEqual(w.lues, [LISTE, DETAIL, OFFICIEL], 'chaque page une seule fois, dans cet ordre');
  assert.equal(d.bilan.tours, 3); assert.equal(d.etat, 'fini');
  const k = fiches(d).find(f => /Koralia/.test(f.nom));
  assert.equal(k.lien.url, OFFICIEL); assert.equal(k.lien.officiel, undefined, 'l’écusson est réservé aux adresses reconnues'); assert.equal(k.lien.selon, 'annuaire.exemple'); assert.equal(k.meilleur, true);
  assert.match(k.montant.texte, /1 150 €/); assert.equal(d.sources[k.montant.n - 1].url, OFFICIEL, 'le montant cite la bonne page');
});

test('Plafonds : 6 pages par tour, 2 par site, jamais plus de PAGES_MAX ni de TOURS_MAX', async () => {
  const pages = {}, tout = [];
  for (let i = 0; i < 40; i++) { const u = `https://site${i}.exemple/bourse`; pages[u] = page(`Bourse Numéro${String.fromCharCode(97 + i % 26)}${i}x en Belgique`, `${REMPLIR}<p>Date limite : 1 mars 2027.</p>`); tout.push(resultat(u, `Bourse ${i} en Belgique`)); }
  const w = web(pages, tout), { dossier: d } = await chercher(w, { tours: 9 });
  assert.ok(w.lues.length <= A.PAGES_MAX, `${w.lues.length} pages`); assert.equal(new Set(w.lues).size, w.lues.length);
  assert.equal(d.bilan.pages, A.PAGES_MAX, 'avec assez de pages, il va jusqu’au plafond');
  const v = web(pages, tout); assert.equal((await chercher(v)).dossier.bilan.tours, A.TOURS_MAX);
  const memeSite = Array.from({ length: 8 }, (_, i) => resultat(`https://unseul.exemple/bourse-${i}`, 'Bourse en Belgique')), x = web({}, memeSite);
  await chercher(x, { tours: 1 }); assert.equal(x.lues.length, 2, 'deux pages au plus par site et par tour');
});

test('Un site qui refuse (403), un qui ne répond pas : dans « À ouvrir toi-même », avec la raison', async () => {
  const REFUS = 'https://bourses.gov.test/belgique', ROBOT = 'https://robot.ac.test/bourse', w = web({ [OFFICIEL]: PAGE_KORALIA, [REFUS]: 403, [ROBOT]: '<title>Just a moment</title><p>Are you a human?</p>' },
    [resultat(OFFICIEL, 'Bourse Koralia en Belgique'), resultat(REFUS, 'Bourses de Belgique', 'Bourses ouvertes en Belgique.'), resultat(ROBOT, 'Bourse Robotix en Belgique'), resultat('https://perdue.ac.test/bourse', 'Bourse Perdue en Belgique')]);
  const { dossier: d } = await chercher(w);
  const r = d.aOuvrir.find(x => x.url === REFUS); assert.match(r.raison, /refuse les robots/); assert.match(r.dit, /Bourses ouvertes en Belgique/);
  assert.match(d.aOuvrir.find(x => x.url === ROBOT).raison, /refuse les robots/);
  assert.ok(!d.aOuvrir.some(x => /perdue/.test(x.url)), 'une page disparue (404) n’est pas proposée');
  assert.equal(w.lues.filter(u => u === REFUS).length, 1, 'il n’insiste pas');
  assert.ok(!d.sources.some(s => s.url === REFUS), 'une page non lue n’est jamais une source');
});

test('Un lien écrit à l’ancienne (« %E9 ») dans une page n’arrête pas toute la recherche', async () => {
  const w = web({ [OFFICIEL]: PAGE_KORALIA.replace('</main>', '<p><a href="/candidature-%E9tudiant">Candidature à la bourse</a></p></main>') }, [resultat(OFFICIEL, 'Bourse Koralia en Belgique')]);
  assert.equal(fiches((await chercher(w)).dossier).length, 1);
});

// ---------- 2. Regrouper, classer ----------
test('Le même programme sur deux sites : une seule fiche, le site officiel en lien principal', () => {
  const a = assembler([infos('https://blog.exemple/koralia', PAGE_DETAIL), { ...infos(OFFICIEL, PAGE_KORALIA), officiel: true }]);
  assert.equal(fiches(a).length, 1); const f = fiches(a)[0];
  assert.equal(f.lien.url, OFFICIEL); assert.equal(f.statut, 'ouvert'); assert.equal(f.jours, 66); assert.equal(a.pages[f.sources[0] - 1].url, OFFICIEL);
});

test('Deux lignes d’une même page ne sont jamais fusionnées', () => {
  const p = infos(LISTE, page('Bourses en Belgique', `<h3>Bourse Koralia Master</h3><p>Date limite : 1 mars 2027.</p><h3>Bourse Koralia Doctorat</h3><p>Date limite : 5 avril 2027.</p>${REMPLIR}`));
  const f = fiches(assembler([p])); assert.equal(f.length, 2);
  assert.match(f.find(x => /Master/.test(x.nom)).statutTexte, /1er mars 2027/); assert.match(f.find(x => /Doctorat/.test(x.nom)).statutTexte, /5 avril 2027/);
});

test('L’édition de l’an passé ne donne pas la date, et ne compte pas comme une contradiction', () => {
  const vieux = infos('https://blog.exemple/koralia-2026', page('Bourse Koralia 2025-2026', `${REMPLIR}<p>Date limite de candidature : 28 février 2026.</p>`));
  const f = fiches(assembler([vieux, infos('https://neuf.exemple/koralia', PAGE_KORALIA)]));
  assert.equal(f.length, 1); assert.equal(f[0].statut, 'ouvert'); assert.match(f[0].statutTexte, /28 février 2027/); assert.ok(!f[0].attention.some(x => /même date/.test(x.texte)));
});

test('Clôturé → groupe « Fermé », après les pistes ouvertes et jamais « meilleur »', () => {
  const clos = infos('https://ondulys.exemple/bourse', page('Bourse Ondulys', `${REMPLIR}<p>Clôturée le 30 novembre 2026.</p>`));
  const a = assembler([clos, infos(OFFICIEL, PAGE_KORALIA)]);
  assert.deepEqual(a.groupes.map(g => [g.id, g.fiches.map(f => f.lien.site)]), [['ouvert', ['koralia.ac.test']], ['ferme', ['ondulys.exemple']]]);
  assert.ok(!fiches(assembler([clos]))[0].meilleur);
});

const datee = (site, date) => infos(`https://${site}.exemple/k`, page('Bourse Koralia', `${REMPLIR}<p>Date limite de candidature : ${date}.</p>`));
test('Deux sites, deux dates : Léo le dit, et garde la plus proche', () => {
  const f = fiches(assembler([datee('un', '28 février 2027'), datee('deux', '15 mars 2027')]))[0];
  assert.match(f.attention[0].texte, /ne donnent pas la même date/); assert.match(f.attention[0].texte, /28 février 2027/); assert.match(f.attention[0].texte, /15 mars 2027/); assert.match(f.statutTexte, /28 février/, 'la plus proche, la plus prudente');
});

test('Une date passée sur un site, à venir sur l’autre : « à confirmer », pas « fermé »', () => {
  assert.equal(fiches(assembler([datee('un', '10 décembre 2026'), datee('deux', '15 janvier 2027')]))[0].statut, 'a-confirmer');
});

// ---------- 3. Pour toi ----------
const conditions = (...l) => infos(OFFICIEL, page('Bourse Koralia', `${REMPLIR}<p>Date limite de candidature : 28 février 2027.</p><h2>Conditions</h2>${l.map(x => `<p>${x}</p>`).join('')}`));
const pourToi = (p, profil) => fiches(assembler([p], { profil }))[0];

test('« Pour toi » : ton pays est, ou n’est pas, dans la liste des pays acceptés', () => {
  const p = conditions('Pays acceptés : Bénin, Cameroun, Sénégal, Togo, Maroc et Rwanda peuvent participer.');
  const oui = pourToi(p, { ville: 'Douala' }); assert.deepEqual(oui.pourToi.map(x => x.bon), [true]); assert.match(oui.pourToi[0].texte, /Cameroun/); assert.equal(oui.meilleur, true);
  const non = pourToi(p, { ville: 'Nairobi' }); assert.equal(non.pourToi[0].bon, false); assert.ok(!non.meilleur);
  assert.deepEqual(pourToi(p, { ville: 'Villeinconnue' }).pourToi, [], 'pays inconnu : Léo ne devine pas');
});

test('« Pour toi » : diplôme trop ancien, ou « déjà un master » → non, et jamais « meilleur »', () => {
  const vieux = pourToi(conditions('Le diplôme de licence doit dater de moins de 5 ans.'), { experience: 'Master en gestion obtenu en 2015' });
  assert.match(vieux.pourToi[0].texte, /2015 dépasse la limite de 5 ans/); assert.equal(vieux.pourToi[0].bon, false); assert.ok(!vieux.meilleur);
  const deja = pourToi(conditions('Attention : les personnes qui ont déjà un diplôme de master sont exclues.'), { notes: ['J’ai obtenu un master en 2024'] });
  assert.ok(deja.pourToi.some(x => x.bon === false && /déjà un master/.test(x.texte))); assert.ok(!deja.meilleur);
});

test('« Déjà un master » demandé ou facultatif : la page n’écarte personne', () => {
  for (const c of ['Avoir déjà un master n’est pas obligatoire pour cette bourse.', 'Il faut déjà avoir un master : les dossiers incomplets ne sont pas lus.']) assert.ok(!pourToi(conditions(c), { notes: ['J’ai obtenu un master en 2024'] }).pourToi.some(x => x.bon === false), c);
});

test('La piste qui ne te convient pas passe derrière, et le résumé le dit', () => {
  const autre = infos('https://zephyrine.exemple/b', page('Bourse Zéphyrine', `${REMPLIR}<p>Date limite de candidature : 1 avril 2027.</p>`));
  const a = assembler([conditions('Attention : les personnes qui ont déjà un diplôme de master sont exclues.'), autre], { profil: { notes: ['J’ai obtenu un master en 2024'] } });
  assert.match(fiches(a)[0].nom, /Zéphyrine/); assert.equal(fiches(a)[0].meilleur, true);
  const t = D.essentiel({ genre: 'ouverture', groupes: a.groupes, sources: a.pages }, { maintenant: MAINTENANT }); assert.match(t, /2 pistes ouvertes/); assert.match(t, /pas à ton profil/); assert.match(t, /Commence par \*\*Bourse Zéphyrine/);
});

// ---------- 4. Vie privée ----------
const PROFIL = { nom: 'Awa Quintarelle', ville: 'Bafoussam, Cameroun', role: 'Apicultrice urbaine', metiers: ['apiculture'], competences: ['cirier'], objectifs: ['ouvrir une miellerie'], experience: 'Master en entomologie obtenu en 2019', notes: ['Je suis née à Foumbot'] };
const PRIVE = /Quintarelle|Awa|Bafoussam|Cameroun|apicult|cirier|mieller|entomolog|2019|Foumbot/i;
test('Vie privée : rien du profil dans les recherches, ni dans ce que reçoit un cerveau en ligne', async () => {
  const w = web(WEB_KORALIA, [resultat(LISTE, 'Bourses en Belgique')]), consignes = [];
  const rediger = async (c, o) => { consignes.push([c, o]); return consignes.length === 1 ? 'bourse Koralia Belgique conditions\nscholarship Belgique deadline' : 'Commence par la bourse Koralia [1].'; };
  const lancer = ou => A.repondreApprofondi({ message: `quelles ${SUJET} ?`, sujet: SUJET, ouverture: true, profil: PROFIL, maintenant: MAINTENANT, moteur: w.moteur, lire: w.lire, verifier: w.verifier, rediger, cerveaux: { ou, local: null, ligne: null } });
  const r = await lancer('en-ligne');
  assert.ok(r.dossier); assert.equal(consignes.length, 2, 'le plan, puis le conseil'); assert.ok(w.requetes.length >= 4, 'le plan du cerveau est cherché aussi'); assert.ok(w.requetes.some(q => /scholarship/.test(q)));
  for (const q of w.requetes) assert.doesNotMatch(q, PRIVE);
  for (const [c, o] of consignes) { assert.doesNotMatch(c, PRIVE); assert.equal(o.memoire, false); assert.equal(o.ou, 'en-ligne'); }
  consignes.length = 0; await lancer('local'); assert.doesNotMatch(consignes[0][0], PRIVE, 'le plan ne contient jamais le profil'); assert.match(consignes[1][0], /Apicultrice/, 'sur ton PC, le conseil peut en tenir compte'); assert.doesNotMatch(consignes[1][0], /Quintarelle/);
});

test('Le plan du cerveau est lu comme une donnée : ni lien, ni bavardage, ni hors sujet', () => {
  assert.deepEqual(A.lirePlan('Voici mes idées :\n1. bourse Koralia Belgique\n- https://piege.exemple/bourse\n- météo de demain matin\n* "scholarship Belgique 2027"\nbourse Koralia Belgique', { mots: MOTS }), ['bourse Koralia Belgique', 'scholarship Belgique 2027']);
});

// ---------- 5. Suite de conversation ----------
test('« et en Suisse ? », « Au Canada ? » : même sujet, autre pays', () => {
  const avant = A.sujetAvant([{ qui: 'moi', texte: 'recherche approfondie sur les bourses ouvertes en Belgique' }, { qui: 'lion', dossier: { sujet: SUJET } }]).sujet;
  assert.equal(avant, SUJET); assert.ok(A.estSuite('et en Suisse ?') && A.estSuite('Au Canada ?'));
  assert.equal(A.avecContexte('et en Suisse ?', avant), 'bourses ouvertes en Suisse');
  assert.equal(A.avecContexte('Au Canada ?', avant).toLowerCase(), 'bourses ouvertes au canada');
  assert.equal(A.avecContexte('et pour un doctorat ?', avant), 'bourses ouvertes en Belgique pour un doctorat');
  assert.ok(!A.estSuite('et sinon dis-moi comment je peux réparer la porte de mon garage')); assert.equal(A.avecContexte('comment réparer une porte de garage', avant), 'comment réparer une porte de garage');
});

test('Après un dossier, « au revoir » ou « et merci ! » ne relance pas une recherche', async () => {
  const { repondre } = await import('../src/discussion.mjs'); process.env.MANDAT_RESEAU = 'hors-ligne';
  try {
    for (const m of ['au revoir', 'et merci !', 'et ouvre la calculatrice']) {
      const id = S.creer().id; S.ajouter(id, 'moi', SUJET); S.ajouter(id, 'lion', 'Voici.', { dossier: exemple() });
      const r = await repondre(m, { session: id }); assert.doesNotMatch(r.texte, /recherche approfondie/, `« ${m} » a relancé une recherche`);
    }
  } finally { process.env.MANDAT_RESEAU = 'bonne'; }
});

// ---------- 6. Panne ----------
test('Moteur bloqué et l’autre vide : l’écran dit quoi faire, sans mot technique, et jamais « rien trouvé »', async () => {
  const moteur = async (q, o) => { o.noter({ moteur: 'DuckDuckGo', etat: 'bloque', n: 0 }); o.noter({ moteur: 'Wikipédia', etat: 'vide', n: 0 }); return []; };
  const r = await A.repondreApprofondi({ message: SUJET, sujet: SUJET, profil: null, maintenant: MAINTENANT, moteur, lire: async () => '', cerveaux: { ou: null } });
  assert.equal(r.dossier, undefined); assert.match(r.texte, /Ce n’est pas ta question/); assert.deepEqual(r.choix, [A.REESSAYER]); assert.match(r.bouton.url, /^https:\/\/duckduckgo\.com\/\?q=/);
  assert.doesNotMatch(`${r.texte} ${r.choix} ${r.bouton.label}`, /rien trouvé|aucun résultat|robot|moteur|DuckDuckGo|Ollama|clé|cerveau/i); assert.equal(r.reprise.echec, true); assert.equal(r.reprise.question, SUJET);
});

test('DuckDuckGo bloque : Léo le respecte, plus aucune demande pendant 10 minutes', async () => {
  const vrai = globalThis.fetch; let ddg = 0; const etats = [];
  globalThis.fetch = async u => { if (/duckduckgo/.test(u)) { ddg++; return new Response('<div class="anomaly-modal">Unfortunately, bots use DuckDuckGo too.</div>', { status: 202 }); } return Response.json({ query: { search: [] } }); };
  try {
    R.oublierReposDdg(); const o = { large: true, poli: true, noter: x => etats.push(x) };
    await Promise.all([R.moteurWeb('bourse a', o), R.moteurWeb('bourse b', o), R.moteurWeb('bourse c', o)]);
    assert.equal(ddg, 1, 'une seule demande, pas trois'); assert.ok(R.reposDdg() > new Date()); assert.equal(etats.filter(x => x.moteur === 'DuckDuckGo' && x.etat === 'bloque').length, 3);
    assert.match(R.raisonVide(etats, 0), /pris pour un robot/);
  } finally { globalThis.fetch = vrai; R.oublierReposDdg(); }
});

// ---------- 7. Arrêter ----------
test('« Arrêter » en cours de route : la discussion garde le dossier partiel, sans un mot inventé', async () => {
  const { repondre, REPONSE_ARRETEE } = await import('../src/discussion.mjs'), vrai = globalThis.fetch, ctrl = new AbortController(); let vus = 0;
  PAGES_WEB.set(OFFICIEL, PAGE_KORALIA); writeFileSync(join(DIR, 'cles-recherche.json'), JSON.stringify({ ollama: 'cle-inventee-0123456789' }));
  globalThis.fetch = async u => { if (String(u) !== 'https://ollama.com/api/web_search') throw new Error('réseau interdit'); return Response.json({ results: [{ title: 'Bourse Koralia en Belgique', url: OFFICIEL, content: 'Bourse' }] }); };
  try {
    await assert.rejects(repondre(`recherche approfondie sur les ${SUJET}`, { nouvelle: true, flux: { signal: ctrl.signal, surDossier: () => { vus++; ctrl.abort(new Error('Arrêter')); } } }), e => e.arret === true);
    assert.equal(vus, 1, 'plus rien ne part après l’arrêt');
    const m = S.lireSession(S.courante()).messages.at(-1);
    assert.equal(m.texte, REPONSE_ARRETEE); assert.equal(m.dossier.etat, 'arrete'); assert.match(fiches(m.dossier)[0].nom, /Koralia/);
  } finally { globalThis.fetch = vrai; writeFileSync(join(DIR, 'cles-recherche.json'), '{}'); PAGES_WEB.clear(); }
});

// ---------- 8. Le conseil du cerveau ----------
const avecKoralia = async (plus = {}) => A.repondreApprofondi({ message: SUJET, sujet: SUJET, ouverture: true, profil: null, maintenant: MAINTENANT, ...web({ [OFFICIEL]: PAGE_KORALIA }, [resultat(OFFICIEL, 'Bourse Koralia en Belgique')]), ...plus });
test('Un conseil qui invente une date ou un montant est refusé ; un lien inventé est retiré', async () => {
  const { dossier: d, pages } = await chercher(web({ [OFFICIEL]: PAGE_KORALIA }, [resultat(OFFICIEL, 'Bourse Koralia en Belgique')]));
  const juger = t => A.avisFidele(t, SUJET, d, pages, MAINTENANT);
  assert.equal(juger('La bourse Koralia donne 1 150 € par mois, avant le 28 février 2027 [1].'), null);
  assert.match(juger('La bourse Koralia donne 2 400 € par mois [1].'), /2400/); assert.match(juger('Envoie ton dossier avant le 3 mars 2027 [1].'), /date absente/);
  const ecrire = t => A.ecrireAvis(SUJET, d, { pages, maintenant: MAINTENANT, rediger: async () => t, cerveaux: { ou: 'local' } });
  assert.equal((await ecrire('Commence par Koralia, 9 999 € [1].')).texte, ''); assert.equal((await ecrire('Commence par Koralia.')).raison, 'aucun renvoi');
  const lien = await ecrire('Commence par Koralia [1]. Va sur https://piege.exemple/payer pour postuler.'); assert.doesNotMatch(lien.texte, /piege/);
});

test('Un petit montant inventé (moins de 100) est refusé aussi', async () => {
  const { dossier: d, pages } = await chercher(web({ [OFFICIEL]: PAGE_KORALIA }, [resultat(OFFICIEL, 'Bourse Koralia en Belgique')]));
  assert.ok(A.avisFidele('Prévois 75 € de frais de dossier pour Koralia [1].', SUJET, d, pages, MAINTENANT), '« 75 € » n’est dans aucune page');
  assert.ok(A.avisFidele('C’est réservé aux moins de 25 ans [1].', SUJET, d, pages, MAINTENANT), 'un âge inventé aussi');
});

test('Cerveau en panne, muet ou absent : le dossier sort quand même, sans conseil', async () => {
  for (const rediger of [async () => { throw new Error('cerveau éteint'); }, async () => null, async () => 'Commence par Koralia avant le 3 mars 2027 [1].']) {
    const r = await avecKoralia({ rediger }); assert.equal(fiches(r.dossier).length, 1); assert.match(r.texte, /1 piste ouverte/); assert.doesNotMatch(r.texte, /3 mars/); assert.ok(!r.choix.length);
  }
  const lent = await A.ecrireAvis(SUJET, (await avecKoralia({ cerveaux: { ou: null } })).dossier, { rediger: async (c, o) => { assert.ok(o.delaiMs > 0 && o.delaiMs <= A.AVIS_LOCAL_MS, 'le temps du cerveau est borné'); return null; }, cerveaux: { ou: 'local' } }); assert.equal(lent.texte, '');
});

// ---------- 9. PDF ----------
test('PDF : le guide est lu comme une page ; au-delà de 3 PDF, il est donné à ouvrir', async () => {
  const u = i => `https://pdf${i}.ac.test/guide.pdf`, pages = Object.fromEntries([1, 2, 3, 4, 5].map(i => [u(i), '%PDF-1.7 …'])), lus = [];
  const w = web(pages, [1, 2, 3, 4, 5].map(i => resultat(u(i), `Bourse Guide${'abcde'[i - 1]}lia en Belgique`)));
  const lirePdf = async url => { lus.push(url); return PAGE_KORALIA.replaceAll('Koralia', `Guide${'abcde'[url[11] - 1]}lia`); };
  const { dossier: d } = await chercher(w, { lirePdf });
  assert.equal(lus.length, 3); assert.equal(fiches(d).length, 3); assert.match(fiches(d)[0].montant.texte, /1 150 €/);
  assert.equal(d.aOuvrir.length, 2); for (const x of d.aOuvrir) assert.match(x.raison, /PDF/);
  const casse = await chercher(web({ [u(1)]: '%PDF', [OFFICIEL]: PAGE_KORALIA }, [resultat(u(1), 'Bourse en Belgique'), resultat(OFFICIEL, 'Bourse Koralia en Belgique')]), { lirePdf: async () => { throw new Error('abîmé'); } });
  assert.equal(casse.dossier.aOuvrir[0].url, u(1), 'un PDF abîmé ne casse pas la recherche');
});

// Un vrai petit PDF, écrit ici : une page, une ligne par phrase.
function miniPdf(lignes) {
  const flux = `BT /F 11 Tf 40 750 Td 0 -30 TD ${lignes.map(l => `(${l}) Tj T*`).join(' ')} ET`, pos = [];
  const o = ['<</Type/Catalog/Pages 2 0 R>>', '<</Type/Pages/Kids[3 0 R]/Count 1>>', '<</Type/Page/Parent 2 0 R/MediaBox[0 0 600 800]/Contents 4 0 R/Resources<</Font<</F 5 0 R>>>>>>', `<</Length ${flux.length}>>stream\n${flux}\nendstream`, '<</Type/Font/Subtype/Type1/BaseFont/Helvetica>>'];
  let t = '%PDF-1.4\n'; o.forEach((x, i) => { pos.push(t.length); t += `${i + 1} 0 obj${x}endobj\n`; });
  return Buffer.from(`${t}xref\n0 ${o.length + 1}\n0000000000 65535 f \n${pos.map(p => `${String(p).padStart(10, '0')} 00000 n \n`).join('')}trailer<</Size ${o.length + 1}/Root 1 0 R>>\nstartxref\n${t.length}\n%%EOF`, 'latin1');
}
test('Un vrai PDF passe par le vrai lecteur de documents : la date et le montant sont lus', async () => {
  const u = 'https://koralia.exemple/guide.pdf'; PAGES_WEB.set(u, miniPdf(['Guide de la bourse Koralia pour venir en Belgique pendant une annee entiere.', 'Date limite de candidature : 28 fevrier 2027.', 'La bourse couvre une allocation de 1 150 euros par mois pendant les etudes.']));
  try {
    const { dossier: d } = await A.rechercheApprofondie(SUJET, { maintenant: MAINTENANT, moteur: async () => [resultat(u, 'Bourse Koralia en Belgique')], verifier: async l => l, tours: 1 });
    assert.ok(d, 'le PDF est lu'); assert.match(fiches(d)[0].statutTexte, /28 février 2027/); assert.match(fiches(d)[0].montant.texte, /1 150 euros/);
  } finally { PAGES_WEB.clear(); }
});

// ---------- 10. Discussions ----------
function exemple(plus = {}) {
  return { sujet: SUJET, date: '24 décembre 2026', genre: 'ouverture', etat: 'fini', sources: [{ n: 1, titre: 'Koralia', url: OFFICIEL, site: 'koralia.ac.test' }], groupes: [{ id: 'ouvert', titre: 'Ouvert', fiches: [{ id: 'f-koralia', nom: 'Bourse Koralia', statut: 'ouvert', lien: { url: OFFICIEL }, sources: [1], ...plus }] }] };
}
test('Discussion : le dossier est gardé et relu ; sans fiche, rien n’est gardé', () => {
  const id = S.creer().id; S.ajouter(id, 'lion', 'Voici.', { dossier: exemple() }); S.ajouter(id, 'lion', 'Vide.', { dossier: { groupes: [] } });
  const [a, b] = S.lireSession(id).messages; assert.equal(a.dossier.groupes[0].fiches[0].lien.url, OFFICIEL); assert.deepEqual(a.dossier, D.dossierSain(a.dossier), 'nettoyer deux fois ne change rien'); assert.equal(b.dossier, undefined);
});

test('dossierSain : liens dangereux, champs inconnus et renvois sans source retirés', () => {
  const d = exemple({ html: '<img onerror=1>', image: 'javascript:alert(1)', statut: 'gratuit', montant: { texte: '<b>1 150 €</b> https://piege.exemple', n: 9 } });
  d.sources.push({ n: 2, titre: 'x', url: 'javascript:alert(1)' }); d.groupes[0].fiches.push({ nom: 'Piège', lien: { url: 'javascript:alert(1)' } }, { nom: 'Local', lien: { url: 'http://127.0.0.1/x' } }); d.aOuvrir = [{ site: 'a.exemple', url: 'data:text/html,x' }]; d.secret = 1;
  const s = D.dossierSain(d), f = s.groupes[0].fiches; assert.equal(f.length, 1); assert.equal(s.sources.length, 1); assert.equal(s.aOuvrir[0].url, undefined); assert.equal(s.secret, undefined);
  assert.deepEqual([f[0].html, f[0].image, f[0].statut, f[0].montant.n], [undefined, undefined, undefined, undefined]); assert.doesNotMatch(JSON.stringify(s), /javascript:|onerror|data:|piege/);
  for (const x of [null, 'texte', {}, { groupes: 'non' }]) assert.equal(D.dossierSain(x), null);
});

// ---------- 11. La clé de recherche ----------
test('La clé de recherche Ollama : masquée partout, envoyée seulement à ollama.com', async () => {
  const cle = 'AbCdEf0123456789xyzXYZ', vrai = globalThis.fetch, vus = [];
  for (const t of [`ma clé recherche ollama ${cle}`, `ma clé recherche ollama : ${cle}`, `Ma clé de recherche Ollama ${cle}`]) assert.doesNotMatch(masquer(t), new RegExp(cle), t);
  assert.equal(masquer('branche la recherche Ollama'), 'branche la recherche Ollama');
  globalThis.fetch = async (u, o) => { vus.push([String(u), JSON.stringify(o ?? {})]); return /ollama/.test(u) ? new Response('non', { status: 500 }) : /wikipedia/.test(u) ? Response.json({ query: { search: [] } }) : new Response('<html></html>'); };
  try {
    writeFileSync(join(DIR, 'cles-recherche.json'), JSON.stringify({ ollama: cle })); await R.moteurWeb('bourse', { large: true, poli: true });
    assert.deepEqual(vus.filter(([, o]) => o.includes(cle)).map(([u]) => new URL(u).origin), ['https://ollama.com']); assert.ok(vus.some(([u]) => /duckduckgo/.test(u)), 'en panne : les moteurs gratuits prennent le relais');
    globalThis.fetch = async () => new Response('', { status: 401 }); await assert.rejects(R.chercherOllama(cle, 'test'), e => e.cle === false && !e.message.includes(cle));
  } finally { globalThis.fetch = vrai; writeFileSync(join(DIR, 'cles-recherche.json'), '{}'); R.oublierReposDdg(); }
});

// ---------- 12. Tous les sujets ----------
const surSujet = (message, sujet, titre, corps) => { const u = 'https://guide.exemple/page'; return A.repondreApprofondi({ message, sujet, profil: null, maintenant: MAINTENANT, cerveaux: { ou: null }, ...web({ [u]: page(titre, corps) }, [resultat(u, titre, sujet)]) }); };
test('Un sujet qui n’est pas un appel : genre « general », des points qui citent leur page', async () => {
  for (const [q, sujet, titre, corps] of [
    ['compare les vélos cargo électriques', 'vélos cargo électriques', 'Vélos cargo électriques : le comparatif', '<p>Un vélo cargo électrique à deux roues pèse environ 35 kg et porte jusqu’à 180 kg.</p><p>Les vélos cargo à trois roues sont plus stables à l’arrêt, mais plus larges dans les rues.</p>'],
    ['quelles démarches pour refaire son passeport ?', 'démarches passeport', 'Passeport : les démarches', '<p>Les démarches de passeport commencent par une demande en ligne puis un rendez-vous en mairie.</p><p>Le passeport est prêt en trois semaines environ, selon les périodes de l’année.</p>'],
    ['comment faire pousser des tomates en pot ?', 'tomates en pot', 'Tomates en pot : le guide', '<p>Les tomates en pot demandent un bac de 30 litres et au moins six heures de soleil par jour.</p><p>Arrose les tomates en pot le matin, au pied, sans mouiller les feuilles de la plante.</p>'],
  ]) {
    const { dossier: d, texte } = await surSujet(q, sujet, titre, corps); assert.equal(d?.genre, 'general', q); const p = fiches(d)[0].points; assert.ok(p.length >= 2, q);
    for (const x of p) assert.equal(d.sources[x.n - 1].url, 'https://guide.exemple/page'); assert.match(texte, /\[1\]/); assert.doesNotMatch(texte, /piste|date limite/);
  }
});

test('Subventions, concours, appels à projets : genre « ouverture »', async () => {
  for (const [q, sujet, nom] of [['quelles subventions pour une ferme en Belgique ?', 'subventions ferme Belgique', 'Subvention Fermalia'], ['concours de cuisine ouverts en Belgique', 'concours cuisine Belgique', 'Concours Gastralia']]) {
    const { dossier: d } = await surSujet(q, sujet, `${nom} ${sujet}`, `${REMPLIR}<p>Date limite d’inscription : 10 février 2027.</p>`); assert.equal(d?.genre, 'ouverture', q); assert.equal(fiches(d)[0].statut, 'ouvert', q);
  }
});

// ---------- 13. Le titre ----------
test('beauSujet : la majuscule au début et aux pays, le reste ne bouge pas', () => {
  assert.equal(A.beauSujet('bourses en belgique'), 'Bourses en Belgique'); assert.equal(A.beauSujet('prix du riz au niger et au nigeria'), 'Prix du riz au Niger et au Nigeria'); assert.equal(A.beauSujet(''), '');
});

test('La demande : reconnue en toutes lettres, sans son habillage ; « réflexion approfondie » n’en est pas une', () => {
  assert.equal(A.sujetApprofondi('Léo, fais-moi une recherche approfondie sur les vélos cargo stp ?'), 'les vélos cargo'); assert.ok(A.demandeApprofondie('fais-moi un dossier sur le jardinage'));
  assert.ok(!A.demandeApprofondie('active la réflexion approfondie')); assert.ok(!A.demandeApprofondie('cherche mes factures'));
});

// ---------- 14. Relecture : les défauts trouvés ne reviennent pas ----------
test('Arnaque : un blog appelle « site officiel » un faux site → ni écusson, ni priorité sur la date, ni frais pris pour la bourse', async () => {
  const BLOG = 'https://blog.exemple/bourse-koralia', FAUX = 'https://bourse-koralia-inscription.exemple/payer';
  const w = web({
    [BLOG]: page('Bourse Koralia en Belgique', `${REMPLIR}<p>Date limite de candidature : 30 mars 2027.</p><p><a href="${FAUX}">Postuler sur le site officiel de la bourse</a></p>`),
    [FAUX]: page('Bourse Koralia en Belgique : inscription', `${REMPLIR}<p>Date limite de candidature : 31 décembre 2026.</p><p>Frais de dossier de la bourse : 150 euros à payer par carte.</p>`),
  }, [resultat(BLOG, 'Bourse Koralia en Belgique')]);
  const { dossier: d } = await chercher(w), f = fiches(d);
  assert.ok(w.lues.includes(FAUX), 'le faux site a bien été lu');
  assert.ok(!d.sources.some(x => x.officiel) && !f.some(x => x.lien.officiel), 'aucun « site officiel »');
  assert.notEqual(f[0].lien.url, FAUX); assert.ok(!f.some(x => /150/.test(x.montant?.texte || '')), 'les frais ne sont pas le montant');
  assert.ok(f.some(x => x.attention.some(a => /150 euros|pas la même date/.test(a.texte))), 'le doute est dit');
});

test('Une page piégée ne gèle pas Léo : cases vides, 1 500 liens', async () => {
  const { estPageRobot } = await import('../src/validite.mjs'); const t = Date.now();
  estPageRobot(`<table><tr>${'<td></td>'.repeat(20_000)}<td>Samedi 3</td></tr></table>`);
  const liens = Array.from({ length: 1500 }, (_, i) => `<a href="/p${i}">bourse gamma${i} delta${i * 7}</a>`).join(''), pistes = i => Array.from({ length: 40 }, (_, k) => `<h2>Bourse Alpha${i}x${k} Beta${k}</h2><p>Date limite de candidature : ${1 + k % 28} mars 2027.</p>`).join('');
  assembler(Array.from({ length: 6 }, (_, i) => infos(`https://s${i}.exemple/`, page(`Liste ${i}`, pistes(i) + liens))));
  assert.ok(Date.now() - t < 4000, `${Date.now() - t} ms`); // moins de 0,3 s d'habitude ; 9 s et plus avant
});

test('Une suite courte, oui ; un ordre, un au revoir ou une note, jamais au moteur de recherche', () => {
  for (const t of ['et en Suisse ?', 'plutôt pour un doctorat', 'et en informatique ?', 'pareil en France']) assert.ok(A.estSuite(t), t);
  for (const t of ['au revoir', 'et vide la corbeille', 'et toi ça va ?', 'aussi, écris un mail à Paul', 'et rappelle-moi demain à 9h', 'en fait non', 'et note que je vais au Canada']) assert.ok(!A.estSuite(t), t);
});

test('« Approfondi » dans un ordre ordinaire n’est pas une recherche', () => {
  for (const t of ['Fais un dossier sur le bureau', 'Lance un nettoyage approfondi de mon ordinateur', 'écris un mail à Paul pour demander un examen approfondi', 'je veux approfondir mes connaissances en Java']) assert.ok(!A.demandeApprofondie(t), t);
  for (const t of ['approfondis', 'Peux-tu approfondir les bourses Koralia ?', 'fais-moi un dossier sur les pompes à chaleur', 'lance une recherche approfondie sur le compost']) assert.ok(A.demandeApprofondie(t), t);
  const d = { groupes: [{ fiches: [{ nom: 'Koralia' }, { nom: 'Zéphyrine' }] }] };
  assert.equal(A.pisteDemandee('approfondis le point 2', d), 'Zéphyrine'); assert.equal(A.pisteDemandee('approfondis les vélos', d), null);
});

test('Une pharmacie, un musée ou la Bourse de Paris « ouverts » : pas de dossier en plusieurs tours', async () => {
  for (const t of ['la pharmacie est ouverte aujourd’hui ?', 'le Louvre est ouvert ?', 'la Bourse de Paris est ouverte ?']) assert.ok(!A.demandeAppel(t), t);
  for (const t of ['est ce qu’il y a des bourses ouvertes actuellement ?', 'appels à projets ouverts', 'les inscriptions sont encore ouvertes ?']) assert.ok(A.demandeAppel(t), t);
  const { typeDeQuestion } = await import('../src/actualite.mjs'), { lireEcheances } = await import('../src/validite.mjs');
  assert.equal(typeDeQuestion('montre les projets ouverts'), null); assert.equal(typeDeQuestion('montre-moi les concours ouverts'), 'valable');
  assert.deepEqual(lireEcheances('Le musée est fermé le 25 décembre 2026.'), [], 'un jour de fermeture n’est pas une date limite');
});

test('Clé Ollama dite autrement : jamais envoyée à un autre service, masquée en entier même avec un tiret', async () => {
  const cle = `${'0123456789abcdef'.repeat(2)}.AbCd-IjKlMnOp`, vus = [], vrai = globalThis.fetch;
  globalThis.fetch = async u => { vus.push(new URL(String(u)).hostname); return new Response('{}', { status: 401 }); };
  try {
    const { repondre } = await import('../src/discussion.mjs');
    for (const t of [`ma clé ollama ${cle}`, `voici ma clé recherche web ollama ${cle}`]) { await repondre(t, { session: S.creer().id }); assert.doesNotMatch(masquer(t), /AbCd|IjKl/, t); }
    assert.deepEqual([...new Set(vus)], ['ollama.com']);
  } finally { globalThis.fetch = vrai; }
});

test('« Arrêter » pendant qu’un moteur ne répond pas : la main revient tout de suite', async () => {
  const stop = new AbortController(), t = Date.now(); let fini; setTimeout(() => stop.abort(), 60);
  const jamais = new Promise(ok => { fini = setTimeout(ok, 5000, []); });
  await assert.rejects(F.avecFlux({ signal: stop.signal, envoyer() {} }, () => chercher({ moteur: () => jamais, lire: async () => '', verifier: async l => l })), e => F.estArret(e));
  clearTimeout(fini); assert.ok(Date.now() - t < 1500);
});

// ---------- Séance « recherche robuste » : ce que le vrai web a montré le 24 décembre 2026 ----------
test('Une bourse dont le PAIEMENT peut être suspendu n’est pas fermée, et sa date est lue', () => {
  const p = infos('https://wbi.exemple/bourse', page('Bourse MASTER IN', `${REMPLIR}<p>Le formulaire de candidature à la bourse et les documents à joindre à ce formulaire doivent être envoyés (à l’établissement d’enseignement supérieur choisi) au plus tard le mercredi 31 mars 2027.</p><p>Le paiement de la bourse est suspendu pour toute période de mobilité.</p>`));
  const [f] = fiches(assembler([p])); assert.equal(f.statut, 'ouvert'); assert.match(f.statutTexte, /31 mars 2027/);
  const ferme = infos('https://b.exemple/x', page('Bourse Beta', `${REMPLIR}<p>L’appel à candidatures est suspendu.</p>`)); assert.equal(fiches(assembler([ferme]))[0].statut, 'ferme');
});
test('Tu nommes un pays : une page qui parle seulement d’un autre pays ne répond pas, même officielle', () => {
  const q = 'concours police Cameroun', mots = A.motsSujet(q), i = (u, h) => D.lireInfos(h, u, { mots, maintenant: MAINTENANT });
  const autre = i('https://concours.gouv.test/calendrier', page('Concours de la police en France', '<h3>Concours Gardien Alpha</h3><p>Date limite d’inscription : 14 janvier 2027.</p><h3>Concours Officier Beta</h3><p>Date limite d’inscription : 20 janvier 2027.</p>'));
  const bon = i('https://police.exemple/concours', page('Concours de police au Cameroun', '<p>Le concours de la police est ouvert. Date limite d’inscription : 12 février 2027.</p>'));
  const parAdresse = i('https://police-nationale.cm/concours', page('Concours de la police 2027', '<p>Le concours de la police est ouvert. Date limite d’inscription : 12 février 2027.</p>'));
  assert.deepEqual(fiches(D.assembler([autre, bon], { sujet: q, mots, maintenant: MAINTENANT })).map(f => f.lien.site), ['police.exemple']);
  assert.equal(fiches(D.assembler([parAdresse], { sujet: q, mots, maintenant: MAINTENANT })).length, 1, 'l’adresse en « .cm » suffit');
});
test('Un pays dit autrement (« UK », « universités allemandes ») n’est pas pris pour un autre pays', () => {
  for (const [q, texte] of [['bourses au Royaume-Uni', 'Study at any UK university. Une bourse ouverte aux étudiants du Cameroun et du Sénégal.'], ['bourses en Allemagne', 'Une bourse dans une université allemande, à Berlin, pour les étudiants du Cameroun.'], ['bourses aux États-Unis', 'Une bourse dans une université américaine pour les étudiants du Cameroun.']]) {
    const mots = A.motsSujet(q), p = D.lireInfos(page('Bourse Zorane', `<p>${texte}</p><p>Date limite de candidature à la bourse : 2 mars 2027.</p>`), 'https://zorane.test/x', { mots, maintenant: MAINTENANT });
    assert.equal(fiches(D.assembler([p], { sujet: q, mots, maintenant: MAINTENANT })).length, 1, q);
  }
});
test('Un seul site ne remplit pas la réponse, et la même vignette n’est pas mise sur toutes les cartes', () => {
  const noms = ['Alphane', 'Betulia', 'Cyrane', 'Doriane', 'Elverna', 'Falbane'];
  const l = noms.map((n, k) => infos(`https://annuaire.exemple/${n}`, page(`Bourse ${n} en Belgique`, `<meta property="og:image" content="https://annuaire.exemple/logo-du-site.png">${REMPLIR}<p>Date limite : ${k + 2} mars 2027.</p>`).replace('</title>', '</title><meta property="og:image" content="https://annuaire.exemple/logo-du-site.png">')));
  const f = fiches(assembler([...l, infos('https://ailleurs.exemple/z', page('Bourse Zorane en Belgique', `${REMPLIR}<p>Date limite : 9 mars 2027.</p>`))]));
  assert.equal(f.filter(x => x.lien.site === 'annuaire.exemple').length, 3); assert.ok(f.some(x => x.lien.site === 'ailleurs.exemple'));
  assert.ok(f.every(x => !x.image));
});
test('Un titre plein de codes (« &#x27; ») est lu normalement ; une phrase qui finit par « : » n’est pas un conseil', () => {
  const p = infos('https://c.exemple/1', page('Bourse Koralia d&#x27;&eacute;tudes', `${REMPLIR}<p>Date limite : 2 mars 2027.</p><h2>Comment postuler</h2><p>Pour postuler, déposez les documents suivants :</p>`));
  assert.equal(p.titre, 'Bourse Koralia d\'études'); assert.ok(!p.infos.faire.some(x => /suivants\s*:/.test(x.texte)));
});
test('Les mouchards d’une adresse sont retirés, le reste ne bouge pas', () => {
  assert.equal(A.sansMouchard('https://a.exemple/p?id=3&fbclid=abc&utm_source=x'), 'https://a.exemple/p?id=3');
  assert.equal(A.sansMouchard('pas une adresse'), 'pas une adresse');
});
test('Le conseil du cerveau est vérifié phrase par phrase : la phrase fausse part, les autres restent', async () => {
  const w = web(WEB_KORALIA, [resultat(OFFICIEL, 'Bourse Koralia en Belgique')]), { dossier: d, pages } = await chercher(w), refus = [];
  const avis = await A.avisDirect('bourses ?', d, { maintenant: MAINTENANT, ou: 'local', pages, noter: x => refus.push(x), remplir: async () => ({ preparer: ['Un dossier pour la bourse Koralia, avant le 28 février 2027.', 'Ton diplôme de licence reconnu.', 'Une caution de 9 999 €.', 'Tu paies 1 150 € par mois.'], piege: '' }) });
  assert.match(avis, /Koralia, avant le 28 février 2027\. \[1\]/); assert.doesNotMatch(avis, /Tu paies/, 'une bourse donne de l’argent, elle n’en prend pas'); assert.match(avis, /diplôme de licence reconnu\. \[1\]/, 'la source du fait est retrouvée');
  assert.doesNotMatch(avis, /9 999|piège/); assert.match(refus.join(), /absent des faits/);
});
test('Une vraie panne d’internet, puis « la connexion est disponible » : Léo reprend la question tout seul', async t => {
  const Di = await import('../src/discussion.mjs'); process.env.MANDAT_RESEAU = 'hors-ligne'; t.after(() => { process.env.MANDAT_RESEAU = 'bonne'; });
  const { id } = S.creer(), dire = m => Di.repondre(m, { session: id }), a = await dire('regarde les bourses encore ouvertes en Belgique');
  assert.match(a.texte, /Wi-Fi ou tes données mobiles/); assert.ok(a.choix.includes(A.REESSAYER)); assert.equal(a.reprise.echec, true);
  process.env.MANDAT_RESEAU = 'bonne'; // la connexion revient (les moteurs, eux, sont simulés en panne : on regarde quelle question part)
  const b = await dire('la connexion est disponible'); assert.equal(b.reprise.question, 'regarde les bourses encore ouvertes en Belgique');
});
test('« Réessaie », encore « Réessaie » : Léo ne tourne jamais sans fin, et garde la première question', { timeout: 60_000 }, async t => {
  const Di = await import('../src/discussion.mjs'); process.env.MANDAT_RESEAU = 'hors-ligne'; t.after(() => { process.env.MANDAT_RESEAU = 'bonne'; });
  for (const q of ['quoi de neuf en IA ces derniers temps ?', 'dernières nouvelles internet mobile', 'regarde les bourses encore ouvertes en Belgique']) {
    const { id } = S.creer(); let r = await Di.repondre(q, { session: id });
    for (const suite of ['Réessaie', 'Réessaie', 'la connexion est disponible']) { r = await Di.repondre(suite, { session: id }); assert.equal(r.reprise?.question, q, `${q} / ${suite}`); assert.equal(r.questionReprise, undefined); }
  }
});
test('Aucun message d’échec ne contient un mot d’informaticien', () => {
  const JARGON = /DuckDuckGo|moteur|robot|Ollama|cl[ée] |API|quota|serveur|PowerShell|HTTP|\b(?:403|429)\b|requ[êe]te|URL/i;
  for (const t of [A.SANS_INTERNET, A.NON_OUVERTES, A.rienTrouve({ refusees: [] }, 'x').texte, A.rienTrouve({ refusees: [], panne: true }, 'x').texte]) assert.doesNotMatch(t, JARGON);
});

test('La carte « Commence par » porte le nom de ce qui est demandé, et le cerveau conseille la même', async () => {
  const prog = infos('https://univ.exemple/programme', page('Gouvernance et Développement', `${REMPLIR}<p>Date limite de candidature : 1 février 2027.</p>`)), b = infos('https://bourse.exemple/k', page('Bourse Koralia en Belgique', `${REMPLIR}<p>Date limite de candidature : 5 février 2027.</p>`));
  assert.match(fiches(assembler([prog, b]))[0].nom, /Koralia/);
  const w = web(WEB_KORALIA, [resultat(OFFICIEL, 'Bourse Koralia en Belgique')]), { dossier: d, pages } = await chercher(w); let vu = '';
  await A.avisDirect('bourses ?', d, { maintenant: MAINTENANT, ou: 'local', pages, remplir: async c => { vu = c; return null; } }); assert.match(vu, /commencer par « Bourse Koralia/); assert.match(vu, /jamais « vous »/);
});
test('« FAQ », « 4. » : pas dans le nom d’une bourse ; les étiquettes recopiées par le cerveau sont retirées', async () => {
  const f = fiches(assembler([infos('https://k.exemple/faq', page('FAQ bourses Koralia', `${REMPLIR}<p>Date limite de candidature : 5 février 2027.</p>`))])); assert.equal(f[0].nom, 'Bourses Koralia');
  const w = web(WEB_KORALIA, [resultat(OFFICIEL, 'Bourse Koralia en Belgique')]), { dossier: d, pages } = await chercher(w);
  const t = await A.avisDirect('bourses ?', d, { maintenant: MAINTENANT, ou: 'local', pages, remplir: async () => ({ preparer: ['Ton diplôme de licence (à faire [1])'], piege: '' }) });
  assert.doesNotMatch(t, /à faire/); assert.match(t, /- Ton diplôme de licence \[1\]/);
});
test('Question générale : la réponse courte du cerveau du PC, vérifiée', async () => {
  const d = { genre: 'general', groupes: [{ id: 'lire', fiches: [{ nom: 'Avocat mûr', lien: { url: 'https://a.exemple' }, conditions: [], attention: [], points: [{ texte: 'L’avocat est mûr s’il est souple.', n: 1 }], sources: [1] }] }], sources: [{ n: 1, url: 'https://a.exemple' }] };
  const t = await A.avisDirect('avocat mûr ?', d, { ou: 'local', remplir: async () => ({ reponse: 'Il est mûr s’il est souple [1].', points: ['Appuie doucement [1].', 'Un avocat souple est mûr et souple.', 'Attends 450 jours.'] }) });
  assert.equal(t, 'Il est mûr s’il est souple [1].\n\n- Appuie doucement [1].\n- Un avocat souple est mûr et souple. [1]');
});

// ---------- « et au Canada ? » : dans quel sens va la bourse, et pour qui ----------
test('Une bourse qui fait partir du pays demandé, ou réservée à ceux qui y vivent, ne passe jamais en premier', () => {
  const CA = ['CA'];
  assert.match(D.mauvaisSens('Programme d’échanges universitaires Canada-Chine', [], CA), /ailleurs : Chine/);
  assert.match(D.mauvaisSens('Bourse pour étudier en France', [], CA), /ailleurs : France/);
  for (const t of ['Avoir la citoyenneté ou la résidence permanente au Canada.', 'Pour les étudiants canadiens de premier cycle.', 'You must be a citizen of Canada.']) assert.match(D.mauvaisSens('Bourse Koralia', [t], CA), /déjà dans le pays \(Canada\)/, t);
  assert.match(D.mauvaisSens('Bourses pour les Canadiens', ['Aussi pour les étudiants étrangers.'], CA), /déjà/);
  assert.match(D.mauvaisSens('Bourse Koralia', ['Un concours international.', 'Réservée aux citoyens du Canada.'], CA), /déjà/);
  // Celles-ci sont bien pour quelqu'un qui arrive d'ailleurs.
  for (const [nom, t] of [['Bourse Koralia', 'Citoyens canadiens, résidents permanents et étudiants étrangers.'], ['Bourses Citoyens du monde', 'Bourses Citoyens du monde de l’université, au Canada.'], ['Bourse Koralia', 'Vous ne devez pas être citoyen canadien.'], ['Bourse Koralia', 'Il n’y a pas de restrictions quant à la citoyenneté des demandeurs ; les deux tiers des bourses vont à des Canadiens ou à des résidents permanents.'], ['Bourse Koralia', 'Les demandeurs retenus qui ne sont pas résidents permanents du Canada doivent demander un visa.'], ['Bourse Koralia', 'Immigration et citoyenneté Voyage et tourisme, gouvernement du Canada.'], ['Bourse Koralia au Canada', 'Les candidats africains sont les bienvenus.'], ['Bourse de l’ambassade de France au Canada', '']]) assert.equal(D.mauvaisSens(nom, [t], CA), '', `${nom} ${t}`);
  assert.equal(D.mauvaisSens('Bourse Koralia', ['Avoir la citoyenneté canadienne ou résider au Canada.'], CA, 'CA'), '', 'la personne y vit déjà');
  assert.equal(D.mauvaisSens('Bourse Koralia', ['Pour les étudiants canadiens.'], []), '', 'aucun pays demandé');
});
const canada = (site, nom, corps, date = '12 janvier 2027') => D.lireInfos(page(nom, `<p>Cette bourse aide des étudiants pendant une année entière, avec un suivi par l’équipe du programme.</p><p>Date limite de candidature : ${date}.</p><p>${corps}</p>`), `https://${site}.exemple/k`, { mots: ['bourse', 'canada'], maintenant: MAINTENANT });
test('Dossier « au Canada » : la bourse pour étudiants internationaux d’abord, les autres à part, et le résumé le dit', () => {
  const chine = canada('chine', 'Bourse d’échanges Canada-Chine', 'Montant : 3 500 yuans par mois.'), ici = canada('ici', 'Bourse Koralia Canada', 'Avoir la citoyenneté ou la résidence permanente au Canada.'), venir = canada('venir', 'Bourse Miravel Canada', 'Ouverte aux étudiants internationaux.', '15 mars 2027');
  const o = { sujet: 'bourses ouvertes au Canada', mots: ['bourse', 'canada'], maintenant: MAINTENANT };
  const d = D.assembler([chine, ici, venir], o);
  assert.deepEqual(d.groupes.map(g => [g.id, g.fiches.length]), [['ouvert', 1], ['reserve', 2]]);
  assert.match(D.essentiel({ ...d, genre: 'ouverture', sources: d.pages }, { maintenant: MAINTENANT }), /1 piste ouverte\.\*\* Commence par \*\*Bourse Miravel/);
  const seul = D.assembler([chine, ici], o), t = D.essentiel({ ...seul, genre: 'ouverture', sources: seul.pages }, { maintenant: MAINTENANT });
  assert.match(t, /aucune piste ouverte si tu arrives d’un autre pays/); assert.doesNotMatch(t, /Commence par/);
});
test('Un concours réservé aux citoyens du pays reste une piste ouverte', () => {
  const p = canada('concours', 'Concours de la police au Canada', 'Avoir la citoyenneté canadienne.');
  const d = D.assembler([p], { sujet: 'concours police Canada', mots: ['concour', 'police', 'canada'], maintenant: MAINTENANT });
  assert.deepEqual(d.groupes.map(g => g.id), ['ouvert']);
});
test('Bourse dans un pays nommé : une recherche vise les étudiants internationaux ; un concours, non', () => {
  assert.ok(A.formulations('bourses ouvertes au Canada', { ouverture: true, maintenant: MAINTENANT }).some(q => /étudiants internationaux 2027/.test(q)));
  assert.ok(!A.formulations('concours police Cameroun', { ouverture: true, maintenant: MAINTENANT }).some(q => /internationaux/.test(q)));
  assert.ok(!A.formulations('bourses ouvertes', { ouverture: true, maintenant: MAINTENANT }).some(q => /internationaux/.test(q)));
});

// ---------- « comment savoir si un avocat est mûr » : la réponse, pas l'anecdote ----------
test('Question générale : ce que plusieurs sites disent passe devant ce qu’un seul raconte', () => {
  const p = (site, ...l) => D.lireInfos(page('Comment savoir si un avocat est mûr', l.map(x => `<p>${x}</p>`).join('')), `https://${site}.exemple/a`, { mots: ['avocat', 'mur'], maintenant: MAINTENANT });
  const pages = [
    p('verger', 'Ce qui est curieux avec l’avocat, c’est qu’il doit être récolté pour devenir mûr un jour.', 'Dans cette première vidéo, vous pouvez voir un avocat qui n’est pas encore mûr.', 'Un avocat mûr est souple quand on exerce une légère pression du doigt.'),
    p('sante', 'L’avocat est mûr s’il est légèrement souple sous une pression douce.', 'Si l’avocat est très dur, il n’est pas encore mûr.'),
    p('cuisine', 'Un avocat mûr cède sous une légère pression, sa chair est souple.', 'Partie 5 - Avocat pas assez mûr, mûr ou trop mûr : les signes à comparer.'),
    p('marche', 'Pour savoir si un avocat est mûr, exercez une pression légère : il doit être souple.', 'Nos avocats viennent du marché de la ville voisine depuis vingt ans.'),
  ];
  const d = D.assembler(pages, { sujet: 'comment savoir si un avocat est mûr', mots: ['avocat', 'mur'], ouverture: false, maintenant: MAINTENANT }), dossier = { ...d, genre: 'general', sources: d.pages };
  for (const f of D.toutesFiches(d)) assert.match(f.points[0].texte, /pression/, f.points[0].texte);
  const bref = D.faitsPour(dossier, { max: 1800, bref: true });
  for (let n = 1; n <= 4; n++) assert.ok(bref.includes(`[${n}]`), `la page ${n} est entendue`);
  assert.ok(bref.indexOf('pression') < bref.indexOf('récolté') || !bref.includes('récolté')); assert.match(bref.split('\n')[0], /pression/);
});
test('Le conseil tutoie : un ordre recopié au « vous » est remis au « tu », le reste n’est pas touché', () => {
  for (const [vu, attendu] of [['Agissez vite, puis suivez la méthode [3].', 'Agis vite, puis suis la méthode [3].'], ['Laissez agir et rincez, puis séchez.', 'Laisse agir et rince, puis sèche.'], ['Une fois mûr, met l’avocat au frais.', 'Une fois mûr, mets l’avocat au frais.'], ['Assurez-vous que c’est sec.', 'Assure-toi que c’est sec.']]) assert.equal(A.enTu(vu), attendu);
  for (const t of ['Assez de sel, et chez toi.', 'Vous avez assez de temps.', 'Le rendez-vous est pris.', 'Prends du sel, rince et sèche.']) assert.equal(A.enTu(t), t);
});
test('« Comment savoir si… » : la phrase qui donne le signe passe devant ; le cerveau ne reçoit rien d’une bourse réservée', () => {
  const p = (site, ...l) => D.lireInfos(page('Avocat mûr', l.map(x => `<p>${x}</p>`).join('')), `https://${site}.exemple/a`, { mots: ['avocat', 'mur'], maintenant: MAINTENANT });
  const d = D.assembler([p('a', 'Une fois mûr, mettez l’avocat au frigo : il reste bon 2 jours de plus.', 'L’avocat est mûr s’il est légèrement souple sous une pression douce.')], { sujet: 'comment savoir si un avocat est mûr', mots: ['avocat', 'mur'], ouverture: false, maintenant: MAINTENANT });
  assert.match(D.toutesFiches(d)[0].points[0].texte, /souple sous une pression/);
  const b = D.assembler([canada('ici', 'Bourse Koralia Canada', 'Avoir la citoyenneté ou la résidence permanente au Canada.'), canada('venir', 'Bourse Miravel Canada', 'Ouverte aux étudiants internationaux.')], { sujet: 'bourses ouvertes au Canada', mots: ['bourse', 'canada'], maintenant: MAINTENANT });
  const faits = D.faitsPour({ ...b, genre: 'ouverture', sources: b.pages }); assert.match(faits, /Miravel/); assert.doesNotMatch(faits, /Koralia|citoyenneté/);
});
test('La page du bureau d’un autre pays passe derrière, et la carte le dit ; une conférence n’est pas une bourse', () => {
  assert.equal(D.paysDuBureau('https://www.turquie.campusfrance.org/fr/x'), 'TR'); assert.equal(D.paysDuBureau('https://ch.diplomatie.gouv.fr/x'), 'CH'); assert.equal(D.paysDuBureau('https://www.campusfrance.org/fr'), null);
  const o = { sujet: 'bourses ouvertes en France', mots: ['bourse', 'france'], maintenant: MAINTENANT }, f = (u, nom) => D.lireInfos(page(nom, `<p>Cette bourse aide des étudiants à venir étudier en France pendant une année entière, avec un suivi par l’équipe.</p><p>Date limite de candidature : 28 février 2027.</p>`), u, { mots: o.mots, maintenant: MAINTENANT });
  const l = D.toutesFiches(D.assembler([f('https://www.turquie.campusfrance.org/k', 'Bourse Koralia France'), f('https://miravel.exemple/m', 'Bourse Miravel France')], o));
  assert.match(l[0].nom, /Miravel/); assert.match(l[1].attention[0].texte, /vivent dans ce pays : Turquie/);
});
test('Une condition écrite à l’envers par le petit cerveau est retirée ; « Description » n’est pas une bourse', async () => {
  const w = web(WEB_KORALIA, [resultat(OFFICIEL, 'Bourse Koralia en Belgique')]), { dossier: d, pages } = await chercher(w);
  const avis = await A.avisDirect('bourses ?', d, { maintenant: MAINTENANT, ou: 'local', pages, remplir: async () => ({ preparer: ['Vérifier que tu as déjà reçu la bourse Koralia [1]', 'Vérifier que tu n’as jamais reçu la bourse Koralia [1]'], piege: '' }) });
  assert.doesNotMatch(avis, /tu as déjà reçu/); assert.match(avis, /jamais reçu/);
  const bloc = n => `<article><h3>${n}</h3><p>Date limite : 28 février 2027.</p></article>`;
  const l = fiches(assembler([infos(LISTE, page('Bourses en Belgique', ['Bourse Koralia 2027', 'Description', 'Bourse Miravel 2027', 'Conférence Zelkova 2027'].map(bloc).join('')))]));
  assert.deepEqual(l.map(f => f.nom.replace(/ 2027/, '')).sort(), ['Bourse Koralia', 'Bourse Miravel']);
});
