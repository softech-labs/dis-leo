// Garde-fous sur les scripts de l'installateur Windows (lecture seule : rien n'est lancé).
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync, readdirSync } from 'node:fs';
import { join, dirname } from 'node:path';
import { fileURLToPath } from 'node:url';

const DOSSIER = join(dirname(dirname(fileURLToPath(import.meta.url))), 'installateur');
const brut = nom => readFileSync(join(DOSSIER, nom));
const lire = nom => brut(nom).toString('utf8').replace(/^﻿/, '');
// Le code sans les commentaires « # … » de fin de ligne (assez simple pour nos scripts).
const code = texte => texte.split(/\r?\n/).map(l => l.replace(/(^|\s)#.*$/, '')).join('\n');
const SCRIPTS = readdirSync(DOSSIER).filter(f => /\.(ps1|cmd)$/i.test(f));
const INSTALLER = lire('installer.ps1');

test('installer.ps1 : n’exécute jamais du texte téléchargé (pas d’Invoke-Expression, iex, ScriptBlock::Create)', () => {
  assert.doesNotMatch(INSTALLER, /Invoke-Expression/i);
  assert.doesNotMatch(INSTALLER, /(^|[\s|;(])iex(\s|$|\()/im);
  assert.doesNotMatch(INSTALLER, /\[scriptblock\]::Create/i);
});

test('installer.ps1 : vérifie l’empreinte SHA-256 de Node avant de le décompresser', () => {
  const c = code(INSTALLER);
  assert.match(c, /\/SHASUMS256\.txt/);
  assert.match(c, /Get-FileHash\s+\$zip\s+-Algorithm\s+SHA256/i);
  const verif = c.search(/Get-FileHash/i), decompresse = c.search(/Expand-Archive/i);
  assert.ok(verif > 0 && decompresse > verif, 'Expand-Archive doit venir après la vérification');
  // Empreinte introuvable ou différente : le zip est supprimé puis l'installation s'arrête.
  assert.match(c, /if \(-not \$attendu\) \{\s*Remove-Item \$zip[^\n]*\n\s*throw/);
  assert.match(c, /if \(\$obtenu -ne \$attendu\) \{\s*Remove-Item \$zip[^\n]*\n\s*throw/);
  assert.match(c, /SecurityProtocolType\]::Tls12/);
});

test('installer.ps1 : ne contacte que nodejs.org, en https', () => {
  const adresses = [...INSTALLER.matchAll(/[a-z][a-z0-9+.-]*:\/\/[^\s'"`)]+/gi)].map(m => m[0]);
  assert.ok(adresses.length > 0);
  for (const a of adresses) assert.match(a, /^https:\/\/nodejs\.org\//, `adresse inattendue : ${a}`);
});

test('scripts de l’installateur : aucun chemin personnel', () => {
  for (const f of SCRIPTS) {
    const t = lire(f);
    assert.doesNotMatch(t, /[a-z]:\\(Users|Documents and Settings)\\/i, f);
    assert.doesNotMatch(t, /(^|[\s'"])\/(home|Users)\//m, f);
  }
});

test('désinstallation silencieuse : ne supprime jamais les données de Léo', () => {
  const c = code(lire('desinstaller.ps1'));
  assert.match(c, /param\(\[switch\]\$Silencieux\)/);
  assert.match(c, /if \(\$donnees -and -not \$Silencieux\)/);
  // La seule suppression des données est dans ce bloc, après la question « Garder ? ».
  assert.equal((c.match(/Remove-Item \$d\b/g) || []).length, 1);
  assert.ok(c.indexOf('Remove-Item $d ') > c.indexOf('if ($donnees -and -not $Silencieux)'));
});

test('scripts .ps1 avec accents : enregistrés avec BOM (sinon Windows PowerShell 5.1 abîme les accents)', () => {
  for (const f of SCRIPTS.filter(n => n.endsWith('.ps1'))) {
    const b = brut(f);
    if (b.some(x => x > 0x7f)) assert.deepEqual([...b.subarray(0, 3)], [0xef, 0xbb, 0xbf], f);
  }
});
