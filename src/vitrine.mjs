// Séance 20 : la vitrine publique du bureau (ex. https://ton-domaine.example/bureau).
// Le PC envoie un tout petit résumé (qui est au travail, au repos ou en réunion, service par service)
// à un service Cloudflare (vitrine/worker.mjs) qui l'affiche sur une page publique.
// Règles :
//  - désactivée par défaut : rien ne part tant que tu ne l'as pas activée toi-même ;
//  - AUCUN texte libre ne sort : le résumé ne contient que des mots des listes fermées de vitrine/schema.mjs
//    (jamais un nom d'agent, un titre de mission, un chemin, un client ou une clé) ;
//  - le jeton reste dans ~/.disleo/vitrine.json : il ne s'affiche jamais, ne va jamais dans un message d'erreur
//    ni dans un journal, et ne suit jamais une redirection ;
//  - le PC n'envoie pas d'heure : le service Cloudflare date lui-même la réception.
import { randomBytes } from 'node:crypto';
import { lireJson, ecrireJson } from './store.mjs';
import * as bureau from './bureau.mjs';
import { SERVICES_PUBLICS, MAX_POSTES_PAR_SERVICE, MAX_OCTETS, POSTE_GENERIQUE, VERSION, postePublic, valider } from '../vitrine/schema.mjs';

const FICHIER = 'vitrine.json';
export const DEFAUT = Object.freeze({ active: false, url: null, jeton: null });
export const PERIME_MS = 30 * 60 * 1000;   // une ligne du journal de plus de 30 min ne compte plus
export const VIE_MS = 120 * 1000;          // signal de vie : au moins un envoi toutes les 2 min
export const DELAI_MS = 8000;              // un envoi qui traîne plus de 8 s est abandonné

// Messages d'erreur FIXES : jamais le jeton, jamais l'adresse, jamais ce que le serveur a répondu.
export const ERREURS = Object.freeze({
  jeton: 'Jeton refusé par la vitrine',
  resume: 'Résumé refusé par la vitrine',
  rapproche: 'Envoi trop rapproché',
  injoignable: 'Vitrine injoignable',
  coupee: 'La vitrine est coupée : rien n’est parti',
  reglage: 'La vitrine n’est pas réglée (adresse ou jeton manquant)',
  invalide: 'Le résumé n’est pas valide : rien n’est parti',
});

// ---------- 1. Le résumé (fonction pure) ----------
const SERVICES_OK = new Set(SERVICES_PUBLICS);
const TRAVAIL = new Set(['etape-debut', 'revue', 'correction', 'claude-agent-debut', 'fiche-ouverte']);
const REPOS = new Set(['etape-fait', 'etape-echec', 'manque', 'claude-agent-fin', 'fiche-fermee']);

// Les sous-agents du dépôt Dis Léo (.claude/agents/*.md). Liste FIGÉE ici, exprès : un sous-agent d'un de
// tes projets (même nom de poste, même service) n'en fait pas partie et sort comme « Agent sur mesure ».
// Un test vérifie que cette liste correspond exactement aux fichiers du dépôt.
export const SOUS_AGENTS_DISLEO = Object.freeze(['sa-architecte', 'sa-avis-exterieur', 'sa-chef-de-projet', 'sa-dev-interface',
  'sa-dev-moteur', 'sa-documentaliste', 'sa-entraineur', 'sa-explorateur', 'sa-relecteur', 'sa-securite', 'sa-testeur']);
const SOUS_AGENTS_OK = new Set(SOUS_AGENTS_DISLEO);

// Le journal parle de « claude:testeur » ou de « claude » ; l'équipe, de « sa-testeur » ou de « claude-code ».
const agentDe = qui => {
  if (typeof qui !== 'string' || !qui) return null;
  if (qui === 'claude') return 'claude-code';
  if (qui.startsWith('claude:')) return 'sa-' + qui.slice(7);
  return qui;
};

