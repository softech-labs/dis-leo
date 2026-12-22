// La conversation autour des cartes : « oui », « non », « plus tard », « la suivante »… comme à quelqu'un.
// Cartes du module « profil » : leur oui ne touche ni au réseau ni aux fichiers de l'utilisateur.
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { mkdtempSync, mkdirSync, writeFileSync } from 'node:fs';
import { join } from 'node:path';
import { tmpdir } from 'node:os';

const TMP = mkdtempSync(join(tmpdir(), 'leo-conv-'));
process.env.MANDAT_DIR = join(TMP, 'etat');
process.env.MANDAT_RESEAU = 'hors-ligne';
mkdirSync(process.env.MANDAT_DIR, { recursive: true });
const PROFIL = { nom: 'Awa Ndiaye', competences: ['React'] };
writeFileSync(join(process.env.MANDAT_DIR, 'config.json'), JSON.stringify({ profil: PROFIL }));

const { repondre } = await import('../src/discussion.mjs');
const store = await import('../src/store.mjs');
const S = await import('../src/sessions.mjs');
const C = await import('../src/conversation.mjs');

// Un tableau neuf et une discussion neuve pour chaque test.
function preparer(liste) {
  store.ecrireJson('cartes.json', []);
  const cartes = store.ajouterCartes(liste);
  return { cartes, session: S.creer().id };
}
const profil = n => ({ module: 'profil', cle: 'p' + n + Math.random(), titre: `Profil : mise à jour ${n}`, resume: `Résumé ${n}`, donnees: { avant: PROFIL } });
const statut = id => store.cartes().find(c => c.id === id).statut;
const dire = (session, m) => repondre(m, { session });

test('lireReponse : comprend les réponses courtes', () => {
  const cas = {
    'oui': ['decision', 'oui'], 'ok': ['decision', 'oui'], 'd’accord': ['decision', 'oui'], 'vas-y': ['decision', 'oui'], 'go': ['decision', 'oui'],
    'valide': ['decision', 'oui'], 'accepte': ['decision', 'oui'], 'fais-le': ['decision', 'oui'],
    'non': ['decision', 'non'], 'non merci': ['decision', 'non'], 'refuse': ['decision', 'non'], 'pas celle-là': ['decision', 'non'],
    'plus tard': ['decision', 'plus-tard'], 'après': ['decision', 'plus-tard'], 'pas maintenant': ['decision', 'plus-tard'],
    'tout accepter': ['tout'], 'accepte tout': ['tout'], 'oui, tout accepter': ['tout'],
  };
  for (const [phrase, [type, decision]] of Object.entries(cas)) {
    const r = C.lireReponse(phrase);
    assert.equal(r?.type, type, phrase);
    if (decision) assert.equal(r.decision, decision, phrase);
  }
  assert.deepEqual(C.lireReponse('je dis oui pour la première décision'), { type: 'decision', decision: 'oui', rang: 1 });
  assert.deepEqual(C.lireReponse('oui pour la 2'), { type: 'decision', decision: 'oui', rang: 2 });
  assert.deepEqual(C.lireReponse('Oui la deuxième'), { type: 'decision', decision: 'oui', rang: 2 });
  assert.deepEqual(C.lireReponse('la suivante'), { type: 'naviguer', vers: 'suivante' });
  assert.deepEqual(C.lireReponse('suivnate'), { type: 'naviguer', vers: 'suivante' });
  assert.deepEqual(C.lireReponse('la précédente'), { type: 'naviguer', vers: 'precedente' });
  assert.deepEqual(C.lireReponse('la première'), { type: 'naviguer', vers: 'rang', rang: 1 });
  assert.deepEqual(C.lireReponse('la 3e'), { type: 'naviguer', vers: 'rang', rang: 3 });
  assert.deepEqual(C.lireReponse('la 1ère'), { type: 'naviguer', vers: 'rang', rang: 1 });
  assert.deepEqual(C.lireReponse('montre-moi la première'), { type: 'montrer', rang: 1 });
  assert.deepEqual(C.lireReponse('montre la décision'), { type: 'montrer' });
  // Une autre demande, un remerciement ou un message long : ce n'est pas une réponse à une carte.
  for (const p of ['non, je t’ai déjà dit de ranger mes fichiers', 'oui et trie aussi mes mails', 'ok merci', 'merci', 'salut leo', '',
    'fais le truc la de toute a l’heure', 'oui oui oui oui oui oui oui oui oui oui oui oui oui', 'paie la facture eneo de 25000 fcfa']) {
    assert.equal(C.lireReponse(p), null, p);
  }
});

