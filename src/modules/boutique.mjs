// L'équipement de Léo : ce qu'il possède, ce qui lui manque, ce que d'autres IA lui recommandent.
// Il propose (gratuit d'abord), explique (« Lire plus »), installe après ton oui et te montre la progression.
// Payant : c'est TOI qui paies, Léo ne touche jamais à ton argent.
import { execFile } from 'node:child_process';
import { promisify } from 'node:util';
import { existsSync, readFileSync, writeFileSync, copyFileSync } from 'node:fs';
import { join } from 'node:path';
import { homedir } from 'node:os';
import { lireJson, ecrireJson, majCarte, ajouterCartes } from '../store.mjs';
import { espaces } from '../espaces.mjs';
import { moteurLocal } from '../ia.mjs';
import * as travaux from '../travaux.mjs';
import { decouvrir, resumeCapacites, serveursConnus } from '../client-mcp.mjs';
import { OUTILS_METIERS, METIERS } from '../metiers.mjs';
import { config } from '../store.mjs';

const exec = promisify(execFile);
export const besoinReseau = false; // l'analyse est locale ; chaque installation porte son propre besoin d'internet

const ico = domaine => `https://icons.duckduckgo.com/ip3/${domaine}.ico`;

// type : logiciel (winget) | python (outil Python, installé par uv) | modele (IA locale) | mcp (outil pour tes IA) | depot (GitHub) | lien
export const CATALOGUE = [
  { id: 'lmstudio', nom: 'LM Studio', categorie: 'IA locale', prix: 'gratuit', type: 'logiciel', winget: 'ElementLabs.LMStudio', commande: 'lms', logo: ico('lmstudio.ai'), lien: 'https://lmstudio.ai/download',
    pourquoi: 'Le moteur d’IA locale le plus simple sous Windows. Léo s’y branche tout seul.',
    details: 'Une application avec une vraie interface : tu choisis un modèle (Qwen, DeepSeek…), tu cliques, il tourne sur ton PC sans internet. Gratuit, mais pas open source. Léo détecte LM Studio dès qu’il est lancé.' },
  { id: 'ollama', nom: 'Ollama', categorie: 'IA locale', prix: 'gratuit', type: 'logiciel', winget: 'Ollama.Ollama', commande: 'ollama', logo: ico('ollama.com'), lien: 'https://ollama.com',
    pourquoi: 'Moteur d’IA locale open source, idéal pour les développeurs et l’automatisation.',
    details: 'Sans interface graphique, mais très léger et open source (MIT). Il sert aussi à télécharger des modèles d’un seul clic depuis Léo. Choisis LM Studio OU Ollama : les deux ensemble font doublon.' },
  { id: 'jan', nom: 'Jan', categorie: 'IA locale', prix: 'gratuit', type: 'lien', logo: ico('jan.ai'), lien: 'https://jan.ai',
    pourquoi: 'L’équivalent open source de LM Studio : un ChatGPT qui tourne entièrement chez toi.',
    details: 'Application de bureau open source, fonctionne hors ligne. Léo s’y branche aussi s’il est lancé.' },
  { id: 'qwen35-4b', apres: ['ollama'], nom: 'Qwen3.5 4B (Alibaba)', categorie: 'Modèle IA', prix: 'gratuit', type: 'modele', modele: 'qwen3.5:4b', requiert: ['ollama'], logo: ico('qwen.ai'), lien: 'https://ollama.com/library/qwen3.5',
    pourquoi: 'Le cerveau conseillé pour Léo : petit (environ 3 Go), rapide, très bon en français.',
    details: 'Modèle chinois open source sorti en mars 2026. Il tourne sur un ordinateur portable ordinaire, sans carte graphique puissante. Avec lui, Léo comprend les phrases libres et rédige tes lettres, hors ligne et sans jeton.' },
  { id: 'qwen35-9b', nom: 'Qwen3.5 9B (Alibaba)', categorie: 'Modèle IA', prix: 'gratuit', type: 'modele', modele: 'qwen3.5:9b', requiert: ['ollama'], logo: ico('qwen.ai'), lien: 'https://ollama.com/library/qwen3.5',
    pourquoi: 'Plus intelligent que le 4B, mais plus lourd (environ 6 Go). Pour un PC récent.',
    details: 'Même famille que le 4B, meilleur raisonnement. À choisir seulement si ton PC a au moins 16 Go de mémoire.' },
  { id: 'uv', apres: ['blender'], nom: 'uv (Python)', categorie: 'Base', prix: 'gratuit', type: 'logiciel', winget: 'astral-sh.uv', commande: 'uvx', logo: ico('astral.sh'), lien: 'https://docs.astral.sh/uv/',
    pourquoi: 'Nécessaire pour lancer les outils IA écrits en Python, comme celui de Blender.',
    details: 'Un petit gestionnaire de paquets Python, très rapide. Tu n’as rien à faire avec : les autres outils l’utilisent en coulisse.' },
  { id: 'graphify', nom: 'Graphify', categorie: 'Base', prix: 'gratuit', type: 'python', paquet: 'graphifyy', commande: 'graphify', requiert: ['uv'], metiers: ['dev'], logo: ico('graphify.com'), lien: 'https://github.com/Graphify-Labs/graphify',
    pourquoi: 'Fait la carte de tes projets de code : l’équipe ouvre directement les bons morceaux.',
    details: 'Libre et gratuit. Tout reste sur ton PC. Sans lui, l’équipe cherche les mots de ta demande dans les fichiers.' },
  { id: 'git', nom: 'Git', categorie: 'Base', prix: 'gratuit', type: 'logiciel', winget: 'Git.Git', commande: 'git', logo: ico('git-scm.com'), lien: 'https://git-scm.com',
    pourquoi: 'Pour que tes IA puissent créer et suivre des projets.', details: 'L’outil standard de suivi des versions de code.' },
  { id: 'blender', nom: 'Blender', categorie: 'Création', prix: 'gratuit', type: 'logiciel', winget: 'BlenderFoundation.Blender', app: 'blender', logo: ico('blender.org'), lien: 'https://www.blender.org',
    pourquoi: 'Logiciel 3D gratuit. Avec Blender MCP, ton IA crée des scènes pendant que tu regardes.', details: 'Modélisation, animation et rendu 3D, gratuit et open source.' },
  { id: 'blender-mcp', apres: ['blender'], nom: 'Blender MCP', categorie: 'Outil pour IA', prix: 'gratuit', type: 'mcp', requiert: ['uv', 'blender'], serveur: { command: 'uvx', args: ['mcp-for-blender'] }, logo: 'https://github.com/ahujasid.png', lien: 'https://github.com/ahujasid/blender-mcp',
    pourquoi: 'Ton IA pilote Blender en direct : tu la regardes créer et modifier la scène.',
    details: 'Projet open source (licence GPL-3.0 depuis la version 2.4.0). Après l’installation, il faut activer l’extension « Blender MCP » dans Blender (Édition > Préférences > Extensions). Léo te guidera.' },
  { id: 'office-mcp', nom: 'Office MCP', categorie: 'Outil pour IA', prix: 'gratuit', type: 'mcp', requiert: ['office'], serveur: { command: 'npx', args: ['-y', '@mindstone/mcp-server-office'] }, logo: ico('microsoft.com'), lien: 'https://www.npmjs.com/package/@mindstone/mcp-server-office',
    pourquoi: 'Ton IA écrit dans le Word, l’Excel ou le PowerPoint que tu as ouvert : tu la vois rédiger.',
    details: 'Fonctionne avec Microsoft 365 installé sur ton PC. Licence FSL : gratuit pour un usage personnel. Au premier lancement, Windows demande d’approuver un certificat (une seule fois).' },
  { id: 'playwright-mcp', apres: ['office-mcp'], nom: 'Playwright MCP', categorie: 'Outil pour IA', prix: 'gratuit', type: 'mcp', serveur: { command: 'npx', args: ['@playwright/mcp@latest'] }, logo: 'https://github.com/microsoft.png', lien: 'https://github.com/microsoft/playwright-mcp',
    pourquoi: 'Ton IA navigue sur des sites web pour toi : chercher, comparer, remplir.', details: 'Outil officiel de Microsoft, open source.' },
  { id: 'zapier', nom: 'Zapier MCP', categorie: 'Outil pour IA', prix: 'freemium', tarif: { offre: 'Professional', montant: 29.99, periode: 'mois', note: '19,99 $ par mois si tu paies l’année. Le gratuit : 100 tâches par mois.' }, type: 'lien', logo: ico('zapier.com'), lien: 'https://zapier.com/mcp',
    pourquoi: 'Relie tes IA à des milliers d’applis en ligne.', details: 'Gratuit au début, payant au-delà d’un certain usage. Si tu t’abonnes, c’est toi qui paies, directement chez Zapier.' },
];

