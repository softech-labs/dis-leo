// Les agents de Léo : Léo est le chef d'équipe. Il découpe une mission, confie chaque tâche à l'agent
// le plus adapté (ses propres agents, tes cerveaux branchés, les agents installés sur ton PC), suit
// l'avancement, assemble le résultat — et te dit quel agent ajouter quand il en manque un.
// Règle : un agent en ligne qu'on ne peut pas piloter (Harvey, Apollo…) reçoit un brief prêt à coller ;
// Léo ne se connecte jamais à ta place et ne paie rien.
import { execFile } from 'node:child_process';
import { executerSansShell } from './lancer.mjs';
import { mkdtempSync, writeFileSync } from 'node:fs';
import { join } from 'node:path';
import { tmpdir } from 'node:os';
import { randomUUID } from 'node:crypto';
import { config, lireJson, ecrireJson } from './store.mjs';
import { noter } from './bureau.mjs';
import { ABONNEMENTS } from './tarifs.mjs';
import { EN_LIGNE, MOTEURS } from './ia.mjs';
import { detecter, resume, preparer as preparerDonneesPerso } from './donnees-perso.mjs';

// Compétences : le vocabulaire commun entre les missions et les agents.
export const COMPETENCES = {
  redaction: 'Écrire (textes, mails, posts)', recherche: 'Chercher sur le web', code: 'Programmer', prospection: 'Trouver des clients',
  juridique: 'Droit et contrats', comptabilite: 'Comptabilité et devis', terminal: 'Commandes sur le PC', tests: 'Tester et vérifier', securite: 'Sécurité', video: 'Vidéo et montage', voix: 'Voix et audio', design: 'Design et présentations',
  donnees: 'Analyser des données', automatisation: 'Automatiser', fichiers: 'Ranger et retrouver des fichiers', planification: 'Planifier un projet',
};

// type : interne (Léo lui-même) · cerveau (une IA branchée) · cli (agent installé sur ton PC, Léo le pilote)
//        · web (agent en ligne : Léo prépare le brief, tu le lances) · framework (pour construire tes propres agents)
export const CATALOGUE = [
  // Les agents de Léo, toujours là
  { id: 'leo-chef', nom: 'Léo (chef d’équipe)', type: 'interne', domaine: '', competences: ['planification'], fait: 'Découpe la mission, choisit les agents, vérifie et assemble.', ouvert: true, gratuit: true },
  { id: 'leo-web', nom: 'Léo Recherche', type: 'interne', domaine: '', competences: ['recherche'], fait: 'Cherche sur le web et résume avec les sources.', ouvert: true, gratuit: true },
  { id: 'leo-fichiers', nom: 'Léo Fichiers', type: 'interne', domaine: '', competences: ['fichiers'], fait: 'Retrouve, range et organise tes fichiers et projets.', ouvert: true, gratuit: true },
  { id: 'leo-studio', nom: 'Léo Studio', type: 'interne', domaine: '', competences: ['video'], fait: 'Analyse et monte tes vidéos (FFmpeg, Remotion).', ouvert: true, gratuit: true },
  { id: 'leo-comptable', nom: 'Léo Comptable', type: 'interne', domaine: '', competences: ['donnees', 'comptabilite'], fait: 'Budgets, devis, factures, calculs justes en FCFA ou en euros (skill budget-et-devis).', ouvert: true, gratuit: true },
  { id: 'leo-terminal', nom: 'Léo Terminal', type: 'interne', domaine: '', competences: ['automatisation', 'terminal'], fait: 'Prépare les commandes pour ton PC et ouvre un terminal pour toi (connexion de Claude Code, Codex…). Il ne lance rien de risqué sans ton oui.', ouvert: true, gratuit: true },
  { id: 'leo-testeur', nom: 'Léo Testeur', type: 'interne', domaine: '', competences: ['tests'], fait: 'Teste le travail des autres : relit le code, cherche les bugs et les cas oubliés, vérifie que tout marche.', ouvert: true, gratuit: true },
  { id: 'leo-securite', nom: 'Léo Sécurité', type: 'interne', domaine: '', competences: ['securite'], fait: 'Vérifie la sécurité : clés et mots de passe exposés, failles (OWASP), données personnelles, actions risquées.', ouvert: true, gratuit: true },
  // Agents à piloter depuis ton PC (ligne de commande)
  { id: 'claude-code', nom: 'Claude Code', editeur: 'Anthropic', type: 'cli', commande: 'claude', args: ['-p'], domaine: 'claude.com', competences: ['code', 'redaction', 'donnees'], fait: 'Agent de code très solide : lit un projet, propose et écrit du code.', ouvert: false, gratuit: false, installer: 'npm install -g @anthropic-ai/claude-code', lien: 'https://claude.com/product/claude-code' },
  { id: 'codex', nom: 'Codex CLI', editeur: 'OpenAI', type: 'cli', commande: 'codex', args: ['exec', '--skip-git-repo-check', '--sandbox', 'read-only', '--color', 'never', '-'], domaine: 'openai.com', competences: ['code', 'redaction'], fait: 'Agent de code d’OpenAI dans le terminal.', ouvert: true, gratuit: false, installer: 'npm install -g @openai/codex', lien: 'https://github.com/openai/codex' },
  { id: 'gemini-cli', nom: 'Gemini CLI', editeur: 'Google', type: 'cli', commande: 'gemini', args: [], domaine: 'gemini.google.com', competences: ['code', 'recherche', 'redaction'], fait: 'Agent de Google dans le terminal, avec un quota gratuit via ton compte Google.', ouvert: true, gratuit: 'partiel', installer: 'npm install -g @google/gemini-cli', lien: 'https://github.com/google-gemini/gemini-cli' },
  { id: 'aider', nom: 'Aider', editeur: 'Open source', type: 'cli', commande: 'aider', args: ['--message-file', 'consigne.txt', '--yes-always', '--no-git', '--dry-run'], domaine: 'aider.chat', competences: ['code'], fait: 'Programme à deux dans ton dépôt Git, avec n’importe quelle IA.', ouvert: true, gratuit: true, installer: 'pip install aider-install && aider-install', lien: 'https://aider.chat' },
  { id: 'open-interpreter', nom: 'Open Interpreter', editeur: 'Open source', type: 'cli', commande: 'interpreter', domaine: 'openinterpreter.com', competences: ['donnees', 'automatisation'], fait: 'Exécute du code sur ton PC pour analyser des fichiers ou automatiser.', ouvert: true, gratuit: true, installer: 'pip install open-interpreter', lien: 'https://github.com/openinterpreter/open-interpreter' },
  { id: 'opencode', nom: 'OpenCode', editeur: 'Open source', type: 'cli', commande: 'opencode', domaine: 'opencode.ai', competences: ['code'], fait: 'Agent de code open source dans le terminal, branchable sur n’importe quelle IA (y compris gratuite).', ouvert: true, gratuit: true, installer: 'npm install -g opencode-ai', lien: 'https://opencode.ai' },
  { id: 'goose', nom: 'Goose', editeur: 'Block (open source)', type: 'framework', domaine: 'block.github.io', competences: ['automatisation', 'code'], fait: 'Agent open source qui agit sur ton PC (fichiers, terminal, applis) avec l’IA de ton choix.', ouvert: true, gratuit: true, lien: 'https://github.com/block/goose' },
  // Frameworks et plateformes open source (pour bâtir tes propres agents)
  { id: 'n8n', nom: 'n8n', editeur: 'Open source', type: 'framework', domaine: 'n8n.io', competences: ['automatisation'], fait: 'Automatisations et agents IA en blocs visuels, auto-hébergeable.', ouvert: true, gratuit: true, lien: 'https://n8n.io' },
  { id: 'crewai', nom: 'CrewAI', editeur: 'Open source', type: 'framework', domaine: 'crewai.com', competences: ['automatisation', 'code'], fait: 'Construire des équipes d’agents en Python.', ouvert: true, gratuit: true, lien: 'https://github.com/crewAIInc/crewAI' },
  { id: 'browser-use', nom: 'Browser Use', editeur: 'Open source', type: 'framework', domaine: 'browser-use.com', competences: ['automatisation', 'recherche'], fait: 'Un agent qui navigue sur les sites web comme un humain.', ouvert: true, gratuit: true, lien: 'https://github.com/browser-use/browser-use' },
  { id: 'openhands', nom: 'OpenHands', editeur: 'Open source', type: 'framework', domaine: 'all-hands.dev', competences: ['code'], fait: 'Agent développeur autonome (dans Docker).', ouvert: true, gratuit: true, lien: 'https://github.com/All-Hands-AI/OpenHands' },
  { id: 'sellbird', nom: 'Sellbird', editeur: 'Open source (ex-Harvey)', type: 'framework', domaine: 'sellbird.ai', competences: ['prospection'], fait: 'Agent commercial open source : trouve les entreprises et les décideurs, vérifie les emails, écrit des messages personnalisés et prépare les relances. Chaque mail attend ton accord. Tourne sur ton PC avec Claude Code ou Codex.', ouvert: true, gratuit: true, lien: 'https://github.com/ethanplusai/sellbird', installer: 'git clone https://github.com/ethanplusai/sellbird.git' },
  { id: 'anythingllm', nom: 'AnythingLLM', editeur: 'Open source', type: 'framework', domaine: 'anythingllm.com', competences: ['recherche', 'donnees'], fait: 'Discute avec tes documents (PDF, Word, sites) en privé, avec une IA locale ou en ligne.', ouvert: true, gratuit: true, lien: 'https://anythingllm.com' },
  { id: 'perplexica', nom: 'Perplexica', editeur: 'Open source', type: 'framework', domaine: 'github.com', competences: ['recherche'], fait: 'Moteur de recherche IA open source (alternative gratuite à Perplexity), à installer chez toi.', ouvert: true, gratuit: true, lien: 'https://github.com/ItzCrazyKns/Perplexica' },
  // Agents en ligne : Léo prépare le brief, tu les lances
  { id: 'apollo', nom: 'Apollo.io', type: 'web', domaine: 'apollo.io', competences: ['prospection'], fait: 'Base de prospects B2B et séquences d’emails : trouver des clients par secteur, pays, poste.', ouvert: false, gratuit: 'partiel', lien: 'https://www.apollo.io' },
  { id: 'clay', nom: 'Clay', type: 'web', domaine: 'clay.com', competences: ['prospection', 'donnees'], fait: 'Enrichit une liste de prospects (contacts, entreprise) avec des agents IA.', ouvert: false, gratuit: 'partiel', lien: 'https://www.clay.com' },
  { id: 'lindy', nom: 'Lindy', type: 'web', domaine: 'lindy.ai', competences: ['automatisation', 'prospection'], fait: 'Assistants IA sans code pour mails, agenda, prospection.', ouvert: false, gratuit: 'partiel', lien: 'https://www.lindy.ai' },
  { id: 'relevance', nom: 'Relevance AI', type: 'web', domaine: 'relevanceai.com', competences: ['automatisation', 'prospection'], fait: 'Équipes d’agents IA sans code (ventes, support).', ouvert: false, gratuit: 'partiel', lien: 'https://relevanceai.com' },
  { id: 'harvey', nom: 'Harvey', type: 'web', domaine: 'harvey.ai', competences: ['juridique'], fait: 'IA juridique pour cabinets d’avocats et services juridiques (sur devis, pour les entreprises). Ce n’est pas un outil pour trouver des clients.', ouvert: false, gratuit: false, lien: 'https://www.harvey.ai' },
  { id: 'perplexity', nom: 'Perplexity', type: 'web', domaine: 'perplexity.ai', competences: ['recherche'], fait: 'Recherche web avec sources citées.', ouvert: false, gratuit: 'partiel', lien: 'https://www.perplexity.ai' },
  { id: 'chatgpt-agent', nom: 'ChatGPT (mode agent)', editeur: 'OpenAI', type: 'web', domaine: 'chatgpt.com', competences: ['recherche', 'automatisation', 'redaction'], fait: 'Agent qui navigue et agit sur le web dans ChatGPT (offres payantes).', ouvert: false, gratuit: false, lien: 'https://chatgpt.com' },
  { id: 'manus', nom: 'Manus', type: 'web', domaine: 'manus.im', competences: ['recherche', 'automatisation'], fait: 'Agent général qui mène des tâches longues sur le web.', ouvert: false, gratuit: 'partiel', lien: 'https://manus.im' },
  { id: 'gamma', nom: 'Gamma', type: 'web', domaine: 'gamma.app', competences: ['design'], fait: 'Présentations et pages web générées à partir d’un texte.', ouvert: false, gratuit: 'partiel', lien: 'https://gamma.app' },
  { id: 'elevenlabs', nom: 'ElevenLabs', type: 'web', domaine: 'elevenlabs.io', competences: ['voix'], fait: 'Voix off réalistes et doublage, en français aussi.', ouvert: false, gratuit: 'partiel', lien: 'https://elevenlabs.io' },
  { id: 'heygen', nom: 'HeyGen', type: 'web', domaine: 'heygen.com', competences: ['video'], fait: 'Vidéos avec avatar parlant.', ouvert: false, gratuit: 'partiel', lien: 'https://www.heygen.com' },
  { id: 'lovable', nom: 'Lovable', type: 'web', domaine: 'lovable.dev', competences: ['code', 'design'], fait: 'Crée une application web à partir d’une description.', ouvert: false, gratuit: 'partiel', lien: 'https://lovable.dev' },
];
const AV = (nom, ton = 'Dark') => { const t = ton.toLowerCase(); return `https://cdn.jsdelivr.net/gh/microsoft/fluentui-emoji@main/assets/${encodeURIComponent(nom)}/${ton}/3D/${nom.toLowerCase().replace(/ /g, '_')}_3d_${t}.png`; };
export const SERVICES = [
  { id: 'direction', nom: 'Direction de projet', mission: 'Organiser, concevoir, décider' },
  { id: 'commercial', nom: 'Service commercial', mission: 'Trouver des clients' },
  { id: 'dev', nom: 'Développement', mission: 'Construire tes applis et sites' },
  { id: 'recherche', nom: 'Recherche et veille', mission: 'Chercher, vérifier, résumer' },
  { id: 'com', nom: 'Communication et studio', mission: 'Vidéos, voix, présentations' },
  { id: 'admin', nom: 'Administration et finances', mission: 'Fichiers, comptes, commandes' },
  { id: 'qualite', nom: 'Qualité et sécurité', mission: 'Tester, protéger, valider' },
  { id: 'juridique', nom: 'Juridique', mission: 'Contrats et droit' },
];
const POSTES = {
  'leo-web': ['Documentaliste', 'recherche', AV('Woman detective', 'Medium-Dark')], 'perplexity': ['Analyste web', 'recherche', AV('Man scientist', 'Medium')], 'perplexica': ['Analyste web (open source)', 'recherche', AV('Woman scientist', 'Dark')], 'anythingllm': ['Archiviste documentaire', 'recherche', AV('Woman teacher', 'Medium')], 'manus': ['Enquêteur', 'recherche', AV('Man detective', 'Medium-Dark')], 'chatgpt-agent': ['Assistant polyvalent', 'recherche', AV('Man office worker', 'Default')],
  'leo-fichiers': ['Coursier et archiviste', 'admin', AV('Man factory worker', 'Medium-Dark')], 'leo-comptable': ['Comptable', 'admin', AV('Woman office worker', 'Dark')], 'leo-terminal': ['Technicien informatique', 'admin', AV('Man mechanic', 'Dark')], 'n8n': ['Responsable des automatisations', 'admin', AV('Woman mechanic', 'Medium')], 'lindy': ['Assistante de direction', 'admin', AV('Woman office worker', 'Medium')], 'open-interpreter': ['Opérateur PC', 'admin', AV('Man mechanic', 'Medium')], 'goose': ['Opérateur PC (open source)', 'admin', AV('Woman mechanic', 'Dark')],
  'leo-studio': ['Monteuse vidéo', 'com', AV('Woman artist', 'Dark')], 'elevenlabs': ['Voix off', 'com', AV('Woman singer', 'Medium-Dark')], 'heygen': ['Présentateur vidéo', 'com', AV('Man singer', 'Dark')], 'gamma': ['Graphiste présentations', 'com', AV('Man artist', 'Medium')],
  'sellbird': ['Commerciale (prospection)', 'commercial', AV('Woman office worker', 'Medium-Dark')], 'apollo': ['Chargé de prospects', 'commercial', AV('Man office worker', 'Dark')], 'clay': ['Analyste commercial', 'commercial', AV('Woman technologist', 'Medium')], 'relevance': ['Responsable ventes', 'commercial', AV('Man office worker', 'Medium-Dark')],
  'claude-code': ['Développeuse senior', 'dev', AV('Woman technologist', 'Medium-Dark')], 'codex': ['Développeur', 'dev', AV('Man technologist', 'Dark')], 'gemini-cli': ['Développeuse', 'dev', AV('Woman technologist', 'Dark')], 'aider': ['Développeur (binôme)', 'dev', AV('Man technologist', 'Medium')], 'opencode': ['Développeur (open source)', 'dev', AV('Man technologist', 'Medium-Dark')], 'openhands': ['Développeur autonome', 'dev', AV('Woman technologist', 'Light')], 'lovable': ['Intégrateur web', 'dev', AV('Man technologist', 'Light')], 'crewai': ['Architecte d’équipes', 'dev', AV('Man scientist', 'Dark')], 'browser-use': ['Navigateur web', 'recherche', AV('Woman detective', 'Dark')],
  'harvey': ['Juriste', 'juridique', AV('Man judge', 'Medium-Dark')],
  'leo-testeur': ['Testeuse qualité', 'qualite', AV('Woman scientist', 'Medium-Dark')], 'leo-securite': ['Responsable sécurité', 'qualite', AV('Man health worker', 'Dark')], 'webapp-testing': ['Testeur web', 'qualite', AV('Man scientist', 'Dark')],
};
const CONSEIL = [AV('Woman teacher', 'Medium-Dark'), AV('Man teacher', 'Dark'), AV('Woman scientist', 'Dark'), AV('Man scientist', 'Medium')];
// ---------- Organigramme unique : l'équipe de Léo et celle de Claude dans les mêmes 8 services ----------
// Chaque service a un responsable. Par défaut : celui-ci (s'il est dans l'équipe), sinon le premier membre
// de l'équipe de Léo ou de Claude, sinon un renfort. Le patron peut en nommer un autre (choisirResponsable).
export const RESPONSABLES_DEFAUT = Object.freeze({ direction: 'sa-chef-de-projet', commercial: null, dev: 'sa-architecte', recherche: 'leo-web', com: 'leo-studio', admin: 'leo-comptable', qualite: 'sa-testeur', juridique: null });
export const FAMILLES = Object.freeze({ leo: 'Équipe de Léo', claude: 'Équipe de Claude', renfort: 'Renfort' });
export const familleDe = a => a.type === 'sousagent' ? 'claude' : ['interne', 'cerveau', 'perso'].includes(a.type) || a.perso ? 'leo' : 'renfort';
export function organigramme(equipe = [], choix = {}) {
  return SERVICES.map(s => {
    const membres = equipe.filter(a => a.service === s.id && a.id !== 'leo-chef');
    const est = id => !!id && membres.some(a => a.id === id);
    const proche = membres.find(a => familleDe(a) !== 'renfort') || membres[0];
    const responsable = est(choix[s.id]) ? choix[s.id] : est(RESPONSABLES_DEFAUT[s.id]) ? RESPONSABLES_DEFAUT[s.id] : proche?.id || null;
    return { ...s, responsable, nomme: est(choix[s.id]), membres: membres.map(a => a.id), equipes: { leo: membres.filter(a => familleDe(a) === 'leo').length, claude: membres.filter(a => familleDe(a) === 'claude').length, renfort: membres.filter(a => familleDe(a) === 'renfort').length } };
  });
}
export const PATRON = { nom: 'Toi', poste: 'Directeur', visage: AV('Man in tuxedo', 'Dark') };
export const LEO = { nom: 'Léo', poste: 'Chef de cabinet', visage: '/icone-512.png' };
// ---------- Sous-agents partagés avec Claude Code (.claude/agents/*.md) ----------
// Une seule définition par agent : Claude Code les utilise comme sous-agents, et Léo les fait travailler
// lui aussi — avec Claude Code s'il est connecté, sinon gratuitement avec tes cerveaux branchés.
import { readdirSync as lireDossier, readFileSync as lireFichier, existsSync as existe } from 'node:fs';
import { fileURLToPath as versChemin } from 'node:url';
const VISAGES_SA = { 'chef-de-projet': AV('Woman office worker', 'Medium-Dark'), architecte: AV('Man scientist', 'Dark'), 'dev-moteur': AV('Man technologist', 'Medium-Dark'), 'dev-interface': AV('Woman technologist', 'Dark'), testeur: AV('Woman scientist', 'Medium-Dark'), explorateur: AV('Woman detective', 'Medium-Dark'), 'avis-exterieur': AV('Man judge', 'Medium-Dark'), securite: AV('Man health worker', 'Dark'), relecteur: AV('Man teacher', 'Dark'), documentaliste: AV('Woman teacher', 'Medium'), entraineur: AV('Man teacher', 'Medium-Dark') };
const COMP_SERVICE = { direction: ['planification'], dev: ['code'], qualite: ['tests', 'securite'], com: ['redaction'], commercial: ['prospection'], recherche: ['recherche'], admin: ['automatisation'], juridique: ['juridique'] };
export function sousAgents() {
  const dossiers = [versChemin(new URL('../.claude/agents', import.meta.url))];
  try { for (const p of lireJson('projets.json', [])) dossiers.push(join(p.dossier, '.claude', 'agents')); } catch {}
  const vus = new Map();
  for (const d of dossiers) {
    if (!existe(d)) continue;
    for (const f of lireDossier(d).filter(x => x.endsWith('.md'))) {
      try {
        const t = lireFichier(join(d, f), 'utf8'), fm = /^---\r?\n([\s\S]*?)\r?\n---\r?\n?([\s\S]*)$/.exec(t); if (!fm) continue;
        const meta = Object.fromEntries(fm[1].split(/\r?\n/).map(l => /^(\w[\w-]*)\s*:\s*(.*)$/.exec(l)).filter(Boolean).map(m => [m[1], m[2].trim()]));
        if (!meta.name || vus.has(meta.name)) continue;
        const service = meta.service || 'dev';
        const comp = meta.name === 'testeur' ? ['tests'] : meta.name === 'securite' ? ['securite'] : meta.name === 'relecteur' ? ['tests'] : meta.name === 'architecte' ? ['planification'] : COMP_SERVICE[service] || ['redaction'];
        vus.set(meta.name, { id: 'sa-' + meta.name, nom: meta.poste || meta.name, editeur: 'Sous-agent (Claude Code + Léo)', type: 'sousagent', sousAgent: meta.name, consignes: fm[2].trim().slice(0, 4000), modeleClaude: meta.model || 'sonnet', moteur: meta.moteur || '', competences: comp, fait: meta.description || '', poste: meta.poste || meta.name, service, visage: VISAGES_SA[meta.name] || AV('Man office worker', 'Medium-Dark'), ouvert: true, gratuit: true, domaine: '' });
      } catch {}
    }
  }
  return [...vus.values()];
}
const PROFIL_COMPETENCES = { dev: ['code', 'automatisation', 'donnees', 'prospection'], video: ['video', 'voix', 'design'], graphisme: ['design'], bureau: ['redaction', 'donnees', 'design'], etudes: ['recherche', 'redaction'], reseaux: ['redaction', 'video', 'prospection'] };

