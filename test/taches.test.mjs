// Séance « Léo collègue », étape 1 : tâches planifiées dites dans le chat, page « Tâches » (planifiées, en cours, à valider).
// Dossier d'état jetable, aucun réseau.
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { mkdtempSync, mkdirSync, writeFileSync, readFileSync } from 'node:fs';
import { join } from 'node:path';
import { tmpdir } from 'node:os';

const TMP = mkdtempSync(join(tmpdir(), 'leo-taches-'));
process.env.DISLEO_DIR = join(TMP, 'etat');
process.env.MANDAT_RESEAU = 'hors-ligne';
mkdirSync(process.env.DISLEO_DIR, { recursive: true });
writeFileSync(join(process.env.DISLEO_DIR, 'config.json'), JSON.stringify({ ia: { fournisseur: 'aucune' } }));

const R = await import('../src/modules/routines.mjs');
const T = await import('../src/taches.mjs');
const Ro = await import('../src/routeur.mjs');
const D = await import('../src/discussion.mjs');
const store = await import('../src/store.mjs');
const travaux = await import('../src/travaux.mjs');

const vider = () => { store.ecrireJson('routines.json', []); store.ecrireJson('cartes.json', []); store.ecrireJson('rappels.json', []); };
const programmer = async (phrase, nom) => { const p = R.lirePhrase(phrase); await R.agir(R.proposer({ nom: nom || R.nomDe(p), ...p })); return R.liste().at(-1); };

test('prochaines() : les 3 prochaines fois, la semaine qui passe, et rien pour une routine en pause', () => {
  const lundi = { heure: '09:00', jours: [1], etapes: ['mails'], actif: true };
  // Mercredi 23 décembre 2026, 10 h (heure du PC) : le prochain lundi est le 28.
  const p = R.prochaines(lundi, 3, new Date(2026, 11, 23, 10, 0));
  assert.equal(p.length, 3);
  assert.deepEqual(p.map(x => new Date(x).getDate()), [28, 4, 11], 'lundi 28 déc., lundi 4 janv., lundi 11 janv.');
  assert.ok(p.every(x => new Date(x).getDay() === 1 && new Date(x).getHours() === 9));
  // Le lundi même, avant 9 h : c'est aujourd'hui ; après 9 h : la semaine suivante.
  assert.equal(new Date(R.prochaines(lundi, 1, new Date(2026, 11, 28, 8, 0))[0]).getDate(), 28);
  assert.equal(new Date(R.prochaines(lundi, 1, new Date(2026, 11, 28, 9, 0))[0]).getDate(), 4);
  // Tous les jours : 3 jours de suite.
  const tous = R.prochaines({ heure: '07:30', jours: [1, 2, 3, 4, 5, 6, 7], actif: true }, 3, new Date(2026, 11, 23, 8, 0));
  assert.deepEqual(tous.map(x => new Date(x).getDate()), [24, 25, 26]);
  assert.deepEqual(R.prochaines({ ...lundi, actif: false }, 3), [], 'en pause : aucune prochaine fois');
  assert.deepEqual(R.prochaines({ ...lundi, jours: [] }, 3), []);
  assert.deepEqual(R.prochaines(null), []);
  assert.equal(R.dateTexte(new Date(2026, 11, 28, 9, 0).toISOString()), 'lundi 28 décembre à 9 h');
  assert.equal(R.dateTexte(new Date(2026, 11, 29, 7, 30).toISOString()), 'mardi 29 décembre à 7 h 30');
});

test('nomDe() : un nom court tiré de la phrase', () => {
  assert.equal(R.nomDe(R.lirePhrase('chaque lundi à 9 h, trie mes mails')), 'Tri des mails du lundi');
  assert.equal(R.nomDe(R.lirePhrase('tous les vendredis à 18h vérifie la santé du PC')), 'Santé du PC du vendredi');
  assert.equal(R.nomDe(R.lirePhrase('chaque matin à 8h : mails, offres et linkedin')), 'Routine du matin');
  assert.equal(R.nomDe(R.lirePhrase('chaque soir à 19h : mails et santé')), 'Routine du soir');
});

