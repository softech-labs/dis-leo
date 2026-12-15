// Tri Gmail : chaque réponse est vérifiée, rien n'est annoncé comme fait sans l'être. Faux fetch : aucun réseau.
import { test, beforeEach } from 'node:test';
import assert from 'node:assert/strict';
import { mkdtempSync, writeFileSync, readFileSync, existsSync } from 'node:fs';
import { join } from 'node:path';
import { tmpdir } from 'node:os';
const DIR = mkdtempSync(join(tmpdir(), 'leo-mails-'));
process.env.DISLEO_DIR = DIR;
const ecrire = (nom, v) => writeFileSync(join(DIR, nom), JSON.stringify(v));
ecrire('config.json', { mails: { clientId: 'client-test', clientSecret: 'secret-test' } });
const M = await import('../src/modules/mails.mjs');
const C = await import('../src/connecteurs.mjs');
const J = await import('../src/journal.mjs');
M.outils.pauseMs = 0;
M.outils.resoudre = async () => ['93.184.216.34'];

const FAUX_RAFRAICHI = 'faux-rafraichissement-123';
let appels = [], reponses = [];
const rep = (status, corps = '') => new Response(status === 204 ? null : (typeof corps === 'string' ? corps : JSON.stringify(corps)), { status });
globalThis.fetch = async (url, opts = {}) => {
  url = String(url); appels.push({ url, opts });
  if (url.startsWith('https://oauth2.googleapis.com/token')) return rep(200, { access_token: 'faux-acces' });
  const r = reponses.shift();
  if (!r) throw new Error('appel réseau inattendu : ' + url);
  return typeof r === 'function' ? r(url, opts) : r;
};
const gmailAppels = () => appels.filter(a => a.url.includes('gmail.googleapis.com'));
const corps = a => JSON.parse(a.opts.body);
beforeEach(() => { appels = []; reponses = []; ecrire('gmail.json', { refresh_token: FAUX_RAFRAICHI }); ecrire('annulations.json', []); ecrire('courriel.json', null); });

const carteArchive = (n = 3) => ({ titre: 'Jumia : ' + n + ' mail(s)', donnees: { type: 'archiver', ids: Array.from({ length: n }, (_, i) => 'm' + i) } });

test('Archiver (200) : retire seulement INBOX, ne marque pas lu, note l’annulation', async () => {
  reponses = [rep(204)];
  const r = await M.agir(carteArchive(3));
  assert.match(r.message, /3 mail\(s\) archivé/);
  const [a] = gmailAppels();
  assert.match(a.url, /batchModify$/);
  assert.deepEqual(corps(a).removeLabelIds, ['INBOX']);
  assert.equal(corps(a).addLabelIds, undefined);
  assert.ok(!a.opts.body.includes('UNREAD'));
  assert.deepEqual(M.annulationsMails()[0].ids, ['m0', 'm1', 'm2']);
});

test('Archiver (401) : rien annoncé comme fait, « reconnecter », pas d’annulation notée', async () => {
  reponses = [rep(401, { error: 'x' })];
  await assert.rejects(M.agir(carteArchive(2)), e => /Rien n’a été archivé/.test(e.message) && /reconnecter/.test(e.message) && !/archivé\(s\)/.test(e.message));
  assert.equal(M.annulationsMails().length, 0);
});

test('Archiver (403 et 429) : permission, puis « attendre un peu », sans réessayer en boucle', async () => {
  reponses = [rep(403)];
  await assert.rejects(M.agir(carteArchive(1)), /n’a pas la permission/);
  appels = []; reponses = [rep(429)];
  await assert.rejects(M.agir(carteArchive(1)), /attendre un peu/);
  assert.equal(gmailAppels().length, 1);
  assert.equal(M.annulationsMails().length, 0);
});

test('Archiver un gros lot à moitié : on dit exactement ce qui est fait, l’annulation ne garde que ça', async () => {
  reponses = [rep(204), rep(429)];
  await assert.rejects(M.agir(carteArchive(1500)), e => /archivé 1000 mail\(s\) sur 1500/.test(e.message) && /500 autres sont restés/.test(e.message));
  assert.equal(gmailAppels().length, 2);
  assert.equal(M.annulationsMails()[0].ids.length, 1000);
  assert.equal(M.annulationsMails()[0].ids.at(-1), 'm999');
});

test('Annulation : remet INBOX, vérifie la réponse, garde ce qui n’a pas pu revenir', async () => {
  reponses = [rep(204)];
  await M.agir(carteArchive(2));
  appels = []; reponses = [rep(401)];
  await assert.rejects(M.annulerArchivage(), /Rien n’a été remis/);
  assert.equal(M.annulationsMails().length, 1, 'rien n’est perdu si Gmail refuse');
  appels = []; reponses = [rep(204)];
  const r = await M.annulerArchivage();
  assert.match(r.message, /2 mail\(s\) remis/);
  assert.deepEqual(corps(gmailAppels()[0]).addLabelIds, ['INBOX']);
  assert.equal(M.annulationsMails().length, 0);
  assert.match((await M.annulerArchivage()).message, /aucun archivage/);
});

