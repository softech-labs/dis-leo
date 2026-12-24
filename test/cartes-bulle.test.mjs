// Séance 26 : la carte de Léo s'affiche dans la bulle du chat (côté moteur).
// carteBulle dans la réponse, carteResume dans l'historique, carteVisee (clic sur un bouton de bulle)
// et la discussion propre à la popup du navigateur. Cartes « profil » : leur oui ne touche ni au réseau ni aux fichiers.
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { mkdtempSync, mkdirSync, writeFileSync, readFileSync } from 'node:fs';
import { join } from 'node:path';
import { tmpdir } from 'node:os';

const TMP = mkdtempSync(join(tmpdir(), 'leo-bulle-'));
process.env.HOME = process.env.USERPROFILE = join(TMP, 'maison'); // « crée un projet » écrit dans ~/Documents
process.env.MANDAT_DIR = join(TMP, 'etat');
process.env.MANDAT_RESEAU = 'hors-ligne';
mkdirSync(process.env.MANDAT_DIR, { recursive: true });
const PROFIL = { nom: 'Awa Ndiaye', competences: ['React'] };
writeFileSync(join(process.env.MANDAT_DIR, 'config.json'), JSON.stringify({ profil: PROFIL }));

const { repondre } = await import('../src/discussion.mjs');
const store = await import('../src/store.mjs');
const S = await import('../src/sessions.mjs');
const C = await import('../src/conversation.mjs');
const M = await import('../src/moteur.mjs');

function preparer(liste) {
  store.ecrireJson('cartes.json', []);
  const cartes = store.ajouterCartes(liste);
  return { cartes, session: S.creer().id };
}
const profil = n => ({ module: 'profil', cle: 'p' + n + Math.random(), titre: `Profil : mise à jour ${n}`, resume: `Résumé ${n}`,
  details: [`Détail ${n}`, { cache: 'objet' }, 42], donnees: { avant: PROFIL, secret: 'ne-pas-montrer' } });
const statut = id => store.cartes().find(c => c.id === id).statut;
const dire = (session, m, extra = {}) => repondre(m, { session, ...extra });
const dernierLion = session => [...S.lireSession(session).messages].reverse().find(m => m.qui === 'lion');
const CHAMPS = ['id', 'titre', 'resume', 'details', 'module', 'nomModule', 'rang', 'total', 'cliquer', 'raison', 'expireDans'];
// Remplace l'action d'un module par une fausse qui note ce qu'elle aurait fait (rien de réel ne tourne).
async function avecFaux(noms, fn) {
  const avant = {}, faits = [];
  for (const n of noms) { avant[n] = M.MODULES[n]; M.MODULES[n] = { besoinReseau: false, preparer: async () => [], agir: async c => { faits.push(c.titre); return { message: 'ok' }; } }; }
  try { await fn(faits); } finally { Object.assign(M.MODULES, avant); }
}

test('carteBulle : présente et bien formée quand une carte est présentée, sans données internes', async () => {
  const { cartes, session } = preparer([profil(1), profil(2)]);
  const r = await dire(session, 'salut');
  const b = r.carteBulle;
  assert.ok(b, 'carteBulle manque');
  assert.deepEqual(Object.keys(b).sort(), [...CHAMPS].sort(), 'rien d’autre que les champs du contrat');
  assert.equal(b.id, cartes[0].id);
  assert.equal(b.titre, 'Profil : mise à jour 1');
  assert.equal(b.resume, 'Résumé 1');
  assert.deepEqual(b.details, ['Détail 1', '42'], 'des chaînes seulement, jamais un objet');
  assert.equal(b.module, 'profil');
  assert.equal(b.nomModule, 'profil');
  assert.equal(b.rang, 1);
  assert.equal(b.total, 2);
  assert.equal(b.cliquer, false);
  assert.equal(b.raison, null);
  assert.equal(b.expireDans, C.VALIDE_MS);
  const json = JSON.stringify(b);
  assert.doesNotMatch(json, /donnees|ne-pas-montrer|prix|resultat/);
  // L'historique ne garde qu'un petit résumé : titre et module.
  assert.deepEqual(dernierLion(session).carteResume, { titre: 'Profil : mise à jour 1', nomModule: 'profil' });
});

