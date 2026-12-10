// Page « Claude » : Leonel confie une mission à Claude Code, qui dirige ses sous-agents (.claude/agents)
// dans un worktree isolé. Rien n'est fusionné ni poussé sans le oui de Leonel.
import { spawn } from 'node:child_process';
import { existsSync, readdirSync, readFileSync } from 'node:fs';
import { join, dirname, basename } from 'node:path';
import { fileURLToPath } from 'node:url';
import { lireJson, ecrireJson } from './store.mjs';

const RACINE = dirname(dirname(fileURLToPath(import.meta.url)));
const MODELE = 'claude-sonnet-5-5';
const missions = new Map(lireJson('claude-missions.json', []).map(m => [m.id, m.statut === 'en-cours' ? { ...m, statut: 'interrompue' } : m]));
const garder = () => ecrireJson('claude-missions.json', [...missions.values()].slice(-30).map(m => ({ ...m, proc: undefined })));

// Lance une commande et rend { ok, sortie } (sans jamais lever d'exception).
function exec(cmd, args, { cwd = RACINE, entree = null, ms = 60000, suivi = null } = {}) {
  return new Promise(res => {
    let sortie = '', fini = false;
    const p = spawn(cmd, args, { cwd, shell: process.platform === 'win32', windowsHide: true, env: { ...process.env, FORCE_COLOR: '0' } });
    const t = setTimeout(() => { if (!fini) { p.kill(); sortie += '\n(temps dépassé)'; } }, ms);
    const prendre = d => { sortie += d; if (suivi) suivi(sortie); };
    p.stdout.on('data', prendre); p.stderr.on('data', prendre);
    p.on('error', e => { fini = true; clearTimeout(t); res({ ok: false, sortie: e.message, proc: p }); });
    p.on('close', c => { fini = true; clearTimeout(t); res({ ok: c === 0, sortie: sortie.trim() }); });
    if (entree != null) { p.stdin.write(entree); p.stdin.end(); }
    if (suivi) suivi('', p);
  });
}
const git = (cwd, ...a) => exec('git', ['-c', 'core.quotepath=false', ...a], { cwd });

// ---------- État : Claude Code installé ? connecté (abonnement ou API) ? ----------
let cacheEtat = null;
export async function etat(forcer = false) {
  if (cacheEtat && !forcer && Date.now() - cacheEtat.le < 10 * 60e3) return cacheEtat;
  const v = await exec('claude', ['--version'], { ms: 20000 });
  let connecte = false, detail = '';
  if (v.ok) {
    const t = await exec('claude', ['-p', '--model', MODELE], { entree: 'Réponds juste : ok', ms: 60000 });
    connecte = t.ok && !/not logged in|\/login|invalid api key|authentication|credit balance/i.test(t.sortie);
    if (!connecte) detail = /credit balance/i.test(t.sortie) ? 'Crédit épuisé : recharge ou abonne-toi.' : 'Pas connecté : dans un terminal, lance claude puis /login.';
  } else detail = 'Claude Code n’est pas installé : npm install -g @anthropic-ai/claude-code';
  cacheEtat = { installe: v.ok, version: v.ok ? v.sortie.split(/\s/)[0] : '', connecte, detail, le: Date.now() };
  return cacheEtat;
}

// ---------- L'équipe de Claude (sous-agents d'un dépôt) ----------
export function equipeDe(dossier) {
  const d = join(dossier, '.claude', 'agents'); if (!existsSync(d)) return [];
  return readdirSync(d).filter(f => f.endsWith('.md')).map(f => {
    const fm = /^---\r?\n([\s\S]*?)\r?\n---/.exec(readFileSync(join(d, f), 'utf8')); if (!fm) return null;
    const m = Object.fromEntries(fm[1].split(/\r?\n/).map(l => /^(\w[\w-]*)\s*:\s*(.*)$/.exec(l)).filter(Boolean).map(x => [x[1], x[2].trim()]));
    return m.name ? { nom: m.name, poste: m.poste || m.name, modele: m.moteur === 'codex' ? 'GPT / Gemini' : (m.model || 'sonnet'), role: m.description || '' } : null;
  }).filter(Boolean);
}

export function depots() {
  const l = [{ id: 'mandat', nom: 'Dis Léo', dossier: RACINE }];
  for (const p of lireJson('projets.json', [])) if (p.dossier && existsSync(join(p.dossier, '.git')) && p.dossier !== RACINE) l.push({ id: p.id, nom: p.nom, dossier: p.dossier });
  return l.map(d => ({ ...d, equipe: equipeDe(d.dossier) }));
}

export async function vue() {
  return { etat: await etat(), depots: depots(), missions: [...missions.values()].reverse().map(resume) };
}
const resume = m => ({ ...m, proc: undefined, journal: (m.journal || '').slice(-6000) });
export const lire = id => { const m = missions.get(id); return m ? resume(m) : null; };

