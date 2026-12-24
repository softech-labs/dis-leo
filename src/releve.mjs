// La relève : lancer Léo ouvre toujours la version qu'on vient de lancer.
// Avant, « leo tableau » rouvrait n'importe quel Léo déjà allumé : un vieux Léo resté en arrière-plan
// (lancé au démarrage de Windows, ou depuis un autre dossier) ramenait l'ancienne interface.
//
// Ce qui se passe maintenant, quand le port de Léo est déjà pris :
//   - même code et mêmes données : on ouvre simplement la page ;
//   - un autre Léo : on lui demande de s'éteindre (POST /api/arreter, avec le jeton de sa page) ; un ancien Léo qui ne
//     connaît pas cette demande est arrêté par son numéro de programme, comme le fait l'installateur (Arreter-Leo) ;
//   - il travaille : on attend la fin et on le dit (« Passer maintenant » pour couper) ;
//   - Windows refuse l'arrêt (il a été lancé en administrateur) : on dit quoi faire, sans rouvrir l'ancien ;
//   - un autre programme : on n'y touche jamais.
import { createServer } from 'node:http';
import { execFile } from 'node:child_process';
import { randomBytes } from 'node:crypto';
import { fileURLToPath } from 'node:url';
import { resolve, join } from 'node:path';
import { VERSION, infosCode, empreinteCode, dateLisible } from './version.mjs';
import { dossier } from './store.mjs';
import { demandeLocale, memeCle } from './serveur.mjs';

const attendre = ms => new Promise(r => setTimeout(r, ms));
const adresse = port => `http://127.0.0.1:${port}`;

// La fiche de cette copie de Léo, prise au lancement : c'est le code qui tourne, même si les fichiers changent ensuite.
export function fiche() {
  return { version: VERSION, ...infosCode(), empreinte: empreinteCode(), dossier: resolve(fileURLToPath(new URL('..', import.meta.url))), donnees: resolve(dossier()), pid: process.pid };
}
export const memeLeo = (a, b) => !!a?.empreinte && a.empreinte === b?.empreinte && a.donnees === b?.donnees;
// La copie remplacée était-elle plus récente ? (l'icône peut lancer une copie installée il y a longtemps)
export const plusRecente = (autre, moi) => !!(autre?.date && moi?.date) && autre.date > moi.date + 60_000;
export const decrire = f => `version ${f?.version || 'inconnue'}${f?.date ? `, code du ${dateLisible(f.date)}` : ''}`;

// Qui répond sur ce port ? null : personne ; { leo: false } : un autre programme ; { leo: true, jeton, fiche, occupe }.
// Un Léo se reconnaît à son titre ET au jeton de sa page : un autre site qui s'appellerait « Dis Léo » ne compte pas.
const TITRE = /<title>Dis Léo<\/title>/, JETON = /const JETON='([0-9a-f]{48})'/;
async function lirePage(port, delai) {
  try {
    const r = await fetch(adresse(port) + '/', { redirect: 'manual', signal: AbortSignal.timeout(delai) });
    const page = await r.text();
    if (r.status === 503 && /Léo s’éteint/.test(page)) return { leo: false, muet: true }; // il est en train de partir
    const jeton = TITRE.test(page) && JETON.exec(page)?.[1];
    return jeton ? { leo: true, jeton } : { leo: false };
  } catch (e) { return e?.cause?.code === 'ECONNREFUSED' ? null : { leo: false, muet: true }; }
}
export async function quiRepond(port, { delai = 4000 } = {}) {
  const page = await lirePage(port, delai);
  if (!page?.leo) return page;
  const { jeton } = page;
  // null : la route n'existe pas (ancien Léo) ; undefined : pas de réponse à temps.
  const lire = async chemin => { try { const r = await fetch(adresse(port) + chemin, { headers: { 'x-mandat': jeton }, signal: AbortSignal.timeout(delai) }); return r.ok ? await r.json() : null; } catch { return undefined; } };
  const f = await lire('/api/instance');
  if (f === undefined) return { leo: false, muet: true };
  if (f) return { leo: true, jeton, fiche: f, occupe: Array.isArray(f.occupe) ? f.occupe : [] };
  // Un ancien Léo (avant cette route) : on lit au moins ses travaux et ses missions en cours. Une réponse qu'il serait
  // en train d'écrire dans la discussion, elle, ne se voit pas de l'extérieur.
  const [travaux, journal, etat] = await Promise.all([lire('/api/travaux'), lire('/api/bureau/journal?n=50'), lire('/api/etat')]);
  if (travaux === undefined || journal === undefined) return { leo: false, muet: true }; // on ne l'arrête pas sans savoir
  const occupe = [...(Array.isArray(travaux) ? travaux : []).filter(t => t?.statut === 'en-cours').map(t => String(t.titre || 'un travail')), ...missionsOuvertes(journal?.lignes)].map(t => t.slice(0, 80));
  return { leo: true, jeton, ancien: true, fiche: { version: etat?.version || null }, occupe };
}

