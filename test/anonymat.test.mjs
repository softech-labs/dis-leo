// Le dépôt est public : aucun nom ni réglage personnel écrit en dur. Le prénom vient du profil (config).
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { mkdtempSync, mkdirSync, writeFileSync, readFileSync, readdirSync, statSync } from 'node:fs';
import { join, dirname, extname } from 'node:path';
import { tmpdir } from 'node:os';
import { fileURLToPath } from 'node:url';

const TMP = mkdtempSync(join(tmpdir(), 'leo-anon-'));
process.env.MANDAT_DIR = join(TMP, 'etat');
process.env.MANDAT_RESEAU = 'hors-ligne';
mkdirSync(process.env.MANDAT_DIR, { recursive: true });
const CONFIG = join(process.env.MANDAT_DIR, 'config.json');
const ecrireProfil = profil => writeFileSync(CONFIG, JSON.stringify({ ia: { fournisseur: 'aucune' }, profil }));

const L = await import('../src/modules/linkedin.mjs');
const contact = { nom: 'Paul Martin', contexte: 'sous-traitance', prochaineAction: 'avez-vous avancé ?' };

test('Relance LinkedIn : signée avec le prénom du profil', () => {
  ecrireProfil({ nom: 'Awa Ndiaye' });
  const t = L.gabaritRelance(contact);
  assert.match(t, /^Bonjour Paul,/);
  assert.match(t, /Bonne journée,\nAwa$/);
});

test('Relance LinkedIn : sans nom dans le profil, ni nom inventé ni « undefined »', async () => {
  ecrireProfil({ nom: '' });
  const t = L.gabaritRelance(contact);
  assert.match(t, /Bonne journée,$/);
  assert.doesNotMatch(t, /leonel|undefined|null/i);
  ecrireProfil({});
  assert.doesNotMatch(L.gabaritRelance(contact), /leonel|undefined|null/i);
  assert.doesNotMatch(await L.brouillonRelance(contact), /leonel|undefined|null/i);
});

test('Profil LinkedIn : « Sélection » générique, le site seulement s’il est rempli', () => {
  const sel = p => L.conseilsProfil(p).find(c => c.cle === 'linkedin:profil:selection');
  const vide = sel({});
  assert.equal(vide.donnees.copie, '');
  assert.doesNotMatch(JSON.stringify(vide), /leonelmaken|kinyan|smartbudget|undefined/i);
  assert.equal(sel({ site: 'https://exemple.com' }).donnees.copie, 'https://exemple.com');
});

test('Aucun nom personnel écrit en dur dans src/, public/, test/, docs/, .github/ et la doc de la racine', () => {
  const racine = dirname(dirname(fileURLToPath(import.meta.url)));
  const TEXTE = new Set(['.mjs', '.js', '.html', '.css', '.json', '.svg', '.md', '.webmanifest', '.txt', '.yml', '.yaml']);
  const fichiers = [];
  const parcourir = d => { for (const n of readdirSync(d)) { const f = join(d, n); if (statSync(f).isDirectory()) parcourir(f); else if (TEXTE.has(extname(n))) fichiers.push(f); } };
  for (const d of ['src', 'public', 'test', 'docs', '.github']) parcourir(join(racine, d));
  // Le nom de l'auteur est voulu dans LICENSE, NOTICE, package.json et l'installateur : ils ne sont pas vérifiés ici.
  const doc = ['README.md', 'README.en.md', 'CONTRIBUTING.md', 'SECURITY.md'].map(n => join(racine, n));
  for (const f of doc) assert.ok(statSync(f).isFile(), `${f} manque`);
  fichiers.push(...doc);
  assert.ok(fichiers.length > 10);
  const moiMeme = fileURLToPath(import.meta.url);
  const fautifs = fichiers.filter(f => f !== moiMeme && /l[eé]onel|maken|kinyan|brivoq|quentaro/i.test(readFileSync(f, 'utf8')));
  assert.deepEqual(fautifs, []);
});

test('Licence : AGPL-3.0-or-later dans package.json, texte officiel dans LICENSE', () => {
  const racine = dirname(dirname(fileURLToPath(import.meta.url)));
  const pkg = JSON.parse(readFileSync(join(racine, 'package.json'), 'utf8'));
  assert.equal(pkg.license, 'AGPL-3.0-or-later');
  assert.ok(readFileSync(join(racine, 'LICENSE'), 'utf8').replace(/^﻿/, '').startsWith('GNU AFFERO GENERAL PUBLIC LICENSE'));
});

test('Prénom du profil nettoyé : espaces, longueur, élision', async () => {
  const P = await import('../src/profil.mjs');
  assert.equal(P.nomUtilisateur({ nom: '  Awa \n  Ndiaye ' }), 'Awa Ndiaye');
  assert.equal(P.prenomUtilisateur({ nom: 'Awa  Ndiaye' }), 'Awa');
  assert.equal(P.prenomUtilisateur({}), '');
  assert.ok(P.nomUtilisateur({ nom: 'x'.repeat(500) }).length <= 80);
  assert.equal(P.avecDe('Awa'), 'd’Awa');
  assert.equal(P.avecDe('Hugo'), 'd’Hugo');
  assert.equal(P.avecDe('Yannick'), 'de Yannick');
  assert.equal(P.avecDe('Paul'), 'de Paul');
});
