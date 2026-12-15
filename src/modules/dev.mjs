// Poste de développeur : Léo regarde tes projets et équipe ton éditeur, nettoie ce qui se
// régénère (node_modules), et garde ton Git propre (secrets suivis, commits pas envoyés).
import { exec as execCb, execFile } from 'node:child_process';
import { promisify } from 'node:util';
import { readdirSync, readFileSync, existsSync, statSync, appendFileSync } from 'node:fs';
import { readdir, lstat, rm } from 'node:fs/promises';
import { join, basename, relative } from 'node:path';
import { config } from '../store.mjs';
import { taille } from './pc.mjs';
import { CORBEILLES } from '../corbeille.mjs';

const sh = promisify(execCb), ex = promisify(execFile);
export const besoinReseau = false;

// Langage → marqueurs dans le projet → extensions VS Code utiles.
export const PILES = [
  { id: 'java', nom: 'Java / Spring Boot', fichiers: ['pom.xml', 'build.gradle', 'build.gradle.kts'], ext: [
    { id: 'vscjava.vscode-java-pack', nom: 'Extension Pack for Java', pourquoi: 'compiler, déboguer et tester du Java' },
    { id: 'vmware.vscode-boot-dev-pack', nom: 'Spring Boot Extension Pack', pourquoi: 'autocomplétion des properties, tableau des beans' }] },
  { id: 'node', nom: 'JavaScript / Node', fichiers: ['package.json'], ext: [
    { id: 'dbaeumer.vscode-eslint', nom: 'ESLint', pourquoi: 'voir les erreurs pendant que tu tapes' },
    { id: 'esbenp.prettier-vscode', nom: 'Prettier', pourquoi: 'formater le code à l’enregistrement' }] },
  { id: 'expo', nom: 'React Native / Expo', test: d => lit(d, 'package.json').includes('"expo"') || lit(d, 'app.json').includes('"expo"'), ext: [
    { id: 'expo.vscode-expo-tools', nom: 'Expo Tools', pourquoi: 'autocomplétion de app.json et eas.json' },
    { id: 'msjsdiag.vscode-react-native', nom: 'React Native Tools', pourquoi: 'déboguer l’appli depuis VS Code' }] },
  { id: 'python', nom: 'Python', fichiers: ['requirements.txt', 'pyproject.toml', 'setup.py'], ext: [
    { id: 'ms-python.python', nom: 'Python', pourquoi: 'exécuter, déboguer, environnements virtuels' },
    { id: 'charliermarsh.ruff', nom: 'Ruff', pourquoi: 'linter et formateur Python très rapide' }] },
  { id: 'django', nom: 'Django', fichiers: ['manage.py'], ext: [{ id: 'batisteo.vscode-django', nom: 'Django', pourquoi: 'gabarits HTML Django' }] },
  { id: 'php', nom: 'PHP / Laravel', fichiers: ['composer.json'], ext: [{ id: 'bmewburn.vscode-intelephense-client', nom: 'Intelephense', pourquoi: 'autocomplétion PHP' }] },
  { id: 'angular', nom: 'Angular', fichiers: ['angular.json'], ext: [{ id: 'angular.ng-template', nom: 'Angular Language Service', pourquoi: 'autocomplétion dans les templates' }] },
  { id: 'docker', nom: 'Docker', fichiers: ['Dockerfile', 'docker-compose.yml', 'compose.yaml'], ext: [{ id: 'ms-azuretools.vscode-docker', nom: 'Docker', pourquoi: 'conteneurs et compose depuis VS Code' }] },
  { id: 'git', nom: 'Git', fichiers: ['.git'], ext: [{ id: 'eamodio.gitlens', nom: 'GitLens', pourquoi: 'qui a écrit chaque ligne, et quand' }] },
];
const SECRET = /(^|\/)(\.env(\.[\w-]+)?|id_rsa|id_ed25519|credentials\.json|service-account[\w-]*\.json|[\w-]+\.(pem|p12|pfx|keystore|jks))$/i;
const PAS_SECRET = /\.(example|sample|template|dist)$|\.env\.(example|sample|template)$/i;
const SAUTER = new Set(['node_modules', '.git', 'target', 'build', 'dist', '.gradle', 'venv', '.venv', '__pycache__', ...CORBEILLES]);

