// La simulation dessinée (public/animation-chiffres.js) : Noé, ses lieux, les huit formes de chiffres, les curseurs, et leur branchement.
// La vraie page (bouger un curseur, le film qui suit) se regarde dans un navigateur ; ici, tout ce qui se vérifie sans lui.
import test from 'node:test';
import assert from 'node:assert/strict';
import vm from 'node:vm';
import { readFileSync, mkdtempSync, mkdirSync, writeFileSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join, dirname } from 'node:path';
import { fileURLToPath } from 'node:url';

const DIR = mkdtempSync(join(tmpdir(), 'leo-simu-dessin-')); Object.assign(process.env, { DISLEO_DIR: DIR, MANDAT_DIR: DIR, MANDAT_RESEAU: 'hors-ligne' });
const At = await import('../src/animation/atelier.mjs'), Sc = await import('../src/animation/scenario.mjs'), Art = await import('../src/artefacts.mjs');
const RACINE = join(dirname(fileURLToPath(import.meta.url)), '..'), lire = (...p) => readFileSync(join(RACINE, ...p), 'utf8');
const CHIFFRES = lire('public', 'animation-chiffres.js'), MOTEUR = lire('public', 'animation.js'), PAGE = lire('public', 'animation-page.js'), html = lire('public', 'tableau.html'), serveur = lire('src', 'serveur.mjs');

// Une fausse toile qui note tout, mesure les lettres selon la taille de police, et refuse les nombres et les rayons impossibles.
function toile() {
  const notes = [], textes = [], etat = { globalAlpha: 1, font: '10px x', textAlign: 'left' }, pile = [], taille = () => Number(/(\d+(?:\.\d+)?)px/.exec(etat.font)[1]);
  const ctx = new Proxy(etat, { get: (o, k) => k === 'measureText' ? t => ({ width: String(t).length * taille() * .55 }) : k in o ? o[k] : (...a) => {
    for (const x of a) if (typeof x === 'number' && !Number.isFinite(x)) throw new Error(`${String(k)}(${a})`); if ((k === 'arc' && a[2] < 0) || (k === 'ellipse' && (a[2] < 0 || a[3] < 0))) throw new Error(`rayon négatif : ${String(k)}(${a})`);
    if (k === 'save') pile.push({ ...etat }); if (k === 'restore') { assert.ok(pile.length); Object.assign(etat, pile.pop()); } if (k === 'fillText') textes.push({ texte: a[0], x: a[1], y: a[2], t: taille(), ancre: etat.textAlign, l: String(a[0]).length * taille() * .55, a: etat.globalAlpha }); notes.push([k, ...a.filter(x => typeof x !== 'object')]); },
  set: (o, k, v) => { if (typeof v === 'number' && !Number.isFinite(v)) throw new Error(`${String(k)} = ${v}`); o[k] = v; notes.push([k, String(v)]); return true; } });
  return { ctx, notes, textes, pile };
}
const charger = () => { const c = vm.createContext({ Path2D: class { constructor(d) { assert.ok(!/NaN|undefined/.test(d)); this.d = d; } }, URL }); vm.runInContext(CHIFFRES, c); vm.runInContext(MOTEUR, c); return { K: c.LeoChiffres, A: c.LeoAnimation, c }; };
const G = 48_900_000_000, x46 = Array.from({ length: 46 }, (_, i) => 25 + i), courbe = f => x46.map((_, i) => Math.round(f(i)));
const DONNEES = {
  compteur: { type: 'compteur', nom: 'Le prix de vente', de: 0, a: G, note: 'Pas encore l’argent de Noé.' },
  cascade: { type: 'cascade', etapes: [{ nom: 'Prix', valeur: G, sens: 'total' }, { nom: 'La part des autres', valeur: G * .8, sens: 'moins' }, { nom: 'Impôt', valeur: G * .05, sens: 'moins' }, { nom: 'Pour Noé', valeur: G * .15, sens: 'reste' }] },
  parts: { type: 'parts', centre: '5,96 milliards $', parts: [54, 20, 14, 6, 5, 1].map((valeur, i) => ({ nom: `Boîte ${i + 1}`, valeur, montant: valeur * 1e7 })) },
  courbe: { type: 'courbe', x: x46, bande: true, reperes: [{ x: 25, nom: 'La vente' }, { x: 40, nom: 'Le don' }], series: [{ nom: 'Mauvaise', ton: 'bas', valeurs: courbe(i => 6e9 * Math.exp(-.4 * i)) }, { nom: 'Milieu', ton: 'milieu', valeurs: courbe(i => 6e9 + i * 1e8) }, { nom: 'Bonne', ton: 'haut', valeurs: courbe(i => 6e9 + i * 1e9) }] },
  compare: { type: 'compare', unite: '%', barres: [{ nom: 'La pire année', valeur: -43.8, ton: 'bas' }, { nom: 'La meilleure', valeur: 52.6, ton: 'haut' }, { nom: 'Rien', valeur: 0, ton: 'gris' }] },
  frise: { type: 'frise', etapes: [10, 25, 40, 55, 70].map(age => ({ age, nom: 'Une étape' })), ici: 1 },
  echelle: { type: 'echelle', petit: { nom: 'un million', valeur: 1e6 }, grand: { nom: 'L’argent de Noé', valeur: 5_960_000_000 } },
  liste: { type: 'liste', items: [{ nom: 'Garder une réserve', dessin: 'balance' }, { nom: 'Attendre' }], ici: 0 },
};
const ACTES = ['enfant', 'jeune', 'adulte', 'mur', 'age'], scene = (donnee, plus = {}) => ({ qui: 'leo', action: 'explique', decor: 'bureau', objet: 'rien', texte: 'Noé choisit, et son argent bouge.', court: 'Un titre', chiffre: '', fait: null, calcul: true, acte: 'jeune', etat: { age: 26, argent: 5_960_000_000 }, ...(donnee ? { donnee } : {}), ...plus });
const film = (scenes, plus = {}) => ({ titre: 'Noé', format: 'large', sources: [{ n: 1, url: 'https://a.org/x', titre: 'A', site: 'a.org' }], simulation: { v: 1, nom: 'Noé', devise: '$', resume: { ageDebut: 25, ageFin: 70 }, hypotheses: [] }, scenes, ...plus });

