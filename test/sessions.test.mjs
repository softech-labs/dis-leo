import { test } from 'node:test';
import assert from 'node:assert/strict';
import { mkdtempSync, mkdirSync, writeFileSync } from 'node:fs';
import { join } from 'node:path';
import { tmpdir } from 'node:os';
import { Readable } from 'node:stream';

const TMP = mkdtempSync(join(tmpdir(), 'leo-sessions-'));
process.env.HOME = process.env.USERPROFILE = join(TMP, 'maison');
process.env.MANDAT_DIR = join(TMP, 'etat'); process.env.MANDAT_RESEAU = 'hors-ligne';
mkdirSync(process.env.MANDAT_DIR, { recursive: true });
writeFileSync(join(process.env.MANDAT_DIR, 'config.json'), JSON.stringify({ ia: { fournisseur: 'aucune' } }));
// « hors-ligne » pour de vrai : sinon, sur une machine connectée, le site de NVIDIA accepte la fausse clé plus bas et un cerveau en ligne se branche.
globalThis.fetch = async () => { throw new TypeError('fetch failed'); };
const S = await import('../src/sessions.mjs');
const { repondre } = await import('../src/discussion.mjs');
const M = await import('../src/memoire.mjs');

test('Sessions : titre automatique, reprise, recherche dans les anciennes discussions', async () => {
  const a = await repondre('je cherche ma facture orange');
  assert.ok(a.session);
  assert.equal(a.titre, 'Je cherche ma facture orange');
  const b = await repondre('merci', { session: a.session });
  assert.equal(b.session, a.session);
  assert.equal(S.lireSession(a.session).messages.length, 4);
  const n = S.creer();
  await repondre('aide-moi pour le montage de la vidéo du mariage', { session: n.id });
  assert.equal(S.liste().liste.length, 2);
  assert.equal(S.rechercher('facture')[0].id, a.session);
  // Avant de répondre, Léo relit aussi les anciennes discussions sur le même sujet.
  assert.match(S.contexteSession('ma facture orange encore', n.id), /facture orange/i);
  const r = await repondre('retrouve la discussion sur la facture', { session: n.id });
  assert.equal(r.sessions[0].id, a.session);
});

test('« Retiens ceci » garde le dernier échange pour toutes les discussions', async () => {
  const s = S.creer();
  await repondre('Mon dossier de travail est D:\\Clients\\Client Alpha', { session: s.id });
  const r = await repondre('retiens ceci', { session: s.id });
  assert.match(r.texte, /gardé pour toujours/);
  assert.match(M.lecons()[0].texte, /Client Alpha/);
});

test('Une clé NVIDIA collée est reconnue et jamais gardée en clair', async () => {
  const cle = 'nvapi-' + 'Ab3dEf5gH7jK9mN1pQ3sT5vW7yZ9bC1dE3fG5hJ7k';
  const r = await repondre(cle);
  assert.doesNotMatch(r.texte, /dire quand c.est pr[eê]t/);
  const s = S.lireSession(r.session);
  assert.ok(!JSON.stringify(s).includes(cle), 'la clé ne doit pas être stockée');
  assert.ok(!JSON.stringify(M.conversations()).includes(cle));
});

test('Fichier joint : reçu, décrit, avec des choix', async () => {
  const P = await import('../src/pieces.mjs');
  const p = await P.enregistrer(Readable.from([Buffer.from('Nom,Montant\nOrange,5000\nMTN,3000\n')]), 'depenses.csv');
  const r = await repondre('', { pieces: [p.id] });
  assert.match(r.texte, /depenses\.csv/);
  assert.ok(r.formulaire.choix.some(c => /Documents/.test(c.label)));
  const range = await repondre(r.formulaire.choix.find(c => /Documents/.test(c.label)).valeur);
  assert.match(range.texte, /rangé/);
  assert.equal(S.lireSession(r.session).messages.at(-4).pieces[0].nom, 'depenses.csv');
});
