// Réglages : Léo configure la machine à ta place. Tu dis oui, il le fait.
// Tout est réversible quand c'est possible, et ce qui demande les droits administrateur
// passe par la fenêtre de confirmation de Windows.
import { execFile } from 'node:child_process';
import { promisify } from 'node:util';
import { lireJson, ecrireJson } from '../store.mjs';
import { profil } from '../profil.mjs';
import { existsSync } from 'node:fs';
import { fileURLToPath } from 'node:url';
import { join } from 'node:path';
import { homedir } from 'node:os';
import * as travaux from '../travaux.mjs';

// Bionic (LM Studio) installe sa commande « lms » ici, sans l'ajouter au PATH.
export function cheminLms() {
  const p = join(homedir(), '.lmstudio', 'bin', process.platform === 'win32' ? 'lms.exe' : 'lms');
  return existsSync(p) ? p : 'lms';
}
export const CERVEAU = 'qwen3.5-4b';

const exec = promisify(execFile);
export const besoinReseau = false;

// Au démarrage, on ne touche jamais à ce qui protège ou fait marcher le matériel.
const PROTEGES_DEMARRAGE = /kaspersky|avp|defender|security|securit|antivirus|realtek|intel|nvidia|amd|radeon|audio|synaptics|touchpad|elan|bluetooth|onedrive sync|windows/i;

async function ps(script) {
  const { stdout } = await exec('powershell.exe', ['-NoProfile', '-Command', script], { windowsHide: true, timeout: 60000, maxBuffer: 10e6 });
  return stdout.trim();
}
async function existe(c) { try { await exec('where', [c], { windowsHide: true }); return true; } catch { return false; } }

