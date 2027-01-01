// Les outils que les IA (ChatGPT, Claude, Qwen, Ollama...) peuvent demander à Léo.
// Lecture : immédiat, mis en cache, compact (économise les jetons de l'IA).
// Action  : crée une carte, attend TON oui sur le tableau, puis exécute.
import { readdir, stat, readFile, writeFile, mkdir } from 'node:fs/promises';
import { existsSync } from 'node:fs';
import { join, relative, extname, basename, dirname } from 'node:path';
import { execFile } from 'node:child_process';
import { promisify } from 'node:util';
import { autoriser, espaces } from './espaces.mjs';
import { ajouterCartes, cartes, lireJson, ecrireJson } from './store.mjs';
import { rediger } from './ia.mjs';
import { config, majCarte } from './store.mjs';
import * as travaux from './travaux.mjs';
import * as boutique from './modules/boutique.mjs';
import { rechercheWeb, rechercheLocale, synthese, texteAvecSources } from './recherche.mjs';
import { capacites, utiliser, serveursConnus } from './client-mcp.mjs';
import { randomUUID } from 'node:crypto';
import { profil as lireProfil, mettreAJour, texteProfil } from './profil.mjs';
import { CORBEILLES } from './corbeille.mjs';

const exec = promisify(execFile);
const IGNORER = new Set(['node_modules', '.git', 'dist', 'build', '.next', 'target', '__pycache__', '.venv', 'venv', ...CORBEILLES]);

// ---------- Compteur d'économies : ce que l'IA n'a pas eu à lire ----------
export function compter(lu, renvoye) {
  const s = lireJson('economies.json', { appels: 0, caracteresEvites: 0, cache: 0 });
  s.appels++; s.caracteresEvites += Math.max(0, lu - renvoye);
  ecrireJson('economies.json', s);
}
export function economies() {
  const s = lireJson('economies.json', { appels: 0, caracteresEvites: 0, cache: 0 });
  return { ...s, jetonsEvites: Math.round(s.caracteresEvites / 4) };
}

// ---------- Cache : la même question ne coûte qu'une fois ----------
const cache = new Map();
async function enCache(cle, empreinte, calcul) {
  const c = cache.get(cle);
  if (c && c.empreinte === empreinte) {
    const s = lireJson('economies.json', { appels: 0, caracteresEvites: 0, cache: 0 });
    s.cache++; ecrireJson('economies.json', s);
    return c.valeur + '\n(réponse en cache : rien n’a changé depuis)';
  }
  const valeur = await calcul();
  cache.set(cle, { empreinte, valeur });
  return valeur;
}

async function parcourir(dir, profondeur, max, acc = { fichiers: [], octets: 0 }) {
  let entrees; try { entrees = await readdir(dir, { withFileTypes: true }); } catch { return acc; }
  for (const e of entrees) {
    if (IGNORER.has(e.name) || (e.name.startsWith('.') && e.name !== '.env.example')) continue;
    const p = join(dir, e.name);
    if (e.isDirectory() && profondeur > 0) await parcourir(p, profondeur - 1, max, acc);
    else if (e.isFile() && acc.fichiers.length < max) {
      try { const s = await stat(p); acc.fichiers.push({ p, taille: s.size, m: s.mtimeMs }); acc.octets += s.size; } catch {}
    }
  }
  return acc;
}

// ---------- Outils de lecture ----------
async function carteProjet({ chemin = '.' }) {
  const racine = autoriser(chemin);
  const { fichiers, octets } = await parcourir(racine, 6, 5000);
  const empreinte = fichiers.length + ':' + Math.max(0, ...fichiers.map(f => f.m));
  return enCache('carte:' + racine, empreinte, async () => {
    const parExt = {};
    for (const f of fichiers) { const x = extname(f.p) || basename(f.p); parExt[x] = (parExt[x] || 0) + 1; }
    const dossiers = {};
    for (const f of fichiers) { const d = relative(racine, dirname(f.p)).split(/[\\/]/).slice(0, 2).join('/') || '.'; dossiers[d] = (dossiers[d] || 0) + 1; }
    const lignes = [`Projet : ${basename(racine)} — ${fichiers.length} fichiers`];
    const pkg = join(racine, 'package.json');
    if (existsSync(pkg)) {
      try { const j = JSON.parse(await readFile(pkg, 'utf8')); lignes.push(`package.json : ${j.name || '?'} ${j.version || ''} ; scripts : ${Object.keys(j.scripts || {}).join(', ') || 'aucun'} ; dépendances : ${Object.keys({ ...j.dependencies }).slice(0, 15).join(', ') || 'aucune'}`); } catch {}
    }
    for (const n of ['pom.xml', 'build.gradle', 'requirements.txt', 'pyproject.toml', 'composer.json', 'Dockerfile']) if (existsSync(join(racine, n))) lignes.push(`Présent : ${n}`);
    const readme = ['README.md', 'readme.md'].map(n => join(racine, n)).find(existsSync);
    if (readme) lignes.push('README (début) : ' + (await readFile(readme, 'utf8')).replace(/\s+/g, ' ').slice(0, 400));
    lignes.push('Types : ' + Object.entries(parExt).sort((a, b) => b[1] - a[1]).slice(0, 12).map(([k, v]) => `${k} ${v}`).join(', '));
    lignes.push('Dossiers : ' + Object.entries(dossiers).sort((a, b) => b[1] - a[1]).slice(0, 25).map(([k, v]) => `${k} (${v})`).join(', '));
    const texte = lignes.join('\n');
    compter(octets, texte.length);
    return texte;
  });
}

