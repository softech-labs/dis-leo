// Questions d'actualité : Léo cherche d'office (le cerveau n'a pas le choix), lit 5 pages, garde ce qui a moins d'un mois,
// et répond avec des faits datés et leurs liens. Aucun réseau : moteur, pages et cerveau sont simulés.
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { dansLeTemps } from './aide-vitesse.mjs';
import { mkdtempSync, mkdirSync, writeFileSync } from 'node:fs';
import { join } from 'node:path';
import { tmpdir } from 'node:os';

const TMP = mkdtempSync(join(tmpdir(), 'leo-actualite-'));
process.env.MANDAT_DIR = join(TMP, 'etat');
process.env.MANDAT_RESEAU = 'bonne'; // la recherche d'actualité est simulée : aucune requête ne part
mkdirSync(process.env.MANDAT_DIR, { recursive: true });
writeFileSync(join(process.env.MANDAT_DIR, 'config.json'), JSON.stringify({ profil: { nom: 'Awa' } }));

const A = await import('../src/actualite.mjs');
const R = await import('../src/recherche.mjs');
const { repondreLibre, consigne } = await import('../src/reflexion.mjs');
const MAINTENANT = new Date('2026-12-23T10:00:00Z');
const tout = async l => l; // vérificateur de test : tous les liens « existent »

const OUI = [
  'quoi de neuf c’est dernier temps sur l’évolution de l’IA ?', "quoi de neuf ces derniers temps sur l'évolution de l'IA ?",
  'les nouveautés de l’IA', 'Léo, quelles sont les dernières nouvelles du Cameroun ?', 'qui a gagné les élections hier ?',
  'quels sont les résultats du loto ce soir ?', "what's new in AI lately?", 'latest news about OpenAI',
  "que s'est-il passé en Ukraine cette semaine", 'quelle est la dernière version de Node.js ?',
  'actualité football', 'résume l’actualité tech',
  "je veux savoir les nouveautés d'Ollama", 'quels modèles sont sortis en 2026 ?', 'cours du bitcoin aujourd’hui ?',
  'que se passe-t-il aujourd’hui au Cameroun ?', 'y a-t-il eu un séisme aujourd’hui ?', 'tu sais ce qui s’est passé hier à Douala ?',
  'peux-tu me dire les dernières nouvelles de l’IA ?', 'super, et quoi de neuf en IA ?', 'actualités sur l’IA',
];
const NON = [
  'salut, quoi de neuf ?', 'quoi de neuf pour toi ?', 'comment tu vas aujourd’hui ?', 'quoi de neuf dans mes mails ?',
  'trie mes derniers mails', 'écris un poème sur 2026', "récemment j'ai acheté un pc", 'range mes fichiers récents',
  'explique-moi les fractions', 'je suis fatigué ce soir', 'merci', 'tu fais quoi maintenant ?', 'combien tu coûtes ?',
  'ouvre le dossier téléchargements', 'c’est quoi une API ?', 'la dernière fois tu m’as aidé', 'quoi de neuf sur ton tableau ?',
  'dis moi un peu ce qui m attend sur le tableau aujourd hui', 'quels sont mes rappels de cette semaine ?', 'quoi de neuf Léo ?',
  // relevés par la relecture : actions de Léo, ses propres affaires, questions sur Léo, bavardage, une année seule
  'quoi de neuf aujourd’hui ?', 'santé du pc récemment ?', 'liste les fichiers récents', 'vide la corbeille cette semaine',
  'mets à jour Léo vers la dernière version', 'exporte le rapport 2026', 'qu’est-ce que j’ai dépensé ce mois-ci ?',
  'combien ai-je gagné cette année ?', 'dépenses de ce mois', 'qu’est-ce que tu as fait récemment ?', 'quelles sont tes dernières nouveautés ?',
  'quoi de neuf de ton côté ?', 'quoi de neuf avec toi ?', 'dernière version de Léo ?', 'dernière mise à jour de Léo ?',
  'bonjour, il fait beau aujourd’hui ?', 'ça va aujourd’hui ?', 'merci pour les infos récentes', 'super, c’est récent',
  'hey quoi de neuf ce matin ?', 'quelle heure est-il maintenant ?', 'quel jour sommes-nous aujourd’hui ?', 'compte de résultat 2025', 'le film 2026 de Nolan',
];

test('estActualite : les questions d’actualité, en français et en anglais', () => {
  for (const t of OUI) assert.ok(A.estActualite(t, { maintenant: MAINTENANT }), `devrait chercher : ${t}`);
});

test('estActualite : pas de faux positif (bonjour, ses affaires, une demande d’écriture, une question sur Léo)', () => {
  for (const t of NON) assert.ok(!A.estActualite(t, { maintenant: MAINTENANT }), `ne devrait pas chercher : ${t}`);
  assert.ok(!A.estActualite('quels films sont sortis en 2019 ?', { maintenant: MAINTENANT }), 'une vieille année ne dit pas « récent »');
});

