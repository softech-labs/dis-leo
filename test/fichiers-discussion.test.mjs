// Séance « Léo collègue », étape 3 : les fichiers de chaque discussion.
// Un bouton « Fichiers » dans l'en-tête ouvre à droite le panneau « Fichiers de cette discussion » (recherche, rangés par catégorie,
// épinglés en tête ; Ouvrir, Renommer, Épingler, Télécharger, Mettre dans un projet, Supprimer avec Annuler).
// On lit public/tableau.html et on EXÉCUTE le vrai bloc dans node:vm avec un petit faux DOM.
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { fileURLToPath } from 'node:url';
import vm from 'node:vm';

const html = readFileSync(fileURLToPath(new URL('../public/tableau.html', import.meta.url)), 'utf8');
const entre = (a, b) => { const i = html.indexOf(a); assert.ok(i >= 0, `repère manquant : ${a}`); const j = html.indexOf(b, i); assert.ok(j > i, `fin manquante : ${b}`); return html.slice(i, j); };
const bloc = entre('/* ---- Léo collègue étape 3 : fichiers de la discussion ---- */', '/* ---- fin Léo collègue étape 3 ---- */');
const css = entre('/* Léo collègue étape 3 : fichiers de la discussion */', '/* fin Léo collègue étape 3 */');
const PANNEAU = entre('<aside class="fichiers-panneau" id="fichiers"', '</aside>');
const BARRE = entre('<div class="barre-fil">', '<section class="bienvenue"');
const plat = x => JSON.parse(JSON.stringify(x));

// ---------- Faux DOM ----------
class Noeud {
  constructor(tag) { this.tag = tag; this.children = []; this.parent = null; this.dataset = {}; this.attrs = {}; this.hidden = false; this._texte = ''; this._cls = new Set(); this.value = ''; this.focusé = 0; }
  get classList() { const s = this._cls; return { add: c => s.add(c), remove: c => s.delete(c), contains: c => s.has(c), toggle: (c, oui) => { if (oui ?? !s.has(c)) s.add(c); else s.delete(c); } }; }
  setAttribute(k, v) { if (k === 'class') this._cls = new Set(String(v).split(/\s+/).filter(Boolean)); else this.attrs[k] = String(v); }
  getAttribute(k) { return k in this.attrs ? this.attrs[k] : null; }
  removeAttribute(k) { delete this.attrs[k]; }
  _prendre(x) { if (typeof x === 'string') { const t = new Noeud('#t'); t._texte = x; return t; } if (x.parent) x.remove(); return x; }
  append(...k) { for (let x of k) { if (x == null || x === '') continue; x = this._prendre(x); x.parent = this; this.children.push(x); } }
  prepend(x) { x = this._prendre(x); x.parent = this; this.children.unshift(x); }
  replaceChildren(...k) { for (const c of this.children) c.parent = null; this.children = []; this.append(...k); }
  appendChild(x) { this.append(x); return x; }
  remove() { if (this.parent) this.parent.children = this.parent.children.filter(c => c !== this); this.parent = null; }
  set textContent(t) { this.children = []; this._texte = String(t); }
  get textContent() { return this._texte + this.children.map(c => c.textContent).join(''); }
  tous() { const o = []; const f = n => { for (const c of n.children) { o.push(c); f(c); } }; f(this); return o; }
  querySelectorAll(sel) { const c = sel.replace(/^\./, ''); return this.tous().filter(n => n._cls.has(c)); }
  querySelector(sel) { return this.querySelectorAll(sel)[0] || null; }
  boutons() { return this.tous().filter(n => n.tag === 'button'); }
  bouton(t) { const b = this.boutons().find(x => x.textContent === t); assert.ok(b, `bouton « ${t} » absent`); return b; }
  focus() { this.focusé++; }
  select() {}
  click() { this.cliqué = (this.cliqué || 0) + 1; }
}

// Une fonction de la page, lue telle quelle (accolades équilibrées), pour l'exécuter avec le bloc.
function fonction(nom) {
  const i = html.indexOf(`function ${nom}(`); assert.ok(i >= 0, `fonction manquante : ${nom}`);
  const debut = html.slice(i - 6, i) === 'async ' ? i - 6 : i;
  let j = html.indexOf('{', html.indexOf(')', i)), n = 0;
  for (; j < html.length; j++) { if (html[j] === '{') n++; else if (html[j] === '}' && --n === 0) break; }
  return html.slice(debut, j + 1);
}

