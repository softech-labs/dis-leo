// Journal des erreurs : Léo note ses pannes dans ~/.disleo/erreurs.json (rien ne sort du PC).
// On peut le lire dans les Paramètres et le vider (après un oui).
// Règle d'or : le journal ne casse jamais Léo. noterErreur ne lance aucune exception.
// Avant d'écrire, on cache les clés, les mots de passe et le chemin du dossier personnel.
// Écritures groupées : la liste vit en mémoire et le fichier est écrit au plus une fois par seconde
// (plus une écriture immédiate en cas de plantage et à la sortie de Léo).
import { homedir, userInfo } from 'node:os';
import { join } from 'node:path';
import { statSync } from 'node:fs';
import { randomUUID } from 'node:crypto';
import { lireJson, ecrireJson, dossier } from './store.mjs';
import { masquer } from './memoire.mjs';

const FICHIER = 'erreurs.json';
export const MAX_ERREURS = 200;
export const MAX_OCTETS = 1024 * 1024; // au-delà d'1 Mo, le fichier est ignoré
const MAX_TEXTE = 500;
const PAUSE_MS = 1000;

// ---------- Masquage ----------

// Remplace un chemin par « ~ », sous ses deux écritures (\ et /), sans tenir compte des majuscules.
function sansChemin(t, chemin) {
  if (!chemin || chemin.length < 2) return t;
  for (const c of new Set([chemin, chemin.replace(/\\/g, '/'), chemin.replace(/\//g, '\\')])) {
    t = t.replace(new RegExp(c.replace(/[.*+?^${}()|[\]\\]/g, '\\$&'), 'gi'), '~');
  }
  return t;
}

// Le nom d'utilisateur du PC (sert aussi à cacher la forme courte Windows, ex. C:\Users\PRENOM~1).
function nomUtilisateur() {
  try { const n = userInfo().username; if (n) return n; } catch { /* inconnu */ }
  return process.env.USERNAME || process.env.USER || '';
}

// Dossiers personnels sous forme courte Windows : C:\Users\ABCDEF~1 (6 premières lettres du nom + ~chiffre).
function sansCheminCourt(t) {
  const nom = nomUtilisateur().replace(/[^\w]/g, '');
  if (nom.length >= 2) {
    const debut = nom.slice(0, 6).replace(/[.*+?^${}()|[\]\\]/g, '\\$&');
    t = t.replace(new RegExp(`[A-Za-z]:[\\\\/]+(?:Users|Documents and Settings)[\\\\/]+${debut}\\w*~\\d+`, 'gi'), '~');
  }
  return t;
}

// Nettoie un texte avant de l'écrire dans le journal.
export function nettoyer(texte) {
  let t = String(texte ?? '').slice(0, 5000);
  let d = ''; try { d = dossier(); } catch { /* dossier introuvable : on garde le reste du nettoyage */ }
  t = sansChemin(t, d);
  t = sansCheminCourt(t); // avant le chemin long, sinon il resterait « ~1 »
  t = sansChemin(t, process.env.USERPROFILE);
  try { t = sansChemin(t, homedir()); } catch { /* pas de dossier personnel connu */ }
  t = t
    // https://user:mdp@hôte → on garde l'hôte
    .replace(/\b([a-z][a-z0-9+.-]*:\/\/)[^\s/@'"]+@/gi, '$1[identifiants masqués]@')
    .replace(/\b(Bearer|Basic|Token)\s+[\w.~+/=-]+/gi, '$1 [clé masquée]')
    // Valeur d'en-têtes sensibles (x-api-key: …, api-key: …, authorization: …).
    .replace(/\b((?:x-api-key|api-key|authorization|proxy-authorization)["']?\s*[:=]\s*["']?(?:(?:Bearer|Basic|Token)\s+)?)(?!\[|(?:Bearer|Basic|Token)\s)[^\s"',;}]+/gi, '$1[masqué]')
    .replace(/([?&;](?:key|api[_-]?key|apikey|token|access[_-]?token|jeton|cle|clé|j|secret|password|pwd)=)[^&\s#'"]+/gi, '$1[masqué]')
    // key=…, "key": "…", key='…' (avec ou sans guillemets)
    .replace(/(\b(?:key|api[_-]?key|apikey|token|access[_-]?token|secret|password|pwd|passwd|mdp)["']?\s*[=:]\s*)(["'])[^"'\r\n]*\2/gi, '$1$2[masqué]$2')
    .replace(/(\b(?:key|api[_-]?key|apikey|secret|password|pwd|passwd|mdp)=)(?!\[masqué\])[^&\s#'",;]+/gi, '$1[masqué]')
    .replace(/\/mcp\/[^\s/?#'"]+/gi, '/mcp/[clé masquée]')
    .replace(/\beyJ[\w-]{5,}\.eyJ[\w-]{5,}\.[\w-]*/g, '[jeton masqué]')
    .replace(/\bAIza[\w-]{10,}/g, '[clé masquée]')
    .replace(/\b(?:gh[posur]_[A-Za-z0-9]{10,}|github_pat_[\w]{10,})/g, '[clé masquée]')
    .replace(/\bhf_[A-Za-z0-9]{10,}/g, '[clé masquée]')
    .replace(/\bxox[abposr]-[\w-]{6,}/gi, '[clé masquée]')
    .replace(/\b(sk|pk|rk)[-_][\w-]{6,}/gi, '[clé masquée]')
    .replace(/\b[a-f0-9]{32,}\b/gi, '[clé masquée]');
  try { t = masquer(t); } catch { /* le masquage de la mémoire a échoué : les règles ci-dessus restent */ }
  return t.length > MAX_TEXTE ? t.slice(0, MAX_TEXTE - 1) + '…' : t;
}

// ---------- Tri : vraie panne ou erreur prévue ? ----------

// Les erreurs prévues (« Projet introuvable. », « Nom invalide. »…) sont lancées partout avec
// un simple `new Error('message pour l'utilisateur')`. Une vraie panne, c'est :
//  - une erreur de programme (TypeError, ReferenceError, SyntaxError, RangeError…),
//  - une erreur du système (code ENOENT, EACCES, ECONNREFUSED…),
//  - quelque chose qui n'est pas une Error.
// On peut forcer : `attendue: true` (jamais noter) ou `attendue: false` (toujours noter).
export function estPanne(e) {
  if (e?.attendue === true) return false;
  if (e?.attendue === false) return true;
  if (!(e instanceof Error)) return true;
  if (Object.getPrototypeOf(e) !== Error.prototype) return true;
  return typeof e.code === 'string' && /^E[A-Z]{2,}$/.test(e.code);
}

// Problème de réseau (pas de connexion, serveur injoignable, délai dépassé).
const CODES_RESEAU = new Set(['ENOTFOUND', 'ECONNREFUSED', 'ETIMEDOUT', 'ECONNRESET', 'EAI_AGAIN', 'ENETUNREACH', 'EHOSTUNREACH', 'UND_ERR_CONNECT_TIMEOUT', 'UND_ERR_SOCKET']);
export function estErreurReseau(e) {
  if (!e || typeof e !== 'object') return false;
  if (e.name === 'AbortError' || e.name === 'TimeoutError') return true;
  if (e.message === 'fetch failed') return true;
  return CODES_RESEAU.has(e.code) || CODES_RESEAU.has(e.cause?.code);
}

// ---------- Fiche d'erreur ----------

// Les 3 premières lignes « at … » de la pile, nettoyées.
function pileDe(err) {
  const pile = typeof err?.stack === 'string' ? err.stack : '';
  return nettoyer(pile.split('\n').map(l => l.trim()).filter(l => l.startsWith('at ')).slice(0, 3).join('\n'));
}

// Détails techniques seulement (route, module…) : jamais les consignes ni les messages de l'utilisateur.
function detailsPropres(details) {
  if (!details || typeof details !== 'object') return undefined;
  const out = {};
  for (const [k, v] of Object.entries(details).slice(0, 10)) {
    if (v === null || ['string', 'number', 'boolean'].includes(typeof v)) out[String(k).slice(0, 40)] = typeof v === 'string' ? nettoyer(v).slice(0, 200) : v;
  }
  return Object.keys(out).length ? out : undefined;
}

const recentes = l => [...l].sort((a, b) => String(b.derniere || b.quand || '').localeCompare(String(a.derniere || a.quand || '')));

// ---------- Copie en mémoire + écritures groupées ----------

const etat = { chemin: null, liste: [], sale: false, signature: null, derniere: 0, minuteur: null };
let ecritures = 0;
export const nbEcritures = () => ecritures; // pour les tests

const signatureDe = chemin => { try { const s = statSync(chemin); return `${s.ino}:${s.size}:${s.mtimeMs}`; } catch { return 'absent'; } };

// Lit le fichier. Plus de 1 Mo : on l'ignore et on repart d'une liste vide en mémoire
// (rien n'est supprimé ni renommé ; à la prochaine écriture, il sera remplacé par la liste courte).
function charger(chemin) {
  let taille = 0; try { taille = statSync(chemin).size; } catch { /* absent */ }
  let l = taille > MAX_OCTETS ? [] : lireJson(FICHIER, []);
  l = Array.isArray(l) ? l.filter(x => x && typeof x === 'object') : [];
  etat.liste = recentes(l).slice(0, MAX_ERREURS);
  etat.signature = signatureDe(chemin);
}

// La liste à jour. Relit le fichier seulement s'il a changé sans nous (et si rien n'attend d'être écrit).
function liste() {
  const chemin = join(dossier(), FICHIER);
  if (chemin !== etat.chemin) {
    if (etat.sale) ecrireJournalMaintenant(); // l'ancien dossier d'abord
    Object.assign(etat, { chemin, sale: false, derniere: 0 });
    charger(chemin);
  } else if (!etat.sale && signatureDe(chemin) !== etat.signature) charger(chemin);
  return etat.liste;
}

// Écrit tout de suite (synchrone). Renvoie false si l'écriture échoue. Ne lance jamais.
export function ecrireJournalMaintenant() {
  if (etat.minuteur) { clearTimeout(etat.minuteur); etat.minuteur = null; }
  if (!etat.chemin) return true;
  try {
    ecrireJson(FICHIER, etat.liste);
    ecritures++;
    etat.sale = false; etat.derniere = Date.now(); etat.signature = signatureDe(etat.chemin);
    return true;
  } catch { return false; }
}

let sortieBranchee = false;
function planifier() {
  if (!sortieBranchee) { sortieBranchee = true; process.on('exit', () => { if (etat.sale) ecrireJournalMaintenant(); }); }
  const attente = PAUSE_MS - (Date.now() - etat.derniere);
  if (attente <= 0) return ecrireJournalMaintenant(); // pas d'écriture depuis 1 s : on écrit tout de suite
  if (!etat.minuteur) { etat.minuteur = setTimeout(ecrireJournalMaintenant, attente); etat.minuteur.unref?.(); }
  return true;
}

// Renvoie true si l'erreur est notée (fichier écrit tout de suite ou dans la seconde), false sinon.
export function noterErreur(source, err, { details } = {}) {
  try {
    const maintenant = new Date().toISOString();
    const src = String(source || 'inconnu').slice(0, 60);
    const brut = err instanceof Error ? err.message : typeof err === 'string' ? err : (err?.message ?? String(err));
    const message = nettoyer(brut || (err?.name ?? 'Erreur sans message'));
    const pile = pileDe(err);
    const l = liste();
    const deja = l.find(x => x.source === src && x.message === message);
    if (deja) {
      deja.nb = (Number(deja.nb) || 1) + 1; deja.derniere = maintenant;
      if (pile) deja.pile = pile;
      const d = detailsPropres(details); if (d) deja.details = d;
    } else {
      const e = { id: randomUUID().slice(0, 8), quand: maintenant, source: src, message, pile, nb: 1, derniere: maintenant };
      const d = detailsPropres(details); if (d) e.details = d;
      l.push(e);
    }
    etat.liste = recentes(l).slice(0, MAX_ERREURS);
    etat.sale = true;
    return planifier();
  } catch {
    return false; // disque plein, dossier en lecture seule… : Léo continue sans journal
  }
}

// La plus récente d'abord, 200 au plus.
export function erreurs() {
  try { return liste().slice(0, MAX_ERREURS); } catch { return []; }
}

// Vide le journal. Renvoie le nombre d'erreurs retirées. Appelé seulement après le oui de l'utilisateur.
export function viderErreurs() {
  const n = erreurs().length;
  liste(); etat.liste = []; etat.sale = true;
  if (!ecrireJournalMaintenant()) ecrireJson(FICHIER, []); // l'échec remonte à l'API
  return n;
}

// ---------- Erreurs qui échappent à tout ----------

// Un message lisible, même si la raison n'est pas une Error.
export function texteRaison(r) {
  if (r instanceof Error) return r.message || r.name || 'Erreur sans message';
  if (r === undefined || r === null) return 'raison inconnue';
  if (typeof r === 'string') return r || 'raison inconnue';
  if (typeof r === 'object' && typeof r.message === 'string' && r.message) return r.message;
  try { const j = JSON.stringify(r); if (j && j !== '{}') return j.slice(0, 200); } catch { /* objet circulaire */ }
  return String(r).slice(0, 200);
}

let branche = false;
export function brancherProcessus() {
  if (branche) return; branche = true;
  process.on('uncaughtException', err => {
    noterErreur('processus', err);
    ecrireJournalMaintenant();
    // Comme avant : l'erreur s'affiche et Léo s'arrête (on ne l'avale pas en silence).
    try { process.stderr.write(`${err?.stack || err}\n`); } catch { /* sortie fermée */ }
    process.exit(1);
  });
  // Promesse rejetée sans catch : Léo reste vivant, on le note et on le dit en une ligne courte.
  process.on('unhandledRejection', raison => {
    const message = texteRaison(raison);
    // Pas une Error : on n'invente pas de pile (elle pointerait vers ce fichier).
    noterErreur('processus', raison instanceof Error ? raison : { message });
    try { process.stderr.write(`Léo : erreur notée dans le journal : ${nettoyer(message).slice(0, 200)}\n`); } catch { /* sortie fermée */ }
  });
}
