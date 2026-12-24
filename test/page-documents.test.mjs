// Séance 29 : lire tes documents. La page montre où Léo l'a lu, si quelque chose est parti en ligne,
// et le document dont on parle. On EXÉCUTE le vrai bloc de public/tableau.html, avec les vraies envoyer(),
// ouvrirSession(), nouvelleSession() et afficherMessage(), dans node:vm avec un petit faux DOM (zéro dépendance).
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { fileURLToPath } from 'node:url';
import vm from 'node:vm';

const html = readFileSync(fileURLToPath(new URL('../public/tableau.html', import.meta.url)), 'utf8');
const entre = (a, b) => { const i = html.indexOf(a); assert.ok(i >= 0, a); const j = html.indexOf(b, i); assert.ok(j > i, b); return html.slice(i, j); };
const ligne = debut => { const i = html.indexOf(debut); assert.ok(i >= 0, debut); return html.slice(i, html.indexOf('\n', i)); };
const REPERE = '/* ---- Séance 29 : lire tes documents ---- */', FIN = '/* ---- fin Séance 29 documents ---- */';
const CSS_REPERE = '/* Séance 29 : lire tes documents (', CSS_FIN = '/* fin Séance 29 : lire tes documents */';
const bloc = entre(REPERE, FIN), css = entre(CSS_REPERE, CSS_FIN);
const plat = x => JSON.parse(JSON.stringify(x));

// ---------- Un faux DOM minimal ----------
class Noeud {
  constructor(tag) { this.tag = tag; this.children = []; this.parent = null; this.attrs = {}; this.style = {}; this.dataset = {}; this.textContent = ''; this.hidden = false; this.value = ''; }
  get classe() { return (this.attrs.class || '').split(/\s+/); }
  setAttribute(k, v) { this.attrs[k] = String(v); }
  append(...k) { for (let x of k) { if (typeof x === 'string') { const t = new Noeud('#texte'); t.textContent = x; x = t; } x.remove(); x.parent = this; this.children.push(x); } }
  replaceChildren(...k) { this.children = []; this.append(...k); }
  after(x) { x.remove(); x.parent = this.parent; this.parent.children.splice(this.parent.children.indexOf(this) + 1, 0, x); }
  remove() { if (this.parent) { this.parent.children = this.parent.children.filter(c => c !== this); this.parent = null; } }
  focus() { this.focalise = true; }
  tous() { return this.children.flatMap(c => [c, ...c.tous()]); }
  trouver(cls) { return this.tous().filter(n => n.classe.includes(cls)); }
  querySelectorAll(sel) { assert.equal(sel, '.msg.lion'); return this.tous().filter(n => n.classe.includes('msg') && n.classe.includes('lion')); }
  get texte() { return this.textContent + this.children.map(c => c.texte).join(''); }
}

function page({ reponse = { texte: 'ok' }, session = null, jointes = [], ouvrirRend = { message: 'ok' } } = {}) {
  const rien = () => {}, journal = { api: [], dire: [] }, fil = new Noeud('div');
  const elements = { '#saisie': new Noeud('input'), '#docsOuverts': new Noeud('div'), '#titreSession': new Noeud('div') };
  elements['#docsOuverts'].hidden = true;
  const bulle = (qui, texte = '') => { const b = new Noeud('div'); b.setAttribute('class', 'msg ' + qui); b.textContent = texte; fil.append(b); return b; };
  const ctx = vm.createContext({
    document: { createElement: t => new Noeud(t) }, $: s => elements[s] || null, fil, bulle, JETON: 'jeton', encodeURIComponent, Date,
    dire: async (...a) => { journal.dire.push(a); bulle('lion', a[0]); },
    api: async (chemin, corps) => { journal.api.push([chemin, corps]); return chemin === 'discuter' ? reponse : chemin.startsWith('fichier/') ? ouvrirRend : session; },
    enAttenteJointes: () => jointes, joints: [], bullePieces: rien, masquer: t => t, viderJointes: rien, humeur: rien, travailEnCours: () => rien,
    SESSION: null, garder: rien, rafraichir: async () => {}, afficherFichiers: rien, afficherSessionsTrouvees: rien, carteArtefact: rien, ouvrirArtefact: rien,
    mode: rien, illus: () => null, formulaire: rien, chantier: rien, setTimeout: rien, reglerMode: rien, fermerTiroir: rien, poserSources: rien, carteBulleFigee: rien,
  });
  vm.runInContext([ligne('function el('), ligne('function lienFichier('), ligne('const typeDeNom='), ligne('const extDe='), ligne('const classeExt='), bloc,
    entre('async function envoyer(', '/* ================= SESSIONS DE DISCUSSION'), entre('function afficherMessage(', 'function afficherSessionsTrouvees('),
    'Object.assign(globalThis,{poserLecture,reglerDocuments,fermerDocuments,envoyer,ouvrirSession,nouvelleSession,afficherMessage,classeExt});'].join('\n'), ctx);
  return Object.assign(ctx, { journal, elements, pastille: elements['#docsOuverts'], poser: r => ctx.poserLecture(bulle('lion', 'x'), r) });
}
const ext = (doc, lieu, texte, plus) => ({ doc, lieu, texte, ...plus });

