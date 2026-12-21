// Séance 22 : « Ma voix ». Léo lit ses réponses avec TA voix, clonée sur ton PC par VoiceStudio.
// VoiceStudio est une appli à part (AGPL-3.0) que tu installes toi-même : rien n'est livré dans Dis Léo.
// Règles :
//  - désactivé par défaut : rien ne se passe tant que tu n'as pas coché « Ma voix » dans les réglages ;
//  - Léo ne parle qu'à VoiceStudio sur CE PC : l'adresse 127.0.0.1 est écrite ici en dur, jamais lue
//    dans un réglage ni dans une variable. Seul le numéro de port se règle (1024 à 65535, sinon 3900) ;
//  - aucune redirection suivie, délais courts (sauf la synthèse elle-même), réponse de 30 Mo au plus ;
//  - si un proxy réseau est réglé pour Node sans exclure 127.0.0.1, Léo refuse de parler à VoiceStudio ;
//  - une seule synthèse à la fois (une autre peut attendre, la suivante est refusée) ;
//  - la session MCP est fermée (DELETE) à la fin de chaque échange ;
//  - Léo ne clone jamais ta voix et ne touche jamais à tes enregistrements : ça se fait dans VoiceStudio ;
//  - le son revient dans la réponse (base64) : Léo n'ouvre JAMAIS un fichier que VoiceStudio lui désigne,
//    et il vérifie lui-même que les octets sont bien un son WAV ou Ogg ;
//  - le texte lu et le son ne vont jamais dans un journal.
// Le serveur MCP de VoiceStudio parle en « Streamable HTTP » (JSON-RPC envoyé en POST, réponse en JSON ou en flux SSE).
import { mkdirSync, writeFileSync, readdirSync, lstatSync, unlinkSync } from 'node:fs';
import { join } from 'node:path';
import { randomBytes } from 'node:crypto';
import { lireJson, dossier } from './store.mjs';
import { noterErreur } from './journal.mjs';

// ---------- Constantes ----------
const HOTE = '127.0.0.1'; // en dur, exprès : jamais modifiable
export const PORT_DEFAUT = 3900;
export const PROTOCOLE = '2025-06-18';
// sante : chaque message de etat() et la fermeture ; ouverture : initialize + notifications/initialized
// dans lire() ; synthese : SEULEMENT generate_speech (une voix clonée peut être lente).
export const DELAIS = Object.freeze({ sante: 2000, ouverture: 5000, synthese: 120000 });
export const MAX_OCTETS = 30 * 1024 * 1024; // réponse lue au plus : 30 Mo
export const MAX_TEXTE = 2000;              // au-delà, Léo refuse (la page coupe avant, à la dernière phrase avant 2000)
export const MAX_FICHIERS = 20;             // on garde les 20 derniers sons
export const MAX_VOIX = 200;
const MAX_NOM = 80;
const ID_CLIENT = 'dis-leo';

// Messages FIXES, en mots simples : jamais le texte brut renvoyé par VoiceStudio.
export const MESSAGES = Object.freeze({
  inactif: 'Active d’abord « Ma voix » dans les réglages.',
  absent: 'VoiceStudio n’est pas ouvert sur ton PC.',
  vide: 'Il n’y a rien à lire.',
  long: `Le texte est trop long pour ta voix (${MAX_TEXTE} caractères au plus).`,
  lent: 'VoiceStudio a mis trop de temps à répondre.',
  gros: 'La réponse de VoiceStudio est trop grosse : je l’ai refusée.',
  refuse: 'VoiceStudio n’a pas pu lire ce texte.',
  pasDeSon: 'VoiceStudio n’a pas renvoyé de son que je sais lire.',
  ecriture: 'Je n’ai pas pu ranger le son sur ton PC.',
  proxy: 'Un proxy est réglé sur ce PC : je ne parle pas à VoiceStudio pour que ta voix reste chez toi.',
  occupe: 'Léo parle déjà, réessaie dans un instant.',
});

// ---------- Réglages ----------
// Un port : un entier de 1024 à 65535 (nombre, ou texte fait seulement de chiffres). Sinon : 3900.
export function portValide(p) {
  const n = typeof p === 'number' ? p : (typeof p === 'string' && /^\d{1,5}$/.test(p) ? Number(p) : NaN);
  return Number.isInteger(n) && n >= 1024 && n <= 65535 ? n : PORT_DEFAUT;
}
// Un nom (id) de profil de voix : tout texte imprimable, 120 caractères au plus. Sinon : null (refusé).
// Il ne part que comme argument JSON (profile_id) : aucun risque de commande ni de chemin.
export function profilValide(p) {
  if (typeof p !== 'string') return null;
  const t = p.trim();
  return /^[^\u0000-\u001f\u007f]{0,120}$/u.test(t) ? t : null;
}

