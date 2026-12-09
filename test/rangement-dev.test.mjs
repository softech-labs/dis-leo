import { test } from 'node:test';
import assert from 'node:assert/strict';
import { mkdtempSync, mkdirSync, writeFileSync, existsSync, readFileSync } from 'node:fs';
import { join } from 'node:path';
import { tmpdir } from 'node:os';
import { execFileSync } from 'node:child_process';

const TMP = mkdtempSync(join(tmpdir(), 'leo-rd-'));
process.env.MANDAT_DIR = join(TMP, 'etat');
process.env.MANDAT_RESEAU = 'hors-ligne';
mkdirSync(process.env.MANDAT_DIR, { recursive: true });
const PROJETS = join(TMP, 'Projet');
writeFileSync(join(process.env.MANDAT_DIR, 'config.json'), JSON.stringify({ espaces: [PROJETS], profil: { nom: 'Leonel' } }));

const rangement = await import('../src/modules/rangement.mjs');
const dev = await import('../src/modules/dev.mjs');
const { annulerDernier } = await import('../src/annuler.mjs');
const { preparer, decider } = await import('../src/moteur.mjs');
const { comprendre } = await import('../src/comprendre.mjs');

test('Rangement intelligent : séries par saison, films, sujets, en profondeur ; « remets comme avant » remet tout', async () => {
  const d = join(TMP, 'Telechargements');
  mkdirSync(join(d, 'mon-app'), { recursive: true });
  writeFileSync(join(d, 'mon-app', 'package.json'), '{}');
  const fichiers = ['Breaking.Bad.S01E01.1080p.mkv', 'Breaking.Bad.S01E02.1080p.mkv', 'Breaking.Bad.S02E01.mkv', 'Inception.2010.BluRay.mkv',
    'cv.pdf', 'Facture_Orange_2024_01.pdf', 'Screenshot 2024-05-12 101010.png', 'IMG_20240512_101010.jpg', 'setup.exe', 'inconnu.xyz'];
  for (const f of fichiers) writeFileSync(join(d, f), 'x');
  mkdirSync(join(d, 'Vidéos')); writeFileSync(join(d, 'Vidéos', 'Naruto 1x05 VOSTFR.mp4'), 'deja dans Vidéos');
  mkdirSync(join(d, 'Documents')); writeFileSync(join(d, 'Documents', 'cv.pdf'), 'ancien');
  const [carte] = await rangement.preparer({ dossier: d });
  assert.match(carte.titre, /Ranger intelligemment/);
  const arbre = carte.details.join('\n');
  for (const attendu of ['Vidéos › Séries › Breaking Bad › Saison 1', 'Vidéos › Séries › Breaking Bad › Saison 2', 'Vidéos › Séries › Naruto › Saison 1', 'Vidéos › Films', 'Documents › CV et lettres', 'Documents › Factures et reçus', 'Images › Captures d’écran', 'Images › Photos 2024', 'Installateurs', 'Projets'])
    assert.ok(arbre.includes(attendu), 'manque : ' + attendu + '\n' + arbre);
  await rangement.agir(carte);
  assert.ok(existsSync(join(d, 'Vidéos', 'Séries', 'Breaking Bad', 'Saison 2', 'Breaking.Bad.S02E01.mkv')));
  assert.ok(existsSync(join(d, 'Vidéos', 'Séries', 'Naruto', 'Saison 1', 'Naruto 1x05 VOSTFR.mp4')), 'il range aussi à l’intérieur des dossiers déjà créés');
  assert.ok(existsSync(join(d, 'Documents', 'CV et lettres', 'cv.pdf')) && existsSync(join(d, 'Documents', 'CV et lettres', 'cv (2).pdf')), 'pas d’écrasement');
  assert.ok(existsSync(join(d, 'Projets', 'mon-app', 'package.json')));
  assert.ok(existsSync(join(d, 'inconnu.xyz')), 'ce qu’il ne connaît pas, il n’y touche pas');
  assert.deepEqual(await rangement.preparer({ dossier: d }), [], 'déjà rangé : rien à reproposer');
  const r = await annulerDernier();
  assert.match(r.message, /remis à leur place/);
  for (const f of fichiers) assert.ok(existsSync(join(d, f)), 'revenu : ' + f);
  assert.equal(readFileSync(join(d, 'Documents', 'cv.pdf'), 'utf8'), 'ancien');
  assert.ok(existsSync(join(d, 'Vidéos', 'Naruto 1x05 VOSTFR.mp4')));
  assert.ok(!existsSync(join(d, 'Vidéos', 'Séries')) && !existsSync(join(d, 'Projets')), 'les dossiers créés par Léo disparaissent');
});

test('Doublons : trois choix, le définitif exige une confirmation', async () => {
  const d = join(TMP, 'Doublons');
  mkdirSync(d);
  const gros = Buffer.alloc(2 * 1024 * 1024, 7);
  writeFileSync(join(d, 'a.bin'), gros); writeFileSync(join(d, 'b.bin'), gros);
  const r = await preparer('pc', { dossier: d });
  const c = r.ajoutees[0];
  assert.deepEqual(c.options.map(o => o.id), ['corbeille-leo', 'corbeille-windows', 'definitif']);
  await assert.rejects(decider(c.id, 'oui', { choix: 'definitif' }), /confirmation/);
  const fait = await decider(c.id, 'oui', { choix: 'definitif', confirme: true });
  assert.equal(fait.statut, 'fait');
  assert.equal([existsSync(join(d, 'a.bin')), existsSync(join(d, 'b.bin'))].filter(Boolean).length, 1);
});

