// « leo tableau » ouvre toujours la version qu'on vient de lancer (src/releve.mjs).
// En vrai : de vrais programmes « leo » sur un port libre, avec un dossier de données temporaire.
// Aucun vrai navigateur : MANDAT_SANS_NAVIGATEUR, ou un faux « open » / « xdg-open » qui note l'adresse (hors Windows).
import { test, before, after } from 'node:test';
import assert from 'node:assert/strict';
import { createServer } from 'node:http';
import { spawn } from 'node:child_process';
import { mkdtempSync, mkdirSync, writeFileSync, appendFileSync, existsSync, readFileSync, realpathSync, rmSync, chmodSync, cpSync } from 'node:fs';
import { join, dirname, delimiter } from 'node:path';
import { tmpdir } from 'node:os';
import { fileURLToPath } from 'node:url';

const RACINE = dirname(dirname(fileURLToPath(import.meta.url)));
const windows = process.platform === 'win32';
const attendre = ms => new Promise(r => setTimeout(r, ms));
const lances = [];
let TMP, COPIE;

before(() => {
  TMP = realpathSync(mkdtempSync(join(tmpdir(), 'leo-releve-'))); // sur Mac, le dossier temporaire est un lien
  if (!windows) for (const nom of ['open', 'xdg-open']) {
    const f = join(TMP, nom);
    writeFileSync(f, '#!/bin/sh\nprintf "%s" "$1" > "$LEO_TEMOIN"\n');
    chmodSync(f, 0o755);
  }
  // Une autre copie de Léo : le même code, avec une ligne de plus (donc une autre empreinte).
  COPIE = join(TMP, 'copie');
  for (const d of ['bin', 'src', 'public', 'skills', 'vitrine']) cpSync(join(RACINE, d), join(COPIE, d), { recursive: true });
  cpSync(join(RACINE, 'package.json'), join(COPIE, 'package.json'));
  appendFileSync(join(COPIE, 'public', 'neige.js'), '\n// une autre version\n');
});
after(async () => {
  for (const p of lances) { try { p.kill('SIGKILL'); } catch { /* déjà fini */ } }
  await attendre(300);
  try { rmSync(TMP, { recursive: true, force: true, maxRetries: 10, retryDelay: 200 }); } catch { /* Windows garde parfois un fichier */ }
});

async function portLibre() {
  const s = createServer(); await new Promise(r => s.listen(0, '127.0.0.1', r));
  const { port } = s.address(); await new Promise(r => s.close(r)); return port;
}
// Lance « leo … » ; rend { p, sortie(), fin } (fin : le code de sortie).
function leo(dossier, port, args = ['tableau'], extra = {}) {
  const env = { ...process.env, PATH: TMP + delimiter + (process.env.PATH || ''), PORT: String(port), DISLEO_DIR: join(TMP, 'etat-' + port), MANDAT_RESEAU: 'hors-ligne', MANDAT_SANS_NAVIGATEUR: '1', ...extra };
  delete env.MANDAT_DIR; delete env.MANDAT_OUVRIR;
  for (const k of Object.keys(env)) if (env[k] === null) delete env[k];
  const p = spawn(process.execPath, [join(dossier, 'bin', 'leo.mjs'), ...args], { env, windowsHide: true });
  lances.push(p);
  let texte = ''; p.stdout.on('data', d => { texte += d; }); p.stderr.on('data', d => { texte += d; });
  const fin = new Promise(r => p.on('close', c => r(c)));
  return { p, sortie: () => texte, fin };
}
async function jusqua(f, quoi, ms = 45000) {
  for (const t = Date.now(); Date.now() - t < ms; await attendre(100)) { const v = await f(); if (v) return v; }
  assert.fail('pas arrivé à temps : ' + (typeof quoi === 'function' ? quoi() : quoi));
}
const pret = l => jusqua(() => /Tableau ouvert/.test(l.sortie()), () => 'Tableau ouvert\n' + l.sortie());
async function session(port) {
  const page = await (await fetch(`http://127.0.0.1:${port}/`)).text();
  const jeton = /const JETON='([0-9a-f]{48})'/.exec(page)[1];
  const api = (chemin, corps, entetes = {}) => fetch(`http://127.0.0.1:${port}/api/${chemin}`, { method: corps ? 'POST' : 'GET', headers: { 'x-mandat': jeton, 'Content-Type': 'application/json', ...entetes }, body: corps ? JSON.stringify(corps) : undefined });
  return { page, jeton, api, instance: async () => (await api('instance')).json() };
}

