// Guides pas à pas : Léo accompagne l'utilisateur dans une configuration, une étape à la fois.
// Chaque étape : une phrase simple, un bouton pour ouvrir la bonne page, et ce que Léo attend.
// Si l'utilisateur colle autre chose, Léo lui explique gentiment ce que c'est et ce qu'il faut à la place.
import { lireJson, ecrireJson } from './store.mjs';

export const GUIDES = {
  cerveau: {
    titre: 'Brancher un cerveau en ligne gratuit (OpenRouter)',
    fin: 'Bravo ! J’ai maintenant un cerveau : je rédige tes posts, tes relances et tes lettres pour de vrai.',
    etapes: [
      { texte: 'Ouvre OpenRouter et crée ton compte (« Sign in », tu peux utiliser ton compte Google). C’est gratuit, aucune carte bancaire.', bouton: { label: 'Ouvrir OpenRouter', url: 'https://openrouter.ai' } },
      { texte: 'Va sur la page des clés, clique sur « Create API Key », nomme-la « Dis Léo », puis copie la clé (elle commence par sk-or-). Attention : elle ne s’affiche qu’une fois.', bouton: { label: 'Ouvrir la page des clés', url: 'https://openrouter.ai/settings/keys' } },
      { texte: 'Colle ta clé ici, dans la discussion avec moi (jamais dans ChatGPT ou ailleurs). Je la vérifie et je la garde uniquement sur ton PC.', attend: 'cle' },
    ],
    erreurs: [
      { re: /^\s*sk-(?!or-)/, texte: 'Cette clé ne vient pas d’OpenRouter (elle ne commence pas par sk-or-). Si c’est une clé Qwen, dis « ma clé qwen » devant.' },
    ],
  },
  zapier: {
    titre: 'Brancher Zapier à Léo',
    fin: 'Zapier est branché : je peux maintenant agir dans tes applis en ligne (selon les actions que tu as choisies sur Zapier).',
    etapes: [
      { texte: 'Ouvre la page Zapier MCP. Clique sur « + Add MCP Server ». À « Choose your AI agent », clique sur « See all » puis choisis « Other ». Nomme le serveur « Dis Léo ».', bouton: { label: 'Ouvrir Zapier MCP', url: 'https://mcp.zapier.com' } },
      { texte: 'Ajoute les actions que je pourrai faire, par exemple Gmail « Find Email », Google Sheets « Add Row », Google Calendar « Find Events ». Commence petit : tu pourras en ajouter plus tard.' },
      { texte: 'Ouvre l’onglet « Connect », clique sur « Generate token », puis copie l’URL complète : elle commence par https://mcp.zapier.com/api/v1/connect?token= . Elle ne s’affiche qu’une fois.' },
      { texte: 'Colle cette URL ici. Je la teste, puis je te propose de la brancher. Garde-la secrète : elle donne accès à tes comptes.', attend: 'zapier' },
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
  return { id: g.id, titre: G.titre, etape: g.etape + 1, total: G.etapes.length, texte: e.texte, bouton: e.bouton || null, attend: e.attend || null };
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
export function formuler(v) {
  return `${v.titre} — étape ${v.etape}/${v.total}\n${v.texte}`;
}