test('presenter : titre, rang, description courte et puces', () => {
  const { cartes } = preparer([profil(1), profil(2), profil(3)]);
  const p = C.presenter(cartes[0], 1, 3);
  assert.match(p.texte, /^Décision 1 sur 3 \(profil\) : Profil : mise à jour 1\nRésumé 1\nOui, non ou plus tard \?$/);
  assert.deepEqual(p.choix, ['Oui', 'Non', 'Plus tard', 'La suivante', 'Tout accepter (3)']);
  assert.ok(!C.presenter(cartes[2], 3, 3).choix.includes('La suivante'));
  const longue = C.presenter({ ...cartes[0], resume: 'x'.repeat(500) }, 1, 3);
  assert.ok(longue.texte.split('\n')[1].length <= 220);
  const pub = C.presenter({ module: 'linkedin', titre: 'Post LinkedIn', id: 'z' }, 1, 2);
  assert.ok(!pub.choix.includes('Oui'));
  assert.match(pub.texte, /tu la valides toi-même sur la carte/);
});

test('« salut » puis « je dis oui pour la première décision » : la carte est appliquée, pas de résumé répété', async () => {
  const { cartes, session } = preparer([profil(1), profil(2)]);
  const r1 = await dire(session, 'salut leo');
  assert.match(r1.texte, /2 décision/);
  assert.match(r1.texte, /Profil : mise à jour 1/);
  assert.equal(r1.carte, cartes[0].id);
  const r2 = await dire(session, 'je dis oui pour la première décision');
  assert.doesNotMatch(r2.texte, /Tu as \d+ décision/);
  assert.equal(statut(cartes[0].id), 'fait');
  assert.match(r2.texte, /C’est fait : Profil : mise à jour 1/);
  // Et la suivante est présentée.
  assert.match(r2.texte, /Profil : mise à jour 2/);
  assert.equal(r2.carte, cartes[1].id);
  assert.equal(S.conversation(session).carte, cartes[1].id);
});

test('« oui » sans carte montrée dans la discussion : rien n’est appliqué, la carte est présentée', async () => {
  const { cartes, session } = preparer([profil(1)]);
  const r = await dire(session, 'oui');
  assert.equal(statut(cartes[0].id), 'attente');
  assert.match(r.texte, /Profil : mise à jour 1/);
  assert.match(r.texte, /Oui, non ou plus tard/);
  // « oui pour la 1 » sans rien de montré avant : même prudence.
  const { cartes: c2, session: s2 } = preparer([profil(1)]);
  await dire(s2, 'oui pour la 1');
  assert.equal(statut(c2[0].id), 'attente');
});

test('carte qui demande son propre clic (réunion, LinkedIn) : « oui » ne l’applique pas', async () => {
  for (const module of ['reunion', 'linkedin']) {
    const { cartes, session } = preparer([{ module, cle: module + Math.random(), titre: `Carte ${module}`, resume: 'À valider soi-même', donnees: { type: 'question-agent' } }]);
    const r1 = await dire(session, 'montre la décision');
    assert.equal(r1.carte, cartes[0].id);
    const r2 = await dire(session, 'oui');
    assert.equal(statut(cartes[0].id), 'attente', module);
    assert.match(r2.texte, /clic/);
    await dire(session, 'non');
    assert.equal(statut(cartes[0].id), 'attente', module + ' (non)');
  }
});

