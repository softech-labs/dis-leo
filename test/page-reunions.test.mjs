// Séance 17 : la salle de réunion de la page « Mon entreprise » (ordre du jour, tour de table,
// questions Oui / Non, compte rendu). On lit public/tableau.html comme les autres tests de page.
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { fileURLToPath } from 'node:url';

const html = readFileSync(fileURLToPath(new URL('../public/tableau.html', import.meta.url)), 'utf8');
const REPERE = '/* ---- Séance 17 : réunions entre agents (ordre du jour, tour de table, questions Oui / Non, compte rendu) ---- */';
const FIN = '/* ---- fin Séance 17 ---- */';
const debut = html.indexOf(REPERE), fin = html.indexOf(FIN);
const bloc = html.slice(debut, fin + FIN.length);
const cssDebut = html.indexOf('/* Séance 17 : salle de réunion');
const css = html.slice(cssDebut, html.indexOf('/* ---------- chantier', cssDebut));

test('réunions : les deux repères sont là, une seule fois, hors de la zone Séance 16 → pageAgents', () => {
  assert.ok(debut > 0 && fin > debut, 'bloc séance 17 présent');
  assert.equal(html.split(REPERE).length, 2, 'repère de début unique');
  assert.equal(html.split(FIN).length, 2, 'repère de fin unique');
  const s16 = html.indexOf('/* ---- Séance 16'), pa = html.indexOf('async function pageAgents(');
  assert.ok(s16 > 0 && pa > s16);
  assert.ok(!(debut > s16 && debut < pa), 'le bloc ne doit pas casser le découpage du test séance 16');
});

test('réunions : les routes du contrat sont appelées', () => {
  assert.ok(bloc.includes("api('agents/reunion',{sujet:"), 'POST agents/reunion avec le sujet');
  assert.ok(bloc.includes('points}'), 'les points de l’ordre du jour partent avec');
  assert.ok(bloc.includes("api('agents/reunions')"), 'liste des réunions');
  assert.ok(bloc.includes("api('agents/reunion/'+encodeURIComponent("), 'une réunion par son id, encodé');
  assert.ok(bloc.includes("api('decider/'+encodeURIComponent(String(q.carte)),{decision})"), 'réponse par la route des cartes');
  assert.ok(bloc.includes('.slice(0,5)'), 'les 5 dernières réunions');
});

test('réunions : textes et boutons attendus', () => {
  for (const t of ['Salle de réunion', 'Léo réunit l’équipe : chacun dit ce qu’il a fait, ce qui le bloque et sa question. Rien ne sort de ton PC.',
    "maxlength:'120'", "placeholder:'Point d’équipe'", 'Laisse vide : Léo prépare l’ordre du jour.', 'Réunir l’équipe',
    "'Oui')", "'Non')", 'Voir le compte rendu', 'ouvrirArtefact(r.artefact.id)', 'Notes prises par ', 'Ordre du jour', 'Tour de table',
    "'Fait : '", "'Bloque : '", "'Question : '", 'Questions pour toi', 'Tu as dit oui.', 'Tu as dit non.', 'Déjà posée : réponds sur le tableau.', 'Réunions passées'])
    assert.ok(bloc.includes(t), `manque : ${t}`);
  assert.ok(bloc.includes('function salleDeReunion(') && bloc.includes('function afficherReunion(r)'));
  assert.ok(bloc.includes("el('section',{class:'pp-bloc reunion'"), 'section de classe reunion');
  assert.ok(bloc.includes('bouton.disabled=true') && bloc.includes('bouton.disabled=false'), 'bouton désactivé pendant la requête');
  assert.ok(bloc.includes("el('ol',{class:'reu-odj'}"), 'ordre du jour numéroté');
});

test('réunions : l’écran envoie 6 points au plus, coupés à 120', () => {
  assert.ok(bloc.includes('.slice(0,6).map(s=>s.slice(0,120))'));
  assert.ok(bloc.includes("placeholder:'Un point par ligne (6 au plus)'"));
  assert.ok(bloc.includes('filet de sécurité'), 'la branche « Déjà posée » est expliquée');
});

test('réunions : une carte en échec ou sans statut connu = échec, les boutons reviennent', () => {
  assert.ok(bloc.includes("res.statut==='echec'"));
  assert.ok(bloc.includes("!['fait','oui','non'].includes(res.statut)"));
  assert.ok(bloc.includes('Cette question n’est plus sur le tableau.'));
});

