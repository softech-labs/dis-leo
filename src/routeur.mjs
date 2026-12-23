// Séance 28 : le cerveau décide d'abord.
// Avec un cerveau branché, chaque message part au cerveau avec la liste des actions de Léo (ci-dessous).
// Le cerveau répond librement, comme ChatGPT ou Claude, ou choisit UNE action (ligne « ACTION: id », lue par reflexion.mjs).
// Sans cerveau (ou s'il ne répond pas), le trieur de phrases (comprendre.mjs) et les règles de discussion.mjs font comme avant.
// Ce qui ne part JAMAIS au cerveau d'abord (estCommandeSure) : les commandes exactes, les boutons et formulaires de Léo,
// et les mots très courts (« salut », « merci »). Les garde-fous (payer, nuire, compte volé, clé collée) passent avant tout,
// dans discussion.mjs, sans aucun appel réseau.
// Sécurité :
// - le cerveau choisit seulement un identifiant de la liste : l'action reçoit TA phrase, jamais un texte écrit par le cerveau ;
// - aucune action n'est choisie quand des extraits web sont dans le contexte (reflexion.mjs) : une page ne déclenche rien ;
// - les actions « carte » préparent des cartes : rien ne part sans ton oui ;
// - les actions « direct » agissent tout de suite dans Léo (annuler, routine, navigateur, cerveau, extension) : elles ne
//   s'exécutent que si ta phrase contient leurs mots ; sinon Léo demande « Tu veux que je … ? » avec un bouton.
import { comprendre, INTENTIONS, normaliser } from './comprendre.mjs';
import { deviner } from './metiers.mjs';
import { fournisseursCites } from './ia.mjs';

// risque : 'lecture' (montre seulement), 'carte' (prépare des cartes à valider), 'direct' (agit dans Léo),
// 'regle' (passe la main aux règles de Léo, comme sans cerveau).
export const ACTIONS_CERVEAU = [
  { id: 'attente', quand: 'voir les décisions qui l’attendent, ce qui reste à faire, le point du jour', risque: 'lecture' },
  { id: 'mails', quand: 'trier ses mails, ranger sa boîte, se désabonner des newsletters', risque: 'carte' },
  { id: 'emploi', quand: 'chercher des offres d’emploi, de stage ou de mission', risque: 'carte' },
  { id: 'pc', quand: 'faire de la place sur son ordinateur : disque plein, doublons, Téléchargements', risque: 'carte' },
  { id: 'rangement', quand: 'ranger ou classer ses fichiers et dossiers', risque: 'carte' },
  { id: 'sante', quand: 'son ordinateur est lent, rame, chauffe, plante, a un virus : vérifier sa santé', risque: 'carte' },
  { id: 'applis', quand: 'voir ses applications installées, en désinstaller', risque: 'carte' },
  { id: 'boutique', quand: 'les outils et logiciels qui manquent à Léo (l’Équipement)', risque: 'carte' },
  { id: 'reglages', quand: 'configurer sa machine pour lui (démarrage, réglages de Windows)', risque: 'carte' },
  { id: 'dev', quand: 'équiper son poste de développeur : VS Code, Git, ses projets de code', risque: 'carte' },
  { id: 'linkedin', quand: 'préparer un post LinkedIn, améliorer son profil LinkedIn, relancer ses prospects', risque: 'carte' },
  { id: 'atelier', quand: 'tester ou brancher un serveur MCP ou une skill', risque: 'carte' },
  { id: 'capacites', quand: 'ce que Léo sait faire maintenant avec ses outils branchés', risque: 'lecture' },
  { id: 'profil', quand: 'ce que Léo sait de lui', risque: 'lecture' },
  { id: 'jetons', quand: 'les jetons d’IA économisés grâce à Léo', risque: 'lecture' },
  { id: 'zapier', quand: 'brancher Zapier pour que Léo touche ses applis en ligne (Gmail, Sheets, Agenda)', risque: 'lecture' },
  { id: 'cerveau', quand: 'brancher, choisir ou comparer ses cerveaux d’IA (Ollama, OpenRouter, NVIDIA…)', risque: 'direct',
    mots: /cerveau|\bia\b|\bi\.a\b|mod[eè]le|ollama|nemotron|qwen|gemma|openrouter|nvidia|groq|deepseek|kimi|glm|llama|mistral|en ligne|en local/i,
    demande: 'je te montre tes cerveaux', phrase: 'Quel cerveau brancher ?' },
  { id: 'navigateur', quand: 'choisir le navigateur que Léo utilise pour ses pages et rappels', risque: 'direct',
    mots: /navigateur|browser|chrome|edge|opera|brave|firefox|vivaldi|safari|d[ée]faut/i,
    demande: 'je change le navigateur que j’utilise', phrase: 'Quel navigateur tu utilises ?' },
  { id: 'extension', quand: 'installer ou connecter l’extension de Léo dans son navigateur', risque: 'direct',
    mots: /extension|navigateur|chrome|edge|opera|brave|firefox|vivaldi/i,
    demande: 'je connecte ton navigateur à Léo', phrase: 'Connecte mon navigateur' },
  { id: 'routine', quand: 'programmer, lancer ou supprimer une routine automatique', risque: 'direct',
    mots: /\broutines?\b/i, demande: 'je regarde tes routines', phrase: 'Mes routines' },
  { id: 'annuler', quand: 'annuler sa dernière action de Léo, remettre comme avant', risque: 'direct',
    mots: /annul|d[ée]fai|remet|comme avant|arri[eè]re|restaur|oups/i, demande: 'j’annule ta dernière action', phrase: 'Annule ma dernière action' },
  { id: 'commande', quand: 'une autre commande de Léo : un rappel, retrouver un fichier, un projet, écrire un document ou un mail, une présentation, programmer une publication, les prix des IA', risque: 'regle' },
];
const PAR_ID = Object.fromEntries(ACTIONS_CERVEAU.map(a => [a.id, a]));
export const actionCerveau = id => PAR_ID[id] || null;
export const IDS_ACTIONS = ACTIONS_CERVEAU.map(a => a.id);