test('basculer() et supprimerParId() : pause, reprise, suppression par id', async () => {
  vider();
  const r = await programmer('chaque lundi à 9 h, trie mes mails');
  assert.match(r.id, /^[a-z0-9]{1,24}$/);
  assert.equal(R.basculer(r.id, false).actif, false);
  assert.equal(R.liste()[0].actif, false);
  assert.equal(R.aFaire(new Date(2026, 11, 28, 10, 0)).length, 0, 'en pause : ne tourne pas');
  assert.equal(R.basculer(r.id, true).actif, true);
  assert.equal(R.aFaire(new Date(2026, 11, 28, 10, 0)).length, 1);
  assert.equal(R.basculer('inconnu', false), null);
  assert.equal(R.supprimerParId('inconnu'), false);
  assert.equal(R.supprimerParId(r.id), true);
  assert.equal(R.liste().length, 0);
});

test('plafond : une 21e routine est refusée avec un message clair', async () => {
  vider();
  for (let i = 0; i < R.MAX_ROUTINES; i++) await programmer('chaque lundi à 9 h, trie mes mails', `Routine ${i}`);
  assert.equal(R.liste().length, 20);
  const res = await R.agir(R.proposer({ nom: 'De trop', heure: '10:00', jours: [2], etapes: ['sante'] }));
  assert.equal(res.refuse, true);
  assert.match(res.message, /20 tâches planifiées/);
  assert.equal(R.liste().length, 20);
  // Remplacer EXACTEMENT la même routine (nom + heure + jours) reste possible, et le message dit « remplacée ».
  const remp = await R.agir(R.proposer({ nom: 'Routine 3', heure: '09:00', jours: [1], etapes: ['sante'] }));
  assert.ok(!remp.refuse); assert.match(remp.message, /remplacée/);
  assert.equal(R.liste().length, 20);
  // Même nom mais autre heure : c'est une nouvelle routine, donc refusée au plafond.
  assert.equal((await R.agir(R.proposer({ nom: 'Routine 3', heure: '10:00', jours: [2], etapes: ['sante'] }))).refuse, true);
  // Dans le chat : pas de carte, le message du plafond.
  const c = await D.repondre('tous les vendredis à 18h vérifie la santé du PC', { nouvelle: true });
  assert.match(c.texte, /maximum/);
  assert.match(c.texte, /dans la page Tâches/);
  assert.equal(store.cartes().filter(x => x.module === 'routines' && x.statut === 'attente').length, 0);
  vider();
});

test('taches.toutes() : forme et comptes (planifiées, en cours, à valider)', async () => {
  vider();
  const r = await programmer('chaque lundi à 9 h, trie mes mails');
  await programmer('tous les vendredis à 18h vérifie la santé du PC');
  R.basculer(R.liste()[1].id, false);
  // Un rappel répété programmé (module rappels).
  store.ecrireJson('rappels.json', [{ id: 'rp1', objet: 'Sortir les poubelles', quand: new Date(2030, 0, 7, 9, 0).toISOString(), etat: 'programme', jours: [1] },
    { id: 'rp2', objet: 'Vieux', quand: new Date(2020, 0, 1).toISOString(), etat: 'fait' }]);
  store.ajouterCartes([{ module: 'mails', cle: 'x1', titre: 'Archiver 3 mails', resume: 'Trois newsletters' }]);
  const tr = travaux.creer('Installer Ollama');
  const t = T.toutes(new Date(2026, 11, 23, 10, 0));
  assert.deepEqual(Object.keys(t).sort(), ['aValider', 'compte', 'enCours', 'planifiees']);
  assert.deepEqual(t.compte, { planifiees: 3, enCours: 1, aValider: 1 });
  const p = t.planifiees.find(x => x.id === r.id);
  assert.deepEqual(Object.keys(p).sort(), ['actif', 'derniere', 'description', 'etapes', 'etapesNoms', 'heure', 'id', 'jours', 'nom', 'prochaines', 'type']);
  assert.equal(p.type, 'routine'); assert.equal(p.nom, 'Tri des mails du lundi'); assert.equal(p.prochaines.length, 3);
  assert.match(p.description, /Tri des mails du lundi : lundi à 9 h\./, 'format lisible : « 9 h » au lieu de « 09h00 »');
  assert.deepEqual(p.etapes, ['mails']); assert.deepEqual(p.etapesNoms, ['Trier mes nouveaux mails']);
  const pause = t.planifiees.find(x => x.nom === 'Santé du PC du vendredi');
  assert.equal(pause.actif, false); assert.deepEqual(pause.prochaines, []);
  assert.equal(t.planifiees.at(-1), pause, 'les routines en pause viennent à la fin');
  const rap = t.planifiees.find(x => x.type === 'rappel');
  assert.equal(rap.nom, 'Sortir les poubelles'); assert.equal(rap.repete, true); assert.deepEqual(rap.etapesNoms, []); assert.equal(rap.heure, '09:00');
  assert.equal(new Date(rap.prochaines[0]).getFullYear(), 2030); assert.equal(rap.prochaines.length, 3);
  assert.deepEqual(t.enCours[0], { id: tr.id, titre: 'Installer Ollama', depuis: new Date(tr.debut).toISOString(), etape: 'Préparation…', pourcent: null });
  assert.deepEqual(t.aValider[0].titre, 'Archiver 3 mails'); assert.equal(t.aValider[0].module, 'mails'); assert.equal(t.aValider[0].resume, 'Trois newsletters');
  travaux.finir(tr, true, 'Installé');
  assert.equal(T.toutes().compte.enCours, 0, 'un travail fini n’est plus en cours');
  vider();
});

