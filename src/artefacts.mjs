// Les artefacts de Léo, comme sur Claude : un document qu'il écrit (plan, rapport, README, page HTML…)
// s'ouvre à côté de la discussion, garde ses versions, se modifie en une phrase et s'enregistre dans le projet.
// Séance « Léo collègue », étape 3 : chaque discussion voit ses fichiers (créés ou modifiés ici), on peut les
// chercher, les renommer, les épingler, les ranger dans un projet, les télécharger et les mettre à la corbeille
// (gardée 30 jours, rien n'est effacé tout de suite).
import { mkdirSync, readFileSync, writeFileSync, existsSync, readdirSync, unlinkSync, statSync } from 'node:fs';
import { join } from 'node:path';
import { randomUUID } from 'node:crypto';
import { dossier, remplacer } from './store.mjs';
import { masquer } from './memoire.mjs';
import { enCours } from './sessions.mjs';
import { lire as lireProjet } from './projets.mjs';

const rep = () => { const d = join(dossier(), 'artefacts'); mkdirSync(d, { recursive: true }); return d; };
const repCorbeille = () => { const d = join(rep(), 'corbeille'); mkdirSync(d, { recursive: true }); return d; };
const ID_OK = /^[\w-]{6,20}$/;
const valider = id => { if (!ID_OK.test(String(id))) throw new Error('Artefact inconnu.'); return String(id); };
const f = id => join(rep(), valider(id) + '.json');
const fc = id => join(repCorbeille(), valider(id) + '.json');
// Écriture sûre : un fichier à moitié écrit ne remplace jamais le bon.
const ecrire = (chemin, a) => { const t = `${chemin}.${process.pid}.tmp`; writeFileSync(t, JSON.stringify(a)); remplacer(t, chemin); };
const sauver = a => ecrire(f(a.id), a);
// Une discussion : même forme que dans sessions.mjs.
export const SESSION_OK = /^[\w-]{6,40}$/;
export const CORBEILLE_JOURS = 30;

