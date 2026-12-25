// Le cerveau de ton PC, quand un document doit rester chez toi : est-il là, fermé, occupé, ou absent ?
// Avant, Léo confondait tout : un Ollama fermé, lent ou occupé devenait « aucun cerveau n'est allumé », et il proposait
// d'envoyer le document en ligne. Ici il regarde vraiment, ouvre Ollama s'il est installé mais fermé, et dit ce qui se passe.
import { existsSync } from 'node:fs';
import { join, dirname, isAbsolute, delimiter, win32 } from 'node:path';
import { homedir } from 'node:os';
import * as ia from './ia.mjs';
import { config } from './store.mjs';
import { etape, estArret, signalEnCours, verifierArret } from './flux.mjs';
import { lancerSansShell, trouver } from './lancer.mjs';
import { noterErreur } from './journal.mjs';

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

// Sans attendre ses sorties : l'appli Ollama, lancée par cette commande, les garderait ouvertes tant qu'elle tourne.
// Son dossier est mis dans le PATH : l'appli Ollama y cherche « ollama » pour allumer son serveur. Sans lui (Léo lancé avant
// l'installation d'Ollama), l'appli s'ouvre mais rien ne répond, sans aucun message (vu avec le vrai Ollama 0.40 sous Windows).
export const envOllama = (exe, env = process.env, sep = delimiter) => { const cle = Object.keys(env).find(k => k.toUpperCase() === 'PATH') || 'PATH'; return { ...env, [cle]: [dirname(exe), env[cle]].filter(Boolean).join(sep) }; };
const lancer = (exe, args) => new Promise(ok => { try { const p = lancerSansShell(exe, args, { windowsHide: true, stdio: 'ignore', cwd: homedir(), env: envOllama(exe) }); p.once('error', () => ok(false)); p.once('exit', code => ok(code === 0)); p.unref?.(); } catch { ok(false); } });
// « ollama list » ouvre lui-même l'appli Ollama, cachée, quand elle est fermée (Windows et macOS) : pas de fenêtre noire à garder.
// → 'allume' (il répond), 'absent' (pas installé ici), 'ferme' (installé, mais il ne s'ouvre pas).
let rate = 0, reveil = null; // un réveil raté n'est pas retenté pendant une minute, sauf si tu le demandes ; un seul réveil à la fois
export async function reveillerOllama({ outils = {}, force = false, delai = 45_000, pas = 500 } = {}) {
  const { chemin = cheminOllama, executer = lancer, regarder = () => ia.moteursLocaux({ attente: 3000 }) } = outils;
  verifierArret();
  // Les tests automatiques n'ouvrent jamais un vrai programme sur le PC de celui qui les lance.
  if (process.env.NODE_TEST_CONTEXT && !outils.executer) return 'absent';
  // OLLAMA_HOST vise une autre machine : la commande parlerait à elle, pas à ton PC.
  const exe = ia.ollamaSurCePc() ? chemin() : null; if (!exe) return 'absent';
  if (!reveil) {
    if (!force && Date.now() - rate < 60_000) return 'ferme';
    reveil = ouvrir({ exe, executer, regarder, delai, pas }).finally(() => { reveil = null; });
  }
  etape('cerveau', 'Ollama est fermé : je l’ouvre…');
  // « Arrêter » arrête l'attente, pas l'ouverture : une autre page l'attend peut-être aussi.
  let r = null; const p = reveil.then(x => { r = x; }, () => { r = 'ferme'; });
  while (!r) { verifierArret(); await Promise.race([p, dormir(250)]); }
  if (r === 'allume') etape('cerveau', 'Ollama est ouvert', 'fait');
  return r;
}
async function ouvrir({ exe, executer, regarder, delai, pas }) {
  const debut = Date.now(); let fin = debut + delai;
  // Le vrai Ollama peut mettre plus de 10 secondes à s'ouvrir, et la commande abandonne après 5 : on continue de le guetter.
  // Refusée tout de suite, en revanche (appli introuvable) : 5 secondes de plus suffisent.
  executer(exe, ['list']).catch(() => false).then(ok => { if (!ok && Date.now() - debut < 3000) fin = Math.min(fin, Date.now() + 5000); });
  while (Date.now() < fin) {
    if ((await regarder()).some(m => m.nom.startsWith('Ollama'))) { rate = 0; return 'allume'; }
    await dormir(pas);
  }
  rate = Date.now();
  noterErreur('ia', new Error('Ollama est installé mais ne s’ouvre pas'), { details: { etape: 'ouvrir Ollama' } });
  return 'ferme';
}

