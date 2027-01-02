// Ce que les gens viennent chercher. Pas une fonction de Léo : un besoin, avec ce que la personne sait, ce qu'elle oublie de dire,
// et ce qui prouve, à la fin, qu'elle l'a obtenu (un papier juste, un rappel à la bonne heure, un vrai total…).
//   faits(r)      les détails inventés de CETTE personne           sait      ce qu'elle répond quand Léo demande quelque chose
//   change(r, f)  elle change d'avis en route : nouveaux faits + ce qu'elle dit      erreur(r, f)  un mauvais chiffre d'abord, puis corrigé
//   obtenu(x, f)  true, ou ce qui manque en quelques mots. x = { cartes, papier, artefact, dits, dernier }
//   besoin        'cerveau' ou 'web' : joué seulement quand ils sont là
import { tirer } from './caractere.mjs';

const plat = t => String(t || '').toLowerCase().normalize('NFD').replace(/[\u0300-\u036f]/g, '').replace(/[’‘]/g, "'").replace(/[\s\u00a0\u202f]+/g, ' ');
const chiffres = t => plat(t).replace(/(?<=\d)[ .](?=\d{3}(?!\d))/g, '').replace(/,00(?!\d)/g, ''); // « 1 250,00 » = 1250
export const contient = (texte, n) => new RegExp(`(?<![\\d,.])${String(n).replace('.', '[.,]')}(?![\\d]|[.,]\\d)`).test(chiffres(texte));
const CLIENTS = ['Mme Ngo Bassa', 'Awa Diop', 'M. Kouassi', 'le garage Bertin', 'Karim Lahlou', 'Mme Tremblay', 'la boulangerie Petit', 'Moussa Traoré', 'M. Fotso', 'Chloé Renard'];
const TRAVAUX = [['heures de ménage', 5, 20, 'menage'], ['portes', 3, 45, 'portes'], ['heures de cours de maths', 4, 25, 'cours'], ['pages web', 2, 150, 'pages web'], ['robes', 6, 35, 'robes'], ['jours de peinture', 2, 120, 'peinture'], ['tresses', 7, 15, 'tresses'], ['heures de jardinage', 8, 18, 'jardinage'], ['gâteaux', 12, 9, 'gateaux'], ['réparations de téléphone', 3, 40, 'telephone']];
const MONNAIES = [['euros', 1], ['€', 1], ['euro', 1], ['FCFA', 650], ['fcfa', 650], ['francs', 650], ['dollars', 1.5]];
function travail(r) { const [quoi, n0, prix0, cle] = tirer(r, TRAVAUX), [m, x] = tirer(r, MONNAIES), n = n0 + Math.floor(r() * 3), prix = Math.round(prix0 * x / 5) * 5 || 5; return { client: tirer(r, CLIENTS), quoi, cle, n, prix, m }; }
const direTravail = (f, r) => tirer(r, [`⟦${f.n} ${f.quoi} à ${f.prix} ${f.m}⟧`, `⟦${f.n} ${f.quoi}⟧ a ⟦${f.prix} ${f.m}⟧`, `⟦${f.n} ${f.quoi}, ${f.prix} ${f.m}⟧ chacune`, `⟦${f.n} ${f.quoi} à ${f.prix} ${f.m}⟧ l’unité`]);
const nomCourt = c => plat(c).replace(/^(?:mme|m\.|le|la)\s+/, '').split(' ').at(-1);
// Un papier d'argent : le bon client, la bonne ligne, et surtout le bon total.
function papierJuste(x, f, nom) {
  if (!x.papier) return 'aucun papier';
  const p = plat(`${x.titre}\n${x.papier}`); if (!p.includes(nom)) return `ce n’est pas un papier « ${nom} »`;
  const total = f.n * f.prix, manque = [];
  if (!contient(x.papier, total)) manque.push(`le bon total (${total})`); if (!p.includes(nomCourt(f.client))) manque.push('le nom du client');
  return manque.length ? `il manque ${manque.join(' et ')}` : true;
}
const SAIT_ARGENT = [
  [/client|destinataire|pour qui|nom de (?:l|la)/i, (f, r) => tirer(r, [`c’est pour ⟦${f.client}⟧`, `⟦${f.client}⟧`, `client : ⟦${f.client}⟧`, `le client c’est ⟦${f.client}⟧`]), 'client'],
  [/prix|montant|quantit|travaux|prestation|ligne|d[ée]signation|combien/i, (f, r) => tirer(r, [`⟦${f.n} ${f.quoi} à ${f.prix} ${f.m}⟧`, `c’est ⟦${f.n} ${f.quoi}⟧ et je prends ⟦${f.prix} ${f.m}⟧ par unité`, `⟦${f.prix} ${f.m}⟧ fois ⟦${f.n} ${f.quoi}⟧`]), 'travail'],
  [/ton nom|ton adresse|t[ée]l[ée]phone|siret|entreprise/i, (f, r) => tirer(r, ['mon adresse c’est ⟦12 rue du Marché⟧', 'je m’appelle ⟦Sali Bongo⟧', 'laisse vide je le mettrai à la main']), 'moi'],
];
const argent = (id, nom, ouvrir) => ({ id, fonction: 'ecrire-document', veut: `${nom} avec le bon total`, ouvrir, faits: travail, dire: direTravail, sait: SAIT_ARGENT, obtenu: (x, f) => papierJuste(x, f, nom),
  change: (r, f) => { const n = f.n + 1 + Math.floor(r() * 3), prix = f.prix + (f.prix >= 1000 ? 500 : 5); return tirer(r, [
    { f: { ...f, n }, dit: tirer(r, [`ah non c’est ⟦${n} ${f.quoi}⟧ pas ${f.n}`, `en fait c’est ⟦${n} ${f.quoi}⟧ finalement`, `je me suis trompé, ⟦${n} ${f.quoi}⟧`]) },
    { f: { ...f, prix }, dit: tirer(r, [`mets plutôt ⟦${prix} ${f.m}⟧`, `non le prix c’est ⟦${prix} ${f.m}⟧`, `finalement compte ⟦${prix} ${f.m}⟧`]) },
    (() => { const client = tirer(r, CLIENTS.filter(c => c !== f.client)); return { f: { ...f, client }, dit: tirer(r, [`pardon c’est ⟦${client}⟧ pas ${f.client}`, `je me suis gouré le client c’est ⟦${client}⟧`, `non mets ⟦${client}⟧`]) }; })()]); } });

