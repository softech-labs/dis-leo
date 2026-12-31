// Mandat s'adapte à la connexion : hors-ligne, lente ou bonne.
// Mesure légère (une petite requête), mise en cache 2 minutes ; « hors ligne », lui, n'est gardé que 5 secondes.
import * as net from 'node:net';
const { isIP } = net;

// Node abandonne chaque adresse d'un site au bout de 250 ms avant d'essayer la suivante. Loin des serveurs (Afrique, 4G, wifi chargé),
// une adresse répond souvent en 300 à 900 ms : toutes étaient abandonnées et Léo disait « pas de connexion » alors qu'elle marchait.
export const ATTENTE_ADRESSE_MS = 3000;
try { net.setDefaultAutoSelectFamilyAttemptTimeout?.(ATTENTE_ADRESSE_MS); } catch { /* vieux Node : son réglage */ }

let cache = null;

const SONDES = ['https://www.gstatic.com/generate_204', 'https://cloudflare.com/cdn-cgi/trace', 'https://www.wikipedia.org/robots.txt'];
const DUREE_MS = 120_000, DUREE_HORS_LIGNE_MS = 5_000;

export async function qualite({ force = false } = {}) {
  if (process.env.MANDAT_RESEAU) return process.env.MANDAT_RESEAU; // forcé (tests, réglage manuel)
  if (!force && cache && Date.now() - cache.t < (cache.q === 'hors-ligne' ? DUREE_HORS_LIGNE_MS : DUREE_MS)) return cache.q;
  // Les trois sondes en même temps : une seule qui répond suffit. « Hors ligne » demande que les trois échouent.
  const t0 = Date.now();
  const q = await Promise.any(SONDES.map(async url => {
    const r = await fetch(url, { signal: AbortSignal.timeout(8000) });
    try { await r.body?.cancel(); } catch { /* déjà fermé */ }
    return Date.now() - t0 < 800 ? 'bonne' : 'lente';
  })).catch(() => 'hors-ligne');
  cache = { q, t: Date.now() };
  return q;
}
// Un site vient de répondre : la connexion marche, inutile de croire une vieille mesure « hors ligne ».
export function reseauVu() { if (cache?.q === 'hors-ligne') cache = null; }

// Réglages par qualité : taille des lots, IA distante autorisée, délai max par requête.
export function reglages(q) {
  return {
    'bonne': { lot: 100, iaDistante: true, delaiMs: 15_000 },
    'lente': { lot: 20, iaDistante: false, delaiMs: 30_000 },
    'hors-ligne': { lot: 0, iaDistante: false, delaiMs: 0 },
  }[q];
}

// Requête robuste : nouvelles tentatives avec attente croissante (utile en connexion lente).
export async function requete(url, options = {}, { essais = 3, delaiMs = 15_000 } = {}) {
  let derniere;
  for (let i = 0; i < essais; i++) {
    try {
      const r = await fetch(url, { ...options, signal: AbortSignal.timeout(delaiMs) });
      if (r.status >= 500 || r.status === 429) throw new Error('HTTP ' + r.status);
      return r;
    } catch (e) {
      derniere = e;
      await new Promise(res => setTimeout(res, 1000 * 2 ** i));
    }
  }
  throw derniere;
}

// --- Garde-fou réseau partagé (mails, sources, recherche) : jamais ton ordinateur ni ton réseau local ---
function ipv4Privee(x) {
  const [a, b, c] = x.split('.').map(Number);
  return a === 0 || a === 10 || a === 127 || a >= 224 // 0.0.0.0/8, privé, boucle locale, multicast et réservé
    || (a === 169 && b === 254) || (a === 172 && b >= 16 && b <= 31) || (a === 192 && b === 168)
    || (a === 100 && b >= 64 && b <= 127) // 100.64.0.0/10 (réseau de l'opérateur)
    || (a === 198 && (b === 18 || b === 19)) // 198.18.0.0/15 (bancs de test)
    || (a === 192 && b === 0 && (c === 0 || c === 2)) || (a === 198 && b === 51 && c === 100) || (a === 203 && b === 0 && c === 113);
}

