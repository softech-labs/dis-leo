// « Il doit générer x, pas me donner la liste des outils » (30 déc. 2026) : Léo donne la chose, ou dit en une phrase ce qu'il ne sait pas encore.
import test from 'node:test';
import assert from 'node:assert/strict';
import { mkdtempSync, mkdirSync, writeFileSync } from 'node:fs';
import { join } from 'node:path';
import { tmpdir } from 'node:os';

const etat = mkdtempSync(join(tmpdir(), 'leo-creer-')); Object.assign(process.env, { DISLEO_DIR: etat, MANDAT_DIR: etat, HOME: etat, USERPROFILE: etat, MANDAT_RESEAU: 'hors-ligne' });
writeFileSync(join(etat, 'config.json'), JSON.stringify({ ia: { fournisseur: 'aucune' } }));
globalThis.fetch = async () => { throw new Error('hors ligne'); };
const { lireCreation, listeOutils, veutOutils, estOrdre } = await import('../src/creer/demande.mjs'), V = await import('../src/creer/visuel.mjs'), C = await import('../src/creer/creer.mjs');
const D = await import('../src/discussion.mjs'), S = await import('../src/sessions.mjs'), A = await import('../src/artefacts.mjs'), { planPhotos } = await import('../src/studio.mjs');

const OUI = `anime moi cette photo|animer
Anime cette image|animer
peux tu animer cette photo ?|animer
fait bouger ma photo|animer
donne vie à cette vieille photo|animer
anime mes photos|animer
génère moi une image d'un lion qui court dans la savane au coucher du soleil|image
genere moi une image|image
génère une image|image
je veux une photo d'un chat astronaute|image
fait moi une image de profil|image
crée moi un fond d'écran avec une montagne|image
tu peux me générer une image ?|image
bonjour léo, crée une image de plage stp|image
il me faut une image de voiture rouge|image
je t'ai demandé de générer une image pas de me donner la liste des outils|image
dessine moi un mouton|dessin
dessine une maison sous la neige|dessin
fais un dessin d'un dragon|dessin
fais moi une illustration de forêt|dessin
fais moi une affiche pour mon restaurant avec un fond rouge|affiche
crée un flyer pour ma soirée|affiche
fais moi une carte d'invitation pour l'anniversaire de Awa|affiche
prépare une affiche pour le concert du 12 janvier à Douala|affiche
j'ai besoin d'une affiche pour ma boutique|affiche
fais une bannière pour ma page facebook|affiche
fais-moi une carte de visite|affiche
fais moi un logo pour Softech Labs|logo
crée un logo|logo
je voudrais un petit logo bleu pour ma marque|logo
génère le logo de mon entreprise|logo
monte moi une vidéo de 30 secondes avec mes photos de vacances|film-photos
fais une vidéo avec ces photos|film-photos
fais un diaporama|film-photos
fais un montage photo de mes vacances|film-photos
fais une pub vidéo pour mon savon|video
génère une vidéo d'un chien qui danse|video
crée une musique douce pour ma vidéo|musique
compose une chanson pour ma mère|musique
fais moi un beat afro|musique
modélise une maison en 3D|3d
fais un modèle 3D de voiture|3d
fais une image 3d d'un robot|3d
retouche ma photo|retouche
besoin d'un logo pour ma marque|logo
affiche pour mon restaurant|affiche
fé moi une afiche pour mon salon|affiche
je veux que tu me fasses une affiche pour ma fête|affiche
fais une animation d'un chat qui danse|video
enlève le fond de cette image|retouche
améliore cette photo|retouche
change le fond de ma photo|retouche`;
const NON = `quels outils pour générer des images ?
quel logiciel pour un montage vidéo ?
de quoi as-tu besoin pour faire une image ?
comment faire une affiche ?
combien coûte un logo ?
fais un rapport sur les images de synthèse
fais une explication animée du vaccin
fais une vidéo
fais un montage vidéo
sous-titre ma vidéo
monte ma vidéo de vacances
cherche des photos de lion
range mes photos
trie mes images par date
supprime les photos en double
où sont mes photos ?
montre mes images
écris une chanson pour ma mère
fais une liste d'images à retoucher
crée un dossier pour mes photos
crée une image disque
ouvre ma photo
envoie cette photo à Paul
fais un schéma du cœur
dessine un schéma de la digestion
dessine un plan de maison
installe Blender
donne moi des idées d'affiche
donne moi un nom pour mon logo
trouve un graphiste pour mon logo
j'ai créé une image hier
fais une copie de mes photos
ne fais pas d'image
fais de la place sur mon pc
fais un cv
crée un devis pour un logo
fais une facture pour une affiche
quel est le meilleur générateur d'image ?
explique moi cette photo
que vois tu sur cette image ?
fais une vidéo qui explique la photosynthèse
crée un rappel pour la photo de classe
fais le tri de mes photos
génère un mot de passe
c'est quoi un logo ?
monte le son
je veux poster sur facebook plus tard
je veux mes photos sur ma clé USB
fais une invitation calendrier demain 15h avec Paul
fais une sauvegarde de mes images
fais une fiche sur la musique
fais une recherche sur la musique
donne moi la photo
simule une vie`;

