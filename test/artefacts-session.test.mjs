// Séance « Léo collègue », étape 3 : les fichiers (artefacts) de chaque discussion, comme sur Claude, voire mieux.
// Dossier d'état jetable, aucun réseau.
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { mkdtempSync, mkdirSync, writeFileSync, readFileSync, existsSync, utimesSync } from 'node:fs';
import { join } from 'node:path';
import { tmpdir } from 'node:os';

const TMP = mkdtempSync(join(tmpdir(), 'leo-artefacts-session-'));
process.env.HOME = process.env.USERPROFILE = join(TMP, 'maison');
process.env.DISLEO_DIR = join(TMP, 'etat');
process.env.MANDAT_RESEAU = 'hors-ligne';
mkdirSync(process.env.DISLEO_DIR, { recursive: true });
writeFileSync(join(process.env.DISLEO_DIR, 'config.json'), JSON.stringify({ ia: { fournisseur: 'aucune' } }));

const A = await import('../src/artefacts.mjs');
const S = await import('../src/sessions.mjs');
const Pj = await import('../src/projets.mjs');
const Ro = await import('../src/routeur.mjs');
const D = await import('../src/discussion.mjs');
const { router } = await import('../src/api-parametres.mjs');
const rep = () => join(process.env.DISLEO_DIR, 'artefacts');

// Appelle une route comme le serveur (le jeton x-mandat est vérifié avant, dans serveur.mjs).
async function appel(method, chemin, corpsJson = {}) {
  let sortie = null;
  const brut = (code, entetes, texte) => { sortie = { code, entetes, texte }; return true; };
  const r = await router({ method }, new URL('http://x/api/' + chemin), (code, data) => { sortie = { code, data }; return true; }, async () => corpsJson, brut);
  return r === false ? { code: 404 } : sortie;
}

test('Une version note sa discussion ; l’artefact garde ses discussions et sa date de modification', () => {
  const s1 = S.creer({ activer: false }).id, s2 = S.creer({ activer: false }).id;
  const a = A.creer({ contenu: '# Plan du site\nÉtape 1', session: s1 });
  const avant = A.lire(a.id);
  assert.deepEqual(avant.sessions, [s1]);
  assert.equal(avant.versions[0].session, s1);
  const r = A.nouvelleVersion(a.id, '# Plan du site\nÉtape 1 et 2', 'ajoute l’étape 2', s2);
  const x = A.lire(a.id);
  assert.equal(x.versions[1].session, s2);
  assert.deepEqual(x.sessions, [s1, s2]);
  assert.ok(x.modifie >= avant.modifie);
  assert.ok(!JSON.stringify(r).includes(s1) && !JSON.stringify(r).includes(s2), 'le résumé ne donne aucun identifiant de discussion');
  for (const k of ['cree', 'modifie', 'epingle', 'categorie']) assert.ok(k in r, k);
  for (const k of ['sessions', 'taille']) assert.ok(!(k in r), `champ inutile : ${k}`);
  // Par défaut, la discussion en cours.
  S.activer(s1); A.nouvelleVersion(a.id, '# Plan du site\nv3');
  assert.equal(A.lire(a.id).versions[2].session, s1);
});

test('Liste par discussion : créé ou modifié ici, rien d’une autre discussion', () => {
  const ici = S.creer({ activer: false }).id, ailleurs = S.creer({ activer: false }).id;
  const cree = A.creer({ contenu: '# Rapport ici\nBonjour', session: ici });
  const modifie = A.creer({ contenu: '# Note ailleurs\nSecret de l’autre discussion', session: ailleurs });
  A.nouvelleVersion(modifie.id, '# Note ailleurs\nRelu ici', 'relis', ici);
  const autre = A.creer({ contenu: '# Seulement ailleurs\nPrivé', session: ailleurs });
  const l = A.liste({ session: ici });
  assert.deepEqual(l.map(x => x.id).sort(), [cree.id, modifie.id].sort());
  assert.equal(l.find(x => x.id === cree.id).lien, 'cree');
  assert.equal(l.find(x => x.id === modifie.id).lien, 'modifie');
  assert.ok(!l.some(x => x.id === autre.id));
  assert.ok(!JSON.stringify(l).includes(ailleurs), 'aucun identifiant d’une autre discussion');
  assert.throws(() => A.liste({ session: '../x' }), /Discussion inconnue/);
});

