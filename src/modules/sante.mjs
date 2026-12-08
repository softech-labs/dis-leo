// Santé de la machine : Léo regarde ce qui ralentit ou met en danger ton PC, te prévient, et corrige après ton oui.
import { execFile } from 'node:child_process';
import { promisify } from 'node:util';
import { readdir, stat, unlink, statfs } from 'node:fs/promises';
import { join } from 'node:path';
import { tmpdir, totalmem, freemem, uptime } from 'node:os';
import { taille } from './pc.mjs';
import { lister as listerApplis } from './applis.mjs';

const exec = promisify(execFile);
export const besoinReseau = false;

// Logiciels connus pour ralentir, afficher des pubs ou s'installer en douce.
export const SUSPECTS = [/driver booster/i, /driver easy/i, /pc optimi[sz]er/i, /reimage/i, /segurazo/i, /web ?companion/i, /ask toolbar/i, /advanced systemcare/i, /wave browser/i, /onelaunch/i, /pc app store/i, /mypc backup/i, /bytefence/i, /shopping assistant/i, /search ?protect/i];

async function ps(script) {
  const { stdout } = await exec('powershell.exe', ['-NoProfile', '-Command', script], { maxBuffer: 20e6, windowsHide: true, timeout: 60000 });
  return stdout.trim() ? JSON.parse(stdout) : null;
}

async function tailleTemp(dir, prof = 3) {
  let total = 0, vieux = 0;
  const limite = Date.now() - 7 * 864e5;
  async function parcourir(d, p) {
    let e; try { e = await readdir(d, { withFileTypes: true }); } catch { return; }
    for (const x of e) {
      const f = join(d, x.name);
      if (x.isDirectory() && p > 0) await parcourir(f, p - 1);
      else if (x.isFile()) { try { const s = await stat(f); total += s.size; if (s.mtimeMs < limite) vieux += s.size; } catch {} }
    }
  }
  await parcourir(dir, prof);
  return { total, vieux };
}

export async function diagnostiquer() {
  const d = { plateforme: process.platform, memoire: { total: totalmem(), libre: freemem() }, allumeDepuisJours: uptime() / 86400, disques: [], demarrage: [], antivirus: [], defender: null, gourmands: [], applis: [] };
  d.temp = await tailleTemp(tmpdir());
  if (process.platform !== 'win32') {
    try { const s = await statfs('/'); d.disques.push({ nom: '/', total: s.blocks * s.bsize, libre: s.bavail * s.bsize }); } catch {}
    return d;
  }
  const lire = async (script, defaut) => { try { return (await ps(script)) ?? defaut; } catch { return defaut; } };
  const tab = v => (Array.isArray(v) ? v : v ? [v] : []);
  d.disques = tab(await lire('Get-CimInstance Win32_LogicalDisk -Filter "DriveType=3" | Select-Object DeviceID,Size,FreeSpace | ConvertTo-Json -Compress', [])).map(x => ({ nom: x.DeviceID, total: x.Size, libre: x.FreeSpace }));
  d.demarrage = tab(await lire('Get-CimInstance Win32_StartupCommand | Select-Object Name | ConvertTo-Json -Compress', [])).map(x => x.Name);
  d.antivirus = tab(await lire('Get-CimInstance -Namespace root/SecurityCenter2 -ClassName AntiVirusProduct | Select-Object displayName,productState | ConvertTo-Json -Compress', []))
    .map(x => ({ nom: x.displayName, actif: ((x.productState >> 12) & 0xF) === 1 })) // bit "activé" du productState
    .filter((a, i, l) => l.findIndex(b => b.nom === a.nom) === i); // Windows liste parfois deux fois le même antivirus
  d.defender = await lire('Get-MpComputerStatus | Select-Object AntivirusEnabled,RealTimeProtectionEnabled,AntivirusSignatureAge | ConvertTo-Json -Compress', null);
  d.gourmands = tab(await lire('Get-Process | Sort-Object WorkingSet64 -Descending | Select-Object -First 6 Name,WorkingSet64 | ConvertTo-Json -Compress', [])).map(x => ({ nom: x.Name, memoire: x.WorkingSet64 }));
  try { d.applis = (await listerApplis()).map(a => a.nom); } catch {}
  return d;
}

