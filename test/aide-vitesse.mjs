// Aide pour les tests de vitesse : « ce texte piégé ne bloque pas Léo ».
//
// Deux pannes des machines de GitHub mettaient la PR au rouge sans aucune erreur dans le code :
// - la machine se fige une seconde : un calcul de 0,2 ms mesuré à 1131 ms (PR n° 36) → on laisse plusieurs essais ;
// - toute la machine rame, dix fois plus lente que d'habitude (24 déc. 2026 : 684 s au lieu de 90 s pour les tests)
//   → on mesure sa lenteur avec un petit calcul fixe, et la limite s'allonge d'autant.
// Sur une machine normale, la limite est exactement celle demandée. Un code vraiment lent échoue partout.
import assert from 'node:assert/strict';

const TEXTE = 'mdp: abc 1234 jean@gmail.com '.repeat(4000);
const NORMAL_MS = 6;       // durée de ce calcul sur une machine normale, arrondie vers le haut
export const LENTEUR_MAX = 20;
function calculFixe() {
  let n = 0;
  for (let i = 0; i < 400_000; i++) n = (n * 31 + i) | 0;
  for (const m of TEXTE.matchAll(/\b(\w+)@(\w+)\.com\b|\d{4}/g)) n += m.index;
  return n;
}
// Combien de fois cette machine est plus lente qu'une machine normale, en ce moment (1 = normale, 20 au plus).
export function lenteur() {
  let mieux = Infinity;
  for (let i = 0; i < 5; i++) { const t = performance.now(); calculFixe(); mieux = Math.min(mieux, performance.now() - t); }
  return Math.min(LENTEUR_MAX, Math.max(1, mieux / NORMAL_MS));
}

export function dansLeTemps(faire, limite, quoi = 'calcul', { essais = 5, montre = () => performance.now(), mesurer = lenteur } = {}) {
  const temps = [];
  let permis = limite;
  while (temps.length < essais) {
    const debut = montre();
    const resultat = faire();
    // Sans ce refus, un calcul asynchrone serait mesuré à 0 ms et le test ne vérifierait plus rien.
    assert.ok(typeof resultat?.then !== 'function', 'dansLeTemps mesure un calcul direct, pas une attente (async)');
    const ms = montre() - debut;
    temps.push(ms);
    if (ms < limite) return ms;
    permis = limite * mesurer(); // mesurée tout de suite : la même machine, au même moment
    if (ms < permis) return ms;
  }
  assert.fail(`${quoi} : trop lent ${essais} fois de suite (${temps.map(t => t.toFixed(0)).join(', ')} ms ; limite ${limite} ms, ${permis.toFixed(0)} ms sur cette machine)`);
}
