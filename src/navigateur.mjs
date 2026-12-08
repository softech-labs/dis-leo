// Le navigateur de Léo : celui que TU choisis (Chrome, Edge, Opera, Brave, Firefox…).
// Léo y ouvre tes rappels, LinkedIn, les pages des guides. Par défaut : le navigateur de Windows.
import { execFile } from 'node:child_process';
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

// Ouvre une adresse dans le navigateur choisi. L'adresse passe en argument, jamais dans une commande.
export function ouvrir(url, { copier } = {}) {
  if (!/^(https?:|mailto:|ms-windows-store:|ms-settings:)/i.test(String(url))) throw new Error('Adresse refusée.');
  if (process.platform !== 'win32') { execFile(process.platform === 'darwin' ? 'open' : 'xdg-open', [url], () => {}); return; }
  if (copier) execFile('powershell.exe', ['-NoProfile', '-Command', 'Set-Clipboard -Value $env:LEO_TEXTE'], { windowsHide: true, env: { ...process.env, LEO_TEXTE: copier } }, () => {});
  const n = /^https?:/i.test(url) && installes().find(x => x.id === choisi());
  if (n) execFile(n.exe, [url], { windowsHide: false }, () => {});
  else execFile('powershell.exe', ['-NoProfile', '-Command', 'Start-Process $env:LEO_URL'], { windowsHide: true, env: { ...process.env, LEO_URL: url } }, () => {});
}
