// Séance « Léo collègue », étape 2 : des réponses vivantes.
// public/rendu.js (markdown sûr, graphiques SVG, étapes, pastilles, lecture du flux) est EXÉCUTÉ dans node:vm
// avec un petit faux DOM ; puis le vrai envoyer() / discuterEnFlux() de tableau.html lit un faux flux.
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { fileURLToPath } from 'node:url';
import vm from 'node:vm';

const lire = f => readFileSync(fileURLToPath(new URL('../' + f, import.meta.url)), 'utf8');
const RENDU = lire('public/rendu.js');
const html = lire('public/tableau.html');
const entre = (a, b) => { const i = html.indexOf(a); assert.ok(i >= 0, `repère manquant : ${a}`); const j = html.indexOf(b, i); assert.ok(j > i, `fin manquante : ${b}`); return html.slice(i, j); };
const ligne = debut => { const i = html.indexOf(debut); assert.ok(i >= 0, debut); return html.slice(i, html.indexOf('\n', i)); };

// ---------- Faux DOM (juste ce qu'il faut) ----------
class Noeud {
  constructor(tag, ns) { this.tagName = String(tag).toUpperCase(); this.tag = String(tag).toLowerCase(); this.ns = ns || null; this.childNodes = []; this.parentNode = null; this.dataset = {}; this.attrs = {}; this.hidden = false; this._texte = ''; this._cls = new Set(); this.style = {}; }
  get children() { return this.childNodes.filter(c => c.tag !== '#text'); }
  get childElementCount() { return this.children.length; }
  get className() { return [...this._cls].join(' '); }
  set className(v) { this._cls = new Set(String(v).split(/\s+/).filter(Boolean)); }
  get classList() { const s = this._cls; return { add: (...c) => c.forEach(x => s.add(x)), remove: (...c) => c.forEach(x => s.delete(x)), contains: c => s.has(c), toggle: (c, oui) => { if (oui ?? !s.has(c)) s.add(c); else s.delete(c); } }; }
  get id() { return this.attrs.id || ''; }
  set id(v) { this.attrs.id = String(v); }
  setAttribute(k, v) { if (k === 'class') this.className = v; else this.attrs[k] = String(v); }
  getAttribute(k) { return k === 'class' ? this.className : k in this.attrs ? this.attrs[k] : null; }
  removeAttribute(k) { delete this.attrs[k]; }
  _prendre(x) { if (typeof x === 'string') { const t = new Noeud('#text'); t._texte = x; x = t; } if (x.parentNode) x.parentNode.removeChild(x); x.parentNode = this; return x; }
  append(...k) { for (const x of k) { if (x == null || x === '') continue; this.childNodes.push(this._prendre(x)); } }
  appendChild(x) { this.append(x); return x; }
  replaceChildren(...k) { for (const c of this.childNodes) c.parentNode = null; this.childNodes = []; this.append(...k); }
  replaceChild(neuf, vieux) { const i = this.childNodes.indexOf(vieux); assert.ok(i >= 0, 'replaceChild : enfant absent'); this._prendre(neuf); this.childNodes[i] = neuf; neuf.parentNode = this; vieux.parentNode = null; return vieux; }
  removeChild(x) { this.childNodes = this.childNodes.filter(c => c !== x); x.parentNode = null; return x; }
  remove() { if (this.parentNode) this.parentNode.removeChild(this); }
  after(x) { const p = this.parentNode; p._prendre(x); p.childNodes.splice(p.childNodes.indexOf(this) + 1, 0, x); x.parentNode = p; }
  set textContent(t) { for (const c of this.childNodes) c.parentNode = null; this.childNodes = []; this._texte = String(t); }
  get textContent() { return this._texte + this.childNodes.map(c => c.textContent).join(''); }
  tous() { const o = []; const f = n => { for (const c of n.childNodes) { o.push(c); f(c); } }; f(this); return o; }
  par(tag) { return this.tous().filter(n => n.tag === tag); }
  querySelector(s) { assert.ok(/^\.[\w-]+$/.test(s), `sélecteur non pris en charge : ${s}`); return this.parClasse(s.slice(1))[0] || null; }
  parClasse(c) { return this.tous().filter(n => n._cls.has(c)); }
}
const document = { createElement: t => new Noeud(t), createElementNS: (ns, t) => new Noeud(t, ns), createTextNode: t => { const n = new Noeud('#text'); n._texte = String(t); return n; } };

function charger(extra = {}) {
  const ctx = vm.createContext({ document, URL, TextDecoder, setTimeout, clearTimeout, console, navigator: { clipboard: { writeText: async t => { ctx.copie = t; } } }, ...extra });
  vm.runInContext(RENDU, ctx);
  return ctx;
}
const R = charger();
const md = texte => R.rendreMarkdown(texte, new Noeud('div'));

