// Séance 16 (corrections du testeur, de la sécurité et du relecteur) : le garde-fou « rien de personnel ne part
// vers un service en ligne sans ton oui » couvre aussi les agents CLI, la synthèse web, la mémoire, la relance,
// les fiches de formation, et la détection reste rapide même sur un texte piégé.
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { mkdtempSync, mkdirSync, writeFileSync, readFileSync, existsSync, chmodSync, rmSync } from 'node:fs';
import { join, delimiter } from 'node:path';
import { tmpdir } from 'node:os';
const TMP = mkdtempSync(join(tmpdir(), 'leo-gardefou-'));
const MAISON = join(TMP, 'maison');
process.env.HOME = process.env.USERPROFILE = MAISON;
mkdirSync(join(MAISON, 'Documents'), { recursive: true });
process.env.MANDAT_DIR = join(TMP, 'etat'); process.env.MANDAT_RESEAU = 'hors-ligne';
mkdirSync(process.env.MANDAT_DIR, { recursive: true });
const ici = f => join(process.env.MANDAT_DIR, f);
const CONFIG = { ia: { fournisseur: 'auto' }, profil: { nom: 'Paul Mbarga', metiers: [] } };
writeFileSync(ici('config.json'), JSON.stringify(CONFIG));
// Un cerveau en ligne branché (fausse clé de test, sans réseau).
writeFileSync(ici('cles.json'), JSON.stringify({ groq: { cle: 'gsk_test12345678', modele: 'llama-3.3-70b', priorite: 0 } }));
// Une leçon en mémoire : un repère pour savoir où la mémoire est partie.
writeFileSync(ici('lecons.json'), JSON.stringify([{ id: 'l1', texte: 'Toujours signer avec LECONSECRETE', source: 'toi', sujet: '', quand: new Date().toISOString(), fois: 3, relue: 0 }]));

// Faux agents CLI (Aider et Claude Code) placés en tête du PATH : s'ils sont lancés, ils laissent une trace.
const BIN = join(TMP, 'bin'), TRACES = join(TMP, 'traces');
mkdirSync(BIN); mkdirSync(TRACES);
for (const [cmd, nom] of [['aider', 'aider'], ['claude', 'claude']]) {
  const trace = join(TRACES, nom);
  writeFileSync(join(BIN, cmd), `#!/bin/sh\ncat > /dev/null\necho lance >> "${trace}"\necho "Travail du CLI"\n`); chmodSync(join(BIN, cmd), 0o755);
  writeFileSync(join(BIN, cmd + '.cmd'), `@echo off\r\necho lance>> "${trace}"\r\necho Travail du CLI\r\n`);
}
process.env.PATH = BIN + delimiter + process.env.PATH;
const lance = nom => existsSync(join(TRACES, nom));
const effacerTraces = () => { for (const n of ['aider', 'claude']) rmSync(join(TRACES, n), { force: true }); };

const D = await import('../src/donnees-perso.mjs');
const ia = await import('../src/ia.mjs');
const Ag = await import('../src/agents.mjs');
const R = await import('../src/recherche.mjs');
const P = await import('../src/api-parametres.mjs');
const attendre = ms => new Promise(r => setTimeout(r, ms));

// Bouchon réseau. local = un moteur sur le PC (127.0.0.1:11434) qui répond ou non ; tout est noté.
const vrai = globalThis.fetch;
let appels = [], localAllume = false, plan = null, reponse = 'Voici le travail demandé.';
globalThis.fetch = async (url, o = {}) => {
  const u = String(url), corps = String(o.body || '');
  if (u.startsWith('http://127.0.0.1:11434') && localAllume) {
    if (u.endsWith('/models')) return new Response(JSON.stringify({ data: [{ id: 'qwen3:8b' }] }));
  } else if (u.startsWith('http://127.0.0.1') || u.startsWith('http://localhost')) throw new Error('pas de moteur local');
  if (u.startsWith('https://ia.exemple.cm') && u.endsWith('/models')) return new Response(JSON.stringify({ data: [{ id: 'modele-distant' }] }));
  appels.push({ url: u, corps });
  const contenu = plan && corps.includes('Découpe cette mission') ? JSON.stringify(plan) : reponse;
  return new Response(JSON.stringify({ choices: [{ message: { content: contenu } }] }));
};
process.on('exit', () => { globalThis.fetch = vrai; });
const allumerLocal = async oui => { localAllume = oui; await ia.moteurLocal({ force: true }); };
const local = () => appels.filter(x => x.url.startsWith('http://127.0.0.1'));
const enLigne = () => appels.filter(x => !x.url.startsWith('http://127.0.0.1'));

