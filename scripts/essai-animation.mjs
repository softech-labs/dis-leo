#!/usr/bin/env node
// Essai en vrai de « Explication animée détaillée » : le vrai Léo, un vrai navigateur (Edge, Chrome ou celui de NAVIGATEUR), la vraie page.
//   node scripts/essai-animation.mjs [--sujet=vaccin|volcan|inflation|miel|politique|simulation|creations] [--demande="fait une explication animé"] [--voix] [--ollama] [--haut] [--tel-quel] [--sorties=dossier]
// --voix : télécharge la voix française comme le ferait le bouton (environ 245 Mo). --ollama : le scénario est écrit par le vrai Ollama,
// et seules les pages de Vikidia et de Wikipédia sont lues pendant qu'il travaille. La réponse sourcée de départ est écrite ici (faits généraux, vraies pages).
// --sujet=simulation : la longue demande du 30 décembre, tapée dans la boîte de saisie ; puis un curseur bougé, et le film qui suit.
// --sujet=creations : « fais-moi une affiche », « anime cette photo »… : Léo donne la chose, pas une liste d'outils (la vidéo a besoin de FFmpeg).
// --sujet=politique : rien n'est écrit d'avance, Léo répond d'abord tout seul à la question, comme chez toi.
import { mkdtempSync, mkdirSync, writeFileSync, copyFileSync, existsSync, readFileSync, readdirSync, rmSync } from 'node:fs';
import { spawn } from 'node:child_process';
import { tmpdir } from 'node:os';
import { join } from 'node:path';

const opt = n => process.argv.includes('--' + n), sorties = process.argv.find(a => a.startsWith('--sorties='))?.slice(10) || 'essai-animation';
mkdirSync(sorties, { recursive: true });
const envDuPc = { ...process.env }; // le navigateur garde le vrai dossier personnel : Edge ne démarre pas sans lui
const etat = mkdtempSync(join(tmpdir(), 'Léo é animation ')); Object.assign(process.env, { DISLEO_DIR: etat, MANDAT_DIR: etat, HOME: etat, USERPROFILE: etat, MANDAT_RESEAU: opt('ollama') || opt('voix') ? 'bonne' : 'hors-ligne' });
writeFileSync(join(etat, 'config.json'), JSON.stringify({ ia: { fournisseur: opt('ollama') ? 'auto' : 'aucun' } }));
const dehors = [], vrai = globalThis.fetch; globalThis.fetch = (u, x) => { const a = String(u?.url || u); if (!/^http:\/\/(127\.0\.0\.1|localhost)[:/]/.test(a)) dehors.push(a); return vrai(u, x); };
const S = await import('../src/sessions.mjs'), { demarrer } = await import('../src/serveur.mjs');
let rate = 0; const verifier = (ok, quoi) => { console.log(`${ok ? 'OK ' : 'RATÉ'}  ${quoi}`); if (!ok) rate++; return ok; };

const w = 'https://fr.wikipedia.org/wiki/', source = (titre, page = titre) => ({ n: 1, titre, url: w + encodeURIComponent(page), site: 'fr.wikipedia.org' });
const SUJETS = {
  // des phrases de ces pages, mot pour mot (lues en décembre 2026)
  vaccin: ['Comment fonctionne un vaccin ?', 'Un vaccin est une préparation biologique administrée à un organisme vivant afin d’y stimuler son système immunitaire. [1]\n\n- La réaction immunitaire primaire met en mémoire l’antigène menaçant présenté. [1]\n- Un vaccin est donc spécifique à une maladie mais pas à une autre. [1]\n- Grâce au vaccin, l’éradication mondiale de la variole humaine a été obtenue dans les années 1970. [1]', source('Vaccin')],
  volcan: ['Comment un volcan entre en éruption ?', 'Une éruption volcanique survient lorsque la chambre magmatique sous le volcan est mise sous pression. [1]\n\n- Le matériau le plus connu émis par les volcans est la lave sous forme de coulées. [1]', source('Volcan')],
  miel: ['Comment les abeilles fabriquent le miel ?', 'Les abeilles butineuses sont chargées de l’approvisionnement de la ruche. [1]\n\n- L’élaboration du miel commence dans le jabot de l’ouvrière, pendant son vol de retour vers la ruche. [1]\n- Parvenu à maturité, le miel a une durée de conservation extrêmement longue. [1]', source('Miel')], // aucun mécanisme écrit d'avance : les règles générales
  inflation: ['C’est quoi l’inflation ?', 'L’inflation est la perte du pouvoir d’achat de la monnaie qui se traduit par une augmentation générale et durable des prix. [1]\n\n- Lorsque le niveau général des prix augmente, une quantité donnée de monnaie permet d’acheter moins de biens et services. [1]\n- L’inflation par la demande est causée par un déséquilibre entre la demande et l’offre. [1]', source('Inflation')],
  politique: ['explique moi la politique aux etats unis'],
  simulation: ['', '', null], creations: ['', '', null],
}, sujet = process.argv.find(a => a.startsWith('--sujet='))?.slice(8) || 'vaccin', demande = process.argv.find(a => a.startsWith('--demande='))?.slice(10) || (sujet === 'simulation' ? 'fait une explication animé de l\'évolution d\'une personne qui devient milliardaire grace à la tec tu explques dans la vidéo dans quoi il doit investir en premier comment structurer sa fortune etc..... note qu\'il a 25 ans et est devenu millairdaire en vendant un produit numérique IA à une grande structure à 48,9milliards de dollars et à gardé etc.......' : 'Explication animée détaillée'), [question, reponse, page0] = SUJETS[sujet];
const session = S.creer({}); if (reponse) { S.ajouter(session.id, 'moi', question); S.ajouter(session.id, 'lion', reponse, { sources: [page0] }); }
const srv = await demarrer({ port: 0, routines: false, vitrine: false }); const port = (srv.address?.() || srv.srv?.address?.() || {}).port || srv.port; const page = `http://127.0.0.1:${port}/`;

