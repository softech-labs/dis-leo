// Séance 18 (tâche A) : chaque service du bureau est une petite pièce animée.
// Lumière allumée et « Au travail » quand quelqu'un travaille, lumière tamisée et « Au repos » sinon.
// On lit public/tableau.html comme les autres tests de page.
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { fileURLToPath } from 'node:url';

const html = readFileSync(fileURLToPath(new URL('../public/tableau.html', import.meta.url)), 'utf8');
const REPERE_JS = '/* ---- Séance 18 : pièces du bureau ---- */';
const FIN_JS = '/* ---- fin Séance 18 pièces ---- */';
const REPERE_CSS = '/* Séance 18 : pièces du bureau */';
const debut = html.indexOf(REPERE_JS), fin = html.indexOf(FIN_JS);
const bloc = html.slice(debut, fin + FIN_JS.length);
const cssDebut = html.indexOf(REPERE_CSS);
const css = html.slice(cssDebut, html.indexOf('/* ---------- agents ---------- */', cssDebut));
const fonction = nom => { const i = html.indexOf(`function ${nom}(`); return html.slice(i, html.indexOf('\nfunction ', i + 10)); };

test('pièces : les repères sont là, une seule fois, aux bons endroits', () => {
  for (const r of [REPERE_JS, FIN_JS, REPERE_CSS]) assert.equal(html.split(r).length, 2, `repère unique : ${r}`);
  assert.ok(debut > 0 && fin > debut);
  assert.ok(debut > html.indexOf('function accueillir(a){'), 'après accueillir');
  assert.ok(fin < html.indexOf('/* ================= LE BUREAU EN DIRECT (séance 13)'), 'avant le bureau en direct');
  const s16 = html.indexOf('/* ---- Séance 16'), pa = html.indexOf('async function pageAgents(');
  assert.ok(!(debut > s16 && debut < pa), 'rien entre le repère Séance 16 et pageAgents');
  const rm = '@media (prefers-reduced-motion:reduce){.pers .visage>img:first-child{animation:none!important}}';
  assert.ok(cssDebut > html.indexOf(rm), 'CSS placé après la règle reduced-motion des visages');
  assert.ok(css.length > 0 && css.length < 20000, 'CSS séance 18 avant le bloc agents');
});

test('bureau() : chaque service devient une pièce avec data-service, décor et voyant', () => {
  const b = fonction('bureau');
  assert.ok(b.includes("class:'service piece calme','data-service':s.id"), 'classe piece et data-service');
  assert.ok(b.includes('decorPiece()') && b.includes('voyantPiece()') && b.includes('tassePers(p)'));
  for (const t of ['v.organigramme', 'Responsable : à nommer', "'Responsable : '", "class:'titre-service'", 'resp-nom'])
    assert.ok(b.includes(t), `chaîne gardée : ${t}`);
});

test('majPieces est appelée à la fin de travailBureau et après le rendu de la page', () => {
  const i0 = html.indexOf('function travailBureau('), t = html.slice(i0, html.indexOf('const CAUSERIES=', i0));
  assert.ok(i0 > 0 && t.includes("m.statut==='en-cours');majPieces()}\n"), 'appel à la fin de travailBureau');
  const i = html.indexOf('async function pageAgents('), j = html.indexOf('/* ---- Séance 17', i);
  assert.ok(html.slice(i, j).includes('z.append(w);majPieces();'), 'appel après le rendu');
});

test('textes du voyant et décor accessible', () => {
  assert.ok(bloc.includes("'Au travail'") && bloc.includes("'Au repos'"));
  assert.ok(bloc.includes("el('div',{class:'decor','aria-hidden':'true'}"), 'décor caché aux lecteurs d’écran');
  assert.ok(bloc.includes("el('span',{class:'tasse','aria-hidden':'true'}"), 'tasse cachée aux lecteurs d’écran');
  assert.ok(/\.piece>\.decor\{[^}]*pointer-events:none/.test(css), 'le décor ne bloque pas le clic');
  assert.ok(/\.pers \.tasse\{[^}]*pointer-events:none/.test(css), 'la tasse ne bloque pas le clic');
  assert.ok(!/\.pers[^{]*\{[^}]*pointer-events:none/.test(css.replace(/\.pers \.tasse\{[^}]*\}/, '')), 'aucun .pers rendu non cliquable');
});

test('CSS : lumière allumée / tamisée, tasse, veille, reduced-motion ciblé', () => {
  for (const s of ['.piece.occupe', '.piece.calme', '.piece .voyant', '.pers .tasse i', '.ecran{background:#20372b;animation:b18-veille'])
    assert.ok(css.includes(s), `manque : ${s}`);
  const rm = css.match(/@media \(prefers-reduced-motion:reduce\)\{(.*)\}\s*$/m);
  assert.ok(rm, 'règle reduced-motion propre à la séance 18');
  for (const s of ['.piece .decor *', '.pers .tasse i', '.piece .voyant i', 'animation:none!important']) assert.ok(rm[1].includes(s), `reduced-motion : ${s}`);
});