test('Jeton expiré : « reconnecte Gmail », jamais le jeton dans le message ni dans le journal', async () => {
  const avant = globalThis.fetch;
  globalThis.fetch = async (url) => { appels.push({ url: String(url) }); return rep(400, { error: 'invalid_grant', refresh_token: FAUX_RAFRAICHI }); };
  try {
    await assert.rejects(M.agir(carteArchive(1)), e => /reconnecte Gmail/.test(e.message) && !e.message.includes(FAUX_RAFRAICHI));
    J.ecrireJournalMaintenant();
    const texte = JSON.stringify(J.erreurs());
    assert.match(texte, /Rafraîchissement Gmail refusé \(HTTP 400\)/);
    assert.ok(!texte.includes(FAUX_RAFRAICHI));
    for (const f of ['erreurs.json', 'journal.json']) if (existsSync(join(DIR, f))) assert.ok(!readFileSync(join(DIR, f), 'utf8').includes(FAUX_RAFRAICHI));
    assert.equal(appels.filter(a => a.url.includes('gmail.googleapis.com')).length, 0);
  } finally { globalThis.fetch = avant; }
});

test('Préparer : lit les en-têtes (200) ; un 401 au milieu arrête avec une phrase simple', async () => {
  const meta = (from, lu = []) => rep(200, { labelIds: lu, payload: { headers: [{ name: 'From', value: from }, { name: 'List-Unsubscribe', value: '<mailto:u@promo.cm>, <https://promo.cm/u?x=1>' }, { name: 'List-Unsubscribe-Post', value: 'List-Unsubscribe=One-Click' }] } });
  reponses = [rep(200, { messages: [{ id: 'a' }, { id: 'b' }] }), meta('Promo <news@promo.cm>', ['UNREAD']), meta('Promo <news@promo.cm>')];
  const cartes = await M.preparer({ reglages: { lot: 100 } });
  assert.equal(cartes.length, 2);
  assert.equal(cartes[0].donnees.type, 'archiver');
  assert.equal(cartes[1].donnees.type, 'desabo');
  reponses = [rep(200, { messages: [{ id: 'a' }] }), rep(401)];
  await assert.rejects(M.preparer({ reglages: { lot: 100 } }), /reconnecter/);
});

test('Désabonnement : sa propre carte par expéditeur, jamais envoyé par la carte « archiver »', async () => {
  const msgs = Array.from({ length: 6 }, (_, i) => ({ id: 'j' + i, from: 'Jumia <promo@jumia.cm>', listUnsubscribe: '<mailto:u@jumia.cm>, <https://jumia.cm/u?x=1>', listUnsubscribePost: 'List-Unsubscribe=One-Click' }));
  const [archive, desabo] = M.versCartes(M.regrouper(msgs));
  assert.doesNotMatch(archive.resume, /désabonn/);
  assert.equal(archive.donnees.desabo, undefined);
  assert.equal(desabo.titre, 'Se désabonner de Jumia ?');
  assert.equal(desabo.options[0].attention, true);
  reponses = [rep(204)];
  await M.agir(archive);
  assert.ok(!appels.some(a => a.url.includes('jumia.cm')), 'aucune demande de désabonnement au oui de « archiver »');
  appels = [];
  await assert.rejects(M.agir({ ...desabo, choix: undefined }), /Rien n’a été envoyé/);
  assert.equal(appels.length, 0);
  reponses = [rep(200)];
  const r = await M.agir({ ...desabo, choix: 'desabo', confirme: true });
  assert.match(r.message, /Demande de désabonnement envoyée/);
  assert.doesNotMatch(r.message, /\bdésabonné\b/);
  const [a] = appels;
  assert.equal(a.url, 'https://jumia.cm/u?x=1');
  assert.equal(a.opts.method, 'POST'); assert.equal(a.opts.body, 'List-Unsubscribe=One-Click'); assert.equal(a.opts.redirect, 'manual');
  assert.equal(a.opts.headers.Authorization, undefined);
  appels = []; reponses = [rep(500)];
  await assert.rejects(M.agir({ ...desabo, choix: 'desabo', confirme: true }), /a refusé la demande/);
});

