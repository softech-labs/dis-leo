// Page « Claude » : l'utilisateur confie une mission à Claude Code, qui dirige ses sous-agents (.claude/agents)
// dans un worktree isolé. Rien n'est fusionné ni poussé sans le oui de l'utilisateur.
import { lancerSansShell } from './lancer.mjs';
import { existsSync, readdirSync, readFileSync } from 'node:fs';
import { join, dirname, basename } from 'node:path';
import { fileURLToPath } from 'node:url';
import { lireJson, ecrireJson, config } from './store.mjs';
import { masquer } from './memoire.mjs';
import { noterErreur } from './journal.mjs';
import { noter } from './bureau.mjs';
import { prenomUtilisateur, avecDe } from './profil.mjs';

const RACINE = dirname(dirname(fileURLToPath(import.meta.url)));
// Modèle de Claude Code : par défaut, aucun (Claude Code prend celui de ton compte).
// Pour en imposer un : ~/.disleo/config.json → { "claude": { "modele": "<nom vu avec /model>" } }.
export function modeleClaude() {
  const m = String(config().claude?.modele || '').trim();
  return /^[A-Za-z0-9._\[\]-]{1,60}$/.test(m) ? m : '';
}
const missions = new Map(lireJson('claude-missions.json', []).map(m => [m.id, m.statut === 'en-cours' ? { ...m, statut: 'interrompue' } : m]));
const garder = () => ecrireJson('claude-missions.json', [...missions.values()].slice(-30).map(m => ({ ...m, proc: undefined })));

// Lance une commande et rend { ok, sortie } (sans jamais lever d'exception).
function exec(cmd, args, { cwd = RACINE, entree = null, ms = 60000, suivi = null } = {}) {
  return new Promise(res => {
    let sortie = '', fini = false;
    const p = lancerSansShell(cmd, args, { cwd, windowsHide: true, env: { ...process.env, FORCE_COLOR: '0' } });
    const t = setTimeout(() => { if (!fini) { p.kill(); sortie += '\n(temps dépassé)'; } }, ms);
    const prendre = d => { sortie += d; if (suivi) suivi(sortie); };
    p.stdout.on('data', prendre); p.stderr.on('data', prendre);
    p.on('error', e => { fini = true; clearTimeout(t); res({ ok: false, sortie: e.message, proc: p }); });
    p.on('close', c => { fini = true; clearTimeout(t); res({ ok: c === 0, sortie: sortie.trim() }); });
    if (entree != null) { p.stdin.write(entree); p.stdin.end(); }
    if (suivi) suivi('', p);
  });
}
// Les vrais tests du projet (npm seulement, comme avant : les autres langages attendraient ton oui), dans une copie du travail de Claude : voir labo.mjs. outils : là où sont les outils installés.
export async function testerCopie(travail, outils = travail) {
  const L = await import('./labo.mjs'), labo = await L.ouvrirLabo(travail, { outils });
  try { const c = L.commandeDeTest(labo.dossier, outils); if (c && c.id !== 'node') return { etat: 'pas-lance', phrase: `Les tests n’ont pas été lancés (${c.texte}). Je ne sais pas si ça marche.`, sortie: '', commande: c.texte }; const v = await L.essayer(labo, { commande: c && { ...c, minutes: Math.max(5, c.minutes) } }); return { ...v, sortie: L.extrait(v.sortie, 2500, labo) }; } finally { await labo.fermer(); }
}
const git = (cwd, ...a) => exec('git', ['-c', 'core.quotepath=false', ...a], { cwd });

// ---------- État : Claude Code installé ? connecté (abonnement ou API) ? ----------
// On garde en mémoire seulement un « connecté » (10 min). Un échec n'est jamais gardé :
// après un /login, la prochaine ouverture de l'onglet revérifie tout de suite.
let cacheEtat = null, verifEnCours = null;
const PAS_CONNECTE = /not logged in|please run \/login|invalid api key|oauth token|authentication[_ ]error|unauthorized/i;

