// Recherche approfondie : le dossier classé dans le chat (public/dossier.js), et son branchement dans tableau.html.
// dossier.js est EXÉCUTÉ dans node:vm avec un petit faux DOM ; puis le vrai envoyer() lit un faux flux avec « dossier ».
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { fileURLToPath } from 'node:url';
import vm from 'node:vm';

const lire = f => readFileSync(fileURLToPath(new URL('../' + f, import.meta.url)), 'utf8').replace(/\r\n/g, '\n');
const DOSSIER = lire('public/dossier.js'), RENDU = lire('public/rendu.js'), html = lire('public/tableau.html');
const entre = (a, b) => { const i = html.indexOf(a); assert.ok(i >= 0, `repère manquant : ${a}`); const j = html.indexOf(b, i); assert.ok(j > i, `fin manquante : ${b}`); return html.slice(i, j); };
const ligne = debut => { const i = html.indexOf(debut); assert.ok(i >= 0, debut); return html.slice(i, html.indexOf('\n', i)); };
const attendre = ms => new Promise(r => setTimeout(r, ms));

// ---------- Faux DOM (juste ce qu'il faut) ----------
let animations = [];
class Noeud {
  constructor(tag) { this.tag = String(tag).toLowerCase(); this.tagName = this.tag.toUpperCase(); this.childNodes = []; this.parentNode = null; this.dataset = {}; this.attrs = {}; this.hidden = false; this.style = {}; this._texte = ''; this._cls = new Set(); }
  get children() { return this.childNodes.filter(c => c.tag !== '#text'); }
  get childElementCount() { return this.children.length; }
  get className() { return [...this._cls].join(' '); }
  set className(v) { this._cls = new Set(String(v).split(/\s+/).filter(Boolean)); }
  get classList() { const s = this._cls; return { add: (...c) => c.forEach(x => s.add(x)), remove: (...c) => c.forEach(x => s.delete(x)), contains: c => s.has(c), toggle: (c, oui) => { if (oui ?? !s.has(c)) s.add(c); else s.delete(c); } }; }
  setAttribute(k, v) { if (k === 'class') this.className = v; else this.attrs[k] = String(v); }
  getAttribute(k) { return k === 'class' ? this.className : k in this.attrs ? this.attrs[k] : null; }
  removeAttribute(k) { delete this.attrs[k]; }
  _prendre(x) { if (typeof x === 'string') { const t = new Noeud('#text'); t._texte = x; x = t; } if (x.parentNode) x.parentNode.removeChild(x); x.parentNode = this; return x; }
  append(...k) { for (const x of k) if (x != null && x !== '') this.childNodes.push(this._prendre(x)); }
  prepend(...k) { this.childNodes.unshift(...k.map(x => this._prendre(x))); }
  appendChild(x) { this.append(x); return x; }
  insertBefore(neuf, ref) { this._prendre(neuf); const i = this.childNodes.indexOf(ref); assert.ok(i >= 0, 'insertBefore : repère absent'); this.childNodes.splice(i, 0, neuf); return neuf; }
  replaceChildren(...k) { for (const c of this.childNodes) c.parentNode = null; this.childNodes = []; this._texte = ''; this.append(...k); }
  replaceChild(neuf, vieux) { this.insertBefore(neuf, vieux); this.removeChild(vieux); return vieux; }
  removeChild(x) { this.childNodes = this.childNodes.filter(c => c !== x); x.parentNode = null; return x; }
  remove() { this.parentNode?.removeChild(this); }
  after(x) { const p = this.parentNode; p._prendre(x); p.childNodes.splice(p.childNodes.indexOf(this) + 1, 0, x); }
  contains(x) { for (let n = x; n; n = n.parentNode) if (n === this) return true; return false; }
  get isConnected() { return true; }
  getBoundingClientRect() { return { left: 0, top: 0, width: 100, height: 100, bottom: 100 }; }
  animate(images, options) { animations.push({ noeud: this, images, options }); }
  set textContent(t) { for (const c of this.childNodes) c.parentNode = null; this.childNodes = []; this._texte = String(t); }
  get textContent() { return this._texte + this.childNodes.map(c => c.textContent).join(''); }
  tous() { const o = []; const f = n => { for (const c of n.childNodes) { o.push(c); f(c); } }; f(this); return o; }
  par(tag) { return this.tous().filter(n => n.tag === tag); }
  parClasse(c) { return this.tous().filter(n => n._cls.has(c)); }
  querySelectorAll(s) { const c = s.split('.').filter(Boolean); return this.tous().filter(n => c.every(x => n._cls.has(x))); }
  querySelector(s) { return this.querySelectorAll(s)[0] || null; }
}
const document = { createElement: t => new Noeud(t), createElementNS: (ns, t) => new Noeud(t), createTextNode: t => { const n = new Noeud('#text'); n._texte = String(t); return n; }, activeElement: null };
function charger(extra = {}) {
  animations = [];
  const ctx = vm.createContext({ document, URL, setTimeout, console, JETON: 'jeton/test', matchMedia: () => ({ matches: false }), ...extra });
  vm.runInContext(DOSSIER, ctx);
  return ctx;
}
const simple = x => JSON.parse(JSON.stringify(x)); // objets nés dans la VM : comparés par leur contenu