function page({ reponses = {}, session = 's1', fetchRep, extra = '' } = {}) {
  const ids = {}, $ = s => (ids[s] ||= new Noeud('div')), appels = [], fetchs = [], ouverts = [], minuteries = [], ecouteurs = {}, observateurs = [], dits = [];
  for (const id of ['#fichiers', '#bFichiers', '#visionneuse', '#vFichiers', '#compteFichiers', '#fToast', '#fPied']) $(id).hidden = true;
  const body = new Noeud('body');
  const ctx = {
    $, SESSION: session, fil: new Noeud('div'), JETON: 'j3t0n', String, Number, Array, Object, Math, Date, isNaN, Promise, JSON, encodeURIComponent, decodeURIComponent, Error,
    document: { body, createElement: t => new Noeud(t) },
    el(t, a = {}, ...e) { const n = new Noeud(t); for (const [k, v] of Object.entries(a)) k.startsWith('on') ? (n[k] = v) : n.setAttribute(k, v); n.append(...e.filter(x => x !== '' && x != null)); return n; },
    api: async (c, b) => { appels.push([c, b]); const k = Object.keys(reponses).find(x => c.startsWith(x)); const r = typeof reponses[k] === 'function' ? reponses[k](c, b) : reponses[k]; if (r instanceof Error) throw r; return r; },
    fetch: async (u, o) => { fetchs.push([u, o]); return fetchRep ? fetchRep(u) : { ok: true, headers: { get: () => null }, blob: async () => ({ taille: 3 }) }; },
    URL: { createObjectURL: () => 'blob:x', revokeObjectURL() {} },
    ouvrirArtefact: (...a) => ouverts.push(a), placerLion() {},
    MutationObserver: class { constructor(f) { this.f = f; this.cibles = []; observateurs.push(this); } observe(n, o) { this.cibles.push([n, o]); } },
    ART: null, ART_V: 0, dire: (...a) => dits.push(a), garder() {}, reglerMode() {}, fermerTiroir() {}, afficherMessage() {}, montrerArtefact() {},
    setTimeout: (f, ms) => (minuteries.push([f, ms]), minuteries.length), clearTimeout() {},
    addEventListener: (t, f) => { ecouteurs[t] = f; },
  };
  vm.createContext(ctx);
  vm.runInContext(bloc + '\n' + extra + '\nthis.F={FICH,rangerFichiers,dateRelative,datePartLe,chargerFichiers,majFichiers,ouvrirFichiers,fermerFichiers,chercherFichiers,rendreFichiers,carteArtefact,nomTelechargement,telechargerFichier,ouvrirCorbeille,majDocOuvert};', ctx);
  return { F: ctx.F, $, appels, fetchs, ouverts, minuteries, ecouteurs, observateurs, dits, ctx, body };
}
const attendre = () => new Promise(r => setImmediate(r));
const F1 = () => ({
  fichiers: [
    { id: 'a1', titre: 'Plan de lancement', type: 'md', categorie: 'document', versions: 3, cree: '2026-12-24T08:00:00Z', modifie: '2026-12-24T09:00:00Z', lien: 'modifie', epingle: false, apercu: 'Le plan' },
    { id: 'a2', titre: 'Page d’accueil', type: 'html', categorie: 'page', versions: 1, cree: '2026-12-24T07:00:00Z', modifie: '2026-12-24T07:00:00Z', lien: 'cree', epingle: false },
    { id: 'a3', titre: 'Budget', type: 'md', categorie: 'tableau', versions: 2, modifie: '2026-12-23T10:00:00Z', lien: 'cree', epingle: true },
    { id: 'a4', titre: 'Rapport ancien', type: 'md', categorie: 'document', versions: 1, modifie: '2026-12-20T10:00:00Z', lien: 'cree' },
  ],
  compte: 4,
});

