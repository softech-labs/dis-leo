// Guides pas à pas : Léo accompagne l'utilisateur dans une configuration, une étape à la fois.
// Chaque étape : une phrase simple, un bouton pour ouvrir la bonne page, et ce que Léo attend.
// Si l'utilisateur colle autre chose, Léo lui explique gentiment ce que c'est et ce qu'il faut à la place.
import { lireJson, ecrireJson } from './store.mjs';
import { fournisseur } from './ia.mjs';
import { MAGASIN, TELECHARGER } from './passerelle.mjs';
import { FICHES, illustrationFiche, dureeSolde, nb } from './fiches.mjs';

// Le guide « cerveau » s'adapte au service choisi : mêmes étapes, bons liens, bonnes explications.
const AIDES_COMPTE = {
  openrouter: 'Clique sur « Sign in » tout en haut à droite, puis « Continue with Google ». Aucune carte bancaire demandée. Si la page est en anglais, c’est normal : suis juste les mots entre guillemets.',
  zai: 'Sur z.ai, clique sur « Login » en haut à droite, puis crée ton compte avec ton e-mail ou Google. Si un code arrive par e-mail, recopie-le. Tu es connecté quand un rond (ta photo) remplace « Login ».',
  nvidia: 'Sur build.nvidia.com, clique sur « Login » et crée un compte NVIDIA (e-mail ou Google). Un code peut arriver par e-mail. Aucune carte bancaire pour les crédits gratuits.',
  groq: 'Sur console.groq.com, connecte-toi avec Google ou ton e-mail. Aucune carte bancaire.',
  deepseek: 'Crée ton compte sur platform.deepseek.com, puis recharge quelques dollars dans « Top up » (c’est toi qui paies, 2 à 5 $ suffisent pour des mois).',
  qwen: 'Crée un compte Alibaba Cloud (international). Ils peuvent demander une vérification d’identité ou une carte : c’est normal chez eux. Puis active « Model Studio ».',
  kimi: 'Crée ton compte sur platform.moonshot.ai, puis recharge ton solde (c’est toi qui paies).',
};
// Recharger le solde, page par page : ce que la personne voit vraiment à l'écran.
const RECHARGE = {
  zai: { texte: 'Z.ai n’a plus de modèle gratuit : il faut un petit solde. Ouvre ta page « Billing » (bouton ci-dessous). Tu vois :\n• en grand « $ 0 » : c’est ton solde, c’est pour ça que ça bloque ;\n• le bouton blanc « Add Payment » : clique dessus, ajoute ta carte (une Visa ou Mastercard qui accepte les paiements en ligne en dollars), et mets 5 $ : environ 8 000 questions, soit 6 mois en usage normal ;\n• « Auto-recharge is Off » à droite : laisse-le sur Off. Ainsi tu ne paies jamais plus que ce que tu as mis.\nTu préfères rester gratuit ? Clique sur « Je bloque » : je te branche GLM chez NVIDIA.', verifier: 'Ton solde affiche plus que « $ 0 » ?', aide: 'Pour rester 100 % gratuit, écris-moi « branche nvidia » : NVIDIA donne GLM, DeepSeek, Kimi et Nemotron gratuitement. Rien n’est perdu : ta clé Z.ai reste valable si tu recharges plus tard.' },
  deepseek: { texte: 'Ouvre la page « Top up » (bouton ci-dessous) et mets 2 à 5 $ : ça dure des mois. Pas d’abonnement, tu paies seulement ce que tu mets.', verifier: 'Ton solde est rechargé ?', aide: 'Si le paiement est refusé, essaie une autre carte ou PayPal. Sinon, prends un cerveau gratuit : écris « branche nvidia ».' },
  kimi: { texte: 'Ouvre la page de recharge (bouton ci-dessous) et mets quelques dollars. Pas d’abonnement.', verifier: 'Ton solde est rechargé ?', aide: 'Pour du gratuit, Kimi existe aussi chez NVIDIA : écris « branche nvidia ».' },
};
const PAGE_SOLDE = { deepseek: 'https://platform.deepseek.com/top_up', kimi: 'https://platform.moonshot.ai/console/pay' };

