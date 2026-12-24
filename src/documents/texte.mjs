// Lire un fichier texte (txt, md, code, journal…) : bons accents, même avec un vieil encodage Windows.
export function decoderTexte(b) {
  if (b[0] === 0xff && b[1] === 0xfe) return new TextDecoder('utf-16le').decode(b);
  if (b[0] === 0xfe && b[1] === 0xff) return new TextDecoder('utf-16be').decode(b);
  try { return new TextDecoder('utf-8', { fatal: true }).decode(b); } catch { return new TextDecoder('windows-1252').decode(b); }
}
export function lireTexte(octets) {
  const max = 5_000_000, coupe = octets.length > max, lignes = decoderTexte(coupe ? octets.subarray(0, max) : octets).split(/\r\n|\r|\n/);
  const paragraphes = [];
  lignes.forEach((t, i) => { if (t.trim()) paragraphes.push({ n: i + 1, texte: t.trimEnd() }); });
  return { format: 'texte', total: lignes.length, unites: [{ n: 1, lieu: '', titre: '', paragraphes }], images: [], avertissements: coupe ? ['fichier très long : je n’ai lu que le début'] : [] };
}