export const CATALOGUE_TOUT = () => [...CATALOGUE, ...OUTILS_METIERS];

export const FAMILLES = [
  { nom: 'accès aux fichiers', membres: ['filesystem', 'desktop-commander', 'server-filesystem'] },
  { nom: 'navigateur automatique', membres: ['playwright', 'playwright-mcp', 'puppeteer', 'browser'] },
  { nom: 'Blender', membres: ['blender-mcp', 'blendmcp'] },
];

export function catalogueComplet() {
  const perso = lireJson('catalogue-perso.json', []);
  return [...CATALOGUE_TOUT().filter(x => !perso.some(p => p.id === x.id)), ...perso];
}

export function cheminConfigClaude() {
  return process.platform === 'win32' ? join(process.env.APPDATA || '', 'Claude', 'claude_desktop_config.json')
    : process.platform === 'darwin' ? join(homedir(), 'Library', 'Application Support', 'Claude', 'claude_desktop_config.json')
      : join(homedir(), '.config', 'Claude', 'claude_desktop_config.json');
}

async function existeCommande(c) {
  try { await exec(process.platform === 'win32' ? 'where' : 'which', [c], { windowsHide: true }); return true; } catch { return false; }
}

export async function environnement() {
  const env = { commandes: {}, apps: {}, mcp: {}, modeles: [], moteur: null };
  const cmds = new Set(['ollama', 'uvx', 'git', 'winget', 'npx', 'blender', 'lms', ...catalogueComplet().map(o => o.commande).filter(Boolean)]);
  await Promise.all([...cmds].map(async c => { env.commandes[c] = await existeCommande(c); }));
  for (const c of ['uvx', ...catalogueComplet().filter(o => o.type === 'python').map(o => o.commande)]) env.commandes[c] ||= !!programmeUv(c);
  const wingetLocal = join(process.env.LOCALAPPDATA || '', 'Microsoft', 'WindowsApps', 'winget.exe');
  if (!env.commandes.winget && existsSync(wingetLocal)) env.commandes.winget = wingetLocal;
  const pf = [process.env.ProgramFiles, process.env['ProgramFiles(x86)']].filter(Boolean);
  env.apps.blender = env.commandes.blender || pf.some(p => existsSync(join(p, 'Blender Foundation')) || existsSync(join(p, 'Steam', 'steamapps', 'common', 'Blender')))
    || existsSync(join(process.env.LOCALAPPDATA || '', 'Programs', 'Blender Foundation'));
  env.apps.office = pf.some(p => existsSync(join(p, 'Microsoft Office', 'root', 'Office16', 'WINWORD.EXE')) || existsSync(join(p, 'Microsoft Office', 'Office16', 'WINWORD.EXE')));
  env.chemins = {};
  const bases = [...pf, join(process.env.LOCALAPPDATA || '', 'Programs')];
  for (const o of catalogueComplet()) if (o.chemins?.length) env.chemins[o.id] = o.chemins.some(c => bases.some(b => existsSync(join(b, c))));
  const { cheminLms } = await import('./reglages.mjs');
  if (cheminLms() !== 'lms') env.commandes.lms = true; // installé par Bionic, hors PATH
  env.apps.lmstudio = env.commandes.lms || existsSync(join(process.env.LOCALAPPDATA || '', 'Programs', 'LM Studio'));
  try { env.mcp = JSON.parse(readFileSync(cheminConfigClaude(), 'utf8')).mcpServers || {}; } catch {}
  try { env.moteur = await moteurLocal({ force: true }); env.modeles = env.moteur?.modeles || []; } catch {}
  return env;
}

