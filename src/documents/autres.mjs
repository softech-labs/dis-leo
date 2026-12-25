// Les autres sortes de documents : LibreOffice (.odt, .odp), livre (.epub), page web enregistrée (.html), .rtf,
// et les vieux Word et PowerPoint d'avant 2007 (.doc, .ppt). Tout est lu ici, sans programme à installer.
import { createRequire } from 'node:module';
import { parcourir, decoder } from './xml.mjs';
import { erreur } from './erreurs.mjs';

const MAX_LETTRES = 3_000_000;
// Un titre écrit à la main, sans style : « Article 3 – Durée », « CHAPITRE II ».
const TITRE_ECRIT = /^(?:article|chapitre|section|partie|annexe|titre)\s+(?:\d{1,3}|[ivxlc]{1,6})(?![\p{L}\d])/iu;
const plat = t => t.replace(/[ \t\u00a0]+/g, ' ').replace(/ ?\n ?/g, '\n').trim();
// Des paragraphes { texte, titre } → les parties du document, comme pour un Word : le titre de la partie sert de lieu.
function enParties(l, { format = 'word', formatNom, avertissements = [], images = [] }) {
  const unites = []; let u = null, k = 0, lettres = 0;
  const partie = t => unites.push(u = { n: unites.length + 1, lieu: t ? `« ${t.slice(0, 80)} »` : 'début du document', titre: t || '', paragraphes: [] });
  for (const p of l) {
    const texte = plat(p.texte).replace(/(?: \|)+$/, ''); if (!texte || texte === '|') continue; k++;
    if ((lettres += texte.length) > MAX_LETTRES) { avertissements.push(`document énorme : j’ai lu jusqu’au paragraphe ${k}`); break; }
    if ((p.titre && texte.length <= 160) || (texte.length <= 80 && TITRE_ECRIT.test(texte) && !/[.;,]$/.test(texte))) partie(texte.replace(/\n/g, ' ')); else if (!u) partie('');
    u.paragraphes.push({ n: k, texte });
  }
  return { format, formatNom, total: k, unites: unites.filter(x => x.paragraphes.length), images, avertissements };
}

// ---------- LibreOffice / OpenOffice ----------
const imagesDe = (zip, l) => l.filter(x => zip.a(x.nom));
function lignesOdf(xml, { surPage = () => {}, surImage = () => {} } = {}) {
  const out = [], pile = []; let p = null, saute = 0, cellules = null, cellule = null, notes = 0;
  parcourir(xml, {
    ouvre(nom, a, vide) {
      if (saute) { if (!vide) saute++; return; }
      if (nom === 'tracked-changes' || nom === 'annotation') { if (!vide) saute = 1; return; } // texte supprimé, commentaires
      if (nom === 'page') surPage(out.length); else if (nom === 'notes') notes++;
      if (nom === 'p' || nom === 'h') { if (p) pile.push(p); p = { texte: '', titre: nom === 'h', notes: !!notes }; }
      else if (nom === 's' && p) p.texte += ' '; else if (nom === 'tab' && p) p.texte += '\t'; else if (nom === 'line-break' && p) p.texte += '\n';
      else if (nom === 'image') { const h = a('href'); if (h) surImage(h, out.length); }
      else if (nom === 'table-row') cellules = []; else if (nom === 'table-cell') cellule = [];
    },
    ferme(nom) {
      if (saute) { saute--; return; }
      if (nom === 'notes') notes--;
      if ((nom === 'p' || nom === 'h') && p) { const f = p; p = pile.pop() || null; if (!f.texte.trim()) return; if (cellule) cellule.push(f.texte.trim()); else out.push(f); }
      else if (nom === 'table-cell' && cellule) { cellules?.push(cellule.join(' / ')); cellule = null; }
      else if (nom === 'table-row' && cellules) { if (cellules.some(Boolean)) out.push({ texte: cellules.join(' | '), titre: false }); cellules = null; }
    },
    texte(t) { if (p && !saute) p.texte += t.replace(/\s+/g, ' '); },
  });
  return out;
}
export function lireOdf(zip) {
  const xml = zip.texte('content.xml'); if (!xml) throw erreur(zip.a('META-INF/manifest.xml') ? 'abime' : 'inconnu');
  if (/encryption-data/.test(zip.texte('META-INF/manifest.xml') || '')) throw erreur('protege');
  const images = [], pages = [];
  if (!/opendocument\.presentation/.test(zip.texte('mimetype') || '')) {
    const l = lignesOdf(xml, { surImage: nom => images.push({ nom, lieu: `image ${images.length + 1} du document`, unite: 1 }) });
    return enParties(l, { formatNom: 'LibreOffice', images: imagesDe(zip, images) });
  }
  const l = lignesOdf(xml, { surPage: k => pages.push(k), surImage: nom => images.push({ nom, lieu: `image de la diapo ${pages.length}`, unite: pages.length }) });
  const unites = pages.map((debut, i) => { const ici = l.slice(debut, pages[i + 1]).filter(x => !/^\s*<\p{L}{2,12}>\s*$/u.test(x.texte)); return { n: i + 1, lieu: `diapo ${i + 1}`, titre: plat(ici.find(x => !x.notes)?.texte || '').slice(0, 120), paragraphes: ici.map((x, k) => ({ n: k + 1, texte: `${x.notes ? 'Notes de l’orateur : ' : ''}${plat(x.texte)}` })) }; });
  return { format: 'diapos', total: unites.length, unites, images: imagesDe(zip, images), avertissements: [] };
}

