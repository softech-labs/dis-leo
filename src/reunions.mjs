// Les réunions de l'équipe (séance 17 du Bureau Softech).
// Une réunion = un ordre du jour, un tour de table (chaque agent dit ce qu'il a fait, ce qui le bloque,
// et sa question), les questions pour toi (Oui / Non sur le tableau) et un compte rendu écrit par le secrétaire.
// Règles :
//  - tout est construit À PARTIR DES FAITS (missions, étapes, besoins, relectures) : aucun appel à une IA,
//    donc c'est gratuit, instantané, rien ne sort du PC et rien n'est inventé ;
//  - chaque texte passe par nettoyer() (clés, mots de passe et chemins masqués) ;
//  - une question devient une carte : rien ne change dans l'équipe sans ton oui ;
//  - on garde les 20 dernières réunions dans reunions.json.
import { randomUUID } from 'node:crypto';
import { lireJson, ecrireJson } from './store.mjs';
import { nettoyer } from './journal.mjs';
import { noter } from './bureau.mjs';
import { organigramme } from './agents.mjs';

export const LIMITES = Object.freeze({ points: 6, texte: 120, participants: 8, questions: 3, garder: 20, missions: 6 });
const FICHIER = 'reunions.json';
const LEO = Object.freeze({ id: 'leo-chef', nom: 'Léo' });
const ID_OK = /^[\w-]{6,20}$/;

// Coupe un texte propre à n caractères (par caractères entiers : un emoji n'est jamais coupé en deux).
const couper = (t, n) => { const c = Array.from(String(t)); return c.length > n ? c.slice(0, n - 1).join('') + '…' : c.join(''); };
// Un texte sûr : nettoyé (clés et chemins masqués), sur une ligne, coupé. Tout ce qui n'est pas une chaîne donne ''.
const propre = (v, n = LIMITES.texte) => typeof v === 'string' ? couper(nettoyer(v).replace(/\s+/g, ' ').trim(), n) : '';
// Les fiches d'agent sont parfois incomplètes : on garde juste l'id et le nom, propres.
const qui = a => ({ id: propre(a?.id, 80), nom: propre(a?.nom || a?.id, 80) });
const liste = x => Array.isArray(x) ? x : [];

// Les missions récentes : les 6 dernières, de la plus ancienne à la plus récente (« ordre d'apparition »).
function recentes(missions) {
  return liste(missions).filter(m => m && typeof m === 'object')
    .map((m, i) => ({ m, i, t: String(m.quand || '') }))
    .sort((a, b) => b.t.localeCompare(a.t) || a.i - b.i) // plus récente d'abord (à date égale : l'ordre reçu)
    .slice(0, LIMITES.missions).reverse().map(x => x.m);
}

// ---------- Ordre du jour ----------
// Points donnés par toi (liste ou texte avec retours à la ligne), sinon les points par défaut.
export function ordreDuJour({ sujet, points } = {}, missions = []) {
  const s = propre(sujet) || 'Point d’équipe';
  const bruts = typeof points === 'string' ? points.split(/\r?\n/) : liste(points);
  const vus = new Set(), choisis = [];
  for (const p of bruts) {
    const t = propre(p); // types bizarres (nombre, objet…) : ignorés
    if (!t || vus.has(t.toLowerCase())) continue;
    vus.add(t.toLowerCase()); choisis.push(t);
    if (choisis.length >= LIMITES.points) break;
  }
  if (choisis.length) return { sujet: s, points: choisis };
  const defaut = ['Ce que chacun a fait', 'Ce qui bloque', 'Les questions pour toi'];
  for (const m of recentes(missions)) {
    if (defaut.length >= LIMITES.points) break;
    if (m.statut !== 'en-cours' && m.statut !== 'attente-oui') continue;
    const t = propre(m.texte, 80);
    if (t) defaut.push(`Mission : ${t}`);
  }
  return { sujet: s, points: defaut };
}

// ---------- Tour de table ----------
const RAISONS = { echec: 'n’a pas abouti', manque: 'personne ne sait faire', 'oui-attendu': 'attend ton oui' };

