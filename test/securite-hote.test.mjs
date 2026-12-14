// Séance 1 : le tableau ne s'ouvre que pour le PC lui-même (pas de DNS rebinding, pas de tunnel).
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { request } from 'node:http';
import { mkdtempSync } from 'node:fs';
import { join } from 'node:path';
import { tmpdir } from 'node:os';

process.env.MANDAT_DIR = mkdtempSync(join(tmpdir(), 'mandat-hote-'));
process.env.MANDAT_RESEAU = 'bonne';
const { demarrer, cleMcp, demandeLocale } = await import('../src/serveur.mjs');

// fetch ne laisse pas choisir l'en-tête Host : on passe par node:http.
function appel(url, chemin, { method = 'GET', headers = {}, body } = {}) {
  const { port } = new URL(url);
  return new Promise((ok, ko) => {
    const r = request({ host: '127.0.0.1', port, path: chemin, method, headers }, rep => {
      let d = ''; rep.on('data', c => { d += c; }); rep.on('end', () => ok({ status: rep.statusCode, texte: d }));
    });
    r.on('error', ko);
    if (body) r.write(body);
    r.end();
  });
}

test('Hôte : seuls 127.0.0.1, localhost et [::1] comptent comme le PC', () => {
  const h = headers => ({ headers });
  assert.equal(demandeLocale(h({ host: '127.0.0.1:4747' })), true);
  assert.equal(demandeLocale(h({ host: 'localhost:4747' })), true);
  assert.equal(demandeLocale(h({ host: 'LOCALHOST' })), true);
  assert.equal(demandeLocale(h({ host: '[::1]:4747' })), true);
  assert.equal(demandeLocale(h({ host: 'evil.com' })), false);
  assert.equal(demandeLocale(h({ host: '127.0.0.1.evil.com' })), false);
  assert.equal(demandeLocale(h({ host: 'localhost.evil.com:4747' })), false);
  assert.equal(demandeLocale(h({ host: '[::1]' })), true);
  assert.equal(demandeLocale(h({ host: '[::1]evil.com' })), false);
  assert.equal(demandeLocale(h({})), false);
  assert.equal(demandeLocale({ url: 'http://evil.com/', headers: { host: '127.0.0.1' } }), false);
  assert.equal(demandeLocale({ url: '/', headers: { host: '127.0.0.1' }, rawHeaders: ['Host', '127.0.0.1', 'Host', 'evil.com'] }), false);
  assert.equal(demandeLocale(h({ host: '127.0.0.1:4747', 'x-forwarded-for': '1.2.3.4' })), false);
  assert.equal(demandeLocale(h({ host: '127.0.0.1:4747', 'cf-connecting-ip': '1.2.3.4' })), false);
});

test('Hôte : une page piégée (DNS rebinding) ne récupère ni la page ni le jeton', async () => {
  const { srv, jeton, url } = await demarrer({ port: 0, routines: false });
  try {
    const page = await appel(url, '/', { headers: { host: 'evil.com:4747' } });
    assert.equal(page.status, 403);
    assert.doesNotMatch(page.texte, new RegExp(jeton));
    const api = await appel(url, '/api/etat', { headers: { host: 'evil.com', 'x-mandat': jeton } });
    assert.equal(api.status, 403);
    const fichier = await appel(url, `/api/fichier?j=${jeton}&c=/etc/hosts`, { headers: { host: 'evil.com' } });
    assert.equal(fichier.status, 403);
    const ext = await appel(url, '/api/ext/etat', { headers: { host: 'evil.com' } });
    assert.equal(ext.status, 403);
    // Le PC lui-même, lui, ouvre toujours la page.
    const local = await appel(url, '/', { headers: { host: '127.0.0.1' } });
    assert.equal(local.status, 200);
  } finally { srv.close(); }
});

test('Hôte : derrière un tunnel, seule la porte /mcp (avec sa clé) répond', async () => {
  const { srv, url } = await demarrer({ port: 0, routines: false });
  const tunnel = { host: 'abc.trycloudflare.com', 'x-forwarded-for': '203.0.113.7', 'cf-connecting-ip': '203.0.113.7' };
  try {
    assert.equal((await appel(url, '/', { headers: tunnel })).status, 403);
    // Même si le tunnel réécrit l'hôte en 127.0.0.1, ses en-têtes de relais le trahissent.
    assert.equal((await appel(url, '/', { headers: { ...tunnel, host: '127.0.0.1:4747' } })).status, 403);
    const msg = JSON.stringify({ jsonrpc: '2.0', id: 1, method: 'tools/list' });
    assert.equal((await appel(url, '/mcp/mauvaise', { method: 'POST', headers: tunnel, body: msg })).status, 401);
    const mcp = await appel(url, '/mcp/' + cleMcp(), { method: 'POST', headers: { ...tunnel, 'content-type': 'application/json' }, body: msg });
    assert.equal(mcp.status, 200);
  } finally { srv.close(); }
});