const etat = () => {
  const e = { perso: [], ...lireJson('agents.json', { equipe: [], retires: [], missions: [] }) };
  if (!Array.isArray(e.fiches)) e.fiches = []; // fichier abîmé ou ancien : pas de fiches plutôt qu'une erreur
  return e;
};
const sauver = e => ecrireJson('agents.json', e);
let installesCache = null, installesQuand = 0;
async function installes() {
  if (installesCache && Date.now() - installesQuand < 60000) return installesCache;
  const cmds = CATALOGUE.filter(a => a.type === 'cli');
  const ok = await Promise.all(cmds.map(a => new Promise(r => execFile(process.platform === 'win32' ? 'where' : 'which', [a.commande], { windowsHide: true, timeout: 4000 }, e => r(!e)))));
  installesCache = new Set(cmds.filter((_, i) => ok[i]).map(a => a.id)); installesQuand = Date.now(); return installesCache;
}

// Les cerveaux branchés deviennent des agents de l'équipe.
async function cerveaux() {
  const { etatCerveaux } = await import('./ia.mjs');
  const e = await etatCerveaux();
  return [...(e.local ? [{ id: 'cerveau-local', nom: `${e.local.nom} (sur ton PC)`, type: 'cerveau', domaine: '', competences: ['redaction', 'recherche', 'planification', 'donnees'], fait: 'IA locale : gratuite et privée.', ouvert: true, gratuit: true }] : []),
    ...e.enLigne.filter(x => x.branche && !x.sansPrive).map(x => ({ id: 'cerveau-' + x.id, nom: x.nom.replace(/\s*\(.*\)/, ''), type: 'cerveau', fournisseur: x.id, modele: x.modele, domaine: new URL(x.pageCle).hostname.replace(/^(www|build|platform|console)\./, ''), competences: ['redaction', 'recherche', 'planification', 'donnees', 'code'], fait: `Cerveau branché (${x.modele || 'modèle par défaut'}).`, ouvert: false, gratuit: x.tarif === 'gratuit' ? true : x.tarif === 'essai' ? 'partiel' : false }))];
}

