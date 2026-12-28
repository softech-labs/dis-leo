// La phrase comme on la dit. Une voix lit mal « 1980 », « 2,50 € » ou « CO2 » : ici, tout nombre devient des mots.
// - enLettres('1980')  : « mille neuf cent quatre-vingts » (feminin : « vingt et une »).
// - ordinal(21)        : « vingt et unième ».
// - pourLire(texte)    : la phrase entière, sans aucun chiffre, prête pour la voix. L'écran, lui, garde les chiffres.
// Écrit pour Dis Léo, sans dépendance. Orthographe d'usage : quatre-vingts / quatre-vingt-un, deux cents / deux cent trois, mille invariable.

// ---------- Les nombres entiers ----------
const PETITS = 'zéro un deux trois quatre cinq six sept huit neuf dix onze douze treize quatorze quinze seize dix-sept dix-huit dix-neuf'.split(' ');
const DIZAINES = ['', '', 'vingt', 'trente', 'quarante', 'cinquante', 'soixante', 'soixante', 'quatre-vingt', 'quatre-vingt'];
// De 0 à 999. fini : rien ne suit (ou un nom comme « millions ») : « cent » et « vingt » prennent alors leur s.
function trois(n, fini) {
  const c = Math.floor(n / 100), r = n % 100, mots = [];
  if (c) mots.push(c > 1 ? `${PETITS[c]} cent${!r && fini ? 's' : ''}` : 'cent');
  if (r && r < 20) mots.push(PETITS[r]);
  else if (r) {
    const d = Math.floor(r / 10), u = d === 7 || d === 9 ? r % 10 + 10 : r % 10;
    mots.push(!u ? DIZAINES[d] + (d === 8 && fini ? 's' : '') : (u === 1 || u === 11) && d < 8 ? `${DIZAINES[d]} et ${PETITS[u]}` : `${DIZAINES[d]}-${PETITS[u]}`);
  }
  return mots.join(' ');
}
const GRANDS = [[1e12, 'billion'], [1e9, 'milliard'], [1e6, 'million']];
const unParUn = s => [...s].map(c => PETITS[c]).join(' ');
export function enLettres(chiffres, { feminin = false } = {}) {
  const s = String(chiffres); if (!/^\d+$/.test(s)) return s;
  const zeros = s.length > 1 ? /^0*/.exec(s)[0].length : 0; // « 06 », « 007 » : les zéros se disent
  if (zeros) return zeros === s.length ? unParUn(s) : `${unParUn('0'.repeat(zeros))} ${enLettres(s.slice(zeros), { feminin })}`;
  if (s.length > 15) return unParUn(s); // un numéro, pas une quantité
  let n = Number(s); if (!n) return 'zéro';
  const mots = [];
  for (const [v, nom] of GRANDS) { const q = Math.floor(n / v); if (q) mots.push(`${trois(q, true)} ${nom}${q > 1 ? 's' : ''}`); n %= v; }
  const m = Math.floor(n / 1000); if (m) mots.push(m > 1 ? `${trois(m, false)} mille` : 'mille');
  if (n % 1000) mots.push(trois(n % 1000, true));
  return mots.join(' ').replace(/un$/, feminin ? 'une' : 'un');
}
// « 3,14 » → trois virgule quatorze ; « 0,05 » → zéro virgule zéro cinq ; au-delà de trois chiffres, un par un.
function decimal(entier, suite, mot = 'virgule') { const utile = suite.replace(/^0+/, ''); return `${enLettres(entier)} ${mot} ${utile.length > 3 ? unParUn(suite) : enLettres(suite)}`; }
export function ordinal(n, { feminin = false, pluriel = false } = {}) {
  const s = pluriel ? 's' : ''; if (Number(n) === 1) return (feminin ? 'première' : 'premier') + s;
  return enLettres(n).replace(/(vingt|cent|million|milliard|billion)s$/, '$1').replace(/cinq$/, 'cinqu').replace(/neuf$/, 'neuv').replace(/e$/, '') + 'ième' + s;
}
const VALEURS = { I: 1, V: 5, X: 10, L: 50, C: 100 };
export function romain(r) {
  let n = 0; for (let i = 0; i < r.length; i++) n += VALEURS[r[i]] < (VALEURS[r[i + 1]] || 0) ? -VALEURS[r[i]] : VALEURS[r[i]];
  const refait = [[100, 'C'], [90, 'XC'], [50, 'L'], [40, 'XL'], [10, 'X'], [9, 'IX'], [5, 'V'], [4, 'IV'], [1, 'I']].reduce(([x, t], [v, l]) => { while (x >= v) { x -= v; t += l; } return [x, t]; }, [n, ''])[1];
  return refait === r ? n : 0; // « IIX » n'est pas un nombre
}