async function finDe(id, max = 20000) {
  for (let t = 0; t < max; t += 25) { const m = Ag.lireMission(id); if (m && m.statut !== 'en-cours') return m; await attendre(25); }
  return Ag.lireMission(id);
}
const ids = t => D.detecter(t).map(x => x.id);
const PERSO_CODE = 'corrige le code du formulaire pour jean.dupont@gmail.com';

test('détection : plus de faux positifs (argent, IP, longs numéros, adresse git)', () => {
  for (const t of ['réduis la dette technique', 'les revenus d’un SaaS', 'le salaire moyen d’un développeur', 'ping 192.168.100.200', 'commande 12345678901234567', 'clone git@github.com:jean/projet.git'])
    assert.deepEqual(ids(t), [], t);
  assert.deepEqual(ids('écris un article sur le paludisme'), ['sante'], 'accepté : reste « santé »');
  for (const t of ['mon salaire de mars', 'nos dettes', 'ma dette', 'notre prêt', 'mes revenus', 'mon crédit', 'un relevé bancaire', 'le solde de mon compte'])
    assert.deepEqual(ids(t), ['argent'], t);
});

test('détection : e-mails déguisés, quartier, « Rue 1750 », date près de « naissance », chemins Windows, dossier personnel', async () => {
  for (const t of ['écris à jean [at] gmail.com', 'écris à jean (at) gmail.com', 'écris à jean at gmail dot com']) assert.deepEqual(ids(t), ['email'], t);
  assert.deepEqual(ids('regarde github.com et vise at most 3 points'), [], 'pas un e-mail');
  assert.deepEqual(ids('livre au quartier Bastos'), ['adresse']);
  assert.deepEqual(ids('passe au quartier général'), [], 'pas un nom propre');
  assert.deepEqual(ids('Rue 1750, près du marché'), ['adresse']);
  assert.deepEqual(ids('naissance : 02/11/2004'), ['identite']);
  assert.deepEqual(ids('le 02/11/2004, voici ma date et lieu de naissance'), ['identite']);
  assert.deepEqual(ids('réunion le 02/11/2026'), [], 'une date seule ne suffit pas');
  assert.deepEqual(ids('ouvre D:\\projets\\site\\index.html'), ['chemin']);
  assert.deepEqual(ids(`lis ${join(MAISON, 'notes.txt')}`), ['chemin'], 'le vrai dossier personnel');
  // Sous Windows, tout chemin « X:\… » compte déjà comme chemin : ce cas ne se vérifie qu'ailleurs.
  if (process.platform !== 'win32') assert.deepEqual(ids(`${MAISON}x/a`), [], 'un autre dossier qui commence pareil ne compte pas');
  const racines = await D.preparer();
  assert.ok(Array.isArray(racines) && racines.some(r => r.endsWith('Documents')), 'les dossiers de fichiers.racines() sont connus');
});

test('détection : 200 Ko de textes piégés analysés en moins de 200 ms chacun', () => {
  const pieges = {
    'chiffre + espaces': ('1' + ' '.repeat(50)).repeat(4000),
    'a@ répétés': 'a@'.repeat(100000),
    'chiffres répétés': '1'.repeat(200000),
    'adresse piégée': ('1 ' + ' '.repeat(30) + 'x').repeat(6100),
    'points d’e-mail': 'a.'.repeat(100000) + '@',
    'mots « at »': ' at '.repeat(50000),
    'mots « dot »': 'a dot '.repeat(40000),
    'chiffres et tirets': '1-'.repeat(100000),
  };
  D.detecter('échauffement jean@gmail.com');
  for (const [nom, t] of Object.entries(pieges)) {
    assert.ok(t.length >= 200000, nom);
    const t0 = performance.now(); D.detecter(t); const ms = performance.now() - t0;
    assert.ok(ms < 200, `${nom} : ${ms.toFixed(0)} ms`);
  }
  // Une donnée au milieu d'un très long texte est trouvée quand même (lecture par morceaux).
  assert.deepEqual(ids('bla '.repeat(30000) + 'écris à jean@gmail.com ' + 'bla '.repeat(30000)), ['email']);
});