test('aiguillage : les 3 phrases donnent une carte de routine présentée dans le chat, avec les prochaines fois', async () => {
  vider();
  const phrases = { 'chaque lundi à 9 h, trie mes mails': ['Tri des mails du lundi', /lundi \d+ \S+ à 9 h/],
    'tous les vendredis à 18h vérifie la santé du PC': ['Santé du PC du vendredi', /vendredi \d+ \S+ à 18 h/],
    'programme le tri de mes mails chaque matin': ['Tri des mails du matin', /à 7 h 30/] };
  for (const [phrase, [nom, quand]] of Object.entries(phrases)) {
    assert.ok(Ro.estCommandeSure(phrase), `« ${phrase} » ne part pas au cerveau d’abord`);
    assert.ok(R.estDemandeRoutine(phrase), phrase);
    const r = await D.repondre(phrase, { nouvelle: true });
    assert.equal(r.presentee, true, phrase);
    assert.deepEqual(r.choix, ['Voir mes tâches']);
    assert.match(r.texte, /Prochaines fois : /);
    assert.match(r.texte, quand);
    assert.match(r.texte, /ne supprime, ne publie et ne paie rien/);
    assert.equal(r.carteBulle?.titre, `Programmer « ${nom} »`);
    const c = store.cartes().find(x => x.id === r.carte);
    assert.equal(c.module, 'routines'); assert.equal(c.donnees.routine.nom, nom);
  }
  assert.equal(R.liste().length, 0, 'rien de programmé sans le oui');
  // Redire la même phrase remontre la même carte (pas de doublon).
  const again = await D.repondre('chaque lundi à 9 h, trie mes mails', { nouvelle: true });
  assert.equal(again.presentee, true);
  assert.equal(store.cartes().filter(x => x.module === 'routines').length, 3);
  vider();
});

test('aiguillage : « rappelle-moi chaque lundi à 9h de… » reste un rappel ; une question n’est pas une routine', async () => {
  vider();
  const r = await D.repondre('rappelle-moi chaque lundi à 9h de sortir les poubelles', { nouvelle: true });
  assert.match(r.texte, /rappel/i);
  const cs = store.cartes();
  assert.equal(cs.length, 1); assert.equal(cs[0].module, 'rappels');
  assert.equal(R.estDemandeRoutine('rappelle-moi chaque lundi à 9h de sortir les poubelles'), false);
  assert.equal(R.estDemandeRoutine('combien de mails je reçois chaque jour ?'), false);
  assert.equal(R.estDemandeRoutine('tous les jours je mange des pommes'), false);
  vider();
});

test('« Montre mes tâches » et « quelles sont mes tâches planifiées » : un texte court et le bouton « Voir mes tâches »', async () => {
  vider();
  await programmer('chaque lundi à 9 h, trie mes mails');
  for (const p of ['Montre mes tâches', 'quelles sont mes tâches planifiées ?', 'Voir mes tâches']) {
    assert.ok(Ro.estCommandeSure(p), p);
    const r = await D.repondre(p, { nouvelle: true });
    assert.match(r.texte, /1 planifiée/, p);
    assert.match(r.texte, /Tri des mails du lundi : prochaine fois lundi/);
    assert.deepEqual(r.choix, ['Voir mes tâches']);
  }
  vider();
  assert.match(T.resumeTexte(), /aucune tâche/);
});

