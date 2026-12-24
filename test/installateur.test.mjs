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
  // Seule exception : demander à Léo, sur cette machine (127.0.0.1), s'il tourne déjà (pour l'arrêter avant une mise à jour).
  for (const a of adresses) if (a !== 'http://127.0.0.1:$port/') assert.match(a, /^https:\/\/nodejs\.org\//, `adresse inattendue : ${a}`);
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
  assert.match(c, /finally \{\s*if \(\$encodage\) \{[^\n]*\}\s*if \(\$tmp -and \(Test-Path -LiteralPath \$tmp\)\) \{ Remove-Item -LiteralPath \$tmp -Recurse/);
  // L'encodage de la console (changé par l'installateur enfant) est remis comme avant, même en cas d'erreur.
  assert.match(c, /\$encodage = \[Console\]::OutputEncoding/);
  assert.match(c, /finally \{\s*if \(\$encodage\) \{ try \{ \[Console\]::OutputEncoding = \$encodage \} catch \{\} \}/);
  // Le vrai message d'erreur du téléchargement est montré.
  assert.match(c, /catch \{ throw "Le t\$\{e\}l\$\{e\}chargement n'a pas march\$\{e\} \(\$\(\$_\.Exception\.Message\)\)\./);
  // Appel direct (& … @arguments) et code de sortie lu juste après.
  assert.match(c, /& \$powershell @arguments\r?\n\s*\$code = \$LASTEXITCODE/);
});

test('install.ps1 : DISLEO_SANS_LANCEMENT (tests) coupe raccourcis, démarrage, lancement et fenêtres', () => {
  assert.match(code(PS1), /if \(\$env:DISLEO_SANS_LANCEMENT -eq '1'\) \{ \$arguments \+= @\('-SansRaccourcis', '-SansDemarrage', '-SansLancer', '-Silencieux'\) \}/);
  assert.match(PS1, /RESERVEES AUX TESTS/);
});

// install.sh est essayé pour de vrai dans test/install-sh.test.mjs (installation, mise à jour, échec, chemins refusés, root…).
// Ici, seulement les invariants qui ne dépendent pas de la façon dont le code est écrit.
test('install.sh : POSIX, set -eu, tout dans des fonctions appelées à la fin, ni sudo ni eval', () => {
  assert.match(SH, /^#!\/bin\/sh\n/);
  assert.ok(!brutRacine('install.sh').includes(0x0d), 'install.sh : fins de ligne LF');
  const c = code(SH);
  assert.match(c, /^set -eu$/m);
  assert.match(c.trimEnd(), /\nprincipal "\$@"$/, 'un téléchargement coupé en route n’exécute rien à moitié');
  const horsMessages = c.split('\n').filter(l => !/^\s*(dire|echec) /.test(l) && !/\|\| echec "/.test(l)).join('\n');
  assert.doesNotMatch(horsMessages, /\b(sudo|eval)\b/);
  assert.doesNotMatch(c, /\bsource\b|^\s*\.\s/m, 'pas de script chargé avec « . » ou source');
  assert.doesNotMatch(horsMessages, /\|\s*(ba|z|da)?sh\b/, 'pas de « | sh » dans le script lui-même (hors messages)');
  assert.doesNotMatch(c, /\[\[|(^|[\s;])(function|local)\s/m, 'pas de bashismes');
});

test('install.sh : téléchargement en https seulement (curl et wget)', () => {
  const c = code(SH);
  for (const l of c.split('\n').filter(x => /^\s*curl\s/.test(x))) assert.match(l, /--proto '=https'/, l);
  for (const l of c.split('\n').filter(x => /^\s*wget\s/.test(x))) assert.match(l, /--https-only/, l);
  for (const a of adresses(c)) assert.match(a, HOTES_GITHUB, `adresse inattendue ${a}`);
});

test('install.sh : jamais ~/.disleo supprimé, ni démarrage automatique, ni fichier du shell modifié', () => {
  const c = code(SH);
  // ~/.disleo n'apparaît que dans des messages.
  for (const ligne of c.split('\n').filter(l => l.includes('.disleo'))) assert.match(ligne, /^\s*dire /, ligne);
  // Les seules suppressions : l'app, l'ancienne/nouvelle version provisoire, un reste, le temporaire, notre commande « leo ».
  const rms = [...c.matchAll(/\brm -[a-z]+ -- "([^"]+)"/g)].map(m => m[1]);
  assert.deepEqual([...new Set(rms)].sort(), ['$ANCIEN', '$APP', '$LANCEUR', '$NOUVEAU', '$TMP', '$provisoire', '$reste'].sort());
  assert.doesNotMatch(c, /\brm\s+(-[a-zA-Z]+\s+)*[^-\s"]/, 'rm toujours avec « -- » et un chemin entre guillemets');
  assert.doesNotMatch(c, /crontab|systemctl|launchctl|autostart|LaunchAgents/i);
  assert.doesNotMatch(c, />>?\s*"?(\$HOME|~)\/\.(profile|bashrc|zshrc|bash_profile)/, 'ne modifie pas les fichiers du shell');
});

// ---------- Garde-fous Windows : dossier d'installation borné (installer.ps1 et desinstaller.ps1) ----------
const DESINSTALLER = lire('desinstaller.ps1');
const GARDE = lire('garde-fous.ps1');
const GARDE_FOUS = ['CheminPlein', 'Test-DossierInterdit', 'Est-Lien', 'Supprimer-SansSuivre'];
const corpsFonction = (texte, nom) => {
  const debut = texte.indexOf(`function ${nom}(`);
  assert.ok(debut >= 0, `fonction ${nom} introuvable`);
  const fin = texte.indexOf('\n}', debut);
  return texte.slice(debut, fin + 2).replace(/\r/g, '');
};

test('Windows : installer.ps1 et desinstaller.ps1 chargent tous deux garde-fous.ps1 (un seul exemplaire des garde-fous)', () => {
  for (const nom of GARDE_FOUS) corpsFonction(code(GARDE), nom);   // les 4 fonctions sont dans garde-fous.ps1
  for (const [f, texte] of [['installer.ps1', INSTALLER], ['desinstaller.ps1', DESINSTALLER]]) {
    const c = code(texte);
    assert.match(c, /\$gardeFous = Join-Path \$PSScriptRoot 'garde-fous\.ps1'/, f);
    assert.match(c, /^\. \$gardeFous\r?$/m, `${f} : garde-fous.ps1 chargé avec « . »`);
    // Fichier absent : on s'arrête (code 1) avant de toucher à quoi que ce soit.
    assert.ok(c.indexOf('exit 1') < c.indexOf('. $gardeFous'), `${f} : arrêt si garde-fous.ps1 manque`);
    for (const nom of GARDE_FOUS) assert.ok(!c.includes(`function ${nom}(`), `${f} : ${nom} ne doit plus être recopiée`);
  }
  // installer.ps1 le copie à côté de desinstaller.ps1 ; fabriquer.ps1 l'embarque dans DisLeo-Setup.exe.
  assert.match(code(INSTALLER), /Copy-Item \(Join-Path \$PSScriptRoot 'desinstaller\.ps1'\), \$gardeFous \$Dossier/);
  const fab = code(lire('fabriquer.ps1'));
  assert.match(fab, /Join-Path \$PSScriptRoot 'garde-fous\.ps1'\) \$pkg/);
  const fichier = fab.match(/^(FILE\d+)="garde-fous\.ps1"\r?$/m);
  assert.ok(fichier, 'fabriquer.ps1 : garde-fous.ps1 dans [Strings] du fichier SED');
  assert.match(fab, new RegExp(`^%${fichier[1]}%=\\r?$`, 'm'), 'fabriquer.ps1 : garde-fous.ps1 dans [SourceFiles0]');
});

test('Windows : refuse la racine d’un disque, les dossiers personnels et système, et un dossier avec .disleo/.mandat', () => {
  const f = corpsFonction(code(GARDE), 'Test-DossierInterdit');
  assert.match(f, /if \(\$plein -eq \[IO\.Path\]::GetPathRoot\(\$plein\)\) \{ return "la racine d'un disque" \}/);
  for (const v of ['$env:USERPROFILE', '$env:LOCALAPPDATA', '$env:APPDATA', '$env:SystemRoot', '$env:windir']) assert.ok(f.includes(v), v);
  // Le dossier lui-même, ou un dossier qui les contient (C:\Users par exemple).
  assert.match(f, /\$plein -eq \$q -or \$q\.StartsWith\(\$plein \+ '\\', \[StringComparison\]::OrdinalIgnoreCase\)/);
  assert.match(f, /foreach \(\$d in @\('\.disleo', '\.mandat'\)\) \{ if \(Test-Path -LiteralPath \(Join-Path \$plein \$d\)\) \{ return/);
});

test('installer.ps1 : n’accepte qu’un dossier « DisLeo », neuf ou vide, ou qui contient déjà Léo (leo.vbs) — vérifié avant tout', () => {
  const c = code(INSTALLER);
  const f = corpsFonction(c, 'Test-DossierAccepte');
  assert.match(f, /\(Split-Path -Leaf \$plein\) -eq 'DisLeo'/);
  assert.match(f, /if \(-not \(Test-Path -LiteralPath \$plein\)\) \{ return \$true \}/);
  assert.match(f, /Join-Path \$plein 'leo\.vbs'/);
  assert.match(f, /-not \(Get-ChildItem -LiteralPath \$plein -Force \| Select-Object -First 1\)/);
  const debut = c.indexOf('\ntry {');
  const verif = c.indexOf('$Dossier = CheminPlein $Dossier', debut);
  assert.ok(verif > debut && verif < c.indexOf('Etape 1', debut), 'le dossier est vérifié avant toute étape');
  assert.match(c, /if \(\$interdit\) \{ throw/);
  assert.match(c, /if \(-not \(Test-DossierAccepte \$Dossier\)\) \{ throw/);
  assert.match(c, /if \(Est-Lien \$Dossier\) \{ throw/);
  // L'ancienne app est supprimée sans suivre de jonction, plus jamais avec Remove-Item -Recurse.
  assert.match(c, /Supprimer-SansSuivre \$vieux/);
  assert.doesNotMatch(c, /Remove-Item \$(app|vieux)/);
});

test('desinstaller.ps1 : exige leo.vbs ET app\\package.json, ne vise que « $Dossier\\* », ne suit pas les jonctions', () => {
  const c = code(DESINSTALLER);
  assert.match(c, /\$interdit -or\s*-not \(Test-Path -LiteralPath \(Join-Path \$Dossier 'leo\.vbs'\) -PathType Leaf\) -or\s*-not \(Test-Path -LiteralPath \(Join-Path \$Dossier 'app\\package\.json'\) -PathType Leaf\)\) \{\s*Avertir [^\n]*\n\s*exit 1/);
  assert.doesNotMatch(c, /-like "\$Dossier\*"/, 'motif sans « \\ » : viserait aussi un dossier voisin (DisLeo2…)');
  assert.match(c, /\$sous = \[Management\.Automation\.WildcardPattern\]::Escape\(\$Dossier\) \+ '\\\*'/);
  assert.match(c, /ExecutablePath -like \$sous -or \$_\.CommandLine -like "\*\$sous"/);
  // Démarrage, « Applications installées », raccourcis : retirés seulement s'ils visent ce dossier.
  assert.match(c, /if \(Vise-CeDossier \(\(Get-ItemProperty \$run -Name 'DisLeo'[^\n]*\)\.DisLeo\)\) \{ Remove-ItemProperty \$run -Name 'DisLeo' \}/);
  assert.match(c, /\$memeDossier = \(\(CheminPlein \$lieuInstalle\) -eq \$Dossier\)/);
  assert.match(c, /if \(\$memeDossier\) \{ Remove-Item \$cle -Recurse -Force \}/);
  assert.match(c, /\(Vise-CeDossier \(\$ws\.CreateShortcut\(\$lnk\)\.Arguments\)\)\) \{ Remove-Item -LiteralPath \$lnk -Force \}/);
  // Suppression : une jonction n'est jamais suivie ; s'il reste le dossier, message et code 1.
  assert.match(c, /if \(Est-Lien \$Dossier\) \{[^}]*\[IO\.Directory\]::Delete\(\$Dossier, \$false\)/);
  assert.match(c, /Supprimer-SansSuivre \$Dossier/);
  assert.doesNotMatch(c, /Remove-Item -LiteralPath \$Dossier -Recurse/);
  assert.match(c, /if \(Test-Path -LiteralPath \$Dossier\) \{\s*Avertir [^\n]*\n\s*exit 1\s*\}/);
  const s = corpsFonction(code(GARDE), 'Supprimer-SansSuivre');
  assert.ok(s.indexOf('ReparsePoint') < s.indexOf('Get-ChildItem'), 'le lien est repéré avant d’entrer dans le dossier');
});

test('installer.ps1 : -ArchiveNode (tests) passe la même vérification d’empreinte que le téléchargement', () => {
  const c = code(INSTALLER);
  assert.match(c, /if \(\$ArchiveNode\) \{ Copy-Item -LiteralPath \$ArchiveNode -Destination \$zip -Force \}\s*else \{ Invoke-WebRequest "\$base\/\$nom\.zip"/);
  // La copie arrive avant le téléchargement de SHASUMS256 et la comparaison : aucun chemin ne la saute.
  const copie = c.indexOf('Copy-Item -LiteralPath $ArchiveNode');
  assert.ok(copie > 0 && copie < c.indexOf('/SHASUMS256.txt') && copie < c.indexOf('Get-FileHash $zip'));
  assert.equal((c.match(/\$ArchiveNode/g) || []).length, 3, '$ArchiveNode : déclaré, testé, copié — rien d’autre');
  assert.doesNotMatch(c, /intact\.'/, 'on ne promet pas plus que « conforme à l’empreinte de nodejs.org »');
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

// ---------- La commande « leo » sous Windows : leo.cmd + PATH de l'utilisateur ----------
test('installer.ps1 : crée bin\\leo.cmd (chemins relatifs %~dp0, Node de Léo sinon celui du PC) et l’ajoute au PATH de l’utilisateur', () => {
  const c = code(INSTALLER);
  assert.match(c, /\$binLeo = Join-Path \$Dossier 'bin'/);
  assert.match(c, /%~dp0\.\.\\node\\node\.exe/, 'Node privé de Léo, relatif au script');
  assert.match(c, /%%~`\$PATH:I/, "repli : node.exe cherché dans le PATH seulement");
  assert.doesNotMatch(c, /LEO_NODE=node`"/, "jamais un node du dossier courant");
  assert.match(c, /%~dp0\.\.\\app\\bin\\leo\.mjs/, 'leo.mjs relatif au script');
  assert.match(c, /\[Text\.Encoding\]::ASCII/, 'leo.cmd en ASCII (cmd lit mal l’UTF-8)');
  assert.match(c, /Ajouter-CheminUtilisateur \$binLeo/);
});

test('PATH : seulement celui de l’utilisateur (HKCU), en gardant le type ExpandString, et retiré à la désinstallation', () => {
  const gf = code(lire('garde-fous.ps1'));
  assert.match(gf, /HKCU:\\Environment/);
  assert.match(gf, /'DoNotExpandEnvironmentNames'/, 'valeur brute lue : %USERPROFILE% reste tel quel');
  assert.match(gf, /-Type ExpandString/);
  for (const f of ['installer.ps1', 'desinstaller.ps1', 'garde-fous.ps1']) {
    const t = code(lire(f));
    assert.doesNotMatch(t, /HKLM:|'Machine'/, `${f} : jamais le PATH du système`);
    assert.doesNotMatch(t, /SetEnvironmentVariable\(\s*'Path'/i, `${f} : SetEnvironmentVariable('Path') casserait les %VARIABLES%`);
  }
  assert.match(code(DESINSTALLER), /Retirer-CheminUtilisateur \(Join-Path \$Dossier 'bin'\)/);
});

test('scripts PowerShell : aucune apostrophe typographique (’ ‘) — PowerShell les prend pour des guillemets', () => {
  for (const f of SCRIPTS.filter(f => f.endsWith('.ps1'))) assert.doesNotMatch(lire(f), /[\u2018\u2019\u201A\u201B]/, `${f} : apostrophe typographique`);
});

// ---------- Réinstaller pendant que Léo tourne : arrêter seulement Léo, puis remplacer ses fichiers ----------
test('installer.ps1 : arrête le Léo en cours avant de remplacer app, et seulement lui', () => {
  const c = code(INSTALLER);
  const fonction = c.slice(c.indexOf('function Est-Dans'), c.indexOf('Write-Host "  Dis L'));
  assert.ok(fonction.includes('function Arreter-Leo'), 'fonction Arreter-Leo présente');
  assert.doesNotMatch(c, /CommandLine -like/, 'plus de -like "*$app*" (ratait bin\\..\\app, le chemin de la commande leo)');
  // Liste fermée : Node privé de Léo, script lancé dans <Dossier>\app (chemin résolu), ou port + titre « Dis Léo ».
  assert.match(fonction, /Name='node\.exe'/);
  assert.doesNotMatch(fonction, /Name='(?!node\.exe')/, 'aucun autre programme visé');
  assert.match(fonction, /IsPathRooted\(\$c\)\) \{ return \$false \}; \$plein = \[IO\.Path\]::GetFullPath/, 'chemin résolu (bin\\..\\app, majuscules, /)');
  assert.match(fonction, /StartsWith\(\$dossier\.TrimEnd\('\\'\) \+ '\\', \[StringComparison\]::OrdinalIgnoreCase\)/, 'le chemin COMMENCE par le dossier + \\ : jamais un dossier voisin au nom proche');
  assert.match(fonction, /Est-Dans \$p\.ExecutablePath \(Join-Path \$dossier 'node'\)/);
  assert.match(fonction, /Est-Dans \(Script-DeNode \$p\.CommandLine\) \(Join-Path \$dossier 'app'\)/, 'seulement le script lancé, pas un dossier cité en argument');
  assert.match(fonction, /if \(\$ecoute\.Count -and -not \(Leo-SurLePort \$port\)\) \{ \$ecoute = @\(\) \}/, 'le port seul ne suffit pas : il faut le titre « Dis Léo »');
  assert.match(fonction, /\$ecoute -contains \$p\.ProcessId/, 'sur le port : seulement un node.exe');
  assert.ok(fonction.indexOf('Leo-SurLePort $port') < fonction.indexOf('Get-CimInstance'), 'la question au port (lente) avant la liste des programmes');
  assert.equal((fonction.match(/Stop-Process/g) || []).length, 1, 'un seul Stop-Process, sur la liste trouvée');
  assert.match(fonction, /foreach \(\$id in \$ids\) \{ Stop-Process -Id \$id/);
  assert.match(fonction, /Wait-Process -Id \$id -Timeout 10/, 'on attend que Léo soit vraiment fermé');
  assert.match(fonction, /http:\/\/127\.0\.0\.1:\$port\/[^\n]*<title>Dis L\(é\|Ã©\|&eacute;\)o<\/title>/, 'question posée sur la machine seulement, titre exact');
  // L'ancienne version est déplacée d'un coup (rien ne bouge si un fichier est ouvert), en réessayant ~10 s,
  // et gardée jusqu'à ce que la nouvelle soit copiée.
  const etape = c.slice(c.indexOf("Etape 2 '"), c.indexOf("Etape 3 '"));
  assert.ok(etape.indexOf('Arreter-Leo $Dossier') < etape.indexOf('[IO.Directory]::Move($app, $cible)'), 'Léo arrêté avant le remplacement');
  assert.match(etape, /\$essai -lt 20 -and -not \$vieux/);
  assert.match(etape, /L'ancienne version de Léo est restée intacte/);
  assert.ok(etape.indexOf('Copy-Item (Join-Path $Source') < etape.indexOf('Supprimer-SansSuivre $vieux'), 'ancienne version retirée seulement après la copie');
  assert.doesNotMatch(etape, /Remove-Item \$(app|vieux|cible)/, 'jamais Remove-Item -Recurse (une jonction serait suivie)');
  // En cas d'échec : l'ancienne version remise en place, puis Léo relancé (sauf -SansLancer).
  assert.match(c, /\n\$leoArrete = 0\n\$vieux = \$null\ntry \{\n/, '$leoArrete et $vieux initialisés avant le try');
  const secours = c.slice(c.lastIndexOf('\n} catch {\n'));
  assert.match(secours, /\[IO\.Directory\]::Move\(\$vieux, \$app\)/);
  assert.match(secours, /if \(\$leoArrete -and -not \$SansLancer -and/);
});

test('installer.ps1 : reconnaît le script de Léo, même lancé par bin\\..\\app, et rien d’autre (même découpage qu’en PowerShell)', async () => {
  const { win32 } = await import('node:path');
  const ligne = INSTALLER.split(/\r?\n/).find(l => l.includes('[regex]::Matches([string]$ligne, '));
  const motif = ligne.match(/\[regex\]::Matches\(\[string\]\$ligne, '([^']+)'\)/)[1];
  const scriptDeNode = l => { const m = [...l.matchAll(new RegExp(motif, 'g'))].map(x => x[1] ?? x[2]); return m.slice(1).find(a => !a.startsWith('-')) ?? null; };
  const D = 'C:\\Users\\Utilisateur\\AppData\\Local\\DisLeo';
  const dans = (ch, d) => !!ch && win32.resolve(ch).toLowerCase().startsWith(d.toLowerCase() + '\\');
  const leo = l => dans(scriptDeNode(l), D + '\\app');
  assert.ok(leo(`"C:\\Program Files\\nodejs\\node.exe"  "${D}\\bin\\..\\app\\bin\\leo.mjs" tableau`), 'commande leo');
  assert.ok(leo(`"C:\\Program Files\\nodejs\\node.exe" "${D.toLowerCase()}\\app\\bin\\leo.mjs" tableau`), 'raccourci, casse différente');
  assert.ok(!leo(`node "C:\\Users\\Utilisateur\\AppData\\Local\\DisLeo-copie\\app\\bin\\leo.mjs"`), 'dossier voisin au nom proche');
  assert.ok(!leo(`node C:\\outils\\x.js --log "${D}\\app\\journal.txt"`), 'dossier seulement cité en argument');
  assert.ok(!leo(`node "${D}\\app\\.\\..\\..\\Autre\\x.js"`), 'chemin qui sort du dossier');
  assert.ok(!leo(`node "C:\\Users\\Utilisateur\\Documents\\projet\\serveur.js"`), 'autre programme');
});
