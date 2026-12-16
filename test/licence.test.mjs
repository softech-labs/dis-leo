// Licence du projet : AGPL-3.0-or-later (package.json + texte officiel), et licence de la police Archivo.
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { join, dirname } from 'node:path';
import { fileURLToPath } from 'node:url';

const RACINE = dirname(dirname(fileURLToPath(import.meta.url)));
// Sous Windows, git peut rendre des fins de ligne CRLF et un éditeur ajouter un BOM : on les retire avant de comparer.
const lire = f => readFileSync(join(RACINE, f), 'utf8').replace(/^\uFEFF/, '').replace(/\r\n/g, '\n');

test('Licence : AGPL-3.0-or-later dans package.json', () => {
  const pkg = JSON.parse(lire('package.json'));
  assert.equal(pkg.license, 'AGPL-3.0-or-later');
});

test('Licence : texte officiel complet de l’AGPL dans LICENSE', () => {
  const t = lire('LICENSE');
  assert.ok(t.startsWith('GNU AFFERO GENERAL PUBLIC LICENSE'), 'LICENSE doit commencer par le titre de l’AGPL');
  assert.ok(t.includes('13. Remote Network Interaction'), 'article 13 manquant');
  assert.ok(t.includes('END OF TERMS AND CONDITIONS'), 'fin des conditions manquante');
});

test('Police Archivo : texte de la licence OFL livré dans public/OFL.txt', () => {
  assert.ok(lire('public/OFL.txt').includes('SIL OPEN FONT LICENSE'));
});