test('API : /api/taches exige le jeton ; pause, reprise et suppression (avec confirmation) d’une routine', async () => {
  vider();
  const r = await programmer('chaque lundi à 9 h, trie mes mails');
  const { demarrer } = await import('../src/serveur.mjs');
  const { srv, jeton, url } = await demarrer({ port: 0, routines: false });
  const appel = (chemin, o = {}) => fetch(url + chemin, { ...o, headers: { 'x-mandat': jeton, 'content-type': 'application/json', ...(o.headers || {}) } });
  try {
    assert.equal((await fetch(url + '/api/taches')).status, 403, 'sans jeton : refusé');
    const g = await appel('/api/taches');
    assert.equal(g.status, 200);
    const t = await g.json();
    assert.equal(t.compte.planifiees, 1); assert.equal(t.planifiees[0].id, r.id);
    assert.equal((await appel('/api/taches', { method: 'POST' })).status, 405);
    const p = await appel(`/api/taches/routine/${r.id}/pause`, { method: 'POST' });
    assert.equal(p.status, 200); const pj = await p.json();
    assert.equal(pj.ok, true); assert.equal(pj.planifiees[0].actif, false);
    assert.equal((await (await appel(`/api/taches/routine/${r.id}/reprendre`, { method: 'POST' })).json()).planifiees[0].actif, true);
    assert.equal((await appel(`/api/taches/routine/${r.id}/pause`)).status, 405, 'GET refusé');
    assert.equal((await appel('/api/taches/routine/inconnu1/pause', { method: 'POST' })).status, 404);
    // Id hors motif (point, chemin…) : jamais lu comme une routine.
    assert.equal((await appel('/api/taches/routine/..%2F..%2Fconfig/pause', { method: 'POST' })).status, 404);
    assert.equal((await appel('/api/taches/routine/ab.cd/supprimer', { method: 'POST' })).status, 404);
    // Suppression : refusée sans { confirme: true }.
    assert.equal((await appel(`/api/taches/routine/${r.id}/supprimer`, { method: 'POST', body: '{}' })).status, 400);
    assert.equal(R.liste().length, 1);
    const s = await appel(`/api/taches/routine/${r.id}/supprimer`, { method: 'POST', body: JSON.stringify({ confirme: true }) });
    assert.equal(s.status, 200); assert.equal((await s.json()).compte.planifiees, 0);
    assert.equal(R.liste().length, 0);
  } finally { await new Promise(ok => srv.close(ok)); }
});

// ---------- Corrections de l'étape 1 (sécurité, testeur, relecteur) ----------
const moteur = await import('../src/moteur.mjs');
const cartesRoutines = () => store.cartes().filter(x => x.module === 'routines');

test('correction 1 : le chat ne supprime jamais une routine directement (carte Oui / Non, jamais la 1re par défaut)', async () => {
  vider();
  await programmer('chaque lundi à 9 h, trie mes mails');
  // Une demande de création qui contient « supprime » va à la création, rien n'est effacé.
  const c = await D.repondre('en semaine trie mes mails et supprime les pubs', { nouvelle: true });
  assert.doesNotMatch(c.texte, /supprimée/);
  assert.equal(c.presentee, true); assert.ok(store.cartes().find(x => x.id === c.carte).donnees.routine);
  assert.equal(R.liste().length, 1);
  // Sans nom exact : la liste et la page Tâches, pas de carte, rien d'effacé (plus de repli sur la 1re routine).
  for (const p of ['supprime ma routine', 'arrête la routine du matin']) {
    const r = await D.repondre(p, { nouvelle: true });
    assert.match(r.texte, /Tu peux aussi la mettre en pause ou la supprimer dans la page Tâches/, p);
    assert.deepEqual(r.choix, ['Voir mes tâches']); assert.ok(!r.presentee);
    assert.equal(R.liste().length, 1, p);
  }
  // Nom cité exactement : une carte de suppression présentée ; rien n'est supprimé avant le oui.
  const s = await D.repondre('arrête ma routine Tri des mails du lundi', { nouvelle: true });
  assert.equal(s.presentee, true); assert.match(s.carteBulle?.titre, /Supprimer « Tri des mails du lundi » \?/);
  const carte = store.cartes().find(x => x.id === s.carte);
  assert.equal(carte.module, 'routines'); assert.equal(carte.donnees.supprimer.id, R.liste()[0].id);
  assert.equal(R.liste().length, 1, 'rien de supprimé sans le oui');
  // Redire la phrase remontre la même carte.
  assert.equal((await D.repondre('supprime ma routine « Tri des mails du lundi »', { nouvelle: true })).carte, s.carte);
  await moteur.decider(s.carte, 'non');
  assert.equal(R.liste().length, 1, 'non : la routine reste');
  const s2 = await D.repondre('supprime ma routine Tri des mails du lundi', { nouvelle: true });
  assert.notEqual(s2.carte, s.carte, 'après un non, on peut redemander');
  const fini = await moteur.decider(s2.carte, 'oui');
  assert.equal(fini.statut, 'fait'); assert.match(fini.resultat.message, /supprimée/);
  assert.equal(R.liste().length, 0);
  vider();
});