// Les commandes et boutons de Léo, reconnus tels quels (mêmes expressions que dans discussion.mjs ;
// test/seance28-routeur.test.mjs vérifie qu'elles y sont toujours). Toutes ancrées en début de phrase.
export const COMMANDES_ANCREES = [
  /^\s*(guides?|aide[- ]moi [àa] (tout )?configurer|configure[- ]moi tout|d[ée]marrage guid[ée])\b/i,
  /^(retrouve|reprends|rouvre|ouvre|cherche)[- ]?(moi)?\s+(la |notre |mes |nos |une |l.)?(discussions?|conversations?|sessions?)\s*(sur|o[uù] on (a )?parl[ée] (de|du|des|d.)|de|du|des|à propos de|d.)?\s*(.*)$/i,
  /^doublons\s*:\s*(garder le plus r[ée]cent|garder le plus ancien|tout garder)/i,
  /^(?:lance une mission|confie(?:-le)? [àa] (?:l.)?[ée]quipe|mission|fais travailler (?:les|tes) agents(?: sur)?|utilise (?:des|les|plusieurs|tes) agents (?:pour)?)\s*:?\s*([\s\S]{6,})$/i,
  /^(quels? agents?|mes agents|montre(-moi)? (les |mes |ton |ta )?(agents|[ée]quipe)|ton [ée]quipe|g[èe]re (les |mes )?agents)\b/i,
  /^(cr[ée]e|cr[ée]er|lance|d[ée]marre|ouvre|nouveau)\s+(un\s+|le\s+|mon\s+)?(nouveau\s+)?projet\s*(?:«\s*(.+?)\s*»|:?\s*(.+))?$/i,
  /^(ouvre|reprends|va dans|travaillons sur|on travaille sur)\s+(le\s+|mon\s+)?projet\s*«?\s*(.+?)\s*»?$/i,
  /^(mes|liste (de )?mes|montre(-moi)? mes)\s+projets\b/i,
  /^(organise|range|structure|r[ée]organise|mets? de l.ordre dans)\s+(le |mon |ce )?(projet|dossier du projet)\s*«?\s*(.*?)\s*»?$/i,
  /^projet ([\w-]+) : appliquer l.organisation$/i,
  /^d.accord, je ne touche [àa] rien$/i,
  /^mail ([\w-]+) : brouillon( sans pi[eè]ce)?$/i,
  /^(?:peux-tu |tu peux |stp )?(?:envoie|[ée]cri[st]|r[ée]dige|pr[ée]pare)(?:-moi| moi)?\s+(?:(?:un |une |le |ce |mon )?(?:e-?mail|mail|courriel|message)\s+)?(?:[àa]\s+)?([^\s@:]+@[^\s@:]+\.[a-z]{2,})\s*:\s*([\s\S]{3,})$/i,
  /^(?:peux-tu |tu peux |stp )?(?:pr[ée]pare|[ée]cri[st]|r[ée]dige|fais|envoie|r[ée]ponds?)(?:-moi| moi)?\s+(?:un |une |le |ce |mon )?(?:e-?mail|mail|courriel|message mail|r[ée]ponse (?:au |par )mail)\b/i,
  /^(?:envoie|r[ée]ponds?) (?:un mail |par mail )?[àa] /i,
  /^(branche|connecte|relie)( ma| mon)? (bo[iî]te( mail)?|gmail|outlook|e-?mail|mail)\b/i,
  /^pr[ée]sentation ([\w-]+) : vid[ée]o( horizontale| carr[ée]e)?$/i,
  /^artefact ([\w-]+) : ([\s\S]+)$/i,
  /^(?:peux-tu |tu peux |stp |s.il te pla[iî]t )?(?:[ée]cri[st]|r[ée]dige[sz]?|cr[ée]e[sz]?|fais|pr[ée]pare[sz]?|g[ée]n[èe]re[sz]?|r[ée]alise[sz]?)(?:-moi| moi)?\s+(?:un|une|le|la|les|mon|ma|mes|des|notre)\s+(?:nouveau\s+|nouvelle\s+|petit\s+|petite\s+|vrai\s+)?(document|doc|rapport|cahier des charges|plan|planning|feuille de route|readme|compte[- ]rendu|proposition|devis|cv|lettre|page|fiche|pr[ée]sentation|article|script|contrat|guide|tutoriel|r[ée]sum[ée]|synth[èe]se|programme|checklist|liste de t[âa]ches|post|email|mail|newsletter|bio)\b/i,
  /^(programme|planifie|publie|poste)\s+(un |une |ce |cette |mon |ma )?(post|publication|statut|vid[ée]o|reel|short|message)/i,
  /^ajoute (les )?skills? remotion(?: puis (.+))?$/i,
  /^pi[eè]ce ([\w,-]+) : (.+)$/i,
  /^\s*brancher\s/i,
  // « remets comme avant », « annule les mails » : annuler en toutes lettres.
  /remet[sz]?.{0,12}comme (c.?[ée]tait )?avant|d[ée]fai[st]|reviens? en arri[eè]re|annule (le |mon |ce )?rangement|annule (les |mes |l.)?(fichiers|mails|archivage)/i,
  // « utilise nemotron pour le code », « choisir mon cerveau » : un choix de cerveau dit en toutes lettres.
  /^(?:utilise|choisi[rs]?|prends|mets|pr[ée]f[eè]re|passe [àa]|travaille avec)\s+(?:(?:le|la|mon|ton)\s+)?(?:cerveau\s+)?(?:nemotron|deepseek|kimi|moonshot|qwen|glm|gemma|llama|mistral|gpt-oss|ollama|mon cerveau)\b/i,
  /^navigateur\s*:/i,
  /^navigateur par d[ée]faut\s*$/i,
  /^(?:fais|cr[ée]e|pr[ée]pare|g[ée]n[èe]re|montre)(?:-moi| moi)?\s+(?:une |la |ma |un )?(?:pr[ée]sentation|vid[ée]o de pr[ée]sentation|pitch|r[ée]cap)/i,
];
// Retrouver un fichier : seulement quand la phrase parle bien d'un fichier (« où est la tour Eiffel ? » va au cerveau).
export const CHERCHE_FICHIER = /^(je |j.)?(re)?cherche[rz]?\b|^(re)?trouve[rz]?\b|^o[uù] (est|sont|se trouve|j.?ai mis)\b|^(montre|affiche)[- ]moi (mon|ma|mes|le|la|les)\b|^j.?ai perdu\b|^cherche «/i;
const MOT_FICHIER = /fichiers?|dossiers?|documents?|photos?|images?|vid[ée]os?|pdf|docx?|xlsx?|pptx?|zip|\bcv\b|«|\.[a-z0-9]{2,4}\b/i;
// Questions sur les cerveaux de Léo (fiches, conseil, prix, monnaie) : leurs règles répondent avec les vrais chiffres.
export const RE_MONNAIE = /(ma|notre) (monnaie|devise)|(prix|tarifs?|montants?) en (f\s?cfa|francs?|euros?|dollars?|naira|cedis?|dirhams?|livres?)|affiche.{0,25} en (f\s?cfa|francs?|euros?|dollars?)/i;
export const RE_TARIFS_IA = /(?<![a-zà-ÿ])(tarifs?|prix|co[uû]ts?|co[uû]tent|co[uû]te|combien|cher|payer|abonnements?|solde)(?![a-zà-ÿ]).{0,50}\b(ia|i\.a|cerveaux?|intelligences?( artificielles?)?|deepseek|kimi|qwen|glm|z\.?ai|groq|openrouter|nvidia|chatgpt|claude|gemini)\b|\b(ia|cerveaux?|deepseek|kimi|qwen|glm|chatgpt|claude)\b.{0,40}(?<![a-zà-ÿ])(tarifs?|prix|co[uû]te|co[uû]tent|combien|cher)(?![a-zà-ÿ])/i;
export const RE_CONSEIL_CERVEAU = /(dois|faut|devrais|conseil|lequel|quel).{0,40}(brancher|ajouter|prendre|choisir).{0,30}(cerveau|ia)|(autre|2e|deuxi[eè]me|second|nouveau) cerveau|roue de secours|quel cerveau brancher/i;
const QUESTION_FICHE = /c.?est quoi|qu.?est.ce que|[àa] quoi (il |elle |ça |ca )?sert|je (vais )?fais? quoi|que faire|ce que (je|j.?allais|tu) (vais |va )?faire|explique|sert [àa] quoi|pourquoi/i;
const VERBE_METIER = /^(?:peux-tu |tu peux |stp )?(?:dessine|cr[ée]e|cr[ée]er|fais|fait|monte|retouche|g[ée]n[èe]re|anime|mod[ée]lise|[ée]dite|coupe|sous-titre)/i;
const METIER = /^(je suis|je fais|je travaille|je bosse|mon metier|mon métier|je veux faire|je debute|je débute)/i;
// Mots très courts : instantanés, sans cerveau (son choix du 23 déc. : « salut », « merci » restent immédiats).
const INSTANTANES = new Set(['salut', 'merci', 'attente', 'jetons', 'annuler']);
const cle = t => normaliser(t).join(' ').replace(/[^a-z0-9 ]/g, '').trim();
const PHRASES = new Set([...INTENTIONS.map(i => i.phrase), ...ACTIONS_CERVEAU.filter(a => a.phrase).map(a => a.phrase)].map(cle));

