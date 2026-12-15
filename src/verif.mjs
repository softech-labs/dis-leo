// Léo vérifie tous les cerveaux et agents de ta machine : branchés, installés mais éteints, à connecter.
import { spawn } from 'node:child_process';
import { existsSync } from 'node:fs';
import { join } from 'node:path';
import { homedir } from 'node:os';
import { lireJson } from './store.mjs';
import { executerSansShell } from './lancer.mjs';

const lancer = (cmd, args, ms = 15000) => new Promise(ok => executerSansShell(cmd, args, { windowsHide: true, timeout: ms }, (e, so, se) => ok({ ok: !e, sortie: String(so || '') + String(se || '') })));
const existe = cmd => lancer(process.platform === 'win32' ? 'where' : 'which', [cmd], 5000).then(r => r.ok);
const LOCALAPP = process.env.LOCALAPPDATA || join(homedir(), 'AppData', 'Local');

export async function verifier() {
  const lignes = [], actions = [];
  // 1. Cerveaux en ligne : on interroge vraiment chaque service avec ta clé.
  const { EN_LIGNE } = await import('./ia.mjs');
  const cles = lireJson('cles.json', {});
  for (const f of EN_LIGNE.filter(x => cles[x.id]?.cle)) {
    let etat;
    try { const r = await fetch(f.url + '/models', { headers: { Authorization: `Bearer ${cles[f.id].cle}` }, signal: AbortSignal.timeout(12000) }); etat = r.ok ? '✅ répond' : r.status === 401 ? '❌ clé refusée (à refaire)' : `⚠️ erreur ${r.status}`; }
    catch { etat = '⚠️ injoignable (connexion ?)'; }
    lignes.push(`• ${f.nom} — ${etat} · modèle : ${cles[f.id].modele || 'par défaut'}`);
  }
  // 2. Cerveaux sur ton PC (gratuits et privés).
  const { cerveau } = await import('./ia.mjs'); let local = await cerveau().catch(() => null); if (local?.enLigne) local = null;
  if (local) lignes.push(`• ${local.nom} sur ton PC — ✅ allumé · modèle : ${local.modele}`);
  if (await existe('ollama')) {
    const l = await lancer('ollama', ['list'], 10000);
    const modeles = l.sortie.split('\n').slice(1).map(x => x.split(/\s+/)[0]).filter(Boolean);
    if (!local || !/ollama/i.test(local.nom)) { lignes.push(`• Ollama — installé mais éteint${modeles.length ? ` · modèles : ${modeles.slice(0, 5).join(', ')}` : ' · aucun modèle téléchargé'}`); actions.push('Démarre Ollama'); }
  }
  if (existsSync(join(LOCALAPP, 'Programs', 'LM Studio')) || await existe('lms')) { if (!local || !/lm studio/i.test(local.nom)) { lignes.push('• LM Studio — installé mais pas lancé (ouvre-le et active « Start Server »)'); } }
  if (existsSync(join(LOCALAPP, 'Programs', 'Jan')) || existsSync(join(LOCALAPP, 'Programs', 'jan'))) { if (!local || !/jan/i.test(local.nom)) lignes.push('• Jan — installé mais pas lancé'); }
  // 3. Agents qui travaillent dans le terminal.
  const H = homedir();
  if (await existe('claude')) { const t = await lancer('claude', ['-p', '--model', 'claude-sonnet-5-5', 'Réponds juste ok'], 45000); const co = t.ok && !/not logged in|please run \/login|invalid api key|authentication/i.test(t.sortie); lignes.push(`• Claude Code — installé · ${co ? '✅ connecté' : '❌ pas connecté'}`); if (!co) actions.push('Connecte Claude Code'); }
  else lignes.push('• Claude Code — pas installé');
  if (await existe('codex')) { const s = (await lancer('codex', ['login', 'status'], 20000)).sortie; const co = /logged in/i.test(s) && !/not logged/i.test(s); lignes.push(`• Codex — installé · ${co ? '✅ connecté (compte ChatGPT)' : '❌ pas connecté'}`); if (!co) actions.push('Connecte Codex'); }
  if (await existe('gemini')) { const co = existsSync(join(H, '.gemini', 'oauth_creds.json')) || existsSync(join(H, '.gemini', 'google_accounts.json')); lignes.push(`• Gemini CLI — installé · ${co ? '✅ connecté' : '❌ pas connecté'}`); if (!co) actions.push('Connecte Gemini CLI'); }
  if (await existe('opencode')) lignes.push('• OpenCode — installé');
  return { texte: `Voici l’état de tous tes cerveaux et agents :\n${lignes.join('\n')}`, actions };
}

// Ouvrir un terminal pour une connexion (Claude Code, Codex, Gemini) : tu n'as qu'à suivre la page qui s'ouvre.
const CONNEXIONS = { claude: ['claude', 'Claude Code'], codex: ['codex login', 'Codex'], gemini: ['gemini', 'Gemini CLI'], ollama: ['ollama serve', 'Ollama'] };
export async function ouvrirTerminal(quoi) {
  const [commande, nom] = CONNEXIONS[quoi] || [];
  if (!commande) throw new Error('Je ne sais pas encore connecter cet outil.');
  if (!(await existe(commande.split(' ')[0]))) throw new Error(`${nom} n’est pas installé sur ce PC.`);
  if (process.platform === 'win32') spawn('cmd.exe', ['/c', 'start', `"${nom}"`, 'cmd', '/k', commande], { detached: true, stdio: 'ignore', windowsHide: false, shell: false }).unref();
  else spawn('x-terminal-emulator', ['-e', commande], { detached: true, stdio: 'ignore' }).unref();
  return nom;
}
