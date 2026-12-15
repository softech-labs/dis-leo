import { test } from 'node:test';
import assert from 'node:assert/strict';
import { mkdtempSync, mkdirSync, writeFileSync, readFileSync, existsSync, renameSync } from 'node:fs';
import { join } from 'node:path';
import { tmpdir } from 'node:os';
import { choisirDossier } from '../src/store.mjs';

const MAISON = 'maison';
const NOUVEAU = join(MAISON, '.disleo');
const ANCIEN = join(MAISON, '.mandat');

// Faux disque : un ensemble de chemins qui « existent », et la liste des renommages faits.
function fauxDisque(chemins, { echec } = {}) {
  const la = new Set(chemins);
  const renommages = [];
  return {
    la, renommages,
    existe: (p) => la.has(p),
    renommer: (a, b) => {
      if (echec) { const e = new Error('verrouillé'); e.code = echec; throw e; }
      renommages.push([a, b]); la.delete(a); la.add(b);
    },
  };
}

test('Dossier : rien n\'existe → ~/.disleo, aucun renommage', () => {
  const d = fauxDisque([]);
  const r = choisirDossier({ env: {}, maison: MAISON, existe: d.existe, renommer: d.renommer });
  assert.deepEqual(r, { chemin: NOUVEAU, migre: false, erreur: null });
  assert.equal(d.renommages.length, 0);
});

test('Dossier : seulement l\'ancien ~/.mandat → renommé en ~/.disleo', () => {
  const d = fauxDisque([ANCIEN]);
  const r = choisirDossier({ env: {}, maison: MAISON, existe: d.existe, renommer: d.renommer });
  assert.deepEqual(r, { chemin: NOUVEAU, migre: true, erreur: null });
  assert.deepEqual(d.renommages, [[ANCIEN, NOUVEAU]]);
});

test('Dossier : renommage refusé (EPERM) → on garde ~/.mandat, erreur notée, rien supprimé', () => {
  const d = fauxDisque([ANCIEN], { echec: 'EPERM' });
  const r = choisirDossier({ env: {}, maison: MAISON, existe: d.existe, renommer: d.renommer });
  assert.equal(r.chemin, ANCIEN);
  assert.equal(r.migre, false);
  assert.equal(r.erreur, 'EPERM');
  assert.ok(d.la.has(ANCIEN), 'l\'ancien dossier est toujours là');
  assert.ok(!d.la.has(NOUVEAU));
});

test('Dossier : les deux existent → ~/.disleo, l\'ancien n\'est pas touché', () => {
  const d = fauxDisque([ANCIEN, NOUVEAU]);
  const r = choisirDossier({ env: {}, maison: MAISON, existe: d.existe, renommer: d.renommer });
  assert.deepEqual(r, { chemin: NOUVEAU, migre: false, erreur: null });
  assert.equal(d.renommages.length, 0);
  assert.ok(d.la.has(ANCIEN));
});

test('Dossier : DISLEO_DIR passe avant MANDAT_DIR, et aucune migration', () => {
  const d = fauxDisque([ANCIEN]);
  const r = choisirDossier({ env: { DISLEO_DIR: '/a', MANDAT_DIR: '/b' }, maison: MAISON, existe: d.existe, renommer: d.renommer });
  assert.deepEqual(r, { chemin: '/a', migre: false, erreur: null });
  assert.equal(d.renommages.length, 0);
});

test('Dossier : MANDAT_DIR seul est respecté (ancien nom)', () => {
  const d = fauxDisque([ANCIEN]);
  const r = choisirDossier({ env: { MANDAT_DIR: '/b' }, maison: MAISON, existe: d.existe, renommer: d.renommer });
  assert.deepEqual(r, { chemin: '/b', migre: false, erreur: null });
  assert.equal(d.renommages.length, 0);
});

test('Dossier : vrai disque — config.json de ~/.mandat se retrouve dans ~/.disleo', () => {
  const maison = mkdtempSync(join(tmpdir(), 'leo-dossier-'));
  mkdirSync(join(maison, '.mandat'));
  writeFileSync(join(maison, '.mandat', 'config.json'), JSON.stringify({ profil: { nom: 'Test' } }));
  const r = choisirDossier({ env: {}, maison, existe: existsSync, renommer: renameSync });
  assert.equal(r.migre, true);
  assert.equal(r.chemin, join(maison, '.disleo'));
  const c = JSON.parse(readFileSync(join(maison, '.disleo', 'config.json'), 'utf8'));
  assert.equal(c.profil.nom, 'Test');
  assert.ok(!existsSync(join(maison, '.mandat')), 'renommé, pas copié');
  // Deuxième démarrage : rien ne bouge.
  const r2 = choisirDossier({ env: {}, maison, existe: existsSync, renommer: renameSync });
  assert.deepEqual(r2, { chemin: join(maison, '.disleo'), migre: false, erreur: null });
});