test('carteBulle : textes coupés (titre 120, résumé 220, 4 détails de 160) ; absente sans carte présentée et en sansCartes', async () => {
  const longue = { module: 'profil', cle: 'long' + Math.random(), titre: 't'.repeat(300), resume: 'r'.repeat(500), details: Array.from({ length: 9 }, () => 'd'.repeat(400)), donnees: {} };
  const { session } = preparer([longue]);
  const b = (await dire(session, 'montre la décision')).carteBulle;
  assert.ok(b.titre.length <= 120 && b.resume.length <= 220);
  assert.equal(b.details.length, 4);
  assert.ok(b.details.every(d => d.length <= 160));
  // Une réponse sans carte présentée : pas de bulle.
  const r = await dire(session, 'merci');
  assert.equal(r.carteBulle, undefined);
  // sansCartes : jamais de bulle.
  const { session: s2 } = preparer([profil(1)]);
  const r2 = await repondre('salut', { session: s2, sansCartes: true });
  assert.equal(r2.carteBulle, undefined);
  assert.equal(dernierLion(s2).carteResume, undefined);
  // bulleDe : null pour une carte inconnue ou déjà faite.
  assert.equal(C.bulleDe('inconnue'), null);
  assert.equal(C.bulleDe(null), null);
});

test('carteBulle : carte irréversible → cliquer, raison simple et options (sans données)', async () => {
  await avecFaux(['mails'], async faits => {
    const { cartes, session } = preparer([{ module: 'mails', cle: 'desabo' + Math.random(), titre: 'Te désabonner de Pubs', resume: 'Newsletter',
      donnees: { type: 'desabo', lien: 'https://exemple.test/desabo?jeton=abc' },
      options: [{ id: 'desabo', label: 'Me désabonner', aide: 'Envoie la demande', attention: true }, { id: 'a', label: 'A' }, { id: 'b', label: 'B' }, { id: 'c', label: 'C' }, { id: 'd', label: 'D' }] }]);
    const r = await dire(session, 'montre la décision');
    const b = r.carteBulle;
    assert.equal(b.cliquer, true);
    assert.equal(b.raison, 'c’est un désabonnement');
    assert.equal(b.options.length, 4);
    assert.deepEqual(b.options[0], { id: 'desabo', label: 'Me désabonner', attention: true, aide: 'Envoie la demande' });
    assert.equal(b.options[1].attention, false);
    assert.doesNotMatch(JSON.stringify(b), /jeton|exemple\.test|donnees/);
    // Le chat ne la valide jamais, même avec carteVisee juste.
    await dire(session, 'oui', { carteVisee: cartes[0].id });
    assert.equal(statut(cartes[0].id), 'attente');
    assert.deepEqual(faits, []);
  });
  // Une carte irréversible sans options : pas de champ options.
  await avecFaux(['applis'], async () => {
    const { session } = preparer([{ module: 'applis', cle: 'app' + Math.random(), titre: 'Désinstaller AppX', donnees: { nom: 'AppX' } }]);
    const b = (await dire(session, 'montre la décision')).carteBulle;
    assert.equal(b.cliquer, true);
    assert.equal(b.raison, 'c’est une désinstallation');
    assert.equal(b.options, undefined);
  });
});

test('carteVisee juste : le oui de la bulle est appliqué, la suivante arrive dans une nouvelle bulle', async () => {
  const { cartes, session } = preparer([profil(1), profil(2)]);
  await dire(session, 'salut');
  const r = await dire(session, 'Oui', { carteVisee: cartes[0].id });
  assert.equal(statut(cartes[0].id), 'fait');
  assert.equal(r.carteBulle.id, cartes[1].id);
  assert.equal(r.carteBulle.rang, 1);
  assert.equal(r.carteBulle.total, 1);
  const r2 = await dire(session, 'Plus tard', { carteVisee: cartes[1].id });
  assert.equal(statut(cartes[1].id), 'plus-tard');
  assert.equal(r2.carteBulle, undefined);
});

