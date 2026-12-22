// Séance 27 : les modes de Léo (apprendre, réviser, rechercher ; sans mode = normal).
// On EXÉCUTE le vrai bloc Séance 27 de public/tableau.html, avec les vraies envoyer(), ouvrirSession()
// et nouvelleSession(), dans node:vm avec un petit faux DOM (zéro dépendance).
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { fileURLToPath } from 'node:url';
import vm from 'node:vm';

const lire = f => readFileSync(fileURLToPath(new URL('../' + f, import.meta.url)), 'utf8');
const html = lire('public/tableau.html');
const popupJs = lire('extension/popup.js');
const REPERE = '/* ---- Séance 27 : modes ---- */';
const FIN = '/* ---- fin Séance 27 modes ---- */';
const CSS_REPERE = '/* Séance 27 : modes (vert naturel et gris clair du panneau : lisible en clair comme en sombre) */';
const CSS_FIN = '/* fin Séance 27 : modes */';
const bloc = html.slice(html.indexOf(REPERE), html.indexOf(FIN) + FIN.length);
const css = html.slice(html.indexOf(CSS_REPERE), html.indexOf(CSS_FIN) + CSS_FIN.length);
const plat = x => JSON.parse(JSON.stringify(x)); // objets nés dans le bac à sable vm → objets ordinaires
const sansCommentaires = t => t.split('\n').filter(l => !l.trim().startsWith('//')).join('\n');
const entre = (a, b) => { const i = html.indexOf(a); assert.ok(i >= 0, a); return html.slice(i, html.indexOf(b, i)); };
const ligne = debut => { const i = html.indexOf(debut); assert.ok(i >= 0, debut); return html.slice(i, html.indexOf('\n', i)); };

// ---------- Un faux DOM minimal ----------
let actif = null; // l'élément qui a le focus
class Noeud {
  constructor(tag) { this.tag = tag; this.children = []; this.parent = null; this.dataset = {}; this._cls = new Set(); this.attrs = {}; this.style = {}; this.textContent = ''; this.hidden = false; this.value = ''; }
  get classList() { const s = this._cls; return { add: (...c) => c.forEach(x => s.add(x)), remove: (...c) => c.forEach(x => s.delete(x)), contains: c => s.has(c), toggle: (c, oui) => { if (oui ?? !s.has(c)) s.add(c); else s.delete(c); } }; }
  setAttribute(k, v) { if (k === 'class') this._cls = new Set(String(v).split(/\s+/).filter(Boolean)); else this.attrs[k] = String(v); }
  getAttribute(k) { return k in this.attrs ? this.attrs[k] : null; }
  removeAttribute(k) { delete this.attrs[k]; }
  append(...k) { for (let x of k) { if (x == null || x === '') continue; if (typeof x === 'string') { const t = new Noeud('#texte'); t.textContent = x; x = t; } x.remove(); x.parent = this; this.children.push(x); } }
  appendChild(x) { this.append(x); return x; }
  replaceChildren(...k) { for (const c of this.children) c.parent = null; this.children = []; this.append(...k); }
  inserer(decalage, k) { const p = this.parent; assert.ok(p, 'pas de parent'); for (const x of k) { x.remove(); x.parent = p; } let i = p.children.indexOf(this) + decalage; p.children.splice(i, 0, ...k); }
  before(...k) { this.inserer(0, k); }
  after(...k) { this.inserer(1, k); }
  remove() { if (this.parent) { this.parent.children = this.parent.children.filter(c => c !== this); this.parent = null; } }
  contains(x) { for (let n = x; n; n = n.parent) if (n === this) return true; return false; }
  focus() { actif = this; }
  tous() { const out = []; const f = n => { for (const c of n.children) { out.push(c); f(c); } }; f(this); return out; }
  querySelectorAll(sel) { assert.equal(sel, 'button', 'sélecteur inconnu du faux DOM : ' + sel); return this.tous().filter(n => n.tag === 'button'); }
  get texte() { return this.textContent + this.children.map(c => c.texte).join(''); }
}

