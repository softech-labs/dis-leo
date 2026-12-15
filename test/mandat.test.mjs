import { test, before } from 'node:test';
import assert from 'node:assert/strict';
import { mkdtempSync, writeFileSync, existsSync, utimesSync, mkdirSync, readFileSync, readdirSync } from 'node:fs';
import { join } from 'node:path';
import { tmpdir } from 'node:os';

const TMP = mkdtempSync(join(tmpdir(), 'mandat-'));
process.env.MANDAT_DIR = join(TMP, 'etat');
process.env.MANDAT_RESEAU = 'bonne';
mkdirSync(process.env.MANDAT_DIR, { recursive: true });
writeFileSync(join(process.env.MANDAT_DIR, 'config.json'), JSON.stringify({
  profil: { nom: 'Awa Ndiaye', competences: ['React', 'Spring Boot', 'Node.js'], exclure: ['senior staff'] },
  pc: { tailleMinGrosFichierMo: 2, ageMinJours: 30 },
}));

const store = await import('../src/store.mjs');
const moteur = await import('../src/moteur.mjs');
const emploi = await import('../src/modules/emploi.mjs');
const mails = await import('../src/modules/mails.mjs');
const { demarrer } = await import('../src/serveur.mjs');

const DOS = join(TMP, 'disque');
before(() => {
  mkdirSync(join(DOS, 'a'), { recursive: true });
  mkdirSync(join(DOS, 'b'), { recursive: true });
  const unMo = Buffer.alloc(1024 * 1024 + 7, 1);
  writeFileSync(join(DOS, 'a', 'facture.pdf'), unMo);
  writeFileSync(join(DOS, 'b', 'facture (1).pdf'), unMo);
  const vieux = join(DOS, 'film.mp4');
  writeFileSync(vieux, Buffer.alloc(3 * 1024 * 1024, 2));
  const t = Date.now() / 1000 - 200 * 86400;
  utimesSync(vieux, t, t);
  writeFileSync(join(DOS, 'recent.mp4'), Buffer.alloc(3 * 1024 * 1024, 3));
});

test('PC : trouve le doublon et le gros fichier ancien, pas le récent', async () => {
  const { ajoutees } = await moteur.preparer('pc', { dossier: DOS });
  const titres = ajoutees.map(c => c.titre).join(' | ');
  assert.equal(ajoutees.length, 2, titres);
  assert.match(titres, /2 copies/);
  assert.match(titres, /film\.mp4/);
  assert.doesNotMatch(titres, /recent/);
});

test('PC : relancer ne crée pas de cartes en double', async () => {
  const { ajoutees } = await moteur.preparer('pc', { dossier: DOS });
  assert.equal(ajoutees.length, 0);
});

test('PC : "oui" déplace dans la corbeille de Léo, ne supprime rien', async () => {
  const carte = store.cartes().find(c => c.titre.includes('film.mp4'));
  const r = await moteur.decider(carte.id, 'oui');
  assert.equal(r.statut, 'fait');
  assert.ok(!existsSync(join(DOS, 'film.mp4')));
  const corbeille = join(DOS, '_corbeille_leo');
  const jour = readdirSync(corbeille)[0];
  assert.ok(existsSync(join(corbeille, jour, 'film.mp4')));
});

test('PC : "non" ne touche à rien', async () => {
  const carte = store.cartes().find(c => c.titre.includes('copies'));
  const r = await moteur.decider(carte.id, 'non');
  assert.equal(r.statut, 'non');
  assert.ok(existsSync(join(DOS, 'a', 'facture.pdf')) && existsSync(join(DOS, 'b', 'facture (1).pdf')));
});

test('Emploi : note par règles et exclut', () => {
  const profil = { competences: ['React', 'Spring Boot'], exclure: ['senior staff'] };
  const o = { titre: 'Développeur React', tags: ['spring boot'], texte: '' };
  assert.deepEqual(emploi.noter(o, profil), { score: 4, raisons: ['React', 'Spring Boot'] });
  assert.equal(emploi.noter({ ...o, titre: 'Senior Staff React' }, profil).score, 0);
});

test('Emploi : cartes triées, lettre écrite sans IA', async () => {
  emploi.SOURCES.test = async () => [
    { id: 't:1', titre: 'Full-Stack React / Node.js', entreprise: 'Acme', lieu: 'Remote', url: 'https://ex.com/1', tags: [], texte: '<p>Spring Boot</p>' },
    { id: 't:2', titre: 'Comptable', entreprise: 'Beta', lieu: 'Douala', url: 'https://ex.com/2', tags: [], texte: '' },
  ];
  const { ajoutees } = await moteur.preparer('emploi', { sources: ['test'] });
  assert.equal(ajoutees.length, 1);
  const r = await moteur.decider(ajoutees[0].id, 'oui');
  assert.equal(r.statut, 'fait');
  const lettre = readFileSync(r.resultat.fichier, 'utf8');
  assert.match(lettre, /Acme/);
  assert.match(lettre, /Awa Ndiaye/);
});

test('Mails : regroupe par expéditeur, ignore les vraies personnes', () => {
  const msgs = [
    ...Array.from({ length: 6 }, (_, i) => ({ id: 'j' + i, from: 'Jumia <promo@jumia.cm>', listUnsubscribe: '<https://jumia.cm/u?x=1>, <mailto:u@jumia.cm>', listUnsubscribePost: 'List-Unsubscribe=One-Click', nonLu: true })),
    { id: 'p1', from: 'Maman <maman@gmail.com>', nonLu: true },
    { id: 'p2', from: 'Maman <maman@gmail.com>', nonLu: false },
  ];
  const cartes = mails.versCartes(mails.regrouper(msgs));
  assert.equal(cartes.length, 2); // une carte « archiver », une carte « se désabonner » à part
  assert.equal(cartes[0].titre, 'Jumia : 6 mail(s)');
  assert.equal(cartes[1].titre, 'Se désabonner de Jumia ?');
  assert.equal(cartes[1].donnees.url, 'https://jumia.cm/u?x=1');
});

test('Connexion coupée : action internet mise en file, pas perdue', async () => {
  const [carte] = store.ajouterCartes([{ module: 'mails', titre: 'X : 9 mail(s)', resume: '', details: [], besoinReseau: true, donnees: { ids: ['1'] } }]);
  process.env.MANDAT_RESEAU = 'hors-ligne';
  const r = await moteur.decider(carte.id, 'oui');
  assert.equal(r.statut, 'file');
  const { message } = await moteur.preparer('mails');
  assert.match(message, /Hors ligne/);
  process.env.MANDAT_RESEAU = 'bonne';
});

test('Tableau : refuse les appels sans jeton de session', async () => {
  const { srv, jeton, url } = await demarrer({ port: 0 });
  try {
    assert.equal((await fetch(url + '/api/etat')).status, 403);
    const ok = await fetch(url + '/api/etat', { headers: { 'x-mandat': jeton } });
    assert.equal(ok.status, 200);
    assert.equal((await ok.json()).version, JSON.parse(readFileSync(new URL('../package.json', import.meta.url), 'utf8')).version);
    const page = await (await fetch(url + '/')).text();
    assert.match(page, /Il prépare\. Tu décides\. Il fait\./);
  } finally { srv.close(); }
});