// Tri simple par code de caractère : le même sur tous les PC (pas de dépendance à la langue du système).
const compare = (a, b) => (a < b ? -1 : a > b ? 1 : 0);

// Construit le résumé public à partir de l'équipe (Ag.vue().equipe) et des lignes du journal (bureau.lire()).
// On ne copie AUCUN champ de l'agent : on ne garde que son service (liste fermée) et son poste (liste fermée).
export function instantane({ equipe = [], lignes = [], maintenant = Date.now() } = {}) {
  // Les lignes récentes seulement, dans l'ordre du journal.
  const recentes = (Array.isArray(lignes) ? lignes : []).filter(l => {
    const t = Date.parse(l?.t);
    return Number.isFinite(t) && maintenant - t <= PERIME_MS && t <= maintenant + 60_000;
  }).sort((a, b) => (Number(a.n) || 0) - (Number(b.n) || 0));

  const etats = new Map(); // id d'agent -> 'travail' | 'repos'
  const missionsLeo = new Set(); // missions de Léo (ou de Claude Code) en cours
  let reunion = null; // Set des participants si une réunion est ouverte
  for (const l of recentes) {
    const id = agentDe(l.qui), quoi = l.quoi;
    if (TRAVAIL.has(quoi) && id) etats.set(id, 'travail');
    else if (REPOS.has(quoi) && id) etats.set(id, 'repos');
    else if (quoi === 'mission-debut' || quoi === 'claude-debut') missionsLeo.add(`${quoi === 'claude-debut' ? 'c' : 'm'}:${l.mission ?? ''}`);
    else if (quoi === 'mission-fin' || quoi === 'claude-fin') missionsLeo.delete(`${quoi === 'claude-fin' ? 'c' : 'm'}:${l.mission ?? ''}`);
    else if (quoi === 'reunion-debut') reunion = new Set();
    else if (quoi === 'reunion-fin') reunion = null;
    else if (quoi === 'tour-de-table' && reunion && id) reunion.add(id);
  }
  const etatDe = id => (reunion?.has(id) ? 'reunion' : etats.get(id) || 'repos');

  const parService = new Map();
  for (const a of Array.isArray(equipe) ? equipe : []) {
    if (!a || typeof a !== 'object' || a.id === 'leo-chef') continue;
    const service = SERVICES_OK.has(a.service) ? a.service : 'admin';
    // Un agent créé par toi, ou un sous-agent d'un de tes projets, garde un poste générique,
    // même si son poste ressemble à un poste connu.
    const inconnu = a.perso || (a.type === 'sousagent' && !SOUS_AGENTS_OK.has(a.id));
    const poste = inconnu ? POSTE_GENERIQUE : postePublic(a.poste);
    if (!parService.has(service)) parService.set(service, []);
    parService.get(service).push({ poste, etat: etatDe(a.id) });
  }
  const services = [];
  for (const id of SERVICES_PUBLICS) {
    const postes = parService.get(id);
    if (!postes?.length) continue;
    postes.sort((x, y) => compare(x.poste, y.poste) || compare(x.etat, y.etat));
    services.push({ id, postes: postes.slice(0, MAX_POSTES_PAR_SERVICE) });
  }
  const leo = reunion ? 'reunion' : missionsLeo.size ? 'travail' : 'repos';
  return { v: VERSION, leo, services };
}

// ---------- 2. Les réglages locaux ----------
function reglages() {
  const r = lireJson(FICHIER, null);
  if (!r || typeof r !== 'object') return { ...DEFAUT };
  return { active: r.active === true, url: typeof r.url === 'string' ? r.url : null, jeton: typeof r.jeton === 'string' ? r.jeton : null };
}

