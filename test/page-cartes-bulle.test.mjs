// Séance 26 : la carte que Léo présente s'affiche DANS la bulle du chat, avec ses boutons.
// On EXÉCUTE le vrai code du bloc Séance 26 (public/tableau.html) et de la popup dans node:vm,
// avec un petit faux DOM et de faux envoyer / api / dire (zéro dépendance).
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { fileURLToPath } from 'node:url';
import vm from 'node:vm';

const lire = f => readFileSync(fileURLToPath(new URL('../' + f, import.meta.url)), 'utf8');
const html = lire('public/tableau.html');
const popupJs = lire('extension/popup.js');
const REPERE = '/* ---- Séance 26 : cartes dans la bulle ---- */';
const FIN = '/* ---- fin Séance 26 cartes ---- */';
const CSS_REPERE = '/* Séance 26 : cartes dans la bulle (couleurs du panneau : lisible en clair comme en sombre) */';
const CSS_FIN = '/* fin Séance 26 : cartes dans la bulle */';
const bloc = html.slice(html.indexOf(REPERE), html.indexOf(FIN) + FIN.length);
const css = html.slice(html.indexOf(CSS_REPERE), html.indexOf(CSS_FIN) + CSS_FIN.length);
const sansCommentaires = t => t.split('\n').filter(l => !l.trim().startsWith('//')).join('\n');
const entre = (a, b) => { const i = html.indexOf(a); assert.ok(i >= 0, a); return html.slice(i, html.indexOf(b, i)); };
const ligne = debut => { const i = html.indexOf(debut); assert.ok(i >= 0, debut); return html.slice(i, html.indexOf('\n', i)); };

// ---------- Un faux DOM minimal ----------
class Noeud {
  constructor(tag) { this.tag = tag; this.children = []; this.parent = null; this.dataset = {}; this._cls = new Set(); this.attrs = {}; this.style = {}; this.textContent = ''; this.disabled = false; }
  get classList() { const s = this._cls; return { add: (...c) => c.forEach(x => s.add(x)), remove: (...c) => c.forEach(x => s.delete(x)), contains: c => s.has(c) }; }
  set className(v) { this._cls = new Set(String(v).split(/\s+/).filter(Boolean)); }
  get className() { return [...this._cls].join(' '); }
  setAttribute(k, v) { if (k === 'class') this.className = v; else this.attrs[k] = String(v); }
  append(...k) { for (let x of k) { if (x == null || x === '') continue; if (typeof x === 'string') { const t = new Noeud('#texte'); t.textContent = x; x = t; } x.remove(); x.parent = this; this.children.push(x); } }
  appendChild(x) { this.append(x); return x; }
  replaceChildren(...k) { for (const c of this.children) c.parent = null; this.children = []; this.append(...k); }
  remove() { if (this.parent) { this.parent.children = this.parent.children.filter(c => c !== this); this.parent = null; } }
  get isConnected() { let n = this; while (n.parent) n = n.parent; return !!n.racine; }
  tous() { const out = []; const f = n => { for (const c of n.children) { out.push(c); f(c); } }; f(this); return out; }
  querySelectorAll(sel) {
    const regles = sel.split(',').map(s => s.trim().match(/^([a-z]*)((?:\.[\w-]+)*)(?::not\(\.([\w-]+)\))?$/)).map(m => { assert.ok(m, 'sélecteur inconnu du faux DOM : ' + sel); return m; });
    return this.tous().filter(n => regles.some(([, tag, cls, pas]) => (!tag || n.tag === tag) && cls.split('.').filter(Boolean).every(c => n._cls.has(c)) && !(pas && n._cls.has(pas))));
  }
  get texte() { return this.textContent + this.children.map(c => c.texte).join(''); }
}
const boutons = k => k.querySelectorAll('button');
const bouton = (k, t) => { const b = boutons(k).find(x => x.textContent === t); assert.ok(b, `bouton « ${t} »`); return b; };
const note = k => k.querySelectorAll('.cb-note')[0]?.textContent;
const plat = x => JSON.parse(JSON.stringify(x)); // objets nés dans le bac à sable vm → objets ordinaires

