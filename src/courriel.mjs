// Ta boîte mail, branchée par IMAP (Gmail, Outlook, Yahoo, Orange…) avec un « mot de passe d'application » :
// pas de projet Google à créer, pas de serveur intermédiaire. Léo peut :
//  - vérifier la connexion, lister les derniers mails (expéditeur, objet, date : jamais le contenu sans raison) ;
//  - déposer un BROUILLON (avec pièces jointes) dans ton dossier Brouillons. Il n'envoie jamais rien : c'est toi qui cliques sur Envoyer.
import tls from 'node:tls';
import { readFileSync, statSync } from 'node:fs';
import { basename } from 'node:path';
import { randomBytes } from 'node:crypto';
import { lireJson, ecrireJson } from './store.mjs';

export const FOURNISSEURS = {
  gmail: { nom: 'Gmail', hote: 'imap.gmail.com', motDePasse: 'https://myaccount.google.com/apppasswords', aide: 'Active la validation en 2 étapes sur ton compte Google, puis crée un « mot de passe d’application » (16 lettres) et colle-le ici. Ton vrai mot de passe Google ne sert pas.' },
  outlook: { nom: 'Outlook / Hotmail', hote: 'outlook.office365.com', motDePasse: 'https://account.live.com/proofs/AppPassword', aide: 'Active la vérification en deux étapes, crée un mot de passe d’application, colle-le ici.' },
  yahoo: { nom: 'Yahoo Mail', hote: 'imap.mail.yahoo.com', motDePasse: 'https://login.yahoo.com/account/security', aide: 'Dans Sécurité du compte, génère un mot de passe d’application et colle-le ici.' },
};
export const deviner = adresse => /@(gmail|googlemail)\./i.test(adresse) ? 'gmail' : /@(outlook|hotmail|live|msn)\./i.test(adresse) ? 'outlook' : /@yahoo\./i.test(adresse) ? 'yahoo' : null;
const reglage = () => lireJson('courriel.json', null);
export const etat = () => { const r = reglage(); return r ? { branche: true, adresse: r.adresse, fournisseur: r.fournisseur } : { branche: false }; };
export function oublier() { ecrireJson('courriel.json', null); }

// ---------- Un petit client IMAP (sans dépendance) ----------
class Imap {
  constructor(hote, port = 993) { this.hote = hote; this.port = port; this.n = 0; this.tampon = ''; this.attente = null; }
  ouvrir() {
    return new Promise((ok, ko) => {
      this.s = tls.connect({ host: this.hote, port: this.port, servername: this.hote, timeout: 20000 }, () => {});
      this.s.setEncoding('utf8');
      this.s.on('data', d => { this.tampon += d; this.verifier(); });
      this.s.on('error', e => { if (this.attente) this.attente.ko(e); else ko(e); });
      this.s.on('timeout', () => { const e = new Error('Le serveur mail ne répond pas.'); if (this.attente) this.attente.ko(e); else ko(e); this.s.destroy(); });
      this.attente = { fin: /^\* (OK|PREAUTH)/m, ok: () => ok(), ko };
    });
  }
  verifier() {
    if (!this.attente) return;
    const a = this.attente;
    if (a.suite && /^\+ /m.test(this.tampon)) { const s = a.suite; a.suite = null; this.tampon = ''; this.s.write(s); return; }
    const m = a.fin.exec(this.tampon);
    if (!m) return;
    const texte = this.tampon; this.tampon = ''; this.attente = null;
    if (a.tag && !new RegExp(`^${a.tag} OK`, 'm').test(texte)) return a.ko(new Error(/AUTHENTICATIONFAILED|Invalid credentials|LOGIN failed|authentication failed/i.test(texte) ? 'Adresse ou mot de passe d’application refusé.' : 'Le serveur a refusé : ' + (texte.split('\n').filter(l => l.startsWith(a.tag)).pop() || '').slice(0, 160)));
    a.ok(texte);
  }
  cmd(commande, suite = null) {
    const tag = 'L' + (++this.n);
    return new Promise((ok, ko) => { this.attente = { tag, fin: new RegExp(`^${tag} (OK|NO|BAD)`, 'm'), ok, ko, suite }; this.s.write(`${tag} ${commande}\r\n`); });
  }
  fermer() { try { this.s.write('Z LOGOUT\r\n'); this.s.end(); } catch {} }
}
const q = t => '"' + String(t).replace(/\\/g, '\\\\').replace(/"/g, '\\"') + '"';

async function session(fn, r = reglage()) {
  if (!r) throw Object.assign(new Error('Ta boîte mail n’est pas encore branchée.'), { code: 'NON_BRANCHE' });
  const c = new Imap(r.hote); await c.ouvrir();
  try { await c.cmd(`LOGIN ${q(r.adresse)} ${q(r.motDePasse)}`); return await fn(c); } finally { c.fermer(); }
}

export async function brancher(adresse, motDePasse, hote) {
  adresse = String(adresse || '').trim(); motDePasse = String(motDePasse || '').replace(/\s+/g, '');
  if (!/^[^@\s]+@[^@\s]+\.[a-z]{2,}$/i.test(adresse)) throw new Error('Adresse mail invalide.');
  if (motDePasse.length < 8) throw new Error('Colle le mot de passe d’application (16 lettres pour Gmail).');
  const fournisseur = deviner(adresse);
  hote = hote || FOURNISSEURS[fournisseur]?.hote;
  if (!hote || !/^[\w.-]+\.[a-z]{2,}$/i.test(hote)) throw new Error('Je ne connais pas ce fournisseur : indique le serveur IMAP (ex. imap.orange.fr).');
  const r = { adresse, motDePasse, hote, fournisseur: fournisseur || 'autre' };
  const brouillons = await session(async c => dossierBrouillons(c), r);
  ecrireJson('courriel.json', { ...r, brouillons });
  return { adresse, fournisseur: r.fournisseur, brouillons };
}
async function dossierBrouillons(c) {
  const l = await c.cmd('LIST "" "*"');
  const lignes = l.split(/\r?\n/).filter(x => x.startsWith('* LIST'));
  const nom = x => (/"([^"]+)"\s*$/.exec(x)?.[1] || x.split(' ').pop());
  return nom(lignes.find(x => /\\Drafts/i.test(x)) || lignes.find(x => /brouillon|draft/i.test(x)) || 'Drafts');
}