// ---------- Page web enregistrée et livre .epub ----------
const LETTRES = { nbsp: ' ', eacute: 'é', egrave: 'è', ecirc: 'ê', euml: 'ë', agrave: 'à', acirc: 'â', ccedil: 'ç', icirc: 'î', iuml: 'ï', ocirc: 'ô', ouml: 'ö', ugrave: 'ù', ucirc: 'û', uuml: 'ü', Eacute: 'É', Egrave: 'È', Agrave: 'À', Ccedil: 'Ç', oelig: 'œ', rsquo: '’', lsquo: '‘', ldquo: '“', rdquo: '”', laquo: '«', raquo: '»', hellip: '…', ndash: '–', mdash: '–', euro: '€', deg: '°', copy: '©', bull: '•', middot: '·' };
const lettres = t => decoder(t.replace(/&([a-z]{2,8});/gi, (m, e) => LETTRES[e] ?? m));
export function lignesHtml(html) {
  const out = []; let t = '', titre = false, cellule = false;
  const poser = () => { if (cellule) { t += ' '; return; } const x = plat(t); if (x) out.push({ texte: x, titre }); t = ''; };
  // Les programmes, les styles et les commentaires ne sont pas du texte à lire.
  const propre = html.replace(/<!--[\s\S]*?(?:-->|$)|<[!?][^>]*>|<(script|style|noscript|template|svg|head)\b[\s\S]*?(?:<\/\1\s*>|$)/gi, ' ');
  for (const m of propre.matchAll(/<(\/?)([a-z][a-z\d-]{0,20})\b(?:[^>"']|"[^"]*"|'[^']*')*>|([^<]+|<)/gi)) {
    if (m[3] !== undefined) { t += lettres(m[3]).replace(/\s+/g, ' '); continue; }
    const b = m[2].toLowerCase(), ferme = !!m[1];
    if (/^h[1-6]$/.test(b)) { poser(); titre = !ferme; } else if (b === 'br') t += '\n';
    else if (/^t[dh]$/.test(b)) { cellule = !ferme; if (ferme) t += ' | '; } else if (b === 'li') { poser(); if (!ferme) t = '- '; }
    else if (/^(?:p|div|section|article|header|footer|main|nav|aside|tr|table|ul|ol|dl|dt|dd|blockquote|pre|figure|figcaption|hr|body|form|fieldset)$/.test(b)) { if (/^(?:tr|table|body)$/.test(b)) cellule = false; poser(); }
  }
  cellule = false; poser(); return out.filter(x => x.texte !== '-');
}
export function lireHtml(html) { const t = /<title[^>]*>([^<]{1,300})/i.exec(html)?.[1]; const l = lignesHtml(html); return enParties(t && !l.some(x => x.titre) ? [{ texte: lettres(t), titre: true }, ...l] : l, { formatNom: 'page web' }); }
export function lireEpub(zip) {
  const racine = /full-path\s*=\s*["']([^"']+)/.exec(zip.texte('META-INF/container.xml') || '')?.[1]; if (!racine || !zip.a(racine)) throw erreur('abime');
  if (zip.a('META-INF/encryption.xml') && zip.a('META-INF/rights.xml')) throw erreur('protege');
  const dossier = racine.includes('/') ? racine.slice(0, racine.lastIndexOf('/') + 1) : '', fichiers = new Map(), ordre = [];
  parcourir(zip.texte(racine), { ouvre(nom, a) { if (nom === 'item') fichiers.set(a('id'), a('href')); else if (nom === 'itemref') ordre.push(a('idref')); } });
  const l = []; let taille = 0;
  for (const id of ordre) { let h = String(fichiers.get(id) || '').split('#')[0]; try { h = decodeURIComponent(h); } catch { /* nom tel quel */ } const x = h && zip.texte(dossier + h); if (!x) continue; l.push(...lignesHtml(x)); if ((taille += x.length) > 40e6) break; }
  return enParties(l, { formatNom: 'livre EPUB' });
}

// ---------- .rtf ----------
export function lireRtf(b) {
  const s = b.toString('latin1'), out = [], win = new TextDecoder('windows-1252'), pile = []; let t = '', muet = false, saut = 1, passer = 0;
  const dire = x => { if (!muet) t += x; }, poser = () => { out.push({ texte: t, titre: false }); t = ''; };
  for (const m of s.matchAll(/\\'([\da-f]{2})|\\([a-z]{1,32})(-?\d{1,10})? ?|\\([^a-z])|([{}])|([^\\{}\r\n]+)/gi)) {
    if (m[5] === '{') pile.push([muet, saut]); else if (m[5] === '}') { [muet, saut] = pile.pop() || [false, 1]; passer = 0; }
    else if (m[1]) { if (passer) passer--; else dire(win.decode(Uint8Array.of(parseInt(m[1], 16)))); }
    else if (m[2]) {
      const c = m[2], n = Number(m[3]);
      if (/^(?:fonttbl|colortbl|stylesheet|info|pict|object|themedata|datastore|listtable|listoverridetable|rsidtbl|generator|xmlnstbl|latentstyles|fldinst|header[lrf]?|footer[lrf]?)$/.test(c)) muet = true;
      else if (c === 'par' || c === 'row' || c === 'sect' || c === 'page') { if (!muet) poser(); } else if (c === 'line') dire('\n'); else if (c === 'tab') dire('\t'); else if (c === 'cell') dire(' | ');
      else if (c === 'uc') saut = n || 0; else if (c === 'u') { dire(String.fromCharCode((n + 65536) % 65536)); passer = saut; }
      else if (c === 'bin') return enParties(out, { formatNom: 'RTF', avertissements: ['une image au milieu du fichier m’a arrêté'] });
      else dire({ rquote: '’', lquote: '‘', ldblquote: '“', rdblquote: '”', endash: '–', emdash: '–', bullet: '•' }[c] || '');
    } else if (m[4]) { if (m[4] === '*') muet = true; else dire({ '~': ' ', '_': '-', '\\': '\\', '{': '{', '}': '}' }[m[4]] || ''); }
    else { const x = m[6]; if (passer) { const k = Math.min(passer, x.length); passer -= k; dire(x.slice(k)); } else dire(b.includes(0x80) || /[\x80-\xff]/.test(x) ? win.decode(Buffer.from(x, 'latin1')) : x); }
  }
  poser(); return enParties(out, { formatNom: 'RTF' });
}

// ---------- Word et PowerPoint d'avant 2007 ----------
const flux = (b, nom) => { const c = createRequire(import.meta.url)('../tiers/sheetjs/xlsx.full.min.js').CFB, d = c.read(b, { type: 'buffer' }), f = c.find(d, nom); return f?.content?.length ? Buffer.from(f.content) : null; };
// Le texte d'un .doc est rangé en morceaux (la « table des pièces ») : on les remet dans l'ordre.
export function lireVieuxWord(b) {
  const d = flux(b, 'WordDocument'); if (!d || d.length < 0x1aa || d.readUInt16LE(0) !== 0xa5ec) throw erreur('ancien');
  const drapeaux = d.readUInt16LE(0x0a); if (drapeaux & 0x0100) throw erreur('protege');
  const table = flux(b, drapeaux & 0x0200 ? '1Table' : '0Table'), debut = d.readUInt32LE(0x1a2), long = d.readUInt32LE(0x1a6); if (!table || !long || debut + long > table.length) throw erreur('ancien');
  let i = debut; const fin = debut + long; while (i < fin && table[i] === 1) i += 3 + table.readUInt16LE(i + 1);
  if (table[i] !== 2) throw erreur('ancien');
  const n = (table.readUInt32LE(i + 1) - 4) / 12, cps = i + 5; if (!Number.isInteger(n) || n < 1 || cps + (n + 1) * 4 + n * 8 > table.length) throw erreur('ancien');
  const win = new TextDecoder('windows-1252'), corps = d.readUInt32LE(0x4c); let t = '';
  for (let k = 0; k < n && t.length < MAX_LETTRES; k++) {
    const lettres = table.readUInt32LE(cps + (k + 1) * 4) - table.readUInt32LE(cps + k * 4), fc = table.readUInt32LE(cps + (n + 1) * 4 + k * 8 + 2), serre = !!(fc & 0x40000000), ou = serre ? (fc & 0x3fffffff) / 2 : fc & 0x3fffffff;
    if (lettres < 0 || ou + lettres * (serre ? 1 : 2) > d.length) throw erreur('ancien');
    t += serre ? win.decode(d.subarray(ou, ou + lettres)) : d.toString('utf16le', ou, ou + lettres * 2);
  }
  t = t.slice(0, corps).replace(/\x13[^\x13\x14\x15]*\x14([^\x13\x15]*)\x15/g, '$1').replace(/\x13[^\x15]*\x15/g, ''); // un champ (date, lien) : seul son résultat se lit
  const l = t.replace(/\x07\x07/g, '\r').replace(/\x07/g, ' | ').replace(/\x0b/g, '\n').replace(/\x1e/g, '-').split(/[\r\x0c]/).map(x => ({ texte: x.replace(/[\x00-\x08\x0e-\x1f]/g, ''), titre: false }));
  return enParties(l, { formatNom: 'Word' });
}
export function lireVieuxPowerPoint(b) {
  const d = flux(b, 'PowerPoint Document'); if (!d) throw erreur('ancien');
  const win = new TextDecoder('windows-1252'), plan = [], diapos = [];
  // Un fichier .ppt est une suite de boîtes ; certaines en contiennent d'autres.
  const lire = (a, z, ou, prof) => {
    let nouveau = ou;
    while (a + 8 <= z) {
      const v = d.readUInt16LE(a), type = d.readUInt16LE(a + 2), l = d.readUInt32LE(a + 4), c = a + 8, f = Math.min(z, c + l);
      if (type === 1006) { const x = []; diapos.push(x); lire(c, f, x, prof + 1); }
      else if (type === 4080) { if (v >> 4 === 0) lire(c, f, plan, prof + 1); }
      else if (type === 1011 && ou === plan) plan.push(nouveau = []);
      else if (type === 4000 || type === 4008) { const x = type === 4000 ? d.toString('utf16le', c, f) : win.decode(d.subarray(c, f)); (Array.isArray(nouveau) && nouveau !== plan ? nouveau : null)?.push(...x.split(/[\r\n\x0b]/).map(plat).filter(y => y && !/^[*‹<]?#?[*›>]?$/.test(y))); }
      else if ((v & 15) === 15 && prof < 12 && type !== 1016 && type !== 1008) lire(c, f, ou, prof + 1);
      a = c + l;
    }
  };
  lire(0, d.length, null, 0);
  const total = Math.max(plan.length, diapos.length); if (!total) throw erreur('ancien');
  const unites = Array.from({ length: total }, (_, i) => { const l = [...new Set([...(plan[i] || []), ...(diapos[i] || [])])]; return { n: i + 1, lieu: `diapo ${i + 1}`, titre: (l[0] || '').slice(0, 120), paragraphes: l.map((texte, k) => ({ n: k + 1, texte })) }; });
  return { format: 'diapos', total, unites, images: [], avertissements: ['les images de cet ancien format ne sont pas lues'] };
}