test('carteVisee d’une autre carte : rien n’est appliqué, la carte visée est remontrée', async () => {
  const { cartes, session } = preparer([profil(1), profil(2), profil(3)]);
  await dire(session, 'salut'); // présente la 1
  const r = await dire(session, 'oui', { carteVisee: cartes[1].id }); // clic sur une ancienne bulle de la 2
  assert.ok(cartes.every(c => statut(c.id) === 'attente'));
  assert.match(r.texte, /Cette carte n’est plus celle dont on parle/);
  assert.equal(r.carte, cartes[1].id);
  assert.equal(r.carteBulle.id, cartes[1].id);
  // Un rang ou « tout accepter » avec une autre carte visée : rien non plus.
  const r2 = await dire(session, 'oui pour la 1', { carteVisee: cartes[2].id });
  assert.ok(cartes.every(c => statut(c.id) === 'attente'));
  assert.equal(r2.carte, cartes[2].id);
  const r3 = await dire(session, 'tout accepter', { carteVisee: cartes[0].id });
  assert.ok(cartes.every(c => statut(c.id) === 'attente'));
  assert.equal(r3.carte, cartes[0].id);
  assert.equal(S.conversation(session).confirmerTout, undefined);
  // Maintenant c'est la 1 qui est présentée : son oui passe.
  await dire(session, 'oui', { carteVisee: cartes[0].id });
  assert.equal(statut(cartes[0].id), 'fait');
});

test('carteVisee juste mais carte présentée il y a 11 minutes : rien n’est appliqué', async () => {
  const { cartes, session } = preparer([profil(1), profil(2)]);
  await dire(session, 'salut');
  S.majConversation(session, { quand: Date.now() - 11 * 60e3 });
  const r = await dire(session, 'oui', { carteVisee: cartes[0].id });
  assert.equal(statut(cartes[0].id), 'attente');
  assert.match(r.texte, /Avant de décider/);
  assert.equal(r.carteBulle.id, cartes[0].id);
});

test('carteVisee d’une carte déjà faite ou inconnue : rien n’est fait', async () => {
  const { cartes, session } = preparer([profil(1), profil(2)]);
  await dire(session, 'salut');
  await dire(session, 'oui'); // la 1 est faite, la 2 présentée
  const r = await dire(session, 'non', { carteVisee: cartes[0].id });
  assert.match(r.texte, /Cette carte n’est plus en attente : je n’ai rien fait/);
  assert.equal(statut(cartes[0].id), 'fait');
  assert.equal(statut(cartes[1].id), 'attente');
  const r2 = await dire(session, 'oui', { carteVisee: 'carte-qui-n-existe-pas' });
  assert.match(r2.texte, /n’est plus en attente/);
  assert.equal(statut(cartes[1].id), 'attente');
  // Un id mal formé est ignoré : comportement d'avant (sans carteVisee).
  assert.equal(C.idCarte('../x'), undefined);
  assert.equal(C.idCarte('a'.repeat(65)), undefined);
  assert.equal(C.idCarte({ id: 'x' }), undefined);
  assert.equal(C.idCarte('abc-1_2'), 'abc-1_2');
});

test('« Montre la décision » avec carteVisee : présente la carte visée', async () => {
  const { cartes, session } = preparer([profil(1), profil(2), profil(3)]);
  await dire(session, 'salut');
  const r = await dire(session, 'Montre la décision', { carteVisee: cartes[2].id });
  assert.equal(r.carte, cartes[2].id);
  assert.match(r.texte, /Décision 3 sur 3/);
  assert.equal(r.carteBulle.id, cartes[2].id);
  assert.equal(S.conversation(session).carte, cartes[2].id);
  // Navigation avec carteVisee : carteVisee est ignoré, comportement habituel.
  const r2 = await dire(session, 'la précédente', { carteVisee: cartes[0].id });
  assert.equal(r2.carte, cartes[1].id);
  assert.ok(cartes.every(c => statut(c.id) === 'attente'));
});

test('sans carteVisee rien ne change : le oui tapé reste équivalent au bouton', async () => {
  const { cartes, session } = preparer([profil(1), profil(2)]);
  await dire(session, 'salut');
  const r = await dire(session, 'oui');
  assert.equal(statut(cartes[0].id), 'fait');
  assert.match(r.texte, /C’est fait : Profil : mise à jour 1/);
  assert.equal(r.carteBulle.id, cartes[1].id);
  // « Tout accepter » demande toujours sa confirmation (5 minutes) ; un clic de bulle ne la confirme pas.
  const { cartes: c2, session: s2 } = preparer([profil(1), profil(2)]);
  await dire(s2, 'salut');
  await dire(s2, 'tout accepter', { carteVisee: c2[0].id }); // depuis la bulle : la question seulement
  assert.ok(c2.every(c => statut(c.id) === 'attente'));
  assert.equal(dernierLion(s2).confirmerTout, 'profil');
  const rq = await dire(s2, 'oui', { carteVisee: c2[0].id }); // un clic sur l'ancienne bulle n'est pas la confirmation
  assert.ok(c2.every(c => statut(c.id) === 'attente'));
  // C'est bien la même carte : Léo ne dit pas « plus celle dont on parle », il laisse le « Tout accepter » de côté.
  assert.match(rq.texte, /J’ai laissé de côté le « Tout accepter »/);
  assert.doesNotMatch(rq.texte, /n’est plus celle dont on parle/);
  assert.equal(rq.carteBulle.id, c2[0].id);
  assert.ok(!S.conversation(s2).confirmerTout, 'la question « Tout accepter » est oubliée');
  // Remontrée, la carte se décide de nouveau par la bulle (et seulement elle).
  await dire(s2, 'non', { carteVisee: c2[0].id });
  assert.ok(!['attente', 'fait'].includes(statut(c2[0].id)));
  assert.equal(statut(c2[1].id), 'attente');
  // « Tout accepter » puis la vraie réponse à la question, en mots : là, tout est validé.
  const { cartes: c3, session: s3 } = preparer([profil(1), profil(2)]);
  await dire(s3, 'salut');
  await dire(s3, 'tout accepter');
  await dire(s3, 'Oui, tout accepter');
  assert.ok(c3.every(c => statut(c.id) === 'fait'));
});

