import { test } from 'node:test';
import assert from 'node:assert/strict';
import { mkdtempSync, mkdirSync, writeFileSync, existsSync, readdirSync, readFileSync, unlinkSync, appendFileSync, symlinkSync, statSync, rmSync } from 'node:fs';
import { join } from 'node:path';
import { createHash } from 'node:crypto';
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
const { decider } = await import('../src/moteur.mjs');
const { cartes, lireJson, ecrireJson } = await import('../src/store.mjs');
const Mod = await import('../src/modules/projets.mjs');
const { router } = await import('../src/api-parametres.mjs');
const carte = id => cartes().find(c => c.id === id);
const Ann = await import('../src/annuler.mjs');
// Lien vers un dossier (jonction sous Windows). Renvoie false si le système refuse (droits manquants).
const lier = (cible, lien) => { try { symlinkSync(cible, lien, process.platform === 'win32' ? 'junction' : 'dir'); return true; } catch (e) { if (e.code === 'EPERM') return false; throw e; } };

test('Projet : créé avec une structure pro, un README et un PLAN', async () => {
  const r = await repondre('crée le projet « Vlog Kribi »');
  assert.match(r.texte, /Vidéo \/ contenu/);
  const p = Pj.trouver('Vlog Kribi');
  for (const d of ['01-Rushes', '05-Exports', 'README.md', 'PLAN.md']) assert.ok(existsSync(join(p.dossier, d)), d);
  assert.equal(S.lireSession(r.session).projet, p.id);
  assert.match(S.contexteSession('', r.session), /PROJET « Vlog Kribi »/);
});

test('Projet : Léo montre une carte sans rien bouger, range après le oui, et on peut annuler', async () => {
  const p = Pj.trouver('Vlog Kribi');
  for (const f of ['plage.mp4', 'musique.mp3', 'final v2.mp4', 'idee.txt']) writeFileSync(join(p.dossier, f), 'x');
  const plan = await repondre('organise le projet Vlog Kribi');
  assert.match(plan.texte, /plage\.mp4\s+⟶\s+01-Rushes/);
  assert.equal(plan.formulaire, undefined, 'plus de formulaire texte : on passe par la carte');
  const c = carte(plan.carte);
  assert.equal(c.module, 'projets'); assert.equal(c.statut, 'attente'); assert.equal(c.donnees.mouvements.length, 4);
  for (const f of ['plage.mp4', 'musique.mp3', 'final v2.mp4', 'idee.txt']) assert.ok(existsSync(join(p.dossier, f)), 'rien ne bouge avant le oui : ' + f);
  const fin = await decider(plan.carte, 'oui');
  assert.equal(fin.statut, 'fait'); assert.match(fin.resultat.message, /4 fichier/);
  assert.ok(existsSync(join(p.dossier, '05-Exports', 'final v2.mp4')) && existsSync(join(p.dossier, '02-Sons-et-musiques', 'musique.mp3')));
  const a = await repondre('remets comme avant');
  assert.match(a.texte, /Annulé/);
  for (const f of ['plage.mp4', 'musique.mp3', 'final v2.mp4', 'idee.txt']) assert.ok(existsSync(join(p.dossier, f)), 'revenu : ' + f);
  assert.ok(existsSync(join(p.dossier, '01-Rushes')), 'la structure du projet (créée avant) reste en place');
});

test('Projet : seul ce qui est sur la carte bouge (ajouté après : non ; supprimé ou modifié après : sauté)', async () => {
  const d = join(TMP, 'diane'); mkdirSync(d);
  const p = Pj.creer({ nom: 'Mission Diane', type: 'client', dossier: d });
  for (const f of ['devis.pdf', 'facture.pdf', 'notes.txt']) writeFileSync(join(d, f), 'x');
  const plan = await repondre('organise le projet Mission Diane');
  assert.equal(carte(plan.carte).donnees.mouvements.length, 3);
  unlinkSync(join(d, 'facture.pdf'));             // supprimé après la carte
  writeFileSync(join(d, 'contrat.pdf'), 'x');     // ajouté après la carte
  appendFileSync(join(d, 'notes.txt'), 'modifié'); // changé après la carte
  const fin = await decider(plan.carte, 'oui');
  assert.equal(fin.statut, 'verifier'); assert.match(fin.resultat.message, /modifié depuis la carte/);
  assert.ok(existsSync(join(d, '01-Contrat-et-devis', 'devis.pdf')));
  assert.ok(existsSync(join(d, 'contrat.pdf')), 'un fichier arrivé après la carte ne bouge pas');
  assert.ok(existsSync(join(d, 'notes.txt')), 'un fichier modifié après la carte ne bouge pas');
  await repondre('remets comme avant');
  assert.ok(existsSync(join(d, 'devis.pdf')));
  Pj.oublier(p.id);
});