// Le service de l'agent dans l'organigramme (nom du service où il est membre), sinon « Renfort ».
function serviceDe(id, equipe, services) {
  if (id === LEO.id) return 'Chef d’équipe'; // Léo n'est rangé dans aucun service : il les dirige tous
  const s = liste(services).find(x => liste(x?.membres).includes(id));
  if (s?.nom) return propre(s.nom, 80);
  const a = liste(equipe).find(x => x?.id === id);
  const parId = a?.service && liste(services).find(x => x?.id === a.service);
  return parId?.nom ? propre(parId.nom, 80) : 'Renfort';
}

// Chaque participant dit : ce qu'il a fait, ce qui le bloque, sa question (tirée d'une relecture qu'il a faite).
// services : l'organigramme (facultatif ; sinon on le calcule depuis l'équipe).
export function tourDeTable(missions = [], equipe = [], services = null) {
  if (!Array.isArray(services)) services = organigrammeDe(equipe);
  const parId = new Map(); // id → { agent, fait:[], bloque:[], question }
  const place = a => {
    const ag = qui(a);
    if (!ag.id) return null;
    if (!parId.has(ag.id)) { if (parId.size >= LIMITES.participants) return null; parId.set(ag.id, { agent: ag, fait: [], bloque: [], question: '' }); }
    return parId.get(ag.id);
  };
  const ms = recentes(missions);
  // 1) ceux qui ont une étape (une étape sans agent est signalée par Léo : « personne ne sait faire ») ;
  // 2) puis ceux qui ont relu le travail d'un collègue (leur question compte aussi).
  for (const m of ms) for (const e of liste(m.etapes)) {
    if (!e || typeof e !== 'object') continue;
    const p = place(e.agent?.id ? e.agent : LEO);
    if (!p) continue;
    const titre = propre(e.titre, 80) || `Étape ${Number.isInteger(e.n) ? e.n : ''}`.trim();
    if (e.statut === 'fait' || e.statut === 'a-toi') p.fait.push(titre);
    else if (RAISONS[e.statut]) p.bloque.push(`${titre} (${RAISONS[e.statut]})`);
  }
  for (const m of ms) for (const e of liste(m.etapes)) for (const r of liste(e?.revues)) {
    if (!r?.id) continue;
    const p = place({ id: r.id, nom: r.par });
    const q = propre(r.question, 200);
    if (p && q) p.question = q; // la dernière question non vide gagne
  }
  // Les besoins (« il me manque : … ») sont rangés au nom de l'agent.
  for (const m of ms) for (const b of liste(m.besoins)) {
    const manque = propre(b?.manque, 100);
    if (!manque) continue;
    const p = [...parId.values()].find(x => x.agent.nom === propre(b?.agent, 80));
    if (p) p.bloque.push(`il me manque : ${manque}`);
  }
  if (!parId.size) return [{ agent: { ...LEO }, service: serviceDe(LEO.id, equipe, services), fait: 'Pas de mission récente.', bloque: 'Rien ne me bloque.', question: '' }];
  return [...parId.values()].map(p => ({
    agent: p.agent,
    service: serviceDe(p.agent.id, equipe, services),
    fait: p.fait.length ? propre(p.fait.join(' ; '), 160) : 'Rien de terminé cette fois.',
    bloque: p.bloque.length ? propre(p.bloque.join(' ; '), 160) : 'Rien ne me bloque.',
    question: p.question,
  }));
}

// L'organigramme vient d'agents.mjs (les 8 services et leurs membres).
function organigrammeDe(equipe) {
  try { return organigramme(liste(equipe), {}); } catch { return []; }
}

// ---------- Questions pour toi ----------
// Les agents qui ont manqué à l'équipe (m.manquants) : « Ajouter X à l'équipe ? » (Oui / Non), 3 au plus.
// deja : ids à ne pas reproposer (déjà demandés ou refusés).
export function questionsPourToi(missions = [], equipe = [], deja = new Set()) {
  const dans = new Set(liste(equipe).map(a => a?.id).filter(Boolean));
  const vus = new Set(), out = [];
  for (const m of [...recentes(missions)].reverse()) { // la mission la plus récente d'abord
    for (const x of liste(m.manquants)) {
      const a = qui(x);
      if (!/^[\w.-]{2,60}$/.test(a.id)) continue; // id étrange : ignoré
      if (vus.has(a.id) || dans.has(a.id) || deja.has?.(a.id)) continue;
      vus.add(a.id);
      const pour = propre(x.pour, 80).toLowerCase();
      out.push({ type: 'ajouter-agent', agent: a, pour, titre: propre(pour ? `Ajouter ${a.nom} à l’équipe pour ${pour} ?` : `Ajouter ${a.nom} à l’équipe ?`) });
      if (out.length >= LIMITES.questions) return out;
    }
  }
  return out;
}

