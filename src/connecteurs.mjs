// Les connecteurs de Léo : brancher tes comptes (Gmail, TikTok, YouTube, WhatsApp…) pour qu'il prépare,
// programme et gère en pro. Règle d'or : rien n'est publié ni envoyé sans ton oui, carte par carte.
// Trois voies, de la plus simple à la plus libre :
//   - Postiz : un seul compte pour programmer sur TikTok, YouTube, Instagram, Facebook, LinkedIn, X… (API officielle) ;
//   - Zapier : un seul branchement pour des milliers d'applis (Gmail, Agenda, Sheets, Notion, WhatsApp Business…) ;
//   - direct : Gmail (lecture des en-têtes, tri, archivage) et GitHub, branchés sans intermédiaire.
import { config, lireJson, ecrireJson } from './store.mjs';

const P = 'https://postiz.com', Z = 'https://zapier.com/mcp';
export const CATALOGUE = [
  { id: 'gmail', nom: 'Gmail / boîte mail', famille: 'Messagerie', voies: ['direct', 'zapier'], fait: 'Préparer tes mails dans tes Brouillons avec les bonnes pièces jointes, voir tes derniers mails. Marche aussi avec Outlook et Yahoo. Léo n’envoie jamais : tu cliques sur Envoyer.' },
  { id: 'agenda', nom: 'Google Agenda', famille: 'Organisation', voies: ['zapier'], fait: 'Voir tes rendez-vous, proposer des créneaux, créer un événement après ton oui.' },
  { id: 'tiktok', nom: 'TikTok', famille: 'Réseaux sociaux', voies: ['postiz'], fait: 'Programmer tes vidéos montées par Léo Studio, avec légende et hashtags.' },
  { id: 'youtube', nom: 'YouTube', famille: 'Réseaux sociaux', voies: ['postiz', 'zapier'], fait: 'Programmer vidéos et Shorts, titre, description et miniature.' },
  { id: 'instagram', nom: 'Instagram', famille: 'Réseaux sociaux', voies: ['postiz', 'zapier'], fait: 'Programmer posts, carrousels et Reels.' },
  { id: 'facebook', nom: 'Facebook (Pages)', famille: 'Réseaux sociaux', voies: ['postiz', 'zapier'], fait: 'Programmer les publications de ta page.' },
  { id: 'linkedin', nom: 'LinkedIn', famille: 'Réseaux sociaux', voies: ['postiz', 'direct'], fait: 'Préparer et programmer tes posts ; brouillons de messages pour tes prospects.' },
  { id: 'x', nom: 'X (Twitter)', famille: 'Réseaux sociaux', voies: ['postiz'], fait: 'Programmer posts et fils.' },
  { id: 'whatsapp', nom: 'WhatsApp', famille: 'Messagerie', voies: ['zapier', 'partage'], fait: 'Messages via WhatsApp Business (Zapier). Statuts : WhatsApp ne laisse aucune appli les publier ; Léo prépare le visuel et le texte, tu publies en un geste.' },
  { id: 'telegram', nom: 'Telegram', famille: 'Messagerie', voies: ['zapier'], fait: 'Envoyer des messages programmés à une chaîne ou un groupe.' },
  { id: 'drive', nom: 'Google Drive / Sheets', famille: 'Documents', voies: ['zapier'], fait: 'Ranger des fichiers, remplir un tableau de suivi.' },
  { id: 'notion', nom: 'Notion', famille: 'Documents', voies: ['zapier'], fait: 'Créer des pages et tenir un tableau de projets.' },
  { id: 'github', nom: 'GitHub', famille: 'Développement', voies: ['direct'], fait: 'Suivre tes dépôts, issues et versions.' },
];
export const VOIES = {
  postiz: { nom: 'Postiz', lien: P, comment: 'Crée un compte Postiz (ou installe-le gratuitement chez toi), branches-y tes réseaux, puis copie ta clé API (Réglages › API) et colle-la ici.' },
  zapier: { nom: 'Zapier', lien: Z, comment: 'Crée ton serveur MCP Zapier, choisis les actions (Gmail, Agenda, WhatsApp Business…), puis colle l’adresse dans la discussion : Léo le teste et le branche.' },
  direct: { nom: 'Direct', comment: 'Léo se connecte lui-même au service.' },
  partage: { nom: 'Partage', comment: 'Léo prépare tout et ouvre l’application : tu valides en un geste.' },
};

const etatVoies = () => {
  const c = config(), mcp = lireJson('serveurs-leo.json', {});
  const boite = lireJson('courriel.json', null);
  const tri = !!lireJson('gmail.json', null)?.refresh_token; // Gmail relié avec Google : seul ce lien permet de trier
  return { postiz: !!c.connecteurs?.postiz?.cle, zapier: !!mcp.zapier, direct: false, partage: true, gmail: !!boite || tri, tri, boite: boite?.adresse || null, fournisseur: boite?.fournisseur || null };
};