// ---------- Sûreté du fichier ----------
test('rendu.js : jamais d’écriture HTML brute ni d’eval, syntaxe de script classique', () => {
  const code = RENDU.split('\n').filter(l => !l.trim().startsWith('//')).join('\n');
  assert.ok(!/innerHTML|insertAdjacentHTML|outerHTML|document\.write|\beval\(|new Function/.test(code), 'aucune écriture HTML brute');
  assert.ok(!/\bimport\b|\bexport\b/.test(code), 'script classique, comme claude-page.js');
  assert.ok(!/fetch\(|XMLHttpRequest/.test(code), 'rendu.js ne parle pas au réseau tout seul');
  for (const f of ['rendreMarkdown', 'rendreEnDirect', 'graphiqueSVG', 'blocEtapes', 'pastillesSources', 'relierRenvoisMd', 'barreActions', 'lireFluxSSE']) assert.equal(typeof R[f], 'function', f);
});

test('tableau.html charge rendu.js avant son script principal', () => {
  const i = html.indexOf('<script src="/rendu.js?v=1"></script>');
  assert.ok(i > 0 && i < html.indexOf("<script>\nconst JETON='__JETON__';"), 'chargé juste avant');
});

// ---------- Markdown ----------
test('markdown : titres, gras, italique, barré, code en ligne, retours à la ligne', () => {
  const b = md('# Grand titre\n## Moyen\nDu **gras**, de l’*italique*, du ~~barré~~ et `npm test`.\nLigne 2\nnom_de_fichier_ok');
  assert.deepEqual(b.children.map(n => n.tag), ['h3', 'h4', 'p']);
  assert.equal(b.children[0].textContent, 'Grand titre');
  const p = b.children[2];
  assert.equal(p.par('strong')[0].textContent, 'gras');
  assert.equal(p.par('em')[0].textContent, 'italique');
  assert.equal(p.par('del')[0].textContent, 'barré');
  assert.equal(p.par('code')[0].textContent, 'npm test');
  assert.equal(p.par('br').length, 2, 'un saut de ligne simple reste un saut de ligne');
  assert.ok(p.textContent.endsWith('nom_de_fichier_ok') && !p.par('em').some(e => e.textContent === 'de'), 'les _ dans un mot restent du texte');
  assert.ok(b.classList.contains('md'));
});

test('markdown : listes à puces et numérotées, sous-liste, liste juste après une phrase', () => {
  const b = md('Voici :\n1. AllianzGI aime **Shenzhen**\n2. Le PEA\n   - 7 millions\n   - fin 2025\n\n- pomme\n- poire\n\n4. quatre\n5. cinq');
  assert.deepEqual(b.children.map(n => n.tag), ['p', 'ol', 'ul', 'ol']);
  const ol = b.children[1];
  assert.equal(ol.children.length, 2);
  assert.equal(ol.children[0].par('strong')[0].textContent, 'Shenzhen');
  assert.deepEqual(ol.children[1].par('ul')[0].children.map(li => li.textContent), ['7 millions', 'fin 2025']);
  assert.deepEqual(b.children[2].children.map(li => li.textContent), ['pomme', 'poire']);
  assert.equal(b.children[3].getAttribute('start'), '4', 'une liste qui commence à 4 garde son numéro');
});

test('markdown : citation, ligne de séparation, tableau aligné, bloc de code avec Copier', async () => {
  const b = md('> Une citation\n> sur deux lignes\n\n---\n\n| Valeur | Cours |\n|:--|--:|\n| BNP | 62,1 |\n| Kering | 310 |\n\n```js\nconst a = 1 < 2;\n```');
  assert.deepEqual(b.children.map(n => n.tag), ['blockquote', 'hr', 'div', 'div']);
  const t = b.children[2];
  assert.ok(t.classList.contains('tableau-md') && t.getAttribute('role') === 'region' && t.getAttribute('tabindex') === '0', 'tableau défilable au clavier');
  assert.deepEqual(t.par('th').map(x => [x.textContent, x.getAttribute('scope'), x.className]), [['Valeur', 'col', ''], ['Cours', 'col', 'a-droite']]);
  assert.deepEqual(t.par('tr').slice(1).map(r => r.par('td').map(x => x.textContent)), [['BNP', '62,1'], ['Kering', '310']]);
  const code = b.children[3];
  assert.equal(code.par('code')[0].textContent, 'const a = 1 < 2;');
  assert.equal(code.par('span')[0].textContent, 'js');
  const copier = code.par('button')[0];
  assert.equal(copier.textContent, 'Copier');
  await copier.onclick();
  assert.equal(R.copie, 'const a = 1 < 2;');
  assert.equal(copier.textContent, 'Copié ✓');
});

test('markdown : liens http(s) seulement, javascript:/data: refusés, HTML affiché en texte', () => {
  const b = md('Un [bon lien](https://exemple.org/a_(b)), un [piège](javascript:alert(1)), un [autre](data:text/html,x), une adresse https://lefigaro.fr/bourse. Et <script>alert(1)</script> <img src=x onerror=alert(1)> [vide](JavaScript:x)');
  const liens = b.par('a');
  assert.deepEqual(liens.map(a => a.getAttribute('href')), ['https://exemple.org/a_(b)', 'https://lefigaro.fr/bourse']);
  for (const a of liens) { assert.equal(a.getAttribute('target'), '_blank'); assert.equal(a.getAttribute('rel'), 'noopener noreferrer'); }
  assert.equal(liens[1].textContent, 'https://lefigaro.fr/bourse', 'le point final reste hors du lien');
  assert.ok(b.textContent.includes('piège') && b.textContent.includes('autre'), 'le texte d’un lien refusé reste lisible');
  assert.ok(!b.textContent.includes('javascript:') && !b.textContent.includes('data:text'), 'l’adresse douteuse disparaît');
  assert.ok(b.textContent.includes('<script>alert(1)</script>') && b.textContent.includes('<img src=x onerror=alert(1)>'), 'affichés tels quels, en texte');
  assert.equal(b.tous().filter(n => ['script', 'img', 'iframe'].includes(n.tag)).length, 0, 'aucun élément créé à partir du texte');
  assert.ok(b.tous().every(n => !Object.keys(n.attrs).some(k => /^on/i.test(k))), 'aucun attribut on…');
});

test('markdown : renvois [1] repérés, puis reliés aux sources (http seulement)', () => {
  const b = md('AllianzGI aime la Chine [1]. Le PEA [2] et [3].');
  const r = b.parClasse('renvoi');
  assert.deepEqual(r.map(x => [x.tag, x.dataset.n, x.textContent]), [['span', '1', '[1]'], ['span', '2', '[2]'], ['span', '3', '[3]']]);
  R.relierRenvoisMd(b, new Map([['1', { n: 1, url: 'https://bourse.lefigaro.fr/x', titre: 'AllianzGI' }], ['2', { n: 2, url: 'javascript:alert(1)', titre: 'piège' }]]));
  const apres = b.parClasse('renvoi');
  assert.equal(apres[0].tag, 'a');
  assert.equal(apres[0].getAttribute('href'), 'https://bourse.lefigaro.fr/x');
  assert.equal(apres[0].getAttribute('rel'), 'noopener noreferrer');
  assert.equal(apres[1].tag, 'span', 'source douteuse : le renvoi reste du texte');
  assert.equal(apres[2].tag, 'span', 'source inconnue : texte');
});

test('markdown : texte piégé de 120 000 caractères analysé en moins d’une seconde (pas de retour arrière catastrophique)', () => {
  // Avant : « *a » répété 40 000 fois prenait 4,5 s (chaque « * » sans fermeture relisait tout le reste) ; maintenant ~40 ms.
  // Marge large (×25) pour qu'une machine de CI chargée ne fasse pas échouer le test, tout en attrapant un retour du défaut.
  const pieges = [' *a', ' _a', '__a ', '**a ', '~~a ', '`a', '``a`', '[a](', '[a](b', 'https://a.b/ ', '*a**b~~c`d_e', '\\*a'];
  for (const p of pieges) {
    const t = p.repeat(Math.ceil(120000 / p.length)).slice(0, 120000);
    const d = performance.now();
    md(t);
    const ms = performance.now() - d;
    assert.ok(ms < 1000, `« ${p} » × ${t.length} : ${ms.toFixed(0)} ms`);
  }
});

test('markdown : cas limites du lecteur en ligne (mêmes résultats qu’avant)', () => {
  const p = t => md(t).children[0];
  assert.equal(p('a__b__').par('em')[0].textContent, 'b', '« __ » collé à un mot : pas de gras, puis _b_ en italique (comme avant)');
  assert.equal(p('x ``a` y').par('code')[0].textContent, 'a', 'suite de ` coupée : le code prend la bonne longueur');
  assert.equal(p('``un ` dedans``').par('code')[0].textContent, 'un ` dedans');
  assert.equal(p('***a***').par('strong')[0].textContent, '*a');
  assert.equal(p('*pas fermé').textContent, '*pas fermé');
  assert.equal(p('\\*pas italique*').par('em').length, 0, 'étoile échappée');
  assert.equal(p('a * b * c').par('em').length, 0, 'étoiles entourées d’espaces : du texte');
});

test('markdown en direct : le texte qui grossit garde les blocs déjà finis (pas de clignotement)', () => {
  const b = new Noeud('div');
  R.rendreMarkdown('# Titre\n\nPremier paragraphe.\n\nDeu', b, { enDirect: true });
  const [titre, p1] = b.children;
  R.rendreMarkdown('# Titre\n\nPremier paragraphe.\n\nDeuxième **gras**', b, { enDirect: true });
  assert.equal(b.children[0], titre, 'même nœud pour le titre');
  assert.equal(b.children[1], p1, 'même nœud pour le paragraphe fini');
  assert.equal(b.children[2].par('strong')[0].textContent, 'gras');
  R.rendreMarkdown('# Titre', b);
  assert.equal(b.children.length, 1, 'les blocs en trop partent');
  // Bloc de code pas encore fermé : affiché quand même, puis complété.
  const c = new Noeud('div');
  R.rendreMarkdown('```py\nprint(1)', c, { enDirect: true });
  assert.equal(c.par('code')[0].textContent, 'print(1)');
  R.rendreMarkdown('```py\nprint(1)\nprint(2)\n```', c);
  assert.equal(c.par('code')[0].textContent, 'print(1)\nprint(2)');
});

test('rendreEnDirect : un seul dessin par image, terminer() pose le texte final', async () => {
  const b = new Noeud('div');
  let peint = 0;
  const d = R.rendreEnDirect(b, () => peint++);
  d.ajouter('Bonjour '); d.ajouter('**li'); d.ajouter('on**');
  assert.equal(b.childNodes.length, 0, 'rien avant la prochaine image');
  await new Promise(r => setTimeout(r, 30));
  assert.equal(peint, 1, 'trois morceaux, un seul dessin');
  assert.equal(b.par('strong')[0].textContent, 'lion');
  d.terminer('Texte officiel.');
  assert.equal(b.textContent, 'Texte officiel.');
});

test('rendreEnDirect : vider() (événement « efface ») repart d’une bulle vide', async () => {
  const b = new Noeud('div');
  const d = R.rendreEnDirect(b, () => {});
  d.ajouter('Premier essai du cerveau.');
  await new Promise(r => setTimeout(r, 30));
  d.vider(); d.ajouter('Deuxième essai.');
  await new Promise(r => setTimeout(r, 30));
  assert.equal(d.texte, 'Deuxième essai.');
  assert.equal(b.textContent, 'Deuxième essai.');
});

// Gardé sur le texte du code : vérifier que le serveur sert /rendu.js demanderait de le démarrer, et src/ appartient
// à une autre tâche. Note : HEAD /rendu.js répond 404 (dépend du serveur, pas de cette page).
test('serveur : /rendu.js est bien servi', () => {
  assert.match(lire('src/serveur.mjs'), /'\/rendu\.js': 'text\/javascript; charset=utf-8'/);
});

// ---------- Graphiques ----------
test('graphique : JSON valide → SVG accessible (role img, aria-label avec les chiffres)', () => {
  for (const type of ['barres', 'courbe', 'anneau']) {
    const b = md('```graphique\n' + JSON.stringify({ type, titre: 'PEA ouverts', unite: 'M', valeurs: [{ nom: '2023', valeur: 5.2 }, { nom: '2024', valeur: 6 }, { nom: '2025', valeur: 7.1 }] }) + '\n```');
    const svg = b.par('svg')[0];
    assert.ok(svg, `svg pour ${type}`);
    assert.equal(svg.ns, 'http://www.w3.org/2000/svg');
    assert.equal(svg.getAttribute('role'), 'img');
    const label = svg.getAttribute('aria-label');
    assert.ok(label.startsWith('PEA ouverts — ') && /2023 5,2 M, 2024 6 M, 2025 7,1 M$/.test(label), label);
    assert.equal(b.par('figcaption')[0].textContent, 'PEA ouverts');
    assert.ok(b.par('title').length >= 3, 'chaque valeur a son infobulle');
  }
  const barres = md('```graphique\n{"type":"barres","valeurs":[{"nom":"A","valeur":3},{"nom":"B","valeur":-1}]}\n```');
  assert.equal(barres.par('rect').length, 2);
  assert.ok(barres.par('rect')[1].className.includes('negatif'));
});

test('graphique : JSON invalide ou pas que des nombres → le bloc reste affiché tel quel', () => {
  const cas = ['{"type":"barres","valeurs":[{"nom":"A","valeur":3}', '{"type":"camembert","valeurs":[{"nom":"A","valeur":3}]}',
    '{"type":"barres","valeurs":[{"nom":"A","valeur":"3"}]}', '{"type":"anneau","valeurs":[{"nom":"A","valeur":-3}]}',
    '{"type":"barres","valeurs":[]}', '{"type":"courbe","valeurs":[{"nom":"<script>","valeur":1e999}]}'];
  for (const c of cas) {
    const b = md('```graphique\n' + c + '\n```');
    assert.equal(b.par('svg').length, 0, c);
    assert.equal(b.par('code')[0].textContent, c, 'affiché en texte');
  }
  const attente = new Noeud('div');
  R.rendreMarkdown('```graphique\n{"type":"barres","val', attente, { enDirect: true });
  assert.equal(attente.textContent, 'Je dessine le graphique…', 'pendant le flux, pas de JSON à moitié écrit');
  const nom = md('```graphique\n{"type":"barres","valeurs":[{"nom":"<img src=x onerror=alert(1)>","valeur":2}]}\n```');
  assert.ok(nom.par('svg')[0] && nom.tous().every(n => n.tag !== 'img'), 'un nom piégé reste du texte dans le SVG');
});

// ---------- Étapes, pastilles, actions ----------
test('étapes : en direct, « fait » coche l’étape, se replie (« 3 étapes ») et se rouvre d’un clic', () => {
  const e = R.blocEtapes();
  assert.ok(e.noeud.hidden, 'caché tant qu’il n’y a rien');
  e.ajouter({ texte: 'Je cherche sur le web…', etat: 'en-cours' });
  const tete = e.noeud.par('button')[0], liste = e.noeud.par('ol')[0];
  assert.ok(!e.noeud.hidden && e.noeud.classList.contains('actif'));
  assert.equal(tete.getAttribute('aria-controls'), liste.id);
  assert.equal(e.noeud.parClasse('etapes-resume')[0].textContent, 'Je cherche sur le web…');
  e.ajouter({ texte: 'J’ai trouvé 5 pages', etat: 'fait' });
  e.ajouter({ texte: 'Je lis 5 pages…', etat: 'en-cours' });
  e.ajouter({ texte: 'Je rédige', etat: 'en-cours' });
  assert.deepEqual(liste.children.map(li => [li.className, li.parClasse('etape-texte')[0].textContent]), [['etape fait', 'J’ai trouvé 5 pages'], ['etape fait', 'Je lis 5 pages…'], ['etape en-cours', 'Je rédige']]);
  e.replier();
  assert.equal(tete.getAttribute('aria-expanded'), 'false');
  assert.ok(liste.hidden);
  assert.equal(e.noeud.parClasse('etapes-resume')[0].textContent, '3 étapes · Je rédige');
  e.terminer();
  assert.equal(e.noeud.parClasse('etapes-resume')[0].textContent, '3 étapes ✓');
  assert.ok(!e.noeud.classList.contains('actif'));
  tete.onclick();
  assert.equal(tete.getAttribute('aria-expanded'), 'true');
  assert.ok(!liste.hidden, 'rouvert');
  e.ajouter({ texte: '', etat: 'fait' });
  assert.equal(e.nombre, 3, 'étape vide ignorée');
});

test('pastilles : numéro, site, titre ; survol/focus = titre complet ; adresses douteuses ignorées ; image via /api/apercu', () => {
  const P = charger({ JETON: 'j<t' });
  vm.runInContext("var JETON='j<t'", P);
  const z = P.pastillesSources([
    { n: 1, titre: 'Pourquoi les actions chinoises font partie des convictions d’AllianzGI pour 2027', url: 'https://bourse.lefigaro.fr/a', site: 'bourse.lefigaro.fr', image: 'https://img.lefigaro.fr/i.jpg' },
    { n: 2, titre: 'piège', url: 'javascript:alert(1)', site: 'x' },
    { n: 3, titre: 'Boeing', url: 'http://msn.com/b', site: 'msn.com', image: 'http://msn.com/i.jpg' },
  ]);
  assert.equal(z.getAttribute('role'), 'note');
  const a = z.par('a');
  assert.equal(a.length, 2);
  assert.deepEqual(a.map(x => x.parClasse('p-num')[0].textContent), ['1', '3']);
  assert.equal(a[0].parClasse('p-site')[0].textContent, 'bourse.lefigaro.fr');
  assert.ok(a[0].parClasse('p-bulle')[0].textContent.startsWith('Pourquoi les actions chinoises'), 'titre complet dans l’infobulle');
  assert.ok(a[0].getAttribute('aria-label').startsWith('Source 1 : Pourquoi'));
  for (const x of a) { assert.equal(x.getAttribute('target'), '_blank'); assert.equal(x.getAttribute('rel'), 'noopener noreferrer'); }
  const img = a[0].par('img')[0];
  assert.equal(img.getAttribute('src'), '/api/apercu?j=j%3Ct&u=' + encodeURIComponent('https://img.lefigaro.fr/i.jpg'));
  assert.equal(img.getAttribute('referrerpolicy'), 'no-referrer');
  assert.equal(a[1].par('img').length, 0, 'image en http ignorée');
});

test('barre d’actions : Copier pour une vraie réponse, rien pour un mot', async () => {
  const z = R.barreActions('Voici le résumé de la bourse cette semaine, avec trois points.');
  const b = z.par('button')[0];
  assert.equal(b.textContent, 'Copier');
  assert.equal(b.getAttribute('aria-label'), 'Copier la réponse');
  await b.onclick();
  assert.equal(R.copie, 'Voici le résumé de la bourse cette semaine, avec trois points.');
  assert.equal(R.barreActions('Coucou !').childElementCount, 0);
});

// ---------- Lecture du flux ----------
const enc = new TextEncoder();
function lecteur(paquets, { surAnnule } = {}) {
  const l = paquets.map(p => (typeof p === 'string' ? enc.encode(p) : p));
  return { annule: false, async read() { return l.length ? { done: false, value: l.shift() } : { done: true }; }, async cancel() { this.annule = true; surAnnule?.(); } };
}
test('flux : paquets coupés n’importe où, accents coupés, \\r\\n, pings ignorés', async () => {
  const tout = enc.encode(': ping\n\nevent: etape\ndata: {"texte":"Je lis 5 pages…","etat":"en-cours"}\r\n\r\nevent: morceau\ndata: {"texte":"Él"}\n\n: ping\n\nevent: morceau\ndata: {"texte":"an"}\n\nevent: fin\ndata: {"texte":"Élan",\ndata: "humeur":"joie"}\n\n');
  for (const taille of [1, 2, 3, 7, 1000]) {
    const paquets = [];
    for (let i = 0; i < tout.length; i += taille) paquets.push(tout.slice(i, i + taille));
    const vus = [];
    const n = await R.lireFluxSSE(lecteur(paquets), (ev, data) => { vus.push([ev, data]); });
    assert.equal(n, 4, `taille ${taille}`);
    assert.deepEqual(vus.map(v => v[0]), ['etape', 'morceau', 'morceau', 'fin']);
    assert.equal(JSON.parse(vus[0][1]).texte, 'Je lis 5 pages…');
    assert.equal(vus.slice(1, 3).map(v => JSON.parse(v[1]).texte).join(''), 'Élan');
    assert.deepEqual(JSON.parse(vus[3][1]), { texte: 'Élan', humeur: 'joie' }, 'data sur deux lignes recollée');
  }
});
test('flux : rendre false arrête la lecture et ferme le lecteur', async () => {
  const l = lecteur(['event: fin\ndata: {}\n\nevent: morceau\ndata: {"texte":"trop tard"}\n\n']);
  const vus = [];
  await R.lireFluxSSE(l, ev => { vus.push(ev); return ev === 'fin' ? false : undefined; });
  assert.deepEqual(vus, ['fin']);
  assert.ok(l.annule);
});

// ---------- tableau.html : envoyer() lit le vrai flux, ou repart par l'ancien chemin ----------
// Le vrai code de la page (el, bulle, parler, dire si demandé, le bloc du flux, envoyer) est exécuté dans node:vm.
function pageEnvoi({ fetch, api = async () => ({ texte: 'Ancien chemin.', humeur: 'content' }), vraiDire = false }) {
  const journal = { api: [], dire: [], fetch: [], humeurs: [], modes: [], voix: [] };
  const fil = new Noeud('div');
  Object.assign(fil, { scrollTop: 0, scrollHeight: 100, clientHeight: 100 });
  const champ = { value: '', textContent: '' };
  const lion = new Noeud('div'), bouche = new Noeud('path');
  const ctx = vm.createContext({
    document, URL, TextDecoder, AbortController, setTimeout, clearTimeout, setInterval, clearInterval, Promise, JSON, Object, Array, String, Math, console,
    navigator: { clipboard: { writeText: async () => {} } },
    fil, lion, bouche, reduit: true, JETON: 'jeton-test', BOUCHES: ['a', 'b', 'c', 'd', 'e'], VOY: /a/, VOY2: /e/, VOY3: /o/,
    enAttenteJointes: () => [], joints: [], bullePieces() {}, masquer: t => t, $: () => champ, viderJointes() {},
    humeur: h => journal.humeurs.push(h), travailEnCours: () => () => { journal.fini = (journal.fini || 0) + 1; }, SESSION: null, garder() {}, rafraichir: async () => {},
    afficherFichiers() {}, afficherSessionsTrouvees() {}, carteArtefact() {}, ouvrirArtefact() {}, mode() {}, illus: () => null, formulaire() {}, chantier() {},
    reglerMode: m => journal.modes.push(m), figerCartesBulle() {},
    parlerLeo: t => journal.voix.push(t), poserSources() {}, poserCarteBulle: () => null, pucesRestantes: c => c, puceVoirCarte: () => true, montrer() {},
    api: async (c, corps) => { journal.api.push([c, corps]); return api(c, corps); },
    fetch: async (url, o) => { journal.fetch.push([url, o]); return fetch(url, o); },
  });
  vm.runInContext(RENDU, ctx);
  vm.runInContext([ligne('function el('), entre('function parler(el,texte){', '\n// La météo de Léo'), entre('function bulle(qui,texte', '\nasync function dire('),
    vraiDire ? entre('async function dire(', '\nasync function envoyer(') : '',
    entre('/* ---- Léo collègue étape 2 : réponses vivantes ---- */', '/* ---- fin Léo collègue étape 2 ---- */'),
    entre('async function envoyer(', '/* ================= SESSIONS DE DISCUSSION'), 'globalThis.envoyer=envoyer;globalThis.bulle=bulle;'].join('\n'), ctx);
  if (vraiDire) vm.runInContext('globalThis.vraiDire=dire;', ctx);
  ctx.dire = async (...a) => { journal.dire.push(a); if (vraiDire) return ctx.vraiDire(...a); };
  return Object.assign(ctx, { journal, champ });
}
const enTete = { get: k => (k.toLowerCase() === 'content-type' ? 'text/event-stream; charset=utf-8' : null) };
const reponseFlux = (paquets, opts = {}) => async (url, o) => ({ ok: true, status: 200, headers: enTete, body: { getReader: () => (opts.lecteur ? opts.lecteur(o) : lecteur(paquets)) } });
const ev = (nom, d) => `event: ${nom}\ndata: ${JSON.stringify(d)}\n\n`;
const bulleLion = P => P.fil.children.find(n => n.classList.contains('lion'));
// Lecteur qui donne ses paquets puis attend : on le libère à la main (fin, coupure) ou avec le bouton Arrêter.
function lecteurEnAttente(paquets) {
  const l = paquets.map(p => enc.encode(p));
  let lacher, attente;
  const pret = new Promise(r => { attente = r; });
  return {
    pret, // résolu quand tous les paquets sont lus
    lecteur: o => ({
      async read() {
        if (l.length) return { done: false, value: l.shift() };
        attente();
        return new Promise((oui, non) => {
          lacher = x => (x instanceof Error ? non(x) : oui(x ? { done: false, value: enc.encode(x) } : { done: true }));
          o.signal.addEventListener('abort', () => non(Object.assign(new Error('arrêté'), { name: 'AbortError' })));
        });
      },
      async cancel() {},
    }),
    lacher: x => lacher(x),
  };
}

test('envoyer() : étape → morceaux → fin ; le texte officiel de « fin » remplace le texte en flux, dans la même bulle', async () => {
  const fin = { texte: 'Voici **le vrai** texte [1].', humeur: 'joie', mode: 'rechercher', sources: [{ n: 1, url: 'https://a.org', titre: 'A' }], choix: ['Explique plus simplement'] };
  const P = pageEnvoi({ fetch: reponseFlux([': ping\n\n', ev('etape', { texte: 'Je cherche sur le web…', etat: 'en-cours' }), ev('etape', { texte: 'J’ai lu 5 pages', etat: 'fait' }), ev('morceau', { texte: 'Voici ' }), ev('morceau', { texte: 'le brouillon' }), ev('fin', fin)]) });
  assert.equal(await P.envoyer('Quoi de neuf en bourse ?'), true);
  assert.equal(P.journal.api.length, 0, 'pas d’ancien chemin quand le flux marche');
  const [url, o] = P.journal.fetch[0];
  assert.equal(url, '/api/discuter/flux');
  assert.equal(o.method, 'POST');
  assert.equal(o.headers['x-mandat'], 'jeton-test', 'même jeton que api()');
  assert.equal(JSON.parse(o.body).message, 'Quoi de neuf en bourse ?');
  assert.ok(o.signal, 'coupable par le bouton Arrêter');
  const b = bulleLion(P);
  assert.deepEqual(P.journal.dire[0].slice(0, 7), [fin.texte, 'joie', undefined, fin.choix, undefined, fin.sources, undefined], 'dire() reçoit le JSON de « fin »');
  assert.equal(P.journal.dire[0][7], b, 'la bulle du flux est passée à dire() (pas de variable globale)');
  assert.deepEqual(P.journal.modes, ['rechercher'], 'le mode vient du moteur');
  const etapes = P.fil.parClasse('etapes-leo')[0];
  assert.ok(etapes.classList.contains('replie'), 'les étapes se sont repliées');
  assert.equal(etapes.parClasse('etapes-resume')[0].textContent, '1 étape ✓');
  assert.equal(P.fil.children.find(n => n.classList.contains('moi')).textContent, 'Quoi de neuf en bourse ?', 'ta bulle d’abord');
  assert.equal(b.textContent, 'Voici le brouillon', 'le flux a rempli la bulle');
  assert.equal(b.dataset.flux, 'fini');
  assert.notEqual(P.bulle('lion'), b, 'bulle() ne rend plus jamais la bulle d’un autre');
  assert.equal(P.bulle.attente, undefined, 'plus de bulle.attente');
  assert.equal(P.fil.parClasse('flux-stop').length, 0, 'le bouton Arrêter disparaît à la fin');
  assert.ok(P.journal.fini >= 1, '« Léo réfléchit… » enlevé');
});

test('envoyer() : avec le vrai dire(), le texte officiel s’écrit dans la bulle du flux (markdown), sans seconde bulle', async () => {
  const P = pageEnvoi({ vraiDire: true, fetch: reponseFlux([ev('morceau', { texte: 'brouillon' }), ev('fin', { texte: 'Le **vrai** texte, assez long pour avoir Copier.', choix: ['Encore'] })]) });
  await P.envoyer('Salut');
  const lions = P.fil.parClasse('lion');
  assert.equal(lions.length, 1, 'une seule bulle de Léo');
  assert.equal(lions[0].par('strong')[0].textContent, 'vrai');
  assert.equal(lions[0].dataset.flux, undefined, 'parler() a repris la bulle tout de suite');
  assert.ok(!lions[0].classList.contains('en-flux'));
  const ba = P.fil.parClasse('actions-leo')[0] || P.fil.children.find(n => n.par('button').some(x => x.textContent === 'Copier'));
  assert.ok(ba, 'barre Copier posée');
  assert.ok(ba.par('button').some(x => x.textContent === 'Encore'), 'les puces vont dans la barre, après Copier');
});

test('envoyer() : le flux n’a pas démarré (404, 429, réseau, pas text/event-stream) → ancien chemin api(\'discuter\')', async () => {
  for (const fetch of [async () => ({ ok: false, status: 404, headers: { get: () => 'application/json' } }), async () => ({ ok: false, status: 429, headers: { get: () => 'application/json' } }),
    async () => { throw new TypeError('réseau'); }, async () => ({ ok: true, status: 200, headers: { get: () => 'application/json' }, body: {} })]) {
    const P = pageEnvoi({ fetch });
    assert.equal(await P.envoyer('Bonjour'), true);
    assert.equal(P.journal.api.length, 1);
    assert.equal(P.journal.api[0][0], 'discuter');
    assert.equal(P.journal.dire[0][0], 'Ancien chemin.');
    assert.equal(P.journal.dire[0][7], undefined, 'pas de bulle de flux');
    assert.equal(P.fil.parClasse('lion').length, 0, 'aucune bulle de flux laissée');
  }
  const Q = pageEnvoi({ fetch: async () => ({ ok: false, status: 404, headers: { get: () => '' } }), api: async () => { throw new Error('moteur éteint'); } });
  assert.equal(await Q.envoyer('Bonjour'), false, 'les deux chemins en panne : rien n’est parti');
});

test('envoyer() : flux ouvert (200 text/event-stream) puis coupé sans « fin » → JAMAIS de second envoi', async () => {
  // Rien reçu (seulement un ping), ou un début de réponse : la question est déjà chez le serveur.
  for (const paquets of [[': ping\n\n'], [], [ev('etape', { texte: 'Je cherche', etat: 'en-cours' }), ev('morceau', { texte: 'Texte piégé venu d’une page web' })]]) {
    const P = pageEnvoi({ fetch: reponseFlux(paquets) });
    assert.equal(await P.envoyer('Bonjour'), true, 'le message est parti (le serveur l’a reçu)');
    assert.equal(P.journal.api.length, 0, 'pas de double envoi');
    assert.equal(P.journal.fetch.length, 1);
    assert.equal(P.journal.dire[0][0], 'La connexion s’est coupée. Regarde l’historique avant de redemander.');
    assert.equal(P.journal.dire[0][1], 'desole');
    assert.deepEqual(P.journal.modes, [], 'réponse fabriquée par la page : la pastille de mode ne bouge pas');
    const b = bulleLion(P);
    if (b) { assert.equal(b.textContent, '', 'le texte non vérifié est retiré de la bulle'); assert.equal(P.journal.dire[0][7], b); }
    else assert.equal(P.journal.dire[0][7], undefined, 'rien d’affiché : dire() fera sa bulle');
  }
});

test('envoyer() : événement « erreur » → seulement le message d’erreur (texte reçu retiré), rien n’est parti', async () => {
  const P = pageEnvoi({ fetch: reponseFlux([ev('etape', { texte: 'Je réfléchis', etat: 'en-cours' }), ev('morceau', { texte: 'Début pas vérifié' }), ev('erreur', { erreur: 'Le cerveau ne répond pas.' })]) });
  assert.equal(await P.envoyer('Salut'), false);
  assert.equal(P.journal.api.length, 0, 'pas de double envoi après un début de flux');
  assert.equal(P.journal.dire[0][0], 'Le cerveau ne répond pas.');
  assert.equal(P.journal.dire[0][1], 'desole');
  assert.equal(bulleLion(P).textContent, '', 'le début non vérifié a disparu');
  assert.deepEqual(P.journal.modes, []);
});

test('envoyer() : Arrêter coupe le flux, retire le texte non vérifié, « D’accord, j’arrête. », mode inchangé', async () => {
  const L = lecteurEnAttente([ev('morceau', { texte: 'Début de réponse (action annulée)' })]);
  const P = pageEnvoi({ fetch: reponseFlux(null, { lecteur: L.lecteur }) });
  const envoi = P.envoyer('Raconte');
  await L.pret;
  const stop = P.fil.parClasse('flux-stop')[0];
  assert.equal(stop.textContent, 'Arrêter');
  stop.onclick();
  assert.equal(await envoi, true);
  assert.equal(P.journal.api.length, 0);
  assert.equal(P.journal.dire[0][0], 'D’accord, j’arrête.');
  assert.equal(bulleLion(P).textContent, '');
  assert.equal(P.journal.dire[0][7], bulleLion(P));
  assert.deepEqual(P.journal.modes, [], 'pas de reglerMode : la pastille ne repasse pas à « normal »');
  assert.equal(P.fil.parClasse('flux-stop').length, 0);
});

test('envoyer() : « efface » vide la bulle, le texte repart de zéro', async () => {
  const L = lecteurEnAttente([ev('morceau', { texte: 'Premier essai' }), ev('efface', {}), ev('morceau', { texte: 'Second essai' })]);
  const P = pageEnvoi({ fetch: reponseFlux(null, { lecteur: L.lecteur }) });
  const envoi = P.envoyer('Salut');
  await L.pret;
  await new Promise(r => setTimeout(r, 30)); // une image : la bulle se dessine
  assert.equal(bulleLion(P).textContent, 'Second essai');
  L.lacher(ev('fin', { texte: 'Second essai.' }));
  await envoi;
  assert.equal(P.journal.dire[0][0], 'Second essai.');
});

test('envoyer() : pendant un flux, un 2e message attend dans la saisie ; une routine ne prend pas la bulle', async () => {
  const L = lecteurEnAttente([ev('morceau', { texte: 'Je rédige' })]);
  const P = pageEnvoi({ vraiDire: true, fetch: reponseFlux(null, { lecteur: L.lecteur }) });
  const envoi = P.envoyer('Premier');
  await L.pret;
  const b = bulleLion(P);
  P.champ.value = 'Deuxième question';
  assert.equal(await P.envoyer('Deuxième question'), false, 'le 2e message ne part pas pendant le direct');
  assert.equal(P.champ.value, 'Deuxième question', 'il reste dans la saisie');
  assert.equal(P.journal.fetch.length, 1, 'aucune 2e requête');
  assert.equal(P.fil.parClasse('moi').length, 1, 'pas de 2e bulle « moi »');
  assert.ok(P.fil.parClasse('flux-stop')[0].classList.contains('flux-attends'), 'le bouton Arrêter se signale');
  // Notification de routine pendant le direct : dire() sans bulle de flux → sa propre bulle.
  await P.dire('Léo a fait ta routine.', 'joie');
  const routine = P.fil.parClasse('lion').find(n => n !== b);
  assert.ok(routine, 'la routine a sa bulle');
  assert.equal(routine.textContent, 'Léo a fait ta routine.');
  L.lacher(ev('fin', { texte: 'Réponse au premier.' }));
  assert.equal(await envoi, true);
  assert.equal(b.textContent, 'Réponse au premier.', 'le texte officiel va dans SA bulle');
  assert.equal(routine.textContent, 'Léo a fait ta routine.', 'la bulle de la routine est intacte');
  // Le direct est fini : on peut renvoyer.
  P.fetch = reponseFlux([ev('fin', { texte: 'Réponse au deuxième.' })]);
  assert.equal(await P.envoyer('Deuxième question'), true);
});

// ---------- parler() : l'ancien chemin (routines, relance, réponse sans flux) ----------
function pageParler({ md = true, reduit = false } = {}) {
  const minuteries = [], dessins = [];
  const fil = new Noeud('div');
  const ctx = vm.createContext({
    document, fil, lion: new Noeud('div'), bouche: new Noeud('path'), reduit, BOUCHES: ['a', 'b', 'c', 'd', 'e'], VOY: /a/, VOY2: /e/, VOY3: /o/, humeur() {}, Promise, Math,
    setInterval: f => { minuteries.push(f); return minuteries.length; }, clearInterval: id => { minuteries[id - 1] = null; },
  });
  if (md) ctx.rendreMarkdown = (t, el, o) => { dessins.push([t, !!o?.enDirect]); R.rendreMarkdown(t, el, o); };
  vm.runInContext(entre('function parler(el,texte){', '\n// La météo de Léo') + '\nglobalThis.parler=parler;', ctx);
  const tourner = () => { let n = 0; while (minuteries.some(Boolean) && n < 100000) { minuteries.forEach(f => f && f()); n++; } return n; };
  return { ctx, dessins, tourner };
}

test('parler() : le markdown se redessine au plus tous les 6 tics, à chaque fin de ligne, et à la fin', async () => {
  const P = pageParler();
  const texte = 'a'.repeat(120);
  const b = new Noeud('div');
  const fini = P.ctx.parler(b, texte);
  const tics = P.tourner();
  await fini;
  assert.equal(tics, 60);
  assert.equal(P.dessins.length, 10, '60 tics → 10 dessins (pas 60)');
  assert.deepEqual(P.dessins.at(-1), [texte, false], 'le dernier dessin a tout le texte');
  const Q = pageParler();
  const lignes = 'ab\ncd\nef\n**fin**';
  const c = new Noeud('div');
  const f2 = Q.ctx.parler(c, lignes);
  Q.tourner();
  await f2;
  // 2 caractères par tic : dessin quand un tic passe un retour à la ligne (tics 2, 3, 5), au 6e tic, puis à la fin.
  assert.deepEqual(Q.dessins.map(d => d[0]), ['ab\nc', 'ab\ncd\n', 'ab\ncd\nef\n*', 'ab\ncd\nef\n**f', lignes], 'à chaque fin de ligne, au 6e tic, puis la fin');
  assert.equal(c.par('strong')[0].textContent, 'fin');
});

test('parler() : bulle venue du flux → texte officiel tout de suite ; sans rendu.js → texte brut', async () => {
  const P = pageParler();
  const b = new Noeud('div');
  b.dataset.flux = 'fini'; b.classList.add('en-flux');
  await P.ctx.parler(b, 'Le **vrai** texte');
  assert.equal(P.tourner(), 0, 'pas de faux streaming');
  assert.equal(b.par('strong')[0].textContent, 'vrai');
  assert.equal(b.dataset.flux, undefined);
  assert.ok(!b.classList.contains('en-flux'));
  const Q = pageParler({ md: false, reduit: true });
  const c = new Noeud('div');
  const f = Q.ctx.parler(c, 'Du **texte**');
  Q.tourner();
  await f;
  assert.equal(c.textContent, 'Du **texte**', 'texte brut, jamais du HTML');
});

test('afficherMessage() et relierRenvois() : l’historique passe par le markdown sûr et les renvois de rendu.js', () => {
  const fil = new Noeud('div');
  const vus = [];
  const ctx = vm.createContext({ document, fil, masquer: t => t, bullePieces() {}, carteBulleFigee() {}, afficherFichiers() {}, carteArtefact() {}, Map, String,
    poserSources: (b, s) => vus.push(['sources', b, s]) });
  vm.runInContext(RENDU, ctx);
  ctx.relierRenvoisMd = (b, par) => vus.push(['md', b, [...par.keys()]]); // espion posé après rendu.js
  vm.runInContext([ligne('function el('), entre('function bulle(qui,texte', '\nasync function dire('), entre('function afficherMessage(', 'async function ouvrirSession('),
    entre('function relierRenvois(', '\n// Le temps'), 'globalThis.afficherMessage=afficherMessage;globalThis.relierRenvois=relierRenvois;'].join('\n'), ctx);
  ctx.afficherMessage({ qui: 'lion', texte: 'Un **mot** [1] et assez de texte pour Copier.', sources: [{ n: 1 }] });
  const b = fil.children[0];
  assert.equal(b.par('strong')[0].textContent, 'mot');
  assert.equal(vus[0][0], 'sources');
  assert.ok(fil.children[1].par('button').some(x => x.textContent === 'Copier'), 'barre Copier dans l’historique');
  ctx.relierRenvois(b, [{ n: 1, url: 'https://a.org' }]);
  assert.deepEqual(vus[1].slice(0, 1).concat([vus[1][2]]), ['md', ['1']], 'bulle markdown : renvois reliés par rendu.js');
});

test('voix : les blocs de code (dont ```graphique) ne sont pas lus à voix haute', () => {
  const texteAVoix = new Function(entre('function texteAVoix(t){', '\nfunction arreterMaVoix(') + '\nreturn texteAVoix;')();
  const t = 'Voici le graphique :\n```graphique\n{"type":"barres","valeurs":[{"nom":"A","valeur":3}]}\n```\nEt du code :\n```js\nconst a = 1;\n```\nFin.';
  assert.equal(texteAVoix(t), 'Voici le graphique : Et du code : Fin.');
  assert.equal(texteAVoix('Un `petit` mot'), 'Un petit mot', 'le code en ligne reste lu');
  const dits = [];
  class SpeechSynthesisUtterance { constructor(x) { dits.push(x); } }
  const ctx = vm.createContext({ voixLeo: true, String, window: { speechSynthesis: {} }, speechSynthesis: { cancel() {}, getVoices: () => [], speak() {} }, SpeechSynthesisUtterance });
  vm.runInContext(ligne('function lireAVoixHaute(t){') + '\n' + ligne("  const u=new SpeechSynthesisUtterance(x)") + '\nglobalThis.lire=lireAVoixHaute;', ctx);
  ctx.lire(t);
  assert.equal(dits[0].replace(/\s+/g, ' '), 'Voici le graphique : Et du code : Fin.');
  ctx.lire('```graphique\n{"a":1}\n```');
  assert.equal(dits.length, 1, 'rien à lire : rien n’est dit');
});

// Vérifications sur le texte du fichier : seulement ce qu'un test de comportement ne peut pas voir sans navigateur.
test('tableau.html : aucun HTML brut dans le bloc du flux (sûreté, vérifiée sur le texte du code)', () => {
  const bloc = entre('/* ---- Léo collègue étape 2 : réponses vivantes ---- */', '/* ---- fin Léo collègue étape 2 ---- */');
  assert.ok(!/innerHTML|insertAdjacentHTML|outerHTML|document\.write/.test(bloc.split('\n').filter(l => !l.trim().startsWith('//')).join('\n')));
  assert.ok(!/bulle\.attente/.test(html), 'plus de variable globale pour la bulle du flux');
});

// Le CSS ne se teste pas sans navigateur : on vérifie le texte de la feuille de style.
test('style : vert / gris seulement, mouvement réduit respecté, mobile prévu', () => {
  const css = entre('/* Léo collègue étape 2 : réponses vivantes (markdown', '/* fin Léo collègue étape 2 */');
  assert.ok(!/violet|purple|magenta|fuchsia|yellow|jaune|gold/i.test(css));
  assert.ok(!/#[0-9a-f]{3,8}\b|rgb\(|hsl\(/i.test(css), 'uniquement les variables du thème (clair et sombre)');
  assert.ok(css.includes('@media (prefers-reduced-motion:reduce)') && css.includes('@media (max-width:560px)'));
  assert.ok(css.includes('.msg.md{white-space:normal}'), 'le markdown n’hérite pas du pre-line des bulles');
});
