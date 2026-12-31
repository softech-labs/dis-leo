// « Je veux étudier à l'étranger mais j'ai zéro franc » : la personne demande des bourses, sans dire le mot. Un petit cerveau seul en
// invente (de fausses agences, de faux sites) : Léo en fait une vraie recherche, avec ses pages. Trouvé par les testeurs humains.
import { plat } from './validite.mjs';
import { distance } from './comprendre.mjs';

const D = '(?<![a-z])', F = '(?![a-z])', re = s => new RegExp(`${D}(?:${s})${F}`);
const PAYS = { canada: 'au Canada', quebec: 'au Québec', maroc: 'au Maroc', senegal: 'au Sénégal', luxembourg: 'au Luxembourg', japon: 'au Japon', portugal: 'au Portugal', bresil: 'au Brésil', rwanda: 'au Rwanda', benin: 'au Bénin', gabon: 'au Gabon', cameroun: 'au Cameroun', mali: 'au Mali', belgique: 'en Belgique', france: 'en France', suisse: 'en Suisse', allemagne: 'en Allemagne', angleterre: 'en Angleterre', chine: 'en Chine', turquie: 'en Turquie', tunisie: 'en Tunisie', algerie: 'en Algérie', russie: 'en Russie', inde: 'en Inde', italie: 'en Italie', espagne: 'en Espagne', irlande: 'en Irlande', suede: 'en Suède', norvege: 'en Norvège', finlande: 'en Finlande', hongrie: 'en Hongrie', pologne: 'en Pologne', roumanie: 'en Roumanie', autriche: 'en Autriche', australie: 'en Australie', 'cote d ivoire': 'en Côte d’Ivoire', 'afrique du sud': 'en Afrique du Sud', 'coree du sud': 'en Corée du Sud', europe: 'en Europe', 'etats unis': 'aux États-Unis', usa: 'aux États-Unis', 'pays bas': 'aux Pays-Bas' };
const NIVEAUX = [[re('doctorats?|these|phd'), 'niveau doctorat'], [re('masters?|master ?[12]|m[12]'), 'niveau master'], [re('licence|bachelor|l[123]'), 'niveau licence'], [re('bac|baccalaureat|terminale'), 'après le bac'], [re('bts|dut|but'), 'niveau BTS']];
const DOMAINES = [[re('mede\\w{0,3}i?c?ine|medeicne|infirmier\\w*|sante'), 'en médecine'], [re('informatique|dev\\w*|programmation'), 'en informatique'], [re('droit'), 'en droit'], [re('gestion|commerce|economie|compta\\w*|finance'), 'en gestion'], [re('ingenieur\\w*|genie civil'), 'en école d’ingénieurs'], [re('agronomie|agriculture'), 'en agronomie'], [re('arts?|design|cinema|musique'), 'en arts']];
const BOURSE = re('bou?r[sdcz]+es?'), ETUDE = re('etu[a-z]*d[a-z]*|etui[a-z]*|universites?|facs?|ecoles?|cursus|formation|bac|master|licence|doctorat|medecine'), PARTIR = re("etranger|ailleurs|autres? pays|partir|bouger|quitter le pays|europe|voyager"), FAUCHE = re("sans (?:argent|un rond|sous|payer|rien|un sou|le sou|moyens?)|fauch[a-z]*|zero (?:fr[a-z]*|euros?|sous?|argent)|trop cher|pas (?:les |de |d ?')?(?:moyens?|argent|sous|assez)|pas d'argent|aides?|financ[a-z]*|gratuit[a-z]*|rien en poche");
// Un papier à écrire ou à lire, une définition, la Bourse des actions : ce n'est pas ça.
const AUTRE = re("ecri[stv]?[a-z]*|redige[a-z]*|lettre|cv|mail|resume[a-z]*|traduis|explique|document|fichier|pdf|c'?est quoi|definition|invente|actions?|bitcoin|cac|rappelle|rappel|recherche approfondie|convention|budget|calcule");

// « éudier », « prtir », « etrnager » : remis droit, seulement ces trois mots.
const DROITS = ['etudier', 'etudes', 'partir', 'etranger', 'medecine'], VRAIS = new Set(['etudie', 'parti', 'partie', 'parties', 'partis', 'parler', 'parmi', 'parier', 'etage', 'etaient', 'etrange', 'etranges', 'manger', 'medecin', 'medecins', 'sortir', 'garder', 'dire']);
const droit = m => (m.length < 5 || VRAIS.has(m) || DROITS.includes(m) ? m : DROITS.find(k => m[0] === k[0] && distance(k, m) <= (k.length > 6 ? 2 : 1)) || m);
const lire = t => plat(t).replace(/[’‘]/g, "'").replace(/[^a-z0-9' ]+/g, ' ').replace(/\s+/g, ' ').trim().split(' ').map(droit).join(' ');
/** Ce qu'elle a dit de ses études : { pays, niveau, domaine }. */
export function details(texte) {
  const t = lire(texte), sans = t.replace(/'/g, ' '), pays = Object.keys(PAYS).find(p => re(p).test(sans));
  return { ...(pays ? { pays: PAYS[pays] } : {}), ...(NIVEAUX.find(([r]) => r.test(t)) ? { niveau: NIVEAUX.find(([r]) => r.test(t))[1] } : {}), ...(DOMAINES.find(([r]) => r.test(t)) ? { domaine: DOMAINES.find(([r]) => r.test(t))[1] } : {}) };
}
export function veutEtudier(texte) {
  const t = lire(texte); if (t.length > 500 || AUTRE.test(t)) return null;
  const d = details(texte), loin = PARTIR.test(t) || !!d.pays;
  return BOURSE.test(t) && (ETUDE.test(t) || loin) || ETUDE.test(t) && loin && FAUCHE.test(t) ? d : null;
}
/** « en Belgique », « j'ai le bac », « médecine » : la suite d'une demande de bourse. null si la phrase dit autre chose. */
const COURT = new Set("en au aux a la le les l un une j'ai jai g ai je chui suis et ou pour pr non oui euh dis allez bah ben bon alors en fait donc c'est ses c plutot finalement mon ma fils fille elle il veut veux va deja eu bac stp svp hein quoi la meme deh rek please hello salut avec sciences etudes faire domaine niveau pays annee premiere deuxieme n'importe".split(' '));
export function precise(texte) {
  if (String(texte).length > 70) return null; const d = details(texte); if (!Object.keys(d).length) return null;
  const reste = lire(texte).split(' ').filter(m => !COURT.has(m) && m.length > 2 && !/^\d+$/.test(m)); return reste.length <= 3 && !AUTRE.test(lire(texte)) ? d : null;
}
export const question = d => `quelles bourses sont ouvertes en ce moment pour étudier ${d.pays || 'à l’étranger'}${d.niveau ? ` ${d.niveau}` : ''}${d.domaine ? ` ${d.domaine}` : ''} ?`;
