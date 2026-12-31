// Séance 19 : un agent de l'équipe peut proposer un outil GRATUIT qui l'aiderait.
// Règles (le choix par défaut retenu pour la séance 19) :
//  - un agent ne propose QUE des outils du registre vérifié ci-dessous : outil déjà au catalogue
//    (src/modules/boutique.mjs CATALOGUE ou src/metiers.mjs OUTILS_METIERS), gratuit, avec licence
//    et source officielle vérifiées à la main ;
//  - on reprend TOUJOURS la fiche du catalogue : jamais un lien, un winget ou un serveur donnés par l'appelant ;
//  - un nom « presque pareil » (0llama, Ollama2…) est refusé : c'est peut-être un faux outil
//    (une seule règle anti-sosie pour tout Léo : approchant() dans src/modules/boutique.mjs) ;
//  - la proposition devient une carte « outils-proposes » : rien n'est installé sans ton oui,
//    et « Tout accepter » ne la touche jamais (voir PUBLICS dans moteur.mjs) ;
//  - tout ce qui est écarté est noté au journal du bureau, jamais transformé en carte.
import { CATALOGUE_TOUT, commandeVisible, estInstalle as installeSelon, cheminConfigClaude, approchant } from './modules/boutique.mjs';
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
// tant que quelqu'un n'a pas revérifié). Vérifié le 21 déc. 2026, sur la page citée dans « source » (VoiceStudio ajouté en séance 22, le même jour).
// Pas dans le registre (licence non confirmée sur une source officielle, ou pas entièrement gratuit) :
// jan, inkscape, kdenlive, qwen35-4b, qwen35-9b, office-mcp (licence FSL + Microsoft 365 payant), et tous les freemium.
export const REGISTRE = Object.freeze({
  ollama: { licence: 'MIT', source: 'https://github.com/ollama/ollama', domaines: ['ollama.com'], installation: 'winget install --id Ollama.Ollama' },
  lmstudio: { licence: 'Propriétaire (gratuit)', source: 'https://lmstudio.ai/pricing', installation: 'winget install --id ElementLabs.LMStudio' },
  uv: { licence: 'MIT OR Apache-2.0', source: 'https://docs.astral.sh/uv/reference/policies/license/', installation: 'winget install --id astral-sh.uv' },
  graphify: { licence: 'Apache-2.0', source: 'https://github.com/Graphify-Labs/graphify', installation: 'uv tool install graphifyy' }, // licence lue le 29 déc. 2026
  git: { licence: 'GPL-2.0-only', source: 'https://git-scm.com/about/', installation: 'winget install --id Git.Git' },
  blender: { licence: 'GPL-3.0-or-later', source: 'https://www.blender.org/about/license/', installation: 'winget install --id BlenderFoundation.Blender' },
  'blender-mcp': { licence: 'GPL-3.0-or-later', source: 'https://github.com/ahujasid/blender-mcp', installation: 'uvx mcp-for-blender' },
  'playwright-mcp': { licence: 'Apache-2.0', source: 'https://github.com/microsoft/playwright-mcp', installation: 'npx @playwright/mcp@latest' },
  context7: { licence: 'MIT', source: 'https://github.com/upstash/context7', installation: 'npx -y @upstash/context7-mcp' },
  krita: { licence: 'GPL-3.0', source: 'https://krita.org/en/about/license/', installation: 'winget install --id KDE.Krita' },
  gimp: { licence: 'GPL-3.0-or-later', source: 'https://www.gimp.org/docs/userfaq.html', installation: null },
  comfyui: { licence: 'GPL-3.0', source: 'https://github.com/Comfy-Org/ComfyUI', installation: null },
  voicestudio: { licence: 'AGPL-3.0', source: 'https://github.com/debpalash/VoiceStudio', installation: null },
  ffmpeg: { licence: 'LGPL-2.1-or-later (GPL-2.0-or-later avec les options GPL)', source: 'https://www.ffmpeg.org/legal.html', installation: 'winget install --id Gyan.FFmpeg' },
  obs: { licence: 'GPL-2.0-or-later', source: 'https://github.com/obsproject/obs-studio', domaines: ['obsproject.com'], installation: 'winget install --id OBSProject.OBSStudio' },
  vscode: { licence: 'Propriétaire (gratuit)', source: 'https://code.visualstudio.com/license', installation: 'winget install --id Microsoft.VisualStudioCode' },
  libreoffice: { licence: 'MPL-2.0', source: 'https://www.libreoffice.org/licenses/', installation: 'winget install --id TheDocumentFoundation.LibreOffice' },
  obsidian: { licence: 'Propriétaire (gratuit)', source: 'https://obsidian.md/license', installation: 'winget install --id Obsidian.Obsidian' },
  zotero: { licence: 'AGPL-3.0', source: 'https://www.zotero.org/support/licensing', installation: 'winget install --id DigitalScholar.Zotero' },
});

export const MODULE = 'outils-proposes';
const CLE = id => `outil-propose:${id}`;
const MAX_POURQUOI = 200;
const MAX_PAR_MISSION = 2;

