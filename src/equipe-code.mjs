// L'équipe de code de Léo : quand une mission touche à un projet de code, elle travaille pour de vrai, en trois temps.
//  1. l'explorateur ouvre la carte du projet et choisit les bons morceaux (carte-projet.mjs) ;
//  2. le développeur écrit le code et un test ; tout se passe dans une copie (labo.mjs), jamais dans ton dossier ;
//  3. la testeuse lance les VRAIS tests, montre la vraie sortie, et renvoie les échecs au développeur, jusqu'à 3 fois.
// Tes accords : ton oui avant de lancer les tests, ton clic avant de mettre le code dans ton projet (et « remets comme avant » le retire).
// Le code d'un projet reste sur ton PC, sauf si tu autorises l'envoi ; un projet marqué « jamais » (leo coder) ne part jamais.
import { existsSync, readFileSync, writeFileSync, copyFileSync, readdirSync, rmSync, mkdirSync, rmdirSync, lstatSync, realpathSync } from 'node:fs';
import { spawnSync } from 'node:child_process';
import { join, dirname, basename, relative, posix, isAbsolute } from 'node:path';
import { createHash, randomUUID } from 'node:crypto';
import { dossier as dossierLeo, lireJson } from './store.mjs';
import { masquer } from './memoire.mjs';
import { estDans, dossierInterdit } from './garde-fous.mjs';
import { ouvrirLabo, fichiersDuProjet, commandeDeTest, essayer, extrait, verifierCode, codeSensible, nomsRates, estTest, estSecret, langageDe, SANS_TESTS } from './labo.mjs';
import { carteDe, choisirMorceaux, quiSenSert, testsVoisins, estCode, lireSur, REGLAGES } from './carte-projet.mjs';
import { jetons } from './documents/passages.mjs';

const TOURS = 3, ATTENTE_OUI = 15 * 60_000;
const empreinte = t => createHash('sha256').update(t).digest('hex');
const lignesDe = t => String(t).replace(/\r\n?/g, '\n').replace(/\n$/, '').split('\n');
const court = (t, n) => { t = String(t || '').trim(); return t.length > n ? t.slice(0, n - 1) + '…' : t; };

