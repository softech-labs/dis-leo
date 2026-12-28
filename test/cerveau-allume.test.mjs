// Les phrases que Léo propose lui-même, avec un cerveau du PC ALLUMÉ (faux Ollama). Sans cerveau elles marchaient déjà : c'est allumé que
// « branche freellmapi » partait au petit modèle, qui parlait d'une branche Git (28 déc. 2026).
import { test, after } from 'node:test';
import assert from 'node:assert/strict';
import { createServer } from 'node:http';
import { mkdtempSync, mkdirSync, writeFileSync } from 'node:fs';
import { join } from 'node:path';
import { tmpdir } from 'node:os';
import { dansLeTemps } from './aide-vitesse.mjs';

let appels = 0, dit = 'Réponse du cerveau.';
const ollama = createServer(async (q, r) => {
  for await (const _ of q) { /* lu */ }
  r.setHeader('Content-Type', 'application/json');
  if (q.method === 'GET') return r.end(JSON.stringify(q.url.endsWith('/models') ? { data: [{ id: 'qwen3:4b' }] } : { models: [{ name: 'qwen3:4b', model: 'qwen3:4b' }] }));
  appels++; r.end(JSON.stringify({ choices: [{ message: { content: dit } }], response: dit, message: { content: dit }, done: true }));
});
await new Promise(ok => ollama.listen(0, '127.0.0.1', ok)); after(() => { ollama.closeAllConnections(); ollama.close(); });
const T = mkdtempSync(join(tmpdir(), 'leo-allume-')), D = join(T, 'etat'); mkdirSync(D);
Object.assign(process.env, { HOME: T, USERPROFILE: T, DISLEO_DIR: D, MANDAT_DIR: D, MANDAT_RESEAU: 'hors-ligne', OLLAMA_HOST: `127.0.0.1:${ollama.address().port}` });
writeFileSync(join(D, 'config.json'), JSON.stringify({ ia: { fournisseur: 'auto', autocritique: 'jamais' }, espaces: [] }));
const vrai = globalThis.fetch; globalThis.fetch = (u, o) => (/^http:\/\/127\.0\.0\.1:/.test(String(u?.url || u)) ? vrai(u, o) : Promise.reject(new TypeError('fetch failed')));
const L = await import('../src/discussion.mjs'), G = await import('../src/guides.mjs'), I = await import('../src/ia.mjs'), Rf = await import('../src/reflexion.mjs'), { ordreDeBrancher } = await import('../src/brancher.mjs');
const demander = async t => { G.arreter(); appels = 0; return L.repondre(t, { nouvelle: true }); };