// uv et ce qu'il installe : Windows ne les ajoute au PATH que pour les fenêtres ouvertes APRÈS l'installation. Léo les cherche donc à leur place.
export function programmeUv(nom, { existe = existsSync, maison = homedir(), env = process.env } = {}) {
  const f = process.platform === 'win32' ? `${nom}.exe` : nom;
  return [join(maison, '.local', 'bin', f), ...(env.LOCALAPPDATA ? [join(env.LOCALAPPDATA, 'Microsoft', 'WinGet', 'Links', f)] : [])].find(p => existe(p)) || null;
}

export function estInstalle(o, env) {
  if (o.app) return !!env.apps[o.app];
  if (o.id === 'lmstudio') return !!env.apps.lmstudio;
  if (o.chemins?.length && env.chemins?.[o.id]) return true;
  if (o.type === 'python') return !!env.commandes[o.commande];
  if (o.type === 'logiciel') return !!(o.commande && env.commandes[o.commande]);
  if (o.type === 'modele') { const [n, t] = o.modele.split(':'); return (env.modeles || []).some(m => m.startsWith(n) && (!t || m.includes(t))); }
  if (o.type === 'mcp') return Object.keys(env.mcp || {}).some(k => k === o.id || FAMILLES.some(f => f.membres.includes(k) && f.membres.includes(o.id)));
  if (o.type === 'depot') return espaces().some(e => existsSync(join(e, o.dossier || o.id)));
  return false;
}

function requisManquants(o, env) {
  const tout = catalogueComplet();
  return (o.requiert || []).filter(r => {
    if (r === 'office') return !env.apps.office;
    const x = tout.find(y => y.id === r);
    return x ? !estInstalle(x, env) : false;
  });
}

export function commandeVisible(o) {
  if (o.type === 'logiciel') return o.winget ? `winget install --id ${o.winget}` : null;
  if (o.type === 'python') return `uv tool install ${o.paquet}`;
  if (o.type === 'modele') return `ollama pull ${o.modele}`;
  if (o.type === 'mcp') return `${o.serveur.command} ${o.serveur.args.join(' ')}`;
  if (o.type === 'depot') return `git clone ${o.depot}`;
  return null;
}

// Pour chaque outil : déjà sur ton PC, à installer, ou inutile pour toi (et pourquoi).
const MOTEURS_LOCAUX = ['ollama', 'lmstudio', 'jan'];
export function pertinence(o, env, profil = config().profil || {}) {
  if (estInstalle(o, env)) return { statut: 'installe', raison: 'Déjà sur ton PC.' };
  if (o.requiert?.includes('office') && !env.apps?.office) return { statut: 'inutile', raison: 'Il marche avec Microsoft Office, qui n’est pas sur ton PC.' };
  if (!encoreValable({ donnees: { id: o.id } })) return { statut: 'inutile', raison: 'Léo réfléchit avec un cerveau en ligne. Une IA installée sur ton PC ne sert que si tu veux travailler sans internet.' };
  if (MOTEURS_LOCAUX.includes(o.id)) {
    const autre = MOTEURS_LOCAUX.filter(id => id !== o.id).map(outil).find(x => x && estInstalle(x, env));
    if (autre) return { statut: 'inutile', raison: `Tu as déjà ${autre.nom}, qui fait la même chose.` };
  }
  const miens = profil.metiers || [];
  if (o.metiers?.length && !o.proposePar && miens.length && !o.metiers.some(m => miens.includes(m)))
    return { statut: 'inutile', raison: `Sert surtout pour : ${o.metiers.map(m => METIERS[m]?.nom || m).join(', ')}. Ce n’est pas ton métier (dis-moi si ça change).` };
  const manque = requisManquants(o, env);
  return { statut: 'a-installer', raison: manque.length ? `Il faut d’abord : ${manque.map(r => outil(r)?.nom || (r === 'office' ? 'Microsoft Office' : r)).join(', ')}.` : '' };
}

