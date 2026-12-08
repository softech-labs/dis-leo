// Mandat s'adapte à la connexion : hors-ligne, lente ou bonne.
// Mesure légère (une petite requête), mise en cache 2 minutes.
let cache = null;

const SONDES = ['https://www.gstatic.com/generate_204', 'https://cloudflare.com/cdn-cgi/trace'];

export async function qualite({ force = false } = {}) {
  if (process.env.MANDAT_RESEAU) return process.env.MANDAT_RESEAU; // forcé (tests, réglage manuel)
  if (!force && cache && Date.now() - cache.t < 120_000) return cache.q;
  let q = 'hors-ligne';
  for (const url of SONDES) {
    const t0 = Date.now();
    try {
      const r = await fetch(url, { signal: AbortSignal.timeout(4000) });
      await r.arrayBuffer();
      const ms = Date.now() - t0;
      q = ms < 800 ? 'bonne' : 'lente';
      break;
    } catch { /* sonde suivante */ }
  }
  cache = { q, t: Date.now() };
  return q;
}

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
