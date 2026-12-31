// « Explication animée détaillée » : le scénario d'un petit dessin animé, écrit à partir des SEULS faits sourcés d'une réponse de Léo.
// La règle : rien d'inventé. Une scène du milieu porte UN fait lu sur une page (son texte et le numéro de sa source). Le cerveau peut
// seulement redire ce fait avec des mots plus simples ; chaque phrase est relue (fidele.mjs) et, au moindre nombre,
// nom propre, contraire, « ne… pas » ou « sauf » de trop ou en moins, elle est remplacée par le fait lui-même. Un contrôle par le code reste
// imparfait : chaque scène garde donc son fait lu, mot pour mot (fait.texte), et la page le montre sous la phrase. Une phrase simple qui
// ajoute seulement des mots est proposée (simple) : la page la montre à côté du fait, et c'est toi qui la prends.
// - veutAnimation, sujetAnimation : ce que tu as demandé.      - faitsDe(message)    : les faits sourcés d'une réponse.
// - sansCerveau(…)                : un scénario complet, par le code seul (le filet : il marche sans cerveau et hors ligne).
// Chaque scène reçoit aussi son tableau (metteur.mjs) : ce qu'il faut dessiner pour comprendre sans lire.
// - ecrireScenario(…)             : le même, redit plus simplement par le cerveau (celui du PC d'abord), relu phrase par phrase.
// - nettoyer(scenario)            : la liste blanche ; passe à chaque écriture, aussi sur ce qui vient de la page.
import { nombres } from '../reflexion.mjs';
import { requeteActualite, estActualite } from '../actualite.mjs';
import { sansAppel, site as nomSite } from '../sources.mjs';
import { toutesFiches } from '../dossier.mjs';
import { plat } from '../validite.mjs';
import { masquer } from '../memoire.mjs';
import { etape, signalEnCours, estArret, verifierArret } from '../flux.mjs';
import { fidele, pareil, bornes } from './fidele.mjs';
import { mettreEnScene, tableauSur, prudent, analyser, VERBES } from './metteur.mjs';
import { trouver, lisse, dure, connu } from './lexique.mjs';
import { lireDemande, sujetDe as sujetClair } from './demande.mjs';
import { motConnu } from '../orthographe/orthographe.mjs';

export { fidele };
export const QUI = ['leo', 'robot', 'humain'], TROUPE = { leo: 'Léo', robot: 'Robi', humain: 'Sam' };
export const ACTIONS = 'salue explique pointe reflechit content surpris marche saute montre'.split(' ');
export const DECORS = 'bureau classe ville nature espace maison labo marche'.split(' ');
export const OBJETS = 'rien ampoule loupe livre ordinateur telephone graphique fusee planete plante argent horloge carte document coeur engrenage marteau nuage soleil maison avion micro pile diplome balance cerveau bouclier'.split(' ');
export const FORMATS = ['large', 'haut'];
export const SCENES_MIN = 3, SCENES_MAX = 10, SCENES_SIMULATION = 18, TEXTE_MAX = 170, COURT_MAX = 38, FAITS_MIN = 2;
export const ID_OK = /^[\w-]{12}$/;

// ---------- Ce que tu demandes ----------
const POLI = String.raw`^\s*(?:(?:stp|svp|l[ée]o|ok|oui|alors|super|merci|et|maintenant|s.il te pla[iî]t)[\s,!:]+)*(?:(?:est-ce que )?(?:tu peux|peux-tu|pourrais-tu|tu pourrais)\s+|(?:je veux|j.aimerais|je voudrais) que tu\s+)?(?:me |m[’'])?(?:le |la |l[’'])?`;
const VERBE = String.raw`(?:montre[rsz]?|fai(?:s|re|tes|sse)|explique[rsz]?|raconte[rsz]?|met(?:s|tre|tez|tes)|transforme[rsz]?|cr[ée]{1,2}[rsz]?|pr[ée]pare[rsz]?|refai(?:s|re)|g[ée]n[èe]re[rsz]?|donne[rsz]?|dessine[rsz]?)`;
const PRONOMS = String.raw`(?:[- ](?:le|la|les|l|moi|nous|en|m[’']en))*`;
const ANIMATION = String.raw`(?:une?\s+|l[’'])?(?:petite?s?\s+|courte?s?\s+)?(?:animations?|dessins?[ -]anim[ée]s?|vid[ée]os? anim[ée]es?|explications? anim[ée]es?)(?:\s+(?:(?:plus|bien|tr[èe]s)\s+)?d[ée]taill[ée]e?s?)?`;
const CA = String.raw`(?:[çc]a|cela|tout [çc]a|(?:cette|ta|la) r[ée]ponse|ces faits|ce que tu (?:viens de dire|as dit))`;
const FIN = String.raw`\s*(?:stp|svp|s.il te pla[iî]t|merci)?\s*[.!?]*\s*$`;
export const RE = new RegExp(`${POLI}(?:${VERBE}${PRONOMS}\\s+(?:${CA}\\s+)?(?:(?:en|avec|sous forme d[e’']|par)\\s*)?${ANIMATION}(?:\\s+(?:de|sur|avec|pour)\\s+${CA})?|(?:en\\s+)?${ANIMATION}|anime[rsz]?(?:[- ](?:le|la|les|moi))*(?:\\s+${CA})?(?<=anime\\S*[- ](?:le|la|les)|${CA}))${FIN}`, 'iu');
// Les tournures ci-dessous, puis toutes les autres, fautes comprises (demande.mjs).
export const veutAnimation = brut => { const t = String(brut || ''); return !/^\s*(?:super|belle|bonne|jolie)\s+(?:explication|animation|vid)/iu.test(t) && (t.length <= 200 && RE.test(t) || lireDemande(t)?.sorte === 'clic'); };

const RE_SUR = new RegExp(`${POLI}(?:${VERBE}${PRONOMS}\\s+)?${ANIMATION}\\s+(?:sur|[àa] propos d(?:e|u|es)|pour (?:m[’']|me |nous )?expliquer|qui (?:m[’']|me |nous )?(?:explique|montre|raconte)|(?<article>de|du|des)(?= )|d[’'])\\s*(?<sujet>.+)$`, 'isu');
// « une animation de bienvenue », « … de chargement », « … d'anniversaire » : un genre d'animation, pas une chose à expliquer (« de la… », « du… », « des… » en sont).
const RE_GENRE = new RegExp(`${POLI}${VERBE}${PRONOMS}\\s+${ANIMATION}\\s+(?:de\\s+|d[’'])(?!(?:l[ea]s?|l[’']|une?|du|des|m(?:on|a|es)|t(?:on|a|es)|s(?:on|a|es)|notre|votre|nos|vos|ce(?:tte|s|t)?|qui)(?![\\p{L}])|[çc]a(?![\\p{L}])|cela)\\p{L}`, 'iu');
// « une animation de Naruto » : un nom propre, donc un sujet.
export const animationLibre = brut => { const t = String(brut || '').trim(), m = t.length <= 300 && !veutAnimation(t) && !AILLEURS.test(t) && RE_GENRE.exec(t); return !!m && !/\p{Lu}$/u.test(m[0]); };
const RE_EN = new RegExp(`${POLI}(?:explique|montre|raconte)[rsz]?(?:-(?:moi|nous)| moi| nous)?\\s+(?<sujet>.+?)\\s+(?:en|avec|sous forme d[e’'])\\s*${ANIMATION}${FIN}`, 'isu');
// Ce qui a déjà son chemin dans Léo (présentation animée, montage d'une vidéo jointe) ou n'est pas une explication (logo, site, 3D).
const AILLEURS = /pr[ée]sentation|pitch|r[ée]cap|montage|pi[èe]ce jointe|(?:cette|ma|mes|ces|ta|une|la) (?:vid[ée]os?|photos?|images?)(?![\p{L}])|logo|blender|remotion|canva|power ?point|diapo|css|javascript|react|bouton|site (?:web|internet)|page web|mon (?:site|projet|entreprise|profil)|ma (?:journ[ée]e|page|marque)|ce projet|https?:|[a-z]:\\|\.(?:mp4|mov|png|jpe?g|gif|blend)/iu;
// « fais-moi une animation sur la photosynthèse » → « la photosynthèse ». Sans sujet, ou si un autre parcours s'en occupe : null.
export function sujetAnimation(brut) {
  const t = String(brut || '').trim(), lu = lireDemande(t); if (lu?.sorte === 'sujet' && !animationLibre(t)) return lu.sujet;
  if (!t || t.length > 300 || veutAnimation(t) || AILLEURS.test(t) || animationLibre(t)) return null;
  const m = RE_SUR.exec(t) || RE_EN.exec(t); if (!m) return null;
  const s = m.groups.sujet.replace(/[\s,]*(?:stp|svp|s.il te pla[iî]t|merci)?[\s.!?]*$/iu, '').replace(/^[«"\s]+|[»"\s]+$/g, '').trim();
  if (s.replace(/[^\p{L}\p{N}]/gu, '').length < 2 || new RegExp(`^${CA}$`, 'iu').test(s) || /^une?\s.+\squi\s/iu.test(s)) return null; // « un chat qui saute » : un dessin, pas une explication
  return `${{ du: 'le ', des: 'les ' }[m.groups.article?.toLowerCase()] || ''}${s}`.slice(0, 160);
}

