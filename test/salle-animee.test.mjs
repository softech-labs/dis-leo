// Séance 18 : la salle de réunion animée (table, sièges, celui qui parle, secrétaire qui prend des notes).
// On lit public/tableau.html comme les autres tests de page, et on fait tourner la scène avec un faux DOM.
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { fileURLToPath } from 'node:url';

const html = readFileSync(fileURLToPath(new URL('../public/tableau.html', import.meta.url)), 'utf8');
const REPERE = '/* ---- Séance 18 : salle de réunion animée ---- */';
const FIN = '/* ---- fin Séance 18 salle ---- */';
const FIN17 = '/* ---- fin Séance 17 ---- */';
const debut = html.indexOf(REPERE), fin = html.indexOf(FIN);
const bloc = html.slice(debut, fin + FIN.length);
const CSS_REPERE = '/* Séance 18 : salle de réunion animée */';
const cssDebut = html.indexOf(CSS_REPERE);
const css = html.slice(cssDebut, html.indexOf('/* ---------- chantier', cssDebut));

test('salle animée : repères présents, uniques, juste après la fin de la séance 17', () => {
  assert.ok(debut > 0 && fin > debut, 'bloc séance 18 présent');
  assert.equal(html.split(REPERE).length, 2, 'repère de début unique');
  assert.equal(html.split(FIN).length, 2, 'repère de fin unique');
  assert.equal(html.indexOf(FIN17) + FIN17.length + 1, debut, 'placé juste après la fin séance 17');
  const s16 = html.indexOf('/* ---- Séance 16'), pa = html.indexOf('async function pageAgents(');
  assert.ok(!(debut > s16 && debut < pa), 'rien entre le repère séance 16 et pageAgents');
  assert.equal(html.split(CSS_REPERE).length, 2, 'repère CSS unique');
  assert.ok(cssDebut > html.indexOf('.reunion .reu-ligne:hover'), 'CSS après la dernière ligne séance 17');
});

