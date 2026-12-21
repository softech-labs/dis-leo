// La conversation autour des cartes : Léo montre une décision, tu réponds « oui », « non », « plus tard »,
// « la suivante »… comme à quelqu'un. Sans IA, 0 jeton, hors ligne.
// Règle de sécurité : Léo n'applique une décision que sur la carte qu'il vient de te montrer
// dans cette discussion. Sinon il te la montre d'abord et te demande.
import { cartes } from './store.mjs';
import { decider, cascade, aPart } from './moteur.mjs';
import { conversation, majConversation, lireSession } from './sessions.mjs';
import { distance } from './comprendre.mjs';
import * as guides from './guides.mjs';

// Noms de modules lisibles par tout le monde.
const LIBELLES = {
  sante: 'santé', pc: 'PC', emploi: 'offres', boutique: 'outils', ia: 'demandes d’IA', applis: 'applis', mails: 'mails',
  dev: 'dev', reglages: 'réglages', rangement: 'rangement', routines: 'routines', linkedin: 'LinkedIn', atelier: 'atelier',
  messages: 'messages', publications: 'publications', projets: 'projets', reunion: 'réunion', 'outils-proposes': 'outils proposés', profil: 'profil',
};
export const libelle = m => LIBELLES[m] || m;

const court = (t, n) => { t = String(t || '').replace(/\s+/g, ' ').trim(); return t.length > n ? t.slice(0, n - 1) + '…' : t; };
const enAttente = () => cartes().filter(c => c.statut === 'attente');

// ---------- Lire une réponse courte ----------

// Les rangs : « première », « 2e », « troisième »…
const ORDINAUX = { premiere: 1, premier: 1, deuxieme: 2, seconde: 2, second: 2, troisieme: 3, quatrieme: 4, cinquieme: 5, sixieme: 6, septieme: 7, huitieme: 8, neuvieme: 9, dixieme: 10 };
const rangDe = m => {
  if (ORDINAUX[m]) return ORDINAUX[m];
  const n = /^(10|[1-9])(e|eme|er|ere|re)?$/.exec(m);
  return n ? Number(n[1]) : null;
};

// Les seuls mots permis dans une réponse courte. Un autre mot = une autre demande : Léo laisse la suite du chat répondre.
const PERMIS = new Set(('oui ouais ouai yes ok okay oki dac dacc daccord accord vas va y go valide valider valides validee accepte accepter accepte j '
  + 'fais fait le la les l je dis pour sur decision decisions carte cartes celle celle-ci celle-la ci la-bas ca cela c est bon '
  + 'non nan nope refuse refuser merci pas plus tard apres maintenant attends attend jamais '
  + 'suivante suivant prochaine precedente precedent avant d '
  + 'montre montres montrer moi affiche voir voyons revoir '
  + 'tout toutes tous stp svp s il te plait leo lion alors bien et un une numero').split(' '));
// Une petite faute de frappe reste reconnue (« suivnate », « prÉcedente »).
const FIXES = ['suivante', 'precedente', 'valide', 'accepte', 'accepter', 'daccord', 'maintenant', 'premiere', 'deuxieme', 'troisieme', 'decision', 'refuse', 'montre'];
function corriger(m) {
  if (PERMIS.has(m) || rangDe(m)) return m;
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
  const tard = a(/ plus tard | apres | pas maintenant | (attends|attend) /);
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
  // « ok merci » : un remerciement, pas un oui.
  if (decision === 'oui' && a(/ merci /)) return null;
  if (decision) return rang ? { type: 'decision', decision, rang } : { type: 'decision', decision };
  if (a(/ (suivante|suivant|prochaine) /)) return { type: 'naviguer', vers: 'suivante' };
  if (a(/ (precedente|precedent) | d avant /)) return { type: 'naviguer', vers: 'precedente' };
  if (a(/ (montre|montres|montrer|affiche|voir|voyons|revoir) /)) return rang ? { type: 'montrer', rang } : (a(/ (decision|decisions|carte|cartes|celle|celle ci) /) ? { type: 'montrer' } : null);
  if (rang) return { type: 'naviguer', vers: 'rang', rang };
  return null;
}

