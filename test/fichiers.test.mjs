import { test } from 'node:test';
import assert from 'node:assert/strict';
import { mkdtempSync, mkdirSync, writeFileSync, existsSync } from 'node:fs';
import { join } from 'node:path';
import { tmpdir } from 'node:os';

const TMP = mkdtempSync(join(tmpdir(), 'leo-fichiers-'));
process.env.HOME = process.env.USERPROFILE = join(TMP, 'maison');
process.env.MANDAT_DIR = join(TMP, 'etat'); process.env.MANDAT_RESEAU = 'hors-ligne';
mkdirSync(process.env.MANDAT_DIR, { recursive: true });
writeFileSync(join(process.env.MANDAT_DIR, 'config.json'), JSON.stringify({ ia: { fournisseur: 'aucune' } }));
const DL = join(TMP, 'maison', 'Downloads'), BUREAU = join(TMP, 'maison', 'Desktop');
mkdirSync(join(DL, 'Documents', 'CV et lettres'), { recursive: true }); mkdirSync(BUREAU, { recursive: true });
writeFileSync(join(DL, 'Documents', 'CV et lettres', 'CV Awa Ndiaye 2026.pdf'), 'pdf');
writeFileSync(join(DL, 'Lettre motivation Montréal.docx'), 'a');
writeFileSync(join(DL, 'facture orange.pdf'), 'meme contenu');
writeFileSync(join(BUREAU, 'facture orange (2).pdf'), 'meme contenu');

const F = await import('../src/fichiers.mjs');
const { repondre } = await import('../src/discussion.mjs');

test('Recherche : trouve par le nom, même rangé au fond d’un dossier', async () => {
  const r = await F.chercher('mon cv awa', F.racines());
  assert.equal(r.resultats[0].nom, 'CV Awa Ndiaye 2026.pdf');
  assert.equal(r.resultats[0].type, 'pdf');
});

test('Discussion : Léo demande où chercher, puis montre les fichiers ; il repère les doublons', async () => {
  const a = await repondre('je cherche mon cv');
  assert.match(a.texte, /Où est-ce que je regarde/);
  assert.ok(a.formulaire.choix.some(c => c.label === 'Téléchargements'));
  assert.ok(a.formulaire.autre, 'un champ « Autre »');
  const b = await repondre(a.formulaire.choix.find(c => c.label === 'Téléchargements').valeur);
  assert.equal(b.fichiers[0].nom, 'CV Awa Ndiaye 2026.pdf');
  const c = await repondre('cherche « facture orange » partout');
  assert.equal(c.fichiers.length, 2);
  assert.match(c.formulaire.question, /copies identiques/);
  const d = await repondre('doublons : garder le plus récent');
  assert.match(d.texte, /corbeille/);
  assert.ok(d.carte, 'une carte à valider, pas un déplacement direct');
  assert.equal([join(DL, 'facture orange.pdf'), join(BUREAU, 'facture orange (2).pdf')].filter(existsSync).length, 2, 'rien ne bouge avant le oui');
  await (await import('../src/moteur.mjs')).decider(d.carte, 'oui');
  assert.equal([join(DL, 'facture orange.pdf'), join(BUREAU, 'facture orange (2).pdf')].filter(existsSync).length, 1);
  const e = await repondre('remets comme avant');
  assert.match(e.texte, /remis à leur place/);
  assert.ok(existsSync(join(DL, 'facture orange.pdf')) && existsSync(join(BUREAU, 'facture orange (2).pdf')));
});

test('Actions : renommer puis annuler ; rien hors des dossiers personnels', async () => {
  const r = await F.renommer(join(DL, 'Lettre motivation Montréal.docx'), 'Lettre Montréal finale');
  assert.ok(existsSync(join(DL, 'Lettre Montréal finale.docx')));
  await (await import('../src/annuler.mjs')).annulerDernier();
  assert.ok(existsSync(join(DL, 'Lettre motivation Montréal.docx')));
  assert.throws(() => F.autorise(join(TMP, 'etat', 'config.json')), /hors de tes dossiers/);
  await assert.rejects(F.renommer(join(DL, 'Lettre motivation Montréal.docx'), '../evil'), /pas valable/);
});

test('Corbeille directe : rien ne bouge sans la confirmation (2e clic), puis annulable', async () => {
  const f = join(DL, 'brouillon.txt'); writeFileSync(f, 'x');
  await assert.rejects(F.corbeille(f), /Confirmer/);
  assert.ok(existsSync(f), 'rien n’a bougé');
  const r = await F.corbeille(f, { confirme: true });
  assert.match(r.message, /remets comme avant/);
  assert.ok(!existsSync(f));
  await (await import('../src/annuler.mjs')).annulerDernier();
  assert.ok(existsSync(f));
});
