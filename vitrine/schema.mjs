// Séance 20 : le format du résumé public de la vitrine (le PC l'écrit, le service Cloudflare le vérifie).
// Ce fichier est partagé : src/vitrine.mjs (sur le PC) et vitrine/worker.mjs (chez Cloudflare) l'importent.
// Règle d'or : AUCUN texte libre. Chaque valeur vient d'une liste fermée écrite ici, dans le code public.
// Un nom d'agent, un titre de mission, un chemin, un client ou une clé ne peuvent donc jamais passer.

export const VERSION = 1;

// Les services du bureau (les 8 de src/agents.mjs + « conseil » pour les cerveaux IA).
export const SERVICES_PUBLICS = Object.freeze(['direction', 'commercial', 'dev', 'recherche', 'com', 'admin', 'qualite', 'juridique', 'conseil']);

// Ce qu'un poste peut être en train de faire.
export const ETATS = Object.freeze(['repos', 'travail', 'reunion']);

// Les seuls noms de postes qui peuvent sortir du PC. Tout autre nom devient POSTE_GENERIQUE.
// Deviennent aussi POSTE_GENERIQUE, même si leur poste est dans la liste : un agent créé par toi, et un
// sous-agent d'un de tes projets (seuls les sous-agents du dépôt Dis Léo, liste figée dans src/vitrine.mjs,
// gardent leur poste). Un test vérifie que les postes de Dis Léo sont tous ici.
export const POSTE_GENERIQUE = 'Agent sur mesure';
export const POSTES_PUBLICS = Object.freeze([
  POSTE_GENERIQUE, 'Agent', 'Conseiller IA', 'Conseillère IA',
  // Postes du catalogue (src/agents.mjs, POSTES)
  'Documentaliste', 'Analyste web', 'Analyste web (open source)', 'Archiviste documentaire', 'Enquêteur', 'Assistant polyvalent',
  'Coursier et archiviste', 'Comptable', 'Technicien informatique', 'Responsable des automatisations', 'Assistante de direction',
  'Opérateur PC', 'Opérateur PC (open source)', 'Monteuse vidéo', 'Voix off', 'Présentateur vidéo', 'Graphiste présentations',
  'Commerciale (prospection)', 'Chargé de prospects', 'Analyste commercial', 'Responsable ventes',
  'Développeuse senior', 'Développeur', 'Développeuse', 'Développeur (binôme)', 'Développeur (open source)', 'Développeur autonome',
  'Intégrateur web', 'Architecte d’équipes', 'Navigateur web', 'Juriste', 'Testeuse qualité', 'Entraîneur', 'Responsable sécurité', 'Testeur web',
  // Postes des sous-agents du dépôt (.claude/agents/*.md, champ « poste »)
  'Architecte logiciel', 'Avis extérieur (GPT)', 'Chef de projet', 'Développeuse interface', 'Développeur moteur (Node.js)',
  'Rédacteur de la documentation', 'Éclaireur du code', 'Relecteur de code',
]);

// Limites : de quoi garder le résumé petit (et le quota gratuit de Cloudflare tranquille).
// 9 services × 30 postes aux noms les plus longs font environ 16 Ko : 20 Ko laisse de la marge.
export const MAX_POSTES_PAR_SERVICE = 30;
export const MAX_OCTETS = 20 * 1024;
// Combien de temps etat.json est gardé (visiteur et cache de Cloudflare) : la page le relit à ce rythme.
// Rangé ici pour que vitrine/worker.mjs et vitrine/page.mjs partagent la même valeur.
export const DUREE_CACHE_S = 20;

const SERVICES_OK = new Set(SERVICES_PUBLICS);
const ETATS_OK = new Set(ETATS);
const POSTES_OK = new Set(POSTES_PUBLICS);
const estObjet = o => !!o && typeof o === 'object' && !Array.isArray(o) && Object.getPrototypeOf(o) === Object.prototype;
const clesExactes = (o, cles) => estObjet(o) && Object.keys(o).length === cles.length && cles.every(k => Object.hasOwn(o, k));

// Ramène un nom de poste à la liste fermée.
export const postePublic = p => (typeof p === 'string' && POSTES_OK.has(p) ? p : POSTE_GENERIQUE);

// Vérifie un résumé reçu. Renvoie { ok: true, resume } (copie propre) ou { ok: false, raison }.
// Forme exacte : { v: 1, leo: état, services: [{ id, postes: [{ poste, etat }] }] } — rien d'autre.
export function valider(r) {
  if (!clesExactes(r, ['v', 'leo', 'services'])) return { ok: false, raison: 'champs inattendus' };
  if (r.v !== VERSION) return { ok: false, raison: 'version' };
  if (!ETATS_OK.has(r.leo)) return { ok: false, raison: 'état de Léo' };
  if (!Array.isArray(r.services) || r.services.length > SERVICES_PUBLICS.length) return { ok: false, raison: 'services' };
  const vus = new Set(), services = [];
  for (const s of r.services) {
    if (!clesExactes(s, ['id', 'postes']) || !SERVICES_OK.has(s.id) || vus.has(s.id)) return { ok: false, raison: 'service' };
    vus.add(s.id);
    if (!Array.isArray(s.postes) || s.postes.length > MAX_POSTES_PAR_SERVICE) return { ok: false, raison: 'postes' };
    const postes = [];
    for (const p of s.postes) {
      if (!clesExactes(p, ['poste', 'etat']) || !POSTES_OK.has(p.poste) || !ETATS_OK.has(p.etat)) return { ok: false, raison: 'poste' };
      postes.push({ poste: p.poste, etat: p.etat });
    }
    services.push({ id: s.id, postes });
  }
  return { ok: true, resume: { v: VERSION, leo: r.leo, services } };
}
