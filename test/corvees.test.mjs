// Séance 9 : Léo comprend mieux les corvées PC et mails. Tout se passe dans un bac à sable, hors ligne, sans cerveau.
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { mkdtempSync, mkdirSync, writeFileSync, existsSync, readdirSync } from 'node:fs';
import { join } from 'node:path';
import { tmpdir } from 'node:os';

const TMP = mkdtempSync(join(tmpdir(), 'leo-corvees-'));
const MAISON = join(TMP, 'maison'), DL = join(MAISON, 'Downloads'), AUTRE = join(MAISON, 'Videos');
process.env.HOME = process.env.USERPROFILE = MAISON;
process.env.MANDAT_DIR = join(TMP, 'etat'); process.env.MANDAT_RESEAU = 'hors-ligne';
for (const d of [process.env.MANDAT_DIR, DL, AUTRE]) mkdirSync(d, { recursive: true });
writeFileSync(join(process.env.MANDAT_DIR, 'config.json'), JSON.stringify({ espaces: [MAISON], ia: { fournisseur: 'aucune' } }));
// Doublons de plus de 1 Mo : sinon le module PC les ignore.
const gros = graine => Buffer.alloc(1_200_000, graine);
writeFileSync(join(DL, 'film.mp4'), gros('film')); writeFileSync(join(DL, 'film (1).mp4'), gros('film'));
writeFileSync(join(AUTRE, 'clip.mp4'), gros('clip')); writeFileSync(join(AUTRE, 'clip - Copie.mp4'), gros('clip'));

const { comprendre, departager } = await import('../src/comprendre.mjs');
const { repondre } = await import('../src/discussion.mjs');
const store = await import('../src/store.mjs');
const moteur = await import('../src/moteur.mjs');
const carte = id => store.cartes().find(c => c.id === id);

test('Comprendre : « rame, lent, lag, plante, chauffe » = santé du PC, pas place', () => {
  for (const p of ['mon ordi rame grave depuis hier', 'mon pc est lent', 'mon ordi lag', 'mon ordi plante', 'mon pc chauffe', 'mon pc se fige']) {
    const r = comprendre(p);
    assert.equal(r.meilleure.id, 'sante', `« ${p} » compris comme ${r.meilleure.id}`);
    const pc = [r.meilleure, ...r.autres].find(x => x.id === 'pc');
    assert.ok(!pc || pc.score < r.meilleure.score, `« ${p} » : santé gagne au score, pas à l’ordre de la liste`);
  }
  for (const p of ['netoie mon pc il est plein', 'fé de la plasse sur mon disque', 'supprime tous mes fichiers en double']) assert.equal(comprendre(p).meilleure.id, 'pc', p);
});

test('Départage : score, puis le mot le plus net, puis le nombre de mots ; jamais l’ordre', () => {
  const a = { id: 'a', score: 1, net: 0.75, reconnus: 2 }, b = { id: 'b', score: 1, net: 1, reconnus: 1 }, c = { id: 'c', score: 1, net: 1, reconnus: 2 };
  assert.deepEqual([a, b, c].sort(departager).map(x => x.id), ['c', 'b', 'a']);
  assert.deepEqual([c, b, a].sort(departager).map(x => x.id), ['c', 'b', 'a']);
  assert.equal([{ id: 'x', score: 0.5, net: 1, reconnus: 9 }, { id: 'y', score: 2, net: 0.1, reconnus: 1 }].sort(departager)[0].id, 'y');
});

test('PC : sans dossier, Léo regarde les Téléchargements et propose une carte ; rien ne bouge avant le oui', async () => {
  const r = await repondre('netoie mon pc il est plein');
  assert.match(r.texte, /Téléchargements/);
  assert.match(r.texte, /place/);
  assert.doesNotMatch(r.texte, /Quel dossier|j.ai supprim|c.est fait/i);
  assert.ok(r.carte, 'une carte à valider');
  const c = carte(r.carte);
  assert.equal(c.module, 'pc'); assert.equal(c.statut, 'attente');
  assert.ok(existsSync(join(DL, 'film.mp4')) && existsSync(join(DL, 'film (1).mp4')), 'aucun fichier déplacé avant le oui');
  // Redemandé : la carte déjà en attente revient, pas de doublon de carte.
  const r2 = await repondre('fé de la plasse sur mon disque');
  assert.equal(r2.carte, r.carte);
  assert.match(r2.texte, /place/);
});

test('PC : « fichiers en double » le dit, et un autre dossier reste possible', async () => {
  const r = await repondre('supprime tous mes fichiers en double');
  assert.match(r.texte, /en double/);
  assert.ok(r.carte);
  const v = await repondre(`fais de la place dans ${AUTRE}`);
  assert.ok(v.carte);
  assert.equal(carte(v.carte).donnees.racine, AUTRE);
  assert.ok(existsSync(join(AUTRE, 'clip - Copie.mp4')));
});