test('requeteActualite : seul le sujet part au moteur', () => {
  assert.equal(A.requeteActualite('quoi de neuf c’est dernier temps sur l’évolution de l’IA ?'), 'l’évolution de l’IA');
  assert.equal(A.requeteActualite("Léo, what's new in AI lately?"), 'AI');
  assert.equal(A.requeteActualite('quelle est la dernière version de Node.js ?'), 'quelle est la dernière version de Node.js');
  assert.equal(A.requeteActualite('quoi de neuf ?'), 'quoi de neuf', 'jamais une requête vide');
});

test('dateDePage : meta, JSON-LD, <time>, adresse datée ; jamais une date du futur ni la « mise à jour »', () => {
  const d = (html, url) => A.dateDePage(html, url, MAINTENANT)?.toISOString().slice(0, 10) ?? null;
  assert.equal(d('<meta content="2026-12-15T08:00:00Z" property="article:published_time">'), '2026-12-15');
  assert.equal(d('<meta name="date" content="2026-12-01">'), '2026-12-01');
  assert.equal(d('<script type="application/ld+json">{"datePublished": "2026-11-30T10:00:00+01:00"}</script>'), '2026-11-30');
  assert.equal(d('<article><p><time datetime="2026-12-20">20 déc.</time></p></article>'), '2026-12-20');
  assert.equal(d('<header><time datetime="2026-12-23">horloge</time></header><p>vieux</p>'), null, '<time> hors <article> : souvent l’horloge du jour');
  assert.equal(d('<meta name="date" content="2026-12-22"><meta property="article:published_time" content="2025-01-10">'), '2025-01-10', 'la date de publication passe avant la date générique');
  assert.equal(d('<p>rien</p>', 'https://exemple.org/2026/12/18/ia-nouveau-modele'), '2026-12-18');
  assert.equal(d('<meta property="article:modified_time" content="2026-12-22">'), null, 'une mise à jour ne rajeunit pas une page');
  assert.equal(d('<meta name="date" content="2031-01-01">'), null, 'une date du futur est ignorée');
  assert.equal(d('<meta name="date" content="pas une date">'), null);
});

test('plusAncienne et langue', () => {
  assert.equal(A.plusAncienne(new Date('2026-12-20'), new Date('2025-01-01')).getFullYear(), 2025);
  assert.equal(A.plusAncienne(null, new Date('2026-12-20')).getDate(), 20);
  assert.equal(A.langue("what's new in AI lately?"), 'en');
  assert.equal(A.langue('quoi de neuf en IA ?'), 'fr');
  assert.equal(A.requeteActualite('actualités sur l’IA'), 'l’IA', '« actualités » n’est pas répété dans la requête');
});

test('estRecente : moins d’un mois', () => {
  assert.ok(A.estRecente(new Date('2026-12-01'), MAINTENANT));
  assert.ok(!A.estRecente(new Date('2026-10-01'), MAINTENANT));
  assert.ok(!A.estRecente(null, MAINTENANT));
});

test('lireBingRss : adresse réelle de l’article, date gardée, liens Bing et non http écartés', () => {
  const xml = `<rss><channel>
    <item><title>Nouveau modèle libre</title><link>http://www.bing.com/news/apiclick.aspx?ref=FexRss&amp;url=https%3a%2f%2fexemple.org%2fia%2fmodele&amp;c=1</link><description>Un modèle sort.</description><pubDate>Mon, 21 Dec 2026 09:00:00 GMT</pubDate></item>
    <item><title>Pub</title><link>https://www.bing.com/aclick?x=1</link><description>x</description></item>
    <item><title>Piège</title><link>http://www.bing.com/news/apiclick.aspx?url=javascript%3aalert(1)</link></item>
  </channel></rss>`;
  const l = R.lireBingRss(xml);
  assert.equal(l.length, 1);
  assert.equal(l[0].url, 'https://exemple.org/ia/modele');
  assert.match(l[0].date, /21 Dec 2026/);
  dansLeTemps(() => assert.deepEqual(R.lireBingRss('<item><title>x'.repeat(30_000)), [], 'un flux piégé (sans fin d’article) ne bloque rien'), 500, 'flux piégé');
});

// Un faux moteur : 6 résultats, dont un que le moteur date de 2025 et une page qui se révèle vieille à la lecture.
const RESULTATS = [
  { titre: 'IA : un nouveau modèle libre', url: 'https://a.exemple.org/ia', extrait: 'modèle IA', date: '2026-12-20T08:00:00Z' },
  { titre: 'Évolution de l’IA en décembre', url: 'https://b.exemple.org/evolution', extrait: 'évolution IA' },
  { titre: 'IA vieille page', url: 'https://c.exemple.org/vieux', extrait: 'IA' },
  { titre: 'IA en 2025', url: 'https://d.exemple.org/2025', extrait: 'IA', date: '2025-03-01' },
  { titre: 'Évolution de l’IA sans date', url: 'https://e.exemple.org/sans-date', extrait: 'évolution IA' },
  { titre: 'IA autre', url: 'https://f.exemple.org/autre', extrait: 'IA', date: '2026-12-10' },
];
const PAGES = {
  'https://a.exemple.org/ia': '<p>Un nouveau modèle d’IA libre est sorti cette semaine avec de très bons résultats en raisonnement.</p>',
  'https://b.exemple.org/evolution': '<meta property="article:published_time" content="2026-12-22T07:00:00Z"><p>L’évolution de l’IA ce mois-ci : les agents deviennent plus autonomes et plus fiables.</p>',
  'https://c.exemple.org/vieux': '<meta name="date" content="2024-05-01"><p>Une vieille page sur l’IA qui ne devrait jamais être citée ici.</p>',
  'https://e.exemple.org/sans-date': '<p>Une page sur l’IA sans aucune date de publication indiquée dans son code.</p>',
  'https://f.exemple.org/autre': '<p>Une autre page sur l’IA publiée au début du mois de décembre dernier.</p>',
};