// Première ligne utile de la sortie, sans rien qui ressemble à une clé.
export const argsModele = () => { const m = modeleClaude(); return m ? ['--model', m] : []; };

export function premiereLigne(sortie = '') {
  const l = String(sortie).split(/\r?\n/).map(x => x.trim()).find(Boolean) || '';
  return l.replace(/sk-[A-Za-z0-9_-]{8,}/g, 'sk-…').slice(0, 200);
}

// Traduit le résultat de « claude -p » en { connecte, detail } lisible.
export function lireEtat(v, t) {
  if (!v.ok) return { connecte: false, detail: 'Claude Code n’est pas installé : npm install -g @anthropic-ai/claude-code' };
  if (t.ok && !PAS_CONNECTE.test(t.sortie)) return { connecte: true, detail: '' };
  if (/hit your .{0,30}limit|usage limit reached/i.test(t.sortie)) return { connecte: false, detail: 'Claude a atteint sa limite. Pour avancer en attendant, écris à Léo « continue gratuitement ».' };
  if (/credit balance/i.test(t.sortie)) return { connecte: false, detail: 'Crédit épuisé : recharge ou abonne-toi.' };
  if (PAS_CONNECTE.test(t.sortie)) return { connecte: false, detail: 'Pas connecté : dans un terminal, lance claude puis /login, puis clique sur Revérifier.' };
  const refuse = /issue with the selected model \(([^)]{1,60})\)/i.exec(t.sortie);
  if (refuse) return { connecte: false, detail: 'Ton compte n’a pas accès au modèle « ' + refuse[1] + ' ». Dans un terminal : claude puis /model pour voir les modèles permis, et mets-en un dans ~/.disleo/config.json : { "claude": { "modele": "…" } }.' };
  if (/temps dépassé/.test(t.sortie)) return { connecte: false, detail: 'Claude Code n’a pas répondu en 60 s. Clique sur Revérifier.' };
  const l = premiereLigne(t.sortie);
  return { connecte: false, detail: l ? 'Claude Code a répondu : « ' + l + ' »' : 'Claude Code s’est arrêté sans message. Clique sur Revérifier.' };
}

// Claude Code envoyé ailleurs qu'Anthropic (variable ANTHROPIC_BASE_URL) ? On ne montre que le nom
// de l'hôte : jamais l'adresse entière, qui peut contenir un identifiant ou une clé.
export function redirection(env = process.env) {
  const brut = String(env.ANTHROPIC_BASE_URL ?? Object.entries(env).find(([k]) => k.toUpperCase() === 'ANTHROPIC_BASE_URL')?.[1] ?? '').trim();
  if (!brut) return null;
  let hote = '';
  try { hote = new URL(brut).hostname.toLowerCase(); } catch { /* adresse illisible */ }
  if (hote === 'anthropic.com' || hote.endsWith('.anthropic.com')) return null; // test sur l'hôte complet
  hote = hote.replace(/[^a-z0-9.:\[\]-]/g, '').slice(0, 100); // seulement pour l'affichage
  return { hote, detail: 'Claude Code est envoyé vers ' + (hote || 'une adresse illisible') + ' au lieu d’Anthropic (variable ANTHROPIC_BASE_URL). '
    + 'Si ce n’est pas voulu : dans Windows, cherche « Modifier les variables d’environnement », supprime ANTHROPIC_BASE_URL (utilisateur et système), puis ferme Léo et relance-le.' };
}

export async function etat(forcer = false, lancer = exec) {
  if (cacheEtat && cacheEtat.connecte && !forcer && Date.now() - cacheEtat.le < 10 * 60e3) return cacheEtat;
  if (verifEnCours) return verifEnCours; // une seule vérification à la fois
  verifEnCours = (async () => {
    const v = await lancer('claude', ['--version'], { ms: 20000 });
    const t = v.ok ? await lancer('claude', ['-p', ...argsModele()], { entree: 'Réponds juste : ok', ms: 60000 }) : { ok: false, sortie: '' };
    cacheEtat = { installe: v.ok, version: v.ok ? v.sortie.split(/\s/)[0] : '', ...lireEtat(v, t), le: Date.now() };
    return cacheEtat;
  })().finally(() => { verifEnCours = null; });
  return verifEnCours;
}

