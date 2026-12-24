// Les documents dans la discussion : un fichier joint, un fichier du PC nommé dans la phrase (« résume mon contrat.pdf »),
// les questions qui suivent sur le même document, et ton oui avant qu'un morceau parte chez un cerveau en ligne.
// Ici, rien n'agit : Léo lit et répond. L'état (quel document, quel accord) est rangé dans la discussion.
import { basename, dirname, extname } from 'node:path';
import { homedir } from 'node:os';
import { randomUUID } from 'node:crypto';
import { lisible, EXTENSIONS } from './lecture.mjs';
import { repondreDocuments, estGlobale } from './repondre.mjs';
import { noter as noterPassages, lieuDemande } from './passages.mjs';
import { lireDocument } from './lecture.mjs';
import { etape, estArret } from '../flux.mjs';
import { veutPlusSimple } from '../reflexion.mjs';
import { estCommandeSure } from '../routeur.mjs';
import { estActualite } from '../actualite.mjs';

const DUREE = 24 * 3600e3; // un document reste « ouvert » une journée dans sa discussion
const RESUME = 'Résume ce document', SUITE = 'Lis la suite du document', FERMER = 'Ferme le document';
// « document a1b2c3 : oui, en ligne » : le code lie ton oui à LA question posée (un vieux bouton resté à l'écran ne compte pas).
const ACCORD = /^document ([a-z0-9]{6}) : (oui, en ligne|non, garde-le sur mon PC)$/i, YEUX = /^installer le cerveau qui voit$/i;
const OUI = /^\s*(?:oui|ok|okay|d.accord|vas[- ]y|envoie(?:[- ]le)?)\s*[.!]*\s*$/i, NON = /^\s*(?:non|non merci|pas en ligne|garde[- ]le)\s*[.!]*\s*$/i;
// Une demande de faire quelque chose DU fichier joint (le ranger, le garder) : ce n'est pas une question sur son contenu.
const AUTRE_ACTION = /^\s*(?:range|classe|d[ée]place|mets|garde|retiens|enregistre|copie|renomme|envoie|convertis|transforme|compresse|supprime|efface)(?![\p{L}])/iu;
const CHEMIN_LIRE = /^lis le document «\s*(.+?)\s*»(?:\s*:\s*([\s\S]*))?$/i;

const etat = (S, id) => { const d = S.conversation(id).document; return d && Date.now() - (d.quand || 0) < DUREE && Array.isArray(d.refs) && d.refs.length ? d : null; };

// ---------- Trouver le fichier nommé dans la phrase ----------
const EXT = 'pdf|docx?|docm|xlsx?|xlsm|ods|csv|tsv|pptx?|pptm|jpe?g|png|webp|gif|bmp|txt|md';
const NOM_FICHIER = new RegExp(`(?:«\\s*([^»\\n]{1,160}?\\.(?:${EXT}))\\s*»|"([^"\\n]{1,160}?\\.(?:${EXT}))"|((?:[a-z]:\\\\|/|~/)[^\\n"«»*?<>|]{1,300}?\\.(?:${EXT}))(?![\\p{L}\\d])|([^\\s"«»:*?<>|\\\\/][^\\n"«»:*?<>|\\\\/]{0,120}?\\.(?:${EXT}))(?![\\p{L}\\d]))`, 'iu');
const GENRES = 'fichiers?|documents?|pdf|word|excel|tableaux?|tableurs?|powerpoint|pr[ée]sentations?|diapos?|cv|contrats?|factures?|relev[ée]s?|devis|rapports?|bail|lettres?|cours|scans?|photos?|images?|fiches? de paie|bulletins?';
const LIRE = new RegExp(`^\\s*(?:l[ée]o\\s*[,:]?\\s*)?(?:peux[- ]tu |tu peux |pourrais[- ]tu |stp |s.il te pla[iî]t )?(?:lis|lire|relis|r[ée]sume[rz]?|analyse[rz]?|parcours|[ée]tudie)(?:[- ](?:moi|nous))?\\s+(le|la|l.|mon|ma|mes|les|notre)\\s*((?:${GENRES})(?![\\p{L}])[^?!\\n]*)`, 'iu');
const DANS = new RegExp(`(?:que dit|que disent|que contient|qu.y a[- ]t[- ]il dans|qu.est[- ]ce qu.il y a dans|de quoi parle|cherche dans|regarde dans|d.apr[èe]s|selon|dans)\\s+(mon|ma|mes|le fichier|le document|le pdf|le word|le excel|l.excel|le powerpoint)\\s*((?:${GENRES})(?![\\p{L}])[^?!\\n,]*|[^?!\\n,]{2,80})?`, 'iu');
const PAS_LIRE = /^\s*(?:l[ée]o\s*[,:]?\s*)?(?:peux[- ]tu |tu peux |stp )?(?:ouvre|montre|affiche|cherche(?! dans)|retrouve|trouve|o[uù] |range|classe|d[ée]place|supprime|efface|renomme|envoie|joins|[ée]cri[st]|r[ée]dige|cr[ée]e|fais|pr[ée]pare|g[ée]n[èe]re|programme|publie|poste|t[ée]l[ée]charge|convertis|compresse|monte|retiens)(?![\p{L}])/iu;
const MOTS_LIEU = /\s*(?:dans|sur)\s+(?:mes|mon|ma|le|la|les)?\s*(?:t[ée]l[ée]chargements?|downloads?|documents|bureau|images|photos|vid[ée]os|musique|pc|ordi(?:nateur)?)(?![\p{L}]).*$/iu;

