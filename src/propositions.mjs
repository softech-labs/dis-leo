// Séance 19 : un agent de l'équipe peut proposer un outil GRATUIT qui l'aiderait.
// Règles (le choix par défaut retenu pour la séance 19) :
//  - un agent ne propose QUE des outils du registre vérifié ci-dessous : outil déjà au catalogue
//    (src/modules/boutique.mjs CATALOGUE ou src/metiers.mjs OUTILS_METIERS), gratuit, avec licence
//    et source officielle vérifiées à la main ;
//  - on reprend TOUJOURS la fiche du catalogue : jamais un lien, un winget ou un serveur donnés par l'appelant ;
//  - un nom « presque pareil » (0llama, Ollama2…) est refusé : c'est peut-être un faux outil ;
//  - la proposition devient une carte « outils-proposes » : rien n'est installé sans ton oui,
//    et « Tout accepter » ne la touche jamais (voir PUBLICS dans moteur.mjs) ;
//  - tout ce qui est écarté est noté au journal du bureau, jamais transformé en carte.
import { CATALOGUE_TOUT, commandeVisible, estInstalle as installeSelon, cheminConfigClaude } from './modules/boutique.mjs';
import { serveursConnus } from './client-mcp.mjs';
import { CATALOGUE as AGENTS, sousAgents } from './agents.mjs';
import { EN_LIGNE } from './ia.mjs';
import { ajouterCartes, cartes, lireJson } from './store.mjs';
import { noter } from './bureau.mjs';
import { nettoyer } from './journal.mjs';

// ---------- Le registre vérifié ----------
// id du catalogue → licence (identifiant SPDX, ou « Propriétaire (gratuit) »), source officielle (https)
// où la licence a été lue, domaines où le lien du catalogue a le droit d'être, et la commande
// d'installation telle qu'elle a été vérifiée (si le catalogue change, l'outil n'est plus proposable
// tant que quelqu'un n'a pas revérifié). Vérifié le 21 déc. 2026, sur la page citée dans « source ».
// Pas dans le registre (licence non confirmée sur une source officielle, ou pas entièrement gratuit) :
// jan, inkscape, kdenlive, qwen35-4b, qwen35-9b, office-mcp (licence FSL + Microsoft 365 payant), et tous les freemium.
export const REGISTRE = Object.freeze({
  ollama: { licence: 'MIT', source: 'https://github.com/ollama/ollama', domaines: ['ollama.com'], installation: 'winget install --id Ollama.Ollama' },
  lmstudio: { licence: 'Propriétaire (gratuit)', source: 'https://lmstudio.ai/pricing', installation: 'winget install --id ElementLabs.LMStudio' },
  uv: { licence: 'MIT OR Apache-2.0', source: 'https://docs.astral.sh/uv/reference/policies/license/', installation: 'winget install --id astral-sh.uv' },
  git: { licence: 'GPL-2.0-only', source: 'https://git-scm.com/about/', installation: 'winget install --id Git.Git' },
  blender: { licence: 'GPL-3.0-or-later', source: 'https://www.blender.org/about/license/', installation: 'winget install --id BlenderFoundation.Blender' },
  'blender-mcp': { licence: 'GPL-3.0-or-later', source: 'https://github.com/ahujasid/blender-mcp', installation: 'uvx mcp-for-blender' },
  'playwright-mcp': { licence: 'Apache-2.0', source: 'https://github.com/microsoft/playwright-mcp', installation: 'npx @playwright/mcp@latest' },
  context7: { licence: 'MIT', source: 'https://github.com/upstash/context7', installation: 'npx -y @upstash/context7-mcp' },
  krita: { licence: 'GPL-3.0-only', source: 'https://krita.org/de/about/license', installation: 'winget install --id KDE.Krita' },
  gimp: { licence: 'GPL-3.0-or-later', source: 'https://www.gimp.org/docs/userfaq.html', installation: null },
  comfyui: { licence: 'GPL-3.0', source: 'https://github.com/comfyanonymous/ComfyUI', installation: null },
  ffmpeg: { licence: 'LGPL-2.1-or-later (GPL-2.0-or-later avec les options GPL)', source: 'https://www.ffmpeg.org/legal.html', installation: 'winget install --id Gyan.FFmpeg' },
  obs: { licence: 'GPL-2.0', source: 'https://obsproject.com/help', installation: 'winget install --id OBSProject.OBSStudio' },
  vscode: { licence: 'Propriétaire (gratuit)', source: 'https://code.visualstudio.com/license', installation: 'winget install --id Microsoft.VisualStudioCode' },
  libreoffice: { licence: 'MPL-2.0', source: 'https://www.libreoffice.org/licenses/', installation: 'winget install --id TheDocumentFoundation.LibreOffice' },
  obsidian: { licence: 'Propriétaire (gratuit)', source: 'https://obsidian.md/license', installation: 'winget install --id Obsidian.Obsidian' },
  zotero: { licence: 'AGPL-3.0', source: 'https://www.zotero.org/support/licensing', installation: 'winget install --id DigitalScholar.Zotero' },
});

