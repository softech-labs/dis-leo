// install.sh pour de vrai (macOS, Linux) : archive locale du code (git archive), dossier personnel temporaire.
// Rien n'est téléchargé. Sauté sous Windows (pas de sh) et si git n'est pas là.
import { test, before, after } from 'node:test';
import assert from 'node:assert/strict';
import { spawnSync } from 'node:child_process';
import { mkdtempSync, mkdirSync, writeFileSync, readFileSync, existsSync, readdirSync, rmSync, chmodSync, symlinkSync } from 'node:fs';
import { join, dirname, delimiter } from 'node:path';
import { tmpdir } from 'node:os';
import { fileURLToPath } from 'node:url';

const RACINE = dirname(dirname(fileURLToPath(import.meta.url)));
const SCRIPT = join(RACINE, 'install.sh');
const VERSION = JSON.parse(readFileSync(join(RACINE, 'package.json'), 'utf8')).version;
const gitOk = process.platform !== 'win32' && spawnSync('git', ['-C', RACINE, 'rev-parse', 'HEAD'], { stdio: 'ignore' }).status === 0;
const sauter = process.platform === 'win32' || !gitOk;

let TMP, ARCHIVE, MAISON;
before(() => {
  if (sauter) return;
  TMP = mkdtempSync(join(tmpdir(), 'disleo-install-sh-'));
  ARCHIVE = join(TMP, 'disleo-main.tar.gz');
  const r = spawnSync('git', ['-C', RACINE, 'archive', '--format=tar.gz', '--prefix=dis-leo-main/', '-o', ARCHIVE, 'HEAD']);
  assert.equal(r.status, 0, String(r.stderr));
  MAISON = join(TMP, 'maison');
  mkdirSync(join(MAISON, '.disleo'), { recursive: true });
  writeFileSync(join(MAISON, '.disleo', 'temoin.txt'), 'ne pas supprimer');
});
after(() => { if (TMP) rmSync(TMP, { recursive: true, force: true }); });

// Lance install.sh avec un environnement maîtrisé. En root (conteneurs de test), DISLEO_ROOT_OK=1 sauf si on teste ce cas.
function lancer(args = [], extra = {}, { root = process.getuid?.() === 0 } = {}) {
  const env = { PATH: process.env.PATH, HOME: MAISON, DISLEO_ARCHIVE: ARCHIVE, LANG: process.env.LANG || 'C.UTF-8', ...extra };
  if (root && !('DISLEO_ROOT_OK' in extra)) env.DISLEO_ROOT_OK = '1';
  for (const k of Object.keys(env)) if (env[k] === undefined) delete env[k];
  const r = spawnSync('sh', [SCRIPT, ...args], { env, encoding: 'utf8', timeout: 60000 });
  return { code: r.status, sortie: (r.stdout || '') + (r.stderr || '') };
}
const dossiers = nom => ({ DISLEO_DOSSIER: join(TMP, nom, 'share'), DISLEO_BIN: join(TMP, nom, 'bin') });
const leoVersion = (bin, extra = {}) => spawnSync(join(bin, 'leo'), ['version'], { env: { ...process.env, HOME: MAISON, ...extra }, encoding: 'utf8' });

test('install.sh : installe, « leo version » marche, puis désinstalle en gardant ~/.disleo', { skip: sauter }, () => {
  const d = dossiers('normal');
  let r = lancer([], d);
  assert.equal(r.code, 0, r.sortie);
  assert.match(r.sortie, new RegExp(`Dis Léo ${VERSION.replace(/\./g, '\\.')} est installé`));
  assert.equal(leoVersion(d.DISLEO_BIN).stdout.trim().split('\n')[0], `Dis Léo ${VERSION}`);
  // Mise à jour : relancer remplace l'app, sans laisser de dossier provisoire.
  r = lancer([], d);
  assert.equal(r.code, 0, r.sortie);
  assert.deepEqual(readdirSync(join(d.DISLEO_DOSSIER, 'disleo')), ['app']);
  r = lancer(['--desinstaller'], d);
  assert.equal(r.code, 0, r.sortie);
  assert.ok(!existsSync(join(d.DISLEO_DOSSIER, 'disleo')), 'le dossier disleo doit être retiré');
  assert.ok(!existsSync(join(d.DISLEO_BIN, 'leo')), 'la commande leo doit être retirée');
  assert.equal(readFileSync(join(MAISON, '.disleo', 'temoin.txt'), 'utf8'), 'ne pas supprimer');
});