// ---------- Postes pour agents gratuits (séance 16) ----------
// Des sièges dans le bureau pour les cerveaux en ligne gratuits (ou en essai), les IA locales et les agents web gratuits.
// Ces postes reçoivent des tâches neutres : rien de personnel ne part vers un service en ligne sans ton oui.
export const REGLE_POSTES = 'Ces postes ne reçoivent que des tâches neutres : rien de personnel ne part sans ton oui.';
export function postes(equipe = [], local = null) {
  const dans = id => equipe.some(a => a.id === id);
  const nomLocal = typeof local === 'string' ? local : local?.nom || null;
  return {
    regle: REGLE_POSTES,
    // Un siège par service en ligne gratuit ou en essai ; occupé quand le cerveau est branché ET dans l'équipe.
    // (pas FreeLLMAPI : une mission peut contenir du privé, et Léo ne lui donne que des questions générales)
    enLigne: EN_LIGNE.filter(f => !f.sansPrive && ['gratuit', 'essai'].includes(f.tarif?.mode)).map(f => {
      const occupe = dans('cerveau-' + f.id);
      return { id: f.id, nom: f.nom, gratuit: f.tarif.mode === 'gratuit' ? true : 'essai', occupe, agent: occupe ? 'cerveau-' + f.id : null, quota: f.quota, limites: f.limites, pageCle: f.pageCle };
    }),
    // Les IA qui tournent sur ton PC : occupé si c'est celle que Léo a trouvée.
    local: MOTEURS.map(x => ({ nom: x.nom, occupe: !!nomLocal && nomLocal === x.nom })),
    // Les agents web gratuits (ou gratuits avec des limites) : Léo leur prépare un brief, tu les lances.
    web: CATALOGUE.filter(a => a.type === 'web' && (a.gratuit === true || a.gratuit === 'partiel')).map(a => ({ id: a.id, nom: a.nom, lien: a.lien || null, gratuit: a.gratuit, dansEquipe: dans(a.id) })),
  };
}

// Score de priorité : ton métier, ce dont tu parles souvent, ce qui est déjà prêt.
function besoinsDetectes() {
  const p = config().profil || {}, compte = {};
  for (const m of p.metiers || []) for (const c of PROFIL_COMPETENCES[m] || []) compte[c] = (compte[c] || 0) + 2;
  let textes = ''; try { textes = lireJson('conversations.json', []).slice(-150).map(e => e.moi).join(' ').toLowerCase(); } catch {}
  const MOTS = { prospection: /client|prospect|lead|vendre|clients/g, code: /code|bug|appli|api|site|deploy/g, video: /vid[ée]o|montage|tiktok|reel/g, juridique: /contrat|juridique|avocat|droit|cgv/g, recherche: /cherche|veille|compare|trouve/g, redaction: /[ée]cri|r[ée]dige|mail|post|lettre/g, design: /pr[ée]sentation|slide|logo|design/g, voix: /voix|audio|podcast/g, donnees: /excel|donn[ée]es|tableau|chiffres/g, automatisation: /automati|programme|chaque (jour|semaine)/g };
  for (const [c, re] of Object.entries(MOTS)) { const n = (textes.match(re) || []).length; if (n) compte[c] = (compte[c] || 0) + Math.min(4, Math.ceil(n / 3)); }
  return compte;
}
export async function vue() {
  if (!menageFait) { menageFait = true; try { menageFiches(); } catch { /* le ménage ne bloque jamais la page */ } }
  const e = etat(), inst = await installes(), cv = await cerveaux(), besoins = besoinsDetectes();
  let local = null; try { local = await (await import('./ia.mjs')).moteurLocal(); if (local?.enLigne) local = null; } catch { /* pas d'IA locale */ }
  const perso = (e.perso || []).map(p => ({ ...p, type: p.lien ? 'web' : 'perso', perso: true, editeur: 'Créé par toi', domaine: p.lien ? (() => { try { return new URL(p.lien).hostname; } catch { return ''; } })() : '', fait: p.instructions.slice(0, 160), ouvert: false, gratuit: true }));
  const sa = sousAgents();
  const tous = [...CATALOGUE, ...cv, ...perso, ...sa].map(a => {
    const pret = a.type === 'sousagent' || a.perso || a.type === 'interne' || a.type === 'cerveau' || (a.type === 'cli' && inst.has(a.id));
    const dansEquipe = (a.type === 'sousagent' && !(e.sortis || []).includes(a.id)) || a.perso || a.type === 'interne' || a.type === 'cerveau' || (a.type === 'cli' && pret && !(e.sortis || []).includes(a.id)) || e.equipe.includes(a.id);
    const poids = a.competences.map(c => besoins[c] || 0).sort((x, y) => y - x);
    const score = (poids[0] || 0) * 1.5 + poids.slice(1).reduce((t, x) => t + x * 0.5, 0) + (pret ? 2 : 0) + (a.ouvert ? 0.5 : 0) + (a.gratuit === true ? 1 : a.gratuit === 'partiel' ? 0.5 : 0);
    const raison = pret && a.type === 'cli' ? 'Déjà installé sur ton PC' : a.competences.filter(c => besoins[c]).length ? `Utile pour : ${a.competences.filter(c => besoins[c]).map(c => COMPETENCES[c].toLowerCase()).join(', ')}` : 'Rien dans ton travail actuel ne le demande';
    const [poste, service, visage] = a.type === 'sousagent' ? [a.poste, a.service, a.visage] : a.type === 'cerveau' ? (k => [(k % 2 ? 'Conseiller' : 'Conseillère') + ' IA', 'conseil', CONSEIL[k % CONSEIL.length]])(cv.indexOf(cv.find(x => x.id === a.id))) : a.perso ? [a.poste || 'Agent sur mesure', a.service || 'admin', AV(a.genre === 'homme' ? 'Man office worker' : 'Woman office worker', 'Medium-Dark')] : POSTES[a.id] || ['Agent', 'admin', AV('Man office worker', 'Default')];
    return { ...a, poste, service, visage, args: undefined, commande: a.commande, logo: a.domaine ? `https://www.google.com/s2/favicons?domain=${a.domaine}&sz=64` : null, pret, dansEquipe, score: Math.round(score * 10) / 10, raison };
  }).filter(a => !e.retires.includes(a.id))
    // Un sous-agent partagé remplace le poste interne équivalent (pas de doublon dans le bureau).
    .filter(a => !(a.id === 'leo-testeur' && sa.some(x => x.sousAgent === 'testeur')) && !(a.id === 'leo-securite' && sa.some(x => x.sousAgent === 'securite')));
  const hors = tous.filter(a => !a.dansEquipe).sort((a, b) => b.score - a.score);
  const equipe = tous.filter(a => a.dansEquipe).map(a => ({ ...a, famille: familleDe(a) }));
  return {
    equipe, organigramme: organigramme(equipe, e.responsables || {}), familles: FAMILLES, postes: postes(equipe, local),
    prioritaires: hors.filter(a => a.score >= 4), aEnvisager: hors.filter(a => a.score >= 1.5 && a.score < 4), pasUtiles: hors.filter(a => a.score < 1.5),
    services: SERVICES, patron: PATRON, leo: LEO, moteur: config().agents?.moteur || 'auto',
    besoins: Object.entries(besoins).sort((a, b) => b[1] - a[1]).map(([c, n]) => ({ competence: c, nom: COMPETENCES[c], poids: n })),
    missions: e.missions.slice(-12).reverse(),
    fiches: e.fiches.slice(-10).reverse().map(avecEnCours),
  };
}
export function ajouter(id) {
  const e = etat(); if (!CATALOGUE.some(a => a.id === id)) throw new Error('Agent inconnu.');
  e.equipe = [...new Set([...e.equipe, id])];
  for (const f of e.fiches) if (f.statut === 'ouverte' && f.agent?.id === id) f.temporaire = false; // embauché pour de bon
  e.retires = e.retires.filter(x => x !== id); e.sortis = (e.sortis || []).filter(x => x !== id);
  sauver(e); noter({ qui: id, nom: CATALOGUE.find(a => a.id === id)?.nom, quoi: 'embauche', texte: 'rejoint l’équipe' });
}
export function enregistrerPerso({ id, nom, instructions, competences, lien }) {
  nom = String(nom || '').trim().slice(0, 50); instructions = String(instructions || '').trim().slice(0, 3000);
  competences = (competences || []).filter(c => COMPETENCES[c]);
  if (!nom || !instructions || !competences.length) throw new Error('Il faut un nom, un rôle et au moins une compétence.');
  if (lien && !/^https:\/\/[\w.-]+\.[a-z]{2,}(\/\S*)?$/i.test(lien)) throw new Error('Lien invalide (il doit commencer par https://).');
  const e = etat(); const a = { id: id && e.perso.some(x => x.id === id) ? id : 'perso-' + randomUUID().slice(0, 8), nom, instructions, competences, lien: lien || null };
  e.perso = [...e.perso.filter(x => x.id !== a.id), a]; sauver(e); return a;
}
// Le patron nomme le responsable d'un service, parmi les membres de ce service (ou revient au choix par défaut avec id vide).
export async function choisirResponsable(service, id) {
  const s = SERVICES.find(x => x.id === service); if (!s) throw new Error('Service inconnu.');
  const v = await vue(), e = etat(), choix = { ...(e.responsables || {}) };
  if (!id) delete choix[service];
  else {
    const a = v.equipe.find(x => x.id === id && x.service === service && x.id !== 'leo-chef');
    if (!a) throw new Error('Cet agent ne fait pas partie de ce service.');
    choix[service] = id; noter({ qui: id, nom: a.nom, quoi: 'responsable', texte: `devient responsable : ${s.nom}` });
  }
  e.responsables = choix; sauver(e);
  return organigramme(v.equipe, choix).find(x => x.id === service);
}
export function supprimerPerso(id) { const e = etat(); e.perso = e.perso.filter(x => x.id !== id); sauver(e); }
export function retirer(id) { const e = etat(); e.equipe = e.equipe.filter(x => x !== id); if (e.responsables) e.responsables = Object.fromEntries(Object.entries(e.responsables).filter(([, v]) => v !== id)); e.sortis = [...new Set([...(e.sortis || []), id])]; sauver(e); noter({ qui: id, nom: CATALOGUE.find(a => a.id === id)?.nom || e.perso?.find(a => a.id === id)?.nom, quoi: 'depart', texte: 'quitte l’équipe' }); }

// ---------- Missions ----------
const missions = new Map();
// Ce qu'il faut pour relancer une mission (texte complet, agent et compétence d'une embauche) : en mémoire vive
// SEULEMENT, jamais dans agents.json. Léo redémarré : la relance demande de décrire à nouveau la mission.
const relances = new Map();
const MAX_RELANCES = 30;
const DEMARRAGE = Date.now(); // une fiche ouverte avant ce moment appartient à une session de Léo qui est fermée
export const missionsEnCours = () => [...missions.values()].filter(m => m.statut === 'en-cours'); // pour prévenir avant d'éteindre Léo
export const lireMission = id => missions.get(id) || etat().missions.find(m => m.id === id);
const court = (t, n) => { t = String(t || '').trim(); return t.length > n ? t.slice(0, n - 1) + '…' : t; };

