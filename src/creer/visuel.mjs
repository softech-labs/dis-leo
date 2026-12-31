// Une affiche, un logo ou un dessin simple, fabriqués ici, sur le PC : du texte, des formes et les dessins libres de Léo (Fluent Emoji, MIT).
// Rien n'est généré par une IA et rien ne part sur internet. La « fiche » (visuel) dit ce qui est dessiné ; la page se refait à partir d'elle.
import { trouver } from '../animation/lexique.mjs';
import { traitsDe as paths } from '../animation/atelier.mjs';
import { lireCouleur, teinte } from './demande.mjs';

const VERT = '#2f7d4f', ENCRE = '#171a19', PAPIER = '#ffffff';
const h = t => String(t ?? '').replace(/[&<>"']/g, c => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[c]));
const plat = t => String(t ?? '').normalize('NFD').replace(/[\u0300-\u036f]/g, '').replace(/[’`´]/g, "'").toLowerCase();
const maj = t => t && t[0].toUpperCase() + t.slice(1);
const dessin = (nom, x, y, taille, extra = '') => { const p = paths(nom); return p ? `<g transform="translate(${x} ${y}) scale(${(taille / 32).toFixed(3)})${extra}">${p.map(([c, d, o, eo]) => `<path fill="${h(c)}" d="${h(d)}"${o != null && o < 1 ? ` opacity="${o}"` : ''}${eo ? ' fill-rule="evenodd"' : ''}/>`).join('')}</g>` : ''; };

// Les mots d'une affiche ou d'un logo que le lexique des explications n'a pas (un métier, une fête, un style de musique).
const METIERS = Object.entries({
  scissors: 'coiff[a-z]*|barb(?:ier|er)s?|salon de beaute', 'nail-polish': 'ongles?|manucure|estheti[a-z]*', 'birthday-cake': 'anniv[a-z]*|patiss[a-z]*|gateaux?', bread: 'boulang[a-z]*',
  microphone: 'concerts?|karaoke|chorale|spectacle|slam', 'musical-notes': 'musi[a-z]*|jazz|dj', 'party-popper': 'soirees?|fetes?|kermesse|bal|inauguration|ouverture', 'soccer-ball': 'foot[a-z]*|tournoi', basketball: 'basket[a-z]*',
  laptop: '[a-z]*tech|labs?|informatique|logiciels?|digital|numerique|web|software|startup|developpeur', 'shopping-bags': 'boutique|vetements?|mode|pret-a-porter|soldes?|vide-?grenier', camera: 'photo[a-z]*', 'graduation-cap': 'diplome|formations?|ecole|cours|remise des diplomes',
  'hot-beverage': 'cafe|salon de the', pizza: 'pizz[a-z]*', hamburger: 'burgers?|fast.?food|snack', 'fork-and-knife-with-plate': 'restau[a-z]*|cuisine|traiteur|repas|diner|buffet', wrench: 'garage|mecan[a-z]*|plomb[a-z]*|bricol[a-z]*|reparation', broom: 'menage|nettoyage', seedling: 'jardin[a-z]*|bio|plantes?|agri[a-z]*|ferme', books: 'livres?|librairie|lecture|bibliotheque',
}).map(([d, re]) => [d, new RegExp(`(?<![a-z])(?:${re})(?![a-z])`)]);
export const dessinPour = sujet => { const t = plat(sujet); for (const [d, re] of METIERS) if (re.test(t) && paths(d)) return d; try { return trouver(sujet).find(x => paths(x.dessin))?.dessin || null; } catch { return null; } };

const lum = hex => { const n = parseInt(hex.slice(1), 16), f = v => { v /= 255; return v <= 0.03928 ? v / 12.92 : ((v + 0.055) / 1.055) ** 2.4; }; return 0.2126 * f(n >> 16 & 255) + 0.7152 * f(n >> 8 & 255) + 0.0722 * f(n & 255); };
const contraste = (a, b) => { const x = lum(a), y = lum(b); return (Math.max(x, y) + 0.05) / (Math.min(x, y) + 0.05); };
const lisible = fond => (contraste(fond, PAPIER) >= 4.5 || contraste(fond, PAPIER) > contraste(fond, ENCRE) ? PAPIER : ENCRE);

// Un texte en plusieurs lignes, à la plus grande taille qui tient (largeur d'une lettre estimée : 0,58 de la taille).
function lignes(texte, large, max, min, nbMax) {
  const mots = String(texte).split(/\s+/).filter(Boolean);
  for (let t = max; ; t -= 4) {
    const place = Math.floor(large / (t * 0.58)), l = ['']; for (const m of mots) { if (l.at(-1) && (l.at(-1) + ' ' + m).length > place) l.push(m); else l[l.length - 1] = (l.at(-1) + ' ' + m).trim(); }
    if (l.length <= nbMax && l.every(x => x.length <= place) || t <= min) return { l: l.slice(0, nbMax), t };
  }
}
const FORMATS = { affiche: [1080, 1440], banniere: [1600, 600], carte: [1050, 640] };
const formatDe = mot => (/banni|bandeau/.test(plat(mot)) ? 'banniere' : /visite/.test(plat(mot)) ? 'carte' : 'affiche');
const T = 'font-family="Archivo,\'Segoe UI\',Arial,sans-serif"';

// ---------- Lire ce qui est écrit dans la demande ----------
const RE_CHAMP = { titre: /(?:titre|nom|texte)/, date: /(?:date|quand|jour)/, heure: /heures?|horaires?/, lieu: /(?:lieu|adresse|ou|endroit)/, tel: /(?:telephone|tel|numero|whatsapp|contact)/, prix: /(?:prix|tarif|entree)/, slogan: /(?:slogan|phrase|sous[- ]titre)/ };
export function lireChamps(texte) {
  const r = {};
  if (/\?\s*$/.test(texte)) return r;
  for (const bout of String(texte).split(/\s*(?:[;\n]|,(?=\s*[\p{L} -]{2,16}\s*:)|\s(?=(?:titre|nom|date|heure|lieu|adresse|t[ée]l[ée]phone|t[ée]l|whatsapp|prix|tarif|slogan)\s*:))\s*/iu)) { const m = /^\s*(?:et |mets |ajoute |le |la |l['’]|mon |ma )*([\p{L} -]{2,16})\s*:\s*(.{1,120})$/iu.exec(bout); if (!m) continue; const k = Object.entries(RE_CHAMP).find(([, re]) => new RegExp(`^(?:${re.source})$`).test(plat(m[1]).trim())); if (k) r[k[0]] = m[2].trim(); }
  return r;
}
const RE_COUL = /[ ,]*(?:(?:avec (?:un |le |du )?(?:fond|couleurs?)|sur (?:un )?fond|(?:le |un )?fond|en|de couleur|couleur)(?: en| de)? )(?:rouges?|bordeaux|roses?|oranges?|jaunes?|dor[ée]e?s?|or|beiges?|marrons?|verte?s?|turquoises?|bleue?s?|marine|violet(?:te)?s?|mauves?|grise?s?|noire?s?|blanc(?:he)?s?)(?: (?:clair|fonc[ée]|vif))?/gi;
const DATE = /(?:^|\s)((?:(?:le|du|ce)\s+)?(?:(?:samedi|dimanche|lundi|mardi|mercredi|jeudi|vendredi)(?:\s+\d{1,2}(?:er)?(?:\s+(?!à|a |au|de|dès)\p{L}+)?)?|(?<=(?:le|du|ce)\s+)\d{1,2}(?:er)?(?:\s+(?!à|a |au|de|dès)\p{L}+|\/\d{1,2})?)(?:\s+20\d\d)?(?:\s+(?:à|a|de|d[èe]s)\s+\d{1,2}\s?h(?:\d\d)?)?)/iu;
/** « le concert du 12 janvier à Douala avec un fond rouge » → la fiche du visuel. */
export function ficheDe({ quoi, sujet = '', mot = '' }) {
  const champs = quoi === 'dessin' ? {} : lireChamps(sujet); if (Object.keys(champs).length) sujet = sujet.slice(0, sujet.search(/(?:^|[\s,;.])(?:le |la |l['’])?(?:titre|nom|texte|date|quand|jour|heures?|horaires?|lieu|adresse|t[ée]l[ée]phone|t[ée]l|num[ée]ro|whatsapp|contact|prix|tarif|entr[ée]e|slogan|phrase)\s*:/i)).replace(/[\s,;.]+(?:avec|et)?\s*$/i, '');
  sujet = sujet.replace(/,?\s*(?:avec|sur|à partir de|de) (?:cette|ma|mes|ces|la|les) (?:photos?|images?|selfies?)|^(?:cette|ma|mes|ces) (?:photos?|images?|selfies?)/i, '').trim();
  const c = lireCouleur(sujet) || (() => { const m = /^(\p{L}+)(?= |$)/u.exec(sujet); return m && teinte(m[1]) ? { hex: teinte(m[1]) } : null; })();
  let s = sujet.replace(RE_COUL, ' ').replace(/^(\p{L}+)(?= |$)/u, m => (teinte(m) ? '' : m)).replace(/\s+/g, ' ').trim().replace(/^(?:de |d'|pour )/i, '');
  const dit = /(?:«\s*|")([^»"]{2,80})(?:\s*»|")/.exec(s)?.[1] || /(?:avec )?(?:[ée]crit|le texte|le titre|marqu[ée]|qui dit)(?: dessus)? ?:? (.{2,80})$/i.exec(s)?.[1];
  if (dit) s = s.replace(/,?\s*(?:avec )?(?:[ée]crit|le texte|le titre|marqu[ée]|qui dit)(?: dessus)?.*$|«[^»]*»|"[^"]*"/i, '').trim();
  const nomme = /(?:^|\s)(?:qui s'appelle|appel[ée]e?|nomm[ée]e?|du nom de) (.{2,60})$/i.exec(s)?.[1];
  const v = { ...champs, quoi, couleur: c?.hex || null, sujet: s, dessin: dessinPour(s), format: quoi === 'affiche' ? formatDe(mot) : quoi };
  if (quoi === 'dessin') return { ...v, titre: maj(s) };
  let base = nomme ? s.slice(0, s.toLowerCase().lastIndexOf(nomme.toLowerCase())).replace(/(?:qui s'appelle|appel[ée]e?|nomm[ée]e?|du nom de)\s*$/i, '').trim() : s;
  const date = DATE.exec(base)?.[1]?.trim(); if (date) { v.date = maj(date.replace(/^(?:du|ce)\s+/i, 'le ')); base = base.replace(DATE, ' ').replace(/\s+/g, ' ').trim().replace(/\s(?:de|du|le|la|à|a|pour|d')$/i, ''); }
  const lieu = /\s(?:à|au|chez) (\p{Lu}[\p{L}' -]{1,40})$/u.exec(base); if (lieu) { v.lieu = lieu[1]; base = base.slice(0, lieu.index); }
  const nu = base.replace(/^(?:(?:mon|ma|mes|notre|nos|le|la|les|un|une)\s+|l')/i, '').trim(), aToi = /^(?:mon|ma|mes|notre|nos)\s/i.test(base);
  v.titre = champs.titre || dit || nomme || maj(nu) || ''; v.devine = !champs.titre && !dit && !nomme && (aToi || !nu); // un mot commun (« Restaurant ») en attendant ton vrai nom
  if (nomme && nu) v.slogan = maj(nu);
  return v;
}
/** « mets le fond en bleu », « le titre : Chez Awa », « adresse : … » sur un visuel déjà fait. null : ce n'est pas pour lui. */
// La phrase ENTIÈRE doit être un réglage du visuel : « mets la réunion en rouge dans mon agenda » ne le touche pas.
const NOMS_COUL = 'rouge|bordeaux|rose|orange|jaune|dor[ée]e?|or|beige|marron|verte?|turquoise|bleue?|marine|violet(?:te)?|mauve|grise?|noire?|blanc(?:he)?';
const REGLE_COULEUR = new RegExp(`^(?:(?:non|finalement|plut[ôo]t|et|ok)[ ,]+)*(?:(?:je (?:le |la )?(?:veux|voudrais|pr[ée]f[èe]re)|mets?|mettre|change[rz]?|passe|fais|essaie)(?:[- ](?:le|la|moi|tout))?\\s*)?(?:(?:une?|le|la|l['’])\\s*)?(?:(?:fond|couleur|affiche|logo|banni[èe]re|carte)(?: du fond| de fond)?\\s*)?(?:(?:en|par|pour|:|de|est|du)\\s*)?(?:(?:une?|le|la|du)\\s+)?(${NOMS_COUL})s?(?: (?:clair|fonc[ée]|vif|plut[ôo]t))?(?: (?:stp|svp|s['’]il te pla[iî]t))?[ .!]*$`, 'iu');
const PAS_UN_NOM = /[?]|^(?:oui|non|ok|okay|d['’]accord|merci|super|g[ée]nial|cool|parfait|top|bien|bof|beau|belle|joli|moche|nul|stop|annule|laisse|rien|aucun|plus tard|apr[èe]s|attends|bonjour|salut|bonsoir|et|mais|pourquoi|comment|combien|quel|quelle|qui|que|quoi|o[ùu]|quand|je|j['’]|tu|t['’]|il|elle|on|nous|vous|c['’]|[çc]a|la m[ée]t[ée]o|la suite|le reste)(?![\p{L}])|(?<![\p{L}])(?:est|sont|trop|pas|mon|ma|mes|moi|me|m['’]|ton|ta|tes|toi|lui|leur|la-moi|le-moi)(?![\p{L}])|^\p{L}+(?:-(?:la|le|les|moi|lui|en|y))(?![\p{L}])/iu;
/** « mets le fond en bleu », « le titre : Chez Awa », « adresse : … » sur un visuel déjà fait. null : ce n'est pas pour lui.
 *  autre(phrase) : vrai si la phrase est une autre demande que Léo connaît (un ordre, un rappel, un moment difficile…). */
export function changer(v, texte, { attendNom = false, autre = () => false } = {}) {
  if (v.quoi === 'dessin') return null; // un autre dessin se redemande en une phrase
  const t = String(texte).trim(), n = { ...v }; if (!t || t.endsWith('?')) return null;
  const c = REGLE_COULEUR.exec(t); if (c) { n.couleur = teinte(plat(c[1]).replace(/^(?:doree?)$/, 'dore').replace(/^(vert|bleu|gris|noir)e$/, '$1').replace(/^violette$/, 'violet').replace(/^blanche$/, 'blanc')) || n.couleur; return n; }
  const champs = lireChamps(t); if (Object.keys(champs).length) { Object.assign(n, champs); if (champs.titre) n.devine = false; return n; }
  const nommer = x => { n.titre = x.replace(/^[«"]\s*|\s*[»"]$|[.!]$/g, ''); if (v.devine && v.titre && !v.slogan) n.slogan = v.titre; n.devine = false; return n; };
  const ti = /^(?:change |mets |met |remplace |[ée]cris )(?:le |comme )?(?:titre|nom|texte) (?:(?:par|en|c['’]est|:) )?(.{2,60})$/i.exec(t); if (ti) return nommer(ti[1]);
  const ap = new RegExp(`^(?:il|elle|[çc]a|on|(?:mon|ma|notre|le|la) (${(v.sujet || '').split(/\s+/).filter(x => /^\p{L}{4,}$/u.test(x)).concat('restaurant', 'boutique', 'entreprise', 'marque', 'magasin').join('|')}))?\\s*(?:s['’ ]appelle|se nomme) (.{2,60})$`, 'iu').exec(t); if (ap) return nommer(ap[2]);
  const nom = t.replace(/^(?:c['’]est|ce sera|mets|[ée]cris|le nom c['’]est) /i, '');
  if (attendNom && nom.length <= 50 && nom.split(/\s+/).length <= 5 && /^[\p{L}\d][\p{L}\d&' .’-]*$/u.test(nom) && !PAS_UN_NOM.test(nom) && !autre(nom)) return nommer(nom);
  return null;
}

// ---------- Dessiner ----------
const lettre = t => ([...t].find(x => /[\p{L}\d]/u.test(x)) || '★').toUpperCase(); // jamais la moitié d'un emoji
function affiche(v) {
  const [L, H] = FORMATS[v.format] || FORMATS.affiche, fond = v.couleur || VERT, enc = lisible(fond), titre = v.titre || 'Ton titre', bas = [[v.date, v.heure].filter(Boolean).join(' · '), v.lieu, v.tel, v.prix].filter(Boolean);
  const e = [`<rect width="${L}" height="${H}" fill="${fond}"/>`];
  if (v.format === 'affiche' || !FORMATS[v.format]) {
    e.push(`<circle cx="${L / 2}" cy="470" r="318" fill="${enc}" opacity=".1"/>`, `<circle cx="${L / 2}" cy="470" r="262" fill="${PAPIER}"/>`, v.dessin ? dessin(v.dessin, L / 2 - 180, 290, 360) : `<text x="${L / 2}" y="570" ${T} font-size="280" font-weight="800" text-anchor="middle" fill="${fond === PAPIER ? ENCRE : fond}">${h(lettre(titre))}</text>`);
    const ti = lignes(titre, L - 160, 132, 56, 3); let y = 880 + ti.t * 0.35; ti.l.forEach((x, i) => { e.push(`<text x="${L / 2}" y="${y}" ${T} font-size="${ti.t}" font-weight="800" text-anchor="middle" fill="${enc}">${h(x)}</text>`); if (i < ti.l.length - 1) y += ti.t * 1.08; });
    if (v.slogan) { const s = lignes(v.slogan, L - 220, 50, 34, 2); for (const x of s.l) { y += s.t * 1.45; e.push(`<text x="${L / 2}" y="${y}" ${T} font-size="${s.t}" text-anchor="middle" fill="${enc}" opacity=".88">${h(x)}</text>`); } }
    if (bas.length) { const by = H - 60 - bas.length * 58; e.push(`<rect x="${L / 2 - 60}" y="${by - 60}" width="120" height="6" rx="3" fill="${enc}"/>`); bas.forEach((x, i) => { const s = lignes(x, L - 160, 44, 26, 1); e.push(`<text x="${L / 2}" y="${by + 14 + i * 58}" ${T} font-size="${s.t}" font-weight="600" text-anchor="middle" fill="${enc}">${h(x)}</text>`); }); }
  } else {
    const r = H * 0.33, cx = H * 0.5; e.push(`<circle cx="${cx}" cy="${H / 2}" r="${r}" fill="${PAPIER}"/>`, v.dessin ? dessin(v.dessin, cx - r * 0.7, H / 2 - r * 0.7, r * 1.4) : `<text x="${cx}" y="${H / 2 + r * 0.42}" ${T} font-size="${r * 1.2}" font-weight="800" text-anchor="middle" fill="${fond === PAPIER ? ENCRE : fond}">${h(lettre(titre))}</text>`);
    const x0 = cx + r + 60, ti = lignes(titre, L - x0 - 60, v.format === 'carte' ? 84 : 120, 40, 2), sous = [v.slogan, ...bas].filter(Boolean).slice(0, 4), t2 = v.format === 'carte' ? 32 : 42; let y = H / 2 - (ti.l.length * ti.t * 1.08 + sous.length * t2 * 1.45) / 2 + ti.t * 0.85;
    for (const x of ti.l) { e.push(`<text x="${x0}" y="${y}" ${T} font-size="${ti.t}" font-weight="800" fill="${enc}">${h(x)}</text>`); y += ti.t * 1.08; } y -= ti.t * 0.35;
    for (const x of sous) { y += t2 * 1.45; const s = lignes(x, L - x0 - 50, t2, 20, 1); e.push(`<text x="${x0}" y="${y}" ${T} font-size="${s.t}" fill="${enc}" opacity=".9">${h(x)}</text>`); }
  }
  return [svg(L, H, e.join(''), titre)];
}
const svg = (L, H, dedans, nom) => ({ L, H, nom, svg: `<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 ${L} ${H}" width="${L}" height="${H}" role="img" aria-label="${h(nom)}">${dedans}</svg>` });

function logos(v) {
  const nom = v.titre || 'Ta marque', c = v.couleur && v.couleur !== PAPIER ? v.couleur : VERT, enc = lisible(c), ini = nom.split(/[\s-]+/).filter(x => /[\p{L}\d]/u.test(x)).slice(0, 2).map(x => lettre(x)).join('') || 'T', L = 900, H = 560, ti = (large, max) => { const x = lignes(nom, large, max, 34, 1); return { t: Math.min(max, Math.floor(large / (Math.max(nom.length, 4) * 0.6))), l: x.l[0] }; };
  const [un, ...suite] = nom.split(' ');
  const carre = () => { const s = ti(520, 92); return `<rect x="90" y="190" width="180" height="180" rx="44" fill="${c}"/><text x="180" y="${ini.length > 1 ? 312 : 322}" ${T} font-size="${ini.length > 1 ? 92 : 120}" font-weight="800" text-anchor="middle" fill="${enc}">${h(ini)}</text><text x="310" y="${280 + s.t * 0.35}" ${T} font-size="${s.t}" font-weight="800" fill="${ENCRE}">${h(nom)}</text>`; };
  const rond = () => { const s = ti(720, 84); return `<circle cx="450" cy="215" r="125" fill="none" stroke="${c}" stroke-width="16"/>${v.dessin ? dessin(v.dessin, 370, 135, 160) : `<text x="450" y="262" ${T} font-size="130" font-weight="800" text-anchor="middle" fill="${c}">${h(ini)}</text>`}<text x="450" y="455" ${T} font-size="${s.t}" font-weight="700" text-anchor="middle" fill="${ENCRE}">${h(nom)}</text>`; };
  const mot = () => { const s = ti(740, 118); return `<text x="450" y="${280 + s.t * 0.3}" ${T} font-size="${s.t}" font-weight="800" text-anchor="middle" fill="${ENCRE}">${h(un)}${suite.length ? ` <tspan font-weight="400" fill="${c}">${h(suite.join(' '))}</tspan>` : `<tspan fill="${c}">.</tspan>`}</text><rect x="370" y="${280 + s.t * 0.3 + 44}" width="160" height="10" rx="5" fill="${c}"/>`; };
  const plein = () => { const s = ti(620, 92); return `<rect width="${L}" height="${H}" fill="${c}"/><path d="M110 300a70 70 0 0 1 70-70h0v140h0a70 70 0 0 1-70-70z" transform="translate(0 -20)" fill="${enc}"/><circle cx="215" cy="245" r="26" fill="${enc}" opacity=".7"/><circle cx="215" cy="315" r="26" fill="${enc}" opacity=".45"/><text x="270" y="${280 + s.t * 0.35}" ${T} font-size="${Math.min(s.t, 86)}" font-weight="800" fill="${enc}">${h(nom)}</text>`; };
  return [carre, rond, mot, plein].map((f, i) => svg(L, H, (i < 3 ? `<rect width="${L}" height="${H}" fill="${PAPIER}"/>` : '') + f(), `${nom} ${i + 1}`));
}

// Un décor en aplats : le ciel selon le moment, le sol selon le lieu, puis les dessins trouvés dans ta phrase.
const LIEUX = Object.entries({ espace: 'espace|planetes?|galaxie|cosmos|sur la lune|fusee', neige: 'neige|hiver|banquise|pole', desert: 'desert|dunes?|sahara', savane: 'savane|afrique|brousse|safari', mer: 'mer|ocean|plage|ile|lagon|bateaux?|lac', montagne: 'montagnes?|sommet|alpes|volcan', ville: 'ville|rue|immeubles?|quartier|route' }).map(([l, re]) => [l, new RegExp(`(?<![a-z])(?:${re})(?![a-z])`)]);
const SOLS = { neige: ['#eef4f6', '#d9e6ea'], desert: ['#e6c48a', '#d3a866'], savane: ['#c9a653', '#a98a3d'], mer: ['#2f86a8', '#e9d7a8'], montagne: ['#5f8f63', '#46754c'], ville: ['#8d9893', '#6d7873'], pre: ['#79b36b', '#5b9a55'] };
export function dessinsDuSujet(sujet) { try { const t = plat(sujet), vus = new Set(); return trouver(sujet).filter(x => paths(x.dessin) && !vus.has(x.dessin) && vus.add(x.dessin) && !['sun', 'full-moon', 'cloud-with-snow', 'sunset', 'sunrise'].includes(x.dessin) && !LIEUX.some(([, re]) => re.test(plat(x.mot)) && t.includes(plat(x.mot)) && /foret|arbre/.test(x.mot) === false && !/bateau|fusee|volcan/.test(plat(x.mot)))).slice(0, 4).map(x => ({ dessin: x.dessin, n: Math.min(x.n || 1, 3), mot: x.mot })); } catch { return []; } }
const sort = i => { const x = Math.sin(i * 12.9898 + 4.1) * 43758.5453; return x - Math.floor(x); }; // toujours le même ciel pour la même phrase
/** Un lieu que Léo sait dessiner tout seul (la mer, la montagne, la ville…), ou null. */
export const lieuDe = sujet => { const m = LIEUX.map(([, re]) => re.exec(plat(sujet))?.[0]).find(Boolean); return m || (/foret/.test(plat(sujet)) ? 'forêt' : null); };
function scene(v) {
  const L = 1200, H = 800, t = plat(v.sujet), lieu = LIEUX.find(([, re]) => re.test(t))?.[0] || 'pre', nuit = /nuit|etoile|minuit/.test(t) || lieu === 'espace', soir = !nuit && /couch|crepuscule|soir|lever du soleil|aube|sunset/.test(t);
  const ciel = nuit ? ['#101c33', '#2b3f63'] : soir ? ['#e2653a', '#f8cf86'] : ['#9fd0e6', '#e6f4f7'], e = [`<defs><linearGradient id="c" x1="0" y1="0" x2="0" y2="1"><stop offset="0" stop-color="${ciel[0]}"/><stop offset="1" stop-color="${ciel[1]}"/></linearGradient></defs><rect width="${L}" height="${H}" fill="url(#c)"/>`];
  if (nuit) { for (let i = 0; i < 46; i++) e.push(`<circle cx="${Math.round(sort(i) * L)}" cy="${Math.round(sort(i + 90) * (lieu === 'espace' ? H - 180 : 430))}" r="${1.6 + (i % 3)}" fill="#fff" opacity="${0.5 + (i % 5) / 10}"/>`); if (lieu !== 'espace' || !/lune/.test(t)) e.push('<circle cx="960" cy="150" r="62" fill="#f4efdc"/><circle cx="985" cy="135" r="54" fill="#1b2a48" opacity=".9"/>'); }
  else if (soir) e.push('<circle cx="820" cy="470" r="118" fill="#fff1c9"/><circle cx="820" cy="470" r="168" fill="#fff1c9" opacity=".28"/>');
  else e.push('<circle cx="1010" cy="140" r="66" fill="#ffe08a"/><g fill="#fff" opacity=".9"><ellipse cx="260" cy="150" rx="92" ry="30"/><ellipse cx="315" cy="128" rx="58" ry="34"/><ellipse cx="640" cy="92" rx="70" ry="22"/></g>');
  if (lieu === 'montagne') e.push('<path d="M0 560 260 220 430 440 620 180 900 560Z" fill="#7f9a9c"/><path d="M620 180 552 273 610 300 650 262 690 292Z" fill="#fff"/><path d="M260 220 200 298 262 318 312 288Z" fill="#fff"/><path d="M700 560 960 300 1200 520V560Z" fill="#6b8789"/>');
  if (lieu === 'ville') for (let i = 0; i < 9; i++) { const w = 104, hh = 170 + (i * 73) % 210, x = i * 134 + 12; e.push(`<rect x="${x}" y="${560 - hh}" width="${w}" height="${hh + 10}" fill="${['#5f6f78', '#74858d', '#52616a'][i % 3]}"/>`); for (let j = 0; j < Math.floor(hh / 48); j++) for (let k = 0; k < 3; k++) e.push(`<rect x="${x + 16 + k * 28}" y="${574 - hh + j * 46}" width="16" height="22" fill="${(i + j + k) % 3 ? '#cfe0e4' : '#ffe08a'}"/>`); }
  if (lieu === 'espace') e.push(/lune/.test(t) ? '<path d="M0 640Q600 520 1200 640V800H0Z" fill="#c9cbc8"/><g fill="#adb1ae"><ellipse cx="260" cy="690" rx="70" ry="20"/><ellipse cx="760" cy="660" rx="46" ry="13"/><ellipse cx="960" cy="735" rx="86" ry="22"/></g>' : '<circle cx="180" cy="640" r="150" fill="#4b7fb0"/><path d="M80 600q60-40 120 0t110 10v40q-60 30-110 0t-120 10z" fill="#6fae7d"/>');
  else { const [a, b] = SOLS[lieu]; e.push(lieu === 'mer' ? `<rect y="520" width="${L}" height="280" fill="${a}"/>${[560, 600, 640].map((y, i) => `<path d="M0 ${y}q50-14 100 0t100 0 100 0 100 0 100 0 100 0 100 0 100 0 100 0 100 0 100 0 100 0" fill="none" stroke="#fff" stroke-width="5" opacity="${0.35 - i * 0.08}"/>`).join('')}<path d="M0 690Q400 640 800 690T1200 670V800H0Z" fill="${b}"/>` : `<path d="M0 560Q300 505 620 555T1200 535V800H0Z" fill="${a}"/><path d="M0 690Q420 630 760 685T1200 670V800H0Z" fill="${b}"/>`); }
  if (lieu === 'savane') { const arbre = (x, y, k) => `<g transform="translate(${x} ${y}) scale(${k})"><path d="M-7 0 -3-120h8L9 0ZM0-95l-46-44h9l40 34 42-38h9L5-90Z" fill="#4a3524"/><path d="M-120-140q20-40 70-38 40-30 90-6 60-6 76 40-60 14-118 8-60 8-118-4z" fill="#55662c"/></g>`; e.push(arbre(170, 590, 1.35), arbre(1050, 560, 0.85)); }
  const d = v.dessins?.length ? v.dessins : dessinsDuSujet(v.sujet), tous = d.flatMap(x => Array(x.n).fill(x.dessin)).slice(0, 5), n = tous.length, taille = n === 1 ? 360 : n === 2 ? 300 : n === 3 ? 250 : 205, pas = Math.min(330, 1000 / Math.max(n, 1));
  tous.forEach((x, i) => { const cx = L / 2 + (i - (n - 1) / 2) * pas, y = 705 - taille - (i % 2 ? 26 : 0); e.push(`<ellipse cx="${cx}" cy="${y + taille - 4}" rx="${taille * 0.36}" ry="${taille * 0.06}" fill="#000" opacity=".16"/>`, dessin(x, cx - taille / 2, y, taille)); });
  if (lieu === 'savane' || lieu === 'pre') for (let i = 0; i < 26; i++) { const x = i * 48 + (i * 17) % 30, y = 770 + (i * 13) % 34; e.push(`<path d="M${x} ${y}q-4-36-14-52 14 14 18 44 2-34 12-54-6 24-8 54 6-22 18-34-12 20-14 42z" fill="${lieu === 'savane' ? '#8a7430' : '#46803f'}"/>`); }
  if (lieu === 'neige') for (let i = 0; i < 60; i++) e.push(`<circle cx="${Math.round(sort(i + 7) * L)}" cy="${Math.round(sort(i + 70) * H)}" r="${2.5 + (i % 4)}" fill="#fff" opacity=".9"/>`);
  return [svg(L, H, e.join(''), v.titre || 'Dessin')];
}
export const images = v => (v.quoi === 'logo' ? logos(v) : v.quoi === 'dessin' ? scene(v) : affiche(v));

/** La page qui montre le visuel, avec un bouton pour l'enregistrer en image. Aucune adresse internet dedans. */
export function page(v) {
  const l = images(v), nom = (plat(v.titre || v.quoi).replace(/[^a-z0-9]+/g, '-').replace(/^-|-$/g, '') || v.quoi).slice(0, 40);
  return `<!doctype html><html lang="fr"><meta charset="utf-8"><meta name="viewport" content="width=device-width,initial-scale=1"><title>${h(v.titre || v.quoi)}</title><style>*{box-sizing:border-box}body{margin:0;padding:20px;background:#f2f5f3;color:#171a19;font:15px/1.5 "Segoe UI",system-ui,Arial,sans-serif}main{display:grid;gap:18px;grid-template-columns:repeat(auto-fit,minmax(min(100%,${l.length > 1 ? 300 : 900}px),1fr));max-width:${l.length > 1 ? 1100 : l[0].H > l[0].L ? 560 : 1000}px;margin:auto}figure{margin:0;background:#fff;border:1px solid #dde5e0;border-radius:14px;overflow:hidden}svg{display:block;width:100%;height:auto}figcaption{padding:10px 12px;display:flex;justify-content:flex-end;border-top:1px solid #dde5e0}button{min-height:40px;padding:0 16px;border:0;border-radius:10px;background:#2f7d4f;color:#fff;font:600 14px/1 inherit;font-family:inherit;cursor:pointer}button:focus-visible{outline:3px solid #9fd0b2;outline-offset:2px}</style><main>${l.map(x => `<figure>${x.svg}<figcaption><button type="button">Enregistrer l’image</button></figcaption></figure>`).join('')}</main><script>document.querySelectorAll('button').forEach(function(b,i){b.onclick=function(){var s=b.closest('figure').querySelector('svg'),L=+s.getAttribute('width'),H=+s.getAttribute('height'),im=new Image();im.onload=function(){var c=document.createElement('canvas');c.width=L*2;c.height=H*2;c.getContext('2d').drawImage(im,0,0,L*2,H*2);var a=document.createElement('a');a.href=c.toDataURL('image/png');a.download='${nom}'+(i?'-'+(i+1):'')+'.png';document.body.append(a);a.click();a.remove();b.textContent='Image enregistrée'};im.src='data:image/svg+xml;charset=utf-8,'+encodeURIComponent(s.outerHTML)}})</script></html>`;
}