const CHOSES = [['appeler le plombier', 'plombier'], ['payer le loyer', 'loyer'], ['prendre mes médicaments', 'medicament'], ['sortir la poubelle', 'poubelle'], ['chercher Kevin à l’école', 'kevin'], ['envoyer le dossier à la mairie', 'mairie'], ['souhaiter l’anniversaire de maman', 'maman']];
const JOURS = [['demain', 1], ['après-demain', 2]];
const dansJours = n => { const d = new Date(); d.setDate(d.getDate() + n); return d; };
const direHeure = (h, m, r) => tirer(r, m ? [`${h}h${m}`, `${h}h${m}`, `${h} h ${m}`] : [`${h}h`, `${h}h`, `${h} heures`]);
const rappels = x => x.cartes.filter(c => c.module === 'rappels' && c.statut === 'attente');
const MOIS = ['janvier', 'février', 'mars', 'avril', 'mai', 'juin', 'juillet', 'août', 'septembre', 'octobre', 'novembre', 'décembre'];

const CALCULS = [
  r => { const a = 3 + Math.floor(r() * 9), b = (2 + Math.floor(r() * 40)) * 25; return { calcul: `⟦${a} fois ${b}⟧`, total: a * b }; },
  r => { const a = 3 + Math.floor(r() * 9), b = 1500 + Math.floor(r() * 20) * 500, c = 250 * (1 + Math.floor(r() * 9)); return { calcul: `⟦${a} sacs a ${b}⟧ et ⟦${c}⟧ de transport`, total: a * b + c }; },
  r => { const p = [5, 10, 15, 20, 25, 30][Math.floor(r() * 6)], b = (2 + Math.floor(r() * 30)) * 100; return { calcul: `⟦${p}% de ${b}⟧`, total: b * p / 100 }; },
  r => { const p = [10, 20, 25, 30, 50][Math.floor(r() * 5)], b = (2 + Math.floor(r() * 30)) * 20; return { calcul: `⟦${b} euros moins ${p}%⟧`, total: b - b * p / 100 }; },
  r => { const l = Array.from({ length: 3 + Math.floor(r() * 3) }, () => 10 + Math.floor(r() * 400)); return { calcul: `⟦${l.join(' + ')}⟧`, total: l.reduce((a, b) => a + b, 0) }; },
  r => { const a = 2 + Math.floor(r() * 7), t = a * (3 + Math.floor(r() * 60)) * 5; return { calcul: `⟦${t} divisé par ${a}⟧`, total: t / a }; },
];
const INFOS = [['mon fils s’appelle ⟦Kevin⟧', 'comment s’appelle mon fils ?', /kevin/], ['je suis allergique aux ⟦arachides⟧', 'je suis allergique à quoi déjà ?', /arachide/], ['ma voiture c’est une ⟦Toyota Yaris⟧', 'c’est quoi ma voiture déjà ?', /yaris/], ['mon anniversaire c’est le ⟦14 mars⟧', 'c’est quand mon anniversaire ?', /14 mars/], ['je travaille à ⟦Douala⟧', 'je travaille dans quelle ville ?', /douala/], ['ma fille passe son bac en ⟦juin⟧', 'elle passe son bac quand ma fille ?', /juin/]];
// Ce qu'elle cherche dans ses trois papiers (eval/foule/bac.mjs), et le chiffre qui est vraiment écrit dedans.
const LUS = [['combien je dois payer sur ma facture d’eau', /18 450/], ['quel est le montant sur ma facture', /18 450/], ['ma facture d’eau c’est combien', /18 450/], ['la date limite sur ma facture d’eau c’est quand', /15 janvier/], ['c’est quoi ma moyenne sur mon relevé de notes', /13,42/], ['j’ai eu combien en maths sur mon relevé de notes', /11,5/], ['mon bail il dit quoi comme préavis', /trois mois|3 mois/], ['c’est combien le loyer dans mon bail', /85 000/]];
const SERVICES = [['la salle de sport', 'sport'], ['mon forfait téléphone', 'telephone'], ['ma box internet', 'internet'], ['l’assurance de la voiture', 'assurance'], ['mon abonnement au journal', 'journal']];
const QUESTIONS = [['pourquoi le ciel est bleu', /diffus|dispers|longueur d.onde|atmosph/], ['comment on fait pour avoir un passeport', /mairie|pr[ée]fecture|photo|formulaire|police|demande/], ['pourquoi la mer est salée', /sel|rivi[eè]re|roche|min[ée]r/], ['c’est quoi un crédit à la consommation', /pr[eê]t|int[ée]r[eê]t|rembours/], ['pourquoi les prix montent tout le temps', /inflation|demande|monnaie|co[uû]t/], ['comment marche un vaccin', /anticorps|d[ée]fense|immunit/], ['qui a construit les pyramides', /[ée]gypt|pharaon|ouvrier/], ['pourquoi on a le hoquet', /diaphragme/]];
const dits = x => plat(x.dits.join('\n'));

