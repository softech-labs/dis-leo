// La carte d'un projet de code : Graphify (libre, Apache-2.0) lit le code et note chaque fonction, où elle est et qui l'appelle.
// Les agents de Léo la regardent AVANT le code : ils ouvrent les bons morceaux au lieu de tout lire.
//  - tout se passe sur le PC. La carte du code se fait sans aucun cerveau ; si Graphify en voulait un, il n'aurait que l'Ollama de ce PC :
//    Léo le lui impose et lui cache toutes les clés en ligne (sans réglage, Graphify prendrait d'abord une clé en ligne s'il en trouvait une) ;
//  - rien n'est écrit dans ton projet : la carte est rangée chez Léo (~/.disleo/cartes/…) et ne se refait que si le code a changé ;
//  - Graphify absent, trop lent ou en panne : Léo cherche les mots de ta demande dans les fichiers, comme avant. Jamais bloquant.
import { existsSync, readFileSync, statSync, mkdirSync } from 'node:fs';
import { readFile } from 'node:fs/promises';
import { join, dirname, delimiter, isAbsolute } from 'node:path';
import { homedir } from 'node:os';
import { createHash } from 'node:crypto';
import { config, dossier as dossierLeo, lireJson, ecrireJson } from './store.mjs';
import { trouver } from './lancer.mjs';
import { executer, estTest } from './labo.mjs';
import { mots, jetons } from './documents/passages.mjs';

const WIN = process.platform === 'win32', CODE = /\.(?:[cm]?[jt]sx?|py|java|kt|go|rs|php|rb|cs|dart|vue|svelte|html|css|sql|swift|c|h|cpp|hpp)$/i;
export const estCode = f => CODE.test(f);

// uv range ses programmes dans ~/.local/bin, que Windows n'ajoute pas toujours au PATH d'un Léo déjà ouvert.
export function cheminGraphify({ env = process.env, maison = homedir(), existe = existsSync } = {}) {
  const nom = WIN ? 'graphify.exe' : 'graphify', chez = join(maison, '.local', 'bin', nom); if (existe(chez)) return chez;
  if (WIN) { const v = trouver('graphify', { env, existe }); return isAbsolute(v) && /\.exe$/i.test(v) ? v : null; }
  return String(env.PATH || '').split(delimiter).filter(isAbsolute).map(d => join(d, nom)).find(f => existe(f)) || null;
}
// Ollama imposé, clés en ligne cachées, sortie chez Léo. Même une variable oubliée dans Windows ne peut pas envoyer ton code ailleurs.
const EN_LIGNE = /KEY|TOKEN|SECRET|PASSWORD|CREDENTIAL|^(?:AWS|AZURE|GOOGLE|GEMINI|OPENAI|ANTHROPIC|MOONSHOT|KIMI|DEEPSEEK|GRAPHIFY|OLLAMA|HTTPS?_PROXY|ALL_PROXY)/i;
export function envGraphify(sortie, { env = process.env, modele = config().ia?.modele } = {}) {
  return { ...Object.fromEntries(Object.entries(env).filter(([k]) => !EN_LIGNE.test(k))), GIT_CONFIG_COUNT: '1', GIT_CONFIG_KEY_0: 'core.fsmonitor', GIT_CONFIG_VALUE_0: 'false', GRAPHIFY_OUT: sortie, GRAPHIFY_BACKEND: 'ollama', OLLAMA_BASE_URL: 'http://127.0.0.1:11434/v1', ...(modele ? { OLLAMA_MODEL: modele } : {}), PYTHONIOENCODING: 'utf-8', PYTHONUTF8: '1', NO_COLOR: '1' };
}
const cle = d => createHash('sha256').update(WIN ? d.toLowerCase() : d).digest('hex').slice(0, 16);
// Ce qui ferait changer la carte : la liste des fichiers de code, leur taille et leur date.
const empreinte = (d, fichiers) => { const h = createHash('sha256'); for (const f of fichiers.filter(estCode)) { try { const s = statSync(join(d, f)); h.update(`${f}|${s.size}|${Math.round(s.mtimeMs)}\n`); } catch { /* parti */ } } return h.digest('hex').slice(0, 24); };