test('rechercheActualite : moteur « récent », 5 pages lues au plus, plus d’un mois écartées, la plus récente d’abord', async () => {
  const vus = [], lues = [];
  const res = await R.rechercheActualite('l’évolution de l’IA', {
    maintenant: MAINTENANT,
    moteur: async (q, o) => { vus.push([q, o]); return RESULTATS; },
    lire: async url => { lues.push(url); return PAGES[url] || ''; },
  });
  assert.ok(vus.every(([, o]) => o?.recent === true), 'le moteur est appelé en mode récent');
  assert.deepEqual(vus.map(([q]) => q), ['l’évolution de l’IA actualités', 'l’évolution de l’IA décembre 2026']);
  assert.ok(lues.length <= 5, '5 pages lues au plus');
  assert.ok(!lues.includes('https://d.exemple.org/2025'), 'une page que le moteur date de plus d’un mois n’est pas ouverte');
  const urls = res.resultats.map(r => r.url);
  assert.ok(!urls.includes('https://c.exemple.org/vieux'), 'une page vieille à la lecture est écartée');
  assert.equal(urls[0], 'https://b.exemple.org/evolution', 'la date de la page passe avant celle du moteur, la plus récente d’abord');
  assert.equal(res.resultats[0].dateTexte, '22 décembre 2026');
  assert.ok(res.resultats.every(r => r.dateTexte), 'une page sans date est écartée');
  const datees = res.resultats.filter(r => r.date).map(r => r.date.getTime());
  assert.deepEqual(datees, [...datees].sort((x, y) => y - x), 'la plus récente d’abord');
  assert.ok(res.recentes >= 3);
  assert.ok(res.anciennes >= 2);
  assert.ok(!urls.includes('https://e.exemple.org/sans-date'), 'une page sans date lue est écartée');
  assert.equal(res.sansDate, 1);
  const s = R.versSourcesActu(res);
  assert.match(s[0].extrait, /^\(publié le 22 décembre 2026\) /);
});

test('rechercheActualite : jamais plus de 5 pages ouvertes', async () => {
  const lues = [];
  const dix = Array.from({ length: 10 }, (_, k) => ({ titre: `IA page ${k}`, url: `https://p${k}.exemple.org/ia`, extrait: 'IA' }));
  await R.rechercheActualite('IA limite', { maintenant: MAINTENANT, moteur: async () => dix, lire: async url => { lues.push(url); return ''; } });
  assert.equal(lues.length, 5);
});

test('rechercheActualite : une question en anglais cherche en anglais', async () => {
  const vus = [];
  await R.rechercheActualite('AI', { maintenant: MAINTENANT, langue: 'en', moteur: async q => { vus.push(q); return []; }, lire: async () => '' });
  assert.deepEqual(vus, ['AI news', 'AI December 2026']);
});

test('rechercheActualite : tous les moteurs en panne → « pas pu chercher », pas « rien trouvé »', async () => {
  const res = await R.rechercheActualite('sujet en panne', { maintenant: MAINTENANT, moteur: async () => { throw new Error('bloqué'); }, lire: async () => '' });
  assert.equal(res.moteurEnPanne, true);
  assert.equal(R.texteSansActu(res), R.MOTEUR_EN_PANNE);
});

const RES_ACTU = { actualite: true, recentes: 2, resultats: [
  { titre: 'Agents plus autonomes', url: 'https://b.exemple.org/evolution', dateTexte: '22 décembre 2026', phrases: ['Les agents deviennent plus autonomes.'] },
  { titre: 'Nouveau modèle libre', url: 'https://a.exemple.org/ia', dateTexte: '20 décembre 2026', phrases: ['Un modèle libre est sorti.'] },
] };

