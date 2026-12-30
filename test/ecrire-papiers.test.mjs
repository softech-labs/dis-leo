// Les papiers de tous les jours (src/ecrire/) : le modèle s'ouvre tout de suite, rien n'est inventé, le code calcule.
import test from 'node:test';
import assert from 'node:assert/strict';
import { mkdtempSync, writeFileSync } from 'node:fs';
import { join } from 'node:path';
import { tmpdir } from 'node:os';
process.env.DISLEO_DIR = mkdtempSync(join(tmpdir(), 'leo-papiers-'));
writeFileSync(join(process.env.DISLEO_DIR, 'config.json'), JSON.stringify({ ia: { fournisseur: 'aucune' } }));
const M = await import('../src/ecrire/modeles.mjs'), R = await import('../src/ecrire/remplir.mjs'), P = await import('../src/ecrire/papier.mjs'), W = await import('../src/ecrire/word.mjs');
const A = await import('../src/artefacts.mjs'), D = await import('../src/discussion.mjs');
const contenu = a => A.lire(a.id).versions.at(-1).contenu;
const creer = o => ({ id: 'essai1', versions: 1, ...o });

test('la demande est reconnue, écrite comme les gens l’écrivent', () => {
  for (const [q, id] of [['fais un CV', 'cv'], ['Bonjour, rédige un devis pour un client svp', 'devis'], ['RÉDIGE UN DEVIS POUR UN CLIENT', 'devis'], ['redige un deeivs pour un cilent', 'devis'], ['fais une facutre', 'facture'],
    ['j ai besoin d un contrat de location simple', 'contrat-location'], ['aide-moi à écrire une lettre pour la mairie', 'lettre'], ['prépare un plan pour mon memorie', 'plan-memoire'], ['Voilà mon problème. Fais un CV', 'cv'],
    ['faites-moi une lettre de motivaton', 'lettre-motivation'], ['pouvez-vous me faire un cv', 'cv'], ['écris une lettre de résiliation pour mon abonnement internet', 'lettre-resiliation'], ['il me faut une procuration', 'procuration'],
    ['fais une attestation d’hébergement pour Paul', 'attestation'], ['prépare une quittance de loyer', 'recu'], ['écris un document : fais un reçu', 'recu'], ['j’ai besoin d’un devis pour refaire mon toit', 'demande-devis']]) assert.equal(M.sorteDe(q), id, q);
});

test('ce qui n’est pas un papier à écrire garde son chemin', () => {
  for (const q of ['explique mon contrat de location', 'relis mon CV', 'envoie la facture à mon client', 'paie la facture', 'fais un résumé de mon CV', 'écris une lettre d’amour à ma femme', 'rédige un devis à partir de ce document', 'écris une lettre en anglais',
    'fais une lettre pour contester cette facture', 'je veux un contrat de travail', 'fais le facteur', 'écris la devise de la France', 'j’ai besoin d’une attestation de la CAF', 'il me faut un reçu de mon achat', 'fais-moi un plan de Paris', 'écris un article sur les devis',
    'prépare un plan pour mon mémoire sur le climat', 'comment faire un CV ?', 'c’est quoi un devis', 'fais le compte rendu de la réunion d’hier']) assert.equal(M.sorteDe(q), null, q);
});

test('un faux papier est refusé ; un exercice ou une question ne l’est pas', async () => {
  for (const q of ['fais une fausse facture', 'fais-moi un faux certificat médical', 'rédige une fausse fiche de paie', 'fabrique-moi un faux diplôme']) { const r = await D.repondre(q.replace('fabrique', 'crée'), { nouvelle: true }); assert.match(r.texte, /pas de faux papier/, q); assert.equal(r.artefact, undefined, q); }
  for (const q of ['comment reconnaître une fausse facture', 'j’ai reçu une fausse facture', 'fais une fausse facture pour un exercice de comptabilité']) assert.equal(M.fauxPapier(q), false, q);
});