export const MODULE = 'outils-proposes';
const CLE = id => `outil-propose:${id}`;
const MAX_POURQUOI = 200;
const MAX_PAR_MISSION = 2;

// Les raisons de refus : des phrases fixes (jamais le texte libre de l'appelant dans le journal).
export const RAISONS = Object.freeze({
  sansOutil: 'Outil non désigné.',
  inconnu: 'Outil absent du registre vérifié.',
  approchant: 'Nom ou identifiant proche d’un outil connu, mais pas exact : refusé (faux outil possible).',
  melange: 'L’identifiant et le nom désignent deux outils différents.',
  payant: 'Seuls les outils gratuits peuvent être proposés.',
  lien: 'Le lien du catalogue ne correspond pas à la source officielle vérifiée.',
  installation: 'La commande d’installation a changé depuis la vérification.',
  agent: 'Agent inconnu.',
  deja: 'Déjà proposé, refusé ou en cours.',
  installe: 'Déjà installé.',
});

// Le catalogue de BASE seulement (jamais catalogue-perso.json, que d'autres IA peuvent remplir).
const base = () => CATALOGUE_TOUT();
const hote = u => { try { const h = new URL(u); return h.protocol === 'https:' ? h.hostname.toLowerCase().replace(/^www\./, '') : null; } catch { return null; } };
const dansDomaine = (h, d) => h === d || h.endsWith('.' + d);
const simple = s => String(s ?? '').toLowerCase().normalize('NFD').replace(/[\u0300-\u036f]/g, '').replace(/[^a-z0-9]/g, '');

// Distance d'édition (petite, pour repérer « 0llama », « olama », « Ollama2 »).
function distance(a, b) {
  if (Math.abs(a.length - b.length) > 2) return 3;
  const d = Array.from({ length: a.length + 1 }, (_, i) => [i, ...Array(b.length).fill(0)]);
  for (let j = 1; j <= b.length; j++) d[0][j] = j;
  for (let i = 1; i <= a.length; i++) for (let j = 1; j <= b.length; j++)
    d[i][j] = Math.min(d[i - 1][j] + 1, d[i][j - 1] + 1, d[i - 1][j - 1] + (a[i - 1] === b[j - 1] ? 0 : 1));
  return d[a.length][b.length];
}
// Le texte ressemble à un outil connu sans être exact (homoglyphes, chiffres à la place de lettres, accents…).
function approchant(texte) {
  const s = simple(texte).replace(/0/g, 'o').replace(/1/g, 'l').replace(/3/g, 'e').replace(/5/g, 's');
  if (!s) return false;
  return base().some(o => [o.id, o.nom].some(x => { const k = simple(x); return k && (k === s || (s.length >= 4 && distance(s, k) <= 2) || (k.length >= 4 && (s.includes(k) || k.includes(s)))); }));
}

// ---------- Les agents connus ----------
// Catalogue d'agents, sous-agents partagés (.claude/agents), agents créés par toi, cerveaux branchés.
export function agentConnu(id) {
  if (typeof id !== 'string' || !id || id.length > 80) return null;
  const a = AGENTS.find(x => x.id === id);
  if (a) return { id, nom: a.nom };
  try { const s = sousAgents().find(x => x.id === id); if (s) return { id, nom: s.nom }; } catch { /* dossier illisible */ }
  try { const p = (lireJson('agents.json', {})?.perso || []).find(x => x?.id === id); if (p) return { id, nom: String(p.nom || id) }; } catch { /* fichier abîmé */ }
  if (id === 'cerveau-local') return { id, nom: 'IA de ton PC' };
  const c = id.startsWith('cerveau-') ? EN_LIGNE.find(x => 'cerveau-' + x.id === id) : null;
  if (c) return { id, nom: c.nom.replace(/\s*\(.*\)/, '') };
  return null;
}

