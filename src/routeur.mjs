// Séance 28 : le cerveau décide d'abord.
// Avec un cerveau branché, chaque message part au cerveau avec la liste des actions de Léo (ci-dessous).
// Le cerveau répond librement, comme ChatGPT ou Claude, ou choisit UNE action (ligne « ACTION: id », lue par reflexion.mjs).
// Sans cerveau (ou s'il ne répond pas), le trieur de phrases (comprendre.mjs) et les règles de discussion.mjs font comme avant.
// Une demande simple que Léo reconnaît à coup sûr n’attend pas le cerveau non plus (entraineur.certain, lu dans discussion.mjs).
// Ce qui ne part JAMAIS au cerveau d'abord (estCommandeSure) : les commandes exactes, les boutons et formulaires de Léo,
// et les mots très courts (« salut », « merci », « annule »). Les garde-fous (payer, nuire, compte volé, clé collée) passent
// avant tout, dans discussion.mjs, sans aucun appel réseau.
// Sécurité : le cerveau PROPOSE, ta phrase ou ton clic DÉCIDE.
// - le cerveau choisit seulement un identifiant de la liste ; l'action reçoit TA phrase, jamais un texte du cerveau ;
// - aucune action n'est choisie avec des extraits web dans le contexte, ni après une recherche (reflexion.mjs) ;
// - une action ne se lance que si TA phrase contient ses mots (« mots ») : un texte lu ailleurs (historique, carte,
//   profil, skill) qui pousserait le cerveau vers une action ne suffit pas. Sinon, Léo propose un bouton (« phrase ») ;
// - les actions « demande » (qui agissent tout de suite dans Léo, ou lancent un programme) ne se lancent jamais sur le
//   seul choix du cerveau : Léo demande « Tu veux que … ? » avec un bouton. Ton clic passe par les règles, sans cerveau.
import { comprendre, INTENTIONS, normaliser } from './comprendre.mjs';
import { deviner } from './metiers.mjs';
import { fournisseursCites } from './ia.mjs';
import { estSouvenir } from './modules/rappels.mjs';
import { estDemandeRoutine } from './modules/routines.mjs';
import { RE_TACHES } from './taches.mjs';
import { RE_FICHIERS_DISCUSSION } from './artefacts.mjs';
import { sansPolitesse } from './politesse.mjs';
import { sorteDe } from './ecrire/modeles.mjs';
import { cartes } from './store.mjs';
import { ditMaintenant } from './actualite.mjs';