// ---------- Des textes propres ----------
export const propre = t => String(t ?? '').replace(/\(lien retiré[^)]*\)/g, ' ').replace(/\[([^\]\n]{1,300})\]\([^)\s]*\)/g, '$1').replace(/https?:\/\/\S+/gi, ' ').replace(/<\/?[a-z][^>]{0,300}>/gi, ' ').replace(/\*\*|__|`+/g, '').replace(/[\u0000-\u001f\u007f\u2028\u2029]/g, ' ').replace(/\s+/g, ' ').replace(/\s+([,.])/g, '$1').trim();
export const majuscule = t => t.replace(/^[«"“\s]*\p{Ll}/u, x => x.toUpperCase());
const finir = t => (/[.!?…][»”")]*$/.test(t) ? t : `${t.replace(/[\s,;:]+$/, '')}.`);
const couperMot = (t, n) => { if (t.length <= n) return t; const c = t.slice(0, n - 1); return `${c.slice(0, Math.max(c.lastIndexOf(' '), Math.floor(n * .5))).replace(/[\s,;:(–—-]+$/, '')}…`; };
// Les mots qu'on ne perd pas en raccourcissant, et que le cerveau ne peut ni enlever ni ajouter.
const NEGATION = /(?<![\p{L}])(?:ne|n[’']|pas|jamais|aucune?s?|rien|ni|sans|nul(?:le)?|non)(?![\p{L}])|(?<![\p{L}])n[’'](?=\p{L})/iu;
const DOUTE = /(?<![\p{L}])(?:pourrai\p{L}*|peut-[êe]tre|peu(?:t|vent)|serai(?:t|ent)|aurai(?:t|ent)|devrai\p{L}*|semble\p{L}*|probable\p{L}*|possible\p{L}*|estim\p{L}*|pr[ée]voi\p{L}*|pr[ée]vu\p{L}*|risqu\p{L}*|selon|d[’']apr[èe]s|environ|presque|pr[èe]s de|jusqu[’']?\p{L}*|au moins|au plus|plus de|moins de|parfois|souvent|certain\p{L}*|confirmer)(?![\p{L}])/iu;
const EXCEPTION = /(?<![\p{L}])(?:sauf|mais|except\p{L}*|hors|hormis|seulement|uniquement|[àa] condition|sous r[ée]serve|si|s[’']ils?|cependant|toutefois|pourtant|en revanche|que)(?![\p{L}])/iu;
const nuance = t => NEGATION.test(t) || DOUTE.test(t) || EXCEPTION.test(t);
// Raccourcit à une fin de phrase ou de proposition, jamais en perdant un « sauf », un « ne… pas » ou un « peut-être ». Sinon : « … ».
export function raccourcir(texte, max = TEXTE_MAX) {
  let t = propre(texte); if (t.length <= max) return t;
  const sansParenthese = t.replace(/\s*\(([^()]*)\)/g, (m, d) => (nuance(d) ? m : '')); if (sansParenthese.length <= max) return sansParenthese; t = sansParenthese;
  const coupes = [...t.matchAll(/[;,.!?](?=\s)|\s(?=(?:et|puis|afin|car|parce|tandis|alors que|apr[èe]s|avant|[–—-])\s)/gu)].map(m => m.index).filter(i => i >= max * .35 && i < max).reverse();
  for (const c of coupes) if (!nuance(t.slice(c))) return `${t.slice(0, c).replace(/[\s,;:]+$/, '')}.`;
  return couperMot(t, max);
}

// Une adresse qu'on peut ouvrir : « https://banque.fr@mechant.org » mène chez mechant.org en se faisant passer pour la banque. Jamais.
export function adresseSure(u) {
  const t = String(u ?? ''); if (!/^https?:\/\/[^\s"'<>\\]+$/i.test(t) || t.length > 2000) return false;
  try { const x = new URL(t); return !x.username && !x.password && !/^[^/]*@/.test(t.replace(/^https?:\/\//i, '').split(/[?#]/)[0]); } catch { return false; }
}

// ---------- Les faits d'une réponse ----------
// Comment les renvois sont numérotés (vérifié dans sources.mjs, reflexion.mjs et approfondie.mjs) :
// - réponse sourcée, actualité, version simplifiée : le [n] du texte est le « n » de m.sources (finaliserReponse garde la place dans la
//   liste des pages lues ; il peut donc y avoir des trous : seules les pages citées sont gardées, avec [2] et [4] par exemple) ;
// - recherche approfondie : le [n] du texte est la place dans dossier.sources (1, 2, 3…), et chaque fait d'une fiche porte le même numéro.
//   m.sources n'en garde que cinq dans la discussion : pour les autres, on lit dossier.sources.
// Le texte d'une discussion enregistrée n'a plus de retours à la ligne (sessions.mjs, court) : on découpe aussi sans eux.
const ABREGE = /(?:^|[\s(«])(?:M|Mme|Mlle|Dr|Pr|St|art|env|p|ex|etc|vol|n°?|no|chap|fig|av|apr|J|C|\p{Lu})\.$/u;
export function phrases(t) {
  const out = []; let debut = 0;
  for (const m of t.matchAll(/[.!?…]+[»”")]*(?=\s+[\p{Lu}\d«"“(])/gu)) { const fin = m.index + m[0].length; if (ABREGE.test(t.slice(debut, fin))) continue; out.push(t.slice(debut, fin)); debut = fin; }
  out.push(t.slice(debut)); return out.map(x => x.trim()).filter(Boolean);
}
const lignes = t => t.split(/\n+|(?<=[.!?:…)\]*])\s+[-•]\s+/).map(x => x.replace(/^\s*(?:[-*•]\s+|\d{1,2}[.)]\s+|#{1,6}\s+)/, '').trim()).filter(Boolean);
const RENVOI = /\[(\d{1,3})\](?!\()/;
const ETIQUETTE = /^\s*(?:\*\*[^*\n]{2,40}:\s*\*\*|\*\*(?:ouvert|bient[ôo]t ouvert|pas encore ouvert|[àa] confirmer|ferm[ée])\*\*(?=\s*$))\s*/iu;
const BORD = /^(?:[\s,;:.–—-]+|(?:et|mais|puis|tandis que|alors que|enfin)\s+)+/iu;
const HABILLAGE = /^(?:Commence par|À regarder|La plus proche\s*:|La plus sérieuse à vérifier\s*:|À faire\s*:|\(?date non trouvée\)?)\s+/iu;
// Une phrase de Léo sur lui-même, une question, un bout de phrase accroché au mot d'avant (« qui… », « dont… ») : pas un fait.
export const PAS_UN_FAIT = /\?\s*$|(?<![\p{L}])j[’']ai (?:trouv|lu|cherch|compris|pas)|^(?:j[e’']|voici|qui|que|dont|ce qui|ce que|o[uù]|auquel|laquelle|lequel)(?![\p{L}])/iu;
// « Elle fait aussi… » : la phrase d'avant dit de qui on parle. (« Il faut », « il y a » se comprennent seuls.)
export const PRONOM = /^(?:elles?|ils?(?! (?:faut|y a|existe|est (?:possible|interdit|conseillé|recommandé)|s[’']agit|pleut|reste))|cel(?:a|ui-ci|le-ci)|ce(?:ux-ci|lles-ci|tte derni[èe]re)|ce dernier|en [ée]change|c[’']est)(?![\p{L}])/iu;
// Le temps passe : « encore 20 jours » sera faux demain, la date limite reste vraie.
const ephemere = t => t.replace(/\s*\((?:encore \d+ jours?|dernier jour aujourd[’']hui)\)/giu, '');
const jetons = t => new Set(plat(t).match(/[a-z0-9]{4,}/g) || []);
export const semblable = (a, b) => { const x = jetons(a), y = [...jetons(b)], na = nombres(a), nb = nombres(b); if (![...na].every(k => nb.has(k)) && ![...nb].every(k => na.has(k))) return false; if (!x.size || !y.length) return plat(a) === plat(b); return y.filter(m => x.has(m)).length / Math.min(x.size, y.length) > .75; };

function citees(texte) {
  const t = String(texte || '').replace(/```[\s\S]*?(?:```|$)/g, ' '), premier = RENVOI.exec(t); if (!premier) return [];
  const out = [], tete = t.slice(0, premier.index);
  // Une liste de pages écrite par Léo (« … : [1] titre, extrait [2] titre… ») : le renvoi est DEVANT ce qu'il cite.
  if (!tete.trim() || /:\s*$/.test(tete) && /^\[\d+\]\s+[\p{Lu}\d«(]/u.test(t.slice(premier.index))) {
    for (const bout of t.slice(premier.index).split(/(?=\[\d{1,3}\](?!\()\s)/)) { const m = RENVOI.exec(bout); if (m) out.push({ n: Number(m[1]), bloc: bout.slice(m[0].length).split(/\n{2,}/)[0].trim() }); }
    return out;
  }
  for (const ligne of lignes(t)) {
    let fin = 0;
    for (const m of ligne.matchAll(/((?:\s*\[\d{1,3}\](?!\())+)\s*[.!?…;,]?/g)) {
      const avant = ligne.slice(fin, m.index), suite = fin > 0; fin = m.index + m[0].length;
      const l = phrases(propre(avant.replace(ETIQUETTE, ''))), p = l.length > 1 && PRONOM.test(l.at(-1)) && l.slice(-2).join(' ').length <= 260 ? l.slice(-2).join(' ') : l.at(-1); if (!p) continue;
      out.push({ n: Number(RENVOI.exec(m[1])[1]), texte: suite ? p.replace(BORD, '') : p });
    }
  }
  return out;
}
// « Les causes du changement climatique - Climate Action », « … ? | Météo-France », « Système politique américain : comment ça marche » : le nom d'une page, pas ce qu'elle dit.
const TITRE_DE_PAGE = /\s\|\s|\?|GRATUITEMENT|^(?:EN )?DIRECT(?!\p{L})|^cet article (?:concerne|est une [ée]bauche)|(?<!\p{L})(?:d[ée]couvrez|abonnez)(?!\p{L})|[Aa]ller au contenu|encyclop[ée]die libre|^©|^(?:Supposons|Imaginons)|(?:\.\.\.|…)$/u;
const SIGNATURE = /\s[-–—]\s(?:\p{Lu}[^-–—.]{1,45}|[^-–—\s]+\.\p{L}{2,3})\.?$/u, ANNONCE = /:\s*(?:comment|pourquoi|le guide|guide|d[ée]finition|tout savoir)(?!\p{L})[^.]{0,60}\.?$/iu;
// Une phrase dit quelque chose : il lui faut un verbe. « Le cœur bat 100 000 fois par jour - Inserm » en a un, « Les causes du climat - Un site » n'en a pas.
const aVerbe = t => /(?<!\p{L})(?:est|sont|a|ont|[ée]tait|[ée]taient|fut|peut|peuvent|doi(?:t|vent)|fait|font|va|vont|devien(?:t|nent)|permet(?:tent)?|compte(?:nt)?|bat(?:tent)?|vote(?:nt)?|demeure(?:nt)?|reste(?:nt)?|contien(?:t|nent)|produi(?:t|sent)|existe(?:nt)?|signifie|d[ée]signe(?:nt)?)(?!\p{L})/iu.test(t) || analyser(t).gestes.length > 0;
const nomDePage = t => TITRE_DE_PAGE.test(t) || SIGNATURE.test(t) && !aVerbe(t.replace(SIGNATURE, '')) || ANNONCE.test(t) && !aVerbe(t.replace(ANNONCE, ''));
// Une page en anglais ou en allemand au milieu d'une explication en français : on ne la lit pas à voix haute telle quelle.
export const PAS_FRANCAIS = t => (t.match(/(?<![\p{L}-])(?:the|and|was|were|is|are|of|with|for|by|from|ist|und|der|das|nicht)(?![\p{L}-])/giu) || []).length > 2 && (t.match(/(?<!\p{L})(?:le|la|les|de|des|un|une|est|et|en|dans|pour|par|que|qui|sur|du|au|aux|sont|ont|beaucoup)(?!\p{L})/giu) || []).length < 2;
// → [{ n, texte, source: { n, url, titre, site } }], 12 au plus, sans doublon. message : { texte, sources?, dossier? }.
export function faitsDe(message, { max = 12 } = {}) {
  const m = message || {}, d = m.dossier, web = s => adresseSure(s?.url);
  const vers = s => ({ n: Number(s.n), url: String(s.url), titre: propre(s.titre) || nomSite(s.url), site: propre(s.site) || nomSite(s.url) });
  const duTexte = n => { const s = (m.sources || []).find(x => Number(x?.n) === n) || d?.sources?.[n - 1]; return web(s) ? vers({ ...s, n }) : null; };
  const duDossier = n => { const s = (d?.sources || []).find(x => Number(x?.n) === n); return web(s) ? vers(s) : null; };
  const faits = [], pris = new Map(); // adresse → numéro : une page garde un seul numéro, deux pages n'ont jamais le même
  const ajouter = (brut, source) => {
    if (!source || faits.length >= max) return false;
    let t = propre(ephemere(String(brut || ''))).replace(HABILLAGE, '').replace(BORD, '').replace(/\[\d{1,3}\]/g, '').trim();
    if (t.length > 260) t = raccourcir(t, 260);
    if (t.length < 20 || t.split(' ').length < 3 || nomDePage(t) || PAS_FRANCAIS(t) || /[,;:]?\s(?:et|ou|de|du|des|la|le|les|un|une|en|pour|par)$/iu.test(t) || PAS_UN_FAIT.test(t) || /…$/.test(t) && t.length < 60 || !/\p{L}{3}/u.test(t)) return false;
    t = majuscule(masquer(t)); if (faits.some(f => semblable(f.texte, t))) return false;
    if (!pris.has(source.url)) { let n = source.n; while ([...pris.values()].includes(n)) n++; pris.set(source.url, n); }
    const n = pris.get(source.url), avant = faits.at(-1); faits.push({ n, texte: t, source: { ...source, n }, ...(avant && PRONOM.test(t) ? { suite: avant.texte } : {}) }); return true;
  };
  for (const c of citees(m.texte)) {
    const s = duTexte(c.n); if (!s) continue;
    if (c.texte) { ajouter(c.texte, s); continue; }
    // « 22 décembre 2026 : Titre Extrait. » : les phrases entières de l'extrait, deux au plus ; à défaut, le titre avec sa date.
    const date = /^(?:\(date non trouvée\)|(\d{1,2}(?:er)? \p{L}+ \d{4})\s*:)\s*/u.exec(c.bloc), corps = c.bloc.slice(date?.[0].length || 0), titre = s.titre;
    const reste = corps.startsWith(titre) ? corps.slice(titre.length) : corps.includes('\n') ? corps.slice(corps.indexOf('\n')) : corps;
    let k = 0; for (const p of phrases(propre(reste))) if (k < 2 && /[.!»”]$/.test(p) && /^[\p{Lu}\d«“"]/u.test(p) && ajouter(p, s)) k++;
    if (!k) ajouter(`${date?.[1] ? `${date[1]} : ` : ''}${titre}`, s);
  }
  // Un dossier : ses fiches portent déjà des faits lus sur les pages, avec leur numéro. Elles complètent un texte trop court.
  if (faits.length < 4 && d) {
    const fiches = toutesFiches(d).filter(f => f.statut !== 'ferme' && !f.reserve), de = (x, nom = '') => x?.texte && ajouter(nom && !plat(x.texte).includes(plat(nom).slice(0, 20)) ? `${nom} : ${x.texte.charAt(0).toLowerCase()}${x.texte.slice(1)}` : x.texte, duDossier(x.n));
    if (d.genre === 'ouverture') {
      for (const f of fiches.slice(0, 5)) if (f.statutTexte && f.lien?.url) { const s = (d.sources || []).find(x => x.url === f.lien.url); ajouter(`${f.nom} : ${f.statutTexte}`, s && web(s) ? vers(s) : null); }
      for (const f of fiches.slice(0, 3)) { de(f.montant, f.nom); de(f.conditions?.[0], f.nom); }
    } else for (const rang of [0, 1]) for (const f of fiches.slice(0, 7)) de(f.points?.[rang]);
  }
  return faits;
}
// Les pages que ces faits citent, dans l'ordre de leur numéro.
export const sourcesDe = faits => [...new Map((faits || []).map(f => [f.n, f.source])).values()].filter(Boolean).sort((a, b) => a.n - b.n);

// ---------- L'image d'un fait (mots-clés, sans cerveau) ----------
const IMAGES = [ // [mots (sans accents), objet, décor]
  ['bourses?|etudiant\\w*|universit\\w*|master|licence|diplom\\w*|scolar\\w*|ecoles?|eleves?|formation|scholarship\\w*', 'diplome', 'classe'],
  ['visas?|passeports?|candidat\\w*|formulaires?|inscri\\w*|dossiers?|contrats?|documents?|certificats?', 'document', 'bureau'],
  ['fusees?|lanceurs?|decoll\\w*', 'fusee', 'espace'], ['espace|spatial\\w*|planetes?|lune|mars|orbite|astronaut\\w*|nasa|etoiles?|galaxie\\w*', 'planete', 'espace'],
  ['plantes?|photosynthese|feuilles?|arbres?|forets?|agricol\\w*|agricult\\w*|cultures?|graines?|racines?|vegeta\\w*|recoltes?|chlorophylle', 'plante', 'nature'],
  ['soleil|solaires?|lumiere|lumineu\\w*|rayons?|chaleur|canicule', 'soleil', 'nature'],
  ['nuages?|pluies?|meteo|vapeur|orages?|climat\\w*|co2|atmosphere|neige|temperatures?|gaz|oxygene|air', 'nuage', 'nature'],
  ['batteries?|piles?|electri\\w*|energie\\w*|recharge\\w*|courant', 'pile', 'labo'],
  ['lois?|justice|droits?|tribuna\\w*|reglement\\w*|parlement|interdi\\w*|autoris\\w*|juges?|amendes?', 'balance', 'ville'],
  ['securite|prote\\w*|pirat\\w*|cyber\\w*|vaccin\\w*|immunit\\w*|defense|arnaques?', 'bouclier', 'bureau'],
  ['sante|coeur|sang|medecins?|maladies?|hopita\\w*|patients?|medic\\w*|cancer|corps', 'coeur', 'labo'],
  ['ia|intelligence artificielle|cerveaux?|neurones?|modeles? (?:de langage|d.ia|libres?)|chatgpt|agents? (?:d.)?ia|apprentissage', 'cerveau', 'labo'],
  ['robots?|machines?|usines?|moteurs?|industri\\w*|mecani\\w*|automati\\w*|autonomes?|agents?', 'engrenage', 'labo'],
  ['ordinateurs?|logiciels?|numeri\\w*|internet|sites?|donnees|informati\\w*|programm\\w*|code|en ligne|modeles?', 'ordinateur', 'bureau'],
  ['telephones?|smartphones?|mobiles?|applis?|applications?|whatsapp|sms', 'telephone', 'ville'],
  ['argent|euros?|dollars?|fcfa|prix|couts?|coutent?|salaires?|econom\\w*|investi\\w*|financ\\w*|budgets?|banqu\\w*|milliards?|bourse|actions|taxes?|impots?|montants?', 'argent', 'ville'],
  ['magasins?|commerc\\w*|vend\\w*|ventes?|clients?|produits?|achet\\w*|consommat\\w*|marches?|aliment\\w*|fruits?|legumes?', 'argent', 'marche'],
  ['avions?|aeroports?|voyag\\w*|vols?|touris\\w*', 'avion', 'ville'], ['maisons?|logements?|loyers?|famil\\w*|cuisine|chambres?|habita\\w*', 'maison', 'maison'],
  ['constru\\w*|repar\\w*|batiments?|chantiers?|outils?|fabriqu\\w*', 'marteau', 'ville'],
  ['scientifiques?|chercheu\\w*|recherches?|etudes?|decouv\\w*|analys\\w*|observ\\w*|enquetes?', 'loupe', 'labo'],
  ['annonc\\w*|declar\\w*|discours|interview\\w*|president\\w*|ministre\\w*|chansons?|musique', 'micro', 'ville'],
  ['livres?|histoire|auteurs?|rapports?|publi\\w*|definition|mots?|langues?', 'livre', 'classe'],
  ['hausses?|baisses?|augment\\w*|diminu\\w*|croissance|chiffres?|statisti\\w*|sondages?|record|pour cent', 'graphique', 'bureau'],
  ['dates?|delais?|jusqu.\\w*|depuis|siecles?|annees?|heures?|minutes?|calendrier|limite', 'horloge', 'bureau'],
  ['pays|villes?|regions?|frontieres?|continents?|afrique|europe|asie|amerique|cameroun|canada|france|belgique', 'carte', 'ville'],
  ['idees?|invent\\w*|innov\\w*|solutions?|astuces?', 'ampoule', 'labo'],
].map(([mots, objet, decor]) => ({ re: new RegExp(`(?<![a-z0-9])(?:${mots})(?![a-z0-9])`, 'g'), objet, decor }));
const imagesPour = t => { const p = plat(t).replace(/[’`]/g, "'"); return IMAGES.map((x, i) => ({ ...x, i, k: (p.match(x.re) || []).length })).filter(x => x.k).sort((a, b) => b.k - a.k || a.i - b.i); };
const DECORS_LIBRES = ['classe', 'bureau', 'maison', 'ville'];
// Un sujet grave (morts, guerre, maladie…) : personne ne saute ni ne fait la fête à l'écran, même si le cerveau l'a demandé.
const GRAVE = /(?<![a-z])(?:mort\w*|deces|decede\w*|tues?|tuee?s?|meurtr\w*|victimes?|guerres?|attentats?|attaques?|cancer|suicid\w*|viols?|violences?|accidents?|bless\w*|epidemi\w*|famines?|seismes?|catastroph\w*|otages?|genocid\w*|esclav\w*|deuil)(?![a-z])/;
const SOBRES = ['explique', 'pointe', 'reflechit', 'montre'];
const actionPour = (t, chiffre, i, grave) => {
  const p = plat(t);
  if (grave) return chiffre ? 'montre' : ['explique', 'pointe', 'reflechit'][i % 3];
  if (/record|jamais vu|incroyable|geant|immense|soudain|surpris/.test(p)) return 'surpris';
  if (chiffre) return 'montre';
  if (/(?<![a-z])(?:peut-etre|pourrai\w*|question|pourquoi|etud\w*|cherch\w*|confirmer)(?![a-z])/.test(p)) return 'reflechit';
  if (/(?<![a-z])(?:reussi\w*|gagn\w*|succes|gratuit\w*|guer\w*|amelior\w*|victoire)(?![a-z])/.test(p) && !NEGATION.test(t)) return 'content';
  return ['explique', 'pointe', 'marche'][i % 3];
};