// ---------- Le navigateur, piloté par sa porte de réglage (rien à installer) ----------
const PF = [process.env.ProgramFiles, process.env['ProgramFiles(x86)']].filter(Boolean), nav = [process.env.NAVIGATEUR, ...PF.flatMap(d => [join(d, 'Microsoft', 'Edge', 'Application', 'msedge.exe'), join(d, 'Google', 'Chrome', 'Application', 'chrome.exe')]), '/usr/bin/google-chrome', '/usr/bin/chromium'].find(x => x && existsSync(x));
if (!nav) { console.log('Aucun navigateur trouvé.'); process.exit(1); }
const profil = mkdtempSync(join(tmpdir(), 'leo-navigateur-')), p = spawn(nav, ['--headless=new', '--no-first-run', '--no-default-browser-check', '--disable-background-networking', '--disable-backgrounding-occluded-windows', '--disable-renderer-backgrounding', '--disable-features=CalculateNativeWinOcclusion', '--autoplay-policy=no-user-gesture-required', '--window-size=1280,1000', '--remote-debugging-port=0', `--user-data-dir=${profil}`, ...(process.platform === 'linux' ? ['--no-sandbox'] : []), 'about:blank'], { stdio: 'ignore', env: envDuPc });
const attendre = async (f, ms, pas = 250) => { const fin = Date.now() + ms; for (;;) { const r = await f(); if (r) return r; if (Date.now() > fin) return null; await new Promise(o => setTimeout(o, pas)); } };
const porte = await attendre(() => { try { return readFileSync(join(profil, 'DevToolsActivePort'), 'utf8').split('\n')[0]; } catch { return null; } }, 60_000);
const cible = await attendre(async () => (await vrai(`http://127.0.0.1:${porte}/json`).then(r => r.json()).catch(() => [])).find(t => t.type === 'page'), 40_000); if (!cible) { console.log(`RATÉ  le navigateur ne répond pas (porte : ${porte}, ${nav})`); process.exit(1); }
const ws = new WebSocket(cible.webSocketDebuggerUrl); await new Promise((ok, ko) => { ws.onopen = ok; ws.onerror = ko; });
let n = 0; const attente = new Map(), erreurs = []; ws.onmessage = m => { const j = JSON.parse(m.data); if (j.id) { attente.get(j.id)?.(j); attente.delete(j.id); } else if (j.method === 'Runtime.exceptionThrown') erreurs.push(j.params.exceptionDetails.exception?.description || j.params.exceptionDetails.text); };
const cdp = (method, params = {}) => new Promise(ok => { attente.set(++n, j => ok(j.result || j)); ws.send(JSON.stringify({ id: n, method, params })); });
const js = async code => { const r = await cdp('Runtime.evaluate', { expression: `(async()=>{${code}})()`, awaitPromise: true, returnByValue: true }); if (r.exceptionDetails) throw new Error(r.exceptionDetails.exception?.description || r.exceptionDetails.text); return r.result?.value; };
const photo = async nom => { const r = await cdp('Page.captureScreenshot', { format: 'png' }); writeFileSync(join(sorties, nom + '.png'), Buffer.from(r.data, 'base64')); };
const texte = () => js(`return [...document.querySelectorAll('.ani')].pop()?.innerText||''`), clic = t => js(`const b=[...[...document.querySelectorAll('.ani')].pop().querySelectorAll('button')].find(x=>x.textContent.startsWith(${JSON.stringify(t)})&&!x.disabled);if(!b)return false;b.click();return true`);
// Tapée pour de vrai dans la boîte : elle grandit, Entrée envoie, elle redevient petite.
const taper = async t => { const haut = () => js(`return document.querySelector('#saisie').getBoundingClientRect().height`); await js(`document.querySelector('#saisie').focus()`); const h0 = await haut(); await cdp('Input.insertText', { text: t }); await new Promise(r => setTimeout(r, 400)); const h1 = await haut(); await photo('0-saisie'); verifier(h1 > h0 * 2.4, `la boîte de saisie grandit avec le texte (${Math.round(h0)} → ${Math.round(h1)} points)`);
  for (const type of ['keyDown', 'keyUp']) await cdp('Input.dispatchKeyEvent', { type, key: 'Enter', code: 'Enter', windowsVirtualKeyCode: 13, ...(type === 'keyDown' ? { text: '\r' } : {}) }); await new Promise(r => setTimeout(r, 600)); verifier(await haut() <= h0 + 1, 'Entrée envoie, et la boîte redevient petite'); };
