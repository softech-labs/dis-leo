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
  ['un bulletin de paie', /bulletin de (?:paie|paye|salaire)|fiche de paie|net [àa] payer[\s\S]*(?:cotisation|salaire)|salaire (?:de base|brut)[\s\S]*net/],
  ['un bulletin scolaire', /bulletin (?:scolaire|de notes|trimestriel|du \S+ (?:trimestre|semestre))|relev[ée] de notes|moyenne g[ée]n[ée]rale[\s\S]*(?:classe|[ée]l[èe]ve)|(?:classe|[ée]l[èe]ve)[\s\S]*moyenne g[ée]n[ée]rale/],
  ['un bulletin d’analyses de santé', /(?:analyses?|bilan|examens?) (?:m[ée]dicale?s?|biologiques?|sanguine?s?|de sang|de laboratoire)|laboratoire[\s\S]*(?:h[ée]moglobine|glyc[ée]mie|valeurs? (?:de r[ée]f[ée]rence|usuelles?))|bulletin de sant[ée]/],
  ['un bulletin météo', /bulletin m[ée]t[ée]o|pr[ée]visions? m[ée]t[ée]o|m[ée]t[ée]o[\s\S]*(?:averses|temp[ée]rature|vent)/], ['une ordonnance', /(?:^|\n)[^\n]{0,20}ordonnance/],
  ['une facture', TITRE('facture')], ['un devis', TITRE('devis')], ['une quittance', TITRE('quittance')], ['un reçu', TITRE('re[çc]u (?:de|n|pour)')],
  ['un contrat de location', /contrat de (?:location|bail)|(?:^|\n)\s*bail/], ['un contrat de travail', /contrat de travail(?![\s\S]{0,40}attest)/], ['un contrat', /(?:^|\n)[^\n]{0,20}contrat/],
  ['un règlement', /(?:^|\n)[^\n]{0,20}r[èe]glement (?:int[ée]rieur|du|de)/], ['un compte rendu de réunion', /compte[- ]rendu|proc[èe]s[- ]verbal|(?:^|\n)r[ée]union du/],
  ['un relevé de compte', /relev[ée] (?:de compte|bancaire)/],
];
export const sorteDe = texte => { const t = String(texte || '').slice(0, 6000).toLowerCase().replace(/’/g, '\''), tete = t.slice(0, 500); return (SORTES.find(([, r]) => r.test(tete)) || SORTES.find(([, r]) => r.test(t)) || [null])[0]; };

