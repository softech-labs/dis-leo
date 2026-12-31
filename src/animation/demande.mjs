// « fait une explication animé », « fait une explications montages vidéos etc... », « explique moi sa en dessin animer » : toutes les façons de
// demander l'explication animée, fautes comprises, sans cerveau (essais réels du 28 déc. 2026 : quatre phrases sur quatre partaient ailleurs).
//
// La règle : « montage », « vidéo », « animation », « 3D », « etc. » disent la FORME voulue. Le SUJET est ce qui reste ; s'il ne reste rien, c'est
// celui dont on parlait. Un mot qui reste sans être accroché par « sur », « de », « qui explique »… et ce n'est pas pour nous.
// - lireDemande(texte) → null, { sorte: 'clic' } ou { sorte: 'sujet', sujet } ; actualite: true si tu veux aussi du récent.
import { distance } from '../comprendre.mjs';

const plat = t => t.toLowerCase().normalize('NFD').replace(/\p{M}/gu, '').replace(/œ/g, 'oe').replace(/’/g, "'");
const S = l => new Set(l.split(' '));
const EXPLIQUER = S('explique expliques expliquer expliquez expliquee explication explications explicatif explicative explicatifs explicatives');
const ANIMER = S('anime animes animer animez animee animees animation animations'), DESSIN = S('dessin dessins cartoon');
const FILM = S('video videos montage montages film films clip clips');
const FAIRE = S('fais fait faire faites fasse fasses fe fet montre montres montrer montrez mets met mettre mettez cree crees creer creez genere generer donne donner donnez prepare preparer raconte raconter racontez dessine dessiner transforme transformer refais refaire refait produis produire realise realiser veux veut voudrais voudrai aimerais aimerai souhaite prefere propose proposer');
// À une ou deux lettres d'un mot de la famille, mais d'autres mots.
const AUTRES = S('application applications complication complications implication implications publication publications applique appliquer duplication animal animaux animateur animateurs animatrice amine amies aime aimes aimer anne annee annees unanime nomination domination ranime reanime vide vides ideo');
const POLI = S('stp svp steplait plait merci pls please leo hey salut bonjour bonsoir coucou ok oui alors donc bon allez super vas y et maintenant aussi encore juste vite bien stplait silteplait');
const LIAISON = S("le la les l un une mon ma mes ton ta tes moi nous me m toi tu t te je j il elle on en au aux avec sur dans pour par de du des d que qu qui ce cette ces cet ca sa cela c est se s sous forme formes facon maniere genre type style plus tres tout toute tous simple simplement detail details detaille detaillee detailles detaillees detailler detaillees complet complete petit petite petits petites court courte courtes " +
  'etc ect image images illustration illustrations 3d 2d voix son sons texte reponse reponses sujet theme question histoire chose explicatif peux peut pourrais pouvez voir comprendre comprenne possible besoin envie faut dit dire viens parle parles parlait parlais parlions dessus haut avant suite situation a stp');
