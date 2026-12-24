// Séance 29 : lire PDF, Word, Excel, PowerPoint, CSV et images, avec de vrais fichiers (test/documents/, fabriqués pour l'essai).
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { dansLeTemps } from './aide-vitesse.mjs';
import { readFileSync, writeFileSync, mkdtempSync, mkdirSync, copyFileSync } from 'node:fs';
import { deflateRawSync } from 'node:zlib';
import { createRequire } from 'node:module';
import { createHash } from 'node:crypto';
import { join, dirname } from 'node:path';
import { tmpdir } from 'node:os';
import { fileURLToPath, pathToFileURL } from 'node:url';
import { Worker } from 'node:worker_threads';

const ICI = dirname(fileURLToPath(import.meta.url)), DOCS = join(ICI, 'documents'), TMP = mkdtempSync(join(tmpdir(), 'leo-docs-'));
process.env.DISLEO_DIR = join(TMP, 'etat'); mkdirSync(process.env.DISLEO_DIR, { recursive: true });
const L = await import('../src/documents/lecture.mjs'), P = await import('../src/documents/passages.mjs'), T = await import('../src/documents/tableur.mjs'), O = await import('../src/documents/ocr.mjs');
const { ouvrirZip } = await import('../src/documents/zip.mjs'), X = await import('../src/documents/xml.mjs');
const lire = n => L.lireDocument(join(DOCS, n));
const tout = d => d.unites.map(u => u.paragraphes.map(p => p.texte).join('\n'));
const refus = (n, code) => assert.rejects(lire(n), e => e.name === 'ErreurDocument' && e.code === code, `${n} → ${code}`);

// Une petite archive zip, faite à la main (pour les fichiers piégés).
function zip(fichiers, { taille } = {}) {
  const corps = [], table = []; let pos = 0;
  for (const [nom, contenu] of Object.entries(fichiers)) {
    const n = Buffer.from(nom), z = deflateRawSync(contenu), l = Buffer.alloc(30), c = Buffer.alloc(46);
    l.writeUInt32LE(0x04034b50, 0); l.writeUInt16LE(8, 8); l.writeUInt32LE(z.length, 18); l.writeUInt32LE(taille ?? contenu.length, 22); l.writeUInt16LE(n.length, 26);
    c.writeUInt32LE(0x02014b50, 0); c.writeUInt16LE(8, 10); c.writeUInt32LE(z.length, 20); c.writeUInt32LE(taille ?? contenu.length, 24); c.writeUInt16LE(n.length, 28); c.writeUInt32LE(pos, 42);
    corps.push(l, n, z); table.push(c, n); pos += 30 + n.length + z.length;
  }
  const t = Buffer.concat(table), f = Buffer.alloc(22); f.writeUInt32LE(0x06054b50, 0); f.writeUInt16LE(Object.keys(fichiers).length, 8); f.writeUInt16LE(Object.keys(fichiers).length, 10); f.writeUInt32LE(t.length, 12); f.writeUInt32LE(pos, 16);
  return Buffer.concat([...corps, t, f]);
}

test('PDF : chaque page garde son texte et son numéro, l’original ne change pas', async () => {
  const avant = createHash('sha256').update(readFileSync(join(DOCS, 'contrat.pdf'))).digest('hex'), d = await lire('contrat.pdf');
  assert.equal(d.format, 'pdf'); assert.equal(d.total, 3);
  assert.equal(d.unites[1].lieu, 'page 2'); assert.match(tout(d)[1], /Le loyer est de 185 000 FCFA par mois/);
  assert.equal(createHash('sha256').update(readFileSync(join(DOCS, 'contrat.pdf'))).digest('hex'), avant);
});