test('« plus tard » puis « non » : statuts justes, la suivante est présentée', async () => {
  const { cartes, session } = preparer([profil(1), profil(2), profil(3)]);
  await dire(session, 'salut');
  const r1 = await dire(session, 'plus tard');
  assert.equal(statut(cartes[0].id), 'plus-tard');
  assert.match(r1.texte, /Profil : mise à jour 2/);
  const r2 = await dire(session, 'non');
  assert.equal(statut(cartes[1].id), 'non');
  assert.match(r2.texte, /Profil : mise à jour 3/);
  await dire(session, 'non merci');
  const r3 = await dire(session, 'oui');
  assert.equal(statut(cartes[2].id), 'non');
  assert.equal(statut(cartes[0].id), 'plus-tard'); // « oui » après « plus rien » ne touche pas à la carte mise de côté
  assert.doesNotMatch(r3.texte, /C’est fait/);
});

test('« la suivante », « la précédente », « la 2e » : Léo navigue sans boucler', async () => {
  const { cartes, session } = preparer([profil(1), profil(2), profil(3)]);
  await dire(session, 'salut');
  assert.equal((await dire(session, 'la suivante')).carte, cartes[1].id);
  assert.equal((await dire(session, 'suivante')).carte, cartes[2].id);
  const fin = await dire(session, 'la suivante');
  assert.match(fin.texte, /dernière/);
  assert.equal((await dire(session, 'la précédente')).carte, cartes[1].id);
  assert.equal((await dire(session, 'la première')).carte, cartes[0].id);
  assert.match((await dire(session, 'la précédente')).texte, /déjà la première/);
  const r = await dire(session, 'la 2e');
  assert.equal(r.carte, cartes[1].id);
  assert.match(r.texte, /Décision 2 sur 3/);
  // La navigation n'applique jamais rien.
  assert.ok(cartes.every(c => statut(c.id) === 'attente'));
  // Après navigation, « oui » vise la carte montrée.
  await dire(session, 'oui');
  assert.equal(statut(cartes[1].id), 'fait');
  assert.equal(statut(cartes[0].id), 'attente');
});

test('« tout accepter » : confirmation d’abord, « non » annule, « oui » valide avec un bilan honnête', async () => {
  const { cartes, session } = preparer([profil(1), profil(2), { module: 'linkedin', cle: 'li' + Math.random(), titre: 'Post', donnees: {} }]);
  await dire(session, 'salut');
  const r1 = await dire(session, 'tout accepter');
  assert.match(r1.texte, /Je valide les 2 carte/);
  assert.deepEqual(r1.choix, ['Oui, tout accepter', 'Non']);
  assert.ok(cartes.every(c => statut(c.id) === 'attente'));
  const r2 = await dire(session, 'non');
  assert.match(r2.texte, /je ne touche à rien/);
  assert.ok(cartes.every(c => statut(c.id) === 'attente'));
  // Une autre phrase efface aussi la confirmation.
  await dire(session, 'tout accepter');
  await dire(session, 'merci');
  assert.equal(S.conversation(session).confirmerTout, undefined);
  // Confirmation puis oui : seules les cartes profil passent, la carte LinkedIn attend son clic.
  await dire(session, 'accepte tout');
  const r3 = await dire(session, 'Oui, tout accepter');
  assert.match(r3.texte, /2 carte\(s\) « profil » : 2 faite\(s\)/);
  assert.equal(statut(cartes[0].id), 'fait');
  assert.equal(statut(cartes[1].id), 'fait');
  assert.equal(statut(cartes[2].id), 'attente');
});

test('une correction n’est pas une décision', async () => {
  const { cartes, session } = preparer([profil(1)]);
  await dire(session, 'salut');
  await dire(session, 'non, je t’ai déjà dit de ranger mes fichiers');
  assert.equal(statut(cartes[0].id), 'attente');
  // Et un « oui » qui répond à autre chose qu'une carte n'est pas appliqué à la carte d'avant.
  await dire(session, 'merci');
  await dire(session, 'oui');
  assert.equal(statut(cartes[0].id), 'attente');
});