const chrono = async f => { const t = Date.now(), r = await f(); return [r, ((Date.now() - t) / 1000).toFixed(1)]; };

async function creations() {
  const dit = () => S.lireSession(session.id).messages.filter(m => m.qui === 'lion'), dire = async (t, pieces = []) => { await attendre(async () => !(await js('return !!envoyer.enRoute||!!envoyer.enFlux')), 30_000); const n = dit().length, [m, s] = await chrono(async () => { js(`${pieces.length ? `return api('discuter',{message:${JSON.stringify(t)},session:${JSON.stringify(session.id)},pieces:${JSON.stringify(pieces)}})` : `return envoyer(${JSON.stringify(t)})`}`).catch(e => erreurs.push(e.message)); return attendre(() => dit().length > n && dit().at(-1), opt('ollama') ? 280_000 : 30_000); }); console.log(`\n> ${t} (${s} s)\n  ${m?.texte}`); return m || {}; };
  const outils = t => /Inkscape|Krita|GIMP|ComfyUI|Kdenlive|OBS Studio|FFmpeg|Canva|Midjourney|DALL/i.test(t || 'Canva');
  for (const [i, t] of ['fais moi une affiche pour mon restaurant avec un fond rouge', 'Chez Awa', 'fais moi un logo pour Softech Labs', 'dessine moi un lion dans la savane au coucher du soleil'].entries()) {
    const m = await dire(t); verifier(m.artefact && !outils(m.texte), `« ${t} » donne la chose demandée`); if (!m.artefact) continue;
    await js(`await ouvrirArtefact(${JSON.stringify(m.artefact.id)})`); verifier(await attendre(() => js(`const f=[...document.querySelectorAll('iframe')].find(x=>x.offsetParent);return !!f&&f.srcdoc.includes('<svg')`), 10_000), 'elle s’affiche à côté'); await new Promise(r => setTimeout(r, 700)); await photo(`c${i + 1}`);
  }
  for (const t of ['génère moi une image d\'un lion qui court dans la savane au coucher du soleil', 'genere moi une image', 'crée une musique douce pour ma vidéo', 'anime moi cette photo']) { const m = await dire(t); verifier(m.texte && !outils(m.texte) && m.texte.length < 220, `« ${t} » : une phrase simple, aucune liste d’outils`); }
  const envoi = await js(`const c=document.createElement('canvas');c.width=1200;c.height=800;const x=c.getContext('2d');const g=x.createLinearGradient(0,0,1200,800);g.addColorStop(0,'#2f7d4f');g.addColorStop(1,'#f8cf86');x.fillStyle=g;x.fillRect(0,0,1200,800);x.fillStyle='#fff';x.fillRect(480,280,240,240);const b=await new Promise(o=>c.toBlob(o,'image/jpeg'));const r=await fetch('/api/piece',{method:'POST',headers:{'x-mandat':JETON,'x-nom':'vacances.jpg','x-session':${JSON.stringify(session.id)}},body:b});return await r.json()`), id = envoi?.id || envoi?.piece?.id;
  if (!verifier(id, 'la photo est jointe')) return console.log(envoi);
  const m = await dire('voilà', [id]); verifier(/Je fabrique ta vidéo/.test(m.texte), 'la photo jointe est mise en mouvement, sans redemander');
  const T = await import('../src/travaux.mjs'), fait = await attendre(() => T.liste().find(t => t.type === 'montage' && t.resultat), 120_000, 500); if (verifier(fait, 'la vidéo de la photo est faite')) copyFileSync(fait.resultat.chemin, join(sorties, 'photo.mp4'));
}

