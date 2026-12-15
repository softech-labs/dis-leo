// Le profil de l'utilisateur, appris de ses IA (Claude, ChatGPT…) et gardé uniquement sur sa machine.
// Toute IA branchée peut le lire : plus besoin de réexpliquer qui tu es (et des jetons économisés).
import { lireJson, ecrireJson } from './store.mjs';

const CHAMPS_LISTE = ['metiers', 'competences', 'outils', 'preferences', 'langues', 'objectifs'];
const ETATS = ['en cours', 'en pause', 'fini', 'idée'];

export function profil() {
  const c = lireJson('config.json', {});
  return { ...(c.profil || {}) };
}

export function estVide(p = profil()) {
  return !p.nom && !(p.metiers || []).length && !(p.projets || []).length && !p.role;
}

const propre = v => String(v || '').replace(/\s+/g, ' ').trim().slice(0, 200);

// Nom et prénom de l'utilisateur, nettoyés (un seul espace, sans saut de ligne, longueur bornée).
export const nomUtilisateur = (p = profil()) => String(p.nom || '').replace(/\s+/g, ' ').trim().slice(0, 80);
export const prenomUtilisateur = (p = profil()) => nomUtilisateur(p).split(' ')[0].slice(0, 40);
// « d’Awa », « d’Hugo », « de Paul », « de Yannick ».
export const avecDe = n => (/^[aeiouhàâéèêîôû]/i.test(n) ? 'd’' : 'de ') + n;

// Fusionne une mise à jour venue d'une IA ; renvoie l'ancien profil (pour pouvoir annuler).
export function mettreAJour(maj, source = 'une IA') {
  const brut = lireJson('config.json', {});
  const avant = { ...(brut.profil || {}) };
  const p = { ...avant };
  for (const k of ['nom', 'role', 'ville', 'resume', 'experience']) if (maj[k]) p[k] = propre(maj[k]).slice(0, k === 'resume' || k === 'experience' ? 600 : 120);
  for (const k of CHAMPS_LISTE) if (Array.isArray(maj[k])) p[k] = [...new Set([...(p[k] || []), ...maj[k].map(propre).filter(Boolean)])].slice(0, 40);
  if (Array.isArray(maj.projets)) {
    const projets = [...(p.projets || [])];
    for (const x of maj.projets) {
      if (!x?.nom) continue;
      const nom = propre(x.nom).slice(0, 80), etat = ETATS.includes(x.etat) ? x.etat : null, resume = propre(x.resume).slice(0, 300);
      const i = projets.findIndex(y => y.nom.toLowerCase() === nom.toLowerCase());
      if (i >= 0) projets[i] = { ...projets[i], ...(etat ? { etat } : {}), ...(resume ? { resume } : {}) }; // on garde le nom d'origine
      else projets.push({ nom, etat: etat || 'en cours', resume });
    }
    p.projets = projets.slice(0, 30);
  }
  p.maj = new Date().toISOString();
  p.sources = [...new Set([...(p.sources || []), source])];
  ecrireJson('config.json', { ...brut, profil: p });
  return { avant, apres: p };
}

export function restaurer(avant) {
  const brut = lireJson('config.json', {});
  ecrireJson('config.json', { ...brut, profil: avant });
}

export function texteProfil(p = profil()) {
  if (estVide(p)) return 'Profil vide : Léo ne connaît pas encore l’utilisateur.';
  const l = [];
  if (p.nom) l.push(`Nom : ${p.nom}`);
  if (p.role) l.push(`Rôle : ${p.role}`);
  if (p.ville) l.push(`Ville : ${p.ville}`);
  if (p.metiers?.length) l.push(`Métiers : ${p.metiers.join(', ')}`);
  if (p.competences?.length) l.push(`Compétences : ${p.competences.join(', ')}`);
  if (p.projets?.length) l.push('Projets :\n' + p.projets.map(x => `  • ${x.nom} (${x.etat})${x.resume ? ' — ' + x.resume : ''}`).join('\n'));
  if (p.outils?.length) l.push(`Outils utilisés : ${p.outils.join(', ')}`);
  if (p.preferences?.length) l.push(`Préférences : ${p.preferences.join(' ; ')}`);
  if (p.objectifs?.length) l.push(`Objectifs : ${p.objectifs.join(' ; ')}`);
  return l.join('\n');
}

// La phrase que l'utilisateur colle dans son IA pour se présenter à Léo.
export const PHRASE_PRESENTATION = 'Présente-moi à Léo : envoie-lui avec leo_profil_mettre_a_jour ce que tu sais de moi qui l’aidera (nom, rôle, métiers, compétences, projets en cours ou en pause, outils que j’utilise, préférences). Rien de sensible (santé, argent, papiers).';
