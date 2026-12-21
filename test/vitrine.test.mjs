// Séance 20 : le résumé public de la vitrine, ses réglages, l'envoi vers Cloudflare et la boucle.
// Aucun vrai réseau ici : l'envoi passe par un faux fetch.
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { request } from 'node:http';
import { execFile } from 'node:child_process';
import { mkdtempSync, mkdirSync, writeFileSync, readFileSync, readdirSync, existsSync } from 'node:fs';
import { join } from 'node:path';
import { tmpdir } from 'node:os';
import { fileURLToPath } from 'node:url';

const TMP = mkdtempSync(join(tmpdir(), 'disleo-vitrine-'));
const DOSSIER = join(TMP, 'etat');
mkdirSync(DOSSIER, { recursive: true });
process.env.HOME = process.env.USERPROFILE = join(TMP, 'maison');
process.env.DISLEO_DIR = DOSSIER;
process.env.MANDAT_RESEAU = 'hors-ligne';
writeFileSync(join(DOSSIER, 'config.json'), JSON.stringify({ ia: { fournisseur: 'aucune' }, profil: { metiers: ['dev'] } }));

const V = await import('../src/vitrine.mjs');
const S = await import('../vitrine/schema.mjs');
const RACINE = fileURLToPath(new URL('..', import.meta.url));
const FICHIER = join(DOSSIER, 'vitrine.json');

const MAINTENANT = Date.parse('2026-12-21T10:00:00.000Z');
const il = min => new Date(MAINTENANT - min * 60_000).toISOString();
let num = 0;
const L = (min, qui, quoi, plus = {}) => ({ n: ++num, t: il(min), qui, nom: qui, quoi, ...plus });

const EQUIPE = [
  { id: 'leo-chef', poste: 'Chef', service: 'direction', type: 'interne' },
  { id: 'leo-web', poste: 'Documentaliste', service: 'recherche', type: 'interne' },
  { id: 'leo-comptable', poste: 'Comptable', service: 'admin', type: 'interne' },
  { id: 'sa-testeur', poste: 'Testeuse qualité', service: 'qualite', type: 'sousagent' },
  { id: 'claude-code', poste: 'Développeuse senior', service: 'dev', type: 'cli' },
  { id: 'cerveau-groq', poste: 'Conseiller IA', service: 'conseil', type: 'cerveau' },
];
const etatDe = (r, service, poste) => r.services.find(s => s.id === service)?.postes.find(p => p.poste === poste)?.etat;

// ---------- Le résumé ----------
test('Vitrine : travail, repos, Claude et ses sous-agents', () => {
  const lignes = [
    L(10, 'leo-web', 'etape-debut', { mission: 'm1', etape: 1 }),
    L(9, 'leo-comptable', 'etape-debut', { mission: 'm1', etape: 2 }),
    L(8, 'leo-comptable', 'etape-fait', { mission: 'm1', etape: 2 }),
    L(7, 'claude:testeur', 'claude-agent-debut', { mission: 'c1' }),
  ];
  const r = V.instantane({ equipe: EQUIPE, lignes, maintenant: MAINTENANT });
  assert.ok(S.valider(r).ok, 'le résumé passe la vérification de Cloudflare');
  assert.equal(etatDe(r, 'recherche', 'Documentaliste'), 'travail');
  assert.equal(etatDe(r, 'admin', 'Comptable'), 'repos');
  assert.equal(etatDe(r, 'qualite', 'Testeuse qualité'), 'travail', 'claude:testeur → sa-testeur');
  assert.equal(etatDe(r, 'dev', 'Développeuse senior'), 'repos', 'par défaut : repos');
  assert.equal(etatDe(r, 'conseil', 'Conseiller IA'), 'repos');
  assert.equal(r.leo, 'repos');
  assert.ok(!r.services.some(s => s.postes.some(p => p.poste === 'Chef')), 'Léo (leo-chef) n’est pas dans les services');
  const fin = V.instantane({ equipe: EQUIPE, lignes: [...lignes, L(6, 'claude:testeur', 'claude-agent-fin', { mission: 'c1' })], maintenant: MAINTENANT });
  assert.equal(etatDe(fin, 'qualite', 'Testeuse qualité'), 'repos');
  // « claude » tout court = Claude Code (claude-code)
  const cc = V.instantane({ equipe: EQUIPE, lignes: [L(3, 'claude', 'claude-agent-debut')], maintenant: MAINTENANT });
  assert.equal(etatDe(cc, 'dev', 'Développeuse senior'), 'travail');
});