test('Recherche sans accents ni majuscules, dans le titre et le contenu', () => {
  const s = S.creer({ activer: false }).id;
  const a = A.creer({ contenu: '# Écriture du résumé\nLe café de Douala', session: s });
  assert.ok(A.liste({ session: s, q: 'ecriture' }).some(x => x.id === a.id));
  assert.ok(A.liste({ session: s, q: 'CAFE douala' }).some(x => x.id === a.id));
  assert.equal(A.liste({ session: s, q: 'yaoundé' }).length, 0);
});

test('Renommer : titre nettoyé, gardé à la version suivante', () => {
  const a = A.creer({ contenu: '# Premier titre\nx', session: null });
  const r = A.renommer(a.id, '  Mon  **plan**\nfinal  ');
  assert.equal(r.titre, 'Mon plan final');
  A.nouvelleVersion(a.id, '# Un autre titre du cerveau\ny', 'reprends', null);
  assert.equal(A.lire(a.id).titre, 'Mon plan final');
  assert.throws(() => A.renommer(a.id, '   '), /Donne un titre/);
  assert.throws(() => A.renommer(a.id, 'x'.repeat(81)), /80 caractères/);
  // Sans titre choisi, la version suivante reprend le titre du document (comme avant).
  const b = A.creer({ contenu: '# Ancien\nx' });
  A.nouvelleVersion(b.id, '# Nouveau\nx', '', null);
  assert.equal(A.lire(b.id).titre, 'Nouveau');
});

test('Supprimer → corbeille → restaurer ; rien n’est effacé tout de suite', () => {
  const s = S.creer({ activer: false }).id;
  const a = A.creer({ contenu: '# À jeter\nx', session: s });
  A.supprimer(a.id);
  assert.ok(!existsSync(join(rep(), a.id + '.json')));
  assert.ok(existsSync(join(rep(), 'corbeille', a.id + '.json')));
  assert.throws(() => A.lire(a.id), /introuvable/);
  assert.ok(!A.liste({ session: s }).some(x => x.id === a.id));
  assert.ok(A.corbeille().some(x => x.id === a.id && x.supprime));
  A.restaurer(a.id);
  assert.equal(A.lire(a.id).titre, 'À jeter');
  assert.ok(!('supprime' in A.lire(a.id)));
  assert.ok(A.liste({ session: s }).some(x => x.id === a.id));
  assert.throws(() => A.restaurer(a.id), /pas dans la corbeille/);
});

test('Corbeille : purge après 30 jours seulement, et seulement ses propres fichiers', () => {
  const vieux = A.creer({ contenu: '# Vieux\nx' }), recent = A.creer({ contenu: '# Récent\nx' });
  A.supprimer(vieux.id); A.supprimer(recent.id);
  const p = join(rep(), 'corbeille', vieux.id + '.json');
  const x = JSON.parse(readFileSync(p, 'utf8')); x.supprime = new Date(Date.now() - 31 * 864e5).toISOString(); writeFileSync(p, JSON.stringify(x));
  const intrus = join(rep(), 'corbeille', 'note.txt'); writeFileSync(intrus, 'à garder');
  const ancienne = new Date(Date.now() - 60 * 864e5); utimesSync(intrus, ancienne, ancienne);
  A.liste({ q: 'vieux' });
  assert.ok(existsSync(p), 'la liste ne purge plus : elle reste une simple lecture');
  const vue = A.corbeille(); // la corbeille purge d'abord, puis montre ce qui reste
  assert.ok(!existsSync(p), 'plus de 30 jours : retiré');
  assert.ok(!vue.some(x => x.id === vieux.id));
  assert.ok(existsSync(join(rep(), 'corbeille', recent.id + '.json')), 'récent : gardé');
  assert.ok(existsSync(intrus), 'un autre fichier n’est jamais touché');
  assert.equal(A.purger(Date.now() + 31 * 864e5), 1);
});