test('le cerveau est bien allumé : une phrase libre lui est posée', async () => { const r = await demander('Raconte-moi une blague sur les girafes'); assert.ok(appels > 0); assert.match(r.texte, /Réponse du cerveau/); });
test('« branche freellmapi » et tous les autres services : le guide s’ouvre, sans demander au cerveau', async () => {
  const noms = I.EN_LIGNE.map(f => f.nom.split(/[ (]/)[0]); assert.ok(noms.length >= 8);
  for (const t of [...noms.flatMap(n => [`branche ${n}`, `Brancher ${n}`, `connecte ${n}`]), 'branche freellmapi', 'Branche freellmapi', 'branche freellmapi.', 'Léo, branche groq stp', 'branche-moi groq', 'ajoute groq', 'branche nvidia et groq']) {
    const r = await demander(t); assert.match(r.guide?.titre || '', /^Brancher .+ à Léo$/, `${t} → ${r.texte.slice(0, 80)}`); assert.equal(appels, 0, t);
  }
});
const OUI = ['branche freellmapi','brancher freellmapi','branches freellmapi','branché freellmapi','branch freellmapi','Branchez groq','connecte kimi','conecte groq','conecter open router','ajoute groq','free llm api branche le','branche free llm api','branche freelmapi','branche frellmapi','branche free lm api','brnche groq','barnche gorq','Léo, branche-moi groq stp','bonjour léo tu peux brancher open routeur s’il te plaît ?','est-ce que tu peux brancher groq ?','je veux connecter deep seek','comment brancher groq ?','branche nvdia et groq','branche z.ai','branche z ia et nvidia','active qwen','configure openrouter','il faut brancher le cerveau groq','brancher zapier','branche zapié','connecte mon navigateur','branche l’extension chrome','connecte claude','brancher claude code','connecter ollama','branche ma boite mail','connecter gmail','rebranche groq','aide moi à brancher freellmapi','branche qwenn','branche kimmi','Branche une ia groq','brancher moonshot'];
const NON = ['crée une branche git','c’est quoi une branche ?','branche une branche git groq','j’ai branché groq','groq est branché ?','est-ce que groq est branché ?','débranche groq','déconnecte openrouter','ajoute groq à ma liste de courses','ajoute claude à mes contacts','fusionne la branche groq','supprime la branche freellmapi','branche','branche ma télé','connecte mon téléphone','ajoute du lait','liste les branches','passe sur la branche main','ajoute un mail','la branche groq','change de branche','quelle branche ?','blanche','connecte le wifi','brancher un micro','comment ça marche groq ?','utilise groq','git branch','rebase la branche','ajoute un test','branche feature/groq','groq ou kimi ?','merge la branche openrouter dans main','je veux une branche'];
test('toutes les façons de le dire, fautes comprises : cerveau allumé ou éteint, la même réponse', async () => {
  for (const t of OUI) assert.ok(ordreDeBrancher(t), t);
  const essais = ['brancher freellmapi', 'branché freellmapi', 'free llm api branche le', 'brnche freelmapi', 'bonjour léo tu peux brancher open routeur s’il te plaît ?', 'conecter deep seek', 'comment brancher groq ?', 'brancher un cerveau qwenn'];
  const titres = async () => { const l = []; for (const t of essais) { const r = await demander(t); l.push(r.guide?.titre); assert.equal(appels, 0, t); } return l; };
  const allume = await titres(); assert.ok(allume.every(x => /^Brancher .+ à Léo$/.test(x)), allume.join(' | '));
  const conf = ia => writeFileSync(join(D, 'config.json'), JSON.stringify({ ia, espaces: [] })); conf({ fournisseur: 'aucune' }); assert.deepEqual(await titres(), allume); conf({ fournisseur: 'auto', autocritique: 'jamais' });
});
test('les autres branchements : la phrase claire que Léo sait déjà faire', () => {
  for (const [t, p] of [['branche zapié', 'Brancher Zapier'], ['branche l’extension chrome', 'connecte mon navigateur chrome'], ['brancher claude code', 'connecte claude'], ['conecter gmail', 'branche ma boîte mail'], ['brancher olama', 'connecte ollama']]) assert.equal(ordreDeBrancher(t)?.phrase, p, t);
});
test('Git, une question ou autre chose : le guide ne s’ouvre pas', async () => {
  for (const t of NON) assert.equal(ordreDeBrancher(t), null, t);
  for (const t of ['crée une branche git', 'c’est quoi une branche ?', 'la branche groq']) assert.equal((await demander(t)).guide, undefined, t);
});
test('un texte piégé ne bloque pas Léo', () => dansLeTemps(() => { for (const x of ['branche ', 'groq ', 'a', 'free llm api ']) for (const n of [16, 20_000]) ordreDeBrancher(x.repeat(n)); }, 100));
test('le bouton de l’accueil « Comment me présenter à Léo ? » explique comment faire, sans recherche', async () => { const r = await demander('Comment me présenter à Léo ?'); assert.equal(appels, 0); assert.match(r.texte, /branche-moi à ton IA/); });
test('mots-outils traduits par un petit modèle : des boutons, jamais la ligne brute', async () => {
  dit = 'De quoi s’agit-il ?\n\nCHOICE: Voir le guide | Autre chose'; const r = await demander('Parle-moi des girafes du Kenya'); dit = 'Réponse du cerveau.';
  assert.ok(!/CHOICE/.test(r.texte), r.texte); assert.ok(r.choix.includes('Voir le guide') && r.choix.includes('Autre chose'));
  const o = Rf.lireOutils('Voici.\n**CHOICES**: a | b\nSHOW: 2\nSEARCH: prix du riz\nFLASHCARD: q :: r', { fiches: true }); assert.deepEqual([o.texte, o.choix, o.montrer, o.chercher, o.fiches.length], ['Voici.', ['a', 'b'], 2, 'prix du riz', 1]);
  assert.equal(Rf.lireOutils('My choice: tea. Choice : a | b').texte, 'My choice: tea. Choice : a | b', 'une phrase normale reste');
});
test('la réponse en direct cache aussi la ligne traduite', async () => {
  const F = await import('../src/flux.mjs'); let vu = ''; const t = F.tamis(x => { vu += x; }); for (const m of ['Bonjour.\nCHO', 'ICE: a | b\n', 'Fin.\n']) (t.ajouter || t.passer || t.ecrire)(m); t.finir?.(); assert.ok(!/CHOICE|a \| b/.test(vu), vu); assert.match(vu, /Bonjour/);
});
