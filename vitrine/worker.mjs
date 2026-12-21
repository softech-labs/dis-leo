// Séance 20 : le service Cloudflare (Worker) de la vitrine publique « Bureau Softech ».
// Il fait trois choses, et rien d'autre :
//   1. GET  /bureau            → la page publique (lecture seule) ;
//   2. GET  /bureau/etat.json  → le dernier résumé, « ouvert » ou « fermé » ;
//   3. POST /bureau/etat       → le PC de l'utilisateur dépose son résumé (avec le jeton secret).
// Les mêmes routes marchent aussi à la racine (/, /etat.json, /etat) pour l'adresse workers.dev.
// Le site MONTRE : il n'envoie jamais d'ordre au PC. Le PC parle, le site écoute.

import { valider, MAX_OCTETS, VERSION, DUREE_CACHE_S } from './schema.mjs';
import { page } from './page.mjs';

// Plus de nouvelles depuis 5 min → le bureau est « fermé » (PC éteint ou Léo arrêté).
export const DELAI_FERME_MS = 5 * 60 * 1000;
// Le PC n'a pas le droit d'envoyer plus d'un résumé toutes les 10 s.
export const DELAI_MIN_ENVOI_MS = 10 * 1000;
// Un jeton trop court est refusé : on préfère couper le service que d'accepter un jeton faible.
export const LONGUEUR_MIN_JETON = 32;
// Combien de temps un visiteur (et le cache de Cloudflare) garde etat.json (valeur rangée dans schema.mjs).
export { DUREE_CACHE_S };

const ENTETES_SECURITE = { 'X-Content-Type-Options': 'nosniff', 'Referrer-Policy': 'no-referrer' };

// Une réponse avec les en-têtes de sécurité toujours présents.
function reponse(corps, statut, entetes = {}) {
  return new Response(corps, { status: statut, headers: { ...ENTETES_SECURITE, ...entetes } });
}

// Une réponse JSON courte (jamais d'écho de ce que le client a envoyé).
function json(objet, statut = 200, entetes = {}) {
  return reponse(JSON.stringify(objet), statut, { 'Content-Type': 'application/json; charset=utf-8', ...entetes });
}

const erreur = (statut, message, entetes = {}) => json({ erreur: message }, statut, { 'Cache-Control': 'no-store', ...entetes });

// Ramène le chemin à sa route : « /bureau/etat.json » et « /etat.json » donnent tous deux « /etat.json ».
// Le slash final est ignoré (« /bureau/ » = « /bureau » = « / »).
export function route(pathname) {
  let p = pathname.replace(/\/+$/, '') || '/';
  if (p === '/bureau') return '/';
  if (p.startsWith('/bureau/')) p = p.slice('/bureau'.length);
  return p;
}

// Un nonce neuf pour chaque page (la CSP n'autorise que le script et le style qui le portent).
function nouveauNonce() {
  const octets = crypto.getRandomValues(new Uint8Array(16));
  return btoa(String.fromCharCode(...octets)).replace(/[+/=]/g, c => ({ '+': '-', '/': '_', '=': '' })[c]);
}

const csp = nonce => [
  "default-src 'none'", `script-src 'nonce-${nonce}'`, `style-src 'nonce-${nonce}'`, "connect-src 'self'",
  "img-src 'self' data:", "base-uri 'none'", "form-action 'none'", "frame-ancestors 'none'",
].join('; ');

function servirPage(methode, env) {
  const nonce = nouveauNonce();
  return reponse(methode === 'HEAD' ? null : page(nonce, { prenom: env && env.PRENOM_VITRINE }), 200, {
    'Content-Type': 'text/html; charset=utf-8',
    'Content-Security-Policy': csp(nonce),
    'X-Frame-Options': 'DENY',
    'Cache-Control': 'no-store', // le nonce change à chaque fois : on ne garde pas la page
  });
}

// ---------- Lecture de l'état ----------

const VIDE = Object.freeze({ v: VERSION, ouvert: false, derniereActivite: null, leo: 'repos', services: [] });

// Plus grande heure qu'une date JavaScript sait représenter (en millisecondes).
const HEURE_MAX = 8.64e15;
// Une heure de réception plausible : un entier, positif, que new Date() sait lire. Sinon → « vide ».
const recuValide = r => Number.isInteger(r) && r >= 0 && r <= HEURE_MAX;

