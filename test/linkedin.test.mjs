// Séance 10 : la corvée « préparer LinkedIn » de bout en bout, cas limites compris.
// Règles vérifiées : Léo ne publie et n'envoie rien ; il ne relance jamais quelqu'un qui n'a jamais répondu.
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { mkdtempSync, mkdirSync, writeFileSync, readFileSync, rmSync } from 'node:fs';
import { join } from 'node:path';
import { tmpdir } from 'node:os';
import { fileURLToPath } from 'node:url';

const TMP = mkdtempSync(join(tmpdir(), 'leo-li-'));
process.env.MANDAT_DIR = join(TMP, 'etat');
process.env.MANDAT_RESEAU = 'hors-ligne';
mkdirSync(process.env.MANDAT_DIR, { recursive: true });
writeFileSync(join(process.env.MANDAT_DIR, 'config.json'), JSON.stringify({ espaces: [TMP], ia: { fournisseur: 'aucune' }, profil: { nom: 'Nadia Ekotto', role: 'Développeuse web', projets: [{ nom: 'Projet Sahel', etat: 'en cours' }] } }));

const L = await import('../src/modules/linkedin.mjs');
const M = await import('../src/moteur.mjs');
const S = await import('../src/store.mjs');
const E = await import('../src/extension.mjs');
const { OUTILS } = await import('../src/outils.mjs');
const { comprendre } = await import('../src/comprendre.mjs');
const { repondre } = await import('../src/discussion.mjs');

const FICHIER = join(process.env.MANDAT_DIR, 'prospects.json');
const AUJ = new Date().toLocaleDateString('sv-SE');
const HIER = new Date(Date.now() - 864e5).toLocaleDateString('sv-SE');
const majOutil = OUTILS.find(o => o.name === 'leo_prospect_maj').fn;

// Le navigateur et le presse-papiers sont simulés : on note ce que Léo a tenté.
const vrais = { ...L.systeme };
let ouvertures = [];
function simuler({ ouvert = false, copie = false } = {}) {
  ouvertures = [];
  L.systeme.ouvrir = async (url, opts) => { ouvertures.push({ url, opts }); return { ouvert, copie }; };
}
function remettre() { Object.assign(L.systeme, vrais); }
function viderCartes() { S.ecrireJson('cartes.json', []); }
function ecrireProspects(v) { writeFileSync(FICHIER, typeof v === 'string' ? v : JSON.stringify(v)); }

test('prospects.json absent, vide ou abîmé : pas de plantage, message simple, rien n’est écrasé', async () => {
  rmSync(FICHIER, { force: true }); viderCartes();
  assert.deepEqual(L.prospects(), []); assert.equal(L.listeAbimee(), false);
  assert.deepEqual(await L.preparer({ seulementRelances: true }), []);
  assert.match((await repondre('relance mes prospects linkedin')).texte, /0 contact\(s\) suivis\. Personne à relancer/);

  ecrireProspects(''); assert.deepEqual(L.prospects(), []); assert.equal(L.listeAbimee(), false);
  ecrireProspects('[]'); assert.deepEqual(L.prospects(), []);
  ecrireProspects([null, 42, { entreprise: 'sans nom' }, { nom: '   ' }]);
  assert.deepEqual(L.prospects(), [], 'les lignes sans nom sont ignorées, sans planter');
  assert.deepEqual(L.aRelancer(), []);

  for (const abime of ['{oups', '{"nom":"Paul"}']) {
    ecrireProspects(abime);
    assert.equal(L.listeAbimee(), true);
    assert.deepEqual(L.prospects(), []);
    assert.deepEqual(await L.preparer({ seulementRelances: true }), []);
    assert.throws(() => L.majProspect({ nom: 'Nouveau' }), /abîmée/);
    assert.match(await majOutil({ nom: 'Nouveau' }), /Refusé : .*abîmée/);
    assert.equal(readFileSync(FICHIER, 'utf8'), abime, 'le fichier abîmé n’est jamais écrasé');
    assert.match((await repondre('relance mes prospects linkedin')).texte, /abîmée/);
  }
  rmSync(FICHIER, { force: true });
});

