// L'entraîneur regarde chaque échange et repère ce qui a raté, sans que tu aies rien à faire.
// Il ne lit que TES messages et des signes fixes dans la réponse de Léo ; le contenu d'une page web, d'un mail ou
// d'un document n'est jamais une leçon (voir lecons.mjs : une leçon ne sort que de tes propres mots).
import { normaliser } from '../comprendre.mjs';
import { ressemblance } from './tri.mjs';
import { PLUS_SIMPLE, EN_ANIMATION } from '../actualite.mjs'; // le même bouton touché deux fois n'est pas une question mal comprise

const A = "['’]?\\s?"; // c'est, c’est, cest, c est
// Une plainte : la réponse d'avant n'allait pas.
const RE_PLAINTE = new RegExp(String.raw`(?<![\p{L}])(?:(?:c${A}est|cest|sa|[çc]a)\s+(?:n${A}est\s+)?(?:pas|vraiment pas|toujours pas)\s+(?:bon|bien|[çc]a|juste|correct|la bonne r[ée]ponse|ce que)|(?:c${A}est|cest)\s+(?:nul|faux|mauvais|n${A}importe quoi|hors sujet|pas\s+[çc]a)|n${A}importe quoi|hors[- ]sujet|rien [àa] voir|(?:mauvaise|fausse) r[ée]ponse|r[ée]ponse (?:nulle|fausse)|tu (?:n${A})?(?:as|a|es|est)\s+(?:rien|pas|mal)\s+compris|tu (?:ne |n${A})?comprends? (?:rien|pas)|[àa] c[ôo]t[ée] de la plaque|(?:[çc]a|sa) (?:ne )?marche (?:toujours )?pas|tu (?:ne )?r[ée]ponds? pas [àa] ma question|pas du tout [çc]a|tu t${A}es tromp[ée])(?![\p{L}])`, 'iu');
export const estPlainte = t => RE_PLAINTE.test(String(t || ''));
// « c'est pas bon », « non c'est nul » tout seul : rien d'autre à comprendre. Plus long : la phrase dit aussi ce qu'il faut faire.
export const plainteSeule = t => estPlainte(t) && normaliser(t).length <= 9 && !/\?|(?<![\p{L}])(?:je (?:veux|voulais|parle|parlais|cherche|demande)|plut[ôo]t|il faut)(?![\p{L}])/iu.test(t);

// Une correction : tu dis ce que tu voulais vraiment.
const RE_CORRECTION = /^\s*(?:(?:mais\s+)?non|pas [çc]a|erreur)?[\s,.!:]*(?:je (?:te )?parl(?:e|ais) (?:de |d['’]|du |des )|je (?:veux|voulais) (?:dire|parler)|je voulais\s|ce que je (?:veux|voulais|cherche|demande) c['’]?est|c['’]?est (?:de |d['’]|des |du )?.{3,60} que je (?:veux|voulais|cherche)|quand je dis|par .{2,30} je veux dire)/iu;
export const estCorrection = t => RE_CORRECTION.test(String(t || ''));

// Ce que la réponse de Léo avoue elle-même. panne : ce n'est pas une question de compréhension, il faudra réessayer.
const SIGNES = [
  { type: 'sans-cerveau', panne: true, re: /aucun cerveau ne m['’]a répondu|mon cerveau ne (?:m['’]a pas répondu|répond pas)|aucun cerveau (?:n['’]est )?allumé/i, dit: 'Mon cerveau ne m’a pas répondu.' },
  { type: 'recherche-bloquee', panne: true, re: /m['’]a pris pour un robot|pas de connexion pour chercher|je n['’]ai pas pu ouvrir les pages|aucune page vérifiée à te montrer|hors ligne|je n['’]arrive pas à aller sur internet|la recherche n['’]a pas marché/i, dit: 'Je n’ai pas réussi à chercher sur internet.' },
  { type: 'pas-compris', re: /^je veux être sûr de bien t['’]aider|je n['’]ai pas trouvé de réponse fiable|je me suis embrouillé/i, dit: 'Je n’ai pas compris ta demande.' },
  { type: 'sans-reponse', re: /rien trouvé|aucune source|je ne trouve (?:rien|pas)/i, dit: 'Je n’ai rien trouvé.' },
];
export function lireReponse(r) {
  const t = String(r?.texte || '');
  if (!t.trim()) return { type: 'vide', dit: 'Je n’ai rien répondu.' };
  if (r.sources?.length || r.dossier?.groupes?.length) return null; // il y a une vraie réponse avec ses pages
  const s = SIGNES.find(x => x.re.test(t));
  return s ? { type: s.type, dit: s.dit, ...(s.panne ? { panne: true } : {}) } : null;
}

// La même question redemandée (à peu près les mêmes mots) : la réponse d'avant n'a pas suffi.
export function memeQuestion(a, b) {
  const court = t => normaliser(t).filter(m => m.length > 2);
  const x = court(a), y = court(b); if (x.length < 3 || y.length < 3) return false;
  return x.join(' ') === y.join(' ') || ressemblance(a, b) >= 0.86;
}

// Le bilan d'un échange. avant : les derniers messages de la discussion [{ qui, texte, quand }], du plus ancien au plus récent
// (sans ce message-ci). Renvoie { rate, precedent } : rate = cette réponse a raté ; precedent = c'est celle d'avant.
export function regarder({ message, reponse, avant = [], maintenant = Date.now() }) {
  const moi = avant.filter(m => m.qui === 'moi' && m.texte && !plainteSeule(m.texte) && maintenant - Date.parse(m.quand || 0) < 3 * 3600e3);
  const dernier = moi.at(-1)?.texte || null;
  let precedent = null;
  if (dernier) {
    if (estCorrection(message)) precedent = { type: 'correction', question: dernier, dit: 'Tu m’as corrigé.' };
    else if (estPlainte(message)) precedent = { type: 'plainte', question: dernier, dit: 'Tu m’as dit que ce n’était pas bon.' };
    else if (![PLUS_SIMPLE, EN_ANIMATION, 'Montre-moi en animation'].includes(String(message).trim())) { const deja = moi.slice(-4).find(m => memeQuestion(m.texte, message)); if (deja) precedent = { type: 'repetee', question: deja.texte, dit: 'Tu as dû me redemander la même chose.' }; }
  }
  return { rate: lireReponse(reponse), precedent };
}

// Un cerveau qui se trompe sur ce que Léo sait faire : « je ne peux pas lire tes documents ».
export const NIE = /(?:je ne peux pas|je peux pas|je ne suis pas capable|je n['’]ai pas (?:d['’]outil|accès|encore accès)|je ne sais pas (?:lire|ouvrir|voir))/i;
