// Trois questions de tous les jours, reconnues comme les gens les tapent (« c koi le montant sur ma facture », « wesh mon ordi va bien ou koi »,
// « on en était où ») : ce qu'il y a dans un papier à soi, si l'ordinateur va bien, et où on en est. Léo lisait ça mot à mot : « vérifie » lançait
// le banc d'essai des outils, « où est-ce qu'on en est » cherchait un fichier. Ici on regarde les idées de la phrase, pas son ordre : de quoi elle
// parle, ce qu'elle demande, et ce qui montre qu'elle veut autre chose (« tous les lundis », « comment », « où en est mon colis »).
import { plat } from './validite.mjs';

// L'écriture rapide, remise en clair : « kya » → « qu'il y a », « lordi » → « l'ordi ». Seulement des mots qui n'existent pas en français.
const VITE = { koi: 'quoi', koa: 'quoi', kwa: 'quoi', quoa: 'quoi', kel: 'quel', kelle: 'quelle', kels: 'quels', kelles: 'quelles', ke: 'que', ki: 'qui', kon: "qu'on", kil: "qu'il", kelke: 'quelque', kya: "qu'il y a", ya: 'y a', yavait: 'y avait',
  keski: "qu'est-ce qui", keske: "qu'est-ce que", kesk: "qu'est-ce que", kestce: "qu'est-ce que", keskil: "qu'est-ce qu'il", keskya: "qu'est-ce qu'il y a", eske: 'est-ce que', esque: 'est-ce que', esk: 'est-ce que', kombien: 'combien', cmb: 'combien', cb: 'combien', kan: 'quand', kand: 'quand',
  cest: "c'est", c: "c'est", sest: "s'est", setait: "s'etait", cetait: "c'etait", jai: "j'ai", di: 'dit', ds: 'dans', dedan: 'dedans', pr: 'pour', ou: 'ou', lordi: "l'ordi", lordinateur: "l'ordinateur", lordonnance: "l'ordonnance", lattestation: "l'attestation", lavancement: "l'avancement", ordinnateur: 'ordinateur', laptot: 'laptop' };
