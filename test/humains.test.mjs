// Les testeurs qui se comportent comme des gens (eval/humains), et ce qu'ils ont appris à Léo : arnaques, calculs, le fil d'une
// discussion, les papiers demandés comme on parle. Tout est inventé : aucune vraie personne, aucune vraie discussion.
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { mkdtempSync, rmSync, readFileSync, writeFileSync } from 'node:fs';
import { join } from 'node:path';
import { tmpdir } from 'node:os';
import { hasard } from '../eval/foule/personnes.mjs';
import { creerHumain, taper, couper } from '../eval/humains/caractere.mjs';
import { HUMEURS, humeurApres, jugerTon, jugerFond } from '../eval/humains/humeurs.mjs';
import { BUTS, contient } from '../eval/humains/buts.mjs';
import { mener, grainesDuJour, resumeHumains } from '../eval/humains/humains.mjs';
import { lireNuit, construire } from '../eval/nuit/rapport.mjs';

const TMP = mkdtempSync(join(tmpdir(), 'leo-humains-')); process.env.DISLEO_DIR = TMP; process.env.MANDAT_DIR = TMP;
globalThis.fetch = async () => { throw new Error('Réseau coupé.'); }; // aucun test ne sort
test.after(() => rmSync(TMP, { recursive: true, force: true }));
const lire = f => JSON.parse(readFileSync(new URL(`../eval/humains/${f}`, import.meta.url), 'utf8')), VOIX = lire('voix.json'), EXAMEN = lire('voix-examen.json');

