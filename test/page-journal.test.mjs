// Page « Journal » des Paramètres : onglet, appels API, confirmation, couleurs interdites.
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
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

test('aucune couleur interdite dans le bloc Journal (violet, jaune vif)', () => {
  const bloc = HTML.slice(HTML.indexOf('Journal des problèmes'), HTML.indexOf('async function pageParametres'));
  assert.ok(bloc.includes('pageJournal'));
  for (const interdit of [/violet/i, /purple/i, /#ff0\b/i, /#ffff00/i, /yellow/i]) assert.doesNotMatch(bloc, interdit);
});

test('sources : « Discussion » et source inconnue affichée telle quelle', () => {
  assert.match(HTML, /discussion:'Discussion'/);
  const bloc = HTML.slice(HTML.indexOf('const sourceJournal'), HTML.indexOf('const quandJournal'));
  assert.doesNotMatch(bloc, /:'Léo'\)/, 'plus de repli sur « Léo »');
});

test('« Copier pour signaler » montre le texte avant de copier', () => {
  const bloc = HTML.slice(HTML.indexOf('const copier='), HTML.indexOf('const vider='));
  assert.match(bloc, /el\('textarea',\{readonly:''/);
  assert.ok(bloc.includes('Vérifie le texte avant de l’envoyer : il peut contenir des noms de fichiers.'));
  assert.match(bloc, /'Copier'\)/);
  assert.ok(bloc.indexOf("el('textarea'") < bloc.indexOf('clipboard.writeText'), 'le texte est montré avant la copie');
});