// Les missions commencées et pas finies, d'après le journal du bureau. Le journal reste sur le disque : une mission
// de plus d'une heure sans fin vient d'un Léo coupé avant, elle ne compte plus.
export function missionsOuvertes(lignes, maintenant = Date.now()) {
  const ouvertes = new Map();
  for (const l of [...(Array.isArray(lignes) ? lignes : [])].sort((x, y) => (Number(x?.n) || 0) - (Number(y?.n) || 0))) {
    const m = /^(mission|claude)-(debut|fin)$/.exec(l?.quoi || '');
    if (!m) continue;
    if (m[2] === 'fin') ouvertes.delete(m[1] + l.mission);
    else if (maintenant - new Date(l.t).getTime() < 3_600_000) ouvertes.set(m[1] + l.mission, `mission de ${m[1] === 'claude' ? 'Claude Code' : 'l’équipe'} : ${String(l.texte || '')}`);
  }
  return [...ouvertes.values()];
}

// Ce Léo-là (reconnu à son jeton) ne répond plus sur le port, que la place soit libre ou déjà reprise.
async function parti(port, jeton, ms) {
  const fin = Date.now() + ms;
  do { const v = await lirePage(port, 1500); if (v === null || (v.jeton && v.jeton !== jeton)) return true; await attendre(200); } while (Date.now() < fin);
  return false;
}

// ---------- Arrêter un ancien Léo par son numéro de programme ----------
const executer = (cmd, args, options = {}) => new Promise(ok => {
  execFile(cmd, args, { windowsHide: true, timeout: 30000, encoding: 'utf8', ...options }, (e, out = '', err = '') => ok({ code: e ? (typeof e.code === 'number' ? e.code : 1) : 0, out: String(out), err: String(err) }));
});

// Deux temps : trouver le numéro (pid = 0), puis arrêter ce numéro-là, et seulement s'il écoute encore sur ce port.
// Rend { etat, pid } : 'trouve', 'arrete', 'refus' (pas le droit), 'autre' (pas un node) ou 'absent' (parti, ou remplacé).
// Windows : texte du script sans accents (PowerShell 5.1).
const SCRIPT_WINDOWS = `$ErrorActionPreference = 'Stop'
$voulu = [int]$env:LEO_PID
$ids = @(Get-NetTCPConnection -LocalAddress 127.0.0.1 -LocalPort ([int]$env:LEO_PORT) -State Listen -ErrorAction SilentlyContinue | Select-Object -ExpandProperty OwningProcess -Unique)
if ($ids.Count -ne 1) { 'ABSENT 0'; exit }
$id = [int]$ids[0]
if ($voulu -and $id -ne $voulu) { 'ABSENT 0'; exit }
$p = Get-Process -Id $id -ErrorAction SilentlyContinue
if (-not $p) { 'ABSENT 0'; exit }
if ($p.ProcessName -ne 'node') { "AUTRE $id"; exit }
if (-not $voulu) { "TROUVE $id"; exit }
try { Stop-Process -Id $id -Force; "ARRETE $id" } catch { "REFUS $id" }`;

async function programmeWindows(port, voulu) {
  const ps = join(process.env.SystemRoot || 'C:\\Windows', 'System32', 'WindowsPowerShell', 'v1.0', 'powershell.exe');
  const r = await executer(ps, ['-NoProfile', '-NonInteractive', '-ExecutionPolicy', 'Bypass', '-EncodedCommand', Buffer.from(SCRIPT_WINDOWS, 'utf16le').toString('base64')], { env: { ...process.env, LEO_PORT: String(port), LEO_PID: String(voulu) } });
  const m = /(TROUVE|ARRETE|REFUS|AUTRE|ABSENT) (\d+)/.exec(r.out);
  return m ? { etat: m[1].toLowerCase(), pid: Number(m[2]) } : { etat: 'refus', pid: voulu };
}