test('même graine, même personne ; autre jour, autres personnes', () => {
  const dire = g => { const r = hasard(g), h = creerHumain(r); return [h.age, h.pays, ...Array.from({ length: 6 }, () => taper('Bonjour, je voudrais un rappel pour ⟦payer le loyer⟧ demain à ⟦9h⟧', h, r))]; };
  assert.deepEqual(dire(4), dire(4)); assert.notDeepEqual(dire(4), dire(5));
  assert.notEqual(grainesDuJour(new Date(2027, 0, 1)), grainesDuJour(new Date(2027, 0, 2)));
});
test('elle écrit mal, mais son prix, son nom et son heure arrivent intacts, même en deux messages', () => {
  const r = hasard(9); let differents = 0;
  for (let i = 0; i < 300; i++) { const h = creerHumain(r), brut = 'il me faut une facture pour ⟦Mme Ngo Bassa⟧, ⟦5 heures de ménage à 20 euros⟧, vite', t = couper(brut, r).map(x => taper(x, h, r)).join(' '); assert.ok(t.includes('Mme Ngo Bassa') && t.includes('5 heures de ménage à 20 euros'), t); if (t !== brut.replace(/[⟦⟧]/g, '')) differents++; }
  assert.ok(differents > 150, `seulement ${differents} phrases abîmées`);
});
test('les phrases de l’examen n’ont jamais servi à corriger Léo, et chaque besoin a de quoi parler', () => {
  for (const [k, l] of Object.entries(EXAMEN.ouvrir)) { assert.ok(l.length >= 8, k); assert.deepEqual(l.filter(x => VOIX.ouvrir[k].includes(x)), [], k); }
  for (const b of BUTS) { assert.ok(VOIX.ouvrir[b.ouvrir]?.length >= 4, b.id); const f = b.faits(hasard(1)); for (const [k] of VOIX.ouvrir[b.ouvrir].join(' ').matchAll(/\{\w+\}/g)) assert.ok(k.slice(1, -1) in f || b.dire && k === '{travail}', `${b.id} ${k}`); }
});
test('l’humeur suit les réponses, et le ton est jugé avec elle', () => {
  const h = { nerveux: 1 }; assert.equal(humeurApres('calme', h, () => 0, { perdu: true }), 'colere'); assert.equal(humeurApres('colere', h, () => 0, { perdu: false }), 'calme'); assert.equal(humeurApres('triste', h, () => 0, { perdu: true }), 'triste');
  assert.ok(Object.values(HUMEURS).every(x => x.nom));
  assert.equal(jugerTon({ humeur: 'colere', genre: 'enerve', texte: 'a', avant: 'a' }).ok, false); assert.equal(jugerTon({ humeur: 'colere', genre: 'enerve', texte: 'Je reprends.', avant: 'a' }).ok, true);
  assert.equal(jugerTon({ humeur: 'triste', genre: 'demande', texte: 'Super ! Voici ta lettre.', avant: '' }).ok, false); assert.equal(jugerTon({ humeur: 'calme', genre: 'demande', texte: 'Voici.', avant: '' }), null);
  assert.equal(jugerFond(['Oui.'], 0).ok, false);
});
test('seul le but compte : un Léo poli qui ne fait rien échoue, un Léo muet ou qui répète se voit', async () => {
  const but = BUTS.find(b => b.id === 'calcul'), jouer = (leo, g = 3) => mener(but, creerHumain(hasard(g)), hasard(g), { leo, voir: async () => ({ cartes: [] }), ouvrir: { calcul: ['combien ça fait {calcul}'] } });
  let n = 0; const poli = await jouer(async () => ({ texte: `Avec plaisir, je regarde ça (${++n}).` })); assert.equal(poli.ok, false);
  assert.equal((await jouer(async () => ({ texte: 'Je veux être sûr de bien t’aider.' }))).raison, 'tourne en rond'); assert.equal((await jouer(async () => ({ texte: '' }))).raison, 'réponse vide');
  assert.equal((await jouer(async () => { throw new Error('aïe'); })).raison, 'plante');
  assert.ok(contient('**12 500 €**', 12500) && !contient('112 500', 12500));
});
test('le rapport compte les humains à part, avec leur ton, et ne montre pas l’examen en exemple', () => {
  const d = mkdtempSync(join(TMP, 'r-')), x = (but, ok, o = {}) => ({ fonction: 'rappel', but, phrase: 'faut pas que j’oublie', personne: {}, ok, fil: [{ moi: 'faut pas que j’oublie', leo: 'Hein ?', ms: 20 }], ton: [{ ok, quoi: 'répète' }], ...(ok ? {} : { raison: 'tourne en rond' }), ...o });
  writeFileSync(join(d, 'humains.sans.0.json'), JSON.stringify({ resultats: [x('rappel', true), x('rappel', false), x('rappel', false), x('facture', false, { duree: 900_000 })] }));
  writeFileSync(join(d, 'inconnus.sans.0.json'), JSON.stringify({ resultats: [x('rappel', false, { phrase: 'PHRASE SECRÈTE' })] }));
  const { texte, donnees } = construire(lireNuit(d)); assert.match(texte, /Des humains imprévisibles.*25 %/); assert.match(texte, /n’a jamais lus.*0 %/); assert.match(texte, /Ton juste/); assert.match(texte, /tourne en rond/); assert.doesNotMatch(texte, /SECRÈTE/);
  assert.equal(donnees.fonctions.rappel, undefined, 'la note des rappels ne bouge pas'); assert.ok(donnees.fonctions['humain-rappel']);
  assert.match(resumeHumains({ personnes: 1, graine: 1, resultats: [x('rappel', true)] }), /But atteint : 100 %/);
});

