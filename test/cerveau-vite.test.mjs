// Séance 30 : le cerveau du PC ne relit que ce qui est nouveau. Aucun réseau : un faux Ollama sur ce PC, qui note ce qu'il reçoit.
import { test, after } from 'node:test';
import assert from 'node:assert/strict';
import { createServer } from 'node:http';
import { mkdtempSync, writeFileSync } from 'node:fs';
import { join } from 'node:path';
import { tmpdir } from 'node:os';
import { dansLeTemps } from './aide-vitesse.mjs';

const recus = []; let attente = 0, contexte = 4096;
const ollama = createServer(async (req, res) => {
  const m = []; for await (const c of req) m.push(c); const j = m.length ? JSON.parse(Buffer.concat(m)) : {};
  res.setHeader('Content-Type', 'application/json');
  if (req.url === '/v1/models') return res.end(JSON.stringify({ data: [{ id: 'qwen3:4b' }] }));
  if (req.url === '/api/tags') return res.end(JSON.stringify({ models: [{ name: 'qwen3:4b', model: 'qwen3:4b' }] }));
  if (req.url === '/api/ps') return res.end(JSON.stringify({ models: [{ name: 'qwen3:4b', context_length: contexte }] }));
  const r = { url: req.url, corps: j, coupe: false }; recus.push(r); res.on('close', () => { r.coupe = !res.writableEnded; });
  if (attente) await new Promise(ok => setTimeout(ok, attente));
  if (!res.destroyed) res.end(JSON.stringify({ response: j.format?.properties?.reponse ? '{"reponse":"Bien sûr, voilà."}' : 'ok', done: true }) + '\n');
});
await new Promise(ok => ollama.listen(0, '127.0.0.1', ok)); after(() => { ollama.close(); ollama.closeAllConnections?.(); });
const dossier = mkdtempSync(join(tmpdir(), 'leo-vite-')); process.env.MANDAT_DIR = dossier; process.env.DISLEO_DIR = dossier;
process.env.OLLAMA_HOST = `127.0.0.1:${ollama.address().port}`;
const regler = (ia, cles = {}) => { writeFileSync(join(dossier, 'config.json'), JSON.stringify({ ia: { fournisseur: 'auto', ...ia } })); writeFileSync(join(dossier, 'cles.json'), JSON.stringify(cles)); };
regler({});
const { repondre } = await import('../src/discussion.mjs'), P = await import('../src/preparer.mjs'), Fo = await import('../src/cerveau-fond.mjs'), F = await import('../src/fenetre.mjs'), M = await import('../src/memoire.mjs'), I = await import('../src/ia.mjs'), D = await import('../src/difficulte.mjs');
const { jetons } = await import('../src/documents/passages.mjs'), { inviteDebut } = await import('../src/cerveau-direct.mjs');
Fo.reglerCalme(1e6); // pas de résumé pendant les tests, sauf celui qui le demande
const commun = (a, b) => { let k = 0; while (k < a.length && a[k] === b[k]) k++; return k; };

test('d’un message à l’autre, le début est pareil : le cerveau du PC ne relit que la fin', async () => {
  M.ajouterLecon('Toujours me proposer un plan court', { source: 'toi' });
  recus.length = 0; let session = null;
  for (const dit of ['je me sens un peu perdu avec tous mes projets, tu me conseilles de commencer par quoi ?', 'et si je n’ai qu’une heure par jour ?', 'donne-moi trois idées de cadeau pour ma mère qui aime le jardin']) {
    await P.preparer(session ?? false); const r = await repondre(dit, { session, nouvelle: !session }); session = r.session; assert.match(r.texte, /Bien sûr/);
  }
  assert.equal(recus.length, 6, 'une préparation et une réponse par message');
  for (let i = 0; i < 6; i += 2) {
    const [prep, vrai] = [recus[i].corps, recus[i + 1].corps];
    assert.ok(vrai.prompt.startsWith(prep.prompt), 'la préparation est le début exact de la vraie demande, lettre par lettre');
    assert.equal(prep.options.num_predict, 1); assert.equal(prep.keep_alive, F.GARDER.keep_alive); assert.equal(vrai.keep_alive, F.GARDER.keep_alive);
    if (i) assert.ok(commun(recus[i - 1].corps.prompt, vrai.prompt) > 4000, 'le message d’avant a déjà tout lu, ou presque');
  }
  const p = recus[5].corps.prompt;
  assert.equal(p.split('une heure par jour').length - 1, 1, 'l’échange en cours n’est dit qu’une fois');
  assert.ok(p.indexOf('plan court') > p.indexOf('L’échange en cours'), 'ce qui change (les leçons) vient après ce qui ne change pas');
  assert.ok(p.indexOf('Son message') > p.indexOf('plan court'), 'ta phrase vient en dernier');
});

