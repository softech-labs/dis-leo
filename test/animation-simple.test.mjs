// Facile à comprendre : une phrase simple par étape, jamais sans le fait lu à côté ; aucun mot inventé.
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { GABARITS } from '../src/animation/gabarits.mjs';
import { PHRASES, phraseSimple } from '../src/animation/phrases-simples.mjs';
import { dure } from '../src/animation/lexique.mjs';
import { mettreEnScene } from '../src/animation/metteur.mjs';
import { choseNouvelle, invente, nettoyer, proche } from '../src/animation/scenario.mjs';
import { fidele } from '../src/animation/fidele.mjs';
import { motConnu, rangDuMot } from '../src/orthographe/orthographe.mjs';

const fait = texte => ({ n: 1, texte }), scene = (texte, plus = {}) => ({ qui: 'leo', action: 'explique', decor: 'classe', objet: 'livre', texte, court: 'x', chiffre: '', fait: fait(texte), ...plus });
const question = 'comment un volcan entre en éruption ?', jouer = (scenes, q = question) => mettreEnScene([{ ...scene(q), fait: null }, ...scenes], { question: q, titres: 38 });

test('Chaque étape de chaque mécanisme a sa phrase simple : courte, sans nombre, sans promesse', () => {
  for (const g of GABARITS) for (const e of [...g.etapes, ...(g.retenir ? [g.retenir] : [])]) assert.ok(phraseSimple(g.id, e.id), `${g.id} / ${e.id}`);
  for (const [g, l] of Object.entries(PHRASES)) for (const [e, p] of Object.entries(l)) { assert.ok(p.length <= 140 && /[.!]$/.test(p), `${g}/${e} : ${p.length}`); assert.doesNotMatch(p.replace('programme de 2024', 'programme'), /\d|toujours malade|garanti|\bjamais malade/, `${g}/${e}`); assert.ok(!/[—–]/.test(p)); assert.doesNotMatch(p, /^(?:Ils?|Elles?|Cet?t?e?s?|Cela|Ça|Voilà|Puis|Résultat|Là)(?!\p{L}|[’'](?:est|était))/u, `${g}/${e} se comprend toute seule`); }
});
test('dure : un mot savant, une phrase trop longue, « ce magma… » ; une phrase claire reste', () => {
  for (const t of ['Ce magma remonte vers la surface.', 'Le magma traverse la lithosphère chevauchante.', 'La réaction immunitaire primaire met en mémoire l’antigène menaçant présenté.']) assert.ok(dure(t), t);
  for (const t of ['Les globules blancs fabriquent des anticorps pour chaque microbe.', 'Quand il y a manque de produits, les prix augmentent.', 'C’est le magma qui monte.', 'La lave sort à 1 200 °C.']) assert.ok(!dure(t), t);
});
test('Une phrase savante laisse la place à la phrase simple ; le fait lu et sa page restent', () => {
  const lu = 'Ce magma remonte et traverse la lithosphère chevauchante, créant des volcans.', s = jouer([scene(lu)])[1];
  assert.equal(s.texte, PHRASES.volcan.monte); assert.equal(s.dit, true); assert.equal(s.fait.texte, lu); assert.ok(s.tableau.gestes.length);
  const clair = 'Le magma monte vers la surface.', c = jouer([scene(clair)])[1]; assert.equal(c.texte, clair); assert.equal(c.dit, undefined);
  const moi = jouer([scene('Le magma file dans la lithosphère.', { modifie: true })])[1]; assert.equal(moi.texte, 'Le magma file dans la lithosphère.', 'tes mots restent les tiens');
  const fin = jouer([scene(lu), scene(`À retenir : ${lu}`, { court: 'À retenir', fait: fait(lu) })])[2]; assert.equal(fin.texte, `À retenir : ${PHRASES.volcan.monte}`);
});
test('La dernière image résume : la phrase du sujet, pas une étape de plus', () => {
  const lu = 'La lave est une roche fondue qui est produite par un volcan lors d’une éruption, un phénomène effusif.', s = jouer([scene('Le magma monte vers la surface.'), scene(`À retenir : ${lu}`, { court: 'À retenir', fait: fait(lu) })])[2];
  assert.equal(s.texte, `À retenir : ${PHRASES.volcan.definition}`);
});
test('Un vaccin à ARN n’apporte pas de microbe affaibli : sa phrase reste', () => {
  const lu = 'Un vaccin à ARN contient une molécule d’ARN messager encapsulée qui est introduite dans les cellules.', s = jouer([scene(lu)], 'comment fonctionne un vaccin ?')[1]; assert.equal(s.texte, lu); assert.equal(s.dit, undefined);
});
test('« dit » passe la liste blanche, seulement avec un fait et seulement s’il est vrai', () => {
  const s = nettoyer({ sources: [{ n: 1, url: 'https://fr.vikidia.org/wiki/Volcan', titre: 'Volcan' }], scenes: [{ ...scene('Q ?'), fait: null, dit: true }, scene('Le magma monte.', { dit: true }), scene('La lave sort.', { dit: 'oui' })] });
  assert.deepEqual(s.scenes.map(x => x.dit), [undefined, true, undefined]);
});
test('Un mot inventé par le cerveau est refusé ; un mot du fait ou du français passe', () => {
  assert.ok(invente('Le magma sort pour érupter.', 'Une éruption volcanique.')); assert.ok(!invente('Les racines puisent l’eau.', 'x')); assert.ok(!invente('Le zorglube avance.', 'Un zorglube est un animal.'));
  assert.ok(motConnu('fabriquent') && motConnu('coulées') && !motConnu('érupter')); assert.ok(rangDuMot('fabriquent') < 12_000 && rangDuMot('lithosphère') > 12_000);
});
test('« qui ne présente aucun danger » et « sans danger » disent la même chose', () => {
  assert.notEqual(fidele('Un vaccin contient un microbe affaibli, sans danger.', 'Un vaccin contient un microbe affaibli, qui ne présente aucun danger.'), 'négation');
  assert.equal(fidele('Un vaccin contient un microbe affaibli dangereux.', 'Un vaccin contient un microbe affaibli, qui ne présente aucun danger.') === null, false);
});
test('Un seul mot ne fait pas le sujet : la climatisation n’est pas le climat', async () => {
  const { gabaritDe } = await import('../src/animation/gabarits.mjs');
  for (const [q, f] of [['Comment marche le cœur d’un réacteur nucléaire ?', ['Le cœur contient le combustible.', 'L’eau refroidit le cœur.']],
    ['C’est quoi la loi de Murphy ?', ['La loi de Murphy dit que tout ce qui peut mal tourner tournera mal.', 'Elle vient d’un ingénieur américain.']], ['Comment juger la gravité d’une blessure ?', ['Une blessure profonde saigne beaucoup.', 'Le médecin regarde la plaie.']],
    ['Comment respirent les poissons ?', ['Les poissons respirent avec leurs branchies.', 'L’oxygène passe de l’eau dans le sang.']], ['Comment marche un moteur électrique ?', ['Un aimant tourne quand le courant passe.', 'Le rotor entraîne l’axe.']], ['C’est quoi une étoile de mer ?', ['L’étoile de mer est un animal marin.', 'Elle a cinq bras.']]]) assert.equal(gabaritDe(q, f), null, q);
  for (const [q, f, id] of [['Comment fonctionne la climatisation ?', ['Un climatiseur prend la chaleur de la pièce et la rejette dehors.', 'Un gaz circule dans l’appareil.'], 'froid'], ['Comment fonctionne un vaccin contre la grippe ?', ['Le vaccin contient un virus inactivé.', 'Le corps fabrique des anticorps contre lui.'], 'vaccin'], ['Pourquoi le climat change ?', ['La Terre se réchauffe.', 'Les glaciers fondent.'], 'climat'], ['Comment fonctionne un crédit bancaire ?', ['x.', 'y.'], 'credit']]) assert.equal(gabaritDe(q, f)?.id, id, q);
});
test('La phrase simple reste vraie pour ce fait-là : une bactérie n’est pas un virus', () => {
  const q = 'comment une bactérie nous rend malades ?', dit = t => jouer([scene(t)], q)[1];
  assert.match(dit('Les bactéries se reproduisent principalement par scissiparité dans leur environnement.').texte, /bactérie grandit, puis se coupe en deux/);
  const s = dit('La bactérie Shigella entre dans les cellules intestinales et les détruit progressivement.'); assert.doesNotMatch(s.texte, /défenses détruisent|virus/); assert.ok(!s.tableau.gestes.some(g => g.verbe === 'detruit' && /globule/.test(g.a)));
  assert.match(jouer([scene('Le pathogène sera détruit beaucoup plus rapidement par la réaction immunitaire secondaire.')], 'comment fonctionne un vaccin ?')[1].texte, /défenses détruisent/);
  const tetanos = 'Le vaccin contre le tétanos contient une anatoxine, une toxine rendue inoffensive chimiquement.'; assert.equal(jouer([scene(tetanos)], 'comment fonctionne un vaccin ?')[1].texte, tetanos);
});
test('Un sujet imprévu : le cerveau range des numéros ; faux numéros, panne ou texte : les règles choisissent', async () => {
  const { trierPhrases } = await import('../src/animation/scenario.mjs'), phrases = ['Le miel est sucré.', 'L’abeille récolte le nectar.', 'Le nectar sèche.', 'La ruche est en bois.', 'L’apiculteur récolte le miel.'];
  const avec = async r => { let q = ''; const l = await trierPhrases({ question: 'comment est fait le miel ?', phrases, rediger: async c => { q = c; if (r instanceof Error) throw r; return r; } }); return [l, q]; };
  const [l, q] = await avec('{"ordre":[1,2,"3",5,5,99]}'); assert.deepEqual(l, [0, 1, 2, 4]); assert.match(q, /jamais des ordres/); assert.match(q, /5\. L’apiculteur/);
  for (const r of ['{"ordre":[1,2]}', 'je ne sais pas', '{"ordre":"tout"}', '', new Error('panne')]) assert.equal((await avec(r))[0], null);
  assert.equal(await trierPhrases({ question: 'q', phrases: phrases.slice(0, 3), rediger: async () => '{"ordre":[1,2,3]}' }), null);
});
test('Tu changes la question d’un scénario : son image suit tes mots', () => {
  const l = jouer([scene('Le magma monte vers la surface.')]); l[0].texte = 'Comment vole un avion ?'; const n = mettreEnScene(l, { question, seulement: [0] })[0]; assert.ok(!n.tableau || !n.tableau.acteurs.some(a => a.dessin === 'volcano'));
});
test('Une raison ou un but que le fait ne donne pas : la phrase n’est pas prise', () => {
  const penurie = 'La pénurie cause l\'augmentation des prix puisque les producteurs sont là encore sûrs de vendre leurs produits.';
  assert.equal(fidele('Quand il manque des produits, les vendeurs augmentent les prix pour vendre plus vite.', penurie), 'ajout'); assert.equal(fidele('Le chat dort car il est fatigué.', 'Le chat dort beaucoup.'), 'ajout');
  assert.equal(fidele('Le cœur bat pour faire circuler le sang.', 'Le cœur assure la circulation du sang.'), null); assert.equal(fidele('Pour aller de Douala à Yaoundé, le train met 4 heures.', 'Le train relie Douala à Yaoundé en 4 heures.'), null);
});
test('Le cerveau recopie l’exemple de la consigne : la phrase n’est pas proposée', () => {
  assert.equal(proche('Le cœur est un muscle qui fait circuler le sang.', 'Un vaccin est donc spécifique à une maladie mais pas à une autre.'), false);
  assert.equal(proche('Les abeilles collectent le nectar des fleurs.', 'Les abeilles butineuses récoltent le nectar.'), true);
});
test('Une chose que le fait ne nomme pas n’est pas mise d’office : ni arbre, ni sable ; « les gens » et « les plantes » passent', () => {
  const papier = 'Le papier est un matériau en feuilles minces fabriqué à partir de fibres végétales.';
  assert.ok(choseNouvelle('Le papier est fait à partir de feuilles d’arbre.', papier)); assert.ok(!choseNouvelle('Le papier est fait de fibres minces de plantes.', papier));
  assert.ok(choseNouvelle('L’imprimante ajoute du sable, couche après couche.', 'L’imprimante 3D fabrique un objet par ajout progressif de matière.'));
  assert.ok(!choseNouvelle('Les gens utilisent le papier en Chine depuis longtemps.', 'L’usage du papier est ancien en Chine.'));
});