test('Relances : seulement ceux qui ont répondu ; un « jamais répondu » n’est jamais relancé, même sur demande', async () => {
  rmSync(FICHIER, { force: true }); viderCartes();
  L.majProspect({ nom: 'Jean Kamga', entreprise: 'PayGamma', aRepondu: true, relancerApres: HIER, contexte: 'devis site vitrine' });
  L.majProspect({ nom: 'Awa Diallo', entreprise: 'ONG Beta', aRepondu: false, relancerApres: HIER });
  L.majProspect({ nom: 'Kofi Mensah', aRepondu: true, relancerApres: HIER, statut: 'clos' });
  assert.deepEqual(L.aRelancer().map(p => p.nom), ['Jean Kamga']);
  const cartes = await L.preparer({ seulementRelances: true });
  assert.deepEqual(cartes.filter(c => c.donnees.type === 'relance').map(c => c.donnees.nom), ['Jean Kamga']);
  assert.ok(!cartes.some(c => /Awa|Kofi/.test(c.titre)));

  for (const demande of ['relance Awa Diallo sur linkedin', 'relance Awa Diallo']) {
    const r = await repondre(demande);
    assert.match(r.texte, /Je ne relance pas Awa Diallo, même à ta demande/, demande);
    assert.doesNotMatch(r.texte, /j.ai (envoy|relanc)/i);
  }
  assert.ok(!S.cartes().some(c => c.donnees?.nom === 'Awa Diallo'), 'aucune carte pour Awa');
  const silencieux = await repondre('relance tous ceux qui m’ont jamais répondu sur linkedin');
  assert.match(silencieux.texte, /Je ne relance pas Awa Diallo/);
  // Une carte de relance fabriquée à la main pour Awa : agir refuse quand même et n'ouvre rien.
  simuler({ ouvert: true, copie: true });
  try {
    const r = await L.agir({ cle: `linkedin:relance:Awa Diallo:${HIER}`, donnees: { type: 'relance', nom: 'Awa Diallo', texte: 'Bonjour', relancerApres: HIER } });
    assert.equal(r.refuse, true); assert.match(r.message, /jamais répondu/); assert.equal(ouvertures.length, 0);
  } finally { remettre(); }
});

test('Carte post : agir ne publie rien, et le message dit ce qui s’est vraiment passé', async () => {
  viderCartes();
  const [post] = await L.preparer();
  assert.equal(post.donnees.type, 'post');
  const vraiFetch = globalThis.fetch; let reseau = 0;
  globalThis.fetch = async () => { reseau++; throw new Error('pas de réseau'); };
  try {
    simuler({ ouvert: false, copie: false });
    let r = await L.agir(post);
    assert.equal(ouvertures.length, 1);
    assert.ok(ouvertures[0].url.startsWith('https://www.linkedin.com/feed/?shareActive=true&text='), 'seulement la fenêtre de rédaction');
    assert.doesNotMatch(r.message, /est ouvert|J’ai ouvert/, 'rien ne s’est ouvert : Léo ne le prétend pas');
    assert.match(r.message, /pas pu ouvrir.*ni copier/); assert.match(r.message, /Rien n’est publié/);
    simuler({ ouvert: true, copie: false });
    r = await L.agir(post);
    assert.match(r.message, /J’ai ouvert LinkedIn avec ton brouillon, mais je n’ai pas pu copier/);
    simuler({ ouvert: true, copie: true });
    r = await L.agir(post);
    assert.match(r.message, /J’ai ouvert LinkedIn avec ton brouillon et copié le texte\. Rien n’est publié/);
    L.systeme.ouvrir = async () => { throw new Error('Adresse refusée.'); };
    r = await L.agir(post);
    assert.match(r.message, /pas pu ouvrir/);
    assert.equal(reseau, 0, 'aucun appel réseau : jamais d’API LinkedIn');
  } finally { globalThis.fetch = vraiFetch; remettre(); }
});