test('repondreLibre : une question d’actualité cherche d’office, même quand le cerveau peut choisir une action', async () => {
  let requete = null, vu = '';
  const r = await repondreLibre({
    message: 'quoi de neuf c’est dernier temps sur l’évolution de l’IA ?', moi: '', guide: '', decisions: [], idSession: null, maintenant: MAINTENANT,
    actions: [{ id: 'chercher', quand: 'chercher sur le web' }, { id: 'sante', quand: 'santé du PC' }],
    chercherActu: async q => { requete = q; return RES_ACTU; },
    chercher: async () => { throw new Error('la recherche ordinaire ne doit pas servir'); },
    rediger: async c => { vu = c; return '- 22 décembre 2026 : les agents deviennent plus autonomes [1].\n- 20 décembre 2026 : un modèle libre est sorti [2].\nLa tendance : des IA plus autonomes.'; },
    verifier: tout,
  });
  assert.equal(requete, 'l’évolution de l’IA', 'seul le sujet part au moteur');
  assert.doesNotMatch(vu, /ACTION:/, 'pas d’action possible : la recherche est déjà faite');
  assert.doesNotMatch(vu, /CHERCHER:/);
  assert.match(vu, /Nous sommes le 23 décembre 2026/);
  assert.match(vu, /publié le 22 décembre 2026/);
  assert.match(vu, /UNIQUEMENT sur les résultats web/);
  assert.equal(r.action, undefined);
  assert.equal(r.sources?.length, 2);
  assert.match(r.texte, /22 décembre 2026/);
  assert.doesNotMatch(r.texte, /prudence/i);
});

test('repondreLibre : le cerveau répond de mémoire sans citer → la liste datée des pages, pas sa réponse', async () => {
  const r = await repondreLibre({
    message: 'quoi de neuf en IA ?', moi: '', guide: '', decisions: [], idSession: null, maintenant: MAINTENANT,
    chercherActu: async () => RES_ACTU,
    rediger: async () => 'Rien de fou, les modèles deviennent plus compacts.',
    verifier: tout,
  });
  assert.doesNotMatch(r.texte, /Rien de fou/);
  assert.match(r.texte, /\[1\] 22 décembre 2026 : Agents plus autonomes/);
  assert.equal(r.sources.length, 2);
});

test('repondreLibre : rien de récent → Léo le dit, sans appeler le cerveau', async () => {
  let appels = 0;
  const r = await repondreLibre({
    message: 'quelles sont les nouveautés de l’IA ?', moi: '', guide: '', decisions: [], idSession: null, maintenant: MAINTENANT,
    chercherActu: async () => ({ actualite: true, resultats: [], recentes: 0, anciennes: 4 }),
    chercherValable: async () => ({ valable: true, resultats: [], nonLues: [] }),
    rediger: async () => { appels++; return 'De mémoire…'; },
    verifier: tout,
  });
  assert.equal(appels, 0);
  assert.ok(r.texte.startsWith(A.RIEN_DE_RECENT));
  assert.match(r.texte, /J’ai écarté 4 pages de plus d’un mois/);
});

test('repondreLibre : action de Léo déjà comprise (actualitePermise: false) → pas de recherche d’actualité', async () => {
  let actu = 0;
  await repondreLibre({ message: 'santé du pc ces derniers jours ?', moi: '', guide: '', decisions: [], idSession: null, actualitePermise: false,
    chercherActu: async () => { actu++; return RES_ACTU; }, chercher: async () => [], rediger: async () => 'ACTION: sante', verifier: tout, actions: [{ id: 'sante', quand: 'santé du PC' }] });
  assert.equal(actu, 0);
});

test('repondreLibre : une question ordinaire ne passe pas par la recherche d’actualité', async () => {
  let actu = 0;
  await repondreLibre({ message: 'explique-moi les fractions', moi: '', guide: '', decisions: [], idSession: null,
    chercherActu: async () => { actu++; return RES_ACTU; }, chercher: async () => [], rediger: async () => 'Une fraction partage un tout.', verifier: tout });
  assert.equal(actu, 0);
});

test('consigne : la règle d’actualité n’est donnée qu’avec des résultats vérifiés', () => {
  const regle = R.reglesActualite({ maintenant: MAINTENANT, recentes: 0 });
  assert.match(regle, /Aucune de ces pages n’a une date sûre de moins d’un mois/);
  assert.match(consigne({ message: 'x', web: 'Résultats web…', webVerifie: true, actualite: regle }), /Question d’actualité/);
  assert.doesNotMatch(consigne({ message: 'x', web: 'Recherche web : rien', webVerifie: false, actualite: regle }), /Question d’actualité/);
});

test('synthese (sans cerveau) : une liste datée de 5 sources au plus, ou « rien de récent »', async () => {
  const s = await R.synthese('quoi de neuf en IA', RES_ACTU, { verifier: tout });
  assert.match(s.texte, /\[1\] 22 décembre 2026 : Agents plus autonomes/);
  assert.equal(s.sources.length, 2);
  const vide = await R.synthese('quoi de neuf en IA', { actualite: true, resultats: [] }, { verifier: tout });
  assert.equal(vide.texte, A.RIEN_DE_RECENT);
  const sansDate = await R.synthese('quoi de neuf en IA', { actualite: true, recentes: 0, resultats: [{ titre: 'Page IA', url: 'https://x.exemple.org/ia', dateTexte: null, phrases: ['Une phrase.'] }] }, { verifier: tout });
  assert.match(sansDate.texte, /\[1\] \(date non trouvée\) Page IA/);
});

