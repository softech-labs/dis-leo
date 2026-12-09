import { test } from 'node:test';
import assert from 'node:assert/strict';
const S = await import('../src/studio.mjs');
const a = { nom: 'vlog.mp4', duree: 60, largeur: 1920, hauteur: 1080, vertical: false, son: true, coupes: [5], silences: [[10, 14], [30, 31]], blancs: 5, volumeMoyen: -33, analyseJusqua: 60 };

test('Studio : garde les passages parlés avec une petite marge', () => {
  assert.deepEqual(S.segmentsGardes(a), [[0, 10.18], [13.82, 30.18], [30.82, 60]]);
  assert.deepEqual(S.segmentsGardes({ ...a, silences: [] }), [[0, 60]]);
});

test('Studio : le diagnostic dit quoi faire et quelles skills il faut', () => {
  const d = S.diagnostic(a, ['remotion-best-practices']);
  assert.ok(d.idees.includes('couper-blancs') && d.idees.includes('son') && d.idees.includes('vertical'));
  assert.ok(d.constats.some(c => /blancs/.test(c)) && d.constats.some(c => /son est faible/.test(c)));
  assert.deepEqual(d.manquent, ['remotion-captions']);
});
