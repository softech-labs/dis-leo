// Séance 17 : les réunions de l'équipe. Ordre du jour, tour de table, questions pour toi et compte rendu,
// construits à partir des faits (missions, étapes, besoins, relectures), sans aucune IA.
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { mkdtempSync, mkdirSync, writeFileSync, readFileSync, rmSync } from 'node:fs';
import { join } from 'node:path';
import { tmpdir } from 'node:os';
const TMP = mkdtempSync(join(tmpdir(), 'leo-reunions-'));
process.env.HOME = process.env.USERPROFILE = join(TMP, 'maison');
process.env.MANDAT_DIR = join(TMP, 'etat'); process.env.MANDAT_RESEAU = 'hors-ligne';
mkdirSync(process.env.MANDAT_DIR, { recursive: true });
mkdirSync(process.env.HOME, { recursive: true });
const ici = f => join(process.env.MANDAT_DIR, f);
writeFileSync(ici('config.json'), JSON.stringify({ ia: { fournisseur: 'aucune' }, profil: { metiers: [] } }));

const R = await import('../src/reunions.mjs');
const M = await import('../src/moteur.mjs');
const B = await import('../src/bureau.mjs');
const A = await import('../src/artefacts.mjs');
const S = await import('../src/store.mjs');
const { router } = await import('../src/api-parametres.mjs');
const lireAgents = () => { try { return JSON.parse(readFileSync(ici('agents.json'), 'utf8')); } catch { return { equipe: [] }; } };

// ---------- Des faits de test ----------
const m1 = { id: 'm1', texte: 'Trouver des clients à Douala', quand: '2026-12-10T08:00:00.000Z', statut: 'fait',
  etapes: [
    { n: 1, titre: 'Chercher des entreprises', competence: 'recherche', agent: { id: 'leo-web', nom: 'Léo Recherche' }, statut: 'fait',
      revues: [{ par: 'Testeuse', id: 'sa-testeur', ok: false, problemes: [], question: '' }, { par: 'Testeuse', id: 'sa-testeur', ok: false, problemes: [], question: 'Faut-il garder les PME ?' }] },
    { n: 2, titre: 'Écrire les messages', competence: 'redaction', agent: { id: 'sa-documentaliste', nom: 'Documentaliste' }, statut: 'echec' },
    { n: 3, titre: 'Contrat type', competence: 'juridique', agent: null, statut: 'manque' },
  ],
  besoins: [{ agent: 'Léo Recherche', manque: 'un accès à une base de prospects' }],
  manquants: [{ id: 'clay', nom: 'Clay', pour: 'Trouver des clients' }, { id: 'harvey', nom: 'Harvey', pour: 'Droit et contrats' }, { id: 'gamma', nom: 'Gamma', pour: 'Design et présentations' }] };
const m2 = { id: 'm2', texte: 'Monter la vidéo de lancement', quand: '2026-12-12T08:00:00.000Z', statut: 'en-cours',
  etapes: [{ n: 1, titre: 'Monter la vidéo', competence: 'video', agent: { id: 'leo-studio', nom: 'Léo Studio' }, statut: 'oui-attendu' }],
  besoins: [], manquants: [{ id: 'clay', nom: 'Clay', pour: 'Trouver des clients' }, { id: 'elevenlabs', nom: 'ElevenLabs', pour: 'Voix et audio' }, { id: 'heygen', nom: 'HeyGen', pour: 'Vidéo et montage' }] };
const EQUIPE = [
  { id: 'leo-web', nom: 'Léo Recherche', service: 'recherche', type: 'interne' },
  { id: 'sa-documentaliste', nom: 'Documentaliste', service: 'recherche', type: 'sousagent' },
  { id: 'leo-studio', nom: 'Léo Studio', service: 'com', type: 'interne' },
  { id: 'sa-testeur', nom: 'Testeuse', service: 'qualite', type: 'sousagent' },
  { id: 'heygen', nom: 'HeyGen', service: 'com', type: 'web' },
];
const MISSIONS = [m2, m1]; // comme vue() : la plus récente d'abord
const fausseVue = (missions = MISSIONS, equipe = EQUIPE) => async () => ({ missions, equipe });

// ---------- Ordre du jour ----------
test('ordre du jour par défaut : 3 points + les missions en cours', () => {
  const o = R.ordreDuJour({}, MISSIONS);
  assert.equal(o.sujet, 'Point d’équipe');
  assert.deepEqual(o.points, ['Ce que chacun a fait', 'Ce qui bloque', 'Les questions pour toi', 'Mission : Monter la vidéo de lancement']);
  assert.deepEqual(R.ordreDuJour().points, ['Ce que chacun a fait', 'Ce qui bloque', 'Les questions pour toi']);
});

