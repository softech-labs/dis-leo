// Fabrique le carnet gratuit (entrainement/entrainer-leo.ipynb) à partir de entrainement/entrainer.py : node scripts/fabriquer-carnet.mjs
// Le code est recopié dans le carnet : la personne n'a qu'un seul fichier à ouvrir, et rien d'autre à télécharger.
import { readFileSync, writeFileSync } from 'node:fs';
const ici = f => new URL('../entrainement/' + f, import.meta.url);
const lignes = t => t.split('\n').map((l, i, a) => i < a.length - 1 ? l + '\n' : l).filter((l, i, a) => l || i < a.length - 1);
const md = t => ({ cell_type: 'markdown', metadata: {}, source: lignes(t) });
const code = (titre, t) => ({ cell_type: 'code', execution_count: null, metadata: { cellView: 'form' }, outputs: [], source: lignes(t.startsWith('%%') ? t : `#@title ${titre}\n${t}`) });
export function carnet() {
  const py = readFileSync(ici('entrainer.py'), 'utf8').replace(/\r\n/g, '\n').trimEnd();
  return { nbformat: 4, nbformat_minor: 0, metadata: { accelerator: 'GPU', colab: { name: 'entrainer-leo.ipynb', gpuType: 'T4', provenance: [] }, kernelspec: { name: 'python3', display_name: 'Python 3' }, language_info: { name: 'python' } }, cells: [
    md(`# L’atelier de Léo\n\nIci, Léo apprend de **tes** exemples, gratuitement, sur un ordinateur prêté par Google.\n\n1. En haut, ouvre le menu **Exécution**, puis clique sur **Tout exécuter**.\n2. Quand la page te le demande, choisis le fichier **exemples-leo** (dans tes Téléchargements).\n3. Laisse la page ouverte, environ une heure. À la fin, accepte le téléchargement.\n4. Retourne dans Léo : **Progrès de Léo**, puis **J’ai fini, essaie mon nouveau cerveau**.\n\nSeul ce fichier est utilisé, et Google efface cet ordinateur prêté après ta visite.`),
    code('1. J’installe les outils (quelques minutes)', '%%capture\n!pip install --upgrade unsloth gguf'),
    code('2. Je prépare l’atelier', `%%writefile entrainer.py\n${py}`),
    code('3. Léo apprend', `import entrainer\nfrom google.colab import files\nprint("Choisis le fichier exemples-leo, dans tes Téléchargements :")\nrecus = files.upload()\nif not recus:\n    raise entrainer.Arret("tu n'as pas choisi de fichier. Menu « Exécution », puis « Tout exécuter ».")\ncerveau = entrainer.tout_faire(next(iter(recus)))`),
    code('4. Je te donne le nouveau cerveau', `files.download(cerveau)\nprint("Accepte le téléchargement (2,5 Go), puis retourne dans Léo : « J’ai fini, essaie mon nouveau cerveau ».")`),
  ] };
}
export const texteCarnet = () => JSON.stringify(carnet(), null, 1) + '\n';
if (process.argv[1]?.endsWith('fabriquer-carnet.mjs')) { writeFileSync(ici('entrainer-leo.ipynb'), texteCarnet()); console.log('Carnet écrit.'); }
