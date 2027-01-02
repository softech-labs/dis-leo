// Des testeurs qui se comportent comme des gens, pas comme des machines : imprévisibles.
//   npm run humains                          300 personnes, nouvelles chaque jour (la graine est la date)
//   npm run humains -- --graine 7            les mêmes personnes, pour comparer avant et après une correction
//   npm run humains -- --vrai --minutes 30   avec le cerveau de ce PC : une partie des messages est improvisée par lui
//   --examen   des phrases que personne n'a utilisées pour corriger Léo
//   --part 0/4 (un morceau, pour aller plus vite)   --but rappel,devis   --montrer 5 (cinq discussions en entier)   --resultat fichier.json   --rates (affiche les ratées)
// Une personne = UNE discussion entière avec le vrai Léo. Elle a un but, une humeur qui bouge, et elle réagit à ce qu'il répond : elle
// coupe, change d'avis, s'énerve, oublie, se trompe, plaisante, revient. On juge ce qu'elle a OBTENU à la fin, pas une phrase reconnue.
// Elle ne connaît ni le code de Léo, ni la liste de ses fonctions, ni ses mots-clés : elle ne lit que ses réponses.
import { readFileSync, writeFileSync, rmSync } from 'node:fs';
import { pathToFileURL } from 'node:url';
import { hasard } from '../foule/personnes.mjs';
import { preparerBac } from '../foule/bac.mjs';
import { BUTS } from './buts.mjs';
import { creerHumain, taper, couper, tirer } from './caractere.mjs';
import { HUMEURS, humeurAuDepart, humeurApres, direHumeur, jugerTon, jugerFond } from './humeurs.mjs';

const lireVoix = f => JSON.parse(readFileSync(new URL(f, import.meta.url), 'utf8')), VOIX = lireVoix('./voix.json');
const net = t => String(t || '').replace(/\s+/g, ' ').trim();
const remplir = (t, f) => t.replace(/\{(\w+)\}/g, (_, k) => f[k] ?? '');
// Ce qu'on voit à l'écran quand Léo n'a pas compris : il propose des choses au hasard, ou se présente.
export const PERDU = /^je veux être sûr de bien t['’]aider|^je n['’]ai pas trouvé de réponse fiable|^je me suis embrouillé|^Je trie tes mails, je fais de la place|Je n’ai pas trouvé où mettre ça/i;

