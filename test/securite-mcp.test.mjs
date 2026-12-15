// Séance 2 : la clé MCP est comparée de façon sûre et lue d'abord dans l'en-tête Authorization.
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { mkdtempSync, writeFileSync, readFileSync } from 'node:fs';
import { join } from 'node:path';
import { tmpdir } from 'node:os';

process.env.MANDAT_DIR = mkdtempSync(join(tmpdir(), 'mandat-mcp-'));
process.env.MANDAT_RESEAU = 'bonne';
const CONFIG = join(process.env.MANDAT_DIR, 'config.json');
writeFileSync(CONFIG, JSON.stringify({}));
const { demarrer, cleMcp, memeCle, cleFournie, cleDansAdresseAutorisee } = await import('../src/serveur.mjs');

const MSG = JSON.stringify({ jsonrpc: '2.0', id: 1, method: 'tools/list' });
const poster = (url, chemin, headers = {}) => fetch(url + chemin, { method: 'POST', headers: { 'content-type': 'application/json', ...headers }, body: MSG });

test('Clé MCP : comparaison sûre, même pour une clé vide ou de mauvaise longueur', () => {
  const cle = 'a'.repeat(48);
  assert.equal(memeCle(cle, cle), true);
  assert.equal(memeCle('a'.repeat(47) + 'b', cle), false);
  assert.equal(memeCle('a', cle), false);
  assert.equal(memeCle('', cle), false);
  assert.equal(memeCle(undefined, cle), false);
});

test('Clé MCP : l’en-tête passe avant l’adresse, et l’adresse peut être refusée', () => {
  const req = headers => ({ headers });
  assert.equal(cleFournie(req({ authorization: 'Bearer abc' }), '/mcp/xyz'), 'abc');
  assert.equal(cleFournie(req({ authorization: 'bearer   abc ' }), '/mcp'), 'abc');
  assert.equal(cleFournie(req({}), '/mcp/xyz'), 'xyz');
  assert.equal(cleFournie(req({}), '/mcp/xyz', { adresseAutorisee: () => false }), '');
  assert.equal(cleFournie(req({}), '/mcp/%E0%A4%A'), '');
  assert.equal(cleFournie(req({}), '/mcp'), '');
});

test('Porte MCP : en-tête accepté, adresse acceptée pendant la transition puis refusable', async () => {
  const { srv, url } = await demarrer({ port: 0, routines: false });
  const cle = cleMcp();
  try {
    assert.equal((await poster(url, '/mcp', { authorization: 'Bearer ' + cle })).status, 200);
    assert.equal((await poster(url, '/mcp', { authorization: 'Bearer ' + cle.slice(0, -1) + 'x' })).status, 401);
    assert.equal((await poster(url, '/mcp')).status, 401);
    // Transition : l'adresse /mcp/<clé> marche encore par défaut (ChatGPT).
    assert.equal((await poster(url, '/mcp/' + cle)).status, 200);
    // Une fois refusée dans config.json, seule l'en-tête ouvre la porte.
    writeFileSync(CONFIG, JSON.stringify({ mcp: { cleDansAdresse: false } }));
    assert.equal((await poster(url, '/mcp/' + cle)).status, 401);
    assert.equal((await poster(url, '/mcp', { authorization: 'Bearer ' + cle })).status, 200);
  } finally { srv.close(); writeFileSync(CONFIG, JSON.stringify({})); }
});

test('Porte MCP : un config.json cassé ou un réglage douteux ferme l’adresse, sans toucher au fichier', async () => {
  const { srv, url } = await demarrer({ port: 0, routines: false });
  const cle = cleMcp();
  try {
    const casse = '{ "mcp": { "cleDansAdresse": false }, }';
    writeFileSync(CONFIG, casse);
    assert.equal(cleDansAdresseAutorisee(), false);
    assert.equal((await poster(url, '/mcp/' + cle)).status, 401);
    assert.equal(readFileSync(CONFIG, 'utf8'), casse); // la porte MCP n'a rien réécrit
    for (const v of ['false', 0, 'non']) {
      writeFileSync(CONFIG, JSON.stringify({ mcp: { cleDansAdresse: v } }));
      assert.equal(cleDansAdresseAutorisee(), false, `cleDansAdresse = ${JSON.stringify(v)}`);
    }
    writeFileSync(CONFIG, JSON.stringify({ mcp: { cleDansAdresse: true } }));
    assert.equal(cleDansAdresseAutorisee(), true);
    assert.equal((await poster(url, '/mcp', { authorization: 'Bearer ' + cle })).status, 200);
  } finally { srv.close(); writeFileSync(CONFIG, JSON.stringify({})); }
});