test('les huit formes du contrat se dessinent du début à la fin, dans les deux sens, sans nombre impossible, et rendent la toile', () => {
  const { K } = charger(); assert.equal([...K.FORMES].sort().join(), Object.keys(DONNEES).sort().join());
  for (const [nom, d] of Object.entries(DONNEES)) for (const haut of [false, true]) { const z = haut ? { x: 54, y: 250, l: 612, h: 400 } : { x: 528, y: 160, l: 688, h: 370 }; for (const k of [-1, 0, .01, .2, .5, .8, .99, 1, 3]) { const { ctx, notes, pile } = toile(); assert.equal(K.dessiner(ctx, z, d, k, { haut, t: 2 }), true); assert.ok(notes.length > 10, `${nom} ${k}`); assert.equal(pile.length, 0, nom); } }
  const { ctx } = toile(); assert.equal(K.dessiner(ctx, { x: 0, y: 0, l: 1, h: 1 }, { type: 'inconnu' }, 1), false); assert.equal(K.dessiner(ctx, { x: 0, y: 0, l: 1, h: 1 }, null, 1), false);
});

test('les textes restent dans leur place, lisibles au téléphone, même avec des noms et des nombres très longs', () => {
  const { K } = charger(), long = 'Une entreprise de services informatiques et de conseil', FC = 28_950_000_000_000, z = { x: 54, y: 250, l: 612, h: 400 };
  const cas = { ...DONNEES, compteur: { type: 'compteur', nom: long, de: 950, a: FC, note: long + long }, cascade: { type: 'cascade', etapes: DONNEES.cascade.etapes.map(e => ({ ...e, nom: long, valeur: e.valeur * 600 })) }, liste: { type: 'liste', items: Array.from({ length: 5 }, () => ({ nom: long + long })) }, frise: { type: 'frise', etapes: [10, 20, 30, 40, 50, 60].map(age => ({ age, nom: long })) }, parts: { type: 'parts', parts: [99, 1].map(valeur => ({ nom: long, valeur, montant: FC })) }, echelle: { type: 'echelle', petit: { nom: long, valeur: 3 }, grand: { nom: long, valeur: FC } } };
  for (const [nom, d] of Object.entries(cas)) for (const devise of ['$', 'FCFA']) { const { ctx, textes } = toile(); K.dessiner(ctx, z, d, 1, { haut: true, devise }); assert.ok(textes.length); for (const q of textes.filter(q => q.x > 20)) { const g = q.ancre === 'right' ? q.x - q.l : q.ancre === 'center' ? q.x - q.l / 2 : q.x; assert.ok(g >= z.x - 6 && g + q.l <= z.x + z.l + 8, `${nom} ${devise} dépasse : ${q.texte} (${Math.round(g)} → ${Math.round(g + q.l)})`); assert.ok(q.t >= 17, `${nom} trop petit : ${q.texte} ${q.t}`); } }
});

