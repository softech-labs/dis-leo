// Séance 9 : ranger le PC plus sûr (dossiers interdits, OneDrive, fichier ouvert, corbeille, annulation, vrais doublons).
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { mkdtempSync, mkdirSync, writeFileSync, existsSync, readFileSync, symlinkSync, rmSync } from 'node:fs';
import { join } from 'node:path';
import { tmpdir } from 'node:os';

const TMP = mkdtempSync(join(tmpdir(), 'leo-pc-sur-'));
process.env.HOME = process.env.USERPROFILE = join(TMP, 'maison');
process.env.MANDAT_DIR = join(TMP, 'etat'); process.env.MANDAT_RESEAU = 'hors-ligne';
delete process.env.DISLEO_DIR;
mkdirSync(process.env.MANDAT_DIR, { recursive: true });
writeFileSync(join(process.env.MANDAT_DIR, 'config.json'), JSON.stringify({ ia: { fournisseur: 'aucune' } }));

const G = await import('../src/garde-fous.mjs');
const F = await import('../src/fichiers.mjs');
const pc = await import('../src/modules/pc.mjs');
const rangement = await import('../src/modules/rangement.mjs');
const { annulerDernier, historique } = await import('../src/annuler.mjs');
const { CORBEILLE } = await import('../src/corbeille.mjs');

const MO = 1024 * 1024;
const erreur = code => Object.assign(new Error(code), { code });
const dossier = nom => { const d = join(TMP, nom); mkdirSync(d, { recursive: true }); return d; };
const WIN = { plateforme: 'win32', maison: 'C:\\Users\\Awa', env: { SystemRoot: 'C:\\Windows', ProgramFiles: 'C:\\Program Files', 'ProgramFiles(x86)': 'C:\\Program Files (x86)', ProgramData: 'C:\\ProgramData', APPDATA: 'C:\\Users\\Awa\\AppData\\Roaming' } };

test('1. Dossiers interdits : Windows simulé (casse, / ou \\, \\\\?\\), Linux, dossier de Léo', () => {
  for (const c of ['C:\\Windows', 'c:/windows/System32', 'C:\\Program Files\\App', 'C:\\PROGRAM FILES (X86)', 'C:\\ProgramData\\x',
    'C:\\Users\\Awa\\AppData\\Local\\Temp\\x', 'D:\\', 'C:', '\\\\?\\C:\\Windows\\System32', 'D:\\Windows', 'C:\\Users\\Awa\\.disleo\\pieces'])
    assert.ok(G.dossierInterdit(c, WIN), 'devrait être interdit : ' + c);
  for (const c of ['C:\\Users\\Awa\\Downloads', 'c:/users/awa/Desktop/Windows', 'D:\\Films'])
    assert.equal(G.dossierInterdit(c, WIN), null, 'devrait être permis : ' + c);
  assert.match(G.dossierInterdit('C:\\WINDOWS\\system32', WIN), /système/);
  for (const c of ['/etc', '/usr/bin', '/', '/System/Library']) assert.ok(G.dossierInterdit(c, { plateforme: 'linux', maison: '/home/awa', leo: [] }), c);
  assert.match(G.dossierInterdit(join(process.env.MANDAT_DIR, 'x')), /Léo/);
  assert.equal(G.dossierInterdit(dossier('Telechargements')), null);
});

test('1. preparer refuse un dossier système (/etc, ou C:\\Windows sous Windows) ; agir revérifie après le oui', async () => {
  const win = process.platform === 'win32';
  const sys = win ? (process.env.SystemRoot || 'C:\\Windows') : '/etc';
  const fichier = win ? join(sys, 'win.ini') : '/etc/hostname';
  await assert.rejects(pc.preparer({ dossier: sys }), /Je ne touche pas à ce dossier/);
  await assert.rejects(rangement.preparer({ dossier: sys }), /Je ne touche pas à ce dossier/);
  await assert.rejects(rangement.preparer({ dossier: process.env.MANDAT_DIR }), /dossier de Léo/);
  if (!win) { // un raccourci (lien symbolique) vers /etc ; sous Windows, créer un lien demande des droits
    const lien = join(TMP, 'raccourci-etc');
    try { symlinkSync('/etc', lien); await assert.rejects(rangement.preparer({ dossier: lien }), /système/); } catch (e) { if (e.code !== 'EPERM') throw e; }
  }
  await assert.rejects(pc.agir({ titre: 't', donnees: { racine: sys, deplacer: [fichier] } }), /Je ne touche pas/);
  await assert.rejects(rangement.agir({ titre: 't', donnees: { racine: sys, mouvements: [{ de: fichier, vers: join(sys, 'x', 'f') }] } }), /Je ne touche pas/);
});