test('extension : la popup a sa propre discussion, la discussion courante du tableau ne change pas', async () => {
  const { cartes, session } = preparer([profil(1), profil(2)]);
  await dire(session, 'salut'); // carte 1 présentée sur le tableau
  assert.equal(S.courante(), session);
  const r1 = await repondre('salut', { garderCourante: true });
  assert.ok(r1.session && r1.session !== session);
  assert.equal(S.courante(), session, 'le tableau garde sa discussion');
  const s = S.lireSession(r1.session);
  assert.equal(s.origine, 'navigateur');
  assert.match(s.titre, /^Navigateur · /);
  assert.equal(r1.carteBulle.id, cartes[0].id, 'la popup affiche aussi la carte');
  // Un oui de la popup sur la carte présentée DANS la popup s'applique.
  const r2 = await repondre('oui', { session: r1.session, carteVisee: cartes[0].id, garderCourante: true });
  assert.equal(statut(cartes[0].id), 'fait');
  assert.equal(r2.session, r1.session);
  assert.equal(S.courante(), session);
  // Une session inconnue ou celle du tableau : une nouvelle discussion « Navigateur · », jamais celle du tableau.
  const r3 = await repondre('bonjour', { session: 'inconnue-123', garderCourante: true });
  assert.notEqual(r3.session, session);
  assert.equal(S.lireSession(r3.session).origine, 'navigateur');
  assert.equal(S.courante(), session);
});

test('extension : un oui de la popup ne s’applique pas à une carte présentée sur le tableau', async () => {
  const { cartes, session } = preparer([profil(1), profil(2)]);
  await dire(session, 'salut'); // carte 1 présentée sur le tableau seulement
  const r = await repondre('oui', { carteVisee: cartes[0].id, garderCourante: true });
  assert.equal(statut(cartes[0].id), 'attente');
  assert.equal(r.carteBulle.id, cartes[0].id, 'la popup la présente d’abord');
  // Même en donnant l'id de la discussion du tableau : la popup en reçoit une autre, rien n'est appliqué.
  const r2 = await repondre('oui', { session, carteVisee: cartes[0].id, garderCourante: true });
  assert.notEqual(r2.session, session);
  assert.equal(statut(cartes[0].id), 'attente');
  assert.equal(S.courante(), session);
});

test('popup : « crée un projet » ouvre une discussion du navigateur, jamais celle du tableau', async () => {
  const { session } = preparer([profil(1)]);
  await dire(session, 'salut');
  const pop = (await repondre('bonjour', { garderCourante: true })).session;
  assert.equal(S.courante(), session);
  const r = await repondre('crée un projet Test popup', { session: pop, garderCourante: true });
  assert.match(r.texte, /Projet « Test popup » créé/);
  assert.equal(S.courante(), session, 'le tableau garde sa discussion');
  assert.ok(r.session && r.session !== pop && r.session !== session, 'la popup reçoit le nouvel id');
  const nv = S.lireSession(r.session);
  assert.equal(nv.origine, 'navigateur');
  assert.match(nv.titre, /^Navigateur · /);
  assert.equal(nv.projet, r.projet.id, 'la discussion est rangée dans le projet');
  assert.equal(nv.messages.at(-1).qui, 'lion', 'l’échange est écrit dans la nouvelle discussion');
  // La popup continue dans sa nouvelle discussion, le tableau ne bouge toujours pas.
  const r2 = await repondre('ouvre le projet Test popup', { session: r.session, garderCourante: true });
  assert.notEqual(r2.session, r.session);
  assert.equal(S.lireSession(r2.session).origine, 'navigateur');
  assert.equal(S.courante(), session);
  // Sans garderCourante (la page) : comme avant, la discussion du projet devient la courante.
  const r3 = await dire(session, 'crée un projet Test page');
  assert.equal(S.courante(), r3.session);
  assert.equal(S.lireSession(r3.session).origine, undefined);
});