function lit(d, f) { try { return readFileSync(join(d, f), 'utf8'); } catch { return ''; } }

export function pilesDe(dossier) {
  let noms; try { noms = readdirSync(dossier); } catch { return []; }
  return PILES.filter(p => (p.fichiers && p.fichiers.some(f => noms.includes(f))) || (p.test && p.test(dossier))).map(p => p.id);
}

// Un projet = un dossier avec un marqueur, cherché sur 3 niveaux dans tes espaces.
export function projets(racines = config().espaces || []) {
  const trouves = [];
  const voir = (d, n) => {
    const piles = pilesDe(d);
    if (piles.length) { trouves.push({ dossier: d, nom: basename(d), piles }); if (piles.length > 1 || !piles.includes('git')) return; }
    if (n >= 3) return;
    let es; try { es = readdirSync(d, { withFileTypes: true }); } catch { return; }
    for (const e of es) if (e.isDirectory() && !SAUTER.has(e.name) && !e.name.startsWith('.')) voir(join(d, e.name), n + 1);
  };
  for (const r of racines) if (existsSync(r)) voir(r, 0);
  return trouves;
}

export async function extensionsVSCode() {
  try { const { stdout } = await sh('code --list-extensions', { windowsHide: true, timeout: 30000 }); return { code: true, liste: stdout.split(/\r?\n/).map(s => s.trim().toLowerCase()).filter(Boolean) }; }
  catch { return { code: false, liste: [] }; }
}

async function tailleDossier(d, limite = Date.now() + 15000) {
  let t = 0, pile = [d];
  while (pile.length && Date.now() < limite) {
    const x = pile.pop(); let es; try { es = await readdir(x, { withFileTypes: true }); } catch { continue; }
    for (const e of es) { const p = join(x, e.name); if (e.isDirectory()) pile.push(p); else { try { t += (await lstat(p)).size; } catch {} } }
  }
  return t;
}

async function git(d, ...a) { return (await ex('git', ['-C', d, ...a], { windowsHide: true, timeout: 20000, maxBuffer: 20e6 })).stdout; }

export function analyserExtensions(liste, ext) {
  const deja = new Set(ext.liste);
  const piles = new Map();
  for (const p of liste) for (const id of p.piles) { if (!piles.has(id)) piles.set(id, []); piles.get(id).push(p.nom); }
  const cartes = [];
  for (const [id, noms] of piles) {
    const pile = PILES.find(p => p.id === id);
    const manque = pile.ext.filter(e => !deja.has(e.id));
    if (!manque.length) continue;
    cartes.push({ cle: `dev:ext:${id}:${manque.map(e => e.id).join(',')}`, titre: `VS Code : ajouter ${manque.map(e => e.nom).join(' + ')}`,
      resume: `Tu as ${noms.length} projet(s) ${pile.nom} (${noms.slice(0, 3).join(', ')}). ${manque.map(e => `${e.nom} : ${e.pourquoi}`).join('. ')}. Gratuit.`,
      details: manque.map(e => `code --install-extension ${e.id}`), donnees: { type: 'extensions', ids: manque.map(e => e.id) } });
  }
  return cartes;
}