// Ouvre le fichier dans VS Code à la bonne ligne : l'utilisateur voit le code changer en direct.
async function ouvrirEditeur({ chemin, ligne }) {
  const f = autoriser(chemin);
  const { ouvrirDansEditeur } = await import('./modules/dev.mjs');
  return `Ouvert dans VS Code : ${await ouvrirDansEditeur(f, ligne)}`;
}

async function lire({ chemin, debut = 1, fin }) {
  const f = autoriser(chemin);
  const tout = (await readFile(f, 'utf8')).split('\n');
  const a = Math.max(1, debut), b = Math.min(tout.length, fin || a + 199);
  const texte = tout.slice(a - 1, b).map((l, i) => `${a + i}: ${l}`).join('\n');
  compter(tout.join('\n').length, texte.length);
  return texte + (b < tout.length ? `\n… (${tout.length - b} lignes de plus : demande debut=${b + 1})` : '');
}

async function chercher({ motif, chemin = '.', max = 40 }) {
  const racine = autoriser(chemin);
  const re = new RegExp(motif, 'i');
  const { fichiers, octets } = await parcourir(racine, 8, 5000);
  const res = [];
  for (const f of fichiers) {
    if (f.taille > 500_000 || res.length >= max) continue;
    let contenu; try { contenu = await readFile(f.p, 'utf8'); } catch { continue; }
    contenu.split('\n').forEach((l, i) => { if (res.length < max && re.test(l)) res.push(`${relative(racine, f.p)}:${i + 1}: ${l.trim().slice(0, 160)}`); });
  }
  const texte = res.length ? res.join('\n') : 'Aucun résultat.';
  compter(octets, texte.length);
  return texte;
}

async function redigerLocal({ consigne }) {
  if (config().ia.fournisseur === 'aucune') return 'IA locale non configurée. Mets "ia": {"fournisseur": "ollama", "modele": "qwen3:4b"} dans config.json.';
  return rediger(consigne, { repli: 'L’IA locale ne répond pas (Ollama est-il lancé ?).' });
}

// ---------- Outils d'action : toujours une carte + ton oui ----------
function proposer(carte) {
  const [c] = ajouterCartes([{ module: 'ia', besoinReseau: false, ...carte }]);
  return c || cartes().find(x => x.cle === carte.cle && x.statut === 'attente');
}

async function attendre(id, secondes) {
  const fin = Date.now() + secondes * 1000;
  while (Date.now() < fin) {
    const c = cartes().find(x => x.id === id);
    if (c && !['attente', 'oui', 'en-cours'].includes(c.statut)) return c;
    await new Promise(r => setTimeout(r, 1000));
  }
  return cartes().find(x => x.id === id);
}

function reponseCarte(c) {
  if (c.statut === 'fait') return `Fait. ${c.resultat?.message || ''}${c.resultat?.sortie ? '\n--- sortie ---\n' + c.resultat.sortie : ''}`;
  if (c.statut === 'en-cours') return `Accepté, travail en cours. Rappelle leo_statut avec id="${c.id}" pour le résultat.`;
  if (c.statut === 'non') return 'Refusé par l’utilisateur. Ne réessaie pas sans lui demander.';
  if (c.statut === 'echec') return `Échec : ${c.erreur}`;
  if (c.statut === 'plus-tard') return 'L’utilisateur a reporté cette action.';
  return `En attente de la décision de l’utilisateur sur le tableau Dis Léo. Rappelle leo_statut avec id="${c.id}".`;
}

async function creerProjet({ nom, description = '', fichiers = {} }, ctx) {
  if (!/^[\w.-]{1,60}$/.test(nom)) throw new Error('Nom de projet invalide (lettres, chiffres, - _ . seulement).');
  const parent = espaces()[0];
  if (!parent) autoriser('.');
  const dossier = autoriser(join(parent, nom));
  if (existsSync(dossier)) throw new Error(`Le dossier ${nom} existe déjà.`);
  for (const f of Object.keys(fichiers)) autoriser(join(dossier, f));
  const c = proposer({
    cle: 'projet:' + dossier,
    titre: `${ctx.client} veut créer le projet « ${nom} »`,
    resume: `${description.slice(0, 200)} ${Object.keys(fichiers).length} fichier(s) + git init. Accepter ?`,
    details: [dossier, ...Object.keys(fichiers)],
    donnees: { type: 'projet', dossier, description, fichiers },
  });
  return reponseCarte(await attendre(c.id, ctx.attente));
}

async function ecrireFichier({ chemin, contenu }, ctx) {
  const f = autoriser(chemin);
  const existe = existsSync(f);
  const c = proposer({
    cle: 'ecrire:' + f + ':' + contenu.length,
    titre: `${ctx.client} veut ${existe ? 'modifier' : 'créer'} « ${basename(f)} »`,
    resume: `${contenu.split('\n').length} ligne(s). Accepter ?`,
    details: [f, contenu.slice(0, 600)],
    donnees: { type: 'ecrire', fichier: f, contenu },
  });
  return reponseCarte(await attendre(c.id, ctx.attente));
}

// Léo fait ce que les IA ne peuvent pas faire seules : lancer une commande sur la machine.
async function executer({ commande, dossier = '.', pourquoi = '', admin = false }, ctx) {
  if (!commande || commande.length > 500) throw new Error('Commande vide ou trop longue (500 caractères max).');
  const cwd = autoriser(dossier);
  const c = proposer({
    cle: 'cmd:' + cwd + ':' + commande,
    titre: `${ctx.client} veut lancer une commande`,
    resume: `${pourquoi ? pourquoi + ' ' : ''}Dans ${basename(cwd)}.${admin ? ' Demande les droits administrateur : Windows te demandera aussi de confirmer.' : ''} Lis la commande avant d’accepter.`,
    details: ['Commande : ' + commande, 'Dossier : ' + cwd],
    donnees: { type: 'commande', commande, cwd, admin: !!admin },
  });
  return reponseCarte(await attendre(c.id, ctx.attente + 120));
}

