// Le début poli d'une demande (séance 25) : « Dis Léo, », « Léo : », « peux-tu », « stp », « je veux que tu »…
// On l'enlève avant de lire l'ordre lui-même (payer, rappeler, pirater…). Un seul endroit pour les trois garde-fous.

// « Dis Léo, » / « Léo : » / « Léo » en tête.
const APPEL = /^\s*(?:dis\s+)?l[ée]o(?:\s*[,:!]\s*|\s+)/iu;
// Formules de politesse ou de demande, répétables : « stp peux-tu », « s'il te plaît, tu peux »…
const POLI = /^(?:(?:est-ce que |est ce que )?(?:peux-tu|peux tu|tu peux|pourrais-tu|pourrais tu|tu pourrais|tu veux bien|veux-tu|stp|svp|s.il te pla[iî]t|s.il vous pla[iî]t|je veux que tu|je voudrais que tu|j.aimerais que tu|il faut que tu|merci de)\s*,?\s+)+/iu;

// Renvoie { reste, poli } : la phrase sans l'appel ni la politesse, et si une formule de demande a été enlevée.
export function debutPoli(texte) {
  const s = String(texte ?? '').normalize('NFC').trim().replace(APPEL, '');
  const m = POLI.exec(s);
  return { reste: m ? s.slice(m[0].length) : s, poli: !!m };
}
export const sansPolitesse = t => debutPoli(t).reste;
