// L'entraîneur, côté page : public/entraineur.js (pouces sous les réponses, « Progrès de Léo ») et son branchement.
// Le script est EXÉCUTÉ dans node:vm avec un petit faux DOM ; api() est remplacée par une fausse.
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { fileURLToPath } from 'node:url';
import vm from 'node:vm';

const lire = f => readFileSync(fileURLToPath(new URL('../' + f, import.meta.url)), 'utf8').replace(/\r\n/g, '\n');
const CODE = lire('public/entraineur.js'), RENDU = lire('public/rendu.js'), html = lire('public/tableau.html'), serveur = lire('src/serveur.mjs');
const entre = (a, b) => { const i = html.indexOf(a); assert.ok(i >= 0, `repère manquant : ${a}`); const j = html.indexOf(b, i); assert.ok(j > i, `fin manquante : ${b}`); return html.slice(i, j); };
const repos = async () => { for (let i = 0; i < 30; i++) await Promise.resolve(); };
const simple = x => JSON.parse(JSON.stringify(x)); // objets nés dans la VM : comparés par leur contenu

// ---------- Faux DOM (juste ce qu'il faut) ----------
let actif = null;
class Noeud {
  constructor(tag) { this.tag = String(tag).toLowerCase(); this.tagName = this.tag.toUpperCase(); this.childNodes = []; this.parentNode = null; this.dataset = {}; this.attrs = {}; this.hidden = false; this.disabled = false; this.value = ''; this.style = {}; this._texte = ''; this._cls = new Set(); this.scrollTop = 0; this.scrollHeight = 0; this.clientHeight = 0; }
  get children() { return this.childNodes.filter(c => c.tag !== '#text'); }
  get childElementCount() { return this.children.length; }
  get className() { return [...this._cls].join(' '); }
  set className(v) { this._cls = new Set(String(v).split(/\s+/).filter(Boolean)); }
  get classList() { const s = this._cls; return { add: c => s.add(c), remove: c => s.delete(c), contains: c => s.has(c), toggle: (c, oui) => { if (oui ?? !s.has(c)) s.add(c); else s.delete(c); } }; }
  setAttribute(k, v) { if (k === 'class') this.className = v; else this.attrs[k] = String(v); }
  getAttribute(k) { return k in this.attrs ? this.attrs[k] : null; }
  _prendre(x) { if (typeof x === 'string') { const t = new Noeud('#text'); t._texte = x; x = t; } x.parentNode?.removeChild(x); x.parentNode = this; return x; }
  append(...k) { for (const x of k) this.childNodes.push(this._prendre(x)); }
  appendChild(x) { this.append(x); return x; }
  replaceChildren(...k) { for (const c of this.childNodes) c.parentNode = null; this.childNodes = []; this._texte = ''; this.append(...k); }
  removeChild(x) { this.childNodes = this.childNodes.filter(c => c !== x); x.parentNode = null; return x; }
  remove() { this.parentNode?.removeChild(this); }
  after(x) { const p = this.parentNode; p._prendre(x); p.childNodes.splice(p.childNodes.indexOf(this) + 1, 0, x); }
  contains(x) { for (let n = x; n; n = n.parentNode) if (n === this) return true; return false; }
  get isConnected() { return !this.detache; }
  focus() { actif = this; }
  set textContent(t) { for (const c of this.childNodes) c.parentNode = null; this.childNodes = []; this._texte = String(t); }
  get textContent() { return this._texte + this.childNodes.map(c => c.textContent).join(''); }
  tous() { const o = []; const f = n => { for (const c of n.childNodes) { o.push(c); f(c); } }; f(this); return o; }
  par(tag) { return this.tous().filter(n => n.tag === tag); }
  parClasse(c) { return this.tous().filter(n => n._cls.has(c)); }
  querySelectorAll(s) { return this.tous().filter(n => (s === '[data-cle]' ? 'cle' in n.dataset : n._cls.has(s.slice(1)))); }
  bouton(debut) { const b = this.tous().find(n => (n.tag === 'button' || n.tag === 'a') && n.textContent.startsWith(debut)); assert.ok(b, `bouton absent : ${debut}`); return b; }
}
const document = { hidden: false, createElement: t => new Noeud(t), createElementNS: (ns, t) => new Noeud(t), createTextNode: t => { const n = new Noeud('#text'); n._texte = String(t); return n; }, get activeElement() { return actif; } };

