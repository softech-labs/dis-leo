// Une seule version pour tout Dis Léo, et la commande « leo » (l'ancienne « mandat » reste un simple renvoi).
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { mkdtempSync, readFileSync, writeFileSync, mkdirSync, existsSync } from 'node:fs';
import { join } from 'node:path';
import { tmpdir } from 'node:os';
import { spawn } from 'node:child_process';
import { fileURLToPath } from 'node:url';

const TMP = mkdtempSync(join(tmpdir(), 'leo-version-'));
process.env.MANDAT_DIR = join(TMP, 'etat');
process.env.MANDAT_RESEAU = 'hors-ligne';

const lire = chemin => JSON.parse(readFileSync(new URL(chemin, import.meta.url), 'utf8'));
const PAQUET = lire('../package.json');
const { VERSION } = await import('../src/version.mjs');
const LEO = fileURLToPath(new URL('../bin/leo.mjs', import.meta.url));
const MANDAT = fileURLToPath(new URL('../bin/mandat.mjs', import.meta.url));

// Lance la commande sans shell, avec le Node qui fait tourner les tests.
function lancer(bin, args, entree) {
  return new Promise((ok, ko) => {
    const p = spawn(process.execPath, [bin, ...args], { env: process.env, windowsHide: true });
    let out = '', err = '';
    p.stdout.on('data', d => { out += d; if (entree && out.includes('\n')) p.kill(); });
    p.stderr.on('data', d => { err += d; });
    const t = setTimeout(() => { p.kill(); ko(new Error('pas de réponse : ' + err)); }, 15000);
    p.on('close', code => { clearTimeout(t); ok({ code, out, err }); });
    if (entree) p.stdin.write(entree + '\n');
  });
}

async function initialiser(bin) {
  const msg = JSON.stringify({ jsonrpc: '2.0', id: 1, method: 'initialize', params: { protocolVersion: '2025-06-18', clientInfo: { name: 'test' } } });
  const { out } = await lancer(bin, ['mcp'], msg);
  return JSON.parse(out.split('\n')[0]);
}

test('Version : une seule source (package.json = VERSION = MCP = extension)', async () => {
  assert.match(PAQUET.version, /^\d+\.\d+\.\d+$/);
  assert.equal(VERSION, PAQUET.version);
  assert.equal(lire('../extension/manifest.json').version, PAQUET.version);
  const rep = await initialiser(LEO);
  assert.equal(rep.result.serverInfo.version, VERSION);
  assert.doesNotMatch(readFileSync(new URL('../src/mcp.mjs', import.meta.url), 'utf8'), /version: '\d/);
});

test('Version : Léo se présente avec la même version quand il appelle un outil MCP', async () => {
  // Un faux serveur MCP qui renvoie, comme nom d'outil, la version annoncée par Léo.
  const faux = join(TMP, 'faux-serveur.mjs');
  writeFileSync(faux, `let v = '?', t = '';
process.stdin.on('data', d => { t += d; let i; while ((i = t.indexOf('\\n')) >= 0) { const m = JSON.parse(t.slice(0, i)); t = t.slice(i + 1);
  if (m.method === 'initialize') { v = m.params.clientInfo.version; process.stdout.write(JSON.stringify({ jsonrpc: '2.0', id: m.id, result: {} }) + '\\n'); }
  else if (m.id !== undefined) process.stdout.write(JSON.stringify({ jsonrpc: '2.0', id: m.id, result: { tools: [{ name: 'version ' + v }] } }) + '\\n'); } });`);
  const client = await import('../src/client-mcp.mjs');
  const outils = await client.decouvrir('test-version', { command: process.execPath, args: [faux] });
  assert.deepEqual(outils.map(o => o.nom), ['version ' + VERSION]);
});

test('leo --version, -v, version : « Dis Léo x.y.z »', async () => {
  for (const arg of ['--version', '-v', 'version']) {
    const r = await lancer(LEO, [arg]);
    assert.equal(r.code, 0, r.err);
    assert.equal(r.out.trim(), `Dis Léo ${VERSION}`, 'la sortie normale reste une seule ligne (scripts, CI)');
    assert.match(r.err, /Code du \d{1,2} \p{L}+ \d{4} à \d{1,2} h \d{2}/u, 'la date du code installé, dans la fenêtre');
  }
});

test('Ancienne commande : bin/mandat.mjs donne la même chose que bin/leo.mjs', async () => {
  const r = await lancer(MANDAT, ['--version']);
  assert.equal(r.code, 0, r.err);
  assert.equal(r.out.trim(), `Dis Léo ${VERSION}`);
  // Les connecteurs MCP déjà inscrits avec « …\bin\mandat.mjs mcp » marchent encore.
  const rep = await initialiser(MANDAT);
  assert.equal(rep.result.serverInfo.name, 'dis-leo');
});

test('Aide : parle de « leo », plus de « mandat », et montre la version', async () => {
  const r = await lancer(LEO, ['aide']);
  assert.equal(r.code, 0, r.err);
  assert.match(r.out, /^\s+leo tableau/m);
  assert.match(r.out, /leo --version|leo version/);
  assert.ok(r.out.includes(VERSION));
  const sansReglages = r.out.split('\n').filter(l => !l.startsWith('Réglages'));
  assert.doesNotMatch(sansReglages.join('\n'), /mandat/i);
});

test('package.json : la commande leo pointe vers bin/leo.mjs, mandat reste un renvoi', () => {
  assert.equal(PAQUET.bin.leo, 'bin/leo.mjs');
  assert.equal(PAQUET.bin.mandat, 'bin/mandat.mjs');
  assert.match(PAQUET.scripts.tableau, /bin\/leo\.mjs/);
  assert.match(readFileSync(MANDAT, 'utf8'), /import '\.\/leo\.mjs';/);
});

test('Corbeille : les nouveaux éléments vont dans _corbeille_leo, l’ancienne _corbeille_mandat reste reconnue', async () => {
  const { CORBEILLE, CORBEILLES } = await import('../src/corbeille.mjs');
  assert.equal(CORBEILLE, '_corbeille_leo');
  assert.deepEqual(CORBEILLES, ['_corbeille_leo', '_corbeille_mandat']);
  // Une action faite du temps de « Mandat » s'annule encore.
  const dos = join(TMP, 'ancien');
  mkdirSync(join(dos, '_corbeille_mandat'), { recursive: true });
  writeFileSync(join(dos, '_corbeille_mandat', 'photo.jpg'), 'x');
  const A = await import('../src/annuler.mjs');
  A.noter('Ancienne mise à la corbeille', [{ de: join(dos, 'photo.jpg'), vers: join(dos, '_corbeille_mandat', 'photo.jpg') }]);
  const r = await A.annulerDernier();
  assert.equal(r.ok, 1);
  assert.ok(existsSync(join(dos, 'photo.jpg')));
});
