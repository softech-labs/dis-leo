// Le labo (séance 31) : quels tests lancer, dans quelle copie, et que veut dire leur réponse.
import test from 'node:test';
import assert from 'node:assert/strict';
import { mkdtempSync, mkdirSync, writeFileSync, readFileSync, existsSync, rmSync, symlinkSync } from 'node:fs';
import { join, dirname } from 'node:path';
import { tmpdir } from 'node:os';

const etat = mkdtempSync(join(tmpdir(), 'leo-etat-')); process.env.DISLEO_DIR = process.env.MANDAT_DIR = etat; process.env.MA_CLE_SECRETE = 'ne-doit-pas-passer';
const L = await import('../src/labo.mjs'), K = await import('../src/carte-projet.mjs');
const WIN = process.platform === 'win32';
function projet(fichiers) { const d = mkdtempSync(join(tmpdir(), 'leo-projet-')); for (const [f, c] of Object.entries(fichiers)) { mkdirSync(dirname(join(d, f)), { recursive: true }); writeFileSync(join(d, f), c); } return d; }
const PKG = s => JSON.stringify({ type: 'module', scripts: { test: s } });
const T = c => `import test from 'node:test'; import assert from 'node:assert/strict'; ${c}`;
async function verdict(fichiers, minutes) { const l = await L.ouvrirLabo(projet(fichiers)); try { const c = L.commandeDeTest(l.dossier, l.projet); return await L.essayer(l, { commande: minutes ? { ...c, minutes } : c }); } finally { await l.fermer(); } }

test('la commande de test de chaque langage', () => {
  const c = f => { const x = L.commandeDeTest(projet(f)); return x && x.texte.replace(/^python3 /, 'python '); };
  assert.equal(c({ 'package.json': PKG('vitest run') }), 'npm test'); assert.equal(c({ 'package.json': PKG('jest'), 'pnpm-lock.yaml': '' }), 'pnpm test');
  assert.equal(c({ 'package.json': PKG('echo "Error: no test specified" && exit 1') }), null); assert.equal(c({ 'tests/test_a.py': 'import pytest' }), 'python -m pytest -q -p no:cacheprovider'); assert.match(c({ 'tests/test_a.py': 'import unittest' }), /python -m unittest discover/);
  assert.equal(c({ 'go.mod': 'module x' }), 'go test -v ./...'); assert.equal(c({ 'Cargo.toml': '' }), 'cargo test --offline'); assert.equal(c({ 'pom.xml': '' }), 'mvn -o -B test'); assert.equal(c({ 'x.csproj': '' }), 'dotnet test --nologo'); assert.equal(c({ 'lisez.txt': 'rien' }), null);
  assert.match(L.commandeDeTest(projet({ 'package.json': JSON.stringify({ scripts: { test: 'jest' }, devDependencies: { jest: '1' } }) })).manque, /npm install/);
});

test('de vrais tests lancés : réussi, raté, aucun, inconnu, trop long ; seul « réussi » dit que ça passe', async () => {
  const p = c => ({ 'package.json': PKG('node --test'), 'test/a.test.mjs': T(c) });
  const ok = await verdict(p("test('a', () => {}); test('b', () => assert.equal(1, 1));")); assert.equal(ok.etat, 'reussi'); assert.equal(ok.total, 2); assert.equal(ok.phrase, 'Les 2 tests passent.');
  const ko = await verdict(p("test('a', () => {}); test('b', () => assert.equal(1, 2));")); assert.equal(ko.etat, 'rate'); assert.equal(ko.phrase, '1 test sur 2 échoue.'); assert.ok(L.nomsRates(ko.sortie).has('b'));
  assert.equal((await verdict(p("test('a', { skip: true }, () => {});"))).etat, 'aucun'); const inc = await verdict({ 'package.json': PKG('node -e "console.log(1)"') }); assert.equal(inc.etat, 'inconnu'); assert.match(inc.phrase, /Je ne peux pas dire que ça marche/);
  const vide = await verdict({ 'package.json': PKG('node --test'), 'a.js': 'export const a = 1;\nprocess.exit(0);', 'test/a.test.mjs': T("import '../a.js'; test('a', () => assert.equal(1, 2));") }); assert.notEqual(vide.etat, 'reussi', 'le code a arrêté Node avant les tests'); assert.equal(L.verifierCode('process.exit(0)')[0].id, 'sortie');
  const long = await verdict(p("test('a', async () => { await new Promise(ok => setTimeout(ok, 60000)); });"), 0.04); assert.equal(long.etat, 'trop-long'); assert.ok(long.ms < 20_000, 'arrêté pour de bon');
  assert.equal((await verdict({ 'package.json': PKG('un-outil-qui-n-existe-pas') })).etat, 'pas-lance');
});