// Ce qui s'est passé au dernier envoi (en mémoire : propre à ce Léo-ci).
const suivi = { dernierEnvoi: null, dernierEtat: 'jamais', erreur: null, derniereCle: null, dernierOk: 0 };
const noterEnvoi = (ok, erreur = null) => Object.assign(suivi, { dernierEnvoi: new Date().toISOString(), dernierEtat: ok ? 'ok' : 'erreur', erreur: ok ? null : erreur });

// Les sources réelles : l'équipe (src/agents.mjs, chargé seulement quand on en a besoin) et le journal du bureau.
async function equipeReelle() { return (await (await import('./agents.mjs')).vue()).equipe; }
const lignesReelles = () => bureau.lire({ n: 200 });

// Le résumé exact qui partirait maintenant.
// Si le journal ne se lit pas, tout le monde est au repos : l'envoi ne bloque pas pour autant.
export async function apercu({ lireEquipe = equipeReelle, lireLignes = lignesReelles, maintenant = Date.now() } = {}) {
  let lignes;
  try { lignes = await lireLignes(); } catch { lignes = []; }
  return instantane({ equipe: await lireEquipe(), lignes, maintenant });
}

// L'état de la vitrine pour le tableau et la commande « leo vitrine ». JAMAIS le jeton.
export async function etatVitrine(deps = {}) {
  const r = reglages();
  let resume = null;
  try { resume = await apercu(deps); } catch { resume = null; }
  return { active: r.active, url: r.url, jetonPresent: !!r.jeton, apercu: resume,
    dernierEnvoi: suivi.dernierEnvoi, dernierEtat: suivi.dernierEtat, erreur: suivi.erreur };
}