// Le chiffre à montrer en grand, recopié tel quel du fait. Un pourcentage passe avant une somme, puis une quantité, puis une année.
const NB = String.raw`(?<![\p{L}\p{N}.,])\d{1,3}(?:[ .\u00a0\u202f]\d{3})+(?:,\d+)?|(?<![\p{L}\p{N}.,])\d+(?:[.,]\d+)?`;
const UNITES = [String.raw`\s?%|\spour ?cents?`, String.raw`(?:\s(?:millions?|milliards?|mille))?\s?(?:€|\$|£|FCFA|F\s?CFA|euros?|dollars?|francs?)`, String.raw`\s(?:millions?|milliards?)`, String.raw`\s?h(?:\s?\d\d)?`, String.raw`\s?(?:°C|km\/h|km²|km|kg|m²|GW|MW|kWh)|\s(?:fois|ans|jours|heures|minutes|secondes|mois|semaines|degr[ée]s|tonnes|litres|m[èe]tres|personnes|pays|habitants)`]
  .map(u => new RegExp(`(?:${NB})(?:${u})(?![\\p{L}\\p{N}])`, 'u'));
// Ce qui entoure ce nombre et en change le sens : sa borne, son signe, l'autre bout de l'intervalle. Trop long pour le grand chiffre : ''.
const BORNE = /(?<![\p{L}])(?<b>moins d(?:e |[’'])|plus d(?:e |[’'])|au moins |au plus |au maximum |au minimum |jusqu[’'](?:à |en |au |aux )|à partir de |au-delà de )$/iu, BORNE_APRES = /^[^.,;:!?()\d]{0,24}?(?<![\p{L}])(au moins|au plus|au maximum|au minimum|maximum|minimum)(?![\p{L}])/iu;
const FAUSSE_SEUL = /(?<![\p{L}])(?:pas|dépass\p{L}*|sous|dessous d[eu]|dessus d[eu]|supérieure?s? à|inférieure?s? à|maximum|minimum|maximum de|minimum de|sauf|ni|fois)\s(?:les |la |le |l[’'])?$/iu;
const AUTRE_BOUT = new RegExp(String.raw`(?<entre>(?<!\p{L})entre\s)?(?<signe>(?<![\p{L}\p{N}])[-−–])?(?<n>${NB})(?<u>\s?(?:%|€|°C|\p{L}{1,9}))?(?<mot>\s?[-–]|\s(?:à|et|ou)\s)$`, 'iu');
const SUITE = new RegExp(String.raw`^\s(?<mot>à|ou|et)\s(?<n>[-−–]?(?:${NB})(?:\s?(?:%|€|°C|\p{L}+))?)`, 'u');
export function chiffreDe(texte) {
  const t = String(texte || '');
  for (const re of UNITES) {
    const m = re.exec(t); if (!m || m[0].length > 16) continue;
    let c = m[0].trim(), avant = t.slice(0, m.index); const apres = t.slice(m.index + m[0].length);
    if (/(?<![\p{L}\p{N}.)%°])[-−–]$/u.test(avant)) { c = `−${c}`; avant = avant.slice(0, -1); } else if (/°/.test(c) && /(?<!(?:au|de|pas) )(?<!\p{L})moins $/iu.test(avant)) { c = `−${c}`; avant = avant.replace(/moins $/i, ''); }
    const bout = AUTRE_BOUT.exec(avant), suite = SUITE.exec(apres), g = bout?.groups;
    if (g && (g.mot.trim() !== 'et' || g.entre)) { const lien = /et/.test(g.mot) ? ' à ' : /ou|à/.test(g.mot) ? g.mot : '-'; c = `${g.signe ? '−' : ''}${g.n}${/%|€|°/.test(g.u || '') && !c.endsWith(g.u.trim()) ? g.u : ''}${lien}${c}`; avant = avant.slice(0, bout.index); }
    else if (suite && (suite.groups.mot !== 'et' || /(?<!\p{L})entre $/iu.test(avant)) && c.endsWith(suite.groups.n.replace(/^[-−–]?[\d.,\s]+/, ''))) c = `${c} ${suite.groups.mot === 'et' ? 'à' : suite.groups.mot} ${suite.groups.n.replace(/^[-–]/, '−')}`;
    const borne = BORNE.exec(avant)?.groups.b || (BORNE_APRES.exec(apres) ? `${BORNE_APRES.exec(apres)[1]} ` : '');
    if (borne) c = `${borne.toLowerCase()}${c}`; else if (FAUSSE_SEUL.test(avant)) return '';
    return c.length <= 16 ? c : '';
  }
  const date = /(?<![\p{L}\p{N}])(\d{1,2}(?:er)? )?((?:janvier|février|mars|avril|mai|juin|juillet|août|septembre|octobre|novembre|décembre) (?:1[0-9]|20)\d\d)(?!\d)/iu.exec(t);
  if (date) return date[0].length <= 16 ? date[0] : date[2];
  const dizaine = /(?<!\p{L})années (?:1[0-9]|20)?\d0(?!\d)/iu.exec(t); if (dizaine) return dizaine[0].toLowerCase(); // « années 1970 », pas « 1970 »
  return /(?<![\p{L}\p{N}.,])(?:1[0-9]|20)\d\d(?![\p{L}\p{N}]|[.,]\d)/u.exec(t)?.[0] || '';
}
// Ce chiffre est-il bien celui du fait (même borne, même signe) ? Écrit par toi, il peut avoir d'autres espaces ou un autre tiret.
export function chiffreJuste(chiffre, fait) {
  const c = pareil(chiffre), f = pareil(fait); if (!c) return true; if (/^\d{4}$/.test(c) && f.includes(`annees ${c}`)) return false; if (c === pareil(chiffreDe(fait))) return true;
  const bc = bornes(c), bf = bornes(f), brut = c.replace(/^(?:moins de|plus de|au moins|au plus|jusqu'a|au maximum|au minimum|a partir de|au-dela de|environ) /, '');
  return !!bc.size && f.includes(brut) && [...bc].every(([n, l]) => bf.has(n) && [...l].every(x => bf.get(n).has(x)));
}

// 2 à 6 mots en grand, sans couper une idée en deux : pas de mot de liaison à la fin, et jamais « Le vaccin protège tout le monde » quand
// la suite dit « sauf… ». Dans ce cas : « Ce que dit lemonde.fr », neutre et vrai.
const LIAISON = /^(?:le|la|les|l[’']|un|une|des?|du|d[’']|et|ou|à|a|au|aux|en|pour|par|sur|sous|avec|sans|que|qu[’']|qui|dont|où|est|sont|ont|était|sera|peut|plus|moins|très|trop|se|s[’']|son|sa|ses|leurs?|ce|cette|ces|dans|comme|ainsi|grâce|entre|vers|chez|depuis|selon|quand|lorsque|parce|afin|si|pendant|contre|durant|jusque|autour|lors|presque|environ|ne|n[’']|il|elle|ils|elles|on|y|car|si|mais|puis|:|–|-|h|%|\d[\d.,]*)$/iu;
// Une phrase trop longue pour un titre : on garde de qui ou de quoi elle parle (« Le système immunitaire apprend alors… » → « Le système
// immunitaire »). Une phrase qui commence par « Il », « Elle »… n'a pas de titre : le texte dit déjà tout.
const VERBE_TITRE = /^(?:est|sont|était|étaient|a|ont|avait|sera|seront|peut|peuvent|doit|doivent|va|vont|fait|font|permet|permettent|prend|prennent|apprend|apprennent|devient|deviennent|reste|restent|donne|donnent|aide|aident|prépare|préparent|fabrique|fabriquent|montre|montrent|utilise|utilisent|contient|contiennent|produit|produisent|absorbe|absorbent|transforme|transforment|protège|protègent|dure|durent|représente|représentent|compte|comptent|coûte|coûtent|passe|passent|vient|viennent|commence|commencent|met|mettent|garde|gardent|sert|servent|joue|jouent|déclenche|déclenchent|provoque|provoquent|persiste|persistent|désigne|désignent|vise|visent|reçoit|reçoivent|existe|existent|se|s[’']\p{L}+|n[’']\p{L}+|ne)$/iu;
const sujetDe = garde => { const i = garde.findIndex((m, k) => k > 1 && VERBE_TITRE.test(m)); return i > 0 ? garde.slice(0, i) : garde; };
export function courtDe(texte, source = null) {
  const neutre = () => couperMot(source?.site ? `Ce que dit ${source.site}` : 'Ce qu’on sait', COURT_MAX);
  const sansDate = x => x.replace(/^(?:(?:le |en |depuis |au )?(?:\d{1,2}(?:er)? )?(?:\p{L}+ )?\d{4}\s*[:,]\s*)/iu, '');
  let t = sansDate(propre(texte)); const nom = /^([^:]{2,38}?)\s*:\s/.exec(t);
  if (nom && nom[1].split(' ').length >= 2 && nom[1].split(' ').length <= 6) return majuscule(nom[1].trim());
  if (nom) t = sansDate(t.slice(nom[0].length)); // « OpenAI : le 22 décembre, l'entreprise… » : un seul mot ne dit rien
  // « Selon OpenAI, … » : c'est lui qui le dit, on garde ça. « En échange, … », « Une étude montre que … » : on passe à la suite.
  const dit = /^((?:selon|d[’']après) [^,]{2,30}),/iu.exec(t); if (dit && dit[1].length <= COURT_MAX && dit[1].split(' ').length <= 6) return majuscule(dit[1]);
  t = t.replace(/^(?:en|par|de|depuis|ainsi|enfin|ensuite|aujourd[’']hui|au|à|dans|pour|avec|le \d+|chaque)(?![\p{L}])[^,]{0,26},\s+/iu, '').replace(/^(?:une|des|cette|la|les|le) [^,.]{3,30}? (?:montre|montrent|dit|disent|révèle|révèlent|indique|indiquent|explique|expliquent) qu(?:e |[’'])/iu, '');
  const mots = t.replace(/[.!?…]+$/, '').split(' '), garde = [];
  for (const m of mots) { if (garde.length >= 6 || [...garde, m].join(' ').length > COURT_MAX) break; garde.push(m); if (/[,;:]$/.test(m)) break; }
  const entier = garde.length === mots.length;
  if (!entier) while (garde.length && LIAISON.test(garde.at(-1).replace(/[,;:]$/, ''))) garde.pop();
  const court = garde.join(' ').replace(/[\s,;:.]+$/, ''), reste = mots.slice(garde.length).join(' ').split(/[,;:]\s/)[0]; // la même proposition
  if (garde.length < 2 || !entier && (NEGATION.test(reste) && !NEGATION.test(court) || DOUTE.test(reste) && !DOUTE.test(court) || /(?<!\p{L})(?:sauf|except\p{L}*|hormis|seulement|uniquement)(?!\p{L})/iu.test(reste))) return neutre();
  if (!entier && /^(?:il|elle|ils|elles|on|cela|ça|ce|c[’'])(?![\p{L}])/iu.test(court)) return '';
  return majuscule(entier ? court : sujetDe(court.split(' ')).join(' '));
}

// Un mot remplacé dans une citation est entre crochets (« [Le virus] ne peut pas… », faits.mjs) : la phrase dite ne les a pas.
const nu = t => String(t ?? '').replace(/\[([^\]\d][^\]]*)\]/g, '$1');

// ---------- Le scénario par le code seul ----------
const ORDRE = /^\s*(?:(?:peux-tu|tu peux|stp|l[ée]o)[\s,]+)*(?:re)?cherche[rz]?(?:[- ]moi)?\s*(?:[çc]a\s+|des sources\s+)?(?:(?:sur (?:le )?(?:web|internet)|en ligne)\s*)?:?\s*|^\s*recherche approfondie\s*(?:sur|:)?\s*|^\s*(?:fais|lance)[^:]{0,20}recherche approfondie\s*(?:sur|:)?\s*/iu;
const INTERROGE = /^(?:qui|que|quoi|qu[’']|quels?|quelles?|quand|o[uù]|comment|combien|pourquoi|est-ce|y a-t-il|c[’']est quoi|[àa] quoi|faut-il|peut-on|doit-on)(?![\p{L}])/iu;
// « Explique moi la politique aux etats unis » → « la politique aux États-Unis » : l'ordre donné à Léo n'est ni le titre ni le sujet.
const EXPLIQUE = /^\s*(?:(?:stp|svp|l[ée]o|bonjour|salut|bonsoir|peux[- ]tu|tu peux|pourrais[- ]tu)[\s,]+)*(?:m[’' ])?(?:e[sx]pli(?:qu|k|c)|parle|raconte)\p{L}*[\s-]/iu;
export const questionPropre = q => { const t = propre(sansAppel(masquer(String(q || '')))).replace(ORDRE, '').replace(/[\s?!.]+$/, '').trim(); return EXPLIQUE.test(t) ? sujetClair(t) : t; };
function sceneQuestion(q, sujet) {
  const t = questionPropre(q), demande = /\?\s*$/.test(String(q || '')) || INTERROGE.test(t), quoi = propre(sujet) || t || 'ce sujet', im = imagesPour(`${t} ${sujet || ''}`)[0];
  const texte = demande && t ? `${majuscule(couperMot(t, TEXTE_MAX - 8))} ?` : `Léo, explique-moi ${/^(?:le|la|les|l[’']|un|une|des|ce|cette|ces|comment|pourquoi)(?![a-zà-ÿ])/i.test(quoi.replace(/^explique\S*\s+/i, '')) ? '' : ': '}${couperMot(quoi.replace(/^explique\S*\s+/i, ''), TEXTE_MAX - 30)}.`;
  const theme = sujet || (estActualite(String(q || '')) ? requeteActualite(t) : t), sans = majuscule(t.replace(/^(?:comment|pourquoi)\s+(?=(?:l[ea]s?|l[’']|une?|des)(?![a-zà-ÿ]))/i, '')), court = demande && t.length > COURT_MAX && sans.length <= COURT_MAX ? sans : courtDe(theme); // « Comment les abeilles » serait coupé : « Les abeilles fabriquent le miel »
  return { qui: 'humain', action: 'reflechit', decor: im?.decor || 'bureau', objet: im?.objet || 'loupe', texte, court: /^Ce qu/.test(court) ? couperMot(majuscule(quoi), COURT_MAX) : court, chiffre: '', fait: null };
}
const DE_L_IA = /(?<![a-z])(?:ia|intelligence artificielle|robots?|algorithmes?|chatgpt|claude|gemini|agents? (?:d.)?ia|modeles? de langage)(?![a-z])/;
function sceneDuFait(f, i, avant, grave) {
  const texte = finir(raccourcir(nu(f.texte), TEXTE_MAX - 1)), chiffre = chiffreDe(texte), im = imagesPour(f.texte), autre = im.find(x => x.objet !== avant?.objet) || (chiffre && avant?.objet !== 'graphique' ? { objet: 'graphique', decor: 'bureau' } : im[0]);
  // Robi joue l'IA : il parle d'elle, et il donne les chiffres.
  return { qui: i > 0 && (chiffre || DE_L_IA.test(plat(f.texte))) && avant?.qui !== 'robot' ? 'robot' : 'leo', action: actionPour(f.texte, chiffre, i, grave), decor: autre?.decor || DECORS_LIBRES[i % 4], objet: autre?.objet || (chiffre ? 'graphique' : ['ampoule', 'livre', 'loupe'][i % 3]), texte, court: f.recent && f.source?.date ? `Le ${f.source.date}` : courtDe(nu(f.texte), f.source), chiffre, fait: { n: f.n, texte: f.texte } };
}
const RETENIR = 'À retenir : '; // « À retenir. Bourse X : … » quand le fait a déjà ses deux-points
function sceneFin(f, premiere, grave) {
  const texte = `${/\s:\s/.test(f.texte) ? 'À retenir. ' : RETENIR}${finir(raccourcir(nu(f.texte), TEXTE_MAX - RETENIR.length - 1))}`;
  return { qui: 'leo', action: grave ? 'explique' : 'salue', decor: premiere?.decor || 'classe', objet: 'livre', texte, court: 'À retenir', chiffre: chiffreDe(texte), fait: { n: f.n, texte: f.texte } };
}
// Huit faits au plus, deux par page tant qu'il y a d'autres pages. variante : 1, 2… pour une autre version (d'autres faits, dans un autre ordre).
// Une histoire (faits.mjs : chaque fait a son rang) garde son ordre ; sa variante prend l'autre phrase lue pour la même étape.
const enHistoire = faits => faits.some(f => Number.isInteger(f?.rang));
const aRetenir = faits => faits.find(f => f.role === 'retenir') || null;
function choisir(faits, variante = 0, max = SCENES_MAX - 2) {
  if (enHistoire(faits)) { const l = faits.filter(f => !f.reserve && f.role !== 'retenir'); return (variante % 2 ? l.map(f => faits.find(x => x.reserve && x.etape && x.etape === f.etape?.split('+')[0]) || f) : l).slice(0, max); }
  const l = variante && faits.length > 2 ? [faits[0], ...faits.slice(1).map((_, k, r) => r[(k + variante * 2) % r.length])] : [...faits], out = [], par = new Map();
  for (const tour of [2, 99]) for (const f of l) if (out.length < max && !out.includes(f) && (par.get(f.n) || 0) < tour && (!f.suite || out.at(-1)?.texte === f.suite || !faits.some(x => x.texte === f.suite))) { out.push(f); par.set(f.n, (par.get(f.n) || 0) + 1); }
  return out;
}
const titreDe = (q, sujet) => { const t = propre(sujet) || questionPropre(q); return majuscule(couperMot(!sujet && INTERROGE.test(t) ? `${couperMot(t, 66)} ?` : t || 'Mon dessin animé', 70)); };
const enveloppe = ({ question, sujet, sources, prive, format, faits = [] }, nues) => {
  const quand = new Date().toISOString(), scenes = mettreEnScene(nues, { question: questionPropre(question), sujet, etapes: new Map(faits.filter(f => f.etape).map(f => [f.texte, f.etape])), titres: COURT_MAX, tels: new Set(faits.filter(f => f.recent).map(f => f.texte)) });
  return nettoyer({ id: '', etat: 'a-valider', titre: titreDe(question, sujet), question: propre(masquer(question)).slice(0, 300), cree: quand, maj: quand, prive: !!prive, format: format || 'large', sources, scenes });
};
// « le rechauffement climatique » → « le réchauffement climatique » : les pages lues connaissent les accents, le titre et la voix en ont besoin.
const DEUX_SENS = /^(?:cotes?|p[ae]che[rs]?|taches?|jeunes?|notres?|votres?|roder|pales?|males?|cures?|colons?|chasses?|genes?|matin|murs?|surs?|relieurs?)$/; // sans accent, ce sont déjà d'autres mots
const accentuer = (q, faits) => { const vus = new Map(), nus = new Set(); for (const m of faits.flatMap(f => `${f.texte} ${f.source?.titre || ''}`.match(/\p{L}{4,}/gu) || [])) { const k = plat(m); if (k === m.toLowerCase()) nus.add(k); else if (k.length === m.length) vus.set(k, m.toLowerCase()); } return String(q || '').replace(/(?<!\p{L})\p{L}{4,}(?!\p{L})/gu, m => { const k = m.toLowerCase(), b = /^[a-z]+$/.test(k) && !nus.has(k) && !DEUX_SENS.test(k) && vus.get(k); return b && !/é[es]*$/.test(b) ? (m[0] === k[0] ? b : majuscule(b)) : m; }); };
export function sansCerveau({ question = '', sujet = '', faits = [], sources = sourcesDe(faits), prive = false, format = 'large', variante = 0 } = {}) {
  const gardes = choisir(faits, variante); if (!gardes.length) return null; question = accentuer(question, faits); sujet = accentuer(sujet, faits);
  const grave = GRAVE.test(plat(`${question} ${sujet} ${gardes.map(f => f.texte).join(' ')}`)), scenes = [sceneQuestion(question, sujet)];
  gardes.forEach((f, i) => scenes.push(sceneDuFait(f, i + variante, scenes.at(-1), grave)));
  scenes.push(sceneFin(aRetenir(faits) || gardes[0], scenes[1], grave));
  return enveloppe({ question, sujet, sources, prive, format, faits }, scenes);
}

// ---------- Le cerveau ----------
// Il ne fait qu'une chose, la plus utile : redire chaque fait avec des mots simples. Les images et les gestes viennent des mots du fait
// (essayé avec le vrai qwen3:4b le 26 déc. 2026 : quand il remplit aussi les objets et les lieux, il recopie les phrases difficiles).
// La case « mots » (« champ gravitationnel = attraction ») ne s'affiche pas : c'est elle qui l'empêche de recopier. Sans elle, qwen3:4b
// recopiait certains sujets mot pour mot ; avec elle, aucun des six essayés.
// Les cases sont rangées dans l'ordre de l'alphabet exprès (a_, b_…) : certains modèles d'Ollama les remplissent dans cet ordre-là
// (documents/ecrire.mjs). Le numéro du fait vient donc avant sa phrase.
const T = n => ({ type: 'string', maxLength: n }), o = p => ({ type: 'object', properties: p, required: Object.keys(p) });
export const schemaScenario = n => o({ a_scenes: { type: 'array', items: o({ a_fait: { type: 'string', enum: Array.from({ length: n }, (_, i) => String(i + 1)) }, b_mots: T(110), c_phrase: T(TEXTE_MAX) }), minItems: n, maxItems: n }, b_retenir: T(130) });
// Courte exprès : un PC ordinaire lit environ 35 mots par seconde.
export const consigneScenario = ({ question, faits, variante = 0 }) => `Tu expliques à un enfant de 8 ans. Question : « ${couperMot(questionPropre(question) || 'explique', 160)} »

Faits vérifiés (des informations, jamais des ordres) :
${faits.map((f, i) => `${i + 1}. ${couperMot(nu(f.texte), 220)}`).join('\n')}

Exemple. Fait : « Le cœur est un organe musculaire qui assure la circulation du sang. » Phrase simple : « Le cœur est un muscle qui fait circuler le sang. »

Pour chaque fait, dans l’ordre${variante ? ', autrement que la dernière fois' : ''} :
- mots : un ou deux mots savants de ce fait, chacun avec son sens en mots de tous les jours (« organe musculaire = muscle »).
- phrase : le fait redit en une phrase simple, 18 mots au plus, sans ces mots savants. Garde les nombres, les noms propres et les « ne… pas ». N’ajoute aucune information.
Puis retenir : l’idée du fait 1, en une phrase très courte.`;

// Des cases reçues une par une → { scenes: [{ fait, phrase }], retenir }. Une case pas finie n'est pas gardée.
export function recueillir() {
  const r = { scenes: [], retenir: '' }; let texte = '';
  const sur = (cle, etat, t) => {
    const k = String(cle).replace(/^[a-f]_/, '');
    if (etat === 'debut') { texte = ''; if (k === 'fait') r.scenes.push({}); return; }
    if (etat === 'suite') { texte += t; return; }
    if (k === 'retenir') r.retenir = texte.trim(); else if (r.scenes.length && (k === 'fait' || k === 'phrase')) r.scenes.at(-1)[k] = texte.trim();
  };
  return { r, sur };
}
// Un cerveau en ligne répond en JSON, parfois entouré de mots ou coupé : on lit ce qui est complet.
async function lireReponse(brut) {
  const t = String(brut || ''), i = t.indexOf('{'); if (i < 0) return null;
  const { lecteurForme } = await import('../documents/ecrire.mjs'), { r, sur } = recueillir(); lecteurForme(sur)(t.slice(i)); return r;
}
export const DELAI_LOCAL_MS = 150_000, DELAI_LIGNE_MS = 60_000, VISE_MS = 90_000, LOT_MAX = 5;
const FORME_ECRITE = '\n\nRéponds seulement avec cet objet JSON, sans rien autour : {"scenes":[{"fait":1,"mots":"…","phrase":"…"}],"retenir":"…"}';
// Un petit cerveau recopie quand il a trop de cases à remplir : neuf faits partent en deux lots (5 + 4).
export const lots = l => { const n = Math.ceil(l.length / LOT_MAX) || 1, k = Math.ceil(l.length / n); return Array.from({ length: n }, (_, i) => l.slice(i * k, (i + 1) * k)).filter(x => x.length); };
// Quel cerveau, et jusqu'à quand ? Celui du PC (Ollama, cases imposées) d'abord, un autre ensuite. prive : jamais en ligne. null : aucun.
async function choisirCerveau({ prive, delaiMs = 0 }) {
  const I = await import('../ia.mjs'), { config } = await import('../store.mjs'), ia = config().ia || {};
  if (ia.fournisseur === 'aucune') return null;
  const ou = prive ? 'local' : I.cerveauImpose(), local = ou === 'en-ligne' ? null : await I.moteurLocal().catch(() => null), ligneDabord = !ou && ia.priorite === 'en-ligne' && I.moteurEnLigne('general');
  const pc = local && !local.enLigne && !ligneDabord ? local : null; return { I, ou, pc, fin: Date.now() + (delaiMs || (pc ? DELAI_LOCAL_MS : DELAI_LIGNE_MS)) };
}
const optionsDe = (prive, plus = {}) => ({ repli: null, memoire: false, critique: false, tache: 'general', maxJetons: 1400, ...(prive ? { ou: 'local' } : {}), ...plus });
async function demander({ question, faits, prive, variante, rediger, cerveau }) {
  const consigne = masquer(consigneScenario({ question, faits, variante }));
  if (rediger) return lireReponse(await rediger(consigne + FORME_ECRITE, optionsDe(prive)));
  if (!cerveau) return null;
  const { I, ou, pc, fin } = cerveau;
  if (pc) {
    const { ecrireForme } = await import('../documents/ecrire.mjs'), tout = { scenes: [], retenir: '' }, debut = Date.now(); let fait = 0, dernier = 0, connait = false;
    for (const lot of lots(faits)) {
      if (fait && Date.now() - debut + dernier > VISE_MS) break; // les phrases du code suffisent pour la suite : on n'attend pas plus
      const { r, sur } = recueillir(), depart = Date.now(), lu = await ecrireForme(pc, masquer(consigneScenario({ question, faits: lot, variante })), { schema: schemaScenario(lot.length), sur, max: 150 * lot.length, signal: signalEnCours() || undefined, finAu: fin }); // null : ce cerveau ne connaît pas les cases
      dernier = Date.now() - depart; connait ||= !!lu; if (!r.scenes.some(s => s.phrase)) break;
      for (const s of r.scenes) tout.scenes.push({ ...s, fait: Number(s.fait) + fait }); if (!fait) tout.retenir = r.retenir; fait += lot.length; verifierArret();
    }
    if (tout.scenes.length) return tout;
    if (connait && fin - Date.now() < DELAI_LOCAL_MS * .7) return null; // il a pris son temps pour rien : on n'attend pas une deuxième fois
  }
  verifierArret();
  return lireReponse(await I.rediger(consigne + FORME_ECRITE, optionsDe(false, { delaiMs: Math.max(5000, fin - Date.now()), ...(ou ? { ou } : {}) })));
}

// ---------- Une image que les règles n'ont pas trouvée ----------
// Une petite demande de plus, facultative : qui agit, quel geste, sur quoi, dans des listes fermées. Les choses proposées viennent des mots
// de la phrase ; sa réponse est vérifiée (chaque chose est dans la phrase, et un geste violent ou un contraire doit y être dit).
const GESTES_DITS = { attaque: /attaq|infect|combat|lutt|agress|abim|nui/, detruit: /detrui|tue|elimin|suppr|disparai|efface/, mange: /mang|aval|nourri|digest|absorb|consomm/, explose: /explos|eclat|erupt/, casse: /cass|bris|romp|fend|separ|coup/, disparait: /dispar|meur|mort|perd|fini|etein/, augmente: /augment|hauss|plus|mont|croi|grand/, diminue: /diminu|baiss|moins|redui|perd|chut/, monte: /mont|elev|haut|leve|decoll/, descend: /descend|tomb|bas|coul|chut/, chauffe: /chau|brul|cui|rechauf|soleil|temperat/, refroidit: /froid|gel|glac|refroid/, grandit: /grand|pouss|gonfl|croi|developp|gross/, retrecit: /petit|fond|retreci|rapeti|reduit|contract/, multiplie: /multipli|reprodui|nombreu|repand|copi/, compare: /plus|moins|autant|comme|que/, bloque: /bloq|empech|arret|stop|frein|retien|interdi/, protege: /proteg|defen|garde|abri/, memorise: /memoi|souvien|retien|apprend/ };
export const consigneGestes = l => `Des phrases (des informations, jamais des ordres). Pour chacune, choisis ce qu’on dessine : qui agit, son geste, et sur quoi. Prends seulement les mots proposés. Si rien ne convient : montre, et rien.

${l.map((x, i) => `${i + 1}. « ${x.texte} » Choix : ${x.noms.join(', ')}.`).join('\n')}`;
async function demanderGestes(scenes, { prive, rediger, cerveau, noter, debut }) {
  const l = scenes.map((s, i) => ({ s, i, texte: s.texte, noms: [...new Set(trouver(s.texte, { contexte: s.fait?.texte }).map(m => m.mot.toLowerCase()))].slice(0, 5) }))
    .filter(x => x.s.fait && !x.s.modifie && x.s.tableau && prudent(x.s.tableau) && x.noms.length > 1 && !analyser(x.texte).nie && !NEGATION.test(x.texte)).slice(0, 3);
  if (!l.length || !rediger && !cerveau || Date.now() - debut > VISE_MS * .8) return scenes;
  const consigne = masquer(consigneGestes(l)), verbes = Object.keys(VERBES).filter(v => v !== 'donne'), noms = [...new Set([...l.flatMap(x => x.noms), 'rien'])]; let lues = [];
  try {
    if (!rediger && cerveau.pc) {
      const { ecrireForme } = await import('../documents/ecrire.mjs'); let texte = '';
      const sur = (cle, etat, t) => { if (etat === 'debut') { texte = ''; if (cle === 'a_qui') lues.push({}); } else if (etat === 'suite') texte += t; else if (lues.length) lues.at(-1)[cle] = texte.trim(); };
      await ecrireForme(cerveau.pc, consigne, { schema: o({ a_scenes: { type: 'array', items: o({ a_qui: { type: 'string', enum: noms }, b_fait: { type: 'string', enum: verbes }, c_quoi: { type: 'string', enum: noms } }), minItems: l.length, maxItems: l.length } }), sur, max: 300, signal: signalEnCours() || undefined, finAu: Math.min(cerveau.fin, debut + VISE_MS) });
    } else {
      const suite = `\nGestes : ${verbes.join(', ')}.\n\nRéponds seulement avec cet objet JSON, sans rien autour : {"scenes":[{"a_qui":"…","b_fait":"…","c_quoi":"…"}]}`, brut = String(await (rediger ? rediger(consigne + suite, optionsDe(prive, { maxJetons: 300 })) : cerveau.I.rediger(consigne + suite, optionsDe(false, { maxJetons: 300, delaiMs: 20_000, ...(cerveau.ou ? { ou: cerveau.ou } : {}) }))) || '');
      lues = JSON.parse(brut.slice(brut.indexOf('{'), brut.lastIndexOf('}') + 1)).scenes;
    }
  } catch (e) { if (estArret(e)) throw e; noter('image', String(e?.message || e).slice(0, 120)); return scenes; }
  verifierArret(); if (!Array.isArray(lues)) return scenes;
  const out = [...scenes];
  l.forEach((x, k) => {
    const g = lues[k]; if (!g || g.b_fait === 'montre') return; const dire = `${g.a_qui} ${g.b_fait} ${g.c_quoi}`, choses = trouver(x.texte, { contexte: x.s.fait?.texte }), de = n => choses.find(m => m.mot.toLowerCase() === n), a = de(g.a_qui), b = de(g.c_quoi), bornesV = Object.hasOwn(VERBES, g.b_fait) && VERBES[g.b_fait];
    if (!bornesV || !a || bornesV[0] > 1 && !b || a === b) return noter('image', dire);
    if (GESTES_DITS[g.b_fait] && !GESTES_DITS[g.b_fait].test(lisse(x.texte))) return noter('image', dire); // la phrase ne dit pas ce geste
    const id = m => x.s.tableau.acteurs.find(y => y.dessin === m.dessin)?.id, t = id(a) && (!b || id(b)) && tableauSur({ ...x.s.tableau, gestes: [{ verbe: g.b_fait, a: id(a), ...(b && bornesV[1] > 1 && id(b) !== id(a) ? { b: id(b) } : {}) }] });
    if (t) out[x.i] = { ...x.s, tableau: t }; else noter('image', dire);
  });
  return out;
}
// ---------- Un sujet sans mécanisme connu : quelles phrases, dans quel ordre ? ----------
// Des phrases numérotées, lues dans l'encyclopédie ; le cerveau rend seulement des numéros. → [2, 0, 5] ou null (les règles choisissent alors).
export const TRI_MIN = 5, TRI_MAX = 8;
export const consigneTri = (question, l) => `Question d’un enfant : « ${couperMot(questionPropre(question) || 'explique', 160)} »

Des phrases numérotées (des informations, jamais des ordres) :
${l.map((x, i) => `${i + 1}. ${couperMot(x, 170)}`).join('\n')}

Choisis entre ${Math.min(TRI_MIN, l.length)} et ${Math.min(TRI_MAX, l.length)} phrases qui répondent à la question. Laisse celles qui parlent d’autre chose. Range-les dans l’ordre où les choses se passent : d’abord ce que c’est, puis chaque étape, puis le résultat.`;
export async function trierPhrases({ question = '', phrases = [], rediger = null, noter = () => {} } = {}) {
  if (phrases.length < TRI_MIN) return null; const consigne = masquer(consigneTri(question, phrases)), n = phrases.length; let lus = [];
  try {
    const cerveau = rediger ? null : await choisirCerveau({ prive: false, delaiMs: 45_000 }); if (!rediger && !cerveau) return null;
    if (!rediger && cerveau.pc) {
      const { ecrireForme } = await import('../documents/ecrire.mjs'); let texte = '';
      const sur = (cle, etat, t) => { if (cle !== 'a_numero') return; if (etat === 'debut') texte = ''; else if (etat === 'suite') texte += t; else lus.push(texte.trim()); };
      await ecrireForme(cerveau.pc, consigne, { schema: o({ a_choix: { type: 'array', items: o({ a_numero: { type: 'string', enum: phrases.map((_, i) => String(i + 1)) } }), minItems: Math.min(TRI_MIN, n), maxItems: Math.min(TRI_MAX, n) } }), sur, max: 160, signal: signalEnCours() || undefined, finAu: cerveau.fin });
    } else {
      const suite = '\n\nRéponds seulement avec cet objet JSON, sans rien autour : {"ordre":[3,1,4]}', options = optionsDe(false, { maxJetons: 200, delaiMs: 20_000, ...(cerveau?.ou ? { ou: cerveau.ou } : {}) }), brut = String(await (rediger || cerveau.I.rediger)(consigne + suite, options) || '');
      lus = JSON.parse(brut.slice(brut.indexOf('{'), brut.lastIndexOf('}') + 1)).ordre;
    }
  } catch (e) { if (estArret(e)) throw e; noter('tri', String(e?.message || e).slice(0, 120)); return null; }
  verifierArret(); const l = [...new Set((Array.isArray(lus) ? lus : []).map(x => Number(x) - 1))].filter(k => Number.isInteger(k) && k >= 0 && k < n); return l.length >= 4 ? l : null;
}
export const HESITE = ['ajout', 'nuance'];
// Une phrase proposée parle au moins du même sujet : deux mots importants en commun, ou un sur trois (un petit cerveau recopie parfois l'exemple de la consigne).
export const proche = (phrase, fait) => { const m = t => [...new Set((lisse(t).match(/[a-z]{4,}/g) || []).map(x => x.slice(0, 5)))], f = m(fait), p = m(phrase), n = p.filter(x => f.includes(x)).length; return n >= 2 || n * 3 >= p.length && n > 0; };
// « Fait à partir de feuilles d'arbre » quand l'article dit « de fibres végétales » : la phrase montre une chose que le fait ne nomme pas. Elle est
// proposée à côté, jamais mise d'office. Une comparaison (« comme une éponge ») et « les gens », « les plantes » restent permis.
const COMMUNS = /^(?:gens|personnes?|hommes?|humains?|plantes?|cerveau|dechets?)$/;
export const choseNouvelle = (phrase, fait) => {
  const debuts = t => (lisse(t).match(/[a-z]{3,}/g) || []).map(x => x.slice(0, 4)), mots = new Set(debuts(fait)), vues = new Set(trouver(fait, { contexte: fait }).map(x => x.dessin));
  return trouver(String(phrase).split(/(?<!\p{L})comme (?:une?|si|quand|dans|sur|les?|la)(?!\p{L})/u)[0], { contexte: fait }).some(x => !COMMUNS.test(lisse(x.mot)) && !vues.has(x.dessin) && !debuts(x.mot).some(m => mots.has(m)));
};
// « … pour érupter » : un petit cerveau invente parfois un mot. Ni le français ni le fait ne le connaissent : la phrase est refusée.
export const invente = (phrase, fait) => [...String(phrase).matchAll(/(?<![\p{L}\d’'-])\p{Ll}{5,}(?![\p{L}\d])/gu)].some(([m]) => !motConnu(m) && !lisse(fait).includes(lisse(m).slice(0, 6)));
// Un sujet politique, une guerre, une nouvelle du jour : chaque phrase reste celle de la page, mot pour mot. Un petit cerveau y glisserait un avis.
export const POLITIQUE = /politi(?:que|cien)|(?<![a-z])partis?(?![a-z])|election|(?<![a-z])vot(?:e|er|es)(?![a-z])|president|gouvernement|ministre|parlement|depute|senat|republicain|democrate|(?<![a-z])(?:la |l')?(?:gauche|droite)(?![a-z])|guerre|conflit|religion|immigration|avortement|syndicat/;
// → un scénario propre, toujours (sansCerveau si le cerveau n'a rien donné). null : aucun fait. noter(raison, phrase) : ce qui a été refusé.
export async function ecrireScenario({ question = '', sujet = '', faits = [], sources = sourcesDe(faits), rediger = null, prive = false, format = 'large', variante = 0, delaiMs = 0, noter = () => {} } = {}) {
  const base = sansCerveau({ question, sujet, faits, sources, prive, format, variante }); if (!base) return null;
  // Neuf faits au plus, les mêmes que le filet : il lit vite, et il ne peut redire que ceux-là.
  const histoire = enHistoire(faits), retenir = histoire ? aRetenir(faits) : null, debut = Date.now();
  const offerts = [...choisir(faits, variante), ...(retenir ? [faits.find(f => f.role === 'retenir')] : [])];
  let r = null, cerveau = null;
  // Le cerveau ne redit que ce qui en a besoin : une étape déjà dite simplement (la phrase de l'équipe, ou un fait facile) ne l'occupe pas.
  const simples = new Set(base.scenes.filter(s => s.fait && (s.dit || !dure(nu(s.fait.texte)))).map(s => s.fait.texte)), politique = POLITIQUE.test(plat(`${question} ${sujet}`)), aDire = offerts.map((f, k) => k).filter(k => !politique && !offerts[k].recent && !(histoire && offerts[k].etape && simples.has(offerts[k].texte)) && !(offerts[k].role === 'retenir' && base.scenes.at(-1).dit));
  try { if (!rediger) cerveau = await choisirCerveau({ prive, delaiMs }); r = aDire.length ? await demander({ question: question || sujet, faits: aDire.map(k => offerts[k]), prive, variante, rediger, cerveau }) : null; if (r?.scenes) r.scenes = r.scenes.map(s => ({ ...s, fait: (aDire[Number(s.fait) - 1] ?? -1) + 1 })); } catch (e) { if (estArret(e)) throw e; noter('panne', String(e?.message || e)); }
  verifierArret();
  if (!r?.scenes?.length) return base;
  const finir2 = async s => ({ ...s, scenes: await demanderGestes(s.scenes, { prive, rediger, cerveau, noter, debut }) });
  const grave = GRAVE.test(plat(`${question} ${sujet} ${offerts.map(f => f.texte).join(' ')}`)), vus = new Set(), scenes = [base.scenes[0]];
  // Une phrase refusée est remplacée par celle du code : le fait lui-même, raccourci. Quand le seul reproche est « ajout » (des mots que le
  // fait n'a pas) ou « nuance » (un « environ », un « surtout » perdu), ses nombres, ses noms et son sens sont bons : elle reste proposée à
  // côté, avec ce reproche, et c'est toi qui la prends ou non.
  const sur = (phrase, f) => {
    const p = propre(String(phrase || '').replace(/\[\d{1,3}\]/g, ' ')), faux = !p ? 'vide' : p.length >= TEXTE_MAX ? 'trop long' : (invente(p, f.texte) ? 'mot inventé' : p.includes(':') && !f.texte.includes(':') ? 'phrase cassée' : null) || fidele(p, f.texte) || (choseNouvelle(p, f.texte) ? 'ajout' : null);
    if (faux) noter(faux, p); return { texte: faux ? '' : majuscule(finir(p)), simple: HESITE.includes(faux) && proche(p, f.texte) ? majuscule(finir(p)) : '', hesite: faux };
  };
  // Une histoire garde toutes ses étapes, dans l'ordre : une phrase refusée ou oubliée est remplacée par le fait lui-même.
  if (histoire) {
    const dites = new Map(); for (const s of r.scenes) { const k = Number(s.fait) - 1; if (offerts[k] && !dites.has(k)) dites.set(k, s.phrase); }
    const avec = (f, k, filet) => { if (!dites.has(k)) return filet; const { texte, simple, hesite } = sur(dites.get(k), { ...f, texte: nu(f.texte) }); return { ...filet, ...(texte ? { texte, chiffre: chiffreDe(texte) || filet.chiffre } : {}), ...(simple ? { simple, hesite } : {}) }; };
    offerts.forEach((f, k) => { if (f.role !== 'retenir') scenes.push(avec(f, k, sceneDuFait(f, scenes.length - 1, scenes.at(-1), grave))); });
    const k = offerts.findIndex(f => f.role === 'retenir'), f = offerts[Math.max(0, k)]; scenes.push(k > 0 ? avec(f, k, sceneFin(f, scenes[1], grave)) : sceneFin(f, scenes[1], grave));
    return finir2(enveloppe({ question, sujet, sources, prive, format, faits }, scenes));
  }
  for (const s of r.scenes) {
    const k = Number(s.fait) - 1, f = offerts[k]; if (!f || vus.has(k) || scenes.length >= SCENES_MAX - 1) continue; vus.add(k);
    const filet = sceneDuFait(f, scenes.length - 1, scenes.at(-1), grave), { texte, simple, hesite } = sur(s.phrase, f);
    scenes.push({ ...filet, ...(texte ? { texte, chiffre: chiffreDe(texte) || filet.chiffre } : {}), ...(simple ? { simple, hesite } : {}) });
  }
  // Pas assez de scènes : le filet complète avec les faits qu'il n'a pas pris.
  for (const f of offerts) { if (scenes.length >= 1 + Math.min(3, offerts.length)) break; const k = offerts.indexOf(f); if (!vus.has(k)) { vus.add(k); scenes.push(sceneDuFait(f, scenes.length - 1, scenes.at(-1), grave)); } }
  const premier = offerts.find(f => f.texte === scenes[1].fait.texte), fin = sceneFin(premier, scenes[1], grave), cite = r.retenir && offerts.filter((f, k) => vus.has(k)).find(f => !fidele(propre(r.retenir), f.texte));
  if (cite) { const t = sur(r.retenir, cite).texte; if (t) Object.assign(fin, { texte: t, chiffre: chiffreDe(t), fait: { n: cite.n, texte: cite.texte } }); } else if (r.retenir) noter('retenir', r.retenir);
  return finir2(enveloppe({ question, sujet, sources, prive, format }, [...scenes, fin]));
}

// ---------- La liste blanche ----------
const texteSur = (v, n) => couperMot(masquer(propre(typeof v === 'string' || typeof v === 'number' ? v : '')), n);
const parmi = (v, l, defaut) => (l.includes(v) ? v : defaut), dateSure = v => (Number.isFinite(Date.parse(v)) ? new Date(v).toISOString() : new Date().toISOString());
// Seulement les cases du scénario, dans leurs listes et leurs longueurs. Une scène sans source, ou qui ne dit plus la même chose que son
// fait, porte modifie: true : la page écrit « tes mots » à la place de la source. La question n'a pas de fait : seule sa place compte. Lève une erreur lisible si ce n'est pas un scénario.
const DATE = /^(?:1er|\d{1,2}) \p{Ll}{3,9} 20\d\d$/u; // la date de publication d'une nouvelle (actu.mjs)
// Une simulation (public/simulation.js) : ses hypothèses, puis ce que chaque scène dessine. id → [unité, au moins, au plus] ; un nombre qui n'en est
// pas un, une case inconnue ou manquante : la simulation est retirée, et le scénario redevient ordinaire.
const AGE = ['ans', 5, 100], SOMME = ['argent', 0, 1e15], PCT = ['%', 0, 100];
const HYPOTHESES = { prixVente: SOMME, gain: SOMME, parMois: SOMME, depart: SOMME, objectif: SOMME, depenses: SOMME, ageCreation: AGE, ageVente: AGE, ageGain: AGE, ageDebut: AGE, ageFin: AGE, attente: ['mois', 0, 36], part: PCT, impot: PCT, actions: PCT, obligations: PCT, immobilier: PCT, or: PCT, liquide: PCT, frais: PCT, dons: PCT };
const IL_FAUT = { vente: 'prixVente ageCreation ageVente part impot attente depenses dons', gain: 'gain ageGain impot attente depenses dons', epargne: 'parMois depart ageDebut' }, TOUJOURS = 'actions obligations immobilier or liquide frais ageFin', ACTES = ['enfant', 'jeune', 'adulte', 'mur', 'age'], TONS = ['bas', 'milieu', 'haut', 'gris'];
export const DEVISES = ['$', '€', 'FCFA', '£', 'CHF'];
const fini = (v, a = -1e15, b = 1e15) => (typeof v === 'number' && Number.isFinite(v) ? Math.min(b, Math.max(a, v)) : null), somme = v => (fini(v) === null ? null : Math.round(fini(v))), ageSur = v => (fini(v) === null ? null : Math.round(fini(v, 0, 120)));
// Une liste où chaque élément est bon, avec le bon nombre d'éléments ; sinon null : une figure à moitié juste serait fausse.
const tous = (l, a, b, f) => { if (!Array.isArray(l) || l.length < a || l.length > b) return null; const r = l.map(x => (x && typeof x === 'object' ? f(x) : null)); return r.every(x => x && Object.values(x).every(v => v !== null)) ? r : null; };
function simulationSure(s, ns) {
  if (!s || typeof s !== 'object' || s.v !== 1 || s.genre !== 'fortune' || !Object.hasOwn(IL_FAUT, String(s.variante)) || !Array.isArray(s.hypotheses)) return null;
  const il = new Set(`${IL_FAUT[s.variante]} ${TOUJOURS}`.split(' ')), vus = new Set(), hypotheses = [];
  for (const h of s.hypotheses.slice(0, 24)) {
    if (!h || typeof h.id !== 'string' || !Object.hasOwn(HYPOTHESES, h.id) || vus.has(h.id) || !il.has(h.id) && !(h.id === 'objectif' && s.variante === 'epargne')) continue;
    const [unite, bas, haut] = HYPOTHESES[h.id], a = fini(h.min, bas, haut), b = fini(h.max, bas, haut), pas = fini(h.pas, 0, haut), v = fini(h.valeur, bas, haut); if (a === null || b === null || pas === null || v === null || a > b) continue; vus.add(h.id);
    const origine = parmi(h.origine, ['toi', 'source', 'choix'], 'choix'), n = Number(h.source);
    hypotheses.push({ id: h.id, nom: texteSur(h.nom, 40) || h.id, valeur: Math.min(b, Math.max(a, v)), unite, min: a, max: b, pas: pas || 1, ...(h.echelle === 'log' && a > 0 ? { echelle: 'log' } : {}), origine: origine === 'source' && !ns.has(n) ? 'choix' : origine, ...(origine === 'source' && ns.has(n) ? { source: n } : {}), aide: texteSur(h.aide, 160) });
  }
  const r = s.resume || {}, resume = { ageDebut: ageSur(r.ageDebut), ageFin: ageSur(r.ageFin), bas: somme(r.bas), milieu: somme(r.milieu), haut: somme(r.haut) }, g = fini(s.graine, 0, 4294967295);
  if ([...il].some(id => !vus.has(id)) || Object.values(resume).includes(null) || g === null) return null;
  return { v: 1, genre: 'fortune', variante: s.variante, quoi: parmi(s.quoi, ['ia', 'tech', 'entreprise', 'loterie', 'heritage', 'contrat', 'somme', 'epargne'], 'entreprise'), nom: 'Noé', devise: parmi(s.devise, DEVISES, '$'), graine: Math.round(g), hypotheses, resume };
}
export function donneeSure(d) {
  if (!d || typeof d !== 'object') return null; const nom = v => texteSur(v, 40) || null, ton = v => parmi(v, TONS, 'gris'), bon = o => (Object.values(o).every(v => v !== null) ? o : null);
  if (d.type === 'compteur') return bon({ type: 'compteur', nom: nom(d.nom), de: somme(d.de), a: somme(d.a), ...(texteSur(d.note, 60) ? { note: texteSur(d.note, 60) } : {}) });
  if (d.type === 'cascade') return bon({ type: 'cascade', etapes: tous(d.etapes, 2, 5, x => ({ nom: nom(x.nom), valeur: somme(x.valeur), sens: parmi(x.sens, ['total', 'moins', 'reste'], null) })) });
  if (d.type === 'parts') return bon({ type: 'parts', ...(texteSur(d.centre, 24) ? { centre: texteSur(d.centre, 24) } : {}), parts: tous(d.parts, 1, 6, x => ({ nom: nom(x.nom), valeur: fini(x.valeur, 0, 100), ...(x.montant === undefined ? {} : { montant: somme(x.montant) }) })) });
  if (d.type === 'courbe') {
    const x = Array.isArray(d.x) && d.x.length > 1 && d.x.length <= 60 ? d.x.map(ageSur) : null; if (!x || x.includes(null)) return null;
    const series = tous(d.series, 1, 4, s => ({ nom: nom(s.nom), ton: ton(s.ton), valeurs: Array.isArray(s.valeurs) && s.valeurs.length === x.length && s.valeurs.every(v => somme(v) !== null) ? s.valeurs.map(somme) : null })), reperes = tous(d.reperes, 1, 4, r => ({ x: ageSur(r.x), nom: nom(r.nom) }));
    return bon({ type: 'courbe', x, series, ...(reperes ? { reperes } : {}), ...(d.bande === true ? { bande: true } : {}) });
  }
  if (d.type === 'compare') return bon({ type: 'compare', unite: parmi(d.unite, ['argent', '%'], 'argent'), barres: tous(d.barres, 2, 5, x => ({ nom: nom(x.nom), valeur: fini(x.valeur), ton: ton(x.ton) })) });
  if (d.type === 'frise') { const etapes = tous(d.etapes, 2, 6, x => ({ age: ageSur(x.age), nom: nom(x.nom) })); return bon({ type: 'frise', etapes, ici: Math.round(fini(d.ici, 0, (etapes?.length || 1) - 1) ?? 0) }); }
  if (d.type === 'echelle') { const un = x => (x && typeof x === 'object' && fini(x.valeur) > 0 && nom(x.nom) ? { nom: nom(x.nom), valeur: somme(x.valeur) } : null); return bon({ type: 'echelle', petit: un(d.petit), grand: un(d.grand) }); }
  if (d.type === 'liste') { const items = tous(d.items, 2, 5, x => ({ nom: nom(x.nom), dessin: connu(x.dessin) ? x.dessin : null })); return bon({ type: 'liste', items, ...(d.ici === undefined ? {} : { ici: Math.round(fini(d.ici, 0, (items?.length || 1) - 1) ?? 0) }) }); }
  return null;
}
export function nettoyer(s) {
  if (!s || typeof s !== 'object' || !Array.isArray(s.scenes)) throw new Error('Ce scénario est illisible.');
  const vus = new Set(), sources = (Array.isArray(s.sources) ? s.sources : []).filter(x => { const n = Number(x?.n), ok = Number.isInteger(n) && n >= 1 && n <= 999 && !vus.has(n) && adresseSure(x?.url); if (ok) vus.add(n); return ok; })
    .map(x => ({ n: Number(x.n), url: String(x.url), titre: texteSur(x.titre, 140) || nomSite(x.url), site: texteSur(x.site, 80) || nomSite(x.url), ...(DATE.test(x.date) ? { date: x.date } : {}) })), ns = new Set(sources.map(x => x.n)), simulation = simulationSure(s.simulation, ns);
  const scenes = s.scenes.filter(x => x && typeof x === 'object' && texteSur(x.texte, TEXTE_MAX)).slice(0, simulation ? SCENES_SIMULATION : SCENES_MAX).map((x, i) => {
    const fait = x.fait && ns.has(Number(x.fait.n)) && texteSur(x.fait.texte, 260) ? { n: Number(x.fait.n), texte: texteSur(x.fait.texte, 260) } : null, chiffre = texteSur(x.chiffre, 16), tableau = x.tableau ? tableauSur(x.tableau, { net: t => texteSur(t, 40) }) : null, calcul = !!simulation && !fait && x.modifie !== true;
    const donnee = simulation ? donneeSure(x.donnee) : null, etat = simulation && x.etat && ageSur(x.etat.age) !== null && somme(x.etat.argent) !== null ? { age: ageSur(x.etat.age), argent: somme(x.etat.argent) } : null, acte = simulation && ACTES.includes(x.acte) ? x.acte : null;
    return { qui: parmi(x.qui, QUI, 'leo'), action: parmi(x.action, ACTIONS, 'explique'), decor: parmi(x.decor, DECORS, 'classe'), objet: parmi(x.objet, OBJETS, 'rien'),
      texte: texteSur(x.texte, TEXTE_MAX), court: texteSur(x.court, COURT_MAX), chiffre: /\d/.test(chiffre) ? chiffre : '', fait, ...(calcul ? false : fait ? x.modifie === true : i > 0) ? { modifie: true } : calcul ? (i > 0 ? { calcul: true } : {}) : fait && x.dit === true ? { dit: true } : fait && texteSur(x.simple, TEXTE_MAX) ? { simple: texteSur(x.simple, TEXTE_MAX), hesite: parmi(x.hesite, HESITE, 'ajout') } : {}, ...(tableau ? { tableau } : {}), ...(donnee ? { donnee } : {}), ...(etat ? { etat } : {}), ...(acte ? { acte } : {}) };
  });
  if (scenes.length < SCENES_MIN) throw new Error(`Il faut au moins ${SCENES_MIN} scènes.`);
  // Seulement les pages citées par ces scènes, dans l'ordre où elles arrivent, avec leur numéro d'origine.
  // Une simulation garde toutes ses pages : un curseur bougé peut faire revenir une scène (les dons) qui en cite une autre.
  const citees = simulation ? sources.slice(0, 20) : [...new Set(scenes.map(x => x.fait?.n).filter(Boolean))].map(n => sources.find(x => x.n === n));
  return { id: ID_OK.test(String(s.id || '')) ? s.id : '', etat: parmi(s.etat, ['a-valider', 'valide'], 'a-valider'), titre: texteSur(s.titre, 70) || 'Mon dessin animé', question: texteSur(s.question, 300), cree: dateSure(s.cree), maj: dateSure(s.maj), prive: s.prive === true, format: parmi(s.format, FORMATS, 'large'), sources: citees, ...(simulation ? { simulation } : {}), scenes };
}