test('correction 2 : « lance » avec une fréquence programme ; sinon la routine citée, la seule, ou on demande laquelle', async () => {
  vider();
  const sansRapport = () => store.lireJson('rapports.json', []).length;
  store.ecrireJson('rapports.json', []);
  await programmer('chaque lundi à 9 h, trie mes mails');
  await programmer('tous les vendredis à 18h vérifie la santé du PC');
  for (const p of ['chaque soir lance le tri de mes mails', 'chaque vendredi à 18h lance le rangement']) {
    const r = await D.repondre(p, { nouvelle: true });
    assert.equal(r.presentee, true, p); assert.match(r.texte, /Voilà ce que je programmerai/, p);
  }
  assert.equal(sansRapport(), 0, 'rien lancé');
  assert.ok(!R.veutLancer('chaque soir lance le tri de mes mails'));
  const q = await D.repondre('lance ma routine', { nouvelle: true });
  assert.match(q.texte, /Laquelle/); assert.equal(q.choix.length, 2); assert.equal(sansRapport(), 0);
  const l = await D.repondre('lance ma routine Santé du PC du vendredi', { nouvelle: true });
  assert.match(l.texte, /Santé du PC du vendredi faite/); // hors ligne : le moteur prépare sans réseau
  assert.equal(R.liste().find(x => x.nom === 'Santé du PC du vendredi').derniere !== null, true);
  assert.equal(R.liste().find(x => x.nom === 'Tri des mails du lundi').derniere, null, 'pas la 1re routine');
  R.supprimerParId(R.liste().find(x => x.nom === 'Santé du PC du vendredi').id);
  assert.match((await D.repondre('lance ma routine maintenant', { nouvelle: true })).texte, /Tri des mails du lundi faite/, 'une seule : c’est elle');
  vider();
});

test('correction 3 : sans étape connue, pas d’étapes inventées ; le virement passe par le garde-fou « payer »', async () => {
  vider();
  assert.deepEqual(R.lirePhrase('chaque lundi à 9h, arrose les plantes').etapes, []);
  for (const p of ['chaque lundi à 9h, arrose les plantes', 'tous les lundis fais un virement de 50 euros à Paul']) {
    assert.equal(R.estDemandeRoutine(p), false, p);
    assert.equal(Ro.estCommandeSure(p), false, `« ${p} » repart au circuit normal (cerveau d’abord)`);
  }
  const a = await D.repondre('chaque lundi à 9h, arrose les plantes', { nouvelle: true });
  assert.match(a.texte, /Je ne sais pas encore faire « arrose les plantes » tout seul/);
  assert.match(a.texte, /rappelle-moi chaque lundi à 9h d’arroser les plantes/);
  assert.match(a.texte, /Ce que je sais préparer seul : Trier mes nouveaux mails, Chercher de nouvelles offres/);
  const v = await D.repondre('tous les lundis fais un virement de 50 euros à Paul', { nouvelle: true });
  assert.match(v.texte, /Je ne paie jamais à ta place/);
  assert.equal(cartesRoutines().length, 0, 'aucune carte de routine');
  // « propose-moi une routine » sans précision : la routine du matin par défaut, comme avant.
  const d = await D.repondre('propose-moi une routine', { nouvelle: true });
  assert.deepEqual(store.cartes().find(x => x.id === d.carte).donnees.routine.etapes, R.ETAPES_DEFAUT);
  vider();
});

test('correction 4 : une question avec « chaque jour » ne crée pas de carte', async () => {
  vider();
  for (const p of ['chaque jour combien de mails je reçois ?', 'Combien de mails chaque jour ?', 'chaque matin je trie mes mails ?']) {
    assert.equal(R.estDemandeRoutine(p), false, p);
    await D.repondre(p, { nouvelle: true });
    assert.equal(cartesRoutines().length, 0, p);
  }
  assert.equal(R.estDemandeRoutine('tu peux trier mes mails chaque matin à 8h ?'), true, 'une demande polie reste une demande');
  vider();
});

