// Données personnelles : Léo repère, SANS IA, si un texte contient quelque chose de personnel
// (e-mail, téléphone, adresse, chemin de ton PC, pièce d'identité, santé, argent, ton nom, texte confidentiel).
// But : rien de personnel ne part vers un service en ligne sans ton oui (séance 16).
// Règle : ce module ne renvoie JAMAIS le texte trouvé, seulement le TYPE de donnée (« un e-mail »…).
import { config } from './store.mjs';
import { masquerSecrets } from './memoire.mjs';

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

const EMAIL = /[\w.+-]+@[\w-]+(?:\.[\w-]+)*\.[a-z]{2,}/i;

// Téléphone : une suite de chiffres (séparés par un espace, un point ou un tiret) d'au moins 9 chiffres.
// Une année (4 chiffres) n'y arrive jamais ; un montant suivi d'une monnaie (« 125 000 000 FCFA ») ne compte pas.
const MONNAIE = /^\s*(?:fcfa|f\s?cfa|cfa|xaf|xof|eur|euros?|usd|dollars?|€|\$|f(?![\p{L}]))/iu;
function telephone(t) {
  const re = /\+?\d(?:[ .-]?\d)*/g;
  let m;
  while ((m = re.exec(t))) {
    const chiffres = m[0].replace(/\D/g, '').length;
    if (chiffres < 9) continue;
    const avant = t.slice(Math.max(0, m.index - 6), m.index), apres = t.slice(m.index + m[0].length);
    if (/[\d,]$/.test(avant)) continue; // morceau d'un plus grand nombre (décimales…)
    if (MONNAIE.test(apres) || /(?:fcfa|€|\$|xaf)\s*$/i.test(avant)) continue; // c'est un montant
    return true;
  }
  return false;
}

// Adresse : « 12 rue … », « 3 bis avenue … », « BP 1234 », « boîte postale ».
const ADRESSE = [
  mot('\\d{1,4}\\s*(?:bis|ter)?,?\\s+(?:rue|avenue|av\\.|boulevard|bd|chemin|impasse|allee)'),
  mot("\\d{1,4}\\s*(?:bis|ter)?,?\\s+place\\s+(?:de|du|des|d'|d’|la|le)"),
  mot('bp\\s*:?\\s*\\d{2,}'),
  mot('boite postale'),
];

// Chemin de fichier : C:\Users\…, /home/<nom>, /Users/<nom>, ~/
const CHEMIN = [/\b[a-z]:\\(?:users|utilisateurs|documents and settings)\\/i, /(?:^|[\s"'(=:])\/home\/[\w.-]+/i, /(?:^|[\s"'(=:])\/Users\/[\w.-]+/, /(?:^|[\s"'(=])~[\\/]/];

// Identité (sur le texte sans accents, sauf « né le » qui a besoin de l'accent : « ne le fais pas » n'est pas une naissance).
const IDENTITE = [mot('passeports?'), mot('cni'), mot("carte (?:nationale )?d'?’?\\s?identite"), mot('dates? de naissance'), mot('securite sociale'), mot('niu'), mot('numero fiscal')];
const NE_AVEC_ACCENT = /(?<![\p{L}])née?\s+le(?![\p{L}])/iu;

// Santé. « diagnostic » seul est souvent technique (« diagnostic de mon site ») : on l'écarte dans ce cas.
const SANTE = [mot('maladies?|malade'), mot('medicaments?|medocs?'), mot('ordonnances?'), mot('enceinte|grossesse'), mot('depression|depressif|depressive'),
  mot('therapies?|therapeute|psychiatre|psychologue'), mot('symptomes?'), mot('vih|sida|seropositif|seropositive'), mot('diabete|diabetique'), mot('cancer|hypertension|paludisme'),
  mot('sante mentale|dossier medical|traitement medical|allergies?|allergique'), mot('diagnostiquee?s?')];
const DIAGNOSTIC = mot('diagnostics?');
const DIAGNOSTIC_TECHNIQUE = /diagnostics?\s+(?:\S+\s+){0,3}?(?:site|pc|ordinateur|code|appli|application|reseau|securite|technique|serveur|wordpress|drupal|projet|machine|disque|base)/;

// Argent.
const ARGENT = [mot('salaires?'), mot('revenus?'), mot('dettes?'), mot('soldes? (?:de|du) (?:mon |ma |ton |ta )?compte'), mot('releves? (?:bancaires?|de compte)'),
  mot('compte bancaire|comptes bancaires|compte en banque'), mot('prets? bancaires?|credit bancaire'), /\[(?:iban masque|carte masquee)\]/];

const CONFIDENTIEL = [mot('confidentiel(?:le)?s?'), mot('ne pas diffuser|ne pas partager'), mot('strictement prive(?:e|s|es)?'), mot('top secret')];

// Les mots du nom de l'utilisateur (3 lettres ou plus), sans accents.
function motsDuNom() {
  let nom = '';
  try { nom = config().profil?.nom || ''; } catch { /* pas de configuration : pas de nom */ }
  return [...new Set(plat(nom).split(/[^\p{L}\p{N}]+/u).filter(x => x.length >= 3))];
}
const echapper = s => s.replace(/[.*+?^${}()|[\]\\]/g, '\\$&');

// Renvoie la liste unique des types trouvés : [{ id, nom }]. Jamais le texte lui-même.
export function detecter(texte) {
  const brut = String(texte || '');
  if (!brut.trim()) return [];
  // Les cartes bancaires et IBAN collés sont d'abord masqués : ils comptent comme « argent », pas comme téléphone.
  let t = brut;
  try { t = masquerSecrets(brut); } catch { /* masquage impossible : on garde le texte */ }
  const p = plat(t);
  const trouve = new Set();
  if (EMAIL.test(t)) trouve.add('email');
  if (telephone(t)) trouve.add('telephone');
  if (ADRESSE.some(re => re.test(p))) trouve.add('adresse');
  if (CHEMIN.some(re => re.test(t))) trouve.add('chemin');
  if (IDENTITE.some(re => re.test(p)) || NE_AVEC_ACCENT.test(t)) trouve.add('identite');
  if (SANTE.some(re => re.test(p)) || (DIAGNOSTIC.test(p) && !DIAGNOSTIC_TECHNIQUE.test(p))) trouve.add('sante');
  if (ARGENT.some(re => re.test(p))) trouve.add('argent');
  const nom = motsDuNom();
  if (nom.length && nom.some(n => mot(echapper(n)).test(p))) trouve.add('nom');
  if (CONFIDENTIEL.some(re => re.test(p))) trouve.add('confidentiel');
  return Object.keys(LIBELLES).filter(id => trouve.has(id)).map(id => ({ id, nom: LIBELLES[id] }));
}

// « un e-mail, un numéro de téléphone et ton nom » (accepte des ids ou des objets { id, nom }).
export function resume(liste) {
  const noms = (liste || []).map(x => typeof x === 'string' ? LIBELLES[x] || x : x?.nom || LIBELLES[x?.id] || '').filter(Boolean);
  if (noms.length <= 1) return noms[0] || '';
  return `${noms.slice(0, -1).join(', ')} et ${noms[noms.length - 1]}`;
}