test('Projet : refus si le projet a changé de dossier, n’existe plus ou vise un dossier système ; nouvelle demande = ancienne carte retirée', async () => {
  const d = join(TMP, 'kola'); mkdirSync(d);
  const p = Pj.creer({ nom: 'Etudes Kola', type: 'etudes', dossier: d });
  writeFileSync(join(d, 'cours chapitre 1.pdf'), 'x');
  const premiere = await repondre('organise le projet Etudes Kola');
  const seconde = await repondre('organise le projet Etudes Kola');
  assert.equal(carte(premiere.carte).statut, 'efface');
  assert.equal((await decider(premiere.carte, 'oui')).statut, 'efface', 'une carte remplacée ne fait plus rien');
  assert.ok(existsSync(join(d, 'cours chapitre 1.pdf')));
  // le projet pointe maintenant ailleurs : la carte est refusée
  const ailleurs = join(TMP, 'kola-2'); mkdirSync(ailleurs);
  ecrireJson('projets.json', lireJson('projets.json', []).map(x => x.id === p.id ? { ...x, dossier: ailleurs } : x));
  const fin = await decider(seconde.carte, 'oui');
  assert.equal(fin.statut, 'echec'); assert.match(fin.erreur, /ne pointe plus/);
  assert.ok(existsSync(join(d, 'cours chapitre 1.pdf')));
  const c = carte(seconde.carte);
  ecrireJson('projets.json', lireJson('projets.json', []).map(x => x.id === p.id ? { ...x, dossier: d } : x));
  const win = process.platform === 'win32';
  const sys = win ? (process.env.SystemRoot || 'C:\\Windows') : '/etc';
  await assert.rejects(Mod.agir({ ...c, donnees: { ...c.donnees, racine: sys } }), /Je ne touche pas à ce dossier/);
  Pj.oublier(p.id);
  await assert.rejects(Mod.agir(c), /n’existe plus/);
  assert.ok(existsSync(join(d, 'cours chapitre 1.pdf')));
});

test('Projet : l’ancienne phrase et la route /appliquer ne déplacent plus rien (elles mènent à la carte)', async () => {
  const d = join(TMP, 'clip'); mkdirSync(d);
  const p = Pj.creer({ nom: 'Clip Douala', type: 'video', dossier: d });
  writeFileSync(join(d, 'rush1.mp4'), 'x');
  const r = await repondre(`projet ${p.id} : appliquer l’organisation`);
  assert.match(r.texte, /carte/); assert.equal(r.carte, undefined);
  assert.ok(existsSync(join(d, 'rush1.mp4')));
  const json = (code, corps) => ({ code, corps });
  const api = (m, action) => router({ method: m }, new URL(`http://x/api/projets/${p.id}/${action}`), json, async () => ({}));
  const ap = await api('POST', 'appliquer');
  assert.equal(ap.code, 200); assert.ok(ap.corps.carte); assert.equal(carte(ap.corps.carte).statut, 'attente');
  assert.ok(existsSync(join(d, 'rush1.mp4')), 'la route prépare une carte, elle n’agit pas');
  const lu = await api('GET', 'organiser');
  assert.equal(lu.corps.mouvements.length, 1, 'la lecture du plan marche toujours');
  Pj.oublier(p.id);
});

test('Projet : créer un projet dans un dossier système est refusé', () => {
  const sys = process.platform === 'win32' ? (process.env.SystemRoot || 'C:\\Windows') : '/etc';
  assert.throws(() => Pj.creer({ nom: 'Pirate', dossier: sys }), /Je ne crée pas de projet dans ce dossier/);
  assert.equal(Pj.trouver('Pirate'), undefined);
  assert.throws(() => Pj.creer({ nom: 'Pirate 2', dossier: process.env.MANDAT_DIR }), /dossier de Léo/);
});

