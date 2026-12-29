// L'équipe de code de Léo : quand une mission touche à un projet de code, elle travaille pour de vrai, en trois temps.
//  1. l'explorateur ouvre la carte du projet et choisit les bons morceaux (carte-projet.mjs) ;
//  2. le développeur écrit le code et un test ; tout se passe dans une copie (labo.mjs), jamais dans ton dossier ;
//  3. la testeuse lance les VRAIS tests, montre la vraie sortie, et renvoie les échecs au développeur, jusqu'à 3 fois.
// Tes accords : ton oui avant de lancer les tests, ton clic avant de mettre le code dans ton projet (et « remets comme avant » le retire).
// Le code d'un projet reste sur ton PC, sauf si tu autorises l'envoi ; un projet marqué « jamais » (leo coder) ne part jamais.
import { existsSync, readFileSync, writeFileSync, mkdirSync, lstatSync, realpathSync } from 'node:fs';
import { join, dirname, basename, relative, posix, isAbsolute } from 'node:path';
import { createHash, randomUUID } from 'node:crypto';
import { dossier as dossierLeo } from './store.mjs';
import { estDans, dossierInterdit } from './garde-fous.mjs';
import { ouvrirLabo, fichiersDuProjet, commandeDeTest, essayer, extrait, verifierCode, estTest, estSecret, langageDe, SANS_TESTS } from './labo.mjs';
import { carteDe, choisirMorceaux, testsVoisins, estCode } from './carte-projet.mjs';
import { jetons } from './documents/passages.mjs';

const TOURS = 3, ATTENTE_OUI = 15 * 60_000;
const empreinte = t => createHash('sha256').update(t).digest('hex');
const lignesDe = t => String(t).replace(/\r\n?/g, '\n').replace(/\n$/, '').split('\n');
const court = (t, n) => { t = String(t || '').trim(); return t.length > n ? t.slice(0, n - 1) + '…' : t; };

