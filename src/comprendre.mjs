// Léo comprend les phrases imparfaites : fautes de frappe, d'orthographe, écriture phonétique,
// abréviations SMS, synonymes. Sans IA, 0 jeton, hors ligne.
// Il ne dit jamais "je n'ai pas compris" : s'il hésite, il reformule et propose des choix.

import { vraiMot } from './orthographe/orthographe.mjs';

const ABREV = {
  stp: 's il te plait', svp: 's il vous plait', pk: 'pourquoi', pq: 'pourquoi', koi: 'quoi', kwa: 'quoi', ki: 'qui',
  kes: 'qu est', ske: 'ce que', jsp: 'je sais pas', jveux: 'je veux', chui: 'je suis', tt: 'tout', ts: 'tous', bcp: 'beaucoup',
  ordi: 'ordinateur', boulot: 'emploi', taff: 'emploi', pc: 'ordinateur', mel: 'mail', mels: 'mails', email: 'mail', emails: 'mails', courriel: 'mail', courriels: 'mails',
  appli: 'application', applis: 'applications', app: 'application', apps: 'applications', boulot: 'emploi', taf: 'emploi', job: 'emploi', jobs: 'emploi',
  dl: 'telechargement', dls: 'telechargements', mtn: 'maintenant', slt: 'salut', cc: 'coucou', bjr: 'bonjour', bsr: 'bonsoir', mrc: 'merci', mci: 'merci', thx: 'merci',
};

// Ramène un mot à sa "forme sonore" : deux mots qui se prononcent pareil se ressemblent ici.
export function son(mot) {
  return mot
    .replace(/ph/g, 'f').replace(/qu/g, 'k').replace(/c([aou])/g, 'k$1').replace(/ck/g, 'k').replace(/ç/g, 's')
    .replace(/eau|au/g, 'o').replace(/ai|ei|e[rz]$|et$/g, 'e').replace(/oi/g, 'wa').replace(/y/g, 'i').replace(/h/g, '')
    .replace(/(.)\1+/g, '$1').replace(/[sxtde]$/, '');
}