// L'état exact de Gmail, en mots simples : lire (mot de passe d'application) et trier (Google) sont deux branchements différents.
// Jamais de mot technique (IMAP) affiché à l'utilisateur.
const POUR_TRIER = 'tape « leo connecter-gmail » une fois';
export function etatGmail(v = etatVoies()) {
  if (!v.boite && !v.tri) return { lire: false, trier: false, texte: 'À brancher.' };
  if (v.boite && v.tri) return { lire: true, trier: true, texte: 'Gmail branché pour lire, préparer des brouillons et trier.' };
  if (v.tri) return { lire: false, trier: true, texte: 'Gmail branché pour trier (Google). Pour préparer des brouillons, ajoute aussi ta boîte avec un mot de passe d’application.' };
  if (v.fournisseur && v.fournisseur !== 'gmail') return { lire: true, trier: false, texte: 'Boîte branchée pour lire tes mails et préparer des brouillons. Le tri marche seulement avec Gmail pour l’instant.' };
  return { lire: true, trier: false, texte: `Gmail branché pour lire tes mails, pas encore pour les trier. Pour trier, relie Gmail avec ton compte Google : ${POUR_TRIER}.` };
}

export function vue() {
  const v = etatVoies();
  return CATALOGUE.map(x => {
    const branche = x.voies.find(w => w === 'direct' ? (x.id === 'gmail' ? v.gmail : false) : v[w] && w !== 'partage');
    const base = { ...x, compte: null, branche: branche || null, via: branche ? VOIES[branche].nom : null, voiesDetail: x.voies.map(w => ({ id: w, ...VOIES[w], pret: !!v[w] })) };
    if (x.id !== 'gmail') return base;
    const e = etatGmail(v);
    // Lecture seule : le badge et le texte le disent, pour ne pas laisser croire que le tri marche.
    const compte = v.boite ? (e.trier ? v.boite : `${v.boite}, pour lire tes mails`) : null;
    return { ...base, compte, etat: e.texte, peutTrier: e.trier, fait: e.lire && !e.trier ? `${x.fait} ${e.texte}` : x.fait };
  });
}

// ---------- Postiz ----------
const postiz = () => { const p = config().connecteurs?.postiz; if (!p?.cle) throw new Error('Postiz n’est pas branché : Paramètres › Connecteurs.'); return { url: (p.url || 'https://api.postiz.com/public/v1').replace(/\/$/, ''), cle: p.cle }; };
export async function brancherPostiz(cle, url) {
  cle = String(cle || '').trim(); if (cle.length < 10) throw new Error('Clé Postiz trop courte.');
  const base = (url || 'https://api.postiz.com/public/v1').replace(/\/$/, '');
  if (!/^https:\/\/[\w.-]+(:\d+)?(\/[\w\-./]*)?$/.test(base) && !/^http:\/\/(localhost|127\.0\.0\.1)(:\d+)?/.test(base)) throw new Error('Adresse Postiz invalide.');
  const r = await fetch(base + '/integrations', { headers: { Authorization: cle } });
  if (!r.ok) throw new Error(r.status === 401 ? 'Postiz refuse cette clé.' : `Postiz ne répond pas (${r.status}).`);
  const canaux = await r.json();
  const c = lireJson('config.json', {}); c.connecteurs = { ...(c.connecteurs || {}), postiz: { cle, url: base } }; ecrireJson('config.json', c);
  return (Array.isArray(canaux) ? canaux : canaux.integrations || []).map(i => ({ id: i.id, nom: i.name, type: i.providerIdentifier || i.identifier || i.type }));
}
export async function canaux() {
  const { url, cle } = postiz();
  const r = await fetch(url + '/integrations', { headers: { Authorization: cle } });
  if (!r.ok) throw new Error(`Postiz : ${r.status}`);
  const l = await r.json();
  return (Array.isArray(l) ? l : l.integrations || []).map(i => ({ id: i.id, nom: i.name, type: i.providerIdentifier || i.identifier || i.type }));
}
// Appelé seulement depuis une carte validée par toi (module « publications »).
export async function programmer({ texte, date, canaux: cibles }) {
  const { url, cle } = postiz();
  const corps = { type: date ? 'schedule' : 'now', date: new Date(date || Date.now()).toISOString(), shortLink: false, tags: [], posts: cibles.map(c => ({ integration: { id: c.id }, value: [{ content: texte, image: [] }], settings: { __type: c.type } })) };
  const r = await fetch(url + '/posts', { method: 'POST', headers: { Authorization: cle, 'Content-Type': 'application/json' }, body: JSON.stringify(corps) });
  if (!r.ok) throw new Error(`Postiz a refusé la publication (${r.status}) : ${(await r.text()).slice(0, 200)}`);
  return r.json().catch(() => ({}));
}
