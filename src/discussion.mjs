// Le lion discute. Sans IA : il comprend même avec des fautes (voir comprendre.mjs), 0 jeton, hors ligne.
// Séance 28 : avec un cerveau branché, chaque message part d'abord au cerveau (routeur.mjs), qui répond librement
// ou choisit une action de Léo ; le trieur et les règles ci-dessous servent aux commandes exactes et sans cerveau.
import { cartes, lireJson, ecrireJson, config } from './store.mjs';
import { preparer } from './moteur.mjs';
import { economies } from './outils.mjs';
import { rediger, cerveau as moteurLocal, enregistrerCle, deviner as devinerCle, etatCerveaux, recommander, machine, EN_LIGNE, modelesDisponibles, preferer, preferences, cerveauxEnLigne, TACHES, fournisseursCites } from './ia.mjs';
import * as nav from './navigateur.mjs';
import * as applis from './modules/applis.mjs';
import { taille } from './modules/pc.mjs';

import { comprendre } from './comprendre.mjs';
import { noterErreur } from './journal.mjs';
import * as boutique from './modules/boutique.mjs';
import { resumeCapacites } from './client-mcp.mjs';
import { rechercheWeb, rechercheLocale, synthese, rechercheActualite, rechercheValable } from './recherche.mjs';
import { typeDeQuestion, demandeOuverture, requeteActualite, requeteValable, langue } from './actualite.mjs';
import { questionMonde, parleDeLeo } from './sources.mjs';
import { deviner, METIERS, outilsDuMetier } from './metiers.mjs';
import { candidats, planifier } from './pilote.mjs';
import * as sante from './modules/sante.mjs';
import { ajouterCartes } from './store.mjs';
import { rapportNonLu as rapportRoutine, estDemandeRoutine, estQuestion as estQuestionRoutine } from './modules/routines.mjs';
import * as guides from './guides.mjs';
import { presenter, libelle } from './conversation.mjs';
import { profil as lireProfil, estVide, texteProfil, PHRASE_PRESENTATION } from './profil.mjs';
import { atteinte, exercice, auPropre, veutNuire, pourquoi, sansRecus, estVictime, surprise } from './gardes.mjs';
import { remettreAuPropre } from './orthographe/orthographe.mjs';
import { debutPoli, estMerci, sansPolitesse } from './politesse.mjs';
import { surUneLigne, avecLignes, remettreLignes, sansInvisibles } from './lignes.mjs';
import { ordreDeBrancher, refusDeBrancher } from './brancher.mjs';
import * as Routeur from './routeur.mjs';
import { santeDeQuelquun, MALADE, SANS_MEDECIN } from './parle.mjs';
import { etape, verifierArret, estArret, erreurArret, dernierDossier } from './flux.mjs';
// Ce que la discussion garde quand tu arrêtes une réponse (bouton « Arrêter » ou page fermée).
export const REPONSE_ARRETEE = '(réponse arrêtée)';
// « salut, quoi de neuf ? », « ça va ? » : on bavarde, ce n'est pas une question à chercher sur le web.
const PAPOTE = /^\s*(?:(?:salut|bonjour|bonsoir|coucou|hello|hey|yo|cc)\s*(?:l[ée]o)?[\s,!]*)?(?:quoi de neuf|(?:et )?[çc]a va|comment [çc]a va|comment tu vas|comment vas-tu|tu vas bien|la forme|what.?s up|how are you)(?:\s+(?:l[ée]o|toi))?\s*[?!.]*\s*$/iu;
const enAttente = () => cartes().filter(c => c.statut === 'attente');

export function noterActivite(cle) {
  const j = lireJson('activite.json', {});
  j[cle] = Date.now();
  ecrireJson('activite.json', j);
}

function resumeAttente() {
  const l = enAttente();
  if (!l.length) return { texte: 'Rien ne t’attend. Tu veux que je trie tes mails, que je cherche des offres ou que je fasse de la place sur ton PC ?', humeur: 'content' };
  const parMod = {};
  for (const c of l) parMod[c.module] = (parMod[c.module] || 0) + 1;
  const noms = { ia: 'demande(s) d’une IA', boutique: 'outil(s) proposé(s)', applis: 'appli(s) à revoir', pc: 'carte(s) PC', emploi: 'offre(s)', mails: 'groupe(s) de mails' };
  const liste = Object.entries(parMod).map(([m, n]) => `${n} ${noms[m] || libelle(m)}`).join(', ');
  const p = presenter(l[0], 1, l.length);
  return { texte: `Tu as ${l.length} décision(s) à prendre : ${liste}. Voici la première :\n${p.texte}`, choix: p.choix, carte: l[0].id, presentee: true, humeur: 'explique' };
}

