// « leo nettoyer-secrets » : cache les anciens secrets gardés en clair, sans rien supprimer.
// Faux secrets uniquement : aucun n'est réel.
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { mkdtempSync, mkdirSync, writeFileSync, readFileSync, readdirSync, existsSync, statSync } from 'node:fs';
import { join } from 'node:path';
import { tmpdir } from 'node:os';

const TMP = mkdtempSync(join(tmpdir(), 'leo-nettoyage-'));
Object.assign(process.env, { MANDAT_DIR: TMP, DISLEO_DIR: TMP, MANDAT_RESEAU: 'hors-ligne' });
const { nettoyerSecrets } = await import('../src/nettoyage.mjs');

const MAINTENANT = new Date(2026, 11, 15, 9, 5);
const SAUVEGARDE = join(TMP, 'sauvegarde-avant-nettoyage-2026-12-15-0905');
const AIDE = "mon mot de passe est perdu, aide-moi";
const conversations = [
  { moi: 'mdp: azerty123', leo: "D'accord." },
  { moi: 'ma carte 4970 1012 3456 7893', leo: 'Noté.' },
  { moi: AIDE, leo: 'Voici comment le changer.' },
];
const session = { id: 'abc123def', messages: [{ role: 'moi', texte: 'mon iban FR76 3000 6000 0112 3456 7890 189' }, { role: 'leo', texte: 'Bien reçu.' }] };
const cles = { groq: 'gsk_FAUSSECLE0000000000', note: 'mot de passe: NePasToucher99' };
const ecrire = (rel, texte) => { mkdirSync(join(TMP, rel, '..'), { recursive: true }); writeFileSync(join(TMP, rel), texte); };
const lire = rel => readFileSync(join(TMP, rel), 'utf8');

ecrire('conversations.json', JSON.stringify(conversations, null, 2));
ecrire('sessions/abc123def.json', JSON.stringify(session, null, 1));
ecrire('cles.json', JSON.stringify(cles, null, 2));
ecrire('casse.json', '{ "moi": "mdp: azerty123", ');
const ORIGINAUX = Object.fromEntries(['conversations.json', 'sessions/abc123def.json', 'cles.json', 'casse.json'].map(f => [f, lire(f)]));

test('aperçu : liste les fichiers à nettoyer et n’écrit rien', () => {
  const r = nettoyerSecrets({ dossier: TMP, maintenant: MAINTENANT });
  assert.deepEqual(r.fichiers, [{ fichier: 'conversations.json', nbChainesModifiees: 2 }, { fichier: join('sessions', 'abc123def.json'), nbChainesModifiees: 1 }]);
  assert.deepEqual(r.illisibles, ['casse.json']);
  assert.equal(r.sauvegarde, null);
  for (const [f, t] of Object.entries(ORIGINAUX)) assert.equal(lire(f), t, f);
  assert.ok(!readdirSync(TMP).some(n => n.startsWith('sauvegarde')));
});

test('appliquer : masque, sauvegarde l’original, laisse cles.json et le JSON cassé', () => {
  const r = nettoyerSecrets({ dossier: TMP, appliquer: true, maintenant: MAINTENANT });
  assert.equal(r.sauvegarde, SAUVEGARDE);
  assert.equal(r.fichiers.length, 2);
  assert.deepEqual(r.erreurs, []);
  const conv = lire('conversations.json');
  assert.ok(!conv.includes('azerty123') && !conv.includes('4970 1012 3456 7893'));
  assert.match(conv, /\[masqué\]/); assert.match(conv, /\[carte masquée\]/);
  assert.ok(conv.includes(AIDE), 'la phrase d’aide reste');
  assert.equal(JSON.parse(conv).length, 3);
  const s = lire('sessions/abc123def.json');
  assert.ok(!s.includes('FR76') && s.includes('[IBAN masqué]'));
  assert.equal(s.includes('\n "id"'), true, 'garde la mise en forme d’origine');
  // Sauvegarde : l'original exact, même chemin relatif ; rien d'autre.
  assert.equal(readFileSync(join(SAUVEGARDE, 'conversations.json'), 'utf8'), ORIGINAUX['conversations.json']);
  assert.equal(readFileSync(join(SAUVEGARDE, 'sessions', 'abc123def.json'), 'utf8'), ORIGINAUX['sessions/abc123def.json']);
  assert.ok(!existsSync(join(SAUVEGARDE, 'cles.json')));
  // cles.json identique octet pour octet, JSON cassé laissé tel quel.
  assert.ok(readFileSync(join(TMP, 'cles.json')).equals(Buffer.from(ORIGINAUX['cles.json'])));
  assert.equal(lire('casse.json'), ORIGINAUX['casse.json']);
  assert.ok(!readdirSync(TMP).some(n => n.endsWith('.tmp')));
});

test('relancer une 2e fois ne change plus rien et ne crée pas de nouvelle sauvegarde', () => {
  const avant = { conv: lire('conversations.json'), s: lire('sessions/abc123def.json'), m: statSync(join(TMP, 'conversations.json')).mtimeMs };
  const r = nettoyerSecrets({ dossier: TMP, appliquer: true, maintenant: new Date(2026, 11, 15, 10, 0) });
  assert.deepEqual(r.fichiers, []);
  assert.equal(r.sauvegarde, null);
  assert.equal(lire('conversations.json'), avant.conv);
  assert.equal(lire('sessions/abc123def.json'), avant.s);
  assert.equal(statSync(join(TMP, 'conversations.json')).mtimeMs, avant.m);
  assert.equal(readdirSync(TMP).filter(n => n.startsWith('sauvegarde')).length, 1);
  // La sauvegarde n'est jamais parcourue : elle garde les anciens secrets.
  assert.ok(readFileSync(join(SAUVEGARDE, 'conversations.json'), 'utf8').includes('azerty123'));
});
