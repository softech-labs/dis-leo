// Plus de faits, et des faits simples, pour raconter COMMENT ça marche : cause → étapes → effet.
// Léo lit l'article de Vikidia (l'encyclopédie des 8-13 ans), puis celui de Wikipédia s'il manque des étapes. Il en garde des phrases
// exactes, courtes, une idée chacune, qui se comprennent seules. « Il » en tête de phrase devient le sujet, entre crochets : « [Le virus] ne peut pas… »
// (l'usage pour dire qu'un mot d'une citation a été remplacé). Leurs textes sont en CC BY-SA : la page est toujours citée à l'écran.
// - enrichir({ question, sujet, faits, prive }) : les faits de la réponse + ceux des encyclopédies, rangés en histoire. prive : aucun appel réseau.
//   Chaque fait ajouté est au format de faitsDe (scenario.mjs), avec rang (sa place), etape (celle du gabarit, s'il y en a une), role
//   ('retenir' : la dernière scène) et reserve (une autre phrase pour la même étape : elle sert à « Une autre version »).
import { analyser, pronomPerdu } from './metteur.mjs';
import { trouver, lisse, forme, rares, dure } from './lexique.mjs';
import { gabaritDe, soutient, clesDe, etranger } from './gabarits.mjs';
import { phrases, propre, semblable, majuscule, questionPropre, PAS_UN_FAIT } from './scenario.mjs';
import { masquer } from '../memoire.mjs';
import { phraseSimple, PROGRAMMES } from './phrases-simples.mjs';
import { sujetPrive } from '../sens.mjs';
import { qualite } from '../reseau.mjs';
import { signalEnCours, estArret, verifierArret } from '../flux.mjs';

export const SITES = [{ site: 'fr.vikidia.org', nom: 'Vikidia' }, { site: 'fr.wikipedia.org', nom: 'Wikipédia' }];
export const HISTOIRE_MAX = 8, PHRASE_MAX = 165, DELAI_PAGE_MS = 6000, DELAI_TOTAL_MS = 14_000, TAILLE_MAX = 1_500_000, TEXTE_LU_MAX = 60_000;