test('documents : repères uniques, jamais d’écriture HTML brute', () => {
  for (const r of [REPERE, FIN, CSS_REPERE, CSS_FIN, 'id="docsOuverts"']) assert.equal(html.split(r).length, 2, `repère unique : ${r}`);
  assert.ok(html.indexOf(CSS_FIN) < html.indexOf('</style>'));
  assert.ok(!/innerHTML|insertAdjacentHTML|outerHTML|document\.write/.test(bloc));
});

test('documents : « Où je l’ai lu » juste sous la bulle, lieu en gras, extrait entre guillemets, en texte brut', () => {
  const P = page(), piege = '<img src=x onerror=alert(1)>';
  const z = P.poser({ extraits: [ext('contrat.pdf', 'page 2', 'Le loyer est de 650 €'), ext('contrat.pdf', 'page 4', piege)], lecture: { ou: 'pc', documents: [{ nom: 'contrat.pdf' }] } });
  assert.equal(P.fil.children[1], z, 'sous la bulle');
  const d = z.children[0]; assert.equal(d.tag, 'details'); assert.equal(d.open, true, '2 extraits : ouvert');
  assert.ok(d.texte.startsWith('Où je l’ai lu'));
  assert.deepEqual(z.tous().filter(n => n.tag === 'b').map(n => n.texte), ['page 2', 'page 4'], 'un seul document : son nom n’est pas répété');
  assert.ok(z.texte.includes('« Le loyer est de 650 € »') && z.texte.includes(`« ${piege} »`));
  assert.ok(!z.tous().some(n => n.tag === 'img'));
  assert.ok(z.texte.endsWith('Lu sur ton PC, rien n’est parti en ligne.'));
});

test('documents : plusieurs documents → leur nom ; plus de 2 extraits → fermé ; 6 lignes au plus', () => {
  const P = page();
  const z = P.poser({ extraits: Array.from({ length: 9 }, (_, i) => ext(i % 2 ? 'a.pdf' : 'b.docx', 'page ' + i, 't')) });
  assert.equal(z.children[0].open, false);
  const l = z.tous().filter(n => n.tag === 'b').map(n => n.texte);
  assert.equal(l.length, 6); assert.deepEqual(l.slice(0, 2), ['b.docx · page 0', 'a.pdf · page 1']);
});

test('documents : « Voir » ouvre le PDF à la bonne page dans un nouvel onglet, « Ouvrir » passe par le PC', async () => {
  const P = page({ ouvrirRend: { erreur: 'Fichier introuvable.' } });
  const z = P.poser({ extraits: [ext('c.pdf', 'page 2', 't', { chemin: '/d/c é.pdf', page: 2 }), ext('n.txt', 'ligne 3', 't', { chemin: '/d/n.txt', page: 3 }), ext('v.xlsx', 'case D12', 't', { chemin: '/d/v.xlsx' }), ext('s.docx', 'titre', 't')] });
  const [a, b, c, ...reste] = z.trouver('lu-voir'); assert.equal(reste.length, 0, 'sans chemin : pas de bouton');
  assert.equal(a.tag, 'a'); assert.equal(a.texte, 'Voir'); assert.equal(a.attrs.href, '/api/fichier?j=jeton&c=' + encodeURIComponent('/d/c é.pdf') + '#page=2');
  assert.equal(a.attrs.target, '_blank'); assert.equal(a.attrs.rel, 'noopener noreferrer'); assert.ok(a.attrs['aria-label'].includes('c.pdf, page 2'));
  assert.ok(b.attrs.href.endsWith('n.txt'), '#page seulement pour un PDF');
  assert.equal(c.tag, 'button'); assert.equal(c.texte, 'Ouvrir');
  await c.onclick();
  assert.deepEqual(plat(P.journal.api), [['fichier/ouvrir', { chemin: '/d/v.xlsx' }]]);
  assert.equal(P.journal.dire[0][0], 'Fichier introuvable.');
  // Un script, une page web ou un fichier Office avec macros ne se lance jamais d'ici : seulement son dossier.
  for (const nom of ['a.bat', 'a.ps1', 'a.sh', 'a.xlsm', 'a.docm', 'a.pptm', 'a.html', 'a.js']) {
    const Q = page({}), [d] = Q.poser({ extraits: [ext(nom, 'ligne 1', 't', { chemin: '/d/' + nom })] }).trouver('lu-voir');
    assert.equal(d.texte, 'Voir le dossier', nom); await d.onclick(); assert.deepEqual(plat(Q.journal.api), [['fichier/montrer', { chemin: '/d/' + nom }]]);
  }
});