test('la préparation : jamais deux fois pour rien, jamais si le cerveau du PC n’est pas devant, et rien ne sort du PC', async t => {
  P.oublier(); recus.length = 0;
  assert.equal(await P.preparer(false), 'prepare'); assert.equal(await P.preparer(false), 'deja'); assert.equal(recus.length, 1);
  P.oublier(); regler({ fournisseur: 'aucune' }); assert.equal(await P.preparer(false), 'inutile');
  regler({ reflexion: 'approfondie' }); assert.equal(await P.preparer(false), 'inutile');
  regler({ priorite: 'en-ligne' }, { groq: { cle: 'gsk_essai', modele: 'x', priorite: 0 } }); assert.equal(await P.preparer(false), 'inutile');
  assert.equal(recus.length, 1); regler({});
  attente = 300; t.after(() => { attente = 0; }); P.oublier();
  const p = P.preparer(false); await new Promise(ok => setTimeout(ok, 120)); Fo.laisserLaPlace(); // un document à lire : il passe devant
  assert.equal(await p, 'interrompu');
});

test('inviteDebut s’arrête juste après le dernier mot', () => {
  const t = inviteDebut([{ role: 'system', content: 'règle' }, { role: 'user', content: 'début' }]); assert.ok(t.endsWith('<|im_start|>user\ndébut')); assert.doesNotMatch(t, /assistant|think/);
});

test('le résumé d’une discussion attend le calme, laisse la place, puis reprend', async () => {
  Fo.reglerCalme(20); let essais = 0, finis = 0;
  const tache = async s => { essais++; await new Promise((ok, ko) => { const m = setTimeout(ok, 150); s.addEventListener('abort', () => { clearTimeout(m); ko(new Error('place')); }); }); finis++; };
  await Fo.passerDevant(async () => { Fo.auCalme('d1', tache); await new Promise(ok => setTimeout(ok, 60)); assert.equal(essais, 0, 'rien pendant ta réponse'); });
  await new Promise(ok => setTimeout(ok, 70)); assert.equal(essais, 1);
  await Fo.passerDevant(async () => {}); assert.equal(finis, 0, 'interrompu');
  for (let i = 0; i < 60 && !finis; i++) await new Promise(ok => setTimeout(ok, 50));
  assert.equal(essais, 2); assert.equal(finis, 1); await new Promise(ok => setTimeout(ok, 80)); assert.equal(essais, 2, 'fini : pas refait'); Fo.reglerCalme(1e6);
});
test('un travail de fond ne se chasse pas lui-même', async () => { assert.equal(await Fo.enFond(async s => { Fo.laisserLaPlace(); return s.aborted; }), false); });