test('Doublons trouvés en cherchant : un clic prépare une carte PC (oui/non + annule), ne déplace rien', async () => {
  const a = await repondre('cherche « film » dans Téléchargements');
  assert.match(a.formulaire?.question || '', /copies identiques/);
  const d = await repondre('doublons : garder le plus ancien');
  assert.ok(d.carte, 'une carte, pas un déplacement direct');
  const c = carte(d.carte);
  assert.equal(c.module, 'pc'); assert.equal(c.statut, 'attente');
  assert.ok(c.options?.some(o => o.id === 'corbeille-leo'));
  assert.ok(existsSync(join(DL, 'film.mp4')) && existsSync(join(DL, 'film (1).mp4')));
  // Non : rien ne bouge, et Léo ne revient pas à la charge.
  await moteur.decider(d.carte, 'non');
  assert.ok(existsSync(join(DL, 'film.mp4')) && existsSync(join(DL, 'film (1).mp4')));
  assert.match((await repondre('doublons : garder le plus ancien')).texte, /déjà répondu/);
});

test('Doublons : oui met de côté une copie, « remets comme avant » la rend', async () => {
  await repondre('cherche « clip » dans Vidéos');
  const d = await repondre('doublons : garder le plus récent');
  assert.ok(d.carte);
  await moteur.decider(d.carte, 'oui');
  assert.equal(readdirSync(AUTRE).filter(n => /clip/.test(n)).length, 1);
  await repondre('remets comme avant');
  assert.ok(existsSync(join(AUTRE, 'clip.mp4')) && existsSync(join(AUTRE, 'clip - Copie.mp4')));
});

test('Mails hors ligne : Léo reprend « désabonner / newsletters » et dit qu’il faut internet, sans rien promettre', async () => {
  const r = await repondre('desabonne moi de toutes ces newsletter');
  assert.match(r.texte, /désabonner/); assert.match(r.texte, /newsletters/); assert.match(r.texte, /internet|connexion/);
  assert.doesNotMatch(r.texte, /j.ai d[ée]sabonn|c.est fait/i);
  assert.match((await repondre('tri mes mail stp')).texte, /trier tes mails.*internet/s);
});

test('Mails sans Gmail branché : Léo dit qu’il faut connecter Gmail et propose le bouton', async () => {
  process.env.MANDAT_RESEAU = 'bonne';
  try {
    const r = await repondre('desabonne moi de toutes ces newsletter');
    assert.match(r.texte, /désabonner de ces newsletters/); assert.match(r.texte, /Gmail/);
    assert.deepEqual(r.choix, ['Branche ma boîte mail']);
  } finally { process.env.MANDAT_RESEAU = 'hors-ligne'; }
});

test('« Envoie ce mail à … : texte » : un brouillon à relire avec tes mots, jamais d’envoi', async () => {
  const r = await repondre('envoie ce mail à jean.dupont@gmail.com : la réunion de demain est annulée');
  assert.match(r.texte, /je n.envoie jamais/i); assert.match(r.texte, /brouillon/); assert.match(r.texte, /relis/);
  assert.doesNotMatch(r.texte, /j.ai envoy|c.est envoy|est envoy/i);
  assert.ok(r.artefact?.id, 'le brouillon est ouvert à côté');
  assert.ok(r.formulaire?.choix?.length, 'un bouton à valider');
  const A = await import('../src/artefacts.mjs');
  const a = A.lire(r.artefact.id);
  assert.equal(a.meta.a, 'jean.dupont@gmail.com');
  assert.equal(a.meta.corps, 'la réunion de demain est annulée');
  // Sans texte dicté et sans cerveau : Léo le dit, et rappelle qu'il n'envoie rien sans oui.
  const s = await repondre('envoie un mail à mon proprio pour le loyer');
  assert.match(s.texte, /n.envoie jamais/); assert.ok(s.choix?.length);
});

test('Recherche : même nom et même taille mais contenu différent = pas « copies identiques »', async () => {
  writeFileSync(join(DL, 'recu.pdf'), 'AAAA'); writeFileSync(join(DL, 'recu (2).pdf'), 'BBBB');
  const a = await repondre('cherche « recu » dans Téléchargements');
  assert.equal(a.fichiers?.length, 2);
  assert.equal(a.formulaire, undefined, 'aucune proposition de doublons');
});

test('« Tout accepter » ne touche jamais aux cartes de désabonnement', async () => {
  const [arch, desabo] = store.ajouterCartes([
    { module: 'mails', cle: 'expediteur:t@promo.cm', titre: 'Promo : 9 mail(s)', resume: '', details: [], besoinReseau: true, donnees: { type: 'archiver', ids: ['1'] } },
    { module: 'mails', cle: 'desabo:t@promo.cm', titre: 'Se désabonner de Promo ?', resume: '', details: [], besoinReseau: true,
      options: [{ id: 'desabo', label: 'Me désabonner', attention: true }], donnees: { type: 'desabo', url: 'https://promo.cm/u' } }]);
  await moteur.cascade('mails');
  assert.equal(carte(arch.id).statut, 'file', 'l’archivage part (en file, hors ligne)');
  assert.equal(carte(desabo.id).statut, 'attente', 'le désabonnement attend son propre clic');
  assert.equal(moteur.aPart(desabo), true);
});
