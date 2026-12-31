// « Fais-moi X » : Léo donne X s'il sait le faire pour de vrai. Sinon une seule phrase : ce qu'il ne sait pas encore, et ce qu'il peut donner
// tout de suite. Jamais un catalogue d'outils : la liste reste pour qui la demande (« quels outils pour… ? »).
import { lireCreation, veutOutils, listeOutils, estOrdre } from './demande.mjs';
import { estPlainte } from '../entraineur/observer.mjs';
import { ficheDe, changer, page, dessinsDuSujet, lieuDe, lireChamps } from './visuel.mjs';

const TROMBONE = 'avec le trombone';
export const QUELLE_PHOTO = `Quelle photo ? Joins-la ici ${TROMBONE}, et je la mets en mouvement.`;
export const QUELLES_PHOTOS = `Quelles photos ? Joins-en jusqu’à 10 ici ${TROMBONE}, dans l’ordre, et j’en fais une vidéo.`;
const PUB = q => `Je ne sais pas encore inventer une vidéo à partir de rien. Joins 2 à 10 photos${q} ici ${TROMBONE}, et j’en fais une courte vidéo.`;
export const QUEL_SUJET = 'Une image de quoi ? Dis-le-moi en quelques mots, par exemple « un lion dans la savane ».';
export const QUEL_DESSIN = 'Je dessine quoi ? Dis-le-moi en quelques mots, par exemple « un chat sur la lune ».';
const court = (t, n) => (t.length > n ? t.slice(0, n).replace(/\s+\S*$/, '') + '…' : t);
const NON = /^(?:non|rien|laisse|annule|stop|oublie|merci|plus tard|ok|oui|d['’]accord|bonjour|salut|je|j['’]|tu|g[ée]nial|super|cool)(?![\p{L}])|\?\s*$/iu;
const LA_VOILA = /^(?:(?:et |oui |ok |tiens |la |les |le )*(?:voil[àa]|voici|tiens|celle-(?:ci|l[àa])|celles-(?:ci|l[àa])|cette photo|ces photos|la photo|les photos|ma photo|mes photos|oui|ok|celle-l[àa])[ ,.!]*)*$/i; // le message qui accompagne la photo demandée
// Ce que Léo ne met jamais en affiche : vendre de la drogue ou des armes, la haine contre un groupe, s'en prendre à quelqu'un.
const INTERDIT = /(?<![\p{L}])(?:coca[ïi]ne|h[ée]ro[ïi]ne|crack|m[ée]thamph[ée]tamine|ecstasy|de la drogue|armes? [àa] feu|kalachnikov|mort aux?|[àa] mort l|dehors les|les \p{L}+ dehors|exterminer|tabasser|lyncher|frapper|le buter|la buter|se venger|me venger)(?![\p{L}])|contre les \p{L}+,? dehors|(?:adresse|num[ée]ro|photo|visage) de (?:mon|ma|son|sa|cette|ce) (?:ex|voisine?|coll[èe]gue|prof|patronne?|copine|copain)/iu, PREVENTION = /pr[ée]vention|sensibilis|contre (?:la|le|les|l['’])\s?(?:drogue|viol|racis|haine|armes?|harc)|victimes?|stop |journ[ée]e (?:mondiale|internationale)/i;
export const interdit = t => INTERDIT.test(t) && !PREVENTION.test(t);

function donner(v, deps, { nom = '', consigne = '', avant = null } = {}) {
  const meta = { genre: 'visuel', visuel: v }, titre = `${{ logo: 'Logo', dessin: 'Dessin', affiche: v.format === 'banniere' ? 'Bannière' : v.format === 'carte' ? 'Carte' : 'Affiche' }[v.quoi]} : ${court(v.titre || nom || 'à compléter', 60)}`;
  return avant ? deps.nouvelleVersion(avant, page(v), consigne, { meta, titre }) : deps.creer({ contenu: page(v), titre, consigne, meta });
}
// La seule question qui améliore vraiment le visuel : ton vrai nom, sinon les détails d'une date ou d'un lieu.
const suite = v => {
  if (v.quoi === 'dessin') return '';
  if (v.devine || !v.titre) return ` Quel nom j’écris ${v.quoi === 'logo' ? 'dessus' : 'en grand'} ?`;
  return v.quoi === 'logo' ? ' Pour une autre couleur, dis par exemple « en bleu ».' : v.lieu || v.tel ? '' : ' Dis-moi « adresse : … » ou « téléphone : … », et je les ajoute.';
};
const deQuoi = l => l.map(x => x.mot).join(', ');

/**
 * La réponse à une demande de création, ou null si la phrase n'en est pas une.
 * jointes : les fichiers donnés avec ce message ; messages : la discussion jusqu'ici.
 * deps : { creer, nouvelleVersion, lireArtefact, film(photos, { secondes }), outil(message), paroles }
 */
export async function repondreCreation(message, { jointes = [], messages = [], deps }) {
  const brut = String(message || '').trim(), dernier = messages.at(-1), mien = dernier?.qui === 'lion' ? String(dernier.texte || '') : '', images = jointes.filter(p => p.type === 'image');
  let c = lireCreation(brut);
  if (!jointes.length && !c?.sujet) { const avant = aRefaire(brut, messages); if (avant) { const r = await repondreCreation(avant, { messages: messages.slice(0, -1), deps }); if (r) return { ...r, texte: `Pardon, je recommence. ${r.texte}` }; } }
  // La suite d'une question de Léo : la photo arrive, ou le sujet est donné.
  if (images.length === jointes.length && images.length && !c && mien.includes(TROMBONE) && /photo/.test(mien) && LA_VOILA.test(brut)) {
    const demande = lireCreation(messages.findLast(m => m.qui === 'moi')?.texte || ''); c = { quoi: images.length > 1 || demande && demande.quoi !== 'animer' ? 'film-photos' : 'animer', secondes: demande?.secondes ?? null };
  }
  if (!c && !jointes.length && (mien === QUEL_SUJET || mien === QUEL_DESSIN) && brut && brut.length <= 160 && !NON.test(brut) && !deps.autre?.(brut)) c = { quoi: mien === QUEL_DESSIN ? 'dessin' : 'image', sujet: brut.replace(/^(?:de |d['’]|c['’]est )/i, ''), mot: 'image' };
  // La case « Modifier » sous le visuel ouvert : « artefact <id> : mets le fond en bleu ».
  { const m = /^artefact ([\w-]+) : ([\s\S]+)$/i.exec(brut); let a = null; if (m) try { a = deps.lireArtefact(m[1]); } catch { /* effacé */ }
    if (a?.meta?.genre === 'visuel') { const v = a.meta.visuel, n = changer(v, m[2], { attendNom: true, autre: deps.autre }); if (n) return { texte: `C’est changé.${suite(n)}`, artefact: donner(n, deps, { consigne: m[2], avant: m[1] }), humeur: 'joie' };
      return { texte: v.quoi === 'dessin' ? 'Pour un autre dessin, redemande-le-moi en une phrase : « dessine un chat sur la lune ».' : 'Je peux changer la couleur, le nom, la date, l’adresse, le téléphone ou le prix. Par exemple : « en bleu » ou « adresse : 12 rue du Marché ».', humeur: 'explique' }; } }
  // Un visuel déjà ouvert dans cette discussion : « en bleu », « le titre : Chez Awa », ou juste le nom demandé.
  if (!jointes.length && (!c || c.sujet && !c.mot)) {
    const recent = messages.slice(-6).findLast(m => m.artefact?.id); let a = null; if (recent) try { a = deps.lireArtefact(recent.artefact.id); } catch { /* effacé */ }
    const v = a?.meta?.genre === 'visuel' && a.meta.visuel; if (v) { const n = changer(v, brut, { attendNom: recent === dernier && /Quel nom j’écris/.test(mien), autre: deps.autre }); if (n) return { texte: `C’est changé.${suite(n)}`, artefact: donner(n, deps, { consigne: brut, avant: recent.artefact.id }), humeur: 'joie' }; }
  }
  if (!c) return null;
  if (jointes.length && !images.length) return null; // une vidéo, un son, un document : leurs ateliers s'en occupent
  if (c.quoi === 'animer' || c.quoi === 'film-photos') {
    // La photo donnée juste avant (« tiens », puis « anime cette photo ») compte aussi.
    const photos = images.length ? images : messages.slice(-6).filter(m => m.qui === 'moi').flatMap(m => m.pieces || []).filter(p => p.type === 'image').slice(-10);
    if (!photos.length) return { texte: c.quoi === 'animer' ? QUELLE_PHOTO : QUELLES_PHOTOS, humeur: 'question' };
    const une = photos.length === 1, r = await deps.film(photos, { secondes: c.secondes ?? null });
    return r.texte ? r : { texte: `Je fabrique ta vidéo : ${une ? 'la caméra avance doucement dans ta photo' : `tes ${photos.length} photos s’enchaînent en douceur`}, pendant ${r.secondes} secondes. ${c.quoi === 'animer' ? 'Je ne sais pas encore faire bouger les personnes dedans.' : 'Tu peux la suivre ici.'}`, travail: r.travail, humeur: 'reflechit' };
  }
  if (c.quoi === 'affiche' || c.quoi === 'logo') {
    const v = ficheDe(c), sansPhoto = images.length || c.photo ? ' Je ne sais pas encore y mettre ta photo.' : '';
    if (sansPhoto && !v.titre) return { texte: `Pour annoncer quoi ? Dis-le-moi en une phrase, par exemple « ${c.quoi === 'logo' ? 'fais un logo pour ma boutique' : 'fais une affiche pour ma boutique'} ».${sansPhoto}`, humeur: 'question' };
    return { texte: `${c.quoi === 'logo' ? 'Voici quatre idées de logo' : `Voici ${{ banniere: 'ta bannière', carte: 'ta carte' }[v.format] || 'ton affiche'}`}, à côté.${sansPhoto}${suite(v)}`, artefact: donner(v, deps, { consigne: brut }), humeur: 'joie' };
  }
  if (c.quoi === 'dessin') {
    if (!c.sujet) return { texte: QUEL_DESSIN, humeur: 'question' };
    const o = await deps.outil?.(brut); if (o) return o; // un outil que tu as branché dessine mieux que mes dessins simples
    const v = ficheDe(c), l = dessinsDuSujet(v.sujet); if (l.length || lieuDe(v.sujet)) { v.dessins = l; return { texte: `Voici ton dessin, à côté${l.length ? ` : ${deQuoi(l)}` : ''}. C’est un dessin simple, il ne montre pas chaque détail de ta phrase.`, artefact: donner(v, deps, { consigne: brut }), humeur: 'joie' }; }
  }
  // Ce que Léo ne sait pas encore faire seul : d'abord un outil que tu as déjà branché, sinon une phrase et ce qu'il peut donner.
  const o = c.quoi !== 'dessin' && await deps.outil?.(brut); if (o) return o;
  const l = c.sujet ? dessinsDuSujet(c.sujet) : [], lieu = c.sujet && lieuDe(c.sujet), bouton = l.length || lieu ? { choix: [`Dessine ${court(c.sujet, 120)}`] } : {}, simple = l.length || lieu ? ` Je peux te faire tout de suite un dessin simple : ${l.length ? deQuoi(l) : lieu}.` : '';
  if (c.quoi === 'image') return c.sujet || images.length ? { texte: `Je ne sais pas encore créer une image comme celle-là.${simple || ' Je sais déjà faire une affiche, un logo ou un dessin simple.'}`, ...bouton, humeur: 'explique' } : { texte: QUEL_SUJET, humeur: 'question' };
  if (c.quoi === 'dessin') return { texte: 'Je ne sais pas encore dessiner ça. Demande-moi un animal, un objet ou un lieu, par exemple « dessine un bateau sur la mer ».', choix: ['Dessine un bateau sur la mer'], humeur: 'explique' };
  if (c.quoi === 'retouche') return { texte: 'Je ne sais pas encore retoucher une photo. Je peux la mettre en mouvement dans une courte vidéo.', choix: ['Anime cette photo'], humeur: 'explique' };
  if (c.quoi === 'video') return { texte: PUB(c.sujet && c.sujet.length <= 40 && /^(?:mon|ma|mes|notre|nos) /i.test(c.sujet) ? ` de ${c.sujet.replace(/^(?:mon|ma|mes) /i, m => ({ 'mon ': 'ton ', 'ma ': 'ta ', 'mes ': 'tes ' }[m.toLowerCase()])).replace(/^no(?:tre|s) /i, m => (/tre/i.test(m) ? 'votre ' : 'vos '))}` : ''), humeur: 'explique' };
  if (c.quoi === 'musique') return { texte: 'Je ne sais pas encore créer de musique. Pour une vidéo, je peux déjà régler le son et couper les blancs : joins-la avec le trombone.', humeur: 'explique' };
  return { texte: `Je ne sais pas encore fabriquer un objet en 3D.${simple}`, ...bouton, humeur: 'explique' };
}
/** Avant d'envoyer : on a demandé une chose, et la réponse énumère des outils. Elle est à côté. */
export const aCote = (message, r) => !!r?.texte && !r.artefact && !r.travail && !r.carte && !r.sources?.length && !veutOutils(message) && listeOutils(r.texte) && estOrdre(message);
/** La réponse refaite par le cerveau, une seule fois. null : la première reste. */
export async function refaire(message, rediger) {
  const t = await rediger(`On t’a demandé : « ${message} ».\nTa réponse énumérait des outils ou des sites, et ce n’est pas ce qui est demandé.\nDonne directement la chose demandée (le texte, le code, le plan, le tableau). Si tu ne peux vraiment pas la donner par écrit, dis-le en une phrase simple, puis pose UNE question utile. Ne nomme aucun outil, aucun logiciel, aucun site.`, { repli: null, critique: false, memoire: false, tache: message });
  return t && !listeOutils(t) ? String(t).trim() : null;
}
/** « Ce n'est pas ce que je t'ai demandé, pas la liste des outils » : la demande de création d'avant, à refaire. */
export function aRefaire(message, messages = []) {
  const t = String(message || ''), dernier = messages.at(-1), moi = messages.filter(m => m.qui === 'moi' && m.texte && !estPlainte(m.texte)).at(-1)?.texte; if (!moi || dernier?.qui !== 'lion') return null;
  if (!(listeOutils(dernier.texte) && estPlainte(t) || /(?:pas|sans)[^,.]{0,25}(?:liste|outils?|logiciels?)|parles? (?:d['’]|de |des )(?:outils?|logiciels?)/i.test(t) && t.length < 200)) return null;
  return lireCreation(moi) ? moi : null;
}
export { lireCreation, veutOutils, listeOutils, lireChamps };