test('install.sh : si la mise en place échoue, l’ancienne version est remise (rien n’est perdu)', { skip: sauter }, () => {
  const d = dossiers('mv-echec');
  assert.equal(lancer([], d).code, 0);
  const app = join(d.DISLEO_DOSSIER, 'disleo', 'app');
  writeFileSync(join(app, 'MARQUE-ANCIENNE'), 'ancienne');
  // Un faux « mv » qui échoue au moment de mettre la nouvelle version en place.
  const faux = join(TMP, 'faux-mv');
  mkdirSync(faux, { recursive: true });
  writeFileSync(join(faux, 'mv'), '#!/bin/sh\ncase "$*" in *.app-nouveau-*) exit 1 ;; esac\nexec /bin/mv "$@"\n');
  chmodSync(join(faux, 'mv'), 0o755);
  const r = lancer([], { ...d, PATH: faux + delimiter + process.env.PATH });
  assert.notEqual(r.code, 0);
  assert.match(r.sortie, /Je n'ai pas pu mettre la nouvelle version en place/);
  assert.match(r.sortie, /l'ancienne version de Léo est remise en place/);
  assert.equal(readFileSync(join(app, 'MARQUE-ANCIENNE'), 'utf8'), 'ancienne');
  assert.deepEqual(readdirSync(join(d.DISLEO_DOSSIER, 'disleo')), ['app'], 'aucun reste provisoire');
  assert.equal(leoVersion(d.DISLEO_BIN).stdout.trim().split('\n')[0], `Dis Léo ${VERSION}`);
});

test('install.sh : les restes d’une installation coupée sont nettoyés (l’ancienne version remise si l’app manque)', { skip: sauter }, () => {
  const d = dossiers('restes');
  assert.equal(lancer([], d).code, 0);
  const dl = join(d.DISLEO_DOSSIER, 'disleo');
  mkdirSync(join(dl, '.app-nouveau-abc123', 'app'), { recursive: true });
  mkdirSync(join(dl, '.app-ancien-def456'));
  spawnSync('mv', [join(dl, 'app'), join(dl, '.app-ancien-def456', 'app')]);
  const r = lancer(['--desinstaller'], d);
  assert.equal(r.code, 0, r.sortie);
  assert.match(r.sortie, /remis en place/);
  assert.ok(!existsSync(dl), 'tout est retiré, restes compris');
});

test('install.sh : chemins refusés (lien symbolique, racine, chemin relatif, ..) — rien n’est touché', { skip: sauter }, () => {
  const d = dossiers('refus');
  // …/disleo est un lien symbolique vers un autre dossier : ni installation, ni désinstallation.
  const ailleurs = join(TMP, 'refus', 'ailleurs');
  mkdirSync(join(ailleurs, 'app'), { recursive: true });
  writeFileSync(join(ailleurs, 'app', 'precieux.txt'), 'à garder');
  mkdirSync(d.DISLEO_DOSSIER, { recursive: true });
  symlinkSync(ailleurs, join(d.DISLEO_DOSSIER, 'disleo'));
  for (const args of [[], ['--desinstaller']]) {
    const r = lancer(args, d);
    assert.equal(r.code, 1, r.sortie);
    assert.match(r.sortie, /lien symbolique/);
  }
  assert.equal(readFileSync(join(ailleurs, 'app', 'precieux.txt'), 'utf8'), 'à garder');
  assert.deepEqual(readdirSync(ailleurs), ['app']);
  // Autres chemins refusés, avec un message juste.
  const cas = [
    [{ DISLEO_DOSSIER: '/' }, /racine du disque/],
    [{ DISLEO_DOSSIER: 'relatif/share' }, /chemin complet/],
    [{ DISLEO_BIN: '~/bin' }, /DISLEO_BIN\) doit être un chemin complet/],
    [{ DISLEO_DOSSIER: `${TMP}/refus/x/../share2` }, /Chemin inattendu/], // (join() retirerait le « .. »)
  ];
  for (const [extra, motif] of cas) {
    const r = lancer([], { ...d, ...extra });
    assert.equal(r.code, 1, r.sortie);
    assert.match(r.sortie, motif);
  }
  assert.ok(!existsSync(join(TMP, 'refus', 'share2')));
});

test('install.sh : lancé en root, s’arrête sauf DISLEO_ROOT_OK=1', { skip: sauter }, () => {
  const d = dossiers('root');
  // Un faux « id » qui répond 0 (root), pour tester sans être root.
  const faux = join(TMP, 'faux-id');
  mkdirSync(faux, { recursive: true });
  writeFileSync(join(faux, 'id'), '#!/bin/sh\necho 0\n');
  chmodSync(join(faux, 'id'), 0o755);
  const PATH = faux + delimiter + process.env.PATH;
  let r = lancer([], { ...d, PATH }, { root: false });
  assert.equal(r.code, 1, r.sortie);
  assert.match(r.sortie, /root/);
  assert.ok(!existsSync(d.DISLEO_DOSSIER), 'rien n’est installé');
  r = lancer([], { ...d, PATH, DISLEO_ROOT_OK: '1' });
  assert.equal(r.code, 0, r.sortie);
});

test('install.sh : une autre commande « leo » (même avec la marque ailleurs que ligne 2) n’est jamais remplacée ni supprimée', { skip: sauter }, () => {
  const d = dossiers('autre-leo');
  mkdirSync(d.DISLEO_BIN, { recursive: true });
  const etrangere = '#!/bin/sh\necho autre\n# disleo-lanceur : commande « leo » de Dis Léo, créée par install.sh (retirée par install.sh --desinstaller).\n';
  writeFileSync(join(d.DISLEO_BIN, 'leo'), etrangere);
  let r = lancer([], d);
  assert.equal(r.code, 0, r.sortie);
  assert.match(r.sortie, /Une autre commande « leo » existe déjà/);
  r = lancer(['--desinstaller'], d);
  assert.equal(r.code, 0, r.sortie);
  assert.equal(readFileSync(join(d.DISLEO_BIN, 'leo'), 'utf8'), etrangere);
  assert.deepEqual(readdirSync(d.DISLEO_BIN), ['leo'], 'aucun fichier provisoire laissé');
});