// ---------- Images d'aperçu ----------
const S = await import('../src/sources.mjs');
const PNG = Buffer.concat([Buffer.from([0x89, 0x50, 0x4e, 0x47, 0x0d, 0x0a, 0x1a, 0x0a]), Buffer.alloc(40)]);
PNG.writeUInt32BE(120, 16); PNG.writeUInt32BE(80, 20); // 120 × 80
const faux = reponses => { let k = 0; return { qualite: async () => 'bonne', resoudre: async () => ['93.184.216.34'], requete: async () => reponses[Math.min(k++, reponses.length - 1)] }; };

test('imageDePage : og:image ou twitter:image, adresse complète en https seulement', () => {
  assert.equal(A.imageDePage('<meta content="https://cdn.exemple.org/a.jpg?w=1&amp;h=2" property="og:image">'), 'https://cdn.exemple.org/a.jpg?w=1&h=2');
  assert.equal(A.imageDePage('<meta name="twitter:image" content="/img/b.png">', 'https://site.org/article'), 'https://site.org/img/b.png');
  assert.equal(A.imageDePage('<meta property="og:image" content="http://site.org/c.jpg">'), null, 'http refusé');
  assert.equal(A.imageDePage('<meta property="og:image" content="javascript:alert(1)">'), null);
  assert.equal(A.imageDePage('<p>rien</p>'), null);
});

test('versSourceChat et sessions : l’image d’aperçu suit la source, jamais une adresse locale ou http', () => {
  assert.equal(S.versSourceChat({ titre: 't', url: 'https://a.org/x', image: 'https://a.org/i.jpg' }, 1).image, 'https://a.org/i.jpg');
  assert.ok(!('image' in S.versSourceChat({ titre: 't', url: 'https://a.org/x', image: 'https://127.0.0.1/i.jpg' }, 1)));
  assert.ok(!('image' in S.versSourceChat({ titre: 't', url: 'https://a.org/x', image: 'http://a.org/i.jpg' }, 1)));
  assert.ok(!('image' in S.versSourceChat({ titre: 't', url: 'https://a.org/x', image: 'https://intranet/i.jpg' }, 1)));
});

test('lireImage : seulement une vraie image (pas de SVG), 900 Ko au plus, jamais après une redirection vers http', async () => {
  const ok = await S.lireImage('https://cdn.exemple.org/a.png', faux([{ statut: 200, corps: PNG, type: 'image/png' }]));
  assert.equal(ok.type, 'image/png');
  assert.equal(await S.lireImage('https://cdn.exemple.org/a.svg', faux([{ statut: 200, corps: Buffer.from('<svg xmlns="http://www.w3.org/2000/svg"><script>x</script></svg>'), type: 'image/svg+xml' }])), null);
  assert.equal(await S.lireImage('https://cdn.exemple.org/gros.png', faux([{ statut: 200, corps: PNG, coupe: true, type: 'image/png' }])), null, 'image coupée à 900 Ko : refusée');
  assert.equal(await S.lireImage('https://cdn.exemple.org/r.png', faux([{ statut: 302, location: 'http://cdn.exemple.org/r.png' }, { statut: 200, corps: PNG }])), null);
  assert.equal(await S.lireImage('https://cdn.exemple.org/r.png', faux([{ statut: 302, location: 'https://10.0.0.1/r.png' }, { statut: 200, corps: PNG }])), null, 'redirection vers le réseau local : refusée');
  assert.equal(await S.lireImage('https://192.168.1.2/a.png', faux([{ statut: 200, corps: PNG }])), null);
  assert.equal(S.typeImage(Buffer.from('GIF89a' + 'x'.repeat(10))), 'image/gif');
});

test('API : /api/apercu exige le jeton et ne renvoie rien pour une adresse refusée', async () => {
  const { demarrer } = await import('../src/serveur.mjs');
  const { srv, jeton, url } = await demarrer({ port: 0, routines: false });
  try {
    const u = encodeURIComponent('https://intranet.local/a.png');
    assert.equal((await fetch(`${url}/api/apercu?u=${u}`)).status, 403);
    assert.equal((await fetch(`${url}/api/apercu?j=mauvais&u=${u}`)).status, 403);
    assert.equal((await fetch(`${url}/api/apercu?j=${jeton}&u=${u}`)).status, 404);
  } finally { srv.close(); }
});

// ---------- « Explique plus simplement » ----------
const { simplifier, veutPlusSimple, PLUS_SIMPLE, SIMPLE_REFUSE } = await import('../src/reflexion.mjs');
const DERNIER = { qui: 'lion', texte: '- 22 décembre 2026 : les agents deviennent plus autonomes [2].\n- 20 décembre 2026 : un modèle libre est sorti [4].',
  sources: [{ n: 2, titre: 'Agents', url: 'https://b.exemple.org/evolution', site: 'b.exemple.org' }, { n: 4, titre: 'Modèle', url: 'https://a.exemple.org/ia', site: 'a.exemple.org', image: 'https://a.exemple.org/i.jpg' }] };

