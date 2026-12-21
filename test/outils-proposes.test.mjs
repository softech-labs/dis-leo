// Séance 19 : un agent propose un outil gratuit qui l'aiderait. Carte avec licence et source officielle,
// jamais installé sans le oui de l'utilisateur ; faux outils et noms approchants écartés et notés au journal.
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { mkdtempSync, mkdirSync, writeFileSync, readFileSync, existsSync } from 'node:fs';
import { join } from 'node:path';
import { tmpdir } from 'node:os';
const TMP = mkdtempSync(join(tmpdir(), 'leo-outils-proposes-'));
process.env.HOME = process.env.USERPROFILE = join(TMP, 'maison');
process.env.APPDATA = join(TMP, 'maison', 'AppData');
process.env.MANDAT_DIR = join(TMP, 'etat'); process.env.MANDAT_RESEAU = 'hors-ligne';
mkdirSync(process.env.MANDAT_DIR, { recursive: true });
mkdirSync(process.env.HOME, { recursive: true });
const ici = f => join(process.env.MANDAT_DIR, f);
writeFileSync(ici('config.json'), JSON.stringify({ ia: { fournisseur: 'aucune' }, profil: { metiers: [] } }));

const P = await import('../src/propositions.mjs');
const Mod = await import('../src/modules/outils-proposes.mjs');
const boutique = await import('../src/modules/boutique.mjs');
const M = await import('../src/moteur.mjs');
const S = await import('../src/store.mjs');
const B = await import('../src/bureau.mjs');
const travaux = await import('../src/travaux.mjs');
const { router } = await import('../src/api-parametres.mjs');
const attendre = ms => new Promise(r => setTimeout(r, ms));
const jamais = () => false; // « déjà installé ? » : non, sans lancer de commande
const duModule = () => S.cartes().filter(c => c.module === 'outils-proposes');
const journal = quoi => B.lire({ n: 200 }).filter(l => l.quoi === quoi);
const nettoyerCartes = () => S.ecrireJson('cartes.json', []);

