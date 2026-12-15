// LinkedIn, en mode expert mais propre : Léo prépare (posts, relances, messages, profil),
// TOI tu cliques sur Envoyer / Publier. Pas d'automatisation de clics, de likes ou
// d'invitations : LinkedIn l'interdit et suspend les comptes qui le font.
// Règle d'or : on ne relance JAMAIS quelqu'un qui n'a jamais répondu.
import { execFile } from 'node:child_process';
import { rediger } from '../ia.mjs';
import { profil, nomUtilisateur, prenomUtilisateur, avecDe } from '../profil.mjs';
import { cartes, lireJson, ecrireJson } from '../store.mjs';

export const besoinReseau = false;
const jour = (d = new Date()) => d.toLocaleDateString('sv-SE');
const plusJours = (n, d = new Date()) => jour(new Date(d.getTime() + n * 864e5));

// ---------- Prospects ----------
export const prospects = () => lireJson('prospects.json', []);
export function majProspect(p) {
  if (!p?.nom) throw new Error('Il faut le nom du contact.');
  const l = prospects();
  const i = l.findIndex(x => x.nom.toLowerCase() === p.nom.toLowerCase());
  const champs = ['nom', 'entreprise', 'role', 'aRepondu', 'dernierContact', 'relancerApres', 'statut', 'contexte', 'prochaineAction', 'canal', 'email', 'url', 'historique'];
  const propre = Object.fromEntries(Object.entries(p).filter(([k]) => champs.includes(k)));
  if (i >= 0) l[i] = { ...l[i], ...propre, historique: [...(l[i].historique || []), ...(p.note ? [`${jour()} : ${p.note}`] : [])] };
  else l.push({ aRepondu: false, statut: 'actif', canal: 'linkedin', historique: p.note ? [`${jour()} : ${p.note}`] : [], ...propre });
  ecrireJson('prospects.json', l);
  return i >= 0 ? l[i] : l[l.length - 1];
}

// Qui relancer aujourd'hui ? Uniquement ceux qui ont déjà répondu, quand la date est passée.
export function aRelancer(aujourdhui = jour()) {
  return prospects().filter(p => p.aRepondu === true && p.relancerApres && p.relancerApres <= aujourdhui && !['clos', 'a-repondre'].includes(p.statut));
}
export const aRepondre = () => prospects().filter(p => p.statut === 'a-repondre');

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
  const t = await rediger(`Écris un message LinkedIn court (60 à 90 mots), en français, ${descriptionAuteur(moi)} à ${p.nom}${p.role ? `, ${p.role}` : ''}${p.entreprise ? ` chez ${p.entreprise}` : ''}.
Contexte de l’échange : ${p.contexte || 'non précisé'}.
Objectif : ${p.prochaineAction || 'relancer la conversation'}.
Méthode : pas de vente directe ; une seule question précise qui l’aide à mesurer son problème, pour qu’il demande lui-même de l’aide. Ton humain, vouvoiement, pas de flatterie, aucun chiffre inventé. ${prenom ? `Signe « ${prenom} ».` : 'Ne signe pas : l’utilisateur ajoutera son nom.'}`, { repli: null });
  return t?.trim() || gabaritRelance(p);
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
  const texte = await rediger(`Écris un post LinkedIn en français, à la première personne, 120 à 180 mots, sur ${angle}.
Ton humain et direct, phrases courtes, pas de jargon creux, pas d’emoji en série, pas de formule du type « dans un monde où ».
Une accroche forte en première ligne, une idée concrète, une question finale pour faire réagir, 3 hashtags maximum.
N’invente aucun chiffre ni client : si un détail manque, mets [à compléter].
${contexte}`, { repli: null });
  return { texte: texte?.trim() || gabarit(p, angle), angle, ia: !!texte };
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
export async function preparer(opts = {}) {
  const out = [];
  if (opts.profil) return conseilsProfil();
  if (!opts.seulementRelances) {
    const b = await brouillon(opts);
    out.push({ cle: `linkedin:post:${jour()}:${b.angle}`, titre: 'Brouillon de post LinkedIn', resume: `Angle : ${b.angle}.${b.ia ? '' : ' (Gabarit à compléter : branche un cerveau en ligne et je l’écrirai pour toi.)'} Dis oui : j’ouvre LinkedIn avec le texte déjà collé. Tu relis, tu ajustes, tu publies.`, details: b.texte.split('\n'), donnees: { type: 'post', texte: b.texte } });
  }
  for (const p of aRepondre()) out.push({ cle: `linkedin:repondre:${p.nom}:${p.dernierContact || ''}`, titre: `C’est à toi de répondre à ${p.nom}`, resume: `${p.prochaineAction || 'Il attend ta réponse.'} (${p.entreprise || ''})`, details: [p.contexte || ''], donnees: { type: 'ouvrir', nom: p.nom, url: p.url || 'https://www.linkedin.com/messaging/' } });
  for (const p of aRelancer()) {
    const msg = await brouillonRelance(p);
    const email = p.canal === 'email' && p.email;
    out.push({ cle: `linkedin:relance:${p.nom}:${p.relancerApres}`, titre: `Relancer ${p.nom}${p.entreprise ? ` (${p.entreprise})` : ''}`, resume: `${email ? 'Par email. ' : ''}Il t’a déjà répondu, et la date de relance est arrivée. Dis oui : je copie le message et j’ouvre ${email ? 'ton mail' : 'LinkedIn'}. Tu colles (Ctrl+V), tu relis, tu envoies.`, details: msg.split('\n'), donnees: { type: 'relance', nom: p.nom, texte: msg, email: email || null, url: p.url || `https://www.linkedin.com/search/results/people/?keywords=${encodeURIComponent(p.nom)}` } });
  }
  return out;
}

import { ouvrir } from '../navigateur.mjs';
function ouvrirEtCopier(url, texte) { if (process.platform === 'win32') ouvrir(url, { copier: texte }); }

export async function agir(carte) {
  const d = carte.donnees;
  if (d.type === 'relance') {
    const url = d.email ? `mailto:${d.email}?subject=${encodeURIComponent('Suite à notre échange')}&body=${encodeURIComponent(d.texte)}` : d.url;
    ouvrirEtCopier(url, d.texte);
    majProspect({ nom: d.nom, dernierContact: jour(), relancerApres: plusJours(14), note: 'relance préparée par Léo' });
    return { message: `Message copié. ${d.email ? 'Ton mail est ouvert avec le texte.' : 'Ouvre la conversation avec ' + d.nom + ', colle (Ctrl+V) et envoie.'} Prochaine relance possible dans 14 jours, seulement s’il répond.` };
  }
  if (d.type === 'profil') { ouvrirEtCopier(d.url, d.copie); return { message: 'Page ouverte, le texte est copié : colle-le (Ctrl+V) au bon endroit.' }; }
  if (d.type === 'ouvrir') { ouvrirEtCopier(d.url); return { message: 'LinkedIn est ouvert.' }; }
  ouvrirEtCopier('https://www.linkedin.com/feed/?shareActive=true&text=' + encodeURIComponent(d.texte), d.texte);
  return { message: 'LinkedIn est ouvert avec ton brouillon (aussi copié). Relis-le et clique sur Publier quand il te plaît.' };
}
