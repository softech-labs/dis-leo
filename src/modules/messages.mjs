// Messages programmés (WhatsApp d'abord) : Léo prépare, et à l'heure dite il ouvre la discussion
// avec le texte déjà prêt et copié. TOI tu cliques sur Envoyer. WhatsApp interdit l'envoi
// automatique depuis un compte personnel : c'est ce qui protège ton numéro d'un blocage.
import { lireJson, ecrireJson } from '../store.mjs';

export const besoinReseau = false;
const F = 'messages-programmes.json';
export const liste = () => lireJson(F, []);
const JOURS = ['dimanche', 'lundi', 'mardi', 'mercredi', 'jeudi', 'vendredi', 'samedi'];

// Une heure dite clairement (séance 25). Comptent : « à / vers / pour / dès 18h », « 18h30 », « 18:30 », « 18h » collé
// et isolé. Ne comptent pas : « 2 hamburgers », « 1h de sport » (une durée), « 18 h » tout seul.
// Renvoie { h, m, index, fin } ou null.
export function lireHeure(t) {
  const s = String(t || '');
  const pre = /(?<![\p{L}\d])(?:[àa]|vers|pour|d[èe]s)\s+(\d{1,2})\s*(?:h|:)\s*(\d{2})?(?![\p{L}\d])/iu.exec(s);
  const net = /(?<![\p{L}\d:/])(\d{1,2})(?:\s*h\s*(\d{2})|:(\d{2}))(?![\p{L}\d])/iu.exec(s);
  const colle = /(?<![\p{L}\d:/])(?<!(?:pendant|durant|en|de|d['’])\s+)(\d{1,2})h(?![\p{L}\d])(?!\s+(?:de|d['’]))/iu.exec(s);
  const m = [pre, net, colle].filter(Boolean).sort((a, b) => a.index - b.index)[0];
  if (!m) return null;
  const h = Number(m[1]), mn = Number(m[2] || m[3] || 0);
  if (h > 23 || mn > 59) return null;
  return { h, m: mn, index: m.index, fin: m.index + m[0].length };
}

// « demain à 9h », « vendredi 18h30 », « ce soir », « dans 2 heures », « le 24/12 à 8h ».
// Renvoie { date, passe, heureDite, proposition } :
// - une date sans année déjà passée → l'année suivante (jamais « +1 jour » quand une date est donnée) ;
// - « à 8h » tout court déjà passé → demain ; « aujourd'hui à 8h » (ou une date avec année) déjà passé → passe = true,
//   proposition = le lendemain à la même heure (rien ne se déclenche tout de suite).
export function lireQuandDetail(t, maintenant = new Date()) {
  t = String(t || '');
  const d = new Date(maintenant); d.setSeconds(0, 0);
  const dans = /dans\s+(\d+)\s*(min|minute|h|heure)/i.exec(t);
  if (dans) { const x = new Date(d.getTime() + Number(dans[1]) * (/^h/i.test(dans[2]) ? 3600e3 : 60e3)); return { date: x, passe: false, heureDite: true, proposition: x }; }
  const date = /(?<![\d/])(\d{1,2})\/(\d{1,2})(?:\/(\d{2,4}))?(?![\d/])/.exec(t);
  let jour = null, annee = false;
  if (date) {
    jour = 'date';
    if (date[3]) { d.setFullYear(Number(date[3].length === 2 ? '20' + date[3] : date[3])); annee = true; }
    d.setMonth(Number(date[2]) - 1, Number(date[1]));
  }
  else if (/apr[eè]s-demain/i.test(t)) { d.setDate(d.getDate() + 2); jour = 'autre'; }
  else if (/demain/i.test(t)) { d.setDate(d.getDate() + 1); jour = 'autre'; }
  else if (/aujourd.\s?hui|ce soir|ce matin|cet apr[eè]s-midi|ce midi|cette nuit/i.test(t)) jour = 'aujourdhui';
  else { const j = JOURS.findIndex(x => new RegExp(`\\b${x}\\b`, 'i').test(t)); if (j >= 0) { d.setDate(d.getDate() + (((j - d.getDay()) + 7) % 7 || 7)); jour = 'autre'; } }
  const h = lireHeure(t.replace(/(?<![\d/])\d{1,2}\/\d{1,2}(?:\/\d{2,4})?/g, m => ' '.repeat(m.length)));
  let heureDite = true;
  if (h) d.setHours(h.h, h.m);
  else if (/soir/i.test(t)) d.setHours(19, 0); else if (/midi/i.test(t)) d.setHours(12, 0); else if (/matin/i.test(t)) d.setHours(9, 0);
  else { d.setHours(9, 0); heureDite = false; }
  const memeJour = x => x.toDateString() === new Date(maintenant).toDateString();
  let passe = false;
  if (d <= maintenant) {
    if (jour === 'date' && !annee && !memeJour(d)) d.setFullYear(d.getFullYear() + 1);
    else if (jour === null) d.setDate(d.getDate() + 1);
    else passe = true;
  }
  const proposition = new Date(d);
  if (passe) { proposition.setFullYear(new Date(maintenant).getFullYear(), new Date(maintenant).getMonth(), new Date(maintenant).getDate() + 1); }
  return { date: d, passe, heureDite, proposition };
}