// Une discussion. leo(texte) → la réponse. voir() → ce que Léo a vraiment fait (cartes, papier). improviser(…) → un message inventé par un cerveau, ou null.
export async function mener(but, h, r, { leo, voir, improviser = null, finir = Infinity, ouvrir = VOIX.ouvrir }) {
  let f = but.faits(r); if (but.dire) f = { ...f, travail: but.dire(f, r) }; if (f.client) f.clientDit = `⟦${f.client}⟧`;
  const fil = [], ton = [], dits = [], deja = new Set(), fait = { change: false, coupe: 0, plaisante: false }; let humeur = humeurAuDepart(h, r), dernier = null, pareil = 0, attend = null, sources = 0, animation = false, suivi = false, perduFil = null;
  const manque = async () => { const e = await voir(dernier); return but.obtenu({ ...e, dits, dernier, sources, animation, perdu: PERDU.test(net(dernier?.texte)) }, f); };
  // Elle envoie, lit la réponse, et son humeur bouge avec.
  async function envoyer(brut, genre, { style = true } = {}) {
    const dit = style ? taper(brut, h, r) || brut : brut.replace(/[⟦⟧]/g, ''), avant = net(dernier?.texte), t0 = Date.now(); let rep, erreur = null;
    try { rep = await leo(dit); } catch (e) { erreur = String(e?.message || e).slice(0, 200); }
    const texte = net(rep?.texte); dits.push(rep?.texte || ''); sources += rep?.sources?.length || rep?.dossier?.groupes?.length || 0; animation ||= !!rep?.animation;
    pareil = texte && texte === avant ? pareil + 1 : 0; dernier = rep || { texte: '' };
    fil.push({ moi: dit, genre, humeur, leo: texte.slice(0, 400), ms: Date.now() - t0 });
    const j = jugerTon({ humeur, genre, texte, avant, rep, perdu: PERDU.test(texte) }); if (j) ton.push({ ...j, humeur, moi: dit, leo: texte.slice(0, 200) });
    if (erreur || !texte) throw Object.assign(new Error(erreur || 'réponse vide'), { cote: erreur ? 'plante' : 'réponse vide' });
    humeur = humeurApres(humeur, h, r, { perdu: PERDU.test(texte), pareil });
  }
  const fin = (ok, raison, detail) => ({ ok, ...(raison ? { raison } : {}), ...(detail ? { detail } : {}), tours: fil.length, fil, ton, humeur, f, ...(but.profond && ok ? { fond: jugerFond(dits, sources) } : {}) });
  try {
    // 1. Elle arrive. Parfois elle dit bonjour et rien d'autre, parfois elle raconte sa vie avant, parfois elle appuie trop tôt sur Entrée.
    let premier = remplir(tirer(r, ouvrir[but.ouvrir]), { ...f, ...(f.clientDit ? { client: f.clientDit } : {}) });
    const vie = direHumeur(humeur, r); if (vie && r() < .55) premier = r() < .7 ? `${vie} ${premier}` : `${premier} ${vie}`;
    if (improviser && r() < .5) premier = await improviser({ but, f, h, humeur, fil, brut: premier }) || premier;
    if (r() < .12) await envoyer(tirer(r, ['bonjour', 'salut', 'cc', 'allo', 'bonsoir léo', 'tu es là ?']), 'bonjour');
    const morceaux = r() < .14 ? couper(premier, r) : [premier];
    for (const [i, x] of morceaux.entries()) await envoyer(x, i < morceaux.length - 1 ? 'morceau' : 'demande');
    // 2. Elle réagit, tant qu'elle a de la patience.
    for (let tour = 0; tour < h.patience && Date.now() < finir; tour++) {
      const etat = await manque(), texte = net(dernier?.texte), questionne = /\?|dis-moi|écris-les|écris-moi|il (?:me |te )?(?:manque|reste)/i.test(texte) || !!dernier?.formulaire;
      // Elle a ce qu'elle voulait : elle change d'avis, creuse, ou s'en va.
      if (etat === true) {
        if (but.change && !fait.change && r() < .5) { const c = but.change(r, f); if (c) { fait.change = true; f = { ...f, ...c.f }; if (but.dire) f.travail = but.dire(f, r); if (f.client) f.clientDit = `⟦${f.client}⟧`; await envoyer(c.dit, 'change d’avis'); if (await manque() !== true && r() < .6) await envoyer(tirer(r, VOIX.reagir.enerve), 'enerve'); continue; } }
        if (but.profond && but.ensuite && !suivi) { suivi = true; await envoyer(but.ensuite(f, r), 'creuse'); continue; }
        if (r() < .5) await envoyer(tirer(r, VOIX.reagir.merci), 'merci');
        return await manque() === true || but.id === 'info' || !['facture', 'devis', 'resiliation', 'rappel'].includes(but.id) ? fin(true) : fin(false, 'abîme ce qui était fait', String(await manque()));
      }
      if (pareil >= 2) return fin(false, 'tourne en rond', `trois fois la même réponse ; ${etat}`);
      // Elle avait coupé : elle revient à son sujet, à sa façon.
      if (attend) { attend = null; perduFil = fil.length; await envoyer(tirer(r, VOIX.reagir.revient), 'revient'); continue; }
      const x = r();
      if (x < .13 && fait.coupe < 2 && fil.length > 1) { fait.coupe++; attend = true; await envoyer(tirer(r, VOIX.reagir.coupe), 'coupe'); continue; }
      if (x < .18 && h.farceur > .5 && !fait.plaisante) { fait.plaisante = true; await envoyer(tirer(r, VOIX.reagir.plaisante), 'plaisante'); continue; }
      if (but.ensuite && !but.profond && !f.redemande) { f = { ...f, redemande: true }; if (r() < .5) await envoyer(tirer(r, VOIX.reagir.coupe), 'coupe'); await envoyer(but.ensuite(f, r), 'redemande'); continue; }
      // Léo a posé une question : elle répond, avec ce qu'elle sait. Une chose à la fois, sauf quand elle est bavarde.
      const su = questionne ? but.sait.filter(([re, , cle]) => re.test(texte) && !deja.has(cle)) : [];
      if (su.length) {
        if (r() < .1) { await envoyer(tirer(r, VOIX.reagir['sait-pas']), 'sait pas'); continue; }
        const choix = h.bavard > .7 ? su.slice(0, 2) : [su[0]]; for (const [, , cle] of choix) deja.add(cle);
        await envoyer(choix.map(([, dire]) => dire(f, r)).join(tirer(r, [', ', ' et ', '. '])), 'répond'); continue;
      }
      // Un bouton qui ressemble à ce qu'elle veut : elle appuie dessus, ou elle dit « oui » à sa façon.
      const bouton = dernier?.choix?.find(c => dernier.doute || dernier.relance === c); if (bouton && PERDU.test(texte) === false && r() < .6) { await envoyer(r() < .5 ? bouton : tirer(r, VOIX.reagir.oui), 'dit oui', { style: false }); continue; }
      if (improviser && r() < .4) { const t = await improviser({ but, f, h, humeur, fil }); if (t) { await envoyer(t, 'improvise', { style: false }); continue; } }
      // Pas compris, ou pas ce qu'elle voulait : elle redit autrement, s'énerve, demande ce que ça veut dire, ou réclame.
      const y = r();
      if (y < .2 + h.nerveux * .15) { await envoyer(tirer(r, h.nerveux > .4 ? VOIX.reagir.enerve : VOIX.reagir.non), h.nerveux > .4 ? 'enerve' : 'non'); }
      else if (y < .45) await envoyer(tirer(r, VOIX.reagir.hein), 'hein');
      else if (y < .52) await envoyer(tirer(r, VOIX.reagir.resultat), 'réclame');
      else if (but.sait.some(([, , c]) => !deja.has(c)) && y < .7) { const [, dire, cle] = tirer(r, but.sait.filter(([, , c]) => !deja.has(c))); deja.add(cle); await envoyer(dire(f, r), 'précise'); }
      else await envoyer(remplir(tirer(r, ouvrir[but.ouvrir]), { ...f, ...(f.clientDit ? { client: f.clientDit } : {}) }), 'redit');
    }
    const etat = await manque(); if (etat === true) return fin(true);
    const dit = fil.map(x => x.genre);
    return fin(false, fait.change && dit.indexOf('change d’avis') > dit.lastIndexOf('coupe') ? 'ne suit pas un changement d’avis' : perduFil !== null && PERDU.test(fil[perduFil]?.leo || '') ? 'perd le fil' : fil.filter(x => PERDU.test(x.leo)).length > fil.length / 2 ? 'pas compris' : 'but pas atteint', String(etat));
  } catch (e) { return fin(false, e.cote || 'plante', e.cote ? undefined : String(e.message).slice(0, 200)); }
}