test('rien n’attend : Léo le dit, sans retomber sur un faux sens', async () => {
  const { session } = preparer([]);
  const r = await dire(session, 'la suivante');
  assert.match(r.texte, /Rien ne t’attend/);
});

// ---------- Trous trouvés par le testeur, la sécurité et le relecteur ----------
const M = await import('../src/moteur.mjs');
const { readFileSync } = await import('node:fs');
const dernierLion = session => [...S.lireSession(session).messages].reverse().find(m => m.qui === 'lion');
// Remplace l'action d'un module par une fausse qui note ce qu'elle aurait fait (rien de réel ne tourne).
async function avecFaux(noms, fn) {
  const avant = {}, faits = [];
  for (const n of noms) { avant[n] = M.MODULES[n]; M.MODULES[n] = { besoinReseau: false, preparer: async () => [], agir: async c => { faits.push(c.titre); return { message: 'ok' }; } }; }
  try { await fn(faits); } finally { Object.assign(M.MODULES, avant); }
}

test('une carte seulement affichée par un autre parcours n’est pas « la carte dont on parle » : « ok » la présente, rien n’est appliqué', async () => {
  await avecFaux(['emploi'], async faits => {
    M.MODULES.emploi.preparer = async () => [{ cle: 'offre' + Math.random(), titre: 'Offre test', resume: 'Une offre' }];
    const { session } = preparer([]);
    const r1 = await dire(session, 'cherche des offres d’emploi');
    assert.ok(r1.carte, 'la carte reste dans la réponse pour l’interface');
    assert.ok(!r1.presentee);
    assert.equal(dernierLion(session).carte, undefined);
    assert.equal(S.conversation(session).carte, undefined);
    const r2 = await dire(session, 'ok');
    assert.deepEqual(faits, []);
    assert.equal(statut(r1.carte), 'attente');
    assert.match(r2.texte, /Avant de décider, voici la carte dont on parle/);
    assert.match(r2.texte, /Offre test/);
    // Maintenant présentée : le oui suivant s'applique.
    await dire(session, 'oui');
    assert.deepEqual(faits, ['Offre test']);
  });
});

test('expiration : la carte présentée vaut 10 minutes, le « tout accepter » 5 minutes et seulement juste après la question', async () => {
  // Carte présentée il y a 11 minutes : remontrée, pas appliquée.
  const { cartes, session } = preparer([profil(1), profil(2)]);
  await dire(session, 'salut');
  S.majConversation(session, { quand: Date.now() - 11 * 60e3 });
  const r = await dire(session, 'oui');
  assert.equal(statut(cartes[0].id), 'attente');
  assert.match(r.texte, /Avant de décider/);
  await dire(session, 'oui'); // présentée à nouveau, à l'instant : appliquée
  assert.equal(statut(cartes[0].id), 'fait');
  // Un rang sur une carte trop ancienne : présentée d'abord.
  S.majConversation(session, { quand: Date.now() - 11 * 60e3 });
  const r2 = await dire(session, 'oui pour la 1');
  assert.equal(statut(cartes[1].id), 'attente');
  assert.match(r2.texte, /Voici d’abord cette décision/);

  // « Tout accepter » trop ancien.
  const a = preparer([profil(1), profil(2)]);
  await dire(a.session, 'salut');
  await dire(a.session, 'tout accepter');
  assert.equal(dernierLion(a.session).confirmerTout, 'profil');
  S.majConversation(a.session, { confirmerQuand: Date.now() - 6 * 60e3 });
  await dire(a.session, 'oui');
  assert.ok(a.cartes.every(c => statut(c.id) === 'attente'));
  // « tout accepter » → « retiens ceci » → « oui » : rien n'est validé.
  const b = preparer([profil(1), profil(2)]);
  await dire(b.session, 'salut');
  await dire(b.session, 'tout accepter');
  await dire(b.session, 'retiens ceci');
  assert.equal(S.conversation(b.session).confirmerTout, undefined);
  await dire(b.session, 'oui');
  assert.ok(b.cartes.every(c => statut(c.id) === 'attente'));
  // Le dernier message de Léo n'est plus la question (guide, autre parcours…) : rien n'est validé.
  const c = preparer([profil(1), profil(2)]);
  await dire(c.session, 'salut');
  await dire(c.session, 'tout accepter');
  S.ajouter(c.session, 'lion', 'Fin du guide.');
  await C.traiter('oui', c.session);
  assert.ok(c.cartes.every(x => statut(x.id) === 'attente'));
});

