// L'essai raté du 28 déc. 2026 : « la politique aux États-Unis », puis quatre façons de demander une vidéo qui l'explique. Aucune n'était comprise.
// Aucun réseau : la petite encyclopédie, le moteur et les pages sont faux (tournures inventées pour ces tests).
import { test, beforeEach } from 'node:test';
import assert from 'node:assert/strict';
import { mkdtempSync, mkdirSync, writeFileSync } from 'node:fs';
import { EventEmitter } from 'node:events';
import { syncBuiltinESMExports } from 'node:module';
import { join } from 'node:path';
import { tmpdir } from 'node:os';
import dns from 'node:dns/promises';
import https from 'node:https';
import { fauxWiki, adresses } from './aide-encyclopedie.mjs';
import { dansLeTemps } from './aide-vitesse.mjs';

const TMP = mkdtempSync(join(tmpdir(), 'leo-demande-')), DIR = join(TMP, 'etat');
process.env.HOME = process.env.USERPROFILE = join(TMP, 'maison'); process.env.DISLEO_DIR = process.env.MANDAT_DIR = DIR; process.env.MANDAT_RESEAU = 'bonne';
mkdirSync(DIR, { recursive: true }); writeFileSync(join(DIR, 'config.json'), '{"ia":{"fournisseur":"aucune"}}');
const PAGES = new Map(), RESULTATS = [], recherches = [];
dns.lookup = async () => [{ address: '93.184.215.14', family: 4 }];
https.request = (o, fn) => { const req = new EventEmitter(), page = PAGES.get(`https://${o.hostname}${o.path}`); req.destroy = () => {}; req.end = () => setImmediate(() => { const res = Object.assign(new EventEmitter(), { statusCode: page === undefined ? 404 : 200, headers: { 'content-type': 'text/html; charset=utf-8' }, destroy() {}, resume() {} }); fn(res); res.emit('data', Buffer.from(page || 'rien')); res.emit('end'); res.emit('close'); }); return req; };
syncBuiltinESMExports();
const V = 'fr.vikidia.org', USA = { [V]: {
  'Parti démocrate (États-Unis)': 'Le Parti démocrate est un parti politique des États-Unis classé au centre gauche. Le Parti démocrate et le Parti républicain dominent la vie politique du pays.',
  'Parti républicain (États-Unis)': 'Le Parti républicain est un parti politique des États-Unis classé à droite. Il défend la baisse des impôts.',
  'Congrès des États-Unis': 'Le Congrès américain est une assemblée qui vote les lois du pays. Il est composé de la Chambre des représentants et du Sénat.',
  'Président des États-Unis': 'Le président des États-Unis est le chef du gouvernement et des armées.',
  'Élection présidentielle américaine': 'Le pays connaît le bipartisme : le Parti démocrate et le Parti républicain. Chacun des États élit des grands électeurs, qui choisissent le président.',
  'Cour suprême des États-Unis': 'La Cour suprême des États-Unis est le tribunal le plus haut du pays.',
} };
let wiki = USA; const reseau = async (url, o = {}) => { const u = String(url); if (u.includes('api.firecrawl.dev')) { recherches.push(JSON.parse(o.body).query); return Response.json({ data: { web: RESULTATS } }); } return fauxWiki(wiki)(url, o); };
beforeEach(() => { globalThis.fetch = reseau; wiki = USA; adresses.length = recherches.length = RESULTATS.length = 0; PAGES.clear(); });

const { lireDemande, sujetDe, aExpliquer, questionsDe } = await import('../src/animation/demande.mjs'), Sc = await import('../src/animation/scenario.mjs'), At = await import('../src/animation/atelier.mjs'), S = await import('../src/sessions.mjs'), D = await import('../src/discussion.mjs');
const { EN_ANIMATION, dateFr } = await import('../src/actualite.mjs'), { PHRASES } = await import('../src/animation/phrases-simples.mjs'), { faitsRecents, titreDePage, phrasesDe } = await import('../src/animation/actu.mjs'), { enrichir } = await import('../src/animation/faits.mjs'), { resteChezToi } = await import('../src/animation/prive.mjs'), { gabaritDe } = await import('../src/animation/gabarits.mjs');
const REPONSE = 'Aux États‑Unis, la politique tourne principalement autour de deux grands partis. Chacun a son programme, ses élus et ses électeurs, et ils se partagent le pouvoir au fil des élections. Le Congrès vote les lois et le président les applique.';
const QUESTION = 'explique moi la politique aux etats unis';
const politique = (...plus) => sur(QUESTION, ...plus), sur = (question, ...plus) => { const id = S.creer({}).id; for (const [qui, texte, x] of [['moi', question], ['lion', REPONSE], ...plus]) S.ajouter(id, qui, texte, x || {}); return id; };
const SOIR = ['fait une explication animé', 'fait une explication avec des animations et l\'actualité sur la situation etc....', 'fait une explications montages vidéos etc...', 'Fait une explications montages vidéos etc'];