// Node peut passer par un proxy (NODE_USE_ENV_PROXY). Si 127.0.0.1 n'est pas exclu (NO_PROXY),
// ta voix et ton texte sortiraient du PC : Léo refuse alors de parler à VoiceStudio.
export function proxyRisque(env = process.env) {
  const actif = /^(1|true)$/i.test(String(env?.NODE_USE_ENV_PROXY ?? '').trim());
  if (!actif) return false;
  const exclus = `${env?.NO_PROXY ?? ''},${env?.no_proxy ?? ''}`.split(/[\s,]+/).map(x => x.trim()).filter(Boolean);
  return !exclus.some(x => x === '*' || x === HOTE || x.startsWith(HOTE + ':'));
}
// L'adresse du serveur MCP : TOUJOURS 127.0.0.1, seul le port change. (La barre finale compte.)
export const adresse = port => `http://${HOTE}:${portValide(port)}/mcp/`;

// config.json → { active, profil, port }. Un réglage d'hôte, s'il existait, est ignoré.
export function reglagesVoix() {
  const v = (lireJson('config.json', {}) || {}).voix || {};
  return { active: v.active === true, profil: profilValide(v.profil) ?? '', port: portValide(v.port) };
}

// Fusionne un réglage reçu de la page (liste blanche) dans l'objet voix existant. Les champs inconnus sont ignorés.
export function fusionnerReglage(ancien, recu) {
  const v = { active: ancien?.active === true, profil: profilValide(ancien?.profil) ?? '', port: portValide(ancien?.port) };
  if (!recu || typeof recu !== 'object' || Array.isArray(recu)) return v;
  if (typeof recu.active === 'boolean') v.active = recu.active;
  if (recu.profil !== undefined) { const p = profilValide(recu.profil); if (p !== null) v.profil = p; }
  if (recu.port !== undefined && Number.isInteger(recu.port) && recu.port >= 1024 && recu.port <= 65535) v.port = recu.port;
  return v;
}

// ---------- Petit client MCP « Streamable HTTP » ----------
class ErreurVoix extends Error { constructor(code) { super(code); this.code = code; } }

const longueurAnnoncee = async (rep, max) => {
  const lg = Number(rep.headers.get('content-length'));
  if (Number.isFinite(lg) && lg > max) { try { await rep.body?.cancel(); } catch { /* déjà fermé */ } throw new ErreurVoix('gros'); }
};

// Lit le corps de la réponse en comptant les octets : au-delà de MAX_OCTETS, on coupe et on refuse.
async function lireCorps(rep, max) {
  await longueurAnnoncee(rep, max);
  if (!rep.body) return '';
  const lecteur = rep.body.getReader(), morceaux = []; let total = 0;
  for (;;) {
    const { done, value } = await lecteur.read();
    if (done) break;
    total += value.byteLength;
    if (total > max) { try { await lecteur.cancel(); } catch { /* déjà fermé */ } throw new ErreurVoix('gros'); }
    morceaux.push(value);
  }
  return Buffer.concat(morceaux.map(m => Buffer.from(m.buffer, m.byteOffset, m.byteLength))).toString('utf8');
}

// Un flux SSE : des événements séparés par une ligne vide, chacun avec des lignes « data: … ».
export function messagesSse(texte) {
  const msgs = [];
  for (const bloc of String(texte).split(/\r?\n\r?\n/)) {
    const data = bloc.split(/\r?\n/).filter(l => l.startsWith('data:')).map(l => l.slice(5).replace(/^ /, '')).join('\n');
    if (!data) continue;
    try { msgs.push(JSON.parse(data)); } catch { /* événement illisible : ignoré */ }
  }
  return msgs;
}

const bonMessage = (msgs, id) => msgs.find(x => x && typeof x === 'object' && x.id === id) || null;

