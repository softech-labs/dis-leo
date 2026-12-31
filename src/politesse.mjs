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
// « stp », « svp », « s'il te plaît » en fin de phrase (« montre les fichiers de cette discussion stp ? »).
const FIN_POLIE = /[\s,;]*(?:stp|svp|s.il te pla[iî]t|s.il vous pla[iî]t)\s*([?.!]*)\s*$/iu;
export const finPolie = t => { let s = String(t ?? ''), avant; do { avant = s; s = s.replace(FIN_POLIE, '$1'); } while (s !== avant); return s.trim(); };
// La commande seule : sans l'appel, ni la politesse du début, ni celle de la fin.
export const sansPolitesse = t => finPolie(debutPoli(t).reste);

// « Bonjour Léo, merci beaucoup », « parfait c'est exactement ça » : un remerciement et rien d'autre. Chaque mot doit être un mot de
// remerciement : « merci de trier mes mails » ou « super, et demain ? » restent des demandes. « Merci d'avance » seul n'en est pas un.
const MERCI = new Set('bonjour bonsoir salut coucou leo dis ok d accord oui ah oh bah ben bon merci mercii thanks beaucoup bien infiniment encore mille fois super parfait parfaitement genial top nickel impeccable cool bravo excellent formidable gentil gentille sympa tres trop vraiment c est exactement ca tout a fait toi vous pour ton votre aide s il te plait stp svp monsieur madame je remercie'.split(' '));
export function estMerci(texte) {
  // « J'ai 67 ans, je débute avec l'ordinateur. Merci beaucoup » : la personne se présente, puis remercie.
  const sansDebut = String(texte ?? '').normalize('NFC').replace(/^(?:[^.!?]*(?:\d+ ans|d[ée]bute|m[’' ]y connais pas)[^.!?]*[.!]\s+)+/iu, '');
  const n = sansDebut.normalize('NFD').replace(/\p{M}/gu, '').toLowerCase().replace(/[^\p{L}\p{N}]+/gu, ' ').trim().replace(/\bmerci d avance\b/g, '').replace(/\s+/g, ' ').trim();
  return n.length < 120 && n.split(' ').every(m => MERCI.has(m)) && (/\b(?:mercii?|remercie|thanks|bravo)\b/.test(n) || /^(?:(?:oui|ok|ah|super|leo|bonjour) )*(?:c est )?(?:super |genial )?(?:parfait|exactement ca|tout a fait ca)\b.*\b(?:parfait|ca)$/.test(n));
}

// Les petits mots qu'on met autour, selon le pays et l'humeur : « khoya », « du coup », « dis voir », « … deh », « … hein », « … là là ».
const TIC = String.raw`khoya|wakha|salam|pardon|sorry|please|hello|mon (?:fr[èe]re|vieux|gars|ami)|boy|faque|heille|ben l[àa]|adieu|dis voir|dis|allez|du coup|bah|ben|euh|bon|en fait|h[ée] l[ée]o|voil[àa]`;
const TIC_DEBUT = new RegExp(`^\\s*(?:(?:${TIC})(?:[\\s,.!]+))+(?=\\S+\\s)`, 'iu'), TIC_FIN = /(?:[\s,?!.…]*(?:🙏|😅|😂)+|[\s,]+(?:hein|deh|d[êe]h|ooh|rek|ts[ée]|ou bien|voil[àa] quoi|une fois|khoya|inchallah|l[àa] l[àa]|l[àa] m[êe]me|mon fr[èe]re|pardon))+[\s?!.…]*$/iu;
export const sansTics = t => { const s = String(t ?? '').replace(TIC_FIN, '').trim(), x = s.replace(TIC_DEBUT, ''); return x || s || String(t ?? ''); };
