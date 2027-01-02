// Les papiers demandés comme on parle : « faut que je donne un prix à Mme Ngo pour 9 tresses, 15 € chacune », « résilier la salle de sport »,
// puis « ah non c'est 10 tresses », « mets plutôt 20 € », « pardon c'est Awa Diop pas Mme Ngo ». modeles.mjs lit les demandes bien dites ;
// ici, il n'y a souvent ni « fais-moi », ni le nom du papier. Trouvé par les testeurs humains (eval/humains).
import { aPlat } from './modeles.mjs';
import { lireLignes, argent } from './remplir.mjs';
import { distance } from '../comprendre.mjs';

const mot = s => new RegExp(String.raw`(?<![\p{L}\p{N}])(?:${s})(?![\p{L}\p{N}])`, 'u');
// « fatcure », « drvis », « devie », « facutre » : une ou deux lettres de travers. « facteur » et « devise » sont d'autres mots.
const VRAIS = new Set(['facteur', 'facteurs', 'devise', 'devises', 'devins', 'devin', 'fracture', 'devant', 'divers', 'dents', 'demis', 'derniers', 'facile', 'faire', 'depuis', 'dedans']);
const proche = (m, k) => m === k || !VRAIS.has(m) && m[0] === k[0] && m.length >= 4 && Math.abs(m.length - k.length) < 3 && distance(k, m) <= (k.length >= 6 && m.length >= 6 ? 2 : 1);
const nomme = (n, k) => n.split(' ').some(m => proche(m.replace(/[.,:;]+$/, '').replace(/^d(?=evi)/, 'd'), k)) || k === 'facture' && /\b(?:re)?fact?ur(?:e|er|es)\b/.test(n);
// Un papier qui existe déjà, un papier qu'on doit payer ou lire, une question sur le mot : pas un papier à écrire.
const AUTRE = mot(String.raw`(?:mon|ton|ce) devis|(?:envoi\p{L}*|envoye\p{L}*|repar\p{L}*|corrige\p{L}*) (?:la |ma |le |mon )(?:factures?|devis)|(?:ma|mes|cette|ces|ta|tes|la derniere|les) (?:dernieres? )?(?:factures?|devis)|(?:lis|lire|ouvre|retrouve\p{L}*|cherche\p{L}*|trouve\p{L}*|range\p{L}*|trie\p{L}*|classe\p{L}*|supprime\p{L}*|resume\p{L}*|explique\p{L}*|verifie\p{L}*|compare\p{L}*|traduis|analyse|montre|affiche|ou (?:est|sont)|rappelle|surveille) (?:moi |nous )?(?:une? |la |le |l |les |ma |mon |mes |cette |ce |des )?(?:factures?|devis)|c est quoi|ca veut dire|difference entre|a quoi sert|pourquoi|j ai recu|recois|fichier|document joint|pdf|dossier|telechargements|faux|fausse|bidon|eau|electricite|gaz|eneo|edf|camwater|trop cher\p{L}*|au moins cher|artisan|plusieurs devis|demander des devis|contester|litige|courriel|mails?|gmail`);
// « Payer une facture » : la sienne, sauf s'il dit ce qu'il a fait et à qui (« il veut un papier pour payer, une facture quoi »).
const PAYER = mot(String.raw`(?:paie|paye|payer|regle|regler) (?:une? |la |le |l |les |ma |mes )?(?:factures?|devis)`);
const DEMANDE_CLIENT = mot(String.raw`(?:me|m|nous) (?:demand\p{L}*|reclam\p{L}*|veut|faut)|(?:il )?(?:me |m )?(?:faut|fo|fau|faudrait)|je (?:veux|voudrais|dois|sais pas)|j (?:aimerais|ai besoin)|faire|fair|fr|fais|fait|fe|fé|prepare\p{L}*|aide\p{L}*|svp|stp|urgent|client\p{L}*|besoin`);
const PRIX_A_DONNER = mot(String.raw`chif+r\p{L}*|chh?if\p{L}*r|estim\p{L}*|(?:donner?|donne|faire|fixer|poser|proposer) (?:un |les |mon |mes )?(?:prix|chiffres?|tarifs?|offre)|une? (?:offre|proposition|of\p{L}{2,3})|combien (?:ca|sa) va (?:lui |leur )?cout\p{L}*|(?:savoir|demande|veut|voir|connaitre|faut|donne\p{L}*|hesite\p{L}*|combien)(?: \p{L}+){0,2} (?:prix|tarifs?|montant|cout)`);
const A_PAYER = mot(String.raw`paye?r?|paie|paiement|lach\p{L}* la mon+\p{L}*|(?:reclam|recuper)\p{L}* mon (?:argent|pognon|fric)|me doi\p{L}*|doit (?:des sous|de l argent|me payer)|pas (?:encore )?paye|(?:lach|donn|toucher?|filer?|recup)\p{L}* (?:mes sous|mon (?:magot|argent|du))|mes sous|ce qu il me doit`);

