// Séance 19 : les agents proposent des outils gratuits. Chaque proposition est une carte Oui / Non
// dans le bureau ; rien ne s'installe sans le oui. On lit public/tableau.html comme les autres tests de page.
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { fileURLToPath } from 'node:url';

const html = readFileSync(fileURLToPath(new URL('../public/tableau.html', import.meta.url)), 'utf8');
const REPERE = '/* ---- Séance 19 : outils proposés ---- */';
const FIN = '/* ---- fin Séance 19 ---- */';
const CSS_REPERE = '/* Séance 19 : outils proposés (blanc, gris clair, vert) */';
const CSS_FIN = '/* fin Séance 19 : outils proposés */';
const debut = html.indexOf(REPERE), fin = html.indexOf(FIN);
const bloc = html.slice(debut, fin + FIN.length);
const css = html.slice(html.indexOf(CSS_REPERE), html.indexOf(CSS_FIN) + CSS_FIN.length);

test('outils : repères uniques, bloc hors de pageAgents et des zones des séances 16 à 18', () => {
  for (const r of [REPERE, FIN, CSS_REPERE, CSS_FIN]) assert.equal(html.split(r).length, 2, `repère unique : ${r}`);
  assert.ok(debut > 0 && fin > debut && css.length > 100);
  const s16 = html.indexOf('/* ---- Séance 16'), pa = html.indexOf('async function pageAgents(');
  assert.ok(!(debut > s16 && debut < pa), 'rien entre le repère Séance 16 et pageAgents');
  const i = html.indexOf('async function pageAgents('), j = html.indexOf('/* ---- Séance 17', i);
  assert.ok(!html.slice(i, j).includes('Outils proposés par l’équipe'), 'le panneau ne vit pas dans pageAgents');
  assert.ok(debut > html.indexOf('/* ---- fin Séance 18 pièces ---- */'), 'après les pièces de la séance 18');
  assert.ok(fin < html.indexOf('/* ================= LE BUREAU EN DIRECT (séance 13)'), 'avant le bureau en direct');
  const c18 = html.indexOf('/* Séance 18 : pièces du bureau */'), a = html.indexOf('/* ---------- agents ---------- */', c18);
  const c17 = html.indexOf('/* Séance 17 : salle de réunion'), ch = html.indexOf('/* ---------- chantier', c17);
  const ci = html.indexOf(CSS_REPERE);
  assert.ok(!(ci > c18 && ci < a) && !(ci > c17 && ci < ch), 'CSS hors des zones testées des séances 17 et 18');
});

test('outils : le bureau affiche le panneau, le tableau le nourrit', () => {
  const i = html.indexOf('function bureau(v){'), b = html.slice(i, html.indexOf('\nfunction ', i + 10));
  assert.ok(/panneauOutils\(\),(panneauVitrine\(\),)?fiche/.test(b), 'panneau ajouté au bureau, avant la fiche (la vitrine de la séance 20 peut suivre)');
  const r = html.slice(html.indexOf('async function rafraichir(){'), html.indexOf('async function choisir('));
  assert.ok(r.includes('try{outilsRecoit(cartes)}catch{}'), 'chaque rafraîchissement passe les cartes au panneau');
});