const LETTRE = /(^|\s)(qu|[cdjlmnst]) (?=[aeiouyh])/g;
export const enClair = t => plat(String(t ?? '')).replace(/[’‘]/g, "'").replace(/[^a-z0-9' -]+/g, ' ').replace(/\s+/g, ' ').trim()
  .replace(/(?<![a-z'])(?:es|est|e) (?:ke|ce ke|ce que)(?![a-z])/g, 'est-ce que').replace(/[a-z]+/g, (m, i, s) => (s[i - 1] === "'" || s[i + m.length] === "'" ? m : Object.hasOwn(VITE, m) ? VITE[m] : m)).replace(LETTRE, "$1$2'").replace(/(?<![a-z])que (?=on |il |elle )/g, "qu'").replace(/\s+/g, ' ').trim();

// Une autre envie, dite dans la même phrase : apprendre à faire, faire faire, acheter, programmer, une question générale.
const COMMENT = /(?<![a-z])(?:comment (?!(?:va|vas|se porte|il va|elle va)(?![a-z]))|pourquoi|c'est quoi (?:un|une|des|le mot|la definition)|qu'est-ce qu'une?|definition|au niveau legal|en general c|modele de|exemple de)/;
const ORDRE = /^(?:\S+ ){0,3}?(?:ecris|ecri|ecrit(?=[- ]moi)|redige|fais[- ]moi|fais (?:un|une|le|la|mon|ma)|cree|prepare|envoie|imprime|telecharge|scanne?|corrige|remplis|complete|signe|paie|paye|calcule|traduis|range|classe|supprime|efface|rappelle[- ]moi|ajoute|convertis|(?:cherche|retrouve|trouve)(?! (?:moi )?(?:le |la |les |l')(?:montant|total|date|nom|numero|prix|note|moyenne|duree|delai|preavis|loyer|salaire|solde|reference|adresse))|ouvre|retiens|note (?!finale|de)|programme|montre[- ]moi comment|aide[- ]moi a)(?![a-z])/;
const SOUVENT = /(?<![a-z])(?:tous les|toutes les|chaque|lundi|mardi|mercredi|jeudi|vendredi|samedi|dimanche|routine|regulierement|automatiquement|a \d+ ?h)(?![a-z])/;

// ---------- L'ordinateur va bien ? ----------
const MACHINE = /(?<![a-z'-])(?:(?:mon|ma|notre|le|la|cet|ce|cette|du|au|vieux|petit|vieil) |l')(?:petite? |vieux |vieil |vieille |nouvel |nouveau |gros |pauvre )?(?:pc|ordis?|ordinateur|machine|laptop|macbook|mac|windows|becane|systeme(?: d'exploitation)?|poste de travail|equipement informatique|materiel informatique|installation logicielle|appareil(?! (?:photo|dentaire|auditif|digestif))|portable pc|pc portable)(?![a-z])/;
const VA_BIEN = /(?<![a-z])(?:(?:va|vas|vont|marche|fonctionne|tourne|tournes|roule|se porte|se sent|demarre)(?:[- ]?t?[-' ]?(?:il|elle|tu))?(?: (?:toujours|encore|vraiment|pas|tres|plus|super|assez|tout a fait|a peu pres))* (?:bien|mal|correctement|normalement|normal|comme il faut|comme avant|nickel|ok)|en (?:bonne |mauvaise |pleine |parfaite |super |tres bonne )?(?:forme|sante)|(?:en )?(?:bon|mauvais) (?:etat|ordre)|pepere|au top|nickel|impeccable|tout (?:roule|baigne|est ok|est bon|va bien|est en ordre|marche)|est (?:ok|malade|clean|sain)|comment (?:va|se porte)|(?:un|des|de) (?:petits? |gros |quelconque )?(?:soucis?|problemes?|trucs? qui cloche\w*|trucs? bizarres?)|quelque chose qui cloche|(?:bilan|diagnosti[cq]\w*|check[- ]?up|etat (?:general |de sante )?|sante|controle|revision|verification|etat des lieux) (?:complet |rapide |general )?(?:de|du|d'|sur)|comment (?:il |elle )?(?:va|se porte))(?![a-z])/;
// « Il est rapide ? », « il est fluide ? » : seulement de SA machine (« quel est le pc le plus rapide » est une question d'achat).
const LA_SIENNE = /(?<![a-z'-])(?:l'ordi|(?:mon|ma|notre|cet|cette|ce) (?:\S+ )?(?:pc|ordis?|ordinateur|machine|laptop|systeme|poste|equipement|appareil|installation|mac))(?![a-z])/;
const EN_FORME = /(?<!plus )(?<![a-z])(?:normal|normale|normalement|stable|fluide|performante?|rapide|reactive?|optimisee?|saine?|au vert|a jour et|anomalies?|erreurs? bizarres?|signes? de (?:faiblesse|fatigue)|m'inquieter|comme prevu|bugs?|fatigue\w*|vieillit|tient le coup|tient la route|fiable|en bon etat|lacher|mourir|suspecte?s?|surcharge|besoin d'une? (?:petite? |bonne? )?(?:nettoyage|entretien|maintenance|revision|coup de \w+))(?![a-z])/;
const VOIR = /^(?:(?:bon|alors|dis|salut|bonjour|ok|et|leo|stp|svp|est-ce que|tu|peux|pourrais|peux-tu|je|veux|que) )*(?:verifi\w*|regard\w*|control\w*|check\w*|chek\w*|examin\w*|test\w*|inspect\w*|diagnosti\w*|ausculte\w*)(?:[- ]moi)?(?: (?:un peu|bien|vite|vite fait|stp))* /;
// Une pièce précise, un autre appareil, un achat : ce n'est plus « comment va-t-il ? ».
const AUTRE_CHOSE = /(?<![a-z])(?:wifi|wi-fi|connexion|internet|imprimante|ecran|batterie|clavier|souris|le son|du son|micro|camera|webcam|bluetooth|disque|place|espace|telephone|iphone|android|samsung|tablette|tele|site|mails?|appli\w*|logiciel|jeux?|mise a jour|maj|acheter|vendre|vend|prix|cout\w*|combien|garantie|voiture|lave|laver|linge|cafe|coudre|solaire|nerveux|immunitaire|scolaire|educatif|politique|electoral|bancaire|client|patron|frere|soeur|mere|pere|voisin|projet|code|serveur|mcp|skill|outil|robot|eau|moteur)(?![a-z])/;
/** « vérifie si mon ordinateur va bien », « wesh le pc va bien ou il commence à clamser », « tout roule pour mon ordi ? ». */
export function veutSante(t) {
  const s = enClair(t); if (s.length > 130 || !MACHINE.test(s) || COMMENT.test(s) || ORDRE.test(s) && !/^(?:\S+ ){0,3}?fais(?:[- ]moi)? (?:un|le) /.test(s) || SOUVENT.test(s) || AUTRE_CHOSE.test(s)) return false;
  return VA_BIEN.test(s) || LA_SIENNE.test(s) && EN_FORME.test(s) || VOIR.test(s) && s.replace(VOIR, '').split(' ').length <= 5;
}

// « Ma mère a un problème de santé », « j'ai attrapé un virus, je tousse » : le mot « santé » ou « virus » parle d'une personne. Léo vérifiait
// l'ordinateur et répondait « rien d'inquiétant » : la pire des réponses.
const QUELQU_UN = /(?<![a-z])(?:mere|maman|pere|papa|fils|fille|bebe|enfants?|petit dernier|femme|mari|frere|soeur|grand-mere|grand-pere|mamie|papi|tante|oncle|cousine?|ami|amie|copine|copain|voisine?|collegue|chien|chienne|chat|chatte|enceinte|grossesse|tousse\w*|toux|fievre|symptomes?|vomi\w*|grippe|palu|paludisme|covid|maux|hopital|medecin|docteur|pharmacie\w*|ordonnance|vaccin\w*|(?:assurance|centre|carte|dossier|carnet|professionnels?|ministere|metiers?) (?:de |de la )?sante|ma sante|sante mentale|(?:probleme|souci|ennui)s? de sante|sante publique|attrape un virus|mal (?:a|au|aux) (?:la |l')?(?:tete|ventre|dos|gorge|dents?|coeur|pieds?|jambes?|estomac))(?![a-z])/;
export const MALADE = /(?<![\p{L}])(?:malades?|sant[ée]|tousse\p{L}*|toux|fi[èe]vre|sympt[ôo]mes?|vomi\p{L}*|grippe|palu|paludisme|douleurs?|mal (?:[àa]|au|aux))(?![\p{L}])/iu;
export const santeDeQuelquun = t => { const s = enClair(t); return QUELQU_UN.test(s) && !MACHINE.test(s) && !/(?<![a-z])(?:pc|ordi|ordinateur|windows|antivirus)(?![a-z])/.test(s); };
export const SANS_MEDECIN = { texte: 'Là, tu parles de la santé de quelqu’un, et je ne suis pas médecin.\n\nSi c’est grave ou soudain (mal à respirer, forte douleur, malaise), appelle les urgences tout de suite. Sinon, un médecin ou un pharmacien te dira quoi faire.\n\nJe peux te rappeler de l’appeler, ou t’aider à écrire ce que tu veux lui dire.', choix: ['Rappelle-moi d’appeler le médecin demain à 9h'], humeur: 'question' };

// ---------- Où on en est ? ----------
const POINT = [
  /(?<![a-z])ou (?:est-ce (?:que |qu'))?(?:on|nous|tu|t') ?en (?:est|es|sommes|etait|etais|etions)(?![a-z])/, /(?<![a-z])ou (?:en )?(?:est|es|sommes|etait|etions|etais)[- ](?:on|nous|tu)(?! (?:mis|range|mal|ne|parti))(?: (?:en|rendus?|arrives?))?(?![a-z])/,
  /(?<![a-z])(?:on|nous|tu|t'|ca) ?en (?:est|es|sommes|etait|etais|etions) (?:rendus? |arrives? )?(?:a )?(?:ou|quoi|quel)(?![a-z])/, /(?<![a-z])on (?:est|etait) (?:rendus?|arrives?) (?:ou|a quoi|a quel)(?![a-z])/,
  /(?<![a-z])(?:on|nous) ?(?:s'|nous )?(?:est|etait|sommes|etions) arretes?(?![a-z])/, /(?<![a-z])s'est arretee? (?:notre|nos)(?![a-z])/,
  /(?<![a-z])ou en (?:est|sont) (?:tout ca|tout cela|notre|nos|(?:le|ce) (?:travail|boulot|taf) (?:qu'on|que nous|ensemble))(?![a-z])/, /(?<![a-z])(?:l'avancement|etat d'avancement|l'etat des choses|le statut) (?:de |du |d')?(?:notre|nos|tout ca|boulot|travail|ce qu'on)(?![a-z])|^(?:\S+ ){0,4}l'avancement$/,
  /(?<![a-z])ce qu'on (?:a deja fait|etait en train de faire|faisait|etait entrain de faire)(?![a-z])/, /(?<![a-z])(?:on a|tu as|t'as) avance (?:jusqu'? ?ou|a quel point)(?![a-z])/, /(?<![a-z])(?:prochaine|derniere) etape (?:de |du )?(?:notre|nos|travail|boulot)(?![a-z])/,
  /(?<![a-z])ou en (?:est|sont) .{0,60}(?:sur (?:lequel|laquelle|lesquels) (?:nous|on)|que je t'ai|qu'on|que nous|que tu|en attente|entame)/, /(?<![a-z])quel(?:le)? (?:stade|etape|point|niveau) .{0,45}(?:en sommes|sommes-nous|en est-on|on en est|nous etions|nous sommes|s'est arrete|notre)/,
  /(?<![a-z])(?:avancement|progression|progres|statut|etat)(?: (?:actuel|actuelle|global|globale|general|exact|totale?))? (?:de |du |d')?(?:notre|nos|projet|travail|mission)(?![a-z])/, /(?<![a-z])notre (?:progression|avancement)(?![a-z])|(?<![a-z])(?:progression|avancement) .{0,20}depuis (?:notre|hier)/,
  /(?<![a-z])ce (?:qu'on|que nous|que tu|que t')(?: a| avons| as)? (?:deja )?(?:valide|fait|termine|fini|decide|avance)(?![a-z])/, /(?<![a-z])ce qu'il (?:nous )?reste a (?:faire|finir|accomplir|terminer)(?![a-z])/,
  /(?<![a-z])(?:le|un) point (?:sur|de) (?:la ou|ce qu'on|ce que nous|notre|nos|tout ce qui a ete|la situation)(?![a-z])/, /(?<![a-z])(?:retard|avance) sur notre (?:planning|calendrier|travail)/, /(?<![a-z])(?:approche\w* de|bientot) la fin de (?:cette|notre|la) (?:mission|tache|travail)/,
  /(?<![a-z])(?:on|nous) (?:reprend|reprenons|repart|se remet|continue) (?:ou|a quoi|quoi|sur quoi|d'ou|sur quel|quel|par quoi)(?![a-z])/, /(?<![a-z])c'est quoi (?:la suite(?: du programme| pour nous)?|la prochaine etape(?: pour nous)?|le programme)(?: (?:maintenant|apres|alors))*$/,
  /(?<![a-z])ce qu'on (?:doit|devait|va) (?:encore )?(?:finaliser|finir|faire|terminer)(?![a-z])/, /(?<![a-z])(?:il )?(?:nous )?reste (?:quoi|combien|beaucoup) (?:comme |de )?(?:boulot|travail|etapes?|choses)(?![a-z])/, /(?<![a-z])(?:ou|qu'est-ce) (?:est-ce )?qu'on a (?:laisse|deja fait)(?![a-z])|(?<![a-z])on a deja fait quoi(?![a-z])/,
  /(?<![a-z])(?:est-ce qu'on a|on a|a-t-on) (?:bien |deja |vraiment |enfin )?(?:avance|fini|termine)(?: (?:sur|de|avec|ou|le|la|les|tout|notre|ce|mes|mon)(?![a-z])|$)/, /(?<![a-z])(?:qu'est-ce qui|ce qui|il) (?:nous )?reste (?:encore )?a faire (?:sur|dans|pour|avec) (?:ce|cette|notre|mon|ma|le|la)(?![a-z])/, /(?<![a-z])(?:ce qui|qu'est-ce qui) a (?:deja )?ete fait(?![a-z])/, /(?<![a-z])qu'est-ce qu'on (?:doit|devait) (?:encore )?(?:finir|terminer|finaliser)(?![a-z])/,
  /(?<![a-z])(?:dernier point|derniere chose) qu'on a (?:vue?|faite?)(?![a-z])/,
  /^(?:(?:bon|alors|et|dis|salut|leo|est-ce que) )*(?:ca avance|tu avances|ca a avance|t'avances)(?: (?:bien|un peu|ou pas|ou quoi|comment))*$/,
];
// « On en est où avec la traduction ? » : leur travail. « Où en est-on avec le vaccin ? », « … dans notre couple » : le monde, ou la vie.
const AILLEURS = /(?<![a-z])(?:couple|relation|amour|amours|femme|mari|copine|copain|colis|commande|livraison|guerre|paix|conflit|match|championnat|ligue|classement|grossesse|vaccins?|virus|epidemie|covid|elections?|campagne|gouvernement|president|parlement|loi|reforme|proces|enquete|negociations?|climat|rechauffement|inflation|economie|monde|pays|recherche scientifique|science|humanite|france|cameroun|canada|ukraine|gaza|russie|israel|afrique|europe)(?![a-z])/;
/** « où est-ce qu'on en est », « on s'était arrêtés où hier », « ça avance ? ». Pas « où en est mon colis », ni « où en est-on avec le vaccin ». */
export function veutPoint(t) {
  const s = enClair(t); return s.length < 120 && POINT.some(re => re.test(s)) && !AILLEURS.test(s) && !/(?<![a-z])(?:pour (?:un|une) |recette)/.test(s);
}

// ---------- Ce qu'il y a dans un papier à soi ----------
const PAPIER = "factures?|releves?|bulletins?|fiches? de paie|contrats?|bail|devis|quittances?|recus?|attestations?|certificats?|ordonnances?|avis d'impots?|avis d'imposition|avis d'echeance|convocations?|lettres?|courriers?|tickets? de caisse|diplomes?|reglement|statuts|garantie|carte de garantie|echeancier";
// Ce qui précise le papier, et fait partie de son nom : « d'eau », « de notes », « du garagiste », « edf ». Un mot de bavardage n'en est pas un.
const PRECISE = "(?: (?:de la |de l'|de |du |des |d'|d )(?!(?:combien|quand|quoi|moi|toi|plus|ce|cette|mon|ma|mes|chez)(?![a-z]))[a-z][a-z-]+| (?:bancaires?|scolaires?|medica(?:l|le|ux)|kine|edf|engie|eneo|camwater|orange|mtn|sfr|free|senelec|sde|hydro))?";
const A_LUI = new RegExp(`(?<![a-z])(?:mon|ma|mes|notre|nos|ce|cet|cette|ces) (?:derniere? |nouvelle |nouveau |vieux |vieille )?((?:${PAPIER})(?![a-z])${PRECISE})`), LE = new RegExp(`(?<![a-z])(?:la |le |l'|leur )(?:derniere? )?((?:${PAPIER})(?![a-z])${PRECISE})`);
const DEMANDE = /(?<![a-z])(?:quoi|quels?|quelles?|combien|quand|qu'est-ce (?:que|qui|qu')|ce (?:que|qui|qu'il|qu'on)|dis[- ]moi|donne[- ]moi|(?:je (?:veux|voudrais|cherche a)|j'ai besoin de|j'aimerais) (?:savoir|connaitre|voir)|me dire|tu (?:sais|vois|trouves)|(?:re)?trouve (?:moi )?(?:le|la|les|l')|donne (?:le|la|les)|vois-tu|regarde (?:dans|si|sur|le|la|les|ce)|trouver?|sais-tu|indique[- ]moi|m'indiquer|dechiffre|identifier|confirme\w*|connaitre|verifie (?:quel|la|le|si)|est-ce (?:que|qu')|\w+-t-(?:il|elle)|t-(?:il|elle))(?![a-z])|^(?:et )?(?:le |la |les |l')(?:montant|total|date|note|moyenne|prix|salaire|loyer|preavis|duree)/;
const ECRIT = /(?<![a-z])(?:d?'?ecrite?s?|ecris|decrite?s?|marque[erzs]*|inscrite?s?|indiquee?s?|noter?|notes? (?:dessus|dedans)|mentionnee?s?|stipule\w*|raconte\w*|contient|contiennent|dit|disent|parle|dedans|dessus|explique|precisee?s?|autorise\w*|interdit|prevoit|prevoient|couvre|oblige|impose|figure\w*|apparait|apparaisse|affichee?|mentionne\w*|indique\w*|reclame\w*|demande\w*)(?![a-z])/;
const VALEUR = /(?<![a-z])(?:montants?|totale?s?|total|sommes?|chiffres?|prix|loyers?|echeances?|dates?|delais?|notes?|moyennes?|salaires?|net|brut|numeros?|references?|preavis|duree|clauses?|conditions?|penalites?|noms?|adresse|solde|tva|consommation|depot|caution|acompte|remise|employeur|proprietaire|locataire|medecin|conges?|horaires?|heures?|dosage|points? importants?|l'essentiel|mensualites?|engagement|cotisations?|taux|appreciations?|mention|signataires?|signature|montant|periodicite|franchise|beneficiaire|garant|validite|debitee?|credite|fournisseur)(?![a-z])/;
const FIN_OU_COUT = /(?<![a-z])(?:se termine|termine|finit|se finit|expire|commence|demarre|prend fin|fin|s'arrete|valable|a payer|a regler|a rendre|payer|regler|combien|s'eleve|monte a|coute)(?![a-z])/;
/** Le papier dont parle la question → { nom: « facture d'eau », sien }. sien : c'est le sien à coup sûr (« ma facture », ou « ce qui est écrit sur la facture »).
 *  Sinon (« le montant de la quittance de mars »), Léo ne le lit que s'il le trouve sur le PC. null : ce n'est pas une question sur un papier. */
export function papierQuestionne(t) {
  const brut = String(t ?? '').trim(); if (brut.length <= 150) return lirePapier(enClair(brut));
  // Une longue histoire, et la question au bout (« … bref, combien je dois payer sur ma facture d'eau ») : chaque bout est lu à son tour ; seul un bout très long, sans ponctuation, est recoupé.
  const s = enClair(brut); if (s.length > 420 || ORDRE.test(s)) return null;
  const coupe = (x, n) => (n > 0 ? x.slice(0, n).replace(/ \S*$/, '') : x.slice(n).replace(/^\S* /, ''));
  for (const x of brut.split(/[.,;:!?\n]+/).map(enClair).flatMap(b => (b.length < 100 ? [b] : [b.length < 150 ? b : '', coupe(b, 130), coupe(b, -110), coupe(b, -70)]))) { const p = x.length < 150 && x.split(' ').length > 3 && lirePapier(x); if (p) return p; }
  return null;
}
function lirePapier(s) {
  if (s.length > 160 || COMMENT.test(s) || ORDRE.test(s) || !DEMANDE.test(s) || /(?<![a-z])(?:que faire|quoi faire|refuse|resilier|resilie|resilies|perdu|perdue|ou est|ou sont|rangee?|faux|fausse|je fais quoi|j'ai besoin(?! de (?:savoir|connaitre|voir))|il me faut|pour un client|a un client)(?![a-z])/.test(s)) return null;
  const a = A_LUI.exec(s), l = a ? null : LE.exec(s), m = a || l; if (!m) return null;
  const reste = s.slice(0, m.index) + ' ' + s.slice(m.index + m[0].length), dans = /(?<![a-z])(?:sur|dans|dedans|dessus|en bas de|en haut de|d'apres|selon|a la fin de)(?![a-z])/.test(reste), ecrit = ECRIT.test(reste);
  const sien = !!a || ecrit && (dans || /(?<![a-z])(?:dit|raconte|contient|parle|explique)(?![a-z])/.test(reste)) || dans && VALEUR.test(reste) && /(?<![a-z])(?:je|j'ai|me|moi)(?![a-z])/.test(reste);
  if (!(ecrit || dans || VALEUR.test(reste) || FIN_OU_COUT.test(reste))) return null;
  return { nom: m[1].trim().replace(/ (?:de|du|des|d') ?(?:novembre|decembre|janvier|fevrier|mars|avril|mai|juin|juillet|aout|septembre|octobre|hier|cette|la)$/, '').trim(), sien };
}

/** Le point : ce dont on parlait, ce qui tourne, et ce qui attend ta décision. */
export async function faireLePoint({ id, S, relancer }) {
  const G = await import('./guides.mjs'); if (G.enCours()) { const v = G.vue(); return { texte: G.formuler(v), guide: v, humeur: 'explique' }; }
  const lignes = [], doc = S.conversation(id).document?.refs?.[0]?.nom, m = S.lireSession(id).messages.findLast(x => x.qui === 'moi' && !x.prive && String(x.texte).trim().split(/\s+/).length > 2 && !veutPoint(x.texte));
  if (doc) lignes.push(`On regardait ton document « ${doc} ».`);
  else if (m) { const d = String(m.texte).replace(/\s+/g, ' ').trim(); lignes.push(`Ta dernière demande ici : « ${d.length > 110 ? `${d.slice(0, 110).replace(/\s\S*$/, '')}…` : d} ».`); }
  try { const n = (await import('./taches.mjs')).toutes().compte.enCours; if (n) lignes.push(`Je travaille encore sur ${n} tâche${n > 1 ? 's' : ''}.`); } catch { /* la page Tâches le dira */ }
  const r = await relancer('Voir ce qui m’attend');
  return { ...r, texte: [...lignes, r.texte].join('\n') };
}
