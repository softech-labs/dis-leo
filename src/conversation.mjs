// La conversation autour des cartes : Léo montre une décision, tu réponds « oui », « non », « plus tard »,
// « la suivante »… comme à quelqu'un. Sans IA, 0 jeton, hors ligne.
// Règles de sécurité :
// - Léo n'applique un « oui », un « non » ou un rang (« oui pour la 3 ») que sur la carte qu'il vient de te
//   PRÉSENTER en clair dans cette discussion, il y a moins de 10 minutes. Une carte simplement affichée par un
//   autre parcours (« je te montre ») ne compte pas.
// - Un rang qui vise une autre carte que celle présentée (ou une carte trop ancienne) : Léo la présente d'abord,
//   sans rien appliquer.
// - « Tout accepter » demande toujours une confirmation, valable 5 minutes, et seulement en réponse directe.
// - Les actions qu'on ne peut pas défaire (désinstallation, commande d'une IA, effacement) ne se valident
//   jamais dans le chat : seulement par ton clic sur la carte.
// - La carte présentée s'affiche aussi dans la bulle du chat (bulleDe). Un clic sur un bouton de bulle arrive avec
//   l'id de sa carte (carteVisee) : il n'agit que sur CETTE carte, et seulement si c'est la carte dont on parle.
import { cartes } from './store.mjs';
import { decider, aPart } from './moteur.mjs';
import { conversation, majConversation, lireSession } from './sessions.mjs';
import { distance } from './comprendre.mjs';
import * as guides from './guides.mjs';

// Noms de modules lisibles par tout le monde.
const LIBELLES = {
  sante: 'santé', pc: 'PC', emploi: 'offres', boutique: 'outils', ia: 'demandes d’IA', applis: 'applis', mails: 'mails',
  dev: 'dev', reglages: 'réglages', rangement: 'rangement', routines: 'routines', linkedin: 'LinkedIn', atelier: 'atelier',
  messages: 'messages', rappels: 'rappels', publications: 'publications', projets: 'projets', reunion: 'réunion', 'outils-proposes': 'outils proposés', profil: 'profil',
};
export const libelle = m => LIBELLES[m] || m;

const court = (t, n) => { t = String(t || '').replace(/\s+/g, ' ').trim(); return t.length > n ? t.slice(0, n - 1) + '…' : t; };
const enAttente = () => cartes().filter(c => c.statut === 'attente');
// Durées de validité : la carte présentée, puis la question « Tout accepter ».
export const VALIDE_MS = 10 * 60e3, CONFIRMER_MS = 5 * 60e3;

// ---------- Lire une réponse courte ----------

// Les rangs : « première », « 2e », « troisième »…
const ORDINAUX = { premiere: 1, premier: 1, deuxieme: 2, seconde: 2, second: 2, troisieme: 3, quatrieme: 4, cinquieme: 5, sixieme: 6, septieme: 7, huitieme: 8, neuvieme: 9, dixieme: 10 };
const rangDe = m => {
  if (ORDINAUX[m]) return ORDINAUX[m];
  const n = /^(50|[1-4]\d|[1-9])(e|eme|er|ere|re)?$/.exec(m); // jusqu'à la 50e
  return n ? Number(n[1]) : null;
};

// Les seuls mots permis dans une réponse courte. Un autre mot = une autre demande : Léo laisse la suite du chat répondre.
const PERMIS = new Set(('oui ouais ouai yes ok okay oki dac dacc daccord accord vas va y go valide valider valides validee accepte accepter j '
  + 'fais fait le la les l je dis pour sur decision decisions carte cartes celle ci ca cela c est bon '
  + 'non nan nope refuse refuser merci pas plus tard apres maintenant attends attend jamais '
  + 'suivante suivant prochaine precedente precedent avant d '
  + 'montre montres montrer moi affiche voir voyons revoir '
  + 'tout toutes tous stp svp s il te plait leo lion alors bien et un une numero').split(' '));
