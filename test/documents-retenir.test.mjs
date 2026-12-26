// « Je retiens ? » : rien n'est gardé sans un clic, la liste est montrée avant, et rien ne part en ligne.
// Les papiers de test/documents sont inventés (fabriquer.py). Un faux Ollama répond, aucun réseau.
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { mkdtempSync, writeFileSync, readFileSync, existsSync, copyFileSync } from 'node:fs';
import { join, dirname } from 'node:path';
import { tmpdir } from 'node:os';
import { fileURLToPath } from 'node:url';
import { dansLeTemps } from './aide-vitesse.mjs';

const DOCS = join(dirname(fileURLToPath(import.meta.url)), 'documents'), ETAT = mkdtempSync(join(tmpdir(), 'leo-retenir-'));
process.env.DISLEO_DIR = ETAT; process.env.MANDAT_DIR = ETAT; process.env.MANDAT_RESEAU = 'bonne'; delete process.env.OLLAMA_HOST;
writeFileSync(join(ETAT, 'config.json'), JSON.stringify({ ia: { fournisseur: 'auto' } }));
const T = await import('../src/documents/retenir.mjs'), P = await import('../src/documents/parcours.mjs'), S = await import('../src/sessions.mjs'), M = await import('../src/memoire.mjs'), R = await import('../src/documents/repondre.mjs');
const FICHIER = join(ETAT, 'papiers-retenus.json'), garde = () => existsSync(FICHIER) ? JSON.parse(readFileSync(FICHIER, 'utf8')) : { papiers: [], non: [] };
const CLES = 'explique-moi les points clés par ordre d’importance';
const repondre = async ({ refs }) => ({ texte: 'Voici l’explication.', lecture: { ou: 'pc', documents: refs.map(r => ({ nom: r.nom })) }, documents: refs.map(r => ({ ...r, cle: r.chemin })), prive: true });
const dit = async (id, t, jointes = []) => { S.ajouter(id, 'moi', t); const r = await P.traiter(t, { id, S, jointes, deps: { repondre } }); if (r) S.ajouter(id, 'lion', r.texte, r); return r; };
const joindre = (nom, chemin = join(DOCS, nom)) => [{ id: 'p1', nom, chemin, type: 'autre' }];
const clic = (r, label) => r.souvenir.choix.find(c => c.label === label).valeur;

test('Après l’explication d’un papier : la carte et ses quatre choix, et rien de gardé avant le clic', async () => {
  const id = S.creer().id, r = await dit(id, CLES, joindre('bulletin-paie.pdf'));
  assert.deepEqual(r.souvenir.choix.map(c => c.label), ['Tout', 'Seulement l’essentiel', 'Juste cette fois', 'Non']);
  assert.match(r.souvenir.question, /tout reste sur ton PC/); assert.deepEqual(garde().papiers, []);
  const session = () => readFileSync(join(ETAT, 'sessions', id + '.json'), 'utf8'); assert.doesNotMatch(session(), /Mireille|144 000/, 'aucun mot du papier avant le clic');
  const l = await dit(id, clic(r, 'Tout')); assert.deepEqual(garde().papiers, [], 'la liste est montrée avant de garder');
  const cases = l.souvenir.cases, c = n => cases.find(x => x.nom === n);
  assert.deepEqual([c('Net à payer').coche, c('Net à payer').note, c('Total des retenues').coche], [false, 'salaire', false]);
  assert.deepEqual([c('Personne').coche, c('Employeur').coche], [true, true]); assert.match(l.texte, /Décoche ce que tu ne veux pas.*est décoché/);
  const fin = await dit(id, l.souvenir.garder.replace('{}', cases.filter(x => x.coche && x.nom !== 'Employeur').map(x => x.n).join(',')));
  assert.match(fin.texte, /C’est retenu : 3 lignes.*sur ton PC seulement/); const [p] = garde().papiers;
  assert.deepEqual(p.faits.map(f => f.nom), ['Type de document', 'Personne', 'Congés restants']); assert.doesNotMatch(readFileSync(FICHIER, 'utf8'), /144 000|11 000|Boulangerie/);
  assert.deepEqual([p.nom, p.chemin, !!p.retenuLe], ['bulletin-paie.pdf', join(DOCS, 'bulletin-paie.pdf'), true]);
});

