// « Combien ça fait 12 sacs à 4 500 et 2 000 de transport ? », « 20 % de 3 400 », « 540 euros moins 15 % » : un calcul se fait, il ne se
// cherche pas sur internet, et un petit cerveau s'y trompe. Léo calcule lui-même, montre l'opération, et ne devine jamais.
import { plat } from './validite.mjs';

const NOMBRE = String.raw`\d{1,3}(?:[ .\u00a0\u202f]\d{3})+(?:,\d+)?|\d+(?:[.,]\d+)?`;
const lireNombre = s => { const t = s.replace(/[ \u00a0\u202f]/g, ''); return Number(/^\d{1,3}(?:\.\d{3})+(?:,\d+)?$/.test(t) ? t.replace(/\./g, '').replace(',', '.') : t.replace(',', '.')); };
const MONNAIES = [[/€|euros?|eur\b/, '€'], [/f ?cfa|xaf|xof|cfa/, 'FCFA'], [/dollars?|\$/, '$'], [/dirhams?|\bdh\b/, 'dirhams'], [/francs?|chf/, 'francs']];
export const ecrire = n => (Math.round(n * 100) / 100).toLocaleString('fr-FR', { maximumFractionDigits: 2 }).replace(/[\u00a0\u202f]/g, ' ');
// Ce qui dit qu'on veut un résultat, et ce qui dit qu'on parle d'autre chose (un papier à faire, une date, une vraie question).
const VEUT = /(?<![a-z])(?:combien|calcul\w*|total|ca (?:fait|donne|vaut)|sa fait|resultat|resous|egale?|en tout|additionne|multiplie)(?![a-z])|=\s*\??$/;
const AUTRE = /(?<![a-z])(?:j'?ai (?:fait|fini|livre|vendu|termine|pose|cousu)|devis|factures?|lettre|rappell?e|rappels?|budget|routine|depens\w*|convertis|age|ans|heures? de (?:route|train|vol)|temps|coute\w*|cout|prix d[eu']|salaire|distance|habitants?|km|en (?:19|20)\d\d)(?![a-z])/;
const MOTS = new Set('combien ca sa cela fait font donne vaut faut calcule calcul calculer moi me le la les un une de des du d l c est et ou en tout au total pour a je j ai dis dit deja stp svp s il te vous plait plaît vite euh alors donc quoi stp leo resous resultat egal egale quand meme si on additionne multiplie par chacun chacune unite piece l\' transport livraison reduction remise solde rabais taxe tva pourboire merci bonjour salut tu peux peut tiens hein la là du coup bah faire compte'.split(' '));

