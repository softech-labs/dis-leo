// Les fiches des cerveaux : à quoi chacun sert POUR TOI, expliqué comme à un enfant de 5 ans.
// Léo s'en sert dans la discussion (« c'est quoi NVIDIA ? »), dans les guides et dans ses conseils.
import { EN_LIGNE, fournisseur } from './ia.mjs';
import { questionsPour } from './tarifs.mjs';

// image : la phrase-image ; usages : ce que Léo fera avec (3 max, court) ; attention : la limite honnête.
export const FICHES = {
  openrouter: { icone: '🚪', image: 'Un grand guichet : une seule clé t’ouvre la porte de dizaines de cerveaux (Qwen, DeepSeek, Gemma…). Je choisis le bon à chaque question.',
    usages: ['💬 Répondre à tes questions et discuter', '✍️ Écrire tes brouillons (messages, posts)', '🔀 Changer tout seul de cerveau si l’un ne marche plus'],
    attention: '50 questions par jour en gratuit, et la liste des modèles gratuits change souvent.' },
  nvidia: { icone: '🧪', image: 'NVIDIA fabrique les puces qui font tourner presque toutes les IA du monde. Sur son site pour développeurs, il prête GRATUITEMENT ses meilleurs cerveaux : Nemotron Ultra, DeepSeek, Kimi, GLM et Qwen.',
    usages: ['💻 Coder : relire et corriger ton code (Spring Boot, React…) avec Nemotron Ultra ou Qwen Coder', '✍️ Écrire long et bien : lettres, posts LinkedIn, articles avec DeepSeek ou Kimi', '🛟 Roue de secours : quand OpenRouter a fini ses 50 questions du jour, je passe sur NVIDIA sans que tu le voies'],
    attention: 'Les crédits gratuits sont limités dans le temps, et on ne peut poser que quelques questions par minute. Parfait comme 2e cerveau, pas comme seul cerveau.' },
  groq: { icone: '⚡', image: 'Le plus rapide du monde : il répond presque avant que tu aies fini de lire ta question.',
    usages: ['⚡ Réponses éclair quand on discute', '📬 Trier et résumer tes mails en quelques secondes', '🛟 Roue de secours n°2, environ 1 000 questions par jour'],
    attention: 'Ses modèles sont un peu moins bons en français que ceux de NVIDIA ou OpenRouter.' },
  zai: { icone: '🐉', image: 'GLM, le cerveau du chinois Zhipu, directement chez lui. Très bon en code, et l’un des moins chers du monde.',
    usages: ['💻 Coder vite pour presque rien', '📦 Les gros volumes : des milliers de questions pour 5 $', '🛟 Un cerveau payant qui ne te lâche jamais'],
    attention: 'Plus aucun modèle gratuit chez eux en API : il faut un petit solde. Le même GLM est gratuit chez NVIDIA.' },
  deepseek: { icone: '🐋', image: 'Le champion qualité / prix : un cerveau de très haut niveau pour quelques centimes.',
    usages: ['🧠 Les réflexions longues et difficiles', '✍️ Textes soignés en français', '🛟 Zéro coupure quand les gratuits sont saturés'],
    attention: 'Il faut recharger un solde. Tes textes peuvent servir à entraîner leurs modèles : n’y mets rien de secret.' },
  qwen: { icone: '☁️', image: 'Le Qwen officiel d’Alibaba : 90 jours offerts, puis tu paies ce que tu utilises.',
    usages: ['🌍 Très bon en français et en code', '🎁 1 million de jetons offerts par modèle pendant 90 jours'],
    attention: 'L’inscription Alibaba Cloud est longue (vérification d’identité ou carte possible).' },
  kimi: { icone: '🌙', image: 'Kimi, de Moonshot : le spécialiste des très longues tâches (lire un gros projet entier, coder pendant des heures).',
    usages: ['📚 Lire et comprendre un projet entier', '🤖 Les longues tâches de code « agent »'],
    attention: 'C’est le plus cher de la liste : environ 500 questions pour 5 $.' },
  freellmapi: { icone: '🧺', image: 'Un panier qui réunit les cadeaux de beaucoup d’IA : chacune offre un peu chaque jour, et quand l’une a fini, la suivante prend sa place. C’est une application à installer sur ton PC.',
    usages: ['💻 Continuer à coder quand Claude Code a atteint sa limite', '🔀 Une seule clé pour plusieurs IA gratuites', '🛟 Une roue de secours de plus quand mes autres cerveaux sont épuisés'],
    attention: 'Ces IA sont en ligne : elles lisent ce que tu leur montres. Je ne leur donne jamais tes documents. Toi non plus : ni mot de passe, ni code d’un client. Un seul compte par service.' },
};