test('veutPlusSimple : le bouton et les tournures proches', () => {
  for (const t of [PLUS_SIMPLE, 'explique-le plus simplement', 'Léo, explique plus simple stp', 'plus simple', 'simplifie', 'réexplique plus simplement ?']) assert.ok(veutPlusSimple(t), t);
  for (const t of ['explique-moi les fractions', 'comment simplifier une fraction ?', 'plus simple à installer ?']) assert.ok(!veutPlusSimple(t), t);
});

test('simplifier : mêmes faits, renvois renumérotés, sources gardées avec leur image', async () => {
  let vu = '';
  const r = await simplifier(DERNIER, { rediger: async c => { vu = c; return 'Le 22 décembre 2026, les robots-assistants apprennent à se débrouiller seuls [1]. C’est un peu comme un enfant qui apprend à faire son lit. Le 20 décembre 2026, un nouveau cerveau gratuit est sorti [2].'; } });
  assert.match(vu, /autonomes \[1\]/);
  assert.match(vu, /sorti \[2\]/);
  assert.match(vu, /enfant de 5 ans/);
  assert.match(vu, /n’ajoute aucun fait/);
  assert.match(vu, /comparaison qui colle au sujet/);
  assert.equal(r.sources.length, 2);
  assert.equal(r.sources[1].image, 'https://a.exemple.org/i.jpg');
  assert.match(r.texte, /comme un enfant/);
});

test('simplifier : un chiffre inventé fait refuser la version simple ; rien à simplifier → null', async () => {
  const r = await simplifier(DERNIER, { rediger: async () => 'En 2027, 40 % des gens auront un robot [1].' });
  assert.ok(r.texte.startsWith(SIMPLE_REFUSE));
  assert.match(r.texte, /plus autonomes \[1\]/);
  assert.equal(await simplifier({ texte: 'Bonjour', sources: [] }, { rediger: async () => 'x' }), null);
});

test('repondreLibre : une réponse d’actualité sourcée propose « Explique plus simplement »', async () => {
  const r = await repondreLibre({ message: 'quoi de neuf en IA ?', moi: '', guide: '', decisions: [], idSession: null, maintenant: MAINTENANT,
    chercherActu: async () => RES_ACTU, rediger: async () => '- 22 décembre 2026 : agents [1].', verifier: tout });
  assert.ok(r.choix.includes(PLUS_SIMPLE));
});

test('simplifier : nombres en lettres, noms propres et « 5 » hors « 5 ans » refusés ; cerveau muet → réponse d’avant', async () => {
  const { SIMPLE_ECHEC } = await import('../src/reflexion.mjs');
  for (const faux of ['En deux mille vingt-sept, les robots vont partout [1].', 'Elon Musk a dit que les agents sont autonomes [1].', 'Bientôt 5 millions de robots [1].']) {
    const r = await simplifier(DERNIER, { rediger: async () => faux });
    assert.ok(r.texte.startsWith(SIMPLE_REFUSE), faux);
  }
  const ok = await simplifier(DERNIER, { rediger: async () => 'Pour un enfant de 5 ans : le 22 décembre 2026, les agents apprennent seuls [1]. C’est comme apprendre à faire du vélo.' });
  assert.ok(!ok.texte.startsWith(SIMPLE_REFUSE), '« 5 ans » vient de la consigne');
  const muet = await simplifier(DERNIER, { rediger: async () => null });
  assert.ok(muet.texte.startsWith(SIMPLE_ECHEC));
  assert.match(muet.texte, /plus autonomes \[1\]/);
});

test('lireImage : https à chaque redirection, taille annoncée plafonnée à 4000 × 4000', async () => {
  let vus = 0;
  const etapes = { qualite: async () => 'bonne', resoudre: async () => ['93.184.216.34'],
    requete: async ({ url }) => { vus++; return url.startsWith('https://a.') ? { statut: 302, location: 'http://b.exemple.org/x.png' } : { statut: 302, location: 'https://c.exemple.org/x.png' }; } };
  assert.equal(await S.lireImage('https://a.exemple.org/x.png', etapes), null);
  assert.equal(vus, 1, 'l’étape en http n’est jamais demandée');
  const geant = Buffer.from(PNG); geant.writeUInt32BE(30_000, 16); geant.writeUInt32BE(30_000, 20);
  assert.equal(await S.lireImage('https://cdn.exemple.org/g.png', faux([{ statut: 200, corps: geant }])), null);
  const normal = Buffer.from(PNG); normal.writeUInt32BE(640, 16); normal.writeUInt32BE(360, 20);
  assert.deepEqual(S.dimensions(normal, 'image/png'), { l: 640, h: 360 });
});