async function programmeUnix(port, voulu) {
  const r = await executer('lsof', ['-nP', `-iTCP@127.0.0.1:${port}`, '-sTCP:LISTEN', '-t']);
  const ids = [...new Set(r.out.split(/\s+/).filter(x => /^\d+$/.test(x)).map(Number))];
  if (ids.length !== 1 || ids[0] === process.pid) return { etat: r.code === 1 && r.err ? 'refus' : 'absent', pid: 0 }; // lsof absent : on ne peut rien arrêter
  const pid = ids[0];
  if (voulu && pid !== voulu) return { etat: 'absent', pid: 0 };
  const args = (await executer('ps', ['-p', String(pid), '-o', 'args='])).out.trim();
  if (!/^(\S*\/)?node(js)?(\s|$)/.test(args)) return { etat: 'autre', pid };
  if (!voulu) return { etat: 'trouve', pid };
  for (const signal of ['SIGTERM', 'SIGKILL']) {
    try { process.kill(pid, signal); } catch (e) { return { etat: e.code === 'ESRCH' ? 'arrete' : 'refus', pid }; }
    for (let i = 0; i < 25; i++) { await attendre(200); try { process.kill(pid, 0); } catch { return { etat: 'arrete', pid }; } }
  }
  return { etat: 'refus', pid };
}
const programmeDuPort = (port, voulu = 0) => (process.platform === 'win32' ? programmeWindows : programmeUnix)(port, voulu);

// Éteint le Léo décrit par « vu » (rendu par quiRepond), et lui seul. Rend { etat } : 'arrete', 'occupe' (avec occupe),
// 'refus' (pas le droit, avec pid) ou 'change' (ce n'est plus lui, ou il ne répond pas : il faut regarder à nouveau).
export async function eteindreLeo(port, vu, { force = false, programme = programmeDuPort } = {}) {
  if (vu.occupe?.length && !force) return { etat: 'occupe', occupe: vu.occupe };
  if (!vu.ancien) {
    try {
      const r = await fetch(adresse(port) + '/api/arreter', { method: 'POST', headers: { 'x-mandat': vu.jeton, 'Content-Type': 'application/json' }, body: JSON.stringify({ force }), signal: AbortSignal.timeout(8000) });
      if (r.status === 409) return { etat: 'occupe', occupe: (await r.json()).occupe || [] };
      if (r.ok && await parti(port, vu.jeton, 10000)) return { etat: 'arrete' };
    } catch { if (await parti(port, vu.jeton, 2000)) return { etat: 'arrete' }; }
  }
  // D'abord le numéro, ENSUITE la question « est-ce toujours ce Léo ? » : ainsi, ce numéro est forcément le sien,
  // même si un autre Léo vient de démarrer au même moment (double-clic sur l'icône).
  const qui = await programme(port, 0);
  const encore = await lirePage(port, 4000);
  if (encore === null) return { etat: 'arrete' };
  if (encore.jeton !== vu.jeton || qui.etat === 'absent') return { etat: 'change' };
  if (qui.etat !== 'trouve') return { etat: 'refus', pid: qui.pid || 0 };
  const t = await programme(port, qui.pid);
  if (await parti(port, vu.jeton, t.etat === 'arrete' ? 10000 : 1000)) return { etat: 'arrete' };
  return t.etat === 'absent' ? { etat: 'change' } : { etat: 'refus', pid: qui.pid };
}

// Ce que tu peux faire quand Windows (ou le Mac) refuse : des étapes exactes, une par ligne.
export function etapesRefus(pid, plateforme = process.platform) {
  if (plateforme === 'win32') return [
    'Le plus simple : redémarre ton PC, puis relance Léo.',
    ...(pid ? ['Ou bien : clic droit sur le bouton Démarrer, puis « Terminal (administrateur) » ou « Windows PowerShell (administrateur) ».', `Tape cette commande, puis Entrée : Stop-Process -Id ${pid} -Force`] : []),
  ];
  return pid ? [`Dans un terminal, tape : sudo kill ${pid}`, 'Ou bien : redémarre l’ordinateur, puis relance Léo.'] : ['Redémarre l’ordinateur, puis relance Léo.'];
}

