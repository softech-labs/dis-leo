// Remplir un papier : ce que tu dis va dans les bonnes cases, et rien d'autre. Le cerveau peut aider à trouver
// une valeur dans ta phrase ou à écrire un paragraphe, mais chaque valeur est relue : si elle n'est pas dans ce que
// tu as dit, elle n'entre pas dans le papier. Les totaux sont calculés par le code, jamais par le cerveau.
import { aPlat } from './modeles.mjs';
import { distance } from '../comprendre.mjs';

const TROU = /\[([^\]\[\n]{2,90})\](?!\()/g;
/** Les cases encore vides, dans l'ordre, sans doublon. */
export const trousDe = c => [...new Set([...String(c || '').matchAll(TROU)].map(m => m[1].trim()).filter(x => /\p{L}{2}/u.test(x)))];
const mots = t => aPlat(t).split(/[^\p{L}\p{N}@]+/u).filter(Boolean);
const propre = v => String(v || '').replace(/[\[\]|*_`#<>]/g, ' ').replace(/\s+/g, ' ').trim().replace(/[,;.]+$/, '').slice(0, 220);

/** La valeur vient-elle vraiment de ce que tu as écrit ? */
export function vientDe(valeur, source) {
  const s = new Set(mots(source)), v = mots(valeur);
  return v.length > 0 && v.every(m => s.has(m) || (m.length < 4 && !/\d/.test(m) && /^(?:de|du|la|le|les|des|un|une|et|a|au|en|l|d|m)$/.test(m)));
}

// ---------- Les lignes d'un devis ou d'une facture : « 3 jours de pose à 150 € », « carrelage 400 € » ----------
const DEVISE = String.raw`(?:€|euros?|eur|f\s?cfa|cfa|xaf|xof|francs?|chf|\$\s?(?:can|cad)?|dollars?|dh|mad|dirhams?|dinars?|gnf|htg|gourdes?)`;
const PRIX = String.raw`(\d{1,3}(?:[ .\u00a0\u202f]\d{3})+(?:,\d{1,2})?|\d+(?:[.,]\d{1,2})?)\s*(${DEVISE})(?![\p{L}])`;
const UNITE = String.raw`(?:jours?|journ[ée]es?|heures?|h|semaines?|mois|m2|m²|m[èe]tres?|kg|kilos?|litres?|pi[èe]ces?|pages?|unit[ée]s?|sacs?)`;
export const nombre = t => { const s = String(t).replace(/[ \u00a0\u202f]/g, ''); return /^\d{1,3}(?:\.\d{3})+(?:,\d+)?$/.test(s) ? Number(s.replace(/\./g, '').replace(',', '.')) : Number(s.replace(',', '.')); };
export const argent = (n, d) => `${(Math.round(n * 100) / 100).toLocaleString('fr-FR', { minimumFractionDigits: Number.isInteger(Math.round(n * 100) / 100) ? 0 : 2, maximumFractionDigits: 2 }).replace(/[\u00a0\u202f]/g, ' ')} ${d}`;
const devisePropre = d => { const n = aPlat(d); return /€|euro|^eur$/.test(d.toLowerCase()) ? '€' : /cfa|xaf|xof/.test(n) ? 'FCFA' : /^\$/.test(d.trim()) || /dollar/.test(n) ? '$' : d.trim(); };
const COURT = 8000; // un très long texte collé : seul le début est lu mot à mot
// « 6 heures de cours, 25 € chacune », « c'est 6 portes et je prends 45 € par unité », « 45 € fois 6 portes » : la même chose que « 6 portes à 45 € ».
const DITES = [
  [new RegExp(String.raw`(\d+(?:[.,]\d+)?\s+[^,;:\n\d€$]{2,45}?)\s*(?:,|\set)\s*(?:(?:je |on )?(?:prends?|pren[a-z]*|pernds|demande|fais|compte|facture)\s+|c[’' ]\s*est\s+)?(\d[\d .\u00a0\u202f]*(?:,\d{1,2})?\s*${DEVISE})\s*(?:chh?acune?|l[’' ]\s*unit\p{L}*|(?:la |par |pour )?pi[èe]ce|(?:par|pour|de) (?:l[’' ])?(?:unit\p{L}*|une?|heure|jour|chacune?)(?![\p{L}])|(?:de )?l[’' ]heure|(?:le |par )jour)`, 'giu'), '$1 à $2'],
  [new RegExp(String.raw`(\d[\d .\u00a0\u202f]*(?:,\d{1,2})?\s*${DEVISE})\s*(?:fois|x|×)\s*(\d+(?:[.,]\d+)?\s+\p{L}[^,;:\n\d]{1,45})`, 'giu'), '$2 à $1'],
];
// « 225 dollars chcune », « 15 € par uniet » : le mot juste après le prix, tapé de travers.
const CHACUN = t => t.replace(/(\d\s*(?:€|\$|euros?|fcfa|cfa|francs?|dollars?|dirhams?)\s*,?\s*)(par\s+|l[’'\s]\s*)?(\p{L}{4,8})(?![\p{L}])/giu, (x, a, b, m) => { const n = m.toLowerCase().normalize('NFD').replace(/[\u0300-\u036f]/g, ''); return b ? (distance(n, 'unite') < 3 ? `${a}${b}unité` : x) : n[0] === 'c' && distance(n, 'chacune') < 3 ? `${a}chacune` : x; });
export function lireLignes(texte) {
  const l = []; texte = CHACUN(String(texte)); texte = DITES.reduce((t, [re, x]) => t.replace(re, x), String(texte).slice(0, COURT));
  const morceaux = String(texte).slice(0, COURT).replace(/^[\s\S]*?(?:devis|facture)[^:\n]{0,80}:\s*/i, '').split(/\s*(?:[;\n+]|,(?!\d)|\s(?:et|puis|plus)\s)\s*/iu);
  for (const brut of morceaux) {
    // « fais un devis pour Paul de 300 € » : l'ordre et le client ne sont pas un travail.
    const coupe = brut.replace(/^.*?(?<![\p{L}])(?:devis|facture)(?![\p{L}])\s*(?:(?:pour|[àa])\s+(?:(?:un|une|mon|ma|le|la)\s+client(?:e)?\s*)?(?:(?:M\.|Mr|Mme|Mlle|Monsieur|Madame)\s+)?(?:\p{Lu}[\p{L}'’-]+\s*){0,3})?(?:d[’'](?:un|une)\s+(?:montant|valeur|somme)\s+)?(?:de\s+)?/u, ''), x = new RegExp(PRIX, 'iu').test(coupe) ? coupe : brut; // « 14 gâteaux à 10 € pour Awa, il me faut la facture »
    const p = new RegExp(PRIX, 'iu').exec(x); if (!p) continue;
    const avant = x.slice(0, p.index).replace(/\s*(?:[àa]|[:=x×@]|au prix de|pour|co[ûu]te|co[ûu]tent|vaut)\s*$/iu, '').trim(), apres = x.slice(p.index + p[0].length).trim();
    const q = new RegExp(String.raw`(?<![\p{L}\d])(\d+(?:[.,]\d+)?)\s*(${UNITE})?(?![\p{L}])\s*(de\s+|d[’']\s*)?(.*)$`, 'iu').exec(avant);
    // « 3 pages web » : ce qui est vendu, trois fois. « 2 sacs de colle » : de la colle, en sacs.
    if (q) { if (q[2] && !q[3] && /^(?:pages?|pi[èe]ces?|unit|sacs?)/i.test(q[2])) { q[4] = `${q[2]} ${q[4]}`.trim(); q[2] = ''; } q[3] = q[4]; }
    // « pour » devant le prix : c'est le prix du tout, pas de chaque pièce.
    const tout = /(?:pour|en tout|au total)\s*$/iu.test(x.slice(0, p.index)) || /^(?:en tout|au total)/i.test(apres);
    const qte = q && !tout ? nombre(q[1]) : 1, unite = q?.[2] || '';
    let quoi = (q ? q[3] || (tout ? avant : apres.replace(/^(?:l[’']unit[ée]|chacune?|pi[èe]ce|par [\p{L}]+|le [\p{L}]+|la [\p{L}]+)\s*/iu, '').replace(/^(?:de|d[’']|pour)\s*/i, '')) : avant || apres.replace(/^(?:de|d[’']|pour)\s*/i, ''));
    if (tout && q) quoi = avant;
    // « … pour M. Kouassi », « pour un client » : la personne est déjà en haut du papier.
    quoi = quoi.replace(/(?:^|\s+)(?:pour|[àa])\s+(?:(?:un|une|mon|ma|le|la)\s+clients?(?:e|es)?|(?:(?:M\.|Mr|Mme|Mlle|Monsieur|Madame)\s+)?\p{Lu}[\p{L}'’-]+(?:\s+\p{Lu}[\p{L}'’-]+)*)\s*$/u, '').replace(/^(?:(?:un|une|mon|ma|le|la)\s+)?clients?(?:e|es)?$/iu, '');
    if (/^(?:le |au |un )?(?:prix|montant|total|somme|tarif|co[ûu]t)$/i.test(quoi.trim())) quoi = '';
    quoi = propre(quoi.replace(/^(?:une?\s+)(?=\p{L})/iu, '').replace(/^(?:il y a|j[’']ai|avec|ajoute[rz]?|mets?|et|pour|le|la|les|du|des|de la|de l[’'])\s+/iu, ''));
    l.push({ quoi: quoi ? quoi[0].toUpperCase() + quoi.slice(1) : unite && /^(?:jour|heure|h$|semaine|mois)/i.test(unite) ? 'Travail' : '[travail ou produit]', qte, unite, prix: nombre(p[1]), devise: devisePropre(p[2]) });
    if (l.length >= 30) break;
  }
  return l;
}
const RE_VIDE = /^\| \[travail ou produit\] \|.*$/m, RE_TOTAL = /^\| \*\*Total\*\* \|.*$/m;
const rangee = l => `| ${l.quoi} | ${String(l.qte).replace('.', ',')}${l.unite ? ' ' + l.unite : ''} | ${argent(l.prix, l.devise)} | ${argent(l.prix * l.qte, l.devise)} |`;
/** Ajoute les lignes au tableau et recalcule le total. Des monnaies différentes ne s'additionnent pas. */
export function mettreLignes(contenu, lignes) {
  if (!lignes.length || !RE_TOTAL.test(contenu)) return contenu;
  const r = lignes.map(rangee).join('\n');
  let c = RE_VIDE.test(contenu) ? contenu.replace(RE_VIDE, () => r) : contenu.replace(RE_TOTAL, t => `${r}\n${t}`);
  const totaux = [...c.matchAll(/^\| (?!\*\*|\[|Désignation|-)[^|\n]+\|[^|\n]*\|[^|\n]*\| *([\d ,.]+) ([^|\n]+?) *\|$/gm)].map(m => ({ n: nombre(m[1].trim()), d: m[2] }));
  if (totaux.length && new Set(totaux.map(t => t.d)).size === 1 && totaux.every(t => Number.isFinite(t.n))) c = c.replace(RE_TOTAL, () => `| **Total** | | | **${argent(totaux.reduce((s, t) => s + Math.round(t.n * 100), 0) / 100, totaux[0].d)}** |`);
  return c;
}

// ---------- Les cases ----------
// Ce que tu peux appeler une case, et la case que ça remplit (mots cherchés dans le nom de la case).
const CASES = [
  [/^(?:mon |ton )?nom$|^je m appelle$/, /^(?:ton nom\b|nom du bailleur)/], [/^(?:le )?(?:nom du )?client$/, /^nom du client/], [/^(?:le )?locataire$/, /^nom du locataire/], [/^(?:le )?bailleur|propri[ée]taire$/, /^nom du bailleur/],
  [/^(?:de|pay[ée] par|re[çc]u de)$/, /^nom de la personne qui a paye/], [/^(?:mon )?(?:telephone|tel|numero|portable|mobile)$/, /^ton telephone/], [/^(?:mon )?(?:e ?mail|mail|courriel)$/, /e mail$/],
  [/^(?:mon )?adresse$/, /^ton adresse/], [/^(?:ma )?ville$/, /^(?:ta )?ville$/], [/^(?:montant|somme|prix)$/, /^(?:montant recu|prix total)/], [/^loyer$/, /^montant du loyer/], [/^charges$/, /^montant des charges/],
  [/^(?:caution|garantie|depot)$/, /^montant du depot/], [/^duree$/, /^duree$/], [/^(?:entreprise|societe)$/, /^nom de l entreprise/], [/^(?:poste|metier)$/, /^(?:intitule du poste|le metier que tu vises)/],
  [/^(?:dernier (?:emploi|poste|travail)|emploi|travail)$/, /^(?:ton dernier emploi|decris le travail)/], [/^(?:diplome|formation|etudes)$/, /^ton diplome/], [/^(?:langues?)$/, /^tes langues/], [/^(?:loisirs?|hobbys?|passions?)$/, /^ce que tu aimes/],
  [/^(?:sujet|theme)$/, /^(?:ton sujet|sujet de|le sujet)/], [/^presents?$/, /^noms des presents/], [/^absents?$/, /^noms des absents/], [/^(?:destinataire)$/, /^nom du destinataire/], [/^(?:numero de contrat|numero de client|contrat)$/, /^numero de client/], [/^(?:competences?|je sais)$/, /^ce que tu sais/],
  [/^debut$/, /^date de debut/], [/^(?:fin|livraison)$/, /^date de (?:livraison|fin)/], [/^taxe|tva$/, /^taux de la taxe/], [/^paiement$/, /^(?:virement|moyen de paiement|acompte)/],
];
const CLES = ['client', 'cliente', 'adresse', 'telephone', 'locataire', 'bailleur', 'loyer', 'caution', 'garantie', 'montant', 'entreprise', 'metier', 'poste', 'sujet', 'charges', 'duree'];
const caseDe = (cle, trous) => {
  const k = aPlat(cle).replace(/^(?:c est|et|avec) /, ''); if (!k || k.length > 60) return null;
  return trous.find(t => aPlat(t) === k) || trous.find(t => { const n = aPlat(t); return CASES.some(([a, b]) => a.test(k) && b.test(n)); })
    || (k.length > 3 ? trous.find(t => new RegExp(String.raw`^(?:ton |ta |tes |nom du |nom de |date de |montant du |montant des |le |la )?${k.replace(/[^\p{L}\p{N} ]/gu, '')}(?: |,|$)`, 'u').test(aPlat(t))) : null) || null;
};
/** Ce que ta phrase dit clairement : « client : Awa, loyer : 300 € », « je m'appelle… », un e-mail, un numéro. */
const DIT = Symbol('la phrase commence par une case');
export const commenceParCase = (texte, trous) => lireCases(texte, trous, { seulementCles: true })[DIT] === 0;
export function lireCases(texte, trous, { seulementCles = false } = {}) {
  const v = {}, poser = (t, x) => { x = propre(x); if (t && x && !v[t]) v[t] = x; };
  // « clinet : Awa » : le nom de la case peut être mal écrit, jamais la valeur.
  const T = String(texte).slice(0, COURT).replace(/https?:\/\/\S+/g, ' ').replace(/(?<![\p{L}])\p{L}{4,14}(?=\s*[:=]|\s+(?:est|s[’' ]appelle|c|c[’' ]\s*est|ses)\s)/gu, m => { const n = aPlat(m); return CLES.includes(n) ? m : CLES.find(k => k[0] === n[0] && distance(k, n) <= (n.length >= 6 ? 2 : 1)) || m; });
  // « clé : valeur », la valeur va jusqu'à la clé suivante.
  const cles = [...T.matchAll(/(?:^|[,;\n.]|\s(?:et|puis)\s)\s*([\p{L}][\p{L}’' -]{0,40}?)\s*(?::|=)\s*/gu)].map(m => ({ i: m.index, fin: m.index + m[0].length, t: caseDe(m[1], trous) }));
  cles.forEach((k, i) => { if (k.t) poser(k.t, T.slice(k.fin, cles[i + 1]?.i ?? T.length).split(/\n|;|,\s*(?=(?:mon|ma|mes|le|la|je|j[’' ]|et|loyer|caution|charges|e-?mail|t[ée]l|client|dur[ée]e|date|somme)(?![\p{L}])|[^,;\n]*\d\s*(?:€|euros?|f\s?cfa|francs?|\$|dollars?)(?![\p{L}]))/iu)[0]);
  if (cles[0]?.t) Object.defineProperty(v, DIT, { value: cles[0].i }); // caché : ce n'est pas une case
  if (seulementCles) return v; });
  const dit = (re, nom) => { const m = re.exec(T); if (m) poser(caseDe(nom, trous), m[1]); };
  const N = String.raw`(\p{L}[\p{L}'’-]+(?:\s+(?!et\b|je\b|mon\b|ma\b|mes\b|j[’']|à\b|avec\b)\p{L}[\p{L}'’-]+){0,3})`;
  dit(new RegExp(String.raw`(?:je m[’' ]\s*appelle|mon nom(?:,)?\s+(?:est|c[’' ]est)|au nom de)\s+${N}`, 'iu'), 'nom');
  // « mon adresse c'est 12 rue du Marché Yaoundé », « 12 rue du Marché » : une rue ne ressemble à rien d'autre.
  { const a = /(?<![\p{L}\d])((?:n° ?)?\d{1,4}(?: ?(?:bis|ter))?,? (?:rue|avenue|av\.?|boulevard|bd|place|chemin|impasse|all[ée]e|quai|route|quartier)\s[^;\n|]{2,90})/iu.exec(T)?.[1] || /(?:mon |ma |l[’' ])?adresse\s*(?:c[’' ]\s*est|est)\s+([^;\n|]{4,90})/iu.exec(T)?.[1]; if (a && !/client/i.test(T.slice(0, T.indexOf(a)))) poser(caseDe('adresse', trous), a.split(/,?\s+(?:et|mon|ma|je|j[’'])(?![\p{L}])/iu)[0]); }
  dit(/([\w.+-]+@[\w-]+(?:\.[\w-]+)+)/, 'email');
  dit(/(?:t[ée]l(?:[ée]phone)?|num[ée]ro|joignable au|appel\w* au|whatsapp)\D{0,15}(\+?\d[\d .-]{6,18}\d)/iu, 'telephone');
  dit(new RegExp(String.raw`j[’' ]\s*habite\s+(?:[àa]|au|en)\s+${N}`, 'iu'), 'ville');
  dit(new RegExp(String.raw`(?:le|mon|ma|la)\s+client(?:e)?\s+(?:est|c[’' ]est|c|ses|s[’' ]appelle)\s+${N}`, 'iu'), 'client');
  dit(new RegExp(String.raw`(?:le|mon|ma|la)\s+locataire\s+(?:est|c[’' ]est|s[’' ]appelle)\s+${N}`, 'iu'), 'locataire');
  dit(new RegExp(String.raw`loyer\s+(?:de\s+|est de\s+|[àa]\s+)?(\d[\d \u00a0\u202f.,]*\s*${DEVISE})(?![\p{L}])`, 'iu'), 'loyer');
  dit(new RegExp(String.raw`(\d[\d \u00a0\u202f.,]*\s*${DEVISE})\s*(?:par|/|le|du)\s*mois`, 'iu'), 'loyer');
  dit(new RegExp(String.raw`(?:caution|d[ée]p[ôo]t de garantie)\s+(?:de\s+|est de\s+|[àa]\s+)?(\d[\d \u00a0\u202f.,]*\s*${DEVISE})(?![\p{L}])`, 'iu'), 'caution');
  dit(new RegExp(String.raw`(?:somme|montant|re[çc]u|pay[ée]|vers[ée])\s+(?:de\s+|est de\s+)?(\d[\d \u00a0\u202f.,]*\s*${DEVISE})(?![\p{L}])`, 'iu'), 'montant');
  return v;
}
/** Met les valeurs à leur place, partout où la case apparaît. */
export const poserCases = (contenu, valeurs) => Object.entries(valeurs).reduce((c, [t, x]) => c.split(`[${t}]`).join(x), String(contenu));

// ---------- L'aide du cerveau, relue ----------
const NON = /^(?:\?+|-+|rien|vide|inconnu\w*|non (?:pr[ée]cis[ée]\w*|dit\w*|mentionn[ée]\w*|fourni\w*|indiqu[ée]\w*)|absent\w*|n\/?a|aucune?)\W*$/i;
export function lireReponseCases(rep, trous, source) {
  const v = {};
  for (const l of String(rep || '').split('\n')) {
    const m = /^\W*(\d{1,2})\W+(.+)$/.exec(l), t = m && trous[Number(m[1]) - 1]; if (!t) continue;
    let x = m[2]; if (aPlat(x).startsWith(aPlat(t))) x = x.slice(x.search(/[:=]/) + 1 || t.length);
    x = propre(x.replace(/^[\s:=«"]+|[»"\s]+$/g, ''));
    if (x && !NON.test(x) && aPlat(x) !== aPlat(t) && vientDe(x, source) && !Object.values(v).includes(x)) v[t] = x;
  }
  return v;
}
export const consigneCases = (texte, trous) => `Voici ce qu'une personne a écrit pour remplir un papier :\n« ${texte} »\n\nCases du papier :\n${trous.map((t, i) => `${i + 1}. ${t}`).join('\n')}\n\nPour chaque case dont la réponse est écrite dans la phrase, donne une ligne « numéro : valeur », en recopiant les mots de la phrase. Ne parle pas des autres cases. N'invente rien. Si aucune case n'a sa réponse, écris : rien.`;

// Une phrase du cerveau qui affirme ce que tu n'as pas dit : un nombre, un nom, une date, une expérience, un diplôme.
const AFFIRME = /(?<![\p{L}])(?:j[’']ai|j[’']avais|j[’']étais|je suis|mes? (?:exp[ée]rience|dipl[ôo]me|formation|comp[ée]tence|parcours)\w*|mon (?:exp[ée]rience|dipl[ôo]me|parcours|ancien)|dipl[ôo]m|titulaire|ann[ée]es? d|depuis|actuellement|r[ée]cemment)/iu;
const NOMBRES = /\d|(?<![\p{L}])(?:deux|trois|quatre|cinq|six|sept|huit|neuf|dix|quinze|vingt|plusieurs)\s+(?:ans|ann[ée]es|mois|semaines|jours|fois|euros)/iu;
const COURANTS = new Set('madame monsieur messieurs mesdames objet cv je j il elle nous vous mon ma mes votre'.split(' '));
export function sansInvention(texte, source) {
  const s = new Set(mots(source)), long = [...s].filter(m => m.length >= 5);
  const garde = p => {
    if (/\[[^\]]*\]/.test(p)) return false;
    for (const n of p.match(/\d[\d.,/ \u00a0\u202f]*\d|\d/g) || []) if (!mots(n).every(x => s.has(x))) return false;
    if (NOMBRES.test(p) && !/\d/.test(p) && !mots(NOMBRES.exec(p)[0]).every(x => s.has(x))) return false;
    for (const m of p.matchAll(/(?<=[\p{L},;’'()] ?)(?<![.!?:]\s)\p{Lu}[\p{L}’'-]+/gu)) if (m.index > 0 && !mots(m[0]).every(x => s.has(x) || COURANTS.has(x) || x.length < 2)) return false;
    return !AFFIRME.test(p) || mots(p).some(m => m.length >= 5 && long.some(l => l === m || l.slice(0, 5) === m.slice(0, 5)));
  };
  return String(texte || '').split('\n').map(l => (l.match(/[^.!?]+(?:[.!?]+(?=\s|$)|$)/g) || []).map(p => p.trim()).filter(p => p && garde(p)).join(' ')).filter(Boolean).join('\n\n').trim();
}
const CORPS = [/\[explique ta situation[^\]]*\]/, /\[pourquoi ce poste te plaît[^\]]*\]/];
export const aUnCorps = c => CORPS.some(r => r.test(c));
export const consigneCorps = (demande, motivation) => `Une personne demande : « ${demande.slice(0, 6000)} »\n\nÉcris ${motivation ? 'UNE seule phrase qui dit pourquoi ce poste lui plaît' : `seulement les ${demande.length > 250 ? 'cinq à huit' : 'deux ou trois'} phrases qui expliquent sa situation`}, à la première personne (« je »), en français simple et poli. ${motivation ? 'Ne parle ni de son expérience, ni de ses diplômes.' : 'Dis tout ce que sa demande dit, et rien d’autre.'} N'invente rien : ni nom, ni date, ni nombre, ni lieu. Pas de « Madame, Monsieur », pas de formule de fin, pas de titre.`;
export function mettreCorps(contenu, texte, source) {
  const t = sansInvention(String(texte || '').replace(/^\s*(?:#.*|\**objet\**\s*:.*|(?:madame|monsieur|bonjour)[^\n]{0,40})$/gim, '').replace(/^\s*(?:cordialement|veuillez agr|bien [àa] vous)[\s\S]*$/im, '').replace(/[*_`#>]/g, ''), source);
  const re = CORPS.find(r => r.test(contenu));
  return re && t.length > 15 ? contenu.replace(re, () => t.slice(0, 3000)) : contenu;
}

/** Ce qu'il reste à dire, en français simple : trois cases, puis le compte. */
export function direTrous(tous) {
  const trous = tous.filter(t => !/signature|^numéro$|si tu en as/.test(t)); // une signature se fait à la main
  if (!trous.length) return '';
  const l = trous.slice(0, 3).map(t => t.split(/[,:]/)[0].trim());
  return `${trous.length === 1 ? 'Il reste une case' : `Il reste ${trous.length} cases`} entre crochets : ${l.join(', ')}${trous.length > 3 ? '…' : '.'}`;
}
