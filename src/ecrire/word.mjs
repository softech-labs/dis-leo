// Un papier de Léo en vrai fichier Word (.docx) : il s'ouvre dans Word, LibreOffice, Google Docs ou sur un téléphone.
// Seulement ce que les papiers utilisent : titres, gras, italique, listes, tableaux, retours à la ligne. Sans dépendance.
import { deflateRawSync } from 'node:zlib';

const TABLE = Array.from({ length: 256 }, (_, n) => { for (let k = 0; k < 8; k++) n = n & 1 ? 0xedb88320 ^ (n >>> 1) : n >>> 1; return n >>> 0; });
const crc = b => { let c = 0xffffffff; for (const o of b) c = TABLE[(c ^ o) & 255] ^ (c >>> 8); return (c ^ 0xffffffff) >>> 0; };
/** Une archive zip : [[nom, texte ou octets]]. */
export function faireZip(fichiers) {
  const corps = [], index = []; let ou = 0;
  for (const [nom, contenu] of fichiers) {
    const n = Buffer.from(nom), b = Buffer.from(contenu), z = deflateRawSync(b), t = Buffer.alloc(26);
    t.writeUInt16LE(20, 0); t.writeUInt16LE(0x0800, 2); t.writeUInt16LE(8, 4); t.writeUInt16LE(0, 6); t.writeUInt16LE(0x21, 8); // 1er janvier 1980 : le même papier donne le même fichier
    t.writeUInt32LE(crc(b), 10); t.writeUInt32LE(z.length, 14); t.writeUInt32LE(b.length, 18); t.writeUInt16LE(n.length, 22);
    corps.push(Buffer.from('PK\x03\x04', 'latin1'), t, n, z);
    const f = Buffer.alloc(14); f.writeUInt32LE(ou, 10);
    index.push(Buffer.from('PK\x01\x02\x14\x00', 'latin1'), t, f, n); ou += 30 + n.length + z.length;
  }
  const dir = Buffer.concat(index), fin = Buffer.alloc(18);
  fin.writeUInt16LE(fichiers.length, 4); fin.writeUInt16LE(fichiers.length, 6); fin.writeUInt32LE(dir.length, 8); fin.writeUInt32LE(ou, 12);
  return Buffer.concat([...corps, dir, Buffer.from('PK\x05\x06', 'latin1'), fin]);
}