test('PDF scanné : les pages sont des images, lues sur le PC, même une page couchée', async () => {
  const d = await lire('scan.pdf');
  assert.deepEqual(d.attente.map(x => x.page), [1, 2]);
  assert.match(L.manques(d).join(' '), /les pages 1 et 2 : du texte en image, pas encore lu/);
  await L.lireLesImages(d);
  assert.match(tout(d)[0], /Total à payer : 96 500 FCFA/); assert.match(tout(d)[1], /Pénalité de retard : 2 % par mois/);
  assert.deepEqual(L.manques(d), []);
});

test('Word : titres, paragraphes, tableaux et images', async () => {
  const d = await lire('reglement.docx');
  const p = P.passages(d).find(x => /25 000/.test(x.texte));
  assert.equal(p.lieu, '« Article 1 – Inscription », paragraphes 2 à 3');
  assert.match(tout(d).join('\n'), /Yoga \| 10 000 FCFA/);
  await L.lireLesImages(d);
  const im = d.unites.at(-1); assert.match(im.lieu, /^image du paragraphe \d+$/); assert.match(im.paragraphes.map(x => x.texte).join('\n'), /96 500 FCFA/);
});

test('Excel (.xlsx et .xls) : cases, dates et pourcentages lisibles, calculs exacts sans compter la ligne « Total »', async () => {
  for (const n of ['ventes.xlsx', 'ventes.xls']) {
    const d = await lire(n); assert.deepEqual(d.tables.map(t => t.feuille), ['Ventes', 'Objectifs'], n);
    const l5 = d.tables[0].lignes.find(l => l.n === 5);
    assert.deepEqual([0, 1, 2, 3, 4].map(j => l5.c[j].t), ['04/01/2027', 'Awa', 'Yaoundé', '6 111', '3 %'], n);
    const c = T.calculer(d.tables[0], d.tables[0].lignes.filter(l => l.n > 1 && l.n < 42)).find(x => x.titre === 'Montant');
    assert.match(T.texteCalculs(d.tables[0]), new RegExp(`Colonne D \\(Montant\\) : 40 nombres, total ${T.nombreFr(c.somme)}`));
    const awa = T.calculsFiltres(d.tables[0], v => v === 'Awa');
    const vrai = d.tables[0].lignes.filter(l => l.c[1]?.t === 'Awa').reduce((s, l) => s + l.c[3].n, 0);
    assert.equal(awa.length, 1); assert.match(awa[0].texte, new RegExp(`total ${T.nombreFr(vrai)},`));
  }
});

test('CSV : vieux accents Windows, point-virgule, guillemets, nombres à la française', async () => {
  const [t] = (await lire('stock.csv')).tables;
  assert.deepEqual(t.entetes.map(e => e.titre), ['Produit', 'Quantité', 'Prix']);
  assert.equal(t.lignes[1].c[0].t, 'Savon à la crème'); assert.equal(t.lignes[1].c[2].n, 1250.5); assert.equal(t.lignes[3].c[0].t, 'Seau; grand');
});

test('PowerPoint : l’ordre des diapos, les notes de l’orateur et les images', async () => {
  const d = await lire('projet.pptx'); assert.equal(d.total, 4);
  assert.match(tout(d)[1], /Budget total : 4 200 000 FCFA/); assert.match(tout(d)[2], /Notes de l’orateur : Remercier la ville de Kribi\./);
  await L.lireLesImages(d); assert.equal(d.unites.at(-1).lieu, 'image de la diapo 4');
});

