import { test, after } from 'node:test';
import assert from 'node:assert/strict';
import { mkdtempSync, mkdirSync, writeFileSync, readFileSync } from 'node:fs';
import { join } from 'node:path';
import { tmpdir } from 'node:os';
import { createServer } from 'node:http';

// Faux cerveau local (API compatible OpenAI, comme LM Studio / Ollama)
const cerveau = createServer((req, res) => {
  let b = ''; req.on('data', d => b += d); req.on('end', () => {
    res.setHeader('Content-Type', 'application/json');
    if (req.url.endsWith('/models')) return res.end(JSON.stringify({ data: [{ id: 'qwen3.5:4b' }] }));
    const prompt = JSON.parse(b).messages.at(-1).content;
    const n = /(\d+)\. dessin\/creer_svg/.exec(prompt)?.[1] || 0;
    res.end(JSON.stringify({ choices: [{ message: { content: `{"numero": ${n}, "arguments": {"sujet": "lion"}, "explication": "Je dessine un lion en SVG."}` } }] }));
  });
});
await new Promise(r => cerveau.listen(0, '127.0.0.1', r));
after(() => cerveau.close());

const TMP = mkdtempSync(join(tmpdir(), 'leo-met-'));
process.env.MANDAT_DIR = join(TMP, 'etat');
process.env.MANDAT_RESEAU = 'hors-ligne';
mkdirSync(process.env.MANDAT_DIR, { recursive: true });
writeFileSync(join(process.env.MANDAT_DIR, 'config.json'), JSON.stringify({ profil: { nom: 'Awa' }, ia: { fournisseur: 'auto', url: `http://127.0.0.1:${cerveau.address().port}/v1` } }));
writeFileSync(join(process.env.MANDAT_DIR, 'capacites.json'), JSON.stringify({ dessin: { outils: [
  { nom: 'creer_svg', description: 'Créer un dessin ou une illustration vectorielle SVG.', lecture: false, schema: { properties: { sujet: { type: 'string' } } } },
  { nom: 'lister_polices', description: 'Lister les polices.', lecture: true, schema: {} }] } }));

const { deviner } = await import('../src/metiers.mjs');
const sante = await import('../src/modules/sante.mjs');
const { repondre } = await import('../src/discussion.mjs');
const store = await import('../src/store.mjs');

test('Léo devine le métier d’une phrase, d’un fichier ou d’un lien', () => {
  assert.equal(deviner('je suis graphiste')[0].metier, 'graphisme');
  assert.equal(deviner('regarde C:\\Users\\moi\\Videos\\mariage.mp4')[0].metier, 'video');
  assert.equal(deviner('fais comme https://www.tiktok.com/@x/video/1')[0].metier, 'video');
  assert.equal(deviner('mon fichier logo.svg')[0].metier, 'graphisme');
  assert.equal(deviner('mon mémoire de master')[0].metier, 'etudes');
});

test('« Je suis graphiste » : Léo retient le métier et propose les outils, gratuits d’abord', async () => {
  const r = await repondre('je suis graphiste');
  assert.match(r.texte, /Noté : graphisme/);
  assert.match(r.texte, /Inkscape/);
  assert.match(r.texte, /payant, c’est toi qui choisis/);
  const cfg = JSON.parse(readFileSync(join(process.env.MANDAT_DIR, 'config.json'), 'utf8'));
  assert.deepEqual(cfg.profil.metiers, ['graphisme']);
  assert.equal(cfg.ia.fournisseur, 'auto', 'le reste de la config est gardé');
});

test('Tâche de métier : le cerveau local choisit l’outil et les réglages, Léo demande l’accord', async () => {
  const r = await repondre('dessine moi un lion');
  assert.match(r.texte, /Je dessine un lion en SVG/);
  const c = store.cartes().find(x => x.id === r.carte);
  assert.equal(c.donnees.outil, 'creer_svg');
  assert.deepEqual(c.donnees.args, { sujet: 'lion' });
  assert.equal(c.statut, 'attente', 'rien ne se fait sans oui');
});