// Une commande que les règles de Léo savent faire telle quelle : elle ne part pas au cerveau d'abord.
export function estCommandeSure(texte, { chemin } = {}) {
  const t = String(texte || '').trim();
  if (!t) return true;
  if (PHRASES.has(cle(t))) return true; // un bouton ou une phrase claire de Léo (« Trier mes mails »)
  if (chemin && t.replace(/["«»]/g, '').trim() === chemin) return true; // un chemin de dossier tout seul
  if (COMMANDES_ANCREES.some(re => re.test(t))) return true;
  if (CHERCHE_FICHIER.test(t) && MOT_FICHIER.test(t)) return true;
  if (/https:\/\/mcp\.zapier\.com\//i.test(t) || (/\b(mcp|skills?)\b/i.test(t) && /https?:\/\/|\b(?:npx|uvx)\s/i.test(t))) return true;
  if (RE_MONNAIE.test(t) || RE_TARIFS_IA.test(t) || RE_CONSEIL_CERVEAU.test(t)) return true;
  if (fournisseursCites(t).length === 1 && QUESTION_FICHE.test(t) && !/(tarif|prix|co[uû]t|combien)/i.test(t)) return true;
  if (METIER.test(t) && deviner(t)[0]) return true;
  // Une tâche de métier dite en commande (« dessine-moi un lion », « monte cette vidéo ») : Léo pilote ses outils.
  if ((VERBE_METIER.test(t) || /https?:\/\/|\.[a-z0-9]{2,4}\b/i.test(t)) && deviner(t)[0]) return true;
  const c = comprendre(t);
  return c.certitude === 'sur' && INSTANTANES.has(c.meilleure.id) && t.split(/\s+/).length <= 4;
}

// La liste donnée au cerveau, une ligne par action.
export const pourCerveau = () => ACTIONS_CERVEAU.map(a => ({ id: a.id, quand: a.quand }));
