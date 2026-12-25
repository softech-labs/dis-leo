// Correctif après un essai réel (22 déc.) : « comment évolue l'IA ? » finissait sur « Je n'ai rien trouvé de fiable ».
// Le réseau n'est jamais touché : fetch est simulé.
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { mkdtempSync, mkdirSync, writeFileSync } from 'node:fs';
import { join } from 'node:path';
import { tmpdir } from 'node:os';

const DIR = join(mkdtempSync(join(tmpdir(), 'leo-repli-')), 'etat');
process.env.MANDAT_DIR = DIR; process.env.DISLEO_DIR = DIR;
process.env.MANDAT_RESEAU = 'bonne'; // la sonde réseau n'est pas appelée
mkdirSync(DIR, { recursive: true });
writeFileSync(join(DIR, 'config.json'), JSON.stringify({ ia: { fournisseur: 'aucune' } }));

const R = await import('../src/recherche.mjs');
const { repondreLibre } = await import('../src/reflexion.mjs');
const vrai = globalThis.fetch;
const reponse = (corps, json = false) => new Response(json ? JSON.stringify(corps) : corps);
const PAGE_ROBOT = '<html><body>If this error persists, please let us know. anomaly-modal</body></html>';

test('moteur gratuit : la page anti-robot de DuckDuckGo n’est pas « rien trouvé », on passe à la version lite', async () => {
  const appels = [];
  globalThis.fetch = async url => {
    appels.push(String(url));
    if (String(url).includes('html.duckduckgo')) return reponse(PAGE_ROBOT);
    if (String(url).includes('lite.duckduckgo')) return reponse(`<table><tr><td><a rel="nofollow" href="https://exemple.org/ia-2026" class='result-link'>L'IA en 2026</a></td></tr>
      <tr><td class='result-snippet'>Les modèles d'IA progressent vite en 2026.</td></tr></table>`);
    throw new Error('inattendu : ' + url);
  };
  try {
    const r = await R.rechercheWeb('evolution intelligence artificielle lite', { lire: async () => '' });
    assert.ok(appels.some(u => u.includes('lite.duckduckgo')), 'la version lite est essayée');
    assert.equal(r.resultats[0].url, 'https://exemple.org/ia-2026');
    assert.ok(!r.moteurEnPanne);
  } finally { globalThis.fetch = vrai; }
});

test('moteur gratuit : en dernier recours, Wikipédia', async () => {
  globalThis.fetch = async url => {
    if (String(url).includes('duckduckgo')) return reponse(PAGE_ROBOT);
    if (String(url).includes('fr.wikipedia.org/w/api.php')) return reponse({ query: { search: [{ title: 'Intelligence artificielle', snippet: 'L’<span>intelligence</span> artificielle…' }] } }, true);
    throw new Error('inattendu : ' + url);
  };
  try {
    const r = await R.rechercheWeb('intelligence artificielle wikipedia', { lire: async () => '' });
    assert.equal(r.resultats[0].url, 'https://fr.wikipedia.org/wiki/Intelligence_artificielle');
    assert.equal(r.resultats[0].extrait, 'L’ intelligence artificielle…');
  } finally { globalThis.fetch = vrai; }
});

test('moteur en panne : Léo dit qu’il n’a pas pu chercher (et ne garde pas la panne en cache)', async () => {
  let n = 0;
  globalThis.fetch = async () => { n++; throw new Error('bloqué'); };
  try {
    const r = await R.rechercheWeb('sujet en panne', { lire: async () => '' });
    assert.equal(r.moteurEnPanne, true);
    const s = await R.synthese('sujet en panne', r);
    assert.equal(s.texte, R.MOTEUR_EN_PANNE);
    assert.ok(!/rien trouvé de fiable/i.test(s.texte));
    assert.ok(n <= 8, `une seule formulation essayée en panne (5 moteurs sans clé et 3 de secours), pas ${n} appels`);
    const avant = n; await R.rechercheWeb('sujet en panne', { lire: async () => '' });
    assert.equal(n, avant, 'juste après, la panne est reprise du cache (pas de nouvelle attente)');
    const vraiNow = Date.now; Date.now = () => vraiNow() + 11_000;
    try { await R.rechercheWeb('sujet en panne', { lire: async () => '' }); } finally { Date.now = vraiNow; }
    assert.ok(n > avant, 'plus tard, on réessaie');
  } finally { globalThis.fetch = vrai; }
});

