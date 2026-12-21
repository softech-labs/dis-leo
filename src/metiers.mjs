// Léo s'adapte au métier : il sait quels outils servent à quoi, et devine le métier d'un exemple.
import { extname } from 'node:path';
import { normaliser, ressemble } from './comprendre.mjs';

const ico = d => `https://icons.duckduckgo.com/ip3/${d}.ico`;

// Outils par métier (s'ajoutent au catalogue de l'équipement). chemins : où les trouver sous Program Files.
export const OUTILS_METIERS = [
  // Graphisme / dessin
  { id: 'inkscape', nom: 'Inkscape', metiers: ['graphisme'], categorie: 'Graphisme', prix: 'gratuit', type: 'logiciel', winget: 'Inkscape.Inkscape', chemins: ['Inkscape'], logo: ico('inkscape.org'), lien: 'https://inkscape.org',
    pourquoi: 'Dessin vectoriel (logos, affiches, illustrations), l’équivalent gratuit d’Illustrator.', details: 'Open source. Léo peut produire des dessins SVG et les ouvrir dans Inkscape pour que tu les retouches.' },
  { id: 'krita', nom: 'Krita', metiers: ['graphisme'], categorie: 'Graphisme', prix: 'gratuit', type: 'logiciel', winget: 'KDE.Krita', chemins: ['Krita (x64)', 'Krita'], logo: ico('krita.org'), lien: 'https://krita.org',
    pourquoi: 'Peinture et illustration numérique, très apprécié des dessinateurs.', details: 'Open source, pinceaux professionnels, idéal avec une tablette graphique.' },
  { id: 'gimp', nom: 'GIMP', metiers: ['graphisme', 'photo'], categorie: 'Graphisme', prix: 'gratuit', type: 'lien', logo: ico('gimp.org'), lien: 'https://www.gimp.org',
    pourquoi: 'Retouche photo, l’équivalent gratuit de Photoshop.', details: 'Open source. Retouche, montage photo, détourage.' },
  { id: 'comfyui', nom: 'ComfyUI', metiers: ['graphisme'], categorie: 'Création IA', prix: 'gratuit', type: 'lien', logo: 'https://github.com/Comfy-Org.png', lien: 'https://github.com/Comfy-Org/ComfyUI',
    pourquoi: 'Génère des images avec l’IA directement sur ton PC, sans abonnement.', details: 'Open source. Demande une bonne carte graphique. Léo peut le piloter pour créer des visuels.' },
  { id: 'voicestudio', nom: 'VoiceStudio', metiers: ['video', 'reseaux'], categorie: 'Création IA', prix: 'gratuit', type: 'lien', logo: 'https://github.com/debpalash.png', lien: 'https://github.com/debpalash/VoiceStudio',
    pourquoi: 'Léo parle avec ta propre voix, clonée sur ton PC, sans compte ni envoi en ligne.',
    details: 'Open source. Installe-le toi-même depuis le Microsoft Store ou avec le fichier .exe de la dernière version sur la page officielle. Dans VoiceStudio, crée ta voix avec un court enregistrement de toi. Puis dans Léo : Paramètres → « Ma voix » → coche « Activer ma voix », choisis ta voix, Essayer ; puis allume le haut-parleur « Lire les réponses à voix haute » à côté de la zone de saisie. Attention : le modèle de voix fourni par défaut est réservé à un usage non commercial.' },
  { id: 'figma', nom: 'Figma', metiers: ['graphisme'], categorie: 'Graphisme', prix: 'freemium', tarif: { offre: 'Professional', montant: 20, periode: 'mois', note: '16 $ par mois si tu paies l’année.' }, type: 'lien', logo: ico('figma.com'), lien: 'https://www.figma.com',
    pourquoi: 'Maquettes d’applis et de sites, travail en équipe.', details: 'Gratuit pour commencer, payant pour les équipes. Tu t’abonnes toi-même si besoin.' },
  { id: 'canva', nom: 'Canva', metiers: ['graphisme', 'reseaux'], categorie: 'Graphisme', prix: 'freemium', tarif: { offre: 'Pro', montant: 18, periode: 'mois', note: '144 $ par an (12 $ par mois) si tu paies l’année.' }, type: 'lien', logo: ico('canva.com'), lien: 'https://www.canva.com',
    pourquoi: 'Visuels pour réseaux sociaux en quelques minutes, avec des modèles.', details: 'Gratuit avec limites, version Pro payante.' },
  // Vidéo
  { id: 'ffmpeg', nom: 'FFmpeg', metiers: ['video'], categorie: 'Vidéo', prix: 'gratuit', type: 'logiciel', winget: 'Gyan.FFmpeg', commande: 'ffmpeg', logo: ico('ffmpeg.org'), lien: 'https://ffmpeg.org',
    pourquoi: 'Le moteur vidéo que Léo utilise lui-même : couper, assembler, sous-titrer, convertir.', details: 'Sans interface, mais c’est avec lui que Léo fait tes montages automatiquement.' },
  { id: 'kdenlive', nom: 'Kdenlive', metiers: ['video'], categorie: 'Vidéo', prix: 'gratuit', type: 'logiciel', winget: 'KDE.Kdenlive', chemins: ['kdenlive'], logo: ico('kdenlive.org'), lien: 'https://kdenlive.org',
    pourquoi: 'Logiciel de montage vidéo complet et gratuit.', details: 'Open source, multipiste, effets, transitions.' },
  { id: 'davinci', nom: 'DaVinci Resolve', metiers: ['video'], categorie: 'Vidéo', prix: 'freemium', tarif: { offre: 'Studio', montant: 295, periode: 'unique', note: 'Achat unique, pas d’abonnement. La version gratuite suffit presque toujours.' }, type: 'lien', logo: ico('blackmagicdesign.com'), lien: 'https://www.blackmagicdesign.com/products/davinciresolve',
    pourquoi: 'Montage et étalonnage de niveau cinéma. La version gratuite suffit pour la plupart des projets.', details: 'Version gratuite très complète ; version Studio payante. Demande un PC assez puissant.' },
  { id: 'obs', nom: 'OBS Studio', metiers: ['video', 'reseaux'], categorie: 'Vidéo', prix: 'gratuit', type: 'logiciel', winget: 'OBSProject.OBSStudio', chemins: ['obs-studio'], logo: ico('obsproject.com'), lien: 'https://obsproject.com',
    pourquoi: 'Enregistrer ton écran ou faire des directs.', details: 'Open source, très utilisé pour les tutoriels et le streaming.' },
  { id: 'capcut', nom: 'CapCut', metiers: ['video', 'reseaux'], categorie: 'Vidéo', prix: 'freemium', tarif: { offre: 'Pro', montant: 19.99, periode: 'mois', note: 'Standard à 9,99 $ par mois (sans filigrane, 1080p). Les prix varient selon le pays.' }, type: 'lien', logo: ico('capcut.com'), lien: 'https://www.capcut.com',
    pourquoi: 'Montage rapide pour TikTok et Reels, avec sous-titres automatiques.', details: 'Gratuit avec limites, Pro payant.' },
  // Développement
  { id: 'vscode', nom: 'Visual Studio Code', metiers: ['dev'], categorie: 'Développement', prix: 'gratuit', type: 'logiciel', winget: 'Microsoft.VisualStudioCode', commande: 'code', logo: ico('code.visualstudio.com'), lien: 'https://code.visualstudio.com',
    pourquoi: 'L’éditeur de code le plus utilisé.', details: 'Gratuit, extensions pour tous les langages.' },
  { id: 'docker', nom: 'Docker Desktop', metiers: ['dev'], categorie: 'Développement', prix: 'freemium', tarif: { offre: 'Pro', montant: 11, periode: 'mois', note: 'Gratuit pour toi tant que ton entreprise a moins de 250 salariés et 10 M$ de chiffre d’affaires.' }, type: 'logiciel', winget: 'Docker.DockerDesktop', commande: 'docker', logo: ico('docker.com'), lien: 'https://www.docker.com',
    pourquoi: 'Lancer bases de données et services sans les installer.', details: 'Gratuit pour un usage personnel et les petites entreprises, payant au-delà.' },
  { id: 'context7', nom: 'Context7', metiers: ['dev'], categorie: 'Outil pour IA', prix: 'gratuit', type: 'mcp', serveur: { command: 'npx', args: ['-y', '@upstash/context7-mcp'] }, logo: 'https://github.com/upstash.png', lien: 'https://github.com/upstash/context7',
    pourquoi: 'Tes IA ont la documentation à jour des bibliothèques : moins d’erreurs dans le code.', details: 'Serveur MCP gratuit d’Upstash.' },
  // Bureau / études
  { id: 'libreoffice', nom: 'LibreOffice', metiers: ['bureau'], categorie: 'Bureautique', prix: 'gratuit', type: 'logiciel', winget: 'TheDocumentFoundation.LibreOffice', chemins: ['LibreOffice'], logo: ico('libreoffice.org'), lien: 'https://www.libreoffice.org',
    pourquoi: 'Traitement de texte, tableur et présentations, gratuit (si tu n’as pas Office).', details: 'Open source, ouvre les fichiers Word, Excel et PowerPoint.' },
  { id: 'obsidian', nom: 'Obsidian', metiers: ['bureau', 'etudes'], categorie: 'Notes', prix: 'gratuit', type: 'logiciel', winget: 'Obsidian.Obsidian', chemins: [], logo: ico('obsidian.md'), lien: 'https://obsidian.md',
    pourquoi: 'Prendre des notes reliées entre elles, tout reste sur ton PC.', details: 'Gratuit pour un usage personnel.' },
  { id: 'zotero', nom: 'Zotero', metiers: ['etudes'], categorie: 'Études', prix: 'gratuit', type: 'logiciel', winget: 'DigitalScholar.Zotero', chemins: ['Zotero'], logo: ico('zotero.org'), lien: 'https://www.zotero.org',
    pourquoi: 'Range tes sources et fait ta bibliographie automatiquement.', details: 'Open source, indispensable pour un mémoire.' },
];