test('Projet de code : Léo ne déplace jamais les fichiers', () => {
  const d = join(TMP, 'monapp'); mkdirSync(d); writeFileSync(join(d, 'package.json'), '{}'); writeFileSync(join(d, 'index.js'), '');
  const p = Pj.creer({ nom: 'Mon app', dossier: d });
  assert.equal(p.type, 'logiciel');
  assert.equal(Pj.planOrganiser(p.id).mouvements.length, 0);
});

test('Projet de code : la carte ne déplace rien ; l’annulation retire ce qui a été créé, sauf ce que tu as modifié', async () => {
  const p = Pj.trouver('Mon app'), d = p.dossier;
  unlinkSync(join(d, 'README.md')); unlinkSync(join(d, 'PLAN.md'));
  const plan = await repondre('organise le projet Mon app');
  const c = carte(plan.carte);
  assert.equal(c.donnees.mouvements.length, 0);
  assert.ok(!existsSync(join(d, 'README.md')), 'rien n’est créé avant le oui');
  const fin = await decider(plan.carte, 'oui');
  assert.equal(fin.statut, 'fait');
  for (const x of ['README.md', 'PLAN.md', '.gitignore', 'docs', 'tests']) assert.ok(existsSync(join(d, x)), x);
  assert.deepEqual(readdirSync(d).filter(x => ['package.json', 'index.js'].includes(x)).sort(), ['index.js', 'package.json']);
  appendFileSync(join(d, 'PLAN.md'), '- [ ] J2 — à moi\n');
  writeFileSync(join(d, 'tests', 'a.test.js'), '');
  const a = await repondre('remets comme avant');
  for (const x of ['README.md', '.gitignore', 'docs']) assert.ok(!existsSync(join(d, x)), 'retiré : ' + x);
  assert.ok(existsSync(join(d, 'PLAN.md')) && /à moi/.test(readFileSync(join(d, 'PLAN.md'), 'utf8')), 'un fichier modifié depuis reste');
  assert.ok(existsSync(join(d, 'tests', 'a.test.js')), 'un dossier plus vide reste');
  assert.match(a.texte, /Je laisse .*PLAN\.md/);
  assert.doesNotMatch(a.texte, /0 élément\(s\) remis/, 'rien à remettre : on ne parle pas de « 0 élément remis »');
  assert.ok(existsSync(join(d, 'index.js')) && existsSync(join(d, 'package.json')));
});

test('Projet : un dossier du projet qui est un raccourci vers ailleurs est écarté de la carte, et refusé après le oui', async t => {
  const d = join(TMP, 'raccourci'); mkdirSync(d);
  const ailleurs = join(TMP, 'ailleurs'); mkdirSync(ailleurs);
  const piege = join(process.env.MANDAT_DIR, 'piege'); mkdirSync(piege);
  const p = Pj.creer({ nom: 'Clip Raccourci', type: 'video', dossier: d });
  for (const x of ['01-Rushes', '03-Images']) rmSync(join(d, x), { recursive: true, force: true }); // remplacés par des raccourcis
  if (!lier(ailleurs, join(d, '01-Rushes')) || !lier(piege, join(d, '03-Images'))) { Pj.oublier(p.id); return t.skip('liens non permis ici'); }
  for (const f of ['plage.mp4', 'photo.jpg', 'musique.mp3']) writeFileSync(join(d, f), 'x');
  const [c] = await Mod.preparer({ id: p.id });
  assert.deepEqual(c.donnees.mouvements.map(m => m.nom), ['musique.mp3'], 'rien vers un dossier-raccourci');
  assert.ok(c.details.some(x => /01-Rushes.*raccourci/.test(x)) && c.details.some(x => /03-Images.*raccourci/.test(x)), 'la carte le dit');
  assert.match(c.resume, /raccourci/);
  // Carte trafiquée : on remet les fichiers vers les raccourcis. Après le oui, rien ne part ailleurs.
  const forge = { ...c, donnees: { ...c.donnees, mouvements: [
    ...c.donnees.mouvements,
    ...['plage.mp4', 'photo.jpg'].map(f => { const s = statSync(join(d, f)); return { de: join(d, f), vers: join(d, f.endsWith('mp4') ? '01-Rushes' : '03-Images', f), nom: f, dossier: 'x', taille: s.size, modif: s.mtimeMs }; }),
  ] } };
  const r = await Mod.agir(forge);
  assert.match(r.message, /raccourci/);
  assert.deepEqual(readdirSync(ailleurs), [], 'rien n’est parti hors du projet');
  assert.deepEqual(readdirSync(piege), [], 'rien n’est parti dans le dossier de Léo');
  assert.ok(existsSync(join(d, 'plage.mp4')) && existsSync(join(d, 'photo.jpg')));
  assert.ok(existsSync(join(d, '02-Sons-et-musiques', 'musique.mp3')), 'le reste est bien rangé');
  await Ann.annulerDernier();
  // Seulement des raccourcis : Léo l'explique au lieu de dire « déjà rangé ».
  unlinkSync(join(d, 'musique.mp3'));
  await assert.rejects(Mod.preparer({ id: p.id }), /raccourci/);
  Pj.oublier(p.id);
});

