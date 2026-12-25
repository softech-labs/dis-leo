// « Je retiens ? » : après avoir expliqué un papier, Léo propose d'en garder l'utile. Rien n'est gardé sans un clic,
// et la liste est montrée AVANT : chaque ligne se décoche. Salaire, santé et numéros d'identité sont décochés d'avance.
// Tout reste sur le PC (papiers-retenus.json) : ce fichier n'est jamais mis dans ce qu'un cerveau en ligne reçoit.
// Chaque papier garde son nom, son chemin et sa date, pour retrouver l'original. Tout est écrit par le code, sans cerveau.
import { randomUUID } from 'node:crypto';
import { lireJson, ecrireJson } from '../store.mjs';
import { masquerSecrets } from '../memoire.mjs';

const FICHIER = 'papiers-retenus.json', MAX_LIGNES = 24, MAX_PAPIERS = 300;
const court = (t, n) => { t = String(t || '').replace(/\s+/g, ' ').trim(); return t.length > n ? t.slice(0, n - 1) + '…' : t; };
const lire = () => { const x = lireJson(FICHIER, {}); return { papiers: Array.isArray(x?.papiers) ? x.papiers : [], non: Array.isArray(x?.non) ? x.non : [] }; };
export const papiers = () => lire().papiers;

// ---------- Ce qui est décoché d'avance ----------
const SANTE_SORTE = /analyses de santé|ordonnance/, PAIE_SORTE = /paie/;
const mot = s => new RegExp(`(?<![\\p{L}])(?:${s})(?![\\p{L}])`, 'iu');
const SANTE = mot('santé|m[ée]dic\\p{L}*|m[ée]decin|maladies?|malade|diagnostic|traitements?|vaccin\\p{L}*|allergi\\p{L}*|groupe sanguin|h[ôo]pital|clinique|chirurgi\\p{L}*|grossesse|enceinte|handicap\\p{L}*|invalidit[ée]|patiente?|arr[êe]t de travail|glyc[ée]mie|h[ée]moglobine|cholest[ée]rol|tension art[ée]rielle');
const SALAIRE = mot('salaires?|salariale?|r[ée]mun[ée]r\\p{L}*|brut|net [àa] payer|net imposable|primes?|cotisations?|retenues?|indemnit[ée]s?|traitement mensuel|solde de tout compte');
const IDENTITE = mot('passeport|cni|c\\.n\\.i\\.?|carte (?:nationale|d.identit[ée]|de s[ée]jour|vitale|consulaire)|titre de s[ée]jour|identit[ée]|s[ée]curit[ée] sociale|cnps|nas|nir|niu|contribuable|identifiant|matricule|permis|visa|num[ée]ro fiscal|iban|rib|compte bancaire|n[ée]e? (?:le|en|[àa])|date de naissance|lieu de naissance|naissance');
export function sensible({ nom, valeur }, sorte) {
  const t = `${nom} ${valeur}`;
  if (SANTE_SORTE.test(sorte || '') || SANTE.test(t)) return 'santé';
  if (SALAIRE.test(t) || PAIE_SORTE.test(sorte || '') && /\d[\d \u00a0\u202f.,]{3,}/.test(valeur) && !/^(?:Période|Fait|Depuis|Date)/.test(nom)) return 'salaire';
  if (IDENTITE.test(t) || /(?<![\d,.])(?:\p{Lu}{1,3}[ -]?)?\d{7,}(?![\d,.])/u.test(valeur)) return 'numéro personnel';
  return null;
}

// ---------- Les lignes qu'on peut garder ----------
const ESSENTIEL = new Set(['Type de document', 'Personne', 'Poste', 'Période', 'Depuis', 'Montant', 'Montants', 'À faire', 'Fait', 'Signé par']);
const plat = t => String(t).toLowerCase().normalize('NFD').replace(/[^a-z0-9]/g, '');
// fiche : celle de fiche.mjs ; blocs : le texte du papier, pour les lignes « Nom : valeur » qu'elle n'a pas prises.
export function lignesDe(fiche, blocs = []) {
  const l = [], vus = [];
  const poser = (nom, valeur, essentiel) => {
    const entier = `${nom} : ${valeur}`; if (masquerSecrets(entier) !== entier) return; // mot de passe, code, carte, IBAN : jamais proposé
    nom = court(nom, 50); valeur = court(valeur, 200); const p = plat(valeur);
    if (!p || /^\W*$/.test(valeur) || vus.some(x => x === p || p.length > 5 && x.includes(p)) || l.length >= MAX_LIGNES) return;
    vus.push(p); const s = sensible({ nom, valeur }, fiche.sorte); l.push({ nom, valeur, essentiel, ...(s ? { sensible: s } : {}) });
  };
  if (fiche.sorte) poser('Type de document', fiche.sorte.replace(/^une? /, ''), true);
  for (const c of fiche.champs) for (const v of [].concat(c.valeur)) {
    const m = c.nom === 'Montants' && /^([^|:\d]{3,40}?)\s*[|:]\s*(.+)$/.exec(v); // « Net à payer : 144 000 FCFA » : son vrai nom
    m ? poser(m[1], m[2].replace(/\s*\|\s*/g, ', '), true) : poser(c.nom, String(v).replace(/\s*\|\s*/g, ', '), ESSENTIEL.has(c.nom));
  }
  for (const b of blocs) for (const x of String(b.texte).split('\n')) {
    const m = /^\s*[-•]?\s*(\p{L}[^:|\n\d]{2,38}?)\s*:\s*(\S[^|\n]{1,140})$/u.exec(x); if (m && m[1].split(/\s+/).length <= 5) poser(m[1], m[2], false);
  }
  return l;
}

