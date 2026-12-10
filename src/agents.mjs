// Les agents de Léo : Léo est le chef d'équipe. Il découpe une mission, confie chaque tâche à l'agent
// le plus adapté (ses propres agents, tes cerveaux branchés, les agents installés sur ton PC), suit
// l'avancement, assemble le résultat — et te dit quel agent ajouter quand il en manque un.
// Règle : un agent en ligne qu'on ne peut pas piloter (Harvey, Apollo…) reçoit un brief prêt à coller ;
// Léo ne se connecte jamais à ta place et ne paie rien.
import { execFile } from 'node:child_process';
import { mkdtempSync, writeFileSync } from 'node:fs';
import { join } from 'node:path';
import { tmpdir } from 'node:os';
import { randomUUID } from 'node:crypto';
import { config, lireJson, ecrireJson } from './store.mjs';

// Compétences : le vocabulaire commun entre les missions et les agents.
export const COMPETENCES = {
  redaction: 'Écrire (textes, mails, posts)', recherche: 'Chercher sur le web', code: 'Programmer', prospection: 'Trouver des clients',
  juridique: 'Droit et contrats', video: 'Vidéo et montage', voix: 'Voix et audio', design: 'Design et présentations',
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
  // Agents à piloter depuis ton PC (ligne de commande)
  { id: 'claude-code', nom: 'Claude Code', editeur: 'Anthropic', type: 'cli', commande: 'claude', args: ['-p'], domaine: 'claude.com', competences: ['code', 'redaction', 'donnees'], fait: 'Agent de code très solide : lit un projet, propose et écrit du code.', ouvert: false, gratuit: false, installer: 'npm install -g @anthropic-ai/claude-code', lien: 'https://claude.com/product/claude-code' },
  { id: 'codex', nom: 'Codex CLI', editeur: 'OpenAI', type: 'cli', commande: 'codex', args: ['exec', '--skip-git-repo-check', '--sandbox', 'read-only', '--color', 'never', '-'], domaine: 'openai.com', competences: ['code', 'redaction'], fait: 'Agent de code d’OpenAI dans le terminal.', ouvert: true, gratuit: false, installer: 'npm install -g @openai/codex', lien: 'https://github.com/openai/codex' },
  { id: 'gemini-cli', nom: 'Gemini CLI', editeur: 'Google', type: 'cli', commande: 'gemini', args: [], domaine: 'gemini.google.com', competences: ['code', 'recherche', 'redaction'], fait: 'Agent de Google dans le terminal, avec un quota gratuit via ton compte Google.', ouvert: true, gratuit: 'partiel', installer: 'npm install -g @google/gemini-cli', lien: 'https://github.com/google-gemini/gemini-cli' },
  { id: 'aider', nom: 'Aider', editeur: 'Open source', type: 'cli', commande: 'aider', args: ['--message-file', 'consigne.txt', '--yes-always', '--no-git', '--dry-run'], domaine: 'aider.chat', competences: ['code'], fait: 'Programme à deux dans ton dépôt Git, avec n’importe quelle IA.', ouvert: true, gratuit: true, installer: 'pip install aider-install && aider-install', lien: 'https://aider.chat' },
  { id: 'open-interpreter', nom: 'Open Interpreter', editeur: 'Open source', type: 'cli', commande: 'interpreter', domaine: 'openinterpreter.com', competences: ['donnees', 'automatisation'], fait: 'Exécute du code sur ton PC pour analyser des fichiers ou automatiser.', ouvert: true, gratuit: true, installer: 'pip install open-interpreter', lien: 'https://github.com/openinterpreter/open-interpreter' },
  // Frameworks et plateformes open source (pour bâtir tes propres agents)
  { id: 'n8n', nom: 'n8n', editeur: 'Open source', type: 'framework', domaine: 'n8n.io', competences: ['automatisation'], fait: 'Automatisations et agents IA en blocs visuels, auto-hébergeable.', ouvert: true, gratuit: true, lien: 'https://n8n.io' },
  { id: 'crewai', nom: 'CrewAI', editeur: 'Open source', type: 'framework', domaine: 'crewai.com', competences: ['automatisation', 'code'], fait: 'Construire des équipes d’agents en Python.', ouvert: true, gratuit: true, lien: 'https://github.com/crewAIInc/crewAI' },
  { id: 'browser-use', nom: 'Browser Use', editeur: 'Open source', type: 'framework', domaine: 'browser-use.com', competences: ['automatisation', 'recherche'], fait: 'Un agent qui navigue sur les sites web comme un humain.', ouvert: true, gratuit: true, lien: 'https://github.com/browser-use/browser-use' },
  { id: 'openhands', nom: 'OpenHands', editeur: 'Open source', type: 'framework', domaine: 'all-hands.dev', competences: ['code'], fait: 'Agent développeur autonome (dans Docker).', ouvert: true, gratuit: true, lien: 'https://github.com/All-Hands-AI/OpenHands' },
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
const PROFIL_COMPETENCES = { dev: ['code', 'automatisation', 'donnees', 'prospection'], video: ['video', 'voix', 'design'], graphisme: ['design'], bureau: ['redaction', 'donnees', 'design'], etudes: ['recherche', 'redaction'], reseaux: ['redaction', 'video', 'prospection'] };

const etat = () => ({ perso: [], ...lireJson('agents.json', { equipe: [], retires: [], missions: [] }) });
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
    ...e.enLigne.filter(x => x.branche).map(x => ({ id: 'cerveau-' + x.id, nom: x.nom.replace(/\s*\(.*\)/, ''), type: 'cerveau', fournisseur: x.id, modele: x.modele, domaine: new URL(x.pageCle).hostname.replace(/^(www|build|platform|console)\./, ''), competences: ['redaction', 'recherche', 'planification', 'donnees', 'code'], fait: `Cerveau branché (${x.modele || 'modèle par défaut'}).`, ouvert: false, gratuit: /gratuit/i.test(x.prix || '') }))];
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
  const e = etat(), inst = await installes(), cv = await cerveaux(), besoins = besoinsDetectes();
  const perso = (e.perso || []).map(p => ({ ...p, type: p.lien ? 'web' : 'perso', perso: true, editeur: 'Créé par toi', domaine: p.lien ? (() => { try { return new URL(p.lien).hostname; } catch { return ''; } })() : '', fait: p.instructions.slice(0, 160), ouvert: false, gratuit: true }));
  const tous = [...CATALOGUE, ...cv, ...perso].map(a => {
    const pret = a.perso || a.type === 'interne' || a.type === 'cerveau' || (a.type === 'cli' && inst.has(a.id));
    const dansEquipe = a.perso || a.type === 'interne' || a.type === 'cerveau' || (a.type === 'cli' && pret && !(e.sortis || []).includes(a.id)) || e.equipe.includes(a.id);
    const poids = a.competences.map(c => besoins[c] || 0).sort((x, y) => y - x);
    const score = (poids[0] || 0) * 1.5 + poids.slice(1).reduce((t, x) => t + x * 0.5, 0) + (pret ? 2 : 0) + (a.ouvert ? 0.5 : 0) + (a.gratuit === true ? 1 : a.gratuit === 'partiel' ? 0.5 : 0);
    const raison = pret && a.type === 'cli' ? 'Déjà installé sur ton PC' : a.competences.filter(c => besoins[c]).length ? `Utile pour : ${a.competences.filter(c => besoins[c]).map(c => COMPETENCES[c].toLowerCase()).join(', ')}` : 'Rien dans ton travail actuel ne le demande';
    return { ...a, args: undefined, commande: a.commande, logo: a.domaine ? `https://www.google.com/s2/favicons?domain=${a.domaine}&sz=64` : null, pret, dansEquipe, score: Math.round(score * 10) / 10, raison };
  }).filter(a => !e.retires.includes(a.id));
  const hors = tous.filter(a => !a.dansEquipe).sort((a, b) => b.score - a.score);
  return {
    equipe: tous.filter(a => a.dansEquipe),
    prioritaires: hors.filter(a => a.score >= 4), aEnvisager: hors.filter(a => a.score >= 1.5 && a.score < 4), pasUtiles: hors.filter(a => a.score < 1.5),
    besoins: Object.entries(besoins).sort((a, b) => b[1] - a[1]).map(([c, n]) => ({ competence: c, nom: COMPETENCES[c], poids: n })),
    missions: e.missions.slice(-12).reverse(),
  };
}
export function ajouter(id) { const e = etat(); if (!CATALOGUE.some(a => a.id === id)) throw new Error('Agent inconnu.'); e.equipe = [...new Set([...e.equipe, id])]; e.retires = e.retires.filter(x => x !== id); e.sortis = (e.sortis || []).filter(x => x !== id); sauver(e); }
export function enregistrerPerso({ id, nom, instructions, competences, lien }) {
  nom = String(nom || '').trim().slice(0, 50); instructions = String(instructions || '').trim().slice(0, 3000);
  competences = (competences || []).filter(c => COMPETENCES[c]);
  if (!nom || !instructions || !competences.length) throw new Error('Il faut un nom, un rôle et au moins une compétence.');
  if (lien && !/^https:\/\/[\w.-]+\.[a-z]{2,}(\/\S*)?$/i.test(lien)) throw new Error('Lien invalide (il doit commencer par https://).');
  const e = etat(); const a = { id: id && e.perso.some(x => x.id === id) ? id : 'perso-' + randomUUID().slice(0, 8), nom, instructions, competences, lien: lien || null };
  e.perso = [...e.perso.filter(x => x.id !== a.id), a]; sauver(e); return a;
}
export function supprimerPerso(id) { const e = etat(); e.perso = e.perso.filter(x => x.id !== id); sauver(e); }
export function retirer(id) { const e = etat(); e.equipe = e.equipe.filter(x => x !== id); e.sortis = [...new Set([...(e.sortis || []), id])]; sauver(e); }