// Ce que Léo possède et ce qui lui manque.
export function inventaire(env) {
  const tout = catalogueComplet();
  const outils = tout.map(o => ({
    id: o.id, nom: o.nom, categorie: o.categorie || 'Autre', prix: o.prix, type: o.type, logo: o.logo || null, lien: o.lien,
    pourquoi: o.pourquoi, details: o.details || '', proposePar: o.proposePar || null, commande: commandeVisible(o),
    installe: estInstalle(o, env), manque: requisManquants(o, env).map(r => tout.find(x => x.id === r)?.nom || (r === 'office' ? 'Microsoft Office' : r)),
    ...pertinence(o, env), tarif: o.tarif || null,
  }));
  const connus = new Set(tout.map(o => o.id));
  const autres = Object.keys(env.mcp).filter(k => !connus.has(k) && !['leo', 'dis-leo', 'mandat'].includes(k));
  return {
    moteur: env.moteur ? { nom: env.moteur.nom, modele: env.moteur.modele } : null,
    outils, autresOutilsIA: autres,
    possede: outils.filter(o => o.installe).length, manque: outils.filter(o => !o.installe).length,
    compte: { installe: outils.filter(o => o.statut === 'installe').length, 'a-installer': outils.filter(o => o.statut === 'a-installer').length, inutile: outils.filter(o => o.statut === 'inutile').length },
  };
}

// L'inventaire avec les prix dans ta monnaie, au taux du jour.
export async function inventaireAvecPrix(env) {
  const { monnaie, texteTarif } = await import('../tarifs.mjs');
  const inv = inventaire(env);
  const m = await monnaie();
  for (const o of inv.outils) { const src = outil(o.id) || o; o.prixTexte = texteTarif(src, m); o.tarifNote = src.tarif?.note || ''; }
  inv.monnaie = { devise: m.devise, nom: m.nom, explication: m.explication };
  // Par famille d'outils : le meilleur gratuit (le premier du catalogue, choisi par Léo) et le moins cher des payants.
  const parMois = t => t ? (t.periode === 'unique' ? t.montant / 24 : t.periode === 'an' ? t.montant / 12 : t.montant) : Infinity;
  const familles = {};
  for (const o of inv.outils) if (o.statut !== 'inutile') (familles[o.categorie] ||= []).push(o);
  for (const l of Object.values(familles)) {
    if (l.length < 2) continue;
    const g = l.find(o => o.prix === 'gratuit');
    if (g) { g.choix = 'gratuit'; g.choixRaison = `Meilleur choix gratuit en ${g.categorie.toLowerCase()}`; }
    const p = l.filter(o => o.prix !== 'gratuit' && o.tarif).sort((a, b) => parMois(a.tarif) - parMois(b.tarif))[0];
    if (p) { p.choix = 'pas-cher'; p.choixRaison = `Le moins cher des payants en ${p.categorie.toLowerCase()}`; }
  }
  return inv;
}

const etiquette = { gratuit: 'Gratuit', freemium: 'Gratuit au début, payant ensuite (tu paies toi-même)', payant: 'Payant (tu paies toi-même, Léo ne paie jamais)' };

export function analyser(env) {
  const cartes = [];
  for (const o of catalogueComplet()) {
    if (estInstalle(o, env)) continue;
    if (o.requiert?.includes('office') && !env.apps.office) continue;
    if (o.id === 'blender-mcp' && !env.apps.blender) continue;
    if (o.type === 'modele' && !env.commandes.ollama) continue;
    if (!encoreValable({ donnees: { id: o.id } })) continue; // pas d'IA locale poussée : le cerveau en ligne suffit
    if (o.id === 'ollama' && env.apps.lmstudio) continue;
    if (o.id === 'lmstudio' && env.commandes.ollama) continue;
    if (['jan', 'qwen35-9b', 'blender', 'lmstudio'].includes(o.id) && !o.proposePar) continue; // visibles dans Équipement, pas poussés
    if (o.metiers && !o.proposePar && !o.metiers.some(m => (config().profil.metiers || []).includes(m))) continue; // outils d'un métier : seulement si c'est le tien
    const manque = requisManquants(o, env).map(r => catalogueComplet().find(x => x.id === r)?.nom || r);
    cartes.push({
      cle: 'outil:' + o.id,
      titre: (o.type === 'lien' ? `Découvrir ${o.nom} ?` : `Installer ${o.nom} ?`) + (o.proposePar ? ` (conseillé par ${o.proposePar})` : ''),
      resume: `${o.pourquoi} ${etiquette[o.prix] || ''}.${manque.length ? ` Il faut d’abord : ${manque.join(', ')}.` : ''}`,
      details: [o.lien, commandeVisible(o) ? 'Commande : ' + commandeVisible(o) : null].filter(Boolean),
      prix: o.prix, besoinReseau: o.type !== 'lien', donnees: { id: o.id },
    });
  }
  const ordre = { gratuit: 0, freemium: 1, payant: 2 };
  cartes.sort((a, b) => (ordre[a.prix] ?? 0) - (ordre[b.prix] ?? 0));
  for (const f of FAMILLES) {
    const presents = Object.keys(env.mcp).filter(k => f.membres.includes(k));
    if (presents.length < 2) continue;
    const [garder, ...autres] = presents;
    cartes.unshift({
      cle: 'doublon:' + presents.join('+'),
      titre: `Doublon : ${presents.join(' et ')}`,
      resume: `Ils font la même chose (${f.nom}). Mettre ${autres.join(', ')} en pause et garder ${garder} ? C’est réversible.`,
      details: presents, besoinReseau: false, donnees: { pause: autres },
    });
  }
  return cartes;
}

