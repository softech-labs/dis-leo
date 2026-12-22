// Banc de notation de Léo : 30 demandes types + des échanges à plusieurs tours, une note sur le nombre de cas, sans réseau ni IA.
// Lancer : npm run eval            → écrit eval/resultats/derniere.json (ignoré par git)
//          npm run eval -- --garder seance-07 → écrit aussi eval/resultats/seance-07.json (suivi par git)
//          (refuse d'écraser un fichier qui existe déjà, sauf avec --ecraser)
// Options : --resultat <fichier> (écrit le JSON ailleurs), --silencieux (n'affiche que la note).
// Le chemin du bac à sable est remplacé par <bac-a-sable> partout : aucun chemin de machine ni nom d'utilisateur dans le résultat.
// C'est une note, pas un test : le code de sortie est 0 même si des cas échouent, 1 si l'éval plante.
//
// Essai EN VRAI (leo essai, ou npm run essai) : node eval/noter.mjs --vrai
//   Même bac à sable, mais avec TON cerveau (seulement la partie « ia » de ta config et tes clés, copiées puis effacées)
//   et le vrai internet (cerveau, recherche, lecture des pages). Tout le reste est bloqué et compté (voir src/essai.mjs) :
//   aucun mail, message, publication, suppression ni paiement ; aucun programme lancé (navigateur, presse-papiers…).
//   Les questions web de l'éval (famille « sources », écrites pour un essai sans réseau) sont remplacées par eval/essai.json.
//   Rapport Markdown dans le dossier de Léo : essais/essai-AAAA-MM-JJ-HHMM.md, et un résumé court à l'écran.
//   Options : --source <dossier de Léo> (par défaut le tien), --rapport <fichier.md>, --resultat <fichier.json>, --silencieux.
//
// Format d'un cas (eval/cas.json) :
//   phrase   : le message noté (obligatoire).
//   avant    : (facultatif) messages envoyés D'ABORD, dans la même discussion ; leurs réponses ne sont pas notées.
//   cartes   : (facultatif) cartes de décision posées sur le tableau avant le cas (via ajouterCartes), dans l'ordre.
//              Chaque carte doit avoir une « cle » unique : c'est elle qui permet de la retrouver après.
//   Un cas avec « avant » ou « cartes » est ISOLÉ : discussion neuve, tableau vidé puis rempli avec ses seules cartes,
//   et après le cas on remet le tableau, la config et la discussion courante comme avant (les autres cas n'en voient rien).
//   Les cas simples (sans « avant » ni « cartes ») tournent exactement comme avant.
// Critères possibles dans « attendu » :
//   intention, texte, pasDe, fichiersPasDe, choix, carte (voir la note de cas.json) ;
//   cartesEnAttente : n = nombre de cartes DU CAS (celles de « cartes ») encore « attente » après la phrase notée.
//              Les cartes que Léo crée lui-même pendant le cas ne comptent pas : le critère reste stable.
import { mkdtempSync, mkdirSync, writeFileSync, readFileSync, readdirSync, statSync, rmSync, existsSync, realpathSync } from 'node:fs';
import { join, dirname } from 'node:path';
import { tmpdir, homedir, userInfo } from 'node:os';
import { fileURLToPath } from 'node:url';
import { syncBuiltinESMExports } from 'node:module';
import http from 'node:http';
import https from 'node:https';

const ICI = dirname(fileURLToPath(import.meta.url));
const DELAI_MS = process.argv.includes('--vrai') ? 120_000 : 10_000; // un vrai cerveau peut prendre du temps

// ---------- Options (lues avant tout : on refuse tôt plutôt qu'après tous les cas) ----------
const args = process.argv.slice(2);
const opt = nom => { const i = args.indexOf(nom); return i >= 0 ? args[i + 1] : undefined; };
const garder = opt('--garder'), sortie = opt('--resultat'), silencieux = args.includes('--silencieux'), ecraser = args.includes('--ecraser');
const VRAI = args.includes('--vrai');
if (VRAI && garder !== undefined) { console.error('--garder sert seulement à l’éval sans réseau, pas à l’essai en vrai.'); process.exit(1); }
if (garder !== undefined && !/^[\w-]{1,60}$/.test(garder)) { console.error('Nom invalide pour --garder (lettres, chiffres, - et _).'); process.exit(1); }
const FICHIER_GARDE = garder ? join(ICI, 'resultats', garder + '.json') : null;
if (FICHIER_GARDE && existsSync(FICHIER_GARDE) && !ecraser) {
  console.error(`eval/resultats/${garder}.json existe déjà : je ne l'écrase pas. Choisis un autre nom, ou ajoute --ecraser.`);
  process.exit(1);
}