// ---------- La petite page d'attente ----------
// L'icône lance Léo sans fenêtre : quand il faut attendre ou agir, c'est cette page qui le dit. Elle part ensuite sur Léo.
const PAGE_ATTENTE = `<!doctype html><html lang="fr"><head><meta charset="utf-8"><meta name="viewport" content="width=device-width,initial-scale=1"><title>Léo arrive</title><style>
body{margin:0;min-height:100vh;display:grid;place-items:center;background:#f3f5f4;color:#1f2a24;font:16px/1.5 system-ui,sans-serif}
main{max-width:520px;margin:20px;padding:26px 28px;background:#fff;border:1px solid #dfe5e1;border-radius:18px}
h1{font-size:21px;margin:0 0 8px}p{margin:0 0 12px}li{margin:0 0 8px;overflow-wrap:anywhere}
button{font:inherit;font-weight:600;min-height:44px;padding:8px 18px;border:0;border-radius:12px;background:#2f7d4f;color:#fff;cursor:pointer}small{display:block;margin-top:10px;color:#5b6a62}
@media (prefers-color-scheme:dark){body{background:#14201a;color:#e6efe9}main{background:#1c2b23;border-color:#2c3f35}small{color:#a9b9b0}}
</style></head><body><main><h1 id="t" aria-live="polite">Léo arrive…</h1><p id="p"></p><ul id="l"></ul><button id="b" type="button" hidden>Passer maintenant</button><small id="s"></small></main><script>
const J='__JETON__',$=i=>document.getElementById(i);let muet=0,t=0;
async function lire(){clearTimeout(t);try{const e=await(await fetch('/etat',{headers:{'x-mandat':J},cache:'no-store'})).json();muet=0;
if(e.url){location.replace(e.url);return}
$('t').textContent=e.titre||'Léo arrive…';$('p').textContent=e.texte||'';$('l').replaceChildren(...(e.lignes||[]).map(x=>{const n=document.createElement('li');n.textContent=x;return n}));$('b').hidden=!e.forcer;$('s').textContent=e.note||'';if(e.fin)return;
}catch{if(++muet>5){$('t').textContent='Léo ne répond plus';$('p').textContent='Relance-le avec son icône.';$('l').replaceChildren();$('b').hidden=true;$('s').textContent='';return}}t=setTimeout(lire,1000)}
document.addEventListener('visibilitychange',()=>{if(!document.hidden&&$('t').textContent!=='Léo ne répond plus')lire()});
$('b').onclick=()=>{$('b').hidden=true;fetch('/maintenant',{method:'POST',headers:{'x-mandat':J}}).catch(()=>{})};lire();
</script></body></html>`;

export async function pageAttente() {
  const jeton = randomBytes(24).toString('hex');
  const etat = { titre: 'Léo arrive…' };
  let force = false, lue = () => {};
  const srv = createServer((req, res) => {
    const json = (code, v) => { res.writeHead(code, { 'Content-Type': 'application/json; charset=utf-8', 'Cache-Control': 'no-store' }); res.end(JSON.stringify(v)); };
    if (!demandeLocale(req)) return json(403, { erreur: 'Refusé' });
    if (req.method === 'GET' && req.url === '/') { res.writeHead(200, { 'Content-Type': 'text/html; charset=utf-8', 'Cache-Control': 'no-store', 'Content-Security-Policy': "default-src 'none'; style-src 'unsafe-inline'; script-src 'unsafe-inline'; connect-src 'self'; frame-ancestors 'none'" }); return res.end(PAGE_ATTENTE.replace('__JETON__', jeton)); }
    if (!memeCle(req.headers['x-mandat'], jeton)) return json(403, { erreur: 'Refusé' });
    if (req.method === 'GET' && req.url === '/etat') { json(200, etat); if (etat.url || etat.fin) lue(); return; }
    if (req.method === 'POST' && req.url === '/maintenant') { force = true; return json(200, { ok: true }); }
    return json(404, { erreur: 'Introuvable' });
  });
  await new Promise((ok, ko) => { srv.once('error', ko); srv.listen(0, '127.0.0.1', ok); });
  return {
    url: `http://127.0.0.1:${srv.address().port}/`,
    dire: e => { for (const k of Object.keys(etat)) delete etat[k]; Object.assign(etat, e); },
    veutForcer: () => { const f = force; force = false; return f; },
    // Le dernier mot de la page (l'adresse de Léo, ou pourquoi il ne s'ouvre pas), puis ce petit serveur s'éteint : dès
    // qu'elle l'a lu, ou au bout de « ms » (un onglet caché ne regarde qu'une fois par minute). Rend une promesse.
    finir: (e, ms = 3_600_000) => new Promise(ok => {
      const fermer = () => { clearTimeout(limite); srv.close(); srv.closeAllConnections?.(); ok(); };
      const limite = setTimeout(fermer, ms); limite.unref?.(); srv.unref();
      lue = () => setTimeout(fermer, 300);
      for (const k of Object.keys(etat)) delete etat[k];
      Object.assign(etat, e);
    }),
  };
}

