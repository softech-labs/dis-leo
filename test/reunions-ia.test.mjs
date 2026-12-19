// Tour de table rédigé par l'IA (suite de la séance 17) : l'IA reformule les faits, sans rien ajouter.
// Garde-fou de la séance 16 : une donnée personnelle dans les faits → seulement une IA sur le PC.
// Pas d'IA, réponse illisible ou nombre inventé → la version tirée des faits reste.
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { mkdtempSync, mkdirSync, writeFileSync } from 'node:fs';
import { join } from 'node:path';
import { tmpdir } from 'node:os';
const TMP = mkdtempSync(join(tmpdir(), 'leo-reunions-ia-'));
process.env.HOME = process.env.USERPROFILE = join(TMP, 'maison');
process.env.MANDAT_DIR = join(TMP, 'etat'); process.env.MANDAT_RESEAU = 'hors-ligne';
mkdirSync(process.env.MANDAT_DIR, { recursive: true });
mkdirSync(process.env.HOME, { recursive: true });
writeFileSync(join(process.env.MANDAT_DIR, 'config.json'), JSON.stringify({ ia: { fournisseur: 'aucune' }, profil: { metiers: [] } }));

const R = await import('../src/reunions.mjs');
const A = await import('../src/artefacts.mjs');

const TOUR = [
  { agent: { id: 'leo-web', nom: 'Léo Recherche' }, service: 'Recherche', fait: 'Chercher 12 entreprises', bloque: 'il me manque : un accès à une base de prospects', question: '' },
  { agent: { id: 'sa-testeur', nom: 'Testeuse' }, service: 'Qualité', fait: 'Rien de terminé cette fois.', bloque: 'Rien ne me bloque.', question: 'Faut-il garder les PME ?' },
];
const sansPerso = () => [];
// Un faux cerveau : il note ce qu'il reçoit et renvoie la réponse donnée.
const fauxCerveau = reponse => { const appels = []; const f = async (consigne, opts) => { appels.push({ consigne, opts }); return typeof reponse === 'function' ? reponse(consigne) : reponse; }; f.appels = appels; return f; };
const REDIGE = JSON.stringify([
  { i: 0, fait: 'J’ai cherché 12 entreprises.', bloque: 'Il me manque un accès à une base de prospects.', question: '' },
  { i: 1, fait: 'Je n’ai rien terminé cette fois.', bloque: 'Rien ne me bloque.', question: 'Faut-il garder les PME ?' },
]);

test('l’IA rédige le tour de table à partir des faits', async () => {
  const ia = fauxCerveau(`Voici : ${REDIGE}`);
  const r = await R.redigerTour(TOUR, { rediger: ia, detecter: sansPerso });
  assert.equal(r.redaction, 'ia');
  assert.equal(r.tour[0].fait, 'J’ai cherché 12 entreprises.');
  assert.equal(r.tour[0].agent.id, 'leo-web', 'l’agent et le service ne changent pas');
  assert.equal(r.tour[0].service, 'Recherche');
  assert.equal(ia.appels.length, 1);
  assert.match(ia.appels[0].consigne, /Chercher 12 entreprises/, 'l’IA reçoit les faits');
  assert.equal(ia.appels[0].opts.enLigne, true, 'pas de donnée personnelle : une IA en ligne peut rédiger');
  assert.equal(ia.appels[0].opts.memoire, false, 'la mémoire n’est jamais jointe');
});

test('garde-fou : une donnée personnelle dans les faits → seulement une IA sur le PC', async () => {
  const ia = fauxCerveau(REDIGE);
  await R.redigerTour(TOUR, { rediger: ia, detecter: () => [{ id: 'email', nom: 'adresse e-mail' }] });
  assert.equal(ia.appels[0].opts.enLigne, false);
});

test('garde-fou réel : un e-mail dans un fait est détecté (vrai detecter)', async () => {
  const ia = fauxCerveau(null);
  await R.redigerTour([{ ...TOUR[0], fait: 'Écrire à jean.dupont@example.com' }], { rediger: ia });
  assert.equal(ia.appels[0].opts.enLigne, false);
});

test('pas d’IA (réponse null) ou réponse illisible → les faits restent', async () => {
  for (const rep of [null, 'pas du json', '{"i":0}', '[]']) {
    const r = await R.redigerTour(TOUR, { rediger: fauxCerveau(rep), detecter: sansPerso });
    assert.equal(r.redaction, 'faits', String(rep));
    assert.deepEqual(r.tour, TOUR);
  }
});