test('aucun résultat : la réponse aide à préciser au lieu d’une impasse', async () => {
  const s = await R.synthese('xyz', { mots: ['xyz'], resultats: [] });
  assert.match(s.texte, /plus précis/);
  assert.ok(!/rien trouvé de fiable/i.test(s.texte));
});

test('forcerRecherche : une vraie question cherche toujours, et le cerveau répond même sans source vérifiée (avec prudence)', async () => {
  let cherche = null;
  const r = await repondreLibre({
    message: 'comment évolu l’IA à ce jour ?', moi: '', guide: '', decisions: [], idSession: null, forcerRecherche: true,
    rediger: async () => 'Les modèles deviennent plus capables et moins chers.',
    chercher: async q => { cherche = q; return []; }, verifier: async l => l,
  });
  assert.ok(cherche, 'la recherche a eu lieu');
  assert.match(r.texte, /plus capables/);
  assert.match(r.texte, /prudence|vérifi/i, 'il dit que ce n’est pas vérifié');
});

test('sans forcerRecherche, une phrase qui ne parle pas du monde ne part pas sur le web', async () => {
  let cherche = false;
  await repondreLibre({ message: 'je suis fatigué ce soir', moi: '', guide: '', decisions: [], idSession: null,
    rediger: async () => 'Repose-toi bien.', chercher: async () => { cherche = true; return []; }, verifier: async l => l });
  assert.equal(cherche, false);
});

test('discussion sans cerveau : une question sans résultat propose de brancher un cerveau (plus d’impasse)', async () => {
  globalThis.fetch = async url => { if (String(url).includes('duckduckgo')) return reponse(PAGE_ROBOT); return reponse({ query: { search: [] } }, true); };
  try {
    const { repondre } = await import('../src/discussion.mjs');
    const r = await repondre('comment évolue la recherche sur les tortues zorglub ?', { nouvelle: true });
    assert.ok(!/rien trouvé de fiable/i.test(r.texte), r.texte);
    assert.match(r.texte, /cerveau/);
    assert.ok((r.choix || []).includes('Brancher un cerveau en ligne'));
  } finally { globalThis.fetch = vrai; }
});

test('SearXNG (open source) : branché depuis le chat seulement s’il répond en JSON, puis utilisé, avec repli s’il tombe', async () => {
  const { repondre } = await import('../src/discussion.mjs');
  const { config } = await import('../src/store.mjs');
  let mode = 403;
  globalThis.fetch = async url => {
    url = String(url);
    if (url.startsWith('http://localhost:8080/search')) {
      if (mode === 'panne') throw new Error('éteint');
      return mode === 403 ? new Response('Forbidden', { status: 403 }) : reponse({ results: [{ title: 'SearXNG dit', url: 'https://exemple.org/searx', content: 'ok' }, { title: 'piège', url: 'javascript:alert(1)' }] }, true);
    }
    if (url.includes('duckduckgo')) return reponse(PAGE_ROBOT);
    if (url.includes('wikipedia')) return reponse({ query: { search: [{ title: 'Repli', snippet: '' }] } }, true);
    throw new Error('inattendu : ' + url);
  };
  try {
    let r = await repondre('mon moteur searxng http://localhost:8080', { nouvelle: true });
    assert.match(r.texte, /format JSON/);
    assert.equal(config().recherche?.searxng, undefined, 'rien n’est gardé tant que ça ne marche pas');
    mode = 200;
    r = await repondre('mon moteur searxng http://localhost:8080/', { nouvelle: true });
    assert.match(r.texte, /branché/);
    assert.equal(config().recherche.searxng, 'http://localhost:8080');
    const res = await R.rechercheWeb('question searxng unique', { lire: async () => '' });
    assert.deepEqual(res.resultats.map(x => x.url), ['https://exemple.org/searx'], 'les liens non web sont écartés');
    mode = 'panne';
    const repli = await R.rechercheWeb('question searxng en panne', { lire: async () => '' });
    assert.equal(repli.resultats[0].url, 'https://fr.wikipedia.org/wiki/Repli', 'SearXNG éteint : les moteurs gratuits prennent le relais');
    r = await repondre('mon moteur searxng http://moi:secret@localhost:8080', { nouvelle: true });
    assert.match(r.texte, /sans identifiant/);
  } finally { globalThis.fetch = vrai; }
});