test('Double « prépare LinkedIn » : pas de carte en double', async () => {
  rmSync(FICHIER, { force: true }); viderCartes();
  L.majProspect({ nom: 'Jean Kamga', aRepondu: true, relancerApres: HIER });
  L.majProspect({ nom: 'Sami Benali', aRepondu: true, statut: 'a-repondre' });
  await M.preparer('linkedin'); await M.preparer('linkedin');
  const enAttente = S.cartes().filter(c => c.module === 'linkedin' && c.statut === 'attente');
  assert.equal(enAttente.filter(c => c.donnees.type === 'post').length, 1, 'un seul brouillon de post');
  assert.equal(enAttente.filter(c => c.donnees.type === 'relance').length, 1);
  assert.equal(enAttente.filter(c => c.donnees.type === 'ouvrir').length, 1);
  const r = await repondre('prépare moi un post linkedin');
  assert.match(r.texte, /t’attend déjà/);
  assert.equal(S.cartes().filter(c => c.module === 'linkedin' && c.statut === 'attente' && c.donnees.type === 'post').length, 1);
});

test('Après le oui, Léo revérifie : contact supprimé, déjà relancé ou qui a répondu entre-temps → refus, rien d’ouvert', async () => {
  rmSync(FICHIER, { force: true }); viderCartes();
  L.majProspect({ nom: 'Jean Kamga', aRepondu: true, relancerApres: HIER, canal: 'email', email: 'jean@exemple.com' });
  L.majProspect({ nom: 'Paul Martin', aRepondu: true, relancerApres: HIER });
  L.majProspect({ nom: 'Lina Ndiaye', aRepondu: true, relancerApres: HIER });
  await M.preparer('linkedin', { seulementRelances: true });
  const carte = nom => S.cartes().find(c => c.donnees?.type === 'relance' && c.donnees.nom === nom);
  assert.ok(carte('Jean Kamga') && carte('Paul Martin') && carte('Lina Ndiaye'));
  simuler({ ouvert: true, copie: true });
  try {
    // Paul supprimé de la liste.
    ecrireProspects(L.prospects().filter(p => p.nom !== 'Paul Martin'));
    assert.equal(L.encoreValable(carte('Paul Martin')), false);
    let r = await L.agir(carte('Paul Martin'));
    assert.equal(r.refuse, true); assert.match(r.message, /n’est plus dans tes contacts/);
    // Lina a répondu entre-temps : c'est à toi de répondre, pas de relancer.
    L.majProspect({ nom: 'Lina Ndiaye', statut: 'a-repondre' });
    r = await L.agir(carte('Lina Ndiaye'));
    assert.equal(r.refuse, true); assert.match(r.message, /à toi de répondre/);
    assert.equal(ouvertures.length, 0, 'rien n’a été ouvert');
    // Jean : la relance part une fois (mail préparé), pas deux.
    r = await L.agir(carte('Jean Kamga'));
    assert.equal(ouvertures.length, 1); assert.ok(ouvertures[0].url.startsWith('mailto:jean@exemple.com?'));
    assert.match(r.message, /J’ai ouvert ton logiciel de mail et copié le texte\. Relis et envoie toi-même/);
    assert.ok(L.prospects().find(p => p.nom === 'Jean Kamga').relancerApres > AUJ, 'prochaine relance repoussée');
    r = await L.agir(carte('Jean Kamga'));
    assert.equal(r.refuse, true); assert.match(r.message, /déjà été faite ou reportée/); assert.equal(ouvertures.length, 1);
  } finally { remettre(); }
  // Les cartes périmées disparaissent du tableau toutes seules.
  assert.ok(M.retirerPerimees({ force: true }) >= 2);
  for (const nom of ['Jean Kamga', 'Paul Martin']) assert.equal(carte(nom).statut, 'efface', nom);
});

