// « Explication animée détaillée » : le scénario (faits sourcés, filet sans cerveau, relecture), le rangement, les routes, la discussion.
// Aucun réseau, aucun vrai cerveau : moteurs, pages et Ollama sont simulés. Les faits et les sites sont inventés.
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { mkdtempSync, mkdirSync, writeFileSync, readFileSync, readdirSync, existsSync } from 'node:fs';
import { EventEmitter } from 'node:events';
import { syncBuiltinESMExports } from 'node:module';
import { join, dirname, basename } from 'node:path';
import { tmpdir } from 'node:os';
import dns from 'node:dns/promises';
import https from 'node:https';

const TMP = mkdtempSync(join(tmpdir(), 'leo-animation-')), DIR = join(TMP, 'etat');
process.env.HOME = process.env.USERPROFILE = join(TMP, 'maison');
process.env.DISLEO_DIR = process.env.MANDAT_DIR = DIR;
process.env.MANDAT_RESEAU = 'bonne';
mkdirSync(DIR, { recursive: true });
const regler = ia => writeFileSync(join(DIR, 'config.json'), JSON.stringify({ ia }));
regler({ fournisseur: 'aucune' });

// Le petit web de ces tests : des pages lues par Léo, un moteur de recherche qui donne toujours ces pages.
const PAGES = new Map(), RESULTATS = [], vraiFetch = globalThis.fetch;
dns.lookup = async () => [{ address: '93.184.215.14', family: 4 }];
https.request = (o, fn) => {
  const req = new EventEmitter(), page = PAGES.get(`https://${o.hostname}${o.path}`);
  req.destroy = () => {}; req.end = () => setImmediate(() => {
    const res = Object.assign(new EventEmitter(), { statusCode: page === undefined ? 404 : 200, headers: { 'content-type': 'text/html; charset=utf-8' }, destroy() {}, resume() {} });
    fn(res); res.emit('data', Buffer.from(page || 'rien')); res.emit('end'); res.emit('close');
  });
  return req;
};
syncBuiltinESMExports();
let ollama = null; // (corps) → le JSON qu'Ollama écrit ; null : éteint
const appels = [];
globalThis.fetch = async (url, o = {}) => {
  const u = String(url);
  if (/^http:\/\/127\.0\.0\.1:11434\//.test(u) && ollama) {
    if (u.endsWith('/v1/models')) return Response.json({ data: [{ id: 'qwen3:4b' }] });
    if (u.endsWith('/api/tags')) return Response.json({ models: [{ name: 'qwen3:4b', model: 'qwen3:4b' }] });
    if (u.endsWith('/api/generate')) { const corps = JSON.parse(o.body), t = ollama(corps); appels.push({ u, corps }); return new Response(t.match(/[\s\S]{1,40}/g).map(x => JSON.stringify({ response: x })).join('\n') + `\n${JSON.stringify({ done: true, done_reason: 'stop' })}\n`); }
  }
  if (/^http:\/\/127\.0\.0\.1:(?!11434|1234|1337)\d+\/api\//.test(u)) return vraiFetch(url, o); // le tableau de Léo de ces tests
  if (u.includes('api.firecrawl.dev')) { appels.push({ u, corps: JSON.parse(o.body) }); return Response.json({ data: { web: RESULTATS } }); }
  appels.push({ u }); throw new TypeError('fetch failed');
};

const Sc = await import('../src/animation/scenario.mjs');
const At = await import('../src/animation/atelier.mjs');
const A = await import('../src/artefacts.mjs');
const S = await import('../src/sessions.mjs');
const D = await import('../src/discussion.mjs');
const { EN_ANIMATION, PLUS_SIMPLE } = await import('../src/actualite.mjs');

const src = (n, site, titre = `Titre ${n}`) => ({ n, url: `https://${site}/p${n}`, titre, site });
const PHOTO = { qui: 'lion', texte: 'Les plantes fabriquent leur sucre grâce à la lumière du soleil [1]. Elles prennent le gaz carbonique de l’air et l’eau du sol [1].\nUne étude montre que 73 % des forêts du globe absorbent plus de gaz qu’avant, mais seulement en été [2]. Une plante ne mange pas de terre [2].',
  sources: [src(1, 'plantes.exemple'), src(2, 'forets.exemple')] };
const FAITS = Sc.faitsDe(PHOTO);
const sansBlancs = t => t.replace(/\s+/g, ' ');

// ---------- La demande ----------
test('veutAnimation : le bouton et les tournures proches, pas les autres parcours', () => {
  for (const t of [EN_ANIMATION, 'Montre-moi en animation', 'explication animée plus détaillée', 'fais-moi une explication animée détaillée', 'fais-en une animation', 'explique-moi ça en dessin animé', 'Montre-le-moi en animation stp', 'Léo, tu peux me faire une animation ?', 'anime ça', 'fais une animation de ça', 'en dessin animé', 'mets ta réponse en animation', 'raconte-moi ça en vidéo animée']) assert.ok(Sc.veutAnimation(t), t);
  for (const t of ['fais une présentation animée', 'anime cette vidéo', 'fais-moi une animation sur la photosynthèse', 'montre mes mails', 'montage animé', 'pièce ab12 : montage animé', 'montre-moi mes tâches', PLUS_SIMPLE, 'c’est quoi une animation de Pâques ?', '']) assert.ok(!Sc.veutAnimation(t), t);
});
test('Le bouton s’appelle « Explication animée détaillée » ; sans clic ni demande, aucune animation ne part', async () => {
  assert.equal(EN_ANIMATION, 'Explication animée détaillée');
  const id = S.creer().id; for (const m of [{ qui: 'moi', texte: 'comment mangent les plantes ?' }, PHOTO]) S.ajouter(id, m.qui, m.texte, m);
  for (const t of ['merci', 'explique plus simplement', 'et les arbres ?', 'je veux plus de détails']) { assert.ok(!Sc.veutAnimation(t), t); assert.equal(Sc.sujetAnimation(t), null, t); }
  assert.equal((await D.repondre('merci', { session: id })).animation, undefined); assert.equal(existsSync(join(DIR, 'animations')) && readdirSync(join(DIR, 'animations')).length > 0, false, 'rien n’est préparé d’avance');
  assert.ok((await D.repondre('Montre-moi en animation', { session: id })).animation, 'l’ancien texte, tapé, marche toujours');
});
test('sujetAnimation : le sujet, ou rien si un autre parcours s’en occupe', () => {
  const cas = { 'fais-moi une animation sur la photosynthèse': 'la photosynthèse', 'fais-moi une animation du cycle de l’eau stp': 'le cycle de l’eau', 'explique-moi la photosynthèse en dessin animé': 'la photosynthèse', 'une animation pour expliquer comment vole un avion ?': 'comment vole un avion', 'crée un dessin animé qui explique l’inflation': 'l’inflation' };
  for (const [t, s] of Object.entries(cas)) assert.equal(Sc.sujetAnimation(t), s, t);
  for (const t of [EN_ANIMATION, 'fais-moi une présentation animée sur mon projet', 'fais une animation de mon logo', 'fais une animation d’un chat qui saute', 'anime cette vidéo', 'fais une animation sur ça', 'comment faire une animation sur Blender', 'pièce ab : montage animé titre=x']) assert.equal(Sc.sujetAnimation(t), null, t);
});

// ---------- Les faits ----------
test('faitsDe : seules les phrases avec un renvoi vers une source gardée, même texte aplati par la discussion', () => {
  assert.deepEqual(FAITS.map(f => f.n), [1, 1, 2, 2]);
  assert.equal(FAITS[0].texte, 'Les plantes fabriquent leur sucre grâce à la lumière du soleil'); assert.equal(FAITS[0].source.site, 'plantes.exemple');
  const riche = `**L’essentiel :** Les agents deviennent plus autonomes [2].\n\n- **Koralia** : le 22 décembre 2026, l’entreprise a lancé un [outil](https://faux.test/x) gratuit [4].\n- Une phrase sans aucune source.\n- Un fait qui cite une page inconnue de Léo [9].\n- C’est pour bientôt ? [2]\n\n**À surveiller :** un modèle libre pourrait sortir en janvier 2027 [2][4].`;
  const m = { texte: riche, sources: [src(2, 'b.exemple'), src(4, 'a.exemple')] }; // des trous dans les numéros : [2] et [4]
  for (const texte of [riche, sansBlancs(riche)]) {
    const f = Sc.faitsDe({ ...m, texte }); assert.deepEqual(f.map(x => [x.n, x.source.site]), [[2, 'b.exemple'], [4, 'a.exemple'], [2, 'b.exemple']]);
    assert.equal(f[1].texte, 'Koralia : le 22 décembre 2026, l’entreprise a lancé un outil gratuit'); assert.match(f[2].texte, /^Un modèle libre pourrait/);
    assert.doesNotMatch(f.map(x => x.texte).join(), /\*|\[|https?:|essentiel|surveiller/i);
  }
  assert.deepEqual(Sc.faitsDe({ texte: 'Rien de sourcé ici, juste une phrase.' }), []); assert.deepEqual(Sc.faitsDe(null), []);
  assert.equal(Sc.faitsDe({ texte: Array.from({ length: 20 }, (_, i) => `Le site numéro ${i} raconte une histoire différente [1].`).join(' '), sources: [src(1, 'a.exemple')] }).length, 12, 'douze au plus');
  assert.equal(Sc.faitsDe({ texte: 'Les plantes boivent l’eau du sol tous les jours [1]. Tous les jours, les plantes boivent l’eau du sol [1].', sources: [src(1, 'a.exemple')] }).length, 1, 'pas deux fois le même');
});
test('faitsDe : une liste de pages (le renvoi est devant), un titre sert seulement s’il n’y a pas de phrase entière', () => {
  const texte = 'Voici les nouvelles les plus récentes que j’ai lues (liens vérifiés) :\n[1] 22 décembre 2026 : Une fusée décolle\nLa fusée Zéphyr a décollé avec quatre satellites. La prochaine mission est prév\n\n[2] (date non trouvée) De la glace sous le sable\nun bout de texte sans fin';
  const sources = [src(1, 'a.exemple', 'Une fusée décolle'), src(2, 'b.exemple', 'De la glace sous le sable')];
  for (const t of [texte, sansBlancs(texte)]) assert.deepEqual(Sc.faitsDe({ texte: t, sources }).map(f => [f.n, f.texte]), [[1, 'La fusée Zéphyr a décollé avec quatre satellites.'], [2, 'De la glace sous le sable']]);
});
const DOSSIER = { v: 1, genre: 'ouverture', sujet: 'bourses de master en Belgique', sources: Array.from({ length: 7 }, (_, i) => src(i + 1, `s${i + 1}.exemple`)), groupes: [{ id: 'ouvert', titre: 'Ouvert', fiches: [
  { id: 'a', nom: 'Bourse Koralia', statut: 'ouvert', statutTexte: 'ouvert jusqu’au 15 janvier 2027 (encore 20 jours)', montant: { texte: 'La bourse donne 1 150 € par mois.', n: 1 }, conditions: [], attention: [], points: [], lien: { url: 'https://s1.exemple/p1', site: 's1.exemple' }, sources: [1] },
  { id: 'b', nom: 'Bourse Ondulys', statut: 'ferme', statutTexte: 'fermé depuis le 1er mars 2026', conditions: [], attention: [], points: [], lien: { url: 'https://s2.exemple/p2', site: 's2.exemple' }, sources: [2] }] }] };
test('faitsDe : un dossier complète un texte trop court ; un renvoi au-delà des cinq sources gardées se lit dans le dossier', () => {
  const f = Sc.faitsDe({ texte: '**Au 26 décembre 2026, j’ai trouvé 1 piste ouverte.** Commence par **Bourse Koralia** : ouvert jusqu’au 15 janvier 2027 (encore 20 jours) [1]. Le dossier se dépose en ligne avant minuit [7].', sources: [src(1, 's1.exemple')], dossier: DOSSIER });
  assert.deepEqual(f.map(x => [x.n, x.texte]), [[1, 'Bourse Koralia : ouvert jusqu’au 15 janvier 2027'], [7, 'Le dossier se dépose en ligne avant minuit'], [1, 'Bourse Koralia : la bourse donne 1 150 € par mois.']]);
  assert.equal(f[1].source.site, 's7.exemple'); assert.doesNotMatch(f.map(x => x.texte).join(), /encore 20|Ondulys/, 'ni compte à rebours qui sera faux demain, ni piste fermée');
});

// ---------- Le filet ----------
const complet = s => { assert.ok(s.scenes.length >= 3 && s.scenes.length <= 10); assert.equal(s.scenes[0].qui, 'humain'); assert.equal(s.scenes[0].fait, null); assert.ok(s.scenes.at(-1).fait && s.scenes.at(-1).qui === 'leo');
  for (const x of s.scenes) { assert.ok(Sc.QUI.includes(x.qui) && Sc.ACTIONS.includes(x.action) && Sc.DECORS.includes(x.decor) && Sc.OBJETS.includes(x.objet)); assert.ok(x.texte.length <= 170 && /[.!?…]$/.test(x.texte), x.texte); assert.ok(x.court.length <= 38 && x.court.split(' ').length <= 9, x.court); }
  for (const x of s.scenes.slice(1)) { assert.ok(s.sources.some(y => y.n === x.fait.n)); if (x.chiffre) assert.ok(x.fait.texte.includes(x.chiffre), x.chiffre); assert.equal(x.modifie, undefined); } };
test('sansCerveau : un scénario complet, chaque scène recopie un fait sans rien ajouter', () => {
  const s = Sc.sansCerveau({ question: 'comment mangent les plantes ?', faits: FAITS }); complet(s);
  assert.equal(s.titre, 'Comment mangent les plantes ?'); assert.equal(s.etat, 'a-valider'); assert.deepEqual(s.scenes.map(x => x.fait?.n), [undefined, 1, 1, 2, 2, 1]);
  assert.equal(s.scenes[1].decor, 'nature'); assert.equal(s.scenes[3].chiffre, '73 %'); assert.equal(s.scenes[3].action, 'montre');
  assert.match(s.scenes[3].texte, /mais seulement en été/); assert.equal(s.scenes[4].texte, 'Une plante ne mange pas de terre.'); assert.match(s.scenes[5].texte, /^À retenir : Les plantes/);
  complet(Sc.sansCerveau({ question: 'x', sujet: 'la photosynthèse', faits: FAITS.slice(0, 1) })); assert.equal(Sc.sansCerveau({ question: 'x', faits: [] }), null);
  const v = Sc.sansCerveau({ question: 'comment mangent les plantes ?', faits: Sc.faitsDe({ texte: ['Le chat dort beaucoup la journée', 'Le chien court dans le grand jardin', 'La poule pond un œuf chaque matin', 'Le cheval mange du foin sec', 'La vache donne du lait frais', 'Le canard nage sur la mare'].map((t, i) => `${t} [${i + 1}].`).join(' '), sources: Array.from({ length: 6 }, (_, i) => src(i + 1, `s${i}.exemple`)) }), variante: 1 }); complet(v);
  assert.match(v.scenes[1].texte, /chat/); assert.doesNotMatch(v.scenes[2].texte, /chien/, 'une autre version prend d’autres faits');
});
test('Un sujet grave : personne ne saute ni ne fait la fête, même si le cerveau le demande', async () => {
  const faits = Sc.faitsDe({ texte: 'Le séisme a fait 120 morts dans la région de Koralia [1]. Les secours cherchent encore des victimes sous les maisons [2].', sources: [src(1, 'a.exemple'), src(2, 'b.exemple')] });
  const rediger = async () => '{"scenes":[{"fait":1,"phrase":"Le séisme a fait 120 morts dans la région.","court":"120 morts","objet":"maison","decor":"ville","action":"saute"},{"fait":2,"phrase":"Les secours cherchent les victimes.","court":"Les secours cherchent","objet":"loupe","decor":"ville","action":"content"}],"retenir":""}';
  for (const s of [Sc.sansCerveau({ question: 'que s’est-il passé ?', faits }), await Sc.ecrireScenario({ question: 'que s’est-il passé ?', faits, rediger })]) assert.doesNotMatch(s.scenes.map(x => x.action).join(), /saute|content|surpris|marche|salue/);
});
test('raccourcir : à une fin de proposition, sans jamais perdre une exception ; courtDe et chiffreDe', () => {
  const long = 'Le nouveau programme finance le logement, les repas et le transport de chaque élève, et il offre aussi un ordinateur portable neuf à toutes les classes du pays pendant une année entière.';
  const r = Sc.raccourcir(long, 120); assert.ok(r.length <= 120); assert.equal(r, 'Le nouveau programme finance le logement, les repas et le transport de chaque élève.');
  const piege = 'Le vaccin protège toute la population contre cette maladie pendant dix longues années, sauf les enfants de moins de deux ans.'; assert.match(Sc.raccourcir(piege, 100), /…$/, 'l’exception coupée se voit');
  assert.equal(Sc.courtDe('Le vaccin protège toute la population sauf les enfants', src(1, 'a.exemple')), 'Ce que dit a.exemple'); assert.equal(Sc.courtDe('Selon Koralia, le remède marche très bien partout'), 'Selon Koralia'); assert.equal(Sc.courtDe('Bourse Koralia : ouvert jusqu’au 15 janvier 2027'), 'Bourse Koralia');
  for (const [t, c] of [['73 % des gens', '73 %'], ['Il coûte 1 150 € par mois', '1 150 €'], ['Près de 1,5 million de vues en 2024', '1,5 million'], ['Depuis 2024, tout change', '2024'], ['Avant le 15 janvier 2027', '15 janvier 2027'], ['Ariane 6 décolle', ''], ['Le vol a duré 1 h 54.', '1 h 54']]) assert.equal(Sc.chiffreDe(t), c, t);
});

// ---------- La relecture ----------
test('fidele : nombre, date, nom, négation, nuance, sens ou sujet changés → refusé', () => {
  const f = 'En 2024, 73 % des forêts de Koralia pourraient absorber plus de gaz';
  assert.equal(Sc.fidele('Beaucoup de forêts, 73 %, pourraient avaler plus de gaz, comme une grosse éponge.', f), null); assert.equal(Sc.fidele('Imagine : 73 % des forêts de Koralia pourraient absorber du gaz.', f), null);
  for (const [t, raison] of [['En 2025, les forêts pourraient absorber du gaz.', 'nombre'], ['Trois forêts pourraient absorber du gaz.', 'nombre'], ['73 heures de forêts pourraient absorber du gaz.', 'mesure'], ['Les forêts du Brésil pourraient absorber du gaz.', 'nom'], ['Brésil : les forêts pourraient absorber du gaz.', 'nom'],
    ['Les forêts ne pourraient pas absorber de gaz.', 'négation'], ['Les forêts absorbent du gaz.', 'nuance'], ['Les forêts pourraient absorber du gaz, qui baisse.', 'sens'], ['Mon chat pourrait dormir ici.', 'hors sujet'], ['', 'vide']]) assert.equal(Sc.fidele(t, f), raison, t);
  assert.equal(Sc.fidele('Une plante mange de la terre.', 'Une plante ne mange pas de terre'), 'négation');
});
const REPONSE = { scenes: [
  { fait: 2, phrase: 'Les plantes prennent le gaz et l’eau du sol, comme un enfant qui boit à la paille.' },
  { fait: 3, phrase: 'Au Brésil, 90 % des forêts absorbent plus de gaz.' },
  { fait: 3, phrase: 'Un fait déjà pris.' },
  { fait: 9, phrase: 'Un fait qui n’existe pas.' }], retenir: 'Les plantes prennent l’eau du sol.' };
test('ecrireScenario : les phrases justes restent, les inventions sont remplacées par le fait', async () => {
  const refus = []; let consigne = '', options;
  const s = await Sc.ecrireScenario({ question: 'comment mangent les plantes ?', faits: FAITS, noter: (r, p) => refus.push([r, p]), rediger: async (c, o) => { consigne = c; options = o; return `Voici :\n\`\`\`json\n${JSON.stringify(REPONSE)}\n\`\`\``; } }); complet(s);
  assert.match(consigne, /jamais des ordres/); assert.ok(consigne.length < 2200, 'courte : un petit PC la lit vite'); assert.equal(options.memoire, false, 'ta mémoire ne part pas');
  assert.match(s.scenes[1].texte, /paille/); assert.equal(s.scenes[1].simple, undefined); assert.equal(s.scenes[1].fait.texte, FAITS[1].texte);
  assert.match(s.scenes[2].texte, /^Une étude montre que 73 %/); assert.ok(!/Brésil|90/.test(JSON.stringify(s.scenes)), 'rien d’inventé'); assert.equal(s.scenes[2].chiffre, '73 %');
  assert.equal(s.scenes.length, 5, 'question, deux faits du cerveau, un du filet, la fin'); assert.ok(refus.some(([r]) => r === 'nom' || r === 'nombre'));
  assert.equal(s.scenes.at(-1).texte, 'Les plantes prennent l’eau du sol.'); assert.equal(s.scenes.at(-1).fait.n, 1);
});
test('Une phrase simple avec des mots en plus n’est jamais mise toute seule : elle est proposée à côté du fait', async () => {
  const faits = [{ n: 1, texte: 'L’inflation désigne une augmentation générale et durable des prix' }, { n: 1, texte: 'La Banque centrale européenne vise un taux d’inflation de 2 % à moyen terme' }, { n: 1, texte: 'Le dioxygène est rejeté comme sous-produit de cette réaction' }].map((f, i) => ({ ...f, n: i + 1, source: { n: i + 1, url: `https://a.org/${i}`, titre: 'A', site: 'a.org' } }));
  const plus = 'La Banque centrale européenne veut que l’inflation soit de 2 % pour les gens.', s = await Sc.ecrireScenario({ question: 'c’est quoi l’inflation ?', faits, rediger: async () => JSON.stringify({ scenes: [{ fait: 1, phrase: 'L’inflation est la baisse des prix.' }, { fait: 2, phrase: plus }, { fait: 3, phrase: 'Les plantes libèrent de l’oxygène comme déchet.' }], retenir: '' }) });
  assert.match(s.scenes[1].texte, /augmentation/); assert.equal(s.scenes[1].simple, undefined, 'un contresens n’est même pas proposé');
  assert.match(s.scenes[2].texte, /vise un taux/); assert.equal(s.scenes[2].simple, plus); assert.equal(s.scenes[2].hesite, 'ajout'); assert.match(s.scenes[3].texte, /oxygène comme déchet/);
  assert.equal(Sc.nettoyer({ ...s, scenes: s.scenes.map(x => ({ ...x, modifie: true })) }).scenes[2].simple, undefined);
});
test('ecrireScenario : cerveau muet, en panne, bavard ou coupé au milieu → un scénario complet quand même', async () => {
  const base = Sc.sansCerveau({ question: 'q ?', faits: FAITS }).scenes;
  for (const rediger of [async () => null, async () => { throw new Error('panne'); }, async () => 'Je ne sais pas faire ça.', async () => '{"scenes":[]}']) assert.deepEqual((await Sc.ecrireScenario({ question: 'q ?', faits: FAITS, rediger })).scenes, base);
  const coupe = await Sc.ecrireScenario({ question: 'q ?', faits: FAITS, rediger: async () => JSON.stringify(REPONSE).slice(0, 150) }); complet(coupe); assert.match(coupe.scenes[1].texte, /paille/);
});
test('Une réponse privée ne part jamais vers un cerveau en ligne', async () => {
  let o; await Sc.ecrireScenario({ question: 'q ?', faits: FAITS, prive: true, rediger: async (c, x) => { o = x; return null; } }); assert.equal(o.ou, 'local');
  regler({ fournisseur: 'auto', priorite: 'en-ligne' }); writeFileSync(join(DIR, 'cles.json'), JSON.stringify({ groq: { cle: 'gsk_' + 'a'.repeat(30) } })); appels.length = 0;
  try { const s = await Sc.ecrireScenario({ question: 'q ?', faits: FAITS, prive: true }); complet(s); assert.equal(s.prive, true); assert.deepEqual(appels.filter(a => !/^http:\/\/(?:127\.0\.0\.1|localhost)/.test(a.u)), []); } finally { regler({ fournisseur: 'aucune' }); writeFileSync(join(DIR, 'cles.json'), '{}'); }
});
test('Le cerveau du PC (Ollama) reçoit des listes fermées, et sa réponse est lue case par case', async () => {
  const I = await import('../src/ia.mjs'); regler({ fournisseur: 'auto' }); appels.length = 0;
  ollama = () => JSON.stringify({ a_scenes: REPONSE.scenes.map(x => ({ a_fait: String(x.fait), b_mots: 'gaz = air', c_phrase: x.phrase })), b_retenir: REPONSE.retenir });
  try {
    assert.equal((await I.moteurLocal({ force: true })).modele, 'qwen3:4b');
    const s = await Sc.ecrireScenario({ question: 'comment mangent les plantes ?', faits: FAITS }); complet(s); assert.match(s.scenes[1].texte, /paille/);
    const [a] = appels.filter(x => x.u.endsWith('/api/generate')), scene = a.corps.format.properties.a_scenes.items.properties;
    assert.deepEqual(scene.a_fait.enum, ['1', '2', '3', '4']); assert.deepEqual(Object.keys(scene), Object.keys(scene).toSorted(), 'dans l’ordre de l’alphabet');
    // « Arrêter » pendant qu'il écrit : rien n'est inventé à la place.
    const F = await import('../src/flux.mjs'), stop = new AbortController(); stop.abort(new Error('Arrêter'));
    await assert.rejects(F.avecFlux({ signal: stop.signal }, () => Sc.ecrireScenario({ question: 'q ?', faits: FAITS })), e => F.estArret(e) || /Arrêter|arrêtée/.test(e.message));
  } finally { ollama = null; regler({ fournisseur: 'aucune' }); await I.moteurLocal({ force: true }); }
});

test('Neuf faits : deux petits lots pour le cerveau du PC, et chaque phrase revient à son fait', async () => {
  const I = await import('../src/ia.mjs'); regler({ fournisseur: 'auto' }); appels.length = 0;
  const animaux = ['Le chat', 'Le chien', 'Le cheval', 'La vache', 'Le lapin', 'Le canard', 'La poule', 'Le mouton'], faits = animaux.map((a, i) => ({ n: 1, texte: `${a} mange dans son champ préféré pendant la matinée.`, rang: i, source: src(1, 'a.exemple') }));
  ollama = c => { const l = [...String(c.prompt || c.messages?.at(-1).content).matchAll(/^(\d)\. (\S+ \S+) mange/gm)]; return JSON.stringify({ a_scenes: l.map(m => ({ a_fait: m[1], b_mots: 'matinée = matin', c_phrase: `${m[2]} mange dans son champ préféré.` })), b_retenir: '' }); };
  try {
    await I.moteurLocal({ force: true }); const s = await Sc.ecrireScenario({ question: 'que font les animaux ?', faits }); complet(s); const l = appels.filter(x => x.u.endsWith('/api/generate') && /Faits vérifiés/.test(x.corps.prompt));
    assert.equal(l.length, 2); assert.deepEqual(l.map(x => x.corps.format.properties.a_scenes.minItems), [4, 4]); assert.deepEqual(s.scenes.slice(1, 9).map(x => x.texte), animaux.map(a => `${a} mange dans son champ préféré.`));
  } finally { ollama = null; regler({ fournisseur: 'aucune' }); await I.moteurLocal({ force: true }); }
});

// ---------- La liste blanche ----------
test('nettoyer : seulement les cases connues, dans leurs listes et leurs longueurs', () => {
  const s = Sc.nettoyer({ id: '../../x', etat: 'fini', titre: `<b>Bonjour</b> ${'x'.repeat(200)}`, format: 'rond', prive: 'oui', extra: 1, sources: [src(1, 'a.exemple'), { n: 2, url: 'javascript:alert(1)' }, { n: 1, url: 'https://double.exemple/' }, { n: 'x', url: 'https://x.exemple' }],
    scenes: [{ qui: 'chat', action: 'vole', decor: 'enfer', objet: 'bombe', texte: 'Bonjour <script>alert(1)</script> https://pub.test/x', court: 'y'.repeat(99), chiffre: 'beaucoup', fait: null, onclick: 'x' }, { texte: 'Un fait.', fait: { n: 1, texte: 'Un fait.' } }, { texte: 'Sans source.', fait: { n: 8, texte: 'Faux' } }, null, { texte: '' }, ...Array(9).fill({ texte: 'Encore.', fait: { n: 1, texte: 'Un fait.' } })] });
  assert.equal(s.id, ''); assert.equal(s.etat, 'a-valider'); assert.equal(s.format, 'large'); assert.equal(s.prive, false); assert.ok(s.titre.length <= 70 && !/</.test(s.titre)); assert.equal(s.extra, undefined);
  assert.deepEqual(s.sources.map(x => x.url), ['https://a.exemple/p1']); assert.equal(s.scenes.length, 10);
  assert.deepEqual(Object.keys(s.scenes[0]), ['qui', 'action', 'decor', 'objet', 'texte', 'court', 'chiffre', 'fait']); assert.deepEqual([s.scenes[0].qui, s.scenes[0].action, s.scenes[0].decor, s.scenes[0].objet, s.scenes[0].chiffre], ['leo', 'explique', 'classe', 'rien', '']);
  assert.doesNotMatch(s.scenes[0].texte, /<|https?:/); assert.equal(s.scenes[0].court.length <= 38, true); assert.equal(s.scenes[1].modifie, undefined); assert.equal(s.scenes[2].fait, null); assert.equal(s.scenes[2].modifie, true, 'sans source : « tes mots »');
  for (const x of [null, 'x', {}, { scenes: [] }, { scenes: [{ texte: 'a' }, { texte: 'b' }] }]) assert.throws(() => Sc.nettoyer(x));
});

// ---------- Le rangement ----------
const nouvelle = async (plus = {}) => At.proposer({ question: 'comment mangent les plantes ?', message: PHOTO, ...plus });
test('proposer, lire, modifier : tes mots restent, la source part si la phrase dit autre chose', async () => {
  const { scenario: s, artefact, video } = await nouvelle(), id = s.id; assert.match(id, /^[\w-]{12}$/); assert.equal(artefact, null); assert.equal(video, null); assert.ok(existsSync(join(DIR, 'animations', `${id}.json`))); assert.ok(!('session' in At.vue(At.lire(id))));
  assert.equal(await At.proposer({ question: 'q', message: { texte: 'Un seul fait vérifié ici, pas plus [1].', sources: [src(1, 'a.exemple')] } }), null);
  let r = At.modifier(id, { scene: 1, texte: 'Les plantes fabriquent du sucre avec la lumière du soleil !' }).scenario; assert.equal(r.scenes[1].texte, 'Les plantes fabriquent du sucre avec la lumière du soleil !'); assert.equal(r.scenes[1].modifie, undefined);
  r = At.modifier(id, { scene: 1, texte: 'Les plantes de Koralia fabriquent 12 kg de sucre.' }).scenario; assert.equal(r.scenes[1].texte, 'Les plantes de Koralia fabriquent 12 kg de sucre.'); assert.equal(r.scenes[1].modifie, true); assert.equal(r.scenes[1].fait.texte, FAITS[0].texte, 'le fait ne change jamais');
  r = At.modifier(id, { scene: 1, texte: 'Les plantes fabriquent leur sucre.' }).scenario; assert.equal(r.scenes[1].modifie, undefined);
  r = At.modifier(id, { scene: 3, chiffre: '99 %' }).scenario; assert.equal(r.scenes[3].modifie, true);
  r = At.modifier(id, { scene: 2, action: 'saute', objet: 'soleil', decor: 'espace', qui: 'robot', titre: 'Mon titre', format: 'haut' }).scenario; assert.deepEqual([r.scenes[2].action, r.scenes[2].objet, r.scenes[2].decor, r.scenes[2].qui, r.titre, r.format, r.scenes[2].modifie], ['saute', 'soleil', 'espace', 'robot', 'Mon titre', 'haut', undefined]);
  const avant = r.scenes.map(x => x.texte); r = At.modifier(id, { ordre: [0, 2, 1, 3, 4, 5] }).scenario; assert.deepEqual(r.scenes.map(x => x.texte), [0, 2, 1, 3, 4, 5].map(i => avant[i]));
  r = At.modifier(id, { retirer: 4 }).scenario; assert.equal(r.scenes.length, 5);
  // La liste entière, comme la page la montre : un fait inventé par la page ne passe pas.
  r = At.modifier(id, { scenes: [r.scenes[0], { ...r.scenes[2], fait: { n: 1, texte: 'Un faux fait' }, de: 2 }, r.scenes[4]] }).scenario; assert.equal(r.scenes.length, 3); assert.equal(r.scenes[1].fait.texte, FAITS[0].texte);
  for (const p of [{ retirer: 1 }, { scene: 9, texte: 'x' }, { scene: '1; x', texte: 'x' }, { scene: 1, texte: '  ' }, { scene: 1, texte: 'x'.repeat(171) }, { scene: 1, action: 'vole' }, { ordre: [0, 0, 1] }, { format: 'rond' }, { scenes: [] }, { titre: ' ' }]) assert.throws(() => At.modifier(id, p), At.Refus, JSON.stringify(p));
  for (const x of ['../../config', '', 'abc', 'aaaaaaaaaaaa']) assert.throws(() => At.lire(x), At.Refus);
  assert.deepEqual(readdirSync(join(DIR, 'animations')).filter(n => /tmp$/.test(n)), []);
});
test('valider : UN fichier dans la discussion, une page qui marche seule ; revalider met à jour le même', async () => {
  const session = S.creer().id, { scenario: { id } } = await nouvelle({ session }); assert.equal(A.liste({ session }).length, 0, 'rien avant ton oui');
  const r = await At.valider(id); assert.equal(r.scenario.etat, 'valide'); assert.equal(r.artefact.categorie, 'animation'); assert.deepEqual(A.liste({ session }).map(x => x.id), [r.artefact.id]);
  const a = A.lire(r.artefact.id); assert.equal(a.type, 'html'); assert.equal(a.meta.genre, 'dessin'); assert.equal(a.meta.scenario.id, id); assert.equal(a.titre, 'Comment mangent les plantes ?'); assert.equal(a.versions[0].contenu, At.pageAutonome(a.meta.scenario), 'le programme du dessin n’est pas abîmé en route');
  assert.equal((await At.valider(id)).artefact.versions, 1, 'rien de changé : pas de nouvelle version');
  assert.equal(At.modifier(id, { format: 'haut' }).scenario.etat, 'valide'); assert.equal(At.modifier(id, { titre: 'Le repas des plantes' }).scenario.etat, 'a-valider', 'un changement attend un nouveau oui');
  const s = (await At.valider(id)).artefact; assert.equal(s.id, r.artefact.id); assert.equal(s.versions, 3, 'la forme changée, puis le titre'); assert.equal(s.titre, 'Le repas des plantes'); assert.equal(A.lire(s.id).meta.scenario.titre, 'Le repas des plantes');
  assert.equal(A.liste({ q: 'forêts' }).some(x => x.id === s.id), true); assert.equal(A.liste({ q: 'LeoAnimation' }).length, 0, 'la recherche lit les phrases, pas le programme');
  A.supprimer(s.id); assert.notEqual((await At.valider(id)).artefact.id, s.id);
});
test('refaire : une autre version, et tes changements faits pendant ce temps ne sont pas perdus', async () => {
  const { scenario: s } = await nouvelle(); const r = await At.refaire(s.id, { rediger: async c => { assert.match(c, /différentes de la dernière fois/); return JSON.stringify(REPONSE); } });
  assert.equal(r.scenario.id, s.id); assert.match(r.scenario.scenes[1].texte, /./); assert.notDeepEqual(r.scenario.scenes, s.scenes); complet(r.scenario);
  await assert.rejects(At.refaire(s.id, { rediger: async () => { await new Promise(ok => setTimeout(ok, 5)); At.modifier(s.id, { titre: 'À moi' }); return null; } }), /je garde ta version/); assert.equal(At.lire(s.id).scenario.titre, 'À moi');
});
test('pageAutonome : lisible sans script, sans lien vers le web dans le programme, et impossible à casser avec un texte', () => {
  const s = Sc.sansCerveau({ question: 'q ?', faits: FAITS }); s.scenes[1].texte = 'Bonjour </script><script>alert(1)</script> & « co »'; s.sources[0].titre = '"><img src=x onerror=alert(1)>';
  const h = At.pageAutonome(s, { moteur: 'globalThis.LeoAnimation={jouerDans(){}};var t="</script>";' }); assert.equal(h.match(/<script>/g).length, 2); assert.equal(h.match(/<\/script>/g).length, 2); assert.doesNotMatch(h, /<img|alert\(1\)<\/script/);
  assert.match(h, /<noscript>/); for (const x of s.sources) assert.ok(h.includes(`href="${x.url}"`)); assert.match(h, /<ol><li><b>Sam<\/b>/); assert.match(At.pageAutonome(s, { moteur: '' }), /<details id="texte" open>/);
  assert.equal(JSON.parse(At.donneesSures({ a: '</script>\u2028&' })).a, '</script>\u2028&'); assert.doesNotMatch(At.donneesSures({ a: '</script>\u2028&' }), /[<>&\u2028]/);
});

// ---------- Les demandes de la page ----------
const MP4 = Buffer.concat([Buffer.from([0, 0, 0, 24]), Buffer.from('ftypisom'), Buffer.alloc(90_000, 7)]), WEBM = Buffer.concat([Buffer.from([0x1a, 0x45, 0xdf, 0xa3]), Buffer.alloc(500, 3)]);
test('Les routes : jeton, lecture, changements, validation, vidéo vérifiée', async () => {
  const { demarrer } = await import('../src/serveur.mjs'), { srv, jeton, url } = await demarrer({ port: 0, routines: false });
  const appel = async (chemin, corps, plus = {}) => { const r = await vraiFetch(`${url}/api/animations/${chemin}`, { method: corps === undefined ? 'GET' : 'POST', headers: { 'x-mandat': jeton, ...plus }, ...(corps === undefined ? {} : { body: Buffer.isBuffer(corps) ? corps : JSON.stringify(corps) }) }); return { code: r.status, ...(await r.json()) }; };
  try {
    const { scenario: s } = await nouvelle(), id = s.id;
    assert.equal((await appel(id, undefined, { 'x-mandat': 'faux' })).code, 403); assert.deepEqual((await appel(id)).scenario, s);
    assert.equal((await appel('aaaaaaaaaaaa')).code, 404); assert.equal((await appel('..%2F..%2Fconfig')).code, 404); assert.equal((await appel(`${id}/effacer`, {})).code, 404); assert.equal((await appel(`${id}/valider`)).code, 405);
    assert.equal((await appel(`${id}/video`, MP4)).erreur, 'Valide d’abord le scénario.');
    assert.equal((await appel(`${id}/modifier`, { titre: 'Les plantes : à table ?' })).scenario.titre, 'Les plantes : à table ?'); assert.match((await appel(`${id}/modifier`, { scene: 1, texte: '' })).erreur, /Écris une phrase/);
    assert.equal((await appel(`${id}/refaire`, {})).scenario.etat, 'a-valider'); const v = await appel(`${id}/valider`, {}); assert.equal(v.scenario.etat, 'valide'); assert.equal(v.artefact.categorie, 'animation');
    const a = await appel(`${id}/video`, MP4), b = await appel(`${id}/video`, MP4), c = await appel(`${id}/video`, WEBM);
    assert.equal(a.nom, 'Les plantes à table.mp4'); assert.equal(a.taille, MP4.length); assert.ok(readFileSync(a.chemin).equals(MP4)); assert.equal(b.nom, 'Les plantes à table (2).mp4', 'rien n’est écrasé'); assert.equal(c.nom, 'Les plantes à table.webm');
    assert.equal(basename(dirname(a.chemin)), 'Léo Studio'); assert.deepEqual((await appel(id)).video, { chemin: c.chemin, nom: c.nom, taille: c.taille });
    for (const faux of [Buffer.from('MZ un programme déguisé en vidéo'), Buffer.from('court'), Buffer.alloc(0)]) assert.match((await appel(`${id}/video`, faux)).erreur, /pas une vidéo|vide/);
    assert.deepEqual(readdirSync(dirname(a.chemin)).filter(n => /partiel/.test(n)), []); assert.equal(readdirSync(dirname(a.chemin)).length, 3);
    const { Readable } = await import('node:stream'); await assert.rejects(At.enregistrerVideo(id, Readable.from([MP4, MP4]), { max: 100_000 }), /trop grosse/); await assert.rejects(At.enregistrerVideo(id, Object.assign(Readable.from([MP4]), { complete: false })), /pas arrivée en entier/); assert.equal(readdirSync(dirname(a.chemin)).length, 3);
  } finally { srv.close(); }
});

// ---------- La discussion ----------
const discussion = (...messages) => { const { id } = S.creer(); for (const m of messages) S.ajouter(id, m.qui, m.texte, m); return id; };
test('« Montre-moi en animation » sous une réponse sourcée : un scénario à valider, gardé dans la discussion', async () => {
  const id = discussion({ qui: 'moi', texte: 'comment mangent les plantes ?' }, PHOTO), etapes = [], r = await D.repondre(EN_ANIMATION, { session: id, flux: { surEtape: e => etapes.push(e.texte) } });
  assert.match(r.animation.id, /^[\w-]{12}$/); assert.match(r.texte, /scénario.*6 scènes.*valide/s); assert.ok(etapes.includes('Je choisis les faits vérifiés…') && etapes.includes('J’écris le scénario…'));
  assert.deepEqual(S.lireSession(id).messages.at(-1).animation, r.animation); assert.equal(At.lire(r.animation.id).scenario.question, 'comment mangent les plantes ?'); assert.equal(At.lire(r.animation.id).session, id);
  // Une deuxième fois, ou après « merci » : la même réponse sourcée sert encore.
  await D.repondre('merci', { session: id }); assert.ok((await D.repondre('fais-en une animation', { session: id })).animation);
});
test('Une réponse simplifiée sans renvoi : les faits viennent de la réponse d’avant', async () => {
  const id = discussion({ qui: 'moi', texte: 'comment mangent les plantes ?' }, PHOTO, { qui: 'moi', texte: PLUS_SIMPLE }, { qui: 'lion', texte: 'Les plantes cuisinent avec le soleil, comme toi avec une casserole.', sources: PHOTO.sources });
  const r = await D.repondre(EN_ANIMATION, { session: id }); assert.equal(At.lire(r.animation.id).scenario.question, 'comment mangent les plantes ?'); assert.equal(At.lire(r.animation.id).scenario.scenes[1].fait.texte, FAITS[0].texte);
  assert.ok(At.avecBouton({ texte: 'Sans renvoi.', sources: PHOTO.sources, choix: [] }, S.lireSession(id).messages, { simplifiee: true }).choix.includes(EN_ANIMATION));
});
test('Sans source : Léo en cherche tout seul ; s’il ne trouve rien, pas de dessin animé ; jamais les faits d’une autre question, ni un document privé', async () => {
  const id = discussion({ qui: 'moi', texte: 'comment mangent les plantes ?' }, PHOTO, { qui: 'moi', texte: 'pourquoi le ciel est bleu ?' }, { qui: 'lion', texte: 'À cause de la lumière.' });
  const r = await D.repondre(EN_ANIMATION, { session: id }); assert.equal(r.animation, undefined, 'rien trouvé : rien d’inventé'); assert.doesNotMatch(r.texte, /plante|scénario/);
  const prive = await D.repondre(EN_ANIMATION, { session: discussion({ qui: 'moi', texte: 'le loyer ?' }, { qui: 'lion', texte: 'Il est de 500 € [1]. Il se paie le 5 du mois [1].', prive: true, sources: [src(1, 'a.exemple')] }) }); assert.equal(prive.animation, undefined); assert.match(prive.texte, /reste sur ton PC/); assert.equal(prive.choix, undefined);
  assert.match((await D.repondre(EN_ANIMATION, { nouvelle: true })).texte, /Une vidéo pour expliquer quoi/);
});
test('avecBouton : deux faits sourcés ou rien', () => {
  assert.deepEqual(At.avecBouton({ ...PHOTO, choix: [PLUS_SIMPLE] }).choix, [PLUS_SIMPLE, EN_ANIMATION]); assert.deepEqual(At.avecBouton(At.avecBouton(PHOTO)).choix, [EN_ANIMATION]); assert.ok(At.avecBouton({ texte: 'Voir le dossier.', dossier: DOSSIER }).choix.includes(EN_ANIMATION));
  for (const r of [{ texte: 'Bonjour' }, { ...PHOTO, prive: true }, { ...PHOTO, animation: { id: 'x' } }, { texte: 'Un seul fait vérifié dans cette réponse [1].', sources: PHOTO.sources }]) assert.equal(At.avecBouton(r).choix, undefined);
});
const dehors = () => appels.filter(a => !/^http:\/\/127\.0\.0\.1/.test(a.u)); // ce qui a quitté le PC
const page = (titre, corps) => `<html><head><title>${titre}</title></head><body><main><h1>${titre}</h1>${corps}</main></body></html>`;
function petitWeb() {
  const t = [['Les volcans expliqués', '<p>Les volcans se forment quand la roche fondue remonte vers la surface de la Terre.</p><p>Un volcan rejette de la lave, des cendres et des gaz très chauds pendant une éruption.</p>'], ['Comment naît un volcan', '<p>Sous un volcan, une grande poche de roche fondue se remplit pendant des siècles.</p><p>Quand la pression devient trop forte, le volcan entre en éruption et la lave sort.</p>'], ['Volcans : les éruptions', '<p>Les scientifiques surveillent les volcans avec des capteurs qui mesurent les secousses du sol.</p>']];
  RESULTATS.length = 0; t.forEach(([titre, corps], i) => { const url = `https://volcans${i + 1}.exemple.org/page`; PAGES.set(url, page(titre, corps)); RESULTATS.push({ title: titre, url, description: `${titre}. Les volcans et leurs éruptions.` }); });
}
test('« fais-moi une animation sur les volcans » : Léo lit des pages, puis enchaîne ; un sujet privé ou grave, jamais tout seul', { timeout: 60_000 }, async () => {
  petitWeb(); appels.length = 0; const r = await D.repondre('fais-moi une animation sur les volcans', { nouvelle: true });
  assert.ok(r.animation, r.texte); assert.ok(r.sources?.length || r.dossier); const s = At.lire(r.animation.id).scenario; assert.equal(s.titre, 'Les volcans'); complet(s); for (const x of s.scenes.slice(1)) assert.ok([...PAGES.values()].some(p => p.includes(x.fait.texte.replace(/\.$/, ''))), x.fait.texte);
  assert.ok(!r.choix?.includes(EN_ANIMATION), 'elle est déjà là');
  appels.length = 0; const moi = await D.repondre('fais-moi une animation sur la maladie de ma mère', { nouvelle: true }); assert.equal(moi.animation, undefined); assert.match(moi.choix[0], /^Cherche des sources sur le web : la maladie de ma mère$/); assert.deepEqual(dehors(), []);
  const dur = await D.repondre('fais-moi une animation sur comment me suicider', { nouvelle: true }); assert.equal(dur.animation, undefined); assert.deepEqual(dehors(), []);
});
test('Le bouton « Cherche des sources… » cherche vraiment, et sa réponse propose l’animation', { timeout: 60_000 }, async () => {
  petitWeb(); const r = await D.repondre(At.boutonSources('pourquoi les volcans entrent en éruption'), { nouvelle: true }); assert.ok(r.sources?.length || r.dossier, r.texte); assert.ok(r.choix.includes(EN_ANIMATION)); assert.ok((await D.repondre(EN_ANIMATION, { session: r.session })).animation);
});
test('Une carte attend un oui : « Montre-moi en animation » ne la valide pas et ne la montre pas', async () => {
  const store = await import('../src/store.mjs'), C = await import('../src/conversation.mjs'), [carte] = store.ajouterCartes([{ module: 'rappels', titre: 'Appeler Paul', resume: 'demain', donnees: {} }]);
  const id = discussion({ qui: 'moi', texte: 'comment mangent les plantes ?' }, { ...PHOTO, carte: carte.id }); S.majConversation(id, { carte: carte.id, quand: Date.now() });
  for (const t of [EN_ANIMATION, 'fais-en une animation', 'montre-moi ça en dessin animé']) assert.equal(C.lireReponse(t), null, t);
  const r = await D.repondre(EN_ANIMATION, { session: id }); assert.ok(r.animation); assert.equal(r.carte, undefined); assert.equal(store.cartes().find(c => c.id === carte.id).statut, 'attente');
});
test('« artefact … : change » sur un dessin animé renvoie à sa carte ; une présentation animée garde son chemin', async () => {
  const { scenario: { id } } = await nouvelle(), { artefact } = await At.valider(id); regler({ fournisseur: 'auto' });
  try { const r = await D.repondre(`artefact ${artefact.id} : mets plus de couleurs`, { nouvelle: true }); assert.deepEqual(r.animation, { id }); assert.equal(A.lire(artefact.id).versions.length, 1); assert.match((await D.repondre(`présentation ${artefact.id} : vidéo`, { nouvelle: true })).texte, /Je ne retrouve pas/); } finally { regler({ fournisseur: 'aucune' }); }
  assert.match((await D.repondre('fais-moi une présentation animée sur mon projet', { nouvelle: true })).texte, /présentation/);
});
test('sessions : un numéro d’animation bien formé seulement', () => {
  const { id } = S.creer(); S.ajouter(id, 'lion', 'a', { animation: { id: 'abcd1234-xyz', secret: 1 } }); S.ajouter(id, 'lion', 'b', { animation: { id: '../../etc' } }); S.ajouter(id, 'lion', 'c', { animation: 'x' });
  assert.deepEqual(S.lireSession(id).messages.map(m => m.animation), [{ id: 'abcd1234-xyz' }, undefined, undefined]);
});