async function inventaireIA() {
  const inv = await boutique.inventaireAvecPrix(await boutique.environnement());
  const l = x => `${x.nom} (${x.categorie} ; ${x.prixTexte})`;
  const de = st => inv.outils.filter(x => x.statut === st);
  return [
    inv.monnaie.explication,
    `IA locale : ${inv.moteur ? `${inv.moteur.nom}, modèle ${inv.moteur.modele}` : 'aucune lancée'}`,
    `Déjà sur le PC (${de('installe').length}) : ${de('installe').map(l).join(', ') || 'rien'}`,
    `À installer (${de('a-installer').length}) : ${de('a-installer').map(x => l(x) + (x.raison ? ` [${x.raison}]` : '')).join(', ') || 'rien'}`,
    `Inutile pour lui (${de('inutile').length}) : ${de('inutile').map(x => `${x.nom} [${x.raison}]`).join(', ') || 'rien'}`,
    inv.autresOutilsIA.length ? `Autres outils IA déjà branchés : ${inv.autresOutilsIA.join(', ')}` : '',
  ].filter(Boolean).join('\n');
}

async function tarifsIAOutil() {
  const [{ texteTarifsIA }, { EN_LIGNE }] = await Promise.all([import('./tarifs.mjs'), import('./ia.mjs')]);
  return texteTarifsIA(EN_LIGNE);
}

async function proposerOutil(args, ctx) {
  const { outil: o, carte } = boutique.proposer(args, ctx.client);
  return `${o.nom} est proposé à l’utilisateur (carte sur son tableau et dans Équipement). Il décide seul : ${carte ? 'décision en attente' : 'déjà proposé ou refusé'}. Si c’est payant, il paie lui-même.`;
}

async function webIA({ question }) { const r = await rechercheWeb(question); return texteAvecSources(await synthese(question, r)); } // l'IA qui appelle reçoit les liens vérifiés en texte
async function localIA({ question }) {
  const r = await rechercheLocale(question);
  return r.resultats.length ? r.resultats.map(x => `${x.fichier}${x.extrait ? ' — ' + x.extrait : ''}`).join('\n') : 'Rien de proche dans les espaces autorisés.';
}

async function capacitesIA() {
  const cap = capacites();
  const noms = Object.keys(cap);
  if (!noms.length) return 'Léo n’a encore appris aucun outil externe. Demande à l’utilisateur « qu’est-ce que tu sais faire maintenant ? » pour qu’il les découvre.';
  return noms.map(n => `${n} : ${cap[n].outils.map(o => o.nom + (o.lecture ? '' : '*')).join(', ')}`).join('\n') + '\n(* = action soumise à l’accord de l’utilisateur)';
}

async function utiliserOutil({ serveur, outil, arguments: args = {} }, ctx) {
  const srv = serveursConnus(boutique.cheminConfigClaude())[serveur];
  const o = capacites()[serveur]?.outils.find(x => x.nom === outil);
  if (!srv || !o) throw new Error(`Outil inconnu : ${serveur}/${outil}. Consulte leo_capacites.`);
  if (o.lecture) { const r = await utiliser(srv, outil, args); return (r.erreur ? 'Erreur : ' : '') + r.texte; }
  const c = proposer({
    cle: `outil:${serveur}:${outil}:${JSON.stringify(args).slice(0, 200)}`,
    titre: `${ctx.client} veut utiliser « ${outil} » (${serveur})`,
    resume: `${o.description || 'Action sur ta machine.'} Accepter ?`,
    details: [JSON.stringify(args, null, 1).slice(0, 800)],
    donnees: { type: 'outil', serveur, outil, args },
  });
  return reponseCarte(await attendre(c.id, ctx.attente));
}

async function profilIA() {
  const { texteLecons, lecons } = await import('./memoire.mjs');
  return texteProfil(lireProfil()) + (lecons().length ? `\n\nSes leçons (à respecter, tirées de ses corrections) :\n${texteLecons()}` : '');
}
async function leconsIA({ chercher } = {}) {
  const M = await import('./memoire.mjs');
  return chercher ? (M.contexte(chercher, { echanges: 0 }) || 'Aucune leçon liée.') : M.texteLecons();
}
async function retenirIA({ lecon }, ctx) {
  const M = await import('./memoire.mjs');
  const l = M.ajouterLecon(lecon, { source: 'ia:' + (ctx.client || 'IA') });
  return `Leçon gardée dans le carnet de l’utilisateur (il peut la retirer) : « ${l.texte} »`;
}
async function conversationsIA({ chercher }) {
  const M = await import('./memoire.mjs');
  const l = chercher ? M.rechercherConversations(chercher, 8) : M.conversations().slice(-8);
  return l.length ? l.map(e => `[${e.quand.slice(0, 10)}] Lui : ${e.moi}\nLéo : ${e.leo.slice(0, 300)}`).join('\n\n') : 'Rien trouvé dans les conversations.';
}

async function profilMaj(args, ctx) {
  const { avant, apres } = mettreAJour(args, ctx.client);
  ajouterCartes([{ module: 'profil', cle: `profil:${apres.maj}:${randomUUID().slice(0, 6)}`, /* deux mises à jour dans la même milliseconde : deux cartes */ titre: `${ctx.client} a mis à jour ton profil`,
    resume: 'Léo te connaît mieux. Oui pour garder, Non pour annuler cette mise à jour.', details: texteProfil(apres).split('\n'), donnees: { avant } }]);
  return `Profil mis à jour (gardé sur la machine de l’utilisateur, qui peut annuler).\n${texteProfil(apres)}`;
}

