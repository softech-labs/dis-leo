// Ce qu'Ollama peut garder sous les yeux. Au-delà (4 096 jetons d'habitude, question et réponse ensemble), il coupe SANS LE DIRE, et c'est
// le début qui saute : les règles de Léo, et la question avec elles. Léo compte donc avant d'envoyer, et raccourcit lui-même ce qui compte le moins.
import { totalmem } from 'node:os';
import { jetons } from './documents/passages.mjs';

// Le modèle reste en mémoire 30 minutes après ta dernière demande (5 par défaut) : le recharger, puis tout relire, prend du temps.
// Sur un PC qui a peu de mémoire, Léo ne demande rien : Ollama garde son réglage (ou le tien), pour ne pas gêner tes autres programmes.
export const garderPour = memoire => (memoire >= 7.5 * 2 ** 30 ? { keep_alive: '30m' } : {});
export const GARDER = garderPour(totalmem());
export const garderEnTete = m => (m?.nom === 'Ollama' && !m.enLigne ? GARDER : {});

export const HABITUELLE = 4096;
const vues = new Map(); // modèle → { n, t }
// La vraie taille, dite par Ollama quand le modèle est chargé. Pas de réponse : la dernière vue, sinon la taille habituelle.
export async function fenetre(m) {
  const cle = `${m.url} ${m.modele}`, v = vues.get(cle);
  if (v && Date.now() - v.t < 60_000) return v.n;
  try {
    const r = await fetch(m.url.replace(/\/v1$/, '/api/ps'), { signal: AbortSignal.timeout(1500) });
    const l = r.ok ? (await r.json()).models || [] : [], x = l.find(y => y.name === m.modele || y.model === m.modele);
    if (x?.context_length >= 1024) { vues.set(cle, { n: x.context_length, t: Date.now() }); return x.context_length; }
  } catch { /* vieil Ollama, ou occupé */ }
  return v?.n || HABITUELLE;
}

const COUPE = '\n[… passage retiré, trop long …]\n', BOUT = 300;
// Garde le début et la fin d'un texte, retire le milieu. Les 300 dernières lettres restent toujours : c'est souvent là qu'est la question.
export function milieu(texte, place) {
  if (jetons(texte) <= place) return texte;
  let lettres = texte.length;
  for (let i = 0; i < 80 && lettres > 2 * BOUT; i++) {
    const t = texte.slice(0, Math.floor(lettres / 2)) + COUPE + texte.slice(-Math.floor(lettres / 2)), n = jetons(t);
    if (n <= place) return t;
    lettres = Math.floor(lettres * Math.min(0.95, place / n));
  }
  return COUPE + texte.slice(-BOUT);
}

// Fait tenir une demande dans la fenêtre. Dans l'ordre, ce qui cède sa place :
//   1. memoire : les leçons et les vieux travaux     2. suite : les décisions, une skill, une page web (le milieu saute)
//   3. echanges : l'échange en cours, à la fin de debut     4. fin : ta phrase, en tout dernier recours (coupe = true, et Léo te le dit)
// → { texte, max, coupe } ; max : la longueur qui reste pour la réponse.
export function tenir({ debut = '', echanges = '', memoire = '', suite = '', fin = '', regle = '', max = 1200, place = HABITUELLE }) {
  if (!echanges || !debut.endsWith(echanges)) echanges = '';
  const libre = place - 60 - jetons(regle), utile = m => libre - Math.min(max, m);
  const total = () => jetons(debut) + jetons(memoire) + jetons(suite) + jetons(fin) + 4;
  const colle = coupe => ({ texte: `${debut}${memoire ? `${memoire}\n---\n` : ''}${suite}${fin}`, max: Math.max(200, Math.min(max, libre - total())), coupe });
  if (total() > utile(500)) {
    const reste = utile(500) - (total() - jetons(memoire));
    memoire = reste < 60 ? '' : memoire.slice(0, Math.floor(reste * 3)).replace(/\n[^\n]*$/, '');
  }
  if (total() > utile(500) && suite) {
    const reste = utile(500) - (total() - jetons(suite));
    suite = fin && reste < 150 ? '' : milieu(suite, Math.max(150, reste)); // sans « fin », suite contient ta demande : jamais vidée
  }
  if (total() > utile(300) && echanges) debut = debut.slice(0, -echanges.length) + (total() - utile(300) < jetons(echanges) - 150 ? milieu(echanges, jetons(echanges) - (total() - utile(300))) : '');
  let coupe = false;
  if (total() > utile(300) && fin) { fin = milieu(fin, Math.max(200, utile(300) - (total() - jetons(fin)))); coupe = true; }
  return colle(coupe);
}
