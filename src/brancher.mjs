// « Branche groq », « brancher free llm api », « tu peux conecté open routeur stp ? » : toutes les façons de demander à Léo de brancher un
// service qu'il connaît, fautes comprises. Le cerveau n'est pas appelé : un petit modèle y lisait une branche Git (essai réel, 28 déc. 2026).
//
// La règle : TOUS les mots de la phrase sont connus (l'ordre, le service, des mots de liaison). Un seul mot d'ailleurs (« git », « liste »,
// « code »…) et ce n'est pas pour nous : la phrase suit son chemin habituel.
import { distance } from './comprendre.mjs';
import { EN_LIGNE } from './ia.mjs';

const mots = t => String(t || '').toLowerCase().normalize('NFD').replace(/\p{M}/gu, '').replace(/œ/g, 'oe').match(/[a-z0-9]+/g) || [];
const formes = (racines, fins) => racines.flatMap(r => fins.map(f => r + f));
const FINS = ['', 'e', 'er', 'es', 'ez', 'ons', 'ee', 'ees'];
const BRANCHER = formes(['branch', 'rebranch', 'connect', 'reconnect'], FINS).concat('relie', 'relier', 'relies', 'reliez', 'branchement', 'connexion');
const AJOUTER = formes(['ajout', 'rajout', 'activ', 'configur'], FINS.slice(1)); // seulement pour les IA : « ajoute claude » peut vouloir dire autre chose
const NOM = new Set('la une cette ma ta les des de mes tes sur dans'.split(' '));
const DEFAIRE = /^(?:de|des)(?:branch|connect|activ|conect|brach)/;
// Les noms de chaque service, comme on les écrit collés. zai : « Z.ai », « Z ia ».
const IA = { freellmapi: ['freellmapi', 'freellm', 'freellmapis'], openrouter: ['openrouter', 'openrouteur'], zai: ['zai', 'zia', 'glm', 'zhipu'], nvidia: ['nvidia', 'nemotron'], groq: ['groq', 'grok'],
  deepseek: ['deepseek'], qwen: ['qwen', 'alibaba', 'dashscope'], kimi: ['kimi', 'moonshot'] };
const AUTRES = { claude: ['claude', 'claudecode'], codex: ['codex'], gemini: ['gemini', 'geminicli'], ollama: ['ollama'], zapier: ['zapier'], navigateur: ['navigateur', 'extension', 'chrome', 'firefox', 'opera', 'operagx', 'edge', 'brave', 'vivaldi'], mail: ['gmail', 'outlook', 'mail', 'mails', 'email', 'boitemail', 'boiteemail', 'messagerie'] };
const GENERAL = new Set(['navigateur', 'extension']);
const NOMS = [...Object.entries(IA), ...Object.entries(AUTRES)].flatMap(([id, l]) => l.map(n => [n, id]));
const LIAISON = new Set(('le la les l un une mon ma mes ton ta tes moi nous toi a au aux avec sur dans pour et puis ou aussi maintenant tout suite stp svp steplait s il te plait vous leo hey he salut bonjour bonsoir coucou ok oui alors donc bon allez vas y merci de du d ' +
  'je j veux voudrais aimerais souhaite peux tu peut on pouvez pourrais il faut faudrait dois besoin envie aide aider comment faire fais que qu possible ca cela cette ce cle api ia cerveau cerveaux service application appli app outil gratuit gratuite pc ordi ordinateur ligne en nouveau nouvelle cli compte ' +
  // « est-ce que tu peux » : « est » n'est pas ici, sinon « groq est branché ? » deviendrait un ordre.
  'essaie essayer vouloir').split(' '));
const simple = m => m.replace(/(.)\1+/g, '$1');
const proche = (mot, cible) => { // une faute à partir de 4 lettres (lettres inversées comprises), deux à partir de 8
  if (mot === cible || (mot.length > 3 && simple(mot) === simple(cible))) return true; // « kimmi », « grroq »
  const n = Math.min(mot.length, cible.length); if (n < 4 || Math.abs(mot.length - cible.length) > 2) return false;
  const d = distance(mot, cible); return n === 4 ? d <= 1 && [...mot].sort().join('') === [...cible].sort().join('') : d <= (n >= 8 ? 2 : 1);
};
function service(colle) { let m = NOMS.find(([n]) => n === colle); m ||= NOMS.find(([n]) => proche(colle, n)); return m ? { id: m[1], nom: m[0] } : null; }

// → null, ou { sorte: 'ia' | 'zapier' | 'navigateur' | 'autre', phrase } : la phrase claire que les règles de Léo savent déjà faire.
export function ordreDeBrancher(texte) {
  const brut = String(texte || ''); if (brut.length > 140 || /https?:|[\w.-]+@|[{}`\n]/.test(brut)) return null;
  const l = mots(brut.replace(/\best[- ]ce qu(?:e\s|['’])/gi, ' ').replace(/\bz\s?\.\s?(?:ai|ia)\b/gi, 'zai')); if (l.length > 16) return null;
  let verbe = null; const vus = [];
  for (let i = 0; i < l.length;) {
    if (DEFAIRE.test(l[i]) || (/^branches?$/.test(l[i]) && NOM.has(l[i - 1]))) return null; // « débranche groq », « la branche groq » (Git)
    // Le nom d'abord, en un, deux ou trois morceaux (« free llm api », « open router ») : le plus long gagne.
    const pris = [4, 3, 2, 1].filter(k => i + k <= l.length).map(k => ({ k, s: service(l.slice(i, i + k).join('')) })).find(x => x.s && !(x.k === 1 && LIAISON.has(l[i])) && !(x.k > 1 && service(l[i]) && (LIAISON.has(l[i + x.k - 1]) || service(l[i + x.k - 1]))));
    const v = !pris || pris.s.nom !== l.slice(i, i + pris.k).join('') ? (BRANCHER.some(x => proche(l[i], x)) ? 'brancher' : AJOUTER.some(x => proche(l[i], x)) ? 'ajouter' : null) : null;
    if (v && !LIAISON.has(l[i])) { verbe = verbe === 'brancher' ? verbe : v; i++; continue; }
    if (pris) { const deja = vus.find(x => x.id === pris.s.id); if (!deja) vus.push(pris.s); else if (GENERAL.has(deja.nom)) deja.nom = pris.s.nom; i += pris.k; continue; }
    if (LIAISON.has(l[i])) { i++; continue; }
    return null; // un mot d'ailleurs : ce n'est pas (seulement) un branchement
  }
  if (!verbe || !vus.length) return null;
  const ia = vus.filter(x => IA[x.id]);
  if (ia.length === vus.length) return { sorte: 'ia', phrase: `Brancher ${ia.map(x => EN_LIGNE.find(f => f.id === x.id).nom.split(/[ (]/)[0]).join(' et ')}` };
  if (verbe !== 'brancher' || vus.length > 1) return null;
  const { id, nom } = vus[0];
  return id === 'zapier' ? { sorte: 'zapier', phrase: 'Brancher Zapier' } : id === 'navigateur' ? { sorte: 'navigateur', phrase: `connecte mon navigateur${GENERAL.has(nom) ? '' : ` ${nom}`}` }
    : { sorte: 'autre', phrase: id === 'mail' ? 'branche ma boîte mail' : `connecte ${id}` };
}