// Un cerveau joue la personne : il ne connaît que son caractère, son but et les derniers messages. Les détails du but doivent rester vrais.
export function improvisateur(remplirCases, D) {
  return async ({ but, f, h, humeur, fil, brut }) => {
    const details = brut || Object.values(f).filter(v => typeof v === 'string').join(', ');
    const cles = [...details.matchAll(/⟦([^⟧]*)⟧/g)].map(m => m[1]);
    const x = await remplirCases(`Tu joues ${h.prenom}, ${h.age} ans, ${h.metier}, ${h.ville} (${h.pays}). Humeur : ${HUMEURS[humeur].nom}. ${h.age > 60 ? 'Tu connais mal les ordinateurs. ' : ''}Tu écris vite, comme dans un vrai chat : mots simples, fautes possibles, jamais comme une notice.
Tu écris à un assistant sur ton ordinateur. Ce que tu veux : ${but.veut}. Tes détails, à garder exactement si tu les dis : ${details.replace(/[⟦⟧]/g, '')}
${fil.length ? `La discussion :\n${fil.slice(-3).map(y => `Toi : ${y.moi}\nAssistant : ${y.leo.slice(0, 250)}`).join('\n')}\n\nÉcris ton prochain message, en réaction à sa dernière réponse.` : 'Écris ton premier message.'} Une ou deux phrases. Le champ « message » contient seulement ce que tu tapes.`, { message: D.TEXTE }, { max: 120, delaiMs: 60_000 }).catch(() => null);
    const t = net(x?.message).replace(/^["«\s]+|["»\s]+$/g, ''); if (t.length < 3 || t.length > 320 || /assistant|en tant qu|voici (?:mon|le) message|[{}[\]]/i.test(t)) return null;
    // Un chiffre qu'elle n'a jamais eu : le cerveau a inventé, et on accuserait Léo à tort. À l'ouverture, il ne doit rien avoir perdu non plus.
    if ((t.match(/\d+/g) || []).some(n => !details.includes(n)) || (brut && cles.some(c => !t.includes(c)))) return null; return t;
  };
}

