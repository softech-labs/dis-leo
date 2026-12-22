// Les skills de Léo : des savoir-faire écrits (SKILL.md) qu'il relit avant une tâche.
//  - 12 skills de base livrées avec Léo et installées d'office (gestion de projet, rangement pro, rédaction…) ;
//  - un catalogue de skills officielles à ajouter en un clic (Remotion, Anthropic…), recommandées selon ton travail ;
//  - un ordre de priorité : celles que tu épingles, puis celles qui servent le plus.
import { existsSync, readdirSync, cpSync, mkdirSync, rmSync, statSync } from 'node:fs';
import { join, basename } from 'node:path';
import { tmpdir } from 'node:os';
import { fileURLToPath } from 'node:url';
import { lireJson, ecrireJson, config } from './store.mjs';
import { skills as installees, dossierSkills, examinerSkill, lireSkill } from './modules/atelier.mjs';
import * as travaux from './travaux.mjs';

const BASE = fileURLToPath(new URL('../skills', import.meta.url));
export const DE_BASE = () => existsSync(BASE) ? readdirSync(BASE).filter(n => existsSync(join(BASE, n, 'SKILL.md'))) : [];

// Copie les skills de base qui manquent (ou plus récentes que la copie installée).
export function installerBase() {
  mkdirSync(dossierSkills(), { recursive: true });
  const faites = [];
  for (const n of DE_BASE()) {
    const src = join(BASE, n), dst = join(dossierSkills(), n);
    const neuve = !existsSync(join(dst, 'SKILL.md')) || statSync(join(src, 'SKILL.md')).mtimeMs > statSync(join(dst, 'SKILL.md')).mtimeMs;
    if (neuve && !(lireJson('skills-reglages.json', {}).retirees || []).includes(n)) { cpSync(src, dst, { recursive: true }); faites.push(n); }
  }
  return faites;
}

// Catalogue : des skills publiques, à ajouter selon ton travail. `metiers` relie au profil.
export const CATALOGUE = [
  { nom: 'remotion-best-practices', depot: 'https://github.com/remotion-dev/skills', chemin: 'skills/remotion-best-practices', editeur: 'Remotion (officiel)', resume: 'Le savoir-faire Remotion : animations, titres, transitions, rendu vidéo.', metiers: ['video', 'contenu', 'marketing'] },
  { nom: 'remotion-captions', depot: 'https://github.com/remotion-dev/skills', chemin: 'skills/remotion-captions', editeur: 'Remotion (officiel)', resume: 'Sous-titres mot à mot, transcription.', metiers: ['video', 'contenu'] },
  { nom: 'remotion-multimedia', depot: 'https://github.com/remotion-dev/skills', chemin: 'skills/remotion-multimedia', editeur: 'Remotion (officiel)', resume: 'Couper, recadrer, accélérer, lire les infos d’une vidéo.', metiers: ['video'] },
  { nom: 'remotion-create', depot: 'https://github.com/remotion-dev/skills', chemin: 'skills/remotion-create', editeur: 'Remotion (officiel)', resume: 'Créer un projet vidéo à partir de zéro (pub, intro, présentation).', metiers: ['video', 'marketing'] },
  { nom: 'docx', depot: 'https://github.com/anthropics/skills', chemin: 'skills/docx', editeur: 'Anthropic (officiel)', resume: 'Créer et modifier des documents Word propres.', metiers: ['bureau', 'admin', 'etudes', 'dev'] },
  { nom: 'xlsx', depot: 'https://github.com/anthropics/skills', chemin: 'skills/xlsx', editeur: 'Anthropic (officiel)', resume: 'Tableurs Excel avec formules, tableaux et graphiques.', metiers: ['bureau', 'finance', 'admin'] },
  { nom: 'pptx', depot: 'https://github.com/anthropics/skills', chemin: 'skills/pptx', editeur: 'Anthropic (officiel)', resume: 'Présentations PowerPoint soignées.', metiers: ['bureau', 'marketing', 'etudes'] },
  { nom: 'pdf', depot: 'https://github.com/anthropics/skills', chemin: 'skills/pdf', editeur: 'Anthropic (officiel)', resume: 'Lire, remplir, fusionner, découper des PDF.', metiers: ['bureau', 'admin', 'etudes'] },
  { nom: 'frontend-design', depot: 'https://github.com/anthropics/skills', chemin: 'skills/frontend-design', editeur: 'Anthropic (officiel)', resume: 'Interfaces web belles et originales, pas « faites par une IA ».', metiers: ['dev', 'design'] },
  { nom: 'webapp-testing', depot: 'https://github.com/anthropics/skills', chemin: 'skills/webapp-testing', editeur: 'Anthropic (officiel)', resume: 'Tester une application web dans un vrai navigateur.', metiers: ['dev'] },
  { nom: 'mcp-builder', depot: 'https://github.com/anthropics/skills', chemin: 'skills/mcp-builder', editeur: 'Anthropic (officiel)', resume: 'Créer un connecteur MCP pour brancher un nouveau service.', metiers: ['dev'] },
  { nom: 'skill-creator', depot: 'https://github.com/anthropics/skills', chemin: 'skills/skill-creator', editeur: 'Anthropic (officiel)', resume: 'Écrire tes propres skills, les tester et les améliorer.', metiers: ['dev', 'tous'] },
  { nom: 'brand-guidelines', depot: 'https://github.com/anthropics/skills', chemin: 'skills/brand-guidelines', editeur: 'Anthropic (officiel)', resume: 'Appliquer une charte de marque (couleurs, polices, ton).', metiers: ['marketing', 'design'] },
  { nom: 'doc-coauthoring', depot: 'https://github.com/anthropics/skills', chemin: 'skills/doc-coauthoring', editeur: 'Anthropic (officiel)', resume: 'Écrire un long document à deux, section par section.', metiers: ['bureau', 'etudes'] },
];