// ---------- Exemple ----------
const fiche = (id, nom, plus = {}) => ({ id, nom, statut: 'ouvert', lien: { url: `https://www.${id}.org/page`, site: `${id}.org` }, sources: [1], ...plus });
const exemple = (plus = {}) => ({
  v: 1, sujet: 'bourses en Belgique', date: '24 décembre 2026', genre: 'ouverture', etat: 'fini',
  groupes: [
    { id: 'ouvert', titre: 'Ouvert maintenant', fiches: [
      fiche('f1', 'Bourse MASTER.IN', { meilleur: true, statutTexte: 'ouvert jusqu’au 31 mars 2027 (encore 97 jours)', jours: 97, montant: { texte: '1 200 € par mois', n: 1 }, conditions: [{ texte: 'Avoir une licence', n: 2 }],
        pourToi: [{ texte: 'Tu as un master', bon: true }, { texte: 'Il te manque l’admission', bon: false }], attention: [{ texte: 'Un seul dossier', n: 9 }], faire: { texte: 'demander l’admission', n: 1 },
        lien: { url: 'https://www.wbi.be/bourse', site: 'wbi.be', titre: 'La bourse', officiel: true }, image: 'https://www.wbi.be/a.jpg?x=1&y=2', sources: [1, 2] }),
      fiche('f2', 'Bourse ARES', { conditions: [{ texte: 'Venir d’un pays partenaire', n: 1 }] })] },
    { id: 'ferme', titre: 'Fermé pour le moment', fiches: [fiche('f3', 'Bourse FNRS', { statut: 'ferme' })] },
  ],
  aOuvrir: [{ titre: 'Study in Belgium', site: 'studyinbelgium.be', url: 'https://www.studyinbelgium.be', raison: 'ce site refuse les robots' }],
  manques: ['Je n’ai pas trouvé le montant pour l’ARES.'],
  sources: [{ n: 1, titre: 'WBI', url: 'https://www.wbi.be/', site: 'wbi.be', officiel: true }, { n: 2, titre: 'Postuler', url: 'https://www.wbi.be/postuler' }],
  bilan: { tours: 3, recherches: 9, pages: 14, sites: 9, secondes: 41 }, ...plus,
});
const carte = (vue, nom) => vue.noeud.parClasse('dos-carte').find(c => c.parClasse('dos-nom')[0].textContent.startsWith(nom));

