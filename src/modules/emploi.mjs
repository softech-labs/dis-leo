// Module Emploi : cherche des offres, les note selon TON profil (règles, 0 jeton),
// puis, si tu dis oui, prépare la lettre de motivation. Tu postules toi-même via le lien.
import { writeFileSync, mkdirSync } from 'node:fs';
import { join } from 'node:path';
import { config, dossier } from '../store.mjs';
import { requete } from '../reseau.mjs';
import { rediger } from '../ia.mjs';

export const besoinReseau = true;

const sansHtml = s => String(s || '').replace(/<[^>]+>/g, ' ').replace(/&[a-z#0-9]+;/gi, ' ').replace(/\s+/g, ' ').trim();
const norm = s => sansHtml(s).toLowerCase().normalize('NFD').replace(/[̀-ͯ]/g, '');

// Sources gratuites, sans clé. Chaque adaptateur renvoie des offres au même format.
export const SOURCES = {
  remotive: async (motCle, { lot, delaiMs }) => {
    const r = await requete(`https://remotive.com/api/remote-jobs?search=${encodeURIComponent(motCle)}&limit=${lot}`, {}, { delaiMs });
    return ((await r.json()).jobs || []).map(j => ({
      id: 'remotive:' + j.id, titre: j.title, entreprise: j.company_name, lieu: j.candidate_required_location || 'Remote',
      url: j.url, tags: j.tags || [], texte: j.description, date: j.publication_date,
    }));
  },
  arbeitnow: async (_motCle, { lot, delaiMs }) => {
    const r = await requete('https://www.arbeitnow.com/api/job-board-api', {}, { delaiMs });
    return ((await r.json()).data || []).slice(0, lot).map(j => ({
      id: 'arbeitnow:' + j.slug, titre: j.title, entreprise: j.company_name, lieu: j.remote ? 'Remote' : j.location,
      url: j.url, tags: j.tags || [], texte: j.description, date: new Date(j.created_at * 1000).toISOString(),
    }));
  },
};

export function noter(offre, profil) {
  const titre = norm(offre.titre), tout = norm([offre.titre, offre.tags.join(' '), offre.texte].join(' '));
  if (profil.exclure.some(x => tout.includes(norm(x)))) return { score: 0, raisons: [] };
  const raisons = [];
  let score = 0;
  for (const c of profil.competences) {
    const k = norm(c);
    if (titre.includes(k)) { score += 3; raisons.push(c); }
    else if (tout.includes(k)) { score += 1; raisons.push(c); }
  }
  return { score, raisons };
}

export async function preparer({ reglages, motCle, sources = Object.keys(SOURCES) }) {
  const { profil } = config();
  if (!profil.competences.length) throw new Error('Ajoute tes compétences dans config.json (profil.competences).');
  const recherche = motCle || profil.competences[0];
  const offres = [];
  for (const s of sources) {
    try { offres.push(...await SOURCES[s](recherche, reglages)); } catch { /* une source en panne n'arrête pas les autres */ }
  }
  return offres
    .map(o => ({ o, ...noter(o, profil) }))
    .filter(x => x.score >= 3)
    .sort((a, b) => b.score - a.score)
    .slice(0, 15)
    .map(({ o, score, raisons }) => ({
      cle: 'offre:' + o.id,
      titre: `${o.titre} — ${o.entreprise}`,
      resume: `${o.lieu}. Correspond à : ${raisons.join(', ')}. Préparer la lettre ?`,
      details: [o.url],
      score,
      besoinReseau: false,
      donnees: { offre: { ...o, texte: sansHtml(o.texte).slice(0, 1500) }, raisons },
    }));
}

// Le poste (ou, s'il est inconnu, ton profil) parle-t-il de développement ? Sinon la lettre reste neutre (séance 25).
const DEV = /d[ée]velopp|\bdev\b|logiciel|informati|programm|full[- ]?stack|front[- ]?end|back[- ]?end|\bweb\b|mobile|devops|react|java|python|node|spring/i;
export function posteDev(profil = {}, titre = '') {
  if (titre && !/^\[/.test(titre)) return DEV.test(titre);
  const p = [...(profil.metiers || []), ...(profil.competences || []), profil.experience || ''].join(' ');
  return DEV.test(p);
}

export function lettreGabarit(profil, offre, raisons = []) {
  const atouts = raisons.slice(0, 4).join(', ');
  const metier = posteDev(profil, offre.titre)
    ? 'Je conçois, développe et mets en production des applications de bout en bout.'
    : 'Je m’investis avec sérieux et rigueur dans chaque mission, et j’apprends vite ce qu’il faut pour bien faire.';
  return [
    `Objet : candidature au poste de ${offre.titre}`,
    '',
    'Madame, Monsieur,',
    '',
    `Votre offre de ${offre.titre} chez ${offre.entreprise} a retenu mon attention : elle correspond à ce que je fais au quotidien${atouts ? ` (${atouts})` : ''}.`,
    '',
    `${metier} ${profil.experience || ''}`.trim(),
    '',
    `J'aimerais beaucoup échanger avec vous sur la façon dont je peux contribuer à ${offre.entreprise}.`,
    '',
    'Bien cordialement,',
    profil.nom || '[Ton nom]',
  ].join('\n');
}

export async function agir(carte, { reglages } = {}) {
  const { profil } = config();
  const { offre, raisons } = carte.donnees;
  const base = lettreGabarit(profil, offre, raisons);
  // IA seulement si elle est configurée ET que la connexion le permet ; sinon, gabarit (0 jeton).
  const lettre = reglages?.iaDistante === false && config().ia.fournisseur === 'workers-ai' ? base
    : await rediger(`Améliore cette lettre en gardant les faits, en français, 180 mots max :\n\n${base}\n\nOffre :\n${offre.texte}`, { repli: base, prive: true });
  const dir = join(dossier(), 'lettres');
  mkdirSync(dir, { recursive: true });
  const fichier = join(dir, `${offre.entreprise}-${offre.titre}`.replace(/[^\w-]+/g, '-').slice(0, 80) + '.md');
  writeFileSync(fichier, lettre + `\n\n---\nPostuler : ${offre.url}\n`);
  return { message: 'Lettre prête. Relis-la puis postule via le lien.', fichier, lien: offre.url };
}