test('Vitrine : Léo travaille entre le début et la fin d’une mission (ou d’une mission Claude)', () => {
  const debut = [L(20, 'leo-chef', 'mission-debut', { mission: 'm7' })];
  assert.equal(V.instantane({ equipe: EQUIPE, lignes: debut, maintenant: MAINTENANT }).leo, 'travail');
  assert.equal(V.instantane({ equipe: EQUIPE, lignes: [...debut, L(5, 'leo-chef', 'mission-fin', { mission: 'm7' })], maintenant: MAINTENANT }).leo, 'repos');
  const claude = [L(15, 'claude', 'claude-debut', { mission: 'c9' })];
  assert.equal(V.instantane({ equipe: EQUIPE, lignes: claude, maintenant: MAINTENANT }).leo, 'travail');
  assert.equal(V.instantane({ equipe: EQUIPE, lignes: [...claude, L(1, 'claude', 'claude-fin', { mission: 'c9' })], maintenant: MAINTENANT }).leo, 'repos');
  // Deux missions : la fin de l'une ne met pas Léo au repos.
  const deux = [L(20, 'leo-chef', 'mission-debut', { mission: 'a' }), L(19, 'leo-chef', 'mission-debut', { mission: 'b' }), L(5, 'leo-chef', 'mission-fin', { mission: 'a' })];
  assert.equal(V.instantane({ equipe: EQUIPE, lignes: deux, maintenant: MAINTENANT }).leo, 'travail');
});

test('Vitrine : en réunion entre reunion-debut et reunion-fin (Léo aussi, en priorité)', () => {
  const lignes = [
    L(12, 'leo-chef', 'mission-debut', { mission: 'm2' }),
    L(11, 'leo-comptable', 'etape-debut'),
    L(4, 'leo-chef', 'reunion-debut', { texte: 'Point du jour' }),
    L(4, 'leo-web', 'tour-de-table', { texte: 'fait : recherches' }),
    L(4, 'claude:testeur', 'tour-de-table', { texte: 'fait : tests' }),
  ];
  const r = V.instantane({ equipe: EQUIPE, lignes, maintenant: MAINTENANT });
  assert.equal(r.leo, 'reunion', 'la réunion passe avant la mission');
  assert.equal(etatDe(r, 'recherche', 'Documentaliste'), 'reunion');
  assert.equal(etatDe(r, 'qualite', 'Testeuse qualité'), 'reunion');
  assert.equal(etatDe(r, 'admin', 'Comptable'), 'travail', 'pas au tour de table : garde son état');
  const fin = V.instantane({ equipe: EQUIPE, lignes: [...lignes, L(3, 'sa-secretaire', 'reunion-fin')], maintenant: MAINTENANT });
  assert.equal(fin.leo, 'travail');
  assert.equal(etatDe(fin, 'recherche', 'Documentaliste'), 'repos');
  // Un tour de table hors réunion ne compte pas.
  const seul = V.instantane({ equipe: EQUIPE, lignes: [L(2, 'leo-web', 'tour-de-table')], maintenant: MAINTENANT });
  assert.equal(etatDe(seul, 'recherche', 'Documentaliste'), 'repos');
});