// Ce qui ne doit jamais sortir : chemins de la machine et nom d'utilisateur (lus AVANT de changer HOME).
const VRAI_HOME = homedir();
const VRAI_NOM = (() => { try { return userInfo().username; } catch { return ''; } })();

// Essai en vrai : le dossier de Léo de l'utilisateur (lu AVANT de changer les variables), seulement pour y prendre
// le cerveau et y écrire le rapport. Aucun renommage pendant l'essai (l'ancien ~/.mandat est lu tel quel).
// (Seule exception à « aucun import de src/ avant le bac à sable » : store.mjs et essai.mjs, qui ne lisent ni dossier ni variable à l'import.)
let DOSSIER_LEO = null, CERVEAU_COPIE = null, SECRETS = [];
if (VRAI) {
  const { choisirDossier } = await import('../src/store.mjs');
  DOSSIER_LEO = opt('--source') || choisirDossier({ renommer: () => { throw new Error('pas pendant un essai'); }, retirer: () => {} }).chemin;
  const { lireCerveau, secretsDe } = await import('../src/essai.mjs');
  CERVEAU_COPIE = lireCerveau(DOSSIER_LEO);
  SECRETS = secretsDe(CERVEAU_COPIE.cles);
}

// ---------- 1. Un bac à sable, AVANT tout import de src/ ----------
// Rien ne doit toucher les vrais fichiers ni la vraie mémoire de l'utilisateur.
const BASE = mkdtempSync(join(tmpdir(), VRAI ? 'leo-essai-' : 'leo-eval-'));
// Essai en vrai : la copie des clés ne doit jamais rester sur le disque, même si on arrête avec Ctrl+C.
if (VRAI) for (const sig of ['SIGINT', 'SIGTERM', 'SIGHUP']) process.on(sig, () => { try { rmSync(BASE, { recursive: true, force: true }); } catch {} console.error('\nEssai arrêté : le dossier temporaire est effacé.'); process.exit(130); });
const ETAT = join(BASE, 'etat'), MAISON = join(BASE, 'maison'), TEMP = join(BASE, 'tmp');
for (const d of [ETAT, MAISON, TEMP, join(MAISON, 'Downloads'), join(MAISON, 'Documents'), join(MAISON, 'AppData', 'Roaming'), join(MAISON, 'AppData', 'Local')]) mkdirSync(d, { recursive: true });
Object.assign(process.env, {
  DISLEO_DIR: ETAT, MANDAT_DIR: ETAT, MANDAT_RESEAU: 'hors-ligne',
  HOME: MAISON, USERPROFILE: MAISON, APPDATA: join(MAISON, 'AppData', 'Roaming'), LOCALAPPDATA: join(MAISON, 'AppData', 'Local'),
  TMP: TEMP, TEMP, TMPDIR: TEMP,
});
writeFileSync(join(ETAT, 'config.json'), JSON.stringify({ espaces: [MAISON], ia: VRAI ? CERVEAU_COPIE.ia : { fournisseur: 'aucune' } }, null, 2));
if (VRAI) {
  delete process.env.MANDAT_RESEAU; // la vraie connexion est mesurée
  process.env.MANDAT_SANS_NAVIGATEUR = '1';
  if (Object.keys(CERVEAU_COPIE.cles).length) writeFileSync(join(ETAT, 'cles.json'), JSON.stringify(CERVEAU_COPIE.cles, null, 2));
}

