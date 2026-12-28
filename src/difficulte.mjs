// Une demande est-elle facile ou difficile ? Des règles simples, sans cerveau et sans attendre.
//   facile    : une réponse courte suffit (il écrit moins, tu attends moins) ;
//   normale   : le cerveau du PC répond, comme d'habitude ;
//   difficile : le cerveau du PC répond d'abord, et Léo propose un bouton pour redemander à ton cerveau en ligne, plus fort. Rien ne part sans ton clic.
const plat = t => String(t || '').normalize('NFD').replace(/[\u0300-\u036f]/g, '').toLowerCase().replace(/[’`]/g, "'");
const LONG = /\b(?:ecri\w*|redige\w*|expli\w*|list\w*|donne\w*|propose\w*|idees?|plans?|compar\w*|racont\w*|comment|pourquoi|aide\w*|resum\w*|tradui\w*|corrig\w*|detail\w*|complet\w*|etapes?|exemples?|conseil\w*|reflech\w*|analys\w*|programm\w*|code|script|poeme|histoire|lettre|mail|message|suite|continue\w*|developpe\w*|tableau\w*|quel(?:le)?s|cite\w*|recettes?|tous|toutes|programmes?|menus?|\d+)\b/;
const CODE = /\b(?:(?:ecri\w*|code|cree|fais|genere|corrige|debogue|optimise|refactorise)\b.{0,40}\b(?:programme(?! (?:de|d'|pour|sur))|script|fonction|requete|classe|composant|algorithme|api|code|regex|page web|site)|bug\b.{0,60}\b(?:code|fonction|programme|script)|(?:javascript|typescript|python|java|spring|react|sql|php|laravel|angular|node)\b.{0,80}\b(?:fonction|erreur|code|classe|requete|projet|composant|script))/;
const POUSSE = /\b(?:business plan|plan (?:detaille|complet|d'affaires|sur \d+)|etude de marche|analyse (?:juridique|financiere|detaillee|complete|approfondie|en profondeur)|strategie (?:complete|detaillee|commerciale|marketing)|demontre\w*|prouve\w*|demonstration|dissertation|problematique|architecture (?:logicielle|technique)|avantages et (?:les )?inconvenients|pour et (?:le )?contre|cahier des charges|calcule\w*.{0,60}\b(?:interets?|amortissement|rentabilite|probabilite))\b/;

export function difficulte(message) {
  const t = plat(message).replace(/\s+/g, ' ').trim(), n = t ? t.split(' ').length : 0;
  if (CODE.test(t) || POUSSE.test(t) || n > 90 || (t.match(/\?/g) || []).length >= 4) return 'difficile';
  if (n <= 14 && !LONG.test(t)) return 'facile';
  return 'normale';
}
export const EN_PEU = 'Sa phrase est courte : une réponse courte suffit (1 à 3 phrases), sauf s’il demande une liste ou des détails.\n';
// La phrase du bouton : elle est comprise par sens.mjs (consigneCerveau), qui reprend ta question avec le cerveau en ligne.
export const PLUS_FORT = 'Demande à mon cerveau en ligne';