test('Images : le texte d’une photo de facture est lu ; une photo sans texte ne donne pas de faux texte', async () => {
  const d = await lire('facture.jpg'); await L.lireLesImages(d); assert.match(tout(d)[0], /Total à payer : 96 500 FCFA/);
  const p = await lire('photo.jpg'); await L.lireLesImages(p); assert.equal(tout(p)[0], ''); assert.equal(L.aDuTexte(p), false);
  assert.deepEqual(O.dimensions(readFileSync(join(DOCS, 'photo.jpg'))), [640, 420]);
  // Une photo de téléphone tournée (EXIF 6), dans les deux ordres d'octets.
  for (const le of [true, false]) {
    const e = Buffer.alloc(36); e.writeUInt16BE(0xffe1, 0); e.writeUInt16BE(34, 2); e.write('Exif\0\0', 4, 'latin1'); e.write(le ? 'II' : 'MM', 10, 'latin1');
    const u16 = (v, p) => le ? e.writeUInt16LE(v, p) : e.writeUInt16BE(v, p), u32 = (v, p) => le ? e.writeUInt32LE(v, p) : e.writeUInt32BE(v, p);
    u16(42, 12); u32(8, 14); u16(1, 18); u16(0x0112, 20); u16(3, 22); u32(1, 24); u16(6, 28);
    assert.equal(O.sensPhoto(Buffer.concat([Buffer.from([0xff, 0xd8]), e, Buffer.alloc(20)])), 6);
  }
});

test('Protégé, abîmé, ancien, vide, inconnu : Léo dit la vraie raison', async () => {
  await refus('protege.pdf', 'protege'); await refus('abime.docx', 'abime'); await refus('coupe.pdf', 'abime'); await refus('ancien.doc', 'ancien');
  writeFileSync(join(TMP, 'vide.pdf'), ''); await assert.rejects(L.lireDocument(join(TMP, 'vide.pdf')), { code: 'vide' });
  writeFileSync(join(TMP, 'faux.docx'), 'ceci n’est pas un document Word'); await assert.rejects(L.lireDocument(join(TMP, 'faux.docx')), { code: 'abime' });
  await assert.rejects(L.lireDocument(join(TMP, 'absent.pdf')), { code: 'absent' });
  // Office protégé par mot de passe : une boîte « OLE » qui contient EncryptedPackage.
  writeFileSync(join(TMP, 'secret.xlsx'), Buffer.concat([Buffer.from('d0cf11e0a1b11ae1', 'hex'), Buffer.alloc(500), Buffer.from('EncryptedPackage', 'utf16le'), Buffer.alloc(500)]));
  await assert.rejects(L.lireDocument(join(TMP, 'secret.xlsx')), { code: 'protege' });
  // Un PDF mal nommé est lu pour ce qu'il est.
  copyFileSync(join(DOCS, 'contrat.pdf'), join(TMP, 'contrat.docx')); assert.equal((await L.lireDocument(join(TMP, 'contrat.docx'))).format, 'pdf');
});

test('Une page détruite et une fin de fichier manquante : le reste est lu, et le trou est dit', async () => {
  const d = await lire('page-abimee.pdf'), m = L.manques(d).join(' ; ');
  assert.match(tout(d)[0], /CONTRAT/); assert.match(tout(d)[2], /24 mois/); assert.equal(tout(d)[1], '');
  assert.match(m, /la page 2 : abîmée/); assert.match(m, /coupé ou abîmé/);
});