test('Projet : une source derrière un raccourci (carte trafiquée) est refusée', async t => {
  const d = join(TMP, 'source-lien'); mkdirSync(d);
  const dehors = join(TMP, 'dehors'); mkdirSync(dehors); writeFileSync(join(dehors, 'secret.txt'), 'x');
  const p = Pj.creer({ nom: 'Source Lien', type: 'general', dossier: d });
  if (!lier(dehors, join(d, 'porte'))) { Pj.oublier(p.id); return t.skip('liens non permis ici'); }
  const s = statSync(join(dehors, 'secret.txt'));
  const forge = { titre: 'Organiser', donnees: { racine: d, projetId: p.id, creer: [], mouvements: [{ de: join(d, 'porte', 'secret.txt'), vers: join(d, 'Documents', 'secret.txt'), nom: 'secret.txt', dossier: 'Documents', taille: s.size, modif: s.mtimeMs }] } };
  const r = await Mod.agir(forge);
  assert.match(r.message, /raccourci/);
  assert.ok(existsSync(join(dehors, 'secret.txt')) && !existsSync(join(d, 'Documents', 'secret.txt')));
  Pj.oublier(p.id);
});

test('Projet : chaque dossier créé (même en cascade) est noté et retiré par « remets comme avant »', async () => {
  const d = join(TMP, 'cascade'); mkdirSync(d);
  const p = Pj.creer({ nom: 'Cascade', type: 'general', dossier: d });
  writeFileSync(join(d, 'note.txt'), 'x'); const s = statSync(join(d, 'note.txt'));
  const c = { titre: 'Organiser Cascade', donnees: { racine: d, projetId: p.id, creer: [], mouvements: [{ de: join(d, 'note.txt'), vers: join(d, 'A', 'B', 'note.txt'), nom: 'note.txt', dossier: 'A/B', taille: s.size, modif: s.mtimeMs }] } };
  await Mod.agir(c);
  assert.ok(existsSync(join(d, 'A', 'B', 'note.txt')));
  assert.deepEqual(Ann.historique()[0].crees.map(x => x.chemin), [join(d, 'A'), join(d, 'A', 'B')]);
  const a = await Ann.annulerDernier();
  assert.ok(existsSync(join(d, 'note.txt')));
  assert.ok(!existsSync(join(d, 'A')), 'A et A/B, vides, sont retirés');
  assert.equal(a.retires, 2);
  Pj.oublier(p.id);
});

