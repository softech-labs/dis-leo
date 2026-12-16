// Séance 10 : un journal d'annulation modifié à la main ne fait rien bouger dans une zone protégée.
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { mkdtempSync, mkdirSync, writeFileSync, existsSync } from 'node:fs';
import { join } from 'node:path';
import { tmpdir } from 'node:os';

const TMP = mkdtempSync(join(tmpdir(), 'leo-annuler-'));
process.env.HOME = process.env.USERPROFILE = join(TMP, 'maison');
process.env.MANDAT_DIR = join(TMP, 'etat'); process.env.MANDAT_RESEAU = 'hors-ligne';
mkdirSync(process.env.MANDAT_DIR, { recursive: true });
mkdirSync(process.env.HOME, { recursive: true });
writeFileSync(join(process.env.MANDAT_DIR, 'config.json'), JSON.stringify({ ia: { fournisseur: 'aucune' } }));
const A = await import('../src/annuler.mjs');
const journal = e => writeFileSync(join(process.env.MANDAT_DIR, 'annulations.json'), JSON.stringify([e]));

test('journal trafiqué : rien n’est remis dans le dossier de Léo', async () => {
  const f = join(process.env.HOME, 'perso.txt'); writeFileSync(f, 'à moi');
  journal({ titre: 'faux', quand: new Date().toISOString(), mouvements: [{ de: join(process.env.MANDAT_DIR, 'vole.txt'), vers: f }] });
  const r = await A.annulerDernier();
  assert.ok(existsSync(f), 'le fichier reste à sa place');
  assert.ok(!existsSync(join(process.env.MANDAT_DIR, 'vole.txt')));
  assert.match(r.message, /protégé/);
});

test('ancien format trafiqué (racine = dossier de Léo) : aucun dossier vide retiré', async () => {
  const vide = join(process.env.MANDAT_DIR, 'a', 'b'); mkdirSync(vide, { recursive: true });
  journal({ titre: 'faux', quand: new Date().toISOString(), racine: process.env.MANDAT_DIR, mouvements: [{ de: join(process.env.HOME, 'x.txt'), vers: join(vide, 'x.txt') }] });
  await A.annulerDernier();
  assert.ok(existsSync(vide), 'le dossier vide du dossier de Léo est gardé');
});

test('deplacer : n’écrase jamais et garde le contenu', async () => {
  const d = join(TMP, 'dep'); mkdirSync(d);
  writeFileSync(join(d, 'a.txt'), 'A'); writeFileSync(join(d, 'b.txt'), 'B');
  await assert.rejects(A.deplacer(join(d, 'a.txt'), join(d, 'b.txt')), e => e.code === 'EEXIST');
  await A.deplacer(join(d, 'a.txt'), join(d, 'sous', 'c.txt'));
  assert.ok(!existsSync(join(d, 'a.txt')) && existsSync(join(d, 'sous', 'c.txt')));
});
