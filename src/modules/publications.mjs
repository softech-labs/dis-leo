// Publications programmées : Léo prépare, tu dis oui sur la carte, Postiz publie à l'heure dite.
export const besoinReseau = true;
export async function preparer() { return []; }
export async function agir(carte) {
  const { programmer } = await import('../connecteurs.mjs');
  const d = carte.donnees;
  await programmer({ texte: d.texte, date: d.date, canaux: d.canaux });
  return { message: d.date ? `Programmé pour le ${new Date(d.date).toLocaleString('fr-FR', { dateStyle: 'medium', timeStyle: 'short' })} sur ${d.canaux.map(c => c.nom).join(', ')}.` : `Publié sur ${d.canaux.map(c => c.nom).join(', ')}.` };
}
