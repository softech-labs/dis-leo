// Transformer une erreur en leçon. Règle de sécurité : une leçon ne sort QUE des mots que tu as tapés
// (ta question et ta correction). Jamais d'une page web, d'un mail, d'un document ni d'une réponse de Léo.
import { normaliser, son, comprendre, INTENTIONS } from '../comprendre.mjs';
import { ressemblance } from './tri.mjs';

const sansS = m => m.replace(/[sx]$/, '');
const pareil = (a, b) => sansS(a) === sansS(b) || (a.length > 4 && son(a) === son(b));
const VIDES = new Set('je tu il elle on nous vous le la les un une des de du et ou en dans pour avec sur pas non mais que qui quoi veux voulais parle parlais dire cherche demande est sont mes mon ma tes ton ta encore tout toute tous leo'.split(' '));
const ARRET = /^(?:pas|et|mais|ou|que|qui|pour|avec|dans|en|au|aux|chez|quand|si|stp|svp|merci|non|the)$/;
const mots = t => String(t || '').match(/[\p{L}\p{N}]+(?:['’](?=\s|$))?|['’]/gu) || [];

// « bourses » dans ta question + « non, je parle de bourses d'études » → le mot « bourse » veut dire « bourses d'études ».
export function sensDepuis(question, correction) {
  const q = normaliser(question).filter(m => m.length > 3 && !VIDES.has(m));
  const c = String(correction || '').replace(/[’]/g, "'").replace(/\s+/g, ' ').trim();
  const def = /(?:quand je dis|par)\s+[«"]?\s*([\p{L} '-]{3,40}?)\s*[»"]?[\s,]+(?:je veux dire|je parle (?:de|des|du)|c'est|ça veut dire|ca veut dire)\s+(?:de |des |du |d'|les |la |le |une? )?[«"]?\s*([\p{L} '-]{3,60}?)\s*[»"]?\s*[.!]*$/iu.exec(c)
    || /^\s*[«"]?([\p{L}-]{3,30})[»"]?\s*(?:=|ça veut dire|ca veut dire|signifie|veut dire)\s*[«"]?([\p{L} '-]{3,60}?)[»"]?\s*[.!]*$/iu.exec(c);
  if (def) return { mot: sansS(normaliser(def[1]).at(-1) || ''), sens: def[2].trim() };
  // Le nom de ta question, repris avec un complément : « bourses d'études », « offres de stage », « carte grise ».
  const t = c.replace(/^.*?\b(?:parle|parlais|dire|voulais|veux|cherche|demande|c'est)\b\s*/iu, '');
  const re = /(?<![\p{L}])([\p{L}]{4,})\s+(d'\s?[\p{L}]{3,}|(?:de|du|des|à|en|pour)\s+(?:la |le |les |l')?[\p{L}]{3,}|[\p{L}]{4,})/giu;
  let m; while ((m = re.exec(t))) {
    const mot = normaliser(m[1])[0]; re.lastIndex = m.index + m[1].length;
    if (!mot || VIDES.has(mot) || !q.some(x => pareil(x, mot))) continue;
    const suite = normaliser(m[2]); if (suite.length === 1 && (VIDES.has(suite[0]) || ARRET.test(suite[0]))) continue;
    if (suite.length === 1 && q.includes(suite[0])) continue; // ces deux mots étaient déjà ensemble dans la question
    return { mot: sansS(mot), sens: `${m[1]} ${m[2]}`.replace(/\s+/g, ' ').trim().toLowerCase() };
  }
  return null;
}

// Applique les sens appris à une nouvelle phrase. Seulement si elle ressemble à la question d'origine
// (« quel est le cours de la bourse ? » ne devient pas une bourse d'études).
export function preciser(message, lecons) {
  let texte = String(message || ''); const faits = [];
  for (const l of lecons.filter(x => x.type === 'sens' && x.etat === 'active')) {
    const n = normaliser(texte); if (!n.some(m => pareil(m, l.mot))) continue;
    const plus = normaliser(l.sens).filter(m => m.length > 2 && !pareil(m, l.mot) && !VIDES.has(m));
    if (!plus.length || plus.every(p => n.some(m => pareil(m, p)))) continue; // déjà précisé
    const contexte = normaliser(l.question || '').filter(m => m.length > 3 && !VIDES.has(m) && !pareil(m, l.mot));
    if (contexte.length && !contexte.some(k => n.some(m => pareil(m, k))) && ressemblance(message, l.question) < 0.4) continue;
    const re = new RegExp(`(?<![\\p{L}])${l.mot.split('').map(c => ({ e: '[eéèêë]', a: '[aàâ]', u: '[uùûü]', i: '[iîï]', o: '[oôö]', c: '[cç]' }[c] || c)).join('')}[sx]?(?![\\p{L}])`, 'iu');
    if (!re.test(texte)) continue;
    texte = texte.replace(re, l.sens); faits.push(l);
  }
  return { texte, faits };
}

// Le but d'une phrase dite clairement (une action que Léo comprend à coup sûr), ou null.
export function butClair(texte) {
  const c = comprendre(texte);
  return c.certitude === 'sur' && !['salut', 'merci', 'aide'].includes(c.meilleure.id) ? c.meilleure.id : null;
}
export const phraseDuBut = id => INTENTIONS.find(i => i.id === id)?.phrase || null;

// Une erreur + ce que tu voulais → une leçon { type, … } ou null si on n'en tire rien de sûr.
// sens : un mot précisé · phrase : ta façon de dire une action de Léo · consigne : ta phrase, relue par le cerveau.
export function tirerLecon(question, attendu) {
  const a = String(attendu || '').trim(); if (a.length < 3) return null;
  const s = sensDepuis(question, a);
  if (s?.mot && s.sens) return { type: 'sens', mot: s.mot, sens: s.sens, question, texte: `Quand tu dis « ${s.mot} », tu parles de « ${s.sens} ».` };
  const but = butClair(a.replace(/^\s*(?:non[\s,.!]*)?(?:je (?:veux|voulais)|plut[ôo]t)\s+(?:que tu\s+)?/iu, ''));
  if (but && butClair(question) !== but) return { type: 'phrase', phrase: question, but, question, texte: `« ${question} » veut dire : ${phraseDuBut(but).toLowerCase()}.` };
  if (normaliser(a).length < 3) return null;
  return { type: 'consigne', question, consigne: a, texte: `Quand tu demandes « ${question} », tu veux : ${a}` };
}
