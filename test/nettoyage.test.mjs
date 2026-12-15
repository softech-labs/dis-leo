// « leo nettoyer-secrets » : cache les anciens secrets gardés en clair, sans rien supprimer.
// Faux secrets uniquement : aucun n'est réel.
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { mkdtempSync, mkdirSync, writeFileSync, readFileSync, readdirSync, existsSync, statSync, lstatSync, symlinkSync, chmodSync } from 'node:fs';
import { join } from 'node:path';
import { tmpdir } from 'node:os';

const TMP = mkdtempSync(join(tmpdir(), 'leo-nettoyage-'));
Object.assign(process.env, { MANDAT_DIR: TMP, DISLEO_DIR: TMP, MANDAT_RESEAU: 'hors-ligne' });
const { nettoyerSecrets, remplacer, MSG_LEO_OUVERT } = await import('../src/nettoyage.mjs');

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
ecrire('souvenirs.json', '{ "moi": "mdp: azerty123", ');
const ORIGINAUX = Object.fromEntries(['conversations.json', 'sessions/abc123def.json', 'cles.json', 'souvenirs.json'].map(f => [f, lire(f)]));

test('aperçu : liste les fichiers à nettoyer et n’écrit rien', () => {
  const r = nettoyerSecrets({ dossier: TMP, maintenant: MAINTENANT });
  assert.deepEqual(r.fichiers, [{ fichier: 'conversations.json', nbChainesModifiees: 2 }, { fichier: join('sessions', 'abc123def.json'), nbChainesModifiees: 1 }]);
  assert.deepEqual(r.illisibles, ['souvenirs.json']);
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
  assert.equal(lire('souvenirs.json'), ORIGINAUX['souvenirs.json']);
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

// Un dossier de données neuf pour chaque test ci-dessous.
const neuf = () => mkdtempSync(join(tmpdir(), 'leo-nettoyage-'));
const poser = (d, rel, texte) => { mkdirSync(join(d, rel, '..'), { recursive: true }); writeFileSync(join(d, rel), texte); };
const sauvegardes = d => readdirSync(d).filter(n => n.startsWith('sauvegarde'));

test('liste autorisée : annulations.json et un artefact facture avec IBAN restent identiques octet pour octet', () => {
  const d = neuf();
  const annulations = JSON.stringify([{ type: 'deplacer', de: 'C:\\Users\\moi\\mdp\\notes 2024.txt', vers: 'C:\\Corbeille\\notes 2024.txt' }], null, 2);
  const facture = JSON.stringify({ id: 'facture01', titre: 'Facture', versions: [{ contenu: 'Payer sur FR76 3000 6000 0112 3456 7890 189' }] });
  const autres = { 'annulations.json': annulations, 'artefacts/facture01.json': facture, 'cartes.json': '[{"resume":"mdp: azerty123"}]',
    'routines.json': '[{"texte":"mot de passe: Bidon42"}]', 'config.json': '{"note":"mdp: azerty123"}' };
  for (const [f, t] of Object.entries(autres)) poser(d, f, t);
  poser(d, 'conversations.json', '[{"moi":"mdp: azerty123"}]');
  const r = nettoyerSecrets({ dossier: d, appliquer: true, maintenant: MAINTENANT });
  assert.deepEqual(r.fichiers.map(f => f.fichier), ['conversations.json']);
  for (const [f, t] of Object.entries(autres)) assert.ok(readFileSync(join(d, f)).equals(Buffer.from(t)), f);
  assert.ok(!readFileSync(join(d, 'conversations.json'), 'utf8').includes('azerty123'));
  assert.ok(!existsSync(join(r.sauvegarde, 'annulations.json')) && !existsSync(join(r.sauvegarde, 'artefacts')));
});

test('liens symboliques jamais suivis, et un seul niveau dans sessions/', t => {
  const d = neuf(), dehors = neuf();
  const secret = '[{"moi":"mdp: azerty123"}]';
  writeFileSync(join(dehors, 'ailleurs.json'), secret);
  try {
    symlinkSync(join(dehors, 'ailleurs.json'), join(d, 'souvenirs.json'));
    mkdirSync(join(d, 'sessions'));
    symlinkSync(join(dehors, 'ailleurs.json'), join(d, 'sessions', 'lien.json'));
    symlinkSync(dehors, join(d, 'sessions', 'dossier-lien'));
  } catch { t.skip('liens symboliques impossibles sur ce système'); return; }
  poser(d, 'sessions/sous/profond.json', secret);
  const r = nettoyerSecrets({ dossier: d, appliquer: true, maintenant: MAINTENANT });
  assert.deepEqual(r.fichiers, []); assert.deepEqual(r.illisibles, []); assert.equal(r.sauvegarde, null);
  assert.equal(readFileSync(join(dehors, 'ailleurs.json'), 'utf8'), secret);
  assert.ok(lstatSync(join(d, 'souvenirs.json')).isSymbolicLink());
  assert.ok(lstatSync(join(d, 'sessions', 'lien.json')).isSymbolicLink());
  assert.equal(readFileSync(join(d, 'sessions/sous/profond.json'), 'utf8'), secret);
});

test('fichier en lecture seule : signalé, pas de sauvegarde pour lui, et le 2e lancement n’en crée aucune', () => {
  const d = neuf();
  poser(d, 'conversations.json', '[{"moi":"mdp: azerty123"}]');
  poser(d, 'lecons.json', '[{"texte":"mot de passe: Bidon42"}]');
  chmodSync(join(d, 'lecons.json'), 0o444);
  const r1 = nettoyerSecrets({ dossier: d, appliquer: true, maintenant: MAINTENANT });
  assert.deepEqual(r1.fichiers.map(f => f.fichier), ['conversations.json']);
  assert.deepEqual(r1.erreurs, [{ fichier: 'lecons.json', erreur: 'pas modifiable (lecture seule)' }]);
  assert.ok(!existsSync(join(r1.sauvegarde, 'lecons.json')));
  assert.equal(readFileSync(join(d, 'lecons.json'), 'utf8'), '[{"texte":"mot de passe: Bidon42"}]');
  const r2 = nettoyerSecrets({ dossier: d, appliquer: true, maintenant: new Date(2026, 11, 15, 10, 0) });
  assert.equal(r2.sauvegarde, null); assert.equal(r2.erreurs.length, 1);
  assert.equal(sauvegardes(d).length, 1);
  // Seul fichier, et en lecture seule : aucun dossier de sauvegarde.
  const d2 = neuf(); poser(d2, 'lecons.json', '[{"texte":"mdp: azerty123"}]'); chmodSync(join(d2, 'lecons.json'), 0o444);
  assert.equal(nettoyerSecrets({ dossier: d2, appliquer: true, maintenant: MAINTENANT }).sauvegarde, null);
  assert.deepEqual(sauvegardes(d2), []);
});

test('sauvegarde privée (dossier 0o700, fichier 0o600)', { skip: process.platform === 'win32' }, () => {
  const d = neuf(); poser(d, 'sessions/abc123def.json', '{"messages":[{"texte":"mdp: azerty123"}]}');
  const r = nettoyerSecrets({ dossier: d, appliquer: true, maintenant: MAINTENANT });
  assert.equal(statSync(r.sauvegarde).mode & 0o777, 0o700);
  assert.equal(statSync(join(r.sauvegarde, 'sessions')).mode & 0o777, 0o700);
  assert.equal(statSync(join(r.sauvegarde, 'sessions', 'abc123def.json')).mode & 0o777, 0o600);
});

test('écriture sûre : si le fichier a changé depuis la lecture, rien n’est écrit et le .tmp est effacé', () => {
  const d = neuf(), f = join(d, 'conversations.json');
  writeFileSync(f, '[{"moi":"mdp: azerty123","leo":"ok"}]');
  assert.throws(() => remplacer(f, '[]', Buffer.from('[{"moi":"contenu lu au départ"}]')), e => e.message === MSG_LEO_OUVERT && /ferme-le et relance/.test(e.message));
  assert.equal(readFileSync(f, 'utf8'), '[{"moi":"mdp: azerty123","leo":"ok"}]');
  assert.deepEqual(readdirSync(d), ['conversations.json']);
});

test('aperçu sur un dossier vide : aucun fichier créé', () => {
  const d = neuf();
  const r = nettoyerSecrets({ dossier: d, maintenant: MAINTENANT });
  assert.deepEqual(r, { fichiers: [], illisibles: [], erreurs: [], sauvegarde: null });
  assert.deepEqual(readdirSync(d), []);
});