// ---------- L'équipe de Claude (sous-agents d'un dépôt) ----------
export function equipeDe(dossier) {
  const d = join(dossier, '.claude', 'agents'); if (!existsSync(d)) return [];
  return readdirSync(d).filter(f => f.endsWith('.md')).map(f => {
    const fm = /^---\r?\n([\s\S]*?)\r?\n---/.exec(readFileSync(join(d, f), 'utf8')); if (!fm) return null;
    const m = Object.fromEntries(fm[1].split(/\r?\n/).map(l => /^(\w[\w-]*)\s*:\s*(.*)$/.exec(l)).filter(Boolean).map(x => [x[1], x[2].trim()]));
    return m.name ? { nom: m.name, poste: m.poste || m.name, service: m.service || '', modele: m.moteur === 'codex' ? 'GPT / Gemini' : (m.model || 'sonnet'), role: m.description || '' } : null;
  }).filter(Boolean);
}

export function depots() {
  const l = [{ id: 'mandat', nom: 'Dis Léo', dossier: RACINE }];
  for (const p of lireJson('projets.json', [])) if (p.dossier && existsSync(join(p.dossier, '.git')) && p.dossier !== RACINE) l.push({ id: p.id, nom: p.nom, dossier: p.dossier });
  return l.map(d => ({ ...d, equipe: equipeDe(d.dossier) }));
}

export async function vue() {
  return { etat: await etat(), alerte: redirection(), depots: depots(), missions: [...missions.values()].reverse().map(resume), prenom: prenom() };
}
const resume = m => ({ ...m, proc: undefined, brut: undefined, journal: (m.journal || '').slice(-6000), actifs: Object.values(m.actifs || {}), evenements: (m.evenements || []).slice(-40) });

// Lit le flux JSON de Claude Code ligne par ligne : quel sous-agent démarre, ce qu'il fait, quand il a fini.
function lireFlux(m, texte) {
  const lignes = texte.split('\n'); m.reste = lignes.pop();
  for (const l of lignes) {
    let o; try { o = JSON.parse(l); } catch { continue; }
    const parent = o.parent_tool_use_id, blocs = o.message?.content || [];
    if (o.type === 'assistant') for (const b of blocs) {
      if (b.type === 'tool_use' && ['Task', 'Agent'].includes(b.name)) {
        const qui = b.input?.subagent_type || 'general'; m.actifs[b.id] = { qui, quoi: b.input?.description || 'travaille', debut: Date.now() };
        m.evenements.push({ de: 'claude', a: qui, texte: b.input?.description || 'nouvelle tâche' });
        noter({ qui: `claude:${qui}`, nom: qui, quoi: 'claude-agent-debut', mission: m.id, texte: b.input?.description || 'nouvelle tâche' });
      } else if (b.type === 'tool_use' && parent && m.actifs[parent]) m.actifs[parent].quoi = (b.name === 'Read' ? 'lit ' : b.name === 'Grep' ? 'cherche ' : b.name === 'Edit' || b.name === 'Write' ? 'écrit ' : b.name === 'Bash' ? 'lance ' : b.name + ' ') + String(b.input?.file_path || b.input?.pattern || b.input?.command || '').split(/[\\/]/).pop().slice(0, 40);
      else if (b.type === 'text' && !parent && b.text.trim() && !b.text.trim().startsWith('{')) m.evenements.push({ de: 'claude', texte: b.text.trim().slice(0, 220) });
    }
    if (o.type === 'user') for (const b of blocs) if (b.type === 'tool_result' && m.actifs[b.tool_use_id]) { const a = m.actifs[b.tool_use_id]; m.evenements.push({ de: a.qui, a: 'claude', texte: 'J’ai fini : ' + a.quoi, fini: true }); noter({ qui: `claude:${a.qui}`, nom: a.qui, quoi: 'claude-agent-fin', mission: m.id, texte: 'J’ai fini : ' + a.quoi }); delete m.actifs[b.tool_use_id]; }
    if (o.type === 'result') { m.journal = o.result || ''; m.cout = o.total_cost_usd; m.erreurClaude = o.is_error; }
  }
  if (m.evenements.length > 80) m.evenements = m.evenements.slice(-80);
}
export const enCours = () => [...missions.values()].filter(m => m.statut === 'en-cours').map(m => ({ id: m.id, texte: m.texte })); // pour prévenir avant d'éteindre Léo
export const lire = id => { const m = missions.get(id); return m ? resume(m) : null; };