// Les derniers mails reçus : expéditeur, objet, date (en-têtes seulement).
export async function derniers(max = 15) {
  return session(async c => {
    const s = await c.cmd('SELECT INBOX'); const total = Number(/\* (\d+) EXISTS/.exec(s)?.[1] || 0);
    if (!total) return [];
    const r = await c.cmd(`FETCH ${Math.max(1, total - max + 1)}:${total} (BODY.PEEK[HEADER.FIELDS (FROM SUBJECT DATE)])`);
    return r.split(/\r?\n(?=\* \d+ FETCH)/).map(b => ({ de: deco(/^From:\s*(.+)$/mi.exec(b)?.[1] || ''), objet: deco(/^Subject:\s*(.+)$/mi.exec(b)?.[1] || ''), date: /^Date:\s*(.+)$/mi.exec(b)?.[1]?.trim() || '' })).filter(x => x.de).reverse();
  });
}
const deco = t => String(t).replace(/=\?([\w-]+)\?([BQ])\?([^?]*)\?=/gi, (_, cs, e, v) => { try { return e.toUpperCase() === 'B' ? Buffer.from(v, 'base64').toString('utf8') : v.replace(/_/g, ' ').replace(/=([0-9A-F]{2})/gi, (m, h) => String.fromCharCode(parseInt(h, 16))); } catch { return v; } }).trim();

// ---------- Brouillon avec pièces jointes ----------
const enc = t => /^[\x20-\x7e]*$/.test(t) ? t : `=?UTF-8?B?${Buffer.from(t).toString('base64')}?=`;
const b64 = buf => buf.toString('base64').replace(/.{1,76}/g, '$&\r\n');
const MIME = { pdf: 'application/pdf', png: 'image/png', jpg: 'image/jpeg', jpeg: 'image/jpeg', docx: 'application/vnd.openxmlformats-officedocument.wordprocessingml.document', xlsx: 'application/vnd.openxmlformats-officedocument.spreadsheetml.sheet', pptx: 'application/vnd.openxmlformats-officedocument.presentationml.presentation', zip: 'application/zip', txt: 'text/plain', mp4: 'video/mp4' };
export function mime({ de, a, objet, corps, pieces = [] }) {
  const f = randomBytes(12).toString('hex');
  const tete = [`From: ${de}`, a ? `To: ${a}` : null, `Subject: ${enc(objet || '')}`, `Date: ${new Date().toUTCString()}`, 'MIME-Version: 1.0', `Content-Type: multipart/mixed; boundary="${f}"`].filter(Boolean).join('\r\n');
  let m = `${tete}\r\n\r\n--${f}\r\nContent-Type: text/plain; charset=UTF-8\r\nContent-Transfer-Encoding: base64\r\n\r\n${b64(Buffer.from(String(corps || '').replace(/\r?\n/g, '\r\n')))}`;
  for (const p of pieces) {
    const nom = basename(p), ext = nom.split('.').pop().toLowerCase();
    m += `\r\n--${f}\r\nContent-Type: ${MIME[ext] || 'application/octet-stream'}; name="${enc(nom)}"\r\nContent-Disposition: attachment; filename*=UTF-8''${encodeURIComponent(nom)}\r\nContent-Transfer-Encoding: base64\r\n\r\n${b64(readFileSync(p))}`;
  }
  return m + `\r\n--${f}--\r\n`;
}
export async function brouillon({ a, objet, corps, pieces = [] }) {
  const r = reglage(); if (!r) throw Object.assign(new Error('Ta boîte mail n’est pas encore branchée.'), { code: 'NON_BRANCHE' });
  const total = pieces.reduce((t, p) => t + statSync(p).size, 0);
  if (total > 24 * 1024 * 1024) throw new Error('Les pièces jointes dépassent 24 Mo : Gmail les refusera. Mets plutôt un lien.');
  const message = mime({ de: r.adresse, a, objet, corps, pieces });
  const taille = Buffer.byteLength(message);
  await session(async c => c.cmd(`APPEND ${q(r.brouillons || 'Drafts')} (\\Draft \\Seen) {${taille}}`, message + '\r\n'), r);
  return { dossier: r.brouillons, adresse: r.adresse };
}