export async function preparer({ racines } = {}) {
  const liste = projets(racines);
  if (!liste.length) return [];
  const cartes = [];
  const ext = await extensionsVSCode();
  if (ext.code) cartes.push(...analyserExtensions(liste, ext));

  for (const p of liste) {
    // node_modules d'un projet pas touché depuis 45 jours : se régénère avec npm install.
    const nm = join(p.dossier, 'node_modules');
    if (existsSync(nm)) {
      const age = (Date.now() - statSync(join(p.dossier, 'package.json')).mtimeMs) / 864e5;
      if (age > 45) {
        const t = await tailleDossier(nm);
        if (t > 50 * 1024 ** 2) cartes.push({ cle: 'dev:nm:' + nm, titre: `Libérer ${taille(t)} dans « ${p.nom} »`, gain: t,
          resume: `Projet pas touché depuis ${Math.round(age)} jours. Je supprime son dossier node_modules : il se recrée tout seul avec « npm install » quand tu y reviens. Ton code n’est pas touché.`,
          details: [nm], donnees: { type: 'node_modules', projet: p.dossier } });
      }
    }
    if (!p.piles.includes('git')) continue;
    try {
      const suivis = (await git(p.dossier, 'ls-files')).split(/\r?\n/).filter(f => SECRET.test(f) && !PAS_SECRET.test(f));
      if (suivis.length) cartes.push({ cle: 'dev:secret:' + p.dossier + ':' + suivis.join(','), titre: `Secret suivi par Git dans « ${p.nom} »`,
        resume: `${suivis.join(', ')} est enregistré dans Git : s’il part sur GitHub, n’importe qui peut lire tes clés. Je le retire de Git (le fichier reste sur ton PC) et je l’ajoute au .gitignore. S’il a déjà été envoyé, change aussi les clés qu’il contient.`,
        details: suivis, donnees: { type: 'secret', projet: p.dossier, fichiers: suivis } });
      const etat = (await git(p.dossier, 'status', '-sb')).split(/\r?\n/)[0];
      const avance = /ahead (\d+)/.exec(etat)?.[1];
      if (avance) cartes.push({ cle: `dev:push:${p.dossier}:${avance}`, titre: `${avance} commit(s) pas encore envoyé(s) dans « ${p.nom} »`,
        resume: 'Ils n’existent que sur ce PC : si le disque lâche, ils sont perdus. Je les envoie sur ton dépôt distant (git push) ?',
        details: [etat], donnees: { type: 'push', projet: p.dossier } });
    } catch { /* pas un vrai dépôt, ou git absent */ }
  }
  return cartes;
}

export async function agir(carte) {
  const d = carte.donnees;
  if (d.type === 'extensions') {
    const faites = [];
    for (const id of d.ids) {
      if (!/^[\w-]+\.[\w-]+$/.test(id)) throw new Error('Identifiant d’extension invalide.');
      await sh(`code --install-extension ${id}`, { windowsHide: true, timeout: 180000 });
      faites.push(id);
    }
    return { message: `Ajouté dans VS Code : ${faites.join(', ')}. Recharge la fenêtre de VS Code pour les activer.` };
  }
  if (d.type === 'node_modules') {
    const nm = join(d.projet, 'node_modules');
    if (basename(nm) !== 'node_modules' || !existsSync(join(d.projet, 'package.json'))) throw new Error('Ce n’est pas un node_modules de projet : refusé.');
    await rm(nm, { recursive: true, force: true });
    return { message: `node_modules supprimé dans « ${basename(d.projet)} ». Lance « npm install » quand tu y retournes.` };
  }
  if (d.type === 'secret') {
    const gi = join(d.projet, '.gitignore');
    const actuel = lit(d.projet, '.gitignore');
    const ajout = d.fichiers.filter(f => !actuel.split(/\r?\n/).includes(f));
    if (ajout.length) appendFileSync(gi, (actuel && !actuel.endsWith('\n') ? '\n' : '') + '# Ajouté par Léo : fichiers secrets\n' + ajout.join('\n') + '\n');
    await git(d.projet, 'rm', '--cached', '--', ...d.fichiers);
    return { message: `${d.fichiers.join(', ')} n’est plus suivi par Git et reste sur ton PC. Fais un commit pour l’enregistrer. Si ces fichiers étaient déjà sur GitHub, change les clés.` };
  }
  if (d.type === 'push') {
    await git(d.projet, 'push');
    return { message: `Commits envoyés pour « ${basename(d.projet)} ».` };
  }
  throw new Error('Action inconnue.');
}

// Ouvre un fichier dans VS Code, à la bonne ligne : tu vois le code changer en direct.
export async function ouvrirDansEditeur(fichier, ligne) {
  const cible = ligne ? `${fichier}:${Math.max(1, parseInt(ligne, 10) || 1)}` : fichier;
  if (process.platform !== 'win32') { await ex('code', ['-g', cible], { timeout: 20000 }); return cible; }
  const exe = join(process.env.LOCALAPPDATA || '', 'Programs', 'Microsoft VS Code', 'Code.exe');
  if (existsSync(exe)) { execFile(exe, ['-g', cible], { windowsHide: true, detached: true, stdio: 'ignore' }).unref?.(); return cible; }
  if (/[&|<>^%"!]/.test(cible)) throw new Error('Nom de fichier avec caractères spéciaux : ouvre-le toi-même.');
  await ex('cmd.exe', ['/d', '/c', 'code', '-g', cible], { windowsHide: true, timeout: 20000 });
  return cible;
}