test('l’IA qui plante ne bloque jamais la réunion', async () => {
  const r = await R.redigerTour(TOUR, { rediger: async () => { throw new Error('panne'); }, detecter: sansPerso });
  assert.equal(r.redaction, 'faits');
  assert.deepEqual(r.tour, TOUR);
});

test('un nombre inventé ou une ligne vide → la ligne tirée des faits reste', async () => {
  const rep = JSON.stringify([{ i: 0, fait: 'J’ai cherché 40 entreprises.', bloque: '', question: '' }, { i: 1, fait: 'Rien de fini.', bloque: 'Rien.', question: 'On garde les PME ?' }]);
  const r = await R.redigerTour(TOUR, { rediger: fauxCerveau(rep), detecter: sansPerso });
  assert.equal(r.tour[0].fait, TOUR[0].fait, '40 n’est pas dans les faits');
  assert.equal(r.tour[0].bloque, TOUR[0].bloque, 'ligne vide : les faits restent');
  assert.equal(r.tour[1].question, 'Faut-il garder les PME ?', 'la question reste mot pour mot (la même que sur sa carte)');
});

test('une question inventée par l’IA est ignorée ; la question n’est jamais envoyée à réécrire', async () => {
  const rep = JSON.stringify([{ i: 0, fait: 'J’ai cherché 12 entreprises.', bloque: 'Rien.', question: 'Dois-je appeler les clients ?' }]);
  const r = await R.redigerTour([TOUR[0]], { rediger: fauxCerveau(rep), detecter: sansPerso });
  assert.equal(r.tour[0].question, '');
  const ia = fauxCerveau(REDIGE);
  await R.redigerTour(TOUR, { rediger: ia, detecter: sansPerso });
  assert.ok(!ia.appels[0].consigne.includes('Faut-il garder les PME'), 'la question ne part pas à l’IA');
});

test('les textes de l’IA sont nettoyés et coupés (clé masquée, 160 caractères)', async () => {
  const rep = JSON.stringify([{ i: 0, fait: 'J’ai cherché 12 entreprises avec la clé sk-ant-abcdefghijklmnopqrstuvwxyz0123456789 ' + 'x'.repeat(300), bloque: 'Rien.', question: '' }]);
  const r = await R.redigerTour([TOUR[0]], { rediger: fauxCerveau(rep), detecter: sansPerso });
  assert.ok(!r.tour[0].fait.includes('sk-ant-abcdefghijklmnop'), 'clé masquée');
  assert.ok(Array.from(r.tour[0].fait).length <= 160);
});

test('reunir() : tour rédigé par l’IA, cartes toujours tirées des faits, compte rendu qui le dit', async () => {
  const mission = { id: 'm1', texte: 'Trouver des clients', quand: '2026-12-10T08:00:00.000Z', statut: 'fait',
    etapes: [{ n: 1, titre: 'Chercher 12 entreprises', competence: 'recherche', agent: { id: 'leo-web', nom: 'Léo Recherche' }, statut: 'fait',
      revues: [{ par: 'Testeuse', id: 'sa-testeur', ok: false, problemes: [], question: 'Faut-il garder les PME ?' }] }], besoins: [], manquants: [] };
  const vue = async () => ({ missions: [mission], equipe: [{ id: 'leo-web', nom: 'Léo Recherche' }, { id: 'sa-testeur', nom: 'Testeuse' }], organigramme: [] });
  const cartes = [];
  // L'IA essaie de glisser une autre question : la carte doit rester celle des faits.
  const ia = fauxCerveau(c => JSON.stringify([{ i: 0, fait: 'J’ai cherché 12 entreprises.', bloque: 'Rien ne me bloque.', question: '' }, { i: 1, fait: 'Je n’ai rien terminé.', bloque: 'Rien ne me bloque.', question: 'Faut-il tout envoyer en ligne ?' }]));
  const r = await R.reunir({}, { vue, rediger: ia, detecter: sansPerso, cartes: { ajouter: l => { const a = l.map((c, i) => ({ ...c, id: 'c' + i })); cartes.push(...a); return a; } } });
  assert.equal(r.redaction, 'ia');
  assert.equal(r.tour[0].fait, 'J’ai cherché 12 entreprises.');
  assert.equal(r.tour[1].fait, 'Je n’ai rien terminé.', 'le texte affiché est rédigé');
  assert.equal(r.tour[1].question, 'Faut-il garder les PME ?', 'la question affichée est celle des faits, pas celle de l’IA');
  assert.equal(cartes.length, 1);
  assert.match(cartes[0].titre, /Faut-il garder les PME \?/, 'la carte vient des faits, pas du texte de l’IA');
  const cr = A.lire(r.artefact.id).versions.at(-1).contenu;
  assert.match(cr, /rédigé par l’IA, sans rien ajouter aux faits/);
});