test('2. OneDrive : jamais lu pour l’empreinte, et la carte le dit', async () => {
  const d = dossier('analyse-onedrive');
  mkdirSync(join(d, 'OneDrive'), { recursive: true });
  const gros = Buffer.alloc(MO + 10, 7);
  writeFileSync(join(d, 'video.mp4'), gros); writeFileSync(join(d, 'video (2).mp4'), gros);
  writeFileSync(join(d, 'OneDrive', 'cours.pdf'), Buffer.alloc(MO + 20, 1)); writeFileSync(join(d, 'OneDrive', 'cours (2).pdf'), Buffer.alloc(MO + 20, 1));
  const lus = [];
  const cartes = await pc.preparer({ dossier: d, lire: async c => { lus.push(c); return G.empreinte(c); } });
  assert.ok(lus.length === 2 && lus.every(c => !/OneDrive/.test(c)), 'aucun fichier OneDrive lu : ' + lus.join(' | '));
  assert.equal(cartes.length, 1);
  assert.match(cartes[0].resume, /2 fichier\(s\) OneDrive non analysés/);
  assert.ok(G.estOneDrive('E:\\Cloud\\Perso\\a.pdf', { env: { OneDrive: 'E:\\Cloud' }, plateforme: 'win32' }));
  assert.ok(G.estOneDrive('C:\\Users\\Awa\\OneDrive - Société\\b.pdf', { env: {} }));
  assert.ok(!G.estOneDrive('C:\\Users\\Awa\\Documents\\OneDriveNotes.txt', { env: {} }));
});