test('Désabonnement refusé : http, localhost, IP privées, mailto seul, sans « un clic »', async () => {
  for (const l of ['http://jumia.cm/u', 'https://127.0.0.1/u', 'https://10.0.0.5/u', 'https://192.168.1.1/u', 'https://172.16.0.1/u', 'https://localhost/u', 'https://[::1]/u', 'https://user:mdp@jumia.cm/u', 'https://jumia.cm:8080/u', 'mailto:u@jumia.cm'])
    assert.ok(M.refusLienDesabo(l), 'refusé : ' + l);
  assert.equal(M.refusLienDesabo('https://jumia.cm/u?x=1'), null);
  const groupe = (entete, post = 'List-Unsubscribe=One-Click') => M.versCartes(M.regrouper([{ id: '1', from: 'A <a@a.cm>', listUnsubscribe: entete, listUnsubscribePost: post }]));
  assert.ok(!groupe('<mailto:u@a.cm>').some(c => c.donnees.type === 'desabo'), 'pas de mailto');
  assert.ok(!groupe('<http://a.cm/u>').some(c => c.donnees.type === 'desabo'), 'pas de http');
  assert.ok(!groupe('<https://192.168.1.1/u>').some(c => c.donnees.type === 'desabo'), 'pas d’IP privée');
  assert.ok(!groupe('<https://a.cm/u>', '').some(c => c.donnees.type === 'desabo'), 'pas de « un clic » : pas de carte');
  for (const url of ['http://jumia.cm/u', 'https://10.1.2.3/u']) {
    await assert.rejects(M.agir({ choix: 'desabo', confirme: true, donnees: { type: 'desabo', url } }), /Rien n’a été envoyé/);
  }
  M.outils.resoudre = async () => ['192.168.0.10']; // un nom qui pointe vers le réseau local
  try { await assert.rejects(M.agir({ choix: 'desabo', confirme: true, donnees: { type: 'desabo', url: 'https://piege.cm/u' } }), /réseau local/); }
  finally { M.outils.resoudre = async () => ['93.184.216.34']; }
  assert.equal(appels.length, 0, 'aucune requête partie');
});

test('Connecteur IMAP seul : état exact affiché, et le tri dit quoi faire sans erreur technique', async () => {
  ecrire('gmail.json', null);
  ecrire('courriel.json', { adresse: 'awa@gmail.com', fournisseur: 'gmail' });
  const g = C.vue().find(x => x.id === 'gmail');
  assert.match(g.compte, /awa@gmail\.com, pour lire \(IMAP\)/);
  assert.match(g.etat, /Gmail branché pour lire \(IMAP\), pas encore pour trier/);
  assert.match(g.fait, /leo connecter-gmail/);
  assert.equal(g.peutTrier, false);
  await assert.rejects(M.preparer({ reglages: {} }), e => /branchée pour lire \(IMAP\)/.test(e.message) && /leo connecter-gmail/.test(e.message) && e.attendue === true);
  assert.equal(appels.length, 0);
  ecrire('gmail.json', { refresh_token: FAUX_RAFRAICHI });
  const g2 = C.vue().find(x => x.id === 'gmail');
  assert.equal(g2.compte, 'awa@gmail.com'); assert.equal(g2.peutTrier, true);
  ecrire('courriel.json', null); ecrire('gmail.json', null);
  await assert.rejects(M.preparer({ reglages: {} }), /pas encore branchée pour le tri/);
  assert.equal(C.vue().find(x => x.id === 'gmail').branche, null);
});

test('« Remets comme avant » défait aussi l’archivage Gmail, par le même chemin que les fichiers', async () => {
  const A = await import('../src/annuler.mjs');
  reponses = [rep(204)];
  await M.agir(carteArchive(2));
  assert.equal(A.historique()[0].type, 'mails');
  // Gmail refuse : on le dit, rien n'est annoncé comme fait, l'entrée reste pour réessayer.
  appels = []; reponses = [rep(403)];
  const r1 = await A.annulerDernier();
  assert.match(r1.message, /Gmail a refusé/); assert.match(r1.message, /redis « annule »/);
  assert.doesNotMatch(r1.message, /^Annulé/);
  assert.equal(r1.ok, 0);
  assert.equal(A.historique()[0].ids.length, 2);
  // Gmail débranché : même chose, sans planter.
  ecrire('gmail.json', null); appels = [];
  assert.match((await A.annulerDernier()).message, /aucun mail n’a été remis/);
  assert.equal(A.historique()[0].ids.length, 2);
  ecrire('gmail.json', { refresh_token: FAUX_RAFRAICHI });
  appels = []; reponses = [rep(204)];
  const r2 = await A.annulerDernier();
  assert.match(r2.message, /Annulé : « Jumia : 2 mail\(s\) »\. 2 mail\(s\) remis/);
  assert.deepEqual(corps(gmailAppels()[0]).addLabelIds, ['INBOX']);
  assert.equal(A.historique().length, 0);
  assert.match((await A.annulerDernier()).message, /rien à annuler/);
});

test('Annulation Gmail à moitié : on dit combien sont revenus, le reste attend un nouvel « annule »', async () => {
  const A = await import('../src/annuler.mjs');
  reponses = [rep(204), rep(204)];
  await M.agir(carteArchive(1500));
  appels = []; reponses = [rep(204), rep(429)];
  const r = await A.annulerDernier();
  assert.match(r.message, /remis 1000 mail\(s\) sur 1500/); assert.match(r.message, /500 autres restent archivés/);
  assert.equal(A.historique()[0].ids.length, 500);
  assert.equal(M.annulationsMails()[0].ids[0], 'm1000');
});