export const FAIT = mot(String.raw`(?:j ai|jai|on a|je viens de|g) (?:juste |deja |bien |tout )?(?:fait|fair|faire|fini\p{L}*|livre\p{L}*|vendu|vendre|t\p{L}{0,3}rmine\p{L}*|pose\p{L}*|cousu|coudre)`);
const PAPIER_FAIT = mot(String.raw`papiers?|compta\p{L}*|(?:truc|document|mot) (?:pro|net|ecri\p{L}*|propre|officiel|en bonne)`);
/** 'devis', 'facture' ou null, quand la demande est dite sans détour ni verbe. */
export function papierDArgent(brut) {
  const n = aPlat(brut); if (!n || n.length > 900) return null;
  const lignes = lireLignes(brut).filter(l => l.quoi !== '[travail ou produit]'), devis = nomme(n, 'devis'), facture = nomme(n, 'facture');
  if (AUTRE.test(n) || PAYER.test(n) && !lignes.length) return null;
  if (devis || facture) {
    if (/besoin d(?: une?)? ?(?:facture|devis)$/.test(n)) return null; // en recevoir une, ou en écrire une ? modeles.mjs le demande
    const id = devis ? 'devis' : 'facture', mots = n.split(' ').filter(m => m.length > 1).length;
    // « devis pour refaire mon toit » : il veut en recevoir un. « facture » tout court, ou avec une ligne ou un client : il en écrit un.
    if (id === 'devis' && !lignes.length && / pour (?:refaire|reparer|changer|installer|mon |ma |mes |un |une )/.test(n) && !/client/.test(n)) return null;
    return lignes.length || mots <= 4 || (DEMANDE_CLIENT.test(n) && !/ \?$/.test(n)) || clientDit(brut) ? id : null;
  }
  if (!lignes.length) return null;
  // « J'ai fini 8 robes à 35 € pour Awa, il me faut un papier carré » : le travail est fait, le papier est une facture.
  if (FAIT.test(n) && PAPIER_FAIT.test(n)) return 'facture';
  return PRIX_A_DONNER.test(n) ? 'devis' : A_PAYER.test(n) && (clientDit(brut) || PAPIER_FAIT.test(n)) ? 'facture' : null;
}

