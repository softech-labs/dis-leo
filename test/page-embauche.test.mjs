// Séance 15 : embauche par tâche. La page « Mon entreprise » propose 2 ou 3 candidats pour une tâche, tu choisis.
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync, writeFileSync, mkdtempSync } from 'node:fs';
import { join } from 'node:path';
import { tmpdir } from 'node:os';
import { fileURLToPath } from 'node:url';
import { execFileSync } from 'node:child_process';

const html = readFileSync(fileURLToPath(new URL('../public/tableau.html', import.meta.url)), 'utf8');

test('page : les routes de l’embauche par tâche sont appelées', () => {
  assert.ok(html.includes("api('agents/candidats'"), 'candidats');
  assert.ok(html.includes("api('agents/embaucher'"), 'embaucher');
  assert.ok(html.includes("'agents/fiche/'") && html.includes("'/fermer'"), 'fermer une fiche');
  assert.ok(html.includes("api('agents/fiches'"), 'liste des fiches');
});

test('page : les libellés sont en français simple', () => {
  for (const t of ['Choisir qui le fait', 'Fiche de poste', 'Il faut savoir : ', 'Fiches de poste', 'À installer d’abord',
    'Déjà dans ton équipe', 'Rejoint l’équipe pour cette tâche seulement', 'Aucun agent ne sait faire ça pour l’instant.', "'Annuler'", "'Choisir'", "'Fermer'"])
    assert.ok(html.includes(t), `libellé manquant : ${t}`);
  assert.ok(html.includes("'Lancer'"), 'le bouton Lancer reste');
  for (const t of ['terminée', 'pas abouti', 'fermée']) assert.ok(html.includes(t), `statut : ${t}`);
});

test('page : le lien « À installer d’abord » s’ouvre à part, sans lien vers la page', () => {
  assert.ok(/target:'_blank',rel:'noopener noreferrer'},'À installer d’abord'/.test(html));
  assert.ok(html.includes('/^https?:\\/\\//i.test(u)'), 'seuls les liens http(s) sont gardés');
});

test('flux Direct : fiche-ouverte et fiche-fermee rafraîchissent la liste des fiches', () => {
  assert.ok(/l\.quoi==='fiche-ouverte'\|\|l\.quoi==='fiche-fermee'/.test(html));
  assert.ok(html.includes('majFiches()'));
});

test('sécurité : les textes du serveur passent par el(), jamais par innerHTML', () => {
  const debut = html.indexOf('/* ---- Séance 15'), fin = html.indexOf('async function pageAgents(');
  assert.ok(debut > 0 && fin > debut);
  assert.ok(!html.slice(debut, fin).includes('innerHTML'));
});

test('couleurs : ni violet ni jaune vif', () => {
  assert.ok(!/#(7c3aed|8b5cf6|a855f7|ffeb3b|ffff00)/i.test(html), 'ni violet ni jaune vif');
  assert.ok(!/\b(purple|violet|yellow)\b/i.test(html), 'pas de couleur nommée violette ou jaune');
});

test('la page reste du JavaScript valide', () => {
  const i = html.indexOf('<script>\nconst JETON'), j = html.indexOf('</script>', i);
  assert.ok(i > 0 && j > i);
  const f = join(mkdtempSync(join(tmpdir(), 'leo-page-')), 'tableau.js');
  writeFileSync(f, html.slice(i + '<script>'.length, j));
  execFileSync(process.execPath, ['--check', f]);
});

test('page : les agents de l’équipe Claude ont un libellé', () => {
  assert.ok(html.includes("sousagent:['Agent de l’équipe Claude','ok']"));
});

test('page : après « Choisir », la page est redessinée sur la mission (l’agent temporaire apparaît)', () => {
  const i = html.indexOf("const embaucher=async(c,t)=>"), bout = html.slice(i, html.indexOf('\n', html.indexOf('\n', i) + 1));
  assert.ok(i > 0 && bout.includes('pageAgents(r.mission.id)'));
  assert.ok(!bout.includes('suivreMission('), 'plus de suivi avec l’ancienne équipe');
});

test('page : en fin de mission, la liste des fiches se rafraîchit', () => {
  const i = html.indexOf('async function suivreMission('), bout = html.slice(i, html.indexOf('/* ---- Séance 15', i));
  assert.ok(/prevenir\('Mission terminée',m\.phase\);majFiches\(\)/.test(bout));
});

test('page : « Fermer » seulement quand la mission de la fiche est finie', () => {
  assert.ok(html.includes("st==='ouverte'&&f.enCours?el('small',{class:'fp-encours'},'mission en cours')"));
});
