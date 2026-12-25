// Les raisons, en français simple, pour lesquelles Léo ne peut pas lire un document (en entier ou pas du tout).
// code : 'protege' | 'abime' | 'vide' | 'inconnu' | 'ancien' | 'trop-gros' | 'lent' | 'absent'
export class ErreurDocument extends Error {
  constructor(code, message) { super(message); this.name = 'ErreurDocument'; this.code = code; }
}
export const PHRASES = {
  protege: 'il est protégé par un mot de passe. Ouvre-le toi-même, refais-en une copie sans protection, puis donne-moi la copie. Garde le mot de passe pour toi',
  abime: 'il est abîmé : je n’arrive pas à l’ouvrir. Essaie de le télécharger ou de l’enregistrer à nouveau',
  vide: 'il est vide',
  inconnu: 'je ne connais pas ce type de fichier',
  ancien: 'c’est un très vieux format que je ne connais pas. Ouvre-le, puis « Enregistrer sous » au format récent (.docx ou .pptx), et redonne-le-moi',
  'trop-gros': 'il est trop gros pour moi',
  lent: 'il est trop long à ouvrir : j’ai arrêté pour ne pas bloquer ton PC',
  absent: 'je ne le trouve plus à sa place',
};
export const erreur = (code, message) => new ErreurDocument(code, message || PHRASES[code] || PHRASES.abime);
