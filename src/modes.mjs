// Séance 27 : les modes de Léo, par discussion. Chaque mode change sa façon de répondre.
//  - apprendre  : il explique pas à pas, avec des exemples, et vérifie que tu as compris par une question ;
//  - réviser    : il t'interroge sur tes fiches (répétition espacée FSRS, voir revisions.mjs) ;
//  - rechercher : il ne répond qu'avec des sources web vérifiées, sinon il le dit et ne répond pas de mémoire.
// Le mode est gardé dans la discussion (sessions.mjs, conversation.mode) : il change seulement quand tu le dis.
// Consignes inspirées de deux skills libres (licence MIT), réécrites en français :
//   malkreide/socratic-method-skill (types de questions socratiques, aide pas à pas si on bloque) ;
//   pchalasani/claude-code-tools, skill socratic-quiz (une question à la fois, indice après un échec, bilan sans note).
import { basename, dirname } from 'node:path';
import * as R from './revisions.mjs';

export const MODES = {
  apprendre: { nom: 'Apprendre', resume: 'J’explique pas à pas, avec des exemples, et je vérifie que tu as compris.', skill: 'apprendre-pas-a-pas' },
  reviser: { nom: 'Réviser', resume: 'Je t’interroge sur tes fiches et je te les repose au bon moment.', skill: 'reviser' },
  rechercher: { nom: 'Rechercher', resume: 'Je ne réponds qu’avec des sources vérifiées, citées une par une.', skill: 'recherche-fiable' },
};
// Un nom de mode connu : jamais un nom hérité de JavaScript (« constructor », « toString »…).
export const estMode = cle => typeof cle === 'string' && Object.hasOwn(MODES, cle);
export const liste = () => Object.entries(MODES).map(([cle, m]) => ({ cle, nom: m.nom, resume: m.resume }));
export const nomDe = cle => estMode(cle) ? MODES[cle].nom : null;

// Les règles ajoutées à la consigne du cerveau dans chaque mode.
const REGLES = {
  apprendre: `MODE APPRENDRE (il veut comprendre, pas seulement avoir la réponse) :
- Pars de ce qu’il sait déjà ; si tu ne le sais pas, demande-lui en une phrase.
- Explique par petites étapes numérotées (3 à 5), avec des mots simples et un exemple concret de la vie courante.
- Un mot technique est expliqué la première fois qu’il apparaît.
- Pour un exercice : ne donne pas la solution d’un coup. Donne d’abord un indice, puis une étape, et la solution complète seulement s’il la demande ou bloque deux fois.
- Termine TOUJOURS par UNE question courte qui vérifie qu’il a compris (pas « as-tu compris ? », une vraie question sur le contenu).
- S’il se trompe : dis ce qui est juste dans sa réponse, puis corrige gentiment, sans le juger.`,
  reviser: `MODE RÉVISER (il prépare un examen ou veut retenir) :
- Pose UNE question de contrôle à la fois, puis attends sa réponse.
- Quand il répond : dis si c’est juste, complète en une ou deux phrases, puis pose la question suivante, un peu plus dure s’il a réussi, plus simple s’il a raté.
- Donne un indice avant la réponse s’il bloque.
- Ne note pas sur 20 : fais plutôt un bilan court de ce qui est su et de ce qui reste à revoir.`,
  rechercher: `MODE RECHERCHER (sources obligatoires) :
- Chaque fait, chiffre ou date de ta réponse doit venir des résultats web vérifiés et être suivi de son renvoi [1], [2].
- Ce que les sources ne disent pas, tu ne l’affirmes pas : écris « les sources trouvées ne le disent pas ».
- Si deux sources se contredisent, dis-le et dis laquelle semble la plus fiable et pourquoi.
- N’ajoute rien de mémoire.`,
};
const OUTIL_FICHE = '\nFICHE: question :: réponse   ← une fiche de révision à lui proposer (3 au plus, seulement pour une notion importante)';
export function reglesMode(cle) { return estMode(cle) ? `${REGLES[cle]}\n\n` : ''; }
export function outilFiche(cle) { return cle === 'apprendre' || cle === 'reviser' ? OUTIL_FICHE : ''; }
export const peutFiches = cle => cle === 'apprendre' || cle === 'reviser';

