// Le navigateur de Léo : celui que TU choisis (Chrome, Edge, Opera, Brave, Firefox…).
// Léo y ouvre tes rappels, LinkedIn, les pages des guides. Par défaut : le navigateur de Windows.
import { execFile, spawn } from 'node:child_process';
import { existsSync } from 'node:fs';
import { join } from 'node:path';
import { lireJson, ecrireJson } from './store.mjs';

const L = process.env.LOCALAPPDATA || '', PF = process.env.ProgramFiles || 'C:\\Program Files', PF86 = process.env['ProgramFiles(x86)'] || 'C:\\Program Files (x86)';
export const CONNUS = [
  { id: 'chrome', nom: 'Google Chrome', chemins: [join(PF, 'Google\\Chrome\\Application\\chrome.exe'), join(PF86, 'Google\\Chrome\\Application\\chrome.exe'), join(L, 'Google\\Chrome\\Application\\chrome.exe')] },
  { id: 'edge', nom: 'Microsoft Edge', chemins: [join(PF86, 'Microsoft\\Edge\\Application\\msedge.exe'), join(PF, 'Microsoft\\Edge\\Application\\msedge.exe')] },
  { id: 'opera', nom: 'Opera', chemins: [join(L, 'Programs\\Opera\\opera.exe'), join(L, 'Programs\\Opera\\launcher.exe')] },
  { id: 'operagx', nom: 'Opera GX', chemins: [join(L, 'Programs\\Opera GX\\opera.exe'), join(L, 'Programs\\Opera GX\\launcher.exe')] },
  { id: 'brave', nom: 'Brave', chemins: [join(PF, 'BraveSoftware\\Brave-Browser\\Application\\brave.exe'), join(L, 'BraveSoftware\\Brave-Browser\\Application\\brave.exe')] },
  { id: 'firefox', nom: 'Firefox', chemins: [join(PF, 'Mozilla Firefox\\firefox.exe'), join(PF86, 'Mozilla Firefox\\firefox.exe')] },
  { id: 'vivaldi', nom: 'Vivaldi', chemins: [join(L, 'Vivaldi\\Application\\vivaldi.exe')] },
];

export function installes() {
  if (process.platform !== 'win32') return [];
  return CONNUS.map(n => ({ ...n, exe: n.chemins.find(c => existsSync(c)) })).filter(n => n.exe);
}
export const choisi = () => lireJson('config.json', {}).navigateur || null;
export function choisir(id) {
  const n = id === 'defaut' ? null : installes().find(x => x.id === id);
  if (id !== 'defaut' && !n) throw new Error('Je ne trouve pas ce navigateur sur ton PC.');
  ecrireJson('config.json', { ...lireJson('config.json', {}), navigateur: n ? n.id : null });
  return n;
}

// Lance un programme sans jamais faire planter Léo. Renvoie une promesse : true si ça a marché.
// attente : au-delà, un programme encore en marche (navigateur lancé) compte comme réussi.
function lancer(cmd, args, opts = {}, attente = 3000) {
  return new Promise(res => {
    let fini = false; const fin = v => { if (!fini) { fini = true; res(v); } };
    let p;
    // detached : le navigateur vit sa vie (sinon, sous Windows, éteindre Léo fermerait le navigateur qu'il a ouvert).
    try { p = opts.detached ? spawn(cmd, args, { stdio: 'ignore', ...opts }) : execFile(cmd, args, opts, err => fin(!err)); if (opts.detached) p.unref?.(); } catch { fin(false); return; }
    p.on?.('error', () => fin(false));
    if (attente === 0) p.on?.('spawn', () => fin(true));
    else if (Number.isFinite(attente)) p.on?.('spawn', () => setTimeout(() => fin(true), attente).unref?.());
  });
}

// Ouvre une adresse dans le navigateur choisi. L'adresse passe en argument, jamais dans une commande.
// Renvoie une promesse { ouvert, copie } : ce qui s'est VRAIMENT passé (pour ne jamais dire « c'est ouvert » à tort).
// Hors Windows, le texte n'est pas copié (copie: false) : à l'appelant de le dire.
export function ouvrir(url, { copier } = {}) {
  if (!/^(https?:|mailto:|ms-windows-store:|ms-settings:)/i.test(String(url))) throw new Error('Adresse refusée.');
  if (process.platform !== 'win32') {
    return lancer(process.platform === 'darwin' ? 'open' : 'xdg-open', [url]).then(ouvert => ({ ouvert, copie: false }));
  }
  const copie = copier ? lancer('powershell.exe', ['-NoProfile', '-Command', 'Set-Clipboard -Value $env:LEO_TEXTE'], { windowsHide: true, timeout: 15000, env: { ...process.env, LEO_TEXTE: copier } }, Infinity) : Promise.resolve(false);
  const n = /^https?:/i.test(url) && installes().find(x => x.id === choisi());
  const ouvert = n ? lancer(n.exe, [url], { windowsHide: false, detached: true }, 0)
    : lancer('powershell.exe', ['-NoProfile', '-Command', 'Start-Process $env:LEO_URL'], { windowsHide: true, timeout: 15000, env: { ...process.env, LEO_URL: url } }, Infinity);
  return Promise.all([ouvert, copie]).then(([o, c]) => ({ ouvert: o, copie: c }));
}