test('trop long pour Ollama : la mémoire cède, puis le milieu ; jamais le début ni ta phrase', () => {
  const debut = 'RÈGLES DE LÉO. '.repeat(200), suite = 'page web '.repeat(3000) + '\nSon message : quelle heure est-il ?', memoire = 'leçon utile\n'.repeat(300);
  const r = F.tenir({ debut, memoire, suite, regle: 'x'.repeat(369) }), total = jetons(r.texte) + jetons('x'.repeat(369)) + r.max;
  assert.ok(total <= 4096, `${total} jetons`); assert.ok(r.max >= 200); assert.ok(r.texte.startsWith(debut)); assert.ok(r.texte.endsWith('quelle heure est-il ?')); assert.match(r.texte, /passage retiré/); assert.doesNotMatch(r.texte, /leçon utile/);
  const court = F.tenir({ debut: 'a', memoire: 'b', suite: 'c' }); assert.deepEqual(court, { texte: 'ab\n---\nc', max: 1200, coupe: false }, 'rien ne change quand tout tient');
  const m = F.tenir({ debut: 'a'.repeat(6000), memoire, suite: 'q'.repeat(2500) }); assert.ok(m.texte.endsWith('q'.repeat(2500)), 'la demande reste entière'); assert.ok(jetons(m.texte) + 500 <= 4096); assert.ok(m.texte.includes('leçon utile') && m.texte.length < 6000 + memoire.length + 2500);
  assert.equal(F.tenir({ debut, memoire, suite, place: 32768 }).texte.length, debut.length + memoire.length + suite.length + 5, 'une grande fenêtre : rien n’est retiré');
});
test('une longue demande part raccourcie, et la réponse ne demande pas plus que la place qui reste', async () => {
  recus.length = 0; await I.rediger('Résume ce texte. ' + 'mot '.repeat(6000) + 'FIN', { repli: null, memoire: false, critique: false });
  const c = recus.at(-1).corps; assert.ok(jetons(c.prompt) + c.options.num_predict <= 4096 + 40, `${jetons(c.prompt)} + ${c.options.num_predict}`); assert.match(c.prompt, /Résume ce texte/); assert.match(c.prompt, /FIN<\|im_end\|>/);
});

test('garder le modèle en mémoire : demandé à Ollama seulement', () => {
  assert.deepEqual(F.garderPour(16 * 2 ** 30), { keep_alive: '30m' }); assert.deepEqual(F.garderPour(4 * 2 ** 30), {}, 'petit PC : le réglage d’Ollama, ou le tien'); assert.deepEqual(F.garderEnTete({ nom: 'LM Studio' }), {}); assert.deepEqual(F.garderEnTete({ nom: 'Ollama', enLigne: true }), {}); assert.deepEqual(F.garderEnTete(null), {});
});

test('facile, normale, difficile', () => {
  for (const [t, n] of [['plus court', 'facile'], ['et si je n’ai qu’une heure par jour ?', 'facile'], ['explique-moi la photosynthèse', 'normale'], ['écris un message pour mon voisin', 'normale'], ['écris une fonction javascript qui trie une liste', 'difficile'], ['fais-moi un business plan pour ma boutique', 'difficile'], ['quels sont les avantages et inconvénients d’une SARL et d’une SAS', 'difficile'], ['mot '.repeat(100), 'difficile'], ['', 'facile'], ['continue', 'normale'], ['quelles sont les 10 plus grandes villes du Cameroun ?', 'normale'], ['recette du ndolé', 'normale'], ['fais-moi un programme de sport sur 4 semaines', 'normale'], ['écris un programme qui trie des photos', 'difficile']]) assert.equal(D.difficulte(t), n, t);
});
test('une demande difficile : le PC répond d’abord, puis un bouton propose le cerveau en ligne, sans rien envoyer', async t => {
  const dehors = [], vrai = globalThis.fetch; t.after(() => { globalThis.fetch = vrai; regler({}); });
  globalThis.fetch = (u, o) => { if (!/^http:\/\/127\.0\.0\.1:/.test(String(u))) { dehors.push(String(u)); return Promise.reject(new TypeError('hors ligne')); } return vrai(u, o); };
  const q = 'quels sont les avantages et inconvénients de me lancer à mon compte cette année ?';
  assert.ok(!(await repondre(q, { nouvelle: true })).choix?.includes(D.PLUS_FORT), 'aucun cerveau en ligne branché : pas de bouton');
  regler({}, { groq: { cle: 'gsk_essai', modele: 'x', priorite: 0 } }); I.moteurLocal({ force: true });
  const r = await repondre(q, { nouvelle: true }); assert.ok(r.choix?.includes(D.PLUS_FORT), JSON.stringify(r.choix)); assert.deepEqual(dehors, []);
  const S = await import('../src/sens.mjs'); assert.deepEqual(S.consigneCerveau(D.PLUS_FORT), { ou: 'en-ligne', question: '' }, 'Léo comprend son propre bouton');
  assert.ok(!(await repondre('et si je n’ai qu’une heure par jour ?', { session: r.session })).choix?.includes(D.PLUS_FORT));
});

