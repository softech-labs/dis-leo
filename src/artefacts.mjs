// Les artefacts de Léo, comme sur Claude : un document qu'il écrit (plan, rapport, README, page HTML…)
// s'ouvre à côté de la discussion, garde ses versions, se modifie en une phrase et s'enregistre dans le projet.
import { mkdirSync, readFileSync, writeFileSync, existsSync, readdirSync } from 'node:fs';
import { join } from 'node:path';
import { randomUUID } from 'node:crypto';
import { dossier } from './store.mjs';
import { masquer } from './memoire.mjs';

const rep = () => { const d = join(dossier(), 'artefacts'); mkdirSync(d, { recursive: true }); return d; };
const f = id => { if (!/^[\w-]{6,20}$/.test(String(id))) throw new Error('Artefact inconnu.'); return join(rep(), id + '.json'); };
export const typeDe = c => /^\s*(<!doctype html|<html|<div|<section|<svg)/i.test(c) ? 'html' : 'md';
export const titreDe = (c, defaut = 'Document') => (/^#\s+(.+)$/m.exec(c)?.[1] || /<title>([^<]+)<\/title>/i.exec(c)?.[1] || /<h1[^>]*>([^<]+)</i.exec(c)?.[1] || defaut).replace(/[*_`]/g, '').trim().slice(0, 80);

// Le cerveau entoure parfois le document de ```markdown … ``` : on l'enlève.
export const nettoyer = c => String(c || '').replace(/^\s*```(?:markdown|md|html)?\s*\n([\s\S]*?)\n```\s*$/i, '$1').trim();

export function creer({ contenu, titre, session = null, projet = null, consigne = '', meta = null }) {
  contenu = masquer(nettoyer(contenu));
  const a = { id: randomUUID().slice(0, 12), titre: titre || titreDe(contenu), type: typeDe(contenu), session, projet, cree: new Date().toISOString(), versions: [{ contenu, quand: new Date().toISOString(), consigne: String(consigne).slice(0, 300) }], ...(meta ? { meta } : {}) };
  writeFileSync(f(a.id), JSON.stringify(a)); return resume(a);
}
export function lire(id) { if (!existsSync(f(id))) throw new Error('Artefact introuvable.'); return JSON.parse(readFileSync(f(id), 'utf8')); }
export function nouvelleVersion(id, contenu, consigne = '') {
  const a = lire(id); contenu = masquer(nettoyer(contenu));
  a.versions.push({ contenu, quand: new Date().toISOString(), consigne: String(consigne).slice(0, 300) });
  a.titre = titreDe(contenu, a.titre); a.type = typeDe(contenu);
  writeFileSync(f(id), JSON.stringify(a)); return resume(a);
}
export const resume = a => ({ id: a.id, titre: a.titre, type: a.type, versions: a.versions.length, projet: a.projet, apercu: (a.type === 'html' ? (a.meta?.scenes ? a.meta.scenes.map(x => x.titre).join(' · ') : 'Page animée') : a.versions.at(-1).contenu).replace(/[#*`>|_-]+/g, ' ').replace(/\s+/g, ' ').slice(0, 140) });
export function liste({ projet, session } = {}) {
  return readdirSync(rep()).filter(x => x.endsWith('.json')).map(x => { try { return JSON.parse(readFileSync(join(rep(), x), 'utf8')); } catch { return null; } })
    .filter(a => a && (!projet || a.projet === projet) && (!session || a.session === session)).sort((a, b) => b.cree.localeCompare(a.cree)).map(resume);
}
export function nomFichier(a) {
  if (/\bplan\b/i.test(a.titre)) return 'PLAN.md'; if (/readme/i.test(a.titre)) return 'README.md';
  return a.titre.normalize('NFD').replace(/[̀-ͯ]/g, '').replace(/[^\w]+/g, '-').replace(/^-|-$/g, '').slice(0, 50) + (a.type === 'html' ? '.html' : '.md');
}