test('Vitrine : les lignes de plus de 30 min (ou mal datées) sont ignorées', () => {
  const vieilles = [
    L(45, 'leo-chef', 'mission-debut', { mission: 'old' }),
    L(31, 'leo-web', 'etape-debut'),
    L(40, 'leo-chef', 'reunion-debut'), L(40, 'leo-comptable', 'tour-de-table'),
    { n: ++num, t: 'pas une date', qui: 'claude:testeur', quoi: 'claude-agent-debut' },
    { n: ++num, qui: 'claude-code', quoi: 'etape-debut' },
    { n: ++num, t: new Date(MAINTENANT + 3600_000).toISOString(), qui: 'leo-comptable', quoi: 'etape-debut' },
  ];
  const r = V.instantane({ equipe: EQUIPE, lignes: vieilles, maintenant: MAINTENANT });
  assert.equal(r.leo, 'repos');
  for (const s of r.services) for (const p of s.postes) assert.equal(p.etat, 'repos', `${s.id}/${p.poste}`);
  assert.equal(etatDe(V.instantane({ equipe: EQUIPE, lignes: [L(29, 'leo-web', 'etape-debut')], maintenant: MAINTENANT }), 'recherche', 'Documentaliste'), 'travail');
});

test('Vitrine : agent perso et poste inconnu → poste générique ; service inconnu → admin ; services vides omis', () => {
  const equipe = [
    { id: 'perso-1', perso: true, type: 'perso', poste: 'Comptable', service: 'admin' },
    { id: 'sa-autre', type: 'sousagent', poste: 'Plombier du projet X', service: 'dev' },
    { id: 'bizarre', type: 'cli', poste: 'Documentaliste', service: 'cuisine' },
  ];
  const r = V.instantane({ equipe, lignes: [], maintenant: MAINTENANT });
  assert.deepEqual(r.services.map(s => s.id), ['dev', 'admin'], 'ordre de SERVICES_PUBLICS, sans service vide');
  assert.deepEqual(r.services.find(s => s.id === 'admin').postes, [{ poste: 'Agent sur mesure', etat: 'repos' }, { poste: 'Documentaliste', etat: 'repos' }]);
  assert.deepEqual(r.services.find(s => s.id === 'dev').postes, [{ poste: S.POSTE_GENERIQUE, etat: 'repos' }]);
  assert.deepEqual(V.instantane({ equipe: [], lignes: [], maintenant: MAINTENANT }), { v: 1, leo: 'repos', services: [] });
});

test('Vitrine : ordre stable (l’ordre de l’équipe ne change rien) et plafond par service', () => {
  const lignes = [L(5, 'leo-web', 'etape-debut')];
  const a = V.instantane({ equipe: EQUIPE, lignes, maintenant: MAINTENANT });
  const b = V.instantane({ equipe: [...EQUIPE].reverse(), lignes, maintenant: MAINTENANT });
  assert.equal(JSON.stringify(a), JSON.stringify(b));
  const beaucoup = Array.from({ length: 50 }, (_, i) => ({ id: 'x' + i, poste: i % 2 ? 'Comptable' : 'Juriste', service: 'admin' }));
  const r = V.instantane({ equipe: beaucoup, lignes: [], maintenant: MAINTENANT });
  assert.equal(r.services[0].postes.length, S.MAX_POSTES_PAR_SERVICE);
  assert.ok(S.valider(r).ok);
});

// Toutes les chaînes d'un objet (clés comprises), en profondeur.
function chaines(o, out = []) {
  if (typeof o === 'string') out.push(o);
  else if (Array.isArray(o)) o.forEach(x => chaines(x, out));
  else if (o && typeof o === 'object') for (const [k, v] of Object.entries(o)) { out.push(k); chaines(v, out); }
  return out;
}

