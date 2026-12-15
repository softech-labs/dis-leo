// Journal des erreurs : Léo note ses pannes dans ~/.disleo/erreurs.json (rien ne sort du PC).
// On peut le lire dans les Paramètres et le vider (après un oui).
// Règle d'or : le journal ne casse jamais Léo. noterErreur ne lance aucune exception.
// Avant d'écrire, on cache les clés, les mots de passe et le chemin du dossier personnel.
import { homedir } from 'node:os';
import { randomUUID } from 'node:crypto';
import { lireJson, ecrireJson, dossier } from './store.mjs';
import { masquer } from './memoire.mjs';

const FICHIER = 'erreurs.json';
export const MAX_ERREURS = 200;
const MAX_TEXTE = 500;

// Remplace un chemin par « ~ », sous ses deux écritures (\ et /), sans tenir compte des majuscules.
function sansChemin(t, chemin) {
  if (!chemin || chemin.length < 2) return t;
  for (const c of new Set([chemin, chemin.replace(/\\/g, '/'), chemin.replace(/\//g, '\\')])) {
    t = t.replace(new RegExp(c.replace(/[.*+?^${}()|[\]\\]/g, '\\$&'), 'gi'), '~');
  }
  return t;
}

// Nettoie un texte avant de l'écrire dans le journal.
export function nettoyer(texte) {
  let t = String(texte ?? '').slice(0, 5000);
  let d = ''; try { d = dossier(); } catch { /* dossier introuvable : on garde le reste du nettoyage */ }
  t = sansChemin(t, d);
  try { t = sansChemin(t, homedir()); } catch { /* pas de dossier personnel connu */ }
  t = t
    .replace(/\b(Bearer|Basic|Token)\s+[\w.~+/=-]+/gi, '$1 [clé masquée]')
    .replace(/([?&;](?:key|api[_-]?key|apikey|token|access[_-]?token|jeton|cle|clé|j|secret|password|pwd)=)[^&\s#'"]+/gi, '$1[masqué]')
    .replace(/\/mcp\/[^\s/?#'"]+/gi, '/mcp/[clé masquée]')
    .replace(/\b(sk|pk|rk)[-_][\w-]{6,}/gi, '[clé masquée]')
    .replace(/\b[a-f0-9]{32,}\b/gi, '[clé masquée]');
  try { t = masquer(t); } catch { /* le masquage de la mémoire a échoué : les règles ci-dessus restent */ }
  return t.length > MAX_TEXTE ? t.slice(0, MAX_TEXTE - 1) + '…' : t;
}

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

function lire() {
  const l = lireJson(FICHIER, []);
  return Array.isArray(l) ? l.filter(x => x && typeof x === 'object') : [];
}
const recentes = l => [...l].sort((a, b) => String(b.derniere || b.quand || '').localeCompare(String(a.derniere || a.quand || '')));

export function noterErreur(source, err, { details } = {}) {
  try {
    const maintenant = new Date().toISOString();
    const src = String(source || 'inconnu').slice(0, 60);
    const brut = err instanceof Error ? err.message : typeof err === 'string' ? err : (err?.message ?? String(err));
    const message = nettoyer(brut || (err?.name ?? 'Erreur sans message'));
    const pile = pileDe(err);
    const l = lire();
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
    ecrireJson(FICHIER, recentes(l).slice(0, MAX_ERREURS));
    return true;
  } catch {
    return false; // disque plein, dossier en lecture seule… : Léo continue sans journal
  }
}

// La plus récente d'abord.
export function erreurs() {
  try { return recentes(lire()); } catch { return []; }
}

// Vide le journal. Renvoie le nombre d'erreurs retirées. Appelé seulement après le oui de l'utilisateur.
export function viderErreurs() {
  const n = erreurs().length;
  ecrireJson(FICHIER, []);
  return n;
}

// Erreurs qui échappent à tout : on les note avant que Léo s'arrête.
let branche = false;
export function brancherProcessus() {
  if (branche) return; branche = true;
  process.on('uncaughtException', err => {
    noterErreur('processus', err);
    // Comme avant : l'erreur s'affiche et Léo s'arrête (on ne l'avale pas en silence).
    try { process.stderr.write(`${err?.stack || err}\n`); } catch { /* sortie fermée */ }
    process.exit(1);
  });
  process.on('unhandledRejection', raison => { noterErreur('processus', raison instanceof Error ? raison : new Error(String(raison))); });
}