export const typeDe = c => /^\s*(<!doctype html|<html|<div|<section|<svg)/i.test(c) ? 'html' : 'md';
export const titreDe = (c, defaut = 'Document') => (/^#\s+(.+)$/m.exec(c)?.[1] || /<title>([^<]+)<\/title>/i.exec(c)?.[1] || /<h1[^>]*>([^<]+)</i.exec(c)?.[1] || defaut).replace(/[*_`]/g, '').trim().slice(0, 80);

// Le cerveau entoure parfois le document de ```markdown … ``` : on l'enlève.
export const nettoyer = c => String(c || '').replace(/^\s*```(?:markdown|md|html)?\s*\n([\s\S]*?)\n```\s*$/i, '$1').trim();

// deLeo : une page fabriquée par le code (un dessin animé) : ses textes sont déjà masqués, et masquer() abîmerait son programme.
export function creer({ contenu, titre, session = null, projet = null, consigne = '', meta = null, deLeo = false }) {
  contenu = deLeo ? String(contenu) : masquer(nettoyer(contenu));
  const t = new Date().toISOString();
  const a = { id: randomUUID().slice(0, 12), titre: titre || titreDe(contenu), type: typeDe(contenu), session, sessions: session ? [session] : [], projet, cree: t, modifie: t,
    versions: [{ contenu, quand: t, consigne: String(consigne).slice(0, 300), ...(session ? { session } : {}) }], ...(meta ? { meta } : {}) };
  sauver(a); return resume(a);
}
export function lire(id) { if (!existsSync(f(id))) throw new Error('Artefact introuvable.'); return JSON.parse(readFileSync(f(id), 'utf8')); }

// Les discussions qui ont créé ou modifié l'artefact (les anciens artefacts n'avaient que « session »).
const sessionsDe = a => [...new Set([a.session, ...(Array.isArray(a.sessions) ? a.sessions : []), ...(a.versions || []).map(v => v.session)].filter(Boolean))];
const modifieDe = a => a.modifie || a.versions?.at(-1)?.quand || a.cree;

// Chaque version note la discussion qui l'a écrite. Un titre choisi à la main n'est plus écrasé.
// session : la discussion en cours par défaut (une demande faite dans le chat). Un appel qui ne vient pas
// d'une demande dans le chat (réunion, mission d'agents…) passe null : aucune discussion n'est marquée « Modifié ici ».
export function nouvelleVersion(id, contenu, consigne = '', session = enCours(), { titre = '', meta = null, deLeo = false, groupe = false } = {}) {
  const a = lire(id), avant = a.versions.at(-1); contenu = deLeo ? String(contenu) : masquer(nettoyer(contenu));
  if (meta) a.meta = meta;
  const t = new Date().toISOString();
  // groupe : une suite de petits réglages (un curseur qu'on bouge) reste une seule version, sinon le fichier grossit à chaque geste.
  if (groupe && avant && avant.consigne === String(consigne).slice(0, 300) && a.versions.length > 1 && Date.parse(t) - Date.parse(avant.quand) < 30 * 60_000) a.versions.pop();
  a.versions.push({ contenu, quand: t, consigne: String(consigne).slice(0, 300), ...(session ? { session } : {}) });
  if (!a.titreManuel) a.titre = titre || titreDe(contenu, a.titre);
  a.type = typeDe(contenu); a.modifie = t;
  a.sessions = sessionsDe(a);
  sauver(a); return resume(a);
}

// Le genre de fichier, pour l'icône de la page.
export function categorie(a) {
  if (a.meta?.scenes) return 'animation';
  if (a.type === 'html') return 'page';
  const c = String(a.versions?.at(-1)?.contenu || '');
  const lignes = c.split('\n').filter(l => l.trim() && !/^\s*#/.test(l));
  if (lignes.length >= 2 && lignes.filter(l => /^\s*\|/.test(l)).length / lignes.length >= 0.6) return 'tableau';
  const code = [...c.matchAll(/```[^\n]*\n([\s\S]*?)```/g)].reduce((n, m) => n + m[1].length, 0);
  if (c.length && code / c.length >= 0.6) return 'code';
  return 'document';
}

// Ce que la page affiche. Jamais les identifiants des discussions.
export const resume = a => {
  const dernier = String(a.versions.at(-1)?.contenu || '');
  return { id: a.id, titre: a.titre, type: a.type, versions: a.versions.length, projet: a.projet ?? null,
    apercu: (a.type === 'html' ? (a.meta?.scenes ? a.meta.scenes.map(x => x.titre).join(' · ') : a.meta?.genre === 'visuel' ? 'Image à enregistrer' : 'Page animée') : dernier).replace(/[#*`>|_-]+/g, ' ').replace(/\s+/g, ' ').slice(0, 140),
    cree: a.cree, modifie: modifieDe(a), epingle: !!a.epingle, categorie: categorie(a) };
};

// Recherche simple, sans accents ni majuscules.
const simple = t => String(t || '').normalize('NFD').replace(/[\u0300-\u036f]/g, '').toLowerCase();
const tous = () => readdirSync(rep()).filter(x => x.endsWith('.json')).map(x => { try { return JSON.parse(readFileSync(join(rep(), x), 'utf8')); } catch { return null; } }).filter(a => a && a.id && Array.isArray(a.versions) && a.versions.length);

// Un dessin animé contient tout son programme : on cherche dans ses phrases, pas dans le code.
const texteCherche = a => (a.meta?.genre === 'dessin' ? (a.meta.scenario?.scenes || []).map(s => `${s.court} ${s.texte}`).join(' ') : a.versions.at(-1).contenu);

// session : les artefacts créés OU modifiés par cette discussion, avec lien 'cree' ou 'modifie'.
// q : tous les mots doivent être dans le titre ou la dernière version. Tri : épinglés d'abord, puis le plus récent.
export function liste({ projet, session, q } = {}) {
  if (session != null && !SESSION_OK.test(String(session))) throw new Error('Discussion inconnue.');
  const motsQ = simple(q).split(/\s+/).filter(Boolean).slice(0, 10);
  return tous()
    .filter(a => !projet || a.projet === projet)
    .filter(a => !session || sessionsDe(a).includes(session))
    .filter(a => { if (!motsQ.length) return true; const t = simple(a.titre + ' ' + texteCherche(a)); return motsQ.every(m => t.includes(m)); })
    .sort((a, b) => (b.epingle ? 1 : 0) - (a.epingle ? 1 : 0) || String(modifieDe(b)).localeCompare(String(modifieDe(a))))
    .map(a => session ? { ...resume(a), lien: a.session === session ? 'cree' : 'modifie' } : resume(a));
}

// Titre choisi à la main : texte simple, une ligne, 1 à 80 caractères.
export function nettoyerTitre(titre) {
  if (typeof titre !== 'string') throw new Error('Donne un nom en texte.');
  const t = titre.replace(/[\u0000-\u001f\u007f]+/g, ' ').replace(/[<>`*_#|]/g, '').replace(/\s+/g, ' ').trim();
  if (!t) throw new Error('Donne un titre.');
  if (t.length > 80) throw new Error('Titre trop long : 80 caractères au plus.');
  return t;
}
export function renommer(id, titre) { const a = lire(id); a.titre = nettoyerTitre(titre); a.titreManuel = true; sauver(a); return resume(a); }
export function epingler(id, oui = true) { const a = lire(id); a.epingle = !!oui; sauver(a); return resume(a); }
// projet vide = retirer du projet ; sinon le projet doit exister.
export function mettreDansProjet(id, projet) {
  const a = lire(id);
  if (projet == null || projet === '') a.projet = null;
  else { if (typeof projet !== 'string') throw new Error('Projet introuvable.'); lireProjet(projet); a.projet = projet; }
  sauver(a); return resume(a);
}

// Corbeille : le fichier part dans artefacts/corbeille (rien n'est effacé), on peut le remettre pendant 30 jours.
export function supprimer(id) {
  const a = lire(id); a.supprime = new Date().toISOString();
  ecrire(fc(id), a); unlinkSync(f(id));
  return { ok: true, id: a.id, titre: a.titre };
}
export function restaurer(id) {
  if (!existsSync(fc(id))) throw new Error('Cet artefact n’est pas dans la corbeille.');
  if (existsSync(f(id))) throw new Error('Cet artefact est déjà revenu.');
  const a = JSON.parse(readFileSync(fc(id), 'utf8')); delete a.supprime;
  sauver(a); unlinkSync(fc(id));
  return resume(a);
}
// session : seulement les fichiers de cette discussion (créés ou modifiés ici).
export function corbeille({ session } = {}) {
  if (session != null && !SESSION_OK.test(String(session))) throw new Error('Discussion inconnue.');
  purger(); // ce qui a plus de 30 jours part avant d'afficher la corbeille
  return readdirSync(repCorbeille()).filter(x => x.endsWith('.json') && ID_OK.test(x.slice(0, -5)))
    .map(x => { try { return JSON.parse(readFileSync(join(repCorbeille(), x), 'utf8')); } catch { return null; } })
    .filter(a => a && Array.isArray(a.versions) && a.versions.length)
    .filter(a => !session || sessionsDe(a).includes(session))
    .sort((a, b) => String(b.supprime || '').localeCompare(String(a.supprime || '')))
    .map(a => ({ ...resume(a), supprime: a.supprime || null, partLe: dateDepart(a.supprime) }));
}
// Combien de fichiers attendent dans la corbeille (de cette discussion, ou de ce projet), sans rien retirer :
// pour le lien « Corbeille (n) » du panneau. Ceux qui ont dépassé 30 jours ne comptent plus.
export function compteCorbeille({ session, projet } = {}, maintenant = Date.now()) {
  if (session != null && !SESSION_OK.test(String(session))) throw new Error('Discussion inconnue.');
  let noms = []; try { noms = readdirSync(repCorbeille()); } catch { return 0; }
  const limite = maintenant - CORBEILLE_JOURS * 864e5;
  return noms.filter(x => x.endsWith('.json') && ID_OK.test(x.slice(0, -5)))
    .map(x => { try { return JSON.parse(readFileSync(join(repCorbeille(), x), 'utf8')); } catch { return null; } })
    .filter(a => a && Array.isArray(a.versions) && a.versions.length && !(Date.parse(a.supprime) < limite))
    .filter(a => (!session || sessionsDe(a).includes(session)) && (!projet || a.projet === projet)).length;
}
// La date où un fichier de la corbeille partira pour de bon (30 jours après sa suppression).
export function dateDepart(supprime) { const t = Date.parse(supprime); return Number.isNaN(t) ? null : new Date(t + CORBEILLE_JOURS * 864e5).toISOString(); }
// Retire pour de bon ce qui est dans la corbeille depuis plus de 30 jours. Seulement des fichiers <id>.json de la corbeille.
export function purger(maintenant = Date.now()) {
  let retires = 0, noms = [];
  try { noms = readdirSync(repCorbeille()); } catch { return 0; }
  const limite = maintenant - CORBEILLE_JOURS * 864e5;
  for (const x of noms) {
    if (!x.endsWith('.json') || !ID_OK.test(x.slice(0, -5))) continue;
    const p = join(repCorbeille(), x);
    try {
      let quand = NaN; try { quand = Date.parse(JSON.parse(readFileSync(p, 'utf8')).supprime); } catch {}
      if (Number.isNaN(quand)) quand = statSync(p).mtimeMs;
      if (quand < limite) { unlinkSync(p); retires++; }
    } catch {}
  }
  return retires;
}

// Le nom du fichier en lettres simples (« Resume-ete.md ») : pour l'enregistrer sur le PC, et pour « filename »
// des vieux logiciels qui ne lisent pas les accents.
// Un papier (devis, CV, lettre… : ecrire/) se télécharge en Word ; un document technique reste en Markdown.
export const enWordAussi = a => a.type === 'md' && !!a.meta?.papier;
const finDe = a => (a.type === 'html' ? '.html' : enWordAussi(a) ? '.docx' : '.md');
export function nomFichier(a) {
  if (!enWordAussi(a) && /\bplan\b/i.test(a.titre)) return 'PLAN.md';
  if (/readme/i.test(a.titre)) return 'README.md';
  const base = a.titre.normalize('NFD').replace(/[\u0300-\u036f]/g, '').replace(/[^\w]+/g, '-').replace(/^-|-$/g, '').slice(0, 50) || 'document';
  return base + finDe(a);
}
// Le vrai titre, accents compris (« Résumé été.md »), pour « filename* » du téléchargement.
// Sans les signes interdits dans un nom de fichier (Windows compris).
export function nomAffiche(a) {
  if (!enWordAussi(a) && /\bplan\b/i.test(a.titre) || /readme/i.test(a.titre)) return nomFichier(a);
  const base = String(a.titre || '').normalize('NFC').replace(/[\\/:*?"<>|\u0000-\u001f\u007f]+/g, ' ').replace(/\s+/g, ' ').trim().replace(/^\.+|\.+$/g, '').slice(0, 80).trim() || 'document';
  return base + finDe(a);
}

// ---------- Dans le chat : « montre les fichiers de cette discussion » ----------
const MOT_FICHIERS = String.raw`(?:fichiers|documents|docs|artefacts|art[ée]facts)`;
const ICI = String.raw`(?:cette|la|notre)\s+(?:discussion|conversation|session)`;
export const RE_FICHIERS_DISCUSSION = new RegExp(String.raw`^\s*(?:` +
  String.raw`voir les fichiers(?:\s+de\s+${ICI})?` +
  String.raw`|(?:(?:montre|affiche|liste|donne|voir|vois|ouvre)(?:[- ]moi)?\s+|quels?\s+sont\s+)?(?:les|mes|nos|tes)\s+${MOT_FICHIERS}\s+(?:de|dans|pour|(?:faits?|cr[ée]{2}s?)\s+dans|d.)\s*${ICI}` +
  String.raw`|quels?\s+${MOT_FICHIERS}\s+(?:est-ce qu.)?(?:on\s+a|as[- ]tu|tu\s+as|j.ai|avons[- ]nous|vous\s+avez)\s+(?:faits?|cr[ée]{2}s?|g[ée]n[ée]r[ée]s?|[ée]crits?|produits?)\s+(?:ici|dans\s+${ICI})` +
  String.raw`)\s*[?.!]*\s*$`, 'iu');

// Un texte court pour le chat : titre, genre et nombre de versions.
export function texteDiscussion(session, { max = 8 } = {}) {
  let l = [];
  try { l = session ? liste({ session }) : []; } catch { l = []; }
  if (!l.length) return 'Aucun fichier dans cette discussion pour l’instant. Demande par exemple : « écris-moi un plan pour mon projet ».';
  const lignes = l.slice(0, max).map(x => `• ${x.epingle ? '★ ' : ''}${x.titre} — ${x.categorie || 'document'}, ${x.versions} version${x.versions > 1 ? 's' : ''}${x.lien === 'modifie' ? ' (modifié ici)' : ''}`);
  const plus = l.length > max ? `\n… et ${l.length - max} autre(s).` : '';
  return `Fichiers de cette discussion (${l.length}) :\n${lignes.join('\n')}${plus}`;
}