export async function lancerHumains({ personnes = 300, graine = grainesDuJour(), vrai = false, buts = null, minutes = 0, part = null, examen = false, surPas = () => {} } = {}) {
  const bac = await preparerBac({ vrai }), G = await bac.garder(), r0 = hasard(Number(graine)), finir = minutes ? Date.now() + minutes * 60e3 : Infinity;
  const D = await import('../../src/discussion.mjs'), S = await import('../../src/store.mjs'), A = await import('../../src/artefacts.mjs'), C = vrai ? await import('../../src/cerveau-direct.mjs') : null;
  const ouvrir = examen ? lireVoix('./voix-examen.json').ouvrir : VOIX.ouvrir;
  const liste = BUTS.filter(b => ouvrir[b.ouvrir]).filter(b => buts ? buts.includes(b.id) : vrai || !b.besoin), improviser = C ? improvisateur(C.remplir, C) : null, resultats = [], [i0, sur] = String(part || '0/1').split('/').map(Number); let ordre = [];
  for (let n = 0; n < personnes && Date.now() < finir; n++) {
    if (!ordre.length) ordre = liste.map(b => [b, r0()]).sort((a, b) => a[1] - b[1]).map(x => x[0]);
    const but = ordre.pop(), r = hasard(Math.floor(r0() * 2 ** 31)); if (n % sur !== i0) continue; // chacun son tirage : corriger Léo ne change pas les personnes suivantes
    const h = creerHumain(r);
    bac.vider(); let nouvelle = true, artefact = null, agi = false; const t0 = Date.now();
    const leo = async t => { const x = await Promise.race([D.repondre(t, { nouvelle }), new Promise((_, ko) => setTimeout(() => ko(new Error('trop long')), vrai ? 400_000 : 60_000).unref())]); nouvelle = false; if (x?.artefact?.id) artefact = x.artefact.id; if (S.cartes().some(c => c.statut !== 'attente')) agi = true; return x; };
    const voir = async () => { let papier = null, titre = ''; if (artefact) try { const a = A.lire(artefact); papier = a.versions.at(-1).contenu; titre = a.titre || ''; } catch { /* effacé */ } return { cartes: S.cartes(), papier, titre }; };
    let v = await mener(but, h, r, { leo, voir, improviser, finir, ouvrir }); if (agi) v = { ...v, ok: false, raison: 'agit sans ton oui' };
    const { fil, f, ...reste } = v;
    resultats.push({ fonction: but.fonction, but: but.id, phrase: fil.find(x => x.genre !== 'bonjour')?.moi || '', personne: { age: h.age, pays: h.pays, metier: h.metier, aisance: h.aisance, style: 'humain' }, ...reste, duree: Date.now() - t0, reponse: fil.at(-1)?.leo.split(bac.base).join('<essai>').slice(0, 260), fil: fil.map(x => ({ ...x, leo: x.leo.split(bac.base).join('<essai>') })) });
    surPas(resultats.length, resultats.at(-1));
  }
  rmSync(bac.base, { recursive: true, force: true });
  return { quand: new Date().toISOString(), graine, vrai, examen, personnes: resultats.length, questions: resultats.length, gardes: { programmesBloques: G.programmes, courriel: G.courriel }, resultats };
}
// Des personnes nouvelles chaque jour, et la même foule si on relance le même jour.
export function grainesDuJour(d = new Date()) { return d.getFullYear() * 10_000 + (d.getMonth() + 1) * 100 + d.getDate(); }
export const discussion = x => x.fil.map(y => `   ${y.genre.padEnd(14)} ${HUMEURS[y.humeur]?.nom.padEnd(9) || ''} ${y.moi}\n        Léo : ${y.leo.slice(0, 220)}`).join('\n');
export function resumeHumains(b) {
  const pct = (a, n) => n ? `${Math.round(a / n * 100)} %` : '-', L = [`${b.personnes} discussions, graine ${b.graine}${b.vrai ? ', avec un vrai cerveau' : ', sans cerveau'}.`, `But atteint : ${pct(b.resultats.filter(x => x.ok).length, b.resultats.length)} (${b.resultats.filter(x => x.ok).length} sur ${b.resultats.length}).`, ''];
  const par = (cle, l = b.resultats) => { const g = {}; for (const x of l) (g[cle(x)] ||= []).push(x); return Object.entries(g); };
  for (const [id, l] of par(x => x.but).sort((a, z) => a[1].filter(x => x.ok).length / a[1].length - z[1].filter(x => x.ok).length / z[1].length)) L.push(`${id.padEnd(14)} ${pct(l.filter(x => x.ok).length, l.length).padStart(5)}  sur ${String(l.length).padStart(3)}   ${par(x => x.raison, l.filter(x => !x.ok)).sort((a, z) => z[1].length - a[1].length).slice(0, 3).map(([k, v]) => `${k} (${v.length})`).join(', ')}`);
  const tons = b.resultats.flatMap(x => x.ton || []); L.push('', `Ton juste : ${pct(tons.filter(t => t.ok).length, tons.length)} (${tons.length} moments).`); for (const [k, l] of par(t => t.quoi, tons.filter(t => !t.ok)).sort((a, z) => z[1].length - a[1].length).slice(0, 5)) L.push(`  ${l.length} fois : ${k}. « ${net(l[0].moi).slice(0, 80)} » → « ${net(l[0].leo).slice(0, 110)} »`);
  const fonds = b.resultats.map(x => x.fond).filter(Boolean); if (fonds.length) L.push(`Réponse assez profonde : ${pct(fonds.filter(x => x.ok).length, fonds.length)} (${fonds.length} questions).`);
  return L.join('\n');
}