// Les raisons de refus : des phrases fixes et très simples (elles s'affichent dans la bulle « J'ai écarté un outil »).
// Jamais le texte libre de l'appelant dans le journal.
export const RAISONS = Object.freeze({
  sansOutil: 'Je ne sais pas de quel outil il parle.',
  inconnu: 'Je ne connais pas cet outil.',
  approchant: 'Le nom ressemble à un vrai outil, mais ce n’en est pas un.',
  melange: 'Le nom et le code de l’outil ne vont pas ensemble.',
  payant: 'Cet outil n’est pas gratuit.',
  lien: 'Le lien de cet outil n’est pas le bon.',
  installation: 'La façon d’installer cet outil a changé : il faut revérifier.',
  agent: 'Je ne connais pas cet agent.',
  deja: 'Déjà proposé.',
  installe: 'Déjà installé.',
});

// La licence en mots simples, à côté de son code exact (la carte garde aussi le code dans donnees.licence).
export function licenceEnMots(licence) {
  const l = String(licence || '');
  if (!l) return 'à vérifier';
  if (/^propri[ée]taire/i.test(l)) return 'Gratuit, mais pas libre';
  return `Libre et gratuit (${l})`;
}

// Le catalogue de BASE seulement (jamais catalogue-perso.json, que d'autres IA peuvent remplir).
const base = () => CATALOGUE_TOUT();
const hote = u => { try { const h = new URL(u); return h.protocol === 'https:' ? h.hostname.toLowerCase().replace(/^www\./, '') : null; } catch { return null; } };
const dansDomaine = (h, d) => h === d || h.endsWith('.' + d);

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

// Le « pourquoi » d'un agent : nettoyé (clés, chemins), sans liens ni noms de domaine, sans caractères
// invisibles, une seule ligne, 200 caractères au plus.
const INVISIBLES = /[\u200b-\u200f\u202a-\u202e\u2066-\u2069\ufeff]/g;
export function pourquoiPropre(texte) {
  let t = String(texte ?? '').slice(0, 2000).replace(INVISIBLES, '');
  t = nettoyer(t); // clés et dossiers personnels déjà masqués ici
  t = t.replace(/\[([^\]]*)\]\([^)]*\)/g, '$1') // liens Markdown : on garde le texte (lui-même nettoyé ensuite)
    // chemins : Windows (C:\…, C:/…, \\serveur\…) et Unix (~/…, /home/…, /Users/…)
    .replace(/(?:\b[a-z]:[\\/]|\\\\)[^\s"'<>|]*/gi, '[chemin]')
    .replace(/(?:^|(?<=[\s("'=]))(?:~\/|\/home\/|\/Users\/)[^\s"'<>]*/g, '[chemin]')
    // adresses avec un protocole (https://, ftp://…) ou www.
    .replace(/\b(?:[a-z][a-z0-9+.-]*:\/\/|www\.)\S+/gi, '[lien]')
    // tout ce qui ressemble à un nom de domaine (mot.mot, la fin en lettres), avec son chemin éventuel
    .replace(/(?:[\p{L}\p{N}](?:[\p{L}\p{N}-]*[\p{L}\p{N}])?\.)+\p{L}{2,}(?![\p{L}\p{N}-])(?:[/:?#]\S*)?/gu, '[lien]')
    .replace(/[\r\n\t]+/g, ' ').replace(/\s{2,}/g, ' ').trim();
  const c = Array.from(t);
  return c.length > MAX_POURQUOI ? c.slice(0, MAX_POURQUOI - 1).join('') + '…' : t;
}

// Statuts d'une carte qui empêchent de reproposer le même outil (seul un échec permet de réessayer).
const BLOQUANTS = new Set(['attente', 'plus-tard', 'non', 'efface', 'en-cours', 'fait', 'oui', 'verifier', 'file']);
// Côté boutique (carte « outil:<id> ») : une carte faite n'empêche rien (l'outil a pu être désinstallé depuis).
const BLOQUANTS_BOUTIQUE = new Set(['attente', 'plus-tard', 'non', 'efface', 'en-cours', 'verifier', 'file']);
function dejaPropose(id) {
  return cartes().some(c => (c.cle === CLE(id) && BLOQUANTS.has(c.statut))
    || (c.module === 'boutique' && c.cle === 'outil:' + id && BLOQUANTS_BOUTIQUE.has(c.statut)));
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
      details: [`Licence : ${licenceEnMots(o.licence)}`, `Source officielle : ${o.source}`, 'Prix : gratuit', cmd ? `Commande : ${cmd}` : null].filter(Boolean),
      prix: 'gratuit', besoinReseau: o.type !== 'lien',
      donnees: { id: o.id, nom: o.nom, agent: qui.id, agentNom: qui.nom, licence: o.licence, licenceTexte: licenceEnMots(o.licence), source: o.source, type: o.type },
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
  // « Ma voix » seulement quand on veut LIRE ou PARLER avec sa voix clonée (pas « voix off », pas « à voix haute »).
  [/(lire|parler|lise|parle)\b.{0,20}ma voix|voix clon|clon\w* (de )?ma voix/i, 'voicestudio'],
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
