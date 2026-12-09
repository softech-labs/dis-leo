import { test } from 'node:test';
import assert from 'node:assert/strict';
import { mkdtempSync, mkdirSync, writeFileSync } from 'node:fs';
import { join } from 'node:path';
import { tmpdir } from 'node:os';

const TMP = mkdtempSync(join(tmpdir(), 'leo-tarifs-'));
process.env.MANDAT_DIR = TMP;
process.env.MANDAT_RESEAU = 'hors-ligne';
mkdirSync(TMP, { recursive: true });
const ecrire = (nom, v) => writeFileSync(join(TMP, nom), JSON.stringify(v));
ecrire('config.json', { profil: { ville: 'Yaoundé', metiers: ['dev'] }, ia: { fournisseur: 'aucune' } });
ecrire('taux.json', { recu: new Date().toISOString(), date: '2026-12-09', source: 'test', taux: { USD: 1, EUR: 0.86, CAD: 1.38 } });

const T = await import('../src/tarifs.mjs');
const { EN_LIGNE } = await import('../src/ia.mjs');
const boutique = await import('../src/modules/boutique.mjs');

test('Monnaie : déduite de la ville, le FCFA vient de l’euro (655,957)', async () => {
  assert.equal(T.deviseLocale(), 'XAF');
  const m = await T.monnaie();
  assert.ok(m.disponible);
  assert.match(T.prix(20, m), /^≈ 11 300 FCFA \(20 \$\)$/);
  assert.match(m.explication, /9 décembre 2026/);
});

test('Monnaie : l’utilisateur peut la choisir en le disant', async () => {
  assert.equal(T.choisirDevise('affiche les prix en dollars canadiens'), 'CAD');
  assert.equal(T.deviseLocale(), 'CAD');
  assert.match(T.prix(10, await T.monnaie()), /13,80\s?\$.*\(10 \$\)/);
  ecrire('config.json', { profil: { ville: 'Yaoundé', metiers: ['dev'] }, ia: { fournisseur: 'aucune' } });
});

test('Hors ligne sans taux connu : jamais de taux inventé, on reste en dollars', async () => {
  const { rmSync } = await import('node:fs');
  rmSync(join(TMP, 'taux.json'));
  const m = await T.monnaie();
  assert.equal(m.disponible, false);
  assert.equal(T.prix(20, m), '20 $');
  assert.match(m.explication, /dès que tu seras connecté/);
  ecrire('taux.json', { recu: new Date().toISOString(), date: '2026-12-09', source: 'test', taux: { USD: 1, EUR: 0.86 } });
});

test('IA : abonnement, solde ou gratuit, et questions pour 5 $', async () => {
  const x = await T.tarifsIA(EN_LIGNE);
  const ds = x.cerveaux.find(c => c.id === 'deepseek');
  assert.equal(ds.mode, 'solde');
  assert.ok(ds.questions5 > 1000 && ds.questions5 < 10000, String(ds.questions5));
  assert.match(ds.pour5, /questions pour ≈ 2 800 FCFA \(5 \$\)/);
  assert.ok(x.cerveaux.find(c => c.id === 'kimi').questions5 < ds.questions5, 'Kimi coûte plus cher que DeepSeek');
  assert.equal(x.cerveaux.find(c => c.id === 'groq').mode, 'gratuit');
  assert.ok(x.abonnements.every(a => a.mode === 'abonnement' && /par mois/.test(a.prixTexte)));
  assert.ok(EN_LIGNE.every(f => f.tarif), 'chaque cerveau a son tarif');
});

test('Outils : déjà sur ton PC, à installer ou inutile, avec la raison et le prix local', async () => {
  const env = { commandes: { git: true, npx: true, ollama: true }, apps: {}, mcp: {}, modeles: [] };
  const inv = await boutique.inventaireAvecPrix(env);
  const o = id => inv.outils.find(x => x.id === id);
  assert.equal(o('git').statut, 'installe');
  assert.equal(o('vscode').statut, 'a-installer');
  assert.equal(o('office-mcp').statut, 'inutile');
  assert.match(o('office-mcp').raison, /Office/);
  assert.equal(o('canva').statut, 'inutile', 'graphisme : pas son métier');
  assert.equal(o('lmstudio').statut, 'inutile', 'cerveau en ligne par défaut');
  assert.match(o('docker').prixTexte, /Pro : ≈ 6 200 FCFA \(11 \$\) par mois/);
  assert.match(o('davinci').prixTexte, /une seule fois/);
  assert.equal(o('git').prixTexte, 'Gratuit');
  assert.equal(inv.compte.installe + inv.compte['a-installer'] + inv.compte.inutile, inv.outils.length);
  assert.ok(inv.outils.filter(x => x.prix !== 'gratuit').every(x => x.tarif), 'chaque outil payant a un prix');
});

