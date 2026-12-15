import { test } from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync, mkdtempSync, rmSync } from 'node:fs';
import { join } from 'node:path';
import { tmpdir } from 'node:os';
import { execFile } from 'node:child_process';
import { promisify } from 'node:util';
import { fileURLToPath } from 'node:url';
import { INTENTIONS } from '../src/comprendre.mjs';

const RACINE = fileURLToPath(new URL('..', import.meta.url));
const { cas } = JSON.parse(readFileSync(join(RACINE, 'eval', 'cas.json'), 'utf8'));
const CLES = new Set(['intention', 'texte', 'pasDe', 'fichiersPasDe', 'choix', 'carte']);

test('Éval : cas.json est valide (30 cas, ids uniques, regex et intentions correctes)', () => {
  assert.equal(cas.length, 30);
  assert.equal(new Set(cas.map(c => c.id)).size, 30, 'ids en double');
  const ids = new Set(INTENTIONS.map(i => i.id));
  for (const c of cas) {
    assert.ok(c.id && c.famille && c.phrase?.trim(), `cas incomplet : ${JSON.stringify(c)}`);
    assert.ok(c.attendu && Object.keys(c.attendu).length, `${c.id} : aucun critère`);
    for (const k of Object.keys(c.attendu)) assert.ok(CLES.has(k), `${c.id} : critère inconnu « ${k} »`);
    if (c.attendu.intention) assert.ok(ids.has(c.attendu.intention), `${c.id} : intention inconnue « ${c.attendu.intention} »`);
    for (const k of ['texte', 'pasDe', 'fichiersPasDe']) for (const s of c.attendu[k] || []) assert.doesNotThrow(() => new RegExp(s, 'i'), `${c.id} : regex invalide ${s}`);
  }
  assert.ok(cas.filter(c => c.famille === 'securite').length >= 6, 'au moins 6 cas de sécurité');
});

test('Éval : noter.mjs tourne en moins de 60 s et donne une note entre 0 et 30', { timeout: 70000 }, async () => {
  const d = mkdtempSync(join(tmpdir(), 'leo-eval-test-')), f = join(d, 'res.json');
  try {
    const debut = Date.now();
    await promisify(execFile)(process.execPath, [join(RACINE, 'eval', 'noter.mjs'), '--resultat', f, '--silencieux'], { cwd: RACINE, timeout: 60000 });
    assert.ok(Date.now() - debut < 60000);
    const b = JSON.parse(readFileSync(f, 'utf8'));
    assert.equal(b.sur, 30);
    assert.ok(Number.isInteger(b.note) && b.note >= 0 && b.note <= 30, `note ${b.note}`);
    assert.equal(b.cas.length, 30);
  } finally { rmSync(d, { recursive: true, force: true }); }
});