// Faux minuteurs : on les déclenche à la main.
function minuteurs() {
  let n = 0; const file = new Map();
  return { setTimeout: (f, ms) => { file.set(++n, { f, ms }); return n; }, clearTimeout: id => file.delete(id),
    tout: () => { const l = [...file.entries()]; file.clear(); l.forEach(([, t]) => t.f()); return l.map(([, t]) => t.ms); },
    lancer: ms => { for (const [id, t] of [...file.entries()]) if (t.ms === ms) { file.delete(id); t.f(); } } };
}

// ---------- La page : le vrai bloc Séance 26 + choisir() / tout() du panneau ----------
function page({ envoyerRend = true, apiRend = { statut: 'fait', resultat: { message: 'Fait.' } }, leoRepond = true } = {}) {
  const t = minuteurs(), journal = { envoyer: [], api: [], dire: [] };
  const fil = new Noeud('div'); fil.racine = true; fil.scrollTop = 0;
  const ctx = {
    document: { createElement: tag => new Noeud(tag) }, fil, setTimeout: t.setTimeout, clearTimeout: t.clearTimeout, WeakMap, Object, Number, Array, String, JSON,
    humeur() {}, prevenir() {}, rafraichir: async () => {}, confirm: () => true, NOMS: { pc: 'Mon PC' },
    // Comme la vraie dire() : chaque nouvelle bulle de Léo fige les cartes vivantes.
    dire: async (texte, h) => { journal.dire.push([texte, h]); ctx.figerCartesBulle(); },
    envoyer: async (...a) => { journal.envoyer.push(a); if (leoRepond) await ctx.dire('Réponse de Léo', 'content'); return envoyerRend; },
    api: async (...a) => { journal.api.push(a); if (apiRend instanceof Error) throw apiRend; return typeof apiRend === 'function' ? apiRend(...a) : apiRend; },
  };
  vm.createContext(ctx);
  const code = [ligne('function el('), ligne('const LIBELLES='), bloc,
    entre('async function choisir(', '\n/* ================= NOTIFICATIONS'),
    'Object.assign(globalThis,{poserCarteBulle,carteBulleSure,pucesRestantes,figerCartesBulle,carteBulleFigee,choisir,tout});'].join('\n');
  vm.runInContext(code, ctx);
  return Object.assign(ctx, { journal, minuteurs: t });
}

test('cartes bulle : repères uniques, JS dans la discussion, CSS dans la feuille de style', () => {
  for (const r of [REPERE, FIN, CSS_REPERE, CSS_FIN, '// <cartes-bulle-pures>', '// </cartes-bulle-pures>']) assert.equal(html.split(r).length, 2, `repère unique : ${r}`);
  assert.ok(html.indexOf(REPERE) > html.indexOf('/* ================= DISCUSSION'), 'après le début de la discussion');
  assert.ok(html.indexOf(FIN) < html.indexOf('async function dire('), 'avant dire()');
  assert.ok(html.indexOf(CSS_FIN) < html.indexOf('</style>'));
});

