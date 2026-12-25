// Essai réel de l'atelier, de bout en bout, avec un tout petit cerveau : exemples → entrainer.py → Ollama → examen.
//   node scripts/essai-atelier.mjs exemples dossier   écrit des exemples acceptés    node scripts/essai-atelier.mjs retour dossier   essaie le nouveau cerveau
import { mkdirSync } from 'node:fs';
import { join, resolve } from 'node:path';
const [quoi, d = 'essai-atelier'] = process.argv.slice(2), dossier = resolve(d); mkdirSync(dossier, { recursive: true });
process.env.DISLEO_DIR = join(dossier, 'etat'); mkdirSync(process.env.DISLEO_DIR, { recursive: true });
const { ecrireJson, lireJson } = await import('../src/store.mjs'), A = await import('../src/entraineur/cerveau-appris.mjs');
if (quoi === 'exemples') {
  const themes = ['le riz', 'un rappel', 'une lettre', 'un budget', 'le ménage', 'un voyage'], facons = ['Comment je m’y prends pour', 'Aide-moi avec', 'Donne-moi une idée pour', 'Explique-moi simplement', 'Par où commencer avec'];
  ecrireJson('entraineur.json', { exemples: facons.flatMap((f, i) => themes.map((t, j) => ({ id: `e${i}${j}`, question: `${f} ${t} ?`, reponse: `Voilà, tout simplement, pour ${t} : 1. respire. 2. fais le plus petit pas. 3. dis-moi quand c’est fait, et je t’aide pour la suite.`, etat: 'accepte' }))) });
  console.log(A.fichier({ dossier }).chemin);
} else {
  const r = await A.essayer({ dossier }); console.log(JSON.stringify(r, null, 1));
  const m = (await (await fetch('http://127.0.0.1:11434/api/tags')).json()).models.map(x => x.name); console.log('Dans Ollama :', m.join(', '), '| choisi :', lireJson('config.json', {}).ia?.modele || 'celui d’avant');
  if (!['garde', 'refuse'].includes(r.etat) || !(r.apres.ok > 0)) { console.error('Le nouveau cerveau ne répond pas.'); process.exit(1); }
  if (r.etat === 'refuse' && m.some(x => x.startsWith('leo-appris'))) { console.error('Le cerveau refusé est resté dans Ollama.'); process.exit(1); }
  process.exit(0);
}