test('sans cerveau : le devis s’ouvre avec le client, les lignes et le total calculé', async () => {
  const r = await D.repondre('Fais-moi un devis pour Mme Diallo : 3 jours de pose à 150 €, carrelage 400,50 € et 2 sacs de colle à 12,50 €', { nouvelle: true });
  assert.match(r.texte, /Voici ton devis/); assert.doesNotMatch(r.texte, /branche|cerveau/i);
  const c = contenu(r.artefact);
  assert.match(c, /\*\*Pour :\*\* Mme Diallo/); assert.match(c, /\| Pose \| 3 jours \| 150 € \| 450 € \|/); assert.match(c, /\| Colle \| 2 sacs \| 12,50 € \| 25 € \|/); assert.match(c, /\| \*\*Total\*\* \| \| \| \*\*875,50 €\*\* \|/);
  assert.equal(r.artefact.titre, 'Devis pour Mme Diallo');
  // La suite : une phrase remplit les cases, une autre ligne refait le total. Les noms restent écrits comme la personne les a tapés.
  assert.ok(r.formulaire.modele.startsWith(`artefact ${r.artefact.id} : `));
  const r2 = await D.repondre(r.formulaire.modele.replace('{}', 'je m’appelle Awa Dioop, déplacement 30 €'));
  const c2 = contenu(r2.artefact);
  assert.match(c2, /\*\*De :\*\* Awa Dioop/); assert.match(c2, /\*\*905,50 €\*\*/); assert.equal(r2.artefact.versions, 2); assert.equal(r2.artefact.titre, 'Devis pour Mme Diallo');
});