// ---------- Corrections après la relecture sécurité (28 déc. 2026) ----------
const LEO = 'RÈGLES DE LÉO. '.repeat(280), FIL = 'L’échange en cours :\n' + 'Lui : une question\nLéo : une réponse\n'.repeat(60);
test('un long message reste entier : les décisions, la skill, puis l’échange cèdent leur place', () => {
  for (const [n, decisions] of [[3000, 12], [5000, 12], [7500, 0]]) {
    const fin = `Son message : TRADUIS EN ANGLAIS : ${'un mot ici '.repeat(n / 11)}FIN`, r = F.tenir({ debut: LEO + FIL, echanges: FIL, memoire: 'leçon\n'.repeat(80), suite: `${decisions} décisions : ${'range ce dossier. '.repeat(decisions * 8)}`, fin, regle: 'x'.repeat(369) });
    assert.ok(r.texte.endsWith(fin), `${n} lettres : le message est entier`); assert.equal(r.coupe, false); assert.ok(r.texte.startsWith(LEO)); assert.ok(jetons(r.texte) + 110 + r.max <= 4096, `${jetons(r.texte)} + ${r.max}`);
  }
});
test('un message vraiment trop long : le début et la fin partent, et Léo le dit', async () => {
  const dit = `Voici mes notes à relire. ${Array.from({ length: 900 }, (_, i) => 1000 + i).join(' ')} QUESTION : tu en penses quoi ?`;
  recus.length = 0; const r = await repondre(dit, { nouvelle: true }), c = recus.at(-1).corps;
  assert.match(c.prompt, /Voici mes notes à relire/); assert.match(c.prompt, /QUESTION : tu en penses quoi \?/); assert.match(c.prompt, /Tu es Léo/); assert.ok(jetons(c.prompt) + c.options.num_predict <= 4096 + 60, `${jetons(c.prompt)} + ${c.options.num_predict}`);
  assert.match(r.texte, /Ton message est très long/);
});
test('raccourcir finit toujours, même avec 131 072 chiffres, et garde la dernière phrase', () => {
  const t = F.milieu('1'.repeat(131072) + ' QUESTION ?', 2000); assert.ok(t.endsWith('QUESTION ?')); assert.ok(jetons(t) <= 2000); assert.ok(F.milieu('1'.repeat(5000), 1).length < 400);
});
test('une préparation pour une autre discussion ne fait pas attendre ta question', async t => {
  t.after(() => { attente = 0; }); P.oublier(); const a = (await repondre('je voudrais parler de mon jardin et de mes tomates', { nouvelle: true })).session;
  attente = 400; recus.length = 0; const p = P.preparer(a); await new Promise(ok => setTimeout(ok, 150)); assert.equal(recus.length, 1);
  await repondre('et si je n’ai qu’une heure par jour ?', { nouvelle: true }); assert.equal(await p, 'interrompu'); assert.equal(recus[0].coupe, true, 'Ollama est libéré tout de suite');
});
test('tu changes de discussion pendant la préparation : la bonne la remplace', async t => {
  attente = 300; t.after(() => { attente = 0; }); P.oublier(); const S = await import('../src/sessions.mjs');
  const p1 = P.preparer(S.courante()); await new Promise(ok => setTimeout(ok, 100)); const p2 = P.preparer(false);
  assert.equal(await p1, 'interrompu'); assert.equal(await p2, 'prepare');
});
test('tu commences à écrire pendant un résumé : il s’arrête', async () => {
  P.oublier(); let arrete = false; const p = Fo.enFond(s => new Promise((ok, ko) => s.addEventListener('abort', () => { arrete = true; ko(new Error('x')); }))); assert.equal(await P.preparer(false), 'prepare'); await p; assert.ok(arrete);
  await Fo.enFond(async () => {}); assert.equal(await P.preparer(false), 'prepare', 'Ollama a lu autre chose : on relit le début');
});
test('une discussion supprimée ou continuée pendant son résumé', async () => {
  const S = await import('../src/sessions.mjs'), faire = () => { const s = S.creer({}); for (let i = 0; i < 8; i++) S.ajouter(s.id, i % 2 ? 'lion' : 'moi', `message ${i} sur mon jardin`); return s.id; };
  const a = faire(); assert.equal(await S.resumerAvecIA(a, async () => { S.supprimer(a); return 'Un résumé.'; }), null); assert.throws(() => S.lireSession(a), /n’existe plus/);
  const b = faire(); assert.equal(await S.resumerAvecIA(b, async () => { S.ajouter(b, 'moi', 'encore une chose'); return 'Un résumé.'; }), 'Un résumé.'); assert.equal(S.lireSession(b).messages.length, 9, 'le message arrivé entre-temps est gardé');
});
test('la préparation est le début exact de la demande, dans chaque mode', async () => {
  const S = await import('../src/sessions.mjs'), R = await import('../src/reflexion.mjs');
  for (const mode of ['apprendre', 'reviser', null]) {
    const id = S.creer({}).id; S.ajouter(id, 'moi', 'bonjour toi'); S.ajouter(id, 'lion', 'bonjour'); if (mode) S.majConversation(id, { mode });
    const avant = await R.debutProchain(id); recus.length = 0; await repondre('je me demande si je tiens le bon rythme avec tout ça', { session: id });
    assert.ok(recus.at(-1).corps.prompt.includes(avant), `mode ${mode}`);
  }
});