test('un rang n’applique que la carte présentée ; une autre est présentée d’abord', async () => {
  const { cartes, session } = preparer([profil(1), profil(2), profil(3)]);
  await dire(session, 'salut'); // présente la 1
  const r = await dire(session, 'oui pour la 2');
  assert.ok(cartes.every(c => statut(c.id) === 'attente'));
  assert.match(r.texte, /Voici d’abord cette décision/);
  assert.equal(r.carte, cartes[1].id);
  await dire(session, 'oui pour la 2'); // maintenant c'est elle qui est présentée
  assert.equal(statut(cartes[1].id), 'fait');
  assert.equal(statut(cartes[0].id), 'attente');
  const r2 = await dire(session, 'la 15e');
  assert.match(r2.texte, /Il n’y a que 2 décision\(s\)/);
});

test('un rang sur la carte présentée exige, comme oui/non, que le dernier message de Léo soit cette carte', async () => {
  const { cartes, session } = preparer([profil(1), profil(2)]);
  await dire(session, 'salut'); // présente la 1
  S.ajouter(session, 'lion', 'Voici une réponse qui parle d’autre chose (une page web, par exemple).');
  const r = await C.traiter('oui pour la 1', session);
  assert.equal(statut(cartes[0].id), 'attente', 'rien n’est appliqué');
  assert.match(r.texte, /Voici d’abord cette décision/);
  assert.equal(r.carte, cartes[0].id);
});

test('lireReponse : lettres répétées, merci, attends, « oui la suivante », rangs jusqu’à 50', async () => {
  for (const p of ['ouiii', 'okkk', 'ouaiiis', 'ouii', 'oui merci']) assert.deepEqual(C.lireReponse(p), { type: 'decision', decision: 'oui' }, p);
  assert.deepEqual(C.lireReponse('nooon'), { type: 'decision', decision: 'non' });
  for (const p of ['ok merci', 'merci', 'attends', 'attends une seconde', 'non attends']) assert.equal(C.lireReponse(p), null, p);
  assert.deepEqual(C.lireReponse('oui la suivante'), { type: 'naviguer', vers: 'suivante' });
  assert.deepEqual(C.lireReponse('ok la suivante'), { type: 'naviguer', vers: 'suivante' });
  assert.deepEqual(C.lireReponse('la 15e'), { type: 'naviguer', vers: 'rang', rang: 15 });
  assert.deepEqual(C.lireReponse('oui pour la 50'), { type: 'decision', decision: 'oui', rang: 50 });
  assert.equal(C.lireReponse('la 51e'), null);
  // De bout en bout : « ouiii » valide la carte présentée (avant, il partait vers « annuler »).
  const { cartes, session } = preparer([profil(1), profil(2), profil(3)]);
  await dire(session, 'salut');
  await dire(session, 'ouiii');
  assert.equal(statut(cartes[0].id), 'fait');
  const r = await dire(session, 'la 15e');
  assert.match(r.texte, /Il n’y a que 2 décision\(s\)/);
  assert.ok([cartes[1], cartes[2]].every(c => statut(c.id) === 'attente'));
});