test('Fichiers piégés : bombe zip, faux chemins, XML piégé', async () => {
  const bombe = zip({ 'word/document.xml': Buffer.alloc(90 * 1024 * 1024, 0x20) }, { taille: 10 });
  assert.ok(bombe.length < 200_000); writeFileSync(join(TMP, 'bombe.docx'), bombe);
  await assert.rejects(L.lireDocument(join(TMP, 'bombe.docx')), { code: 'trop-gros' });
  const feuille = zip({ 'xl/workbook.xml': Buffer.from('<workbook/>'), 'xl/worksheets/sheet1.xml': Buffer.alloc(90 * 1024 * 1024, 0x20) }, { taille: 10 });
  writeFileSync(join(TMP, 'bombe.xlsx'), feuille); await assert.rejects(L.lireDocument(join(TMP, 'bombe.xlsx')), { code: 'trop-gros' });
  // Une image « ../../ » ou externe n'est jamais cherchée hors de l'archive.
  const rels = '<Relationships><Relationship Id="rId1" Type="x/image" Target="../../../../etc/passwd"/><Relationship Id="rId2" Type="x/image" Target="https://pirate.example/a.png" TargetMode="External"/></Relationships>';
  const doc = '<w:document xmlns:w="w"><w:body><w:p><w:r><w:t>Bonjour &lt;b&gt; &amp;lt; &pirate;</w:t></w:r><a:blip r:embed="rId1"/><a:blip r:embed="rId2"/></w:p><w:p><w:r><w:rPr><w:vanish/></w:rPr><w:t>texte caché</w:t></w:r></w:p></w:body></w:document>';
  writeFileSync(join(TMP, 'liens.docx'), zip({ 'word/document.xml': Buffer.from(doc), 'word/_rels/document.xml.rels': Buffer.from(rels) }));
  const d = await L.lireDocument(join(TMP, 'liens.docx')); assert.equal(d.attente.length, 0); assert.equal(tout(d)[0], 'Bonjour <b> &lt; &pirate;');
  // Dix mille balises jamais fermées : lu en un instant.
  dansLeTemps(() => { let n = 0; X.parcourir('<a b="'.repeat(200_000), { ouvre: () => n++ }); X.parcourir('<a>'.repeat(300_000), { ouvre: () => n++ }); assert.ok(n >= 300_000); }, 3000, 'balises jamais fermées');
  assert.throws(() => ouvrirZip(Buffer.from('PK rien')), { code: 'abime' });
});

test('L’ouvrier n’a ni réseau, ni programme, ni écriture ; une lecture sans fin est arrêtée', async () => {
  const code = `import ${JSON.stringify(pathToFileURL(join(ICI, '..', 'src', 'documents', 'garde.mjs')).href)};
    import net, { connect } from 'node:net'; import { request } from 'node:https'; import { exec } from 'node:child_process'; import { writeFileSync } from 'node:fs'; import { writeFile } from 'node:fs/promises'; import { Worker, parentPort } from 'node:worker_threads';
    const essais = { fetch: () => fetch('http://127.0.0.1:9'), connect: () => connect(9), socket: () => new net.Socket().connect(9), https: () => request('https://x.example'), exec: () => exec('echo'), ecrire: () => writeFileSync('x', 'x'), promesse: () => writeFile('x', 'x'), fil: () => new Worker('x') }, r = {};
    for (const [k, f] of Object.entries(essais)) { try { await f(); r[k] = 'PASSÉ'; } catch (e) { r[k] = /^Bloqué/.test(e.message) ? 'bloqué' : e.message; } }
    parentPort.postMessage(r);`;
  const r = await new Promise((ok, ko) => { const w = new Worker(new URL('data:text/javascript,' + encodeURIComponent(code))); w.on('message', ok); w.on('error', ko); });
  assert.deepEqual([...new Set(Object.values(r))], ['bloqué'], JSON.stringify(r));
  copyFileSync(join(DOCS, 'guide-long.pdf'), join(TMP, 'lent.pdf')); await assert.rejects(L.lireDocument(join(TMP, 'lent.pdf'), { delai: 5 }), { code: 'lent' });
  const c = new AbortController(); c.abort(new Error('stop')); copyFileSync(join(DOCS, 'guide-long.pdf'), join(TMP, 'stop.pdf')); await assert.rejects(L.lireDocument(join(TMP, 'stop.pdf'), { signal: c.signal }), /stop/);
});

test('Long document : les bons passages tiennent dans un petit cerveau, avec la bonne page', async () => {
  const d = await lire('guide-long.pdf'); assert.equal(d.total, 120);
  const c = P.choisir(d, 'Où est le code du coffre des clés de secours ?', 2500);
  assert.ok(!c.tout); assert.ok(c.pris.reduce((s, p) => s + p.cout, 0) <= 2500); assert.ok(c.pris.some(p => p.lieu === 'page 87' && /bureau 412/.test(p.texte)));
  assert.deepEqual([...new Set(P.choisir(d, 'que dit la page 12 ?', 2500).pris.map(p => p.lieu))], ['page 12']);
  assert.equal(P.lieuDemande('page 500 ?', d).garde.length, 0);
  const r = P.parties(d, 2500, 5); assert.equal(r.blocs.length, 5); assert.equal(r.tout, false); assert.equal(r.blocs[0][0].lieu, 'page 1'); assert.equal(r.blocs.at(-1).at(-1).lieu, 'page 120');
});

