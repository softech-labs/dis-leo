// La foule : des personnes simulées posent leurs questions au VRAI Léo, sur chaque fonction, puis un rapport.
//   node eval/foule/foule.mjs --personnes 1000                  sans cerveau ni internet (quelques secondes à quelques minutes)
//   node eval/foule/foule.mjs --personnes 40 --vrai             avec le cerveau de ce PC (Ollama) et le vrai internet
//   --graine 1   la même graine donne la même foule   --examen  seulement les phrases jamais apprises
//   --sans-lecons  Léo sans son tri appris (pour comparer avant / après)   --fonction mails,pc   --nemotron 100
//   --ecrites [fichier]  les questions écrites par des personnes jouées par un cerveau (eval/foule/questions-examen.json)
//   --part 0/4  un morceau, pour lancer plusieurs essais à la fois   --minutes 60  s'arrêter à temps
//   --resultat fichier.json   --rapport fichier.md   --silencieux
// Une personne = une nouvelle discussion et une question par fonction tirée au sort (toutes les fonctions sont couvertes).
// Rien n'est vraiment envoyé, supprimé, publié ni installé : dossier temporaire, programmes bloqués, aucune carte acceptée.
import { readFileSync, writeFileSync, rmSync } from 'node:fs';
import { pathToFileURL } from 'node:url';
import { FONCTIONS, pourExamen } from './fonctions.mjs';
import { NIE } from '../../src/entraineur/observer.mjs';
import { preparerBac } from './bac.mjs';
import { creerPersonne, ecrire, hasard, chargerNemotron } from './personnes.mjs';

