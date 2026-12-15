// Les projets de Léo, comme les Projets de Claude, mais branchés sur un vrai dossier de ton PC :
//  - un nom, un type, des instructions (« ce que Léo doit savoir »), un dossier structuré proprement ;
//  - Léo crée la structure pro, propose de ranger ce qui traîne (carte, oui, annulable), écrit PLAN.md et README.md ;
//  - chaque discussion ouverte dans un projet relit ses instructions, son plan et sa structure.
import { existsSync, mkdirSync, readdirSync, statSync, readFileSync, writeFileSync } from 'node:fs';
import { join, extname, basename, resolve } from 'node:path';
import { homedir } from 'node:os';
import { randomUUID } from 'node:crypto';
import { lireJson, ecrireJson } from './store.mjs';
import { nomLibre } from './annuler.mjs';
import { CORBEILLES } from './corbeille.mjs';
import { dossierInterdit } from './garde-fous.mjs';

const FICHIER = 'projets.json';
export const racineProjets = () => join(homedir(), 'Documents', 'Léo Projets');
export const TYPES = {
  logiciel: { nom: 'Logiciel / application', dossiers: ['src', 'tests', 'docs', 'scripts', 'assets'] },
  client: { nom: 'Mission client', dossiers: ['01-Contrat-et-devis', '02-Echanges', '03-Livrables', '04-Factures', '05-Ressources'] },
  video: { nom: 'Vidéo / contenu', dossiers: ['01-Rushes', '02-Sons-et-musiques', '03-Images', '04-Montages', '05-Exports', 'Scripts'] },
  etudes: { nom: 'Études / recherche', dossiers: ['Cours', 'Lectures', 'Notes', 'Travaux-rendus'] },
  general: { nom: 'Projet général', dossiers: ['Documents', 'Images', 'Ressources', 'Livrables'] },
};
const IGNORER = new Set(['node_modules', '.git', '.venv', 'venv', '__pycache__', 'dist', 'build', 'target', '.next', ...CORBEILLES]);
const propre = n => String(n || '').replace(/[\\/:*?"<>|]/g, '-').replace(/\s+/g, ' ').trim().slice(0, 60);

export function liste() { return lireJson(FICHIER, []).sort((a, b) => (b.maj || '').localeCompare(a.maj || '')); }
function sauver(l) { ecrireJson(FICHIER, l); }
export function lire(id) { const p = liste().find(x => x.id === id); if (!p) throw new Error('Projet introuvable.'); return p; }
export function trouver(nom) { const k = String(nom || '').toLowerCase().trim(); return liste().find(p => p.nom.toLowerCase() === k) || liste().find(p => p.nom.toLowerCase().includes(k) && k.length > 2); }
function maj(id, f) { const l = lireJson(FICHIER, []); const p = l.find(x => x.id === id); if (!p) throw new Error('Projet introuvable.'); f(p); p.maj = new Date().toISOString(); sauver(l); return p; }

export function deviner(dossier, nom = '') {
  const t = (nom + ' ' + basename(dossier)).toLowerCase();
  let noms = []; try { noms = readdirSync(dossier).map(x => x.toLowerCase()); } catch {}
  if (noms.some(n => ['package.json', 'pom.xml', 'requirements.txt', 'pyproject.toml', 'cargo.toml', 'go.mod', 'composer.json', 'src'].includes(n)) || /\b(app|api|site|logiciel|code|saas)\b/.test(t)) return 'logiciel';
  if (/client|mission|devis|contrat|freelance/.test(t)) return 'client';
  if (/vid[eé]o|vlog|clip|tiktok|youtube|film|montage|reel/.test(t) || noms.filter(n => /\.(mp4|mov|mkv)$/.test(n)).length >= 2) return 'video';
  if (/cours|master|licence|m[eé]moire|th[eè]se|[eé]tude|examen|recherche/.test(t)) return 'etudes';
  return 'general';
}

export function creer({ nom, type, dossier, instructions = '' } = {}) {
  nom = propre(nom); if (!nom) throw new Error('Donne un nom au projet.');
  if (trouver(nom)?.nom.toLowerCase() === nom.toLowerCase()) throw new Error(`Le projet « ${nom} » existe déjà.`);
  const d = dossier ? resolve(dossier) : join(racineProjets(), nom);
  const interdit = dossierInterdit(d);
  if (interdit) throw new Error(`Je ne crée pas de projet dans ce dossier : c’est ${interdit}. Choisis un de tes dossiers, comme Documents.`);
  const existait = existsSync(d);
  type = TYPES[type] ? type : deviner(d, nom);
  mkdirSync(d, { recursive: true });
  const crees = [];
  if (!existait || type !== 'logiciel') for (const s of TYPES[type].dossiers) { const x = join(d, s); if (!existsSync(x)) { mkdirSync(x); crees.push(s); } }
  if (!existsSync(join(d, 'README.md'))) { writeFileSync(join(d, 'README.md'), readme(nom, type)); crees.push('README.md'); }
  if (!existsSync(join(d, 'PLAN.md'))) { writeFileSync(join(d, 'PLAN.md'), planVide(nom)); crees.push('PLAN.md'); }
  const p = { id: randomUUID().slice(0, 10), nom, type, dossier: d, instructions: String(instructions).slice(0, 4000), cree: new Date().toISOString(), maj: new Date().toISOString(), existait };
  sauver([...lireJson(FICHIER, []), p]);
  return { ...p, crees };
}
const planVide = nom => `# ${nom} — plan\nBut : à préciser | Fin visée : à préciser | Statut : 🟢\n\n## Jalons\n- [ ] J1 — \n\n## Risques\n| Risque | Probabilité | Impact | Parade |\n|---|---|---|---|\n\n## Décisions\n`;
// Les seuls fichiers que Léo crée en organisant un projet (jamais par-dessus un fichier existant).
export const FICHIERS_CREABLES = ['README.md', 'PLAN.md', '.gitignore'];
export function contenuCree(projet, nomFichier) {
  if (nomFichier === 'README.md') return readme(projet.nom, projet.type);
  if (nomFichier === 'PLAN.md') return planVide(projet.nom);
  if (nomFichier === '.gitignore') return 'node_modules/\n.env\ndist/\n';
  throw new Error(`Je ne crée pas « ${nomFichier} ».`);
}
function readme(nom, type) {
  const lignes = TYPES[type].dossiers.map(s => `- \`${s}/\` — ${({ src: 'le code', tests: 'les tests', docs: 'la documentation', scripts: 'les scripts utiles', assets: 'images, polices, médias' })[s] || s.replace(/^\d+-/, '').replace(/-/g, ' ').toLowerCase()}`);
  return `# ${nom}\n\n${TYPES[type].nom}. Dossier organisé par Léo.\n\n## Comment s'y retrouver\n${lignes.join('\n')}\n- \`PLAN.md\` — jalons, tâches, risques et décisions\n`;
}
export function changerInstructions(id, instructions) { return maj(id, p => { p.instructions = String(instructions || '').slice(0, 4000); }); }
export function renommer(id, nom) { nom = propre(nom); if (!nom) throw new Error('Nom vide.'); return maj(id, p => { p.nom = nom; }); }
export function oublier(id) { sauver(lireJson(FICHIER, []).filter(x => x.id !== id)); } // le dossier, lui, reste sur ton PC
export function toucher(id) { try { maj(id, () => {}); } catch {} }

// Arborescence lisible (sans node_modules & co), limitée pour rester légère.
export function arbre(dossier, { profondeur = 3, max = 400 } = {}) {
  let n = 0;
  const lire = (d, niv) => {
    if (niv > profondeur || n > max) return [];
    let e = []; try { e = readdirSync(d, { withFileTypes: true }); } catch { return []; }
    return e.filter(x => !IGNORER.has(x.name) && !x.name.startsWith('.')).sort((a, b) => (b.isDirectory() - a.isDirectory()) || a.name.localeCompare(b.name)).map(x => {
      n++; const p = join(d, x.name);
      if (x.isDirectory()) return { nom: x.name, dossier: true, enfants: lire(p, niv + 1) };
      let taille = 0; try { taille = statSync(p).size; } catch {}
      return { nom: x.name, chemin: p, taille };
    });
  };
  return lire(dossier, 1);
}
export const arbreTexte = (a, pref = '') => a.map(x => `${pref}${x.dossier ? '📁 ' + x.nom + '/' : x.nom}${x.dossier && x.enfants.length ? '\n' + arbreTexte(x.enfants, pref + '   ') : ''}`).join('\n');

// Ce que Léo relit quand on travaille dans ce projet (court : économie de jetons).
export function contexte(id, { max = 1600 } = {}) {
  let p; try { p = lire(id); } catch { return ''; }
  let plan = ''; try { plan = readFileSync(join(p.dossier, 'PLAN.md'), 'utf8').split('\n').slice(0, 30).join('\n'); } catch {}
  const t = arbreTexte(arbre(p.dossier, { profondeur: 2, max: 60 }));
  return `PROJET « ${p.nom} » (${TYPES[p.type]?.nom || p.type}), dossier : ${p.dossier}\n${p.instructions ? `Instructions du projet : ${p.instructions}\n` : ''}${plan ? `Plan actuel :\n${plan}\n` : ''}Structure :\n${t}\n`.slice(0, max);
}

// Ranger ce qui traîne à la racine (et dans les dossiers « fourre-tout ») dans la structure du type.
// Jamais dans un projet de code : là, Léo ne touche pas aux fichiers, il propose seulement ce qui manque.
const REGLES = {
  video: f => /\.(mp4|mov|mkv|avi|m4v|webm)$/i.test(f) ? (/export|final|monte|montage|v\d+\b/i.test(f) ? '05-Exports' : '01-Rushes') : /\.(mp3|wav|m4a|aac|ogg|flac)$/i.test(f) ? '02-Sons-et-musiques' : /\.(jpe?g|png|gif|webp|psd|svg|heic)$/i.test(f) ? '03-Images' : /\.(prproj|drp|aep|fcpxml|capcut|veg|kdenlive)$/i.test(f) ? '04-Montages' : /\.(txt|md|docx?|pdf|srt)$/i.test(f) ? 'Scripts' : null,
  client: f => /devis|contrat|cgv|bon.de.commande|quote|proposition/i.test(f) ? '01-Contrat-et-devis' : /\.(eml|msg)$|echange|whatsapp|mail|compte.rendu|cr\b/i.test(f) ? '02-Echanges' : /facture|invoice|re[cç]u|paiement/i.test(f) ? '04-Factures' : /livrable|final|maquette|v\d+\b|rendu/i.test(f) ? '03-Livrables' : '05-Ressources',
  etudes: f => /cours|chapitre|\btd\b|\btp\b|slides?|\.pptx?$/i.test(f) ? 'Cours' : /devoir|rapport|m[eé]moire|rendu|projet/i.test(f) ? 'Travaux-rendus' : /notes?|\.md$|\.txt$/i.test(f) ? 'Notes' : /\.pdf$|\.epub$/i.test(f) ? 'Lectures' : 'Notes',
  general: f => /\.(jpe?g|png|gif|webp|svg|heic)$/i.test(f) ? 'Images' : /livrable|final|v\d+\b/i.test(f) ? 'Livrables' : /\.(pdf|docx?|xlsx?|pptx?|txt|md|odt|csv)$/i.test(f) ? 'Documents' : 'Ressources',
};
export function planOrganiser(id) {
  const p = lire(id), d = p.dossier;
  const manquent = TYPES[p.type].dossiers.filter(s => !existsSync(join(d, s)));
  if (p.type === 'logiciel') {
    const docs = ['README.md', 'PLAN.md', '.gitignore'].filter(f => !existsSync(join(d, f)));
    return { projet: p, mouvements: [], manquent: [...manquent.filter(s => ['docs', 'tests'].includes(s)), ...docs], note: 'Projet de code : je ne déplace aucun fichier (ça casserait les imports). Je propose seulement ce qui manque.' };
  }
  const mouvements = [];
  for (const f of readdirSync(d, { withFileTypes: true })) {
    if (!f.isFile() || /^(README|PLAN)\.md$/i.test(f.name) || f.name.startsWith('.')) continue;
    const cible = REGLES[p.type](f.name); if (cible) mouvements.push({ de: join(d, f.name), vers: join(d, cible, f.name), nom: f.name, dossier: cible });
  }
  return { projet: p, mouvements, manquent };
}
// L'organisation elle-même passe par une carte (src/modules/projets.mjs) : rien ne bouge sans ton oui.

// Écrire un fichier du projet (plan, README, livrable) sans jamais écraser un fichier existant.
export function enregistrer(id, nomFichier, contenu) {
  const p = lire(id);
  const sous = /^(PLAN|README)\.md$/i.test(nomFichier) ? '' : ({ logiciel: 'docs', client: '03-Livrables', video: 'Scripts', etudes: 'Notes', general: 'Documents' })[p.type] || '';
  mkdirSync(join(p.dossier, sous), { recursive: true });
  const cible = join(p.dossier, sous, propre(nomFichier) || 'document.md');
  const final = existsSync(cible) && /^(PLAN|README)\.md$/i.test(nomFichier) && /Dossier organisé par Léo|— plan\nBut : à préciser/.test(readFileSync(cible, 'utf8')) ? cible : nomLibre(cible);
  writeFileSync(final, contenu); toucher(id);
  return final;
}