export async function etat() {
  const e = { winget: false, demarrage: [], lmstudio: false, serveurLM: false, modeleLLM: false, git: false, gitNom: '' };
  if (process.platform !== 'win32') return e;
  e.winget = await existe('winget');
  try {
    const j = JSON.parse(await ps(`$r=Get-ItemProperty 'HKCU:\\Software\\Microsoft\\Windows\\CurrentVersion\\Run' -ErrorAction SilentlyContinue; $a=Get-ItemProperty 'HKCU:\\Software\\Microsoft\\Windows\\CurrentVersion\\Explorer\\StartupApproved\\Run' -ErrorAction SilentlyContinue;
$l=@(); if($r){ foreach($p in $r.PSObject.Properties){ if($p.Name -notlike 'PS*'){ $v=$null; if($a){$v=$a.($p.Name)}; $l+=[pscustomobject]@{nom=$p.Name; actif=(-not $v -or $v[0] -eq 2)} } } }; ConvertTo-Json -InputObject $l -Compress`) || '[]');
    e.demarrage = (Array.isArray(j) ? j : [j]).filter(x => x?.nom);
  } catch {}
  e.lmstudio = cheminLms() !== 'lms' || await existe('lms');
  if (e.lmstudio) {
    try { await fetch('http://127.0.0.1:1234/v1/models', { signal: AbortSignal.timeout(700) }); e.serveurLM = true; } catch {}
    try { const { stdout } = await exec(cheminLms(), ['ls'], { windowsHide: true, timeout: 30000 }); e.modeleLLM = /^\s*LLMS?\b/m.test(stdout.replace(/\x1b\[[0-9;]*m/g, '')); } catch {}
  }
  e.routines = lireJson('routines.json', []).length > 0;
  try { const { cerveau } = await import('../ia.mjs'); e.cerveau = !!(await cerveau()); } catch {}
  try { const { config } = await import('../store.mjs'); e.horsLigne = !!config().ia?.horsLigne; } catch {}
  e.git = await existe('git');
  if (e.git) { try { e.gitNom = (await exec('git', ['config', '--global', 'user.name'], { windowsHide: true })).stdout.trim(); } catch {} }
  return e;
}

export function analyser(e, p = {}) {
  const cartes = [];
  if (process.platform === 'win32' || e.plateforme === 'win32') {
    if (!e.winget) cartes.push({ cle: 'reglage:winget', titre: 'Permettre à Léo d’installer tout seul', resume: 'Il manque à Windows son « Programme d’installation d’applications » (winget). Une fois installé depuis le Microsoft Store (gratuit), Léo pourra installer tes logiciels sans que tu ouvres de page.', details: ['ms-windows-store://pdp/?productid=9NBLGGH4NNS1'], donnees: { type: 'ouvrir', cible: 'ms-windows-store://pdp/?productid=9NBLGGH4NNS1', aVerifier: true } });
    if (e.demarrage && !e.demarrage.some(x => x.nom === 'DisLeo') && e.routines) cartes.push({ cle: 'reglage:leo-demarrage', titre: 'Lancer Léo au démarrage de Windows', resume: 'Tu as une routine : pour qu’elle se fasse toute seule, Léo doit être allumé. Je le lance en silence à chaque démarrage (aucune fenêtre). Réversible : « ne lance plus Léo au démarrage ».', details: ['Entrée de démarrage : DisLeo'], donnees: { type: 'leo-demarrage' } });
    for (const d of e.demarrage.filter(x => x.actif && !PROTEGES_DEMARRAGE.test(x.nom) && x.nom !== 'DisLeo')) {
      cartes.push({ cle: 'reglage:demarrage:' + d.nom, titre: `Ne plus lancer « ${d.nom} » au démarrage`, resume: 'Ton PC s’allumera plus vite. Le programme reste installé : tu pourras toujours l’ouvrir toi-même. Réversible.', details: [d.nom], donnees: { type: 'demarrage', nom: d.nom } });
    }
    if (!e.cerveau) cartes.push({ cle: 'reglage:cerveau-en-ligne', titre: 'Brancher un cerveau en ligne gratuit (Qwen via OpenRouter)', resume: 'Rien à télécharger. Crée une clé gratuite sur OpenRouter (c’est toi qui crées le compte), puis colle-la dans la discussion avec Léo : « ma clé sk-or-… ». Léo choisit tout seul un modèle Qwen gratuit. Les textes que tu lui fais rédiger partent chez OpenRouter ; tes fichiers restent chez toi.', details: ['https://openrouter.ai/settings/keys', 'Autres choix : Groq (gratuit), Qwen officiel (quota gratuit puis payant).'], donnees: { type: 'ouvrir', cible: 'https://openrouter.ai/settings/keys', message: 'Page ouverte : crée ta clé, puis colle-la dans la discussion : « ma clé sk-or-… ».' } });
    if (e.lmstudio && !e.modeleLLM && e.horsLigne) cartes.push({ cle: 'reglage:cerveau', titre: 'Donner un cerveau à Léo (Qwen3.5 4B)', resume: 'Tu as déjà le moteur de LM Studio (installé avec Bionic), mais aucun modèle pour discuter. Je télécharge Qwen3.5 4B (gratuit, environ 3 Go) et je le branche : Léo pourra rédiger et réfléchir hors ligne, sans jeton.', details: [`Commandes : lms get ${CERVEAU} -y, puis lms server start`], donnees: { type: 'cerveau' } });
    else if (e.lmstudio && e.modeleLLM && !e.serveurLM) cartes.push({ cle: 'reglage:lmstudio', titre: 'Brancher LM Studio à Léo', resume: 'Je démarre le serveur local de LM Studio : Léo pourra se servir de son cerveau, hors ligne.', details: ['Commande : lms server start'], donnees: { type: 'commande', cmd: 'lms', args: ['server', 'start'] } });
    if (e.git && !e.gitNom && p.nom) cartes.push({ cle: 'reglage:git', titre: 'Configurer Git avec ton nom', resume: `Tes projets seront signés « ${p.nom} ».`, details: [`Commande : git config --global user.name "${p.nom}"`], donnees: { type: 'commande', cmd: 'git', args: ['config', '--global', 'user.name', p.nom] } });
  }
  return cartes;
}

export async function preparer({ e } = {}) {
  e = e || await etat();
  const { cartes, majCarte } = await import('../store.mjs');
  for (const c of cartes().filter(c => c.module === 'reglages' && c.statut === 'verifier')) {
    if (c.cle === 'reglage:winget' && e.winget) majCarte(c.id, { statut: 'fait', resultat: { message: 'winget est là : Léo installe maintenant tout seul.' } });
  }
  return analyser(e, profil());
}

export async function agir(carte) {
  const d = carte.donnees;
  if (d.type === 'ouvrir') {
    execFile('cmd', ['/c', 'start', '', d.cible], { windowsHide: true }, () => {});
    return d.aVerifier ? { aVerifier: true, message: 'Page ouverte : clique sur « Obtenir », puis dis-moi « c’est installé ».' } : { message: d.message || 'C’est ouvert.' };
  }
  if (d.type === 'leo-demarrage') {
    const racine = fileURLToPath(new URL('../..', import.meta.url)).replace(/[\\/]$/, '');
    const valeur = `"${process.env.SystemRoot || 'C:\\Windows'}\\System32\\WindowsPowerShell\\v1.0\\powershell.exe" -WindowStyle Hidden -NoProfile -Command "Set-Location -LiteralPath '${racine.replace(/'/g, "''")}'; & '${process.execPath.replace(/'/g, "''")}' bin/mandat.mjs tableau"`;
    await exec('powershell.exe', ['-NoProfile', '-Command', "Set-ItemProperty -Path 'HKCU:\\Software\\Microsoft\\Windows\\CurrentVersion\\Run' -Name 'DisLeo' -Value $env:LEO_VAL"], { windowsHide: true, timeout: 30000, env: { ...process.env, LEO_VAL: valeur } });
    return { message: 'Léo se lancera tout seul au démarrage de Windows : tes routines se feront même si tu oublies de l’ouvrir.' };
  }
  if (d.type === 'cerveau') {
    const t = travaux.creer('Télécharger le cerveau de Léo', { carte: carte.id });
    (async () => {
      const { majCarte } = await import('../store.mjs');
      try {
        travaux.etape(t, `Téléchargement de ${CERVEAU}…`, 0);
        await travaux.commande(t, cheminLms(), ['get', CERVEAU, '-y']);
        travaux.etape(t, 'Démarrage du serveur local…', 99);
        await travaux.commande(t, cheminLms(), ['server', 'start']);
        travaux.finir(t, true, 'Léo a son cerveau : il rédige et réfléchit maintenant hors ligne.');
        majCarte(carte.id, { statut: 'fait', resultat: { message: 'Cerveau installé et branché.' } });
      } catch (err) { travaux.finir(t, false, err.message); majCarte(carte.id, { statut: 'echec', erreur: err.message }); }
    })();
    return { enCours: true, travail: t.id, message: 'Téléchargement lancé, regarde la progression.' };
  }
  if (d.type === 'commande') {
    const cmd = d.cmd === 'lms' ? cheminLms() : d.cmd;
    const { stdout } = await exec(cmd, d.args, { windowsHide: true, timeout: 120000 });
    return { message: 'Réglage fait.', sortie: stdout.slice(0, 1000) };
  }
  if (d.type === 'demarrage') {
    const nom = d.nom.replace(/'/g, "''");
    await ps(`$p='HKCU:\\Software\\Microsoft\\Windows\\CurrentVersion\\Explorer\\StartupApproved\\Run'; if(-not (Test-Path $p)){ New-Item -Path $p -Force | Out-Null }; Set-ItemProperty -Path $p -Name '${nom}' -Value ([byte[]](3,0,0,0,0,0,0,0,0,0,0,0)) -Type Binary`);
    const j = lireJson('reglages-annulables.json', []);
    j.push({ type: 'demarrage', nom: d.nom, quand: new Date().toISOString() });
    ecrireJson('reglages-annulables.json', j);
    return { message: `« ${d.nom} » ne se lancera plus au démarrage. Pour annuler : « réactive ${d.nom} au démarrage ».` };
  }
  throw new Error('Réglage inconnu.');
}

export async function reactiverDemarrage(nom) {
  const n = nom.replace(/'/g, "''");
  await ps(`Set-ItemProperty -Path 'HKCU:\\Software\\Microsoft\\Windows\\CurrentVersion\\Explorer\\StartupApproved\\Run' -Name '${n}' -Value ([byte[]](2,0,0,0,0,0,0,0,0,0,0,0)) -Type Binary`);
}
