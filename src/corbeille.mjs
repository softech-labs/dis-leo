// La corbeille de Léo : un dossier où il met de côté ce que tu lui demandes d'enlever (tout s'annule).
// L'ancien nom (du temps de « Mandat ») reste reconnu : on ne le fouille pas, et les annulations le retrouvent.
export const CORBEILLE = '_corbeille_leo';
export const ANCIENNES_CORBEILLES = ['_corbeille_mandat'];
export const CORBEILLES = [CORBEILLE, ...ANCIENNES_CORBEILLES];
