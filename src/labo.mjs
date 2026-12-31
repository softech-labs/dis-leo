// Le labo : une copie du projet dans un dossier temporaire, où Léo lance les VRAIS tests et lit la vraie sortie.
//  - tes vrais dossiers ne bougent pas : l'équipe écrit et essaie dans la copie, sans tes fichiers de clés (.env…) ni tes variables secrètes ;
//  - rien n'est téléchargé : les outils de test tournent en mode hors ligne, et le chemin habituel vers internet (le proxy) est fermé.
//    Ce n'est pas une prison : un programme qui voudrait vraiment sortir le pourrait. C'est pour ça que Léo demande ton oui avant, et que le
//    code écrit par une IA est relu par des règles fixes (verifierCode) avant d'être lancé ;
//  - « ça marche » n'est dit que si des tests ont été comptés et qu'aucun n'a raté. Le reste a son propre mot : aucun test, pas lancés, trop long.
import { existsSync, readFileSync, readdirSync, lstatSync, realpathSync, mkdirSync, symlinkSync, unlinkSync } from 'node:fs';
import { copyFile, mkdir, rm, mkdtemp, lstat, readdir, cp } from 'node:fs/promises';
import { join, dirname, basename, relative, sep, isAbsolute, extname } from 'node:path';
import { tmpdir, homedir } from 'node:os';
import { execFile } from 'node:child_process';
import { lancerSansShell, executerSansShell } from './lancer.mjs';
import { CORBEILLES } from './corbeille.mjs';
import { dossierInterdit } from './garde-fous.mjs';
import { RISQUES } from './modules/atelier.mjs';