// ---------- Missions ----------
const missions = new Map();
export const lireMission = id => missions.get(id) || etat().missions.find(m => m.id === id);
const court = (t, n) => { t = String(t || '').trim(); return t.length > n ? t.slice(0, n - 1) + '…' : t; };

async function planifier(texte, equipe, rediger) {
  const liste = Object.keys(COMPETENCES).join(', ');
  const brut = await rediger(`Tu es Léo, chef d'une équipe d'agents IA. Découpe cette mission en 2 à 5 étapes concrètes, dans l'ordre. Pour chaque étape, choisis UNE compétence parmi : ${liste}.\nRéponds UNIQUEMENT en JSON : [{"titre":"…","competence":"…","consigne":"ce que l'agent doit produire, précis"}]\n\nMission : ${texte}`, { repli: null, critique: false, memoire: false, tache: 'planification' });
  try { const j = JSON.parse(String(brut).replace(/^[\s\S]*?\[/, '[').replace(/\][^\]]*$/, ']')); if (Array.isArray(j) && j.length) return j.slice(0, 5).map(x => ({ titre: court(x.titre, 80), competence: /v[ée]rif|valid|reli[st]|relecture|corrig|am[ée]liore/i.test(x.titre || '') ? 'redaction' : COMPETENCES[x.competence] ? x.competence : 'redaction', consigne: court(x.consigne || x.titre, 600) })); } catch {}
  return [{ titre: court(texte, 80), competence: /client|prospect/i.test(texte) ? 'prospection' : /cherche|veille|compare/i.test(texte) ? 'recherche' : 'redaction', consigne: texte }];
}
function choisir(competence, equipe, texte = '') {
  const nomme = equipe.find(a => a.competences.includes(competence) && (a.type !== 'cli' || a.pret) && new RegExp(`\\b${a.nom.split(/[ (]/)[0].replace(/[.*+?^${}()|[\]\\]/g, '\\$&')}\\b`, 'i').test(texte));
  if (nomme) return nomme;
  const ordre = { perso: -1, interne: 0, cli: 1, cerveau: 2, web: 3, framework: 4 };
  const ok = equipe.filter(a => a.competences.includes(competence) && (a.type !== 'cli' || a.pret)).sort((a, b) => (competence === 'redaction' || competence === 'planification' ? (a.type === 'cerveau' ? -1 : 0) - (b.type === 'cerveau' ? -1 : 0) : 0) || ordre[a.type] - ordre[b.type]);
  return ok[0] || null;
}
function lancerCli(a, consigne) {
  const def = CATALOGUE.find(x => x.id === a.id);
  if (!def?.args) return Promise.resolve(null);
  const dossier = mkdtempSync(join(tmpdir(), 'leo-agent-')); // dossier vide : l'agent ne touche à aucun de tes fichiers
  writeFileSync(join(dossier, 'consigne.txt'), consigne);
  // La consigne passe par l'entrée standard (ou un fichier), jamais dans la ligne de commande : rien ne peut s'y glisser.
  return new Promise(ok => {
    const p = execFile(def.commande, def.args, { cwd: dossier, windowsHide: true, timeout: 5 * 60e3, maxBuffer: 8e6, shell: process.platform === 'win32' }, (e, so, se) => {
      const sortie = String(so || '').trim(), err = String(se || '') + ' ' + sortie;
      if (e || !sortie || /not logged in|please run \/login|not inside a trusted directory|unauthorized|login required/i.test(err)) return ok({ echec: /log ?in/i.test(err) ? `${def.nom} n’est pas connecté sur ce PC (lance « ${def.commande} » une fois pour te connecter)` : `${def.nom} n’a pas répondu${e?.killed ? ' (trop long)' : ''}` });
      // Codex affiche son en-tête puis « codex » suivi de la réponse : on garde la réponse.
      const m = /(?:^|\n)codex\n([\s\S]*?)(?:\ntokens used[\s\S]*)?$/.exec(sortie);
      ok({ texte: (m ? m[1] : sortie).trim() });
    });
    p.stdin?.end(consigne);
  });
}

