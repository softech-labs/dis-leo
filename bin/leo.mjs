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
import { VERSION, texteDateDuCode } from '../src/version.mjs';

const [cmd = 'tableau', ...args] = process.argv.slice(2);

const sansNavigateur = !!process.env.MANDAT_SANS_NAVIGATEUR;
// Ouvre une adresse dans le navigateur de l'utilisateur ; le dit si ça n'a pas marché.
async function ouvrirPage(url) {
  if (sansNavigateur) return;
  const { ouvrir } = await import('../src/navigateur.mjs');
  if (!(await ouvrir(url)).ouvert) console.log(`Je n’ai pas pu ouvrir ton navigateur : copie cette adresse : ${url}`);
}

// La commande à taper, avec le port quand ce n'est pas celui d'habitude.
const commande = (port, cmd) => port === 4747 ? cmd : process.platform === 'win32' ? `$env:PORT=${port}; ${cmd}` : `PORT=${port} ${cmd}`;

// « leo tableau » : ouvre toujours la version qu'on vient de lancer (voir src/releve.mjs).
async function tableau(port) {
  const R = await import('../src/releve.mjs');
  const moi = R.fiche(), adresse = `http://127.0.0.1:${port}`;
  // Léo ne s'ouvre pas : on dit pourquoi, aussi dans une page quand il a été lancé par l'icône (sans fenêtre).
  const renoncer = async (page, titre, lignes) => {
    console.log([titre, ...lignes].join('\n  - '));
    if (!page && process.env.MANDAT_OUVRIR && !sansNavigateur) { page = await R.pageAttente(); await ouvrirPage(page.url); }
    if (page) await Promise.race([page.finir({ titre, lignes, fin: true }, 20000), new Promise(r => setTimeout(r, 20000))]);
    process.exit(1);
  };
  for (let essai = 1; ; essai++) {
    const p = await R.prendreLaPlace({ port, moi, dire: t => console.log(t), ouvrir: sansNavigateur ? null : ouvrirPage });
    if (p.etat === 'deja') {
      console.log(`Léo tourne déjà, dans cette même version (${R.decrire(moi)}) : ${adresse}`);
      // La page d'attente, si elle est ouverte, part toute seule sur Léo : pas besoin d'un deuxième onglet.
      if (p.page) return Promise.race([p.page.finir({ url: adresse }, 90000), new Promise(r => setTimeout(r, 90000))]).then(() => {});
      return ouvrirPage(adresse);
    }
    if (p.etat === 'abandon') return renoncer(p.page, 'L’ancien Léo tourne toujours : je n’ai rien ouvert.', ['Éteins-le, puis relance Léo.']);
    if (p.etat === 'muet') return renoncer(p.page, `Quelque chose tient la place de Léo (le port ${port}) mais ne répond pas : peut-être un ancien Léo bloqué.`, ['Redémarre ton PC, puis relance Léo.']);
    if (p.etat === 'libre') {
      try {
        (await import('../src/journal.mjs')).brancherProcessus(); // les pannes imprévues vont dans le journal
        const remplace = p.remplace ? { version: p.remplace.version, date: p.remplace.date, plusRecente: R.plusRecente(p.remplace, moi) } : null;
        const { url } = await demarrer({ port, instance: { ...moi, remplace }, surArret: () => { console.log('Léo est éteint.'); process.exit(0); } });
        console.log(`Tableau ouvert : ${url} (${R.decrire(moi)}). Pour éteindre Léo : ${commande(port, 'leo arreter')}`);
        if (remplace?.plusRecente) console.log(`Attention : le Léo que je viens de remplacer était plus récent (${R.decrire(p.remplace)}).`);
        if (p.page) p.page.finir({ url: adresse });
        else if (p.remplace || process.env.MANDAT_OUVRIR) await ouvrirPage(adresse);
        return;
      } catch (e) {
        if (e.code !== 'EADDRINUSE') throw e;
        if (essai < 4) { p.page?.finir({ titre: 'Léo arrive…', fin: true }, 1000); continue; } // un autre Léo a démarré au même moment : on regarde à nouveau qui est là
      }
    }
    return renoncer(p.page, `Le port ${port} est pris par un autre programme.`, [`Lance Léo sur un autre port : ${commande(4748, 'leo tableau')}`]);
  }
}