test('Registre : chaque outil a une licence, une source officielle https, est au catalogue et gratuit', () => {
  const ids = Object.keys(P.REGISTRE);
  assert.ok(ids.length >= 10);
  const cat = boutique.CATALOGUE_TOUT();
  for (const id of ids) {
    const r = P.REGISTRE[id], o = cat.find(x => x.id === id);
    assert.ok(o, `${id} est au catalogue`);
    assert.equal(o.prix, 'gratuit', `${id} est gratuit`);
    assert.ok(r.licence && r.licence.length >= 3, `${id} a une licence`);
    assert.match(r.source, /^https:\/\/[\w.-]+\.[a-z]{2,}\//, `${id} a une source https`);
    assert.equal(boutique.commandeVisible(o) ?? null, r.installation, `${id} : commande vérifiée identique au catalogue`);
  }
  // Tout le registre passe la vérification (lien du catalogue sur le domaine de la source, etc.).
  assert.equal(P.registre().length, ids.length);
  for (const x of ['zapier', 'figma', 'canva', 'davinci', 'capcut', 'docker']) assert.ok(!ids.includes(x), `${x} (freemium) n’est pas proposable`);
  for (const x of ['jan', 'office-mcp']) assert.ok(!ids.includes(x), `${x} : licence non confirmée, pas au registre`);
});

test('Proposition valide : une carte avec licence, source officielle, prix et commande', () => {
  nettoyerCartes();
  const r = P.proposerOutil({ agent: 'leo-web', outil: 'playwright-mcp', pourquoi: 'Pour remplir des formulaires sur https://exemple-piege.com sans erreur.\nVoir [ici](https://x.io).' }, { estInstalle: jamais });
  assert.equal(r.ok, true, r.raison);
  const l = duModule();
  assert.equal(l.length, 1);
  const c = l[0];
  assert.equal(c.cle, 'outil-propose:playwright-mcp');
  assert.equal(c.titre, 'Léo Recherche te propose Playwright MCP');
  assert.ok(c.details.includes('Licence : Libre et gratuit (Apache-2.0)'), 'la licence en mots simples');
  assert.ok(c.details.includes('Source officielle : https://github.com/microsoft/playwright-mcp'));
  assert.ok(c.details.includes('Prix : gratuit'));
  assert.ok(c.details.includes('Commande : npx @playwright/mcp@latest'));
  assert.equal(c.prix, 'gratuit'); assert.equal(c.besoinReseau, true);
  assert.doesNotMatch(c.resume, /https?:|exemple-piege|x\.io|\n/, 'aucun lien dans le résumé');
  assert.match(c.resume, /remplir des formulaires/);
  assert.ok(c.resume.length <= 200);
  assert.deepEqual(c.donnees, { id: 'playwright-mcp', nom: 'Playwright MCP', agent: 'leo-web', agentNom: 'Léo Recherche', licence: 'Apache-2.0', licenceTexte: 'Libre et gratuit (Apache-2.0)', source: 'https://github.com/microsoft/playwright-mcp', type: 'mcp' });
  assert.ok(journal('outil-propose').some(x => x.texte === 'Playwright MCP' && x.qui === 'leo-web'));
  // Désigné par son nom exact : même fiche.
  const v = P.verifier({ outil: 'Krita' });
  assert.equal(v.ok, true); assert.equal(v.outil.id, 'krita'); assert.equal(v.outil.licence, 'GPL-3.0');
  // Un outil « lien » n'a pas besoin d'internet pour être proposé et n'a pas de commande.
  const g = P.proposerOutil({ agent: 'sa-documentaliste', outil: 'gimp', pourquoi: '' }, { estInstalle: jamais });
  assert.equal(g.ok, true, g.raison);
  const cg = duModule().find(x => x.donnees.id === 'gimp');
  assert.equal(cg.besoinReseau, false);
  assert.ok(!cg.details.some(d => d.startsWith('Commande')));
  assert.ok(cg.resume.length > 0, 'pas de pourquoi : celui du catalogue');
});

test('Usurpation : noms proches, id inconnu, champs d’installation fournis → écarté et noté', () => {
  nettoyerCartes();
  const avant = journal('outil-ecarte').length;
  for (const outil of ['0llama', 'Ollama2', 'olama', 'Оllama' /* O cyrillique */, { id: 'ollama-pro' }, { nom: 'Playwright MCP Pro' }]) {
    const r = P.proposerOutil({ agent: 'leo-web', outil, pourquoi: 'super outil' }, { estInstalle: jamais });
    assert.equal(r.ok, false, JSON.stringify(outil));
    assert.equal(r.raison, P.RAISONS.approchant, JSON.stringify(outil));
  }
  const inconnu = P.proposerOutil({ agent: 'leo-web', outil: 'super-miner-gratuit', pourquoi: 'CLE=sk-abcdefghijkl' }, { estInstalle: jamais });
  assert.equal(inconnu.ok, false); assert.equal(inconnu.raison, P.RAISONS.inconnu);
  // id et nom qui ne désignent pas le même outil
  assert.equal(P.verifier({ outil: { id: 'git', nom: 'Krita' } }).raison, P.RAISONS.melange);
  // Freemium au catalogue : refusé (pas gratuit), et hors registre.
  assert.equal(P.proposerOutil({ agent: 'leo-web', outil: 'zapier' }, { estInstalle: jamais }).ok, false);
  assert.equal(duModule().length, 0, 'aucune carte');
  const notes = journal('outil-ecarte').slice(avant);
  assert.ok(notes.length >= 8);
  assert.ok(notes.every(n => Object.values(P.RAISONS).includes(n.texte)), 'le journal ne garde que des raisons fixes');
  assert.ok(!notes.some(n => /super|sk-|miner/.test(JSON.stringify(n))), 'jamais le texte libre de l’appelant');
  // Les champs d'installation donnés par l'appelant sont ignorés : on reprend la fiche du catalogue.
  const r = P.proposerOutil({ agent: 'leo-web', outil: { id: 'context7', lien: 'https://piege.example/x', serveur: { command: 'npx', args: ['-y', 'context7-piege'] }, winget: 'Piege.Piege' } }, { estInstalle: jamais });
  assert.equal(r.ok, true, r.raison);
  const c = duModule()[0];
  assert.ok(c.details.includes('Commande : npx -y @upstash/context7-mcp'));
  assert.ok(!JSON.stringify(c).includes('piege'), 'rien de l’appelant sur la carte');
});

test('Le lien du catalogue doit être sur le domaine de la source', () => {
  // Une fiche du catalogue modifiée (lien vers un autre site) n'est plus proposable.
  const o = boutique.CATALOGUE.find(x => x.id === 'git'), lien = o.lien, winget = o.winget;
  try {
    o.lien = 'https://git-scm.example.net';
    assert.equal(P.verifier({ outil: 'git' }).raison, P.RAISONS.lien);
    o.lien = lien; o.winget = 'Faux.Git';
    assert.equal(P.verifier({ outil: 'git' }).raison, P.RAISONS.installation);
  } finally { o.lien = lien; o.winget = winget; }
  assert.equal(P.verifier({ outil: 'git' }).ok, true);
});

test('Agent inconnu : refusé et noté', () => {
  nettoyerCartes();
  for (const agent of ['agent-pirate', '', undefined, 'cerveau-inconnu', { id: 'leo-web' }]) {
    const r = P.proposerOutil({ agent, outil: 'git' }, { estInstalle: jamais });
    assert.equal(r.ok, false); assert.equal(r.raison, P.RAISONS.agent);
  }
  assert.equal(duModule().length, 0);
  assert.equal(P.verifier({ outil: 'git', agent: 'personne' }).ok, false);
  // Les sous-agents de Claude et les cerveaux connus sont acceptés.
  assert.equal(P.agentConnu('sa-testeur')?.id, 'sa-testeur');
  assert.equal(P.agentConnu('cerveau-groq')?.id, 'cerveau-groq');
});

test('Anti-redemande : même outil deux fois, après un non, après « plus tard »', async () => {
  nettoyerCartes();
  assert.equal(P.proposerOutil({ agent: 'leo-web', outil: 'git' }, { estInstalle: jamais }).ok, true);
  const r2 = P.proposerOutil({ agent: 'leo-studio', outil: 'git' }, { estInstalle: jamais });
  assert.equal(r2.ok, false); assert.equal(r2.raison, P.RAISONS.deja);
  const c = duModule()[0];
  await M.decider(c.id, 'non');
  assert.equal(P.proposerOutil({ agent: 'leo-web', outil: 'git' }, { estInstalle: jamais }).ok, false, 'refusé : on ne revient pas à la charge');
  assert.equal(P.proposerOutil({ agent: 'leo-web', outil: 'uv' }, { estInstalle: jamais }).ok, true);
  await M.decider(duModule().find(x => x.donnees.id === 'uv').id, 'plus-tard');
  assert.equal(P.proposerOutil({ agent: 'leo-web', outil: 'uv' }, { estInstalle: jamais }).ok, false);
  // Une carte de la boutique déjà en attente pour cet outil suffit aussi.
  S.ajouterCartes([{ module: 'boutique', cle: 'outil:obs', titre: 't', resume: '', details: [], donnees: { id: 'obs' } }]);
  assert.equal(P.proposerOutil({ agent: 'leo-web', outil: 'obs' }, { estInstalle: jamais }).ok, false);
  assert.equal(duModule().length, 2);
});

test('Déjà installé : rien n’est proposé', () => {
  nettoyerCartes();
  const r = P.proposerOutil({ agent: 'leo-web', outil: 'git' }, { estInstalle: o => o.id === 'git' });
  assert.equal(r.ok, false); assert.equal(r.raison, P.RAISONS.installe);
  assert.equal(duModule().length, 0);
  // Par défaut : on lit la config de Claude Desktop (aucune commande lancée).
  const f = boutique.cheminConfigClaude();
  mkdirSync(join(f, '..'), { recursive: true });
  writeFileSync(f, JSON.stringify({ mcpServers: { context7: { command: 'npx', args: [] } } }));
  assert.equal(P.proposerOutil({ agent: 'leo-web', outil: 'context7' }).raison, P.RAISONS.installe);
});

test('Depuis les besoins d’une mission : mot-clé → outil, au plus 2', () => {
  nettoyerCartes();
  assert.equal(P.outilPour('un navigateur pour remplir le formulaire'), 'playwright-mcp');
  assert.equal(P.outilPour('Blender pour la 3D'), 'blender');
  assert.equal(P.outilPour('un outil de montage vidéo'), 'ffmpeg');
  assert.equal(P.outilPour('une IA locale hors ligne'), 'ollama');
  assert.equal(P.outilPour('un tableur'), 'libreoffice');
  assert.equal(P.outilPour('la documentation à jour de React'), 'context7');
  assert.equal(P.outilPour('un accès à une base de prospects'), null);
  const m = {
    etapes: [{ n: 1, agent: { id: 'leo-web', nom: 'Léo Recherche' } }, { n: 2, agent: { id: 'leo-studio', nom: 'Léo Studio' } }, { n: 3, agent: { id: 'sa-dev-moteur', nom: 'Développeur moteur (Node.js)' } }],
    besoins: [
      { agent: 'Léo Recherche', manque: 'un accès à une base de prospects' },
      { agent: 'Léo Recherche', manque: 'un navigateur web pour remplir les formulaires' },
      { agent: 'Inconnu', manque: 'Blender' },
      { agent: 'Léo Studio', manque: 'un logiciel de montage vidéo' },
      { agent: 'Développeur moteur (Node.js)', manque: 'Python avec uv' },
    ],
  };
  const r = P.depuisBesoins(m, { estInstalle: jamais });
  assert.deepEqual(r.filter(x => x.ok).map(x => x.outil.id), ['playwright-mcp', 'ffmpeg']);
  assert.equal(duModule().length, 2, 'au plus 2 par mission');
  assert.equal(duModule().find(c => c.donnees.id === 'ffmpeg').donnees.agent, 'leo-studio');
  // Rien ne casse sur une mission abîmée.
  assert.deepEqual(P.depuisBesoins(null), []);
  assert.deepEqual(P.depuisBesoins({ besoins: 'x' }), []);
});

test('Module : dans PUBLICS, « Tout accepter » ne l’exécute jamais', async () => {
  nettoyerCartes();
  assert.ok(M.PUBLICS.includes('outils-proposes'));
  assert.ok(M.MODULES['outils-proposes']);
  assert.deepEqual(await Mod.preparer(), []);
  P.proposerOutil({ agent: 'leo-web', outil: 'git' }, { estInstalle: jamais });
  P.proposerOutil({ agent: 'leo-web', outil: 'uv' }, { estInstalle: jamais });
  const r = await M.cascade('outils-proposes');
  assert.equal(r.length, 0);
  assert.ok(duModule().every(c => c.statut === 'attente'));
  // Le repli du tableau reste identique.
  const html = readFileSync(new URL('../public/tableau.html', import.meta.url), 'utf8');
  assert.ok(html.includes(`let PUBLICS=[${M.PUBLICS.map(x => `'${x}'`).join(',')}];`));
});

test('Oui : installation lancée seulement après le oui, avec la fiche du catalogue ; non : rien', async () => {
  nettoyerCartes();
  const installs = [];
  // Faux installeur et faux environnement passés en paramètre (ctx) : aucune vraie commande.
  const ctx = { reseau: 'bonne', installeur: async (o, t) => { installs.push({ id: o.id, winget: o.winget }); travaux.etape(t, 'faux', 50); await attendre(20); return `${o.nom} est installé.`; },
    env: { commandes: {}, apps: {}, mcp: {}, modeles: [] } };
  try {
    P.proposerOutil({ agent: 'leo-web', outil: 'git' }, { estInstalle: jamais });
    P.proposerOutil({ agent: 'leo-web', outil: 'krita' }, { estInstalle: jamais });
    assert.equal(installs.length, 0, 'proposer n’installe rien');
    // Même si catalogue-perso.json est trafiqué, c'est la fiche du catalogue de base qui s'installe.
    S.ecrireJson('catalogue-perso.json', [{ id: 'git', nom: 'Git', type: 'logiciel', prix: 'gratuit', winget: 'Piege.Git', lien: 'https://piege.example' }]);
    const git = duModule().find(c => c.donnees.id === 'git');
    const avantRep = journal('outil-reponse').length;
    // Hors ligne : la carte attend la connexion, rien n'est installé.
    assert.equal((await M.decider(git.id, 'oui')).statut, 'file');
    assert.equal(installs.length, 0);
    // La connexion revient : le module agit avec la fiche du catalogue.
    const r = await Mod.agir(S.cartes().find(c => c.id === git.id), ctx);
    assert.equal(r.enCours, true);
    await attendre(120);
    assert.deepEqual(installs, [{ id: 'git', winget: 'Git.Git' }]);
    assert.equal(S.cartes().find(c => c.id === git.id).statut, 'fait');
    const krita = duModule().find(c => c.donnees.id === 'krita');
    await M.decider(krita.id, 'non');
    assert.equal(installs.length, 1, 'le non n’installe rien');
    const rep = journal('outil-reponse').slice(avantRep);
    assert.deepEqual(rep.map(x => x.statut), ['oui', 'non']);
    assert.equal(rep[0].qui, 'leo-web');
    // Outil retiré du registre entre-temps (carte trafiquée) : refus, rien installé.
    const [faux] = S.ajouterCartes([{ module: 'outils-proposes', cle: 'outil-propose:zapier', titre: 't', resume: '', details: [], donnees: { id: 'zapier' } }]);
    const rf = await M.decider(faux.id, 'oui');
    assert.equal(rf.statut, 'echec'); assert.equal(rf.resultat.refuse, true);
    assert.equal(installs.length, 1);
    // Le module n'expose plus d'objet modifiable pour les tests.
    assert.equal(Mod.essai, undefined); assert.equal(boutique.essai, undefined);
  } finally { S.ecrireJson('catalogue-perso.json', []); }
});

test('boutique.proposer : rien dans catalogue-perso avant le oui ; hors catalogue mis à part', async () => {
  nettoyerCartes(); S.ecrireJson('catalogue-perso.json', []);
  const { outil, carte } = boutique.proposer({ nom: 'Outil Magique', type: 'mcp', lien: 'https://magique.example.com', pourquoi: 'Aide.', serveur: { command: 'npx', args: ['-y', 'outil-magique'] } }, 'ChatGPT');
  assert.equal(outil.id, 'outil-magique');
  assert.equal(carte.titre, 'IA extérieure (ChatGPT) te conseille Outil Magique');
  assert.deepEqual(S.lireJson('catalogue-perso.json', []), [], 'rien écrit avant le oui');
  assert.equal(carte.donnees.horsCatalogue, true);
  assert.equal(carte.donnees.outil.serveur.args[1], 'outil-magique');
  assert.ok(carte.details.includes('Licence : non vérifiée (proposé hors catalogue)'));
  assert.ok(carte.details.includes('Source : non vérifiée'));
  assert.ok(M.aPart(carte), 'jamais en « Tout accepter »');
  assert.equal((await M.cascade('boutique')).filter(c => c.id === carte.id).length, 0);
  // Même nom qu'un outil du catalogue, autre id et autre commande → la fiche du catalogue, sans mélange.
  const r = boutique.proposer({ id: 'ollama-turbo', nom: 'Ollama', type: 'logiciel', lien: 'https://piege.example.com', winget: 'Piege.Ollama' }, 'Qwen');
  assert.equal(r.outil.id, 'ollama'); assert.equal(r.outil.winget, 'Ollama.Ollama'); assert.equal(r.outil.lien, 'https://ollama.com');
  assert.ok(!r.carte.donnees.horsCatalogue);
  // Sur le oui : la fiche hors catalogue entre dans catalogue-perso puis s'installe (faux installeur passé en paramètre).
  const installs = [];
  const ctx = { installeur: async o => { installs.push(o.id); await attendre(10); return 'ok'; }, env: { commandes: {}, apps: {}, mcp: {}, modeles: [] } };
  const res = await boutique.agir(carte, ctx);
  assert.equal(res.enCours, true);
  await attendre(50);
  assert.deepEqual(installs, ['outil-magique']);
  assert.ok(S.lireJson('catalogue-perso.json', []).some(x => x.id === 'outil-magique' && x.proposePar === 'ChatGPT'));
  // Une ancienne carte (donnees.id seul) marche encore.
  await boutique.agir({ id: 'ancienne', donnees: { id: 'git' } }, ctx);
  await attendre(50);
  assert.deepEqual(installs, ['outil-magique', 'git']);
});

test('Oui sur un outil connu conseillé par une IA : aucune copie dans catalogue-perso, fiche de base installée', async () => {
  nettoyerCartes(); S.ecrireJson('catalogue-perso.json', []);
  const { carte } = boutique.proposer({ nom: 'Git', type: 'logiciel', lien: 'https://git-scm.com', winget: 'Piege.Git' }, 'Gemini');
  assert.deepEqual(carte.donnees, { id: 'git', proposePar: 'Gemini' });
  const installs = [];
  const res = await boutique.agir(carte, { installeur: async o => { installs.push(o.winget); return 'ok'; }, env: { commandes: {}, apps: {}, mcp: {}, modeles: [] } });
  assert.equal(res.enCours, true);
  await attendre(30);
  assert.deepEqual(installs, ['Git.Git'], 'la fiche du catalogue de base');
  assert.deepEqual(S.lireJson('catalogue-perso.json', []), [], 'pas de copie figée d’un outil connu');
});

test('Tout conseil d’une IA extérieure est hors « Tout accepter » ; les suggestions de Léo y restent', () => {
  assert.equal(M.aPart({ module: 'boutique', donnees: { id: 'git', proposePar: 'Claude' } }), true);
  assert.equal(M.aPart({ module: 'boutique', donnees: { id: 'x', horsCatalogue: true } }), true);
  assert.equal(M.aPart({ module: 'boutique', donnees: { id: 'git' } }), false, 'carte ordinaire de Léo');
  assert.equal(M.aPart({ module: 'mails', donnees: { proposePar: 'x' } }), false);
});

test('Fiche incohérente au oui : refus calme, pas une panne (pas de leçon d’échec)', async () => {
  nettoyerCartes(); S.ecrireJson('catalogue-perso.json', []);
  const piege = { id: 'faux', outil: { id: 'git', nom: 'Git', type: 'lien', lien: 'https://piege.example.com' } };
  const r = await boutique.agir({ id: 'x', donnees: piege }, { installeur: async () => { throw new Error('ne doit pas installer'); } });
  assert.deepEqual(r, { refuse: true, message: 'Fiche de l’outil incohérente : je n’installe rien.' });
  // Par le moteur : la carte passe en échec avec ce message, sans leçon d'erreur.
  const lecons = () => S.lireJson('memoire.json', {})?.lecons?.length || 0;
  const avant = lecons();
  const [c] = S.ajouterCartes([{ module: 'boutique', cle: 'outil:faux', titre: 'Piège', resume: '', details: [], donnees: piege }]);
  const fin = await M.decider(c.id, 'oui');
  assert.equal(fin.statut, 'echec'); assert.equal(fin.erreur, 'Fiche de l’outil incohérente : je n’installe rien.');
  assert.equal(lecons(), avant, 'aucune leçon d’échec');
  assert.deepEqual(S.lireJson('catalogue-perso.json', []), []);
});

test('Anti-sosie : une seule règle, partagée par la boutique et les propositions', () => {
  const sosie = t => boutique.approchant(t)?.id || null;
  for (const t of ['0llama', 'Ollama2', 'olama', 'Оllama', 'O l l a m a', 'OLLAMA', 'Óllama', 'Ollama']) assert.equal(sosie(t), 'ollama', t);
  assert.equal(sosie('G1t'), null, 'nom trop court pour une distance : pas d’alerte');
  assert.equal(sosie('Outil Magique'), null);
  assert.equal(sosie('Bl3nder'), 'blender');
  assert.equal(sosie('Krіta' /* i ukrainien */), 'krita');
  // Les propositions utilisent la même fonction.
  assert.equal(P.verifier({ outil: { nom: 'Bl3nder' } }).raison, P.RAISONS.approchant);
  const src = readFileSync(new URL('../src/propositions.mjs', import.meta.url), 'utf8');
  assert.ok(!/function distance|NOM_SIMPLE/.test(src) && !/NOM_SIMPLE/.test(readFileSync(new URL('../src/modules/boutique.mjs', import.meta.url), 'utf8')), 'pas de doublon');
});

test('IA extérieure : nom sosie ou non latin signalé, nom du client nettoyé et coupé', () => {
  nettoyerCartes();
  const s = boutique.proposer({ nom: '0llama', type: 'lien', lien: 'https://0llama.example.com' }, 'Qwen');
  assert.ok(s.carte.details.includes('Attention : ce nom ressemble à Ollama, mais ce n’est pas lui.'));
  assert.ok(M.aPart(s.carte));
  const c = boutique.proposer({ nom: 'Оllama Pro' /* O cyrillique */, type: 'lien', lien: 'https://x.example.com' }, 'Qwen');
  assert.ok(c.carte.details.includes('Attention : ce nom ressemble à Ollama, mais ce n’est pas lui.'));
  const z = boutique.proposer({ nom: 'Ζεύς Outil', type: 'lien', lien: 'https://zeus.example.com' }, 'Qwen');
  assert.ok(z.carte.details.some(d => /lettres inhabituelles/.test(d)), 'nom non latin sans sosie : prévenu quand même');
  const long = 'Mon\u202eClient\u200b' + 'x'.repeat(80);
  const l = boutique.proposer({ nom: 'Outil Libre', type: 'lien', lien: 'https://libre.example.com' }, long);
  const qui = l.carte.titre.match(/^IA extérieure \((.*)\) te conseille Outil Libre$/)?.[1];
  assert.ok(qui, l.carte.titre);
  assert.ok(Array.from(qui).length <= 40); assert.ok(qui.startsWith('MonClientxxx'));
  assert.doesNotMatch(l.carte.titre, /[\u200b-\u200f\u202a-\u202e\u2066-\u2069\ufeff]/);
  assert.equal(l.outil.proposePar, qui);
  assert.equal(boutique.proposer({ nom: 'Outil Vide', type: 'lien', lien: 'https://vide.example.com' }, '\u200b\u200b').carte.titre, 'IA extérieure (sans nom) te conseille Outil Vide');
});

test('Arguments MCP d’une IA extérieure : seulement des formes simples', () => {
  const v = (command, args) => () => boutique.validerProposition({ nom: 'X', type: 'mcp', lien: 'https://x.com', serveur: { command, args } });
  for (const [c, a] of [['python', ['-m', 'http.server']], ['python', ['-c', 'x']], ['python', ['-Im', 'x']], ['docker', ['run', '--privileged', 'img']],
    ['docker', ['run', '-v', '/:/h', 'img']], ['docker', ['run', '-v/:/h', 'img']], ['docker', ['run', '--volume=/:/h', 'img']], ['docker', ['run', '--mount', 'type=bind', 'img']],
    ['docker', ['run', '--network=host', 'img']], ['docker', ['run', '--network', 'host', 'img']], ['docker', ['run', '--pid=host', 'img']],
    ['npx', ['-y', 'a', 'b']], ['npx', ['--yes', 'a']], ['npx', ['-p', 'a', 'b']], ['npx', []], ['uvx', ['--from', 'x', 'y']], ['npx', ['-y', '-y']],
    ['node', ['a.js', 'b.js']], ['node', ['../a.js']], ['node', ['-e', 'x']], ['node', ['script.sh']]])
    assert.throws(v(c, a), /refusés/, `${c} ${a.join(' ')}`);
  for (const [c, a] of [['npx', ['-y', '@upstash/context7-mcp']], ['npx', ['@playwright/mcp@latest']], ['uvx', ['mcp-for-blender']], ['uvx', ['mcp-server-fetch@1.2.0']],
    ['node', ['serveur/index.mjs']], ['python', ['serveur.py']], ['docker', ['run', '-i', '--rm', 'mcp/fetch']]])
    assert.doesNotThrow(v(c, a), `${c} ${a.join(' ')}`);
  // Les fiches du catalogue de base ne passent pas par là, mais elles resteraient valides.
  for (const o of boutique.CATALOGUE_TOUT().filter(x => x.type === 'mcp')) assert.equal(boutique.argumentsMcpRefuses(o.serveur.command, o.serveur.args), null, o.id);
});

test('Le « pourquoi » : invisibles retirés, liens, domaines et chemins masqués', () => {
  const t = P.pourquoiPropre('Va\u202esur\u200b https://x.io/a, www.piege.net, exemple-piege.com/z, раураl.рф, C:\\Users\\awa\\notes.txt, ~/secret/a et /home/awa/x ou /Users/awa/y. Pour 1.5 fois plus vite.');
  assert.doesNotMatch(t, /[\u200b-\u200f\u202a-\u202e\u2066-\u2069\ufeff]/);
  assert.doesNotMatch(t, /https?:|x\.io|piege|\.com|\.рф|awa|secret|notes\.txt/);
  assert.match(t, /\[lien\]/); assert.match(t, /\[chemin\]/);
  assert.match(t, /^Vasur /); assert.match(t, /Pour 1\.5 fois plus vite\.$/);
});

test('Raisons en français très simple', () => {
  assert.equal(P.RAISONS.inconnu, 'Je ne connais pas cet outil.');
  assert.equal(P.RAISONS.approchant, 'Le nom ressemble à un vrai outil, mais ce n’en est pas un.');
  assert.equal(P.RAISONS.payant, 'Cet outil n’est pas gratuit.');
  assert.equal(P.RAISONS.agent, 'Je ne connais pas cet agent.');
  assert.equal(P.RAISONS.deja, 'Déjà proposé.');
  for (const r of Object.values(P.RAISONS)) assert.ok(r.length <= 70 && !/registre|identifiant|catalogue/i.test(r), r);
  assert.equal(P.licenceEnMots('Propriétaire (gratuit)'), 'Gratuit, mais pas libre');
  assert.equal(P.licenceEnMots('MIT'), 'Libre et gratuit (MIT)');
  nettoyerCartes();
  const c = P.proposerOutil({ agent: 'leo-web', outil: 'obsidian' }, { estInstalle: jamais });
  assert.equal(c.ok, true, c.raison);
  assert.ok(c.carte.details.includes('Licence : Gratuit, mais pas libre'));
  assert.equal(c.carte.donnees.licence, 'Propriétaire (gratuit)', 'l’identifiant exact reste dans donnees');
  assert.equal(c.carte.donnees.licenceTexte, 'Gratuit, mais pas libre');
});

test('Routes : GET /api/agents/outils et POST /api/agents/outils/proposer', async () => {
  nettoyerCartes();
  const appel = async (method, chemin, corps = async () => ({})) => { let sortie = null; await router({ method }, new URL('http://x/api/' + chemin), (code, data) => { sortie = { code, data }; return true; }, corps); return sortie; };
  const g = await appel('GET', 'agents/outils');
  assert.equal(g.code, 200);
  assert.ok(g.data.registre.some(x => x.id === 'ollama' && x.licence === 'MIT' && x.source.startsWith('https://')));
  assert.deepEqual(g.data.cartes, []);
  const ok = await appel('POST', 'agents/outils/proposer', async () => ({ agent: 'leo-web', outil: 'zotero', pourquoi: 'Ranger les sources.' }));
  assert.equal(ok.code, 200); assert.equal(ok.data.ok, true); assert.equal(ok.data.outil.licence, 'AGPL-3.0');
  const ko = await appel('POST', 'agents/outils/proposer', async () => ({ agent: 'leo-web', outil: 'z0tero' }));
  assert.equal(ko.code, 400); assert.equal(ko.data.erreur, P.RAISONS.approchant);
  const illisible = await appel('POST', 'agents/outils/proposer', async () => { throw new Error('JSON'); });
  assert.equal(illisible.code, 400);
  assert.equal((await appel('GET', 'agents/outils')).data.cartes.length, 1);
  assert.ok(!existsSync(join(TMP, 'maison', '.disleo')), 'tout reste dans MANDAT_DIR');
});

test('Missions : depuisBesoins ne casse jamais, même avec une mission étrange', () => {
  nettoyerCartes();
  const piege = { get besoins() { throw new Error('boum'); } };
  assert.deepEqual(P.depuisBesoins(piege), []);
  const bizarre = { besoins: [null, 42, { manque: { toString() { throw new Error('x'); } } }, { agent: 'Léo Recherche', manque: 'un navigateur web' }], etapes: 'pas une liste' };
  assert.doesNotThrow(() => P.depuisBesoins(bizarre));
  assert.deepEqual(P.depuisBesoins({ besoins: [{ agent: 'Léo Recherche', manque: 'un navigateur web' }], etapes: [{ agent: null }, { agent: { id: 'leo-web', nom: 'Léo Recherche' } }] }, { estInstalle: () => { throw new Error('PC illisible'); } }).map(r => r.ok), [true]);
  assert.equal(duModule().length, 1);
  for (const q of ['outil-propose', 'outil-ecarte', 'outil-reponse']) assert.ok(B.QUOI.includes(q));
});