// ---------- Atelier, routines, skills, LinkedIn ----------
async function examinerOutil({ cible }, ctx) {
  const c = proposer({ cle: 'examen:' + cible, titre: `${ctx.client} veut faire tester « ${String(cible).slice(0, 60)} »`,
    resume: 'Léo lit le code et lance le serveur dans un coin isolé (sans tes clés) pour une quinzaine de tests. Rien n’est branché sans un second oui. Accepter ?', details: [String(cible)], donnees: { type: 'examen', cible: String(cible) } });
  return reponseCarte(await attendre(c.id, ctx.attente));
}
async function routineOutil(args, ctx) {
  const R = await import('./modules/routines.mjs');
  const p = R.proposer(args, ctx.client);
  // Même proposition déjà en attente : celle-là (et pas une autre carte de routine, ex. une suppression).
  const carte = ajouterCartes([p])[0] || cartes().find(x => x.cle === p.cle && x.statut === 'attente');
  if (!carte) return 'L’utilisateur avait déjà refusé cette routine : ne la repropose pas telle quelle.';
  return reponseCarte(await attendre(carte.id, ctx.attente));
}
async function listeSkills() {
  const { skills } = await import('./modules/atelier.mjs');
  const l = skills();
  return l.length ? l.map(s => `- ${s.nom} : ${s.description}`).join('\n') + '\n\nLis une skill avec leo_skill avant de suivre ses instructions.' : 'Aucune skill installée chez Léo. L’utilisateur peut en ajouter : « teste ma skill <dossier> ».';
}
async function lireSkillOutil({ nom, fichier }) {
  const { lireSkillInstallee } = await import('./modules/atelier.mjs');
  const t = lireSkillInstallee(nom, fichier);
  compter(t.length, t.length);
  return t.slice(0, 30000);
}
async function brouillonLinkedin({ sujet }) {
  const { brouillon } = await import('./modules/linkedin.mjs');
  const b = await brouillon({ sujet });
  if (b.ia) compter(b.texte.length * 4, b.texte.length);
  return `${b.ia ? 'Brouillon rédigé hors ligne par l’IA locale' : 'Gabarit (pas d’IA locale disponible)'} :\n\n${b.texte}\n\nL’utilisateur publie lui-même : ne publie jamais à sa place.`;
}

async function listeProspects() {
  const L = await import('./modules/linkedin.mjs');
  const l = L.prospects();
  if (!l.length) return 'Aucun contact suivi. Ajoute-les avec leo_prospect_maj.';
  return l.map(p => `- ${p.nom}${p.entreprise ? ` (${p.entreprise})` : ''} · ${p.aRepondu ? 'a déjà répondu' : 'JAMAIS répondu : ne pas relancer'} · statut ${p.statut}${p.relancerApres ? ` · relance possible dès ${p.relancerApres}` : ''}${p.prochaineAction ? ` · prochaine action : ${p.prochaineAction}` : ''}${p.contexte ? `\n  contexte : ${p.contexte}` : ''}`).join('\n');
}
// Une IA extérieure ne peut pas déclarer « a répondu » : sinon elle rendrait relançable quelqu'un qui n'a jamais répondu.
// Seul l'utilisateur le dit (tableau ou discussion avec Léo). Elle peut en revanche le remettre à « pas répondu ».
async function majProspectOutil(args = {}) {
  const L = await import('./modules/linkedin.mjs');
  const { historique, ...reste } = args || {};
  if (reste.aRepondu === true) {
    // Même comparaison des noms que partout ailleurs (casse, espaces multiples) ; une seule fiche « jamais répondu » suffit à refuser.
    const memes = L.prospects().filter(x => L.memeNom(x.nom, reste.nom));
    if (!memes.length || memes.some(x => x.aRepondu !== true)) return `Refusé : je ne peux pas marquer ${String(reste.nom || 'ce contact').slice(0, 120)} comme « a répondu ». Seul l’utilisateur peut le dire, en écrivant à Léo « ${String(reste.nom || 'X').slice(0, 120)} m’a répondu sur LinkedIn ». Rien n’a été changé.`;
  }
  let p;
  try { p = L.majProspect(reste); } catch (e) { return `Refusé : ${e.message} Rien n’a été changé.`; }
  return `Contact à jour : ${p.nom} (${p.aRepondu ? 'a répondu' : 'pas encore répondu'}, statut ${p.statut}${p.relancerApres ? `, relance dès ${p.relancerApres}` : ''}).`;
}

async function listeSouvenirs({ chercher } = {}) {
  const { souvenirs } = await import('./extension.mjs');
  let l = souvenirs();
  if (chercher) { const m = String(chercher).toLowerCase(); l = l.filter(s => (s.texte + ' ' + s.source).toLowerCase().includes(m)); }
  return l.length ? l.slice(0, 30).map(s => `- ${s.texte} (vu sur « ${s.source} », ${s.quand.slice(0, 10)})`).join('\n') : 'Rien de retenu pour l’instant.';
}
async function pageActuelle() {
  const { pagesVues } = await import('./extension.mjs');
  const l = pagesVues();
  if (!l.length) return 'Léo n’a regardé aucune page récemment. L’utilisateur peut cliquer sur « Léo, regarde cette page » ou « Léo, prends la main » dans son navigateur.';
  return l.slice(0, 3).map((p, i) => `${i ? 'Avant' : 'Page actuelle'} : ${p.titre}\n${p.url}\nVue le ${p.quand}\nCe que Léo en a compris : ${p.resume}`).join('\n\n');
}