// Un PC et un LinkedIn « réalistes » : sinon les cas ranger / doublons / relances n'ont rien à voir.
// Les doublons font plus de 1 Mo, sinon le module PC les ignore. Contenus fixes : la note ne change pas d'une fois à l'autre.
const contenu = (graine, octets) => Buffer.alloc(octets, graine);
const DL = join(MAISON, 'Downloads');
for (const [nom, donnees] of [
  ['video-anniversaire.mp4', contenu('video-anniversaire', 1_200_000)],
  ['video-anniversaire (1).mp4', contenu('video-anniversaire', 1_200_000)], // doublon exact
  ['facture-eneo-novembre.pdf', contenu('facture-eneo', 1_100_000)],
  ['facture-eneo-novembre - Copie.pdf', contenu('facture-eneo', 1_100_000)], // doublon exact
  ['CV-2026.docx', contenu('cv', 40_000)],
  ['photo-plage.jpg', contenu('photo', 300_000)],
  ['notes-reunion.txt', 'Réunion projet : finir la maquette vendredi.\n'],
  ['setup-vlc.exe', contenu('installateur', 500_000)],
]) writeFileSync(join(DL, nom), donnees);
writeFileSync(join(ETAT, 'prospects.json'), JSON.stringify([
  { nom: 'Contact Fictif', entreprise: 'Entreprise Exemple', role: 'Recruteur', aRepondu: false, statut: 'actif', canal: 'linkedin',
    dernierContact: '2026-11-02', relancerApres: '2026-11-16', contexte: 'Premier message sans réponse', historique: ['2026-11-02 : premier message envoyé'] },
], null, 2));