const MAJ = String.raw`\p{Lu}[\p{L}'’-]+`, NOM = String.raw`(?:(?:M\.|Mr|Mme|Mlle|Monsieur|Madame|Dr)\s+)?${MAJ}(?:\s+(?:(?:de|du|la|le|El|Ben)\s+)?${MAJ}){0,3}`;
const LIEU = String.raw`(?:l[ea]\s+|l[’']\s*)(?:boulangerie|garage|salon|restaurant|h[ôo]tel|pharmacie|boutique|[ée]cole|cabinet|magasin|pressing|bar|caf[ée]|snack|[ée]picerie|cr[èe]che|clinique|association|mairie|ferme|agence|soci[ée]t[ée]|entreprise)(?:\s+(?:de\s+|du\s+)?${MAJ}){0,3}`;
const PAS_UN_NOM = /^(?:Bonjour|Bonsoir|Salut|Coucou|Hello|Allo|Merci|Voil[àa]|Alors|Dis|L[ée]o|Euh|Faut|Je|J|Il|On|Un|Une|Les?|La|Mon|Ma|Fais|Devis|Facture|Ok|Oui|Non|Pardon|Du|Svp|Stp|C)(?![\p{L}])/iu;
/** Le client, tel qu'il est dit : « chez Moussa Traoré », « Mme Ngo me demande… », « pour la boulangerie Petit ». */
export function clientDit(t) {
  t = String(t).replace(/[’‘]/g, '’').replace(/(?:,\s*|\s)(?:et\s+)?pas\s+(?:(?:pour|chez|de)\s+)?(?=l[ae]\s|l’|\p{Lu}|[Mm](?:me|r|lle|\.)\s)[^,.;!?]*/u, ' '); // « Mme Ngo pas la boulangerie Petit »
  const lieu = new RegExp(String.raw`(?<![\p{L}])(${LIEU})`, 'u').exec(t); if (lieu && /\s\p{Lu}/u.test(lieu[1])) return lieu[1].trim();
  for (const re of [new RegExp(String.raw`(?<![\p{L}])((?:M\.|[Mm]r|[Mm]me|[Mm]lle|Monsieur|Madame|Dr)\s+${MAJ}(?:\s+${MAJ}){0,2})`, 'u'),
    new RegExp(String.raw`(?<![\p{L}])(?:[Cc]lient(?:e)?|CLIENT|ses|pour|pr|chez|[àa]|de|c[’' ]?est|devis|facture|paye|paie|que|dire|mets?|non)\s*:?\s+(${NOM})`, 'gu'), new RegExp(String.raw`(?<![\p{L}])(${NOM})(?=\s+(?:me|m[’']|veut|l[âa]che|doit|paye|paie|pour|pr)(?![\p{L}]))`, 'gu'), new RegExp(String.raw`(?<![\p{L}])(${MAJ}\s+${MAJ})`, 'gu')])
    for (const m of re.global ? t.matchAll(re) : [re.exec(t)].filter(Boolean)) if (m[1] && !PAS_UN_NOM.test(m[1]) && !/^\p{Lu}+$/u.test(m[1].replace(/\s/g, ''))) return m[1].trim();
  return '';
}