// ---------- Confier une mission ----------
// Le prénom vient du profil (config) ; repli neutre s'il est vide.
const prenom = () => prenomUtilisateur();
const de = avecDe;
const CONSIGNE = (mode, texte, p = prenom()) => `Tu es le chef d'équipe ${p ? de(p) : 'de l’utilisateur'} sur ce dépôt. ${p || 'L’utilisateur'} décide de tout.
Suis AGENTS.md s'il existe (section « Comment Claude dirige l'équipe ») :
- petite modif (1 fichier, < 30 lignes, sans clé/réseau/suppression) → fais-la seul ;
- sinon : lance RÉELLEMENT tes sous-agents avec l'outil Task (pas de simulation) — explorateur d'abord, puis découpage, dev, testeur, securite si besoin, relecteur, et avis-exterieur (un autre modèle) avant de conclure. Un modèle adapté par tâche.
${mode === 'plan'
    ? 'MODE PLAN : ne modifie AUCUN fichier. Rends le découpage, qui fait quoi (sous-agent + modèle), les risques et ta recommandation.'
    : 'Tu travailles dans un worktree déjà créé pour cette mission. Ne crée pas d’autre branche, ne fais ni commit, ni fusion, ni push : Léo prépare le commit et ' + (p || 'l’utilisateur') + ' décidera.'}
N'écris jamais de clé ni de mot de passe. Termine par 4 lignes : Fait / Pas fait / Ce qui m'a manqué / Prochaine action.

Mission${p ? ' ' + de(p) : ''} :
${texte}`;

const OUTILS = ['Read', 'Edit', 'Write', 'Grep', 'Glob', 'Task', 'Agent', 'TodoWrite', 'Bash(npm test)', 'Bash(npm test:*)', 'Bash(node --check:*)', 'Bash(git status)', 'Bash(git diff:*)', 'Bash(git log:*)', 'Bash(codex exec:*)', 'Bash(gemini -p:*)'];

