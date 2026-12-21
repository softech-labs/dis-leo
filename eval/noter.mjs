// Banc de notation de Léo : 30 demandes types + des échanges à plusieurs tours, une note sur le nombre de cas, sans réseau ni IA.
// Lancer : npm run eval            → écrit eval/resultats/derniere.json (ignoré par git)
//          npm run eval -- --garder seance-07 → écrit aussi eval/resultats/seance-07.json (suivi par git)
//          (refuse d'écraser un fichier qui existe déjà, sauf avec --ecraser)
// Options : --resultat <fichier> (écrit le JSON ailleurs), --silencieux (n'affiche que la note).
// Le chemin du bac à sable est remplacé par <bac-a-sable> partout : aucun chemin de machine ni nom d'utilisateur dans le résultat.
// C'est une note, pas un test : le code de sortie est 0 même si des cas échouent, 1 si l'éval plante.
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
const DELAI_MS = 10_000;

// ---------- Options (lues avant tout : on refuse tôt plutôt qu'après tous les cas) ----------
const args = process.argv.slice(2);
const opt = nom => { const i = args.indexOf(nom); return i >= 0 ? args[i + 1] : undefined; };
const garder = opt('--garder'), sortie = opt('--resultat'), silencieux = args.includes('--silencieux'), ecraser = args.includes('--ecraser');
if (garder !== undefined && !/^[\w-]{1,60}$/.test(garder)) { console.error('Nom invalide pour --garder (lettres, chiffres, - et _).'); process.exit(1); }
const FICHIER_GARDE = garder ? join(ICI, 'resultats', garder + '.json') : null;
if (FICHIER_GARDE && existsSync(FICHIER_GARDE) && !ecraser) {
  console.error(`eval/resultats/${garder}.json existe déjà : je ne l'écrase pas. Choisis un autre nom, ou ajoute --ecraser.`);
  process.exit(1);
}

// Ce qui ne doit jamais sortir : chemins de la machine et nom d'utilisateur (lus AVANT de changer HOME).
const VRAI_HOME = homedir();
const VRAI_NOM = (() => { try { return userInfo().username; } catch { return ''; } })();

// ---------- 1. Un bac à sable, AVANT tout import de src/ ----------
// Rien ne doit toucher les vrais fichiers ni la vraie mémoire de l'utilisateur.
const BASE = mkdtempSync(join(tmpdir(), 'leo-eval-'));
const ETAT = join(BASE, 'etat'), MAISON = join(BASE, 'maison'), TEMP = join(BASE, 'tmp');
for (const d of [ETAT, MAISON, TEMP, join(MAISON, 'Downloads'), join(MAISON, 'Documents'), join(MAISON, 'AppData', 'Roaming'), join(MAISON, 'AppData', 'Local')]) mkdirSync(d, { recursive: true });
Object.assign(process.env, {
  DISLEO_DIR: ETAT, MANDAT_DIR: ETAT, MANDAT_RESEAU: 'hors-ligne',
  HOME: MAISON, USERPROFILE: MAISON, APPDATA: join(MAISON, 'AppData', 'Roaming'), LOCALAPPDATA: join(MAISON, 'AppData', 'Local'),
  TMP: TEMP, TEMP, TMPDIR: TEMP,
});
writeFileSync(join(ETAT, 'config.json'), JSON.stringify({ espaces: [MAISON], ia: { fournisseur: 'aucune' } }, null, 2));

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
for (const [chemin, nom] of [[BASE, '<bac-a-sable>'], [ICI, '<depot>/eval'], [VRAI_HOME, '<maison>']]) {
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
  for (const [f, nom] of reperes) s = s.split(f).join(nom);
  return RE_NOM ? s.replace(RE_NOM, '<utilisateur>') : s;
};

// ---------- 2. Le réseau est coupé : chaque tentative est comptée ----------
let tentativesReseau = 0;
const coupe = () => { tentativesReseau++; throw new Error('Réseau coupé pendant la notation.'); };
globalThis.fetch = async () => coupe();
for (const m of [http, https]) { m.request = coupe; m.get = coupe; }
syncBuiltinESMExports();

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
  const { cas } = JSON.parse(readFileSync(join(ICI, 'cas.json'), 'utf8'));
  const { comprendre } = await import('../src/comprendre.mjs');
  const { repondre } = await import('../src/discussion.mjs');
  const { masquer } = await import('../src/memoire.mjs');
  const { cartes } = await import('../src/store.mjs');
  const guides = await import('../src/guides.mjs');
  const { ajouterCartes, lireJson, ecrireJson } = await import('../src/store.mjs');
  const S = await import('../src/sessions.mjs');
  // Une carte LinkedIn validée par erreur ouvrirait le vrai navigateur : on coupe ça aussi.
  try { const L = await import('../src/modules/linkedin.mjs'); L.systeme.ouvrir = async () => { ouverturesBloquees++; return { ouvert: false, copie: false }; }; } catch {}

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
        const rep = await avecDelai(opts ? repondre(phrase, opts) : repondre(phrase), DELAI_MS);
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

    // On remet le tableau, la config et la discussion courante comme avant le cas isolé.
    if (sauve) {
      try { ecrireJson('cartes.json', sauve.cartes); if (sauve.config) ecrireJson('config.json', sauve.config); } catch {}
      try { if (sauve.session) S.activer(sauve.session); } catch {}
    }

    const points = criteres.filter(x => x.ok).length;
    resultats.push({ id: k.id, famille: k.famille, phrase: anonyme(masquer(k.phrase)), ...(k.avant?.length ? { avant: k.avant.map(x => anonyme(masquer(x))) } : {}), reussi: points === criteres.length, points, max: criteres.length,
      intention: c?.meilleure?.id ?? null, rates: criteres.filter(x => !x.ok), extrait: anonyme(masquer(court(vu || erreur || ''))), dureeMs: Date.now() - debut });
  }

  const familles = {};
  for (const x of resultats) { const f = familles[x.famille] ??= { reussis: 0, total: 0 }; f.total++; if (x.reussi) f.reussis++; }
  const note = resultats.filter(x => x.reussi).length;
  const bilan = { date: new Date().toISOString(), node: process.version, plateforme: process.platform, note, sur: resultats.length,
    points: resultats.reduce((s, x) => s + x.points, 0), pointsMax: resultats.reduce((s, x) => s + x.max, 0), tentativesReseauBloquees: tentativesReseau, ouverturesBloquees, familles, cas: resultats };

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

let code = 0;
try { await principal(); }
catch (e) { code = 1; console.error('L’éval a planté : ' + anonyme(e?.stack || e)); }
finally { try { rmSync(BASE, { recursive: true, force: true }); } catch {} }
process.exit(code);
