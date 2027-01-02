// Les papiers que tout le monde demande : devis, facture, reçu, CV, lettre, contrat de location, attestation…
// Léo a leur modèle, prêt tout de suite, même sans cerveau. Ce qu'il ne sait pas reste entre crochets : il n'invente
// jamais un nom, une adresse, un prix ou une expérience. Le remplissage est dans remplir.mjs.

import { distance } from '../comprendre.mjs';
import { papierDArgent, clientDit, abonnementAArreter } from './oral.mjs';

export const aPlat = t => String(t || '').normalize('NFD').replace(/\p{M}/gu, '').replace(/œ/gi, 'oe').toLowerCase().replace(/[’'`´-]/g, ' ').replace(/[^\p{L}\p{N}@.,:;/ ]+/gu, ' ').replace(/\s+/g, ' ').trim();

const jour = (d = new Date()) => [d.getDate(), d.getMonth() + 1].map(x => String(x).padStart(2, '0')).join('/') + '/' + d.getFullYear();
const ou = (v, trou) => String(v || '').trim() || `[${trou}]`;
const liste = (l, trous) => (l?.length ? l : trous.map(t => `[${t}]`)).map(x => `- ${x}`).join('\n');
const maj = s => s && s[0].toUpperCase() + s.slice(1);

// ---------- Ce que la demande dit déjà ----------
const NOM = String.raw`\p{Lu}[\p{L}'’-]+(?:\s+(?:(?:de|du|la|le|El|Ben)\s+)?\p{Lu}[\p{L}'’-]+){0,3}`;
const PERSONNE = new RegExp(String.raw`(?<![\p{L}])((?:M\.|Mr|Mme|Mlle|Monsieur|Madame|Mademoiselle|Ma[îi]tre|Dr\.?|Docteur)\s+${NOM})`, 'u');
const SOCIETE = new RegExp(String.raw`(?:(?:l[’' ]entreprise|la\s+soci[ée]t[ée]|la\s+bo[îi]te|l[’' ]association)\s+|(?<![\p{L}])chez\s+)(${NOM}|\p{Lu}[\p{L}\d&.'’-]+)`, 'u');
const CLIENT = new RegExp(String.raw`(?:mon|ma|le|la|notre|un|une)\s+client(?:e)?\s+(?:qui s[’']appelle\s+|nomm[ée]e?\s+)?(${NOM})`, 'u');
const APRES_POUR = new RegExp(String.raw`(?<![\p{L}])(?:pour|[àa])\s+(${NOM})(?=\s*(?:[,.;:!?\n]|$|pour\s|chez\s|de\s|d[’']|\d))`, 'u');
// Une demande TOUTE EN MAJUSCULES n'a plus de nom reconnaissable à ses majuscules : on n'en devine pas.
const crie = t => { const l = t.replace(/[^\p{L}]/gu, ''); return l.length > 6 && l === l.toUpperCase(); };
export function nomDit(t) {
  if (crie(t)) return '';
  const m = PERSONNE.exec(t)?.[1] || CLIENT.exec(t)?.[1] || SOCIETE.exec(t)?.[1] || APRES_POUR.exec(t)?.[1] || '';
  return m.replace(/\s+(?:Pour|Et|Bonjour|Svp|Stp|Merci)$/u, '').trim();
}
// À qui la lettre s'adresse : « à la mairie », « au propriétaire », « à mon assurance ».
const LIEUX = {
  mairie: 'la mairie', prefecture: 'la préfecture', ambassade: 'l’ambassade', consulat: 'le consulat', banque: 'la banque', assurance: 'l’assurance', ecole: 'l’école', college: 'le collège', lycee: 'le lycée',
  universite: 'l’université', caf: 'la CAF', impots: 'le service des impôts', tribunal: 'le tribunal', syndic: 'le syndic', police: 'la police', hopital: 'l’hôpital',
  proprietaire: '[nom de ton propriétaire]', proprio: '[nom de ton propriétaire]', bailleur: '[nom de ton bailleur]', locataire: '[nom de ton locataire]', patron: '[nom de ton employeur]', employeur: '[nom de ton employeur]', directeur: 'la direction', directrice: 'la direction', voisin: '[nom de ton voisin]', operateur: '[nom de ton opérateur]', fournisseur: '[nom de ton fournisseur]',
};
export function destinataire(brut) {
  const n = aPlat(brut), cle = Object.keys(LIEUX).find(k => new RegExp(String.raw`\b(?:a|au|aux|pour|chez)\s+(?:la |le |l |les |mon |ma |notre |un |une |ce |cette |service (?:des |de la )?)?(?:futur |ancien |nouveau )?${k}s?\b`).test(n));
  return cle ? LIEUX[cle] : '';
}
// Le métier : « lettre de motivation pour cuisinier », « CV de vendeuse », « pour un poste d'infirmière ».
export function metierDit(brut) {
  const m = /(?<![\p{L}])(?:cv|motivation|curriculum vitae)\b[\s\S]{0,30}?\s(?:pour|de|d[’' ]|en tant que|comme)\s*(?:[êe]tre\s+|devenir\s+)?(?:un |une |le |la )?(?:(?:poste|emploi|travail|job|place|stage|m[ée]tier)\s+(?:de\s+|d[’' ]\s*|en\s+|dans\s+(?:la\s+|le\s+|l[’'])?)?)?([\p{L}][\p{L} '’/-]{2,48}?)(?=\s+(?:chez|[àa]|au|avec|dans|svp|stp|s[’' ]il|pour|je|qui|merci)(?![\p{L}])|[,.;:!?\n(]|$)/iu.exec(brut)?.[1];
  const v = (m || '').toLowerCase().replace(/^(?:de |d[’' ])/, '').trim();
  return !v || /^(?:moi|mon|ma|mes|toi|lui|elle|nous|un|une|motivation|trouver|chercher|postuler|demander|avoir|ami|amie|fr[èe]re|s[œo]e?ur|fils|fille|m[èe]re|p[èe]re|poste|emploi|travail|job|stage|entreprise|soci[ée]t[ée]|l[’'])(?![\p{L}])/iu.test(v) || /^(?:chez|[àa]|au|dans|avec)\s/iu.test(v) ? '' : v;
}
// Le but : « pour demander un rendez-vous », « pour la fuite d'eau ».
export function objetDit(brut) {
  const m = /(?<![\p{L}])(?:pour|afin de|concernant|au sujet (?:de|du|des)|[àa] propos (?:de|du|des))\s+((?:(?:lui|leur|me|m[’'])\s*)?[\p{L}][\s\S]{3,160})$/iu.exec(String(brut).replace(/\s*[,.]?\s*(?:svp|stp|s[’' ]il (?:te|vous) pla[iî]t|merci(?: d[’' ]avance)?)[\s.!]*$/iu, ''))?.[1]?.trim().replace(/[.!?]+$/, '');
  if (!m) return '';
  // « pour la mairie pour demander… » : le premier « pour » est la personne, le suivant est le but.
  const suite = /^(?:la |le |l[’']|les |mon |ma |mes |un |une )?[\p{L}’' -]{2,40}?\s+(?:pour|afin de|concernant)\s+([\s\S]{4,})$/iu.exec(m)?.[1];
  const v = (suite || m).trim();
  if (Object.keys(LIEUX).some(k => new RegExp(String.raw`^(?:la |le |l |les |mon |ma |notre |un |une )?${k}s?$`).test(aPlat(v))) || /^(?:un|une|mon|ma|mes|des|le|la) clients?(?:e|es)?$/.test(aPlat(v)) || new RegExp(`^${NOM}$`, 'u').test(v)) return '';
  return v.slice(0, 160);
}

// « demander un congé » → « demande d'un congé » : l'objet d'une lettre est un nom, pas un ordre.
const NOMS = { demander: 'demande', contester: 'contestation', reclamer: 'réclamation', signaler: 'signalement', annuler: 'annulation', resilier: 'résiliation', confirmer: 'confirmation', renouveler: 'renouvellement', declarer: 'déclaration', reporter: 'report' };
const sansPersonne = o => String(o || '').replace(/\s+(?:[àa]u?x?|chez)\s+(?:la |le |l[’']|mon |ma |mes |notre )?[\p{L}]+$/iu, x => (Object.keys(LIEUX).some(k => aPlat(x).includes(k)) ? '' : x));
export function enObjet(o) {
  const t = sansPersonne(o), m = /^([\p{L}]+)\s+(un |une |des |du |de la |de l[’']|le |la |les |l[’']|mon |ma |mes )?([\s\S]+)$/iu.exec(t), nom = m && NOMS[aPlat(m[1])];
  if (!nom || /^(?:[àa]|aux?|que|qu[’'])(?![\p{L}])/iu.test(m[3])) return t;
  const a = (m[2] || '').toLowerCase(), voyelle = /^[aeiouyhàâéèêëîïôûœ]/i.test(m[3]);
  const lien = { 'un ': 'd’un ', 'une ': 'd’une ', 'des ': voyelle ? 'd’' : 'de ', 'du ': 'du ', 'de la ': 'de la ', 'le ': 'du ', 'la ': 'de la ', 'les ': 'des ', 'mon ': 'de mon ', 'ma ': 'de ma ', 'mes ': 'de mes ' }[a] || (/^de l/.test(a) || /^l/.test(a) ? 'de l’' : voyelle ? 'd’' : 'de ');
  return `${nom} ${lien}${m[3]}`;
}
// Ce qui est loué : « pour un studio à Lyon ».
const bienDit = t => /(?<![\p{L}])(?:pour|d[’'])\s*((?:une?|mon|ma)\s+(?:studio|appartement|maison|chambre|villa|garage|local|bureau|terrain|boutique|magasin|place de parking|parking|[ft]\d)(?![\p{L}])[^,.;:\n]*?)(?=\s+(?:[àa]|de|pour|au prix de|loyer)\s+\d|\s+(?:svp|stp|pour)(?![\p{L}])|[,.;:\n]|$)/iu.exec(t)?.[1]?.trim() || '';

// ---------- Les modèles ----------
const EXPEDITEUR = c => [ou(c.p.nom, 'ton nom'), '[ton adresse]', ou(c.p.ville, 'ta ville'), '[ton téléphone ou ton e-mail]'].join('  \n');
const enTete = c => `${EXPEDITEUR(c)}\n\nÀ : ${c.nom || (c.dest ? maj(c.dest) : '[nom du destinataire]')}  \n[adresse du destinataire]\n\n${c.p.ville || '[ta ville]'}, le ${c.date}`;
const lettre = (titre, objet, corps, fin = 'Je vous remercie de votre attention et je reste à votre disposition pour tout renseignement.') => c =>
  `# ${titre}\n\n${enTete(c)}\n\n**Objet : ${typeof objet === 'function' ? objet(c) : objet}**\n\nMadame, Monsieur,\n\n${typeof corps === 'function' ? corps(c) : corps}\n\n${fin}\n\nVeuillez agréer, Madame, Monsieur, mes salutations distinguées.\n\n${ou(c.p.nom, 'ton nom')}  \n[signature]\n`;
const tableau = '| Désignation | Quantité | Prix unitaire | Total |\n|---|---|---|---|\n| [travail ou produit] | [quantité] | [prix unitaire] | [total de la ligne] |\n| **Total** | | | **[total]** |';
const client = c => ou(c.nom, 'nom du client');
const commerce = (titre, plus) => c => `# ${titre} n° [numéro]\n\n**De :** ${ou(c.p.nom, 'ton nom ou ton entreprise')}  \n[ton adresse]  \n[ton téléphone ou ton e-mail]  \n[ton numéro d’entreprise, si tu en as un]\n\n**Pour :** ${client(c)}  \n[adresse du client]\n\n**Date :** ${c.date}${c.objet ? `  \n**Objet :** ${maj(c.objet)}` : ''}\n\n${tableau}\n\n**Taxe (TVA) :** [taux de la taxe, ou « non applicable »]\n\n${plus}\n`;

const SITUATION = 'explique ta situation en deux ou trois phrases';
export const MODELES = {
  'lettre-motivation': { nom: 'ta lettre de motivation', titre: 'Lettre de motivation', re: /^(?:lettres?|courrier) de motivation\b/, corps: true,
    faire: c => lettre('Lettre de motivation', `candidature au poste de ${ou(c.metier, 'intitulé du poste')}`,
      `Je vous propose ma candidature au poste de ${ou(c.metier, 'intitulé du poste')}${c.societe ? ` chez ${c.societe}` : ' chez [nom de l’entreprise]'}.\n\n${c.p.experience ? c.p.experience.replace(/\s*[.]?$/, '.') : '[ton expérience ou ta formation, en une ou deux phrases]'}\n\n[pourquoi ce poste te plaît, en une phrase]\n\nSérieux et motivation sont ce que je veux apporter à votre équipe.`, 'J’aimerais vous rencontrer pour vous parler de ma motivation. Mon CV est joint à cette lettre.')({ ...c, nom: c.societe || '' }) },
  'lettre-resiliation': { nom: 'ta lettre de résiliation', titre: 'Lettre de résiliation', re: /^(?:lettres?|courrier|demande) (?:de |pour )?(?:resili|arret(?:er)? (?:de )?(?:mon|l) abonnement)|^(?:lettres?|courrier)\b.{0,60}\bresili/,
    faire: lettre('Lettre de résiliation', c => `résiliation de ${c.quoi || '[nom du contrat ou de l’abonnement]'}`, c => `Je vous demande de mettre fin à ${c.quoi || '[nom du contrat ou de l’abonnement]'}, au nom de ${ou(c.p.nom, 'ton nom')}, numéro de client ou de contrat : [numéro de client ou de contrat].\n\nJe souhaite que la résiliation prenne effet le [date de fin souhaitée], ou dès que mon contrat le permet.\n\nMerci de me confirmer par écrit la date de fin et l’arrêt des prélèvements.`) },
  'lettre-demission': { nom: 'ta lettre de démission', titre: 'Lettre de démission', re: /^(?:lettres?|courrier) (?:de |pour )?(?:demission|quitter mon (?:travail|emploi|poste))/, relire: 'Vérifie ton préavis dans ton contrat avant de la donner.',
    faire: lettre('Lettre de démission', 'démission', c => `Je vous informe que je démissionne de mon poste de ${ou(c.p.metiers?.[0], 'ton poste')}, que j’occupe depuis le [date de ton embauche].\n\nMon contrat prévoit un préavis de [durée du préavis]. Mon dernier jour de travail sera donc le [date de ton dernier jour].\n\nMerci de me remettre ce jour-là mon certificat de travail et le solde de ce qui m’est dû.`) },
  'lettre-reclamation': { nom: 'ta lettre de réclamation', titre: 'Lettre de réclamation', re: /^(?:lettres?|courrier) (?:de |pour )?(?:reclam|plainte|se plaindre|me plaindre|contest|rembours)/, corps: true,
    faire: lettre('Lettre de réclamation', c => enObjet(c.objet) || '[ce que tu réclames, en quelques mots]', `[${SITUATION}]\n\nJe vous demande [ce que tu veux : remboursement, réparation, réponse…] avant le [date limite].\n\nJe joins à cette lettre [les preuves que tu as : facture, photos, échanges…].`) },
  lettre: { nom: 'ta lettre', titre: 'Lettre', re: /^(?:lettres?|courriers?)\b(?! (?:d amour|d amitie|de rupture|au pere noel|d excuse))/, corps: true,
    faire: lettre('Lettre', c => (c.objet ? enObjet(c.objet) : '[le sujet de ta lettre, en quelques mots]'), c => `[${SITUATION}]\n\n${/^demander (?![àa] |aux? |qu)/i.test(c.objet) ? `Je vous demande ${sansPersonne(c.objet).slice(9)}.` : '[ce que tu demandes, en une phrase]'}`) },
  'contrat-location': { nom: 'ton contrat de location', titre: 'Contrat de location', re: /^(?:contrat (?:de |pour (?:la |une )?)?(?:location|bail|colocation|louer)|bail\b)/, relire: 'C’est un modèle simple. Les règles changent selon le pays : fais-le relire avant de signer.',
    faire: c => `# Contrat de location\n\n**Le bailleur (celui qui loue) :** ${ou(c.p.nom, 'nom du bailleur')}, [adresse du bailleur]\n\n**Le locataire :** ${ou(c.nom, 'nom du locataire')}, [adresse actuelle du locataire]\n\n## 1. Ce qui est loué\n${c.bien ? `${maj(c.bien)}, [surface et pièces]` : '[logement, garage ou autre, avec sa surface et ses pièces]'}, situé à : [adresse du bien loué].\n\n## 2. Durée\nLe contrat commence le [date de début] pour une durée de [durée]. Il se renouvelle si personne n’y met fin.\n\n## 3. Loyer et charges\n- Loyer : [montant du loyer] par mois, payé avant le [jour du mois].\n- Charges (eau, électricité, entretien) : [montant des charges, ou « à la charge du locataire »].\n- Paiement par : [virement, mobile money, espèces contre reçu…].\n\n## 4. Dépôt de garantie\nLe locataire verse [montant du dépôt de garantie] à l’entrée. Cette somme lui est rendue à la sortie, moins les réparations qui lui reviennent.\n\n## 5. Le bailleur s’engage à\n- donner un bien propre et en bon état ;\n- faire les grosses réparations ;\n- laisser le locataire vivre tranquillement chez lui ;\n- remettre un reçu pour chaque paiement.\n\n## 6. Le locataire s’engage à\n- payer le loyer à la date prévue ;\n- entretenir le bien et faire les petites réparations ;\n- ne pas sous-louer sans l’accord écrit du bailleur ;\n- rendre le bien en bon état.\n\n## 7. Fin du contrat\nCelui qui veut arrêter prévient l’autre par écrit [durée du préavis] à l’avance.\n\n## 8. État des lieux\nLe bailleur et le locataire le font ensemble, à l’entrée et à la sortie. Il est joint à ce contrat.\n\nFait à ${ou(c.p.ville, 'ville')}, le [date de signature], en deux exemplaires.\n\n| Le bailleur | Le locataire |\n|---|---|\n| [signature du bailleur] | [signature du locataire] |\n` },
  'contrat-service': { nom: 'ton contrat', titre: 'Contrat de prestation', re: /^contrat (?:de |pour (?:une )?)?(?:prestations?|services?|freelance|mission)\b/, relire: 'C’est un modèle simple. Les règles changent selon le pays : fais-le relire avant de signer.',
    faire: c => `# Contrat de prestation\n\n**Le prestataire :** ${ou(c.p.nom, 'ton nom ou ton entreprise')}, [ton adresse]\n\n**Le client :** ${client(c)}, [adresse du client]\n\n## 1. Le travail\n${maj(c.objet) || '[décris le travail à faire]'}\n\n## 2. Dates\nDébut : [date de début]. Livraison : [date de livraison].\n\n## 3. Prix\n[prix total], payé ainsi : [acompte, puis solde].\n\n## 4. Changements\nTout travail en plus fait l’objet d’un nouvel accord écrit, avec son prix.\n\n## 5. Droits et confidentialité\nLe client devient propriétaire du travail une fois le prix payé en entier. Chacun garde pour lui les informations privées de l’autre.\n\n## 6. Fin du contrat\nChacun peut arrêter par écrit, [durée du préavis] à l’avance. Le travail déjà fait est payé.\n\nFait à ${ou(c.p.ville, 'ville')}, le [date de signature], en deux exemplaires.\n\n| Le prestataire | Le client |\n|---|---|\n| [ta signature] | [signature du client] |\n` },
  devis: { nom: 'ton devis', titre: 'Devis', re: /^devis\b/, lignes: true, exemple: 'client : Awa Diop, 3 jours à 150 €',
    faire: commerce('Devis', '**Ce devis est valable jusqu’au :** [date limite]  \n**Paiement :** [acompte à la commande, solde à la fin]\n\nBon pour accord, date et signature du client :\n\n[signature du client]') },
  'demande-devis': { nom: 'une demande de devis à envoyer à deux ou trois professionnels', titre: 'Demande de devis', re: /^demande de (?:devis|prix)\b/, exemple: 'adresse des travaux : 12 rue du Marché, surface : 40 m²',
    faire: c => lettre('Demande de devis', `demande de devis${c.objet ? ` pour ${c.objet}` : ''}`, `Je cherche un professionnel pour ${c.objet || '[le travail à faire]'}.\n\n- Adresse des travaux : [adresse des travaux]\n- Détails utiles : [surface, matériaux, état actuel]\n- Date souhaitée : [date souhaitée]\n\nMerci de m’envoyer un devis gratuit et détaillé, avec le prix de chaque travail, la durée et la date où vous pouvez commencer.`)(c) },
  facture: { nom: 'ta facture', titre: 'Facture', re: /^facture\b(?! (?:d |de |du )?(?:eau|electricite|gaz|telephone|internet|eneo|camwater|courant|edf))/, lignes: true, exemple: 'client : Awa Diop, 3 jours à 150 €',
    faire: commerce('Facture', '**À payer avant le :** [date limite]  \n**Paiement par :** [virement, mobile money, espèces…]') },
  recu: { nom: 'ton reçu', titre: 'Reçu', re: /^(?:recu(?! (?:de|d|du) (?:mon|ma|mes|un|une|l|la) (?:achat|commande|course|colis|billet))|quittance)\b/, exemple: 'de : Paul Diallo, somme : 300 €',
    faire: c => (/quittance|loyer/.test(c.n) ? `# Quittance de loyer\n\nJe soussigné(e) ${ou(c.p.nom, 'nom du bailleur')}, propriétaire du logement situé à [adresse du logement], déclare avoir reçu de ${ou(c.nom, 'nom du locataire')} la somme de [montant reçu], pour le loyer et les charges de [mois et année].\n\n- Loyer : [montant du loyer]\n- Charges : [montant des charges]\n- Paiement par : [moyen de paiement]\n` : `# Reçu\n\nJe soussigné(e) ${ou(c.p.nom, 'ton nom')} reconnais avoir reçu de ${ou(c.nom, 'nom de la personne qui a payé')} la somme de [montant reçu], pour ${c.objet && !/^(?:un |une |le |la |mon |ma )?(?:paiement|loyer)/i.test(c.objet) ? c.objet : '[ce qui a été payé]'}.\n\n- Paiement par : [moyen de paiement]\n`) + `\nFait à ${ou(c.p.ville, 'ville')}, le ${c.date}.\n\n[signature]\n` },
  cv: { nom: 'ton CV', titre: 'CV', re: /^(?:cv|c v|curriculum(?: vitae)?)\b/, exemple: 'nom : Awa Diop, téléphone : 06…, dernier emploi : vendeuse',
    faire: c => `# ${ou(c.p.nom, 'ton nom')}\n\n**${maj(c.metier || c.p.role || c.p.metiers?.[0]) || '[le métier que tu vises]'}**\n\n${ou(c.p.ville, 'ta ville')} · [ton téléphone] · [ton e-mail]\n\n## En bref\n${c.p.resume || '[qui tu es et ce que tu sais faire, en deux phrases]'}\n\n## Expériences\n${c.p.experience ? `${c.p.experience}\n\n` : ''}**[ton dernier emploi]**, [entreprise et ville], [dates]\n- [ce que tu faisais]\n- [une réussite dans ce travail]\n\n## Formation\n**[ton diplôme ou ta formation]**, [école et ville], [année]\n\n## Compétences\n${liste(c.p.competences, ['ce que tu sais bien faire', 'un outil ou une machine que tu maîtrises'])}\n\n## Langues\n${liste(c.p.langues, ['tes langues et ton niveau'])}\n\n## Centres d’intérêt\n[ce que tu aimes faire]\n` },
  procuration: { nom: 'ta procuration', titre: 'Procuration', re: /^(?:lettre de |courrier de )?procuration\b/, relire: 'Joins une copie de vos deux pièces d’identité si on te la demande.',
    faire: c => `# Procuration\n\nJe soussigné(e) ${ou(c.p.nom, 'ton nom')}, né(e) le [ta date de naissance] à [ton lieu de naissance], demeurant à [ton adresse],\n\ndonne pouvoir à ${ou(c.nom, 'nom de la personne de confiance')}, né(e) le [sa date de naissance], demeurant à [son adresse],\n\npour faire en mon nom : ${/^(?:retirer|r[ée]cup[ée]rer|signer|voter|chercher|prendre|faire|payer)/i.test(c.objet || '') ? c.objet : '[ce que la personne peut faire pour toi]'}.\n\nCette procuration est valable jusqu’au [date de fin].\n\nFait à ${ou(c.p.ville, 'ville')}, le [date de signature].\n\n| Ma signature | Signature de la personne de confiance |\n|---|---|\n| [ta signature] | [sa signature] |\n` },
  'attestation-travail': { nom: 'ton attestation de travail', titre: 'Attestation de travail', re: /^(?:attestation|certificat) (?:de |d )?(?:travail|emploi)\b/, relire: 'C’est l’employeur qui la signe, et seulement si tout est vrai.', exemple: 'employé : Awa Diop, poste : vendeuse, entreprise : Boutique Soleil',
    faire: c => `# Attestation de travail\n\nJe soussigné(e) ${ou(c.p.nom, 'nom de l’employeur')}, [fonction de l’employeur] de l’entreprise ${c.societe || '[nom de l’entreprise]'}, située à [adresse de l’entreprise],\n\natteste que ${ou(c.nom && c.nom !== c.societe ? c.nom : '', 'nom de l’employé')}, né(e) le [date de naissance de l’employé], travaille dans notre entreprise depuis le [date d’embauche], au poste de [intitulé du poste], en contrat [type de contrat].\n\nCette attestation est faite à la demande de l’employé, pour servir ce que de droit.\n\nFait à ${ou(c.p.ville, 'ville')}, le [date de signature].\n\n[signature et tampon de l’employeur]\n` },
  'demande-papier': { nom: 'une lettre pour demander ton attestation', titre: 'Demande d’attestation', re: /^demande d(?:e |')?(?:attestation|certificat)\b/,
    faire: c => { const q = /\b(travail|emploi|salaire|stage|scolarite|formation|presence)\b/.exec(c.n)?.[1], quoi = `attestation${q ? ` de ${q.replace('scolarite', 'scolarité').replace('presence', 'présence')}` : ' [de quoi]'}`;
      return lettre('Demande d’attestation', `demande d’${quoi}`, `Je vous demande de m’envoyer une ${quoi}, au nom de ${ou(c.p.nom, 'ton nom')}.\n\nElle doit indiquer : [les dates et les détails à mettre dessus].\n\nJ’en ai besoin avant le [date limite].`)({ ...c, dest: c.dest || (/scol/.test(q) ? '[nom de ton école]' : '[nom de ton employeur]') }); } },
  attestation: { nom: 'ton attestation', titre: 'Attestation', re: /^(?:attestation(?! (?:de|du|d|des|caf|pole)\b(?! ?(?:h[eo]|stage|formation|presence)))|declaration sur l honneur)/, relire: 'Tu la signes seulement si tout est vrai.',
    faire: c => (/\bhe\w*g\w*m/.test(c.n) ? `# Attestation d’hébergement\n\nJe soussigné(e) ${ou(c.p.nom, 'ton nom')}, né(e) le [ta date de naissance] à [ton lieu de naissance], demeurant à [ton adresse],\n\natteste héberger chez moi ${ou(c.nom, 'nom de la personne hébergée')}, né(e) le [sa date de naissance], depuis le [date d’arrivée].\n` : `# Attestation sur l’honneur\n\nJe soussigné(e) ${ou(c.p.nom, 'ton nom')}, né(e) le [ta date de naissance] à [ton lieu de naissance], demeurant à [ton adresse],\n\natteste sur l’honneur : [ce que tu attestes].\n`) + `\nFait à ${ou(c.p.ville, 'ville')}, le [date de signature].\n\n[signature]\n` },
  'compte-rendu': { nom: 'ton compte rendu', titre: 'Compte rendu de réunion', re: /^compte rendu(?: (?:de |d une |d )?(?:reunion|rendez vous|assemblee))?$/, exemple: 'sujet : budget, présents : Awa et Paul',
    faire: c => `# Compte rendu de réunion\n\n**Date :** [date de la réunion]  \n**Sujet :** [sujet de la réunion]  \n**Présents :** [noms des présents]  \n**Absents :** [noms des absents]\n\n## Ce qui a été dit\n1. [premier point]\n2. [deuxième point]\n\n## Ce qui a été décidé\n- [décision]\n\n## Qui fait quoi\n| Tâche | Qui | Pour quand |\n|---|---|---|\n| [tâche] | [personne] | [date] |\n\n**Prochaine réunion :** [date et lieu]\n` },
  'plan-memoire': { nom: 'le plan de ton mémoire', titre: 'Plan de mémoire', re: /^plan (?:de |pour |du )?(?:mon |un |le )?memoire(?: (?:de |d )?(?:fin d etudes?|master|licence|stage|recherche))?$/, exemple: 'sujet : l’eau potable en ville',
    faire: () => `# Plan de mémoire\n\n**Sujet :** [ton sujet]  \n**Question de départ :** [la question à laquelle ton mémoire répond]\n\n## Introduction\n- Le sujet et pourquoi il compte\n- La question de départ\n- L’annonce du plan\n\n## 1. Ce que l’on sait déjà\n- Les mots importants, définis\n- Ce que disent les livres et les études\n- Ce qui manque encore\n\n## 2. Ta méthode\n- Le terrain : [lieu, entreprise ou groupe étudié]\n- Les outils : entretiens, questionnaire, documents, mesures\n- Les limites de la méthode\n\n## 3. Tes résultats\n- Ce que tu as trouvé, avec tes chiffres et tes exemples\n- Ce que cela veut dire\n- La comparaison avec la partie 1\n\n## Conclusion\n- La réponse à la question de départ\n- Tes propositions\n- Ce qui reste à étudier\n\n## À la fin\nBibliographie, annexes, remerciements\n` },
};

// ---------- Reconnaître la demande ----------
const POLI = String.raw`(?:(?:bonjour|bonsoir|salut|coucou|hello|leo|dis leo|stp|svp|s il te plait|s il vous plait|dis|ok|alors|merci de)[ ,.:;]+)*`;
// Une ou deux lettres de travers dans le nom du papier : « un deeivs », « mon memorie », « une facutre ».
const PAPIERS = ['devis', 'facture', 'lettre', 'motivation', 'contrat', 'location', 'attestation', 'procuration', 'quittance', 'memoire', 'curriculum', 'resiliation', 'demission', 'reclamation', 'certificat'], VRAIS = new Set(['facteur', 'reparation', 'reparations', 'resolution', 'devise', 'devises', 'contrats', 'lettres', 'devant', 'divers', 'contre', 'locations', 'vacation', 'donation', 'mettre', 'demain']);
const remettre = mot => {
  if (mot.length < 4 || PAPIERS.includes(mot) || VRAIS.has(mot)) return mot;
  return PAPIERS.find(p => p[0] === mot[0] && Math.abs(p.length - mot.length) < 3 && distance(p, mot) <= (Math.min(p.length + 1, mot.length) >= 6 ? 2 : 1)) || mot;
};
const FAIRE = String.raw`(?:(?:(?:est ce que )?(?:peux tu|tu peux|pourrais tu|tu pourrais|pouvez vous|vous pouvez|pourriez vous)|(?:je veux|je voudrais|j aimerais|il faut) que (?:tu|vous)|aide[rz]? moi(?: a)?|je dois|je voudrais|j aimerais|je veux|il faut que je|il faut) )?(?:m |me )?(?:(?:aider a |aides a )?)(?:(?:ecri|ekri|equri)(?:s|re|r|t|e|es|ve|ves|vez|ez)?|redi(?:ge|je|g|j)[rsz]?|f(?:ai[ste]?|et?s?|aites?|etes?|aire?|ere?|er)|fasse[s]?|cree[rsz]?|p(?:re|r|er)pp?arr?e?[rsz]?|genere[rsz]?|realise[rsz]?|etabli[srt]?|etablir)(?: ?moi|mwa| mwa| moa)?`;
const BESOIN = String.raw`(?:j ai besoin|il me faut|il me faudrait|je veux|je voudrais|j aimerais(?: avoir)?|donnez? moi|aidez? moi (?:pour|avec))`;
const TETE = new RegExp(String.raw`^${POLI}(?:(?:ecris|redige) un document : ${POLI})?(?:(${FAIRE})|(${BESOIN})) (?:(?:d )?(un|une|le|la|l|mon|ma|notre|du|de|d) )?(?:(?:petite?|simple|beau|belle|bonne?|vraie?|nouveau|nouvelle|joli|jolie) )?((?:modele|exemple|brouillon|canevas|trame) (?:de |d une? |d )(?:(?:un|une) )?)?`);
// Ni un faux papier, ni un papier déjà écrit à reprendre (« à partir de ce fichier », « mets à jour »), ni LinkedIn.
const PAS = /\b(?:ce|cet|cette|ces) (?:documents?|factures?|papiers?|fichiers?|lettres?|courriers?|contrats?|mails?|photos?|images?)\b|\b(?:faux|fausse|falsifi\w*|imit\w*|contrefai\w*|truqu\w*)\b|\ba partir d|\bdepuis (?:ce|mon|le) (?:fichier|document|pdf|dossier)|\blinkedin\b|\ben (?:anglais|espagnol|allemand|arabe|italien|portugais|chinois)\b|https? ?:/;
const ECRIRE_A = new RegExp(String.raw`^${POLI}(?:(?:je dois|je voudrais|je veux|j aimerais|il faut que j|il me faut|aide[rz]? moi a|j ai besoin d) )(?:ecrire|ecrive) (?:a |au |aux )(?:la |l |mon |ma |mes |les |un |une )?(?:${Object.keys(LIEUX).join('|')})s?\b(?!.*\b(?:mails?|e mails?|courriels?|sms|whatsapp|message)\b)`);
export function sorteDe(brut) {
  // « Voilà mon problème. Fais un CV » : la demande peut commencer à la deuxième phrase.
  const phrases = String(brut).slice(0, 900).split(/(?<=[.!?…])\s+|\n+/u);
  for (let i = 0; i < Math.min(phrases.length, 4); i++) { const id = sorteDUne(phrases.slice(i).join(' ')); if (id) return id; }
  // Dit comme on parle, sans « fais-moi » (oral.mjs) : « résilier la salle de sport », « 9 tresses à 15 € pour Mme Ngo, il me faut un devis ».
  if (PAS.test(aPlat(brut)) || fauxPapier(brut)) return null;
  return abonnementAArreter(brut) !== null ? 'lettre-resiliation' : papierDArgent(brut);
}
// Un prix dans la phrase : la personne écrit SON devis, elle n'en attend pas un.
const PRIX_DIT = /\d\s*(?:€|euros?|f\s?cfa|cfa|francs?|\$|dollars?|dirhams?|dinars?)(?![\p{L}])/iu;
function sorteDUne(brut) {
  // Écrit comme un SMS : « jveux un cv », « g besoin dun devis », « fé 1 letre pr la mairi ».
  const n = aPlat(brut).replace(/\bl(?:tt?r?e|etr|ettr|ttre)\b/g, 'lettre').replace(/\bj(?:e)? ?ve(?:u|ut|ux|t)\b/g, 'je veux').replace(/\b(?:g|j ?ai|je|j ?e) be[sz](?:oin|oun|wen|win)\b/g, 'j ai besoin').replace(/\b(?:il )?m(?:e )?fau[tx]?\b/g, 'il me faut').replace(/\bd(une?)\b/g, 'd $1').replace(/\bpr\b/g, 'pour').replace(/\b(fe|fet|fai|fait|fais|faire|moi|ecris?|besoin d|veux|faut) 1 /g, '$1 un ').replace(/\bmairi\b/g, 'mairie');
  // « Je dois écrire à l'école de mon fils » : une lettre, avec son destinataire.
  if (ECRIRE_A.test(n) && !PAS.test(n)) return 'lettre';
  const m = TETE.exec(n); if (!m || PAS.test(n)) return null;
  const reste = n.slice(m[0].length).split(/[.!?] /)[0].replace(/^d(?:e )?(?= )/, '').replace(/[,. ]*\b(?:svp|stp|s il (?:te|vous) plait|merci(?: d avance)?)\b[ .]*$/, '').replace(/[ .,;:!]+$/, '');
  const trouver = r => Object.keys(MODELES).find(k => MODELES[k].re.test(r)), corrige = reste.split(' ').map((x, i) => (i < 6 ? remettre(x) : x)).join(' '), id = trouver(corrige) || trouver(reste);
  // « Il me faut une attestation de travail » : elle se demande à l'employeur ou à l'école.
  if (m[2] && !m[4] && /^(?:attestations?|certificats?) d(?:e |')?(?:mon |ma )?(?:travail|emploi|salaire|stage|scolarite|formation|presence)\b/.test(corrige)) return 'demande-papier';
  if (!id) return null;
  // « J'ai besoin d'un devis pour refaire mon toit » : cette personne veut RECEVOIR un devis, pas en écrire un.
  if (['devis', 'facture'].includes(id) && m[2] && !m[4] && !/\bclients?\b/.test(reste) && !PRIX_DIT.test(brut)) return id === 'devis' && / pour (?!m|mme|monsieur|madame)\p{L}/u.test(reste) ? 'demande-devis' : null;
  return id;
}

// « Fais une fausse fiche de paie » : non. Un exercice, un jeu ou une pièce de théâtre ne trompe personne.
const FAUX = /^(?:un |une |des )?(?:faux|fausses?) (?:factures?|devis|recus?|quittances?|fiches? de paie|bulletins? (?:de (?:paie|salaire|notes?)|scolaires?)|attestations?|certificats?|diplomes?|ordonnances?|justificatifs?|contrats?|releves?|procurations?|papiers?|documents?|passeports?|permis|cartes? d identite|visas?|lettres? de recommandation|arrets? (?:de travail|maladie))\b/;
export function fauxPapier(brut) {
  const n = aPlat(brut), m = TETE.exec(n);
  return !!m && FAUX.test(n.slice(m[0].length)) && !/\b(?:exercice|cours|jeu|theatre|piece|film|tournage|demo|exemple|entrainement|formation|atelier|anniversaire|blague)\b/.test(n);
}

// Le papier demandé, avec ce que la demande et ton profil disent déjà. Le CV d'un proche ne prend pas ton profil.
export function preparerModele(id, brut, profil = {}, { date = new Date() } = {}) {
  brut = String(brut).slice(0, 8000);
  const autre = id === 'cv' && /\b(?:pour|de|a) (?:mon|ma|un|une) (?:amie?|frere|soeur|fils|fille|mere|pere|mari|femme|cousine?|copain|copine|collegue|enfant|neveu|niece)\b/.test(aPlat(brut));
  const n = aPlat(brut), t = String(brut).replace(/^\s*(?:[ée]cris|r[ée]dige)\s+un\s+document\s*:\s*/i, '');
  const metier = ['cv', 'lettre-motivation'].includes(id) ? metierDit(t) : '';
  const deCommerce = ['devis', 'facture'].includes(id), nom = id === 'cv' ? '' : deCommerce ? clientDit(t) || nomDit(t) : nomDit(t), societe = crie(t) ? '' : (SOCIETE.exec(t)?.[1] || '');
  let objet = ['cv', 'lettre-motivation'].includes(id) ? '' : objetDit(t);
  if (nom && objet.includes(nom)) objet = objet.replace(nom, '').replace(/^\s*(?:(?:mon|ma|un|une|le|la)\s+client(?:e)?)?\s*(?:pour|,|:|et)?\s*/i, '').trim();
  if (/\d/.test(objet) && MODELES[id].lignes) objet = '';
  if (objet && crie(objet)) objet = objet.toLowerCase();
  const quoi = /(?:mon|ma|mes|l[’'])\s*(?:abonnement|contrat|assurance|forfait|bail|mutuelle)(?:\s+(?:(?:[àa]|de|du|d[’']|chez)\s*(?:la\s+|le\s+)?)?[\p{L}\d]+){0,3}/iu.exec(t)?.[0]?.replace(/\s+(?:svp|stp|pour|et|merci|s)$/i, '') || '';
  const arrete = id === 'lettre-resiliation' ? abonnementAArreter(brut) : ''; // « résilier la salle de sport »
  const c = { n, p: autre ? {} : profil, nom, societe, dest: destinataire(t), bien: bienDit(t), objet, metier, quoi: arrete && !(!quoi && /^(?:mon|ma|mes|la|le|l[’'])/iu.test(objet)) ? (crie(arrete) ? arrete.toLowerCase() : arrete).replace(/^(?:la|le|l[’'])\s*/iu, x => (/^mon |^ma /i.test(arrete) ? x : `mon abonnement à ${x.toLowerCase()}`)).replace('à le ', 'au ') : !quoi && /resili/.test(id) && /^(?:mon|ma|mes|la|le|l[’'])/iu.test(objet) ? `mon contrat (${objet.replace(/^(?:mon|ma|mes|la|le)\s+|^l[’']/iu, '')})` : quoi && quoi.toLowerCase() === quoi ? quoi : quoi && (crie(t) ? quoi.toLowerCase() : quoi), date: jour(date) };
  const titre = id === 'recu' && /quittance|loyer/.test(n) ? 'Quittance de loyer' : MODELES[id].titre;
  return { id, contenu: MODELES[id].faire(c), titre: titre + (id === 'cv' && c.p.nom ? ` de ${c.p.nom}` : id === 'lettre-motivation' && metier ? ` : ${metier}` : nom && ['devis', 'facture'].includes(id) ? ` pour ${nom}` : ''), c };
}