// Lit la ligne en base et fabrique l'état public. Tout ce qui sort de la base est re-vérifié :
// si quelque chose cloche (ligne absente, JSON cassé, valeur inconnue), on répond « vide ».
export async function lireEtat(env, maintenant = Date.now()) {
  const ligne = await env.DB.prepare('SELECT resume, recu FROM vitrine WHERE id = 1').first();
  if (!ligne || typeof ligne.resume !== 'string') return { ...VIDE };
  const recu = typeof ligne.recu === 'number' ? ligne.recu : typeof ligne.recu === 'string' && ligne.recu.trim() ? Number(ligne.recu) : NaN;
  if (!recuValide(recu)) return { ...VIDE };
  let brut;
  try { brut = JSON.parse(ligne.resume); } catch { return { ...VIDE }; }
  const v = valider(brut);
  if (!v.ok) return { ...VIDE };
  const ouvert = maintenant - recu < DELAI_FERME_MS;
  // Heure arrondie à la minute (inutile d'en dire plus).
  const derniereActivite = new Date(Math.floor(recu / 60000) * 60000).toISOString();
  const { leo, services } = v.resume;
  if (ouvert) return { v: VERSION, ouvert, derniereActivite, leo, services };
  // Fermé : les postes restent visibles, mais tout le monde est au repos.
  return {
    v: VERSION, ouvert, derniereActivite, leo: 'repos',
    services: services.map(s => ({ id: s.id, postes: s.postes.map(p => ({ poste: p.poste, etat: 'repos' })) })),
  };
}

// Le cache de Cloudflare (s'il existe) : la clé est l'adresse sans « ?… ».
const cacheParDefaut = () => (globalThis.caches && globalThis.caches.default) || null;
function cleCache(url) {
  const u = new URL(url);
  u.search = '';
  u.hash = '';
  return new Request(u.toString(), { method: 'GET' });
}

async function servirEtat(request, env, ctx, methode) {
  const cache = cacheParDefaut();
  const cle = cache ? cleCache(request.url) : null;
  if (cache) {
    const garde = await cache.match(cle);
    if (garde) return methode === 'HEAD' ? reponse(null, garde.status, Object.fromEntries(garde.headers)) : garde;
  }
  let etat;
  try { etat = await lireEtat(env); } catch { return erreur(503, 'base indisponible'); }
  const r = json(etat, 200, { 'Cache-Control': `public, max-age=${DUREE_CACHE_S}`, 'Access-Control-Allow-Origin': '*' });
  if (cache) {
    const mise = cache.put(cle, r.clone());
    if (ctx && typeof ctx.waitUntil === 'function') ctx.waitUntil(mise); else await mise;
  }
  return methode === 'HEAD' ? reponse(null, r.status, Object.fromEntries(r.headers)) : r;
}

// ---------- Réception du résumé envoyé par le PC ----------

// Compare deux textes sans fuite de temps ni de longueur : on compare leurs empreintes SHA-256
// (toujours 32 octets), octet par octet, sans s'arrêter au premier écart.
export async function egalSecret(a, b) {
  const enc = new TextEncoder();
  const [ha, hb] = await Promise.all([a, b].map(t => crypto.subtle.digest('SHA-256', enc.encode(String(t)))));
  const x = new Uint8Array(ha), y = new Uint8Array(hb);
  let diff = 0;
  for (let i = 0; i < x.length; i++) diff |= x[i] ^ y[i];
  return diff === 0;
}

// Lit le corps en coupant au-delà de max octets (on ne se fie pas au seul Content-Length).
// Renvoie le texte, ou null si c'est trop gros.
export async function lireCorpsLimite(request, max) {
  const annonce = Number(request.headers.get('content-length'));
  if (Number.isFinite(annonce) && annonce > max) return null;
  if (!request.body) return '';
  const lecteur = request.body.getReader();
  const morceaux = [];
  let total = 0;
  for (;;) {
    const { done, value } = await lecteur.read();
    if (done) break;
    total += value.byteLength;
    if (total > max) { try { await lecteur.cancel(); } catch { /* rien */ } return null; }
    morceaux.push(value);
  }
  const tout = new Uint8Array(total);
  let pos = 0;
  for (const m of morceaux) { tout.set(m, pos); pos += m.byteLength; }
  return new TextDecoder('utf-8', { fatal: true }).decode(tout); // octets invalides → exception
}

