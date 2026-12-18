// Séance 13 : le tableau suit le « journal du bureau » en direct (flux text/event-stream).
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { fileURLToPath } from 'node:url';

const lire = f => readFileSync(fileURLToPath(new URL('../public/' + f, import.meta.url)), 'utf8');
const HTML = lire('tableau.html');
const PAGE_CLAUDE = lire('claude-page.js');
const BLOC = HTML.slice(HTML.indexOf('LE BUREAU EN DIRECT'), HTML.indexOf('function afficherFichiers'));

// L'analyseur est une fonction pure : on la sort de la page pour la tester pour de vrai.
const SOURCE = HTML.slice(HTML.indexOf('// <analyseur-flux>'), HTML.indexOf('// </analyseur-flux>'));
const decouperFlux = new Function(SOURCE + '\nreturn decouperFlux;')();

test('le bloc « bureau en direct » existe', () => {
  assert.ok(BLOC.length > 500);
  assert.ok(SOURCE.includes('function decouperFlux'));
});

test('analyseur : un message complet donne une ligne et son numéro', () => {
  const { msgs, reste } = decouperFlux('id: 7\nevent: bureau\ndata: {"n":7,"qui":"leo-web","quoi":"etape-fait"}\n\n');
  assert.equal(reste, '');
  assert.equal(msgs.length, 1);
  assert.equal(msgs[0].id, '7');
  assert.equal(msgs[0].event, 'bureau');
  assert.deepEqual(msgs[0].ligne, { n: 7, qui: 'leo-web', quoi: 'etape-fait' });
});

test('analyseur : un message coupé en deux morceaux est recollé', () => {
  const a = decouperFlux('id: 3\nevent: bur');
  assert.equal(a.msgs.length, 0);
  assert.equal(a.reste, 'id: 3\nevent: bur');
  const b = decouperFlux(a.reste + 'eau\ndata: {"n":3,"qui":"leo-chef"}\n\nid: 4\nda');
  assert.equal(b.msgs.length, 1);
  assert.equal(b.msgs[0].event, 'bureau');
  assert.equal(b.msgs[0].ligne.n, 3);
  assert.equal(b.reste, 'id: 4\nda');
});

test('analyseur : le signal de vie « : vie » est ignoré', () => {
  const { msgs, reste } = decouperFlux(': vie\n\n: vie\n\nid: 9\nevent: bureau\ndata: {"n":9}\n\n');
  assert.equal(msgs.length, 1);
  assert.equal(msgs[0].ligne.n, 9);
  assert.equal(reste, '');
});

test('analyseur : un JSON cassé ne fait pas tomber la page', () => {
  const { msgs } = decouperFlux('id: 5\nevent: bureau\ndata: {pas du json\n\nid: 6\nevent: bureau\ndata: "texte"\n\nid: 7\nevent: bureau\ndata: {"n":7}\n\n');
  assert.equal(msgs.length, 3);
  assert.equal(msgs[0].ligne, null);
  assert.equal(msgs[0].id, '5', 'le numéro est gardé même si la ligne est illisible');
  assert.equal(msgs[1].ligne, null, 'seul un objet est accepté');
  assert.equal(msgs[2].ligne.n, 7);
});

test('analyseur : fins de ligne Windows et données sur plusieurs lignes', () => {
  const { msgs } = decouperFlux('id: 2\r\nevent: bureau\r\ndata: {"n":2,\r\ndata: "qui":"x"}\r\n\r\n');
  assert.equal(msgs.length, 1);
  assert.deepEqual(msgs[0].ligne, { n: 2, qui: 'x' });
});

test('le flux passe le jeton dans l’en-tête x-mandat, jamais dans l’adresse', () => {
  const appel = BLOC.match(/fetch\('\/api\/bureau\/flux'[^;]*?\{headers:\{([^}]*)\}/);
  assert.ok(appel, 'appel fetch du flux trouvé');
  assert.match(appel[1], /'x-mandat':JETON/);
  const adresse = BLOC.slice(BLOC.indexOf("fetch('/api/bureau/flux'"), BLOC.indexOf('{headers:', BLOC.indexOf("fetch('/api/bureau/flux'")));
  assert.doesNotMatch(adresse, /JETON|jeton|mandat=/i);
  assert.match(adresse, /\?depuis=/, 'reprise sans doublon grâce à ?depuis=');
  assert.match(BLOC, /getReader\(\)/);
  assert.match(BLOC, /new TextDecoder\(\)/);
});

test('reconnexion avec attente croissante, bornée à 30 s, et 30 s sur 429', () => {
  assert.match(BLOC, /attente=2000/);
  assert.match(BLOC, /attente=Math\.min\(attente\*2,30000\)/);
  assert.match(BLOC, /r\.status===429/);
  assert.match(BLOC, /trop\?30000:attente/);
});

test('le flux est coupé quand l’onglet est caché et rebranché au retour', () => {
  assert.match(BLOC, /new AbortController\(\)/);
  assert.match(BLOC, /\.abort\(\)/);
  assert.match(BLOC, /document\.hidden/);
  assert.match(BLOC, /addEventListener\('visibilitychange',verifier\)/);
});

test('flux branché : les relances ralentissent, sinon on garde les valeurs d’avant', () => {
  assert.match(HTML, /Direct\.branche\(\)\?5000:1300/);
  assert.match(PAGE_CLAUDE, /Direct\.branche\(\)\?8000:3500/);
  assert.match(PAGE_CLAUDE, /typeof Direct==='object'/, 'la page Claude marche aussi sans le flux');
});

test('le témoin « En direct » / « Hors direct » est dans la page des agents', () => {
  assert.ok(BLOC.includes("'En direct'"));
  assert.ok(BLOC.includes("'Hors direct'"));
  assert.match(HTML, /el\('h1',\{\},'Mon entreprise'\),Direct\.temoin\(\)/);
  assert.match(HTML, /\.temoin-direct\.oui\{[^}]*var\(--vert\)/);
  assert.match(HTML, /prefers-reduced-motion:reduce\)\{\.temoin-direct/);
});

test('aucun innerHTML ni couleur interdite dans le bloc du flux', () => {
  assert.doesNotMatch(BLOC, /innerHTML|insertAdjacentHTML|outerHTML/);
  const css = HTML.slice(HTML.indexOf('Témoin du journal du bureau'), HTML.indexOf('@keyframes pouls-direct'));
  for (const zone of [BLOC, css]) for (const interdit of [/violet/i, /purple/i, /#ff0\b/i, /#ffff00/i, /yellow/i]) assert.doesNotMatch(zone, interdit);
});

test('chaque type de ligne du journal a une phrase en français simple', () => {
  for (const quoi of ['mission-debut', 'etape-debut', 'etape-fait', 'etape-echec', 'manque', 'revue', 'correction', 'mission-fin', 'embauche', 'depart', 'claude-debut', 'claude-agent-debut', 'claude-agent-fin', 'claude-fin'])
    assert.ok(BLOC.includes(`'${quoi}':'`), quoi);
});