test('Bibliothèques livrées : fichiers officiels, jamais modifiés, licences présentes', () => {
  const T = join(ICI, '..', 'src', 'tiers'), attendu = JSON.parse(readFileSync(join(T, 'empreintes.json'), 'utf8'));
  assert.ok(Object.keys(attendu).length >= 8);
  for (const [f, h] of Object.entries(attendu)) assert.equal(createHash('sha256').update(readFileSync(join(T, ...f.split('/')))).digest('hex'), h, f);
  const notice = readFileSync(join(ICI, '..', 'NOTICE'), 'utf8'); for (const n of ['PDF.js', 'SheetJS', 'Tesseract']) assert.ok(notice.includes(n), n);
});

test('Tableaux tordus : cases fusionnées, années en titre, « Total » vrai ou faux, tableaux empilés, durées', async () => {
  const X = createRequire(import.meta.url)('../src/tiers/sheetjs/xlsx.full.min.js'), wb = X.utils.book_new();
  const a = X.utils.aoa_to_sheet([['Région', 'Client', 2024, 2025], ['Nord', 'Awa', 10, 20], [null, 'Total Energies', 5, 5], [null, 'Paul', 1, 2], ['Total Nord', null, 16, 27], ['Sud', 'Léa', 4, 3], ['Total général', null, 20, 30]]); a['!merges'] = [{ s: { r: 1, c: 0 }, e: { r: 3, c: 0 } }];
  const b = X.utils.aoa_to_sheet([['Produit', 'Prix'], ['Pain', 200], ['Lait', 700], [], ['Dépense', 'Montant'], ['Loyer', 1000], ['Eau', '300'], ['Taxi', 50]]);
  const c = X.utils.aoa_to_sheet([['Jour', 'Heures', 'Taux'], ['lundi', 1.5625, .1], ['mardi', .5, .155]]); for (const x of ['B2', 'B3']) c[x].z = '[h]:mm'; for (const x of ['C2', 'C3']) c[x].z = '0.0%';
  const large = Array.from({ length: 120 }, (_, i) => `valeur numéro ${i}`), e = X.utils.aoa_to_sheet([large.map((_, i) => `Titre ${i}`), large, large]);
  for (const [f, n] of [[a, 'Ventes'], [b, 'Mixte'], [c, 'Temps'], [e, 'Large'], [X.utils.aoa_to_sheet([]), 'Vide']]) X.utils.book_append_sheet(wb, f, n);
  const f = join(TMP, 'tordu.xlsx'); writeFileSync(f, X.write(wb, { type: 'buffer', bookType: 'xlsx' })); const d = await L.lireDocument(f), t = n => d.tables.filter(x => x.feuille === n).map(x => T.texteCalculs(x));
  assert.match(t('Ventes')[0], /4 lignes de données/); assert.match(t('Ventes')[0], /Colonne C \(2024\) : 4 nombres, total 20,/); assert.match(t('Ventes')[0], /Colonne D \(2025\) : 4 nombres, total 30,/);
  assert.match(P.choisir(d, 'combien pour la région Nord ?', 2500).pris.find(x => /Région = Nord/.test(x.texte)).texte, /Colonne C \(2024\) : 3 nombres, total 16,/);
  assert.equal(t('Mixte').length, 2); assert.match(t('Mixte')[0], /total 900/); assert.match(t('Mixte')[1], /total 1 050.*1 case non comptée, écrite comme du texte \(B7\)/);
  assert.match(t('Temps')[0], /Colonne B \(Heures\) : 2 nombres, total 49 h 30/); assert.match(t('Temps')[0], /moyenne 12,75 %/);
  const k = P.lieuDemande('que contient la case DP2 de la feuille Large ?', d); assert.equal(k.garde.length, 1); assert.match(k.garde[0].texte, /DP2 valeur numéro 119/); assert.match(k.garde[0].entete, /DP = Titre 119/);
  assert.deepEqual(P.lieuDemande('la feuille Vide', d), { nom: 'Vide', feuille: true, garde: [] }); assert.equal(P.lieuDemande('le T1 2025', d), null);
});