test('Seulement l’essentiel, puis revoir et oublier ; la date du papier est gardée', async () => {
  const id = S.creer().id, ref = { chemin: join(DOCS, 'attestation-scan.pdf'), nom: 'attestation.pdf' };
  const L = await import('../src/documents/lecture.mjs'), d = await L.lireDocument(ref.chemin); await L.lireLesImages(d);
  const l = await dit(id, clic(await dit(id, CLES, joindre('attestation.pdf', ref.chemin)), 'Seulement l’essentiel'));
  assert.deepEqual(l.souvenir.cases.map(x => x.nom), ['Type de document', 'Personne', 'Poste', 'Période', 'Fait', 'Signé par']); assert.ok(l.souvenir.cases.every(x => x.coche));
  await dit(id, l.souvenir.garder.replace('{}', l.souvenir.cases.map(x => x.n).join(','))); assert.equal(garde().papiers[0].date, '5 octobre 2026');
  const vu = await dit(id, 'montre mes papiers retenus'); assert.match(vu.texte, /J’ai retenu 2 papiers[\s\S]*1\. \*\*attestation\.pdf\*\*, du 5 octobre 2026[\s\S]*Poste : Responsable des serres/); assert.equal(vu.prive, true);
  assert.match((await dit(id, 'qu’est-ce que tu as retenu de mes documents ?')).texte, /2 papiers/);
  assert.match((await dit(id, 'oublie le papier 1')).texte, /C’est oublié/); assert.deepEqual(garde().papiers.map(p => p.nom), ['bulletin-paie.pdf']);
  assert.match((await dit(id, 'oublie le papier 9')).texte, /ne trouve pas/);
});

test('« Non » n’est plus redemandé, même si le papier revient sous un autre nom ; « Juste cette fois » ne garde rien', async () => {
  let id = S.creer().id; const avant = garde().papiers.length;
  const r = await dit(id, clic(await dit(id, CLES, joindre('bulletin-scolaire.pdf')), 'Juste cette fois')); assert.match(r.texte, /je n’en garde rien/); assert.deepEqual(garde().non, []);
  id = S.creer().id; // une autre discussion : Léo peut redemander
  assert.match((await dit(id, clic(await dit(id, CLES, joindre('bulletin-scolaire.pdf')), 'Non'))).texte, /je n’ai rien gardé/);
  const copie = join(ETAT, 'autre-nom.pdf'); copyFileSync(join(DOCS, 'bulletin-scolaire.pdf'), copie);
  assert.equal((await dit(id, CLES, joindre('autre-nom.pdf', copie))).souvenir, undefined); assert.equal(garde().papiers.length, avant);
  assert.doesNotMatch(readFileSync(FICHIER, 'utf8'), /Junior|scolaire/, 'un « non » ne laisse aucun mot du papier');
  // Sa propre demande passe avant un ancien « non ».
  assert.ok((await dit(id, 'retiens ce document')).souvenir.choix.length === 4);
});

