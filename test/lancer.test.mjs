import { test } from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { join, dirname } from 'node:path';
import { fileURLToPath } from 'node:url';
import { trouver, preparer } from '../src/lancer.mjs';

const RACINE = dirname(dirname(fileURLToPath(import.meta.url)));
const ENV = { Path: 'C:\\Windows\\System32;"C:\\nodejs"', PATHEXT: '.COM;.EXE;.BAT;.CMD', ComSpec: 'C:\\Windows\\System32\\cmd.exe' };
const FICHIERS = new Set(['C:\\nodejs\\npx.cmd', 'C:\\nodejs\\node.EXE', 'C:\\Windows\\System32\\where.EXE', 'C:\\projet\\node_modules\\.bin\\outil.cmd']);
// Comme sous Windows : les majuscules ne comptent pas dans les noms de fichiers.
const existe = f => [...FICHIERS].some(x => x.toLowerCase() === f.toLowerCase());
const win = (cmd, args, options = {}) => preparer(cmd, args, options, { plateforme: 'win32', env: ENV, existe });

// Hors des ^x échappés, il ne doit rester aucun caractère que cmd.exe interprète.
const nu = (ligne, c) => ligne.replace(/\^./g, '').includes(c);

test('hors Windows : rien ne change et le shell est coupé', () => {
  const r = preparer('npx', ['-y', 'a&b'], { cwd: '/tmp', shell: true }, { plateforme: 'linux' });
  assert.equal(r.cmd, 'npx');
  assert.deepEqual(r.args, ['-y', 'a&b']);
  assert.equal(r.options.shell, false);
  assert.equal(r.options.cwd, '/tmp');
  assert.equal(trouver('npx', { plateforme: 'linux', env: ENV, existe }), 'npx');
});

test('Windows : npx est trouvé dans le PATH et lancé par cmd.exe sans shell', () => {
  assert.equal(trouver('npx', { plateforme: 'win32', env: ENV, existe }).toLowerCase(), 'c:\\nodejs\\npx.cmd');
  const r = win('npx', ['-y', 'mcp-remote'], { shell: true, windowsHide: true });
  // Sur un vrai Windows, cmd.exe vient du ComSpec du PC (ex. « system32 » en minuscules).
  const comspec = Object.entries(process.env).find(([k]) => k.toUpperCase() === 'COMSPEC')?.[1];
  assert.equal(r.cmd, comspec || 'C:\\Windows\\System32\\cmd.exe');
  assert.deepEqual(r.args.slice(0, 3), ['/d', '/s', '/c']);
  assert.equal(r.options.windowsVerbatimArguments, true);
  assert.equal(r.options.shell, false);
  assert.equal(r.options.windowsHide, true);
  assert.equal(r.args[3].toLowerCase(), '"c:\\nodejs\\npx.cmd ^^^"-y^^^" ^^^"mcp-remote^^^""');
});

test('Windows : une adresse avec & ne peut pas lancer une autre commande', () => {
  const ligne = win('npx', ['-y', 'mcp-remote', 'https://x.com/a&calc']).args[3];
  assert.ok(ligne.includes('^^^"https://x.com/a^^^&calc^^^"'));
  assert.equal(nu(ligne.slice(1, -1), '&'), false);
});

test('Windows : | > < % et " sont échappés', () => {
  const ligne = win('npx', ['a|b', 'c>d', 'e<f', '%PATH%', 'dit "oui"']).args[3].slice(1, -1);
  for (const c of ['|', '>', '<', '%', '"']) assert.equal(nu(ligne, c), false, c);
  assert.ok(ligne.includes('^^^%PATH^^^%'));
  assert.ok(ligne.includes('^^^"dit^^^ \\^^^"oui\\^^^"^^^"'));
});

test('Windows : tout .cmd est échappé deux fois (il relit ses arguments avec %*)', () => {
  // Faille dite « BatBadBut » : sans double échappement, a"&calc&" lance calc dans npx.cmd.
  const ligne = win('npx', ['a"&calc&"']).args[3];
  assert.ok(ligne.includes('^^^"a\\^^^"^^^&calc^^^&\\^^^"^^^"'));
});

test('Windows : antislashs avant un guillemet ou en fin d\'argument doublés (cross-spawn 7.0.5+)', () => {
  assert.ok(win('npx', ['x\\\\']).args[3].includes('^^^"x\\\\\\\\^^^"'));
  assert.ok(win('npx', ['a\\\\"b']).args[3].includes('^^^"a\\\\\\\\\\^^^"b^^^"'));
  assert.ok(win('npx', ['']).args[3].endsWith(' ^^^"^^^""'));
});

test('Windows : un retour à la ligne ne coupe pas la commande', () => {
  const ligne = win('npx', ['l1\nl2\r\nl3']).args[3];
  assert.equal(/[\r\n]/.test(ligne), false);
});

test('Windows : chemin relatif lu depuis le dossier de travail, cmd.exe jamais pris dans options.env', () => {
  FICHIERS.add('C:\\projet\\outils\\x.cmd');
  assert.ok(win('.\\outils\\x', ['a'], { cwd: 'C:\\projet' }).args[3].toLowerCase().startsWith('"c:\\projet\\outils\\x.cmd '));
  const r = preparer('npx', ['a'], { env: { ComSpec: 'C:\\piege\\cmd.exe', ...ENV } }, { plateforme: 'win32', existe });
  assert.notEqual(r.cmd, 'C:\\piege\\cmd.exe');
});

test('Windows : un .cmd de node_modules/.bin est échappé deux fois', () => {
  const ligne = win('C:\\projet\\node_modules\\.bin\\outil', ['a&b']).args[3];
  assert.ok(ligne.includes('^^^&'));
});

test('Windows : un .exe est lancé directement, arguments intacts', () => {
  const r = win('node', ['-e', 'a&b'], { shell: true });
  assert.equal(r.cmd.toLowerCase(), 'c:\\nodejs\\node.exe');
  assert.deepEqual(r.args, ['-e', 'a&b']);
  assert.equal(r.options.shell, false);
  assert.equal(r.options.windowsVerbatimArguments, undefined);
  assert.equal(win('where', ['claude']).cmd.toLowerCase(), 'c:\\windows\\system32\\where.exe');
});

test('Windows : commande inconnue rendue telle quelle, sans shell', () => {
  const r = win('inconnu', ['x&y'], { shell: true });
  assert.equal(r.cmd, 'inconnu');
  assert.deepEqual(r.args, ['x&y']);
  assert.equal(r.options.shell, false);
});

test('plus aucun lancement avec shell: process.platform', () => {
  for (const f of ['src/claude-equipe.mjs', 'src/client-mcp.mjs', 'src/travaux.mjs', 'src/verif.mjs', 'src/agents.mjs', 'src/modules/atelier.mjs']) {
    assert.equal(/shell:\s*process\.platform/.test(readFileSync(join(RACINE, f), 'utf8')), false, f);
  }
});