test('outils : routes du contrat appelées, chaque appel rattrapé', () => {
  assert.ok(bloc.includes("api('decider/'+encodeURIComponent(String(c.id)),{decision})"), 'réponse par la route des cartes');
  assert.ok(bloc.includes("api('agents/outils')"), 'liste des propositions');
  assert.ok(bloc.includes("c.module==='outils-proposes'"));
  const appels = bloc.match(/await api\(/g) || [];
  const rattrapes = bloc.match(/await api\([^;]*?\.catch\(/g) || [];
  assert.ok(appels.length >= 2);
  assert.equal(rattrapes.length, appels.length, 'chaque appel réseau a son .catch (ancien Léo sans route)');
});

test('outils : textes, boutons et accessibilité', () => {
  for (const t of ['Outils proposés par l’équipe', 'Rien ne s’installe sans ton oui.', 'Oui, installer', 'Non merci', "'conseillé par '",
    "'Licence'", "'Source officielle'", "'Prix'", 'installation en cours', "'installé'", "'pas installé : '", 'Idée d’outil'])
    assert.ok(bloc.includes(t), `manque : ${t}`);
  assert.ok(bloc.includes("'aria-label':texteOui+' '+nom") && bloc.includes("'aria-label':'Non merci, ne pas installer '+nom"), 'aria-label avec le nom de l’outil');
  assert.ok(bloc.includes("texteOui=estLienOutil(c)?'Oui, ouvrir la page':'Oui, installer'"), 'outil « lien » : le bouton dit qu’il ouvre la page');
  assert.ok(bloc.includes("const estLienOutil=c=>c?.donnees?.type==='lien';"));
  assert.ok(bloc.includes("el('span',{class:'idee-outil','aria-hidden':'true'}"), 'ampoule décorative cachée aux lecteurs d’écran');
  assert.ok(bloc.includes("role:'region','aria-label':'Outils proposés par l’équipe'"));
});

test('sécurité : textContent seulement, jamais de HTML ni de lien pour la source', () => {
  for (const x of ['innerHTML', 'insertAdjacentHTML', 'outerHTML', 'href', "el('a'"]) assert.ok(!bloc.includes(x), `interdit : ${x}`);
  assert.ok(bloc.includes('n.textContent=String(valeur'), 'les textes passent par textContent');
  assert.ok(bloc.includes("infoOutil(c,'licenceTexte','Licence :')") && bloc.includes("infoOutil(c,'source','Source officielle :')"), 'la licence en mots simples, comme sur la carte');
  assert.ok(bloc.includes("texteOutil('p','op-pourquoi',c.resume"), 'le pourquoi par textContent');
});

test('NOMS et journal en direct : le module et les 3 événements', () => {
  const n = html.slice(html.indexOf('const NOMS='), html.indexOf('};', html.indexOf('const NOMS=')));
  assert.ok(n.includes("'outils-proposes':'Outils proposés par l’équipe'"));
  assert.ok(n.includes("boutique:'Outils conseillés par les IA'"), 'deux noms bien distincts');
  const i = html.indexOf('const PHRASES_DIRECT='), p = html.slice(i, html.indexOf('};', i));
  for (const k of ["'outil-propose':", "'outil-ecarte':", "'outil-reponse':", "'outil-reponse-oui':", "'outil-reponse-non':"]) assert.ok(p.includes(k), `manque : ${k}`);
  const rec = html.slice(html.indexOf('function recevoir(l){'), html.indexOf('async function embauche('));
  assert.ok(rec.includes("l.quoi==='outil-reponse'&&(l.statut==='oui'||l.statut==='non')?'outil-reponse-'+l.statut:l.quoi"), 'phrase selon oui / non');
  assert.ok(rec.includes("/^outil-/.test(l.quoi)&&l.quoi!=='outil-ecarte'&&typeof chargerOutils==='function')chargerOutils()"), 'le panneau se met à jour, sauf pour un outil écarté');
});

test('couleurs : blanc, gris clair, vert ; mouvement réduit respecté ; thème sombre', () => {
  for (const x of [css, bloc]) {
    assert.ok(!/#(7c3aed|8b5cf6|a855f7|9333ea|6d28d9|ffeb3b|ffff00|facc15|fde047|ffd54a|f3c969)/i.test(x));
    assert.ok(!/\b(purple|violet|yellow|magenta|fuchsia|gold)\b/i.test(x));
  }
  for (const l of css.split('\n').filter(x => x.trim() && !x.startsWith('/*') && !x.startsWith('@')))
    assert.ok(/^(\.outils-prop|\.pers \.idee-outil|html\[data-theme=sombre\] \.pers \.idee-outil)/.test(l), 'règles préfixées : ' + l.slice(0, 50));
  assert.ok(/@media \(prefers-reduced-motion:reduce\)\{\.pers \.idee-outil\{animation:none!important\}\}/.test(css));
  assert.ok(css.includes('html[data-theme=sombre]'));
  assert.ok(/\.pers \.idee-outil\{[^}]*pointer-events:none/.test(css), 'l’ampoule ne bloque pas le clic');
  assert.equal(html.split('@keyframes b19-idee{').length, 2);
});

test('le JavaScript du bloc se lit sans erreur', () => {
  assert.doesNotThrow(() => new Function(bloc));
});

test('panneau : propositions, réponse Oui, échec réseau, panneau caché', async () => {
  class N {
    constructor(t) { this.tag = t; this.attrs = {}; this.kids = []; this.isConnected = true; this.hidden = false; }
    setAttribute(k, v) { this.attrs[k] = String(v); }
    append(...k) { this.kids.push(...k.map(x => typeof x === 'string' ? { texte: x } : x)); }
    replaceChildren(...k) { this.kids = []; this.append(...k); }
    get textContent() { return this.kids.map(k => k.texte ?? k.textContent).join(''); }
    set textContent(v) { this.kids = [{ texte: String(v) }]; }
  }
  const document = { createElement: t => new N(t) };
  const el = (t, a = {}, ...e) => { const n = document.createElement(t); for (const [k, v] of Object.entries(a)) k.startsWith('on') ? n[k] = v : n.setAttribute(k, v); n.append(...e.filter(x => x !== '' && x != null)); return n; };
  const appels = [];
  let routeOutils = null, reponse = { statut: 'fait' }, liberer;
  const api = (c, b) => { appels.push([c, b]); if (c === 'agents/outils') return routeOutils ? Promise.resolve(routeOutils) : Promise.reject(new Error('404'));
    return new Promise((ok, ko) => { liberer = () => reponse instanceof Error ? ko(reponse) : ok(reponse); }); };
  const f = new Function('el', 'api', 'document', 'setTimeout', bloc + '\nreturn {panneauOutils,outilsRecoit,marquerIdees};');
  const { panneauOutils, outilsRecoit } = f(el, api, document, () => 0);
  const p = panneauOutils();
  await new Promise(r => setImmediate(r));
  assert.equal(p.hidden, true, 'ancien Léo sans route et aucune proposition : panneau caché, pas d’erreur');
  const carte = (id, statut, nom, extra = {}) => ({ id, module: 'outils-proposes', statut, titre: `Rédac te propose ${nom}`, resume: '<b>pour</b> prendre des notes',
    details: ['Licence : MIT', 'Source officielle : https://exemple.org/<script>', 'Prix : gratuit', 'Commande : winget install X'],
    donnees: { id: 'o-' + id, nom, agent: 'leo-redac', agentNom: 'Rédac', licence: 'MIT', licenceTexte: 'Libre et gratuit (MIT)', source: 'https://exemple.org/<script>', type: 'appli' }, ...extra });
  outilsRecoit([carte('c1', 'attente', 'Obsidian'), carte('c2', 'plus-tard', 'Zotero'), { id: 'x', module: 'mails', statut: 'attente' }, carte('c3', 'efface', 'Vieux')]);
  assert.equal(p.hidden, false);
  const tout = () => JSON.stringify(p, (k, v) => typeof v === 'function' ? undefined : v);
  for (const t of ['Obsidian', 'conseillé par Rédac', '<b>pour</b> prendre des notes', 'Libre et gratuit (MIT)', 'https://exemple.org/<script>', 'gratuit', 'Zotero', 'Mis de côté', 'Rien ne s’installe sans ton oui.'])
    assert.ok(tout().includes(JSON.stringify(t).slice(1, -1)), `manque : ${t}`);
  assert.ok(!tout().includes('Vieux'), 'carte effacée ignorée');
  const boutons = (n, out = []) => { if (n?.kids) { if (n.tag === 'button') out.push(n); n.kids.forEach(k => boutons(k, out)); } return out; };
  let bs = boutons(p);
  assert.equal(bs.length, 4, 'Oui / Non pour chaque proposition');
  assert.equal(bs[0].attrs['aria-label'], 'Oui, installer Obsidian');
  // Clic Oui : seuls les boutons de cette proposition sont désactivés pendant la requête.
  const enCours = bs[0].onclick();
  assert.equal(bs[0].disabled, true); assert.equal(bs[1].disabled, true);
  assert.notEqual(bs[2].disabled, true, 'l’autre proposition reste cliquable');
  assert.deepEqual(appels.at(-1), ['decider/c1', { decision: 'oui' }]);
  routeOutils = { registre: [], cartes: [carte('c1', 'fait', 'Obsidian'), carte('c2', 'plus-tard', 'Zotero')] };
  const avantLecture = appels.filter(a => a[0] === 'agents/outils').length;
  liberer(); await enCours;
  assert.equal(appels.filter(a => a[0] === 'agents/outils').length - avantLecture, 1, 'le panneau n’est relu qu’une fois après un clic');
  assert.ok(tout().includes('Obsidian — installé'), 'état final affiché en petit');
  bs = boutons(p);
  assert.equal(bs.length, 2, 'plus de boutons pour Obsidian');
  // Échec réseau : message, boutons rendus.
  reponse = new Error('réseau');
  const essai = bs[1].onclick(); liberer(); await essai;
  assert.ok(tout().includes('Ta réponse n’est pas partie. Réessaie.'));
  assert.ok(boutons(p).every(b => !b.disabled), 'boutons réactivés');
  // Ancien Léo sans route : la réponse s'affiche quand même (état local).
  routeOutils = null; reponse = { statut: 'non' };
  const sansRoute = boutons(p)[1].onclick(); liberer(); await sansRoute;
  assert.ok(tout().includes('Zotero — tu as dit non'), 'état local affiché sans la route');
  // Plus aucune proposition ni suivi : caché.
  outilsRecoit([]);
  assert.equal(p.hidden, true);
});

test('ampoule : posée sur l’agent qui propose, retirée ensuite', () => {
  const pers = id => ({ dataset: { id }, classes: new Set(), kids: [], classList: { toggle(c, o) { o ? this.s.add(c) : this.s.delete(c); } },
    querySelector(s) { return this.kids.find(k => k.cls === 'idee-outil') || null; }, append(k) { this.kids.push(k); } });
  const a = pers('leo-redac'), b = pers('leo-testeur');
  a.classList.s = new Set(); b.classList.s = new Set();
  const racine = { querySelectorAll: () => [a, b] };
  const el = (t, at = {}) => { const n = { tag: t, cls: at.class, attrs: at, remove() { a.kids = a.kids.filter(k => k !== n); } }; return n; };
  const f = new Function('el', 'api', 'document', 'setTimeout', bloc + '\nreturn {outilsRecoit,marquerIdees};');
  const { outilsRecoit, marquerIdees } = f(el, () => Promise.reject(new Error('x')), { querySelectorAll: () => [a, b] }, () => 0);
  outilsRecoit([{ id: 'c1', module: 'outils-proposes', statut: 'attente', donnees: { agent: 'leo-redac', nom: 'Obsidian' } }]);
  assert.equal(marquerIdees(racine), 1);
  assert.ok(a.classList.s.has('a-une-idee') && a.kids.length === 1 && a.kids[0].attrs['aria-hidden'] === 'true');
  assert.equal(b.kids.length, 0);
  outilsRecoit([{ id: 'c1', module: 'outils-proposes', statut: 'non', donnees: { agent: 'leo-redac' } }]);
  assert.equal(marquerIdees(racine), 0);
  assert.equal(a.kids.length, 0, 'ampoule retirée quand plus rien n’attend');
});

test('outil « lien » (GIMP, ComfyUI, VoiceStudio) : « Oui, ouvrir la page », puis « installe-le toi-même »', () => {
  class N {
    constructor(t) { this.tag = t; this.attrs = {}; this.kids = []; this.hidden = false; }
    setAttribute(k, v) { this.attrs[k] = String(v); }
    append(...k) { this.kids.push(...k.map(x => typeof x === 'string' ? { texte: x } : x)); }
    replaceChildren(...k) { this.kids = []; this.append(...k); }
    get textContent() { return this.kids.map(k => k.texte ?? k.textContent).join(''); }
    set textContent(v) { this.kids = [{ texte: String(v) }]; }
  }
  const document = { createElement: t => new N(t) };
  const el = (t, a = {}, ...e) => { const n = document.createElement(t); for (const [k, v] of Object.entries(a)) k.startsWith('on') ? n[k] = v : n.setAttribute(k, v); n.append(...e.filter(x => x !== '' && x != null)); return n; };
  const f = new Function('el', 'api', 'document', 'setTimeout', bloc + '\nreturn {ligneOutil,etatOutil};');
  const { ligneOutil, etatOutil } = f(el, () => Promise.reject(new Error('x')), document, () => 0);
  const carte = (type, statut) => ({ id: 'c-' + type, module: 'outils-proposes', statut, donnees: { id: 'gimp', nom: 'GIMP', type } });
  const boutons = (n, out = []) => { if (n?.kids) { if (n.tag === 'button') out.push(n); n.kids.forEach(k => boutons(k, out)); } return out; };
  const [oui] = boutons(ligneOutil(carte('lien', 'attente')));
  assert.equal(oui.textContent, 'Oui, ouvrir la page');
  assert.equal(oui.attrs['aria-label'], 'Oui, ouvrir la page GIMP');
  assert.equal(etatOutil(carte('lien', 'fait')), 'page officielle ouverte : installe-le toi-même');
  const [ouiLogiciel] = boutons(ligneOutil(carte('logiciel', 'attente')));
  assert.equal(ouiLogiciel.textContent, 'Oui, installer');
  assert.equal(etatOutil(carte('logiciel', 'fait')), 'installé');
});
