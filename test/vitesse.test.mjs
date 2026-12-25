// L'aide des tests de vitesse : elle pardonne une pause de la machine, jamais un code lent.
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { dansLeTemps, lenteur, LENTEUR_MAX } from './aide-vitesse.mjs';

// Une fausse montre : chaque essai dure le temps prévu, sans attendre pour de vrai.
function montre(durees) {
  let t = 0, i = 0, debut = true;
  return () => { if (!debut) t += durees[i++]; debut = !debut; return t; };
}

test('dansLeTemps : une machine qui se fige une fois ne fait pas échouer le test', () => {
  let n = 0;
  assert.equal(dansLeTemps(() => { n++; }, 500, 'x', { montre: montre([1131, 2]), mesurer: () => 1 }), 2);
  assert.equal(n, 2, 'on s’arrête au premier essai dans les temps');
});

test('dansLeTemps : un code lent échoue toujours, avec ses temps', () => {
  let n = 0;
  assert.throws(() => dansLeTemps(() => { n++; }, 500, 'lecture', { montre: montre([600, 610, 505, 700, 500]), mesurer: () => 1 }), /lecture : trop lent 5 fois de suite \(600, 610, 505, 700, 500 ms ; limite 500 ms, 500 ms sur cette machine\)/);
  assert.equal(n, 5);
});

test('dansLeTemps : l’erreur du calcul remonte, et un calcul asynchrone est refusé', () => {
  assert.throws(() => dansLeTemps(() => { throw new Error('cassé'); }, 500), /cassé/);
  assert.throws(() => dansLeTemps(async () => {}, 500), /pas une attente/);
});

test('dansLeTemps : une machine dix fois plus lente a dix fois plus de temps, pas plus', () => {
  const lente = durees => dansLeTemps(() => {}, 500, 'x', { montre: montre(durees), mesurer: () => 10 });
  assert.equal(lente([4900]), 4900);
  assert.throws(() => lente([5100, 5200, 5300, 5400, 5500]), /5000 ms sur cette machine/);
});

test('lenteur : jamais moins de 1 (la limite demandée reste la limite), jamais plus que le plafond', t => {
  const l = lenteur();
  t.diagnostic(`lenteur de cette machine : ${l.toFixed(2)}`); // à relire dans le journal de la CI si un test de vitesse échoue
  assert.ok(l >= 1 && l <= LENTEUR_MAX);
});