// Écrit le résumé, sauf si le précédent date de moins de 10 s. Une seule requête, atomique :
// la mise à jour n'a lieu que si l'ancienne réception est assez vieille.
export const SQL_ENREGISTRER = 'INSERT INTO vitrine (id, resume, recu) VALUES (1, ?1, ?2) '
  + 'ON CONFLICT(id) DO UPDATE SET resume = excluded.resume, recu = excluded.recu WHERE vitrine.recu <= ?3';

async function recevoirEtat(request, env, ctx) {
  // Le secret est nettoyé des espaces et retours à la ligne collés par erreur avec lui.
  const jeton = env && typeof env.JETON_VITRINE === 'string' ? env.JETON_VITRINE.trim() : null;
  if (!jeton || jeton.length < LONGUEUR_MIN_JETON) return erreur(503, 'vitrine pas encore configurée');
  const auth = request.headers.get('authorization') || '';
  if (!(await egalSecret(auth, `Bearer ${jeton}`))) return erreur(401, 'jeton refusé', { 'WWW-Authenticate': 'Bearer' });
  const type = (request.headers.get('content-type') || '').split(';')[0].trim().toLowerCase();
  if (type !== 'application/json') return erreur(415, 'JSON attendu');
  let texte;
  try { texte = await lireCorpsLimite(request, MAX_OCTETS); } catch { return erreur(400, 'résumé refusé'); }
  if (texte === null) return erreur(413, 'résumé trop gros');
  let brut;
  try { brut = JSON.parse(texte); } catch { return erreur(400, 'résumé refusé'); }
  const v = valider(brut);
  // La raison vient d'une liste de textes fixes (schema.mjs) : jamais un morceau du contenu reçu.
  if (!v.ok) return json({ erreur: 'résumé refusé', raison: v.raison }, 400, { 'Cache-Control': 'no-store' });
  const maintenant = Date.now(); // l'heure est celle du serveur : le PC ne l'envoie pas
  let resultat;
  try {
    resultat = await env.DB.prepare(SQL_ENREGISTRER).bind(JSON.stringify(v.resume), maintenant, maintenant - DELAI_MIN_ENVOI_MS).run();
  } catch { return erreur(503, 'base indisponible'); }
  const changes = resultat && resultat.meta ? resultat.meta.changes : undefined;
  if (changes === 0) return erreur(429, 'trop rapproché', { 'Retry-After': String(Math.ceil(DELAI_MIN_ENVOI_MS / 1000)) });
  // On efface etat.json du cache (de ce centre Cloudflare ; ailleurs il expire seul en 20 s).
  const cache = cacheParDefaut();
  if (cache) {
    const origine = new URL(request.url).origin;
    const effacer = Promise.all(['/etat.json', '/bureau/etat.json'].map(c => cache.delete(new Request(origine + c, { method: 'GET' }))));
    if (ctx && typeof ctx.waitUntil === 'function') ctx.waitUntil(effacer); else await effacer;
  }
  return reponse(null, 204, { 'Cache-Control': 'no-store' });
}

// ---------- Aiguillage ----------

const ROUTES = {
  '/': { GET: (r, env, ctx, m) => servirPage(m, env), autorise: 'GET, HEAD' },
  '/etat.json': { GET: servirEtat, autorise: 'GET, HEAD' },
  '/etat': { POST: recevoirEtat, autorise: 'POST' },
};

export default {
  async fetch(request, env, ctx) {
    const url = new URL(request.url);
    const r = ROUTES[route(url.pathname)];
    if (!r) return erreur(404, 'introuvable');
    const methode = request.method.toUpperCase();
    if (r.GET && (methode === 'GET' || methode === 'HEAD')) return r.GET(request, env, ctx, methode);
    if (r.POST && methode === 'POST') return r.POST(request, env, ctx);
    return erreur(405, 'méthode non permise', { Allow: r.autorise });
  },
};
