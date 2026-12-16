// « leo tableau » quand Léo tourne déjà : la page s'ouvre aussi sous macOS et Linux.
// Aucun vrai navigateur : un faux « open » / « xdg-open » note l'adresse dans un fichier.
// Sous Windows, on ne lance pas ce test (il ouvrirait le vrai navigateur via « cmd start »).
import { test, before, after } from 'node:test';
import assert from 'node:assert/strict';
import { createServer } from 'node:http';
import { execFile } from 'node:child_process';
import { promisify } from 'node:util';
import { mkdtempSync, writeFileSync, existsSync, readFileSync, rmSync, chmodSync } from 'node:fs';
import { join, dirname, delimiter } from 'node:path';
import { tmpdir } from 'node:os';
import { fileURLToPath } from 'node:url';

const RACINE = dirname(dirname(fileURLToPath(import.meta.url)));
const LEO = join(RACINE, 'bin', 'leo.mjs');
const executer = promisify(execFile);
const sauter = process.platform === 'win32';

let TMP, serveur, port;
before(async () => {
  if (sauter) return;
  TMP = mkdtempSync(join(tmpdir(), 'leo-ouvrir-'));
  for (const nom of ['open', 'xdg-open']) {
    const f = join(TMP, nom);
    writeFileSync(f, '#!/bin/sh\nprintf "%s" "$1" > "$LEO_TEMOIN"\n');
    chmodSync(f, 0o755);
  }
  // Un faux Léo déjà lancé : sa page d'accueil répond « Dis Léo ».
  serveur = createServer((req, res) => { res.end('<title>Dis Léo</title>'); });
  await new Promise(r => serveur.listen(0, '127.0.0.1', r));
  port = serveur.address().port;
});
after(() => { serveur?.close(); if (TMP) rmSync(TMP, { recursive: true, force: true }); });

async function lancerTableau(extra = {}) {
  const temoin = join(TMP, `temoin-${Math.random().toString(36).slice(2)}.txt`);
  const env = { ...process.env, PATH: TMP + delimiter + (process.env.PATH || ''), PORT: String(port),
    DISLEO_DIR: join(TMP, 'etat'), MANDAT_RESEAU: 'hors-ligne', LEO_TEMOIN: temoin, ...extra };
  delete env.MANDAT_DIR;
  if (!('MANDAT_SANS_NAVIGATEUR' in extra)) delete env.MANDAT_SANS_NAVIGATEUR;
  const { stdout } = await executer(process.execPath, [LEO, 'tableau'], { env, timeout: 20000 });
  return { stdout, ouvert: existsSync(temoin) ? readFileSync(temoin, 'utf8') : null };
}

test('Léo tourne déjà : la page s’ouvre aussi hors Windows', { skip: sauter }, async () => {
  const r = await lancerTableau();
  assert.match(r.stdout, /Léo tourne déjà/);
  assert.equal(r.ouvert, `http://127.0.0.1:${port}`);
});

test('Léo tourne déjà + MANDAT_SANS_NAVIGATEUR : rien ne s’ouvre', { skip: sauter }, async () => {
  const r = await lancerTableau({ MANDAT_SANS_NAVIGATEUR: '1' });
  assert.match(r.stdout, /Léo tourne déjà/);
  assert.equal(r.ouvert, null);
});

test('port pris par un autre programme : l’astuce de port est celle du shell du système', { skip: sauter }, async () => {
  const autre = createServer((req, res) => { res.end('autre programme'); });
  await new Promise(r => autre.listen(0, '127.0.0.1', r));
  try {
    const env = { ...process.env, PORT: String(autre.address().port), DISLEO_DIR: join(TMP, 'etat-port'), MANDAT_RESEAU: 'hors-ligne', MANDAT_SANS_NAVIGATEUR: '1' };
    delete env.MANDAT_DIR;
    const err = await executer(process.execPath, [LEO, 'tableau'], { env, timeout: 20000 }).then(() => null, e => e);
    assert.ok(err, 'leo tableau doit s’arrêter (code 1)');
    assert.equal(err.code, 1);
    assert.match(err.stdout, /Lance Léo sur un autre port : PORT=4748 leo tableau/);
    assert.doesNotMatch(err.stdout, /\$env:/);
  } finally { autre.close(); }
});
