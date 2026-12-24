// L'aide des tests de vitesse : elle pardonne une pause de la machine, jamais un code lent.
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { dansLeTemps } from './aide-vitesse.mjs';

// Une fausse montre : chaque essai dure le temps prévu, sans attendre pour de vrai.
function montre(durees) {
  let t = 0, i = 0, debut = true;
  return () => { if (!debut) t += durees[i++]; debut = !debut; return t; };
}

test('dansLeTemps : une machine qui se fige une fois ne fait pas échouer le test', () => {
  let n = 0;
  assert.equal(dansLeTemps(() => { n++; }, 500, 'x', { montre: montre([1131, 2]) }), 2);
  assert.equal(n, 2, 'on s’arrête au premier essai dans les temps');
});

test('dansLeTemps : un code lent échoue toujours, avec ses temps', () => {
  let n = 0;
  assert.throws(() => dansLeTemps(() => { n++; }, 500, 'lecture', { montre: montre([600, 610, 505, 700, 500]) }), /lecture : trop lent 5 fois de suite \(600, 610, 505, 700, 500 ms ; limite 500 ms\)/);
  assert.equal(n, 5);
});

test('dansLeTemps : l’erreur du calcul remonte, et un calcul asynchrone est refusé', () => {
  assert.throws(() => dansLeTemps(() => { throw new Error('cassé'); }, 500), /cassé/);
  assert.throws(() => dansLeTemps(async () => {}, 500), /pas une attente/);
});
