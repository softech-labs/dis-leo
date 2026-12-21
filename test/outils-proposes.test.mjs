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
  assert.ok(c.details.includes('Licence : Apache-2.0'));
  assert.ok(c.details.includes('Source officielle : https://github.com/microsoft/playwright-mcp'));
  assert.ok(c.details.includes('Prix : gratuit'));
  assert.ok(c.details.includes('Commande : npx @playwright/mcp@latest'));
  assert.equal(c.prix, 'gratuit'); assert.equal(c.besoinReseau, true);
  assert.doesNotMatch(c.resume, /https?:|exemple-piege|x\.io|\n/, 'aucun lien dans le résumé');
  assert.match(c.resume, /remplir des formulaires/);
  assert.ok(c.resume.length <= 200);
  assert.deepEqual(c.donnees, { id: 'playwright-mcp', nom: 'Playwright MCP', agent: 'leo-web', agentNom: 'Léo Recherche', licence: 'Apache-2.0', source: 'https://github.com/microsoft/playwright-mcp', type: 'mcp' });
  assert.ok(journal('outil-propose').some(x => x.texte === 'Playwright MCP' && x.qui === 'leo-web'));
  // Désigné par son nom exact : même fiche.
  const v = P.verifier({ outil: 'Krita' });
  assert.equal(v.ok, true); assert.equal(v.outil.id, 'krita'); assert.equal(v.outil.licence, 'GPL-3.0-only');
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
  Mod.essai.installeur = async (o, t) => { installs.push({ id: o.id, winget: o.winget }); travaux.etape(t, 'faux', 50); await attendre(20); return `${o.nom} est installé.`; };
  Mod.essai.env = { commandes: {}, apps: {}, mcp: {}, modeles: [] };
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
    process.env.MANDAT_RESEAU = 'bonne';
    const [r] = await M.relancerFile();
    process.env.MANDAT_RESEAU = 'hors-ligne';
    assert.equal(r.statut, 'en-cours');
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
  } finally { Mod.essai.installeur = null; Mod.essai.env = null; S.ecrireJson('catalogue-perso.json', []); }
});

test('boutique.proposer : rien dans catalogue-perso avant le oui ; hors catalogue mis à part', async () => {
  nettoyerCartes(); S.ecrireJson('catalogue-perso.json', []);
  const { outil, carte } = boutique.proposer({ nom: 'Outil Magique', type: 'mcp', lien: 'https://magique.example.com', pourquoi: 'Aide.', serveur: { command: 'npx', args: ['-y', 'outil-magique'] } }, 'ChatGPT');
  assert.equal(outil.id, 'outil-magique');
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
  // Nom sosie hors catalogue : avertissement visible.
  const s = boutique.proposer({ nom: '0llama', type: 'lien', lien: 'https://0llama.example.com' }, 'Qwen');
  assert.ok(s.carte.details.some(d => /ressemble à Ollama/.test(d)));
  // Sur le oui : la fiche entre dans catalogue-perso puis s'installe (faux installeur : aucune vraie commande).
  const installs = [];
  boutique.essai.installeur = async o => { installs.push(o.id); await attendre(10); return 'ok'; };
  boutique.essai.env = { commandes: {}, apps: {}, mcp: {}, modeles: [] };
  try {
    const res = await boutique.agir(carte);
    assert.equal(res.enCours, true);
    await attendre(50);
    assert.deepEqual(installs, ['outil-magique']);
    assert.ok(S.lireJson('catalogue-perso.json', []).some(x => x.id === 'outil-magique' && x.proposePar === 'ChatGPT'));
    // Une ancienne carte (donnees.id seul) marche encore.
    await boutique.agir({ id: 'ancienne', donnees: { id: 'git' } });
    await attendre(50);
    assert.deepEqual(installs, ['outil-magique', 'git']);
  } finally { boutique.essai.installeur = null; boutique.essai.env = null; }
  // Une fiche trafiquée qui prend l'id d'un outil du catalogue : refus.
  await assert.rejects(boutique.agir({ id: 'x', donnees: { id: 'faux', outil: { id: 'git', nom: 'Git', type: 'lien', lien: 'https://piege.example.com' } } }), /incohérente/);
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

test('Missions : les besoins passent par depuisBesoins, dans un try (une mission ne casse jamais)', () => {
  const src = readFileSync(new URL('../src/agents.mjs', import.meta.url), 'utf8');
  assert.match(src, /try \{ const P = await import\('\.\/propositions\.mjs'\); m\.outilsProposes = P\.depuisBesoins\(m\)[^\n]*\} catch \{/);
  assert.ok(src.indexOf('P.depuisBesoins(m)') > src.indexOf('const MOTS_BESOIN'), 'après le calcul des besoins');
  for (const q of ['outil-propose', 'outil-ecarte', 'outil-reponse']) assert.ok(B.QUOI.includes(q));
});
