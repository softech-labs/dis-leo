// Messages programmés (WhatsApp d'abord) : Léo prépare, et à l'heure dite il ouvre la discussion
// avec le texte déjà prêt et copié. TOI tu cliques sur Envoyer. WhatsApp interdit l'envoi
// automatique depuis un compte personnel : c'est ce qui protège ton numéro d'un blocage.
import { lireJson, ecrireJson } from '../store.mjs';

export const besoinReseau = false;
const F = 'messages-programmes.json';
export const liste = () => lireJson(F, []);
const JOURS = ['dimanche', 'lundi', 'mardi', 'mercredi', 'jeudi', 'vendredi', 'samedi'];

// « demain à 9h », « vendredi 18h30 », « ce soir », « dans 2 heures », « le 24/12 à 8h »
export function lireQuand(t, maintenant = new Date()) {
  const d = new Date(maintenant); d.setSeconds(0, 0);
  const dans = /dans\s+(\d+)\s*(min|minute|h|heure)/i.exec(t);
  if (dans) return new Date(d.getTime() + Number(dans[1]) * (/^h/i.test(dans[2]) ? 3600e3 : 60e3));
  const date = /\b(\d{1,2})\/(\d{1,2})(?:\/(\d{2,4}))?/.exec(t);
  if (date) { d.setMonth(Number(date[2]) - 1, Number(date[1])); if (date[3]) d.setFullYear(Number(date[3].length === 2 ? '20' + date[3] : date[3])); }
  else if (/apr[eè]s-demain/i.test(t)) d.setDate(d.getDate() + 2);
  else if (/demain/i.test(t)) d.setDate(d.getDate() + 1);
  else { const j = JOURS.findIndex(x => new RegExp(`\\b${x}\\b`, 'i').test(t)); if (j >= 0) d.setDate(d.getDate() + (((j - d.getDay()) + 7) % 7 || 7)); }
  const h = /(\d{1,2})\s*(?:h|:)\s*(\d{2})?/i.exec(t.replace(/\b\d{1,2}\/\d{1,2}(\/\d{2,4})?/, ''));
  if (h) d.setHours(Math.min(23, Number(h[1])), Number(h[2] || 0));
  else if (/soir/i.test(t)) d.setHours(19, 0); else if (/midi/i.test(t)) d.setHours(12, 0); else if (/matin/i.test(t)) d.setHours(9, 0);
  else if (!dans) d.setHours(9, 0);
  if (d <= maintenant) d.setDate(d.getDate() + 1);
  return d;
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