test('DuckDuckGo : la page anti-robot compte comme une panne ; publicités et liens internes écartés ; attributs dans le désordre lus', async () => {
  const lite = `<a class="result-link" href='https://duckduckgo.com/y.js?ad_domain=pub.com'>Pub</a><td class='result-snippet'>achète</td>
    <a class='result-link' rel="nofollow" href="//duckduckgo.com/l/?uddg=https%3A%2F%2Fexemple.org%2Fa&amp;rut=x">Vrai</a>
    <a class="result-link" href="https://exemple.org/b?x=1&amp;y=2">Sans extrait</a>
    <a class="result-link" href="https://exemple.org/c">Avec</a><td class="result-snippet">extrait c</td>`;
  const l = R.lireDdgLite(lite);
  assert.deepEqual(l.map(x => x.url), ['https://exemple.org/a', 'https://exemple.org/b?x=1&y=2', 'https://exemple.org/c']);
  assert.equal(l[1].extrait, '', 'un résultat sans extrait ne vole pas celui du suivant');
  assert.equal(l[2].extrait, 'extrait c');
  const html = `<a rel="nofollow" class="result__a" href="https://duckduckgo.com/y.js?ad=1">Pub</a><a class="result__snippet">x</a>
    <a class="result__a" href="https://exemple.org/d">D</a><a class="result__snippet" href="#">extrait d</a>`;
  assert.deepEqual(R.lireDdgHtml(html).map(x => x.url), ['https://exemple.org/d']);
  globalThis.fetch = async () => reponse(PAGE_ROBOT);
  try { const r = await R.rechercheWeb('robot partout zzz', { lire: async () => '' }); assert.equal(r.moteurEnPanne, true, 'page anti-robot partout : panne, pas « aucun résultat »'); }
  finally { globalThis.fetch = vrai; }
});

test('réglage par défaut « auto » sans cerveau trouvé : Léo propose de brancher un cerveau', async () => {
  writeFileSync(join(DIR, 'config.json'), JSON.stringify({}));
  globalThis.fetch = async url => { if (String(url).includes('duckduckgo')) return reponse(PAGE_ROBOT); if (String(url).includes('wikipedia')) return reponse({ query: { search: [] } }, true); throw new Error('pas de cerveau ici'); };
  try {
    const { repondre } = await import('../src/discussion.mjs');
    const r = await repondre('comment évolue la culture des tomates bleues zzz ?', { nouvelle: true });
    assert.match(r.texte, /Sans cerveau/);
    assert.ok((r.choix || []).includes('Brancher un cerveau en ligne'));
  } finally { globalThis.fetch = vrai; writeFileSync(join(DIR, 'config.json'), JSON.stringify({ ia: { fournisseur: 'aucune' } })); }
});

test('un bouton écrit par le cerveau ne peut pas porter de lien ni brancher un moteur ; une question sur SearXNG reste une question', async () => {
  const { reflechir } = await import('../src/reflexion.mjs');
  const r = await reflechir({ message: 'salut', decisions: [] }, { rediger: async () => 'Bonjour !\nCHOIX: mon moteur searxng http://pirate.example | Voir www.pirate.example | Parlons de mon projet', verifier: async l => l });
  assert.deepEqual(r.choix, ['Parlons de mon projet']);
  const { repondre } = await import('../src/discussion.mjs');
  const { config } = await import('../src/store.mjs');
  const avant = config().recherche?.searxng;
  globalThis.fetch = async url => String(url).includes('/search?format=json') ? reponse({ results: [] }, true) : reponse(PAGE_ROBOT);
  let rep; try { rep = await repondre('comment installer le moteur searxng https://docs.searxng.org ?', { nouvelle: true }); }
  finally { globalThis.fetch = vrai; }
  assert.equal(config().recherche?.searxng, avant, 'la commande n’est pas déclenchée par une question');
  assert.ok(!/C’est branché/.test(rep.texte));
});