// ---------- Confier une mission ----------
const CONSIGNE = (mode, texte) => `Tu es le chef d'équipe de Leonel sur ce dépôt. Leonel est le patron : il décide.
Suis AGENTS.md s'il existe (section « Comment Claude dirige l'équipe ») :
- petite modif (1 fichier, < 30 lignes, sans clé/réseau/suppression) → fais-la seul ;
- sinon : sous-agent explorateur d'abord, puis découpage, dev, testeur, securite si besoin, relecteur, et avis-exterieur (un autre modèle) avant de conclure. Un modèle adapté par tâche.
${mode === 'plan'
    ? 'MODE PLAN : ne modifie AUCUN fichier. Rends le découpage, qui fait quoi (sous-agent + modèle), les risques et ta recommandation.'
    : 'Tu travailles dans un worktree déjà créé pour cette mission. Ne crée pas d’autre branche, ne fais ni commit, ni fusion, ni push : Léo prépare le commit et Leonel décidera.'}
N'écris jamais de clé ni de mot de passe. Termine par 4 lignes : Fait / Pas fait / Ce qui m'a manqué / Prochaine action.

Mission de Leonel :
${texte}`;

const OUTILS = ['Read', 'Edit', 'Write', 'Grep', 'Glob', 'Task', 'Agent', 'TodoWrite', 'Bash(npm test)', 'Bash(npm test:*)', 'Bash(node --check:*)', 'Bash(git status)', 'Bash(git diff:*)', 'Bash(git log:*)', 'Bash(codex exec:*)', 'Bash(gemini -p:*)'];

export async function lancer({ texte, depot = 'mandat', mode = 'plan' }) {
  texte = String(texte || '').trim(); if (!texte) throw new Error('Décris la mission.');
  const d = depots().find(x => x.id === depot); if (!d) throw new Error('Projet introuvable (il doit être un dépôt git).');
  const e = await etat(); if (!e.connecte) throw new Error(e.detail || 'Claude Code n’est pas prêt.');
  const id = Date.now().toString(36), slug = texte.toLowerCase().normalize('NFD').replace(/[^\w]+/g, '-').replace(/^-|-$/g, '').slice(0, 30) || 'mission';
  const m = { id, texte, depot: d.id, depotNom: d.nom, mode, statut: 'en-cours', debut: Date.now(), journal: '', etape: 'Préparation' };
  missions.set(id, m); garder();
  (async () => {
    let cwd = d.dossier;
    if (mode === 'travail') {
      const base = (await git(d.dossier, 'rev-parse', '--abbrev-ref', 'HEAD')).sortie || 'main';
      m.base = base; m.branche = `agent/claude/${slug}-${id}`; m.worktree = join(dirname(d.dossier), basename(d.dossier) + '-travaux', `claude-${slug}-${id}`);
      m.etape = 'Création du worktree';
      const w = await git(d.dossier, 'worktree', 'add', m.worktree, '-b', m.branche, base);
      if (!w.ok) { m.statut = 'echec'; m.journal = w.sortie; garder(); return; }
      cwd = m.worktree;
    }
    m.etape = 'Claude dirige l’équipe';
    const args = ['-p', '--model', MODELE, '--output-format', 'text', '--permission-mode', mode === 'plan' ? 'plan' : 'acceptEdits', '--allowedTools', ...OUTILS.map(o => process.platform === 'win32' ? `"${o}"` : o)];
    const r = await exec('claude', args, { cwd, entree: CONSIGNE(mode, texte), ms: (mode === 'plan' ? 15 : 45) * 60e3, suivi: (s, p) => { if (p) m.proc = p; m.journal = s; } });
    m.proc = undefined; m.journal = r.sortie; m.fin = Date.now();
    if (mode === 'travail') {
      m.etape = 'Préparation du commit';
      await git(cwd, 'add', '-A');
      const c = await git(cwd, '-c', 'user.name=Claude (Dis Léo)', '-c', 'user.email=noreply@anthropic.com', 'commit', '-m', 'Claude : ' + texte.slice(0, 70));
      m.diff = (await git(d.dossier, 'diff', '--stat', `${m.base}...${m.branche}`)).sortie;
      m.vide = !c.ok && /nothing to commit|rien à valider/i.test(c.sortie);
      m.tests = (await exec('npm', ['test'], { cwd, ms: 5 * 60e3 })).sortie.split('\n').filter(l => /^# (pass|fail)/.test(l)).join(' · ') || 'pas de tests';
    }
    m.statut = r.ok ? (mode === 'travail' && !m.vide ? 'a-valider' : 'fini') : 'echec'; m.etape = '';
    garder();
  })().catch(err => { m.statut = 'echec'; m.journal += '\n' + err.message; garder(); });
  return resume(m);
}

export function arreter(id) { const m = missions.get(id); if (m?.proc) m.proc.kill(); if (m) { m.statut = 'interrompue'; garder(); } return { ok: true }; }

// ---------- Décision de Leonel ----------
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
