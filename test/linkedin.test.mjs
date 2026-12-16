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
  assert.ok(agentJs.includes(`const SITES_PROTEGES = [${E.SITES_PROTEGES.map(d => `'${d}'`).join(', ')}];`), 'SITES_PROTEGES identique des deux côtés');
  assert.ok(E.SITES_PROTEGES.includes('lnkd.in'), 'les liens raccourcis lnkd.in sont protégés');
  for (const url of ['https://lnkd.in/abc123', 'https://www.lnkd.in/x']) assert.deepEqual(E.filtrerActions(actions, el, url).map(a => a.type), ['lire', 'defiler'], url);
  assert.deepEqual(E.filtrerActions(actions, el, 'https://notlnkd.in/').map(a => a.type), ['lire', 'ecrire', 'cliquer', 'ouvrir', 'defiler']);
  // Un lien sauté n'est plus passé sous silence : l'extension le dit à l'utilisateur.
  assert.match(agentJs, /Je n’ouvre pas ce lien/);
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
  for (const p of ['relance mon pc', 'relance le serveur', 'relance Léo', 'relance chrome', 'relance whatsapp', 'relance la mise à jour', 'relance l’installation', 'relance mon téléphone',
    'relance mon portable', 'relance la box', 'relance le wifi', 'relance le routeur', 'relance la machine', 'relance firefox', 'relance vscode', 'relance l’imprimante', 'relance le jeu']) assert.notEqual(comprendre(p).meilleure.id, 'linkedin', p);
  for (const p of ['relance Awa', 'relance mes prospects', 'qui dois-je relancer ?', 'mes relances du jour', 'relance mon réseau']) assert.equal(comprendre(p).meilleure.id, 'linkedin', p);
});

// ---------- Revue de la séance 10 : cas limites corrigés ----------

test('« X m’a répondu » : nom entier, le plus long gagne, ambigu → question ; ni conditionnel, ni question, ni négation', async () => {
  rmSync(FICHIER, { force: true }); viderCartes();
  const muet = nom => L.majProspect({ nom, aRepondu: false, relancerApres: HIER });
  const coche = nom => L.prospects().find(p => p.nom === nom)?.aRepondu === true;
  for (const n of ['Ali', 'Alice', 'Jean', 'Jean Kamga', 'Awa Ndiaye', 'Mamadou N’Diaye', 'Léa']) muet(n);

  let r = await repondre('Alice m’a répondu sur LinkedIn');
  assert.match(r.texte, /C’est noté : Alice t’a répondu/); assert.equal(coche('Alice'), true); assert.equal(coche('Ali'), false, '« Ali » n’est pas dans « Alice »');

  r = await repondre('Jean Kamga m’a répondu sur LinkedIn');
  assert.match(r.texte, /Jean Kamga t’a répondu/); assert.equal(coche('Jean Kamga'), true); assert.equal(coche('Jean'), false, 'le nom le plus long gagne');

  for (const phrase of ['si Ali m’a répondu, prépare une relance', 'Ali m’a répondu sur LinkedIn ? non toujours rien', 'Ali m’a répondu sur linkedin ?',
    'est-ce que Ali m’a répondu sur linkedin', 'Ali ne m’a pas répondu sur linkedin', 'Ali m’a jamais répondu sur linkedin', 'Ali m’a répondu sur linkedin ? toujours rien']) {
    r = await repondre(phrase);
    assert.equal(coche('Ali'), false, phrase);
    assert.match(r.texte, /rien noté pour Ali|Je ne relance pas Ali/, phrase);
    assert.doesNotMatch(r.texte, /C’est noté/, phrase);
  }

  // Deux contacts différents dans la même phrase : Léo demande lequel, sans rien cocher.
  r = await repondre('Ali m’a répondu sur LinkedIn, Léa aussi');
  assert.match(r.texte, /Tu parles de qui : .*Ali.* ou .*Léa|Tu parles de qui : .*Léa.* ou .*Ali/); assert.match(r.texte, /rien noté/);
  assert.equal(coche('Ali'), false); assert.equal(coche('Léa'), false);
  assert.ok(r.choix.includes('Ali m’a répondu sur LinkedIn'));

  // Espaces multiples et casse : la même personne, pas une autre ni un doublon.
  r = await repondre('awa   NDIAYE m’a répondu sur linkedin');
  assert.match(r.texte, /C’est noté : Awa Ndiaye t’a répondu/); assert.equal(coche('Awa Ndiaye'), true);
  // Un « N’ » dans un nom n'est pas une négation.
  r = await repondre('Mamadou N’Diaye m’a répondu sur LinkedIn');
  assert.match(r.texte, /C’est noté : Mamadou N’Diaye/); assert.equal(coche('Mamadou N’Diaye'), true);
  // Nom inconnu : rien n'est coché, et Léo le dit.
  r = await repondre('Zoé Inconnue m’a répondu sur LinkedIn');
  assert.match(r.texte, /Je ne trouve pas ce nom.*rien noté/);
  assert.equal(L.prospects().filter(p => p.aRepondu).length, 4);
});