test('Santé, salaire, numéros personnels : décochés ; un vieux bouton et une liste vide ne gardent rien', async () => {
  const id = S.creer().id, r = await dit(id, CLES, joindre('analyses.pdf')), vieux = clic(r, 'Tout'), l = await dit(id, vieux);
  assert.ok(l.souvenir.cases.length > 2 && l.souvenir.cases.every(x => !x.coche && x.note === 'santé')); const avant = JSON.stringify(garde());
  assert.match((await dit(id, l.souvenir.garder.replace('{}', ''))).texte, /je n’ai rien gardé/);
  await dit(id, CLES, joindre('contrat.pdf')); assert.match((await dit(id, l.souvenir.garder.replace('{}', '1,2,3'))).texte, /n’est plus valable : je n’ai rien changé/); assert.equal(JSON.stringify(garde()), avant);
  for (const [nom, valeur, s] of [['N° de passeport', 'O1234567', 'numéro ou détail personnel'], ['Matricule', 'A-42', 'numéro ou détail personnel'], ['Date de naissance', '9 mai 1994', 'numéro ou détail personnel'], ['Référence', '100200300', 'numéro ou détail personnel'], ['Rémunération', '300 000 FCFA', 'salaire'], ['Motif', 'arrêt de travail', 'santé'], ['Motif', 'paludisme grave', 'santé'], ['Tension', '14/9', 'santé'], ['Groupe', 'O+', 'santé'], ['Passport No', '12 AB 34567', 'numéro ou détail personnel'], ['N° sécu', '1 94 05 75 123 456 78', 'numéro ou détail personnel'], ['Contact', '6 99 00 11 22', 'numéro ou détail personnel'], ['Religion', 'aucune', 'vie privée'], ['Né(e) le', '12/05/1990', 'numéro ou détail personnel'], ['Situation matrimoniale', 'divorcée', 'vie privée'], ['Génotype', 'AS', 'santé'], ['Taux horaire', '25,00 $', 'salaire'], ['Solde', '1 250 000 FCFA', 'argent'],
     ['Poste', 'Responsable des serres', null], ['Période', 'du 4 mars 2024 au 30 septembre 2026', null]]) assert.equal(T.sensible({ nom, valeur }, null), s, nom);
  assert.equal(T.sensible({ nom: 'Montant', valeur: 'Il recevra 300 000 FCFA par mois.' }, 'un contrat de travail'), 'salaire');
  assert.equal(T.sensible({ nom: 'Loyer', valeur: '185 000 FCFA' }, 'un contrat de location'), null);
  // Une ligne que Léo ne connaît pas est montrée, jamais cochée d'avance.
  const inconnue = T.lignesDe({ sorte: 'un contrat de location', champs: [] }, [{ texte: 'Statut : demandeur\nVille : Yaoundé' }]); assert.deepEqual(inconnue.map(x => x.sensible), [undefined, 'à toi de voir', undefined]);
  const medical = T.lignesDe({ sorte: 'un certificat', champs: [{ nom: 'Personne', valeur: 'Awa Test' }] }, [{ texte: 'Certificat médical\nVille : Yaoundé' }]); assert.ok(medical.length === 3 && medical.every(x => x.sensible === 'santé'));
  const f = T.lignesDe({ sorte: 'un contrat', champs: [] }, [{ texte: 'Carte : 4539 1488 0343 6467\nMot de passe : Soleil99!\nCode wifi : Soleil99\nIdentifiants : jean / Soleil99!\nCode Orange Money : 45391\nToken : 4539abc\nCryptogramme : 453\nExpiration : 09/27 4539\nClé API : 4539x\nRIB : 10005 00012 45391234567 23\nVotre NIP : 4531\nDigicode : 4532B\nPass : Soleil99\nNom d’utilisateur : soleil453\nRéponse secrète : Soleil\nVirement : 10005 00012 45391234567 23\nVille : Yaoundé' }]).map(x => x.valeur).join(' '); assert.doesNotMatch(f, /453|Soleil/); assert.match(f, /Yaoundé/);
});

test('Pas de carte pour un article, une météo, une question précise ou deux documents ; « retiens ça » ouvre la carte', async () => {
  const id = S.creer().id;
  for (const [n, q] of [['article.docx', CLES], ['meteo.txt', CLES], ['contrat.pdf', 'quel est le loyer ?']]) assert.equal((await dit(id, q, joindre(n))).souvenir, undefined, n);
  assert.equal((await dit(id, CLES, [...joindre('contrat.pdf'), ...joindre('facture.jpg')])).souvenir, undefined);
  await dit(id, 'quel est le loyer ?', joindre('contrat.pdf')); assert.match((await dit(id, 'retiens ça')).souvenir.question, /contrat\.pdf/);
  assert.match((await dit(id, 'retiens ce document', joindre('note.txt'))).souvenir.question, /note\.txt/);
  assert.equal(await P.traiter('retiens que je préfère le thé', { id, S }), null);
  const seul = await dit(S.creer().id, '', joindre('contrat.pdf')); assert.ok(seul.souvenir); assert.deepEqual(seul.formulaire.choix.map(c => c.label), ['Le ranger dans mes Documents']);
});

test('Ce qui est retenu d’un papier n’entre jamais dans ce que Léo donne à un cerveau', () => {
  assert.ok(garde().papiers.length); const t = M.contexte('Mireille Tamo bulletin de paie congés restants') + M.texteLecons() + JSON.stringify(M.conversations()); assert.doesNotMatch(t, /Mireille|vendeuse/);
});

