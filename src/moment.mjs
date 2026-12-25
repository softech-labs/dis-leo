// Lire un moment dit en français de tous les jours : « demain à 7h du mat », « le 20 mai », « dans une demi-heure »,
// « ce soir vers 20h », « lundi en huit », « tous les mardis à 14h ». Sert aux rappels (modules/rappels.mjs).
// Rien n'est deviné : sans heure ni moment de la journée, heureDite est faux et Léo demande l'heure.
import { distance } from './comprendre.mjs';

const JOURS = ['dimanche', 'lundi', 'mardi', 'mercredi', 'jeudi', 'vendredi', 'samedi'];
const MOIS = ['janvier', 'fevrier', 'mars', 'avril', 'mai', 'juin', 'juillet', 'aout', 'septembre', 'octobre', 'novembre', 'decembre'];
const NOMBRES = { un: 1, une: 1, deux: 2, trois: 3, quatre: 4, cinq: 5, six: 6, sept: 7, huit: 8, neuf: 9, dix: 10, onze: 11, douze: 12, quinze: 15, vingt: 20, trente: 30, quarante: 40, 'quarante-cinq': 45, cinquante: 50 };
const N = `\\d{1,3}|${Object.keys(NOMBRES).sort((a, b) => b.length - a.length).join('|')}`, nb = x => NOMBRES[x] ?? Number(x);
const J = JOURS.join('|'), M = `${MOIS.join('|')}|janv|fevr|sept|oct|nov|dec`;
const H = `\\d{1,2}|${Object.keys(NOMBRES).filter(x => NOMBRES[x] <= 12).sort((a, b) => b.length - a.length).join('|')}`;