// ---------- Ce qu'on voit dans la page ----------
test('fichiers : le bouton est dans l’en-tête, caché au départ, avec son compteur ; le panneau a recherche, liste et message', () => {
  assert.ok(BARRE.includes('<button id="bFichiers" class="b-fichiers" type="button"') && BARRE.includes('aria-controls="fichiers" hidden>'), 'bouton caché tant que la route n’a pas répondu');
  assert.ok(BARRE.includes('<span class="f-compte" id="compteFichiers" hidden></span>'), 'petit compteur');
  assert.ok(PANNEAU.includes('Fichiers de cette discussion') && PANNEAU.includes('placeholder="Chercher dans les fichiers"'));
  assert.ok(PANNEAU.includes('id="fFermer">Fermer</button>'), 'un vrai bouton Fermer (feuille plein écran sur téléphone)');
  assert.ok(PANNEAU.includes('id="fToast" role="status" hidden'));
  assert.ok(html.indexOf('<aside class="visionneuse"') < html.indexOf('<aside class="fichiers-panneau"'), 'hors de la page : la saisie n’est jamais dessous');
  assert.ok(/\.fichiers-panneau\{position:fixed;top:14px;bottom:14px;right:14px;width:var\(--doc-l\)/.test(css), 'même place que la visionneuse');
  assert.ok(css.includes('@media (max-width:900px){.fichiers-panneau{inset:0;width:auto'), 'téléphone : plein écran');
  assert.ok(css.includes('@media (prefers-reduced-motion:reduce){.fichiers-panneau{animation:none}}'));
  for (const zone of [bloc, css, PANNEAU]) {
    assert.ok(!/#(7c3aed|8b5cf6|a855f7|9333ea|6d28d9|ffeb3b|ffff00|facc15|fde047|ffd54a)/i.test(zone), 'ni violet ni jaune vif');
    assert.ok(!/\b(purple|violet|yellow|magenta|fuchsia|gold)\b/i.test(zone), 'pas de couleur nommée interdite');
  }
});

test('fichiers : aucune écriture HTML brute, le jeton ne va jamais dans une adresse', () => {
  for (const x of ['innerHTML', 'insertAdjacentHTML', 'outerHTML', 'eval(', 'document.write', 'confirm(', 'prompt(']) assert.ok(!bloc.includes(x), `interdit : ${x}`);
  assert.ok(!/[?&]j=/.test(bloc), 'téléchargement : jeton dans l’en-tête x-mandat');
});

test('fichiers : branchements de la puce et de la réponse avec fichier', () => {
  // Ces deux lignes vivent au milieu de envoyer() / afficherReponse() : on vérifie qu'elles sont bien là.
  assert.ok(html.includes("else if(x==='Voir les fichiers')ouvrirFichiers();else envoyer(x)"), 'la puce « Voir les fichiers » ouvre le panneau');
  assert.ok(html.includes("if(r.artefact){carteArtefact(r.artefact);ouvrirArtefact(r.artefact.id);if(typeof majFichiers==='function')majFichiers()}"), 'mise à jour après r.artefact');
  assert.equal((html.match(/function carteArtefact\(/g) || []).length, 1, 'une seule carteArtefact');
});

test('fichiers : ouvrir une discussion (vraie ouvrirSession) relit ses fichiers et met le panneau à jour', async () => {
  const P = page({ extra: fonction('ouvrirSession') + '\n' + fonction('nouvelleSession') + '\nthis.ouvrirSession=ouvrirSession;',
    reponses: { 'sessions/s2': { id: 's2', titre: 'Mon site', messages: [{ qui: 'moi', texte: 'salut' }] }, artefacts: c => (c.includes('s2') ? F1() : { fichiers: [], compte: 0 }) } });
  await P.F.majFichiers(); P.F.ouvrirFichiers(); await attendre();
  assert.equal(P.$('#compteFichiers').hidden, true);
  await P.ctx.ouvrirSession('s2'); await attendre();
  assert.equal(P.ctx.SESSION, 's2');
  assert.ok(P.appels.some(a => a[0] === 'artefacts?session=s2'), 'la liste de la discussion ouverte est lue');
  assert.equal(P.$('#compteFichiers').textContent, '4');
  assert.equal(P.$('#fListe').querySelectorAll('.f-ligne').length, 4, 'le panneau ouvert montre les fichiers de s2');
});

test('fichiers : nouvelle discussion (vraie nouvelleSession) → plus de discussion, le bouton Fichiers se cache', async () => {
  const P = page({ extra: fonction('nouvelleSession') + '\nthis.nouvelleSession=nouvelleSession;', reponses: { artefacts: F1() } });
  await P.F.majFichiers();
  assert.equal(P.$('#bFichiers').hidden, false);
  P.F.ouvrirFichiers(); await attendre();
  await P.ctx.nouvelleSession(false); await attendre();
  assert.equal(P.ctx.SESSION, null);
  assert.equal(P.$('#bFichiers').hidden, true, 'pas de discussion : pas de bouton');
  assert.equal(P.$('#fichiers').hidden, true, 'le panneau se ferme avec');
  assert.deepEqual(plat(P.F.FICH.liste), []);
});

test('fichiers : la visionneuse (vraie ouvrirArtefact) range le panneau et propose « ‹ Fichiers » seulement depuis le panneau', async () => {
  const P = page({ extra: fonction('ouvrirArtefact') + '\nthis.ouvrirArtefact=ouvrirArtefact;', reponses: { 'artefacts/a1': { id: 'a1', titre: 'Plan', type: 'md', versions: [{ contenu: 'x' }, { contenu: 'y' }] }, artefacts: F1() } });
  await P.F.majFichiers(); P.F.ouvrirFichiers(); await attendre();
  await P.ctx.ouvrirArtefact('a1', undefined, true);
  assert.equal(P.$('#fichiers').hidden, true); assert.equal(P.$('#vFichiers').hidden, false);
  assert.equal(P.ctx.ART_V, 2, 'la dernière version');
  await P.ctx.ouvrirArtefact('a1');
  assert.equal(P.$('#vFichiers').hidden, true, 'ouverte depuis le fil : pas de retour aux fichiers');
});

// ---------- Le vrai bloc, exécuté ----------
test('fichiers : épinglés en tête, puis Documents, Pages, Tableaux, Code, Animations ; le plus récent d’abord', () => {
  const { F } = page();
  const g = F.rangerFichiers([...F1().fichiers, { id: 'a5', titre: 'script', type: 'md', categorie: 'code' }, { id: 'a6', titre: 'Intro', categorie: 'animation' }, { id: 'a7', titre: 'Sans catégorie', type: 'html' }, null, { titre: 'sans id' }]);
  assert.deepEqual(plat(g.map(x => x.nom)), ['Épinglés', 'Documents', 'Pages', 'Code', 'Animations']);
  assert.deepEqual(plat(g[0].fichiers.map(f => f.id)), ['a3'], 'le tableau épinglé monte en tête, pas dans Tableaux');
  assert.deepEqual(plat(g[1].fichiers.map(f => f.id)), ['a1', 'a4'], 'le plus récent en haut');
  assert.deepEqual(plat(g[2].fichiers.map(f => f.id)), ['a2', 'a7'], 'un HTML sans catégorie va dans Pages');
  assert.deepEqual(plat(F.rangerFichiers('pas une liste')), []);
});

test('fichiers : dates relatives simples', () => {
  const { F } = page(), m = Date.parse('2026-12-24T12:00:00');
  assert.equal(F.dateRelative('2026-12-24T11:59:40', m), 'à l’instant');
  assert.equal(F.dateRelative('2026-12-24T11:55:00', m), 'il y a 5 min');
  assert.equal(F.dateRelative('2026-12-24T09:00:00', m), 'il y a 3 h');
  assert.equal(F.dateRelative('2026-12-23T09:00:00', m), 'hier');
  assert.match(F.dateRelative('2026-12-12T09:00:00', m), /^le 12 déc/);
  assert.equal(F.dateRelative('n’importe quoi', m), '');
});

test('fichiers : le panneau liste les fichiers de la discussion, avec la bonne ligne et les bons boutons', async () => {
  const P = page({ reponses: { artefacts: F1() } });
  await P.F.majFichiers();
  assert.deepEqual(P.appels[0], ['artefacts?session=s1', undefined]);
  assert.equal(P.$('#bFichiers').hidden, false, 'la route répond : le bouton apparaît');
  assert.equal(P.$('#compteFichiers').textContent, '4'); assert.equal(P.$('#compteFichiers').hidden, false);
  P.F.ouvrirFichiers(); await attendre();
  assert.equal(P.$('#fichiers').hidden, false); assert.equal(P.$('#visionneuse').hidden, true, 'même place : la visionneuse se range');
  assert.equal(P.$('#bFichiers').getAttribute('aria-expanded'), 'true');
  const groupes = P.$('#fListe').children;
  assert.deepEqual(groupes.map(g => g.getAttribute('aria-label')), ['Épinglés', 'Documents', 'Pages']);
  const l1 = groupes[1].querySelector('.f-ligne');
  assert.equal(l1.dataset.id, 'a1');
  assert.match(l1.querySelector('.f-meta').textContent, /^Modifié ici · 3 versions · /);
  assert.match(groupes[2].querySelector('.f-meta').textContent, /^Créé ici · 1 version · /);
  assert.deepEqual(l1.querySelector('.f-actions').boutons().map(b => b.textContent), ['Ouvrir', 'Renommer', 'Épingler', 'Télécharger', 'Mettre dans un projet', 'Supprimer', 'Garder']);
  assert.match(P.$('#fSous').textContent, /^4 fichiers créés ou modifiés ici$/);
  l1.bouton('Ouvrir').onclick();
  assert.deepEqual(plat(P.ouverts.at(-1)), ['a1', null, true], 'Ouvrir → la visionneuse existante (versions gardées), depuis le panneau');
  assert.equal(P.$('#fichiers').hidden, true, 'le panneau laisse la place à la visionneuse');
});

test('fichiers : les titres et aperçus du serveur restent du texte', async () => {
  const P = page({ reponses: { artefacts: { fichiers: [{ id: 'x', titre: '<img src=x onerror=alert(1)>', categorie: 'document' }], compte: 1 } } });
  await P.F.majFichiers(); P.F.ouvrirFichiers(); await attendre();
  const t = P.$('#fListe').querySelector('.f-titre');
  assert.equal(t.textContent, '<img src=x onerror=alert(1)>', 'affiché tel quel, jamais interprété');
  assert.ok(!P.$('#fListe').tous().some(n => n.tag === 'img'));
});

test('fichiers : état vide, et recherche qui appelle l’API avec q', async () => {
  const P = page({ reponses: { artefacts: (c) => (c.includes('&q=') ? { fichiers: [], compte: 0 } : { fichiers: [], compte: 0 }) } });
  await P.F.majFichiers(); P.F.ouvrirFichiers(); await attendre();
  assert.equal(P.$('#fListe').textContent, 'Rien encore. Demande à Léo un plan, un rapport ou une page : ils apparaîtront ici.');
  assert.equal(P.$('#bFichiers').hidden, false, 'route présente, même vide');
  assert.equal(P.$('#compteFichiers').hidden, true, 'pas de compteur à zéro');
  await P.F.chercherFichiers('  budget été ');
  assert.equal(P.appels.at(-1)[0], 'artefacts?session=s1&q=budget%20%C3%A9t%C3%A9');
  assert.equal(P.$('#fListe').textContent, 'Aucun fichier ne parle de « budget été ».');
  // la frappe dans le champ attend un peu, puis cherche
  P.$('#fChercher').oninput({ target: { value: 'plan' } });
  const [f, ms] = P.minuteries.at(-1); assert.equal(ms, 220); await f();
  assert.equal(P.appels.at(-1)[0], 'artefacts?session=s1&q=plan');
});

test('fichiers : route absente (ancien Léo) ou pas de discussion → bouton caché, rien d’inventé', async () => {
  for (const r of [new Error('404'), { erreur: 'Route inconnue' }, { fichiers: 'non' }, null]) {
    const P = page({ reponses: { artefacts: r } });
    await P.F.majFichiers();
    assert.equal(P.$('#bFichiers').hidden, true);
    assert.equal(P.F.FICH.route, false);
  }
  const Q = page({ session: null, reponses: { artefacts: F1() } });
  await Q.F.majFichiers();
  assert.equal(Q.appels.length, 0, 'pas de discussion : aucune lecture');
  assert.equal(Q.$('#bFichiers').hidden, true);
});

test('fichiers : changer de discussion relit la liste, vide la recherche, et ignore une vieille réponse', async () => {
  let lent;
  const P = page({ reponses: { artefacts: (c) => (c.includes('s1') ? new Promise(r => { lent = r; }) : { fichiers: [{ id: 'b', titre: 'Autre', categorie: 'page' }], compte: 1 }) } });
  const premiere = P.F.majFichiers();
  P.$('#fChercher').value = 'vieux'; P.F.FICH.q = 'vieux';
  P.ctx.SESSION = 's2'; await P.F.majFichiers();
  lent(F1()); await premiere;
  assert.deepEqual(P.F.FICH.liste.map(f => f.id), ['b'], 'la réponse de s1 arrivée en retard ne remplace pas s2');
  assert.equal(P.$('#fChercher').value, '');
  assert.equal(P.$('#compteFichiers').textContent, '1');
});

test('fichiers : mise à jour après une réponse qui crée un fichier (panneau ouvert)', async () => {
  let donnees = { fichiers: [], compte: 0 };
  const P = page({ reponses: { artefacts: () => donnees } });
  await P.F.majFichiers(); P.F.ouvrirFichiers(); await attendre();
  donnees = F1(); await P.F.majFichiers(); // ce que fait envoyer() quand r.artefact arrive
  assert.equal(P.$('#compteFichiers').textContent, '4');
  assert.equal(P.$('#fListe').querySelectorAll('.f-ligne').length, 4, 'le panneau ouvert se redessine');
});

test('fichiers : Renommer en place — Entrée envoie le titre tel quel, Échap annule', async () => {
  const P = page({ reponses: { 'artefacts?': F1(), 'artefacts/a1/renommer': { ok: true } } });
  await P.F.majFichiers(); P.F.ouvrirFichiers(); await attendre();
  let ligne = P.$('#fListe').querySelectorAll('.f-ligne').find(l => l.dataset.id === 'a1');
  ligne.bouton('Renommer').onclick();
  let inp = ligne.querySelector('.f-renommer');
  assert.equal(inp.value, 'Plan de lancement'); assert.ok(inp.focusé, 'le champ prend la main');
  assert.equal(ligne.querySelector('.f-titre').hidden, true);
  let stop = 0; inp.onkeydown({ key: 'Escape', preventDefault() {}, stopPropagation() { stop++; } });
  assert.equal(ligne.querySelector('.f-renommer'), null, 'Échap : champ retiré');
  assert.equal(ligne.querySelector('.f-titre').hidden, false); assert.equal(stop, 1, 'Échap ne ferme pas le panneau');
  assert.ok(!P.appels.some(a => a[0].includes('renommer')), 'Échap : rien envoyé');
  ligne.bouton('Renommer').onclick();
  inp = ligne.querySelector('.f-renommer'); inp.value = '  Plan <v2> ';
  inp.onkeydown({ key: 'Enter', preventDefault() {} }); await attendre();
  const r = P.appels.find(a => a[0] === 'artefacts/a1/renommer');
  assert.deepEqual(plat(r[1]), { titre: '  Plan <v2> ' }, 'envoyé tel quel : le serveur nettoie');
  assert.ok(P.appels.at(-1)[0].startsWith('artefacts?session=s1'), 'la liste est relue');
  // titre vide → rien envoyé
  ligne = P.$('#fListe').querySelectorAll('.f-ligne').find(l => l.dataset.id === 'a1');
  ligne.bouton('Renommer').onclick(); inp = ligne.querySelector('.f-renommer'); inp.value = '   ';
  const n = P.appels.length; inp.onkeydown({ key: 'Enter', preventDefault() {} });
  assert.equal(P.appels.length, n);
});

test('fichiers : Épingler, puis erreur montrée dans la ligne', async () => {
  let rep = { ok: true };
  const P = page({ reponses: { 'artefacts?': F1(), 'artefacts/a1/epingler': () => rep } });
  await P.F.majFichiers(); P.F.ouvrirFichiers(); await attendre();
  let ligne = P.$('#fListe').querySelectorAll('.f-ligne').find(l => l.dataset.id === 'a1');
  assert.equal(ligne.bouton('Épingler').getAttribute('aria-pressed'), 'false');
  await ligne.bouton('Épingler').onclick();
  assert.deepEqual(plat(P.appels.find(a => a[0] === 'artefacts/a1/epingler')[1]), { epingle: true });
  rep = { erreur: 'Fichier introuvable.' };
  ligne = P.$('#fListe').querySelectorAll('.f-ligne').find(l => l.dataset.id === 'a1');
  await ligne.bouton('Épingler').onclick();
  assert.equal(ligne.querySelector('.f-msg').textContent, 'Pas fait : Fichier introuvable.');
});

test('fichiers : Supprimer demande « Oui, supprimer / Garder », puis « Annuler » pendant 8 s appelle restaurer', async () => {
  const P = page({ reponses: { 'artefacts?': F1(), 'artefacts/a2/supprimer': { ok: true }, 'artefacts/a2/restaurer': { ok: true } } });
  await P.F.majFichiers(); P.F.ouvrirFichiers(); await attendre();
  const ligne = P.$('#fListe').querySelectorAll('.f-ligne').find(l => l.dataset.id === 'a2');
  const sup = ligne.bouton('Supprimer'), garder = ligne.bouton('Garder');
  assert.equal(garder.hidden, true);
  sup.onclick();
  assert.equal(sup.textContent, 'Oui, supprimer'); assert.equal(garder.hidden, false);
  assert.ok(!P.appels.some(a => a[0].includes('supprimer')), '1er clic : rien n’est supprimé');
  garder.onclick();
  assert.equal(sup.textContent, 'Supprimer', '« Garder » annule');
  sup.onclick(); sup.onclick(); await attendre(); await attendre();
  assert.deepEqual(plat(P.appels.find(a => a[0] === 'artefacts/a2/supprimer')[1]), { confirme: true }, 'le serveur exige confirme:true');
  const t = P.$('#fToast');
  assert.equal(t.hidden, false); assert.match(t.textContent, /^Fichier mis à la corbeilleAnnuler$/);
  assert.ok(P.minuteries.some(([, ms]) => ms === 8000), 'le message reste 8 s');
  await t.bouton('Annuler').onclick();
  assert.deepEqual(plat(P.appels.find(a => a[0] === 'artefacts/a2/restaurer')), ['artefacts/a2/restaurer', {}]);
  assert.equal(t.hidden, true);
  assert.ok(P.appels.at(-1)[0].startsWith('artefacts?session=s1'), 'la liste est relue après Annuler');
});

test('fichiers : Télécharger passe par /telecharger avec le jeton dans l’en-tête', async () => {
  const P = page({ reponses: { 'artefacts?': F1() } });
  await P.F.majFichiers(); P.F.ouvrirFichiers(); await attendre();
  const ligne = P.$('#fListe').querySelectorAll('.f-ligne').find(l => l.dataset.id === 'a2');
  await ligne.bouton('Télécharger').onclick(); await attendre();
  const [u, o] = P.fetchs.at(-1);
  assert.equal(u, '/api/artefacts/a2/telecharger');
  assert.deepEqual(plat(o), { headers: { 'x-mandat': 'j3t0n' } });
  const a = P.body.tous().find(n => n.tag === 'a');
  assert.equal(a, undefined, 'le lien temporaire est retiré après le clic');
  assert.equal(P.F.nomTelechargement({ titre: 'Page d’accueil', type: 'html' }), 'Page d’accueil.html');
  assert.equal(P.F.nomTelechargement({ titre: 'a/b:c*?', type: 'md' }), 'a b c.md');
  assert.equal(P.F.nomTelechargement({ titre: 'x' }, "attachment; filename*=UTF-8''Plan%20%C3%A9t%C3%A9.md"), 'Plan été.md', 'le nom donné par le serveur d’abord');
  const Q = page({ fetchRep: () => ({ ok: false }) });
  const msg = new Noeud('small');
  assert.equal(await Q.F.telechargerFichier({ id: 'z', titre: 'z' }, msg), false);
  assert.equal(msg.textContent, 'Pas fait : le téléchargement n’a pas marché.');
});

test('fichiers : Mettre dans un projet propose tes projets (GET /api/projets), puis l’envoie', async () => {
  const P = page({ reponses: { 'artefacts?': F1(), projets: [{ id: 'p1', nom: 'Dis Léo' }, { id: 'p2', nom: '<i>Client</i>' }], 'artefacts/a1/projet': { ok: true } } });
  await P.F.majFichiers(); P.F.ouvrirFichiers(); await attendre();
  const ligne = P.$('#fListe').querySelectorAll('.f-ligne').find(l => l.dataset.id === 'a1');
  const bouton = ligne.bouton('Mettre dans un projet');
  await bouton.onclick();
  assert.equal(bouton.getAttribute('aria-expanded'), 'true');
  const z = ligne.querySelector('.f-projets');
  assert.deepEqual(z.boutons().map(b => b.textContent), ['Dis Léo', '<i>Client</i>']);
  await z.bouton('Dis Léo').onclick(); await attendre();
  assert.deepEqual(plat(P.appels.find(a => a[0] === 'artefacts/a1/projet')[1]), { projet: 'p1' });
  assert.equal(P.appels.filter(a => a[0] === 'projets').length, 1);
  const meta = P.$('#fListe').querySelectorAll('.f-ligne').find(l => l.dataset.id === 'a1').querySelector('.f-meta');
  assert.doesNotMatch(meta.textContent, /Projet/, 'le serveur n’a pas encore rangé le fichier dans la réponse de test');
});

test('fichiers : Fermer, Échap, et le bouton de l’en-tête bascule le panneau', async () => {
  const P = page({ reponses: { artefacts: F1() } });
  await P.F.majFichiers();
  P.$('#bFichiers').onclick(); await attendre();
  assert.equal(P.$('#fichiers').hidden, false);
  P.$('#bFichiers').onclick();
  assert.equal(P.$('#fichiers').hidden, true); assert.equal(P.$('#bFichiers').getAttribute('aria-expanded'), 'false');
  P.F.ouvrirFichiers(); P.$('#fFermer').onclick();
  assert.equal(P.$('#fichiers').hidden, true);
  P.F.ouvrirFichiers(); P.ecouteurs.keydown({ key: 'Escape', defaultPrevented: false });
  assert.equal(P.$('#fichiers').hidden, true);
  P.F.ouvrirFichiers(); P.$('#vFichiers').hidden = false; P.$('#vFichiers').onclick();
  assert.equal(P.$('#vFichiers').hidden, true); assert.equal(P.$('#fichiers').hidden, false, '« ‹ Fichiers » de la visionneuse ramène au panneau');
});

test('carte d’artéfact : badge « v2 » quand une nouvelle version arrive, bouton Ouvrir, l’ancienne carte pâlit', () => {
  const P = page();
  const c1 = P.F.carteArtefact({ id: 'a1', titre: 'Plan', type: 'md', versions: 1, apercu: 'Début' });
  assert.equal(c1.querySelector('.ca-version'), null, 'v1 : pas de badge');
  const c2 = P.F.carteArtefact({ id: 'a1', titre: 'Plan', type: 'md', versions: 2, apercu: '<b>gras</b>' });
  assert.equal(c2.querySelector('.ca-version').textContent, 'v2');
  assert.ok(c1.classList.contains('ancienne') && !c2.classList.contains('ancienne'));
  assert.equal(c2.tous().find(n => n.tag === 'small').textContent, '<b>gras</b>', 'aperçu en texte');
  let stop = 0; c2.querySelector('.ca-ouvrir').onclick({ stopPropagation() { stop++; } });
  assert.deepEqual(plat(P.ouverts.at(-1)), ['a1']); assert.equal(stop, 1);
  c2.onclick(); assert.equal(P.ouverts.length, 2, 'toute la carte reste cliquable à la souris');
  assert.equal(P.ctx.fil.children.length, 2);
});

// ---------- Corrections du testeur et du relecteur ----------
test('projets : la liste est relue à chaque ouverture du choix (un projet créé entre-temps apparaît)', async () => {
  let projets = [{ id: 'p1', nom: 'Dis Léo' }];
  const P = page({ reponses: { 'artefacts?': F1(), projets: () => projets } });
  await P.F.majFichiers(); P.F.ouvrirFichiers(); await attendre();
  const ligne = () => P.$('#fListe').querySelectorAll('.f-ligne').find(l => l.dataset.id === 'a1');
  const bouton = ligne().bouton('Mettre dans un projet');
  await bouton.onclick();
  assert.deepEqual(ligne().querySelector('.f-projets').boutons().map(b => b.textContent), ['Dis Léo']);
  await bouton.onclick(); // referme
  projets = [{ id: 'p1', nom: 'Dis Léo' }, { id: 'p2', nom: 'Nouveau client' }];
  await bouton.onclick();
  assert.deepEqual(ligne().querySelector('.f-projets').boutons().map(b => b.textContent), ['Dis Léo', 'Nouveau client']);
  assert.equal(P.appels.filter(a => a[0] === 'projets').length, 2);
});

test('corbeille : le lien « Corbeille (n) » en bas du panneau, la liste avec la date de départ, et « Remettre »', async () => {
  let corbeille = [{ id: 'z1', titre: 'Vieux plan', categorie: 'document', supprime: '2026-12-20T10:00:00Z', partLe: '2027-01-19T10:00:00Z' }];
  const P = page({ reponses: {
    'artefacts?': () => ({ ...F1(), corbeille: corbeille.length }),
    'artefacts/corbeille': () => ({ fichiers: corbeille, compte: corbeille.length }),
    'artefacts/z1/restaurer': () => { corbeille = []; return { ok: true }; },
  } });
  await P.F.majFichiers(); P.F.ouvrirFichiers(); await attendre();
  assert.equal(P.$('#fPied').hidden, false, 'le lien est visible');
  assert.equal(P.$('#fCorbeille').textContent, 'Corbeille (1)');
  await P.$('#fCorbeille').onclick();
  assert.equal(P.appels.find(a => a[0].startsWith('artefacts/corbeille'))[0], 'artefacts/corbeille?session=s1');
  assert.equal(P.$('#fPied').hidden, true, 'dans la corbeille, le lien laisse la place au retour');
  const l = P.$('#fListe').querySelector('.f-ligne');
  assert.equal(l.dataset.id, 'z1');
  assert.equal(l.querySelector('.f-titre').textContent, 'Vieux plan');
  assert.match(l.querySelector('.f-part').textContent, /^Part pour de bon le 19 janvier$/);
  await l.bouton('Remettre').onclick();
  assert.ok(P.appels.some(a => a[0] === 'artefacts/z1/restaurer'));
  assert.equal(P.$('#fListe').textContent, '‹ Retour aux fichiersLa corbeille est vide.');
  P.$('#fListe').bouton('‹ Retour aux fichiers').onclick();
  assert.equal(P.$('#fListe').querySelectorAll('.f-ligne').length, 4, 'retour aux fichiers');
  assert.equal(P.$('#fPied').hidden, true, 'corbeille vide : pas de lien');
  // date calculée quand le serveur ne la donne pas
  assert.equal(P.F.datePartLe({ supprime: '2026-12-01T10:00:00Z' }, Date.parse('2026-12-02T10:00:00Z')), 'Part pour de bon le 31 décembre');
  assert.equal(P.F.datePartLe({}), '');
});

test('corbeille : « Pas pu remettre le fichier : regarde dans la corbeille » ouvre vraiment la corbeille', async () => {
  const P = page({ reponses: { 'artefacts?': () => ({ ...F1(), corbeille: 1 }), 'artefacts/a2/supprimer': { ok: true }, 'artefacts/a2/restaurer': { erreur: 'Cet artefact est déjà revenu.' },
    'artefacts/corbeille': { fichiers: [{ id: 'a2', titre: 'Page d’accueil', categorie: 'page', supprime: '2026-12-24T10:00:00Z' }], compte: 1 } } });
  await P.F.majFichiers(); P.F.ouvrirFichiers(); await attendre();
  const ligne = P.$('#fListe').querySelectorAll('.f-ligne').find(l => l.dataset.id === 'a2');
  ligne.bouton('Supprimer').onclick(); ligne.bouton('Oui, supprimer').onclick(); await attendre(); await attendre();
  const t = P.$('#fToast');
  await t.bouton('Annuler').onclick();
  assert.match(t.textContent, /^Pas pu remettre le fichier : regarde dans la corbeille\.Ouvrir la corbeille$/);
  await t.bouton('Ouvrir la corbeille').onclick(); await attendre();
  assert.equal(P.$('#fListe').querySelector('.f-ligne').dataset.id, 'a2', 'le fichier est bien dans la corbeille affichée');
});

test('compteur : pendant une recherche, le bouton garde le total de la discussion (même après une action)', async () => {
  let total = 4;
  const P = page({ reponses: { 'artefacts?': c => (c.includes('&q=') ? { fichiers: [F1().fichiers[0]], compte: 1, total } : { ...F1(), total }), 'artefacts/a1/epingler': () => { total = 3; return { ok: true }; } } });
  await P.F.majFichiers(); P.F.ouvrirFichiers(); await attendre();
  await P.F.chercherFichiers('plan');
  assert.equal(P.$('#compteFichiers').textContent, '4', 'la recherche ne change pas le compteur');
  await P.$('#fListe').querySelector('.f-ligne').bouton('Épingler').onclick();
  assert.equal(P.$('#compteFichiers').textContent, '3', 'après une action, le total relu (pas le nombre trouvé)');
  // ancien serveur sans « total » : le compteur ne prend pas le nombre de la recherche
  const Q = page({ reponses: { 'artefacts?': c => (c.includes('&q=') ? { fichiers: [], compte: 0 } : F1()) } });
  await Q.F.majFichiers(); await Q.F.chercherFichiers('rien');
  assert.equal(Q.$('#compteFichiers').textContent, '4');
});

test('visionneuse : « Télécharger » passe par /telecharger avec la version affichée et le nom du serveur', async () => {
  const P = page({ fetchRep: () => ({ ok: true, headers: { get: () => "attachment; filename=\"Resume-ete.md\"; filename*=UTF-8''R%C3%A9sum%C3%A9%20%C3%A9t%C3%A9.md" }, blob: async () => ({}) }) });
  const telechargements = [];
  P.body.append = function (...k) { for (const x of k) if (x.tag === 'a') telechargements.push(x.getAttribute('download')); Noeud.prototype.append.apply(this, k); };
  P.ctx.ART = { id: 'a1', titre: 'Résumé été', type: 'md', versions: [{ contenu: 'v1' }, { contenu: 'v2' }] }; P.ctx.ART_V = 1;
  await P.$('#vTelecharger').onclick(); await attendre();
  const [u, o] = P.fetchs.at(-1);
  assert.equal(u, '/api/artefacts/a1/telecharger?version=1', 'la version affichée, pas la dernière');
  assert.deepEqual(plat(o), { headers: { 'x-mandat': 'j3t0n' } });
  assert.deepEqual(telechargements, ['Résumé été.md'], 'le vrai titre, accents compris');
  const Q = page({ fetchRep: () => ({ ok: false }) });
  Q.ctx.ART = { id: 'a1', titre: 'x', versions: [{ contenu: 'v1' }] }; Q.ctx.ART_V = 1;
  await Q.$('#vTelecharger').onclick();
  assert.equal(Q.dits.length, 1, 'échec : Léo le dit');
  const R = page(); await R.$('#vTelecharger').onclick(); assert.equal(R.fetchs.length, 0, 'rien d’ouvert : rien à télécharger');
});

test('un seul observateur « doc-ouvert » pour la visionneuse ET le panneau', () => {
  const P = page();
  assert.equal(P.observateurs.length, 1);
  assert.deepEqual(P.observateurs[0].cibles.map(([n]) => n), [P.$('#visionneuse'), P.$('#fichiers')]);
  const doc = () => P.body.classList.contains('doc-ouvert');
  P.$('#visionneuse').hidden = false; P.observateurs[0].f(); assert.ok(doc(), 'visionneuse ouverte');
  P.$('#visionneuse').hidden = true; P.$('#fichiers').hidden = false; P.observateurs[0].f(); assert.ok(doc(), 'panneau ouvert');
  P.$('#fichiers').hidden = true; P.observateurs[0].f(); assert.ok(!doc(), 'les deux fermés');
  assert.equal((html.match(/toggle\('doc-ouvert'/g) || []).length, 1, 'aucun autre observateur dans la page');
});

test('épinglé : le même signe ★ que dans le chat, sans émoji', async () => {
  const P = page({ reponses: { artefacts: F1() } });
  await P.F.majFichiers(); P.F.ouvrirFichiers(); await attendre();
  assert.equal(P.$('#fListe').querySelector('.f-epingle').textContent, '★');
  assert.ok(!/\p{Extended_Pictographic}\uFE0F?/u.test(bloc.replace(/[★▶]/g, '')), 'pas d’émoji dans le bloc');
});
