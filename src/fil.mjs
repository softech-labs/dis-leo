// Le fil de la discussion : les gens ne redisent pas tout. « À 18h » répond à la question de Léo, « non plutôt 19h » change le rappel d'avant,
// « bon et mon truc là » revient à la demande d'avant, et une phrase envoyée en deux fois reste une seule phrase. Avec ou sans cerveau :
// tout ceci se lit dans la discussion, donc Léo n'attend personne. Dans le doute, suivre() renvoie null et rien ne change.
import { plat } from './validite.mjs';
import { sansTics } from './politesse.mjs';
import { distance } from './comprendre.mjs';
import { papierDArgent, abonnementAArreter, FAIT } from './ecrire/oral.mjs';
import { aPlat } from './ecrire/modeles.mjs';
import { lireLignes, argent } from './ecrire/remplir.mjs';
import { typeDeQuestion } from './actualite.mjs';
import * as Etudes from './etudes.mjs';
import { quelleArnaque } from './arnaque.mjs';
import { reponseCalcul } from './calcul.mjs';
import { veutSante, veutPoint, faireLePoint } from './parle.mjs';

const SANTE = 'Vérifier la santé de mon ordinateur', DUREE_MS = 30 * 60e3, sansSignes = t => plat(t).replace(/[’‘]/g, "'").replace(/[^a-z0-9' ]+/g, ' ').replace(/\s+/g, ' ').trim();
const HESITE = /^(?:Je veux être sûr de bien t’aider|Je me suis embrouillé|D’accord, je me suis trompé|Hors ligne : le module|Vas-y, je t’écoute|Ça fait .{1,40}\. Tu veux la facture|Que veux-tu que je retienne)/;

// ---------- Un rappel : l'heure qui manquait, ou celle qui change ----------
// Les seuls mots permis autour de l'heure : « non mets plutôt 19h stp ». Un mot de plus, et c'est peut-être une autre demande.
const AUTOUR = new Set("non nan oui ok ah oh euh hein bah ben la le les de du a l d c est ce sera ca c'est ses met mets mettre met plutot finalement en fait dis dit disons change changer pour vers mieux ira ira a stp svp please pardon sorry du coup coup allez vas y bon alors mon frere frere vieux khoya boy wakha salam leo hello heille faque voila quoi une fois tse la rek deh deh inchallah ooh meme non finalement ou bien ben dis voir adieu donc et je prefere veux pas plus tard tot trompe suis me gros chef il s'il te plait vous pr ds heure heures cest mieu".split(' '));
// Un seul mot inconnu passe s'il ressemble à l'un d'eux (« chhane », « mirux ») ; juste après la question de Léo, n'importe lequel (« mon vixe vers 9h30 »).
const PRESQUE = ['change', 'changer', 'mieux', 'plutot', 'finalement', 'pardon', 'trompe', 'mettre', 'prefere'];
const seulement = (reste, question) => { const x = sansSignes(reste).split(' ').filter(m => m && !AUTOUR.has(m) && m.length > 1); return !x.length || x.length === 1 && (question || x[0].length > 3 && PRESQUE.some(k => distance(k, x[0]) <= (k.length > 5 ? 2 : 1))); };
const prixAvant = async (S, id) => { try { const m = S.lireSession(id).messages.slice(-2); return m.at(-1)?.qui === 'lion' && HESITE.test(m.at(-1).texte) && lireLignes(m[0].texte).length > 0; } catch { return false; } };
async function rappel(t, etat, { S, id, relancer }) {
  if (!etat || Date.now() - etat.le > DUREE_MS || t.length > 80) return null;
  const { lireMoment } = await import('./moment.mjs'), R = await import('./modules/rappels.mjs'), St = await import('./store.mjs'), maintenant = R.horloge.maintenant();
  // « 9 heures » est lu comme une heure, pas comme une durée ; « 18 » tout seul aussi, juste après la question.
  const dit = plat(t).replace(/(?<![\d.,])([01]?\d|2[0-3])\s*heures?(?:\s+([0-5]\d))?(?![a-z])/, (_, h, m) => `${h}h${m || ''}`).replace(etat.question ? /^\D{0,12}?([01]?\d|2[0-3])\s*$/ : /$^/, '$1h');
  const q = lireMoment(/\d\s*h/.test(dit) && !/(?<![a-z])(?:a|vers|pour|dans) ?\d/.test(dit) ? dit.replace(/(\d{1,2}\s*h)/, 'à $1') : dit, maintenant);
  if (!(q.heureDite || q.jourDit) || q.jours || !seulement(q.reste, etat.question)) return null;
  const avant = new Date(etat.quand), d = new Date(q.jourDit ? q.date : avant); d.setHours(...(q.heureDite ? [q.date.getHours(), q.date.getMinutes()] : [avant.getHours(), avant.getMinutes()]), 0, 0);
  if (etat.question && !q.heureDite) return null; // le jour seul : l'heure manque toujours, Léo la redemande par son chemin habituel
  const carte = etat.carte && St.cartes().find(c => c.id === etat.carte), r = { objet: etat.objet, que: etat.que, quand: d.toISOString(), ...(etat.jours ? { jours: etat.jours } : {}) };
  if (d <= maintenant) return { texte: `${R.quandTexte(d.toISOString(), maintenant)}, c’est déjà passé. À quel autre moment je te rappelle « ${etat.objet} » ?`, humeur: 'question' };
  if (carte?.statut === 'attente') { // la même carte, à la nouvelle heure : jamais deux rappels pour la même chose
    const n = R.proposer(r); St.majCarte(carte.id, { cle: n.cle, titre: n.titre, resume: n.resume, details: n.details, donnees: n.donnees }); S.majConversation(id, { rappel: { ...etat, quand: r.quand, le: Date.now() } });
    return { texte: `C’est changé : ${R.texteQuand(r)}, « ${etat.objet} ». Dis oui sur la carte et je le programme.`, carte: carte.id, humeur: 'explique' };
  }
  const debut = etat.objet.charAt(0).toLowerCase() + etat.objet.slice(1), x = await relancer(`Rappelle-moi ${etat.que ? 'que ' : /^[aeiouyhàâéèêëîïôûù]/i.test(debut) ? 'd’' : 'de '}${debut} ${R.texteQuand(r)}`);
  return carte?.statut === 'fait' ? { ...x, texte: `${x.texte}\n\nL’ancien rappel est encore programmé : dis « mes rappels » pour l’annuler.` } : x;
}

// « payer le loyer demain faut me le rappeler », « j'ai peur d'oublier de… », « je vais zapper de… si tu me le redis pas », « tu me dis demain de… » :
// la même demande, dite autrement. Renvoie « rappelle-moi de payer le loyer demain », ou null. Les jours mal tapés sont remis (« deamin »).
const PAS_DEMAIN = new Set(['demande', 'demandes', 'demander', 'domaine', 'dedans', 'devant', 'depuis', 'dernier', 'demi', 'demie', 'deman', 'dessin', 'destin', 'medecin', 'devis', 'dmin']);
const jours = t => t.replace(/(?<![\p{L}\d-])((?:apr[èe]s[- ])?)(\p{L}{4,7})(?![\p{L}])/giu, (x, a, m) => { const n = plat(m); return n !== 'demain' && n[0] === 'd' && (n === 'deman' || !PAS_DEMAIN.has(n)) && /n$|i$/.test(n) && distance(n, 'demain') <= 2 && n.includes('m') + n.includes('a') + n.includes('i') + n.includes('n') >= 2 ? `${a}demain` : x; });
const OUBLI = "(?:j ?'?|je )?(?:ou?b?l?i?\\w{0,3}l?i?e?r?|zap\\w*|lou?per?|rater?)";
const DITS = [
  /(?:^|[,.;:!?]\s*|\bdemander\s+|\btiens\s+)([^,.;:!?]{5,110}?)[\s,]+(?:il |i )?(?:faut|fo|fau|faudra|faudrait) (?:que tu )?me (?:le |la |l'|les )?r[ae]p+\w*/i,
  new RegExp(`(?:peur|crain\\w*|risque) (?:de |d'? ?|que )${OUBLI} (?:de |d')(.{4,120})$`, 'i'), new RegExp(`(?:je |j'? ?|^)(?:vais|va|v) (?:s[uû]r\\w* |encore |bien )?${OUBLI} (?:de |d')?(.{4,120}?)(?: si tu .*)?$`, 'i'),
  /(?:faut|fo|faudrait) (?:surtout |vraiment )?pas (?:que |ke |qu')?j(?:e |'| ?)o\w{2,7} (?:de |d')?(.{4,120})$/i, /(?:tu |vous )(?:peux|peut|pourrais|pouvez|vas)[- ](?:tu )?me (?:le )?r[ae]p+\w* (?:de |d')(.{4,120})$/i,
  /(?:^|[\s,])tu me (?:le )?(?:re)?dis (.{2,45}?) (?:de |d')(.{4,90})$/i,
  /(?:faut|fo|faudrait|dois) (?:que |ke )?(?:je |j')?p[ea]n\w{1,5} (?:bien )?[àa] (.{4,120})$/i, /(?:mets?|met|fais|programme)[- ]?(?:moi )?(?:une? )?(?:alerte|al\w{2,4}te|alarme|sonnerie) (?:pour |pr )(.{4,120})$/i,
  /(?:pas|surtout) (?:zap\w*|zpa\w*|oubli\w*) (?:de )?(.{4,120})$/i, /(?:^|\s)note[rz]? (?:bien )?(?:de )?(?!que |ke |[çc]a|:)(.{4,90}? (?:pour |pr )?(?:demain|apr[èe]s[- ]demain|lundi|mardi|mercredi|jeudi|vendredi|samedi|dimanche|ce soir).{0,30})$/i,
];
export function rappelParle(texte) {
  const t = jours(String(texte)).replace(/[’‘]/g, "'").replace(/[\s?!.…🙏😅😂]+$/u, ''); if (t.length > 420) return null;
  for (const [i, re] of DITS.entries()) { const m = re.exec(t); if (!m) continue; const x = i === 5 ? `${m[2]} ${m[1]}` : m[1]; if (i === 5 && !/demain|lundi|mardi|mercredi|jeudi|vendredi|samedi|dimanche|\d ?h|heure|soir|matin|midi/i.test(m[1])) continue; return `rappelle-moi de ${x.replace(/^(?:de |d')/i, '').trim()}`; }
  return t !== String(texte).replace(/[’‘]/g, "'").replace(/[\s?!.…🙏😅😂]+$/u, '') && /r[ae]p+el+|al[ea]rt|previen|oubli/i.test(plat(t)) ? t : null;
}

// ---------- Ce que tu as dit de toi ----------
const GARDE = /(?:r[eé]?t[ie]{0,2}n{1,2}s|garde[sz]?(?: bien)? (?:[çc]a )?en (?:t[êe]te|m[ée]moire)|m[ée]morise|note(?: bien)?|souviens[- ]toi|(?:il )?(?:faut|fo) (?:que|ke) tu sache\w*|sache|enregistre|mets? (?:[çc]a |[çc]a bien )?dans (?:ta|ton) (?:base|t[êe]te|m[ée]moire|carnet|cerveau)|je te (?:le )?(?:dis|confie)(?: une (?:bonne )?fois pour toutes)?)(?:\s+(?:bien|juste|aussi))?(?:\s+(?:une info|un truc|une chose|quelque chose|[çc]a)(?: sur moi)?)?\s*(?:que|qu(?=[’'])|ke|:|,|(?=mon |ma |mes |je |j[’']))\s*[’']?\s*([\s\S]{4,240})$/iu, GARDE_CA = /je te dis (?:que |ke |qu[’'])([\s\S]{4,200}?)[\s,.]+(?:garde|retiens|note|m[ée]morise)[^.]{0,30}$/iu;
const PERSO = /^(?:mon|ma|mes|je|j[’']|notre|nos|on|nous|chui|g )(?![\p{L}])/iu;
/** « garde en tête que mon fils s'appelle Kevin » → « mon fils s'appelle Kevin ». Seulement ce qui parle de toi ; null sinon. */
export function infoAGarder(t) {
  const s = String(t).replace(/\p{Extended_Pictographic}/gu, ' ').replace(/\s+/g, ' ').trim().replace(/^((?:\S+ ){0,2}?)(\p{L}{4,9})(?= (?:[çc]a|bien|que|ke|une info|en t[êe]te)(?![\p{L}])| ?:)/iu, (x, a, w) => (distance(plat(w), 'retiens') < 3 && plat(w)[0] === 'r' ? `${a}retiens` : /^g[a-z]{3,4}$/.test(plat(w)) && distance(plat(w), 'garde') < 3 ? `${a}garde` : x)), m = GARDE_CA.exec(s) || GARDE.exec(s), x = m?.[1].replace(/^chui(?![\p{L}])/iu, 'je suis').replace(/(?:[\s,?!.…🙏😅😂]+|\s+(?:pardon|hein|deh|d[êe]h|ooh|rek|ts[ée]|non|stp|svp|s['’ ]?il (?:te|vous) pla[iî]t|merci(?: d['’ ]?avance| beaucoup)?|voil[àa] quoi|quoi|ou bien|une fois|mon fr[èe]re|mon vieux|khoya|inchallah|du coup|l[àa] l[àa]|l[àa] m[êe]me|l[àa]))+$/iu, '').trim();
  return x && PERSO.test(x) && x.split(/\s+/).length > 2 && !/(?<![\p{L}])(?:pr[ée]f[èe]re|veux|voudrais|aimerais)(?![\p{L}])/iu.test(x) ? x : null;
}
const OUTILS = new Set("comment quoi quel quelle quels quelles quand combien qui que est ce c'est ou deja mon ma mes je suis le la les un une de du des d l a au aux en dans tu te rappelles sais souviens s'appelle appelle il elle et stp svp ca ses c koi kel moi euh ai j'ai ma mais dis leo passe fait ville pays jour date nom avec pour y me svp".split(' '));
const racines = t => sansSignes(t).replace(/\b[a-z]'/g, ' ').split(' ').filter(m => m.length > 2 && !OUTILS.has(m) && !(m.length > 4 && ['ville', 'quelle', 'comment', 'rappelles', 'souviens', 'appelle'].some(k => distance(k, m) < (k === 'comment' ? 3 : 2)))).map(m => m.replace(/(?:s|x|e|es|er|ent)$/, ''));
/** « comment s'appelle mon fils ? » : la phrase où tu l'as dit, dans ton carnet ou dans cette discussion. */
export function dejaDit(question, phrases) {
  const q = sansSignes(question);
  if (question.length > 110 || !(/(?<![a-z])(?:comment|quoi|koi|quel(?:le)?s?|kel|quand|combien|qui|ou|deja)(?![a-z])/.test(q) || q.split(' ').some(m => m.length > 5 && m[0] === 'c' && distance('comment', m) < 3)) || !/(?<![a-z])(?:mon|ma|mes|je|j'|chui)(?![a-z])/.test(q) || /(?<![a-z])(?:comment (?:je|faire|on)|ordi\w*|pc|mails?|rappels?|fichiers?|dossiers?|cartes?|cv|lettre|devis|facture)(?![a-z])/.test(q)) return null;
  const cles = racines(question); if (!cles.length) return null;
  return phrases.find(p => { const r = racines(p); return !/\?/.test(p) && PERSO.test(p.trim()) && cles.every(c => r.some(x => x === c || c.length > 3 && x.length > 3 && (x.startsWith(c) || c.startsWith(x) || distance(c, x) <= (x.length > 5 ? 2 : 1)))) && r.length > cles.length; }) || null;
}

// ---------- Revenir à ce qu'on faisait ----------
const REVIENT = /(?<![a-z])(?:mon (?:truc|affaire|machin|histoire|probleme|dossier)|(?:on )?en eta\w{0,3} ou|on reprend|reprenons|revenir a|remets?[- ]moi (?:sur|dans)|(?:ce que|se que|ske) je (?:te )?(?:disais|demandais)|l'autre (?:affaire|truc|la)|tu m[e'] ?(?:fais|le fais|aidais)(?: pour)? ca(?: ou pas)?|^(?:bon |allez |ok )?continue)(?![a-z])/;
const OU_EST = /(?<![a-z])(?:(?:il |elle |c'?est |ses )?(?:est )?ou (?:est )?le (?:resultat|papier|document|topo|devis|truc)|je le vois ou|je vois rien|ca donne quoi|c'?est pret|ses pret|c'?est fini ou)(?![a-z])|^[?!. ]*(?:fe|fais?|fait)[- ]?moi (?:le papier|ca|sa)[ .!?]*$/;
async function revenir(t, { S, id }) {
  const p = plat(t).replace(/[’‘]/g, "'"); if (t.length > 90 || !(REVIENT.test(p) || OU_EST.test(p)) || /mails?|ordi|\bpc\b/.test(p)) return null;
  const m = S.lireSession(id).messages, c = S.conversation(id), Pa = await import('./ecrire/papier.mjs'), A = await import('./artefacts.mjs');
  const i = m.slice(-24).findLast(x => x.artefact?.id); let a = null; if (i) try { a = A.lire(i.artefact.id); } catch { /* effacé */ }
  if (a?.meta?.papier) return Pa.ouEnEst(a);
  if (c.rappel && Date.now() - c.rappel.le < DUREE_MS) { const R = await import('./modules/rappels.mjs'); return c.rappel.question ? { texte: `On parlait de ton rappel : « ${c.rappel.objet} ». À quelle heure je te le rappelle ?`, choix: ['9h', '18h'], humeur: 'question' } : { texte: `On parlait de ton rappel : « ${c.rappel.objet} », ${R.texteQuand(c.rappel)}. Dis oui sur la carte et je le programme.`, carte: c.rappel.carte, humeur: 'explique' }; }
  return null;
}

// « Laisse vide », « je sais pas », « attends je cherche » : la question de Léo attend, rien n'est perdu.
const PASSE = /^(?:\S+ ){0,3}(?:laisse[rz]? (?:la |le |ca |les )?(?:case )?vide|(?:je |j )?(?:sais|sait|connais) (?:pas|plus|kedal)|chais pas|aucune idee|(?:je )?m'?en (?:rappel\w*|souviens) (?:plus|pas)|(?:non )?attend[sz]?(?: |$)|une minute|deux secondes|on verra|plus tard)/;
async function passer(t, { S, id }) {
  const p = plat(t).replace(/[’‘]/g, "'"); if (t.length > 80 || !PASSE.test(p) || /\?|comment|pourquoi/.test(p)) return null;
  const m = S.lireSession(id).messages, c = S.conversation(id), i = m.slice(-6).findLast(x => x.artefact?.id);
  if (i) { let a = null; try { a = (await import('./artefacts.mjs')).lire(i.artefact.id); } catch { return null; } if (a.meta?.papier) { const x = (await import('./ecrire/papier.mjs')).ouEnEst(a); return { ...x, texte: `Pas de souci, prends ton temps : ce que tu ne sais pas reste entre crochets, et tu pourras l’écrire à la main. ${x.texte}` }; } }
  return c.rappel?.question && Date.now() - c.rappel.le < DUREE_MS ? { texte: `Pas de souci. Dis-moi l’heure quand tu veux pour « ${c.rappel.objet} ».`, choix: ['9h', '18h'], humeur: 'question' } : null;
}

// « Faut que j'envoie un mail à mon patron : je veux mes congés » : un petit cerveau en discute sans fin. Dit comme un ordre, Léo l'écrit.
const QUI = String.raw`(?:(?:mon|ma|mes|le|la|les|l'|un|une|notre)\s*)?[\p{L}-]+(?:\s+(?:de|du|des)\s+(?:mon |ma |mes |la |le |l')?[\p{L}-]+)?`;
const COURRIERS = [String.raw`(?:faut|fo|dois|veux|voudrais|besoin)\s(?:.{0,12}?\s)?(?:que |ke |d')?(?:j'|je )?(?:envoi\w*|envoy\w*|[ée]cri\w*)(?:\s+un\s+(?:petit\s+)?(?:mail|e-?mail|message|mot|courriel))?\s+[àa]\s+(${QUI})\s*(?::|,|\s(?:pour (?:lui |leur )?(?:dire |demander )?(?:que |ke |de )?|que |ke ))\s*(.{3,200})`,
  String.raw`(?:aide|aider|eder|aid)[- ]?(?:moi|mwa)?\s+[àa]\s+(?:dire|[ée]crire|demander|expliquer|annoncer)\s+[àa]\s+(${QUI})\s+(?:que |ke |pour |de )(.{3,200})`, String.raw`(?:[ée]cri[st]?|r[ée]dige|fais)[- ]?(?:moi )?un (?:truc|mot|message|petit mot) (?:poli |gentil |propre )?(?:pour|pr|[àa]) (${QUI})\s*[,:]\s*(.{3,200})`].map(x => new RegExp(x, 'iu'));
export function courrierParle(texte) {
  const t = String(texte).replace(/[’‘]/g, "'"); if (t.length > 420 || /\?\s*$/.test(t) && !/tourner|dire/.test(t) || /facture|devis|r[ée]sili|que tu [ée]cri/i.test(t)) return null;
  for (const re of COURRIERS) { const m = re.exec(t); if (m) return `écris un mail à ${m[1].trim()} : ${m[2].replace(/,?\s*je (?:ne )?sais pas (?:comment|quoi).*$/iu, '').replace(/[\s?!.…]+$/u, '').trim()}`; } return null;
}

/** texte : ta phrase telle que tu l'as tapée. relancer(phrase) : Léo répond à une phrase complétée. null : rien à voir avec la suite. */
export async function suivre({ texte, id, S, M, relancer, ecrire = async () => null }) {
  const t = sansTics(String(texte || '')).trim(); if (!t || t.length > 700) return null;
  if (/^(?:\S+ ){0,2}(?:(?:il est )?quelle heure(?: il est| est[- ]il| on a)?|il est quelle heure)(?: (?:l[àa]|stp|svp|chez moi|maintenant))?\s*[?!. ]*(?:d[ée]j[àa] \d+ ?h ?[?!]*)?$/iu.test(t)) { const d = new Date(); return { texte: `Il est ${d.getHours()}h${String(d.getMinutes()).padStart(2, '0')} sur ton ordinateur.`, humeur: 'explique' }; }
  if (t.length < 45 && /(?:^|\s)(?:retiens|note|garde|souviens[- ]toi)(?:[^:]{0,25}:(?: je| mon| ma)?| [çc]a| bien)[\s.…\p{Extended_Pictographic}]*$/iu.test(t) && (/:/.test(t) || !S.dernierEchange(id).leo)) return { texte: 'Vas-y, je t’écoute. Que veux-tu que je retienne ?', humeur: 'question' };
  const conv = S.conversation(id), r = await rappel(t, conv.rappel, { S, id, relancer }); if (r) return r;
  const calcul = reponseCalcul(t); if (calcul) return calcul;
  const v = await revenir(t, { S, id }) || await passer(t, { S, id }); if (v) return v;
  if (veutPoint(t)) return faireLePoint({ id, S, relancer });
  if (veutSante(t) && plat(t) !== plat(SANTE)) return relancer(SANTE); // la phrase exacte passe tout droit
  const info = infoAGarder(t), Ra = await import('./modules/rappels.mjs');
  if (info && !Ra.estRappel(t)) { const refus = (await import('./entraineur/buts.mjs')).BUTS.retenir.retenir(`retiens que ${info}`)?.refus; if (refus) return { texte: refus, humeur: 'explique' }; const l = M.ajouterLecon(info, { source: 'toi' }); return { texte: `C’est noté : « ${l.texte} ». Redemande-le-moi quand tu veux.\nPour voir ce que je garde, ou l’enlever : « montre tes leçons ».`, humeur: 'joie' }; }
  if (!Ra.estRappel(t) || jours(t) !== t) { const x = rappelParle(t); if (x && x !== t && Ra.estRappel(x)) return relancer(x); }
  // « Il me faut un devis », dit sans « fais-moi » ni ordre : avant les règles qui voient « peinture » ou « cours » et proposent des outils.
  // « J'ai fait 4 jours de peinture à 180 $ » : un travail et son prix, sans dire ce qu'il en veut. Léo compte et propose la facture.
  { const l = FAIT.test(aPlat(t)) && t.length < 160 && !papierDArgent(t) ? lireLignes(t).filter(x => x.quoi !== '[travail ou produit]') : []; if (l.length) { const n = l.reduce((a, x) => a + x.qte * x.prix, 0); return { texte: `Ça fait ${argent(n, l[0].devise)}. Tu veux la facture ? Dis-moi pour qui.`, choix: ['Fais-moi la facture'], humeur: 'question' }; } }
  { const bouts = t.split(/(?<=[.!?…])\s+|\n+/u), dit = [t, ...bouts.slice(1).map((_, i) => bouts.slice(i + 1).join(' '))].find(x => papierDArgent(x) || abonnementAArreter(x) !== null && !papierQuestionne(x)); // « c'est quand la fin de mon contrat ? » : il veut le lire, pas l'arrêter
     if (dit && !(['devis', 'facture'].includes(papierDArgent(dit)) && !lireLignes(dit).length && await prixAvant(S, id))) { const r2 = await ecrire(dit); if (r2) return r2; } }
  // Des bourses, demandées avec ou sans le mot, puis « en Belgique », « j'ai le bac » : une vraie recherche, jamais la mémoire d'un cerveau.
  const corrige = /^(?:\S+ )?je (?:voulais|parlais|veux dire)/.test(plat(t)) || (() => { try { return /je me suis trompé/.test(S.lireSession(id).messages.at(-1)?.texte || ''); } catch { return false; } })(); // sa correction : l'entraîneur la garde
  if (!corrige) { const c = conv.etudes, suite = c && Date.now() - c.le < DUREE_MS ? Etudes.precise(t) : null, neuf = Etudes.veutEtudier(t), deja = neuf && typeDeQuestion(t) === 'valable' && /(?<![a-z])(?:ouvert|encore|limite|moment)/.test(plat(t)) && !/(?<![a-z])(?:mon|ma|mes|il|elle) (?!y a)/.test(plat(t)), d = suite || neuf ? { ...(c && Date.now() - c.le < DUREE_MS ? { pays: c.pays, niveau: c.niveau, domaine: c.domaine } : {}), ...suite, ...neuf } : null, q = d && Etudes.question(d);
    if (q && plat(q) !== plat(t)) { S.majConversation(id, { etudes: { ...d, le: Date.now() } }); if (!deja) return relancer(q); } }
  { const x = courrierParle(t); if (x && plat(x) !== plat(t)) return relancer(x); }
  let messages = []; try { messages = S.lireSession(id).messages; } catch { /* discussion neuve */ }
  const trouve = dejaDit(t, [...M.lecons().filter(l => l.source === 'toi').map(l => l.texte), ...messages.filter(m => m.qui === 'moi' && !m.prive).map(m => infoAGarder(m.texte) || m.texte.replace(/^\s*(?:que|ke|et|donc)\s+/i, '')).reverse()]);
  if (/^(?:.{0,30}\s)?(?:(?:c[’' ]?est|t[’' ]?es|tu es|ses) un (?:humain|robot|vrai|homme|bot)|(?:y ?a|il y a) (?:quelqu[’' ]?un|une? (?:personne|humain))|tu es (?:l[àa]|qui|quoi)|(?:c[’' ]?est quoi|quelle est) (?:ton|ta) (?:utilit\w*[ée]?|utilie|r[ôo]le|fonction|but)|t[’' ]?es (?:l[àa]|qui|quoi)|qui (?:es[- ]tu|me parle|parle))(?![\p{L}]).{0,40}$/iu.test(t) || /(?:install[ée]|mis) [çc]a.{0,20}(?:je fais quoi|c[’' ]est quoi)/iu.test(t)) return { texte: 'Je suis Léo, un assistant sur ton ordinateur. Je ne suis pas un humain, mais écris-moi comme à quelqu’un.\n\nPar exemple :\n- « rappelle-moi de payer le loyer demain à 9h »\n- « fais une facture pour Mme Ngo, 3 heures à 20 € »\n- « mon ordinateur est lent »\n\nJe prépare, et rien ne part sans ton oui.', choix: ['Que sais-tu faire ?'], humeur: 'joie' };
  if (trouve) return { texte: `Tu me l’as dit : « ${trouve.replace(/[.\s]+$/, '')} ».`, humeur: 'explique' };
  // Envoyée en deux ou trois fois : Léo n'avait pas compris le début, et tout ensemble, c'est clair.
  const fin = messages.at(-1), debut = []; for (let i = messages.length - 1; i > 0 && debut.length < 2; i -= 2) { const l = messages[i], m = messages[i - 1]; if (l?.qui !== 'lion' || m?.qui !== 'moi' || !HESITE.test(l.texte) || Date.now() - Date.parse(m.quand) > 3 * 60e3) break; debut.unshift(m.texte); }
  if (fin && debut.length && t.length < 200) {
    const clair = async x => !!(quelleArnaque(x) || reponseCalcul(x) || infoAGarder(x) || (await import('./ecrire/modeles.mjs')).sorteDe(x) || Ra.estRappel(x) || rappelParle(x) || Etudes.veutEtudier(x) || courrierParle(x));
    const { sorteDe } = await import('./ecrire/modeles.mjs'), sansLigne = ['devis', 'facture'].includes(sorteDe(t)) && !lireLignes(t).length && debut.some(x => lireLignes(x).length);
    if (sansLigne || !await clair(t)) for (let i = debut.length - 1; i >= 0; i--) { const tout = [...debut.slice(i), t].join(' ').replace(/\s*(?:\.{3}|…)(?=\s)/g, ''); if (await clair(tout)) return relancer(tout); }
  }
  return null;
}
