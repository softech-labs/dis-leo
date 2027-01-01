// Les documents dans la discussion : un fichier joint, un fichier du PC nommé dans la phrase (« résume mon contrat.pdf »),
// les questions qui suivent sur le même document, et ton oui avant qu'un morceau parte chez un cerveau en ligne.
// Ici, rien n'agit : Léo lit et répond. L'état (quel document, quel accord) est rangé dans la discussion.
import { basename, dirname, extname } from 'node:path';
import { homedir } from 'node:os';
import { randomUUID } from 'node:crypto';
import { lisible, EXTENSIONS } from './lecture.mjs';
import { repondreDocuments, estGlobale, papierDe } from './repondre.mjs';
import * as Retenir from './retenir.mjs';
import { noter as noterPassages, lieuDemande } from './passages.mjs';
import { dossierInterdit, cheminSpecial } from '../garde-fous.mjs';
import { lireDocument } from './lecture.mjs';
import { etape, estArret } from '../flux.mjs';
import { veutPlusSimple } from '../reflexion.mjs';
import { estCommandeSure } from '../routeur.mjs';
import { estActualite } from '../actualite.mjs';
import { REESSAYER } from '../cerveau-pc.mjs';
import { papierQuestionne } from '../parle.mjs';

const DUREE = 24 * 3600e3; // un document reste « ouvert » une journée dans sa discussion
const RESUME = 'Résume ce document', SUITE = 'Lis la suite du document', FERMER = 'Ferme le document', ENCORE = new RegExp(`^${REESSAYER}[.!]*$`, 'i');
// « document a1b2c3 : oui, en ligne » : le code lie ton oui à LA question posée (un vieux bouton resté à l'écran ne compte pas).
const ACCORD = /^document ([a-z0-9]{6}) : (oui, en ligne|non, garde-le sur mon PC)$/i, YEUX = /^installer le cerveau qui voit$/i;
const OUI = /^\s*(?:oui|ok|okay|d.accord|vas[- ]y|envoie(?:[- ]le)?)\s*[.!]*\s*$/i, NON = /^\s*(?:non|non merci|pas en ligne|garde[- ]le)\s*[.!]*\s*$/i;
// Une demande de faire quelque chose DU fichier joint (le ranger, le garder) : ce n'est pas une question sur son contenu.
const AUTRE_ACTION = /^\s*(?:range|classe|d[ée]place|mets|garde|retiens|enregistre|copie|renomme|envoie|convertis|transforme|compresse|supprime|efface)(?![\p{L}])/iu;
const COUSINS = /\.(?:pages|numbers|key|heic|heif|tiff?|avif|xlsb|wps|pub)$/i;
const CHEMIN_LIRE = /^lis le document «\s*(.+?)\s*»(?:\s*:\s*([\s\S]*))?$/i;

const etat = (S, id) => { const d = S.conversation(id).document; return d && Date.now() - (d.quand || 0) < DUREE && Array.isArray(d.refs) && d.refs.length ? d : null; };