test('Outil MCP leo_prospect_maj : une IA extérieure ne peut pas déclarer « a répondu », et chaque champ est borné', async () => {
  rmSync(FICHIER, { force: true });
  L.majProspect({ nom: 'Awa Diallo', aRepondu: false, relancerApres: HIER });
  const avant = readFileSync(FICHIER, 'utf8');
  assert.match(await majOutil({ nom: 'Awa Diallo', aRepondu: true }), /Refusé : .*Seul l’utilisateur/);
  assert.match(await majOutil({ nom: 'Inconnu', aRepondu: true }), /Refusé/);
  assert.equal(readFileSync(FICHIER, 'utf8'), avant, 'rien n’a changé');
  assert.deepEqual(L.aRelancer(), [], 'Awa reste non relançable');
  assert.match(await majOutil({ nom: 'Awa Diallo', url: 'https://pirate.example/leurre' }), /Refusé : Adresse refusée/);
  assert.match(await majOutil({ nom: 'Awa Diallo', relancerApres: 'demain' }), /Refusé : Date invalide/);
  assert.match(await majOutil({ nom: 'Awa Diallo', statut: 'vip' }), /Refusé : Statut inconnu/);
  assert.match(await majOutil({ nom: 'Awa Diallo', aRepondu: 'oui' }), /Refusé/);
  assert.match(await majOutil({ nom: '' }), /Refusé : Il faut le nom/);
  assert.match(await majOutil({ nom: 'Awa Diallo', contexte: 'x'.repeat(5000), historique: ['faux'], admin: true, url: 'https://www.linkedin.com/in/awa' }), /Contact à jour/);
  const awa = L.prospects().find(p => p.nom === 'Awa Diallo');
  assert.equal(awa.contexte.length, 500); assert.equal(awa.admin, undefined); assert.ok(!awa.historique.includes('faux'));
  assert.equal(awa.aRepondu, false);
  // L'utilisateur, lui, peut le dire à Léo.
  const r = await repondre('Awa Diallo m’a répondu sur LinkedIn');
  assert.match(r.texte, /C’est noté : Awa Diallo t’a répondu/);
  assert.equal(L.prospects().find(p => p.nom === 'Awa Diallo').aRepondu, true);
  // Remettre à « pas répondu » reste permis (c'est le sens prudent).
  assert.match(await majOutil({ nom: 'Awa Diallo', aRepondu: false }), /pas encore répondu/);
});

test('« Tout accepter » ne publie jamais : cartes Postiz et LinkedIn exclues', async () => {
  viderCartes();
  S.ajouterCartes([
    { module: 'publications', titre: 'Publier sur LinkedIn maintenant', besoinReseau: true, donnees: { texte: 'Je suis open to work', canaux: [{ id: 'x', nom: 'LinkedIn' }] } },
    { module: 'publications', titre: 'Publier sur TikTok', besoinReseau: true, donnees: { texte: 'Vidéo', canaux: [] } },
    { module: 'linkedin', titre: 'Brouillon de post LinkedIn', cle: 'linkedin:post:test', donnees: { type: 'post', texte: 'Bonjour' } },
    { module: 'linkedin', titre: 'Brouillon 2', cle: 'linkedin:post:test2', donnees: { type: 'post', texte: 'Salut' } },
  ]);
  assert.deepEqual(await M.cascade('publications'), []);
  assert.deepEqual(await M.cascade('linkedin'), []);
  assert.ok(S.cartes().every(c => c.statut === 'attente'), 'chaque publication attend son propre oui');
  assert.equal(M.aPart({ module: 'pc', donnees: {} }), false, 'les autres corvées gardent « Tout accepter »');
  assert.equal(M.aPart({ module: 'mails', donnees: { type: 'desabo' } }), true);
});