const ACTU = S('actualite actualites actu actus nouvelle nouvelles news recent recente recents recentes dernier derniers derniere dernieres aujourd hui actuel actuelle actuelles actuels actuellement');
const ACCROCHE = S('sur de du des d propos concernant comment pourquoi'), DEFINI = S('la le l les cette cet ce ces ma mon mes ta ton tes sa son ses notre votre nos vos du');
// Ce qui a déjà son chemin : un vrai fichier, un logo, une présentation, un outil, une page web.
const AILLEURS = /pr[ée]sentation|pitch|r[ée]cap(?!it)|logo|blender|remotion|canva|power ?point|diapo|(?<!\p{L})css|javascript|react(?!\p{L})|pi[èe]ce jointe|pi[èe]ce \w+ ?:|site (?:web|internet)|page web|tiktok|reels?(?!\p{L})|youtube|sous-titre|rush|logiciel|outils?(?!\p{L})|appli|https?:|[a-z]:\\|\.(?:mp4|mov|avi|mkv|png|jpe?g|gif|blend)|(?:m(?:on|a|es)|ce) (?:site|projet|entreprise|profil|journ[ée]e|marque|photos?|images?|vid[ée]os?|clips?|vacances|mariage|anniversaire)/iu;
// « explication animée ratée », « … nulle » : un avis, pas un sujet.
// Ce que « sur … » peut désigner sans être un sujet : ce dont on parle déjà.
const VAGUE = S('situation sujet question theme reponse chose suite dessus tout meme discussion conversation explication ca cela');
const COUPER = /(?<![a-z])(?:mont(?:er|e|ez)|coup(?:er|e)|edit(?:er|e)|tourner|filmer|enregistrer|exporter|telecharger|convertir|compresser)(?![a-z])/;
// « … et l'actualité », « … en vidéo », « … avec des animations » : la fin dit la forme, pas le sujet.
const FIN_ACTU = /[\s,]+(?:et|avec|plus|dans)\s+(?:toute?s? )?(?:l[’']|les? |la |des |de l[’'])?(?:derni[èe]res? )?(?:actualit\p{L}*|actus?|nouvelles|infos?|news)(?: (?:r[ée]cente?s?|actuelles?|du (?:jour|moment)|de (?:cette|la) semaine|dessus|l[àa]-dessus))*$/iu;
const FIN_FORME = /[\s,]+(?:en|avec|sous(?: forme (?:de|d[’']))?)\s*(?:une? |des |d[’']|l[’'])?(?:petite?s? |courte?s? )?(?:animations?|anim[ée]\p{L}*|vid[ée]os?|dessins? anim\p{L}*|images?|3 ?d|(?<!(?:verbes?|mots?|phrases?|lettres?|accents?|conjugaison|grammaire|adjectifs?|pluriel|genre)[^.]*)fran[çc]ais|montages?(?: vid[ée]os?)?|voix|d[ée]tails?)$/iu;
const sansFin = s => { let a; do { a = s; s = s.replace(FIN_ACTU, '').replace(FIN_FORME, '').replace(/[\s,;:]+(?:etc|ect|stp|svp)$/iu, '').trim(); } while (s !== a); return s; };
// Un réglage n'est pas un sujet : « en français », « de 2 minutes », « étape par étape », « comme à un enfant de 5 ans ».
// Seulement collé à la demande (« une vidéo claire ») : « l'eau claire », « le lait pour bébé », « les verbes en anglais » gardent leurs mots.
const REGLAGE = /(?<!\p{L})(?:[ée]tape par [ée]tape|comme (?:[àa] |pour |si j.[ée]tais )?(?:une? |les |des )?(?:enfants?|gamins?|b[ée]b[ée]s?|d[ée]butants?)(?: de \d+ ans)?|pour une? (?:enfant|gamin) de \d+ ans|(?<=(?:explications?|animations?|vid[ée]os?|anim[ée]\p{L}*|d[ée]taill\p{L}*|simples?|courtes?|moi|[çc]a|cela) )(?:en (?:fran[çc]ais|anglais)|(?:de|en|d.environ) \d+ (?:minutes?|min|secondes?|sec|[ée]tapes?|sc[èe]nes?)|(?:pour |[àa] )(?:une? |les |des |mon |ma |mes )?(?:enfants?|gamins?|b[ée]b[ée]s?|d[ée]butants?)|mieux|(?:bien |tr[èe]s |plus )?(?:claires?|faciles?)(?: et (?:simples?|compl[èe]tes?))?(?: [àa] comprendre)?)|(?<=(?:re)?fai[st] )la m[êe]me chose|(?<=(?:actualit\p{L}*|actus?|nouvelles|news|infos) )(?:de (?:cette|la) semaine|de ce mois|du (?:jour|mois|moment)))(?!\p{L})/giu;
const AVIS = /^(?:rat|nul|marche|fonctionn|bien|genial|belle|bon|lent|bug|cass|horrible|magnifique|jolie?|excellent|incomplet|trop|pas$|ne$|n$|gratuit|pro$|professionnel)/;

const SUR_LE = /(?<!\p{L})(?:sur|[àa] propos d[e’']|concernant)\s*((?:l[’']|la |le |les |une? ))/iu;
const sorteDe = (m, brut) => {
  if (/^\d+$/.test(m)) return 'nombre'; if (EXPLIQUER.has(m)) return 'expliquer'; if (ANIMER.has(m)) return 'animer'; if (DESSIN.has(m)) return 'dessin'; if (FILM.has(m)) return 'film';
  if (FAIRE.has(m)) return 'faire'; if (ACTU.has(m)) return 'actu'; if (LIAISON.has(m) || POLI.has(m)) return 'lien';
  // Une faute : une lettre à partir de cinq, deux à partir de neuf (« explcation », « annimation », « ésplication »). Jamais un nom propre.
  if (AUTRES.has(m) || m.length < 5 || /^\p{Lu}\p{Ll}/u.test(brut) && !/^(?:E|A)/.test(brut)) return 'autre';
  const d = m.length >= 9 ? 2 : 1, proche = l => [...l].some(x => x.length >= 5 && Math.abs(x.length - m.length) <= d && distance(m, x) <= d);
  return proche(EXPLIQUER) ? 'expliquer' : proche(S('animation animations animee animees animer')) ? 'animer' : proche(S('videos video montage montages')) ? 'film' : proche(S('actualite actualites')) ? 'actu' : proche(S('dessin')) ? 'dessin' : 'autre';
};

function lire(texte) {
  const brut = String(texte || '').replace(REGLAGE, ' ').replace(/\s+/g, ' ').trim(); if (!brut || brut.length > 300 || /[\n`{}]/.test(brut) || AILLEURS.test(brut)) return null;
  const l = [...brut.matchAll(/[\p{L}\p{N}]+/gu)].map(x => ({ m: plat(x[0]), brut: x[0], i: x.index, fin: x.index + x[0].length })); if (!l.length) return null;
  l.forEach((x, k) => { x.s = sorteDe(x.m, x.brut); if (x.m === 'fait' && l[k - 1]?.m === 'a') x.s = 'autre'; }); // « il a fait » : un récit
  for (const x of l) if (x.s === 'nombre') x.s = 'autre';
  // « fais une simulation de la Terre qui tourne » : montrer comment ça marche. Un entretien, un prêt ou un examen simulé, c'est autre chose.
  if (/(?<![a-z])simul(?:e|er|es|ation|ations)(?![a-z])/.test(plat(brut)) && !/entretien|embauche|pret(?![a-z])|credit|emprunt|loyer|examen|oral|quiz|vente|client|appel|jeu(?![a-z])|combat|impot|salaire|budget|epargn|econom|argent|scrutin|appli|test/.test(plat(brut))) for (const [k, x] of l.entries()) if (/^simul(?:e|er|es|ation|ations)$/.test(x.m) && (/ation/.test(x.m) ? /^(?:de|du|des|d|sur|anime\w*)$/ : /^(?:moi|le|la|les|l|un|une|comment)$/).test(l[k + 1]?.m || '')) { x.s = 'animer'; if (!/ation/.test(x.m)) x.m = 'anime'; }
  const p0 = plat(brut);
  if (/^(?:plus|pas|sans|non|stop|arrete\w*|assez)(?![a-z])/.test(p0) || /^(?:c'est|c est|voici|voila|super|belle|jolie|bonne|bravo)(?![a-z])/.test(p0) && !/(?<![a-z])(?:quoi|fais|fait|fai|veux|peux|explique)(?![a-z])/.test(p0)) return null; // « plus d'animation », « super explication animée »
  if (COUPER.test(p0) && l.some(x => x.s === 'film') || /(?<![a-z])texte anime/.test(p0)) return null; // « comment monter une vidéo » : le montage lui-même
  if (l.some(x => /^films?$/.test(x.m)) && !l.some(x => /^(?:video|montage|animee?s?)/.test(x.m))) return null; // « explique-moi un film », « un film d'animation »
  if (/^(?:propose|donne|conseille|trouve|cherche)(?![a-z])/.test(p0) && !l.some(x => x.s === 'expliquer')) return null; // « propose-moi un dessin animé » (à regarder)
  // « une petite vidéo pour comprendre », « je veux comprendre l'inflation en vidéo » : comprendre, c'est expliquer.
  if (!l.some(x => x.s === 'expliquer')) { const x = l.find((y, k) => /^compren(?:dre|ne)$/.test(y.m) && (k < 5 || ['pour', 'mieux', 'bien'].includes(l[k - 1]?.m))); if (x) x.s = 'expliquer'; }
  // « d'après », « jusqu'à » : pas des mots de liaison de cette demande. « dessin » seul n'anime rien.
  const a = s => l.some(x => x.s === s), forme = x => ['animer', 'film', 'dessin'].includes(x.s);
  const videoSur = a('film') && a('faire') && !l.some(x => /^montages?$/.test(x.m)) && /vid\w* (?:qui parle )?(?:sur|a propos d\w+|de) (?:l'|la |le |les )/.test(p0) && !/(?<![a-z])(?:mon|ma|mes|notre|nos|fichier|dossier)(?![a-z])/.test(p0); // « fais une vidéo sur le big bang »
  if (!a('animer') && !(a('film') && a('expliquer')) && !videoSur) return null; // il faut : animé, ou une vidéo qui explique
  if (a('film') && l.some(x => /^montages?$/.test(x.m)) && !a('expliquer')) return null; // « montage animé » : le montage d'un vrai fichier
  // « explique la vidéo », « anime cette vidéo », « explique l'animation » : la chose elle-même, pas la forme.
  for (let k = 1; k < l.length; k++) if (forme(l[k]) && !/^anim(?:e|ee|es|ees|er|ez)$/.test(l[k].m) && (DEFINI.has(l[k - 1].m) || l[k - 1].m === 'des' && (l[k - 2]?.s === 'expliquer' || /^montages?$/.test(l[k - 2]?.m))) && !SUR_LE.test(brut.slice(0, l[k].i))) return null;
  if (!a('faire') && /^(?:merci|super|bravo|ok|cool)[\s,!]+(?:pour|de|l|ton|ta|cette)(?!\p{L})/u.test(plat(brut))) return null; // « merci pour l'explication animée »
  const actualite = a('actu'), plus = actualite ? { actualite: true } : {};
  const reste = l.map((x, k) => (x.s === 'autre' ? k : -1)).filter(k => k >= 0);
  const propre = (d, f) => { const s = brut.slice(d, f).replace(/^[\s,:;«"“'’-]+|[\s,;:«»"”!?.…-]+$/g, '').replace(/(?:[\s,]+(?:stp|svp|s.il te pla[iî]t|merci|etc|ect))+$/iu, '').trim(); return s.replace(/[^\p{L}\p{N}]/gu, '').length < 2 ? null : s; };
  const rendre = s => { const t = s && sansFin(s); return t && t.replace(/[^\p{L}\p{N}]/gu, '').length > 1 ? { sorte: 'sujet', sujet: t.slice(0, 160), ...plus } : null; };
  if (!reste.length) {
    // « … sur la voix », « … sur l'image et le son » : ces mots sont ici le vrai sujet.
    const sur = SUR_LE.exec(brut), t = sur && brut.slice(sur.index + sur[0].length - sur[1].length).trim(), mots = t ? plat(sansFin(t)).match(/[a-z0-9]+/g) || [] : [];
    if (t && !VAGUE.has(mots[1]) && mots.length > 1) return rendre(propre(brut.length - t.length, brut.length));
    // Rien que des mots de la forme. Il faut quand même une demande : « animation » seule en est une ; « tu veux une animation ? » non plus n'est pas la tienne.
    return /^(?:tu (?:veux|voudrais|preferes?)|c'est quoi|qu'est)/.test(plat(brut)) ? null : { sorte: 'clic', ...plus };
  }
  const premier = reste[0], derniere = l.findLastIndex((x, k) => k < premier && (forme(x) || x.s === 'expliquer')), avant = l.findIndex((x, k) => k > reste.at(-1) && forme(x));
  // « explique moi en animation la politique », « explique en dessin animé les trous noirs » : la forme passe devant, le sujet suit.
  const devant = /^[^,:]*?(?<!\p{L})(?:expli|espli|racont|parl)\p{L}*(?:[- ](?:moi|nous))?\s+(?:en|avec|sous forme d[e’'])\s*(?:une? |des |l[’'])?(?:animations?|anim\p{L}*|vid[ée]os?|dessins? anim\p{L}*)\s+(?=(?:l[’']|la |le |les |une? |comment |pourquoi |du |des |de )?\p{L})/iu.exec(brut);
  if (devant && l[premier].i >= devant[0].length) return rendre(propre(devant[0].length, brut.length)?.replace(/^(?:sur |[àa] propos d[e’'] ?|de |d[’'])(?=\p{L})/iu, ''));
  // « explique moi la politique américaine en animé » : le sujet est entre « explique » et « en… ».
  const e = l.findIndex(x => (x.s === 'expliquer' && !/ion/.test(x.m) || /^(?:montr|racont|parl)/.test(x.m)) && x.s !== 'autre' || /^c$/.test(x.m) && /^c.?est quoi/.test(p0) || /^anime[rz]?$/.test(x.m) && x.s === 'animer');
  const demande = e >= 0 && l.slice(0, e).every(x => x.s !== 'autre') && !/^(?:comment|pourquoi|qui|quel)/.test(l[0].m);
  if (demande && avant > e && derniere <= e && premier > e) {
    let f = avant; while (f - 1 > reste.at(-1) && (l[f - 1].s === 'lien' || l[f - 1].s === 'actu' || l[f - 1].s === 'faire' || l[f - 1].s === 'expliquer')) f--;
    if (!l.slice(f, avant + 1).some(x => ['en', 'avec', 'par', 'sous', 'et', 'une'].includes(x.m))) return null;
    let d = e + 1; while (['moi', 'nous', 'toi'].includes(l[d]?.m)) d++;
    return rendre(propre(l[d].i, l[f].i)?.replace(l[e].m === 'c' ? /^est quoi (?:que )?/iu : /^parl/.test(l[e].m) ? /^(?:de |d[’'])/iu : /^$/, ''));
  }
  // « anime moi la photosynthèse » : le verbe suffit.
  if (demande && /^anime[rz]?$/.test(l[e].m) && derniere === e && !a('film') && /^(?:moi|la|le|les|l)$/.test(l[e + 1]?.m || '') && !/^(?:reunion|soiree|debat|atelier|emission|equipe|groupe|fete|bal|page|bouton|titre|texte|images?$|photos?$|personnage)/.test(l[premier].m)) return rendre(propre(l[l[e + 1].m === 'moi' ? e + 2 : e + 1].i, brut.length));
  // « … sur les volcans », « … des trous noirs », « … qui explique l'inflation », « … de comment marche un vaccin ».
  if (derniere < 0) return null;
  if (!l.slice(0, premier).some(x => x.s === 'faire' || x.s === 'expliquer')) { if (l.findIndex(x => forme(x)) > 2) return null; }
  const entre = l.slice(derniere, premier), k = entre.findIndex(x => ACCROCHE.has(x.m) || /^expliqu/.test(x.m));
  const accroche = k > 0 ? k : /^(?:qui|que)$/.test(entre[1]?.m || '') ? (/^(?:montr|racont|parle)/.test(entre.at(-1).m) ? entre.length : -1) : l[derniere].m.startsWith('expliqu') && !/ion/.test(l[derniere].m) ? 0 : ACCROCHE.has(l[premier].m) ? entre.length : -1;
  if (accroche < 0) {
    // « fait une explication animé politique américaine » : sans petit mot. Seulement après un vrai ordre, et jamais un avis.
    const colle = brut.slice(l[derniere].fin, l[premier].i); if (a('expliquer') && (a('faire') || /:/.test(colle)) && !AVIS.test(l[premier].m) && reste.length <= 6 && entre.length <= 2) return rendre(propre(l[derniere].fin, brut.length));
    return null;
  }
  const c = accroche < entre.length ? entre[accroche] : null, mot = c?.m, debut = !c ? l[premier].i : ['comment', 'pourquoi'].includes(mot) ? c.i : c.fin;
  let s = propre(debut, brut.length); if (!s || AVIS.test(l[premier].m) && !['comment', 'pourquoi'].includes(mot)) return null;
  if (/^une?\s.+\squi\s/iu.test(s)) return null; // « un chat qui saute » : un dessin, pas une explication
  s = s.replace(/^(?:de |d[’'])(?=\p{L})/iu, '');
  return rendre(`${{ du: 'le ', des: 'les ' }[mot] || ''}${s}`);
}

// Une longue demande : « fait une explication animé de … tu explques dans la vidéo … note qu'il a 25 ans … » (essai réel du 30 déc. 2026). Le début dit
// le sujet ; la suite, ce que tu veux y voir. On coupe là où commence une consigne, et les mots de la suite ne changent plus le sens du début.
const DIRE = String.raw`(?:e[sx]pl\p{L}*|montr\p{L}*|racont\p{L}*|parl\p{L}*|di[st]|dois|devras?|peux|met\p{L}*|ajout\p{L}*|fai[st]|commenc\p{L}*|d[ée]taill\p{L}*|pr[ée]cis\p{L}*)`;
const DEBUT = [String.raw`(?:tu|vous) (?:m[e'’] ?|nous |y )?${DIRE}(?!\p{L})`, String.raw`(?:notez?|sachez?|pr[ée]cisez?|imaginez?|supposez?|consid[èe]rez?) (?:bien )?(?:qu[e'’]|:)`, String.raw`(?:il faut|faut|je veux|je voudrais|j[’']aimerais) (?:que|qu[’']|aussi|bien|montrer|expliquer|parler|dire|voir)`,
  String.raw`en (?:m[e'’] ?)?(?:e[sx]pliquant|montrant|racontant|parlant|d[ée]taillant|pr[ée]cisant)`, String.raw`dans (?:la|cette|ta) vid[ée]o`, String.raw`(?:montre|explique|raconte|parle|ajoute|d[ée]taille|dis|commence|termine|finis|pr[ée]cise)[- ](?:moi|aussi|par|bien|dans|que|comment|pourquoi|ce)(?!\p{L})`].join('|');
const CONSIGNE = new RegExp(String.raw`(?:(?<=\p{L}{3}|\d|[)»"])\.+(?=\s|$)|\.{2,}|[!?;…\n])[\s.!?;…]*|(?<!(?:^|[\s,'’])(?:comment|pourquoi|quand|que|quoi|si|o[uù]|qui|lequel|laquelle))[\s,:-]+(?=(?:et |puis |aussi )?(?:${DEBUT}))`, 'giu');
const couperA = t => { CONSIGNE.lastIndex = 0; const m = CONSIGNE.exec(t); CONSIGNE.lastIndex = 0; return m ? t.slice(0, m.index) : t; };
const LONGUE_MAX = 4000, mots = t => (t.match(/[\p{L}\p{N}]+/gu) || []).length;
function longue(brut) {
  let clic = null;
  for (const m of brut.matchAll(CONSIGNE)) {
    const tete = brut.slice(0, m.index).trim(); if (tete.length > 300) break;
    const suite = brut.slice(m.index + m[0].length).replace(/^[\s,;:.!?…-]+/, '').trim(); if (mots(suite) < 2 || mots(tete) < 2) continue;
    const lu = lire(tete); if (!lu) continue;
    if (lu.sorte === 'sujet') return { ...lu, consignes: suite };
    clic ||= { ...lu, consignes: suite };
  }
  if (!clic) return null;
  // « fais une explication animée, tu expliques comment marche un vaccin » : le sujet est dans la suite.
  const e = /^(?:et |puis |alors )?(?:(?:tu|il faut que tu|je veux que tu) )?(?:m[e'’] ?)?(?:e[sx]pli\p{L}*|montr\p{L}*|racont\p{L}*|parl\p{L}*|le (?:sujet|th[èe]me)(?: (?:est|c[’']est))?)(?:[- ]moi)?\s*:?\s*(?:dans la vid[ée]o )?(?:de |sur )?((?:comment|pourquoi|l[ae]s?|l[’']|une?|des|ce qu)[^.!?;…\n]{3,150})/iu.exec(clic.consignes);
  const s = e && couperA(e[1]).trim(); if (!s || VAGUE.has((plat(s).match(/[a-z0-9]+/g) || [])[1])) return clic;
  const reste = clic.consignes.slice(e.index + e[0].length).replace(/^[\s,;:.!?…-]+/, ''); return { ...clic, sorte: 'sujet', sujet: sansFin(s).slice(0, 160), consignes: reste };
}
export function lireDemande(texte) {
  const brut = String(texte || '').trim(); if (!brut || brut.length > LONGUE_MAX || /[`{}]/.test(brut.slice(0, 300))) return null;
  return longue(brut) || lire(brut);
}
// Dans les consignes, ce que l'explication doit dire : « dans quoi il doit investir en premier », « comment structurer sa fortune ».
export const questionsDe = consignes => String(consignes || '').split(/[.!?;…\n]+|,|\s(?:et|puis|ensuite)\s(?=comment|pourquoi|o[uù]|quand|combien|dans quoi)|\s(?=(?:comment|pourquoi|combien|dans quoi) )/iu).map(x => x.replace(/^(?:et |puis |aussi )?(?:tu |il faut )?(?:m[e'’] ?)?(?:e[sx]pl\p{L}*|montr\p{L}*|racont\p{L}*|dis|parl\p{L}*|d[ée]taill\p{L}*)(?:[- ]moi)?\s*(?:dans la vid[ée]o)?\s*/iu, '').replace(/\s*(?:etc|ect)$/iu, '').trim()).filter(x => /^(?:comment|pourquoi|combien|quand|qui|quel\p{L}*|o[uù]|d[’']o[uù]|dans quoi|[àa] quoi|avec quoi|ce qu)(?!\p{L})/iu.test(x) && mots(x) > 2).slice(0, 4);

// « peux-tu m'expliquer la politique aux etats unis ? » → « la politique aux États-Unis » : ce qu'on cherche, et le titre du dessin animé.
const PAYS = [[/(?<!\p{L})[ée]tats?[- ]?unis(?!\p{L})/giu, 'États-Unis'], [/(?<!\p{L})usa(?!\p{L})/giu, 'USA'], [/(?<!\p{L})royaume[- ]uni(?!\p{L})/giu, 'Royaume-Uni']];
export function sujetDe(question) {
  let t = String(question || '').replace(/\s+/g, ' ').trim(), avant; const garde = t;
  do { avant = t; t = t.replace(/^(?:(?:stp|svp|l[ée]o|bonjour|salut|bonsoir|coucou|hey|alors|ok|et|dis[- ]moi|s.il te pla[iî]t)(?!\p{L})[\s,!:]*)+/iu, '')
    .replace(/^(?:est[- ]ce que )?(?:tu peux|peux[- ]tu|pourrais[- ]tu|tu pourrais|(?:je veux|je voudrais|j.aimerais) (?:que tu |savoir |comprendre |conna[iî]tre )?|j.ai besoin de (?:comprendre|savoir) )\s*/iu, '')
    .replace(/^(?:m[’' ])?(?:e[sx]pli(?:qu|k|c)|parl|racont)(?:e[rsz]?)(?:[- ]?(?:moi|nous))?(?:\s+(?:en d[ée]tail|simplement|bri[èe]vement|en gros|un peu|rapidement|vite))?\s+(?:ce qu[’']est |ce que (?:c[’']est qu(?:e |[’'])|sont |veut dire )|de |du |d[’'])?/iu, '')
    .replace(/^(?:une? |l[’'])?explications? (?:sur|de|du) /iu, '')
    .replace(/^(?:c.?est|c) quoi\s+|^qu.?est[- ]ce que (?:c.est que )?|^que? (?:sais[- ]tu|signifie|veut dire) (?:de |sur )?/iu, '').trim(); } while (t !== avant);
  t = t.replace(/[\s?!.,;:]+$/, '').replace(/\s+(?:stp|svp|s.il te pla[iî]t|merci)$/iu, '').trim(); if (t.replace(/[^\p{L}\p{N}]/gu, '').length < 2) t = garde;
  return PAYS.reduce((x, [re, bon]) => x.replace(re, bon), t).slice(0, 160);
}
// « Explique-moi les trous noirs » → vrai ; « explique mieux », « explique-moi ça », « explique-moi l'application » → faux.
const PAS_LE_MONDE = /^(?:expli|ca(?![a-z])|cela|cet?(?![a-z])|cette|ces(?![a-z])|mieux|plus|moins|moi(?![a-z])|bien|encore|autrement|simplement|en |la suite|le reste|pourquoi(?: tu|$)|comment$|comment (?:ca|tu|faire pour te|brancher|t'))|(?<![a-z])(?:leo|toi|ton|ta|tes|mon|ma|mes|notre|nos|branche\w*)(?![a-z])|^(?:les? |la |l'|un |une )?(?:appli\w*|extensions?|boutons?|cerveaux?|cartes?|reglages?|tableau|routines?|modes?)$/;
export const aExpliquer = texte => { const t = String(texte || ''); if (!/(?<!\p{L})e[sx]pli(?:qu|k|c)(?:e[srz]?|ons|er)?(?!\p{L})/iu.test(t)) return false; const s = plat(sujetDe(t)).replace(/-/g, ' ').trim(); return s.length > 2 && !PAS_LE_MONDE.test(s); };