// Les caractères interdits dans un XML sont retirés : un seul rend le fichier illisible pour Word.
const xml = t => String(t).replace(/[^\t\n\r\u0020-\uD7FF\uE000-\uFFFD\u{10000}-\u{10FFFF}]/gu, '').replace(/&/g, '&amp;').replace(/</g, '&lt;').replace(/>/g, '&gt;').replace(/"/g, '&quot;');
const morceau = (t, { gras, ital } = {}) => t.split(/(\[[^\]\[\n]{2,90}\])/).filter(Boolean).map(x => {
  const p = `${gras ? '<w:b/>' : ''}${ital ? '<w:i/>' : ''}${/^\[.*\]$/.test(x) ? '<w:shd w:val="clear" w:color="auto" w:fill="E4F0E6"/>' : ''}`; // une case vide se voit : fond vert pâle
  return `<w:r>${p ? `<w:rPr>${p}</w:rPr>` : ''}<w:t xml:space="preserve">${xml(x)}</w:t></w:r>`;
}).join('');
const ligne = (t, base = {}) => t.split(/(\*\*[^*]+\*\*|(?<![*\p{L}\d])\*[^*\s][^*]*\*(?![*\p{L}\d])|`[^`]+`)/u).filter(Boolean).map(x => /^\*\*.+\*\*$/.test(x) ? morceau(x.slice(2, -2), { ...base, gras: true }) : /^\*[^*].*\*$/.test(x) ? morceau(x.slice(1, -1), { ...base, ital: true }) : /^`.+`$/.test(x) ? morceau(x.slice(1, -1), base) : morceau(x, base)).join('');
const para = (l, style = '', pPr = '') => `<w:p>${style || pPr ? `<w:pPr>${style ? `<w:pStyle w:val="${style}"/>` : ''}${pPr}</w:pPr>` : ''}${l}</w:p>`;
const cellules = l => l.trim().replace(/^\||\|$/g, '').split(/(?<!\\)\|/).map(x => x.trim().replace(/\\\|/g, '|'));
function tableau(l) {
  const r = l.filter(x => !/^\s*\|?[\s:|-]+\|?\s*$/.test(x)).map(cellules), n = Math.max(...r.map(x => x.length)), large = Math.floor(9000 / n);
  const bords = ['top', 'left', 'bottom', 'right', 'insideH', 'insideV'].map(b => `<w:${b} w:val="single" w:sz="4" w:space="0" w:color="B8C4BA"/>`).join('');
  return `<w:tbl><w:tblPr><w:tblW w:w="${large * n}" w:type="dxa"/><w:tblBorders>${bords}</w:tblBorders><w:tblCellMar><w:left w:w="100" w:type="dxa"/><w:right w:w="100" w:type="dxa"/></w:tblCellMar></w:tblPr><w:tblGrid>${`<w:gridCol w:w="${large}"/>`.repeat(n)}</w:tblGrid>${r.map((c, i) => `<w:tr>${Array.from({ length: n }, (_, k) => `<w:tc><w:tcPr><w:tcW w:w="${large}" w:type="dxa"/>${i ? '' : '<w:shd w:val="clear" w:color="auto" w:fill="F1F5F1"/>'}</w:tcPr>${para(ligne(c[k] || '', { gras: !i }), '', '<w:spacing w:before="60" w:after="60"/>')}</w:tc>`).join('')}</w:tr>`).join('')}</w:tbl>${para('')}`;
}
function corps(md) {
  const L = String(md).replace(/\r/g, '').split('\n'), out = []; let texte = [];
  const vider = () => { if (texte.length) out.push(para(texte.map((t, i) => (i ? (/(?: {2}|\\)$/.test(texte[i - 1]) ? '<w:r><w:br/></w:r>' : morceau(' ')) : '') + ligne(t.replace(/(?:\s+|\\)$/, ''))).join(''))); texte = []; };
  for (let i = 0; i < L.length; i++) {
    const l = L[i], t = /^(#{1,6})\s+(.+)$/.exec(l), p = /^(\s*)(?:([-*+•])|(\d+)[.)])\s+(.*)$/.exec(l);
    if (/^\s*\|.*\|\s*$/.test(l)) { vider(); let j = i; while (j < L.length && /^\s*\|.*\|\s*$/.test(L[j])) j++; out.push(tableau(L.slice(i, j))); i = j - 1; }
    else if (t) { vider(); out.push(para(ligne(t[2].replace(/\s*#+\s*$/, '')), `Titre${Math.min(t[1].length, 3)}`)); }
    else if (p) { vider(); const g = 360 + Math.min(4, Math.floor(p[1].length / 2)) * 360; out.push(para(morceau(p[2] ? '•' : `${p[3]}.`) + '<w:r><w:tab/></w:r>' + ligne(p[4]), '', `<w:tabs><w:tab w:val="left" w:pos="${g}"/></w:tabs><w:spacing w:after="60"/><w:ind w:left="${g}" w:hanging="360"/>`)); }
    else if (/^\s*(?:-{3,}|\*{3,}|_{3,})\s*$/.test(l)) { vider(); out.push(para('', '', '<w:pBdr><w:bottom w:val="single" w:sz="4" w:space="1" w:color="B8C4BA"/></w:pBdr>')); }
    else if (!l.trim()) vider();
    else texte.push(l.replace(/^>\s?/, ''));
  }
  vider(); return out.join('');
}
const W = 'xmlns:w="http://schemas.openxmlformats.org/wordprocessingml/2006/main"', TETE = '<?xml version="1.0" encoding="UTF-8" standalone="yes"?>\n';
const titre = (n, taille, avant) => `<w:style w:type="paragraph" w:styleId="Titre${n}"><w:name w:val="heading ${n}"/><w:basedOn w:val="Normal"/><w:next w:val="Normal"/><w:qFormat/><w:pPr><w:keepNext/><w:spacing w:before="${avant}" w:after="80"/><w:outlineLvl w:val="${n - 1}"/></w:pPr><w:rPr><w:b/><w:sz w:val="${taille}"/></w:rPr></w:style>`;
/** Le Markdown d'un papier → les octets d'un .docx */
export const enWord = md => faireZip([
  ['[Content_Types].xml', TETE + '<Types xmlns="http://schemas.openxmlformats.org/package/2006/content-types"><Default Extension="rels" ContentType="application/vnd.openxmlformats-package.relationships+xml"/><Default Extension="xml" ContentType="application/xml"/><Override PartName="/word/document.xml" ContentType="application/vnd.openxmlformats-officedocument.wordprocessingml.document.main+xml"/><Override PartName="/word/styles.xml" ContentType="application/vnd.openxmlformats-officedocument.wordprocessingml.styles+xml"/></Types>'],
  ['_rels/.rels', TETE + '<Relationships xmlns="http://schemas.openxmlformats.org/package/2006/relationships"><Relationship Id="rId1" Type="http://schemas.openxmlformats.org/officeDocument/2006/relationships/officeDocument" Target="word/document.xml"/></Relationships>'],
  ['word/_rels/document.xml.rels', TETE + '<Relationships xmlns="http://schemas.openxmlformats.org/package/2006/relationships"><Relationship Id="rId1" Type="http://schemas.openxmlformats.org/officeDocument/2006/relationships/styles" Target="styles.xml"/></Relationships>'],
  ['word/styles.xml', TETE + `<w:styles ${W}><w:docDefaults><w:rPrDefault><w:rPr><w:rFonts w:ascii="Calibri" w:hAnsi="Calibri" w:cs="Calibri"/><w:sz w:val="22"/><w:lang w:val="fr-FR"/></w:rPr></w:rPrDefault><w:pPrDefault><w:pPr><w:spacing w:after="120" w:line="252" w:lineRule="auto"/></w:pPr></w:pPrDefault></w:docDefaults><w:style w:type="paragraph" w:default="1" w:styleId="Normal"><w:name w:val="Normal"/></w:style>${titre(1, 36, 0)}${titre(2, 26, 180)}${titre(3, 24, 200)}</w:styles>`],
  ['word/document.xml', TETE + `<w:document ${W}><w:body>${corps(md)}<w:sectPr><w:pgSz w:w="11906" w:h="16838"/><w:pgMar w:top="1134" w:right="1304" w:bottom="1134" w:left="1304" w:header="567" w:footer="567" w:gutter="0"/></w:sectPr></w:body></w:document>`],
]);