test('cartes bulle : jamais d’écriture HTML brute, rien du serveur en nom d’attribut', () => {
  const code = sansCommentaires(bloc);
  assert.ok(!/innerHTML|insertAdjacentHTML|outerHTML|document\.write/.test(code), 'aucune écriture HTML brute');
  assert.ok(!/el\([^)]*\{\s*\[/.test(code), 'pas de clé calculée dans el()');
});

test('cartes bulle : envoyer() envoie la carte et renvoie true seulement si le message est parti', () => {
  const env = entre('async function envoyer(', '/* ================= SESSIONS DE DISCUSSION');
  assert.ok(env.startsWith('async function envoyer(m,affiche,carte){'));
  assert.ok(env.includes('if(carte!=null)corps.carte=carte;') && env.includes("api('discuter',corps)"));
  assert.ok(env.includes('if(!m&&!pj.length)return false;') && env.includes("finit d’arriver.','question');return false}"), 'false quand rien ne part');
  assert.ok(/\n {2}return parti}\s*$/.test(env), 'parti à la fin');
  const d = entre('async function dire(', 'async function envoyer(');
  assert.ok(d.indexOf('figerCartesBulle()') < d.indexOf("bulle('lion')") && d.includes('if(carte&&!cb&&!puceVoirCarte(carte))montrer(carte);'), 'carte sans bulle : montrée si visible, sinon puce « Voir la carte »');
});

test('cartes bulle : carte normale → Oui / Non / Plus tard repartent par envoyer(texte, undefined, id)', async () => {
  for (const r of ['Oui', 'Non', 'Plus tard']) {
    const P = page();
    const k = P.poserCarteBulle({ id: 'abc-1', titre: 'Ranger', resume: 'r', details: ['a'], nomModule: 'PC', rang: 1, total: 2 });
    assert.ok(k && k.parent === P.fil, 'posée dans le fil');
    assert.equal(k.attrs['aria-label'], 'Décision : Ranger'); assert.equal(k.attrs.role, 'group');
    assert.deepEqual(boutons(k).map(b => b.textContent), ['Oui', 'Non', 'Plus tard']);
    const fin = bouton(k, r).onclick();
    assert.ok(boutons(k).every(b => b.disabled), 'tout s’éteint tout de suite');
    await fin;
    assert.deepEqual(P.journal.envoyer, [[r, undefined, 'abc-1']]);
    assert.equal(P.journal.api.length, 0, 'aucune décision directe');
    assert.ok(k.classList.contains('figee'));
    assert.equal(note(k), `Ta réponse : ${r}.`, 'la bulle de Léo arrivée pendant ne la marque pas « Plus valable »');
    assert.equal(boutons(k).length, 0, 'plus aucun bouton');
  }
});

test('cartes bulle : si le message ne part pas (fichier en route), pas de « Ta réponse »', async () => {
  const P = page({ envoyerRend: false });
  const k = P.poserCarteBulle({ id: 'c1', titre: 'T' });
  await bouton(k, 'Oui').onclick();
  assert.equal(note(k), 'Pas fait, réessaie depuis le tableau.');
  assert.equal(boutons(k).length, 0, 'pas de Revoir ni de Oui');
});

test('cartes bulle : carte « cliquer » → 1er clic arme, 2e clic décide au moteur', async () => {
  const P = page();
  const id = 'k_1-z';
  const k = P.poserCarteBulle({ id, titre: 'Supprimer X', cliquer: true, raison: 'pour de bon', options: [{ id: 'corbeille-leo', label: 'a' }, { id: 'definitif', label: 'Effacer', attention: true }, { id: 'constructor', label: 'Autre' }] });
  assert.deepEqual(boutons(k).map(b => b.textContent), ['Mettre de côté', 'Supprimer', 'Autre', 'Non', 'Plus tard'], 'libellés du panneau, sans piège « constructor »');
  assert.ok(k.querySelectorAll('.cb-raison')[0].textContent.includes('pour de bon'));
  assert.ok(bouton(k, 'Supprimer').classList.contains('cb-danger'));
  const b = bouton(k, 'Supprimer');
  await b.onclick();
  assert.equal(P.journal.api.length, 0, '1er clic : rien ne part');
  assert.equal(b.textContent, 'Confirmer ?');
  await b.onclick();
  assert.deepEqual(plat(P.journal.api), [['decider/' + encodeURIComponent(id), { decision: 'oui', choix: 'definitif', confirme: true }]]);
  assert.equal(note(k), 'Ta réponse : Oui.');
  assert.equal(P.journal.dire[0][0], 'Fait.', 'Léo annonce le résultat');
  // Le réarmement retombe au bout de 5 s si on ne confirme pas.
  const Q = page(); const k2 = Q.poserCarteBulle({ id: 'k2', titre: 'T', cliquer: true }); const o = bouton(k2, 'Oui');
  await o.onclick(); assert.equal(o.textContent, 'Confirmer ?');
  Q.minuteurs.lancer(5000); assert.equal(o.textContent, 'Oui');
});

test('cartes bulle : décision au moteur ratée ou refusée → « Pas fait », jamais « Ta réponse : Oui. »', async () => {
  for (const apiRend of [new Error('réseau'), { erreur: 'Carte introuvable' }, { statut: 'echec', resultat: { refuse: true } }]) {
    const P = page({ apiRend });
    const k = P.poserCarteBulle({ id: 'k1', titre: 'T', cliquer: true });
    const o = bouton(k, 'Oui'); await o.onclick(); await o.onclick();
    assert.equal(note(k), 'Pas fait, réessaie depuis le tableau.');
  }
  const P = page({ apiRend: null });
  const k = P.poserCarteBulle({ id: 'k1', titre: 'T', cliquer: true });
  await bouton(k, 'Non').onclick();
  assert.deepEqual(plat(P.journal.api[0]), ['decider/k1', { decision: 'non' }]);
  assert.equal(note(k), 'Pas fait, réessaie depuis le tableau.');
  const Q = page({ apiRend: { id: 'k1', statut: 'non' } });
  const k2 = Q.poserCarteBulle({ id: 'k1', titre: 'T', cliquer: true });
  await bouton(k2, 'Non').onclick();
  assert.equal(note(k2), 'Ta réponse : Non.');
});

test('cartes bulle : nouvelle bulle de Léo ou expiration → « Plus valable ici. » + Revoir', async () => {
  const P = page();
  const k = P.poserCarteBulle({ id: 'c7', titre: 'T' });
  P.figerCartesBulle();
  assert.equal(note(k), 'Plus valable ici.');
  assert.deepEqual(boutons(k).map(b => b.textContent), ['Revoir cette carte']);
  boutons(k)[0].onclick();
  assert.deepEqual(P.journal.envoyer, [['Montre la décision', undefined, 'c7']]);
  const Q = page();
  const k2 = Q.poserCarteBulle({ id: 'c8', titre: 'T', expireDans: 5000 });
  assert.deepEqual(Q.minuteurs.tout(), [5000]);
  assert.equal(note(k2), 'Plus valable ici.');
  // Pendant qu'une réponse est en route, l'expiration ne la fige pas : c'est la réponse qui décide du texte.
  const R = page({ leoRepond: false }); let lacher;
  R.envoyer = async (...a) => { R.journal.envoyer.push(a); await new Promise(r => { lacher = r; }); return true; };
  const k3 = R.poserCarteBulle({ id: 'c9', titre: 'T' });
  const fin = bouton(k3, 'Oui').onclick(); R.minuteurs.tout(); R.figerCartesBulle();
  assert.ok(!k3.classList.contains('figee')); lacher(); await fin;
  assert.equal(note(k3), 'Ta réponse : Oui.');
});

test('cartes bulle : décidée sur le panneau ou par « Tout accepter » → la carte de la bulle se fige', async () => {
  const P = page();
  const k = P.poserCarteBulle({ id: 'c1', titre: 'T' }), autre = P.poserCarteBulle({ id: 'c2', titre: 'U' });
  await P.choisir('c1', 'oui', new Noeud('article'));
  assert.equal(note(k), 'Décidée sur le tableau.');
  assert.equal(boutons(k).length, 0);
  const Q = page({ apiRend: [{ id: 'c1' }, { id: 'c2' }] });
  const a = Q.poserCarteBulle({ id: 'c1', titre: 'T' }), b = Q.poserCarteBulle({ id: 'c2', titre: 'U' });
  await Q.tout('pc', 2);
  assert.equal(Q.journal.api[0][0], 'cascade/pc');
  assert.equal(note(a), 'Décidée sur le tableau.'); assert.equal(note(b), 'Décidée sur le tableau.');
  assert.ok(autre, 'la seconde carte de P existe');
});

test('cartes bulle : l’historique montre une carte figée, jamais de Oui direct', () => {
  const P = page();
  const k = P.carteBulleFigee('c3', { titre: 'Ancienne', nomModule: 'PC' });
  assert.ok(k.classList.contains('figee'));
  assert.deepEqual(boutons(k).map(b => b.textContent), ['Revoir cette carte']);
  const s = P.carteBulleFigee(undefined, { titre: 'Sans id' });
  assert.equal(boutons(s).length, 0, 'sans id : pas même Revoir');
  assert.equal(P.carteBulleFigee('c4', null), null);
});

test('cartes bulle : ids refusés (même règle que le serveur) et revérifications', () => {
  const P = page();
  for (const id of ['..', 'a.b', 'a'.repeat(65), '../x?y', 'a b', '', null]) assert.equal(P.poserCarteBulle({ id, titre: 'T' }), null, `refusé : ${id}`);
  assert.ok(P.poserCarteBulle({ id: 'a'.repeat(64), titre: 'T' }), '64 caractères acceptés');
  const c = P.carteBulleSure({ id: 'abc-1', titre: '  Ranger  ', details: ['a', '', 3, 'b', 'c', 'd', 'e'], rang: 2, total: 5, raison: 'x', options: [{ id: 'o' }] });
  assert.equal(c.titre, 'Ranger'); assert.deepEqual([...c.details], ['a', 'b', 'c', 'd']);
  assert.equal(c.options.length, 0, 'pas d’options si la carte ne se clique pas'); assert.equal(c.raison, ''); assert.equal(c.expireDans, 600000);
  assert.equal(P.carteBulleSure({ id: 'k', cliquer: true, rang: 9, total: 3 }).rang, null, 'rang incohérent ignoré');
  assert.deepEqual([...P.pucesRestantes(['Oui', 'Non', 'Plus tard', 'La suivante', 'Tout accepter (3)'], { id: 'a' })], ['La suivante', 'Tout accepter (3)']);
  assert.deepEqual([...P.pucesRestantes(['Oui'], null)], ['Oui'], 'sans carte : rien ne change');
});

test('cartes bulle : style du panneau (variables seulement), boutons ≥ 40 px, téléphone et mouvement réduit', () => {
  for (const v of ['var(--surface2)', 'var(--encre)', 'var(--doux)', 'var(--vert)', 'var(--rouge)', 'var(--ligne)']) assert.ok(css.includes(v), v);
  assert.ok(!/#[0-9a-f]{3,8}\b|rgb\(|hsl\(/i.test(css), 'aucune couleur en dur');
  assert.ok(!/violet|purple|magenta|yellow|jaune|gold/i.test(css));
  assert.ok(css.includes('min-height:40px') && css.includes(':focus-visible'));
  assert.ok(/@media \(max-width:560px\)\{[^\n]*min-height:44px/.test(css));
  assert.ok(css.includes('@media (prefers-reduced-motion:reduce){.carte-bulle{animation:none!important}'));
  assert.ok(!/(^|[^-])\.carte[\s{.:,[]/m.test(css), 'les sélecteurs .carte du panneau ne sont pas touchés');
});

// ---------- La popup de l'extension ----------
function popup(rend = true) {
  const t = minuteurs(), appels = [];
  const ctx = { document: { createElement: tag => new Noeud(tag) }, setTimeout: t.setTimeout, clearTimeout: t.clearTimeout, Object, Number, Array, String, Set, blocSources: () => '' };
  vm.createContext(ctx);
  const debut = popupJs.indexOf('// Séance 26 : la carte que Léo présente'), fin = popupJs.indexOf('async function api(');
  assert.ok(debut > 0 && fin > debut);
  const elLigne = popupJs.slice(popupJs.indexOf('const el = '), popupJs.indexOf('\n', popupJs.indexOf('const el = ')));
  vm.runInContext([elLigne, popupJs.slice(debut, fin), 'questionLeo = async (...a) => { globalThis.appels.push(a); return globalThis.rend; };',
    'Object.assign(globalThis,{blocCarte,blocPuces,figerCarte});'].join('\n'), Object.assign(ctx, { appels, rend }));
  return { ...ctx, appels, minuteurs: t };
}

test('popup : Oui / Non / Plus tard renvoient le texte avec la carte, mêmes textes que le tableau', async () => {
  for (const r of ['Oui', 'Non', 'Plus tard']) {
    const P = popup(true);
    const k = P.blocCarte({ id: 'p-1', titre: 'Ranger', rang: 1, total: 3 });
    assert.deepEqual(boutons(k).map(b => b.textContent), ['Oui', 'Non', 'Plus tard']);
    await bouton(k, r).onclick();
    assert.equal(P.appels[0][0], r); assert.equal(P.appels[0][1], 'p-1'); assert.equal(P.appels[0][2], k, 'la carte cliquée reste affichée');
    assert.equal(note(k), `Ta réponse : ${r}.`);
  }
  const P = popup(false);
  const k = P.blocCarte({ id: 'p-1', titre: 'T' }); await bouton(k, 'Oui').onclick();
  assert.equal(note(k), 'Pas fait, réessaie depuis le tableau.');
});

test('popup : carte « cliquer » = seulement Plus tard ; ids refusés ; expiration', () => {
  const P = popup();
  const k = P.blocCarte({ id: 'k', titre: 'T', cliquer: true, raison: 'désinstaller' });
  assert.deepEqual(boutons(k).map(b => b.textContent), ['Plus tard']);
  assert.ok(k.querySelectorAll('.cb-raison')[0].textContent.startsWith('Celle-ci se valide sur le tableau de Léo'));
  for (const id of ['..', 'a.b', 'a'.repeat(65)]) assert.equal(P.blocCarte({ id, titre: 'T' }), '', `refusé : ${id}`);
  const k2 = P.blocCarte({ id: 'e', titre: 'T', expireDans: 3000 });
  assert.ok(P.minuteurs.tout().includes(3000));
  assert.equal(note(k2), 'Plus valable ici.'); assert.deepEqual(boutons(k2).map(b => b.textContent), ['Revoir cette carte']);
});

test('popup : les autres puces (sans Oui/Non/Plus tard ni Tout accepter) renvoient leur texte, sans carte', async () => {
  const P = popup();
  assert.equal(P.blocPuces(undefined), '');
  const z = P.blocPuces(['Oui', 'La suivante', 'Tout accepter (3)', 'Plus tard', 'non', 'Oui, tout accepter']);
  assert.deepEqual(boutons(z).map(b => b.textContent), ['La suivante']);
  await boutons(z)[0].onclick();
  assert.deepEqual([...P.appels[0]], ['La suivante'], 'pas de carte');
});

test('popup : garde sa discussion, ne décide jamais elle-même, vert naturel', () => {
  const page = lire('extension/popup.html');
  assert.ok(popupJs.includes("get('sessionPopup')") && popupJs.includes('set({ sessionPopup: r.session })'), 'sa propre discussion');
  assert.ok(popupJs.includes('if (carte) corps.carte = carte;'));
  assert.ok(popupJs.includes('blocCarte(r.carteBulle), blocPuces(r.choix)'));
  assert.ok(!/innerHTML/.test(popupJs));
  assert.ok(!/decider|cascade/.test(popupJs), 'aucune décision directe dans la popup');
  const st = page.slice(page.indexOf('/* Séance 26'), page.indexOf('</style>'));
  assert.ok(st.includes('#2f7d4f') && !/#8b7cf6/i.test(st), 'vert naturel, pas de violet ajouté');
});

// envoyer() exécuté pour de vrai : il ne dit « parti » que si le moteur a reçu et traité le message.
async function lancerEnvoyer(api) {
  const env = entre('async function envoyer(', '/* ================= SESSIONS DE DISCUSSION').trim();
  const rien = () => {}, champ = { value: '', textContent: '' };
  const ctx = vm.createContext({ enAttenteJointes: () => [], joints: [], dire: async () => {}, bullePieces: rien, bulle: rien, masquer: t => t,
    $: () => champ, viderJointes: rien, humeur: rien, travailEnCours: () => rien, SESSION: null, api, garder: rien, rafraichir: async () => {},
    afficherFichiers: rien, afficherSessionsTrouvees: rien, carteArtefact: rien, ouvrirArtefact: rien, mode: rien, illus: () => null,
    formulaire: rien, chantier: rien, fil: { append: rien }, setTimeout: rien, reglerMode: rien });
  vm.runInContext(env + '\nglobalThis.envoyer = envoyer;', ctx);
  return ctx.envoyer('Oui', undefined, 'abc-1');
}
test('cartes bulle : envoyer() renvoie false si le moteur est injoignable ou répond une erreur', async () => {
  const appels = [];
  assert.equal(await lancerEnvoyer(async (c, corps) => { appels.push(plat(corps)); return { texte: 'C’est fait.' }; }), true);
  assert.equal(appels[0].carte, 'abc-1');
  assert.equal(await lancerEnvoyer(async () => { throw new Error('réseau'); }), false);
  assert.equal(await lancerEnvoyer(async () => ({ erreur: 'Jeton refusé' })), false);
});
