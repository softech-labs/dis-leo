// L'atelier des dessins animés : le chiffre en grand, tes changements, la version filmée, le fichier rangé, les sources, la vie privée.
// Aucun réseau, aucun vrai cerveau. Les faits et les sites sont inventés.
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { mkdtempSync, mkdirSync, writeFileSync, readdirSync, existsSync } from 'node:fs';
import { join } from 'node:path';
import { tmpdir } from 'node:os';

const TMP = mkdtempSync(join(tmpdir(), 'leo-atelier-')), DIR = join(TMP, 'etat');
process.env.HOME = process.env.USERPROFILE = join(TMP, 'maison');
process.env.DISLEO_DIR = process.env.MANDAT_DIR = DIR;
process.env.MANDAT_RESEAU = 'hors-ligne';
mkdirSync(DIR, { recursive: true });
writeFileSync(join(DIR, 'config.json'), JSON.stringify({ ia: { fournisseur: 'aucune' } }));
const vraiFetch = globalThis.fetch, dehors = [];
globalThis.fetch = async (url, o) => { if (/^http:\/\/127\.0\.0\.1:(?!11434|1234|1337)\d+\/api\//.test(String(url))) return vraiFetch(url, o); if (!/^http:\/\/(?:127\.0\.0\.1|localhost)/.test(String(url))) dehors.push(String(url)); throw new TypeError('fetch failed'); };

const Sc = await import('../src/animation/scenario.mjs');
const At = await import('../src/animation/atelier.mjs');
const A = await import('../src/artefacts.mjs');
const S = await import('../src/sessions.mjs');
const Se = await import('../src/sens.mjs');
const D = await import('../src/discussion.mjs');

const TEXTES = ['Le vaccin prépare le corps à se défendre contre une maladie grave.', 'La variole a été déclarée éradiquée en 1980 dans le monde entier.', 'Edward Jenner a mis au point le premier vaccin en 1796.', 'Les anticorps reconnaissent le microbe et le bloquent.', 'La température descend à -80 °C pour garder certains vaccins.', 'Le rappel renforce la mémoire du système immunitaire.', 'Les cellules fabriquent des anticorps pendant plusieurs années.', 'La vaccination évite des millions de décès chaque année.'];
const FAITS = TEXTES.map((texte, i) => ({ n: i + 1, texte, source: { n: i + 1, url: `https://site${i + 1}.exemple/a`, titre: `Page ${i + 1}`, site: `site${i + 1}.exemple` } }));
const nouvelle = (plus = {}) => At.proposer({ question: 'Comment marche un vaccin ?', faits: FAITS, ...plus });
const citees = s => [...new Set(s.scenes.map(x => x.fait?.n).filter(Boolean))];

test('chiffreDe : le signe, la borne et l’intervalle restent, sinon rien', () => {
  for (const [t, c] of [['La température descend à -40 °C en hiver.', '−40 °C'], ['Il fait moins 40 °C la nuit.', '−40 °C'], ['Moins de 5 % des patients ont eu de la fièvre.', 'moins de 5 %'], ['Plus de 3 fois sur cinq', 'plus de 3 fois'], ['Entre 10 et 20 % des élèves échouent.', '10 à 20 %'], ['10 à 20 % des élèves', '10 à 20 %'], ['Le trajet dure 3 à 5 ans.', '3 à 5 ans'], ['Le taux passe de 12 % à 4 %.', '12 % à 4 %'], ['Entre −20 °C et 15 °C', '−20 °C à 15 °C'], ['jusqu’à 1 500 € par mois', 'jusqu’à 1 500 €'],
    ['jusqu’à 11 500 000 € par an', ''], ['20 personnes au moins sont venues', ''], ['Il ne dépasse pas 5 % du total', ''], ['Covid-19 : 5 % des cas', '5 %'], ['En 2020, 30 pays ont signé', '30 pays'], ['La variole a disparu dans les années 1970.', 'années 1970'], ['Dans les années 90, tout change.', 'années 90']]) assert.equal(Sc.chiffreDe(t), c, t);
  assert.ok(Sc.chiffreJuste('- 5 %'.replace(' ', ''), 'Il fait -5 % de mieux')); assert.ok(!Sc.chiffreJuste('40 °C', 'Il fait -40 °C')); assert.ok(!Sc.chiffreJuste('5 %', 'Moins de 5 % des cas')); assert.ok(Sc.chiffreJuste('100000', 'Il bat 100 000 fois')); assert.ok(!Sc.chiffreJuste('1970', 'Elle a disparu dans les années 1970')); assert.ok(Sc.chiffreJuste('années 1970', 'Elle a disparu dans les années 1970'));
});

test('La vue : le fait lu, mot pour mot, sous chaque phrase, et une marque stable', async () => {
  const v = await nouvelle(), id = v.scenario.id; assert.deepEqual(Object.keys(v), ['scenario', 'marque', 'artefact', 'video']); assert.match(v.marque, /^[0-9a-f]{24}$/);
  for (const x of v.scenario.scenes.slice(1)) assert.ok(TEXTES.includes(x.fait.texte));
  assert.equal((await At.valider(id)).marque, v.marque); assert.equal(At.vue(At.lire(id)).marque, v.marque, 'valider et ranger ne la changent pas');
  assert.notEqual(At.modifier(id, { format: 'haut' }).marque, v.marque); assert.equal(At.modifier(id, { format: 'large' }).marque, v.marque);
});

test('La phrase simple proposée : invisible dans la marque et le fichier rangé ; la prendre en fait une phrase à toi', async () => {
  const { scenario: s, marque } = await nouvelle(), id = s.id, plus = 'Une phrase plus simple, avec des mots en plus pour les gens.', a = At.lire(id), i = s.scenes.findIndex((x, k) => k && x.fait); a.scenario.scenes[i].simple = plus; writeFileSync(join(DIR, 'animations', `${id}.json`), JSON.stringify(a));
  assert.equal(At.vue(At.lire(id)).scenario.scenes[i].simple, plus); assert.equal(At.vue(At.lire(id)).marque, marque); const v = await At.valider(id), A = await import('../src/artefacts.mjs'); assert.ok(!JSON.stringify(A.lire(v.artefact.id)).includes('mots en plus'));
  const x = At.modifier(id, { scene: i, texte: plus }).scenario.scenes[i]; assert.equal(x.texte, plus); assert.equal(x.modifie, true); assert.equal(x.simple, undefined);
});

test('Une phrase changée : le titre et le chiffre suivent tes mots ; la phrase d’origine remise redevient celle de Léo', async () => {
  const { scenario: s } = await nouvelle(), id = s.id, i = s.scenes.findIndex(x => x.chiffre), avant = s.scenes[i];
  let x = At.modifier(id, { scene: i, texte: 'Mon chat pèse 4 kg et dort au soleil.' }).scenario.scenes[i]; assert.equal(x.modifie, true); assert.equal(x.chiffre, '4 kg'); assert.match(x.court, /^Mon chat/); assert.equal(x.fait.texte, avant.fait.texte);
  x = At.modifier(id, { scene: i, texte: avant.texte }).scenario.scenes[i]; assert.deepEqual(x, avant);
  // Un titre et un chiffre écrits par toi restent, même quand la phrase change en même temps.
  x = At.modifier(id, { scene: i, texte: 'Une maladie a disparu en 1980.', court: 'Adieu, la variole', chiffre: '1980' }).scenario.scenes[i]; assert.deepEqual([x.court, x.chiffre], ['Adieu, la variole', '1980']);
  x = At.modifier(id, { scene: i, chiffre: '1999' }).scenario.scenes[i]; assert.equal(x.modifie, true);
  // La liste entière, comme la page l'envoie : les cases pas touchées ne comptent pas comme tes choix.
  const l = At.lire(id).scenario.scenes; l[1] = { ...l[1], de: 1, texte: 'Rien à voir avec tout ça.' }; x = At.modifier(id, { scenes: l }).scenario.scenes[1]; assert.equal(x.modifie, true); assert.doesNotMatch(x.court, /vaccin/i); assert.equal(x.chiffre, '');
  const f = At.modifier(id, { scene: s.scenes.length - 1, texte: 'À retenir : le vaccin prépare le corps.' }).scenario.scenes.at(-1); assert.equal(f.court, 'À retenir'); assert.equal(f.modifie, undefined);
});

test('La question, déplacée puis remise en tête, ne devient pas « tes mots »', async () => {
  const { scenario: s } = await nouvelle(), ordre = s.scenes.map((_, i) => i); [ordre[0], ordre[1]] = [1, 0];
  At.modifier(s.id, { ordre }); assert.deepEqual(At.modifier(s.id, { ordre }).scenario.scenes, s.scenes);
});

test('Les sources : seulement celles des scènes, dans l’ordre d’apparition, même après un changement', async () => {
  const { scenario: s } = await nouvelle(), id = s.id; assert.deepEqual(s.sources.map(x => x.n), citees(s)); assert.ok(s.sources.length <= FAITS.length);
  let r = At.modifier(id, { retirer: 2 }).scenario; assert.deepEqual(r.sources.map(x => x.n), citees(r)); assert.ok(!r.sources.some(x => x.n === s.scenes[2].fait.n));
  r = At.modifier(id, { ordre: [0, 3, 2, 1, ...r.scenes.keys()].filter((x, k, l) => l.indexOf(x) === k) }).scenario; assert.deepEqual(r.sources.map(x => x.n), citees(r)); assert.equal(r.sources[0].n, r.scenes[1].fait.n);
  for (let i = 0; i < 3; i++) { r = (await At.refaire(id)).scenario; assert.deepEqual(r.sources.map(x => x.n), citees(r)); for (const x of r.sources) assert.equal(x.url, `https://site${x.n}.exemple/a`); }
});

test('La forme changée après ton oui : le fichier rangé la prend aussi, pas celui de la corbeille', async () => {
  const { scenario: { id } } = await nouvelle(), { artefact } = await At.valider(id), r = At.modifier(id, { format: 'haut' }); assert.equal(r.scenario.etat, 'valide'); assert.equal(r.artefact.id, artefact.id);
  const a = A.lire(artefact.id); assert.equal(a.versions.length, 2); assert.equal(a.meta.scenario.format, 'haut'); assert.equal(a.versions.at(-1).contenu, At.pageAutonome(a.meta.scenario)); assert.match(a.versions.at(-1).contenu, /max-width:480px/);
  At.modifier(id, { format: 'haut' }); assert.equal(A.lire(artefact.id).versions.length, 2, 'rien de changé : pas de version');
  A.supprimer(artefact.id); At.modifier(id, { format: 'large' }); assert.throws(() => A.lire(artefact.id), 'il reste à la corbeille');
});

const MP4 = Buffer.concat([Buffer.from([0, 0, 0, 24]), Buffer.from('ftypisom'), Buffer.alloc(5000, 7)]);
test('La vidéo : rattachée seulement à la version filmée (x-marque)', async () => {
  const { demarrer } = await import('../src/serveur.mjs'), { srv, jeton, url } = await demarrer({ port: 0, routines: false, vitrine: false });
  const envoyer = async (id, marque) => { const r = await vraiFetch(`${url}/api/animations/${id}/video`, { method: 'POST', headers: { 'x-mandat': jeton, ...(marque ? { 'x-marque': marque } : {}) }, body: MP4 }); return { code: r.status, ...(await r.json()) }; };
  try {
    const { scenario: { id } } = await nouvelle(), { marque } = await At.valider(id), a = await envoyer(id, marque); assert.equal(a.code, 200); assert.equal(a.ancien, undefined); assert.equal(At.vue(At.lire(id)).video.chemin, a.chemin);
    // La forme a changé pendant le film : la vidéo est rangée, sans devenir celle de l'animation.
    At.modifier(id, { format: 'haut' }); let b = await envoyer(id, marque); assert.equal(b.ancien, true); assert.ok(existsSync(b.chemin)); assert.equal(At.vue(At.lire(id)).video, null);
    // Une phrase a changé : la version filmée avait ton oui, elle est gardée aussi. La nouvelle attend ton oui.
    const c = At.modifier(id, { scene: 1, texte: 'Une tout autre phrase.' }); assert.equal(c.scenario.etat, 'a-valider'); b = await envoyer(id, marque); assert.equal(b.ancien, true); assert.equal(At.vue(At.lire(id)).video, null);
    for (const m of [null, c.marque, 'f'.repeat(24)]) assert.equal((await envoyer(id, m)).erreur, 'Valide d’abord le scénario.');
    // Sans en-tête : changée pendant l'envoi, elle n'est pas rattachée non plus.
    await At.valider(id); const flux = (async function* () { yield MP4.subarray(0, 100); At.modifier(id, { titre: 'Autre titre' }); yield MP4.subarray(100); })(); assert.equal((await At.enregistrerVideo(id, flux)).ancien, true); assert.equal(At.vue(At.lire(id)).video, null);
  } finally { srv.close(); }
});

test('Une discussion supprimée emporte ses dessins animés et leurs sons, rien d’autre', async () => {
  const s1 = S.creer().id, s2 = S.creer().id, a = (await nouvelle({ session: s1 })).scenario.id, b = (await nouvelle({ session: s2 })).scenario.id, sons = x => join(DIR, 'pieces', 'animations', x);
  for (const x of [a, b]) { mkdirSync(sons(x), { recursive: true }); writeFileSync(join(sons(x), 'son.wav'), 'x'); }
  const { artefact } = await At.valider(a); S.supprimer(s1);
  assert.throws(() => At.lire(a), At.Refus); assert.ok(!existsSync(sons(a))); assert.ok(At.lire(b)); assert.deepEqual(readdirSync(sons(b)), ['son.wav']); assert.equal(A.lire(artefact.id).id, artefact.id, 'le fichier rangé a sa propre corbeille');
  const r = await D.repondre(`artefact ${artefact.id} : mets plus de couleurs`, { nouvelle: true }); assert.equal(r.animation, undefined);
});

test('Une adresse avec un identifiant caché n’est jamais une source, et la page seule parle simplement', async () => {
  for (const u of ['https://banque.exemple@mechant.exemple/', 'https://moi:secret@a.exemple/', 'https://@a.exemple/', 'https://a.exemple\\@b.exemple', 'javascript:alert(1)', 'https://']) assert.equal(Sc.adresseSure(u), false, u);
  for (const u of ['https://a.exemple/@moi/article', 'https://a.exemple/?q=a@b.exemple']) assert.equal(Sc.adresseSure(u), true, u);
  const { scenario: s } = await nouvelle(), url = 'https://banque.exemple@mechant.exemple/', faux = { ...s, sources: s.sources.map((x, i) => (i ? x : { ...x, url })) }, h = At.pageAutonome(faux, { moteur: '' }); assert.ok(!h.includes('mechant')); assert.equal(Sc.nettoyer(faux).scenes[1].modifie, true);
  assert.deepEqual(Sc.faitsDe({ texte: `${TEXTES[0].slice(0, -1)} [1].`, sources: [{ n: 1, url, titre: 'x', site: 'x' }] }), []);
  const page = At.pageAutonome(s, { moteur: '' }); assert.doesNotMatch(page, /JavaScript/i); for (const x of s.scenes.slice(1)) assert.ok(page.includes(`« ${x.fait.texte} »`), 'le fait lu est sous la phrase');
});

test('Un sujet qui nomme quelqu’un attend ton clic ; un sujet du monde part tout seul', async () => {
  for (const t of ['la maladie de Paul Mbarga', 'la maladie de paul mbarga', 'Léa Ngo de Douala', 'le divorce de Brad Pitt', 'mon salaire']) assert.equal(Se.sujetPrive(t), true, t);
  for (const t of ['la photosynthèse', 'La photosynthèse', 'les volcans', 'l’histoire du Cameroun', 'la mort de l’étoile']) assert.equal(Se.sujetPrive(t), false, t);
  assert.equal(Se.sujetPrive('les nouvelles de OpenAI', { connu: true }), false); assert.equal(Se.sujetPrive('les nouvelles de Paul Mbarga', { connu: true }), true);
  dehors.length = 0; const r = await D.repondre('fais-moi une animation sur la maladie de Paul Mbarga', { nouvelle: true }); assert.equal(r.animation, undefined); assert.deepEqual(r.choix, ['Cherche des sources sur le web : la maladie de Paul Mbarga']); assert.deepEqual(dehors, []);
});

test('« une animation de bienvenue » n’est pas un sujet : Léo dit ce qu’il sait animer', async () => {
  for (const t of ['Fais une animation de bienvenue pour les nouveaux employés', 'crée une animation de chargement', 'fais une animation d’anniversaire']) { assert.equal(Sc.sujetAnimation(t), null, t); assert.equal(Sc.animationLibre(t), true, t); }
  for (const t of ['fais une animation de la photosynthèse', 'fais une animation du cycle de l’eau', 'fais une animation des volcans', 'fais une animation de Naruto', 'fais une animation de ça', 'fais une animation de mon logo', 'fais une animation d’un chat qui saute']) assert.equal(Sc.animationLibre(t), false, t);
  dehors.length = 0; const r = await D.repondre('Fais une animation de bienvenue pour les nouveaux employés', { nouvelle: true }); assert.match(r.texte, /Donne-moi un sujet/); assert.equal(r.animation, undefined); assert.deepEqual(dehors, []);
});