// ---------- Sûreté ----------
test('dossier.js : script classique, aucune écriture HTML, pas de réseau, couleurs du thème seulement', () => {
  const code = DOSSIER.split('\n').filter(l => !l.trim().startsWith('//')).join('\n');
  assert.ok(!/innerHTML|insertAdjacentHTML|outerHTML|document\.write|\beval\(|new Function/.test(code), 'aucune écriture HTML brute');
  assert.ok(!/^\s*(import|export)\b/m.test(code) && !/fetch\(|XMLHttpRequest/.test(code));
  const css = DOSSIER.slice(DOSSIER.indexOf('const CSS = `'), DOSSIER.indexOf('`;', DOSSIER.indexOf('const CSS = `')));
  assert.ok(css.length > 1000 && !/#[0-9a-f]{3,8}\b|rgba?\(|hsl|purple|violet|yellow/i.test(css), 'uniquement des variables du thème');
  assert.ok(!/--(ambre|or|lilas|azur)\b/.test(css), 'pas de jaune ni de couleur cachée derrière un vieux nom');
  assert.ok(css.includes('@container dossier') && css.includes('(prefers-reduced-motion:reduce)') && css.includes('animation:none!important;transition:none!important'));
  assert.ok(!/transition:\s*all/.test(css));
  const D = charger();
  for (const f of ['dossierSur', 'vueDossier', 'dossierEnDirect', 'dossierFinal']) assert.equal(typeof D[f], 'function', f);
});

test('dossierSur : adresses piégées refusées, renvois sans source retirés, limites tenues', () => {
  const D = charger();
  for (const x of [null, undefined, 'x', 3, [], {}, { v: 2, sujet: 'x' }, { groupes: 'non', sources: {}, aOuvrir: 4 }]) assert.equal(D.dossierSur(x), null, JSON.stringify(x));
  const pieges = ['javascript:alert(1)', ' JavaScript:alert(1)', 'data:text/html,x', 'file:///etc/passwd', '//a.org', 'https://', 'https://banque.fr@piege.org/', 42, null, {}];
  const d = D.dossierSur({ v: 1, sujet: 'x', groupes: [{ id: '__proto__', fiches: pieges.map((url, i) => ({ id: 'p' + i, nom: 'Piège ' + i, statut: 'constructor', lien: { url }, image: url, sources: [1, 7] })) }], sources: pieges.map((url, i) => ({ n: i + 1, titre: 't', url })), aOuvrir: pieges.map(url => ({ titre: 'a', url })) });
  assert.equal(d.groupes[0].id, 'plus', 'groupe inconnu → « Aussi utile »');
  assert.ok(d.groupes[0].fiches.every(f => f.lien === null && f.image === '' && f.statut === '' && !f.sources.length));
  assert.equal(d.sources.length, 0);
  assert.ok(d.aOuvrir.every(x => x.url === ''), 'le titre reste, sans lien');
  assert.equal(D.dossierSur(exemple({ groupes: [{ id: 'lire', fiches: [fiche('a', 'A', { image: 'http://a.org/i.jpg' })] }] })).groupes[0].fiches[0].image, '', 'image http refusée');
  const gros = D.dossierSur({ v: 1, sujet: 's'.repeat(999), groupes: ['ouvert', 'bientot', 'a-confirmer', 'ferme', 'lire', 'plus'].map(id => ({ id, fiches: Array.from({ length: 30 }, (_, i) => fiche(id + i, 'N' + i)) })), sources: Array.from({ length: 30 }, (_, i) => ({ n: i + 1, url: `https://s${i}.org` })) });
  assert.equal(gros.groupes.length, 5);
  assert.ok(gros.groupes.every(g => g.fiches.length === 12));
  assert.equal(gros.sources.length, 12);
  assert.equal(gros.sujet.length, 120);
  const propre = D.dossierSur(exemple());
  assert.equal(propre.groupes[0].fiches[0].attention[0].n, null, 'renvoi [9] sans source : retiré');
  assert.deepEqual(simple(D.dossierSur(propre)), simple(propre), 'repasser un objet propre ne change rien');
  assert.equal(D.dossierSur(exemple({ sujet: 'a\u202Eb\u0000c' })).sujet, 'a b c', 'caractères qui retournent le texte : retirés');
});

test('vue : du HTML dans les textes reste du texte', () => {
  const D = charger(), mal = '<img src=x onerror=alert(1)><script>alert(2)</script>';
  const f = fiche('f1', mal, { meilleur: true, lieu: mal, statutTexte: mal, montant: { texte: mal }, conditions: [{ texte: mal }], pourToi: [{ texte: mal, bon: true }], attention: [{ texte: mal }], faire: { texte: mal }, points: [{ texte: mal }] });
  const v = D.vueDossier(exemple({ sujet: mal, date: mal, groupes: [{ id: 'ouvert', titre: mal, fiches: [f, fiche('f2', 'autre')] }], manques: [mal], aOuvrir: [{ titre: mal, raison: mal, dit: mal }], sources: [{ n: 1, titre: mal, url: 'https://a.org', site: mal }] }));
  assert.equal(v.noeud.par('img').length, 0);
  assert.equal(v.noeud.par('script').length, 0);
  assert.ok(v.noeud.textContent.includes('<img src=x onerror=alert(1)>'));
  assert.ok(v.noeud.tous().every(n => !Object.keys(n.attrs).some(k => /^on/i.test(k))));
});

// ---------- Mise en page ----------
test('vue : la meilleure en tête, liens exacts, image par /api/apercu, renvois vers les sources, fermé replié', () => {
  const D = charger(), v = D.vueDossier(exemple()), n = v.noeud;
  assert.equal(n.parClasse('dos-sujet')[0].textContent, 'Bourses en Belgique');
  assert.equal(n.parClasse('dos-bilan')[0].textContent, '24 décembre 2026 · 14 pages lues sur 9 sites, en 41 s');
  assert.equal(n.parClasse('dos-cours')[0].hidden, true);
  const une = n.parClasse('dos-une')[0], c = une.parClasse('dos-carte')[0];
  assert.equal(une.par('h4')[0].textContent, 'Commence par celle-ci');
  assert.ok(c.classList.contains('dos-grande') && c.textContent.includes('Bourse MASTER.IN'));
  assert.equal(n.parClasse('dos-carte').length, 3, 'la meilleure n’est pas répétée dans son groupe');
  const a = c.parClasse('dos-lien')[0];
  assert.deepEqual([a.getAttribute('href'), a.getAttribute('target'), a.getAttribute('rel')], ['https://www.wbi.be/bourse', '_blank', 'noopener noreferrer']);
  assert.equal(c.parClasse('dos-statut')[0].textContent, 'Ouvert · encore 97 jours');
  assert.equal(c.parClasse('dos-quand')[0].textContent, 'Ouvert jusqu’au 31 mars 2027');
  assert.ok(c.parClasse('dos-montant')[0].textContent.includes('1 200 € par mois'));
  assert.ok(c.textContent.includes('site officiel') && c.textContent.includes('À faire d’abord : demander l’admission'));
  const img = c.par('img')[0];
  assert.equal(img.getAttribute('src'), '/api/apercu?j=jeton%2Ftest&u=' + encodeURIComponent('https://www.wbi.be/a.jpg?x=1&y=2'));
  assert.deepEqual([img.getAttribute('loading'), img.getAttribute('referrerpolicy'), img.getAttribute('alt')], ['lazy', 'no-referrer', '']);
  img.onload(); assert.ok(img.classList.contains('la'), 'fondu à l’arrivée');
  img.onerror(); assert.equal(c.par('img').length, 0, 'image cassée : enlevée'); assert.ok(c.classList.contains('sans-photo'), 'carte resserrée, pas de grand vide');
  assert.equal(c.parClasse('dos-tuile')[0].textContent, 'wbi.be', 'il reste le nom du site');
  const toi = c.parClasse('dos-toi')[0];
  assert.ok(toi.textContent.includes('Pour toi') && toi.textContent.includes('comparé sur ton PC'));
  assert.deepEqual(toi.par('li').map(x => x.className), ['pas-bon', 'bon'], 'l’obstacle d’abord');
  assert.equal(c.parClasse('dos-faits')[0].parClasse('dos-toi').length, 1, 'visible sans ouvrir les détails');
  const cond = c.parClasse('dos-dedans')[0].parClasse('dos-renvoi')[0];
  assert.deepEqual([cond.textContent, cond.getAttribute('href'), cond.getAttribute('rel')], ['2', 'https://www.wbi.be/postuler', 'noopener noreferrer']);
  const ferme = n.parClasse('g-ferme')[0];
  assert.ok(ferme.tag === 'details' && !ferme.open && ferme.textContent.includes('Fermé pour le moment (1)'));
  assert.ok(n.textContent.includes('À ouvrir toi-même') && n.textContent.includes('ce site refuse les robots') && n.textContent.includes('Ce qui me manque'));
  assert.equal(n.parClasse('dos-sources')[0].par('li').length, 2);
  for (const l of n.par('a')) { assert.ok(/^https:\/\//.test(l.getAttribute('href'))); assert.equal(l.par('a').length + l.par('button').length, 0, 'rien de cliquable dans un lien'); }
});

test('vue : champs absents → rien de cassé, rien d’inventé', () => {
  const D = charger(), v = D.vueDossier({ sujet: 'tomates', groupes: [{ id: 'lire', fiches: [{ nom: 'Guide' }, { id: 'x' }, null, 'x'] }] }), c = v.noeud.parClasse('dos-carte');
  assert.equal(c.length, 1, 'une fiche sans nom est ignorée');
  assert.equal(c[0].par('a').length + c[0].par('img').length, 0);
  assert.ok(c[0].parClasse('dos-statut')[0].hidden && c[0].parClasse('dos-plus')[0].hidden && c[0].parClasse('dos-meta')[0].hidden);
  assert.ok(v.noeud.parClasse('dos-une')[0].hidden && v.noeud.parClasse('dos-sources')[0].hidden && v.noeud.parClasse('dos-bilan')[0].hidden);
  assert.ok(v.noeud.parClasse('dos-autre').every(x => x.hidden));
  assert.ok(!/undefined|null|NaN/.test(v.noeud.textContent));
  assert.equal(v.vide, false);
  assert.equal(D.vueDossier({ sujet: 'x', etat: 'en-cours' }).vide, true);
});

test('vue, sujet général : les points se lisent sur la carte, sans pastille', () => {
  const D = charger(), v = D.vueDossier(exemple({ genre: 'general', groupes: [{ id: 'lire', fiches: [fiche('a', 'A', { statut: undefined, points: [1, 2, 3, 4].map(i => ({ texte: 'Point ' + i, n: 1 })) })] }] })), c = v.noeud.parClasse('dos-carte')[0];
  assert.equal(c.parClasse('dos-points')[0].par('li').length, 3);
  assert.ok(c.parClasse('dos-dedans')[0].textContent.includes('Point 4'), 'le reste dans les détails');
});

// ---------- Mise à jour en place ----------
test('maj : mêmes cartes, mêmes images, détails ouverts gardés ; les nouvelles arrivent en décalé', () => {
  const D = charger(), debut = exemple({ etat: 'en-cours' });
  debut.groupes = [{ ...debut.groupes[0], fiches: debut.groupes[0].fiches.map((f, i) => ({ ...f, meilleur: i === 1 })) }];
  let suivis = 0;
  const v = D.vueDossier(debut, { suivre: () => { suivis++; } });
  assert.equal(v.noeud.parClasse('dos-cours')[0].hidden, false);
  const c = carte(v, 'Bourse MASTER.IN'), img = c.par('img')[0], details = c.parClasse('dos-plus')[0];
  details.open = true;
  assert.ok(!c.classList.contains('dos-grande'));
  animations = [];
  const suite = exemple(); suite.groupes[0].fiches[0].id = 'nouvel-id'; // le moteur a renuméroté : on retrouve la carte par son nom
  assert.equal(v.maj(suite), true);
  const c2 = carte(v, 'Bourse MASTER.IN');
  assert.ok(c2 === c && c2.classList.contains('dos-grande'), 'la même carte passe en tête');
  assert.ok(c2.par('img')[0] === img && c2.parClasse('dos-plus')[0] === details && details.open === true);
  assert.equal(v.noeud.parClasse('dos-carte').length, 3);
  assert.equal(animations.length, 1, 'seule la nouvelle carte entre');
  assert.ok(animations[0].noeud === carte(v, 'Bourse FNRS') && animations[0].options.duration <= 300);
  const g = v.noeud.parClasse('g-ferme')[0]; g.open = true;
  assert.equal(v.maj('n’importe quoi'), false, 'mise à jour illisible : on garde ce qu’on a');
  v.arreter();
  assert.ok(v.noeud.parClasse('g-ferme')[0] === g && g.open === true);
  assert.equal(v.noeud.parClasse('dos-cours')[0].textContent, 'Recherche arrêtée : voici ce que j’avais trouvé.');
  assert.equal(suivis, 3);
});

test('mouvement réduit, ou dossier relu : aucune animation', () => {
  charger({ matchMedia: q => ({ matches: /reduced-motion/.test(q) }) }).vueDossier(exemple()).maj(exemple());
  assert.equal(animations.length, 0);
  charger().vueDossier(exemple(), { anime: false }).maj(exemple());
  assert.equal(animations.length, 0);
  charger().vueDossier(exemple());
  assert.equal(animations.length, 3, 'sinon, chaque carte entre');
  assert.deepEqual(animations.map(a => a.options.delay), [0, 50, 100]);
});

test('Approfondir : envoie la demande, sauf si une réponse est en route', () => {
  const envois = []; let verrou = 0;
  const envoyer = m => envois.push(m), D = charger({ envoyer, verrouEnvoi: () => { verrou++; } });
  const b = carte(D.vueDossier(exemple()), 'Bourse MASTER.IN').parClasse('dos-fouiller')[0];
  b.onclick(); assert.deepEqual(envois, ['Recherche approfondie sur Bourse MASTER.IN']);
  envoyer.enFlux = true; b.onclick(); assert.equal(envois.length, 1); assert.equal(verrou, 1);
  envoyer.enFlux = false; envoyer.enRoute = 1; b.onclick(); assert.equal(envois.length, 1);
});

// ---------- Branchement dans tableau.html ----------
const enc = new TextEncoder(), ev = (nom, d) => `event: ${nom}\ndata: ${JSON.stringify(d)}\n\n`;
function page({ paquets = null, api = async () => ({}) } = {}) {
  const fil = new Noeud('div'), champ = {};
  Object.assign(fil, { scrollTop: 0, scrollHeight: 5000, clientHeight: 500, scrollTo(o) { this.scrollTop = o.top; } });
  const l = (paquets || []).map(p => enc.encode(p));
  const ctx = vm.createContext({
    document, URL, TextDecoder, AbortController, setTimeout, clearTimeout, setInterval, clearInterval, console, matchMedia: () => ({ matches: true }), navigator: {},
    fil, lion: new Noeud('div'), bouche: new Noeud('path'), reduit: true, JETON: 'j', BOUCHES: [], VOY: /a/, VOY2: /e/, VOY3: /o/,
    enAttenteJointes: () => [], joints: [], bullePieces() {}, masquer: t => t, $: () => champ, viderJointes() {}, humeur() {}, travailEnCours: () => () => {}, SESSION: null, garder() {}, rafraichir: async () => {},
    illus: () => null, reglerMode() {}, figerCartesBulle() {}, parlerLeo() {}, pucesRestantes: c => c, carteBulleFigee() {}, poserCarteBulle: () => null, puceVoirCarte: () => true, afficherFichiers() {}, carteArtefact() {},
    api, fetch: async (u, o) => (paquets ? { ok: true, headers: { get: () => 'text/event-stream' }, body: { getReader: () => ({
      async read() { if (l.length) return { done: false, value: l.shift() }; return new Promise((_, non) => o.signal.addEventListener('abort', () => non(new Error('arrêté')))); }, async cancel() {} }) } } : { ok: false, status: 404, headers: { get: () => '' } }),
  });
  vm.runInContext(RENDU, ctx); vm.runInContext(DOSSIER, ctx);
  vm.runInContext([ligne('function el('), entre('function parler(el,texte){', '\n// La météo de Léo'), entre('/* ---- Séance 24 : sources vérifiées ---- */', '/* ---- fin Séance 24 sources ---- */'),
    entre('/* ---- Léo collègue étape 2 : réponses vivantes ---- */', '/* ---- fin Léo collègue étape 2 ---- */'), entre('function bulle(qui,texte', '/* ================= SESSIONS DE DISCUSSION'),
    entre('function afficherMessage(', 'async function ouvrirSession('), 'globalThis.envoyer=envoyer;globalThis.afficherMessage=afficherMessage;'].join('\n'), ctx);
  return ctx;
}
const bulleLion = P => P.fil.parClasse('lion').at(-1);

test('tableau.html charge dossier.js après rendu.js, avant le script principal', () => {
  const i = html.indexOf('<script src="/rendu.js'), j = html.indexOf('<script src="/dossier.js'), k = html.indexOf("<script>\nconst JETON='__JETON__';");
  assert.ok(i > 0 && i < j && j < k);
});

test('envoyer() : « dossier » naît sous la bulle, « fin » met à jour la même vue, sans pastilles en double ni saut de lecture', async () => {
  const debut = exemple({ etat: 'en-cours', groupes: [exemple().groupes[0]] });
  const P = page({ paquets: [ev('dossier', debut), ev('dossier', 'illisible'), ev('morceau', { texte: 'Trois' }), ev('fin', { texte: 'Trois **bourses** [2].', dossier: exemple(), sources: exemple().sources, choix: ['Encore'] })] });
  await P.envoyer('Bourses ?');
  const b = bulleLion(P), enfants = P.fil.children, vues = P.fil.parClasse('dossier-leo');
  assert.equal(vues.length, 1);
  assert.equal(enfants[enfants.indexOf(b) + 1], vues[0], 'juste sous la bulle');
  assert.equal(vues[0].parClasse('dos-carte').length, 3);
  assert.equal(vues[0].parClasse('dos-cours')[0].hidden, true);
  assert.equal(P.fil.parClasse('pastilles-leo').length, 0);
  assert.equal(b.parClasse('renvoi')[0].getAttribute('href'), 'https://www.wbi.be/postuler');
  assert.equal(P.fil.scrollTop, 1e9 - 12, 'la page montre le début de la bulle, et dire() ne la tire pas vers la fin (1e9)');
});

test('envoyer() : Arrêter garde le dossier (liens déjà vérifiés) ; un dossier vide disparaît', async () => {
  for (const [envoye, reste, dit] of [[exemple({ etat: 'en-cours' }), 1, 'D’accord, j’arrête. Je te laisse ce que j’avais trouvé.'], [{ v: 1, sujet: 'x', etat: 'en-cours' }, 0, 'D’accord, j’arrête.']]) {
    const P = page({ paquets: [ev('dossier', envoye), ev('morceau', { texte: 'texte pas vérifié' })] }), envoi = P.envoyer('Bourses ?');
    await attendre(30);
    P.fil.parClasse('flux-stop')[0].onclick();
    await envoi;
    assert.equal(bulleLion(P).textContent, dit);
    assert.equal(P.fil.parClasse('dossier-leo').length, reste);
    if (reste) assert.equal(P.fil.parClasse('dos-cours')[0].textContent, 'Recherche arrêtée : voici ce que j’avais trouvé.');
  }
});

test('sans flux, et dans une discussion relue : le dossier s’affiche aussi ; un dossier illisible laisse les sources', async () => {
  const P = page({ api: async () => ({ texte: 'Voilà [1].', dossier: exemple(), sources: exemple().sources }) });
  await P.envoyer('Bourses ?');
  assert.equal(P.fil.parClasse('dossier-leo').length, 1);
  assert.equal(P.fil.parClasse('pastilles-leo').length, 0);
  const Q = page();
  Q.afficherMessage({ qui: 'lion', texte: 'Relu [1].', dossier: exemple({ etat: 'en-cours' }), sources: exemple().sources });
  assert.equal(Q.fil.children[1].className.split(' ')[0], 'dossier-leo');
  assert.equal(Q.fil.parClasse('dos-cours')[0].textContent, 'Recherche arrêtée : voici ce que j’avais trouvé.', 'plus rien ne cherche dans une discussion relue');
  assert.equal(Q.fil.parClasse('renvoi')[0].tag, 'a');
  Q.fil.replaceChildren();
  Q.afficherMessage({ qui: 'lion', texte: 'Relu [1].', dossier: { v: 9 }, sources: exemple().sources });
  assert.equal(Q.fil.parClasse('dossier-leo').length, 0);
  assert.equal(Q.fil.parClasse('pastilles-leo').length, 1);
});