test('un nombre n’est jamais coupé, et il est juste à la fin', () => {
  const { K } = charger(), ecrit = (d, o = {}) => { const { ctx, textes } = toile(); K.dessiner(ctx, { x: 0, y: 0, l: 690, h: 370 }, d, 1, o); return textes.map(t => t.texte.replace(/[\u00a0\u202f]/g, ' ')).join(' | '); };
  assert.match(ecrit(DONNEES.compteur), /48,9 milliards \$/); assert.match(ecrit(DONNEES.cascade), /− 39,1 milliards \$/); assert.match(ecrit(DONNEES.parts), /54 %.*1 %/); assert.match(ecrit(DONNEES.compare), /−43,8 %.*52,6 %/); assert.match(ecrit(DONNEES.echelle), /5 960 carrés = l’argent de Noé/); assert.match(ecrit(DONNEES.courbe), /51 milliards \$/); assert.match(ecrit(DONNEES.frise), /25 ans.*70 ans/);
  for (const [n, d, t] of [[5_960_000_000, '$', '5,96 milliards $'], [12_000_000, '€', '12 millions €'], [850_000, 'FCFA', '850 000 FCFA'], [1_500_000_000, '$', '1,5 milliard $'], [0, '$', '0 $'], [-2_000_000, '$', '−2 millions $'], [100_000_000, '$', '100 millions $']]) assert.equal(K.argent(n, d).replace(/[\u00a0\u202f]/g, ' '), t);
});

test('Noé vieillit : cinq allures différentes, douze humeurs, et toujours la même image pour le même instant', () => {
  const { K } = charger(); assert.equal([...K.ACTES].join(), ACTES.join()); const vus = new Set(); const image = (a, h, t) => { const { ctx, notes, pile } = toile(); K.noe(ctx, 300, 560, 400, a, t, h); assert.equal(pile.length, 0); return JSON.stringify(notes); };
  for (const a of ACTES) { for (const h of K.HUMEURS) for (const t of [0, .7, 3.9, 60]) assert.ok(image(a, h, t).length > 2000, `${a} ${h}`); vus.add(image(a, 'calme', 1)); assert.equal(image(a, 'marche', 1.3), image(a, 'marche', 1.3)); assert.notEqual(image(a, 'marche', 1.3), image(a, 'marche', 1.5), 'il bouge'); }
  assert.equal(vus.size, 5); assert.deepEqual([5, 20, 35, 50, 70].map(K.acteDe), ACTES); assert.ok(image('inconnu', 'inconnue', 1));
});

test('le lieu et l’humeur suivent ce que dit la scène', () => {
  const { K } = charger(), s = (court, texte, plus = {}) => scene(null, { court, texte, ...plus }), sans = { etat: { age: 21, argent: 0 } };
  for (const [x, lieu, humeur] of [[s('Voici Noé', 'À 25 ans, il vend son entreprise.', { action: 'salue' }), 'chambre', 'salue'], [s('L’idée', 'Noé crée un outil. S’il perd, il recommence.', sans), 'chambre', 'travaille'], [s('Des investisseurs arrivent', 'Il vend des morceaux.', sans), 'equipe', 'serre'], [s('Il vend', 'Une grande société paie.'), 'signature', 'serre'], [s('Et si une crise arrivait ?', 'Il lui resterait la moitié.'), 'maison', 'inquiet'], [s('Il répartit son argent', 'Si une case tombe, les autres compensent.'), 'maison', 'reflechit'], [s('Il donne une part', 'À 40 ans, il donne 10 %.'), 'fondation', 'content'], [s('La pire année', 'Noé a peur, mais il ne vend pas.'), 'maison', 'inquiet']]) { assert.equal(K.lieuDe(x), lieu, x.court); assert.equal(K.humeurDe(x), humeur, x.court); }
  assert.ok(K.suite(s('Il répartit son argent', 'a'), s('À quoi ça ressemble ?', 'b')), 'même lieu, même âge : pas de rideau'); assert.ok(!K.suite(s('Il vend', 'a'), s('Il répartit son argent', 'b'))); assert.ok(!K.suite(scene(null), scene(null, { acte: 'age' })));
});