test('Vitrine ANTI-FUITE : aucun nom, texte, chemin, client ou clé ne sort du PC', () => {
  const PIEGES = ['Facture client Dupont', 'C:\\Users\\awa\\secret.txt', 'sk-ant-xxxx', 'Mme Dupont', 'Comptable de Dupont', 'Dupont', 'awa', 'secret', 'sk-ant',
    'consigne-secrete', 'instructions-secretes', 'https://lien-prive.example', 'rm -rf', 'modele-prive', 'perso-dupont', 'Étape privée'];
  const equipe = [
    ...EQUIPE.map(a => ({ ...a, nom: 'Mme Dupont', consignes: 'consigne-secrete', fait: 'Facture client Dupont', instructions: 'instructions-secretes', lien: 'https://lien-prive.example', commande: 'rm -rf', modele: 'modele-prive' })),
    { id: 'perso-dupont', nom: 'Mme Dupont', perso: true, type: 'perso', poste: 'Comptable de Dupont', service: 'admin', instructions: 'instructions-secretes C:\\Users\\awa\\secret.txt sk-ant-xxxx', lien: 'https://lien-prive.example', consignes: 'consigne-secrete', commande: 'rm -rf', modele: 'modele-prive', fait: 'Facture client Dupont' },
    { id: 'sa-x', nom: 'Mme Dupont', type: 'sousagent', poste: 'Comptable de Dupont', service: 'Facture client Dupont', consignes: 'sk-ant-xxxx' },
  ];
  const lignes = [
    L(10, 'leo-chef', 'mission-debut', { mission: 'Facture client Dupont', texte: 'C:\\Users\\awa\\secret.txt sk-ant-xxxx' }),
    L(9, 'perso-dupont', 'etape-debut', { nom: 'Mme Dupont', mission: 'Facture client Dupont', etape: 'Étape privée', statut: 'sk-ant-xxxx', texte: 'C:\\Users\\awa\\secret.txt' }),
    L(8, 'leo-chef', 'reunion-debut', { texte: 'Facture client Dupont' }),
    L(8, 'sa-x', 'tour-de-table', { nom: 'Mme Dupont', texte: 'fait : sk-ant-xxxx' }),
    L(7, 'claude:Mme Dupont', 'claude-agent-debut', { texte: 'Facture client Dupont' }),
  ];
  const r = V.instantane({ equipe, lignes, maintenant: MAINTENANT });
  const texte = JSON.stringify(r);
  for (const p of PIEGES) assert.ok(!texte.includes(p), `fuite : ${p}`);
  const permis = new Set([...S.SERVICES_PUBLICS, ...S.ETATS, ...S.POSTES_PUBLICS, 'v', 'leo', 'services', 'id', 'postes', 'poste', 'etat']);
  for (const c of chaines(r)) assert.ok(permis.has(c), `chaîne hors liste fermée : ${c}`);
  assert.ok(S.valider(r).ok);
  assert.equal(etatDe(r, 'admin', S.POSTE_GENERIQUE), 'reunion', 'l’agent piégé est bien compté, mais anonyme');
});

test('Vitrine : tous les postes fixes de Dis Léo sont dans la liste publique', async () => {
  // Les fiches des sous-agents du dépôt (.claude/agents/*.md, champ « poste »).
  const dir = join(RACINE, '.claude', 'agents');
  const fiches = readdirSync(dir).filter(f => f.endsWith('.md')).map(f => /^poste:\s*(.+)$/m.exec(readFileSync(join(dir, f), 'utf8'))?.[1]?.trim()).filter(Boolean);
  assert.ok(fiches.length >= 8);
  for (const p of fiches) assert.ok(S.POSTES_PUBLICS.includes(p), `poste de sous-agent absent : ${p}`);
  // Tous les agents connus de Léo (équipe et catalogue), sauf ceux que tu crées toi-même.
  const v = await (await import('../src/agents.mjs')).vue();
  const tous = [...v.equipe, ...v.prioritaires, ...v.aEnvisager, ...v.pasUtiles].filter(a => !a.perso && a.id !== 'leo-chef');
  assert.ok(tous.length > 20);
  for (const a of tous) assert.ok(S.POSTES_PUBLICS.includes(a.poste), `poste absent : ${a.id} → ${a.poste}`);
});