// Une étape sait de quelles autres elle a besoin (apres) : celles qui n'attendent rien partent en même temps, 3 au plus (séance 31).
const EN_MEME_TEMPS = 3;
// « prépare X : une affiche, un message et un planning » : la personne a déjà découpé elle-même. Pas besoin d'un cerveau (30 secondes gagnées sur un
// PC ordinaire), et ces morceaux n'ont pas besoin l'un de l'autre.
const LIVRABLE = /\b(?:affiches?|messages?|plannings?|textes?|posts?|slogans?|e-?mails?|lettres?|listes?|plans?|budgets?|devis|pr[ée]sentations?|articles?|annonces?|calendriers?|programmes?|fiches?|guides?|scripts?|logos?|menus?|descriptions?|r[ée]sum[ée]s?|tableaux?|check-?lists?|invitations?|flyers?|discours|questionnaires?)\b/i;
export function decouper(texte) {
  const m = /^([^:\n]{8,200}?)\s*:\s*([^:\n]{12,400})$/.exec(String(texte).trim().replace(/[.!]+$/, '')); if (!m) return null;
  // « écris un mail : le projet est en retard, la livraison… » est UN travail : seuls des morceaux qui nomment chacun quelque chose à produire se partagent.
  if (/^\s*(?:[ée]cris|r[ée]dige|traduis|corrige|r[ée]sume|relis|calcule|r[ée]ponds)\b/i.test(m[1]) || /\b(?:devis|facture|e-?mail|lettre)\b/i.test(m[1])) return null;
  const l = m[2].split(/\s*[,;]\s*(?:et\s+|puis\s+)?|\s+et\s+(?=(?:une?|le|la|les|des|mon|ma|mes)\s)/i).map(x => x.trim()).filter(Boolean);
  if (l.length < 2 || l.length > 5 || !l.every(x => /^(?:une?|le|la|les|l[’']|des|mon|ma|mes|\d+|deux|trois|quatre|cinq)[\s’']*\p{L}/iu.test(x) && x.split(/\s+/).length >= 2 && x.length <= 120 && LIVRABLE.test(x))) return null;
  return l.map(x => ({ titre: court(x.charAt(0).toUpperCase() + x.slice(1), 80), competence: /\b(?:textes?|messages?|slogans?|mots?|phrases?|script)\b/i.test(x) || ['code', 'tests', 'securite', 'fichiers'].includes(competenceDe(x)) ? 'redaction' : competenceDe(x), consigne: `Pour « ${court(m[1], 200)} » : ${x}. Seulement ça ; un collègue s’occupe du reste.`, apres: [] }));
}
const VERIFIER = /v[ée]rif|valid|reli[st]|relecture|corrig|am[ée]liore/i;
async function planifier(texte, equipe, rediger, competence = null, direct = null) {
  const dit = !competence && decouper(texte); if (dit) return dit;
  const liste = Object.keys(COMPETENCES).join(', ');
  // Le cerveau de ton PC remplit des cases : dans un texte libre, son plan était presque toujours illisible, et l'équipe se réduisait à un agent.
  if (direct) {
    const r = await direct(`Tu es Léo, chef d'une équipe. Découpe cette mission en 1 à 4 étapes, le moins possible.\ntitres : ce que chaque étape produit, en une phrase courte et précise.\ncompetences : pour chaque étape, un mot parmi : ${liste}.\napres : pour chaque étape, le numéro de l'étape dont elle a besoin pour commencer, ou 0 si elle n'a besoin de rien.\n\nMission : ${texte}`);
    if (r?.titres?.length) return r.titres.slice(0, 4).map((t, i) => { const n = Number(/\d+/.exec(r.apres?.[i] || '')?.[0] || 0), c = String(r.competences?.[i] || '').toLowerCase().trim(); return { titre: court(t, 80), competence: VERIFIER.test(t) ? 'redaction' : COMPETENCES[c] ? c : 'redaction', consigne: court(t, 300), apres: ['tests', 'securite'].includes(c) || VERIFIER.test(t) ? tousAvant(i) : n > 0 && n <= i ? [n] : [] }; });
  }
  const brut = await rediger(`Tu es Léo, chef d'une équipe d'agents IA. Découpe cette mission en 1 à 6 étapes concrètes, le moins possible, dans l'ordre. Si la mission produit du code, un site ou un document à publier, termine par une étape de test (tests) ; si des données, des accès ou de l'argent sont en jeu, ajoute une étape de sécurité (securite). Pour chaque étape, choisis UNE compétence parmi : ${liste}. « apres » : les numéros des étapes dont elle a vraiment besoin pour commencer ([] si aucune : elle partira en même temps que les autres).\nRéponds UNIQUEMENT en JSON : [{"titre":"…","competence":"…","consigne":"ce que l'agent doit produire, précis","apres":[]}]\n\nMission : ${texte}`, { repli: null, critique: false, memoire: false, tache: 'planification' });
  try { const j = JSON.parse(String(brut).replace(/^[\s\S]*?\[/, '[').replace(/\][^\]]*$/, ']')); if (Array.isArray(j) && j.length) return j.slice(0, 6).map((x, i) => ({ titre: court(x.titre, 80), competence: VERIFIER.test(x.titre || '') ? 'redaction' : COMPETENCES[x.competence] ? x.competence : 'redaction', consigne: court(x.consigne || x.titre, 600),
    // Sans indication lisible, l'étape attend toutes les précédentes, comme avant. Tester, relire ou sécuriser : toujours après tout le reste.
    apres: ['tests', 'securite'].includes(x.competence) || VERIFIER.test(x.titre || '') ? tousAvant(i) : besoinsDe(x.apres, i) })); } catch {}
  return [{ titre: court(texte, 80), competence: COMPETENCES[competence] ? competence : /client|prospect/i.test(texte) ? 'prospection' : /cherche|veille|compare/i.test(texte) ? 'recherche' : 'redaction', consigne: texte, apres: [] }];
}
// « 1 », 1, « étape 1 » : des numéros d'étapes déjà passées. Tout ce qui ne se lit pas ainsi (1.5, 0, une étape d'après) → toutes les précédentes, par prudence.
export function besoinsDe(l, i) {
  if (!Array.isArray(l)) return tousAvant(i);
  const n = l.map(x => typeof x === 'number' ? x : Number(/^\D*(\d+)\D*$/.exec(String(x))?.[1] ?? NaN)); return n.every(x => Number.isInteger(x) && x >= 1 && x <= i) ? [...new Set(n)] : tousAvant(i);
}
const tousAvant = i => Array.from({ length: i }, (_, k) => k + 1);
const ORDRE_TYPE = { sousagent: -2, perso: -1, interne: 0, cli: 1, cerveau: 2, web: 3, framework: 4 };
const utilisable = a => a.type !== 'cli' || !!a.pret;
// prefere : l'agent que l'utilisateur a choisi (embauche par tâche) passe en premier là où il sait faire.
function choisir(competence, equipe, texte = '', prefere = null) {
  if ((config().agents?.moteur || 'auto') === 'gratuit') equipe = equipe.filter(a => a.gratuit === true || a.gratuit === 'partiel'); // mode gratuit : rien de payant
  if (prefere) { const p = equipe.find(a => a.id === prefere && a.competences.includes(competence) && utilisable(a)); if (p) return p; }
  const nomme = equipe.find(a => a.competences.includes(competence) && utilisable(a) && new RegExp(`\\b${a.nom.split(/[ (]/)[0].replace(/[.*+?^${}()|[\]\\]/g, '\\$&')}\\b`, 'i').test(texte));
  if (nomme) return nomme;
  if (competence === 'tests' || competence === 'securite') { const q = equipe.find(a => a.competences.includes(competence)); if (q) return q; }
  const ok = equipe.filter(a => a.competences.includes(competence) && utilisable(a)).sort((a, b) => (competence === 'redaction' || competence === 'planification' ? (a.type === 'cerveau' ? -1 : 0) - (b.type === 'cerveau' ? -1 : 0) : 0) || ORDRE_TYPE[a.type] - ORDRE_TYPE[b.type]);
  return ok[0] || null;
}
// Qui relit ? Le code et les calculs passent par la testeuse ; le reste par un autre cerveau que l'auteur.
function relecteur(e, equipe) {
  const qualite = equipe.find(a => ['sa-testeur', 'leo-testeur'].includes(a.id) && a.id !== e.agent.id);
  if (['code', 'donnees', 'comptabilite'].includes(e.competence) && qualite) return qualite;
  return equipe.find(a => a.type === 'cerveau' && a.id !== e.agent.id) || qualite || null;
}
function lancerCli(a, consigne) {
  const def = CATALOGUE.find(x => x.id === a.id);
  if (!def?.args) return Promise.resolve(null);
  const dossier = mkdtempSync(join(tmpdir(), 'leo-agent-')); // dossier vide : l'agent ne touche à aucun de tes fichiers
  writeFileSync(join(dossier, 'consigne.txt'), consigne);
  // La consigne passe par l'entrée standard (ou un fichier), jamais dans la ligne de commande : rien ne peut s'y glisser.
  return new Promise(ok => {
    const p = executerSansShell(def.commande, def.args, { cwd: dossier, windowsHide: true, timeout: 5 * 60e3, maxBuffer: 8e6 }, (e, so, se) => {
      const sortie = String(so || '').trim(), err = String(se || '') + ' ' + sortie;
      if (e || !sortie || /not logged in|please run \/login|not inside a trusted directory|unauthorized|login required/i.test(err)) return ok({ echec: /log ?in/i.test(err) ? `${def.nom} n’est pas connecté sur ce PC (lance « ${def.commande} » une fois pour te connecter)` : `${def.nom} n’a pas répondu${e?.killed ? ' (trop long)' : ''}` });
      // Codex affiche son en-tête puis « codex » suivi de la réponse : on garde la réponse.
      const m = /(?:^|\n)codex\n([\s\S]*?)(?:\ntokens used[\s\S]*)?$/.exec(sortie);
      ok({ texte: (m ? m[1] : sortie).trim() });
    });
    p.stdin?.end(consigne);
  });
}

// ---------- Garde-fou des données personnelles (séance 16) ----------
// envoi : 'oui' (tu autorises l'envoi en ligne) · 'local' (tout reste sur ton PC) · absent (Léo demande ton oui si besoin).
export const envoiValide = x => x === 'oui' || x === 'local' ? x : null;
// Les agents CLI qui travaillent VRAIMENT sur ton PC sans rien envoyer : aucun pour l'instant (liste blanche vide).
// Tous les autres (Claude Code, Codex, Gemini CLI, Aider, OpenCode, Open Interpreter…) sont « en ligne ».
const CLI_LOCAUX = new Set();
export const cliEnLigne = a => a?.type === 'cli' && !CLI_LOCAUX.has(a.id);
// Contrôle d'entrée : une demande qui contient des données personnelles ne part pas sans ton oui.
// equipe : pour compter aussi les agents CLI prêts et la recherche sur internet parmi les destinataires.
// Renvoie null (on peut démarrer) ou la réponse « oui-attendu ». Ni le journal ni la réponse ne gardent la demande.
export async function controleEnvoi(texte, envoi, equipe = null) {
  if (envoiValide(envoi)) return null;
  await preparerDonneesPerso(); // tes vrais dossiers personnels, chargés une fois
  const perso = detecter(texte);
  if (!perso.length) return null;
  const { destinationsEnLigne } = await import('./ia.mjs');
  const services = await destinationsEnLigne({ equipe: Array.isArray(equipe) ? equipe : (await vue()).equipe });
  if (!services.length) return null; // aucun service en ligne : rien ne peut partir
  noter({ qui: 'leo-chef', nom: 'Léo', quoi: 'garde-fou', statut: 'oui-attendu', texte: 'attend ton oui avant d’envoyer des données personnelles en ligne' });
  return { statut: 'oui-attendu', perso, services };
}

// Le garde-fou d'UNE mission. Tous les appels aux cerveaux passent par envoyer() :
// - une consigne avec des données personnelles (sans ton oui), ou une mission « local », reste sur le PC (moteur local seulement) ;
// - la mémoire n'est jointe QUE pour un tel appel forcé sur le PC : ailleurs, la réponse d'un moteur local nourri de
//   la mémoire pourrait ensuite partir en ligne avec le travail de l'équipe.
// verifier : ce qu'on vérifie (la partie de la consigne qui vient de toi ou du travail de l'équipe, pas nos règles fixes).
const SANS_IA_LOCALE = 'Aucune IA ne tourne sur ton PC : installe Ollama ou LM Studio, ou relance en autorisant l’envoi.';
export const LIVRABLE_BLOQUE = 'Livrable non assemblé : il attend ton oui pour partir en ligne.';
function gardeFou(m, rediger) {
  const persoDans = t => m.envoi === 'oui' ? [] : detecter(t);
  const gardeSurPC = t => m.envoi === 'local' || persoDans(t).length > 0;
  // Une étape qui ne peut pas partir en ligne et qu'aucune IA locale ne peut faire : elle attend ton oui.
  const bloquer = (e, verifier, web = false) => {
    const perso = persoDans(verifier).map(({ id, nom }) => ({ id, nom }));
    e.statut = 'oui-attendu'; e.perso = perso;
    e.resultat = web
      ? `Cette étape doit chercher sur internet${perso.length ? ` et contient des données personnelles (${resume(perso)})` : ', mais tu as demandé de tout garder sur ton PC'}. Relance la mission en autorisant l’envoi.`
      : perso.length ? `Cette étape contient des données personnelles (${resume(perso)}). Elle reste sur ton PC, mais aucune IA ne tourne sur ton PC. Relance la mission en autorisant l’envoi, ou installe une IA locale (Ollama).`
        : SANS_IA_LOCALE;
    m.attenteOui = true;
    if (perso.length) m.attentePerso = true;
    noter({ qui: 'leo-chef', nom: 'Léo', quoi: 'garde-fou', mission: m.id, etape: e.n, statut: e.statut, texte: perso.length ? 'étape gardée sur ton PC : attend ton oui avant d’envoyer des données personnelles en ligne' : 'étape gardée sur ton PC : aucune IA ne tourne sur ton PC' });
  };
  const envoyer = async (consigne, options = {}, { verifier = consigne, etape = null } = {}) => {
    const surPC = gardeSurPC(verifier);
    // La mémoire ne part qu'avec une mission entièrement gardée sur le PC : sinon ce que le moteur local
    // en tirerait pourrait repartir en ligne à l'étape suivante, à la relecture ou dans le livrable.
    const o = { ...options, memoire: m.envoi === 'local' && options.memoire !== false ? 'local' : false };
    if (surPC) o.enLigne = false;
    const r = await rediger(consigne, o);
    if (r == null && surPC && etape) bloquer(etape, verifier);
    return r;
  };
  return { persoDans, gardeSurPC, bloquer, envoyer };
}

// Relancer une mission qui attend ton oui, avec ton choix (envoi : 'oui' ou 'local').
// Une embauche repart en embauche (même agent, même travail) ; sinon, la même mission repart en entier.
export async function relancerMission(id, envoi, { lancer = lancerMission, embaucher = embaucherPourTache } = {}) {
  const r = relances.get(String(id || ''));
  if (!r) throw new Error('Relance impossible : décris à nouveau la mission.');
  if (missions.get(String(id))?.statut === 'en-cours') throw new Error('Cette mission travaille encore : attends qu’elle finisse.');
  envoi = envoiValide(envoi);
  if (!envoi) throw new Error('Choisis : autoriser l’envoi ou tout garder sur ton PC.');
  if (r.embauche && r.agent) { const x = await embaucher({ texte: r.texte, agent: r.agent, envoi }); return x?.mission || x; }
  return lancer(r.texte, { envoi, ...(r.session ? { session: r.session } : {}), ...(r.projet ? { projet: r.projet } : {}), ...(missions.get(String(id))?.attenteCode ? { envoiCode: envoi === 'oui' } : {}) });
}