// ---------- Trouver le fichier nommé dans la phrase ----------
const EXT = 'pdf|docx?|docm|xlsx?|xlsm|ods|csv|tsv|pptx?|pptm|odt|odp|rtf|epub|html?|jpe?g|png|webp|gif|bmp|txt|md';
const NOM_FICHIER = new RegExp(`(?:«\\s*([^»\\n]{1,320}?\\.(?:${EXT}))\\s*»|"([^"\\n]{1,320}?\\.(?:${EXT}))"|((?:(?<![a-z\\d])[a-z]:[\\\\/]|(?<![\\p{L}\\d.:/])/|~/)[^\\n"«»*?<>|]{1,300}?\\.(?:${EXT}))(?![\\p{L}\\d])|([^\\s"«»:*?<>|\\\\/][^\\n"«»:*?<>|\\\\/]{0,120}?\\.(?:${EXT}))(?![\\p{L}\\d]))`, 'iu');
const GENRES = 'fichiers?|documents?|pdf|word|excel|tableaux?|tableurs?|powerpoint|pr[ée]sentations?|diapos?|cv|contrats?|factures?|relev[ée]s?|devis|rapports?|bail|baux|lettres?|cours|scans?|photos?|images?|fiches? de paie|bulletins?|budgets?|attestations?|certificats?|courriers?|quittances?|re[çc]us?|statuts|r[èe]glements?';
const POLI = '(?:l[ée]o\\s*[,:]?\\s*)?(?:(?:stp|svp|s.il te pla[iî]t)\\s*,?\\s*)?(?:(?:est[- ]ce que )?tu (?:peux|pourrais|veux bien) |peux[- ]tu |pourrais[- ]tu |j.aimerais que tu |je veux que tu |je voudrais que tu )?(?:me |m.|nous )?';
const VERBE = '(?:lis(?:es)?|lire|relis|relire|r[ée]sume[rsz]?|analyse[rsz]?|parcours|parcourir|[ée]tudie[rs]?|explique[rsz]?)(?:[- ](?:moi|nous))?\\s+';
const UN_RESUME = '(?:fais|faire|donne[rs]?|[ée]cris|[ée]crire|pr[ée]pare[rs]?)(?:[- ](?:moi|nous))?\\s+(?:un|une|le|la)\\s+(?:petite? |courte? |bref |br[èe]ve )?(?:r[ée]sum[ée]|synth[èe]se|analyse|lecture)\\s+(?:d[eu]s?\\s+|d.)';
const LIRE = new RegExp(`^\\s*${POLI}(?:${VERBE}|${UN_RESUME})(?:(le|la|l.|mon|ma|mes|les|notre|nos)\\s*)?((?:${GENRES})(?![\\p{L}])[^?!\\n]*)`, 'iu');
const DANS = new RegExp(`(?:que dit|que disent|que contient|qu.y a[- ]t[- ]il dans|qu.est[- ]ce qu.il y a dans|de quoi parle|cherche dans|regarde dans|d.apr[èe]s|selon|dans)\\s+(?:mon|ma|mes|le|la|l.|les|notre|nos)\\s*((?:${GENRES})(?![\\p{L}])[^?!\\n,]*)`, 'iu');
const AVEC_FICHIER = new RegExp(`^\\s*${POLI}(?:${UN_RESUME}|ouvre\\s[^\\n]*\\.(?:${EXT})\\S*\\s*(?:et|puis)\\s+(?:r[ée]sume|lis|dis|explique|analyse|donne)|(?:trouve|cherche|retrouve|montre|affiche|donne|compare)[- \\s][^\\n]*\\b(?:dans|de|selon|d.apr[èe]s)\\s[^\\n]*\\.(?:${EXT})(?![\\p{L}\\d]))`, 'iu');
const ORDRES = 'range|classe|d[ée]place|supprime|efface|renomme|envoie|joins|[ée]cri[st]|r[ée]dige|cr[ée]e|fais|pr[ée]pare|g[ée]n[èe]re|programme|planifie|publie|poste|partage|t[ée]l[ée]charge|convertis|compresse|monte|retiens|rappelle|ajoute|note|imprime|corrige|installe|lance|d[ée]marre|arr[êe]te|appelle|code|dessine|traduis';
const PAS_LIRE = new RegExp(`^\\s*${POLI}(?:ouvr(?:e|ir)|montre|affiche|cherche(?! dans)|retrouve|trouve|o[uù] |${ORDRES})(?![\\p{L}])`, 'iu');
// « résume ce document » sans aucun document ouvert.
const SANS_DOC = new RegExp(`^\\s*${POLI}(?:${VERBE}|${UN_RESUME})(?:(?:ce|cet|cette|ces|mon|ma|mes|le|la|les|l.)\\s*)?(?:documents?|fichiers?|pdf|word|excel|powerpoint|tableau|scans?|images?|photos?)\\s*(?:s.il te pla[iî]t|stp|svp)?\\s*[.!?]*$`, 'iu');
const MOTS_LIEU = /\s*(?:dans|sur)\s+(?:mes|mon|ma|le|la|les)?\s*(?:t[ée]l[ée]chargements?|downloads?|documents|bureau|images|photos|vid[ée]os|musique|pc|ordi(?:nateur)?)(?![\p{L}]).*$/iu;
// Ce qui suit le nom n'en fait pas partie : « mon contrat et dis-moi le loyer », « mon bail en 3 lignes ».
const APRES_NOM = /\s*(?:,|;|:|\bet\b|\bpuis\b|\bpour\b|\ben (?:\d|une|deux|trois|quelques|bref|fran|anglais|mots?|points?)|\bs.il te|\bstp\b|\bsvp\b|\bconcernant\b|\b[àa] propos\b|\bau sujet\b).*$/iu;
const LIAISON = /(?:^|\s)(?:lis|lire|r[ée]sume[rz]?|analyse[rz]?|explique|compare[rz]?|ouvre|dans|de|du|des|selon|d.apr[èe]s|dit|contient|parle|fichier|document|pdf|word|excel|le|la|les|mon|ma|mes|ce|et|avec|puis|ou)\s+(?=\S)|(?:^|\s)[ld]['’](?=\S)/giu;
const enDocument = (t, morceau) => t.replace(morceau, '\u0000').replace(/(?:(?<![\p{L}])(du|des|le|la|les|mon|ma|ce|l['’]|d['’])\s*)?(?:(?:fichier|document|pdf|word|excel)\s+)?["«]?\s*\u0000\s*["»]?/iu, (x, det) => (/^(?:du|des|d)/i.test(det || '') ? ' de ce document ' : ' ce document ')).replace(/\s+/g, ' ').replace(/ ([.,])/g, '$1').trim();

// → { nom: ce qu'il faut chercher, chemin?, ext?, question, sur, essais? } ou null. sur : la phrase parle à coup sûr d'un fichier à lui.
// essais : « quel est le loyer dans Contrat de bail.pdf » : le nom est-il « bail.pdf » ou « Contrat de bail.pdf » ? Le disque tranche.
function nomme(m, t) {
  const brut = (m[1] || m[2] || m[3] || m[4]).trim();
  if (m[3] || /^(?:[a-z]:[\\/]|[\\/]|~[\\/])/i.test(brut)) return { nom: basename(brut.replace(/\\/g, '/')), chemin: brut.replace(/^~(?=[\\/])/, homedir()), question: enDocument(t, m[3] || m[0]), sur: true };
  const ext = extname(brut).toLowerCase();
  if (!m[4]) return { nom: brut, ext, question: enDocument(t, m[0]), sur: true };
  const noms = [brut]; LIAISON.lastIndex = 0;
  for (let x; (x = LIAISON.exec(brut));) { noms.push(brut.slice(LIAISON.lastIndex)); LIAISON.lastIndex = Math.max(x.index + 1, LIAISON.lastIndex - 1); }
  const essais = [...new Set(noms)].map(nom => ({ nom, question: enDocument(t, nom) }));
  return { ...essais.at(-1), ext, sur: true, essais };
}
// Un nom de fichier ne suffit pas : la phrase demande de le lire (« résume… », « dans… », « que dit… ») ou pose une question dessus.
const COMMENT = /^\s*(?:comment|c.est quoi (?:un|une|des)|qu.est[- ]ce qu.un|pourquoi|(?:quelle est la )?diff[ée]rence entre)(?![\p{L}])/iu;
const DEMANDE_LECTURE = new RegExp(`^\\s*${POLI}(?:${VERBE}|${UN_RESUME}|compare[rz]?\\s|traduis\\s)|(?:que dit|que disent|contient|parle|regarde|dans|selon|d.apr[èe]s)\\s`, 'iu');
export function fichierDemande(message) {
  const t = String(message || '').normalize('NFC').slice(0, 1500).replace(/\s+/g, ' ').trim();
  // « Quel est le montant sur ma facture ? » : sans « lis » ni « résume » (parle.mjs). Un nom de fichier écrit en entier passe d'abord.
  const p = !/https?:\/\/|\.(?:pdf|docx?|xlsx?|csv|jpe?g|png|txt)\b/i.test(t) && !LIRE.test(t) && papierQuestionne(t);
  if (p) return { nom: p.nom, question: t, sur: p.sien, papier: true, ...(/\s/.test(p.nom) ? {} : { court: true }) };
  if (/https?:\/\//i.test(t) || COMMENT.test(t) || (PAS_LIRE.test(t) && !AVEC_FICHIER.test(t))) return null;
  const tous = [...t.matchAll(new RegExp(NOM_FICHIER.source, 'giu'))].filter(m => !/(?:^|\s)\.\w+$/.test(m[1] || m[2] || m[3] || m[4]));
  if (tous.length && !/^\s*(?:[:,]|$)/.test(tous[0].index ? 'x' : t.slice(tous[0][0].length)) && !DEMANDE_LECTURE.test(t.slice(0, tous[0].index + tous[0][0].length)) && !AVEC_FICHIER.test(t) && !/\?\s*$/.test(t)) return null;
  if (tous.length > 1) { const l = tous.slice(0, 5).map(m => nomme(m, t)); return { nom: l.map(x => x.nom).join(', '), ext: l[0].ext, question: t, sur: true, plusieurs: l }; }
  if (tous.length) return nomme(tous[0], t);
  const l = LIRE.exec(t), nettoyer = x => x.replace(MOTS_LIEU, '').replace(APRES_NOM, '').trim(), sansNom = x => !x.replace(GENERIQUES, ' ').replace(/[^\p{L}\d]/gu, '');
  if (l) { const nom = nettoyer(l[2]), sur = /^(?:mon|ma|mes|notre|nos)$/i.test(l[1] || '') || /^(?:fichier|document|pdf|word|excel|powerpoint)/i.test(l[2]); return { nom, question: t, sur, ...(sansNom(nom) ? { sansNom: true } : {}) }; }
  const d = DANS.exec(t), nom = d ? nettoyer(d[1]) : '';
  return nom && !sansNom(nom) ? { nom, question: t, sur: false } : null;
}
const GENERIQUES = /(?<![\p{L}])(?:fichiers?|documents?|pdf|word|excel|tableaux?|tableurs?|powerpoint|pr[ée]sentations?|diapos?|photos?|images?|scans?|de|du|des|la|le|les|d['’]|l['’])(?![\p{L}])/giu;
const SORTES = [[/pdf/i, /\.pdf$/i], [/word/i, /\.(?:doc[xm]?|odt|rtf)$/i], [/excel|tableau|tableur/i, /\.(?:xls[xm]?|ods|csv)$/i], [/powerpoint|pr[ée]sentation|diapo/i, /\.(?:ppt[xm]?|odp)$/i], [/photo|image|scan/i, /\.(?:jpe?g|png|webp|bmp|gif|pdf)$/i]];
const CONVERTIR = 'Ouvre-le, enregistre-le en PDF ou en .docx, puis redonne-le-moi.';
const joliLieu = p => { const h = homedir(), d = dirname(p); return d.startsWith(h) ? d.slice(h.length + 1) || 'ton dossier' : d; };

// Les fichiers de clés et de mots de passe ne sont jamais lus, même nommés par leur chemin.
const SECRET = /^(?:\.env(?!\.example$)|id_(?:rsa|dsa|ecdsa|ed25519)|\.?(?:npmrc|netrc|pgpass|git-credentials))|\.(?:pem|key|kdbx|pfx|p12|ppk|ovpn)$/i;
const refuse = raison => Object.assign(new Error(raison), { refus: true });
function verifierChemin(chemin, F) {
  if (cheminSpecial(chemin) || /^[\\/]{2}/.test(chemin)) throw refuse('Ce chemin n’est pas sur ton PC : je n’y touche pas. Copie le fichier dans tes Documents et je le lirai.');
  const p = F.autorise(chemin), nom = basename(p);
  if (SECRET.test(nom) || SECRET.test(basename(chemin))) throw refuse('Ce fichier contient des clés ou des mots de passe : je ne le lis pas.');
  if (!lisible(nom)) throw refuse(`Je ne sais pas lire « ${nom} ». ${CONVERTIR}`);
  const non = dossierInterdit(dirname(p)); if (non && !/racine/.test(non)) throw refuse(`Je ne lis pas ce fichier : son dossier est ${non}.`);
  return p;
}
const dernierLion = (S, id) => { try { return [...S.lireSession(id).messages].reverse().find(x => x.qui === 'lion') || null; } catch { return null; } };
async function trouver(f, F) {
  if (f.chemin) { const p = verifierChemin(f.chemin, F); return [{ chemin: p, nom: basename(p) }]; }
  // Plusieurs lectures du nom possibles : celle qui existe vraiment sur le disque gagne, la plus longue d'abord.
  if (f.essais?.length > 1) for (const x of f.essais) {
    const plat = y => y.normalize('NFC').toLowerCase(), l = (await F.chercher(x.nom.replace(EXTENSIONS, ''), F.racines(), { max: 12, budgetMs: 3000 })).resultats.filter(y => lisible(y.nom) && plat(y.nom) === plat(x.nom));
    if (l.length) { Object.assign(f, x); return l.slice(0, 5); }
  }
  const sansExt = f.nom.replace(EXTENSIONS, ''), genre = SORTES.find(([re]) => !f.ext && re.test(f.nom))?.[1];
  const chercher = async q => (await F.chercher(q, F.racines(), { max: 12, budgetMs: 5000 })).resultats.filter(x => lisible(x.nom) && !SECRET.test(x.nom) && (!f.ext || extname(x.nom).toLowerCase() === f.ext));
  // « mon tableau de ventes » : on cherche « ventes ». Rien ? On essaie mot par mot (« contrat de bail » → « bail.pdf »).
  const utile = f.ext ? sansExt : sansExt.replace(GENERIQUES, ' ').replace(/\s+/g, ' ').trim() || sansExt;
  let l = await chercher(utile);
  if (!l.length && !f.ext && f.sur) { const vus = new Set(); for (const m of utile.split(/[^\p{L}\d]+/u).filter(x => x.length > 3).slice(0, 3)) for (const x of await chercher(m)) if (!vus.has(x.chemin)) { vus.add(x.chemin); l.push(x); } }
  if (genre && l.some(x => genre.test(x.nom))) l = l.filter(x => genre.test(x.nom));
  const exact = l.filter(x => x.nom.toLowerCase() === f.nom.toLowerCase()); if (exact.length) l = exact;
  // Un nom nettement plus proche que les autres : c'est lui.
  if (l.length > 1 && l[0].score >= l[1].score * 1.4) l = [l[0]];
  return l.slice(0, 5);
}

// ---------- Le parcours ----------
// Renvoie la réponse du chat, ou null : ce message ne parle pas d'un document (les autres parcours prennent la suite).
// navigateur : la petite fenêtre du navigateur ne lit jamais un fichier du PC (la page web ouverte n'est pas à toi).
export async function traiter(message, { jointes = [], id, S, sansCartes = false, navigateur = false, force = false, deps = {} } = {}) {
  const t = String(message || '').replace(/[ \t\u00a0]{2,}/g, ' ').trim();
  if (sansCartes || navigateur) return null;
  // « Je retiens ? » : un clic sur la carte, revoir ou oublier ce qui est retenu (retenir.mjs).
  if (!jointes.length) { const x = await Retenir.repondreClic(t, { id, S, relire: a => relirePapier(a, deps) }) || Retenir.voirOuOublier(t); if (x) return x; }
  if (jointes.length) {
    const docs = jointes.filter(p => lisible(p.nom));
    if (docs.length === 1 && jointes.length === 1 && Retenir.veutRetenir(t)) { const x = await retenirCeci(docs[0], { id, S, deps }); if (x) return x; }
    if (AUTRE_ACTION.test(t)) return null;
    // Un format cousin que Léo ne lit pas encore : dire quoi faire, au lieu de proposer seulement de le ranger.
    if (!docs.length) { const l = jointes.filter(p => COUSINS.test(p.nom)); return l.length === jointes.length ? { texte: `Je ne sais pas encore lire ${l.map(p => `« ${p.nom} »`).join(', ')}. ${/\.(?:heic|heif|tiff?|avif)$/i.test(l[0].nom) ? 'Enregistre l’image en JPEG ou en PNG, puis redonne-la-moi.' : CONVERTIR}`, humeur: 'question' } : null; }
    const autres = jointes.filter(p => !docs.includes(p));
    const question = t.replace(/^(?:regarde|voici|tiens|lis|analyse)(?: [çc]a| ce fichier| ce document| ces fichiers)?[ .!:]*$/i, '').trim();
    const r = await lancer({ refs: docs.map(p => ({ chemin: p.chemin, nom: p.nom, id: p.id })), question, id, S, deps });
    if (autres.length) r.texte += `\n\nJe n’ai pas lu ${autres.map(p => `« ${p.nom} »`).join(', ')} : redonne-moi ce fichier seul et je te dirai quoi en faire.`;
    if (!question && !r.formulaire && r.lecture) r.formulaire = { question: 'Et maintenant ?', choix: [{ label: docs[0].type === 'image' ? 'La ranger dans mes Images' : 'Le ranger dans mes Documents', valeur: `pièce ${docs[0].id} : ranger` }, ...(r.souvenir || r.sansRetenir ? [] : [{ label: 'Le retenir pour plus tard', valeur: `pièce ${docs.map(p => p.id).join(',')} : retenir` }])], autre: 'Pose-moi une question sur ce document…' };
    delete r.sansRetenir; return r;
  }
  if (ACCORD.test(t) && !(id && etat(S, id))) return { texte: 'Ce bouton parlait d’un document fermé : rien n’est parti.', humeur: 'question' };
  if (YEUX.test(t)) return installerYeux();
  const lire = CHEMIN_LIRE.exec(t);
  if (lire) return lireDuPc({ chemin: lire[1], nom: basename(lire[1].replace(/\\/g, '/')), question: (lire[2] || '').trim(), sur: true }, { id, S, deps });
  const e = id ? etat(S, id) : null;
  if (!e && t.length < 90 && SANS_DOC.test(t) && !(id && dernierLion(S, id)?.artefact)) return { texte: 'Quel document ? Joins-le avec le trombone, ou donne-moi son nom.', humeur: 'question' };
  if (e) {
    const dernier = dernierLion(S, id);
    const garde = e.refs.length === 1 && !(e.attente && e.demandeAccord) && Retenir.veutRetenir(t);
    if (garde === 'nomme' || garde && dernier?.prive) { const x = await retenirCeci(e.refs[0], { id, S, deps }); if (x) return x; }
    if (new RegExp(`^${FERMER}[.!]*$|^ferme (?:ce|le|les|ces) (?:document|fichier)s?[.!]*$`, 'i').test(t)) { S.majConversation(id, { document: null, aRetenir: null }); return { texte: 'C’est fait : on ne parle plus de ce document.', humeur: 'content', documentsOuverts: [] }; }
    // Envoyer des morceaux du document en ligne : ton oui passe par le bouton de CETTE question (il porte son code).
    // Un « oui » tapé peut répondre à autre chose : Léo remontre la question. « non » tapé suffit pour ne rien envoyer.
    const attend = e.attente && e.demandeAccord, bouton = ACCORD.exec(t);
    if (bouton && (!attend || bouton[1] !== e.attente.code)) return { texte: 'Ce bouton parlait d’une autre question : rien n’est parti. Repose-moi ta question sur le document.', humeur: 'question', prive: true };
    if (attend && !bouton && dernier?.prive && OUI.test(t) && e.attente.formulaire) return { texte: 'Pour envoyer des morceaux de ton document, appuie sur le bouton : c’est lui qui compte comme ton oui.', formulaire: e.attente.formulaire, humeur: 'question', prive: true };
    const oui = bouton ? /^oui/i.test(bouton[2]) : attend && dernier?.prive && NON.test(t) ? false : null;
    if (oui === true) return lancer({ refs: e.refs, question: e.attente.question, avant: e.attente.avant, id, S, deps, accord: { sorte: e.attente.sorte || 'texte', services: e.attente.services || [] } });
    if (oui === false) return e.sansPc ? garderSurPc(id, S, e) : lancer({ refs: e.refs, question: e.attente.question, avant: e.attente.avant, id, S, deps, accord: 'pc' });
    // « Réessaie avec mon PC » : la même question, sans rien envoyer en ligne (même si tu avais dit oui avant).
    if (ENCORE.test(t)) return lancer({ refs: e.refs, question: e.attente?.question ?? e.question ?? '', avant: e.attente?.avant || '', id, S, deps, reessaie: true });
    if (new RegExp(`^${SUITE}[.!]*$`, 'i').test(t) || /^(?:lis|continue)(?: la)? suite[.!]*$/i.test(t) && dernier?.prive) return lancer({ refs: e.refs, question: e.question || '', id, S, deps });
    if (veutPlusSimple(t) && dernier?.prive) return lancer({ refs: e.refs, question: `${e.question || RESUME} (réponds comme à un enfant de 5 ans, avec des mots très simples)`, id, S, deps });
    if (new RegExp(`^${RESUME}[.!]*$`, 'i').test(t)) return lancer({ refs: e.refs, question: RESUME, id, S, deps });
    // « résume mon tableau de ventes » alors qu'un autre document est ouvert : Léo cherche d'abord ce fichier-là.
    const nomme = fichierDemande(t);
    if (nomme?.sur && !nomme.court && !nomme.sansNom && !nomme.ext && !nomme.chemin && !estLui(nomme.nom, e)) { const r = await lireDuPc(nomme, { id, S, deps, doux: true }); if (r) return r; }
    if (await parleDuDocument(t, e, dernier, S.conversation(id).mode)) return lancer({ refs: e.refs, question: t, avant: e.question || '', id, S, deps });
  }
  const f = fichierDemande(t) || (force ? { nom: t, question: t, sur: true } : null);
  if (f?.papier && !force && id && dernierLion(S, id)?.artefact) return null; // « c'est combien ma facture ? » juste après celle que Léo vient d'écrire
  if (f?.sansNom) return f.sur && !e ? { texte: 'Quel document ? Joins-le avec le trombone, ou donne-moi son nom.', humeur: 'question' } : null;
  return f ? lireDuPc(f, { id, S, deps, force }) : null;
}

const CHOSES = 'document|fichier|pdf|word|excel|tableau|feuille|pr[ée]sentation|diapo|contrat|facture|page|photo|image|texte';
const REFERENCE = new RegExp(`(?<![\\p{L}])(?:(?:ce|le|du|au|mon|cette|la) (?:${CHOSES})(?![\\p{L}])|(?:ces|les|des) (?:${CHOSES})s(?=\\s*(?:[?.!]|$|du |de la |dans ))|dedans|l[àa]-dedans|pages? \\d+|diapos? \\d+|case [a-z]{1,3}\\d+|lignes? \\d+|feuille \\S+|(?:derni[èe]re|premi[èe]re|1[èe]?re) (?:page|diapo|ligne|colonne)|(?:paragraphe|article|clause|chapitre|annexe) (?:\\d+|[ivx]+(?![\\p{L}]))|(?:premi[èe]re?|deuxi[èe]me|second|troisi[èe]me|quatri[èe]me|dernier|derni[èe]re) (?:paragraphe|article|clause|chapitre|partie|section|annexe))(?![\\p{L}])`, 'iu');
// Juste après une réponse tirée du document : une question courte qui continue (« qui est le locataire ? », « dis-moi le préavis »).
const CONTINUE = /^\s*(?:et |mais |alors )?(?:qui (?:est|sont|a|doit|paie|signe)|(?:y a[- ]t[- ]il|il y a)|peut[- ]on|puis[- ]je|je peux|faut[- ]il|dois[- ]je|c.est (?:quoi|quand|combien|o[uù])|dis[- ](?:moi|nous)|donne(?:[- ]moi)?|quel(?:le)?s? (?:est|sont)|combien (?:co[ûu]te|de)|quand|jusqu.[àa] quand|o[uù]|explique)(?![\p{L}])/iu;
const QUESTION = /\?\s*$|^\s*(?:et |mais |qui|que |qu.|quoi|quels?|quelles?|quand|o[uù]|combien|comment|pourquoi|est[- ]ce|y a|a[- ]t|il y a|donne|liste|cite|explique|trouve|calcule|compare)/i;
// Une demande qui porte sur tout le document sans le nommer : « résume », « le total ? », « combien de pages ? ».
const SUR_TOUT = /^\s*(?:(?:et|alors|maintenant|ok|stp)\s+)?(?:(?:r[ée]sume|synth[ée]tise|relis|traduis)(?:[- ](?:le|la|les|moi|tout)){0,2}\s*(?:en [^?]{1,30})?[.!?\s]*$|(?:fais|donne)(?:[- ]moi)?\s+(?:un|le)\s+(?:petit |court )?r[ée]sum[ée]\s*[.!?\s]*$|(?:quel(?:le)? est |donne(?:[- ]moi)? |calcule )?(?:le |la )?(?:total|somme|moyenne|maximum|minimum)(?:\s+(?:g[ée]n[ée]rale?|ht|ttc|[àa] payer|de la colonne [^?]{1,40}|du (?:tableau|document|mois)))?\s*[.!?\s]*$|combien (?:de|d.) ?(?:pages?|lignes?|colonnes?|feuilles?|diapos?)(?:\s+(?:y a[- ]t[- ]il|il y a|au total|en tout|dedans))?\s*[.!?\s]*$|quelles? (?:colonnes?|feuilles?))/iu;
const ORDRE = new RegExp(`^\\s*${POLI}(?:${ORDRES})(?![\\p{L}])`, 'iu');
// Rien à voir avec un document, même quand il est ouvert : l'heure, Léo lui-même, une blague, un calcul.
const AILLEURS = /quelle heure|quel jour (?:on|est|sommes)|(?:quelle|la) date (?:d.aujourd|du jour|on)|m[ée]t[ée]o|quel temps (?:fait|il)|comment (?:tu |vas|ça va|[çc]a va|allez)|^\s*[çc]a va|qui es[- ]tu|(?:tu es|t.es) qui|comment tu t.appelles|que (?:sais|peux)[- ]tu faire|blague|histoire dr[ôo]le|^\s*(?:combien (?:fait|font)|calcule)?\s*[\d\s.,+\-*/x×÷()%=?]+$/iu;
const estLui = (nom, e) => { const m = nom.toLowerCase().split(/[^\p{L}\d]+/u).filter(x => x.length > 3); return e.refs.some(r => m.length && m.every(x => r.nom.toLowerCase().includes(x))); };
// Un nom propre au milieu de la phrase (« le président du Cameroun ») : il faut qu'il soit dans le document (vérifié plus bas).
const nomsPropres = t => (t.match(/(?<=\s(?:l.|d.)?)\p{Lu}[\p{L}-]{2,}/gu) || []);
async function parleDuDocument(t, e, dernier, mode) {
  const suit = !!dernier?.prive; // la dernière réponse venait du document
  // « rappelle-moi de payer la facture », « cherche la facture EDF sur mon PC » : un ordre pour Léo, pas une question sur le document.
  if (ORDRE.test(t) && !(suit && /^\s*(?:traduis|note)/i.test(t) && REFERENCE.test(t)) || /(?:sur|dans) (?:mon|ton|le) (?:pc|ordi|disque)|sur (?:internet|le web|google|instagram|facebook|tiktok|linkedin)|page (?:web|internet|facebook)|(?:mon|ton|mes) (?:site|projet|jetons?|compte)/i.test(t)) return false;
  if (suit && SUR_TOUT.test(t)) return true;
  if (estCommandeSure(t) || PAS_LIRE.test(t) && !REFERENCE.test(t) || AUTRE_ACTION.test(t)) return false;
  if (/^\s*(?:[ée]cri[st]|r[ée]dige|cr[ée]e|fais|pr[ée]pare|ouvre|range|envoie)(?![\p{L}])/iu.test(t)) return false;
  if (e.refs.some(r => { const n = basename(r.nom, extname(r.nom)).toLowerCase(); return n.length > 3 && t.toLowerCase().includes(n); })) return true;
  if (AILLEURS.test(t)) return false;
  const autre = fichierDemande(t); if (autre?.ext || autre?.chemin) return false; // un autre fichier est nommé
  if (REFERENCE.test(t)) return true;
  const nomSeul = suit && /^\s*(?:le |la |les |l.)\S+(?:\s+\S+){0,3}\s*\??$/i.test(t); // « le loyer »
  if (mode || !(QUESTION.test(t) || nomSeul || CONTINUE.test(t)) || estActualite(t)) return false;
  const et = /^\s*et\s/i.test(t), nouveau = nomsPropres(t).length > 0;
  if (suit && et && !/^\s*et\s+(?:toi|moi|vous|nous|eux|demain|hier|aujourd|ce soir|apr[èe]s|si|alors|sinon|maintenant)(?![\p{L}])/iu.test(t)) return true; // « et le dépôt ? »
  if (suit && !nouveau && t.split(/\s+/).length <= 7 && CONTINUE.test(t)) return true;
  if (!suit && !et) return false;
  // Sinon : les mots de la question sont-ils vraiment dans le document ?
  try { for (const r of e.refs) { const d = await lireDocument(r.chemin, { nom: r.nom }); if (suit && lieuDemande(t, d)) return true; const n = noterPassages(d, t); if (n.mots.length && n.couverture >= .5) return true; } } catch { /* document disparu */ }
  return false;
}

// « compare devis A.pdf et devis B.pdf » : chaque fichier est cherché ; il en faut un seul pour chaque nom.
async function lirePlusieurs(f, F, { id, S, deps }) {
  const refs = [], soucis = [];
  for (const x of f.plusieurs) {
    let l; try { l = await trouver(x, F); } catch (e) { if (estArret(e)) throw e; l = []; }
    if (l.length === 1) { if (!refs.some(r => r.chemin === l[0].chemin)) refs.push({ chemin: l[0].chemin, nom: l[0].nom }); } else soucis.push(l.length ? `« ${x.nom} » : j’en trouve ${l.length} (${l.map(y => joliLieu(y.chemin)).join(', ')})` : `« ${x.nom} » : je ne le trouve pas`);
  }
  if (soucis.length) return { texte: `${soucis.join('\n')}.\nJoins ces fichiers ensemble avec le trombone et je les lirai.`, humeur: 'question' };
  return lancer({ refs, question: f.question.trim(), id, S, deps });
}
async function lireDuPc(f, { id, S, deps, force = false, doux = false }) {
  const F = deps.fichiers || await import('../fichiers.mjs');
  let l;
  etape('fichier', `Je cherche « ${f.nom.slice(0, 60)} » sur ton PC…`);
  if (f.plusieurs) return lirePlusieurs(f, F, { id, S, deps });
  try { l = await trouver(f, F); } catch (e) { if (estArret(e)) throw e; if (e.refus) return { texte: e.message, humeur: 'desole' }; return { texte: /hors de tes dossiers/.test(e.message) ? 'Ce fichier est hors de tes dossiers personnels : je n’y touche pas. Joins-le ici avec le trombone et je le lirai.' : `Je ne trouve pas « ${f.nom} » à cet endroit. Joins-le ici avec le trombone et je le lirai.`, humeur: 'desole' }; }
  etape('fichier', l.length ? `J’ai trouvé ${l.length > 1 ? `${l.length} fichiers` : `« ${l[0].nom} »`}` : 'Pas trouvé', 'fait');
  if (!l.length) { if (!f.sur || doux) return null; return { texte: force ? 'De quel fichier parles-tu ? Donne-moi son nom, ou joins-le ici avec le trombone.' : `Je ne trouve pas « ${f.nom} » dans tes Téléchargements, Documents, Bureau et Images. Vérifie le nom, ou joins-le ici avec le trombone : je le lirai.`, humeur: 'question' }; }
  const question = f.question.trim();
  // « Ma facture d'électricité », et seulement « facture-eau.pdf » sur le PC : Léo montre ce qu'il a, il ne lit pas un autre papier à la place.
  const nu = x => x.normalize('NFD').replace(/\p{M}/gu, '').toLowerCase(), precis = f.papier ? nu(f.nom).split(/[^a-z0-9]+/).filter(x => x.length > 2).slice(1) : [];
  if (precis.length && !l.some(x => precis.some(m => nu(x.chemin).includes(m.slice(0, 5))))) return { texte: `Je ne trouve pas « ${f.nom} » sur ton PC. J’ai seulement ${l.length > 1 ? 'ces fichiers' : 'ce fichier'} qui y ${l.length > 1 ? 'ressemblent' : 'ressemble'}. C’est lui ? Sinon, joins le bon avec le trombone.`.replace('C’est lui', l.length > 1 ? 'C’est l’un d’eux' : 'C’est lui'), formulaire: { question: 'Je lis lequel ?', choix: l.map(x => ({ label: `${x.nom} (${joliLieu(x.chemin)})`, valeur: `lis le document « ${x.chemin} » : ${question}` })), autre: 'Ou donne-moi le nom du fichier…' }, humeur: 'question' };
  if (l.length > 1) return { texte: `J’ai trouvé ${l.length} fichiers qui ressemblent à « ${f.nom} ». Lequel je lis ?`, formulaire: { question: 'Quel fichier ?', choix: l.map(x => ({ label: `${x.nom} (${joliLieu(x.chemin)}${x.modifie ? ', ' + new Date(x.modifie).toLocaleDateString('fr-FR', { day: 'numeric', month: 'short', year: 'numeric' }) : ''})`, valeur: `lis le document « ${x.chemin} » : ${question}` })) }, humeur: 'question' };
  const r = await lancer({ refs: [{ chemin: l[0].chemin, nom: l[0].nom }], question, id, S, deps });
  return { ...r, texte: `J’ai pris « ${l[0].nom} » (${joliLieu(l[0].chemin)}).\n\n${r.texte}` };
}

async function lancer({ refs, question, avant = '', id, S, deps, accord = null, reessaie = false }) {
  const vieux = id ? S.conversation(id).document : null, accords = { ...(vieux?.accords || {}) }, dits = new Set(vieux?.dits || []);
  // Un accord dit pour quel genre de contenu (texte ou image) et chez quels services : un service de plus, et Léo redemande.
  if (accord) for (const r of refs) if (r.cle) accords[r.cle] = accord === 'pc' ? { pc: true } : { ...(accords[r.cle]?.pc ? {} : accords[r.cle]), [accord.sorte]: accord.services };
  const clore = () => { if (id && vieux?.attente) S.majConversation(id, { document: { ...vieux, attente: null, demandeAccord: false } }); };
  // Un fichier du PC : le droit de le lire est revérifié à chaque fois (les fichiers joints sont dans le dossier de Léo).
  const F = deps.fichiers || await import('../fichiers.mjs');
  for (const r of refs) if (!r.id) { try { F.autorise(r.chemin); } catch (e) { clore(); return { texte: `Je ne peux plus lire « ${r.nom} » : ${e.message}`, humeur: 'desole' }; } }
  const r = await (deps.repondre || repondreDocuments)({ refs, question, avant, reessaie, accord: d => accords[d.cle] || null, dejaDit: d => dits.has(d.cle), ...(deps.ia || {}) });
  const { documents = [], attente, ...reste } = r; for (const k of ['demandeAccord', 'suite', 'sansPc']) delete reste[k];
  if (!documents.length) clore();
  const neufs = refs.slice(0, 5).map(x => { const d = documents.find(y => y.chemin === x.chemin); return { chemin: x.chemin, nom: x.nom, ...(x.id ? { id: x.id } : {}), ...(d ? { cle: d.cle } : {}) }; }).filter(x => x.cle);
  // Le code de cette question est mis dans les boutons d'accord (voir ACCORD).
  const code = randomUUID().slice(0, 6), pose = !!attente && !!r.formulaire;
  if (pose) reste.formulaire = { ...r.formulaire, autre: false, choix: r.formulaire.choix.map(c => ({ ...c, valeur: c.valeur.replace(/^document :/, `document ${code} :`) })) };
  if (id && neufs.length) S.majConversation(id, { document: { refs: neufs, question: estGlobale(question) && !question ? '' : question, accords: Object.fromEntries(Object.entries(accords).slice(-12)), dits: r.lecture ? [...new Set([...dits, ...documents.map(d => d.cle)])].slice(-12) : [...dits], attente: attente ? { ...attente, code, ...(pose ? { formulaire: reste.formulaire } : {}) } : null, demandeAccord: pose, sansPc: !!r.sansPc, quand: Date.now() } });
  // Un papier vient d'être expliqué en entier : Léo propose d'en garder l'utile. Rien n'est gardé sans un clic.
  let souvenir = null;
  if (id && refs.length === 1 && neufs.length === 1 && r.lecture && !attente && !r.suite && (!question || estGlobale(question))) try { const p = await papierDe(refs[0]); souvenir = p && Retenir.proposer(p, { id, S }); if (p && !souvenir) reste.sansRetenir = Retenir.dejaRepondu(p.cle, { id, S }); } catch { /* sans la carte, la réponse reste bonne */ }
  return { ...reste, ...(souvenir ? { souvenir } : {}), prive: true, documentsOuverts: neufs.map(x => ({ nom: x.nom })) };
}

// « Retiens ce document » : la même carte, demandée avec des mots.
// Un fichier du PC : le droit de le lire est revérifié, comme pour une question.
async function relirePapier(ref, deps) { if (!ref.id) (deps.fichiers || await import('../fichiers.mjs')).autorise(ref.chemin); return papierDe(ref); }
async function retenirCeci(ref, { id, S, deps }) {
  let p = null; try { p = await relirePapier(ref, deps); } catch { return null; }
  const souvenir = p && Retenir.proposer(p, { id, S, demande: true });
  return souvenir ? { texte: `D’accord. Qu’est-ce que je garde de « ${ref.nom} » ?`, souvenir, humeur: 'question', prive: true } : null;
}

// « Non, garde-le sur mon PC », et le PC n'a rien pour répondre : rien ne part, et Léo dit quoi faire.
function garderSurPc(id, S, e) {
  S.majConversation(id, { document: { ...e, accords: { ...e.accords, ...Object.fromEntries(e.refs.map(r => [r.cle, { pc: true }])) }, attente: null, demandeAccord: false } });
  return { texte: 'D’accord, rien ne part en ligne. Pour te répondre sur ton PC, il me faut un cerveau prêt ici : ouvre Ollama avec un modèle, puis appuie sur « Réessaie avec mon PC ».', humeur: 'content', prive: true, choix: [REESSAYER, 'Quel cerveau brancher ?'] };
}

// « Installer Qwen3.5 4B » : une carte de l'Équipement, comme les autres. Rien ne se télécharge sans ton oui sur la carte.
async function installerYeux() {
  const B = await import('../modules/boutique.mjs'), { ajouterCartes, cartes } = await import('../store.mjs');
  const env = await B.environnement(), o = B.outil(env.commandes.ollama ? 'qwen35-4b' : 'ollama');
  const carte = { module: 'boutique', cle: `outil:${o.id}:voir`, titre: `Installer ${o.nom} ?`, resume: env.commandes.ollama ? 'Il lit et il voit : je pourrai décrire tes photos sur ton PC, sans internet. Gratuit, environ 3,5 Go à télécharger.' : 'C’est le moteur gratuit qui fait tourner un cerveau sur ton PC. Ensuite, je te proposerai le cerveau qui voit.', details: [o.lien, B.commandeVisible(o) ? 'Commande : ' + B.commandeVisible(o) : null].filter(Boolean), prix: o.prix, besoinReseau: true, donnees: { id: o.id, pourVoir: true } };
  if (B.estInstalle(o, env)) return { texte: `${o.nom} est déjà sur ton PC. Allume Ollama, puis redonne-moi l’image.`, humeur: 'explique' };
  const c = ajouterCartes([carte])[0] || cartes().find(x => x.cle === carte.cle && x.statut === 'attente');
  if (!c) return { texte: `Tu avais dit non à ${o.nom}. Tu peux l’installer quand tu veux depuis Paramètres, Équipement.`, humeur: 'explique' };
  return { texte: `${env.commandes.ollama ? 'Avec lui, je verrai tes photos sans rien envoyer en ligne.' : 'Il faut d’abord Ollama, puis le cerveau qui voit.'} Dis oui sur la carte et je m’en occupe.`, carte: c.id, presentee: true, humeur: 'explique' };
}
