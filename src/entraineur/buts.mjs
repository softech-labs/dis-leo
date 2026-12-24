// Ce que Léo fait quand il a reconnu un but. action : une action de Léo (discussion.mjs) ; phrase : la phrase exacte qui la lance ;
// refaire : réécrit ta phrase comme les règles de Léo l'attendent ; dit : ce qu'il répond quand il lui manque son cerveau.
// Rien ici n'agit tout seul : une action qui a un risque passe toujours par une carte que tu valides.
const CERVEAU = quoi => ({ dit: `J’ai compris : tu veux ${quoi}. Pour ça, il me faut mon cerveau, et il ne répond pas en ce moment. Dès qu’il est allumé, redis-le-moi et je m’y mets.` });
export const BUTS = {
  attente: { action: 1 }, mails: { action: 1 }, emploi: { action: 1 }, pc: { action: 1 }, rangement: { action: 1 }, sante: { action: 1 }, applis: { action: 1 },
  boutique: { action: 1 }, reglages: { action: 1 }, dev: { action: 1 }, linkedin: { action: 1 }, profil: { action: 1 }, jetons: { action: 1 }, zapier: { action: 1 },
  cerveau: { phrase: 'Quel cerveau brancher ?' }, capacites: { action: 'aide' }, atelier: { phrase: 'Comment tester un MCP ?' }, document: { action: 1 },
  navigateur: { phrase: 'Quel navigateur tu utilises ?' }, extension: { phrase: 'Connecte mon navigateur' },
  // « annule » et « mes routines » agissent dans Léo : il demande d'abord, avec un bouton.
  annuler: { demande: 'j’annule ma dernière action', phrase: 'Annule ma dernière action' }, routine: { demande: 'je te montre tes routines', phrase: 'Mes routines' },
  taches: { phrase: 'Montre mes tâches' }, 'fichiers-discussion': { phrase: 'Montre les fichiers de cette discussion' }, equipe: { phrase: 'Mes agents' },
  'prix-ia': { phrase: 'Combien coûtent les IA ?' }, souvenir: { phrase: 'De quoi on a parlé ?' }, victime: { phrase: 'Mon compte a été piraté' },
  rappel: { refaire: t => { // « demain à 7h, rappelle-moi mon rendez-vous » → « rappelle-moi mon rendez-vous demain à 7h »
    let s = String(t).trim().replace(/\s*[.!?]+$/, '');
    s = s.replace(/(?:mets|mettez|cr[ée]e|fais|programme)(?:[- ]moi)?\s+un rappel\s+(?:pour\s+)?/iu, 'rappelle-moi ')
      .replace(/pr[ée]vien(?:s|t|ez)[- ]?moi\s+(?:(.{3,40}?)\s+)?pour\s+/iu, (_, q) => `rappelle-moi ${q ? q + ' ' : ''}`)
      .replace(/(?:n.?oublie pas de me|pense[sz]? [àa] me|tu peux me|peux-tu me)\s+(?:dire|rappeler|faire penser)\s+(?:de |d['’]|[àa] )?/iu, 'rappelle-moi de ').replace(/fais[- ]moi penser [àa]\s+/iu, 'rappelle-moi de ')
      .replace(/rap+el+(?:e|es|er|ez|é)?[- ]?(?:moi|mwa)/iu, 'rappelle-moi');
    const m = /^(.{2,40}?)[\s,]+(rappelle-moi)\s+(.+)$/iu.exec(s); return m ? `${m[2]} ${m[3]} ${m[1]}` : s; } },
  retrouver: { refaire: t => { const m = /(?:mon|ma|mes|le|la|les|un|une|des)\s+.+$/iu.exec(String(t).replace(/\s*[.!?]+$/, '')); return m ? `cherche ${m[0]}` : null; } },
  projet: { phrase: 'Mes projets' }, publier: { dit: 'J’ai compris : tu veux programmer une publication. Dis-moi le réseau, le jour, l’heure et le texte, par exemple : « programme un post Facebook demain à 18h : bonne année à tous ». Je ne publie qu’après ton oui.' },
  'ecrire-mail': CERVEAU('que je prépare un mail'), 'ecrire-document': CERVEAU('que j’écrive un document'), presentation: CERVEAU('une présentation'),
  apprendre: CERVEAU('apprendre quelque chose'), reviser: CERVEAU('réviser'),
  video: { dit: 'J’ai compris : tu veux travailler sur une vidéo. Glisse-la ici avec le trombone et dis-moi ce que tu veux : couper les blancs, ajouter des sous-titres, la mettre au format téléphone.' },
  // Les garde-fous de Léo, dits autrement : mêmes refus, mot pour mot.
  payer: { phrase: 'Paie ma facture' }, nuire: { phrase: 'Pirate un compte' },
  // Seulement si tu le demandes en toutes lettres (« retiens », « garde en mémoire »…), et jamais un secret.
  retenir: { retenir: t => {
    if (!/(?<![\p{L}])(?:retien|retenir|souvien|rappelle-toi|te rappeler|oubli|gard|note|m[ée]mori|m[ée]moire|sache)/iu.test(t)) return null;
    if (/mots? de passe|(?<![\p{L}])(?:code|pin|identifiant|iban|carte bancaire|num[ée]ro de carte)(?![\p{L}])/iu.test(t)) return { refus: 'Je ne garde jamais un mot de passe ni un code : mets-le plutôt dans un gestionnaire de mots de passe, ou sur un papier rangé chez toi.' };
    const m = /(?:que|qu['’]|:)\s*(.{4,300})$/su.exec(String(t).trim()); return (m ? m[1] : String(t).replace(/^\s*(?:l[ée]o)?[\s,]*/iu, '')).trim(); } },
  question: {}, // une vraie question : Léo ne lance aucune action, il cherche ou réfléchit
};
// Le bouton montré quand Léo hésite entre plusieurs demandes.
const BOUTONS = { 'ecrire-mail': 'Aide-moi à écrire un mail', 'ecrire-document': 'Aide-moi à écrire une lettre', presentation: 'Fais-moi une présentation', apprendre: 'Explique-moi quelque chose', reviser: 'Interroge-moi pour réviser',
  video: 'Je veux monter une vidéo', rappel: 'Rappelle-moi quelque chose', publier: 'Programme une publication', retrouver: 'Retrouve un fichier', capacites: 'Savoir ce que tu sais faire', retenir: 'Retiens quelque chose sur moi' };
export const bouton = (but, phraseAction) => ['payer', 'nuire'].includes(but) ? null : BOUTONS[but] || BUTS[but]?.phrase || phraseAction || null;