// Un cerveau du PC ne fait qu'une chose à la fois : les questions passent l'une après l'autre (sinon les minuteries tournent pendant l'attente).
// Une recherche sur le web, un agent installé ou les tests, eux, avancent pendant ce temps.
function chacunSonTour() { let file = Promise.resolve(); return fn => { const p = file.then(fn, fn); file = p.catch(() => {}); return p; }; }

// Un numéro de téléphone ou une adresse e-mail que personne n'a donné est inventé : sur une affiche, il enverrait tes clients chez un inconnu.
const DATE = /(?:\b(lundi|mardi|mercredi|jeudi|vendredi|samedi|dimanche)\s+)?\b(\d{1,2}(?:er|e|ème)?\s+(?:janvier|février|mars|avril|mai|juin|juillet|août|septembre|octobre|novembre|décembre))(?:\s+20\d\d)?(?![\p{L}\d])/giu;
const PRIX = /(?<![\d.,])\d{1,3}(?:[ \u00a0\u202f.]?\d{3})*(?:,\d{1,2})?\s?(?:€|euros?\b|F\s?CFA\b|FCFA\b|\$|dollars?\b)/giu;
export function sansInvention(t, source) {
  const chiffres = x => String(x).replace(/\D/g, ''), la = chiffres(source), src = String(source).toLowerCase();
  return String(t).replace(/(?<![\w.])\+?\(?\d[\d .()-]{7,18}\d(?!\w)/g, n => { const c = chiffres(n); return c.length < 8 || c.length > 15 || la.includes(c) || la.includes(c.slice(-8)) || /^\d{4}-\d\d-\d\d$|^\d{1,3}(?: \d{3})+$/.test(n.trim()) ? n : '[ton numéro]'; })
    .replace(/[\w.+-]+@[\w-]+(?:\.[\w-]+)+/g, x => (src.includes(x.toLowerCase()) ? x : '[ton adresse e-mail]'))
    // Une date ou un prix que tu n'as pas donnés : le jour de la semaine reste, le reste devient un trou à remplir.
    .replace(DATE, (x, jour, quand) => (src.includes(quand.toLowerCase()) ? x : jour || '[date]')).replace(PRIX, x => (la.includes(chiffres(x)) ? x : '[ton prix]'));
}
// Une étape, du début à la fin : le bon agent la fait, un collègue la relit, l'auteur corrige.
function equipier({ m, texte, v, equipe, envoyer, gardeSurPC, bloquer, seul, relire, court1, filDe, ancetres, produit, seule }) {
  const faire = async e => {
    e.statut = 'en-cours'; const debut = Date.now();
    noter({ qui: e.agent?.id || 'leo-chef', nom: e.agent?.nom || 'Léo', quoi: 'etape-debut', mission: m.id, etape: e.n, statut: e.statut, texte: e.titre });
    const F = await import('./claude-equipe.mjs'), formation = e.agent ? F.formationPour(e.agent.id) + F.formationMetier(e.competence, e.agent.id, v.equipe) : '';
    // Ce qui ne change pas d'une étape à l'autre va devant : un cerveau du PC ne relit alors que la fin (séance 30).
    const fil = filDe(ancetres(e)), consigne = `Mission globale : ${texte}\n${formation}${fil ? `\nCe que l'équipe a déjà produit :\n${court(fil, 2500)}\n` : ''}\nTa tâche : ${e.consigne}`;
    // Ce qu'on vérifie : les fiches de formation, la consigne de l'étape, le travail déjà produit et la mission (pas nos règles fixes).
    const verifier = `${formation}\n${e.consigne}\n${court(fil, 2500)}\n${texte}`, surPC = gardeSurPC(verifier);
    const ctx = { verifier, etape: e };
    let r = null;
    const garder = t => produit.set(e.n, `\n## ${e.titre}\n${t}\n`);
    if (!e.agent) { e.statut = 'manque'; e.resultat = 'Aucun agent de ton équipe ne sait faire ça : voir « Agents à ajouter ».'; noter({ qui: 'leo-chef', nom: 'Léo', quoi: 'manque', mission: m.id, etape: e.n, statut: e.statut, texte: `Personne ne sait faire : ${COMPETENCES[e.competence] || e.competence}` }); return; }
    // Un agent CLI travaille chez son éditeur : une étape gardée sur le PC ne le lance pas (envoyer() prend le relais en local).
    if (cliEnLigne(e.agent) && surPC) { e.note = `${e.agent.nom} travaille en ligne : l’étape reste sur ton PC`; }
    else if (e.agent.type === 'cli') {
      const c = await lancerCli(e.agent, consigne);
      if (c?.texte) r = c.texte;
      else if (c?.echec) { e.note = c.echec + ' : un cerveau branché a pris le relais.'; e.agent = { ...e.agent, nom: `${e.agent.nom} → relais` }; }
    }
    else if (e.agent.id === 'leo-web' && gardeSurPC(`${e.consigne}\n${texte}`)) bloquer(e, `${e.consigne}\n${texte}`, true); // la recherche part sur internet
    else if (e.agent.id === 'leo-web') { const R = await import('./recherche.mjs'); const res = await R.rechercheWeb(e.consigne); r = R.texteAvecSources(await R.synthese(e.consigne, res, { redigerAvec: (c, o) => envoyer(c, o), autorises: [texte] })); } // liens permis : seulement ceux de TA mission (la consigne d'étape est écrite par l'IA)
    else if (e.agent.id === 'leo-fichiers') { const F = await import('./fichiers.mjs'); const t = await F.chercher(e.consigne, F.racines(), { max: 6 }); r = t.resultats.length ? 'Fichiers trouvés :\n' + t.resultats.map(x => `- ${x.nom} (${x.dossier})`).join('\n') : 'Aucun fichier correspondant.'; }
    else if (e.agent.type === 'sousagent') {
      const def = v.equipe.find(x => x.id === e.agent.id), mode = config().agents?.moteur || 'auto';
      const consigneSA = `Tu es le sous-agent « ${def.sousAgent} » (${def.poste}) de l'équipe de Léo.\n${def.consignes}\n\nTâche :\n${consigne}`;
      // Un sous-agent « moteur: codex » passe d'abord par un AUTRE modèle (GPT) : c'est tout l'intérêt de l'avis extérieur.
      // Mode gratuit : pas de Codex (payant), seulement Gemini CLI puis les cerveaux gratuits.
      if (def.moteur === 'codex' && !surPC) { for (const id of mode === 'gratuit' ? ['gemini-cli'] : ['codex', 'gemini-cli']) { if (r != null || !equipe.some(x => x.id === id && x.pret)) continue; const c = await lancerCli({ id }, consigneSA); if (c?.texte) { r = c.texte; e.via = id === 'codex' ? 'GPT (Codex)' : 'Gemini'; } } }
      if (r == null && !surPC && mode !== 'gratuit' && equipe.some(x => x.id === 'claude-code' && x.pret)) { const c = await lancerCli({ id: 'claude-code' }, consigneSA); if (c?.texte) { r = c.texte; e.via = 'Claude Code'; } else e.note = (c?.echec || 'Claude Code n’a pas répondu') + ' : un cerveau gratuit a pris le relais.'; }
      if (r == null) { r = await envoyer(consigneSA + `\nTermine par une ligne « MANQUE : … » (ou « MANQUE : rien »).`, { repli: null, critique: relire, tache: e.competence, ...court1 }, ctx); e.via = e.via || (surPC || seul ? 'IA de ton PC' : 'cerveau gratuit'); }
    }
    else if (e.agent.id === 'leo-testeur') r = await envoyer(`Tu es la testeuse qualité de l'équipe. Relis le travail déjà produit ligne à ligne, cherche les bugs, les cas limites oubliés, les incohérences. Donne : ✅ ce qui est bon, ❌ chaque problème avec sa correction exacte, et un verdict final (prêt / à corriger).\n\n${consigne}`, { repli: null, critique: relire, tache: 'code', ...court1 }, ctx);
    else if (e.agent.id === 'leo-securite') r = await envoyer(`Tu es le responsable sécurité de l'équipe. Vérifie le travail produit : secrets exposés (clés, mots de passe), failles (injection, XSS, permissions), données personnelles, actions irréversibles sans accord. Pour chaque risque : gravité (élevée/moyenne/faible), où, comment corriger. Si rien de grave, dis-le clairement.\n\n${consigne}`, { repli: null, critique: relire, tache: 'code', ...court1 }, ctx);
    else if (e.agent.id === 'leo-terminal') { r = await envoyer(`Tu es le technicien informatique de l'équipe. Donne les commandes exactes (Windows PowerShell) pour cette tâche, chacune avec une phrase simple qui explique ce qu'elle fait et si elle est sans risque. Ne les exécute pas : l'utilisateur les lancera ou demandera à Léo de les lancer.\n\n${consigne}`, { repli: null, critique: relire, tache: 'code', ...court1 }, ctx); if (r) e.statut = 'a-toi'; }
    else if (e.agent.id === 'leo-comptable') { let sk = ''; try { sk = (await import('./modules/atelier.mjs')).lireSkillInstallee('budget-et-devis').slice(0, 3000); } catch {} r = await envoyer(`Tu es la comptable de l'équipe. ${sk}\nTous les calculs doivent être exacts et vérifiés ligne par ligne ; montre le détail.\n\n${consigne}`, { repli: null, tache: 'donnees' }, ctx); }
    else if (e.agent.type === 'web') { r = `Brief prêt pour ${e.agent.nom} (à coller dans l’outil) :\n${e.consigne}`; e.statut = 'a-toi'; }
    // Étape gardée sur ton PC faute d'IA locale : elle attend ton oui, on passe aux suivantes.
    const enAttente = () => { if (e.statut !== 'oui-attendu') return false; garder('(Étape gardée sur ton PC : en attente de ton oui.)'); return true; };
    if (enAttente()) return;
    if (e.agent.id === 'leo-web' && /rien trouv|pas de connexion/i.test(r || '')) { e.statut = 'echec'; e.resultat = r; garder('(Recherche sans résultat fiable : ne rien inventer.)'); noter({ qui: e.agent.id, nom: e.agent.nom, quoi: 'etape-echec', mission: m.id, etape: e.n, statut: e.statut, texte: e.titre }); return; }
    const agentDef = v.equipe.find(x => x.id === e.agent.id);
    if (r == null && agentDef?.perso && agentDef.lien) { r = `Brief prêt pour ${e.agent.nom} (${agentDef.lien}) :\n${e.consigne}`; e.statut = 'a-toi'; }
    // Le titre du travail est écrit d'avance : un petit cerveau continue le texte au lieu de raconter ce qu'il va faire.
    const amorce = seul && ['redaction', 'planification'].includes(e.competence) ? `**${e.titre}**\n\n` : '', deCerveau = r == null;
    if (r == null) r = await envoyer(`Tu es l'agent « ${e.agent.nom} » de l'équipe de Léo.${agentDef?.perso ? `\nTon rôle, défini par l'utilisateur : ${agentDef.instructions}` : ''} Réalise ta tâche et rends un résultat concret et de qualité, en français, sans phrase d'introduction. Vérifie-toi avant de rendre. Termine par une ligne « MANQUE : … » si un outil, une information ou un collègue t'aurait permis de mieux faire (sinon « MANQUE : rien »).\nRÈGLE ABSOLUE : n'invente jamais de noms d'entreprises, de personnes, de contacts, de dates, de prix, de chiffres ou de sources. Si une information réelle manque, écris « [à trouver] » et indique où et comment la trouver.\n\n${consigne}`, { repli: null, critique: relire, tache: e.competence, fournisseur: agentDef?.fournisseur || null, amorce, ...court1 }, { verifier: `${verifier}\n${agentDef?.perso ? agentDef.instructions : ''}`, etape: e });
    if (r && amorce && r.startsWith(amorce)) r = r.slice(amorce.length).trim();
    if (r && deCerveau && seul) r = sansInvention(r, `${consigne}\n${agentDef?.instructions || ''}`);
    if (enAttente()) return;
    // Ce qui manque à l'agent (outil, info, collègue) : il le dit, Léo le note.
    if (r) { const mq = /\n?\s*\**MANQUE\**\s*:\s*(.+)\s*$/i.exec(r); if (mq) { r = r.slice(0, mq.index).trim(); if (!/^[«"\s]*(rien|aucun|non|-)(?![\p{L}])/iu.test(mq[1])) m.besoins.push({ agent: e.agent.nom, manque: court(mq[1], 200) }); } }
    // Relecture croisée : un collègue vérifie, l'auteur corrige (jusqu'à 2 tours). Pas pour la recherche web ni les briefs.
    if (r && !seul && e.statut === 'en-cours' && aRelire(e)) {
      e.revues = [];
      for (let tour = 1; tour <= 2; tour++) {
        const rel = relecteur(e, equipe); if (!rel) break;
        e.statut = 'revue'; e.relecteur = { id: rel.id, nom: rel.nom }; if (seule(e)) m.phase = `${rel.nom} vérifie le travail de ${e.agent.nom}`;
        noter({ qui: rel.id, nom: rel.nom, quoi: 'revue', mission: m.id, etape: e.n, statut: e.statut, texte: `vérifie le travail de ${e.agent.nom}` });
        const avis = await envoyer(`Tu es ${rel.nom}, collègue de ${e.agent.nom} dans l'équipe de Léo. Vérifie son travail avec exigence : exactitude, complétude par rapport à la demande, qualité, erreurs (code qui ne marche pas, calcul faux, info inventée).\nRéponds UNIQUEMENT en JSON : {"ok": true/false, "problemes": ["…"], "question": "une question utile à ton collègue, ou vide"}\n\nDemande : ${e.consigne}\n\nSon travail :\n${court(r, 6000)}`, { repli: null, critique: false, memoire: false, tache: e.competence, fournisseur: rel.fournisseur || null }, { verifier: `${e.consigne}\n${court(r, 6000)}\n${texte}` });
        let j = null; try { j = JSON.parse(String(avis).slice(String(avis).indexOf('{'), String(avis).lastIndexOf('}') + 1)); } catch {}
        if (!j) break;
        e.revues.push({ par: rel.nom, id: rel.id, ok: !!j.ok, problemes: (j.problemes || []).slice(0, 5).map(x => court(x, 200)), question: court(j.question || '', 200) });
        if (j.ok || !(j.problemes || []).length) break;
        const v2 = await corriger(e, r, rel.nom, j.problemes, j.question); if (v2) r = v2; else break;
      }
      e.statut = 'en-cours';
    }
    e.resultat = court((e.note ? `(${e.note})\n` : '') + (r || 'Pas de réponse de cet agent.'), 4000);
    // Relire n'est pas tester : quand rien n'a été lancé, c'est écrit en toutes lettres, au-dessus de l'avis.
    if (r && e.competence === 'tests') e.resultat = `${PAS_LANCES}\n\n${e.resultat}`;
    if (e.statut === 'en-cours') e.statut = r ? 'fait' : 'echec';
    e.ms = Date.now() - debut;
    noter({ qui: e.agent.id, nom: e.agent.nom, quoi: e.statut === 'echec' ? 'etape-echec' : 'etape-fait', mission: m.id, etape: e.n, statut: e.statut, texte: e.titre });
    garder(e.resultat);
  };
  async function corriger(e, r, qui, problemes, question = '') {
    e.statut = 'correction'; if (seule(e)) m.phase = `${e.agent.nom} corrige après la relecture de ${qui}`;
    noter({ qui: e.agent.id, nom: e.agent.nom, quoi: 'correction', mission: m.id, etape: e.n, statut: e.statut, texte: `corrige après la relecture de ${qui}` });
    const v2 = await envoyer(`Tu es « ${e.agent.nom} ». Ton collègue ${qui} a relu ton travail et signale :\n- ${problemes.join('\n- ')}${question ? `\nSa question : ${question}` : ''}\nCorrige et renvoie le travail COMPLET corrigé, sans commentaire.\n\nDemande : ${e.consigne}\n\nTon travail :\n${court(r, 6000)}`, { repli: null, critique: relire, tache: e.competence, fournisseur: v.equipe.find(x => x.id === e.agent.id)?.fournisseur || null, ...court1 }, { verifier: `${e.consigne}\n${court(r, 6000)}\n${problemes.join('\n')}\n${question || ''}\n${texte}` });
    return v2 ? v2.replace(/\n?\s*\**MANQUE\**\s*:.*$/i, '').trim() : null;
  }
  return { faire, corriger };
}

export async function lancerMission(texte, opts = {}) {
  const ia = await import('./ia.mjs'), { rediger } = ia;
  const envoi = envoiValide(opts.envoi);
  const v = await vue();
  const garde = await controleEnvoi(texte, envoi, v.equipe);
  if (garde) return garde; // rien ne démarre : pas d'id, pas de mission, pas de fiche
  // opts.session : la discussion où tu as demandé la mission dans le chat (lue au départ, pas à la fin : tu as pu changer
  // de discussion entre-temps). Lancée depuis l'onglet Agents ou un outil : aucune discussion, le livrable n'y est pas rangé.
  const sessionDemande = typeof opts.session === 'string' && opts.session ? opts.session : null;
  const projetDemande = typeof opts.projet === 'string' && opts.projet ? opts.projet : null;
  const m = { id: randomUUID().slice(0, 10), texte: court(texte, 400), quand: new Date().toISOString(), statut: 'en-cours', envoi: envoi || 'auto', etapes: [], manquants: [], besoins: [], resultat: null, artefact: null };
  const { gardeSurPC, bloquer, envoyer: envoyerDirect } = gardeFou(m, rediger);
  if (opts.fiche) { m.fiche = opts.fiche; rattacherFiche(opts.fiche, m.id); }
  missions.set(m.id, m);
  relances.set(m.id, { texte: String(texte), agent: opts.agent || null, competence: opts.competence || null, embauche: !!opts.fiche, session: sessionDemande, projet: projetDemande });
  while (relances.size > MAX_RELANCES) relances.delete(relances.keys().next().value);
  // Un agent temporaire ne travaille que pour la mission de sa fiche : on écarte ceux des AUTRES fiches ouvertes.
  const autresTemp = new Set(etat().fiches.filter(f => f.statut === 'ouverte' && f.temporaire && f.id !== opts.fiche && f.agent?.id && f.agent.id !== opts.agent).map(f => f.agent.id));
  const equipe = v.equipe.filter(a => !autresTemp.has(a.id));
  noter({ qui: 'leo-chef', nom: 'Léo', quoi: 'mission-debut', mission: m.id, statut: m.statut, texte: m.texte });
  const travailler = async () => {
    try {
      const reglages = config().ia || {}, local = await ia.moteurLocal().catch(() => null), chezToi = !!local && !local.enLigne;
      // seul : c'est le cerveau de ton PC qui écrit tout. Il est plus lent qu'un cerveau en ligne, et se faire relire par lui-même à chaque étape
      // doublait le temps, souvent pour rien (voir relireTout).
      const seul = chezToi && (reglages.priorite !== 'en-ligne' || m.envoi === 'local'), monTour = seul ? chacunSonTour() : fn => fn(), envoyer = Object.assign((...x) => monTour(() => envoyerDirect(...x)), { tour: monTour });
      const relire = reglages.reflexion === 'approfondie', court1 = seul && !relire ? { maxJetons: 700 } : {}; // critique : un texte relu par un collègue n'est pas relu en plus par son auteur
      const C = await import('./equipe-code.mjs'), cible = opts.competence && !['code', 'tests'].includes(opts.competence) ? null : await C.reconnaitre(String(texte), { projet: projetDemande, session: sessionDemande }).catch(() => null);
      if (cible) return await missionDeCode({ m, texte: String(texte), cible, C, equipe, envoyer, gardeSurPC, chezToi, seul, opts });
      m.phase = 'Léo découpe la mission…';
      const { remplir, sansSilence, liste, TEXTE } = await import('./cerveau-direct.mjs');
      const direct = seul && sansSilence(local) ? c => monTour(() => remplir(c, { titres: liste(1, 4), competences: liste(1, 4), apres: { type: 'array', items: TEXTE, minItems: 1, maxItems: 4 } }, { ou: 'local', max: 260, delaiMs: 120_000 })) : null;
      // Planification bloquée (données personnelles, pas d'IA locale) : plan de secours en une étape.
      const plan = await planifier(texte, equipe, (c, o) => envoyer(c, o, { verifier: texte }), opts.competence || null, direct);
      // Embauche par tâche : le plan contient toujours la compétence demandée (sinon la 1re étape la prend).
      if (opts.competence && COMPETENCES[opts.competence] && !plan.some(p => p.competence === opts.competence)) plan[0].competence = opts.competence;
      m.etapes = plan.map((p, i) => {
        const a = choisir(p.competence, equipe, texte, opts.agent || null);
        const ext = !a ? [...v.prioritaires, ...v.aEnvisager, ...v.pasUtiles].find(x => x.competences.includes(p.competence)) : null;
        if (ext && !m.manquants.some(x => x.id === ext.id)) m.manquants.push({ id: ext.id, nom: ext.nom, logo: ext.logo, pour: COMPETENCES[p.competence], type: ext.type, lien: ext.lien });
        return { n: i + 1, ...p, agent: a ? { id: a.id, nom: a.nom, logo: a.logo, type: a.type } : null, statut: 'attente', resultat: '' };
      });
      // L'agent choisi par l'utilisateur prend au moins une étape (celle de sa compétence, sinon la première).
      const choisi = opts.agent ? equipe.find(a => a.id === opts.agent && utilisable(a)) : null;
      if (choisi && !m.etapes.some(e => e.agent?.id === choisi.id)) {
        const e = m.etapes.find(x => choisi.competences.includes(x.competence)) || m.etapes[0];
        e.agent = { id: choisi.id, nom: choisi.nom, logo: choisi.logo, type: choisi.type };
      }
      // Ce que chaque étape a produit, dans l'ordre du plan. Une étape ne reçoit que le travail dont elle a besoin (et ce dont ce travail avait besoin).
      const produit = new Map(), filDe = l => [...produit].filter(([n]) => !l || l.has(n)).sort((a, b) => a[0] - b[0]).map(x => x[1]).join('');
      const ancetres = e => { const s = new Set(), voir = n => { if (s.has(n)) return; s.add(n); for (const x of m.etapes[n - 1]?.apres || []) voir(x); }; for (const n of e.apres || []) voir(n); return s; };
      const enVol = new Map();
      const direPhase = () => { const l = [...enVol.keys()]; m.phase = l.length > 1 ? `${seul ? `${l.length} tâches lancées (ton PC en écrit une à la fois)` : `${l.length} agents travaillent en même temps`} : ${l.map(e => court(e.titre, 40)).join(' · ')}` : l[0] ? `${l[0].agent?.nom || 'Léo'} : ${l[0].titre}` : m.phase; };
      const seule = e => { if (enVol.size > 1) direPhase(); return enVol.size <= 1; }; // une phase détaillée (relecture, correction) seulement si elle ne cache pas les autres
      const { faire, corriger } = equipier({ m, texte, v, equipe, envoyer, gardeSurPC, bloquer, seul, relire, court1, filDe, ancetres, produit, seule });
      // Les étapes prêtes partent ensemble, 3 au plus ; dès qu'une finit, la suivante qui n'attendait qu'elle démarre.
      const finies = new Set();
      while (finies.size < m.etapes.length) {
        for (const e of m.etapes) if (enVol.size < EN_MEME_TEMPS && !finies.has(e.n) && !enVol.has(e) && (e.apres || []).every(n => finies.has(n))) enVol.set(e, faire(e).then(() => { finies.add(e.n); enVol.delete(e); }, err => { enVol.delete(e); throw err; }));
        direPhase();
        if (!enVol.size) { const e = m.etapes.find(x => !finies.has(x.n)); e.apres = []; continue; } // ne devrait jamais arriver : plutôt une étape de trop qu'une mission sans fin
        try { await Promise.race(enVol.values()); } catch (err) { await Promise.allSettled(enVol.values()); throw err; }
      }
      // Avec le seul cerveau de ton PC : une relecture de tout le travail d'un coup, puis seulement les corrections utiles.
      if (seul && reglages.reflexion !== 'rapide') await relireTout(relire);
      async function relireTout(parLeCerveau) {
        const { verifier } = await import('./critique.mjs'), l = m.etapes.filter(e => e.statut === 'fait' && aRelire(e)); if (!l.length) return;
        m.phase = !parLeCerveau ? 'Je contrôle le travail…' : l.length > 1 ? 'Un collègue relit tout le travail d’un coup…' : 'Un collègue relit le travail…'; const place = Math.floor(5200 / l.length), ses = r => verifier(r).problemes.filter(p => !(seul && /^il reste des trous/.test(p))), soucis = new Map(l.map(e => [e.n, ses(e.resultat)])); // un trou à remplir est honnête : le faire « corriger » ferait inventer un nom ou un prix
        // Mesuré le 30 décembre 2026 : un petit cerveau trouve surtout de fausses erreurs dans son propre travail, et l'abîme en « corrigeant ». Il ne se relit
        // donc que si tu as choisi la réflexion approfondie ; les contrôles de Léo (trous, anglais, répétitions, clés), eux, passent toujours.
        if (parLeCerveau && sansSilence(local)) {
          const r = await monTour(() => remplir(`Tu relis le travail d'une équipe. Cherche seulement les vraies erreurs : une partie de la demande oubliée, un calcul faux, une information inventée.\n\nDemande : ${texte}\n\n${l.map(e => `TRAVAIL ${e.n} (${e.titre})\n${court(e.resultat, place)}`).join('\n\n')}\n\nproblemes : une ligne par vraie erreur, sous la forme « TRAVAIL 2 : ce qu'il faut corriger ». Une liste vide si tout est bon.`, { problemes: liste(0, 3) }, { ou: 'local', max: 160, delaiMs: 180_000 })).catch(() => null);
          for (const p of r?.problemes || []) { const x = /^\W*(?:travail\s*)?(\d+)\s*[:.)-]\s*(.{8,})$/i.exec(p.trim()); if (x && soucis.has(Number(x[1]))) soucis.get(Number(x[1])).push(court(x[2], 200)); }
        }
        for (const e of l) {
          const p = soucis.get(e.n); e.relecteur = { id: 'leo-chef', nom: 'Léo' }; e.revues = [{ par: 'Léo', id: 'leo-chef', ok: !p.length, problemes: p.slice(0, 5), question: '' }];
          if (!p.length) continue;
          const v2 = await corriger(e, e.resultat, 'Léo', p); e.statut = 'fait';
          if (v2 && v2.length > e.resultat.length * .4 && !/^\W*(?:je (?:ne peux|vais|dois|n’ai|n'ai)|aucune correction|il n’y a|okay|voici)/i.test(v2) && ses(v2).length < p.length) { e.resultat = court(v2, 4000); garder2(e); }
        }
      }
      function garder2(e) { produit.set(e.n, `\n## ${e.titre}\n${e.resultat}\n`); }
      const fil = filDe(null);
      // Ce qui manque à l'équipe → agents à recruter.
      const MOTS_BESOIN = [[/e-?mail|contact|prospect|d[ée]cideur|lead/i, 'prospection'], [/recherche|source|web|actualit/i, 'recherche'], [/image|visuel|design|maquette|slide/i, 'design'], [/vid[ée]o|montage/i, 'video'], [/voix|audio/i, 'voix'], [/juridique|contrat|droit/i, 'juridique'], [/ex[ée]cut|tester|lancer le code|environnement/i, 'code']];
      for (const b of m.besoins) for (const [re, c] of MOTS_BESOIN) if (re.test(b.manque)) { const ext = [...v.prioritaires, ...v.aEnvisager, ...v.pasUtiles].find(x => x.competences.includes(c)); if (ext && !m.manquants.some(x => x.id === ext.id)) m.manquants.push({ id: ext.id, nom: ext.nom, logo: ext.logo, pour: COMPETENCES[c], type: ext.type, lien: ext.lien }); }
      // Séance 19 : ce qui manque peut aussi être un OUTIL gratuit du registre vérifié → carte « outils-proposes »
      // (jamais installé sans ton oui). Une proposition ne casse jamais la mission.
      try { const P = await import('./propositions.mjs'); P.depuisBesoins(m); } catch { /* rien à proposer */ }
      m.phase = 'Léo vérifie et assemble…';
      const fini = m.etapes.filter(e => e.statut === 'fait' || e.statut === 'a-toi');
      if (fini.length) {
        // Un cerveau en ligne met en forme. Celui de ton PC recopierait tout, lentement et en coupant la fin : Léo range lui-même, mot pour mot.
        let rapport = seul ? assembler(m) : await envoyer(`Assemble le travail de l'équipe en un livrable final clair et utilisable (Markdown, titre # en première ligne). Garde le concret, supprime les répétitions. N'ajoute aucun nom, contact ou chiffre qui ne vient pas du travail de l'équipe ; garde les « [à trouver] ».${m.besoins.length ? ` Ajoute une section « Ce qui a manqué à l'équipe » : ${m.besoins.map(b => `${b.agent} : ${b.manque}`).join(' ; ')}.` : ''} Termine par « Prochaines actions »${m.manquants.length ? ` (dont : ajouter ${m.manquants.map(x => x.nom).join(', ')} pour ${m.manquants.map(x => x.pour.toLowerCase()).join(', ')})` : ''}.\n\nMission : ${texte}\n\nTravail de l'équipe :${court(fil, 9000)}`, { repli: null, critique: relire, tache: 'redaction' }, { verifier: `${texte}\n${court(fil, 9000)}\n${m.besoins.map(b => b.manque).join('\n')}` });
        if (rapport == null && gardeSurPC(`${texte}\n${court(fil, 9000)}\n${m.besoins.map(b => b.manque).join('\n')}`)) { m.livrableBloque = true; m.attenteOui = true; }
        else rapport ??= assembler(m); // le cerveau n'a pas répondu à la fin : le travail fait n'est pas perdu
        if (rapport && m.etapes.some(e => e.competence === 'tests' && e.statut === 'fait') && !rapport.includes(PAS_LANCES)) rapport += `\n\n> ${PAS_LANCES}\n`;
        if (rapport) await rangerLivrable(rapport);
      }
      const faites = m.etapes.filter(e => e.statut === 'fait').length, attente = m.etapes.filter(e => e.statut === 'oui-attendu').length;
      m.statut = faites ? 'fait' : m.attenteOui ? 'attente-oui' : 'echec';
      const pourquoi = m.attentePerso ? 'ton oui pour envoyer des données personnelles en ligne.' : 'ton oui pour partir en ligne. ' + SANS_IA_LOCALE;
      m.phase = m.statut === 'fait' ? `Mission terminée : ${faites}/${m.etapes.length} étapes faites par l’équipe.${attente ? ` ${attente === 1 ? 'Une étape attend' : `${attente} étapes attendent`} ${pourquoi}` : ''}`
        : m.statut === 'attente-oui' ? (m.attentePerso ? 'Des étapes attendent ton oui pour envoyer des données personnelles en ligne.' : SANS_IA_LOCALE) : 'La mission n’a pas abouti.';
      if (m.livrableBloque) m.phase += ` ${LIVRABLE_BLOQUE}`;
    } catch (err) { m.statut = 'echec'; m.phase = err.message; }
  };
  const rangerLivrable = async rapport => { const A = await import('./artefacts.mjs'); const S = await import('./sessions.mjs'); const s = sessionDemande; m.artefact = A.creer({ contenu: rapport, session: s, projet: s ? S.projetDe(s) : null, consigne: texte, meta: m.envoi === 'local' ? { prive: true } : null }); };
  (async () => {
    // Le cerveau d'un PC ordinaire met parfois plus de 2 minutes : personne ne prend sa place, alors on l'attend.
    try { await ia.avecPatience(travailler); if (m.code) await rangerLivrable((await import('./equipe-code.mjs')).compteRendu(m)); } catch (err) { m.statut = 'echec'; m.phase = err.message; }
    try {
      m.fin = new Date().toISOString();
      noter({ qui: 'leo-chef', nom: 'Léo', quoi: 'mission-fin', mission: m.id, statut: m.statut, texte: m.phase });
      garderMission(m);
    } finally {
      // Fin de la mission, quoi qu'il arrive : la fiche de poste se ferme (l'agent temporaire quitte l'équipe).
      if (opts.fiche) { try { fermerFiche(opts.fiche, m.statut === 'fait' ? 'faite' : 'echec', m.phase); } catch { /* fiche déjà retirée */ } }
    }
  })().catch(() => { /* rien ne doit faire tomber le serveur */ });
  return m;
}
const garderMission = m => { const e = etat(); e.missions = [...e.missions.filter(x => x.id !== m.id), { ...m, etapes: m.etapes.map(x => ({ ...x, resultat: court(x.resultat, 600) })) }].slice(-30); sauver(e); };
export const PAS_LANCES = 'Relecture seulement : aucun test n’a été lancé. Je ne peux pas dire que ça marche.';
const aRelire = e => !['leo-web', 'leo-fichiers', 'leo-testeur', 'leo-securite', 'sa-testeur', 'sa-securite', 'sa-relecteur'].includes(e.agent?.id) && e.agent?.type !== 'web';
// Le livrable rangé par Léo : le travail de chacun, mot pour mot, sous un titre.
function assembler(m) {
  const l = m.etapes.filter(e => ['fait', 'a-toi'].includes(e.statut)), net = t => String(t).replace(/^#{1,2} /gm, '### ');
  return [`# ${court(m.texte.replace(/\s+/g, ' ').replace(/^\p{L}/u, c => c.toUpperCase()), 90)}`, ...l.map(e => l.length > 1 ? `## ${e.titre}\n\n${net(e.resultat)}` : net(e.resultat)),
    m.besoins.length ? `## Ce qui a manqué à l’équipe\n\n${m.besoins.map(b => `- ${b.manque}`).join('\n')}` : '',
    m.manquants.length ? `## Prochaines actions\n\n${m.manquants.map(x => `- Ajouter ${x.nom} à l’équipe, pour : ${x.pour.toLowerCase()}`).join('\n')}` : ''].filter(Boolean).join('\n\n');
}

// ---------- Une mission sur du code (séance 31) : voir equipe-code.mjs ----------
async function missionDeCode({ m, texte, cible, C, equipe, envoyer, gardeSurPC, chezToi, seul, opts }) {
  const mode = config().agents?.moteur || 'auto', projet = cible.projet;
  // Le code d'un projet reste sur ton PC, sauf ton oui (pour cette mission, ou donné à ce projet dans « leo coder »). « Jamais » l'emporte sur tout.
  const accord = projet ? (await import('./relais.mjs')).accord(projet.dossier) : 'oui', jamais = accord === 'jamais';
  if (projet && (jamais || (accord !== 'oui' && !opts.envoiCode))) m.envoi = 'local'; // « oui » pour un numéro de téléphone n'est pas « oui » pour ton code : la carte de relance le demande à part
  const enLigne = m.envoi !== 'local', carte = a => a ? { id: a.id, nom: a.nom, logo: a.logo, type: a.type } : null, qui = (...ids) => carte(ids.map(id => equipe.find(a => a.id === id && utilisable(a))).find(Boolean));
  const claude = enLigne && mode !== 'gratuit' && equipe.some(x => x.id === 'claude-code' && x.pret);
  const agents = { explorateur: qui('sa-explorateur', 'leo-fichiers'), dev: qui(...(opts.agent && equipe.find(a => a.id === opts.agent)?.competences.includes('code') ? [opts.agent] : []), 'sa-dev-moteur', 'claude-code') || carte(choisir('code', equipe, texte)), testeur: qui('sa-testeur', 'leo-testeur') };
  const ecrire = async (consigne, { amorce, arret, max, etape, chaleur }) => {
    if (claude && !gardeSurPC(consigne)) { const c = await lancerCli({ id: 'claude-code' }, consigne); if (c?.texte) { etape.via = 'Claude Code'; return c.texte; } etape.note = (c?.echec || 'Claude Code n’a pas répondu') + ' : un autre cerveau a pris le relais.'; }
    const r = await envoyer(consigne, { repli: null, critique: false, tache: 'code', maxJetons: seul || !enLigne ? max : max * 2, amorce, arret, chaleur }, { verifier: consigne, etape });
    etape.via = seul || !enLigne ? 'IA de ton PC' : 'cerveau gratuit'; return r;
  };
  // Le cerveau du PC choisit d'abord UN morceau, dans une petite forme imposée ; il n'écrit ensuite que celui-là. Livré à lui-même, il recopiait tout depuis
  // le premier et se faisait couper avant d'arriver au bon (mesuré le 29 décembre 2026).
  const { remplir, sansSilence, TEXTE } = await import('./cerveau-direct.mjs'), I = await import('./ia.mjs'), local = (seul || !enLigne) && await I.moteurLocal().catch(() => null);
  const viser = local && sansSilence(local) ? async (consigne, n, { suivi = false } = {}) => { const r = await envoyer.tour(() => remplir(consigne, { ...(suivi ? { suivi: TEXTE } : {}), morceau: { type: 'string', enum: Array.from({ length: n }, (_, i) => String(i + 1)) }, changement: TEXTE }, { ou: 'local', max: suivi ? 300 : 110, delaiMs: 180_000 })).catch(() => null); return r?.morceau ? { n: Number(r.morceau), idee: r.suivi ? `${court(r.suivi, 260)} Donc : ${r.changement}` : r.changement } : null; } : null;
  let derniere = null; const suivre = e => { const cleE = `${e.n}:${e.statut}`; if (cleE === derniere) return; derniere = cleE; noter({ qui: e.agent?.id || 'leo-chef', nom: e.agent?.nom || 'Léo', quoi: { fait: 'etape-fait', echec: 'etape-echec', correction: 'correction' }[e.statut] || 'etape-debut', mission: m.id, etape: e.n, statut: e.statut, texte: e.titre }); };
  await C.missionCode(m, { texte, cible, ecrire, viser, agents, suivre, budget: seul || !enLigne ? 1300 : 6000 });
  // Pas de carte parce que Graphify manque : l'explorateur le propose, une seule fois (jamais installé sans ton oui).
  if (m.carte?.raison === 'absent') { try { (await import('./propositions.mjs')).proposerOutil({ agent: agents.explorateur?.id || 'leo-fichiers', outil: 'graphify', pourquoi: `Pour faire la carte de « ${projet.nom} » et trouver plus vite les bons morceaux.` }); } catch { /* rien à proposer */ } }
  const E = m.etapes[1];
  if (m.code) { const v = m.code.verdict; m.statut = v.etat === 'rate' ? 'echec' : 'fait'; m.phase = `${v.phrase}${m.code.projet ? m.code.pret ? ` Rien n’a encore changé dans « ${m.code.projet.nom} ».` : ` Je n’ai rien mis dans « ${m.code.projet.nom} ».` : ''}`; }
  else if (E.statut === 'oui-attendu' && !jamais) { m.statut = 'attente-oui'; if (projet) m.attenteCode = projet.nom; m.phase = projet ? `Aucune IA ne tourne sur ton PC. Le code de « ${projet.nom} » reste ici tant que tu ne dis pas oui.` : m.attentePerso ? 'Des étapes attendent ton oui pour envoyer des données personnelles en ligne.' : `${SANS_IA_LOCALE}`; }
  else { if (jamais && E.statut === 'oui-attendu') { E.statut = 'echec'; m.attenteOui = false; E.resultat = 'Ce projet est réglé sur « jamais en ligne », et aucune IA ne tourne sur ton PC. Allume Ollama, puis relance la mission.'; } m.statut = 'echec'; m.phase = E.resultat || 'La mission n’a pas abouti.'; }
}
// Ton oui (ou ton non) pour lancer les tests, puis ton clic pour mettre le code dans ton projet.
export async function repondreEssais(id, oui) { const C = await import('./equipe-code.mjs'); if (!C.repondreEssais(String(id || ''), oui === true)) throw new Error('Cette mission n’attend plus ta réponse.'); return missions.get(String(id)); }
export async function appliquerCode(id) { const m = missions.get(String(id || '')), C = await import('./equipe-code.mjs'), r = await C.appliquer(m); garderMission(m); return r; }

// ---------- Embauche par tâche (séance 15) ----------
// Tu décris un travail, Léo te propose 2 ou 3 candidats (ce qu'ils savent faire, ce qu'ils coûtent), tu choisis.
// Une fiche de poste s'ouvre pour la mission et se ferme à la fin. Rien ne se lance sans ton choix.
// La compétence est devinée sans IA (mots-clés), dans l'ordre : le premier mot reconnu l'emporte.
const MOTS_TACHE = [
  ['securite', /s[ée]curit|faille|mot de passe|pirat|vuln[ée]rab|owasp|fuite de donn/i],
  ['tests', /\btest|\bv[ée]rifi|recette|contr[ôo]le qualit/i],
  ['comptabilite', /compta|factur|\bdevis|budget|imp[ôo]t|\btva\b|bilan|fcfa/i],
  ['juridique', /contrat|juridique|avocat|\bdroits?\b|\bcg[vu]\b|mentions l[ée]gales|rgpd|statuts/i],
  ['video', /vid[ée]o|montage|tiktok|\breels?\b|youtube|\bclip/i],
  ['voix', /\bvoix|audio|podcast|doublage|narration/i],
  ['design', /pr[ée]sentation|\bslides?\b|\blogo|design|maquette|affiche|visuel|graphi/i],
  ['automatisation', /automati|chaque (jour|semaine|matin|mois)|routine|workflow|\bn8n\b/i],
  ['fichiers', /fichier|dossier|\brange[rz]?\b|classe[rz]?\b|t[ée]l[ée]chargements|retrouve (mon|mes|le|la|les)/i],
  ['code', /\bcode|programm|\bapplis?\b|application|\bapi\b|d[ée]ploie|\bbug|script|fonction|logiciel/i],
  ['redaction', /[ée]cri[sret]|r[ée]dige|r[ée]daction|\bmail|\bpost\b|lettre|article|r[ée]sum/i],
  ['prospection', /prospect|clients?\b|\bleads?\b|d[ée]marche[rz]?\b|vendre|commercia/i],
  ['donnees', /excel|donn[ée]es|tableau|chiffres|statisti|analyse|\bcsv\b/i],
  ['recherche', /cherche|veille|compare|trouve|renseigne|enqu[êe]te|\bsources?\b/i],
  // « site » seul veut dire du code, mais « écris un article pour mon site » reste de la rédaction.
  ['code', /\bsites?\b/i],
];
export function competenceDe(texte) {
  for (const [c, re] of MOTS_TACHE) if (re.test(texte)) return c;
  return 'redaction';
}
function texteTache(texte) {
  if (typeof texte !== 'string' || !texte.trim()) throw new Error('Décris le travail.');
  return texte.trim().slice(0, 400);
}
// Le coût, sans réseau : on lit seulement les prix enregistrés dans tarifs.mjs.
export function coutDe(a, mode = 'auto') {
  if (a.type === 'sousagent') return mode === 'gratuit' ? { niveau: 'gratuit', texte: 'Gratuit (tes cerveaux branchés)' } : { niveau: 'partiel', texte: 'Gratuit, ou payant via Claude Code / Codex s’ils sont connectés' };
  if (a.gratuit === true) return { niveau: 'gratuit', texte: 'Gratuit' };
  if (a.gratuit === 'partiel') return { niveau: 'partiel', texte: 'Gratuit avec des limites' };
  const abo = { 'claude-code': 'claude-pro', codex: 'chatgpt-plus' }[a.id], ab = abo && ABONNEMENTS.find(x => x.id === abo);
  if (ab) return { niveau: 'payant', texte: `Payant : ${ab.nom}, ${ab.montant} $ par mois` };
  if (a.type === 'cerveau') return { niveau: 'payant', texte: 'Payant à l’usage (solde à recharger)' };
  return { niveau: 'payant', texte: 'Payant (compte ou abonnement chez l’éditeur)' };
}
const rangGratuit = a => a.gratuit === true ? 0 : a.gratuit === 'partiel' ? 1 : 2;
// Le vivier : tous les agents qui savent faire la tâche et que le mode autorise (pas seulement les 3 montrés).
async function vivier(texte) {
  const competence = competenceDe(texte), v = await vue(), mode = config().agents?.moteur || 'auto', gratuitSeul = mode === 'gratuit';
  const vus = new Set(), pool = [];
  for (const a of [...v.equipe, ...v.prioritaires, ...v.aEnvisager, ...v.pasUtiles]) {
    if (vus.has(a.id) || a.id === 'leo-chef') continue; vus.add(a.id);
    if (!a.competences.includes(competence)) continue;
    if (gratuitSeul && a.gratuit !== true && a.gratuit !== 'partiel') continue; // mode gratuit : rien de payant
    // L'avis extérieur passe par un autre modèle : en mode gratuit, seulement si Gemini CLI est prêt.
    if (gratuitSeul && a.type === 'sousagent' && a.moteur === 'codex' && !v.equipe.some(x => x.id === 'gemini-cli' && x.pret)) continue;
    pool.push(a);
  }
  return { competence, pool, mode, equipe: v.equipe };
}
export async function candidats(texte) {
  texte = texteTache(texte);
  const { competence, pool, mode } = await vivier(texte);
  pool.sort((a, b) => (utilisable(b) - utilisable(a)) || (!!b.dansEquipe - !!a.dansEquipe) || (rangGratuit(a) - rangGratuit(b)) || ((ORDRE_TYPE[a.type] ?? 9) - (ORDRE_TYPE[b.type] ?? 9)));
  const prets = pool.filter(utilisable);
  const garde = (prets.length >= 2 ? prets : pool).slice(0, 3);
  return {
    competence, competenceNom: COMPETENCES[competence],
    candidats: garde.map(a => ({ id: a.id, nom: a.nom, logo: a.logo || null, type: a.type, fait: a.fait || '', competences: a.competences.map(c => COMPETENCES[c] || c), dansEquipe: !!a.dansEquipe, pret: utilisable(a), lien: a.lien || null, cout: coutDe(a, mode) })),
  };
}
function rattacherFiche(id, mission) {
  const e = etat(), f = (e.fiches || []).find(x => x.id === id); if (!f) return;
  f.mission = mission; sauver(e);
}
// Dans l'équipe sans être inscrit dans equipe[] (même règle que vue()) : sous-agents, Léo, cerveaux, agents perso, CLI installés.
function deBase(a, e) {
  const sorti = (e.sortis || []).includes(a.id);
  return ['interne', 'cerveau'].includes(a.type) || String(a.id).startsWith('perso-') || (a.type === 'sousagent' && !sorti) || (a.type === 'cli' && utilisable(a) && !sorti);
}
const MAX_FERMEES = 30;
// On garde toutes les fiches ouvertes ; seules les fermées les plus anciennes partent (30 fermées au plus).
function couperFiches(liste) {
  const fermees = liste.filter(f => f.statut !== 'ouverte'), garder = new Set(fermees.slice(-MAX_FERMEES));
  return liste.filter(f => f.statut === 'ouverte' || garder.has(f));
}
// lancer : remplaçable dans les tests (pour simuler une mission qui plante au départ).
export async function embaucherPourTache({ texte, agent, envoi } = {}, { lancer = lancerMission } = {}) {
  texte = texteTache(texte);
  if (typeof agent !== 'string' || !agent) throw new Error('Choisis un des candidats proposés.');
  const { competence, pool, equipe } = await vivier(texte), a = pool.find(x => x.id === agent);
  if (!a) throw new Error('Choisis un des candidats proposés.');
  if (!utilisable(a)) throw new Error(`Installe d’abord ${a.nom}.`);
  // Garde-fou : des données personnelles dans la demande ? On attend ton oui AVANT d'ouvrir la fiche.
  envoi = envoiValide(envoi);
  const garde = await controleEnvoi(texte, envoi, equipe);
  if (garde) return garde;
  // État relu juste avant d'écrire : deux embauches coup sur coup voient chacune la fiche de l'autre.
  const e = etat();
  // Déjà là seulement grâce à une autre fiche temporaire : cette fiche est temporaire elle aussi.
  const temporaire = (!deBase(a, e) && !e.equipe.includes(a.id)) || e.fiches.some(f => f.statut === 'ouverte' && f.temporaire && f.agent?.id === a.id);
  const fiche = { id: randomUUID().slice(0, 8), texte, competence, agent: { id: a.id, nom: a.nom }, temporaire, ouverte: new Date().toISOString(), statut: 'ouverte', mission: null, fermee: null, resultat: null };
  if (temporaire) e.equipe = [...new Set([...e.equipe, a.id])]; // le temps de la mission seulement
  e.fiches = couperFiches([...e.fiches, fiche]); sauver(e);
  let m;
  try { m = await lancer(texte, { agent: a.id, fiche: fiche.id, competence, ...(envoi ? { envoi } : {}) }); }
  catch (err) { try { fermerFiche(fiche.id, 'echec', err.message); } catch { /* déjà fermée */ } throw err; }
  noter({ qui: a.id, nom: a.nom, quoi: 'fiche-ouverte', mission: m.id, texte: court(texte, 120) });
  return { fiche: avecEnCours(etat().fiches.find(x => x.id === fiche.id) || { ...fiche, mission: m.id }), mission: m };
}
export function fermerFiche(id, statut = 'fermee', resultat = null) {
  const e = etat(), f = (e.fiches || []).find(x => x.id === id);
  if (!f) throw new Error('Fiche introuvable.');
  if (f.statut !== 'ouverte') return f; // déjà fermée : rien ne change
  f.statut = ['faite', 'echec', 'fermee'].includes(statut) ? statut : 'fermee';
  f.fermee = new Date().toISOString();
  if (resultat) f.resultat = court(resultat, 200);
  const qui = f.agent?.id;
  const ailleurs = !!qui && e.fiches.some(x => x.id !== f.id && x.statut === 'ouverte' && x.agent?.id === qui);
  if (qui && f.temporaire && !ailleurs) { // il repart, sans être noté « sorti » : il reste embauchable plus tard
    e.equipe = e.equipe.filter(x => x !== qui);
    if (e.responsables) e.responsables = Object.fromEntries(Object.entries(e.responsables).filter(([, v]) => v !== qui));
  }
  sauver(e);
  noter({ qui: qui || 'leo-chef', nom: f.agent?.nom || 'Léo', quoi: 'fiche-fermee', mission: f.mission || undefined, statut: f.statut, texte: court(f.texte, 120) });
  return f;
}
// enCours : la mission de la fiche tourne encore (la page cache alors le bouton « Fermer »).
function avecEnCours(f) { return { ...f, enCours: f.statut === 'ouverte' && !!f.mission && missions.get(f.mission)?.statut === 'en-cours' }; }
export function fiches() { return [...etat().fiches].reverse().map(avecEnCours); }
// Ménage au démarrage : une fiche restée ouverte dont la mission n'existe plus en mémoire (Léo a été fermé
// pendant la mission) se ferme en « pas abouti », et son agent temporaire repart.
let menageFait = false;
export function menageFiches() {
  const perdues = etat().fiches.filter(f => f.statut === 'ouverte' && !(f.mission && missions.has(f.mission)) && !(Date.parse(f.ouverte) >= DEMARRAGE));
  for (const f of perdues) { try { fermerFiche(f.id, 'echec', 'Mission interrompue (Léo a été fermé).'); } catch { /* déjà partie */ } }
  return perdues.length;
}