test('Épinglés en tête, puis le plus récemment modifié', async () => {
  const s = S.creer({ activer: false }).id;
  const a = A.creer({ contenu: '# A\nx', session: s });
  await new Promise(r => setTimeout(r, 5));
  const b = A.creer({ contenu: '# B\nx', session: s });
  assert.deepEqual(A.liste({ session: s }).map(x => x.id), [b.id, a.id]);
  A.epingler(a.id, true);
  assert.deepEqual(A.liste({ session: s }).map(x => x.id), [a.id, b.id]);
  assert.equal(A.liste({ session: s })[0].epingle, true);
});

test('Projet : un projet inexistant est refusé ; un vrai projet est accepté', () => {
  const a = A.creer({ contenu: '# Devis\nx' });
  assert.throws(() => A.mettreDansProjet(a.id, 'nexistepas'), /Projet introuvable/);
  const p = Pj.creer({ nom: 'Client Douala', type: 'client' });
  assert.equal(A.mettreDansProjet(a.id, p.id).projet, p.id);
  assert.equal(A.mettreDansProjet(a.id, null).projet, null);
});

test('Catégories : document, page, animation, tableau, code', () => {
  assert.equal(A.creer({ contenu: '# Note\nUn texte simple.' }).categorie, 'document');
  assert.equal(A.creer({ contenu: '<!doctype html><title>P</title>' }).categorie, 'page');
  assert.equal(A.creer({ contenu: '<!doctype html><title>Anim</title>', meta: { scenes: [{ titre: 'Un' }] } }).categorie, 'animation');
  assert.equal(A.creer({ contenu: '# Budget\n| Poste | Prix |\n|---|---|\n| Site | 100 |\n| Logo | 50 |' }).categorie, 'tableau');
  assert.equal(A.creer({ contenu: '# Script\n```js\nconst a = 1;\nconsole.log(a);\nfunction f() { return a + 1; }\n```' }).categorie, 'code');
});

test('Routes : liste, renommer, épingler, projet, supprimer (avec confirmation), restaurer', async () => {
  const s = S.creer({ activer: false }).id;
  const a = A.creer({ contenu: '# Route\nx', session: s });
  let r = await appel('GET', `artefacts?session=${s}&q=route`);
  assert.equal(r.code, 200); assert.equal(r.data.compte, 1); assert.equal(r.data.fichiers[0].lien, 'cree');
  assert.equal((await appel('GET', 'artefacts?session=../../x')).code, 400);
  assert.equal((await appel('GET', 'artefacts?session=../../x')).data.erreur, 'Discussion inconnue.');
  r = await appel('POST', `artefacts/${a.id}/renommer`, { titre: 'Nouveau nom' }); assert.equal(r.data.titre, 'Nouveau nom');
  r = await appel('POST', `artefacts/${a.id}/epingler`, { epingle: true }); assert.equal(r.data.epingle, true);
  r = await appel('POST', `artefacts/${a.id}/projet`, { projet: 'inconnu1' }); assert.equal(r.code, 400); assert.equal(r.data.erreur, 'Projet introuvable.');
  r = await appel('POST', `artefacts/${a.id}/supprimer`, {}); assert.equal(r.code, 400);
  assert.ok(A.lire(a.id), 'sans confirme, rien ne bouge');
  r = await appel('POST', `artefacts/${a.id}/supprimer`, { confirme: true }); assert.equal(r.code, 200);
  r = await appel('GET', 'artefacts/corbeille'); assert.ok(r.data.fichiers.some(x => x.id === a.id));
  r = await appel('POST', `artefacts/${a.id}/restaurer`); assert.equal(r.code, 200); assert.equal(r.data.titre, 'Nouveau nom');
  r = await appel('POST', 'artefacts/..%2F..%2Fx/renommer', { titre: 'x' }); assert.equal(r.code, 400); assert.equal(r.data.erreur, 'Artefact inconnu.');
  r = await appel('GET', 'artefacts/abcdef123456/telecharger'); assert.equal(r.code, 400); assert.equal(r.data.erreur, 'Artefact introuvable.');
});