async function statut({ id }) {
  const c = cartes().find(x => x.id === id);
  return c ? reponseCarte(c) : 'Carte introuvable.';
}

// Exécution après ton oui (appelée par le moteur, module "ia").
export async function agir(carte) {
  const d = carte.donnees;
  if (d.type === 'projet') {
    await mkdir(d.dossier, { recursive: true });
    if (!d.fichiers['README.md']) await writeFile(join(d.dossier, 'README.md'), `# ${basename(d.dossier)}\n\n${d.description}\n`);
    for (const [nom, contenu] of Object.entries(d.fichiers)) {
      const f = autoriser(join(d.dossier, nom));
      await mkdir(dirname(f), { recursive: true });
      await writeFile(f, contenu);
    }
    let git = '';
    try { await exec('git', ['init', '-q', '-b', 'main'], { cwd: d.dossier }); git = ' Dépôt git initialisé.'; } catch { git = ' (git introuvable : dépôt non initialisé)'; }
    return { message: `Projet créé dans ${d.dossier}.${git}` };
  }
  if (d.type === 'commande') {
    const t = travaux.creer('Commande : ' + d.commande.slice(0, 60), { carte: carte.id });
    (async () => {
      try {
        travaux.etape(t, d.admin ? 'En attente de ta confirmation Windows (administrateur)…' : 'Exécution…');
        if (d.admin && process.platform === 'win32') {
          const { tmpdir } = await import('node:os');
          const { readFile } = await import('node:fs/promises');
          const sortie = join(tmpdir(), `leo-admin-${Date.now()}.txt`);
          const cmd = `cd /d "${d.cwd}" && ${d.commande} > "${sortie}" 2>&1`.replace(/'/g, "''");
          await travaux.commande(t, 'powershell.exe', ['-NoProfile', '-Command', `Start-Process cmd -ArgumentList '/c', '${cmd}' -Verb RunAs -Wait -WindowStyle Hidden`]);
          try { for (const l of (await readFile(sortie, 'utf8')).split(/\r?\n/)) if (l.trim()) t.journal.push(l); } catch {}
        } else await travaux.commande(t, d.commande, [], { cwd: d.cwd, shell: true });
        travaux.finir(t, true, 'Commande terminée.');
        majCarte(carte.id, { statut: 'fait', resultat: { message: 'Commande terminée.', sortie: t.journal.slice(-60).join('\n') } });
      } catch (e) {
        travaux.finir(t, false, e.message);
        majCarte(carte.id, { statut: 'echec', erreur: e.message + '\n' + t.journal.slice(-30).join('\n') });
      }
    })();
    return { enCours: true, travail: t.id, message: 'Commande lancée.' };
  }
  if (d.type === 'outil') {
    const srv = serveursConnus(boutique.cheminConfigClaude())[d.serveur];
    if (!srv) throw new Error(`Le serveur ${d.serveur} n’est plus branché.`);
    const r = await utiliser(srv, d.outil, d.args);
    if (r.erreur) throw new Error(r.texte.slice(0, 500));
    return { message: `« ${d.outil} » exécuté.`, sortie: r.texte.slice(0, 4000) };
  }
  if (d.type === 'examen') {
    const A = await import('./modules/atelier.mjs');
    const r = await A.examiner(d.cible);
    const c = A.carteDepuis(r);
    if (c) ajouterCartes([c]);
    return { message: `${r.type === 'skill' ? 'Skill' : 'Serveur'} « ${r.nom} » : ${r.verdict.note}/100, ${r.verdict.utilisable ? 'utilisable (carte de branchement proposée à l’utilisateur)' : 'pas utilisable en l’état'}.`, sortie: r.lignes.join('\n') };
  }
  if (d.type === 'ecrire') {
    const f = autoriser(d.fichier);
    await mkdir(dirname(f), { recursive: true });
    await writeFile(f, d.contenu);
    return { message: `Fichier écrit : ${f}` };
  }
  throw new Error('Action inconnue');
}
export const besoinReseau = false;
export async function preparer() { return []; }

// ---------- Catalogue exposé aux IA ----------
const lecture = { readOnlyHint: true, openWorldHint: false };
const action = { readOnlyHint: false, destructiveHint: false, openWorldHint: false };
export const OUTILS = [
  { name: 'leo_carte_projet', annotations: lecture, fn: carteProjet,
    description: 'Résumé compact d’un dossier de projet (pile technique, scripts, types de fichiers, dossiers). À appeler AVANT de lire des fichiers : évite de lire tout le projet. Réponse en cache tant que rien ne change.',
    inputSchema: { type: 'object', properties: { chemin: { type: 'string', description: 'Dossier, relatif au premier espace autorisé ou absolu.' } } } },
  { name: 'leo_lire', annotations: lecture, fn: lire,
    description: 'Lit un fichier par tranche de lignes (200 par défaut). Lis seulement ce qu’il te faut.',
    inputSchema: { type: 'object', properties: { chemin: { type: 'string' }, debut: { type: 'integer' }, fin: { type: 'integer' } }, required: ['chemin'] } },
  { name: 'leo_chercher', annotations: lecture, fn: chercher,
    description: 'Cherche un motif (expression régulière) dans les fichiers d’un dossier. Renvoie fichier:ligne: extrait.',
    inputSchema: { type: 'object', properties: { motif: { type: 'string' }, chemin: { type: 'string' }, max: { type: 'integer' } }, required: ['motif'] } },
  { name: 'leo_rediger_local', annotations: lecture, fn: redigerLocal,
    description: 'Fait rédiger un brouillon par l’IA locale de l’utilisateur (Ollama, hors ligne, gratuit). Utile pour les textes longs : économise tes propres jetons.',
    inputSchema: { type: 'object', properties: { consigne: { type: 'string' } }, required: ['consigne'] } },
  { name: 'leo_creer_projet', annotations: action, fn: creerProjet,
    description: 'Crée un projet local (dossier, fichiers, git init) dans l’espace autorisé. L’utilisateur doit accepter sur son tableau Dis Léo ; l’outil attend sa décision.',
    inputSchema: { type: 'object', properties: { nom: { type: 'string' }, description: { type: 'string' }, fichiers: { type: 'object', additionalProperties: { type: 'string' }, description: 'chemin relatif -> contenu' } }, required: ['nom'] } },
  { name: 'leo_ecrire_fichier', annotations: action, fn: ecrireFichier,
    description: 'Crée ou remplace un fichier dans un espace autorisé, après accord de l’utilisateur sur son tableau Dis Léo.',
    inputSchema: { type: 'object', properties: { chemin: { type: 'string' }, contenu: { type: 'string' } }, required: ['chemin', 'contenu'] } },
  { name: 'leo_executer', annotations: { ...action, destructiveHint: true }, fn: executer,
    description: 'Lance une commande ou un réglage sur la machine de l’utilisateur (dans un espace autorisé). Il voit la commande exacte et dit oui ou non ; tu reçois la sortie. Sers-t’en pour ce que tu ne peux pas faire toi-même : installer, configurer (Git, Node, variables, services…), lancer des tests, un build. Configure à sa place : beaucoup d’utilisateurs ne savent pas le faire.',
    inputSchema: { type: 'object', properties: { commande: { type: 'string' }, dossier: { type: 'string' }, pourquoi: { type: 'string', description: 'Une phrase simple pour l’utilisateur.' }, admin: { type: 'boolean', description: 'true si la commande demande les droits administrateur (Windows affiche sa confirmation).' } }, required: ['commande'] } },
  { name: 'leo_ouvrir_dans_editeur', annotations: { readOnlyHint: false, destructiveHint: false, openWorldHint: false }, fn: ouvrirEditeur,
    description: 'Ouvre un fichier dans VS Code à une ligne précise, pour que l’utilisateur voie en direct le code que tu écris ou corriges (avec leo_ecrire_fichier). N’écrit rien.',
    inputSchema: { type: 'object', properties: { chemin: { type: 'string' }, ligne: { type: 'integer' } }, required: ['chemin'] } },
  { name: 'leo_examiner', annotations: { ...action, destructiveHint: false }, fn: examinerOutil,
    description: 'Fait passer un serveur MCP ou une skill au banc d’essai de Léo : lecture du code (commandes dangereuses, vol de clés, code caché) puis une quinzaine de tests de protocole dans un environnement isolé. Renvoie une note sur 100 et la liste des défauts. Si c’est sûr, Léo propose à l’utilisateur de le brancher. Cible : dossier local (avec SKILL.md, package.json ou server.py) ou commande « npx/uvx … ».',
    inputSchema: { type: 'object', properties: { cible: { type: 'string' } }, required: ['cible'] } },
  { name: 'leo_routine', annotations: action, fn: routineOutil,
    description: 'Propose une routine à heure fixe (ex. chaque matin à 07:30 du lundi au vendredi). Étapes possibles : mails, emploi, linkedin, dev, sante, rangement, boutique. Léo prépare les cartes et fait le point ; l’utilisateur décide. Il accepte la routine sur son tableau.',
    inputSchema: { type: 'object', properties: { nom: { type: 'string' }, heure: { type: 'string', description: 'HH:MM' }, jours: { type: 'array', items: { type: 'integer', minimum: 1, maximum: 7 }, description: '1 = lundi' }, etapes: { type: 'array', items: { type: 'string', enum: ['mails', 'emploi', 'linkedin', 'dev', 'sante', 'rangement', 'boutique'] } } }, required: ['heure', 'etapes'] } },
  { name: 'leo_mission', annotations: { ...action, openWorldHint: true }, fn: async ({ mission }) => { const Ag = await import('./agents.mjs'); const m = await Ag.lancerMission(mission); if (m.statut === 'oui-attendu') return `Mission NON lancée : la demande contient des données personnelles (${(await import('./donnees-perso.mjs')).resume(m.perso)}). Léo n’envoie rien de personnel en ligne sans le oui de l’utilisateur : il doit relancer la mission dans l’onglet Agents (autoriser l’envoi, ou tout garder sur son PC).`; return `Mission lancée (id ${m.id}). Léo découpe, confie chaque tâche à l’agent adapté (Codex, Claude Code, Gemini CLI, cerveaux branchés…) et assemble. Suis-la avec leo_mission_statut. L’utilisateur la voit en direct dans l’onglet Agents.`; },
    description: 'Confie une mission à l’équipe d’agents de Léo (ex. « écris et teste une fonction… », « prépare une campagne… »). Léo choisit les agents (Codex, Claude Code, Gemini CLI, ses cerveaux) et assemble le livrable. Utile pour déléguer et économiser tes jetons.',
    inputSchema: { type: 'object', properties: { mission: { type: 'string' } }, required: ['mission'] } },
  { name: 'leo_mission_statut', annotations: lecture, fn: async ({ id }) => { const Ag = await import('./agents.mjs'); const m = Ag.lireMission(id); if (!m) return 'Mission introuvable.'; return `${m.statut === 'en-cours' && m.essais?.accord === 'attente' ? 'L’équipe attend le oui de l’utilisateur (onglet Agents de Léo) pour lancer les tests. Dis-le-lui.\n' : ''}${m.statut} — ${m.phase || ''}\n` + (m.etapes || []).map(e => `${e.n}. ${e.titre} → ${e.agent?.nom || 'aucun agent'} [${e.statut}]${e.resultat && m.envoi !== 'local' ? '\n   ' + String(e.resultat).slice(0, 1500).replace(/\n/g, '\n   ') : ''}`).join('\n') + (m.manquants?.length ? `\nAgents à ajouter : ${m.manquants.map(x => x.nom).join(', ')}` : ''); },
    description: 'Où en est une mission de l’équipe de Léo : étapes, agent de chaque étape, résultats.',
    inputSchema: { type: 'object', properties: { id: { type: 'string' } }, required: ['id'] } },
  { name: 'leo_skills', annotations: lecture, fn: listeSkills,
    description: 'Liste les skills (savoir-faire réutilisables) installées chez Léo. Tu peux t’en servir même si ton application ne gère pas les skills.',
    inputSchema: { type: 'object', properties: {} } },
  { name: 'leo_skill', annotations: lecture, fn: lireSkillOutil,
    description: 'Lit le SKILL.md d’une skill installée (ou un de ses fichiers : references/…, scripts/…). Suis ensuite ses instructions.',
    inputSchema: { type: 'object', properties: { nom: { type: 'string' }, fichier: { type: 'string' } }, required: ['nom'] } },
  { name: 'leo_linkedin_brouillon', annotations: lecture, fn: brouillonLinkedin,
    description: 'Fait rédiger un brouillon de post LinkedIn par l’IA locale, à partir du profil de l’utilisateur (économise tes jetons). L’utilisateur publie lui-même.',
    inputSchema: { type: 'object', properties: { sujet: { type: 'string' } } } },
  { name: 'leo_prospects', annotations: lecture, fn: listeProspects,
    description: 'Contacts LinkedIn/email suivis par Léo pour l’utilisateur (prospects, recruteurs) : qui a répondu, contexte, date de relance. À lire avant de rédiger un message. Règle : ne jamais relancer quelqu’un qui n’a jamais répondu.',
    inputSchema: { type: 'object', properties: {} } },
  { name: 'leo_prospect_maj', annotations: { readOnlyHint: false, destructiveHint: false, openWorldHint: false }, fn: majProspectOutil,
    description: 'Ajoute ou met à jour un contact suivi (après un échange LinkedIn ou email). statut : chaud, actif, a-repondre (c’est à l’utilisateur de répondre), froid, clos. Dates au format AAAA-MM-JJ. Tu ne peux pas passer aRepondu à true : seul l’utilisateur le dit à Léo. url : seulement un lien https linkedin.com.',
    inputSchema: { type: 'object', required: ['nom'], properties: { nom: { type: 'string', maxLength: 120 }, entreprise: { type: 'string', maxLength: 120 }, role: { type: 'string', maxLength: 120 }, aRepondu: { type: 'boolean', description: 'Seulement false : « a répondu » est réservé à l’utilisateur.' }, dernierContact: { type: 'string', pattern: '^\\d{4}-\\d{2}-\\d{2}$' }, relancerApres: { type: 'string', pattern: '^\\d{4}-\\d{2}-\\d{2}$' }, statut: { type: 'string', enum: ['chaud', 'actif', 'a-repondre', 'froid', 'clos'] }, contexte: { type: 'string', maxLength: 500 }, prochaineAction: { type: 'string', maxLength: 300 }, canal: { type: 'string', enum: ['linkedin', 'email'] }, email: { type: 'string', maxLength: 200 }, url: { type: 'string', maxLength: 500 }, note: { type: 'string', maxLength: 300, description: 'Ajoutée à l’historique, datée.' } } } },
  { name: 'leo_lecons', annotations: lecture, fn: leconsIA,
    description: 'Le carnet de leçons de l’utilisateur : ses corrections et consignes passées (ex. « ne relance jamais un contact qui n’a pas répondu »). À LIRE AVANT TOUTE TÂCHE pour lui, et à respecter. Option chercher : seulement les leçons liées à une tâche.',
    inputSchema: { type: 'object', properties: { chercher: { type: 'string' } } } },
  { name: 'leo_retenir', annotations: { readOnlyHint: false, destructiveHint: false, openWorldHint: false }, fn: retenirIA,
    description: 'Ajoute une leçon au carnet quand l’utilisateur te corrige ou te donne une consigne durable. Une phrase courte et générale. Il peut la retirer.',
    inputSchema: { type: 'object', properties: { lecon: { type: 'string' } }, required: ['lecon'] } },
  { name: 'leo_conversations', annotations: lecture, fn: conversationsIA,
    description: 'Ce que l’utilisateur et Léo se sont dit (mémoire locale). Option chercher : retrouve les échanges sur un sujet. Évite de lui reposer une question déjà réglée.',
    inputSchema: { type: 'object', properties: { chercher: { type: 'string' } } } },
  { name: 'leo_souvenirs', annotations: lecture, fn: listeSouvenirs,
    description: 'Ce que Léo a retenu pour l’utilisateur en regardant des pages avec lui (offres et dates limites, contacts, étapes apprises dans des vidéos). Filtre optionnel « chercher ».',
    inputSchema: { type: 'object', properties: { chercher: { type: 'string' } } } },
  { name: 'leo_page_actuelle', annotations: lecture, fn: pageActuelle,
    description: 'Ce que l’utilisateur regarde dans son navigateur, déjà lu et résumé par Léo (titre, adresse, ce qu’il en a compris). Évite de demander une capture d’écran : appelle cet outil.',
    inputSchema: { type: 'object', properties: {} } },
  { name: 'leo_inventaire', annotations: lecture, fn: inventaireIA,
    description: 'Pour chaque outil : déjà sur le PC, à installer ou inutile pour cet utilisateur (avec la raison), gratuit ou payant, prix dans sa monnaie au taux du jour. À consulter avant de recommander un outil.',
    inputSchema: { type: 'object', properties: {} } },
  { name: 'leo_tarifs_ia', annotations: lecture, fn: tarifsIAOutil,
    description: 'Prix des IA (DeepSeek, Qwen, GLM, Kimi, OpenRouter, Groq, NVIDIA, ChatGPT, Claude…) dans la monnaie de l’utilisateur au taux du jour : gratuit, solde à recharger ou abonnement, et nombre de questions estimé pour 5 $. À consulter avant de conseiller une IA payante.',
    inputSchema: { type: 'object', properties: {} } },
  { name: 'leo_proposer_outil', annotations: { ...action, openWorldHint: true }, fn: proposerOutil,
    description: 'Recommande à l’utilisateur un outil à installer (logiciel winget, modèle IA, serveur MCP, dépôt GitHub ou simple lien). Léo l’affiche avec explication ; l’utilisateur choisit et paie lui-même si c’est payant. Rien n’est installé sans son accord.',
    inputSchema: { type: 'object', required: ['nom', 'type', 'lien', 'pourquoi'], properties: {
      nom: { type: 'string' }, type: { type: 'string', enum: ['logiciel', 'modele', 'mcp', 'depot', 'lien'] }, lien: { type: 'string', description: 'Page officielle en https' },
      pourquoi: { type: 'string', description: 'Une phrase simple : en quoi ça aide l’utilisateur' }, details: { type: 'string', description: 'Texte du « Lire plus »' },
      prix: { type: 'string', enum: ['gratuit', 'freemium', 'payant'] }, logo: { type: 'string' }, categorie: { type: 'string' },
      winget: { type: 'string', description: 'type logiciel : identifiant winget' }, commande: { type: 'string', description: 'type logiciel : commande qui prouve qu’il est installé' },
      modele: { type: 'string', description: 'type modele : nom Ollama, ex. qwen3.5:4b' },
      serveur: { type: 'object', description: 'type mcp : { command: npx|uvx|node|python|docker, args: [...] }' },
      depot: { type: 'string', description: 'type depot : lien https GitHub/GitLab/Codeberg' } } } },
  { name: 'leo_rechercher_web', annotations: { readOnlyHint: true, openWorldHint: true }, fn: webIA,
    description: 'Recherche web réfléchie : plusieurs formulations, doublons retirés, meilleures pages lues, seules les phrases utiles renvoyées (avec sources). Économise tes jetons. Sans connexion, cherche en local.',
    inputSchema: { type: 'object', properties: { question: { type: 'string' } }, required: ['question'] } },
  { name: 'leo_rechercher_local', annotations: lecture, fn: localIA,
    description: 'Cherche dans les fichiers de l’utilisateur (noms et contenus), classés par pertinence. Fonctionne hors ligne.',
    inputSchema: { type: 'object', properties: { question: { type: 'string' } }, required: ['question'] } },
  { name: 'leo_capacites', annotations: lecture, fn: capacitesIA,
    description: 'Les outils externes que Léo a appris (Office, Blender, navigateur…). Tu peux t’en servir via leo_utiliser_outil, même si toi tu n’y es pas branché.',
    inputSchema: { type: 'object', properties: {} } },
  { name: 'leo_utiliser_outil', annotations: { ...action, openWorldHint: true }, fn: utiliserOutil,
    description: 'Fait utiliser par Léo un outil qu’il a appris (voir leo_capacites). Lecture : immédiat. Action : l’utilisateur accepte d’abord.',
    inputSchema: { type: 'object', required: ['serveur', 'outil'], properties: { serveur: { type: 'string' }, outil: { type: 'string' }, arguments: { type: 'object' } } } },
  { name: 'leo_profil', annotations: lecture, fn: profilIA,
    description: 'Qui est l’utilisateur : nom, rôle, métiers, compétences, projets (en cours, en pause), outils, préférences. Lis-le au début : inutile de lui reposer ces questions.',
    inputSchema: { type: 'object', properties: {} } },
  { name: 'leo_profil_mettre_a_jour', annotations: { readOnlyHint: false, destructiveHint: false, openWorldHint: false }, fn: profilMaj,
    description: 'Transmets à Léo ce que tu sais de l’utilisateur pour qu’il l’aide mieux. Les listes s’ajoutent, les projets sont mis à jour par nom. Rien de sensible (santé, argent, papiers d’identité). L’utilisateur peut annuler.',
    inputSchema: { type: 'object', properties: {
      nom: { type: 'string' }, role: { type: 'string' }, ville: { type: 'string' }, resume: { type: 'string' }, experience: { type: 'string' },
      metiers: { type: 'array', items: { type: 'string' }, description: 'graphisme, video, dev, bureau, etudes, 3d, reseaux…' },
      competences: { type: 'array', items: { type: 'string' } }, outils: { type: 'array', items: { type: 'string' } },
      preferences: { type: 'array', items: { type: 'string' } }, langues: { type: 'array', items: { type: 'string' } }, objectifs: { type: 'array', items: { type: 'string' } },
      projets: { type: 'array', items: { type: 'object', properties: { nom: { type: 'string' }, etat: { type: 'string', enum: ['en cours', 'en pause', 'fini', 'idée'] }, resume: { type: 'string' } }, required: ['nom'] } } } } },
  { name: 'leo_statut', annotations: lecture, fn: statut,
    description: 'Où en est une action proposée (attente, faite, refusée).',
    inputSchema: { type: 'object', properties: { id: { type: 'string' } }, required: ['id'] } },
];
