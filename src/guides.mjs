// Guides pas à pas : Léo accompagne l'utilisateur dans une configuration, une étape à la fois.
// Chaque étape : une phrase simple, un bouton pour ouvrir la bonne page, et ce que Léo attend.
// Si l'utilisateur colle autre chose, Léo lui explique gentiment ce que c'est et ce qu'il faut à la place.
import { lireJson, ecrireJson } from './store.mjs';

export const GUIDES = {
  cerveau: {
    titre: 'Donner un cerveau à Léo',
    fin: 'Bravo ! J’ai maintenant un cerveau : je rédige tes posts, tes relances et tes lettres pour de vrai.',
    etapes: [
      { illustration: 'cerveau-intro', texte: 'Aujourd’hui, je sais ranger et préparer, mais je ne sais pas encore réfléchir ni écrire. Un « cerveau en ligne », c’est une intelligence artificielle gratuite qui vit sur internet, chez OpenRouter. Pour que je puisse lui parler, il me faut une clé : comme un badge pour entrer. C’est gratuit (50 questions par jour), sans carte bancaire, et ça prend 3 minutes.', bouton: null, suite: 'C’est parti' },
      { illustration: 'openrouter-compte', texte: 'Ouvre OpenRouter avec le bouton ci-dessous. En haut à droite, clique sur « Sign in », puis « Continue with Google » et choisis ton compte.', bouton: { label: 'Ouvrir OpenRouter', url: 'https://openrouter.ai' }, verifier: 'Tu vois maintenant ta photo ou un rond avec ton initiale en haut à droite ?', aide: 'Pas de souci. Clique sur « Sign in » tout en haut à droite. Si Google te demande quel compte, choisis celui que tu utilises d’habitude. On ne te demandera jamais de carte bancaire. Si la page est en anglais, c’est normal : suis juste les mots entre guillemets.' },
      { illustration: 'openrouter-cle', texte: 'Ouvre la page des clés. Clique sur le bouton « Create » (ou « Create API Key »), écris « Dis Léo » comme nom, laisse le reste vide, puis valide. Une clé apparaît : elle commence par sk-or-v1-. Clique sur l’icône pour la copier.', bouton: { label: 'Ouvrir la page des clés', url: 'https://openrouter.ai/settings/keys' }, verifier: 'Tu as copié la clé qui commence par sk-or-v1- ?', aide: 'La clé ne s’affiche qu’une seule fois. Si tu as fermé la fenêtre sans la copier, ce n’est pas grave : supprime cette clé (icône poubelle) et crée-en une nouvelle. Ne remplis pas « credit limit » : laisse vide.' },
      { illustration: 'coller', texte: 'Dernière étape : clique sur « Coller ma clé ». Je la récupère, je vérifie qu’elle marche et je la garde uniquement sur ton PC. Ne la colle jamais dans ChatGPT ou ailleurs.', attend: 'cle' },
    ],
    erreurs: [
      { re: /^\s*sk-(?!or-)/, texte: 'Cette clé ne vient pas d’OpenRouter (elle ne commence pas par sk-or-). Retourne sur la page des clés d’OpenRouter et copie celle qui commence par sk-or-v1-.' },
      { re: /sk-or-v1-[.…*•]{3,}|\.{3}$|…$/, texte: 'Tu as copié la version cachée de la clé (avec des points). Il faut la clé complète : elle ne s’affiche qu’au moment de la création. Crée une nouvelle clé et clique sur l’icône de copie juste à côté.' },
    ],
  },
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
  const G = GUIDES[g.id], e = G.etapes[g.etape];
  return { id: g.id, titre: G.titre, etape: g.etape + 1, total: G.etapes.length, texte: e.texte, bouton: e.bouton || null, attend: e.attend || null, illustration: e.illustration || null, verifier: e.verifier || null, suite: e.suite || null };
}
export function commencer(id) {
  if (!GUIDES[id]) throw new Error('Guide inconnu.');
  garder({ id, etape: 0, debut: new Date().toISOString() });
  return vue();
}
export function suivant() {
  const g = etat(); if (!g) return null;
  g.etape++;
  if (g.etape >= GUIDES[g.id].etapes.length) { garder(null); return { fini: true, texte: GUIDES[g.id].fin }; }
  garder(g); return vue(g);
}
export function arreter() { garder(null); }
export function terminer() { const g = etat(); garder(null); return g ? GUIDES[g.id].fin : ''; }
// Ce que l'utilisateur a collé ressemble à une erreur connue du guide en cours ?
export function erreur(texte) {
  const g = etat(); if (!g) return null;
  return (GUIDES[g.id].erreurs || []).find(e => e.re.test(texte))?.texte || null;
}
export function aide() {
  const g = etat(); if (!g) return null;
  return GUIDES[g.id].etapes[g.etape].aide || 'Dis-moi ce que tu vois à l’écran, ou fais une capture : je t’explique.';
}
export function formuler(v) {
  return `${v.titre} · étape ${v.etape}/${v.total}\n${v.texte}${v.verifier ? `\n\n${v.verifier}` : ''}`;
}