test('Discussion : « combien coûtent les IA ? » donne les prix en FCFA', async () => {
  const { repondre } = await import('../src/discussion.mjs');
  const r = await repondre('combien coûtent les IA ?');
  assert.match(r.texte, /FCFA/);
  assert.match(r.texte, /questions pour/);
  assert.match(r.texte, /ABONNEMENTS/);
});

test('Fiches : NVIDIA expliqué simplement, Z.ai avec la durée de 5 $', async () => {
  const F = await import('../src/fiches.mjs');
  const n = F.texteFiche('nvidia');
  assert.match(n, /Ce que je vais faire avec, pour toi/);
  assert.match(n, /Roue de secours/);
  assert.match(n, /gratuit/i);
  const d = F.dureeSolde('zai');
  assert.ok(d.questions > 5000);
  assert.equal(d.rythmes.length, 3);
  assert.match(F.texteFiche('zai'), /usage normal \(50 par jour\) : environ \d+ mois/);
  assert.ok(Object.keys(F.FICHES).every(id => F.FICHES[id].usages.length >= 2));
});

test('Conseil : avec seulement OpenRouter, Léo conseille NVIDIA puis Groq, sans payer', async () => {
  const F = await import('../src/fiches.mjs');
  const c = F.conseil(['openrouter'], { metiers: ['dev'] });
  assert.deepEqual(c.aBrancher, ['nvidia', 'groq']);
  assert.match(c.texte, /Pas maintenant/);
  assert.equal(c.chaine[0].etat, 'branche');
});

test('Discussion : « je fais quoi avec NVIDIA ? » et « dois-je brancher un autre cerveau ? »', async () => {
  const { repondre } = await import('../src/discussion.mjs');
  const a = await repondre('je fais quoi avec NVIDIA ?');
  assert.equal(a.illustration, 'cerveau-role');
  assert.match(a.texte, /Ce que je vais faire avec/);
  assert.ok(a.choix.some(x => /Brancher NVIDIA/.test(x)));
  const b = await repondre('est-ce que je dois brancher un autre cerveau ?');
  assert.equal(b.illustration, 'roue-secours');
  assert.ok(b.donnees.chaine.length >= 2);
});

test('Guide Z.ai : une étape « à quoi il sert » illustrée, puis la jauge du solde', async () => {
  const G = await import('../src/guides.mjs');
  const v = G.commencer('cerveau', 'zai');
  const v2 = G.suivant();
  assert.equal(v2.illustration, 'cerveau-role');
  assert.ok(v2.donnees.usages.length);
  const g = G.guideCerveau('zai');
  const s = g.etapes.find(e => e.illustration === 'jauge-solde');
  assert.ok(s.donnees.duree.questions > 5000);
  G.arreter();
});

test('Meilleurs choix : un gratuit et un pas cher, pour les IA et par famille d’outils', async () => {
  const x = await T.tarifsIA(EN_LIGNE);
  assert.equal(x.choix.gratuit.id, 'nvidia');
  assert.ok(['deepseek', 'zai'].includes(x.choix.pasCher.id));
  assert.equal(x.cerveaux.filter(c => c.choix).length, 2);
  const inv = await boutique.inventaireAvecPrix({ commandes: { git: true }, apps: {}, mcp: {}, modeles: [] });
  const video = inv.outils.filter(o => o.categorie === 'Vidéo' && o.choix);
  assert.ok(video.length <= 2);
  assert.match(await T.texteTarifsIA(EN_LIGNE), /Meilleur choix gratuit : NVIDIA/);
  const { repondre } = await import('../src/discussion.mjs');
  const r = await repondre('quel est le meilleur choix ?');
  assert.match(r.texte, /Gratuit : NVIDIA/); assert.match(r.texte, /Pas cher :/);
});
