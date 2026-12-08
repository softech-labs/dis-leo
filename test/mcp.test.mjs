import { test } from 'node:test';
import assert from 'node:assert/strict';
import { mkdtempSync, writeFileSync, mkdirSync, existsSync, readFileSync } from 'node:fs';
import { join } from 'node:path';
import { tmpdir } from 'node:os';
import { spawn } from 'node:child_process';
import { fileURLToPath } from 'node:url';

const TMP = mkdtempSync(join(tmpdir(), 'mandat-mcp-'));
const ESPACE = join(TMP, 'Projets');
mkdirSync(join(ESPACE, 'demo', 'src'), { recursive: true });
writeFileSync(join(ESPACE, 'demo', 'package.json'), JSON.stringify({ name: 'demo', version: '1.0.0', scripts: { dev: 'vite' }, dependencies: { react: '19' } }));
writeFileSync(join(ESPACE, 'demo', 'README.md'), '# Demo\nUne appli de test.');
writeFileSync(join(ESPACE, 'demo', 'src', 'app.js'), 'export const salut = () => "bonjour";\n'.repeat(400));
writeFileSync(join(TMP, 'secret.txt'), 'ne pas lire');
process.env.MANDAT_DIR = join(TMP, 'etat');
process.env.MANDAT_RESEAU = 'hors-ligne'; // tout doit marcher sans connexion
mkdirSync(process.env.MANDAT_DIR, { recursive: true });
writeFileSync(join(process.env.MANDAT_DIR, 'config.json'), JSON.stringify({ espaces: [ESPACE] }));

const { creerSession } = await import('../src/mcp.mjs');
const moteur = await import('../src/moteur.mjs');
const store = await import('../src/store.mjs');
const { demarrer, cleMcp } = await import('../src/serveur.mjs');
const { economies } = await import('../src/outils.mjs');

const session = creerSession({ attente: 5 });
let n = 0;
const appel = (method, params) => session({ jsonrpc: '2.0', id: ++n, method, params });
const outil = async (name, args) => (await appel('tools/call', { name, arguments: args })).result;

test('MCP : présentation et liste des outils', async () => {
  const init = await appel('initialize', { protocolVersion: '2025-06-18', clientInfo: { name: 'ChatGPT' }, capabilities: {} });
  assert.equal(init.result.serverInfo.name, 'dis-leo');
  const { tools } = (await appel('tools/list', {})).result;
  assert.ok(tools.some(t => t.name === 'leo_creer_projet' && t.annotations.readOnlyHint === false));
  assert.ok(tools.some(t => t.name === 'leo_carte_projet' && t.annotations.readOnlyHint === true));
});

test('Carte projet : résumé compact, puis cache', async () => {
  const r1 = await outil('leo_carte_projet', { chemin: 'demo' });
  assert.match(r1.content[0].text, /scripts : dev/);
  assert.match(r1.content[0].text, /react/);
  const r2 = await outil('leo_carte_projet', { chemin: 'demo' });
  assert.match(r2.content[0].text, /en cache/);
  assert.ok(economies().jetonsEvites > 1000, JSON.stringify(economies()));
});

test('Lecture par tranche et recherche', async () => {
  const r = await outil('leo_lire', { chemin: 'demo/src/app.js', debut: 1, fin: 2 });
  assert.match(r.content[0].text, /^1: export const salut/);
  assert.match(r.content[0].text, /lignes de plus/);
  const c = await outil('leo_chercher', { motif: 'Une appli', chemin: 'demo' });
  assert.match(c.content[0].text, /README\.md:2/);
});

test('Sécurité : rien hors des espaces autorisés', async () => {
  const r = await outil('leo_lire', { chemin: join(TMP, 'secret.txt') });
  assert.equal(r.isError, true);
  assert.match(r.content[0].text, /hors de tes espaces/);
  const r2 = await outil('leo_lire', { chemin: '../secret.txt' });
  assert.equal(r2.isError, true);
});

test('Action : l’IA attend le oui, puis le projet est créé (hors ligne)', async () => {
  const promesse = outil('leo_creer_projet', { nom: 'boutique', description: 'Site de vente', fichiers: { 'src/index.js': 'console.log(1)' } });
  await new Promise(r => setTimeout(r, 300));
  const carte = store.cartes().find(c => c.module === 'ia' && c.statut === 'attente');
  assert.match(carte.titre, /ChatGPT veut créer le projet « boutique »/);
  assert.ok(!existsSync(join(ESPACE, 'boutique')), 'rien ne doit exister avant le oui');
  await moteur.decider(carte.id, 'oui');
  const r = await promesse;
  assert.match(r.content[0].text, /^Fait\. Projet créé/);
  assert.equal(readFileSync(join(ESPACE, 'boutique', 'src', 'index.js'), 'utf8'), 'console.log(1)');
  assert.ok(existsSync(join(ESPACE, 'boutique', 'README.md')));
});

test('Action refusée : l’IA est prévenue, rien n’est écrit', async () => {
  const promesse = outil('leo_ecrire_fichier', { chemin: 'demo/note.txt', contenu: 'x' });
  await new Promise(r => setTimeout(r, 300));
  const carte = store.cartes().find(c => c.module === 'ia' && c.statut === 'attente');
  await moteur.decider(carte.id, 'non');
  assert.match((await promesse).content[0].text, /Refusé/);
  assert.ok(!existsSync(join(ESPACE, 'demo', 'note.txt')));
});

test('Porte HTTP : clé obligatoire', async () => {
  const { srv, url } = await demarrer({ port: 0 });
  try {
    const msg = { jsonrpc: '2.0', id: 1, method: 'tools/list' };
    assert.equal((await fetch(url + '/mcp/mauvaise', { method: 'POST', body: JSON.stringify(msg) })).status, 401);
    const r = await fetch(url + '/mcp/' + cleMcp(), { method: 'POST', body: JSON.stringify(msg) });
    assert.equal(r.status, 200);
    assert.ok((await r.json()).result.tools.length >= 7);
    const h = await fetch(url + '/mcp', { method: 'POST', headers: { Authorization: 'Bearer ' + cleMcp() }, body: JSON.stringify(msg) });
    assert.equal(h.status, 200);
  } finally { srv.close(); }
});

test('Porte stdio : une IA locale peut parler à Mandat', async () => {
  const bin = fileURLToPath(new URL('../bin/mandat.mjs', import.meta.url));
  const p = spawn(process.execPath, [bin, 'mcp'], { env: process.env });
  const rep = await new Promise((ok, ko) => {
    let out = '';
    p.stdout.on('data', d => { out += d; if (out.includes('\n')) ok(JSON.parse(out.split('\n')[0])); });
    setTimeout(() => ko(new Error('pas de réponse')), 5000);
    p.stdin.write(JSON.stringify({ jsonrpc: '2.0', id: 7, method: 'initialize', params: { protocolVersion: '2025-06-18', clientInfo: { name: 'Claude Desktop' } } }) + '\n');
  });
  p.kill();
  assert.equal(rep.id, 7);
  assert.equal(rep.result.serverInfo.name, 'dis-leo');
});