// Ollama peut servir de porte à un modèle qui tourne chez un service en ligne (« cloud »), même sous un autre nom : il le dit.
// → 'ici', 'ailleurs', 'ferme' (il vient de se fermer) ou 'inconnu' (pas de réponse). Dans le doute, le document n'est PAS donné.
export async function ouTourne(moteur) {
  if (moteur?.nom !== 'Ollama') return moteur?.enLigne ? 'ailleurs' : 'ici';
  for (const ms of [2500, 10_000]) {
    const limite = AbortSignal.timeout(ms), s = signalEnCours();
    try {
      const r = await fetch(moteur.url.replace(/\/v1$/, '/api/show'), { method: 'POST', headers: { 'Content-Type': 'application/json' }, body: JSON.stringify({ model: moteur.modele }), signal: s ? AbortSignal.any([s, limite]) : limite });
      if (r.ok) { const x = await r.json(); return x?.remote_host || x?.remote_model ? 'ailleurs' : 'ici'; }
    } catch (e) { if (estArret(e)) throw e; verifierArret(); if (!limite.aborted) return 'ferme'; /* occupé : un 2e essai */ }
    if (moteur.surPlace) return 'ici'; // sa liste vient de dire, il y a un instant, que ce modèle est sur ce PC
  }
  return 'inconnu';
}

// Le cerveau du PC, prêt à recevoir un document : { local, souci, nom, ouvert }.
// souci (quand local est null) : 'absent' | 'ferme' | 'lent' | 'sans-modele' | 'cloud'. ouvert : Léo vient d'ouvrir Ollama.
// reveiller : false = on regarde seulement (tu as mis les cerveaux en ligne en premier) ; force = tu as appuyé sur « Réessaie ».
export async function cerveauDuPc({ reveiller = true, force = false, outils } = {}) {
  const pret = m => (m && !m.enLigne ? m : null), regarder = async () => pret(await ia.moteurLocal({ force: true, attente: ia.ATTENTE_LOCALE }).catch(() => null));
  let ouvert = false, m = force ? null : pret(await ia.moteurLocal().catch(() => null));
  // Un « éteint » gardé en mémoire, ou vu en vitesse, n'est pas une preuve : on regarde vraiment, en prenant le temps.
  if (!m) m = await regarder();
  if (m) rate = 0; // il marche de nouveau : un vieux réveil raté ne compte plus
  let ou = m ? await ouTourne(m) : null;
  if (ou === 'ferme') { m = await regarder(); ou = m ? await ouTourne(m) : null; } // vu il y a une minute, fermé depuis
  const occupe = !m && ia.autreOccupe();
  if (occupe) return { local: null, souci: 'lent', nom: occupe, ouvert };
  if (!m && ia.etatOllama() === 'ferme') {
    const r = reveiller ? await reveillerOllama({ outils, force }) : installe(outils) ? 'ferme' : 'absent';
    if (r !== 'allume') return { local: null, souci: r, ouvert };
    ouvert = true; m = await regarder(); ou = m ? await ouTourne(m) : null;
  }
  verifierArret();
  if (!m) return { local: null, souci: { lent: 'lent', vide: 'sans-modele', cloud: 'cloud' }[ia.etatOllama()] || 'absent', ouvert };
  return ou === 'ici' ? { local: m, souci: null, ouvert } : { local: null, souci: ou === 'ailleurs' ? 'cloud' : 'lent', ouvert };
}
const installe = (outils = {}) => !(process.env.NODE_TEST_CONTEXT && !outils.chemin) && ia.ollamaSurCePc() && !!(outils.chemin || cheminOllama)();

// Le voyant du menu : { etat, nom?, modele?, auto }. etat : 'allume' | 'ouverture' | 'lent' | 'ferme' | 'sans-modele' | 'cloud' | 'absent'.
// ouvrir : 'auto' = la page de Léo vient de s'ouvrir (Ollama s'allume, sauf réglage contraire) ; 'demande' = tu as cliqué.
// L'ouverture continue toute seule : la page redemande l'état quelques secondes plus tard.
export async function etatDuPc({ ouvrir = null, outils } = {}) {
  const { ia: c } = config(), auto = c.ouvrirOllama ?? c.priorite !== 'en-ligne';
  if (c.fournisseur === 'aucune' && ouvrir !== 'demande') return { etat: 'absent', auto };
  if (reveil) return { etat: 'ouverture', auto };
  const m = await ia.moteurLocal({ force: true, attente: 4000 }).catch(() => null);
  if (m && !m.enLigne) return { etat: 'allume', nom: m.nom, modele: m.modele, auto };
  const etat = ia.etatOllama();
  if (etat !== 'ferme') return { etat: { lent: 'lent', vide: 'sans-modele', cloud: 'cloud' }[etat] || 'lent', nom: 'Ollama', auto };
  if (!installe(outils)) return { etat: 'absent', auto };
  if (ouvrir === 'demande' || ouvrir === 'auto' && auto) { reveillerOllama({ outils, force: ouvrir === 'demande' }).catch(() => {}); return { etat: reveil ? 'ouverture' : 'ferme', nom: 'Ollama', auto }; }
  return { etat: 'ferme', nom: 'Ollama', auto };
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