// ---------- La page : le vrai bloc Séance 27 + envoyer / ouvrirSession / nouvelleSession ----------
function page({ discuter = { texte: 'D’accord.' }, session = { id: 's1', titre: 'Révisions', messages: [] }, saisie: brouillon = '', jointes = [] } = {}) {
  actif = null;
  const rien = () => {}, journal = { envoyer: [], dire: [], api: [] }, ecoutes = [];
  const barre = new Noeud('div'), titre = new Noeud('div'), autre = new Noeud('button');
  titre.attrs.id = 'titreSession'; barre.append(titre, autre);
  const form = new Noeud('form'), joindre = new Noeud('button'), saisie = new Noeud('input'), go = new Noeud('button');
  saisie.value = brouillon; form.append(joindre, saisie, go);
  const fil = new Noeud('div');
  const elements = { '#titreSession': titre, '#saisie': saisie, '#fEcrire': form };
  const ctx = {
    document: { createElement: t => new Noeud(t), addEventListener: (t, f) => ecoutes.push([t, f]) },
    $: s => elements[s] || null, fil, Object, String, Array, Math, Promise, JSON,
    enAttenteJointes: () => jointes, joints: [], bullePieces: rien, bulle: rien, masquer: t => t, viderJointes: rien, humeur: rien,
    travailEnCours: () => rien, SESSION: null, garder: rien, rafraichir: async () => {}, afficherFichiers: rien, afficherSessionsTrouvees: rien,
    carteArtefact: rien, ouvrirArtefact: rien, mode: rien, illus: () => null, formulaire: rien, chantier: rien, setTimeout: rien,
    afficherMessage: rien, fermerTiroir: rien,
    dire: async (...a) => { journal.dire.push(a); },
    api: async (chemin, corps) => {
      journal.api.push([chemin, corps]);
      const rend = chemin === 'discuter' ? discuter : session;
      if (rend instanceof Error) throw rend;
      return typeof rend === 'function' ? rend(chemin, corps) : rend;
    },
  };
  vm.createContext(ctx);
  const code = [ligne('function el('), bloc,
    entre('async function envoyer(', '/* ================= SESSIONS DE DISCUSSION'),
    entre('async function ouvrirSession(', 'function afficherSessionsTrouvees('),
    // Le vrai envoyer() est espionné : on garde la trace de chaque phrase envoyée.
    'const vraiEnvoyer = envoyer; envoyer = (...a) => { globalThis.phrases.push(a); return vraiEnvoyer(...a); };',
    'Object.assign(globalThis,{reglerMode,choisirMode,ouvrirModes,MODES,UI_MODES,envoyer,ouvrirSession,nouvelleSession});'].join('\n');
  ctx.phrases = journal.envoyer;
  vm.runInContext(code, ctx);
  const { pastille, bouton, liste } = ctx.UI_MODES;
  const choix = nom => { const o = liste.querySelectorAll('button').find(b => b.children[0]?.textContent === nom); assert.ok(o, `choix « ${nom} »`); return o; };
  const touche = (cible, key) => { let empeche = false; cible.onkeydown({ key, target: actif, preventDefault: () => { empeche = true; } }); return empeche; };
  const clicDehors = cible => ecoutes.filter(([t]) => t === 'click').forEach(([, f]) => f({ target: cible }));
  return Object.assign(ctx, { journal, barre, titre, autre, form, saisie, go, pastille, bouton, liste, choix, touche, clicDehors });
}
const visible = P => !P.pastille.hidden;

test('modes : repères uniques, JS dans la discussion, CSS dans la feuille de style', () => {
  for (const r of [REPERE, FIN, CSS_REPERE, CSS_FIN]) assert.equal(html.split(r).length, 2, `repère unique : ${r}`);
  assert.ok(html.indexOf(REPERE) > html.indexOf('/* ================= DISCUSSION'), 'après le début de la discussion');
  assert.ok(html.indexOf(FIN) < html.indexOf('async function dire('), 'avant dire()');
  assert.ok(html.indexOf(CSS_FIN) < html.indexOf('</style>'), 'dans la feuille de style');
  assert.ok(html.indexOf('const $=') < html.indexOf(REPERE), '$ existe déjà quand le bloc installe ses boutons');
});

