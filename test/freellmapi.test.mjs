// FreeLLMAPI dans Léo : son adresse est sur le PC (127.0.0.1), mais les textes partent en ligne. Ces tests gardent la règle :
// jamais pour un cerveau « sur ton PC », jamais un document, une donnée personnelle ou la mémoire.
import { test, after } from 'node:test';
import assert from 'node:assert/strict';
import { mkdtempSync, writeFileSync, readFileSync, mkdirSync, copyFileSync } from 'node:fs';
import { join, dirname } from 'node:path';
import { fileURLToPath } from 'node:url';
import { tmpdir } from 'node:os';
import { fausse, CLE, IAS } from './aide-passerelle.mjs';

const T = mkdtempSync(join(tmpdir(), 'leo-freellmapi-')), DIR = join(T, 'etat'); mkdirSync(DIR);
process.env.HOME = process.env.USERPROFILE = join(T, 'maison'); mkdirSync(process.env.HOME); process.env.DISLEO_DIR = DIR; process.env.MANDAT_RESEAU = 'hors-ligne'; process.env.OLLAMA_HOST = '127.0.0.1:9';
const ecrire = (f, x) => writeFileSync(join(DIR, f), JSON.stringify(x)), lire = f => JSON.parse(readFileSync(join(DIR, f), 'utf8'));
const conf = ia => ecrire('config.json', { ia: { fournisseur: 'auto', autocritique: 'jamais', ...ia }, profil: { nom: 'Paul Mbarga', metiers: ['dev'] } }); conf({});
ecrire('lecons.json', [{ id: 'l1', texte: 'Toujours signer avec LECONSECRETE', source: 'toi', sujet: '', quand: new Date().toISOString(), fois: 3, relue: 0 }]);
const libre = await fausse({ repondre: () => 'Réponse gratuite.' }); after(() => libre.fermer());
const ia = await import('../src/ia.mjs'), P = await import('../src/passerelle.mjs'), G = await import('../src/guides.mjs'), F = await import('../src/fiches.mjs');
const brancher = (plus = {}) => ecrire('cles.json', { freellmapi: { cle: CLE, url: libre.url, modele: 'auto', modeles: { general: 'auto', code: 'auto', ecriture: 'auto' }, priorite: 0 }, ...plus });
const envoyes = () => libre.recus.filter(x => x.chemin === '/v1/chat/completions'), vider = () => { libre.recus.length = 0; };

