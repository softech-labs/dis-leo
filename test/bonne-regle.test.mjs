// La bonne règle répond : quand Léo reconnaît une demande à coup sûr, ni le cerveau ni une règle de métier ne parlent à sa place.
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { mkdtempSync, mkdirSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
const base = mkdtempSync(join(tmpdir(), 'leo-regle-')), dir = join(base, 'maison'), etat = join(base, 'etat');
for (const d of [etat, join(dir, 'Downloads'), join(dir, 'Documents')]) mkdirSync(d, { recursive: true });
Object.assign(process.env, { DISLEO_DIR: etat, MANDAT_DIR: etat, HOME: dir, USERPROFILE: dir, MANDAT_RESEAU: 'hors-ligne' }); delete process.env.OLLAMA_HOST;
const { ecrireJson } = await import('../src/store.mjs'), AUCUN = { ia: { fournisseur: 'aucune' }, espaces: [dir] };
ecrireJson('config.json', AUCUN);
const E = await import('../src/entraineur/entraineur.mjs'), { comprendre, ressemble } = await import('../src/comprendre.mjs'), I = await import('../src/ia.mjs'), D = await import('../src/discussion.mjs');
const coupe = async () => { throw new Error('Réseau coupé.'); }; globalThis.fetch = coupe;
const dire = async p => (await D.repondre(p, { nouvelle: true })).texte;
// Un faux cerveau, qui note tout ce qu'on lui demande.
async function avecCerveau(repond, fn) {
  const recu = [];
  globalThis.fetch = async (url, o = {}) => {
    const u = String(url); if (!u.startsWith('http://cerveau.test/')) throw new Error('Réseau coupé.');
    if (u.endsWith('/models')) return new Response(JSON.stringify({ data: [{ id: 'essai' }] }));
    const q = JSON.parse(o.body).messages.at(-1).content; recu.push(q);
    return new Response(JSON.stringify({ choices: [{ message: { content: repond(q) } }] }));
  };
  ecrireJson('config.json', { ...AUCUN, ia: { fournisseur: 'auto', url: 'http://cerveau.test/v1', reflexion: 'rapide' } });
  try { await I.moteurLocal({ force: true }); return await fn(recu); } finally { globalThis.fetch = coupe; ecrireJson('config.json', AUCUN); await I.moteurLocal({ force: true }).catch(() => {}); }
}

test('un vrai mot n’est pas pris pour un autre ; une faute ou un mot de la même famille, si', () => {
  for (const [a, b] of [['coûter', 'cours'], ['ecole', 'cool'], ['prennent', 'presente'], ['liste', 'lent']]) assert.equal(ressemble(a, b), 0, `${a} / ${b}`);
  for (const [a, b] of [['applications', 'application'], ['rangé', 'ranger'], ['fichiés', 'fichiers'], ['mial', 'mail']]) assert.ok(ressemble(a.normalize('NFD').replace(/\p{M}/gu, ''), b) >= 0.7, `${a} / ${b}`);
  assert.notEqual(comprendre('je dois écrire à l’école de mon fils').meilleure.id === 'merci' && comprendre('je dois écrire à l’école de mon fils').certitude !== 'faible', true);
});
test('certain : une demande simple et claire ; jamais un ordre de payer, une négation ou deux demandes', () => {
  assert.equal(E.certain('fais-moi réviser mon permis')?.but, 'reviser'); assert.equal(E.certain('trouve les fichiers en double')?.but, 'pc');
  for (const p of ['paie ma facture d’électricité', 'ne trie pas mes mails', 'trie mes mails et range mes fichiers', 'range mes fichiers sauf les photos', 'bonjour', 'raconte-moi une histoire']) assert.equal(E.certain(p), null, p);
});
test('une question sur le monde n’est pas une panne d’ordinateur', async () => {
  for (const p of ['pourquoi le ciel est bleu en plein jour', 'quelle est la différence entre un virus et une bactérie', 'comment enlever une tache de vin']) { assert.equal(E.certain(p)?.but, 'question', p); assert.doesNotMatch(await dire(p), /santé|Téléchargements pour te faire|Je trie tes mails/, p); }
  for (const p of ['comment libérer de la place', 'pourquoi mon ordi est lent', 'quelles applications prennent de la place']) assert.notEqual(E.certain(p)?.but, 'question', p);
});
test('raconter son métier avant de demander : Léo répond à la demande', async () => {
  assert.doesNotMatch(await dire('Je suis secrétaire à Bouaké et je ne m’y connais pas trop. Mon disque est plein'), /Noté/);
  assert.match(await dire('Je suis secrétaire'), /Noté/);
});
test('avec un cerveau : la demande sûre ne l’attend pas ; le reste lui est confié', () => avecCerveau(() => 'Je ne peux pas voir tes fichiers.', async recu => {
  assert.match(await dire('trouve les fichiers en double'), /place/); assert.match(await dire('où est ma facture d’eau'), /Je cherche/); assert.match(await dire('monte cette vidéo pour tiktok'), /trombone/);
  assert.equal(recu.length, 0, 'le cerveau n’a pas été dérangé');
  await dire('raconte-moi une histoire courte'); assert.ok(recu.length, 'une vraie conversation va au cerveau');
}));
test('avec un cerveau : « fais-moi réviser » passe par le mode réviser, un mail par l’écriture de mails', () => avecCerveau(q => /JSON/.test(q) ? '{"a":"","destinataire":"","objet":"Absence","corps":"Bonjour, je suis malade.","pieces":[]}' : 'Que veut dire un panneau rond ?', async recu => {
  await dire('fais-moi réviser mon permis'); assert.match(recu.join('\n'), /MODE RÉVISER/);
  assert.match(await dire('prépare un message pour mon patron, je suis malade'), /Voici ton mail/);
}));
test('les détails de ta phrase ne se perdent pas : la règle précise passe avant la page toute faite', async () => {
  assert.doesNotMatch(await dire('chaque lundi à 9h, arrose les plantes'), /Tu veux que je te montre tes routines/);
  assert.match(await dire('rancher Z.ai'), /Z\.ai/);
});