// Un mot-clé compte seulement en début de mot : « lent » n'est pas dans « excellent », « rang » pas dans « orange ».
const debut = source => new RegExp(`(?<![\\p{L}\\p{N}])(?:${source})`, 'iu');
const I = Object.fromEntries(INTENTIONS.map(i => [i.id, i.phrase]));
// risque : 'lecture' (montre seulement), 'carte' (prépare des cartes à valider), 'demande' (toujours un bouton d'abord),
// 'regle' (passe la main aux règles de Léo, comme sans cerveau).
export const ACTIONS_CERVEAU = [
  { id: 'attente', quand: 'voir les décisions qui l’attendent, ce qui reste à faire, le point du jour', risque: 'lecture',
    mots: debut(String.raw`attend|attente|d[ée]cisions?|reste|point(?![\p{L}])|quoi de neuf|nouveau|[àa] faire|r[ée]sum`), phrase: I.attente },
  { id: 'mails', quand: 'trier ses mails, ranger sa boîte, se désabonner des newsletters', risque: 'carte',
    mots: debut(String.raw`mails?|e-?mails?|courriels?|bo[iî]te|inbox|gmail|outlook|newsletters?|spam|pubs?|d[ée]sabonn`), phrase: I.mails },
  { id: 'emploi', quand: 'chercher des offres d’emploi, de stage ou de mission', risque: 'carte',
    mots: debut(String.raw`emplois?|offres?|stages?|postes?(?![\p{L}])|jobs?|boulot|taf|travail|recrut|candidat|postuler|alternance|missions?|cdi|cdd`), phrase: I.emploi },
  { id: 'pc', quand: 'faire de la place sur son ordinateur : disque plein, doublons, Téléchargements', risque: 'carte',
    mots: debut(String.raw`place|espace|disque|plein|stockage|doublons?|t[ée]l[ée]charg|nettoi|nettoy|lib[ée]r|gigas?|\bgo\b`), phrase: I.pc },
  { id: 'rangement', quand: 'ranger ou classer ses fichiers et dossiers', risque: 'carte',
    mots: debut(String.raw`rang|class|organis|bazar|vrac|d[ée]sordre|fichiers?|dossiers?|bureau|t[ée]l[ée]charg`), phrase: I.rangement },
  { id: 'sante', quand: 'son ordinateur est lent, rame, chauffe, plante, a un virus : vérifier sa santé', risque: 'carte',
    mots: debut(String.raw`sant[ée]|lent|rame|ramer|lag|chauff|plant|bloqu|fig[ée]|freeze|virus|antivirus|s[ée]curit|bug|crash|ordi|pc|ordinateur|machine`), phrase: I.sante },
  { id: 'applis', quand: 'voir ses applications installées, en désinstaller', risque: 'carte',
    mots: debut(String.raw`applis?|applications?|logiciels?|programmes?|d[ée]sinstall`), phrase: I.applis },
  { id: 'boutique', quand: 'les outils et logiciels qui manquent à Léo (l’Équipement)', risque: 'carte',
    mots: debut(String.raw`outils?|logiciels?|manque|besoin|install|[ée]quip|plugins?`), phrase: I.boutique },
  { id: 'reglages', quand: 'configurer sa machine pour lui (démarrage, réglages de Windows)', risque: 'carte',
    mots: debut(String.raw`configur|r[ée]gl|param[eè]tr|d[ée]marrage|allumage|windows|setup`), phrase: I.reglages },
  { id: 'dev', quand: 'équiper son poste de développeur : VS Code, Git, ses projets de code', risque: 'carte',
    mots: debut(String.raw`code|coder|d[ée]v(?:s|elopp\p{L}*)?(?![\p{L}])|programm|vs ?code|git|projets?`), phrase: I.dev },
  { id: 'linkedin', quand: 'préparer un post LinkedIn, améliorer son profil LinkedIn, relancer ses prospects', risque: 'carte',
    mots: debut(String.raw`linke?d?\s?in|prospects?|relanc|r[ée]seau pro`), phrase: I.linkedin },
  { id: 'profil', quand: 'ce que Léo sait de lui', risque: 'lecture', mots: debut(String.raw`profil|sais de moi|connais`), phrase: I.profil },
  // Séance 29 : lire un document de son PC (documents/parcours.mjs). La phrase doit nommer un document ; Léo lit, il n'agit pas.
  { id: 'document', quand: 'lire un document à lui sur son PC (PDF, Word, Excel, PowerPoint, photo) pour répondre ou le résumer', risque: 'lecture',
    mots: debut(String.raw`fichiers?|documents?|pdf|word|excel|powerpoint|pr[ée]sentations?|tableaux?|contrats?|factures?|relev[ée]s?|fiches? de paie|bulletins?|devis|rapports?|bail|scans?|photos?|cv(?![\p{L}])`), phrase: 'Lis un document de mon PC' },
  { id: 'jetons', quand: 'les jetons d’IA économisés grâce à Léo', risque: 'lecture', mots: debut(String.raw`jetons?|tokens?|[ée]conomi`), phrase: I.jetons },
  // Ses réglages directs (cerveau préféré, « hors ligne ») demandent des mots précis dans la phrase elle-même.
  { id: 'cerveau', quand: 'brancher, choisir ou comparer ses cerveaux d’IA (Ollama, OpenRouter, NVIDIA…), en ligne ou en local', risque: 'lecture',
    mots: debut(String.raw`cerveaux?|\bia\b|\bi\.a\b|mod[eè]les?|ollama|nemotron|qwen|gemma|openrouter|nvidia|groq|deepseek|kimi|glm|llama|mistral|en ligne|en local`), phrase: 'Quel cerveau brancher ?' },
  { id: 'zapier', quand: 'brancher Zapier pour que Léo touche ses applis en ligne (Gmail, Sheets, Agenda)', risque: 'lecture',
    mots: debut(String.raw`zap+ier`), phrase: 'Brancher Zapier' },
  // Toujours un bouton d'abord : elles agissent tout de suite dans Léo, ou lancent des programmes (MCP, skills).
  { id: 'capacites', quand: 'ce que Léo sait faire maintenant avec ses outils branchés', risque: 'demande',
    demande: 'je regarde tout ce que je sais faire maintenant (je lance tes outils branchés pour le voir)', phrase: I.capacites },
  { id: 'atelier', quand: 'tester ou brancher un serveur MCP ou une skill', risque: 'demande',
    demande: 'je t’aide à tester un serveur MCP ou une skill', phrase: 'Comment tester un MCP ?' },

  { id: 'navigateur', quand: 'choisir le navigateur que Léo utilise pour ses pages et rappels', risque: 'demande',
    demande: 'je te montre le navigateur que j’utilise', phrase: 'Quel navigateur tu utilises ?' },
  { id: 'extension', quand: 'installer ou connecter l’extension de Léo dans son navigateur', risque: 'demande',
    demande: 'je me connecte à ton navigateur', phrase: 'Connecte mon navigateur' },
  { id: 'routine', quand: 'programmer, lancer ou supprimer une routine automatique', risque: 'demande',
    demande: 'je regarde tes routines', phrase: 'Mes routines' },
  { id: 'annuler', quand: 'annuler sa dernière action de Léo, remettre comme avant', risque: 'demande',
    demande: 'j’annule ma dernière action', phrase: 'Annule ma dernière action' },
  { id: 'commande', quand: 'une autre commande de Léo : un rappel, retrouver un fichier, un projet, écrire un document ou un mail, une présentation, programmer une publication, les prix des IA', risque: 'regle' },
];
const PAR_ID = Object.fromEntries(ACTIONS_CERVEAU.map(a => [a.id, a]));
export const actionCerveau = id => PAR_ID[id] || null;