test('ordre du jour : au plus 6 points en tout, même avec beaucoup de missions en cours', () => {
  const beaucoup = Array.from({ length: 9 }, (_, i) => ({ id: 'x' + i, texte: 'Mission ' + i + ' ' + 'a'.repeat(100), quand: `2026-12-0${i + 1}T00:00:00Z`, statut: i % 2 ? 'attente-oui' : 'en-cours', etapes: [] }));
  const o = R.ordreDuJour({}, beaucoup);
  assert.equal(o.points.length, 6);
  assert.ok(o.points.slice(3).every(p => p.startsWith('Mission : ') && Array.from(p).length <= 'Mission : '.length + 80));
});

test('ordre du jour perso : texte avec retours à la ligne, doublons et vides retirés, 6 au plus, 120 caractères', () => {
  const long = 'z'.repeat(130); // pas de lettres a-f : une longue suite hexadécimale serait masquée comme une clé
  const o = R.ordreDuJour({ sujet: '  Bilan de la semaine  ', points: `Budget\n\nbudget\n${long}\nP3\nP4\nP5\nP6\nP7` });
  assert.equal(o.sujet, 'Bilan de la semaine');
  assert.equal(o.points.length, 6);
  assert.equal(o.points[0], 'Budget');
  assert.equal(Array.from(o.points[1]).length, 120);
  assert.ok(o.points[1].endsWith('…'));
  assert.deepEqual(R.ordreDuJour({ points: ['Un', ' Un ', 'Deux'] }).points, ['Un', 'Deux']);
  assert.equal(Array.from(R.ordreDuJour({ sujet: 'z'.repeat(300) }).sujet).length, 120);
});

test('ordre du jour : les clés et les chemins sont masqués', () => {
  const chemin = join(process.env.HOME, 'Documents', 'secret', 'plan.txt');
  const o = R.ordreDuJour({ sujet: 'Clé sk-abcdef1234567890XYZ', points: [`Lire ${chemin}`, 'password=abc123def456'] });
  assert.ok(!o.sujet.includes('sk-abcdef'), o.sujet);
  assert.ok(o.sujet.includes('masqu'));
  assert.ok(!o.points[0].includes(process.env.HOME), o.points[0]);
  assert.ok(!o.points[1].includes('abc123def456'));
});

test('ordre du jour : les types bizarres sont ignorés', () => {
  assert.deepEqual(R.ordreDuJour({ points: [42, { a: 1 }, null, ['x'], true, 'Vrai point'] }).points, ['Vrai point']);
  const o = R.ordreDuJour({ sujet: { toString: () => 'piège' }, points: 42 }, []);
  assert.equal(o.sujet, 'Point d’équipe');
  assert.equal(o.points.length, 3);
});

// ---------- Tour de table ----------
test('tour de table : participants dans l’ordre d’apparition, fait / bloque / besoins', () => {
  const t = R.tourDeTable(MISSIONS, EQUIPE);
  assert.deepEqual(t.map(x => x.agent.id), ['leo-web', 'sa-documentaliste', 'leo-chef', 'leo-studio', 'sa-testeur']);
  const web = t[0];
  assert.equal(web.fait, 'Chercher des entreprises');
  assert.equal(web.bloque, 'il me manque : un accès à une base de prospects');
  assert.equal(t[1].fait, 'Rien de terminé cette fois.');
  assert.equal(t[1].bloque, 'Écrire les messages (n’a pas abouti)');
  assert.equal(t[2].bloque, 'Contrat type (personne ne sait faire)');
  assert.equal(t[3].bloque, 'Monter la vidéo (attend ton oui)');
});

test('tour de table : la question vient de la dernière relecture non vide faite par l’agent', () => {
  const t = R.tourDeTable(MISSIONS, EQUIPE);
  assert.equal(t.find(x => x.agent.id === 'sa-testeur').question, 'Faut-il garder les PME ?');
  assert.equal(t.find(x => x.agent.id === 'leo-web').question, '');
  assert.equal(t.find(x => x.agent.id === 'sa-testeur').bloque, 'Rien ne me bloque.');
});

test('tour de table : service de l’organigramme, sinon « Renfort »', () => {
  const t = R.tourDeTable(MISSIONS, EQUIPE);
  assert.equal(t.find(x => x.agent.id === 'leo-web').service, 'Recherche et veille');
  assert.equal(t.find(x => x.agent.id === 'sa-testeur').service, 'Qualité et sécurité');
  assert.equal(t.find(x => x.agent.id === 'leo-studio').service, 'Communication et studio');
  const seul = R.tourDeTable([{ id: 'z', quand: '2026-12-01', etapes: [{ n: 1, titre: 'X', agent: { id: 'inconnu', nom: 'Inconnu' }, statut: 'fait' }] }], EQUIPE);
  assert.equal(seul[0].service, 'Renfort');
});

