// Lancer un programme sans passer par le shell.
// Sous Windows, npx, npm, claude, codex, gemini… sont des fichiers .cmd : il faut cmd.exe pour les lancer.
// Avant, on mettait « shell: true » : cmd.exe lisait alors & | > < ^ % " dans les arguments
// (ex. une adresse « https://x.com/a&calc » lançait la calculatrice). Ici on trouve le vrai fichier
// et, pour un .cmd ou .bat, on échappe chaque caractère spécial comme le fait la bibliothèque cross-spawn.
import { spawn, execFile } from 'node:child_process';
import { existsSync } from 'node:fs';
import { win32 } from 'node:path';

const SPECIAUX = /([()\][%!^"`<>&|;, *?])/g;

// Lit une variable d'environnement sans tenir compte des majuscules (PATH, Path, ComSpec…).
function variable(env, nom) {
  const cle = Object.keys(env || {}).find(k => k.toUpperCase() === nom);
  return cle ? env[cle] : undefined;
}

// Trouve le vrai fichier d'une commande sous Windows (ex. « npx » → C:\nodejs\npx.cmd).
export function trouver(cmd, { env = process.env, plateforme = process.platform, existe = existsSync, cwd } = {}) {
  if (plateforme !== 'win32' || !cmd) return cmd;
  const exts = (variable(env, 'PATHEXT') || '.COM;.EXE;.BAT;.CMD').split(';').map(e => e.trim()).filter(Boolean);
  const ext = win32.extname(cmd).toLowerCase();
  const aExt = exts.some(e => e.toLowerCase() === ext);
  const essais = base => aExt ? [base] : [...exts.map(e => base + e), base];
  const verifier = base => essais(base).find(f => { try { return existe(f); } catch { return false; } });
  // Un chemin relatif se lit depuis le dossier de travail du programme, pas celui de Léo.
  if (/[\\/]/.test(cmd)) { const chemin = cwd && !win32.isAbsolute(cmd) ? win32.resolve(cwd, cmd) : cmd; return verifier(chemin) || cmd; }
  const dossiers = (variable(env, 'PATH') || '').split(';').map(d => d.trim().replace(/^"|"$/g, '')).filter(Boolean);
  for (const d of dossiers) {
    const f = verifier(win32.join(d, cmd));
    if (f) return f;
  }
  return cmd;
}

// Échappe le nom du programme pour cmd.exe.
function echapperCommande(cmd) {
  return cmd.replace(SPECIAUX, '^$1');
}

// Échappe un argument pour cmd.exe (même méthode que cross-spawn 7.0.5+).
// cmd.exe coupe la ligne à un retour à la ligne : on les remplace par une espace.
function echapperArgument(arg, double) {
  arg = String(arg).replace(/[\r\n]+/g, ' ').replace(/\0/g, '');
  arg = arg.replace(/(\\*)"/g, '$1$1\\"').replace(/(\\*)$/, '$1$1');
  arg = '"' + arg + '"';
  arg = arg.replace(SPECIAUX, '^$1');
  if (double) arg = arg.replace(SPECIAUX, '^$1');
  return arg;
}

// Prépare { cmd, args, options } pour spawn ou execFile, toujours sans shell.
export function preparer(cmd, args = [], options = {}, { plateforme = process.platform, env = options.env || process.env, existe = existsSync } = {}) {
  const { shell, ...reste } = options;
  if (plateforme !== 'win32') return { cmd, args, options: { ...reste, shell: false } };
  const vrai = trouver(cmd, { env, plateforme, existe, cwd: options.cwd });
  if (/\.(cmd|bat)$/i.test(vrai)) {
    // Un .cmd (npx, npm, claude…) relit ses arguments une 2e fois avec %* : on échappe deux fois,
    // sinon un " dans un argument laisse passer & calc (faille dite « BatBadBut »).
    const double = true;
    const ligne = [echapperCommande(win32.normalize(vrai)), ...args.map(a => echapperArgument(a, double))].join(' ');
    return {
      // cmd.exe pris dans l'environnement de Léo, jamais dans celui fourni par un serveur MCP.
      cmd: variable(process.env, 'COMSPEC') || win32.join(variable(process.env, 'SYSTEMROOT') || 'C:\\Windows', 'System32', 'cmd.exe'),
      args: ['/d', '/s', '/c', '"' + ligne + '"'],
      options: { ...reste, shell: false, windowsVerbatimArguments: true },
    };
  }
  return { cmd: vrai, args, options: { ...reste, shell: false } };
}

// Raccourcis : même usage que spawn et execFile.
export function lancerSansShell(cmd, args = [], options = {}) {
  const p = preparer(cmd, args, options);
  return spawn(p.cmd, p.args, p.options);
}

export function executerSansShell(cmd, args = [], options = {}, rappel) {
  const p = preparer(cmd, args, options);
  return execFile(p.cmd, p.args, p.options, rappel);
}