// Copies EXACTES de règles de discussion.mjs (test/seance28-routeur.test.mjs vérifie qu'elles y sont toujours).
export const COPIES_REGLES = [
  /^\s*(guides?|aide[- ]moi [àa] (tout )?configurer|configure[- ]moi tout|d[ée]marrage guid[ée])\b/i,
  /^(retrouve|reprends|rouvre|ouvre|cherche)[- ]?(moi)?\s+(la |notre |mes |nos |une |l.)?(discussions?|conversations?|sessions?)\s*(sur|o[uù] on (a )?parl[ée] (de|du|des|d.)|de|du|des|à propos de|d.)?\s*(.*)$/i,
  /^doublons\s*:\s*(garder le plus r[ée]cent|garder le plus ancien|tout garder)/i,
  /^(?:lance une mission|confie(?:-le)? [àa] (?:l.)?[ée]quipe|mission|fais travailler (?:les|tes) agents(?: sur)?|utilise (?:des|les|plusieurs|tes) agents (?:pour)?)\s*:?\s*([\s\S]{6,})$/i,
  /^(quels? agents?|mes agents?|montre(-moi)? (les |mes |ton |ta )?(agents|[ée]quipe)|ton [ée]quipe|g[èe]re (les |mes )?agents)\b/i,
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
  /(outils?|léo|leo).{0,40}(dans|sur) claude|red[ée]marr\w* claude/i,
  /qu.?(est-ce que |as-)?tu (as )?retenu|tes souvenirs|ce que tu sais de ce que j.?ai vu|rappelle[- ]moi ce que j.?ai (?:vu|lu|regard|visit)/i,
  /(montre|affiche|liste|voir|lis)\w*.{0,15}(tes |ton |le |les )?(le[çc]ons|carnet)|qu.?(est-ce que tu as|as-tu) appris|ce que tu as appris/i,
  /oublie (la )?le[çc]on (n[°o]\s*)?(\d+)/i,
  /de quoi (est-ce qu.)?on a parl[ée]|on (en )?a (d[ée]j[àa] )?parl[ée]|tu te souviens|rappelle-toi (de )?(notre|nos) (conversation|discussion|[ée]change)/i,
];
// Commandes et boutons propres au routeur (pas des copies).
export const AJOUTS = [
  /^\s*brancher\s/i,
  /^navigateur\s*:/i,
  /^navigateur par d[ée]faut\s*$/i,
  // « utilise nemotron pour le code », « choisir mon cerveau » : un choix de cerveau dit en toutes lettres.
  /^(?:utilise|choisi[rs]?|prends|mets|pr[ée]f[eè]re|passe [àa]|travaille avec)\s+(?:(?:le|la|mon|ton)\s+)?(?:cerveau\s+)?(?:nemotron|deepseek|kimi|moonshot|qwen|glm|gemma|llama|mistral|gpt-oss|ollama|mon cerveau)\b/i,
  // « remets comme avant », « annule les mails » : annuler en toutes lettres, en début de phrase.
  /^\s*(?:remet[sz]?.{0,12}comme (?:c.?[ée]tait )?avant|d[ée]fai[st]\b|reviens? en arri[eè]re|annule (?:le |mon |ce )?rangement|annule (?:les |mes |l.)?(?:fichiers|mails|archivage))/i,
  // « fais-moi une présentation de mon projet » : la présentation animée.
  /^(?:fais|cr[ée]e|pr[ée]pare|g[ée]n[èe]re|montre)(?:-moi| moi)?\s+(?:une |la |ma |un )?(?:pr[ée]sentation|vid[ée]o de pr[ée]sentation|pitch|r[ée]cap)/i,
  // Une routine dite en clair (« chaque matin à 7h : mails et offres ») : voir estDemandeRoutine dans estCommandeSure
  // (il faut une étape connue ; « chaque lundi à 9h, arrose les plantes » part au cerveau, les garde-fous d'abord).
  // « montre mes tâches », « quelles sont mes tâches planifiées » : la liste des tâches (une seule regex, dans taches.mjs).
  // Lue sans « Léo, » ni « stp » (début ou fin), comme dans discussion.mjs.
  { test: t => RE_TACHES.test(sansPolitesse(t)) },
  // « montre les fichiers de cette discussion », « quels documents on a faits ici ? » : les fichiers de la discussion (artefacts.mjs).
  // Lue sans « Léo, » ni « stp » (début ou fin), comme dans discussion.mjs.
  { test: t => RE_FICHIERS_DISCUSSION.test(sansPolitesse(t)) },
];
// Les boutons que Léo propose lui-même (choix) : un clic n'attend pas le cerveau.
export const BOUTONS = ['Installer sur mon PC', 'Comparer tous les cerveaux', 'De quoi as-tu besoin ?', 'L’extension n’est pas encore installée',
  'Ouvrir l’Équipement', 'Voir Léo dans Claude', 'Quel cerveau brancher ensuite ?', 'Combien coûtent les IA ?', 'Comment tester un MCP ?', 'Brancher Zapier', 'Comment me présenter à Léo ?', 'Voir mes tâches', 'Voir les fichiers'];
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
const PHRASES = new Set([...INTENTIONS.map(i => i.phrase), ...ACTIONS_CERVEAU.filter(a => a.phrase).map(a => a.phrase), ...BOUTONS].map(cle));