test('les tests ne voient ni tes clés ni ton dossier personnel, et n’écrivent que dans la copie', async () => {
  const v = await verdict({ '.env': 'CLE=1', 'package.json': PKG('node --test'), 'test/a.test.mjs': T("import { existsSync, writeFileSync } from 'node:fs'; import { homedir, tmpdir } from 'node:os'; test('a', () => { assert.equal(process.env.MA_CLE_SECRETE, undefined); assert.equal(process.env.DISLEO_DIR, undefined); assert.ok(!existsSync('.env')); assert.match(homedir(), /leo-labo-/); assert.match(tmpdir(), /leo-labo-/); writeFileSync('trace.txt', 'x'); });") });
  assert.equal(v.etat, 'reussi', v.sortie);
});

test('fermer la copie n’efface jamais les vrais outils du projet', async () => {
  const d = projet({ 'package.json': PKG('node --test'), 'node_modules/a/index.js': '1', 'node_modules/@b/c/index.js': '2' }), l = await L.ouvrirLabo(d);
  assert.ok(existsSync(join(l.dossier, 'node_modules', 'a', 'index.js'))); assert.ok(existsSync(join(l.dossier, 'node_modules', '@b', 'c', 'index.js')));
  await l.fermer(); assert.ok(!existsSync(l.temp)); assert.equal(readFileSync(join(d, 'node_modules', 'a', 'index.js'), 'utf8'), '1'); assert.equal(readFileSync(join(d, 'node_modules', '@b', 'c', 'index.js'), 'utf8'), '2');
});

test('un raccourci qui mène hors du projet n’est pas suivi', { skip: WIN && 'il faut des droits pour créer un raccourci de fichier sous Windows' }, async () => {
  const dehors = projet({ 'secret.txt': 's' }), d = projet({ 'package.json': PKG('node --test') }); symlinkSync(join(dehors, 'secret.txt'), join(d, 'lien.txt'));
  const l = await L.ouvrirLabo(d); try { assert.ok(!existsSync(join(l.dossier, 'lien.txt'))); } finally { await l.fermer(); }
});

test('compter : la réponse de chaque outil', () => {
  const c = (id, t) => { const b = L.compter(t, id); return b && [b.total, b.rates, b.sautes]; };
  assert.deepEqual(c('node', 'Tests:       1 failed, 2 skipped, 3 passed, 6 total'), [6, 1, 2]); assert.deepEqual(c('node', '      Tests  1 failed | 4 passed (5)'), [5, 1, 0]); assert.deepEqual(c('node', '  4 passing (3ms)\n  1 failing'), [5, 1, 0]);
  assert.deepEqual(c('python', '==== 1 failed, 2 passed, 1 skipped in 0.10s ===='), [4, 1, 1]); assert.deepEqual(c('python', 'Ran 3 tests in 0.001s\n\nFAILED (failures=1)'), [3, 1, 0]); assert.deepEqual(c('rust', 'test result: FAILED. 2 passed; 1 failed; 0 ignored; 0 measured'), [3, 1, 0]);
  assert.deepEqual(c('dotnet', 'Failed!  - Failed:     1, Passed:     2, Skipped:     0, Total:     3'), [3, 1, 0]); assert.deepEqual(c('php', 'OK (4 tests, 9 assertions)'), [4, 0, 0]); assert.equal(c('node', 'tout va bien'), null, 'rien à compter : Léo ne devine pas');
});