test('Dans le vrai chat : « retiens ce document » ouvre la carte, jamais une leçon ; un « non » à l’envoi en ligne reste un non', async () => {
  const D = await import('../src/discussion.mjs'), id = S.creer().id, lecons = () => M.lecons().length, avant = lecons();
  await dit(id, 'quel est le loyer ?', joindre('contrat.pdf'));
  const r = await D.repondre('retiens ce document', { session: id }); assert.equal(r.souvenir?.choix.length, 4, r.texte); assert.equal(lecons(), avant);
  S.majConversation(id, { document: { ...S.conversation(id).document, attente: { question: 'q', code: 'abcdef' }, demandeAccord: true } }); S.ajouter(id, 'lion', 'J’envoie en ligne ?', { prive: true });
  const non = await D.repondre('garde-le', { session: id }); assert.equal(non.souvenir, undefined, non.texte); assert.doesNotMatch(non.texte, /Qu’est-ce que je garde/);
  for (const t of ['Léo, retiens ce document', 'retiens ce document stp', 'retiens ce contrat s’il te plaît', 'garde ce papier en mémoire']) assert.equal(T.veutRetenir(t), 'nomme', t);
  for (const t of ['retiens que ce document est faux', 'garde la monnaie', 'retiens le loyer', 'retiens']) assert.notEqual(T.veutRetenir(t), 'nomme', t);
  await dit(id, 'quel est le loyer ?', joindre('contrat.pdf')); S.ajouter(id, 'lion', 'Il est 9 h.'); // une autre réponse entre les deux
  const plus = await D.repondre('Léo, retiens ce contrat stp', { session: id }); assert.equal(plus.souvenir?.choix.length, 4, plus.texte); assert.equal(lecons(), avant);
  dansLeTemps(() => T.veutRetenir('garde' + '\n'.repeat(7000) + 'x'), 200);
});

test('Après « Juste cette fois », plus de carte dans cette discussion ; un papier disparu avant le clic ne garde rien', async () => {
  const id = S.creer().id; await dit(id, clic(await dit(id, CLES, joindre('facture.jpg')), 'Juste cette fois')); assert.equal((await dit(id, 'Résume ce document')).souvenir, undefined);
  const seul = await dit(id, '', joindre('facture.jpg')); assert.deepEqual([seul.souvenir, seul.formulaire.choix.length], [undefined, 1], 'déjà répondu : ni carte, ni vieux bouton « Le retenir »');
  const { rmSync } = await import('node:fs'), f = join(ETAT, 'bail.pdf'); copyFileSync(join(DOCS, 'contrat.pdf'), f); const b = clic(await dit(id, CLES, joindre('bail.pdf', f)), 'Tout'), n = garde().papiers.length; rmSync(f);
  assert.match((await dit(id, b)).texte, /je n’ai rien gardé/); assert.equal(garde().papiers.length, n);
  // « Ne rien garder » cliqué pendant que Léo relit le papier : le refus gagne.
  const c = clic(await dit(id, CLES, joindre('contrat.pdf')), 'Tout'), code = c.slice(8, 14), P1 = await R.papierDe({ chemin: join(DOCS, 'contrat.pdf'), nom: 'contrat.pdf' });
  const r = await T.repondreClic(`retenir ${code} : garder 1`, { id, S, relire: async () => { await T.repondreClic(`retenir ${code} : rien`, { id, S }); return P1; } }); assert.match(r.texte, /rien changé/); assert.equal(garde().papiers.length, n);
});

test('La page : un clic pendant que Léo écrit ne perd ni la carte ni les cases', () => {
  const html = readFileSync(join(DOCS, '..', '..', 'public', 'tableau.html'), 'utf8'), i = html.indexOf('function formulaire(f)'), code = html.slice(i, html.indexOf('\nconst tailleLisible', i));
  const noeud = (tag, a = {}, ...k) => ({ tag, ...a, kids: k, classes: new Set(), get classList() { return this.classes; }, append(...x) { this.kids.push(...x); }, textContent: k.find(x => typeof x === 'string') || '' });
  const partis = [], fil = noeud('div'); fil.appendChild = x => fil.kids.push(x); const envoyer = Object.assign((v, l) => partis.push([v, l]), { enFlux: true });
  new Function('el', 'fil', 'envoyer', 'verrouEnvoi', 'setTimeout', `${code}; return formulaire;`)(noeud, fil, envoyer, () => partis.push('attends'), f => f())({ question: 'Q', cases: [{ n: 1, nom: 'A', valeur: 'a', coche: true }, { n: 2, nom: 'B', valeur: 'b', coche: false, note: 'santé' }], garder: 'garder {}', rien: 'rien' });
  const z = fil.kids[0], ok = z.kids.at(-1).kids[0]; assert.equal(ok.textContent, 'Retenir 1 ligne'); ok.onclick(); assert.deepEqual(partis, ['attends']); assert.ok(!z.classes.has('repondu'));
  envoyer.enFlux = false; ok.onclick(); assert.deepEqual(partis[1], ['garder 1', 'Retenir 1 ligne']); assert.ok(z.classes.has('repondu'));
});