const WIN = process.platform === 'win32';
const lire = (d, f) => { try { return readFileSync(join(d, f), 'utf8'); } catch { return ''; } };
const noms = d => { try { return readdirSync(d); } catch { return []; } };
export const sansCouleur = t => String(t || '').replace(/\x1b\[[0-9;?]*[ -/]*[@-~]/g, '').replace(/\r\n?/g, '\n');

// ---------- 1. Quels sont les tests de ce projet ? ----------
// Les règles viennent d'outils libres qui font ça depuis longtemps (testx, Projectile) : un fichier → une commande.
const FACTICE = /no test specified/i; // ce que « npm init » écrit quand il n'y a pas de tests
const EST_TEST = /(?:^|[\\/])(?:tests?|__tests__|spec)[\\/].*\.(?:[cm]?[jt]sx?|py|php|rb|java|kt|go|rs|cs|dart)$|(?:^|[\\/])test_[^\\/]*\.py$|_test\.(?:py|go|dart)$|[.-](?:test|spec)\.[cm]?[jt]sx?$|Tests?\.(?:java|kt|cs|php)$|_spec\.rb$/i;
export const estTest = f => EST_TEST.test(f);
const python = d => {
  for (const v of ['.venv', 'venv', 'env']) { const p = join(d, v, ...(WIN ? ['Scripts', 'python.exe'] : ['bin', 'python'])); if (existsSync(p)) return p; }
  return WIN ? 'python' : 'python3';
};
// → { id, nom, cmd, args, texte (ce que la personne lit), minutes, manque? (les outils du projet ne sont pas installés) } ou null.
// vrai : le vrai dossier du projet (là où sont node_modules et .venv) ; d : la copie.
export function commandeDeTest(d, vrai = d) {
  const n = noms(d), a = f => n.includes(f), c = (id, nom, cmd, args, plus = {}) => ({ id, nom, cmd, args, texte: [basename(cmd).replace(/\.exe$/i, ''), ...args].join(' '), minutes: 2, ...plus });
  if (a('package.json')) {
    let p = {}; try { p = JSON.parse(lire(d, 'package.json')); } catch { /* abîmé */ }
    const script = String(p.scripts?.test || ''), g = a('pnpm-lock.yaml') ? 'pnpm' : a('yarn.lock') ? 'yarn' : a('bun.lock') || a('bun.lockb') ? 'bun' : 'npm';
    const outils = Object.keys({ ...p.dependencies, ...p.devDependencies }).length > 0 && !existsSync(join(vrai, 'node_modules')) && !a('.pnp.cjs');
    const manque = outils ? `Les outils de ce projet ne sont pas installés. Dans un terminal, dans le dossier du projet : ${g} install` : null;
    if (script && !FACTICE.test(script)) return c('node', 'JavaScript', g, g === 'bun' ? ['run', 'test'] : ['test'], { manque });
    if (chercherTests(d, /[.-](?:test|spec)\.[cm]?js$|[\\/]tests?[\\/].*\.[cm]?js$/i)) return c('node', 'JavaScript', 'node', ['--test'], { manque });
    // un package.json sans test peut accompagner un autre langage : on continue
  }
  if (a('manage.py')) return c('python', 'Python (Django)', python(vrai), ['manage.py', 'test', '--noinput']);
  if (a('pyproject.toml') || a('requirements.txt') || a('setup.py') || a('pytest.ini') || a('tox.ini') || a('conftest.py') || chercherTests(d, /(?:^|[\\/])test_[^\\/]*\.py$|_test\.py$/)) {
    const pytest = a('pytest.ini') || a('conftest.py') || /pytest/i.test(['pyproject.toml', 'setup.cfg', 'tox.ini', 'requirements.txt', 'requirements-dev.txt', 'dev-requirements.txt'].map(f => lire(d, f)).join('\n')) || chercherTests(d, /\.py$/, /^\s*(?:import|from) pytest\b/m);
    return pytest ? c('python', 'Python', python(vrai), ['-m', 'pytest', '-q', '-p', 'no:cacheprovider']) : c('python', 'Python', python(vrai), ['-m', 'unittest', 'discover', ...(a('tests') && !existsSync(join(d, 'tests', '__init__.py')) ? ['-s', 'tests'] : [])]);
  }
  // mvnw et gradlew vont chercher leur outil sur internet la première fois : s'il n'est pas déjà là, on le dit au lieu de lancer.
  const chez = (win, unix, ...d) => (a(WIN ? win : unix) && !existsSync(join(homedir(), ...d)) ? 'Les outils de ce projet ne sont pas encore sur ce PC. Lance ses tests une fois toi-même, dans un terminal, pour les télécharger' : null);
  const local = (unix, win) => (WIN ? a(win) ? join(d, win) : null : a(unix) ? join(d, unix) : null);
  if (a('pom.xml')) return c('java', 'Java (Maven)', local('mvnw', 'mvnw.cmd') || 'mvn', ['-o', '-B', 'test'], { minutes: 5, manque: chez('mvnw.cmd', 'mvnw', '.m2', 'wrapper', 'dists') });
  if (a('build.gradle') || a('build.gradle.kts')) return c('java', 'Java (Gradle)', local('gradlew', 'gradlew.bat') || 'gradle', ['--offline', '--no-daemon', 'test'], { minutes: 5, manque: chez('gradlew.bat', 'gradlew', '.gradle', 'wrapper', 'dists') });
  if (a('go.mod')) return c('go', 'Go', 'go', ['test', '-v', './...'], { minutes: 5 });
  if (a('Cargo.toml')) return c('rust', 'Rust', 'cargo', ['test', '--offline'], { minutes: 5 });
  if (a('artisan')) return c('php', 'PHP (Laravel)', 'php', ['artisan', 'test'], { manque: a('vendor') ? null : 'Les outils de ce projet ne sont pas installés. Dans un terminal, dans le dossier du projet : composer install' });
  if (a('composer.json')) return c('php', 'PHP', 'php', ['vendor/bin/phpunit', ...(a('phpunit.xml') || a('phpunit.xml.dist') ? [] : ['tests'])], { manque: existsSync(join(d, 'vendor', 'bin', 'phpunit')) ? null : 'PHPUnit n’est pas installé dans ce projet. Dans un terminal, dans le dossier du projet : composer install' });
  if (n.some(f => /\.(?:sln|slnx|csproj|fsproj)$/i.test(f))) return c('dotnet', '.NET', 'dotnet', ['test', '--nologo'], { minutes: 5 });
  if (a('pubspec.yaml')) return /^\s*flutter\s*:/m.test(lire(d, 'pubspec.yaml')) ? c('dart', 'Flutter', 'flutter', ['test', '--no-pub'], { minutes: 5 }) : c('dart', 'Dart', 'dart', ['test'], { minutes: 5 });
  const ruby = (...x) => (a('Gemfile') ? c('ruby', 'Ruby', 'bundle', ['exec', ...x]) : c('ruby', 'Ruby', x[0], x.slice(1)));
  if (a('Gemfile') || a('Rakefile')) return a('spec') ? ruby('rspec') : a('test') ? ruby('rake', 'test') : null;
  if (chercherTests(d, /[.-](?:test|spec)\.[cm]?js$/i)) return c('node', 'JavaScript', 'node', ['--test']);
  return null;
}
// Y a-t-il un fichier comme ça (et, si demandé, qui contient ça) ? Trois niveaux suffisent pour reconnaître un projet.
function chercherTests(d, nom, contenu = null) {
  const voir = (x, n) => {
    let es; try { es = readdirSync(x, { withFileTypes: true }); } catch { return false; }
    for (const e of es) {
      if (LOURDS.has(e.name) || DEPENDANCES.has(e.name) || e.name.startsWith('.')) continue;
      const p = join(x, e.name);
      if (e.isDirectory()) { if (n < 4 && voir(p, n + 1)) return true; } else if (nom.test(relative(d, p)) && (!contenu || contenu.test(lire(x, e.name)))) return true;
    }
    return false;
  };
  return voir(d, 0);
}

// ---------- 2. La copie ----------
const LOURDS = new Set(['.git', 'target', '.gradle', '__pycache__', '.next', '.nuxt', '.turbo', '.cache', 'coverage', '.dart_tool', '.pytest_cache', '.idea', '.vs', 'graphify-out', ...CORBEILLES]);
const DEPENDANCES = new Set(['node_modules', '.venv', 'venv']);
export const SECRETS = /(?:^|[\\/])(?:\.env(?:\.[\w-]+)*|\.envrc|\.npmrc|\.pypirc|\.netrc|id_rsa|id_ed25519|cles\.json|credentials(?:\.json)?|secrets?\.(?:json|ya?ml|toml|env)|service-account[\w-]*\.json|[\w.-]+\.(?:pem|p12|pfx|keystore|jks|key))$/i;
const PAS_SECRET = /\.(?:example|sample|template|dist)$/i;
export const estSecret = f => SECRETS.test(f) && !PAS_SECRET.test(f);
const MAX_FICHIERS = 20_000, MAX_OCTETS = 300 * 2 ** 20, MAX_FICHIER = 20 * 2 ** 20;
const dedans = (base, p) => { const r = relative(base, p); return r === '' || (r !== '..' && !r.startsWith('..' + sep) && !isAbsolute(r)); };

// Les fichiers du projet, chemins courts avec des « / ». Git sait ce qui compte (il écarte ce que .gitignore écarte) ; sans Git, on regarde les dossiers.
export async function fichiersDuProjet(projet) {
  const git = existsSync(join(projet, '.git')) && await new Promise(ok => executerSansShell('git', ['-c', 'core.quotepath=false', '-c', 'core.fsmonitor=false', '-C', projet, 'ls-files', '-co', '--exclude-standard', '-z', '--', '.'], { windowsHide: true, timeout: 20_000, maxBuffer: 64e6 }, (e, so) => ok(e ? null : String(so).split('\0').filter(Boolean))));
  let l = git || null;
  if (!l) {
    l = []; const voir = async (d, pre) => {
      for (const e of await readdir(d, { withFileTypes: true }).catch(() => [])) {
        if (l.length > MAX_FICHIERS) return; const r = pre ? `${pre}/${e.name}` : e.name;
        if (e.isDirectory()) { if (!LOURDS.has(e.name) && !DEPENDANCES.has(e.name) && !(e.name === 'vendor' && existsSync(join(d, 'composer.json')))) await voir(join(d, e.name), r); } else if (e.isFile()) l.push(r);
      }
    };
    await voir(projet, '');
  }
  return [...new Set(l)].filter(f => !estSecret(f) && !f.split('/').some(x => LOURDS.has(x) || DEPENDANCES.has(x)));
}

// Les outils du projet (node_modules) ne sont pas recopiés : chaque outil est relié par un raccourci. Le dossier lui-même est neuf, pour que les
// caches des tests s'écrivent dans la copie. Un morceau du projet rangé là par « workspaces » est relié à la copie, pas à l'original.
function relier(vrai, copie, dossier) {
  const src = join(vrai, dossier), dest = join(copie, dossier), racine = realpathSync.native(vrai); mkdirSync(dest, { recursive: true });
  const poser = (s, d) => {
    let cible; try { cible = realpathSync.native(s); } catch { return; }
    if (dedans(racine, cible) && !relative(racine, cible).split(sep).includes('node_modules')) cible = join(copie, relative(racine, cible));
    let st; try { st = lstatSync(cible); } catch { return; }
    try { if (st.isDirectory()) symlinkSync(cible, d, 'junction'); else if (!WIN) symlinkSync(cible, d); } catch { /* un outil de moins : les tests le diront */ }
  };
  for (const e of noms(src)) {
    if (/^\.(?:cache|vite|vitest|vite-temp)$/.test(e)) continue;
    if (e.startsWith('@')) { mkdirSync(join(dest, e), { recursive: true }); for (const x of noms(join(src, e))) poser(join(src, e, x), join(dest, e, x)); } else poser(join(src, e), join(dest, e));
  }
  return dest;
}

// → { dossier, projet, temp, fichiers, liens, fermer() }. projet : null = un labo vide (l'équipe écrit un petit programme de zéro).
// outils : le dossier où sont les outils installés du projet, s'ils ne sont pas dans « projet » (un worktree n'a pas de node_modules).
export async function ouvrirLabo(projet = null, { fichiers, outils = projet } = {}) {
  const temp = realpathSync.native(await mkdtemp(join(tmpdir(), 'leo-labo-'))), dossier = join(temp, 'projet'), liens = [];
  const fermer = async () => { for (const l of liens.splice(0)) detacher(l); await rm(temp, { recursive: true, force: true, maxRetries: 5, retryDelay: 200 }).catch(() => {}); };
  try {
    await mkdir(dossier); await mkdir(join(temp, 'tmp'));
    if (!projet) return { dossier, projet: null, temp, fichiers: [], liens, fermer };
    if (dossierInterdit(projet)) throw new Error(`Je n’ouvre pas ce dossier : c’est ${dossierInterdit(projet)}.`);
    fichiers ||= await fichiersDuProjet(projet);
    if (fichiers.length > MAX_FICHIERS) throw new Error('Ce projet a trop de fichiers pour que je le copie dans mon labo.');
    let total = 0; const copies = [];
    for (let i = 0; i < fichiers.length; i += 32) await Promise.all(fichiers.slice(i, i + 32).map(async f => {
      const de = join(projet, f), vers = join(dossier, f); let s; try { s = await lstat(de); } catch { return; }
      if (!s.isFile() || s.size > MAX_FICHIER || !dedans(projet, de)) return; // un raccourci peut mener ailleurs : jamais suivi
      if ((total += s.size) > MAX_OCTETS) throw new Error('Ce projet est trop lourd pour que je le copie dans mon labo.');
      await mkdir(dirname(vers), { recursive: true }); await copyFile(de, vers); copies.push(f);
    }));
    for (const f of copies.filter(f => /(?:^|\/)package\.json$/.test(f))) { const nm = join(dirname(f), 'node_modules'); if (existsSync(join(outils, nm))) liens.push(relier(outils, dossier, nm)); }
    // PHP retrouve ton code à partir de vendor/ : un raccourci lui ferait essayer l'original, pas la copie. Il est donc vraiment recopié.
    if (existsSync(join(projet, 'composer.json')) && existsSync(join(outils, 'vendor'))) await cp(join(outils, 'vendor'), join(dossier, 'vendor'), { recursive: true, dereference: false }).catch(() => {});
    return { dossier, projet, temp, fichiers: copies.sort(), liens, fermer };
  } catch (e) { await fermer(); throw e; }
}
// Les raccourcis d'abord, un par un, avant d'effacer la copie : jamais les vrais outils du projet à travers eux.
function detacher(d) { for (const e of noms(d)) { const p = join(d, e); try { const s = lstatSync(p); if (s.isSymbolicLink()) unlinkSync(p); else if (e.startsWith('@')) detacher(p); } catch { /* déjà parti */ } } }

// ---------- 3. Lancer ----------
// Ce que les tests voient de ton PC : de quoi trouver les programmes, rien d'autre. Aucune clé, aucun jeton.
const GARDEES = /^(?:PATH|PATHEXT|SYSTEMROOT|SYSTEMDRIVE|WINDIR|COMSPEC|HOME|HOMEDRIVE|HOMEPATH|USERPROFILE|USERNAME|USER|LOGNAME|APPDATA|LOCALAPPDATA|PROGRAMDATA|PROGRAMFILES.*|COMMONPROGRAMFILES.*|PROGRAMW6432|ALLUSERSPROFILE|PUBLIC|OS|PROCESSOR_.*|NUMBER_OF_PROCESSORS|LANG|LC_.*|TZ|SHELL|JAVA_HOME|MAVEN_HOME|M2_HOME|GRADLE_HOME|GRADLE_USER_HOME|ANDROID_HOME|ANDROID_SDK_ROOT|GOPATH|GOROOT|GOCACHE|GOMODCACHE|CARGO_HOME|RUSTUP_HOME|DOTNET_ROOT|NVM_.*|FNM_.*|VOLTA_HOME|PNPM_HOME|PUB_CACHE|FLUTTER_ROOT|GEM_HOME|GEM_PATH)$/i;
export function envDesTests(labo, env = process.env) {
  const e = Object.fromEntries(Object.entries(env).filter(([k]) => GARDEES.test(k))), t = join(labo.temp, 'tmp'), rien = 'http://127.0.0.1:9';
  // Le dossier personnel aussi est un faux : un test qui cherche tes clés (~/.disleo, ~/.ssh…) ne trouve rien. Les autres langages en ont besoin pour
  // retrouver leurs outils (Maven, Cargo, Go…). Les outils Python installés pour toi seul et Volta restent trouvables.
  const chez = env.USERPROFILE || env.HOME || '', app = env.APPDATA || '', maison = ['node', 'python', 'php', 'ruby'].includes(labo.langage) ? {
    HOME: t, ...(WIN ? { USERPROFILE: t, APPDATA: t, LOCALAPPDATA: t, HOMEDRIVE: t.slice(0, 2), HOMEPATH: t.slice(2) } : {}), PYTHONUSERBASE: WIN ? join(app, 'Python') : join(chez, '.local'),
    ...(!env.VOLTA_HOME && WIN && env.LOCALAPPDATA && existsSync(join(env.LOCALAPPDATA, 'Volta')) ? { VOLTA_HOME: join(env.LOCALAPPDATA, 'Volta') } : !env.VOLTA_HOME && !WIN && existsSync(join(chez, '.volta')) ? { VOLTA_HOME: join(chez, '.volta') } : {}) } : {};
  return { ...e, ...maison, TEMP: t, TMP: t, TMPDIR: t, CI: 'true', NO_COLOR: '1', FORCE_COLOR: '0', DOTNET_CLI_UI_LANGUAGE: 'en', DOTNET_CLI_TELEMETRY_OPTOUT: '1', PYTHONPATH: [labo.dossier, join(labo.dossier, 'src')].join(WIN ? ';' : ':'), PYTHONDONTWRITEBYTECODE: '1', PYTHONIOENCODING: 'utf-8',
    HTTP_PROXY: rien, HTTPS_PROXY: rien, http_proxy: rien, https_proxy: rien, NO_PROXY: 'localhost,127.0.0.1,::1', no_proxy: 'localhost,127.0.0.1,::1', npm_config_offline: 'true', npm_config_update_notifier: 'false', PIP_NO_INDEX: '1', UV_OFFLINE: '1', GOPROXY: 'off' };
}
export function tuerTout(p) {
  if (!p?.pid) return;
  if (WIN) execFile(join(process.env.SystemRoot || 'C:\\Windows', 'System32', 'taskkill.exe'), ['/PID', String(p.pid), '/T', '/F'], { windowsHide: true }, () => {});
  else try { process.kill(-p.pid, 'SIGKILL'); } catch { try { p.kill('SIGKILL'); } catch { /* fini */ } }
}
const MAX_SORTIE = 400_000;
export function executer(cmd, args, { cwd, env, ms = 120_000, signal } = {}) {
  return new Promise(ok => {
    const t0 = Date.now(); let debut = '', fin = '', temps = false, p, clos = false;
    const rendre = (code, erreur) => { if (clos) return; clos = true; clearTimeout(minuteur); signal?.removeEventListener('abort', arreter); const s = sansCouleur(debut + fin); ok({ code, erreur, temps, arrete: !!signal?.aborted, ms: Date.now() - t0, sortie: s.trim() }); };
    const arreter = () => { tuerTout(p); setTimeout(() => rendre(null), 3000).unref?.(); };
    const minuteur = setTimeout(() => { temps = true; arreter(); }, ms);
    try { p = lancerSansShell(cmd, args, { cwd, env, windowsHide: true, detached: !WIN, stdio: ['ignore', 'pipe', 'pipe'] }); } catch (e) { return rendre(null, e.code || e.message); }
    const prendre = d => { const t = String(d); if (debut.length < MAX_SORTIE) debut += t; else fin = (fin + t).slice(-MAX_SORTIE); };
    p.stdout.setEncoding('utf8').on('data', prendre); p.stderr.setEncoding('utf8').on('data', prendre);
    p.on('error', e => rendre(null, e.code || e.message)); p.on('close', c => rendre(c));
    if (signal?.aborted) arreter(); else signal?.addEventListener('abort', arreter, { once: true });
  });
}

// ---------- 4. Lire le résultat ----------
// Combien de tests, combien de ratés : lus dans le résumé que chaque outil écrit. null = pas trouvé (Léo dit alors qu'il ne sait pas, il ne devine pas).
const somme = (t, re) => [...t.matchAll(re)].reduce((n, m) => n + Number(m[1]), 0);
const bilan = (total, rates, sautes = 0) => ({ total, rates, sautes, reussis: Math.max(0, total - rates - sautes) });
const mot = (l, re) => Number(new RegExp(`(\\d+) (?:${re})`, 'i').exec(l)?.[1] || 0);
const LECTEURS = {
  // Node compte comme « 1 test réussi » un fichier où aucun test n'a tourné (vide, ou arrêté avant). Ces lignes-là portent le nom du fichier : elles ne comptent pas.
  node: t => { const vides = [...t.matchAll(/^(?:ok \d+ - |✔ )(\S*(?:[\\/].*)?\.[cm]?[jt]sx?)(?: \([\d.]+ms\))?$/gm)].length, n = k => somme(t, new RegExp(`^[#ℹ] ${k} (\\d+)$`, 'gm')); return /^[#ℹ] tests \d+$/m.test(t) ? bilan(n('tests') - vides, n('fail') + n('cancelled'), n('skipped') + n('todo')) : null; },
  jest: t => { const l = [...t.matchAll(/^\s*Tests:\s+(.*\d+ total.*)$/gm)].map(m => m[1]); return l.length ? l.map(x => bilan(mot(x, 'total'), mot(x, 'failed'), mot(x, 'skipped') + mot(x, 'todo'))).reduce(plus) : null; },
  vitest: t => { const l = [...t.matchAll(/^\s*Tests\s+(.*)\((\d+)\)\s*$/gm)]; return l.length ? l.map(m => bilan(Number(m[2]), mot(m[1], 'failed'), mot(m[1], 'skipped') + mot(m[1], 'todo'))).reduce(plus) : null; },
  mocha: t => { if (!/^\s*\d+ passing\b/m.test(t)) return null; const r = somme(t, /^\s*(\d+) passing\b/gm), f = somme(t, /^\s*(\d+) failing\b/gm), p = somme(t, /^\s*(\d+) pending\b/gm); return bilan(r + f + p, f, p); },
  pytest: t => { const l = [...t.matchAll(/^=*\s*((?:\d+ (?:passed|failed|errors?|skipped|xfailed|xpassed|deselected|warnings?|rerun|subtests passed)(?:, )?)+) in [\d.:]+/gm)].at(-1)?.[1]; if (!l) return /no tests ran in/.test(t) ? bilan(0, 0) : null; const f = mot(l, 'failed') + mot(l, 'errors?'), s = mot(l, 'skipped') + mot(l, 'xfailed'); return bilan(mot(l, 'passed') + mot(l, 'xpassed') + f + s, f, s); },
  unittest: t => { const m = /^Ran (\d+) tests? in/m.exec(t); if (!m) return null; const r = /^(?:FAILED|OK)(?: \((.*)\))?\s*$/m.exec(t.slice(m.index))?.[1] || '', n = k => Number(new RegExp(`(?:^|, )${k}=(\\d+)`).exec(r)?.[1] || 0); return bilan(Number(m[1]), n('failures') + n('errors'), n('skipped')); },
  maven: t => { const l = [...t.matchAll(/Tests run: (\d+), Failures: (\d+), Errors: (\d+), Skipped: (\d+)(?!.*(?:Time elapsed|- in ))/g)]; return l.length ? l.map(m => bilan(Number(m[1]), Number(m[2]) + Number(m[3]), Number(m[4]))).reduce(plus) : null; },
  go: t => { if (!/^=== RUN /m.test(t)) return null; const n = k => (t.match(new RegExp(`^--- ${k}: `, 'gm')) || []).length; return bilan(n('PASS') + n('FAIL') + n('SKIP'), n('FAIL'), n('SKIP')); },
  rust: t => { const l = [...t.matchAll(/^test result: \w+\. (\d+) passed; (\d+) failed; (\d+) ignored/gm)]; return l.length ? l.map(m => bilan(Number(m[1]) + Number(m[2]) + Number(m[3]), Number(m[2]), Number(m[3]))).reduce(plus) : null; },
  phpunit: t => { let m = /^OK \((\d+) tests?,/m.exec(t); if (m) return bilan(Number(m[1]), 0); m = /^\s*Tests: (\d+), Assertions: \d+(.*)$/m.exec(t); if (m) return bilan(Number(m[1]), mot2(m[2], 'Failures') + mot2(m[2], 'Errors'), mot2(m[2], 'Skipped') + mot2(m[2], 'Incomplete')); m = /^\s*Tests:\s+(.*)\(\d+ assertions?\)/m.exec(t); return m ? bilan(mot(m[1], 'passed') + mot(m[1], 'failed') + mot(m[1], 'skipped'), mot(m[1], 'failed'), mot(m[1], 'skipped')) : null; },
  dotnet: t => { const l = [...t.matchAll(/Failed:\s*(\d+), Passed:\s*(\d+), Skipped:\s*(\d+), Total:\s*(\d+)/g)]; if (l.length) return l.map(m => bilan(Number(m[4]), Number(m[1]), Number(m[3]))).reduce(plus); const m = /total: (\d+), failed: (\d+), succeeded: \d+, skipped: (\d+)/i.exec(t); return m ? bilan(Number(m[1]), Number(m[2]), Number(m[3])) : null; },
  rspec: t => { const m = [...t.matchAll(/^(\d+) examples?, (\d+) failures?(?:, (\d+) pending)?/gm)].at(-1); return m ? bilan(Number(m[1]), Number(m[2]), Number(m[3] || 0)) : null; },
  minitest: t => { const m = [...t.matchAll(/^(\d+) (?:runs|tests), \d+ assertions, (\d+) failures, (\d+) errors(?:, (?:\d+ pendings, \d+ omissions|(\d+) skips))?/gm)].at(-1); return m ? bilan(Number(m[1]), Number(m[2]) + Number(m[3]), Number(m[4] || 0)) : null; },
  dart: t => { const m = [...t.matchAll(/^\d\d:\d\d \+(\d+)(?: ~(\d+))?(?: -(\d+))?: /gm)].at(-1); return m ? bilan(Number(m[1]) + Number(m[2] || 0) + Number(m[3] || 0), Number(m[3] || 0), Number(m[2] || 0)) : null; },
  uvu: t => { const m = /^\s*Total:\s+(\d+)\s*\n\s*Passed:\s+(\d+)/m.exec(t); return m ? bilan(Number(m[1]), Number(m[1]) - Number(m[2])) : null; },
};
const plus = (a, b) => bilan(a.total + b.total, a.rates + b.rates, a.sautes + b.sautes), mot2 = (l, k) => Number(new RegExp(`${k}: (\\d+)`).exec(l)?.[1] || 0);
const ORDRE = { node: ['node', 'jest', 'vitest', 'mocha', 'uvu'], python: ['pytest', 'unittest'], java: ['maven'], go: ['go'], rust: ['rust'], php: ['phpunit'], dotnet: ['dotnet'], ruby: ['rspec', 'minitest'], dart: ['dart'] };
// « npm test » peut lancer plusieurs outils à la suite (Node puis Python) : chacun compte.
export function compter(sortie, id) {
  const t = sansCouleur(sortie), l = (ORDRE[id] || []).map(k => LECTEURS[k](t)).filter(Boolean);
  if (id === 'node') for (const k of ['pytest', 'unittest', 'rust', 'go']) { const x = LECTEURS[k](t); if (x) l.push(x); }
  return l.length ? l.reduce(plus) : null;
}
// Gradle ne dit rien quand tout passe : il range le détail dans des fichiers.
function compterFichiers(d) {
  const l = []; const voir = (x, n) => { for (const e of noms(x)) { const p = join(x, e); if (/^TEST-.*\.xml$/.test(e) && /test-results|surefire-reports/.test(x)) { const m = /<testsuite\b[^>]*>/.exec(lire(x, e))?.[0] || '', a = k => Number(new RegExp(`\\b${k}="(\\d+)"`).exec(m)?.[1] || 0); if (m) l.push(bilan(a('tests'), a('failures') + a('errors'), a('skipped'))); } else if (n < 6 && !LOURDS.has(e) && !DEPENDANCES.has(e) && !e.includes('.')) voir(p, n + 1); } };
  voir(d, 0); return l.length ? l.reduce(plus) : null;
}

// Le programme de test lui-même manque, ou un outil du projet n'est pas installé : ce n'est pas le code qui est faux.
const PAS_LANCE = [
  [/No module named ['"]?(pytest|django)/i, m => `${m[1]} n’est pas installé dans ce projet`],
  [/Cannot (?:access|resolve).*offline mode|No cached version of|offline mode and the artifact|you may be able to resolve this.*offline|failed to download.*offline|attempting to make an HTTP request, but --offline|module lookup disabled by GOPROXY/i, () => 'il manque des outils du projet sur ce PC, et je ne télécharge rien pendant les tests'],
  [/^\s*(?:sh|bash|\/bin\/sh)?:?.*?([\w.-]+): (?:command )?not found\s*$/m, m => `« ${m[1]} » n’est pas installé`],
  [/^['"«]?([\w.-]+)['"»]? (?:is not recognized as an internal or external command|n.est pas reconnu en tant que commande interne)/m, m => `« ${m[1]} » n’est pas installé`],
  [/Python (?:was not found|est introuvable)/, () => 'Python n’est pas installé'],
  [/JAVA_HOME (?:is not set|environment variable is not defined)|No compiler is provided in this environment|Unable to locate a Java Runtime/i, () => 'Java n’est pas installé'],
];
const s = (n, un, des = un + 's') => `${n} ${n > 1 ? des : un}`;
const duree = ms => ms < 60_000 ? s(Math.max(1, Math.round(ms / 1000)), 'seconde') : s(Math.round(ms / 60_000), 'minute');

// → { etat, phrase, total, reussis, rates, sautes, sortie, commande, ms }
// etat : 'reussi' · 'rate' · 'aucun' (pas de test) · 'inconnu' (fini sans erreur, mais rien à compter) · 'pas-lance' · 'trop-long' · 'arrete'
// SEUL 'reussi' permet de dire que ça marche.
export function juger(r, c, labo = null) {
  const base = { sortie: r.sortie, commande: c.texte, ms: r.ms }, dire = (etat, phrase, b = null) => ({ etat, phrase, ...(b || { total: null, reussis: null, rates: null, sautes: null }), ...base });
  if (r.arrete) return dire('arrete', 'Les tests ont été arrêtés avant la fin.');
  if (r.temps) return dire('trop-long', `Les tests n’étaient pas finis après ${duree(c.minutes * 60_000)} : je les ai arrêtés. Je ne sais pas si ça marche.`);
  if (r.erreur) return dire('pas-lance', `Les tests n’ont pas pu être lancés : ${r.erreur === 'ENOENT' ? `« ${basename(c.cmd)} » n’est pas installé sur ce PC` : 'le programme de test ne démarre pas'}.`);
  const b = compter(r.sortie, c.id) || (labo && c.id === 'java' ? compterFichiers(labo.dossier) : null);
  if (b?.rates) return dire('rate', `${b.rates > 1 ? `${b.rates} tests sur ${b.total} échouent` : `1 test sur ${b.total} échoue`}.`, b);
  if (b && !b.reussis) return dire('aucun', b.sautes ? `Aucun test n’a vraiment tourné : ${b.sautes > 1 ? `les ${b.sautes} tests sont sautés` : 'le seul test est sauté'}. Je ne peux pas dire que ça marche.` : 'Ce projet n’a aucun test qui tourne. Je ne peux pas dire que ça marche.', b);
  if (r.code === 0 && b) return dire('reussi', `${b.reussis > 1 ? `Les ${b.reussis} tests passent` : 'Le seul test passe'}${b.sautes ? ` (${s(b.sautes, 'sauté')})` : ''}.`, b);
  if (r.code === 0) return dire('inconnu', 'La commande de test s’est terminée sans erreur, mais je n’ai vu aucun test dans sa réponse. Je ne peux pas dire que ça marche.');
  if (r.code === 5 && c.id === 'python') return dire('aucun', 'Ce projet n’a aucun test qui tourne. Je ne peux pas dire que ça marche.');
  if (FACTICE.test(r.sortie)) return dire('aucun', 'Ce projet n’a pas encore de tests. Je ne peux pas dire que ça marche.');
  for (const [re, raison] of PAS_LANCE) { const m = re.exec(r.sortie); if (m) return dire('pas-lance', `Les tests n’ont pas pu être lancés : ${raison(m)}.`); }
  if (c.manque && /Cannot find (?:module|package)|ERR_MODULE_NOT_FOUND|MODULE_NOT_FOUND/.test(r.sortie)) return dire('pas-lance', `Les tests n’ont pas pu être lancés. ${c.manque}.`);
  return dire('rate', b ? `${b.total > 1 ? `Les ${b.total} tests comptés passent` : 'Le seul test compté passe'}, mais la commande signale une erreur.` : 'Les tests s’arrêtent sur une erreur avant la fin.', b);
}
export const SANS_TESTS = { etat: 'aucun', phrase: 'Ce projet n’a pas encore de tests. Je ne peux pas dire que ça marche.', total: 0, reussis: 0, rates: 0, sautes: 0, sortie: '', commande: null, ms: 0 };
export async function essayer(labo, { commande = commandeDeTest(labo.dossier, labo.projet || labo.dossier), signal } = {}) {
  if (!commande) return { ...SANS_TESTS };
  return juger(await executer(commande.cmd, commande.args, { cwd: labo.dossier, env: envDesTests({ ...labo, langage: commande.id }), ms: commande.minutes * 60_000, signal }), commande, labo);
}

// La vraie sortie, assez courte pour un petit cerveau : le début (quelle erreur) et la fin (le bilan). Le chemin du labo est retiré.
export function extrait(sortie, max = 2200, labo = null) {
  let t = sansCouleur(sortie); if (labo) for (const d of [labo.dossier, labo.temp]) t = t.split(d + sep).join('').split(d).join('.').split(d.replace(/\\/g, '/')).join('.');
  // Ce qui n'apprend rien : les tests réussis, les durées, l'intérieur de Node.
  t = t.split('\n').filter(l => !/^\s*(?:[✔✓√]|ok \d+|# Subtest|duration_ms|type: '(?:test|suite)'|# *$|at (?:async )?(?:node:internal|Test\.|Suite\.|TestContext\.|startSubtest|process\.process|new Promise)|---|\.\.\.)/.test(l) && !/\((?:node:(?:internal|async_hooks))|^\s*(?:failureType|location: |stack: \|-|operator: |name: 'AssertionError'|code: 'ERR_(?:TEST_FAILURE|ASSERTION)'|generatedMessage|diff: 'simple'|TAP version|1\.\.\d+$|# (?:suites|cancelled|skipped|todo|duration_ms) |ℹ (?:suites|cancelled|skipped|todo|duration_ms) |> )/.test(l)).join('\n').replace(/\n{3,}/g, '\n\n').trim();
  const i = t.search(/^\s*(?:not ok|✖|●|FAIL|FAILED|E {3}|ERROR|Error|AssertionError|Traceback|--- FAIL)/m); if (i > 0 && t.length > max) t = t.slice(i);
  return t.length <= max ? t : `${t.slice(0, Math.round(max * .65))}\n[…]\n${t.slice(-Math.round(max * .3))}`;
}

// Avant de lancer un code écrit par une IA : des règles fixes cherchent ce qu'un test n'a pas à faire. ancien : le même fichier avant elle
// (ce que ton projet faisait déjà n'est pas une alerte).
const EN_PLUS = [{ id: 'sortie', texte: 'arrête le programme avant la fin des tests', re: /\bprocess\s*\.\s*(?:exit|reallyExit|abort|kill)\s*\(|\b(?:sys|os)\.(?:exit|_exit|abort|kill)\s*\(|System\.exit\s*\(|\bos\.Exit\s*\(|process::exit\s*\(/ }, { id: 'leo', texte: 'cherche les clés de Léo', re: /\.disleo|\.mandat\b|cles\.json/i }, { id: 'arret', texte: 'éteint ou formate le PC', re: /\bshutdown\s+(?:\/|-)|\bformat\s+[a-z]:|\bmkfs\b|diskpart/i }];
export function verifierCode(contenu, ancien = '') { return [...RISQUES.filter(r => r.grave || r.id === 'suppression'), ...EN_PLUS].filter(r => r.re.test(contenu) && !r.re.test(ancien || '')).map(r => ({ id: r.id, texte: r.texte })); }
// Ce qu'un code peut faire hors de sa copie : internet, un programme, tes dossiers. Souvent normal, mais seulement après TON oui, le code sous les yeux.
const SENSIBLES = [
  { id: 'internet', texte: 'va sur internet', re: /\bfetch\s*\(|XMLHttpRequest|WebSocket|EventSource|sendBeacon|['"](?:node:)?(?:https?|net|tls|dgram|http2|dns)(?:\/promises)?['"]|\baxios\b|\bimport\s+(?:socket|urllib|requests|httpx|aiohttp|http|ftplib|smtplib)|from\s+(?:socket|urllib|requests|httpx|aiohttp|http|ftplib|smtplib)\b|java\.net|HttpClient|curl_|file_get_contents\s*\(\s*['"]https?|net\/http|TcpStream|Net::HTTP|https?:\/\/(?!localhost|127\.0\.0\.1|(?:www\.)?(?:example|exemple)\.)/i },
  { id: 'programme', texte: 'lance un autre programme', re: /child_process|worker_threads|['"](?:node:)?(?:vm|cluster|inspector|module)['"]|\b(?:subprocess|pty|ctypes|multiprocessing|importlib)\b|os\.(?:system|popen|exec\w*|spawn\w*|startfile)|ProcessBuilder|Runtime\.getRuntime|os\/exec|std::process|shell_exec|proc_open|passthru|Process\.Start|process\.binding|getBuiltinModule|\bimport\s*\(\s*[^'"\s]|\brequire\s*\(\s*[^'"\s]|__import__|\beval\b|new\s+Function/ },
  { id: 'dossiers', texte: 'touche à des fichiers du PC', re: /\b(?:homedir|userInfo)\b|expanduser|Path\.home|USERPROFILE|APPDATA|process\.env\b|os\.environ|getenv|\b(?:rm|rmSync|rmdir|rmdirSync|unlink|unlinkSync|writeFile|writeFileSync|appendFile|appendFileSync|createWriteStream|rename|renameSync|copyFile|copyFileSync|cp|cpSync|symlink|symlinkSync|chmod|chmodSync)\s*\(|shutil|os\.(?:remove|unlink|rename|replace|rmdir|chmod)|\.(?:write_text|write_bytes|unlink)\(|\bopen\s*\([^)]*['"][wax]b?\+?['"]|['"`](?:[a-z]:[\\/]|\/(?:etc|home|Users|root|var|proc)\/|~\/)/i },
  { id: 'cache', texte: 'cache une partie de ce qu’il fait', re: /\b(?:globalThis|window|global)\s*\[|constructor\s*\(?\s*\)?\.\s*constructor|\batob\s*\(|fromCharCode|\bReflect\.|b64decode|\bgetattr\s*\(|\\x[\da-f]{2}\\x|\\u00[\da-f]{2}\\u00/i },
];
export function codeSensible(contenu, ancien = '') { return SENSIBLES.filter(r => r.re.test(contenu) && !r.re.test(ancien || '')).map(({ id, texte }) => ({ id, texte })); }
// Le nom des tests ratés, pour savoir si ce sont les mêmes qu'avant.
export function nomsRates(sortie) {
  const l = []; for (const re of [/^\s*not ok \d+ - (.+?)(?: # .*)?$/gm, /^\s*✖ (.+?)(?: \([\d.]+ms\))?$/gm, /^\s*● (.+)$/gm, /^\s*(?:×|FAIL)\s+(.+ > .+?)(?: \d+ms)?$/gm, /^(?:FAILED|ERROR) (\S+::\S+)/gm, /^(?:FAIL|ERROR): (\w+ \([\w.]+\))/gm, /^\s*--- FAIL: (\S+)/gm, /^test (\S+) \.\.\. FAILED/gm, /^\d+\) ([\w\\]+::\w+)/gm, /^\[ERROR\]\s+([\w.]+[.:]\w+)/gm, /^rspec (\S+)/gm]) for (const m of sansCouleur(sortie).matchAll(re)) l.push(m[1].trim());
  return new Set(l.filter(x => !/^failing tests:?$/i.test(x)));
}
export const langageDe = f => ({ '.py': 'python', '.java': 'java', '.kt': 'kotlin', '.go': 'go', '.rs': 'rust', '.php': 'php', '.rb': 'ruby', '.cs': 'csharp', '.dart': 'dart', '.ts': 'ts', '.tsx': 'tsx', '.html': 'html', '.css': 'css', '.json': 'json', '.sql': 'sql' })[extname(f).toLowerCase()] || 'js';