test('réunions : Oui / Non seulement si pas de réponse et une carte ; erreurs rattrapées', () => {
  assert.ok(bloc.includes("q?.reponse==='oui'||q?.reponse==='non'"));
  assert.ok(bloc.includes('q?.carte==null'));
  assert.ok(bloc.includes('r.erreur') && bloc.includes('res.erreur'), 'les erreurs sont montrées');
  const appels = bloc.match(/await api\(/g) || [];
  const rattrapes = bloc.match(/await api\([^;]*?\.catch\(/g) || [];
  assert.equal(rattrapes.length, appels.length, 'chaque appel réseau a son .catch');
});

test('sécurité : jamais d’innerHTML dans le bloc', () => {
  assert.ok(!bloc.includes('innerHTML'));
  assert.ok(!bloc.includes('insertAdjacentHTML') && !bloc.includes('outerHTML'));
});

test('pageAgents affiche la salle de réunion', () => {
  const i = html.indexOf('async function pageAgents('), j = html.indexOf(REPERE);
  assert.ok(html.slice(i, j).includes('salleDeReunion()'));
});

test('journal en direct : les 5 phrases de réunion', () => {
  const i = html.indexOf('const PHRASES_DIRECT='), j = html.indexOf('};', i);
  const p = html.slice(i, j);
  for (const t of ["'reunion-debut':'Réunion ! Chacun son tour.'", "'tour-de-table':'Voici où j’en suis.'", "'question':'J’ai une question pour toi.'",
    "'reunion-reponse':'Merci pour ta réponse.'", "'reunion-fin':'Fin de la réunion, le compte rendu est prêt.'"])
    assert.ok(p.includes(t), `manque : ${t}`);
});

test('couleurs : le CSS ajouté reste blanc, gris clair, vert', () => {
  assert.ok(cssDebut > 0 && css.includes('.reunion'), 'CSS séance 17 présent');
  for (const l of css.split('\n').filter(x => x.trim() && !x.startsWith('/*'))) assert.ok(l.startsWith('.reunion'), 'règles préfixées .reunion : ' + l.slice(0, 40));
  for (const x of [css, bloc]) {
    assert.ok(!/#(7c3aed|8b5cf6|a855f7|9333ea|6d28d9|ffeb3b|ffff00|facc15|fde047)/i.test(x));
    assert.ok(!/\b(purple|violet|yellow|magenta|fuchsia)\b/i.test(x));
  }
});

test('le JavaScript du bloc se lit sans erreur', () => {
  assert.doesNotThrow(() => new Function(bloc));
});

test('afficherReunion construit la réunion avec un faux DOM minimal', async () => {
  class N {
    constructor(t) { this.tag = t; this.attrs = {}; this.kids = []; this.isConnected = false; }
    replaceWith(x) { this.remplacePar = x; }
    setAttribute(k, v) { this.attrs[k] = String(v); }
    append(...k) { this.kids.push(...k.map(x => typeof x === 'string' ? { texte: x } : x)); }
    replaceChildren(...k) { this.kids = []; this.append(...k); }
    get textContent() { return this.kids.map(k => k.texte ?? k.textContent).join(''); }
    set textContent(v) { this.kids = [{ texte: String(v) }]; }
  }
  const document = { createElement: t => new N(t) };
  const el = (t, a = {}, ...e) => { const n = document.createElement(t); for (const [k, v] of Object.entries(a)) k.startsWith('on') ? n[k] = v : n.setAttribute(k, v); n.append(...e.filter(x => x !== '' && x != null)); return n; };
  const appels = [];
  let reponseDecider = { statut: 'fait' }, rechargee = null;
  const api = async (c, b) => { appels.push([c, b]); return c.startsWith('decider/') ? reponseDecider : c.startsWith('agents/reunion/') ? rechargee : {}; };
  const ouverts = [];
  const f = new Function('el', 'api', 'ouvrirArtefact', 'reduit', bloc + '\nreturn {afficherReunion};');
  const { afficherReunion } = f(el, api, id => ouverts.push(id), true);
  const r = { id: 'r1', quand: '2026-12-19T09:00:00Z', sujet: '<img onerror=x>', points: ['Point A', 'Point B'], secretaire: { id: 'doc', nom: 'Documentaliste' },
    tour: [{ agent: { id: 'a', nom: 'Testeur' }, service: 'Qualité', fait: 'Les tests', bloque: '', question: '' }],
    questions: [{ type: 'ajouter-agent', agent: { id: 'b', nom: 'Juriste' }, pour: 'les contrats', titre: '', carte: 'c9', reponse: null },
      { type: 'question-agent', agent: { id: 'a', nom: 'Testeur' }, question: 'On garde le format court ?', titre: 'Testeur demande : On garde le format court ?', carte: 'c7', reponse: null },
      { type: 'ajouter-agent', agent: { id: 'c', nom: 'Vidéaste' }, pour: '', titre: '', carte: null, reponse: null },
      { type: 'ajouter-agent', agent: { id: 'd', nom: 'Compta' }, pour: '', titre: '', carte: 'c1', reponse: 'non' }],
    artefact: { id: 'art1', titre: 'Compte rendu' }, statut: 'close' };
  const d = afficherReunion(r);
  const tout = JSON.stringify(d, (k, v) => typeof v === 'function' ? undefined : v);
  for (const t of ['<img onerror=x>', 'Notes prises par Documentaliste', 'Point A', 'Testeur', 'Fait : Les tests', 'Bloque : rien', 'Ajouter Juriste à l’équipe ?', 'Déjà posée : réponds sur le tableau.', 'Tu as dit non.', 'Voir le compte rendu'])
    assert.ok(tout.includes(JSON.stringify(t).slice(1, -1)), `manque : ${t}`);
  assert.ok(!tout.includes('Question : '), 'pas de ligne « Question » vide');
  assert.ok(tout.includes('Testeur demande : On garde le format court ?'), 'la question d’un agent s’affiche avec ses boutons');
  const trouver = (n, txt) => n?.kids ? (n.tag === 'button' && n.textContent === txt ? n : n.kids.map(k => trouver(k, txt)).find(Boolean)) : null;
  const tous = (n, txt, out = []) => { if (n?.kids) { if (n.tag === 'button' && n.textContent === txt) out.push(n); n.kids.forEach(k => tous(k, txt, out)); } return out; };
  assert.equal(tous(d, 'Oui').length, 2, 'Oui pour la question « ajouter » et pour la question de l’agent');
  // Échec : carte « echec » → message, boutons réactivés, pas de rechargement.
  reponseDecider = { statut: 'echec', erreur: 'Je n’ai rien fait.' };
  const oui = trouver(d, 'Oui');
  await oui.onclick();
  assert.deepEqual(appels.at(-1), ['decider/c9', { decision: 'oui' }]);
  assert.equal(oui.disabled, false);
  assert.ok(JSON.stringify(d, (k, v) => typeof v === 'function' ? undefined : v).includes('Je n’ai rien fait.'));
  reponseDecider = { id: 'c9' }; // pas de statut connu
  await oui.onclick();
  assert.equal(oui.disabled, false);
  assert.ok(JSON.stringify(d, (k, v) => typeof v === 'function' ? undefined : v).includes('Cette question n’est plus sur le tableau.'));
  // Le bouton Oui part vers decider/c9 ; la réunion est rechargée et affiche « Tu as dit oui. ».
  reponseDecider = { statut: 'fait' };
  rechargee = { ...r, questions: [{ ...r.questions[0], reponse: 'oui' }] };
  d.isConnected = true;
  const n = appels.length;
  await oui.onclick();
  assert.deepEqual(appels[n], ['decider/c9', { decision: 'oui' }]);
  assert.deepEqual(appels[n + 1], ['agents/reunion/r1', undefined]);
  assert.ok(d.remplacePar, 'la réunion rechargée remplace l’ancienne');
  assert.ok(JSON.stringify(d.remplacePar, (k, v) => typeof v === 'function' ? undefined : v).includes('Tu as dit oui.'));
  trouver(d, 'Voir le compte rendu').onclick();
  assert.deepEqual(ouverts, ['art1']);
  assert.ok(JSON.stringify(afficherReunion({ erreur: 'Pas assez d’agents.' })).includes('Pas assez d’agents.'));
  assert.ok(afficherReunion(null));
});

test('page : dit quand le tour de table a été rédigé par l’IA', () => {
  const html = readFileSync(new URL('../public/tableau.html', import.meta.url), 'utf8');
  const debut = html.indexOf('/* ---- Séance 17'), fin = html.indexOf('/* ---- fin Séance 17 ---- */');
  const bloc = html.slice(debut, fin);
  assert.match(bloc, /r\.redaction==='ia'\?' · tour de table rédigé par l’IA à partir des faits'/);
});
