// Le mail demandé dans le chat. Un petit cerveau rate un gros JSON écrit à la main (« Mon cerveau n'a pas réussi à écrire ce mail ») :
// Léo lui donne des cases à remplir, vérifie ce qu'il rend, et sait écrire lui-même un mail simple quand le motif est dit.
import { aPlat } from './modeles.mjs';

const ADRESSE = /[^\s@<>()":,;]+@[^\s@<>()":,;]+\.[a-z]{2,}/i;
/** « écris un mail à mon patron : je veux mes congés » → { qui, motif }. null : le motif n'est pas dit. */
export function lireDemande(t) {
  const s = String(t).replace(/[’‘]/g, "'").replace(/\s+/g, ' ').trim(), m = /\b(?:mail|courriel|message|r[ée]ponse)\s+(?:[àa]|pour|pr)\s+([^:]{2,60}?)\s*(?::|,\s*(?=(?:je|il|elle|on|nous|j'|c'est|ma|mon)(?!\p{L}))|\s(?:pour (?:lui |leur )?(?:dire|expliquer|annoncer|demander) (?:que |ke |de )|que |ke ))\s*(.{4,400})$/iu.exec(s);
  return m && !ADRESSE.test(m[1]) ? { qui: m[1].trim(), motif: m[2].replace(/[\s.!]+$/u, '').trim() } : null;
}
const maj = x => x.charAt(0).toUpperCase() + x.slice(1);
const DE = [[/^le\s+/i, 'du '], [/^les\s+/i, 'des '], [/^(?=la\s|l'|mon\s|ma\s|mes\s|un\s|une\s|cette?\s|son\s|sa\s)/i, 'de ']];
/** Sans cerveau : un mail court et juste, avec ses mots à elle. */
export function mailSimple(t, prenom = '') {
  const d = lireDemande(t); if (!d) return null;
  const nom = /^(?:l[ea]s?\s|l'|mon\s|ma\s|mes\s|une?\s|cette?\s|son\s|sa\s)/i.test(d.motif) && d.motif.split(/\s+/).length <= 6 && !/(?<!\p{L})(?:est|sont|a|ont|va|vont|viendra|veut|peut|marche|fuit)(?!\p{L})/iu.test(d.motif), de = DE.find(([r]) => r.test(d.motif));
  const corps = nom ? `Je vous écris au sujet ${de ? d.motif.replace(de[0], de[1]) : `de ${d.motif}`}. Pouvez-vous me dire comment on peut régler cela ?` : `Je vous écris pour vous dire ceci : ${d.motif}.`;
  return { a: '', destinataire: d.qui, objet: maj(d.motif).slice(0, 60), corps: `Bonjour,\n\n${corps}\n\nMerci d’avance,\n${prenom || '[ton prénom]'}`, pieces: [] };
}
/** Un fichier à joindre : seulement s'il en a parlé, ou un CV pour postuler. Un petit cerveau demandait « photo fuite, rapport inspection ». */
export const piecesDites = (t, pieces) => { const n = aPlat(t), postule = /candidat|postul|embauch|stage|emploi/.test(n); return (pieces || []).map(x => String(x).trim()).filter(x => x && x.length < 60 && (aPlat(x).split(' ').some(m => m.length > 1 && m !== 'de' && n.split(' ').includes(m)) && /joi|joint|cv|devis|factur|portfolio|fichier|document|photo|attestation|diplome|lettre|releve|contrat/.test(n) || postule && /^(?:cv|curriculum|lettre de motivation|portfolio)/i.test(aPlat(x)))).slice(0, 4); };

const FAUX = /\[(?:nom|adresse|date|votre|objet)[^\]]*\]|^(?:objet|sujet)\s*:/im;
export async function ecrireMail(t, { moi = '', prenom = '', remplir, TEXTE, liste }) {
  const d = await remplir(`Écris le mail que cette personne te demande. Elle parle à la première personne (« je ») et signe ${prenom || '[ton prénom]'}. Ton poli, humain, court : trois à six phrases, sans formule creuse. Garde ses vrais détails, n’invente ni nom, ni date, ni chiffre, ni adresse.
${moi ? `Qui elle est :\n${moi}\n` : ''}Sa demande : ${t}

Le champ « objet » : le sujet du mail en quelques mots. Le champ « corps » : le mail entier, de « Bonjour » à la signature. Le champ « destinataire » : à qui il est écrit. Le champ « pieces » : les fichiers qu’elle dit vouloir joindre, sinon une liste vide.`, { objet: TEXTE, corps: TEXTE, destinataire: TEXTE, pieces: liste(0, 3) }, { max: 480, delaiMs: 120_000 }).catch(e => { if (e?.name === 'AbortError' || /arr[êe]t/i.test(e?.message || '')) throw e; return null; });
  const simple = mailSimple(t, prenom), corps = String(d?.corps || '').replace(/^\s*(?:objet|sujet)\s*:.*\n+/i, '').trim();
  const r = corps.length > 20 && !FAUX.test(corps.replace(/\[ton prénom\]/g, '')) ? { destinataire: String(d.destinataire || '').slice(0, 80), objet: String(d.objet || '').replace(/^\s*(?:objet|sujet)\s*:\s*/i, '').replace(/\s+/g, ' ').trim().slice(0, 100) || simple?.objet || 'Bonjour', corps, pieces: piecesDites(t, d.pieces) } : simple;
  return r && { ...r, a: ADRESSE.exec(t)?.[0].replace(/[.]+$/, '') || '' }; // l'adresse vient de sa phrase, jamais du cerveau
}