// ---------- « un » ou « une » ? Seulement utile devant 1, 21, 31, 101… ----------
const FEMININS = new RegExp(`^(?:${('heure minute seconde milliseconde tonne livre calorie kilocalorie once année journée semaine nuit fois personne femme fille mère sœur famille équipe école classe ville maison rue route porte table chaise chambre page ligne phrase question réponse étape scène image vidéo photo '
  + 'histoire voix vie chose idée règle raison planète étoile lune terre mer île langue lettre note main dent jambe tête oreille plante fleur feuille graine pomme banane orange tasse cuillère bouteille boîte voiture entreprise banque bourse carte clé clef vache poule chèvre abeille mouche piqûre '
  + 'protéine molécule cellule particule onde couche couleur forme force masse vitesse centrale éolienne pièce machine tâche liste offre arme guerre bataille loi reine goutte dose part minorité moyenne douzaine dizaine centaine zone espèce source preuve cause tentative méthode étude technique application appli '
  + 'marque recette tranche goutte larme flamme lampe pile grande petite nouvelle première dernière belle bonne vieille longue seule grosse certaine bactérie bougie copie').split(' ').join('|')})s?$`, 'iu');
const FIN_FEMININE = /(?:[ts]ion|xion|[^aeiou]té|ité|ette|ance|ence|elle|esse|euse|trice|ade|ure|ée|gie|phie|rie|nie|mie)s?$/iu;
const MASCULINS = /^(?:été|côté|comité|invité|malade|camarade|traité|député|pâté|arrêté|comté|silence|grade|stade|musée|lycée|trophée|incendie|génie|squelette|murmure|mercure|bastion|gestionnaire)s?$/iu;
const estFeminin = mot => !!mot && !MASCULINS.test(mot) && (FEMININS.test(mot) || FIN_FEMININE.test(mot));

// ---------- Les unités ----------
const UNITES = { 'km/h': 'kilomètres heure', 'm/s': 'mètres par seconde', 'km²': 'kilomètres carrés', 'm²': 'mètres carrés', 'cm²': 'centimètres carrés', 'km³': 'kilomètres cubes', 'm³': 'mètres cubes', 'cm³': 'centimètres cubes', km: 'kilomètres', m: 'mètres', cm: 'centimètres', mm: 'millimètres', µm: 'micromètres', μm: 'micromètres', nm: 'nanomètres', ha: 'hectares',
  t: 'tonnes', kg: 'kilos', g: 'grammes', mg: 'milligrammes', µg: 'microgrammes', μg: 'microgrammes', L: 'litres', l: 'litres', cl: 'centilitres', cL: 'centilitres', ml: 'millilitres', mL: 'millilitres', min: 'minutes', mn: 'minutes', s: 'secondes', ms: 'millisecondes', '°C': 'degrés', '°F': 'degrés Fahrenheit', '°': 'degrés',
  kWh: 'kilowattheures', MWh: 'mégawattheures', GWh: 'gigawattheures', TWh: 'térawattheures', Wh: 'wattheures', GW: 'gigawatts', MW: 'mégawatts', kW: 'kilowatts', W: 'watts', V: 'volts', kcal: 'kilocalories', kJ: 'kilojoules', Hz: 'hertz', kHz: 'kilohertz', MHz: 'mégahertz', GHz: 'gigahertz', dB: 'décibels',
  Go: 'gigaoctets', Mo: 'mégaoctets', To: 'téraoctets', Ko: 'kilooctets', ko: 'kilooctets', '€': 'euros', $: 'dollars', '£': 'livres', FCFA: 'francs C F A', XAF: 'francs C F A', XOF: 'francs C F A', EUR: 'euros', USD: 'dollars', '%': 'pour cent', '‰': 'pour mille' };