// « leo arreter » : éteint Léo pour de vrai (fermer la page ne suffit pas).
async function arreter(port, force) {
  const R = await import('../src/releve.mjs');
  for (let essai = 1; ; essai++) {
    const vu = await R.quiRepond(port);
    if (!vu?.leo && !vu?.muet) return console.log(`Aucun Léo n’est allumé sur le port ${port}.`);
    const r = vu.leo ? await R.eteindreLeo(port, vu, { force }) : { etat: 'change' };
    if (r.etat === 'arrete') return console.log(`Léo est éteint (${R.decrire(vu.fiche)}). Pour le rallumer : l’icône « Dis Léo » ou leo tableau`);
    if (r.etat === 'change' && essai < 4) { await new Promise(ok => setTimeout(ok, 1000)); continue; }
    process.exitCode = 1;
    if (r.etat === 'occupe') console.log(`Léo travaille encore : ${r.occupe.join(' ; ')}.\nAttends qu’il finisse, ou coupe ce travail avec : ${commande(port, 'leo arreter --maintenant')}`);
    else if (r.etat === 'change') console.log('Léo ne répond pas pour l’instant. Réessaie dans un moment ; si ça recommence, redémarre ton PC.');
    else console.log(`Je n’ai pas le droit d’éteindre ce Léo : il a sûrement été lancé en administrateur.\n${R.etapesRefus(r.pid).map(e => '  - ' + e).join('\n')}`);
    return;
  }
}

const AIDE = () => `Dis Léo ${VERSION} — Léo prépare, tu décides, il fait.

  leo tableau                 ouvre le tableau de décisions (http://127.0.0.1:4747) ; remplace un autre Léo encore allumé
  leo arreter [--maintenant]  éteint Léo pour de vrai (--maintenant : même s'il travaille)
  leo pc <dossier>            cherche doublons et gros fichiers oubliés
  leo emploi [mot-clé]        cherche des offres selon ton profil
  leo mails                   regroupe ta boîte Gmail par expéditeur
  leo connecter-gmail         relie Léo à ton Gmail (une seule fois)
  leo relancer                exécute les actions en attente de connexion
  leo reseau                  affiche la qualité de connexion détectée
  leo mcp                     porte MCP (Léo) pour les IA installées sur le PC (Claude Desktop, Qwen Code…)
  leo coder [--gratuit] [--codex] [--choix]  dans le dossier d'un projet : Claude Code, puis des IA gratuites quand il
                              atteint sa limite, puis Claude à nouveau (--gratuit : IA gratuites tout de suite ;
                              --codex : Codex avec elles ; --choix : redemander si elles peuvent lire ce projet). « leo coder fais le menu » marche aussi.
  leo cle-mcp                 affiche l'adresse MCP à donner à ChatGPT (via un tunnel)
  leo version                 affiche la version de Dis Léo
  leo essai [--oui] [--rapport f.md]  essai EN VRAI avec ton cerveau et internet, dans un bac à sable : rien n'est
                              envoyé, publié, supprimé ni payé ; rapport dans ${dossier()}/essais
                              (cerveau payant : la question est posée, ou --oui pour accepter d'avance)
  leo economies               jetons évités grâce à Léo
  leo nettoyer-secrets [--oui] cache les anciens mots de passe, cartes et IBAN gardés par Léo
  leo vitrine [jeton|activer <url>|couper]  vitrine publique du bureau : état et aperçu, nouveau jeton,
                              activer (le jeton se colle ensuite, jamais dans la commande), couper

Réglages : ${dossier()}/config.json`;