test('animations : keyframes b18- neuves, uniques, transform/opacity seulement', () => {
  const noms = [...css.matchAll(/@keyframes ([\w-]+)/g)].map(m => m[1]);
  assert.ok(noms.length >= 4);
  for (const n of noms) {
    assert.ok(n.startsWith('b18-'), `préfixe b18- : ${n}`);
    assert.equal(html.split(`@keyframes ${n}{`).length, 2, `keyframes unique : ${n}`);
    const corps = css.slice(css.indexOf(`@keyframes ${n}{`)).match(/^@keyframes [\w-]+\{((?:[^{}]*\{[^}]*\})*)\}/)[1];
    for (const [, props] of corps.matchAll(/\{([^}]*)\}/g))
      for (const p of props.split(';').filter(Boolean)) assert.ok(/^(transform|opacity):/.test(p.trim()), `${n} : ${p}`);
  }
});

test('couleurs : blanc, gris clair, vert ; ni violet ni jaune vif', () => {
  for (const x of [css, bloc]) {
    assert.ok(!/#(7c3aed|8b5cf6|a855f7|9333ea|6d28d9|ffeb3b|ffff00|facc15|fde047)/i.test(x));
    assert.ok(!/\b(purple|violet|yellow|magenta|fuchsia)\b/i.test(x));
  }
});

test('sécurité : jamais d’innerHTML dans le bloc', () => {
  for (const m of ['innerHTML', 'insertAdjacentHTML', 'outerHTML']) assert.ok(!bloc.includes(m));
});

test('le JavaScript du bloc se lit sans erreur', () => {
  assert.doesNotThrow(() => new Function(bloc));
});

test('majPieces avec un faux DOM : occupe + « Au travail », sinon calme + « Au repos »', () => {
  class N {
    constructor(t) { this.tag = t; this.attrs = {}; this.kids = []; this.classes = new Set(); }
    setAttribute(k, v) { this.attrs[k] = String(v); if (k === 'class') String(v).split(' ').filter(Boolean).forEach(c => this.classes.add(c)); }
    append(...k) { this.kids.push(...k.map(x => typeof x === 'string' ? { texte: x } : x)); }
    get classList() { const c = this.classes; return { toggle: (n, f) => (f ? c.add(n) : c.delete(n), f), contains: n => c.has(n), add: n => c.add(n) }; }
    get textContent() { return this.kids.map(k => k.texte ?? k.textContent).join(''); }
    set textContent(v) { this.kids = [{ texte: String(v) }]; }
    tous() { return this.kids.flatMap(k => k instanceof N ? [k, ...k.tous()] : []); }
    querySelectorAll(sel) { const parts = sel.trim().split(/\s+/).at(-1).split('.').filter(Boolean); return this.tous().filter(n => parts.every(p => n.classes.has(p))); }
    querySelector(sel) { return this.querySelectorAll(sel)[0] || null; }
  }
  const document = { createElement: t => new N(t) };
  const el = (t, a = {}, ...e) => { const n = document.createElement(t); for (const [k, v] of Object.entries(a)) k.startsWith('on') ? n[k] = v : n.setAttribute(k, v); n.append(...e.filter(x => x !== '' && x != null)); return n; };
  const f = new Function('el', 'document', bloc + '\nreturn {majPieces,decorPiece,voyantPiece,tassePers};');
  const { majPieces, decorPiece, voyantPiece, tassePers } = f(el, document);
  assert.equal(majPieces(null), 0, 'sûre sans DOM (document absent)');
  assert.equal(majPieces({}), 0, 'sûre avec un objet sans querySelectorAll');

  const pers = travaille => { const p = el('button', { class: 'pers' + (travaille ? ' travaille' : '') }, el('div', { class: 'visage' })); return tassePers(p); };
  const piece = (...membres) => el('div', { class: 'service piece calme', 'data-service': 'dev' }, decorPiece(), el('div', { class: 'titre-service' }), voyantPiece(), el('div', { class: 'membres' }, ...membres));
  const a = piece(pers(false), pers(true)), b = piece(pers(false));
  const racine = el('div', { class: 'bureau' }, el('div', { class: 'services' }, a, b));
  assert.equal(majPieces(racine), 2);
  assert.ok(a.classes.has('occupe') && !a.classes.has('calme'));
  assert.equal(a.querySelector('.voyant-txt').textContent, 'Au travail');
  assert.ok(b.classes.has('calme') && !b.classes.has('occupe'));
  assert.equal(b.querySelector('.voyant-txt').textContent, 'Au repos');
  assert.equal(a.querySelectorAll('.tasse').length, 2, 'une tasse par personne');
  tassePers(a.querySelector('.pers')); assert.equal(a.querySelectorAll('.tasse').length, 2, 'pas de tasse en double');
  assert.equal(a.querySelector('.decor').attrs['aria-hidden'], 'true');
  // La personne a fini : la pièce redevient calme.
  a.querySelector('.travaille').classes.delete('travaille');
  majPieces(racine);
  assert.ok(a.classes.has('calme') && !a.classes.has('occupe'));
  assert.equal(a.querySelector('.voyant-txt').textContent, 'Au repos');
});