// ---------- Ce que tu dis ----------
const sansAccents = t => String(t || '').toLowerCase().normalize('NFD').replace(/[\u0300-\u036f]/g, '').replace(/[’`]/g, "'");
const CLES = { apprendre: 'apprendre', apprentissage: 'apprendre', reviser: 'reviser', revision: 'reviser', revisions: 'reviser', rechercher: 'rechercher', recherche: 'rechercher', normal: 'normal' };
// « mode réviser », « passe en mode apprendre », « active le mode recherche », « mode normal », « quitte le mode réviser ».
export function lireCommandeMode(texte) {
  const t = sansAccents(texte).trim().replace(/^(?:leo|stp|s'il te plait)[ ,]+/, '').replace(/[ ,]*(?:stp|s'il te plait|svp)$/, '').replace(/[\s.!]+$/, '');
  if (/^(?:quitte|sors? du|arrete|desactive|coupe|enleve|retire|stop)(?:\s+le)?\s+mode(?:\s+\w+)?$|^(?:reviens?|repasse|retour)\s+(?:en\s+|au\s+)?mode\s+normal$/.test(t)) return 'normal';
  const m = /^(?:(?:passe|mets[- ]toi|bascule|active|lance|utilise|on passe|je veux le|prends le)\s+(?:en\s+|au\s+|le\s+|sur le\s+)?)?mode\s+([a-z]+)$/.exec(t);
  if (m && Object.hasOwn(CLES, m[1])) return CLES[m[1]];
  return null;
}
const QUELS_MODES = /^(?:quels?(?:\s+sont)?(?:\s+(?:les|tes))?|c'est quoi (?:les|tes)|montre(?:-moi)? (?:les|tes)|liste (?:les|tes))\s+modes?(?:\s+(?:as[- ]tu|tu as|existent|de leo))?\s*\??$|^(?:quel est (?:le|ton) |dans quel )?mode(?: actuel| en cours)?\s*\?$/;
const FICHE = /^\s*(?:(?:ajoute|cree|cree-moi|fais|nouvelle|note)\s+)?(?:une\s+|la\s+|cette\s+)?fiche(?:\s+de\s+revision)?\s*:\s*(.+)$/is;
const GARDER = /^\s*(?:oui[ ,]*)?(?:garde|garder|enregistre|ajoute)(?:[- ]les)?(?:\s+(?:ces|les|mes|tes)\s+(?:\d+\s+)?fiches?)?(?:\s*\(\d+\))?\s*[.!]*\s*$/i;
const INTERROGE = /^(?:interroge[- ]moi|fais[- ]moi reviser|revise avec moi|on revise|teste[- ]moi|quiz(?:z)?|lance (?:un|le) quiz|pose[- ]moi (?:des|une) questions?)(?:\s+(?:sur|en)\s+(.+?))?\s*[.!?]*$/;
const MES_FICHES = /^(?:(?:montre|affiche|liste|vois)(?:[- ]moi)?\s+)?(?:mes|tes|les) fiches(?: de revision)?\s*[?.!]*$|^combien (?:de|j'ai de) fiches/;
const EXPORTER = /^(?:exporte|exporter|sauvegarde|envoie)\s+(?:mes|les|tes) fiches(?:\s+(?:vers|pour|dans|sur)\s+anki)?\s*[.!]*$|^(?:mes )?fiches (?:vers|pour) anki\s*[.!]*$/;
const ARRETE = /^(?:arrete|stop|stoppe|fini|termine|ca suffit|pause|on arrete)(?:\s+(?:le quiz|la revision|les questions|de reviser|pour aujourd'hui|merci))?\s*[.!]*$/;
// Une question qui s'adresse à Léo, pas une réponse à la fiche.
const QUESTION_A_LEO = /^(?:leo\b|comment\b|pourquoi\b|est-ce que\b|peux-tu\b|tu peux\b|tu sais\b|dis-moi\b|explique\b|qu'est-ce\b|c'est quoi\b|quand\b|ou est\b|aide-moi\b).*\?\s*$|^(?:peux-tu|tu peux|dis-moi|explique|aide-moi)\b/;
const JE_SAIS_PAS = /^(?:je (?:ne )?sais pas|j'sais pas|chais pas|aucune idee|je ne me souviens (?:pas|plus)|joker|montre(?:-moi)? la reponse|la reponse)\s*[.!?]*$/;
const NOTES = [[1, /^(?:1|a revoir|revoir|rate|faux|oublie|je ne savais pas|je savais pas)$/], [2, /^(?:2|difficile|dur|bof|presque)$/], [3, /^(?:3|bien|juste|ok|bon|c'est bon)$/], [4, /^(?:4|facile|trop facile|easy)$/]];
export const BOUTONS_NOTE = ['À revoir', 'Difficile', 'Bien', 'Facile'];
export function lireNote(texte) {
  const t = sansAccents(texte).trim().replace(/[\s.!]+$/, '');
  for (const [n, re] of NOTES) if (re.test(t)) return n;
  return null;
}

// Une phrase qui serait lue comme une commande des modes ou des fiches : un bouton écrit par une page web
// (via le cerveau) ne doit pas pouvoir la proposer (voir le filtre des choix dans reflexion.mjs).
export function estCommande(texte) {
  const t = sansAccents(texte).trim().replace(/[\s.!]+$/, '');
  return !!lireCommandeMode(texte) || FICHE.test(String(texte || '')) || GARDER.test(t) || EXPORTER.test(t) || INTERROGE.test(t) || lireNote(texte) !== null || ARRETE.test(t) || JE_SAIS_PAS.test(t);
}

// Le mode actif d'une discussion (null = normal).
export async function modeDe(id) {
  if (!id) return null;
  try { const S = await import('./sessions.mjs'); const m = S.conversation(id).mode; return estMode(m) ? m : null; } catch { return null; }
}

function texteQuestion(f, reste) {
  return `${f.sujet ? `Fiche « ${f.sujet} » · ` : ''}${reste > 1 ? `encore ${reste} à revoir` : 'dernière fiche du jour'}\n\n${f.question}\n\nRéponds avec tes mots (ou « je ne sais pas »). Dis « arrête » pour finir.`;
}
function poserSuivante(S, id, sujet) {
  const dues = R.aReviser({ sujet });
  if (!dues.length) { S.majConversation(id, { revision: null }); return null; }
  const f = dues[0];
  S.majConversation(id, { revision: { id: f.id, etape: 'question', sujet: sujet || null, quand: Date.now() } });
  return { texte: texteQuestion(f, dues.length), choix: ['Je ne sais pas', 'Arrête'], humeur: 'question' };
}
const plusRien = (sujet) => {
  const b = R.bilan();
  if (!b.total) return 'Tu n’as encore aucune fiche. Ajoute-en une comme ceci : « fiche : capitale du Cameroun :: Yaoundé ». En mode apprendre, je t’en propose aussi à la fin de mes explications.';
  return `Rien à revoir${sujet ? ` sur « ${sujet} »` : ''} pour l’instant : tes ${b.total} fiche(s) reviendront au bon moment. Reviens demain, ou ajoute de nouvelles fiches.`;
};

// Tout ce qui touche aux modes et aux fiches, avant le reste de la discussion.
// Renvoie une réponse du chat, ou null si le message n'est pas pour les modes.
// cerveau : une fonction (async) qui dit si un cerveau peut répondre ; appelée seulement quand il le faut.
export async function traiter(message, id, { cerveau = async () => false, carteVisee } = {}) {
  if (!id) return null;
  const S = await import('./sessions.mjs');
  const brut = String(message || '').trim();
  const t = sansAccents(brut).trim().replace(/^(?:leo|stp)[ ,]+/, '');
  const conv = S.conversation(id);

  // 1. Changer de mode.
  const cmd = lireCommandeMode(brut);
  if (cmd) {
    if (cmd === 'normal') {
      S.majConversation(id, { mode: null, revision: null, fichesProposees: null });
      return { texte: 'Retour au mode normal : je réponds comme d’habitude.', humeur: 'explique' };
    }
    S.majConversation(id, { mode: cmd, modeQuand: Date.now(), revision: null });
    const m = MODES[cmd];
    if (cmd === 'reviser') {
      const q = poserSuivante(S, id);
      if (q) return { ...q, texte: `Mode réviser : je t’interroge sur tes fiches, une à la fois. Tu te notes toi-même, et je repose chaque fiche au bon moment.\n\n${q.texte}` };
      return { texte: `Mode réviser. ${plusRien()}\nTu peux aussi me demander : « interroge-moi sur les fractions », et je te pose des questions de contrôle.`, humeur: 'explique' };
    }
    if (cmd === 'apprendre') return { texte: `Mode apprendre : ${m.resume.charAt(0).toLowerCase() + m.resume.slice(1)} Qu’est-ce que tu veux apprendre ? Dis-moi aussi ce que tu sais déjà du sujet.`, humeur: 'question' };
    return { texte: `Mode rechercher : ${m.resume.charAt(0).toLowerCase() + m.resume.slice(1)} Chacune de tes questions part au moteur de recherche (tes clés et mots de passe sont retirés avant). Si je ne trouve aucune source fiable, je te le dis au lieu de répondre de mémoire. Quelle est ta question ?`, humeur: 'question' };
  }
  if (QUELS_MODES.test(t)) {
    const actif = estMode(conv.mode) ? conv.mode : null;
    return { texte: `${actif ? `Tu es en mode ${MODES[actif].nom.toLowerCase()}.` : 'Tu es en mode normal.'} Mes modes :\n${liste().map(x => `• ${x.nom} : ${x.resume}`).join('\n')}\n\nDis par exemple « mode apprendre », et « mode normal » pour revenir.`,
      choix: ['Mode apprendre', 'Mode réviser', 'Mode rechercher', 'Mode normal'].filter(x => !actif || !x.toLowerCase().includes(MODES[actif].nom.toLowerCase())).slice(0, 3), humeur: 'explique' };
  }

  // 2. Une révision en cours : sa réponse, puis sa note.
  // Un clic sur un bouton de carte (carteVisee) n'est jamais une réponse de révision : il va à sa carte.
  const rev = carteVisee ? null : conv.revision;
  if (rev && Date.now() - (rev.quand || 0) >= 60 * 60e3) S.majConversation(id, { revision: null }); // révision oubliée
  else if (rev) {
    if (ARRETE.test(t)) {
      S.majConversation(id, { revision: null });
      const b = R.bilan();
      return { texte: `On s’arrête là. ${b.aReviser ? `Il te reste ${b.aReviser} fiche(s) à revoir : dis « interroge-moi » quand tu veux.` : 'Tout est révisé pour aujourd’hui, bravo.'}`, humeur: 'joie' };
    }
    const f = R.fiche(rev.id);
    if (!f) S.majConversation(id, { revision: null });
    // Une commande des fiches (« mes fiches », « exporte… », « fiche : … ») passe : la question reste posée.
    else if (rev.etape === 'question' && (MES_FICHES.test(t) || EXPORTER.test(t) || FICHE.test(brut))) { /* traité plus bas */ }
    // Une vraie question adressée à Léo (« comment je fais pour… ? ») : la révision s'arrête, Léo répond.
    else if (rev.etape === 'question' && QUESTION_A_LEO.test(t) && brut.split(/\s+/).length > 3) { S.majConversation(id, { revision: null }); return null; }
    else if (rev.etape === 'question') {
      S.majConversation(id, { revision: { ...rev, etape: 'note', quand: Date.now() } });
      const sait = !JE_SAIS_PAS.test(t);
      return { texte: `${sait ? `Ta réponse : « ${brut.slice(0, 300)} »\n` : ''}La réponse de ta fiche : ${f.reponse}\n\nComment c’était pour toi ?`, choix: BOUTONS_NOTE, humeur: 'explique' };
    } else {
      const n = lireNote(brut);
      // Une vraie phrase ou une question à l'étape de la note : il passe à autre chose, la révision s'arrête.
      if (!n && (brut.split(/\s+/).length > 4 || /\?\s*$/.test(brut))) { S.majConversation(id, { revision: null }); return null; }
      if (!n) return { texte: 'Note-toi avec un des quatre boutons : À revoir, Difficile, Bien ou Facile. (Ou dis « arrête ».)', choix: BOUTONS_NOTE, humeur: 'question' };
      const apres = R.noter(f.id, n);
      const quand = n === 1 ? 'Je te la repose tout à l’heure.' : `Prochaine révision dans ${apres.jours} jour${apres.jours > 1 ? 's' : ''}.`;
      const q = poserSuivante(S, id, rev.sujet);
      if (q) return { ...q, texte: `${quand}\n\n${q.texte}` };
      return { texte: `${quand} C’était la dernière fiche à revoir${rev.sujet ? ` sur « ${rev.sujet} »` : ''} pour l’instant. Bravo !`, humeur: 'joie' };
    }
  }

  // 3. Les fiches, dans n'importe quel mode.
  const fm = FICHE.exec(brut);
  if (fm) {
    const x = R.lireFiche(fm[1]);
    if (!x) return { texte: 'Écris la question et la réponse séparées par « :: ». Par exemple : « fiche : capitale du Cameroun :: Yaoundé ».', humeur: 'question' };
    const [f] = R.ajouter([x]);
    if (!f) return { texte: 'Cette fiche existe déjà : je ne la double pas.', humeur: 'explique' };
    return { texte: `Fiche ajoutée : « ${f.question} » → ${f.reponse}\nElle te sera posée en mode réviser (ou dis « interroge-moi »).`, humeur: 'joie' };
  }
  if (conv.fichesProposees?.length && GARDER.test(t)) {
    const faites = R.ajouter(conv.fichesProposees);
    S.majConversation(id, { fichesProposees: null });
    return { texte: faites.length ? `J’ai gardé ${faites.length} fiche(s). Je te les poserai en mode réviser, au bon moment.` : 'Ces fiches existaient déjà : rien de nouveau à garder.', humeur: 'joie' };
  }
  const iq = INTERROGE.exec(t);
  if (iq) {
    // Le sujet relu dans la phrase d'origine (accents gardés), sans la ponctuation de fin ni l'article.
    const sujet = iq[1] ? (/\s(?:sur|en)\s+(.+?)\s*[.!?]*$/i.exec(brut)?.[1] || '').replace(/^(?:les?|la|l['’]|des|du|de la)\s*/i, '').trim() || undefined : undefined;
    const q = poserSuivante(S, id, sujet);
    if (q) return q;
    // Pas de fiche sur ce sujet : en mode réviser avec un cerveau, il pose des questions de contrôle (consigne du mode).
    if (sujet && await cerveau()) { S.majConversation(id, { mode: 'reviser', modeQuand: Date.now() }); return { aReflechir: true }; }
    return { texte: `${plusRien(sujet)}${sujet ? ' Avec un cerveau branché, je te pose aussi des questions de contrôle sur n’importe quel sujet.' : ''}`, humeur: 'explique' };
  }
  if (MES_FICHES.test(t)) {
    const b = R.bilan();
    if (!b.total) return { texte: plusRien(), humeur: 'explique' };
    return { texte: `Tu as ${b.total} fiche(s)${b.sujets.length ? ` (${b.sujets.slice(0, 6).join(', ')})` : ''}, dont ${b.aReviser} à revoir maintenant. Elles restent sur ton PC.`,
      choix: [b.aReviser ? 'Interroge-moi' : null, 'Exporte mes fiches vers Anki'].filter(Boolean), humeur: 'explique' };
  }
  if (EXPORTER.test(t)) {
    const e = R.exporterAnki();
    if (!e) return { texte: plusRien(), humeur: 'explique' };
    return { texte: `J’ai écrit tes ${e.nombre} fiche(s) dans un fichier texte qu’Anki sait importer (Fichier > Importer) :\n${e.chemin}\nRien n’a été envoyé : le fichier reste sur ton PC.`, fichiers: [{ nom: basename(e.chemin), chemin: e.chemin, type: 'texte', taille: e.taille, modifie: Date.now(), dossier: dirname(e.chemin) }], humeur: 'joie' };
  }
  return null;
}