export async function preparer({ env } = {}) {
  env = env || await environnement();
  // Les outils « page ouverte » : s'ils sont maintenant installés, Léo le constate.
  const { cartes: toutes } = await import('../store.mjs');
  for (const c of toutes().filter(c => c.module === 'boutique' && c.statut === 'verifier')) {
    const o = outil(c.donnees.id);
    if (o && estInstalle(o, env)) { majCarte(c.id, { statut: 'fait', resultat: { message: `${o.nom} est bien installé.` } }); suggerer(o.id, env); }
  }
  return analyser(env);
}

// --- Une autre IA (ChatGPT, Claude, Qwen…) recommande un outil à Léo ---
export const MCP_COMMANDES = ['npx', 'uvx', 'node', 'python', 'docker'];
// Arguments d'un serveur MCP proposé par une IA extérieure : seulement des formes simples et sans danger.
// (Les fiches du catalogue de base ne passent jamais par ici : elles sont écrites et relues à la main.)
//  - npx / uvx : « [-y] paquet[@version] », un seul paquet, rien d'autre ;
//  - node : un seul fichier .js ou .mjs, sans « .. » ;
//  - python / docker : jamais de code en ligne (-c), de module lancé (-m), de dossier partagé (-v, --volume, --mount)
//    ni d'accès à la machine (--privileged, --network=host, --pid=host).
const PAQUET = /^(?:@[a-z0-9][\w.-]*\/)?[a-z0-9][\w.-]*(?:@[\w.-]+)?$/i;
const INTERDITS_PY_DOCKER = new Set(['-m', '-c', '--privileged', '-v', '--volume', '--mount', '--network=host', '--net=host', '--pid=host']);
export function argumentsMcpRefuses(commande, args) {
  const refus = 'Arguments MCP refusés : forme non autorisée pour une IA extérieure.';
  if (commande === 'npx' || commande === 'uvx') {
    const reste = args[0] === '-y' ? args.slice(1) : args;
    return reste.length === 1 && PAQUET.test(reste[0]) ? null : refus;
  }
  if (commande === 'node') return args.length === 1 && /\.m?js$/i.test(args[0]) && !args[0].includes('..') && !args[0].startsWith('-') ? null : refus;
  if (commande === 'python' || commande === 'docker') {
    for (let i = 0; i < args.length; i++) {
      const a = args[i].toLowerCase();
      if (INTERDITS_PY_DOCKER.has(a)) return refus;
      if (/^--(volume|mount|privileged)(=|$)/.test(a) || /^--(network|net|pid)=host$/.test(a)) return refus;
      if (['--network', '--net', '--pid'].includes(a) && String(args[i + 1] || '').toLowerCase() === 'host') return refus;
      if (commande === 'python' && /^-[a-z]*[mc]/i.test(args[i])) return refus; // -m / -c collés à d'autres options (-Im, -cprint…)
      if (commande === 'docker' && /^-v./.test(args[i])) return refus; // -v/dossier:/dans
    }
    return null;
  }
  return refus;
}