test('CSV : nombres à l’anglaise, colonne unique, lignes « Total » ; Awa n’est pas Awa Ndiaye', () => {
  const calculs = c => T.texteCalculs(T.lireCsv(c).tables[0]);
  assert.match(calculs('Nom,Montant\nA,"1,200.50"\nB,"12,300.00"\n'), /total 13 500,5,/); assert.match(calculs('Nom,Montant\nA,"12,300"\nB,"1,200"\n'), /total 13 500,/);
  assert.match(calculs('Prix\n12,50\n13,50\n'), /Colonne A \(Prix\) : 2 nombres, total 26,/); assert.match(calculs('Nom;Prix\na;1.200,50\nb;2,5\n'), /total 1 203,/); assert.match(calculs('Nom;Prix\na;1 200 FCFA\nb;300 FCFA\n'), /total 1 500,/);
  assert.match(calculs('Année;Ventes\n2024;5\n2025;6\n'), /Colonne A \(Année\) : de 2024 à 2025\n/);
  const d = { nom: 'v.csv', format: 'tableur', unites: [], ...T.lireCsv('Vendeur;Montant\nAwa;10\nAwa Ndiaye;20\nAwa Ndiaye;30\n') };
  const l = P.choisir(d, 'combien pour Awa Ndiaye ?', 2500).pris.filter(x => /seulement les lignes/.test(x.texte)); assert.equal(l.length, 1); assert.match(l[0].texte, /total 50/);
});