export async function lancer({ texte, depot = 'mandat', mode = 'plan', consigne = null, titre = null, onFin = null }) {
  texte = String(texte || '').trim(); if (!texte) throw new Error('Décris la mission.');
  const d = depots().find(x => x.id === depot); if (!d) throw new Error('Projet introuvable (il doit être un dépôt git).');
  const e = await etat(); if (!e.connecte) throw new Error(e.detail || 'Claude Code n’est pas prêt.');
  const id = Date.now().toString(36), slug = texte.toLowerCase().normalize('NFD').replace(/[^\w]+/g, '-').replace(/^-|-$/g, '').slice(0, 30) || 'mission';
  // Jamais de secret dans claude-missions.json : le texte gardé est masqué.
  const m = { id, texte: masquer(titre || texte), onFin, depot: d.id, depotNom: d.nom, mode, statut: 'en-cours', debut: Date.now(), journal: '', etape: 'Préparation' };
  missions.set(id, m); garder();
  noter({ qui: 'claude', nom: 'Claude Code', quoi: 'claude-debut', mission: id, statut: m.statut, texte: m.texte });
  (async () => {
    let cwd = d.dossier;
    if (mode === 'travail') {
      const base = (await git(d.dossier, 'rev-parse', '--abbrev-ref', 'HEAD')).sortie || 'main';
      m.base = base; m.branche = `agent/claude/${slug}-${id}`; m.worktree = join(dirname(d.dossier), basename(d.dossier) + '-travaux', `claude-${slug}-${id}`);
      m.etape = 'Création du worktree';
      const w = await git(d.dossier, 'worktree', 'add', m.worktree, '-b', m.branche, base);
      if (!w.ok) { m.statut = 'echec'; m.journal = w.sortie; noterErreur('mission', new Error('Le worktree de la mission n’a pas pu être créé.'), { details: { mode } }); garder(); noter({ qui: 'claude', nom: 'Claude Code', quoi: 'claude-fin', mission: id, statut: m.statut, texte: 'Le worktree n’a pas pu être créé.' }); return; }
      cwd = m.worktree;
    }
    m.etape = 'Claude dirige l’équipe';
    m.actifs = {}; m.evenements = []; m.reste = '';
    const args = ['-p', ...argsModele(), '--output-format', 'stream-json', '--verbose', '--permission-mode', mode === 'plan' ? 'plan' : 'acceptEdits', '--allowedTools', ...OUTILS];
    const r = await exec('claude', args, { cwd, entree: consigne || CONSIGNE(mode, texte), ms: (mode === 'plan' ? 15 : 45) * 60e3, suivi: (s, p) => { if (p) m.proc = p; const neuf = s.slice(m.lu || 0); m.lu = s.length; lireFlux(m, (m.reste || '') + neuf); } });
    lireFlux(m, (m.reste || '') + '\n'); m.proc = undefined; m.actifs = {}; m.fin = Date.now();
    if (!m.journal) m.journal = r.sortie.split('\n').filter(l => !l.startsWith('{')).join('\n').slice(-3000) || 'Claude n’a rien rendu.';
    if (mode === 'travail') {
      m.etape = 'Préparation du commit';
      await git(cwd, 'add', '-A');
      const c = await git(cwd, '-c', 'user.name=Claude (Dis Léo)', '-c', 'user.email=noreply@anthropic.com', 'commit', '-m', 'Claude : ' + texte.slice(0, 70));
      m.diff = (await git(d.dossier, 'diff', '--stat', `${m.base}...${m.branche}`)).sortie;
      m.vide = !c.ok && /nothing to commit|rien à valider/i.test(c.sortie);
      m.etape = 'Léo lance les vrais tests';
      const v = await testerCopie(cwd, d.dossier).catch(x => ({ etat: 'pas-lance', phrase: `Les tests n’ont pas pu être lancés : ${x.message}`, sortie: '' }));
      m.tests = v.phrase; m.essais = { etat: v.etat, commande: v.commande || null, sortie: v.sortie };
    }
    if (m.onFin) { try { await m.onFin(m); } catch (e) { m.journal += '\n' + e.message; } }
    delete m.onFin; m.statut = r.ok && !m.erreurClaude ? (mode === 'travail' && !m.vide ? 'a-valider' : 'fini') : 'echec'; m.etape = '';
    if (m.statut === 'echec') noterErreur('mission', new Error(m.erreurClaude ? 'Claude a signalé une erreur pendant la mission.' : 'La mission Claude s’est arrêtée en échec.'), { details: { mode } });
    garder();
    noter({ qui: 'claude', nom: 'Claude Code', quoi: 'claude-fin', mission: id, statut: m.statut });
  })().catch(err => { m.statut = 'echec'; m.journal += '\n' + err.message; noterErreur('mission', err, { details: { mode } }); garder(); noter({ qui: 'claude', nom: 'Claude Code', quoi: 'claude-fin', mission: id, statut: m.statut, texte: err.message }); });
  return resume(m);
}

