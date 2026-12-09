import { test } from 'node:test';
import assert from 'node:assert/strict';
import { mkdtempSync, mkdirSync, writeFileSync } from 'node:fs';
import { join } from 'node:path';
import { tmpdir } from 'node:os';

const TMP = mkdtempSync(join(tmpdir(), 'leo-memoire-'));
process.env.MANDAT_DIR = TMP; process.env.MANDAT_RESEAU = 'hors-ligne';
mkdirSync(TMP, { recursive: true });
writeFileSync(join(TMP, 'config.json'), JSON.stringify({ ia: { fournisseur: 'aucune' } }));
const M = await import('../src/memoire.mjs');

test('« Retiens que… » devient une leçon ; une correction aussi ; un simple « non merci » non', () => {
  assert.deepEqual(M.detecterLecon('Retiens que je ne relance jamais un contact qui n’a pas répondu'), { texte: 'Je ne relance jamais un contact qui n’a pas répondu', source: 'toi' });
  assert.equal(M.detecterLecon('je t’ai déjà dit de ne pas utiliser de jaune')?.source, 'correction');
  assert.equal(M.detecterLecon('Non merci'), null);
  assert.equal(M.detecterLecon('non, je ne veux pas'), null);
  assert.equal(M.detecterLecon('Bonjour Léo, ça va ?'), null);
});

test('Le carnet ne double pas une même leçon, il la renforce ; on peut l’oublier', () => {
  const a = M.ajouterLecon('Ne jamais relancer un contact LinkedIn qui n’a jamais répondu');
  const b = M.ajouterLecon('ne jamais relancer un contact LinkedIn qui n a jamais répondu');
  assert.equal(a.id, b.id); assert.equal(b.fois, 2);
  M.ajouterLecon('Toujours écrire les CV sur une seule page');
  assert.equal(M.lecons().length, 2);
  assert.match(M.texteLecons(), /1\. Toujours écrire les CV/);
  assert.equal(M.oublierLecon(1).texte, 'Toujours écrire les CV sur une seule page');
  assert.equal(M.lecons().length, 1);
});

test('Les clés et mots de passe ne sont jamais gardés', () => {
  M.noter('voici ma clé sk-or-v1-abcdef0123456789abcdef et mon mot de passe: Secret123', 'ok');
  const dernier = M.conversations().at(-1);
  assert.doesNotMatch(dernier.moi, /abcdef0123456789|Secret123/);
});

test('Avant une tâche, Léo relit les leçons utiles et les échanges liés (court)', () => {
  M.noter('prépare une relance pour Quentaro', 'Brouillon prêt pour Quentaro.');
  const c = M.contexte('relancer un contact LinkedIn');
  assert.match(c, /Leçons à respecter/);
  assert.match(c, /LinkedIn/);
  assert.ok(c.length <= 1200);
  assert.ok(M.lecons()[0].relue >= 1, 'la leçon est marquée comme relue');
});

test('Discussion : « retiens que », « montre tes leçons », « de quoi on a parlé »', async () => {
  const { repondre } = await import('../src/discussion.mjs');
  const r = await repondre('Retiens que je préfère le vert et pas le jaune');
  assert.match(r.texte, /carnet de leçons/);
  assert.match((await repondre('montre tes leçons')).texte, /préfère le vert/);
  const p = await repondre('de quoi on a parlé à propos de Quentaro ?');
  assert.match(p.texte, /Quentaro/);
});

test('MCP : les autres IA lisent et complètent le carnet', async () => {
  const { creerSession } = await import('../src/mcp.mjs');
  const s = creerSession({ attente: 2 });
  await s({ jsonrpc: '2.0', id: 1, method: 'initialize', params: { clientInfo: { name: 'ChatGPT' } } });
  const a = await s({ jsonrpc: '2.0', id: 2, method: 'tools/call', params: { name: 'leo_retenir', arguments: { lecon: 'Répondre en français simple, sans jargon' } } });
  assert.match(a.result.content[0].text, /Leçon gardée/);
  const b = await s({ jsonrpc: '2.0', id: 3, method: 'tools/call', params: { name: 'leo_lecons', arguments: {} } });
  assert.match(b.result.content[0].text, /français simple/);
  assert.equal(M.lecons()[0].source, 'ia:ChatGPT');
});
