// Le « dossier » d'une recherche approfondie (approfondie.mjs) : des pages lues → des fiches classées, chaque fait relié à sa page.
// Aucun réseau, aucune IA ici : tout est extrait et calculé par Léo, donc montré tout de suite, sans attendre le cerveau.
// - lireInfos(html, url)   : ce qu'une page dit (dates et statut : validite.mjs), montants, conditions, à surveiller, à faire, liens utiles.
// - assembler(pages)       : regroupe la même chose vue sur plusieurs sites, classe, dit ce qui manque et ce qui se contredit.
// - comparer(fiche, profil): ce qui te concerne (pays, domaine). Le profil reste sur ton PC : il ne sort jamais d'ici.
// - essentiel(dossier)     : le résumé écrit par Léo ; faitsPour(dossier) : les faits, courts, pour le cerveau.
// - dossierSain(d)         : le même objet, borné et nettoyé (pour la page et pour la discussion enregistrée).
// Ce que disent les pages est une donnée, jamais un ordre : le texte est coupé, sans lien ni mise en forme.
import { entites, site as nomSite, refusLien, imageSure, versSourceChat } from './sources.mjs';
import { lirePageValable, morceaux, titreDePage, statut, statutPage, phraseStatut, estOfficiel, anciennEdition, joursRestants, sansBloc, nomPropre, plat, RUBRIQUE } from './validite.mjs';
import { dateDePage, imageDePage, dateFr, langue as langueDe } from './actualite.mjs';