test('Tableaux : points de milliers, négatifs de comptable, erreurs Excel, moyennes et totaux sans nom', () => {
  const calculs = c => T.texteCalculs(T.lireCsv(c).tables[0]);
  assert.match(calculs('Nom;Prix\na;1.250\nb;12.500\nc;3.000\n'), /total 16 750,/); assert.match(calculs('Nom;Poids\na;1.250\nb;12.500\n'), /pas de calcul, car « 1\.250 » peut se lire de deux façons/);
  assert.match(calculs('Nom;Solde\na;(150,00)\nb;50-\nc;300,00\n'), /3 nombres, total 100,/); assert.match(calculs('Nom;Montant\na;10\nb;#DIV/0!\nc;20\n'), /total 30,.*1 case sans nombre, non comptée \(B3 #DIV\/0!\)/);
  assert.match(calculs('Nom;Montant\na;10\nb;20\nMoyenne;15\n'), /sans la ligne de total ou de moyenne 4\).*\n.*total 30,/); assert.match(calculs('Nom;Montant\na;50\nb;100\n;150\n'), /total 150,/);
});

test('Les pages demandées avec des mots de tous les jours', () => {
  for (const [q, l] of [['l avant-derniere page', [119]], ['la premiere page', [1]], ['1ere page', [1]], ['p. 45', [45]], ['les 3 premieres pages', [1, 2, 3]], ['pages 4, 7 et 9', [4, 7, 9]], ['de la page 10 a la page 12', [10, 11, 12]], ['la 2e page', [2]], ['page 45 et 3 temoins', [45]]]) assert.deepEqual(P.pagesDemandees(q, 'pages?', 120)?.liste, l, q);
  assert.equal(P.pagesDemandees('combien de pages', 'pages?', 120), null);
});

// Un petit PDF écrit à la main : une page, une ligne de texte, un champ rempli et une case cochée.
const pdfFormulaire = () => {
  const o = ['<</Type/Catalog/Pages 2 0 R/AcroForm<</Fields[5 0 R 6 0 R]/DA(/F 10 Tf)/DR<</Font<</F 7 0 R>>>>>>>>', '<</Type/Pages/Kids[3 0 R]/Count 1>>', '<</Type/Page/Parent 2 0 R/MediaBox[0 0 400 400]/Contents 4 0 R/Resources<</Font<</F 7 0 R>>>>/Annots[5 0 R 6 0 R]>>',
    '<</Length 52>>stream\nBT /F 12 Tf 40 350 Td (Demande de logement) Tj ET     \nendstream', '<</Type/Annot/Subtype/Widget/FT/Tx/T(Nom du locataire)/V(Awa Ndiaye)/Rect[40 300 200 320]/P 3 0 R>>', '<</Type/Annot/Subtype/Widget/FT/Btn/T(Garage)/V/Oui/AS/Oui/Rect[40 260 60 280]/P 3 0 R/AP<</N<</Oui 8 0 R>>>>>>', '<</Type/Font/Subtype/Type1/BaseFont/Helvetica>>', '<</Type/XObject/Subtype/Form/BBox[0 0 20 20]/Length 0>>stream\n\nendstream'];
  let t = '%PDF-1.4\n'; const pos = []; o.forEach((x, i) => { pos.push(t.length); t += `${i + 1} 0 obj${x}endobj\n`; }); const debut = t.length;
  return Buffer.from(`${t}xref\n0 ${o.length + 1}\n0000000000 65535 f \n${pos.map(p => `${String(p).padStart(10, '0')} 00000 n \n`).join('')}trailer<</Size ${o.length + 1}/Root 1 0 R>>\nstartxref\n${debut}\n%%EOF`, 'latin1');
};
test('PDF : les champs remplis d’un formulaire sont lus ; Word : ses pages n’ont pas de numéro', async () => {
  const f = join(TMP, 'formulaire.pdf'); writeFileSync(f, pdfFormulaire()); const t = tout(await L.lireDocument(f))[0]; assert.match(t, /Demande de logement/); assert.match(t, /Champ rempli « Nom du locataire » : Awa Ndiaye/); assert.match(t, /« Garage » : coché/);
  const w = await lire('reglement.docx'); assert.equal(P.lieuDemande('la page 3', w).sansPages, true); assert.ok(P.lieuDemande('la première page', w).garde.length); assert.equal(P.lieuDemande('que dit la page 3 sur le yoga ?', w), null);
});

test('Un fichier qui se déplie trop : Léo arrête la lecture et reste vivant ; un zip avec deux fichiers du même nom est refusé', async () => {
  await assert.rejects(L.lireDocument(join(DOCS, 'ventes.xlsx'), { nom: 'ventes.xlsx', hausse: -1e12 }), e => e.code === 'trop-gros');
  const b = zip({ 'a.xml': Buffer.from('un'), 'b.xml': Buffer.from('deux') }), faux = Buffer.from(b.toString('latin1').replaceAll('b.xml', 'a.xml'), 'latin1'); assert.throws(() => ouvrirZip(faux), e => e.code === 'abime');
});

test('Les phrases d’erreur passent telles quelles : le masquage des mots de passe n’y touche pas', async () => {
  const { masquer } = await import('../src/memoire.mjs'), E = await import('../src/documents/erreurs.mjs');
  for (const t of Object.values(E.PHRASES)) { const p = `Je ne peux pas lire « a.pdf » : ${t}.`; assert.equal(masquer(p), p); }
});

test('Windows : le dossier donné à PDF.js finit toujours par « / », même écrit avec des « \\ »', async () => {
  const { adresseDossier } = await import('../src/documents/pdf.mjs');
  assert.equal(adresseDossier('C:\\Users\\a\\dis-leo\\src\\tiers\\pdfjs'), 'C:/Users/a/dis-leo/src/tiers/pdfjs/'); assert.equal(adresseDossier('/opt/leo/tiers/'), '/opt/leo/tiers/');
});