test('un autre Léo tourne : la version lancée prend sa place, l’ancien s’éteint', { timeout: 120000 }, async () => {
  const port = await portLibre();
  const vieux = leo(COPIE, port); await pret(vieux);
  const avant = await (await session(port)).instance();
  assert.equal(avant.dossier, COPIE.replace(/[\\/]$/, ''));
  const neuf = leo(RACINE, port); await pret(neuf);
  assert.equal(await vieux.fin, 0, 'l’ancien Léo s’est terminé tout seul, proprement');
  const apres = await (await session(port)).instance();
  assert.equal(apres.pid, neuf.p.pid, 'c’est bien le nouveau qui répond');
  assert.notEqual(apres.empreinte, avant.empreinte);
  assert.match(neuf.sortie(), /Un autre Léo tournait encore \(version .+\) : je l’ai éteint/);
  assert.match(vieux.sortie(), /Léo est éteint/);

  // Le même Léo, relancé : on ne redémarre rien, on ouvre la page.
  const encore = leo(RACINE, port);
  assert.equal(await encore.fin, 0);
  assert.match(encore.sortie(), /Léo tourne déjà, dans cette même version/);
  assert.equal((await (await session(port)).instance()).pid, neuf.p.pid);

  // « leo arreter » l'éteint pour de vrai ; une deuxième fois, il est déjà éteint.
  const stop = leo(RACINE, port, ['arreter']);
  assert.equal(await stop.fin, 0, stop.sortie());
  assert.match(stop.sortie(), /Léo est éteint/);
  assert.equal(await neuf.fin, 0);
  const rien = leo(RACINE, port, ['arreter']);
  assert.equal(await rien.fin, 0);
  assert.match(rien.sortie(), /Aucun Léo n’est allumé sur le port \d+/);
});

// Un Léo d'avant la relève : même page (titre et jeton), mais aucune route pour l'éteindre.
const ANCIEN = `const { createServer } = require('node:http');
const jeton = 'a'.repeat(48);
let occupe = process.argv[3] === 'occupe';
createServer((q, r) => {
  if (q.url === '/') { r.writeHead(200, { 'Content-Type': 'text/html; charset=utf-8' }); return r.end("<title>Dis Léo</title><script>const JETON='" + jeton + "';</script>"); }
  if (q.url === '/fini') { occupe = false; return r.end('ok'); }
  const v = q.url === '/api/etat' ? { version: '0.4.0' } : q.url === '/api/travaux' ? (occupe ? [{ titre: 'Montage express', statut: 'en-cours' }] : []) : null;
  r.writeHead(v ? 200 : 404, { 'Content-Type': 'application/json' }); r.end(JSON.stringify(v || { erreur: 'Introuvable' }));
}).listen(Number(process.argv[2]), '127.0.0.1', () => console.log('pret'));`;
async function ancien(port, mode = '') {
  const f = join(TMP, 'ancien.cjs'); writeFileSync(f, ANCIEN);
  const p = spawn(process.execPath, [f, String(port), mode], { windowsHide: true }); lances.push(p);
  const fin = new Promise(r => p.on('close', () => r(true)));
  await new Promise(r => p.stdout.once('data', r));
  return { p, fin };
}

test('un Léo d’avant cette version (sans route d’arrêt) : arrêté par son numéro, un autre node n’est pas touché', { timeout: 120000 }, async () => {
  const port = await portLibre();
  const vieux = await ancien(port), voisin = await ancien(await portLibre());
  const neuf = leo(RACINE, port); await pret(neuf);
  assert.ok(await vieux.fin);
  assert.equal(voisin.p.exitCode, null, 'l’autre programme node tourne toujours');
  assert.equal(voisin.p.signalCode, null);
  assert.equal((await (await session(port)).instance()).pid, neuf.p.pid);
});

test('double-clic sur l’icône : deux lancements en même temps, un seul Léo reste et il n’est pas arrêté par l’autre', { timeout: 120000 }, async () => {
  const port = await portLibre();
  const vieux = await ancien(port);
  const deux = [leo(RACINE, port), leo(RACINE, port)];
  await jusqua(() => deux.some(l => /Léo tourne déjà/.test(l.sortie())) && deux.some(l => /Tableau ouvert/.test(l.sortie())), () => deux.map(l => l.sortie()).join('\n--\n'));
  assert.ok(await vieux.fin);
  const gagnant = deux.find(l => /Tableau ouvert/.test(l.sortie()));
  await attendre(1500);
  assert.equal(gagnant.p.exitCode, null, gagnant.sortie()); assert.equal(gagnant.p.signalCode, null);
  assert.equal((await (await session(port)).instance()).pid, gagnant.p.pid);
  for (const l of deux) assert.doesNotMatch(l.sortie(), /administrateur/);
});