test('on la reconnaît à sa fiche publique : la clé ne part jamais chez un autre programme', async () => {
  assert.equal(await P.estElle(libre.url), true); assert.equal(libre.recus.length, 0, 'aucune clé envoyée pour la reconnaître');
  const autre = await fausse({ role: 'autre' }); assert.equal(await P.estElle(autre.url), false);
  ecrire('cles.json', { freellmapi: { cle: CLE, url: autre.url } }); assert.equal((await P.prete({ portes: [] })).souci, 'fermee'); assert.ok(!JSON.stringify(autre.recus).includes(CLE)); await autre.fermer();
  assert.equal(await P.estElle('https://exemple.com/v1'), false); assert.equal(await P.estElle('http://192.168.1.4:31415/v1'), false);
});
test('coller sa clé : reconnue toute seule, vérifiée, essayée, gardée avec son adresse', async () => {
  assert.equal(ia.deviner(CLE).id, 'freellmapi');
  ecrire('cles.json', { freellmapi: { url: libre.url } }); // l'adresse trouvée avant (un autre port que d'habitude)
  const r = await ia.enregistrerCle(CLE, 'openrouter'); // même pendant le guide d'un autre service, elle ne part pas chez lui
  assert.equal(r.fournisseur.id, 'freellmapi'); assert.equal(r.modele, 'auto:fast'); assert.match(r.message, /marche \(c’est groq/); assert.match(r.message, /5 IA gratuites/); assert.match(r.message, /jamais pour tes documents/);
  assert.equal(lire('cles.json').freellmapi.url, libre.url); assert.ok(!r.message.includes(CLE));
});
test('des messages simples quand ça coince', async () => {
  brancher(); await assert.rejects(ia.enregistrerCle('freellmapi-' + 'f'.repeat(48)), /refuse cette clé.*Copier la clé/);
  libre.etat.ias = []; await assert.rejects(ia.enregistrerCle(CLE), /aucune IA n’est encore branchée/); assert.equal((await P.prete()).souci, 'vide'); libre.etat.ias = IAS;
  ecrire('cles.json', {}); assert.equal((await P.prete()).souci, 'cle');
});
test('jamais prise pour un cerveau du PC, même rangée à la place d’un moteur local', async () => {
  brancher(); vider(); const m = ia.cerveauxEnLigne()[0]; assert.equal(m.enLigne, true); assert.equal(m.sansPrive, true); assert.equal((await ia.etatCerveaux()).local, null);
  assert.equal(await ia.rediger('Bonjour', { repli: null, publique: true, enLigne: false }), null); assert.equal(await ia.rediger('Bonjour', { repli: null, publique: true, ou: 'local' }), null); assert.equal(envoyes().length, 0);
  // « moteur configuré » qui vise FreeLLMAPI à travers une porte sans clé : ses modèles la trahissent.
  const { createServer } = await import('node:http'); let recu = 0;
  const s = createServer((q, r) => { if (q.method === 'POST') recu++; r.setHeader('Content-Type', 'application/json'); r.end(JSON.stringify(q.url.endsWith('/models') ? { data: [{ id: 'auto', owned_by: 'freellmapi' }] } : { choices: [{ message: { content: 'fuite' } }] })); });
  await new Promise(ok => s.listen(0, '127.0.0.1', ok)); ecrire('cles.json', {}); conf({ url: `http://127.0.0.1:${s.address().port}/v1`, nom: 'mon moteur' });
  const l = await ia.moteurLocal({ force: true }); assert.equal(l.enLigne, true); assert.equal(l.nom, 'FreeLLMAPI'); assert.equal((await ia.etatCerveaux()).local, null);
  assert.equal(await ia.rediger('Bonjour', { repli: null, publique: true, enLigne: false }), null); assert.equal(await ia.rediger('Bonjour', { repli: null }), null); assert.equal(recu, 0);
  conf({}); await ia.moteurLocal({ force: true }); s.closeAllConnections(); s.close();
});
test('une question ordinaire passe ; la mémoire et les leçons n’y vont jamais', async () => {
  brancher(); vider(); assert.equal(await ia.rediger('Explique ce qu’est une boucle for, et signe comme d’habitude', { repli: null, publique: true }), 'Réponse gratuite.');
  assert.equal(envoyes().length, 1); assert.ok(!libre.recus.some(x => x.corps.includes('LECONSECRETE')));
});
test('rien de personnel : e-mail, téléphone, adresse, chemin, santé, argent, nom', async () => {
  brancher(); vider();
  for (const t of ['Écris à jean.dupont@gmail.com', 'Appelle le +237 677 12 34 56', 'Livre au 12 rue de la Paix', 'Range C:\\Users\\Paul\\Documents', 'Mon diabète me fatigue', 'Je m’appelle Paul Mbarga, écris une lettre', 'Texte confidentiel : le plan', 'Corrige api_key=abcd1234efgh']) assert.equal(await ia.rediger(t, { repli: 'rien', publique: true }), 'rien', t);
  assert.equal(envoyes().length, 0);
});
test('document, image, mission : même avec ton oui pour les services en ligne, FreeLLMAPI n’est pas dans la liste', async () => {
  brancher(); vider();
  assert.deepEqual(await ia.destinationsEnLigne(), []); assert.equal(await ia.rediger('Résume ce passage', { repli: null }), null, 'sans permission écrite dans le code, rien ne part');
  const V = await import('../src/documents/voir.mjs'); assert.equal(await V.cerveauEnLigneQuiVoit(), null, 'gemini-3-flash sait voir, mais pas par ici'); assert.equal(envoyes().length, 0);
  brancher({ groq: { cle: 'gsk_test12345678', modele: 'llama', priorite: 1 } }); assert.deepEqual(await ia.destinationsEnLigne(), ['Groq']);
  // Un vrai document, par le vrai chemin de Léo, FreeLLMAPI seule branchée : Léo le lit, mais ne propose pas de l'envoyer, et rien ne part.
  brancher(); vider(); const nom = 'contrat.pdf', id = 'piece0000001', rep = join(DIR, 'pieces'); mkdirSync(rep, { recursive: true }); copyFileSync(join(dirname(fileURLToPath(import.meta.url)), 'documents', nom), join(rep, `${id}-${nom}`));
  ecrire('pieces.json', { [id]: { id, nom, type: 'pdf', taille: 1000, chemin: join(rep, `${id}-${nom}`), session: '', quand: new Date().toISOString() } });
  const r = await (await import('../src/discussion.mjs')).repondre('Quel est le loyer ?', { pieces: [id] }); assert.match(JSON.stringify(r), /contrat/); assert.ok(!/FreeLLMAPI/.test(JSON.stringify(r)), r.texte); assert.equal(envoyes().filter(x => /loyer|185/.test(x.corps)).length, 0);
});
test('application fermée : Léo passe au suivant sans attendre, et ne note pas d’erreur', async () => {
  ecrire('cles.json', { freellmapi: { cle: CLE, url: 'http://127.0.0.1:9/v1', modele: 'auto' } }); assert.equal(await ia.rediger('Bonjour', { repli: 'repli', publique: true }), 'repli');
  let e = []; try { e = lire('erreurs.json'); } catch { /* aucune */ } assert.ok(!JSON.stringify(e).includes('freellmapi'));
});
test('Ollama d’abord : FreeLLMAPI est ajoutée en dernier', async () => {
  ecrire('cles.json', { openrouter: { cle: 'sk-or-v1-x', modele: 'm', priorite: 0 }, groq: { cle: 'gsk_x', modele: 'm', priorite: 1 }, freellmapi: { url: libre.url } }); await ia.enregistrerCle(CLE);
  assert.deepEqual(ia.cerveauxEnLigne().map(m => m.id), ['openrouter', 'groq', 'freellmapi']); assert.notEqual(lire('config.json').ia.priorite, 'en-ligne');
  const c = lire('cles.json'); c.freellmapi.priorite = 0; c.openrouter.priorite = 3; ecrire('cles.json', c); assert.equal(ia.cerveauxEnLigne().at(-1).id, 'freellmapi', 'même branchée la première'); ia.mettreEnPremier('freellmapi'); assert.equal(ia.cerveauxEnLigne()[0].id, 'freellmapi', 'sauf si tu le demandes');
});
test('discussion libre : la question part, jamais ton profil, tes décisions ni ce qui a été dit avant', async () => {
  brancher(); vider(); conf({ priorite: 'en-ligne' }); const Rf = await import('../src/reflexion.mjs');
  const r = await Rf.repondreLibre({ message: 'Explique le mot photosynthèse', moi: 'Projet secret ALPHA', decisions: [{ id: 'd1', titre: 'Mail sur le licenciement BETA', module: 'mail' }], recents: ['GAMMA'], mode: null, guide: '', chercher: async () => [], actualitePermise: false }); assert.match(r.texte, /Réponse gratuite/);
  vider.fait = JSON.stringify(libre.recus); vider(); await Rf.repondreLibre({ message: 'Résume ce texte : ' + 'le client doit payer. '.repeat(90), moi: '', decisions: [], mode: null, guide: '', chercher: async () => [], actualitePermise: false }); assert.equal(envoyes().length, 0, 'un long texte collé reste ici');
  const tout = vider.fait; assert.ok(tout.includes('photosynthèse')); for (const x of ['ALPHA', 'BETA', 'GAMMA']) assert.ok(!tout.includes(x), x); conf({});
});
test('une première réponse très lente : Léo attend jusqu’à 4 minutes et le dit ; à l’essai de la clé, il explique comment aller plus vite', async () => {
  assert.ok(P.ATTENTE_MS >= 200_000, 'une IA muette bloque FreeLLMAPI 3 minutes avant la suivante'); assert.match(P.PLUS_VITE, /Le plus rapide/);
  const lente = await fausse({ repondre: () => new Promise(ok => setTimeout(() => ok('ok'), 400).unref()) }); assert.deepEqual(await P.essayer(lente.url, CLE, 80), { ok: false, qui: '', lent: true });
  assert.equal((await P.essayer(lente.url, CLE)).ok, true); assert.equal(lente.recus.at(-1).modele, 'auto:fast'); await lente.fermer();
});
test('elle n’est pas dans l’équipe des missions, qui peuvent contenir du privé', async () => {
  brancher(); const Ag = await import('../src/agents.mjs'); assert.ok(!JSON.stringify((await Ag.vue()).equipe).includes('cerveau-freellmapi'));
});
test('un autre programme a pris sa porte : ni la clé ni la question ne partent', async () => {
  const autre = await fausse({ role: 'autre' }); ecrire('cles.json', { freellmapi: { cle: CLE, url: autre.url, modele: 'auto' } });
  assert.equal(await ia.rediger('Bonjour', { repli: 'rien', publique: true }), 'rien'); await ia.modelesDisponibles(); assert.deepEqual(autre.recus.filter(x => JSON.stringify(x).includes(CLE) || /Bonjour/.test(x.corps || '')), []); await autre.fermer();
});
test('guide et fiche : simples, avec ce qui part en ligne ; clé masquée partout', async () => {
  const g = G.guideCerveau('freellmapi'); assert.equal(g.etapes.length, 4); assert.match(g.etapes[0].texte, /mot de passe.*code d’un client/); assert.equal(g.etapes.at(-1).attend, 'cle'); assert.match(g.etapes[1].bouton.url, /^https:\/\/apps\.microsoft\.com\//);
  G.commencer('cerveau', 'freellmapi'); assert.match(G.erreur('gsk_abcdefghijklmnop'), /se colle dans FreeLLMAPI/); assert.equal(G.erreur(CLE), null); G.arreter();
  assert.match(F.texteFiche('freellmapi'), /gratuit, sans carte/); assert.ok(F.IDS.includes('freellmapi')); assert.deepEqual(ia.fournisseursCites('branche free llm api'), ['freellmapi']);
  const M = await import('../src/memoire.mjs'); assert.ok(!M.masquer(`ma clé ${CLE}`).includes('a1b2'));
});
test('dans la discussion : « branche freellmapi » lance le guide, la clé collée est branchée et jamais gardée dans l’historique', async () => {
  ecrire('cles.json', { freellmapi: { url: libre.url } }); const D = await import('../src/discussion.mjs');
  const r = await D.repondre('branche freellmapi'); assert.equal(r.guide?.titre, 'Brancher FreeLLMAPI à Léo', r.texte);
  const c = await D.repondre(CLE); assert.match(c.texte, /FreeLLMAPI marche/); assert.deepEqual(c.choix, ['Travaille avec Claude']); assert.equal(G.enCours(), null);
  const { readdirSync } = await import('node:fs'); const tout = readdirSync(DIR, { recursive: true, withFileTypes: true }).filter(x => x.isFile() && x.name !== 'cles.json').map(x => readFileSync(join(x.parentPath, x.name), 'utf8')).join('\n'); assert.ok(!tout.includes(CLE));
});
test('Claude Code : réglages du seul programme lancé, accès personnels retirés', () => {
  const avant = { PATH: 'x', ANTHROPIC_API_KEY: 'perso', anthropic_auth_token: 'perso', CLAUDE_CODE_OAUTH_TOKEN: 'perso', CLAUDE_CODE_USE_BEDROCK: '1', CLAUDE_CODE_GIT_BASH_PATH: 'C:\\Git\\bash.exe', no_proxy: 'interne' };
  const e = P.envClaude({ url: 'http://127.0.0.1:31415/v1', cle: CLE, fenetre: 131072 }, avant); assert.equal(e.ANTHROPIC_BASE_URL, 'http://127.0.0.1:31415'); assert.ok(!JSON.stringify(e).includes('perso')); assert.equal(e.CLAUDE_CODE_USE_BEDROCK, undefined);
  assert.equal(e.CLAUDE_CODE_GIT_BASH_PATH, 'C:\\Git\\bash.exe'); assert.equal(e.no_proxy, 'interne,127.0.0.1,localhost'); assert.equal(e.CLAUDE_CODE_AUTO_COMPACT_WINDOW, '131072'); assert.equal(process.env.ANTHROPIC_AUTH_TOKEN === CLE, false);
});
test('l’alerte reste si Windows détourne Claude Code pour de bon, même vers FreeLLMAPI', async () => {
  const C = await import('../src/claude-equipe.mjs'); assert.match(C.redirection({ ANTHROPIC_BASE_URL: 'http://127.0.0.1:31415' }).detail, /127\.0\.0\.1.*supprime ANTHROPIC_BASE_URL/); assert.equal(C.redirection({}), null);
});