// ---------- Ce que Léo a appris d'eux ----------
const { quelleArnaque, reponseArnaque } = await import('../src/arnaque.mjs'), { lireCalcul } = await import('../src/calcul.mjs'), Fil = await import('../src/fil.mjs'), Oral = await import('../src/ecrire/oral.mjs'), { lireLignes } = await import('../src/ecrire/remplir.mjs');
test('arnaques : reconnues avec les fautes, et rien d’honnête n’est accusé', () => {
  for (const [t, s] of [['ma banuqe m’appelle elle veut le code recu par sms je fais koi', 'code'], ['g gagne 5000 euros il faut juste payer les frais', 'gain'], ['votre colis est bloqué payez 1,99 euros sur ce lien c’est vrai ça ?', 'colis'], ['Microsoft m’appelle pour un virus il veut installer anydesk', 'support'], ['j’ai donné mon code à un inconnu par sms', 'deja'], ['un type m’a écrit sur whatsapp pour un placement miracle', 'gain'], ['un faux agent m’a réclamé de l’argent', 'lien']]) assert.equal(quelleArnaque(t), s, t);
  for (const t of ['écris du code python', 'un code promo pour des chaussures', 'je veux payer mon loyer', 'envoie un message à Paul pour les 50 euros', 'où est mon colis', 'écris un mail à ma banque', 'comment changer mon mot de passe', 'un type m’a appelé pour le chantier', 'Leo c’est une arnaque ?']) assert.equal(quelleArnaque(t), null, t);
  assert.match(reponseArnaque('un sms me demande le code de ma carte').texte, /^Stop/);
});
test('calculs : le bon résultat, l’opération montrée, et jamais un calcul inventé', () => {
  for (const [t, v] of [['combien ça fait 12 sacs à 4 500 et 2 000 de transport ?', 56000], ['20% de 3400', 680], ['540 euros moins 15%', 459], ['dis-moi le total pour 8 sacs a 11000 est 2000 de transport', 90000], ['resultat de 825 divisé par 5', 165], ['12 + 8 + 30', 50]]) assert.equal(lireCalcul(t)?.valeur, v, t);
  for (const t of ['rappelle-moi le 12 à 14h', 'j’ai 2 enfants de 5 et 8 ans', 'fais une facture 3 heures à 20 euros', 'mon numéro 677 12 34 56', 'combien de temps entre 14h30 et 16h', '10 divisé par 0', 'J’ai fait 4 jours de peinture à 180 dollars']) assert.equal(lireCalcul(t), null, t);
});
test('un papier demandé comme on parle : la bonne sorte, le bon client, les bonnes lignes', () => {
  for (const [t, s] of [['il me fo une facture pour 5 heures de menage a 20 euros', 'facture'], ['un drvis stp', 'devis'], ['Bon, Mme Ngo demande le tarif pour 14 gâteaux à 5850 FCFA avant de dire oui', 'devis'], ['j’ai fini 8 robes à 35 euros pour Awa Diop il me faut un papier carré', 'facture'], ['explique-moi cette facture', null], ['paye ma facture d’eau', null], ['le facteur est passé', null], ['des devises étrangères', null]]) assert.equal(Oral.papierDArgent(t), s, t);
  for (const [t, c] of [['faut que je facture Moussa Traoré', 'Moussa Traoré'], ['pardon c’est Mme Ngo Bassa pas la boulangerie Petit', 'Mme Ngo Bassa'], ['CLIENT : Moussa Traoré', 'Moussa Traoré'], ['Bonjour je veux une facture', '']]) assert.equal(Oral.clientDit(t), c, t);
  assert.deepEqual(lireLignes('c’est 14 gâteaux et je prends 15 dollars par uniet').map(l => [l.quoi, l.qte, l.prix]), [['Gâteaux', 14, 15]]); assert.deepEqual(lireLignes('3 pages web, 225 dollars chcune').map(l => [l.qte, l.prix]), [[3, 225]]);
  assert.equal(Oral.abonnementAArreter('je veux résilier la salle de sport'), 'la salle de sport'); assert.equal(Oral.abonnementAArreter('arrête les rappels'), null);
});
test('un rappel et une chose à retenir, dits sans les mots attendus', () => {
  for (const [t, x] of [['payer le loyer demain faut me le rappeler', 'payer le loyer demain'], ['j’ai peur d’oublier de payer le loyer demain à 9h', 'payer le loyer demain à 9h'], ['faut que je pense à payer le loyer demain', 'payer le loyer demain'], ['mets-moi une alerte pour payer le loyer demain', 'payer le loyer demain']]) assert.equal(Fil.rappelParle(t), `rappelle-moi de ${x}`, t);
  for (const t of ['j’ai oublié mon mot de passe', 'je pense à changer de métier', 'c’est quoi un rappel de vaccin']) assert.equal(Fil.rappelParle(t), null, t);
  for (const t of ['garde en tête que mon fils s’appelle Kevin', 'rettiens ca : mon fils s’appelle Kevin', 'je te confie un truc : mon fils s’appelle Kevin']) assert.equal(Fil.infoAGarder(t), 'mon fils s’appelle Kevin', t);
  assert.equal(Fil.infoAGarder('retiens que je préfère les réponses courtes'), null, 'une préférence suit son propre chemin'); assert.equal(Fil.infoAGarder('retiens ça'), null);
  assert.equal(Fil.dejaDit('commment s’appelle mon fils ?', ['mon fils s’appelle Kevin']), 'mon fils s’appelle Kevin'); assert.equal(Fil.dejaDit('comment s’appelle ma voisine ?', ['mon fils s’appelle Kevin']), null);
});

