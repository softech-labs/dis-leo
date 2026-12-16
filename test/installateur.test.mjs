// Garde-fous sur les scripts de l'installateur Windows (lecture seule : rien n'est lancé).
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync, readdirSync } from 'node:fs';
import { join, dirname } from 'node:path';
import { fileURLToPath } from 'node:url';

const DOSSIER = join(dirname(dirname(fileURLToPath(import.meta.url))), 'installateur');
const brut = nom => readFileSync(join(DOSSIER, nom));
const lire = nom => brut(nom).toString('utf8').replace(/^﻿/, '');
// Le code sans les commentaires « # … » de fin de ligne (assez simple pour nos scripts).
const code = texte => texte.split(/\r?\n/).map(l => l.replace(/(^|\s)#.*$/, '')).join('\n');
const SCRIPTS = readdirSync(DOSSIER).filter(f => /\.(ps1|cmd)$/i.test(f));
const INSTALLER = lire('installer.ps1');

test('installer.ps1 : n’exécute jamais du texte téléchargé (pas d’Invoke-Expression, iex, ScriptBlock::Create)', () => {
  assert.doesNotMatch(INSTALLER, /Invoke-Expression/i);
  assert.doesNotMatch(INSTALLER, /(^|[\s|;(])iex(\s|$|\()/im);
  assert.doesNotMatch(INSTALLER, /\[scriptblock\]::Create/i);
});

test('installer.ps1 : vérifie l’empreinte SHA-256 de Node avant de le décompresser', () => {
  const c = code(INSTALLER);
  assert.match(c, /\/SHASUMS256\.txt/);
  assert.match(c, /Get-FileHash\s+\$zip\s+-Algorithm\s+SHA256/i);
  const verif = c.search(/Get-FileHash/i), decompresse = c.search(/Expand-Archive/i);
  assert.ok(verif > 0 && decompresse > verif, 'Expand-Archive doit venir après la vérification');
  // Empreinte introuvable ou différente : le zip est supprimé puis l'installation s'arrête.
  assert.match(c, /if \(-not \$attendu\) \{\s*Remove-Item \$zip[^\n]*\n\s*throw/);
  assert.match(c, /if \(\$obtenu -ne \$attendu\) \{\s*Remove-Item \$zip[^\n]*\n\s*throw/);
  assert.match(c, /SecurityProtocolType\]::Tls12/);
});

test('installer.ps1 : ne contacte que nodejs.org, en https', () => {
  const adresses = [...INSTALLER.matchAll(/[a-z][a-z0-9+.-]*:\/\/[^\s'"`)]+/gi)].map(m => m[0]);
  assert.ok(adresses.length > 0);
  for (const a of adresses) assert.match(a, /^https:\/\/nodejs\.org\//, `adresse inattendue : ${a}`);
});

test('scripts de l’installateur : aucun chemin personnel', () => {
  for (const f of SCRIPTS) {
    const t = lire(f);
    assert.doesNotMatch(t, /[a-z]:\\(Users|Documents and Settings)\\/i, f);
    assert.doesNotMatch(t, /(^|[\s'"])\/(home|Users)\//m, f);
  }
});

test('désinstallation silencieuse : ne supprime jamais les données de Léo', () => {
  const c = code(lire('desinstaller.ps1'));
  assert.match(c, /param\(\[switch\]\$Silencieux\)/);
  assert.match(c, /if \(\$donnees -and -not \$Silencieux\)/);
  // La seule suppression des données est dans ce bloc, après la question « Garder ? ».
  assert.equal((c.match(/Remove-Item \$d\b/g) || []).length, 1);
  assert.ok(c.indexOf('Remove-Item $d ') > c.indexOf('if ($donnees -and -not $Silencieux)'));
});

test('scripts .ps1 avec accents : enregistrés avec BOM (sinon Windows PowerShell 5.1 abîme les accents)', () => {
  for (const f of SCRIPTS.filter(n => n.endsWith('.ps1'))) {
    const b = brut(f);
    if (b.some(x => x > 0x7f)) assert.deepEqual([...b.subarray(0, 3)], [0xef, 0xbb, 0xbf], f);
  }
});

// ---------- Commandes d'installation en une ligne : install.ps1 (Windows) et install.sh (macOS, Linux) ----------
const RACINE = dirname(DOSSIER);
const brutRacine = nom => readFileSync(join(RACINE, nom));
const lireRacine = nom => brutRacine(nom).toString('utf8').replace(/^﻿/, '');
const PS1 = lireRacine('install.ps1');
const SH = lireRacine('install.sh');
const adresses = texte => [...texte.matchAll(/[a-z][a-z0-9+.-]*:\/\/[^\s'"`)<>\]]+/gi)].map(m => m[0]);
const HOTES_GITHUB = /^https:\/\/(raw\.githubusercontent\.com|codeload\.github\.com|github\.com)\//;

test('install.ps1 : marche collé dans PowerShell via iex (ASCII pur, pas de param(), tout dans un bloc)', () => {
  const b = brutRacine('install.ps1');
  assert.ok(!b.some(x => x > 0x7f), 'install.ps1 doit rester en ASCII pur (accents fabriqués avec [char])');
  const c = code(PS1);
  assert.doesNotMatch(c, /^\s*param\s*\(/im);
  assert.match(c, /^& \{\r?$/m, 'le script tient dans un bloc & { … } : rien ne fuit dans la session de l’utilisateur');
  assert.match(c, /\$env:DISLEO_ARCHIVE/);
  assert.match(c, /\$env:DISLEO_DOSSIER/);
});

test('install.ps1 : n’exécute jamais de texte téléchargé et ne ferme jamais la fenêtre (pas d’iex, pas d’exit)', () => {
  const c = code(PS1);
  assert.doesNotMatch(c, /Invoke-Expression/i);
  assert.doesNotMatch(c, /(^|[\s|;(])iex(\s|$|\()/im);
  assert.doesNotMatch(c, /\[scriptblock\]::Create/i);
  assert.doesNotMatch(c, /Invoke-Command|Start-Job/i);
  assert.doesNotMatch(c, /\bexit\b/i);
  assert.doesNotMatch(c, /RunAs|-Verb\b/i, 'pas d’élévation administrateur');
  // Le seul programme lancé : l'installateur du zip, par PowerShell sans profil.
  assert.match(c, /'-NoProfile', '-ExecutionPolicy', 'Bypass', '-File', \(Join-Path \$source 'installateur\\installer\.ps1'\), '-Source', \$source/);
  assert.match(c, /SecurityProtocolType\]::Tls12/);
  // Le dossier temporaire est unique et toujours nettoyé.
  assert.match(c, /\[guid\]::NewGuid\(\)/);
  assert.match(c, /finally \{\s*if \(\$tmp -and \(Test-Path -LiteralPath \$tmp\)\) \{ Remove-Item -LiteralPath \$tmp -Recurse/);
});

test('install.ps1 : DISLEO_SANS_LANCEMENT (tests) coupe raccourcis, démarrage, lancement et fenêtres', () => {
  assert.match(code(PS1), /if \(\$env:DISLEO_SANS_LANCEMENT -eq '1'\) \{ \$arguments \+= @\('-SansRaccourcis', '-SansDemarrage', '-SansLancer', '-Silencieux'\) \}/);
  assert.match(PS1, /RESERVEES AUX TESTS/);
});

test('install.sh : POSIX, set -eu, tout dans des fonctions appelées à la fin', () => {
  assert.match(SH, /^#!\/bin\/sh\n/);
  assert.ok(!brutRacine('install.sh').includes(0x0d), 'install.sh : fins de ligne LF');
  const c = code(SH);
  assert.match(c, /^set -eu$/m);
  assert.match(c.trimEnd(), /\nprincipal "\$@"$/);
  assert.doesNotMatch(c, /\b(sudo|eval)\b/);
  assert.doesNotMatch(c, /\bsource\b|^\s*\.\s/m, 'pas de script chargé avec « . » ou source');
  const sansMessages = c.split('\n').filter(l => !/^\s*dire /.test(l)).join('\n');
  assert.doesNotMatch(sansMessages, /\|\s*(ba|z|da)?sh\b/, 'pas de « | sh » dans le script lui-même (hors messages)');
  assert.doesNotMatch(c, /\[\[|(^|[\s;])(function|local)\s/m, 'pas de bashismes');
  // Node n'est pas installé par le script : il demande de le faire.
  assert.match(c, /-ge 22/);
  assert.match(c, /Installe Node 22 ou plus depuis nodejs\.org/);
  // Nettoyage du temporaire.
  assert.match(c, /mktemp -d/);
  assert.match(c, /trap nettoyer EXIT/);
});

test('install.sh : garde-fou avant chaque suppression, jamais ~/.disleo, pas de démarrage automatique', () => {
  const c = code(SH);
  // Le garde-fou n'accepte qu'un chemin complet qui finit par /disleo/app, sans // ni . ni ..
  assert.match(c, /garde\(\) \{\s*case \$1 in\s*\/\*\/disleo\/app\) ;;/);
  assert.match(c, /\*\/\/\* \| \*\/\.\/\* \| \*\/\.\.\/\*\) echec/);
  // Chaque fonction qui supprime l'app appelle le garde-fou avant.
  for (const fn of ['installer', 'desinstaller']) {
    const corps = c.slice(c.indexOf(`\n${fn}() {`), c.indexOf('\n}', c.indexOf(`\n${fn}() {`)));
    const rm = corps.indexOf('rm -rf -- "$APP"');
    assert.ok(rm > 0, `${fn} : suppression de l'app introuvable`);
    assert.ok(corps.indexOf('garde "$APP"') > 0 && corps.indexOf('garde "$APP"') < rm, `${fn} : garde-fou avant rm`);
  }
  // Les seules suppressions : l'app, le temporaire, la copie en cours, la commande « leo » à nous.
  const rms = [...c.matchAll(/\brm -[a-z]+ -- "([^"]+)"/g)].map(m => m[1]).sort();
  assert.deepEqual([...new Set(rms)], ['$APP', '$LANCEUR', '$NOUVEAU', '$TMP', '$provisoire'].sort());
  assert.match(c, /rm -f -- "\$LANCEUR"/);
  assert.ok(c.indexOf('if est_notre_lanceur "$LANCEUR"; then\n    rm -f -- "$LANCEUR"') > 0, 'on ne retire que notre commande « leo »');
  // ~/.disleo n'apparaît que dans des messages.
  for (const ligne of c.split('\n').filter(l => l.includes('.disleo'))) assert.match(ligne, /^\s*dire /, ligne);
  assert.doesNotMatch(c, /crontab|systemctl|launchctl|autostart|LaunchAgents/i);
  assert.doesNotMatch(c, />>?\s*"?(\$HOME|~)\/\.(profile|bashrc|zshrc|bash_profile)/, 'ne modifie pas les fichiers du shell');
  assert.match(c, /--desinstaller/);
});

test('Dépôt GitHub : une seule constante par script, la même partout (scripts et README)', () => {
  const ps = [...code(PS1).matchAll(/^\s*\$Depot = '([^']+)'\r?$/gm)].map(m => m[1]);
  const sh = [...code(SH).matchAll(/^DEPOT="([^"]+)"$/gm)].map(m => m[1]);
  assert.equal(ps.length, 1, 'install.ps1 : une seule constante $Depot');
  assert.equal(sh.length, 1, 'install.sh : une seule constante DEPOT');
  const depot = ps[0];
  assert.match(depot, /^[A-Za-z0-9-]+\/[A-Za-z0-9._-]+$/);
  assert.equal(sh[0], depot, 'install.sh et install.ps1 doivent viser le même dépôt');
  // Dans le code, les adresses GitHub passent par la constante (aucun dépôt écrit en dur).
  for (const a of adresses(code(PS1))) assert.match(a, /\/\$Depot\//, `install.ps1 : ${a}`);
  for (const a of adresses(code(SH))) assert.match(a, /\/\$DEPOT\//, `install.sh : ${a}`);
  // Partout ailleurs (commentaires, README), le dépôt écrit est celui de la constante.
  for (const [nom, texte] of [['install.ps1', PS1], ['install.sh', SH], ['README.md', lireRacine('README.md')], ['README.en.md', lireRacine('README.en.md')]]) {
    const vus = [...texte.matchAll(/https:\/\/(?:raw\.githubusercontent\.com|codeload\.github\.com|github\.com)\/([^/\s]+\/[^/\s]+)\//g)].map(m => m[1]).filter(d => !d.startsWith('$'));
    assert.ok(vus.length > 0 || nom.endsWith('.ps1') || nom.endsWith('.sh'), `${nom} : dépôt introuvable`);
    for (const d of vus) assert.equal(d, depot, `${nom} : dépôt « ${d} » au lieu de « ${depot} »`);
  }
});

test('README : section Installer avec les deux commandes, la désinstallation et la note « à retirer »', () => {
  const depot = PS1.match(/\$Depot = '([^']+)'/)[1];
  for (const nom of ['README.md', 'README.en.md']) {
    const t = lireRacine(nom);
    assert.ok(t.includes(`irm https://raw.githubusercontent.com/${depot}/main/install.ps1 | iex`), `${nom} : commande Windows`);
    assert.ok(t.includes(`curl -fsSL https://raw.githubusercontent.com/${depot}/main/install.sh | sh\n`), `${nom} : commande macOS/Linux`);
    assert.ok(t.includes(`curl -fsSL https://raw.githubusercontent.com/${depot}/main/install.sh | sh -s -- --desinstaller`), `${nom} : désinstallation`);
    assert.match(t, /\]\(install\.ps1\)/); assert.match(t, /\]\(install\.sh\)/);
    assert.match(t, /~\/\.disleo/);
    assert.match(t, /DisLeo-Setup\.exe/);
    // La section Installer vient avant le reste de la présentation.
    assert.ok(t.indexOf('irm https://') < t.indexOf('DisLeo-Setup.exe'), `${nom} : la commande d’abord`);
    if (depot.startsWith('ORGANISATION/')) assert.match(t, /<!-- A RETIRER/, `${nom} : note « dépôt bientôt public » à garder tant que ORGANISATION`);
  }
});

test('install.ps1 et install.sh : https seulement, vers GitHub seulement ; aucun chemin personnel', () => {
  for (const [nom, texte] of [['install.ps1', PS1], ['install.sh', SH]]) {
    const a = adresses(texte);
    assert.ok(a.length > 0, nom);
    for (const x of a) assert.match(x, HOTES_GITHUB, `${nom} : adresse inattendue ${x}`);
    assert.doesNotMatch(texte, /[a-z]:\\(Users|Documents and Settings)\\/i, nom);
    assert.doesNotMatch(texte, /(^|[\s'"])\/(home|Users)\//m, nom);
    assert.doesNotMatch(texte, /[\w.+-]+@[\w-]+\.[\w.]+/, `${nom} : pas d’adresse mail`);
  }
});

test('.gitattributes : install.sh en LF, install.ps1 en CRLF', () => {
  const g = lireRacine('.gitattributes');
  assert.match(g, /^\*\.sh text eol=lf$/m);
  assert.match(g, /^\*\.ps1 text eol=crlf$/m);
});