// ---------- Vérifier un outil ----------
// outil : un id, un nom, ou un objet { id, nom } (tous les autres champs sont ignorés).
// Renvoie { ok, outil, raison } ; outil = fiche du catalogue + licence + source.
export function verifier({ outil, agent } = {}) {
  const refus = raison => ({ ok: false, outil: null, raison });
  if (agent !== undefined && !agentConnu(agent)) return refus(RAISONS.agent);
  let id = null, nom = null;
  if (typeof outil === 'string') { id = outil; nom = outil; }
  else if (outil && typeof outil === 'object') { id = typeof outil.id === 'string' ? outil.id : null; nom = typeof outil.nom === 'string' ? outil.nom : null; }
  if ((!id || !id.trim()) && (!nom || !nom.trim())) return refus(RAISONS.sansOutil);
  if ((id && id.length > 80) || (nom && nom.length > 80)) return refus(RAISONS.inconnu);
  const parId = id ? base().find(o => o.id === id) : null;
  const parNom = nom ? base().find(o => o.nom.toLowerCase() === nom.trim().toLowerCase()) : null;
  let fiche;
  if (typeof outil === 'string') fiche = parId || parNom;
  else {
    if (id && !parId) return refus(approchant(id) ? RAISONS.approchant : RAISONS.inconnu);
    if (nom && !parNom) return refus(approchant(nom) ? RAISONS.approchant : RAISONS.inconnu);
    if (parId && parNom && parId.id !== parNom.id) return refus(RAISONS.melange);
    fiche = parId || parNom;
  }
  if (!fiche) return refus(approchant(id || nom) ? RAISONS.approchant : RAISONS.inconnu);
  const r = Object.hasOwn(REGISTRE, fiche.id) ? REGISTRE[fiche.id] : null;
  if (!r) return refus(RAISONS.inconnu);
  if (fiche.prix !== 'gratuit') return refus(RAISONS.payant);
  const hLien = hote(fiche.lien), hSource = hote(r.source);
  if (!hLien || !hSource || ![hSource, ...(r.domaines || [])].some(d => dansDomaine(hLien, d))) return refus(RAISONS.lien);
  if ((commandeVisible(fiche) ?? null) !== r.installation) return refus(RAISONS.installation);
  return { ok: true, outil: { ...fiche, licence: r.licence, source: r.source }, raison: '' };
}

// Le registre, pour l'écran (et les agents) : ce qu'on a le droit de proposer.
export function registre() {
  return Object.keys(REGISTRE).map(id => verifier({ outil: { id } })).filter(v => v.ok)
    .map(({ outil: o }) => ({ id: o.id, nom: o.nom, licence: o.licence, source: o.source, type: o.type }));
}

// Par défaut, « déjà installé ? » ne lance aucune commande : on lit seulement la config de Claude Desktop (outils MCP).
function installeParDefaut(fiche) {
  try { return installeSelon(fiche, { commandes: {}, apps: {}, chemins: {}, modeles: [], mcp: serveursConnus(cheminConfigClaude()) }); }
  catch { return false; }
}

// Le « pourquoi » d'un agent : nettoyé (clés, chemins), sans liens, une seule ligne, 200 caractères au plus.
export function pourquoiPropre(texte) {
  let t = nettoyer(String(texte ?? '').slice(0, 2000));
  t = t.replace(/\[([^\]]*)\]\([^)]*\)/g, '$1') // liens Markdown : on garde le texte
    .replace(/\b(?:[a-z][a-z0-9+.-]*:\/\/|www\.)\S+/gi, '') // adresses
    .replace(/\b[\w.-]+\.(?:com|net|org|io|ai|dev|app|xyz|ru|cn|info|biz|top|me)\b\S*/gi, '') // domaines nus
    .replace(/[\r\n\t]+/g, ' ').replace(/\s{2,}/g, ' ').trim();
  const c = Array.from(t);
  return c.length > MAX_POURQUOI ? c.slice(0, MAX_POURQUOI - 1).join('') + '…' : t;
}

// Statuts d'une carte qui empêchent de reproposer le même outil (seul un échec permet de réessayer).
const BLOQUANTS = new Set(['attente', 'plus-tard', 'non', 'efface', 'en-cours', 'fait', 'oui', 'verifier', 'file']);
function dejaPropose(id) {
  return cartes().some(c => (c.cle === CLE(id) && BLOQUANTS.has(c.statut))
    || (c.module === 'boutique' && c.cle === 'outil:' + id && ['attente', 'plus-tard', 'non', 'efface', 'en-cours', 'verifier', 'file'].includes(c.statut)));
}