// ---------- Quand l'équipe de code prend-elle la mission ? ----------
const PAS_DU_CODE = /^\s*(?:r[ée]dige|traduis|r[ée]sume|cherche|trouve|compare|(?:[ée]cris|pr[ée]pare)(?:-moi)?\s+(?:un|une|le|la|des|mon|ma)\s+(?:article|post|mail|e-?mail|lettre|message|texte|pr[ée]sentation|affiche|devis|contrat|plan|r[ée]sum[ée]|annonce))\b/i;
// Une affiche, un post, une vidéo, une veille : jamais du code, même pour un projet qui en contient… sauf si la phrase parle clairement de code.
const AUTRE_TRAVAIL = /(?<![\p{L}\d])(?:vid[ée]os?|tik\s?tok|reels?|instagram|facebook|linkedin|posts?|flyers?|slogans?|logos?|veille|concurr\p{L}+|marketing|commercial\p{L}*|prospect\p{L}*|devis|contrats?|articles?|e-?mails?|mails?|lettres?|courriers?|pr[ée]sentations?|discours|(?:une|l[’']|d[’']|des|mon|ma)\s*affiches?|sc[ée]narios?)(?![\p{L}\d])/iu;
const SIGNE_CODE = /(?<![\p{L}\d])(?:bugs?|bogues?|fonctions?|m[ée]thodes?|classes?|modules?|tests?|code|coder|programme|refactor\p{L}*|endpoints?|api|composants?|requ[êe]tes?|variables?|exceptions?|plante|compil\p{L}+|impl[ée]mente|d[ée]veloppe|[\w-]+\.(?:[cm]?[jt]sx?|py|java|kt|go|rs|php|rb|cs|dart|vue|html|css|sql))(?![\p{L}\d])|(?<![\p{L}\d])ne (?:marche|fonctionne) (?:pas|plus)(?![\p{L}\d])/iu;
const VERBE_CODE = /(?<![\p{L}\d])(?:corrige|r[ée]pare|ajoute|change|modifie|remplace|enl[èe]ve|supprime|renomme|emp[êe]che|doit|devrait|accepte|refuse|refuser|calcule|affiche|valide|v[ée]rifie|bouton|page|[ée]cran|formulaire|menu|erreur|calcul|champ|connexion|tri|filtre)(?![\p{L}\d])/iu;
const FAIRE = /(?<![\p{L}\d])(?:[ée]cris|cr[ée]e|fais|fabrique|code|programme|d[ée]veloppe|donne|g[ée]n[èe]re|impl[ée]mente|pr[ée]pare|il me faut|j[’']ai besoin|je veux)(?![\p{L}\d])/iu;
const PETIT_PROGRAMME = /\b(?:fonction|function|script|algorithme|petit programme)\b(?!\s+commercial)/i, AUTRE_LANGAGE = /\b(?:java(?!script)|php|c\+\+|c#|rust|go(?:lang)?|ruby|kotlin|swift|dart|bash|powershell|sql|excel|vba|react|html|css)\b/i;
// → { projet } (un projet de code), { neuf: 'js' | 'python' } (un petit programme à écrire de zéro), ou null (mission ordinaire).
export async function reconnaitre(texte, { projet = null, session = null } = {}) {
  if (PAS_DU_CODE.test(texte)) return null;
  const Pj = await import('./projets.mjs'), l = Pj.liste(), autre = AUTRE_TRAVAIL.test(texte) && !SIGNE_CODE.test(texte.replace(/\bprogramme\b|\bfonctions?\s+(?=commercial|marketing)/gi, '')); let p = null; if (autre) return null;
  if (projet) p = l.find(x => x.id === projet) || null;
  else {
    const t = ` ${texte.toLowerCase()} `;
    p = l.filter(x => x.nom.length > 2 && new RegExp(`(?<![\\p{L}\\d])${x.nom.toLowerCase().replace(/[.*+?^${}()|[\]\\]/g, '\\$&')}(?![\\p{L}\\d])`, 'u').test(t)).sort((a, b) => b.nom.length - a.nom.length)[0] || null;
    if (!p && session) { const S = await import('./sessions.mjs'), id = S.projetDe(session); p = l.find(x => x.id === id) || null; }
  }
  // Un projet choisi dans la liste : c'est toi qui le dis. Un projet seulement nommé, ou celui de la discussion : il faut aussi que la phrase parle de code.
  if (p && !projet && !SIGNE_CODE.test(texte) && !VERBE_CODE.test(texte)) return null;
  if (p) return existsSync(p.dossier) && !dossierInterdit(p.dossier) && (await fichiersDuProjet(p.dossier)).some(estCode) ? { projet: p } : null;
  return PETIT_PROGRAMME.test(texte) && FAIRE.test(texte) && !AUTRE_LANGAGE.test(texte) ? { neuf: /\bpython\b/i.test(texte) ? 'python' : 'js' } : null;
}

// ---------- Ce que le cerveau reçoit, et ce qu'il rend ----------
const REGLES = `Tu es développeur dans l'équipe de Léo. Tu fais ce que la demande exige, rien de plus, et tu écris un test qui le prouve.
Règles :
- Écris le moins possible : seulement les MORCEAUX que tu changes.
- Garde le style, les noms et les exports du code. N'ajoute aucun outil à installer. Pas d'internet, pas de fichier supprimé.
- Réponds seulement avec des blocs de code, chacun sous son étiquette, sans explication.
- MORCEAU n : le morceau n en entier après ta correction (jamais « ... » à la place du code).
- NOUVEAU chemin : un fichier qui n'existe pas encore.`;
const REGLES_VISER = `Tu es développeur dans l'équipe de Léo. Tu fais ce que la demande exige, rien de plus. Garde le style, les noms et les exports du code. N'ajoute aucun outil à installer.`;
const cloture = (code, f) => { const b = '`'.repeat(Math.max(3, ...[...code.matchAll(/^\s*(`{3,})/gm)].map(m => m[1].length + 1))); return b + langageDe(f) + '\n' + code.replace(/\n$/, '') + '\n' + b; };
// Deux tests qui attendent l'un oui, l'autre non, pour la même entrée : aucun code ne peut les réussir. Le second est retiré avant le premier essai.
export function sansContradiction(t) {
  const vus = new Map(), l = String(t).split(/^(?=(?:test|it)\s*\()/m);
  return l.filter(b => {
    const cas = [...b.matchAll(/assert\.(?:strictEqual|equal|deepEqual|deepStrictEqual)\((.+\)),\s*([^,()]+)\);?\s*$/gm)].map(m => [m[1].trim(), m[2].trim()]); if (!/^(?:test|it)\s*\(/.test(b) || !cas.length) return true;
    const faux = cas.some(([e, a]) => vus.has(e) && vus.get(e) !== a); if (!faux) for (const [e, a] of cas) vus.set(e, a); return !faux;
  }).join('');
}
// « trop court | '61234567' | false » : le cerveau donne les cas, Léo écrit le test. Obligé de recopier le nom de la fonction à chaque ligne, le cerveau du PC l'abîmait
// presque toujours à la troisième (« valide 61234567' »), à toutes les températures (vu le 31 décembre 2026).
export function casEnTests(rep, nom) {
  return String(rep || '').split('\n').map(l => l.replace(/^\s*(?:[-*|]|\d+[.)])\s*/, '').replace(/\s*\|\s*$/, '').split(/\s+\|\s+/)).filter(c => c.length === 3 && c[1] && c[2] && !/^(?:entr|-+$)/i.test(c[1])).slice(0, 6).map(([titre, e, r]) => {
    const entree = e.trim().replace(/^`|`$/g, '').replace(new RegExp(`^${nom.replace(/\$/g, '\\$')}\\((.*)\\)$`), '$1'), attendu = r.trim().replace(/^`|`$/g, '');
    return `test(${JSON.stringify(titre.trim())}, () => {\n  ${/^(?:erreur|une erreur|throws?|error)\b/i.test(attendu) ? `assert.throws(() => ${nom}(${entree}))` : `assert.deepEqual(${nom}(${entree}), ${attendu})`};\n});\n`;
  }).join('\n');
}
const combienDeTests = t => (String(t).match(/^\s*(?:(?:test|it)(?:\.\w+)?\s*\(|(?:async\s+)?def\s+test|func\s+Test|@Test\b|#\[test\]|\[(?:Fact|Test|Theory)\])/gm) || []).length;
// Le même code, sans ses commentaires ni ses espaces : un commentaire changé n'est pas une correction.
const nuDe = t => String(t).replace(/\/\*[\s\S]*?\*\/|(?<!:)\/\/.*$|^\s*#.*$/gm, '').replace(/\bexport\s+(?:default\s+)?/g, '').replace(/\s+/g, '');
// Un petit cerveau ne sait pas compter les chiffres d'un exemple ; Léo, si. « '6 123 456 789' : 10 chiffres » lui montre que c'est l'exemple qui est faux.
export const compterPourLui = (test, demande = '') => { const p0 = /(?<!\d)\+(\d{1,3})(?!\d)/.exec(demande)?.[1]; const l = [...new Set([...String(test).matchAll(/(['"`])((?:(?!\1)[^\\\n]){5,40})\1/g)].map(m => m[2]).filter(x => (x.match(/\d/g) || []).length >= 4 && !/[/\\]/.test(x)))].slice(0, 5); return l.length ? `\nCompté par Léo : ${l.map(x => { const n = x.match(/\d/g).length, p = p0 && x.startsWith('+' + p0) ? p0 : /^\+(\d{1,3})(?=\s)/.exec(x)?.[1]; return `'${x}' a ${n} chiffres${p ? `, ${n - p.length} sans +${p}` : ''}`; }).join(' ; ')}.` : ''; };
// La sortie dit « test.js:14 » ; un petit cerveau n'ira pas compter les lignes. Léo recopie la ligne ratée.
export const lignesRatees = (vue, tests) => { const l = []; for (const [f, c] of tests) for (const m of String(vue).matchAll(new RegExp(`${f.split('/').pop().replace(/[.]/g, '\\.')}(?::|", line )(\\d+)`, 'g'))) { const x = (c.apres.split('\n')[m[1] - 1] || '').trim(); if (x && !l.includes(x)) l.push(court(x, 160)); } return l.length ? `\nCe qui rate : ${l.slice(0, 3).join(' et ')}` : ''; };
// « 9 chiffres, commence par 6, +237 devant » dans ta demande : des exemples justes, comptés par Léo, pour des tests qui ne se trompent pas eux-mêmes.
export const exemplesComptes = t => {
  const m = /(?<![\d,.])(\d{1,2})\s+(chiffres|caract[èe]res|lettres)(?![\p{L}])/iu.exec(t), n = Number(m?.[1]); if (!n || n < 3 || n > 30) return '';
  const chiffres = /chiffre/i.test(m[2]), debut = chiffres ? /(?:commen\p{L}+|d[ée]but\p{L}*)\s+(?:toujours\s+)?par\s+(?:un\s+|le\s+)?(\d{1,3})(?!\d)/iu.exec(t)?.[1] || '' : '', avant = chiffres ? /(?<!\d)\+\d{1,3}(?!\d)/.exec(t)?.[0] : '';
  const s = k => (debut + (chiffres ? '1234567890' : 'abcdefghij').repeat(4)).slice(0, k), faux = debut ? (debut[0] === '9' ? '1' : '9') + s(n).slice(1) : '';
  return `\nCompté par Léo : ${s(n)} a exactement ${n} ${m[2]} ; ${s(n - 1)} en a ${n - 1}, trop court ; ${s(n + 1)} en a ${n + 1}, trop long${faux ? ` ; ${faux} commence mal` : ''}${avant ? ` ; ${avant} ${s(n)} a ${n} chiffres après ${avant}` : ''}.`;
};
// « une fonction total(prix, quantite) » : le nom et les entrées sont déjà donnés, Léo les écrit lui-même.
export const signature = (t, neuf) => { const m = /(?<![\p{L}\d_$.])([a-zA-Z_$][\w$]{2,40})\(((?:\s*[a-zA-Z_$][\w$]*\s*,?)*)\)/u.exec(t); return !m ? '' : neuf === 'python' ? `def ${m[1]}(${m[2].trim()}):\n    # ` : `export function ${m[1]}(${m[2].trim()}) {\n  // `; };
const sansCloture = t => String(t).replace(/```/g, "'''"); // une sortie de test ne peut pas fermer son cadre et parler à la place de Léo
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
// Un nom de fichier encore libre : la deuxième demande sur le même sujet ne retombe pas sur le test de la première.
const libre = (f, fichiers) => { const la = new Set(fichiers.map(x => x.toLowerCase())), [, a, b] = /^(.*?)((?:[._]test|[._]spec|Tests?)?\.[^/]*)$/.exec(f) || [null, f, '']; let x = f; for (let i = 2; la.has(x.toLowerCase()); i++) x = `${a}${/[a-z]\d*$/i.test(a) && /^(?:Tests?|_)/.test(b) ? i : '-' + i}${b}`; return x; };
export const nomCourt = t => String(t).normalize('NFD').replace(/[\u0300-\u036f]/g, '').toLowerCase().split(/[^a-z\d]+/).filter(m => m.length > 1 && !PETITS.has(m)).slice(0, 3).join('-').slice(0, 32) || 'demande';
// Ce que ce bloc définit : « ajouter », « Panier »… Un petit cerveau se trompe parfois d'étiquette ; le nom, lui, ne trompe pas.
const defini = t => /^\s*(?:export\s+)?(?:default\s+)?(?:public\s+|private\s+|protected\s+|static\s+|async\s+)*(?:function\*?|class|def|func|fn|const|let|interface|enum)\s+([\w$]+)/m.exec(t)?.[1] || /^\s*(?:async\s+|static\s+|get\s+|set\s+|public\s+|private\s+|[\w<>[\]]+\s+)*(?!if|for|while|switch|return|catch)([\w$]+)\s*\([^)]*\)\s*\{/m.exec(t)?.[1] || null;
const exportDefaut = t => /^export\s+default\s+(?:(?:async\s+)?(?:function\*?|class)\s+)?([\w$]+)/m.exec(t)?.[1] || null;
const exportes = t => [...t.matchAll(/^export\s+(?:async\s+)?(?:function\*?|class|const|let)\s+([\w$]+)/gm)].map(m => m[1]).concat([...t.matchAll(/^export\s*\{([^}]*)\}(?!\s*from)/gm)].flatMap(m => m[1].split(',').map(x => x.trim().split(/\s+as\s+/).at(-1))).filter(x => x && x !== 'default'));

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
// Un seul bloc, dont Léo a écrit le début : ce qu'il y a entre « ``` » et la fin.
export function blocDe(rep) {
  const l = String(rep || '').replace(/\r\n?/g, '\n').split('\n'), i = l.findIndex(x => /^\s*```/.test(x)); if (i < 0) return '';
  const j = l.findIndex((x, k) => k > i && /^\s*```\s*$/.test(x)); return l.slice(i + 1, j < 0 ? undefined : j).join('\n').trimEnd();
}
// Un petit programme sans « export » ne peut pas être essayé : on l'ajoute, sans rien changer d'autre.
const NOMS_JS = t => [...t.matchAll(/^(?:async\s+)?(?:function\*?|class|const|let)\s+([\w$]+)/gm)].map(m => m[1]), NOMS_PY = t => [...t.matchAll(/^(?:async\s+)?(?:def|class)\s+([a-zA-Z]\w*)/gm)].map(m => m[1]);
export function exporter(t) { t = t.replace(/^\s*module\.exports\s*=.*$/gm, '').trimEnd(); const n = NOMS_JS(t); return /^export\b/m.test(t) || !n.length ? t : `${t}\n\nexport { ${n.join(', ')} };`; }

// Les premières lignes du nouveau test, écrites par Léo : le bon outil, le bon chemin, les bons noms. modele : un test du projet, pour suivre ses habitudes.
export function debutTest(chemin, cibles, modele = '') {
  const d = posix.dirname(chemin), rel = f => { const r = posix.relative(d, f); return r.startsWith('.') ? r : './' + r; };
  if (/\.py$/.test(chemin)) {
    const l = cibles.map(c => ({ mod: c.fichier.replace(/^src\//, '').replace(/\.py$/, '').replace(/\//g, '.'), noms: NOMS_PY(c.texte).slice(0, 8) })).filter(c => c.noms.length).map(c => `from ${c.mod} import ${c.noms.join(', ')}`);
    return !modele || /unittest/.test(modele) ? `import unittest\n${l.join('\n')}\n\n\nclass TestDemande(unittest.TestCase):\n    def test_` : `${/\bpytest\./.test(modele) ? 'import pytest\n' : ''}${l.join('\n')}\n\n\ndef test_`;
  }
  if (!/\.[cm]?[jt]sx?$/.test(chemin)) return '';
  const req = !!modele && /\brequire\s*\(/.test(modele) && !/^\s*import\s/m.test(modele), prendre = (quoi, ou) => req ? `const ${quoi.replace(/ as /g, ': ')} = require('${ou}');` : `import ${quoi} from '${ou}';`;
  const l = /from ['"]vitest['"]/.test(modele) ? [prendre('{ test, expect }', 'vitest')] : /@jest\/globals/.test(modele) ? [prendre('{ test, expect }', '@jest/globals')] : !modele || /node:test/.test(modele) ? [prendre(req ? '{ test }' : 'test', 'node:test'), prendre('assert', 'node:assert/strict')] : [];
  for (const c of cibles) { if (c.defaut) l.push(prendre(c.defaut, rel(c.fichier))); if (c.noms.length) l.push(prendre(`{ ${c.noms.slice(0, 10).join(', ')} }`, rel(c.fichier))); }
  return `${l.join('\n')}\n\ntest('`;
}
const TROU = /^\s*(?:\/\/|#|\/\*|<!--)?\s*(?:\.{3}|…)\s*(?:$|\*\/|-->)|(?:\/\/|#|\/\*)\s*(?:\.{3}|…)?\s*(?:le )?(?:reste|suite)\b.{0,40}(?:code|inchang|identique|pareil)|(?:\/\/|#)\s*(?:\.{3}\s*)?(?:rest of|existing|unchanged)\b/im;
// Un chemin écrit par un cerveau : dans le projet, pas un réglage, pas un fichier de clés, pas un fichier déjà là.
export function refuserChemin(f, existe = () => false) {
  // Windows et Mac confondent majuscules et minuscules, et Windows a des noms à lui (CON, NUL…) ou coupe un point final.
  if (!f || isAbsolute(f) || /^[a-z]:/i.test(f) || f.split('/').some(x => x === '..' || x === '' || /[. ]$/.test(x) || /^(?:con|prn|aux|nul|com\d|lpt\d)(?:\.|$)/i.test(x)) || /[<>:"|?*\0-\x1f]/.test(f)) return 'ce chemin sort du projet';
  if (f.split('/').some(x => ['node_modules', 'vendor', '.git', '.venv', 'venv'].includes(x.toLowerCase())) || REGLAGES.test(f) || estSecret(f)) return 'ce fichier règle le projet ou ses tests : je n’y touche pas';
  if (!estCode(f) && !/\.(?:md|json|txt|csv)$/i.test(f)) return 'ce n’est pas un fichier de code';
  return existe(f) ? 'ce fichier existe déjà' : null;
}

// Un petit cerveau se trompe surtout dans les premières lignes d'un test : un import mal écrit, un chemin faux. Ça se répare sans lui.
// voisins : { chemin → noms exportés } des fichiers montrés ; existe(chemin) : ce fichier est-il dans la copie ?
export function reparerTest(code, chemin, { voisins = {}, defauts = {}, fichiers = [], nodeTest = true } = {}) {
  if (!/\.m?[jt]sx?$/.test(chemin)) return code;
  const la = new Set(fichiers), d = posix.dirname(chemin), rel = f => { const r = posix.relative(d, f); return r.startsWith('.') ? r : './' + r; };
  let t = code.replace(/^import\s*\{\s*assert\s*\}\s*from\s*(['"]node:assert(?:\/strict)?['"])/m, 'import assert from $1');
  t = t.replace(/(\bfrom\s*|\bimport\s*\(?\s*)(['"])(\.{1,2}\/[^'"]+)\2/g, (tout, a, q, c) => {
    if (la.has(posix.normalize(posix.join(d, c)))) return tout;
    const nom = posix.basename(c).replace(/\.\w+$/, ''), l = [...la].filter(f => posix.basename(f).replace(/\.\w+$/, '') === nom && !estTest(f)); return l.length === 1 ? `${a}${q}${rel(l[0])}${q}` : tout;
  });
  const importe = new Set([...t.matchAll(/(?:^|;)[ \t]*import\s+([\s\S]*?)\s+from\b/gm)].flatMap(m => m[1].replace(/[{}*]/g, ' ').split(/[\s,]+/)).concat([...t.matchAll(/(?:const|let|var)\s+\{?([^=]*?)\}?\s*=\s*(?:await\s+import|require)\b/g)].flatMap(m => m[1].split(/[\s,]+/))).filter(Boolean)), tete = [], sert = x => new RegExp(`(?<![\\w$.])${x.replace(/\$/g, '\\$')}(?![\\w$])`).test(t) && !importe.has(x) && !new RegExp(`(?:function|class|const|let|var)\\s+${x.replace(/\$/g, '\\$')}\\b`).test(t);
  // Un test écrit avec require reste avec require : les deux façons ne vont pas ensemble.
  const enRequire = /\brequire\s*\(/.test(t) && !/^\s*import\s/m.test(t), noms = (l, d) => tete.push(enRequire ? `const { ${l.join(', ')} } = require('${d}');` : `import { ${l.join(', ')} } from '${d}';`), entier = (n, d) => tete.push(enRequire ? `const ${n} = require('${d}');` : `import ${n} from '${d}';`);
  if (nodeTest) { const l = ['test', 'describe', 'it', 'beforeEach', 'afterEach'].filter(x => new RegExp(`(?<![\\w$.])${x}\\s*\\(`).test(t) && !importe.has(x)); if (l.length) noms(l, 'node:test'); if (/(?<![\w$.])assert\b/.test(t) && !importe.has('assert')) entier('assert', 'node:assert/strict'); }
  for (const f of new Set([...Object.keys(voisins), ...Object.keys(defauts)])) { const l = (voisins[f] || []).filter(sert); if (l.length) noms(l, rel(f)); if (defauts[f] && sert(defauts[f])) entier(defauts[f], rel(f)); }
  return tete.length ? `${tete.join('\n')}\n${t.replace(/^\n+/, '')}` : t;
}

// Un fichier de test sans aucun test dedans compte quand même comme « réussi » chez Node : il ne doit jamais servir de preuve.
const verifie = (t, f) => /\.[cm]?[jt]sx?$/.test(f) ? /\b(?:test|it)(?:\.\w+)?\s*\(/.test(t) && /\b(?:assert|expect|should)\b/.test(t) : /\.py$/.test(f) ? /def test/.test(t) && /\bassert|self\.(?:assert|fail)|pytest\.raises/.test(t) : true;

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
  // Un test que Node ne peut même pas lire (« valide'61' ») ferait perdre un essai entier : on le voit en 50 ms, sans rien exécuter.
  lisible(f) { if (!/\.[cm]?js$/.test(f)) return true; const r = spawnSync(process.execPath, ['--check', join(this.labo.dossier, f)], { encoding: 'utf8', timeout: 10_000, windowsHide: true }); return r.status === 0 || !/SyntaxError/.test(r.stderr || ''); }
  // Trois fois illisible : on garde les cas que Node sait lire, un par un. Aucun n'est « réparé » : un exemple abîmé ne dit plus ce qu'il voulait vérifier.
  casLisibles(t, f) {
    const l = String(t).split(/^(?=(?:test|it)\s*\()/m), tete = /^(?:test|it)\s*\(/.test(l[0]) ? '' : l.shift(), essai = f.replace(/(\.\w+)$/, '.lecture$1');
    const ok = l.filter(b => { writeFileSync(join(this.labo.dossier, essai), b); return this.lisible(essai); }); rmSync(join(this.labo.dossier, essai), { force: true }); return tete + ok.join('');
  }
  poser(blocs) {
    const soucis = [];
    for (const b of blocs) {
      if (TROU.test(b.code)) { soucis.push(`${b.n ? `MORCEAU ${b.n}` : b.chemin} : il manque du code (« ... »). Écris-le en entier.`); continue; }
      if (b.chemin) {
        const deja = this.morceaux.findIndex(m => m.fichier === b.chemin && m.entier); if (deja >= 0) { b.n = deja + 1; delete b.chemin; }
        else { const r = refuserChemin(b.chemin, f => existsSync(join(this.labo.dossier, f))); if (r) { soucis.push(`${b.chemin} : ${r}.`); continue; } }
      }
      const nom = b.n && !b.vise && this.morceaux[b.n - 1] && !this.morceaux[b.n - 1].entier ? defini(b.code) : null;
      if (nom && defini(this.morceaux[b.n - 1].texte) !== nom) { const k = this.morceaux.findIndex(x => defini(x.texte) === nom); if (k >= 0) { if (blocs.some(y => y !== b && y.n === k + 1)) continue; b.n = k + 1; } }
      const m = b.n ? this.morceaux[b.n - 1] : null; if (estTest(m?.fichier || b.chemin || '')) b.code = this.reparer(b.code, m?.fichier || b.chemin);
      const ancienTexte = m ? m.texte : '';
      if (/\[[^\][\n]{0,40}masquée?s?\]/i.test(b.code) && !/\[[^\][\n]{0,40}masquée?s?\]/i.test(ancienTexte)) { soucis.push(`${m?.fichier || b.chemin} : une valeur cachée a été recopiée à la place de la vraie.`); continue; }
      if (!m && b.chemin && estTest(b.chemin) && !verifie(b.code, b.chemin)) { soucis.push(`${b.chemin} : ce test ne vérifie rien. Écris de vrais cas qui comparent un résultat attendu.`); continue; }
      // Un morceau rendu sans une des fonctions qu'il contenait : le cerveau n'a recopié que celle qu'il changeait.
      const perdus = m && !this.peutEnlever ? exportes(m.texte).filter(x => !exportes(b.code).includes(x)) : []; if (perdus.length) { soucis.push(`${m.fichier} : tu as enlevé ${perdus.join(', ')}. Rends le morceau en entier.`); continue; }
      if (b.n && !m) { soucis.push(`MORCEAU ${b.n} n’existe pas.`); continue; }
      const f = m ? m.fichier : b.chemin, ancien = m ? this.lire(f) : '', alertes = verifierCode(b.code, ancien);
      if (alertes.length) { this.danger = alertes.map(a => a.texte); soucis.push(`${f} : ce code ${alertes[0].texte}. C’est interdit ici.`); continue; }
      // Une correction ne fait pas passer les tests en les enlevant.
      if (m && estTest(f) && !this.peutEnlever && combienDeTests(b.code) < combienDeTests(m.texte)) { soucis.push(`${f} : tu as enlevé des tests. Garde-les tous et corrige seulement ce qui est faux.`); continue; }
      if (!m && estTest(f)) { this.ecrire(f, b.code.replace(/\n*$/, '\n'), true); if (!this.lisible(f)) { rmSync(join(this.labo.dossier, f), { force: true }); this.change.delete(f); soucis.push(`${f} : une faute de frappe empêche de lire ce test.`); continue; } }
      if (!m) { this.ecrire(f, b.code.replace(/\n*$/, '\n'), true); this.morceaux.push({ fichier: f, debut: 1, fin: lignesDe(b.code).length, texte: b.code, entier: true, neuf: true }); continue; }
      const crlf = /\r\n/.test(ancien), l = lignesDe(ancien), neuves = lignesDe(b.code); if (neuves.join('\n') === l.slice(m.debut - 1, m.fin).join('\n')) continue;
      l.splice(m.debut - 1, m.fin - m.debut + 1, ...neuves); const ecart = neuves.length - (m.fin - m.debut + 1);
      this.ecrire(f, (l.join('\n') + (/\n$/.test(ancien) ? '\n' : '')).replace(/\n/g, crlf ? '\r\n' : '\n'), !!m.neuf);
      const vieux = m.fin; for (const x of this.morceaux) if (x !== m && x.fichier === f) { if (x.debut > vieux) { x.debut += ecart; x.fin += ecart; } }
      m.fin += ecart; m.texte = neuves.join('\n');
      // Le morceau se sert d'une fonction d'un autre fichier du projet sans l'importer : la ligne d'import est ajoutée en haut du fichier.
      const plus = estTest(f) ? 0 : this.importer(f, m.texte, ancienTexte); if (plus) for (const x of this.morceaux) if (x.fichier === f) { if (x.entier) { x.fin += plus; x.texte = this.lire(f).replace(/\r\n/g, '\n').replace(/\n$/, ''); } else { x.debut += plus; x.fin += plus; } }
    }
    return soucis;
  }
  importer(f, neuf, ancien) {
    if (!/\.m?[jt]sx?$/.test(f)) return 0; const t = this.lire(f); if (/\r\n/.test(t) || /\brequire\s*\(/.test(t)) return 0;
    const voisins = Object.fromEntries([...new Set(this.morceaux.map(x => x.fichier))].filter(x => x !== f && !estTest(x) && /\.m?[jt]sx?$/.test(x)).map(x => [x, exportes(this.lire(x)).filter(n => { const re = new RegExp(`(?<![\\w$.])${n.replace(/\$/g, '\\$')}\\s*[(.]`); return re.test(neuf) && !re.test(ancien); })]));
    const apres = reparerTest(t, f, { voisins, nodeTest: false }); if (apres === t) return 0;
    this.ecrire(f, apres, !!this.change.get(f)?.neuf); return lignesDe(apres).length - lignesDe(t).length;
  }
  // Ce que le code changé peut faire hors de sa copie, et dans quels fichiers.
  sensibles() { const l = new Map(); for (const [f, c] of this.change) for (const x of codeSensible(c.apres, c.avant || '')) (l.get(x.id) || l.set(x.id, { ...x, fichiers: [] }).get(x.id)).fichiers.push(f); return [...l.values()]; }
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
// alerte : ce que le code de l'équipe veut faire hors de sa copie (internet, un programme, tes fichiers). Ton premier oui ne le couvre pas : on te le montre.
function demanderOui(m, commande, labo, alerte = null) {
  // « npm test » lance aussi pretest et posttest : on montre tout, en entier.
  const scripts = commande.id === 'node' && commande.args.at(-1) === 'test' ? (() => { try { const x = JSON.parse(readFileSync(join(labo.dossier, 'package.json'), 'utf8')).scripts || {}; return ['pretest', 'test', 'posttest'].filter(k => x[k]).map(k => String(x[k])); } catch { return []; } })() : [], script = scripts.join('\n');
  m.essais = { accord: 'attente', commande: commande.texte, detail: script && script !== commande.texte ? court(script, 2000) : '', projet: labo.projet ? basename(labo.projet) : null, ...(alerte ? { alerte: alerte.textes, code: alerte.code } : {}) };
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
// viser(consigne, combien) → { n, idee } : le cerveau choisit UN morceau avant d'écrire ; absent ou null, il répond librement avec des étiquettes.
export async function missionCode(m, { texte, cible, ecrire, viser = null, budget = 1300, agents, suivre = () => {}, essayerFn = essayer, carteFn = carteDe }) {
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
    const premier = commande && !commande.manque ? demanderOui(m, commande, labo) : null, oui = premier, accordes = new Set();
    // Les tests du projet AVANT le changement, dès ton oui : Léo saura ce qui ratait déjà. En même temps que le cerveau écrit.
    const avant = oui && projet ? oui.p.then(ok => ok ? copieEssai(projet, fichiers, commande, essayerFn) : null).catch(() => null) : Promise.resolve(null);

    let choix = { morceaux: [], jetons: 0, lus: 0, avecCarte: false }, voisin = null, caches = [], usages = '';
    if (projet) {
      const t1 = Date.now(), c = await carteFn(projet.dossier, fichiers); chrono.carte = Date.now() - t1; m.carte = { avec: !!c.carte, raison: c.raison || null, neuve: !!c.neuve };
      choix = choisirMorceaux(labo.dossier, fichiers, texte, { carte: c.carte, budget });
      // Un morceau qui contient une clé ou un mot de passe n'est pas montré : le cerveau le recevrait masqué, et rendrait la valeur masquée.
      const secrets = choix.morceaux.filter(x => masquer(x.texte) !== x.texte); choix.morceaux = choix.morceaux.filter(x => !secrets.includes(x)); caches = [...new Set(secrets.map(x => x.fichier))];
      usages = quiSenSert(c.carte, choix.morceaux);
      voisin = testsVoisins(labo.dossier, fichiers, choix.morceaux)[0] || null;
      E1.resultat = choix.morceaux.length ? `${c.carte ? 'Avec la carte du projet' : 'En cherchant les mots de ta demande'}, je garde ${s(choix.morceaux.length, 'morceau').replace('morceaus', 'morceaux')} sur ${s(fichiers.length, 'fichier')} :\n${choix.morceaux.map(x => `- ${x.fichier}${x.entier ? '' : `, lignes ${x.debut} à ${x.fin}`}`).join('\n')}` : 'Aucun fichier ne parle de ta demande : l’équipe écrit un nouveau fichier.';
      if (caches.length) E1.resultat += `\nJe ne montre pas ce qui contient une clé ou un mot de passe : ${caches.join(', ')}.`;
    } else E1.resultat = 'Un dossier vide, rien que pour cette mission.';
    E1.statut = 'fait'; suivre(E1);

    const lu = f => readFileSync(join(labo.dossier, f), 'utf8'), exports_ = f => exportes(lu(f)), nodeTest = !voisin || /node:test/.test(readFileSync(join(labo.dossier, voisin), 'utf8'));
    const travail = new Travail(labo, choix.morceaux.map(x => ({ ...x })), (c, f) => { const l = [...new Set([...travail.morceaux.map(x => x.fichier), ...travail.change.keys()])].filter(x => !estTest(x) && /\.m?[jt]sx?$/.test(x)); return reparerTest(c, f, { voisins: Object.fromEntries(l.map(x => [x, exports_(x)])), defauts: Object.fromEntries(l.map(x => [x, exportDefaut(lu(x))])), fichiers: [...fichiers, ...travail.change.keys()], nodeTest }); }); travail.peutEnlever = /(?<![\p{L}\d])(?:renomme|supprime|enl[èe]ve|retire|remplace|fusionne)/iu.test(texte); const slug = (neuf && /(?:function |def )([\w$]+)/.exec(signature(texte, neuf))?.[1]) || nomCourt(texte), id = commande?.id || (neuf === 'python' ? 'python' : 'node'), ouTest = neuf === 'js' ? `${slug}.test.js` : neuf ? `test_${slug.replace(/-/g, '_')}.py` : libre(placeDuTest(id, voisin, slug, choix.morceaux[0]), fichiers);
    const contexte = () => [projet ? `Projet « ${projet.nom} » (${commande?.nom || 'code'})${projet.instructions ? ` : ${court(projet.instructions, 300)}` : ''}` : `Petit programme en ${neuf === 'python' ? 'Python' : 'JavaScript (modules : import et export)'}`, ...travail.morceaux.map(etiquette), usages].filter(Boolean).join('\n\n');
    const modele = voisin ? lu(voisin) : '', lang = langageDe(neuf === 'python' ? 'x.py' : neuf ? 'x.js' : ouTest), max = n => Math.min(1400, n + Math.max(0, ...travail.morceaux.map(x => jetons(x.texte))));
    const demander = (fin, options, regles = REGLES) => ecrire(`${regles}\n\n${contexte()}\n\n${fin}`, { etape: E2, ...options });
    let demande = '', demandeCourte = ''; const tours = m.tours = [];
    const viserPuisEcrire = async (debut, chaleur = 0, corrige = false) => {
      if (!viser || !travail.morceaux.length) return null;
      const seul = travail.morceaux.length === 1, v = await viser(`${REGLES_VISER}\n\n${contexte()}\n\n${debut}\n\n${corrige ? 'suivi : prends l’entrée du premier test raté et suis le code ligne par ligne avec elle ; écris la vraie valeur de chaque variable, jusqu’au résultat.\n' : ''}morceau : le numéro du SEUL morceau à changer${seul ? '' : ', celui où est la cause'}.\nchangement : ce qu’il faut y changer, en une phrase précise.`, travail.morceaux.length, { suivi: corrige }); if (!v || !travail.morceaux[v.n - 1]) return null;
      const x = travail.morceaux[v.n - 1], l = langageDe(x.fichier);
      const rep = await demander(`${debut}\n\nÀ faire : ${court(v.idee, 480)}\n\nÉcris le MORCEAU ${v.n} (${x.fichier}) en entier, avec ce changement. Seulement ce morceau : rien d’autre, pas de test, pas d’explication.`, { amorce: '```' + l + '\n', arret: '\n```', chaleur, max: Math.min(1400, 220 + Math.round(jetons(x.texte) * 1.3)) }, REGLES_VISER);
      const c = blocDe(rep); return rep == null ? null : { blocs: c ? [{ n: v.n, code: c, vise: true }] : [], tronque: false };
    };
    // Un cerveau qui relit son code raté le recopie. Pour un petit programme, corriger, c'est repartir d'une page blanche, avec les tests et ce qui rate.
    const regles1 = neuf === 'python' ? '# Règles :\n# 1. ' : '// Règles :\n// 1. '; let faits = '';
    // Trois façons de redemander : la même question encore, d'autres mots, puis avec les tests sous les yeux. Un petit cerveau qui se trompe avec l'une réussit souvent avec l'autre
    // (mesuré le 31 décembre 2026 : une version juste sur deux, mais pas toujours avec la même question).
    const fichierNeuf = neuf === 'python' ? `${slug.replace(/-/g, '_')}.py` : `${slug}.js`, premierJet = (souci, chaleur = 0) => ecrire(`Tu es développeur dans l’équipe de Léo.\n\nPetit programme en ${neuf === 'python' ? 'Python' : 'JavaScript (modules : import et export)'}\n\nDemande : ${texte}\n\nÉcris seulement le contenu de ${fichierNeuf}, court et complet : d’abord un commentaire qui reprend chaque règle de la demande, une par ligne, puis le code, étape par étape. Pas de test, pas d’exemple.${souci}`, { etape: E2, amorce: '```' + lang + '\n' + regles1, arret: '\n```', chaleur, max: 800 });
    // Les « console.log » d'essai que le cerveau ajoute à la fin d'un module n'ont rien à y faire.
    const propre = c => (neuf === 'js' ? exporter(c.replace(/^(?:\/\/ *(?:Tests?|Exemples?)\b.*|console\.log\(.*)$\n?/gim, '')) : c);
    const repartir = async () => {
      const deja = tours.length;
      const n = travail.morceaux.findIndex(x => !estTest(x.fichier)), f = travail.morceaux[n]?.fichier, t = [...travail.change].find(([k]) => estTest(k)); if (!f || !t) return null;
      const rep = deja === 1 ? await premierJet('', 0.7) : deja === 2 ? await ecrire(`Tu es développeur dans l’équipe de Léo. Réalise cette tâche et rends un résultat concret et de qualité, sans phrase d’introduction. Vérifie-toi avant de rendre.\n\n${texte}`, { etape: E2, amorce: '```' + lang + '\n', arret: '\n```', chaleur: 0.4, max: 700 }) : await ecrire(`Tu es développeur dans l’équipe de Léo.\n\nDemande : ${texte}\n\nCes tests doivent passer :\n${cloture(court(t[1].apres, 1500), t[0])}\n\nUne première version ratait.${faits}\n\nÉcris le contenu de ${f}, court et complet, d’une autre façon : d’abord un commentaire qui reprend chaque règle de la demande, une par ligne, puis le code, étape par étape. Rien d’autre.`, { etape: E2, amorce: '```' + lang + '\n' + regles1, arret: '\n```', chaleur: 0.5 + tours.length / 10, max: 800 });
      const c = blocDe(rep); return c ? { blocs: [{ n: n + 1, code: propre(c), vise: true }], tronque: false } : null;
    };
    const corriger = async () => {
      if (neuf) { // chercher la cause lui prend 100 secondes, et il recopie son code : une nouvelle version en prend 25 (mesuré le 31 décembre 2026)
        const r = await repartir(); if (r) return r; }
      const rep = await viserPuisEcrire(demandeCourte, 0, true), b = rep?.blocs[0], x = b && travail.morceaux[b.n - 1]; if (!x || nuDe(b.code) !== nuDe(x.texte)) return rep;
      return viserPuisEcrire(`${demandeCourte}\n\nAttention : récrire le MORCEAU ${b.n} (${x.fichier}) à l’identique ne corrige rien. Trouve ce qui est vraiment faux, dans le code ou dans le test.`, 0.8, true);
    };
    // Deux petites questions au lieu d'une grande : le code, puis son test. Le début ne change pas, un cerveau du PC ne relit donc que la fin.
    const leCode = async souci => {
      if (neuf) {
        // Un petit cerveau qui réécrit d'abord les règles une par une se trompe bien moins : ses commentaires lui servent de brouillon.
        const f = fichierNeuf, rep = await premierJet(souci);
        const c = blocDe(rep); return rep == null ? null : { blocs: c ? [{ chemin: f, code: propre(c) }] : [], tronque: false };
      }
      const vise = await viserPuisEcrire(`Demande : ${texte}${souci}`); if (vise) return vise;
      const rep = await demander(`Demande : ${texte}\n\n${travail.morceaux.length ? 'Rends en entier, après correction, seulement les MORCEAUX à changer.' : 'Rends seulement NOUVEAU chemin, avec le code.'} Pas de test pour l’instant.${souci}`, { amorce: travail.morceaux.length ? 'MORCEAU ' : 'NOUVEAU ', max: max(400) });
      return rep == null ? null : lireBlocs(rep, { seul: travail.morceaux.length === 1 });
    };
    let dernierTest = '';
    const leTest = async (chaleur = 0) => {
      const vus = [...travail.change].filter(([f]) => !estTest(f)), cibles = vus.map(([f, c]) => { const n = exportes(c.apres), touches = travail.morceaux.filter(x => x.fichier === f).map(x => x.texte).join('\n'); return { fichier: f, texte: c.apres, defaut: exportDefaut(c.apres), noms: n.length > 8 ? n.filter(y => touches.includes(y)) : n }; });
      const debut = debutTest(ouTest, cibles, modele), amorce = '```' + lang + '\n' + debut, fonction = neuf === 'js' && /function ([\w$]+)/.exec(signature(texte, neuf))?.[1];
      if (fonction && viser) {
        const cas = await ecrire(`Tu es testeur dans l’équipe de Léo.\n\nDemande : ${texte}\n\nDonne 4 à 6 cas pour vérifier ${signature(texte, neuf).split('{')[0].replace('export function ', '').trim()} : au moins un par règle de la demande, des cas acceptés et des cas refusés. Prends d’abord les exemples que donne la demande.${exemplesComptes(texte)}\n\nUne ligne par cas, sans code autour :\nnom du cas | entrées, écrites en JavaScript | résultat attendu, écrit en JavaScript`, { etape: E2, amorce: '```\n', arret: '\n```', chaleur, max: 300 });
        const code = casEnTests(cas, fonction); if (code) { dernierTest = travail.casLisibles(sansContradiction(debut.replace(/test\('$/, '') + code), ouTest); if (combienDeTests(dernierTest) > 1) return travail.poser([{ chemin: ouTest, code: dernierTest }]); }
      }
      const rep = await demander(`${modele ? `Un test de ce projet, pour le style :\n${cloture(lignesDe(modele).slice(0, 14).join('\n').slice(0, 900), voisin)}\n\n` : ''}Demande : ${texte}\n\nLe code ci-dessus est déjà corrigé. Écris maintenant le contenu de ${ouTest} : 2 à 4 cas très courts, ${neuf ? 'un par règle de la demande' : 'avec le résultat attendu, qui rateraient avec l’ancien code'}. Prends d’abord les exemples que donne la demande.${exemplesComptes(texte)} Rien d’autre.`, { amorce, arret: '\n```', max: 500, chaleur });
      const c = blocDe(rep); if (c) dernierTest = sansContradiction(c); return c ? travail.poser([{ chemin: ouTest, code: dernierTest }]) : [];
    };

    dire(E2, `${E2.agent?.nom || 'L’équipe'} écrit le code…`);
    let verdict = null, soucis = [], derniere = '', memes = 0, vide = 0;
    for (let tour = 1; tour <= TOURS + 1; tour++) {
      const t2 = Date.now(), essayes = tours.length > 0; let rep = null;
      if (essayes) rep = await corriger(); if (rep) { /* le morceau est choisi et écrit */ } else if (essayes) { const x = await demander(demande, { amorce: 'MORCEAU ', max: max(300) }); rep = x == null ? null : lireBlocs(x); } else rep = await leCode(demande);
      if (rep == null) break;
      const { blocs, tronque } = rep; travail.danger = null; soucis = travail.poser(blocs);
      if (!essayes && [...travail.change.keys()].some(f => !estTest(f))) { dire(E2, `${E2.agent?.nom || 'L’équipe'} écrit le test qui le prouve…`); let x = await leTest(); for (const c of [0.6, 0.8]) if (x.length) x = await leTest(c); if (x.length && dernierTest) x = travail.poser([{ chemin: ouTest, code: travail.casLisibles(dernierTest, ouTest) }]); soucis.push(...x); }
      chrono.cerveau = (chrono.cerveau || 0) + Date.now() - t2;
      if (tronque) soucis.push('Ta réponse a été coupée : sois plus court, un seul petit test.');
      const code = [...travail.change.keys()].some(f => !estTest(f)), test = [...travail.change.keys()].some(estTest);
      if (!code || (soucis.length && !blocs.length)) {
        if (vide++) break; // deux fois de suite sans code utilisable : on arrête et on le dit
        if (!essayes) demande = `\n\nTa réponse d’avant n’a rien changé dans le code.${soucis.length ? ' ' + soucis.join(' ') : ''}`; continue;
      }
      E2.resultat = `Le code est écrit : ${[...travail.change.keys()].join(', ')}.`;
      if (!commande || commande.manque) { verdict = commande ? { ...SANS_TESTS, etat: 'pas-lance', phrase: `Les tests n’ont pas pu être lancés. ${commande.manque}.` } : { ...SANS_TESTS }; break; }
      if (E2.statut !== 'fait') { E2.statut = 'fait'; suivre(E2); }
      if (m.essais.accord === 'attente') dire(E3, 'Le code est écrit. J’attends ton oui pour lancer les tests.', 'attend-oui');
      let ok = await premier.attendre();
      // Ce code sort de sa copie (internet, un programme, tes fichiers) : ton premier oui était pour les tests du projet, pas pour ça.
      const nouvelles = ok ? travail.sensibles().filter(x => !accordes.has(x.id)) : [];
      if (nouvelles.length) {
        const suite = demanderOui(m, commande, labo, { textes: nouvelles.map(x => x.texte), code: court(nouvelles.flatMap(x => x.fichiers).filter((f, i, l) => l.indexOf(f) === i).map(f => `${f}\n${difference(travail.change.get(f).avant, travail.change.get(f).apres)}`).join('\n\n'), 6000) });
        dire(E3, `Le code de l’équipe ${nouvelles.map(x => x.texte).join(' et ')}. J’attends ton oui avant de le lancer.`, 'attend-oui'); ok = await suite.attendre(); for (const x of nouvelles) accordes.add(x.id);
      }
      dire(E3, 'Je lance les vrais tests…');
      if (!ok) { verdict = { ...SANS_TESTS, etat: 'pas-lance', phrase: 'Les tests n’ont pas été lancés : je n’ai pas eu ton oui. Je ne sais pas si ça marche.' }; break; }
      const base = await avant;
      dire(E3, `${E3.agent?.nom || 'La testeuse'} lance les vrais tests${tour > 1 ? ` (essai ${tour})` : ''}…`);
      verdict = await essayerFn(labo, { commande }); chrono.tests = (chrono.tests || 0) + verdict.ms;
      tours.push({ n: tour, etat: verdict.etat, phrase: verdict.phrase, sortie: extrait(verdict.sortie, 1500, labo) });
      if (base) verdict = comparer(verdict, base);
      // Preuve : avec l'ancien code, le nouveau test doit RATER (pas « trop long » ni « pas lancé »), et en plus de ce qui ratait déjà.
      if (verdict.etat === 'reussi' && test) { const p = await travail.sansLeCode(() => essayerFn(labo, { commande })); chrono.tests += p.ms; verdict.preuve = p.etat === 'rate' && (p.rates == null || p.rates > (base?.rates || 0)); if (p.total > verdict.total) verdict = { ...verdict, etat: 'rate', phrase: 'Des tests ont disparu avec le nouveau code.' }; }
      if (verdict.etat === 'reussi' && !test) verdict.preuve = false;
      if (verdict.etat !== 'rate' || tour > TOURS) break; vide = 0;
      const vue = extrait(verdict.sortie, 1500, labo); memes = vue.replace(/\d+/g, '') === derniere ? memes + 1 : 0; derniere = vue.replace(/\d+/g, '');
      if (memes > 1 && !neuf) break; // la même erreur trois fois : insister ne sert à rien
      dire(E3, `${verdict.phrase} ${E2.agent?.nom || 'Le développeur'} corrige…`, 'correction'); E2.statut = 'correction';
      const tests = [...travail.change].filter(([f]) => estTest(f)); faits = lignesRatees(vue, tests) + compterPourLui(tests.map(([, c]) => c.apres).join('\n'), texte);
      demandeCourte = `Demande : ${texte}\n\nLes vrais tests ont été lancés (${commande.texte}) : ${verdict.phrase}\nLa vraie sortie :\n\`\`\`\n${vue}\n\`\`\`${faits}${soucis.length ? '\n' + soucis.join(' ') : ''}`;
      demande = `${demandeCourte}\nTrouve la cause, puis rends en entier les MORCEAUX à corriger (le code, ou ton propre test s’il se trompe).`;
    }
    conclure(m, { verdict, travail, projet, texte, labo, soucis }); chrono.total = Date.now() - t0;
    return m;
  } finally { attentes.delete(m.id); if (m.essais?.accord === 'attente') m.essais.accord = 'inutile'; await labo?.fermer(); }
}
// Les tests du projet tel qu'il est, dans une copie à part : l'autre labo est peut-être déjà en train de changer.
async function copieEssai(projet, fichiers, commande, essayerFn) { const l = await ouvrirLabo(projet.dossier, { fichiers }); try { return await essayerFn(l, { commande }); } finally { await l.fermer(); } }
// Des tests rataient déjà avant l'équipe ? On le dit, et ce qu'elle a cassé en plus se voit. Des tests disparus ne sont jamais un progrès.
export function comparer(v, avant) {
  const pl = (n, un, des) => (n > 1 ? `${n} ${des}` : `Un ${un}`);
  v.avant = { etat: avant.etat, total: avant.total, rates: avant.rates };
  if (avant.etat === 'reussi' && !['reussi', 'rate', 'arrete'].includes(v.etat)) return { ...v, etat: 'rate', phrase: `Les tests marchaient avant l’équipe, et plus maintenant. ${v.phrase}` };
  if (v.etat === 'reussi' && avant.total && v.total < avant.total) return { ...v, etat: 'rate', phrase: `Il manque des tests : ${avant.total} tournaient avant, ${v.total} maintenant.` };
  // Les mêmes tests, par leur nom, rataient déjà, et rien d'autre ne rate : l'équipe n'a rien cassé. Sans les noms, dans le doute, c'est raté.
  const a = nomsRates(avant.sortie), n = nomsRates(v.sortie);
  if (v.etat === 'rate' && avant.etat === 'rate' && v.rates && n.size >= v.rates && a.size >= avant.rates && [...n].every(x => a.has(x)) && v.total >= avant.total) return { ...v, etat: 'rate-avant', phrase: `${pl(v.rates, 'test ratait', 'tests rataient')} déjà avant l’équipe, et ${v.rates > 1 ? 'ratent' : 'rate'} encore. Les autres passent.` };
  return v;
}

function conclure(m, { verdict, travail, projet, texte, soucis }) {
  const [, E2, E3] = m.etapes, change = [...travail.change].filter(([, c]) => c.apres !== c.avant);
  if (!change.some(([f]) => !estTest(f)) || !verdict) {
    if (E2.statut !== 'oui-attendu') { E2.statut = 'echec'; E2.resultat = travail.danger ? `Je n’ai pas gardé ce code : il ${travail.danger[0]}.` : 'L’équipe n’a pas réussi à écrire un code utilisable. Redis ta demande plus précisément, avec le nom de la fonction ou de la page si tu le connais.'; }
    E3.statut = 'echec'; E3.resultat = 'Rien à tester.'; m.code = null; return;
  }
  const marche = verdict.etat === 'reussi', v = { ...verdict, sortie: extrait(verdict.sortie, 2500, travail.labo) };
  if (marche && verdict.preuve === false) v.phrase = `${verdict.phrase} Mais aucun test ne prouve encore ta demande : vérifie toi-même que c’est ce que tu voulais.`;
  else if (marche) v.phrase = projet ? `${verdict.phrase} Le nouveau test ratait avec l’ancien code et passe avec le nouveau.` : verdict.phrase;
  E2.statut = 'fait'; E2.resultat = `Fichiers changés :\n${change.map(([f, c]) => `- ${f}${c.neuf ? ' (nouveau)' : ''}`).join('\n')}`;
  E3.statut = marche || verdict.etat === 'rate-avant' ? 'fait' : verdict.etat === 'rate' ? 'echec' : 'a-toi';
  E3.resultat = `${v.phrase}${v.commande ? `\n\nCommande : ${v.commande}` : ''}${v.sortie ? `\n\nLa vraie sortie :\n\`\`\`\n${sansCloture(v.sortie)}\n\`\`\`` : ''}`;
  const pret = !!projet && verdict.etat !== 'rate';
  m.code = { projet: projet ? { id: projet.id, nom: projet.nom } : null, pret, applique: false, verdict: { etat: v.etat, phrase: v.phrase, total: v.total, rates: v.rates, preuve: verdict.preuve ?? null }, essais: m.tours.length,
    fichiers: change.map(([f, c]) => ({ chemin: f, neuf: c.neuf, apercu: court(difference(c.avant, c.apres), 5000) })) };
  finis.set(m.id, { projet, texte, fichiers: change.map(([f, c]) => ({ chemin: f, avant: c.avant, apres: c.apres })) }); while (finis.size > MAX_FINIS) finis.delete(finis.keys().next().value);
}
export const fichiersFinis = id => finis.get(id)?.fichiers || null;
// Le compte rendu, sans repasser par un cerveau : du code testé ne doit pas être réécrit de mémoire.
export function compteRendu(m) {
  const c = m.code, f = finis.get(m.id)?.fichiers || [];
  return `# ${court(m.texte, 90)}\n\n**${c.verdict.phrase}**\n\n${c.projet ? c.pret ? `Rien n’a encore changé dans « ${c.projet.nom} ». Clique sur « Mettre dans mon projet » pour l’ajouter.\n\n` : `Je n’ai rien changé dans « ${c.projet.nom} ».\n\n` : ''}${f.map(x => { const d = c.fichiers.find(y => y.chemin === x.chemin); return `## ${x.chemin}${d?.neuf ? ' (nouveau)' : ''}\n\n${d?.neuf ? cloture(x.apres, x.chemin) : '```diff\n' + sansCloture(d?.apercu || '') + '\n```'}`; }).join('\n\n')}\n\n## Les tests\n\n${m.etapes[2].resultat}\n`;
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
    else if (f.avant == null ? existsSync(p) : !existsSync(p) || lstatSync(p).isSymbolicLink() || lireSur(p) !== f.avant) soucis.push(`« ${f.chemin} » a changé depuis le début de la mission`);
  }
  if (soucis.length) throw new Error(`Je n’ai rien touché : ${soucis.join(', ')}. Relance la mission.`);
  m.code.applique = true; // tout de suite : deux clics ne se croisent pas
  const garde = join(dossierLeo(), 'avant-equipe', randomUUID().slice(0, 12)), remplaces = [], crees = [];
  const A = await import('./annuler.mjs');
  try {
    for (const f of fichiers) {
      const p = join(racine, f.chemin), manquants = []; for (let d = dirname(p); !existsSync(d); d = dirname(d)) manquants.unshift(d);
      for (const d of manquants) { mkdirSync(d); crees.push({ chemin: d, dossier: true }); }
      if (f.avant == null) { writeFileSync(p, f.apres, { flag: 'wx' }); crees.push({ chemin: p, empreinte: empreinte(f.apres) }); continue; }
      const copie = join(garde, f.chemin); mkdirSync(dirname(copie), { recursive: true }); copyFileSync(p, copie);
      remplaces.push({ chemin: p, copie, empreinte: empreinte(f.apres) }); writeFileSync(p, f.apres);
    }
  } catch (e) {
    // Disque plein, fichier ouvert ailleurs : tout ou rien. Ce qui a déjà été écrit est remis comme avant.
    m.code.applique = false; const restes = []; for (const x of remplaces.splice(0)) try { copyFileSync(x.copie, x.chemin); } catch { restes.push(x); }
    for (const x of crees.splice(0).reverse()) try { if (x.dossier) rmdirSync(x.chemin); else rmSync(x.chemin); } catch { /* déjà parti, ou plus vide */ }
    if (restes.length) throw new Error(`Un fichier n’a pas pu être remis : ${restes.map(x => basename(x.chemin)).join(', ')}. Sa copie est dans ${garde}.`);
    throw new Error('Je n’ai rien changé : un fichier de ton projet est ouvert ailleurs, ou le disque est plein. Ferme-le, puis réessaie.');
  } finally { if (remplaces.length || crees.length) A.noter(`Code de l’équipe dans « ${projet.nom} »`, [], racine, { crees, remplaces }); }
  viderCopies();
  return { message: `C’est dans « ${projet.nom} » : ${fichiers.map(f => f.chemin).join(', ')}. Dis « remets comme avant » pour tout retirer.` };
}
// Les copies d'avant ne servent qu'à « remets comme avant » : celles que le journal des annulations ne cite plus partent.
function viderCopies() {
  const d = join(dossierLeo(), 'avant-equipe'), cites = new Set(lireJson('annulations.json', []).flatMap(x => x.remplaces || []).map(x => relative(d, x.copie).split(/[\\/]/)[0]));
  try { for (const n of readdirSync(d)) if (/^[\da-f-]{12}$/.test(n) && !cites.has(n)) rmSync(join(d, n), { recursive: true, force: true }); } catch { /* rien à vider */ }
}
