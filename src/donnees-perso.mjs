// Données personnelles : Léo repère, SANS IA, si un texte contient quelque chose de personnel
// (e-mail, téléphone, adresse, chemin de ton PC, pièce d'identité, santé, argent, ton nom, texte confidentiel).
// But : rien de personnel ne part vers un service en ligne sans ton oui (séance 16).
// Règle : ce module ne renvoie JAMAIS le texte trouvé, seulement le TYPE de donnée (« un e-mail »…).
import { config } from './store.mjs';
import { masquerSecrets } from './memoire.mjs';
import { homedir } from 'node:os';

// Les libellés, en français simple (ce que l'utilisateur lit).
export const LIBELLES = Object.freeze({
  email: 'un e-mail',
  telephone: 'un numéro de téléphone',
  adresse: 'une adresse',
  chemin: 'un chemin de fichier de ton PC',
  identite: 'une pièce d’identité ou une date de naissance',
  sante: 'une information de santé',
  argent: 'une information sur ton argent',
  nom: 'ton nom',
  confidentiel: 'un texte marqué confidentiel',
});

// Enlève les accents et met en minuscules : « Hôpital » → « hopital ».
const plat = t => String(t || '').normalize('NFD').replace(/[\u0300-\u036f]/g, '').toLowerCase();

// Un mot entier : pas de lettre ni de chiffre juste avant ou juste après.
const mot = source => new RegExp(`(?<![\\p{L}\\p{N}_])(?:${source})(?![\\p{L}\\p{N}_])`, 'u');

// Toutes les regex ci-dessous sont écrites SANS retour arrière catastrophique : quantificateurs bornés,
// pas deux répétitions qui se disputent les mêmes caractères. En plus, detecter() remplace les suites
// d'espaces par une seule espace et lit le texte par morceaux (voir plus bas) : même un texte piégé reste rapide.

// E-mail : « jean@gmail.com ». Pas « git@github.com:moi/projet » (adresse d'un dépôt git, suivie de « : »).
const EMAIL = /(?<![\w.+-])[\w.+-]{1,64}@[\w-]{1,63}(?:\.[\w-]{1,63}){0,10}\.[a-z]{2,24}(?![\w-])(?!:[\w~/])/i;
// E-mails déguisés : « jean [at] gmail.com », « jean (at) gmail.com », « jean at gmail dot com ».
const EMAIL_DEGUISE = [
  /(?<![\w.+-])[\w.+-]{1,64} ?[[(] ?(?:at|arobase) ?[\])] ?[\w-]{1,63}(?:(?:\.| ?[[(] ?(?:dot|point) ?[\])] ?| dot )[\w-]{1,63}){1,10}/i,
  /(?<![\w.+-])[\w.+-]{1,64} (?:at|arobase) [\w-]{1,63}(?:(?:\.| dot )[\w-]{1,63}){0,9} dot [a-z]{2,24}(?![\w-])/i,
];

// Téléphone : une suite de chiffres (séparés par un espace, un point ou un tiret) de 9 à 13 chiffres.
// Une année (4 chiffres) n'y arrive jamais ; un montant suivi d'une monnaie (« 125 000 000 FCFA ») ne compte pas ;
// une adresse IP (« 192.168.100.200 ») non plus ; plus de 13 chiffres, c'est un autre numéro (commande, compte…).
const MONNAIE = /^ ?(?:fcfa|f ?cfa|cfa|xaf|xof|eur|euros?|usd|dollars?|€|\$|f(?![\p{L}]))/iu;
const IP = /^\d{1,3}(?:\.\d{1,3}){3}$/;
function telephone(t) {
  const re = /\+?\d(?:[ .-]?\d)*/g;
  let m;
  while ((m = re.exec(t))) {
    const chiffres = m[0].replace(/\D/g, '').length;
    if (chiffres < 9 || chiffres > 13) continue;
    if (IP.test(m[0])) continue; // adresse IP
    const avant = t.slice(Math.max(0, m.index - 6), m.index), apres = t.slice(m.index + m[0].length, m.index + m[0].length + 12);
    if (/[\d,]$/.test(avant)) continue; // morceau d'un plus grand nombre (décimales…)
    if (MONNAIE.test(apres) || /(?:fcfa|€|\$|xaf) ?$/i.test(avant)) continue; // c'est un montant
    return true;
  }
  return false;
}