const nb = n => new Intl.NumberFormat('fr-FR').format(n).replace(/[\u202f\u00a0]/g, ' ');
const mois = jours => jours < 45 ? `${Math.round(jours)} jours` : jours < 365 * 1.5 ? `${Math.round(jours / 30)} mois` : `plus d’un an`;

// Combien de temps durent 5 $ selon ton rythme.
export { nb };
export function dureeSolde(id, usd = 5) {
  const t = fournisseur(id)?.tarif;
  if (!t || t.mode === 'gratuit') return null;
  const q = questionsPour(usd, t);
  const rythmes = [[20, 'petit usage (20 questions par jour)'], [50, 'usage normal (50 par jour)'], [150, 'gros usage (150 par jour)']];
  return { questions: q, rythmes: rythmes.map(([n, nom]) => ({ parJour: n, nom, duree: mois(q / n), jours: Math.round(q / n) })) };
}

export function texteFiche(id) {
  const f = fournisseur(id), x = FICHES[id];
  if (!f || !x) return null;
  const d = dureeSolde(id);
  return [
    `${x.icone} ${f.nom}`,
    x.image,
    '',
    'Ce que je vais faire avec, pour toi :',
    ...x.usages.map((u, i) => `${'①②③'[i]} ${u}`),
    '',
    `Prix : ${f.tarif?.mode === 'gratuit' ? 'gratuit, sans carte bancaire.' : `pas d’abonnement, tu recharges un solde. 5 $ ≈ ${nb(d.questions)} questions :`}`,
    ...(d ? d.rythmes.map(r => `   • ${r.nom} : environ ${r.duree}`) : []),
    `À savoir : ${x.attention}`,
  ].join('\n');
}

// Les données de l'illustration animée « ce qu'il fait pour toi ».
export function illustrationFiche(id) {
  const f = fournisseur(id), x = FICHES[id];
  return { nom: f.nom.split(' (')[0], icone: x.icone, usages: x.usages, gratuit: f.tarif?.mode === 'gratuit' };
}

// Mon conseil : quoi brancher, dans quel ordre, et faut-il payer ?
export function conseil(branches = [], profil = {}) {
  const dev = (profil.metiers || []).includes('dev');
  const plan = ['openrouter', 'nvidia', 'groq'];
  const manque = plan.filter(id => !branches.includes(id));
  const lignes = [];
  if (!branches.length) lignes.push('Tu n’as encore aucun cerveau. Commence par OpenRouter : gratuit, 5 minutes, sans carte bancaire.');
  else lignes.push(`Tu as ${branches.map(id => fournisseur(id)?.nom).join(' et ')}. ${branches.length === 1 ? 'C’est bien, mais si ce cerveau est épuisé (50 questions par jour) ou en panne, je deviens muet.' : 'Bien : si l’un tombe, je passe tout seul à l’autre.'}`);
  if (manque.length) {
    lignes.push('', 'Mon conseil (tout gratuit) :');
    manque.forEach((id, i) => lignes.push(`${i + 1}. ${fournisseur(id).nom} — ${id === 'nvidia' ? `le plus puissant en gratuit${dev ? ', idéal pour ton code' : ''}. C’est TA roue de secours n°1.` : id === 'groq' ? 'ultra rapide, environ 1 000 questions par jour : roue de secours n°2.' : 'un seul compte pour des dizaines de cerveaux gratuits.'}`));
  } else lignes.push('', 'Tu as déjà les trois gratuits que je conseille. Rien d’autre à brancher.');
  const z = dureeSolde('zai'), ds = dureeSolde('deepseek');
  lignes.push('', `Faut-il payer ? Pas maintenant. Paie seulement si je te dis souvent « tous mes cerveaux gratuits sont saturés ». Alors 5 $ suffisent : Z.ai (≈ ${nb(z.questions)} questions, environ ${z.rythmes[1].duree} en usage normal) ou DeepSeek (≈ ${nb(ds.questions)} questions, plus fiable).`);
  return { texte: lignes.join('\n'), aBrancher: manque, chaine: [...branches, ...manque].map(id => ({ nom: fournisseur(id).nom.split(' (')[0], etat: branches.includes(id) ? 'branche' : 'conseille' })) };
}

export const IDS = Object.keys(FICHES).filter(id => EN_LIGNE.some(f => f.id === id));