// FreeLLMAPI n'est pas un site mais une application : l'installer, y mettre des clés gratuites, puis me donner la sienne.
const guidePasserelle = () => ({
  titre: 'Brancher FreeLLMAPI à Léo',
  fin: 'Bravo ! FreeLLMAPI est branché. Pour coder avec : écris « travaille avec Claude ». Quand Claude atteint sa limite, les IA gratuites prennent le relais.',
  etapes: [
    { illustration: 'cerveau-role', donnees: illustrationFiche('freellmapi'), texte: `${FICHES.freellmapi.image}\n\nCe qu’il faut savoir : ${FICHES.freellmapi.attention}`, suite: 'Compris, on le branche' },
    { texte: 'Installe l’application FreeLLMAPI : ouvre le Microsoft Store avec le bouton, clique sur « Installer », puis ouvre-la. C’est gratuit, et c’est toi qui acceptes leurs conditions.', bouton: { label: 'Ouvrir le Microsoft Store', url: MAGASIN }, verifier: 'L’application FreeLLMAPI est ouverte ?', aide: `Si le Store ne veut pas l’installer, prends le fichier « FreeLLMAPI-Setup » sur cette page, puis double-clique dessus : ${TELECHARGER}` },
    { texte: 'Donne-lui au moins une IA gratuite. Dans FreeLLMAPI, ouvre la page « Clés » (« Keys ») :\n① choisis un service, par exemple Groq ;\n② suis son lien pour créer ta clé gratuite, puis colle-la.\nPlus tu en ajoutes, plus tu travailles longtemps. Un seul compte par service : c’est leur règle.', bouton: { label: 'Créer une clé Groq (gratuit)', url: fournisseur('groq').pageCle }, verifier: 'Tu vois au moins une clé qui marche dans FreeLLMAPI ?', aide: 'Tu as déjà une clé OpenRouter, NVIDIA ou Groq pour moi ? Tu peux coller la même dans FreeLLMAPI. Évite Cohere : ses règles interdisent l’usage personnel.' },
    { illustration: 'coller', texte: 'Dernière étape. En bas à droite de l’écran, près de l’heure, clique sur l’icône de FreeLLMAPI, puis sur « Copier la clé » : elle commence par freellmapi-. Clique ensuite ici sur « Coller ma clé ». Je l’essaie, et je la garde seulement sur ton PC.\nNe clique pas sur « Connecter à FreeLLMAPI » à côté de Claude Code : ton abonnement ne servirait plus en premier. Moi, je m’en occupe.', attend: 'cle' },
  ],
  erreurs: [
    { re: /^\s*(sk-|gsk_|nvapi-|AIza)[\w-]{10,}\s*$/, texte: 'Cette clé-là se colle dans FreeLLMAPI, page « Clés ». Moi, il me faut celle de FreeLLMAPI : elle commence par freellmapi-.' },
    { re: /freellmapi-[\w-]*[.…*•]{3,}/, texte: 'Tu as copié la clé cachée (avec des points). Dans FreeLLMAPI, utilise le bouton « Copier la clé ».' },
  ],
});
export function guideCerveau(id = 'openrouter') {
  if (id === 'freellmapi') return guidePasserelle();
  const f = fournisseur(id) || fournisseur('openrouter');
  const payant = /payant/.test(f.prix);
  return {
    titre: `Brancher ${f.nom} à Léo`,
    fin: `Bravo ! ${f.nom} est branché : je réfléchis et j’écris pour de vrai.`,
    etapes: [
      { illustration: 'cerveau-intro', texte: `Imagine : moi, Léo, je suis ton assistant. Un « cerveau en ligne », c’est un grand savant qui habite sur internet : je lui pose tes questions, il m’aide à réfléchir et à écrire. Pour entrer chez lui, il me faut une clé, comme un badge. On la crée ensemble, étape par étape. ${f.nom} : ${f.prix}.${payant ? ' C’est toi qui paies, directement chez eux : je ne touche jamais à ton argent.' : ' Sans carte bancaire.'}`, suite: 'C’est parti' },
      ...(FICHES[f.id] ? [{ illustration: 'cerveau-role', donnees: illustrationFiche(f.id), texte: `${FICHES[f.id].image}\n\nCe que je vais faire avec, pour toi :\n${FICHES[f.id].usages.map((u, i) => `${'①②③'[i]} ${u}`).join('\n')}${dureeSolde(f.id) ? `\n\nAvec 5 $ : environ ${nb(dureeSolde(f.id).questions)} questions, soit ${dureeSolde(f.id).rythmes.map(r => `${r.duree} en ${r.nom.split(' (')[0]}`).join(', ')}.` : ''}\n\nÀ savoir : ${FICHES[f.id].attention}`, suite: 'Compris, on le branche' }] : []),
      { illustration: id === 'openrouter' ? 'openrouter-compte' : 'compte', texte: `Ouvre ${f.nom} avec le bouton ci-dessous et crée ton compte (ou connecte-toi).`, bouton: { label: `Ouvrir ${f.nom}`, url: f.site }, verifier: 'Tu es connecté à ton compte (tu vois ton nom ou ta photo) ?', aide: AIDES_COMPTE[f.id] },
      { illustration: id === 'openrouter' ? 'openrouter-cle' : 'cle', texte: id === 'openrouter' ? 'Ouvre la page des clés et clique sur « Create API key ». Dans la fenêtre :\n① Name : écris « Dis Léo »\n② Expiration : choisis « 90 days » (plus prudent)\n③ Credit limit : choisis « Custom amount » et écris 1 (sinon prends 50 : ton compte est à 0 $, rien ne peut être dépensé)\n④ Clique sur le bouton violet « Create »\nPuis copie la clé qui commence par sk-or-v1- (elle ne s’affiche qu’une fois).' : `Ouvre la page des clés et crée une nouvelle clé (bouton « Create » ou « Create API Key »). Nomme-la « Dis Léo », puis copie-la : elle ressemble à ${f.exemple}`, bouton: { label: 'Ouvrir la page des clés', url: f.pageCle }, verifier: 'Tu as copié ta nouvelle clé ?', aide: id === 'openrouter' ? 'Le champ « Credit limit » est obligatoire : choisis « Custom amount » et écris 1. Si ça ne marche pas, prends 50 : ton compte est à 0 $, donc rien ne peut être dépensé. Évite « No limit ». Les « Tags » sont facultatifs, laisse-les vides. Si tu as fermé la fenêtre sans copier la clé, supprime-la (icône poubelle) et recrée-en une.' : 'La clé ne s’affiche souvent qu’une seule fois. Si tu as fermé la fenêtre sans la copier, supprime-la et crée-en une nouvelle. Laisse les options vides.' },
      ...(RECHARGE[f.id] ? [{ illustration: 'jauge-solde', donnees: { ...illustrationFiche(f.id), duree: dureeSolde(f.id) }, ...RECHARGE[f.id], bouton: { label: 'Ouvrir ma page de solde', url: f.pageSolde || PAGE_SOLDE[f.id] || f.site } }] : []),
      { illustration: 'coller', texte: 'Dernière étape : clique sur « Coller ma clé ». Je la récupère, je vérifie qu’elle marche et je la garde uniquement sur ton PC. Ne la colle jamais dans ChatGPT ou ailleurs.', attend: 'cle' },
    ],
    erreurs: [
      ...(id === 'openrouter' ? [{ re: /^\s*sk-(?!or-)/, texte: 'Cette clé ne vient pas d’OpenRouter (elle ne commence pas par sk-or-). Retourne sur la page des clés d’OpenRouter et copie celle qui commence par sk-or-v1-.' }] : []),
      { re: /(sk-|gsk_)[\w-]*[.…*•]{3,}|[•*]{4,}/, texte: 'Tu as copié la version cachée de la clé (avec des points ou des étoiles). Il faut la clé complète : elle ne s’affiche qu’au moment de la création. Crée une nouvelle clé et clique sur l’icône de copie juste à côté.' },
    ],
  };
}
// Guide d'installation de l'extension, adapté à CHAQUE navigateur (adresse, emplacement des boutons).
export const NAV_EXT = {
  chrome: { nom: 'Chrome', page: 'chrome://extensions', dev: 'Tout en haut à droite de la page, active l’interrupteur « Mode développeur » (il devient bleu).', charger: '« Charger l’extension non empaquetée » (en haut à gauche)', epingle: 'l’icône en forme de pièce de puzzle, en haut à droite', ill: 'chrome' },
  brave: { nom: 'Brave', page: 'brave://extensions', dev: 'Tout en haut à droite de la page, active l’interrupteur « Mode développeur ».', charger: '« Charger l’extension non empaquetée » (en haut à gauche)', epingle: 'l’icône en forme de pièce de puzzle, en haut à droite', ill: 'chrome' },
  vivaldi: { nom: 'Vivaldi', page: 'vivaldi://extensions', dev: 'En haut à droite de la page, active « Mode développeur ».', charger: '« Charger l’extension non empaquetée »', epingle: 'l’icône des extensions dans la barre d’adresse', ill: 'chrome' },
  edge: { nom: 'Edge', page: 'edge://extensions', dev: 'Dans la colonne de GAUCHE, tout en bas, active l’interrupteur « Mode développeur ». (Si tu ne vois pas la colonne, agrandis la fenêtre.)', charger: '« Charger l’extension décompressée » (en haut)', epingle: 'l’icône en forme de pièce de puzzle, à droite de la barre d’adresse, puis l’œil à côté de « Dis Léo »', ill: 'edge' },
  opera: { nom: 'Opera', page: 'opera://extensions', dev: 'Tout en haut à droite de la page, active l’interrupteur « Mode développeur ».', charger: '« Charger l’extension non empaquetée » (en haut à gauche)', epingle: 'l’icône en forme de cube, à droite de la barre d’adresse, puis l’épingle', ill: 'chrome' },
  operagx: { nom: 'Opera GX', page: 'opera://extensions', dev: 'Tout en haut à droite de la page, active l’interrupteur « Mode développeur ».', charger: '« Charger l’extension non empaquetée »', epingle: 'l’icône en forme de cube, à droite de la barre d’adresse', ill: 'chrome' },
  firefox: { nom: 'Firefox', page: 'about:debugging#/runtime/this-firefox', dev: 'Sur Firefox, pas de Mode développeur à activer : cette page en tient lieu. Passe à l’étape suivante.', charger: '« Charger un module complémentaire temporaire… », puis choisis le fichier manifest.json dans le dossier', epingle: 'l’icône en forme de pièce de puzzle, en haut à droite', ill: 'firefox', note: 'Sur Firefox, l’extension reste active jusqu’à la fermeture du navigateur (une version permanente viendra plus tard).' },
};
export function guideExtension({ navigateur, dossier, code } = {}) {
  const n = NAV_EXT[navigateur] || NAV_EXT.chrome;
  return {
    titre: `Mettre Léo dans ${n.nom}`,
    fin: `Léo est dans ${n.nom} ! Sur n’importe quelle page, clique sur sa tête en haut à droite : « Léo, regarde cette page », ou « Coller » pour placer un brouillon là où tu écris.${n.note ? ' ' + n.note : ''}`,
    etapes: [
      { illustration: `ext-page-${n.ill}`, texte: `Dans ${n.nom}, clique dans la barre d’adresse tout en haut, efface ce qui est écrit, tape ${n.page} puis Entrée. (Le navigateur m’interdit d’ouvrir cette page moi-même : je te copie l’adresse.)`, copie: n.page, copieLabel: 'Copier l’adresse', verifier: 'Tu vois la page « Extensions » ?', aide: `Attention : la boutique d’extensions (Chrome Web Store, Microsoft Add-ons…) n’est PAS la bonne page. Il faut taper exactement ${n.page} dans la barre d’adresse, celle où s’écrivent les adresses des sites, puis appuyer sur Entrée.` },
      { illustration: `ext-dev-${n.ill}`, texte: n.dev, verifier: 'C’est activé, et de nouveaux boutons sont apparus ?', aide: n.ill === 'edge' ? 'Sur Edge, regarde la colonne de gauche de la page Extensions : tout en bas, il y a « Mode développeur » avec un interrupteur.' : 'Cherche un petit interrupteur avec les mots « Mode développeur » (ou « Developer mode ») tout en haut à droite de la page Extensions.' },
      { illustration: `ext-charger-${n.ill}`, texte: `Clique sur ${n.charger}. Une fenêtre s’ouvre : colle ce chemin dans la barre du haut puis Entrée, et clique sur « Sélectionner un dossier » :\n${dossier}`, copie: dossier, copieLabel: 'Copier le chemin', verifier: 'Tu vois « Dis Léo » dans la liste des extensions ?', aide: 'Si un message d’erreur s’affiche, vérifie que tu as choisi le dossier « extension » lui-même (celui qui contient manifest.json), pas le dossier au-dessus.' },
      { illustration: 'ext-epingle', texte: `Clique sur ${n.epingle}, puis épingle « Dis Léo ». Ma tête reste ainsi toujours visible.`, verifier: 'Tu vois ma tête en haut à droite ?' },
      { illustration: 'coller', texte: `Clique sur ma tête et tape ce code : ${code}\n(Il marche 10 minutes, une seule fois.)`, verifier: 'Ça affiche « Léo, regarde cette page » ?', aide: 'Si le code a expiré, écris-moi « connecte mon navigateur » : je t’en donne un nouveau.' },
    ],
  };
}
const definition = g => g.id === 'cerveau' ? guideCerveau(g.fournisseur) : g.id === 'extension' ? guideExtension(g) : GUIDES[g.id];

