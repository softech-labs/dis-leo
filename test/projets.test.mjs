import { test } from 'node:test';
import assert from 'node:assert/strict';
import { mkdtempSync, mkdirSync, writeFileSync, existsSync, readdirSync } from 'node:fs';
import { join } from 'node:path';
import { tmpdir } from 'node:os';

const TMP = mkdtempSync(join(tmpdir(), 'leo-projets-'));
process.env.HOME = process.env.USERPROFILE = join(TMP, 'maison');
process.env.MANDAT_DIR = join(TMP, 'etat'); process.env.MANDAT_RESEAU = 'hors-ligne';
mkdirSync(process.env.MANDAT_DIR, { recursive: true });
writeFileSync(join(process.env.MANDAT_DIR, 'config.json'), JSON.stringify({ ia: { fournisseur: 'aucune' } }));
const Pj = await import('../src/projets.mjs');
const S = await import('../src/sessions.mjs');
const K = await import('../src/skills.mjs');
const A = await import('../src/artefacts.mjs');
const { repondre } = await import('../src/discussion.mjs');

test('Projet : créé avec une structure pro, un README et un PLAN', async () => {
  const r = await repondre('crée le projet « Vlog Kribi »');
  assert.match(r.texte, /Vidéo \/ contenu/);
  const p = Pj.trouver('Vlog Kribi');
  for (const d of ['01-Rushes', '05-Exports', 'README.md', 'PLAN.md']) assert.ok(existsSync(join(p.dossier, d)), d);
  assert.equal(S.lireSession(r.session).projet, p.id);
  assert.match(S.contexteSession('', r.session), /PROJET « Vlog Kribi »/);
});

test('Projet : Léo range ce qui traîne, et on peut annuler', async () => {
  const p = Pj.trouver('Vlog Kribi');
  for (const f of ['plage.mp4', 'musique.mp3', 'final v2.mp4', 'idee.txt']) writeFileSync(join(p.dossier, f), 'x');
  const plan = await repondre('organise le projet Vlog Kribi');
  assert.match(plan.texte, /plage\.mp4\s+⟶\s+01-Rushes/);
  const ok = await repondre(plan.formulaire.choix[0].valeur);
  assert.match(ok.texte, /4 fichier/);
  assert.ok(existsSync(join(p.dossier, '05-Exports', 'final v2.mp4')) && existsSync(join(p.dossier, '02-Sons-et-musiques', 'musique.mp3')));
  await repondre('remets comme avant');
  assert.ok(existsSync(join(p.dossier, 'plage.mp4')));
});

test('Projet de code : Léo ne déplace jamais les fichiers', () => {
  const d = join(TMP, 'monapp'); mkdirSync(d); writeFileSync(join(d, 'package.json'), '{}'); writeFileSync(join(d, 'index.js'), '');
  const p = Pj.creer({ nom: 'Mon app', dossier: d });
  assert.equal(p.type, 'logiciel');
  assert.equal(Pj.planOrganiser(p.id).mouvements.length, 0);
});

test('Skills de base installées et classées ; artefacts versionnés', () => {
  K.installerBase();
  const v = K.vue();
  assert.ok(v.installees.length >= 10);
  assert.ok(v.installees.some(s => s.nom === 'gestion-de-projet' && s.base));
  K.epingler('montage-video'); assert.equal(K.vue().installees[0].nom, 'montage-video');
  assert.ok(K.vue('excel').aAjouter.some(s => s.nom === 'xlsx'));
  const a = A.creer({ contenu: '```markdown\n# Plan du projet\n- [ ] J1\n```' });
  assert.equal(a.titre, 'Plan du projet'); assert.equal(A.nomFichier(A.lire(a.id)), 'PLAN.md');
  assert.equal(A.nouvelleVersion(a.id, '# Plan du projet\n- [x] J1').versions, 2);
});