// ---------- La carte ----------
const PAS_A_TOI = /météo/; // rien à garder : ça change chaque jour
const CODE = '[a-f0-9]{6}', CLIC = new RegExp(`^\\s*retenir (${CODE}) : (tout|essentiel|cette fois|non|rien|garder ?([\\d, ]*))\\s*$`, 'i');
export const estClic = t => CLIC.test(t);
const nomme = p => `« ${court(p.nom, 60)} »`;
// papier : { sorte, champs, blocs, nom, chemin, cle } → la carte à montrer, ou null (déjà répondu, ou pas un papier dont on garde des faits).
export function proposer(papier, { id, S, demande = false }) {
  if (!id || !papier?.cle) return null;
  const { papiers: l, non } = lire();
  if (!demande && (l.some(p => p.cle === papier.cle) || non.includes(papier.cle) || !papier.sorte || PAS_A_TOI.test(papier.sorte))) return null;
  const lignes = lignesDe(papier, papier.blocs); if (!lignes.length || !demande && lignes.length < 3) return null;
  const date = papier.champs.find(c => c.nom === 'Fait')?.valeur.replace(/^.*, le /, '') || '', code = randomUUID().slice(0, 6);
  S.majConversation(id, { aRetenir: { code, nom: papier.nom, chemin: papier.chemin, cle: papier.cle, sorte: papier.sorte, date, lignes } });
  return { question: `Je retiens ${nomme(papier)} ? Tu verras la liste avant, et tout reste sur ton PC.`, autre: false, choix: [
    { label: 'Tout', valeur: `retenir ${code} : tout` }, { label: 'Seulement l’essentiel', valeur: `retenir ${code} : essentiel` },
    { label: 'Juste cette fois', valeur: `retenir ${code} : cette fois` }, { label: 'Non', valeur: `retenir ${code} : non` }] };
}
const LISTE = 'Pour revoir la liste : « montre mes papiers retenus ».';
const POURQUOI = { santé: 'santé', salaire: 'salaire', 'numéro personnel': 'numéro ou date personnels' };
// Un clic sur la carte. Un vieux bouton (une autre carte est passée depuis) ne garde jamais rien.
export function repondreClic(t, { id, S }) {
  const m = CLIC.exec(t), a = id ? S.conversation(id).aRetenir : null; if (!m) return null;
  if (!a || a.code !== m[1].toLowerCase()) return { texte: 'Ce bouton parlait d’un autre document : je n’ai rien gardé.', humeur: 'question', prive: true };
  const quoi = m[2].toLowerCase(), fermer = () => S.majConversation(id, { aRetenir: null });
  if (quoi === 'cette fois') { fermer(); return { texte: `D’accord. On peut encore parler de ${nomme(a)} dans cette discussion, mais je n’en garde rien dans ma mémoire.`, humeur: 'content', prive: true }; }
  if (quoi === 'rien') { fermer(); return { texte: 'D’accord, je n’ai rien gardé.', humeur: 'content', prive: true }; }
  if (quoi === 'non') { fermer(); const x = lire(); ecrireJson(FICHIER, { ...x, non: [...new Set([a.cle, ...x.non])].slice(0, 500) }); return { texte: `D’accord, je n’ai rien gardé, et je ne te le redemanderai pas pour ${nomme(a)}.`, humeur: 'content', prive: true }; }
  if (quoi === 'tout' || quoi === 'essentiel') {
    const l = a.lignes.map((x, i) => ({ ...x, n: i + 1 })).filter(x => quoi === 'tout' || x.essentiel), caches = l.some(x => x.sensible);
    return { texte: `Voici ce que je garderais de ${nomme(a)}. Décoche ce que tu ne veux pas.${caches ? ' Salaire, santé et numéros personnels sont décochés : coche-les seulement si tu le veux.' : ''}`, humeur: 'question', prive: true,
      souvenir: { question: 'Ce que je retiens', autre: false, choix: [], cases: l.map(x => ({ n: x.n, nom: x.nom, valeur: x.valeur, coche: !x.sensible, ...(x.sensible ? { note: POURQUOI[x.sensible] } : {}) })), garder: `retenir ${a.code} : garder {}`, rien: `retenir ${a.code} : rien` } };
  }
  const voulus = new Set((m[3].match(/\d+/g) || []).map(Number)), faits = a.lignes.filter((x, i) => voulus.has(i + 1)).map(({ nom, valeur }) => ({ nom, valeur }));
  if (!faits.length) return { texte: 'Aucune ligne n’est cochée : je n’ai rien gardé.', humeur: 'question', prive: true };
  const x = lire(), p = { id: randomUUID().slice(0, 8), nom: a.nom, chemin: a.chemin, cle: a.cle, ...(faits.some(f => f.nom === 'Type de document') ? { sorte: a.sorte } : {}), ...(faits.some(f => f.nom === 'Fait') && a.date ? { date: a.date } : {}), retenuLe: new Date().toISOString(), faits };
  if (x.papiers.length >= MAX_PAPIERS && !x.papiers.some(y => y.cle === a.cle)) return { texte: `J’ai déjà ${MAX_PAPIERS} papiers en mémoire : je n’ai rien gardé. Fais un peu de place avec « montre mes papiers retenus ».`, humeur: 'question', prive: true };
  ecrireJson(FICHIER, { papiers: [p, ...x.papiers.filter(y => y.cle !== a.cle)], non: x.non.filter(y => y !== a.cle) }); fermer();
  return { texte: `C’est retenu : ${faits.length} ligne${faits.length > 1 ? 's' : ''} de ${nomme(p)}, sur ton PC seulement.\n${LISTE}`, humeur: 'joie', prive: true };
}