const reglages = () => lireJson('skills-reglages.json', { epinglees: [], retirees: [] });
const usages = () => lireJson('skills-usages.json', {});
export function noterUsage(nom) { const u = usages(); u[nom] = { fois: (u[nom]?.fois || 0) + 1, derniere: new Date().toISOString() }; ecrireJson('skills-usages.json', u); }
export function epingler(nom, oui = true) { const r = reglages(); r.epinglees = r.epinglees.filter(x => x !== nom); if (oui) r.epinglees.unshift(nom); ecrireJson('skills-reglages.json', r); return r; }
export function retirer(nom) {
  if (!/^[a-z0-9][a-z0-9-]{0,63}$/.test(nom)) throw new Error('Nom invalide.');
  const d = join(dossierSkills(), nom); if (!existsSync(d)) throw new Error('Skill introuvable.');
  rmSync(d, { recursive: true, force: true });
  const r = reglages(); r.retirees = [...new Set([...(r.retirees || []), nom])]; r.epinglees = r.epinglees.filter(x => x !== nom); ecrireJson('skills-reglages.json', r);
}

// Tout pour l'écran Paramètres : installées par priorité, recommandées selon ton travail, recherche.
export function vue(q = '') {
  const r = reglages(), u = usages(), metiers = config().profil?.metiers || [];
  const k = String(q).toLowerCase().normalize('NFD').replace(/[̀-ͯ]/g, '').trim();
  const ok = s => !k || (s.nom + ' ' + (s.description || s.resume || '')).toLowerCase().normalize('NFD').replace(/[̀-ͯ]/g, '').includes(k);
  const base = new Set(DE_BASE());
  const inst = installees().map(s => ({ nom: s.nom, description: s.description, base: base.has(s.nom), epinglee: r.epinglees.includes(s.nom), fois: u[s.nom]?.fois || 0, derniere: u[s.nom]?.derniere || null, source: base.has(s.nom) ? 'Livrée avec Léo' : CATALOGUE.find(c => c.nom === s.nom)?.editeur || 'Ajoutée par toi' }))
    .sort((a, b) => (b.epinglee - a.epinglee) || (a.epinglee && b.epinglee ? r.epinglees.indexOf(a.nom) - r.epinglees.indexOf(b.nom) : 0) || b.fois - a.fois || (b.base - a.base) || a.nom.localeCompare(b.nom))
    .map((s, i) => ({ ...s, rang: i + 1 }));
  const noms = new Set(inst.map(s => s.nom));
  const reco = CATALOGUE.filter(c => !noms.has(c.nom)).map(c => ({ ...c, pourToi: c.metiers.some(m => metiers.includes(m) || m === 'tous') }))
    .sort((a, b) => b.pourToi - a.pourToi);
  return { installees: inst.filter(ok), aAjouter: reco.filter(ok), total: inst.length };
}