// ---------- Lire une encyclopédie ----------
async function lireJson(url, finAu) {
  const reste = Math.min(DELAI_PAGE_MS, finAu - Date.now()); if (reste < 300) return null;
  const signaux = [AbortSignal.timeout(reste), signalEnCours()].filter(Boolean);
  const r = await fetch(url, { headers: { 'User-Agent': 'DisLeo (https://github.com/softech-labs/dis-leo)', Accept: 'application/json' }, redirect: 'error', signal: AbortSignal.any(signaux) });
  if (!r.ok) { try { await r.body?.cancel(); } catch { /* déjà fermé */ } return null; }
  let texte = '', taille = 0; const d = new TextDecoder();
  for await (const c of r.body || []) { taille += c.length; if (taille > TAILLE_MAX) return null; texte += d.decode(c, { stream: true }); }
  return JSON.parse(texte + d.decode());
}
const api = (site, p) => `https://${site}/w/api.php?${new URLSearchParams({ action: 'query', format: 'json', formatversion: '2', ...p })}`;
const adresse = (site, titre) => `https://${site}/wiki/${encodeURIComponent(titre.replace(/ /g, '_')).replace(/%2C/g, ',').replace(/%3A/g, ':').replace(/'/g, '%27')}`;
// Un wiki sans l'extension « extraits » : on demande la page mise en forme, et on ne garde que ses titres et ses paragraphes.
// Tout se cherche avec indexOf : une page mal fermée ou énorme se lit en quelques millisecondes.
const PAGE_MAX = 600_000, sansBalises = t => t.split('<').map((x, i) => (i ? x.slice(x.indexOf('>') + 1) : x)).join('');
export function enTexte(html) {
  let h = String(html).slice(0, PAGE_MAX);
  for (const b of ['style', 'script', 'table', 'sup']) { const bas = h.toLowerCase(), out = []; let i = 0; for (;;) { const d = bas.indexOf(`<${b}`, i); if (d < 0) { out.push(h.slice(i)); break; } out.push(h.slice(i, d), ' '); const fin = bas.indexOf(`</${b}>`, d); if (fin < 0) break; i = fin + b.length + 3; } h = out.join(''); }
  const out = [], bas = h.toLowerCase(), prochaine = {}, debut = /<(h[2-4]|p|li)(?=[\s>])[^<>]*>/g; let m;
  while ((m = debut.exec(bas))) {
    const d = debut.lastIndex, b = m[1]; if (!(prochaine[b] >= d)) { const x = bas.indexOf(`</${b}>`, d); prochaine[b] = x < 0 ? Infinity : x; } // cherchée une seule fois
    const fin = prochaine[b]; if (fin - d > 20_000) continue;
    const x = sansBalises(h.slice(d, fin)).replace(/&nbsp;|&#160;/g, ' ').replace(/&#(\d+);/g, (_, n) => String.fromCodePoint(Math.min(0x10ffff, +n))).replace(/&amp;/g, '&').replace(/&quot;/g, '"').replace(/&lt;/g, '<').replace(/&gt;/g, '>').replace(/\s+/g, ' ').trim();
    if (x) out.push(m[1][0] === 'h' ? `== ${x} ==` : x); debut.lastIndex = fin;
  }
  return out.join('\n');
}
// → { titre, url, site, nom, texte } ou null. Les renvois (« Gravité » → « Gravitation ») sont suivis par le wiki.
export async function lireArticle({ site, nom }, titre, finAu = Date.now() + DELAI_TOTAL_MS) {
  const j = await lireJson(api(site, { prop: 'extracts|pageprops', ppprop: 'disambiguation', explaintext: '1', redirects: '1', titles: titre }), finAu), p = Object.values(j?.query?.pages || {})[0];
  if (!p || p.missing !== undefined && p.missing !== false || p.invalid || !p.title || p.pageprops && 'disambiguation' in p.pageprops) return null;
  let texte = typeof p.extract === 'string' ? p.extract : null;
  if (texte === null) texte = enTexte((await lireJson(`https://${site}/w/api.php?${new URLSearchParams({ action: 'parse', prop: 'text', page: p.title, redirects: '1', disabletoc: '1', disableeditsection: '1', format: 'json', formatversion: '2' })}`, finAu))?.parse?.text || '');
  return texte.length > 80 ? { titre: p.title, url: adresse(site, p.title), site, nom, texte: texte.slice(0, TEXTE_LU_MAX) } : null;
}
// Le titre ne tombe pas juste : le wiki cherche, et un titre trouvé ne compte que s'il parle du sujet.
async function chercherTitre({ site }, q, finAu) {
  const j = await lireJson(api(site, { list: 'search', srlimit: '4', srsearch: q }), finAu), cles = clesDe(q).map(forme);
  const l = (j?.query?.search || []).map(x => String(x.title || '')).filter(t => { const m = clesDe(t).map(forme); return m.length && m.length <= 4 && m.every(x => cles.some(c => c === x || c.length > 5 && x.slice(0, 5) === c.slice(0, 5))); });
  return l[0] || null;
}
// « comment fonctionne un aimant ? » → « Aimant ». Le nom d'un article est au singulier, sans article.
export function titreProbable(question, sujet = '') {
  let t = (sujet || questionPropre(question)).replace(/[?!.…]+$/, '').trim();
  t = t.replace(/^(?:comment(?: (?:se )?(?:forme|fabrique|fonctionne|marche|vole|passe|pousse|apprend|arrive)(?:nt)?| est faite?| naissent| naît| fait-on| fabrique-t-on| expliquer)?(?![\p{L}-])|c[’']est quoi|qu[’']est[- ]ce qu(?:e |[’'])(?:c[’']est (?:qu(?:e |[’']))?)?|à quoi (?:sert|servent)|pourquoi|comment|quand|que sont|qui (?:est|sont)|quel(?:le)?s? (?:est|sont)|explique(?:-moi)?|parle(?:-moi)? de)\s*/iu, '').replace(/^(?:l[ea]s? |l[’']|une? |des? |du |d[’'])/iu, '').trim();
  return t ? majuscule(t.replace(/’/g, "'")).slice(0, 80) : '';
}

// ---------- Des phrases qui se comprennent seules ----------
const SECTIONS_NON = /voir aussi|histoire|etymolog|notes?(?: et|$)|references?|bibliograph|liens?|galerie|sources?$|culture|croyance|mytholog|fiction|polemique|controverse|celebre|anecdote|records?|liste|extraterrestre|symbol|folklore|legende|superstition|astrolog|cinema|litterature|informatique$|terminolog/;
const SECTIONS_OUI = /fonction|comment|deroul|etape|cause|pourquoi|role|mecanisme|fabrication|elaboration|production|recolte|naissance|developpement|composition|principe|formation|processus|explication|consequence|effet|cycle|phase/;
const DEBUT_LIAISON = /^(?:mais|et|donc|or|puis|ensuite|enfin|en effet|de plus|en outre|par ailleurs|par conséquent|ainsi|alors|cependant|toutefois|néanmoins|en fait|d[’']abord|tout d[’']abord|autrement dit|bien sûr|en résumé|finalement)(?:\s*,\s*|\s+(?=(?:le|la|les|l[’']|un|une|des|ce|cette|ces|chaque|quand|si)(?![\p{L}-])))/iu;
const PERDUE = /ci-dessous|ci-dessus|ci-contre|cet article|cette (?:page|image|section)|sur (?:la photo|le schéma|l[’']image)|voir (?:aussi|l[’']article)|\bcf\b|(?<!\p{L})(?:je|j[’']|nous (?:verrons|avons vu)|tu|vous)(?!\p{L})|\?|https?:|\{|\\|displaystyle|\[|\]|exemple\s*:$/iu;
const IMPERSONNEL = /^il (?:n[’']|ne )?(?:(?:en )?existe|y a|y avait|faut|fallait|s[’']agit|pleut|neige|fait (?:froid|chaud|jour|nuit)|est (?:possible|difficile|important|impossible|nécessaire|interdit|conseillé)|peut (?:y avoir|exister))(?!\p{L})/iu;
const VAGUE = /^(?:cel(?:a|ui-ci|le-ci|ui|le)|ceux(?:-ci)?|celles(?:-ci)?|ce(?:s|tte)? derni\p{L}+|c[’']est|c[’']était|ce sont|ce qui|ceci|ça|on (?:l[’']|les |la |le |y |en |parle|dit|appelle|peut (?:aussi|également))|leurs?|son|sa|ses|tous deux|certains?|d[’']autres|les (?:premiers?|deux|autres|seconds?)|l[’'](?:un|autre)|elles?|ils?|lui|y|en (?:voici|effet)|parmi|de m[êe]me|au contraire|à l[’']inverse|dans ce cas|à ce moment|lors de (?:celle|celui|cette|ce)|pendant (?:cette|ce)|pour cela|grâce à (?:cela|elle|lui)|c[’'])(?!\p{L})/iu;
const SOUS_PRONOM = /^(?:si|s[’']|quand|lorsqu|comme|puisqu|dès qu|quoiqu|bien qu|parce qu|pour|en|avec|sans|dans|après|avant|chez|par|selon|sous|sur)\p{L}*[’']?\s*(?:qu[’']|que )?\s*(?:ils?|elles?|lui|eux|cela|celui-ci|celle-ci|ces derniers|ce dernier)(?!\p{L})(?! (?:faut|y a|pleut|fait|existe))/iu;
const genre = (titre, texte) => { const t = lisse(titre).replace(/[^a-z0-9 '-]/g, ''), e = lisse(texte); const f = (e.match(new RegExp(`(?<![a-z])(?:une|la|cette) ${t}(?![a-z])`, 'g')) || []).length, m = (e.match(new RegExp(`(?<![a-z])(?:un|le|ce|cet|du|au) ${t}(?![a-z])`, 'g')) || []).length; return f || m ? (f > m ? 'f' : m > f ? 'm' : '') : /(?:tion|sion|te|ence|ance|ie|ure)$/.test(t.split(' ')[0]) ? 'f' : ''; };
// « Il » en tête : le sujet de la phrase d'avant, si c'est bien celui de l'article et si aucun autre nom du même genre ne peut prétendre à « il ».
function remplacer(p, avant, art, g) {
  const m = /^(Il|Elle|Ils|Elles)(?=\s)/u.exec(p); if (!m || !avant) return null;
  const pl = /s$/.test(m[1]), f = /^Elle/.test(m[1]), t = lisse(art.titre), a = lisse(avant), n = /^(?:(un|une|le|la|les|des|ce|cette|ces) |(l)')/.exec(a); if (!n) return null;
  const suite = a.slice(n[0].length), base = t.replace(/s$/, ''); let nom = null; for (const x of [t, `${t}s`, `${t}x`, t.split(' ').map(y => `${y.replace(/s$/, '')}s`).join(' ')]) if (suite.startsWith(x) && !/[a-z-]/.test(suite[x.length] || ' ') && (!nom || x.length > nom.length)) nom = x; if (!nom || !base) return null;
  if (/^(?: (?:qui|dont|que|de|du|des|d'|a |est un nom))/.test(suite.slice(nom.length)) && !/^ est /.test(suite.slice(nom.length))) return null;
  const pluriel = /^(?:les|des|ces)$/.test(n[1] || ''); if (pluriel !== pl || g && (g === 'f') !== f || !g && !pl) return null;
  // un autre nom du même genre et du même nombre dans la phrase d'avant (« est un parasite » parle du même : il ne compte pas)
  const reste = suite.slice(nom.length).replace(/^ (?:est|sont|etait|etaient|devient|designe) (?:un|une|le|la|des|les) [a-z-]+/, ' '), rival = pl ? /(?<![a-z])(?:les|des|ces|ses|leurs) / : f ? /(?<![a-z])(?:une|la|cette|sa) |(?<![a-z])l'/ : /(?<![a-z])(?:un|le|ce|cet|du|au|son) |(?<![a-z])l'/; if (rival.test(reste)) return null;
  const vrai = avant.slice(n[0].length, n[0].length + nom.length), mot = /\p{Lu}.*\p{Lu}/u.test(vrai) ? vrai : vrai.replace(/^\p{Lu}(?=\p{Ll})/u, x => x.toLowerCase()), voyelle = /^[aeiouyh]/.test(nom) && !/^h(?:aut|aric|eros|erisson|ibou|omard)/.test(nom);
  return `[${pl ? 'Les ' : voyelle ? 'L’' : f ? 'La ' : 'Le '}${mot}]${p.slice(m[0].length)}`;
}
// Un article → ses phrases utiles : { texte, section, place, intro }.
export function phrasesDe(art) {
  const out = [], g = genre(art.titre, art.texte); let section = '', place = 0, avant = '';
  for (const ligne of art.texte.split(/\n+/).map(x => x.slice(0, 6000))) {
    const h = /^\s*(={2,5})\s*(.+?)\s*\1\s*$/.exec(ligne); if (h) { section = lisse(h[2]); avant = ''; continue; }
    if (SECTIONS_NON.test(section)) continue;
    for (const brute of phrases(propre(ligne.replace(/\(\s*(?:API|prononc\p{L}*|\/|\[|en \p{L}+ :|du (?:latin|grec))[^)]*\)/giu, ' ')))) {
      place++; const p0 = brute.replace(/\s+([.,])/g, '$1').trim(), neuve = remplacer(p0, avant, art, g); avant = neuve ? neuve.replace(/^\[([^\]]+)\]/, '$1') : p0;
      const p = neuve || majuscule(p0.replace(DEBUT_LIAISON, '')); if (seule(p, !!neuve)) out.push({ texte: p, section, place, intro: !section });
      else if (p.length > PHRASE_MAX) for (const bout of p.split(/\s*;\s+|\s:\s+(?=(?:l[ea]s?|l[’']|une?|des|chaque) )/iu)) { const b = majuscule(bout.replace(/[\s,;:]+$/, '')), fin = /[.!]$/.test(b) ? b : `${b}.`; if (bout !== p && seule(fin, !!neuve && b === p.slice(0, b.length))) out.push({ texte: fin, section, place, intro: !section }); }
    }
  }
  return out;
}
// Ni la vie des mots, ni les formules, ni un bout de liste sans verbe (« Diminution de la mortalité en période de… », « Bitcoin, la première à… »).
const JARGON = /par métonymie|abus de langage|étymolog|vient du (?:grec|latin)|issus? du (?:grec|latin)|analogie avec|\bet al\b|=|à \p{Ll} côtés|selon l[’'](?:ADEME|OMS|INSEE)|ci-après|cf\.|légende|mytholog|sirène|loup-garou|superstition|folklore/iu;
const SANS_VERBE = /^(?:(?!(?:Le|La|Les|Un|Une|Des|Ce|Cette|Ces|Cet|Du|Quand|Lorsque|Si|Dans|En|Pour|Avec|Sans|Chaque|Beaucoup|Plus|Certains|Certaines|Plusieurs|Il|Elle|On|Au|Aux|À|Sur|Sous|Par|Tout|Toute|Tous|Toutes|Deux|Trois|Notre|Nos|Leur|Leurs|Son|Sa|Ses)\s)\p{Lu}\p{Ll}{5,}(?:tion|ment|age|ité|ence|ance|ure) (?:de |d[’']|du |des )|[\p{Lu}][^,]{1,40}, (?:qui|dont|la (?:première|plus)|le (?:premier|plus))(?!\p{L})(?!.*, ))/u;
const BOUT = /^De \p{Ll}+ |^(?:\S+ ){2,4}ou (?:\S+ ?){1,3}\.$/u; // « De commandes de vol… », « La nouvelle lune ou lune nouvelle. »
// Se comprend-elle toute seule ?
export function seule(p, remplacee = false) {
  const nue = p.replace(/^\[([^\]]+)\]/, '$1'); if (nue.length < 25 || nue.length > PHRASE_MAX || !/[.!]$/.test(nue) || !/^[\p{Lu}«]/u.test(nue) || nue.split(' ').length < 5 || PERDUE.test(nue) || PAS_UN_FAIT.test(nue) || JARGON.test(nue) || SANS_VERBE.test(nue) || BOUT.test(nue) || /\(\s*\)|…$/.test(nue)) return false;
  if (!remplacee && (VAGUE.test(nue) && !IMPERSONNEL.test(nue) || SOUS_PRONOM.test(nue))) return false;
  const ce = /^(?:ce|cet|cette|ces)\s+(\p{L}+)/iu.exec(nue); if (ce && !trouver(nue).some(m => m.d <= ce[0].length)) return false; // « Cette phase… » : laquelle ?
  if ((nue.match(/\(/g) || []).length !== (nue.match(/\)/g) || []).length || (nue.match(/[«»]/g) || []).length % 2) return false;
  return !pronomPerdu(nue);
}

// ---------- Choisir et ranger ----------
const SAVANT = /(?<!\p{L})\p{L}{13,}(?!\p{L})/gu, NOM_PROPRE = /(?<=[\p{Ll},]\s)\p{Lu}\p{Ll}+/gu, CONNUS = /^(?:Terre|Soleil|Lune|Univers|État|Internet|Europe|Afrique)$/;
export function note(c, titre) {
  const t = c.texte.replace(/[[\]]/g, ''), n = t.length, a = analyser(t, { contexte: titre });
  return (a.gestes.length ? 3 : 0) + (a.choses.length ? 1 : 0) + (SECTIONS_OUI.test(c.section || '') ? 1.5 : c.intro ? 1 : 0) + (c.site === 'fr.vikidia.org' ? 2 : 0) + (n >= 40 && n <= 130 ? 1 : n > 150 ? -1 : 0) + (clesDe(titre).some(k => lisse(t).includes(k.slice(0, 6))) ? 1 : 0)
    - (t.match(SAVANT) || []).filter(m => !trouver(m).length).length * 1.2 - Math.min(3, rares(t).length) * .8 - (/(?<!\p{L})(?:cet|cette|ces|ce) (?!qui|que|qu[’']|sont|n[’'])\p{L}/iu.test(t) ? 2.5 : 0) - (t.match(NOM_PROPRE) || []).filter(m => !CONNUS.test(m)).length * 1.2 - (/(?<!\d)1\d{3}(?!\d)|(?<!\d)20\d\d(?!\d)|siecle/.test(lisse(t)) ? 2 : 0) - (/[(;:]/.test(t) ? 1 : 0) - (/(?<!\p{L})(?:par exemple|notamment|appel[ée]e?s?|nomm[ée]e?s?)(?!\p{L})/iu.test(t) ? .5 : 0);
}
const DEFINITION = /^(?:un|une|le|la|les|l[’']|des)\s?[^,.;]{2,40}? (?:est|sont|désigne|correspond à|consiste) /iu;
const cle = t => lisse(t).replace(/[^a-z0-9]+/g, ' ').trim();

// Combien de mots importants la phrase lue partage-t-elle avec la phrase simple de l'étape ? La plus proche est la meilleure page à lire.
const mots5 = t => new Set((lisse(t).match(/[a-z]{4,}/g) || []).map(x => x.slice(0, 5))), communs = (a, b) => { const x = mots5(b); return Math.min(4, [...mots5(a)].filter(m => x.has(m)).length); };
// L'histoire : une phrase par étape du gabarit, dans l'ordre du mécanisme. → des faits rangés, ou null si le mécanisme n'est pas assez dit.
function parEtapes(gab, candidats, reponse, max) {
  const tous = [...reponse.map(f => ({ f, texte: f.texte, note: 12 })), ...candidats], va = (etape, c) => c.note + communs(phraseSimple(gab.id, etape.id), c.texte) * .9 + Math.min(3, etape.si.reduce((k, re) => k + (lisse(c.texte).match(new RegExp(re.source, 'g')) || []).length, 0) - etape.si.length) * .7, pris = new Set(), choix = new Map(), dits = gab.etapes.map((etape, i) => ({ etape, i, l: tous.filter(c => soutient(etape, c.texte.replace(/[[\]]/g, ''))).sort((a, b) => va(etape, b) - va(etape, a)) })).filter(x => x.l.length);
  for (const x of [...dits].sort((a, b) => a.etape.prio - b.etape.prio || a.l.length - b.l.length)) { const c = x.l.find(y => !pris.has(y) && ![...pris].some(z => cle(z.texte) === cle(y.texte) || semblable(z.texte, y.texte))); if (c && (c.f || c.note > (gab.toujours ? -9 : -1))) { pris.add(c); choix.set(x.etape.id, { ...x, c }); } }
  if (gab.paire && choix.size) for (const x of gab.paire) if (PROGRAMMES[gab.id]?.[x]) { const i = gab.etapes.findIndex(y => y.id === x); choix.set(x, { etape: gab.etapes[i], i, l: [], c: { ...PROGRAMMES[gab.id][x], note: 20, page: 0 } }); } // chaque camp : son propre programme
  if (gab.paire && gab.paire.some(x => !choix.has(x))) for (const x of gab.paire) choix.delete(x); // un camp sans l'autre : aucun des deux
  if (choix.size < 3) return null;
  let etapes = [...choix.values()].sort((a, b) => a.i - b.i); const restes = reponse.filter(f => ![...pris].some(c => c.f === f)), garde = etapes.length < 6 ? Math.min(2, restes.length) : 0, jeter = p => { const k = etapes.findLastIndex(x => x.etape.prio === p && !x.c.f); if (k < 0) return false; etapes.splice(k, 1); return true; };
  while (etapes.length > max - garde && jeter(3)); while (etapes.length > max - garde && jeter(2)); while (etapes.length > max && (jeter(1) || etapes.pop()));
  if (gab.paire && !gab.paire.every(x => etapes.some(y => y.etape.id === x))) etapes = etapes.filter(x => !gab.paire.includes(x.etape.id)); // faute de place : les deux camps partent ensemble
  const la = id => etapes.some(x => x.etape.id === id), out = etapes.map(x => ({ ...x.c, etape: x.etape.avec && choix.has(x.etape.avec) && !la(x.etape.avec) ? `${x.etape.id}+${x.etape.avec}` : x.etape.id })), utilise = c => out.some(y => cle(y.texte) === cle(c.texte));
  for (const x of etapes) { const r = x.l.find(c => !utilise(c) && c.note > -1 && !out.some(y => semblable(y.texte, c.texte))); if (r) out.push({ ...r, etape: x.etape.id, reserve: true }); }
  // « À retenir » : un fait de la réponse d'abord (celui qui n'a pas trouvé sa place), sinon la définition lue dans l'article.
  const libre = tous.filter(c => !utilise(c)), definit = libre.filter(c => !c.f && DEFINITION.test(c.texte.replace(/[[\]]/g, '')) && clesDe(c.art.titre).every(k => lisse(c.texte).slice(0, 40).includes(k)) && c.page === 1).sort((a, b) => b.note - a.note)[0];
  const fin = (gab.retenir && libre.filter(c => soutient(gab.retenir, c.texte.replace(/[[\]]/g, ''))).sort((a, b) => b.note - a.note)[0]) || definit || (reponse[0] ? { f: reponse[0], texte: reponse[0].texte } : null), place = etapes.length < 6 ? max - etapes.length : 0; // un mécanisme bien raconté n'a pas besoin de phrases en plus
  const plus = restes.filter(f => f !== fin?.f && !utilise(f)).slice(0, Math.max(0, place)).map(f => ({ f, texte: f.texte }));
  return [...out.filter(x => !x.reserve), ...plus, ...(fin ? [{ ...fin, role: 'retenir' }] : []), ...out.filter(x => x.reserve)];
}
// « À retenir » : le premier fait de la réponse qui s'écoute sans effort, sinon le premier.
const facile = l => l.find(f => !dure(f.texte)) || l[0];
// Sans gabarit : les faits de la réponse, puis les phrases de l'article qui disent le mieux ce qui se passe, dans l'ordre de l'article.
// question : ses mots importants. Une phrase qui n'en contient aucun parle d'autre chose (« Une grille protège la ruche »).
// trier : le cerveau choisit parmi des phrases numérotées et les range ; il ne rend que des numéros, donc il ne peut rien inventer.
async function parOrdre(candidats, reponse, max, { question = '', trier = null } = {}) {
  candidats = candidats.filter(c => /democrat/.test(lisse(c.texte)) === /republicain/.test(lisse(c.texte)) || !/etats[- ]?unis|usa|americain/.test(lisse(question))); // politique aux États-Unis : jamais un camp sans l'autre
  const cles = [...new Set(clesDe(question).map(m => forme(m).slice(0, 6)))].filter(m => m.length > 3), lien = c => { const t = lisse(c.texte), n = cles.filter(k => t.includes(k)).length; return cles.length ? (n ? Math.min(3, n) * 1.2 : cles.some(k => lisse(c.art.titre).includes(k)) ? 0 : -3) : 0; };
  candidats = candidats.map(c => ({ ...c, note: c.note + lien(c) }));
  if (trier && candidats.length) {
    const pool = []; for (const c of [...candidats].sort((a, b) => b.note - a.note)) if (pool.length < 14 && c.note > 0 && !reponse.concat(pool).some(x => semblable(x.texte, c.texte) || cle(x.texte) === cle(c.texte))) pool.push(c);
    const tous = [...reponse.slice(0, 5).map(f => ({ f, texte: f.texte })), ...pool.sort((a, b) => a.page - b.page || a.place - b.place)], ordre = tous.length > 4 ? await trier(tous.map(x => x.texte.replace(/[[\]]/g, ''))) : null;
    const choisis = [...new Set((Array.isArray(ordre) ? ordre : []).map(Number))].filter(k => Number.isInteger(k) && tous[k]).map(k => tous[k]).slice(0, max); verifierArret();
    if (choisis.length >= 4) return [...choisis, { ...(facile(reponse) ? { f: facile(reponse), texte: facile(reponse).texte } : choisis[0]), role: 'retenir' }];
  }
  const l = [], place = Math.max(0, max - Math.min(reponse.length, 4)); // les faits de la réponse restent, quatre au plus dès que l'article en apporte d'autres
  for (const c of [...candidats].sort((a, b) => b.note - a.note)) if (l.length < place && c.note >= 2 && ![...reponse, ...l].some(x => semblable(x.texte, c.texte) || cle(x.texte) === cle(c.texte))) l.push(c);
  if (!l.length) return null;
  l.sort((a, b) => a.page - b.page || a.place - b.place); const def = l.findIndex(c => DEFINITION.test(c.texte)), tete = def >= 0 ? l.splice(def, 1) : [], r = reponse.slice(0, max - l.length - tete.length).map(f => ({ f, texte: f.texte }));
  return [...tete, ...(tete.length ? [...l.slice(0, 1), ...r, ...l.slice(1)] : [...r, ...l]), ...(reponse[0] ? [{ f: facile(reponse), texte: facile(reponse).texte, role: 'retenir' }] : [])];
}

const titreCite = url => { try { const t = decodeURIComponent(new URL(url).pathname.replace(/^\/wiki\//, '')).replace(/_/g, ' '); return /[:/]/.test(t) || t.length > 80 ? '' : t; } catch { return ''; } };
// Des nouvelles datées (actu.mjs) : elles passent après l'explication, juste avant la fin. L'encyclopédie dit ce qui ne bouge pas, elles disent où on en est.
// Politique aux États-Unis : les deux camps, ou aucun. Un fait qui n'en nomme qu'un seul s'en va si l'autre camp n'a rien, d'où qu'il vienne.
const DEMOCRATES = /(?<![a-z])democrates?(?![a-z])/, REPUBLICAINS = /(?<![a-z])republicaine?s?(?![a-z])/;
function deuxCamps(l, theme) {
  const t = lisse(theme); if (!(/etats[- ]?unis|(?<![a-z])usa(?![a-z])|americain|maison blanche/.test(t) || DEMOCRATES.test(t) && REPUBLICAINS.test(t))) return l;
  const camp = f => { const x = lisse(f.texte), d = DEMOCRATES.test(x), r = REPUBLICAINS.test(x); return d === r ? '' : d ? 'd' : 'r'; }, dans = l.filter(f => !f.reserve).map(camp);
  return dans.includes('d') && dans.includes('r') ? l.filter(f => !f.reserve || !camp(f)) : l.filter(f => !camp(f));
}
export async function enrichir(o = {}) { const l = await ranger(o), g = deuxCamps(l, `${o.sujet || ''} ${o.question || ''}`); return g.length === l.length ? l : g.some(f => Number.isInteger(f.rang)) ? g.map((f, rang) => ({ ...f, rang })) : g; }
async function ranger(o) {
  const recents = (o.faits || []).filter(f => f.recent).slice(0, 3); if (!recents.length) return expliquer(o);
  const autres = o.faits.filter(f => !f.recent), l = await expliquer({ ...o, faits: autres, vide: true, pris: recents, max: (o.max || HISTOIRE_MAX) - recents.length }), d = l.findIndex(f => f.role === 'retenir' || f.reserve), k = d < 0 ? l.length : d;
  return [...l.slice(0, k), ...recents, ...l.slice(k)].map((f, rang) => ({ ...f, rang }));
}
async function expliquer({ pris = [], vide = false, question = '', sujet = '', faits = [], prive = false, max = HISTOIRE_MAX, noter = () => {}, trier = null } = {}) {
  const theme = masquer(propre(`${sujet} ${sujet && lisse(question).includes(lisse(sujet)) ? '' : question}`)).slice(0, 200);
  if (prive || !faits.length && !vide || sujetPrive(propre(sujet || questionPropre(question)), { connu: true })) return faits; // « ma maladie », « Paul Mbarga » : rien ne part
  let bonne = true; try { bonne = (await qualite()) !== 'hors-ligne'; } catch { /* on essaie quand même */ } if (!bonne) return faits;
  const gab = gabaritDe(theme, faits.map(f => f.texte)), titre = masquer(titreProbable(question, sujet)), finAu = Date.now() + DELAI_TOTAL_MS, candidats = [], vues = new Set();
  const lireSite = async (s, titres, chercher) => {
    const lus = await Promise.all(titres.map(async (t, i) => { try { return await lireArticle(s, t, finAu) || (chercher && !i ? await chercherTitre(s, t, finAu).then(x => x && lireArticle(s, x, finAu)) : null); } catch (e) { if (estArret(e)) throw e; noter('encyclopedie', `${s.nom} : ${String(e?.message || e).slice(0, 80)}`); return null; } })); verifierArret();
    lus.forEach((a, i) => { if (!a || vues.has(a.url)) return; vues.add(a.url); for (const p of phrasesDe(a)) { const c = { ...p, page: vues.size, site: s.site, art: a }; candidats.push({ ...c, note: note(c, a.titre) - i * .3 }); } });
  };
  const histoire = async (fini = false) => (gab && parEtapes(gab, candidats, seuls, max)) || parOrdre(candidats, seuls, max, { question: `${sujet} ${question}`, trier: fini ? trier : null });
  const seuls = gab?.toujours ? [] : faits.filter(f => !f.suite); // « Elle fait aussi… » ne va pas sans la phrase d'avant
  // Sans mécanisme connu : d'abord les pages d'encyclopédie que la réponse cite déjà, puis le titre deviné dans la question.
  const cites = seuls.filter(f => SITES.some(s => { try { return new URL(f.source.url).hostname === s.site; } catch { return false; } })).map(f => titreCite(f.source.url)).filter(Boolean);
  const titres = gab ? gab.pages : [...new Set([...cites, titre].filter(Boolean))].slice(0, 3); if (!titres.length) return faits;
  await lireSite(SITES[0], titres, true); let l = await histoire();
  const manque = !l || l.filter(x => !x.reserve && x.role !== 'retenir').length < 6 || gab && gab.etapes.some(x => x.prio === 1 && !l.some(y => y.etape?.split('+')[0] === x.id));
  if (manque || !gab) { await lireSite(SITES[1], titres.slice(0, 3), true); l = await histoire(); }
  if (trier && l && !l.some(x => x.etape)) l = await histoire(true);
  if (!l) return faits;
  // Un numéro par page : ceux de la réponse ne bougent pas, les nouvelles pages prennent les suivants.
  const numeros = new Map([...pris, ...faits].map(f => [f.source.url, f.n])), numero = url => { if (!numeros.has(url)) numeros.set(url, Math.max(0, ...numeros.values()) + 1); return numeros.get(url); };
  return l.map((x, rang) => { const { suite, ...f } = x.f || {}, n = x.f ? f.n : numero(x.art.url); return { ...(x.f ? f : { n, texte: masquer(x.texte), source: { n, url: x.art.url, titre: `${x.art.titre} (${x.art.nom})`, site: x.site } }), rang, ...(x.etape ? { etape: x.etape } : {}), ...(x.role ? { role: x.role } : {}), ...(x.reserve ? { reserve: true } : {}) }; });
}