test('liste blanche : seule une image montrée par Léo est servie par /api/apercu', async () => {
  assert.ok(!S.imageConnue('https://inconnue.exemple.org/a.png'));
  S.versSourceChat({ titre: 't', url: 'https://a.org/x', image: 'https://cdn.exemple.org/connue.png' }, 1);
  assert.ok(S.imageConnue('https://cdn.exemple.org/connue.png'));
  const { demarrer } = await import('../src/serveur.mjs');
  const { srv, jeton, url } = await demarrer({ port: 0, routines: false });
  try {
    assert.equal((await fetch(`${url}/api/apercu?j=${jeton}&u=${encodeURIComponent('https://inconnue.exemple.org/a.png')}`)).status, 404, 'pas un proxy ouvert');
  } finally { srv.close(); }
});

// ---------- Essai du 23 déc. : aiguillage, moteurs, lenteur ----------
test('sa vraie phrase : « parle moi des nouveauté sur l’IA sur tout claude oupus 5.6 » cherche, avec le sujet seul', () => {
  const t = 'parle moi des nouveauté sur l’IA sur tout claude oupus 5.6';
  assert.ok(A.estActualite(t, { maintenant: MAINTENANT }));
  assert.equal(A.requeteActualite(t), 'l’IA claude oupus 5.6');
});

test('discussion : l’actualité n’est plus bloquée par une action mal devinée (« sur sante », « sur attente »)', async () => {
  const fs = await import('node:fs');
  const d = fs.readFileSync(new URL('../src/discussion.mjs', import.meta.url), 'utf8');
  assert.doesNotMatch(d, /actionSure/);
  assert.match(d, /let type = typeDeQuestion\(t\);[\s\S]{0,200}const actu = type === 'nouvelles'/);
});

test('lireGoogleRss : titres datés, seulement des liens news.google.com en https', () => {
  const xml = `<rss><channel>
    <item><title>Claude : une nouvelle version - Le Journal</title><link>https://news.google.com/rss/articles/CBMiAbc?oc=5</link><pubDate>Tue, 22 Dec 2026 08:00:00 GMT</pubDate><source url="https://journal.example">Le Journal</source></item>
    <item><title>Piège</title><link>https://evil.example/x</link></item>
    <item><title>Piège 2</title><link>http://news.google.com/rss/articles/x</link></item>
  </channel></rss>`;
  const l = R.lireGoogleRss(xml);
  assert.equal(l.length, 1);
  assert.equal(l[0].url, 'https://news.google.com/rss/articles/CBMiAbc?oc=5');
  assert.match(l[0].extrait, /\(Le Journal\)$/);
  assert.match(l[0].date, /22 Dec 2026/);
});

test('rechercheActualite : les deux formulations partent en même temps, une panne n’arrête pas l’autre', async () => {
  let enCours = 0, max = 0;
  const res = await R.rechercheActualite('IA parallèle', { maintenant: MAINTENANT, lire: async () => '',
    moteur: async q => { enCours++; max = Math.max(max, enCours); await new Promise(ok => setTimeout(ok, 30)); enCours--; if (q.endsWith('actualités')) throw new Error('bloqué'); return [{ titre: 'IA parallèle', url: 'https://x.exemple.org/ia', extrait: 'IA', date: '2026-12-21' }]; } });
  assert.equal(max, 2, 'en même temps');
  assert.equal(res.resultats.length, 1);
  assert.ok(!res.moteurEnPanne);
});

test('lenteur : un petit cerveau local qui réfléchit à voix haute répond directement (sauf réflexion approfondie)', async () => {
  const { sansReflexionCachee } = await import('../src/ia.mjs');
  const local = { url: 'http://127.0.0.1:11434/v1', modele: 'qwen3:4b' };
  assert.ok(sansReflexionCachee(local, 'equilibree'));
  assert.ok(!sansReflexionCachee(local, 'approfondie'));
  assert.ok(!sansReflexionCachee({ ...local, modele: 'llama3.2:3b' }, 'equilibree'));
  assert.ok(!sansReflexionCachee({ url: 'https://openrouter.ai/api/v1', modele: 'qwen/qwen3-30b', enLigne: true }, 'equilibree'), 'un cerveau en ligne ne change pas');
});

test('repondreLibre : une réponse d’actualité dit le temps de chaque étape, sans auto-relecture', async () => {
  let opts = null;
  const r = await repondreLibre({ message: 'quoi de neuf en IA ?', moi: '', guide: '', decisions: [], idSession: null, maintenant: MAINTENANT,
    chercherActu: async () => RES_ACTU, rediger: async (c, o) => { opts = o; return '- 22 décembre 2026 : agents [1].'; }, verifier: tout });
  assert.equal(opts?.critique, false);
  assert.ok(Number.isFinite(r.durees.recherche) && Number.isFinite(r.durees.cerveau));
});

test('tableau : pas de relance du lion pendant une réponse ni dans les 5 minutes après un échange', async () => {
  const fs = await import('node:fs');
  const h = fs.readFileSync(new URL('../public/tableau.html', import.meta.url), 'utf8');
  assert.match(h, /envoyer\.enRoute>0\|\|Date\.now\(\)-\(envoyer\.dernier\|\|0\)<300000\)return;dire\(r\.texte,r\.humeur\)/);
  assert.match(h, /function montrerDurees/);
});