// Adresse : « 12 rue … », « 3 bis avenue … », « Rue 1750 », « BP 1234 », « boîte postale », « quartier Bastos ».
// (Sur le texte sans accents, en minuscules, aux espaces simples.)
const VOIE = 'rue|avenue|av\\.|boulevard|bd|chemin|impasse|allee';
const ADRESSE = [
  mot(`\\d{1,4} ?(?:bis|ter)?,? (?:${VOIE})`),
  mot("\\d{1,4} ?(?:bis|ter)?,? place (?:de|du|des|d'|d’|la|le)"),
  mot('(?:rue|avenue|boulevard|bd) \\d{1,5}'),
  mot('bp ?:? ?\\d{2,10}'),
  mot('boite postale'),
];
// « quartier » suivi d'un nom propre (majuscule) : sur le texte d'origine.
const QUARTIER = /(?<![\p{L}])[Qq]uartiers? (?:de |du |d['’])?\p{Lu}[\p{L}'’-]{2,40}/u;

// Chemin de fichier : tout chemin Windows « X:\… », /home/<nom>, /Users/<nom>, ~/
const CHEMIN = [/(?<![\p{L}\p{N}_])[a-z]:\\/iu, /(?:^|[\s"'(=:])\/home\/[\w.-]{1,64}/i, /(?:^|[\s"'(=:])\/Users\/[\w.-]{1,64}/, /(?:^|[\s"'(=])~[\\/]/];

// Identité (sur le texte sans accents, sauf « né le » qui a besoin de l'accent : « ne le fais pas » n'est pas une naissance).
const IDENTITE = [mot('passeports?'), mot('cni'), mot("carte (?:nationale )?d'?’? ?identite"), mot('dates? de naissance'), mot('securite sociale'), mot('niu'), mot('numero fiscal')];
const NE_AVEC_ACCENT = /(?<![\p{L}])née? le(?![\p{L}])/iu;
// Une date jj/mm/aaaa à moins de 30 caractères de « naissance » (avant ou après).
const DATE = /(?<!\d)\d{1,2}[/.-]\d{1,2}[/.-]\d{4}(?!\d)/g;
function dateDeNaissance(p) {
  let m;
  DATE.lastIndex = 0;
  while ((m = DATE.exec(p))) {
    const autour = p.slice(Math.max(0, m.index - 30 - 9), m.index) + ' ' + p.slice(m.index + m[0].length, m.index + m[0].length + 30 + 9);
    if (/naissance|naitre|nee? le/.test(autour)) return true;
  }
  return false;
}

// Santé. « diagnostic » seul est souvent technique (« diagnostic de mon site ») : on l'écarte dans ce cas.
const SANTE = [mot('maladies?|malade'), mot('medicaments?|medocs?'), mot('ordonnances?'), mot('enceinte|grossesse'), mot('depression|depressif|depressive'),
  mot('therapies?|therapeute|psychiatre|psychologue'), mot('symptomes?'), mot('vih|sida|seropositif|seropositive'), mot('diabete|diabetique'), mot('cancer|hypertension|paludisme'),
  mot('sante mentale|dossier medical|traitement medical|allergies?|allergique'), mot('diagnostiquee?s?')];
const DIAGNOSTIC = mot('diagnostics?');
const DIAGNOSTIC_TECHNIQUE = /diagnostics? (?:\S{1,40} ){0,3}?(?:site|pc|ordinateur|code|appli|application|reseau|securite|technique|serveur|wordpress|drupal|projet|machine|disque|base)/;

// Argent : seulement l'argent de quelqu'un (« mon salaire », « nos dettes »), un relevé ou un solde de compte,
// un IBAN ou une carte masqués. « dette technique », « revenus d'un SaaS », « salaire moyen » ne comptent pas.
const ARGENT = [mot('(?:mon|ma|mes|notre|nos) (?:salaires?|revenus?|dettes?|prets?|credits?|comptes? bancaires?|comptes? en banque)'),
  mot('soldes? (?:de|du) (?:mon |ma |ton |ta |notre )?compte'), mot('releves? (?:bancaires?|de compte)'), /\[(?:iban masque|carte masquee)\]/];

// Un long numéro (plus de 13 chiffres) près de « compte », « RIB », « IBAN » ou « carte » : c'est un numéro bancaire.
const NUMERO_BANCAIRE = /(?:compte|rib|iban|carte)\D{0,30}\d(?:[ .-]?\d){13,33}(?!\d)/;

const CONFIDENTIEL = [mot('confidentiel(?:le)?s?'), mot('ne pas diffuser|ne pas partager'), mot('strictement prive(?:e|s|es)?'), mot('top secret')];

// Les dossiers personnels réels : ton dossier personnel (os.homedir()) et les dossiers que Léo range (fichiers.racines()).
// fichiers.mjs est chargé plus tard et une seule fois (import paresseux) ; s'il plante, on s'en passe.
let racinesPerso = null, chargement = null;
export function preparer() {
  if (racinesPerso) return Promise.resolve(racinesPerso);
  if (!chargement) {
    chargement = import('./fichiers.mjs')
      .then(F => { try { racinesPerso = F.racines().map(r => String(r?.chemin || '')).filter(x => x.length >= 4); } catch { racinesPerso = []; } return racinesPerso; })
      .catch(() => { racinesPerso = []; return racinesPerso; });
  }
  return chargement;
}
const normChemin = s => String(s || '').toLowerCase().replace(/\\/g, '/').replace(/\/+$/, '');
// Le texte contient-il un de ces dossiers, en entier (« /home/jean », pas « /home/jeanne ») ?
function contientDossier(c, dossiers) {
  for (const d of dossiers) for (let i = c.indexOf(d); i !== -1; i = c.indexOf(d, i + 1)) if (!/^(?:[\p{L}\p{N}_-]|\.[\p{L}\p{N}_])/u.test(c.slice(i + d.length, i + d.length + 2))) return true;
  return false;
}
function dossiersPerso() {
  const l = [];
  try { const h = homedir(); if (h && normChemin(h).length >= 4) l.push(h); } catch { /* pas de dossier personnel connu */ }
  if (racinesPerso === null) preparer(); // prêt pour la prochaine fois
  return [...new Set([...l, ...(racinesPerso || [])].map(normChemin).filter(x => x.length >= 4))];
}

// Les mots du nom de l'utilisateur (3 lettres ou plus), sans accents.
function motsDuNom() {
  let nom = '';
  try { nom = config().profil?.nom || ''; } catch { /* pas de configuration : pas de nom */ }
  return [...new Set(plat(nom).split(/[^\p{L}\p{N}]+/u).filter(x => x.length >= 3))];
}
const echapper = s => s.replace(/[.*+?^${}()|[\]\\]/g, '\\$&');

// Lecture par morceaux d'environ 5 000 caractères qui se chevauchent (~200) : le temps reste proportionnel
// à la longueur du texte. Les coupures tombent sur une espace quand c'est possible (pas au milieu d'un numéro).
const MORCEAU = 5000, CHEVAUCHE = 200;
function morceaux(t) {
  if (t.length <= MORCEAU) return [t];
  const l = [];
  for (let debut = 0; ;) {
    let fin = Math.min(t.length, debut + MORCEAU);
    if (fin < t.length) { const esp = t.lastIndexOf(' ', fin); if (esp > debut + MORCEAU - CHEVAUCHE) fin = esp; }
    l.push(t.slice(debut, fin));
    if (fin >= t.length) return l;
    let suivant = fin - CHEVAUCHE;
    const esp = t.indexOf(' ', suivant);
    if (esp !== -1 && esp < fin) suivant = esp + 1;
    debut = suivant;
  }
}

// Ce que l'on cherche dans UN morceau (déjà aux espaces simples).
function chercher(brut, trouve, nom, dossiers) {
  // Les cartes bancaires et IBAN collés sont d'abord masqués : ils comptent comme « argent », pas comme téléphone.
  let t = brut;
  try { t = masquerSecrets(brut); } catch { /* masquage impossible : on garde le texte */ }
  const p = plat(t);
  if (EMAIL.test(t) || EMAIL_DEGUISE.some(re => re.test(t))) trouve.add('email');
  if (telephone(t)) trouve.add('telephone');
  if (ADRESSE.some(re => re.test(p)) || QUARTIER.test(t)) trouve.add('adresse');
  if (CHEMIN.some(re => re.test(t))) trouve.add('chemin');
  else if (dossiers.length && contientDossier(normChemin(t), dossiers)) trouve.add('chemin');
  if (IDENTITE.some(re => re.test(p)) || NE_AVEC_ACCENT.test(t) || dateDeNaissance(p)) trouve.add('identite');
  if (SANTE.some(re => re.test(p)) || (DIAGNOSTIC.test(p) && !DIAGNOSTIC_TECHNIQUE.test(p))) trouve.add('sante');
  if (ARGENT.some(re => re.test(p)) || NUMERO_BANCAIRE.test(p)) trouve.add('argent');
  if (nom.length && nom.some(re => re.test(p))) trouve.add('nom');
  if (CONFIDENTIEL.some(re => re.test(p))) trouve.add('confidentiel');
}

// Renvoie la liste unique des types trouvés : [{ id, nom }]. Jamais le texte lui-même.
export function detecter(texte) {
  // Les suites d'espaces (retours à la ligne compris) deviennent une seule espace.
  const t = String(texte || '').replace(/\s+/g, ' ');
  if (!t.trim()) return [];
  const trouve = new Set();
  const nom = motsDuNom().map(n => mot(echapper(n))), dossiers = dossiersPerso();
  for (const m of morceaux(t)) chercher(m, trouve, nom, dossiers);
  return Object.keys(LIBELLES).filter(id => trouve.has(id)).map(id => ({ id, nom: LIBELLES[id] }));
}

// « un e-mail, un numéro de téléphone et ton nom » (accepte des ids ou des objets { id, nom }).
export function resume(liste) {
  const noms = (liste || []).map(x => typeof x === 'string' ? LIBELLES[x] || x : x?.nom || LIBELLES[x?.id] || '').filter(Boolean);
  if (noms.length <= 1) return noms[0] || '';
  return `${noms.slice(0, -1).join(', ')} et ${noms[noms.length - 1]}`;
}