test('salle animée : CSS préfixé .reunion, couleurs permises, keyframes b18r- neuves', () => {
  const lignes = css.split('\n').filter(x => x.trim() && !x.startsWith('/*'));
  assert.ok(lignes.length > 10);
  for (const l of lignes) assert.ok(l.startsWith('.reunion'), 'règle préfixée .reunion : ' + l.slice(0, 50));
  for (const x of [css, bloc]) {
    assert.ok(!/#(7c3aed|8b5cf6|a855f7|9333ea|6d28d9|ffeb3b|ffff00|facc15|fde047)/i.test(x));
    assert.ok(!/\b(purple|violet|yellow|magenta|fuchsia)\b/i.test(x));
  }
  const noms = [...css.matchAll(/@keyframes\s+([\w-]+)/g)].map(m => m[1]);
  assert.ok(noms.length >= 4);
  for (const n of noms) {
    assert.ok(n.startsWith('b18r-'), 'nom neuf : ' + n);
    assert.equal(html.split('@keyframes ' + n + '{').length, 2, 'keyframes non dupliquée : ' + n);
  }
  for (const n of [...css.matchAll(/animation:(b18r-[\w-]+)/g)].map(m => m[1])) assert.ok(noms.includes(n), 'animation définie : ' + n);
});

test('salle animée : prefers-reduced-motion ciblé sur la scène', () => {
  assert.match(css, /@media \(prefers-reduced-motion:reduce\)\{\.reunion \.reu-anim \*[^}]*animation:none!important/);
  assert.ok(bloc.includes('reduit'), 'le test JS reduit est utilisé aussi');
  assert.ok(bloc.includes("'aria-hidden':'true'") && bloc.includes("role:'status'"), 'scène cachée aux lecteurs d’écran, état sobre');
});

test('salle animée : pas de HTML injecté, le JavaScript se lit, bouton Passer', () => {
  for (const x of ['innerHTML', 'insertAdjacentHTML', 'outerHTML']) assert.ok(!bloc.includes(x));
  assert.doesNotThrow(() => new Function(bloc));
  assert.ok(bloc.includes("'Passer'"));
  for (const f of ['function sceneReunion(', 'function salleAnimee(', 'function salleRecoit(']) assert.ok(bloc.includes(f), f);
});

test('salle animée : branchée dans salleDeReunion et dans Direct.recevoir', () => {
  const b17 = html.slice(html.indexOf('/* ---- Séance 17'), html.indexOf(FIN17));
  assert.ok(b17.includes("typeof salleAnimee==='function'?salleAnimee(zone):null"));
  assert.ok(b17.includes('a.jouer(r,'));
  assert.ok(b17.includes('Léo réunit l’équipe…'));
  const i = html.indexOf('function recevoir(l){'), j = html.indexOf('async function embauche(', i);
  const rec = html.slice(i, j);
  assert.ok(rec.includes("typeof salleRecoit==='function'&&salleRecoit(l)"), 'recevoir passe la ligne à la salle');
  assert.ok(rec.indexOf('salleRecoit(l)') < rec.indexOf('bulleBureau('), 'avant la bulle du bureau');
  assert.ok(bloc.includes("'tour-de-table'") && bloc.includes("'reunion-debut'") && bloc.includes("'reunion-fin'"));
});

// ---- Faux DOM minimal ----
class N {
  constructor(t) { this.tag = t; this.attrs = {}; this.kids = []; this.parent = null; this.isConnected = false; const n = this;
    this.classList = {
      list: () => (n.attrs.class || '').split(/\s+/).filter(Boolean),
      add(...c) { n.attrs.class = [...new Set([...this.list(), ...c])].join(' '); },
      remove(...c) { n.attrs.class = this.list().filter(x => !c.includes(x)).join(' '); },
      contains(c) { return this.list().includes(c); } };
  }
  setAttribute(k, v) { this.attrs[k] = String(v); }
  append(...k) { for (const x of k) { const e = typeof x === 'string' ? { texte: x } : x; if (e instanceof N) { e.parent?.kids.splice(e.parent.kids.indexOf(e), 1); e.parent = this; } this.kids.push(e); } }
  replaceChildren(...k) { this.kids.forEach(x => { if (x instanceof N) x.parent = null; }); this.kids = []; this.append(...k); }
  remove() { if (this.parent) { this.parent.kids.splice(this.parent.kids.indexOf(this), 1); this.parent = null; } }
  get textContent() { return this.kids.map(k => k.texte ?? k.textContent).join(''); }
  set textContent(v) { this.kids = [{ texte: String(v) }]; }
}
const el = (t, a = {}, ...e) => { const n = new N(t); for (const [k, v] of Object.entries(a)) k.startsWith('on') ? n[k] = v : n.setAttribute(k, v); n.append(...e.filter(x => x !== '' && x != null)); return n; };
const tous = (n, f, out = []) => { if (n instanceof N) { if (f(n)) out.push(n); n.kids.forEach(k => tous(k, f, out)); } return out; };
const aClasse = c => n => n.classList.contains(c);

function charger({ reduit, equipe = [] }) {
  const lances = [], coupes = [];
  let id = 0;
  const minuteurs = new Map();
  const setTimeout = (f, ms) => { const t = ++id; lances.push(t); minuteurs.set(t, f); return t; };
  const clearTimeout = t => { coupes.push(t); minuteurs.delete(t); };
  const setInterval = () => { lances.push('interval'); return 0; };
  const clearInterval = () => {};
  const api = async c => c === 'agents' ? { equipe } : {};
  const f = new Function('el', 'api', 'reduit', 'setTimeout', 'clearTimeout', 'setInterval', 'clearInterval', bloc + '\nreturn {sceneReunion,salleAnimee,salleRecoit};');
  const avancer = () => { const [t, g] = minuteurs.entries().next().value || []; if (!g) return false; minuteurs.delete(t); g(); return true; };
  return { ...f(el, api, reduit, setTimeout, clearTimeout, setInterval, clearInterval), lances, coupes, minuteurs, avancer };
}

const REUNION = { id: 'r1', sujet: 'Point', secretaire: { id: 'sa-documentaliste', nom: 'Documentaliste' }, statut: 'close',
  tour: [{ agent: { id: 'a', nom: 'Testeur' }, fait: 'Les tests' }, { agent: { id: 'b', nom: 'Rédactrice' }, fait: 'Un article' }, { agent: { id: 'c', nom: 'Juriste' }, fait: '' }] };

test('scène : une réunion à 3 participants = 3 sièges occupés + Léo en bout de table + un secrétaire', () => {
  const m = charger({ reduit: true });
  const s = m.sceneReunion();
  s.secretaire(REUNION.secretaire);
  s.asseoir(REUNION.tour.map(t => t.agent), true);
  const sieges = tous(s.noeud, n => n.attrs.class?.includes('reu-siege') && n.classList.contains('occupe'));
  assert.equal(sieges.filter(n => ['a', 'b', 'c'].includes(n.attrs['data-id'])).length, 3);
  assert.equal(sieges.filter(n => n.attrs['data-id'] === 'leo-chef').length, 1, 'Léo en bout de table');
  assert.ok(tous(s.noeud, aClasse('vers-droite')).length === 1, 'Léo est à la tête');
  const secr = tous(s.noeud, aClasse('reu-secr-zone'))[0];
  assert.ok(secr && secr.textContent.includes('Secrétaire : Documentaliste'), 'un secrétaire à part');
  assert.ok(tous(secr, aClasse('reu-carnet')).length === 1 && tous(secr, aClasse('reu-stylo')).length === 1, 'carnet et stylo');
  assert.ok(tous(s.noeud, aClasse('reu-scene'))[0].attrs['aria-hidden'] === 'true');
  // Sans image : une initiale dans un rond.
  assert.ok(tous(s.noeud, aClasse('reu-tete')).some(t => t.textContent === 'T'));
});

test('mouvement réduit : aucun minuteur, le compte rendu tout de suite', async () => {
  const m = charger({ reduit: true, equipe: [{ id: 'a', nom: 'Testeur', visage: '/visages/a.svg' }, { id: 'sa-documentaliste', nom: 'Documentaliste' }] });
  const zone = new N('div'); zone.isConnected = true;
  const s = m.salleAnimee(zone);
  s.noeud.isConnected = true;
  await new Promise(r => setImmediate(r));
  assert.ok(tous(zone, n => n.attrs['data-id'] === 'a').length === 1, 'les sièges sont posés d’un coup');
  assert.ok(tous(zone, n => n.tag === 'img' && n.attrs.src === '/visages/a.svg').length === 1, 'le visage de l’agent est réutilisé');
  assert.ok(m.salleRecoit({ qui: 'a', nom: 'Testeur', quoi: 'tour-de-table', texte: 'fait : x' }), 'la salle prend la ligne');
  let montre = null;
  s.jouer(REUNION, r => { montre = r; });
  assert.equal(montre, REUNION, 'compte rendu affiché directement');
  assert.equal(m.lances.length, 0, 'aucun setTimeout / setInterval lancé');
  assert.equal(m.salleRecoit({ qui: 'a', quoi: 'tour-de-table' }), false, 'scène finie : le bureau reprend la main');
});

test('animation : le tour de table se rejoue, le secrétaire note, puis le compte rendu', () => {
  const m = charger({ reduit: false });
  const s = m.sceneReunion(); s.noeud.isConnected = true;
  let montre = null;
  s.jouer(REUNION, r => { montre = r; });
  const parle = () => tous(s.noeud, aClasse('parle')).map(n => n.attrs['data-id']);
  assert.deepEqual(parle(), ['a'], 'le premier participant parle');
  assert.ok(tous(s.noeud, aClasse('reu-bulle'))[0].textContent.startsWith('Fait : Les tests'));
  assert.equal(tous(s.noeud, n => n.tag === 'li').length, 1, 'une ligne de notes');
  m.avancer();
  assert.deepEqual(parle(), ['b']);
  assert.equal(tous(s.noeud, n => n.tag === 'li').length, 2);
  m.avancer();
  assert.ok(tous(s.noeud, aClasse('reu-bulle'))[0].textContent.includes('rien pour l’instant'));
  while (m.avancer());
  assert.equal(montre, REUNION);
  assert.equal(m.minuteurs.size, 0, 'plus aucun minuteur');
});

test('Passer : coupe tout de suite, sans minuteur qui traîne', () => {
  const m = charger({ reduit: false });
  const s = m.sceneReunion(); s.noeud.isConnected = true;
  s.asseoir([{ id: 'x', nom: 'X' }, { id: 'y', nom: 'Y' }], false); // sièges qui se remplissent : minuteurs en attente
  assert.ok(m.minuteurs.size > 0);
  let montre = null;
  s.jouer(REUNION, r => { montre = r; });
  const passer = tous(s.noeud, n => n.tag === 'button' && n.textContent === 'Passer')[0];
  assert.ok(passer);
  passer.onclick();
  assert.equal(montre, REUNION);
  assert.equal(m.minuteurs.size, 0, 'tous les minuteurs coupés');
  // Passer pendant la requête : la réponse s'affiche dès qu'elle arrive, sans animation.
  const m2 = charger({ reduit: false });
  const s2 = m2.sceneReunion(); s2.noeud.isConnected = true;
  tous(s2.noeud, n => n.tag === 'button')[0].onclick();
  let montre2 = null;
  s2.jouer(REUNION, r => { montre2 = r; });
  assert.equal(montre2, REUNION);
  assert.equal(m2.lances.length, 0);
});

test('erreur : montrée tout de suite, sans animation', () => {
  const m = charger({ reduit: false });
  const s = m.sceneReunion(); s.noeud.isConnected = true;
  let montre = null;
  s.jouer({ erreur: 'Pas assez d’agents.' }, r => { montre = r; });
  assert.equal(montre.erreur, 'Pas assez d’agents.');
  assert.equal(m.lances.length, 0);
});

test('zone remplacée : le prochain minuteur voit que la scène a quitté la page et coupe tout', () => {
  const m = charger({ reduit: false });
  const s = m.sceneReunion(); s.noeud.isConnected = true;
  let montre = null;
  s.jouer(REUNION, r => { montre = r; });
  s.noeud.isConnected = false;
  m.avancer();
  assert.equal(montre, null, 'rien ne s’affiche dans une zone qui n’est plus là');
  assert.equal(m.minuteurs.size, 0);
  assert.ok(s.arrete);
});

test('flux en direct : les lignes de réunion animent la scène, la réponse ne les rejoue pas', () => {
  const m = charger({ reduit: false });
  const zone = new N('div');
  const s = m.salleAnimee(zone); s.noeud.isConnected = true;
  assert.equal(m.salleRecoit({ qui: 'leo-chef', quoi: 'etape-fait' }), false, 'autres lignes : comportement d’avant');
  assert.ok(m.salleRecoit({ qui: 'leo-chef', nom: 'Léo', quoi: 'reunion-debut', texte: 'Point' }));
  assert.deepEqual(tous(s.noeud, aClasse('parle')).map(n => n.attrs['data-id']), ['leo-chef']);
  for (const t of REUNION.tour) assert.ok(m.salleRecoit({ qui: t.agent.id, nom: t.agent.nom, quoi: 'tour-de-table', texte: 'fait : ' + t.fait }));
  assert.ok(tous(s.noeud, n => n.attrs['data-id'] === 'c').length === 1, 'un participant inconnu prend un siège');
  let montre = null;
  s.jouer(REUNION, r => { montre = r; });
  let pas = 0;
  while (m.avancer()) pas++;
  assert.equal(montre, REUNION);
  assert.equal(tous(s.noeud, n => n.tag === 'li').length, 3, 'chaque intervention notée une seule fois');
  assert.ok(pas <= 6, 'pas de tour de table en double');
});