test('le film d’une simulation : bandeau, avertissement et « Calcul de Léo » à l’écran, deux formats, sans mélange avec la bulle', () => {
  const { A } = charger(), l = Object.values(DONNEES);
  for (const format of ['large', 'haut']) { const s = film([scene(null, { etat: undefined, action: 'salue', calcul: false }), ...l.map((d, i) => scene(d, { acte: ACTES[i % 5], etat: { age: 25 + i * 6, argent: 1e9 * (i + 1) }, qui: ['leo', 'robot', 'humain'][i % 3], ...(i === 2 ? { calcul: undefined, fait: { n: 1, texte: 'x' }, dit: true } : {}) })), scene(null, { action: 'marche' })], { format }), pl = A.plan(s), [L, H] = A.TAILLES[format];
    for (const t of [0, 1.9, ...pl.scenes.flatMap(p => [p.debut + .01, p.debut + .6, p.voix + .5, p.finVoix, p.finGestes, p.fin - .01]), pl.finScenes + .5, pl.duree]) { const { ctx, notes, pile } = toile(); A.dessiner(ctx, L, H, t, s, pl); assert.ok(notes.length > 60); assert.equal(pile.length, 0); }
    s.scenes.forEach((x, i) => { const { ctx, textes } = toile(); A.dessiner(ctx, L, H, pl.scenes[i].finGestes, s, pl); const dit = textes.map(q => q.texte).join(' | '); assert.match(dit, /Personnage inventé · calcul, pas un conseil/); assert.doesNotMatch(dit, /Dessin simplifié/); if (x.etat) assert.match(dit, new RegExp(`Noé, ${x.etat.age} ans`)); if (x.calcul && x.donnee?.type !== 'liste') assert.match(dit, /Calcul de Léo/); else if (x.fait) { assert.match(dit, /À lire 1 · a\.org/); assert.doesNotMatch(dit, /Calcul de Léo/); } });
    const { ctx, textes } = toile(); A.dessiner(ctx, L, H, pl.duree, s, pl); assert.match(textes.map(q => q.texte).join(' '), /ne disent pas l’avenir.*pas un conseil/); }
});

test('le bandeau glisse de l’argent d’avant à celui de maintenant', () => {
  const { K } = charger(), dit = k => { const { ctx, textes } = toile(); K.bandeau(ctx, 1280, 720, { age: 25, argent: 1e9 }, { age: 35, argent: 3e9 }, k, { devise: '$', nom: 'Noé', ageDebut: 25, ageFin: 70 }); return textes.map(t => t.texte).join(' '); };
  assert.match(dit(0), /Noé, 25 ans 1 milliard \$/); assert.match(dit(.5), /Noé, 30 ans 2 milliards \$/); assert.match(dit(1), /Noé, 35 ans 3 milliards \$/);
  const { ctx } = toile(); assert.equal(K.bandeau(ctx, 1280, 720, null, null, 1), 0); assert.ok(K.bandeau(ctx, 720, 1280, null, { age: 70, argent: 0 }, 1) > 0);
});

test('sans animation-chiffres.js, un scénario de simulation se dessine quand même à l’ancienne', () => { const c = vm.createContext({ Path2D: class {}, URL }); vm.runInContext(MOTEUR, c); const s = film(Object.values(DONNEES).map(d => scene(d))), pl = c.LeoAnimation.plan(s), { ctx, notes } = toile(); c.LeoAnimation.dessiner(ctx, 1280, 720, pl.scenes[2].finVoix, s, pl); assert.ok(notes.length > 60); });

test('les valeurs au clavier et les curseurs en grandes sommes', () => {
  const { K } = charger(); for (const [t, u, v] of [['48,9 milliards $', 'argent', 48.9e9], ['2 500 000', 'argent', 2.5e6], ['12 M', 'argent', 12e6], ['850 000 FCFA', 'argent', 850000], ['1.5 million d’euros', 'argent', 1.5e6], ['25 ans', 'ans', 25], ['23,8 %', '%', 23.8], ['6 mois', 'mois', 6], ['abc', 'argent', null], ['', '%', null]]) assert.equal(K.lireValeur(t, u), v, t);
  const h = { valeur: 48.9e9, min: 1e5, max: 1e12, echelle: 'log' }; assert.equal(K.versValeur(h, 0), 1e5); assert.equal(K.versValeur(h, 1000), 1e12); assert.ok(Math.abs(K.versValeur(h, K.versPos(h)) / h.valeur - 1) < .05); assert.equal(K.versValeur({ min: 0, max: 100, valeur: 5 }, '42'), 42); assert.equal(K.versPos({ ...h, min: 0, valeur: 0 }), 0);
  let avant = 0; for (let p = 0; p <= 1000; p += 25) { const v = K.versValeur(h, p); assert.ok(v >= avant); avant = v; }
});