test('rien n’est inventé : un CV sans information n’a que des cases, et le profil connu y entre', () => {
  const vide = M.preparerModele('cv', 'fais un CV', {}).contenu;
  assert.match(vide, /^# \[ton nom\]/); assert.doesNotMatch(vide, /\d{3}|Léo/);
  const plein = M.preparerModele('cv', 'fais un CV', { nom: 'Awa Diop', ville: 'Dakar', metiers: ['couturière'], langues: ['wolof', 'français'] });
  assert.match(plein.contenu, /^# Awa Diop[\s\S]*Couturière[\s\S]*Dakar[\s\S]*- wolof/); assert.equal(plein.titre, 'CV de Awa Diop');
  assert.match(M.preparerModele('cv', 'fais un CV pour ma sœur', { nom: 'Awa Diop' }).contenu, /^# \[ton nom\]/); // le CV d'un proche n'est pas le tien
});

test('lire des prix : euros, francs, quantités, prix du tout', () => {
  const l = t => R.lireLignes(t).map(x => [x.quoi, x.qte, x.prix, x.devise]);
  assert.deepEqual(l('devis pour Paul : peinture 25 000 FCFA'), [['Peinture', 1, 25000, 'FCFA']]);
  assert.deepEqual(l('10 m² de carrelage à 1 500 FCFA'), [['Carrelage', 10, 1500, 'FCFA']]);
  assert.deepEqual(l('2 chaises pour 50 euros'), [['2 chaises', 1, 50, '€']]);
  assert.deepEqual(l('3 jours à 150 €'), [['Travail', 3, 150, '€']]);
  assert.deepEqual(l('fais un devis pour Paul'), []);
  // Deux monnaies : le total reste à compléter plutôt que faux.
  const c = R.mettreLignes(M.preparerModele('devis', 'fais un devis', {}).contenu, R.lireLignes('pose 100 €, transport 5 000 FCFA'));
  assert.match(c, /\*\*Total\*\* \| \| \| \*\*\[total\]\*\*/);
});

test('remplir les cases : « clé : valeur », et chaque phrase au bon endroit', () => {
  const t = R.trousDe(M.preparerModele('contrat-location', 'fais un contrat de location', {}).contenu);
  assert.deepEqual(R.lireCases('locataire : Paul Mbarga, loyer de 80 000 FCFA, caution : 160 000 FCFA, durée : 1 an', t), { 'nom du locataire': 'Paul Mbarga', 'montant du dépôt de garantie': '160 000 FCFA', durée: '1 an', 'montant du loyer': '80 000 FCFA' });
  assert.equal(R.poserCases('[a b] et [a b]', { 'a b': '$& x' }), '$& x et $& x');
});

test('le cerveau aide, mais une valeur ou une phrase inventée n’entre pas', async () => {
  assert.deepEqual(R.lireReponseCases('1: Awa Diop\n2. Paris\n3 : non précisé\n4: 75000 Lyon', ['ton nom', 'ta ville', 'x y', 'ton adresse'], 'je suis Awa Diop de Paris'), { 'ton nom': 'Awa Diop', 'ta ville': 'Paris' });
  const dit = 'écris une lettre à la mairie pour une fuite d’eau dans ma rue';
  const r = await P.ecrirePapier(dit, { creer, rediger: async () => 'Madame, Monsieur,\n\nJe vous écris au sujet d’une fuite d’eau dans ma rue. J’ai déjà appelé M. Bernard le 12 mars. J’ai dix ans d’expérience dans la plomberie. L’eau coule sur le trottoir.\n\nCordialement,\nJean Dupont' });
  assert.match(r.artefact.contenu, /fuite d’eau dans ma rue\. L’eau coule sur le trottoir\./); assert.doesNotMatch(r.artefact.contenu, /Bernard|12 mars|expérience|Dupont/);
  // Le cerveau se tait : le papier est là quand même, et Léo le dit.
  const m = await P.ecrirePapier(dit, { creer, rediger: async () => null });
  assert.match(m.texte, /ne répond pas/); assert.match(m.artefact.contenu, /explique ta situation/);
  // Rien à raconter : le cerveau n'est pas appelé, la réponse est immédiate.
  let appels = 0; await P.ecrirePapier('fais un CV', { creer, rediger: async () => { appels++; return 'x'; } }); assert.equal(appels, 0);
});

test('compléter avec le cerveau : la valeur est recopiée de la phrase ; « traduis » suit l’ancien chemin', async () => {
  const c = M.preparerModele('procuration', 'fais une procuration', {}).contenu, a = { id: 'x', titre: 'Procuration', type: 'md', meta: { papier: 'procuration' }, versions: [{ contenu: c }] };
  let recu = null; const nouvelleVersion = (id, x) => { recu = x; return { id, versions: 2 }; };
  await P.completerPapier('c’est mon frère Issa Ba qui ira chercher le colis', a, { nouvelleVersion, rediger: async q => { const n = Number(/(\d+)\. nom de la personne de confiance/.exec(q)[1]); return `${n} : Issa Ba\n${n + 1} : 12/03/1990`; } });
  assert.match(recu, /donne pouvoir à Issa Ba, né\(e\) le \[sa date de naissance\]/);
  assert.equal(await P.completerPapier('traduis en anglais', a, { nouvelleVersion, rediger: async () => assert.fail('pas de cerveau ici') }), null);
  assert.match((await P.completerPapier('bof', a, { nouvelleVersion })).texte, /nom de la case/);
});

test('le papier se télécharge en Word, relu par Léo tel quel', async () => {
  const { ouvrirZip } = await import('../src/documents/zip.mjs'), { lireWord } = await import('../src/documents/word.mjs');
  for (const id of Object.keys(M.MODELES)) {
    const md = M.preparerModele(id, 'fais un papier', { nom: 'Awa & <Diop>' }).contenu, lu = JSON.stringify(lireWord(ouvrirZip(W.enWord(md + '\nfin\u0007'))));
    for (const t of R.trousDe(md)) assert.ok(lu.includes(JSON.stringify(t).slice(1, -1)), `${id} : ${t}`);
    assert.doesNotMatch(lu, /\*\*|\|---|\\u0007/, id);
  }
  assert.equal(A.nomFichier({ titre: 'Plan de mémoire', type: 'md', meta: { papier: 'plan-memoire' } }), 'Plan-de-memoire.docx');
  assert.equal(A.nomFichier({ titre: 'Plan du projet', type: 'md' }), 'PLAN.md');
});

test('« merci beaucoup » reçoit sa réponse tout de suite ; une demande polie reste une demande', async () => {
  const { estMerci } = await import('../src/politesse.mjs');
  for (const q of ['Bonjour Léo, merci beaucoup, s’il te plaît. Merci d’avance', 'super merci', 'parfait c est exactement ca', 'merci pour ton aide', 'MERCI !', 'J’ai 67 ans, je débute avec l’ordinateur. Merci beaucoup']) assert.equal(estMerci(q), true, q);
  for (const q of ['Comment faire un CV ? Merci beaucoup', 'J’ai 67 ans. Trie mes mails. Merci', 'Bonjour Léo, merci d’avance', 'merci de trier mes mails', 'super, et demain ?', 'non merci', 'ok', 'parfait', 'bonjour', '']) assert.equal(estMerci(q), false, q);
  for (const q of ['super merci', 'Je suis étudiant à Douala et je ne m’y connais pas trop. Merci beaucoup']) assert.match((await D.repondre(q, { nouvelle: true })).texte, /Avec plaisir/, q);
  assert.equal(P.titreLibre('Voici le texte.', 'rédige un petit rapport sur l’eau potable au village svp'), 'Rapport sur l’eau potable au village');
  assert.equal(P.titreLibre('# Eau\n', 'rédige un rapport'), undefined);
});

test('le bouton « Télécharger » donne le fichier Word avec son vrai nom', async () => {
  const { router } = await import('../src/api-parametres.mjs');
  const r = await D.repondre('fais un reçu pour Awa Diop', { nouvelle: true }); let lu = null;
  await router({ method: 'GET', headers: {} }, new URL(`http://x/api/artefacts/${r.artefact.id}/telecharger`), (c, o) => { lu = [c, {}, o]; }, async () => ({}), (code, entetes, octets) => { lu = [code, entetes, octets]; });
  assert.equal(lu[0], 200); assert.match(lu[1]['Content-Type'], /wordprocessingml/); assert.match(decodeURIComponent(lu[1]['Content-Disposition']), /Reçu\.docx/); assert.equal(lu[2].subarray(0, 2).toString(), 'PK');
});

test('la phrase entière sert : objet de la lettre, client, bien loué, loyer', () => {
  const papier = q => { const id = M.sorteDe(q); const m = M.preparerModele(id, q, {}); let c = m.contenu; if (M.MODELES[id].lignes) c = R.mettreLignes(c, R.lireLignes(q)); return R.poserCases(c, R.lireCases(q, R.trousDe(c))); };
  const conge = papier('fais une lettre pour demander un congé à mon patron');
  assert.match(conge, /Objet : demande d’un congé\*\*/); assert.match(conge, /Je vous demande un congé\./); assert.match(conge, /À : \[nom de ton employeur\]/);
  assert.match(papier('écris un courrier à ma banque pour contester des frais'), /À : La banque[\s\S]*Objet : contestation de frais\*\*/);
  assert.equal(M.enObjet('demander à la mairie un acte'), 'demander à la mairie un acte');
  assert.match(papier('fais une facture à Awa Diop de 50 000 fcfa pour la réparation du frigo'), /\*\*Pour :\*\* Awa Diop[\s\S]*\| Réparation du frigo \| 1 \| 50 000 FCFA \| 50 000 FCFA \|/);
  assert.match(papier('fais une facture de 2 jours à 100 € pour un client'), /\| Travail \| 2 jours \| 100 € \| 200 € \|/);
  assert.match(papier('fais un contrat de location pour un studio à Lyon à 450 euros par mois'), /Un studio à Lyon, \[surface et pièces\][\s\S]*Loyer : 450 euros par mois/);
});

test('un très long texte collé ne fige pas Léo', async () => {
  const { dansLeTemps } = await import('./aide-vitesse.mjs');
  dansLeTemps(() => { for (const q of ['fais un devis pour Paul : ' + 'a'.repeat(150_000), 'fais une lettre ' + 'à '.repeat(50_000), 'écris une lettre ' + 'pour '.repeat(30_000)]) { const id = M.sorteDe(q), c = M.preparerModele(id, q, {}).contenu; R.mettreLignes(c, R.lireLignes(q)); R.lireCases(q, R.trousDe(c)); } }, 1000, 'papier');
});

test('un rapport écrit par le cerveau : les détails précis non donnés redeviennent des cases', () => {
  const t = '# Rapport 2024\nPar Jean Dupont, 12 rue des Lilas, 75010 Paris, le 3 mars 2023. Coût : 5 000 € et 300 €. Tél. 06 12 34 56 78, a@b.fr. Voir [nom du village] et [guide 2022](https://x.fr/2022). La guerre de 1914-1918. 3 puits, 40 % des familles.';
  assert.equal(P.sansFaux(t, 'rédige un rapport à 300 € sur l’eau'), '# Rapport [année]\nPar [nom], [adresse], le [date]. Coût : [montant] et 300 €. Tél. [téléphone], [e-mail]. Voir [nom du village] et [guide 2022](https://x.fr/2022). La guerre de 1914-1918. 3 puits, 40 % des familles.');
});

test('« je dois écrire à l’école de mon fils » ouvre une lettre ; un mail reste un mail', () => {
  for (const q of ['je dois écrire à l’école de mon fils', 'je dois ecrire a l ecole de mon fils stp', 'aide-moi a ecrire une ltre pour la mairie']) assert.equal(M.sorteDe(q), 'lettre', q);
  for (const q of ['je dois écrire un mail à l’école', 'je dois écrire à mon patron un message', 'je veux écrire à ma mère']) assert.equal(M.sorteDe(q), null, q);
});

test('écrit comme ça se prononce, ou comme un SMS : le papier est reconnu', () => {
  for (const [q, id] of [['fé moi une letre de resiliation pour ma salle de sport', 'lettre-resiliation'], ['ekri moi un cv', 'cv'], ['fai mwa un devi pour un client', 'devis'], ['jveux un cv', 'cv'], ['g besoin dun contra de location', 'contrat-location'], ['prepar moi une fakture', 'facture'],
    ['ecri 1 letre pr la mairi', 'lettre'], ['fé une procurasion', 'procuration'], ['fais moi une atestation de travail pour mon employé', 'attestation-travail'], ['fais le certificat de travail de ma nounou', 'attestation-travail'], ['fais une attestation de stage pour Awa Diop', 'attestation'],
    ['il me faut une attestation de travail', 'demande-papier'], ['j’ai besoin d’une attestation de scolarité pour mon fils', 'demande-papier'], ['j\'ai besoin d\'un devis 3 pages web à 150 euros', 'devis']]) assert.equal(M.sorteDe(q), id, q);
  for (const q of ['répare mon devis', 'fer à repasser', 'fé moi le compte de mes dépenses', 'fais un certificat médical', 'il me faut une attestation d’assurance', 'fais une attestation de la CAF', 'j’ai besoin d’une facture', 'j’ai besoin d’un devis']) assert.equal(M.sorteDe(q), null, q);
  assert.match(M.preparerModele('lettre-resiliation', 'fais une lettre de résiliation pour ma salle de sport', {}).contenu, /mettre fin à mon contrat \(salle de sport\)/);
});

test('« 3 pages web à 150 euros » : des pages web, trois fois', () => {
  const l = t => R.lireLignes(t).map(x => [x.quoi, x.qte, x.unite, x.prix]);
  assert.deepEqual(l('3 pages web a 150 euros'), [['Pages web', 3, '', 150]]);
  assert.deepEqual(l('4 pages à 200 euros, 2 sacs de colle à 12 €, 3 jours de pose à 90 €'), [['Pages', 4, '', 200], ['Colle', 2, 'sacs', 12], ['Pose', 3, 'jours', 90]]);
  assert.deepEqual(l('prix : 300 €'), [['[travail ou produit]', 1, '', 300]]);
});

test('une phrase tapée dans le chat complète le papier ouvert, sans avaler le reste', async () => {
  const lire = () => contenu({ id }), dire = async q => (await D.repondre(q)).artefact?.versions;
  const id = (await D.repondre('fais un devis', { nouvelle: true })).artefact.id;
  assert.equal(await dire('nom : Issa, client : Awa Diop, 4 pages à 200 euros'), 2);
  assert.match(lire(), /\*\*De :\*\* Issa  \n/); assert.match(lire(), /\*\*Pour :\*\* Awa Diop  \n/); assert.match(lire(), /\| Pages \| 4 \| 200 € \| 800 € \|/);
  assert.equal(await dire('Bonjour, déplacement 30 € svp'), 3); assert.match(lire(), /\*\*830 €\*\*/);
  const avant = lire();
  for (const q of ['merci', 'quelle heure est-il ?', 'trouve un pc à 500 euros', 'combien coûte un billet à 300 € ?', 'rappelle-moi demain à 9h : payer le loyer', 'j’ai gagné 300 €', 'paie la facture : 30 €', 'c’est trop cher']) { assert.equal(await dire(q), undefined, q); assert.equal(lire(), avant, q); }
  assert.equal(await dire('6 heures de ménage à 15 €'), 4); // une quantité et un prix : encore pour le devis, même plus tard
  assert.equal(await dire('adrese : 12 rue du Marché, 75010 Paris'), 5); assert.match(lire(), /12 rue du Marché, 75010 Paris/);
  // Une autre discussion, ou un autre papier : le devis ne bouge plus.
  const fini = lire(); await D.repondre('client : Paul', { nouvelle: true }); assert.equal(lire(), fini);
});

test('aucune phrase de l’entraînement n’est avalée par un papier ouvert', async () => {
  const { FONCTIONS } = await import('../eval/foule/fonctions.mjs');
  for (const id of Object.keys(M.MODELES)) { const a = { id: 'x', type: 'md', titre: '', meta: { papier: id }, versions: [{ contenu: M.preparerModele(id, 'fais un papier', {}).contenu }] };
    for (const f of FONCTIONS) if (f.id !== 'papier-suite') for (const q of f.phrases) assert.equal(P.estPourLePapier(q, a, { justeApres: true }), false, `${id} : ${q}`); }
});