export const GUIDES = {
  zapier: {
    titre: 'Brancher Zapier à Léo',
    fin: 'Zapier est branché : je peux maintenant agir dans tes applis en ligne (selon les actions que tu as choisies sur Zapier).',
    etapes: [
      { illustration: 'zapier-serveur', texte: 'Ouvre la page Zapier MCP. Clique sur « + Add MCP Server ». À « Choose your AI agent », clique sur « See all » puis choisis « Other ». Nomme le serveur « Dis Léo ».', bouton: { label: 'Ouvrir Zapier MCP', url: 'https://mcp.zapier.com' }, verifier: 'Tu vois ton nouveau serveur « Dis Léo » dans la liste à gauche ?', aide: 'Si Zapier te demande de te connecter, utilise le même compte que d’habitude. « Other » se trouve en cliquant sur « See all » dans la liste des agents.' },
      { texte: 'Ajoute les actions que je pourrai faire, par exemple Gmail « Find Email », Google Sheets « Add Row », Google Calendar « Find Events ». Commence petit : tu pourras en ajouter plus tard.', verifier: 'Tu as ajouté au moins une action ?', aide: 'Clique sur « + Add tool » (ou « Add action »), tape le nom de l’appli (Gmail…), choisis une action, puis connecte ton compte si Zapier le demande.' },
      { illustration: 'zapier-jeton', texte: 'Ouvre l’onglet « Connect », clique sur « Generate token », puis copie l’URL complète : elle commence par https://mcp.zapier.com/api/v1/connect?token= . Elle ne s’affiche qu’une fois.', verifier: 'Tu as copié l’URL qui contient ?token= ?', aide: 'L’onglet « Connect » est en haut de la page de ton serveur. Si l’URL ne s’affiche plus, régénère un jeton (« Regenerate »).' },
      { illustration: 'coller', texte: 'Clique sur « Coller l’adresse ». Je la teste, puis je te propose de la brancher. Garde-la secrète : elle donne accès à tes comptes.', attend: 'zapier' },
    ],
    erreurs: [
      { re: /zapier\.com\/app\//i, texte: 'Ce lien, c’est la page de tes comptes connectés sur Zapier (Gmail, Sheets…). Ce n’est pas celui qu’il me faut. Il me faut l’URL de l’étape « Connect » : elle commence par https://mcp.zapier.com/api/v1/connect?token=' },
      { re: /mcp\.zapier\.com\/mcp\/servers\//i, texte: 'Ça, c’est l’adresse de la page de réglages de ton serveur. Sur cette page, va dans l’onglet « Connect », clique sur « Generate token » et copie l’URL qui commence par https://mcp.zapier.com/api/v1/connect?token=' },
      { re: /mcp\.zapier\.com\/api\/v1\/connect\s*$/i, texte: 'Il manque le jeton à la fin de l’URL. Clique sur « Generate token » dans l’onglet « Connect » : l’URL complète se termine par ?token=…' },
    ],
  },
  claude: {
    titre: 'Faire voir les nouveaux outils de Léo à Claude',
    fin: 'Parfait. Pour vérifier, écris à Claude : « Demande à Léo la liste de mes contacts LinkedIn ».',
    etapes: [
      { texte: 'Ferme complètement Claude Desktop : clic droit sur l’icône de Claude en bas à droite de l’écran (près de l’heure), puis « Quitter ». Fermer la fenêtre ne suffit pas.' },
      { texte: 'Rouvre Claude Desktop. Dans une nouvelle conversation, clique sur l’icône des outils : « leo » doit apparaître avec ses outils (leo_prospects, leo_routine…).' },
    ],
  },
};

const etat = () => lireJson('guide.json', null);
const garder = g => ecrireJson('guide.json', g);
export const enCours = () => etat();

export function vue(g = etat()) {
  if (!g) return null;
  const G = definition(g), e = G.etapes[g.etape];
  return { id: g.id, fournisseur: g.fournisseur || null, donnees: e.donnees || null, copie: e.copie || null, copieLabel: e.copieLabel || null, titre: G.titre, etape: g.etape + 1, total: G.etapes.length, texte: e.texte, bouton: e.bouton || null, attend: e.attend || null, illustration: e.illustration || null, verifier: e.verifier || null, suite: e.suite || null };
}
export function commencer(id, fournisseurId, extra = {}) {
  if (!GUIDES[id] && !['cerveau', 'extension'].includes(id)) throw new Error('Guide inconnu.');
  garder({ id, etape: 0, debut: new Date().toISOString(), ...(fournisseurId ? { fournisseur: fournisseurId } : {}), ...extra });
  return vue();
}
export function suivant() {
  const g = etat(); if (!g) return null;
  g.etape++;
  if (g.etape >= definition(g).etapes.length) {
    const fin = definition(g).fin; garder(null);
    if (g.suivants?.length) { const v = commencer(g.id, g.suivants[0], { suivants: g.suivants.slice(1) }); return { ...v, texte: `${fin}\n\nOn enchaîne.\n\n${formuler(v)}` }; }
    return { fini: true, texte: fin };
  }
  garder(g); return vue(g);
}
export function arreter() { garder(null); }
export function terminer() { const g = etat(); garder(null); return g ? definition(g).fin : ''; }
// Ce que l'utilisateur a collé ressemble à une erreur connue du guide en cours ?
export function erreur(texte) {
  const g = etat(); if (!g) return null;
  return (definition(g).erreurs || []).find(e => e.re.test(texte))?.texte || null;
}
export function aide() {
  const g = etat(); if (!g) return null;
  return definition(g).etapes[g.etape].aide || 'Dis-moi ce que tu vois à l’écran, ou fais une capture : je t’explique.';
}
export function formuler(v) {
  return `${v.titre} · étape ${v.etape}/${v.total}\n${v.texte}${v.verifier ? `\n\n${v.verifier}` : ''}`;
}