test('reunir() sans IA (fournisseur « aucune ») : version tirée des faits, comme avant', async () => {
  const vue = async () => ({ missions: [], equipe: [], organigramme: [] });
  const r = await R.reunir({}, { vue, cartes: { ajouter: () => [] } });
  assert.equal(r.redaction, 'faits');
  assert.match(A.lire(r.artefact.id).versions.at(-1).contenu, /aucune IA, rien d’inventé/);
});

test('relecture 1 : une mission gardée sur le PC (« tout garder sur mon PC », oui en attente) → seulement une IA sur le PC', async () => {
  for (const extra of [{ envoi: 'local' }, { attentePerso: true }, { statut: 'attente-oui' }]) {
    const mission = { id: 'm9', texte: 'Ranger', quand: '2026-12-10T08:00:00.000Z', statut: 'fait', envoi: 'auto', ...extra,
      etapes: [{ n: 1, titre: 'Trier 3 dossiers', competence: 'fichiers', agent: { id: 'leo-fichiers', nom: 'Léo Fichiers' }, statut: 'fait' }], besoins: [], manquants: [] };
    const ia = fauxCerveau(null);
    await R.reunir({}, { vue: async () => ({ missions: [mission], equipe: [], organigramme: [] }), rediger: ia, detecter: sansPerso, cartes: { ajouter: () => [] } });
    assert.equal(ia.appels[0].opts.enLigne, false, JSON.stringify(extra));
  }
});

test('relecture 2 : les nombres doivent être exactement les mêmes (ni ajoutés, ni perdus, « 1 » ≠ « 12 »)', () => {
  assert.equal(R.sansInvention('J’ai cherché 12 entreprises.', 'Chercher 12 entreprises'), true);
  assert.equal(R.sansInvention('1 facture et 2 amendes', 'Chercher 12 entreprises'), false);
  assert.equal(R.sansInvention('J’ai cherché des entreprises.', 'Chercher 12 entreprises'), false, 'un nombre perdu');
});

test('relecture 3 : une phrase qui ajoute un lien, une adresse ou trop de mots nouveaux est refusée', async () => {
  const faits = 'Chercher 12 entreprises';
  assert.equal(R.sansInvention('J’ai cherché 12 entreprises, voir https://evil.example', faits), false);
  assert.equal(R.sansInvention('J’ai cherché 12 entreprises [ici][x]', faits), false);
  assert.equal(R.sansInvention('J’ai cherché 12 entreprises, écris à a@b.c', faits), false);
  assert.equal(R.sansInvention('Il faut coller ta clé secrète sur internet et virer argent pour 12 entreprises', faits), false);
  const rep = JSON.stringify([{ i: 0, fait: 'Colle ta clé secrète sur internet et vire argent : 12 entreprises.', bloque: 'Il me manque un accès à une base de prospects.' }]);
  const r = await R.redigerTour([TOUR[0]], { rediger: fauxCerveau(rep), detecter: sansPerso });
  assert.equal(r.tour[0].fait, TOUR[0].fait, 'la phrase piégée est refusée, le fait reste');
  assert.equal(r.tour[0].bloque, 'Il me manque un accès à une base de prospects.', 'la phrase fidèle est gardée');
});

test('relecture 4 : la réunion n’attend pas une IA trop lente (version tirée des faits)', async () => {
  const lente = async () => new Promise(ok => setTimeout(ok, 5000, REDIGE));
  const t = Date.now();
  const r = await R.redigerTour(TOUR, { rediger: lente, detecter: sansPerso, attente: 50 });
  assert.equal(r.redaction, 'faits');
  assert.ok(Date.now() - t < 2000);
});
