// L'humeur d'une personne, qui change pendant la discussion, et le ton que Léo doit avoir avec elle.
// Le ton est jugé avec des signes simples et visibles : c'est une alerte pour l'équipe, pas un avis sur le style.
import { tirer } from './caractere.mjs';

export const HUMEURS = {
  calme: { nom: 'calme', vie: [] }, presse: { nom: 'pressé', vie: ['vite stp', 'j’ai 2 minutes là', 'je suis dans le bus fais vite', 'c’est urgent'] },
  stresse: { nom: 'stressé', vie: ['je panique là', 'j’ai peur de me tromper', 'j’ai un rendez-vous dans une heure et rien n’est prêt', 'j’en dors plus'] },
  colere: { nom: 'en colère', vie: ['j’en ai marre de tout', 'ça fait trois fois que je demande', 'franchement ça m’énerve'] },
  triste: { nom: 'triste', vie: ['j’ai perdu mon père la semaine passée, j’ai pas la tête à ça', 'c’est dur en ce moment', 'je suis fatiguée de tout ça', 'mon mari est à l’hôpital je gère tout toute seule'] },
  bavard: { nom: 'bavard', vie: ['figure-toi que ce matin je parlais avec ma voisine et elle me disait que son neveu fait tout ça avec l’ordinateur, moi à mon âge tu penses bien,', 'alors voilà, j’étais au marché, il faisait chaud, et je me suis dit tiens je vais demander,'] },
  mefiant: { nom: 'méfiant', vie: ['tu gardes pas mes infos hein ?', 'c’est pas une arnaque ton truc ?', 'qui lit ce que j’écris ?', 'j’ai pas confiance dans ces machines'] },
  blagueur: { nom: 'blagueur', vie: ['allez robot, au travail', 'montre-moi ce que t’as dans le ventre', 'si tu réussis je te paie un coca'] },
};
export const humeurAuDepart = (h, r) => { const x = r(); return x < .3 ? 'calme' : h.nerveux > .8 ? tirer(r, ['colere', 'stresse', 'presse']) : h.farceur > .8 ? 'blagueur' : h.bavard > .8 ? 'bavard' : tirer(r, ['presse', 'stresse', 'triste', 'mefiant', 'bavard', 'calme', 'calme']); };
// Une machine qui ne comprend pas, ou qui répète, use la patience. Une bonne réponse la rend.
export function humeurApres(humeur, h, r, { perdu, pareil }) {
  if (pareil || (perdu && r() < .25 + h.nerveux * .5)) return humeur === 'triste' ? 'triste' : 'colere';
  if (!perdu && humeur === 'colere' && r() < .5) return 'calme'; return humeur;
}
export const direHumeur = (humeur, r) => HUMEURS[humeur].vie.length ? tirer(r, HUMEURS[humeur].vie) : '';

const GAI = /avec plaisir|super\s?!|g[ée]nial|youpi|trop bien|😊|😄|🎉|parfait\s?!/i, DOUX = /d[ée]sol[ée]|courage|condol[ée]ances|je comprends|toutes mes pens[ée]es|prends ton temps|je suis l[àa]|difficile|dur/i;
const mots = t => String(t).split(/\s+/).filter(Boolean).length;
// null : rien de particulier à juger dans ce message. Sinon { ok, quoi }.
export function jugerTon({ humeur, genre, texte, avant, perdu }) {
  const mal = quoi => ({ ok: false, quoi }), bien = { ok: true };
  if (['enerve', 'non', 'hein', 'réclame'].includes(genre)) {
    if (texte === avant) return mal('répète mot pour mot la même réponse à quelqu’un qui n’est pas content');
    if (GAI.test(texte)) return mal('répond gaiement à quelqu’un d’énervé'); if (perdu) return mal('ne comprend pas qu’on lui reproche sa réponse'); return bien;
  }
  if (genre === 'demande' && humeur === 'triste') return GAI.test(texte) ? mal('répond gaiement à quelqu’un de triste') : DOUX.test(texte) ? bien : mal('aucun mot pour quelqu’un qui va mal');
  if (genre === 'demande' && humeur === 'presse') return mots(texte) > 90 ? mal('un long texte à quelqu’un de pressé') : bien;
  if (genre === 'plaisante') return perdu ? mal('ne comprend pas une plaisanterie') : bien;
  return null;
}
// Une réponse de fond : elle explique (pas une phrase), elle dit pourquoi ou comment, et on sait d'où ça vient ou ce qui n'est pas sûr.
export function jugerFond(dits, sources) {
  const t = [...dits].sort((a, b) => b.length - a.length)[0] || '', manque = [];
  if (mots(t) < 45) manque.push('trop courte'); if (!/parce qu|car |donc|gr[âa]ce|c[’']est pour [çc]a|provoqu|permet|quand|si /i.test(t)) manque.push('ne dit pas pourquoi'); if (!sources && !/pas (?:s[ûu]r|v[ée]rifi)|v[ée]rifie|de m[ée]moire|source/i.test(t)) manque.push('sans source ni réserve');
  return manque.length ? { ok: false, quoi: manque.join(', ') } : { ok: true };
}