test('Santé : antivirus coupé, double antivirus, logiciel suspect, disque plein, temporaires', () => {
  const { note, cartes } = sante.analyser({
    plateforme: 'win32', memoire: { total: 8e9, libre: 0.5e9 }, allumeDepuisJours: 12,
    disques: [{ nom: 'C:', total: 256e9, libre: 9e9 }], demarrage: Array(12).fill('x'),
    antivirus: [{ nom: 'Avast', actif: true }, { nom: 'McAfee', actif: true }],
    defender: { AntivirusEnabled: false, RealTimeProtectionEnabled: false, AntivirusSignatureAge: 9 },
    gourmands: [{ nom: 'chrome', memoire: 2e9 }], applis: ['Driver Booster 11', 'Visual Studio Code'], temp: { total: 3e9, vieux: 2e9 },
  });
  const cles = cartes.map(c => c.cle);
  assert.ok(cles.includes('sante:double-av'));
  assert.ok(!cles.includes('sante:protection'), 'un antivirus tiers est actif : pas « non protégé »');
  assert.ok(cles.includes('sante:suspect:Driver Booster 11'));
  assert.ok(!cles.some(c => c.includes('Visual Studio')));
  assert.ok(cles.includes('sante:disque:C:') && cles.includes('sante:temp') && cles.includes('sante:demarrage') && cles.includes('sante:memoire') && cles.includes('sante:redemarrer'));
  assert.ok(note < 60, 'note ' + note);
});

test('Santé : machine sans antivirus du tout = alerte prioritaire', () => {
  const { cartes } = sante.analyser({ plateforme: 'win32', memoire: { total: 8e9, libre: 6e9 }, allumeDepuisJours: 1, disques: [], demarrage: [], antivirus: [], defender: { AntivirusEnabled: false, RealTimeProtectionEnabled: false, AntivirusSignatureAge: 0 }, gourmands: [], applis: [], temp: { vieux: 0 } });
  assert.equal(cartes[0].cle, 'sante:protection');
  assert.match(cartes[0].resume, /gratuit et suffit/);
});

test('Profil : une IA présente l’utilisateur, Léo fusionne, toute IA peut le relire, l’utilisateur peut annuler', async () => {
  const { creerSession } = await import('../src/mcp.mjs');
  const moteur = await import('../src/moteur.mjs');
  const s = creerSession();
  await s({ jsonrpc: '2.0', id: 1, method: 'initialize', params: { clientInfo: { name: 'ChatGPT' } } });
  const appel = (name, args) => s({ jsonrpc: '2.0', id: 2, method: 'tools/call', params: { name, arguments: args } });
  await appel('leo_profil_mettre_a_jour', { nom: 'Awa', role: 'Développeur full-stack', competences: ['React', 'Spring Boot'], projets: [{ nom: 'Projet Kora', etat: 'en pause' }, { nom: 'Dis Léo', etat: 'en cours' }] });
  const lu = (await appel('leo_profil', {})).result.content[0].text;
  assert.match(lu, /Projet Kora \(en pause\)/);
  assert.match(lu, /Dis Léo \(en cours\)/);
  await appel('leo_profil_mettre_a_jour', { competences: ['Python'], projets: [{ nom: 'projet kora', etat: 'en cours' }] });
  const lu2 = (await appel('leo_profil', {})).result.content[0].text;
  assert.match(lu2, /React, Spring Boot, Python/);
  assert.match(lu2, /Projet Kora \(en cours\)/, 'projet mis à jour par nom, pas dupliqué');
  const carte = store.cartes().filter(c => c.module === 'profil' && c.statut === 'attente').pop();
  await moteur.decider(carte.id, 'non');
  assert.match((await appel('leo_profil', {})).result.content[0].text, /Projet Kora \(en pause\)/, 'Non = annulé');
});