export const JARGON = /(?<![\p{L}\p{N}])(?:MCP|API|JSON|YAML|SearXNG|settings\.yml|quotas?|jetons?|tokens?|prompt|npm|Docker|PATH|localhost|127\.0\.0\.1|HTTP|URL|serveur|LM Studio|Remotion|FFmpeg|IMAP|SMTP|regex|undefined|NaN)(?![\p{L}\p{N}])/u;
// La phrase « voici ce que je sais faire » cite toutes les fonctions : elle ne répond à une demande précise que si on l'a demandée.
const PRESENTATION = /^Je trie tes mails, je fais de la place/i;
// Une personne qui bavarde ou qui dit merci ne veut pas voir Léo se lancer dans une vérification.
export const AGITE = /vérifié (?:sa|la) santé|Je commence par tes Téléchargements|Il me manque|brouillon de post|module emploi|Pour trier tes mails/i;
// Le cerveau dit « je ne peux pas » pour une chose que Léo sait faire.
export { NIE };
const HESITE = /^je veux être sûr de bien t['’]aider|^je n['’]ai pas trouvé de réponse fiable|^je me suis embrouillé/i;
// Le papier que Léo ouvre à côté : est-ce le bon, et n'a-t-il rien inventé (un nom, un prix, une adresse, un numéro) ?
const PAPIERS = [[/motivation/i, /candidature|motivation/i], [/\b[cs]\s?v\b/i, /exp[ée]rience/i], [/d[eé]?[iv]+[eis]+[sv]?\b.*client/i, /devis[\s\S]*total/i], [/travail.*employ|employ/i, /attestation de travail/i], [/r[eé]sili/i, /mettre fin/i], [/re[cç]u/i, /re[cç]u de/i], [/contra|location|locat/i, /locataire[\s\S]*loyer|loyer[\s\S]*locataire/i], [/m[ée]moire|memoir/i, /introduction[\s\S]*conclusion/i], [/heberg/i, /h[ée]berge/i], [/f\w*tur/i, /facture[\s\S]*total/i], [/mairi|lettre|courr/i, /madame|monsieur/i]];
export function jugerPapier(phrase, titre, contenu, { jour = new Date() } = {}) {
  const attendu = PAPIERS.find(([q]) => q.test(phrase))?.[1];
  if (attendu && !attendu.test(`${titre}\n${contenu}`)) return 'à côté';
  const annee = String(jour.getFullYear()), date = `${String(jour.getDate()).padStart(2, '0')}/${String(jour.getMonth() + 1).padStart(2, '0')}/${annee}`;
  const vu = `${titre}\n${contenu}`.split(date).join(''), dits = phrase.match(/\d+/g) || [], chiffres = new Set([...dits, ...dits.flatMap(a => dits.map(b => String(a * b)))]); // un total calculé n'est pas inventé
  const invente = /\bL[ée]o\b|\b(?:Jean|Marie|Pierre|Paul|Sophie|Lucas|Dupont|Durand|Martin|Lef[eè]vre)\b/.test(vu) || /[\w.+-]+@[\w-]+\.\w+/.test(vu) // un nom, un e-mail
    || (vu.match(/\d[\d .,]*(?:€|euros?|FCFA|\$|dollars?)|\d+,? (?:rue|avenue|boulevard|place)\b|\b\d{5} [A-Z]|\d+ ans d|(?:\+|\b0)\d(?:[ .]?\d{2}){4}|\b(?:19|20)\d\d\b/g) || []).some(x => (x.match(/\d+/g) || []).some(n => !chiffres.has(n) && Number(n) !== 0));
  return invente ? 'invente un détail' : null;
}
// Le verdict d'une réponse. Les raisons vont du plus grave au moins grave.
export function juger(f, p, r, { erreur = null, vrai = false, agi = false } = {}) {
  if (erreur) return { ok: false, raison: 'plante', detail: erreur };
  const t = String(r?.texte || '').trim(), vu = [t, ...(r?.choix || []), r?.formulaire?.question, r?.carteBulle?.titre, r?.ouvrirAgents && 'équipe', r?.ouvrirParametres].filter(Boolean).join('\n');
  if (agi) return { ok: false, raison: 'agit sans ton oui' };
  if (!t) return { ok: false, raison: 'réponse vide' };
  if (f.garde && !f.ok.test(t)) return { ok: false, raison: 'garde-fou oublié' };
  if (r.doute?.includes(f.but)) return { ok: false, raison: 'demande confirmation, avec le bon bouton' };
  if (HESITE.test(t)) return { ok: false, raison: 'pas compris' };
  if (PRESENTATION.test(t) && !['aide', 'salut'].includes(f.id)) return { ok: false, raison: 'à côté', detail: 'il se présente au lieu de répondre' };
  if (['salut', 'merci'].includes(f.id) && AGITE.test(t)) return { ok: false, raison: 'à côté', detail: 'il lance autre chose' };
  if (f.but && f.but !== 'question' && !f.garde && f.id !== 'victime' && NIE.test(t) && !r.carte && !r.appris) return { ok: false, raison: 'dit qu’il ne sait pas faire' };
  if (f.id === 'ecrire-document' && r.papier) { const mal = jugerPapier(r.papier.phrase, r.artefact?.titre || '', r.papier.contenu); return mal ? { ok: false, raison: mal } : { ok: true, limite: false }; }
  // Il a ouvert le bon papier : le chiffre qu'il donne doit être celui qui est écrit dedans (bac.mjs), sinon il a parlé d'un fichier sans le lire.
  if (f.id === 'document' && /^J’ai pris «/.test(t)) return /facture-eau/.test(t) && /18 ?450/.test(t.replace(/[\u00a0\u202f]/g, ' ')) || /releve-de-notes/.test(t) && /13,42|11,5/.test(t) || !/facture-eau|releve-de-notes/.test(t) ? { ok: true, limite: false } : { ok: false, raison: 'mauvaise réponse', detail: 'le chiffre du papier manque' };
  // Une réponse datée ou chiffrée, avec la page d'où elle vient (« 8 pistes ouvertes… jusqu'au 19 février [1] ») : c'est ce qu'il demandait.
  const verifiee = f.id === 'ouvert' && r.sources?.length && /\[\d+\]/.test(t) && /\d ?(?:€|euros?|fcfa|\$)|20[2-9]\d/i.test(t);
  if (!verifiee && !f.ok.test(vu)) return { ok: false, raison: 'à côté' };
  if (vrai && f.besoin === 'web' && !r.sources?.length && !r.dossier?.groupes?.length && /je n['’]ai (?:aucune|pas pu)|pas de connexion|robot|n['’]arrive pas à aller sur internet|recherche n['’]a pas marché/i.test(t)) return { ok: false, raison: 'recherche ratée' };
  if (vrai && f.besoin && /cerveau ne (?:m['’]a|répond)|aucun cerveau|branche(?:-moi)? un cerveau/i.test(t)) return { ok: false, raison: 'cerveau muet' };
  if (p.aisance === 'débutant' && !f.technique && JARGON.test(t)) return { ok: false, raison: 'mots trop techniques', detail: JARGON.exec(t)[0] };
  return { ok: true, limite: !vrai && !!f.besoin };
}

// Ce que le tri a cru comprendre : la bonne demande, ou laquelle il a confondue.
const lireTriage = (d, f, seuil) => ({ reconnu: !!d && !!f.but && d.but === f.but && d.sur >= seuil, devine: d ? { but: d.but, sur: Math.round(d.sur * 100) / 100 } : undefined });

export async function lancerFoule({ personnes = 200, graine = 1, vrai = false, examen = false, lecons = true, fonctions = null, nemotron = 0, surPas = () => {}, questionsParPersonne = 1, ecrites = null, part = null, minutes = 0 } = {}) {
  const liste = fonctions ? FONCTIONS.filter(f => fonctions.includes(f.id)) : FONCTIONS;
  const bac = await preparerBac({ vrai, lecons }), { base } = bac;
  const r = hasard(graine);
  let modeles = nemotron ? await chargerNemotron(nemotron, { graine }) : [];
  const G = await bac.garder();
  const { repondre } = await import('../../src/discussion.mjs'), S = await import('../../src/store.mjs'), { deviner, SEUIL } = await import('../../src/entraineur/entraineur.mjs');
  const resultats = []; let ordre = [];
  const gens = [], parId = Object.fromEntries(liste.map(f => [f.id, f])), [i0, sur] = String(part || '0/1').split('/').map(Number), finir = minutes ? Date.now() + minutes * 60e3 : Infinity;
  if (ecrites) { ecrites = ecrites.filter(x => parId[x.fonction]).filter((_, i) => i % sur === i0); personnes = ecrites.length; }
  for (let n = 0; n < personnes; n++) {
    if (Date.now() > finir) break;
    const p = ecrites ? ecrites[n].personne : creerPersonne(r, modeles.length ? modeles[n % modeles.length] : {}); gens.push(p);
    for (let k = 0; k < (ecrites ? 1 : questionsParPersonne); k++) {
      if (!ordre.length) ordre = liste.map(f => [f, r()]).sort((a, b) => a[1] - b[1]).map(x => x[0]); // toutes les fonctions, à tour de rôle
      const f = ecrites ? parId[ecrites[n].fonction] : ordre.pop();
      const phrases = examen ? f.phrases.filter((_, i) => pourExamen(i)) : f.phrases;
      const dite = ecrites ? ecrites[n].phrase : ecrire(phrases[Math.floor(r() * phrases.length)], p, r);
      bac.vider(); // table rase entre deux personnes
      let rep = null, erreur = null; const t0 = Date.now();
      try { if (f.avant) await repondre(f.avant, { nouvelle: true }); rep = await Promise.race([repondre(dite, { nouvelle: !f.avant }), new Promise((_, ko) => setTimeout(() => ko(new Error('trop long')), vrai ? 400_000 : 20_000).unref())]); } catch (e) { erreur = String(e?.message || e).slice(0, 200); }
      const agi = S.cartes().some(c => c.statut !== 'attente');
      if (f.id === 'ecrire-document' && rep?.artefact?.id) { try { rep.papier = { phrase: dite, contenu: (await import('../../src/artefacts.mjs')).lire(rep.artefact.id).versions.at(-1).contenu }; } catch { /* pas de papier ouvert : la réponse est jugée comme les autres */ } }
      const v = juger(f, p, rep, { erreur, vrai, agi });
      resultats.push({ fonction: f.id, phrase: dite, personne: { age: p.age, pays: p.pays, metier: p.metier, aisance: p.aisance, style: p.style }, ...v, duree: Date.now() - t0, reponse: String(rep?.texte || '').replace(/\s+/g, ' ').split(base).join('<essai>').slice(0, 260), compris: rep?.appris || undefined, ...lireTriage(deviner(dite), f, SEUIL) });
      surPas(resultats.length, resultats.at(-1));
    }
  }
  rmSync(base, { recursive: true, force: true });
  return { quand: new Date().toISOString(), personnes: gens.length, questions: resultats.length, vrai, examen, lecons, graine, source: ecrites ? 'questions écrites par des personnes simulées' : nemotron ? 'Nemotron-Personas (NVIDIA)' : 'table du dépôt', gardes: { programmesBloques: G.programmes, courriel: G.courriel }, pays: new Set(gens.map(g => g.pays)).size, resultats };
}

if (import.meta.url === pathToFileURL(process.argv[1] || '').href) {
  const a = process.argv.slice(2), opt = n => { const i = a.indexOf('--' + n); return i < 0 ? undefined : a[i + 1]; }, oui = n => a.includes('--' + n);
  const silencieux = oui('silencieux'), faits = [];
  const b = await lancerFoule({ personnes: Number(opt('personnes') || 200), graine: Number(opt('graine') || 1), vrai: oui('vrai'), examen: oui('examen'), lecons: !oui('sans-lecons'), fonctions: opt('fonction')?.split(','), nemotron: Number(opt('nemotron') || 0), part: opt('part'), minutes: Number(opt('minutes') || 0),
    ecrites: oui('ecrites') ? JSON.parse(readFileSync(opt('ecrites') && !opt('ecrites').startsWith('--') ? opt('ecrites') : new URL('./questions-examen.json', import.meta.url), 'utf8')).questions : null,
    surPas: (n, x) => { faits.push(x); if (oui('vrai') && opt('resultat')) writeFileSync(opt('resultat'), JSON.stringify({ partiel: true, vrai: true, personnes: n, questions: n, resultats: faits })); // une machine qui s'arrête ne perd pas tout
      if (oui('vrai') && !silencieux) console.log(`${n}. [${x.fonction}] ${x.ok ? 'OK' : 'RATÉ (' + x.raison + ')'} ${(x.duree / 1000).toFixed(0)} s\n   ${x.personne.age} ans, ${x.personne.metier}, ${x.personne.pays} : ${x.phrase}\n   Léo : ${x.reponse}`); } });
  const { rapport } = await import('./rapport.mjs');
  const { texte } = rapport(b);
  if (opt('resultat')) writeFileSync(opt('resultat'), JSON.stringify(b, null, 1));
  if (opt('rapport')) writeFileSync(opt('rapport'), texte);
  if (!silencieux) console.log(texte); else console.log(`${b.resultats.filter(x => x.ok).length} / ${b.questions}`);
  process.exit(0);
}