// ---------- Ce qui est écrit dedans ----------
const MOT = "\\p{Lu}[\\p{L}’'.-]*", NOM = `${MOT}(?:[ \\n](?:(?:de|du|des|la|le|ép\\.|épouse|née?)[ ])?${MOT}){0,4}`, CIVIL = '(?:Monsieur|Madame|Mademoiselle|Mme|Mlle|Mr?\\.?|Dr\\.?|Docteur|Pr\\.?)';
const MOIS = '(?:janvier|février|fevrier|mars|avril|mai|juin|juillet|août|aout|septembre|octobre|novembre|décembre|decembre)', DATE = `(?:\\d{1,2}(?:er)?\\s+${MOIS}\\s+\\d{4}|\\d{1,2}[/.-]\\d{1,2}[/.-]\\d{2,4})`;
const ARGENT = /(?<![\d,.])\d{1,3}(?:[ \u00a0\u202f.]\d{3})*(?:,\d{1,2})?\s?(?:F\s?CFA|FCFA|XAF|XOF|€|euros?|\$|dollars?|CAD)(?![\p{L}])/iu;
const nomPropre = s => court(s.replace(/\n/g, ' ').replace(/[\s.,]+$/, ''), 80);
// blocs : [{ texte, lieu }] dans l'ordre du document → { sorte, champs: [{ nom, valeur, lieu, liste? }] }
export function ficheDe(blocs) {
  const tout = blocs.map(b => String(b.texte)).join('\n'), debuts = []; let k = 0; for (const b of blocs) { debuts.push([k, b.lieu]); k += String(b.texte).length + 1; }
  const lieu = i => debuts.filter(([d]) => d <= i).at(-1)?.[1] || '', champs = [], vus = new Set();
  const poser = (nom, valeur, i, plus = {}) => { valeur = Array.isArray(valeur) ? valeur : court(valeur); if (!valeur.length || vus.has(nom)) return false; vus.add(nom); champs.push({ nom, valeur, lieu: lieu(i), ...plus }); return true; };
  const chercher = r => r.exec(tout), sorte = sorteDe(tout);
  const RE = (s, f = 'u') => new RegExp(s.replace(/ /g, '\\s+'), f);
  // Qui : la personne dont parle le papier, puis celle qui signe.
  let m = chercher(RE(`(?:atteste|certifie|d[ée]clare|reconna[iî]t)[^.]{0,60}?(?:que|qu’|qu') ?(${CIVIL} ${NOM})`)) || chercher(RE(`(?:atteste|certifie)[^.]{0,40}?que (${NOM})`)) || chercher(/(?:^|\n)\s*(?:Client|Élève|Eleve|Patiente?|Salariée?|Employée?|Nom(?: et prénoms?)?|Destinataire|Locataire|Bénéficiaire)[ \t]*:[ \t]*([^\n]{3,80})/iu);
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
  const faire = lignes.filter(([x]) => !x.includes('|') && /date limite|à payer (?:avant|le)|avant le \d|au plus tard|[àa] faire|(?:doit|devez|devra|merci de|pri[èe]re de|veuillez) (?!agr[ée]er|trouver|recevoir|accepter|croire)/i.test(x) && x.trim().length > 12).slice(0, 3);
  const sansTete = x => court(x.replace(/^[-•]\s*/, '').replace(/^[àa] faire\s*:\s*/i, ''), 160);
  if (faire.length) poser('À faire', faire.length > 1 ? faire.map(([x]) => sansTete(x)) : sansTete(faire[0][0]), faire[0][1], faire.length > 1 ? { liste: true } : {});
  m = chercher(RE(`Fait à ([\\p{L}' ’-]{2,40}?)[,.]? le (${DATE})`, 'iu')); if (m) poser('Fait', `à ${m[1]}, le ${m[2]}`, m.index);
  m = chercher(RE(`(?:Je )?soussignée?,? ((?:${CIVIL} )?${NOM})(?:, ([^,.;]{3,90}))?`, 'u')); if (m) poser('Signé par', `${nomPropre(m[1])}${m[2] ? `, ${court(m[2], 90)}` : ''}`, m.index);
  if (sorte === 'un bulletin d’analyses de santé') { const v = valeursDe(tout), hors = v.filter(x => x.etat !== 'normale'); if (v.length > 1) poser('Hors des valeurs normales', hors.length ? hors.map(enMots) : 'aucune', 0, hors.length ? { liste: true, garde: true } : {}); }
  // Le plus important de ce papier-là passe devant tout le reste : la moyenne d'un bulletin, la décision d'une réunion.
  const premier = (nom, r, dire) => { const x = chercher(r); if (!x || !poser(nom, dire(x), x.index)) return; champs.unshift(champs.pop()); };
  if (sorte === 'un bulletin scolaire') premier('Moyenne générale', /moyenne g[ée]n[ée]rale[^\n\d]{0,25}(\d{1,2}(?:[.,]\d{1,2})?(?:\s*\/\s*\d{2,3})?)/iu, x => { const c = /moyenne (?:de (?:la )?)?classe[^\n\d]{0,20}(\d{1,2}(?:[.,]\d{1,2})?(?:\s*\/\s*\d{2,3})?)/iu.exec(tout); return `${x[1]}${c ? ` (classe : ${c[1]})` : ''}`; });
  if (sorte === 'un compte rendu de réunion') premier('Décision', /(?:^|\n)[ \t]*(?:[-•*–][ \t]*)?((?:d[ée]cisions?|r[ée]solutions?|vot[ée]e?)[ \t]*(?:n° ?\d+[ \t]*)?:[^\n]{8,240}|[^\n]{0,120}(?:(?:a|ont) (?:[ée]t[ée] )?(?:d[ée]cid[ée]|vot[ée]|adopt[ée])|il est (?:d[ée]cid[ée]|convenu))[^\n]{4,160})/iu, x => x[1].replace(/^(?:d[ée]cisions?|r[ée]solutions?|vot[ée]e?)[ \t]*(?:n° ?\d+[ \t]*)?:[ \t]*/iu, ''));
  return { sorte, champs };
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
  const re = new RegExp(`^\\s*(\\p{L}[^|\\n:\\d]{1,40}?)\\s*[|:]?\\s*(${N})\\s*([^|\\n\\d]{0,12}(?:mm3|mm³|10\\^\\d)?[^|\\n\\d]{0,4}?)\\s*[|(]*\\s*(?:(?:normale?s?|réf[^\\d|]{0,12}|N)\\s*:?\\s*)?((?:moins de|inférieure? à|<)\\s*(${N})|(?:plus de|supérieure? à|>)\\s*(${N})|(${N})\\s*(?:à|-|–)\\s*(${N}))`, 'iu');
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