test('le numéro trouvé n’est plus celui de ce Léo : on n’arrête personne', { timeout: 60000 }, async () => {
  const R = await import('../src/releve.mjs');
  const port = await portLibre(), l = await ancien(port), vu = await R.quiRepond(port); let arrets = 0;
  // Pendant qu'on cherchait son numéro, un autre Léo a pris la place : le jeton n'est plus le même.
  const r = await R.eteindreLeo(port, { ...vu, jeton: 'b'.repeat(48) }, { programme: async (_, voulu) => { if (voulu) arrets++; return { etat: 'trouve', pid: l.p.pid }; } });
  assert.deepEqual([r.etat, arrets], ['change', 0]);
});

test('missions d’un ancien Léo : lues dans le journal du bureau, sans croire une mission oubliée', async () => {
  const { missionsOuvertes } = await import('../src/releve.mjs');
  const t = new Date(1e12).toISOString(), vieux = new Date(1e12 - 2 * 3_600_000).toISOString();
  assert.deepEqual(missionsOuvertes([
    { n: 4, t, quoi: 'claude-debut', mission: 'c', texte: 'Corriger' }, { n: 1, t: vieux, quoi: 'mission-debut', mission: 'z', texte: 'Coupée avant' },
    { n: 2, t, quoi: 'mission-debut', mission: 'a', texte: 'Devis' }, { n: 3, t, quoi: 'mission-fin', mission: 'a' }], 1e12), ['mission de Claude Code : Corriger']);
  assert.deepEqual(missionsOuvertes(undefined), []);
});

test('page fermée pendant une action : elle compte encore comme un travail, et un envoi interrompu ne bloque pas', { timeout: 60000 }, async () => {
  const { demarrer } = await import('../src/serveur.mjs');
  const { srv, url, jeton } = await demarrer({ port: 0, routines: false });
  const occupe = async () => (await (await fetch(url + '/api/instance', { headers: { 'x-mandat': jeton } })).json()).occupe;
  try {
    // Un envoi jamais terminé (corps promis, pas envoyé) : compté tant qu'il est là, oublié dès qu'il est coupé.
    const { request } = await import('node:http');
    const q = request(url + '/api/discuter', { method: 'POST', headers: { 'x-mandat': jeton, 'Content-Length': 50 } }); q.on('error', () => {}); q.write('{');
    await jusqua(async () => (await occupe()).includes('Léo écrit une réponse'), 'compté', 5000);
    q.destroy();
    await jusqua(async () => !(await occupe()).length, 'oublié', 5000);
    const code = readFileSync(join(RACINE, 'src', 'serveur.mjs'), 'utf8');
    assert.ok(code.includes('finally { if (travail) demandes.delete(req); }'), 'une action commencée compte jusqu’à sa vraie fin');
  } finally { srv.close(); srv.closeAllConnections(); }
});

test('un ancien Léo qui travaille : rien n’est coupé, on le dit, puis la place est prise à la fin du travail', { timeout: 120000 }, async () => {
  const port = await portLibre();
  const vieux = await ancien(port, 'occupe');
  const neuf = leo(RACINE, port);
  await jusqua(() => /travaille encore : Montage express/.test(neuf.sortie()), neuf.sortie);
  await attendre(2500);
  assert.equal(vieux.p.exitCode, null); assert.equal(vieux.p.signalCode, null);
  assert.doesNotMatch(neuf.sortie(), /Tableau ouvert/);
  await fetch(`http://127.0.0.1:${port}/fini`);
  await pret(neuf);
  assert.ok(await vieux.fin);
});

test('port pris par un autre programme : jamais touché, même s’il s’appelle « Dis Léo »', { timeout: 60000 }, async () => {
  const autre = createServer((req, res) => { res.end('<title>Dis Léo</title> un autre site'); });
  await new Promise(r => autre.listen(0, '127.0.0.1', r));
  try {
    const port = autre.address().port, l = leo(RACINE, port);
    assert.equal(await l.fin, 1);
    assert.match(l.sortie(), windows ? /\$env:PORT=4748; leo tableau/ : /Lance Léo sur un autre port : PORT=4748 leo tableau/);
    assert.ok((await fetch(`http://127.0.0.1:${port}/`)).ok, 'l’autre programme répond toujours');
  } finally { autre.close(); autre.closeAllConnections(); }
});