// → { nom: ce qu'il faut chercher, chemin?, ext?, question, sur } ou null. sur : la phrase parle à coup sûr d'un fichier à lui.
export function fichierDemande(message) {
  const t = String(message || '').normalize('NFC');
  if (/https?:\/\//i.test(t) || PAS_LIRE.test(t)) return null;
  const m = NOM_FICHIER.exec(t);
  if (m) {
    const brut = (m[1] || m[2] || m[3] || m[4]).trim(), question = t.replace(m[0], ' ce document ').replace(/(?:le |la |mon |ma |ce )?(?:fichier |document |pdf |word |excel )?\s*ce document/i, 'ce document').replace(/\s+/g, ' ').trim();
    if (m[3]) return { nom: basename(brut.replace(/\\/g, '/')), chemin: brut.replace(/^~(?=[\\/])/, homedir()), question, sur: true };
    // « résume le budget 2026.xlsx » : le nom commence après le dernier mot de liaison.
    const nom = m[4] ? brut.replace(/^.*(?:^|\s)(?:lis|lire|r[ée]sume|analyse|explique|dans|de|du|selon|d.apr[èe]s|dit|contient|parle|fichier|document|pdf|word|excel|le|la|mon|ma|ce)\s+(?=\S)/iu, '') : brut;
    return { nom: nom || brut, ext: extname(brut).toLowerCase(), question, sur: true };
  }
  const l = LIRE.exec(t);
  if (l) return { nom: l[2].replace(MOTS_LIEU, '').trim(), question: t, sur: /^(?:mon|ma|mes|notre)$/i.test(l[1]) || /^(?:fichier|document|pdf|word|excel|powerpoint)/i.test(l[2]) };
  const d = DANS.exec(t);
  if (d && d[2]) return { nom: `${/^(?:mon|ma|mes)$/i.test(d[1]) ? '' : ''}${d[2]}`.replace(MOTS_LIEU, '').trim(), question: t, sur: false };
  return null;
}
const GENERIQUES = /(?<![\p{L}])(?:fichiers?|documents?|pdf|word|excel|tableaux?|tableurs?|powerpoint|pr[ée]sentations?|diapos?|photos?|images?|scans?|de|du|des|la|le|les|d['’]|l['’])(?![\p{L}])/giu;
const SORTES = [[/pdf/i, /\.pdf$/i], [/word/i, /\.doc[xm]?$/i], [/excel|tableau|tableur/i, /\.(?:xls[xm]?|ods|csv)$/i], [/powerpoint|pr[ée]sentation|diapo/i, /\.ppt[xm]?$/i], [/photo|image|scan/i, /\.(?:jpe?g|png|webp|bmp|gif|pdf)$/i]];
const joliLieu = p => { const h = homedir(), d = dirname(p); return d.startsWith(h) ? d.slice(h.length + 1) || 'ton dossier' : d; };

async function trouver(f, F) {
  if (f.chemin) return [{ chemin: F.autorise(f.chemin), nom: basename(f.chemin) }];
  const sansExt = f.nom.replace(EXTENSIONS, ''), genre = SORTES.find(([re]) => !f.ext && re.test(f.nom))?.[1];
  const chercher = async q => (await F.chercher(q, F.racines(), { max: 12, budgetMs: 5000 })).resultats.filter(x => lisible(x.nom) && (!f.ext || extname(x.nom).toLowerCase() === f.ext));
  // « mon tableau de ventes » : on cherche « ventes ». Rien ? On essaie mot par mot (« contrat de bail » → « bail.pdf »).
  const utile = f.ext ? sansExt : sansExt.replace(GENERIQUES, ' ').replace(/\s+/g, ' ').trim() || sansExt;
  let l = await chercher(utile);
  if (!l.length && !f.ext) { const vus = new Set(); for (const m of utile.split(/[^\p{L}\d]+/u).filter(x => x.length > 3).slice(0, 3)) for (const x of await chercher(m)) if (!vus.has(x.chemin)) { vus.add(x.chemin); l.push(x); } }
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
  const t = String(message || '').trim();
  if (sansCartes || navigateur) return null;
  if (jointes.length) {
    const docs = jointes.filter(p => lisible(p.nom)); if (!docs.length || AUTRE_ACTION.test(t)) return null;
    const autres = jointes.filter(p => !docs.includes(p));
    const question = t.replace(/^(?:regarde|voici|tiens|lis|analyse)(?: [çc]a| ce fichier| ce document| ces fichiers)?[ .!:]*$/i, '').trim();
    const r = await lancer({ refs: docs.map(p => ({ chemin: p.chemin, nom: p.nom, id: p.id })), question, id, S, deps });
    if (autres.length) r.texte += `\n\nJe n’ai pas lu ${autres.map(p => `« ${p.nom} »`).join(', ')} : redonne-moi ce fichier seul et je te dirai quoi en faire.`;
    if (!question && !r.formulaire && r.lecture) r.formulaire = { question: 'Et maintenant ?', choix: [{ label: docs[0].type === 'image' ? 'La ranger dans mes Images' : 'Le ranger dans mes Documents', valeur: `pièce ${docs[0].id} : ranger` }, { label: 'Le retenir pour plus tard', valeur: `pièce ${docs.map(p => p.id).join(',')} : retenir` }], autre: 'Pose-moi une question sur ce document…' };
    return r;
  }
  if (ACCORD.test(t) && !(id && etat(S, id))) return { texte: 'Ce bouton parlait d’un document fermé : rien n’est parti.', humeur: 'question' };
  if (YEUX.test(t)) return installerYeux();
  const lire = CHEMIN_LIRE.exec(t);
  if (lire) return lireDuPc({ chemin: lire[1], nom: basename(lire[1].replace(/\\/g, '/')), question: (lire[2] || '').trim(), sur: true }, { id, S, deps });
  const e = id ? etat(S, id) : null;
  if (e) {
    const dernier = (() => { try { return [...S.lireSession(id).messages].reverse().find(x => x.qui === 'lion') || null; } catch { return null; } })();
    if (new RegExp(`^${FERMER}[.!]*$|^ferme (?:ce|le|les|ces) (?:document|fichier)s?[.!]*$`, 'i').test(t)) { S.majConversation(id, { document: null }); return { texte: 'C’est fait : on ne parle plus de ce document.', humeur: 'content', documentsOuverts: [] }; }
    // Ton oui ou ton non pour envoyer des morceaux du document en ligne : il vaut pour CE document, dans CETTE discussion.
    const attend = e.attente && e.demandeAccord && dernier?.prive, bouton = ACCORD.exec(t);
    if (bouton && (!e.attente || !e.demandeAccord || bouton[1] !== e.attente.code)) return { texte: 'Ce bouton parlait d’une autre question : rien n’est parti. Repose-moi ta question sur le document.', humeur: 'question', prive: true };
    const oui = bouton ? /^oui/i.test(bouton[2]) : attend && OUI.test(t) ? true : attend && NON.test(t) ? false : null;
    if (oui === true) return lancer({ refs: e.refs, question: e.attente.question, avant: e.attente.avant, id, S, deps, accord: 'en-ligne' });
    if (oui === false) return e.sansPc ? garderSurPc(id, S, e) : lancer({ refs: e.refs, question: e.attente.question, avant: e.attente.avant, id, S, deps, accord: 'pc' });
    if (new RegExp(`^${SUITE}[.!]*$`, 'i').test(t)) return lancer({ refs: e.refs, question: e.question || '', id, S, deps });
    if (veutPlusSimple(t) && dernier?.prive) return lancer({ refs: e.refs, question: `${e.question || RESUME} (réponds comme à un enfant de 5 ans, avec des mots très simples)`, id, S, deps });
    if (new RegExp(`^${RESUME}[.!]*$`, 'i').test(t)) return lancer({ refs: e.refs, question: RESUME, id, S, deps });
    // « résume mon tableau de ventes » alors qu'un autre document est ouvert : Léo cherche d'abord ce fichier-là.
    const nomme = fichierDemande(t);
    if (nomme?.sur && !nomme.ext && !nomme.chemin && nomme.nom.split(/\s+/).length > 1 && !estLui(nomme.nom, e)) { const r = await lireDuPc(nomme, { id, S, deps, doux: true }); if (r) return r; }
    if (await parleDuDocument(t, e, dernier, S.conversation(id).mode)) return lancer({ refs: e.refs, question: t, avant: e.question || '', id, S, deps });
  }
  const f = fichierDemande(t) || (force ? { nom: t, question: t, sur: true } : null);
  return f ? lireDuPc(f, { id, S, deps, force }) : null;
}

const REFERENCE = /(?<![\p{L}])(?:(?:ce|le|du|au|mon|cette|la|ces|les|des) (?:document|fichier|pdf|word|excel|tableau|feuille|pr[ée]sentation|diapo|contrat|facture|page|photo|image|texte)s?|dedans|l[àa]-dedans|pages? \d+|diapos? \d+|case [a-z]{1,3}\d+|lignes? \d+|feuille \S+)(?![\p{L}])/iu;
const QUESTION = /\?\s*$|^\s*(?:et |mais |qui|que |qu.|quoi|quels?|quelles?|quand|o[uù]|combien|comment|pourquoi|est[- ]ce|y a|a[- ]t|il y a|donne|liste|cite|explique|trouve|calcule|compare)/i;
const estLui = (nom, e) => { const m = nom.toLowerCase().split(/[^\p{L}\d]+/u).filter(x => x.length > 3); return e.refs.some(r => m.length && m.every(x => r.nom.toLowerCase().includes(x))); };
async function parleDuDocument(t, e, dernier, mode) {
  if (estCommandeSure(t) || PAS_LIRE.test(t) && !REFERENCE.test(t) || AUTRE_ACTION.test(t)) return false;
  if (/^\s*(?:[ée]cri[st]|r[ée]dige|cr[ée]e|fais|pr[ée]pare|ouvre|range|envoie)(?![\p{L}])/iu.test(t)) return false;
  if (e.refs.some(r => { const n = basename(r.nom, extname(r.nom)).toLowerCase(); return n.length > 3 && t.toLowerCase().includes(n); })) return true;
  const autre = fichierDemande(t); if (autre?.ext || autre?.chemin) return false; // un autre fichier est nommé
  if (REFERENCE.test(t)) return true;
  if (mode || !dernier?.prive || !QUESTION.test(t) || estActualite(t)) return false;
  if (/^\s*et\s/i.test(t) || t.split(/\s+/).length <= 4) return true; // « et le dépôt ? »
  // Sinon : les mots de la question sont-ils vraiment dans le document ?
  try { for (const r of e.refs) { const d = await lireDocument(r.chemin, { nom: r.nom }); if (lieuDemande(t, d)) return true; const n = noterPassages(d, t); if (n.mots.length && n.couverture >= .6) return true; } } catch { /* document disparu */ }
  return false;
}

async function lireDuPc(f, { id, S, deps, force = false, doux = false }) {
  const F = deps.fichiers || await import('../fichiers.mjs');
  let l;
  etape('fichier', `Je cherche « ${f.nom.slice(0, 60)} » sur ton PC…`);
  try { l = await trouver(f, F); } catch (e) { if (estArret(e)) throw e; return { texte: /hors de tes dossiers/.test(e.message) ? 'Ce fichier est hors de tes dossiers personnels : je n’y touche pas. Joins-le ici avec le trombone et je le lirai.' : `Je ne trouve pas « ${f.nom} » à cet endroit. Joins-le ici avec le trombone et je le lirai.`, humeur: 'desole' }; }
  etape('fichier', l.length ? `J’ai trouvé ${l.length > 1 ? `${l.length} fichiers` : `« ${l[0].nom} »`}` : 'Pas trouvé', 'fait');
  if (!l.length) { if (!f.sur || doux) return null; return { texte: force ? 'De quel fichier parles-tu ? Donne-moi son nom, ou joins-le ici avec le trombone.' : `Je ne trouve pas « ${f.nom} » dans tes Téléchargements, Documents, Bureau et Images. Vérifie le nom, ou joins-le ici avec le trombone : je le lirai.`, humeur: 'question' }; }
  const question = f.question.trim();
  if (l.length > 1) return { texte: `J’ai trouvé ${l.length} fichiers qui ressemblent à « ${f.nom} ». Lequel je lis ?`, formulaire: { question: 'Quel fichier ?', choix: l.map(x => ({ label: `${x.nom} (${joliLieu(x.chemin)}${x.modifie ? ', ' + new Date(x.modifie).toLocaleDateString('fr-FR', { day: 'numeric', month: 'short', year: 'numeric' }) : ''})`, valeur: `lis le document « ${x.chemin} » : ${question}` })) }, humeur: 'question' };
  const r = await lancer({ refs: [{ chemin: l[0].chemin, nom: l[0].nom }], question, id, S, deps });
  return { ...r, texte: `J’ai pris « ${l[0].nom} » (${joliLieu(l[0].chemin)}).\n\n${r.texte}` };
}

async function lancer({ refs, question, avant = '', id, S, deps, accord = null }) {
  const vieux = id ? S.conversation(id).document : null, accords = { ...(vieux?.accords || {}) }, dits = new Set(vieux?.dits || []);
  if (accord) for (const r of refs) if (r.cle) accords[r.cle] = accord;
  // Un fichier du PC : le droit de le lire est revérifié à chaque fois (les fichiers joints sont dans le dossier de Léo).
  const F = deps.fichiers || await import('../fichiers.mjs');
  for (const r of refs) if (!r.id) { try { F.autorise(r.chemin); } catch (e) { return { texte: `Je ne peux plus lire « ${r.nom} » : ${e.message}`, humeur: 'desole' }; } }
  const r = await (deps.repondre || repondreDocuments)({ refs, question, avant, accord: d => accords[d.cle] || null, dejaDit: d => dits.has(d.cle), ...(deps.ia || {}) });
  const { documents = [], attente, ...reste } = r; for (const k of ['demandeAccord', 'suite', 'sansPc']) delete reste[k];
  const neufs = refs.slice(0, 5).map(x => { const d = documents.find(y => y.chemin === x.chemin); return { chemin: x.chemin, nom: x.nom, ...(x.id ? { id: x.id } : {}), ...(d ? { cle: d.cle } : {}) }; }).filter(x => x.cle);
  // Le code de cette question est mis dans les boutons d'accord (voir ACCORD).
  const code = randomUUID().slice(0, 6), pose = !!attente && !!r.formulaire;
  if (pose) reste.formulaire = { ...r.formulaire, autre: false, choix: r.formulaire.choix.map(c => ({ ...c, valeur: c.valeur.replace(/^document :/, `document ${code} :`) })) };
  if (id && neufs.length) S.majConversation(id, { document: { refs: neufs, question: estGlobale(question) && !question ? '' : question, accords: Object.fromEntries(Object.entries(accords).slice(-12)), dits: r.lecture ? [...new Set([...dits, ...documents.map(d => d.cle)])].slice(-12) : [...dits], attente: attente ? { ...attente, code } : null, demandeAccord: pose, sansPc: !!r.sansPc, quand: Date.now() } });
  return { ...reste, prive: true, documentsOuverts: neufs.map(x => ({ nom: x.nom })) };
}

// « Non, garde-le sur mon PC », et le PC n'a rien pour répondre : rien ne part, et Léo dit quoi faire.
function garderSurPc(id, S, e) {
  S.majConversation(id, { document: { ...e, accords: { ...e.accords, ...Object.fromEntries(e.refs.map(r => [r.cle, 'pc'])) }, attente: null, demandeAccord: false } });
  return { texte: 'D’accord, rien ne part en ligne. Pour te répondre sur ton PC, il me faut un cerveau allumé ici : dis « démarre Ollama », puis repose ta question.', humeur: 'content', prive: true, choix: ['Quel cerveau brancher ?'] };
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