// ---------- Compte rendu ----------
const deux = n => String(n).padStart(2, '0');
const dateFr = d => { const x = new Date(d); return Number.isNaN(x.getTime()) ? '' : `${deux(x.getDate())}/${deux(x.getMonth() + 1)}/${x.getFullYear()}`; };

// Le compte rendu Markdown (même texte à la création et après tes réponses).
export function compteRendu(r) {
  const q = liste(r.questions);
  const l = [`# Réunion du ${dateFr(r.quand)} : ${r.sujet}`, '', '## Ordre du jour', ...liste(r.points).map((p, i) => `${i + 1}. ${p}`), '', '## Tour de table'];
  for (const t of liste(r.tour)) l.push(`- **${t.agent.nom}** (${t.service}) · Fait : ${t.fait} · Bloque : ${t.bloque} · Question : ${t.question || 'aucune'}`);
  l.push('', '## Questions pour toi');
  if (q.length) for (const x of q) l.push(`- ${x.titre}${x.reponse ? ` → ${x.reponse === 'oui' ? 'Oui' : 'Non'}` : ''}`);
  else l.push('Aucune question pour toi.');
  l.push('', '## Décisions');
  const repondues = q.filter(x => x.reponse), attente = q.length - repondues.length;
  if (!q.length) l.push('Rien à décider.');
  else {
    for (const x of repondues) l.push(x.reponse === 'oui' ? `- Oui : ${x.agent.nom} rejoint l’équipe.` : `- Non : ${x.agent.nom} n’est pas ajouté.`);
    if (attente) l.push(repondues.length ? `En attente de tes réponses (${attente} question${attente > 1 ? 's' : ''}).` : 'En attente de tes réponses.');
  }
  l.push('', '## Notes du secrétaire', `Notes prises par ${r.secretaire?.nom || 'Léo'}, à partir des missions récentes (aucune IA, rien d’inventé).`);
  return l.join('\n') + '\n';
}

// ---------- La réunion ----------
const lire = () => liste(lireJson(FICHIER, []));
const garder = l => ecrireJson(FICHIER, l.slice(-LIMITES.garder));

