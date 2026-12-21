// Léo réfléchit avec l'IA quand une phrase n'est pas une demande simple.
// Il donne au cerveau : l'échange en cours, la décision qu'il vient de montrer, la liste numérotée
// des décisions en attente, ce qu'il sait de toi. Le cerveau peut demander trois « outils » :
//   CHOIX: a | b | c      → des boutons de réponse proposés sous le message
//   MONTRER: n            → montrer la décision n (jamais la valider : seul ton oui le fait)
//   CHERCHER: requête     → une recherche web, puis une 2e passe qui cite ses sources
// La boucle est courte (2 passes au plus) pour économiser les jetons.

const court = (t, n) => { t = String(t || '').replace(/\s+/g, ' ').trim(); return t.length > n ? t.slice(0, n - 1) + '…' : t; };

// Ce que l'IA renvoie : le texte pour toi, et les outils demandés (retirés du texte).
export function lireOutils(texte) {
  const out = { texte: '', choix: [], montrer: null, chercher: null };
  const garde = [];
  for (const ligne of String(texte || '').split('\n')) {
    const m = /^\s*\**\s*(CHOIX|MONTRER|CHERCHER)\s*\**\s*:\s*(.*)$/i.exec(ligne);
    if (!m) { garde.push(ligne); continue; }
    const [, outil, val] = m;
    const k = outil.toUpperCase();
    if (k === 'CHOIX') out.choix.push(...val.split('|').map(x => court(x.replace(/^[\s"«»-]+|[\s"«»]+$/g, ''), 40)).filter(Boolean));
    else if (k === 'MONTRER') { const n = parseInt(val, 10); if (n >= 1 && n <= 50) out.montrer = n; }
    else if (k === 'CHERCHER') { const q = court(val.replace(/^["«\s]+|["»\s]+$/g, ''), 160); if (q.length >= 3) out.chercher = q; }
  }
  out.choix = [...new Set(out.choix)].slice(0, 4);
  out.texte = garde.join('\n').replace(/\n{3,}/g, '\n\n').trim();
  return out;
}

// La consigne donnée au cerveau. decisions = [{titre, module}], carteEnCours = rang (1…) ou null.
export function consigne({ message, decisions = [], carteEnCours = null, moi = '', guide = '', web = '', echanges = '', peutChercher = true }) {
  const liste = decisions.slice(0, 12).map((d, i) => `${i + 1}. ${court(d.titre, 90)} (${d.module})${carteEnCours === i + 1 ? '  ← celle que tu viens de lui montrer' : ''}`).join('\n');
  return `Tu es Léo, l’assistant personnel de l’utilisateur dans l’application Dis Léo : chaleureux, direct, utile. Tu tiens une vraie conversation : tu te souviens de ce qui vient d’être dit et tu réponds à SA phrase, pas à un mot-clé.
- Réponds en français naturel, au même niveau de langage que lui (expressions familières ou locales comprises).
- Longueur adaptée : question simple → 1 à 3 phrases ; vraie question → réponse complète et structurée.
- Si sa phrase est ambiguë, pose UNE question courte et propose les réponses possibles en boutons.
- HONNÊTETÉ : tu ne peux qu’écrire une réponse. N’affirme JAMAIS avoir fait, envoyé, validé, installé ou programmé quoi que ce soit. Tu ne valides JAMAIS une décision : c’est lui qui dit « oui » ou clique.
- N’invente aucun fait, chiffre, nom ni lien. ${web ? 'Appuie-toi sur les résultats web et cite-les avec [1], [2].' : 'Si la réponse dépend de l’actualité ou d’un fait que tu n’as pas, dis-le.'}

Outils (une ligne chacun, tout à la fin, seulement si utile) :
CHOIX: réponse 1 | réponse 2 | réponse 3   ← boutons qu’il pourra toucher (4 au plus, courts)
MONTRER: n   ← pour lui montrer la décision n de la liste ci-dessous${peutChercher && !web ? '\nCHERCHER: requête   ← si tu as besoin d’une source web vérifiable pour répondre juste (rien d’autre dans ta réponse alors)' : ''}

${moi ? `Ce que tu sais de lui :\n${moi}\n\n` : ''}${echanges ? `L’échange en cours :\n${echanges}\n\n` : ''}${liste ? `Décisions qui l’attendent :\n${liste}\n\n` : 'Aucune décision ne l’attend.\n\n'}${guide}${web}Son message : ${message}`;
}

// La boucle : 1re passe ; si le cerveau demande une recherche, on cherche et on refait UNE passe.
// rediger(consigne) → texte|null ; chercher(requête) → [{titre, url, extrait}].
export async function reflechir(entree, { rediger, chercher }) {
  let web = entree.web || '', sources = entree.sources || [];
  let brut = await rediger(consigne({ ...entree, web, peutChercher: !!chercher }));
  if (!brut) return null;
  let o = lireOutils(brut);
  if (o.chercher && chercher && !web) {
    let res = [];
    try { res = (await chercher(o.chercher)) || []; } catch { res = []; }
    sources = res.filter(r => /^https?:\/\//i.test(r.url || '')).slice(0, 4);
    web = sources.length
      ? 'Résultats web (à citer avec [1], [2]) :\n' + sources.map((r, k) => `[${k + 1}] ${r.titre} — ${r.url}\n${court(r.extrait || '', 600)}`).join('\n') + '\n\n'
      : `Recherche web « ${o.chercher} » : aucun résultat utilisable. Dis-le honnêtement.\n\n`;
    brut = await rediger(consigne({ ...entree, web, peutChercher: false }));
    if (!brut) return null;
    o = lireOutils(brut);
  }
  // Les sources ne sont ajoutées que si la réponse les cite vraiment, et seulement celles citées.
  const citees = sources.map((r, k) => ({ ...r, n: k + 1 })).filter(r => new RegExp(`\\[${r.n}\\]`).test(o.texte));
  const texte = o.texte + (citees.length ? '\n\nSources :\n' + citees.map(r => `[${r.n}] ${r.titre} — ${r.url}`).join('\n') : '');
  return { texte, choix: o.choix, montrer: o.montrer };
}