// ---------- Quand l'équipe de code prend-elle la mission ? ----------
const PAS_DU_CODE = /^\s*(?:r[ée]dige|traduis|r[ée]sume|cherche|trouve|compare|(?:[ée]cris|pr[ée]pare)(?:-moi)?\s+(?:un|une|le|la|des|mon|ma)\s+(?:article|post|mail|e-?mail|lettre|message|texte|pr[ée]sentation|affiche|devis|contrat|plan|r[ée]sum[ée]|annonce))\b/i;
const PETIT_PROGRAMME = /\b(?:fonction|function|script|algorithme|petit programme)\b/i, AUTRE_LANGAGE = /\b(?:java(?!script)|php|c\+\+|c#|rust|go(?:lang)?|ruby|kotlin|swift|dart|bash|powershell|sql|excel|vba|react|html|css)\b/i;
// → { projet } (un projet de code), { neuf: 'js' | 'python' } (un petit programme à écrire de zéro), ou null (mission ordinaire).
export async function reconnaitre(texte, { projet = null, session = null } = {}) {
  if (PAS_DU_CODE.test(texte)) return null;
  const Pj = await import('./projets.mjs'), l = Pj.liste(); let p = null;
  if (projet) p = l.find(x => x.id === projet) || null;
  else {
    const t = ` ${texte.toLowerCase()} `;
    p = l.filter(x => x.nom.length > 2 && new RegExp(`(?<![\\p{L}\\d])${x.nom.toLowerCase().replace(/[.*+?^${}()|[\]\\]/g, '\\$&')}(?![\\p{L}\\d])`, 'u').test(t)).sort((a, b) => b.nom.length - a.nom.length)[0] || null;
    if (!p && session) { const S = await import('./sessions.mjs'), id = S.projetDe(session); p = l.find(x => x.id === id) || null; }
  }
  if (p) return existsSync(p.dossier) && !dossierInterdit(p.dossier) && (await fichiersDuProjet(p.dossier)).some(estCode) ? { projet: p } : null;
  return PETIT_PROGRAMME.test(texte) && !AUTRE_LANGAGE.test(texte) ? { neuf: /\bpython\b/i.test(texte) ? 'python' : 'js' } : null;
}

// ---------- Ce que le cerveau reçoit, et ce qu'il rend ----------
const REGLES = `Tu es développeur dans l'équipe de Léo. Tu fais ce que la demande exige, rien de plus, et tu écris un test qui le prouve.
Règles :
- Écris le moins possible : seulement les MORCEAUX que tu changes.
- Garde le style, les noms et les exports du code. N'ajoute aucun outil à installer. Pas d'internet, pas de fichier supprimé.
- Réponds seulement avec des blocs de code, chacun sous son étiquette, sans explication.
- MORCEAU n : le morceau n en entier après ta correction (jamais « ... » à la place du code).
- NOUVEAU chemin : un fichier qui n'existe pas encore.`;
const cloture = (code, f) => '```' + langageDe(f) + '\n' + code.replace(/\n$/, '') + '\n```';
const etiquette = (m, i) => `MORCEAU ${i + 1} (${m.fichier}${m.entier ? '' : `, lignes ${m.debut} à ${m.fin}`})\n${cloture(m.texte, m.fichier)}`;

// Où ranger le nouveau test, et à quoi il ressemble dans ce langage.
function placeDuTest(id, voisin, slug, morceau) {
  const d = voisin ? posix.dirname(voisin) : null, ext = voisin ? posix.extname(voisin) : '', camel = slug.replace(/(?:^|-)(\w)/g, (_, c) => c.toUpperCase());
  if (id === 'python') return posix.join(d || 'tests', `test_${slug.replace(/-/g, '_')}.py`);
  if (id === 'go') return posix.join(morceau ? posix.dirname(morceau.fichier) : '.', `${slug.replace(/-/g, '_')}_test.go`);
  if (id === 'java') return posix.join(d || 'src/test/java', `${camel}Test${ext || '.java'}`);
  if (id === 'php') return posix.join(d || 'tests', `${camel}Test.php`);
  if (id === 'ruby') return posix.join(d || 'test', /_spec\.rb$/.test(voisin || '') ? `${slug.replace(/-/g, '_')}_spec.rb` : `${slug.replace(/-/g, '_')}_test.rb`);
  if (id === 'dart') return posix.join(d || 'test', `${slug.replace(/-/g, '_')}_test.dart`);
  if (id === 'rust') return posix.join('tests', `${slug.replace(/-/g, '_')}.rs`);
  if (id === 'dotnet') return posix.join(d || '.', `${camel}Tests.cs`);
  const suffixe = /\.(?:test|spec)(?=\.)/.exec(voisin || '')?.[0] || '.test'; return posix.join(d || 'test', `${slug}${suffixe}${ext || '.mjs'}`);
}
const PETITS = new Set('le la les un une des de du et ou a au aux en dans pour que qui quand il elle on ne pas plus moins se sa son ses est sont avec sur ce cette doit faut corrige ajoute fais'.split(' '));
export const nomCourt = t => String(t).normalize('NFD').replace(/[\u0300-\u036f]/g, '').toLowerCase().split(/[^a-z\d]+/).filter(m => m.length > 1 && !PETITS.has(m)).slice(0, 3).join('-').slice(0, 32) || 'demande';
// Ce que ce bloc définit : « ajouter », « Panier »… Un petit cerveau se trompe parfois d'étiquette ; le nom, lui, ne trompe pas.
const defini = t => /^\s*(?:export\s+)?(?:default\s+)?(?:public\s+|private\s+|protected\s+|static\s+|async\s+)*(?:function\*?|class|def|func|fn|const|let|interface|enum)\s+([\w$]+)/m.exec(t)?.[1] || /^\s*(?:async\s+|static\s+|get\s+|set\s+|public\s+|private\s+|[\w<>[\]]+\s+)*(?!if|for|while|switch|return|catch)([\w$]+)\s*\([^)]*\)\s*\{/m.exec(t)?.[1] || null;
const exportes = t => [...t.matchAll(/^export\s+(?:default\s+)?(?:async\s+)?(?:function\*?|class|const|let)\s+([\w$]+)/gm)].map(m => m[1]);

// Lit les blocs « MORCEAU n » et « NOUVEAU chemin ». tronque : le cerveau s'est arrêté au milieu d'un bloc (ce bloc est jeté).
export function lireBlocs(reponse, { seul = false } = {}) {
  const l = String(reponse || '').replace(/\r\n?/g, '\n').split('\n'), blocs = []; let tete = null, code = null, tronque = false;
  for (const x of l) {
    if (code) { if (/^\s*```\s*$/.test(x)) { blocs.push({ ...(tete || { sans: true }), code: code.join('\n') }); code = null; tete = null; } else code.push(x); continue; }
    const m = /^[\s#*>-]*(?:MORCEAU\s*(?:n°?\s*)?(\d+)|NOUVEAU(?:\s+FICHIER)?\s*:?\s*[`«"*]*\s*([\w@()[\]./\\-]+\.\w+))/i.exec(x);
    if (m) tete = m[1] ? { n: Number(m[1]) } : { chemin: m[2].replace(/\\/g, '/').replace(/^\.\//, '') };
    else if (/^\s*```/.test(x)) code = [];
  }
  if (code) tronque = true;
  if (seul) for (const b of blocs) if (b.sans && !blocs.some(y => y.n === 1) && !/\b(?:describe|test|it)\s*\(|def test_|unittest/.test(b.code)) { delete b.sans; b.n = 1; }
  return { blocs: blocs.filter(b => !b.sans), tronque };
}
const TROU = /^\s*(?:\/\/|#|\/\*|<!--)?\s*(?:\.{3}|…)\s*(?:$|\*\/|-->)|(?:\/\/|#|\/\*)\s*(?:\.{3}|…)?\s*(?:le )?(?:reste|suite)\b.{0,40}(?:code|inchang|identique|pareil)|(?:\/\/|#)\s*(?:\.{3}\s*)?(?:rest of|existing|unchanged)\b/im;
const REGLAGES = /(?:^|\/)(?:package(?:-lock)?\.json|pnpm-lock\.yaml|yarn\.lock|bun\.lockb?|composer\.(?:json|lock)|pyproject\.toml|setup\.(?:py|cfg)|pytest\.ini|tox\.ini|conftest\.py|requirements[\w-]*\.txt|pom\.xml|build\.gradle(?:\.kts)?|Cargo\.(?:toml|lock)|go\.(?:mod|sum)|Gemfile(?:\.lock)?|Rakefile|Dockerfile|Makefile|[\w.-]*(?:jest|vitest|mocharc|karma|babel|tsconfig|eslint)[\w.-]*)$|(?:^|\/)\./i;
// Un chemin écrit par un cerveau : dans le projet, pas un réglage, pas un fichier de clés, pas un fichier déjà là.
export function refuserChemin(f, existe = () => false) {
  if (!f || isAbsolute(f) || /^[a-z]:/i.test(f) || f.split('/').some(x => x === '..' || x === '') || /[<>:"|?*\0]/.test(f)) return 'ce chemin sort du projet';
  if (f.split('/').some(x => ['node_modules', 'vendor', '.git'].includes(x)) || REGLAGES.test(f) || estSecret(f)) return 'ce fichier règle le projet ou ses tests : je n’y touche pas';
  if (!estCode(f) && !/\.(?:md|json|txt|csv)$/i.test(f)) return 'ce n’est pas un fichier de code';
  return existe(f) ? 'ce fichier existe déjà' : null;
}

// Un petit cerveau se trompe surtout dans les premières lignes d'un test : un import mal écrit, un chemin faux. Ça se répare sans lui.
// voisins : { chemin → noms exportés } des fichiers montrés ; existe(chemin) : ce fichier est-il dans la copie ?
export function reparerTest(code, chemin, { voisins = {}, fichiers = [], nodeTest = true } = {}) {
  if (!/\.m?[jt]sx?$/.test(chemin)) return code;
  const la = new Set(fichiers), d = posix.dirname(chemin), rel = f => { const r = posix.relative(d, f); return r.startsWith('.') ? r : './' + r; };
  let t = code.replace(/^import\s*\{\s*assert\s*\}\s*from\s*(['"]node:assert(?:\/strict)?['"])/m, 'import assert from $1');
  t = t.replace(/(\bfrom\s*|\bimport\s*\(?\s*)(['"])(\.{1,2}\/[^'"]+)\2/g, (tout, a, q, c) => {
    if (la.has(posix.normalize(posix.join(d, c)))) return tout;
    const nom = posix.basename(c).replace(/\.\w+$/, ''), l = [...la].filter(f => posix.basename(f).replace(/\.\w+$/, '') === nom && !estTest(f)); return l.length === 1 ? `${a}${q}${rel(l[0])}${q}` : tout;
  });
  const importe = new Set([...t.matchAll(/^import\s+([\s\S]*?)\s+from\b/gm)].flatMap(m => m[1].replace(/[{}*]/g, ' ').split(/[\s,]+/)).concat([...t.matchAll(/(?:const|let|var)\s+\{?([^=]*?)\}?\s*=\s*(?:await\s+import|require)\b/g)].flatMap(m => m[1].split(/[\s,]+/))).filter(Boolean)), tete = [], sert = x => new RegExp(`(?<![\\w$.])${x.replace(/\$/g, '\\$')}(?![\\w$])`).test(t) && !importe.has(x) && !new RegExp(`(?:function|class|const|let|var)\\s+${x.replace(/\$/g, '\\$')}\\b`).test(t);
  if (nodeTest) { const l = ['test', 'describe', 'it', 'beforeEach', 'afterEach'].filter(x => new RegExp(`(?<![\\w$.])${x}\\s*\\(`).test(t) && !importe.has(x)); if (l.length) tete.push(`import { ${l.join(', ')} } from 'node:test';`); if (/(?<![\w$.])assert\b/.test(t) && !importe.has('assert')) tete.push(`import assert from 'node:assert/strict';`); }
  for (const [f, noms] of Object.entries(voisins)) { const l = noms.filter(sert); if (l.length) tete.push(`import { ${l.join(', ')} } from '${rel(f)}';`); }
  return tete.length ? `${tete.join('\n')}\n${t.replace(/^\n+/, '')}` : t;
}

// ---------- La copie de travail ----------
// Les fichiers changés par l'équipe, dans le labo. avant : le texte d'origine (null = fichier neuf).
class Travail {
  constructor(labo, morceaux, reparer = (c, f) => c) { this.labo = labo; this.morceaux = morceaux; this.reparer = reparer; this.change = new Map(); }
  lire(f) { return readFileSync(join(this.labo.dossier, f), 'utf8'); }
  ecrire(f, contenu, neuf = false) {
    const p = join(this.labo.dossier, f); if (!this.change.has(f)) this.change.set(f, { avant: neuf ? null : this.lire(f), neuf });
    mkdirSync(dirname(p), { recursive: true }); writeFileSync(p, contenu); this.change.get(f).apres = contenu;
  }
  // Pose les blocs. → les problèmes, en mots que le cerveau comprend.
  poser(blocs) {
    const soucis = [];
    for (const b of blocs) {
      if (TROU.test(b.code)) { soucis.push(`${b.n ? `MORCEAU ${b.n}` : b.chemin} : il manque du code (« ... »). Écris-le en entier.`); continue; }
      if (b.chemin) {
        const deja = this.morceaux.findIndex(m => m.fichier === b.chemin && m.entier); if (deja >= 0) { b.n = deja + 1; delete b.chemin; }
        else { const r = refuserChemin(b.chemin, f => existsSync(join(this.labo.dossier, f))); if (r) { soucis.push(`${b.chemin} : ${r}.`); continue; } }
      }
      const nom = b.n && this.morceaux[b.n - 1] && !this.morceaux[b.n - 1].entier ? defini(b.code) : null;
      if (nom && defini(this.morceaux[b.n - 1].texte) !== nom) { const k = this.morceaux.findIndex(x => defini(x.texte) === nom); if (k >= 0) { if (blocs.some(y => y !== b && y.n === k + 1)) continue; b.n = k + 1; } }
      const m = b.n ? this.morceaux[b.n - 1] : null; if (estTest(m?.fichier || b.chemin || '')) b.code = this.reparer(b.code, m?.fichier || b.chemin);
      if (b.n && !m) { soucis.push(`MORCEAU ${b.n} n’existe pas.`); continue; }
      const f = m ? m.fichier : b.chemin, ancien = m ? this.lire(f) : '', alertes = verifierCode(b.code, ancien);
      if (alertes.length) { this.danger = alertes.map(a => a.texte); soucis.push(`${f} : ce code ${alertes[0].texte}. C’est interdit ici.`); continue; }
      if (!m) { this.ecrire(f, b.code.replace(/\n*$/, '\n'), true); this.morceaux.push({ fichier: f, debut: 1, fin: lignesDe(b.code).length, texte: b.code, entier: true, neuf: true }); continue; }
      const crlf = /\r\n/.test(ancien), l = lignesDe(ancien), neuves = lignesDe(b.code); if (neuves.join('\n') === l.slice(m.debut - 1, m.fin).join('\n')) continue;
      l.splice(m.debut - 1, m.fin - m.debut + 1, ...neuves); const ecart = neuves.length - (m.fin - m.debut + 1);
      this.ecrire(f, (l.join('\n') + (/\n$/.test(ancien) ? '\n' : '')).replace(/\n/g, crlf ? '\r\n' : '\n'), !!m.neuf);
      for (const x of this.morceaux) if (x !== m && x.fichier === f && x.debut > m.fin) { x.debut += ecart; x.fin += ecart; }
      m.fin += ecart; m.texte = neuves.join('\n');
    }
    return soucis;
  }
  // Le nouveau test avec l'ANCIEN code : s'il passe déjà, il ne prouve rien.
  async sansLeCode(fn) {
    const code = [...this.change].filter(([f]) => !estTest(f)); for (const [f, c] of code) writeFileSync(join(this.labo.dossier, f), c.avant ?? '');
    try { return await fn(); } finally { for (const [f, c] of code) writeFileSync(join(this.labo.dossier, f), c.apres); }
  }
}

// Ce qui change, ligne à ligne, pour que tu voies avant de décider (« - » enlevé, « + » ajouté).
export function difference(avant, apres, autour = 2) {
  const a = avant == null ? [] : lignesDe(avant), b = lignesDe(apres); let i = 0; while (i < a.length && i < b.length && a[i] === b[i]) i++;
  let j = 0; while (j < a.length - i && j < b.length - i && a[a.length - 1 - j] === b[b.length - 1 - j]) j++;
  const x = a.slice(i, a.length - j), y = b.slice(i, b.length - j), out = [];
  if (x.length * y.length > 250_000) out.push(...x.map(l => '- ' + l), ...y.map(l => '+ ' + l));
  else {
    const t = Array.from({ length: x.length + 1 }, () => new Uint16Array(y.length + 1));
    for (let p = x.length - 1; p >= 0; p--) for (let q = y.length - 1; q >= 0; q--) t[p][q] = x[p] === y[q] ? t[p + 1][q + 1] + 1 : Math.max(t[p + 1][q], t[p][q + 1]);
    let p = 0, q = 0; while (p < x.length || q < y.length) if (p < x.length && q < y.length && x[p] === y[q]) { out.push('  ' + x[p]); p++; q++; } else if (p < x.length && (q >= y.length || t[p + 1][q] >= t[p][q + 1])) out.push('- ' + x[p++]); else out.push('+ ' + y[q++]);
  }
  return [...a.slice(Math.max(0, i - autour), i).map(l => '  ' + l), ...out, ...a.slice(a.length - j, a.length - j + autour).map(l => '  ' + l)].join('\n');
}

// ---------- Ton oui pour lancer les tests ----------
const attentes = new Map(); // mission → { repondre }
export function repondreEssais(id, oui) { const a = attentes.get(id); if (!a) return false; attentes.delete(id); a.repondre(oui === true); return true; }
function demanderOui(m, commande, labo) {
  const script = commande.id === 'node' && commande.args.at(-1) === 'test' ? (() => { try { return JSON.parse(readFileSync(join(labo.dossier, 'package.json'), 'utf8')).scripts.test; } catch { return ''; } })() : '';
  m.essais = { accord: 'attente', commande: commande.texte, detail: script && script !== commande.texte ? court(script, 200) : '', projet: labo.projet ? basename(labo.projet) : null };
  let minuteur; const p = new Promise(ok => { attentes.set(m.id, { repondre: ok }); });
  // Le temps ne compte qu'à partir du moment où le code est prêt : avant, tu as tout ton temps.
  const attendre = () => { minuteur ??= setTimeout(() => repondreEssais(m.id, false), ATTENTE_OUI); minuteur.unref?.(); return p; };
  p.then(oui => { clearTimeout(minuteur); m.essais.accord = oui ? 'oui' : 'non'; });
  return { p, attendre };
}

// ---------- La mission ----------
const finis = new Map(), MAX_FINIS = 20; // le code complet des missions finies, en mémoire vive seulement (jusqu'à ton clic)
const s = (n, mot) => `${n} ${mot}${n > 1 ? 's' : ''}`;
// ecrire(consigne, { amorce, max, etape }) → le texte du cerveau, ou null (personne n'a répondu, ou l'étape attend ton oui).
export async function missionCode(m, { texte, cible, ecrire, budget = 1300, agents, suivre = () => {}, essayerFn = essayer, carteFn = carteDe }) {
  const { projet = null, neuf = null } = cible, etape = (n, titre, agent, competence) => ({ n, titre, competence, consigne: texte, agent, statut: 'attente', resultat: '' });
  m.etapes = [etape(1, projet ? 'Trouver les bons morceaux du projet' : 'Préparer le labo', agents.explorateur, 'recherche'), etape(2, 'Écrire le code et son test', agents.dev, 'code'), etape(3, 'Lancer les vrais tests', agents.testeur, 'tests')];
  const [E1, E2, E3] = m.etapes, chrono = m.chrono = {}, t0 = Date.now(), dire = (e, phase, statut = 'en-cours') => { e.statut = statut; m.phase = phase; suivre(e); };
  let labo = null;
  try {
    dire(E1, projet ? `J’ouvre une copie de « ${projet.nom} » : ton dossier ne bouge pas…` : 'Je prépare un labo vide…');
    labo = await ouvrirLabo(projet?.dossier || null); chrono.copie = Date.now() - t0;
    if (neuf === 'js') writeFileSync(join(labo.dossier, 'package.json'), '{ "type": "module", "scripts": { "test": "node --test" } }\n');
    const fichiers = labo.fichiers, commande = neuf === 'js' ? { ...commandeDeTest(labo.dossier), manque: null } : neuf ? { id: 'python', nom: 'Python', cmd: process.platform === 'win32' ? 'python' : 'python3', args: ['-m', 'unittest', 'discover'], texte: 'python -m unittest', minutes: 2 } : commandeDeTest(labo.dossier, projet.dossier);
    // Ton oui est demandé tout de suite : tu réponds pendant que l'équipe écrit, et personne n'attend personne.
    const oui = commande && !commande.manque ? demanderOui(m, commande, labo) : null;
    // Les tests du projet AVANT le changement, dès ton oui : Léo saura ce qui ratait déjà. En même temps que le cerveau écrit.
    const avant = oui && projet ? oui.p.then(ok => ok ? copieEssai(projet, fichiers, commande, essayerFn) : null).catch(() => null) : Promise.resolve(null);

    let choix = { morceaux: [], jetons: 0, lus: 0, avecCarte: false }, voisin = null, exemple = '';
    if (projet) {
      const t1 = Date.now(), c = await carteFn(projet.dossier, fichiers); chrono.carte = Date.now() - t1; m.carte = { avec: !!c.carte, raison: c.raison || null, neuve: !!c.neuve };
      choix = choisirMorceaux(labo.dossier, fichiers, texte, { carte: c.carte, budget });
      voisin = testsVoisins(labo.dossier, fichiers, choix.morceaux)[0] || null;
      if (voisin) exemple = lignesDe(readFileSync(join(labo.dossier, voisin), 'utf8')).slice(0, 14).join('\n').slice(0, 900);
      E1.resultat = choix.morceaux.length ? `${c.carte ? 'Avec la carte du projet' : 'En cherchant les mots de ta demande'}, je garde ${s(choix.morceaux.length, 'morceau').replace('morceaus', 'morceaux')} sur ${s(fichiers.length, 'fichier')} :\n${choix.morceaux.map(x => `- ${x.fichier}${x.entier ? '' : `, lignes ${x.debut} à ${x.fin}`}`).join('\n')}` : 'Aucun fichier ne parle de ta demande : l’équipe écrit un nouveau fichier.';
    } else E1.resultat = 'Un dossier vide, rien que pour cette mission.';
    E1.statut = 'fait'; suivre(E1);

    const exports_ = f => exportes(readFileSync(join(labo.dossier, f), 'utf8')), nodeTest = !voisin || /node:test/.test(readFileSync(join(labo.dossier, voisin), 'utf8'));
    const travail = new Travail(labo, choix.morceaux.map(x => ({ ...x })), (c, f) => { const l = [...new Set([...travail.morceaux.map(x => x.fichier), ...travail.change.keys()])].filter(x => !estTest(x) && /\.m?[jt]sx?$/.test(x)); return reparerTest(c, f, { voisins: Object.fromEntries(l.map(x => [x, exports_(x)])), fichiers: [...fichiers, ...travail.change.keys()], nodeTest }); }), slug = nomCourt(texte), id = commande?.id || (neuf === 'python' ? 'python' : 'node'), ouTest = neuf === 'js' ? `${slug}.test.js` : neuf ? `test_${slug.replace(/-/g, '_')}.py` : placeDuTest(id, voisin, slug, choix.morceaux[0]);
    const importer = f => { const r = posix.relative(posix.dirname(ouTest), f); return r.startsWith('.') ? r : './' + r; };
    const contexte = () => [projet ? `Projet « ${projet.nom} » (${commande?.nom || 'code'})${projet.instructions ? ` : ${court(projet.instructions, 300)}` : ''}` : `Petit programme en ${neuf === 'python' ? 'Python' : 'JavaScript (modules : import et export)'}`, ...travail.morceaux.map(etiquette)].join('\n\n');
    const aide = id === 'node' && travail.morceaux[0] ? [...new Set(travail.morceaux.map(x => x.fichier))].slice(0, 3).map(f => { const n = exports_(f), utiles = n.length > 6 ? n.filter(y => travail.morceaux.some(x => x.fichier === f && x.texte.includes(y))) : n; return utiles.length ? `import { ${utiles.slice(0, 8).join(', ')} } from '${importer(f)}';` : ''; }).filter(Boolean).join('\n') : '';
    const forme = projet ? `Rends le ou les MORCEAUX corrigés, puis NOUVEAU ${ouTest} (un test court, 2 à 4 cas).${aide ? `\nCe que le test peut importer :\n${aide}` : ''}${exemple ? `\nUn test de ce projet, pour le style :\n${cloture(exemple, voisin)}` : ''}`
      : neuf === 'js' ? `Rends NOUVEAU ${slug}.js (le code, avec export), puis NOUVEAU ${ouTest} (3 à 5 cas, avec import test from 'node:test' et import assert from 'node:assert/strict').` : `Rends NOUVEAU ${slug.replace(/-/g, '_')}.py (le code), puis NOUVEAU ${ouTest} (3 à 5 cas, avec unittest).`;

    dire(E2, `${E2.agent?.nom || 'L’équipe'} écrit le code et son test…`);
    let verdict = null, soucis = [], demande = `${forme}\n\nDemande : ${texte}`, derniere = '', vide = 0; const tours = m.tours = [];
    for (let tour = 1; tour <= TOURS + 1; tour++) {
      const t2 = Date.now(), rep = await ecrire(`${REGLES}\n\n${contexte()}\n\n${demande}`, { amorce: choix.morceaux.length ? 'MORCEAU ' : 'NOUVEAU ', max: Math.min(1400, 500 + Math.max(0, ...travail.morceaux.map(x => jetons(x.texte)))), etape: E2 });
      chrono.cerveau = (chrono.cerveau || 0) + Date.now() - t2; if (rep == null) break;
      const { blocs, tronque } = lireBlocs(rep, { seul: travail.morceaux.length === 1 }); travail.danger = null; soucis = travail.poser(blocs);
      if (tronque) soucis.push('Ta réponse a été coupée : sois plus court, un seul petit test.');
      const code = [...travail.change.keys()].some(f => !estTest(f)), test = [...travail.change.keys()].some(estTest);
      if (!code || (soucis.length && !blocs.length)) {
        if (vide++) break; // deux fois de suite sans code utilisable : on arrête et on le dit
        demande = `${forme}\n\nDemande : ${texte}\n\nTa réponse n’a rien changé dans le code.${soucis.length ? ' ' + soucis.join(' ') : ''} Recommence.`; continue;
      }
      E2.resultat = `Le code est écrit : ${[...travail.change.keys()].join(', ')}.`;
      if (!commande || commande.manque) { verdict = commande ? { ...SANS_TESTS, etat: 'pas-lance', phrase: `Les tests n’ont pas pu être lancés. ${commande.manque}.` } : { ...SANS_TESTS }; break; }
      if (m.essais.accord === 'attente') dire(E3, 'Le code est écrit. J’attends ton oui pour lancer les tests.', 'attend-oui');
      if (!await oui.attendre()) { verdict = { ...SANS_TESTS, etat: 'pas-lance', phrase: 'Les tests n’ont pas été lancés : je n’ai pas eu ton oui. Je ne sais pas si ça marche.' }; break; }
      const base = await avant;
      dire(E3, `${E3.agent?.nom || 'La testeuse'} lance les vrais tests${tour > 1 ? ` (essai ${tour})` : ''}…`);
      verdict = await essayerFn(labo, { commande }); chrono.tests = (chrono.tests || 0) + verdict.ms;
      tours.push({ n: tour, etat: verdict.etat, phrase: verdict.phrase, sortie: extrait(verdict.sortie, 1500, labo) });
      if (base) verdict = comparer(verdict, base);
      if (verdict.etat === 'reussi' && test) { const p = await travail.sansLeCode(() => essayerFn(labo, { commande })); chrono.tests += p.ms; verdict.preuve = p.etat !== 'reussi'; }
      if (verdict.etat === 'reussi' && !test) verdict.preuve = false;
      if (verdict.etat !== 'rate' || tour > TOURS) break;
      const vue = extrait(verdict.sortie, 1500, labo), memes = vue.replace(/\d+/g, '') === derniere; derniere = vue.replace(/\d+/g, '');
      if (memes && tour > 2) break; // la même erreur trois fois : insister ne sert à rien
      dire(E3, `${verdict.phrase} ${E2.agent?.nom || 'Le développeur'} corrige…`, 'correction'); E2.statut = 'correction';
      demande = `Demande : ${texte}\n\nLes vrais tests ont été lancés (${commande.texte}) : ${verdict.phrase}\nLa vraie sortie :\n\`\`\`\n${vue}\n\`\`\`\n${soucis.length ? soucis.join(' ') + '\n' : ''}Trouve la cause, puis rends en entier les MORCEAUX à corriger (le code, ou ton propre test s’il se trompe).`;
    }
    conclure(m, { verdict, travail, projet, texte, labo, soucis }); chrono.total = Date.now() - t0;
    return m;
  } finally { attentes.delete(m.id); if (m.essais?.accord === 'attente') m.essais.accord = 'inutile'; await labo?.fermer(); }
}
// Les tests du projet tel qu'il est, dans une copie à part : l'autre labo est peut-être déjà en train de changer.
async function copieEssai(projet, fichiers, commande, essayerFn) { const l = await ouvrirLabo(projet.dossier, { fichiers }); try { return await essayerFn(l, { commande }); } finally { await l.fermer(); } }
// Des tests rataient déjà avant l'équipe ? On le dit, et ce qu'elle a cassé en plus se voit. Des tests disparus ne sont jamais un progrès.
export function comparer(v, avant) {
  v.avant = { etat: avant.etat, total: avant.total, rates: avant.rates };
  if (v.etat === 'reussi' && avant.total && v.total < avant.total) return { ...v, etat: 'rate', phrase: `Il manque des tests : ${avant.total} tournaient avant, ${v.total} maintenant.` };
  if (v.etat === 'rate' && avant.etat === 'rate' && v.rates && v.rates <= avant.rates && v.total > avant.total) return { ...v, etat: 'rate-avant', phrase: `${avant.rates > 1 ? `${avant.rates} tests rataient` : 'Un test ratait'} déjà avant l’équipe, et ${v.rates > 1 ? `${v.rates} ratent` : 'un rate'} encore. Le reste passe.` };
  return v;
}

function conclure(m, { verdict, travail, projet, texte, soucis }) {
  const [, E2, E3] = m.etapes, change = [...travail.change].filter(([, c]) => c.apres !== c.avant);
  if (!change.some(([f]) => !estTest(f)) || !verdict) {
    if (E2.statut !== 'oui-attendu') { E2.statut = 'echec'; E2.resultat = travail.danger ? `Je n’ai pas gardé ce code : il ${travail.danger[0]}.` : `L’équipe n’a pas réussi à écrire un code utilisable.${soucis.length ? ' ' + soucis.join(' ') : ''}`; }
    E3.statut = 'echec'; E3.resultat = 'Rien à tester.'; m.code = null; return;
  }
  const marche = verdict.etat === 'reussi', v = { ...verdict, sortie: extrait(verdict.sortie, 2500, travail.labo) };
  if (marche && verdict.preuve === false) v.phrase = `${verdict.phrase} Mais aucun test ne prouve encore ta demande : vérifie toi-même que c’est ce que tu voulais.`;
  else if (marche) v.phrase = `${verdict.phrase} Le nouveau test ratait avec l’ancien code et passe avec le nouveau.`;
  E2.statut = 'fait'; E2.resultat = `Fichiers changés :\n${change.map(([f, c]) => `- ${f}${c.neuf ? ' (nouveau)' : ''}`).join('\n')}`;
  E3.statut = marche || verdict.etat === 'rate-avant' ? 'fait' : verdict.etat === 'rate' ? 'echec' : 'a-toi';
  E3.resultat = `${v.phrase}${v.commande ? `\n\nCommande : ${v.commande}` : ''}${v.sortie ? `\n\nLa vraie sortie :\n\`\`\`\n${v.sortie}\n\`\`\`` : ''}`;
  const pret = !!projet && verdict.etat !== 'rate';
  m.code = { projet: projet ? { id: projet.id, nom: projet.nom } : null, pret, applique: false, verdict: { etat: v.etat, phrase: v.phrase, total: v.total, rates: v.rates, preuve: verdict.preuve ?? null }, essais: m.tours.length,
    fichiers: change.map(([f, c]) => ({ chemin: f, neuf: c.neuf, apercu: court(difference(c.avant, c.apres), 5000) })) };
  finis.set(m.id, { projet, texte, fichiers: change.map(([f, c]) => ({ chemin: f, avant: c.avant, apres: c.apres })) }); while (finis.size > MAX_FINIS) finis.delete(finis.keys().next().value);
}
export const fichiersFinis = id => finis.get(id)?.fichiers || null;
// Le compte rendu, sans repasser par un cerveau : du code testé ne doit pas être réécrit de mémoire.
export function compteRendu(m) {
  const c = m.code, f = finis.get(m.id)?.fichiers || [];
  return `# ${court(m.texte, 90)}\n\n**${c.verdict.phrase}**\n\n${c.projet ? c.pret ? `Rien n’a encore changé dans « ${c.projet.nom} ». Clique sur « Mettre dans mon projet » pour l’ajouter.\n\n` : `Je n’ai rien changé dans « ${c.projet.nom} ».\n\n` : ''}${f.map(x => { const d = c.fichiers.find(y => y.chemin === x.chemin); return `## ${x.chemin}${d?.neuf ? ' (nouveau)' : ''}\n\n${d?.neuf ? cloture(x.apres, x.chemin) : '```diff\n' + (d?.apercu || '') + '\n```'}`; }).join('\n\n')}\n\n## Les tests\n\n${m.etapes[2].resultat}\n`;
}

// ---------- « Mettre dans mon projet » : ton clic, et rien d'autre ----------
export async function appliquer(m) {
  const t = finis.get(m?.id); if (!t?.projet || !m.code) throw new Error('Je n’ai plus ce code sous la main : relance la mission.');
  if (m.code.applique) throw new Error('Ce code est déjà dans ton projet.');
  if (!m.code.pret) throw new Error('Les tests échouent : je ne mets pas ce code dans ton projet.');
  const { projet, fichiers } = t, racine = projet.dossier, interdit = dossierInterdit(racine); if (interdit) throw new Error(`Je ne touche pas à ce dossier : c’est ${interdit}.`);
  const vraie = realpathSync.native(racine), soucis = [];
  for (const f of fichiers) {
    const p = join(racine, f.chemin); let d = dirname(p); while (!existsSync(d)) d = dirname(d);
    if (!estDans(racine, p) || !estDans(vraie, realpathSync.native(d)) || estSecret(f.chemin)) soucis.push(`« ${f.chemin} » mène hors du projet`);
    else if (f.avant == null ? existsSync(p) : !existsSync(p) || lstatSync(p).isSymbolicLink() || readFileSync(p, 'utf8') !== f.avant) soucis.push(`« ${f.chemin} » a changé depuis le début de la mission`);
  }
  if (soucis.length) throw new Error(`Je n’ai rien touché : ${soucis.join(', ')}. Relance la mission.`);
  const garde = join(dossierLeo(), 'avant-equipe', randomUUID().slice(0, 12)), remplaces = [], crees = [];
  const A = await import('./annuler.mjs');
  try {
    for (const f of fichiers) {
      const p = join(racine, f.chemin), manquants = []; for (let d = dirname(p); !existsSync(d); d = dirname(d)) manquants.unshift(d);
      for (const d of manquants) { mkdirSync(d); crees.push({ chemin: d, dossier: true }); }
      if (f.avant == null) { writeFileSync(p, f.apres, { flag: 'wx' }); crees.push({ chemin: p, empreinte: empreinte(f.apres) }); continue; }
      const copie = join(garde, f.chemin); mkdirSync(dirname(copie), { recursive: true }); writeFileSync(copie, f.avant);
      writeFileSync(p, f.apres); remplaces.push({ chemin: p, copie, empreinte: empreinte(f.apres) });
    }
  } finally { if (remplaces.length || crees.length) A.noter(`Code de l’équipe dans « ${projet.nom} »`, [], racine, { crees, remplaces }); }
  m.code.applique = true;
  return { message: `C’est dans « ${projet.nom} » : ${fichiers.map(f => f.chemin).join(', ')}. Dis « remets comme avant » pour tout retirer.` };
}
