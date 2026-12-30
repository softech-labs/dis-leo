// L'équipe de Léo avec le cerveau du PC (séance 31) : moins de questions, plusieurs étapes à la fois, et jamais « ça marche » sans avoir testé.
import test from 'node:test';
import assert from 'node:assert/strict';
import { createServer } from 'node:http';
import { mkdtempSync, rmSync } from 'node:fs';
import { join } from 'node:path';
import { tmpdir } from 'node:os';

const etat = mkdtempSync(join(tmpdir(), 'leo-etat-')); process.env.DISLEO_DIR = process.env.MANDAT_DIR = etat;
const demandes = []; let enCours = 0, plusEnCours = 0, repondre = () => 'Un texte.';
const faux = createServer(async (req, res) => {
  const b = []; for await (const c of req) b.push(c); res.setHeader('Content-Type', 'application/json');
  if (req.url === '/v1/models') return res.end(JSON.stringify({ data: [{ id: 'qwen3:4b' }] }));
  if (/^\/api\/(tags|ps)$/.test(req.url)) return res.end(JSON.stringify({ models: [{ name: 'qwen3:4b', model: 'qwen3:4b', context_length: 4096 }] }));
  if (req.url !== '/api/generate') { res.statusCode = 404; return res.end('{}'); }
  const j = JSON.parse(Buffer.concat(b)); demandes.push(j); plusEnCours = Math.max(plusEnCours, ++enCours); await new Promise(ok => setTimeout(ok, 30)); enCours--;
  const r = repondre(j); res.end(JSON.stringify({ response: j.format ? JSON.stringify(typeof r === 'string' ? { reponse: r } : r) : typeof r === 'string' ? r : JSON.stringify(r), done: true }));
});
await new Promise(ok => faux.listen(0, '127.0.0.1', ok)); process.env.OLLAMA_HOST = `127.0.0.1:${faux.address().port}`;
const S = await import('../src/store.mjs'); S.ecrireJson('config.json', { ia: { fournisseur: 'auto', modele: 'qwen3:4b' }, agents: { moteur: 'gratuit' } });
const Ag = await import('../src/agents.mjs');
const finir = async m => { for (let i = 0; i < 1500; i++) { const x = Ag.lireMission(m.id); if (x.statut !== 'en-cours') return x; await new Promise(ok => setTimeout(ok, 10)); } throw new Error('mission sans fin'); };
const MISSION = 'prépare le lancement de mon service : le texte d’une affiche, un message pour mes voisins, et le planning de ma première semaine';

test('« prépare X : une affiche, un message et un planning » : déjà découpé par la personne ; un seul travail n’est jamais coupé', () => {
  assert.deepEqual(Ag.decouper(MISSION).map(x => x.titre), ['Le texte d’une affiche', 'Un message pour mes voisins', 'Le planning de ma première semaine']);
  for (const t of ['Écris un mail à mon patron : le projet est en retard, la livraison est reportée et le client attend', 'Traduis cette phrase : le chat dort, le chien mange', 'Fais un devis : trois portes, deux fenêtres et un toit', 'prépare ma semaine']) assert.equal(Ag.decouper(t), null, t);
});
test('une étape sait ce qu’elle attend ; dans le doute, elle attend tout, et la mission finit toujours', () => {
  assert.deepEqual(Ag.besoinsDe([1], 2), [1]); assert.deepEqual(Ag.besoinsDe(['étape 1', '2'], 2), [1, 2]); assert.deepEqual(Ag.besoinsDe([], 2), []);
  for (const x of [undefined, [1.5], [0], [3], ['?']]) assert.deepEqual(Ag.besoinsDe(x, 2), [1, 2], JSON.stringify(x));
});
test('avec le cerveau du PC : une question par étape, sans se relire lui-même, une seule à la fois, et le travail de chacun mot pour mot', async () => {
  repondre = j => /Tu relis le travail/.test(j.prompt) ? { problemes: [] } : /affiche/i.test(j.prompt.split('Ta tâche').at(-1)) ? 'Ménage soigné, appelez le 06 12 34 56 78.' : 'Voilà un texte concret.';
  demandes.length = 0; const m = await finir(await Ag.lancerMission(MISSION));
  assert.equal(m.statut, 'fait', m.phase); assert.equal(demandes.length, 3, '8 questions avant'); assert.equal(plusEnCours, 1, 'un cerveau de PC ne fait qu’une chose à la fois'); assert.ok(m.etapes.every(e => e.statut === 'fait'));
  assert.match(m.etapes[0].resultat, /appelez le \[ton numéro\]/, 'un numéro inventé ne part pas sur une affiche');
  const A = await import('../src/artefacts.mjs'), t = A.lire(m.artefact.id).versions.at(-1).contenu; for (const e of m.etapes) assert.ok(t.includes(e.resultat), e.titre);
});
test('la testeuse d’une mission sans projet : relire n’est pas tester, et c’est écrit', async () => {
  repondre = j => j.format?.properties?.titres ? { titres: ['Écrire la page', 'Tester la page'], competences: ['redaction', 'tests'], apres: ['0', '1'] } : /Tu relis le travail/.test(j.prompt) ? { problemes: [] } : 'Tout marche parfaitement.';
  const m = await finir(await Ag.lancerMission('organise la page d’accueil de mon association puis fais-la tester')); const e = m.etapes.find(x => x.competence === 'tests');
  assert.ok(e, JSON.stringify(m.etapes.map(x => x.titre))); assert.ok(e.resultat.startsWith(Ag.PAS_LANCES)); assert.match(Ag.PAS_LANCES, /aucun test n’a été lancé/);
});
test('un numéro ou une adresse que tu as donnés restent ; les inventés partent', () => {
  assert.equal(Ag.sansInvention('Tél. 06 12 34 56 78, moi@exemple.fr', 'mon numéro : 0612345678'), 'Tél. 06 12 34 56 78, [ton adresse e-mail]');
  assert.equal(Ag.sansInvention('En 2026-12-29, 1 500 000 FCFA, 9h à 12h', 'budget 1 500 000 FCFA'), 'En 2026-12-29, 1 500 000 FCFA, 9h à 12h');
  assert.equal(Ag.sansInvention('**Lundi 1er octobre** : affiche. Dès le 15 octobre 2026, à 15 € l’heure', ''), '**Lundi** : affiche. Dès le [date], à [ton prix] l’heure');
  assert.equal(Ag.sansInvention('Lundi 4 mai, 20 € l’heure', 'je commence le 4 mai à 20 euros'), 'Lundi 4 mai, 20 € l’heure');
});
test('le code d’un projet « jamais en ligne » : le oui donné pour autre chose ne l’envoie pas', async () => {
  const src = (await import('node:fs')).readFileSync(new URL('../src/agents.mjs', import.meta.url), 'utf8');
  assert.match(src, /if \(projet && \(jamais \|\| \(accord !== 'oui' && !opts\.envoiCode\)\)\) m\.envoi = 'local'/);
});
test.after(() => { faux.close(); rmSync(etat, { recursive: true, force: true }); });