// ---------- Présenter une carte ----------

// Pourquoi une carte demande ton propre clic, en mots simples.
function raisonAPart(c) {
  if (c.module === 'publications' || c.module === 'linkedin') return 'c’est une publication';
  if (c.module === 'reunion') return 'c’est une question de réunion : c’est ta décision, je ne réponds pas à ta place';
  if (c.donnees?.type === 'desabo') return 'c’est un désabonnement';
  if (c.module === 'outils-proposes' || c.module === 'boutique' || c.donnees?.horsCatalogue) return 'c’est un outil proposé par une IA';
  return 'c’est un choix à confirmer';
}
const acceptables = (module, l = enAttente()) => l.filter(c => c.module === module && !aPart(c));

export function presenter(carte, rang, total) {
  const desc = court(carte.resume || carte.description || (Array.isArray(carte.details) ? carte.details.join(' · ') : carte.details), 220);
  const tete = rang ? `Décision ${rang} sur ${total} (${libelle(carte.module)})` : `Décision mise de côté (${libelle(carte.module)})`;
  const derniere = !rang || rang >= total;
  if (aPart(carte)) {
    return { texte: `${tete} : ${carte.titre}\n${desc ? desc + '\n' : ''}Celle-ci, tu la valides toi-même sur la carte (${raisonAPart(carte)}).`,
      choix: derniere ? ['Plus tard'] : ['La suivante', 'Plus tard'], carte: carte.id };
  }
  const choix = ['Oui', 'Non', 'Plus tard'];
  if (!derniere) choix.push('La suivante');
  const n = acceptables(carte.module).length;
  if (n >= 2) choix.push(`Tout accepter (${n})`);
  return { texte: `${tete} : ${carte.titre}\n${desc ? desc + '\n' : ''}Oui, non ou plus tard ?`, choix, carte: carte.id };
}
// Présente une carte avec son rang dans la liste d'attente.
function montrer(carte, avant = '') {
  const l = enAttente(); const k = l.findIndex(c => c.id === carte.id);
  const p = presenter(carte, k + 1, l.length);
  return { ...p, texte: avant ? `${avant}\n\n${p.texte}` : p.texte, humeur: 'explique' };
}

// ---------- Traiter une réponse ----------

const RIEN = () => ({ texte: 'Rien ne t’attend pour l’instant. Tu veux que je trie tes mails, que je cherche des offres ou que je fasse de la place sur ton PC ?', humeur: 'content' });