test('ia : une adresse hors de ton PC n’est pas « locale » ; destinations = cerveaux, moteur distant, CLI prêts, recherche web', async () => {
  assert.equal(ia.estLocale('http://127.0.0.1:11434/v1'), true);
  assert.equal(ia.estLocale('http://localhost:1234/v1'), true);
  assert.equal(ia.estLocale('http://[::1]:8080/v1'), true);
  assert.equal(ia.estLocale('https://ia.exemple.cm/v1'), false);
  assert.equal(ia.estLocale('pas une adresse'), false);
  writeFileSync(ici('config.json'), JSON.stringify({ ...CONFIG, ia: { fournisseur: 'auto', url: 'https://ia.exemple.cm/v1', nom: 'Mon serveur' } }));
  try {
    const m = await ia.moteurLocal({ force: true });
    assert.equal(m?.enLigne, true, 'moteur configuré en ligne');
    assert.equal((await ia.etatCerveaux()).local, null, 'il n’est pas montré « sur ton PC »');
    appels = [];
    assert.equal(await ia.rediger('dis bonjour', { repli: 'repli', enLigne: false, critique: false }), 'repli');
    assert.equal(appels.length, 0, 'enLigne:false : ni le moteur distant ni les cerveaux');
    const d = await ia.destinationsEnLigne({ equipe: [{ id: 'aider', type: 'cli', nom: 'Aider', pret: true }, { id: 'opencode', type: 'cli', nom: 'OpenCode', pret: false }, { id: 'leo-web', type: 'interne', nom: 'Recherche' }] });
    assert.deepEqual(d, ['Groq', 'Mon serveur', 'Aider', 'recherche sur internet']);
  } finally { writeFileSync(ici('config.json'), JSON.stringify(CONFIG)); await ia.moteurLocal({ force: true }); }
});

test('synthèse web : jamais la mémoire, et une mission y passe son garde-fou', async () => {
  const res = { resultats: [{ titre: 'Source', url: 'https://exemple.cm', extrait: 'Un extrait.', phrases: [] }] };
  let vu = null;
  const tout = async l => l; // vérificateur de test : le lien « existe »
  const t = await R.synthese('quoi ?', res, { redigerAvec: async (c, o) => { vu = o; return 'Réponse [1]'; }, verifier: tout });
  assert.match(t.texte, /Réponse \[1\]/); assert.equal(vu.memoire, false);
  assert.deepEqual(t.sources, [{ n: 1, titre: 'Source', url: 'https://exemple.cm', site: 'exemple.cm' }]);
  const inv = await R.synthese('quoi ?', res, { redigerAvec: async () => 'Fait [1], autre [2], voir https://invente.example/x.', verifier: tout });
  assert.doesNotMatch(inv.texte, /invente\.example|\[2\]/, 'lien inventé et renvoi orphelin retirés');
  assert.match(inv.texte, /Fait \[1\]/);
  // Liens permis : seulement les textes tapés par toi (autorises), rien par défaut (question écrite par une IA).
  const q = 'regarde https://piege.example/z ?', ecrit = async () => 'Voir [1] et https://piege.example/z.';
  assert.doesNotMatch((await R.synthese(q, res, { redigerAvec: ecrit, verifier: tout })).texte, /piege\.example/, 'par défaut : rien de permis');
  assert.match((await R.synthese(q, res, { redigerAvec: ecrit, verifier: tout, autorises: [q] })).texte, /https:\/\/piege\.example\/z/, 'ton texte : permis');
  const nonCite = await R.synthese('quoi ?', res, { redigerAvec: async () => 'Réponse sans renvoi.', verifier: tout });
  assert.ok(!('sources' in nonCite)); assert.match(nonCite.texte, /prudence/); // contrat : clé absente sans source
  appels = [];
  await R.synthese('quoi ?', res, { verifier: tout });
  assert.ok(appels.length > 0 && appels.every(x => !x.corps.includes('LECONSECRETE')), 'par défaut aussi, sans mémoire');
  const src = readFileSync(new URL('../src/agents.mjs', import.meta.url), 'utf8');
  assert.ok(src.includes('R.synthese(e.consigne, res, { redigerAvec: (c, o) => envoyer(c, o), autorises: [texte] })'), 'la mission passe la synthèse par envoyer()');
});