// Sans accents ni majuscules, lettre pour lettre : les positions restent celles de ta phrase.
export const plat = t => [...String(t || '').normalize('NFC')].map(c => { const s = c.normalize('NFD')[0].toLowerCase(); return s.length === c.length ? s : c; }).join('').replace(/[’`´]/g, "'").replace(/ | /g, ' ');

// Les fautes de frappe sur les seuls mots qui comptent ici (« dmeain », « previen », « rapelle »). Les vrais mots voisins ne bougent pas.
const MOTS = ['demain', 'rappelle', 'rappeler', 'rappel', 'previens', 'prevenir', 'minutes', 'heures', 'heure', 'oublie', 'penser', 'avertis', 'alarme', 'chaque', 'lundi', 'mardi', 'mercredi', 'jeudi', 'vendredi', 'samedi', 'dimanche', 'matin', 'midi'];
const VRAIS = new Set(['appel', 'appels', 'appelle', 'appeler', 'appelles', 'rappels', 'rappelles', 'marin', 'satin', 'latin', 'matins', 'mardis', 'lundis', 'jeudis', 'samedis', 'dimanches', 'vendredis', 'mercredis', 'minute', 'oublies', 'oublier', 'oublié', 'oubliee', 'pense', 'penses', 'pensee', 'panser', 'passer', 'verser', 'percer', 'peser', 'danser', 'alarmes', 'chaques', 'claque', 'plaque', 'flaque', 'avertir', 'averti', 'humain', 'domaine', 'demaine', 'germain', 'romain', 'semaine', 'leur', 'leurs', 'beurre', 'heurte', 'heureux', 'meure', 'demie', 'media', 'radi', 'mari', 'maudit', 'patin', 'matine', 'catin', 'gratin', 'malin', 'mutin', 'main', 'maint', 'demande', 'previent', 'alarmer', 'vaque', 'publie', 'outil', 'oubli', 'rappeles', 'rappelez', 'rappele', 'prevenu', 'lundie', 'midis', 'milie', 'mini', 'minis']);
export function redresser(texte) {
  return String(texte || '').normalize('NFC').replace(/\p{L}{4,}/gu, mot => {
    const p = plat(mot); if (MOTS.includes(p) || VRAIS.has(p)) return mot;
    const m = MOTS.find(x => x.length >= 5 && Math.abs(x.length - p.length) <= 1 && distance(p, x) === 1 && (x.length > 5 || p.length === 5));
    return m ? (/^\p{Lu}/u.test(mot) ? m[0].toUpperCase() + m.slice(1) : m) : mot;
  });
}

// Les bouts de phrase qui disent un moment. Chacun est retiré de la phrase une fois lu, pour ne pas être lu deux fois.
const AV = "(?<![a-z0-9'/:-])", AP = '(?![a-z0-9])', PRE = "(?:(?:quand|lorsqu'|qu')?\\s*il (?:est|sera|fera)\\s+)?(?:(?:pile )?(?:a|vers|pour|des|avant|sur les|pour les|vers les|jusqu'a|d'ici|aux alentours de|autour de)\\s+)?";
const re = s => new RegExp(AV + s + AP, 'i');
const R = {
  dansFraction: re("(?:dans|d'ici)\\s+(?:une?\\s+)?(?:petite\\s+)?(demi[- ]?heure|(?:(trois)\\s+)?quarts? d'heure)"),
  dans: re(`(?:dans|d'ici)\\s+(?:environ\\s+|a peu pres\\s+|exactement\\s+)?(${N})\\s*(minutes?|mins?|mn|heures?|h|jours?|semaines?|mois)(?:\\s*(\\d{2})(?!\\d)|\\s+et\\s+(demie?|quart))?`),
  repete: re(`(?:(?:chaque|tous les|toutes les)\\s+(?:jours? ouvres?|jours? ouvrables?|jours?|matins?|soirs?|nuits?|semaines?|apres-midis?|midis?|week-?ends?|(?:${J})s?)(?:(?:\\s*,\\s*|\\s+et\\s+)(?:les\\s+|le\\s+)?(?:${J})s?)*|quotidiennement|en semaine|du lundi au (?:vendredi|samedi|dimanche)|le week-?end)(?:\\s+(?:sauf|excepte)\\s+(?:(?:le|les|et|,)\\s*)*(?:${J})s?(?:\\s*(?:,|et)\\s*(?:le\\s+|les\\s+)?(?:${J})s?)*)?`),
  avance: new RegExp(`${AV}(?:(?:environ|juste)\\s+)?(?:(une?\\s+)?(demi[- ]?heure|quart d'heure)|(${N})\\s*(minutes?|mins?|mn|heures?|h|jours?))\\s+avant${AP}`, 'i'), veille: re('la veille'),
  mensuel: re('(?:(?:chaque|tous les)\\s+(?:mois|ans?|annees?)|toutes les annees)'),
  chiffres: re('(?:pour\\s+|avant\\s+)?(?:le\\s+)?(\\d{1,2})[/.](\\d{1,2})(?:[/.](\\d{4}|\\d{2}))?'),
  date: re(`(?:pour\\s+|avant\\s+|des\\s+)?(?:(?:le|ce)\\s+)?(?:(?:${J})\\s+)?(?:le\\s+)?(\\d{1,2})(?:er)?\\s+(${M})(?:\\s+(20\\d{2}))?`),
  quantieme: new RegExp(`${AV}(?:pour\\s+|avant\\s+)?(?:(?:${J})\\s+)?le\\s+(\\d{1,2})(?:er)?(?:\\s+(?:du mois(?: prochain)?|prochain))?(?=\\s*(?:$|[,.!?;:]|(?:a|vers|pour|avant|au|en|dans|stp|svp|s'il|merci|et)(?![a-z])|\\d{1,2}\\s*h|matin|soir|midi))`, 'i'),
  surlendemain: re('(?:pour\\s+|des\\s+)?(?:apres[- ]demain)'),
  demain: re('(?:pour\\s+|des\\s+|avant\\s+)?demain'),
  huit: re(`(?:pour\\s+)?(?:ce\\s+|le\\s+)?(${J})\\s+en\\s+(huit|quinze)`),
  jour: re(`(?:pour\\s+|avant\\s+|des\\s+)?(?:(ce|le|du|de ce)\\s+)?(${J})(?:\\s+(prochain|qui vient|suivant|d'apres))?`),
  semaine: re('(?:pour\\s+|des\\s+)?(?:la\\s+)?semaine prochaine'),
  aujourdhui: re("(?:pour\\s+|des\\s+)?aujourd'?\\s?hui"),
  heure: re(`${PRE}(${H})\\s*(?:(?:h|:|heures?)\\s*(\\d{2})?)(?:\\s+(et demie?|et quart|moins (?:le )?quart|trente))?(?:\\s+(?:pile|precises?|tapantes?))?(?:\\s+(du matin|du mat|du soir|de l'apres[- ]midi|de la nuit))?(?:\\s+(?:pile|precises?|tapantes?))?`),
  midi: re(`${PRE}(midi|minuit)(?:\\s+(et demie?|et quart|trente|\\d{2}))?(?:\\s+(?:pile|precises?))?`),
  finApres: re("(?:en|pour la|a la)?\\s*fin d'apres[- ]midi"), finJour: re('(?:(?:en|pour la|a la)\\s+)?fin de (?:la )?journee'), finMatin: re('(?:(?:en|a la)\\s+)?fin de matinee'),
  coucher: re("(?:avant (?:de )?(?:me coucher|dormir|d'aller (?:au lit|dormir|me coucher))|au coucher)"), lever: re('(?:au (?:reveil|lever|saut du lit)|a la premiere heure)'),
  apresmidi: re("(?:(?:cet|dans l'|en|l'|le|d'|pour (?:cet|l'))?\\s*apres[- ]midi)"),
  soir: re('(?:(?:pour\\s+)?(?:ce|le|dans la|en)\\s+)?(?:soir|soiree)'), matin: re('(?:(?:pour\\s+)?(?:ce|le|au|dans la|en)\\s+)?(?:petit\\s+)?(?:matin|matinee)'), nuit: re('(?:pour\\s+)?cette nuit'),
};
const HORLOGE = { finMatin: 11, matin: 9, apresmidi: 15, finApres: 17, finJour: 18, soir: 19, coucher: 22, lever: 8 };

// Renvoie { date, passe, heureDite, proposition, jours, mensuel, jourDit, autre, reste } ; reste : ta phrase sans le moment.
export function lireMoment(texte, maintenant = new Date()) {
  const brut = String(texte || '').normalize('NFC'); let p = plat(brut), garde = [...brut]; if (garde.length !== p.length) { garde = p.split(''); }
  const prendre = (r, enlever = true) => { const m = r.exec(p); if (!m || !m[0].trim()) return null; if (enlever) for (let i = m.index; i < m.index + m[0].length; i++) garde[i] = '\u0000'; p = p.slice(0, m.index) + ' '.repeat(m[0].length) + p.slice(m.index + m[0].length); return m; };
  const d = new Date(maintenant); d.setSeconds(0, 0);
  const fin = x => { const reste = garde.join('').replace(/\s*\u0000[\u0000\s]*/g, ' ').replace(/\s+([,.!?])/g, '$1').trim(); return { jours: null, mensuel: false, jourDit: false, passe: false, heureDite: true, ...x, proposition: x.proposition || x.date, reste }; };
  // « une heure avant », « la veille » : le rappel sonne avant le moment dit.
  let avance = 0, veille = !!prendre(R.veille), m = prendre(R.avance); if (m) avance = m[2] ? (/demi/i.test(m[2]) ? 30 : 15) : nb(m[3].toLowerCase()) * (/^h/i.test(m[4]) ? 60 : /^j/i.test(m[4]) ? 1440 : 1);
  // « dans … »
  m = prendre(R.dansFraction); if (m) return fin({ date: new Date(+d + (/demi/.test(m[1]) ? 30 : m[2] ? 45 : 15) * 60e3) });
  let jour = null; // null, 'autre' (un autre jour), 'aujourdhui' ou 'date'
  m = prendre(R.dans);
  if (m) {
    const n = nb(m[1]), u = m[2];
    if (/^h/.test(u)) return fin({ date: new Date(+d + (n * 60 + (m[3] ? +m[3] : /demi/.test(m[4] || '') ? 30 : m[4] ? 15 : 0)) * 60e3) });
    if (/^m(?!ois)/.test(u)) return fin({ date: new Date(+d + n * 60e3) });
    if (/^mois/.test(u)) d.setMonth(d.getMonth() + n); else d.setDate(d.getDate() + n * (/^s/.test(u) ? 7 : 1)); jour = 'autre';
  }
  // Ce qui revient
  let jours = null, mensuel = false, partie = null;
  m = prendre(R.repete);
  if (m) {
    const [oui, sauf = ''] = m[0].split(/sauf|excepte/), dits = t => JOURS.map((x, i) => (t.includes(x) ? i || 7 : 0)).filter(Boolean).sort((a, b) => a - b);
    jours = /du lundi au samedi/.test(oui) ? [1, 2, 3, 4, 5, 6] : /du lundi au dimanche/.test(oui) ? [1, 2, 3, 4, 5, 6, 7] : /en semaine|du lundi|ouvr/.test(oui) ? [1, 2, 3, 4, 5] : /week/.test(oui) ? [6, 7] : dits(oui);
    if (/semaines?$/.test(oui.trim())) { const j = prendre(new RegExp(`${AV}(?:(?:le|les|chaque)\\s+)?(${J})s?${AP}`, 'i')); jours = j ? [JOURS.indexOf(j[1].toLowerCase()) || 7] : [((d.getDay() + 6) % 7) + 1]; }
    if (!jours.length) jours = [1, 2, 3, 4, 5, 6, 7]; jours = jours.filter(j => !dits(sauf).includes(j)); if (!jours.length) jours = null;
    partie = /soir|nuit/.test(oui) ? 'soir' : /apres/.test(oui) ? 'apresmidi' : /midi/.test(oui) ? 'midi' : /matin/.test(oui) ? 'matin' : null;
  } else mensuel = !!prendre(R.mensuel);
  // Le jour
  let annee = false, suivant = false;
  const poser = (j, mois, an) => { d.setDate(1); if (an) { d.setFullYear(an < 100 ? 2000 + an : an); annee = true; } d.setMonth(mois); d.setDate(j); jour = 'date'; };
  // Chaque jour nommé, avec sa place. « Ce soir, rappelle-moi de préparer la réunion de demain » : le jour du rappel est « ce soir ».
  const jourDe = {
    chiffres: m => { if (!(+m[1] >= 1 && +m[1] <= 31 && +m[2] >= 1 && +m[2] <= 12 && (m[0].includes('/') || m[3]))) return null; return () => poser(+m[1], +m[2] - 1, m[3] ? +m[3] : 0); },
    date: m => (+m[1] >= 1 && +m[1] <= 31 ? () => poser(+m[1], MOIS.findIndex(x => x.startsWith(m[2].toLowerCase())), m[3] ? +m[3] : 0) : null),
    quantieme: m => (+m[1] >= 1 && +m[1] <= 31 ? () => { const n = +m[1], mois = d.getMonth() + (n < d.getDate() || /mois prochain/i.test(m[0]) ? 1 : 0); poser(n, mois); jour = 'quantieme'; } : null),
    surlendemain: () => () => { d.setDate(d.getDate() + 2); jour = 'autre'; }, demain: () => () => { d.setDate(d.getDate() + 1); jour = 'autre'; }, aujourdhui: () => () => { jour = 'aujourdhui'; },
    huit: m => () => { d.setDate(d.getDate() + (((JOURS.indexOf(m[1].toLowerCase()) - d.getDay()) + 7) % 7 || 7) + (m[2].toLowerCase() === 'huit' ? 7 : 14)); jour = 'autre'; },
    jour: m => () => {
      const ecart = ((JOURS.indexOf(m[2].toLowerCase()) - d.getDay()) + 7) % 7;
      // « ce jeudi », dit un jeudi : aujourd'hui. « Vendredi prochain », dit la veille : celui de la semaine d'après (la date est sur la carte).
      if (!ecart && /ce/i.test(m[1] || '')) { jour = 'aujourdhui'; suivant = true; } else { d.setDate(d.getDate() + (ecart || 7) + (m[3] && ecart && ecart <= 2 ? 7 : 0)); jour = 'autre'; }
    },
  };
  if (!jours && jour === null) {
    const vus = Object.keys(jourDe).flatMap(k => [...p.matchAll(new RegExp(R[k].source, 'gi'))].map(m => ({ k, m, i: m.index, faire: jourDe[k](m), de: /(?<![a-z])(?:de|d'|du)\s*$/i.test(p.slice(0, m.index)) || /^(?:de|du) /i.test(m[0]) }))).filter(x => x.faire)
      .sort((x, y) => x.i - y.i || y.m[0].length - x.m[0].length);
    const choix = vus.find(x => !x.de) || (/(?<![a-z])(?:ce (?:soir|matin|midi)|cet apres[- ]midi|cette nuit)(?![a-z])/i.test(p) ? null : vus[0]);
    if (choix) { const { i, m } = choix, seul = choix.de ? /(?<![a-z])(?:de\s+|d'|du\s+)$/i.exec(p.slice(0, i))?.[0].length || 0 : 0; for (let k = i - seul; k < i + m[0].length; k++) garde[k] = '\u0000'; p = p.slice(0, i) + ' '.repeat(m[0].length) + p.slice(i + m[0].length); choix.faire(); }
    if (prendre(R.semaine)) { if (jour === null) d.setDate(d.getDate() + 7); else if (d - maintenant < 7 * 864e5 && d.getDay() > new Date(maintenant).getDay()) d.setDate(d.getDate() + 7); jour = 'autre'; }
  }
  // L'heure. Une heure qui fait partie du nom (« le train de 13h40 », « 1h de sport ») reste dans le texte.
  let h = null, mn = 0, heureDite = true, autre = null;
  const duree = q => /(?<![a-z])(?:pendant|durant|en|de|d')\s*$/i.test(p.slice(0, q.index)), suite = q => /^\s*(?:de|d')\s*(?!l'apres|la nuit)/i.test(p.slice(q.index + q[0].length)) && !/^\s*d(?:e\s+me|e\s+[a-z']+(?:er|ir|re|oir)(?![a-z])|'[a-z]+(?:er|ir|re|oir)(?![a-z]))/i.test(p.slice(q.index + q[0].length));
  const heures = [...p.matchAll(new RegExp(R.heure.source, 'gi'))].filter(q => nb(q[1].toLowerCase()) <= 23 && +(q[2] || 0) <= 59 && (/\d/.test(q[1]) || /heures?|h/.test(q[0])));
  const seule = heures.find(q => !duree(q) && (/^(?:.*\s)?(?:a|vers|pour|des|avant)\s/i.test(q[0]) || !suite(q))), nom = !seule && heures.find(q => duree(q) && !/(?<![a-z])(?:pendant|durant|en)\s*$/i.test(p.slice(0, q.index)) && (q[2] || nb(q[1].toLowerCase()) >= 6));
  const q = seule || nom;
  if (q) {
    h = nb(q[1].toLowerCase()); mn = +(q[2] || 0); if (/demi|trente/.test(q[3] || '')) mn = 30; else if (/moins/.test(q[3] || '')) { h = (h + 23) % 24; mn = 45; } else if (/quart/.test(q[3] || '')) mn = 15;
    if (/soir|apres/.test(q[4] || '') && h < 12) h += 12;
    // « à 8h et à 20h » : un rappel par heure ; la deuxième est rendue à part.
    const deux = new RegExp(`^\\s*(?:et|puis|,)\\s*(?:a |vers )?(\\d{1,2})\\s*(?:h|:)\\s*(\\d{2})?${AP}`, 'i').exec(p.slice(q.index + q[0].length)); if (deux && seule) { autre = `${+deux[1]}h${deux[2] || ''}`; const i = q.index + q[0].length; for (let k = i; k < i + deux[0].length; k++) garde[k] = '\u0000'; p = p.slice(0, i) + ' '.repeat(deux[0].length) + p.slice(i + deux[0].length); }
    const vide = ' '.repeat(q[0].length); if (seule) for (let i = q.index; i < q.index + q[0].length; i++) garde[i] = '\u0000'; p = p.slice(0, q.index) + vide + p.slice(q.index + q[0].length);
    if (/matin|mat$/.test(q[4] || '')) partie = 'matin';
  }
  if (h === null && (m = prendre(R.midi))) { h = m[1].toLowerCase() === 'midi' ? 12 : 24; mn = /demi|trente/.test(m[2] || '') ? 30 : /quart/.test(m[2] || '') ? 15 : +(m[2] || 0) || 0; }
  // Le moment de la journée
  let ce = false;
  for (const k of ['finApres', 'finJour', 'finMatin', 'coucher', 'lever', 'nuit', 'apresmidi', 'soir', 'matin']) {
    const x = R[k].exec(p); if (!x || !x[0].trim()) continue;
    // « acheter le pain du soir », « la soirée de Paul » : pas un moment ; il faut « ce soir », « demain soir », « le matin ».
    if (['soir', 'matin', 'apresmidi'].includes(k) && !/^\s*(?:pour\s+)?(?:ce|cet|le|dans|en|au)(?![a-z])/i.test(x[0]) && garde.slice(0, x.index + x[0].length - x[0].trimStart().length).join('').trimEnd().at(-1) !== '\u0000' && garde.slice(x.index + x[0].length).join('').trimStart()[0] !== '\u0000') continue;
    if (/(?<![a-z])(?:du|de|d')\s*$/i.test(p.slice(0, x.index)) && !/^\s*(?:pour\s+)?(?:ce|cet)(?![a-z])/i.test(x[0])) continue;
    if (k === 'soir' && /soiree/.test(x[0]) && !/^\s*(?:dans la|en)/.test(x[0])) continue;
    if (/^\s*(?:de|du)(?![a-z])/i.test(p.slice(x.index + x[0].length)) && !/^\s*de\s+[a-z']+(?:er|ir|re|oir)(?![a-z])/i.test(p.slice(x.index + x[0].length)) && k !== 'nuit') continue;
    prendre(R[k]); partie = k; if (/^\s*(?:pour\s+)?(?:ce|cet|cette)(?![a-z])/i.test(x[0])) ce = true; break;
  }
  if (ce && jour === null) jour = 'aujourdhui';
  if (h !== null) { if (['soir', 'coucher'].includes(partie) && h >= 5 && h < 12) h += 12; else if (['apresmidi', 'finApres'].includes(partie) && h < 8) h += 12; else if (partie === 'nuit' && h < 6 && jour === 'aujourdhui') { d.setDate(d.getDate() + 1); jour = 'autre'; } }
  else if (partie === 'midi') h = 12; else if (partie && HORLOGE[partie]) h = HORLOGE[partie]; else { h = 9; heureDite = false; }
  if (h === 24) d.setHours(24, mn); else d.setHours(h, mn);
  if (jours) { let c = null; for (let k = 0; k <= 8 && !c; k++) { const x = new Date(maintenant); x.setSeconds(0, 0); x.setDate(x.getDate() + k); x.setHours(h % 24, mn); if (x > maintenant && jours.includes(((x.getDay() + 6) % 7) + 1)) c = x; } return fin({ date: c, jours, heureDite, jourDit: true, autre }); }
  if (avance) d.setMinutes(d.getMinutes() - avance); if (veille) d.setDate(d.getDate() - 1);
  let passe = false; const meme = d.toDateString() === new Date(maintenant).toDateString();
  if (d <= maintenant) {
    if (jour === 'date' && !annee && !meme) d.setFullYear(d.getFullYear() + 1); else if (jour === 'quantieme') d.setMonth(d.getMonth() + 1);
    else if (suivant && !heureDite) d.setDate(d.getDate() + 7); else if (jour === null) d.setDate(d.getDate() + 1); else passe = true;
  }
  const proposition = new Date(d), n = new Date(maintenant); if (passe) proposition.setFullYear(n.getFullYear(), n.getMonth(), n.getDate() + 1);
  return fin({ date: d, passe, heureDite, proposition, mensuel, jourDit: jour !== null, autre });
}