// Lit un flux SSE événement par événement : dès que la réponse au bon id arrive, on coupe le flux
// (le serveur peut le garder ouvert). Toujours 30 Mo au plus.
async function lireSse(rep, max, id) {
  await longueurAnnoncee(rep, max);
  if (!rep.body) return null;
  const lecteur = rep.body.getReader(), dec = new TextDecoder();
  let tampon = '', total = 0;
  try {
    for (;;) {
      const { done, value } = await lecteur.read();
      if (done) return bonMessage(messagesSse(tampon + dec.decode()), id);
      total += value.byteLength;
      if (total > max) throw new ErreurVoix('gros');
      tampon += dec.decode(value, { stream: true });
      const blocs = tampon.split(/\r?\n\r?\n/);
      tampon = blocs.pop(); // le dernier bloc n'est peut-être pas fini
      const m = bonMessage(messagesSse(blocs.join('\n\n')), id);
      if (m) return m;
    }
  } finally {
    try { await lecteur.cancel(); } catch { /* déjà fermé */ }
  }
}

// Un identifiant de session acceptable : caractères visibles seulement, 200 au plus.
const sessionPropre = s => (typeof s === 'string' && /^[\x21-\x7e]{1,200}$/.test(s) ? s : null);
const erreurReseau = e => new ErreurVoix(e?.name === 'TimeoutError' || e?.name === 'AbortError' ? 'lent' : 'absent');

// Un client MCP : ouvrir (initialize + notifications/initialized), appeler des outils, fermer (DELETE).
// Chaque envoi reçoit son propre délai.
function client({ port, fetch: f = globalThis.fetch, delais }) {
  const url = adresse(port);
  let session = null, prochain = 1;
  const entetes = () => {
    const e = { 'Content-Type': 'application/json', Accept: 'application/json, text/event-stream', 'X-OmniVoice-Client-Id': ID_CLIENT, 'MCP-Protocol-Version': PROTOCOLE };
    if (session) e['Mcp-Session-Id'] = session;
    return e;
  };
  const envoyer = async (message, attendReponse, delaiMs) => {
    let rep;
    try {
      rep = await f(url, { method: 'POST', headers: entetes(), body: JSON.stringify(message), redirect: 'error', signal: AbortSignal.timeout(delaiMs) });
    } catch (e) { throw erreurReseau(e); }
    const s = sessionPropre(rep.headers.get('mcp-session-id'));
    if (s && !session) session = s;
    if (!attendReponse) { try { await rep.body?.cancel(); } catch { /* déjà fermé */ } return null; }
    const type = String(rep.headers.get('content-type') || '').toLowerCase();
    let m;
    try {
      if (rep.ok && type.includes('text/event-stream')) m = await lireSse(rep, MAX_OCTETS, message.id);
      else {
        const texte = await lireCorps(rep, MAX_OCTETS);
        if (!rep.ok) throw new ErreurVoix('refuse');
        let msgs; try { const j = JSON.parse(texte); msgs = Array.isArray(j) ? j : [j]; } catch { msgs = []; }
        m = bonMessage(msgs, message.id);
      }
    } catch (e) { if (e instanceof ErreurVoix) throw e; throw erreurReseau(e); }
    if (!m || m.error) throw new ErreurVoix('refuse');
    return m.result;
  };
  return {
    ouvrir: async delaiMs => {
      await envoyer({ jsonrpc: '2.0', id: prochain++, method: 'initialize', params: { protocolVersion: PROTOCOLE, capabilities: {}, clientInfo: { name: 'Dis Léo', version: '1' } } }, true, delaiMs);
      await envoyer({ jsonrpc: '2.0', method: 'notifications/initialized' }, false, delaiMs);
    },
    outil: async (name, args, delaiMs) => {
      const r = await envoyer({ jsonrpc: '2.0', id: prochain++, method: 'tools/call', params: { name, arguments: args ?? {} } }, true, delaiMs);
      if (!r || typeof r !== 'object' || r.isError) throw new ErreurVoix('refuse');
      return r;
    },
    // Ferme la session côté VoiceStudio. Délai court, erreurs ignorées.
    fermer: async () => {
      if (!session) return;
      const e = entetes(); delete e['Content-Type'];
      try {
        const rep = await f(url, { method: 'DELETE', headers: e, redirect: 'error', signal: AbortSignal.timeout(delais.sante) });
        try { await rep.body?.cancel(); } catch { /* déjà fermé */ }
      } catch { /* VoiceStudio fermé ou lent : tant pis */ }
      session = null;
    },
  };
}