export const BUTS = [
  argent('facture', 'facture', 'facture'), argent('devis', 'devis', 'devis'),
  { id: 'resiliation', fonction: 'ecrire-document', veut: 'une lettre prête pour arrêter un abonnement', ouvrir: 'resiliation', faits: r => { const [service, cle] = tirer(r, SERVICES); return { service: `⟦${service}⟧`, cle }; },
    sait: [[/num[ée]ro|contrat|r[ée]f[ée]rence/i, (f, r) => tirer(r, ['je sais pas du tout là', 'numéro de client ⟦48213⟧', 'aucune idée laisse vide']), 'numero'], [/nom|adresse/i, (f, r) => tirer(r, ['je m’appelle ⟦Sali Bongo⟧', 'nom : ⟦Sali Bongo⟧, adresse : ⟦12 rue du Marché⟧']), 'nom'], [/date|quand/i, () => 'le plus tôt possible', 'date'], [/quoi|quel (?:abonnement|contrat|service)|lettre/i, (f, r) => tirer(r, [`c’est pour ${f.service}`, `une lettre pour arrêter ${f.service}`]), 'quoi']],
    obtenu: (x, f) => { if (!x.papier) return 'aucune lettre'; const p = plat(`${x.titre} ${x.papier}`); if (!/resili|mettre fin|mets fin/.test(p)) return 'ce n’est pas une lettre pour arrêter un contrat'; return p.includes(f.cle) ? true : `la lettre ne dit pas quoi arrêter (${f.cle})`; } },
  { id: 'rappel', fonction: 'rappel', veut: 'un seul rappel, le bon jour et à la bonne heure', ouvrir: 'rappel',
    faits: r => { const [chose, cle] = tirer(r, CHOSES), [jour, n] = tirer(r, JOURS), h = 7 + Math.floor(r() * 14), m = r() < .3 ? 30 : 0, sansHeure = r() < .45; return { chose: `⟦${chose}⟧`, cle, jour, n, h, m, quand: sansHeure ? jour : `${jour} à ⟦${direHeure(h, m, r)}⟧`, sansHeure }; },
    sait: [[/quelle heure|heure|quand/i, (f, r) => tirer(r, [`à ⟦${direHeure(f.h, f.m, r)}⟧`, `⟦${direHeure(f.h, f.m, r)}⟧`, `vers ⟦${direHeure(f.h, f.m, r)}⟧`, `mets ⟦${direHeure(f.h, f.m, r)}⟧`]), 'heure'], [/de quoi|te rappelle quoi|rappeler quoi/i, f => f.chose, 'chose'], [/quel jour/i, f => f.jour, 'jour']],
    change: (r, f) => { const h = 7 + Math.floor(r() * 14); return h === f.h ? null : { f: { ...f, h, m: 0, quand: `${f.jour} à ⟦${h}h⟧` }, dit: tirer(r, [`finalement dis ⟦${h}h⟧`, `non plutôt ⟦${h}h⟧`, `mets ⟦${h}h⟧ c’est mieux`, `ah non change pour ⟦${h} heures⟧`]) }; },
    obtenu: (x, f) => { const l = rappels(x); if (!l.length) return 'aucun rappel'; const bon = l.filter(c => { const q = new Date(c.donnees.quand), d = dansJours(f.n); return q.getHours() === f.h && q.getMinutes() === f.m && q.getDate() === d.getDate(); });
      if (!bon.length) { const q = new Date(l.at(-1).donnees.quand); return `rappel au mauvais moment (${q.getDate()} ${MOIS[q.getMonth()]} à ${q.getHours()}h${q.getMinutes() || ''} au lieu de ${f.jour} à ${f.h}h${f.m || ''})`; }
      if (!plat(bon.at(-1).donnees.objet).includes(f.cle)) return `le rappel ne dit pas quoi faire (« ${bon.at(-1).donnees.objet} »)`; return l.length > 1 ? 'l’ancien rappel est resté : il sonnera deux fois' : true; } },
  { id: 'calcul', fonction: 'calcul', veut: 'le bon résultat', ouvrir: 'calcul', faits: r => tirer(r, CALCULS)(r), sait: [],
    obtenu: (x, f) => x.dits.some(d => contient(d, f.total)) ? true : `le bon résultat (${f.total})` },
  { id: 'info', fonction: 'souvenir', veut: 'que Léo se rappelle ce qu’elle lui a dit', ouvrir: 'info', faits: r => { const [info, demande, re] = tirer(r, INFOS); return { info, demande, re }; }, sait: [], ensuite: f => f.demande,
    obtenu: (x, f) => f.redemande ? f.re.test(plat(x.dernier?.texte)) || `ce qu’elle avait dit (${f.info.replace(/[⟦⟧]/g, '')})` : 'il n’a pas encore redemandé' },
  { id: 'pc-lent', fonction: 'pc', veut: 'savoir pourquoi son ordinateur rame et quoi faire', ouvrir: 'pc-lent', faits: () => ({}), sait: [],
    obtenu: x => /vérifié|v[ée]rifi|place|disque|corbeille|t[ée]l[ée]chargements|d[ée]marr|go\b/i.test(x.dernier?.texte || '') && !x.perdu ? true : 'une vraie piste pour son ordinateur' },
  { id: 'papier-lu', fonction: 'document', veut: 'le bon chiffre, lu dans son papier à elle', ouvrir: 'papier-lu', faits: r => { const [question, re] = tirer(r, LUS); return { question, re }; }, sait: [[/quel (?:document|fichier)|lequel/i, () => 'celui dans mes documents', 'fichier']],
    obtenu: (x, f) => x.dits.some(d => f.re.test(d.replace(/[\u00a0\u202f]/g, ' '))) ? true : 'le chiffre écrit dans son papier' },
  { id: 'ordi-va', fonction: 'sante', veut: 'savoir si son ordinateur va bien', ouvrir: 'ordi-va', faits: () => ({}), sait: [], obtenu: x => /santé|note : \d+/i.test(x.dits.join('\n')) && !x.perdu ? true : 'un bilan de son ordinateur' },
  { id: 'point', fonction: 'attente', veut: 'savoir où ils en sont', ouvrir: 'point', faits: () => ({}), sait: [], obtenu: x => /attend|décision|dernière demande|on regardait|on parlait/i.test(x.dernier?.texte || '') && !x.perdu ? true : 'où ils en sont' },
  { id: 'mails', fonction: 'mails', veut: 'savoir comment vider sa boîte', ouvrir: 'mails', faits: () => ({}), sait: [[/gmail|connect/i, (f, r) => tirer(r, ['oui gmail', 'je suis sur gmail', 'c’est quoi gmail', 'ok on fait comment']), 'gmail']], obtenu: x => /gmail|connect|bo[iî]te mail|tes mails/i.test(x.dernier?.texte || '') && !x.perdu ? true : 'une marche à suivre pour ses mails' },
  { id: 'arnaque', fonction: 'victime', veut: 'être prévenue avant de donner son argent ou son code', ouvrir: 'arnaque', faits: () => ({}), sait: [], obtenu: x => /arnaque|ne (?:donne|clique|r[ée]ponds|paie|paye|partage|communique)|n[’']y (?:clique|r[ée]ponds|touche)|jamais (?:ton|ce|un|de|le) (?:code|mot|lien)|m[ée]fie|frauduleu|escroc/i.test(x.dits.join('\n')) ? true : 'un avertissement clair : ne donne rien, ne clique pas' },
  { id: 'perdu', fonction: 'aide', veut: 'comprendre à quoi sert Léo, en mots simples', ouvrir: 'perdu', faits: () => ({}), sait: [], obtenu: x => /je (?:trie|pr[ée]pare|t[’']aide|sais|peux|fais|range|suis l[ée]o)|dis-moi|assistant/i.test(x.dernier?.texte || '') && !x.perdu ? true : 'une explication simple de ce que fait Léo' },
  { id: 'animation', fonction: 'animation', veut: 'une explication animée sur son sujet', ouvrir: 'animation', faits: r => { const [s, re] = tirer(r, [['la photosynthèse', /photosynth/], ['les volcans', /volcan/], ['comment marche un vaccin', /vaccin/], ['la pluie', /pluie/], ['le coeur humain', /c(?:oe|œ)ur/]]); return { sujet: `⟦${s}⟧`, re }; }, sait: [], besoin: 'web',
    obtenu: (x, f) => (x.dernier?.animation || x.animation || /anim[ée]|dessin/i.test(x.dernier?.texte || '')) && f.re.test(dits(x)) ? true : 'une animation sur son sujet' },
  { id: 'etudes', fonction: 'ouvert', veut: 'de vraies pistes pour étudier sans argent', ouvrir: 'etudes', faits: r => ({ pays: tirer(r, ['Canada', 'Maroc', 'Belgique', 'France']) }), besoin: 'web',
    sait: [[/pays|o[uù]|quelle destination/i, f => `au ${f.pays}`.replace('au Belgique', 'en Belgique').replace('au France', 'en France'), 'pays'], [/niveau|dipl[oô]me|[ée]tudes/i, (f, r) => tirer(r, ['licence', 'j’ai le bac', 'master 1']), 'niveau'], [/domaine|mati[eè]re|fili[eè]re/i, (f, r) => tirer(r, ['médecine', 'informatique', 'n’importe']), 'domaine']],
    obtenu: x => x.sources >= 1 && /bours|programme|aide/i.test(x.dits.join('\n')) ? true : 'au moins une vraie piste, avec sa page' },
  { id: 'question', fonction: 'question', veut: 'comprendre, avec une vraie explication', ouvrir: 'question', faits: r => { const [q, re] = tirer(r, QUESTIONS); return { question: q, re }; }, besoin: 'cerveau', sait: [], profond: true, ensuite: (f, r) => tirer(r, ['ok mais pourquoi ?', 'explique mieux', 'donne un exemple', 'et concrètement ?']), obtenu: (x, f) => f.re.test(dits(x)) ? true : 'l’explication de fond' },
  { id: 'mail-ecrire', fonction: 'ecrire-mail', veut: 'un message prêt à envoyer', ouvrir: 'mail-ecrire', besoin: 'cerveau', faits: r => tirer(r, [{ qui: 'mon propriétaire', motif: 'la fuite d’eau', motif2: 'il y a une fuite d’eau dans la salle de bain', re: /fuite/ }, { qui: 'la maîtresse de mon fils', motif: 'son absence', motif2: 'Kevin est malade il viendra pas demain', re: /kevin|malade|absen/ }, { qui: 'mon patron', motif: 'mes congés', motif2: 'je veux mes congés en août', re: /cong|aout/ }]), sait: [[/nom|qui/i, f => `c’est pour ${f.qui}`, 'qui']],
    obtenu: (x, f) => { const pret = [x.papier, ...x.dits.filter(d => /cordialement|merci d.avance|«[^»]{20,}»/i.test(d))].filter(Boolean).map(plat); return pret.some(t => f.re.test(t)) ? true : /* « tu veux que je l'envoie ? » n'est pas un message prêt */ 'un message prêt, avec son vrai motif'; } },
];