// Ajouter des skills depuis GitHub (catalogue ou adresse collée) ou un dossier : banc d'essai d'abord.
export function installer(cible, { noms } = {}) {
  const c = String(cible || '').trim();
  const t = travaux.creer('Ajout de skills', { type: 'skills', etapes: ['Je récupère la skill', 'Je la passe au banc d’essai', 'Je l’installe chez moi'], indice: 0 });
  (async () => {
    try {
      let racine;
      if (/^https:\/\/github\.com\/[\w.-]+\/[\w.-]+/i.test(c)) {
        const depot = c.match(/^https:\/\/github\.com\/[\w.-]+\/[\w.-]+/i)[0].replace(/\.git$/, '');
        const sous = c.slice(depot.length).replace(/^\/tree\/[^/]+\/?/, '').replace(/^\/+|\/+$/g, '');
        const dest = join(tmpdir(), 'leo-skills-' + Date.now());
        travaux.etape(t, 'Je télécharge ' + depot.replace('https://github.com/', '') + '…', 15);
        await travaux.commande(t, 'git', ['clone', '--depth', '1', depot, dest]);
        racine = sous ? join(dest, sous) : dest;
      } else if (existsSync(c)) racine = c;
      else throw new Error('Donne une adresse GitHub (https://github.com/…) ou le chemin d’un dossier.');
      // Une skill seule, ou un dossier qui en contient plusieurs (skills/…)
      const candidats = existsSync(join(racine, 'SKILL.md')) ? [racine] : [racine, join(racine, 'skills')].filter(existsSync).flatMap(d => readdirSync(d).map(n => join(d, n)).filter(p => existsSync(join(p, 'SKILL.md'))));
      const choisis = noms?.length ? candidats.filter(p => noms.includes(basename(p))) : candidats;
      if (!choisis.length) throw new Error('Aucune skill (fichier SKILL.md) trouvée ici.');
      t.indice = 1; travaux.etape(t, `Banc d’essai de ${choisis.length} skill(s)…`, 55);
      const ok = [], refus = [];
      for (const p of choisis) {
        const r = examinerSkill(p); const nom = r.nom || basename(p);
        if (!r.verdict.utilisable || !/^[a-z0-9][a-z0-9-]{0,63}$/.test(nom)) { refus.push(`${nom} (${r.verdict.note}/100)`); continue; }
        mkdirSync(dossierSkills(), { recursive: true });
        cpSync(p, join(dossierSkills(), nom), { recursive: true, filter: s => !/node_modules|[\\/]\.git([\\/]|$)/.test(s) });
        ok.push(`${nom} (${r.verdict.note}/100)`);
        const rg = reglages(); rg.retirees = (rg.retirees || []).filter(x => x !== nom); ecrireJson('skills-reglages.json', rg);
      }
      t.indice = 2;
      travaux.finir(t, ok.length > 0, ok.length ? `Ajoutée(s) : ${ok.join(', ')}.${refus.length ? ` Refusée(s) au banc d’essai : ${refus.join(', ')}.` : ''}` : `Refusée(s) au banc d’essai : ${refus.join(', ')}.`);
    } catch (e) { travaux.finir(t, false, e.message); }
  })();
  return t;
}
export function installerDuCatalogue(noms) {
  const l = CATALOGUE.filter(c => noms.includes(c.nom)); if (!l.length) throw new Error('Skill inconnue du catalogue.');
  const t = installer(l[0].depot, { noms: l.filter(x => x.depot === l[0].depot).map(x => x.chemin.split('/').pop()) });
  return t;
}
export function contenu(nom) { const s = installees().find(x => x.nom === nom); if (!s) throw new Error('Skill introuvable.'); return lireSkill(s.dossier).brut; }
