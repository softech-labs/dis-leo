// Nettoyage des anciens secrets : avant la séance 7, Léo gardait en clair dans son dossier de données
// les mots de passe, codes, numéros de carte et IBAN tapés dans la discussion.
// Cette commande les cache dans les anciens fichiers, avec masquerSecrets (le même filtre qu'à l'entrée).
// Elle ne supprime jamais rien : chaque fichier modifié est d'abord copié dans un dossier de sauvegarde.
import { readFileSync, writeFileSync, renameSync, readdirSync, statSync, mkdirSync, copyFileSync, existsSync } from 'node:fs';
import { join, dirname } from 'node:path';
import { dossier as dossierLeo } from './store.mjs';
import { masquerSecrets } from './memoire.mjs';

// Fichiers à NE PAS toucher : ils doivent garder leurs clés ou jetons pour que Léo marche.
export const FICHIERS_SAUTES = new Set([
  'cles.json',          // clés des IA (Groq, NVIDIA, Claude…)
  'mcp.json',           // serveurs MCP branchés et leurs clés
  'config.json',        // réglages et profil
  'serveurs-leo.json',  // clés de la porte MCP de Léo
  'extension.json',     // jetons de l'extension de navigateur (src/extension.mjs)
  'gmail.json',         // jeton de connexion Gmail
  'courriel.json',      // mot de passe d'application de la boîte mail (IMAP)
]);
// Sous-dossiers où Léo range des discussions et des documents (en plus des .json du dossier principal).
export const SOUS_DOSSIERS = ['sessions', 'artefacts'];
// Dossiers de sauvegarde déjà créés par cette commande : jamais touchés.
export const PREFIXE_SAUVEGARDE = 'sauvegarde-avant-nettoyage-';

// Applique le masque à chaque chaîne (pas aux clés d'objet). Renvoie { valeur, n } (n = chaînes modifiées).
function masquerTout(v) {
  if (typeof v === 'string') { const m = masquerSecrets(v); return { valeur: m, n: m !== v ? 1 : 0 }; }
  if (Array.isArray(v)) { let n = 0; const valeur = v.map(x => { const r = masquerTout(x); n += r.n; return r.valeur; }); return { valeur, n }; }
  if (v && typeof v === 'object') {
    let n = 0; const valeur = {};
    for (const [k, x] of Object.entries(v)) { const r = masquerTout(x); n += r.n; valeur[k] = r.valeur; }
    return { valeur, n };
  }
  return { valeur: v, n: 0 };
}

// Garde la même mise en forme que le fichier d'origine (compact, 1 ou 2 espaces…).
function retrait(texte) {
  if (!texte.includes('\n')) return 0;
  const m = /\n([ \t]+)\S/.exec(texte);
  return m ? (m[1].startsWith('\t') ? '\t' : m[1].length) : 2;
}

// Liste les .json à examiner (chemins relatifs au dossier de données).
function fichiersAExaminer(d) {
  const liste = [];
  const estDossier = p => { try { return statSync(p).isDirectory(); } catch { return false; } };
  const parcourir = (rel, profondeur) => {
    let noms = []; try { noms = readdirSync(join(d, rel)); } catch { return; }
    for (const nom of noms.sort()) {
      const r = rel ? join(rel, nom) : nom, p = join(d, r);
      if (nom.startsWith(PREFIXE_SAUVEGARDE)) continue;
      if (estDossier(p)) { if (profondeur > 0 || SOUS_DOSSIERS.includes(nom)) parcourir(r, profondeur + 1); continue; }
      if (!nom.endsWith('.json')) continue;
      if (profondeur === 0 && FICHIERS_SAUTES.has(nom)) continue;
      liste.push(r);
    }
  };
  parcourir('', 0);
  return liste;
}

const deux = n => String(n).padStart(2, '0');
const horodatage = t => `${t.getFullYear()}-${deux(t.getMonth() + 1)}-${deux(t.getDate())}-${deux(t.getHours())}${deux(t.getMinutes())}`;
function nomSauvegarde(d, t) {
  const base = PREFIXE_SAUVEGARDE + horodatage(t);
  let nom = base; for (let i = 2; existsSync(join(d, nom)); i++) nom = `${base}-${i}`;
  return join(d, nom);
}

// Aperçu (appliquer=false) : n'écrit rien. Appliquer : sauvegarde d'abord, puis écrit la version nettoyée.
// Renvoie { fichiers: [{ fichier, nbChainesModifiees }], illisibles: [fichier], erreurs: [{ fichier, erreur }], sauvegarde }.
export function nettoyerSecrets({ dossier = dossierLeo(), appliquer = false, maintenant = new Date() } = {}) {
  const fichiers = [], illisibles = [], erreurs = [];
  let sauvegarde = null;
  for (const rel of fichiersAExaminer(dossier)) {
    const chemin = join(dossier, rel);
    let texte, donnees;
    try { texte = readFileSync(chemin, 'utf8'); donnees = JSON.parse(texte); } catch { illisibles.push(rel); continue; }
    const { valeur, n } = masquerTout(donnees);
    if (!n) continue;
    if (!appliquer) { fichiers.push({ fichier: rel, nbChainesModifiees: n }); continue; }
    // 1) Copie de l'original. Si elle échoue, on n'écrit pas ce fichier.
    try {
      sauvegarde ??= nomSauvegarde(dossier, maintenant);
      const copie = join(sauvegarde, rel);
      mkdirSync(dirname(copie), { recursive: true });
      copyFileSync(chemin, copie);
      if (readFileSync(copie, 'utf8') !== texte) throw new Error('copie incomplète');
    } catch (e) { erreurs.push({ fichier: rel, erreur: 'sauvegarde impossible : ' + (e.code || e.message) }); continue; }
    // 2) Écriture atomique de la version nettoyée.
    try {
      const tmp = chemin + '.tmp';
      writeFileSync(tmp, JSON.stringify(valeur, null, retrait(texte)));
      renameSync(tmp, chemin);
      fichiers.push({ fichier: rel, nbChainesModifiees: n });
    } catch (e) { erreurs.push({ fichier: rel, erreur: 'écriture impossible : ' + (e.code || e.message) }); }
  }
  return { fichiers, illisibles, erreurs, sauvegarde };
}