const cles = o => Object.keys(o).sort((a, b) => b.length - a.length).map(k => k.replace(/[$/]/g, '\\$&')).join('|');
const UNITE = new RegExp(`(\\d)\\s?(${cles(UNITES)})(?![\\p{L}\\d²³])`, 'gu');
const MOTS_UNITES = [...new Set(Object.values(UNITES))].filter(u => !/^pour|hertz/.test(u)).sort((a, b) => b.length - a.length).join('|');
const SINGULIER = new RegExp(`(?<![\\d,.])([01](?:,\\d+)?) (${MOTS_UNITES}|millions|milliards|heures)(?!\\p{L})`, 'gu');
const PAR = { kg: 'kilo', g: 'gramme', L: 'litre', l: 'litre', h: 'heure', min: 'minute', s: 'seconde', j: 'jour', 'm²': 'mètre carré', 'm³': 'mètre cube', km: 'kilomètre', m: 'mètre', kWh: 'kilowattheure' };
const PAR_UNITE = new RegExp(`(?<=(?:${MOTS_UNITES}))\\/(?:(${cles(PAR)})(?![\\p{L}\\d])|(?=\\p{L}))`, 'gu');
const SOMME = '(\\d+)(?:,(\\d{1,2}))? (euros|dollars|livres)(?!\\p{L})', MONNAIE = new RegExp(`(?<![\\d,.])${SOMME}`, 'gu');
const argent = s => (s === '€' ? 'd’euros' : `de ${UNITES[s]}`);