test('mémoire : jointe seulement aux appels forcés sur le PC', async () => {
  await allumerLocal(true);
  try {
    plan = null; appels = [];
    const m1 = await finDe((await Ag.lancerMission('écris un post LinkedIn sur mon appli')).id);
    assert.equal(m1.statut, 'fait');
    assert.ok(local().length > 0, 'le moteur du PC a travaillé');
    assert.ok(appels.every(x => !x.corps.includes('LECONSECRETE')), 'mission neutre : la mémoire n’est jointe à personne');
    appels = [];
    const m2 = await finDe((await Ag.lancerMission('écris un post LinkedIn sur mon appli', { envoi: 'local' })).id);
    assert.equal(m2.statut, 'fait');
    assert.equal(enLigne().length, 0, 'mission « local » : rien en ligne');
    assert.ok(local().some(x => x.corps.includes('LECONSECRETE')), 'appel forcé sur le PC : la mémoire est jointe');
  } finally { await allumerLocal(false); }
});

test('mémoire : une donnée perso apparue en cours de mission ne fait pas fuir la mémoire par le travail produit', async () => {
  writeFileSync(ici('config.json'), JSON.stringify({ ...CONFIG, ia: { ...CONFIG.ia, priorite: 'en-ligne' } }));
  await allumerLocal(true);
  try {
    plan = [{ titre: 'Répondre', competence: 'redaction', consigne: 'réponds à jean.dupont@gmail.com' }, { titre: 'Résumer', competence: 'redaction', consigne: 'résume le travail' }];
    appels = [];
    await finDe((await Ag.lancerMission('écris un post LinkedIn sur mon appli')).id);
    assert.ok(local().length > 0, 'l’étape avec l’e-mail a tourné sur le PC');
    assert.ok(enLigne().every(x => !x.corps.includes('LECONSECRETE')), 'la mémoire ne repart jamais en ligne');
    assert.ok(local().every(x => !x.corps.includes('LECONSECRETE')), 'hors mission « local », la mémoire n’est pas jointe');
  } finally { plan = null; writeFileSync(ici('config.json'), JSON.stringify(CONFIG)); await allumerLocal(false); }
});

test('détection : un long numéro près de « compte » ou « RIB » est un numéro bancaire', () => {
  assert.deepEqual(ids('mon RIB : 10005 00001 12345678901 23'), ['argent']);
  assert.deepEqual(ids('compte 12345678901234567'), ['argent']);
  assert.deepEqual(ids('commande 12345678901234567'), []);
});

test('agents CLI : aucun n’est lancé quand l’étape reste sur le PC (Aider, et Claude Code pour un sous-agent)', async () => {
  plan = [{ titre: 'Corriger le code', competence: 'code', consigne: 'corrige le code' }];
  try {
    const v = await Ag.vue();
    assert.ok(v.equipe.some(a => a.id === 'aider' && a.pret) && v.equipe.some(a => a.id === 'claude-code' && a.pret), 'faux CLI détectés');
    for (const [agent, cli] of [['aider', 'aider'], ['sa-dev-moteur', 'claude']]) {
      effacerTraces(); appels = [];
      const m = await finDe((await Ag.lancerMission(PERSO_CODE, { agent, competence: 'code', envoi: 'local' })).id);
      assert.equal(lance(cli), false, `${cli} n’a pas été lancé`);
      assert.equal(enLigne().length, 0, 'rien en ligne');
      assert.equal(m.etapes[0].statut, 'oui-attendu', JSON.stringify(m.etapes.map(e => [e.agent?.id, e.statut])));
      // Demande neutre mais le CLI reste interdit en « local ».
      effacerTraces();
      await finDe((await Ag.lancerMission('corrige le code du formulaire', { agent, competence: 'code', envoi: 'local' })).id);
      assert.equal(lance(cli), false, `${cli} : envoi local, pas lancé`);
      if (process.platform !== 'win32') { // témoin : avec ton oui, le CLI travaille
        effacerTraces();
        await finDe((await Ag.lancerMission(PERSO_CODE, { agent, competence: 'code', envoi: 'oui' })).id);
        assert.equal(lance(cli), true, `${cli} lancé avec ton oui`);
      }
    }
    assert.equal(Ag.cliEnLigne({ id: 'aider', type: 'cli' }), true);
    assert.equal(Ag.cliEnLigne({ id: 'open-interpreter', type: 'cli' }), true);
    assert.equal(Ag.cliEnLigne({ id: 'cerveau-groq', type: 'cerveau' }), false);
  } finally { plan = null; effacerTraces(); }
});