// reponses : { '/avis': corps => …, '': … } ; une fonction qui lève = moteur injoignable.
function charger(reponses = {}, extra = {}) {
  actif = null;
  const appels = [], minuteurs = [];
  const api = async (chemin, corps) => {
    assert.ok(chemin.startsWith('entraineur'));
    appels.push(corps === undefined ? [chemin] : [chemin, simple(corps)]);
    const r = reponses[chemin.slice('entraineur'.length)];
    return typeof r === 'function' ? r(corps) : r ?? {};
  };
  const ctx = vm.createContext({ document, URL, console, api, SESSION: 's1', JETON: 'j', navigator: {}, setTimeout: (f, ms) => minuteurs.push([f, ms]), clearTimeout: () => { minuteurs.length = 0; }, ...extra });
  vm.runInContext(CODE, ctx);
  return Object.assign(ctx, { appels, minuteurs });
}
function chat(ctx, messages) {
  const fil = new Noeud('div');
  let bulle, barre;
  for (const [qui, t] of messages) {
    bulle = new Noeud('div'); bulle.className = 'msg ' + qui; bulle.textContent = t; fil.append(bulle);
    if (qui === 'lion') { barre = new Noeud('div'); fil.append(barre); }
  }
  return { fil, bulle, barre, pose: ctx.boutonsAvis(barre, bulle) };
}
const evt = { preventDefault() {} };

