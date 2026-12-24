// Le cerveau de ton PC, quand un document doit rester chez toi : est-il là, fermé, occupé, ou absent ?
// Avant, Léo confondait tout : un Ollama fermé, lent ou occupé devenait « aucun cerveau n'est allumé », et il proposait
// d'envoyer le document en ligne. Ici il regarde vraiment, ouvre Ollama s'il est installé mais fermé, et dit ce qui se passe.
import { existsSync } from 'node:fs';
import { join, isAbsolute, delimiter, win32 } from 'node:path';
import { homedir } from 'node:os';
import * as ia from './ia.mjs';
import { etape, estArret, signalEnCours, verifierArret } from './flux.mjs';
import { executerSansShell, trouver } from './lancer.mjs';
import { noterErreur } from './journal.mjs';

const signal = ms => { const s = signalEnCours(); return s ? AbortSignal.any([s, AbortSignal.timeout(ms)]) : AbortSignal.timeout(ms); };
const dormir = ms => new Promise(ok => setTimeout(ok, ms));

// Où est Ollama sur ce PC ? Toujours un chemin complet (jamais un « ollama » qui traînerait dans le dossier courant), sinon null.
// L'endroit habituel d'abord : un Léo lancé avant l'installation d'Ollama ne le voit pas encore dans son PATH.
export function cheminOllama({ env = process.env, plateforme = process.platform, existe = existsSync, maison = homedir() } = {}) {
  if (plateforme === 'win32') {
    const local = env.LOCALAPPDATA || win32.join(maison, 'AppData', 'Local'), habituel = win32.join(local, 'Programs', 'Ollama', 'ollama.exe');
    if (existe(habituel)) return habituel;
    const vu = trouver('ollama', { env, plateforme, existe }); return win32.isAbsolute(vu) && /\.exe$/i.test(vu) ? vu : null;
  }
  const dossiers = [...String(env.PATH || '').split(delimiter).filter(d => isAbsolute(d)), '/usr/local/bin', '/opt/homebrew/bin', ...(plateforme === 'darwin' ? ['/Applications/Ollama.app/Contents/Resources'] : [])];
  return dossiers.map(d => join(d, 'ollama')).find(f => existe(f)) || null;
}

const lancer = (exe, args, ms) => new Promise(ok => { try { executerSansShell(exe, args, { windowsHide: true, timeout: ms, cwd: homedir() }, e => ok(!e)); } catch { ok(false); } });
// « ollama list » ouvre lui-même l'appli Ollama, cachée, quand elle est fermée (Windows et macOS) : pas de fenêtre noire à garder.
// → 'allume' (il répond), 'absent' (pas installé), 'ferme' (installé, mais il ne s'ouvre pas).
let rate = 0; // un réveil raté n'est pas retenté pendant une minute, sauf si tu le demandes
export async function reveillerOllama({ outils = {}, force = false, delai = 20_000, pas = 500 } = {}) {
  const { chemin = cheminOllama, executer = lancer, regarder = () => ia.moteursLocaux({ attente: 3000 }) } = outils;
  // Les tests automatiques n'ouvrent jamais un vrai programme sur le PC de celui qui les lance.
  if (process.env.NODE_TEST_CONTEXT && !outils.executer) return 'absent';
  const exe = chemin(); if (!exe) return 'absent';
  if (!ia.ollamaSurCePc()) return 'ferme'; // OLLAMA_HOST vise une autre machine : la commande parlerait à elle, pas à ton PC
  if (!force && Date.now() - rate < 60_000) return 'ferme';
  etape('cerveau', 'Ollama est fermé : je l’ouvre…');
  const fin = Date.now() + delai, la = async () => (await regarder()).some(m => m.nom.startsWith('Ollama'));
  let fini = false; const commande = executer(exe, ['list'], Math.min(delai, 15_000)).finally(() => { fini = true; });
  for (let apres = null; Date.now() < fin;) {
    verifierArret();
    if (await la()) { rate = 0; await commande; etape('cerveau', 'Ollama est ouvert', 'fait'); return 'allume'; }
    // La commande est finie et rien ne vient : encore 5 secondes (un PC lent), pas plus.
    if (fini) { apres ??= Date.now(); if (Date.now() - apres > 5000) break; }
    await dormir(pas);
  }
  rate = Date.now();
  noterErreur('ia', new Error('Ollama est installé mais ne s’ouvre pas'), { details: { etape: 'ouvrir Ollama' } });
  return 'ferme';
}