test('« relance Awa » en fin de phrase est reconnu ; « relance Ali » ne vise pas Alice', async () => {
  rmSync(FICHIER, { force: true }); viderCartes();
  L.majProspect({ nom: 'Awa Diallo', aRepondu: false });
  L.majProspect({ nom: 'Alice Mbarga', aRepondu: false });
  let r = await repondre('relance Awa');
  assert.match(r.texte, /Je ne relance pas Awa Diallo, même à ta demande/);
  assert.doesNotMatch(r.texte, /Je ne relance pas[^\n]*Alice Mbarga, même/);
  r = await repondre('relance Ali sur linkedin');
  assert.doesNotMatch(r.texte, /même à ta demande/, '« Ali » n’est pas « Alice »');
});

test('Email : une seule règle stricte, revérifiée après le oui ; l’adresse est montrée sur la carte', async () => {
  for (const e of ['a@b.co,c@d.co', 'a@b.co;c@d.co', 'a%40b@c.co', 'a@b.co#x', 'a@b.co?cc=x@y.z', 'a\u0000@b.co', 'a b@c.co', 'a@b', '@b.co', 'a@b.c'])
    assert.throws(() => L.nettoyerProspect({ nom: 'X', email: e }), /email invalide/i, JSON.stringify(e));
  assert.equal(L.nettoyerProspect({ nom: 'X', email: ' jean.k+pro@exemple-site.cm ' }).email, 'jean.k+pro@exemple-site.cm');

  rmSync(FICHIER, { force: true }); viderCartes();
  // Anciennes données : une adresse piégée déjà écrite dans le fichier.
  ecrireProspects([{ nom: 'Jean Kamga', aRepondu: true, relancerApres: HIER, canal: 'email', email: 'jean@exemple.com,espion@pirate.io' },
    { nom: 'Paul Martin', aRepondu: true, relancerApres: HIER, canal: 'email', email: 'paul+devis@exemple.com' }]);
  const lot = await L.preparer({ seulementRelances: true });
  const jean = lot.find(c => c.donnees.nom === 'Jean Kamga'), paul = lot.find(c => c.donnees.nom === 'Paul Martin');
  assert.equal(jean.donnees.email, null, 'adresse douteuse jamais reprise : on passe par LinkedIn');
  assert.doesNotMatch(JSON.stringify(jean), /pirate/);
  assert.match(paul.resume, /à l’adresse paul\+devis@exemple\.com/); assert.equal(paul.details[0], 'À : paul+devis@exemple.com');
  simuler({ ouvert: true, copie: true });
  try {
    // Carte ancienne qui porte encore l'adresse piégée : refus, rien d'ouvert.
    let r = await L.agir({ ...jean, donnees: { ...jean.donnees, email: 'jean@exemple.com,espion@pirate.io' } });
    assert.equal(r.refuse, true); assert.match(r.message, /^Je n’ai rien ouvert : l’adresse email de Jean Kamga n’est pas valide/); assert.equal(ouvertures.length, 0);
    r = await L.agir(paul);
    assert.equal(ouvertures.length, 1);
    const u = ouvertures[0].url;
    assert.ok(u.startsWith('mailto:paul%2Bdevis@exemple.com?subject='), u);
    assert.doesNotMatch(u.split('?')[0], /[,;#]/);
  } finally { remettre(); }
});

test('« Awa  Ndiaye » (double espace) : même comparaison partout, ni coche par l’outil MCP, ni doublon', async () => {
  rmSync(FICHIER, { force: true });
  // Fichier écrit à la main : la même personne deux fois, une fiche « a répondu » avec un double espace.
  ecrireProspects([{ nom: 'Awa  Ndiaye', aRepondu: true, relancerApres: HIER }, { nom: 'Awa Ndiaye', aRepondu: false, relancerApres: HIER }]);
  const avant = readFileSync(FICHIER, 'utf8');
  assert.match(await majOutil({ nom: 'Awa  Ndiaye', aRepondu: true }), /Refusé/);
  assert.match(await majOutil({ nom: 'awa ndiaye', aRepondu: true }), /Refusé/);
  assert.equal(readFileSync(FICHIER, 'utf8'), avant, 'rien n’a changé');
  assert.equal(L.memeNom('Awa  Ndiaye', ' awa ndiaye '), true);
  assert.equal(L.memeNom('', ''), false);
  // Pas de doublon créé, quelle que soit l'écriture.
  rmSync(FICHIER, { force: true });
  L.majProspect({ nom: 'Awa Ndiaye', aRepondu: false });
  L.majProspect({ nom: 'Awa  Ndiaye', contexte: 'salon' });
  L.majProspect({ nom: 'AWA NDIAYE', role: 'DG' });
  assert.equal(L.prospects().length, 1); assert.equal(L.prospects()[0].role, 'DG'); assert.equal(L.prospects()[0].aRepondu, false);
});

test('Doublons dans prospects.json : une seule fiche « jamais répondu » bloque tout ; jamais deux cartes identiques', async () => {
  rmSync(FICHIER, { force: true }); viderCartes();
  ecrireProspects([
    { nom: 'Awa Diallo', aRepondu: true, relancerApres: HIER }, { nom: 'awa diallo', aRepondu: false },
    { nom: 'Jean Kamga', aRepondu: true, relancerApres: HIER }, { nom: 'JEAN KAMGA', aRepondu: true, relancerApres: HIER },
    { nom: 'Sami Benali', statut: 'a-repondre', aRepondu: true }, { nom: 'sami benali', statut: 'a-repondre', aRepondu: true },
  ]);
  assert.deepEqual(L.aRelancer().map(p => p.nom), ['Jean Kamga']);
  const lot = await L.preparer({ seulementRelances: true });
  assert.ok(!lot.some(c => /awa/i.test(c.titre)), 'aucune carte pour Awa');
  assert.equal(lot.filter(c => c.donnees.type === 'relance').length, 1);
  assert.equal(lot.filter(c => c.donnees.type === 'ouvrir').length, 1);
  assert.equal(new Set(lot.map(c => c.cle)).size, lot.length);
  simuler({ ouvert: true, copie: true });
  try {
    const r = await L.agir({ cle: `linkedin:relance:Awa Diallo:${HIER}`, donnees: { type: 'relance', nom: 'Awa Diallo', texte: 'Bonjour', relancerApres: HIER } });
    assert.equal(r.refuse, true); assert.match(r.message, /jamais répondu/); assert.equal(ouvertures.length, 0);
  } finally { remettre(); }
});

test('Dates impossibles refusées (0000-00-00, 30 février) dans nettoyerProspect et aRelancer', async () => {
  for (const d of ['0000-00-00', '2026-02-30', '2026-13-01', '2025-02-29', '2026-04-31', '1850-01-01'])
    assert.throws(() => L.nettoyerProspect({ nom: 'X', relancerApres: d }), /Date invalide/, d);
  assert.equal(L.nettoyerProspect({ nom: 'X', relancerApres: '2028-02-29' }).relancerApres, '2028-02-29');
  rmSync(FICHIER, { force: true });
  ecrireProspects([{ nom: 'A', aRepondu: true, relancerApres: '0000-00-00' }, { nom: 'B', aRepondu: true, relancerApres: '2026-02-30' }, { nom: 'C', aRepondu: true, relancerApres: HIER }]);
  assert.deepEqual(L.aRelancer('2030-01-01').map(p => p.nom), ['C']);
});

test('urlLinkedin : ni port, ni identifiants, ni espace, ni redirection ; renvoie l’adresse propre', () => {
  assert.equal(L.urlLinkedin(' https://WWW.LinkedIn.com/in/awa '), 'https://www.linkedin.com/in/awa');
  assert.equal(L.urlLinkedin('https://fr.linkedin.com/in/awa'), 'https://fr.linkedin.com/in/awa');
  for (const u of ['https://www.linkedin.com:8443/in/x', 'https://user:pw@www.linkedin.com/in/x', 'https://user@www.linkedin.com/', 'https://www.linkedin.com/in/a b',
    'https://www.linkedin.com/in/a\u0000', 'https://www.linkedin.com/in/a\tb', 'https://www.linkedin.com/redir/redirect?url=https%3A%2F%2Fpirate.io', 'https://www.linkedin.com/safety/go?url=https://pirate.io',
    'https://www.linkedin.com/Redir/x', 'http://www.linkedin.com/in/x', 'https://linkedin.com.pirate.io/', 'https://evil-linkedin.com/', 'javascript:alert(1)', '', null])
    assert.equal(L.urlLinkedin(u), null, String(u));
  assert.equal(L.nettoyerProspect({ nom: 'X', url: ' https://www.linkedin.com/in/awa ' }).url, 'https://www.linkedin.com/in/awa');
  assert.throws(() => L.nettoyerProspect({ nom: 'X', url: 'https://www.linkedin.com/safety/go?url=https://pirate.io' }), /Adresse refusée/);
});

test('Chiffres inventés : seuls les nombres isolés comptent (« B2B », « Web3 », « 7j/7 » restent)', async () => {
  assert.deepEqual(L.chiffresInventes('Offre B2B et Web3, dispo 7j/7 #Dev2026'), []);
  assert.deepEqual(L.chiffresInventes('J’ai aidé 40 % de mes clients en 3 semaines'), ['40', '3']);
  const p = { nom: 'Jean Kamga', contexte: 'site B2B', prochaineAction: 'savoir si le devis convient' };
  try {
    L.systeme.rediger = async () => 'Bonjour Jean, votre projet B2B en Web3 avance-t-il ? Je suis joignable 7j/7.';
    assert.equal(await L.brouillonRelance(p), 'Bonjour Jean, votre projet B2B en Web3 avance-t-il ? Je suis joignable 7j/7.\nNadia', 'un « B2B » ne fait plus revenir au gabarit');
    L.systeme.rediger = async () => 'Pour une PME B2B, 250 000 FCFA suffisent, 7j/7.';
    const b = await L.brouillon();
    assert.match(b.texte, /PME B2B, \[à compléter\] FCFA suffisent, 7j\/7\./);
  } finally { remettre(); }
});

test('Relance refusée après le oui : la carte n’est pas « faite », message « Je n’ai rien ouvert », pas de leçon d’erreur', async () => {
  rmSync(FICHIER, { force: true }); viderCartes();
  const { lecons } = await import('../src/memoire.mjs');
  L.majProspect({ nom: 'Awa Diallo', aRepondu: false, relancerApres: HIER });
  const [c] = S.ajouterCartes([{ module: 'linkedin', cle: `linkedin:relance:Awa Diallo:${HIER}`, titre: 'Relancer Awa Diallo', donnees: { type: 'relance', nom: 'Awa Diallo', texte: 'Bonjour', relancerApres: HIER } }]);
  const nbLecons = lecons().length;
  simuler({ ouvert: true, copie: true });
  try {
    const r = await M.decider(c.id, 'oui');
    assert.equal(r.statut, 'echec'); assert.notEqual(r.statut, 'fait');
    assert.match(r.erreur, /^Je n’ai rien ouvert : Awa Diallo ne t’a jamais répondu/);
    assert.equal(r.resultat.refuse, true);
    assert.equal(ouvertures.length, 0);
    assert.equal(lecons().length, nbLecons, 'aucune leçon d’erreur bidon');
  } finally { remettre(); }
});

test('Tableau : la liste « sans Tout accepter » vient de moteur.PUBLICS', () => {
  const html = readFileSync(fileURLToPath(new URL('../public/tableau.html', import.meta.url)), 'utf8');
  assert.match(html, /n>1&&!PUBLICS\.includes\(m\)/);
  assert.ok(html.includes(`let PUBLICS=[${M.PUBLICS.map(x => `'${x}'`).join(',')}];`), 'le repli est identique à src/moteur.mjs PUBLICS');
  assert.match(html, /src\/moteur\.mjs PUBLICS/);
});