export function normaliser(texte) {
  return String(texte || '').toLowerCase().normalize('NFD').replace(/[̀-ͯ]/g, '')
    .replace(/[’'`]/g, ' ').replace(/[^a-z0-9:\\/._ -]/g, ' ')
    .split(/\s+/).filter(Boolean).flatMap(m => (ABREV[m] || abrevProche(m) || m).split(' '));
}

// "boulo", "taff", "applie" : une abréviation mal tapée reste reconnue.
function abrevProche(m) {
  if (m.length < 4) return null;
  for (const k of Object.keys(ABREV)) if (k.length >= 4 && ressemble(m, k) >= 0.85) return ABREV[k];
  return null;
}

// Distance d'édition avec inversion de deux lettres (Damerau) : "trie" ~ "tire", "mial" ~ "mail".
export function distance(a, b) {
  const d = Array.from({ length: a.length + 1 }, (_, i) => [i, ...Array(b.length).fill(0)]);
  for (let j = 1; j <= b.length; j++) d[0][j] = j;
  for (let i = 1; i <= a.length; i++) for (let j = 1; j <= b.length; j++) {
    const c = a[i - 1] === b[j - 1] ? 0 : 1;
    d[i][j] = Math.min(d[i - 1][j] + 1, d[i][j - 1] + 1, d[i - 1][j - 1] + c);
    if (i > 1 && j > 1 && a[i - 1] === b[j - 2] && a[i - 2] === b[j - 1]) d[i][j] = Math.min(d[i][j], d[i - 2][j - 2] + 1);
  }
  return d[a.length][b.length];
}

// Ressemblance entre un mot tapé et un mot-clé : 1 = identique, 0 = rien à voir.
// Un vrai mot n'est pas une faute : « coûter » n'est pas « cours », « école » n'est pas « cool », « prennent » n'est pas « présente ».
// Il ne compte que pour un mot de sa famille : « applications » et « application », « rangé » et « ranger ».
const racine = m => m.replace(/(?:ements?|ations?|ateurs?|ant|ante?s|aient|ait|ais|ent|ons|ez|er|ees?|es?|s|x)$/, '');
const memeFamille = (a, b) => { const x = racine(a), y = racine(b); return x.length >= 3 && x === y; };
// Chaque message passe ici plusieurs fois, contre des centaines de mots-clés : Léo garde en tête ce qu'il a déjà comparé.
// Un long texte collé (5 000 lettres) prenait 4 à 10 secondes avant même d'appeler le cerveau (28 déc. 2026).
const VUS = new Map(); let orthographe = process.env.LEO_ORTHOGRAPHE;
export function ressemble(mot, cle) {
  if (mot === cle) return 1;
  if (VUS.size > 4000 || orthographe !== process.env.LEO_ORTHOGRAPHE) { VUS.clear(); orthographe = process.env.LEO_ORTHOGRAPHE; }
  let m = VUS.get(mot); if (!m) VUS.set(mot, m = new Map());
  let v = m.get(cle); if (v === undefined) m.set(cle, v = comparer(mot, cle));
  return v;
}
const LETTRE = /[a-z]/;
function comparer(mot, cle) {
  if (!LETTRE.test(mot) && LETTRE.test(cle)) return 0; // « 1024 » ne ressemble à aucun mot
  if (mot.length >= 4 && process.env.LEO_ORTHOGRAPHE !== '0' && !memeFamille(mot, cle) && !(mot.length >= 5 && mot.startsWith(cle) && cle.length >= 5) && vraiMot(mot)) return 0;
  if (cle.length >= 4 && mot.length >= 4 && (mot.startsWith(cle) || cle.startsWith(mot))) return 0.95;
  const sm = son(mot), sc = son(cle);
  if (sm.length >= 2 && sm === sc) return 0.9;
  if (Math.min(mot.length, cle.length) < 4) return 0;
  const tol = cle.length >= 7 ? 2 : 1;
  const ecart = (a, b) => (Math.abs(a.length - b.length) > tol ? 9 : distance(a, b)); // trop de lettres d'écart : inutile de compter
  const d = Math.min(ecart(mot, cle), ecart(sm, sc));
  return d <= tol ? 0.85 - 0.1 * d : 0;
}

// Les intentions : ce que l'utilisateur peut vouloir. "phrase" = la façon claire de le dire.
export const INTENTIONS = [
  { id: 'salut', phrase: 'Dire bonjour', mots: ['salut', 'bonjour', 'bonsoir', 'coucou', 'hello', 'hey', 'yo'] },
  { id: 'merci', phrase: 'Remercier Léo', mots: ['merci', 'top', 'genial', 'parfait', 'super', 'cool', 'bravo'] },
  { id: 'attente', phrase: 'Voir ce qui m’attend', mots: ['attend', 'attente', 'decision', 'decisions', 'decider', 'reste', 'neuf', 'resume', 'point', 'cours', 'nouveau', 'nouveautes'] },
  { id: 'jetons', phrase: 'Voir les jetons économisés', mots: ['jeton', 'jetons', 'token', 'tokens', 'economise', 'economie', 'economies', 'gagne'] },
  { id: 'mails', phrase: 'Trier mes mails', mots: ['mail', 'mails', 'boite', 'inbox', 'gmail', 'outlook', 'newsletter', 'spam', 'pub', 'message', 'messages', 'desabonner'] },
  { id: 'emploi', phrase: 'Chercher des offres d’emploi', mots: ['emploi', 'offre', 'offres', 'poste', 'travail', 'candidature', 'postuler', 'recrutement', 'lettre', 'motivation', 'cv', 'stage'] },
  // « ordinateur » n'est qu'un décor : « mon ordi rame » parle de santé, pas de place. Il compte à moitié.
  { id: 'pc', phrase: 'Faire de la place sur mon ordinateur', decor: ['ordinateur'], mots: ['nettoyer', 'nettoie', 'place', 'espace', 'disque', 'doublon', 'doublons', 'fichier', 'fichiers', 'telechargement', 'telechargements', 'plein', 'stockage', 'dossier'] },
  { id: 'sante', phrase: 'Vérifier la santé de mon ordinateur', mots: ['sante', 'lent', 'lente', 'lenteur', 'rame', 'ramer', 'rament', 'mouline', 'semoule', 'ralenti', 'lag', 'lagge', 'freeze', 'bloque', 'fige', 'virus', 'antivirus', 'securite', 'proteger', 'protection', 'plante', 'bug', 'chauffe', 'memoire', 'diagnostic', 'probleme', 'malware', 'pub', 'pubs', 'pirate', 'piratage', 'pirater', 'hacke', 'hacker'] },
  { id: 'applis', phrase: 'Voir mes applications', mots: ['application', 'applications', 'logiciel', 'logiciels', 'programme', 'programmes', 'desinstaller', 'supprimer', 'encombre'] },
  { id: 'boutique', phrase: 'Voir ce dont Léo a besoin', mots: ['besoin', 'manque', 'outil', 'outils', 'installer', 'install', 'plugin', 'extension', 'mcp', 'blender', 'office', 'word', 'excel', 'powerpoint', 'equiper', 'necessaire'] },
  { id: 'reglages', phrase: 'Configurer ma machine pour moi', mots: ['configure', 'configurer', 'configuration', 'regler', 'reglage', 'reglages', 'parametrer', 'parametre', 'parametres', 'setup', 'demarrage', 'allumage'] },
  { id: 'capacites', phrase: 'Voir ce que Léo sait faire maintenant', mots: ['capacite', 'capacites', 'appris', 'apprendre', 'maintenant', 'pouvoirs', 'competence', 'competences', 'nouveau', 'evolue'] },
  { id: 'profil', phrase: 'Voir ce que Léo sait de moi', mots: ['profil', 'connais', 'sais', 'moi', 'qui', 'presente', 'presenter', 'brancher', 'connecter', 'relier'] },
  { id: 'rangement', phrase: 'Ranger mes fichiers', mots: ['ranger', 'range', 'rangement', 'organiser', 'organise', 'reorganiser', 'reorganise', 'classer', 'classe', 'bazar', 'vrac', 'fichier', 'fichiers', 'dossier', 'dossiers', 'bordel', 'desordre'] },
  { id: 'dev', phrase: 'Équiper mon poste de développeur', mots: ['vscode', 'code', 'equipe', 'coder', 'dev', 'developpeur', 'developpement', 'programmer', 'programmation', 'projet', 'projets', 'git', 'github', 'commit', 'commits', 'node_modules', 'npm', 'extension', 'extensions', 'editeur', 'ide', 'spring', 'react', 'expo', 'python', 'java'] },
  { id: 'annuler', phrase: 'Annuler la dernière action', mots: ['annule', 'annuler', 'defaire', 'defais', 'remets', 'remettre', 'revenir', 'restaure', 'restaurer', 'oups'] },
  { id: 'routine', phrase: 'Programmer une routine', mots: ['routine', 'routines', 'matin', 'matinale', 'chaque', 'quotidien', 'programme', 'programmer', 'planifier', 'automatique', 'reveil', 'habitude'] },
  { id: 'linkedin', phrase: 'Préparer un post LinkedIn', mots: ['linkedin', 'linkdin', 'post', 'poster', 'publication', 'publier', 'reseau', 'personal', 'branding', 'relance', 'relancer', 'relances', 'prospect', 'prospects'] },
  { id: 'atelier', phrase: 'Tester un MCP ou une skill', mots: ['skill', 'skills', 'teste', 'tester', 'test', 'verifie', 'verifier', 'audit', 'auditer', 'examine', 'serveur'] },
  { id: 'aide', phrase: 'Savoir ce que Léo sait faire', mots: ['aide', 'aider', 'help', 'comment', 'sais', 'capable', 'peux', 'fonctionne', 'marche', 'expliquer', 'explique'] },
];

// Mots trop courants pour compter seuls.
const VIDE = new Set(['je', 'tu', 'il', 'me', 'te', 'le', 'la', 'les', 'un', 'une', 'des', 'de', 'du', 'mon', 'ma', 'mes', 'ton', 'ta', 'tes', 'et', 'a', 'est', 'ce', 'que', 'qui', 'en', 'sur', 'pour', 'pas', 'ne', 'moi', 'toi', 'veux', 'voudrais', 'peut', 'stp', 's', 'il', 'plait', 'vous', 'mais', 'avec', 'dans', 'qu', 'y', 'ai', 'as', 'fait', 'fais', 'est', 'sont', 'c']);

// Départage : d'abord le score ; à égalité, le mot le plus net (« rame » bat un mot à peu près reconnu),
// puis le nombre de mots reconnus. Jamais l'ordre de la liste.
export function departager(a, b) {
  return (b.score - a.score) || (b.net - a.net) || (b.reconnus - a.reconnus);
}

// Ressemblance d'un mot avec une intention (le « décor » compte à moitié).
function proche(m, i) {
  let best = 0;
  for (const k of i.mots) best = Math.max(best, ressemble(m, k));
  for (const k of i.decor || []) best = Math.max(best, ressemble(m, k) / 2);
  return best;
}

const RANGER = /^(ranger?|rangement|classer?|trier?|tri|organiser?)$/;
const OBJET_RANGE = /^(fichiers?|telechargements?|dossiers?)$/;
const RELANCE = /^relance[rsz]?$/;
// « relance mon pc / chrome / la mise à jour / le wifi… » : redémarrer une machine, un logiciel ou une tâche,
// pas relancer un contact LinkedIn. « relance » ne compte pour LinkedIn que sans objet de ce genre.
// (Pas de « jour », « reseau » ni « connexion » ici : « mes relances du jour », « mon réseau » restent LinkedIn.)
const MACHINE = new RegExp('^(' + [
  'pc', 'ordi', 'ordinateur', 'serveurs?', 'leo', 'lion', 'appli', 'applis', 'applications?', 'programmes?', 'logiciels?', 'windows', 'mac', 'macos', 'linux',
  'navigateur', 'ia', 'cerveau', 'ollama', 'tunnel', 'chrome', 'firefox', 'edge', 'opera', 'brave', 'safari',
  'whatsapp', 'telegram', 'signal', 'zoom', 'teams', 'skype', 'spotify', 'steam', 'discord', 'vscode', 'code', 'word', 'excel', 'powerpoint', 'docker', 'npm', 'node',
  'mise', 'maj', 'installation', 'install', 'installeur', 'telechargements?', 'copie', 'sauvegarde', 'synchro', 'synchronisation',
  'telephone', 'portable', 'smartphone', 'mobile', 'tablette', 'box', 'wifi', 'routeur', 'modem', 'machine', 'imprimante', 'ecran', 'camera', 'bluetooth',
  'jeu', 'jeux', 'console', 'video', 'musique', 'script', 'build', 'compilation',
].join('|') + ')$');

// Vrais mots courants : jamais pris pour une faute de frappe. « appeler » n'est pas « annuler »,
// « demain » n'est pas « défaire », « faire » n'est pas « défaire ». Ils ne comptent que s'ils sont des mots-clés tels quels.
const COURANTS = new Set(['appeler', 'appelle', 'appelles', 'appel', 'demain', 'hier', 'aujourd', 'hui', 'faire', 'maman', 'papa',
  'rappel', 'rappels', 'rappelle', 'rappeler', 'rappelles', 'rappelle-moi', 'rappelles-moi', 'rappelle-toi', 'exactement', 'vraiment', 'quoi', 'remote', 'distance', 'heure', 'heures',
  'compte', 'comptes', 'pirates', 'mets', 'met']);
function procheCourant(m, i) { return i.mots.includes(m) ? 1 : (i.decor || []).includes(m) ? 0.5 : 0; }

// Emploi : « trouve-moi un taf de dev react » cherche un poste ; « dev, react » décrivent le poste.
const EMPLOI_FORT = /^(emploi|emplois|offres|candidatures?|recrutements?|stages?|postuler|alternance|cdi|cdd)$/;
// « offre » seul (« fais-moi une offre pour mon site ») n'est pas de l'emploi ; « offre d'emploi / de stage / de poste » oui.
const OFFRE_EMPLOI = /\boffre (d |de )?(emploi|stage|travail|poste|job|alternance|mission)\b/;
// « mon poste de travail est lent » : la machine, pas un emploi.
const POSTE_MACHINE = /\bposte de travail\b/;
const EMPLOI_FAIBLE = /^(postes?|travail|missions?)$/;
const CHERCHER = /^(trouv|cherch|recherch|degot|decroch)/;
// Aide : « tu sais faire quoi ? », « qu'est-ce que tu peux faire ? » ; mais « que sais-tu de moi ? » reste le profil.
const AIDE = /\b(sais|peux|pourrais|sait|peut)(-tu| tu)? faire\b|\btu fais quoi\b|\bqu est.ce que tu (sais|peux)\b|\bque (sais|peux)(-| )tu faire\b/;
const PROFIL = /\b(sais|connais|sait)(-tu| tu)?\b.*\b(de|sur) moi\b|\bme concernant\b/;

export function comprendre(texte) {
  const tout = normaliser(texte);
  const phrase = tout.join(' ');
  const mots = tout.filter(m => !VIDE.has(m) && !/[:\\/]/.test(m));
  // Un mot reconnu tel quel quelque part n'est pas une faute de frappe ailleurs : « lent » ne compte pas comme « plein ».
  const grille = mots.map(m => { const l = INTENTIONS.map(i => COURANTS.has(m) ? procheCourant(m, i) : proche(m, i)); const net = Math.max(0, ...l) >= 0.95; return l.map(v => net && v < 0.9 ? 0 : v); });
  const scores = INTENTIONS.map((i, n) => {
    let s = 0, net = 0, reconnus = 0;
    for (const ligne of grille) { const v = ligne[n]; s += v; net = Math.max(net, v); if (v > 0) reconnus++; }
    return { id: i.id, phrase: i.phrase, score: s, net, reconnus };
  });
  // « range / classe / trie mes fichiers | téléchargements | dossier » : c'est du rangement, pas « faire de la place ».
  if (mots.some(m => RANGER.test(m)) && mots.some(m => OBJET_RANGE.test(m))) {
    const r = scores.find(s => s.id === 'rangement'), pc = scores.find(s => s.id === 'pc');
    r.score = Math.max(r.score + 1, pc.score + 0.5); r.net = 1;
  }
  if (mots.some(m => RELANCE.test(m)) && mots.some(m => MACHINE.test(m))) {
    const l = scores.find(s => s.id === 'linkedin');
    const i = INTENTIONS.findIndex(x => x.id === 'linkedin');
    for (const [k, m] of mots.entries()) if (RELANCE.test(m)) { l.score -= grille[k][i]; l.reconnus -= grille[k][i] > 0 ? 1 : 0; }
    l.net = Math.max(0, ...mots.map((m, k) => RELANCE.test(m) ? 0 : grille[k][i]));
  }
  // Un mot ne compte plus pour une intention (son poids est retiré du score de cette intention).
  const oter = (id, test) => {
    const sc = scores.find(x => x.id === id), i = INTENTIONS.findIndex(x => x.id === id);
    for (const [k, m] of mots.entries()) if (test(m)) { sc.score -= grille[k][i]; sc.reconnus -= grille[k][i] > 0 ? 1 : 0; }
    sc.net = Math.max(0, ...mots.map((m, k) => test(m) ? 0 : grille[k][i]));
  };
  if (mots.includes('offre') && !OFFRE_EMPLOI.test(phrase) && !mots.some(m => CHERCHER.test(m))) oter('emploi', m => m === 'offre');
  // « Il manque un boulon sur mon meuble », « il me manque une page » : ce n'est pas à Léo qu'il manque quelque chose.
  if (/\bmanqu\w* .*\b(?:humour|tact|politesse|patience|gentillesse|une case)\b/.test(phrase)
    || /\bme manqu|\b(?:il|qu il) manqu\w* (?!(?:un |une |des |quel\w* )?(?:outil|logiciel|programme|appli|truc|chose|module|plugin))|\bmanqu\w* .*\b(?:dans|sur|a) (?:mon|ma|mes|ton|ta|tes|le|la|les|l)\b/.test(phrase) && !/\b(?:te|t|vous) (?:en )?manqu/.test(phrase)) oter('boutique', m => /^manqu/.test(m));
  if (POSTE_MACHINE.test(phrase) && !mots.some(m => CHERCHER.test(m))) oter('emploi', m => m === 'poste' || m === 'travail');
  // Un mot d'emploi clair (ou « poste » avec « trouve / cherche ») : c'est une recherche d'emploi, pas l'équipement du poste de dev.
  if ((mots.some(m => EMPLOI_FORT.test(m)) || OFFRE_EMPLOI.test(phrase)) || (mots.some(m => EMPLOI_FAIBLE.test(m)) && mots.some(m => CHERCHER.test(m)))) {
    const e = scores.find(s => s.id === 'emploi'), dev = scores.find(s => s.id === 'dev');
    if (dev.score >= e.score) { e.score = dev.score + 0.5; e.net = 1; }
  }
  // « tu sais faire quoi ? » : « sais » parle de ce que Léo sait faire (aide) ; « que sais-tu de moi ? », de toi (profil).
  // Le mot « sais / peux » ne compte alors plus pour l'autre intention.
  const SAVOIR = /^(sais|peux|pourrais|sait|peut)(-tu)?$/;
  const retirer = id => oter(id, m => SAVOIR.test(m));
  if (PROFIL.test(phrase)) retirer('aide');
  else if (AIDE.test(phrase)) { retirer('profil'); const a = scores.find(s => s.id === 'aide'); a.score = Math.max(a.score, 1); a.net = 1; }
  scores.sort(departager);
  const [premier, second] = scores;
  const sur = premier.score >= 0.95 && premier.score - (second?.score || 0) >= 0.3;
  const probable = premier.score >= 0.75;
  return { meilleure: premier, autres: scores.slice(1, 3).filter(s => s.score >= 0.5), certitude: sur ? 'sur' : probable ? 'probable' : 'faible', mots };
}

// Réécrit la demande de façon claire, pour aider l'utilisateur à se comprendre lui-même.
export function reformuler(texte) {
  return normaliser(texte).join(' ').replace(/\s+/g, ' ').trim();
}