// ---------- Arrêter un abonnement ----------
const CONTRAT = String.raw`abon\p{L}*|forfait|contrat|salle de sport|gym|fitness|box(?: internet)?|internet|fibre|assurance|mutuelle|journal|magazine|telephone|mobile|canal|netflix|spotify|disney|amazon prime|carte de transport`;
const ARRETER = mot(String.raw`re?sill?i\p{L}*|(?:stop+\p{L}*|coup\p{L}*|arret\p{L}*|annul\p{L}*|cess\p{L}*|quitt\p{L}*|supprim\p{L}*|met\p{L}* fin (?:a|au)) (?:de |d |a |au )?(?:la |le |l |les |mon |ma |mes )?(?:mon |ma )?(?:${CONTRAT})|(?:se |me |m )?desabon\p{L}*|(?:je (?:ne )?veux plus|marre)[\p{L} ]{0,20} (?:${CONTRAT})|(?:lettre|courrier)[\p{L} ]{0,20} (?:${CONTRAT})[\p{L} ]{0,20}(?:plus|arret\p{L}*|fin)|prelev\p{L}* (?:la |le |l |mon |ma )?(?:${CONTRAT})[\p{L} ]{0,60}(?:plus|ecrire|arret\p{L}*)`);
const PAS_ARRET = mot(String.raw`mails?|newsletters?|pubs?|spams?|leo|routine|rappels?|notifications?|chaine|instagram|facebook|youtube|tiktok|c est quoi|difference|combien|appli\p{L}*|logiciel|mon ordinateur|wi ?fi|ne (?:resilie|arrete|coupe)`);
/** « résilier la salle de sport » → « la salle de sport ». '' : à arrêter, mais on ne sait pas quoi. null : ce n'est pas ça. */
export function abonnementAArreter(brut) {
  const n = aPlat(brut); if (/^(?:\S+ ){0,2}comment .{0,40}(?:netflix|spotify|disney|prime|deezer)/.test(n)) return null; // « comment annuler Netflix ? » : ça se fait en ligne, pas par lettre
  if (n.length > 600 || PAS_ARRET.test(n) || !ARRETER.test(n) && !(mot('fin|plus|stop+er?').test(n) && mot('courrier|lettre|contrat').test(n) && mot(CONTRAT).test(n))) return null;
  const t = String(brut).replace(/[’‘]/g, '’'), m = [...t.matchAll(new RegExp(String.raw`(?<![\p{L}])((?:mon|ma|mes|la|le|l[’'])\s*(?:abonnement|forfait|contrat(?! avec)|salle de sport|gym|fitness|box|fibre|assurance|mutuelle|journal|magazine|t[ée]l[ée]phone|mobile|carte de transport)(?:\s+(?:(?:au|aux|[àa]|de|du|d[’'])\s*(?:la\s+|le\s+|l[’'])?)?(?!(?:[çc]a|pour|parce|car|fais|je|tu|ils?|c|et|alors|stp|svp|d[èe]s|qui|j|avec|est)(?![\p{L}]))[\p{L}\d]+){0,3})`, 'giu'))].map(x => x[1].trim());
  const vrais = m.filter(x => !/^(?:mon|le) contrat(?: avec)?$/i.test(x)); if (m.length) return (vrais.length ? vrais : m).sort((a, b) => b.length - a.length)[0].replace(/^(\p{Lu}+)$/u, x => x.toLowerCase());
  return /(?<![\p{L}])(netflix|spotify|canal ?\+?|disney ?\+?|amazon prime|internet|deezer)(?![\p{L}])/iu.exec(t)?.[1] || '';
}