test('Téléchargement : pièce jointe, nom encodé, HTML jamais rendu, nosniff', async () => {
  const md = A.creer({ contenu: '# Résumé été\nv1' }); A.nouvelleVersion(md.id, '# Résumé été\nv2', '', null);
  let r = await appel('GET', `artefacts/${md.id}/telecharger?version=1`);
  assert.equal(r.code, 200); assert.equal(r.texte, '# Résumé été\nv1');
  assert.match(r.entetes['Content-Type'], /^text\/markdown/);
  // filename en lettres simples pour les vieux logiciels, filename* avec le vrai titre et ses accents.
  assert.equal(r.entetes['Content-Disposition'], "attachment; filename=\"Resume-ete.md\"; filename*=UTF-8''R%C3%A9sum%C3%A9%20%C3%A9t%C3%A9.md");
  assert.equal(decodeURIComponent(/filename\*=UTF-8''(.+)$/.exec(r.entetes['Content-Disposition'])[1]), 'Résumé été.md');
  const bizarre = A.creer({ contenu: '# Devis : client/2026 "final"\nx' });
  const cd = (await appel('GET', `artefacts/${bizarre.id}/telecharger`)).entetes['Content-Disposition'];
  assert.equal(decodeURIComponent(/filename\*=UTF-8''(.+)$/.exec(cd)[1]), 'Devis client 2026 final.md', 'aucun signe interdit dans un nom de fichier');
  assert.match(cd, /^attachment; filename="[\x20-\x7e]+";/);
  assert.equal(r.entetes['X-Content-Type-Options'], 'nosniff');
  assert.equal((await appel('GET', `artefacts/${md.id}/telecharger`)).texte, '# Résumé été\nv2');
  assert.equal((await appel('GET', `artefacts/${md.id}/telecharger?version=9`)).code, 400);
  assert.equal((await appel('GET', `artefacts/${md.id}/telecharger?version=abc`)).code, 400);
  const page = A.creer({ contenu: '<!doctype html><title>Page</title><script>alert(1)</script>' });
  r = await appel('GET', `artefacts/${page.id}/telecharger`);
  assert.match(r.entetes['Content-Type'], /^text\/plain/);
  assert.match(r.entetes['Content-Disposition'], /^attachment;/);
});

test('Dans le chat : « montre les fichiers de cette discussion » liste les fichiers ici seulement', async () => {
  for (const p of ['montre les fichiers de cette discussion', 'quels documents on a faits ici ?', 'Voir les fichiers', 'Léo, montre-moi les documents de cette conversation'])
    assert.ok(Ro.estCommandeSure(p), p);
  assert.ok(!A.RE_FICHIERS_DISCUSSION.test('où est la tour Eiffel ?'));
  assert.ok(Ro.BOUTONS.includes('Voir les fichiers'));
  const vide = await D.repondre('montre les fichiers de cette discussion', { nouvelle: true });
  assert.match(vide.texte, /Aucun fichier dans cette discussion/);
  const s = vide.session || S.courante();
  A.creer({ contenu: '# Plan de lancement\nx', session: s });
  const autre = S.creer({ activer: false }).id; A.creer({ contenu: '# Document d’ailleurs\nx', session: autre });
  const r = await D.repondre('quels documents on a faits ici ?', { session: s });
  assert.match(r.texte, /Fichiers de cette discussion \(1\)/);
  assert.match(r.texte, /Plan de lancement — document, 1 version/);
  assert.doesNotMatch(r.texte, /ailleurs/);
  assert.deepEqual(r.choix, ['Voir les fichiers']);
});

