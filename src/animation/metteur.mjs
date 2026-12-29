// La mise en scène : d'une phrase à ce qu'il faut DESSINER. Par règles seules, sans cerveau, tout de suite.
// « Les anticorps se fixent sur le virus » → { monde: 'corps', acteurs: [anticorps ×3, virus], gestes: [fixe(anticorps, virus)] }.
// La règle : plutôt une image calme (« montre ») qu'une image fausse. Une phrase qui dit « ne… pas », « sans » ou « empêche » ne montre
// jamais le geste nié. Un sujet que Léo ne sait pas dessiner n'est pas remplacé par le nom d'à côté (« la paroi des cellules » n'est pas « les cellules »).
// - analyser(phrase, { contexte })        : ce qui agit, sur quoi (acteurs et gestes trouvés dans les mots de la phrase).
// - mettreEnScene(scenes, { question, sujet }) : les mêmes scènes, avec leur tableau ; un acteur garde son id d'une scène à l'autre.
// - tableauSur(tableau)                   : la liste blanche (contrat de la scène) ; null si quelque chose manque ou n'existe pas.
import { plat } from '../validite.mjs';
import { trouver, mondeDe, connu, lisse, dure } from './lexique.mjs';
import { phraseSimple } from './phrases-simples.mjs';
import { gabaritDe, etapeDe, etranger, horsSujet } from './gabarits.mjs';

export const MONDES = 'corps sang nature ciel mer sousterre espace ville marche maison labo usine ecole neutre'.split(' ');
// verbe → le nombre d'acteurs qu'il lui faut (au moins, au plus). tourne avec un seul acteur : il tourne sur lui-même (une roue, une turbine).
export const VERBES = { montre: [1, 1], entre: [1, 2], sort: [1, 2], avance: [2, 2], monte: [1, 1], descend: [1, 1], grandit: [1, 1], retrecit: [1, 1], multiplie: [1, 1], disparait: [1, 1], attaque: [2, 2], detruit: [2, 2], fixe: [2, 2], mange: [2, 2], bloque: [2, 2], protege: [2, 2], reconnait: [2, 2], memorise: [2, 2], produit: [2, 2], contient: [2, 2], transforme: [2, 3], donne: [3, 3], relie: [2, 2], attire: [2, 2], tourne: [1, 2], circule: [1, 1], chauffe: [1, 1], refroidit: [1, 1], augmente: [1, 1], diminue: [1, 1], compare: [2, 2], explose: [1, 1], casse: [1, 1] };
export const NOM_MAX = 22, ACTEURS_MAX = 4, GESTES_MAX = 3;