const CLIC = [...SOIR, 'explique moi sa en animation', 'anime ton explication', 'explication animé plus détaillé', 'fait moi une video animé', 'fait un dessin animé', 'je veux une explication animé stp', 'une explcation animée', 'explicasion animée', 'fais une annimation', 'explique-moi en dessin animer', 'montre moi en animé', 'tu peux animer ça ?', 'explique moi avec des vidéos', 'fais une vidéo explicative', 'explication en vidéo', 'fais une explication en 3D avec des animations', 'fais une vidéo qui explique ça', 'fais moi un dessin animé qui explique tout ça', 'animation stp', 'je veux que tu expliques en animation', 'fé une explication animé', 'fait une explication animé de ta réponse', 'fais une explication vidéo'];
const SUJETS = { 'je veux une explication animé sur la politique aux etats unis': 'la politique aux etats unis', 'explique moi la politique américaine en animé': 'la politique américaine', 'fait une animation de la photosynthese': 'la photosynthese', 'fait une explication animé de comment marche un vaccin': 'comment marche un vaccin', 'anime moi la photosynthèse': 'la photosynthèse', 'fait une video animé sur les volcans': 'les volcans', 'fait une explication animé des trous noirs': 'les trous noirs', 'une video qui explique l\'inflation': 'l\'inflation', 'explique moi les trous noirs avec une vidéo': 'les trous noirs', 'fait une explication montage video sur la politique americaine etc...': 'la politique americaine', 'explication animé : les séismes': 'les séismes', 'explique comment vole un avion en animation': 'comment vole un avion', 'fait une animation qui montre comment le coeur bat': 'comment le coeur bat', 'fait une explication animé politique etats unis': 'politique etats unis' };
// Des réglages (« en français », « de 2 minutes »), jamais un sujet ; et les tournures trouvées à la relecture.
CLIC.push('fais une explication animée en français', 'fais une explication animée de 2 minutes', 'fais une explication animée étape par étape', 'fais une explication animée claire', 'fais une explication animée en 3 scènes', 'fais une explication animée avec l\'actualité de cette semaine', 'explique moi comme à un enfant en vidéo', 'fais une explication animée pour un enfant de 5 ans', 'fais la même chose en animation', 'fais moi une petite vidéo pour comprendre', 'fais une explication annimer', 'fais une explication animée sur la situation', 'explique moi mieux en animation');
Object.assign(SUJETS, { 'fais une explication animée sur la voix': 'la voix', 'fais une explication animée sur l\'image et le son': 'l\'image et le son', 'explique moi en animation la politique aux états unis': 'la politique aux états unis', 'explique en dessin animé les trous noirs': 'les trous noirs', 'parle moi de la bourse en animation': 'la bourse', 'c\'est quoi l\'inflation en animation': 'l\'inflation', 'je veux comprendre l\'inflation en vidéo': 'l\'inflation', 'fais une vidéo sur le big bang': 'le big bang', 'fais une explication animée sur l\'élection américaine avec l\'actualité': 'l\'élection américaine', 'fait une explication animé sur la guerre en ukraine avec l\'actualité': 'la guerre en ukraine', 'fais une explication animée sur la guerre de 1914': 'la guerre de 1914', 'fais une explication animée sur la semaine de 4 jours': 'la semaine de 4 jours' });
const PIEGES = ['plus d\'animation', 'super explication animée', 'c\'est une animation', 'explique moi un film', 'donne moi un film d\'animation', 'propose moi un dessin animé', 'fais un texte animé', 'explique moi comment monter une vidéo', 'fais un montage des vidéos du dossier Vacances avec explication', 'fais une vidéo de mes vacances', 'fais moi une vidéo sur mon entreprise', 'fais une présentation animée', 'anime cette vidéo', 'montage animé', 'comment faire un montage vidéo ?', 'comment faire une explication animée ?', 'fais un montage vidéo', 'monte ma vidéo', 'fais un montage de mes vacances', 'quel logiciel pour un montage vidéo ?', 'explique moi le montage vidéo', 'explique la vidéo', 'explique-moi cette animation', 'explique moi comment faire un montage vidéo', 'explique moi les étapes d\'un montage vidéo', 'anime mon logo', 'quel dessin animé regarder ce soir', 'les meilleurs animes 2026', 'mon animal est malade', 'anime la réunion de lundi', 'qui a animé l\'émission', 'ne fais pas d\'animation', 'l\'explication animée ne marche pas', 'supprime l\'animation', 'explique plus simplement', 'explique moi la photosynthèse', 'fais-moi une vidéo', 'merci pour l\'explication animée', 'explique l\'application', 'il a fait une explication animée', 'j\'ai regardé un dessin animé hier', 'tu veux une animation ?', 'résume cette vidéo', 'fais une vidéo avec mes photos', 'explique les animations CSS', 'coupe la vidéo à 30 secondes'];
test('Toutes les façons de demander l’explication animée, fautes comprises', () => {
  for (const t of CLIC) { assert.equal(lireDemande(t)?.sorte, 'clic', t); assert.ok(Sc.veutAnimation(t), t); }
  for (const [t, s] of Object.entries(SUJETS)) { assert.equal(lireDemande(t)?.sujet, s, t); assert.equal(Sc.sujetAnimation(t), s, t); assert.ok(!Sc.veutAnimation(t), t); }
  assert.ok(lireDemande(SOIR[1]).actualite); assert.equal(lireDemande(SOIR[0]).actualite, undefined);
});
test('Un vrai travail sur un fichier, une question sur le montage, un refus ou un avis : ce n’est pas cette demande', () => {
  for (const t of PIEGES) { assert.equal(lireDemande(t), null, t); assert.ok(!Sc.veutAnimation(t), t); assert.equal(Sc.sujetAnimation(t), null, t); }
});
test('Le sujet d’une question, avec le nom du pays bien écrit', () => {
  for (const [q, s] of [['explique moi la politique aux etats unis', 'la politique aux États-Unis'], ['peux-tu m’expliquer l’inflation ?', 'l’inflation'], ['c’est quoi un trou noir ?', 'un trou noir'], ['parle-moi de la photosynthèse stp', 'la photosynthèse'], ['comment vole un avion ?', 'comment vole un avion'], ['la politique aux états unis', 'la politique aux États-Unis']]) assert.equal(sujetDe(q), s, q);
});
test('« Explique-moi la politique aux États-Unis » part chercher une réponse ; « explique-moi ce que tu sais faire » parle de Léo', async () => {
  for (const q of ['explique moi la politique aux etats unis', 'explique-moi les trous noirs', 'explique la photosynthese', 'peux tu m’expliquer la bourse ?', 'explique moi comment vole un avion', 'explique le cerveau humain', 'explique moi les cartes géographiques', 'esplique moi les trous noirs']) { assert.ok(aExpliquer(q), q); assert.doesNotMatch((await D.repondre(q, { nouvelle: true })).texte, /Je trie tes mails/, q); }
  for (const q of ['explique', 'explique mieux', 'explique moi ça', 'explique pourquoi', 'explique moi cette page', 'explique moi comment ça marche', 'explique moi comment brancher gmail', 'explique moi l’extension', 'explique moi Dis Léo', 'explique autrement', 'explique en détail', 'explique la suite', 'explique moi ma facture', 'explique le cerveau', 'photosynthèse']) assert.ok(!aExpliquer(q), q);
  assert.match((await D.repondre('explique moi ce que tu sais faire', { nouvelle: true })).texte, /Je trie tes mails/);
});
test('Son essai du 28 décembre : les quatre phrases donnent le dessin animé de la politique, tout de suite, sans source au départ', { timeout: 60_000 }, async () => {
  for (const t of SOIR) {
    const r = await D.repondre(t, { session: politique() }); assert.ok(r.animation, `${t} → ${r.texte}`); assert.doesNotMatch(r.texte, /montage vidéo|3D|installe|FFmpeg/i, t);
    const s = At.lire(r.animation.id).scenario; assert.equal(s.titre, 'La politique aux États-Unis', t); assert.ok(s.scenes.length >= 5, t);
  }
});
test('Dans la même conversation, ses anciens échecs ne deviennent pas le sujet', { timeout: 60_000 }, async () => {
  const montage = { sources: [{ n: 1, url: 'https://montage.exemple/a', titre: 'Montage', site: 'montage.exemple' }] };
  const id = politique(['moi', SOIR[2]], ['lion', 'Le montage vidéo consiste à arranger les plans tournés [1]. La première étape est d’importer tous les fichiers dans le logiciel [1].', montage]);
  const r = await D.repondre('fait une explication animé', { session: id }), s = At.lire(r.animation.id).scenario; assert.equal(s.titre, 'La politique aux États-Unis'); assert.doesNotMatch(JSON.stringify(s), /montage/i);
});
test('Sans sujet en cours : une question courte ; un sujet qui parle de lui attend son clic', async () => {
  for (const t of SOIR) { const r = await D.repondre(t, { nouvelle: true }); assert.match(r.texte, /^Une vidéo pour expliquer quoi \?/, t); assert.equal(r.animation, undefined); }
  for (const q of ['explique moi la maladie de ma mère', 'explique la dispute entre sophie et kevin', 'explique moi paul.exemple@exemple.com', 'mal au ventre et fièvre depuis trois jours', 'pourquoi elle ne répond plus']) {
    const id = S.creer({}).id; S.ajouter(id, 'moi', q); S.ajouter(id, 'lion', 'Une réponse, sans rien lire sur le web.'); adresses.length = recherches.length = 0;
    const r = await D.repondre(SOIR[0], { session: id }); assert.equal(r.animation, undefined, q); assert.match(r.choix[0], /^Cherche des sources sur le web/, q); assert.deepEqual([adresses.length, recherches.length], [0, 0], `rien ne part : ${q}`);
  }
  for (const q of ['sa femme est partie', 'Paul Exemple', 'l’affaire de Dupont', 'le code 4521']) assert.ok(resteChezToi(q), q);
  adresses.length = recherches.length = 0; await D.repondre('explique-moi la dispute entre sophie et kevin en vidéo', { nouvelle: true }); await D.repondre('fais une explication animée sur l’accident de Sophie et l’actualité', { nouvelle: true }); assert.deepEqual([adresses.length, recherches.length], [0, 0], '« actualité » ne lève pas la garde');
  for (const q of ['la vitesse du son', 'l’Afrique', 'la douleur', 'la Côte d’Ivoire', 'la Banque mondiale', 'le Brexit', 'Google', 'la théorie de Darwin', 'la maladie d’Alzheimer', 'la politique aux États-Unis', 'la Révolution française', 'la fièvre jaune', 'la guerre de 1914-1918', 'comment les plantes respirent', 'le lac Victoria']) assert.ok(!resteChezToi(q), q);
});
test('Politique : les deux camps ou aucun, même geste, même nombre d’idées, leurs mots ; aucun cerveau ne réécrit', async () => {
  const f = await enrichir({ question: 'la politique aux États-Unis', sujet: 'la politique aux États-Unis', faits: [{ n: 1, texte: 'Deux grands partis dominent la vie politique américaine.', source: { n: 1, url: 'https://a.exemple/p', titre: 'A', site: 'a.exemple' } }] });
  let appele = 0; const s = await Sc.ecrireScenario({ question: 'la politique aux États-Unis', faits: f, rediger: async () => { appele++; return '{"scenes":[{"fait":1,"phrase":"Chacun pour soi contre on s’entraide."}]}'; } });
  const textes = s.scenes.map(x => x.texte); assert.ok(textes.includes(PHRASES.usa.democrates) && textes.includes(PHRASES.usa.republicains), textes.join('\n')); assert.doesNotMatch(textes.join(' '), /chacun pour soi/i);
  const camp = t => s.scenes.find(x => x.texte === t).tableau.gestes.map(g => g.verbe); assert.deepEqual(camp(PHRASES.usa.democrates), camp(PHRASES.usa.republicains));
  for (const t of [PHRASES.usa.democrates, PHRASES.usa.republicains]) { assert.match(t, /^Dans son programme de 2024, le Parti \S+ dit vouloir /); assert.equal(t.split(/, (?!le Parti)| et /).length, 3, t); }
  wiki = { [V]: { ...USA[V], 'Parti républicain (États-Unis)': 'Une page vide.' } };
  const seul = await enrichir({ question: 'la politique aux États-Unis', sujet: 'la politique aux États-Unis', faits: f.slice(0, 1) }), un = Sc.sansCerveau({ question: 'la politique aux États-Unis', faits: seul });
  for (const [camp, page] of [['democrates', '2024-democratic-party-platform'], ['republicains', '2024-republican-party-platform']]) { const x = un.scenes.find(y => y.texte === PHRASES.usa[camp]); assert.ok(x, `${camp} : même quand l’encyclopédie n’a rien sur ce camp`); assert.ok(un.sources.find(y => y.n === x.fait.n).url.endsWith(page), 'sa page est son propre programme'); }
});
test('Politique aux États-Unis : le sujet en général seulement ; faute de place, les deux camps partent ensemble', async () => {
  for (const q of ['la politique aux États-Unis', 'c’est quoi la politique americaine en ce moment ?', 'les partis politiques aux états unis', 'la différence entre démocrates et républicains']) assert.equal(gabaritDe(q)?.id, 'usa', q);
  for (const q of ['l’élection de Miss USA', 'la politique étrangère américaine en Ukraine', 'la politique monétaire américaine', 'l’assassinat du président Kennedy', 'le congrès américain de cardiologie']) assert.notEqual(gabaritDe(q)?.id, 'usa', q);
  for (const max of [4, 5, 6, 7]) { const l = await enrichir({ question: 'la politique aux États-Unis', faits: [], vide: true, max }), a = l.filter(f => /^(?:democrates|republicains)$/.test(f.etape) && !f.reserve).length; assert.ok(a === 0 || a === 2, `${max} : ${a}`); }
});
test('Une nouvelle : le titre d’un journal, jamais une question, un avis, un guide, un vieux fait ou une phrase du site', async () => {
  const lire = async () => '', faire = (l, plus = {}) => faitsRecents('la politique aux États-Unis', { max: 20, lire, chercher: async () => ({ resultats: l.map((titre, i) => ({ titre, url: `https://j${i}.exemple.org/a`, dateTexte: '27 décembre 2026', extrait: '', ...plus })) }) });
  const oui = ['États-Unis : le Congrès termine l’année sans adopter la loi de défense', 'Politique aux États-Unis : le Sénat adopte la loi sur les puces'], non = ['Politique : Dupont est le pire président des États-Unis', 'États-Unis : le président est-il malade et incapable de gouverner ?', 'Comment fonctionne la politique aux États-Unis', 'En 2016, la politique des États-Unis change de président', 'Notre politique de confidentialité a changé aux États-Unis', 'À mon avis, la politique des États-Unis change trop vite', 'États-Unis : « nous devons tous dire non à cette politique », dit un sénateur', 'États-Unis : la politique du logement en jeu...'];
  assert.deepEqual((await faire([`${oui[0]} - Le Journal`, `EN DIRECT. ${oui[1]} | La Gazette`, ...non])).faits.map(f => f.texte), oui.map(t => `${t}.`));
  const { faits } = await faitsRecents('la politique aux États-Unis', { lire, chercher: async () => ({ resultats: ['Le Journal', 'La Gazette'].map((journal, i) => ({ titre: `${oui[i]} - ${journal}`, journal, url: `https://news.google.com/rss/articles/${i}`, dateTexte: '27 décembre 2026' })) }) });
  assert.deepEqual(faits.map(f => f.source.site), ['Le Journal', 'La Gazette'], 'deux journaux trouvés par le même moteur');
});
test('Le titre retrouve ses accents dans les pages lues ; une page en anglais n’est pas lue à voix haute ; une nouvelle sans image juste montre un journal', () => {
  const u = n => ({ n, url: `https://site${n}.exemple.org/p`, titre: 'T', site: `site${n}.exemple.org` }), faits = [{ n: 1, texte: 'Le réchauffement climatique fait fondre les glaciers.', source: u(1) }, { n: 2, texte: 'Le réchauffement fait monter la mer.', source: u(2) }];
  assert.equal(Sc.sansCerveau({ question: 'explique moi le rechauffement climatique', faits }).titre, 'Le réchauffement climatique');
  assert.deepEqual(Sc.faitsDe({ texte: 'The climate of the planet is warming and the ice is melting. [1]\n\nLe climat se réchauffe et la glace fond. [2]', sources: [u(1), u(2)] }).map(f => f.n), [2]);
  const n = Sc.sansCerveau({ question: 'la politique aux États-Unis', faits: [{ n: 1, texte: 'Pékin réagit aux annonces de Washington.', recent: true, rang: 0, source: { ...u(1), date: '27 décembre 2026' } }] }).scenes[1]; assert.equal(n.court, 'Le 27 décembre 2026'); assert.deepEqual(n.tableau.acteurs.map(x => x.dessin), ['newspaper']);
});
test('Deuxième relecture : le sujet garde tous ses mots, un vrai fait reste un fait, un mot juste reste le même', () => {
  for (const t of ['comment parler à un enfant', 'la violence faite à un enfant', 'le lait pour bébé', 'l\'eau claire', 'l\'argent facile', 'le mieux vivre', 'les verbes en anglais', 'l\'apprentissage par l\'image', 'l\'histoire', 'l\'histoire du dessin animé', 'l\'art et la vidéo', 'la presse et l\'actualité au XIXe siècle']) assert.equal(lireDemande(`fais une explication animée sur ${t}`)?.sujet, t, t);
  for (const [q, s] of [['explique-moi ce qu\'est un vaccin', 'un vaccin'], ['explique-moi en gros la bourse', 'la bourse']]) { assert.ok(aExpliquer(q), q); assert.equal(sujetDe(q), s); }
  const u = { n: 1, url: 'https://site.exemple.org/p', titre: 'T', site: 'site.exemple.org' }, garde = t => Sc.faitsDe({ texte: `${t} [1]`, sources: [u] }).length;
  for (const t of ['Le Congrès a deux chambres – Sénat et Chambre des représentants.', 'Le cœur bat 100 000 fois par jour - Inserm.', 'Une question demeure : pourquoi le ciel est bleu.', 'Le Museum of Modern Art and the Guggenheim attirent beaucoup de visiteurs.']) assert.equal(garde(t), 1, t);
  for (const t of ['Les causes du changement climatique - Climat Action', 'Biographie de Dupont (1949-1987) - Encyclopédie Exemple']) assert.equal(garde(t), 0, t);
  for (const [q, texte, titre] of [['pourquoi un aimant attire ?', 'Le fer est attiré par un aimant de cette sorte.', 'Pourquoi un aimant attire ?'], ['la marche', 'Le marché fixe les prix de vente.', 'La marche']]) assert.equal(Sc.sansCerveau({ question: q, faits: [{ n: 1, texte, source: u }] }).titre, titre);
});
test('Un seul camp dans les pages trouvées : aucun des deux, même sans encyclopédie ; une page piégée ne bloque pas Léo', { timeout: 60_000 }, async () => {
  globalThis.fetch = async () => { throw new TypeError('fetch failed'); }; const u = { n: 1, url: 'https://site.exemple.org/p', titre: 'T', site: 'site.exemple.org' }, f = l => l.map(texte => ({ n: 1, texte, source: u }));
  for (const q of ['la politique aux États-Unis', 'les démocrates et les républicains', 'la politique étrangère américaine']) assert.deepEqual((await enrichir({ question: q, faits: f(['Les démocrates gagnent des sièges au Sénat.', 'Le pays compte cinquante États.']) })).map(x => x.texte), ['Le pays compte cinquante États.'], q);
  for (const x of ['<meta property="og:title" ', '<p ', '<p>x </p']) { const page = x.repeat(Math.floor(400_000 / x.length)); dansLeTemps(() => { titreDePage(page); phrasesDe(page, () => 1); }, 500, `page de « ${x} »`); }
});
test('Le nom d’une page n’est pas un fait', () => {
  const s = [1, 2, 3, 4].map(n => ({ n, url: `https://site${n}.exemple.org/p`, titre: 'T', site: `site${n}.exemple.org` })), texte = 'Voici ce que j’ai trouvé de plus pertinent :\n[1] Les causes du changement climatique - Climat Action\nx\n\n[2] Qu’est-ce que le climat ? | Météo\nx\n\n[3] Système politique américain : comment ça marche\nx\n\n[4] Page\nLe climat change quand l’air se réchauffe partout.';
  for (const x of s) x.titre = /\[\d\] (.+)/.exec(texte.split('\n').find(l => l.startsWith(`[${x.n}]`)))[1];
  assert.deepEqual(Sc.faitsDe({ texte, sources: s }).map(f => f.texte), ['Le climat change quand l’air se réchauffe partout.']);
});
test('L’actualité demandée : des pages récentes, une date par nouvelle, mot pour mot, des journaux différents', { timeout: 60_000 }, async () => {
  const jour = n => new Date(Date.now() - n * 86_400_000), dire = [['a', 2, 'Politique : le Sénat des États-Unis a voté lundi une loi sur le budget.'], ['b', 5, 'La politique du logement aux États-Unis sera débattue au Congrès en janvier.'], ['c', 400, 'Une vieille nouvelle sur la politique des États-Unis reste dehors.']];
  for (const [k, j, t] of dire) { const url = `https://journal-${k}.exemple.org/article`; PAGES.set(url, `<html><head><title>Titre ${k}</title><meta property="article:published_time" content="${jour(j).toISOString()}"></head><body><main><article><h1>Titre ${k}</h1><p>${t}</p></article></main></body></html>`); RESULTATS.push({ title: `Politique aux États-Unis ${k}`, url, description: t }); }
  const r = await D.repondre(SOIR[1], { session: sur('comment marchent les partis politiques aux états unis ?') }), s = At.lire(r.animation.id).scenario; assert.ok(recherches.length, 'il a cherché du récent');
  for (const [k, j, t] of dire.slice(0, 2)) { const x = s.scenes.find(y => y.texte === t); assert.ok(x, t); assert.equal(x.court, `Le ${dateFr(jour(j))}`); assert.equal(x.dit, undefined); assert.equal(s.sources.find(y => y.n === x.fait.n).date, dateFr(jour(j)), k); assert.ok(r.texte.includes(dateFr(jour(j)))); }
  assert.doesNotMatch(JSON.stringify(s), /vieille nouvelle/); assert.ok(s.scenes.some(x => x.texte === PHRASES.usa.congres), 'l’explication reste');
  const vide = await faitsRecents('la politique', { chercher: async () => ({ resultats: [] }) }); assert.deepEqual(vide.faits, []);
});
test('Rien de récent : Léo le dit, et explique quand même', { timeout: 60_000 }, async () => {
  const r = await D.repondre(SOIR[1], { session: politique() }); assert.ok(r.animation, r.texte); assert.match(r.texte, /pas trouvé de nouvelle de moins d’un mois/);
});
test('Le bouton est sous une réponse sans source qui explique le monde, et nulle part ailleurs', () => {
  const r = { texte: REPONSE, comprisPar: 'cerveau', humeur: 'explique' };
  for (const q of ['explique moi la politique aux etats unis', 'la politique aux états unis', 'comment vole un avion ?', 'c’est quoi l’inflation']) { assert.ok(At.explique(q, r), q); assert.deepEqual(At.avecBouton(r, [], { expliquee: true }).choix, [EN_ANIMATION]); }
  for (const q of ['écris un mail à mon patron', 'traduis ce texte', 'comment je peux soigner ma mère ?', 'écris du code en python', 'j’ai envie de disparaître', 'raconte une blague', 'le salaire de Paul Mbarga']) assert.ok(!At.explique(q, r), q);
  for (const x of [{ ...r, prive: true }, { ...r, carte: 'x' }, { ...r, texte: 'Oui.' }, { ...r, comprisPar: undefined }, { ...r, action: 'mail' }]) assert.ok(!At.explique('la politique aux états unis', x));
});

