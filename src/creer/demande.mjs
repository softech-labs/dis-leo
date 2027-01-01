// « Fais-moi une affiche », « génère une image de… », « anime cette photo » : ce que la personne veut RECEVOIR.
// Ici on lit seulement la demande (aucun fichier, aucun réseau). La fabrication est dans creer.mjs et visuel.mjs.
// Une question sur les outils (« quel logiciel pour… ? », « de quoi as-tu besoin ? ») n'est jamais une demande de création.
import { OUTILS_METIERS } from '../metiers.mjs';

const plat = t => String(t ?? '').normalize('NFD').replace(/[\u0300-\u036f]/g, '').replace(/[’`´]/g, "'").toLowerCase().replace(/\s+/g, ' ').trim();
// Les politesses du début, sans toucher au reste.
const POLI = /^(?:(?:bonjour|bonsoir|salut|coucou|hello|he|hey|ok|bon|alors|dis|leo|dis leo|stp|svp|s'il te plait|s'il vous plait|merci de|maintenant|la|euh)[ ,.!:]+)+/;
const VERBES = 'fais|fait|faire|fasses?|fe|fai|crees|generes|dessines|cree|creer|crees|crea|genere|generer|generes|genre|dessine|dessines|dessiner|realise|realiser|fabrique|fabriquer|concois|concevoir|imagine|produis|produire|compose|composer|invente|prepare|monte|monter|modelise|modeliser|sors|donne|refais|refait';
const DEBUT = new RegExp(`^(?:(?:est ce que |est-ce que )?(?:tu peux|peux[- ]tu|tu pourrais|pourrais[- ]tu|vous pouvez|j'aimerais(?: bien)? que tu|je (?:veux|voudrais) que tu|je te demande de|je t'ai demande de|j'ai demande de|essaie de|il faut|aide[- ]moi a)(?: me| nous| m')? ?)?(?:(${VERBES})(?:[- ]?(?:moi|nous|m'))?|(je (?:veux|voudrais|cherche a avoir)|j'aimerais|(?:j'ai )?besoin d|il me faut|il me faudrait))(?= |')`);
const ARTICLE = "(?: d'?|')?(?:e )?(?: ?(?:une?|la|le|les|l'|des|mon|ma|mes|notre|nos|cette|ce|cet|ces|deux|trois|quelques))?";
const ADJ = '(?: (?:petite?|belle|beau|jolie?|super|grande?|nouvelle|nouveau|vraie?|simple|courte?|autre|magnifique|petites|petits|belles|beaux|jolies|jolis))*';
const NOMS = [
  ['logo', 'logos?|logotypes?'],
  ['affiche', "aff?iches?|affichettes?|posters?|flyers?|prospectus|tracts?|bannieres?|bandeaux?|pancartes?|cartes? de visite|cartes? d'invitation|cartes? d'anniversaire|cartes? de voeux|cartons? d'invitation|invitations?|faire[- ]part|visuels?"],
  ['dessin', 'dessins?|illustrations?|croquis|icones?|stickers?|coloriages?'],
  ['image', "images?|photos?|photographies?|portraits?|avatars?|fonds? d'ecran|peintures?|art"],
  ['musique', 'musiques?|chansons?|melodies?|beats?|instrumentales?|instrus?|jingles?|bandes? son|sons?'],
  ['3d', 'objets? (?:en )?3d|modeles? 3d|maquettes? 3d|rendus? 3d|personnages? (?:en )?3d'],
  ['video', 'animations?|(?:pubs? |spots? |clips? )?videos?|clips?|montages?(?: videos?| photos?)?|diaporamas?|diapos? de photos|films?|pubs?|spots?|reels?|vlogs?'],
];
const CETTE_PHOTO = "(?: ?(?:cette|ma|la|mes|ces|les|l'|mon|ce|une))(?: (?:belle|jolie|vieille|petite))? ?(?:photos?|images?|dessins?|portraits?|logos?|selfies?)";
const BOUGER = new RegExp(`(?:^|(?:peux|pourrais|veux) (?:tu |que tu )?(?:me |m')?)(?:anime[rsz]?|animer|donne[rz]? vie a|fai(?:s|t|re) (?:bouger|vivre)|met[sz]? en mouvement|mettre en mouvement|fai(?:s|t|re) (?:de|avec))(?:[- ]?(?:moi|nous))?${CETTE_PHOTO}(?![a-z])`);
const RETOUCHE = new RegExp(`(?:^|(?:peux|pourrais|veux) (?:tu |que tu )?(?:me |m')?)(?:retouche[rz]?|ameliore[rz]?|detoure[rz]?|colorise[rz]?|agrandi[srt]*|restaure[rz]?|floute[rz]?|(?:enleve[rz]?|supprime[rz]?|retire[rz]?|change[rz]?|efface[rz]?) (?:le |l'|la )?(?:fond|arriere[- ]plan|decor|personne[^,.]{0,30}|filigrane))(?:[- ]?(?:moi|nous))?(?: (?:de|sur|a|dans))?${CETTE_PHOTO}(?![a-z])`);
const AVEC_PHOTOS = /(?:avec|a partir de|de|depuis|sur) (?:mes|ces|les|ma|cette|quelques|des|nos|\d+|deux|trois) (?:\S+ )?(?:photos?|images?|selfies?)(?![a-z])/;
// Ce qui ressemble à une création et n'en est pas une : une question, un conseil, un texte, un refus, une histoire passée.
const PAS_UNE_CREATION = /\?\s*$|^(?:comment|pourquoi|combien|quels?|quelles?|qui|ou|quand|c'est quoi|qu'est|explique|cherche|trouve|ouvre|montre|installe|desinstalle|range|trie|supprime|telecharge|envoie|publie|achete)(?![a-z])|(?:^| )(?:ne|n')[ ]?(?:fais|cree|genere|dessine|me|m')|(?:^| )(?:tutoriel|tuto|cours|liste|idees?|conseils?|noms?|slogans?|textes?|paroles?|scripts?|scenarios?|rapport|expose|devis|facture|resume|plan|tableau|schema|organigramme|graphique|dossier|sauvegarde|copie|recherche|tri|menage|place|comparatif|prompt)s? (?:de|d'|sur|pour|a|avec|du|des|en)(?![a-z])|quel(?:le)?s? (?:outils?|logiciels?|applis?|applications?|sites?|ia)(?![a-z])|(?:les?|des|un|quels?) (?:outils?|logiciels?|applis?|applications?) (?:pour|qui|de )/;
const QUESTION_POLIE = /^(?:est[ -]ce que )?(?:tu peux|peux[- ]tu|tu pourrais|pourrais[- ]tu|vous pouvez|tu veux bien) .*\?\s*$/; // « tu peux me faire une affiche ? » est une demande

const COULEURS = { rouge: '#c62f2b', bordeaux: '#7c1f2d', rose: '#d9628f', orange: '#df7a26', jaune: '#e9bd3a', dore: '#b98d2f', or: '#b98d2f', beige: '#eadfc9', marron: '#7a5136', vert: '#2f7d4f', turquoise: '#1f9a96', bleu: '#1f5fa8', marine: '#17325c', violet: '#6b4aa0', mauve: '#8d6fb8', gris: '#5e6b66', noir: '#171a19', blanc: '#ffffff' };
const NU = /^(?:une? )?(?:petite? )?(?:aff?iche|flyer|poster|logo|banniere|carte de visite)s? (?:pour |de |d'|du )/;
const NOM_COULEUR = Object.keys(COULEURS).join('|');
const RE_COULEUR = new RegExp(`(?:^|[ ,(])(?:avec (?:un |le |du )?(?:fond|couleurs?|arriere[- ]plan)|sur (?:un )?fond|(?:le |un |en )?fond(?: en)?|couleurs?|en|de couleur|dans les tons?)(?: de)? (?:couleur )?(${NOM_COULEUR})s?(?: (?:clair|fonce|vif|pale))?(?![a-z])`);
export const teinte = nom => COULEURS[plat(nom)] || null;
export const lireCouleur = t => { const m = RE_COULEUR.exec(plat(t)); return m ? { nom: m[1], hex: COULEURS[m[1]] } : null; };

// Retirer un morceau trouvé dans la version sans accents, en gardant les accents du texte d'origine (même longueur, caractère par caractère).
const brutPropre = t => String(t ?? '').normalize('NFC').replace(/[’`´]/g, "'").replace(/\s+/g, ' ').trim();
const FIN = /[ ,.!;:]+(?:stp|svp|s'il te pla[iî]t|s'il vous pla[iî]t|merci(?: d'avance)?|please|vite|rapidement)[ .!]*$/i;

/** Ce que la personne demande de fabriquer : { quoi, sujet, mot } ou null. quoi : logo, affiche, dessin, image, animer, retouche, film-photos, video, musique, 3d. */
export function lireCreation(texte) {
  let o = brutPropre(texte).replace(FIN, ''), t = plat(o);
  if (t.length !== o.length) { o = o.replace(/œ/g, 'oe').replace(/æ/g, 'ae').replace(/[^\u0000-\u024f\u2010-\u2027«»€]/g, ''); t = plat(o); if (t.length !== o.length) o = t; }
  { const p = POLI.exec(t); if (p) { o = o.slice(p[0].length); t = t.slice(p[0].length); } }
  if (!t || t.length > 600) return null;
  // « je t'ai demandé de générer une image, pas la liste des outils » : la demande est au milieu.
  { const m = /(?:je t'ai|je t'avais|j'ai|je te) demande (?:de |d')(?:me |m')?/.exec(t); if (m) { o = o.slice(m.index + m[0].length); t = t.slice(m.index + m[0].length); const n = /[ ,]+(?:et )?(?:non |pas )(?:pas )?(?:de |la |une |les |me ).*$/.exec(t); if (n) { o = o.slice(0, n.index); t = t.slice(0, n.index); } } }
  if (BOUGER.test(t) && !/explication|\?$/.test(t.replace(QUESTION_POLIE, ''))) return { quoi: 'animer', sujet: '', mot: /logo/.test(t) ? 'logo' : /dessin/.test(t) ? 'dessin' : /image/.test(t) ? 'image' : 'photo', plusieurs: /(?:mes|ces|les) /.test(BOUGER.exec(t)[0]) };
  if (RETOUCHE.test(t)) return { quoi: 'retouche', sujet: '', mot: /photo|selfie|portrait/.test(t) ? 'photo' : 'image' };
  if (PAS_UNE_CREATION.test(t) && !QUESTION_POLIE.test(t)) return null;
  const v = DEBUT.exec(t) || (NU.test(t) ? [''] : null); if (!v) return null; // « affiche pour mon restaurant », tout court
  const verbe = v[1] || '', reste = t.slice(v[0].length), base = v[0].length;
  // « Je veux poster sur Facebook » (un verbe), « je veux mes photos sur ma clé » (elles existent) : pas une création.
  if (!verbe && !/^(?: d| ?')?(?:e)? ?(?:'|une?|des|deux|trois|quelques)(?![a-z])/.test(reste) && !NU.test(t)) return null;
  if (/(?:^| )(?:calendrier|agenda|google meet|teams|zoom)(?![a-z])/.test(t)) return null; // une invitation de réunion n'est pas une affiche
  for (const [quoi, noms] of NOMS) {
    const m = new RegExp(`^${ARTICLE}${ADJ} ?(${noms})(?![a-z])`).exec(reste); if (!m) continue;
    if (/^mont/.test(verbe) && quoi !== 'film-photos' && quoi !== 'video') return null; // « monte le son »
    if (/^(?:donne|prepare|sors)$/.test(verbe) && !['image', 'dessin', 'affiche', 'logo'].includes(quoi)) return null;
    if (verbe === 'donne' && / (?:la|le|les|ma|mon|mes|ces|cette|l')(?![a-z])/.test(m[0].slice(0, 7))) return null; // « donne-moi la photo » : elle existe déjà
    const apres = o.slice(base + m[0].length).trim(), a = plat(apres);
    if (/^(?:disque|du (?:disque|systeme|pc)|systeme|docker|iso|de (?:sauvegarde|mon pc|mon disque))(?![a-z])/.test(a)) return null; // « une image disque »
    if (quoi === 'video' && AVEC_PHOTOS.test(a) || /^(?:montages? photos?|diaporama|diapos? )/.test(m[1])) return { quoi: 'film-photos', sujet: '', mot: m[1], secondes: lireSecondes(a) };
    if (quoi === 'video' && (/^mont/.test(verbe) || /^(?:montages?(?: videos?)?|videos?)$/.test(m[1]) && !a || /(?:de|avec|sur|a partir de) (?:ma|mes|cette|ces|la) (?:videos?|rushs?)/.test(a) || /explicati|expliqu/.test(a))) return null; // son atelier vidéo ou l'explication animée s'en occupent
    if (/(?:^| )3d(?![a-z])/.test(a) && quoi !== 'video') return { quoi: '3d', sujet: sujetDe(apres), mot: m[1] };
    return { quoi: quoi === 'image' && /^(?:dessine|dessines|dessiner)$/.test(verbe) ? 'dessin' : quoi, sujet: sujetDe(apres), mot: m[1], photo: PHOTO_DEDANS.test(a), secondes: quoi === 'video' ? lireSecondes(a) : undefined };
  }
  // « dessine-moi un mouton », « modélise une maison en 3D »
  if (/^dessine|^dessiner/.test(verbe)) return /plan|schema|organigramme|diagramme|carte mentale|courbe|graph/.test(reste) ? null : { quoi: 'dessin', sujet: sujetDe(o.slice(base)), mot: 'dessin' };
  if (/^modelise/.test(verbe) || /(?:^| )en 3d(?![a-z])/.test(reste) && !/jeu|site|appli|video/.test(reste)) return { quoi: '3d', sujet: sujetDe(o.slice(base).replace(/ ?en 3d/i, '')), mot: 'objet' };
  return null;
}
const PHOTO_DEDANS = /(?:avec|sur|a partir de|de) (?:cette|ma|mes|ces|la|les) (?:photos?|images?|selfies?)(?![a-z])/;
const lireSecondes = t => { const m = /(\d{1,3}) ?(?:s|sec|secondes?)(?![a-z])/.exec(t) || (/(?:une|1) ?(?:min|minute)(?![a-z])/.test(t) ? [0, 60] : null); return m ? Math.min(120, Math.max(3, Number(m[1]))) : null; };
// « d'un lion qui court » → « un lion qui court » ; « pour mon restaurant » → « mon restaurant »
const sujetDe = t => t.replace(/^[ ,:.-]+/, '').replace(/^(?:de |du |d'|pour |sur |avec |representant |montrant |où on voit |ou on voit )/i, m => (/^du /i.test(m) ? 'le ' : '')).replace(/^3d (?:de |d')?/i, '').replace(/[ .,!?]+$/, '').slice(0, 300);

/** Un ordre de faire quelque chose (« fais-moi un site », « écris un poème »), même hors de la liste ci-dessus. Jamais une question ni un conseil. */
export const estOrdre = texte => { let t = plat(texte).replace(POLI, ''); return !PAS_UNE_CREATION.test(t) && (DEBUT.test(t) || /^(?:ecris|redige|code|programme|construis|developpe|anime)(?![a-z])/.test(t)); };
/** La personne demande-t-elle vraiment des outils ? Alors les nommer est la bonne réponse. */
export const veutOutils = t => /(?:^| )(?:outils?|logiciels?|applis?|applications?|programmes?|modeles?|extensions?|skills?|installe|installer|equipement|de quoi as[- ]tu besoin|quoi installer|gratuits? pour|alternatives?|sites? (?:pour|qui)|quelle ia|quelles ia)(?![a-z])/.test(plat(t)) && !/pas (?:la |une |de |des |les )?(?:liste|outils?|logiciels?)|(?:sans|au lieu de|arrete)[^,.]{0,30}(?:outils?|logiciels?)/.test(plat(t));
const NOMS_OUTILS = [...new Set([...OUTILS_METIERS.map(x => x.nom), 'Midjourney', 'DALL·E', 'DALL-E', 'Stable Diffusion', 'Canva', 'Photoshop', 'Illustrator', 'Premiere Pro', 'CapCut', 'DaVinci Resolve', 'Leonardo', 'Bing Image Creator', 'Adobe Firefly', 'Runway', 'Craiyon', 'Suno', 'Udio', 'Figma', 'After Effects', 'iMovie', 'Pika', 'NightCafe', 'Ideogram', 'Fotor', 'WordPress', 'Wix', 'Squarespace', 'Webflow', 'Shopify', 'GarageBand', 'FL Studio', 'Audacity', 'Google Sheets', 'Google Docs', 'Notion', 'MyHeritage', 'D-ID', 'LeiaPix'])].filter(n => n.length > 2);
const RE_NOMS = new RegExp(`(?<![\\p{L}\\d])(?:${NOMS_OUTILS.map(n => n.replace(/[.*+?^\${}()|[\]\\]/g, '\\$&')).join('|')})(?![\\p{L}\\d])`, 'giu');
/** Une réponse qui énumère des outils au lieu de donner la chose : deux noms différents suffisent. */
export const listeOutils = r => new Set((String(r || '').match(RE_NOMS) || []).map(x => x.toLowerCase())).size >= 2;
