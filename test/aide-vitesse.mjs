// Aide pour les tests de vitesse : « ce texte piégé ne bloque pas Léo ».
//
// Les machines de GitHub se figent parfois une seconde ou plus : un calcul de 0,2 ms y a été mesuré à 1131 ms
// (PR n° 36) et la PR passait au rouge sans aucune erreur dans le code. On garde donc la MÊME limite, mais on
// laisse plusieurs essais : une pause de la machine ne touche pas tous les essais, un code vraiment lent les rate tous.
import assert from 'node:assert/strict';

export function dansLeTemps(faire, limite, quoi = 'calcul', { essais = 5, montre = () => performance.now() } = {}) {
  const temps = [];
  while (temps.length < essais) {
    const debut = montre();
    const resultat = faire();
    // Sans ce refus, un calcul asynchrone serait mesuré à 0 ms et le test ne vérifierait plus rien.
    assert.ok(typeof resultat?.then !== 'function', 'dansLeTemps mesure un calcul direct, pas une attente (async)');
    const ms = montre() - debut;
    temps.push(ms);
    if (ms < limite) return ms;
  }
  assert.fail(`${quoi} : trop lent ${essais} fois de suite (${temps.map(t => t.toFixed(0)).join(', ')} ms ; limite ${limite} ms)`);
}