// ---------- Changer d'avis, papier ouvert ----------
const racines = t => aPlat(t).split(' ').filter(x => x.length > 3 && !/^(?:heures?|jours?|pour|chacune?|unite|c est|finalement|plutot|trompe|mets|euros?|fcfa|francs?|dollars?|dans)$/.test(x)).map(x => x.replace(/[sx]$/, ''));
const RANGEE = /^\| (?!\*\*|\[|Désignation|-)([^|\n]+?) \| ([\d .,]+?)( [^|\n]*?)? \| ([\d ,.]+) ([^|\n]+?) \|[^|\n]*\|$/gm;
const lire = x => Number(x.replace(/[ \u00a0\u202f]/g, '').replace(',', '.'));
const CORRIGE = mot(String.raw`non|nan|plutot|en fait|enfin|finalement|pardon|trompe\p{L}*|goure\p{L}*|erreur|pas \d+|change\p{L}*|mets|met|mettre|corrige|remplace|c est|c etait|ses|compte|c`);
const SANS = /(?<![\p{L}])(?:ah|oh|euh|non|nan|plut[ôo]t|en fait|enfin|finalement|pardon|je me suis (?:tromp|gour)\p{L}*|erreur|change[rz]?(?: (?:pour|le prix))?|mets?|mettre|corrige|remplace(?: par)?|c[’' ]\s*est|c[’' ]\s*[ée]tait|ses|compte|le prix|la|l[àa]|stp|svp|dis)(?![\p{L}])/giu;
/** Le papier corrigé, ou null si la phrase ne corrige rien. Une seule ligne concernée : sinon Léo ne devine pas laquelle. */
export function corrigerPapier(contenu, texte) {
  const n = aPlat(texte); if (n.length > 200) return null;
  const l = [...contenu.matchAll(RANGEE)].map(m => ({ tout: m[0], quoi: m[1], qte: lire(m[2]), unite: (m[3] || '').trim(), prix: lire(m[4]), d: m[5] })); let c = contenu;
  // Un autre client : « pardon c'est Awa Diop pas Mme Ngo », « non mets Karim ». Le nom d'avant est celui du papier.
  const avant = /^\*\*Pour :\*\* (.+?) {2}$/m.exec(c)?.[1], sans = String(texte).replace(/(?:,|\s)\s*(?:et\s+)?(?:pas|non)\s+(?!mets|c[’' ])[\s\S]*$/iu, ''), client = !/\d/.test(sans) && !/m[’' ]\s*appelle|mon nom|mon adresse/i.test(sans) && clientDit(sans);
  if (client && avant && n.split(' ').length <= 14 && (avant.startsWith('[') || CORRIGE.test(n)) && aPlat(client) !== aPlat(avant)) return c.split(avant).join(client);
  if (!l.length || !CORRIGE.test(n)) return null;
  const nouvelle = lireLignes(String(texte).replace(SANS, ' ').replace(/,?\s*pas\s+\d+[\s\S]*$/iu, ' '))[0], prix = nouvelle?.prix, q = /(?<![\d.,])(\d+(?:[.,]\d+)?)\s*(?:\p{L}|$)/u.exec(String(texte).replace(/\bpas \d+/i, ' '));
  const mots = racines(texte), pareil = l.filter(x => racines(x.quoi + ' ' + x.unite).some(m => mots.includes(m))), visee = pareil.length === 1 ? pareil[0] : l.length === 1 && !(nouvelle && nouvelle.quoi !== '[travail ou produit]' && !pareil.length && nouvelle.quoi !== 'Travail' && !/prix|plut[ôo]t/iu.test(texte)) ? l[0] : null;
  if (!visee) return null;
  const neuf = { ...visee };
  if (prix && (nouvelle.quoi === '[travail ou produit]' || !pareil.length && !/\s/.test(nouvelle.quoi) && /prix|plut[ôo]t/iu.test(texte))) neuf.prix = prix; else if (nouvelle && pareil.length) { neuf.prix = prix; neuf.qte = nouvelle.qte; } else if (!nouvelle && q && pareil.length) neuf.qte = lire(q[1]); else return null;
  if (neuf.prix === visee.prix && neuf.qte === visee.qte) return null;
  c = c.replace(visee.tout, () => `| ${neuf.quoi} | ${String(neuf.qte).replace('.', ',')}${neuf.unite ? ' ' + neuf.unite : ''} | ${argent(neuf.prix, neuf.d)} | ${argent(neuf.prix * neuf.qte, neuf.d)} |`);
  const s = [...c.matchAll(RANGEE)].map(m => ({ t: lire(m[2]) * lire(m[4]), d: m[5] })); if (new Set(s.map(x => x.d)).size === 1) c = c.replace(/^\| \*\*Total\*\* \|.*$/m, () => `| **Total** | | | **${argent(s.reduce((a, x) => a + x.t, 0), s[0].d)}** |`);
  return c;
}
/** « en fait c'est 13 gâteaux » : la phrase nomme une ligne du papier, même quelques messages plus tard. */
export const nommeUneLigne = (contenu, texte) => { const m = racines(texte); return CORRIGE.test(aPlat(texte)) && [...contenu.matchAll(RANGEE)].some(x => racines(x[1]).some(r => m.includes(r))); };
/** La même facture, redite avec plus de détails : les lignes et le client manquants. null : c'est un autre papier (autre client, autre travail). */
export function memePapier(contenu, texte) {
  if (/(?<![\p{L}])(?:autre|nouvelle?|deuxi[èe]me|encore une?|second)(?![\p{L}])/iu.test(texte)) return null;
  const client = clientDit(texte), avant = /^\*\*Pour :\*\* (.+?) {2}$/m.exec(contenu)?.[1] || '', lignes = lireLignes(texte).filter(l => l.quoi !== '[travail ou produit]'), deja = [...contenu.matchAll(RANGEE)];
  if (client && !avant.startsWith('[') && aPlat(client) !== aPlat(avant)) return null;
  if (deja.length && lignes.some(l => !deja.some(d => lire(d[2]) === l.qte && lire(d[4]) === l.prix))) return null;
  return { client: client && avant.startsWith('[') ? { [avant.slice(1, -1)]: client } : {}, lignes: deja.length ? [] : lignes };
}