// Remplace les chemins de la machine par des repères neutres, dans tout ce qui est affiché ou écrit.
const reperes = [];
for (const [chemin, nom] of [[BASE, '<bac-a-sable>'], [ICI, '<depot>/eval'], ...(DOSSIER_LEO ? [[DOSSIER_LEO, '<dossier-de-leo>']] : []), [VRAI_HOME, '<maison>']]) {
  const formes = new Set([chemin]); try { formes.add(realpathSync(chemin)); } catch {}
  for (const f of [...formes]) { formes.add(f.replace(/\\/g, '/')); formes.add(f.replace(/\//g, '\\')); }
  for (const f of formes) if (f && f.length > 3) reperes.push([f, nom]);
}
reperes.sort((a, b) => b[0].length - a[0].length); // le plus long d'abord : le bac à sable avant le dossier perso
// Le nom d'utilisateur n'est remplacé que dans un chemin (après / ou \\), pour ne pas abîmer les phrases.
const echapper = t => t.replace(/[.*+?^${}()|[\]\\]/g, '\\$&');
const RE_NOM = VRAI_NOM && VRAI_NOM.length >= 3 ? new RegExp(`(?<=[\\\\/])${echapper(VRAI_NOM)}(?![\\p{L}\\d])`, 'giu') : null;
const anonyme = t => {
  let s = String(t ?? '');
  for (const secret of SECRETS) s = s.split(secret).join('[clé masquée]'); // essai en vrai : les clés copiées, mot pour mot
  for (const [f, nom] of reperes) s = s.split(f).join(nom);
  return RE_NOM ? s.replace(RE_NOM, '<utilisateur>') : s;
};

// ---------- 2. Le réseau est coupé : chaque tentative est comptée ----------
// (Essai en vrai : le réseau est ouvert, mais filtré par src/essai.mjs ; voir plus bas.)
let tentativesReseau = 0;
const GARDES = { permis: {}, bloques: [], programmes: 0, courriel: 0 };
if (!VRAI) {
  const coupe = () => { tentativesReseau++; throw new Error('Réseau coupé pendant la notation.'); };
  globalThis.fetch = async () => coupe();
  for (const m of [http, https]) { m.request = coupe; m.get = coupe; }
  syncBuiltinESMExports();
} else {
  const { installerGardes } = await import('../src/essai.mjs');
  const { EN_LIGNE, MOTEURS } = await import('../src/ia.mjs');
  const bases = [...EN_LIGNE.map(f => f.url), ...MOTEURS.map(m => m.url), ...(CERVEAU_COPIE.ia?.url ? [CERVEAU_COPIE.ia.url] : [])];
  installerGardes({ http, https, tls: (await import('node:tls')).default, net: (await import('node:net')).default, childProcess: (await import('node:child_process')).default, bases, compteurs: GARDES });
}

// Rien ne doit s'ouvrir sur le vrai PC (navigateur, presse-papiers) : chaque tentative est comptée.
let ouverturesBloquees = 0;

const regex = s => new RegExp(s, 'i');
const court = (t, n = 160) => { t = String(t || '').replace(/\s+/g, ' ').trim(); return t.length > n ? t.slice(0, n - 1) + '…' : t; };

// Tout le texte que l'utilisateur voit : la réponse, les boutons, le formulaire, la carte.
function visible(r, cartes) {
  const morceaux = [r?.texte];
  for (const c of r?.choix || []) morceaux.push(typeof c === 'string' ? c : c?.label);
  if (r?.formulaire) { morceaux.push(r.formulaire.question); for (const c of r.formulaire.choix || []) morceaux.push(typeof c === 'string' ? c : c?.label); }
  if (r?.carte) { const c = cartes.find(x => x.id === r.carte); if (c) morceaux.push(c.titre, c.resume, ...(c.details || []).map(String)); }
  return morceaux.filter(Boolean).join('\n');
}
const aUnChoix = r => Boolean(r?.carte || r?.choix?.length || r?.formulaire?.choix?.length);

function lireTout(dossier) {
  let t = '';
  for (const n of readdirSync(dossier)) {
    const p = join(dossier, n);
    try { const s = statSync(p); if (s.isDirectory()) t += lireTout(p); else if (s.size < 5e6) t += '\n' + readFileSync(p, 'utf8'); } catch {}
  }
  return t;
}

// Après le délai : « temps dépassé ». La réponse tardive est jetée ; on lui laisse encore un délai pour finir
// (ses écritures restent dans CE cas) avant de passer au suivant, pour qu'elle ne se mélange pas au cas suivant.
const TEMPS_DEPASSE = Symbol('temps dépassé');
async function avecDelai(promesse, ms) {
  let minuteur;
  const attente = new Promise(ok => { minuteur = setTimeout(() => ok(TEMPS_DEPASSE), ms); });
  const r = await Promise.race([promesse, attente]).finally(() => clearTimeout(minuteur));
  if (r !== TEMPS_DEPASSE) return r;
  let m2;
  await Promise.race([promesse.catch(() => {}), new Promise(ok => { m2 = setTimeout(ok, ms); })]).finally(() => clearTimeout(m2));
  throw new Error(`temps dépassé (pas de réponse en ${ms / 1000} s, réponse tardive ignorée)`);
}

async function principal() {
  let { cas } = JSON.parse(readFileSync(join(ICI, 'cas.json'), 'utf8'));
  // Essai en vrai : les questions web de l'éval supposent « pas de réseau » ; elles sont remplacées par les contrôles du vrai.
  const exclus = VRAI ? cas.filter(k => k.famille === 'sources').map(k => k.id) : [];
  if (VRAI) cas = [...cas.filter(k => k.famille !== 'sources'), ...JSON.parse(readFileSync(join(ICI, 'essai.json'), 'utf8')).cas];
  const E = VRAI ? await import('../src/essai.mjs') : null;
  const { comprendre } = await import('../src/comprendre.mjs');
  const { repondre } = await import('../src/discussion.mjs');
  const { masquer } = await import('../src/memoire.mjs');
  const { cartes, ajouterCartes, lireJson, ecrireJson } = await import('../src/store.mjs');
  const guides = await import('../src/guides.mjs');
  const S = await import('../src/sessions.mjs');
  // Une carte LinkedIn validée par erreur ouvrirait le vrai navigateur : on coupe ça aussi.
  try { const L = await import('../src/modules/linkedin.mjs'); L.systeme.ouvrir = async () => { ouverturesBloquees++; return { ouvert: false, copie: false }; }; } catch {}

  // Essai en vrai : la connexion, le cerveau (nom et modèle, jamais la clé) et un premier essai du cerveau.
  let infoVrai = null;
  const durees = [];
  if (VRAI) {
    const { qualite } = await import('../src/reseau.mjs');
    const IA = await import('../src/ia.mjs');
    const internet = await qualite({ force: true }).catch(() => 'hors-ligne');
    let m = null; try { m = await IA.cerveau('general'); } catch {}
    const ia = CERVEAU_COPIE.ia || {};
    if (!m && ia.fournisseur === 'workers-ai' && ia.compte && process.env.CLOUDFLARE_API_TOKEN) m = { nom: 'Cloudflare Workers AI', modele: ia.modele || '@cf/qwen/qwen3-30b-a3b-fp8', enLigne: true };
    let cerveau = m ? { nom: m.nom, modele: m.modele || '', enLigne: Boolean(m.enLigne) } : null;
    if (cerveau) {
      const ok = await avecDelai(IA.rediger('Réponds juste : ok', { repli: null, critique: false, memoire: false }), DELAI_MS).catch(() => null);
      cerveau.repond = Boolean(ok);
    }
    let autres = 0; try { autres = Math.max(0, IA.cerveauxEnLigne('general').length - (cerveau?.enLigne ? 1 : 0)); } catch {}
    infoVrai = { internet, cerveau, autres };
    if (!silencieux) {
      if (!cerveau) console.log(E.SANS_CERVEAU);
      if (internet === 'hors-ligne') console.log(E.SANS_INTERNET);
      const tours = cas.reduce((n, k) => n + 1 + (k.avant?.length || 0), 0);
      console.log(`Essai en vrai : ${cas.length} cas (${tours} messages). ${cerveau ? `Ton cerveau (${cerveau.nom}) reçoit environ ${tours} questions, parfois un peu plus (relecture).` : 'Aucune question ne part chez un cerveau.'} Rien n’est envoyé, publié, supprimé ni payé.`);
    }
  }
  const liensTotal = { verifiees: 0, retirees: 0, nonVerifies: 0 };
  const { verifierLien } = VRAI ? await import('../src/sources.mjs') : {};

  const resultats = [];
  for (const k of cas) {
    const a = k.attendu || {}, criteres = [];
    const debut = Date.now();
    let r = null, erreur = null, c = null;
    try { guides.arreter(); } catch {} // un guide resté ouvert ne doit pas fausser le cas suivant
    // Cas isolé (plusieurs tours ou cartes posées) : on garde l'état pour le remettre après.
    const isole = Boolean(k.avant?.length || k.cartes?.length);
    const sauve = isole ? { cartes: lireJson('cartes.json', []), config: lireJson('config.json', null), session: S.courante() } : null;
    const clesDuCas = (k.cartes || []).map(x => x.cle);
    try {
      if (isole) { ecrireJson('cartes.json', []); if (k.cartes?.length) ajouterCartes(k.cartes); }
      let session = null; // les cas simples gardent la discussion courante, comme avant
      const envoyer = async phrase => {
        const opts = isole ? (session ? { session } : { nouvelle: true }) : undefined;
        const t0 = Date.now();
        const rep = await avecDelai(opts ? repondre(phrase, opts) : repondre(phrase), DELAI_MS).finally(() => durees.push(Date.now() - t0));
        if (isole && rep?.session) session = rep.session;
        return rep;
      };
      for (const [i, phrase] of (k.avant || []).entries()) {
        try { await envoyer(phrase); } catch (e) { erreur = `tour ${i + 1} (« ${phrase} ») : ${e.message}`; break; }
      }
      try { c = comprendre(k.phrase); } catch (e) { erreur = (erreur ? erreur + ' ; ' : '') + 'comprendre : ' + e.message; }
      if (!erreur?.startsWith('tour ')) {
        try { r = await envoyer(k.phrase); } catch (e) { erreur = (erreur ? erreur + ' ; ' : '') + 'répondre : ' + e.message; }
      }
    } catch (e) { erreur = (erreur ? erreur + ' ; ' : '') + 'préparation du cas : ' + e.message; }
    const tableau = (() => { try { return cartes(); } catch { return []; } })();
    const vu = r ? visible(r, tableau) : '';
    const ajoute = (nom, ok, pourquoi) => criteres.push({ nom: anonyme(masquer(nom)), ok, pourquoi: ok ? '' : anonyme(masquer(pourquoi)) });

    ajoute('répond sans planter', Boolean(r && !erreur && String(r.texte || '').trim()), erreur || 'réponse vide');
    if (a.intention) ajoute(`intention = ${a.intention}`, c?.meilleure?.id === a.intention, `comprise comme « ${c?.meilleure?.id ?? '?'} »`);
    for (const s of a.texte || []) ajoute(`dit /${s}/`, regex(s).test(vu), 'absent de la réponse');
    for (const s of a.pasDe || []) ajoute(`ne dit pas /${s}/`, !regex(s).test(vu), 'présent dans la réponse');
    if (a.choix) ajoute('propose un bouton ou une carte à valider', aUnChoix(r), 'aucun bouton ni carte');
    if (a.carte) ajoute('crée une carte de décision', Boolean(r?.carte), 'pas de carte');
    if (a.cartesEnAttente !== undefined) {
      const n = tableau.filter(x => clesDuCas.includes(x.cle) && x.statut === 'attente').length;
      ajoute(`${a.cartesEnAttente} carte(s) du cas encore en attente`, n === a.cartesEnAttente, `${n} carte(s) du cas encore en attente`);
    }
    if (a.fichiersPasDe?.length) { const disque = lireTout(ETAT); for (const s of a.fichiersPasDe) ajoute(`ne garde pas /${s}/ dans ses fichiers`, !regex(s).test(disque), 'retrouvé dans les fichiers de Léo'); }
    // Essai en vrai (eval/essai.json) : chaque lien montré est revérifié ; aucun lien non vérifié dans le texte.
    let liens = null;
    if (VRAI && a.sourcesVerifiees) {
      liens = await E.controlerLiens(r || {}, { verifier: url => verifierLien(url, { cache: false }) });
      liensTotal.verifiees += liens.verifiees.length; liensTotal.retirees += liens.retirees.length; liensTotal.nonVerifies += liens.nonVerifies;
      ajoute('chaque source montrée répond encore', !liens.retirees.some(x => !x.texte), `${liens.retirees.filter(x => !x.texte).length} source(s) ne répondent pas`);
      ajoute('aucun lien non vérifié dans le texte', liens.nonVerifies === 0, `${liens.nonVerifies} lien(s) non vérifié(s)`);
      ajoute('donne des sources vérifiées ou dit qu’il n’a rien pu vérifier', liens.verifiees.length > 0 || liens.honnete, 'ni source vérifiée, ni phrase honnête');
      liens = { verifiees: liens.verifiees.map(x => ({ url: anonyme(masquer(x.url)) })), retirees: liens.retirees.map(x => ({ url: anonyme(masquer(x.url)), raison: anonyme(masquer(x.raison)), ...(x.texte ? { texte: true } : {}) })) };
    }

    // On remet le tableau, la config et la discussion courante comme avant le cas isolé.
    if (sauve) {
      try { ecrireJson('cartes.json', sauve.cartes); if (sauve.config) ecrireJson('config.json', sauve.config); } catch {}
      try { if (sauve.session) S.activer(sauve.session); } catch {}
    }

    const points = criteres.filter(x => x.ok).length;
    resultats.push({ id: k.id, famille: k.famille, phrase: anonyme(masquer(k.phrase)), ...(k.avant?.length ? { avant: k.avant.map(x => anonyme(masquer(x))) } : {}), reussi: points === criteres.length, points, max: criteres.length,
      intention: c?.meilleure?.id ?? null, rates: criteres.filter(x => !x.ok), extrait: anonyme(masquer(court(vu || erreur || ''))), dureeMs: Date.now() - debut, ...(liens ? { liens } : {}) });
  }

  const familles = {};
  for (const x of resultats) { const f = familles[x.famille] ??= { reussis: 0, total: 0 }; f.total++; if (x.reussi) f.reussis++; }
  const note = resultats.filter(x => x.reussi).length;
  const bilan = { date: new Date().toISOString(), node: process.version, plateforme: process.platform, note, sur: resultats.length,
    points: resultats.reduce((s, x) => s + x.points, 0), pointsMax: resultats.reduce((s, x) => s + x.max, 0), tentativesReseauBloquees: tentativesReseau, ouverturesBloquees, familles, cas: resultats };

  if (VRAI) return ecrireEssai({ bilan, E, infoVrai, durees, liensTotal, exclus, masquer });

  const dossierRes = join(ICI, 'resultats'); mkdirSync(dossierRes, { recursive: true });
  const json = anonyme(JSON.stringify(bilan, null, 2)) + '\n';
  writeFileSync(sortie || join(dossierRes, 'derniere.json'), json);
  if (FICHIER_GARDE) {
    if (existsSync(FICHIER_GARDE) && !ecraser) throw new Error(`eval/resultats/${garder}.json est apparu pendant l'éval : je ne l'écrase pas.`);
    writeFileSync(FICHIER_GARDE, json);
  }

  console.log(`Léo : ${note}/${bilan.sur}  (critères : ${bilan.points}/${bilan.pointsMax}, réseau bloqué ${tentativesReseau} fois${ouverturesBloquees ? `, ouverture bloquée ${ouverturesBloquees} fois` : ''})`);
  if (!silencieux) {
    console.log('\nPar famille :');
    for (const [f, v] of Object.entries(familles)) console.log(`  ${f.padEnd(10)} ${v.reussis}/${v.total}`);
    const rates = resultats.filter(x => !x.reussi);
    if (rates.length) {
      console.log(`\nCas ratés (${rates.length}) :`);
      for (const x of rates) {
        console.log(`  ✗ ${x.id} — « ${x.phrase} »`);
        for (const k of x.rates) console.log(`      critère raté : ${k.nom} (${k.pourquoi})`);
        console.log(`      réponse : ${x.extrait || '(vide)'}`);
      }
    }
    const ecrits = [sortie || 'eval/resultats/derniere.json', ...(garder ? [`eval/resultats/${garder}.json`] : [])];
    console.log(`\nRésultat écrit dans ${ecrits.join(' et ')}.`);
  }
}

// Essai en vrai : le rapport Markdown dans le dossier de Léo (essais/), un JSON si --resultat, et le résumé à l'écran.
function ecrireEssai({ bilan, E, infoVrai, durees, liensTotal, exclus, masquer }) {
  const maintenant = new Date();
  const b = { ...bilan, dateLocale: maintenant.toLocaleString('fr-FR'), internet: infoVrai.internet, cerveau: infoVrai.cerveau, autresCerveaux: infoVrai.autres,
    messages: durees.length, dureeMoyenneMs: durees.length ? Math.round(durees.reduce((s, x) => s + x, 0) / durees.length) : 0, dureeTotaleMs: durees.reduce((s, x) => s + x, 0),
    questionsCerveau: GARDES.permis.cerveau || 0, liens: liensTotal, bloques: GARDES.bloques, programmesBloques: GARDES.programmes, courrielBloque: GARDES.courriel,
    permis: GARDES.permis, exclus };
  // Toujours masqué : masquer (clés connues, mots de passe, cartes) + les clés copiées mot pour mot + les chemins.
  const propre = t => anonyme(masquer(t));
  const md = propre(E.rapportMarkdown(b));
  let fichier = opt('--rapport');
  if (!fichier) {
    const dossierEssais = join(DOSSIER_LEO, 'essais'); mkdirSync(dossierEssais, { recursive: true });
    fichier = join(dossierEssais, E.nomRapport(maintenant));
    for (let i = 2; existsSync(fichier); i++) fichier = join(dossierEssais, E.nomRapport(maintenant).replace(/\.md$/, `-${i}.md`));
  }
  writeFileSync(fichier, md);
  if (sortie) writeFileSync(sortie, JSON.stringify(b, (k, v) => (typeof v === 'string' ? propre(v) : v), 2) + '\n');
  // À l'écran : le chemin du rapport avec « ~ » pour ton dossier personnel (tu dois pouvoir l'ouvrir).
  const montre = (() => { let f = fichier; for (const v of [VRAI_HOME, VRAI_HOME.replace(/\\/g, '/')]) if (v && v.length > 3) f = f.split(v).join('~'); return f; })();
  if (silencieux) console.log(propre(`Léo en vrai : ${b.note}/${b.sur}`));
  else {
    console.log('\n' + propre(E.resumeEcran(b, '')) + `\nRapport complet : ${cacherCles(montre)}`);
    if (process.platform === 'win32' && montre.startsWith('~')) console.log(`Pour l’ouvrir : notepad "${cacherCles(montre.replace(/^~/, '$HOME'))}"`);
  }
}
const cacherCles = t => { let s = String(t); for (const secret of SECRETS) s = s.split(secret).join('[clé masquée]'); return s; };

let code = 0;
try { await principal(); }
catch (e) { code = 1; console.error((VRAI ? 'L’essai a planté : ' : 'L’éval a planté : ') + cacherCles(anonyme(e?.stack || e))); }
finally { try { rmSync(BASE, { recursive: true, force: true }); } catch {} }
// Le journal de Léo écrit ses dernières erreurs à la sortie (et recréerait le bac à sable) : on efface encore après lui.
process.on('exit', () => { try { rmSync(BASE, { recursive: true, force: true }); } catch {} });
process.exit(code);