export const METIERS = {
  graphisme: { nom: 'graphisme et dessin', mots: ['graphiste', 'graphisme', 'dessin', 'dessine', 'dessiner', 'illustration', 'illustrateur', 'logo', 'affiche', 'flyer', 'design', 'designer', 'visuel', 'image', 'photo', 'retouche', 'peinture'],
    ext: ['.png', '.jpg', '.jpeg', '.svg', '.psd', '.ai', '.webp', '.gif', '.kra', '.xcf'], domaines: ['dribbble.com', 'behance.net', 'pinterest.', 'figma.com', 'canva.com'] },
  video: { nom: 'montage vidéo', mots: ['video', 'videos', 'montage', 'monter', 'vlog', 'clip', 'film', 'youtube', 'tiktok', 'reel', 'reels', 'sous-titre', 'sous-titres', 'videaste', 'monteur'],
    ext: ['.mp4', '.mov', '.mkv', '.avi', '.webm', '.m4v'], domaines: ['youtube.com', 'youtu.be', 'tiktok.com', 'vimeo.com', 'instagram.com/reel'] },
  dev: { nom: 'développement', mots: ['developpeur', 'developpement', 'code', 'coder', 'programmer', 'programmation', 'appli', 'site', 'api', 'bug', 'react', 'java', 'python'],
    ext: ['.js', '.ts', '.java', '.py', '.php', '.kt', '.dart', '.json'], domaines: ['github.com', 'gitlab.com', 'stackoverflow.com'] },
  bureau: { nom: 'bureautique', mots: ['bureau', 'bureautique', 'secretaire', 'comptable', 'comptabilite', 'facture', 'rapport', 'document', 'tableur', 'excel', 'word'],
    ext: ['.docx', '.doc', '.xlsx', '.xls', '.pptx', '.pdf', '.odt'], domaines: [] },
  etudes: { nom: 'études', mots: ['etudiant', 'etudes', 'memoire', 'these', 'cours', 'universite', 'examen', 'bibliographie', 'reviser'], ext: [], domaines: ['scholar.google', 'researchgate'] },
  '3d': { nom: '3D', mots: ['3d', 'blender', 'modelisation', 'modeliser', 'animation', 'rendu'], ext: ['.blend', '.obj', '.fbx', '.glb', '.stl'], domaines: ['sketchfab.com'] },
  reseaux: { nom: 'réseaux sociaux', mots: ['reseaux', 'instagram', 'facebook', 'community', 'publication', 'post', 'influenceur'], ext: [], domaines: [] },
};

// Devine le(s) métier(s) d'une phrase, d'un fichier ou d'un lien.
export function deviner(texte) {
  const scores = {};
  const t = String(texte || '');
  const ajouter = (m, s) => { scores[m] = (scores[m] || 0) + s; };
  for (const url of t.match(/https?:\/\/\S+/g) || []) for (const [m, d] of Object.entries(METIERS)) if (d.domaines.some(x => url.includes(x))) ajouter(m, 3);
  for (const f of t.match(/[\w\\/:. -]+\.[a-z0-9]{2,4}\b/gi) || []) { const e = extname(f).toLowerCase(); for (const [m, d] of Object.entries(METIERS)) if (d.ext.includes(e)) ajouter(m, 3); }
  for (const mot of normaliser(t)) for (const [m, d] of Object.entries(METIERS)) { const r = Math.max(...d.mots.map(k => ressemble(mot, k))); if (r >= 0.85) ajouter(m, r); }
  return Object.entries(scores).sort((a, b) => b[1] - a[1]).map(([m, s]) => ({ metier: m, nom: METIERS[m].nom, score: s }));
}

export function outilsDuMetier(m) { return OUTILS_METIERS.filter(o => o.metiers.includes(m)); }