test('tour de table : Léo seul quand il n’y a pas de mission', () => {
  for (const l of [[], undefined, 'pas une liste', [null, 3]]) {
    const t = R.tourDeTable(l, EQUIPE);
    assert.equal(t.length, 1);
    assert.deepEqual(t[0].agent, { id: 'leo-chef', nom: 'Léo' });
    assert.equal(t[0].fait, 'Pas de mission récente.');
  }
});

test('tour de table : 8 participants au plus, textes coupés à 160 et nettoyés', () => {
  const etapes = Array.from({ length: 12 }, (_, i) => ({ n: i + 1, titre: 'Étape ' + i, agent: { id: 'ag' + i, nom: 'Agent ' + i }, statut: 'fait' }));
  assert.equal(R.tourDeTable([{ id: 'big', quand: '2026-12-01', etapes }], []).length, 8);
  const beaucoup = Array.from({ length: 10 }, (_, i) => ({ n: i, titre: 'Tâche numéro ' + i + ' assez longue pour remplir', agent: { id: 'a1', nom: 'A1' }, statut: 'fait' }));
  const t = R.tourDeTable([{ id: 'b', quand: '2026-12-01', etapes: beaucoup, besoins: [{ agent: 'A1', manque: 'la clé sk-abcdef1234567890XYZ' }] }], []);
  assert.ok(Array.from(t[0].fait).length <= 160 && t[0].fait.endsWith('…'));
  assert.ok(!t[0].bloque.includes('sk-abcdef'));
});

test('tour de table : seules les 6 missions les plus récentes comptent', () => {
  const vieilles = Array.from({ length: 8 }, (_, i) => ({ id: 'v' + i, quand: `2026-11-0${i + 1}T00:00:00Z`, etapes: [{ n: 1, titre: 'T' + i, agent: { id: 'agent-' + i, nom: 'Agent ' + i }, statut: 'fait' }] }));
  const ids = R.tourDeTable(vieilles, []).map(x => x.agent.id);
  assert.deepEqual(ids, ['agent-2', 'agent-3', 'agent-4', 'agent-5', 'agent-6', 'agent-7']);
});

// ---------- Questions pour toi ----------
test('questions : depuis les agents qui ont manqué, sans doublon, pas si déjà dans l’équipe, 3 au plus', () => {
  const q = R.questionsPourToi(MISSIONS, EQUIPE);
  assert.equal(q.length, 3);
  assert.deepEqual(q.map(x => x.agent.id), ['clay', 'elevenlabs', 'harvey']); // HeyGen est déjà dans l'équipe
  assert.equal(q[0].type, 'ajouter-agent');
  assert.equal(q[0].titre, 'Ajouter Clay à l’équipe pour trouver des clients ?');
  assert.equal(q[0].pour, 'trouver des clients');
  assert.ok(q.every(x => Array.from(x.titre).length <= 120));
  assert.deepEqual(R.questionsPourToi([], []), []);
  assert.deepEqual(R.questionsPourToi(MISSIONS, EQUIPE, new Set(['clay', 'elevenlabs', 'harvey'])).map(x => x.agent.id), ['gamma']);
});