// ---------- Corrections du testeur et du relecteur ----------
test('Corbeille visible : par discussion, avec la date de départ (30 jours) ; Remettre la vide', async () => {
  const s = S.creer({ activer: false }).id, autre = S.creer({ activer: false }).id;
  const a = A.creer({ contenu: '# Brouillon à jeter\nx', session: s }), b = A.creer({ contenu: '# Ailleurs\nx', session: autre });
  A.supprimer(a.id); A.supprimer(b.id);
  let r = await appel('GET', `artefacts/corbeille?session=${s}`);
  assert.equal(r.code, 200); assert.equal(r.data.jours, 30);
  assert.deepEqual(r.data.fichiers.map(x => x.id), [a.id], 'seulement la corbeille de cette discussion');
  const f = r.data.fichiers[0];
  assert.equal(Date.parse(f.partLe) - Date.parse(f.supprime), 30 * 864e5, 'part pour de bon 30 jours après');
  assert.ok(!JSON.stringify(r.data).includes(autre) && !JSON.stringify(r.data).includes(s), 'aucun identifiant de discussion');
  r = await appel('GET', `artefacts?session=${s}`);
  assert.equal(r.data.corbeille, 1, 'le lien « Corbeille (1) » sait combien il y en a');
  assert.equal(A.compteCorbeille({ session: autre }), 1);
  assert.equal((await appel('GET', 'artefacts/corbeille?session=../x')).data.erreur, 'Discussion inconnue.');
  assert.equal((await appel('POST', `artefacts/${a.id}/restaurer`)).code, 200);
  assert.equal((await appel('GET', `artefacts?session=${s}`)).data.corbeille, 0);
  assert.equal((await appel('GET', `artefacts/corbeille?session=${s}`)).data.compte, 0);
});

test('Le compteur reste juste pendant une recherche : « total » compte tous les fichiers de la discussion', async () => {
  const s = S.creer({ activer: false }).id;
  A.creer({ contenu: '# Budget été\nx', session: s }); A.creer({ contenu: '# Plan\nx', session: s }); A.creer({ contenu: '# Note\nx', session: s });
  const r = await appel('GET', `artefacts?session=${s}&q=budget`);
  assert.equal(r.data.compte, 1); assert.equal(r.data.total, 3);
  assert.equal((await appel('GET', `artefacts?session=${s}`)).data.total, 3);
});

test('nouvelleVersion : la discussion en cours par défaut ; null ne marque aucune discussion « Modifié ici »', () => {
  const s1 = S.creer({ activer: false }).id, s2 = S.creer({ activer: false }).id;
  const a = A.creer({ contenu: '# Compte rendu\nv1', session: s1 });
  S.activer(s2);
  A.nouvelleVersion(a.id, '# Compte rendu\nv2', 'Décision de la réunion', null);
  assert.deepEqual(A.lire(a.id).sessions, [s1]);
  assert.ok(!('session' in A.lire(a.id).versions[1]));
  assert.ok(!A.liste({ session: s2 }).some(x => x.id === a.id), 'la discussion ouverte n’est pas marquée');
  A.nouvelleVersion(a.id, '# Compte rendu\nv3', 'ajoute un point');
  assert.equal(A.liste({ session: s2 }).find(x => x.id === a.id)?.lien, 'modifie', 'une demande dans le chat marque la discussion en cours');
});