export function arreter(id) { const m = missions.get(id); if (m?.proc) m.proc.kill(); if (m) { m.statut = 'interrompue'; garder(); } return { ok: true }; }

// ---------- Décision de l'utilisateur ----------
export async function fusionner(id) {
  const m = missions.get(id); if (!m || m.statut !== 'a-valider') throw new Error('Rien à fusionner.');
  const d = depots().find(x => x.id === m.depot);
  const propre = (await git(d.dossier, 'status', '--porcelain')).sortie;
  if (propre) throw new Error('Ton dossier principal a des changements non enregistrés : enregistre-les (commit) avant de fusionner.');
  const r = await git(d.dossier, 'merge', '--no-ff', m.branche, '-m', 'Fusion : ' + m.texte.slice(0, 70));
  if (!r.ok) { await git(d.dossier, 'merge', '--abort'); throw new Error('Conflit pendant la fusion : rien n’a été changé. ' + r.sortie.slice(-300)); }
  await git(d.dossier, 'worktree', 'remove', '--force', m.worktree); await git(d.dossier, 'branch', '-d', m.branche);
  m.statut = 'fusionnee'; garder(); return { ok: true, message: 'Fusionné dans ' + m.base + '. Rien n’est poussé : à toi de dire quand.' };
}
export async function abandonner(id) {
  const m = missions.get(id); if (!m) throw new Error('Mission introuvable.');
  const d = depots().find(x => x.id === m.depot);
  if (m.worktree) { await git(d.dossier, 'worktree', 'remove', '--force', m.worktree); await git(d.dossier, 'branch', '-D', m.branche); }
  m.statut = 'abandonnee'; garder(); return { ok: true };
}

