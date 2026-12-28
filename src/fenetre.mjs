// Ce qu'Ollama peut garder sous les yeux. Au-delà (4 096 jetons d'habitude, question et réponse ensemble), il coupe SANS LE DIRE, et c'est
// le début qui saute : les règles de Léo, et la question avec elles. Léo compte donc avant d'envoyer, et raccourcit lui-même ce qui compte le moins.
import { totalmem } from 'node:os';
import { jetons } from './documents/passages.mjs';

// Le modèle reste en mémoire 30 minutes après ta dernière demande (5 par défaut) : le recharger, puis tout relire, prend du temps.
// Sur un PC qui a peu de mémoire, Ollama garde son réglage habituel, pour ne pas gêner tes autres programmes.
export const GARDER = totalmem() >= 7.5 * 2 ** 30 ? '30m' : '5m';
export const garderEnTete = m => (m?.nom === 'Ollama' && !m.enLigne ? { keep_alive: GARDER } : {});

export const HABITUELLE = 4096;
const vues = new Map(); // modèle → { n, t }
// La vraie taille, dite par Ollama quand le modèle est chargé. Pas de réponse : la taille habituelle, la plus petite.
export async function fenetre(m) {
  const cle = `${m.url} ${m.modele}`, v = vues.get(cle); if (v && Date.now() - v.t < 60_000) return v.n;
  let n = v?.n || HABITUELLE, vu = false;
  try {
    const r = await fetch(m.url.replace(/\/v1$/, '/api/ps'), { signal: AbortSignal.timeout(1500) });
    const l = r.ok ? (await r.json()).models || [] : [], x = l.find(y => y.name === m.modele || y.model === m.modele);
    if (x?.context_length >= 1024) { n = x.context_length; vu = true; }
  } catch { /* vieil Ollama, ou occupé */ }
  if (vu) vues.set(cle, { n, t: Date.now() });
  return n;
}

const COUPE = '\n[… passage retiré, trop long …]\n';
// Garde le début et la fin d'un texte (la question est à la fin), retire le milieu.
function milieu(texte, place) {
  if (jetons(texte) <= place) return texte;
  const lettres = Math.max(0, Math.floor(place * 3.2) - COUPE.length), fin = Math.min(Math.ceil(lettres * 0.6), 6000);
  let t = texte.slice(0, lettres - fin) + COUPE + texte.slice(-fin || texte.length);
  while (jetons(t) > place && t.length > 400) { const k = Math.ceil((jetons(t) - place) * 1.5) + 20, i = t.indexOf(COUPE); t = i > k ? t.slice(0, i - k) + t.slice(i) : t.slice(0, i + COUPE.length) + t.slice(i + COUPE.length + k); }
  return t;
}
// → { texte, max } : ce qui part, et la longueur qui reste pour la réponse (au moins 500 jetons, ou ce qui était demandé si c'est moins).
// La mémoire de Léo cède sa place la première, puis le milieu de la suite (une page web, une skill). Jamais le début, jamais ta phrase.
export function tenir({ debut = '', memoire = '', suite = '', regle = '', max = 1200, place = HABITUELLE }) {
  const coller = c => `${debut}${c ? `${c}\n---\n` : ''}`;
  const libre = place - 60 - jetons(regle) - jetons(debut), pourLire = libre - Math.min(max, 500);
  let c = memoire, s = suite;
  if (jetons(c) + jetons(s) + 4 > pourLire) {
    const reste = pourLire - jetons(s) - 4;
    c = reste < 60 ? '' : jetons(c) > reste ? c.slice(0, Math.floor(reste * 3)).replace(/\n[^\n]*$/, '') : c;
    s = milieu(s, Math.max(200, pourLire - (c ? jetons(c) + 4 : 0)));
  }
  return { texte: coller(c) + s, max: Math.max(200, Math.min(max, libre - jetons(c) - jetons(s) - 4)) };
}