// deps : { vue, cartes: { ajouter, lister }, artefacts, maintenant } (les vrais par défaut ; les tests les remplacent).
export async function reunir({ sujet, points } = {}, deps = {}) {
  const vue = deps.vue || (await import('./agents.mjs')).vue;
  const store = await import('./store.mjs');
  const ajouter = deps.cartes?.ajouter || store.ajouterCartes;
  const lister = deps.cartes?.lister || (deps.cartes?.ajouter ? () => [] : store.cartes);
  const artefacts = deps.artefacts || await import('./artefacts.mjs');
  const maintenant = typeof deps.maintenant === 'function' ? deps.maintenant : () => new Date();

  // a) Les faits : missions récentes, équipe, organigramme. Le secrétaire : la documentaliste, sinon Léo.
  const v = (await vue()) || {};
  const missions = liste(v.missions), equipe = liste(v.equipe);
  const doc = equipe.find(a => a?.id === 'sa-documentaliste');
  const secretaire = doc ? qui(doc) : { ...LEO };
  const quand = new Date(maintenant()).toISOString();
  const id = randomUUID().slice(0, 10);

  // b) Ordre du jour, tour de table, questions (sans reproposer ce qui attend déjà ou a été refusé).
  const ordre = ordreDuJour({ sujet, points }, missions);
  const tour = tourDeTable(missions, equipe, Array.isArray(v.organigramme) ? v.organigramme : null);
  const cle = agentId => `reunion:ajouter-agent:${agentId}`;
  const deja = new Set();
  try { for (const c of liste(lister())) if (c?.module === 'reunion' && ['attente', 'plus-tard', 'non', 'verifier', 'efface'].includes(c.statut)) deja.add(c.donnees?.agent); } catch { /* pas de cartes lisibles */ }
  const candidates = questionsPourToi(missions, equipe, deja);

  // c) Le journal du bureau : début, tour de table.
  noter({ qui: LEO.id, nom: LEO.nom, quoi: 'reunion-debut', texte: ordre.sujet });
  for (const t of tour) noter({ qui: t.agent.id, nom: t.agent.nom, quoi: 'tour-de-table', texte: `fait : ${t.fait}` });

  // d) Une carte par question (l'anti-doublon du tableau empêche de reproposer).
  const date = dateFr(quand);
  const ajoutees = liste(ajouter(candidates.map(q => ({ module: 'reunion', cle: cle(q.agent.id), titre: q.titre, resume: `Question de la réunion du ${date}`,
    besoinReseau: false, donnees: { reunion: id, type: q.type, agent: q.agent.id } }))));
  const questions = [];
  for (const q of candidates) {
    const c = ajoutees.find(x => x?.cle === cle(q.agent.id));
    if (!c) continue; // déjà posée : pas de doublon
    questions.push({ ...q, carte: c.id, reponse: null });
    noter({ qui: LEO.id, nom: LEO.nom, quoi: 'question', texte: q.titre });
  }
  noter({ qui: secretaire.id, nom: secretaire.nom, quoi: 'reunion-fin', texte: `${tour.length} participant${tour.length > 1 ? 's' : ''}, ${questions.length} question${questions.length > 1 ? 's' : ''} pour toi` });

  // e) Le compte rendu du secrétaire, rangé comme artefact.
  const r = { id, quand, sujet: ordre.sujet, points: ordre.points, secretaire, tour, questions, artefact: null, statut: questions.length ? 'ouverte' : 'close' };
  try { const a = artefacts.creer({ contenu: compteRendu(r), consigne: 'Réunion d’équipe', meta: { reunion: id } }); r.artefact = a ? { id: a.id, titre: a.titre } : null; }
  catch { r.artefact = null; } // le compte rendu ne bloque jamais la réunion

  // f) Enregistrée (les 20 dernières seulement). g) Renvoyée.
  garder([...lire(), r]);
  return r;
}

// La liste des réunions, la plus récente d'abord, en résumé.
export function reunions() {
  return lire().slice().reverse().map(r => ({ id: r.id, quand: r.quand, sujet: r.sujet, statut: r.statut,
    participants: liste(r.tour).length, questions: liste(r.questions).length, artefact: r.artefact || null }));
}

export function lireReunion(id) {
  if (typeof id !== 'string' || !ID_OK.test(id)) throw new Error('Réunion introuvable.');
  const r = lire().find(x => x?.id === id);
  if (!r) throw new Error('Réunion introuvable.');
  return r;
}

// Ta réponse (« oui » / « non ») à une question de la réunion, depuis sa carte.
// Met à jour la réunion, le journal et le compte rendu. Ne lève jamais : renvoie null si la réunion a disparu.
export async function repondre(carte, reponse, deps = {}) {
  try {
    if (reponse !== 'oui' && reponse !== 'non') return null;
    const rid = carte?.donnees?.reunion;
    if (typeof rid !== 'string' || !ID_OK.test(rid)) return null;
    const toutes = lire(), r = toutes.find(x => x?.id === rid);
    if (!r) return null;
    const q = liste(r.questions).find(x => x.carte === carte.id) || liste(r.questions).find(x => x.agent?.id === carte.donnees.agent);
    if (!q) return null;
    q.reponse = reponse;
    if (r.questions.every(x => x.reponse)) r.statut = 'close';
    noter({ qui: 'toi', nom: 'Toi', quoi: 'reunion-reponse', statut: reponse, texte: `${reponse === 'oui' ? 'Oui' : 'Non'} : ${q.titre}` });
    if (r.artefact?.id) {
      try { const A = deps.artefacts || await import('./artefacts.mjs'); A.nouvelleVersion(r.artefact.id, compteRendu(r), 'Décision de la réunion'); }
      catch { /* compte rendu disparu : la réponse est quand même gardée */ }
    }
    garder(toutes);
    return r;
  } catch { return null; }
}