const enCours = new Map();
// → { carte, neuve, ms } ou { carte: null, raison }. carte : { symboles: [{ nom, fichier, ligne, id }], liens: Map(id → Set(id)) }
export async function carteDe(projet, fichiers, { signal, delai = 60_000, outil = cheminGraphify(), lancer = executer } = {}) {
  if (config().agents?.carte === 'non') return { carte: null, raison: 'reglage' };
  if (!outil) return { carte: null, raison: 'absent' };
  const k = cle(projet); if (enCours.has(k)) return enCours.get(k);
  const p = (async () => {
    const sortie = join(dossierLeo(), 'cartes', k), t0 = Date.now(), e = empreinte(projet, fichiers), faites = lireJson('cartes-projets.json', {}), f = join(sortie, 'graph.json');
    if (faites[k]?.empreinte === e && existsSync(f)) { const carte = await lireCarte(f); if (carte) return { carte, neuve: false, ms: Date.now() - t0 }; }
    mkdirSync(sortie, { recursive: true });
    const r = await lancer(outil, ['update', '.', '--force'], { cwd: projet, env: envGraphify(sortie), ms: delai, signal });
    const carte = r.code === 0 ? await lireCarte(f) : null;
    if (!carte) return { carte: null, raison: r.temps ? 'lent' : 'panne', detail: r.sortie?.slice(-300) };
    ecrireJson('cartes-projets.json', { ...lireJson('cartes-projets.json', {}), [k]: { projet, empreinte: e, quand: new Date().toISOString(), symboles: carte.symboles.length } });
    return { carte, neuve: true, ms: Date.now() - t0 };
  })().catch(x => ({ carte: null, raison: 'panne', detail: x.message })).finally(() => enCours.delete(k));
  enCours.set(k, p); return p;
}
async function lireCarte(f) {
  let g; try { g = JSON.parse(await readFile(f, 'utf8')); } catch { return null; }
  if (!Array.isArray(g?.nodes)) return null;
  const symboles = [], ids = new Map();
  for (const n of g.nodes) {
    const l = Number(/^L(\d+)/.exec(n.source_location || '')?.[1]); if (!n.source_file || !l || n.file_type !== 'code') continue;
    const x = { id: n.id, nom: String(n.label || '').replace(/^\./, '').replace(/\(\)$/, ''), fichier: String(n.source_file).replace(/\\/g, '/').replace(/^\.\//, ''), ligne: l, appelable: !!n._callable };
    if (x.nom && !/\s/.test(x.nom) && !x.fichier.endsWith('/' + x.nom) && x.fichier !== x.nom) { symboles.push(x); ids.set(x.id, x); }
  }
  const liens = new Map(), lier = (a, b) => { if (!liens.has(a)) liens.set(a, new Set()); liens.get(a).add(b); };
  for (const l of g.links || g.edges || []) if (/^(?:calls|uses|references|imports|inherits)$/.test(l.relation) && ids.has(l.source) && ids.has(l.target)) { lier(l.source, l.target); lier(l.target, l.source); }
  return { symboles, liens };
}

// ---------- Quels morceaux donner au cerveau ? ----------
// Les mots de la demande et ceux du code ne sont pas les mêmes (« facture » et « invoice ») : quelques équivalents courants aident.
const MEMES = ['panier cart basket', 'commande order', 'client customer', 'produit product item', 'prix price', 'facture invoice bill', 'paiement payment pay', 'livraison shipping delivery', 'remise discount', 'utilisateur user', 'compte account', 'connexion login signin auth', 'mot passe password', 'recherche search find', 'liste list', 'supprimer delete remove', 'modifier update edit', 'enregistrer save store', 'envoyer send', 'message mail email', 'date time day', 'bouton button', 'page view screen', 'image picture photo', 'fichier file', 'montant amount total', 'stock inventory', 'verifier verification check validate verify', 'taxe tax tva', 'rapport report', 'tableau table dashboard', 'telephone phone', 'ville city', 'menu nav'].map(l => l.split(' ').map(x => mots(x, true)[0]).filter(Boolean));
// « meilleursProduits », « best_products » → des mots.
const couper = t => String(t).replace(/([a-z\d])([A-Z])/g, '$1 $2').replace(/[_\-./\\]+/g, ' ');
const motsDe = t => mots(couper(t), true).filter(m => m.length > 2);
const BRUIT = new Set(['corrig', 'corrige', 'ajoute', 'ajout', 'chang', 'change', 'projet', 'code', 'fonction', 'faire', 'fait', 'doit', 'faut', 'quand', 'lieu', 'dire', 'test', 'bug', 'marche', 'fonctionn', 'donner', 'donne', 'mettre', 'montrer', 'montre', 'afficher', 'avoir', 'pouvoir', 'veux', 'plus', 'moins', 'compris', 'nouveau', 'accepter', 'accepte', 'refuser', 'refuse', 'erreur', 'corriger', 'ajouter', 'negatif', 'petit', 'grand', 'premier', 'manque', 'besoin'].flatMap(m => mots(m, true)));
export function motsDemande(demande) {
  const l = new Map(); for (const m of mots(couper(demande))) if (m.length > 2 && !BRUIT.has(m)) l.set(m, 1);
  for (const m of [...l.keys()]) for (const g of MEMES) if (g.includes(m)) for (const x of g) if (!l.has(x)) l.set(x, .7);
  return l;
}
const pareil = (a, b) => a === b || (a.length > 3 && b.length > 3 && (a.startsWith(b) || b.startsWith(a)));
// Un vieux fichier Windows (pas en UTF-8) perdrait ses accents si Léo le réécrivait : on ne le prend pas.
export function lireSur(p) { const o = readFileSync(p), t = o.toString('utf8'); return Buffer.from(t, 'utf8').equals(o) ? t : null; }
const lire = (d, f) => { try { return (lireSur(join(d, f)) || '').replace(/\r\n?/g, '\n'); } catch { return ''; } };
// Ce qui règle le projet, ses outils ou ses tests, et les consignes des IA : l'équipe n'y touche pas.
export const REGLAGES = /(?:^|\/)(?:package(?:-lock)?\.json|pnpm-lock\.yaml|yarn\.lock|bun\.lockb?|deno\.jsonc?|composer\.(?:json|lock)|pyproject\.toml|setup\.(?:py|cfg)|pytest\.ini|tox\.ini|noxfile\.py|conftest\.py|(?:site|user)customize\.py|requirements[\w-]*\.txt|pom\.xml|build\.gradle(?:\.kts)?|settings\.gradle(?:\.kts)?|build\.rs|Cargo\.(?:toml|lock)|go\.(?:mod|sum)|Gemfile(?:\.lock)?|Rakefile|Dockerfile|Makefile|(?:CLAUDE|AGENTS|GEMINI)\.md|[\w.-]*(?:jest|vitest|mocharc|karma|babel|tsconfig|eslint|playwright|cypress|webpack|rollup|vite|next|nuxt)[\w-]*\.(?:config|setup)[\w.-]*|(?:jest|vitest|mocharc|karma|babel|tsconfig|eslint)[\w.-]*|[\w-]+\.config\.[cm]?[jt]s)$|(?:^|\/)\./i;

// Une fonction trouvée dans la carte : de sa ligne (et du commentaire juste au-dessus) jusqu'à sa vraie fin, lue dans le retrait des lignes.
const retrait = l => /^\s*/.exec(l)[0].replace(/\t/g, '    ').length;
function bornes(lignes, debut) {
  let a = debut; while (a > 1 && /^\s*(?:\/\/|\/?\*|#(?!!)|@|"""|--)/.test(lignes[a - 2] || '')) a--;
  const r = retrait(lignes[debut - 1] || ''); let b = debut;
  for (let i = debut; i < lignes.length; i++) {
    const l = lignes[i]; if (!l.trim()) continue; if (retrait(l) > r) { b = i + 1; continue; }
    if (/^\s*[)}\]]/.test(l)) { b = i + 1; if (/(?:[{([:]|=>)\s*$/.test(l)) continue; } // « ) { » : la signature finit, pas la fonction
    break;
  }
  return [a, b];
}
// Un petit fichier, découpé fonction par fonction : le cerveau le voit en entier mais ne réécrit que la fonction qui change.
// Sur un PC ordinaire, écrire coûte trois fois plus de temps que lire.
function parFonctions(lignes, symboles) {
  const out = []; let ici = 1; const poser = (d, f) => { while (d <= f && !lignes[d - 1].trim()) d++; while (f >= d && !lignes[f - 1].trim()) f--; if (d <= f) out.push([d, f]); };
  const b = symboles.map(x => bornes(lignes, x.ligne)).filter(([d, f]) => f - d >= 2).sort((x, y) => x[0] - y[0] || y[1] - x[1]);
  for (const [k, [d, f]] of b.entries()) { if (d < ici || b.slice(k + 1).some(([x, y]) => x > d && y <= f)) continue; poser(ici, d - 1); poser(d, f); ici = f + 1; } // une classe : ses méthodes, pas le tout
  poser(ici, lignes.length); return out.filter(([d, f]) => /[\p{L}\d]/u.test(lignes.slice(d - 1, f).join('')));
}

// Sans carte, Léo repère lui-même les fonctions et les classes, ligne par ligne : c'est moins sûr (pas de liens entre elles), mais il n'ouvre jamais une
// fonction par le milieu.
const DEFINIT = /^\s*(?:export\s+)?(?:default\s+)?(?:(?:public|private|protected|internal|static|final|async|abstract|override|open|pub(?:\([^)]*\))?)\s+)*(?:(?:function\*?|class|def|func|fn|fun|interface|enum|struct|impl|trait|module)\s+([\w$]+)|(?:const|let|var)\s+([\w$]+)\s*=\s*(?:async\s*)?(?:function|\([^)]*\)\s*=>|[\w$]+\s*=>)|(?!(?:if|for|while|switch|return|catch|else|do|try|with|new|await|throw)\b)(?:[\w<>[\],.?]+\s+)?([\w$]+)\s*\([^;=]*\)\s*(?::\s*[\w<>[\]|. ]+)?\{\s*$)/;
export const reperer = (fichier, texte) => texte.split('\n').flatMap((l, i) => { const m = l.length < 400 && DEFINIT.exec(l), nom = m && (m[1] || m[2] || m[3]); return nom ? [{ id: `${fichier}:${i + 1}`, nom, fichier, ligne: i + 1, appelable: !/^\s*(?:export\s+)?(?:default\s+)?(?:public\s+)?(?:class|interface|enum|struct|impl|trait|module)\b/.test(l) }] : []; });

// → { morceaux: [{ fichier, debut, fin, texte, entier, pourquoi }], lus: nombre de fichiers ouverts, jetons, avecCarte }
// budget : ce que le cerveau peut lire. Un petit fichier est donné entier ; d'un gros, seulement les fonctions utiles.
export function choisirMorceaux(projet, fichiers, demande, { carte = null, budget = 1300, max = 3 } = {}) {
  const avecCarte = !!carte;
  const q = motsDemande(demande), code = fichiers.filter(f => estCode(f) && !estTest(f) && !REGLAGES.test(f) && !/(?:^|\/)(?:dist|build|vendor)\/|\.min\.|\.d\.ts$/.test(f));
  const nomme = code.filter(f => new RegExp(`(?<![\\w.-])${f.split('/').pop().replace(/[.*+?^${}()|[\]\\]/g, '\\$&')}(?![\\w-])`, 'i').test(demande)); // « dans panier.mjs »
  const df = new Map(), textes = new Map(); let lus = 0, total0 = 1;
  const poids = m => (q.get(m) || 0) * Math.log(1 + total0 / (1 + (df.get(m) || 0)));
  const compter = l => { total0 = l.length; for (const m of q.keys()) df.set(m, l.filter(x => x.some(y => pareil(m, y))).length); };
  const score = l => { let n = 0; for (const m of q.keys()) if (l.some(y => pareil(m, y))) n += poids(m); return n; };
  const candidats = [], ouvrir = f => { if (!textes.has(f)) { textes.set(f, lire(projet, f)); lus++; } return textes.get(f); };
  if (!carte) { const symboles = code.slice(0, 2000).flatMap(f => reperer(f, ouvrir(f))); if (symboles.length) carte = { symboles, liens: new Map() }; }
  if (carte) {
    // Chaque fonction de la carte est notée sur son nom, son fichier et son texte (commentaires compris : ils disent souvent en français ce que le
    // nom dit en anglais). Une fonction appelée par une fonction bien notée, ou qui l'appelle, compte aussi : c'est l'intérêt de la carte
    // (sur 97 anciennes demandes de Dis Léo, le bon fichier est trouvé 47 fois avec elle, 43 sans, 31 avec l'ancienne recherche de mots).
    const ici = new Set(code), par = new Map(); for (const x of carte.symboles) if (ici.has(x.fichier)) (par.get(x.fichier) || par.set(x.fichier, []).get(x.fichier)).push(x);
    const l = []; for (const [f, xs] of par) { const t = ouvrir(f).split('\n'), mf = motsDe(f.replace(/\.\w+$/, '')); for (const x of xs) { const [a, b] = bornes(t, x.ligne); l.push({ x, nom: motsDe(x.nom), fichier: mf, corps: [...new Set(motsDe(t.slice(a - 1, Math.min(b, a + 120)).join(' ').slice(0, 8000)))] }); } }
    compter(l.map(e => [...e.nom, ...e.corps])); const base = new Map(l.map(e => [e.x.id, score(e.nom) * 1.5 + score(e.fichier) * .8 + score(e.corps) * .6]));
    for (const { x } of l) { let v = 0; for (const y of carte.liens.get(x.id) || []) v = Math.max(v, base.get(y) || 0); const n = base.get(x.id) + v * .6 + (nomme.includes(x.fichier) ? 50 : 0); if (n > 0) candidats.push({ fichier: x.fichier, ligne: x.ligne, nom: x.nom, note: n }); }
  } else {
    const l = code.slice(0, 2000).map(f => ({ f, t: ouvrir(f) })), m = l.map(x => [...new Set([...motsDe(x.f), ...motsDe(x.t.slice(0, 200_000))])]); compter(m);
    l.forEach((x, i) => { const n = score(m[i]) + score(motsDe(x.f.replace(/\.\w+$/, ''))) + (nomme.includes(x.f) ? 50 : 0); if (n > 0) candidats.push({ fichier: x.f, ligne: 0, nom: '', note: n }); });
  }
  candidats.sort((a, b) => b.note - a.note || a.fichier.localeCompare(b.fichier) || a.ligne - b.ligne);
  const morceaux = []; let total = 0;
  let choisis = 0; const poser = (fichier, debut, fin, entier, pourquoi) => { const texte = ouvrir(fichier).split('\n').slice(debut - 1, fin).join('\n'), n = jetons(texte) + 25; if (total + n > budget && (morceaux.length || n > budget * 1.3)) return false; if (morceaux.some(m => m.fichier === fichier && debut <= m.fin && fin >= m.debut)) return false; // jamais deux fois les mêmes lignes
    total += n; morceaux.push({ fichier, debut, fin, texte, entier, pourquoi }); return true; };
  const seuil = (candidats[0]?.note || 0) * .35;
  for (const c of candidats) {
    if (choisis >= max || c.note < seuil) break;
    if (morceaux.some(m => m.fichier === c.fichier && (m.entier || (c.ligne >= m.debut && c.ligne <= m.fin)))) continue;
    const t = ouvrir(c.fichier); if (!t.trim()) continue; const lignes = t.replace(/\n$/, '').split('\n');
    if (jetons(t) <= Math.min(700, budget * .6)) {
      const l = carte && jetons(t) > 130 ? parFonctions(lignes, carte.symboles.filter(x => x.fichier === c.fichier && x.appelable)) : [];
      if (l.length < 2) { if (poser(c.fichier, 1, lignes.length, true, c.nom)) choisis++; continue; }
      const n = morceaux.length; if (l.every(([d, f]) => poser(c.fichier, d, f, false, c.nom))) choisis++; else { for (const x of morceaux.splice(n)) total -= jetons(x.texte) + 25; } continue;
    }
    if (c.ligne) { if (poser(c.fichier, ...bornes(lignes, c.ligne), false, c.nom)) choisis++; continue; }
    // Sans carte, un gros fichier : les lignes autour des mots de la demande.
    let mieux = 0, ou = 1; for (let i = 0; i < lignes.length; i += 10) { const n = score(motsDe(lignes.slice(i, i + 40).join(' '))); if (n > mieux) { mieux = n; ou = i + 1; } }
    if (poser(c.fichier, ou, Math.min(lignes.length, ou + 39), false, '')) choisis++;
  }
  return { morceaux, lus, jetons: total, avecCarte };
}
// Les tests qui parlent déjà de ces fichiers : l'équipe en copie le style.
export function testsVoisins(projet, fichiers, morceaux) {
  const noms = [...new Set(morceaux.map(m => m.fichier.split('/').pop().replace(/\.\w+$/, '').toLowerCase()))], t = fichiers.filter(f => estTest(f) && estCode(f));
  return [...t.filter(f => noms.some(n => f.toLowerCase().includes(n))), ...t].filter((f, i, l) => l.indexOf(f) === i);
}
// Ce que seule la carte sait : qui, ailleurs dans le projet, se sert du premier morceau. Le cerveau évite alors de casser les autres.
export function quiSenSert(carte, morceaux) {
  const m = morceaux[0]; if (!carte || !m) return ''; const ids = new Map(carte.symboles.map(x => [x.id, x])), l = new Set();
  for (const x of carte.symboles) if (morceaux.some(y => y.fichier === m.fichier && y.fichier === x.fichier && x.ligne >= y.debut && x.ligne <= y.fin)) for (const id of carte.liens.get(x.id) || []) { const y = ids.get(id); if (y && y.fichier !== m.fichier && !estTest(y.fichier)) l.add(`${y.nom} (${y.fichier})`); }
  return l.size ? `Liés à ${m.fichier} ailleurs dans le projet : ${[...l].slice(0, 6).join(', ')}. Ne casse pas ce lien.` : '';
}