test('Vitrine : seuls les sous-agents du dépôt Dis Léo gardent leur poste (liste figée = .claude/agents/*.md)', () => {
  const fichiers = readdirSync(join(RACINE, '.claude', 'agents')).filter(f => f.endsWith('.md')).map(f => 'sa-' + f.slice(0, -3)).sort();
  assert.deepEqual([...V.SOUS_AGENTS_DISLEO].sort(), fichiers, 'la liste figée correspond exactement aux fichiers du dépôt');
  assert.ok(Object.isFrozen(V.SOUS_AGENTS_DISLEO));
  const equipe = [
    { id: 'sa-juriste', type: 'sousagent', poste: 'Juriste', service: 'juridique' },           // sous-agent d'un projet à toi
    { id: 'sa-relecteur', type: 'sousagent', poste: 'Relecteur de code', service: 'qualite' }, // sous-agent du dépôt Dis Léo
    { id: 'leo-juriste', type: 'interne', poste: 'Juriste', service: 'juridique' },            // agent interne : poste gardé
  ];
  const r = V.instantane({ equipe, lignes: [], maintenant: MAINTENANT });
  assert.deepEqual(r.services.find(s => s.id === 'juridique').postes.map(p => p.poste), ['Agent sur mesure', 'Juriste']);
  assert.deepEqual(r.services.find(s => s.id === 'qualite').postes.map(p => p.poste), ['Relecteur de code']);
});

// ---------- Réglages ----------
const URL_OK = 'https://ton-domaine.example/bureau';
const JETON = 'A'.repeat(20) + '_b-' + 'c'.repeat(20);
const sansEquipe = { lireEquipe: async () => EQUIPE, lireLignes: () => [] };

test('Vitrine : désactivée par défaut ; activer vérifie l’adresse et le jeton', async () => {
  const e = await V.etatVitrine(sansEquipe);
  assert.equal(e.active, false); assert.equal(e.url, null); assert.equal(e.jetonPresent, false); assert.equal(e.dernierEtat, 'jamais');
  assert.ok(S.valider(e.apercu).ok, 'l’aperçu est le résumé exact qui partirait');
  const refus = [
    ['http://ton-domaine.example/bureau', JETON], ['https://moi:mdp@ton-domaine.example/bureau', JETON], ['https://moi@ton-domaine.example/bureau', JETON],
    ['https://ton-domaine.example/bureau?x=1', JETON], ['https://ton-domaine.example/bureau?', JETON], ['https://ton-domaine.example/bureau#a', JETON],
    ['ftp://ton-domaine.example', JETON], ['pas une adresse', JETON], ['', JETON], [undefined, JETON],
    [URL_OK, 'court'], [URL_OK, 'a'.repeat(31)], [URL_OK, 'a'.repeat(201)], [URL_OK, 'a'.repeat(31) + '!'], [URL_OK, 'a'.repeat(32) + ' b'], [URL_OK, undefined],
  ];
  for (const [url, jeton] of refus) {
    assert.throws(() => V.activer({ url, jeton }), err => { assert.ok(!String(err.message).includes(JETON)); return /vitrine|jeton/i.test(err.message); }, `${url} / ${jeton}`);
  }
  assert.ok(!existsSync(FICHIER), 'rien d’enregistré après un refus');
  const r = V.activer({ url: URL_OK + '/', jeton: JETON });
  assert.deepEqual(r, { active: true, url: URL_OK, jetonPresent: true }, 'le slash final est retiré, pas de jeton dans la réponse');
  const e2 = await V.etatVitrine(sansEquipe);
  assert.equal(e2.active, true); assert.equal(e2.url, URL_OK); assert.equal(e2.jetonPresent, true);
  assert.ok(!JSON.stringify(e2).includes(JETON), 'etatVitrine() ne contient jamais le jeton');
  assert.ok(!('jeton' in e2));
  V.couper();
  const c = JSON.parse(readFileSync(FICHIER, 'utf8'));
  assert.deepEqual(c, { active: false, url: URL_OK, jeton: JETON }, 'couper garde l’adresse et le jeton');
  assert.equal(V.nouveauJeton().length, 43);
  assert.match(V.nouveauJeton(), V.JETON_OK);
  assert.notEqual(V.nouveauJeton(), V.nouveauJeton());
});