// ---------- Proposer ----------
// { agent, outil, pourquoi } → { ok, carte?, outil?, raison? }. Ne lève jamais d'erreur.
// deps.estInstalle(fiche) : injectable (tests) ; par défaut, aucune commande système.
export function proposerOutil({ agent, outil, pourquoi } = {}, deps = {}) {
  try {
    const qui = agentConnu(agent);
    const ecarter = raison => {
      noter({ qui: qui?.id || 'leo-chef', nom: qui?.nom || 'Léo', quoi: 'outil-ecarte', statut: 'ecarte', texte: raison });
      return { ok: false, raison };
    };
    if (!qui) return ecarter(RAISONS.agent);
    const v = verifier({ outil });
    if (!v.ok) return ecarter(v.raison);
    const o = v.outil;
    // Déjà proposé ou déjà installé : rien, sans bruit dans le journal.
    if (dejaPropose(o.id)) return { ok: false, raison: RAISONS.deja };
    const installe = typeof deps.estInstalle === 'function' ? deps.estInstalle : installeParDefaut;
    let dejaLa = false; try { dejaLa = !!installe(o); } catch { dejaLa = false; }
    if (dejaLa) return { ok: false, raison: RAISONS.installe };
    const cmd = commandeVisible(o);
    const [carte] = ajouterCartes([{
      module: MODULE, cle: CLE(o.id),
      titre: `${qui.nom} te propose ${o.nom}`,
      resume: pourquoiPropre(pourquoi) || o.pourquoi,
      details: [`Licence : ${o.licence}`, `Source officielle : ${o.source}`, 'Prix : gratuit', cmd ? `Commande : ${cmd}` : null].filter(Boolean),
      prix: 'gratuit', besoinReseau: o.type !== 'lien',
      donnees: { id: o.id, nom: o.nom, agent: qui.id, agentNom: qui.nom, licence: o.licence, source: o.source, type: o.type },
    }]);
    if (!carte) return { ok: false, raison: RAISONS.deja };
    noter({ qui: qui.id, nom: qui.nom, quoi: 'outil-propose', statut: 'attente', texte: o.nom });
    return { ok: true, carte, outil: { id: o.id, nom: o.nom, licence: o.licence, source: o.source, type: o.type } };
  } catch {
    return { ok: false, raison: 'Proposition impossible pour le moment.' };
  }
}

// ---------- Depuis les « MANQUE : … » d'une mission ----------
// Mots-clés simples → un outil du registre. Le premier mot reconnu l'emporte.
export const MOTS_OUTILS = Object.freeze([
  [/navigat|site web|sites web|page web|pages web|formulaire|naviguer/i, 'playwright-mcp'],
  [/\b3d\b|blender|mod[ée]lisation/i, 'blender'],
  [/enregistr\w* (l'|l’)?[ée]cran|capture vid[ée]o|\bstream|en direct/i, 'obs'],
  [/vid[ée]o|montage|sous-titr/i, 'ffmpeg'],
  [/retouche|photo/i, 'gimp'],
  [/image|dessin|illustr|peinture|visuel/i, 'krita'],
  [/ia locale|hors[- ]ligne|sans internet|mod[èe]le local/i, 'ollama'],
  [/\bgit\b|versions? du code|historique du code|suivi des versions/i, 'git'],
  [/python/i, 'uv'],
  [/documentation|doc(?:s)? [àa] jour|biblioth[èe]que de code/i, 'context7'],
  [/bibliograph|citation|r[ée]f[ée]rences/i, 'zotero'],
  [/bureautique|tableur|traitement de texte|\bword\b|\bexcel\b|powerpoint/i, 'libreoffice'],
  [/prise de notes|\bnotes\b/i, 'obsidian'],
  [/[ée]diteur de code/i, 'vscode'],
]);
export function outilPour(manque) {
  const t = String(manque || '');
  for (const [re, id] of MOTS_OUTILS) if (re.test(t)) return id;
  return null;
}

// Au plus 2 propositions par mission. Renvoie la liste des résultats de proposerOutil (réussis ou non).
export function depuisBesoins(mission, deps = {}) {
  const res = [];
  try {
    const vus = new Set();
    for (const b of Array.isArray(mission?.besoins) ? mission.besoins : []) {
      if (res.filter(r => r.ok).length >= MAX_PAR_MISSION) break;
      const id = outilPour(b?.manque);
      if (!id || vus.has(id)) continue;
      vus.add(id);
      // L'id de l'agent : on le retrouve dans les étapes de la mission (le besoin ne garde que son nom).
      const e = (Array.isArray(mission.etapes) ? mission.etapes : []).find(x => x?.agent?.nom === b.agent);
      const agent = e?.agent?.id;
      if (!agent) continue;
      res.push(proposerOutil({ agent, outil: id, pourquoi: b.manque }, deps));
    }
  } catch { /* une mission ne casse jamais à cause d'une proposition */ }
  return res;
}
