// Séance 14 : un seul organigramme. L'équipe de Léo et celle de Claude dans les 8 services, un responsable par service.
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { mkdtempSync, mkdirSync, writeFileSync, readFileSync } from 'node:fs';
import { join } from 'node:path';
import { tmpdir } from 'node:os';
import { fileURLToPath } from 'node:url';
const TMP = mkdtempSync(join(tmpdir(), 'leo-orga-'));
process.env.HOME = process.env.USERPROFILE = join(TMP, 'maison');
process.env.MANDAT_DIR = join(TMP, 'etat'); process.env.MANDAT_RESEAU = 'hors-ligne';
mkdirSync(process.env.MANDAT_DIR, { recursive: true });
writeFileSync(join(process.env.MANDAT_DIR, 'config.json'), JSON.stringify({ ia: { fournisseur: 'aucune' }, profil: { metiers: [] } }));
const Ag = await import('../src/agents.mjs');
const B = await import('../src/bureau.mjs');

test('les 8 services ont chacun un responsable par défaut (ou « à nommer » si le service est vide)', async () => {
  const v = await Ag.vue();
  assert.equal(v.organigramme.length, 8);
  const r = Object.fromEntries(v.organigramme.map(s => [s.id, s.responsable]));
  assert.equal(r.direction, 'sa-chef-de-projet');
  assert.equal(r.dev, 'sa-architecte');
  assert.equal(r.qualite, 'sa-testeur');
  assert.equal(r.recherche, 'leo-web');
  assert.equal(r.com, 'leo-studio');
  assert.equal(r.admin, 'leo-comptable');
  for (const s of v.organigramme) {
    if (s.membres.length) assert.ok(s.membres.includes(s.responsable), `${s.id} : le responsable est un membre du service`);
    else assert.equal(s.responsable, null, `${s.id} : pas de membre, pas de responsable`);
    assert.equal(s.nomme, false);
  }
});

test('les deux équipes sont dans le même bureau, chacun dans un seul service', async () => {
  const v = await Ag.vue();
  const fam = id => v.equipe.find(a => a.id === id)?.famille;
  assert.equal(fam('sa-architecte'), 'claude');
  assert.equal(fam('leo-web'), 'leo');
  assert.equal(fam('leo-chef'), 'leo');
  assert.ok(v.familles.leo && v.familles.claude && v.familles.renfort);
  const dev = v.organigramme.find(s => s.id === 'dev'), qual = v.organigramme.find(s => s.id === 'qualite');
  assert.ok(dev.equipes.claude >= 3, 'architecte, explorateur, développeurs');
  assert.ok(qual.equipes.claude >= 3, 'testeur, sécurité, relecteur');
  const places = v.organigramme.flatMap(s => s.membres);
  assert.equal(new Set(places).size, places.length, 'personne dans deux services');
  assert.ok(!places.includes('leo-chef'), 'Léo dirige, il n’est dans aucun service');
  for (const a of v.equipe) if (a.id !== 'leo-chef' && Ag.SERVICES.some(s => s.id === a.service)) assert.ok(places.includes(a.id), `${a.id} placé`);
});

test('le patron nomme un responsable ; le choix est gardé et noté dans le journal du bureau', async () => {
  const s = await Ag.choisirResponsable('dev', 'sa-dev-moteur');
  assert.equal(s.responsable, 'sa-dev-moteur'); assert.equal(s.nomme, true);
  const v = await Ag.vue();
  assert.equal(v.organigramme.find(x => x.id === 'dev').responsable, 'sa-dev-moteur');
  assert.equal(v.organigramme.find(x => x.id === 'qualite').responsable, 'sa-testeur', 'les autres services ne bougent pas');
  const l = B.lire({ n: 20 });
  assert.ok(JSON.stringify(l).includes('"responsable"'), 'ligne « responsable » dans le journal');
  const retour = await Ag.choisirResponsable('dev', '');
  assert.equal(retour.responsable, 'sa-architecte'); assert.equal(retour.nomme, false);
});

test('choix refusés : service inconnu, agent d’un autre service, Léo lui-même', async () => {
  await assert.rejects(Ag.choisirResponsable('cuisine', 'leo-web'), /Service inconnu/);
  await assert.rejects(Ag.choisirResponsable('dev', 'leo-web'), /pas partie de ce service/);
  await assert.rejects(Ag.choisirResponsable('direction', 'leo-chef'), /pas partie de ce service/);
  await assert.rejects(Ag.choisirResponsable('dev', 'inconnu-42'), /pas partie de ce service/);
});

test('organigramme() : un responsable parti est remplacé ; un renfort ne passe qu’en dernier', () => {
  const eq = [
    { id: 'codex', type: 'cli', service: 'dev' }, { id: 'sa-dev-moteur', type: 'sousagent', service: 'dev' },
    { id: 'apollo', type: 'web', service: 'commercial' },
  ];
  const o = Object.fromEntries(Ag.organigramme(eq, { dev: 'parti', commercial: 'apollo' }).map(s => [s.id, s]));
  assert.equal(o.dev.responsable, 'sa-dev-moteur', 'l’équipe de Léo ou de Claude passe avant un renfort');
  assert.equal(o.dev.nomme, false);
  assert.equal(o.commercial.responsable, 'apollo'); assert.equal(o.commercial.nomme, true);
  assert.equal(o.juridique.responsable, null);
  assert.deepEqual(o.dev.equipes, { leo: 0, claude: 1, renfort: 1 });
});

test('pages : le tableau montre les responsables et la page Claude suit le même organigramme', () => {
  const lire = f => readFileSync(fileURLToPath(new URL('../public/' + f, import.meta.url)), 'utf8');
  const html = lire('tableau.html'), cb = lire('claude-bureau.js'), cp = lire('claude-page.js');
  assert.ok(html.includes('v.organigramme') && html.includes('Responsable : à nommer') && html.includes('Nommer responsable'));
  assert.ok(html.includes("api('agents/responsable'"));
  assert.ok(cb.includes('ag.organigramme') && cb.includes('Avec l’équipe de Léo'));
  assert.ok(cp.includes('bureauClaude(dep,agentsLeo,'));
  assert.ok(!/#(7c3aed|8b5cf6|a855f7|ffeb3b|ffff00)/i.test(html), 'ni violet ni jaune vif');
});

test('route : POST /api/agents/responsable est branchée et renvoie une erreur lisible', () => {
  const src = readFileSync(fileURLToPath(new URL('../src/api-parametres.mjs', import.meta.url)), 'utf8');
  assert.ok(/id === 'responsable' && m === 'POST'/.test(src));
  assert.ok(src.includes('choisirResponsable'));
  assert.ok(B.QUOI.includes('responsable'));
});

test('un responsable retiré de l’équipe est oublié (il ne revient pas en silence s’il est réembauché)', async () => {
  await Ag.choisirResponsable('dev', 'sa-dev-moteur');
  Ag.retirer('sa-dev-moteur');
  const e = JSON.parse(readFileSync(join(process.env.MANDAT_DIR, 'agents.json'), 'utf8'));
  assert.ok(!Object.values(e.responsables || {}).includes('sa-dev-moteur'));
  assert.equal((await Ag.vue()).organigramme.find(s => s.id === 'dev').responsable, 'sa-architecte');
});

test('page Claude : « Avec l’équipe de Léo » ne liste que l’équipe de Léo, pas les renforts', () => {
  const cb = readFileSync(fileURLToPath(new URL('../public/claude-bureau.js', import.meta.url)), 'utf8');
  assert.ok(cb.includes("a.famille==='leo'"));
});
