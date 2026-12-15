#!/usr/bin/env node
// Dis Léo en ligne de commande : la commande « leo ».
import '../src/certificats.mjs';
import { demarrer } from '../src/serveur.mjs';
import { preparer, relancerFile } from '../src/moteur.mjs';
import { connecter } from '../src/modules/mails.mjs';
import { config, dossier } from '../src/store.mjs';
import { qualite } from '../src/reseau.mjs';
import { stdio } from '../src/mcp.mjs';
import { cleMcp } from '../src/serveur.mjs';
import { economies } from '../src/outils.mjs';
import { VERSION } from '../src/version.mjs';

const [cmd = 'tableau', ...args] = process.argv.slice(2);

const AIDE = () => `Dis Léo ${VERSION} — Léo prépare, tu décides, il fait.

  leo tableau                 ouvre le tableau de décisions (http://127.0.0.1:4747)
  leo pc <dossier>            cherche doublons et gros fichiers oubliés
  leo emploi [mot-clé]        cherche des offres selon ton profil
  leo mails                   regroupe ta boîte Gmail par expéditeur
  leo connecter-gmail         relie Léo à ton Gmail (une seule fois)
  leo relancer                exécute les actions en attente de connexion
  leo reseau                  affiche la qualité de connexion détectée
  leo mcp                     porte MCP (Léo) pour les IA installées sur le PC (Claude Desktop, Qwen Code…)
  leo cle-mcp                 affiche l'adresse MCP à donner à ChatGPT (via un tunnel)
  leo version                 affiche la version de Dis Léo
  leo economies               jetons évités grâce à Léo

Réglages : ${dossier()}/config.json`;

try {
  const voirVersion = ['--version', '-v', 'version'].includes(cmd);
  if (!voirVersion) config(); // crée config.json au premier lancement
  if (voirVersion) console.log(`Dis Léo ${VERSION}`);
  else if (cmd === 'tableau') {
    const port = Number(process.env.PORT) || 4747;
    // Léo tourne déjà (lancé au démarrage, ou dans une autre fenêtre) : on ouvre juste la page.
    let deja = false;
    try { deja = /Dis L[ée]o/.test(await (await fetch(`http://127.0.0.1:${port}/`, { signal: AbortSignal.timeout(1500) })).text()); } catch {}
    if (deja) {
      console.log(`Léo tourne déjà : http://127.0.0.1:${port} (je l’ouvre dans ton navigateur).`);
      if (process.platform === 'win32' && !process.env.MANDAT_SANS_NAVIGATEUR) (await import('node:child_process')).execFile('cmd', ['/c', 'start', '', `http://127.0.0.1:${port}`], { windowsHide: true }, () => {});
    } else {
      try {
        const { url } = await demarrer({ port });
        console.log(`Tableau ouvert : ${url}`);
        if (process.env.MANDAT_OUVRIR && !process.env.MANDAT_SANS_NAVIGATEUR) { const { ouvrir } = await import('../src/navigateur.mjs'); ouvrir(url); }
      } catch (e) {
        if (e.code !== 'EADDRINUSE') throw e;
        console.log(`Le port ${port} est pris par un autre programme. Lance Léo sur un autre port : $env:PORT=4748; leo tableau`);
        process.exit(1);
      }
    }
  } else if (cmd === 'pc') console.log((await preparer('pc', { dossier: args[0] })).message);
  else if (cmd === 'emploi') console.log((await preparer('emploi', { motCle: args.join(' ') || undefined })).message);
  else if (cmd === 'mails') console.log((await preparer('mails')).message);
  else if (cmd === 'connecter-gmail') { await connecter({ ouvrir: u => console.log('Ouvre ce lien pour autoriser Léo :\n' + u) }); console.log('Gmail connecté.'); }
  else if (cmd === 'relancer') console.log(`${(await relancerFile()).length} action(s) relancée(s).`);
  else if (cmd === 'mcp') stdio();
  else if (cmd === 'cle-mcp') console.log(`Conseillé : adresse http://127.0.0.1:4747/mcp avec l'en-tête « Authorization: Bearer ${cleMcp()} »\nChatGPT (sans en-tête) : http://127.0.0.1:4747/mcp/${cleMcp()}\nGarde la clé secrète : elle donne accès à tes espaces autorisés.`);
  else if (cmd === 'economies') { const e = economies(); console.log(`${e.appels} appel(s), ${e.cache} réponse(s) en cache, ~${e.jetonsEvites} jetons évités.`); }
  else if (cmd === 'reseau') console.log('Connexion : ' + await qualite({ force: true }));
  else console.log(AIDE());
} catch (e) {
  console.error('Erreur : ' + (e.message || e));
  process.exitCode = 1;
}
