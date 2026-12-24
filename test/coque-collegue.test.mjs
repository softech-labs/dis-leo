// Séance « Léo collègue », étape 1 : la discussion est la maison.
// Plus d'onglet Discuter ; Nouvelle discussion, Tâches (avec compteur), Projets, Studio à gauche ; un accueil sobre
// quand la discussion est vide ; une page Tâches à 3 onglets nourrie par GET /api/taches.
// On lit public/tableau.html et on EXÉCUTE le vrai bloc de la coque dans node:vm avec un petit faux DOM.
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { fileURLToPath } from 'node:url';
import vm from 'node:vm';

const html = readFileSync(fileURLToPath(new URL('../public/tableau.html', import.meta.url)), 'utf8');
const entre = (a, b) => { const i = html.indexOf(a); assert.ok(i >= 0, `repère manquant : ${a}`); const j = html.indexOf(b, i); assert.ok(j > i, `fin manquante : ${b}`); return html.slice(i, j); };
const REPERE = '/* ---- Léo collègue : la coque (barre de gauche, discussion au centre, Tâches) ---- */';
const FIN = '/* ---- fin Léo collègue : la coque ---- */';
const bloc = entre(REPERE, FIN);
const HEADER = entre('<header id="menu">', '</header>');
const TACHES = entre('<section class="taches" id="taches"', '</section>');
const BIENVENUE = entre('<section class="bienvenue" id="bienvenue"', '</section>');
const plat = x => JSON.parse(JSON.stringify(x));

test('collègue : plus d’onglet Discuter ni d’Accueil ; Nouvelle discussion, Tâches et Studio à gauche', () => {
  for (const id of ['mDiscuter', 'mDecider', 'mAgents']) assert.ok(!html.includes(id), `plus aucune trace de #${id}`);
  for (const id of ['mNouvelle', 'mTaches', 'mProjets', 'mStudio']) assert.ok(entre('<nav class="bascule"', '</nav>').includes(`<button id="${id}"`), `#${id} dans le menu`);
  assert.ok(HEADER.includes('<span class="m-compte" id="compteTaches"') && HEADER.includes('hidden></span></button>'), 'Tâches a son compteur, caché à zéro');
  assert.ok(HEADER.includes('<ul class="liste-recents" id="listeRecents">'), 'les discussions récentes sont dans la barre');
  assert.ok(HEADER.indexOf('id="listeRecents"') < HEADER.indexOf('id="mParam"'), 'Paramètres en bas, sous les récentes');
  assert.ok(bloc.includes("b.onclick=()=>{mode('discuter');ouvrirSession(x.id)}"), 'un clic sur une récente l’ouvre comme le tiroir');
  assert.ok(bloc.includes("api('sessions')"), 'mêmes données que le tiroir des discussions');
});

test('collègue : la page Tâches a 3 onglets et appelle api(\'taches\')', () => {
  const onglets = [...TACHES.matchAll(/<button type="button" role="tab" id="(\w+)" data-onglet="(\w+)"[^>]*>([^<]+)</g)].map(m => [m[2], m[3]]);
  assert.deepEqual(onglets, [['planifiees', 'Planifiées'], ['encours', 'En cours'], ['valider', 'À valider']]);
  assert.ok(TACHES.includes('role="tablist"') && TACHES.includes('role="tabpanel"'), 'vrais onglets accessibles');
  assert.ok(html.includes('<div class="t-panneau" id="tValider" role="tabpanel" aria-labelledby="oValider" hidden>'), 'À valider = les cartes d’avant');
  const valider = entre('id="tValider"', '<nav class="sous-onglets"');
  for (const id of ['class="lanceurs replie"', 'id="barre"', 'id="cartes"']) assert.ok(valider.includes(id), `${id} dans À valider (affichage des cartes réutilisé)`);
  assert.ok(bloc.includes("const d=await api('taches').catch(()=>null)"), 'GET /api/taches avec le jeton (api())');
  assert.ok(!bloc.includes('confirm('), 'pas de confirm() natif');
});