// ---------- Revoir et oublier ----------
const VOIR = /^\s*(?:(?:montre|affiche|donne|liste|voir)(?:[- ]moi)?\s+)?(?:(?:mes|tes|les)\s+)?papiers? (?:retenus?|gard[ée]s?|en m[ée]moire)\s*[?.!]*$|^\s*(?:qu.est[- ]ce que tu|qu.as[- ]tu|que)\b.{0,20}(?:retenu|gard[ée])\s+(?:de|sur) mes (?:papiers|documents)\s*[?.!]*$/i;
const OUBLIE = /^\s*oublie\s+(?:le\s+)?papier\s+(?:retenu\s+)?(?:n[°o]\s*)?(\d{1,3})\s*[.!]*$/i;
export function voirOuOublier(t) {
  if (VOIR.test(t)) {
    const l = papiers(); if (!l.length) return { texte: 'Je n’ai retenu aucun papier. Quand tu me donnes un document, je te propose d’en garder l’utile.', humeur: 'explique', prive: true };
    return { texte: `${l.length > 1 ? `J’ai retenu ${l.length} papiers` : 'J’ai retenu 1 papier'}, sur ton PC seulement :\n\n${l.slice(0, 20).map((p, i) => `${i + 1}. **${court(p.nom, 60)}**${p.date ? `, du ${p.date}` : ''}\n${p.faits.map(f => `   - ${f.nom} : ${f.valeur}`).join('\n')}`).join('\n\n')}${l.length > 20 ? `\n\nEt ${l.length - 20} autres.` : ''}\n\nPour en effacer un : « oublie le papier 1 ».`, humeur: 'explique', prive: true };
  }
  const m = OUBLIE.exec(t); if (!m) return null;
  const x = lire(), p = x.papiers[Number(m[1]) - 1]; if (!p) return { texte: 'Je ne trouve pas ce papier. Dis « montre mes papiers retenus » pour voir les numéros.', humeur: 'question', prive: true };
  ecrireJson(FICHIER, { ...x, papiers: x.papiers.filter(y => y !== p) });
  return { texte: `C’est oublié : je n’ai plus rien de ${nomme(p)} en mémoire. Le fichier lui-même n’a pas bougé.`, humeur: 'content', prive: true };
}
// « Retiens ce document » dit avec des mots, quand un document est ouvert.
export const veutRetenir = t => /^\s*(?:retiens|garde|m[ée]morise|souviens[- ]toi de|n.oublie pas)(?:[- ]le)?\s*(?:ceci|[çc]a|cela|ce (?:document|fichier|papier)|(?:tout )?[çc]a|en m[ée]moire|dans ta m[ée]moire|ce (?:document|papier) (?:en|dans ta) m[ée]moire)?\s*[.!]*\s*$/i.test(t);
