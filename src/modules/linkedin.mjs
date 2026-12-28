// LinkedIn, en mode expert mais propre : Léo prépare (posts, relances, messages, profil),
// TOI tu cliques sur Envoyer / Publier. Pas d'automatisation de clics, de likes ou
// d'invitations : LinkedIn l'interdit et suspend les comptes qui le font.
// Règle d'or : on ne relance JAMAIS quelqu'un qui n'a jamais répondu.
import { readFileSync, existsSync } from 'node:fs';
import { join } from 'node:path';
import { rediger } from '../ia.mjs';
import { ouvrir } from '../navigateur.mjs';
import { profil, nomUtilisateur, prenomUtilisateur, avecDe } from '../profil.mjs';
import { cartes, lireJson, ecrireJson, dossier } from '../store.mjs';

export const besoinReseau = false;
const jour = (d = new Date()) => d.toLocaleDateString('sv-SE');
const plusJours = (n, d = new Date()) => jour(new Date(d.getTime() + n * 864e5));

// Ce qui touche à l'extérieur (navigateur, presse-papiers, cerveau) passe par ici : les tests le remplacent.
export const systeme = { ouvrir: (url, opts) => ouvrir(url, opts), rediger: (consigne, opts) => rediger(consigne, opts) };

// ---------- Prospects ----------
const F = 'prospects.json';
const DATE = /^\d{4}-\d{2}-\d{2}$/;
const STATUTS = ['chaud', 'actif', 'a-repondre', 'froid', 'clos'];
const valide = p => p && typeof p === 'object' && typeof p.nom === 'string' && p.nom.trim();
// UNE seule façon de comparer deux noms, partout (module, discussion, outils MCP) :
// même forme Unicode, apostrophes unifiées, espaces multiples réduits, sans tenir compte des majuscules.
export const cleNom = n => String(n ?? '').normalize('NFC').replace(/[’`]/g, "'").replace(/\s+/g, ' ').trim().toLowerCase();
export const memeNom = (a, b) => !!cleNom(a) && cleNom(a) === cleNom(b);
// Le nom entier apparaît-il dans la phrase, comme mot à part (« Ali » n'est pas dans « Alice ») ?
const echapper = s => s.replace(/[.*+?^${}()|[\]\\]/g, '\\$&');
const motEntier = nom => new RegExp(`(?<![\\p{L}\\p{N}])${echapper(cleNom(nom))}(?![\\p{L}\\p{N}])`, 'u');
export const nomDans = (texte, nom) => !!cleNom(nom) && motEntier(nom).test(cleNom(texte));
// Les contacts nommés dans une phrase : le nom le plus long d'abord (« Jean Kamga » avant « Jean »),
// et un nom déjà pris n'est pas recompté dans un nom plus court. Renvoie un contact par nom.
export function contactsNommes(texte, liste = prospects()) {
  let t = cleNom(texte);
  const vus = new Map();
  for (const p of [...liste].sort((a, b) => cleNom(b.nom).length - cleNom(a.nom).length)) {
    const k = cleNom(p.nom);
    if (!k || vus.has(k)) continue;
    const re = motEntier(p.nom);
    if (re.test(t)) { vus.set(k, p); t = t.replace(new RegExp(re.source, 'gu'), m => ' '.repeat(m.length)); }
  }
  return [...vus.values()];
}
// Une adresse email simple et sûre : rien qui puisse cacher un autre destinataire (, ; % # ? & espaces…).
const EMAIL = /^[A-Za-z0-9._+-]+@[A-Za-z0-9-]+(\.[A-Za-z0-9-]+)*\.[A-Za-z]{2,}$/;
export const emailValide = e => typeof e === 'string' && e.length <= 200 && EMAIL.test(e);
// Une vraie date du calendrier (pas de 0000-00-00 ni de 30 février).
export function dateValide(d) {
  if (typeof d !== 'string' || !DATE.test(d) || Number(d.slice(0, 4)) < 1900) return false;
  const x = new Date(`${d}T00:00:00Z`);
  return !Number.isNaN(x.getTime()) && x.toISOString().slice(0, 10) === d;
}

// Lit la liste sans jamais planter. abime = le fichier existe mais n'est pas lisible : on n'y écrit plus rien.
function lireProspects() {
  const f = join(dossier(), F);
  if (!existsSync(f)) return { brut: [], abime: false };
  try {
    const t = readFileSync(f, 'utf8');
    if (!t.trim()) return { brut: [], abime: false };
    const v = JSON.parse(t);
    return Array.isArray(v) ? { brut: v, abime: false } : { brut: [], abime: true };
  } catch { return { brut: [], abime: true }; }
}
export const prospects = () => lireProspects().brut.filter(valide);
export const listeAbimee = () => lireProspects().abime;
export const MSG_ABIMEE = 'Ta liste de contacts (prospects.json) est abîmée : je ne peux pas la lire, et je n’y touche pas pour ne rien perdre. Ouvre-la pour la réparer, ou mets-la de côté et je repartirai d’une liste vide.';

// Chaque champ a son type et sa taille maximale. Le reste est ignoré.
const borne = (v, max) => String(v ?? '').replace(/\s+/g, ' ').trim().slice(0, max);
export function nettoyerProspect(p = {}) {
  const nom = borne(p.nom, 120);
  if (!nom) throw new Error('Il faut le nom du contact.');
  const propre = { nom };
  for (const [k, max] of [['entreprise', 120], ['role', 120], ['contexte', 500], ['prochaineAction', 300]]) if (p[k] !== undefined) propre[k] = borne(p[k], max);
  if (p.aRepondu !== undefined) {
    if (typeof p.aRepondu !== 'boolean') throw new Error('aRepondu doit être vrai ou faux.');
    propre.aRepondu = p.aRepondu;
  }
  for (const k of ['dernierContact', 'relancerApres']) if (p[k] !== undefined && p[k] !== '') {
    if (!dateValide(String(p[k]))) throw new Error(`Date invalide pour ${k} : écris-la au format AAAA-MM-JJ.`);
    propre[k] = String(p[k]);
  }
  if (p.statut !== undefined) { if (!STATUTS.includes(p.statut)) throw new Error(`Statut inconnu : choisis ${STATUTS.join(', ')}.`); propre.statut = p.statut; }
  if (p.canal !== undefined) { if (!['linkedin', 'email'].includes(p.canal)) throw new Error('Canal inconnu : linkedin ou email.'); propre.canal = p.canal; }
  if (p.email !== undefined && p.email !== '') {
    const e = String(p.email).trim();
    if (!emailValide(e)) throw new Error('Adresse email invalide : écris-la simplement, par exemple nom@exemple.com.');
    propre.email = e;
  }
  if (p.url !== undefined && p.url !== '') {
    const url = urlLinkedin(p.url);
    if (!url) throw new Error('Adresse refusée : je ne garde que des liens https vers linkedin.com.');
    propre.url = url;
  }
  return propre;
}
// Seuls les liens https de linkedin.com (et ses sous-domaines) sont ouverts par ce module.
// Renvoie l'adresse propre, ou null : pas de port, pas d'identifiants, pas d'espace ni de caractère invisible,
// et pas de page de redirection de LinkedIn (/redir/, /safety/go) qui enverrait ailleurs.
export function urlLinkedin(u) {
  const s = String(u ?? '').trim();
  if (!s || s.length > 500 || /[\s\u0000-\u001f\u007f-\u009f]/.test(s)) return null;
  try {
    const x = new URL(s);
    if (x.protocol !== 'https:' || x.port || x.username || x.password) return null;
    if (!/(^|\.)linkedin\.com$/i.test(x.hostname)) return null;
    if (/^\/(redir|safety\/go)(\/|$)/i.test(x.pathname)) return null;
    return x.href;
  } catch { return null; }
}

export function majProspect(p) {
  const propre = nettoyerProspect(p);
  const note = p?.note ? `${jour()} : ${borne(p.note, 300)}` : null;
  const { brut, abime } = lireProspects();
  if (abime) throw new Error(MSG_ABIMEE);
  const l = [...brut];
  // Le même nom (à la casse et aux espaces près) = la même personne : toutes ses fiches sont mises à jour, rien n'est créé en double.
  const idx = l.map((x, k) => valide(x) && memeNom(x.nom, propre.nom) ? k : -1).filter(k => k >= 0);
  const { nom, ...reste } = propre;
  for (const i of idx) l[i] = { ...l[i], ...reste, historique: [...(Array.isArray(l[i].historique) ? l[i].historique : []), ...(note ? [note] : [])].slice(-50) };
  if (!idx.length) l.push({ aRepondu: false, statut: 'actif', canal: 'linkedin', ...propre, historique: note ? [note] : [] });
  ecrireJson(F, l);
  return idx.length ? l[idx[0]] : l[l.length - 1];
}

// Qui relancer aujourd'hui ? Uniquement ceux qui ont déjà répondu, quand la date est passée.
// Fiches en double (même nom) : si UNE seule dit « jamais répondu », ce nom n'est jamais relancé.
const dateOk = dateValide;
const unParNom = l => { const vus = new Set(); return l.filter(p => { const k = cleNom(p.nom); if (vus.has(k)) return false; vus.add(k); return true; }); };
const nomsMuets = (l = prospects()) => new Set(l.filter(p => p.aRepondu !== true).map(p => cleNom(p.nom)));
export function aRelancer(aujourdhui = jour()) {
  const l = prospects(), muets = nomsMuets(l);
  return unParNom(l.filter(p => p.aRepondu === true && !muets.has(cleNom(p.nom)) && dateOk(p.relancerApres) && p.relancerApres <= aujourdhui && !['clos', 'a-repondre'].includes(p.statut)));
}
export const aRepondre = () => unParNom(prospects().filter(p => p.statut === 'a-repondre'));
export const jamaisRepondu = () => unParNom(prospects().filter(p => p.aRepondu !== true));

// Un chiffre que le cerveau a inventé (absent de ce qu'on lui a donné) ne part jamais dans un brouillon.
// Seuls les nombres comptent : « B2B », « Web3 », « 7j/7 » ou « #Dev2026 » sont des mots, pas des chiffres.
// (Un mot = un hashtag, ou une lettre placée avant un chiffre, ou une lettre entre deux chiffres.)
const estMot = tok => tok.startsWith('#') || /\p{L}\S*\d|\d\S*\p{L}\S*\d/u.test(tok);
const LISTE = /^(\s*\d+[.)]\s)?(.*)$/;
export function chiffresInventes(t, sources = '') {
  const connus = new Set((String(sources).match(/\d+/g) || []));
  const an = new Date().getFullYear(); connus.add(String(an)); connus.add(String(an - 1));
  return String(t).split('\n').flatMap(l => LISTE.exec(l)[2].split(/\s+/).filter(x => x && !estMot(x)).flatMap(x => x.match(/\d+/g) || [])).filter(n => !connus.has(n));
}
const sansChiffresInventes = (t, sources) => {
  const faux = new Set(chiffresInventes(t, sources));
  if (!faux.size) return t;
  return String(t).split('\n').map(l => {
    const m = LISTE.exec(l);
    const corps = m[2].replace(/\S+/g, tok => estMot(tok) ? tok : tok.replace(/\d[\d.,]*\d|\d/g, x => x.match(/\d+/g).some(n => faux.has(n)) ? '[à compléter]' : x));
    return (m[1] || '') + corps.replace(/\[à compléter\](\s+\[à compléter\])+/g, '[à compléter]');
  }).join('\n');
};

// Le prénom et la description viennent du profil de l'utilisateur (config), jamais écrits en dur.
const court = v => String(v ?? '').replace(/\s+/g, ' ').trim().slice(0, 80);
function descriptionAuteur(moi = profil()) {
  const nom = nomUtilisateur(moi);
  const metiers = (moi.metiers || []).filter(Boolean).map(court).filter(Boolean).join(', ');
  const quoi = [court(moi.role) || metiers, court(moi.ville)].filter(Boolean).join(', ');
  if (!nom) return quoi ? `de l’utilisateur (${quoi})` : 'de l’utilisateur';
  return quoi ? `${avecDe(nom)} (${quoi})` : avecDe(nom);
}
export function gabaritRelance(p) {
  const prenom = prenomUtilisateur();
  return `Bonjour ${p.nom.split(' ')[0]},\n\n[Rappel du dernier échange : ${p.contexte || '…'}]\n\nUne question rapide : ${p.prochaineAction || 'où en êtes-vous sur ce sujet ?'}\n\nBonne journée,${prenom ? '\n' + prenom : ''}`;
}
export async function brouillonRelance(p) {
  const moi = profil(), prenom = prenomUtilisateur(moi);
  const t = await systeme.rediger(`Écris un message LinkedIn court (60 à 90 mots), en français, ${descriptionAuteur(moi)} à ${p.nom}${p.role ? `, ${p.role}` : ''}${p.entreprise ? ` chez ${p.entreprise}` : ''}.
Contexte de l’échange : ${p.contexte || 'non précisé'}.
Objectif : ${p.prochaineAction || 'relancer la conversation'}.
Méthode : pas de vente directe ; une seule question précise qui l’aide à mesurer son problème, pour qu’il demande lui-même de l’aide. Ton humain, vouvoiement, pas de flatterie, aucun chiffre inventé. ${prenom ? `Signe « ${prenom} ».` : 'Ne signe pas : l’utilisateur ajoutera son nom.'}`, { repli: null, prive: true });
  let msg = t?.trim();
  if (!msg) return gabaritRelance(p);
  // Un chiffre inventé dans un message à un vrai contact : on reprend le gabarit honnête.
  if (chiffresInventes(msg, [p.contexte, p.prochaineAction, p.entreprise, p.role, p.nom].join(' ')).length) return gabaritRelance(p);
  if (prenom && !msg.includes(prenom)) msg += `\n${prenom}`;
  return msg;
}

// ---------- Posts ----------
const ANGLES = [
  'une leçon concrète tirée d’un projet en cours',
  'une erreur technique corrigée et ce qu’elle t’a appris',
  'un épisode de la série « Être différent en Afrique »',
  'un outil ou une méthode qui t’a fait gagner du temps cette semaine',
  'une question ouverte à ton réseau sur les paiements mobile money',
  'un moment de savoir-être ou de quotidien qui t’a fait réfléchir',
];
export function gabarit(p, angle) {
  const projet = (p.projets || []).find(x => x.etat === 'en cours')?.nom || (p.projets || [])[0]?.nom || 'mon projet du moment';
  const metier = String(p.role || 'développeur').split(/[·|,]/)[0].trim();
  return `[Accroche : une phrase qui surprend, en lien avec ${angle}]\n\nCette semaine, sur ${projet}, j’ai…\n\nCe que j’en retiens :\n1. …\n2. …\n3. …\n\nEt vous, comment faites-vous ?\n\n#${metier.replace(/\s+/g, '')}`;
}
export async function brouillon({ sujet } = {}) {
  const p = profil();
  const deja = cartes().filter(c => c.module === 'linkedin' && c.donnees?.type !== 'relance').length;
  const angle = sujet || ANGLES[deja % ANGLES.length];
  const contexte = [p.nom && `Auteur : ${p.nom}`, p.role && `Rôle : ${p.role}`, (p.competences || []).length && `Compétences : ${p.competences.slice(0, 10).join(', ')}`,
    (p.projets || []).length && `Projets : ${p.projets.map(x => x.nom || x).join(', ')}`, (p.preferences || []).find(x => /ligne [ée]ditoriale/i.test(x))].filter(Boolean).join('\n');
  const texte = await systeme.rediger(`Écris un post LinkedIn en français, à la première personne, 120 à 180 mots, sur ${angle}.
Ton humain et direct, phrases courtes, pas de jargon creux, pas d’emoji en série, pas de formule du type « dans un monde où ».
Une accroche forte en première ligne, une idée concrète, une question finale pour faire réagir, 3 hashtags maximum.
N’invente aucun chiffre ni client : si un détail manque, mets [à compléter].
${contexte}`, { repli: null });
  const propre = texte?.trim() ? sansChiffresInventes(texte.trim(), contexte + ' ' + angle) : '';
  return { texte: propre || gabarit(p, angle), angle, ia: !!propre };
}

// ---------- Profil LinkedIn ----------
export function conseilsProfil(p = profil()) {
  const url = lireJson('linkedin.json', {}).profil || 'https://www.linkedin.com/in/me';
  const comp = (p.competences || []).slice(0, 12);
  return [
    { cle: 'linkedin:profil:competences', titre: 'Profil : afficher tes compétences clés', resume: 'Les recruteurs et l’algorithme filtrent sur la section Compétences. Je copie ta liste ; tu l’ajoutes (une par une) et tu épingles les 3 premières. Ignore si c’est déjà fait.', details: comp, donnees: { type: 'profil', copie: comp.join('\n'), url: url + '/details/skills/' } },
    { cle: 'linkedin:profil:selection', titre: 'Profil : mettre tes preuves en « Sélection »', resume: 'Épingle ton site, ton meilleur post et un projet : c’est la première chose qu’un prospect regarde.', details: [String(p.site || '').trim() || 'Ton site', 'Ton meilleur post', (p.projets || []).find(x => x?.nom)?.nom || 'Un projet'], donnees: { type: 'profil', copie: String(p.site || '').trim(), url: url + '/details/featured/' } },
    { cle: 'linkedin:profil:anglais', titre: 'Profil : ajouter la version anglaise', resume: 'Les offres remote sont en anglais. LinkedIn permet un second profil dans une autre langue, avec ton titre et ton « Infos » traduits.', details: ['Profil > Ajouter un profil dans une autre langue'], donnees: { type: 'profil', copie: p.role || '', url } },
  ];
}

// ---------- Cartes ----------
const postEnAttente = () => cartes().find(c => c.module === 'linkedin' && c.statut === 'attente' && c.donnees?.type === 'post');
const lienContact = p => urlLinkedin(p.url);

export async function preparer(opts = {}) {
  const out = [];
  if (opts.profil) return conseilsProfil();
  // Un brouillon de post attend déjà ta décision : pas de deuxième brouillon (sauf sujet précis).
  if (!opts.seulementRelances && (opts.sujet || !postEnAttente())) {
    const b = await brouillon(opts);
    out.push({ cle: `linkedin:post:${jour()}:${b.angle}`, titre: 'Brouillon de post LinkedIn', resume: `Angle : ${b.angle}.${b.ia ? '' : ' (Gabarit à compléter : branche un cerveau en ligne et je l’écrirai pour toi.)'} Dis oui : j’ouvre LinkedIn avec le texte déjà collé. Tu relis, tu ajustes, tu publies.`, details: b.texte.split('\n'), donnees: { type: 'post', texte: b.texte } });
  }
  for (const p of aRepondre()) out.push({ cle: `linkedin:repondre:${p.nom}:${p.dernierContact || ''}`, titre: `C’est à toi de répondre à ${p.nom}`, resume: `${p.prochaineAction || 'Ce contact attend ta réponse.'}${p.entreprise ? ` (${p.entreprise})` : ''}`, details: [p.contexte || ''], donnees: { type: 'ouvrir', nom: p.nom, url: lienContact(p) || 'https://www.linkedin.com/messaging/' } });
  for (const p of aRelancer()) {
    const msg = await brouillonRelance(p);
    // Une adresse douteuse (anciennes données) n'est jamais utilisée : on passe par LinkedIn.
    const email = p.canal === 'email' && emailValide(p.email) ? p.email : null;
    out.push({ cle: `linkedin:relance:${p.nom}:${p.relancerApres}`, titre: `Relancer ${p.nom}${p.entreprise ? ` (${p.entreprise})` : ''}`, resume: `${email ? `Par email, à l’adresse ${email}. ` : ''}Ce contact t’a déjà répondu, et la date de relance est arrivée. Dis oui : je copie le message et j’ouvre ${email ? 'ton mail' : 'LinkedIn'}. Tu colles (Ctrl+V), tu relis, tu envoies toi-même.`, details: [...(email ? [`À : ${email}`, ''] : []), ...msg.split('\n')], donnees: { type: 'relance', nom: p.nom, texte: msg, email, relancerApres: p.relancerApres, url: lienContact(p) || `https://www.linkedin.com/search/results/people/?keywords=${encodeURIComponent(p.nom)}` } });
  }
  // Jamais deux cartes identiques dans un même lot (fiches en double dans prospects.json).
  const cles = new Set();
  return out.filter(c => !cles.has(c.cle) && cles.add(c.cle));
}

// ---------- Après ton oui : on revérifie, puis on ouvre et on copie (jamais on n'envoie ni ne publie) ----------
// Pourquoi une relance n'a plus lieu d'être (null = elle est toujours bonne).
function refusRelance(carte) {
  const d = carte.donnees || {};
  const { abime } = lireProspects();
  if (abime) return MSG_ABIMEE;
  const memes = prospects().filter(x => memeNom(x.nom, d.nom));
  const p = memes.find(x => x.aRepondu !== true) || memes[0];
  if (!p) return `${d.nom || 'Ce contact'} n’est plus dans tes contacts suivis.`;
  if (p.aRepondu !== true) return `${p.nom} ne t’a jamais répondu : je ne relance jamais dans ce cas.`;
  if (p.statut === 'clos') return `le suivi de ${p.nom} est clos.`;
  if (p.statut === 'a-repondre') return `c’est à toi de répondre à ${p.nom}, pas de relancer.`;
  const prevu = d.relancerApres ?? String(carte.cle || '').split(':').pop();
  if (p.relancerApres !== prevu || !dateOk(p.relancerApres) || p.relancerApres > jour()) return `la relance de ${p.nom} a déjà été faite ou reportée depuis cette carte.`;
  return null;
}
// Carte devenue sans objet (contact supprimé, déjà relancé, a répondu entre-temps) : le moteur la retire.
export function encoreValable(c) {
  const d = c.donnees || {};
  if (d.type !== 'relance' && d.type !== 'ouvrir') return true;
  if (listeAbimee()) return true; // fichier abîmé : on ne jette rien, agir refusera proprement
  if (d.type === 'relance') return !refusRelance(c);
  const p = prospects().find(x => memeNom(x.nom, d.nom));
  return !!p && p.statut === 'a-repondre';
}

// Ce qui s'est VRAIMENT passé, en français simple.
async function ouvrirEtCopier(url, texte) {
  try { const r = await systeme.ouvrir(url, texte ? { copier: texte } : {}); return { ouvert: !!r?.ouvert, copie: !!(texte && r?.copie) }; }
  catch { return { ouvert: false, copie: false }; }
}
function bilan({ ouvert, copie }, { quoi, adresse, aCopier, fin }) {
  if (ouvert && (copie || !aCopier)) return `J’ai ouvert ${quoi}${aCopier ? ' et copié le texte' : ''}. ${fin}`;
  if (ouvert) return `J’ai ouvert ${quoi}, mais je n’ai pas pu copier le texte : copie-le depuis la carte. ${fin}`;
  if (copie) return `Le texte est copié, mais je n’ai pas pu ouvrir ${quoi}. Ouvre-le toi-même : ${adresse}. ${fin}`;
  return `Je n’ai pas pu ouvrir ${quoi}${aCopier ? ' ni copier le texte' : ''}. Ouvre-le toi-même : ${adresse}${aCopier ? ', et copie le texte depuis la carte' : ''}. ${fin}`;
}

export async function agir(carte) {
  const d = carte.donnees || {};
  if (d.type === 'relance') {
    const refus = refusRelance(carte);
    // refuse : le moteur classe la carte « pas faite » avec ce message (pas de « Léo a fini », pas de leçon d'erreur).
    if (refus) return { message: `Je n’ai rien ouvert : ${refus}`, refuse: true };
    // Revérifiée ici aussi : une ancienne carte peut porter une adresse qui cache un autre destinataire.
    if (d.email && !emailValide(d.email)) return { message: `Je n’ai rien ouvert : l’adresse email de ${d.nom || 'ce contact'} n’est pas valide. Corrige-la dans tes contacts, puis redemande-moi la relance.`, refuse: true };
    const email = d.email || null;
    const url = email ? `mailto:${encodeURIComponent(email).replace('%40', '@')}?subject=${encodeURIComponent('Suite à notre échange')}&body=${encodeURIComponent(d.texte || '')}` : (urlLinkedin(d.url) || 'https://www.linkedin.com/messaging/');
    const r = await ouvrirEtCopier(url, d.texte);
    majProspect({ nom: d.nom, dernierContact: jour(), relancerApres: plusJours(14), note: 'relance préparée par Léo' });
    return { message: bilan(r, { quoi: email ? 'ton logiciel de mail' : 'LinkedIn', adresse: email || url, aCopier: true, fin: `Relis et envoie toi-même : je n’envoie rien. Prochaine relance possible dans 14 jours, seulement en cas de réponse.` }), ...r };
  }
  if (d.type === 'profil') {
    const url = urlLinkedin(d.url) || 'https://www.linkedin.com/in/me';
    const r = await ouvrirEtCopier(url, d.copie);
    return { message: bilan(r, { quoi: 'la page de ton profil', adresse: url, aCopier: !!d.copie, fin: d.copie ? 'Colle le texte (Ctrl+V) au bon endroit et enregistre.' : 'Fais le changement et enregistre.' }), ...r };
  }
  if (d.type === 'ouvrir') {
    const url = urlLinkedin(d.url) || 'https://www.linkedin.com/messaging/';
    const r = await ouvrirEtCopier(url);
    return { message: bilan(r, { quoi: 'LinkedIn', adresse: url, aCopier: false, fin: 'Tu réponds toi-même.' }), ...r };
  }
  // Post : on ouvre la fenêtre de rédaction de LinkedIn avec ton texte. Rien n'est publié.
  const url = 'https://www.linkedin.com/feed/?shareActive=true&text=' + encodeURIComponent(d.texte || '');
  const r = await ouvrirEtCopier(url, d.texte);
  return { message: bilan(r, { quoi: 'LinkedIn avec ton brouillon', adresse: 'https://www.linkedin.com/feed/', aCopier: true, fin: 'Rien n’est publié : relis, puis clique toi-même sur Publier quand il te plaît.' }), ...r };
}