test('Léo tourne déjà : la page s’ouvre (macOS, Linux)', { skip: windows, timeout: 60000 }, async () => {
  const port = await portLibre(), temoin = join(TMP, 'temoin.txt');
  const un = leo(RACINE, port); await pret(un);
  const deux = leo(RACINE, port, ['tableau'], { MANDAT_SANS_NAVIGATEUR: null, LEO_TEMOIN: temoin });
  assert.equal(await deux.fin, 0);
  assert.equal(existsSync(temoin) && readFileSync(temoin, 'utf8'), `http://127.0.0.1:${port}`);
});

test('éteindre : seulement avec le jeton de la page, en POST, depuis ce PC', { timeout: 60000 }, async () => {
  const { demarrer } = await import('../src/serveur.mjs');
  process.env.DISLEO_DIR = join(TMP, 'etat-route'); mkdirSync(process.env.DISLEO_DIR, { recursive: true });
  const travaux = await import('../src/travaux.mjs');
  let arrets = 0;
  const { srv, url, jeton } = await demarrer({ port: 0, routines: false, instance: { empreinte: 'x' }, surArret: () => { arrets++; } });
  try {
    const appel = (methode, entetes, corps) => fetch(url + '/api/arreter', { method: methode, headers: entetes, body: corps });
    assert.equal((await appel('POST', {})).status, 403, 'sans jeton');
    assert.equal((await appel('POST', { 'x-mandat': 'f'.repeat(48) })).status, 403, 'mauvais jeton');
    assert.equal((await appel('GET', { 'x-mandat': jeton })).status, 405, 'jamais en GET');
    assert.equal((await appel('POST', { 'x-mandat': jeton, 'cf-ray': '1' })).status, 403, 'jamais par un tunnel');
    const prevol = await appel('OPTIONS', { Origin: 'https://site-piege.example', 'Access-Control-Request-Headers': 'x-mandat', 'Access-Control-Request-Method': 'POST' });
    assert.ok(!prevol.ok && !prevol.headers.get('access-control-allow-origin'), 'une page web n’obtient pas le droit d’envoyer le jeton');
    assert.equal((await fetch(url + '/api/instance')).status, 403);
    // Un travail en cours : on prévient, on ne coupe pas.
    const t = travaux.creer('Installation de test');
    const r = await appel('POST', { 'x-mandat': jeton }, '{}');
    assert.equal(r.status, 409); assert.deepEqual((await r.json()).occupe, ['Installation de test']);
    assert.equal(arrets, 0);
    travaux.finir(t, true, 'fini');
    assert.equal((await appel('POST', { 'x-mandat': jeton }, '{}')).status, 200);
    await jusqua(() => arrets === 1, 'arrêt', 5000);
    await assert.rejects(fetch(url + '/'), 'plus personne ne répond');
  } finally { srv.close(); }
});

test('page : jamais gardée par le navigateur, et ses scripts sont redemandés à chaque fois', { timeout: 60000 }, async () => {
  const { demarrer } = await import('../src/serveur.mjs');
  const { srv, url } = await demarrer({ port: 0, routines: false });
  try {
    assert.equal((await fetch(url + '/')).headers.get('cache-control'), 'no-store');
    for (const f of ['neige.js', 'rendu.js', 'claude-page.js']) assert.equal((await fetch(`${url}/${f}`)).headers.get('cache-control'), 'no-cache', f);
  } finally { srv.close(); srv.closeAllConnections(); }
});

test('arrêt refusé (Léo lancé en administrateur) : l’ancien n’est pas ouvert, les étapes sont exactes, puis la relève se fait', { timeout: 60000 }, async () => {
  const R = await import('../src/releve.mjs');
  const port = await portLibre(), vieux = await ancien(port), dits = [], pages = [];
  let essais = 0;
  const attente = R.prendreLaPlace({ port, moi: { empreinte: 'neuf', donnees: 'd' }, pas: 100, dire: t => dits.push(t), ouvrir: async u => { pages.push(u); }, programme: async (_, voulu) => { if (voulu) essais++; return { etat: voulu ? 'refus' : 'trouve', pid: vieux.p.pid }; } });
  await jusqua(() => dits.length, 'le message');
  assert.match(dits[0], /pas le droit de l’arrêter/); assert.match(dits[0], new RegExp(`${windows ? 'Stop-Process -Id' : 'sudo kill'} ${vieux.p.pid}`));
  assert.equal(pages.length, 1); assert.notEqual(new URL(pages[0]).port, String(port), 'la page ouverte n’est pas l’ancien Léo');
  const page = await (await fetch(pages[0])).text(), j = /J='([0-9a-f]{48})'/.exec(page)[1];
  assert.equal((await fetch(pages[0] + 'etat')).status, 403);
  assert.equal((await fetch(pages[0] + 'maintenant', { method: 'POST' })).status, 403);
  const etat = await (await fetch(pages[0] + 'etat', { headers: { 'x-mandat': j } })).json();
  assert.match(etat.titre, /ne veut pas s’éteindre/); assert.ok(etat.lignes.some(l => l.includes(String(vieux.p.pid))));
  await attendre(500); assert.equal(essais, 1, 'un seul essai : on n’insiste pas'); assert.equal(dits.length, 1, 'dit une seule fois');
  vieux.p.kill('SIGKILL');
  const r = await attente; assert.equal(r.etat, 'libre'); r.page.finir({ fin: true }, 1);
  assert.deepEqual(R.etapesRefus(12, 'win32').at(-1), 'Tape cette commande, puis Entrée : Stop-Process -Id 12 -Force');
});