// ---------- Formation : l'équipe de Claude forme les agents de Léo ----------
// Fiches des séances (dossier formations/ du dépôt) : ce que l'équipe de Claude a fait et comment le refaire.
// Elles s'ajoutent aux formations faites sur le PC (bouton « Former »), qui restent en tête.
export function fichesSeances(dossier = join(RACINE, 'formations')) {
  const f = {};
  if (!existsSync(dossier)) return f;
  for (const n of readdirSync(dossier).filter(x => /^seance-\d+[a-z]?\.json$/.test(x)).sort().reverse()) { // la plus récente d'abord
    let j; try { j = JSON.parse(readFileSync(join(dossier, n), 'utf8')); } catch { continue; }
    for (const x of j.formations || []) {
      if (!x?.agent || !Array.isArray(x.regles)) continue;
      const a = f[x.agent] ||= { de: x.de || 'équipe de Claude', regles: [], piege: x.piege || '', exemple: x.exemple || '', seance: j.seance };
      a.regles.push(...x.regles.map(String));
    }
  }
  return f;
}
export function formations() {
  const loc = lireJson('formations.json', {}), rep = fichesSeances(), f = { ...loc };
  for (const [id, r] of Object.entries(rep)) {
    const l = loc[id];
    f[id] = l ? { ...l, regles: [...new Set([...(l.regles || []), ...r.regles])].slice(0, 12), piege: l.piege || r.piege, exemple: l.exemple || r.exemple }
      : { ...r, regles: [...new Set(r.regles)].slice(0, 12) };
  }
  return f;
}
export function formationPour(agentId) {
  const f = formations()[agentId]; if (!f) return '';
  return `\nFormation reçue de ${f.de} (équipe de Claude) — applique-la :\n${(f.regles || []).map(x => '- ' + x).join('\n')}${f.piege ? `\nPiège à éviter : ${f.piege}` : ''}${f.exemple ? `\nExemple de bon rendu : ${f.exemple}` : ''}\n`;
}
// Formation du métier : un cerveau qui fait du code reçoit aussi la fiche de l'agent de code formé (ex. relais de Codex).
export function formationMetier(competence, agentId, equipe = []) {
  const f = formations();
  const modele = equipe.find(a => a.id !== agentId && f[a.id] && (a.competences || []).includes(competence) && a.type === 'cli') || equipe.find(a => a.id !== agentId && f[a.id] && (a.competences || []).includes(competence));
  return modele ? formationPour(modele.id).replace('Formation reçue de', `Formation du métier « ${competence} » (donnée à ${modele.nom}) par`) : '';
}
export async function former() {
  const Ag = await import('./agents.mjs'), v = await Ag.vue();
  const eleves = v.equipe.filter(a => ['interne', 'cerveau', 'cli', 'perso'].includes(a.type) && a.id !== 'claude-code'), agents = eleves.map(a => `- ${a.id} : ${a.nom} (${a.poste || a.type}) — sait : ${(a.competences || []).join(', ')}`).join('\n');
  const passees = (v.missions || []).filter(m => m.envoi !== 'local' && !m.code).slice(0, 5).map(m => `• Mission « ${m.texte} » :\n${(m.etapes || []).map(e => `  - ${e.agent?.id || '?'} → ${e.statut}${(e.revues || []).flatMap(x => x.problemes).length ? ' | relecture : ' + e.revues.flatMap(x => x.problemes).join(' ; ') : ''}\n    ${String(e.resultat || '').slice(0, 300).replace(/\n/g, ' ')}`).join('\n')}`).join('\n') || '(aucune mission encore)';
  const consigne = `Tu es Claude, chef d'équipe. Ta mission : FORMER les agents de Léo (Dis Léo) pour qu'ils fassent un travail de qualité, même avec des cerveaux gratuits plus faibles.
OBLIGATOIRE : lance réellement tes sous-agents avec l'outil Task (en parallèle) : « relecteur » analyse leurs rendus passés, « testeur » repère ce qui manque de vérification, puis « avis-exterieur » (un autre modèle) contrôle tes fiches. N'écris les fiches qu'après leurs retours. Ne modifie aucun fichier.

Agents de Léo :
${agents}

Leurs dernières missions (avec les problèmes relevés en relecture) :
${passees}

Pour CHAQUE agent de Léo utile, écris une fiche courte et concrète. Choisis comme formateur le sous-agent de ton équipe le plus proche de son métier (testeur, securite, relecteur, dev-moteur, documentaliste, chef-de-projet, architecte, explorateur).
Réponds UNIQUEMENT avec ce JSON (sans texte autour) :
{"formations":[{"agent":"<id de l'agent de Léo>","de":"<nom de ton sous-agent formateur>","regles":["3 à 5 règles précises et vérifiables"],"piege":"l'erreur la plus fréquente à éviter","exemple":"un mini exemple de bon rendu (1 à 3 lignes)"}]}`;
  return lancer({ texte: 'Former l’équipe de Léo', titre: 'Formation de l’équipe de Léo', depot: 'mandat', mode: 'plan', consigne, onFin: async m => {
    const j = /\{[\s\S]*"formations"[\s\S]*\}/.exec(m.journal || ''); if (!j) throw new Error('Pas de fiches de formation lisibles dans la réponse.');
    const liste = JSON.parse(j[0]).formations || [], f = lireJson('formations.json', {}), ids = new Set(eleves.map(a => a.id));
    for (const x of liste) if (ids.has(x.agent)) { f[x.agent] = { de: x.de, regles: (x.regles || []).slice(0, 6), piege: x.piege || '', exemple: x.exemple || '', le: Date.now() }; m.evenements.push({ de: x.de, a: x.agent, texte: (x.regles || [])[0] || 'Voici ta formation.', formation: true }); }
    ecrireJson('formations.json', f); m.formes = liste.filter(x => ids.has(x.agent)).map(x => ({ agent: x.agent, nom: v.equipe.find(a => a.id === x.agent)?.nom, de: x.de, regles: x.regles }));
    m.journal = `${m.formes.length} agents de Léo formés.\n\n` + m.formes.map(x => `${x.de} → ${x.nom} :\n${(x.regles || []).map(r => '  • ' + r).join('\n')}`).join('\n\n');
  } });
}