// ---------- Prendre la place ----------
// Rend { etat } : 'libre' (à nous de démarrer ; remplace : la fiche de l'ancien), 'deja' (le même Léo tourne),
// 'autre' (un autre programme tient le port), 'muet' (ce qui tient le port ne répond pas) ou 'abandon' (l'ancien Léo est toujours là : rien n'a été ouvert).
export async function prendreLaPlace({ port, moi = fiche(), ouvrir = null, dire = () => {}, patience = 60 * 60_000, pas = 2000, programme } = {}) {
  const fin = Date.now() + patience;
  let remplace = null, page = null, dernier = '', force = false, refus = null, silences = 0;
  const montrer = async (cle, ecran, texte) => {
    if (cle !== dernier) { dernier = cle; dire(texte); }
    if (ouvrir && !page) { try { page = await pageAttente(); page.dire(ecran); await ouvrir(page.url); } catch { /* pas de page : la fenêtre le dit */ } }
    page?.dire(ecran);
  };
  for (;;) {
    const vu = await quiRepond(port);
    if (vu === null) return { etat: 'libre', remplace, page };
    if (!vu.leo) {
      if (vu.muet && ++silences <= 5) { await attendre(Math.min(pas, 1000)); continue; } // un Léo occupé, ou qui finit de s'éteindre
      return { etat: vu.muet ? 'muet' : 'autre', page };
    }
    silences = 0;
    if (memeLeo(moi, vu.fiche)) return { etat: 'deja', fiche: vu.fiche, page };
    remplace = vu.fiche;
    // Déjà refusé pour ce même Léo : on attend qu'il s'éteigne, sans insister.
    const r = refus?.jeton === vu.jeton ? refus : await eteindreLeo(port, vu, { force, programme });
    force = false;
    if (r.etat === 'arrete') { dire(`Un autre Léo tournait encore (${decrire(vu.fiche)}) : je l’ai éteint.`); continue; }
    if (r.etat === 'change') { if (Date.now() >= fin) return { etat: 'abandon', page }; await attendre(Math.min(pas, 1000)); continue; }
    if (r.etat === 'occupe') {
      await montrer('occupe:' + r.occupe.join('|'), { titre: 'Un autre Léo finit son travail', texte: 'Le nouveau Léo s’ouvre tout seul dès que c’est terminé :', lignes: r.occupe, forcer: true, note: 'Passer maintenant coupe ce travail.' },
        `Un autre Léo (${decrire(vu.fiche)}) travaille encore : ${r.occupe.join(' ; ')}.\nJ’attends qu’il finisse, puis je prends sa place.${ouvrir ? ' Pour ne pas attendre : « Passer maintenant », dans la page qui vient de s’ouvrir.' : ''}`);
    } else {
      refus = { ...r, jeton: vu.jeton };
      const etapes = etapesRefus(r.pid);
      await montrer('refus', { titre: 'Un ancien Léo ne veut pas s’éteindre', texte: 'Il a sûrement été lancé en administrateur : je n’ai pas le droit de l’arrêter. À toi de le faire :', lignes: etapes, note: 'Ensuite, cette page ouvre le nouveau Léo toute seule.' },
        `Un ancien Léo (${decrire(vu.fiche)}) tourne encore, et je n’ai pas le droit de l’arrêter (il a sûrement été lancé en administrateur).\n${etapes.map(e => '  - ' + e).join('\n')}\nJe n’ouvre pas l’ancien : j’attends qu’il s’éteigne, puis j’ouvre le nouveau.`);
    }
    if (Date.now() >= fin) return { etat: 'abandon', page };
    await attendre(pas);
    if (page?.veutForcer()) force = true;
  }
}
