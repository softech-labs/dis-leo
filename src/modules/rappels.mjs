// Rappels (séance 25) : « rappelle-moi d'appeler maman demain à 18h ».
// Léo propose une carte ; le rappel n'est programmé qu'après ton oui. À l'heure dite, il te prévient
// dans Léo (comme les rapports des routines). Il ne fait rien d'autre : pas d'appel, pas de message, pas de paiement.
// « chaque matin à 7h » : un rappel répété. « mes rappels » : la liste, avec une carte « Annuler ce rappel » pour chacun.
import { lireJson, ecrireJson } from '../store.mjs';
import { lireHeure } from './messages.mjs';
import { lireMoment, plat, redresser } from '../moment.mjs';

export const besoinReseau = false;
const F = 'rappels.json';
export const liste = () => lireJson(F, []);
// Les tests remplacent l'horloge pour figer « maintenant ».
export const horloge = { maintenant: () => new Date() };
const MAX_OBJET = 200;
const JOURS = ['lundi', 'mardi', 'mercredi', 'jeudi', 'vendredi', 'samedi', 'dimanche'];

// « rappelle-moi de quoi on a parlé », « rappelle-moi où je pars », « … qui est Paul » : un souvenir, pas un rappel.
const SOUVENIR = /^\s*,?\s*(?:de quoi|ce qu|ce que|ce dont|d'?ou(?![a-z])|ou(?![a-z])|qui(?![a-z])|quand(?![a-z])|comment(?![a-z])|pourquoi(?![a-z])|combien(?![a-z])|(?:de )?quel)/;
// ---------- Comprendre la demande ----------
// La phrase est lue en deux temps : le moment d'abord (moment.mjs), puis ce qui reste : la demande et le texte du rappel.
const FINI = '(?![a-z0-9])', INF = "(?:(?:ne pas|me|m'|te|t'|se|s'|le|la|les|l'|l|en|y|bien|vite|vraiment)\\s*)*[a-z-]+(?:er|ir|re|oir)(?![a-z])";
const DEBUT = [ // ce qu'on dit avant de demander : bonjour, politesses, « il faut », « n'oublie pas de »…
  /^[\s,.!:;-]+/, /^(?:bonjour|bonsoir|salut|coucou|cc|hello|hey|he|eh|yo|wesh|heu|euh|ah|oh|oui|ok|bon|allo|alors|dis|bro|frere|mec|mon ami|l'ami|assistant|leo|et|aussi|sinon|au fait)(?![a-z0-9'-])/,
  /^(?:stp|svp|s'?il (?:te|vous) plait|merci de|sois (?:gentil|gentille|sympa) de|(?:est[- ]ce que )?(?:tu|vous) (?:peux|peut|pourras|pourrais|pouvez|pourriez|veux bien|dois)|(?:peux|peut|pourrais|pourras|veux)[- ]tu|(?:pouvez|pourriez)[- ]vous|(?:je (?:veux|voudrais)|j'aimerais)(?: que tu)?|(?:il )?faut(?: que tu)?|(?:tu )?penses?(?:ras)?(?: bien)? a|(?:veille|veillez|songe|songes) a)(?![a-z])/,
  /^(?:merci d'avance|merci d'|(?:n'?\s*|ne )?(?:oublie[sz]?|oubli|omettez|omets)(?: surtout)? pas? (?:de(?![a-z])|d'|d(?= |me )))/,
];
const RAPPELER = "(?:r+ap+el+(?:e[sz]?|er|ez|eras?|erez|e)?|rap+el|rpl|rap)", MOI = '[- ]?(?:moi|mwa|nous)';
// Demandes claires, même sans heure (Léo la demande alors).
const CLAIR = [
  new RegExp(`^${RAPPELER}${MOI}${FINI}`), new RegExp(`^(?:tu |vous )?(?:me |m')\\s*${RAPPELER}${FINI}`),
  new RegExp(`^(?:tu |vous )?(?:(?:me |m')\\s*(?:faire|fais|fait|feras|ferez) penser|fai[st]${MOI} penser)${FINI}(?= (?:a|au|aux|de|d'|d |que|qu'))`), new RegExp(`^(?:me |m')\\s*souvenir(?= (?:de |d'))`),
  new RegExp(`^(?:(?:me |m')\\s*dire|di[st]${MOI}|(?:me |m')\\s*(?:prevenir|avertir|alerter|notifier|signaler)|(?:previen(?:s|ez)?|averti(?:s|ssez)?|alerte[z]?|notifie[z]?|prevenez)${MOI})(?= (?:de |d'|d )${INF})`),
  new RegExp(`^(?:(?:me |m')\\s*(?:faire|mettre|programmer|creer|poser|ajouter)|(?:met[sz]?|mettez|mettre|cree[rsz]?|ajoute[rsz]?|programme[rsz]?|fai[st]|pose[rsz]?|prevois|prevoir)(?:${MOI})?|(?:il )?(?:me |m')?(?:faut|faudrait)|j'ai besoin d'|(?=un ))\\s*un (?:petit )?rappel${FINI}(?! (?:sur|rapide|historique|du|des|de l[a']|de (?:facture|paiement)))`),
];
// Avec une heure ou un jour seulement : sans, « préviens-moi si le prix baisse » ou « dis-moi quand tu as fini » sont autre chose.
const AVEC_HEURE = [
  /^(?:rpl|rap)(?= )/, new RegExp(`^di[st]${MOI}(?= (?:pour|pr) )`), new RegExp(`^un (?:petit )?rappel${FINI}`),
  new RegExp(`^(?:(?:previens?|prevenez|averti(?:s|ssez)?|alertez?|notifiez?|bipe|sonne)${MOI}|(?:tu )?(?:me |m')\\s*(?:prevenir|avertir|alerter|notifier|signaler|biper|sonner|(?:faire|feras|fais) signe|(?:manque|rate|loupe) pas)|fai[st]${MOI} signe)${FINI}`), new RegExp(`^(?:reveillez?${MOI}|(?:me |m')\\s*reveiller)${FINI}`),
  new RegExp(`^(?:(?:me |m')?\\s*(?:lancer?|mettre|programmer|regler|balancer|envoyer|faire|creer)|(?:met[sz]?|mettez|cree|ajoute|programme|lance|balance|fai[st]|pose|regle|prevois|envoie)(?:${MOI})?|(?:il )?(?:me |m')?(?:faut|faudrait)|j'ai besoin d')\\s*(?:une? |l'|mon |le )?(?:petite? )?(?:alarme|alerte|reveil|bip|signal|minuteur|minuterie|sonnerie|notif(?:ication)?|chrono)${FINI}`), new RegExp(`^(?:alarme|alerte|reveil|minuteur|rappel(?: urgent)?)${FINI}`),
];
// Tu le dis pour toi : « je dois pas oublier… » (même sans heure), « je dois acheter du lait à 17h », « j'ai rdv chez le dentiste vendredi à 14h ».
const OUBLI = [/^(?:je (?:ne )?(?:dois|doit)(?: absolument| surtout| vraiment)* pas (?:oublier|rater|manquer|louper)(?: (?:de(?![a-z])|d'))?|(?:il )?(?:ne )?faut (?:surtout )?pas que j'oublie(?: (?:de(?![a-z])|d'))?|(?:je dois|j'ai besoin de|(?:il )?faut(?: que je)?)(?: absolument)? pense[r]? a)(?![a-z])/];
const POUR_MOI = [
  /^(?:je dois(?: absolument| vraiment)?|j'ai besoin de?)(?![a-z])/, new RegExp(`^(?:tu )?penses?(?: bien)? a(?= ${INF})`), // « pense à prendre le pain à 19h »
  /^(?:il )?faut(?: absolument)?(?= (?:que|ke) (?:je |j'))/, /^j'ai (?=(?:une? |mon |ma |le |la |mes )?(?:rdv|rendez[- ]vous|cours|reunion|examen|entretien|visio|train|vol|bus|match|seance|visite|consultation)(?![a-z]))/,
];
// « n'oublie pas mon rdv demain à 9h » ; mais « n'oublie pas que je suis allergique » ou « … de trier mes mails » s'adressent à Léo.
const NOUBLIE = /^(?:n'?\s*|ne )?(?:oublie[sz]?|oubli)(?: surtout)? pas?(?! (?:que|qu'|ke)(?! ?(?:j'ai|je dois))| (?:de |d')(?:trier|ranger|sauvegarder|chercher|envoyer|me |m'))(?![a-z])/;
const AUTRE_CHOSE = /\?|(?<![a-z])(?:comment|pourquoi|conseille|explique|aide|prepare|ecris|redige|envoie|cherche|trouve|quoi|resume|traduis|hier|avant-hier|la derniere fois)(?![a-z])/;
const RE_PREP = /^[\s,:-]*(?:(de|que|ke|a|pour|pr|quand|absolument|surtout|bien|vraiment|que je pense a|penser a)(?![a-z'])|(d|qu)'|(d)(?= [aeiouyh]))\s*/;
const FIN = /[\s,.!?;:]*(?:(?<![a-z0-9])(?:stp|svp|s'?il (?:te|vous) plait|merci(?: d'avance| beaucoup| bien)?|ptn|please|pile|precises?|leo|bisous|d'accord|ok)|(?<![a-z0-9])(?:pour|de|a|le|la|en|vers|et|d|pr))?[\s,.!?;:]*$/;

// Enlève le premier morceau reconnu : la phrase garde ses accents (t), les règles lisent la version sans accents.
const premier = (t, regles) => { const p = plat(t); for (const r of regles) { const m = r.exec(p); if (m && m[0]) return m[0]; } return null; };

// Une demande à Léo (« rappelle-moi », « préviens-moi »…), après les bonjours et les politesses : { verbe, suite }, ou null.
function demande(t, datee) {
  const regles = datee ? [...CLAIR, ...AVEC_HEURE] : CLAIR;
  let sujet = '';
  for (let i = 0; i < 12; i++) {
    const verbe = premier(t, regles); if (verbe) return { verbe, suite: t.slice(verbe.length), sujet };
    if (premier(t, OUBLI)) return null;
    const mot = premier(t, DEBUT); if (mot) { t = t.slice(mot.length); continue; }
    // « Maître, … » ; « j'ai rdv chez le dentiste demain à 9h, rappelle-moi une heure avant » : le sujet est dit avant.
    const avant = i < 8 && /^([\p{L}\d'’ -]{2,80})\s*[,.;:]\s*/u.exec(t); if (!avant) return null; sujet = avant[1]; t = t.slice(avant[0].length);
  }
  return null;
}
// Une phrase dite pour toi-même : courte, qui ne pose pas de question et ne demande rien d'autre.
function pourMoi(t, q) {
  for (let i = 0, mot; i < 6 && (mot = premier(t, [...DEBUT.slice(0, 2), /^(?:stp|svp)(?![a-z])/])); i++) t = t.slice(mot.length);
  const verbe = premier(t, OUBLI) || ((q.heureDite || q.jourDit) && premier(t, [NOUBLIE])) || (q.heureDite && premier(t, POUR_MOI));
  return verbe ? { verbe, suite: t.slice(verbe.length), moi: true } : null;
}
function nettoyer(objet) {
  for (let i = 0, mot; i < 4 && (mot = premier(objet, [RE_PREP]))?.trim(); i++) objet = objet.slice(mot.length);
  objet = objet.replace(/^[\s,:-]+/, '').replace(/^au(?=\s)/i, 'le').replace(/^aux(?=\s)/i, 'les');
  for (let i = 0, m; i < 4 && (m = FIN.exec(plat(objet))) && m[0]; i++) objet = objet.slice(0, m.index);
  return objet.replace(/\s{2,}/g, ' ').slice(0, MAX_OBJET).trim();
}

// Ce que dit la phrase : { objet, que, q }. null si ce n'est pas une demande de rappel ; { souvenir: true } pour « rappelle-moi de quoi… ».
function decouper(texte, maintenant) {
  // « un minuteur de 10 minutes » : dans 10 minutes.
  const s = redresser(String(texte || '').trim().slice(0, 600)).replace(/(minuteur|minuterie|chrono|timer|alarme)\s+(?:de\s+|sur\s+)?(?=\d+\s*(?:min|mn|h))/i, '$1 dans '); if (!s) return null;
  const q = lireMoment(s, maintenant), datee = q.heureDite || q.jourDit, p = plat(s);
  const d = demande(q.reste, datee) || (AUTRE_CHOSE.test(p) || s.length > 160 ? null : pourMoi(q.reste, q));
  if (!d) return null;
  const suite = plat(d.suite), prep = premier(d.suite, [RE_PREP]);
  if (!d.moi) {
    if (SOUVENIR.test(suite) && !/^\s*quand (?!tu |je |on |est-ce)/.test(suite)) return { souvenir: true };
    // « préviens-moi si… », « … quand tu as fini » : ce n'est pas une heure. « … ce code vu hier » : ce n'est pas à venir.
    if (/^\s*(?:si|des que|quand (?:tu|c'est|ce sera))(?![a-z])/.test(suite) || /(?<![a-z])(?:hier|avant-hier)(?![a-z])/.test(p)) return null;
    // « rappelle-moi Paul » sans moment : trop court pour savoir (son numéro ? l'appeler ?).
    if (!prep && !datee && suite.replace(/[\s,.!?;:]+/g, '')) return null;
  }
  const que = !d.moi && /^[\s,:-]*(?:que|ke|qu')/.test(prep || '');
  // « rappelle-moi que la réunion est à 15h » : l'heure fait partie du message, on la garde (le rappel sonne à 15h).
  const objet = nettoyer(que ? demande(s, datee)?.suite ?? d.suite : d.suite) || (/reveil/.test(d.verbe) ? 'Se réveiller' : nettoyer(String(d.sujet || '').replace(/^j['’]ai (?:une? )?/i, '')));
  return { objet: objet.charAt(0).toUpperCase() + objet.slice(1), que, q };
}

export function estRappel(t) {
  const s = String(t || '').trim(), d = decouper(s, horloge.maintenant());
  return !!d && !d.souvenir && !/whats ?app|statut|status/i.test(s);
}
export const estSouvenir = t => !!decouper(t, horloge.maintenant())?.souvenir;

const joursTexte = j => j.length === 7 ? 'chaque jour' : j.join() === '1,2,3,4,5' ? 'du lundi au vendredi' : j.join() === '1,2,3,4,5,6' ? 'du lundi au samedi'
  : `chaque ${j.map(x => JOURS[x - 1]).join(' et ')}`;
const jourSemaine = d => ((d.getDay() + 6) % 7) + 1;
// Prochaine fois (après « apres ») à h:m un des jours donnés.
export function prochaine(h, m, jours, apres) {
  for (let k = 0; k <= 8; k++) {
    const c = new Date(apres); c.setDate(c.getDate() + k); c.setHours(h, m, 0, 0);
    if (c > apres && jours.includes(jourSemaine(c))) return c;
  }
  return null;
}

// Lit la phrase : { objet, quand (ISO), heureDite, passe, proposition, jours, mensuel, autre (2e heure), que }. null si ce n'est pas une demande de rappel.
export function lirePhrase(t, maintenant = horloge.maintenant()) {
  const d = decouper(t, maintenant);
  if (!d || d.souvenir) return null;
  const { q } = d;
  return { objet: d.objet, heureDite: q.heureDite, passe: q.passe, que: d.que, quand: q.date.toISOString(), proposition: q.proposition.toISOString(), ...(q.jours ? { jours: q.jours } : {}), ...(q.mensuel ? { mensuel: true } : {}), ...(q.autre ? { autre: q.autre } : {}) };
}

// « demain à 18h », « aujourd'hui à 9h30 », « vendredi 25 décembre à 8h », « mardi 5 janvier 2027 à 8h »
export function quandTexte(iso, maintenant = horloge.maintenant()) {
  const d = new Date(iso);
  const heure = `${d.getHours()}h${d.getMinutes() ? String(d.getMinutes()).padStart(2, '0') : ''}`;
  const jour = x => new Date(x.getFullYear(), x.getMonth(), x.getDate()).getTime();
  const ecart = Math.round((jour(d) - jour(maintenant)) / 864e5);
  const quel = ecart === 0 ? 'aujourd’hui' : ecart === 1 ? 'demain' : ecart === 2 ? 'après-demain'
    : d.toLocaleDateString('fr-FR', { weekday: 'long', day: 'numeric', month: 'long', ...(d.getFullYear() !== maintenant.getFullYear() ? { year: 'numeric' } : {}) });
  return `${quel} à ${heure}`;
}
const quandCarte = (r, maintenant) => r.jours ? `${joursTexte(r.jours)} à ${quandTexte(r.quand, maintenant).replace(/^.* à /, '')}` : quandTexte(r.quand, maintenant);
export const texteQuand = quandCarte;

export function proposer(r, maintenant = horloge.maintenant()) {
  const q = quandCarte(r, maintenant);
  const objet = String(r.objet).slice(0, MAX_OBJET);
  return { module: 'rappels', cle: `rappel:${objet.slice(0, 60)}:${r.quand}${r.jours ? ':' + r.jours.join('') : ''}`, titre: `Rappel ${q} : ${objet.slice(0, 80)}`,
    resume: `${r.jours ? 'Rappel répété : ' : ''}À l’heure dite, je te préviens dans Léo. Je ne fais rien d’autre à ta place : pas d’appel, pas de message, pas de paiement.`,
    details: [objet], besoinReseau: false, donnees: { objet, quand: r.quand, ...(r.jours ? { jours: r.jours } : {}) } };
}

export const programmes = () => liste().filter(r => r.etat === 'programme').sort((a, b) => new Date(a.quand) - new Date(b.quand));

// Une carte « Annuler ce rappel » par rappel programmé : le oui l'annule, le non le garde.
export async function preparer() {
  const maintenant = horloge.maintenant();
  return programmes().map(r => ({ module: 'rappels', cle: `annuler-rappel:${r.id}`, titre: `Annuler ce rappel : ${String(r.objet).slice(0, 80)} (${quandCarte(r, maintenant)})`,
    resume: 'Dis oui pour annuler ce rappel. Dis non pour le garder.', details: [r.objet], besoinReseau: false, donnees: { type: 'annuler-rappel', annuler: r.id } }));
}

export async function agir(carte) {
  const d = carte.donnees || {};
  if (d.annuler) {
    const l = liste(); const r = l.find(x => x.id === d.annuler && x.etat === 'programme');
    if (!r) return { refuse: true, message: 'Ce rappel n’est plus programmé : rien à annuler.' };
    r.etat = 'annule'; ecrireJson(F, l);
    return { message: `Rappel annulé : « ${r.objet} ».` };
  }
  const { objet, quand, jours } = d;
  if (!objet || !quand || Number.isNaN(new Date(quand).getTime())) return { refuse: true, message: 'Ce rappel est incomplet : redis-le-moi avec le jour et l’heure.' };
  const r = { id: Date.now().toString(36) + Math.random().toString(36).slice(2, 6), objet: String(objet).slice(0, MAX_OBJET), quand, etat: 'programme',
    ...(Array.isArray(jours) && jours.length ? { jours: jours.filter(x => x >= 1 && x <= 7) } : {}) };
  const l = liste(); l.push(r); ecrireJson(F, l.slice(-200));
  return { message: `C’est programmé : je te le rappelle ${quandCarte(r, horloge.maintenant())}. Garde Léo ouvert (ou lancé au démarrage).` };
}

// Appelé chaque minute par le planificateur (via les messages programmés). Il écrit seulement un rapport.
export function echeances(maintenant = horloge.maintenant()) {
  const l = liste(); const dus = l.filter(r => r.etat === 'programme' && new Date(r.quand) <= maintenant);
  if (!dus.length) return [];
  const rapports = lireJson('rapports.json', []);
  for (const r of dus) {
    rapports.unshift({ routine: 'Rappel', quand: new Date().toISOString(), texte: `C’est l’heure : ${r.objet}.`, lu: false });
    const q = new Date(r.quand);
    const suivant = r.jours?.length ? prochaine(q.getHours(), q.getMinutes(), r.jours, maintenant) : null;
    if (suivant) r.quand = suivant.toISOString(); else r.etat = 'fait';
  }
  ecrireJson('rapports.json', rapports.slice(0, 30));
  ecrireJson(F, l);
  return dus;
}

export { lireHeure };
