// « Fais-moi un devis », « il me faut un CV » : Léo ouvre le papier tout de suite, avec ce qu'il sait déjà, puis tu
// complètes en une phrase. Le cerveau n'est appelé que s'il peut aider, et le papier est là même s'il se tait.
import { sorteDe, preparerModele, MODELES } from './modeles.mjs';
import * as R from './remplir.mjs';
import { resume } from '../artefacts.mjs';
import { corrigerPapier, nommeUneLigne, memePapier, clientDit } from './oral.mjs';
import { estArret } from '../flux.mjs';
import { remettreLignes } from '../lignes.mjs';

const source = (demande, profil) => [demande, profil.nom, profil.role, profil.ville, profil.experience, profil.resume, ...(profil.metiers || []), ...(profil.competences || [])].filter(Boolean).join('\n');
const question = (id, artefact, trous) => (R.direTrous(trous) ? { formulaire: { question: 'Dis-moi ce que je mets dans les cases', choix: [], autre: `Ex. : ${MODELES[id]?.exemple || 'nom : Awa Diop, adresse : 12 rue du Marché'}`, modele: `artefact ${artefact.id} : {}` } } : {});
// Le cerveau aide, mais ne bloque jamais le papier : s'il est coupé ou muet, on garde le modèle.
const demander = async (rediger, consigne, o) => { try { return await rediger(consigne, { repli: null, critique: false, memoire: false, sujet: '', ...o }); } catch (e) { if (estArret(e)) throw e; return null; } };

/** Le papier demandé (ou null si ce n'en est pas un). rediger : le cerveau, ou null sans cerveau. */
export async function ecrirePapier(lu, { ecrit = '', profil = {}, rediger = null, creer, date } = {}) {
  const id = sorteDe(lu); if (!id) return null;
  // La phrase est reconnue sans ses fautes, mais les noms et les chiffres viennent de ce que tu as tapé.
  const brut = ecrit && sorteDe(ecrit) === id ? ecrit : lu;
  const m = preparerModele(id, brut, profil, { date });
  let c = m.contenu;
  if (MODELES[id].lignes) c = R.mettreLignes(c, R.lireLignes(brut));
  c = R.poserCases(c, R.lireCases(brut, R.trousDe(c)));
  // Un paragraphe à écrire, et la demande dit de quoi il s'agit : le cerveau l'écrit, puis chaque phrase est relue.
  const motivation = id === 'lettre-motivation'; let muet = false;
  if (rediger && MODELES[id].corps && R.aUnCorps(c) && (motivation ? m.c.metier || m.c.societe : m.c.objet || brut.length > 80)) {
    const rep = await demander(rediger, R.consigneCorps(brut, motivation), { tache: brut, maxJetons: brut.length > 250 ? 600 : 260 }); muet = !rep;
    c = R.mettreCorps(c, rep, source(brut, profil));
  }
  const artefact = creer({ contenu: c, titre: m.titre, consigne: brut, meta: { papier: id } }), trous = R.trousDe(c), reste = R.direTrous(trous);
  return { texte: [`${muet ? 'Mon cerveau ne répond pas pour l’instant, alors voici' : 'Voici'} ${motivation ? 'un premier jet de ' : ''}${MODELES[id].nom}${motivation && m.c.societe ? ` pour ${m.c.societe}` : ''}, à côté.`, reste ? `${reste} Écris-les ici en une phrase et je les mets à leur place.` : 'Relis bien avant de t’en servir.', MODELES[id].relire || '', id === 'lettre' ? 'Pour l’envoyer par mail, copie le texte ou dis « écris un mail ».' : '', motivation ? 'Je ne l’envoie pas : c’est toi qui postules.' : ''].filter(Boolean).join('\n\n'), artefact, ...question(id, artefact, trous), humeur: reste ? 'question' : 'joie' };
}