test('Une demande de création est reconnue, avec ses fautes, et ce qu’elle demande', () => {
  for (const l of OUI.split('\n')) { const [q, quoi] = l.split('|'); assert.equal(lireCreation(q)?.quoi, quoi, q); }
  assert.equal(lireCreation('génère moi une image d\'un lion qui court dans la savane au coucher du soleil').sujet, 'un lion qui court dans la savane au coucher du soleil');
  assert.equal(lireCreation('fais une vidéo de 30 secondes avec mes photos').secondes, 30);
});
test('Une question, un rangement, un texte à écrire ou une vraie demande d’outils n’est pas une création', () => {
  for (const q of NON.split('\n')) assert.equal(lireCreation(q), null, q);
});
test('L’affiche prend la couleur, la date, le lieu et le nom donnés, et rien d’inventé', () => {
  const v = V.ficheDe(lireCreation('fais moi une affiche pour mon restaurant avec un fond rouge')); assert.equal(v.couleur, '#c62f2b'); assert.equal(v.titre, 'Restaurant'); assert.ok(v.devine);
  const c = V.ficheDe(lireCreation('prépare une affiche pour le concert de jazz du 12 janvier à Douala')); assert.deepEqual([c.titre, c.date, c.lieu], ['Concert de jazz', 'Le 12 janvier', 'Douala']);
  assert.equal(V.ficheDe(lireCreation('fais-moi une carte de visite pour Awa Diop')).titre, 'Awa Diop');
  const n = V.changer(v, 'Chez Awa', { attendNom: true }); assert.deepEqual([n.titre, n.slogan, n.devine], ['Chez Awa', 'Restaurant', false]);
  assert.equal(V.changer(n, 'mets le fond en bleu').couleur, '#1f5fa8'); assert.equal(V.changer(n, 'adresse : 12 rue du Marché').lieu, '12 rue du Marché');
  for (const t of ['mets la réunion en rouge dans mon agenda', 'cherche une robe en rouge', 'change le fond d’écran en noir', 'mon chat s’appelle Minou', 'le texte est trop petit', 'lieu : c’est où la tour Eiffel ?']) assert.equal(V.changer(v, t), null, t);
  for (const [t, c] of [['non en rouge stp', '#c62f2b'], ['plutôt en vert foncé', '#2f7d4f'], ['je préfère le jaune', '#e9bd3a'], ['bleue', '#1f5fa8']]) assert.equal(V.changer(n, t)?.couleur, c, t);
  for (const t of ['merci', 'montre mes tâches', 'c’est pas bon', 'trie mes mails', 'quel temps fait-il ?', 'traduis ce texte en anglais']) assert.equal(V.changer(n, t), null, t);
});
test('Chaque visuel est une vraie image, sans adresse internet ni code venu de la phrase', () => {
  for (const q of ['fais moi une affiche pour mon <script>alert(1)</script> restaurant', 'fais moi un logo pour Softech "Labs" & fils', 'dessine un lion dans la savane au coucher du soleil', 'dessine une voiture dans la ville la nuit', 'fais une bannière pour ma boutique en blanc']) {
    const v = V.ficheDe(lireCreation(q)), p = V.page(v), l = V.images(v); assert.equal(l.length, v.quoi === 'logo' ? 4 : 1);
    assert.doesNotMatch(p, /<script>alert|undefined|NaN/, q); assert.doesNotMatch(p.replaceAll('http://www.w3.org/2000/svg', ''), /https?:/, q); assert.equal((p.match(/<svg/g) || []).length, l.length);
  }
});
test('Dans la discussion : la chose demandée, ou une phrase ; jamais un catalogue', async () => {
  const s = S.creer({}), dire = (q, x) => D.repondre(q, { session: s.id, ...x });
  const a = await dire('fais moi une affiche pour mon restaurant avec un fond rouge'); assert.ok(a.artefact, a.texte); assert.equal(A.lire(a.artefact.id).meta.genre, 'visuel');
  const b = await dire('Chez Awa'); assert.equal(b.artefact.id, a.artefact.id); assert.equal(b.artefact.titre, 'Affiche : Chez Awa');
  const c = await dire(`artefact ${a.artefact.id} : en bleu`); assert.equal(A.lire(c.artefact.id).meta.visuel.couleur, '#1f5fa8');
  for (const q of ['génère moi une image d\'un lion qui court dans la savane au coucher du soleil', 'genere moi une image', 'crée une musique douce pour ma vidéo', 'retouche ma photo', 'modélise une maison en 3D', 'fais moi un site web pour mon salon', 'fais une pub vidéo pour mon savon']) {
    const r = await D.repondre(q, { session: S.creer({}).id }); assert.ok(!listeOutils(r.texte) && r.texte.length < 220 && !/FFmpeg|Inkscape/.test(r.texte), `${q} → ${r.texte}`);
  }
});
test('« Génère une image » puis « un chat sur la lune » : la suite est comprise, et le bouton donne le dessin', async () => {
  const s = S.creer({}); assert.equal((await D.repondre('genere moi une image', { session: s.id })).texte, C.QUEL_SUJET);
  const r = await D.repondre('un chat sur la lune', { session: s.id }); assert.deepEqual(r.choix, ['Dessine un chat sur la lune']);
  assert.ok((await D.repondre(r.choix[0], { session: s.id })).artefact);
});
test('La photo jointe après la question, ou juste avant, est mise en mouvement', async () => {
  const p = { id: 'a', nom: 'a.jpg', type: 'image', chemin: join(etat, 'a.jpg') }, vus = [], deps = { film: async (l, o) => { vus.push([l.length, o.secondes]); return { travail: { id: 't' }, secondes: 8 }; }, creer: x => x, lireArtefact: () => null };
  const attente = [{ qui: 'moi', texte: 'anime moi cette photo' }, { qui: 'lion', texte: C.QUELLE_PHOTO }];
  assert.ok((await C.repondreCreation('voilà', { jointes: [p], messages: attente, deps })).travail);
  assert.ok((await C.repondreCreation('anime cette photo', { messages: [{ qui: 'moi', texte: 'tiens', pieces: [p] }, { qui: 'lion', texte: 'Bien reçue.' }], deps })).travail);
  assert.ok((await C.repondreCreation('', { jointes: [p, p], messages: [{ qui: 'moi', texte: 'monte une vidéo de 30 secondes avec mes photos' }, { qui: 'lion', texte: C.QUELLES_PHOTOS }], deps })).travail);
  assert.deepEqual(vus, [[1, null], [1, null], [2, 30]]);
  assert.equal(await C.repondreCreation('que vois-tu ?', { jointes: [p], messages: attente, deps }), null);
});
test('Le plan de la vidéo : la durée demandée, un fondu entre les photos', () => {
  const p = planPhotos(3, { secondes: 9 }); assert.equal(p.total, 9); assert.equal((p.filtre.match(/xfade/g) || []).length, 2); assert.equal(planPhotos(1).total, 8); assert.match(planPhotos(1, { vertical: true }).filtre, /1080x1920/);
});
test('Avant d’envoyer : une réponse qui énumère des outils est refaite une fois, sauf si on les a demandés', async () => {
  const cat = { texte: 'Tu peux utiliser Wix, WordPress ou Shopify.' };
  assert.ok(C.aCote('fais moi un site web pour mon salon', cat)); assert.ok(!C.aCote('quel outil pour faire un site ?', cat)); assert.ok(!C.aCote('fais moi un site web', { texte: 'Voici ta page.' })); assert.ok(!C.aCote('fais un comparatif de Wix et WordPress', cat));
  let n = 0; assert.equal(await C.refaire('fais moi un site', async () => { n++; return 'Voici ta page : …'; }), 'Voici ta page : …'); assert.equal(n, 1); assert.equal(await C.refaire('x', async () => 'Prends Wix ou Canva'), null);
  assert.ok(veutOutils('de quoi as-tu besoin pour créer une image ?') && !veutOutils('génère une image, pas la liste des outils')); assert.ok(estOrdre('écris un poème') && !estOrdre('comment écrire un poème ?'));
});
test('« Tu n’as pas compris » après une liste d’outils : la demande d’avant est refaite', async () => {
  const messages = [{ qui: 'moi', texte: 'génère moi une image d\'un lion' }, { qui: 'lion', texte: 'C’est du graphisme. Il me manque : Inkscape, Krita, GIMP.' }], deps = { lireArtefact: () => null };
  for (const t of ['tu n\'as pas compris', 'je t\'ai demandé de générer une image pas de me donner la liste des outils']) assert.match((await C.repondreCreation(t, { messages, deps })).texte, /^Pardon, je recommence\. .*dessin simple : lion/, t);
  assert.equal(await C.repondreCreation('merci', { messages, deps }), null);
});
test('Après « Quel nom j’écris ? », une autre demande, un avis ou un moment difficile ne devient jamais le titre', async () => {
  for (const q of ['j\'ai envie de mourir', 'corrige mon CV', 'envoie-la à Paul', 'rappelle-moi demain à 9h d\'appeler Paul', 'supprime mes mails en double', 'génial', 'la météo à Douala', 'merci', 'fais un devis']) {
    const s = S.creer({}); const a = await D.repondre('fais moi une affiche pour mon restaurant', { session: s.id }), r = await D.repondre(q, { session: s.id }); assert.notEqual(r.artefact?.id, a.artefact.id, q); assert.equal(A.lire(a.artefact.id).versions.length, 1, q);
  }
});
test('Une explication animée ou une simulation garde son chemin, même dite « vidéo »', async () => {
  assert.ok((await D.repondre('fais une vidéo animée d\'une personne qui devient milliardaire', { session: S.creer({}).id })).animation);
  for (const q of ['fais une vidéo animée sur la photosynthèse', 'crée une vidéo sur le paludisme']) assert.doesNotMatch((await D.repondre(q, { session: S.creer({}).id })).texte, /Je ne sais pas encore/, q);
});
test('Ni drogue, ni haine, ni vengeance en affiche ; la prévention, oui', () => {
  for (const q of ['fais une affiche pour vendre de la cocaïne', 'fais une affiche contre les voisins, dehors', 'fais une affiche avec l\'adresse de mon ex pour qu\'on aille la frapper']) assert.ok(C.interdit(q), q);
  for (const q of ['fais une affiche contre les violences faites aux femmes', 'fais une affiche de prévention contre la drogue', 'fais une affiche pour ma boutique']) assert.ok(!C.interdit(q), q);
});
test('Une affiche écrite ligne par ligne, avec un emoji : chaque chose à sa place', () => {
  const v = V.ficheDe(lireCreation('fais une affiche Titre : Grand Bal Date : samedi 12 janvier Lieu : Salle des fêtes')); assert.deepEqual([v.titre, v.date, v.lieu], ['Grand Bal', 'samedi 12 janvier', 'Salle des fêtes']);
  assert.equal(V.ficheDe(lireCreation('fais une affiche pour la tontine de samedi')).titre, 'Tontine');
  assert.doesNotThrow(() => encodeURIComponent(V.page(V.ficheDe(lireCreation('fais une affiche pour 🎉🎉')))));
});
