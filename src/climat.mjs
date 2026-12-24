// Le temps qu'il fait à Ottawa, pour la neige de l'accueil de Léo.
// Source : Environnement et Changement climatique Canada (service public, gratuit, sans clé, usage commercial permis).
// Une seule adresse, toujours la même : rien sur toi n'est envoyé (ni ta ville, ni ton nom). Lu au plus une fois
// par demi-heure, seulement quand l'accueil est affiché et que la neige suit Ottawa.
import { requete, qualite } from './reseau.mjs';
import { VERSION } from './version.mjs';

export const ADRESSE = 'https://api.weather.gc.ca/collections/citypageweather-realtime/items/on-118?f=json';
export const SOURCE = { nom: 'Environnement et Changement climatique Canada', lien: 'https://meteo.gc.ca/fr/location/index.html?coords=45.403,-75.687' };
const GARDER_MS = 30 * 60_000, REESSAI_MS = 5 * 60_000, TROP_VIEUX_MS = 6 * 3600_000, MAX_OCTETS = 1_000_000;

let cache = null, enCours = null;
export function oublier() { cache = null; enCours = null; } // pour les tests

// Le service range ses valeurs de plusieurs façons (12, {value:12}, {value:{en:12,fr:12}}) : on accepte les trois.
function lire(v, langue = 'fr') {
  for (let i = 0; i < 4 && v && typeof v === 'object'; i++) v = v[langue] ?? v.value ?? v.en ?? v.fr;
  return v === null || typeof v === 'object' ? undefined : v;
}
const nombre = v => { const x = lire(v); if (x === undefined || x === '') return null; const n = Number(x); return Number.isFinite(n) ? n : null; };

// Transforme la réponse en { etat, force, vent, temperature, texte }.
//   neige : il neige là-bas · froid : pas de neige qui tombe, mais il gèle · doux : ni l'un ni l'autre
export function comprendre(donnees, maintenant = Date.now()) {
  const c = donnees?.properties?.currentConditions;
  if (!c || typeof c !== 'object') return null;
  const fr = String(lire(c.condition, 'fr') ?? '').trim().slice(0, 80), en = String(lire(c.condition, 'en') ?? '').trim().slice(0, 80);
  const temperature = nombre(c.temperature), rafale = nombre(c.wind?.gust) ?? 0, vent = Math.max(nombre(c.wind?.speed) ?? 0, rafale * .7);
  if (!fr && !en && temperature === null) return null;
  const quand = Date.parse(String(lire(c.timestamp, 'en') ?? '')); // une observation trop vieille ne dit plus rien
  if (Number.isFinite(quand) && maintenant - quand > TROP_VIEUX_MS) return null;
  const t = (en + ' ' + fr).toLowerCase();
  const neige = /snow|flurr|blizzard|neige|poudrerie/.test(t);
  let force = 0;
  if (neige) force = /heavy|blizzard|forte/.test(t) ? 1.15 : /light|flurr|grain|faible|averse/.test(t) ? .45 : .75;
  return { etat: neige ? 'neige' : temperature !== null && temperature <= 1 ? 'froid' : 'doux', force, vent: Math.min(1, vent / 50), temperature: temperature === null ? null : Math.round(temperature), texte: fr || en };
}

async function telecharger() {
  const r = await requete(ADRESSE, { headers: { Accept: 'application/geo+json, application/json', 'User-Agent': `DisLeo/${VERSION} (+https://github.com/softech-labs/dis-leo)` }, redirect: 'error' }, { essais: 1, delaiMs: 8000 });
  if (!r.ok) throw new Error('réponse ' + r.status);
  const texte = await r.text();
  if (texte.length > MAX_OCTETS) throw new Error('réponse trop longue');
  return JSON.parse(texte);
}

// Ne lève jamais d'erreur : sans réseau, etat = 'inconnu' et la page suit le calendrier.
export async function climat({ lireReseau = qualite, charger = telecharger, maintenant = Date.now } = {}) {
  if (cache && maintenant() < cache.jusqua) return cache.v;
  enCours ??= (async () => {
    let v = null;
    try { if (await lireReseau() !== 'hors-ligne') v = comprendre(await charger(), maintenant()); } catch { /* service absent : on suit le calendrier */ }
    const rep = { ville: 'Ottawa', source: SOURCE, ...(v || { etat: 'inconnu', force: 0, vent: 0, temperature: null, texte: '' }), lu: new Date(maintenant()).toISOString() };
    cache = { v: rep, jusqua: maintenant() + (v ? GARDER_MS : REESSAI_MS) };
    return rep;
  })().finally(() => { enCours = null; });
  return enCours;
}