// « Devis pour Mme Ngo » : le titre suit le nouveau client.
const titreApres = (titre, avant, c) => { const de = t => /^\*\*Pour :\*\* (.+?) {2}$/m.exec(t)?.[1], a = de(avant), b = de(c); return a && b && a !== b && titre?.endsWith(` pour ${a}`) ? `${titre.slice(0, -a.length)}${b}` : titre; };
const REECRIRE = /^\s*(?:tradui|raccour|r[ée][ée]cri|r[ée]sume|change|remplace|enl[èe]ve|supprime|retire|corrige|am[ée]liore|rends?|passe|mets[- ](?:le|la|les|tout)|fais[- ](?:le|la)|ajoute (?:une? )?(?:partie|section|paragraphe|phrase|titre|colonne))/i;
/** « nom : Awa, 3 jours à 150 € » sous un papier ouvert. null : rien à mettre dans une case, la demande suit son chemin. */
export async function completerPapier(texte, artefact, { rediger = null, nouvelleVersion } = {}) {
  texte = remettreLignes(texte); // chaque ligne tapée peut remplir une case
  const avant = artefact.versions.at(-1).contenu, id = artefact.meta?.papier; let c = avant;
  if (!id || artefact.type !== 'md') return null;
  // « Ah non c'est 6 portes », « mets plutôt 50 € » : la ligne d'avant change, au lieu d'une ligne en plus.
  const corrige = MODELES[id]?.lignes && corrigerPapier(avant, texte); if (corrige) c = corrige;
  else if (MODELES[id]?.lignes && !/^\s*(?:enl[èe]ve|supprime|retire|remplace|change)/i.test(texte)) c = R.mettreLignes(c, R.lireLignes(texte));
  if (!corrige) c = R.poserCases(c, R.lireCases(texte, R.trousDe(c)));
  if (c === avant && REECRIRE.test(texte)) return null;
  const trous = R.trousDe(c);
  if (rediger && trous.length && c === avant) {
    const rep = await demander(rediger, R.consigneCases(texte, trous.slice(0, 24)), { tache: texte, maxJetons: 300 });
    c = R.poserCases(c, R.lireReponseCases(rep, trous.slice(0, 24), texte));
  }
  if (c === avant) return trous.length ? rediger ? null : { texte: `Je n’ai pas trouvé où mettre ça. Écris-moi le nom de la case, puis deux points. Par exemple : « ${trous[0].split(/[,:]/)[0].replace(/^ton |^ta /, '')} : … ».`, ...question(id, artefact, trous), humeur: 'question' } : null;
  const art = nouvelleVersion(artefact.id, c, texte, { titre: titreApres(artefact.titre, avant, c) }), reste = R.direTrous(R.trousDe(c));
  return { texte: `C’est mis (version ${art.versions}). ${reste || 'Toutes les cases sont remplies : relis-le avant de t’en servir.'}`, artefact: art, ...question(id, art, R.trousDe(c)), humeur: 'joie' };
}
/** « Bon et mon truc ? », « il est où le papier ? » : le papier ouvert, et ce qu'il y manque encore. */
export function ouEnEst(a) {
  const c = a.versions.at(-1).contenu, trous = R.trousDe(c), reste = R.direTrous(trous);
  return { texte: `${MODELES[a.meta.papier]?.nom?.replace(/^./, x => x.toUpperCase()) || 'Ton papier'} est là, à côté. ${reste ? `${reste} Écris-les ici en une phrase.` : 'Il est complet : relis-le avant de t’en servir.'}`, artefact: resume(a), ...question(a.meta.papier, a, trous), humeur: 'explique' };
}
/** La même demande redite, papier ouvert : on complète ce papier au lieu d'en ouvrir un deuxième qui oublie le client. */
export function redire(a, texte, { nouvelleVersion }) {
  const avant = a.versions.at(-1).contenu, x = MODELES[a.meta.papier]?.lignes ? memePapier(avant, texte) : null; if (!x) return null;
  const c = R.poserCases(R.mettreLignes(avant, x.lignes), x.client); if (c === avant) return ouEnEst(a);
  const n = Object.values(x.client)[0], titre = n && !/ pour /.test(a.titre) ? `${a.titre} pour ${n}` : a.titre, art = nouvelleVersion(a.id, c, texte, { titre }), trous = R.trousDe(c), reste = R.direTrous(trous);
  return { texte: `C’est mis (version ${art.versions}). ${reste || 'Toutes les cases sont remplies : relis-le avant de t’en servir.'}`, artefact: art, ...question(a.meta.papier, art, trous), humeur: 'joie' };
}
/** « le client c'est Awa Diop », déjà écrit dessus : Léo le dit au lieu de ne pas comprendre. */
export const dejaDessus = (a, t) => { const n = clientDit(t); return !!n && t.length < 70 && !/\?|\d/.test(t) && new RegExp(`^\\*\\*Pour :\\*\\* ${n.replace(/[.*+?^${}()|[\]\\]/g, '\\$&')} {2}$`, 'mi').test(a.versions.at(-1).contenu); };
// Une phrase tapée dans le chat, sans toucher la case du papier : est-elle pour lui ? Dans le doute, non : elle suit son chemin habituel.
const AUTRE_CHOSE = /\?|(?<![\p{L}])(?:j[’'](?!habite)|je(?!\s+m[’' ]\s*appelle)|tu|on|elle|nous|vous|c[’']\s*est|combien|comment|pourquoi|quel(?:le)?s?|est-ce)(?![\p{L}])|^\s*(?:trouve|cherche|compare|ach[eè]te|pa[iy]e|r[eè]gle|rappelle|envoie|vends?|convertis|calcule|montre|donne|ouvre|lis|explique|dis|programme|surveille|vire|traduis|r[ée]sume|note|retiens|supprime|installe|bonjour|salut|merci)(?![\p{L}])/iu;
export function estPourLePapier(texte, artefact, { justeApres = false } = {}) {
  const t = String(remettreLignes(texte) || '').trim(), id = artefact.meta?.papier, c = artefact.versions.at(-1).contenu, trous = R.trousDe(c);
  if (!id || artefact.type !== 'md' || !t || t.length > 600 || t.includes('?') || REECRIRE.test(t) || sorteDe(t)) return false;
  if (MODELES[id]?.lignes && (justeApres || nommeUneLigne(c, t)) && corrigerPapier(c, t)) return true;
  if (R.commenceParCase(t.replace(/^(?:alors|voici|mets|ajoute|ok)[ ,:]+/i, ''), trous)) return true; // « client : Awa Diop, … »
  const quantite = !!MODELES[id]?.lignes && /^(?:(?:c[’' ]\s*est|ses|c|mets?|ajoute)\s+)?\d+(?:[.,]\d+)?\s*\p{L}/iu.test(t) && R.lireLignes(t).length > 0; // « 3 heures de pose à 40 € », même après un merci
  // « mon adresse c'est 12 rue du Marché », même après avoir parlé d'autre chose : la case s'appelle comme ça.
  if (/^(?:\S{2,8},? )?(?:mon |ma |le |la |c[’' ]est )?(?:a\p{L}{5,8}|nom|t[ée]l[ée]phone|num[ée]ro|e-?mail|cl?\p{L}{4,6})\s*(?:c[’' ]\s*est|c(?=\s)|ses|est|:|=)/iu.test(t) || t.length < 90 && /^(?:\S+ ){0,4}\d{1,4},? (?:rue|avenue|boulevard|place|chemin|quartier)\s/iu.test(t)) return Object.keys(R.lireCases(t, trous)).length > 0;
  if (quantite && R.lireLignes(t).every(l => l.quoi !== '[travail ou produit]') && /^(?:c|ses)/i.test(t)) return true; // « c'est 14 gâteaux et je prends 10 € par unité »
  if (!justeApres && !quantite || AUTRE_CHOSE.test(t)) return false; // le reste ne compte que juste sous le papier
  if (/^(?:je m[’' ]\s*appelle|mon nom|j[’']\s*habite|(?:le|mon|ma|la) \p{L}{4,12} (?:est|s[’' ]appelle) |\S+@\S+$)/iu.test(t)) return Object.keys(R.lireCases(t, trous)).length > 0;
  const morceaux = t.split(/\s*(?:[;\n+]|,(?!\d)|\s(?:et|puis|plus)\s)\s*/iu).filter(Boolean);
  return !!MODELES[id]?.lignes && morceaux.every(x => x.split(/\s+/).length <= 14 && R.lireLignes(x).length === 1); // « 4 pages à 200 euros, déplacement 30 € »
}
/** Rapport, proposition, fiche… écrits par le cerveau : un papier aussi (Word, cases à remplir), sauf les documents techniques. */
export const estLibre = demande => !/readme|script|code|checklist|liste de t[âa]ches|planning|feuille de route|cahier des charges|\bpost\b|page (?:web|html)|\bhtml\b/i.test(demande);
/** Tout autre document écrit par le cerveau : ce qu'il ne sait pas, il le laisse entre crochets. */
export const SANS_INVENTER = 'N’invente jamais un nom, une adresse, un montant, une date, un chiffre ou une expérience : ce que la demande ne dit pas, écris-le entre crochets, par exemple [nom du client] ou [année]. Le titre dit ce qu’est le document.';
// Un petit cerveau remplit quand même les trous avec du faux : les détails précis que tu n'as pas donnés redeviennent des cases.
const FAUX_DETAILS = [
  [/[\w.+-]+@[\w-]+(?:\.[\w-]+)+/g, 'e-mail'], [/(?:\+\d{1,3}[ .]?|\b0)\d(?:[ .-]?\d{2}){3,4}\b/g, 'téléphone'],
  [/\b\d{1,4}(?: ?(?:bis|ter))?,? (?:rue|avenue|boulevard|place|chemin|impasse|all[ée]e|quartier)\s[^,.;\n|*)]{2,50}(?:,\s*\d{4,5}\s+[\p{L} -]{2,30})?/giu, 'adresse'],
  [/\b\d{1,2}(?:er)?\s+(?:janvier|f[ée]vrier|mars|avril|mai|juin|juillet|ao[ûu]t|septembre|octobre|novembre|d[ée]cembre)\s+20\d\d\b|\b\d{1,2}[/.-]\d{1,2}[/.-]20\d\d\b/giu, 'date'],
  [/\b\d[\d \u00a0\u202f.,]*\s?(?:€|euros?\b|f\s?cfa\b|\$|dollars?\b)/giu, 'montant'],
  [/(?:(?:M\.|Mme|Monsieur|Madame)\s+)?(?:\b(?:Jean|Jeanne|Marie|Pierre|Paul|Sophie|Lucas|Julie|John|Jane)\s+)?\b(?:Dupont|Durand|Martin|Lef[eè]vre|Doe)\b/gu, 'nom'], [/\b20\d\d\b/g, 'année'],
];
export function sansFaux(texte, demande, { date = new Date() } = {}) {
  const dit = String(demande).toLowerCase().replace(/[\s\u00a0\u202f]+/g, ' '), jour = [`${String(date.getDate()).padStart(2, '0')}/${String(date.getMonth() + 1).padStart(2, '0')}/${date.getFullYear()}`];
  // Les liens et les cases déjà ouvertes ne sont pas touchés.
  return String(texte).split(/(\[[^\]\n]*\](?:\([^)\n]*\))?|https?:\/\/\S+)/).map((x, i) => (i % 2 ? x : FAUX_DETAILS.reduce((t, [re, nom]) => t.split(/(\[[^\]\n]*\])/).map((y, k) => (k % 2 ? y : y.replace(re, v => (dit.includes(v.toLowerCase().replace(/[\s\u00a0\u202f]+/g, ' ').trim()) || jour.includes(v) ? v : `[${nom}]${/\s$/.test(v) ? ' ' : ''}`)))).join(''), x))).join('');
}
// Le cerveau a oublié le titre : celui de la demande (« rédige un petit rapport sur l'eau » → « Rapport sur l'eau »).
export function titreLibre(texte, demande) {
  if (/^#\s+\S|<title>|<h1/im.test(texte)) return undefined;
  const m = /(?:^|\s)(?:un|une|le|la|mon|ma|notre|du|de la)\s+(?:petite?\s+|nouveau\s+|nouvelle\s+|vraie?\s+)?(\p{L}[^.!?\n]{2,80})/iu.exec(String(demande))?.[1]?.replace(/[\s,]*(?:svp|stp|s[’' ]il (?:te|vous) pla[iî]t|merci).*$/iu, '').trim();
  return m ? m[0].toUpperCase() + m.slice(1) : undefined;
}