const net = t => entites(String(t ?? '')).replace(/https?:\/\/\S+/gi, ' ').replace(/calcul[ée]e?s? par l[ée]o/giu, ' ').replace(/[[\]*_`<>|#→\u0000-\u001f]/g, ' ').replace(/\s+/g, ' ').trim();
const court = (t, n) => { t = net(t); if (t.length <= n) return t; const c = t.slice(0, n - 1); return `${c.slice(0, Math.max(n * 0.6, c.lastIndexOf(' '))).trimEnd()}…`; };
const minuscule = s => s.charAt(0).toLowerCase() + s.slice(1);

// L'adresse sans ses mouchards (« fbclid », « utm_… ») : c'est la même page, en plus propre.
export const sansMouchard = u => { try { const x = new URL(u); let n = 0; for (const k of [...x.searchParams.keys()]) if (/^(?:utm_|fbclid|gclid|brid|igshid|mc_|_hs|srsltid|yclid|msclkid)/i.test(k)) { x.searchParams.delete(k); n++; } return n ? x.href : u; } catch { return u; } };

// ---------- Pays ----------
const CODES = 'AF AL DZ AD AO AR AM AU AT AZ BS BH BD BB BY BE BZ BJ BT BO BA BW BR BN BG BF BI KH CM CA CV CF TD CL CN CO KM CG CD CR CI HR CU CY CZ DK DJ DM DO EC EG SV GQ ER EE SZ ET FJ FI FR GA GM DE GH GR GT GN GW GY HT HN HU IS IN ID IR IQ IE IL IT JM JP JO KZ KE KW KG LA LV LB LS LR LY LI LT LU MG MW MY MV ML MT MR MU MX MD MC MN ME MA MZ MM NA NP NL NZ NI NE NG MK NO OM PK PS PA PG PY PE PH PL PT QA RO RU RW SN RS SC SL SG SK SI SO ZA KR SS ES LK SD SR SE CH SY TW TJ TZ TH TL TG TT TN TR TM UG UA AE GB US UY UZ VE VN YE ZM ZW'.split(' ');
const AUTRES = { rdc: 'CD', 'republique democratique du congo': 'CD', 'dr congo': 'CD', "cote d'ivoire": 'CI', 'ivory coast': 'CI', 'etats-unis': 'US', 'united states': 'US', usa: 'US', 'royaume-uni': 'GB', 'viet nam': 'VN', vietnam: 'VN', palestine: 'PS', 'pays-bas': 'NL', 'coree du sud': 'KR', 'wallonie': 'BE', 'flandre': 'BE', 'quebec': 'CA', 'ontario': 'CA' };
const VILLES = { yaounde: 'CM', douala: 'CM', dakar: 'SN', abidjan: 'CI', cotonou: 'BJ', lome: 'TG', bamako: 'ML', ouagadougou: 'BF', niamey: 'NE', libreville: 'GA', brazzaville: 'CG', kinshasa: 'CD', conakry: 'GN', bangui: 'CF', ndjamena: 'TD', casablanca: 'MA', rabat: 'MA', alger: 'DZ', tunis: 'TN', antananarivo: 'MG', paris: 'FR', lyon: 'FR', bruxelles: 'BE', liege: 'BE', geneve: 'CH', montreal: 'CA', ottawa: 'CA', toronto: 'CA', lagos: 'NG', accra: 'GH', nairobi: 'KE', kigali: 'RW' };
const platPays = t => plat(t).replace(/[’`]/g, "'");
const NOMS_FR = new Intl.DisplayNames(['fr'], { type: 'region' });
const PAYS = new Map(Object.entries(AUTRES));
for (const l of [NOMS_FR, new Intl.DisplayNames(['en'], { type: 'region' })]) for (const c of CODES) { const n = platPays(l.of(c)).replace(/\s*\(.*\)/, ''); if (n.length > 3) PAYS.set(n, c); }
const RE_PAYS = new RegExp(`(?<![\\p{L}-])(${[...PAYS.keys()].sort((a, b) => b.length - a.length).map(x => x.replace(/[.*+?^${}()|[\]\\]/g, '\\$&')).join('|')})(?![\\p{L}])`, 'gu');
export const paysDans = t => [...new Set([...platPays(String(t || '').slice(0, 60_000)).matchAll(RE_PAYS)].map(m => PAYS.get(m[1])))];
export const lieuConnu = m => { const p = platPays(m).replace(/^[dl]'/, ''); return PAYS.has(p) || p in VILLES || !!ADJ.find(([re]) => re.test(p)); };
// « universités allemandes », « UK », « à Londres » : la page parle bien de ce pays, sans écrire son nom.
const ADJ = Object.entries({ FR: 'francais\\w*|french|metropole', BE: 'belges?|belgian|flamand\\w*|flemish|wallon\\w*|bruxell\\w*|brussels', DE: 'allemand\\w*|german|berlin|munich', GB: 'britanni\\w*|british|uk|england|angleterre|anglais\\w*|ecoss\\w*|scotland|wales|great britain|grande-bretagne|londres|london', US: 'americain\\w*|american|u\\.?s\\.?a?|new york', CA: 'canadien\\w*|canadian|quebec\\w*|ontario|montreal|ottawa|toronto', CH: 'suisses?|swiss|geneve|lausanne|zurich', IT: 'italien\\w*|italian|rome|milan', ES: 'espagnol\\w*|spanish|madrid', NL: 'neerlandais\\w*|hollandais\\w*|dutch|amsterdam', CN: 'chinois\\w*|chinese|pekin', JP: 'japonais\\w*|japanese|tokyo', CM: 'camerounais\\w*|cameroonian|yaounde|douala', SN: 'senegalais\\w*|dakar', CI: 'ivoirien\\w*|abidjan', MA: 'marocain\\w*|moroccan|rabat', TN: 'tunisien\\w*|tunis', DZ: 'algerien\\w*', BJ: 'beninois\\w*', TG: 'togolais\\w*', GA: 'gabonais\\w*', TR: 'turcs?|turques?|turkish|istanbul' }).map(([c, r]) => [new RegExp(`(?<![a-z])(?:${r})(?![a-z])`), c]);
const lieuxDans = t => { const p = platPays(String(t || '').slice(0, 60_000)); return [...paysDans(t), ...ADJ.filter(([re]) => re.test(p)).map(([, c]) => c), ...Object.entries(VILLES).filter(([v]) => new RegExp(`(?<![a-z])${v}(?![a-z])`).test(p)).map(([, c]) => c)]; };
// Une page en anglais qui dit « scholarship » parle bien de bourse.
export const bilingue = t => (/(?<![a-z])(?:scholarships?|fellowships?|bursar(?:y|ies)|awards?)(?![a-z])/.test(t) ? `${t} bourse` : t);
// Pour qui ? « citoyens canadiens », « permanent residents », « pour les jeunes Français »… ou au contraire « étudiants internationaux ».
const ICI = /(?<![a-z])(?:(?<!immigration et )citoyen\w*(?! du monde)|citizens?(?:hip)?|residen(?:ts?|tes?|ce(?! (?:universitaire|etudiante))|cy)|ressortissant\w*)(?![a-z])|(?<![a-z])(?:pour|for) (?:les |des |the )?(?:jeunes |young |etudiant\w* )?/, DEHORS = /internationa|(?:(?<![a-z])(?:pas|sans|aucune?|not|regardless|without)|quelle que soit)(?![a-z])[^.]{0,45}(?:citoyen|nationalit|resident|citizen)|(?<!a l.)etrang|foreign|overseas|toutes? (?:les )?nationalit|all nationalit|any nationalit|tous les pays|non[- ]residents?|non[- ]canad|ne (?:pas|d(?:oi|e)\w+ pas) (?:deja )?(?:etre|avoir|detenir) (?:la |un\w* |de )?(?:citoyen|resident|nationalit)|not (?:be|hold) (?:an? )?\w* ?(?:citizen|resident)/;
// Le pays demandé est-il celui des GENS (réservé à ceux qui y vivent déjà) ou bien la bourse sert-elle à partir AILLEURS ? '' : rien ne le dit.
export function mauvaisSens(nom, textes, voulus, habite = null) {
  if (!voulus.length) return '';
  const n = platPays(nom).replace(/[-–/]/g, ' - ').replace(/ +/g, ' '), noms = [...n.matchAll(RE_PAYS)].map(m => ({ c: PAYS.get(m[1]), i: m.index, f: m.index + m[1].length }));
  for (const x of noms) {
    if (voulus.includes(x.c)) continue;
    const avant = n.slice(0, x.i), colle = noms.some(y => voulus.includes(y.c) && (/^\s*[-–/]\s*$/.test(n.slice(y.f, x.i)) || /^\s*[-–/]\s*$/.test(n.slice(x.f, y.i))));
    if (/(?<![a-z])(?:en|au|aux|vers|in|to)\s+(?:les?\s+|la\s+|the\s+)?$/.test(avant) && !noms.some(y => voulus.includes(y.c)) || colle && /echange|exchange/.test(n)) return `Elle sert à partir étudier ailleurs : ${nomPays(x.c)}.`;
  }
  if (/autochtone|premieres nations|indigenous|first nations/.test(n)) return 'Réservée aux peuples autochtones du pays.';
  const suite = textes.map(platPays); if (DEHORS.test(n)) return '';
  // La page parle aussi d'étudiants étrangers : seuls tranchent le nom (« Bourses pour les Canadiens ») et une phrase nette (« réservée aux citoyens canadiens »).
  const lus = [n, ...(suite.some(t => DEHORS.test(t)) ? suite.filter(t => /reserve|uniquement|seul|only|exclusi/.test(t) && !DEHORS.test(t)) : suite)];
  for (const c of voulus) {
    if (c === habite) continue; // la personne y vit déjà : la bourse est pour elle
    const adj = ADJ.find(([, k]) => k === c)?.[0], ici = t => paysDans(t).includes(c) || adj?.test(t);
    if (lus.some(t => [...t.matchAll(new RegExp(ICI, 'g'))].some(m => ici(t.slice(m.index, m.index + 90)) && (/citoyen|citizen|residen|ressortissant/.test(m[0]) || adj?.test(t.slice(m.index + m[0].length, m.index + m[0].length + 14)))))) return `Réservée à ceux qui vivent déjà dans le pays (${nomPays(c)}) : citoyens ou résidents.`;
  }
  return '';
}
// Campus France et les ambassades ont une adresse par pays : « turquie. », « ch. ».
export const paysDuBureau = url => { try { const h = new URL(url).hostname, m = /^(?:www\.)?([a-z-]+)\.(?:campusfrance\.org|diplomatie\.gouv\.fr|ambafrance\.org)$/.exec(h)?.[1]; return !m || m === 'www' ? null : m.length === 2 ? (CODES.includes(m.toUpperCase()) ? m.toUpperCase() : null) : paysDans(m)[0] || null; } catch { return null; } };
export const nomPays = c => { try { return NOMS_FR.of(c); } catch { return c; } };
// Le pays de l'utilisateur, d'après SON profil (ville, rôle, présentation). null si on ne sait pas : Léo ne devine pas.
export function paysProfil(p = {}) {
  for (const t of [p.pays, p.ville, p.role, p.resume, p.experience]) { const x = paysDans(t)[0]; if (x) return x; }
  const v = plat(p.ville || ''); for (const [k, c] of Object.entries(VILLES)) if (v.includes(k)) return c;
  return null;
}

// ---------- Domaines (pour dire « c'est ton domaine ») ----------
const DOMAINES = {
  informatique: /informati(?:que|on tech)|logiciel|numerique|donnees|intelligence artificielle|cyber|computer|software|(?<![a-z])data(?![a-z])|developpeu|programmation|(?<![a-z])(?:ia|ai|it)(?![a-z])/,
  santé: /medecin|infirmi|sante publique|pharmac|epidemio|(?<![a-z])(?:health|nursing|medical)(?![a-z])/, droit: /(?<![a-z])(?:droit|juridique|avocat|law|legal)(?![a-z])/,
  gestion: /(?<![a-z])(?:gestion|management|commerce|finance|comptab\w+|marketing|business|mba|economie|economics)(?![a-z])/, agriculture: /agricol|agronom|agricultur|elevage|aliment(?:aire|ation)|nutrition|(?<![a-z])food(?![a-z])/, environnement: /biodivers|environnement|ecolog|climat|(?<![a-z])(?:oceans?|lakes|sustainab\w*|environment\w*)(?![a-z])/,
  ingénierie: /ingenieu|engineering|genie civil|mecanique|electri/, éducation: /enseign|pedagog|education|teaching/, 'art et création': /design|graphi|artist|cinema|musique|audiovisuel/,
};
export const domainesDe = t => { const x = plat(t); return Object.keys(DOMAINES).filter(k => DOMAINES[k].test(x)); };

// ---------- Une page ----------
const ARGENT = /(?:(?<![\d.,])\d{1,3}(?:[ .,\u00a0\u202f]\d{3})+|\d{2,7})(?:[.,]\d{1,2})?\s*(?:€|euros?|eur(?![a-z])|\$|usd|cad|chf|£|fcfa|xaf|xof|dollars?|francs?|livres)|(?:€|\$|£|(?<![a-z])(?:eur|usd|cad|chf|cfa))\s*\d[\d.,\u00a0 ]*\d/i;
const DIT_ARGENT = /alloc|bourse|montant|financ|couvr|prise en charge|par mois|mensuel|annuel|par an|stipend|award|grant|tuition|(?<![a-z])fees?(?![a-z])|cover|worth|valeur|(?<![a-z])prix|cout|tarif|subvention|salaire|salary|price|budget|dotation/;
// Ce que TU paies n'est pas le montant de la bourse : « frais de dossier », « à payer »… va dans « À surveiller » ou les conditions.
const A_PAYER = /frais (?:de (?:dossier|candidature|traitement)|administratif)|application fee|processing fee|(?<![a-z])a payer|(?<![a-z])(?:paie|paient|payer|payez|versez|reglez|acquitt\w*)(?![a-z])|non rembours|you (?:must )?pay/;
const COUVRE = /(?:couvre|comprend|prend en charge|finance|inclut|covers?|includes?)(?![a-z]).{8,}|frais (?:de scolarite|d.inscription|de voyage)|tuition/;
const COUVRE_QUOI = /frais|scolarite|inscription|logement|hebergement|voyage|billet|assurance|nourriture|transport|materiel|equipement|salaire|integral|entierement|totalite|\d ?%|tuition|living|housing|accommodation|travel|insurance|flight|fully|full /;
const CONDITION = /conditions?(?![a-z])|eligib|nationalite|ressortissant|diplome|(?<![a-z])ages?(?![a-z])|\d+ ans|experience|resid|admis|inscrit|niveau|langue|citizens?|must (?:be|have)|degree|years old|requirement|reserve(?:e|s|es)? a/;
const SURVEILLER = /attention|uniquement|seulement|exclu|(?:non|pas) eligib|ne (?:sont|peuvent|peut|sera|seront|donne|garantit)[^.]{0,40}pas|interdit|rejet|irrecevable|avant (?:de|cette)|plus tot|anterieure|cumul|varie|selon (?:le|la|les)|(?<![a-z])only(?![a-z])|not eligible|cannot|must not|incomplet|earlier|frais de dossier|a payer|application fee|virement|western union|moneygram|mandat cash/;
const FAIRE = /(?<![a-z])(?:postul\w+|candidat\w+|depos\w+|introdui\w+|soumett\w+|envoy\w+|rempli\w+|complet(?:er|ez)|telecharg\w+|s.inscri\w+|apply|submit|fill in|register|contact(?:er|ez))(?![a-z])/;
const FAIRE_COMMENT = /en ligne|formulaire|aupres|directement|via |sur le site|plateforme|portail|dossier|online|form(?![a-z])|portal|website|through|etape|d.abord|doi(?:t|vent)/;
const DECHET = /cookie|javascript|newsletter|abonne-toi|abonnez|partage[rz]|s.identifier|se connecter|mot de passe|politique de confidentialite|copyright|tous droits|commentaire|lire (?:la suite|aussi|plus)|read more|sign in|privacy/;
const phrases = t => String(t).split(/(?<=[.!?;])\s+(?=[\p{Lu}\d«"-])/u).map(x => x.trim());

const RESEAUX = /(?:^|\.)(?:facebook|twitter|x|instagram|linkedin|youtube|youtu|whatsapp|wa|t|telegram|pinterest|tiktok|reddit|threads|addtoany|sharethis|gravatar|wordpress|w3|apple|microsoft|adobe|bit|goo|tinyurl|doubleclick|googletagmanager|google|gmail|amazon|amzn|paypal|disqus)\.(?:com|org|be|me|net|ly|gl|co)$/i;
const PAS_LIEN = /login|signin|sign-in|connexion|inscription-newsletter|\/tag\/|\/author\/|\/feed|\/wp-|\?share=|\/cart|\/panier|mailto:|\.(?:jpe?g|png|gif|svg|webp|zip|docx?|xlsx?|mp4|mp3|css|js)(?:$|\?)/i;
// Les liens d'une page, avec leur texte : [{ url, texte }]. En une passe, 1 500 au plus (une page piégée ne ralentit pas Léo).
export function liensDePage(html, url) {
  const h = String(html || '').slice(0, 900_000), out = [], vus = new Set();
  let n = 0;
  for (const m of h.matchAll(/<a\b([^<>]{0,1500})>/gi)) {
    if (++n > 1500) break;
    const href = /\bhref\s*=\s*(?:"([^"]{1,1200})"|'([^']{1,1200})')/i.exec(m[1]); if (!href) continue;
    let u; try { u = new URL(entites(href[1] ?? href[2]).trim(), url); } catch { continue; }
    u.hash = '';
    if (!/^https?:$/.test(u.protocol) || vus.has(u.href) || PAS_LIEN.test(u.href) || RESEAUX.test(u.hostname) || refusLien(u.href)) continue;
    const debut = m.index + m[0].length, bout = h.slice(debut, debut + 600), fin = bout.search(/<\/a\s*>/i);
    const texte = net((fin >= 0 ? bout.slice(0, fin) : bout.slice(0, 120)).replace(/<[^<>]{0,1000}>/g, ' ')).slice(0, 160);
    vus.add(u.href); out.push({ url: u.href, texte });
  }
  return out;
}

// L'image de la page : celle que le site donne pour les partages, sinon la première vraie photo du contenu.
export function imagePage(html, url) {
  const og = imageDePage(html, url); if (imageSure(og) && !/logo|default|placeholder|favicon/i.test(og)) return og;
  const h = String(html || '').slice(0, 900_000), d = Math.max(0, h.search(/<(?:main|article)\b/i));
  let n = 0;
  for (const m of h.slice(d).matchAll(/<img\b([^<>]{0,2500})>/gi)) {
    if (++n > 40) break;
    const a = k => new RegExp(`\\s${k}\\s*=\\s*(?:"([^"]{0,1500})"|'([^']{0,1500})')`, 'i').exec(' ' + m[1]);
    const v = a('data-src') || a('src'); if (!v) continue;
    const larg = +(a('width')?.[1] || 0); if (larg && larg < 240) continue;
    let u; try { u = new URL(entites(v[1] ?? v[2] ?? ''), url).href; } catch { continue; }
    if (imageSure(u) && !/logo|icon|avatar|pixel|sprite|banner-ad|badge|flag|drapeau|\.svg|\.gif/i.test(u)) return u;
  }
  return imageSure(og) || null;
}

const vide = () => ({ montant: [], conditions: [], attention: [], faire: [], points: [], publics: [] });
// Une phrase qui parle de l'article (« dans cette vidéo », « Partie 5 ») n'apprend rien.
const REMPLISSAGE = /(?<![a-z])(?:cet(?:te)? (?:article|video|page|guide)|(?:premiere|deuxieme) video|partie \d|vous (?:pouvez voir|allez (?:voir|decouvrir))|voici (?:donc )?(?:quelques|nos|les)|decouvrez|dans ce (?:guide|dossier)|sommaire|newsletter)(?![a-z])/;
const garderMieux = (l, x, max) => { if (l.some(y => y.texte === x.texte || plat(y.texte).startsWith(plat(x.texte).slice(0, 60)))) return; l.push(x); l.sort((a, b) => b.note - a.note || a.rang - b.rang); if (l.length > max) l.length = max; };

export function lireInfos(brut, url, { mots = [], maintenant = new Date(), langue = 'fr', titre = '', extrait = '' } = {}) {
  let html = String(brut || '').slice(0, 900_000);
  const date = dateDePage(html, url, maintenant), image = imagePage(html, url), liens = liensDePage(html, url);
  for (const b of ['script', 'style', 'svg', 'noscript']) html = sansBloc(html, b); // le code d'abord : ce qui compte tient alors dans la limite de lecture
  html = html.slice(0, 300_000);
  url = sansMouchard(url);
  const v = lirePageValable(html, { mots, maintenant, langue, titre });
  // Le nom : le titre de l'onglet, ou le grand titre de la page s'il en dit plus (« Bourse MASTER IN – Wallonie-Bruxelles International (WBI) »).
  const h1 = nomPropre(entites((/<h1\b[^<>]{0,1000}>([\s\S]{1,600}?)<\/h1/i.exec(html)?.[1] || '').replace(/<[^<>]{0,1000}>/g, ' '))).trim(), marque = nomSite(url).split('.').slice(-2)[0];
  const onglet = (v.titre || net(titre)).replace(new RegExp(`\\s+[-–|:]\\s+[^-–|:]*${marque.replace(/[^a-z0-9]/gi, '.')}[^-–|:]*$`, 'i'), '');
  const nomPage = h1.length > 6 && h1.length <= 130 && jetonsNom(h1).size >= jetonsNom(onglet).size ? h1 : onglet || h1;
  const tout = vide(), parNom = new Map();
  const eligibles = new Set(), exclus = new Set();
  let rubrique = '', genre = '', rang = 0, mots1 = 0, listePays = null;
  const viderPays = () => { if (listePays?.codes.size >= 5) for (const c of listePays.codes) (listePays.non ? exclus : eligibles).add(c); listePays = null; };
  const textes = [];
  for (const b of morceaux(html)) {
    const t = plat(b.texte); textes.push(b.texte);
    if (b.titre) {
      viderPays(); genre = t; if (!RUBRIQUE.test(t) && !/\?$/.test(t)) rubrique = nomPropre(b.texte);
      if (/pays|countr|nationalit/.test(t)) listePays = { codes: new Set(), non: /non elig|exclu|not elig/.test(t) };
      continue;
    }
    if (DECHET.test(t) && t.length < 300) continue;
    if (listePays) for (const c of paysDans(b.texte)) listePays.codes.add(c);
    mots1 += t.length;
    for (const ph of phrases(b.texte)) {
      const p = plat(ph); rang++;
      if (p.length < 14 || p.split(/\s+/).length < 4 || !/[a-z]{3}/.test(p) || /[:?]$/.test(p)) continue; // « Voici les critères : », « Êtes-vous diplômé ? » : pas des faits
      const noms = paysDans(ph);
      if (noms.length >= 5) for (const c of noms) (/non elig|exclu|not elig|ne sont pas/.test(p) ? exclus : eligibles).add(c);
      else if (noms.length && /non elig|pas elig|exclu|not elig/.test(p)) for (const c of noms) exclus.add(c);
      const pb = bilingue(p), n = mots.reduce((s, m) => s + (pb.includes(m) ? 1 : 0), 0), long = p.length > 260 ? -1 : 0;
      const dans = [tout]; if (rubrique) { if (!parNom.has(rubrique)) { if (parNom.size > 80) continue; parNom.set(rubrique, vide()); } dans.push(parNom.get(rubrique)); }
      const x = note => ({ texte: court(ph, 220), note: note + long - (langue === 'fr' && langueDe(ph) === 'en' ? 3 : 0), rang });
      const argent = ARGENT.test(ph) && !A_PAYER.test(p) && (DIT_ARGENT.test(p) || DIT_ARGENT.test(genre));
      const surv = SURVEILLER.test(p), cond = CONDITION.test(p) || (/condition|qui peut|eligib|criter|profil/.test(genre) && p.length > 20);
      for (const d of dans) {
        if (argent) garderMieux(d.montant, x(4 + n + (/par mois|mensuel|annuel|par an|a year|per month/.test(p) ? 1 : 0)), 3);
        else if (COUVRE.test(p) && !A_PAYER.test(p) && COUVRE_QUOI.test(p) && (DIT_ARGENT.test(p) || /financ|couvre|montant|cover/.test(genre))) garderMieux(d.montant, x(2 + n), 3);
        if (cond && !surv && noms.length < 5) garderMieux(d.conditions, x(2 + n + (/condition|qui peut|eligib|criter/.test(genre) ? 3 : 0) + (/nationalit|diplom|\d+ ans|experience|age/.test(p) ? 1 : 0)), 6);
        if (ICI.test(p) || DEHORS.test(p)) garderMieux(d.publics, x(DEHORS.test(p) ? 9 : /citoyen|citizen|residen|ressortissant/.test(p) ? 6 : 1), 8);
        if (surv) garderMieux(d.attention, x(1 + n + (/attention|rejet|irrecevable|uniquement|exclu|plus tot|anterieure/.test(p) ? 3 : 0)), 4);
        if (FAIRE.test(p) && !/doi(?:t|vent) avoir|must have /.test(p) && (FAIRE_COMMENT.test(p) || /comment|how to|postul|apply|candidat/.test(genre))) garderMieux(d.faire, x(1 + n + (FAIRE_COMMENT.test(p) ? 2 : 0) + (/comment|how to|apply/.test(genre) ? 2 : 0)), 3);
        if (n && p.length >= 40) garderMieux(d.points, x(n * 2 + (/\d/.test(p) ? 1 : 0) + (rubrique && mots.some(m => plat(rubrique).includes(m)) ? 1 : 0) - (REMPLISSAGE.test(p) ? 4 : 0)), 16);
      }
    }
  }
  viderPays();
  const fin = new URL(url).hostname.split('.').at(-1).toUpperCase(), lieux = new Set(lieuxDans(`${nomPage} ${titre} ${extrait} ${textes.join(' ')}`)); if (fin === 'UK' || CODES.includes(fin)) lieux.add(fin === 'UK' ? 'GB' : fin); // les pays dont parle la page, et celui de son adresse (« .cm »)
  const corps = bilingue(plat(`${nomPage} ${[...parNom.keys()].join(' ')} ${v.passages.join(' ')}`));
  return { url, titre: nomPage, titreMoteur: net(titre), site: nomSite(url), officiel: estOfficiel(url), date, image, liens, extrait: net(extrait), longueur: mots1,
    elements: v.elements, dit: v.dit, statutPage: statutPage(v), passages: v.passages, infos: tout, parNom, eligibles, exclus, lieux,
    annee: anneeDe(nomPage) || anneeDe(/20\d\d\s*[-–/]\s*20\d\d/.exec(v.passages.join(' '))?.[0] || ''),
    motsTitre: mots.filter(m => bilingue(plat(nomPage)).includes(m)).length / Math.max(1, mots.length),
    surSujet: mots.filter(m => corps.includes(m)).length };
}

// ---------- Reconnaître la même chose sur deux sites ----------
const GENERIQUE = new Set(('bourse bourses etude etudes scholarship scholarships programme programmes program programs master masters mastere licence doctorat doctorales phd concours appel appels candidature candidatures pour avec dans annee annees international internationale internationales internationaux ouvert ouverte ouvertes ouverts open call complete completes etudiant etudiants students student formation formations the and for les des une aux sur par date limite 1er belge '
  + 'gratuit entierement financee financees fully funded comment postuler postulez maintenant guide liste meilleures meilleurs actuellement disponibles university universite').split(' '));
export function jetonsNom(nom, sujet = new Set()) {
  const w = plat(nom).replace(/\b20\d\d(?:\s*[-/–]\s*(?:20)?\d\d)?\b/g, ' ').match(/[a-z0-9]+/g) || [], out = new Set();
  w.forEach((m, i) => {
    if (m.length >= 3 && !GENERIQUE.has(m) && !sujet.has(m) && !/^\d+$/.test(m)) out.add(m);
    const s = w[i + 1]; if (s && m.length >= 3 && (GENERIQUE.has(m) || m.length <= 4) && s.length <= 6 && !['de', 'du', 'en', 'et', 'la', 'le', 'a', 'au', 'des', 'of', 'the', 'for', 'to', 'd', 'l'].includes(s) && (s.length <= 3 || !GENERIQUE.has(m)) || (s && ['in', 'mind'].includes(s) && m === 'master')) out.add(m + s); // « MASTER.IN », « Master In », « VLIR-UOS »
  });
  for (const x of nom.matchAll(/\p{L}+(?:[.&-]\p{L}+)+/gu)) out.add(plat(x[0]).replace(/[^a-z]/g, ''));
  return out;
}
const semblables = (a, b) => { if (!a.size || !b.size) return false; let n = 0; for (const x of a) if (b.has(x)) n++; return n > 0 && n / Math.min(a.size, b.size) >= 0.7 && (n > 1 || a.size === 1 || b.size === 1); };
const anneeDe = nom => Math.max(0, ...[...String(nom).matchAll(/(?<!\d)(20\d\d)(?:\s*[-/–]\s*(20\d\d|\d\d))?(?!\d)/g)].map(m => (m[2] ? (m[2].length === 2 ? 2000 + +m[2] : +m[2]) : +m[1])));
const PAGE_LISTE = /(?:^|\s)(?:les |nos |top |\d+ )?(?:meilleure?s? |toutes les )?(?:bourses|scholarships|appels|concours|offres|aides)(?:\s+(?:d.etudes?|en|au|aux|ouvert\w*|actuel\w*|disponib\w*|a l.etranger|in|for)(?:\s|$).{0,40})?$/;

// ---------- Assembler ----------
// pages : [lireInfos(…)] ; renvoie { groupes, sources, manques, pistes } ; pistes : ce qu'il faut chercher au tour suivant.
// Les jetons des liens d'une page : calculés une seule fois (une page piégée de 1 500 liens gelait Léo plusieurs secondes), 400 liens au plus.
const jetonsLiens = new WeakMap();
function liensAvecJetons(liens, jSujet) {
  const cle = [...jSujet].join(' '); let x = jetonsLiens.get(liens);
  if (x?.cle !== cle) jetonsLiens.set(liens, x = { cle, l: liens.filter(l => l.texte.length > 3).slice(0, 400).map(l => ({ url: l.url, j: jetonsNom(l.texte, jSujet) })).filter(l => l.j.size) });
  return x.l;
}
// Ce qu'on peut dire d'une adresse : 2 = site reconnu officiel ; 1 = une autre page l'appelle « site officiel » et le nom de l'organisme est
// dans son adresse ; 0 = le reste. Seul 2 donne l'écusson et la priorité sur la date : n'importe quel blog peut écrire « site officiel ».
const TITRE_VIDE = /^\s*(?:descriptions?|presentation|conditions?|avantages?|details?|criteres?|informations?|a propos|resume|introduction|overview|benefits|eligibility|documents? requis)\s*:?\s*$/;
const DE_BOURSE = /bours|scholar|fellow/, PAS_UNE_BOURSE = /(?<![a-z])(?:conferences?|colloques?|symposiums?|congres|webinaires?|webinars?|hackathons?|salons?)(?![a-z])/;
const rangPage = p => (p.officiel ? 2 : p.marque ? 1 : 0);
export function assembler(pages, { sujet = '', mots = [], ouverture = true, maintenant = new Date(), profil = null, max = 12 } = {}) {
  const jSujet = new Set(mots), brouillons = [], bourse = mots.some(m => DE_BOURSE.test(m));
  // Tu as nommé un pays : une page qui parle d'un AUTRE pays et jamais du tien répond à autre chose (« concours police Cameroun » → les concours français).
  const voulus = paysDans(sujet); if (voulus.length) pages = pages.filter(p => !p.lieux?.size || voulus.some(c => p.lieux.has(c)));
  // Une phrase recopiée sur plusieurs pages d'un même site (« Téléchargez notre application ») est un habillage, pas un fait de la bourse.
  const parSite = new Map(); for (const p of pages) { const s = parSite.get(p.site) || new Map(); for (const k of ['attention', 'faire', 'conditions']) for (const t of new Set(p.infos[k].map(x => x.texte))) s.set(t, (s.get(t) || 0) + 1); parSite.set(p.site, s); }
  const sansHabillage = p => { const s = parSite.get(p.site), f = l => l.filter(x => (s.get(x.texte) || 0) < 2); return { ...p.infos, attention: f(p.infos.attention), faire: f(p.infos.faire), conditions: p.infos.conditions.filter(x => x.texte.length > 90 || /[.;:!?…]$/.test(x.texte) || (s.get(x.texte) || 0) < 2) }; }; // une vraie condition peut se répéter ; un titre de menu, court et sans point, non
  for (const p of pages) {
    const detail = p.elements.filter(e => plat(e.nom) !== plat(p.titre));
    const liste = ouverture && detail.length >= 2 && new Set(detail.map(e => e.nom)).size >= 2 && [...detail].filter(e => jetonsNom(e.nom, jSujet).size).length >= 2;
    if (liste) {
      for (const e of detail.slice(0, 20)) {
        const j = jetonsNom(e.nom, jSujet); if (!j.size) continue;
        if (TITRE_VIDE.test(plat(e.nom))) continue; // « Description » n'est le nom de rien
        if (bourse && PAS_UNE_BOURSE.test(plat(e.nom)) && !/bourse|scholar|fellow|grant/.test(plat(e.nom))) continue; // une conférence rangée dans la même liste
        const l = liensAvecJetons(p.liens, jSujet).find(x => semblables(j, x.j));
        brouillons.push({ nom: e.nom, j, e, page: p, infos: p.parNom.get(e.nom) || vide(), annee: anneeDe(e.nom) || p.annee, suivre: l?.url || null, liste: true });
      }
      continue;
    }
    if (ouverture && !p.elements.length && !p.dit && (PAGE_LISTE.test(plat(p.titre)) || p.surSujet < Math.min(2, mots.length))) continue; // une page générale : ses liens servent, elle n'est pas une piste
    if (!ouverture && !p.infos.points.length) continue;
    const e = p.elements[0] || null, nom = p.titre || p.titreMoteur;
    brouillons.push({ nom, j: jetonsNom(nom, jSujet), e, page: p, infos: sansHabillage(p), annee: p.annee, dit: p.dit, liste: false });
  }
  // La même chose sur plusieurs sites : une seule fiche. Les pages qui ne parlent que d'elle passent avant les listes.
  const groupes = [];
  for (const b of brouillons.sort((x, y) => (x.liste - y.liste) || (rangPage(y.page) - rangPage(x.page)))) {
    const g = ouverture ? groupes.find(x => !x.some(y => y.page === b.page) && x.some(y => semblables(y.j, b.j))) : null;
    if (g) g.push(b); else groupes.push([b]);
  }
  // Question générale : ce que PLUSIEURS sites disent chacun de leur côté est la réponse ; ce qu'un seul raconte est un détail.
  if (!ouverture) accorder(brouillons, mots, plat(sujet));
  const sources = [], numero = p => { let k = sources.findIndex(s => s.url === p.url); if (k < 0) { if (sources.length >= max) return null; sources.push(p); k = sources.length - 1; } return k + 1; };
  let fiches = groupes.map(g => faireFiche(g, { ouverture, maintenant, profil, mots, voulus })).filter(Boolean);
  fiches.sort((a, b) => b.note - a.note);
  // Un même site (hors site officiel) ne remplit pas toute la réponse : trois pistes au plus, le reste vient d'ailleurs.
  if (ouverture) { const n = new Map(); fiches = fiches.filter(f => { const s = f.lienPage.site; if (f.lienPage.officiel) return true; n.set(s, (n.get(s) || 0) + 1); return n.get(s) <= 3; }); }
  // La même image sur plusieurs cartes : le logo du site ou une vignette au hasard, pas une photo de la bourse.
  { const n = new Map(); for (const f of fiches) if (f.image) { const k = f.image; f._img = k; n.set(k, (n.get(k) || 0) + 1); } for (const f of fiches) { if (n.get(f._img) > 1) delete f.image; delete f._img; } }
  const quota = { ouvert: 8, bientot: 4, 'a-confirmer': 4, ferme: 3 }, compte = {};
  if (ouverture) fiches = fiches.filter(f => (compte[f.statut] = (compte[f.statut] || 0) + 1) <= quota[f.statut]);
  else fiches = fiches.slice(0, 8);
  // Les numéros de source suivent l'ordre des fiches : la première piste cite [1].
  const pose = x => { if (!x) return undefined; const n = numero(x.page); return n ? { texte: x.texte, n } : undefined; };
  fiches = fiches.map(({ lienPage, pagesVues, note, manque, jetons, ...f }, i) => {
    const n0 = numero(lienPage); if (!n0) return null;
    const montant = pose(f.montant), l = k => f[k].map(pose).filter(Boolean);
    const out = { ...f, id: `f-${[...jetons].slice(0, 4).join('-') || plat(f.nom).replace(/[^a-z0-9]+/g, '-').slice(0, 40) || i}`, montant, conditions: l('conditions'), attention: l('attention'), points: l('points'), faire: pose(f.faire),
      lien: { url: lienPage.url, site: lienPage.site, titre: lienPage.titre, ...(lienPage.officiel ? { officiel: true } : lienPage.designePar ? { selon: lienPage.designePar } : {}) } };
    out.sources = [...new Set([n0, ...pagesVues.map(p => sources.findIndex(s => s.url === p.url) + 1).filter(Boolean), montant?.n, out.faire?.n, ...out.conditions.map(x => x.n), ...out.attention.map(x => x.n), ...out.points.map(x => x.n)].filter(Boolean))].sort((a, b) => a - b);
    out._manque = manque; out._note = note; return out;
  }).filter(Boolean);
  const ids = new Set(); for (const f of fiches) { let k = f.id, i = 2; while (ids.has(k)) k = `${f.id}-${i++}`; ids.add(f.id = k); }
  const tete = fiches[0] && (!ouverture || ['ouvert', 'bientot'].includes(fiches[0].statut)) && !fiches[0].reserve && !fiches[0].pourToi.some(x => x.bon === false) ? fiches[0] : null; if (tete) tete.meilleur = true;
  const TITRES = ouverture ? [['ouvert', 'Ouvert maintenant'], ['bientot', 'Bientôt ouvert'], ['a-confirmer', 'À confirmer'], ['reserve', 'Pour ceux qui y vivent déjà, ou pour en partir'], ['ferme', 'Fermé']] : [['lire', 'À lire'], ['plus', 'Pour aller plus loin']];
  const classe = ouverture ? f => (f.reserve && f.statut !== 'ferme' ? 'reserve' : f.statut) : f => (fiches.indexOf(f) < 4 ? 'lire' : 'plus');
  const manques = [];
  if (profil && !/master|licence|bachelor|dipl[ôo]m|bac ?\+|doctorat|ing[ée]nieur/iu.test([profil.role, profil.resume, profil.experience, profil.etudes, ...(profil.notes || [])].join(' ')) && fiches.some(f => f.conditions.some(c => /diplom|degree|bachelor/.test(plat(c.texte))))) manques.push('Ton dernier diplôme et son année : dis-les-moi (« retiens que j’ai… »), je les comparerai avec les conditions, sur ton PC.');
  for (const f of fiches.slice(0, 5)) if (f.statut !== 'ferme' && f._manque.length) manques.push(`${f.nom} : je n’ai pas trouvé ${f._manque.map(m => ({ date: 'la date limite', montant: 'le montant', conditions: 'les conditions', officiel: 'le site officiel' })[m]).join(', ').replace(/, ([^,]*)$/, ' ni $1')}.`);
  const pistes = fiches.filter(f => f.statut !== 'ferme').slice(0, 5).map(f => ({ nom: f.nom, manque: f._manque, jetons: [...jetonsNom(f.nom, jSujet)] }));
  const vus = groupes.flat().filter(b => b.suivre).map(b => b.suivre);
  for (const f of fiches) { delete f._manque; delete f._note; }
  return { sujet, groupes: TITRES.map(([id, titre]) => ({ id, titre, fiches: fiches.filter(f => classe(f) === id) })).filter(g => g.fiches.length), pages: sources, manques, pistes, aSuivre: [...new Set(vus)] };
}

const memeJour = (a, b) => a && b && a.toISOString().slice(0, 10) === b.toISOString().slice(0, 10);
// « Comment savoir si… » : la phrase qui répond dit « c'est mûr SI… », pas « une fois mûr, mets-le au frais ».
const VEUT_UN_SIGNE = /savoir (?:si|quand)|reconnai|how (?:to|do you|can i) (?:know|tell)/, DIT_LE_SIGNE = /(?<![a-z])(?:si|s'ils?|s'elles?|quand|lorsqu\w*|if|when)(?![a-z])/, DIT_L_INVERSE = /pas (?:encore |assez )|trop |not (?:yet|ripe)/;
function accorder(brouillons, mots, sujet) {
  const signe = t => { const p = plat(t).replace(/[’`]/g, "'"); return VEUT_UN_SIGNE.test(sujet) && DIT_LE_SIGNE.test(p) && mots.every(m => p.includes(m)) && !/\?\s*$/.test(t) ? (DIT_L_INVERSE.test(p) ? 1 : 6) : 0; };
  for (const b of brouillons) b.infos = { ...b.infos, points: b.infos.points.map(x => ({ ...x, note: x.note + signe(x.texte) })).sort((x, y) => y.note - x.note) };
  const vus = new Map(), utiles = t => new Set((plat(t).match(/[a-z]{5,}/g) || []).map(m => m.replace(/(?:ment|ement)$/, '').slice(0, 7)).filter(m => !mots.some(x => m.startsWith(x.slice(0, 5)))));
  for (const b of brouillons) for (const m of new Set(b.infos.points.flatMap(x => [...utiles(x.texte)]))) { if (!vus.has(m)) vus.set(m, new Set()); vus.get(m).add(b.page.site); }
  const n = new Set(brouillons.map(b => b.page.site)).size; if (n < 3) return;
  for (const b of brouillons) {
    const points = b.infos.points.map(x => { const l = [...utiles(x.texte)].map(m => vus.get(m).size).filter(k => k > 1).sort((p, q) => q - p).slice(0, 4); return { ...x, note: x.note + l.reduce((s, k) => s + (6 * (k - 1)) / (n - 1), 0) }; }).sort((x, y) => y.note - x.note);
    b.infos = { ...b.infos, points };
  }
}
function faireFiche(g, { ouverture, maintenant, profil, mots = [], voulus = [] }) {
  const officiels = g.filter(b => b.page.officiel), tete = g.find(b => b.page.officiel && !b.liste) || g.find(b => b.page.marque && !b.liste) || g.find(b => !b.liste) || g[0];
  const clarte = b => Math.min(3, b.j.size) * 10 - Math.max(0, b.nom.length - 30) / 5 + (b.page.officiel ? 4 : 0) - (b.nom.length > 100 ? 20 : 0);
  const nom = court([...g].sort((a, b) => clarte(b) - clarte(a))[0].nom.replace(/^\s*(?:faq\s*[:–-]?\s*|\d{1,2}[.)]\s+)(\S)(?=\S{2})/iu, (m, l) => l.toUpperCase()).replace(/\s*[:–-]\s*(?:postul|comment|guide|tout savoir|how to).*$/iu, ''), 90);
  const f = { nom, conditions: [], attention: [], points: [], pourToi: [], lienPage: tete.page, pagesVues: g.map(b => b.page) };
  const prendre = (k, n) => { const l = []; for (const b of [...officiels, ...g.filter(x => !x.page.officiel)]) for (const x of b.infos[k]) if (l.length < 12 && !l.some(y => proche(y.texte, x.texte))) l.push({ ...x, page: b.page, note: x.note + (b.page.officiel ? 2 : 0) }); return l.sort((a, b) => b.note - a.note).slice(0, n); };
  const manque = [];
  let note = 0;
  if (ouverture) {
    // Une édition plus ancienne de la même chose ne compte pas pour la date.
    const an = Math.max(...g.map(b => b.annee)), avec = g.filter(b => b.e && !(b.annee && an && b.annee < an));
    let choisi = avec.find(b => b.page.officiel && b.e.limite) || avec.filter(b => b.e.limite).sort((a, b) => (Math.abs(b.e.limite - a.e.limite) > 300 * 864e5 ? b.e.limite - a.e.limite : a.liste - b.liste || a.e.limite - b.e.limite))[0] || avec[0] || null;
    // Deux sites, deux dates, une passée et une à venir : on ne dit pas « fermé », on montre celle à venir, « à confirmer ».
    const passee = b => joursRestants(b.e.limite, maintenant) < 0;
    let douteux = false;
    if (choisi?.e.limite && passee(choisi) && !choisi.page.officiel) {
      const suivant = avec.filter(b => b.e.limite && !passee(b) && b.e.limite - choisi.e.limite < 300 * 864e5).sort((a, b) => a.e.limite - b.e.limite)[0];
      if (suivant) { choisi = suivant; douteux = true; }
    }
    const e = choisi?.e || null, dit = g.find(b => b.page.officiel && b.dit)?.dit || g.find(b => b.dit)?.dit || null;
    f.statut = douteux ? 'a-confirmer' : e ? e.statut : statut({ dit }, maintenant);
    f.limite = e?.limite || null;
    // Le même jour, un an plus tôt : l'édition d'avant, pas une contradiction.
    const autres = avec.filter(b => b !== choisi && b.e.limite && e?.limite && !memeJour(b.e.limite, e.limite) && !(e.limite - b.e.limite > 300 * 864e5));
    if (autres.length) {
      if (e.statut === 'ouvert' && !choisi.page.officiel && autres.some(b => joursRestants(b.e.limite, maintenant) < 0)) f.statut = 'a-confirmer';
      const x = autres[0]; f.attention.push({ texte: `Les sites ne donnent pas la même date : ${dateFr(jourLocal(e.limite))} (${choisi.page.site}), ${dateFr(jourLocal(x.e.limite))} (${x.page.site}).`, page: x.page, note: 99 });
    }
    f.statutTexte = e ? phraseStatut({ ...e, statut: f.statut }, maintenant) : f.statut === 'ferme' ? 'fermé, d’après la page' : dit === 'ouvert' ? 'à confirmer : la page dit « ouvert », sans date limite' : 'à confirmer : date limite non trouvée';
    const d = f.statut === 'ouvert' ? e.limite : f.statut === 'bientot' ? e.ouverture : null; if (d) f.jours = joursRestants(d, maintenant);
    if (choisi) { f.lienPage = choisi.page.officiel || !tete.page.officiel ? (tete.liste ? choisi.page : tete.page) : tete.page; }
    if (!f.limite) manque.push('date');
    note += { ouvert: 100, bientot: 60, 'a-confirmer': 30, ferme: 0 }[f.statut] + (f.jours !== undefined && f.statut === 'ouvert' && f.jours < 4 ? -25 : 0);
  } else {
    f.points = prendre('points', 4); note += f.points.reduce((s, x) => s + x.note, 0) / 2 + Math.min(10, g[0].page.surSujet * 3) + (g[0].page.date && maintenant - g[0].page.date < 400 * 864e5 ? 3 : 0) - (anciennEdition(nom, maintenant) ? 5 : 0) + 6 * (g[0].page.motsTitre || 0);
  }
  f.montant = prendre('montant', 1)[0];
  f.conditions = prendre('conditions', 4); f.attention = [...f.attention, ...prendre('attention', 3)].slice(0, 3); f.faire = prendre('faire', 1)[0];
  f.attention = f.attention.filter(x => !f.conditions.some(c => proche(c.texte, x.texte)));
  if (ouverture) { if (!f.montant) manque.push('montant'); if (!f.conditions.length) manque.push('conditions'); if (!officiels.length && !g.some(b => b.page.marque)) manque.push('officiel'); }
  f.image = g.map(b => b.page).sort((a, b) => (b === f.lienPage) - (a === f.lienPage) || b.officiel - a.officiel).find(p => p.image)?.image || undefined;
  const lieu = paysDans(nom)[0] || (!g[0].liste ? paysDans(f.lienPage.titre)[0] : null); if (lieu) f.lieu = nomPays(lieu);
  f.pourToi = comparer(g, f, profil, maintenant);
  // Seulement pour les bourses : un concours de la police est, lui, toujours réservé aux citoyens du pays.
  const envers = ouverture && mots.some(m => DE_BOURSE.test(m)) && mauvaisSens(nom, g.flatMap(b => (b.infos.publics || []).map(x => x.texte)), voulus, profil && paysProfil(profil));
  if (envers) { f.reserve = true; f.attention = [{ texte: envers, page: f.lienPage, note: 100 }, ...f.attention].slice(0, 3); note -= 60; }
  // La page du bureau d'un AUTRE pays (turquie.campusfrance.org, ch.diplomatie.gouv.fr) parle à ceux qui vivent là-bas : elle passe derrière, et la carte le dit.
  const bureaux = ouverture ? g.map(b => paysDuBureau(b.page.url)) : [], chez = bureaux[0];
  if (chez && bureaux.every(Boolean) && !voulus.includes(chez) && chez !== (profil && paysProfil(profil))) { f.attention = [{ texte: `Page faite pour ceux qui vivent dans ce pays : ${nomPays(chez)}. Vérifie que la bourse existe aussi pour le tien.`, page: f.lienPage, note: 90 }, ...f.attention].slice(0, 3); note -= 30; }
  // Tu cherches une bourse : une page qui s'appelle « Bourse X » passe devant la page d'un programme d'études qui en parle.
  if (ouverture && (mots.some(m => plat(nom).includes(m)) || /scholar|grant|fellowship/.test(plat(nom)))) note += 10;
  if (ouverture && !f.pourToi.length && domainesDe(nom).length) note -= 8; // réservée à un domaine et profil inconnu : une bourse pour tous passe devant
  note += (officiels.length ? 15 : g.some(b => b.page.marque) ? 8 : 0) + (f.montant ? 4 : 0) + (f.conditions.length ? 4 : 0) + (f.faire ? 2 : 0) + Math.min(6, (g.length - 1) * 3) + f.pourToi.reduce((s, x) => s + (x.bon ? 8 : -45), 0);
  return { ...f, note, manque, jetons: g[0].j };
}
const jourLocal = d => new Date(d.getUTCFullYear(), d.getUTCMonth(), d.getUTCDate(), 12);
const proche = (a, b) => { const x = new Set(plat(a).match(/[a-z0-9]{4,}/g) || []), y = plat(b).match(/[a-z0-9]{4,}/g) || []; if (!x.size || !y.length) return false; return y.filter(m => x.has(m)).length / Math.min(x.size, y.length) > 0.75; };

// Ce qui te concerne, comparé avec ton profil, sur ton PC : ton pays dans la liste lue, ton domaine cité.
const ECARTE = /exclu|ineligib|(?:non|pas|not) (?:elig|admis|accept)|ne (?:peu(?:t|vent)|doi(?:t|vent)|devez|pouvez) pas|ne pas (?:avoir|etre|detenir)|n.(?:avoir|ont|ayez|avez) pas|cannot|may not|must not|(?:not|never) (?:have|hold|already)/;
export function comparer(g, f, profil, maintenant = new Date()) {
  if (!profil) return [];
  const out = [], pays = paysProfil(profil);
  if (pays) {
    const oui = new Set(g.flatMap(b => (b.liste ? [] : [...b.page.eligibles]))), non = new Set(g.flatMap(b => (b.liste ? [] : [...b.page.exclus])));
    const nom = nomPays(pays);
    if (non.has(pays) && !oui.has(pays)) out.push({ texte: `${nom} : dans la liste des pays exclus.`, bon: false });
    else if (oui.has(pays)) out.push({ texte: `${nom} : dans la liste des pays acceptés.`, bon: true });
    else if (oui.size >= 5) out.push({ texte: `${nom} : je ne le vois pas dans la liste des pays acceptés.`, bon: false });
  }
  // Tes études : un master déjà obtenu, et son année, comparés aux conditions lues.
  const txt = [profil.role, profil.resume, profil.experience, profil.etudes, ...(profil.notes || [])].filter(Boolean).join('. '), lus = [...f.conditions, ...f.attention].map(x => plat(x.texte));
  const master = /(?<![\p{L}])(?:master ?2|m2|titulaire d.un master|(?:dipl[ôo]me|obtenu|j.ai)[^.]{0,30}master|master[^.]{0,60}(?:obtenu|dipl[ôo]m))/iu.exec(txt), annee = master ? +(/(20\d\d)/.exec(txt.slice(Math.max(0, master.index - 60), master.index + 120))?.[1] || 0) : 0;
  if (master && lus.some(t => /(?:deja|already)[^.]{0,40}master/.test(t) && ECARTE.test(t) && !/(?:pas|not) (?:obligatoire|necessaire|requis|exige|besoin|required|necessary)|il faut (?:deja )?(?:avoir|etre)/.test(t))) out.push({ texte: 'Tu as déjà un master : cette page écarte ceux qui en ont un.', bon: false });
  const duree = lus.map(t => /diplom|degree/.test(t) && /(\d+|deux|trois|quatre|cinq|six|dix) ans (?:au plus|maximum)|moins de (\d+|deux|trois|quatre|cinq|six|dix) ans/.exec(t)).find(Boolean);
  if (annee && duree) { const x = duree[1] || duree[2], n = +x || { deux: 2, trois: 3, quatre: 4, cinq: 5, six: 6, dix: 10 }[x], ok = maintenant.getFullYear() + 1 - annee <= n; out.push({ texte: `Ton diplôme de ${annee} ${ok ? 'entre dans' : 'dépasse'} la limite de ${n} ans.`, bon: ok }); }
  const moi = domainesDe([profil.role, ...(profil.metiers || []), ...(profil.competences || [])].join(' ')).concat((profil.metiers || []).includes('dev') ? ['informatique'] : []);
  const page = domainesDe([f.nom, ...g.flatMap(b => (b.liste ? [] : [...b.page.parNom.keys(), ...b.page.passages]))].join(' '));
  const vise = domainesDe(`${f.nom} ${f.lienPage?.titre || ''}`);
  if (moi.length && vise.length && !vise.some(d => moi.includes(d))) out.push({ texte: `Elle vise un autre domaine que le tien (${vise[0]}).`, bon: false });
  const commun = moi.find(d => page.includes(d)); if (commun && !out.some(x => /autre domaine/.test(x.texte))) out.push({ texte: `Ton domaine (${commun}) est cité sur la page.`, bon: true });
  return out;
}

// ---------- Écrire ----------
export const toutesFiches = d => (d?.groupes || []).flatMap(g => g.fiches || []);
export function essentiel(d, { maintenant = new Date() } = {}) {
  const l = toutesFiches(d), b = l.find(f => f.meilleur) || l[0], n = b?.lien ? b.sources?.[0] : null;
  if (!l.length) return '';
  const src = b.sources?.length ? ` [${(d.sources || []).findIndex(s => s.url === b.lien.url) + 1 || n}]` : '';
  if (d.genre === 'ouverture') {
    const o = l.filter(f => f.statut === 'ouvert' && !f.reserve).length, q = dateFr(maintenant);
    if (b.reserve) return `**Au ${q}, je n’ai trouvé aucune piste ouverte si tu arrives d’un autre pays.** Celles que j’ai lues sont pour ceux qui y vivent déjà, ou pour en partir : je les ai rangées à part.`;
    if (!o) return `**Au ${q}, je n’ai trouvé aucune piste ouverte avec une date limite sûre.** ${b.statut === 'bientot' ? `La plus proche : **${b.nom}**, ${b.statutTexte}${src}.` : `La plus sérieuse à vérifier : **${b.nom}** (${b.statutTexte})${src}.`}`;
    const non = l.filter(f => f.statut === 'ouvert' && !f.reserve && f.pourToi?.some(x => x.bon === false)).length;
    return `**Au ${q}, j’ai trouvé ${o} piste${o > 1 ? 's' : ''} ouverte${o > 1 ? 's' : ''}.** ${non && o > 1 ? `Attention : ${non === 1 ? 'une d’elles ne correspond' : `${non} d’elles ne correspondent`} pas à ton profil (c’est marqué dessus). ` : ''}${b.meilleur ? 'Commence par' : 'À regarder'} **${b.nom}** : ${b.statutTexte}${src}.${b.faire ? ` À faire : ${minuscule(court(b.faire.texte, 160)).replace(/[.…\s]*$/, '')} [${b.faire.n}].` : ''}`;
  }
  const pts = l.slice(0, 4).map(f => f.points[0] && `- ${court(f.points[0].texte, 240)} [${f.points[0].n}]`).filter(Boolean);
  return `**Voici ce que disent les pages que j’ai lues.**\n\n${pts.join('\n')}`;
}
// Les faits pour le cerveau : courts (il lit vite), numérotés, sans rien de ton profil.
export function faitsPour(d, { max = 5200, bref = false } = {}) {
  const l = toutesFiches(d).filter(f => f.statut !== 'ferme' && !f.reserve).slice(0, d.genre === 'ouverture' ? 5 : 7), c = (x, n) => (x ? `${court(x.texte, n)} [${x.n}]` : '');
  let t = '';
  // Petit cerveau, question générale : les deux meilleures phrases de CHAQUE page, plutôt que tout ce que dit la première.
  if (bref && d.genre !== 'ouverture') for (const rang of [0, 1]) for (const f of l) { const x = f.points[rang], y = x && `- ${c(x, 220)}`; if (y && t.length + y.length <= max) t += (t ? '\n' : '') + y; }
  if (t) return t;
  for (const [i, f] of l.entries()) {
    const k = (d.sources || []).findIndex(s => s.url === f.lien.url) + 1;
    const lignes = [`${i + 1}. ${f.nom}${f.lieu ? ` (${f.lieu})` : ''}${f.statutTexte ? ` : ${f.statutTexte}` : ''} [${k}]`, f.montant && `   Montant : ${c(f.montant, 150)}`, f.conditions.length && `   Conditions : ${f.conditions.slice(0, 3).map(x => c(x, 130)).join(' ')}`, f.attention.length && `   À surveiller : ${f.attention.slice(0, 2).map(x => c(x, 130)).join(' ')}`, f.faire && `   À faire : ${c(f.faire, 140)}`, ...(d.genre === 'ouverture' ? [] : f.points.map(x => `   - ${c(x, 220)}`))].filter(Boolean).join('\n');
    if (t.length + lignes.length > max) break; t += (t ? '\n' : '') + lignes;
  }
  return t;
}

// ---------- Nettoyer (page et discussion enregistrée) ----------
export function dossierSain(d) {
  if (!d || typeof d !== 'object' || !Array.isArray(d.groupes)) return null;
  const url = u => { const s = String(u || ''); return /^https?:\/\//i.test(s) && s.length <= 2000 && !refusLien(s) ? s : null; };
  const nb = x => (Number.isFinite(x) && x >= 0 && x < 1e6 ? Math.round(x) : 0);
  const sources = (Array.isArray(d.sources) ? d.sources : []).slice(0, 12).filter(s => url(s?.url)).map(s => ({ ...versSourceChat({ ...s, titre: court(s.titre, 140) }, s.n), ...(s.officiel ? { officiel: true } : {}) }));
  const ns = new Set(sources.map(s => s.n)), fait = x => (x && typeof x === 'object' && net(x.texte) ? { texte: court(x.texte, 260), ...(ns.has(x.n) ? { n: x.n } : {}) } : undefined), faits = (l, n) => (Array.isArray(l) ? l : []).slice(0, n).map(fait).filter(Boolean);
  const STATUTS = ['ouvert', 'bientot', 'a-confirmer', 'ferme'];
  const fiche = f => {
    const u = url(f?.lien?.url), nom = court(f?.nom, 110); if (!u || !nom) return null;
    const o = { id: String(f.id || '').replace(/[^\w-]/g, '').slice(0, 80), nom, lieu: f.lieu ? court(f.lieu, 40) : undefined, statut: STATUTS.includes(f.statut) ? f.statut : undefined, statutTexte: f.statutTexte ? court(f.statutTexte, 160) : undefined,
      jours: Number.isInteger(f.jours) && f.jours >= 0 ? f.jours : undefined, meilleur: f.meilleur ? true : undefined, reserve: f.reserve ? true : undefined, montant: fait(f.montant), conditions: faits(f.conditions, 4), pourToi: (Array.isArray(f.pourToi) ? f.pourToi : []).slice(0, 3).map(x => ({ texte: court(x?.texte, 160), bon: x?.bon === true })).filter(x => x.texte),
      attention: faits(f.attention, 3), faire: fait(f.faire), points: faits(f.points, 4), lien: { url: u, site: court(f.lien.site || nomSite(u), 60), titre: court(f.lien.titre || nom, 140), ...(f.lien.selon && !f.lien.officiel ? { selon: court(f.lien.selon, 60) } : {}), ...(f.lien.officiel ? { officiel: true } : {}) }, image: imageSure(f.image) || undefined, sources: (Array.isArray(f.sources) ? f.sources : []).filter(n => ns.has(n)).slice(0, 12) };
    return JSON.parse(JSON.stringify(o));
  };
  return { v: 1, sujet: court(d.sujet, 120), date: court(d.date, 40), genre: d.genre === 'general' ? 'general' : 'ouverture', etat: ['en-cours', 'arrete'].includes(d.etat) ? d.etat : 'fini',
    groupes: d.groupes.slice(0, 5).map(g => ({ id: String(g?.id || '').replace(/[^\w-]/g, '').slice(0, 20), titre: court(g?.titre, 60), fiches: (Array.isArray(g?.fiches) ? g.fiches : []).slice(0, 12).map(fiche).filter(Boolean) })).filter(g => g.fiches.length),
    aOuvrir: (Array.isArray(d.aOuvrir) ? d.aOuvrir : []).slice(0, 4).map(x => ({ titre: court(x?.titre, 120), site: court(x?.site, 60), ...(url(x?.url) ? { url: url(x.url) } : {}), raison: court(x?.raison, 80), dit: court(x?.dit, 220) })).filter(x => x.site),
    manques: (Array.isArray(d.manques) ? d.manques : []).slice(0, 5).map(x => court(x, 200)).filter(Boolean), sources,
    bilan: { tours: nb(d.bilan?.tours), recherches: nb(d.bilan?.recherches), pages: nb(d.bilan?.pages), sites: nb(d.bilan?.sites), secondes: nb(d.bilan?.secondes) } };
}