// Compatibilité (messages WhatsApp) : une heure déjà passée n'est jamais déclenchée tout de suite.
export function lireQuand(t, maintenant = new Date()) {
  const q = lireQuandDetail(t, maintenant);
  return q.passe ? q.proposition : q.date;
}

export function lirePhrase(t) {
  const texte = /[:«"](.+)$/s.exec(t)?.[1]?.replace(/[»"]\s*$/, '').trim();
  const numero = /(\+?\d[\d\s]{7,16}\d)/.exec(t)?.[1]?.replace(/\s/g, '');
  const dest = /(?:^|\s)(?:à|a|pour)\s+([A-ZÀ-Ü][\wÀ-ÿ'-]+(?:\s+[A-ZÀ-Ü][\wÀ-ÿ'-]+)?)/.exec(t.split(/[:«"]/)[0].replace(/(?:^|\s)(?:à|a)\s+\d+\s*h\S*/g, ' '))?.[1];
  const statut = /statut|status/i.test(t);
  return { canal: 'whatsapp', statut, destinataire: statut ? 'mon statut' : dest || null, numero: numero || null, texte: texte || null, quand: lireQuand(t.split(/[:«"]/)[0]).toISOString() };
}

export function proposer(m) {
  if (!m.texte) throw new Error('Il me manque le texte du message. Écris par exemple : « programme un message WhatsApp à Paul demain à 9h : Bonjour Paul… »');
  const q = new Date(m.quand);
  const quand = q.toLocaleString('fr-FR', { weekday: 'long', day: 'numeric', month: 'long', hour: '2-digit', minute: '2-digit' });
  return { module: 'messages', cle: `msg:${m.destinataire}:${m.quand}:${m.texte.slice(0, 30)}`, titre: m.statut ? `Statut WhatsApp ${quand}` : `WhatsApp à ${m.destinataire || 'ton contact'} · ${quand}`,
    resume: `À l’heure dite, je te préviens, j’ouvre ${m.statut ? 'tes statuts' : 'la discussion'} dans WhatsApp Web avec le texte prêt (et copié). Toi, tu cliques sur Envoyer.${!m.numero && !m.statut ? ' Sans numéro, tu choisiras le contact toi-même.' : ''}`,
    details: [m.texte], donnees: m };
}

export async function preparer() { return []; }
export async function agir(carte) {
  const l = liste(); l.push({ ...carte.donnees, id: Date.now().toString(36), etat: 'programme' }); ecrireJson(F, l);
  return { message: `C’est programmé pour ${new Date(carte.donnees.quand).toLocaleString('fr-FR', { weekday: 'long', hour: '2-digit', minute: '2-digit' })}. Garde Léo ouvert (ou lancé au démarrage).` };
}

export const lien = m => m.statut ? 'https://web.whatsapp.com/' : m.numero ? `https://web.whatsapp.com/send?phone=${encodeURIComponent(m.numero.replace(/^\+/, ''))}&text=${encodeURIComponent(m.texte)}` : 'https://web.whatsapp.com/';

// Appelé chaque minute par le planificateur.
export async function echeances(maintenant = new Date(), { ouvrir } = {}) {
  // Les rappels (séance 25) passent par le même tic : ils écrivent seulement un rapport, rien ne s'ouvre.
  try { (await import('./rappels.mjs')).echeances(maintenant); } catch {}
  const l = liste(); const dus = l.filter(m => m.etat === 'programme' && new Date(m.quand) <= maintenant);
  if (!dus.length) return [];
  ouvrir = ouvrir || (await import('../navigateur.mjs')).ouvrir;
  for (const m of dus) {
    try { ouvrir(lien(m), { copier: m.texte }); } catch {}
    m.etat = 'ouvert';
    const r = lireJson('rapports.json', []); r.unshift({ routine: 'Message programmé', quand: new Date().toISOString(), texte: `C’est l’heure : ${m.statut ? 'ton statut WhatsApp' : `ton message à ${m.destinataire || 'ton contact'}`}. WhatsApp Web est ouvert et le texte est copié${m.numero ? ' et déjà dans la zone de message' : ''}. Relis, puis clique sur Envoyer.`, lu: false }); ecrireJson('rapports.json', r.slice(0, 30));
  }
  ecrireJson(F, l);
  return dus;
}
