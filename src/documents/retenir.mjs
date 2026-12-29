// « Je retiens ? » : après avoir expliqué un papier, Léo propose d'en garder l'utile. Rien n'est gardé sans un clic,
// et la liste est montrée AVANT : chaque ligne se décoche. Salaire, santé et numéros d'identité sont décochés d'avance.
// Tout reste sur le PC (papiers-retenus.json) : ce fichier n'est jamais mis dans ce qu'un cerveau en ligne reçoit.
// Chaque papier garde son nom, son chemin et sa date, pour retrouver l'original. Tout est écrit par le code, sans cerveau.
import { randomUUID } from 'node:crypto';
import { lireJson, ecrireJson } from '../store.mjs';
import { masquer } from '../memoire.mjs';

const FICHIER = 'papiers-retenus.json', MAX_LIGNES = 24, MAX_PAPIERS = 300;
const court = (t, n) => { t = String(t || '').replace(/\s+/g, ' ').trim(); return t.length > n ? t.slice(0, n - 1) + '…' : t; };
const lire = () => { const x = lireJson(FICHIER, {}); return { papiers: Array.isArray(x?.papiers) ? x.papiers : [], non: Array.isArray(x?.non) ? x.non : [] }; };
export const papiers = () => lire().papiers;

// ---------- Ce qui est décoché d'avance ----------
const mot = s => new RegExp(`(?<![\\p{L}])(?:${s})(?![\\p{L}])`, 'iu');
const SANTE = mot('santé|m[ée]dic\\p{L}*|m[ée]decins?|maladies?|malade|diagnosti\\p{L}*|traitements?|vaccin\\p{L}*|allergi\\p{L}*|groupe(?: sanguin)?|rh[ée]sus|h[ôo]pital|hospitalis\\p{L}*|clinique|chirurgi\\p{L}*|op[ée]ration|grossesse|enceinte|accouchement|handicap\\p{L}*|invalidit[ée]|patiente?|atteinte? (?:de|d.)|arr[êe]t (?:de travail|maladie)|sympt[ôo]mes?|glyc[ée]mie|h[ée]moglobine|cholest[ée]rol|tension|paludisme|malaria|cancer|tumeur|diab[èe]te|diab[ée]tique|asthm\\p{L}*|typho[ïi]de|tuberculose|h[ée]patite|dr[ée]panocyt\\p{L}*|s[ée]ropositi\\p{L}*|s[ée]rologie|vih|sida|d[ée]pression|psy\\p{L}*|posologie|comprim[ée]s?|dose|sang|g[ée]notype|[ée]lectrophor[èe]se|oncologie|cardiologie|maternit[ée]|incapacit[ée]|rqth|aah|ald|charge virale|pathologi\\p{L}*|imc|ordonnance');
const SALAIRE = mot('salaires?|salariale?|r[ée]mun[ée]r\\p{L}*|appointements?|per[çc](?:oi|ev|u)\\p{L}*|brut|net [àa] payer|net imposable|primes?|cotisations?|retenues?|indemnit[ée]s?|gratification|taux horaire|revenus?|pension|rsa|quotient familial|solde de tout compte|salary|wage');
const IDENTITE = mot('passe?port|cni|c\\.n\\.i\\.?|carte (?:nationale|d.identit[ée]|de s[ée]jour|vitale|consulaire|d.[ée]lecteur)|titre de s[ée]jour|r[ée]c[ée]piss[ée]|identit[ée]|s[ée]cu(?:rit[ée] sociale)?|cnps|nas|nir|niu|contribuable|matricule|permis|visa|num[ée]ro fiscal|n[ée](?:e|\\(e\\))? (?:le|en|[àa])|ddn|cin|nina|naissance|birth|nationalit[ée]|t[ée]l(?:[ée]phone)?|portable|adresse|domicile|courriel|e-?mail');
const PRIVE = mot('religion|religieu\\p{L}*|confession|ethnie|tribu|syndicat|syndiqu[ée]e?|parti politique|orientation sexuelle|culte|clan|situation (?:familiale|matrimoniale)|[ée]tat civil|divorc[ée]e?|asile|r[ée]fugi[ée]e?|immigration|statut au canada|condamn\\p{L}*|infraction|peine|casier judiciaire');
const ARGENT = /\d\s?(?:F\s?CFA|FCFA|CFA|XAF|XOF|€|euros?|EUR|\$|dollars?|CAD|F(?![\p{L}]))/iu, TRAVAIL = /paie|de travail|embauche|emploi/, PRIX = /facture|devis|quittance|reçu|location|règlement|réunion/, SOIN = /analyses de santé|ordonnance/;
const serre = v => String(v).replace(/(?<=\d)[ \u00a0\u202f.-](?=\d)/g, '');
// papierSante : le papier entier parle de santé (certificat médical…) : rien n'est coché d'avance.
export const parleDeSante = (sorte, texte) => SOIN.test(sorte || '') || /certificat|attestation|lettre|convocation/.test(sorte || 'lettre') && /certificat m[ée]dical|m[ée]decin|patiente?(?![\p{L}])|atteinte? (?:de|d.)|hospital|h[ôo]pital|clinique|arr[êe]t (?:maladie|de travail)/iu.test(texte);
export function sensible({ nom, valeur }, sorte, papierSante = SOIN.test(sorte || '')) {
  const t = `${nom} ${valeur}`;
  if (papierSante || SANTE.test(t)) return 'santé';
  if (SALAIRE.test(t) || TRAVAIL.test(sorte || '') && ARGENT.test(valeur)) return 'salaire';
  if (IDENTITE.test(t) || !ARGENT.test(valeur) && /\d{7,}/.test(serre(valeur))) return 'numéro ou détail personnel';
  if (PRIVE.test(t)) return 'vie privée';
  return ARGENT.test(valeur) && !PRIX.test(sorte || '') ? 'argent' : null; // un prix de facture ou de loyer : oui ; le reste : à toi de le cocher
}
// Ce qui ouvre un compte n'est JAMAIS proposé, même décoché : mot de passe, code, clé, carte, compte en banque.
const OUVRE = mot('mots? de passe|mdp|password|codes?(?! postal)|pin|puk|cvv|cvc|cryptogramme|expiration|expire|token|jeton|cl[ée]s?|key|identifiants?|login|nip|otp|pass(?:code)?|digicode|(?:nom d.)?utilisateur|user(?:name)?|(?:question|r[ée]ponse) secr[èe]te|transit|(?:n[°o]|num[ée]ro) d.institution|folio|phrase (?:secr[èe]te|de r[ée]cup[ée]ration)|secrets?|iban|rib|bic|swift|(?:n[°o]|num[ée]ro) de (?:compte|carte)|comptes?(?: bancaire)?|carte bancaire|wifi|wi-fi');
const interdit = (nom, valeur) => { const e = `${nom} : ${valeur}`; return OUVRE.test(nom) || masquer(e) !== e || /\d{20,}/.test(serre(valeur)) || mot('iban|rib|mots? de passe|mdp|code (?:pin|secret|d.acc[èe]s)').test(valeur); };