test('collègue : écran vide avec 4 suggestions et la ligne des décisions', () => {
  const idees = [...BIENVENUE.matchAll(/data-idee="([^"]+)"/g)].map(m => m[1]);
  assert.deepEqual(idees, ['Chaque lundi à 9 h, trie mes mails', 'Quoi de neuf en bourse ?', 'Range mes Téléchargements', 'Prépare un post LinkedIn']);
  assert.ok(BIENVENUE.includes('<div class="scene" id="scene"><canvas id="cielScene"></canvas></div>'), 'Léo devant son ciel');
  assert.ok(BIENVENUE.includes('id="bvDecisions" hidden'), 'la ligne des décisions se cache à zéro');
  assert.ok(bloc.includes("b.onclick=()=>envoyer(b.dataset.idee)"), 'une suggestion part comme si on l’avait écrite');
  assert.ok(bloc.includes("$('#bvDecisions').onclick=()=>mode('taches','valider')"), 'Voir → Tâches > À valider');
  assert.ok(html.indexOf('id="bienvenue"') < html.indexOf('id="fil"'), 'au-dessus du fil');
});

test('collègue : la coque respecte les règles du produit', () => {
  for (const x of ['innerHTML', 'insertAdjacentHTML', 'outerHTML', 'eval(', 'document.write']) assert.ok(!bloc.includes(x), `interdit : ${x}`);
  const css = entre('/* Léo collègue : la coque façon Claude */', '/* fin Léo collègue : la coque */');
  for (const zone of [bloc, css, TACHES, BIENVENUE, HEADER]) {
    assert.ok(!/#(7c3aed|8b5cf6|a855f7|9333ea|6d28d9|ffeb3b|ffff00|facc15|fde047|ffd54a)/i.test(zone), 'ni violet ni jaune vif');
    assert.ok(!/\b(purple|violet|yellow|magenta|fuchsia|gold)\b/i.test(zone), 'pas de couleur nommée interdite');
    assert.ok(!/https?:\/\/(?!www\.w3\.org\/2000\/svg)/.test(zone), 'rien d’externe');
  }
  assert.ok(/\.t-bouton\{min-height:40px/.test(css) && /\.bv-decisions\{[^}]*min-height:44px/.test(css), 'cibles assez grandes');
});

// ---------- Le vrai bloc, exécuté avec un faux DOM ----------
class Noeud {
  constructor(tag) { this.tag = tag; this.children = []; this.parent = null; this.dataset = {}; this.attrs = {}; this.hidden = false; this._texte = ''; this._cls = new Set(); this.value = ''; }
  get classList() { const s = this._cls; return { add: c => s.add(c), remove: c => s.delete(c), contains: c => s.has(c), toggle: (c, oui) => { if (oui ?? !s.has(c)) s.add(c); else s.delete(c); } }; }
  setAttribute(k, v) { if (k === 'class') this._cls = new Set(String(v).split(/\s+/).filter(Boolean)); else this.attrs[k] = String(v); }
  getAttribute(k) { return k in this.attrs ? this.attrs[k] : null; }
  removeAttribute(k) { delete this.attrs[k]; }
  append(...k) { for (let x of k) { if (x == null || x === '') continue; if (typeof x === 'string') { const t = new Noeud('#t'); t._texte = x; x = t; } x.parent = this; this.children.push(x); } }
  replaceChildren(...k) { this.children = []; this.append(...k); }
  appendChild(x) { this.append(x); return x; }
  remove() { if (this.parent) this.parent.children = this.parent.children.filter(c => c !== this); this.parent = null; }
  set textContent(t) { this.children = []; this._texte = String(t); }
  get textContent() { return this._texte + this.children.map(c => c.textContent).join(''); }
  tous() { const o = []; const f = n => { for (const c of n.children) { o.push(c); f(c); } }; f(this); return o; }
  querySelector(sel) { const c = sel.replace(/^\./, ''); return this.tous().find(n => n._cls.has(c)) || null; }
  boutons() { return this.tous().filter(n => n.tag === 'button'); }
  focus() {}
}
function page({ taches, cartes = [], dom = {} } = {}) {
  const ids = {}, $ = s => (ids[s] ||= new Noeud('div')), appels = [], modes = [], envois = [], minuteries = [], montrees = [];
  const onglets = ['planifiees', 'encours', 'valider'].map(o => { const b = new Noeud('button'); b.dataset.onglet = o; return b; });
  const ctx = {
    $, lesCartes: cartes, SESSION: null, fil: new Noeud('div'), String, Number, Array, Object, Math, Date, isNaN, Promise, JSON, encodeURIComponent,
    document: { body: new Noeud('body'), createElement: t => new Noeud(t), querySelector: s => dom[s] || null, querySelectorAll: s => (s.includes('role=tab') ? onglets : s.includes('.r-item') ? $('#listeRecents').boutons() : []) },
    el(t, a = {}, ...e) { const n = new Noeud(t); for (const [k, v] of Object.entries(a)) k.startsWith('on') ? (n[k] = v) : n.setAttribute(k, v); n.append(...e.filter(x => x !== '' && x != null)); return n; },
    api: async (c, b) => { appels.push([c, b]); const r = typeof taches === 'function' ? taches(c, b) : taches; if (r instanceof Error) throw r; return r; },
    mode: (m, d) => modes.push([m, d]), envoyer: m => envois.push(m), ouvrirSession() {}, ouvrirTiroir() {}, placerLion() {},
    montrer: id => montrees.push(id), matchMedia: () => ({ matches: false }),
    quandLisible: () => '10:05', phraseDecisions: n => `${n} décision(s)`,
    MutationObserver: class { observe() {} }, setTimeout: f => (minuteries.push(f), 1), clearTimeout() {}, setInterval() {},
    addEventListener() {}, dispatchEvent() {}, Event: class {},
  };
  vm.createContext(ctx);
  vm.runInContext(bloc + '\nthis.F={pageTaches,chargerTaches,ongletTaches,quandTache,comptesTaches,majCompteurs,majRecents,puceVoirCarte,voirCarte,carteVisible,nomEtape};', ctx);
  return { F: ctx.F, $, appels, modes, envois, onglets, minuteries, montrees, ctx };
}
const attendre = () => new Promise(r => setImmediate(r));
const DONNEES = () => ({
  planifiees: [
    { id: 'r1', type: 'routine', nom: 'Trier mes mails', description: 'Chaque lundi', heure: '09:00', jours: ['lun'], etapes: ['Lire', 'Trier'], actif: true, derniere: null, prochaines: ['2026-12-28T09:00:00'] },
    { id: 'r2', type: 'rappel', nom: 'Payer le loyer', description: '', actif: false, prochaines: [] },
  ],
  enCours: [{ id: 'e1', titre: 'Recherche bourse', depuis: '2026-12-23T10:05:00' }],
  aValider: [{ id: 'c1', titre: 'Ranger', module: 'rangement', resume: '3 fichiers' }],
  compte: { planifiees: 2, enCours: 1, aValider: 4 },
});

test('tâches : « lun. 28 déc. 9 h », « 9 h 30 », rien si la date est cassée', () => {
  const { F } = page();
  assert.equal(F.quandTache('2026-12-28T09:00:00'), 'lun. 28 déc. 9 h');
  assert.equal(F.quandTache('2026-12-28T09:30:00'), 'lun. 28 déc. 9 h 30');
  assert.equal(F.quandTache('pas une date'), '');
  assert.equal(F.quandTache(undefined), '');
});

test('tâches : Planifiées, En cours, compteur = à valider + en cours (comptés sur les cartes)', async () => {
  const cartes = [{ statut: 'attente' }, { statut: 'attente' }, { statut: 'attente' }, { statut: 'attente' }, { statut: 'en-cours' }, { statut: 'plus-tard' }];
  const P = page({ taches: DONNEES(), cartes });
  await P.F.pageTaches();
  assert.deepEqual(P.appels.map(a => a[0]), ['taches']);
  const lp = P.$('#listePlanifiees');
  assert.equal(lp.children.length, 2);
  assert.match(lp.children[0].textContent, /Trier mes mails.*Routine.*Chaque lundi.*Prochaine fois : lun\. 28 déc\. 9 h.*2 étapes/);
  assert.match(lp.children[1].textContent, /Payer le loyer.*Rappel.*En pause/);
  assert.deepEqual(lp.children[0].boutons().map(b => b.textContent), ['Pause', 'Supprimer', 'Garder']);
  assert.equal(lp.children[1].boutons().length, 0, 'un rappel se gère par sa carte : pas de Pause ni de Supprimer');
  assert.match(P.$('#listeEnCours').textContent, /Recherche bourse.*Depuis 10:05/);
  assert.equal(P.$('#compteTaches').textContent, '5', '4 cartes en attente + 1 carte en cours');
  assert.equal(P.$('#nPlanifiees').textContent, '2', 'Planifiées vient de /api/taches');
  assert.equal(P.$('#nEnCours').textContent, '1');
  assert.equal(P.$('#compteTaches').hidden, false);
  assert.equal(P.$('#nValider').textContent, '4');
  assert.equal(P.$('#bvDecisions').hidden, false);
  assert.equal(P.$('#bvDecisionsTexte').textContent, '4 décision(s)');
});

test('tâches : Pause, puis Supprimer avec confirmation dans la page (POST /api/taches/routine/:id/…)', async () => {
  const P = page({ taches: (c) => (c === 'taches' ? DONNEES() : { ok: true }) });
  await P.F.pageTaches();
  const [pause, sup, garder] = P.$('#listePlanifiees').children[0].boutons();
  await pause.onclick(); await attendre();
  assert.deepEqual(plat(P.appels[1]), ['taches/routine/r1/pause', {}]);
  assert.equal(P.appels[2][0], 'taches', 'la liste est relue après l’action');
  const avant = P.appels.length;
  const [, sup2, garder2] = P.$('#listePlanifiees').children[0].boutons();
  sup2.onclick();
  assert.equal(P.appels.length, avant, '1er clic : rien n’est supprimé');
  assert.equal(sup2.textContent, 'Oui, supprimer'); assert.equal(garder2.hidden, false);
  garder2.onclick();
  assert.equal(sup2.textContent, 'Supprimer', '« Garder » annule');
  sup2.onclick(); sup2.onclick(); await attendre();
  assert.deepEqual(plat(P.appels[avant]), ['taches/routine/r1/supprimer', { confirme: true }], 'le serveur exige confirme:true');
  assert.ok(sup && garder, 'boutons présents');
});

test('tâches : action refusée → message dans la ligne, rien d’autre ne bouge', async () => {
  const P = page({ taches: (c) => (c === 'taches' ? DONNEES() : { erreur: 'Routine introuvable.' }) });
  await P.F.pageTaches();
  const ligne = P.$('#listePlanifiees').children[0];
  await ligne.boutons()[0].onclick();
  assert.equal(ligne.querySelector('.t-msg').textContent, 'Pas fait : Routine introuvable.');
});

test('tâches : route absente (ancien Léo) → états vides propres, compteur tiré des cartes', async () => {
  const P = page({ taches: new Error('404'), cartes: [{ statut: 'attente' }, { statut: 'attente' }, { statut: 'en-cours' }, { statut: 'plus-tard' }] });
  await P.F.pageTaches();
  assert.match(P.$('#listePlanifiees').textContent, /^Aucune tâche planifiée\. Dis par exemple : « chaque lundi à 9 h, trie mes mails »\./);
  assert.match(P.$('#listeEnCours').textContent, /^Rien ne tourne en ce moment/);
  assert.equal(P.$('#compteTaches').textContent, '3', '2 en attente + 1 en cours');
  const essai = P.$('#listePlanifiees').children[0].boutons()[0];
  essai.onclick();
  assert.deepEqual(P.modes.at(-1), ['discuter', undefined]);
  assert.equal(P.$('#saisie').value, 'Chaque lundi à 9 h, trie mes mails', 'la phrase attend dans la saisie, tu l’envoies');
  for (const r of [{ erreur: 'x' }, { planifiees: 'non' }, null]) {
    const Q = page({ taches: r }); await Q.F.chargerTaches();
    assert.equal(Q.$('#compteTaches').hidden, true, 'réponse inattendue → rien d’inventé');
  }
});

test('tâches : l’onglet choisi par défaut suit ce qui t’attend, les flèches changent d’onglet', async () => {
  const P = page({ taches: new Error('404'), cartes: [{ statut: 'attente' }] });
  assert.equal(P.F.ongletTaches(), 'valider', 'une décision attend → À valider');
  assert.equal(P.F.ongletTaches('planifiees'), 'planifiees');
  assert.equal(P.F.ongletTaches(), 'planifiees', 'puis on garde ton dernier choix');
  assert.equal(P.F.ongletTaches('nimporte'), 'planifiees');
  assert.deepEqual(P.onglets.map(b => b.getAttribute('aria-selected')), ['true', 'false', 'false']);
  assert.equal(P.$('#tPlanifiees').hidden, false); assert.equal(P.$('#tEnCours').hidden, true);
  const Q = page({ taches: new Error('404') });
  assert.equal(Q.F.ongletTaches(), 'planifiees', 'rien n’attend → Planifiées');
  Q.onglets[1].onclick();
  assert.deepEqual(Q.modes.at(-1), ['taches', 'encours']);
});

test('récentes : titres affichés tels quels, la discussion ouverte est marquée', async () => {
  const P = page({ taches: { liste: [{ id: 's1', titre: '<b>piège</b>', epingle: true }, { id: 's2', titre: 'Bourse' }] } });
  P.ctx.SESSION = 's2'; P.ctx.document.body.classList.add('discuter');
  await P.F.majRecents();
  const b = P.$('#listeRecents').boutons();
  assert.deepEqual(b.map(x => x.textContent), ['★<b>piège</b>', 'Bourse'], 'texte, jamais du HTML');
  assert.equal(b[1].getAttribute('aria-current'), 'page');
  assert.equal(b[0].getAttribute('aria-current'), null);
});

// ---------- Corrections du relecteur (étape 1) ----------
test('compteurs : pas de minuterie à part, rafraichir() les met à jour à chaque lecture des cartes', () => {
  assert.ok(!/setInterval\(/.test(bloc), 'plus de setInterval de 3 s dans la coque');
  const raf = entre('async function rafraichir(){', '\nasync function choisir(');
  const i = raf.indexOf('lesCartes=actives;'), j = raf.indexOf('majCompteurs()');
  assert.ok(i >= 0 && j > i, 'majCompteurs() juste après la nouvelle liste de cartes');
  assert.ok(j < raf.indexOf('if(e===empreinte)return actives;'), 'avant les sorties anticipées : chaque lecture met les compteurs à jour');
  assert.ok(html.includes("setInterval(rafraichir,3000);"), 'rafraichir() tourne déjà toutes les 3 s');
});

test('compteurs : après un Oui ou un Non sur une carte, le badge baisse (même avec /api/taches)', async () => {
  const P = page({ taches: DONNEES(), cartes: [{ statut: 'attente' }, { statut: 'attente' }, { statut: 'en-cours' }] });
  await P.F.chargerTaches();
  assert.equal(P.$('#compteTaches').textContent, '3');
  assert.equal(P.$('#nValider').textContent, '2');
  P.ctx.lesCartes = [{ statut: 'attente' }, { statut: 'en-cours' }]; // ce que rafraichir() relit après le Oui
  P.F.majCompteurs();
  assert.equal(P.$('#compteTaches').textContent, '2', 'le badge a baissé');
  assert.equal(P.$('#nValider').textContent, '1');
  assert.equal(P.$('#nPlanifiees').textContent, '2', 'Planifiées ne bouge pas');
  P.ctx.lesCartes = [];
  P.F.majCompteurs();
  assert.equal(P.$('#compteTaches').hidden, true, 'plus rien : badge caché');
  assert.equal(P.$('#bvDecisions').hidden, true);
});

test('étapes : le nom lisible (etapesNoms) s’il existe, sinon la clé', async () => {
  const d = DONNEES();
  d.planifiees[0].etapes = ['mails', 'emploi', 'linkedin'];
  d.planifiees[0].etapesNoms = ['Trier mes mails', '', 42];
  const P = page({ taches: d });
  await P.F.pageTaches();
  const ol = P.$('#listePlanifiees').children[0].tous().find(n => n.tag === 'ol');
  assert.deepEqual(ol.children.map(li => li.textContent), ['Trier mes mails', 'emploi', 'linkedin'], 'nom vide ou pas du texte → la clé');
  assert.equal(P.F.nomEtape({ etapes: [{ texte: 'Lire' }] }, { texte: 'Lire' }, 0), 'Lire', 'sans etapesNoms : comme avant');
  assert.equal(P.F.nomEtape({ etapesNoms: 'pas une liste' }, 'mails', 0), 'mails');
});

test('carte sans bulle : invisible en discussion → puce « Voir la carte » qui ouvre À valider et la met en valeur', () => {
  const P = page();
  const puce = P.F.puceVoirCarte('c42');
  assert.ok(puce, 'la carte n’est pas à l’écran : une puce est posée');
  assert.equal(P.ctx.fil.children.at(-1), puce, 'sous la réponse de Léo');
  const [bt] = puce.boutons();
  assert.equal(bt.textContent, 'Voir la carte');
  bt.onclick();
  assert.deepEqual(P.modes.at(-1), ['taches', 'valider'], 'ouvre Tâches > À valider');
  assert.ok(!P.ctx.fil.children.includes(puce), 'la puce part une fois utilisée');
  P.ctx.document.querySelector = s => (s === '.carte[data-id="c42"]' ? { offsetParent: {} } : null); // la page s'est ouverte : la carte est là
  P.minuteries.at(-1)();
  assert.deepEqual(P.montrees, ['c42'], 'même mise en valeur qu’avant (montrer)');
});

test('carte sans bulle : déjà visible → pas de puce, montrer() comme avant ; carte rangée → au moins la liste', () => {
  const P = page({ dom: { '.carte[data-id="c1"]': { offsetParent: {} } } });
  assert.equal(P.F.puceVoirCarte('c1'), null);
  assert.equal(P.F.puceVoirCarte(''), null, 'pas d’id : rien');
  assert.equal(P.ctx.fil.children.length, 0);
  const Q = page();
  let defile = 0; Q.$('#cartes').scrollIntoView = () => defile++;
  Q.F.voirCarte('masquee'); Q.minuteries.at(-1)();
  assert.equal(Q.montrees.length, 0);
  assert.equal(defile, 1, 'module masqué : on descend jusqu’aux cartes');
  const d = entre('async function dire(', 'async function envoyer(');
  assert.ok(d.startsWith('async function dire(texte,h=\'explique\',carte,choix,guide,sources,carteBulle){'), 'signature de dire() inchangée');
  assert.ok(d.includes('if(carte&&!cb&&!puceVoirCarte(carte))montrer(carte);'), 'dire() pose la puce seulement sans carte de bulle');
});

test('mobile : au chargement, pas de focus sur la saisie sous 900 px', () => {
  const f = entre('function mode(m,detail){', "\n$('#mNouvelle').onclick");
  assert.ok(f.includes("if(discuter&&!matchMedia('(max-width:900px)').matches)$('#saisie').focus();"));
});