// IPv6 développée en 8 nombres (« ::1 » → [0,0,0,0,0,0,0,1]) ; null si illisible.
function morceauxIpv6(x) {
  let t = x.split('%')[0];
  const v4 = /(\d+\.\d+\.\d+\.\d+)$/.exec(t);
  if (v4) {
    if (isIP(v4[1]) !== 4) return null;
    const [a, b, c, d] = v4[1].split('.').map(Number);
    t = t.slice(0, -v4[1].length) + ((a << 8) | b).toString(16) + ':' + ((c << 8) | d).toString(16);
  }
  const [gauche, droite, ...trop] = t.split('::');
  if (trop.length) return null;
  const g = gauche ? gauche.split(':') : [], d = droite !== undefined ? (droite ? droite.split(':') : []) : null;
  const manque = 8 - g.length - (d ? d.length : 0);
  if (d ? manque < 0 : manque !== 0) return null;
  const tout = [...g, ...(d ? Array(manque).fill('0') : []), ...(d || [])].map(h => parseInt(h, 16));
  return tout.length === 8 && tout.every(n => n >= 0 && n <= 0xffff) ? tout : null;
}

export function ipPrivee(ip) {
  const x = String(ip || '').toLowerCase().replace(/^\[|\]$/g, '');
  if (isIP(x) === 4) return ipv4Privee(x);
  if (isIP(x.split('%')[0]) === 6) {
    const m = morceauxIpv6(x);
    if (!m) return true;
    const v4 = () => `${m[6] >> 8}.${m[6] & 255}.${m[7] >> 8}.${m[7] & 255}`;
    if (m.slice(0, 5).every(n => n === 0) && m[5] === 0xffff) return ipv4Privee(v4()); // ::ffff:x.x.x.x
    if (m.slice(0, 6).every(n => n === 0)) return true; // ::, ::1 et ::x.x.x.x (ancienne forme) : refusés
    if (m.slice(0, 4).every(n => n === 0) && m[4] === 0xffff && m[5] === 0) return true; // ::ffff:0:x.x.x.x (::ffff:0:0/96, traduction IPv4)
    if (m[0] === 0x100 && m[1] === 0 && m[2] === 0 && m[3] === 0) return true; // 100::/64 (adresses à jeter)
    if (m[0] === 0x64 && m[1] === 0xff9b) return true; // 64:ff9b::/96 et 64:ff9b:1::/48 (passerelle vers IPv4)
    if (m[0] === 0x2002) return true; // 2002::/16 (6to4 : cache une adresse IPv4)
    if (m[0] === 0x2001 && (m[1] === 0 || m[1] === 0xdb8)) return true; // Teredo, documentation
    if (m[0] >= 0xfc00 && m[0] <= 0xfdff) return true; // fc00::/7 (réseau privé)
    if (m[0] >= 0xfe80 && m[0] <= 0xfeff) return true; // fe80::/10 (lien local) et fec0::/10 (site local)
    if (m[0] >= 0xff00) return true; // ff00::/8 (multicast)
    return false;
  }
  return true; // pas une adresse reconnue : on refuse
}

// Envoie une requête à l'adresse IP déjà vérifiée : le nom n'est pas résolu une 2e fois
// (sinon un site piégé pourrait répondre « réseau local » au 2e coup). Le certificat est vérifié pour le vrai nom.
// La réponse part au tour suivant, comme une vraie résolution : donnée tout de suite, une adresse injoignable (IPv6 sur une connexion qui
// n'en a pas) faisait échouer la connexion avant que quelqu'un écoute, et Léo se fermait.
export const lookupFixe = ip => (hote, options, rappel) => {
  if (typeof options === 'function') { rappel = options; options = {}; }
  const famille = isIP(ip);
  setImmediate(() => (options?.all ? rappel(null, [{ address: ip, family: famille }]) : rappel(null, ip, famille)));
};