// Le dernier message de Léo dans cette discussion parlait-il de cette carte ?
function dernierSurCarte(id, carteId) {
  try { const m = [...lireSession(id).messages].reverse().find(x => x.qui === 'lion'); return { parle: !!m, carte: m?.carte === carteId }; }
  catch { return { parle: false, carte: false }; }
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
  if (decision !== 'plus-tard' && aPart(carte)) {
    return { texte: `« ${carte.titre} » se valide par ton propre clic sur la carte : ${raisonAPart(carte)}. Je ne le fais pas à ta place.`,
      carte: carte.id, choix: enAttente().length > 1 ? ['La suivante'] : ['Plus tard'], humeur: 'explique' };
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
  const ok = acceptables(module, l).length, exclues = l.filter(c => c.module === module && aPart(c)).length;
  if (!ok) return { texte: `Rien à valider d’un coup pour « ${libelle(module)} » : chaque carte demande ton propre clic.`, humeur: 'explique' };
  majConversation(id, { confirmerTout: module });
  return { texte: `Je valide les ${ok} carte(s) « ${libelle(module)} » restantes${exclues ? ` (sauf ${exclues} qui demandent ton clic)` : ''} ?`, choix: ['Oui, tout accepter', 'Non'], humeur: 'question' };
}
async function toutAccepter(id, module) {
  majConversation(id, { confirmerTout: null });
  let res;
  try { res = await cascade(module); }
  catch (e) { return { texte: `Je n’ai pas pu tout valider : ${court(e.message, 160)}.`, humeur: 'desole' }; }
  const n = st => res.filter(c => c?.statut === st).length;
  const parts = [[n('fait'), 'faite(s)'], [n('en-cours'), 'lancée(s)'], [n('verifier'), 'à vérifier'], [n('file'), 'en attente de connexion'], [n('echec'), 'en échec']]
    .filter(([k]) => k).map(([k, mot]) => `${k} ${mot}`);
  const texte = res.length ? `J’ai traité ${res.length} carte(s) « ${libelle(module)} » : ${parts.join(', ') || 'rien de changé'}.` : 'Il n’y avait plus rien à valider.';
  return suite(id, texte, 0);
}

export async function traiter(message, id) {
  if (!id) return null;
  try { if (guides.enCours()) return null; } catch {} // un guide en cours garde ses « oui » et « suivant »
  const lu = lireReponse(message);
  const etat = conversation(id);

  // Une confirmation « Tout accepter » attend : seul un oui la déclenche, tout autre message l'efface.
  if (etat.confirmerTout) {
    const module = etat.confirmerTout;
    if (lu?.type === 'tout' || (lu?.type === 'decision' && lu.decision === 'oui' && !lu.rang)) return toutAccepter(id, module);
    majConversation(id, { confirmerTout: null });
    if (lu?.type === 'decision' && !lu.rang) return { texte: 'D’accord, je ne touche à rien.', humeur: 'content' };
  }
  if (!lu) return null;

  const l = enAttente();
  const montree = etat.carte ? cartes().find(c => c.id === etat.carte && (c.statut === 'attente' || c.statut === 'plus-tard')) : null;

  if (lu.type === 'decision') {
    if (!lu.rang) {
      const d = dernierSurCarte(id, montree?.id);
      // Oui/non répond à la carte que Léo vient de montrer : on applique.
      if (montree && d.carte) return appliquer(id, montree, lu.decision);
      // Le dernier message de Léo parlait d'autre chose : ce oui/non lui répond, pas à une carte.
      if (d.parle) return null;
      if (!l.length) return RIEN();
      return montrer(montree || l[0], 'Avant de décider, voici la carte dont on parle.');
    }
    if (!l.length) return RIEN();
    const visee = l[lu.rang - 1];
    if (!visee) return montrer(l[l.length - 1], `Il n’y a que ${l.length} décision(s). Voici la dernière.`);
    // Un rang ne suffit que si Léo t'a déjà montré une carte dans cette discussion.
    if (etat.carte) return appliquer(id, visee, lu.decision);
    return montrer(visee, 'Voici d’abord cette décision.');
  }

  if (lu.type === 'tout') {
    if (!l.length) return RIEN();
    return demanderTout(id, (montree && montree.statut === 'attente' ? montree : l[0]).module);
  }

  if (!l.length) return RIEN();
  const base = montree ? l.findIndex(c => c.id === montree.id) : -1;
  if (lu.rang) {
    const visee = l[lu.rang - 1];
    return visee ? montrer(visee) : montrer(l[l.length - 1], `Il n’y a que ${l.length} décision(s). Voici la dernière.`);
  }
  if (lu.type === 'montrer') return montrer(montree || l[0]);
  if (lu.vers === 'suivante') {
    if (base < 0) return montrer(l[0]);
    if (base + 1 < l.length) return montrer(l[base + 1]);
    return { texte: 'C’était la dernière décision. Oui, non ou plus tard ?', carte: montree.id, choix: l.length > 1 ? ['La première'] : [], humeur: 'explique' };
  }
  if (lu.vers === 'precedente') {
    if (base < 0) return montrer(l[0]);
    if (base > 0) return montrer(l[base - 1]);
    return { texte: 'C’est déjà la première décision.', carte: (montree || l[0]).id, choix: l.length > 1 ? ['La suivante'] : [], humeur: 'explique' };
  }
  return null;
}