test('Dev : reconnaît les projets et propose seulement les extensions qui manquent', () => {
  const api = join(PROJETS, 'api'), mobile = join(PROJETS, 'apps', 'mobile');
  mkdirSync(api, { recursive: true }); mkdirSync(mobile, { recursive: true });
  writeFileSync(join(api, 'pom.xml'), '<project/>');
  writeFileSync(join(mobile, 'package.json'), JSON.stringify({ dependencies: { expo: '^52' } }));
  const liste = dev.projets();
  assert.deepEqual(liste.map(p => p.nom).sort(), ['api', 'mobile']);
  assert.deepEqual(liste.find(p => p.nom === 'mobile').piles.sort(), ['expo', 'node']);
  const cartes = dev.analyserExtensions(liste, { code: true, liste: ['vscjava.vscode-java-pack', 'dbaeumer.vscode-eslint'] });
  const ids = cartes.flatMap(c => c.donnees.ids);
  assert.ok(ids.includes('vmware.vscode-boot-dev-pack'));
  assert.ok(ids.includes('expo.vscode-expo-tools'));
  assert.ok(!ids.includes('vscjava.vscode-java-pack'));
  assert.ok(!ids.includes('dbaeumer.vscode-eslint'));
});

test('Gardien Git : repère un .env suivi et le retire sans le supprimer', async (t) => {
  try { execFileSync('git', ['--version']); } catch { return t.skip('git absent'); }
  const repo = join(PROJETS, 'secret');
  mkdirSync(repo);
  const g = (...a) => execFileSync('git', ['-C', repo, '-c', 'user.name=t', '-c', 'user.email=t@t', ...a]);
  g('init', '-q'); writeFileSync(join(repo, '.env'), 'CLE=123'); writeFileSync(join(repo, '.env.example'), 'CLE='); writeFileSync(join(repo, 'README.md'), 'x');
  g('add', '.'); g('commit', '-qm', 'init');
  const cartes = await dev.preparer({ racines: [PROJETS] });
  const s = cartes.find(c => c.donnees.type === 'secret');
  assert.deepEqual(s.donnees.fichiers, ['.env']);
  await dev.agir(s);
  assert.ok(existsSync(join(repo, '.env')), 'le fichier reste sur le PC');
  assert.match(readFileSync(join(repo, '.gitignore'), 'utf8'), /^\.env$/m);
  assert.ok(!g('ls-files').toString().split('\n').includes('.env'));
});

test('Léo comprend les nouvelles demandes, même mal écrites', () => {
  assert.equal(comprendre('range mes fichiers').meilleure.id, 'rangement');
  assert.equal(comprendre('organize mon bazar').meilleure.id, 'rangement');
  assert.equal(comprendre('annule stp').meilleure.id, 'annuler');
  assert.equal(comprendre('Équipe mon poste de développeur').meilleure.id, 'dev');
  assert.equal(comprendre('extensions vs code').meilleure.id, 'dev');
});

test('Tableau propre : une carte dont le fichier a disparu se retire seule, et « Effacer » vide sans rien faire', async () => {
  const { retirerPerimees, effacer } = await import('../src/moteur.mjs');
  const store = await import('../src/store.mjs');
  const d = join(TMP, 'Perimee'); mkdirSync(d);
  const big = Buffer.alloc(2 * 1024 * 1024, 3);
  writeFileSync(join(d, 'x.bin'), big); writeFileSync(join(d, 'y.bin'), big);
  const r = await preparer('pc', { dossier: d });
  const c = r.ajoutees[0];
  const { unlinkSync } = await import('node:fs');
  for (const f of c.donnees.deplacer) unlinkSync(f);
  const fait = await decider(c.id, 'oui', { choix: 'corbeille-leo' });
  assert.equal(fait.statut, 'fait', 'plus d’erreur ENOENT');
  assert.match(fait.resultat.message, /ne sont plus là/);
  const [c2] = store.ajouterCartes([{ module: 'pc', cle: 'test:fantome', titre: 'fantôme', resume: '', details: [], donnees: { racine: d, deplacer: [join(d, 'nexiste-pas.bin')] } }]);
  assert.equal(retirerPerimees({ force: true }) >= 1, true);
  assert.equal(store.cartes().find(x => x.id === c2.id).statut, 'efface');
  store.ajouterCartes([{ module: 'linkedin', cle: 'test:a', titre: 'a', resume: '', details: [], donnees: {} }, { module: 'linkedin', cle: 'test:b', titre: 'b', resume: '', details: [], donnees: {} }]);
  assert.equal(effacer('linkedin').effacees, 2);
  assert.equal(store.ajouterCartes([{ module: 'linkedin', cle: 'test:a', titre: 'a', resume: '', details: [], donnees: {} }]).length, 0, 'pas reproposée');
});