// Ollama peut servir de porte à un modèle qui tourne chez un service en ligne (« cloud »), même sous un autre nom : il le dit.
// → 'ici', 'ailleurs', ou 'inconnu' (il n'a pas répondu). Dans le doute, le document n'est PAS donné : on dit qu'il est occupé.
export async function ouTourne(moteur) {
  if (moteur?.nom !== 'Ollama') return moteur?.enLigne ? 'ailleurs' : 'ici';
  for (const ms of [2500, 10_000]) {
    try {
      const r = await fetch(moteur.url.replace(/\/v1$/, '/api/show'), { method: 'POST', headers: { 'Content-Type': 'application/json' }, body: JSON.stringify({ model: moteur.modele }), signal: signal(ms) });
      if (r.ok) { const x = await r.json(); return x?.remote_host || x?.remote_model ? 'ailleurs' : 'ici'; }
    } catch (e) { if (estArret(e)) throw e; verifierArret(); /* occupé : un 2e essai */ }
    if (moteur.surPlace) return 'ici'; // sa liste vient de dire, il y a un instant, que ce modèle est sur ce PC
  }
  return 'inconnu';
}

// Le cerveau du PC, prêt à recevoir un document : { local, souci, ouvert }.
// souci (quand local est null) : 'absent' | 'ferme' | 'lent' | 'sans-modele' | 'cloud'. ouvert : Léo vient d'ouvrir Ollama.
// reveiller : false = on regarde seulement (tu as mis les cerveaux en ligne en premier) ; force = tu as appuyé sur « Réessaie ».
export async function cerveauDuPc({ reveiller = true, force = false, outils } = {}) {
  const pret = m => (m && !m.enLigne ? m : null);
  let m = pret(await ia.moteurLocal().catch(() => null)), ouvert = false;
  // Un « éteint » gardé en mémoire, ou vu en vitesse, n'est pas une preuve : on regarde vraiment, en prenant le temps.
  if (!m) m = pret(await ia.moteurLocal({ force: true, attente: ia.ATTENTE_LOCALE }).catch(() => null));
  if (!m && ia.etatOllama() === 'ferme') {
    const r = reveiller ? await reveillerOllama({ outils, force }) : (cheminOllama() && !process.env.NODE_TEST_CONTEXT ? 'ferme' : 'absent');
    if (r !== 'allume') return { local: null, souci: r, ouvert };
    ouvert = true; m = pret(await ia.moteurLocal({ force: true, attente: ia.ATTENTE_LOCALE }).catch(() => null));
  }
  verifierArret();
  if (!m) return { local: null, souci: { lent: 'lent', vide: 'sans-modele', cloud: 'cloud' }[ia.etatOllama()] || 'absent', ouvert };
  const ou = await ouTourne(m);
  return ou === 'ici' ? { local: m, souci: null, ouvert } : { local: null, souci: ou === 'ailleurs' ? 'cloud' : 'lent', ouvert };
}

// Ce que Léo dit quand le cerveau du PC ne peut pas répondre (une phrase, sans point final).
export const DIRE = {
  absent: 'Aucun cerveau n’est allumé sur ton PC',
  ferme: 'Ollama est installé, mais il est fermé',
  lent: 'Ollama est ouvert, mais il est trop occupé pour me répondre',
  'sans-modele': 'Ollama est ouvert, mais il n’a encore aucun modèle (dans un terminal : ollama pull qwen3:4b)',
  cloud: 'Le modèle choisi dans Ollama tourne en ligne, pas sur ton PC',
};
export const REESSAYER = 'Réessaie avec mon PC';
