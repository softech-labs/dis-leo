import { test } from 'node:test';
import assert from 'node:assert/strict';
import { mkdtempSync, writeFileSync } from 'node:fs';
import { join } from 'node:path';
import { tmpdir } from 'node:os';
process.env.MANDAT_DIR = mkdtempSync(join(tmpdir(), 'leo-courriel-'));
const M = await import('../src/courriel.mjs');
const P = await import('../src/presentation.mjs');

test('Brouillon : un vrai mail MIME avec pièce jointe et accents', () => {
  const f = join(process.env.MANDAT_DIR, 'CV Léonel.pdf'); writeFileSync(f, '%PDF-1.4 test');
  const m = M.mime({ de: 'moi@gmail.com', a: 'rh@exemple.com', objet: 'Candidature développeur', corps: 'Bonjour,\nVoici mon CV.\nLeonel', pieces: [f] });
  assert.match(m, /^From: moi@gmail\.com\r\nTo: rh@exemple\.com\r\n/);
  assert.match(m, /Subject: =\?UTF-8\?B\?/);
  assert.match(m, /filename\*=UTF-8''CV%20L%C3%A9onel\.pdf/);
  assert.match(m, /Content-Type: application\/pdf/);
  assert.equal(M.deviner('a@gmail.com'), 'gmail'); assert.equal(M.deviner('a@hotmail.fr'), 'outlook');
});

test('Brancher : refuse une adresse ou un mot de passe manifestement faux, sans rien contacter', async () => {
  await assert.rejects(M.brancher('pas-une-adresse', 'abcdefghijklmnop'), /Adresse mail invalide/);
  await assert.rejects(M.brancher('a@gmail.com', '123'), /mot de passe d’application/);
});

test('Présentation : page animée autonome, textes échappés', () => {
  const h = P.html({ titre: 'Ma journée <b>', sousTitre: 'avec Léo', scenes: [{ emoji: '🎬', titre: 'Studio vidéo', points: ['Montage express', 'Remotion'] }] });
  assert.match(h, /^<!DOCTYPE html>/); assert.ok(!h.includes('<b>')); assert.match(h, /Studio/); assert.match(h, /requestAnimationFrame/);
});