test('Renommer : un nom qui n’est pas du texte est refusé (400 « Donne un nom en texte. »)', async () => {
  const a = A.creer({ contenu: '# Garde mon nom\nx' });
  for (const titre of [42, null, undefined, ['a'], { t: 'x' }, true]) {
    const r = await appel('POST', `artefacts/${a.id}/renommer`, { titre });
    assert.equal(r.code, 400, String(titre)); assert.equal(r.data.erreur, 'Donne un nom en texte.');
  }
  assert.throws(() => A.nettoyerTitre(12), /Donne un nom en texte/);
  assert.equal(A.lire(a.id).titre, 'Garde mon nom');
});

test('GET /api/artefacts/:id : ni session, ni sessions, ni versions[].session ; la visionneuse a tout le reste', async () => {
  const s1 = S.creer({ activer: false }).id, s2 = S.creer({ activer: false }).id;
  const a = A.creer({ contenu: '# Visible\nv1', session: s1, consigne: 'écris' }); A.nouvelleVersion(a.id, '# Visible\nv2', 'change', s2);
  const r = await appel('GET', `artefacts/${a.id}`);
  assert.equal(r.code, 200);
  assert.ok(!('session' in r.data) && !('sessions' in r.data));
  assert.ok(r.data.versions.every(v => !('session' in v)));
  assert.ok(!JSON.stringify(r.data).includes(s1) && !JSON.stringify(r.data).includes(s2));
  assert.deepEqual(r.data.versions.map(v => v.contenu), ['# Visible\nv1', '# Visible\nv2']);
  for (const k of ['id', 'titre', 'type']) assert.ok(k in r.data, k);
  assert.ok(r.data.versions[1].quand && r.data.versions[1].consigne === 'change');
  assert.equal((await appel('GET', 'artefacts/abcdef999999')).data.erreur, 'Artefact introuvable.');
});

test('Dans le chat : « Léo, … stp » est reconnu, pour les fichiers comme pour les tâches ; épinglé = ★ comme dans le panneau', async () => {
  for (const p of ['Léo, montre-moi les fichiers de cette discussion stp', 'montre les fichiers de cette discussion s’il te plaît ?', 'Dis Léo, quels documents on a faits ici, svp', 'voir les fichiers stp'])
    assert.ok(Ro.estCommandeSure(p), p);
  for (const p of ['Léo, montre mes tâches stp', 'montre mes tâches s’il te plaît', 'quelles sont mes tâches planifiées svp ?'])
    assert.ok(Ro.estCommandeSure(p), p);
  assert.ok(!Ro.estCommandeSure('stp'), 'la politesse seule ne devient pas une commande');
  const s = S.creer().id;
  const a = A.creer({ contenu: '# Plan épinglé\nx', session: s }); A.epingler(a.id, true);
  const r = await D.repondre('Léo, montre-moi les fichiers de cette discussion stp', { session: s });
  assert.match(r.texte, /Fichiers de cette discussion \(1\)/);
  assert.match(r.texte, /★ Plan épinglé — document/);
  assert.doesNotMatch(r.texte, /\u{1F4CC}/u, 'pas d’émoji');
  const t = await D.repondre('Léo, montre mes tâches stp', { session: s });
  assert.deepEqual(t.choix, ['Voir mes tâches']);
});

test('Purge de la corbeille au démarrage du serveur (pas dans la liste)', async () => {
  const v = A.creer({ contenu: '# Très vieux\nx' }); A.supprimer(v.id);
  const p = join(rep(), 'corbeille', v.id + '.json');
  const x = JSON.parse(readFileSync(p, 'utf8')); x.supprime = new Date(Date.now() - 40 * 864e5).toISOString(); writeFileSync(p, JSON.stringify(x));
  A.liste(); assert.ok(existsSync(p), 'la liste ne touche pas à la corbeille');
  const { demarrer } = await import('../src/serveur.mjs');
  const { srv } = await demarrer({ port: 0, routines: false });
  try {
    for (let i = 0; i < 100 && existsSync(p); i++) await new Promise(r => setTimeout(r, 20));
    assert.ok(!existsSync(p), 'retiré au démarrage');
  } finally { await new Promise(r => srv.close(r)); }
});