// ---------- Lecture défensive des réponses ----------
// Le contenu d'un résultat d'outil, en objet : structuredContent, sinon le premier texte JSON.
function donneesDe(r) {
  if (r?.structuredContent && typeof r.structuredContent === 'object') return r.structuredContent;
  for (const c of Array.isArray(r?.content) ? r.content : []) {
    if (c?.type === 'text' && typeof c.text === 'string') { try { return JSON.parse(c.text); } catch { /* pas du JSON */ } }
  }
  return null;
}
const court = (t, n = MAX_NOM) => { const c = Array.from(String(t).replace(/[\u0000-\u001f\u007f]/g, ' ').trim()); return c.length > n ? c.slice(0, n).join('') : c.join(''); };

// list_voices → [{ id, nom }] (200 au plus ; noms coupés à 80 caractères, ids jamais coupés).
export function voixDe(r) {
  const d = donneesDe(r);
  const l = Array.isArray(d) ? d : Array.isArray(d?.voices) ? d.voices : Array.isArray(d?.profiles) ? d.profiles : [];
  const res = [];
  for (const v of l) {
    if (res.length >= MAX_VOIX) break;
    if (!v || typeof v !== 'object') continue;
    const brut = [v.id, v.profile_id, v.voice_id].find(x => typeof x === 'string' || typeof x === 'number');
    // L'id n'est JAMAIS coupé ni retouché : s'il n'est pas un profil valide tel quel, la voix est écartée.
    const id = brut === undefined ? '' : String(brut);
    if (!id || profilValide(id) !== id) continue;
    const nom = [v.name, v.nom, v.label].find(x => typeof x === 'string' && x.trim()) ?? id;
    res.push({ id, nom: court(nom) }); // seul le nom affiché peut être coupé
  }
  return res;
}

// Les octets d'un son : WAV (RIFF....WAVE) ou Ogg (OggS). L'extension vient des octets, jamais du serveur.
export function formatDe(octets) {
  if (!Buffer.isBuffer(octets) || octets.length < 12) return null;
  if (octets.toString('latin1', 0, 4) === 'RIFF' && octets.toString('latin1', 8, 12) === 'WAVE') return 'wav';
  if (octets.toString('latin1', 0, 4) === 'OggS') return 'ogg';
  return null;
}
const B64 = /^[A-Za-z0-9+/_-]+={0,2}$/;
function decoder(b64) {
  if (typeof b64 !== 'string') return null;
  const t = b64.replace(/^data:audio\/[\w.+-]+;base64,/i, '').replace(/\s+/g, '');
  if (t.length < 16 || !B64.test(t)) return null;
  const o = Buffer.from(t, 'base64');
  return formatDe(o) ? o : null;
}
// Trouve le son dans le résultat de generate_speech. Un chemin de fichier ou une adresse renvoyés
// par le serveur ne sont JAMAIS suivis : seuls les octets inclus dans la réponse comptent.
export function sonDe(r) {
  for (const c of Array.isArray(r?.content) ? r.content : []) {
    if (c?.type === 'audio') { const o = decoder(c.data); if (o) return o; }
    if (c?.type === 'resource' && c.resource && typeof c.resource === 'object') { const o = decoder(c.resource.blob); if (o) return o; }
  }
  const d = donneesDe(r);
  if (d && typeof d === 'object' && !Array.isArray(d)) {
    for (const k of ['audio_base64', 'audio', 'data', 'blob']) { const o = decoder(d[k]); if (o) return o; }
  }
  return null;
}

// ---------- Les sons rangés sur le PC ----------
export const dossierVoix = () => join(dossier(), 'pieces', 'voix');
const NOM_SON = /^leo-[\w-]+\.(wav|ogg)$/;

// Garde seulement les MAX_FICHIERS plus récents de CE dossier (fichiers « leo-….wav/ogg » seulement).
// nouveau : le nom du son qu'on vient d'écrire, toujours gardé (même s'il a la même date qu'un autre).
export function ranger(d = dossierVoix(), garder = MAX_FICHIERS, nouveau = null) {
  let noms; try { noms = readdirSync(d); } catch { return 0; }
  const sons = [];
  for (const n of noms) {
    if (!NOM_SON.test(n) || n === nouveau) continue;
    try { const s = lstatSync(join(d, n)); if (s.isFile()) sons.push({ n, t: s.mtimeMs }); } catch { /* parti entre-temps */ }
  }
  sons.sort((a, b) => b.t - a.t || (a.n < b.n ? 1 : -1)); // le plus récent d'abord
  let retires = 0;
  for (const { n } of sons.slice(Math.max(0, nouveau ? garder - 1 : garder))) { try { unlinkSync(join(d, n)); retires++; } catch { /* verrouillé : on réessaiera */ } }
  return retires;
}