// Une petite faute de frappe reste reconnue (« suivnate », « prÉcedente »).
const FIXES = ['suivante', 'precedente', 'valide', 'accepte', 'accepter', 'daccord', 'maintenant', 'premiere', 'deuxieme', 'troisieme', 'decision', 'refuse', 'montre'];
function corriger(m) {
  m = m.replace(/([a-z])\1{2,}/g, '$1'); // lettres répétées : « ouiii » → oui, « nooon » → non, « ouaiiis » → ouais
  if (PERMIS.has(m) || rangDe(m)) return m;
  const simple = m.replace(/([a-z])\1+/g, '$1'); // « ouii » → oui, « okk » → ok
  if (PERMIS.has(simple)) return simple;
  if (m.length >= 5) for (const k of FIXES) if (distance(m, k) <= 1) return k;
  return null;
}

export function lireReponse(texte) {
  const brut = String(texte || '').toLowerCase().normalize('NFD').replace(/[\u0300-\u036f]/g, '')
    .replace(/[’'`]/g, ' ').replace(/(\d)\s*(e|eme|er|ere|re)\b/g, '$1$2').replace(/[^a-z0-9 -]/g, ' ').replace(/-/g, ' ');
  const mots0 = brut.split(/\s+/).filter(Boolean);
  if (!mots0.length || mots0.length > 12) return null;
  const mots = [];
  for (const m of mots0) { const c = corriger(m); if (!c) return null; mots.push(c); }
  const s = ' ' + mots.join(' ') + ' ';
  const a = re => re.test(s);

  const oui = a(/ (oui|ouais|ouai|yes|ok|okay|oki|dac|dacc|daccord|go|valide|valider|validee|accepte|accepter) | d accord | vas y | fais (le|la) | c est bon /);
  const non = a(/ (non|nan|nope|refuse|refuser|jamais) | pas (celle|celle ci|celle la|ca) /);
  const tard = a(/ plus tard | apres | pas maintenant /);
  // « attends », « attends une seconde » : tu réfléchis, ce n'est pas une décision.
  if (a(/ (attends|attend) /) && !tard) return null;
  const tout = a(/ (tout|toutes|tous) /);
  // « attends une seconde » : un temps, pas la carte n° 2.
  const rangs = mots.map((m, k) => (m === 'seconde' || m === 'second') && mots[k - 1] === 'une' ? null : rangDe(m)).filter(Boolean);
  const rang = rangs.length === 1 ? rangs[0] : undefined;
  if (rangs.length > 1) return null;

  // « tout accepter », « accepte tout », « oui, tout accepter », la puce « Tout accepter (3) ».
  if (tout && oui && !non) return { type: 'tout' };
  if (tout) return null;
  const decision = tard ? 'plus-tard' : (non && !oui) ? 'non' : (oui && !non) ? 'oui' : null;
  if (oui && non && !tard) return null; // « oui… non » : ambigu, on laisse le chat demander
  // « ok merci » : un remerciement, pas un oui. « oui merci » reste un oui.
  if (decision === 'oui' && a(/ merci /) && !a(/ (oui|ouais|ouai|yes) /)) return null;
  // « oui, la suivante » : tu veux voir la suivante, pas valider celle-ci.
  if (decision === 'oui' && !rang && a(/ (suivante|suivant|prochaine) /)) return { type: 'naviguer', vers: 'suivante' };
  if (decision === 'oui' && !rang && a(/ (precedente|precedent) | d avant /)) return { type: 'naviguer', vers: 'precedente' };
  if (decision) return rang ? { type: 'decision', decision, rang } : { type: 'decision', decision };
  if (a(/ (suivante|suivant|prochaine) /)) return { type: 'naviguer', vers: 'suivante' };
  if (a(/ (precedente|precedent) | d avant /)) return { type: 'naviguer', vers: 'precedente' };
  if (a(/ (montre|montres|montrer|affiche|voir|voyons|revoir) /)) return rang ? { type: 'montrer', rang } : (a(/ (decision|decisions|carte|cartes|celle|celle ci) /) ? { type: 'montrer' } : null);
  if (rang) return { type: 'naviguer', vers: 'rang', rang };
  return null;
}

// ---------- Présenter une carte ----------

// Les actions qu'on ne peut pas défaire : jamais validées dans le chat, seulement par ton clic sur la carte.
// (Le bouton « Tout accepter » du tableau suit ses propres règles : moteur.aPart.)
export const irreversible = c => c.module === 'applis' // désinstallation par winget
  || (c.module === 'sante' && c.donnees?.type === 'desinstaller')
  || (c.module === 'ia' && ['commande', 'outil', 'ecrire'].includes(c.donnees?.type))
  || (c.module === 'dev' && c.donnees?.type === 'node_modules'); // effacement d'un dossier
export const aCliquer = c => aPart(c) || irreversible(c);

// Pourquoi une carte demande ton propre clic, en mots simples.
function raisonAPart(c) {
  if (c.module === 'applis' || c.donnees?.type === 'desinstaller') return 'c’est une désinstallation';
  if (c.module === 'ia' && c.donnees?.type === 'commande') return 'c’est une commande demandée par une IA';
  if (irreversible(c) && c.module === 'ia') return 'c’est une action demandée par une IA';
  if (c.module === 'dev' && c.donnees?.type === 'node_modules') return 'c’est un effacement de fichiers';
  if (c.module === 'publications' || c.module === 'linkedin') return 'c’est une publication';
  if (c.module === 'reunion') return 'c’est une question de réunion : c’est ta décision, je ne réponds pas à ta place';
  if (c.donnees?.type === 'desabo') return 'c’est un désabonnement';
  if (c.module === 'outils-proposes' || c.module === 'boutique' || c.donnees?.horsCatalogue) return 'c’est un outil proposé par une IA';
  return 'c’est un choix à confirmer';
}
const acceptables = (module, l = enAttente()) => l.filter(c => c.module === module && !aCliquer(c));

export function presenter(carte, rang, total) {
  const desc = court(carte.resume || carte.description || (Array.isArray(carte.details) ? carte.details.join(' · ') : carte.details), 220);
  const tete = rang ? `Décision ${rang} sur ${total} (${libelle(carte.module)})` : `Décision mise de côté (${libelle(carte.module)})`;
  const derniere = !rang || rang >= total;
  // presentee : la carte a été montrée en clair, elle devient « la carte dont on parle » (voir discussion.repondre).
  if (aCliquer(carte)) {
    return { texte: `${tete} : ${carte.titre}\n${desc ? desc + '\n' : ''}Celle-ci, tu la valides toi-même sur la carte (${raisonAPart(carte)}).`,
      choix: derniere ? ['Plus tard'] : ['La suivante', 'Plus tard'], carte: carte.id, presentee: true };
  }
  const choix = ['Oui', 'Non', 'Plus tard'];
  if (!derniere) choix.push('La suivante');
  const n = acceptables(carte.module).length;
  if (n >= 2) choix.push(`Tout accepter (${n})`);
  return { texte: `${tete} : ${carte.titre}\n${desc ? desc + '\n' : ''}Oui, non ou plus tard ?`, choix, carte: carte.id, presentee: true };
}
// ---------- La carte dans la bulle du chat ----------

// Un id de carte envoyé par la page ou l'extension : une chaîne courte de lettres, chiffres, - et _ ; sinon rien.
export const idCarte = x => (typeof x === 'string' && /^[\w-]{1,64}$/.test(x) ? x : undefined);
// Un texte propre pour la bulle : une chaîne courte, jamais un objet.
const texteBulle = (x, n) => (typeof x === 'string' || typeof x === 'number' ? court(String(x), n) : '');

// Ce que la bulle du chat affiche pour une carte présentée. Relue dans le tableau : null si elle n'existe plus
// ou n'attend plus (ni « attente » ni « plus tard »). Seulement des textes courts et des drapeaux : jamais
// les données internes de la carte (donnees, prix, resultat…).
export function bulleDe(carteOuId) {
  const id = typeof carteOuId === 'string' ? carteOuId : carteOuId?.id;
  if (!id) return null;
  const c = cartes().find(x => x.id === id && (x.statut === 'attente' || x.statut === 'plus-tard'));
  if (!c) return null;
  const l = enAttente(), k = l.findIndex(x => x.id === c.id);
  const brut = Array.isArray(c.details) ? c.details : (c.details != null ? [c.details] : []);
  const cliquer = aCliquer(c);
  const b = {
    id: c.id,
    titre: texteBulle(c.titre, 120),
    resume: texteBulle(c.resume || c.description, 220),
    details: brut.map(x => texteBulle(x, 160)).filter(Boolean).slice(0, 4),
    module: String(c.module || ''),
    nomModule: libelle(c.module),
    rang: k >= 0 ? k + 1 : null,
    total: l.length,
    cliquer,
    raison: cliquer ? raisonAPart(c) : null,
    expireDans: VALIDE_MS,
  };
  if (cliquer && Array.isArray(c.options) && c.options.length) {
    b.options = c.options.filter(o => o && typeof o === 'object').slice(0, 4)
      .map(o => ({ id: texteBulle(o.id, 64), label: texteBulle(o.label, 80), attention: o.attention === true, aide: texteBulle(o.aide, 160) }));
  }
  return b;
}

// Présente une carte avec son rang dans la liste d'attente.
function montrer(carte, avant = '') {
  const l = enAttente(); const k = l.findIndex(c => c.id === carte.id);
  const p = presenter(carte, k + 1, l.length);
  return { ...p, texte: avant ? `${avant}\n\n${p.texte}` : p.texte, humeur: 'explique' };
}

// ---------- Traiter une réponse ----------

const RIEN = () => ({ texte: 'Rien ne t’attend pour l’instant. Tu veux que je trie tes mails, que je cherche des offres ou que je fasse de la place sur ton PC ?', humeur: 'content' });

// Le dernier message de Léo dans cette discussion (carte : présentée en clair ; carteVue : seulement affichée).
function dernierMessage(id) {
  try { return [...lireSession(id).messages].reverse().find(x => x.qui === 'lion') || null; }
  catch { return null; }
}

// Ce que Léo dit après ton oui, selon ce qui s'est vraiment passé. Jamais « c'est fait » si ce n'est pas fait.
function bilanOui(c) {
  const t = c.titre;
  const extra = c.resultat?.message ? ` ${court(c.resultat.message, 200)}` : '';
  switch (c.statut) {
    case 'fait': return `C’est fait : ${t}.${extra}`;
    case 'en-cours': return `C’est lancé : ${t}. Je te préviens quand c’est fini.`;
    case 'verifier': return `J’ai agi pour « ${t} », mais c’est à vérifier.${extra}`;
    case 'file': return `Je le ferai quand la connexion revient : ${t}.`;
    case 'echec': return `Je n’ai pas pu : ${court(c.erreur || c.resultat?.message || 'erreur inconnue', 200)}`;
    default: return `J’ai noté ton oui pour « ${t} ».`;
  }
}

// Après une décision : la carte suivante, ou « plus rien ».
function suite(id, texte, indexAvant) {
  const l = enAttente();
  if (!l.length) { majConversation(id, { carte: null }); return { texte: `${texte}\n\nPlus rien ne t’attend.`, humeur: 'joie' }; }
  const prochaine = l[indexAvant] || l[0];
  majConversation(id, { carte: prochaine.id, quand: Date.now() });
  return montrer(prochaine, texte);
}

async function appliquer(id, carte, decision) {
  const indexAvant = Math.max(0, enAttente().findIndex(c => c.id === carte.id));
  if (decision !== 'plus-tard' && aCliquer(carte)) {
    return { texte: `« ${carte.titre} » se valide par ton propre clic sur la carte : ${raisonAPart(carte)}. Je ne le fais pas à ta place.`,
      carte: carte.id, presentee: true, choix: enAttente().length > 1 ? ['La suivante'] : ['Plus tard'], humeur: 'explique' };
  }
  let r;
  try { r = await decider(carte.id, decision); }
  catch (e) {
    return { texte: `Je n’ai pas pu ${decision === 'oui' ? 'la valider' : 'l’enregistrer'} : ${court(e.message, 160)}. La carte attend toujours ton choix sur le tableau.`, carte: carte.id, humeur: 'desole' };
  }
  if (!r) return { texte: 'Je ne retrouve plus cette carte.', humeur: 'desole' };
  const texte = decision === 'oui' ? bilanOui(r)
    : decision === 'non' ? `D’accord, je laisse « ${carte.titre} » de côté.`
    : `D’accord, je te la reproposerai plus tard : « ${carte.titre} ».`;
  return suite(id, texte, indexAvant);
}

// « Tout accepter » : toujours une confirmation avant, puis un bilan honnête.
function demanderTout(id, module) {
  const l = enAttente();
  const ok = acceptables(module, l).length, exclues = l.filter(c => c.module === module && aCliquer(c)).length;
  if (!ok) return { texte: `Rien à valider d’un coup pour « ${libelle(module)} » : chaque carte demande ton propre clic.`, humeur: 'explique' };
  majConversation(id, { confirmerTout: module, confirmerQuand: Date.now() });
  // confirmerTout : marque posée sur ce message de Léo ; seul un oui juste après lui déclenche le tout accepter.
  return { texte: `Je valide les ${ok} carte(s) « ${libelle(module)} » restantes${exclues ? ` (sauf ${exclues} qui demandent ton clic)` : ''} ?`, choix: ['Oui, tout accepter', 'Non'], humeur: 'question', confirmerTout: module };
}
async function toutAccepter(id, module) {
  majConversation(id, { confirmerTout: null, confirmerQuand: null });
  // Une par une, et jamais les cartes qui demandent ton clic (ni les actions qu'on ne peut pas défaire).
  const res = [];
  try { for (const c of acceptables(module)) res.push(await decider(c.id, 'oui')); }
  catch (e) { return { texte: `Je n’ai pas pu tout valider : ${court(e.message, 160)}.${res.length ? ` ${res.length} carte(s) déjà traitée(s).` : ''}`, humeur: 'desole' }; }
  const n = st => res.filter(c => c?.statut === st).length;
  const parts = [[n('fait'), 'faite(s)'], [n('en-cours'), 'lancée(s)'], [n('verifier'), 'à vérifier'], [n('file'), 'en attente de connexion'], [n('echec'), 'en échec']]
    .filter(([k]) => k).map(([k, mot]) => `${k} ${mot}`);
  const texte = res.length ? `J’ai traité ${res.length} carte(s) « ${libelle(module)} » : ${parts.join(', ') || 'rien de changé'}.` : 'Il n’y avait plus rien à valider.';
  return suite(id, texte, 0);
}

const AVANT = 'Avant de décider, voici la carte dont on parle.';
const PAS_CELLE = 'Cette carte n’est plus celle dont on parle : la voici de nouveau, je n’ai rien fait.';
// Après une question « Tout accepter » sur cette même carte, un clic Oui/Non de bulle ne vaut pas réponse à la question
// (elle ne se confirme qu'en mots) : la question est laissée de côté et la carte remontrée, rien n'est appliqué.
const APRES_TOUT = 'J’ai laissé de côté le « Tout accepter ». Voici la carte, réponds de nouveau : je n’ai rien fait.';

// Un clic sur un bouton d'une bulle (carteVisee = l'id de cette carte). Règle : on n'applique JAMAIS une autre
// carte que la visée, et seulement si c'est bien la carte présentée (moins de 10 minutes) ET le dernier message
// de Léo. Sinon rien n'est fait : la carte visée est remontrée (ou Léo dit qu'elle n'attend plus).
function traiterVisee(id, lu, visee, { l, trouvee, montree, dernier }) {
  const v = cartes().find(c => c.id === visee && (c.statut === 'attente' || c.statut === 'plus-tard'));
  const laMeme = trouvee?.id === visee; // la carte dont on parle est bien celle du clic
  const remontrer = () => !v ? { texte: 'Cette carte n’est plus en attente : je n’ai rien fait.', humeur: 'explique' }
    : montrer(v, laMeme && dernier?.carte === visee ? AVANT // trop ancienne
      : laMeme && dernier?.confirmerTout ? APRES_TOUT // même carte, mais Léo venait de poser « Tout accepter ? »
      : PAS_CELLE); // une autre carte
  if (lu.type === 'montrer') return v ? montrer(v) : remontrer();
  if (lu.type === 'decision' && lu.rang && l[lu.rang - 1]?.id !== visee) return remontrer(); // le rang vise une autre carte
  if (!(montree && montree.id === visee && dernier?.carte === visee)) return remontrer();
  if (lu.type === 'decision') return appliquer(id, montree, lu.decision);
  // « Tout accepter » depuis la bulle : seulement la question de confirmation, rien n'est encore validé
  // (test « sans carteVisee rien ne change » de test/cartes-bulle.test.mjs).
  return demanderTout(id, (montree.statut === 'attente' ? montree : l[0] || montree).module);
}

export async function traiter(message, id, { carteVisee } = {}) {
  if (!id) return null;
  const lu = lireReponse(message);
  const visee = idCarte(carteVisee);
  // Un clic sur un bouton de bulle (oui, non, plus tard, tout accepter, montre la décision) parle à SA carte :
  // il ne répond ni à un guide en cours ni à une question « Tout accepter ».
  const pourCarte = Boolean(visee && lu && (lu.type === 'decision' || lu.type === 'tout' || (lu.type === 'montrer' && !lu.rang)));
  try { if (guides.enCours() && !pourCarte) return null; } catch {} // un guide en cours garde ses « oui » et « suivant »
  const etat = conversation(id);
  const dernier = dernierMessage(id);

  // Une confirmation « Tout accepter » attend : valable 5 minutes, et seulement si le dernier message de Léo
  // est bien cette question. Seul un oui la déclenche, tout autre message l'efface.
  if (etat.confirmerTout) {
    const module = etat.confirmerTout;
    const frais = Date.now() - (etat.confirmerQuand || 0) <= CONFIRMER_MS && dernier?.confirmerTout === module;
    if (frais && !pourCarte && (lu?.type === 'tout' || (lu?.type === 'decision' && lu.decision === 'oui' && !lu.rang))) return toutAccepter(id, module);
    majConversation(id, { confirmerTout: null, confirmerQuand: null });
    if (frais && !pourCarte && lu?.type === 'decision' && !lu.rang) return { texte: 'D’accord, je ne touche à rien.', humeur: 'content' };
  }
  if (!lu) return null;

  const l = enAttente();
  // La carte dont on parle (présentée en clair) ; elle ne sert à décider que pendant 10 minutes.
  const trouvee = etat.carte ? cartes().find(c => c.id === etat.carte && (c.statut === 'attente' || c.statut === 'plus-tard')) : null;
  const montree = trouvee && Date.now() - (etat.quand || 0) <= VALIDE_MS ? trouvee : null;
  if (pourCarte) return traiterVisee(id, lu, visee, { l, trouvee, montree, dernier });

  if (lu.type === 'decision') {
    if (!lu.rang) {
      // Oui/non répond à la carte que Léo vient de présenter : on applique.
      if (montree && dernier?.carte === montree.id) return appliquer(id, montree, lu.decision);
      // Présentée il y a trop longtemps : Léo la remontre, rien n'est appliqué.
      if (trouvee && dernier?.carte === trouvee.id) return montrer(trouvee, AVANT);
      // Une carte affichée par un autre parcours, jamais présentée : Léo la présente d'abord.
      const vue = dernier?.carteVue ? l.find(c => c.id === dernier.carteVue) : null;
      if (vue) return montrer(vue, AVANT);
      // Le dernier message de Léo parlait d'autre chose : ce oui/non lui répond, pas à une carte.
      if (dernier) return null;
      if (!l.length) return RIEN();
      return montrer(trouvee || l[0], AVANT);
    }
    if (!l.length) return RIEN();
    const visee = l[lu.rang - 1];
    if (!visee) return montrer(l[l.length - 1], `Il n’y a que ${l.length} décision(s). Voici la dernière.`);
    // Un rang n'applique que la carte présentée (et encore valable), et seulement si le dernier message de Léo
    // est bien cette carte (comme pour oui/non) ; sinon elle est d'abord présentée, rien n'est appliqué.
    if (montree && visee.id === montree.id && dernier?.carte === montree.id) return appliquer(id, visee, lu.decision);
    return montrer(visee, 'Voici d’abord cette décision.');
  }

  if (lu.type === 'tout') {
    if (!l.length) return RIEN();
    return demanderTout(id, (trouvee && trouvee.statut === 'attente' ? trouvee : l[0]).module);
  }

  if (!l.length) return RIEN();
  const base = trouvee ? l.findIndex(c => c.id === trouvee.id) : -1;
  if (lu.rang) {
    const visee = l[lu.rang - 1];
    return visee ? montrer(visee) : montrer(l[l.length - 1], `Il n’y a que ${l.length} décision(s). Voici la dernière.`);
  }
  if (lu.type === 'montrer') return montrer(trouvee || l[0]);
  if (lu.vers === 'suivante') {
    if (base < 0) return montrer(l[0]);
    if (base + 1 < l.length) return montrer(l[base + 1]);
    const r = montrer(trouvee, 'C’était la dernière décision.');
    return l.length > 1 ? { ...r, choix: [...r.choix, 'La première'] } : r;
  }
  if (lu.vers === 'precedente') {
    if (base < 0) return montrer(l[0]);
    if (base > 0) return montrer(l[base - 1]);
    return montrer(trouvee || l[0], 'C’est déjà la première décision.');
  }
  return null;
}