test('une skill seulement quand elle sert : les mots de tous les jours ne comptent pas', async () => {
  const Sk = await import('../src/skills.mjs'), A = await import('../src/modules/atelier.mjs'); Sk.installerBase();
  for (const [t, n] of [['donne-moi trois idées de cadeau pour ma mère qui aime le jardin', undefined], ['écris un petit mot gentil pour aller avec la première idée', undefined], ['fais un devis pour un client qui veut un site', 'budget-et-devis'], ['je veux comprendre et apprendre les fractions', 'apprendre-pas-a-pas'], ['compare les prix de deux téléphones et vérifie les sources', 'recherche-fiable'], ['fais un montage vidéo avec sous-titres', 'montage-video'], ['organise mon dossier de projet client', 'organiser-dossier']]) assert.equal(A.skillPour(t)?.nom, n, t);
});

test('un long texte collé est compris vite, avec le même résultat', async () => {
  const C = await import('../src/comprendre.mjs'), long = `${Array.from({ length: 900 }, (_, i) => `${1000 + i} mot${i.toString(36)}`).join(' ')} trie mes mails`;
  dansLeTemps(() => C.comprendre(long), 1500, 'comprendre un long texte');
  assert.equal(C.ressemble('1024', 'mail'), 0); assert.equal(C.ressemble('mial', 'mail'), C.ressemble('mial', 'mail')); assert.ok(C.ressemble('mial', 'mail') >= 0.7); assert.equal(C.comprendre('trie mes mials').meilleure.id, 'mails');
});