// ---------- Les familles de verbes ----------
// Terminaisons des verbes en -er (après avoir enlevé les accents), puis les autres, écrites en entier.
const ER = '(?:e|es|ent|er|ait|aient|a|ant|era|eront|erait|eraient|ee|ees|erent)';
const er = (...l) => l.map(r => `${r}${ER}`).join('|');
// [geste, mots, options]. se: true = seulement « se… », false = jamais « se… ». sur: les mots qui amènent l'autre acteur.
// quoi: comment lire la phrase (voir gestesDe).
const FAMILLES = [
  ['multiplie', er('multipli', 'reproduis', 'divis', 'proliferi?', 'propag') + '|reprodui(?:t|sent|re|sait|saient)|repand(?:ent|re|ait|aient)?', { se: true, quoi: 'seul' }],
  ['multiplie', er('prolifer', 'pullul'), { quoi: 'seul' }],
  ['fixe', er('fix', 'coll', 'accroch', 'attach', 'agripp', 'amarr') + '|li(?:e|ent|er|ait|aient)', { se: true, quoi: 'vers', sur: 'sur a contre' }],
  ['fixe', er('adher'), { quoi: 'vers', sur: 'a sur' }],
  ['transforme', er('transform', 'chang', 'decompos') + '|converti(?:t|ssent|r)|metamorphos(?:e|ent|er)', { se: true, quoi: 'devient', sur: 'en' }],
  ['transforme', er('transform', 'chang') + '|converti(?:t|ssent|r|s|e|es)?', { se: false, quoi: 'change', sur: 'en' }],
  ['transforme', 'devien(?:t|nent|ne|dra|dront)|devenir|devenu(?:e|es|s)?|devenai(?:t|ent)', { quoi: 'etre' }],
  ['evapore', er('evapor', 'vaporis'), { quoi: 'seul' }],
  ['mange', er('mang', 'aval', 'devor', 'diger', 'phagocyt', 'absorb', 'croqu', 'brout', 'engloutiss') + '|englouti(?:t|r)?', { quoi: 'objet' }],
  ['mange', 'nourri(?:t|ssent|r)', { se: true, quoi: 'vers', sur: 'de' }],
  ['tourne', er('tourn', 'gravit', 'orbit'), { quoi: 'vers', sur: 'autour' }],
  ['injecte', er('inject', 'introdui', 'plac', 'implant', 'inocul', 'enfonc') + '|introdui(?:t|sent|re|ts|te|tes)|met(?:tent|tre)?|mis(?:e|es)?', { se: false, quoi: 'deplace', sur: 'dans' }],
  ['entre', er('entr', 'penetr', 'rentr') + '|envahi(?:t|ssent|r)', { quoi: 'vers', sur: 'dans par', direct: true }],
  ['entre', er('infiltr', 'introduis', 'engouffr', 'install', 'gliss', 'enfonc', 'log') + '|introdui(?:t|sent|re)', { se: true, quoi: 'vers', sur: 'dans' }],
  ['aspire', er('inspir', 'respir', 'capt', 'captur', 'aspir', 'pomp', 'puis', 'preleve?', 'collect', 'recuper') + '|boi(?:t|vent)|boire|pui(?:sent|se)', { se: false, quoi: 'prend' }],
  ['sort', 'sor(?:t|tent|tir|tait|taient|ti|tie|ties|tis|tira)|jailli(?:t|ssent|r)|' + er('emerg', 'quitt'), { quoi: 'vers', sur: 'de du d', direct: true }],
  ['sort', er('echapp', 'ecoul', 'degag'), { se: true, quoi: 'vers', sur: 'de du d' }],
  ['rejette', er('rejett?', 'liber', 'relach', 'expuls', 'evacu', 'degag', 'crach', 'expir', 'diffus', 'projett?', 'deverss?', 'sem') + '|emet(?:tent|tre)?|rejeter|projeter|emis(?:e|es)?', { se: false, quoi: 'rejet' }],
  ['reconnait', 'reconnai(?:t|ssent|tre)|reconnu(?:e|es|s)?|' + er('reper', 'detect', 'identifi', 'observ', 'surveill', 'remarqu', 'examin'), { se: false, quoi: 'objet' }],
  ['memorise', er('memoris') + '|retien(?:t|nent)|retenir', { se: false, quoi: 'objet' }],
  ['memorise', 'souvien(?:t|nent)|souvenir', { se: true, quoi: 'vers', sur: 'de du d' }],
  ['recoit', er('emprunt', 'achet', 'obtien') + '|recoi(?:t|vent)|recu(?:e|s|es)?|recevoir|obtien(?:t|nent)|obtenir', { se: false, quoi: 'recoit' }],
  ['garde', er('gard', 'conserv'), { se: false, quoi: 'garde' }],
  ['attaque', er('attaqu', 'infect', 'agress', 'endommag', 'abim', 'contamin', 'parasit', 'menac') + '|comba(?:t|ttent|ttre|ttu)|envahi(?:t|ssent|r|e|es|s)', { se: false, quoi: 'objet' }],
  ['attaque', er('lutt') + '|bat(?:tent|tre)?', { quoi: 'vers', sur: 'contre' }],
  ['attaque', er('attaqu'), { se: true, quoi: 'vers', sur: 'a' }],
  ['detruit', 'detrui(?:t|sent|re|ts|te|tes|sait|saient)|' + er('tu', 'elimin', 'erad(?:i|iqu)', 'exterminee?', 'aneanti(?:ss)?', 'supprim', 'dissoudr?'), { se: false, quoi: 'objet' }],
  ['bloque', er('bloqu', 'arret', 'stopp', 'neutralis', 'pieg', 'emprisonn', 'frein', 'empech', 'retard') + '|retien(?:t|nent)|ralenti(?:t|ssent|r)', { se: false, quoi: 'objet' }],
  ['protege', er('proteg', 'immunis', 'abrit') + '|defend(?:ent|re|ait|aient|u|us)?', { se: false, quoi: 'protege' }],
  ['produit', 'produi(?:t|sent|re|ts|te|tes|sait|saient)|' + er('produis', 'fabriqu', 'secret', 'gener', 'cre', 'engendr', 'synthetis', 'elabor', 'imprim') + '|pond(?:ent|re|u|us)?', { se: false, quoi: 'produit' }],
  ['contient', 'contien(?:t|nent|ne)|contenir|contenai(?:t|ent)|contenu(?:e|es|s)?|' + er('renferm', 'abrit', 'comport', 'poss?ed'), { se: false, quoi: 'objet' }],
  ['contient', er('transport'), { se: false, quoi: 'transporte' }],
  ['donne', er('donn', 'envoi', 'envoy', 'vers', 'prett?', 'apport', 'distribu', 'livr', 'rembours', 'fourniss', 'pai', 'pay', 'livr', 'confi', 'transfer') + '|fourni(?:t|r|e|es|s)?|transmet(?:tent|tre)?|transmis(?:e|es)?|vend(?:ent|re|u|us|ue|ues)?|offr(?:e|ent|ir)|rend(?:ent|re)?', { se: false, quoi: 'donne', sur: 'a au aux vers' }],
  ['entre', er('aliment', 'allum'), { se: false, quoi: 'objet' }], // « le courant allume la lampe »
  ['contient', '(?:compos|constitu|form)(?:e|ee|es|ees)|rempli(?:e|s|es)?|fait(?:e|s|es)', { quoi: 'compose' }],
  ['relie', er('reli', 'connect', 'raccord', 'branch') + '|uni(?:t|ssent|r)', { quoi: 'relie', sur: 'a au aux et avec' }],
  ['attire', er('attir', 'aimant'), { se: false, quoi: 'objet' }],
  ['augmente', er('augment', 'hauss', 'doubl', 'tripl', 'progress') + '|accroi(?:t|ssent|tre)|croi(?:t|ssent)|croitre|flamb(?:e|ent|er)', { quoi: 'cause' }],
  ['diminue', er('diminu', 'baiss', 'chut', 'recul') + '|redui(?:t|sent|re|ts|te|tes)|decroi(?:t|ssent)|decroitre', { quoi: 'cause' }],
  ['chauffe', er('chauff', 'rechauff', 'echauff', 'brul') + '|bou(?:t|illent|illir)', { quoi: 'cause' }],
  ['refroidit', 'refroidi(?:t|ssent|r|e|es|s)?|gel(?:e|ent|er)|congel(?:e|ent|er)|solidifi(?:e|ent|er)', { quoi: 'cause' }],
  ['monte', er('mont', 'elev', 'remont', 'envol', 'decoll', 'grimp', 'soulev'), { quoi: 'seul' }],
  ['descend', 'descend(?:ent|re|ait|aient|u|us|ue|ues)?|' + er('tomb', 'retomb', 'plong') + '|coul(?:e|ent) a pic', { quoi: 'seul' }],
  ['circule', er('circul', 'coul', 'ruissell?', 'voyag', 'flott', 'deplac') + '|parcour(?:t|ent|ir)', { quoi: 'seul', ou: 'vers' }],
  ['avance', er('approch'), { se: true, quoi: 'vers', sur: 'de du d a' }],
  ['avance', er('travers', 'dirig', 'arriv', 'pass', 'atteig?n', 'retourn', 'bris') + '|va|vont|aller|attein(?:t|dre)|rejoi(?:nt|gnent|ndre)|parvien(?:t|nent)|parvenir|revien(?:t|nent)', { quoi: 'vers', sur: 'dans vers a au aux jusqu sur', direct: true }],
  ['grandit', 'grandi(?:t|ssent|r)|grossi(?:t|ssent|r)|' + er('pouss', 'gonfl', 'dilat', 'allong', 'developp', 'etend', 'germ') + '|etend(?:ent|re)?', { quoi: 'seul' }],
  ['retrecit', er('contract', 'effondr') + '|retreci(?:t|ssent|r)|fond(?:ent|re|ait|aient|u|us|ue|ues)?|rapetiss(?:e|ent|er)', { quoi: 'seul' }],
  ['disparait', 'disparai(?:t|ssent|tre)|disparu(?:e|es|s)?|meur(?:t|ent)|mourir|mort(?:s|es)?|etei(?:nt|gnent|ndre)', { quoi: 'seul' }],
  ['explose', er('explos', 'eclat'), { quoi: 'seul' }],
  ['casse', er('cass', 'bris', 'fissur', 'craqu', 'fractur', 'broi', 'broy', 'decoup', 'ecras', 'mach') + '|romp(?:t|ent|re)', { quoi: 'cause' }],
].map(([g, mots, o]) => ({ g, re: new RegExp(`^(?:${mots})$`), ...o, sur: new Set((o.sur || '').split(' ').filter(Boolean)) }));

const mots = s => new Set(s.split(' '));
const ETRE = mots('est sont etait etaient etre ete sera seront serait seraient fut furent soit soient'), AVOIR = mots('a ont avait avaient avoir aura auront ayant');
const AIDE = mots('peut peuvent pouvoir pourra pourrait pourraient doit doivent va vont vient viennent commence commencent continue continuent finit finissent cherche sert servent permet permettent aide aident reussit fait font faire laisse laissent tend tendent parvient arrive');
const NON = mots('pas jamais plus aucun aucune rien ni guere nullement'), CLITIQUE = mots('se s y en le la les l lui leur nous vous me m te t');
const ARTICLE = mots('le la les l un une des ce cet cette ces son sa ses leur leurs mon ma mes notre nos votre vos chaque plusieurs quelques certains certaines tout tous toute toutes du aucun aucune deux trois quatre cinq six sept huit neuf dix beaucoup');
const ADVERBE = mots('alors ainsi donc aussi ensuite puis enfin tres trop plus moins bien mal peu toujours souvent parfois encore deja vite surtout meme egalement petit presque beaucoup ne n pas jamais tout toute tous directement seulement chaque jour fois peu a peu autour bas haut dessus dessous vraiment aussitot bientot longtemps ailleurs partout ici la-bas soit propre propres seul seule seuls seules');
const ADJ = /^(?:petite?s?|grande?s?|gros(?:se|ses)?|nouve(?:au|aux|lles?|l)|vraie?s?|veritables?|memes?|autres?|certaine?s?|nombreu(?:x|ses)|diver(?:s|ses)|differente?s?|premi(?:er|ers|ere|eres)|dernier\w*|fort(?:e|s|es)?|jeunes?|vie(?:ux|illes?)|bon(?:ne|s|nes)?|mauvais\w*|puissante?s?|enormes?|immenses?|minuscules?|deux|trois|quatre|cinq|six|sept|huit|neuf|dix|\d+|premieres?|principa(?:l|le|ux|les)|futur\w*|faux|fausse|chaude?s?|froide?s?|simples?|propres?|precieu(?:x|se|ses))$/;
// « une grande quantité de… », « la plupart des… », « un type de… » : on regarde le nom d'après.
const TRANSPARENT = mots('quantite quantites nombre partie parties plupart majorite ensemble groupe groupes sorte sortes type types espece especes million millions milliard milliards millier milliers centaine centaines dizaine dizaines litre litres kilo kilos tonne tonnes couche couches tas flot jet jets reste moitie quart tiers litres grain grains goutte gouttes peu plein beaucoup production niveau montee formation masse masses surface bout');
const PREP = mots('dans sur sous par pour avec sans contre vers chez entre pendant depuis avant apres a au aux en jusqu selon grace malgre comme lors durant autour travers dans via hors des du de d');
const DUR = /^[.;:!?()«»—–]$/, SUBORD = mots('quand lorsque lorsqu si car parce puisque puisqu mais tandis alors-que comme donc or tant pendant-que'), REL = mots('qui que qu dont ou lequel laquelle lesquels lesquelles');
const PARTICIPE = /(?:é|ée|és|ées)$|^(?:détruit|produit|introduit|réduit|converti|refroidi|fourni|émis|transmis|mis|vendu|rendu|reconnu|contenu|envahi|combattu|pondu|défendu|retenu|bu|mort)(?:e|s|es)?$/iu;
const AVEC_ETRE = mots('entre sort monte descend disparait avance retrecit circule'); // « le virus est entré », pas une voix passive

