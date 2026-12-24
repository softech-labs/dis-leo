import { test } from 'node:test';
import assert from 'node:assert/strict';
import { mkdtempSync, mkdirSync, writeFileSync } from 'node:fs';
import { join } from 'node:path';
import { tmpdir } from 'node:os';

const TMP = mkdtempSync(join(tmpdir(), 'leo-eq-'));
const ESPACE = join(TMP, 'Projet');
mkdirSync(join(ESPACE, 'cv'), { recursive: true });
writeFileSync(join(ESPACE, 'cv', 'lettre-motivation-canada.md'), 'Lettre pour un poste de développeur à Montréal.\nSpring Boot et React.');
writeFileSync(join(ESPACE, 'notes.txt'), 'Courses : riz, plantain.');
process.env.MANDAT_DIR = join(TMP, 'etat');
process.env.MANDAT_RESEAU = 'hors-ligne';
mkdirSync(process.env.MANDAT_DIR, { recursive: true });
writeFileSync(join(process.env.MANDAT_DIR, 'config.json'), JSON.stringify({ espaces: [ESPACE], ia: { fournisseur: 'aucune' } }));

const boutique = await import('../src/modules/boutique.mjs');
const travaux = await import('../src/travaux.mjs');
const store = await import('../src/store.mjs');
const moteur = await import('../src/moteur.mjs');
const { creerSession } = await import('../src/mcp.mjs');
const recherche = await import('../src/recherche.mjs');

const ENV = { commandes: { git: true, npx: true }, apps: { office: true }, mcp: { filesystem: {} }, modeles: [] };

test('Inventaire : Léo sait ce qu’il a et ce qui lui manque', () => {
  const inv = boutique.inventaire(ENV);
  assert.ok(inv.outils.find(o => o.id === 'git').installe);
  assert.ok(!inv.outils.find(o => o.id === 'ollama').installe);
  assert.deepEqual(inv.outils.find(o => o.id === 'qwen35-4b').manque, ['Ollama']);
  assert.ok(inv.outils.every(o => o.pourquoi && o.lien), 'chaque outil s’explique et a un lien');
  assert.deepEqual(inv.autresOutilsIA, ['filesystem']);
});

test('Une IA propose un outil : carte avec commande visible, sans rien installer', () => {
  const { outil, carte } = boutique.proposer({ nom: 'Context7', type: 'mcp', lien: 'https://github.com/upstash/context7', pourquoi: 'Docs de code à jour pour tes IA.', serveur: { command: 'npx', args: ['-y', '@upstash/context7-mcp'] } }, 'Claude');
  assert.equal(outil.proposePar, 'Claude');
  assert.equal(carte.titre, 'IA extérieure (Claude) te conseille Context7');
  assert.ok(carte.details.some(d => /npx -y @upstash\/context7-mcp/.test(d)));
  assert.ok(boutique.inventaire(ENV).outils.some(o => o.id === 'context7'));
});

test('Une IA ne peut pas glisser une commande dangereuse', () => {
  assert.throws(() => boutique.validerProposition({ nom: 'X', type: 'mcp', lien: 'https://x.com', serveur: { command: 'powershell', args: ['-c', 'rm'] } }), /refusée/);
  assert.throws(() => boutique.validerProposition({ nom: 'X', type: 'mcp', lien: 'https://x.com', serveur: { command: 'npx', args: ['a;rm -rf /'] } }), /invalides/);
  assert.throws(() => boutique.validerProposition({ nom: 'X', type: 'depot', lien: 'https://x.com', depot: 'https://evil.example/x/y' }), /GitHub/);
  assert.throws(() => boutique.validerProposition({ nom: 'X', type: 'logiciel', lien: 'http://pas-https.com', winget: 'A.B' }), /https/);
});

test('Installation : la progression se lit en direct', async () => {
  const t = travaux.creer('Test');
  const script = 'for (const p of [10, 45, 80, 100]) console.log(`Téléchargement ${p}%`)';
  await travaux.commande(t, process.execPath, ['-e', script]);
  assert.equal(t.pourcent, 100);
  assert.ok(t.journal.some(l => /45%/.test(l)));
});

test('Installation depuis une carte : en cours, puis faite', async () => {
  const [c] = store.ajouterCartes([{ module: 'boutique', cle: 'outil:git-test', titre: 't', resume: '', details: [], donnees: { id: 'git' } }]);
  const t = boutique.lancerInstallation('git', { carteId: c.id, env: ENV, installeur: async (o, tr) => { travaux.etape(tr, 'étape', 50); return 'ok installé'; } });
  await new Promise(r => setTimeout(r, 50));
  assert.equal(travaux.lire(t.id).statut, 'fait');
  assert.equal(store.cartes().find(x => x.id === c.id).statut, 'fait');
});

test('Léo exécute une commande demandée par une IA, après le oui, et renvoie la sortie', async () => {
  const s = creerSession({ attente: 5 });
  await s({ jsonrpc: '2.0', id: 1, method: 'initialize', params: { clientInfo: { name: 'ChatGPT' } } });
  const appel = s({ jsonrpc: '2.0', id: 2, method: 'tools/call', params: { name: 'leo_executer', arguments: { commande: `node -e "console.log('bonjour de Léo')"`, pourquoi: 'Vérifier Node.' } } });
  await new Promise(r => setTimeout(r, 300));
  const carte = store.cartes().find(c => c.module === 'ia' && c.statut === 'attente');
  assert.ok(carte.details.some(d => d.includes("console.log('bonjour de Léo')")), 'la commande exacte est montrée');
  await moteur.decider(carte.id, 'oui');
  const r = (await appel).result.content[0].text;
  assert.match(r, /bonjour de Léo/);
});