// Un faux calcul, du même contrat que public/simulation.js : il suffit pour vérifier le chemin des curseurs.
const HYP = [{ id: 'part', nom: 'Sa part', valeur: 20, unite: '%', min: 1, max: 100, pas: 1, origine: 'choix', aide: 'Le reste est aux autres.' }], FAUX = { SOURCES: [{ n: 1, url: 'https://a.org/x', titre: 'A', site: 'a.org' }], titre: s => `Noé garde ${s.hypotheses[0].valeur} %`, changer: (s, id, v) => ({ ...s, hypotheses: s.hypotheses.map(h => (h.id === id ? { ...h, valeur: Math.min(h.max, Math.max(h.min, v)), origine: 'toi' } : h)) }), scenes: s => [1, 2, 3].map(i => scene({ type: 'compteur', nom: 'x', de: 0, a: s.hypotheses[0].valeur * i }, { texte: `Phrase ${i} avec ${s.hypotheses[0].valeur} %.` })) };
test('un curseur bougé récrit le film avec le même calcul ; « remettre » rend les chiffres du début ; le reste est refusé', () => {
  const sim = { v: 1, hypotheses: HYP }, s = { titre: 'Noé garde 20 %', simulation: sim, sources: [], scenes: [] }, n = At.scenarioChange(s, { id: 'part', valeur: 35 }, FAUX);
  assert.equal(n.simulation.hypotheses[0].valeur, 35); assert.equal(n.titre, 'Noé garde 35 %'); assert.match(n.scenes[0].texte, /35 %/); assert.equal(s.simulation.hypotheses[0].valeur, 20, 'l’ancien ne bouge pas'); assert.equal(At.scenarioChange({ ...s, titre: 'Mon titre' }, { id: 'part', valeur: 35 }, FAUX).titre, 'Mon titre');
  assert.equal(At.scenarioChange(n, { remettre: true }, FAUX, sim).simulation.hypotheses[0].valeur, 20); assert.equal(At.scenarioChange(s, { id: 'part', valeur: 1e9 }, FAUX).simulation.hypotheses[0].valeur, 100);
  for (const p of [{ id: 'inconnu', valeur: 1 }, { id: 'part' }, { id: 'part', valeur: 'douze' }, { id: 'part', valeur: NaN }, { id: { x: 1 }, valeur: 2 }, {}, null, { remettre: 'oui' }]) assert.throws(() => At.scenarioChange(s, p, FAUX), At.Refus); assert.throws(() => At.scenarioChange({ scenes: [] }, { id: 'part', valeur: 2 }, FAUX), /pas de chiffres/);
});

test('la route existe, et refuse un dessin animé qui n’a pas de chiffres', async () => {
  const id = 'essai-simu-1', s = Sc.nettoyer(film([1, 2, 3].map(i => scene(null, { texte: `Phrase ${i}.`, acte: undefined })), { id, simulation: undefined })); mkdirSync(join(DIR, 'animations'), { recursive: true }); writeFileSync(join(DIR, 'animations', `${id}.json`), JSON.stringify({ v: 1, id, scenario: { ...s, id }, faits: [] }));
  const appeler = async (method, corps) => { let r; await At.router({ method, headers: {} }, new URL(`http://x/api/animations/${id}/hypotheses`), (code, o) => { r = { code, ...o }; }, async () => corps); return r; };
  const garde = globalThis.LeoSimulation; globalThis.LeoSimulation = FAUX; try { assert.equal((await appeler('GET')).code, 405); const r = await appeler('POST', { id: 'part', valeur: 12 }); assert.equal(r.code, 400); assert.match(r.erreur, /pas de chiffres/); } finally { if (garde) globalThis.LeoSimulation = garde; else delete globalThis.LeoSimulation; }
});