test('« Passer maintenant » coupe le travail et prend la place', { timeout: 60000 }, async () => {
  const R = await import('../src/releve.mjs');
  const port = await portLibre(), vieux = await ancien(port, 'occupe'); let url = null;
  const attente = R.prendreLaPlace({ port, moi: { empreinte: 'neuf', donnees: 'd' }, pas: 100, ouvrir: async u => { url = u; } });
  await jusqua(() => url, 'la page');
  const j = /J='([0-9a-f]{48})'/.exec(await (await fetch(url)).text())[1];
  await attendre(400); assert.equal(vieux.p.exitCode, null, 'pas coupé sans ton clic');
  await fetch(url + 'maintenant', { method: 'POST', headers: { 'x-mandat': j } });
  const r = await attente; assert.equal(r.etat, 'libre'); r.page.finir({ fin: true }, 1);
  assert.ok(await vieux.fin);
});

test('date du code : l’archive de GitHub donne la date exacte ; sans elle ni git, le fichier le plus récent', async () => {
  const V = await import('../src/version.mjs');
  const d = join(TMP, 'archive'); mkdirSync(join(d, 'src'), { recursive: true }); mkdirSync(join(d, 'bin')); writeFileSync(join(d, 'package.json'), '{}');
  writeFileSync(join(d, 'src', 'date-code.txt'), '$Format:%ct %h$\n');
  assert.ok(Math.abs(V.infosCode(d).date - Date.now()) < 60000, 'pas remplacé : date des fichiers');
  writeFileSync(join(d, 'src', 'date-code.txt'), '1798116206 a8e8f6d\n');
  assert.deepEqual(V.infosCode(d), { date: 1798116206000, numero: 'a8e8f6d', branche: null });
  // Les fins de ligne de Windows ne font pas une autre version ; un vrai changement, si.
  writeFileSync(join(d, 'src', 'a.mjs'), 'un\ndeux\n'); const e = V.empreinteCode(d);
  writeFileSync(join(d, 'src', 'a.mjs'), 'un\r\ndeux\r\n'); assert.equal(V.empreinteCode(d), e);
  writeFileSync(join(d, 'src', 'a.mjs'), 'trois\n'); assert.notEqual(V.empreinteCode(d), e);
  assert.match(readFileSync(join(RACINE, '.gitattributes'), 'utf8'), /^src\/date-code\.txt export-subst$/m);
  const { plusRecente } = await import('../src/releve.mjs');
  assert.ok(plusRecente({ date: 2e12 }, { date: 1e12 })); assert.ok(!plusRecente({ version: '0.4.1' }, { date: 1e12 }));
});

test('page : version visible, bouton Éteindre avec un oui, page périmée rechargée', () => {
  const html = readFileSync(join(RACINE, 'public', 'tableau.html'), 'utf8');
  const menu = html.slice(html.indexOf('<div class="menu-bas">'), html.indexOf('</header>'));
  assert.ok(menu.includes('id="bEteindre"') && menu.includes('id="versionMenu"'));
  const bloc = html.slice(html.indexOf('/* ---- Toujours la dernière version'), html.indexOf('/* ---- fin Toujours la dernière version'));
  assert.ok(bloc.length > 500 && bloc.includes("api('arreter',{force})") && bloc.includes('Annuler'));
  assert.ok(html.includes('if(r.status===403)pagePerimee()'));
  for (const x of ['innerHTML', 'insertAdjacentHTML', 'eval(', 'document.write']) assert.ok(!bloc.includes(x), x);
});