// ---------- Envoi ----------
const fauxFetch = (statut = 200, appels = []) => {
  const fn = async (url, opts) => { appels.push({ url, opts }); if (statut instanceof Error) throw statut; return { ok: statut >= 200 && statut < 300, status: statut, body: null }; };
  fn.appels = appels;
  return fn;
};

test('Vitrine : rien ne part tant qu’elle est coupée', async () => {
  V.couper();
  const f = fauxFetch();
  const r = await V.envoyer({ fetchFn: f, ...sansEquipe });
  assert.equal(r.ok, false); assert.equal(f.appels.length, 0);
});

test('Vitrine : l’envoi (POST JSON, jeton en en-tête, pas de redirection, délai)', async () => {
  V.activer({ url: URL_OK, jeton: JETON });
  const f = fauxFetch(200);
  const r = await V.envoyer({ fetchFn: f, ...sansEquipe });
  assert.deepEqual(r, { ok: true });
  assert.equal(f.appels.length, 1);
  const { url, opts } = f.appels[0];
  assert.equal(url, URL_OK + '/etat');
  assert.equal(opts.method, 'POST');
  assert.equal(opts.redirect, 'error');
  assert.equal(opts.headers['content-type'], 'application/json');
  assert.equal(opts.headers.authorization, `Bearer ${JETON}`);
  assert.ok(opts.signal instanceof AbortSignal);
  assert.ok(Buffer.byteLength(opts.body) <= S.MAX_OCTETS);
  const corps = JSON.parse(opts.body);
  assert.ok(S.valider(corps).ok);
  assert.ok(!opts.body.includes(JETON) && !url.includes(JETON), 'le jeton ne va ni dans le corps ni dans l’adresse');
  assert.ok(!/"t"|heure|date/i.test(opts.body), 'le PC n’envoie pas d’heure');
  const e = await V.etatVitrine(sansEquipe);
  assert.equal(e.dernierEtat, 'ok'); assert.ok(e.dernierEnvoi); assert.equal(e.erreur, null);
  // Un résumé invalide ne part pas.
  const f2 = fauxFetch(200);
  const r2 = await V.envoyer({ fetchFn: f2, resume: { v: 1, leo: 'repos', services: [], nom: 'Mme Dupont' } });
  assert.equal(r2.ok, false); assert.equal(f2.appels.length, 0);
});

test('Vitrine : messages d’erreur fixes, jamais le jeton ni la réponse du serveur', async () => {
  V.activer({ url: URL_OK, jeton: JETON });
  const cas = [[401, 'Jeton refusé par la vitrine'], [403, 'Jeton refusé par la vitrine'], [400, 'Résumé refusé par la vitrine'], [429, 'Envoi trop rapproché'],
    [413, 'Résumé refusé par la vitrine'], [415, 'Résumé refusé par la vitrine'],
    [500, 'Vitrine injoignable'], [302, 'Vitrine injoignable'], [new TypeError(`fetch failed ${JETON} ${URL_OK}/etat`), 'Vitrine injoignable']];
  for (const [statut, message] of cas) {
    const r = await V.envoyer({ fetchFn: fauxFetch(statut), ...sansEquipe });
    assert.deepEqual(r, { ok: false, erreur: message }, String(statut));
    const e = await V.etatVitrine(sansEquipe);
    assert.equal(e.dernierEtat, 'erreur'); assert.equal(e.erreur, message);
    assert.ok(!JSON.stringify(e).includes(JETON));
  }
});