test('popup : « nouvelle discussion » ne touche pas à la discussion du tableau', async () => {
  const { session } = preparer([profil(1)]);
  await dire(session, 'salut');
  const avant = S.liste().courante;
  // Le bouton « nouvelle discussion » de la popup : aucune session envoyée.
  const r = await repondre('nouvelle discussion', { garderCourante: true });
  assert.notEqual(r.session, session);
  assert.equal(S.lireSession(r.session).origine, 'navigateur');
  assert.equal(S.courante(), avant);
  // La même phrase tapée dans une discussion de popup existante : toujours la popup, jamais le tableau.
  const r2 = await repondre('nouvelle discussion', { session: r.session, garderCourante: true });
  assert.equal(S.lireSession(r2.session).origine, 'navigateur');
  assert.equal(S.courante(), session);
});

test('popup : un brouillon de mail fait depuis la popup est rangé dans la discussion de la popup', async () => {
  const A = await import('../src/artefacts.mjs');
  const { session } = preparer([profil(1)]);
  await dire(session, 'salut');
  const pop = (await repondre('bonjour', { garderCourante: true })).session;
  const r = await repondre('envoie un mail à awa@exemple.sn : Bonjour, je confirme notre rendez-vous de demain.', { session: pop, garderCourante: true });
  assert.ok(r.artefact?.id, 'un brouillon est ouvert');
  assert.equal(A.lire(r.artefact.id).session, pop, 'dans la discussion de la popup');
  assert.equal(r.session, pop);
  assert.equal(S.courante(), session);
  // La même demande depuis la page : rangée dans la discussion du tableau, comme avant.
  const r2 = await dire(session, 'envoie un mail à awa@exemple.sn : Bonjour, à demain.');
  assert.equal(A.lire(r2.artefact.id).session, session);
});

test('popup : la discussion en cours vaut pour toute la réponse, puis on revient au tableau', async () => {
  const { session } = preparer([profil(1)]);
  await dire(session, 'salut');
  const pop = (await repondre('bonjour', { garderCourante: true })).session;
  assert.equal(S.enCours(), session, 'hors réponse de popup : la courante du tableau');
  const vu = await S.avecDiscussion(pop, async () => { await new Promise(r => setTimeout(r, 5)); return [S.enCours(), S.horsTableau(), S.optionsNouvelle()]; });
  assert.deepEqual(vu, [pop, true, { activer: false, origine: 'navigateur' }]);
  assert.equal(S.enCours(), session);
  assert.equal(S.horsTableau(), false);
  assert.deepEqual(S.optionsNouvelle(), {});
});

test('serveur : /api/discuter passe carte ; /api/ext/discuter passe session et carte, sans sansCartes', () => {
  const src = readFileSync(new URL('../src/serveur.mjs', import.meta.url), 'utf8');
  // /api/discuter et /api/discuter/flux lisent leurs arguments avec argsDiscuter (une seule copie).
  const debutD = src.indexOf("u.pathname === '/api/discuter')");
  assert.match(src.slice(debutD, debutD + 300), /repondre\(\.\.\.argsDiscuter\(b\)\)/);
  assert.match(src.split('\n').find(l => l.includes('const argsDiscuter')), /carteVisee: idCarte\(b\?\.carte\)/);
  const debut = src.indexOf("u.pathname === '/api/ext/discuter'");
  const bloc = src.slice(debut, src.indexOf('\n        }', debut));
  assert.match(bloc, /\/\^\[\\w-\]\{1,20\}\$\/\.test\(b\.session\)/);
  assert.match(bloc, /carteVisee: idCarte\(b\.carte\)/);
  assert.match(bloc, /garderCourante: true/);
  assert.match(bloc, /slice\(0, 2000\)/);
  assert.doesNotMatch(bloc, /sansCartes/);
  assert.doesNotMatch(src, /\/api\/ext\/decider/);
});