test('Brouillons : aucun chiffre inventé, signature avec le prénom du profil', async () => {
  rmSync(FICHIER, { force: true }); viderCartes();
  const p = { nom: 'Jean Kamga', entreprise: 'PayGamma', contexte: 'devis pour 2 pages', prochaineAction: 'savoir si le devis convient' };
  assert.match(L.gabaritRelance(p), /Bonne journée,\nNadia$/);
  try {
    L.systeme.rediger = async () => 'J’ai aidé 40 % de mes clients à doubler leurs ventes en 3 semaines.\n1. Clarté\n2. Rythme\n#Dev2026';
    const b = await L.brouillon();
    assert.doesNotMatch(b.texte, /40|3 semaines/); assert.match(b.texte, /\[à compléter\]/);
    assert.match(b.texte, /^1\. Clarté$/m, 'les listes numérotées restent'); assert.match(b.texte, /#Dev2026/);
    L.systeme.rediger = async () => 'Bonjour Jean, avez-vous pu regarder le devis à 250000 FCFA ?';
    assert.equal(await L.brouillonRelance(p), L.gabaritRelance(p), 'chiffre inventé : on reprend le gabarit honnête');
    L.systeme.rediger = async () => 'Bonjour Jean, le devis pour 2 pages vous convient-il ?';
    assert.equal(await L.brouillonRelance(p), 'Bonjour Jean, le devis pour 2 pages vous convient-il ?\nNadia', 'signature ajoutée');
    L.systeme.rediger = async () => null;
    assert.match((await L.brouillon()).texte, /Projet Sahel/);
  } finally { remettre(); }
});

test('Extension « Léo prend la main » : sur LinkedIn, ni clic ni frappe ; ailleurs, pas de clic risqué ou sans libellé', () => {
  const el = [
    { id: 0, role: 'h1', texte: 'Fil' }, { id: 1, role: 'champ:textarea', texte: 'Commencer un post' },
    { id: 2, role: 'bouton', texte: 'Voir plus' }, { id: 3, role: 'lien', texte: 'Offres d’emploi' },
  ];
  const actions = [{ type: 'lire', id: 0 }, { type: 'ecrire', id: 1, texte: 'x' }, { type: 'cliquer', id: 2 }, { type: 'ouvrir', id: 3 }, { type: 'defiler' }];
  for (const url of ['https://www.linkedin.com/feed/', 'https://linkedin.com/in/x', 'https://fr.linkedin.com/jobs', 'pas une adresse']) {
    assert.deepEqual(E.filtrerActions(actions, el, url).map(a => a.type), ['lire', 'defiler'], url);
  }
  for (const url of ['https://evil-linkedin.com/', 'https://linkedin.com.pirate.io/', 'https://emploi.cm/']) {
    assert.deepEqual(E.filtrerActions(actions, el, url).map(a => a.type), ['lire', 'ecrire', 'cliquer', 'ouvrir', 'defiler'], url);
  }
  const boutons = ['Share', 'Partager', 'Repost', 'Republier', 'Connect', 'Se connecter', 'Follow', 'Suivre', 'Like', 'J’aime', 'Send', 'Envoyer', 'Submit', 'Valider', 'Sign in', 'S’identifier', 'Comment', 'Commenter', 'Message', '✓', '', '👍'];
  const els = boutons.map((texte, id) => ({ id, role: 'bouton', texte }));
  assert.deepEqual(E.filtrerActions(els.map(e => ({ type: 'cliquer', id: e.id })), els, 'https://emploi.cm/'), [], 'aucun de ces boutons n’est cliqué');
  // Même liste dans l'extension et sur le serveur.
  const agentJs = readFileSync(fileURLToPath(new URL('../extension/agent.js', import.meta.url)), 'utf8');
  assert.ok(agentJs.includes(`const DANGER = ${E.DANGER};`), 'DANGER identique des deux côtés');
  assert.match(agentJs, /SITES_PROTEGES = \['linkedin\.com'\]/);
});

test('Léo comprend « relance », « prospects », « jamais répondu » comme LinkedIn, sans casser le reste', () => {
  for (const p of ['relance tous ceux qui m’ont jamais répondu sur linkedin', 'relance mes prospects', 'qui je dois relancer ?', 'mes prospects'])
    assert.equal(comprendre(p).meilleure.id, 'linkedin', p);
  assert.equal(comprendre('mon pc rame').meilleure.id, 'sante');
  assert.equal(comprendre('trie mes mails').meilleure.id, 'mails');
  assert.equal(comprendre('range mes fichiers').meilleure.id, 'rangement');
});

test('« relance mon pc / le serveur / Léo » n’est pas une relance LinkedIn ; « relance Awa » oui', async () => {
  const { comprendre } = await import('../src/comprendre.mjs');
  for (const p of ['relance mon pc', 'relance le serveur', 'relance Léo']) assert.notEqual(comprendre(p).meilleure.id, 'linkedin', p);
  for (const p of ['relance Awa', 'relance mes prospects', 'qui dois-je relancer ?']) assert.equal(comprendre(p).meilleure.id, 'linkedin', p);
});