// ---------- Les sigles, les mois, les fractions ----------
const SIGLES = /(?<![\p{L}\d])(IA|PC|UE|USA|ADN|ARN|GPS|TV|SMS|OMS|ONG|PIB|QR|QI|URL|USB|PDF|GPT|VIH|IRM|PCR|TGV|CPU|GPU|CFA|CO|PM|MP|CM|CE|TP|TD)(?![\p{L}])/gu, SIGLE_SEUL = new Set(['CO', 'PM', 'MP', 'CM', 'CE', 'TP', 'TD']); // ceux-là seulement collés à un chiffre : « CO2 », « MP3 »
const MOIS = 'janvier février mars avril mai juin juillet août septembre octobre novembre décembre'.split(' ');
const jour = (j, m, a) => (j >= 1 && j <= 31 && m >= 1 && m <= 12 ? `${Number(j)} ${MOIS[m - 1]}${a ? ` ${a}` : ''}` : null);
const PARTS = { 2: 'demi', 3: 'tiers', 4: 'quart' };
function fraction(tout, a, b, suite, mot) {
  const n = Number(a), d = Number(b);
  if (a.length === 4 && b.length === 4) return `${a} à ${b}${suite}`; // 2023/2024
  if (n === 50 && d === 50) return `50 50${suite}`;
  const partie = /^\s(?:de|du|des|d[’'])/.test(suite + (mot || ''));
  if (n === 1 && d === 2) return partie ? `la moitié${suite}${mot}` : mot && !/^(?:et|ou|à|en|pour|est|sur)$/.test(mot) ? `${estFeminin(mot) ? 'une' : 'un'} demi-${mot}` : `un demi${suite}${mot || ''}`;
  if (n > 0 && n < d && (PARTS[d] || partie && d <= 10)) { const p = PARTS[d] || ordinal(d); return `${n} ${p}${n > 1 && !p.endsWith('s') ? 's' : ''}${suite}${mot || ''}`; }
  return `${a} sur ${b}${suite}${mot || ''}`;
}
const EXPOSANTS = '⁰¹²³⁴⁵⁶⁷⁸⁹', INDICES = '₀₁₂₃₄₅₆₇₈₉';
const ROIS = 'Louis|Henri|Napoléon|François|Charles|Philippe|Jean|Jean-Paul|Paul|Benoît|Pie|Léon|Élisabeth|Elizabeth|Guillaume|Georges?|Ramsès|Nicolas|Alexandre|Mohammed|Hassan|Édouard|Frédéric|Catherine|Grégoire|Richard|Ptolémée|Amenhotep|Thoutmôsis';
const NUMEROTES = '[Cc]hapitre|[Tt]ome|[Pp]artie|[Aa]cte|[Tt]itre|[Pp]hase|[Tt]ype|[Nn]iveau|[Vv]olume|[Ss]tade|[Gg]roupe|[Aa]nnexe';

// Le dernier passage : plus aucun chiffre ne reste.
function chiffresEnMots(t) {
  return t
    .replace(/(\p{L})-(?=\d)/gu, '$1 ').replace(/(\p{L})(?=\d)/gu, '$1 ').replace(/(\d)(?=\p{L})/gu, '$1 ') // Covid-19, H2O, 5G
    .replace(/\d+(?:,\d+){2,}/g, m => m.replace(/,/g, ', ')) // 1,2,3 : une liste
    .replace(/\d+(?:\.\d+){1,}/g, m => (/^\d+\.\d+$/.test(m) ? decimal(...m.split('.'), 'point') : m.split('.').map(x => enLettres(x)).join(' point ')))
    .replace(/(\d+)(?:,(\d+))?(?:( )([\p{L}’']+))?/gu, (_, n, d, espace = '', mot = '') => {
      if (d) return decimal(n, d) + espace + mot;
      const rond = /^[1-9]\d*0{6}$/.test(n) && /[sx]$/.test(mot) && !/^(?:dans|sous|sans|plus|puis|depuis|mais|alors|après|vers|très|pas)$/.test(mot);
      return enLettres(n, { feminin: estFeminin(mot) }) + (rond ? /^[aeiouyéèêàâîôœh]/i.test(mot) ? ' d’' : ' de ' : espace) + mot;
    })
    .replace(/(\p{L})(?=[$€£%‰])/gu, '$1 ');
}

export function pourLire(texte) {
  const t = String(texte ?? '').normalize('NFC').slice(0, 600)
    .replace(/https?:\/\/\S+/g, ' ').replace(/[\p{Extended_Pictographic}\p{Regional_Indicator}\u{1F3FB}-\u{1F3FF}\uFE0F\u200D\u20E3]/gu, ' ').replace(/[\s\u00a0\u2009\u202f\u0000-\u001f\u007f]+/g, ' ')
    .replace(/[₀-₉]/g, c => INDICES.indexOf(c)).replace(/(\d?)([½⅓⅔¼¾])/g, (_, n, f) => `${n}${n && ' '}${{ '½': '1/2', '⅓': '1/3', '⅔': '2/3', '¼': '1/4', '¾': '3/4' }[f]}`)
    // Les numéros de téléphone : groupe par groupe, jamais « deux cent trente-sept milliards ».
    .replace(/\+\d{1,3}(?:[ .]?\d{1,3}){3,}(?!\d)/g, m => 'plus ' + m.slice(1).replace(/[ .]/g, ', '))
    .replace(/(?<![\d,.])\d{1,2}(?: \d{2}){4}(?! ?\d)/g, m => m.replace(/ /g, ', '))
    .replace(/(?<![\d,.])[1-9]\d{0,2}(?: \d{3})+(?![\d])/g, n => n.replace(/ /g, '')) // 1 500 → 1500
    .replace(/(?<![\d,.])[1-9]\d{0,2}(?:(?:\.\d{3}){2,}(?![\d.])|\.\d{3}(?= ?[€$£]))/g, n => n.replace(/\./g, '')) // 1.500.000
    // Les dates
    .replace(/(?<![\d/-])(\d{4})-(\d{2})-(\d{2})(?![\d-])/g, (m, a, mo, j) => jour(j, mo, a) || m).replace(/(?<![\d/])(\d{1,2})([/.])(\d{1,2})\2(\d{4}|\d{2})(?![\d/])/g, (m, j, _, mo, a) => jour(j, mo, a.length === 2 ? `20${a}` : a) || m)
    .replace(/(?<=(?:^|[^\p{L}])(?:[Ll]e|[Dd]u|[Aa]u) )(\d{1,2})\/(\d{1,2})(?![\d/]| d(?:es?|u|[’']))/gu, (m, j, mo) => jour(j, mo) || m).replace(new RegExp(`(?<![\\d,.])0?1 (?=(?:${MOIS.join('|')})(?!\\p{L}))`, 'gu'), 'premier ')
    // Moins, à, fois
    .replace(/(\d) ?[-−–] ?(\d+(?:,\d+)?)(?= ?=)/g, '$1 moins $2').replace(/(^|[\s(«])[-−](?=\d)/g, '$1moins ').replace(/(\d) ?h ?(\d{2})? ?[-–] ?(?=\d{1,2} ?h)/g, (_, n, m) => `${n} h${m ? ` ${m}` : ''} à `)
    .replace(/(?<![\d-])(\d+)\s?[-–]\s?(\d+)(?![\d-])/g, '$1 à $2').replace(/(\d) ?[x×] ?(?=\d)/g, '$1 fois ').replace(/ ?[×] ?(?=\d)/g, ' fois ').replace(/± ?(?=\d)/g, 'plus ou moins ').replace(/[≈~] ?(?=\d)/g, 'environ ').replace(/≥ ?(?=\d)/g, 'au moins ').replace(/≤ ?(?=\d)/g, 'au plus ')
    // L'argent et les unités
    .replace(/(?<!\d ?)([$€£]) ?(\d+(?:,\d+)?)/g, '$2 $1').replace(/(\d+)(?:,(\d{1,3}))? ?k ?([€$£])/g, (_, n, d = '', s) => `${Number(n + d.padEnd(3, '0'))} ${s}`)
    .replace(/(\d)\s?(Mds?|M)\s?([€$£])/g, (_, n, m, s) => `${n} ${m === 'M' ? 'millions' : 'milliards'} ${argent(s)}`).replace(/(millions?|milliards?)\s(?:de\s)?([€$£])/g, (_, m, s) => `${m} ${argent(s)}`)
    .replace(UNITE, (_, n, u) => `${n} ${UNITES[u]}`).replace(PAR_UNITE, (_, u) => ` par ${u ? PAR[u] : ''}`)
    .replace(MONNAIE, (m, n, c, s) => { if (!c) return m; const x = Number(c.padEnd(2, '0')); return !x ? `${n} ${s}` : Number(n) ? `${n} ${s} ${x}` : `${x} ${s === 'euros' ? 'centimes' : s === 'dollars' ? 'cents' : 'pence'}`; })
    // L'heure
    .replace(/(?<![\d:])([01]?\d|2[0-3]):([0-5]\d)(?![\d:])/g, '$1 h $2').replace(/(\d)\s?h\s?(\d{2})(?!\d)/g, '$1 heures $2').replace(/(\d)\s?h(?![\p{L}\d])/gu, '$1 heures').replace(/(heures) 0(\d)(?!\d)/g, (_, h, m) => (m === '0' ? h : `${h} ${m}`)).replace(/(?<!\d)0(\d) heures/g, '$1 heures')
    .replace(SINGULIER, (_, n, u) => `${n} ${u === 'francs C F A' ? 'franc C F A' : u.replace(/s(?=$| )/g, '')}`)
    .replace(/heures?\/(?=\d)/g, 'heures sur ').replace(/(\d)\s?j\/(?=\d)/g, '$1 jours sur ')
    // Les fractions et les puissances
    .replace(/(\d) 1\/2(?![\d/])/g, '$1 et demi').replace(/(?<![\d/,])(\d+)\/(\d+)(?![\d/])(?:(\s)([\p{L}’']+))?/gu, (m, a, b, espace = '', mot = '') => fraction(m, a, b, espace, mot)).replace(/(?<=(?:^|\s)[Ll]e )1 (?=(?:quart|tiers)(?!\p{L}))/gu, '').replace(/(\p{L})\/(?=\p{L})/gu, '$1 ')
    .replace(/(\d|(?<!\p{L})\p{L})([²³])/gu, (_, x, e) => `${x} au ${e === '²' ? 'carré' : 'cube'}`).replace(/(\d)([⁰¹²³⁴-⁹]+)/g, (_, x, e) => `${x} puissance ${[...e].map(c => EXPOSANTS.indexOf(c)).join('')}`).replace(/(\d)\^(?=\d)/g, '$1 puissance ').replace(/[⁰¹²³⁴-⁹]+/g, '')
    // Premier, deuxième, siècles et rois
    .replace(/(?<!\p{L})n[°º]\s?(?=\d)/giu, 'numéro ').replace(/(?<!\p{L})p\. ?(?=\d)/gu, 'page ')
    .replace(/(?<![\d,.])2n(d|de)(s?)(?!\p{L})/gu, (_, e, s) => `second${e === 'de' ? 'e' : ''}${s}`).replace(/(?<![\d,.])1(?:er|ᵉʳ)(s?)(?!\p{L})/gu, 'premier$1').replace(/(?<![\d,.])1[èe]?re(s?)(?!\p{L})/gu, 'première$1')
    .replace(/(?<![\d,.])(\d+)(?:ièmes?|[èe]mes?|es?|ᵉ)(?!\p{L})/gu, (m, n) => ordinal(n, { pluriel: m.endsWith('s') }))
    .replace(/(?<![\p{L}\d])([IVX]+)(?:ième|[èe]me|er|re|e|è|ᵉ)(?!\p{L})/gu, (m, r) => { const n = romain(r); return n ? ordinal(n, { feminin: /re$/.test(m) }) : m; })
    .replace(new RegExp(`(?<!\\p{L})(${ROIS}|${NUMEROTES}) ([IVX]+)(?![\\p{L}\\d])`, 'gu'), (m, nom, r) => (romain(r) ? `${nom} ${romain(r)}` : m))
    .replace(/(?<!\p{L})M\. (?=\p{Lu})/gu, 'monsieur ').replace(/(?<!\p{L})Mme (?=\p{Lu})/gu, 'madame ').replace(/(?<!\p{L})Dr (?=\p{Lu})/gu, 'docteur ')
    .replace(SIGLES, (s, _, i, tout) => (SIGLE_SEUL.has(s) && !/\d/.test(tout[i + s.length] || '') ? s : [...s].join(' ')))
    .replace(/ ?& ?/g, ' et ').replace(/ ?\+ ?(?=\d)/g, ' plus ').replace(/ ?= ?/g, ' égale ').replace(/ ?[→()[\]{}|] ?/g, ', ').replace(/[«»“”"*_#`<>~^\\]/g, ' ');
  const dit = chiffresEnMots(t).replace(/\s+/g, ' ').replace(/(?: ?, ?)+(?=[.!?…;:,]|$)/g, '').replace(/ ([,.…])/g, '$1').replace(/^[\s,;:.]+/, '').trim();
  return dit.length > 900 ? dit.slice(0, 900).replace(/\s\S*$/, '') : dit;
}