test('3 + 6. Fichier ouvert au milieu d’un lot : les autres bougent, tout est noté, « annule » ramène les autres', async () => {
  const d = dossier('lot-pc');
  const noms = ['a.bin', 'b.bin', 'c.bin'];
  for (const n of noms) writeFileSync(join(d, n), n);
  const carte = { titre: 'Lot pc', donnees: { racine: d, deplacer: noms.map(n => join(d, n)) } };
  const { deplacer } = await import('../src/annuler.mjs');
  const r = await pc.agir(carte, { deplacer: async (de, vers) => { if (de.endsWith('b.bin')) throw erreur('EBUSY'); return deplacer(de, vers); } });
  assert.equal(r.nonDeplaces.length, 1);
  assert.match(r.message, /« b\.bin » \(fichier ouvert dans un autre programme/);
  assert.ok(r.aVerifier);
  assert.ok(!existsSync(join(d, 'a.bin')) && existsSync(join(d, 'b.bin')) && !existsSync(join(d, 'c.bin')));
  assert.equal(historique()[0].mouvements.length, 2, 'les fichiers déjà déplacés sont notés');
  const a = await annulerDernier();
  assert.equal(a.ok, 2);
  assert.ok(noms.every(n => existsSync(join(d, n))));

  // Rangement : même chose
  const r2 = dossier('lot-rangement');
  for (const n of ['x.pdf', 'y.pdf', 'z.pdf']) writeFileSync(join(r2, n), n);
  const plan = ['x.pdf', 'y.pdf', 'z.pdf'].map(n => ({ de: join(r2, n), vers: join(r2, 'Documents', n) }));
  const res = await rangement.agir({ titre: 'Lot rangement', donnees: { racine: r2, mouvements: plan } },
    { deplacer: async (de, vers) => { if (de.endsWith('y.pdf')) throw erreur('EPERM'); return deplacer(de, vers); } });
  assert.equal(res.nonDeplaces.length, 1);
  assert.ok(existsSync(join(r2, 'Documents', 'x.pdf')) && existsSync(join(r2, 'y.pdf')));
  await annulerDernier();
  assert.ok(['x.pdf', 'y.pdf', 'z.pdf'].every(n => existsSync(join(r2, n))));
});

test('6. Annulation partielle : ce qui ne peut pas revenir reste noté, on peut redire « annule »', async () => {
  const d = dossier('annule-partiel');
  writeFileSync(join(d, 'p.txt'), 'p'); writeFileSync(join(d, 'q.txt'), 'q');
  await pc.agir({ titre: 'Partiel', donnees: { racine: d, deplacer: [join(d, 'p.txt'), join(d, 'q.txt')] } });
  writeFileSync(join(d, 'q.txt'), 'nouveau'); // la place est prise
  const a = await annulerDernier();
  assert.equal(a.ok, 1);
  assert.match(a.message, /« q\.txt » \(un autre fichier a pris sa place\).*redis « annule »/);
  assert.equal(historique()[0].titre, 'Partiel');
  assert.equal(historique()[0].mouvements.length, 1);
  rmSync(join(d, 'q.txt'));
  const b = await annulerDernier();
  assert.equal(b.ok, 1);
  assert.equal(readFileSync(join(d, 'q.txt'), 'utf8'), 'q');
});

test('4. Deux passages le même jour : rien n’est écrasé dans la corbeille de Léo', async () => {
  const d = dossier('double-passage');
  const jour = new Date().toISOString().slice(0, 10);
  writeFileSync(join(d, 'gros.iso'), 'premier');
  await pc.agir({ titre: '1', donnees: { racine: d, deplacer: [join(d, 'gros.iso')] } });
  writeFileSync(join(d, 'gros.iso'), 'second');
  const r = await pc.agir({ titre: '2', donnees: { racine: d, deplacer: [join(d, 'gros.iso')] } });
  assert.equal(readFileSync(join(d, CORBEILLE, jour, 'gros.iso'), 'utf8'), 'premier');
  assert.equal(readFileSync(join(d, CORBEILLE, jour, 'gros (2).iso'), 'utf8'), 'second');
  assert.deepEqual(r.faits, [join(CORBEILLE, jour, 'gros (2).iso')]);
});

test('5. « Est dedans » : pas de faux préfixe, casse Windows comprise', async () => {
  assert.ok(!G.estDans('/tmp/x/Telech', '/tmp/x/Telechargements2/f'));
  assert.ok(G.estDans('C:\\Users\\Awa\\Downloads', 'c:/users/awa/DOWNLOADS/f.pdf', 'win32'));
  assert.ok(!G.estDans('C:\\Users\\Awa\\Downloads', 'C:\\Users\\Awa\\Downloads2\\f.pdf', 'win32'));
  assert.ok(!G.estDans('/a/b', '/a/b/../c'));
  const base = dossier('Telech'), voisin = dossier('Telechargements2');
  writeFileSync(join(voisin, 'secret.txt'), 's');
  const r = await rangement.agir({ titre: 'Voisin', donnees: { racine: base, mouvements: [{ de: join(voisin, 'secret.txt'), vers: join(base, 'Documents', 'secret.txt') }] } });
  assert.ok(existsSync(join(voisin, 'secret.txt')), 'le dossier voisin n’est pas touché');
  assert.match(r.message, /hors du dossier choisi/);
  await assert.rejects(pc.agir({ titre: 'v', donnees: { racine: base, deplacer: [join(voisin, 'secret.txt')] } }), /hors du dossier/);
});

test('7. Vrais doublons : même nom + même taille mais contenu différent = pas une copie', async () => {
  const d = dossier('faux-doublons');
  writeFileSync(join(d, 'facture.pdf'), 'AAAA'); writeFileSync(join(d, 'facture (2).pdf'), 'BBBB');
  writeFileSync(join(d, 'cv.pdf'), 'pareil'); writeFileSync(join(d, 'cv - Copie.pdf'), 'pareil');
  const liste = await Promise.all(['facture.pdf', 'facture (2).pdf', 'cv.pdf', 'cv - Copie.pdf'].map(n => F.infos(join(d, n))));
  assert.equal(F.doublons, undefined, 'l’ancienne comparaison au nom a disparu');
  const surs = await F.doublonsSurs(liste);
  assert.equal(surs.length, 1);
  assert.deepEqual(surs[0].map(f => f.nom).sort(), ['cv - Copie.pdf', 'cv.pdf']);
  // > 2 Go et OneDrive : jamais lus
  const lus = [];
  const g = await F.doublonsSurs([{ chemin: '/x/a.mkv', taille: 3 * 1024 ** 3 }, { chemin: '/x/b.mkv', taille: 3 * 1024 ** 3 },
    { chemin: '/u/OneDrive/c.pdf', taille: 10 }, { chemin: '/u/OneDrive/d.pdf', taille: 10 }], { lire: async c => { lus.push(c); return 'h'; } });
  assert.equal(g.length, 0); assert.equal(lus.length, 0); assert.equal(g.nonAnalyses.length, 4);
  assert.deepEqual(g.nonAnalyses.map(n => !!n.onedrive), [false, false, true, true], 'OneDrive : champ structuré, pas le texte');
});

test('8. Chemin trop long (ENAMETOOLONG) : signalé, pas de plantage', async () => {
  const d = dossier('chemin-long');
  writeFileSync(join(d, 'long.txt'), 'l'); writeFileSync(join(d, 'court.txt'), 'c');
  const { deplacer } = await import('../src/annuler.mjs');
  const r = await pc.agir({ titre: 'Long', donnees: { racine: d, deplacer: [join(d, 'long.txt'), join(d, 'court.txt')] } },
    { deplacer: async (de, vers) => { if (de.endsWith('long.txt')) throw erreur('ENAMETOOLONG'); return deplacer(de, vers); } });
  assert.match(r.message, /« long\.txt » \(chemin trop long pour Windows\)/);
  assert.ok(existsSync(join(d, 'long.txt')) && !existsSync(join(d, 'court.txt')));
  const r2 = await rangement.agir({ titre: 'Long2', donnees: { racine: d, mouvements: [{ de: join(d, 'long.txt'), vers: join(d, 'Documents', 'long.txt') }] } },
    { deplacer: async () => { throw erreur('ENAMETOOLONG'); } });
  assert.equal(r2.nonDeplaces[0].raison, 'chemin trop long pour Windows');
  await annulerDernier(); // remet court.txt
  assert.ok(existsSync(join(d, 'court.txt')));
});

test('9. Carte doublon : dit que le contenu est vérifié et que les fichiers de moins de 1 Mo ne sont pas comparés', async () => {
  const d = dossier('carte-doublon');
  writeFileSync(join(d, 'a.iso'), Buffer.alloc(2 * MO, 1)); writeFileSync(join(d, 'a (2).iso'), Buffer.alloc(2 * MO, 1));
  writeFileSync(join(d, 'petit.txt'), 'p'); writeFileSync(join(d, 'petit (2).txt'), 'p');
  const cartes = await pc.preparer({ dossier: d });
  const dbl = cartes.filter(c => c.cle.startsWith('doublon:'));
  assert.equal(dbl.length, 1, 'les petits fichiers ne font pas de carte');
  assert.match(dbl[0].resume, /Contenu identique, vérifié/);
  assert.match(dbl[0].resume, /moins de 1 Mo/);
});

test('10. « range / classe / trie mes téléchargements » = rangement, pas « faire de la place »', async () => {
  const { comprendre } = await import('../src/comprendre.mjs');
  for (const t of ['range mes téléchargements', 'classe mes téléchargements', 'trie mes fichiers', 'trier mes téléchargements', 'range mon dossier', 'classe mes fichiers'])
    assert.equal(comprendre(t).meilleure.id, 'rangement', t);
  for (const t of ['fais de la place dans mes téléchargements', 'nettoie mes téléchargements', 'supprime les doublons'])
    assert.equal(comprendre(t).meilleure.id, 'pc', t);
  assert.equal(comprendre('trie mes mails').meilleure.id, 'mails');
});

test('11. Carte doublon : au moment d’agir, chaque copie est revérifiée (définitif et corbeille)', async () => {
  const d = dossier('reverif');
  const ecrireCopies = () => { for (const n of ['a.iso', 'a (2).iso', 'a (3).iso']) writeFileSync(join(d, n), Buffer.alloc(2 * MO, 1)); };
  ecrireCopies();
  const prendre = async () => (await pc.preparer({ dossier: d })).find(c => c.cle.startsWith('doublon:'));
  let carte = await prendre();
  assert.ok(carte.donnees.garder && carte.donnees.empreinte, 'la carte note l’original et l’empreinte');
  const [c1, c2] = carte.donnees.deplacer;
  writeFileSync(c1, Buffer.alloc(2 * MO, 9)); // copie modifiée après la carte
  const r = await pc.agir({ ...carte, choix: 'definitif', confirme: true });
  assert.ok(existsSync(c1), 'la copie modifiée n’est JAMAIS effacée');
  assert.ok(!existsSync(c2), 'la vraie copie est effacée');
  assert.match(r.message, /1 fichier\(s\) supprimé\(s\) définitivement/);
  assert.match(r.message, /modifié depuis la carte/);

  // Corbeille de Léo : même revérification.
  ecrireCopies(); carte = await prendre();
  writeFileSync(carte.donnees.deplacer[0], 'autre chose');
  const r2 = await pc.agir({ ...carte, choix: 'corbeille-leo' });
  assert.ok(existsSync(carte.donnees.deplacer[0]));
  assert.equal(r2.faits.length, 1);
  await annulerDernier();

  // L’original gardé a changé (ou a disparu) : on ne touche à aucune copie.
  ecrireCopies(); carte = await prendre();
  writeFileSync(carte.donnees.garder, 'modifié');
  const r3 = await pc.agir({ ...carte, choix: 'definitif', confirme: true });
  assert.match(r3.message, /je devais garder a changé ou a disparu/);
  assert.ok(carte.donnees.deplacer.every(f => existsSync(f)));
  rmSync(carte.donnees.garder);
  const r4 = await pc.agir({ ...carte, choix: 'corbeille-leo' });
  assert.match(r4.message, /je ne touche à aucune copie/);
  assert.ok(carte.donnees.deplacer.every(f => existsSync(f)));

  // Ancienne carte (faite avant la séance 9) sans original noté : on refuse, même si l’original a disparu.
  ecrireCopies(); carte = await prendre();
  const { garder, empreinte, ...ancien } = carte.donnees;
  rmSync(garder);
  const r5 = await pc.agir({ ...carte, donnees: ancien, choix: 'definitif', confirme: true });
  assert.match(r5.message, /trop ancienne/);
  assert.ok(carte.donnees.deplacer.every(f => existsSync(f)), 'aucune copie supprimée');
  ecrireCopies();
  const r6 = await pc.agir({ cle: 'doublons-choisis:x', titre: 't', choix: 'definitif', confirme: true, donnees: { racine: d, deplacer: [join(d, 'a (2).iso')] } });
  assert.match(r6.message, /trop ancienne/);
  assert.ok(existsSync(join(d, 'a (2).iso')));
});

test('12. Windows simulé : chemins réseau, d’appareil et flux cachés NTFS refusés', () => {
  for (const [c, raison] of [
    ['\\\\serveur\\partage\\Downloads', /réseau/], ['//serveur/partage', /réseau/], ['\\\\localhost\\C$\\Users\\Awa', /réseau/],
    ['\\\\?\\C:', /racine/], ['\\\\?\\C:\\', /racine/],
    ['\\\\?\\UNC\\serveur\\partage', /réseau/], ['\\\\.\\PhysicalDrive0', /appareil/], ['\\\\.\\C:\\Users\\Awa', /appareil/],
    ['\\\\?\\GLOBALROOT\\Device\\HarddiskVolumeShadowCopy1', /appareil/], ['\\\\?\\Volume{1234}\\', /appareil/],
    ['C:\\Users\\Awa\\Downloads\\a.txt:secret', /flux/], ['C:\\Users\\Awa\\Downloads\\a.txt::$DATA', /flux/], ['C:\\Users\\Awa\\Down:loads', /flux/],
  ]) assert.match(G.dossierInterdit(c, WIN) || '', raison, 'devrait être refusé : ' + c);
  assert.equal(G.dossierInterdit('\\\\?\\C:\\Users\\Awa\\Downloads', WIN), null, 'chemin long permis');
  assert.equal(G.dossierInterdit('C:\\Users\\Awa\\Downloads\\a.txt', WIN), null);
  assert.ok(!G.estDans('C:\\Users\\Awa', '\\\\?\\GLOBALROOT\\Users\\Awa\\x', 'win32'));
  assert.ok(!G.estDans('C:\\Users\\Awa', '\\\\localhost\\C$\\Users\\Awa\\x', 'win32'));
  assert.ok(G.estDans('C:\\Users\\Awa', '\\\\?\\C:\\Users\\Awa\\x', 'win32'));
  assert.equal(G.cheminSpecial('/home/awa/a:b', 'linux'), null, 'sous Linux, « : » est un caractère normal');
});