export function analyser(d) {
  const cartes = [];
  let note = 100;
  const carte = (cle, titre, resume, donnees, penalite, details = []) => { cartes.push({ cle: 'sante:' + cle, titre, resume, donnees, details }); note -= penalite; };

  if (d.plateforme === 'win32') {
    const tiers = d.antivirus.filter((a, i, l) => a.actif && !/defender/i.test(a.nom) && l.findIndex(b => b.nom === a.nom) === i);
    const defenderOk = d.defender ? d.defender.AntivirusEnabled && d.defender.RealTimeProtectionEnabled : d.antivirus.some(a => a.actif);
    if (!defenderOk && !tiers.length) carte('protection', 'Ta machine n’est pas protégée', 'Aucun antivirus actif. Celui de Windows est gratuit et suffit : je t’ouvre Sécurité Windows pour l’activer.', { type: 'ouvrir', cible: 'windowsdefender://threat' }, 30);
    if (tiers.length >= 2) carte('double-av', `Deux antivirus se gênent : ${tiers.map(a => a.nom).join(' et ')}`, 'Deux antivirus en même temps ralentissent ton PC et se bloquent entre eux. Garde-en un seul (celui de Windows suffit). Je t’ouvre la liste des applications.', { type: 'ouvrir', cible: 'ms-settings:appsfeatures' }, 15, tiers.map(a => a.nom));
    // 65535 = l'antivirus de Windows est éteint parce qu'un autre a pris le relais : normal, pas une alerte.
    if (d.defender?.AntivirusEnabled && d.defender.AntivirusSignatureAge > 3 && d.defender.AntivirusSignatureAge < 1000) carte('signatures', `Antivirus pas à jour depuis ${d.defender.AntivirusSignatureAge} jours`, 'Je lance la mise à jour des protections de Windows.', { type: 'maj-defender' }, 10);
    const suspects = d.applis.filter(n => SUSPECTS.some(r => r.test(n)));
    for (const n of suspects) carte('suspect:' + n, `« ${n} » ralentit souvent les PC`, 'Ce genre de logiciel affiche des pubs, tourne en fond ou s’installe en douce. Je te propose de le désinstaller (Windows te redemandera).', { type: 'desinstaller', nom: n }, 10);
    if (d.demarrage.length > 8) carte('demarrage', `${d.demarrage.length} programmes se lancent au démarrage`, 'C’est souvent pour ça qu’un PC met du temps à s’allumer. Je t’ouvre le Gestionnaire des tâches sur l’onglet Démarrage : désactive ceux que tu n’utilises pas.', { type: 'ouvrir', cible: 'taskmgr', args: ['/0', '/startup'] }, 8, d.demarrage.slice(0, 15));
  }
  for (const k of d.disques) {
    const pct = k.libre / k.total;
    if (pct < 0.1 || k.libre < 15 * 1024 ** 3) carte('disque:' + k.nom, `Disque ${k.nom} presque plein : ${taille(k.libre)} libres`, 'Un disque trop plein ralentit tout. Je peux vider les fichiers temporaires et chercher les doublons dans tes Téléchargements.', { type: 'info' }, pct < 0.05 ? 20 : 12);
  }
  if (d.temp.vieux > 500 * 1024 ** 2) carte('temp', `${taille(d.temp.vieux)} de fichiers temporaires inutiles`, 'Des fichiers temporaires de plus de 7 jours. Je les supprime définitivement (ce sont des restes de logiciels, rien de personnel).', { type: 'temp' }, 5);
  const occ = 1 - d.memoire.libre / d.memoire.total;
  if (occ > 0.85) carte('memoire', `Mémoire utilisée à ${Math.round(occ * 100)} %`, `Les plus gourmands : ${d.gourmands.slice(0, 3).map(g => `${g.nom} (${taille(g.memoire)})`).join(', ')}. Ferme ce que tu n’utilises pas, ou je t’ouvre le Gestionnaire des tâches.`, { type: 'ouvrir', cible: 'taskmgr' }, 8);
  if (d.allumeDepuisJours > 7) carte('redemarrer', `Ton PC n’a pas redémarré depuis ${Math.floor(d.allumeDepuisJours)} jours`, 'Un redémarrage libère la mémoire et termine les mises à jour. Fais-le quand ça t’arrange.', { type: 'info' }, 4);
  return { note: Math.max(0, note), cartes };
}

export async function preparer() {
  const d = await diagnostiquer();
  const { note, cartes } = analyser(d);
  derniereNote = note;
  return cartes;
}
export let derniereNote = null;

function ouvrir(cible, args = []) {
  const [cmd, a] = process.platform === 'win32' ? (cible === 'taskmgr' ? ['taskmgr', args] : ['cmd', ['/c', 'start', '', cible]]) : ['xdg-open', [cible]];
  execFile(cmd, a, { windowsHide: false }, () => {});
}

export async function agir(carte) {
  const d = carte.donnees;
  if (d.type === 'info') return { message: 'Noté. Je te le rappellerai si ça empire.' };
  if (d.type === 'ouvrir') { ouvrir(d.cible, d.args); return { message: 'C’est ouvert. Je reste là si tu as une question.' }; }
  if (d.type === 'maj-defender') {
    try { await exec('powershell.exe', ['-NoProfile', '-Command', 'Update-MpSignature'], { timeout: 300000, windowsHide: true }); return { message: 'Protections de Windows mises à jour.' }; }
    catch { ouvrir('windowsdefender://threat'); return { message: 'Windows demande les droits d’administrateur : je t’ai ouvert Sécurité Windows, clique sur « Rechercher des mises à jour ».' }; }
  }
  if (d.type === 'temp') {
    const limite = Date.now() - 7 * 864e5;
    let libere = 0, n = 0;
    async function vider(dir, p) {
      let e; try { e = await readdir(dir, { withFileTypes: true }); } catch { return; }
      for (const x of e) {
        const f = join(dir, x.name);
        if (x.isDirectory() && p > 0) await vider(f, p - 1);
        else if (x.isFile()) { try { const s = await stat(f); if (s.mtimeMs < limite) { await unlink(f); libere += s.size; n++; } } catch { /* fichier utilisé : on le laisse */ } }
      }
    }
    await vider(tmpdir(), 3);
    return { message: `${n} fichier(s) temporaire(s) supprimé(s), ${taille(libere)} libérés.` };
  }
  if (d.type === 'desinstaller') {
    try { await exec('winget', ['uninstall', '--name', d.nom, '--exact'], { timeout: 600000 }); return { message: `« ${d.nom} » désinstallé.` }; }
    catch { ouvrir('ms-settings:appsfeatures'); return { message: `Je t’ai ouvert la liste des applications : cherche « ${d.nom} » et clique sur Désinstaller.` }; }
  }
  throw new Error('Action inconnue.');
}