test('modes : jamais d’écriture HTML brute, aucune ressource externe', () => {
  const code = sansCommentaires(bloc);
  assert.ok(!/innerHTML|insertAdjacentHTML|outerHTML|document\.write/.test(code), 'aucune écriture HTML brute');
  assert.ok(!/https?:\/\/|fetch\(|import\(|url\(/.test(code + css), 'aucune ressource externe');
});

test('modes : couleurs vert naturel / gris clair, jamais de violet ni de jaune vif', () => {
  assert.ok(!/violet|purple|magenta|fuchsia|lavender|yellow|gold/i.test(css), 'aucun nom de couleur interdit');
  // Toute couleur écrite en dur (hex ou rgb) est contrôlée par sa teinte.
  const teinte = (r, g, b) => { r /= 255; g /= 255; b /= 255; const M = Math.max(r, g, b), m = Math.min(r, g, b), d = M - m; if (!d) return { h: 0, s: 0, l: (M + m) / 2 };
    const h = M === r ? ((g - b) / d) % 6 : M === g ? (b - r) / d + 2 : (r - g) / d + 4; const l = (M + m) / 2; return { h: (h * 60 + 360) % 360, s: d / (1 - Math.abs(2 * l - 1)), l }; };
  const couleurs = [];
  for (const [, x] of css.matchAll(/#([0-9a-f]{3,8})\b/gi)) { const c = x.length < 6 ? [...x.slice(0, 3)].map(v => v + v).join('') : x.slice(0, 6); couleurs.push([0, 2, 4].map(i => parseInt(c.slice(i, i + 2), 16))); }
  for (const [, a, b, c] of css.matchAll(/rgba?\((\d+),\s*(\d+),\s*(\d+)/g)) couleurs.push([+a, +b, +c]);
  for (const c of couleurs) { const { h, s } = teinte(...c);
    assert.ok(!(s > 0.25 && h >= 255 && h <= 330), `pas de violet : rgb(${c})`);
    assert.ok(!(s > 0.6 && h >= 45 && h <= 70), `pas de jaune vif : rgb(${c})`); }
  assert.ok(css.includes('var(--vert-pale)') && css.includes('var(--encre)'), 'les couleurs du panneau (clair comme sombre)');
  assert.ok(css.includes('.mode-leo[hidden]{display:none}') && css.includes('.liste-modes[hidden]{display:none}'), 'hidden cache vraiment');
});

test('modes : installation → pastille cachée à côté du titre, bouton « Mode » près de la saisie, liste de 4 choix', () => {
  const P = page();
  assert.equal(P.pastille.parent, P.barre, 'dans la barre du fil');
  assert.equal(P.barre.children.indexOf(P.pastille), P.barre.children.indexOf(P.titre) + 1, 'juste après le titre');
  assert.ok(!P.titre.contains(P.pastille), 'pas dans le titre (son texte est réécrit)');
  assert.ok(P.pastille.hidden, 'cachée en mode normal');
  assert.equal(P.pastille.attrs.role, 'status');
  assert.equal(P.bouton.textContent, 'Mode'); assert.equal(P.bouton.attrs.type, 'button', 'ne soumet pas le formulaire');
  assert.equal(P.bouton.attrs['aria-expanded'], 'false'); assert.equal(P.bouton.attrs['aria-controls'], 'listeModes');
  assert.ok(P.bouton.classList.contains('trombone'), 'même style que les boutons voisins');
  assert.equal(P.form.children.indexOf(P.bouton) + 2, P.form.children.indexOf(P.saisie), 'bouton puis liste, juste avant la saisie');
  assert.equal(P.liste.attrs.id, 'listeModes'); assert.ok(P.liste.hidden);
  const os = P.liste.querySelectorAll('button');
  assert.deepEqual(os.map(o => o.children[0].textContent), ['Normal', 'Apprendre', 'Réviser', 'Rechercher']);
  assert.ok(os.every(o => o.attrs.type === 'button'));
  assert.equal(P.choix('Apprendre').children[1].textContent, 'j’explique pas à pas et je vérifie que tu as compris');
  assert.equal(P.choix('Réviser').children[1].textContent, 'je t’interroge sur tes fiches');
  assert.equal(P.choix('Rechercher').children[1].textContent, 'je ne réponds qu’avec des sources vérifiées');
  assert.equal(P.choix('Normal').attrs['aria-current'], 'true', 'normal coché au départ');
});

test('modes : la pastille suit r.mode à chaque réponse (vrai envoyer)', async () => {
  let rend = { texte: 'ok', mode: 'apprendre', modeNom: 'Apprendre' };
  const P = page({ discuter: () => rend });
  await P.envoyer('mode apprendre');
  assert.ok(visible(P)); assert.equal(P.pastille.textContent, 'Mode apprendre');
  assert.match(P.pastille.attrs.title, /pas à pas/);
  assert.ok(P.bouton.classList.contains('actif'));
  assert.equal(P.choix('Apprendre').attrs['aria-current'], 'true'); assert.equal(P.choix('Normal').attrs['aria-current'], 'false');
  rend = { texte: 'ok', mode: 'reviser', modeNom: 'Réviser' }; await P.envoyer('mode réviser');
  assert.equal(P.pastille.textContent, 'Mode réviser');
  rend = { texte: 'ok', mode: 'rechercher', modeNom: 'Rechercher' }; await P.envoyer('mode rechercher');
  assert.equal(P.pastille.textContent, 'Mode rechercher');
  // Une réponse normale (mode absent ou null) cache la pastille.
  for (const r of [{ texte: 'ok' }, { texte: 'ok', mode: null }]) {
    rend = { texte: 'ok', mode: 'apprendre' }; await P.envoyer('x'); assert.ok(visible(P));
    rend = r; await P.envoyer('mode normal');
    assert.ok(!visible(P), 'cachée en mode normal'); assert.equal(P.pastille.textContent, '');
    assert.equal(P.pastille.attrs.title, undefined); assert.ok(!P.bouton.classList.contains('actif'));
    assert.equal(P.choix('Normal').attrs['aria-current'], 'true');
  }
  // Un mode inconnu (ou piégé) n'affiche rien, et le texte du serveur n'est jamais recopié.
  for (const mode of ['constructor', '__proto__', '<b>x</b>', 'APPRENDRE', 42, { id: 'apprendre' }]) {
    rend = { texte: 'ok', mode, modeNom: '<img src=x>' }; await P.envoyer('x');
    assert.ok(!visible(P), `inconnu : ${String(mode)}`);
  }
});

test('modes : moteur injoignable ou en erreur → la pastille ne bouge pas', async () => {
  let rend = { texte: 'ok', mode: 'reviser' };
  const P = page({ discuter: () => rend });
  await P.envoyer('mode réviser'); assert.equal(P.pastille.textContent, 'Mode réviser');
  P.api = async () => { throw new Error('réseau'); };
  await P.envoyer('encore');
  assert.ok(visible(P)); assert.equal(P.pastille.textContent, 'Mode réviser');
  P.api = async () => ({ erreur: 'Jeton refusé' });
  await P.envoyer('encore');
  assert.equal(P.pastille.textContent, 'Mode réviser');
});

test('modes : au chargement d’une discussion, la pastille prend conversation.mode ; nouvelle discussion = normal', async () => {
  let s = { id: 's1', titre: 'Révisions', messages: [], conversation: { mode: 'reviser' } };
  const P = page({ session: () => s });
  await P.ouvrirSession('s1');
  assert.equal(P.titre.textContent, 'Révisions');
  assert.ok(visible(P)); assert.equal(P.pastille.textContent, 'Mode réviser');
  assert.equal(P.pastille.parent, P.barre, 'réécrire le titre ne fait pas disparaître la pastille');
  s = { id: 's2', titre: 'Autre', messages: [] }; // pas de conversation.mode = normal
  await P.ouvrirSession('s2'); assert.ok(!visible(P));
  s = { id: 's3', titre: 'Cours', messages: [], conversation: {} }; await P.ouvrirSession('s3'); assert.ok(!visible(P));
  s = { id: 's4', titre: 'Recherche', messages: [], conversation: { mode: 'rechercher' } }; await P.ouvrirSession('s4');
  assert.equal(P.pastille.textContent, 'Mode rechercher');
  await P.nouvelleSession(false);
  assert.ok(!visible(P), 'nouvelle discussion : mode normal');
});

test('modes : le bouton ouvre la liste, chaque choix envoie sa phrase par le chemin normal et referme', async () => {
  const attendu = { Normal: 'mode normal', Apprendre: 'mode apprendre', 'Réviser': 'mode réviser', Rechercher: 'mode rechercher' };
  for (const [nom, phrase] of Object.entries(attendu)) {
    const P = page();
    P.bouton.onclick();
    assert.ok(!P.liste.hidden, 'liste ouverte'); assert.equal(P.bouton.attrs['aria-expanded'], 'true');
    assert.equal(actif, P.choix('Normal'), 'le focus va sur le mode actif');
    const parti = await P.choix(nom).onclick();
    assert.equal(parti, true, 'le vrai envoyer() a envoyé');
    assert.deepEqual(plat(P.journal.envoyer), [[phrase]], 'une seule phrase, celle du choix');
    assert.deepEqual(P.journal.api.map(([c, corps]) => [c, corps.message]), [['discuter', phrase]], 'par POST /api/discuter');
    assert.ok(P.liste.hidden, 'refermée'); assert.equal(P.bouton.attrs['aria-expanded'], 'false');
    assert.equal(actif, P.bouton, 'le focus revient sur le bouton');
  }
  // Re-cliquer sur le bouton referme la liste.
  const P = page(); P.bouton.onclick(); P.bouton.onclick();
  assert.ok(P.liste.hidden); assert.equal(P.journal.envoyer.length, 0);
});

test('modes : ce que tu étais en train d’écrire est gardé ; un fichier en attente bloque le changement', async () => {
  const P = page({ saisie: 'ma question pas finie' });
  P.bouton.onclick(); await P.choix('Apprendre').onclick();
  assert.deepEqual(plat(P.journal.envoyer), [['mode apprendre']]);
  assert.equal(P.saisie.value, 'ma question pas finie');
  const Q = page({ jointes: [{ id: 'f1' }] });
  Q.bouton.onclick(); const parti = await Q.choix('Réviser').onclick();
  assert.equal(parti, false); assert.equal(Q.journal.envoyer.length, 0, 'le fichier ne part pas avec « mode réviser »');
  assert.equal(Q.journal.dire[0][0], 'Envoie d’abord ton fichier, puis choisis le mode.');
  assert.ok(Q.liste.hidden);
});

test('modes : au clavier → Échap ferme, flèches pour se déplacer, clic à côté ferme', () => {
  const P = page();
  P.bouton.onclick();
  assert.equal(P.touche(P.liste, 'ArrowDown'), true); assert.equal(actif, P.choix('Apprendre'));
  P.touche(P.liste, 'ArrowDown'); P.touche(P.liste, 'ArrowDown'); assert.equal(actif, P.choix('Rechercher'));
  P.touche(P.liste, 'ArrowDown'); assert.equal(actif, P.choix('Normal'), 'on revient au début');
  P.touche(P.liste, 'ArrowUp'); assert.equal(actif, P.choix('Rechercher'), 'et à la fin');
  assert.equal(P.touche(P.liste, 'Escape'), true);
  assert.ok(P.liste.hidden); assert.equal(P.bouton.attrs['aria-expanded'], 'false'); assert.equal(actif, P.bouton);
  assert.equal(P.journal.envoyer.length, 0, 'rien n’est envoyé');
  // Échap depuis le bouton.
  P.bouton.onclick(); P.bouton.focus(); P.touche(P.bouton, 'Escape'); assert.ok(P.liste.hidden);
  // Un clic dans la liste ou sur le bouton ne la ferme pas ; un clic ailleurs, si.
  P.bouton.onclick(); P.clicDehors(P.choix('Réviser').children[0]); assert.ok(!P.liste.hidden);
  P.clicDehors(P.bouton); assert.ok(!P.liste.hidden);
  P.clicDehors(P.autre); assert.ok(P.liste.hidden); assert.equal(P.bouton.attrs['aria-expanded'], 'false');
});

test('modes : branchements dans envoyer(), ouvrirSession() et nouvelleSession()', () => {
  const env = entre('async function envoyer(', '/* ================= SESSIONS DE DISCUSSION');
  assert.ok(env.includes('if(parti)reglerMode(r.mode);'), 'seulement quand le moteur a répondu');
  assert.ok(entre('async function ouvrirSession(', 'async function nouvelleSession(').includes('reglerMode(s.conversation?.mode);'));
  assert.ok(entre('async function nouvelleSession(', 'function afficherSessionsTrouvees(').includes('reglerMode(null);'));
});

test('popup : la pastille du mode, avec textContent, rien en mode normal ou inconnu', () => {
  const ctx = vm.createContext({ document: { createElement: t => new Noeud(t) }, Object, String });
  const l = debut => { const i = popupJs.indexOf(debut); assert.ok(i >= 0, debut); return popupJs.slice(i, popupJs.indexOf('\n', i)); };
  vm.runInContext([l('const el = '), l('const NOMS_MODES = '), l('const blocMode = '), 'globalThis.blocMode = blocMode;'].join('\n'), ctx);
  for (const [m, t] of [['apprendre', 'Mode apprendre'], ['reviser', 'Mode réviser'], ['rechercher', 'Mode rechercher']]) {
    const p = ctx.blocMode(m); assert.equal(p.textContent, t); assert.equal(p.className, 'mode-leo');
  }
  for (const m of [undefined, null, '', 'constructor', 'toString', '<b>']) assert.equal(ctx.blocMode(m), '', `rien pour ${String(m)}`);
  assert.ok(popupJs.includes('const reponse = r => [blocMode(r.mode), '), 'affichée en haut de la réponse');
  const page = lire('extension/popup.html');
  const regle = page.slice(page.indexOf('.mode-leo{'), page.indexOf('}', page.indexOf('.mode-leo{')));
  assert.ok(regle.includes('#e8f3ec') && regle.includes('#26683f'), 'vert naturel');
});