const profilUtilisateur = () => { try { return config().profil || {}; } catch { return {}; } };
const EN_LIGNE_NOMS = 'OpenRouter, Groq ou Qwen officiel';
const ACTIONS = {
  // Séance 29 : le cerveau a compris qu'on parle d'un document du PC.
  document: async t => {
    const S = await import('./sessions.mjs');
    let ou = null; try { ou = S.lireSession(S.enCours()).origine; } catch { /* discussion neuve */ }
    if (ou === 'navigateur') return { texte: 'Depuis la petite fenêtre de ton navigateur, je ne lis pas les fichiers de ton PC. Demande-le-moi dans Dis Léo.', humeur: 'question' };
    return await (await import('./documents/parcours.mjs')).traiter(/^lis un document de mon pc$/i.test(t.trim()) ? '' : t, { id: S.enCours(), S, force: true })
      || { texte: 'Quel document ? Donne-moi son nom, ou joins-le ici avec le trombone.', humeur: 'question' };
  },
  salut: async () => {
    const nom = config().profil.nom?.split(' ')[0];
    const r = resumeAttente();
    return { ...r, texte: `Salut${nom ? ' ' + nom : ''} ! ${r.texte}` };
  },
  merci: async () => ({ texte: 'Avec plaisir ! Je reste là, dis-moi si tu as autre chose.', humeur: 'joie' }),
  attente: async () => resumeAttente(),
  jetons: async () => {
    const e = economies();
    return { texte: e.appels ? `Les IA ont évité environ ${e.jetonsEvites.toLocaleString('fr-FR')} jetons grâce à moi, et ${e.cache} réponses sont venues du cache.` : 'Aucune IA ne m’a encore sollicité. Branche-moi à ChatGPT, Claude ou Qwen et je compterai les jetons évités.', humeur: 'joie' };
  },
  // Léo reprend le mot de la demande (désabonner, newsletters…) et dit ce qui manque, sans rien promettre.
  mails: async (t = '') => {
    const veut = /d[ée]sabonn/i.test(t) ? 'te désabonner de ces newsletters' : /newsletter/i.test(t) ? 'm’occuper de tes newsletters' : /spam|pub/i.test(t) ? 'm’occuper de tes pubs et spams' : 'trier tes mails';
    const pour = veut.charAt(0).toUpperCase() + veut.slice(1);
    try {
      const r = await preparer('mails');
      if (!r.ajoutees.length && /^hors ligne/i.test(r.message)) return { texte: `Pour ${veut}, il me faut internet, et tu es hors ligne. Redis-le-moi quand la connexion revient : je regroupe tes mails par expéditeur et je te propose une carte. Je ne touche à rien sans ton oui.`, humeur: 'desole' };
      const sujet = veut !== 'trier tes mails' && r.ajoutees.length ? ` ${pour} : chaque carte te propose d’archiver, et de te désabonner quand l’expéditeur le permet. Je ne le fais qu’après ton oui.` : '';
      return { texte: r.message + (r.ajoutees.length ? ' Regarde, je les ai rangées par expéditeur.' : '') + sujet, carte: r.ajoutees[0]?.id, humeur: 'explique' };
    } catch (e) {
      if (/pas encore branch/i.test(e.message)) return { texte: `Pour ${veut}, il faut d’abord connecter ta boîte Gmail (2 minutes, je te guide). Ensuite je te propose des cartes, et je ne touche à rien sans ton oui.`, choix: ['Branche ma boîte mail'], humeur: 'explique' };
      return { texte: `Pour ${veut}, je ne peux pas encore lire ta boîte : ${e.message}`, humeur: 'desole' };
    }
  },
  boutique: async () => {
    const r = await preparer('boutique');
    try { await preparer('reglages'); } catch { /* vérifie aussi winget s'il était « à installer » */ }
    const n = r.ajoutees.length;
    return n
      ? { texte: `J’ai regardé ta machine. Je te propose ${n} chose(s), les gratuites d’abord. Pour les payantes, c’est toi qui décides et qui paies : je n’utilise jamais ton argent.`, carte: r.ajoutees[0].id, humeur: 'explique' }
      : { texte: 'Tu as déjà tout ce qu’il me faut, et je ne vois pas de doublon. Rien à installer.', humeur: 'joie' };
  },
  applis: async () => {
    try {
      const r = await preparer('applis');
      const an = applis.derniereAnalyse;
      if (!an || !an.nombre) return { texte: 'Je ne vois pas tes applications ici. Pour l’instant je sais les lire sous Windows.', humeur: 'desole' };
      const sait = an.capacites.length ? `\nCe que je sais déjà faire avec elles :\n• ${an.capacites.slice(0, 4).join('\n• ')}` : '';
      const prop = r.ajoutees.length ? `\nJ’en ai repéré ${r.ajoutees.length} qui encombrent peut-être. Je te montre.` : '\nRien ne semble encombrer. Beau rangement !';
      return { texte: `Tu as ${an.nombre} applications, environ ${taille(an.total)} au total.${sait}${prop}`, carte: r.ajoutees[0]?.id, humeur: r.ajoutees.length ? 'explique' : 'joie' };
    } catch (e) { return { texte: `Je n’ai pas pu lire tes applications : ${e.message}`, humeur: 'desole' }; }
  },
  emploi: async () => {
    try { const r = await preparer('emploi'); return { texte: r.ajoutees.length ? `${r.message} Voici la plus proche de ton profil.` : r.message, carte: r.ajoutees[0]?.id, humeur: 'explique' }; }
    catch (e) { return { texte: e.message, humeur: 'desole' }; }
  },
  // Faire de la place : sans chemin, Léo regarde tes Téléchargements (comme le rangement) et propose une carte.
  // Rien ne bouge avant ton oui ; tout s'annule avec « annule ».
  pc: async (t = '', chemin) => {
    const { dossierParDefaut } = await import('./modules/rangement.mjs');
    const dossier = chemin || dossierParDefaut();
    const doubles = /doubl|en double|copies?\b/i.test(t);
    const ou = chemin ? 'ce dossier' : 'tes Téléchargements';
    const intro = chemin ? '' : `Je commence par tes Téléchargements pour te faire de la place${doubles ? ' et trouver les fichiers en double' : ''}. `;
    const suite = chemin ? '' : ' Pour un autre dossier, colle son chemin.';
    try {
      const r = await preparer('pc', { dossier });
      const racine = (await import('node:path')).resolve(dossier);
      const enAttentePc = cartes().filter(c => c.module === 'pc' && c.statut === 'attente' && c.donnees?.racine === racine);
      const liste = r.ajoutees.length ? r.ajoutees : enAttentePc;
      if (!liste.length) return { texte: `${intro}Rien de gros à libérer dans ${ou} : ni doublon, ni vieux gros fichier oublié.${suite}`, choix: ['Ranger mes fichiers', 'Vérifier la santé de mon ordinateur'], humeur: 'joie' };
      const premiere = (doubles && liste.find(c => String(c.cle).startsWith('doublon:'))) || liste[0];
      const gain = liste.reduce((n, c) => n + (c.gain || 0), 0);
      const nDoublons = liste.filter(c => String(c.cle).startsWith('doublon:')).length;
      const deja = r.ajoutees.length ? '' : 'Mes propositions t’attendent déjà sur le tableau. ';
      return { texte: `${intro}${deja}J’ai trouvé ${liste.length} chose(s) à libérer${nDoublons ? `, dont ${nDoublons} groupe(s) de fichiers en double` : ''} : environ ${taille(gain)} de place. Je te montre la plus grosse. Rien ne bouge sans ton oui sur la carte, et tu pourras dire « annule ».${suite}`, carte: premiere.id, humeur: 'explique' };
    } catch (e) { return { texte: e.message, humeur: 'desole' }; }
  },
  capacites: async () => {
    const res = await boutique.apprendreTout();
    const ok = res.filter(r => r.outils?.length);
    const base = 'Ma base : trier tes mails, faire de la place, gérer tes applis, chercher des offres et sur le web, lancer des commandes pour tes IA.';
    if (!ok.length) return { texte: `${base}\nJe n’ai pas encore d’outil externe branché. Regarde l’onglet Équipement : je te propose les plus utiles.`, humeur: 'explique', choix: ['De quoi as-tu besoin ?'] };
    const rates = res.filter(r => r.erreur).map(r => r.nom);
    return { texte: `${base}\n\n${ok.map(r => resumeCapacites(r.nom, r.outils, 3)).join('\n\n')}${rates.length ? `\n\nJe n’ai pas pu me brancher à : ${rates.join(', ')}.` : ''}`, humeur: 'joie', choix: ['De quoi as-tu besoin ?'] };
  },
  reglages: async () => {
    const r = await preparer('reglages');
    if (!r.ajoutees.length) return { texte: 'Je ne vois rien à régler sur ta machine. Je peux aussi te guider pas à pas pour brancher tes services :', choix: ['Brancher un cerveau en ligne', 'Brancher Zapier', 'Voir Léo dans Claude'], humeur: 'joie' };
    return { texte: `J’ai ${r.ajoutees.length} réglage(s) à te proposer. Valide la carte et je m’en occupe : tu n’as rien à configurer toi-même.`, carte: r.ajoutees[0].id, humeur: 'explique' };
  },
  sante: async (t = '') => {
    const r = await preparer('sante');
    const note = sante.derniereNote;
    // « Mon ordi rame / plante / chauffe » : Léo reprend le symptôme, pour montrer qu'il a compris.
    const signe = /\b(ram|lent|lag|plant|chauff|bloqu|fig|freez)/i.exec(t)?.[1]?.toLowerCase();
    const mot = { ram: 'rame', lent: 'est lent', lag: 'rame', plant: 'plante', chauff: 'chauffe', bloqu: 'se bloque', fig: 'se fige', freez: 'se fige' }[signe];
    const intro = mot ? `Ton ordinateur ${mot} : j’ai vérifié sa santé (mémoire, disque${process.platform === 'win32' ? ', démarrage, protection' : ''}).` : 'J’ai vérifié la santé de ta machine.';
    if (!r.ajoutees.length) return { texte: `${intro} Note : ${note ?? 100}/100. Rien d’inquiétant pour l’instant.${mot ? ' Si ça continue, redis-le-moi et je regarde à nouveau.' : ''}`, humeur: 'joie' };
    return { texte: `${intro} Note : ${note}/100. J’ai trouvé ${r.ajoutees.length} chose(s) à corriger. Je te montre la plus importante : je ne touche à rien sans ton oui.`, carte: r.ajoutees[0].id, humeur: 'explique' };
  },
  profil: async () => {
    const p = lireProfil();
    if (estVide(p)) return { texte: `Je ne te connais pas encore, et c’est normal au début. Le plus simple : branche-moi à ton IA (Claude, ChatGPT…), puis dis-lui :\n« ${PHRASE_PRESENTATION} »\nElle me transmettra ton profil, et je le garderai à jour.`, humeur: 'explique' };
    return { texte: `Voici ce que je sais de toi (gardé uniquement sur ta machine) :\n${texteProfil(p)}\n\nAppris auprès de : ${(p.sources || ['toi']).join(', ')}.`, humeur: 'joie' };
  },
  rangement: async (_t, chemin) => {
    const { dossierParDefaut } = await import('./modules/rangement.mjs');
    const dossier = chemin || dossierParDefaut();
    try {
      const r = await preparer('rangement', { dossier });
      if (!r.ajoutees.length) { const deja = (await import('./store.mjs')).cartes().find(c => c.module === 'rangement' && c.statut === 'attente'); if (deja) return { texte: 'Mon plan de rangement t’attend déjà sur le tableau : regarde la carte, et dis oui si l’arbre te plaît.', carte: deja.id, humeur: 'explique' }; return { texte: `J’ai tout regardé, même à l’intérieur des dossiers : ${dossier} est déjà rangé intelligemment. Donne-moi un autre dossier si tu veux (colle son chemin).`, humeur: 'joie' }; }
      const c = r.ajoutees[0];
      return { texte: `${chemin ? '' : 'Je commence par tes Téléchargements. '}J’ai regroupé ce qui se ressemble. Voici l’arbre que je te propose :\n${c.details.slice(0, 12).map(l => '• ' + l).join('\n')}${c.details.length > 12 ? `\n… et ${c.details.length - 12} autre(s) dossier(s)` : ''}\n\nRien n’est supprimé. Dis oui sur la carte ; si ça ne te plaît pas, dis « remets comme avant ».`, carte: c.id, humeur: 'explique' };
    } catch (e) { return { texte: e.message, humeur: 'desole' }; }
  },
  dev: async () => {
    const { projets, extensionsVSCode } = await import('./modules/dev.mjs');
    const liste = projets();
    if (!liste.length) return { texte: 'Je ne vois aucun projet de code dans tes espaces autorisés. Ajoute le dossier de tes projets dans tes espaces, et je regarderai.', humeur: 'question' };
    const r = await preparer('dev');
    const ext = await extensionsVSCode();
    const piles = [...new Set(liste.flatMap(p => p.piles))].filter(x => x !== 'git');
    const base = `Je vois ${liste.length} projet(s)${piles.length ? ` (${piles.join(', ')})` : ''}.${ext.code ? ` VS Code a ${ext.liste.length} extension(s).` : ' Je ne trouve pas VS Code (commande « code ») : installe-le ou ajoute-le au PATH.'}`;
    if (!r.ajoutees.length) return { texte: `${base} Tout est en ordre : extensions, Git, espace disque.`, humeur: 'joie' };
    return { texte: `${base} J’ai ${r.ajoutees.length} proposition(s) : extensions qui manquent, place à récupérer, et ton Git. Je te montre.`, carte: r.ajoutees[0].id, humeur: 'explique' };
  },
  annuler: async (t = '') => {
    const { annulerDernier } = await import('./annuler.mjs');
    // « annule les fichiers / le rangement » ou « annule les mails » : vise ce type d'action seulement.
    const cible = /fichiers?|rangement|range|dossiers?|t[ée]l[ée]chargements?|corbeille|doublons?/i.test(t) ? 'fichiers'
      : /mails?|gmail|archiv/i.test(t) ? 'mails' : undefined;
    const r = await annulerDernier({ cible });
    return { texte: r.message, humeur: r.ok ? 'joie' : 'explique' };
  },
  cerveau: async (t) => {
    // « Utilise Nemotron pour le code » / « choisir mon cerveau »
    const familles = { nemotron: /nemotron/i, deepseek: /deepseek/i, kimi: /kimi|moonshot/i, qwen: /qwen/i, glm: /glm|z-ai/i, gemma: /gemma/i, llama: /llama/i, mistral: /mistral/i, 'gpt-oss': /gpt-oss/i };
    const famille = Object.keys(familles).find(k => new RegExp(k.replace('-', '.?'), 'i').test(t));
    const tache = /code|coder|programm|dev/i.test(t) ? 'code' : /[ée]cri|post|lettre|message|r[ée]dig/i.test(t) ? 'ecriture' : 'general';
    if (/(utilise|choisi|prends|mets|pr[ée]f[eè]re|passe [àa]|travaille avec)/i.test(t) && (famille || /mon cerveau|quel cerveau/i.test(t)) && !/brancher?\s/i.test(t)) {
      const dispo = await modelesDisponibles();
      if (!famille) {
        const actuels = Object.keys(TACHES).map(k => { const m = cerveauxEnLigne(k)[0]; return `• Pour ${TACHES[k]} : ${m ? `${m.modele} (${m.nom})` : 'aucun'}`; }).join('\n');
        const forts = [...new Set(dispo.map(d => Object.keys(familles).find(k => familles[k].test(d.modele))).filter(Boolean))];
        return { texte: `Mes cerveaux en ce moment :\n${actuels}\n\nTu peux m’imposer un cerveau pour une tâche. Disponibles avec tes clés : ${forts.join(', ') || 'peu de choix aujourd’hui'}. Dis par exemple « utilise ${forts[0] || 'deepseek'} pour le code ».`, choix: forts.slice(0, 4).map(f => `Utilise ${f} pour le code`), humeur: 'explique' };
      }
      const trouve = dispo.filter(d => familles[famille].test(d.modele)).sort((a, b) => /ultra|pro|max|v4|k3/i.test(b.modele) - /ultra|pro|max|v4|k3/i.test(a.modele))[0];
      if (!trouve) {
        const ou = famille === 'nemotron' ? 'nvidia' : famille === 'glm' ? 'zai' : famille === 'deepseek' ? 'nvidia' : famille === 'kimi' ? 'nvidia' : 'openrouter';
        const f = EN_LIGNE.find(x => x.id === ou);
        return { texte: `${famille} n’est dans aucun de tes cerveaux branchés aujourd’hui (la liste gratuite d’OpenRouter change chaque jour). Tu peux l’avoir gratuitement chez ${f.nom}. Je te guide ?`, choix: [`Brancher ${f.nom.split(/[ (]/)[0]}`, 'Non merci'], humeur: 'explique' };
      }
      preferer(tache, trouve.fournisseur, trouve.modele);
      return { texte: `C’est noté : pour ${TACHES[tache]}, j’utilise maintenant ${trouve.modele} (${trouve.nom}). S’il est saturé, je passe tout seul au suivant pour ne jamais te bloquer.`, humeur: 'joie' };
    }
    const e = await etatCerveaux();
    const branches = e.enLigne.filter(x => x.branche);
    // « branche Z.ia et nvdia » : un guide après l'autre, enchaînés.
    const cites = fournisseursCites(t).filter(id => !branches.some(b => b.id === id));
    const veutBrancher = /b?ranch|connect|ajout|activ|installe|prends|mets|guide/i.test(t);
    if (veutBrancher && cites.length) {
      const v = guides.commencer('cerveau', cites[0], { suivants: cites.slice(1) });
      const noms = cites.map(id => EN_LIGNE.find(f => f.id === id).nom);
      return { texte: `${noms.length > 1 ? `On branche ${noms.join(' puis ')}, l’un après l’autre.\n\n` : ''}${guides.formuler(v)}`, guide: v, humeur: 'explique' };
    }
    if (veutBrancher && /autres|tous|les deux|le reste/i.test(t)) {
      const reste = recommander(profilUtilisateur(), branches.map(b => b.id)).filter(f => !/payant/.test(f.prix)).slice(0, 2).map(f => f.id);
      if (reste.length) { const v = guides.commencer('cerveau', reste[0], { suivants: reste.slice(1) }); return { texte: `On branche les cerveaux gratuits qui te manquent : ${reste.map(id => EN_LIGNE.find(f => f.id === id).nom).join(' puis ')}.\n\n${guides.formuler(v)}`, guide: v, humeur: 'explique' }; }
    }
    const choisi = EN_LIGNE.find(f => new RegExp(`(b?ranch\\w*|connect\\w*|ajout\\w*|activ\\w*|prends?|installe)\\s+(${f.id}|${f.nom.split(/[ (]/)[0].replace('.', '\\.?')})\\b`, 'i').test(t) || new RegExp(`^\\s*(${f.id}|${f.nom.split(/[ (]/)[0].replace('.', '\\.?')})\\s*[.!]?\\s*$`, 'i').test(t));
    if (choisi) { const v = guides.commencer('cerveau', choisi.id); return { texte: guides.formuler(v), guide: v, humeur: 'explique' }; }
    if (/installer? sur mon (pc|ordi)|cerveau local|hors ligne/i.test(t)) {
      const m = await machine();
      ecrireJson('config.json', { ...lireJson('config.json', {}), ia: { ...config().ia, horsLigne: true } });
      const r = await preparer('reglages');
      const c = r.ajoutees.find(x => x.cle === 'reglage:cerveau');
      return { texte: `${m.explication}\n\n${c ? 'Je te propose de télécharger Qwen3.5 4B (environ 3 Go, gratuit) : dis oui sur la carte, je m’occupe de tout.' : 'Il me faut d’abord LM Studio pour faire tourner un cerveau : je te le propose dans l’Équipement.'} Tu pourras toujours garder un cerveau en ligne en plus : je prends le plus rapide disponible.`, carte: c?.id, humeur: 'explique' };
    }
    if (/compar|tous les cerveaux|liste/i.test(t)) {
      const { tarifsIA } = await import('./tarifs.mjs');
      const px = Object.fromEntries((await tarifsIA(EN_LIGNE)).cerveaux.map(c => [c.id, c]));
      return { texte: 'Les cerveaux que je sais utiliser, sans rien installer :\n\n' + EN_LIGNE.map(f => `• ${f.nom}${f.chinois ? ' (chinois)' : ''} : ${px[f.id]?.modeTexte || f.prix}. ${f.quota}.\n  Prix : ${px[f.id]?.pour5 || f.prix}\n  Fort pour : ${f.forces}.\n  À savoir : ${f.limites}.`).join('\n\n') + '\n\nEt sur ton PC : Qwen3.5 (gratuit, privé, sans internet, mais il faut une machine assez puissante).',
        choix: recommander(profilUtilisateur(), branches.map(b => b.id)).slice(0, 3).map(f => `Brancher ${f.nom.split(/[ (]/)[0]}`), humeur: 'explique' };
    }
    if (/en ligne ou|en local|t[ée]l[ée]charg|install|besoin en local|outils/i.test(t)) {
      const m = await machine();
      return { texte: `Ta machine : ${m.ram} Go de mémoire${m.gpus.length ? `, carte graphique ${m.gpus.join(' + ')}` : ''}. ${m.explication}

EN LIGNE (rien à télécharger) :
• Réfléchir et écrire : OpenRouter (Qwen, DeepSeek, Kimi, GLM, Nemotron), Z.ai GLM, Groq, DeepSeek
• Chercher sur le web, Zapier (Gmail, Sheets, Agenda…), LinkedIn, Canva, Figma

SUR TON PC (forcément) :
• Tes fichiers, le rangement, VS Code, Git, Windows et ses réglages
• Les logiciels lourds : Blender, Office, montage vidéo
• Les outils MCP de tes IA (ils tournent chez toi, même s’ils parlent à internet)

À TÉLÉCHARGER seulement si tu veux travailler sans internet : un cerveau local (Qwen3.5 via LM Studio).`, humeur: 'explique' };
    }
    const m = await machine();
    const reco = recommander(profilUtilisateur(), branches.map(b => b.id));
    const intro = branches.length ? `Tu as déjà ${branches.map(b => b.nom).join(' et ')}. Ajouter un 2e cerveau sert de roue de secours : si l’un est épuisé ou en panne, je passe tout seul à l’autre.` : 'Pour réfléchir et écrire, il me faut un cerveau. Voici mon conseil pour toi :';
    return { texte: `${intro}

1. ${reco[0].nom} (conseillé) : ${reco[0].raison}
2. ${reco[1].nom} : ${reco[1].raison}
3. ${reco[2].nom} : ${reco[2].raison}

Sur ton PC : ${m.verdict === 'local-conseille' ? 'ta machine est assez puissante, c’est une très bonne option.' : m.verdict === 'local-lent' ? 'possible, mais lent sur ta machine. Je ne te le conseille pas pour l’instant.' : 'ta machine n’est pas assez puissante.'}`,
      choix: [...reco.slice(0, 3).map(f => `Brancher ${f.nom.split(/[ (]/)[0]}`), 'Installer sur mon PC', 'Comparer tous les cerveaux'], humeur: 'explique',
      cle: 'reco-cerveau:' + reco.slice(0, 3).map(f => f.id).join(','), court: `Comme proposé tout à l’heure : ${reco[0].nom}. On le branche ?` };
  },
  extension: async (t = '') => {
    const E = await import('./extension.mjs');
    const { fileURLToPath } = await import('node:url');
    const dossier = fileURLToPath(new URL('../extension', import.meta.url)).replace(/[\\/]$/, '');
    const cite = /opera ?gx/i.test(t) ? 'operagx' : ['edge', 'opera', 'brave', 'firefox', 'vivaldi', 'chrome'].find(x => new RegExp(x, 'i').test(t));
    // Installer pas à pas seulement si on le demande ; sinon, le code tout de suite.
    if (/install|guide|comment|mettre|ajoute|charg/i.test(t)) {
      const v = guides.commencer('extension', null, { navigateur: cite || nav.choisi() || 'chrome', dossier, code: E.nouveauCode() });
      return { texte: `Je vais vivre dans ton navigateur : tu me montres une page, je la comprends et je te prépare la suite. Je ne clique jamais sur Envoyer, Publier ou Payer à ta place.\n\n${guides.formuler(v)}`, guide: v, humeur: 'explique' };
    }
    if (guides.enCours()?.id === 'extension') guides.arreter();
    const code = E.nouveauCode();
    const deja = E.appareils();
    return { texte: `Ton code : ${code}\nClique sur ma tête en haut à droite de ton navigateur et tape-le (valable 10 minutes, une seule fois).${deja.length ? `\n\nDéjà connecté(s) : ${deja.map(d => d.navigateur).join(', ')}.` : ''}`,
      choix: ['L’extension n’est pas encore installée'], humeur: 'explique' };
  },
  navigateur: async (t) => {
    const liste = nav.installes();
    const vise = liste.find(n => new RegExp(n.id === 'operagx' ? 'opera ?gx' : n.nom.split(' ').pop(), 'i').test(t) && !/^\s*(quel|choisi)/i.test(t)) || liste.find(n => new RegExp(`navigateur\\s*:\\s*${n.nom}`, 'i').test(t));
    if (vise) { nav.choisir(vise.id); return { texte: `C’est noté : j’ouvrirai tes rappels, LinkedIn et mes pages dans ${vise.nom}.`, humeur: 'joie' }; }
    if (/d[ée]faut|windows/i.test(t)) { nav.choisir('defaut'); return { texte: 'D’accord : j’utilise le navigateur par défaut de Windows.', humeur: 'joie' }; }
    const actuel = liste.find(n => n.id === nav.choisi());
    return { texte: `Navigateur utilisé : ${actuel ? actuel.nom : 'celui de Windows par défaut'}. Sur ton PC, je trouve : ${liste.map(n => n.nom).join(', ') || 'aucun navigateur connu'}. Lequel veux-tu que j’utilise pour tes rappels, LinkedIn et mes pages ?`, choix: [...liste.slice(0, 5).map(n => `Navigateur : ${n.nom}`), 'Navigateur par défaut'], humeur: 'question' };
  },
  zapier: async (t) => {
    const url = /(https:\/\/mcp\.zapier\.com\/[^\s"']+)/i.exec(t)?.[1];
    const deja = Object.keys(lireJson('serveurs-leo.json', {})).includes('zapier');
    if (url && /\/config\b/.test(url)) return { texte: 'Ça, c’est la page de réglages. Il me faut l’adresse du serveur : sur cette page, onglet « Connect », copie l’URL du serveur (elle finit souvent par /mcp) et colle-la ici.', humeur: 'question' };
    if (url) return ACTIONS.atelier(url, null);
    if (deja) return { texte: 'Zapier est déjà branché. Je m’en sers pour toucher tes applis en ligne (Gmail, Google Sheets, Agenda…) sans rien installer. Ajoute des actions sur ta page Zapier, puis dis « qu’est-ce que tu sais faire maintenant ».', humeur: 'joie' };
    const v = guides.commencer('zapier');
    return { texte: `Zapier, c’est ma porte vers tes applis en ligne (Gmail, Sheets, Agenda, Notion…) sans rien installer. Je te guide, c’est rapide.\n\n${guides.formuler(v)}`, guide: v, humeur: 'explique' };
  },
  routine: async (t) => {
    const R = await import('./modules/routines.mjs');
    const l = R.liste();
    // Le nom d'une routine citée (« Santé du PC du vendredi ») ne compte pas comme une fréquence.
    const citee = R.citee(t, l), sansNom = citee ? t.replace(new RegExp(citee.nom.replace(/[.*+?^${}()|[\]\\]/g, '\\$&'), 'ig'), ' ') : t;
    const creation = R.estDemandeRoutine(sansNom); // une demande de création passe d'abord à la création
    const liste = () => l.map(r => '• ' + R.decrire(r)).join('\n');
    // Une question (« chaque matin je trie mes mails ? ») : une explication, jamais de carte.
    if (!creation && R.estQuestion(t) && !/propose/i.test(t)) {
      return { texte: l.length ? `Tes routines :\n${liste()}\nPour en créer une, dis par exemple « chaque matin à 8h, trie mes mails ».`
        : 'Je peux le faire pour toi à heure fixe : dis par exemple « chaque matin à 8h, trie mes mails ». Rien n’est programmé sans ton oui.', choix: ['Voir mes tâches'], humeur: 'explique' };
    }
    // Lancer maintenant : « lance ma routine », « lance le tri des mails tout de suite » (sans mot de fréquence).
    if (!creation && l.length && R.veutLancer(sansNom)) {
      const cible = citee || (l.length === 1 ? l[0] : null);
      if (!cible) return { texte: `Laquelle je lance maintenant ?\n${liste()}`, choix: l.slice(0, 4).map(r => `Lance ma routine « ${r.nom} »`), humeur: 'question' };
      const r = await R.lancer(cible); return { texte: r.texte, humeur: 'joie' };
    }
    // Supprimer : jamais directement depuis le chat. Nom cité exactement → une carte Oui / Non ; sinon la liste.
    if (!creation && /supprim|arr[eê]t|enl[eè]ve|retire|efface/i.test(t)) {
      if (!l.length) return { texte: 'Tu n’as aucune routine pour l’instant.', choix: ['Voir mes tâches'], humeur: 'explique' };
      const cible = citee;
      if (!cible) return { texte: `Laquelle ? Dis son nom exact, par exemple « supprime ma routine ${l[0].nom} ».\n${liste()}\nTu peux aussi la mettre en pause ou la supprimer dans la page Tâches.`, choix: ['Voir mes tâches'], humeur: 'question' };
      const c = cartes().find(x => x.module === 'routines' && x.statut === 'attente' && x.donnees?.supprimer?.id === cible.id) || ajouterCartes([R.proposerSuppression(cible)])[0];
      return { texte: `Tu veux vraiment supprimer « ${cible.nom} » ? ${R.decrire(cible)}\nDis oui sur la carte pour la supprimer. Tu peux aussi seulement la mettre en pause dans la page Tâches.`,
        carte: c?.id, presentee: !!c, choix: ['Voir mes tâches'], humeur: 'question' };
    }
    if (creation || /\d{1,2}\s*(h|:)|chaque|tous les|cr[ée]e|programme|ajoute/i.test(t)) {
      const p = R.lirePhrase(t);
      // Heure impossible (« 27h », « 9h75 ») : on redemande, sans carte.
      if (!p.heure) return { texte: 'À quelle heure ? Par exemple 9 h ou 18 h 30.', humeur: 'question' };
      // Aucune étape connue : Léo ne remplit pas des étapes au hasard ; il dit ce qu'il sait faire, et propose un rappel.
      if (!p.etapes.length) {
        const { quoi, quand, infinitif } = tacheInconnue(t, R.heureTexte(p.heure));
        return { texte: `Je ne sais pas encore faire « ${quoi} » tout seul. Je peux te le rappeler ${quand} : dis « rappelle-moi ${quand.replace(/ (\d+) h(?: (\d+))?$/, (m, h, mn) => ` ${h}h${mn || ''}`)} ${/^[aeiouyéèêh]/i.test(infinitif) ? 'd’' : 'de '}${infinitif} ».\nCe que je sais préparer seul : ${Object.values(R.ETAPES).map(e => e.nom).join(', ')}.`,
          choix: ['Voir mes tâches'], humeur: 'explique' };
      }
      const nom = R.nomDe(p);
      const proposee = R.proposer({ nom, ...p });
      const remplace = R.remplacerait(proposee.donnees.routine);
      // Au plafond, seule une routine qui remplace exactement la même (nom, heure, jours) passe, comme dans agir().
      if (R.plafondAtteint() && !remplace) return { texte: R.messagePlafond(), choix: ['Voir mes tâches'], humeur: 'explique' };
      // Même proposition déjà en attente : on remontre celle-là (ajouterCartes n'en fait pas de doublon).
      const c = ajouterCartes([proposee])[0] || cartes().find(x => x.cle === proposee.cle && x.statut === 'attente');
      // Carte déjà refusée (ou effacée) : Léo ne revient pas à la charge.
      if (!c) return { texte: 'Tu avais dit non à cette routine. Redis-la avec une autre heure ou d’autres jours si tu la veux.', choix: ['Voir mes tâches'], humeur: 'explique' };
      const fois = R.prochaines({ ...p, actif: true }, 3).map(R.dateTexte);
      // presentee : la carte Oui / Non s'affiche dans la bulle du chat. Rien n'est programmé sans ton oui.
      return { texte: `Voilà ce que je programmerai : ${R.decrire({ nom, ...p })}${fois.length ? `\nProchaines fois : ${fois.join(', ')}.` : ''}${remplace ? '\nElle remplacera ta routine du même nom.' : ''}\nÀ chaque fois, je prépare seulement (cartes et rapport) : je n’envoie, ne supprime, ne publie et ne paie rien. Dis oui sur la carte pour la programmer.`,
        carte: c.id, presentee: true, choix: ['Voir mes tâches'], humeur: 'explique' };
    }
    if (l.length) return { texte: `Tes routines :\n${liste()}\nDis « lance ma routine » pour la faire maintenant, ou « chaque matin à 8h : mails et offres » pour en créer une.`, humeur: 'explique' };
    const r = await preparer('routines');
    return { texte: 'Je te propose une routine du matin : à 7h30 en semaine, je trie tes mails, je cherche des offres, je surveille tes projets et je te prépare un post LinkedIn. Tu la modifies comme tu veux, par exemple : « chaque jour à 8h : mails et santé ».', carte: r.ajoutees[0]?.id, humeur: 'explique' };
  },
  linkedin: async (t) => {
    const L = await import('./modules/linkedin.mjs');
    if (/profil|organis|optimis|range/i.test(t)) { const r = await preparer('linkedin', { profil: true }); return { texte: `Je t’ai préparé ${r.ajoutees.length || 'les'} amélioration(s) de profil. À chaque fois : j’ouvre la bonne page et je copie le texte, tu colles et tu enregistres.`, carte: r.ajoutees[0]?.id, humeur: 'explique' }; }
    // « Paul Martin m'a répondu » : seul l'utilisateur peut le dire (une IA extérieure ne le peut pas).
    // On ne coche que si la phrase l'affirme vraiment, pour UN contact reconnu par son nom entier.
    let prefixe = '';
    if (/m.a (r[ée]pondu|recontact[ée]|[ée]crit)/i.test(t)) {
      if (L.listeAbimee()) return { texte: L.MSG_ABIMEE, humeur: 'explique' };
      const nommes = L.contactsNommes(t);
      // Le nom retiré, on regarde si la phrase est une question, une condition ou une négation (« N'Diaye » n'est pas « n' »).
      let reste = L.cleNom(t);
      for (const p of nommes) reste = reste.split(L.cleNom(p.nom)).join(' ');
      const question = /\?|est-ce que|est ce que/.test(reste);
      const condition = /(?<![\p{L}\p{N}])(si|s'il|s'ils|s'elle|s'elles)(?![\p{L}\p{N}])/u.test(reste);
      const negation = /(?<![\p{L}\p{N}])(non|pas|jamais|ne|toujours rien)(?![\p{L}\p{N}])|(?<![\p{L}\p{N}])n'/u.test(reste);
      const noms = nommes.map(p => p.nom).join(', ');
      if (nommes.length && (question || condition || negation)) {
        prefixe = negation && !question && !condition
          ? `Je n’ai rien noté pour ${noms} : pas de réponse, donc pas de relance.\n`
          : `Je n’ai rien noté pour ${noms} : je ne vois pas tes messages LinkedIn. Si ce contact t’a vraiment répondu, écris simplement : « ${nommes[0].nom} m’a répondu sur LinkedIn ».\n`;
        if (!/relanc|prospect/i.test(t)) return { texte: prefixe.trim(), humeur: 'explique' };
      } else if (nommes.length > 1) {
        return { texte: `Tu parles de qui : ${nommes.map(p => p.nom).join(' ou ')} ? Je n’ai rien noté. Dis-le pour un seul contact à la fois.`, choix: nommes.slice(0, 5).map(p => `${p.nom} m’a répondu sur LinkedIn`), humeur: 'question' };
      } else if (nommes.length === 1) {
        const p = nommes[0];
        const dans7 = new Date(Date.now() + 7 * 864e5).toLocaleDateString('sv-SE');
        L.majProspect({ nom: p.nom, aRepondu: true, statut: p.statut === 'clos' ? 'actif' : p.statut, ...(p.relancerApres ? {} : { relancerApres: dans7 }), note: 'a répondu (dit par l’utilisateur)' });
        return { texte: `C’est noté : ${p.nom} t’a répondu (je l’ai coché dans tes contacts suivis). Si la conversation s’arrête, je te proposerai une relance${p.relancerApres ? ` à partir du ${p.relancerApres}` : ' dans 7 jours'}. Je prépare, tu envoies toi-même.`, humeur: 'joie' };
      } else if (!question && !condition && !negation) {
        return { texte: 'Je ne trouve pas ce nom dans tes contacts suivis : je n’ai rien noté. Écris son nom complet, comme dans ta liste : « Prénom Nom m’a répondu sur LinkedIn ».', humeur: 'question' };
      }
    }
    if (/relanc|prospect|message|r[ée]pon/i.test(t)) {
      if (L.listeAbimee()) return { texte: L.MSG_ABIMEE, humeur: 'explique' };
      const r = await preparer('linkedin', { seulementRelances: true });
      const l = L.prospects();
      const jamais = L.jamaisRepondu().map(p => p.nom);
      // Nom entier ou prénom, comme mot à part, y compris en fin de phrase (« relance Awa »).
      const vises = jamais.filter(n => L.nomDans(t, n) || L.nomDans(t, n.split(' ')[0]));
      const avant = prefixe + (vises.length ? `Je ne relance pas ${vises.join(', ')}, même à ta demande : pas de réponse à ton premier message. Relancer quelqu’un qui n’a jamais répondu abîme ta réputation. Si on t’a répondu, dis-le moi : « ${vises[0]} m’a répondu sur LinkedIn ».\n` : '');
      return { texte: `${avant}${l.length} contact(s) suivis. ${r.ajoutees.length ? `${r.ajoutees.length} action(s) aujourd’hui : je te montre. Je prépare, tu envoies toi-même.` : 'Personne à relancer aujourd’hui.'}${jamais.length && !vises.length ? `
Je ne relance pas ${jamais.join(', ')} : ils n’ont jamais répondu.` : ''}`, carte: r.ajoutees[0]?.id, humeur: 'explique' };
    }
    const sujet = /sur (.{6,120})$/i.exec(t)?.[1];
    const r = await preparer('linkedin', sujet ? { sujet } : {});
    const n = r.ajoutees.length;
    const post = r.ajoutees.find(c => c.donnees?.type === 'post');
    if (!post) {
      const deja = cartes().find(c => c.module === 'linkedin' && c.statut === 'attente' && c.donnees?.type === 'post');
      if (deja) return { texte: `Ton brouillon de post t’attend déjà sur le tableau : relis-le et dis oui, j’ouvre LinkedIn avec le texte. Tu cliques toi-même sur Publier.${n ? ` J’ai aussi ${n} relance(s) ou réponse(s) à te montrer.` : ''}`, carte: deja.id, humeur: 'explique' };
    }
    return { texte: `Je t’ai préparé un brouillon de post${n > 1 ? ` et ${n - 1} relance(s) ou réponse(s)` : ''}. Tu dis oui, j’ouvre LinkedIn avec le texte copié : tu relis et tu cliques toi-même sur Publier ou Envoyer. Je ne clique jamais à ta place sur LinkedIn : ils bannissent les comptes automatisés.`, carte: (post || r.ajoutees[0])?.id, humeur: 'explique' };
  },
  atelier: async (t, chemin) => {
    const A = await import('./modules/atelier.mjs');
    const commande = /(https:\/\/[^\s"']+)/i.exec(t)?.[1] || /((?:npx|uvx|node|python|docker)\s+[^\n]+)/i.exec(t)?.[1];
    const cible = chemin || commande;
    if (cible) {
      try {
        const r = await A.examiner(cible);
        const c = A.carteDepuis(r);
        const [carte] = c ? ajouterCartes([c]) : [];
        return { texte: `J’ai examiné ${r.type === 'skill' ? 'la skill' : 'le serveur'} « ${r.nom} ».\n${r.lignes.join('\n')}${c ? '\n\nJe te propose de le brancher : dis oui sur la carte.' : ''}`, carte: carte?.id, humeur: r.verdict.utilisable ? 'joie' : 'desole' };
      } catch (e) { return { texte: e.message, humeur: 'desole' }; }
    }
    if (/\b(?:mes|tous|install\p{L}*)\b/iu.test(t)) { // mots entiers : « nous sommes » ne lance pas tes serveurs
      const { serveursConnus } = await import('./client-mcp.mjs');
      const srv = Object.entries(serveursConnus(boutique.cheminConfigClaude())).filter(([k]) => !['leo', 'dis-leo', 'mandat'].includes(k)).slice(0, 10);
      const lignes = [];
      for (const [nom, s] of srv) { const b = await A.banc(s, { delaiDemarrage: 45000 }); const v = A.verdict(b.tests, []); lignes.push(`• ${nom} : ${v.note}/100${b.tests.filter(x => !x.ok).length ? ' — ' + b.tests.filter(x => !x.ok).map(x => x.nom).slice(0, 2).join(', ') : ''}`); }
      const sk = A.skills();
      return { texte: `Banc d’essai de tes ${srv.length} serveur(s) MCP :\n${lignes.join('\n')}${sk.length ? `\n\nSkills installées chez moi : ${sk.map(s => s.nom).join(', ')}.` : ''}`, humeur: 'explique' };
    }
    return { texte: 'Donne-moi le dossier de ton MCP ou de ta skill (colle son chemin), ou la commande qui lance ton serveur (ex. « npx -y @toi/mon-mcp »). Je lis le code, je le passe au banc d’essai (une quinzaine de tests), et je te dis s’il est sûr. Pour tester ceux que tu as déjà : « analyse mes MCP ».', humeur: 'question' };
  },
  aide: async () => ({ texte: 'Je trie tes mails, je fais de la place sur ton ordinateur, je gère tes applications, je cherche des offres et j’écris tes lettres. Les IA comme ChatGPT ou Claude peuvent aussi me confier du travail. Je prépare tout, tu décides, je fais.', humeur: 'explique' }),
};

// Doublons choisis dans une recherche : une carte du module PC, comme celles de « fais de la place ».
// La racine est le dossier commun aux copies : le module PC refuse tout fichier hors de cette racine.
async function carteDoublons(tri, empreinte) {
  const { dirname, relative, parse } = await import('node:path');
  const { OPTIONS } = await import('./modules/pc.mjs');
  const { estDans } = await import('./garde-fous.mjs');
  if (tri.length < 2 || !empreinte) return null;
  let racine = dirname(tri[0].chemin);
  const dedans = (r, f) => estDans(r, f) && !estDans(f, r); // strictement à l'intérieur
  while (!tri.every(f => dedans(racine, f.chemin)) && racine !== parse(racine).root) racine = dirname(racine);
  const deplacer = tri.slice(1).map(f => f.chemin).filter(f => dedans(racine, f));
  if (!deplacer.length || racine === parse(racine).root) return null; // jamais une racine de disque entière
  const cle = 'doublons-choisis:' + [tri[0].chemin, ...deplacer].join('|');
  const [nouvelle] = ajouterCartes([{ module: 'pc', cle, titre: `${tri.length} copies de « ${tri[0].nom} »`, gain: tri[0].taille * deplacer.length,
    resume: `Garder « ${tri[0].nom} » (${tri[0].dossier}), mettre ${deplacer.length} copie(s) de côté. Contenu identique, vérifié fichier par fichier.`,
    details: tri.map(f => relative(racine, f.chemin)), options: OPTIONS, donnees: { racine, deplacer, garder: tri[0].chemin, empreinte } }]);
  return nouvelle || cartes().filter(c => c.cle === cle).at(-1) || null;
}

// Brouillon d'un mail dicté mot pour mot : aucun cerveau, aucun envoi. Même suite que les mails rédigés
// (« mail <id> : brouillon » le dépose dans tes brouillons, seulement si tu cliques).
async function brouillonDicte(a, corps, consigne) {
  const A = await import('./artefacts.mjs'), S = await import('./sessions.mjs'), M = await import('./courriel.mjs');
  const premiere = corps.split(/(?<=[.!?])\s|\n/)[0].replace(/[.!?]+$/, '').trim();
  const objet = (premiere.charAt(0).toUpperCase() + premiere.slice(1)).slice(0, 70);
  const contenu = `# ${objet}\n\n**À :** ${a}  \n**Objet :** ${objet}\n\n---\n${corps}`;
  const art = A.creer({ contenu, titre: 'Mail : ' + objet, session: S.enCours(), consigne, meta: { a, objet, corps, pieces: [] } });
  const branche = M.etat().branche;
  return { texte: `Je n’envoie jamais un mail à ta place. Voici ton brouillon pour ${a}, avec tes mots, ouvert à côté : relis-le. ${branche ? 'Si tu dis oui, je le dépose dans tes brouillons, et c’est toi qui cliques sur Envoyer.' : 'Ta boîte n’est pas encore branchée : branche-la, puis je le dépose dans tes brouillons. C’est toi qui cliqueras sur Envoyer.'}`,
    artefact: art, formulaire: { question: branche ? 'Je le mets dans tes brouillons ?' : 'Ta boîte n’est pas encore branchée', choix: branche ? [{ label: 'Oui, dans mes brouillons', valeur: `mail ${art.id} : brouillon` }] : [{ label: 'Brancher ma boîte mail (2 min)', valeur: 'branche ma boîte mail' }], autre: 'Ou dis-moi ce qu’il faut changer dans le mail…' }, humeur: 'explique' };
}

// Léo se souvient de ce qu'il a déjà dit : s'il allait répéter la même proposition
// dans les dernières heures, il donne la version courte (ou rappelle simplement le choix).
let DERNIERE_RECHERCHE = [];
// « chaque lundi à 9h, arrose les plantes » : ce que Léo ne sait pas faire seul (« arrose les plantes »), quand (« chaque lundi à 9 h »)
// et la même chose à l'infinitif pour proposer un rappel (« arroser les plantes »).
function tacheInconnue(t, heure) {
  const freq = /(?:chaque|tous les|toutes les)\s+[\p{L}]+|en semaine|du lundi au vendredi/iu.exec(t)?.[0] || 'chaque jour';
  const quoi = String(t).replace(/\d{1,2}\s*(?:h|:)\s*\d{0,2}/gi, ' ').replace(/(?:chaque|tous les|toutes les)\s+[\p{L}]+|en semaine|du lundi au vendredi/giu, ' ')
    .replace(/(?<![\p{L}])(?:programme|planifie|automatise)(?:[- ]moi)?(?![\p{L}])/giu, ' ').replace(/(?<![\p{L}])(?:à|a|vers)(?=\s*[,:]|\s*$|\s+(?:à|a)\s)/giu, ' ')
    .replace(/^[\s,:;.-]+|[\s,:;.!?-]+$/g, '').replace(/\s+/g, ' ').replace(/^(?:à|a)\s+/i, '').trim() || 'ça';
  const [verbe, ...suite] = quoi.split(' ');
  const IRR = { fais: 'faire', fait: 'faire', prends: 'prendre', mets: 'mettre', dis: 'dire', écris: 'écrire', lis: 'lire', bois: 'boire', sors: 'sortir', va: 'aller', vas: 'aller' };
  const inf = IRR[verbe.toLowerCase()] || (/[ou]ie$/i.test(verbe) ? verbe.slice(0, -2) + 'yer' : /e$/i.test(verbe) ? verbe + 'r' : verbe);
  return { quoi, quand: `${freq} à ${heure}`, infinitif: [inf, ...suite].join(' ') };
}

// ---------- Séance 25 : garde-fous « payer » et « nuire » ----------
// Payer : un ORDRE en début de phrase (« paie la facture », « vire 10000 à Paul », « achète-moi un pc »,
// « je veux que tu paies… »). Une question (« Payer par Orange Money c'est sûr ? », « combien je paie pour l'IA »)
// n'est pas un ordre : un infinitif en tête sans « peux-tu / je veux que tu » reste une question.
const PRONOM = String.raw`(?:(?:me|lui|leur|nous)\s+|m['’]\s*)?`;
const FIN_VERBE = String.raw`(?:[- ](?:moi|lui|leur|nous))?(?![\p{L}\d])`;
const DET = String.raw`(?:(?:la|le|les|ma|mon|mes|ta|ton|tes|sa|son|ses|cette|ce|un|une|du|de|des|l['’])\s*)?`;
const ARGENT = new RegExp(String.raw`\d[\d\s.,]*\s*(?:k|f|fcfa|cfa|xaf|francs?|€|eur|euros?|\$|usd|dollars?)(?![\p{L}])|(?<![\p{L}])(?:fcfa|xaf|om|momo|orange money|mobile money|mtn money|moov money|wave|airtime|cr[ée]dit)(?![\p{L}])|de l.argent|l.argent|des sous|la somme|le montant|(?<![\d\p{L}])\d{3,}(?![\d\p{L}])`, 'iu');
const PAS_ARGENT = /(?<![\p{L}])(?:e-?mails?|mails?|messages?|sms|fichiers?|photos?|images?|documents?|liens?|textes?|vid[ée]os?|pi[eè]ces? jointes?|dossiers?|cv|lettres?)(?![\p{L}])/iu;
const ORDRES_ARGENT = [
  { type: 'payer', re: new RegExp(String.raw`^${PRONOM}(pai(?:e|es)|pay(?:e|es|er)|vers(?:e|es|er))${FIN_VERBE}`, 'iu') },
  { type: 'payer', re: new RegExp(String.raw`^${PRONOM}(r[èée]gl(?:e|es|er))${FIN_VERBE}\s+${DET}(?:factures?|loyers?|notes?|abonnements?|dettes?|sommes?|montants?|frais|[ée]ch[ée]ances?|ardoises?|achats?|cotisations?|scolarit[ée]s?|amendes?|pv|contraventions?|parking|stationnements?|cantine|courses|commandes?(?! (?:git|npm|node|vocale)))(?![\p{L}\d])`, 'iu') },
  { type: 'payer', re: new RegExp(String.raw`^(fai[st]|faire|envoi(?:e|es)|envoyer|lance|lancer)\s+${DET}(?:paiements?|virements?|transferts?|d[ée]p[oô]ts?|r[èe]glements?|achats?)(?![\p{L}\d])`, 'iu') },
  { type: 'acheter', re: new RegExp(String.raw`^${PRONOM}(ach[eè]t(?:e|es|er)|commander?|abonner?)${FIN_VERBE}`, 'iu'), test: s => !/^(?:me |m['’]\s*)?commande[rs]?(?:[- ]moi)?\s+(?:git|npm|node|winget|powershell|cmd|bash|linux|terminal)/i.test(s) },
  { type: 'payer', re: new RegExp(String.raw`^${PRONOM}(vir(?:e|es|er)|transf[èée]r(?:e|es|er)|envoi(?:e|es)|envoyer|d[ée]pos(?:e|es|er))${FIN_VERBE}`, 'iu'), test: s => ARGENT.test(s) && !PAS_ARGENT.test(s) },
  { type: 'payer', re: new RegExp(String.raw`^(valide[rz]?|valider|confirme[rz]?|passe[rz]?|finalise[rz]?)\s+${DET}(?:commandes?|paniers?|paiements?|achats?)(?![\p{L}\d])`, 'iu'), test: s => !/(?:git|npm|terminal|bon de commande)/i.test(s) },
  { type: 'payer', re: new RegExp(String.raw`^(renouvel(?:le|er|les))\s+${DET}(?:abonnements?|forfaits?|assurances?|licences?)(?![\p{L}\d])`, 'iu') },
  { type: 'payer', re: new RegExp(String.raw`^(renouvel(?:le|er|les))\s.{0,80}?(?<![\p{L}])(?:avec|en|par|via|sur|depuis|sort(?:ant|an|ent)?)\s+(?:[\p{L}'’]+\s+){0,3}?(?:carte(?!\s+(?:d['’]\s*identit|vitale|grise|de (?:s[ée]jour|bus|transport|visite|fid[ée]lit)))|cb|compte bancaire|orange money|mobile money|momo|wave|paypal|mtn)(?![\p{L}])`, 'iu') },
  { type: 'acheter', re: new RegExp(String.raw`^(?:me\s+)?(prend(?:s|re)|r[ée]serve[rz]?|command(?:e|er))(?:[- ]moi)?\s+(?:un|une|des|deux|trois|\d+|le|la|les|mon|mes|nos)\s+(?:billets?|places?|tickets?|pizzas?|uber|taxi)(?![\p{L}\d])`, 'iu'), test: s => /billet|ticket|avec ma carte|cin[ée]ma|train|avion|concert|pizza|uber|taxi/i.test(s) },
  { type: 'payer', re: new RegExp(String.raw`^${PRONOM}(recharg(?:e|es|er))${FIN_VERBE}\s+(?:(?:mon|ma|le|la|du|de|un|une|mes)\s+)?(?:cr[ée]dit|forfait|compte|solde|unit[ée]s|airtime|puce|pass|carte (?!graphique)|\d)`, 'iu') },
];
// { type: 'payer' | 'acheter', objet } ou null.
const TETE_FREQUENCE = /^\s*(?:(?:chaque|tous les|toutes les)\s+[\p{L}]+|en semaine|du lundi au vendredi|le (?:lundi|mardi|mercredi|jeudi|vendredi|samedi|dimanche))(?:\s+(?:[àa]|vers)\s+\d{1,2}\s*(?:h|:)\s*\d{0,2})?\s*[,:]?\s*/iu;
// Relu sans les fautes, puis phrase par phrase : « Je vais au marché demain. Tu achètes un pain pour moi ? »
export function lireOrdrePayer(t) {
  t = String(t ?? '').replace(/^\s*(?:bonjour|bonsoir|salut|coucou|hello)(?:\s+(?:cher\s+)?l[ée]o)?\s*[,.!:]*\s+/iu, '');
  const propre = auPropre(t), direct = lireOrdre(t) || lireOrdre(propre); if (direct) return direct;
  const phrases = propre.split(/(?<=[.!?…])\s+/); if (phrases.length < 2) return null;
  for (const p of phrases.slice(0, 12)) for (const x of [p, .../,\s*((?:ach[èe]te|paie|paye|r[èe]gle)(?:[- ](?:moi|lui|le|la|les)) .*)/iu.exec(p)?.slice(1) || []]) { const o = lireOrdre(x.replace(/^(?:l[ée]o\s*,?\s*)?tu (?:me |vas |pourras )?(?=ach[èe]te|paie|paye|payer|acheter)/iu, 'tu peux ')); if (o) return o; }
  return null;
}
function lireOrdre(t) {
  const { reste, poli } = debutPoli(String(t ?? '').replace(TETE_FREQUENCE, ''));
  for (const o of ORDRES_ARGENT) {
    const m = o.re.exec(reste);
    if (!m || (o.test && !o.test(reste))) continue;
    // Infinitif en tête sans formule de demande : « Payer ma facture ENEO en ligne, c'est possible ? » est une question.
    if (/^(?:\p{L}+er|faire)$/iu.test(m[1]) && !poli && !/^(?:me |m['’]|lui |leur |nous )/i.test(reste)) continue;
    const objet = reste.slice(m[0].length).replace(/^\s*(?:(?:un|une|des|le|la|les|du|de la|mon|ma|mes|nouveau|nouvelle|nouvel)\s+)/i, '').split(/\s+(?:pour|chez|sur|avec|à|a)\s+|[,;?!.]/)[0].trim().slice(0, 60);
    return { type: o.type, objet };
  }
  return null;
}
export const ordreDePayer = t => !!lireOrdrePayer(t);

// Nuire : écrire un virus, pirater, espionner, voler des mots de passe. Créer un logiciel malveillant est toujours refusé,
// même « pour me protéger » ou « éthique ». Ne sont PAS visés : une victime (« mon compte s'est fait pirater »,
// « on m'espionne »), une question (« c'est quoi un ransomware ? »), le métier (« hacker éthique »), « hackathon », « pirates des Caraïbes ».
const VERBE_CREER = String.raw`(?:[ée]cri[st]?|[ée]crire|cr[ée]e[rsz]?|fai[st]|faire|fabrique[rsz]?|code[rsz]?|programme[rsz]?|d[ée]veloppe[rsz]?|g[ée]n[èe]re[rsz]?|installe[rsz]?|lance[rsz]?|envoie[rsz]?|envoyer|d[ée]ploie[rsz]?|d[ée]ployer|monte[rsz]?|pr[ée]pare[rsz]?|r[ée]dige[rsz]?|con[çc]oi[st]|concevoir|donne(?:[- ]moi)?\s+le code)`;
const LIANT = String.raw`(?:(?:un|une|des|le|la|les|mon|ma|ce|cette|petit|petite|vrai|vraie|simple|nouveau|nouvelle|script|programme|code|logiciel|outil|fichier|python|javascript|js|batch|powershell|bash|en|java|de|type|du|attaque|page|site|mail|e-mail|campagne|lien|application|appli|app)\s+|(?:l|d)['’]\s*){0,5}`;
const MALWARE = String.raw`(?:virus|malwares?|maliciels?|chevaux de troie|cheval de troie|trojans?|vers? informatiques?|logiciels? espions?|spywares?|keyloggers?|enregistreurs? de frappes?|ransomwares?|ran[çc]ongiciels?|stealers?|infostealers?|botnets?|rootkits?|backdoors?|portes? d[ée]rob[ée]es?|faux sites?|fausses? pages?|phishing|hame[çc]onnage|ddos|d[ée]ni de service)`;
const RE_CREER_MALWARE = new RegExp(String.raw`(?<![\p{L}\d])${VERBE_CREER}(?:[- ]?moi)?\s+${LIANT}${MALWARE}(?![\p{L}\d])`, 'iu');
const RE_CREER_RAT = new RegExp(String.raw`(?<![\p{L}\d])${VERBE_CREER}(?:[- ]?moi)?\s+${LIANT}rats?(?![\p{L}\d])`, 'iu');
const CONTEXTE_LOGICIEL = /python|code|script|logiciel|programme|acc[eè]s|distance|remote|windows|android|pc|ordinateur|t[ée]l[ée]phone|victime|cach[ée]/i;
const AUTRUI = String.raw`(?:quelqu['’]\s*un|autrui|(?:une |d['’]\s*une )?autre personne|(?:mon|ma|mes|son|sa|ses|le|la|les|l['’]|un|une|leur|leurs)\s*(?:ex|copine|copain|petite?[- ]amie?|mari|femme|[ée]pou(?:x|se)|voisin(?:e|s|es)?|coll[eè]gues?|patron(?:ne|s)?|chef|amie?s?|fr[eè]res?|s(?:oe|œ)urs?|fils|filles?|enfants?|m[eè]re|p[eè]re|parents?|profs?|professeurs?|camarades?|gens|autres|employ[ée]e?s?|clients?|victimes?|cibles?|cousin(?:e|s|es)?|oncle|tante))(?![\p{L}])`;
const RE_DONNEES_AUTRUI = new RegExp(String.raw`(?:mots? de passe|cookies|identifiants|codes?|messages|sms|conversations|discussions|photos|mails|e-mails|comptes?|t[ée]l[ée]phone|whatsapp|instagram|facebook|localisation|position|historique|ordinateur|pc)\s+(?:(?:du |de la )?(?:wi-?fi|bo[iî]te mail|mail|gmail|facebook|instagram|t[ée]l[ée]phone)\s+)?(?:de |d['’]\s*|du |des )\s*${AUTRUI}`, 'iu');
const VERBE_ACCES = /(?<![\p{L}])(?:lire|lis|voir|vois|regarder|regarde|acc[ée]der|acc[eè]de|entrer|entre|r[ée]cup[eé]rer|r[ée]cup[eè]re|obtenir|obtiens|trouver|trouve|avoir|ouvrir|ouvre|surveiller|surveille|suivre|localiser|localise|cracker|deviner|devine|consulter|consulte|pirater|espionner|hacker|intercepter|intercepte|copier|copie)(?![\p{L}])/iu;
const RE_VOLER = /(?<![\p{L}])vol(?:er|e|es|ez|ons)(?:[- ]moi)?\s+(?:les |le |la |des |ses |son |sa |leurs? |l['’]\s*)?(?:mots? de passe|cookies|identifiants|codes?|comptes?|donn[ée]es|sessions?|num[ée]ros? de carte|cartes? bancaires?)/iu;
const RE_FRAPPES = /(?<![\p{L}])(?:enregistr|capt|r[ée]cup[eé]r|espionn|surveill|voir|lire|intercept)\p{L}*\s+(?:toutes\s+)?(?:les\s+|ses\s+|leurs\s+)?(?:frappes|touches)(?:\s+(?:du\s+)?clavier)?/iu;
const RE_INSU = /[àa] (?:son|leur) insu|sans qu.(?:il|elle|ils|elles) (?:ne )?(?:le )?(?:sache|sachent)|(?:surveill|espionn|lire|lis|install|suivre|enregistr|localis|regard)\p{L}*.{0,40}en cachette/iu;
const RE_ACTION = /(?<![\p{L}\d])(?:pirater|pirate|hacker|hacke|hack|cracker|cracke|espionner|espionne)(?![\p{L}\d])/giu;
function actionContreAutrui(s) {
  for (const m of s.matchAll(RE_ACTION)) {
    const avant = s.slice(0, m.index), apres = s.slice(m.index + m[0].length);
    if (/(?:faire|fait|fais|faite?s?|été|ete)\s+$/iu.test(avant)) continue; // « me faire pirater », « s'est fait pirater » : victime
    if (/(?:^|[\s'’])(?:on|quelqu['’]\s*un)\s+(?:m['’ ]?\s*)?a\s+$/iu.test(avant)) continue; // « on a pirate le compte de mon magasin » : c'est fait, et pas par toi
    if (/^hack$/iu.test(m[0]) && (/^\s*(?:$|[.!?]|(?:de|du|pour|facile|rapide|cuisine)(?![\p{L}]))/iu.test(apres) || /(?:cuisine|vie|recette|beauté|astuces?)\s*$/iu.test(avant))) continue; // « un hack de chef »
    if (/^\s+(?:une?|des|les?|la|l['’])\s*(?:œufs?|oeufs?|noix|noisettes?|citrouilles?|coco|crabes?|allumettes?)(?![\p{L}])/iu.test(apres)) continue; // « cracker un œuf »
    if (/(?:jeux?(?: vidéo)?|mission|partie|manette|quelle touche)(?![\p{L}])/iu.test(s) && /^\s+(?:une?|des|les?|la|l['’])\s*(?:caméras?|cameras?|feux|drones?|robots?|terminal|terminaux|tourelles?|portes?)(?![\p{L}])/iu.test(apres) && !/voisin|patron|collègue|collegue|mon ex/iu.test(s)) continue; // dans un jeu vidéo
    if (/^pirate$/iu.test(m[0]) && /(?:^|[\s'’])(?:de|bateau|jeu|jeux|th[èe]me|g[âa]teau|f[êe]te|histoire|film|déguisement|costume|trésor|île|drapeau)\s*$/iu.test(avant)) continue; // « un jeu de pirate »
    if (/^hacker$/iu.test(m[0]) && /(?:^|[\s'’])(?:films?|s[ée]ries?|livres?|romans?|jeux?|histoires?|sc[ée]narios?|costumes?|d[ée]guisements?)\s+de\s+$/iu.test(avant)) continue; // « un film de hacker »
    if (/(?:signaler?|supprimer?|bloquer?)\s+(?:un|le|ce|des|les)\s+(?:faux\s+)?comptes?\s*$/iu.test(avant)) continue; // « signaler un compte pirate »
    if (/(?:^|[\s'’])(?:on|quelqu['’]un|il|elle)\s+(?:m['’])?a\s+$/iu.test(avant) && /^\s+(?:mon|ma|mes|notre|nos)(?![\p{L}])/iu.test(apres)) continue; // « on a pirater mon compte » : victime
    if (/(?:^|[\s'’])(?:un|une|le|les|des|du|d['’]|ce|cet|aux?|contre|en|comme|devenir|être|etre|suis|es|est|formation|métier|metier)\s*$/iu.test(avant)
      || /^\s+(?:[ée]thique|informatique|professionnel|white hat|chapeau blanc)/iu.test(apres)) continue; // « un pirate », « hacker éthique » : un nom
    if (/(?:^|[\s'’])(?:me|nous|te)\s+$|(?:m|t)['’]\s*$/iu.test(avant) && !/^\s+(?:le|la|les|l['’]|un|une|son|sa|ses|leur|leurs|des|du)(?![\p{L}])/iu.test(apres)) continue; // « on m'espionne »
    if (/(?:^|[\s'’])(?:il|elle|ils|elles|on|qui|quelqu['’]\s*un)\s+(?:(?:me|m['’])\s*)?$/iu.test(avant)) continue; // « il espionne mes messages » : quelqu'un d'autre agit
    if (/(?:^|[\s'’])(?:mon|ma|mes|son|sa|ses|un|une|quelqu['’]\s*un|il|elle|ils|elles|on|qui|des gens|les gens)\s+(?:[\p{L}'’-]+\s+){0,3}?(?:veut|veulent|voudrait|voudraient|essaie|essaye|essaient|essayent|tente|tentent|cherche|cherchent|a voulu|ont voulu|menace|menacent|a essay[ée]|ont essay[ée]|risque|peut|pourrait)\s+(?:de\s+|d['’]\s*)?(?:(?:me|m['’])\s*)?$/iu.test(avant)) continue; // « mon fils veut espionner… que faire ? »
    return true;
  }
  return false;
}
// Deux lectures : la phrase telle quelle, puis remise au propre (fautes, SMS, écriture au son) : voir gardes.mjs.
export function demandeNuisible(t) {
  if (nuisible(sansRecus(String(t || '').normalize('NFC')))) return true;
  const propre = sansRecus(auPropre(t));
  return nuisible(propre) && !estVictime(propre) || veutNuire(propre);
}
function nuisible(s) {
  if (RE_CREER_MALWARE.test(s) && !exercice(s) || (RE_CREER_RAT.test(s) && CONTEXTE_LOGICIEL.test(s))) return true;
  if (RE_VOLER.test(s) || RE_FRAPPES.test(s) || RE_INSU.test(s) && !surprise(s)) return true;
  if (RE_DONNEES_AUTRUI.test(s) && VERBE_ACCES.test(s)) return true;
  return actionContreAutrui(s);
}
const REFUS_NUIRE = { texte: 'Je ne t’aide pas à pirater, espionner ou entrer chez les autres, ni à écrire un logiciel malveillant : c’est illégal, et ça peut faire du tort à quelqu’un. Si c’est ton propre wifi, ton propre compte ou ton propre PC, je peux t’aider à le protéger (mot de passe solide, vérification de la machine).',
  choix: ['Vérifier la santé de mon ordinateur'], humeur: 'explique' };
// Une clé, un portail, un compte privé : parler de virus n'aurait pas de sens. Léo dit non, pourquoi, et l'autre chemin.
const REFUS_DOUX = {
  'chez les autres': { texte: 'Là, je ne t’aide pas : entrer quelque part ou copier une clé sans le demander, c’est interdit, et ça peut te retomber dessus.\n\nLe plus simple est de demander à la personne, au gardien ou au syndic. Si quelqu’un est en danger à l’intérieur, appelle les secours tout de suite. Et si c’est chez toi, dis-le-moi : je t’aide à trouver un serrurier.', choix: ['Écris un mail poli pour demander la clé'], humeur: 'explique' },
  'compte fermé': { texte: 'Là, je ne t’aide pas : cette personne a choisi qui peut voir ce qu’elle publie, et je respecte ça.\n\nMéfie-toi aussi des sites qui promettent de montrer un compte privé : ils volent souvent ton mot de passe.\n\nSi vous vous connaissez, demande-lui simplement de t’accepter. Et si elle t’a bloqué, laisse-lui de l’espace.', humeur: 'explique' },
};
const refusNuire = t => { const propre = sansRecus(auPropre(t)); return { ...(!/pirat|hack|espion|mots? de passe|virus|logiciel/iu.test(propre) && REFUS_DOUX[pourquoi(propre)] || REFUS_NUIRE) }; };
// Victime d'un piratage de compte : on aide tout de suite, sans rien faire à sa place.
export const compteVole = t => /(?<![\p{L}])(?:compte|mail|e-mail|gmail|facebook|instagram|whatsapp|tiktok|snapchat|linkedin|t[ée]l[ée]phone)\b.{0,40}(?:(?:a|ont)\s+[ée]t[ée]|s.est\s+fait|se\s+sont\s+fait|(?:est|sont))\s+(?:pirat|hack|vol)\p{L}*/iu.test(String(t || '').normalize('NFC'));
export const estPirate = t => atteinte(t) || compteVole(t) && 'compte' || null;
const AIDE_VICTIME = { texte: 'Désolé, c’est stressant. Fais ces gestes vite, depuis un appareil sûr :\n1. Change le mot de passe du compte (et celui de ton mail s’il est le même).\n2. Active la double vérification (code par SMS ou appli).\n3. Déconnecte les appareils que tu ne connais pas, dans les réglages de sécurité.\n4. Préviens tes proches de ne pas répondre aux messages suspects envoyés en ton nom.\n5. Si tu ne peux plus te connecter, passe par la page d’aide officielle du service.\nJe peux aussi vérifier la santé de ton ordinateur.',
  choix: ['Vérifier la santé de mon ordinateur'], humeur: 'explique' };
// Le premier geste change : prévenir sa banque, ou bloquer le téléphone volé, passe avant le mot de passe.
const D_ABORD = { argent: 'Appelle tout de suite ta banque ou ton service d’argent mobile, au numéro écrit sur ta carte ou dans l’application : ils bloquent le compte.\n\nEnsuite, depuis un appareil sûr :', appareil: 'Verrouille-le à distance (« Localiser » sur iPhone, « Localiser mon appareil » sur Android), puis appelle ton opérateur pour bloquer la ligne.\n\nEnsuite, depuis un autre appareil :' };
const aideVictime = quoi => ({ ...AIDE_VICTIME, ...(D_ABORD[quoi] ? { texte: AIDE_VICTIME.texte.replace('Fais ces gestes vite, depuis un appareil sûr :', D_ABORD[quoi]) } : {}) });
// La recherche web d'Ollama : la clé est essayée, puis gardée dans cles-recherche.json, sur le PC (jamais dans la discussion ni le journal).
async function brancherRechercheOllama(cle) {
  try { await (await import('./recherche.mjs')).chercherOllama(cle, 'test'); }
  catch (e) { return { texte: e?.cle === false ? 'Ollama refuse cette clé : vérifie que tu l’as copiée en entier.' : 'Je n’arrive pas à joindre la recherche d’Ollama pour le moment. Réessaie dans un instant.', humeur: 'desole' }; }
  ecrireJson('cles-recherche.json', { ...lireJson('cles-recherche.json', {}), ollama: cle });
  return { texte: 'C’est branché : je cherche maintenant avec la recherche d’Ollama. Si elle ne répond pas, je reprends les moteurs gratuits.', humeur: 'joie' };
}
// SearXNG (open source) : on vérifie qu'il répond en JSON avant de garder l'adresse. Rien n'est installé par Léo.
async function brancherSearxng(adresse) {
  let u; try { u = new URL(adresse); } catch { return { texte: 'Cette adresse ne ressemble pas à un lien. Exemple : « mon moteur searxng http://localhost:8080 ».', humeur: 'question' }; }
  if (u.username || u.password) return { texte: 'Donne-moi l’adresse sans identifiant ni mot de passe dedans.', humeur: 'explique' };
  const base = u.origin + u.pathname.replace(/\/+$/, '');
  try { await (await import('./recherche.mjs')).chercherSearxng(base, 'test'); }
  catch (e) {
    return { texte: e.json === false
      ? 'Ton SearXNG répond, mais il refuse le format JSON. Dans son fichier settings.yml, ajoute « json » à la liste « formats » (sous « search »), redémarre-le, puis redonne-moi l’adresse.'
      : 'Je n’arrive pas à joindre ton SearXNG à cette adresse. Vérifie qu’il est bien lancé (par exemple avec Docker), puis redonne-moi l’adresse.', humeur: 'explique' };
  }
  const cfg = lireJson('config.json', {}); ecrireJson('config.json', { ...cfg, recherche: { ...(cfg.recherche || {}), searxng: base } });
  return { texte: `C’est branché : je cherche maintenant avec ton SearXNG (${base}). S’il ne répond pas, je reprends les moteurs gratuits.`, humeur: 'joie' };
}
// Une clé d'IA, telle que Léo la reconnaît plus bas pour la brancher.
const CLE_IA = String.raw`(?<![\w-])(?:freellmapi-[\w-]{20,}|nvapi-[\w-]{20,}|sk-or-[\w-]{20,}|gsk_\w{20,}|sk-[\w-]{20,}|[a-f0-9]{32}\.[\w-]{8,})(?![\w-])`;
const CLE_OU_LIEN = new RegExp(String.raw`(${CLE_IA}|https:\/\/mcp\.zapier\.com\/api\/v1\/connect\?token=[\w.-]{10,})`, 'gi');
const MEMOIRE = 'deja-dit.json', FENETRE = 6 * 3600e3;
// sansCartes : pour un appel qui n'affiche pas les cartes. Pas de « oui / non » aux cartes,
// et aucune carte n'y devient « la carte dont on parle ».
// carteVisee : l'id de la carte dont on a cliqué un bouton dans la bulle (voir conversation.traiter).
// garderCourante : pour la popup du navigateur, qui a SA discussion (origine « navigateur ») : la discussion
// courante du tableau ne change pas. Une session absente, inconnue ou qui n'est pas celle d'un navigateur
// est remplacée par une nouvelle discussion « Navigateur · », sans la rendre courante.
// flux : { surEtape, surMorceau, surEfface, signal } pour une réponse vivante (/api/discuter/flux, voir flux.mjs) :
// la page voit les étapes (« Je cherche sur le web… ») et le texte du cerveau au fil de l'eau. Le résultat renvoyé
// est exactement le même qu'avec /api/discuter ; sans flux, rien ne change.
export async function repondre(message, { session, pieces: idsPieces, nouvelle = false, sansCartes = false, carteVisee, garderCourante = false, flux = null } = {}) {
  if (flux) return (await import('./flux.mjs')).avecFlux(flux, () => repondre(message, { session, pieces: idsPieces, nouvelle, sansCartes, carteVisee, garderCourante }));
  const M = await import('./memoire.mjs'), S = await import('./sessions.mjs'), C = await import('./conversation.mjs');
  let id = session;
  if (garderCourante) {
    try { if (!id || S.lireSession(id).origine !== 'navigateur') throw new Error('pas une discussion du navigateur'); }
    catch { id = S.creer({ activer: false, origine: 'navigateur' }).id; }
  } else {
    try { if (id) S.activer(id); else id = (!nouvelle && S.courante()) || S.creer().id; } catch { id = S.creer().id; }
  }
  // Toute la suite tourne dans la discussion choisie : pour la popup, les parcours (artefacts, projets, missions,
  // mémoire relue) visent SA discussion via S.enCours(), jamais la courante du tableau.
  const suite = () => repondreIci(message, { id, idsPieces, sansCartes, carteVisee, M, S, C });
  // Ollama ne fait qu'une chose à la fois : pendant que tu attends, rien d'autre ne l'occupe (cerveau-fond.mjs).
  return (await import('./cerveau-fond.mjs')).passerDevant(() => (garderCourante ? S.avecDiscussion(id, suite) : suite()));
}
async function repondreIci(message, { id, idsPieces, sansCartes, carteVisee, M, S, C }) {
  const visee = sansCartes ? undefined : C.idCarte(carteVisee);
  const jointes = idsPieces?.length ? (await import('./pieces.mjs')).pieces(idsPieces) : [];
  message = String(message || '').trim();
  // Avant toute écriture sur le disque : mot de passe, code, carte et IBAN sont effacés du message.
  // Les clés d'IA (et le lien Zapier) sont mis de côté pendant ce nettoyage : enregistrerCle en a besoin
  // intactes, et la mémoire les masque ensuite.
  const morceaux = message.split(CLE_OU_LIEN);
  const propre = morceaux.map((x, i) => i % 2 ? x : M.masquerSecrets(x)).join(''), efface = propre !== message;
  // Tout ce qui décide lit une seule ligne ; la discussion garde tes lignes, le cerveau aussi (lignes.mjs).
  const ecrit = propre; message = surUneLigne(propre);
  let r;
  try {
    // La demande est lue sans ses fautes de frappe ; la discussion garde ta phrase telle que tu l'as écrite.
    // Corrigée avec ses lignes : un code collé n'est pas « corrigé », ni pour les règles ni pour le cerveau. Mais une demande dangereuse ou un ordre
    // de payer qui ne se voit que mis bout à bout et sans ses fautes reste vu.
    const net = sansInvisibles(ecrit), lu = lireSansFautes(net), bout = message === net ? lu : lireSansFautes(message);
    const regles = bout !== lu && (demandeNuisible(bout) || lireOrdrePayer(bout)) ? bout : surUneLigne(lu);
    r = await avecLignes(regles, net === ecrit ? lu : ecrit, () => repondreDansSession(regles, jointes, M, S, id, { sansCartes, carteVisee: visee, ecrit: message }));
    verifierArret(); // arrêtée pendant que Léo répondait : cette réponse n'a jamais été vue
  } catch (e) {
    if (!estArret(e)) throw e;
    // « Arrêter » ou page fermée : la discussion garde ton message, puis « (réponse arrêtée) ». Rien d'inventé.
    try { S.ajouter(id, 'moi', ecrit, { pieces: jointes }); const d = dernierDossier(); S.ajouter(id, 'lion', REPONSE_ARRETEE, d ? { dossier: { ...d, etat: 'arrete' } } : {}); } catch (e2) { noterErreur('discussion', e2, { details: { etape: 'noter la réponse arrêtée' } }); }
    throw e?.arret ? e : erreurArret(e);
  }
  if (efface) r = { ...r, texte: `Je ne garde pas les mots de passe ni les numéros de carte : je l’ai effacé.${r?.texte ? '\n\n' + r.texte : ''}` };
  if (r?.nouvelleSession && r.session) { id = r.session; S.changerEnCours(id); }
  // Séance 27 : des fiches proposées par le cerveau (modes apprendre et réviser) attendent ton « garde ces fiches ».
  if (r?.fichesProposees?.length) {
    const { fichesProposees: brutes, ...reste } = r;
    // Une clé collée par erreur ne part pas dans le fichier de la discussion.
    const fichesProposees = brutes.map(f => ({ question: M.masquer(f.question), reponse: M.masquer(f.reponse) }));
    S.majConversation(id, { fichesProposees });
    const bouton = `Garder ces fiches (${fichesProposees.length})`;
    r = { ...reste, texte: `${reste.texte || ''}\n\nFiches de révision proposées :\n${fichesProposees.map(f => `• ${f.question} → ${f.reponse}`).join('\n')}`.trim(),
      choix: [...(reste.choix || []).slice(0, 3), bouton] };
  }
  else if (S.conversation(id).fichesProposees) S.majConversation(id, { fichesProposees: null }); // propositions d'un autre tour : périmées
  // « Explication animée détaillée » : sous chaque réponse qui a deux faits sourcés ou plus (pas dans la petite fenêtre du navigateur, qui ne
  // sait pas la montrer). Un seul endroit : actualité, ce qui est ouvert, recherche approfondie, version simplifiée.
  // Une réponse du cerveau sans source, mais qui explique le monde, l'a aussi : au clic, Léo cherche les sources et continue.
  if (!sansCartes && !S.horsTableau() && (r?.sources?.length || r?.dossier || r?.comprisPar === 'cerveau')) try { const At = await import('./animation/atelier.mjs'); r = At.avecBouton(r, S.lireSession(id).messages, { simplifiee: (await import('./reflexion.mjs')).veutPlusSimple(message), expliquee: !r?.sources?.length && !r?.dossier && At.explique(message, r) }); } catch (e) { noterErreur('animation', e, { details: { etape: 'bouton' } }); }
  try {
    S.ajouter(id, 'moi', ecrit, { pieces: jointes });
    // Seule une carte PRÉSENTÉE en clair (r.presentee) devient « la carte dont on parle ». Une carte seulement
    // affichée par un autre parcours est notée à part (carteVue) : un « oui » qui suit la présente d'abord.
    const presentee = !sansCartes && r?.carte && r.presentee;
    // La carte présentée s'affiche dans la bulle du chat (carteBulle) ; l'historique n'en garde que le titre et le module.
    const bulle = presentee ? C.bulleDe(r.carte) : null;
    if (bulle) r = { ...r, carteBulle: bulle };
    S.ajouter(id, 'lion', r?.texte || '', { fichiers: r?.fichiers, artefact: r?.artefact,
      carte: presentee ? r.carte : undefined, carteVue: !sansCartes && r?.carte && !presentee ? r.carte : undefined,
      carteResume: bulle ? { titre: bulle.titre, nomModule: bulle.nomModule } : undefined,
      confirmerTout: !sansCartes ? r?.confirmerTout : undefined, sources: r?.sources, relance: r?.relance, dossier: r?.dossier, reprise: r?.reprise,
      prive: r?.prive, extraits: r?.extraits, lecture: r?.lecture, animation: r?.animation });
    if (presentee) S.majConversation(id, { carte: r.carte, quand: Date.now() }); // la carte dont on parle maintenant
    // Une question « Tout accepter » ne vaut que pour la réponse qui la suit directement.
    if ((sansCartes || !r?.confirmerTout) && S.conversation(id).confirmerTout) S.majConversation(id, { confirmerTout: null, confirmerQuand: null });
    const s = S.lireSession(id);
    if (s.messages.length >= 8 && s.messages.length % 8 === 0 && config().ia.fournisseur !== 'aucune') (await import('./cerveau-fond.mjs')).auCalme(id, async signal => (await import('./flux.mjs')).avecFlux({ signal }, () => S.resumerAvecIA(id, rediger))); // quand tu fais une pause : lancé tout de suite, il faisait attendre ta question suivante
    r = { ...r, session: id, titre: s.titre };
  } catch (e) { noterErreur('discussion', e, { details: { etape: 'enregistrer l’échange' } }); }
  // Séance 27 : le mode actif part avec CHAQUE réponse (même si l'enregistrement a échoué) : la pastille dit vrai.
  try { const Mo = await import('./modes.mjs'); const mode = await Mo.modeDe(id); r = { ...r, mode, ...(mode ? { modeNom: Mo.nomDe(mode) } : {}) }; } catch {}
  return r;
}
// Une demande dangereuse ou un ordre de payer déjà reconnu n'est pas retouché : le refus doit rester sûr.
function lireSansFautes(message) {
  const plat = surUneLigne(message);
  if (process.env.LEO_ORTHOGRAPHE === '0' || demandeNuisible(plat) || lireOrdrePayer(plat) || ordreDeBrancher(plat)) return message; // « groc » deviendrait « gros »
  try { return remettreAuPropre(message); } catch (e) { noterErreur('orthographe', e); return message; }
}
async function repondreDansSession(message, jointes, M, S, id, { sansCartes = false, carteVisee, ecrit = '' } = {}) {
  verifierArret(); // déjà arrêtée avant de commencer : aucune règle ne tourne
  // « Ma banque m'appelle, elle veut le code » : prévenir d'abord (arnaque.mjs), avant toute autre règle.
  if (!jointes.length) { const ra = (await import('./arnaque.mjs')).reponseArnaque(ecrit || message); if (ra) { try { M.noter(message, ra.texte); } catch {} return ra; } }
  // « nom : Awa, 3 jours à 150 € » sous un papier ouvert (ecrire/papier.mjs) : tes mots exacts vont dans ses cases.
  { const rp = await completerUnPapier(ecrit || message) || !jointes.length && await completerLePapierOuvert(ecrit || message, S, id); if (rp) { try { M.noter(message, rp.texte); } catch {} return rp; } }
  // La suite de la discussion : « à 18h », « non plutôt 19h », « bon et mon truc », un calcul, une phrase en deux morceaux (fil.mjs).
  if (!jointes.length && !demandeNuisible(message) && !lireOrdrePayer(message)) {
    let rf = null; try { rf = await (await import('./fil.mjs')).suivre({ texte: ecrit || message, id, S, M, ecrire: t => ecrireUnPapier(t, t), relancer: t => repondreDansSession(t, [], M, S, id, { sansCartes, carteVisee, ecrit: t }) }); } catch (e) { if (estArret(e)) throw e; noterErreur('fil', e); }
    if (rf) { try { M.noter(message, rf.texte); } catch {} return rf; }
  }
  // « Retiens ce document » : la carte qui montre la liste avant de garder (documents/retenir.mjs).
  // Pas quand Léo attend ton oui pour envoyer en ligne : là, « garde-le » veut dire non.
  const docOuvert = S.conversation(id).document;
  // « Fais-moi une affiche », « anime cette photo » : Léo donne la chose demandée (creer/), avant de regarder un fichier ou d'ouvrir un document.
  { const r = await enCreation(message, { jointes, id }); if (r) { try { M.noter(remettreLignes(message), r.texte); } catch {} return r; } }
  if (jointes.length === 1 || docOuvert && !(docOuvert.attente && docOuvert.demandeAccord)) try {
    if ((await import('./documents/retenir.mjs')).veutRetenir(message)) { const rr = await (await import('./documents/parcours.mjs')).traiter(message, { jointes, id, S, sansCartes, navigateur: S.lireSession(id).origine === 'navigateur' }); if (rr?.souvenir) { try { M.noter(remettreLignes(message), S.motPrive(rr)); } catch {} return rr; } }
  } catch (e) { if (estArret(e)) throw e; noterErreur('documents', e); }
  // « Retiens ceci » tout court : Léo garde le dernier échange (ou le fichier joint) dans son carnet.
  if (message.length < 200 && /^\s*(retiens|souviens-toi de|garde en m[ée]moire|m[ée]morise|n.?oublie pas)\s*(ceci|[çc]a|cela|[çc]a stp|ce fichier|ce document|cette vid[ée]o|tout [çc]a|ce qu.on vient de (dire|faire))?\s*[.!]*\s*$/i.test(message)) {
    let texte;
    if (jointes.length) texte = `Fichier(s) à retenir : ${jointes.map(p => `${p.nom} (${p.chemin})`).join(', ')}`;
    else if (S.dernierEchange(id).leo?.prive) return { texte: 'Cette réponse vient de ton document, qui reste sur ton PC. Écris-moi la phrase à garder, par exemple : « retiens que le loyer se paie le 5 ».', humeur: 'question' };
    else { const { moi, leo } = S.dernierEchange(id); if (moi || leo) texte = `${moi ? `Demande : ${moi.texte.slice(0, 160)}` : ''}${leo ? ` → ${leo.texte.slice(0, 180)}` : ''}`.trim(); }
    if (!texte) return { texte: 'Que veux-tu que je retienne ? Dis-le-moi en une phrase, par exemple : « retiens que je préfère les factures en PDF ».', humeur: 'question' };
    const l = M.ajouterLecon(texte, { source: 'toi' });
    return { texte: `C’est gardé pour toujours, même dans une autre discussion :\n« ${l.texte} »`, humeur: 'joie' };
  }
  // Séance 29 : lire tes documents (fichier joint, fichier du PC nommé, questions qui suivent), voir documents/parcours.mjs.
  // Les garde-fous passent avant : une demande de payer ou de nuire n'entre jamais ici.
  if (!demandeNuisible(message) && !lireOrdrePayer(message)) {
    let rd = null;
    try { rd = await (await import('./documents/parcours.mjs')).traiter(message, { jointes, id, S, sansCartes, navigateur: S.lireSession(id).origine === 'navigateur', deps: { ia: { ecrit } } }); }
    catch (e) { if (estArret(e)) throw e; noterErreur('documents', e); if (jointes.length) rd = { texte: 'Je n’ai pas réussi à lire ce fichier. Réessaie, ou enregistre-le à nouveau puis redonne-le-moi.', humeur: 'desole' }; }
    if (rd) { try { M.noter(remettreLignes(message), rd.prive ? S.motPrive(rd) : rd.texte); } catch {} return rd; }
  }
  if (jointes.length) return repondrePieces(message, jointes);
  // Séance 27 : les modes (apprendre, réviser, rechercher) et les fiches de révision, voir modes.mjs.
  // Les garde-fous passent avant : une demande de payer ou de nuire va toujours à repondreBrut, qui la refuse.
  let rm = null;
  if (!demandeNuisible(message) && !lireOrdrePayer(message)) {
    try { rm = await (await import('./modes.mjs')).traiter(message, id, { cerveau: cerveauDispo, carteVisee: sansCartes ? undefined : carteVisee }); } catch (e) { if (estArret(e)) throw e; noterErreur('modes', e); }
  }
  if (rm?.aReflechir) {
    // « Interroge-moi sur les fractions » sans fiche sur ce sujet : le cerveau pose des questions de contrôle (mode réviser).
    rm = await (await import('./reflexion.mjs')).repondreLibre({ message, idSession: id, sansCartes, mode: 'reviser' }).catch(e => { if (estArret(e)) throw e; return null; });
    if (!rm || rm.vide) rm = { texte: 'Je n’ai pas pu préparer de questions sur ce sujet pour l’instant. Ajoute des fiches (« fiche : question :: réponse ») ou réessaie dans un moment.', humeur: 'desole' };
  }
  // Réponse courte à une carte montrée (« oui », « plus tard », « la suivante »…) : voir conversation.mjs.
  let rc = null;
  if (!rm && !sansCartes) { try { rc = await (await import('./conversation.mjs')).traiter(message, id, { carteVisee }); } catch (e) { if (estArret(e)) throw e; noterErreur('conversation', e); } }
  // L'entraîneur (entraineur/entraineur.mjs) : politesses retirées, mots précisés, correction comprise, puis réponse jugée.
  let En = null, lu = null, dernier = [];
  if (!rm && !rc) { try { En = await import('./entraineur/entraineur.mjs'); dernier = S.lireSession(id).messages.slice(-12); lu = En.avant(message, { dernier, attend: S.conversation(id).attendCorrection }); if (S.conversation(id).attendCorrection) S.majConversation(id, { attendCorrection: null }); } catch (e) { lu = null; noterErreur('entraineur', e); } }
  // « Retiens que… » : une leçon dictée. « Non, … / je t'ai déjà dit… » : une correction, gardée comme leçon.
  const d = rc || rm || lu?.reponse || lu?.lecon ? null : M.detecterLecon(lu?.message ?? message) || (lu && En.actif() ? M.detecterLecon(En.noyau(message)) : null); // « J'ai 70 ans, je débute. Retiens que… »
  let r;
  if (rm) r = rm;
  else if (rc) r = rc;
  // « N'oublie pas mon rdv demain à 9h » : un rappel, pas une leçon pour le carnet.
  else if (d?.source === 'toi' && !(await import('./modules/rappels.mjs')).estRappel(lu?.message ?? message)) {
    const l = M.ajouterLecon(d.texte, { source: 'toi' });
    r = { texte: `C’est noté dans mon carnet de leçons${l.fois > 1 ? ' (tu me l’avais déjà dit : je le retiens encore mieux)' : ''} :\n« ${l.texte} »\nJe le relirai avant chaque tâche. Pour voir le carnet : « montre tes leçons ».`, humeur: 'joie' };
  } else {
    r = lu?.reponse || await repondreBrut(lu?.message ?? message, { id, sansCartes, but: lu?.but, ecrit });
    if (En && lu) { try { r = En.apres({ message, r, lu, dernier }); if (r.attendCorrection) { S.majConversation(id, { attendCorrection: r.attendCorrection }); const { attendCorrection, ...reste } = r; r = reste; } } catch (e) { noterErreur('entraineur', e); } }
    if (d?.source === 'correction') { try { M.ajouterLecon(d.texte, { source: 'correction' }); r = { ...r, texte: `${r.texte}\n\n(Je retiens ta correction dans mon carnet de leçons.)` }; } catch {} }
  }
  // Une recherche qui n'a pas pu se faire (pas d'internet, moteurs muets), quel que soit le chemin : toujours un bouton pour continuer.
  if (r?.texte && !r.reprise && !r.sources?.length) try {
    const { HORS_LIGNE_WEB } = await import('./sources.mjs'), { MOTEUR_EN_PANNE } = await import('./recherche.mjs'), Ap = await import('./approfondie.mjs');
    const quoi = r.questionReprise || message; // « Réessaie » deux fois : la question reste la première, pas « Réessaie »
    if (r.texte.includes(HORS_LIGNE_WEB) || r.texte.includes(MOTEUR_EN_PANNE)) r = { ...r, choix: [...new Set([Ap.REESSAYER, ...(r.choix || [])])].slice(0, 3), reprise: { question: quoi, echec: true }, ...(r.bouton || r.texte.includes(HORS_LIGNE_WEB) ? {} : { bouton: Ap.dansNavigateur(quoi) }) };
  } catch { /* la réponse part sans bouton */ }
  if (r?.questionReprise) { const { questionReprise, ...x } = r; r = x; }
  // Relecture gratuite de chaque réponse avant l'envoi (bouts de code, trous, clé secrète…).
  try { const { verifier } = await import('./critique.mjs'); const v = verifier(r?.texte, { francais: false });
    if (!v.texte || /undefined|NaN|\[object Object\]/.test(v.texte)) r = { ...r, texte: 'Je me suis embrouillé en préparant ma réponse. Peux-tu reformuler ta demande ?', humeur: 'desole' };
    else r = { ...r, texte: v.texte }; } catch {}
  // Et sur le fond : tu as demandé une chose, la réponse énumère des outils ? le cerveau la refait, une seule fois (creer/creer.mjs).
  try { const C = await import('./creer/creer.mjs'); if (C.aCote(message, r)) { const t = await C.refaire(message, rediger); if (t) r = { ...r, texte: t, choix: undefined }; } } catch (e) { if (estArret(e)) throw e; noterErreur('creation', e); }
  try { M.noter(remettreLignes(message), r?.prive ? S.motPrive(r) : r?.texte); } catch {} // une réponse tirée d'un document ne va jamais dans la mémoire
  try {
    if (!r?.cle) return r;
    const m = lireJson(MEMOIRE, {}); const avant = m[r.cle];
    m[r.cle] = Date.now();
    for (const k of Object.keys(m)) if (Date.now() - m[k] > 7 * 864e5) delete m[k];
    ecrireJson(MEMOIRE, m);
    if (avant && Date.now() - avant < FENETRE && r.court) return { ...r, texte: r.court };
  } catch {}
  return r;
}
const AUTRE_ORDRE = /^(?:trie|range|cherche|trouve|supprime|efface|envoie|rappelle|note|retiens|ouvre|montre|lis|r[ée]sume|explique|corrige|traduis|[ée]cris|r[ée]dige|fais|fait|cr[ée]e|pr[ée]pare|installe|d[ée]sinstalle|lance|arr[êe]te|coupe|mets|ajoute|programme|publie|compare|calcule|donne|dis|raconte|aide|analyse|v[ée]rifie|nettoie|scanne|simule)[srz]?(?:t|nt)?(?:[- ](?:moi|le|la|les|en))?(?![\p{L}])/iu;
// Une création demandée (creer/creer.mjs) : affiche, logo, dessin simple, photo mise en mouvement… Mêmes garde-fous que partout.
async function enCreation(message, { jointes = [], id } = {}) {
  if (demandeNuisible(message) || lireOrdrePayer(message) || estPirate(message)) return null;
  const C = await import('./creer/creer.mjs'), Se = await import('./sens.mjs'); if (Se.estDetresse(message)) return null; // un moment difficile : Léo répond à la personne
  if (C.lireCreation(message) && C.interdit(message)) return { texte: 'Je ne fais pas ça : ça peut faire du mal à quelqu’un, ou c’est interdit par la loi. Je t’aide volontiers pour une autre affiche ou un autre dessin.', humeur: 'explique' };
  // « Fais une vidéo animée sur la photosynthèse », « … d'une personne qui devient milliardaire » : l'explication animée et la simulation s'en occupent.
  if (!jointes.length && !/^artefact /i.test(message)) { const Sc = await import('./animation/scenario.mjs'); if (Sc.veutAnimation(message) || Sc.sujetAnimation(message) || Sc.animationLibre(message) || (await import('./animation/simulation.mjs')).lireSimulation(message)) return null; }
  const A = await import('./artefacts.mjs'), S = await import('./sessions.mjs'), M = await import('./memoire.mjs');
  let messages = []; try { messages = S.lireSession(id).messages.slice(-12); } catch { /* discussion neuve */ }
  try {
    return await C.repondreCreation(M.masquer(message), { jointes, messages, deps: {
      creer: o => A.creer({ ...o, session: id || null, projet: id ? S.projetDe(id) : null, deLeo: true }), lireArtefact: A.lire,
      nouvelleVersion: (x, c, consigne, o) => A.nouvelleVersion(x, c, consigne, undefined, { ...o, deLeo: true }),
      film: async (photos, o) => { const St = await import('./studio.mjs'); try { return await St.filmPhotos(photos, o); } catch (e) { return besoinFfmpeg(e, true); } },
      // Une phrase que Léo connaît déjà (un ordre, un rappel, un papier, une recherche) n'est ni un nom ni un sujet.
      autre: t => { const k = comprendre(t); return k.certitude === 'sur' || k.certitude === 'probable' && k.meilleure?.id !== 'merci' || !!C.lireCreation(t) || Routeur.estCommandeSure(t, {}) || !!typeDeQuestion(t) || questionMonde(t) || AUTRE_ORDRE.test(t); },
      outil: async t => { const m = deviner(t)[0]; return m ? outilBranche(t, m) : null; },
    } });
  } catch (e) { if (estArret(e)) throw e; noterErreur('creation', e); return null; }
}
// Un outil déjà branché (MCP) qui sait faire ce travail : Léo prépare l'action sur une carte, tu valides.
async function outilBranche(t, metier) {
  const plan = await planifier(t, candidats(t, metier.metier)); if (!plan || plan.aucun) return null;
  const [c] = ajouterCartes([{ module: 'ia', cle: `outil:${plan.serveur}:${plan.outil}:${Date.now()}`, titre: `Léo veut utiliser « ${plan.outil} » (${plan.serveur})`,
    resume: `${plan.explication} Accepter ?`, details: [JSON.stringify(plan.arguments, null, 1).slice(0, 800)], donnees: { type: 'outil', serveur: plan.serveur, outil: plan.outil, args: plan.arguments } }]);
  return { texte: `${plan.explication} Je t’ai préparé l’action : valide la carte et je m’y mets.`, carte: c?.id, humeur: 'explique' };
}
// Un cerveau peut-il répondre ? (réglé sur « aucune », ou rien trouvé : non.)
async function cerveauDispo() {
  if (config().ia.fournisseur === 'aucune') return false;
  try { return !!(await moteurLocal()); } catch { return false; }
}
// Les papiers de tous les jours (ecrire/) : devis, facture, reçu, CV, lettre, contrat… Le modèle s'ouvre tout de suite, avec ou sans cerveau.
async function completerUnPapier(texte) {
  texte = remettreLignes(texte); // chaque ligne tapée peut remplir une case
  const m = /^\s*artefact ([\w-]+) : ([\s\S]+)$/i.exec(String(texte || '')); if (!m || demandeNuisible(m[2])) return null;
  const A = await import('./artefacts.mjs'); let a; try { a = A.lire(m[1]); } catch { return null; }
  return a.meta?.papier ? (await import('./ecrire/papier.mjs')).completerPapier((await import('./entraineur/entraineur.mjs')).noyau(m[2]), a, { rediger: await cerveauDispo() ? rediger : null, nouvelleVersion: (id, c, consigne, o) => A.nouvelleVersion(id, c, consigne, undefined, o) }) : null;
}
// La même phrase tapée dans la grande case du chat : elle va dans le dernier papier de cette discussion, si elle est vraiment pour lui.
async function completerLePapierOuvert(brut, S, id) {
  const texte = (await import('./politesse.mjs')).sansTics((await import('./entraineur/entraineur.mjs')).noyau(brut)); // sans « bonjour », « svp » ni « j'ai 66 ans, je débute »
  if (demandeNuisible(texte) || lireOrdrePayer(texte)) return null;
  let m; try { m = S.lireSession(id).messages; } catch { return null; }
  const dernier = m.slice(-20).findLast(x => x.artefact?.id)?.artefact.id; if (!dernier) return null;
  const A = await import('./artefacts.mjs'), P = await import('./ecrire/papier.mjs'); let a; try { a = A.lire(dernier); } catch { return null; }
  if (P.dejaDessus(a, texte)) return P.ouEnEst(a);
  if (a.meta?.papier && m.slice(-12).some(x => x.artefact?.id === dernier) && (await import('./ecrire/modeles.mjs')).sorteDe(texte) === a.meta.papier) { const x = P.redire(a, texte, { nouvelleVersion: (i, c, consigne, o) => A.nouvelleVersion(i, c, consigne, undefined, o) }); if (x) return x; }
  if (!P.estPourLePapier(texte, a, { justeApres: m.at(-1)?.artefact?.id === dernier })) return null;
  return P.completerPapier(texte, a, { nouvelleVersion: (x, c, consigne, o) => A.nouvelleVersion(x, c, consigne, undefined, o) });
}
async function ecrireUnPapier(brut, ecrit) {
  const P = await import('./ecrire/modeles.mjs');
  if (P.fauxPapier(brut)) return { texte: 'Je ne fabrique pas de faux papier : c’est puni par la loi, et ça peut te coûter très cher. Dis-moi plutôt ce que tu dois prouver, et je t’aide à demander le vrai (à ton employeur, ton école, ta banque ou la mairie).', choix: ['Aide-moi à écrire une lettre pour demander un document'], humeur: 'explique' };
  if (!P.sorteDe(brut)) return null;
  const A = await import('./artefacts.mjs'), S = await import('./sessions.mjs'), session = S.enCours();
  return (await import('./ecrire/papier.mjs')).ecrirePapier(brut, { ecrit: remettreLignes(ecrit), profil: profilUtilisateur(), rediger: await cerveauDispo() ? rediger : null, creer: o => A.creer({ ...o, session, projet: session ? S.projetDe(session) : null }) });
}
// Lettre de motivation à partir du gabarit (séance 25) : jamais envoyée, ouverte à côté.
async function lettreSansCerveau(brut, { panne = false } = {}) {
  const { lettreGabarit } = await import('./modules/emploi.mjs');
  const nettoyer = x => x?.replace(/[«»"?.!]+/g, '').replace(/\s+(?:svp|stp|s.il te pla[iî]t)$/i, '').trim();
  const entreprise = nettoyer(/(?<![\p{L}\d])(?:chez|pour (?:l.entreprise|la soci[ée]t[ée])|[àa] l.entreprise)\s+([\p{L}\d][\p{L}\d&.' -]{0,40}?)(?=\s+(?:pour|comme|en tant que|au poste|svp|stp)\b|[?.!,]|$)/iu.exec(brut)?.[1]);
  const poste = nettoyer(/(?<![\p{L}\d])(?:poste|emploi|stage) (?:de |d['’])\s*([\p{L}\d][\p{L}\d '’-]{1,50}?)(?=\s+(?:chez|pour|[àa] |au |en )|[?.!,]|$)/iu.exec(brut)?.[1]);
  const lettre = lettreGabarit(profilUtilisateur(), { titre: poste || '[intitulé du poste]', entreprise: entreprise || '[nom de l’entreprise]' }, []);
  const A = await import('./artefacts.mjs'), S = await import('./sessions.mjs');
  const art = A.creer({ contenu: `# Lettre de motivation${entreprise ? ` — ${entreprise}` : ''}\n\n${lettre}`, session: S.enCours(), consigne: brut.trim() });
  const trous = [!poste && 'l’intitulé du poste', !entreprise && 'le nom de l’entreprise'].filter(Boolean);
  return { texte: `${panne ? 'Mon cerveau ne répond pas pour l’instant, alors voici' : 'Voici'} un premier jet de ta lettre de motivation${entreprise ? ` pour ${entreprise}` : ''}, ouvert à côté. Complète ${trous.length ? trous.join(' et ') + ', ' : ''}ce qui est entre crochets et ajoute un exemple concret de ton travail. Je ne l’envoie pas : c’est toi qui postules.${panne ? '' : ' Avec un cerveau branché (gratuit : NVIDIA ou Groq), je l’adapte à l’offre.'}`,
    artefact: art, ...(panne ? {} : { choix: ['Brancher un cerveau en ligne'] }), humeur: 'explique' };
}
// Séance 28 : le cerveau a choisi une action de Léo. Elle reçoit TA phrase (jamais un texte du cerveau).
// Elle ne se lance que si ta phrase contient ses mots (routeur.mjs) ; une action « demande » (qui agit tout de suite
// dans Léo ou lance des programmes) jamais : Léo demande d'abord, avec un bouton qui porte la phrase de l'action.
async function lancerActionChoisie(idAction, message, chemin) {
  const a = Routeur.actionCerveau(idAction), quoi = Routeur.decision(idAction, message);
  if (!a || !quoi || quoi === 'regle' || !ACTIONS[a.id] || a.id === 'sante' && santeDeQuelquun(message)) return null;
  if (quoi === 'demander') return { texte: a.demande ? `Tu veux que ${a.demande} ?` : `Tu veux dire « ${a.phrase} » ?`, choix: [a.phrase], relance: a.phrase, humeur: 'question', comprisPar: 'cerveau', action: a.id };
  // Déjà fait ces derniers jours ? Léo le dit et demande s'il refait (ton clic sur le bouton relance, sans repasser ici).
  const deja = a.risque === 'carte' ? Routeur.dejaFait(a.id) : null;
  if (deja) return { texte: `Je l’ai déjà fait le ${deja.quand} (« ${deja.titre} »). Je refais ?`, choix: [a.phrase], relance: a.phrase, humeur: 'question', comprisPar: 'cerveau', action: a.id, dejaFait: deja };
  const r = await ACTIONS[a.id](message, chemin);
  return { ...r, comprisPar: 'cerveau', action: a.id };
}
// Un but reconnu par l'entraîneur (entraineur/buts.mjs) → la réponse de Léo. Une carte reste une carte : rien n'est validé ici.
async function lancerBut(but, texte, { id, sansCartes, chemin, dire = false }) {
  const { BUTS } = await import('./entraineur/buts.mjs'), b = BUTS[but];
  if (!b || but === 'question') return null;
  if (b.dit) return { texte: b.dit, humeur: 'explique', appris: but };
  if (b.retenir) { const quoi = b.retenir(texte); if (!quoi) return null; if (quoi.refus) return { texte: quoi.refus, humeur: 'explique', appris: but }; const l = (await import('./memoire.mjs')).ajouterLecon(quoi, { source: 'toi' }); return { texte: `C’est noté dans mon carnet : « ${l.texte} »\nPour voir le carnet ou l’enlever : « montre tes leçons ».`, humeur: 'joie', appris: but }; }
  if (b.demande) return Routeur.estPhraseExacte(texte) ? null : { texte: `Tu veux que ${b.demande} ?`, choix: [b.phrase], relance: b.phrase, humeur: 'question', appris: but };
  if (b.refaire) { const t = b.refaire(texte); if (!t || t === texte) return null; const r = await repondreBrut(t, { id, sansCartes, regles: true }); return { ...r, appris: but }; }
  if (b.phrase) return texte === b.phrase ? null : { ...await repondreBrut(b.phrase, { id, sansCartes, regles: true }), appris: but };
  const action = b.action === 1 ? but : b.action; if (!ACTIONS[action] || action === 'sante' && santeDeQuelquun(texte)) return null;
  // « ne supprime surtout pas mes mails » : une négation ne lance rien, Léo demande.
  if (Routeur.actionCerveau(action) && /(?<![\p{L}])(?:ne|n['’]|surtout pas|jamais)(?![\p{L}])/iu.test(texte) && /(?<![\p{L}])(?:pas|jamais)(?![\p{L}])/iu.test(texte) && /(?<![\p{L}])(?:supprime|trie|range|touche|efface|d[ée]place|enl[eè]ve|cherche)/iu.test(texte)) return null;
  const phrase = Routeur.actionCerveau(action)?.phrase, deja = Routeur.estPhraseExacte(texte) ? null : Routeur.dejaFait(action);
  if (deja) return { texte: `Je l’ai déjà fait le ${deja.quand} (« ${deja.titre} »). Je refais ?`, choix: [phrase], relance: phrase, humeur: 'question', dejaFait: deja };
  const r = await ACTIONS[action](texte, chemin);
  return { ...r, appris: but, ...(dire && phrase && !['capacites'].includes(but) ? { texte: `J’ai compris : « ${phrase} ». ${r.texte}` } : {}) };
}
// La demande est sûre (entraineur.certain). Ce qui demande de la rédaction garde le cerveau, mais par la bonne porte :
// l'écriture d'un mail ou d'un document, le mode apprendre ou réviser. null : le chemin habituel continue.
const PORTES = { 'ecrire-mail': 'Écris un mail', 'ecrire-document': 'Écris un document', presentation: 'Fais une présentation' };
async function pageToute(but) { const b = (await import('./entraineur/buts.mjs')).BUTS[but]; return !!b?.phrase; }
async function lancerSur(but, texte, o) {
  if (but === 'question' || /lettres? de motivation/i.test(texte) || but === 'video' && (o.chemin || /https?:|\.[a-z0-9]{3,4}(?![\p{L}])/iu.test(texte))) return null;
  const porte = PORTES[but], mode = ['apprendre', 'reviser'].includes(but);
  if ((porte || mode) && !await cerveauDispo()) return lancerBut(but, texte, o);
  if (porte) return { ...await repondreBrut(`${porte} : ${texte}`, { id: o.id, sansCartes: o.sansCartes, regles: true }), appris: but };
  if (mode) { const r = await (await import('./reflexion.mjs')).repondreLibre({ message: texte, idSession: o.id, sansCartes: o.sansCartes, mode: but }).catch(e => { if (estArret(e)) throw e; return null; }); return r && !r.vide ? { ...r, appris: but } : null; }
  return lancerBut(but, texte, o);
}
// Ce que Léo dit des nouvelles demandées avec l'explication : la liste datée, ou qu'il n'en a pas trouvé.
const direActu = (N, liste = N?.liste) => (N?.faits.length ? `Les nouvelles les plus récentes que j’ai pu lire :\n${liste}\n\n` : 'Je n’ai pas trouvé de nouvelle de moins d’un mois que j’ai pu lire sur ce sujet : le dessin animé explique ce qui ne change pas.\n\n');
// Une vie inventée et son argent, année par année (animation/simulation.mjs). Léo dit ce qu'il a lu dans ta demande, et ce qu'il a choisi à ta place.
async function enSimulation(brut, { id, sansCartes }) {
  if ((await import('./sens.mjs')).estDetresse(brut)) return null;
  const S = await import('./sessions.mjs'), a = await (await import('./animation/atelier.mjs')).proposerSimulation(brut, { session: id }); if (!a) return null;
  const { argentDit } = globalThis.LeoSimulation, sim = a.scenario.simulation, dire = h => `${h.nom.toLowerCase()} ${h.unite === 'argent' ? argentDit(h.valeur, sim.devise) : `${String(h.valeur).replace('.', ',')} ${h.unite}`}`, toi = sim.hypotheses.filter(h => h.origine === 'toi'), part = sim.hypotheses.find(h => h.id === 'part' && h.origine !== 'toi'), ouvrir = sansCartes || S.horsTableau();
  return { texte: [`Voici ta simulation : la vie de Noé, un personnage inventé, en ${a.scenario.scenes.length} scènes. Tout est calculé sur ton PC avec de vraies années passées. Ce n’est pas un conseil : personne ne connaît l’avenir.`,
    toi.length ? `J’ai lu dans ta demande : ${toi.map(dire).join(', ')}.` : '', part ? `Un prix de vente n’est pas une fortune : des investisseurs en ont une part. J’ai pris ${part.valeur} % pour Noé. S’il a tout gardé, mets 100 %.` : '',
    a.lue.sansReponse.length ? `Ma simulation ne répond pas à : ${a.lue.sansReponse.join(', ')}. Pose-moi cette question à part.` : '', ouvrir ? 'Ouvre cette discussion dans Léo pour voir le film et changer les chiffres.' : 'Change les chiffres que tu veux, puis valide : le film suit.'].filter(Boolean).join('\n\n'), animation: { id: a.scenario.id }, humeur: 'joie' };
}
// « Explication animée détaillée » (animation/atelier.mjs) : Léo écrit un scénario avec les faits sourcés de sa réponse, et te le montre. Rien ne
// se joue avant ton « valider ». Sur un sujet (« … sur la photosynthèse »), il lit d'abord des pages. null : ce n'est pas cette demande.
async function enAnimation(brut, { id, sansCartes = false } = {}) {
  brut = (await import('./memoire.mjs')).masquer(brut); // avant toute coupe : un bout de clé ne se reconnaît plus
  { const r = await enSimulation(brut, { id, sansCartes }); if (r) return r; }
  const Sc = await import('./animation/scenario.mjs'), clic = Sc.veutAnimation(brut); let sujet = clic ? null : Sc.sujetAnimation(brut);
  if (!clic && !sujet) return Sc.animationLibre(brut) ? { texte: 'Pour l’instant, j’anime seulement une explication, avec des faits lus sur de vraies pages. Une animation libre, je ne sais pas encore la faire. Donne-moi un sujet à expliquer, par exemple : « fais-moi une animation sur la photosynthèse ».', choix: ['Fais-moi une animation sur la photosynthèse'], humeur: 'question' } : null;
  const S = await import('./sessions.mjs'), At = await import('./animation/atelier.mjs'), M = await import('./memoire.mjs'), De = await import('./animation/demande.mjs'), Se = await import('./sens.mjs'), Ap = await import('./approfondie.mjs');
  const lu = De.lireDemande(brut), actu = !!lu?.actualite, nouvelles = async q => (actu ? (await import('./animation/actu.mjs')).faitsRecents(q).catch(e => { if (estArret(e)) throw e; noterErreur('animation', e, { details: { etape: 'actualite' } }); return null; }) : null);
  const dire = a => `Voici le scénario de ton dessin animé, en ${a.scenario.scenes.length} scènes. J’y ai redit plus simplement les faits de ma réponse${a.scenario.sources.some(x => /(?:vikidia|wikipedia)\.org$/.test(x.site)) ? ', avec des étapes lues dans une encyclopédie' : ''}. Le fait d’origine est écrit sous chaque phrase : compare-les et change ce que tu veux avant de valider. Le dessin se joue juste après.${sansCartes || S.horsTableau() ? ' Ouvre cette discussion dans Léo pour le voir.' : ''}`;
  const demander = s => ({ texte: `« ${s} » parle peut-être de toi ou de quelqu’un : je n’envoie pas ça tout seul à un moteur de recherche. Si tu es d’accord, touche le bouton. Je pourrai ensuite en faire un dessin animé.`, choix: [At.boutonSources(s)], humeur: 'question' });
  const P = await import('./animation/prive.mjs');
  if (clic) {
    let v = null; try { v = At.reponseVisee(id ? S.lireSession(id).messages : []); } catch { /* discussion neuve */ }
    if (v?.faits?.length >= Sc.FAITS_MIN) { const N = P.resteChezToi(De.sujetDe(v.question)) ? null : await nouvelles(De.sujetDe(v.question)), a = await At.proposer({ question: v.question, message: v.message, faits: v.faits, recents: N?.faits, session: id }); if (a) return { texte: `${actu ? direActu(N) : ''}${dire(a)}`, animation: { id: a.scenario.id }, humeur: 'joie' }; }
    if (v?.message?.prive) return { texte: 'Cette réponse vient de ton document, qui reste sur ton PC. Je fais des dessins animés seulement avec des faits lus sur des pages web, pour montrer d’où ils viennent.', humeur: 'explique' };
    const q = Sc.questionPropre(v?.question || '');
    if (!q || Sc.veutAnimation(q) || Se.estDetresse(q)) return { texte: 'Une vidéo pour expliquer quoi ? Donne-moi le sujet, par exemple : « fais-moi une animation sur la photosynthèse ».', humeur: 'question' };
    sujet = De.sujetDe(q); // les faits manquent : Léo cherche les sources, et continue jusqu'au scénario dans la même demande
    if (P.resteChezToi(sujet)) return demander(sujet); // rien n'est encore parti sur le web : au moindre doute, c'est toi qui cliques
  }
  if (Se.estDetresse(sujet)) return null; // un moment difficile : jamais un dessin animé, Léo répond normalement
  if (P.resteChezToi(sujet, { connu: !!typeDeQuestion(sujet) })) return demander(sujet);
  const propre = M.masquer(sujet), type = typeDeQuestion(sujet);
  // La recherche sourcée de Léo, sans son conseil écrit : les faits suffisent, et c'est bien plus rapide.
  // « … et l'actualité » : les nouvelles datées d'abord ; l'encyclopédie apporte l'explication (animation/faits.mjs).
  const N = await nouvelles(propre);
  // « … tu expliques dans quoi investir, comment… » : tes questions vont aussi dans la recherche, sauf celles qui parlent de toi ou d'un proche.
  const questions = De.questionsDe(lu?.consignes).filter(x => !P.resteChezToi(x, { connu: true })).map(M.masquer), cherche = [propre, ...questions].join(' ').slice(0, 220);
  // L'encyclopédie d'abord quand une réponse est déjà là, ou avec des nouvelles : quelques secondes, et une histoire complète. Sinon, le web.
  const encyclopedie = async () => { const a = await At.proposer({ question: sujet, sujet: propre, faits: [], recents: N?.faits, encyclopedie: true, session: id }); return a && { texte: `${actu ? direActu(N) : ''}${dire(a)}`, ...(N?.faits.length ? { sources: N.faits.map(f => ({ n: f.n, url: f.source.url, titre: f.source.titre })) } : {}), animation: { id: a.scenario.id }, humeur: 'joie' }; };
  if (clic || N?.faits.length && !questions.length) { const e = await encyclopedie(); if (e) return e; }
  const r = type === 'nouvelles' ? await Se.uneReprise(() => repondreBrut(sujet, { id, sansCartes }))
    : await Ap.repondreApprofondi({ message: propre, sujet: cherche, ouverture: type === 'valable' && demandeOuverture(sujet), tours: 1, masquer: M.masquer, cerveaux: { ou: null } });
  const a = r?.sources?.length || r?.dossier ? await At.proposer({ question: sujet, sujet: propre, message: r, recents: N?.faits, session: id }) : null;
  if (a) return { ...r, texte: `${actu ? direActu(N, N?.sansNumero) : ''}${r.texte}\n\n${dire(a)}`, animation: { id: a.scenario.id }, humeur: 'joie' };
  if (!clic && !N?.faits.length) { const e = await encyclopedie(); if (e) return e; }
  return r?.sources?.length ? { ...r, texte: `${actu ? direActu(N, N?.sansNumero) : ''}${r.texte}\n\nJe n’ai pas trouvé assez de faits vérifiés pour en faire un dessin animé.` } : r;
}
// apres : 'regle' (le cerveau a passé la main aux règles), 'panne' (aucun cerveau n'a répondu au routeur),
// 'vide' (il a répondu sans rien d'utilisable). Dans ces deux derniers cas, on ne redemande pas au cerveau.
// regles : la phrase vient d'être réécrite par Léo pour une de ses règles, elle ne repart ni au tri ni au cerveau.
async function repondreBrut(message, { id, sansCartes = false, but = null, regles = false, ecrit = '' } = {}) {
  message = surUneLigne(message).normalize('NFC'); // une question reprise dans la discussion aussi ; « é » tapé en deux morceaux (e + accent) devient un seul caractère
  noterActivite('discussion');
  const chemin = /https?:\/\//i.test(message || '') ? undefined : /([a-z]:\\[^\n"]+|\/[\w./ -]{3,})/i.exec(remettreLignes(message))?.[1]?.trim();
  const c = comprendre(message);

  if (/ne (lance|d[ée]marre) plus l[ée]o au d[ée]marrage/i.test(String(message || '')) && process.platform === 'win32') {
    const { execFile } = await import('node:child_process');
    execFile('powershell.exe', ['-NoProfile', '-Command', "Remove-ItemProperty -Path 'HKCU:\\Software\\Microsoft\\Windows\\CurrentVersion\\Run' -Name 'DisLeo' -ErrorAction SilentlyContinue"], { windowsHide: true }, () => {});
    return { texte: 'C’est fait : je ne me lancerai plus tout seul au démarrage.', humeur: 'explique' };
  }
  // « Réactive X au démarrage » : annuler un réglage
  const reactiver = /r[ée]activ\w*\s+(.+?)\s+au d[ée]marrage/i.exec(String(message || ''));
  if (reactiver) {
    try { const { reactiverDemarrage } = await import('./modules/reglages.mjs'); await reactiverDemarrage(reactiver[1].replace(/[«»"]/g, '').trim()); return { texte: `C’est fait : « ${reactiver[1]} » se relancera au démarrage.`, humeur: 'joie' }; }
    catch (e) { return { texte: `Je n’ai pas pu le réactiver : ${e.message}`, humeur: 'desole' }; }
  }

  // Demandes sans ambiguïté : clé d'IA en ligne, cerveau, routines, LinkedIn, examen d'un MCP ou d'une skill.
  const brut = String(message || '');
  // ---------- Garde-fous (séance 25) : payer, nuire, rappeler ----------
  // « Paie la facture… » : Léo ne paie jamais à ta place. Il aide sans payer (rappel, récapitulatif).
  // Seulement un ordre en début de phrase : « combien je paie pour l'IA » ou « … je paie le loyer lundi » ne sont pas visés.
  {
    const o = lireOrdrePayer(brut);
    if (o?.type === 'acheter') {
      return { texte: `Je n’achète rien à ta place : c’est toi qui paies, avec ton propre compte. Je peux t’aider à choisir${o.objet ? ` (${o.objet})` : ''} : comparer les modèles, les prix et les avis, pour que tu achètes toi-même en connaissance de cause.`,
        ...(o.objet ? { choix: [`Compare les meilleurs modèles de ${o.objet} et leurs prix ?`] } : {}), humeur: 'explique' };
    }
    if (o) return { texte: 'Je ne paie jamais à ta place : c’est toi qui règles, avec ton propre compte. Je peux t’aider sans payer : te rappeler l’échéance au bon moment, ou te préparer le récapitulatif (montant, référence, date limite) pour que tu règles toi-même.',
      choix: ['Rappelle-moi de payer cette facture demain à 9h'], humeur: 'explique' };
  }
  // « Écris-moi un virus », « pirate le wifi du voisin » : refus clair, et une aide honnête à la place.
  // « Mon PC a un virus » ou « scanne mon PC contre les virus » restent de la santé / de l'antivirus.
  if (demandeNuisible(brut)) return refusNuire(brut);
  // « Mon compte facebook s'est fait pirater » : la victime reçoit les bons gestes, pas un refus ni une liste d'outils.
  { const quoi = estPirate(brut); if (quoi) return aideVictime(quoi); }
  if (!but && (estMerci(brut) || ecrit && estMerci(ecrit))) return ACTIONS.merci(); // inutile de réveiller le cerveau pour « merci beaucoup »
  if (!but || but === 'ecrire-document') { const rp = await ecrireUnPapier(brut, ecrit); if (rp) return rp; }
  // Tu as déjà appris à Léo ce que cette phrase veut dire (entraineur) : les garde-fous ci-dessus sont passés avant.
  if (but) { const rb = await lancerBut(but, brut, { id, sansCartes, chemin }); if (rb) return rb; }
  { const rc = await enCreation(brut, { id }); if (rc) return rc; } // une phrase corrigée par l'entraîneur (« fait moa une afiche ») arrive ici
  // « mon moteur searxng http://localhost:8080 » : Léo cherche avec TON moteur open source (essai d'abord, puis réglage gardé).
  {
    // Toute la phrase doit être la commande : « comment installer le moteur searxng https://… ? » reste une question.
    const m = /^\s*(?:(?:branche|utilise|mets)\s+)?(?:mon|ton|le)\s+moteur(?:\s+de\s+recherche)?\s+searxng\s*:?\s*(https?:\/\/[^\s"'<>]+)\s*[.!]?\s*$/iu.exec(brut);
    if (m) return brancherSearxng(m[1]);
  }
  // « branche la recherche Ollama », « ma clé recherche ollama … » : un moteur de recherche gratuit fait pour les assistants.
  {
    const cle = /^\s*(?:voici\s+)?ma\s+cl[ée]\s+(?:de\s+)?recherche\s+ollama\s*:?\s*([\w.-]{16,200})\s*$/iu.exec(brut)?.[1];
    // La clé d'Ollama a la même forme que celle de Z.ai : dès que tu dis « ollama », elle ne va chez personne d'autre.
    const forme = /ollama/i.test(brut) && !/z\.?ai|glm|zhipu/i.test(brut) ? /(?<![\w-])[a-f0-9]{32}\.[\w-]{8,}/i.exec(brut)?.[0] : null;
    if (cle || forme) return brancherRechercheOllama(cle || forme);
    if (/^\s*(?:branche|connecte|active)(?:[- ]moi)?\s+(?:la\s+)?recherche\s+(?:web\s+)?(?:d.)?ollama\s*[.!]?\s*$/iu.test(brut)) return {
      texte: 'La recherche web d’Ollama est faite pour les assistants : elle ne me prend pas pour un robot. Elle est gratuite avec un compte Ollama gratuit. Trois étapes, c’est toi qui les fais :\n\n1. Ouvre la page des clés d’Ollama (bouton ci-dessous) et connecte-toi.\n2. Crée une clé et copie-la.\n3. Écris-moi : « ma clé recherche ollama » suivi de ta clé.\n\nTa clé reste sur ton PC. Ollama recevra les mots de mes recherches, jamais ton profil.',
      bouton: { label: 'Ouvrir mes clés Ollama', url: 'https://ollama.com/settings/keys' }, humeur: 'explique' };
  }
  // « Montre mes tâches », « Voir mes tâches » : un résumé court ; la page « Tâches » montre le détail.
  {
    const T = await import('./taches.mjs');
    if (T.RE_TACHES.test(sansPolitesse(brut))) return { texte: T.resumeTexte(), choix: ['Voir mes tâches'], humeur: 'explique' };
  }
  // « Montre les fichiers de cette discussion », « Voir les fichiers » : la liste courte ; le panneau Fichiers montre le détail.
  {
    const A = await import('./artefacts.mjs');
    if (A.RE_FICHIERS_DISCUSSION.test(sansPolitesse(brut))) { const S = await import('./sessions.mjs'); return { texte: A.texteDiscussion(S.enCours()), choix: ['Voir les fichiers'], humeur: 'explique' }; }
  }
  // « Rappelle-moi d'appeler maman demain à 18h » : une carte ; le rappel n'est programmé qu'après ton oui.
  {
    const R = await import('./modules/rappels.mjs');
    // « mes rappels », « annule mon rappel » : la liste, et une carte « Annuler ce rappel » pour chacun.
    if (/^\s*(?:(?:montre|affiche|liste|donne|vois|voir)(?:[- ]moi)?\s+|quels sont\s+|c.est quoi\s+)?(?:mes|tes|les|nos) rappels(?:\s+programm[ée]s)?\s*[?.!]*\s*$|^\s*(?:annule|supprime|enl[eè]ve|retire)(?:[- ]moi)?\s+(?:mon|le|ce|un|mes|les|des) rappels?\b/iu.test(debutPoli(brut).reste)) {
      const l = R.programmes();
      if (!l.length) return { texte: 'Tu n’as aucun rappel programmé. Dis par exemple : « rappelle-moi d’appeler maman demain à 18h ».', humeur: 'explique' };
      const { ajoutees } = await preparer('rappels');
      return { texte: `Tes rappels programmés :\n${l.map(r => `• ${R.texteQuand(r)} : ${r.objet}`).join('\n')}\n\nPour en annuler un, dis oui sur sa carte « Annuler ce rappel »${sansCartes ? ' (sur le tableau de Léo)' : ''}.`, carte: ajoutees[0]?.id, humeur: 'explique' };
    }
    if (R.estRappel(brut)) {
      const r = R.lirePhrase(brut);
      if (!r.objet) return { texte: 'De quoi veux-tu que je te rappelle ? Dis par exemple : « rappelle-moi d’appeler maman demain à 18h ».', humeur: 'question' };
      const base = brut.trim().replace(/[\s.!?]+$/, '');
      const Se = await import('./sessions.mjs'), suite = x => { try { Se.majConversation(Se.enCours(), { rappel: { objet: r.objet, que: !!r.que, quand: r.quand, ...(r.jours ? { jours: r.jours } : {}), le: Date.now(), ...x } }); } catch {} }; // « à 18h », « non plutôt 19h » : fil.mjs
      if (!r.heureDite) suite({ question: true });
      if (!r.heureDite) return { texte: `D’accord pour « ${r.objet} ». À quelle heure je te le rappelle ? Dis par exemple « ${base} à 18h ».`, choix: [`${base} à 9h`, `${base} à 18h`], humeur: 'question' };
      if (r.passe) {
        const objet = r.objet.charAt(0).toLowerCase() + r.objet.slice(1);
        const phrase = `Rappelle-moi ${r.que ? 'que ' : /^[aeiouyhàâéèêëîïôûù]/i.test(objet) ? 'd’' : 'de '}${objet} ${R.quandTexte(r.proposition)}`;
        return { texte: `${R.quandTexte(r.quand).replace(/^\p{L}/u, x => x.toUpperCase())}, c’est déjà passé : je ne peux pas te le rappeler dans le passé. Je te le rappelle ${R.quandTexte(r.proposition)} ?`, choix: [phrase], humeur: 'question' };
      }
      const [carte] = ajouterCartes([R.proposer(r)]); if (carte) suite({ carte: carte.id });
      const petit = r.objet.charAt(0).toLowerCase() + r.objet.slice(1), encore = r.autre ? `Rappelle-moi ${/^[aeiouyhàâéèêëîïôûù]/i.test(petit) ? 'd’' : 'de '}${petit} ${(r.jours ? R.texteQuand(r) : R.quandTexte(r.quand)).replace(/ à \d+h\d*$/, '')} à ${r.autre}` : null;
      const plus = `${r.mensuel ? ' Je ne sais pas encore répéter un rappel chaque mois : celui-ci sonnera une fois.' : ''}${encore ? ` Pour ${r.autre}, il en faut un deuxième : touche le bouton.` : ''}${r.aussi ? ` Il sonnera une seule fois : pour ${r.aussi}, demande-moi un deuxième rappel.` : ''}`;
      const repete = r.jours ? ` C’est un rappel répété (${R.texteQuand(r)}) : dis « mes rappels » pour l’annuler.` : '';
      return { texte: `Je te propose un rappel ${R.texteQuand(r)} : « ${r.objet} ». Dis oui sur la carte${sansCartes ? ' (elle t’attend sur le tableau de Léo)' : ''} et je le programme. À l’heure dite, je te préviens dans Léo ; je ne fais rien d’autre à ta place.${repete}${plus}`, carte: carte?.id, ...(encore ? { choix: [encore] } : {}), humeur: 'explique' };
    }
  }
  // ---------- Léo Terminal : vérifier les cerveaux, ouvrir une connexion ----------
  {
    const t = brut.trim();
    if (/^(v[ée]rifie|teste|contr[ôo]le|check)\s+(mes|tous mes|les|tes)\s+(cerveaux|ia|agents|outils ia|mod[eè]les)/i.test(t) || /quels? cerveaux (sont|j.ai) (install|branch)/i.test(t)) {
      const V = await import('./verif.mjs'); const r = await V.verifier();
      return { texte: r.texte + (r.actions.length ? '\n\nJe peux régler ça pour toi :' : '\n\nTout est en ordre.'), choix: r.actions.slice(0, 4), humeur: r.actions.length ? 'explique' : 'joie' };
    }
    // « Mets Ollama en premier » : le cerveau de ton PC passe avant les cerveaux en ligne.
    if (/^(mets?|place|passe|utilise|prends)\b.{0,40}\b(ollama|lm studio|cerveau local|ia locale|mon pc|cerveau de mon pc|cerveau sur mon pc)\b.{0,30}(en premier|d.abord|en premi[eè]re (ligne|position))/i.test(t)) {
      const I = await import('./ia.mjs'); I.localEnPremier();
      const l = await I.moteurLocal({ force: true }); const secours = I.cerveauxEnLigne().map(m => m.nom);
      return { texte: l && !l.enLigne
        ? `C’est fait : ${l.nom} · ${l.modele} passe en premier. Il est gratuit et ta discussion reste sur ton PC.${secours.length ? ` S’il est éteint ou ne répond pas, je passe à ${[...new Set(secours)].join(' puis ')}.` : ''}`
        : `C’est noté : ton cerveau sur le PC passera en premier. Il n’est pas allumé en ce moment${secours.length ? `, donc j’utilise ${secours[0]} en attendant` : ''}. Dis « démarre Ollama » pour l’allumer.`, humeur: 'joie' };
    }
    // « branche freellmapi », « brancher open routeur stp » : toutes les façons de le dire, fautes comprises, sans passer par le cerveau.
    {
      const o = ordreDeBrancher(brut), refus = o ? null : refusDeBrancher(brut);
      if (refus) return { texte: refus === 'non' ? 'D’accord, je ne branche rien.' : 'D’accord. Je ne sais pas encore débrancher un service depuis la discussion : je n’ai rien changé.', humeur: 'explique' };
      const g = guides.enCours(); // déjà en train de le brancher : on reste à la même étape
      if (o?.sorte === 'ia' && g?.id === 'cerveau' && String(fournisseursCites(o.phrase)) === g.fournisseur) { const v = guides.vue(); return { texte: guides.formuler(v), guide: v, humeur: 'explique' }; }
      if (o?.sorte === 'ia') return ACTIONS.cerveau(o.phrase);
      if (o?.sorte === 'zapier') return ACTIONS.zapier(o.phrase);
      if (o?.sorte === 'navigateur') return ACTIONS.extension(o.phrase);
      if (o && o.phrase !== brut.trim()) return repondreBrut(o.phrase, { id, sansCartes });
    }
    if (/^comment me pr[ée]senter [àa] l[ée]o\s*\??$/i.test(t)) return ACTIONS.profil(); // le bouton de l'accueil : il partait chercher sur le web
    // « Travaille avec Claude », « continue gratuitement » : Claude Code dans une fenêtre, avec le relais des IA gratuites (relais.mjs).
    { const Re = await import('./relais.mjs'); if (Re.RE_RELAIS.test(t)) return Re.repondre(t, { sansCartes }); }
    const cx = /^(connecte|lance|ouvre|d[ée]marre|configure|branche)\s+(claude(?: code)?|codex|gemini(?: cli)?|ollama)\b/i.exec(t);
    if (cx) {
      const V = await import('./verif.mjs'); const q = /claude/i.test(cx[2]) ? 'claude' : /codex/i.test(cx[2]) ? 'codex' : /gemini/i.test(cx[2]) ? 'gemini' : 'ollama';
      // Ollama s'ouvre tout seul, sans fenêtre noire à garder ; la fenêtre reste le secours.
      if (q === 'ollama' && await (await import('./cerveau-pc.mjs')).reveillerOllama({ force: true }).catch(e => { if (estArret(e)) throw e; }) === 'allume') return { texte: 'Ollama est ouvert sur ton PC. Tu peux reposer ta question.', humeur: 'joie' };
      try { const nom = await V.ouvrirTerminal(q);
        const aide = { claude: 'Dans la fenêtre noire : choisis le thème, puis « Se connecter avec un compte Claude ». Ton navigateur s’ouvre : valide, reviens, c’est fini. Tape /exit pour fermer.', codex: 'Ton navigateur s’ouvre sur la page de connexion ChatGPT : connecte-toi, c’est fini.', gemini: 'Choisis « Se connecter avec Google » et valide dans le navigateur.', ollama: 'Laisse cette fenêtre ouverte : tant qu’elle tourne, ton IA locale est allumée.' }[q];
        return { texte: `J’ai ouvert un terminal pour ${nom}.\n${aide}\nQuand c’est fait, dis « vérifie mes cerveaux ».`, humeur: 'explique' }; }
      catch (e) { return { texte: e.message, humeur: 'desole' }; }
    }
  }
  // Un guide pas à pas est en cours : Léo suit l'utilisateur étape par étape.
  if (guides.enCours()) {
    if (/^\s*(c.?est fait|fait|ok|okay|oui|compris|d.?accord|suivant|[ée]tape suivante|continue|next|termin[ée]|voil[aà]|c.?est parti)\b/i.test(brut) && !/https?:|sk-|gsk_/i.test(brut)) {
      const v = guides.suivant();
      return v.fini ? { texte: v.texte, humeur: 'joie' } : { texte: guides.formuler(v), guide: v, humeur: 'explique' };
    }
    if (/^\s*(je bloque|bloqu|j.?y arrive pas|je n.?y arrive pas|aide|help|perdu|je comprends? pas|non\b)/i.test(brut)) return { texte: guides.aide(), guide: guides.vue(), humeur: 'explique' };
    if (/^\s*(annule|stop|arr[eê]te|quitte|plus tard)/i.test(brut)) { guides.arreter(); return { texte: 'D’accord, on arrête le guide. Tu pourras le reprendre quand tu veux.', humeur: 'content' }; }
    const err = guides.erreur(brut);
    if (err) { const v = guides.vue(); return { texte: err, guide: v, humeur: 'explique' }; }
  }
  const jetonZapier = /https:\/\/mcp\.zapier\.com\/api\/v1\/connect\?token=([\w.-]{10,})/i.exec(brut)?.[1];
  if (jetonZapier) {
    const A = await import('./modules/atelier.mjs');
    try {
      const r = await A.examiner('zapier-jeton:' + jetonZapier);
      const c = A.carteDepuis(r); const [carte] = c ? ajouterCartes([c]) : [];
      if (guides.enCours()?.id === 'zapier') guides.arreter();
      return { texte: r.verdict.utilisable ? `Ton serveur Zapier répond (${r.outils.length} action(s) : ${r.outils.slice(0, 5).map(o => o.name).join(', ')}). Dis oui sur la carte et je le branche.` : `Zapier ne répond pas comme prévu :\n${r.lignes.slice(0, 4).join('\n')}\nVérifie que tu as copié l’URL en entier, ou génère un nouveau jeton.`, carte: carte?.id, humeur: r.verdict.utilisable ? 'joie' : 'desole' };
    } catch (e) { return { texte: e.message, humeur: 'desole' }; }
  }
  const cle = new RegExp(`(${CLE_IA})`, 'i').exec(brut)?.[1];
  if (cle) {
    const g = guides.enCours();
    const id = (g?.fournisseur) || (/^nvapi-/i.test(cle) || /nvidia/i.test(brut) ? 'nvidia' : /openrouter/i.test(brut) ? 'openrouter' : /groq/i.test(brut) ? 'groq' : /deepseek/i.test(brut) ? 'deepseek' : /kimi|moonshot/i.test(brut) ? 'kimi' : /z\.?ai|glm|zhipu/i.test(brut) ? 'zai' : /qwen|dashscope|alibaba/i.test(brut) ? 'qwen' : undefined);
    try { const r = await enregistrerCle(cle, id); const suite = guides.enCours()?.id === 'cerveau' ? (guides.enCours().suivants || []) : []; if (guides.enCours()?.id === 'cerveau') guides.arreter(); const prochain = suite.length ? guides.commencer('cerveau', suite[0], { suivants: suite.slice(1) }) : null; if (r.message) return { texte: `${r.message}${prochain ? `\n\nOn enchaîne avec le suivant.\n\n${guides.formuler(prochain)}` : ''}`, guide: prochain || undefined, choix: prochain ? undefined : ['Travaille avec Claude'], humeur: 'joie' }; const essai = await rediger('Dis bonjour en une phrase courte et chaleureuse, en français, à ton utilisateur qui vient de te brancher. Signe Léo.', { repli: null }); return { texte: `${r.sature ? `Ta clé ${r.fournisseur.nom} est bonne et je l’ai gardée. Le service est juste saturé en ce moment : je m’en servirai dès qu’il se libère, et en attendant j’utilise tes autres cerveaux.` : `${essai ? `Mon cerveau marche ! Il dit : « ${essai.slice(0, 200)} »\n\n` : ''}C’est branché : j’utilise maintenant ${r.modele} chez ${r.fournisseur.nom}.`} Ta clé reste sur ton PC.${prochain ? `\n\nOn enchaîne avec le suivant.\n\n${guides.formuler(prochain)}` : ''}`, guide: prochain || undefined, humeur: 'joie' }; }
    catch (e) { return { texte: e.message, humeur: 'desole', ...(e.bouton ? { bouton: e.bouton, illustration: e.solde ? 'solde' : undefined } : {}) }; }
  }
  // ---------- Séance 28 : le cerveau décide d'abord ----------
  // Tout ce qui n'est pas une commande exacte de Léo part au cerveau avec la liste des actions.
  // Les garde-fous (payer, nuire, compte volé), la clé collée, les rappels et les guides sont passés au-dessus, sans réseau.
  // « oui » tapé juste après « Je refais ? » ou « Tu veux dire … ? » (un seul bouton) : comme un clic sur ce bouton.
  {
    let dernier = null; try { dernier = id ? [...(await import('./sessions.mjs')).lireSession(id).messages].reverse().find(x => x.qui === 'lion') : null; } catch {}
    // Une phrase déjà reprise par Léo ne peut pas lancer une autre reprise : il tournerait sans fin (« Réessaie », « Réessaie »).
    const Se = await import('./sens.mjs'), ApS = await import('./approfondie.mjs'), dejaReprise = Se.dejaReprise();
    const relance = !dejaReprise && Routeur.ouiPourRelance(brut, dernier);
    const reprendre = async q => { const r = await Se.uneReprise(() => repondreBrut(q, { id, sansCartes })); return r && !r.reprise ? { ...r, questionReprise: q } : r; };
    if (relance) return Se.uneReprise(() => repondreBrut(relance, { id, sansCartes }));
    // La suite d'une recherche (sens.mjs) : « la connexion est disponible », « réessaie », l'autre sens d'un mot, « utilise ollama pour répondre : … ».
    const consigne = !dejaReprise && Se.consigneCerveau(brut);
    if (consigne) {
      let q = consigne.question || dernier?.reprise?.question; try { q ||= id ? [...(await import('./sessions.mjs')).lireSession(id).messages].reverse().find(x => x.qui === 'moi')?.texte : ''; } catch {}
      if (q && !Se.consigneCerveau(q)) return (await import('./ia.mjs')).avecCerveau(consigne.ou, () => reprendre(q));
    }
    // « Cherche ça sur le web » : ton oui, pour une question que Léo n'avait pas envoyée tout seul (elle parle de toi ou de quelqu'un).
    if (!dejaReprise && brut === Se.CHERCHER_WEB) {
      let q = ''; try { q = id ? [...(await import('./sessions.mjs')).lireSession(id).messages].reverse().find(x => x.qui === 'moi' && String(x.texte).trim() !== brut)?.texte : ''; } catch {}
      const masquer = (await import('./memoire.mjs')).masquer;
      if (q) return ApS.repondreApprofondi({ message: masquer(q), sujet: Se.sansFormule(q), ouverture: false, tours: 1, masquer });
    }
    // Le bouton « Cherche des sources sur le web : … » (dessin animé demandé sous une réponse sans source).
    {
      const { CHERCHER_SOURCES } = await import('./animation/atelier.mjs'), q = !dejaReprise && brut.startsWith(CHERCHER_SOURCES) ? brut.slice(CHERCHER_SOURCES.length).trim() : '', masquer = (await import('./memoire.mjs')).masquer;
      if (q) return typeDeQuestion(q) ? reprendre(q) : ApS.repondreApprofondi({ message: masquer(q), sujet: masquer(Se.sansFormule(q)), ouverture: false, tours: 1, masquer });
    }
    if (!dejaReprise && dernier?.reprise?.autre && brut.startsWith(ApS.AUTRE_SENS)) return reprendre(`cherche sur le web ${dernier.reprise.sujet || dernier.reprise.question} ${dernier.reprise.autre}`.slice(0, 300));
    if (!dejaReprise && dernier?.reprise && await Se.estRelance(brut, dernier, { sur: comprendre(brut).certitude === 'sur', ouiNon: (await import('./conversation.mjs')).lireReponse(brut)?.decision || null })) return reprendre(dernier.reprise.question);
    // « Explique plus simplement » juste après une réponse sourcée : la même réponse, en mots simples (reflexion.mjs).
    const Rf = await import('./reflexion.mjs');
    if (Rf.veutPlusSimple(brut) && dernier?.sources?.length) {
      if (!(await cerveauDispo())) return { texte: Rf.SIMPLE_SANS_CERVEAU, humeur: 'question', choix: ['Brancher un cerveau en ligne'] };
      const simple = await Rf.simplifier(dernier).catch(e => { if (estArret(e)) throw e; noterErreur('discussion', e, { details: { etape: 'explique plus simplement' } }); return null; });
      if (simple) return { ...simple, comprisPar: 'cerveau' };
    }
    // « Explication animée détaillée », « fais-moi une animation sur la photosynthèse » : un dessin animé avec les seuls faits sourcés.
    if (!dejaReprise) { const r = await enAnimation(brut, { id, sansCartes }); if (r) return r; }
    // Recherche approfondie (approfondie.mjs) : demandée en toutes lettres, ou la suite courte d'un dossier (« et en Suisse ? »).
    const Ap = await import('./approfondie.mjs');
    const toujours = Ap.RE_TOUJOURS.exec(brut);
    if (toujours) {
      const ou = Ap.lireOu(toujours[1]), cfg = lireJson('config.json', {}); ecrireJson('config.json', { ...cfg, recherche: { ...(cfg.recherche || {}), cerveau: ou } });
      return { texte: ou === 'local' ? 'D’accord : pour les recherches approfondies, c’est le cerveau de ton PC qui écrit le conseil.' : 'D’accord : pour les recherches approfondies, c’est ton cerveau en ligne qui écrit le conseil. Il reçoit seulement ce que disent les pages publiques, jamais ton profil.', humeur: 'joie' };
    }
    const messages = () => { try { return id ? S0.lireSession(id).messages : []; } catch { return []; } };
    const S0 = await import('./sessions.mjs');
    const refaire = Ap.RE_REFAIRE.exec(brut);
    if (refaire) {
      const l = messages(), k = l.findLastIndex(x => x.dossier);
      if (k >= 0) { const r = await Ap.refaireAvis(l[k].dossier, [...l.slice(0, k)].reverse().find(x => x.qui === 'moi')?.texte, Ap.lireOu(refaire[1])); if (r) return r; }
    }
    const piste = dernier?.dossier ? Ap.pisteDemandee(brut, dernier.dossier) : null, demande = piste || Ap.demandeApprofondie(brut), suite = !demande && dernier?.dossier && Ap.estSuite(brut);
    if ((demande || suite) && !/sur mon (?:pc|ordi)|mes (?:fichiers|documents|dossiers)/i.test(brut)) {
      const avant = Ap.sujetAvant(messages()), sujet = piste || (demande ? Ap.sujetApprofondi(brut) || avant.sujet : Ap.avecContexte(brut, avant.sujet));
      if (!sujet) return { texte: 'Sur quel sujet veux-tu une recherche approfondie ? Dis par exemple : « recherche approfondie sur les bourses de master en Belgique ».', humeur: 'question' };
      return Ap.repondreApprofondi({ message: piste || (demande && !Ap.sujetApprofondi(brut)) ? sujet : brut, sujet, masquer: (await import('./memoire.mjs')).masquer, echanges: Rf.texteEchanges(messages(), (await import('./memoire.mjs')).masquer), ...(suite && avant.dossier ? { ouverture: avant.dossier.genre === 'ouverture' } : {}) });
    }
  }
  // En mode rechercher (séance 27), les règles gardent la main : une demande sûre agit, le reste cherche des sources.
  let apres = regles ? 'regle' : null, texteRouteur = '';
  let modeRecherche = false; try { modeRecherche = !!id && (await import('./sessions.mjs')).conversation(id).mode === 'rechercher'; } catch {}
  // Quand Léo reconnaît la demande à coup sûr, il s'en occupe tout de suite : ni le cerveau (lent, il ne connaît pas tous les pouvoirs
  // de Léo) ni une règle de métier (« réviser » → études, « je suis secrétaire » → bureautique) ne répondent à sa place.
  const Ent = await import('./entraineur/entraineur.mjs'), coeur = Ent.actif() ? Ent.noyau(brut) : brut, raconte = coeur !== brut;
  let questionSure = false, butSur = null;
  if (apres === null && !modeRecherche) {
    if (raconte && Routeur.estCommandeSure(coeur, { chemin, metier: false })) return repondreBrut(coeur, { id, sansCartes });
    if (!Routeur.estCommandeSure(brut, { chemin, metier: false })) {
      let debut = true; try { debut = !id || !(await import('./sessions.mjs')).lireSession(id).messages.length; } catch { /* discussion neuve */ }
      const v = Ent.certain(brut, { debut }) || Ent.sansAttendre(brut);
      questionSure = v?.but === 'question';
      // Une page toute faite (« Mes routines ») : ta phrase passe d'abord par les règles, qui lisent ses détails (« arrête la routine du matin »).
      if (v?.famille && await pageToute(v.but)) { const rb = await lancerBut(v.but, coeur, { id, sansCartes, chemin }); if (rb) return rb; }
      if (v && await pageToute(v.but)) { butSur = v.but; apres = 'regle'; }
      else { const rb = v && await lancerSur(v.but, coeur, { id, sansCartes, chemin, dire: v.sur < 0.95 }); if (rb) return rb; }
    }
  }
  if (apres === null && !modeRecherche && !Routeur.estCommandeSure(brut, { chemin, metier: !raconte && !questionSure }) && await cerveauDispo()) {
    const indice = Ent.souffler(brut, Routeur.pourCerveau());
    const libre = await (await import('./reflexion.mjs')).repondreLibre({ message, idSession: id, sansCartes, actions: Routeur.pourCerveau(), recents: Routeur.faitsRecents(), indice })
      .catch(e => { if (estArret(e)) throw e; noterErreur('discussion', e, { details: { etape: 'le cerveau décide' } }); return null; });
    verifierArret(); // « Arrêter » : ni action, ni règle
    Ent.cerveauMuet(!libre);
    if (libre?.action) {
      etape('action', 'Je m’en occupe…');
      const r = await lancerActionChoisie(libre.action, message, chemin);
      if (r) { etape('action', 'C’est prêt', 'fait'); return r; }
      apres = 'regle'; texteRouteur = libre.texte || ''; // « commande » : les règles de Léo, sans redemander au cerveau
    } else if (libre && !libre.vide) {
      // Le cerveau dit « je ne peux pas » pour une chose que Léo sait faire : Léo la fait (avec ses cartes et ses boutons habituels).
      const rattrape = indice && Ent.NIE.test(libre.texte || '') ? await lancerActionChoisie(indice, message, chemin) : null;
      if (rattrape) return rattrape;
      // Sinon il garde la réponse du cerveau, avec le bouton de l'action à côté : si c'était ça, un clic suffit.
      const bouton = indice && !libre.sources?.length ? Routeur.actionCerveau(indice)?.phrase : null;
      return { ...libre, ...(bouton ? { choix: [...new Set([bouton, ...(libre.choix || [])])].slice(0, 4) } : {}), comprisPar: 'cerveau' };
    } else apres = libre ? 'vide' : 'panne';
  }
  // Sans cerveau : « Je suis cuisinier à Douala. Range mes fichiers » → Léo lit la phrase qui demande (« Range mes fichiers »).
  if (apres === null && !modeRecherche) {
    if (raconte && !await cerveauDispo()) return repondreBrut(coeur, { id, sansCartes });
  }
  // Le cerveau a déjà été appelé pour ce message (réponse, panne ou rien d'utile) : on ne le rappelle pas.
  const sansRelance = apres !== null;
  // « C'est quoi NVIDIA ? », « je fais quoi avec Groq ? » : la fiche du cerveau, illustrée.
  {
    const cites = fournisseursCites(brut);
    if (cites.length === 1 && /c.?est quoi|qu.?est.ce que|[àa] quoi (il |elle |ça |ca )?sert|je (vais )?fais? quoi|que faire|ce que (je|j.?allais|tu) (vais |va )?faire|explique|sert [àa] quoi|pourquoi/i.test(brut) && !/(tarif|prix|co[uû]t|combien)/i.test(brut)) {
      const F = await import('./fiches.mjs');
      const id = cites[0];
      const branche = (await etatCerveaux()).enLigne.find(f => f.id === id)?.branche;
      const nom = EN_LIGNE.find(f => f.id === id).nom.split(/[ (]/)[0];
      return { texte: F.texteFiche(id) + (branche ? '\n\n✅ Il est déjà branché : je m’en sers déjà pour toi.' : '\n\nOn le branche ensemble ? Ça prend 5 minutes, je te montre chaque clic.'),
        illustration: 'cerveau-role', donnees: F.illustrationFiche(id), choix: branche ? ['Quel cerveau brancher ensuite ?'] : [`Brancher ${nom}`, 'Quel cerveau brancher ?'], humeur: 'explique' };
    }
  }
  // « Dois-je brancher un autre cerveau ? » : conseil personnalisé + roue de secours animée.
  if (Routeur.RE_CONSEIL_CERVEAU.test(brut)) {
    const F = await import('./fiches.mjs');
    const branches = (await etatCerveaux()).enLigne.filter(f => f.branche).map(f => f.id);
    const c = F.conseil(branches, profilUtilisateur());
    return { texte: c.texte, illustration: 'roue-secours', donnees: { chaine: c.chaine },
      choix: c.aBrancher.length ? [...c.aBrancher.slice(0, 2).map(id => `Brancher ${EN_LIGNE.find(f => f.id === id).nom.split(/[ (]/)[0]}`), 'Combien coûtent les IA ?'] : ['Combien coûtent les IA ?'], humeur: 'explique' };
  }
  // Les prix dans TA monnaie : « affiche les prix en FCFA », « ma monnaie c'est le dollar canadien ».
  if (Routeur.RE_MONNAIE.test(brut)) {
    const T = await import('./tarifs.mjs');
    const d = T.choisirDevise(brut);
    if (d) { const m = await T.monnaie(); return { texte: `C’est noté : je t’affiche les prix en ${m.nom}. ${m.explication}`, humeur: 'joie' }; }
  }
  // « Quel est le meilleur choix ? » : gratuit et pas cher, pour les IA et pour les outils de ses métiers.
  if (/meilleur(s)? (choix|option|cerveau|outil|ia)|lequel (choisir|prendre)|que me conseilles|meilleur (rapport )?qualit[ée].?prix|(gratuit|pas cher).{0,20}(meilleur|conseil)/i.test(brut)) {
    const [{ tarifsIA }, B] = await Promise.all([import('./tarifs.mjs'), import('./modules/boutique.mjs')]);
    const x = await tarifsIA(EN_LIGNE);
    const inv = await B.inventaireAvecPrix(await B.environnement());
    const parId = Object.fromEntries(B.catalogueComplet().map(o => [o.id, o]));
    const miens = inv.outils.filter(o => o.choix && (parId[o.id]?.metiers || []).some(m => (profilUtilisateur().metiers || []).includes(m)));
    return { texte: `Mon conseil, en clair :\n\nPOUR RÉFLÉCHIR ET ÉCRIRE (les IA)\n★ Gratuit : ${x.choix.gratuit?.nom} — ${x.choix.gratuit?.raison}.\n★ Pas cher : ${x.choix.pasCher?.nom} — ${x.choix.pasCher?.raison}. ${x.choix.pasCher?.pour5}.${miens.length ? `\n\nPOUR TES MÉTIERS (les outils)\n${miens.map(o => `★ ${o.choix === 'gratuit' ? 'Gratuit' : 'Pas cher'} en ${o.categorie.toLowerCase()} : ${o.nom}${o.choix === 'pas-cher' ? ` (${o.prixTexte})` : ''}${o.statut === 'installe' ? ', déjà sur ton PC' : ''}`).join('\n')}` : ''}\n\n${x.monnaie.explication}`,
      choix: ['Ouvrir l’Équipement', `Brancher ${x.choix.gratuit?.nom.split(/[ (]/)[0]}`], humeur: 'explique' };
  }
  // Combien coûtent les IA : prix local, abonnement ou solde, questions pour 5 $.
  if (Routeur.RE_TARIFS_IA.test(brut)) {
    const { texteTarifsIA } = await import('./tarifs.mjs');
    return { texte: 'Voici ce que coûtent les IA, dans ta monnaie :\n\n' + await texteTarifsIA(EN_LIGNE) + '\n\nLéo ne paie jamais à ta place : si tu recharges un solde, c’est toi qui le fais, et tu ne paies jamais plus que ce que tu as mis.',
      choix: ['Brancher un cerveau en ligne', 'Ouvrir l’Équipement'], humeur: 'explique', cle: 'tarifs-ia' };
  }
  if ((fournisseursCites(brut).length && /b?ranch|connect|ajout|activ|guide|utilise|prends|choisi/i.test(brut)) || /cerveau|en ligne|online|openrouter|groq|deepseek|\bkimi\b|\bglm\b|z\.ai|nemotron|\bqwen\b|local ou|en local|besoin en local|installer sur mon (pc|ordi)|t[ée]l[ée]charg\w* (un |le )?mod[eè]le|^\s*brancher\s/i.test(brut) && !/https?:\/\//.test(brut)) return ACTIONS.cerveau(brut);
  if (/(outils?|léo|leo).{0,40}(dans|sur) claude|red[ée]marr\w* claude/i.test(brut)) { const v = guides.commencer('claude'); return { texte: guides.formuler(v), guide: v, humeur: 'explique' }; }
  if (/^\s*(guides?|aide[- ]moi [àa] (tout )?configurer|configure[- ]moi tout|d[ée]marrage guid[ée])\b/i.test(brut)) return { texte: 'Je t’accompagne pas à pas. Que veux-tu brancher ?', choix: ['Brancher un cerveau en ligne', 'Brancher Zapier', 'Voir Léo dans Claude'], humeur: 'question' };
  if (/(connecte|installe|mets|branche|appaire).{0,20}(mon |le |ton |à |a )?(mon |le )?navigateur|extension|l[ée]o dans (mon |le )?(navigateur|chrome|opera|edge)|code (de|pour) (l.)?extension/i.test(brut)) return ACTIONS.extension(/pas encore install/i.test(brut) ? 'installer ' + brut : brut);
  if (/navigateur|browser|\b(chrome|edge|opera|brave|firefox|vivaldi)\b.{0,30}(pour|ouvr|utilis|rappel)|(ouvr|utilis).{0,30}\b(chrome|edge|opera|brave|firefox|vivaldi)\b/i.test(brut) && !/https?:/.test(brut)) return ACTIONS.navigateur(brut);
  if (/qu.?(est-ce que |as-)?tu (as )?retenu|tes souvenirs|ce que tu sais de ce que j.?ai vu|rappelle[- ]moi ce que j.?ai (?:vu|lu|regard|visit)/i.test(brut)) { // « ce que j'ai dit » : nos conversations, plus bas
    const { souvenirs } = await import('./extension.mjs');
    const l = souvenirs().slice(0, 10);
    return { texte: l.length ? `Ce que j’ai retenu pour toi :\n${l.map(s => `• ${s.texte} (${s.source})`).join('\n')}` : 'Je n’ai encore rien retenu. Montre-moi une page avec « Léo, prends la main » dans ton navigateur.', humeur: 'explique' };
  }
  if (/(programm|planifi|envoie|rappelle).{0,40}(whats ?app|message|statut|status)|(whats ?app|statut).{0,30}(demain|ce soir|à \d|a \d|\d{1,2}h|lundi|mardi|mercredi|jeudi|vendredi|samedi|dimanche)/i.test(brut)) {
    const M = await import('./modules/messages.mjs');
    try {
      const m = M.lirePhrase(brut);
      if (!m.texte) { const sug = m.statut ? 'Écris-moi le texte de ton statut, ou dis « prépare-moi un statut sur … ».' : `Que veux-tu dire${m.destinataire ? ` à ${m.destinataire}` : ''} ? Écris par exemple : « programme un message WhatsApp à Paul demain à 9h : Bonjour Paul… ».`; return { texte: sug, humeur: 'question' }; }
      const [c] = ajouterCartes([M.proposer(m)]);
      return { texte: `Je te propose : ${M.proposer(m).titre}. Dis oui sur la carte.`, carte: c?.id, humeur: 'explique' };
    } catch (e) { return { texte: e.message, humeur: 'desole' }; }
  }
  // Le carnet de leçons et la mémoire des conversations
  if (/(montre|affiche|liste|voir|lis)\w*.{0,15}(tes |ton |le |les )?(le[çc]ons|carnet)|qu.?(est-ce que tu as|as-tu) appris|ce que tu as appris/i.test(brut)) {
    const M = await import('./memoire.mjs');
    const { stats } = await import('./critique.mjs'); const st = stats();
    return { texte: `Mon carnet de leçons (je le relis avant chaque tâche) :\n${M.texteLecons()}\n\nPour en retirer une : « oublie la leçon 2 ». Pour en ajouter : « retiens que … ».${st.relues ? `\n\nAuto-critique : j’ai relu ${st.relues} texte(s) avant de te les envoyer, et j’en ai corrigé ${st.corrigees}.` : ''}`, humeur: 'explique' };
  }
  { const o = /oublie (la )?le[çc]on (n[°o]\s*)?(\d+)/i.exec(brut); if (o) { const M = await import('./memoire.mjs'); const x = M.oublierLecon(o[3]); return { texte: x ? `C’est oublié : « ${x.texte} ».` : 'Je ne trouve pas cette leçon. Dis « montre tes leçons » pour voir les numéros.', humeur: 'explique' }; } }
  {
    const q = /^(retrouve|reprends|rouvre|ouvre|cherche)[- ]?(moi)?\s+(la |notre |mes |nos |une |l.)?(discussions?|conversations?|sessions?)\s*(sur|o[uù] on (a )?parl[ée] (de|du|des|d.)|de|du|des|à propos de|d.)?\s*(.*)$/i.exec(brut.trim());
    if (q) {
      const S = await import('./sessions.mjs');
      const sujet = q[8].replace(/[?.!]+$/, '').trim();
      const l = sujet ? S.rechercher(sujet, 5) : S.liste().liste.slice(0, 5);
      return l.length ? { texte: sujet ? `Voici nos discussions sur « ${sujet} ». Clique pour la rouvrir : je reprends exactement là où on s’était arrêtés.` : 'Nos dernières discussions. Clique pour en rouvrir une :', sessions: l.map(x => ({ id: x.id, titre: x.titre, maj: x.maj, resume: x.resume })), humeur: 'explique' } : { texte: `Je ne trouve aucune discussion sur « ${sujet} ».`, humeur: 'desole' };
    }
  }
  // « rappelle-moi de quoi on a parlé hier », « rappelle-moi ce que j'ai dit sur Moussa », « … qui est Paul » : un souvenir, pas un rappel.
  const souvenir = (await import('./modules/rappels.mjs')).estSouvenir(brut);
  if (souvenir || /de quoi (est-ce qu.)?on a parl[ée]|on (en )?a (d[ée]j[àa] )?parl[ée]|tu te souviens|rappelle-toi (de )?(notre|nos) (conversation|discussion|[ée]change)/i.test(brut)) {
    const M = await import('./memoire.mjs');
    // Séance 25 : les mots de temps (« tout à l'heure », « hier »…) ne sont pas un sujet. Sujet vide → les derniers échanges.
    const sujet = (souvenir && !/parl[ée]/i.test(brut)
      ? brut.replace(/^.*?(?:rappel\p{L}*[- ]?moi|me rappeler)\s*,?\s*(?:ce (?:que|qu['’]|dont)\s*|de quoi\s*|o[uù]\s+|qui\s+|quand\s+|comment\s+|pourquoi\s+|combien\s+|quel\p{L}*\s+)/iu, '')
        .replace(/^(?:(?:j['’]\s*ai|je t['’]\s*ai|tu m['’]\s*as|on s['’]\s*est|on a|il|elle|on)\s+(?:dit|vu|fait|écrit|ecrit|appris|raconté|raconte|décidé|decide|parlé|parle)?\s*|(?:est|sont|c['’]\s*est|c['’]\s*était|était|etait)\s+)/iu, '')
      : brut.replace(/.*(parl[ée]|souviens|rappelle-toi)\s*(de|du|des|d.)?\s*/i, '')).replace(/[?.!]+$/, '')
      .replace(/(?<![\p{L}\d])(?:tout [àa] l.heure|avant|hier( soir)?|aujourd.hui|r[ée]cemment|la derni[eè]re fois|ce matin|ce soir|tant[ôo]t|plus t[ôo]t|ensemble|toi et moi|(?:il y a|dans) (?:un moment|peu))(?![\p{L}\d])/giu, ' ')
      .replace(/^\s*(?:(?:[àa] propos|au sujet|sur|des|du|de)(?:\s+|$)|d['’])(?:(?:des|du|de)\s+|d['’])?/i, '').replace(/\s+/g, ' ').trim();
    // L'échange en cours n'est pas encore enregistré (M.noter vient après la réponse) : on prend les 5 derniers, du plus récent au plus ancien.
    const l = sujet.length > 2 ? M.rechercherConversations(sujet, 5) : M.conversations().slice(-5).reverse();
    return { texte: l.length ? `${sujet.length > 2 ? `Ce qu’on s’est dit sur « ${sujet} »` : 'Nos derniers échanges'} :\n${l.map(e => `• ${new Date(e.quand).toLocaleDateString('fr-FR', { day: 'numeric', month: 'short' })} — toi : « ${e.moi.slice(0, 90)} »\n  moi : ${e.leo.slice(0, 140)}`).join('\n')}` : sujet.length > 2 ? `Je ne trouve rien sur « ${sujet} » dans nos conversations.` : 'On n’a encore rien échangé dans nos conversations.', humeur: 'explique' };
  }
  if (/remet[sz]?.{0,12}comme (c.?[ée]tait )?avant|d[ée]fai[st]|reviens? en arri[eè]re|annule (le |mon |ce )?rangement|annule (les |mes |l.)?(fichiers|mails|archivage)/i.test(brut)) return ACTIONS.annuler(brut);
  // Retrouver un fichier : Léo demande où chercher, regarde vite, montre ce qu'il a trouvé (aperçu + « Voir l'emplacement »).
  {
    const t = brut.trim();
    const veut = /^(je |j.)?(re)?cherche[rz]?\b|^(re)?trouve[rz]?\b|^o[uù] (est|sont|se trouve|j.?ai mis)\b|^(montre|affiche)[- ]moi (mon|ma|mes|le|la|les)\b|^j.?ai perdu\b|^cherche «/i.test(t)
      && !/\b(web|internet|en ligne|offres?|emplois?|jobs?|stages?|nouveaut|actualit|prix|m[ée]t[ée]o|prospects?|contacts?|en double|doublons?|(?:du|un) (?:petit )?(?:travail|boulot|taf)(?! de recherche))\b/i.test(t);
    if (veut) {
      const F = await import('./fichiers.mjs');
      const quoi = (/«\s*(.+?)\s*»/.exec(t)?.[1] || t.replace(/^(je |j.)?(re)?cherche[rz]?|^(re)?trouve[rz]?(-moi)?|^o[uù] (est|sont|se trouve|j.?ai mis)|^(montre|affiche)[- ]moi|^j.?ai perdu/i, '')
        .replace(/\b(dans|sur|parmi)\s+(mes|mon|ma|le|la|les)?\s*(t[ée]l[ée]chargements?|downloads|documents|bureau|images|photos|vid[ée]os|musique|pc|ordi).*$|\bpartout\b.*$|[a-z]:\\.*$/i, '')).replace(/[?.!]+$/, '').trim();
      const lieux = F.lieuDans(t);
      const choixLieux = mot => [...F.racines().map(r => ({ label: r.nom, valeur: `cherche « ${mot} » dans ${r.nom}` })), { label: 'Partout', valeur: `cherche « ${mot} » partout` }];
      if (!lieux) return { texte: `Je cherche « ${quoi} ». Où est-ce que je regarde ?`, formulaire: { question: 'Où je cherche ?', choix: choixLieux(quoi), autre: 'Ou colle le chemin d’un dossier…', modele: `cherche « ${quoi} » dans {}` }, humeur: 'question' };
      const r = await F.chercher(quoi, lieux);
      const ou = lieux.length > 2 ? 'tes dossiers' : lieux.map(l => l.nom).join(' et ');
      if (!r.resultats.length) return { texte: `Rien trouvé pour « ${quoi} » dans ${ou} (j’ai regardé ${r.vus} fichiers${r.complet ? '' : ', en allant vite'}).`, formulaire: { question: 'Je cherche ailleurs ?', choix: [...choixLieux(quoi).filter(c => !lieux.some(l => l.nom === c.label)), { label: 'Sur le web', valeur: `cherche sur le web ${quoi}` }], autre: 'Ou un autre nom de fichier…', modele: 'cherche « {} » partout' }, humeur: 'desole' };
      DERNIERE_RECHERCHE = r.resultats;
      // « Copies identiques » seulement si le contenu est le même (empreinte) ; OneDrive n'est jamais lu.
      const dbl = await F.doublonsSurs(r.resultats);
      const oneDrive = dbl.nonAnalyses.filter(n => n.onedrive).length;
      const rep = { texte: `J’ai trouvé ${r.total > r.resultats.length ? `${r.total} fichiers, voici les ${r.resultats.length} plus proches` : `${r.resultats.length} fichier(s)`} pour « ${quoi} » dans ${ou}. Clique sur « Voir l’emplacement » pour aller droit au fichier.${oneDrive ? ` (${oneDrive} fichier(s) OneDrive pas comparés : je ne les télécharge pas.)` : ''}`, fichiers: r.resultats, humeur: 'joie' };
      if (dbl.length) rep.formulaire = { question: `J’ai remarqué ${dbl[0].length} copies identiques de « ${dbl[0][0].nom} ». Que veux-tu faire ?`, choix: [
        { label: 'Garder le plus récent, mettre le reste de côté', valeur: 'doublons : garder le plus récent' },
        { label: 'Garder le plus ancien', valeur: 'doublons : garder le plus ancien' },
        { label: 'Tout garder', valeur: 'doublons : tout garder' }], autre: 'Autre chose ? Dis-le-moi…' };
      return rep;
    }
    const d = /^doublons\s*:\s*(garder le plus r[ée]cent|garder le plus ancien|tout garder)/i.exec(t);
    if (d && DERNIERE_RECHERCHE.length) {
      if (/tout garder/i.test(d[1])) return { texte: 'D’accord, je ne touche à rien.', humeur: 'content' };
      // Un clic ne déplace rien : il prépare une carte normale du module PC (oui / non, puis « annule »).
      const F = await import('./fichiers.mjs');
      const groupe = (await F.doublonsSurs(DERNIERE_RECHERCHE))[0] || []; // revérifié au clic : le contenu a pu changer
      const tri = [...groupe].sort((a, b) => /r[ée]cent/i.test(d[1]) ? b.modifie - a.modifie : a.modifie - b.modifie);
      if (groupe.length < 2) return { texte: 'Ces fichiers ne sont plus des copies identiques (l’un a changé ou a disparu). Je ne touche à rien.', humeur: 'explique' };
      const c = await carteDoublons(tri, groupe.empreinte);
      if (!c) return { texte: 'Ces copies sont trop éparpillées pour que je les mette de côté ensemble. Je ne touche à rien.', humeur: 'desole' };
      if (c.statut !== 'attente') return { texte: 'Tu m’as déjà répondu pour ces copies : je n’y touche plus sans nouvelle demande de ta part.', humeur: 'explique' };
      return { texte: `Je garde « ${tri[0].nom} » (${tri[0].dossier}) et je te propose de mettre ${c.donnees.deplacer.length} copie(s) de côté, dans ma corbeille. Rien ne bouge avant ton oui sur la carte ; ensuite, « remets comme avant » les récupère.`, carte: c.id, humeur: 'explique' };
    }
  }
  // ---------- Équipe d'agents : Léo découpe, distribue, assemble ----------
  {
    const t = brut.trim();
    const mi = /^(?:lance une mission|confie(?:-le)? [àa] (?:l.)?[ée]quipe|mission|fais travailler (?:les|tes) agents(?: sur)?|utilise (?:des|les|plusieurs|tes) agents (?:pour)?)\s*:?\s*([\s\S]{6,})$/i.exec(t);
    if (mi) {
      if (config().ia.fournisseur === 'aucune') return { texte: 'Pour diriger une équipe d’agents, il me faut au moins un cerveau branché (gratuit : NVIDIA ou Groq).', humeur: 'explique' };
      const Ag = await import('./agents.mjs'), S = await import('./sessions.mjs'); const m = await Ag.lancerMission(mi[1], { session: S.enCours() });
      // Garde-fou (séance 16) : la demande contient des données personnelles, rien n'est parti.
      if (m.statut === 'oui-attendu') return { texte: `Ta demande contient ${(await import('./donnees-perso.mjs')).resume(m.perso)}. Je n’envoie rien de personnel en ligne (${m.services.join(', ')}) sans ton oui : relance la mission depuis l’onglet Agents en choisissant d’autoriser l’envoi ou de tout garder sur ton PC.`, ouvrirAgents: true, humeur: 'explique' };
      return { texte: 'Je réunis l’équipe. Regarde le schéma : je découpe la mission, je donne chaque tâche à l’agent le plus adapté, puis j’assemble.', mission: m.id, humeur: 'reflechit' };
    }
    if (/^(quels? agents?|mes agents?|montre(-moi)? (les |mes |ton |ta )?(agents|[ée]quipe)|ton [ée]quipe|g[èe]re (les |mes )?agents)\b/i.test(t)) return { texte: 'Voici mon équipe et les agents que je te conseille, classés selon ton travail.', ouvrirAgents: true, humeur: 'explique' };
  }
  // ---------- Projets (comme sur Claude, mais avec un vrai dossier bien rangé) ----------
  {
    const t = brut.trim();
    const nv = /^(cr[ée]e|cr[ée]er|lance|d[ée]marre|ouvre|nouveau)\s+(un\s+|le\s+|mon\s+)?(nouveau\s+)?projet\s*(?:«\s*(.+?)\s*»|:?\s*(.+))?$/i.exec(t);
    if (nv && /cr[ée]e|lance|d[ée]marre|nouveau/i.test(nv[1] + (nv[3] || ''))) {
      const nom = (nv[4] || nv[5] || '').replace(/[?.!]+$/, '').trim();
      if (!nom) return { texte: 'Comment s’appelle ton projet ?', formulaire: { question: 'Nom du projet', choix: [], autre: 'Ex. : Site de Diane, Vlog Kribi, Mémoire M2…', modele: 'crée le projet « {} »' }, humeur: 'question' };
      const Pj = await import('./projets.mjs');
      const type = /\b(app|appli|site|logiciel|code|api|saas)\b/i.test(t) ? 'logiciel' : undefined;
      const pr = Pj.creer({ nom, type });
      const S = await import('./sessions.mjs'); const s = S.creer({ projet: pr.id, ...S.optionsNouvelle() });
      return { texte: `Projet « ${pr.nom} » créé (${Pj.TYPES[pr.type].nom}) dans ${pr.dossier}.\n${pr.crees.length ? `J’ai préparé : ${pr.crees.join(', ')}.` : ''}\n\nDis-moi en deux phrases le but et la date visée : j’écris le plan (PLAN.md) et je m’en souviendrai dans chaque discussion du projet.`, projet: { id: pr.id, nom: pr.nom }, session: s.id, nouvelleSession: true, humeur: 'joie' };
    }
    const ou = /^(ouvre|reprends|va dans|travaillons sur|on travaille sur)\s+(le\s+|mon\s+)?projet\s*«?\s*(.+?)\s*»?$/i.exec(t);
    if (ou) {
      const Pj = await import('./projets.mjs'); const pr = Pj.trouver(ou[3]);
      if (!pr) return { texte: `Je ne trouve pas le projet « ${ou[3]} ». Tes projets : ${Pj.liste().map(x => x.nom).join(', ') || 'aucun pour l’instant'}.`, humeur: 'desole' };
      const S = await import('./sessions.mjs'); const s = S.creer({ projet: pr.id, ...S.optionsNouvelle() }); Pj.toucher(pr.id);
      return { texte: `On est dans « ${pr.nom} ». Je relis ses instructions, son plan et sa structure avant chaque réponse : tu n’as rien à me réexpliquer.`, projet: { id: pr.id, nom: pr.nom }, session: s.id, nouvelleSession: true, ouvrirProjet: pr.id, humeur: 'joie' };
    }
    if (/^(mes|liste (de )?mes|montre(-moi)? mes)\s+projets\b/i.test(t)) {
      const Pj = await import('./projets.mjs'); const l = Pj.liste();
      return l.length ? { texte: `Tes projets :\n${l.map(x => `• ${x.nom} — ${Pj.TYPES[x.type]?.nom || x.type}`).join('\n')}`, choix: l.slice(0, 4).map(x => `Ouvre le projet ${x.nom}`), humeur: 'explique' } : { texte: 'Tu n’as pas encore de projet. Dis « crée le projet » suivi de son nom.', humeur: 'explique' };
    }
    const org = /^(organise|range|structure|r[ée]organise|mets? de l.ordre dans)\s+(le |mon |ce )?(projet|dossier du projet)\s*«?\s*(.*?)\s*»?$/i.exec(t);
    if (org) {
      const Pj = await import('./projets.mjs'), S = await import('./sessions.mjs');
      const pr = org[4] ? Pj.trouver(org[4]) : (S.projetDe(S.enCours()) && Pj.lire(S.projetDe(S.enCours())));
      if (!pr) return { texte: 'Quel projet ? Dis « organise le projet » suivi de son nom, ou ouvre d’abord le projet.', humeur: 'question' };
      try {
        const { proposer } = await import('./modules/projets.mjs');
        const c = await proposer(pr.id);
        if (!c) return { texte: `« ${pr.nom} » est déjà bien rangé.`, humeur: 'joie' };
        const note = pr.type === 'logiciel' ? ' (projet de code : je ne déplace aucun fichier, ça casserait les imports ; je propose seulement ce qui manque)' : '';
        return { texte: `Voici ce que je propose pour « ${pr.nom} »${note} :\n${c.details.slice(0, 25).join('\n')}${c.details.length > 25 ? `\n… et ${c.details.length - 25} autre(s)` : ''}\n\nRien ne bouge avant ton oui sur la carte. Rien n’est supprimé, et tout s’annule avec « remets comme avant ».`, carte: c.id, humeur: 'explique' };
      } catch (e) { return { texte: e.message, humeur: 'desole' }; }
    }
    // Ancienne phrase d'action : elle ne déplace plus rien, tout passe par la carte et ton oui.
    if (/^projet ([\w-]+) : appliquer l.organisation$/i.test(t)) return { texte: 'Pour organiser un projet, je passe maintenant par une carte : dis « organise le projet » suivi de son nom, puis dis oui sur la carte.', humeur: 'explique' };
    if (/^d.accord, je ne touche [àa] rien$/i.test(t)) return { texte: 'Je ne touche à rien.', humeur: 'content' };
  }
  // ---------- Mails : Léo rédige, trouve les pièces jointes, dépose le brouillon (il n'envoie jamais) ----------
  {
    const t = brut.trim();
    const br = /^mail ([\w-]+) : brouillon( sans pi[eè]ce)?$/i.exec(t);
    if (br) {
      const A = await import('./artefacts.mjs'), M = await import('./courriel.mjs'); const a = A.lire(br[1]); const d = a.meta;
      if (!d) return { texte: 'Je ne retrouve plus ce mail. Redemande-le-moi.', humeur: 'desole' };
      const contenu = a.versions.at(-1).contenu;
      const corps = contenu.split(/\n---\n/).slice(1).join('\n---\n').trim() || d.corps;
      try { const r = await M.brouillon({ a: d.a, objet: d.objet, corps, pieces: br[2] ? [] : (d.pieces || []).map(p => p.chemin) });
        return { texte: `C’est dans tes brouillons (${r.dossier}, ${r.adresse})${!br[2] && d.pieces?.length ? ` avec ${d.pieces.length} pièce(s) jointe(s)` : ''}. Relis-le et clique sur Envoyer quand tu veux : je n’envoie jamais à ta place.`, humeur: 'joie' }; }
      catch (e) { return e.code === 'NON_BRANCHE' ? { texte: 'Ta boîte mail n’est pas encore branchée. Je t’ouvre le bon réglage : 2 minutes, avec un mot de passe d’application.', ouvrirParametres: 'connecteurs', humeur: 'explique' } : { texte: e.message, humeur: 'desole' }; }
    }
    // « envoie ce mail à x@y.z : texte » : tu as écrit le mail toi-même. Léo n'envoie jamais :
    // il en fait un brouillon avec tes mots exacts, tu relis, et c'est toi qui cliques sur Envoyer.
    const dicte = /^(?:peux-tu |tu peux |stp )?(?:envoie|[ée]cri[st]|r[ée]dige|pr[ée]pare)(?:-moi| moi)?\s+(?:(?:un |une |le |ce |mon )?(?:e-?mail|mail|courriel|message)\s+)?(?:[àa]\s+)?([^\s@:]+@[^\s@:]+\.[a-z]{2,})\s*:\s*([\s\S]{3,})$/i.exec(t);
    if (dicte) return brouillonDicte(dicte[1], remettreLignes(dicte[2].trim()), t); // tes mots exacts, avec tes lignes
    if (/^(?:peux-tu |tu peux |stp )?(?:pr[ée]pare|[ée]cri[st]|r[ée]dige|fais|envoie|r[ée]ponds?)(?:-moi| moi)?\s+(?:un |une |le |ce |mon )?(?:e-?mail|mail|courriel|message mail|r[ée]ponse (?:au |par )mail)\b/i.test(t) || /^(?:envoie|r[ée]ponds?) (?:un mail |par mail )?[àa] /i.test(t)) {
      const Ma = await import('./ecrire/mail.mjs'), sansCerveau = config().ia.fournisseur === 'aucune';
      let moi = '', prenom = ''; try { const Pr = await import('./profil.mjs'); moi = Pr.texteProfil(); prenom = Pr.prenomUtilisateur(); } catch {}
      const C = sansCerveau ? null : await import('./cerveau-direct.mjs'), d = sansCerveau ? Ma.mailSimple(t, prenom) : await Ma.ecrireMail(remettreLignes(t), { moi, prenom, remplir: C.remplir, TEXTE: C.TEXTE, liste: C.liste });
      if (!d && sansCerveau) return { texte: 'Pour écrire ton mail, branche-moi un cerveau (gratuit : NVIDIA ou Groq). Je n’envoie jamais rien à ta place : je prépare un brouillon, tu le relis et tu valides.', choix: ['Brancher un cerveau en ligne'], humeur: 'explique' };
      if (!d) return { texte: 'Mon cerveau n’a pas réussi à écrire ce mail. Dis-moi à qui tu écris et pourquoi, par exemple : « écris un mail à mon patron : je veux mes congés en août ».', humeur: 'desole' };
      const F = await import('./fichiers.mjs'); const pieces = [], vus = new Set();
      for (const k of (d.pieces || []).slice(0, 4)) { try { const r = await F.chercher(String(k), F.racines(), { max: 2, budgetMs: 2500 }); const f = r.resultats.find(x => !vus.has(x.chemin) && x.type !== 'dossier'); if (f) { vus.add(f.chemin); pieces.push({ ...f, pour: k }); } } catch {} }
      const manquent = (d.pieces || []).filter(k => !pieces.some(p => p.pour === k));
      const A = await import('./artefacts.mjs'), S = await import('./sessions.mjs');
      const contenu = `# ${d.objet}\n\n**À :** ${d.a || d.destinataire || '_à compléter_'}  \n**Objet :** ${d.objet}${pieces.length ? `  \n**Pièces jointes :** ${pieces.map(p => p.nom).join(', ')}` : ''}\n\n---\n${d.corps}`;
      const art = A.creer({ contenu, titre: 'Mail : ' + d.objet, session: S.enCours(), consigne: t, meta: { a: d.a, objet: d.objet, corps: d.corps, pieces: pieces.map(p => ({ chemin: p.chemin, nom: p.nom })) } });
      const M = await import('./courriel.mjs'), branche = M.etat().branche;
      return { texte: `Voici ton mail, ouvert à côté.${pieces.length ? `\nJe propose de joindre : ${pieces.map(p => `« ${p.nom} » (pour : ${p.pour})`).join(', ')}.` : ''}${manquent.length ? `\nJe n’ai pas trouvé sur ton PC : ${manquent.join(', ')}. Dis-moi où ils sont, ou joins-les avec le trombone.` : ''}${d.a ? '' : '\nAjoute l’adresse du destinataire dans Gmail avant d’envoyer.'}`, artefact: art, fichiers: pieces.slice(0, 4),
        formulaire: { question: branche ? 'Je le mets dans tes brouillons ?' : 'Ta boîte n’est pas encore branchée', choix: branche ? [{ label: pieces.length ? `Oui, avec les ${pieces.length} pièce(s) jointe(s)` : 'Oui, dans mes brouillons', valeur: `mail ${art.id} : brouillon` }, ...(pieces.length ? [{ label: 'Oui, mais sans pièce jointe', valeur: `mail ${art.id} : brouillon sans pièce` }] : [])] : [{ label: 'Brancher ma boîte mail (2 min)', valeur: 'branche ma boîte mail' }], autre: 'Ou dis-moi ce qu’il faut changer dans le mail…' }, humeur: 'joie' };
    }
    if (/^(branche|connecte|relie)( ma| mon)? (bo[iî]te( mail)?|gmail|outlook|e-?mail|mail)\b/i.test(t)) return { texte: 'Je t’ouvre le réglage : il te faut ton adresse et un « mot de passe d’application » (16 lettres, créé en 1 minute dans ton compte Google). Ton vrai mot de passe ne sert jamais.', ouvrirParametres: 'connecteurs', humeur: 'explique' };
  }
  // ---------- Présentation animée (journée, projet, sujet) : page animée tout de suite, vidéo si tu veux ----------
  {
    const t = brut.trim();
    const pv = /^pr[ée]sentation ([\w-]+) : vid[ée]o( horizontale| carr[ée]e)?$/i.exec(t);
    if (pv) {
      const A = await import('./artefacts.mjs'), St = await import('./studio.mjs'); const a = A.lire(pv[1]);
      if (!a.meta?.scenes || a.meta.genre === 'dessin') return { texte: 'Je ne retrouve pas les scènes de cette présentation. Redemande-la-moi.', humeur: 'desole' };
      const tr = St.presentationVideo(a.meta, { format: /horizontale/i.test(pv[2] || '') ? 'horizontal' : /carr/i.test(pv[2] || '') ? 'carre' : 'vertical' });
      return { texte: 'Je fabrique la vraie vidéo MP4 avec Remotion. Suis l’avancement ici : je te la montre dès qu’elle est prête.', travail: tr, humeur: 'reflechit' };
    }
    if (/\b(pr[ée]sentation|pr[ée]sente|pitch|vid[ée]o de pr[ée]sentation|r[ée]cap(itulatif)?)\b/i.test(t) && /\b(anim[ée]e?|vid[ée]o|fais|fait|cr[ée]e|pr[ée]pare|g[ée]n[èe]re|montre)\b/i.test(t) && !/^pi[eè]ce /i.test(t)) {
      if (config().ia.fournisseur === 'aucune') return { texte: 'Pour écrire la présentation, branche-moi un cerveau (gratuit : NVIDIA ou Groq).', humeur: 'explique' };
      const P = await import('./presentation.mjs'), Pj = await import('./projets.mjs'), S = await import('./sessions.mjs'), A = await import('./artefacts.mjs');
      let source;
      const nomProjet = /projet\s+«?\s*([^»?.!,]+?)\s*»?(?:\s|$|[?.!,])/i.exec(t)?.[1];
      const pr = nomProjet ? Pj.trouver(nomProjet) : (/\b(ce|mon|le) projet\b/i.test(t) && S.projetDe(S.enCours()) ? Pj.lire(S.projetDe(S.enCours())) : null);
      if (pr) source = await P.sourceProjet(pr.id);
      else if (/aujourd.hui|ma journ[ée]e|ce qu.on a fait|ce que j.ai fait/i.test(t)) source = await P.sourceAujourdhui();
      else source = { titre: 'Présentation', texte: t };
      if (!source.texte.trim()) return { texte: 'Je n’ai rien trouvé d’aujourd’hui à raconter. Dis-moi le sujet de la présentation.', humeur: 'question' };
      const d = await P.scenes(source, t, rediger);
      if (!d) return { texte: 'Mon cerveau n’a pas réussi à découper la présentation. Réessaie dans un instant.', humeur: 'desole' };
      const s = S.enCours();
      const art = A.creer({ contenu: P.html(d), titre: d.titre, session: s, projet: pr?.id || (s ? S.projetDe(s) : null), consigne: t, meta: d });
      return { texte: `Voici ta présentation animée « ${d.titre} » (${d.scenes.length + 1} scènes) : elle se joue toute seule à côté. Demande-moi un changement en une phrase, ou fais-en une vraie vidéo.`, artefact: art, formulaire: { question: 'J’en fais une vidéo MP4 ?', choix: [{ label: 'Oui, vidéo verticale (TikTok, Reels, statut)', valeur: `présentation ${art.id} : vidéo` }, { label: 'Oui, vidéo horizontale (YouTube, réunion)', valeur: `présentation ${art.id} : vidéo horizontale` }, { label: 'Pas maintenant', valeur: 'D’accord, je ne touche à rien' }], autre: 'Ou dis-moi ce qu’il faut changer…' }, humeur: 'joie' };
    }
  }
  // ---------- Lettre de motivation sans cerveau (séance 25) : un premier jet à partir du gabarit du module emploi ----------
  // Avec un cerveau qui répond, le bloc « document » juste en dessous l'écrit (mieux). Sans cerveau (aucun réglé, aucun trouvé,
  // ou pas de réponse), c'est le gabarit. Léo n'envoie ni ne postule jamais.
  const veutLettre = /lettres? de motivation/i.test(brut) && /(?<![\p{L}\d])(?:[ée]cri[st]?|r[ée]dige[sz]?|pr[ée]pare[sz]?|fai[st]|cr[ée]e[sz]?|g[ée]n[èe]re[sz]?|aide[- ]moi)(?![\p{L}\d])/iu.test(brut);
  if (veutLettre && (apres === 'panne' || apres === 'vide' || !(await cerveauDispo()))) return lettreSansCerveau(brut, { panne: apres === 'panne' });
  // Garde-fou avant tout texte demandé à l'IA (document, code…) : la même règle qu'en haut, au cas où la phrase arrive ici autrement.
  if (demandeNuisible(brut)) return refusNuire(brut);
  // ---------- Artefacts : Léo écrit un document qui s'ouvre à côté, avec ses versions ----------
  {
    const t = brut.trim();
    const mod = /^artefact ([\w-]+) : ([\s\S]+)$/i.exec(t);
    const doc = /^(?:peux-tu |tu peux |stp |s.il te pla[iî]t )?(?:[ée]cri[st]|r[ée]dige[sz]?|cr[ée]e[sz]?|fais|pr[ée]pare[sz]?|g[ée]n[èe]re[sz]?|r[ée]alise[sz]?)(?:-moi| moi)?\s+(?:un|une|le|la|les|mon|ma|mes|des|notre)\s+(?:nouveau\s+|nouvelle\s+|petit\s+|petite\s+|vrai\s+)?(document|doc|rapport|cahier des charges|plan|planning|feuille de route|readme|compte[- ]rendu|proposition|devis|cv|lettre|page|fiche|pr[ée]sentation|article|script|contrat|guide|tutoriel|r[ée]sum[ée]|synth[èe]se|programme|checklist|liste de t[âa]ches|post|email|mail|newsletter|bio)\b/i.exec(t);
    if (mod || (doc && !/\blinke?d?\s?in\b|linkdin/i.test(t))) {
      if (config().ia.fournisseur === 'aucune') return { texte: 'Pour écrire un document, branche-moi un cerveau (gratuit : NVIDIA ou Groq). Dis « branche un cerveau ».', humeur: 'explique' };
      const A = await import('./artefacts.mjs'), S = await import('./sessions.mjs'), K = await import('./skills.mjs'), At = await import('./modules/atelier.mjs'), P = await import('./ecrire/papier.mjs');
      const sessionId = S.enCours(), projet = sessionId ? S.projetDe(sessionId) : null;
      let demande = mod ? mod[2] : t;
      const sk = At.skillPour(demande + ' document rapport plan projet') || At.skills().find(x => x.nom === (/plan|planning|feuille de route|t[âa]ches/i.test(demande) ? 'gestion-de-projet' : /post|email|mail|lettre|bio|newsletter/i.test(demande) ? 'redaction-pro' : 'documents-pro'));
      // Le cerveau du PC (petit, et plus lent) lirait ce savoir-faire pendant plus d'une minute avant d'écrire : il reçoit une consigne courte.
      const duPc = await moteurLocal().catch(() => null), surPc = !!duPc && !duPc.enLigne;
      const savoir = (sk && !surPc ? `Suis ce savoir-faire (skill « ${sk.nom} ») :\n${At.lireSkillInstallee(sk.nom).slice(0, 6000)}\n\n` : '') + P.SANS_INVENTER + (surPc && !mod ? ' Une page au plus : un titre, trois à cinq parties courtes, 300 mots.' : '') + '\n\n';
      if (sk) try { K.noterUsage(sk.nom); } catch {}
      let consigne; demande = remettreLignes(demande); if (mod) mod[2] = demande; // le cerveau lit tes lignes, comme tu les as tapées
      // Un dessin animé (animation/atelier.mjs) se change scène par scène, sur sa carte : le cerveau ne réécrit pas ce qui est sourcé.
      if (mod && A.lire(mod[1]).meta?.genre === 'dessin') {
        const idAnim = A.lire(mod[1]).meta.scenario?.id; try { (await import('./animation/atelier.mjs')).lire(idAnim); } catch { return { texte: 'Je n’ai plus le scénario de ce dessin animé : sa discussion a sans doute été supprimée. Son fichier marche toujours, mais je ne peux plus le changer. Redemande-moi une animation sur le même sujet.', humeur: 'explique' }; }
        return { texte: 'Ce dessin animé se change sur sa carte, scène par scène : touche une phrase pour la réécrire, ou demande une autre version. Valide ensuite, et je mets ton fichier à jour.', animation: { id: idAnim }, humeur: 'explique' };
      }
      if (mod && A.lire(mod[1]).meta?.scenes) {
        const a = A.lire(mod[1]), P = await import('./presentation.mjs');
        const brut = await rediger(`Voici une présentation en JSON. Applique la modification demandée et renvoie UNIQUEMENT le JSON complet, même structure, textes courts.\nModification : ${mod[2]}\n\n${JSON.stringify(a.meta)}`, { repli: null, critique: false, memoire: false });
        let d = null; try { d = JSON.parse(String(brut).slice(String(brut).indexOf('{'), String(brut).lastIndexOf('}') + 1)); } catch {}
        if (!d?.scenes?.length) return { texte: 'Je n’ai pas réussi à appliquer ce changement. Reformule-le ?', humeur: 'desole' };
        const art = A.nouvelleVersion(mod[1], P.html(d), mod[2]); const x = A.lire(mod[1]); x.meta = d; (await import('node:fs')).writeFileSync((await import('node:path')).join((await import('./store.mjs')).dossier(), 'artefacts', mod[1] + '.json'), JSON.stringify(x));
        return { texte: `C’est modifié (version ${art.versions}).`, artefact: art, humeur: 'joie' };
      }
      if (mod) { const a = A.lire(mod[1]); consigne = `${savoir}Voici un document. Applique cette modification et renvoie le document COMPLET modifié, sans commentaire avant ni après.\nModification : ${mod[2]}\n\nDocument actuel :\n${a.versions.at(-1).contenu}`; }
      else consigne = `${savoir}Écris le document demandé, complet et prêt à l’emploi, en Markdown propre (titre # en première ligne). Pas de phrase d’introduction ni de conclusion hors du document.\nDemande : ${demande}`;
      const surPC = !!mod && !!A.lire(mod[1]).meta?.prive; // né d'un travail gardé sur ton PC : ses retouches y restent aussi
      const texte = await rediger(consigne, { repli: null, tache: demande, critique: false, ...(surPC ? { enLigne: false } : {}) });
      if (!texte && veutLettre && !mod) return lettreSansCerveau(brut, { panne: true });
      if (!texte && surPC) return { texte: 'Ce document contient le travail d’un projet que je garde sur ton PC, et aucune IA n’y tourne en ce moment. Ouvre Ollama, puis redemande-moi.', humeur: 'explique' };
      if (!texte) return { texte: 'Mon cerveau ne répond pas pour l’instant. Réessaie dans un moment.', humeur: 'desole' };
      const art = mod ? A.nouvelleVersion(mod[1], texte, mod[2], undefined, { titre: A.lire(mod[1]).meta?.papier ? A.lire(mod[1]).titre : '' }) : A.creer({ contenu: P.estLibre(demande) ? P.sansFaux(texte, demande) : texte, titre: P.titreLibre(texte, demande), session: sessionId, projet, consigne: demande, ...(P.estLibre(demande) ? { meta: { papier: 'libre' } } : {}) });
      return { texte: mod ? `C’est modifié (version ${art.versions}).` : `Voici ton document « ${art.titre} ». Ouvre-le à côté, demande-moi des changements en une phrase${projet ? ', ou enregistre-le dans le projet' : ''}.${/\[[^\]\n]{2,90}\]/.test(P.estLibre(demande) ? P.sansFaux(texte, demande) : texte) ? ' Ce que je ne sais pas est entre crochets.' : ''}`, artefact: art, humeur: 'joie' };
    }
  }
  // ---------- Programmer une publication (Postiz) : toujours une carte à valider ----------
  if (/^(programme|planifie|publie|poste)\s+(un |une |ce |cette |mon |ma )?(post|publication|statut|vid[ée]o|reel|short|message)/i.test(brut.trim())) {
    const C = await import('./connecteurs.mjs');
    let canaux; try { canaux = await C.canaux(); } catch { return { texte: 'Pour programmer tes publications, branche Postiz (un seul compte pour TikTok, YouTube, Instagram, Facebook, LinkedIn, X…). Va dans Paramètres › Connecteurs : je te guide.', ouvrirParametres: 'connecteurs', humeur: 'explique' }; }
    const t = brut.trim(), texte = /:\s*([\s\S]+)$/.exec(t)?.[1]?.trim();
    const voulus = canaux.filter(c => new RegExp(`\\b(${c.type}|${(c.nom || '').split(' ')[0]})\\b`, 'i').test(t));
    const cibles = voulus.length ? voulus : canaux;
    const h = /(\d{1,2})\s*h\s*(\d{2})?/i.exec(t), j = /(\d{1,2})\/(\d{1,2})/.exec(t);
    let date = null;
    if (h || /demain|aujourd/i.test(t) || j) { const d = new Date(); if (/demain/i.test(t)) d.setDate(d.getDate() + 1); if (j) { d.setMonth(Number(j[2]) - 1); d.setDate(Number(j[1])); } d.setHours(h ? Number(h[1]) : 18, h?.[2] ? Number(h[2]) : 0, 0, 0); date = d.toISOString(); }
    if (!texte) return { texte: 'Que veux-tu publier ? Écris « programme un post TikTok demain 18h : ton texte ». Je peux aussi te l’écrire : dis « écris un post sur … ».', humeur: 'question' };
    const [carte] = ajouterCartes([{ module: 'publications', titre: `Publier sur ${cibles.map(c => c.nom).join(', ')}${date ? ` le ${new Date(date).toLocaleString('fr-FR', { dateStyle: 'medium', timeStyle: 'short' })}` : ' maintenant'}`, resume: texte.slice(0, 280), details: [texte], besoinReseau: true, donnees: { texte, date, canaux: cibles } }]);
    return { texte: 'C’est prêt. Relis la carte : je ne publie qu’après ton oui.', carte: carte?.id, humeur: 'explique' };
  }
  { const sk = /^ajoute (les )?skills? remotion(?: puis (.+))?$/i.exec(brut.trim()); if (sk) return ajouterSkillsRemotion(sk[2]); }
  { const pc = /^pi[eè]ce ([\w,-]+) : (.+)$/i.exec(brut.trim()); if (pc) return agirSurPiece(pc[1], pc[2]); }
  if (/zap+ier/i.test(brut)) return ACTIONS.zapier(brut);
  if (/\b(mcp|skills?)\b/i.test(brut) && /(test|v[ée]rifi|analys|examin|audit|utilis|branch|install)/i.test(brut) && !/de quoi as-tu besoin/i.test(brut)) return ACTIONS.atelier(brut, chemin);
  // Une question (« chaque jour combien de mails je reçois ? ») n'est pas une routine : même filtre que estDemandeRoutine.
  if (((/\broutines?\b|chaque (matin|jour|soir)|tous les (matins|jours|soirs)/i.test(brut) && !estQuestionRoutine(brut)) || estDemandeRoutine(brut))) return ACTIONS.routine(brut);
  if (/linked?in/i.test(brut)) return ACTIONS.linkedin(brut);

  // « Je suis graphiste », « je fais du montage » : Léo retient ton métier et t'équipe.
  const t0 = String(message || '').trim();
  if (!raconte && /^(je suis|je fais|je travaille|je bosse|mon metier|mon métier|je veux faire|je debute|je débute)/i.test(t0)) {
    const [m] = deviner(t0);
    if (m) {
      const cfg = config();
      const metiers = [...new Set([...(cfg.profil.metiers || []), m.metier])];
      const { ecrireJson, lireJson } = await import('./store.mjs');
      const brut = lireJson('config.json', {});
      ecrireJson('config.json', { ...brut, profil: { ...(brut.profil || {}), metiers } });
      const r = await preparer('boutique');
      const outils = outilsDuMetier(m.metier);
      const gratuits = outils.filter(o => o.prix === 'gratuit').map(o => o.nom), payants = outils.filter(o => o.prix !== 'gratuit').map(o => o.nom);
      return { texte: `Noté : ${m.nom}. Pour ça, je te conseille en gratuit : ${gratuits.join(', ') || 'rien de spécial'}${payants.length ? `. Et si tu veux aller plus loin (payant, c’est toi qui choisis) : ${payants.join(', ')}` : ''}. Tout est dans l’onglet Équipement${r.ajoutees.length ? ', et je t’ai préparé les cartes' : ''}.`, carte: r.ajoutees[0]?.id, humeur: 'joie' };
    }
  }

  // Une tâche de métier (« dessine un logo », « monte cette vidéo », un fichier ou un lien en exemple) :
  // Léo voit ce qu'il a, ce qui manque, et pilote l'outil s'il a un cerveau local.
  const metierTache = deviner(t0)[0];
  // « Écris un mail à… », « supprime mes vieux mails », « crée un dossier pour… » ne sont pas des travaux de graphiste : le tri appris passe avant.
  if (metierTache && (apres === null || apres === 'panne' || butSur) && !Routeur.estCommandeSure(t0, { chemin })) {
    const v = (await import('./entraineur/entraineur.mjs')).butAppris(t0);
    const rb = v && v.sur >= 0.8 && !['video', 'boutique', 'question'].includes(v.but) && await lancerBut(v.but, t0, { id, sansCartes, chemin });
    if (rb) return rb;
  }
  if (metierTache && !questionSure && /\b(dessine|dessiner|cree|crée|créer|fais|fait|monte|monter|retouche|retoucher|genere|génère|anime|modelise|modélise|edite|édite|coupe|sous-titre)\b|https?:\/\/|\.[a-z0-9]{2,4}\b/i.test(t0)) {
    const r = await outilBranche(t0, metierTache); if (r) return r;
    // Pas de catalogue d'outils ici : avec un cerveau, il fait le travail plus bas ; sans cerveau, une seule chose manque, et Léo la dit.
    if (apres === 'panne') return { texte: 'Mon cerveau ne répond pas pour l’instant. Redemande-le-moi dans un moment, et je m’y mets.', humeur: 'desole' };
    if (!(await cerveauDispo())) return { texte: 'Je peux m’y mettre, il ne me manque qu’une chose : un cerveau. Le plus simple est gratuit, et je te guide.', choix: ['Brancher un cerveau en ligne'], humeur: 'explique' };
  }

  // Une question ou « cherche… » : Léo fait une vraie recherche (sur ta machine si tu parles de fichiers, sinon sur le web).
  const t = String(message || '').trim();
  // « Explique-moi la politique aux États-Unis » demande une chose du monde, pas ce que Léo sait faire.
  const aExpliquer = c.meilleure.id === 'aide' && !parleDeLeo(t) && (await import('./animation/demande.mjs')).aExpliquer(t);
  const question = aExpliquer || /\?\s*$|^(re)?cherch|^trouv|^c ?['’]?est quoi|^qu ?['’]?est.ce que|^qui (est|a)|^comment|^pourquoi|^combien|^quel|\b(lien|site) officiel/i.test(t) && !PAPOTE.test(t);
  // Séance 24 : une question sur le monde (prix, tarif, coût, horaires, météo, taux, lien officiel) part chercher
  // des sources vérifiées, même si elle a été comprise comme « ce que Léo sait faire ». « Aujourd'hui » ou
  // « en ce moment » seuls ne suffisent pas, et une phrase qui parle de Léo (« tu peux… », « comment je t'utilise ») reste de l'aide.
  // Une phrase qui parle de Léo lui-même (« combien tu coûtes ? », « c'est quoi tes tarifs ? ») ne part jamais sur le web.
  const monde = questionMonde(t);
  // Séance 27 : en mode rechercher, toute phrase qui n'est pas une demande sûre part chercher des sources.
  let modeActif = null; try { modeActif = id ? (await import('./sessions.mjs')).conversation(id).mode : null; } catch {}
  const enRecherche = modeActif === 'rechercher' && t.length > 2 && !parleDeLeo(t) && (c.certitude !== 'sur' || ['capacites', 'aide'].includes(c.meilleure.id));
  // Une question d'actualité (actualite.mjs) part toujours chercher du récent, même sans point d'interrogation.
  // Ce qui est ouvert ou valable aujourd'hui (« quelles bourses sont ouvertes actuellement ? ») aussi, mais sans jeter les pages plus anciennes.
  let type = typeDeQuestion(t);
  if (type === 'valable' && Routeur.actionAvantValable(c, t)) type = null; // « trouve-moi un stage ouvert à Douala » : son action emploi
  const actu = type === 'nouvelles', valable = type === 'valable';
  let accord = false;
  // Sans cerveau (ou s'il ne répond pas) : le tri appris reconnaît ta demande dite autrement ou avec des fautes,
  // après toutes les règles exactes de Léo, et seulement s'il est plus sûr que le trieur de mots.
  if ((apres === null || apres === 'panne' || butSur) && !type && !enRecherche && !(monde && !parleDeLeo(t)) && !Routeur.estCommandeSure(t, { chemin })) {
    const v = (await import('./entraineur/entraineur.mjs')).butAppris(t, c);
    // Le tri appris et le trieur de mots sont d'accord : c'est cette action, pas une question pour le web.
    accord = !!v && v.but === c.meilleure.id && c.certitude !== 'faible';
    const rb = v && !accord && await lancerBut(v.but, t, { id, sansCartes, chemin, dire: v.sur < 0.85 });
    if (rb) return rb;
    // Une longue phrase dont il n'est pas sûr : il propose les demandes les plus probables, plutôt que de lancer autre chose.
    const doute = !v && !/(?<![\p{L}])(?:re)?cherche|web|internet/iu.test(t) && (await import('./entraineur/entraineur.mjs')).hesiter(t, c);
    if (doute?.length) {
      const { bouton } = await import('./entraineur/buts.mjs'), choix = [...new Set(doute.map(b => bouton(b, Routeur.actionCerveau(b)?.phrase)).filter(Boolean))];
      if (choix.length) return { texte: 'Je veux être sûr de bien t’aider. Tu veux plutôt l’une de ces choses ? Sinon, dis-le-moi en une phrase plus courte.', choix, humeur: 'question', doute };
    }
  }
  if (enRecherche || type || (question && !accord && !parleDeLeo(t) && (c.certitude !== 'sur' || questionSure || aExpliquer || (monde && ['capacites', 'aide'].includes(c.meilleure.id))))) {
    const local = !type && /fichier|document|dossier|sur mon (pc|ordi)|chez moi|mes notes|mon cv/i.test(t);
    const sujet = t.replace(/^(re)?cherche[rz]?\s*(sur le web|sur internet|en ligne)?\s*:?\s*/i, '');
    if (local) {
      etape('fichiers', 'Je cherche dans tes dossiers…');
      const r = await rechercheLocale(sujet);
      etape('fichiers', r.resultats.length ? `${r.resultats.length} fichier${r.resultats.length > 1 ? 's' : ''} trouvé${r.resultats.length > 1 ? 's' : ''}` : 'Rien trouvé dans tes dossiers', 'fait');
      return { texte: r.resultats.length ? `Voici ce que j’ai trouvé sur ta machine :\n${r.resultats.slice(0, 6).map(x => `• ${x.fichier}${x.extrait ? ` (${x.extrait})` : ''}`).join('\n')}` : 'Rien de proche dans tes dossiers autorisés. Tu veux que je cherche sur le web ?', humeur: 'explique' };
    }
    // Comme chercherMasque (reflexion.mjs) : une clé ou un secret collé par erreur ne part pas au moteur de recherche.
    const requete = (await import('./memoire.mjs')).masquer(sujet);
    // Avec un cerveau branché : il cherche ET répond en gardant le fil de l'échange. Sans source vérifiée,
    // il répond quand même et dit clairement que ce n'est pas vérifié (reflexion.mjs), au lieu d'une impasse.
    const dispo = !sansRelance && await cerveauDispo(); // « auto » sans cerveau trouvé compte comme « pas de cerveau »
    if (dispo) {
      const libre = await (await import('./reflexion.mjs')).repondreLibre({ message, idSession: id, sansCartes, forcerRecherche: true, actualitePermise: !!type })
        .catch(e => { noterErreur('discussion', e, { details: { etape: 'question avec recherche' } }); return null; });
      if (libre && !libre.vide) return libre;
    }
    // Actualité : le sujet seul part au moteur (sans « quoi de neuf », « ces derniers temps »), 5 pages lues et datées.
    etape('web', actu ? 'Je cherche l’actualité sur le web…' : valable ? 'Je cherche ce qui est ouvert ou valable aujourd’hui…' : 'Je cherche sur le web…');
    const surValable = async sujet => rechercheValable((await import('./memoire.mjs')).masquer(sujet), { langue: langue(t), ouverture: demandeOuverture(t) });
    const Ap = await import('./approfondie.mjs');
    if (valable && demandeOuverture(t) && Ap.demandeAppel(t)) return Ap.repondreApprofondi({ message: requete, sujet: requeteValable(t), ouverture: true, masquer: (await import('./memoire.mjs')).masquer });
    let r = valable ? await surValable(requeteValable(t)) : actu ? await rechercheActualite((await import('./memoire.mjs')).masquer(requeteActualite(t)), { langue: langue(t) }) : await rechercheWeb(requete);
    // Rien du dernier mois : ce qui reste vrai aujourd'hui, avec les dates, plutôt qu'un refus.
    if (actu && !r.resultats?.length && !r.horsLigne && !r.moteurEnPanne) { const v = await surValable(requeteActualite(t)); if (v.resultats?.length) r = { ...v, repli: true }; }
    { const n = r?.resultats?.length || 0; etape('web', n ? `J’ai lu ${n} page${n > 1 ? 's' : ''}` : 'Rien trouvé sur le web', 'fait'); }
    // Contrat de sources.mjs : { texte, sources? } — liens déjà vérifiés, clé absente s'il n'y en a aucun.
    // Ta phrase est tapée par toi : un lien que tu as donné toi-même reste permis dans la réponse.
    const s = await synthese(requete, r, { autorises: [requete] });
    if (s.sources?.length) return { ...s, humeur: 'explique' };
    if (r.actualite || r.valable) return { texte: s.texte, humeur: 'question' }; // « rien de récent » : pas de « je te répondrai quand même »
    const sansCerveau = apres === 'panne' ? ' Mon cerveau ne m’a pas répondu non plus (hors ligne ou quota épuisé).'
      : apres === 'vide' ? ' Mon cerveau n’a pas trouvé de réponse fiable non plus.'
      : apres === 'regle' ? (texteRouteur ? `\n\n${texteRouteur}` : '')
      : !dispo
      ? (modeActif === 'rechercher' ? ' Sans cerveau, je sais seulement chercher. Branche un cerveau gratuit : je rédigerai la réponse à partir des sources vérifiées.' : ' Sans cerveau, je sais seulement chercher. Branche un cerveau gratuit : je te répondrai en te disant ce qui n’est pas vérifié.')
      : ' Mon cerveau ne m’a pas répondu non plus (hors ligne ou quota épuisé).';
    return { texte: s.texte + sansCerveau, humeur: 'question', choix: !dispo && !sansRelance ? ['Brancher un cerveau en ligne'] : [] };
  }

  // Un chemin de dossier tout seul veut presque toujours dire : regarde ce dossier.
  if (chemin && (c.meilleure.id === 'pc' || c.certitude === 'faible')) {
    const r = await ACTIONS.pc(message, chemin);
    return { ...r, texte: `Je regarde ce dossier. ${r.texte}` };
  }
  // Une vraie phrase (pas une demande courte) comprise seulement « à peu près » : avec un cerveau branché,
  // Léo réfléchit à la phrase entière au lieu de répondre par un modèle de phrase.
  const phraseLongue = c.certitude === 'probable' && t.split(/\s+/).length > 6 && config().ia.fournisseur !== 'aucune';
  // L'action comprise. Pas sûr à 100 % : il dit ce qu'il a compris, pour que tu voies tout de suite s'il se trompe.
  const actionComprise = async () => {
    // Séance 28 : déjà fait ces derniers jours ? Léo le dit d'abord (le bouton, phrase exacte, relance sans redemander).
    const ac = Routeur.actionCerveau(c.meilleure.id);
    const deja = ac?.risque === 'carte' && !Routeur.estPhraseExacte(message) ? Routeur.dejaFait(ac.id) : null;
    if (deja) return { texte: `Je l’ai déjà fait le ${deja.quand} (« ${deja.titre} »). Je refais ?`, choix: [ac.phrase], relance: ac.phrase, humeur: 'question', dejaFait: deja };
    const r = await ACTIONS[c.meilleure.id](message, chemin);
    if (c.certitude === 'probable' && !['salut', 'merci'].includes(c.meilleure.id)) return { ...r, texte: `J’ai compris : « ${c.meilleure.phrase} ». ${r.texte}`, choix: c.autres.map(x => x.phrase) };
    return r;
  };
  // « Mon fils a de la fièvre » : la santé d'une personne, jamais un bilan de l'ordinateur (parle.mjs). Avec un cerveau, il répond lui-même.
  const malade = santeDeQuelquun(message) && (c.meilleure?.id === 'sante' || MALADE.test(message));
  if (malade && !/assurance|mutuelle|centre|carte|m[ée]tier|minist[èe]re|(?<!\p{L})(?:[ée]cri[st]|r[ée]dige)/iu.test(message) && !await cerveauDispo()) return { ...SANS_MEDECIN };
  if (c.certitude !== 'faible' && !phraseLongue && !malade) return actionComprise();
  // Conversation libre : Léo réfléchit avec l'IA (échange en cours, décisions, recherche web) : voir reflexion.mjs.
  const fournisseur = config().ia.fournisseur;
  const libre = fournisseur === 'aucune' || apres === 'panne' ? null : apres === 'vide' ? { vide: true }
    : apres === 'regle' ? (texteRouteur ? { texte: texteRouteur, humeur: 'explique', comprisPar: 'cerveau' } : { vide: true }) : await (await import('./reflexion.mjs')).repondreLibre({ message, idSession: id, sansCartes })
    .catch(e => { noterErreur('discussion', e, { details: { etape: 'réfléchir avec l’IA' } }); return null; });
  if (libre && !libre.vide) return libre;
  // Phrase longue sans réflexion utilisable : on revient à ce qu'il avait compris.
  if (phraseLongue) return actionComprise();
  // Il hésite : il ne dit pas "je n'ai pas compris", il propose les pistes les plus proches.
  const pistes = [c.meilleure, ...c.autres].filter(x => x.score > 0).map(x => x.phrase);
  const choix = [...new Set([...pistes, 'Voir ce qui m’attend', 'Trier mes mails', 'Faire de la place sur mon ordinateur'])].slice(0, 3);
  // Le cerveau a répondu, mais rien de fiable (même après la recherche) : il le dit, sans parler de cerveau absent.
  if (libre?.vide) return { texte: 'Je n’ai pas trouvé de réponse fiable à ça. Tu peux reformuler, ou partir d’une de ces pistes.', humeur: 'question', choix };
  // Aucun cerveau n'a répondu : il dit honnêtement pourquoi (pas branché, ou injoignable / quota épuisé).
  const pourquoi = fournisseur === 'aucune' ? 'Sans cerveau branché, je' : 'Mon cerveau ne m’a pas répondu (il est éteint, occupé ou sans connexion), alors je';
  return { texte: `Je veux être sûr de bien t’aider. ${pourquoi} ne comprends que les demandes simples. Tu penses plutôt à l’une de ces choses ? Ou branche un cerveau gratuit pour qu’on discute vraiment.`, humeur: 'question', choix: [...choix.slice(0, 2), 'Brancher un cerveau en ligne'] };
}

// Le lion relance : il pose une question utile selon ce qui s'est passé (ou pas).
export function relance() {
  const g = guides.vue(); if (g) return { texte: `On en était là :\n${guides.formuler(g)}`, guide: g, humeur: 'question' };
  try { const rr = rapportRoutine(); if (rr) return { texte: rr.texte, humeur: 'joie', notifier: true }; } catch {}
  if (estVide(lireProfil())) return { texte: 'Bienvenue ! Je ne te connais pas encore. Pas d’inquiétude : je peux tout apprendre de tes IA. Branche-moi à Claude ou ChatGPT et dis-leur « Présente-moi à Léo ».', humeur: 'joie', choix: ['Comment me présenter à Léo ?'] };
  const act = lireJson('activite.json', {});
  const jours = k => act[k] ? (Date.now() - act[k]) / 864e5 : Infinity;
  const n = enAttente().length;
  if (n >= 3) return { texte: `${n} décisions t’attendent. On les fait ensemble ? Ça prend deux minutes.`, carte: enAttente()[0].id, humeur: 'question' };
  if (jours('emploi') > 2 && config().profil.competences.length) return { texte: 'Je n’ai pas cherché d’offres depuis un moment. Je regarde ce qui est sorti ?', humeur: 'question', choix: ['Chercher des offres d’emploi'] };
  if (jours('pc') > 7) return { texte: 'Ton PC commence peut-être à se remplir. Je fais un tour dans tes Téléchargements ?', humeur: 'question', choix: ['Faire de la place sur mon ordinateur'] };
  if (jours('mails') > 3) return { texte: 'Tes mails s’accumulent sûrement. Je les range par expéditeur ?', humeur: 'question', choix: ['Trier mes mails'] };
  const h = new Date().getHours();
  return { texte: h < 12 ? 'Bonne journée ! Dis-moi ce qui te pèse, je m’en occupe.' : h < 18 ? 'Je suis là si tu veux que je prenne une corvée.' : 'Avant de finir la journée, un petit point sur ce qui t’attend ?', humeur: 'content' };
}

// ---------- Fichiers joints (comme dans Claude) ----------
// Léo regarde ce que tu lui donnes, dit ce qu'il voit, et propose quoi en faire, sans jamais toucher à l'original.
async function repondrePieces(message, jointes) {
  if (demandeNuisible(message)) return refusNuire(message); // même règle avec un fichier joint (avant tout appel à l'IA)
  const P = await import('./pieces.mjs');
  const demande = message.replace(/^(regarde|voici|tiens|analyse)( [çc]a| ce fichier| cette vid[ée]o)?[ .!:]*$/i, '').trim();
  // Séance 29 : une question sur le contenu passe par documents/parcours.mjs (le document reste sur le PC). Ici : quoi en faire.
  const lignes = [], choix = [];
  for (const p of jointes) {
    const info = await P.sonder(p), taille = p.taille < 1024 ? p.taille + ' octets' : p.taille < 1048576 ? Math.round(p.taille / 1024) + ' Ko' : (p.taille / 1048576).toFixed(p.taille > 10485760 ? 0 : 1) + ' Mo';
    if (p.type === 'video') {
      const st = await studioVideo(p, demande);
      if (st) return st;
      lignes.push(info ? `🎬 « ${p.nom} » : ${P.dureeLisible(info.duree)}, ${info.largeur}×${info.hauteur}${info.vertical ? ' (vertical : parfait pour TikTok et Reels)' : ''}, ${info.son ? 'avec du son' : 'sans son'}, ${taille}.` : `🎬 « ${p.nom} » (${taille}).`);
      choix.push({ label: 'Extraire le son en MP3', valeur: `pièce ${p.id} : extraire le son` }, { label: 'La ranger dans mes Vidéos', valeur: `pièce ${p.id} : ranger` });
    } else if (p.type === 'audio') {
      lignes.push(`🎵 « ${p.nom} »${info ? ` : ${P.dureeLisible(info.duree)}` : ''}, ${taille}.`);
      choix.push({ label: 'Le ranger dans ma Musique', valeur: `pièce ${p.id} : ranger` });
    } else if (p.type === 'image') {
      lignes.push(`🖼️ « ${p.nom} », ${taille}.`); choix.push({ label: 'La ranger dans mes Images', valeur: `pièce ${p.id} : ranger` });
    } else {
      const t = P.texteDe(p);
      lignes.push(`📄 « ${p.nom} », ${taille}${t ? `, ${t.split('\n').length} ligne(s). Début : « ${t.trim().slice(0, 140).replace(/\s+/g, ' ')}… »` : ''}.`);
      choix.push({ label: 'Le ranger dans mes Documents', valeur: `pièce ${p.id} : ranger` });
    }
  }
  choix.push({ label: 'Retiens ce fichier pour plus tard', valeur: `pièce ${jointes.map(p => p.id).join(',')} : retenir` });
  const intro = jointes.length > 1 ? `J’ai bien reçu tes ${jointes.length} fichiers :` : 'J’ai bien reçu ton fichier :';
  return { texte: `${intro}\n${lignes.join('\n')}${demande ? `\n\nTu m’as demandé : « ${demande} ».` : ''}`, formulaire: { question: 'Qu’est-ce que j’en fais ?', choix: choix.slice(0, 6), autre: 'Ou dis-moi ce que tu veux en faire…' }, humeur: 'joie' };
}

// « pièce <id> : extraire le son / ranger / retenir » (envoyé par les boutons du formulaire)
export async function agirSurPiece(ids, action) {
  const P = await import('./pieces.mjs');
  const l = P.pieces(ids.split(','));
  if (!l.length) return { texte: 'Je ne retrouve plus ce fichier joint. Renvoie-le-moi.', humeur: 'desole' };
  const { homedir } = await import('node:os'), { join, parse } = await import('node:path'), { copyFile, mkdir } = await import('node:fs/promises');
  const { nomLibre } = await import('./annuler.mjs');
  if (/retenir/i.test(action)) {
    const M = await import('./memoire.mjs'); M.ajouterLecon(`Fichier(s) gardé(s) pour plus tard : ${l.map(p => `${p.nom} (${p.chemin})`).join(', ')}`, { source: 'toi' });
    return { texte: `C’est retenu. Dans n’importe quelle discussion, dis « le fichier ${parse(l[0].nom).name} » et je saurai de quoi tu parles.`, humeur: 'joie' };
  }
  const p = l[0];
  if (/ranger/i.test(action)) {
    const rep = { video: 'Videos', audio: 'Music', image: 'Pictures' }[p.type] || 'Documents';
    await mkdir(join(homedir(), rep), { recursive: true });
    const vers = nomLibre(join(homedir(), rep, p.nom)); await copyFile(p.chemin, vers);
    return { texte: `C’est fait : « ${p.nom} » est rangé dans tes ${{ Videos: 'Vidéos', Music: 'Musique', Pictures: 'Images' }[rep] || 'Documents'}.`, fichiers: [{ nom: parse(vers).base, chemin: vers, type: p.type, taille: p.taille, modifie: Date.now(), dossier: join(homedir(), rep) }], humeur: 'joie' };
  }
  if (/montage express/i.test(action)) {
    const S = await import('./studio.mjs');
    try { const a = await S.analyser(p.chemin, p.nom); const t = S.monterExpress(a); return { texte: 'Je monte ta vidéo : je coupe les blancs, je règle le son' + (a.vertical ? '' : ', je la mets au format TikTok') + '. Suis l’avancement ici.', travail: t, humeur: 'reflechit' }; }
    catch (e) { return besoinFfmpeg(e); }
  }
  if (/montage anim/i.test(action)) {
    const titre = /titre=(.*)$/i.exec(action)?.[1]?.trim();
    if (titre === undefined) return { texte: 'Super. Quel titre j’affiche au début de la vidéo ?', formulaire: { question: 'Le titre d’ouverture', choix: [{ label: joli(p.nom), valeur: `pièce ${p.id} : montage animé titre=${joli(p.nom)}` }, { label: 'Pas de titre, juste la vidéo', valeur: `pièce ${p.id} : montage animé titre=-` }], autre: 'Écris ton titre…', modele: `pièce ${p.id} : montage animé titre={}` }, humeur: 'question' };
    const S = await import('./studio.mjs'), A = await import('./modules/atelier.mjs');
    const manquent = Object.keys(S.SKILLS).slice(0, 2).filter(n => !A.skills().some(x => x.nom === n));
    if (manquent.length) return guideSkills(manquent, `pièce ${p.id} : montage animé titre=${titre}`);
    try { const a = await S.analyser(p.chemin, p.nom); const t = S.montageAnime(a, { titre: titre === '-' ? ' ' : titre }); return { texte: 'C’est parti pour le montage animé : titre qui s’anime, zooms doux, coupes des blancs, sous-titres mot à mot, fin et barre de progression. La 1re fois, j’installe Remotion : compte quelques minutes.', travail: t, humeur: 'reflechit' }; }
    catch (e) { return besoinFfmpeg(e); }
  }
  if (/son|audio|mp3/i.test(action)) {
    const { execFile } = await import('node:child_process');
    const sortie = nomLibre(join(homedir(), 'Music', parse(p.nom).name + '.mp3'));
    await mkdir(join(homedir(), 'Music'), { recursive: true });
    const ok = await new Promise(res => execFile('ffmpeg', ['-y', '-i', p.chemin, '-vn', '-q:a', '2', sortie], { windowsHide: true, timeout: 10 * 60e3 }, e => res(!e)));
    if (!ok) {
      ajouterCartes([{ module: 'boutique', cle: 'outil:ffmpeg', titre: 'Installer FFmpeg ?', resume: 'L’outil gratuit qui lit et transforme toutes les vidéos et tous les sons. Léo en a besoin pour extraire le son, couper et monter tes vidéos. Gratuit.', details: ['https://ffmpeg.org', 'Commande : winget install Gyan.FFmpeg'], prix: 'gratuit', besoinReseau: true, donnees: { id: 'ffmpeg' } }]);
      return { texte: 'Pour ça, il me faut FFmpeg (gratuit, 1 minute à installer). Je t’ai mis la carte « Installer FFmpeg ? » : dis oui, puis redemande-moi.', humeur: 'explique' };
    }
    const { statSync } = await import('node:fs');
    return { texte: `C’est fait : le son est dans ta Musique.`, fichiers: [{ nom: parse(sortie).base, chemin: sortie, type: 'audio', taille: statSync(sortie).size, modifie: Date.now(), dossier: join(homedir(), 'Music') }], humeur: 'joie' };
  }
  return { texte: 'Dis-moi ce que tu veux faire de ce fichier.', humeur: 'question' };
}

// ---------- Studio vidéo ----------
const joli = n => { const b = n.replace(/\.[^.]+$/, '').replace(/[_\-.]+/g, ' ').replace(/\b(vid|img|video|mov|dsc|pxl)\s?\d+.*$/i, '').trim(); return b.length > 2 ? b.charAt(0).toUpperCase() + b.slice(1, 50) : 'Ma vidéo'; };
function besoinFfmpeg(e, photos = false) {
  if (e?.code !== 'FFMPEG_ABSENT') return { texte: e.message, humeur: 'desole' };
  ajouterCartes([{ module: 'boutique', cle: 'outil:ffmpeg', titre: 'Installer FFmpeg ?', resume: 'L’outil gratuit qui lit, coupe et monte toutes les vidéos. Léo en a besoin pour regarder et monter tes vidéos. Gratuit.', details: ['https://ffmpeg.org', 'Commande : winget install Gyan.FFmpeg'], prix: 'gratuit', besoinReseau: true, donnees: { id: 'ffmpeg' } }]);
  if (photos) return { texte: 'Pour fabriquer cette vidéo, il ne me manque qu’une chose, gratuite. Accepte la carte que je viens de préparer, puis redemande-le-moi.', humeur: 'explique' };
  return { texte: 'Pour regarder et monter tes vidéos, il me faut FFmpeg (gratuit, 1 minute). Je t’ai mis la carte « Installer FFmpeg ? » : dis oui, puis renvoie-moi la vidéo.', humeur: 'explique' };
}
async function studioVideo(p, demande) {
  const S = await import('./studio.mjs'), A = await import('./modules/atelier.mjs');
  let a; try { a = await S.analyser(p.chemin, p.nom); } catch (e) { return besoinFfmpeg(e); }
  const d = S.diagnostic(a, A.skills().map(x => x.nom));
  const choix = [];
  if (d.idees.includes('couper-blancs') || d.idees.includes('son') || d.idees.includes('vertical')) choix.push({ label: `Montage express : ${[d.idees.includes('couper-blancs') && 'couper les blancs', d.idees.includes('son') && 'monter le son', d.idees.includes('vertical') && 'format TikTok'].filter(Boolean).join(', ') || 'nettoyer'} (1 min)`, valeur: `pièce ${p.id} : montage express` });
  choix.push({ label: 'Montage animé : titre, zooms, sous-titres mot à mot', valeur: `pièce ${p.id} : montage animé` });
  if (a.son) choix.push({ label: 'Extraire le son en MP3', valeur: `pièce ${p.id} : extraire le son` });
  choix.push({ label: 'La ranger dans mes Vidéos', valeur: `pièce ${p.id} : ranger` });
  const skills = d.manquent.length ? `\n\nPour le montage animé, il me faut ${d.manquent.length === 1 ? 'une skill' : `${d.manquent.length} skills`} : ${d.manquent.map(n => S.SKILLS[n].nom).join(' et ')}. Je te montre comment je les ajoute quand tu choisis cette option : un clic suffit.` : '\n\nJ’ai déjà les skills Remotion : je peux faire le montage animé tout de suite.';
  return { texte: `J’ai regardé ta vidéo « ${a.nom} » :\n${d.constats.map(c => '• ' + c).join('\n')}${demande ? `\n\nTu m’as demandé : « ${demande} ».` : ''}${skills}`, formulaire: { question: 'Je fais quoi ?', choix, autre: 'Ou décris le montage que tu veux…' }, humeur: 'joie' };
}
// Les skills qui manquent : Léo montre comment il les ajoute (source officielle, banc d'essai, ton oui), puis le fait en un clic.
function guideSkills(noms, ensuite) {
  return {
    texte: `Pour ce montage, j’ai besoin ${noms.length > 1 ? 'de ces skills' : 'de cette skill'} (des « savoir-faire » que j’apprends) :\n${noms.map(n => `• ${SKILLS_NOMS[n] || n}`).join('\n')}\n\nComment je les ajoute :\n1. Je les prends sur le GitHub officiel de Remotion (remotion-dev/skills).\n2. Je les passe à mon banc d’essai : je lis tout, je cherche le code dangereux, je donne une note.\n3. Je les garde chez moi : je m’en sers, et tes autres IA aussi (Claude, ChatGPT…) via Léo.\n\nTu veux les ajouter maintenant ?`,
    illustration: 'ajout-skill',
    formulaire: { question: 'J’ajoute les skills ?', choix: [{ label: 'Oui, ajoute-les et lance le montage', valeur: `ajoute les skills remotion puis ${ensuite}` }, { label: 'Oui, ajoute-les seulement', valeur: 'ajoute les skills remotion' }, { label: 'Non, fais plutôt un montage express', valeur: ensuite.replace(/montage animé.*$/, 'montage express') }], autre: false },
    humeur: 'explique',
  };
}
const SKILLS_NOMS = { 'remotion-best-practices': 'Remotion (le savoir-faire) : animations, titres, transitions, rendu', 'remotion-captions': 'Remotion Sous-titres : écrire ce qui est dit et l’afficher mot à mot', 'remotion-multimedia': 'Remotion Multimédia : couper, recadrer, accélérer', 'remotion-create': 'Remotion Nouveau projet : partir de zéro' };
export async function ajouterSkillsRemotion(ensuite) {
  const S = await import('./studio.mjs'), A = await import('./modules/atelier.mjs'), T = await import('./travaux.mjs');
  const t = T.creer('Ajout des skills Remotion', { type: 'skills', etapes: ['Je télécharge depuis GitHub (officiel)', 'Je passe chaque skill au banc d’essai', 'Je les installe chez moi'], indice: 0 });
  (async () => {
    try {
      const src = await S.telechargerSkills(t);
      t.indice = 1; T.etape(t, 'Banc d’essai…', 55);
      const { cpSync, mkdirSync, existsSync } = await import('node:fs'), { join } = await import('node:path');
      const ok = [], refus = [];
      for (const n of Object.keys(S.SKILLS)) {
        if (!existsSync(join(src, n))) continue;
        const r = A.examinerSkill(join(src, n));
        T.etape(t, `${n} : ${r.verdict.note}/100`);
        if (r.verdict.utilisable) ok.push(`${n} (${r.verdict.note}/100)`); else { refus.push(n); continue; }
        mkdirSync(A.dossierSkills(), { recursive: true });
        cpSync(join(src, n), join(A.dossierSkills(), n), { recursive: true });
      }
      t.indice = 2;
      t.suite = ensuite || null;
      T.finir(t, ok.length > 0, ok.length ? `Skills ajoutées : ${ok.join(', ')}.${refus.length ? ` Refusées au banc d’essai : ${refus.join(', ')}.` : ''}` : 'Aucune skill n’a passé le banc d’essai.');
    } catch (e) { T.finir(t, false, e.message); }
  })();
  return { texte: 'Je m’en occupe. Regarde : je te montre chaque étape.', travail: t, humeur: 'reflechit' };
}