test('Vitrine : journal illisible → tout le monde au repos, l’envoi part quand même', async () => {
  V.activer({ url: URL_OK, jeton: JETON });
  const casse = { lireEquipe: async () => EQUIPE, lireLignes: () => { throw new Error('journal abîmé /chemin/secret'); } };
  const a = await V.apercu({ ...casse, maintenant: MAINTENANT });
  assert.ok(S.valider(a).ok);
  assert.equal(a.leo, 'repos');
  assert.ok(a.services.length > 0, 'l’équipe est bien là');
  for (const s of a.services) for (const p of s.postes) assert.equal(p.etat, 'repos');
  const f = fauxFetch(200);
  assert.deepEqual(await V.envoyer({ fetchFn: f, ...casse }), { ok: true });
  assert.equal(f.appels.length, 1);
  assert.ok(!f.appels[0].opts.body.includes('chemin'));
  // Même chose si la lecture rate en asynchrone.
  const a2 = await V.apercu({ lireEquipe: async () => EQUIPE, lireLignes: async () => { throw new Error('x'); }, maintenant: MAINTENANT });
  assert.equal(a2.leo, 'repos');
});

// ---------- Boucle ----------
test('Vitrine : la boucle envoie au 1er tour, pas de renvoi si rien ne change avant 2 min, renvoi si changement ; arrêt effectif', async () => {
  V.activer({ url: URL_OK, jeton: JETON });
  let t = MAINTENANT, lignes = [];
  const f = fauxFetch(200);
  const arreter = V.demarrerVitrine({ intervalle: 3_600_000, premierTour: 3_600_000, fetchFn: f, horloge: () => t, lireEquipe: async () => EQUIPE, lireLignes: () => lignes });
  assert.equal(V.demarrerVitrine({ fetchFn: f }), arreter, 'un seul minuteur');
  await arreter.tour();
  assert.equal(f.appels.length, 1, '1er tour : envoi');
  t += 30_000; await arreter.tour();
  assert.equal(f.appels.length, 1, 'inchangé et < 2 min : rien');
  lignes = [{ n: 1, t: new Date(t).toISOString(), qui: 'leo-web', quoi: 'etape-debut' }];
  t += 30_000; await arreter.tour();
  assert.equal(f.appels.length, 2, 'changé : renvoi');
  assert.equal(etatDe(JSON.parse(f.appels[1].opts.body), 'recherche', 'Documentaliste'), 'travail');
  t += 60_000; await arreter.tour();
  assert.equal(f.appels.length, 2, 'inchangé, 1 min après : rien');
  t += 61_000; await arreter.tour();
  assert.equal(f.appels.length, 3, '≥ 2 min : signal de vie');
  // Coupée : la boucle tourne mais n'envoie rien.
  V.couper(); t += 200_000; await arreter.tour();
  assert.equal(f.appels.length, 3);
  V.activer({ url: URL_OK, jeton: JETON });
  arreter();
  t += 200_000; await arreter.tour();
  assert.equal(f.appels.length, 3, 'après l’arrêt, plus rien');
  // On peut redémarrer : un nouveau minuteur, qui tourne vraiment tout seul, puis s'arrête.
  const f2 = fauxFetch(200);
  const arreter2 = V.demarrerVitrine({ intervalle: 15, premierTour: 1, fetchFn: f2, horloge: () => (t += 200_000), lireEquipe: async () => EQUIPE, lireLignes: () => [] });
  assert.notEqual(arreter2, arreter);
  await new Promise(r => setTimeout(r, 120));
  arreter2();
  const n = f2.appels.length;
  assert.ok(n >= 1, 'le minuteur a envoyé');
  await new Promise(r => setTimeout(r, 80));
  assert.equal(f2.appels.length, n, 'plus d’envoi après l’arrêt');
  V.couper();
});

// ---------- Routes du tableau ----------
function appeler(url, { methode = 'GET', jeton, corps } = {}) {
  return new Promise((ok, ko) => {
    const u = new URL(url);
    const r = request({ host: u.hostname, port: u.port, path: u.pathname, method: methode, headers: { ...(jeton ? { 'x-mandat': jeton } : {}), 'content-type': 'application/json' } }, res => {
      let d = ''; res.on('data', c => { d += c; }); res.on('end', () => ok({ code: res.statusCode, texte: d, json: (() => { try { return JSON.parse(d); } catch { return null; } })() }));
    });
    r.on('error', ko); if (corps) r.write(JSON.stringify(corps)); r.end();
  });
}