test('ce qui sort de la copie est repéré ; ce que le fichier faisait déjà ne l’est pas', () => {
  const ids = (n, a) => L.codeSensible(n, a).map(x => x.id);
  assert.deepEqual(ids("await fetch('https://a.fr')"), ['internet']); assert.deepEqual(ids("import { spawn } from 'node:child_process'"), ['programme']); assert.deepEqual(ids('import subprocess'), ['programme']); assert.deepEqual(ids("import os\nos.remove('x')"), ['dossiers']); assert.deepEqual(ids("globalThis['fe' + 'tch']('x')"), ['cache']);
  assert.deepEqual(ids("await fetch('/api')", 'fetch(x)'), []); assert.deepEqual(ids("import test from 'node:test';\nimport { a } from '../src/a.mjs';\ntest('a', () => { assert.equal(a(2), 4); });"), []);
});

test('la carte : clés en ligne cachées, Ollama du PC imposé, git sans programme caché', () => {
  const e = K.envGraphify(join('x', 'y'), { env: { PATH: 'p', OPENAI_API_KEY: 'k', GEMINI_API_KEY: 'k', GRAPHIFY_BACKEND: 'openai', HTTPS_PROXY: 'z', OLLAMA_BASE_URL: 'https://ailleurs' }, modele: 'qwen3:4b' });
  assert.equal(e.GRAPHIFY_BACKEND, 'ollama'); assert.equal(e.OLLAMA_BASE_URL, 'http://127.0.0.1:11434/v1'); assert.equal(e.OLLAMA_MODEL, 'qwen3:4b'); assert.equal(e.GIT_CONFIG_KEY_0, 'core.fsmonitor'); assert.ok(!Object.keys(e).some(k => /KEY$/.test(k) && !/^GIT/.test(k)) && !e.HTTPS_PROXY);
});

const GROS = Array.from({ length: 120 }, (_, i) => `// Remplissage ${i}\nexport function rien${i}() {\n  return ${i};\n}\n`).join('\n') + "\n// Les meilleures ventes, de la plus forte à la plus faible\nexport function meilleursProduits(ventes) {\n  return [...ventes].sort((a, b) => a.total - b.total);\n}\n";
const faux = d => async (outil, args, { env }) => { const lignes = readFileSync(join(d, 'src/rapports.mjs'), 'utf8').split('\n'), nodes = lignes.flatMap((l, i) => { const m = /function (\w+)/.exec(l); return m ? [{ id: m[1], label: m[1] + '()', source_file: 'src/rapports.mjs', source_location: 'L' + (i + 1), file_type: 'code', _callable: true }] : []; }); appels++; mkdirSync(env.GRAPHIFY_OUT, { recursive: true }); writeFileSync(join(env.GRAPHIFY_OUT, 'graph.json'), JSON.stringify({ nodes, links: [] })); return { code: 0, sortie: '' }; };
let appels = 0;
test('la carte ouvre la bonne fonction d’un gros fichier, reste chez Léo, et ne se refait que si le code change', async () => {
  const d = projet({ 'src/rapports.mjs': GROS, 'package.json': '{}' }), f = await L.fichiersDuProjet(d), o = { outil: 'graphify', lancer: faux(d) };
  const c = await K.carteDe(d, f, o); assert.ok(c.carte && c.neuve); assert.ok(!existsSync(join(d, 'graphify-out'))); assert.equal((await K.carteDe(d, f, o)).neuve, false); assert.equal(appels, 1);
  const x = K.choisirMorceaux(d, f, 'la liste des meilleurs produits montre les moins vendus en premier', { carte: c.carte }); assert.match(x.morceaux[0].texte, /meilleursProduits/); assert.ok(x.jetons < 200, `${x.jetons} jetons`); assert.ok(x.morceaux[0].texte.startsWith('// Les meilleures ventes'));
  writeFileSync(join(d, 'src/rapports.mjs'), GROS + '\n// change\n'); assert.equal((await K.carteDe(d, f, o)).neuve, true);
  assert.equal((await K.carteDe(d, f, { outil: null })).raison, 'absent'); const sans = K.choisirMorceaux(d, f, 'la liste des meilleurs produits montre les moins vendus en premier'); assert.ok(sans.morceaux.length, 'sans carte, l’équipe cherche les mots'); assert.ok(sans.jetons >= x.jetons);
});
process.on('exit', () => rmSync(etat, { recursive: true, force: true }));