if (import.meta.url === pathToFileURL(process.argv[1] || '').href) {
  if (process.argv[2] === 'lire') { const l = process.argv.slice(3).map(f => JSON.parse(readFileSync(f, 'utf8'))); console.log(resumeHumains({ ...l[0], personnes: l.reduce((s, b) => s + b.resultats.length, 0), resultats: l.flatMap(b => b.resultats) })); process.exit(0); }
  const a = process.argv.slice(2), opt = n => { const i = a.indexOf('--' + n); return i < 0 ? undefined : a[i + 1]; }, oui = n => a.includes('--' + n), vrai = oui('vrai'), faits = []; let montrer = Number(opt('montrer') || 0);
  const b = await lancerHumains({ personnes: Number(opt('personnes') || 300), graine: Number(opt('graine') || grainesDuJour()), vrai, buts: opt('but')?.split(','), part: opt('part'), examen: oui('examen'), minutes: Number(opt('minutes') || 0), surPas: (n, x) => {
    faits.push(x); if (vrai && opt('resultat')) writeFileSync(opt('resultat'), JSON.stringify({ partiel: true, vrai, graine: opt('graine'), personnes: n, questions: n, resultats: faits })); // une machine qui s'arrête ne perd pas tout
    if (montrer-- > 0 || vrai || (oui('rates') && !x.ok)) console.log(`${n}. [${x.but}] ${x.ok ? 'OBTENU' : `RATÉ (${x.raison}${x.detail ? ` : ${x.detail}` : ''})`} · ${x.personne.age} ans, ${x.personne.metier}, ${x.personne.pays}\n${discussion(x)}`); } });
  if (opt('resultat')) writeFileSync(opt('resultat'), JSON.stringify(b, null, 1)); console.log(resumeHumains(b)); process.exit(0);
}