test('des réglages à la suite restent une seule version du fichier', () => {
  const a = Art.creer({ contenu: '<!DOCTYPE html><p>0</p>', titre: 'x', deLeo: true }), v = (n, note, groupe) => Art.nouvelleVersion(a.id, `<!DOCTYPE html><p>${n}</p>`, note, null, { deLeo: true, groupe });
  v(1, 'Chiffres changés', true); v(2, 'Chiffres changés', true); v(3, 'Chiffres changés', true); assert.equal(Art.lire(a.id).versions.length, 2); assert.match(Art.lire(a.id).versions.at(-1).contenu, />3</); v(4, 'Scénario modifié', false); v(5, 'Chiffres changés', true); assert.equal(Art.lire(a.id).versions.length, 4); assert.match(Art.lire(a.id).versions[0].contenu, />0</, 'la première reste');
});

test('la page seule : le calcul, le dessin et les curseurs dedans, dans le bon ordre, impossibles à casser', () => {
  const s = film([scene(DONNEES.liste), scene(DONNEES.courbe), scene(null)], { id: 'essai-simu-2' }), gardee = Sc.nettoyer(s).simulation, h = At.pageAutonome(s, { moteur: 'var a=1;', chiffres: 'var b="</script><!--";', simulation: 'var c=3;' }); assert.equal(h.match(/<script>/g).length, h.match(/<\/script>/g).length);
  if (Sc.nettoyer(s).scenes[0].donnee) assert.ok(h.indexOf('var b=') > 0 && h.indexOf('var b=') < h.indexOf('var a=1;'), 'chargé avant animation.js');
  if (gardee) { assert.ok(h.indexOf('var c=3;') < h.indexOf('var b=')); assert.match(h, /<div id="chiffres">/); assert.match(h, /panneau\(/); }
  const nue = At.pageAutonome({ ...s, simulation: undefined, scenes: s.scenes.map(({ donnee, acte, etat, calcul, ...x }) => x) }, { moteur: 'var a=1;' }); assert.equal(nue.match(/<script>/g).length, 2, 'un film ordinaire ne grossit pas'); assert.doesNotMatch(nue, /chiffres/);
  assert.deepEqual(Object.keys(At.dessinsUtiles({ scenes: [{ donnee: { type: 'liste', items: [{ dessin: 'bank' }, { dessin: 'inconnu-du-tout' }] } }] })), ['bank']);
});

test('branchement : fichiers servis, chargés dans l’ordre, curseurs posés sous le scénario et sous le film', () => {
  const ou = n => html.indexOf(`<script src="/${n}?v=`); assert.ok(ou('animation-scene.js') > 0 && ou('simulation.js') < ou('animation-chiffres.js') && ou('animation-chiffres.js') < ou('animation.js') && ou('animation.js') < ou('animation-page.js') && ou('simulation.js') > 0);
  assert.match(serveur, /STATIQUES\['\/animation-chiffres\.js'\] = STATIQUES\['\/simulation\.js'\]/); assert.equal(PAGE.match(/poserCurseurs\(zc,/g).length, 2); assert.match(PAGE, /Calcul de Léo, avec les chiffres ci-dessous/); assert.match(PAGE, /animations\/\$\{id\}\/hypotheses/);
});

test('animation-chiffres.js : ni écriture HTML, ni réseau, ni hasard, ni violet ni jaune vif, et des mots simples', () => {
  const code = CHIFFRES.split('\n').filter(l => !l.trim().startsWith('//')).join('\n'); assert.ok(!/innerHTML|insertAdjacentHTML|outerHTML|document\.write|\beval\(|new Function|fetch\(|XMLHttp|Math\.random|Date\.now|shadowBlur|\.filter\s*=/.test(code)); assert.ok(!/^\s*(import|export)\b/m.test(code));
  assert.ok(![...CHIFFRES.matchAll(/#([0-9a-f]{6})\b/gi)].some(([, h]) => { const [r, g, b] = [0, 2, 4].map(i => parseInt(h.slice(i, i + 2), 16)); return b > g + 45 && r > g + 25 || r > 225 && g > 195 && b < 90; }));
  const css = CHIFFRES.slice(CHIFFRES.indexOf("const STYLE = '"), CHIFFRES.indexOf("';", CHIFFRES.indexOf("const STYLE = '"))); assert.ok(css.length > 1000 && !/#[0-9a-f]{3,8}\b|rgba?\(|hsl/i.test(css)); assert.ok((css.match(/min-height:44px/g) || []).length >= 4, 'assez grand pour un doigt');
  assert.match(code, /'Personnage inventé\. Les années passées ne disent pas l’avenir\. C’est un calcul, pas un conseil\.'/); assert.ok(!/tu dois|il faut investir/i.test(code));
});