test('documents : la page ne dit jamais « rien n’est parti » sans que le moteur l’ait dit', () => {
  const P = page();
  assert.equal(P.poser({ lecture: { ou: 'en-ligne', service: 'OpenRouter', documents: [{ nom: 'a' }] } }).texte, 'Des morceaux de ce document sont partis chez OpenRouter, avec ton accord.');
  assert.ok(P.poser({ lecture: { ou: 'en-ligne', service: 'Groq', documents: [{}, {}] } }).texte.includes('de ces documents'));
  assert.ok(P.poser({ lecture: { ou: 'en-ligne' } }).texte.includes('un cerveau en ligne'));
  for (const lecture of [undefined, null, {}, { ou: 'autre' }, 'pc']) assert.equal(P.poser({ lecture }), null);
  for (const extraits of ['x', {}, [null, 3, {}]]) assert.equal(P.poser({ extraits }), null, 'données abîmées : rien');
});

test('documents : pastille « On parle de » ; vide → disparaît, absent → ne bouge pas', async () => {
  const P = page({ reponse: { texte: 'a', documentsOuverts: [{ nom: 'contrat.pdf' }], extraits: [ext('contrat.pdf', 'page 1', 't')] } });
  await P.envoyer('Quel loyer ?');
  assert.equal(P.pastille.hidden, false); assert.ok(P.pastille.texte.startsWith('On parle de : contrat.pdf'));
  assert.equal(P.fil.trouver('lu-leo').length, 1, 'envoyer() pose les extraits');
  P.reglerDocuments(undefined); assert.equal(P.pastille.hidden, false);
  P.reglerDocuments([{ nom: 'a' }, { nom: 'b' }, { nom: 'c' }, { nom: 'd' }]); assert.ok(P.pastille.texte.includes('a, b et 2 autres'));
  P.reglerDocuments([]); assert.equal(P.pastille.hidden, true); assert.equal(P.pastille.children.length, 0);
});

test('documents : la croix envoie « Ferme le document » et garde le brouillon', async () => {
  const P = page({ reponse: { texte: 'fait', documentsOuverts: [] } });
  P.reglerDocuments([{ nom: 'contrat.pdf' }]); P.elements['#saisie'].value = 'mon brouillon';
  const x = P.pastille.tous().find(n => n.tag === 'button'); assert.equal(x.attrs['aria-label'], 'Fermer le document');
  assert.equal(await x.onclick(), true);
  assert.equal(P.journal.api[0][1].message, 'Ferme le document');
  assert.equal(P.elements['#saisie'].value, 'mon brouillon'); assert.equal(P.elements['#saisie'].focalise, true);
  assert.equal(P.pastille.hidden, true);
  const Q = page({ jointes: [{ id: 'p1' }] });
  assert.equal(await Q.fermerDocuments(), false, 'un fichier en attente ne part pas avec la croix');
  assert.equal(Q.journal.api.length, 0);
});

test('documents : à l’ouverture d’une discussion, la pastille revient si le document a moins de 24 h', async () => {
  const s = quand => ({ id: 's', titre: 'T', messages: [{ qui: 'lion', texte: 'x', extraits: [ext('contrat.pdf', 'page 2', 't')], lecture: { ou: 'pc' } }], conversation: { document: { refs: [{ nom: 'contrat.pdf' }], quand } } });
  const P = page({ session: s(Date.now() - 36e5) }); await P.ouvrirSession('s');
  assert.equal(P.pastille.hidden, false);
  assert.ok(P.fil.trouver('lu-leo')[0].texte.includes('page 2'), 'les messages relus gardent leurs extraits');
  await P.nouvelleSession(false); assert.equal(P.pastille.hidden, true, 'nouvelle discussion');
  for (const vieux of [s(Date.now() - 25 * 36e5), s(undefined), { id: 's', titre: 'T', messages: [] }]) {
    const Q = page({ session: vieux }); Q.reglerDocuments([{ nom: 'autre.pdf' }]); await Q.ouvrirSession('s');
    assert.equal(Q.pastille.hidden, true, 'le document d’une autre discussion ne reste pas');
  }
});

test('documents : étiquettes de fichiers et style (téléphone, clavier, mouvement réduit)', () => {
  const P = page(), c = n => P.classeExt(n).trim();
  assert.equal(c('a.PDF'), 'etq ext-pdf'); assert.equal(c('a.docx'), 'etq ext-word'); assert.equal(c('a.xlsx'), 'etq ext-excel'); assert.equal(c('a.pptx'), 'etq ext-diapo'); assert.equal(c('a.zip'), 'etq');
  assert.ok(html.includes('PDF, Word, Excel, PowerPoint, photo, vidéo… (2 Go max)'));
  assert.equal((css.match(/min-height:40px/g) || []).length, 2, 'titre repliable et boutons ≥ 40 px');
  assert.ok(css.includes('.docs-ouverts button::after{content:"";position:absolute;inset:-6px}'), 'croix de 28 px, zone de 40 px');
  assert.ok(css.includes('@media (prefers-reduced-motion:reduce){.lu-leo{animation:none!important}'));
  assert.ok(!/violet|purple|magenta|yellow|gold/i.test(css));
});