// ---------- Les lignes qu'on peut garder ----------
const ESSENTIEL = new Set(['Type de document', 'Personne', 'Poste', 'Période', 'Depuis', 'Montant', 'Montants', 'Net à payer', 'Salaire', 'À payer', 'Total', 'Prix total', 'Loyer', 'Solde', 'Moyenne générale', 'Décision', 'Rendez-vous', 'À apporter', 'À faire', 'Fait', 'Signé par']);
const A_VOIR = new Set(['Solde', 'Rendez-vous', 'À apporter']); // un solde, un rendez-vous (hôpital, tribunal…) : jamais coché d'avance
// Une ligne « Nom : valeur » prise telle quelle dans le papier n'est cochée d'avance que si son nom est connu et sans danger :
// une liste de mots interdits oublie toujours un cas. Les autres sont montrées, décochées.
const SUR = /^(?:employeur|entreprise|soci[ée]t[ée]|[ée]tablissement|[ée]cole|client|fournisseur|objet|(?:n\/)?r[ée]f(?:[ée]rence)?|ville|lieu|date(?: limite| d.[ée]ch[ée]ance| de la r[ée]union)?|[ée]ch[ée]ance|dur[ée]e.*|pr[ée]avis.*|d[ée]p[ôo]t de garantie|loyer.*|charges|surface|garantie|horaires?|cong[ée]s.*|classe|trimestre|ann[ée]e scolaire|moyenne.*|rang|absences|conseil de classe|pr[ée]sents|d[ée]cisions?|prochaine r[ée]union)$/iu;
const plat = t => String(t).toLowerCase().normalize('NFD').replace(/[^a-z0-9]/g, '');
// fiche : celle de fiche.mjs ; blocs : le texte du papier, pour les lignes « Nom : valeur » qu'elle n'a pas prises.
export function lignesDe(fiche, blocs = []) {
  const l = [], vus = [], sante = parleDeSante(fiche.sorte, blocs.map(b => b.texte).join('\n').slice(0, 20_000));
  const poser = (nom, valeur, essentiel, connu = true) => {
    if (interdit(nom, valeur)) return;
    nom = court(nom, 50); valeur = court(valeur, 200); const p = plat(valeur);
    if (!p || vus.some(x => x === p || p.length > 5 && x.includes(p)) || l.length >= MAX_LIGNES) return;
    vus.push(p); const s = sensible({ nom, valeur }, fiche.sorte, sante) || (connu ? null : 'à toi de voir'); l.push({ nom, valeur, essentiel, ...(s ? { sensible: s } : {}) });
  };
  if (fiche.sorte) poser('Type de document', fiche.sorte.replace(/^une? /, ''), true);
  for (const c of fiche.champs) for (const v of [].concat(c.valeur)) {
    const m = c.nom === 'Montants' && /^([^|:\d]{3,40}?)\s*[|:]\s*(.+)$/.exec(v); // « Net à payer : 144 000 FCFA » : son vrai nom
    m ? poser(m[1], m[2].replace(/\s*\|\s*/g, ', '), true) : poser(c.nom, String(v).replace(/\s*\|\s*/g, ', '), ESSENTIEL.has(c.nom), !A_VOIR.has(c.nom));
  }
  for (const b of blocs) for (const x of String(b.texte).split('\n')) {
    if (x.length > 200) continue;
    const m = /^\s*[-•]?\s*(\p{L}[^:|\n\d]{2,38}?)\s*:\s*(\S[^|\n]{0,140})$/u.exec(x); if (m && m[1].split(/\s+/).length <= 5) poser(m[1], m[2], false, SUR.test(m[1]));
  }
  return l;
}