const D = await import('../src/discussion.mjs'), S = await import('../src/store.mjs'), A = await import('../src/artefacts.mjs');
const parler = async (...l) => { let r, nouvelle = true; for (const t of l) { r = await D.repondre(t, { nouvelle }); nouvelle = false; } return r; };
const rappels = () => S.cartes().filter(c => c.module === 'rappels' && c.statut === 'attente'), papier = r => A.lire(r.artefact.id).versions.at(-1).contenu;
test('le fil d’un rappel : l’heure d’abord oubliée, puis changée, et une seule carte', async () => {
  const avant = rappels().length; await parler('faut me rappeler de payer le loyer demain', 'mon vieux vers 9h30', 'ah non chhane pour 13 heures');
  const l = rappels(); assert.equal(l.length, avant + 1); const c = l.find(x => /loyer/i.test(x.donnees.objet)); assert.equal(new Date(c.donnees.quand).getHours(), 13);
});
test('le fil d’un papier : client changé, prix changé, « et mon truc là ? » y revient, sans deuxième papier', async () => {
  const a = await parler('il me faut un devis pour la boulangerie Petit, 7 robes à 22750 FCFA', 'pardon c’est Mme Ngo Bassa pas la boulangerie Petit', 'le client c’est Mme Ngo Bassa', 'finalement compte 23000 francs', 'il pleut des cordes ici', 'bon et mon truc là');
  const t = papier(a); assert.match(t, /Mme Ngo Bassa/); assert.doesNotMatch(t, /boulangerie/); assert.ok(contient(t, 161000), t);
  const b = await parler('une facture stp', 'il me fo une facture pour 3 pages web, 225 dollars chacune', 'mon adresse c’est 12 rue du Marché Yaoundé'); assert.ok(contient(papier(b), 675)); assert.match(papier(b), /12 rue du Marché/); assert.ok(A.lire(b.artefact.id).versions.length >= 3, 'le même papier, complété');
});
test('une phrase envoyée en trois fois est une seule phrase, et un travail avec son prix propose la facture', async () => {
  await parler('retiens ça :', 'mon anniversaire', 'c le 14 mars'); assert.match((await parler('c’est quand mon anniversaire ?')).texte, /14 mars/);
  const r = await parler('J’ai fait 4 jours de peinture a 180 dollars', 'pour Moussa Traoré. Il me faut la facture svp'); assert.ok(contient(papier(r), 720)); assert.match(papier(r), /Moussa Traoré/);
});
test('un début de phrase ne fait jamais planter Léo', async () => { for (const t of ['NOTE BIEN QUE MON', 'retiens que', 'n’oublie pas', '?', '...', 'souviens-toi : je']) assert.ok((await parler(t)).texte, t); });
test('une adresse injoignable (IPv6 sans IPv6) est refusée proprement : Léo ne se ferme pas', async () => {
  const { lookupFixe } = await import('../src/reseau.mjs'), { requeteVersIp } = await import('../src/sources.mjs');
  let tout_de_suite = true, trop_tot = null; await new Promise(ok => { lookupFixe('2606:4700::1111')('x.cm', { all: true }, () => { trop_tot = tout_de_suite; ok(); }); tout_de_suite = false; }); assert.equal(trop_tot, false);
  await assert.rejects(requeteVersIp({ url: 'https://exemple.invalid/', ip: '100::1', delaiMs: 1500 })); await new Promise(ok => setTimeout(ok, 50));
});
test('l’examen laisse passer les cinq moteurs libres de Léo, à leur adresse exacte, et rien d’autre chez eux', async () => {
  const { decider, MOTEURS_LIBRES } = await import('../src/essai.mjs'), source = readFileSync(new URL('../src/moteurs-libres.mjs', import.meta.url), 'utf8');
  const adresses = [...source.matchAll(/(?:outilMcp|demander)\('(https:\/\/[^']+)'/g)].map(m => m[1]); assert.equal(adresses.length, MOTEURS_LIBRES.size); assert.ok(adresses.length >= 5);
  for (const url of adresses) { assert.deepEqual([decider({ url, methode: 'POST' }).ok, decider({ url, methode: 'POST' }).type], [true, 'recherche'], url); assert.equal(decider({ url: `${url}/autre`, methode: 'POST' }).ok, false); assert.equal(decider({ url: url.replace('https:', 'http:'), methode: 'POST' }).ok, false); assert.equal(decider({ url, methode: 'DELETE' }).ok, false); }
});
test('« ce qui est ouvert » se cherche, même au pluriel ou après une phrase de trop', async () => {
  const { typeDeQuestion, requeteValable } = await import('../src/actualite.mjs');
  for (const t of ['les inscriptions à la fac sont encore possibles ?', 'il y a des bourses pour étudier au Canada', 'Voilà mon problème. Le concours de la fonction publique est ouvert ?']) assert.equal(typeDeQuestion(t), 'valable', t);
  assert.doesNotMatch(requeteValable('Voilà mon problème. Le concours de la fonction publique est ouvert ?'), /problème/); assert.equal(typeDeQuestion('qui a inventé la bourse'), null); assert.equal(typeDeQuestion('il y a des fautes dans mon texte'), null);
});

const { veutEtudier, precise, question } = await import('../src/etudes.mjs');
test('des bourses demandées sans le mot : une vraie recherche, affinée ensuite, jamais la mémoire d’un cerveau', async () => {
  for (const t of ['Je veux aller étudier à l’étranger mais j’ai zéro franc en poche, comment on fait ?', 'bourde pr etuider ailleurs sans argent', 'j’aimerais trop bouger pour mes études mais je suis fauché', 'trouve des bourses pour étudier au Canada', 'je cherche une bourse de master', 'je veux aller éudier à l’étranger mais j’ai zéro frnac', 'ma fille a eu son bac elle veut prtir au Canada faire médecine, il y a des bourses']) assert.ok(veutEtudier(t), t);
  for (const t of ['qui a inventé la bourse', 'la bourse a baissé aujourd’hui', 'écris une lettre de motivation pour une bourse', 'des cours gratuits de guitare', 'aide-moi à étudier ce chapitre', 'je pars en voyage au Maroc', 'mon école est loin']) assert.equal(veutEtudier(t), null, t);
  assert.equal(question({ pays: 'en Belgique', niveau: 'après le bac', domaine: 'en médecine' }), 'quelles bourses sont ouvertes en ce moment pour étudier en Belgique après le bac en médecine ?');
  assert.deepEqual(precise('au Canada. j’ai le bac'), { pays: 'au Canada', niveau: 'après le bac' }); assert.equal(precise('le Real a gagné'), null); assert.equal(precise('rappelle-moi mon master demain'), null);
  const r = await parler('bourse pr etudier ailleurs sans argent', 'en Belgique', 'médecine'); assert.match(r.reprise.question, /en Belgique en médecine/);
});
test('un mail demandé comme on parle devient un ordre clair, avec son vrai motif', () => {
  for (const [t, x] of [['faut que j’envoie un mail a mon patron : je veux mes congés en août', 'écris un mail à mon patron : je veux mes congés en août'], ['aide moi a dire a mon patron que je veux mes congés', 'écris un mail à mon patron : je veux mes congés'], ['je dois écrire à mon propriétaire pour la fuite d’eau, je sais pas comment tourner ça', 'écris un mail à mon propriétaire : la fuite d\'eau']]) assert.equal(Fil.courrierParle(t), x, t);
  for (const t of ['envoie un message à Paul : j’arrive', 'je dois écrire un livre', 'je dois écrire à ma sœur', 'je voudrais que tu écrives un mail à Marie, elle a oublié ses clés']) assert.equal(Fil.courrierParle(t), null, t);
});
test('l’examen accepte une réponse datée avec ses pages, et refuse toujours une réponse vague', async () => {
  const { juger } = await import('../eval/foule/foule.mjs'), { FONCTIONS } = await import('../eval/foule/fonctions.mjs'), f = FONCTIONS.find(x => x.id === 'ouvert'), v = (texte, sources = []) => juger(f, {}, { texte, sources }, { vrai: true }).ok;
  assert.equal(v('J’ai trouvé 8 pistes ouvertes. Directeur des soins : ouvert jusqu’au 19 février 2027 [1].', [{}]), true);
  assert.equal(v('Il existe des bourses, regarde les programmes [1].', [{}]), false); assert.equal(v('Des bourses sont ouvertes jusqu’au 19 février 2027 [1].'), false);
});

const Mail = await import('../src/ecrire/mail.mjs');
test('un mail : des cases pour le cerveau, l’adresse prise dans sa phrase, et un mail simple si le cerveau rate', async () => {
  const outils = { TEXTE: {}, liste: () => ({}), prenom: 'Awa' }, t = 'écris un mail à mon propriétaire : il y a une fuite d’eau dans la salle de bain';
  const bon = await Mail.ecrireMail(t, { ...outils, remplir: async (c, champs) => { assert.deepEqual(Object.keys(champs), ['objet', 'corps', 'destinataire', 'pieces']); assert.ok(c.includes(t)); return { objet: 'Objet : Fuite d’eau', corps: 'Bonjour,\n\nIl y a une fuite d’eau dans la salle de bain.\n\nAwa', destinataire: 'a@invente.com', pieces: ['photo fuite', 'rapport inspection'] }; } });
  assert.equal(bon.objet, 'Fuite d’eau'); assert.equal(bon.a, '', 'une adresse inventée par le cerveau n’est jamais gardée'); assert.deepEqual(bon.pieces, []);
  for (const remplir of [async () => null, async () => { throw new Error('délai'); }, async () => ({ objet: '', corps: 'Bonjour [Nom du propriétaire], voici une fuite dans la salle', destinataire: '', pieces: [] })]) { const x = await Mail.ecrireMail(t, { ...outils, remplir }); assert.match(x.corps, /^Bonjour,[\s\S]*fuite d'eau dans la salle de bain[\s\S]*Awa$/); }
  assert.equal(await Mail.ecrireMail('écris un mail', { ...outils, remplir: async () => null }), null);
  assert.equal((await Mail.ecrireMail('écris un mail à paul@exemple.cm pour dire que je serai en retard', { ...outils, remplir: async () => ({ objet: 'Retard', corps: 'Bonjour Paul, je serai en retard ce matin.', destinataire: 'Paul', pieces: [] }) })).a, 'paul@exemple.cm');
  assert.deepEqual(Mail.piecesDites('un mail pour postuler à un stage', ['CV', 'liste pièces']), ['CV']); assert.deepEqual(Mail.piecesDites('envoie ma facture en pièce jointe', ['facture']), ['facture']);
  assert.match(Mail.mailSimple('écris un mail à mon propriétaire : la fuite d’eau').corps, /au sujet de la fuite d'eau\./);
  const r = await parler('faut que j’envoie un mail a mon patron : je veux mes congés en août'); assert.match(papier(r), /congés en août/); assert.doesNotMatch(r.texte, /cerveau/);
});

test('« tu veux que je t’aide à écrire ce mail ? » n’est pas un mail prêt : le juge ne se laisse pas avoir', () => {
  const b = BUTS.find(x => x.id === 'mail-ecrire'), f = { re: /cong|aout/ }, v = (papier, ...dits) => b.obtenu({ papier, dits }, f) === true;
  assert.equal(v(null, 'Bonjour ! Tu veux que j’envoie un message à ton patron pour demander tes congés d’août ?'), false); assert.equal(v('Bonjour,\n\nJe veux mes congés en août.', ''), true); assert.equal(v(null, 'Voici : « Bonjour, je souhaite prendre mes congés en août. »'), true);
});