// ---------- La réunion complète ----------
let premiere = null;
test('reunir() : cartes « reunion » créées, journal, compte rendu, statut ouverte', async () => {
  const avant = B.lire({ n: 200 }).at(-1)?.n || 0;
  premiere = await R.reunir({ sujet: 'Bilan de décembre' }, { vue: fausseVue(), maintenant: () => new Date(2026, 11, 19, 9, 0) });
  assert.match(premiere.id, /^[\w-]{6,20}$/);
  assert.equal(premiere.statut, 'ouverte');
  assert.deepEqual(premiere.secretaire, { id: 'sa-documentaliste', nom: 'Documentaliste' });
  assert.equal(premiere.questions.length, 3);
  assert.ok(premiere.questions.every(q => q.carte && q.reponse === null));
  const cartes = S.cartes().filter(c => c.module === 'reunion');
  assert.equal(cartes.length, 3);
  const clay = cartes.find(c => c.donnees.agent === 'clay');
  assert.deepEqual(clay.donnees, { reunion: premiere.id, type: 'ajouter-agent', agent: 'clay' });
  assert.equal(clay.cle, 'reunion:ajouter-agent:clay');
  assert.equal(clay.besoinReseau, false);
  assert.equal(clay.resume, 'Question de la réunion du 19/12/2026');
  // Journal
  const j = B.lire({ depuis: avant, n: 200 });
  const quoi = j.map(x => x.quoi);
  for (const k of ['reunion-debut', 'tour-de-table', 'question', 'reunion-fin']) assert.ok(quoi.includes(k), k);
  assert.equal(quoi.filter(x => x === 'tour-de-table').length, premiere.tour.length);
  assert.equal(quoi.filter(x => x === 'question').length, 3);
  assert.ok(j.find(x => x.quoi === 'tour-de-table' && x.qui === 'leo-web').texte.startsWith('fait : '));
  // Compte rendu
  const a = A.lire(premiere.artefact.id);
  const md = a.versions[0].contenu;
  assert.equal(a.meta.reunion, premiere.id);
  assert.match(md, /^# Réunion du 19\/12\/2026 : Bilan de décembre/);
  for (const s of ['## Ordre du jour', '## Tour de table', '## Questions pour toi', '## Décisions', '## Notes du secrétaire']) assert.ok(md.includes(s), s);
  assert.ok(md.includes('**Léo Recherche** (Recherche et veille) · Fait : Chercher des entreprises'));
  assert.ok(md.includes('En attente de tes réponses.'));
  assert.ok(md.includes('Notes prises par Documentaliste'));
  // Enregistrée
  assert.equal(R.lireReunion(premiere.id).sujet, 'Bilan de décembre');
  assert.equal(R.reunions()[0].id, premiere.id);
  assert.deepEqual(Object.keys(R.reunions()[0]).sort(), ['artefact', 'id', 'participants', 'quand', 'questions', 'statut', 'sujet']);
});

test('2e réunion : aucune question déjà posée n’est reproposée (pas de doublon de carte)', async () => {
  const r = await R.reunir({}, { vue: fausseVue() });
  // seule question « ajouter » nouvelle : Gamma ; puis la question courte de la Testeuse (place libre).
  assert.deepEqual(r.questions.map(q => [q.type, q.agent.id]), [['ajouter-agent', 'gamma'], ['question-agent', 'sa-testeur']]);
  const cartes = S.cartes().filter(c => c.module === 'reunion');
  assert.equal(cartes.length, 5);
  assert.equal(cartes.filter(c => c.donnees.agent === 'clay').length, 1);
  const r3 = await R.reunir({}, { vue: fausseVue() });
  assert.equal(r3.questions.length, 0);
  assert.equal(r3.statut, 'close');
  assert.ok(A.lire(r3.artefact.id).versions[0].contenu.includes('Aucune question pour toi.'));
  assert.ok(A.lire(r3.artefact.id).versions[0].contenu.includes('Rien à décider.'));
});

test('carte réunion : à part (jamais dans « Tout accepter »), et cascade ne répond à rien', async () => {
  const c = S.cartes().find(x => x.module === 'reunion' && x.statut === 'attente');
  assert.ok(M.PUBLICS.includes('reunion'));
  assert.equal(M.aPart(c), true);
  const avant = S.cartes().filter(x => x.module === 'reunion' && x.statut === 'attente').length;
  assert.deepEqual(await M.cascade('reunion'), []);
  assert.equal(S.cartes().filter(x => x.module === 'reunion' && x.statut === 'attente').length, avant);
  assert.ok(M.MODULES.reunion);
  assert.deepEqual(await M.MODULES.reunion.preparer(), []);
});

test('decider oui : l’agent rejoint l’équipe, la réponse est notée, le compte rendu a une nouvelle version', async () => {
  const avant = B.lire({ n: 200 }).at(-1)?.n || 0;
  // Une discussion est ouverte pendant que tu réponds depuis la carte : elle n'a rien à voir avec la réunion.
  const Se = await import('../src/sessions.mjs'), ouverte = Se.creer().id;
  const id = premiere.questions.find(q => q.agent.id === 'clay').carte;
  const c = await M.decider(id, 'oui');
  assert.ok(!A.liste({ session: ouverte }).some(x => x.id === premiere.artefact.id), 'la discussion ouverte n’est pas marquée « Modifié ici »');
  assert.ok(!A.lire(premiere.artefact.id).sessions?.includes(ouverte));
  assert.equal(c.statut, 'fait', JSON.stringify(c));
  assert.equal(c.resultat.message, 'Clay rejoint l’équipe.');
  assert.ok(lireAgents().equipe.includes('clay'));
  const r = R.lireReunion(premiere.id);
  assert.equal(r.questions.find(q => q.agent.id === 'clay').reponse, 'oui');
  assert.equal(r.statut, 'ouverte');
  const a = A.lire(premiere.artefact.id);
  assert.equal(a.versions.length, 2);
  assert.ok(a.versions[1].contenu.includes('Oui : Clay rejoint l’équipe.'));
  assert.ok(B.lire({ depuis: avant, n: 200 }).some(x => x.quoi === 'reunion-reponse' && x.statut === 'oui'));
});

test('decider non : réponse « non », l’agent n’est pas ajouté ; tout répondu → réunion close', async () => {
  const harvey = premiere.questions.find(q => q.agent.id === 'harvey').carte;
  const c = await M.decider(harvey, 'non');
  assert.equal(c.statut, 'non');
  assert.ok(!lireAgents().equipe.includes('harvey'));
  assert.equal(R.lireReunion(premiere.id).questions.find(q => q.agent.id === 'harvey').reponse, 'non');
  await M.decider(premiere.questions.find(q => q.agent.id === 'elevenlabs').carte, 'oui');
  const r = R.lireReunion(premiere.id);
  assert.equal(r.statut, 'close');
  const md = A.lire(premiere.artefact.id).versions.at(-1).contenu;
  assert.ok(md.includes('Non : Harvey n’est pas ajouté.'));
  assert.ok(!md.includes('En attente de tes réponses'));
});

test('module réunion : type inconnu ou agent inconnu → rien n’est fait', async () => {
  const mod = M.MODULES.reunion;
  assert.equal(mod.besoinReseau, false);
  assert.deepEqual(await mod.agir({ donnees: { type: 'supprimer-tout' } }), { refuse: true, message: 'Je n’ai rien fait.' });
  assert.deepEqual(await mod.agir({ donnees: { type: 'ajouter-agent', agent: 'pas-un-agent' } }), { refuse: true, message: 'Je n’ai rien fait.' });
  assert.ok(!lireAgents().equipe.includes('pas-un-agent'));
});

test('repondre : réunion disparue ou carte étrange → null, sans erreur', async () => {
  assert.equal(await R.repondre({ id: 'x', donnees: { reunion: 'nexistepas1' } }, 'oui'), null);
  assert.equal(await R.repondre(null, 'oui'), null);
  assert.equal(await R.repondre({ id: 'x', donnees: { reunion: '../../etc' } }, 'oui'), null);
  assert.equal(await R.repondre({ id: 'x', donnees: { reunion: premiere.id } }, 'peut-être'), null);
});

test('lireReunion : id invalide ou inconnu → « Réunion introuvable. »', () => {
  for (const id of ['', 'abc', '../agents', 'a'.repeat(30), 42, null, 'inconnu123']) assert.throws(() => R.lireReunion(id), { message: 'Réunion introuvable.' });
});

test('reunions.json garde les 20 dernières réunions, la plus récente d’abord', async () => {
  const faux = { creer: () => ({ id: 'artefact01', titre: 'CR' }) };
  let dernier = null;
  for (let i = 0; i < 21; i++) dernier = await R.reunir({ sujet: 'Réunion ' + i }, { vue: async () => ({ missions: [], equipe: [] }), artefacts: faux, cartes: { ajouter: () => [] } });
  const l = R.reunions();
  assert.equal(l.length, 20);
  assert.equal(l[0].id, dernier.id);
  assert.equal(l[0].sujet, 'Réunion 20');
  assert.equal(l[0].statut, 'close');
  assert.equal(l[0].participants, 1);
  assert.deepEqual(dernier.secretaire, { id: 'leo-chef', nom: 'Léo' });
  assert.equal(JSON.parse(readFileSync(ici('reunions.json'), 'utf8')).length, 20);
});

test('reunir() : un compte rendu impossible ne casse pas la réunion', async () => {
  const r = await R.reunir({}, { vue: async () => ({ missions: [], equipe: [] }), artefacts: { creer: () => { throw new Error('disque plein'); } }, cartes: { ajouter: () => [] } });
  assert.equal(r.artefact, null);
  assert.equal(r.statut, 'close');
});

// ---------- Routes de l'API ----------
test('routes : liste, lecture, création et erreurs lisibles', async () => {
  const appel = async (method, chemin, corps = async () => ({})) => {
    let sortie = null;
    const r = await router({ method }, new URL('http://x/api/' + chemin), (code, data) => { sortie = { code, data }; return true; }, corps);
    assert.equal(r, true, chemin); return sortie;
  };
  const l = await appel('GET', 'agents/reunions');
  assert.equal(l.code, 200); assert.ok(Array.isArray(l.data)); assert.equal(l.data.length, 20);
  const un = await appel('GET', 'agents/reunion/' + l.data[0].id);
  assert.equal(un.code, 200); assert.equal(un.data.id, l.data[0].id);
  assert.deepEqual(await appel('GET', 'agents/reunion/..%2Fagents'), { code: 400, data: { erreur: 'Réunion introuvable.' } });
  assert.deepEqual(await appel('GET', 'agents/reunion/%E0%A4%A'), { code: 400, data: { erreur: 'Demande illisible.' } });
  assert.deepEqual(await appel('POST', 'agents/reunion', async () => { throw new SyntaxError('Unexpected token'); }), { code: 400, data: { erreur: 'Demande illisible.' } });
  const n = await appel('POST', 'agents/reunion', async () => ({ sujet: 'Réunion par l’API', points: ['Point A'] }));
  assert.equal(n.code, 200, JSON.stringify(n.data));
  assert.equal(n.data.sujet, 'Réunion par l’API');
  assert.deepEqual(n.data.points, ['Point A']);
  assert.ok(Array.isArray(n.data.tour) && n.data.tour.length >= 1);
  assert.ok(['sa-documentaliste', 'leo-chef'].includes(n.data.secretaire.id));
});

// ---------- Corrections après relecture (testeur, sécurité, relecteur) ----------
test('correction 1 : lignes abîmées dans reunions.json (null, nombre, sans id texte) → ignorées, jamais réécrites', async () => {
  const propres = JSON.parse(readFileSync(ici('reunions.json'), 'utf8'));
  writeFileSync(ici('reunions.json'), JSON.stringify([null, 3, 'texte', { sujet: 'sans id' }, { id: 42 }, ...propres]));
  const appel = async (method, chemin) => { let sortie = null; await router({ method }, new URL('http://x/api/' + chemin), (code, data) => { sortie = { code, data }; return true; }, async () => ({})); return sortie; };
  const l = await appel('GET', 'agents/reunions');
  assert.equal(l.code, 200, JSON.stringify(l.data));
  assert.equal(l.data.length, propres.length);
  assert.ok(l.data.every(x => typeof x.id === 'string'));
  await R.reunir({}, { vue: async () => ({ missions: [], equipe: [] }), artefacts: { creer: () => null }, cartes: { ajouter: () => [] } });
  const apres = JSON.parse(readFileSync(ici('reunions.json'), 'utf8'));
  assert.ok(apres.every(r => r && typeof r === 'object' && typeof r.id === 'string'), 'plus aucune ligne abîmée');
  assert.ok(apres.length <= 20);
});

test('correction 2 : perso abîmé dans agents.json ne casse rien ; agent déjà dans l’équipe → pas de 2e embauche', async () => {
  const mod = M.MODULES.reunion;
  const sauvegarde = readFileSync(ici('agents.json'), 'utf8');
  try {
    writeFileSync(ici('agents.json'), JSON.stringify({ ...JSON.parse(sauvegarde), perso: 'abîmé' }));
    assert.deepEqual(await mod.agir({ donnees: { type: 'ajouter-agent', agent: 'inconnu-x' } }), { refuse: true, message: 'Je n’ai rien fait.' });
    assert.ok(lireAgents().equipe.includes('clay'));
    const avant = B.lire({ n: 200 }).at(-1)?.n || 0;
    const res = await mod.agir({ id: 'zz', donnees: { type: 'ajouter-agent', agent: 'clay', reunion: 'nexistepas1' } });
    assert.deepEqual(res, { message: 'Clay fait déjà partie de l’équipe.' });
    assert.ok(!B.lire({ depuis: avant, n: 200 }).some(x => x.quoi === 'embauche'), 'pas de 2e « embauche » au journal');
  } finally { writeFileSync(ici('agents.json'), sauvegarde); }
});

test('correction 3 : un id inconnu ne crée aucune question ; le nom vient du catalogue, pas de la mission', () => {
  const ms = [{ id: 'q', quand: '2026-12-15T00:00:00Z', manquants: [{ id: 'faux-agent', nom: 'Faux' }, { id: 'apollo', nom: 'Nom trompeur', pour: 'Trouver des clients' }] }];
  const q = R.questionsPourToi(ms, [], new Set());
  assert.deepEqual(q.map(x => x.agent), [{ id: 'apollo', nom: 'Apollo.io' }]);
  assert.equal(q[0].titre, 'Ajouter Apollo.io à l’équipe pour trouver des clients ?');
  // Un agent créé par toi est connu aussi (avec son nom à lui).
  const connus = new Map([['mon-agent', 'Mon agent']]);
  assert.deepEqual(R.questionsPourToi([{ id: 'p', quand: '2026-12-15', manquants: [{ id: 'mon-agent', nom: 'Autre nom' }, { id: 'apollo' }] }], [], new Set(), connus).map(x => x.agent), [{ id: 'mon-agent', nom: 'Mon agent' }]);
  assert.ok(R.agentsConnus().has('clay'));
});

test('correction 4 : le compte rendu ne crée aucun lien cliquable venu des missions ; < et > restent du texte', () => {
  const md = R.compteRendu({ quand: '2026-12-19T09:00:00Z', sujet: '[Clique](https://piege.example)', points: ['Voir [ici](https://x.example)'],
    secretaire: { nom: 'Doc](https://a.example)' },
    tour: [{ agent: { id: 'a', nom: '[A](https://b.example)' }, service: 'S', fait: '<b>gras</b> [x](https://c.example)', bloque: 'rien', question: '[q](https://d.example) ?' }],
    questions: [{ type: 'question-agent', agent: { id: 'a', nom: 'A' }, question: 'Ok [lien](https://e.example) ?', titre: 'A demande : Ok [lien](https://e.example) ?', reponse: 'oui' }] });
  assert.ok(!md.includes(']('), md);
  assert.ok(md.includes('[Clique] (https://piege.example)'));
  assert.ok(md.includes('<b>gras</b>'), 'le texte reste tel quel : la page l’échappe à l’affichage');
  assert.ok(md.includes('- Oui : Ok [lien] (https://e.example) ?'));
});

test('correction 5 : repondre() ne perd jamais une réunion créée pendant l’attente', async () => {
  const faux = { creer: () => ({ id: 'artX00001', titre: 'CR' }) };
  const r = await R.reunir({}, { vue: async () => ({ missions: [{ id: 'z', quand: '2026-12-18', manquants: [{ id: 'apollo' }] }], equipe: [] }), artefacts: faux,
    cartes: { ajouter: l => l.map((c, i) => ({ ...c, id: 'cr5-' + i })) } });
  assert.equal(r.questions.length, 1);
  const p = R.repondre({ id: r.questions[0].carte, donnees: { reunion: r.id, type: 'ajouter-agent', agent: 'apollo' } }, 'non'); // pas de deps : vrai artefacts.mjs (attente)
  const pendant = { id: 'pendant001', quand: new Date().toISOString(), sujet: 'Créée pendant l’attente', points: [], tour: [], questions: [], statut: 'close', artefact: null };
  S.ecrireJson('reunions.json', [...JSON.parse(readFileSync(ici('reunions.json'), 'utf8')), pendant]);
  assert.ok(await p);
  const l = JSON.parse(readFileSync(ici('reunions.json'), 'utf8'));
  assert.ok(l.some(x => x.id === 'pendant001'), 'la réunion créée pendant l’attente est gardée');
  assert.equal(l.find(x => x.id === r.id).questions[0].reponse, 'non');
});

test('correction 7 : ordreDuJour(null) ne plante pas', () => {
  assert.deepEqual(R.ordreDuJour(null).points, ['Ce que chacun a fait', 'Ce qui bloque', 'Les questions pour toi']);
  assert.equal(R.ordreDuJour(null, []).sujet, 'Point d’équipe');
});

test('correction 8 : questions des agents en cartes (courtes, avec « ? »), « ajouter » d’abord, 3 au plus', async () => {
  const revues = (id, par, question) => ({ n: 1, titre: 'T', agent: { id: 'leo-web', nom: 'Léo Recherche' }, statut: 'fait', revues: [{ id, par, question }] });
  const mission = { id: 'qa', quand: '2026-12-18T10:00:00Z', etapes: [revues('sa-testeur', 'Testeuse', 'On garde le format court ?'), revues('sa-relecteur', 'Relecteur', 'Je propose ceci.'),
    revues('sa-securite', 'Sécurité', 'z'.repeat(125) + ' ?'), revues('leo-studio', 'Léo Studio', 'Je relance demain ?')], manquants: [{ id: 'apollo' }, { id: 'lindy' }] };
  const r = await R.reunir({}, { vue: async () => ({ missions: [mission], equipe: [] }), artefacts: { creer: () => null }, cartes: { ajouter: l => l.map((c, i) => ({ ...c, id: 'k' + i })) } });
  assert.deepEqual(r.questions.map(q => [q.type, q.agent.id]), [['ajouter-agent', 'apollo'], ['ajouter-agent', 'lindy'], ['question-agent', 'sa-testeur']]);
  const q = R.questionsDesAgents(R.tourDeTable([mission], []));
  assert.deepEqual(q.map(x => x.question), ['On garde le format court ?', 'Je relance demain ?'], 'sans « ? » ou trop longue : pas de carte');
  assert.equal(q[0].titre, 'Testeuse demande : On garde le format court ?');
});

test('correction 8 : Oui / Non sur une question d’agent = réponse seulement notée (journal + compte rendu)', async () => {
  const revue = (id, par, question) => ({ n: 1, titre: 'T', agent: { id: 'leo-web', nom: 'Léo Recherche' }, statut: 'fait', revues: [{ id, par, question }] });
  const mission = { id: 'qb', quand: '2026-12-18T11:00:00Z', etapes: [revue('sa-testeur', 'Testeuse', 'On garde le format court ?'), revue('leo-studio', 'Léo Studio', 'Je relance demain ?')], manquants: [] };
  const equipeAvant = [...lireAgents().equipe];
  const avant = B.lire({ n: 200 }).at(-1)?.n || 0;
  const r = await R.reunir({}, { vue: async () => ({ missions: [mission], equipe: [] }) });
  assert.equal(r.questions.length, 2);
  const cartes = S.cartes().filter(c => c.module === 'reunion' && c.donnees.reunion === r.id);
  const court = cartes.find(c => c.donnees.agent === 'sa-testeur');
  assert.equal(court.cle, 'reunion:question-agent:' + R.empreinte('On garde le format court ?'));
  assert.match(court.cle, /^reunion:question-agent:[0-9a-f]{12}$/);
  assert.deepEqual(court.donnees, { reunion: r.id, type: 'question-agent', agent: 'sa-testeur' });
  assert.equal(court.titre, 'Testeuse demande : On garde le format court ?');
  assert.equal(M.aPart(court), true, '« Tout accepter » ne la touche jamais');
  const c1 = await M.decider(court.id, 'oui');
  assert.equal(c1.statut, 'fait');
  assert.deepEqual(c1.resultat, { message: 'Réponse notée : oui.' });
  await M.decider(cartes.find(c => c.donnees.agent === 'leo-studio').id, 'non');
  assert.deepEqual(lireAgents().equipe, equipeAvant, 'rien ne change dans l’équipe');
  const lu = R.lireReunion(r.id);
  assert.equal(lu.statut, 'close');
  const md = A.lire(r.artefact.id).versions.at(-1).contenu;
  assert.ok(md.includes('- Oui : On garde le format court ?'), md);
  assert.ok(md.includes('- Non : Je relance demain ?'));
  assert.equal(B.lire({ depuis: avant, n: 200 }).filter(x => x.quoi === 'reunion-reponse').length, 2);
  // Réunion suivante : les mêmes questions ne reviennent pas.
  const r2 = await R.reunir({}, { vue: async () => ({ missions: [mission], equipe: [] }) });
  assert.equal(r2.questions.length, 0);
});

test('correction 6 : entrées bornées avant reunir(), erreurs séparées (400 illisible / 500 panne)', async () => {
  const appel = async (corps) => { let sortie = null; await router({ method: 'POST' }, new URL('http://x/api/agents/reunion'), (code, data) => { sortie = { code, data }; return true; }, corps); return sortie; };
  const DEFAUT = ['Ce que chacun a fait', 'Ce qui bloque', 'Les questions pour toi'];
  // Un point au-delà de 50 éléments, ou au-delà de 4000 caractères, n'est jamais lu ; un sujet après 500 caractères non plus.
  const liste = await appel(async () => ({ sujet: ' '.repeat(600) + 'Loin', points: [...Array(50).fill(''), 'Point loin'] }));
  assert.equal(liste.code, 200, JSON.stringify(liste.data));
  assert.equal(liste.data.sujet, 'Point d’équipe');
  assert.deepEqual(liste.data.points.slice(0, 3), DEFAUT);
  assert.ok(!liste.data.points.includes('Point loin'));
  const texte = await appel(async () => ({ points: '\n'.repeat(4000) + 'Point loin' }));
  assert.ok(!texte.data.points.includes('Point loin'));
  assert.deepEqual((await appel(async () => ({ sujet: { piege: 1 }, points: 'Un\nDeux' }))).data.points, ['Un', 'Deux']);
  assert.deepEqual(await appel(async () => { throw new SyntaxError('Unexpected token'); }), { code: 400, data: { erreur: 'Demande illisible.' } });
  mkdirSync(ici(`reunions.json.${process.pid}.tmp`)); // l'écriture de reunions.json échoue : panne pendant la réunion
  try { assert.deepEqual(await appel(async () => ({})), { code: 500, data: { erreur: 'La réunion n’a pas pu se tenir.' } }); }
  finally { rmSync(ici(`reunions.json.${process.pid}.tmp`), { recursive: true, force: true }); }
});
