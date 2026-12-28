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

// outils : pour les tests seulement (simuler les commandes du PC).
export async function verifier({ lancer: lancerCmd = lancer, existe: existeCmd = existe } = {}) {
  const lignes = [], actions = [];
  // 1. Cerveaux en ligne : on interroge vraiment chaque service avec ta clé.
  const { EN_LIGNE, adresseDe } = await import('./ia.mjs');
  const cles = lireJson('cles.json', {});
  for (const f of EN_LIGNE.filter(x => cles[x.id]?.cle)) {
    let etat;
    try { const base = f.passerelle ? await (await import('./passerelle.mjs')).trouver() : adresseDe(f); if (!base) throw new Error('fermée'); const r = await fetch(base + '/models', { headers: { Authorization: `Bearer ${cles[f.id].cle}` }, signal: AbortSignal.timeout(12000) }); etat = r.ok ? '✅ répond' : r.status === 401 ? '❌ clé refusée (à refaire)' : `⚠️ erreur ${r.status}`; }
    catch { etat = f.passerelle ? '⚠️ application fermée (ouvre FreeLLMAPI)' : '⚠️ injoignable (connexion ?)'; }
    lignes.push(`• ${f.nom} — ${etat} · modèle : ${cles[f.id].modele || 'par défaut'}`);
  }
  // 2. Cerveaux sur ton PC (gratuits et privés). On interroge vraiment chaque moteur, sans cache :
  // un cerveau en ligne mis en premier ne doit pas cacher Ollama, ni un vieux « éteint » d'il y a une minute.
  const I = await import('./ia.mjs');
  let vus = await I.moteursLocaux();
  const allume = nom => vus.find(m => m.nom === nom && m.modeles.length);
  if (await existeCmd('ollama')) {
    const sansModele = vus.find(m => m.nom === 'Ollama' && !m.modeles.length);
    if (!allume('Ollama') && !sansModele) {
      const l = await lancerCmd('ollama', ['list'], 10000);
      const modeles = l.ok ? l.sortie.split('\n').slice(1).map(x => x.split(/\s+/)[0]).filter(Boolean) : [];
      if (l.ok) vus = await I.moteursLocaux({ attente: 8000 }); // « ollama list » répond : le serveur tourne (ou vient de démarrer), on regarde encore
      if (vus.find(m => m.nom === 'Ollama')) { /* vu au second essai : affiché plus bas */ } else if (l.ok) {
        // Le serveur tourne (la commande l'a joint) mais Léo ne le joint pas à son adresse : on ne repropose pas de le démarrer.
        const ou = I.adresseOllama().replace(/\/v1$/, '');
        lignes.push(`• Ollama — allumé (« ollama list » répond${modeles.length ? ` · modèles : ${modeles.slice(0, 5).join(', ')}` : ''}), mais je ne le joins pas à ${ou}. Si tu as changé OLLAMA_HOST, ferme et relance Léo ; sinon, ton pare-feu bloque peut-être Léo.`);
      } else { lignes.push('• Ollama — installé mais éteint'); actions.push('Démarre Ollama'); }
    }
  }
  for (const m of vus) {
    if (m.modeles.length) lignes.push(`• ${m.nom} sur ton PC — ✅ allumé · modèle : ${m.modele}`);
    else if (m.nom === 'Ollama') lignes.push('• Ollama sur ton PC — ✅ allumé · aucun modèle téléchargé (dans un terminal : ollama pull qwen3:4b)');
  }
  if (existsSync(join(LOCALAPP, 'Programs', 'LM Studio')) || await existeCmd('lms')) { if (!allume('LM Studio')) { lignes.push('• LM Studio — installé mais pas lancé (ouvre-le et active « Start Server »)'); } }
  if (existsSync(join(LOCALAPP, 'Programs', 'Jan')) || existsSync(join(LOCALAPP, 'Programs', 'jan'))) { if (!allume('Jan')) lignes.push('• Jan — installé mais pas lancé'); }
  // Ce que la discussion utilise maintenant (on rafraîchit sa mémoire pour qu'elle voie le moteur allumé tout de suite).
  await I.moteurLocal({ force: true }).catch(() => null);
  const actuel = await I.cerveau().catch(() => null);
  const localPret = vus.some(m => m.modeles.length);
  const surPC = actuel && !actuel.enLigne && I.estLocale(actuel.url);
  if (actuel) lignes.push(`• Pour discuter, j’utilise d’abord : ${actuel.nom} · ${actuel.modele}${surPC ? ' (sur ton PC, gratuit et privé)' : localPret ? ' (« En ligne » est en premier dans Paramètres ; ton cerveau sur le PC sert de secours)' : ''}`);
  if (actuel && !surPC && localPret) actions.push(`Mets ${vus.find(m => m.modeles.length).nom} en premier`);
  // 3. Agents qui travaillent dans le terminal.
  const H = homedir();
  if (await existeCmd('claude')) { const t = await lancerCmd('claude', ['-p', 'Réponds juste ok'], 45000); const plein = /hit your .{0,30}limit|usage limit reached/i.test(t.sortie), co = t.ok && !plein && !/not logged in|please run \/login|invalid api key|authentication/i.test(t.sortie); lignes.push(`• Claude Code — installé · ${co ? '✅ connecté' : plein ? '⏳ limite atteinte pour le moment' : '❌ pas connecté'}`); if (!co) actions.push(plein ? 'Continue gratuitement' : 'Connecte Claude Code'); }
  else lignes.push('• Claude Code — pas installé');
  if (await existeCmd('codex')) { const s = (await lancerCmd('codex', ['login', 'status'], 20000)).sortie; const co = /logged in/i.test(s) && !/not logged/i.test(s); lignes.push(`• Codex — installé · ${co ? '✅ connecté (compte ChatGPT)' : '❌ pas connecté'}`); if (!co) actions.push('Connecte Codex'); }
  if (await existeCmd('gemini')) { const co = existsSync(join(H, '.gemini', 'oauth_creds.json')) || existsSync(join(H, '.gemini', 'google_accounts.json')); lignes.push(`• Gemini CLI — installé · ${co ? '✅ connecté' : '❌ pas connecté'}`); if (!co) actions.push('Connecte Gemini CLI'); }
  if (await existeCmd('opencode')) lignes.push('• OpenCode — installé');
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