// Un bouton ou une phrase claire de Léo, tels quels.
export const estPhraseExacte = t => PHRASES.has(cle(t));

// Une commande que les règles de Léo savent faire telle quelle : elle ne part pas au cerveau d'abord.
// metier : false → sans les règles de métier, qui réagissent à un seul mot (« réviser » = études, « secrétaire » = bureautique).
export function estCommandeSure(texte, { chemin, metier = true } = {}) {
  const t = String(texte || '').trim();
  if (!t) return true;
  if (PHRASES.has(cle(t))) return true; // un bouton ou une phrase claire de Léo (« Trier mes mails »)
  if (chemin && t.replace(/["«»]/g, '').trim() === chemin) return true; // un chemin de dossier tout seul
  if (COPIES_REGLES.some(re => re.test(t)) || AJOUTS.some(re => re.test(t))) return true;
  if (CHERCHE_FICHIER.test(t) && MOT_FICHIER.test(t)) return true;
  if (/https:\/\/mcp\.zapier\.com\//i.test(t) || (/\b(mcp|skills?)\b/i.test(t) && /https?:\/\/|\b(?:npx|uvx)\s/i.test(t))) return true;
  if (RE_MONNAIE.test(t) || RE_TARIFS_IA.test(t) || RE_CONSEIL_CERVEAU.test(t)) return true;
  if (fournisseursCites(t).length === 1 && QUESTION_FICHE.test(t) && !/(tarif|prix|co[uû]t|combien)/i.test(t)) return true;
  if (metier && METIER.test(t) && deviner(t)[0]) return true;
  // Une tâche de métier dite en commande (« dessine-moi un lion », « monte cette vidéo ») : Léo pilote ses outils.
  if (metier && (VERBE_METIER.test(t) || /https?:\/\/|\.[a-z0-9]{2,4}\b/i.test(t)) && deviner(t)[0]) return true;
  if (sorteDe(t)) return true; // « fais un CV », « il me faut un devis » : le modèle s'ouvre tout de suite
  try { if (estSouvenir(t)) return true; } catch {}
  // « programme le tri de mes mails chaque matin », « tous les vendredis à 18h vérifie la santé du PC » : une routine.
  if (estDemandeRoutine(t)) return true;
  const c = comprendre(t);
  return c.certitude === 'sur' && INSTANTANES.has(c.meilleure.id) && t.split(/\s+/).length <= 4;
}

// Que faire de l'action choisie par le cerveau, pour TA phrase ?
// 'lancer' : ta phrase contient ses mots ; 'demander' : un bouton d'abord ; 'regle' : les règles de Léo ; null : inconnue.
// Une négation (« ne trie pas », « n'utilise surtout pas », « jamais ») : Léo ne lance rien, il propose le bouton.
const NEGATION = /(?<![\p{L}])(?:ne|n['’]|pas|jamais|surtout pas|plus jamais|arr[eê]te de)(?![\p{L}])/iu;
export function decision(id, message) {
  const a = PAR_ID[id];
  if (!a) return null;
  if (a.risque === 'regle') return 'regle';
  const t = String(message || '');
  if (a.risque === 'demande' || NEGATION.test(t) || !a.mots?.test(t)) return 'demander';
  return 'lancer';
}

// La liste donnée au cerveau, une ligne par action.
export const pourCerveau = () => ACTIONS_CERVEAU.map(a => ({ id: a.id, quand: a.quand }));

// ---------- Ce que Léo a déjà fait (son ajout du 23 déc. : « je l'ai déjà fait le 22 déc., je refais ? ») ----------
// Une carte « faite » = une action que tu as validée (oui) et que Léo a menée. Rien d'autre ne compte comme fait.
const FAITES = new Set(['fait', 'oui', 'en-cours', 'verifier']);
const JOUR = 864e5;
const dateCourte = iso => new Date(iso).toLocaleDateString('fr-FR', { day: 'numeric', month: 'short' });
const court = (t, n) => { t = String(t || '').replace(/\s+/g, ' ').trim(); return t.length > n ? t.slice(0, n - 1) + '…' : t; };
function faites(jours) {
  let l = []; try { l = cartes(); } catch { return []; }
  const depuis = Date.now() - jours * JOUR;
  return l.filter(c => FAITES.has(c.statut) && Date.parse(c.maj || c.creee || 0) >= depuis)
    .sort((a, b) => Date.parse(b.maj || b.creee) - Date.parse(a.maj || a.creee));
}
// La liste donnée au cerveau avec les actions (les titres sont coupés ; une clé éventuelle est masquée par ia.rediger).
export function faitsRecents({ jours = 14, max = 8 } = {}) {
  return faites(jours).slice(0, max).map(c => ({ quand: dateCourte(c.maj || c.creee), titre: court(c.titre, 80), module: c.module }));
}
// La dernière action du même genre, faite ces derniers jours (7 par défaut), ou null.
// Le module d'une carte porte le même nom que l'action (rangement, sante, reglages).
// Seulement les actions dont une carte faite EST l'action elle-même (un diagnostic, un rangement, un réglage) ;
// pas les mails, offres ou posts, qui reviennent chaque jour avec du nouveau.
export const AVEC_DEJA_FAIT = new Set(['sante', 'rangement', 'reglages']);
export function dejaFait(idAction, { jours = 7 } = {}) {
  if (!AVEC_DEJA_FAIT.has(idAction)) return null;
  const c = faites(jours).find(x => x.module === idAction);
  return c ? { quand: dateCourte(c.maj || c.creee), titre: court(c.titre, 80) } : null;
}

// Un « oui » tapé juste après une question de Léo à un seul bouton (« Je refais ? », « Tu veux dire … ? ») vaut un clic.
const OUI = /^\s*(?:oui|ouais|ok|okay|vas[- ]y|d.accord|refais(?:[- ]le)?|fais[- ]le|go)(?:\s+(?:oui|vas[- ]y|refais(?:[- ]le)?|fais[- ]le|stp|s.il te pla[iî]t|merci))*\s*[.!]*\s*$/iu;
export const RELANCE_MS = 10 * 60e3;
export function ouiPourRelance(texte, dernier) {
  if (!dernier?.relance || !OUI.test(String(texte || ''))) return null;
  if (Date.now() - Date.parse(dernier.quand || 0) > RELANCE_MS || !estPhraseExacte(dernier.relance)) return null;
  return dernier.relance;
}

// Ce qui est ouvert ou valable (actualite.mjs) contre une action comprise à coup sûr (« trouve-moi un stage ouvert à Douala ») :
// l'action garde la main, sauf si la phrase dit « en ce moment » ou une année (« quelles offres sont ouvertes en ce moment ? »).
const PAS_UNE_ACTION = new Set(['capacites', 'aide', 'salut', 'merci', 'profil', 'attente', 'cerveau']);
export function actionAvantValable(compris, texte, opts) {
  return compris?.certitude === 'sur' && !PAS_UNE_ACTION.has(compris.meilleure?.id) && !ditMaintenant(texte, opts);
}