// ---------- Lire la phrase ----------
// → des jetons : { t: 'M', m } une chose à dessiner ; { t: 'V', f: […familles], brut, inf, pp } un verbe ; { t: 'W', w } un autre mot ; { t: 'P', w } la ponctuation.
function lire(texte, contexte) {
  const choses = trouver(texte, { contexte }), out = [], re = /\p{L}[\p{L}\p{M}-]*[’'‘]?|\d+(?:[.,]\d+)?|[.,;:!?()«»—–]/gu; let k = 0;
  for (const m of String(texte).normalize('NFC').matchAll(re)) {
    while (k < choses.length && choses[k].f <= m.index) k++;
    const c = choses[k];
    if (c && m.index >= c.d && m.index < c.f) { if (out.at(-1)?.m !== c) out.push({ t: 'M', m: c }); continue; }
    // « l'eau » : l'article est collé au mot ; « peut-être », « sous-marin » : un seul mot.
    const brut = m[0].replace(/[’'‘]$/, ''), w = lisse(brut);
    if (/^\W$/.test(brut) && !/\p{L}/u.test(brut)) { out.push({ t: 'P', w: brut }); continue; }
    const f = FAMILLES.filter(x => x.re.test(w)), ici = out.at(-1), nom = ici?.t === 'W' && ARTICLE.has(ici.w) && !['le', 'la', 'les', 'l', 'leur'].includes(ici.w);
    out.push(f.length && !nom ? { t: 'V', w, f, brut, inf: /(?:er|ir|re)$/.test(w) && !/^(?:entre|contre)$/.test(w), pp: PARTICIPE.test(brut) } : { t: 'W', w, brut });
  }
  // « la marche », « le contrôle », « une pousse » : un nom, pas un verbe, quand rien ne le précède que son article ; « entre 2 et 5 » : une préposition.
  out.forEach((x, i) => {
    if (x.t !== 'V') return; const a = out[i - 1], b = out[i + 1], prep = a?.t === 'W' && ['le', 'la', 'l', 'les'].includes(a.w) && (i < 2 || out[i - 2].t === 'P' || out[i - 2].t === 'W' && (PREP.has(out[i - 2].w) || SUBORD.has(out[i - 2].w)) || out[i - 2].t === 'V');
    const entre = x.w === 'entre' && !(b?.t === 'W' && ['dans', 'par', 'en', 'dedans', 'chez'].includes(b.w) || a?.t === 'M' && a && b?.t !== 'M' && !(b?.t === 'W' && ARTICLE.has(b.w)));
    const nomme = ['va', 'vont', 'aller'].includes(x.w) && b?.t === 'V' && b.inf || x.w === 'pass' || x.w === 'fond' && a?.t === 'W' && ['au', 'le', 'du'].includes(a.w) || x.w === 'mort' && a?.t === 'W' && ARTICLE.has(a.w) || x.w === 'a' ;
    if (prep || entre || nomme) { x.t = 'W'; }
  });
  return out;
}
// De qui parle le verbe ? On part du début de la proposition. → { m } une chose, { inconnu: true } un sujet sans image, {} pas de sujet ici.
function sujetDans(l) {
  let i = 0; const sauterGroupe = () => { while (i < l.length && l[i].t === 'W' && (ARTICLE.has(l[i].w) || ADJ.test(l[i].w))) i++; if (i < l.length && l[i].t !== 'P') i++; };
  while (i < l.length) {
    const x = l[i];
    if (x.t === 'P') { i++; continue; }
    if (x.t === 'M') { const e = l[i + 1], g = l.slice(i + 1).findIndex(y => y.t === 'W' && y.w === 'et'), et = g >= 0 ? l.slice(i + 1 + g + 1).filter(y => y.t !== 'W' || !(ARTICLE.has(y.w) || ADJ.test(y.w))) : []; return { m: x.m, ...(et[0]?.t === 'M' && (!e || e.w === 'et' || !PREP.has(e.w)) ? { et: et[0].m } : {}) }; }
    if (x.t === 'V') { i++; continue; }
    if (/^(?:il|elle|ils|elles|celui-ci|celle-ci|ceux-ci|celles-ci)$/.test(x.w)) return { pronom: true, pluriel: /s$|x-ci$/.test(x.w) };
    if (/^(?:on|nous|vous|tu|je|j|c|ce|cela|ca|ceci|rien|personne)$/.test(x.w) && !(x.w === 'ce' && l[i + 1])) return { personne: true };
    if (['de', 'd', 'du', 'des'].includes(x.w) && i > 0 && l[i - 1].t === 'W' && !ARTICLE.has(l[i - 1].w)) { i++; sauterGroupe(); continue; }
    if (PREP.has(x.w) && !['des', 'du', 'de', 'd'].includes(x.w)) { i++; while (l[i]?.t === 'W' && PREP.has(l[i].w)) i++; sauterGroupe(); while (l[i]?.t === 'W' && ['de', 'd', 'du', 'des'].includes(l[i].w)) { i++; sauterGroupe(); } continue; }
    if (ARTICLE.has(x.w) || ADJ.test(x.w) || ADVERBE.has(x.w) || ['et', 'ou', 'puis', 'de', 'd'].includes(x.w) || SUBORD.has(x.w) || REL.has(x.w) || /ment$/.test(x.w) && !ARTICLE.has(l[i - 1]?.w) || CLITIQUE.has(x.w) || AIDE.has(x.w) || ETRE.has(x.w) || AVOIR.has(x.w)) { i++; continue; }
    if (TRANSPARENT.has(x.w) && ['de', 'd', 'du', 'des'].includes(l[i + 1]?.w)) { i += 2; while (l[i]?.t === 'W' && (ARTICLE.has(l[i].w) || ADJ.test(l[i].w))) i++; if (l[i]?.t === 'M') return { m: l[i].m }; return { inconnu: true }; }
    if (l[i + 1] && l[i + 1].t === 'M' && !PREP.has(l[i + 1].w) && !ARTICLE.has(l[i - 1]?.w)) { i++; continue; }
    return { inconnu: true };
  }
  return {};
}
// Ce qui suit le verbe : { objet: […], comp: { dans: m, sur: m, … }, trouble } ; trouble = un nom sans image s'est mis à la place de l'objet.
function apres(l, i0) {
  const r = { objet: [], comp: {}, trouble: false, fin: i0, colle: ['de', 'd', 'du', 'des'].includes(l[i0]?.w), partir: l[i0]?.w === 'a' && l[i0 + 1]?.w === 'partir' }; let prep = '', vu = false, douteux = false;
  for (let i = i0; i < l.length; i++) {
    const x = l[i], p = l[i - 1]; r.fin = i;
    if (x.t === 'P') { if (x.w === ',' && r.objet.length && l[i + 1] && (l[i + 1].t === 'M' || l[i + 1].t === 'W' && ARTICLE.has(l[i + 1].w)) && !l.slice(i).some((y, k) => k < 5 && y.t === 'V' && !y.inf && !y.pp)) continue; break; }
    if (x.t === 'V') { if (x.pp) { const s = l[i + 1]; if (s?.t === 'W' && (s.w === 'par' || PREP.has(s.w))) break; continue; } break; }
    if (x.t === 'M') {
      if (prep === 'compl') { prep = ''; continue; } // « la paroi DES CELLULES »
      if (prep) { if (!r.comp[prep]) r.comp[prep] = x.m; else if (['et', 'ou'].includes(p?.w)) (r.comp[`${prep}2`] ||= x.m); prep = ''; douteux = false; vu = true; } else if (!douteux) { r.objet.push(x.m); vu = true; }
      continue;
    }
    if (SUBORD.has(x.w) || REL.has(x.w) || ETRE.has(x.w) || x.w === 'pour' || x.w === 'afin' || x.w === 'sans' || AIDE.has(x.w) && !ARTICLE.has(p?.w)) break;
    if (x.w === 'et' || x.w === 'ou') { // « du gaz ET de l'eau » : on garde la même place ; « … et le virus meurt » : une autre phrase
      const s = l.slice(i + 1), v = s.findIndex(y => y.t === 'V' && !y.pp || y.t === 'W' && ETRE.has(y.w)), stop = s.findIndex(y => y.t === 'P'); if (v >= 0 && (stop < 0 || v < stop)) break; douteux = false; prep = prep === 'compl' ? '' : prep; continue;
    }
    if (['de', 'd', 'du', 'des'].includes(x.w)) {
      if (p?.t === 'M' || p?.t === 'W' && !ARTICLE.has(p.w) && !ADVERBE.has(p.w) && !PREP.has(p.w) && !/ment$/.test(p.w) && !ADJ.test(p.w) && p.w !== 'et' && p.w !== 'ou') { if (p.t === 'W' && TRANSPARENT.has(p.w)) { douteux = false; continue; } r.comp.source ||= null; prep = p.t === 'M' ? 'de' : 'compl'; continue; }
      if (!vu && x.w !== 'des' && !(p?.t === 'W' && p.w === 'pres')) prep = ''; if (!r.objet.length) r[x.w === 'des' ? 'debutDes' : 'debutDe'] = true;
      if (p?.w === 'autour') prep = 'autour'; continue;
    }
    if (x.w === 'autour') { prep = 'autour'; continue; }
    if (PREP.has(x.w)) { prep = x.w === 'au' || x.w === 'aux' ? 'a' : x.w; if (x.w === 'travers') prep = 'dans'; douteux = false; continue; }
    if (ARTICLE.has(x.w) || ADVERBE.has(x.w) || ADJ.test(x.w) || /ment$/.test(x.w) && !ARTICLE.has(p?.w) || TRANSPARENT.has(x.w) || CLITIQUE.has(x.w) || /^\d/.test(x.w)) { if (x.w === 'plus' && l[i + 1]?.w === 'grand') r.compare = true; continue; }
    // un nom que Léo ne sait pas dessiner (« la paroi », « une réaction »), ou un adjectif après le nom déjà trouvé
    if (p?.t === 'M' && !prep) continue;
    if (!vu && !prep) r.trouble = true; douteux = true; if (prep && prep !== 'compl') { r.comp[prep] ??= null; prep = ''; }
  }
  r.objetDirect = !!r.objet.length && !r.debutDe && !r.debutDes; return r;
}

const MESURE = new Set(['etiquette-prix', 'thermometer', 'level-slider', 'money-bag', 'receipt', 'chart-increasing', 'coin']);
const RECEVEURS = new Set('bank foule person classical-building office-building farmer factory-worker office-worker convenience-store'.split(' ')), ARGENT = { mot: 'Argent', dessin: 'money-bag', n: 1 };
const VAPEUR = { mot: 'Vapeur', dessin: 'vapeur', n: 1 };
// Une famille, un sujet, une suite → les gestes, ou null si la phrase ne donne pas tout ce qu'il faut.
function gestesDe(f, { s, ap, passif, se, causatif, but }) {
  const o = ap.objet[0] || null, autre = () => { for (const p of f.sur) { const m = ap.comp[p === 'au' || p === 'aux' ? 'a' : p]; if (m) return m; } return null; }, G = (verbe, a, b, c) => (a && (VERBES[verbe][0] < 2 || b) && a !== b && (!c || b !== c && a !== c) ? [{ verbe, a, ...(b ? { b } : {}), ...(c ? { c } : {}) }] : null);
  const parQui = passif ? ap.comp.par || null : null; if (causatif && f.quoi === 'vers') { const de = o; if (!de) return null; const b = autre(); return b ? G(f.g, de, b) : f.g === 'tourne' ? (/^(?:wheel|gear)$/.test(de.dessin) ? G('tourne', de) : null) : VERBES[f.g][0] < 2 ? G(f.g, de) : null; } // « fait entrer le sucre dans les cellules »
  switch (f.quoi) {
    case 'seul': {
      if (causatif) return o ? G(f.g === 'evapore' ? 'disparait' : f.g, o) : null;
      if (f.g === 'explose' && s?.dessin === 'crossed-swords') return null; // « la guerre éclate »
      if (f.g === 'evapore') return s ? (s.dessin === 'vapeur' ? G('monte', s) : [{ verbe: 'transforme', a: s, b: VAPEUR }, { verbe: 'monte', a: VAPEUR }]) : null;
      const x = s; if (o && !se && f.g === 'grandit' && ap.objetDirect && !ap.trouble) return G('circule', o); // « le vent pousse le voilier »
      if (f.g === 'disparait' && ap.objetDirect && !se) return ap.trouble ? null : G('disparait', o); // « les pompiers éteignent le feu »
      if (!x || ap.objetDirect && !se && f.g !== 'circule') return null; // « monte les prix » : pas ce geste-là
      if (f.g === 'explose' || f.g === 'multiplie' || f.g === 'disparait' || !MESURE.has(x.dessin)) { if (f.ou === 'vers' && (ap.comp.vers || ap.comp.jusqu)) return G('avance', x, ap.comp.vers || ap.comp.jusqu); return G(f.g, x); }
      return { monte: G('augmente', x), grandit: G('augmente', x), descend: G('diminue', x), retrecit: G('diminue', x) }[f.g] || null;
    }
    case 'vers': { const b = autre() || (f.direct && !ap.trouble ? o : null) || (f.g === 'mange' ? (ap.debutDe ? o : null) || ap.comp.de : null) || (f.sur.has('de') && ap.debutDe ? o : null); if (passif) return parQui && s ? G(f.g, parQui, s) : null; if (f.g === 'tourne' && !b) { const r = causatif ? o : s; return r && /^(?:wheel|gear|globe-showing|ringed|full-moon)/.test(r.dessin) ? G('tourne', r) : null; } if (!s) return null; if (b) return G(f.g, s, b); return VERBES[f.g][0] < 2 ? G(f.g, s) : null; }
    case 'devient': { const b = ap.comp.en; return s && b ? G('transforme', s, b) : null; }
    case 'etre': return s && o && !ap.trouble ? (s.dessin === o.dessin ? null : G('transforme', s, o)) : null;
    case 'change': { const b = ap.comp.en; if (passif) return s && b ? G('transforme', s, b) : null; if (!o || !b) return null; const c = ap.objet[1] || null; return c && c !== b ? [{ verbe: 'transforme', a: o, b, c }] : G('transforme', o, b); }
    case 'deplace': { const x = passif ? s : o, b = ap.comp.dans; return x && b ? G('entre', x, b) : null; }
    case 'prend': return passif ? (parQui ? G('entre', s, parQui) : null) : s && o && !ap.trouble ? (s.dessin === 'magnet' ? G('attire', s, o) : ap.objet[1] ? [...(G('entre', o, s) || []), ...(G('entre', ap.objet[1], s) || [])] : G('entre', o, s)) : null;
    case 'rejet': { if (passif) return parQui ? G('sort', s, parQui) : s ? G('sort', s) : null; if (!o || ap.trouble) return null; const b = s || null; const l = [...(G('sort', o, b) || [])]; if (ap.objet[1]) l.push(...(G('sort', ap.objet[1], b) || [])); return l.length ? l : null; }
    case 'objet': {
      if (passif) return parQui && s ? G(f.g, parQui, s) : s && f.g === 'detruit' ? G('disparait', s) : null;
      if (se || !s || !o || ap.trouble) return null;
      if (f.g === 'mange' && s && !/^(?:trou-noir|lion|wolf|globule-blanc|person|child|man|cow|goat|ewe|rabbit|paw|bird|fish|corps|virus|bacterie|microbe|frog|chicken|whale|foule|baby|farmer|mouse|cat|dog|bug|honeybee|horse|pig|monkey|bear|shark|snake|elephant|sauropod|t-rex|boy|girl|old|microbe|mosquito|butterfly|ant$|hamster|chipmunk)/.test(s.dessin)) return s && o ? G('entre', o, s) : null; // « la plante absorbe l'eau » : elle entre
      const l = G(f.g, s, o); return l && ap.objet[1] && ap.objet[1].dessin !== s.dessin ? [...l, ...(G(f.g, s, ap.objet[1]) || [])] : l;
    }
    case 'protege': { if (passif) return parQui && s ? G('protege', parQui, s) : null; if (!s) return null; if (o && !ap.trouble) return [...(G('protege', s, o) || []), ...(ap.comp.contre || ap.comp.de ? G('bloque', s, ap.comp.contre || ap.comp.de) || [] : [])]; return ap.comp.contre ? G('bloque', s, ap.comp.contre) : null; }
    case 'produit': { if (passif) return parQui && s ? G('produit', parQui, s) : null; if (se || !s || !o || ap.trouble) return null; const l = G('produit', s, o); return l && ap.objet[1] ? [...l, ...(G('produit', s, ap.objet[1]) || [])] : l; }
    case 'donne': {
      const b = autre(); if (passif) return parQui && s && b ? G('donne', parQui, b, s) : s && b ? G('avance', s, b) : null; if (!s || !o || ap.trouble) return null;
      if (!b && !ap.objet[1] && RECEVEURS.has(o.dessin)) return s.dessin === o.dessin ? null : [{ verbe: 'donne', a: s, b: o, c: ARGENT }]; // « le client rembourse la banque »
      if (b) return s.dessin === b.dessin && s.mot === b.mot ? null : [{ verbe: 'donne', a: s, b, c: o }]; return ap.comp.dans ? G('entre', o, ap.comp.dans) : G('sort', o, s);
    }
    case 'compose': if (passif && s && o && ap.partir && s.dessin !== o.dessin) return [{ verbe: 'transforme', a: o, b: s }]; // « le pétrole est formé à partir de plantes »
      return passif && s && o && ap.colle && !ap.trouble && s.dessin !== o.dessin ? [{ verbe: 'contient', a: s, b: o }] : null;
    case 'transporte': return !passif && s && o && !ap.trouble && /^(?:train|ship|airplane|articulated|bus|automobile|motor|metro|tram|sailboat|globule-rouge|drop-of-blood|rocket|delivery)/.test(s.dessin) ? G('contient', s, o) : null; // un train, oui ; le vent, non
    case 'recoit': { const b = ap.comp.a || ap.comp.de; if (passif || !s || !o || ap.trouble) return null; if (but) return b ? null : G('produit', s, o); // « mélange la farine et l'eau pour obtenir une pâte »
      return b && b.dessin !== s.dessin ? [{ verbe: 'donne', a: b, b: s, c: o }] : G('entre', o, s); }
    case 'relie': { const b = ap.objet[1] || autre(); if (passif) return s && b ? G('relie', s, b) : null; return o && b && !ap.trouble ? G('relie', o, b) : null; }
    case 'cause': { if (passif || se || causatif) { const x = causatif ? o : s; return x ? G(f.g, x) : null; } if (o && !ap.trouble) return G(f.g, o); if (ap.trouble) return null; return s ? G(f.g, s) : null; }
    default: return null;
  }
}
// « L'inflation est une hausse des prix » : le geste est dans un nom.
const NOMMES = [['hausse|augmentation|montee|flambee|accroissement|elevation', 'augmente'], ['baisse|diminution|chute|reduction|recul', 'diminue'], ['multiplication|proliferation|reproduction|division', 'multiplie'], ['rechauffement|echauffement', 'chauffe'], ['refroidissement', 'refroidit'], ['fonte|effondrement|retrecissement', 'retrecit'], ['disparition', 'disparait'], ['explosion|eclatement', 'explose'], ['circulation', 'circule']].map(([m, verbe]) => [new RegExp(`^(?:${m})s?$`), verbe]);
const FREIN = /(?<![a-z])(?:empech\w*|evit\w*|contre|limit\w*|lutt\w*|arret\w*|stopp\w*|sans|freine\w*|ralenti\w*|combat\w*|redui\w*|prevenir|risques? de|interdi\w*|cesse\w*)(?![a-z])/;

// → { gestes: [{ verbe, a, b?, c? }] (a, b, c : les choses trouvées), choses: […], nie }
export function analyser(texte, { contexte = '' } = {}) {
  const l = lire(texte, contexte), choses = l.filter(x => x.t === 'M').map(x => x.m), gestes = []; let sujet = null, nie = false, bloc = 0; const pasMontrer = new Set();
  const poser = g => { for (const x of g || []) if (gestes.length < GESTES_MAX && !gestes.some(y => y.verbe === x.verbe && y.a === x.a && y.b === x.b)) gestes.push(x); };
  // « Le champignon n'est pas une plante » : on ne montre pas ce que la phrase dit qu'il n'est pas.
  l.forEach((x, i) => { if (x.t !== 'W' || !['ne', 'n'].includes(x.w)) return; const k = l.findIndex((y, n) => n > i && n < i + 7 && y.t === 'W' && NON.has(y.w)); if (k < 0) return; for (let n = k + 1; n < l.length && l[n].t !== 'P' && !(l[n].t === 'W' && (SUBORD.has(l[n].w) || REL.has(l[n].w))); n++) if (l[n].t === 'M') pasMontrer.add(l[n].m); });
  let debut = 0, inconnuAvant = false;
  for (let i = 0; i < l.length; i++) {
    const x = l[i];
    if (x.t === 'P' && DUR.test(x.w)) { debut = i + 1; if (/[.;!?]/.test(x.w)) { inconnuAvant = false; } continue; }
    if (x.t === 'W' && (SUBORD.has(x.w) || x.w === 'que' || x.w === 'qu')) { debut = i + 1; continue; }
    if (x.t === 'P' && x.w === ',') { // une virgule ouvre une nouvelle proposition, sauf entre deux noms d'une liste
      const s = l.slice(i + 1), v = s.findIndex(y => y.t === 'V' || y.t === 'W' && ETRE.has(y.w)), avant = l.slice(debut, i); if (v >= 0 && (sujetDans(s.slice(0, v)).m || sujetDans(s.slice(0, v)).inconnu || sujetDans(s.slice(0, v)).pronom || sujetDans(s.slice(0, v)).personne) || avant.some(y => y.t === 'V')) debut = i + 1; continue;
    }
    if (x.t !== 'V') continue;
    if (i < bloc) continue;
    // ce qui est juste devant le verbe : « ne », « se », « est », « a », « peut », « pour »
    let j = i - 1, se = false, neg = false, etre = false, avoir = false, aide = '', lien = '', que = false;
    for (; j >= debut && j > i - 9; j--) {
      const y = l[j]; if (y.t === 'M' || y.t === 'P') break; if (y.t === 'V') { if (AIDE.has(y.w)) { aide ||= y.w; continue; } break; }
      if (y.w === 'se' || y.w === 's') se = true; else if (y.w === 'ne' || y.w === 'n') neg = true; else if (ETRE.has(y.w)) etre = true; else if (AVOIR.has(y.w)) avoir = true; else if (AIDE.has(y.w)) aide ||= y.w; else if (['pour', 'afin'].includes(y.w)) { lien = 'but'; break; } else if (y.w === 'sans') { lien = 'sans'; break; } else if (NON.has(y.w) || CLITIQUE.has(y.w) || ADVERBE.has(y.w) || /ment$/.test(y.w) || ['a', 'de', 'd', 'par', 'et', 'puis', 'ou'].includes(y.w)) { /* on continue */ } else break;
    }
    // « … ne détruisent que… » : pas une négation
    if (neg) { const suite = l.slice(i + 1, i + 5), devant = l.slice(Math.max(0, j), i); if (suite.some(y => y.t === 'W' && (y.w === 'que' || y.w === 'qu')) && ![...devant, ...suite.slice(0, 2)].some(y => y.t === 'W' && NON.has(y.w))) neg = false; }
    const ambigu = /^(?:de|pro|intro|re)(?:trui|dui)t$/.test(x.w) && !l.slice(i + 1, i + 4).some(y => y.t === 'W' && y.w === 'par'); // « la pile produit… » : le présent, pas un participe
    if (x.pp && !ambigu && !etre && !avoir && !se) { // un participe seul : « l'eau chauffée par le soleil », « un virus tué » (adjectif)
      const ap = apres(l, i + 1), m = l[i - 1]?.t === 'M' ? l[i - 1].m : null; if (m && ap.comp.par) { const f = x.f.find(y => y.se !== true); if (f) poser(gestesDe(f, { s: m, ap, passif: true })); }
      continue;
    }
    const f0 = x.f.filter(y => (y.se === true ? se : y.se === false ? !se : true)); if (!f0.length) continue;
    // De qui parle-t-on ?
    const seg = l.slice(debut, i), rel = seg.findLastIndex(y => y.t === 'W' && y.w === 'qui'); let s = null, inconnu = false, pronom = false;
    const avantVerbe = seg.slice(rel + 1).filter(y => y.t === 'M' || y.t === 'V' && !AIDE.has(y.w));
    if (rel >= 0 && !avantVerbe.length) { const a = seg[rel - 1] || l[debut + rel - 1]; if (a?.t === 'M') s = a.m; else if (a?.t === 'W' && !ARTICLE.has(a.w) && seg.slice(0, rel).filter(y => y.t === 'M').length === 1 && !seg.slice(0, rel - 1).some(y => y.t === 'V')) s = seg.find(y => y.t === 'M').m; else inconnu = true; } else {
      const dv = seg.findLastIndex(y => y.t === 'V' && !AIDE.has(y.w) && !y.pp), r = sujetDans(seg.slice(0, dv >= 0 ? dv : seg.length));
      if (dv >= 0) { // un deuxième verbe : « monte ET sort », « … et le virus meurt », « permet au corps DE fabriquer »
        const entre = seg.slice(dv + 1), et = entre.findIndex(y => y.t === 'W' && ['et', 'puis', 'ou'].includes(y.w)), neuf = et >= 0 ? sujetDans(entre.slice(et + 1)) : {}; if (neuf.m) s = neuf.m; else if (neuf.inconnu) inconnu = true; else { s = sujet; inconnu = !sujet && inconnuAvant; }
      } else if (r.m) s = r.m; else if (r.pronom) { pronom = true; s = sujet && !!sujet.pluriel === !!r.pluriel ? sujet : null; inconnu = !s; } else if (r.inconnu) inconnu = true; else if (!r.personne) { s = sujet; inconnu = !sujet && inconnuAvant; }
      // « permet au corps de fabriquer… », « aide les globules blancs à reconnaître… » : c'est le corps qui fabrique.
      const k = seg.findLastIndex(y => (y.t === 'W' || y.t === 'V') && /^(?:permet|permettent|aide|aident|oblige|apprend|apprennent|laisse|laissent|pousse|poussent|entraine|entrainent)$/.test(y.w)); if (x.inf && k >= 0) { const qui = seg.slice(k + 1).find(y => y.t === 'M'); if (qui) s = qui.m; }
      if (!x.inf || !s) { if (r.et && dv < 0 && s === r.m) s.et = r.et; }
    }
    if (!x.inf && !pronom && rel < 0) { sujet = s || sujet; inconnuAvant = inconnu; if (inconnu) sujet = null; }
    const causatif = x.inf && ['fait', 'font', 'faire', 'laisse', 'laissent'].includes(aide) && !(l[i - 1]?.t === 'M');
    const ap = apres(l, i + 1), passif = etre && x.pp && !se;
    if (!neg && ap.objet.length && l.slice(i + 1, i + 4).some(y => y.t === 'W' && (y.w === 'aucun' || y.w === 'aucune'))) neg = true;
    if (neg || lien === 'sans') { nie = true; for (const m of [...ap.objet, ...Object.values(ap.comp)]) if (m) pasMontrer.add(m); if (!neg && s) sujet = s; continue; }
    // « gardent le virus en mémoire »
    if (/^(?:gard|conserv)/.test(x.w)) { const q = [...ap.objet, ap.comp.en].filter(Boolean), souvenir = q.find(m => /memoire/.test(lisse(m.mot))) || l.slice(i).some(y => y.w === 'memoire'), b = q.find(m => !/memoire/.test(lisse(m.mot))); if (souvenir && s && b) poser([{ verbe: 'memorise', a: s, b }]); continue; }
    // « empêche le virus d'entrer » : bloque(a, virus), et le geste empêché ne se joue pas.
    if (/^(?:empech|evit)/.test(x.w)) { const fin = l.findIndex((y, n) => n > i && y.t === 'P'); if (/^empech/.test(x.w) && s && ap.objet[0] && !ap.trouble) poser([{ verbe: 'bloque', a: s, b: ap.objet[0] }]); bloc = fin < 0 ? l.length : fin; nie = true; continue; }
    if (/^(?:proteg|defend)/.test(x.w) && se) { if (s && ap.comp.contre) poser([{ verbe: 'bloque', a: s, b: ap.comp.contre }]); continue; }
    if (inconnu && !s && !causatif && !passif) { // « Les producteurs augmentent les prix » : on ne sait pas dessiner qui, mais les prix montent bien
      const c = f0.find(y => y.quoi === 'cause' || y.quoi === 'change' || y.quoi === 'deplace'); if (c && ap.objet[0] && !ap.trouble) poser(gestesDe(c, { s: null, ap, passif: false, se: false })); continue;
    }
    for (const f of f0) { const g = gestesDe(f, { s: s === ap.objet[0] ? null : s, ap, passif: passif && !AVEC_ETRE.has(f.g), se, causatif, but: lien === 'but' && /^obten/.test(x.w) }); if (g?.length) { poser(g); break; } }
  }
  if (/(?<![a-z])n(?:e |')(?:[a-z']+ ){1,4}?(?:pas|jamais|plus|rien|aucune?)(?![a-z])/.test(lisse(texte))) nie = true;
  if (!gestes.length && !nie) { const t = lisse(texte); if (!FREIN.test(t)) l.forEach((x, i) => { const w = x.t === 'P' ? '' : x.w; if (!w || gestes.length) return; const n = NOMMES.find(([re]) => re.test(w)); if (!n) return; let k = i + 1; while (l[k] && l[k].t !== 'P' && l[k].t !== 'M' && !(l[k].t === 'V' && !l[k].pp) && k < i + 9) k++; const dev = l.slice(i + 1, k).some(y => y.t === 'W' && ['de', 'des', 'du', 'd'].includes(y.w)); if (l[k]?.t === 'M' && dev && !l.slice(i + 1, k).some(y => y.t === 'W' && ['par', 'dans', 'sur', 'pour'].includes(y.w))) poser([{ verbe: n[1], a: l[k].m }]); }); }
  // « plus lourd que », « plus grande que » : on compare.
  if (!gestes.length && !nie) { const m = /(?<![a-z])(?:plus|moins|aussi) [a-z]+ (?:que |qu')/.exec(lisse(texte)); if (m && choses.length >= 2) { const pos = lisse(texte.slice(0, choses[1].d)).length; if (choses[0].d < m.index && pos >= m.index + 5) poser([{ verbe: 'compare', a: choses[0], b: choses[1] }]); } }
  return { gestes, choses: choses.filter(m => !pasMontrer.has(m)), nie };
}

// « Le système immunitaire le détruit. » : détruit quoi ? La phrase ne se comprend pas seule.
export function pronomPerdu(texte) {
  const l = lire(texte, ''); return l.some((x, i) => { const a = l[i - 1]; if (!a || a.t !== 'W' || !['le', 'la', 'les', 'l', 'lui', 'leur'].includes(a.w) || x.t !== 'V' || x.inf && !['le', 'la', 'les', 'l'].includes(a.w)) return false;
    const avant = l.slice(0, i - 1), noms = avant.filter((y, k) => y.t === 'M' || y.t === 'W' && !ARTICLE.has(y.w) && ARTICLE.has(avant[k - 1]?.w) && !ADJ.test(y.w)).length; return noms <= 1; });
}

// ---------- Du sens au tableau ----------
const ABREGES = { 'intelligence artificielle': 'IA', 'dioxyde de carbone': 'Gaz carbonique' };
const nomDe = mot => { let t = String(mot).replace(/\s+/g, ' ').trim().replace(/^(?:l[ea]s? |l[’'])/iu, ''); t = ABREGES[lisse(t)] || t; if (t.length > NOM_MAX) { const c = t.slice(0, NOM_MAX + 1), k = c.lastIndexOf(' '); t = (k > 6 ? c.slice(0, k) : t.slice(0, NOM_MAX)).replace(/\s+(?:de|du|des|d[’']|la|le|les|l[’']|et|ou|à|en|par)$/iu, ''); } return t.replace(/^\p{Ll}/u, x => x.toUpperCase()); };
const slug = d => plat(d).replace(/[^a-z0-9]/g, '').slice(0, 12) || 'a';
// Les ids suivent les acteurs : le même dessin garde le même id dans tout le dessin animé ; deux choses différentes avec le même dessin
// dans la même scène (« le vendeur », « le client ») ont chacune le leur.
function registre() {
  const parCle = new Map(), pris = new Map();
  return (dessin, mot, dansScene) => {
    const cle = `${dessin}|${lisse(mot).replace(/s\b/g, '')}`, deja = parCle.get(cle); if (deja && !dansScene.has(deja)) return deja;
    const base = slug(dessin); let id = base, k = 2; while (dansScene.has(id) || pris.has(id) && pris.get(id) !== dessin) id = `${base.slice(0, 11)}${k++}`;
    pris.set(id, dessin); parCle.set(cle, id); return id;
  };
}
function tableauDe({ gestes, choses }, monde, idDe) {
  const acteurs = [], ids = new Map(), dansScene = new Set(), id = m => {
    if (ids.has(m)) return ids.get(m);
    const meme = acteurs.find(a => a.dessin === m.dessin && a.mot === lisse(m.mot).replace(/s\b/g, '')); if (meme) { ids.set(m, meme.id); return meme.id; } // la même chose, dite deux fois
    if (acteurs.length >= ACTEURS_MAX) return null;
    const x = idDe(m.dessin, m.mot, dansScene); dansScene.add(x); ids.set(m, x); acteurs.push({ id: x, dessin: m.dessin, nom: nomDe(m.mot), n: m.n || 1, mot: lisse(m.mot).replace(/s\b/g, '') }); return x;
  };
  const faits = []; for (const g of gestes) { const a = id(g.a), b = g.b && id(g.b), c = g.c && id(g.c); if (a && (!g.b || b && b !== a) && (!g.c || c && c !== a && c !== b)) faits.push({ verbe: g.verbe, a, ...(b ? { b } : {}), ...(c ? { c } : {}) }); }
  if (!faits.length) for (const m of choses.filter((x, i) => choses.findIndex(y => y.dessin === x.dessin) === i).slice(0, 3)) { const x = id(m); if (x && !faits.some(f => f.a === x)) faits.push({ verbe: 'montre', a: x }); }
  // Une seule chose agit, une autre est nommée : elle est là aussi, sans bouger.
  return tableauSur({ monde, acteurs: acteurs.map(({ mot, ...x }) => x), gestes: faits });
}

// La liste blanche : mondes, verbes, dessins connus, ids, longueurs. Ce qui ne va pas est retiré ; s'il ne reste rien, null.
export function tableauSur(t, { net = x => x } = {}) {
  if (!t || typeof t !== 'object' || !Array.isArray(t.acteurs) || !Array.isArray(t.gestes)) return null;
  const vus = new Set(), acteurs = t.acteurs.filter(a => a && typeof a === 'object' && /^[a-z0-9]{1,12}$/.test(a.id) && typeof a.id === 'string' && connu(a.dessin) && !vus.has(a.id) && vus.add(a.id)).slice(0, ACTEURS_MAX)
    .map(a => ({ id: a.id, dessin: a.dessin, nom: String(net(typeof a.nom === 'string' ? a.nom : '')).replace(/[<>\u0000-\u001f\u007f]/g, ' ').replace(/\s+/g, ' ').trim().slice(0, NOM_MAX).trim(), n: Number.isInteger(a.n) && a.n >= 1 ? Math.min(12, a.n) : 1 }));
  const la = new Set(acteurs.map(a => a.id)), gestes = t.gestes.filter(g => {
    if (!g || typeof g !== 'object' || !Object.hasOwn(VERBES, g.verbe)) return false; const [min, max] = VERBES[g.verbe], l = [g.a, g.b, g.c].filter(x => x !== undefined);
    return l.length >= min && l.length <= max && g.a !== undefined && (g.c === undefined || g.b !== undefined) && l.every(x => la.has(x)) && new Set(l).size === l.length;
  }).slice(0, GESTES_MAX).map(g => ({ verbe: g.verbe, a: g.a, ...(g.b !== undefined ? { b: g.b } : {}), ...(g.c !== undefined ? { c: g.c } : {}) }));
  return acteurs.length && gestes.length ? { monde: MONDES.includes(t.monde) ? t.monde : 'neutre', acteurs, gestes } : null;
}
export const prudent = t => !t || t.gestes.every(g => g.verbe === 'montre');
export const dessinsDe = scenes => [...new Set((scenes || []).flatMap(s => s.tableau?.acteurs?.map(a => a.dessin) || []))];
const nu = t => String(t ?? '').replace(/^À retenir\s*[:.]\s*/, '').replace(/[[\]]/g, '');

// seulement : les numéros des scènes à refaire (les autres gardent leur tableau et leurs ids). etapes : fait → étape du gabarit (faits.mjs).
// titres : la longueur permise ; le titre d'une étape reconnue (« Le virus entre dans le corps ») remplace alors un bout de phrase.
// L'intérieur du corps ne montre que ce qui est minuscule. Une silhouette entière, une pomme ou des poumons y seraient absurdes : fond neutre.
const MINUSCULES = new Set('virus virus-affaibli morceau-de-virus bacterie microbe anticorps globule-blanc globule-rouge cellule cellule-malade cellule-memoire eau dioxyde oxygene sucre atome neurone dna'.split(' '));
const BATIMENTS = /^(?:house|houses|derelict-house|office-building|factory|school|hospital|bank|classical-building)$/;
const bonneTaille = t => (t?.monde === 'maison' && t.acteurs.some(a => BATIMENTS.test(a.dessin)) ? { ...t, monde: 'ville' } : t && (t.monde === 'corps' || t.monde === 'sang') && (t.acteurs.some(a => a.dessin === 'corps') || !t.acteurs.some(a => MINUSCULES.has(a.dessin))) ? { ...t, monde: 'neutre' } : t);
// Un fait déjà facile reste mot pour mot. Un fait savant, ou redit par un petit cerveau, laisse la place à la phrase relue par l'équipe.
const pareille = (a, b) => lisse(a).replace(/[^a-z0-9]+/g, ' ').trim() === lisse(b).replace(/[^a-z0-9]+/g, ' ').trim(), remplace = s => dure(nu(s.fait.texte)) || dure(nu(s.texte)) || !pareille(nu(s.texte), nu(s.fait.texte));
export function mettreEnScene(scenes, { question = '', sujet = '', seulement = null, etapes = null, titres = 0, tels = null } = {}) {
  const theme = `${sujet} ${question}`.trim(), vrai = gabaritDe(theme, scenes.filter(s => s.fait).map(s => nu(s.fait.texte))), gab = vrai && etapes && !etapes.size && scenes.filter(s => s.fait).length > 2 && etranger(vrai, theme) ? null : vrai, idDe = registre(), faites = new Set(), montres = new Map(), dites = new Map(), refaire = i => !seulement || seulement.includes(i);
  scenes.forEach((s, i) => { if (!refaire(i)) for (const a of s.tableau?.acteurs || []) idDe(a.dessin, a.nom, new Set()); });
  const vedette = trouver(nu(theme), { contexte: scenes.map(s => s.texte).join(' ') }).slice(0, 3).map(m => ({ ...m, n: 1 }));
  return scenes.map((s, i) => {
    if (!refaire(i)) return s;
    const { tableau: _, ...reste } = s, texte = nu(s.texte), contexte = `${theme} ${s.modifie ? '' : nu(s.fait?.texte)}`, choses = trouver(texte, { contexte });
    let t = null, etape = null;
    const deja = s.fait && !s.modifie && montres.get(s.fait.texte); if (deja) return { ...reste, ...(dites.get(s.fait.texte) && (gab?.toujours || remplace(s)) ? dites.get(s.fait.texte)(s) : {}), tableau: deja }; // « À retenir » redit un fait : la même image
    if (s.fait && gab && !horsSujet(gab, s.fait.texte) && !tels?.has(s.fait.texte)) { // tels : une nouvelle datée reste elle-même
      const dite = etapes?.get(s.fait.texte) || ''; // l'étape pour laquelle ce fait a été choisi (faits.mjs)
      etape = etapeDe(gab, texte, faites, dite);
      if (!s.modifie && (!etape || dite && etape.id !== dite.split('+')[0])) { const lue = etapeDe(gab, nu(s.fait.texte), faites, dite); if (lue && (!etape || lue.id === dite.split('+')[0])) etape = lue; } // l'ordre de l'histoire passe avant les mots changés
      if (s.court === 'À retenir' && !s.modifie) etape = etapeDe({ ...gab, etapes: [] }, nu(s.fait.texte)) || etape; // la dernière image résume, elle ne raconte pas une étape de plus
      if (etape && gab.paire?.includes(etape.id) && etapes && !gab.paire.every(x => [...etapes.values()].some(v => v.split('+')[0] === x))) etape = null; // jamais un camp sans l'autre
      if (etape) { faites.add(etape.id); t = tableauSur(habiller(etape.tableau, choses, idDe)); }
    }
    if (!t) { const a = analyser(texte, { contexte }), monde = gab && mondeDe(texte, '') === 'neutre' ? gab.monde : mondeDe(texte, theme); if (s.fait || !vedette.length) t = tableauDe(a, monde, idDe); }
    const autre = !s.fait && seulement && gabaritDe(texte) !== gab; if (autre) t = tableauDe(analyser(texte), mondeDe(texte), idDe); // tu as changé la question : l'image suit tes mots
    if (!t && s.fait && tels?.has(s.fait.texte)) t = tableauSur({ monde: 'ville', acteurs: [{ id: 'newspaper', dessin: 'newspaper', nom: 'Nouvelle', n: 1 }], gestes: [{ verbe: 'montre', a: 'newspaper' }] }); // une nouvelle sans image juste : le journal
    if (gab?.affiche && !autre && !s.modifie && (!s.fait || !t)) t = tableauSur(habiller(gab.affiche, choses, idDe)); // la question, ou une phrase sans image : l'affiche du sujet
    if (!t && vedette.length && !s.modifie) t = tableauDe({ gestes: [], choses: vedette }, gab?.monde || mondeDe(theme), idDe); // le sujet lui-même : jamais faux
    // L'encyclopédie l'a dit, mais avec des mots savants : la phrase simple de l'étape prend sa place (dit). Le fait lu reste, avec sa page.
    const simple = etape && titres && !s.modifie && phraseSimple(gab.id, etape.id, nu(s.fait.texte)), mots = simple && (x => ({ texte: `${x.court === 'À retenir' || /^À retenir/.test(x.texte) ? 'À retenir : ' : ''}${simple}`, chiffre: '', simple: undefined, hesite: undefined, dit: true }));
    if (mots) dites.set(s.fait.texte, mots);
    t = bonneTaille(t); if (t && s.fait) montres.set(s.fait.texte, t);
    return { ...reste, ...(mots && (gab.toujours || remplace(s)) ? mots(s) : {}), ...(etape && titres && s.court !== 'À retenir' && etape.court.length <= titres ? { court: etape.court } : {}), ...(t ? { tableau: t } : {}) };
  });
}
// Le tableau d'un gabarit, avec les mots de la phrase quand ils disent la même chose (« Lymphocytes » plutôt que « Globules blancs »,
// « Dioxygène » plutôt que « Oxygène »), jamais un mot voisin (« Chlorophylle » n'est pas le nom de la plante).
const SYNONYMES = new Set('globule-blanc foule microbe person office-worker factory paw-prints'.split(' ')), racine = t => lisse(t).replace(/s(?= |$)/g, '').split(' ')[0];
function habiller(t, choses, idDe) {
  const dans = new Set(), ids = new Map(), acteurs = t.acteurs.map(a => { const m = choses.find(x => x.dessin === a.dessin && (SYNONYMES.has(a.dessin) || racine(nomDe(x.mot)).includes(racine(a.nom)))), id = idDe(a.dessin, a.nom, dans); dans.add(id); ids.set(a.id, id); return { ...a, id, nom: m ? nomDe(m.mot) : a.nom }; });
  return { monde: t.monde, acteurs, gestes: t.gestes.map(g => ({ verbe: g.verbe, a: ids.get(g.a), ...(g.b ? { b: ids.get(g.b) } : {}), ...(g.c ? { c: ids.get(g.c) } : {}) })) };
}