test('Vitrine : routes /api/vitrine (jeton de session exigé, jamais le jeton de la vitrine en retour)', async () => {
  const { demarrer } = await import('../src/serveur.mjs');
  const { srv, jeton, url } = await demarrer({ port: 0, routines: false });
  try {
    assert.equal((await appeler(url + '/api/vitrine')).code, 403, 'sans jeton de session : refusé');
    const g = await appeler(url + '/api/vitrine', { jeton });
    assert.equal(g.code, 200); assert.equal(g.json.active, false); assert.ok(S.valider(g.json.apercu).ok);
    const mauvais = await appeler(url + '/api/vitrine', { methode: 'POST', jeton, corps: { action: 'activer', url: 'http://x.com/bureau', jeton: JETON } });
    assert.equal(mauvais.code, 400); assert.ok(mauvais.json.erreur); assert.ok(!mauvais.texte.includes(JETON));
    const a = await appeler(url + '/api/vitrine', { methode: 'POST', jeton, corps: { action: 'activer', url: URL_OK, jeton: JETON } });
    assert.equal(a.code, 200); assert.equal(a.json.active, true); assert.equal(a.json.jetonPresent, true);
    assert.ok(!a.texte.includes(JETON), 'la réponse ne contient jamais le jeton');
    const c = await appeler(url + '/api/vitrine', { methode: 'POST', jeton, corps: { action: 'couper' } });
    assert.equal(c.code, 200); assert.equal(c.json.active, false); assert.ok(!c.texte.includes(JETON));
    const e = await appeler(url + '/api/vitrine', { methode: 'POST', jeton, corps: { action: 'envoyer' } });
    assert.equal(e.code, 400, 'coupée : rien ne part'); assert.ok(!e.texte.includes(JETON));
    assert.equal((await appeler(url + '/api/vitrine', { methode: 'POST', jeton, corps: { action: 'piratage' } })).code, 400);
  } finally { await new Promise(r => srv.close(r)); }
});

// ---------- Ligne de commande ----------
const leo = (args, entree = '') => new Promise(ok => {
  const p = execFile(process.execPath, [join(RACINE, 'bin', 'leo.mjs'), ...args], { env: { ...process.env }, timeout: 30_000 }, (err, stdout, stderr) => ok({ code: err?.code ?? 0, sortie: stdout + stderr }));
  p.stdin.end(entree);
});

test('Vitrine : commande « leo vitrine » (le jeton se lit sur l’entrée, jamais affiché ensuite)', async () => {
  const j = await leo(['vitrine', 'jeton']);
  assert.equal(j.code, 0);
  assert.match(j.sortie.split('\n')[0], /^[A-Za-z0-9_-]{43}$/);
  const refus = await leo(['vitrine', 'activer', 'http://ton-domaine.example/bureau'], JETON + '\n');
  assert.notEqual(refus.code, 0); assert.ok(!refus.sortie.includes(JETON));
  const a = await leo(['vitrine', 'activer', URL_OK], JETON + '\n');
  assert.equal(a.code, 0, a.sortie); assert.ok(!a.sortie.includes(JETON));
  assert.deepEqual(JSON.parse(readFileSync(FICHIER, 'utf8')), { active: true, url: URL_OK, jeton: JETON });
  const e = await leo(['vitrine']);
  assert.equal(e.code, 0); assert.match(e.sortie, /active/); assert.ok(!e.sortie.includes(JETON));
  assert.match(e.sortie, /"v": 1/);
  const c = await leo(['vitrine', 'couper']);
  assert.equal(c.code, 0); assert.equal(JSON.parse(readFileSync(FICHIER, 'utf8')).active, false);
});
