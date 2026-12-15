// Page « Journal » des Paramètres : onglet, appels API, confirmation, couleurs interdites.
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { execFileSync } from 'node:child_process';
import { fileURLToPath } from 'node:url';

const CHEMIN = fileURLToPath(new URL('../public/tableau.html', import.meta.url));
const HTML = readFileSync(CHEMIN, 'utf8');

test('l’onglet Journal existe dans la navigation des Paramètres', () => {
  assert.match(HTML, /\['journal','Journal'\]/);
  assert.match(HTML, /bloc\('journal','Journal'/);
  assert.match(HTML, /Rien ne quitte ton PC\./);
  assert.match(HTML, /Aucun problème noté\./);
});

test('la page utilise les deux appels de l’API du journal', () => {
  assert.match(HTML, /api\('erreurs'\)/);
  assert.match(HTML, /api\('erreurs\/vider',\{\}\)/);
});

test('vider le journal demande confirmation', () => {
  assert.ok(HTML.includes('Effacer les ${n} problèmes notés ? Ça ne peut pas être annulé.'));
  assert.match(HTML, /Copier pour signaler/);
  assert.match(HTML, /Détails techniques/);
});

test('aucune couleur interdite ajoutée (violet, jaune vif)', () => {
  let ajout = HTML.slice(HTML.indexOf('Journal des problèmes'), HTML.indexOf('async function pageParametres'));
  try {
    ajout += '\n' +
      execFileSync('git', ['diff', 'origin/main', '--', CHEMIN], { encoding: 'utf8', cwd: fileURLToPath(new URL('..', import.meta.url)) })
      .split('\n').filter(l => l.startsWith('+') && !l.startsWith('+++')).join('\n');
  } catch { /* pas de git : on garde le bloc Journal seul */ }
  assert.ok(ajout.includes('pageJournal'));
  for (const interdit of [/violet/i, /purple/i, /#ff0\b/i, /#ffff00/i, /yellow/i]) assert.doesNotMatch(ajout, interdit);
});
