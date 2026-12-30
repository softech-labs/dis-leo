// La fiche d'un document : quelle sorte de papier, qui, quoi, quelles dates, combien, quoi faire.
// Écrite par le CODE, mot pour mot depuis le document : aucun cerveau, rien d'inventé. Un champ pas trouvé n'est pas montré.
// Elle sert en tête d'une explication, et de réponse si le cerveau du PC ne rend rien.
const court = (t, n = 160) => { t = String(t || '').replace(/\s+/g, ' ').trim(); return t.length > n ? t.slice(0, n - 1).replace(/\s\S*$/, '') + '…' : t; };

// ---------- Les fautes sûres de la lecture d'une image ----------
// Seulement ce qui ne peut pas être autre chose. Un nom ou un chiffre n'est jamais « corrigé ».
export function nettoyerLu(texte) {
  return String(texte || '').split('\n').map(l => {
    let t = l.replace(/[‘`´]/g, '’').replace(/(?<=\p{L})'(?=\p{L})/gu, '’').replace(/(?:[._·…]\s?){4,}/g, ' … ').trim();
    t = t.replace(/(?<![\p{L}\d|!])(?:\|\||\|l|l\||I!|!l|I\||\|!|lI|li)(?= (?:a|à|est|était|n|ne|nous|vous|se|s’|y|en|doit|peut|sera|reste|faut|convient)(?![\p{L}]))/gu, 'Il'); // « || nous quitte », « I! est »
    t = t.replace(/(?<=(?:(?<![\p{L}])(?:il|elle|on|qui)|,) )à(?= (?:travaillé|assuré|occupé|effectué|participé|exercé|réalisé|été|obtenu|rempli|quitté)(?![\p{L}]))/giu, 'a'); // « il à assuré »
    t = t.replace(/(?<![\p{L}\d|])\|a(?= \p{Ll})/gu, 'la'); // « |a commande »
    if (!/(?<!\p{L})(?:eau|gaz|volume|litres?|consomm\p{L}+|m3|m³)(?!\p{L})/iu.test(t)) t = t.replace(/(\d) ?m[?°’'](?=\s*(?:[;:,.)]|$))/g, '$1 m²'); // jamais là où ce peut être des m³
    t = t.replace(/^(?:[“"”»~=_•·*—–-]+\s*)(?=\p{L}+[ ’])/u, '- ');
    return t.replace(/\s{2,}/g, ' ');
  }).filter(l => { // une ligne de taches et de traits : pas du texte. Une ligne avec un vrai nombre, une note (« A+ ») : toujours gardée.
    const s = l.replace(/[\s…]/g, ''), bon = (s.match(/[\p{L}\d]/gu) || []).length;
    if (/\d{2,}|\d\s?(?:%|€|\$|F|m|kg|g|h|°)/.test(l) || /^\p{Lu}[+-]?$/u.test(s) || /^\d$/.test(s)) return true;
    return s.length && !(bon / s.length < .5 || (bon < 5 && s.length > 4 && bon / s.length < .7) || bon < 2);
  }).join('\n');
}

// ---------- Quelle sorte de document ----------
const TITRE = m => new RegExp(`(?:^|\\n)[^\\p{L}\\n]{0,6}(?:[^\\n:,.]{0,25} )?${m}[^\\n,.]{0,60}(?:\\n|$)`, 'u'); // sur une ligne courte, comme un titre
const SORTES = [
  ['un CV', /curriculum vit|(?:exp[ée]riences? professionnelles?)[\s\S]*(?:formation|comp[ée]tences)|(?:formation|comp[ée]tences)[\s\S]*exp[ée]riences? professionnelles?/], ['une lettre', /(?:madame|monsieur|bonjour)[^\n]{0,30},[\s\S]*(?:agr[ée]er|cordialement|salutations)/],
  ['une attestation de travail', TITRE('attestation de (?:travail|emploi|service)')], ['un certificat de travail', TITRE('certificat de travail')], ['une attestation', TITRE('attestation')], ['un certificat', TITRE('certificat (?:de|d)')],
  ['un bulletin de paie', TITRE('(?:bulletin|fiche) de (?:paie|paye|salaire)')], ['un contrat de travail', TITRE('(?:contrat (?:de travail|d.engagement|d.apprentissage|d.embauche|[àa] dur[ée]e (?:in)?d[ée]termin[ée]e)|avenant au contrat de travail)(?! ?:)')], ['une promesse d’embauche', TITRE('(?:promesse|lettre) d.(?:embauche|engagement)')], ['une offre d’emploi', TITRE('(?:offre d.emploi|avis de recrutement|annonce d.emploi|poste [àa] pourvoir)')],
  ['un bulletin de paie', /bulletin de (?:paie|paye|salaire)|fiche de paie|net [àa] payer[\s\S]*(?:cotisation|salaire)|salaire (?:de base|brut)[\s\S]*net|(?:brut|sal\. ?base|traitement|cnps|cnss|irpp|urssaf|matricule)[\s\S]*net (?:[àa] (?:payer|percevoir|verser)(?! ?ttc)|per[çc]u|vers[ée]|pay[ée])/],
  ['un bulletin scolaire', /bulletin (?:scolaire|de notes|trimestriel|du \S+ (?:trimestre|semestre))|relev[ée] de notes|moyenne g[ée]n[ée]rale[\s\S]*(?:classe|[ée]l[èe]ve)|(?:classe|[ée]l[èe]ves?|[ée]tudiante?|mati[èe]res?)(?!\p{L})[\s\S]*moyenne (?:g[ée]n[ée]rale|(?:du )?(?:trimestr|semestr)\p{L}+|annuelle)/u],
  ['un bulletin d’analyses de santé', /(?:analyses?|bilan|examens?) (?:m[ée]dicale?s?|biologiques?|sanguine?s?|de sang|de laboratoire)|(?:laboratoire|biologie m[ée]dicale)[\s\S]*(?:\(normale|h[ée]moglobine|glyc[ée]mie|valeurs? (?:de r[ée]f[ée]rence|usuelles?))|bulletin de sant[ée]/],
  ['un bulletin météo', /bulletin m[ée]t[ée]o|pr[ée]visions? m[ée]t[ée]o|m[ée]t[ée]o[\s\S]*(?:averses|temp[ée]rature|vent)/], ['une convocation', TITRE('convocation')], ['une convocation', /vous [êe]tes (?:\p{L}+ment )?(?:convoqu[ée]|attendu|convi[ée])(?:e|\(e\))?[^\n]{0,30}(?<!\p{L})le (?:(?:lun|mar|mercre|jeu|vendre|same)di |dimanche )?\d/u], ['une ordonnance', /(?:^|\n)[^\n]{0,20}ordonnance/],
  ['une facture', TITRE('facture')], ['une facture', /(?:^|[\n|])[^\n|]{0,30}facture (?:n|t[ée]l|d.(?:eau|[ée]lec)|de gaz)|total (?:de la )?facture|net [àa] payer ttc|(?:total )?h\.?t\.?(?!\p{L})[\s\S]*(?:net [àa] payer|total (?:ttc|t\.t\.c))/u], ['un devis', TITRE('devis')], ['une quittance', TITRE('quittance')], ['un reçu', TITRE('re[çc]u (?:de|n|pour)')],
  ['un contrat de location', /(?:contrat|convention) de (?:location|bail)|location (?:saisonni[èe]re|meubl[ée]e)|bail (?:mobilit[ée]|d.habitation|commercial)|(?:^|\n)\s*bail(?!\p{L})/u], ['un contrat de travail', /contrat de travail(?![\s\S]{0,40}attest)/], ['un contrat', /(?:^|\n)[^\n]{0,20}contrat/],
  ['un règlement', /(?:^|\n)[^\n]{0,20}r[èe]glement (?:int[ée]rieur|du|de)/], ['un compte rendu de réunion', /compte[- ]rendu|proc[èe]s[- ]verbal|(?:^|\n)r[ée]union du|^(?:[^\n]*\n){0,2}[^\n.]{0,40}(?<!\p{L})(?:r[ée]union|comit[ée]|assembl[ée]e g[ée]n[ée]rale|conseil (?:d|m))[^\n.]{0,60}\n[\s\S]*(?:(?:est|sont|a [ée]t[ée]|ont [ée]t[ée]) (?:adopt|act|valid|approuv|convenu|d[ée]cid|vot)|d[ée]cision ?:)/u],
  ['un relevé de compte', /relev[ée] (?:de compte|bancaire)|(?:compte|relev[ée])[\s\S]*(?:nouveau |ancien )?solde (?:au \d|: ?[-+]? ?\d|pr[ée]c[ée]dent|cr[ée]diteur|d[ée]biteur|final)/], ['une convocation', /(?:^|\n)[^\n]{0,40}(?<!\p{L})convocation/u], ['une lettre de rendez-vous', /(?:date|heure|jour) (?:du|de votre) rendez[- ]vous|rendez[- ]vous (?:est|aura|a [ée]t[ée]) |vous (?:attendons|convions|recevr\p{L}*|re[çc]oi\p{L}+)[^\n]{0,200}(?:\n[^\n]{0,120})?\d ?h|rendez[- ]vous (?:le |:)[^\n]{0,20}\d/u],
];
export const sorteDe = texte => { const t = String(texte || '').slice(0, 6000).toLowerCase().replace(/’/g, '\''), tete = t.slice(0, 500); return (SORTES.find(([, r]) => r.test(tete)) || SORTES.find(([, r]) => r.test(t)) || [null])[0]; };

// ---------- Ce qui est écrit dedans ----------
const MOT = "\\p{Lu}[\\p{L}’'.-]*", NOM = `${MOT}(?:[ \\n](?:(?:de|du|des|la|le|ép\\.|épouse|née?)[ ])?${MOT}){0,4}`, CIVIL = '(?:Monsieur|Madame|Mademoiselle|Mme|Mlle|Mr?\\.?|Dr\\.?|Docteur|Pr\\.?)';
const MOIS = '(?:janvier|février|fevrier|mars|avril|mai|juin|juillet|août|aout|septembre|octobre|novembre|décembre|decembre)', DATE = `(?:\\d{1,2}(?:er)?\\s+${MOIS}\\s+\\d{4}|\\d{1,2}[/.-]\\d{1,2}[/.-]\\d{2,4})`;
const ARGENT = /(?<![\d,.])\d{1,3}(?:[ \u00a0\u202f.]\d{3})*(?:,\d{1,2})?\s?(?:F\s?CFA|FCFA|CFA|XAF|XOF|€|euros?|EUR|\$|dollars?|CAD)(?![\p{L}])/iu;
const nomPropre = s => court(s.replace(/\n/g, ' ').replace(/[\s.,]+$/, ''), 80);
// Ce qui compte le plus, selon la sorte de papier, recopié tel qu'écrit → { nom, valeur, i, montant? } ou null (alors rien n'est montré).
const SOMME = '(\\d{1,3}(?:[ \\u00a0\\u202f.]\\d{3})+(?:,\\d{1,2})?|\\d+(?:,\\d{1,2})?)[ \\u00a0\\u202f]?(F ?CFA|FCFA|(?:francs? )?CFA|XAF|XOF|€|euros?|EUR|\\$ ?(?:CAD|US)?|dollars?|CAD)?(?![\\p{L}\\d%/])', NOTE = '(?:(?<= au )\\d{1,2}/\\d{1,2}(?:/\\d{2,4})?\\s*:\\s*)?(\\d{1,3}(?:[.,]\\d{1,2})?(?: ?(?:/|sur) ?(?:[1-9]0|100)(?!\\d)| ?%)?)(?![\\d/])';
const PAYE = ['(?:salaire|r[ée]mun[ée]ration|traitement)(?: (?:mensuel(?:le)?|annuel(?:le)?|de base|fixe))*(?: (?:brute?|net(?:te)?))?(?: (?:mensuel(?:le)?|annuel(?:le)?|de base|par mois|propos[ée]e?))*(?: (?:est|sera|s.[ée]l[èe]ve)[^\\n\\d]{0,30}| de| propos[ée]e?)?'];
const SOMMES = { // les mots qui portent la somme, du plus sûr au moins sûr
  'un bulletin de paie': ['Net à payer', ['net (?:pay|per[çc]u|vers|re[çc]u)[ée]?(?!\\p{L})(?! ?avant imp)', 'net [àa] (?:payer|percevoir|verser)(?! ?avant imp)(?: apr[èe]s imp[ôo]t[^\\n\\d]{0,20})?', 'net [àa] (?:payer|verser) avant imp[ôo]t[^\\n\\d]{0,20}', 'salaire net']],
  'une facture': ['À payer', ['(?:reste|solde|net|total|somme)(?: d[ûu]e?)? [àa] (?:payer|r[ée]gler)', 'montant (?:total )?[àa] (?:payer|r[ée]gler)', '(?:total|montant)(?: g[ée]n[ée]ral| (?:de la )?facture)? (?:ttc|t\\.t\\.c\\.?|toutes taxes)', 'montant (?:du pr[ée]l[èe]vement|pr[ée]lev[ée])']],
  'un contrat de travail': ['Salaire', PAYE], 'une promesse d’embauche': ['Salaire', PAYE], 'une offre d’emploi': ['Salaire', PAYE],
  'un devis': ['Prix total', ['(?:somme|montant total|total g[ée]n[ée]ral) [àa] (?:payer|r[ée]gler)', '(?:total|montant|net)(?: g[ée]n[ée]ral)? (?:ttc|t\\.t\\.c\\.?|toutes taxes|[àa] payer)']],
  'un contrat de location': ['Loyer', ['loyer(?: mensuel)? (?:toutes taxes(?: comprises)?|t\\.?t\\.?c\\.?|(?:toutes )?charges comprises|c\\.?c\\.?)', 'loyer mensuel', 'loyer(?: (?:est|sera|s.[ée]l[èe]ve)[^\\n\\d]{0,30})?']],
  'un relevé de compte': ['Solde', ['(?:nouveau|dernier) solde', 'solde (?:final|arr[êe]t[ée]|cr[ée]diteur|d[ée]biteur)', 'solde au(?= )']],
};
function plusImportant(sorte, tout) {
  const s = SOMMES[sorte];
  if (s) for (const mot of s[1]) {
    const m = [...tout.matchAll(new RegExp(`(?<![\\p{L}]|ancien )${mot}[^\\n\\d|]{0,25}(?:(?<=(?:le|au|du) )${DATE}[^\\n\\d]{0,12})?${SOMME}`, 'giu'))].filter(x => sorte === 'un relevé de compte' || x[2] || /\d{3}|,\d{2}/.test(x[1])).sort((x, y) => /horaire/i.test(x[0]) - /horaire/i.test(y[0]) || x.index - y.index).at(sorte === 'un relevé de compte' ? -1 : 0); // un taux horaire seulement s'il n'y a que lui ; un relevé finit par le dernier solde
    if (!m || (!m[2] && !/\d{3}|,\d{2}/.test(m[1]))) continue; // sans monnaie, un petit nombre est un numéro, pas une somme
    const signe = sorte === 'un relevé de compte' && /(?:^|[\s:])[-−]\s?$/.test(m[0].slice(0, m[0].lastIndexOf(m[1]))) ? '-' : '', montant = signe + m[1] + (m[2] ? ` ${m[2]}` : ''), brut = sorte === 'un bulletin de paie' && new RegExp(`(?<!cumul (?:du )?)brut(?! ?(?:annuel|cumul))[^\\n\\d|]{0,25}${SOMME}`, 'iu').exec(tout), avant = /(?:loyer|salaire|r[ée]mun[ée]ration|traitement)[^\n]* annuel/i.test(m[0]) ? ' par an' : /salaire|r[ée]mun[ée]ration|traitement/i.test(m[0]) && /mensuel|par mois/i.test(m[0]) ? ' par mois' : /loyer|salaire|r[ée]mun[ée]ration|traitement/i.test(m[0]) && /^[^\n]{0,12}(?:par|\/) ?mois/i.test(tout.slice(m.index + m[0].length)) ? ' par mois' : '';
    const plus = [...(/avant imp/i.test(m[0]) ? ['avant impôt'] : []), ...(/d[ée]biteur/i.test(m[0]) ? ['débiteur'] : []), ...(s[0] === 'Salaire' ? [/(?<!\p{L})(?:brut|net)/iu.exec(m[0] + tout.slice(m.index + m[0].length).slice(0, 25).split(/[\n|,.;]/)[0])?.[0].toLowerCase()].filter(Boolean) : []), ...(/loyer/i.test(m[0]) && /hors charges|(?<!\p{L})h\.?c(?!\p{L})/iu.test(m[0] + tout.slice(m.index + m[0].length).slice(0, 25).split(/[\n|]/)[0]) ? ['hors charges'] : []),  ...(brut && /\d{3}/.test(brut[1]) ? [`brut : ${brut[1]}${brut[2] ? ` ${brut[2]}` : ''}`] : [])];
    return { nom: s[0] === 'À payer' && !/payer|r[ée]gler/i.test(m[0]) ? 'Total' : s[0], valeur: `${montant}${avant}${plus.length ? ` (${plus.join(' ; ')})` : ''}`, i: m.index, montant };
  }
  if (sorte === 'un bulletin scolaire') {
    const m = [...tout.matchAll(new RegExp(`moyenne (?:g[ée]n[ée]rale|(?:du )?(?:trimestr|semestr)\\p{L}+|annuelle)[^\\n\\d|]{0,30}${NOTE}`, 'giu'))].find(x => !/classe/i.test(x[0])), c = new RegExp(`moyenne (?:g[ée]n[ée]rale )?(?:de (?:la )?)?classe[^\\n\\d]{0,20}${NOTE}`, 'iu').exec(tout);
    if (m) return { nom: 'Moyenne générale', valeur: m[1] + (c ? ` (classe : ${c[1]})` : ''), i: m.index };
  }
  if (sorte === 'un compte rendu de réunion') {
    const m = /(?:^|[\n|])[ \t]*(?:[-•*–][ \t]*|\d{1,2}[.)][ \t]*)?((?:d[ée]cisions?(?: d[eu] [^:\n|]{3,30})?|r[ée]solutions?|vot[ée]e?)[ \t]*(?:n° ?\d+[ \t]*)?:[^\n|]{8,240}|[^\n]{0,120}(?:(?:a|ont) (?:[ée]t[ée] )?(?:d[ée]cid[ée]|convenu|act[ée]|vot[ée]|adopt[ée]|approuv[ée]|valid[ée])|il est (?:d[ée]cid[ée]|convenu))[^\n]{4,160}|[^\n]{8,200} (?:est|sont) (?:adopt|act|approuv|valid)[ée]e?s?(?!\p{L})[^\n]{0,80})/iu.exec(tout);
    if (m) return { nom: 'Décision', valeur: m[1].replace(/^(?:\d{1,2}[.)][ \t]*)?(?:d[ée]cisions?(?: d[eu] [^:\n|]{3,30})?|r[ée]solutions?|vot[ée]e?)[ \t]*(?:n° ?\d+[ \t]*)?:[ \t]*/iu, ''), i: m.index };
  }
  if (/^une (?:convocation|lettre)/.test(sorte || '')) {
    const jour = `(?:(?:lundi|mardi|mercredi|jeudi|vendredi|samedi|dimanche) )?${DATE}`, heure = '\\d{1,2}\\s?(?:heures?|h|:)(?:\\s?\\d{2}(?!\\d))?';
    const suite = `[^:\\n|]{0,30}:\\s*(${jour}(?:,?\\s*(?:à|[|,-]?\\s*heure\\s*:)\\s*${heure})?)`;
    const annonce = new RegExp(`(?:attendons|attendue?|convions|convi[ée]e?|convoqu\\p{L}+|re[çc]oi\\p{L}+|recevr\\p{L}+|fix[ée]e?|pr[ée]vue?|aura lieu)[^.\\n]{0,80}?(?<!\\p{L})(?:le|au|du)\\s+(${jour},?\\s*(?:à|de|vers)\\s*${heure}[^.\\n|]{0,80})`, 'iu').exec(tout);
    const m = sorte === 'une lettre' ? annonce : new RegExp(`(?:rendez[- ]vous|audience|entretien|examen|visite)${suite}`, 'iu').exec(tout) || annonce || new RegExp(`(?:le|du)\\s+(${jour},?\\s*(?:à|de|vers)\\s*${heure}[^.\\n|]{0,80})`, 'iu').exec(tout)
      || new RegExp(`(?:date|jour)(?! (?:de naiss|d.(?:[ée]mission|appel|envoi)|limite))${suite}`, 'iu').exec(tout);
    if (m) return { nom: 'Rendez-vous', valeur: `le ${m[1].replace(/^\p{L}+(?= \d)/u, x => x.toLowerCase()).replace(/\s*[|,-]?\s*heure\s*:\s*/i, ' à ')}`, i: m.index };
  }
  return null;
}
// blocs : [{ texte, lieu }] dans l'ordre du document → { sorte, champs: [{ nom, valeur, lieu, liste? }] }
export function ficheDe(blocs) {
  const tout = blocs.map(b => String(b.texte)).join('\n'), debuts = []; let k = 0; for (const b of blocs) { debuts.push([k, b.lieu]); k += String(b.texte).length + 1; }
  const lieu = i => debuts.filter(([d]) => d <= i).at(-1)?.[1] || '', champs = [], vus = new Set();
  const poser = (nom, valeur, i, plus = {}) => { valeur = Array.isArray(valeur) ? valeur : court(valeur); if (!valeur.length || vus.has(nom)) return false; vus.add(nom); champs.push({ nom, valeur, lieu: lieu(i), ...plus }); return true; };
  const chercher = r => r.exec(tout), sorte = sorteDe(tout);
  const RE = (s, f = 'u') => new RegExp(s.replace(/ /g, '\\s+'), f);
  // Qui : la personne dont parle le papier, puis celle qui signe.
  let m = chercher(RE(`(?:atteste|certifie|d[ée]clare|reconna[iî]t)[^.]{0,60}?(?:que|qu’|qu') ?(${CIVIL} ${NOM})`)) || chercher(RE(`(?:atteste|certifie)[^.]{0,40}?que (${NOM})`)) || chercher(/(?:^|[\n|])\s*(?:Client|Élève|Eleve|Patiente?|Salariée?|Employée?|Nom(?: (?:et|&) prénoms?)?|Destinataire|Locataire|Bénéficiaire)[ \t]*:[ \t]*([^\n|]{3,80})/iu);
  if (m) poser('Personne', nomPropre(m[1]), m.index);
  m = chercher(RE(`(?:en qualité de|au poste de|occup[ée][^.]{0,20} (?:le poste|la fonction) de|(?:Poste|Fonction|Emploi) ?:) ?([^.,;]{3,110}?)(?=[.,;]|\\s(?:du \\d|depuis|à compter|au sein)|$)`, 'imu')); if (m) poser('Poste', m[1], m.index);
  m = chercher(RE(`(?:du|de) (${DATE}) (?:au|à|jusqu.au) (${DATE}|ce jour|aujourd.hui)`, 'iu')); if (m) poser('Période', `du ${m[1]} au ${m[2]}`, m.index);
  else if ((m = chercher(RE(`(?:depuis le|à compter du|à partir du) (${DATE})`, 'iu')))) poser('Depuis', `le ${m[1]}`, m.index);
  m = chercher(RE(`(?:missions?|t[âa]ches|responsabilit[ée]s|fonctions)[^\\n:]{0,60}:`, 'iu'));
  if (m) { const l = []; let i = m.index + m[0].length; for (const x of tout.slice(i).split('\n').slice(1, 16)) { const y = /^\s*(?:[-•*–]|\d{1,2}[.)])\s*(.+)$/.exec(x); if (!y) { if (l.length) { if (/^\p{Ll}/u.test(x.trim()) && l.length) { l[l.length - 1] += ' ' + x.trim(); continue; } break; } continue; } l.push(y[1]); } if (l.length > 1) poser('Missions', l.map(x => court(x.replace(/\s*[;:.,]+\s*$/, ''), 150)), i, { liste: true }); }
  // Combien : le montant avec les mots qui le portent.
  const lignes = []; let p = 0; for (const x of tout.split('\n')) { lignes.push([x, p]); p += x.length + 1; }
  const sous = lignes.filter(([x]) => ARGENT.test(x) && x.length < 200), total = sous.filter(([x]) => /total|net [àa] payer|[àa] payer|loyer|montant|co[ûu]te|prix/i.test(x));
  const l = (total.length ? total : sous).slice(0, 3); if (l.length) poser(l.length > 1 ? 'Montants' : 'Montant', l.length > 1 ? l.map(([x]) => court(x.replace(/^[-•]\s*/, ''), 120)) : l[0][0].replace(/^[-•]\s*/, ''), l[0][1], l.length > 1 ? { liste: true } : {});
  const faire = lignes.filter(([x]) => !x.includes('|') && !/net [àa] (?:payer|verser) avant imp/i.test(x) && /date limite|à payer (?:avant|le)|avant le \d|au plus tard|[àa] faire|(?:doit|devez|devra|merci de|pri[èe]re de|veuillez) (?!agr[ée]er|trouver|recevoir|accepter|croire)/i.test(x) && x.trim().length > 12).slice(0, 3);
  const sansTete = x => court(x.replace(/^[-•]\s*/, '').replace(/^[àa] faire\s*:\s*/i, ''), 160);
  if (faire.length) poser('À faire', faire.length > 1 ? faire.map(([x]) => sansTete(x)) : sansTete(faire[0][0]), faire[0][1], faire.length > 1 ? { liste: true } : {});
  m = chercher(RE(`Fait à ([\\p{L}' ’-]{2,40}?)[,.]? le (${DATE})`, 'iu')); if (m) poser('Fait', `à ${m[1]}, le ${m[2]}`, m.index);
  m = chercher(RE(`(?:Je )?soussignée?,? ((?:${CIVIL} )?${NOM})(?:, ([^,.;]{3,90}))?`, 'u')); if (m) poser('Signé par', `${nomPropre(m[1])}${m[2] ? `, ${court(m[2], 90)}` : ''}`, m.index);
  if (sorte === 'un bulletin d’analyses de santé') { const v = valeursDe(tout), hors = v.filter(x => x.etat !== 'normale'); if (v.length > 1 || hors.length) poser('Hors des valeurs normales', hors.length > 1 ? hors.map(enMots) : hors.length ? enMots(hors[0]) : 'aucune', 0, hors.length > 1 ? { liste: true, garde: true } : {}); }
  // Le plus important de ce papier-là passe devant tout le reste : la somme à payer, la moyenne, la décision, le rendez-vous…
  const fort = plusImportant(sorte, tout);
  if (fort && poser(fort.nom, fort.valeur, fort.i)) {
    champs.unshift(champs.pop());
    if (fort.montant) { const k = champs.findIndex(c => c.nom === 'Montant' && !c.liste && (sorte !== 'un contrat de location' || c.valeur.includes(fort.montant))); if (k > 0) champs.splice(k, 1); } // la même somme n'est dite qu'une fois
  }
  if (/^une (?:convocation|lettre de rendez)/.test(sorte || '') && (m = chercher(/(?:apporter|apportez|munissez[- ]vous de|vous munir de|n.oubliez pas) ([^.\n]{4,160})/iu)) && !champs.some(c => c.nom === 'À faire' && String(c.valeur).includes(m[1].slice(0, 40)))) poser('À apporter', m[1], m.index);
  const rang = champs.findIndex(c => c.nom === 'Hors des valeurs normales'); if (rang > 0) champs.unshift(...champs.splice(rang, 1));
  return { sorte, champs, fort: fort ? `${fort.nom} : ${court(fort.valeur)}` : rang >= 0 && champs[0].valeur !== 'aucune' ? `${champs[0].nom} : ${[].concat(champs[0].valeur).join(' ; ')}` : '' };
}
// Les additions d'un bulletin de paie ou d'une facture, refaites par le code : une phrase si le compte n'y est pas, sinon null.
export function verifierComptes(texte, sorte) {
  const v = r => { const m = new RegExp(`(?:^|\\n)[^\\n]{0,25}${r}[^\\n\\d]{0,40}(\\d{1,3}(?:[ \\u00a0\\u202f.]\\d{3})+|\\d+)(?:,(\\d{1,2}))?`, 'iu').exec(texte); return m ? [Number(m[1].replace(/\D/g, '')) + Number(`0.${m[2] || 0}`), `${m[1]}${m[2] ? ',' + m[2] : ''}`] : null; };
  const [a, b, c, signe, mots] = sorte === 'un bulletin de paie' ? [v('(?:salaire|total) brut'), v('total des (?:retenues|cotisations)'), v('net [àa] payer'), -1, ['le salaire brut', 'moins les retenues', 'le net à payer']]
    : sorte === 'une facture' ? [v('total (?:ht|hors taxes?)'), v('(?:total )?tva(?: [\\d,.]+ ?%)?'), v('total (?:ttc|[àa] payer)'), 1, ['le total hors taxes', 'plus la TVA', 'le total']] : [];
  if (!a || !b || !c || Math.abs(a[0] + signe * b[0] - c[0]) < 1) return null;
  const juste = Math.round((a[0] + signe * b[0]) * 100) / 100, dire = n => String(n).replace('.', ',').replace(/\B(?=(\d{3})+(?!\d))/g, ' ');
  return `Le compte n’y est pas : ${mots[0]} (${a[1]}) ${mots[1]} (${b[1]}) fait ${dire(juste)}, mais ${mots[2]} écrit est ${c[1]}. Demande une explication.`;
}
// Un papier de laboratoire : chaque valeur comparée aux valeurs normales ÉCRITES sur la même ligne, par le code (un petit cerveau se trompe
// de sens). → [{ nom, valeur, etat: 'normale' | 'au-dessus' | 'en dessous', repere }]
export function valeursDe(texte) {
  const N = '\\d+(?:[ \\u00a0\\u202f]\\d{3})*(?:[.,]\\d+)?', n = x => Number(x.replace(/[ \u00a0\u202f]/g, '').replace(',', '.')), out = [];
  const re = new RegExp(`^\\s*(?:[^|\\n:\\d]{1,30}:\\s*(?=\\p{L}))?(\\p{L}[^|\\n:\\d]{1,40}?(?:\\([^)|\\n]{1,30}\\))?)\\s*[|:]?\\s*(${N})\\s*\\|?\\s*([^|(\\n\\d]{0,12}(?:mm3|mm³|10\\^\\d)?[^|(\\n\\d]{0,4}?)[|(\\s]*(?:(?:normale?s?(?: \\p{L}{3,15})?|valeurs? (?:habituelles?|usuelles?|attendues?|normales?|de r[ée]f[ée]rence)|réf[^\\d|]{0,12}|N)\\s*:?\\s*)?((?:moins de|inf[ée]rieure?s? à|<)\\s*(${N})|(?:plus de|supérieure? à|>)\\s*(${N})|(${N})\\s*(?:à|-|–)\\s*(${N}))`, 'iu');
  for (const l of String(texte).split('\n')) {
    if (l.length > 200) continue; const m = re.exec(l); if (!m) continue;
    const v = n(m[2]), bas = m[6] ? n(m[6]) : m[7] ? n(m[7]) : -Infinity, haut = m[5] ? n(m[5]) : m[8] ? n(m[8]) : Infinity; if (bas > haut) continue;
    out.push({ nom: m[1].trim(), valeur: `${m[2]} ${m[3].trim()}`.trim(), etat: v < bas ? 'en dessous' : v > haut ? 'au-dessus' : 'normale', repere: m[4].trim() });
  }
  return out;
}
const enMots = x => `${x.nom} : ${x.valeur}, ${x.etat === 'normale' ? 'dans les valeurs normales' : `${x.etat} des valeurs normales`} (${x.repere})`;
// Ce que le code a vérifié lui-même, donné au cerveau comme sûr et montré à la fin.
export function controles(texte, sorte) {
  if (sorte === 'un bulletin d’analyses de santé') return valeursDe(texte).map(enMots);
  const c = verifierComptes(texte, sorte); return c ? [c] : [];
}
// La fiche en texte. serree : sans les listes longues (en tête d'une explication qui les donnera).
export function texteFiche({ sorte, champs }, { serree = false, lieux = true } = {}) {
  const l = champs.filter(c => !serree || !c.liste || c.garde), ou = c => lieux && c.lieu ? ` (${c.lieu})` : '';
  return [...(sorte ? [`**Type de document** : ${sorte.replace(/^une? /, '')}`] : []), ...l.map(c => c.liste ? `**${c.nom}**${ou(c)} :\n${c.valeur.map(x => `  - ${x}`).join('\n')}` : `**${c.nom}** : ${c.valeur}${ou(c)}`)].map(x => `- ${x}`).join('\n');
}