try {
  const voirVersion = ['--version', '-v', 'version'].includes(cmd);
  // crée config.json au premier lancement (pas pour version ni nettoyer-secrets, qui ne créent pas config.json)
  if (!voirVersion && cmd !== 'nettoyer-secrets') config();
  if (voirVersion) { console.log(`Dis Léo ${VERSION}`); const d = texteDateDuCode(); if (d) console.error(d); }
  else if (cmd === 'tableau') await tableau(Number(process.env.PORT) || 4747);
  else if (cmd === 'arreter' || cmd === 'arrêter') await arreter(Number(process.env.PORT) || 4747, args.includes('--maintenant'));
  else if (cmd === 'pc') console.log((await preparer('pc', { dossier: args[0] })).message);
  else if (cmd === 'emploi') console.log((await preparer('emploi', { motCle: args.join(' ') || undefined })).message);
  else if (cmd === 'mails') console.log((await preparer('mails')).message);
  else if (cmd === 'connecter-gmail') { await connecter({ ouvrir: u => console.log('Ouvre ce lien pour autoriser Léo :\n' + u) }); console.log('Gmail connecté.'); }
  else if (cmd === 'relancer') console.log(`${(await relancerFile()).length} action(s) relancée(s).`);
  else if (cmd === 'mcp') stdio();
  else if (cmd === 'cle-mcp') console.log(`Conseillé : adresse http://127.0.0.1:4747/mcp avec l'en-tête « Authorization: Bearer ${cleMcp()} »\nChatGPT (sans en-tête) : http://127.0.0.1:4747/mcp/${cleMcp()}\nGarde la clé secrète : elle donne accès à tes espaces autorisés.`);
  else if (cmd === 'coder') {
    // Fenêtre ouverte par Léo : une erreur reste affichée, au lieu de disparaître avec la fenêtre.
    try { process.exitCode = await (await import('../src/relais.mjs')).coder(args); } catch (e) {
      console.error(e.message || e); process.exitCode = 1;
      if (process.env.LEO_FENETRE && process.stdin.isTTY) { console.error('\nAppuie sur Entrée pour fermer.'); await new Promise(ok => { process.stdin.resume(); process.stdin.once('data', ok); }); }
    }
    process.stdin.pause();
  }
  else if (cmd === 'economies') { const e = economies(); console.log(`${e.appels} appel(s), ${e.cache} réponse(s) en cache, ~${e.jetonsEvites} jetons évités.`); }
  else if (cmd === 'nettoyer-secrets') {
    const { nettoyerSecrets } = await import('../src/nettoyage.mjs');
    const oui = args.includes('--oui');
    const la = oui ? await (await import('../src/releve.mjs')).quiRepond(Number(process.env.PORT) || 4747) : null;
    if (la?.leo || la?.muet) { console.log('Éteins d’abord Léo (leo arreter), puis relance la commande.'); process.exitCode = 1; }
    else {
      const r = nettoyerSecrets({ appliquer: oui });
      for (const f of r.fichiers) console.log(`  ${f.fichier} : ${f.nbChainesModifiees} texte(s) ${oui ? 'nettoyé(s)' : 'à nettoyer'}`);
      for (const f of r.illisibles) console.log(`  ${f} : illisible, laissé tel quel`);
      for (const e of r.erreurs) console.log(`  ${e.fichier} : pas touché (${e.erreur})`);
      if (!oui) console.log(r.fichiers.length ? `${r.fichiers.length} fichier(s) contiennent des secrets à cacher. Rien n’a été modifié. Relance avec --oui pour nettoyer.` : 'Aucun secret à cacher. Rien n’a été modifié.');
      else if (!r.fichiers.length) console.log(r.erreurs.length ? 'Rien n’a été nettoyé.' : 'Aucun secret à cacher. Rien n’a été modifié.');
      else {
        console.log(`${r.fichiers.length} fichier(s) nettoyé(s). Sauvegarde : ${r.sauvegarde}`);
        console.log('La sauvegarde contient encore les anciens secrets. Vérifie que Léo marche bien, puis supprime ce dossier toi-même.');
      }
      if (r.erreurs.length) process.exitCode = 1;
    }
  }
  else if (cmd === 'vitrine') {
    const V = await import('../src/vitrine.mjs');
    const [action, url] = args;
    if (!action) {
      const e = await V.etatVitrine();
      console.log(`Vitrine : ${e.active ? 'active' : 'coupée'}${e.url ? ` (${e.url})` : ''} — jeton ${e.jetonPresent ? 'enregistré' : 'absent'}`);
      console.log(`Dernier envoi : ${e.dernierEtat === 'jamais' ? 'aucun (depuis ce terminal)' : `${e.dernierEnvoi} — ${e.dernierEtat}${e.erreur ? ` (${e.erreur})` : ''}`}`);
      console.log('Ce qui partirait (rien d’autre ne sort de ton PC) :');
      console.log(JSON.stringify(e.apercu, null, 2));
    } else if (action === 'jeton') {
      console.log(V.nouveauJeton());
      console.log('Colle ce jeton chez Cloudflare (secret de ta vitrine), puis : leo vitrine activer <adresse>. Rien n’est enregistré ici.');
    } else if (action === 'activer') {
      if (!url) throw new Error('Donne l’adresse de ta page vitrine : leo vitrine activer https://ton-domaine.example/bureau');
      V.verifierUrl(url); // on refuse une mauvaise adresse avant de demander le jeton
      if (process.stdin.isTTY) process.stdout.write('Colle le jeton de ta vitrine puis appuie sur Entrée : ');
      const { createInterface } = await import('node:readline');
      const rl = createInterface({ input: process.stdin, terminal: false });
      let jeton = '';
      for await (const ligne of rl) { jeton = ligne; break; }
      rl.close();
      const r = V.activer({ url, jeton });
      console.log(`Vitrine activée : ${r.url}. Léo enverra le résumé de ton bureau quand il tourne.`);
    } else if (action === 'couper') {
      V.couper();
      console.log('Vitrine coupée : plus rien ne part. L’adresse et le jeton restent pour la prochaine fois.');
    } else console.log(AIDE());
  }
  else if (cmd === 'essai') {
    // L'essai tourne dans un processus à part (eval/noter.mjs --vrai) : son bac à sable ne se mélange jamais à ce Léo-ci.
    const { spawn } = await import('node:child_process');
    const { fileURLToPath } = await import('node:url');
    const noter = fileURLToPath(new URL('../eval/noter.mjs', import.meta.url));
    // Options transmises : --silencieux, --oui (dépenser un peu si ton cerveau est payant), --rapport <fichier.md>.
    const options = args.filter(x => ['--silencieux', '--oui'].includes(x));
    const i = args.indexOf('--rapport');
    if (i >= 0) { if (!args[i + 1] || args[i + 1].startsWith('--')) throw new Error('Donne le fichier du rapport : leo essai --rapport mon-essai.md'); options.push('--rapport', args[i + 1]); }
    const enfant = spawn(process.execPath, [noter, '--vrai', '--source', dossier(), ...options], { stdio: 'inherit' });
    // Ctrl+C, Ctrl+Pause : l'essai s'arrête et efface son dossier temporaire lui-même (ce Léo-ci attend juste sa fin).
    for (const sig of ['SIGINT', 'SIGBREAK']) { try { process.on(sig, () => {}); } catch {} }
    process.exitCode = await new Promise(ok => { enfant.on('exit', c => ok(c ?? 1)); enfant.on('error', () => ok(1)); });
  }
  else if (cmd === 'reseau') console.log('Connexion : ' + await qualite({ force: true }));
  else console.log(AIDE());
} catch (e) {
  console.error('Erreur : ' + (e.message || e));
  process.exitCode = 1;
}