// Le dossier des sons doit être un VRAI dossier : un lien symbolique ou un fichier à sa place → refus.
function verifierDossier(d) {
  let s; try { s = lstatSync(d); } catch { return; } // absent : on le crée
  if (s.isSymbolicLink() || !s.isDirectory()) throw new Error('dossier voix suspect');
}
function enregistrer(octets, format) {
  const d = dossierVoix();
  verifierDossier(d);
  mkdirSync(d, { recursive: true });
  verifierDossier(d);
  const nom = `leo-${Date.now()}-${randomBytes(4).toString('hex')}.${format}`, chemin = join(d, nom);
  writeFileSync(chemin, octets, { flag: 'wx' }); // jamais par-dessus un fichier existant
  ranger(d, MAX_FICHIERS, nom);
  return chemin;
}

// ---------- Ce que voit la page ----------
const messageDe = e => MESSAGES[e?.code] || MESSAGES.refuse;

// État de « Ma voix » : réglages + VoiceStudio joignable ? + ses voix.
export async function etat({ fetch: f, delais = {}, env = process.env } = {}) {
  const r = reglagesVoix(), d = { ...DELAIS, ...delais };
  const base = { ...r, disponible: false, voix: [], message: MESSAGES.absent };
  if (proxyRisque(env)) return { ...base, message: MESSAGES.proxy };
  const mcp = client({ port: r.port, fetch: f, delais: d });
  try {
    await mcp.ouvrir(d.sante);
    await mcp.outil('check_health', {}, d.sante);
    let voix = [];
    try { voix = voixDe(await mcp.outil('list_voices', {}, d.sante)); } catch { /* la santé suffit pour dire « disponible » */ }
    return { ...base, disponible: true, voix, message: '' };
  } catch (e) {
    return { ...base, message: e?.code === 'lent' || e?.code === 'gros' ? messageDe(e) : MESSAGES.absent };
  } finally {
    await mcp.fermer();
  }
}

// Une seule synthèse à la fois : une lecture en cours + une au plus qui attend ; au-delà, refus.
let file = Promise.resolve(), lectures = 0;

// Lit un texte avec ta voix. Renvoie { ok:true, chemin, format } ou { ok:false, message }.
export async function lire(texte, { fetch: f, delais = {}, env = process.env } = {}) {
  const r = reglagesVoix();
  if (!r.active) return { ok: false, message: MESSAGES.inactif };
  const t = typeof texte === 'string' ? texte.trim() : '';
  if (!t) return { ok: false, message: MESSAGES.vide };
  if (Array.from(t).length > MAX_TEXTE) return { ok: false, message: MESSAGES.long };
  if (proxyRisque(env)) return { ok: false, message: MESSAGES.proxy };
  if (lectures >= 2) return { ok: false, message: MESSAGES.occupe };
  lectures++;
  const tour = file.then(() => synthese(t, r, f, { ...DELAIS, ...delais }));
  file = tour.catch(() => {});
  try { return await tour; } finally { lectures--; }
}

async function synthese(t, r, f, d) {
  const mcp = client({ port: r.port, fetch: f, delais: d });
  try {
    await mcp.ouvrir(d.ouverture);
    const args = { text: t, language: 'fr', format: 'wav' };
    if (r.profil) args.profile_id = r.profil;
    const son = sonDe(await mcp.outil('generate_speech', args, d.synthese));
    if (!son) return { ok: false, message: MESSAGES.pasDeSon };
    const format = formatDe(son);
    let chemin;
    try { chemin = enregistrer(son, format); }
    catch { noterErreur('voix', 'Son non enregistré'); return { ok: false, message: MESSAGES.ecriture }; }
    return { ok: true, chemin, format };
  } catch (e) {
    // Le journal ne garde qu'un code fixe : jamais le texte lu, jamais la réponse du serveur.
    if (!(e instanceof ErreurVoix)) noterErreur('voix', 'Lecture impossible');
    return { ok: false, message: messageDe(e) };
  } finally {
    await mcp.fermer();
  }
}