test('relecture : les questions sur le PC ne partent pas sur le web ; le journal remplace news.google.com', () => {
  for (const t of ['état du disque en ce moment ?', 'combien de place libre actuellement ?', 'quoi de neuf dans le dossier téléchargements',
    'quelles routines ont tourné récemment ?', 'combien de RAM est utilisée en ce moment ?', 'le PC rame en ce moment ?', 'batterie actuellement ?'])
    assert.ok(!A.estActualite(t, { maintenant: MAINTENANT }), t);
  assert.equal(S.versSourceChat({ titre: 't', url: 'https://news.google.com/rss/articles/x', journal: 'Le Journal' }, 1).site, 'Le Journal');
  assert.equal(S.versSourceChat({ titre: 't', url: 'https://a.org/x', journal: 'Faux' }, 1).site, 'a.org', 'le nom de journal ne sert que pour Google Actualités');
});

// ---------- Son essai bourse (23 déc.) : accents, sources hors sujet, vraie synthèse, pastilles ----------
test('entités HTML : « &#224; » et « &amp;#232; » (encodé deux fois) redeviennent des lettres', () => {
  assert.equal(S.entites('les valeurs &amp;#224; suivre le 21 d&amp;#233;cembre'), 'les valeurs à suivre le 21 décembre');
  assert.equal(S.entites('&eacute;t&eacute; &#xE0; Paris &rsquo;'), 'été à Paris ’');
  assert.equal(S.entites('&#0; &#55296; &inconnu;'), '&#0; &#55296; &inconnu;', 'rien d’invalide ni d’inconnu');
  assert.equal(S.versSourceChat({ titre: 'Bourse : les valeurs &amp;#224; suivre', url: 'https://lerevenu.com/a' }, 1).titre, 'Bourse : les valeurs à suivre');
  assert.equal(R.lireBingRss('<item><title>Boeing apr&amp;#232;s des contrats</title><link>https://a.org/b</link></item>')[0].titre, 'Boeing après des contrats');
});

test('estGuide : les guides et pages pub ne sont pas des nouvelles', () => {
  for (const t of ['Les 7 avantages du PEA pour investir en Bourse', '10 conseils pour bien épargner', 'Comment investir en Bourse en 2027', 'Tout savoir sur le PEA', 'How to buy stocks', 'Qu’est-ce qu’une action ?'])
    assert.ok(R.estGuide(t), t);
  for (const t of ['Bourse : pourquoi les actions chinoises font partie des convictions d’AllianzGI pour 2027', 'Boeing décroche des contrats au Vietnam', 'Le CAC 40 termine en hausse de 1 %',
    'Grève SNCF : tout savoir sur le mouvement de jeudi', 'Les 3 raisons de la chute du CAC 40 ce mardi', 'Nouvelle définition du viol adoptée par le Sénat', 'What is behind the Fed rate cut? Analysts weigh in', '5 things to know about the jobs report'])
    assert.ok(!R.estGuide(t), t);
  assert.equal(S.entites('titre &#8238;tset&#8236; &#127;'), 'titre  tset   ', 'inversion du sens d’écriture et contrôles remplacés par une espace');
});

test('rechercheActualite : guide et page hors sujet écartés, même datés', async () => {
  const lues = [];
  const res = await R.rechercheActualite('bourse Paris', { maintenant: MAINTENANT, lire: async url => { lues.push(url); return ''; },
    moteur: async () => [
      { titre: 'Les 7 avantages du PEA pour investir en Bourse', url: 'https://pub.exemple.org/pea', extrait: 'bourse', date: '2026-12-21' },
      { titre: 'Recette de la galette', url: 'https://cuisine.exemple.org/galette', extrait: 'galette', date: '2026-12-21' },
      { titre: 'Bourse de Paris : le CAC 40 finit en hausse', url: 'https://eco.exemple.org/cac', extrait: 'bourse paris', date: '2026-12-22' },
    ] });
  assert.ok(!lues.includes('https://pub.exemple.org/pea'), 'un guide n’est même pas ouvert');
  assert.deepEqual(res.resultats.map(r => r.url), ['https://eco.exemple.org/cac']);
});

test('synthèse : l’essentiel, 3 points (ce qui se passe + pourquoi ça compte), à surveiller', () => {
  const r = R.reglesActualite({ maintenant: MAINTENANT });
  assert.match(r, /\*\*L’essentiel :\*\*/);
  assert.match(r, /pourquoi ça compte/);
  assert.match(r, /\*\*À surveiller :\*\*/);
  assert.match(r, /Ne fais pas une liste de titres/);
});

test('tableau : sources en pastilles compactes, titre entier au survol, construites en textContent', async () => {
  const fs = await import('node:fs');
  const h = fs.readFileSync(new URL('../public/tableau.html', import.meta.url), 'utf8');
  assert.match(h, /\.sources-leo li\{display:inline-flex;[^}]*border-radius:999px/);
  assert.match(h, /\.sources-leo a\{[^}]*text-overflow:ellipsis/);
  assert.match(h, /title:`\$\{s\.titre\} \(\$\{s\.site\}\)`/);
});