test('actions irréversibles (désinstallation, commande d’une IA, effacement) : jamais validées ni refusées par le chat', async () => {
  const IRREV = [
    { module: 'applis', titre: 'Désinstaller AppX', donnees: { nom: 'AppX' } },
    { module: 'sante', titre: 'Désinstaller Pubs', donnees: { type: 'desinstaller', nom: 'Pubs' } },
    { module: 'ia', titre: 'Commande demandée', donnees: { type: 'commande', commande: 'echo x', cwd: '.' } },
    { module: 'ia', titre: 'Écrire un fichier', donnees: { type: 'ecrire', fichier: 'x', contenu: 'y' } },
    { module: 'dev', titre: 'Effacer node_modules', donnees: { type: 'node_modules', projet: '.' } },
  ];
  await avecFaux(['applis', 'sante', 'ia', 'dev'], async faits => {
    for (const carte of IRREV) {
      const { cartes, session } = preparer([{ ...carte, cle: carte.titre + Math.random() }]);
      assert.ok(C.irreversible(cartes[0]) && C.aCliquer(cartes[0]), carte.titre);
      assert.ok(!M.aPart(cartes[0]), 'le tableau garde ses règles (ce choix revient à l’humain)');
      const p = C.presenter(cartes[0], 1, 1);
      assert.ok(!p.choix.includes('Oui'), carte.titre);
      assert.match(p.texte, /tu la valides toi-même sur la carte/);
      await dire(session, 'montre la décision');
      const r = await dire(session, 'oui');
      assert.match(r.texte, /propre clic/);
      await dire(session, 'non');
      assert.equal(statut(cartes[0].id), 'attente', carte.titre);
      await dire(session, 'plus tard');
      assert.equal(statut(cartes[0].id), 'plus-tard', carte.titre + ' (plus tard permis)');
    }
    assert.deepEqual(faits, []);
    // « Tout accepter » du chat : les cartes ordinaires une par une, jamais la désinstallation.
    const { cartes, session } = preparer([
      { module: 'sante', cle: 'd' + Math.random(), titre: 'Désinstaller Pubs', donnees: { type: 'desinstaller', nom: 'Pubs' } },
      { module: 'sante', cle: 'm1' + Math.random(), titre: 'Mise à jour 1', donnees: { type: 'maj-defender' } },
      { module: 'sante', cle: 'm2' + Math.random(), titre: 'Mise à jour 2', donnees: { type: 'maj-defender' } },
    ]);
    await dire(session, 'la 2e');
    const q = await dire(session, 'tout accepter');
    assert.match(q.texte, /Je valide les 2 carte\(s\) « santé » restantes \(sauf 1 qui demandent ton clic\)/);
    const r = await dire(session, 'oui');
    assert.match(r.texte, /J’ai traité 2 carte/);
    assert.deepEqual(faits.sort(), ['Mise à jour 1', 'Mise à jour 2']);
    assert.equal(statut(cartes[0].id), 'attente');
  });
});

test('extension du navigateur : sans cartes, un « oui » n’applique rien ; les pages n’ont droit qu’à deux chemins', async () => {
  const { cartes, session } = preparer([profil(1)]);
  await dire(session, 'salut'); // carte présentée sur le bureau
  const r = await repondre('oui', { session, sansCartes: true });
  assert.equal(statut(cartes[0].id), 'attente');
  assert.doesNotMatch(r.texte || '', /C’est fait/);
  assert.equal(dernierLion(session).carte, undefined);
  // fond.js : seuls les chemins utilisés par agent.js passent (la popup parle à Léo directement).
  const lire = f => readFileSync(new URL('../extension/' + f, import.meta.url), 'utf8');
  const permis = JSON.parse(/CHEMINS_PERMIS = (\[[^\]]*\])/.exec(lire('fond.js'))[1].replace(/'/g, '"'));
  assert.deepEqual(permis.sort(), ['/api/ext/agent', '/api/ext/suite']);
  const utilises = [...lire('agent.js').matchAll(/parler\('([^']+)'/g)].map(m => m[1]);
  assert.ok(utilises.length && utilises.every(u => permis.includes(u)), 'agent.js ne doit pas être cassé');
  assert.doesNotMatch(lire('popup.js'), /sendMessage\(\{\s*leo/);
});