// Renvoie { valeur, operation, monnaie } ou null si ce n'est pas clairement un calcul.
export function lireCalcul(texte) {
  const brut = String(texte || '').slice(0, 300); let t = plat(brut).replace(/[’‘]/g, "'").replace(/[\u00a0\u202f]/g, ' ');
  if (AUTRE.test(t) || (t.match(/\d+/g) || []).length < 2 || /\d\s*h\s*\d|\d{1,2}[/-]\d{1,2}[/-]\d{2,4}|(?:\+|00)\d{9,}/.test(t)) return null;
  t = t.replace(/(?<=[a-z])-(?=[a-z])/g, ' '); // « dis-moi » n'est pas une soustraction
  const monnaie = MONNAIES.find(([r]) => r.test(t))?.[1] || '';
  // Les mots deviennent des signes. « 5 sacs à 1 500 » : cinq fois mille cinq cents.
  let s = t.replace(new RegExp(`(${NOMBRE})`, 'g'), (_, n) => ` #${lireNombre(n)} `)
    .replace(/€|(?<![a-z])(?:euros?|eur|f ?cfa|xaf|xof|cfa|dollars?|dirhams?|dh|francs?|chf|balles)(?![a-z])|\$/g, ' ').replace(/(?:pour ?cents?|%)/g, ' % ')
    .replace(/divise[rz]?s?\s+(?:par|en)|(?<=#[\d.]+\s+)(?:÷|\/|:|partage\w* (?:en|par|entre))/g, ' / ').replace(/multiplie\w*\s+par|(?<![a-z])(?:fois|foi)(?![a-z])|(?<=#[\d.]+\s+)[x×*](?=\s+#)/g, ' * ')
    .replace(/(?<![a-z])(?:plus|ajoute\w*)(?![a-z])|\+/g, ' + ').replace(/(?<![a-z])(?:moins|enleve|retire)(?![a-z])|[−–]|(?<=\s)-(?=\s)/g, ' - ').replace(/ {2,}/g, ' ');
  const chiffre = String.raw`#([\d.]+)`;
  const p = new RegExp(`${chiffre} % (?:de|sur|d') (?:l[ea]s? )?${chiffre}`).exec(s); // « 20 % de 3 400 »
  if (p && !/#/.test(s.replace(p[0], ''))) return fini(+p[2] * +p[1] / 100, `${ecrire(+p[1])} % de ${ecrire(+p[2])}`, monnaie, s.replace(p[0], ' '), t);
  const r = new RegExp(`${chiffre} (?:avec |a )?(?:(-|\\+)|(?:de |une |la )*(?:reduction|remise|rabais|solde) (?:de )?) ?${chiffre} %(?: (?:de )?(?:reduction|remise|rabais|taxe|tva))?`).exec(s); // « 540 moins 15 % »
  if (r && !/#/.test(s.replace(r[0], ''))) { const plus = r[2] === '+'; return fini(+r[1] * (1 + (plus ? 1 : -1) * +r[3] / 100), `${ecrire(+r[1])} ${plus ? 'plus' : 'moins'} ${ecrire(+r[3])} %`, monnaie, s.replace(r[0], ' '), t); }
  if (s.includes('%')) return null;
  // « 12 sacs à 4500 et 2000 de transport » : le nom de la chose, puis son prix ; « et » ajoute.
  s = s.replace(new RegExp(`${chiffre} ([a-z' ]{2,30}?) (?:a|au prix de|@) ${chiffre}`, 'g'), (tout, a, quoi, b) => (quoi.split(/[ ']+/).length <= 4 ? ` #${a} * #${b} ` : tout));
  s = s.replace(new RegExp(`(?<=#[\\d.]+ (?:[a-z' ]{0,25} )?)(?:et|est|puis|avec)(?= (?:les? |la )?${chiffre})`, 'g'), ' + ');
  const jetons = s.match(/#[\d.]+|[-+*/]|[a-z]+/g) || [], expr = [], reste = [];
  for (const j of jetons) (/^[a-z]+$/.test(j) ? reste : expr).push(j);
  if (expr.length < 3 || expr.length > 41 || expr.length % 2 === 0 || expr.some((x, i) => (i % 2 ? !/^[-+*/]$/.test(x) : x[0] !== '#'))) return null;
  // Les multiplications d'abord, puis les additions. Une division par zéro n'a pas de réponse.
  const n = [+expr[0].slice(1)], op = []; for (let i = 1; i < expr.length; i += 2) { const b = +expr[i + 1].slice(1); if (expr[i] === '*') n[n.length - 1] *= b; else if (expr[i] === '/') { if (!b) return null; n[n.length - 1] /= b; } else { op.push(expr[i]); n.push(b); } }
  const montre = expr.map((x, i) => (i % 2 ? { '*': '×', '/': '÷', '-': '−', '+': '+' }[x] : ecrire(+x.slice(1)))).join(' ');
  return fini(op.reduce((a, o, i) => (o === '+' ? a + n[i + 1] : a - n[i + 1]), n[0]), montre, monnaie, reste.join(' '), t);
}
// Une vraie demande de calcul : on la demande (« combien », « total »…), ou la phrase ne contient presque rien d'autre.
function fini(valeur, operation, monnaie, reste, t) {
  if (!Number.isFinite(valeur) || Math.abs(valeur) > 1e15) return null;
  const autres = (reste.match(/[a-z]{2,}/g) || []).filter(m => !MOTS.has(m)); if (!(VEUT.test(t) ? autres.length <= 6 : autres.length <= 1)) return null;
  return { valeur, operation, monnaie };
}
export function reponseCalcul(texte) {
  // « j'ai 2 minutes là, 132 + 36 + 381 ? » : l'opération écrite avec ses signes, au milieu d'une phrase.
  const signes = /\d[\d .,]*(?:\s*[+×*÷]\s*\d[\d.,]*)+/.exec(String(texte || '').slice(0, 300))?.[0], c = lireCalcul(texte) || (signes && /\?|combien|calcul|total/i.test(texte) ? lireCalcul(signes) : null); if (!c) return null; const m = c.monnaie ? ` ${c.monnaie}` : '';
  return { texte: `**${ecrire(c.valeur)}${m}**\n\nLe calcul : ${c.operation} = ${ecrire(c.valeur)}${m}.`, humeur: 'explique', calcul: { valeur: Math.round(c.valeur * 100) / 100 } };
}