export async function lancerMission(texte) {
  const { rediger } = await import('./ia.mjs');
  const v = await vue();
  const m = { id: randomUUID().slice(0, 10), texte: court(texte, 400), quand: new Date().toISOString(), statut: 'en-cours', etapes: [], manquants: [], resultat: null, artefact: null };
  missions.set(m.id, m);
  (async () => {
    try {
      m.phase = 'Léo découpe la mission…';
      const plan = await planifier(texte, v.equipe, rediger);
      m.etapes = plan.map((p, i) => {
        const a = choisir(p.competence, v.equipe, texte);
        const ext = !a ? [...v.prioritaires, ...v.aEnvisager, ...v.pasUtiles].find(x => x.competences.includes(p.competence)) : null;
        if (ext && !m.manquants.some(x => x.id === ext.id)) m.manquants.push({ id: ext.id, nom: ext.nom, logo: ext.logo, pour: COMPETENCES[p.competence], type: ext.type, lien: ext.lien });
        return { n: i + 1, ...p, agent: a ? { id: a.id, nom: a.nom, logo: a.logo, type: a.type } : null, statut: 'attente', resultat: '' };
      });
      let fil = '';
      for (const e of m.etapes) {
        e.statut = 'en-cours'; m.phase = `${e.agent?.nom || 'Léo'} : ${e.titre}`;
        const consigne = `${e.consigne}\n${fil ? `\nCe que l'équipe a déjà produit :\n${court(fil, 2500)}` : ''}\n\nMission globale : ${texte}`;
        let r = null;
        if (!e.agent) { e.statut = 'manque'; e.resultat = 'Aucun agent de ton équipe ne sait faire ça : voir « Agents à ajouter ».'; continue; }
        if (e.agent.type === 'cli') {
          const c = await lancerCli(e.agent, consigne);
          if (c?.texte) r = c.texte;
          else if (c?.echec) { e.note = c.echec + ' : un cerveau branché a pris le relais.'; e.agent = { ...e.agent, nom: `${e.agent.nom} → relais` }; }
        }
        else if (e.agent.id === 'leo-web') { const R = await import('./recherche.mjs'); const res = await R.rechercheWeb(e.consigne); r = await R.synthese(e.consigne, res); }
        else if (e.agent.id === 'leo-fichiers') { const F = await import('./fichiers.mjs'); const t = await F.chercher(e.consigne, F.racines(), { max: 6 }); r = t.resultats.length ? 'Fichiers trouvés :\n' + t.resultats.map(x => `- ${x.nom} (${x.dossier})`).join('\n') : 'Aucun fichier correspondant.'; }
        else if (e.agent.type === 'web') { r = `Brief prêt pour ${e.agent.nom} (à coller dans l’outil) :\n${e.consigne}`; e.statut = 'a-toi'; }
        if (e.agent.id === 'leo-web' && /rien trouv|pas de connexion/i.test(r || '')) { e.statut = 'echec'; e.resultat = r; fil += `\n## ${e.titre}\n(Recherche sans résultat fiable : ne rien inventer.)\n`; continue; }
        const agentDef = v.equipe.find(x => x.id === e.agent.id);
        if (r == null && agentDef?.perso && agentDef.lien) { r = `Brief prêt pour ${e.agent.nom} (${agentDef.lien}) :\n${e.consigne}`; e.statut = 'a-toi'; }
        if (r == null) r = await rediger(`Tu es l'agent « ${e.agent.nom} » de l'équipe de Léo.${agentDef?.perso ? `\nTon rôle, défini par l'utilisateur : ${agentDef.instructions}` : ''} Réalise cette tâche et rends un résultat concret, en français, sans phrase d'introduction.\nRÈGLE ABSOLUE : n'invente jamais de noms d'entreprises, de personnes, de contacts, de chiffres ou de sources. Si une information réelle manque, écris « [à trouver] » et indique où et comment la trouver.\n\n${consigne}`, { repli: null, tache: e.competence, fournisseur: agentDef?.fournisseur || null });
        e.resultat = court((e.note ? `(${e.note})\n` : '') + (r || 'Pas de réponse de cet agent.'), 4000);
        if (e.statut === 'en-cours') e.statut = r ? 'fait' : 'echec';
        fil += `\n## ${e.titre}\n${e.resultat}\n`;
      }
      m.phase = 'Léo vérifie et assemble…';
      const fini = m.etapes.filter(e => e.statut === 'fait' || e.statut === 'a-toi');
      if (fini.length) {
        const rapport = await rediger(`Assemble le travail de l'équipe en un livrable final clair et utilisable (Markdown, titre # en première ligne). Garde le concret, supprime les répétitions. N'ajoute aucun nom, contact ou chiffre qui ne vient pas du travail de l'équipe ; garde les « [à trouver] ». Termine par « Prochaines actions »${m.manquants.length ? ` (dont : ajouter ${m.manquants.map(x => x.nom).join(', ')} pour ${m.manquants.map(x => x.pour.toLowerCase()).join(', ')})` : ''}.\n\nMission : ${texte}\n\nTravail de l'équipe :${court(fil, 9000)}`, { repli: null, tache: 'redaction' });
        if (rapport) { const A = await import('./artefacts.mjs'); const S = await import('./sessions.mjs'); const s = S.courante(); m.artefact = A.creer({ contenu: rapport, session: s, projet: s ? S.projetDe(s) : null, consigne: texte }); }
      }
      m.statut = m.etapes.some(e => e.statut === 'fait') ? 'fait' : 'echec';
      m.phase = m.statut === 'fait' ? `Mission terminée : ${m.etapes.filter(e => e.statut === 'fait').length}/${m.etapes.length} étapes faites par l’équipe.` : 'La mission n’a pas abouti.';
    } catch (err) { m.statut = 'echec'; m.phase = err.message; }
    m.fin = new Date().toISOString();
    const e = etat(); e.missions = [...e.missions.filter(x => x.id !== m.id), { ...m, etapes: m.etapes.map(x => ({ ...x, resultat: court(x.resultat, 600) })) }].slice(-30); sauver(e);
  })();
  return m;
}