test('correction 5 : une heure impossible est redemandée, sans carte', async () => {
  vider();
  for (const p of ['chaque lundi à 27h trie mes mails', 'chaque lundi à 9h75 trie mes mails']) {
    assert.equal(R.lirePhrase(p).heure, null, p);
    const r = await D.repondre(p, { nouvelle: true });
    assert.equal(r.texte, 'À quelle heure ? Par exemple 9 h ou 18 h 30.', p); assert.ok(!r.carte);
  }
  assert.equal(cartesRoutines().length, 0);
  for (const h of ['27:00', '09:75', '24:00', '9:00']) assert.throws(() => R.proposer({ nom: 'x', heure: h, jours: [1], etapes: ['mails'] }), /heure/, h);
  assert.ok(R.proposer({ nom: 'x', heure: '23:59', jours: [1], etapes: ['mails'] }));
  vider();
});

test('correction 6 : même nom à une autre heure → l’heure est ajoutée au nom ; même nom + heure + jours → « remplacée »', async () => {
  vider();
  await programmer('chaque lundi à 9 h, trie mes mails');
  await programmer('chaque lundi à 18h30, trie mes mails');
  assert.deepEqual(R.liste().map(r => r.nom), ['Tri des mails du lundi', 'Tri des mails du lundi 18 h 30']);
  const res = await R.agir(R.proposer({ nom: 'Tri des mails du lundi', heure: '18:30', jours: [1], etapes: ['mails', 'sante'] }));
  assert.match(res.message, /remplacée/);
  assert.equal(R.liste().length, 2);
  assert.deepEqual(R.liste().find(r => r.nom === 'Tri des mails du lundi 18 h 30').etapes, ['mails', 'sante']);
  assert.doesNotMatch((await R.agir(R.proposer({ nom: 'Autre', heure: '08:00', jours: [2], etapes: ['mails'] }))).message, /remplac/);
  assert.equal(R.decrire(R.liste()[1]), 'Tri des mails du lundi 18 h 30 : lundi à 18 h 30. Trier mes nouveaux mails · Vérifier la santé du PC.');
  vider();
});

test('correction 7 : une routine déjà refusée ne dit pas « Dis oui sur la carte »', async () => {
  vider();
  const r = await D.repondre('chaque lundi à 9 h, trie mes mails', { nouvelle: true });
  await moteur.decider(r.carte, 'non');
  const again = await D.repondre('chaque lundi à 9 h, trie mes mails', { nouvelle: true });
  assert.equal(again.texte, 'Tu avais dit non à cette routine. Redis-la avec une autre heure ou d’autres jours si tu la veux.');
  assert.ok(!again.presentee); assert.doesNotMatch(again.texte, /Dis oui sur la carte/);
  vider();
});

test('correction 8 : au plafond, le chat accepte une routine qui remplace exactement la même', async () => {
  vider();
  for (let i = 0; i < R.MAX_ROUTINES - 1; i++) await programmer('chaque lundi à 9 h, trie mes mails', `Routine ${i}`);
  await programmer('tous les vendredis à 18h vérifie la santé du PC');
  assert.ok(R.plafondAtteint());
  const r = await D.repondre('tous les vendredis à 18h vérifie la santé du PC', { nouvelle: true });
  assert.equal(r.presentee, true); assert.match(r.texte, /remplacera ta routine du même nom/);
  assert.match((await D.repondre('tous les vendredis à 19h vérifie la santé du PC', { nouvelle: true })).texte, /maximum/);
  const fini = await moteur.decider(r.carte, 'oui');
  assert.equal(fini.statut, 'fait'); assert.equal(R.liste().length, R.MAX_ROUTINES);
  vider();
});

test('correction 9 : une seule regex « mes tâches », partagée par le routeur et taches.mjs', () => {
  // Le routeur lit RE_TACHES sans « Léo, » ni « stp » : même regex, la politesse en plus.
  assert.ok(Ro.AJOUTS.some(x => x.test('Léo, montre mes tâches stp')));
  assert.ok(!Ro.AJOUTS.some(x => x.test('stp')));
  const src = readFileSync(new URL('../src/routeur.mjs', import.meta.url), 'utf8');
  assert.doesNotMatch(src, /\(\?:mes\|tes\|les\|nos\) t\[âa\]ches/, 'plus de copie dans routeur.mjs');
});