test('mission « local » sans IA locale et demande neutre : message dédié, pas « données personnelles »', async () => {
  appels = [];
  const m = await finDe((await Ag.lancerMission('écris un post LinkedIn sur mon appli', { envoi: 'local' })).id);
  assert.equal(enLigne().length, 0);
  assert.equal(m.statut, 'attente-oui');
  assert.equal(m.etapes[0].resultat, 'Aucune IA ne tourne sur ton PC : installe Ollama ou LM Studio, ou relance en autorisant l’envoi.');
  assert.deepEqual(m.etapes[0].perso, []);
  assert.equal(m.phase, 'Aucune IA ne tourne sur ton PC : installe Ollama ou LM Studio, ou relance en autorisant l’envoi.');
  assert.ok(!/données personnelles/.test(m.phase));
});

test('rapport final bloqué : la phase le dit', async () => {
  plan = [{ titre: 'Trouver le contact', competence: 'redaction', consigne: 'trouve le contact' }];
  reponse = 'Le contact est marie@exemple.cm';
  try {
    appels = [];
    const m = await finDe((await Ag.lancerMission('prépare un message de bienvenue pour un partenaire')).id);
    assert.equal(m.etapes[0].statut, 'fait');
    assert.ok(enLigne().every(x => !x.corps.includes('marie@')), 'le contact trouvé ne repart pas');
    assert.equal(m.artefact, null);
    assert.ok(m.phase.endsWith('Livrable non assemblé : il attend ton oui pour partir en ligne.'), m.phase);
    assert.equal(m.attenteOui, true, 'le bouton de relance apparaît');
  } finally { plan = null; reponse = 'Voici le travail demandé.'; }
});

test('fiches de formation : elles passent aussi par le garde-fou', async () => {
  const f = { de: 'Claude', regles: ['Signe toujours avec jean.dupont@gmail.com'] };
  writeFileSync(ici('formations.json'), JSON.stringify({ 'cerveau-groq': f }));
  plan = [{ titre: 'Écrire le post', competence: 'redaction', consigne: 'écris le post' }];
  try {
    appels = [];
    const m = await finDe((await Ag.lancerMission('écris un post LinkedIn sur mon appli', { agent: 'cerveau-groq', competence: 'redaction' })).id);
    assert.ok(enLigne().every(x => !x.corps.includes('jean.dupont')), 'la formation avec un e-mail ne part pas en ligne');
    assert.equal(m.etapes[0].statut, 'oui-attendu');
    assert.deepEqual(m.etapes[0].perso, [{ id: 'email', nom: 'un e-mail' }]);
  } finally { plan = null; writeFileSync(ici('formations.json'), '{}'); }
});

test('oui-attendu : la réponse ne renvoie jamais la demande', async () => {
  const r = await Ag.lancerMission(PERSO_CODE);
  assert.equal(r.statut, 'oui-attendu'); assert.equal(r.texte, undefined);
  assert.ok(!JSON.stringify(r).includes('dupont'));
});