try {
  await cdp('Runtime.enable'); await cdp('Page.enable'); await cdp('Page.navigate', { url: page });
  await attendre(() => js(`return typeof ouvrirSession==='function'&&document.readyState==='complete'`).catch(() => false), 20_000); await js(`await ouvrirSession(${JSON.stringify(session.id)})`);
  if (!reponse && question) {
    const dit = () => S.lireSession(session.id).messages.filter(m => m.qui === 'lion').at(-1), [ok, s] = await chrono(async () => { js(`return envoyer(${JSON.stringify(question)})`).catch(e => erreurs.push(e.message)); return attendre(async () => dit()?.texte && !(await js('return !!envoyer.enRoute')), 280_000); });
    verifier(ok, `Léo répond à « ${question} » en ${s} s`); console.log(dit()?.texte); verifier(await attendre(() => js(`return [...document.querySelectorAll('button')].some(b=>b.textContent.includes('Explication animée détaillée')&&b.offsetParent)`), 10_000), 'le bouton « Explication animée détaillée » est sous cette réponse'); await photo('0-reponse');
  }
  if (sujet === 'creations') { await creations(); throw null; }
  dehors.length = 0;
  const [vu, s1] = await chrono(async () => { if (sujet === 'simulation') await taper(demande); else js(`return envoyer(${JSON.stringify(demande)})`).catch(e => erreurs.push(e.message)); return attendre(async () => /Valider et regarder/.test(await texte()), opt('ollama') ? 280_000 : 20_000); });
  verifier(vu, `le scénario est proposé en ${s1} s`); console.log(await texte()); await js(`[...document.querySelectorAll('.ani')].pop().scrollIntoView()`); await photo('1-scenario');
  if (!reponse) console.log(S.lireSession(session.id).messages.at(-1).texte);
  if (opt('ollama') && sujet !== 'simulation') { const autres = dehors.filter(a => !/^https:\/\/fr\.(?:vikidia|wikipedia)\.org\/w\/api\.php\?/.test(a)); verifier(!autres.length || /actu/i.test(demande), `seules les encyclopédies sont lues : ${dehors.length} pages demandées${autres.length ? ` (et ${autres.join(', ')})` : ''}`); for (const a of dehors) console.log('  ' + decodeURIComponent(a).slice(0, 220)); const j = S.lireSession(session.id).messages.at(-1); const a = JSON.parse(readFileSync(join(etat, 'animations', j.animation.id + '.json'), 'utf8')); for (const x of a.scenario.scenes) console.log(`  ${x.tableau ? `{${x.tableau.monde} : ${x.tableau.gestes.map(g => [g.verbe, ...['a', 'b', 'c'].map(k => x.tableau.acteurs.find(q => q.id === g[k])?.nom).filter(Boolean)].join(' ')).join(' ; ')}} ` : '{ancien dessin} '}${x.simple ? '(proposé : ' + x.simple + ') ' : ''}${x.qui}/${x.action}/${x.decor}/${x.objet} [${x.court}] ${x.chiffre || ''} : ${x.texte}`); console.log('--- phrases refusées'); for (const x of a.refus || []) console.log('  ' + x.join(' : ')); }
  // La phrase simple que Léo propose sans oser la mettre : le bouton la prend, et la scène dit que ce sont tes mots.
  if (!opt('tel-quel') && await clic('Prendre la phrase simple')) { verifier(await attendre(async () => /Tes mots/.test(await texte()), 10_000), 'la phrase simple proposée se prend d’un clic'); await photo('1-simple'); }
  if (sujet === 'simulation') {
    const reste = () => js(`const m=/reste, après l’impôt\\s*([^\\n]+)/i.exec([...document.querySelectorAll('.ani')].pop().innerText);return m&&m[1]`), bouger = v => js(`const l=[...[...document.querySelectorAll('.ani')].pop().querySelectorAll('input[type=range]')].find(x=>/part de no/i.test(x.getAttribute('aria-label')||x.closest('label,div')?.textContent||''));if(!l)return false;l.value=${v};l.dispatchEvent(new Event('input',{bubbles:true}));l.dispatchEvent(new Event('change',{bubbles:true}));return true`);
    const avant = await reste(); verifier(await bouger(50), 'le curseur « Part de Noé » est là'); const apres = await attendre(async () => { const x = await reste(); return x !== avant && x; }, 10_000); verifier(apres, `le résultat suit le curseur : ${avant} → ${apres}`);
    verifier(await attendre(async () => /Sa part, 50 %/.test(await texte()), 15_000), 'les phrases du film suivent aussi'); await photo('1-curseur'); verifier(await clic('Remettre les chiffres du début') && await attendre(async () => /Sa part, 16 %/.test(await texte()), 15_000), 'les chiffres du début reviennent d’un clic');
    verifier(!dehors.length, `rien n’est demandé à Internet pour cette simulation${dehors.length ? ' : ' + dehors.join(', ') : ''}`);
  }
  if (opt('haut')) { await clic('Téléphone'); await attendre(async () => js(`return !!document.querySelector('.ani-haut')`), 10_000); }
  await clic('Valider et regarder'); verifier(await attendre(async () => /Faire la vidéo/.test(await texte()), 30_000), 'l’animation se joue dans la discussion');
  if (opt('voix')) {
    verifier(await clic('Ajouter ma voix'), 'le bouton de la voix est proposé'); const [ok, s] = await chrono(() => attendre(async () => { const t = await texte(); return /et la voix/.test(t) && /Faire la vidéo/.test(t); }, 400_000, 1000)); verifier(ok, `la vraie voix est ajoutée et utilisée (${s} s)`); if (ok && sujet === 'simulation') { const n = readdirSync(join(etat, 'pieces', 'animations'), { recursive: true }).filter(f => String(f).endsWith('.wav')).length; verifier(n >= 16, `chaque scène a sa voix (${n} sons)`); } if (!ok) console.log(await texte());
    const j = S.lireSession(session.id).messages.at(-1).animation.id, d = join(etat, 'pieces', 'animations', j); if (existsSync(d)) for (const f of readdirSync(d)) copyFileSync(join(d, f), join(sorties, f)); copyFileSync(join(etat, 'animations', j + '.json'), join(sorties, 'scenario.json'));
  }
  await js(`[...document.querySelectorAll('.anim-lecteur')].pop().scrollIntoView()`); const image = () => js(`const c=[...document.querySelectorAll('.anim-toile')].pop();return c.toDataURL('image/jpeg',.5).length+':'+document.querySelector('.anim-curseur').value`); const a = await image(); await new Promise(r => setTimeout(r, 4500)); const b = await image(); await photo('2-lecture'); verifier(a !== b, `l’image bouge (${a} → ${b}) ${a === b ? await js(`return 'cachée : '+document.hidden+', bouton : '+document.querySelector('.anim-jouer').textContent+', mouvement réduit : '+matchMedia('(prefers-reduced-motion:reduce)').matches`) : ''}`);
  verifier(await clic('Faire la vidéo'), 'le bouton de la vidéo répond'); const [fini, s3] = await chrono(() => attendre(async () => { const t = await texte(); return /Ta vidéo est prête|pas marché|ne sait pas/.test(t) && t; }, 400_000, 500)); const v = await js(`return animationDansChat.derniere||null`);
  verifier(v, `la vidéo est faite en ${s3} s pour ${v?.duree?.toFixed(1)} s de film (${v?.images} images, son : ${v?.son || 'aucun'}, ${((v?.taille || 0) / 1e6).toFixed(1)} Mo)`); if (!v) console.log(fini); await js(`[...document.querySelectorAll('.ani-video')].pop()?.scrollIntoView()`); await new Promise(r => setTimeout(r, 1500)); await photo('3-video');
  if (v) { verifier(existsSync(v.chemin), `la vidéo est rangée : ${v.nom}`); copyFileSync(v.chemin, join(sorties, 'film.mp4')); verifier(await js(`const e=[...document.querySelectorAll('.ani-video')].pop();for(let i=0;i<40&&!(e.duration>0);i++)await new Promise(r=>setTimeout(r,250));return e.duration>5`), 'la page sait relire la vidéo'); }
  await js(`await ouvrirSession(${JSON.stringify(session.id)})`); verifier(await attendre(async () => /Faire la vidéo/.test(await texte()), 20_000), 'après avoir rouvert la discussion, l’animation est toujours là');
} catch (e) { if (e) { verifier(false, String(e?.stack || e)); await photo('panne').catch(() => {}); } }
verifier(!erreurs.length, `aucune erreur dans la page${erreurs.length ? ' : ' + erreurs.join('\n') : ''}`);
ws.close(); p.kill(); await new Promise(r => setTimeout(r, 800)); try { rmSync(profil, { recursive: true, force: true }); rmSync(etat, { recursive: true, force: true }); } catch { /* Windows garde parfois un fichier un instant */ }
process.exit(rate ? 1 : 0);
