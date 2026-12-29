// « … et l'actualité sur la situation » : des nouvelles de moins d'un mois, une par journal, avec la date de la page. Rien de mémoire.
// Le titre du journal d'abord, mot pour mot : il se comprend tout seul, alors qu'une phrase prise au milieu d'un article dit « il », « cette loi »…
// Ce fichier ne résume pas et ne commente pas : une question, un avis, un guide ou un vieux fait ne sont pas des nouvelles.
import { rechercheActualite } from '../recherche.mjs';
import { masquer } from '../memoire.mjs';
import { site as nomSite, lirePage, entites } from '../sources.mjs';
import { propre, adresseSure, majuscule, semblable, phrases, PAS_UN_FAIT, PAS_FRANCAIS } from './scenario.mjs';
import { clesDe } from './gabarits.mjs';
import { lisse } from './lexique.mjs';
import { estArret } from '../flux.mjs';

const MIN = 35, TROP = 190, mots = l => new RegExp(`(?<!\\p{L})(?:${l})(?!\\p{L})`, 'iu');
// Un jugement, un appel, quelqu'un qui dit « nous » : pas un fait. La même liste pour tous les camps.
const AVIS = mots('honteu\\p{L}*|scandal\\p{L}*|pol[ée]mi\\p{L}*|controvers\\p{L}*|heureusement|malheureusement|h[ée]las|selon (?:moi|nous)|[àa] (?:mon|notre) avis|je|nous|notre|nos|vivement|nul doute|sans aucun doute|il faut|devons|devrait|doit|pires?|meilleure?s?|trahi\\p{L}*|l[âa]che\\p{L}*|incapables?|ridicul\\p{L}*|catastroph\\p{L}*|d[ée]sastr\\p{L}*|absurd\\p{L}*|folie|fou|folle|mensong\\p{L}*|menteu\\p{L}*|corrompu\\p{L}*|dangereu\\p{L}*|naufrage|fiasco|jamais vue?s?|in[ée]dite?s?|choc|incroyables?|sid[ée]rant\\p{L}*|fronde|fragilis\\p{L}*|vacill\\p{L}*|tacl\\p{L}*|[ée]trill\\p{L}*|d[ée]rap\\p{L}*|enlis\\p{L}*|en vrille|r[èe]gle ses comptes|humili\\p{L}*|g[ée]nial\\p{L}*|exemplaire|historique|tribune|[ée]dito\\p{L}*|chronique|opinion|billet|analyse|d[ée]cryptage|entretien|interview|podcast|portrait|horoscope');
// De la page elle-même, pas du monde.
const PAGE = mots('abonn\\p{L}*|newsletter|lire aussi|publicit[ée]|cookies?|confidentialit[ée]|droits r[ée]serv[ée]s|d[ée]couvrez|suivez|retrouvez|cliquez|cet article|ce site|en direct|live|vid[ée]o|replay|avec nous|partagez|connectez|gratuit\\p{L}*');
// Un guide ou une définition remis au goût du jour (« Comment fonctionne la Bourse ») : juste, mais pas une nouvelle.
const GUIDE = /^(?:comment|pourquoi|qu(?:i|e|oi|['’]est|el)|c['’]est quoi|d[ée]finition|guide|tout savoir|comprendre|quand|o[uù]|voici|et si|zoom|focus|les? \d+|\d+ )/iu;
const SEUL = /^(?:Il|Elle|Ils|Elles|Ce|C[’']|Cela|Cette|Ces|Celui|Celle|On|Son|Sa|Ses|Leurs?|Mais|Et|Or|Donc|Ainsi|Alors|R[ée]ponse|\p{Lu}\p{L}*(?:ée?s?|ant))(?!\p{L})/u, RENVOIE = mots('lui|leur|celle-ci|celui-ci|ce dernier|cette derni[èe]re|(?:cette|cet|ces) \\p{L}+');
const annee = new Date().getFullYear(), vieux = t => (t.match(/(?<!\d)(?:19|20)\d\d(?!\d)/g) || []).some(a => Number(a) < annee);
const nette = t => propre(String(t || '').replace(/<\/?(?:a|b|i|em|strong|span|u|mark|abbr)(?:\s[^<>]*)?>/gi, '').replace(/<[^<>]*(?:>|$)/g, ' ').replace(/_(?=«)|(?<=»)_|\*+/g, ''));
const commun = t => t.length >= MIN && t.length <= TROP && /^[\p{Lu}«\d]/u.test(t) && !/[?]|…|\.\.\./.test(t) && !PAS_UN_FAIT.test(t) && !AVIS.test(t) && !PAGE.test(t) && !vieux(t) && t !== t.toUpperCase() && !PAS_FRANCAIS(t) && !/«[^»]*(?:\s+[^»\s]+){4}\s*»/u.test(t); // une longue citation est l'avis de celui qui parle
const DIRECT = /^(?:\[?(?:en )?direct\]?|live|vid[ée]o|reportage|info \p{L}+)\s*[.:|–—-]?\s*/iu, SIGNATURE = /\s+[-|–—•]\s+[\p{Lu}\d][^-|–—•]{1,35}$/u;
const titreNet = (t, journal = '') => { let s = nette(t).replace(DIRECT, ''), a; do { a = s; s = s.replace(SIGNATURE, ''); } while (s !== a && s.length > MIN); if (journal && s.toLowerCase().endsWith(journal.toLowerCase())) s = s.slice(0, -journal.length).replace(/[\s(–—|-]+$/, ''); return majuscule(s.trim()); };
// Les pages viennent du web : on découpe avec split, jamais avec une expression qui peut tourner sans fin sur une page piégée.
export const titreDePage = html => { for (const x of String(html).slice(0, 80_000).split(/<meta(?=\s)/i).slice(1, 120)) { const b = x.slice(0, 1000).split('>')[0], m = /\sproperty=["']og:title["']/i.test(b) && /\scontent=(?:"([^"]{5,300})"|'([^']{5,300})')/i.exec(b); if (m) return entites(m[1] || m[2]); } return ''; };
// Les paragraphes de la page (jamais un menu ni une liste « à lire aussi »), ceux qui parlent le plus du sujet d'abord.
export const phrasesDe = (html, parle) => String(html).slice(0, 600_000).split(/<p(?=[\s>])/i).slice(1, 80).flatMap(x => { const t = x.slice(0, 4000), d = t.indexOf('>') + 1, fin = t.search(/<\/p/i); return d && fin > d ? phrases(nette(entites(t.slice(d, fin)))) : []; }).filter(p => /[.!»]$/.test(p) && !SEUL.test(p) && !RENVOIE.test(p) && parle(p) > 0).sort((a, b) => parle(b) - parle(a));
// → { faits: [{ n, texte, recent, source: { …, date } }], liste: le texte pour la discussion, res } ; aucun fait : rien de récent n'a pu être lu.
export async function faitsRecents(sujet, { max = 3, chercher = rechercheActualite, lire = lirePage } = {}) {
  const pages = new Map(), garder = async (u, o) => { const h = await lire(u, o); pages.set(u, h); return h; }, cles = clesDe(sujet).map(m => m.slice(0, 6)), parle = t => { const x = lisse(t), k = cles.filter(c => x.includes(c)).length; return k >= Math.min(2, cles.length) ? k || 1 : 0; };
  const res = await chercher(masquer(sujet), { langue: 'fr', lire: garder }), faits = [], sites = new Set();
  for (const r of res?.resultats || []) {
    const qui = nette(r.journal) || (adresseSure(r.url) ? nomSite(r.url) : ''); if (faits.length >= max || !r.dateTexte || !adresseSure(r.url) || sites.has(qui.toLowerCase())) continue; // des journaux différents : jamais un seul
    let html = pages.get(r.url); if (html === undefined) try { html = await lire(r.url, { echeanceMs: 5000 }); } catch (e) { if (estArret(e)) throw e; } // recherche déjà en mémoire : la page est relue
    const titres = [titreNet(titreDePage(html || ''), r.journal), titreNet(r.titre, r.journal)]; if (titres.some(t => t && (GUIDE.test(t) || /\?|:\s*(?:comment|pourquoi|ce qu|tout savoir|le guide|d[ée]finition)|^\p{Lu}\p{Ll}+(?: \p{Lu}[\p{L}-]+)+\s*:/u.test(t)))) continue;
    const deLaPage = `${titres.join(' ')} ${r.extrait || ''}`, p = [...(parle(deLaPage) ? titres : []), ...(html ? phrasesDe(html, parle) : [])].find(x => commun(x) && !faits.some(f => semblable(f.texte, x)));
    if (!p) continue; sites.add(qui.toLowerCase()); const n = faits.length + 1;
    faits.push({ n, texte: masquer(/[.!»]$/.test(p) ? p : `${p}.`), recent: true, source: { n, url: r.url, titre: titres[1].slice(0, 140) || nomSite(r.url), site: qui.slice(0, 60), date: r.dateTexte } });
  }
  return { res, faits, liste: faits.map(f => `- **${f.source.date}** : ${f.texte} [${f.n}]`).join('\n'), sansNumero: faits.map(f => `- **${f.source.date}**, ${f.source.site} : ${f.texte}`).join('\n') };
}