test('relance : texte complet et embauche gardés en mémoire vive seulement ; route POST …/relancer', async () => {
  const long = 'écris un long post LinkedIn sur mon appli. ' + 'Détail utile. '.repeat(60);
  assert.ok(long.length > 400);
  const m = await Ag.lancerMission(long, { envoi: 'local' });
  await finDe(m.id);
  let vu = null;
  const r = await Ag.relancerMission(m.id, 'oui', { lancer: async (t, o) => { vu = { t, o }; return { id: 'nouvelle', statut: 'en-cours' }; } });
  assert.equal(r.id, 'nouvelle');
  assert.equal(vu.t, long, 'le texte complet, pas coupé à 400');
  assert.deepEqual(vu.o, { envoi: 'oui' });
  // Embauche : même agent, même travail.
  const e = await Ag.lancerMission('écris un post LinkedIn sur mon appli', { agent: 'cerveau-groq', fiche: 'fiche-test', competence: 'redaction', envoi: 'local' });
  await finDe(e.id);
  let ve = null;
  const r2 = await Ag.relancerMission(e.id, 'local', { embaucher: async x => { ve = x; return { fiche: { id: 'f2' }, mission: { id: 'm2' } }; } });
  assert.deepEqual(ve, { texte: 'écris un post LinkedIn sur mon appli', agent: 'cerveau-groq', envoi: 'local' });
  assert.equal(r2.id, 'm2');
  await assert.rejects(Ag.relancerMission('inconnue', 'oui'), /Relance impossible : décris à nouveau la mission\./);
  await assert.rejects(Ag.relancerMission(m.id, 'peut-être'), /Choisis : autoriser l’envoi/);
  // Rien de la relance dans agents.json : le texte de la mission enregistrée reste coupé, pas de données de relance.
  const brut = readFileSync(ici('agents.json'), 'utf8');
  assert.ok(JSON.parse(brut).missions.every(x => !('relance' in x) && !('embauche' in x) && x.texte.length <= 400), 'aucune donnée de relance enregistrée');
  // La route : mission inconnue → 400 avec le message ; sinon la nouvelle mission.
  const appel = async (chemin, corps) => P.router({ method: 'POST' }, new URL('http://127.0.0.1' + chemin), (code, body) => ({ code, body }), async () => corps);
  assert.deepEqual(await appel('/api/agents/mission/inconnue/relancer', { envoi: 'oui' }), { code: 400, body: { erreur: 'Relance impossible : décris à nouveau la mission.' } });
  const ok = await appel(`/api/agents/mission/${m.id}/relancer`, { envoi: 'local' });
  assert.equal(ok.code, 200); assert.ok(ok.body.id && ok.body.id !== m.id); assert.equal(ok.body.envoi, 'local');
  await finDe(ok.body.id);
});

test('lisibilité : le garde-fou est une fabrique à part et lancerMission reste sous 140 lignes', () => {
  const src = readFileSync(new URL('../src/agents.mjs', import.meta.url), 'utf8');
  assert.ok(src.includes('function gardeFou(m, rediger)'));
  const lignes = src.split('\n'), debut = lignes.findIndex(l => l.startsWith('export async function lancerMission'));
  const fin = lignes.findIndex((l, i) => i > debut && l === '}');
  assert.ok(debut > 0 && fin - debut + 1 < 140, `lancerMission : ${fin - debut + 1} lignes`);
});

test('mission : le livrable n’est rangé que dans la discussion où tu l’as demandée, jamais dans celle ouverte à la fin', async () => {
  const Se = await import('../src/sessions.mjs'), A = await import('../src/artefacts.mjs');
  plan = [{ titre: 'Écrire le texte', competence: 'redaction', consigne: 'écris le texte' }];
  try {
    const ouverte = Se.creer().id; // la discussion ouverte quand la mission finit
    const m1 = await finDe((await Ag.lancerMission('écris un texte de bienvenue pour mon appli', { agent: 'cerveau-groq', competence: 'redaction', envoi: 'oui' })).id);
    assert.ok(m1.artefact, m1.phase);
    assert.deepEqual(A.lire(m1.artefact.id).sessions, [], 'lancée depuis l’onglet Agents : aucune discussion marquée');
    assert.ok(!A.liste({ session: ouverte }).some(x => x.id === m1.artefact.id));
    const demande = Se.creer({ activer: false }).id;
    const m2 = await finDe((await Ag.lancerMission('écris un texte de bienvenue pour mon appli', { agent: 'cerveau-groq', competence: 'redaction', envoi: 'oui', session: demande })).id);
    assert.ok(m2.artefact, m2.phase);
    assert.deepEqual(A.lire(m2.artefact.id).sessions, [demande], 'demandée dans le chat : rangée dans cette discussion-là');
  } finally { plan = null; }
});