// ---------- La carte ----------
const PAS_A_TOI = /météo/; // rien à garder : ça change chaque jour
const CODE = '[a-f0-9]{6}', CLIC = new RegExp(`^\\s*retenir (${CODE}) : (tout|essentiel|cette fois|non|rien|garder ?([\\d, ]*))\\s*$`, 'i');
const nomme = p => `« ${court(p.nom, 60)} »`;
// papier : { sorte, champs, blocs, nom, chemin, cle } → la carte à montrer, ou null (déjà répondu, ou pas un papier dont on garde des faits).
// Dans la discussion, Léo ne note que QUEL papier attend une réponse : aucun de ses mots avant ton clic.
export function proposer(papier, { id, S, demande = false }) {
  if (!id || !papier?.cle) return null;
  const { papiers: l, non } = lire(), c = S.conversation(id), avant = c.aRetenir?.cle === papier.cle ? c.aRetenir : null;
  if (!demande && (l.some(p => p.cle === papier.cle) || non.includes(papier.cle) || c.pasRetenir?.includes(papier.cle) || !papier.sorte || PAS_A_TOI.test(papier.sorte))) return null;
  const lignes = lignesDe(papier, papier.blocs); if (!lignes.length || !demande && lignes.length < 3) return null;
  const code = avant?.code || randomUUID().slice(0, 6);
  S.majConversation(id, { aRetenir: { code, nom: papier.nom, chemin: papier.chemin, cle: papier.cle, ...(papier.id ? { id: papier.id } : {}) } });
  return { question: `Je retiens ${nomme(papier)} ? Tu verras la liste avant, et tout reste sur ton PC.`, autre: false, choix: [
    { label: 'Tout', valeur: `retenir ${code} : tout` }, { label: 'Seulement l’essentiel', valeur: `retenir ${code} : essentiel` },
    { label: 'Juste cette fois', valeur: `retenir ${code} : cette fois` }, { label: 'Non', valeur: `retenir ${code} : non` }] };
}
const dit = (texte, humeur = 'content') => ({ texte, humeur, prive: true });
// Un clic sur la carte. Un vieux bouton ne change jamais rien. relire(a) : le papier, relu sur le PC au moment du clic.
export async function repondreClic(t, { id, S, relire }) {
  const m = CLIC.exec(t); if (!m) return null;
  const c = id ? S.conversation(id) : {}, a = c.aRetenir;
  if (!a || a.code !== m[1].toLowerCase()) return dit('Ce bouton n’est plus valable : je n’ai rien changé à ce que j’ai en mémoire.', 'question');
  const quoi = m[2].toLowerCase(), fermer = () => S.majConversation(id, { aRetenir: null, pasRetenir: [...new Set([a.cle, ...(c.pasRetenir || [])])].slice(0, 20) });
  if (quoi === 'cette fois') { fermer(); return dit(`D’accord. On peut encore parler de ${nomme(a)} dans cette discussion, mais je n’en garde rien dans ma mémoire.`); }
  if (quoi === 'rien') { fermer(); return dit('D’accord, je n’ai rien gardé.'); }
  if (quoi === 'non') { fermer(); const x = lire(); ecrireJson(FICHIER, { ...x, non: [...new Set([a.cle, ...x.non])].slice(0, 500) }); return dit(`D’accord, je n’ai rien gardé, et je ne te le redemanderai pas pour ${nomme(a)}.`); }
  let papier = null; try { papier = await relire(a); } catch { /* fichier parti ou fermé */ }
  if (papier?.cle !== a.cle) { S.majConversation(id, { aRetenir: null }); return dit(`Je n’arrive pas à relire ${nomme(a)} comme la première fois (il a changé ou bougé) : je n’ai rien gardé. Redonne-le-moi et dis « retiens ce document ».`, 'question'); }
  if (S.conversation(id).aRetenir?.code !== a.code) return dit('Ce bouton n’est plus valable : je n’ai rien changé à ce que j’ai en mémoire.', 'question'); // un autre clic est passé pendant la relecture
  const lignes = lignesDe(papier, papier.blocs).map((x, i) => ({ ...x, n: i + 1 }));
  if (quoi === 'tout' || quoi === 'essentiel') {
    const l = lignes.filter(x => quoi === 'tout' || x.essentiel), caches = l.some(x => x.sensible);
    if (!l.length) return dit('Je n’ai rien trouvé d’essentiel à garder. Appuie sur « Tout » pour voir les autres lignes.', 'question');
    return { ...dit(`Voici ce que je garderais de ${nomme(a)}. Décoche ce que tu ne veux pas.${caches ? ' Ce qui est personnel, ou que je ne connais pas bien, est décoché : coche-le seulement si tu le veux.' : ''}`, 'question'),
      souvenir: { question: 'Ce que je retiens', autre: false, choix: [], cases: l.map(x => ({ n: x.n, nom: x.nom, valeur: x.valeur, coche: !x.sensible, ...(x.sensible ? { note: x.sensible } : {}) })), garder: `retenir ${a.code} : garder {}`, rien: `retenir ${a.code} : rien` } };
  }
  const voulus = new Set((m[3].match(/\d+/g) || []).map(Number)), faits = lignes.filter(x => voulus.has(x.n)).map(({ nom, valeur }) => ({ nom, valeur })), a1 = n => faits.some(f => f.nom === n);
  if (!faits.length) return dit('Aucune ligne n’est cochée : je n’ai rien gardé.', 'question');
  const x = lire(), date = papier.champs.find(y => y.nom === 'Fait')?.valeur.replace(/^.*, le /, '');
  if (x.papiers.length >= MAX_PAPIERS && !x.papiers.some(y => y.cle === a.cle)) return dit(`J’ai déjà ${MAX_PAPIERS} papiers en mémoire : je n’ai rien gardé. Fais un peu de place avec « montre mes papiers retenus ».`, 'question');
  const p = { id: randomUUID().slice(0, 8), nom: a.nom, chemin: a.chemin, cle: a.cle, ...(a1('Type de document') ? { sorte: papier.sorte } : {}), ...(a1('Fait') && date ? { date } : {}), retenuLe: new Date().toISOString(), faits };
  ecrireJson(FICHIER, { papiers: [p, ...x.papiers.filter(y => y.cle !== a.cle)], non: x.non.filter(y => y !== a.cle) }); fermer();
  return dit(`C’est retenu : ${faits.length} ligne${faits.length > 1 ? 's' : ''} de ${nomme(p)}, sur ton PC seulement.\nPour revoir la liste : « montre mes papiers retenus ».`, 'joie');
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
  return { texte: `C’est oublié : je n’ai plus rien de ${nomme(p)} en mémoire. Le fichier n’a pas bougé, et nos anciennes discussions gardent ce qui y est écrit.`, humeur: 'content', prive: true };
}
// Ce papier a déjà eu sa réponse (gardé, « Non », ou « Juste cette fois » dans cette discussion).
export function dejaRepondu(cle, { id, S }) { const { papiers: l, non } = lire(); return l.some(p => p.cle === cle) || non.includes(cle) || !!(id && S.conversation(id).pasRetenir?.includes(cle)); }
// « Retiens ce document » dit avec des mots. → 'nomme' (« ce document », « ce contrat »), 'court' (« retiens ça »), ou false.
const PAPIER = 'document|fichier|papier|contrat|bail|bulletin|facture|devis|attestation|certificat|re[çc]u|quittance|lettre|pdf';
const RETIENS = new RegExp(`^(?:retiens|garde|m[ée]morise|souviens[- ]toi de|n.oublie pas)(?:[- ]le)?(?: (?:ceci|cela|(?:tout )?[çc]a|(cet?(?:te)? (?:${PAPIER}))))?(?: (?:en|dans ta) m[ée]moire)?$`, 'i');
export const veutRetenir = t => {
  t = String(t || ''); if (t.length > 120) return false;
  const m = RETIENS.exec(t.replace(/\s+/g, ' ').trim().replace(/^(?:l[ée]o|stp|s.il te pla[iî]t)[ ,!:]+/i, '').replace(/(?:[ ,]+(?:stp|svp|s.il (?:te|vous) pla[iî]t|merci|l[ée]o))*[ .!]*$/i, ''));
  return m ? m[1] ? 'nomme' : 'court' : false;
};