export function validerProposition(p) {
  const types = ['logiciel', 'modele', 'mcp', 'depot', 'lien'];
  if (!p?.nom || String(p.nom).length > 80) throw new Error('Il faut un nom (80 caractères max).');
  if (!types.includes(p.type)) throw new Error(`Type inconnu. Possibles : ${types.join(', ')}.`);
  if (!['gratuit', 'freemium', 'payant'].includes(p.prix || 'gratuit')) throw new Error('prix : gratuit, freemium ou payant.');
  if (!/^https:\/\/[\w.-]+\.[a-z]{2,}(\/\S*)?$/i.test(p.lien || '')) throw new Error('Il faut un lien https vers la page officielle.');
  const id = String(p.id || p.nom).toLowerCase().normalize('NFD').replace(/[̀-ͯ]/g, '').replace(/[^a-z0-9]+/g, '-').replace(/^-|-$/g, '').slice(0, 40);
  const o = { id, nom: String(p.nom), categorie: p.categorie || ({ mcp: 'Outil pour IA', logiciel: 'Logiciel', modele: 'Modèle IA', depot: 'Projet GitHub', lien: 'Service en ligne' })[p.type], prix: p.prix || 'gratuit', type: p.type, lien: p.lien,
    pourquoi: String(p.pourquoi || '').slice(0, 300) || 'Recommandé par une IA.', details: String(p.details || '').slice(0, 1200), logo: /^https:\/\//.test(p.logo || '') ? p.logo : null };
  if (p.type === 'logiciel') { if (!/^[\w.+-]{3,80}$/.test(p.winget || '')) throw new Error('Il faut l’identifiant winget (ex. Ollama.Ollama).'); o.winget = p.winget; o.commande = /^[\w.-]{1,40}$/.test(p.commande || '') ? p.commande : null; }
  if (p.type === 'modele') { if (!/^[\w.:/-]{2,60}$/.test(p.modele || '')) throw new Error('Nom de modèle invalide (ex. qwen3.5:4b).'); o.modele = p.modele; o.requiert = ['ollama']; }
  if (p.type === 'mcp') {
    const s = p.serveur || {};
    if (!MCP_COMMANDES.includes(s.command)) throw new Error(`Commande MCP refusée. Autorisées : ${MCP_COMMANDES.join(', ')}.`);
    if (!Array.isArray(s.args) || s.args.some(a => typeof a !== 'string' || !/^[\w@./:=+-]{1,120}$/.test(a))) throw new Error('Arguments MCP invalides.');
    const refus = argumentsMcpRefuses(s.command, s.args);
    if (refus) throw new Error(refus);
    o.serveur = { command: s.command, args: [...s.args] };
  }
  if (p.type === 'depot') {
    if (!/^https:\/\/(github\.com|gitlab\.com|codeberg\.org)\/[\w.-]+\/[\w.-]+?(\.git)?$/.test(p.depot || '')) throw new Error('Dépôt : lien GitHub, GitLab ou Codeberg en https.');
    o.depot = p.depot; o.dossier = p.depot.split('/').pop().replace(/\.git$/, '');
  }
  return o;
}

// ---------- Anti-sosie : UNE seule règle pour tout Dis Léo ----------
// Un nom « presque pareil » à un outil du catalogue de base (0llama, Ollama2, Оllama avec un O cyrillique,
// O l l a m a…) peut être un faux outil. On simplifie le texte : minuscules, accents retirés, lettres
// « sosies » (cyrillique, grec) ramenées à leur lettre latine, 0→o, 1→l, 3→e, 5→s, espaces et signes retirés.
const SOSIES = { 'а': 'a', 'в': 'b', 'е': 'e', 'ё': 'e', 'к': 'k', 'м': 'm', 'н': 'h', 'о': 'o', 'р': 'p', 'с': 'c', 'т': 't', 'у': 'y', 'х': 'x', 'і': 'i', 'ї': 'i', 'ј': 'j', 'ѕ': 's', 'ԁ': 'd', 'ӏ': 'l', 'ɡ': 'g',
  'α': 'a', 'β': 'b', 'ε': 'e', 'ι': 'i', 'κ': 'k', 'ν': 'v', 'ο': 'o', 'ρ': 'p', 'τ': 't', 'υ': 'u', 'χ': 'x', 'ı': 'i', 'ℓ': 'l' };
export const simplifierNom = s => Array.from(String(s ?? '').normalize('NFKD').toLowerCase().replace(/[\u0300-\u036f]/g, ''))
  .map(c => SOSIES[c] || c).join('').replace(/[^a-z0-9]/g, '')
  .replace(/0/g, 'o').replace(/1/g, 'l').replace(/3/g, 'e').replace(/5/g, 's');
// Distance d'édition (petite, pour repérer « olama », « Ollama2 »).
function distance(a, b) {
  if (Math.abs(a.length - b.length) > 2) return 3;
  const d = Array.from({ length: a.length + 1 }, (_, i) => [i, ...Array(b.length).fill(0)]);
  for (let j = 1; j <= b.length; j++) d[0][j] = j;
  for (let i = 1; i <= a.length; i++) for (let j = 1; j <= b.length; j++)
    d[i][j] = Math.min(d[i - 1][j] + 1, d[i][j - 1] + 1, d[i - 1][j - 1] + (a[i - 1] === b[j - 1] ? 0 : 1));
  return d[a.length][b.length];
}
// L'outil du catalogue de base auquel ce texte ressemble (ou null). Ne dit PAS si c'est exact :
// c'est à l'appelant de vérifier d'abord l'égalité exacte (id ou nom).
export function approchant(texte) {
  const s = simplifierNom(texte);
  if (!s) return null;
  return CATALOGUE_TOUT().find(o => [o.id, o.nom].some(x => {
    const k = simplifierNom(x);
    return k && (k === s || (s.length >= 4 && distance(s, k) <= 2) || (k.length >= 4 && (s.includes(k) || k.includes(s))));
  })) || null;
}

// Le nom donné par le client MCP (clientInfo.name, choisi par lui) : sans caractères invisibles ni de contrôle, 40 caractères au plus.
const INVISIBLES = /[\u0000-\u001f\u007f\u200b-\u200f\u202a-\u202e\u2066-\u2069\ufeff]/g;
const sansInvisibles = s => String(s ?? '').replace(INVISIBLES, '').replace(/\s+/g, ' ').trim();
export const nomClient = s => Array.from(sansInvisibles(s)).slice(0, 40).join('').trim() || 'sans nom';

// Une IA extérieure conseille un outil (outil MCP leo_proposer_outil). Rien n'est écrit dans catalogue-perso.json
// avant ton oui : la fiche attend sur la carte (donnees.outil) et agir() l'enregistre puis l'installe.
//  - outil du catalogue (même id, ou même nom) : on reprend SA fiche, jamais un mélange avec celle de l'IA ;
//  - outil hors catalogue : carte marquée horsCatalogue, licence et source non vérifiées ;
//  - dans les deux cas, la carte n'entre jamais dans « Tout accepter » (voir aPart dans moteur.mjs).
export function proposer(p, parQui = 'une IA') {
  const qui = nomClient(parQui);
  const v = validerProposition(p);
  const nom = String(p?.nom || '').trim().toLowerCase();
  const connu = CATALOGUE_TOUT().find(x => x.id === v.id) || CATALOGUE_TOUT().find(x => x.nom.toLowerCase() === nom);
  const o = connu ? { ...connu, proposePar: qui } : { ...v, proposePar: qui };
  // Hors catalogue mais avec un nom qui ressemble à un outil connu (ou des lettres non latines) : on prévient.
  const sosie = connu ? null : approchant(o.nom) || approchant(o.id);
  const bizarre = !connu && !sosie && /[^\x20-\x7e]/.test(o.nom);
  const [carte] = ajouterCartes([{
    module: 'boutique', cle: 'outil:' + o.id,
    titre: `IA extérieure (${qui}) te conseille ${sansInvisibles(o.nom)}`,
    resume: `${o.pourquoi} ${etiquette[o.prix]}.`,
    details: [o.lien, commandeVisible(o) ? 'Commande : ' + commandeVisible(o) : null,
      ...(connu ? [] : ['Licence : non vérifiée (proposé hors catalogue)', 'Source : non vérifiée']),
      sosie ? `Attention : ce nom ressemble à ${sosie.nom}, mais ce n’est pas lui.` : null,
      bizarre ? 'Attention : ce nom contient des lettres inhabituelles. Vérifie que c’est le bon outil.' : null].filter(Boolean),
    prix: o.prix, besoinReseau: o.type !== 'lien',
    donnees: connu ? { id: o.id, proposePar: qui } : { id: o.id, outil: o, horsCatalogue: true },
  }]);
  return { outil: o, carte };
}

// Sur ton oui : seule une fiche HORS catalogue entre dans catalogue-perso.json (pas avant le oui).
// Un outil du catalogue de base n'est jamais recopié (pas de copie figée qui vieillirait) : on renvoie sa fiche de base.
// La fiche hors catalogue est revalidée (la carte vit dans un fichier qu'on a pu modifier).
function enregistrerProposition(d) {
  const connu = CATALOGUE_TOUT().find(x => x.id === d.id);
  if (connu) return connu;
  if (!d.outil) return null; // ancienne carte : la fiche est déjà dans catalogue-perso.json
  const v = validerProposition(d.outil);
  if (v.id !== d.id || CATALOGUE_TOUT().some(x => x.id === v.id)) throw new Error('Fiche de l’outil incohérente.');
  const o = { ...v, proposePar: nomClient(d.outil.proposePar || 'une IA') };
  const perso = lireJson('catalogue-perso.json', []).filter(x => x.id !== o.id);
  perso.push(o);
  ecrireJson('catalogue-perso.json', perso);
  return o;
}

// catalogueComplet : les outils conseillés par une IA remplacent leur version de base (ils gardent « conseillé par »).
export function outil(id) { return catalogueComplet().find(x => x.id === id); }

// --- Installation, avec progression visible ---
function modifierConfigClaude(fn) {
  const f = cheminConfigClaude();
  const brut = existsSync(f) ? readFileSync(f, 'utf8') : '{}';
  if (existsSync(f)) copyFileSync(f, f + '.avant-leo.bak');
  const j = JSON.parse(brut);
  j.mcpServers = j.mcpServers || {};
  fn(j);
  writeFileSync(f, JSON.stringify(j, null, 2));
}

import { ouvrir } from '../navigateur.mjs';

async function installer(o, t, env) {
  if (o.type === 'lien') { ouvrir(o.lien); return { message: `J’ai ouvert la page de ${o.nom}.` }; }
  if (o.type === 'logiciel') {
    const winget = env.commandes.winget === true ? 'winget' : env.commandes.winget;
    if (process.platform === 'win32' && winget && o.winget) {
      travaux.etape(t, 'Téléchargement et installation avec Windows (winget)…', 2);
      await travaux.commande(t, winget, ['install', '--id', o.winget, '-e', '--accept-package-agreements', '--accept-source-agreements']);
      return `${o.nom} est installé.`;
    }
    travaux.etape(t, 'Installation automatique indisponible : j’ouvre la page officielle.', 50);
    ouvrir(o.lien);
    return { aVerifier: true, message: `Page de ${o.nom} ouverte : télécharge-le et installe-le, puis dis-moi « c’est installé » et je vérifierai.` };
  }
  if (o.type === 'python') {
    const uv = programmeUv('uv') || ((await existeCommande('uv')) ? 'uv' : null);
    if (!uv) throw new Error('Il faut d’abord uv, le petit outil qui installe les programmes Python (Léo te le propose).');
    travaux.etape(t, `Installation de ${o.nom}…`, 5);
    await travaux.commande(t, uv, ['tool', 'install', o.paquet]);
    return `${o.nom} est installé. Rien d’autre à faire : Léo s’en sert tout seul.`;
  }
  if (o.type === 'modele') {
    if (!env.commandes.ollama) throw new Error('Il faut d’abord Ollama pour télécharger ce modèle.');
    travaux.etape(t, `Téléchargement du modèle ${o.modele}…`, 1);
    await travaux.commande(t, 'ollama', ['pull', o.modele]);
    return `${o.nom} est prêt. Léo l’utilisera pour te comprendre et rédiger, hors ligne.`;
  }
  if (o.type === 'mcp') {
    travaux.etape(t, `Vérification de « ${o.serveur.command} »…`, 20);
    if (!env.commandes[o.serveur.command] && !(await existeCommande(o.serveur.command))) throw new Error(`« ${o.serveur.command} » manque. Installe d’abord ce qu’il faut (Léo te le propose).`);
    travaux.etape(t, 'Ajout à Claude Desktop (sauvegarde de ta configuration avant)…', 60);
    modifierConfigClaude(j => { j.mcpServers[o.id] = o.serveur; });
    travaux.etape(t, 'Je me branche à ce nouvel outil pour apprendre ce qu’il sait faire…', 80);
    let appris = '';
    try { appris = '\n' + resumeCapacites(o.nom, await decouvrir(o.id, o.serveur)); }
    catch (e) { appris = `\nJe n’ai pas encore pu le découvrir (${e.message}). Je réessaierai.`; }
    return `${o.nom} est ajouté. Redémarre Claude Desktop pour que tes IA l’utilisent.${appris}${suggerer(o.id, env)}`;
  }
  if (o.type === 'depot') {
    const base = espaces()[0];
    if (!base) throw new Error('Déclare d’abord un espace autorisé dans config.json.');
    travaux.etape(t, `Copie du dépôt dans ${base}…`, 1);
    await travaux.commande(t, 'git', ['clone', '--progress', o.depot, join(base, o.dossier)]);
    return `Dépôt copié dans ${join(base, o.dossier)}.`;
  }
  throw new Error('Type d’installation inconnu.');
}

// Après une installation, Léo propose ce qui va bien avec (sans rien installer).
export function suggerer(idInstalle, env) {
  env = env || { commandes: {}, apps: {}, mcp: serveursConnus(cheminConfigClaude()), modeles: [] };
  const suite = catalogueComplet().filter(x => (x.apres || []).includes(idInstalle) && !estInstalle(x, env));
  if (!suite.length) return '';
  ajouterCartes(suite.map(x => ({
    module: 'boutique', cle: 'outil:' + x.id, titre: `Installer ${x.nom} ?`, resume: `Va bien avec ce que tu viens d’installer. ${x.pourquoi}`,
    details: [x.lien, commandeVisible(x) ? 'Commande : ' + commandeVisible(x) : null].filter(Boolean), prix: x.prix, besoinReseau: x.type !== 'lien', donnees: { id: x.id },
  })));
  return `\nPour aller plus loin, je te propose aussi : ${suite.map(x => x.nom).join(', ')}.`;
}

// Léo apprend ce que savent faire tous les outils MCP déjà branchés.
export async function apprendreTout() {
  const serveurs = Object.entries(serveursConnus(cheminConfigClaude())).filter(([k]) => !['leo', 'dis-leo', 'mandat'].includes(k));
  const res = await Promise.all(serveurs.map(async ([nom, srv]) => {
    try { return { nom, outils: await decouvrir(nom, srv) }; } catch (e) { return { nom, erreur: e.message }; }
  }));
  return res;
}

// fiche : la fiche exacte à installer (module « outils-proposes » : celle du catalogue de base, déjà vérifiée).
export function lancerInstallation(id, { carteId, env, installeur = installer, fiche = null } = {}) {
  const o = fiche && fiche.id === id ? fiche : outil(id);
  if (!o) throw new Error('Outil inconnu.');
  const t = travaux.creer(o.type === 'lien' ? `Ouvrir ${o.nom}` : `Installer ${o.nom}`, { outil: id, carte: carteId || null });
  (async () => {
    try {
      env = env || await environnement();
      const r = await installeur(o, t, env);
      const message = typeof r === 'string' ? r : r.message;
      travaux.finir(t, true, message);
      if (carteId) majCarte(carteId, { statut: r?.aVerifier ? 'verifier' : 'fait', resultat: { message } });
      if (o.type !== 'mcp') suggerer(o.id, env);
    } catch (e) {
      travaux.finir(t, false, e.message);
      if (carteId) majCarte(carteId, { statut: 'echec', erreur: e.message });
    }
  })();
  return t;
}

// ctx : ce que le moteur passe ({ reseau, reglages }). Les tests y ajoutent ctx.installeur et ctx.env
// (un faux installeur et un faux environnement : aucune vraie commande).
export async function agir(carte, ctx = {}) {
  const d = carte.donnees;
  if (d.pause) {
    modifierConfigClaude(j => {
      j.leoEnPause = j.leoEnPause || {};
      for (const k of d.pause) { j.leoEnPause[k] = j.mcpServers[k]; delete j.mcpServers[k]; }
    });
    return { message: `${d.pause.join(', ')} mis en pause. Redémarre Claude Desktop. C’est réversible.` };
  }
  let fiche = null;
  if (d.outil || d.proposePar) {
    // Une fiche incohérente n'est pas une panne : on refuse calmement, sans leçon d'échec.
    try { fiche = enregistrerProposition(d); } catch { return { refuse: true, message: 'Fiche de l’outil incohérente : je n’installe rien.' }; }
  }
  const t = lancerInstallation(d.id, { carteId: carte.id, ...(fiche ? { fiche } : {}),
    ...(typeof ctx.installeur === 'function' ? { installeur: ctx.installeur } : {}), ...(ctx.env ? { env: ctx.env } : {}) });
  return { enCours: true, travail: t.id, message: `${t.titre} : c’est parti, regarde la progression.` };
}

// Léo utilise un cerveau en ligne par défaut : les cartes « installer une IA locale » n'ont plus
// lieu d'être, sauf si l'utilisateur veut travailler hors ligne.
export function encoreValable(c) {
  const local = ['ollama', 'lmstudio', 'jan', 'qwen35-4b', 'qwen35-9b'].includes(c.donnees?.id);
  if (!local || c.donnees?.pourVoir) return true; // séance 29 : demandé pour voir des photos sur le PC
  try { return !!lireJson('config.json', {}).ia?.horsLigne; } catch { return true; }
}