// ---------- Sûreté et branchement ----------
test('entraineur.js : script classique, aucune écriture HTML, couleurs du thème seulement, aucun mot technique', () => {
  const code = CODE.split('\n').filter(l => !l.trim().startsWith('//')).join('\n');
  assert.ok(!/innerHTML|insertAdjacentHTML|outerHTML|document\.write|\beval\(|new Function/.test(code));
  assert.ok(!/^\s*(import|export)\b/m.test(code) && !/fetch\(|XMLHttpRequest/.test(code));
  const i = CODE.indexOf('const CSS = `'), css = CODE.slice(i, CODE.indexOf('`;', i));
  assert.ok(css.length > 1000 && !/#[0-9a-f]{3,8}\b|rgba?\(|hsl|purple|violet|yellow/i.test(css), 'uniquement des variables du thème');
  assert.ok(!/--(ambre|or|lilas|azur)\b/.test(css), 'pas de jaune derrière un vieux nom');
  assert.ok(css.includes('(prefers-reduced-motion:reduce)'));
  const phrases = [...code.slice(0, code.indexOf('const CSS = `')).matchAll(/'([^'\n]*[a-zà-ÿ]{2}[^'\n]* [^'\n]*)'/g)].map(m => m[1]).join('\n');
  assert.ok(!/\b(modèles?|jetons?|LoRA|JSON|GGUF|API|prompt|classifieur|serveur|token)\b/i.test(phrases));
});

test('tableau.html et serveur : le fichier est servi, chargé avant le script principal, et branché aux trois endroits', () => {
  const j = html.indexOf('<script src="/dossier.js'), e = html.indexOf('<script src="/entraineur.js?v='), k = html.indexOf("<script>\nconst JETON='__JETON__';");
  assert.ok(j > 0 && j < e && e < k);
  assert.match(serveur, /STATIQUES\['\/entraineur\.js'\] = 'text\/javascript; charset=utf-8'/);
  assert.match(entre('async function dire(', 'async function envoyer('), /boutonsAvis\(ba,bl\)/);
  assert.match(entre('function afficherMessage(', 'async function ouvrirSession('), /boutonsAvis\(ba,b\)/);
  const p = entre('async function pageParametres(', 'function brancherVoie(');
  assert.match(p, /\['memoire','Mémoire'\],\['progres','Progrès de Léo'\]/);
  assert.match(p, /bloc\('progres','Progrès de Léo'/);
  assert.match(p, /pageEntraineur\(progres\)/);
});

test('discussion relue : les pouces suivent la vraie barre « Copier », et pas les phrases que Léo dit tout seul', () => {
  const ctx = charger(), fil = new Noeud('div');
  Object.assign(ctx, { fil, masquer: t => t, bullePieces() {}, poserSources() {}, carteBulleFigee() {}, afficherFichiers() {}, carteArtefact() {} });
  vm.runInContext(RENDU, ctx);
  vm.runInContext('function bulle(qui,t){const d=document.createElement("div");d.className="msg "+qui;d.textContent=t;fil.append(d);return d}\n' + entre('function afficherMessage(', 'async function ouvrirSession(') + ';globalThis.afficherMessage=afficherMessage', ctx);
  ctx.afficherMessage({ qui: 'lion', texte: 'Bonjour ! Je t’attendais, on reprend le travail quand tu veux.' });
  assert.equal(fil.parClasse('ent-avis').length, 0, 'accueil : pas de question, pas de pouce');
  ctx.afficherMessage({ qui: 'moi', texte: 'Quelle heure est-il ?' });
  ctx.afficherMessage({ qui: 'lion', texte: 'Midi.' });
  assert.deepEqual(fil.parClasse('ent-avis').map(b => b.textContent), ['Bonne réponse', 'Pas bon'], 'même sous une réponse courte');
  ctx.afficherMessage({ qui: 'lion', texte: 'Rappel : ton rendez-vous commence dans une heure, à la mairie.' });
  assert.equal(fil.parClasse('ent-avis').length, 2);
});

// ---------- Les pouces ----------
test('« Bonne réponse » : la question et la discussion partent, Léo remercie', async () => {
  const C = charger({ '/avis': () => ({ texte: 'Super, je garde ça.', erreur: null }) });
  const { barre, pose } = chat(C, [['moi', 'vieille question'], ['lion', 'a'], ['moi', 'regarde les bourses'], ['lion', 'voilà']]);
  assert.equal(pose, true);
  const b = barre.bouton('Bonne réponse');
  assert.equal(b.getAttribute('aria-pressed'), 'false');
  await b.onclick();
  assert.deepEqual(C.appels, [['entraineur/avis', { session: 's1', question: 'regarde les bourses', note: 'bien' }]]);
  assert.equal(barre.parClasse('ent-merci')[0].textContent, 'Super, je garde ça.');
  assert.equal(b.getAttribute('aria-pressed'), 'true');
  await b.onclick();
  assert.equal(C.appels.length, 1, 'un deuxième clic n’envoie rien');
});

test('« Pas bon » : la boîte s’ouvre tout de suite, puis la correction part avec le numéro de l’erreur', async () => {
  let repondre;
  const C = charger({ '/avis': c => (c.erreurId ? { texte: 'Compris : une bourse pour étudier.', lecon: {} } : new Promise(r => { repondre = r; })) });
  const { fil, barre } = chat(C, [['moi', 'les bourses ?'], ['lion', 'La Bourse de Bruxelles…']]);
  const pas = barre.bouton('Pas bon');
  pas.onclick();
  const f = fil.parClasse('ent-boite')[0], champ = f.par('input')[0];
  assert.equal(fil.children[fil.children.indexOf(barre) + 1], f, 'juste sous la barre, avant la réponse du moteur');
  assert.equal(f.par('label')[0].textContent, 'Qu’est-ce que tu voulais ?');
  assert.equal(f.par('label')[0].getAttribute('for'), champ.getAttribute('id'));
  assert.equal(actif, champ);
  await f.onsubmit(evt);
  assert.match(f.parClasse('ent-dit')[0].textContent, /Écris en quelques mots/);
  champ.value = '  une bourse d’études ';
  const envoi = f.onsubmit(evt);
  await repos(); repondre({ texte: 'Noté.', erreur: { id: 'e7' } }); await envoi;
  assert.deepEqual(C.appels, [['entraineur/avis', { session: 's1', question: 'les bourses ?', note: 'pas-bien' }], ['entraineur/avis', { erreurId: 'e7', attendu: 'une bourse d’études' }]]);
  assert.equal(fil.parClasse('ent-boite').length, 0);
  assert.equal(barre.parClasse('ent-merci')[0].textContent, 'Compris : une bourse pour étudier.');
  assert.equal(actif, pas, 'le clavier revient sur le bouton');
});

test('« Passer » et Échap ferment la boîte ; changer d’avis retire l’erreur notée', async () => {
  const C = charger({ '/avis': c => ({ texte: 'ok', erreur: c.note === 'bien' ? null : { id: 3 } }), '/erreur': () => ({}) });
  const { fil, barre } = chat(C, [['moi', 'q'], ['lion', 'r']]);
  await barre.bouton('Pas bon').onclick();
  fil.bouton('Passer').onclick();
  assert.equal(fil.parClasse('ent-boite').length, 0);
  assert.equal(C.appels.length, 1);
  barre.bouton('Pas bon').onclick();
  assert.equal(fil.parClasse('ent-boite').length, 1, 'on peut la rouvrir, sans noter l’erreur deux fois');
  fil.parClasse('ent-boite')[0].onkeydown({ key: 'Escape', preventDefault() {} });
  assert.equal(fil.parClasse('ent-boite').length, 0);
  await barre.bouton('Bonne réponse').onclick();
  assert.deepEqual(C.appels.slice(1), [['entraineur/erreur', { id: 3, ignorer: true }], ['entraineur/avis', { session: 's1', question: 'q', note: 'bien' }]]);
});

test('moteur injoignable ou phrase d’erreur : dit simplement, le texte écrit n’est pas perdu', async () => {
  const casse = () => { throw new Error('ECONNREFUSED 127.0.0.1'); };
  const C = charger({ '/avis': casse });
  let { fil, barre } = chat(C, [['moi', 'q'], ['lion', 'r']]);
  await barre.bouton('Bonne réponse').onclick();
  assert.equal(barre.parClasse('ent-merci')[0].textContent, 'Je n’ai pas pu noter ton avis. Réessaie dans un instant.');
  assert.equal(barre.bouton('Bonne réponse').getAttribute('aria-pressed'), 'false', 'on peut réessayer');
  await barre.bouton('Pas bon').onclick();
  const f = fil.parClasse('ent-boite')[0], champ = f.par('input')[0];
  champ.value = 'autre chose'; await f.onsubmit(evt);
  assert.equal(champ.value, 'autre chose');
  assert.ok(!fil.textContent.includes('ECONNREFUSED'));
  assert.deepEqual(C.appels.at(-1)[1], { session: 's1', question: 'q', note: 'pas-bien', attendu: 'autre chose' }, 'sans numéro : tout repart d’un coup');
  const D = charger({ '/avis': () => ({ erreur: 'Je suis en pause.' }) });
  ({ barre } = chat(D, [['moi', 'q'], ['lion', 'r']]));
  await barre.bouton('Bonne réponse').onclick();
  assert.equal(barre.parClasse('ent-merci')[0].textContent, 'Je suis en pause.');
});

test('« Pas bon » : la bonne réponse, facultative, part à côté de « ce que tu voulais » et ne le remplace pas', async () => {
  const C = charger({ '/avis': c => ({ texte: 'ok', erreur: c.erreurId ? null : { id: 'e9' } }) }), { fil, barre } = chat(C, [['moi', 'q'], ['lion', 'r']]);
  const ecrire = async (voulu, bonne) => { await barre.bouton('Pas bon').onclick(); const f = fil.parClasse('ent-boite')[0], z = f.par('textarea')[0]; assert.equal(f.par('label')[1].getAttribute('for'), z.getAttribute('id')); assert.match(f.par('label')[1].textContent, /facultatif/); f.par('input')[0].value = voulu; z.value = bonne; await f.onsubmit(evt); return simple(C.appels.at(-1)[1]); };
  assert.deepEqual(await ecrire('', ' La vraie\nréponse. '), { session: 's1', question: 'q', note: 'pas-bien', bonneReponse: 'La vraie\nréponse.', erreurId: 'e9' });
  await barre.bouton('Bonne réponse').onclick();
  assert.deepEqual(await ecrire('autre chose', 'La vraie réponse.'), { session: 's1', question: 'q', note: 'pas-bien', attendu: 'autre chose', bonneReponse: 'La vraie réponse.', erreurId: 'e9' });
});

// ---------- La page ----------
const etat = (plus = {}) => ({
  pause: false, enCours: null, resume: 'Je réussis 9 questions sur 12, contre 7 au début.', compteurs: { erreurs: 2, reparees: 1, lecons: 2, exemples: 1 },
  examen: { avant: { ok: 7, total: 12 }, maintenant: { ok: 9, total: 12 }, quand: '2026-12-20T10:00:00Z', historique: [{ quand: '2026-12-18T10:00:00Z', ok: 7, total: 12, note: 'Départ' }, { quand: '2026-12-20T10:00:00Z', ok: 9, total: 12 }] },
  erreurs: [{ id: 'e2', question: 'Quel temps fait-il ?', probleme: 'x', etat: 'reparee', lecon: 'l1' }, { id: 'e1', question: 'les bourses en Belgique', probleme: 'J’ai parlé de la Bourse.', etat: 'a-apprendre', lecon: null }, { id: 'e3', question: 'oubliée', etat: 'ignoree' }],
  lecons: [{ id: 'l1', type: 'sens', texte: '« bourse » : de l’argent pour étudier', etat: 'active', pourquoi: 'tu me l’as dit' }, { id: 'l2', type: 'consigne', texte: 'Répondre court', etat: 'retiree' }],
  aValider: [{ id: 'x1', question: 'Une question ?', reponse: 'Une réponse.' }], exemples: { acceptes: 12, vises: 50 },
  cerveau: { etat: 'pas-pret', texte: 'Encore quelques exemples.', lien: 'https://colab.research.google.com/x' }, ...plus,
});
async function page(reponses, extra) { const C = charger(reponses, extra), z = new Noeud('div'); await C.pageEntraineur(z); return { C, z }; }

test('page : sections dans l’ordre, deux grands nombres, erreurs réparées à la fin, oubliées cachées', async () => {
  const { C, z } = await page({ '': () => etat() });
  assert.deepEqual(z.par('h3').map(n => n.textContent), ['Mes examens', 'Ce que j’ai raté', 'Ce que j’ai appris', 'Exemples à valider', 'Entraîner mon cerveau', 'Mes réglages']);
  assert.equal(z.parClasse('ent-resume')[0].textContent, 'Je réussis 9 questions sur 12, contre 7 au début.');
  assert.deepEqual(z.parClasse('ent-grand').map(n => n.textContent), ['7 sur 12', '9 sur 12']);
  assert.equal(z.parClasse('ent-ecart')[0].textContent, '2 bonnes réponses de plus qu’au début.');
  assert.equal(z.parClasse('ent-histoire')[0].children.length, 2);
  const rate = z.parClasse('ent-rate')[0].parClasse('ent-item');
  assert.deepEqual(rate.map(n => n.parClasse('ent-question')[0].textContent), ['les bourses en Belgique', 'Quel temps fait-il ?']);
  assert.ok(rate[1].textContent.includes('Ce que je retiens : « bourse » : de l’argent pour étudier') && !rate[1].par('input').length);
  assert.ok(z.textContent.includes('12 exemples acceptés sur 50 conseillés'));
  const a = z.bouton('Ouvrir l’atelier gratuit');
  assert.deepEqual([a.tag, a.getAttribute('href'), a.getAttribute('target'), a.getAttribute('rel')], ['a', 'https://colab.research.google.com/x', '_blank', 'noopener noreferrer']);
  assert.equal(C.minuteurs.length, 0, 'rien en cours : pas de relecture automatique');
});

test('page : chaque geste envoie la bonne demande et la réponse du moteur s’affiche', async () => {
  const rendu = () => etat();
  const { C, z } = await page({ '': rendu, '/erreur': rendu, '/lecon': rendu, '/exemple': rendu, '/examen': rendu, '/pause': () => etat({ pause: true }), '/cerveau': rendu, '/avis': () => ({ texte: 'Compris !', lecon: {} }), '/fichier': () => ({ chemin: 'C:\\Users\\moi\\Downloads\\exemples.txt', nombre: 12, lien: 'https://a.org' }) });
  const suite = () => C.appels.filter(a => a.length > 1).at(-1), sect = c => z.parClasse('ent-' + c)[0];
  const f = sect('rate').par('form')[0];
  await f.onsubmit(evt); assert.match(sect('rate').textContent, /Écris en quelques mots/); assert.equal(suite(), undefined);
  f.par('input')[0].value = 'étudier'; await f.onsubmit(evt);
  assert.deepEqual(suite(), ['entraineur/avis', { erreurId: 'e1', attendu: 'étudier' }]); assert.equal(sect('rate').parClasse('ent-dit')[0].textContent, 'Compris !');
  await sect('rate').bouton('Oublier').onclick(); assert.deepEqual(suite(), ['entraineur/erreur', { id: 'e1', ignorer: true }]);
  await sect('appris').bouton('Retirer').onclick(); assert.deepEqual(suite(), ['entraineur/lecon', { id: 'l1', action: 'retirer' }]);
  await sect('appris').bouton('Remettre').onclick(); assert.deepEqual(suite(), ['entraineur/lecon', { id: 'l2', action: 'remettre' }]);
  await sect('valider').bouton('Oui').onclick(); assert.deepEqual(suite(), ['entraineur/exemple', { id: 'x1', decision: 'oui' }]);
  const t = sect('valider').par('textarea')[0]; t.value = 'Mieux.'; t.oninput(); await sect('valider').bouton('Oui').onclick();
  assert.deepEqual(suite(), ['entraineur/exemple', { id: 'x1', decision: 'oui', reponse: 'Mieux.' }]);
  await sect('valider').bouton('Non').onclick(); assert.deepEqual(suite(), ['entraineur/exemple', { id: 'x1', decision: 'non' }]);
  await sect('cerveau').bouton('Préparer mes exemples').onclick(); assert.deepEqual(suite(), ['entraineur/fichier', {}]);
  assert.ok(sect('cerveau').textContent.includes('C’est prêt : 12 exemples rangés dans ton dossier Téléchargements.') && sect('cerveau').textContent.includes('exemples.txt'));
  await sect('cerveau').bouton('J’ai fini').onclick(); assert.deepEqual(suite(), ['entraineur/cerveau', {}]);
  await sect('reglages').bouton('Repasser').onclick(); assert.deepEqual(suite(), ['entraineur/examen', {}]);
  const inter = sect('reglages').parClasse('ent-inter')[0]; assert.equal(inter.getAttribute('aria-checked'), 'false');
  await inter.onclick(); assert.deepEqual(suite(), ['entraineur/pause', { pause: true }]);
  assert.equal(sect('reglages').parClasse('ent-inter')[0].getAttribute('aria-checked'), 'true');
});

test('page : exemples acceptés repliés, « Retirer » pour chacun, étiquette « corrigé par toi »', async () => {
  const acceptes = Array.from({ length: 8 }, (_, i) => ({ id: 'a' + i, question: 'Question ' + i, reponse: 'Réponse ' + i, corrige: i === 1 }));
  const avec = () => etat({ acceptes, aValider: [{ id: 'x1', question: 'Une ?', reponse: 'R.', corrige: true, remplace: true }, { id: 'x2', question: 'Deux ?', reponse: 'R.' }] });
  const { C, z } = await page({ '': avec, '/exemple': () => { acceptes.splice(1, 1); return avec(); } }), s = z.parClasse('ent-valider')[0];
  const etiquettes = () => s.parClasse('ent-etat').map(n => n.textContent);
  assert.deepEqual(etiquettes(), ['corrigé par toi']); assert.match(s.textContent, /il remplace celui que tu avais accepté/);
  assert.equal(s.parClasse('ent-accepte').length, 0, 'repliés par défaut'); const b = s.bouton('Voir 8 exemples acceptés'); assert.equal(b.getAttribute('aria-expanded'), 'false');
  b.onclick(); assert.equal(s.parClasse('ent-accepte').length, 5); assert.equal(etiquettes().length, 2);
  s.bouton('Voir les 3 autres').onclick(); assert.equal(s.parClasse('ent-accepte').length, 8);
  await s.parClasse('ent-accepte')[1].bouton('Retirer').onclick();
  assert.deepEqual(C.appels.at(-1), ['entraineur/exemple', { id: 'a1', decision: 'non' }]); assert.equal(s.parClasse('ent-accepte').length, 7); assert.equal(etiquettes().length, 1);
  s.bouton('Cacher les exemples acceptés').onclick(); assert.equal(s.parClasse('ent-accepte').length, 0);
});

test('page : une erreur du moteur est dite dans la section, rien ne disparaît', async () => {
  const { z } = await page({ '': () => etat(), '/examen': () => ({ erreur: 'Je suis déjà en train de passer un examen.' }), '/lecon': () => { throw new Error('réseau'); } });
  await z.bouton('Repasser').onclick();
  const dit = z.parClasse('ent-reglages')[0].parClasse('ent-dit')[0];
  assert.equal(dit.textContent, 'Je suis déjà en train de passer un examen.'); assert.ok(dit.classList.contains('souci'));
  assert.equal(z.bouton('Repasser').disabled, false);
  await z.bouton('Retirer').onclick();
  assert.equal(z.parClasse('ent-appris')[0].parClasse('ent-dit')[0].textContent, 'Je n’y arrive pas pour le moment. Réessaie dans un instant.');
  assert.equal(z.parClasse('ent-lecon').length, 2);
});

test('page injoignable, ou réponse illisible : une phrase et « Réessayer »', async () => {
  let n = 0;
  const { z } = await page({ '': () => { if (++n === 1) throw new Error('x'); return n === 2 ? [] : etat(); } });
  assert.match(z.textContent, /Je n’arrive pas à ouvrir mes progrès/);
  await z.bouton('Réessayer').onclick();
  assert.match(z.textContent, /Je n’arrive pas à ouvrir mes progrès/);
  await z.bouton('Réessayer').onclick();
  assert.equal(z.parClasse('ent-grand').length, 2);
});

test('page vide : des phrases simples, jamais « undefined » ni « NaN »', async () => {
  const { z } = await page({ '': () => ({ erreurs: [] }) });
  for (const t of ['Je n’ai pas encore passé d’examen.', 'Rien pour l’instant.', 'Je n’ai pas encore de leçon.', 'Rien à relire.', 'Rien ne part sans toi']) assert.ok(z.textContent.includes(t), t);
  assert.ok(!/undefined|NaN|null|Infinity|\[object/.test(z.textContent));
  assert.throws(() => z.bouton('Préparer mes exemples'), /absent/, 'pas de bouton qui ne mène nulle part');
});

test('page : du HTML dans les données reste du texte, un lien piégé est refusé', async () => {
  const mal = '<img src=x onerror=alert(1)><script>alert(2)</script>';
  const { z } = await page({ '': () => etat({ resume: mal, enCours: mal, erreurs: [{ id: 'a', question: mal, probleme: mal, etat: mal, lecon: { texte: mal } }], lecons: [{ id: 'b', type: 'constructor', texte: mal, pourquoi: mal }], aValider: [{ id: 'c', question: mal, reponse: mal }], cerveau: { etat: mal, texte: mal, lien: 'javascript:alert(1)' } }) });
  assert.equal(z.par('img').length + z.par('script').length, 0);
  assert.ok(z.textContent.includes('<img src=x onerror=alert(1)>'));
  assert.ok(z.tous().every(n => !Object.keys(n.attrs).some(k => /^on/i.test(k))));
  assert.equal(z.bouton('Ouvrir l’atelier gratuit').tag, 'button', 'pas de lien');
  assert.ok(!z.textContent.includes('function Object'));
  const C = charger({ '/avis': () => ({ texte: mal }) }), c = chat(C, [['moi', mal], ['lion', 'r']]);
  await c.barre.bouton('Bonne réponse').onclick();
  assert.equal(c.fil.par('img').length, 0); assert.equal(C.appels[0][1].question, mal);
});

test('relecture toutes les 5 s : seulement pendant un examen, page visible, sans perdre ce qu’on écrit', async () => {
  let enCours = 'Je repasse mon examen…', lu = 0;
  const { C, z } = await page({ '': () => { lu++; return etat({ enCours, erreurs: [{ id: 'e1', question: 'q' + lu, etat: 'a-apprendre' }] }); } });
  assert.equal(z.parClasse('ent-cours')[0].hidden, false);
  assert.equal(z.bouton('Repasser').disabled, true);
  assert.equal(C.minuteurs[0][1], 5000);
  const champ = z.par('input')[0]; champ.value = 'je tape'; champ.oninput(); champ.focus();
  const tic = async () => { C.minuteurs.shift()[0](); await repos(); };
  await tic();
  assert.equal(lu, 2);
  assert.notEqual(z.par('input')[0], champ);
  assert.equal(z.par('input')[0].value, 'je tape'); assert.equal(actif, z.par('input')[0]);
  document.hidden = true; await tic(); document.hidden = false;
  assert.equal(lu, 2, 'fenêtre cachée : rien n’est demandé'); assert.equal(C.minuteurs.length, 1);
  z.detache = true; await tic();
  assert.equal(lu, 2); assert.equal(C.minuteurs.length, 0, 'page quittée : on arrête');
  z.detache = false; enCours = null; await C.pageEntraineur(z);
  assert.equal(C.minuteurs.length, 0); assert.equal(z.parClasse('ent-cours')[0].hidden, true);
});