// L'essai raté du 30 déc. 2026 : 353 caractères, des consignes et des fautes. Léo avait répondu « C'est du montage vidéo ».
const LONGUE = 'fait une explication animé de l\'évolution d\'une personne qui devient milliardaire grace à la tec tu explques dans la vidéo dans quoi il doit investir en premier comment structurer sa fortune etc..... note qu\'il a 25 ans et est devenu millairdaire en vendant un produit numérique IA à une grande structure à 48,9milliards de dollars et à gardé etc.......';
test('Une longue demande avec ses consignes : le sujet d’un côté, ce que tu veux y voir de l’autre', () => {
  const r = lireDemande(LONGUE); assert.equal(r.sorte, 'sujet'); assert.equal(r.sujet, 'l\'évolution d\'une personne qui devient milliardaire grace à la tec');
  for (const m of ['25 ans', '48,9milliards de dollars', 'produit numérique IA', 'à gardé']) assert.ok(r.consignes.includes(m), m);
  assert.deepEqual(questionsDe(r.consignes), ['dans quoi il doit investir en premier', 'comment structurer sa fortune']);
  const L = { 'fais une explication animée sur le café, tu expliques d\'où il vient, comment on le torréfie et pourquoi il réveille. note que c\'est pour des enfants': ['le café', ['d\'où il vient', 'comment on le torréfie', 'pourquoi il réveille']],
    'Fais une explication animée sur les trous noirs.\nMontre comment ils naissent.\nSois simple.': ['les trous noirs', ['comment ils naissent']], 'fais une explication animée, tu expliques comment marche un vaccin et note que c\'est pour ma classe': ['comment marche un vaccin', []],
    'fais une explication animée sur le pain. Il faut montrer le site internet du boulanger': ['le pain', []], 'fais une vidéo qui explique comment le lait devient du fromage tu montres la ferme et la cave': ['comment le lait devient du fromage', []],
    'fais une explication animée sur l\'histoire de M. Dupont le boulanger': ['l\'histoire de M. Dupont le boulanger', []], 'fais une explication animée sur U.S.A. et la Chine': ['U.S.A. et la Chine', []], 'fais une explication animée sur pourquoi il faut dormir': ['pourquoi il faut dormir', []], 'fais une explication animée de comment tu marches': ['comment tu marches', []] };
  for (const [t, [s, q]] of Object.entries(L)) { const x = lireDemande(t); assert.equal(x?.sujet, s, t); assert.deepEqual(questionsDe(x.consignes), q, t); }
  const seul = lireDemande('fais une explication animée. Je veux que ce soit court et drôle'); assert.equal(seul.sorte, 'clic'); assert.match(seul.consignes, /court et drôle/); assert.ok(Sc.veutAnimation(`fais une explication animée. Je veux que ce soit ${'très '.repeat(60)}drôle`));
  for (const t of ['monte ma vidéo de vacances, tu expliques chaque plan en animation', 'fais un montage vidéo de mes vacances. ajoute une explication animée au début', 'écris un mail à Paul pour lui dire que la vidéo est prête. explique bien que l\'animation est finie', 'j\'ai regardé une explication animée hier. Tu peux me dire comment dormir mieux ?']) assert.equal(lireDemande(t), null, t);
});
test('Une longue demande ne fait pas attendre', () => { for (const t of ['tu dis que '.repeat(360), 'a, '.repeat(1300), '. '.repeat(1900), 'fais une explication animée sur le pain. '.repeat(95), ' '.repeat(3900) + 'x']) dansLeTemps(() => lireDemande(t), 400); });
test('Tes questions partent aussi dans la recherche, sauf ce qui parle de toi', async () => {
  await D.repondre('fais une explication animée sur le café, tu expliques comment on le torréfie et pourquoi il réveille ma femme Awa', { nouvelle: true });
  assert.ok(recherches.some(q => /torréfie/.test(q)), recherches.join(' | ')); assert.ok(!recherches.some(q => /Awa/.test(q)), recherches.join(' | '));
});
test('Sa longue demande donne une simulation calculée sur le PC : aucune page demandée, et jamais « C’est du montage vidéo »', async () => {
  const r = await D.repondre(LONGUE, { nouvelle: true }), s = At.lire(r.animation.id).scenario;
  assert.match(r.texte, /Noé, un personnage inventé/); assert.match(r.texte, /48,9 milliards de dollars, âge à la vente 25 ans/); assert.match(r.texte, /tout gardé, mets 100 %/); assert.doesNotMatch(r.texte, /montage/);
  assert.deepEqual([recherches.length, adresses.length], [0, 0]); assert.equal(s.simulation.variante, 'vente'); assert.ok(s.scenes.length >= 14); assert.ok(s.scenes.some(x => /En premier/.test(x.texte)) && s.scenes.some(x => /range sa fortune/.test(x.texte)));
});
test('« fais une simulation de… » : une chose du monde s’explique en dessin animé ; un entretien ou un prêt simulé, c’est autre chose', () => {
  for (const [t, s] of [['fais une simulation de la terre qui tourne', 'la terre qui tourne'], ['fais une simulation du système solaire', 'le système solaire'], ['simule comment marche un volcan', 'comment marche un volcan']]) assert.equal(lireDemande(t)?.sujet, s, t);
  for (const t of ['simule un entretien d\'embauche', 'fais une simulation de crédit immobilier', 'simule un client mécontent', 'un jeu de simulation', 'la simulation ne marche pas']) assert.equal(lireDemande(t), null, t);
});