test('Recherche locale : trouve par le nom et le contenu, classe par pertinence', async () => {
  const r = await recherche.rechercheLocale('lettre de motivation montréal');
  assert.equal(r.resultats[0].fichier.replace(/\\/g, '/'), 'cv/lettre-motivation-canada.md');
  assert.ok(!r.resultats.some(x => x.fichier.includes('notes')));
});

test('Recherche web hors ligne : Léo le dit et cherche en local', async () => {
  const r = await recherche.rechercheWeb('lettre motivation');
  assert.ok(r.horsLigne);
  const s = await recherche.synthese('lettre motivation', r);
  assert.match(s.texte, /n’arrive pas à aller sur internet/); assert.ok(!('sources' in s)); // contrat : clé absente sans source
});

test('Extraction : seules les phrases utiles d’une page', () => {
  const html = '<html><script>var x=1</script><p>Le Canada recrute des développeurs Spring Boot à Montréal cette année, surtout en télétravail.</p><p>Notre boulangerie vend du pain frais tous les matins depuis vingt ans.</p></html>';
  const p = recherche.extrairePhrases(html, ['spring', 'montréal']);
  assert.equal(p.length, 1);
  assert.match(p[0], /Montréal/);
});

const client = await import('../src/client-mcp.mjs');
test('Léo se branche à un outil MCP, apprend ce qu’il sait faire, et s’en sert', async () => {
  const bin = new URL('../bin/leo.mjs', import.meta.url).pathname.replace(/^\/([A-Z]:)/, '$1');
  const srv = { command: process.execPath, args: [bin, 'mcp'] }; // Léo lui-même sert de serveur de test
  const outils = await client.decouvrir('test-leo', srv);
  assert.ok(outils.some(o => o.nom === 'leo_carte_projet' && o.lecture));
  assert.match(client.resumeCapacites('test-leo', outils), /je sais maintenant faire \d+ chose/);
  assert.ok(client.capacites()['test-leo']);
  const r = await client.utiliser(srv, 'leo_rechercher_local', { question: 'lettre montréal' });
  assert.match(r.texte, /lettre-motivation-canada/);
});

test('Après une installation, Léo propose ce qui va bien avec', () => {
  const msg = boutique.suggerer('ollama');
  assert.match(msg, /Qwen3\.5 4B/);
  assert.ok(store.cartes().some(c => c.cle === 'outil:qwen35-4b'));
});

const reglages = await import('../src/modules/reglages.mjs');
test('Réglages : winget, démarrage (jamais l’antivirus), LM Studio, Git', () => {
  const cartes = reglages.analyser({ plateforme: 'win32', winget: false, demarrage: [{ nom: 'Spotify', actif: true }, { nom: 'Kaspersky', actif: true }, { nom: 'Discord', actif: false }], lmstudio: true, serveurLM: false, modeleLLM: true, git: true, gitNom: '' }, { nom: 'Awa Ndiaye' });
  const cles = cartes.map(c => c.cle);
  assert.ok(cles.includes('reglage:winget'));
  assert.ok(cles.includes('reglage:demarrage:Spotify'));
  assert.ok(!cles.some(c => /Kaspersky/.test(c)), 'on ne touche pas à l’antivirus');
  assert.ok(!cles.some(c => /Discord/.test(c)), 'déjà désactivé');
  assert.ok(cles.includes('reglage:lmstudio') && cles.includes('reglage:git'));
  const sansModele = reglages.analyser({ plateforme: 'win32', winget: true, demarrage: [], lmstudio: true, serveurLM: false, modeleLLM: false, git: true, gitNom: 'x' }, {}).map(c => c.cle);
  assert.deepEqual(sansModele, ['reglage:cerveau-en-ligne'], 'sans cerveau : en ligne d’abord, rien à télécharger');
  const horsLigne = reglages.analyser({ plateforme: 'win32', winget: true, demarrage: [], lmstudio: true, serveurLM: false, modeleLLM: false, horsLigne: true, cerveau: true, git: true, gitNom: 'x' }, {}).map(c => c.cle);
  assert.deepEqual(horsLigne, ['reglage:cerveau'], 'le téléchargement local seulement si on veut travailler hors ligne');
  assert.match(cartes.find(c => c.cle === 'reglage:git').details[0], /Awa Ndiaye/);
});

test('Suggestion : jamais un outil déjà là, ni un doublon', () => {
  const env = { commandes: {}, apps: {}, mcp: { playwright: {} }, modeles: [] };
  assert.equal(boutique.suggerer('office-mcp', env), '', 'playwright est déjà branché : pas de Playwright MCP en double');
});

test('Logiciel seulement « page ouverte » : carte à vérifier, pas « fait »', async () => {
  const [c] = store.ajouterCartes([{ module: 'boutique', cle: 'outil:lmstudio-v', titre: 't', resume: '', details: [], donnees: { id: 'lmstudio' } }]);
  boutique.lancerInstallation('lmstudio', { carteId: c.id, env: ENV, installeur: async () => ({ aVerifier: true, message: 'Page ouverte' }) });
  await new Promise(r => setTimeout(r, 50));
  assert.equal(store.cartes().find(x => x.id === c.id).statut, 'verifier');
});