// L'adresse de la page vitrine : https seulement, sans identifiant, sans ?… ni #….
export function verifierUrl(url) {
  const brut = typeof url === 'string' ? url.trim() : '';
  if (!brut || brut.length > 300) throw new Error('Donne l’adresse de ta page vitrine, par exemple https://ton-domaine.example/bureau.');
  if (/[\s?#\\]/.test(brut)) throw new Error('L’adresse de la vitrine ne doit contenir ni espace, ni « ? », ni « # ».');
  let u;
  try { u = new URL(brut); } catch { throw new Error('Cette adresse de vitrine n’est pas valide.'); }
  if (u.protocol !== 'https:') throw new Error('La vitrine doit être en https:// (adresse sécurisée).');
  if (u.username || u.password || brut.slice(8).split('/')[0].includes('@')) throw new Error('L’adresse de la vitrine ne doit pas contenir d’identifiant ni de mot de passe.');
  if (!u.hostname) throw new Error('Il manque le nom du site dans l’adresse de la vitrine.');
  return (u.origin + u.pathname).replace(/\/+$/, '');
}

export const JETON_OK = /^[A-Za-z0-9_-]{32,200}$/;
export function verifierJeton(jeton) {
  if (typeof jeton !== 'string' || !JETON_OK.test(jeton.trim())) throw new Error('Le jeton doit faire de 32 à 200 caractères : lettres, chiffres, « - » et « _ » seulement.');
  return jeton.trim();
}

// Un jeton neuf, à coller chez Cloudflare (rien n'est enregistré ici).
export const nouveauJeton = () => randomBytes(32).toString('base64url');

export function activer({ url, jeton } = {}) {
  const propre = { active: true, url: verifierUrl(url), jeton: verifierJeton(jeton) };
  ecrireJson(FICHIER, propre);
  Object.assign(suivi, { derniereCle: null, dernierOk: 0 }); // nouvelle vitrine : on envoie dès le prochain tour
  return { active: true, url: propre.url, jetonPresent: true };
}

export function couper() {
  const r = reglages();
  ecrireJson(FICHIER, { ...r, active: false }); // l'adresse et le jeton restent pour la prochaine fois
  return { active: false, url: r.url, jetonPresent: !!r.jeton };
}

// ---------- 3. L'envoi ----------
// 400, 413 (trop gros) et 415 (pas du JSON) : la vitrine a bien répondu, c'est le résumé qu'elle refuse.
const RESUME_REFUSE = new Set([400, 413, 415]);
const erreurHttp = statut => (statut === 401 || statut === 403 ? ERREURS.jeton : RESUME_REFUSE.has(statut) ? ERREURS.resume : statut === 429 ? ERREURS.rapproche : ERREURS.injoignable);

// Envoie le résumé à `${url}/etat`. Renvoie { ok: true } ou { ok: false, erreur } (message fixe).
export async function envoyer({ fetchFn = fetch, resume, ...deps } = {}) {
  const r = reglages();
  if (!r.active) return { ok: false, erreur: ERREURS.coupee }; // coupée : on ne touche pas au réseau
  if (!r.url || !r.jeton) return { ok: false, erreur: ERREURS.reglage };
  let url, jeton;
  try { url = verifierUrl(r.url); jeton = verifierJeton(r.jeton); } catch { return { ok: false, erreur: ERREURS.reglage }; }
  let propre;
  try { propre = valider(resume ?? await apercu(deps)); } catch { propre = { ok: false }; }
  const corps = propre.ok ? JSON.stringify(propre.resume) : null;
  if (!corps || Buffer.byteLength(corps) > MAX_OCTETS) { noterEnvoi(false, ERREURS.invalide); return { ok: false, erreur: ERREURS.invalide }; }
  try {
    const rep = await fetchFn(`${url}/etat`, {
      method: 'POST',
      headers: { 'content-type': 'application/json', authorization: `Bearer ${jeton}` },
      body: corps,
      redirect: 'error', // le jeton ne suit jamais une redirection
      signal: AbortSignal.timeout(DELAI_MS),
    });
    try { await rep.body?.cancel?.(); } catch { /* on ne lit jamais la réponse du serveur */ }
    if (!rep.ok) { const erreur = erreurHttp(rep.status); noterEnvoi(false, erreur); return { ok: false, erreur }; }
  } catch {
    noterEnvoi(false, ERREURS.injoignable);
    return { ok: false, erreur: ERREURS.injoignable };
  }
  noterEnvoi(true);
  Object.assign(suivi, { derniereCle: corps, dernierOk: Date.now() });
  return { ok: true };
}

// ---------- 4. La boucle (sur le modèle du planificateur des routines) ----------
// À chaque tour, si la vitrine est active : on envoie si le résumé a changé, ou au moins toutes les 2 min
// (signal de vie : sans nouvelles depuis 5 min, la page affiche « Bureau fermé »).
let boucle = null;
export function demarrerVitrine({ intervalle = 30000, premierTour = 3000, fetchFn = fetch, horloge = Date.now, ...deps } = {}) {
  if (boucle) return boucle.arreter; // un seul minuteur
  let occupe = false, minuteur = null, depart = null;
  const tour = async () => {
    if (occupe || boucle?.minuteur !== minuteur) return;
    occupe = true;
    try {
      if (!reglages().active) return;
      const resume = await apercu({ ...deps, maintenant: horloge() });
      const v = valider(resume);
      const cle = v.ok ? JSON.stringify(v.resume) : null;
      if (cle !== null && cle === suivi.derniereCle && horloge() - suivi.dernierOk < VIE_MS) return;
      const r = await envoyer({ fetchFn, resume });
      if (r.ok) suivi.dernierOk = horloge(); // la boucle compte le temps avec son horloge
    } catch { /* un tour raté n'arrête pas la boucle ; on réessaie au suivant */ }
    finally { occupe = false; }
  };
  minuteur = setInterval(tour, intervalle); minuteur.unref?.();
  depart = setTimeout(tour, premierTour); depart.unref?.();
  const arreter = () => {
    if (boucle?.minuteur !== minuteur) return;
    clearInterval(minuteur); clearTimeout(depart);
    boucle = null;
  };
  arreter.tour = tour; // pour les tests : faire un tour tout de suite
  boucle = { minuteur, arreter };
  return arreter;
}
