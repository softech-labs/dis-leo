// Module Applications : Léo liste tes logiciels, repère ce qui encombre, propose de désinstaller.
// La désinstallation passe par Windows (winget) : Windows te redemande confirmation. Double sécurité.
import { execFile } from 'node:child_process';
import { promisify } from 'node:util';
import { taille } from './pc.mjs';

const exec = promisify(execFile);
export const besoinReseau = false;

// Applis souvent préinstallées ou inutiles. Léo propose, tu décides.
const ENCOMBRANTS = [/candy crush/i, /wildtangent/i, /booking\.com/i, /mcafee/i, /norton/i, /avast/i, /avg /i, /bubble witch/i, /farmville/i, /disney\+/i, /spotify widget/i, /trial/i, /essai/i, /toolbar/i, /barre d'outils/i];
// À ne jamais proposer : Windows en a besoin.
const PROTEGES = [/microsoft visual c\+\+/i, /\.net/i, /windows/i, /driver/i, /pilote/i, /intel/i, /nvidia/i, /amd /i, /realtek/i, /microsoft edge webview/i, /directx/i, /runtime/i, /redistributable/i, /sdk/i];

// Ce que Léo sait faire pour toi avec certaines applis.
export const CAPACITES = [
  [/gmail|google chrome|outlook|thunderbird/i, 'je trie tes mails par expéditeur'],
  [/git\b|github desktop|visual studio code|intellij|android studio/i, 'tes IA peuvent me demander de créer des projets et des fichiers'],
  [/ollama/i, 'je l’utilise pour rédiger hors ligne, sans jeton'],
  [/whatsapp|telegram/i, 'je prépare tes réponses, tu les envoies en un geste'],
];

export async function lister() {
  if (process.platform !== 'win32') return [];
  const ps = `$k='HKLM:\\Software\\Microsoft\\Windows\\CurrentVersion\\Uninstall\\*','HKLM:\\Software\\WOW6432Node\\Microsoft\\Windows\\CurrentVersion\\Uninstall\\*','HKCU:\\Software\\Microsoft\\Windows\\CurrentVersion\\Uninstall\\*';
Get-ItemProperty $k -ErrorAction SilentlyContinue | Where-Object { $_.DisplayName -and -not $_.SystemComponent } |
Select-Object DisplayName,Publisher,InstallDate,EstimatedSize | ConvertTo-Json -Compress`;
  const { stdout } = await exec('powershell.exe', ['-NoProfile', '-Command', ps], { maxBuffer: 20e6, windowsHide: true });
  const brut = JSON.parse(stdout || '[]');
  const vus = new Set();
  return (Array.isArray(brut) ? brut : [brut]).map(a => ({
    nom: a.DisplayName, editeur: a.Publisher || '', taille: (a.EstimatedSize || 0) * 1024,
    installe: /^\d{8}$/.test(a.InstallDate || '') ? `${a.InstallDate.slice(0, 4)}-${a.InstallDate.slice(4, 6)}-${a.InstallDate.slice(6)}` : null,
  })).filter(a => !vus.has(a.nom) && vus.add(a.nom));
}

export function analyser(applis) {
  const visibles = applis.filter(a => !PROTEGES.some(r => r.test(a.nom)));
  const total = applis.reduce((s, a) => s + a.taille, 0);
  const capacites = [...new Set(applis.flatMap(a => CAPACITES.filter(([r]) => r.test(a.nom)).map(([, t]) => `${a.nom} : ${t}`)))];
  const cartes = [];
  for (const a of visibles) {
    const encombrant = ENCOMBRANTS.some(r => r.test(a.nom));
    const lourdEtVieux = a.taille > 1024 ** 3 && a.installe && Date.now() - Date.parse(a.installe) > 365 * 864e5;
    if (!encombrant && !lourdEtVieux) continue;
    cartes.push({
      cle: 'appli:' + a.nom,
      titre: `Désinstaller « ${a.nom} » ?`,
      resume: encombrant
        ? `Souvent préinstallée ou inutile${a.taille ? `, ${taille(a.taille)}` : ''}. Windows te demandera de confirmer.`
        : `${taille(a.taille)}, installée en ${a.installe.slice(0, 4)}. Tu t’en sers encore ? Windows te demandera de confirmer.`,
      details: [a.editeur || 'Éditeur inconnu'],
      gain: a.taille,
      donnees: { nom: a.nom },
    });
  }
  return { total, nombre: applis.length, capacites, cartes: cartes.sort((x, y) => y.gain - x.gain).slice(0, 12) };
}

export let derniereAnalyse = null;
export async function preparer({ applis } = {}) {
  derniereAnalyse = analyser(applis || await lister());
  return derniereAnalyse.cartes;
}

export async function agir(carte) {
  if (process.platform !== 'win32') throw new Error('La désinstallation n’est prise en charge que sous Windows pour l’instant.');
  try {
    await exec('winget', ['uninstall', '--name', carte.donnees.nom, '--exact', '--accept-source-agreements'], { windowsHide: false, timeout: 600_000 });
    return { message: `« ${carte.donnees.nom} » est désinstallée.` };
  } catch (e) {
    throw new Error(`Windows n’a pas pu désinstaller « ${carte.donnees.nom} ». Tu peux le faire dans Paramètres > Applications.`);
  }
}