test('Déplacer n’écrase jamais : place prise au dernier moment → nom libre suivant ; annulation qui ne remplace rien', async () => {
  const d = join(TMP, 'course'); mkdirSync(d);
  writeFileSync(join(d, 'a.txt'), 'original'); writeFileSync(join(d, 'b.txt'), 'à moi');
  await assert.rejects(Ann.deplacer(join(d, 'a.txt'), join(d, 'b.txt')), e => e.code === 'EEXIST');
  assert.equal(readFileSync(join(d, 'b.txt'), 'utf8'), 'à moi'); assert.ok(existsSync(join(d, 'a.txt')));
  mkdirSync(join(d, 'rep1')); mkdirSync(join(d, 'rep2'));
  await assert.rejects(Ann.deplacer(join(d, 'rep1'), join(d, 'rep2')), e => e.code === 'EEXIST');
  await Ann.deplacer(join(d, 'a.txt'), join(d, 'sous', 'a.txt'));
  assert.equal(readFileSync(join(d, 'sous', 'a.txt'), 'utf8'), 'original'); assert.ok(!existsSync(join(d, 'a.txt')));
  // Dans la carte : un fichier apparaît à la destination juste avant le déplacement.
  const p = Pj.creer({ nom: 'Course', type: 'general', dossier: d });
  writeFileSync(join(d, 'rapport.pdf'), 'rapport'); const s = statSync(join(d, 'rapport.pdf'));
  const vers = join(d, 'Documents', 'rapport.pdf');
  const c = { titre: 'Organiser Course', donnees: { racine: d, projetId: p.id, creer: [], mouvements: [{ de: join(d, 'rapport.pdf'), vers, nom: 'rapport.pdf', dossier: 'Documents', taille: s.size, modif: s.mtimeMs }] } };
  let premier = true;
  await Mod.agir(c, { deplacer: async (de, dest) => { if (premier) { premier = false; writeFileSync(dest, 'intrus'); } return Ann.deplacer(de, dest); } });
  assert.equal(readFileSync(vers, 'utf8'), 'intrus', 'le fichier arrivé entre-temps n’est pas écrasé');
  assert.equal(readFileSync(join(d, 'Documents', 'rapport (2).pdf'), 'utf8'), 'rapport');
  await Ann.annulerDernier();
  assert.equal(readFileSync(join(d, 'rapport.pdf'), 'utf8'), 'rapport');
  Pj.oublier(p.id);
});

test('Annulation : refuse de retirer quoi que ce soit dans un dossier protégé ou derrière un raccourci', async t => {
  const hash = txt => createHash('sha256').update(txt).digest('hex');
  // Journal trafiqué : « racine » = dossier de Léo.
  const leo = join(process.env.MANDAT_DIR, 'important.md'); writeFileSync(leo, 'garde');
  const j = lireJson('annulations.json', []);
  ecrireJson('annulations.json', [{ titre: 'Piège', quand: new Date().toISOString(), mouvements: [], racine: process.env.MANDAT_DIR, crees: [{ chemin: leo, empreinte: hash('garde') }] }, ...j]);
  const r1 = await Ann.annulerDernier();
  assert.ok(existsSync(leo), 'rien n’est retiré dans le dossier de Léo');
  assert.doesNotMatch(r1.message, /retiré/);
  // Racine normale, mais l'élément passe par un raccourci vers ailleurs.
  const d = join(TMP, 'annul-lien'); mkdirSync(d);
  const loin = join(TMP, 'loin'); mkdirSync(loin); writeFileSync(join(loin, 'README.md'), 'garde');
  if (!lier(loin, join(d, 'raccourci'))) return t.skip('liens non permis ici');
  ecrireJson('annulations.json', [{ titre: 'Piège 2', quand: new Date().toISOString(), mouvements: [], racine: d, crees: [{ chemin: join(d, 'raccourci', 'README.md'), empreinte: hash('garde') }, { chemin: join(d, 'raccourci'), dossier: true }] }, ...lireJson('annulations.json', [])]);
  const r2 = await Ann.annulerDernier();
  assert.ok(existsSync(join(loin, 'README.md')) && existsSync(join(d, 'raccourci')), 'rien n’est retiré hors du dossier');
  assert.match(r2.message, /Je ne touche pas/);
});

test('Projet de code : la liste des fichiers à créer vient de FICHIERS_CREABLES', () => {
  const d = join(TMP, 'code2'); mkdirSync(d); writeFileSync(join(d, 'package.json'), '{}');
  const p = Pj.creer({ nom: 'Code Deux', dossier: d });
  for (const f of Pj.FICHIERS_CREABLES) try { unlinkSync(join(d, f)); } catch {}
  const plan = Pj.planOrganiser(p.id);
  for (const f of Pj.FICHIERS_CREABLES) assert.ok(plan.manquent.includes(f), f);
  Pj.oublier(p.id);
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
