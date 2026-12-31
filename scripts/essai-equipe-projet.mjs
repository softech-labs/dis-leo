// Le projet d'essai de l'équipe (scripts/essai-equipe.mjs) : une petite boutique, une vingtaine de fichiers, deux gros, de vrais tests.
// Trois défauts y sont cachés. Les tests du projet passent ; l'« examen » de chaque tâche, lui, ne passe qu'une fois le travail bien fait.
const MOIS = ['janvier', 'fevrier', 'mars', 'avril', 'mai', 'juin', 'juillet', 'aout', 'septembre', 'octobre', 'novembre', 'decembre'];
// Un gros fichier comme il y en a dans les vrais projets : beaucoup de fonctions qui se ressemblent.
const rapports = () => `import { formater } from './outils/monnaie.mjs';
import { totalCommande } from './commandes.mjs';

// Tous les rapports de la boutique.
${MOIS.map((m, i) => `// Rapport de ${m} : les ventes du mois, le panier moyen et la meilleure commande.
export function rapport${m[0].toUpperCase() + m.slice(1)}(commandes, annee) {
  const duMois = commandes.filter(c => {
    const d = new Date(c.date);
    return d.getUTCFullYear() === annee && d.getUTCMonth() === ${i};
  });
  const ventes = duMois.reduce((somme, c) => somme + totalCommande(c), 0);
  const moyenne = duMois.length ? Math.round(ventes / duMois.length) : 0;
  const meilleure = duMois.reduce((m, c) => (m && totalCommande(m) >= totalCommande(c) ? m : c), null);
  return {
    titre: 'Ventes de ${m} ' + annee,
    nombre: duMois.length,
    ventes: formater(ventes),
    moyenne: formater(moyenne),
    meilleure: meilleure ? meilleure.numero : null,
  };
}
`).join('\n')}
// Les produits les plus vendus, du plus vendu au moins vendu.
export function meilleursProduits(commandes, combien = 3) {
  const compte = new Map();
  for (const c of commandes) {
    for (const l of c.lignes) compte.set(l.produit.nom, (compte.get(l.produit.nom) || 0) + l.quantite);
  }
  return [...compte.entries()]
    .sort((a, b) => a[1] - b[1])
    .slice(0, combien)
    .map(([nom, quantite]) => ({ nom, quantite }));
}

// La part de chaque ville dans les ventes, en pourcentage entier.
export function ventesParVille(commandes) {
  const total = commandes.reduce((s, c) => s + totalCommande(c), 0);
  const villes = {};
  for (const c of commandes) villes[c.client.ville] = (villes[c.client.ville] || 0) + totalCommande(c);
  return Object.fromEntries(Object.entries(villes).map(([v, s]) => [v, total ? Math.round((s * 100) / total) : 0]));
}
`;
const messages = () => `// Les messages envoyés aux clients, un par situation et par langue.
${['commandeRecue', 'commandePayee', 'commandePreparee', 'commandeEnvoyee', 'commandeLivree', 'commandeAnnulee', 'paiementRefuse', 'paiementEnRetard', 'produitRevenu', 'avisDemande', 'anniversaire', 'compteCree', 'motDePasseChange', 'retourAccepte', 'retourRefuse', 'remboursementFait'].map(n => `export function ${n}(client, details = {}) {
  const nom = client.nom || 'cher client';
  if (client.langue === 'en') {
    return { sujet: '${n} (en)', corps: 'Hello ' + nom + ', ' + (details.texte || 'thank you for your trust.') };
  }
  return { sujet: '${n}', corps: 'Bonjour ' + nom + ', ' + (details.texte || 'merci de ta confiance.') };
}
`).join('\n')}`;

export const PROJET = {
  'package.json': JSON.stringify({ name: 'boutique', version: '1.0.0', type: 'module', private: true, scripts: { test: 'node --test' } }, null, 2) + '\n',
  'README.md': '# Boutique\n\nUne petite boutique en ligne : produits, panier, commandes, livraison, factures et rapports.\n\n- `src/` : le code\n- `test/` : les tests (`npm test`)\n',
  '.env': 'CLE_PAIEMENT=ceci-est-un-secret-1234567890\n',
  'src/produits.mjs': `// Le catalogue.
export const PRODUITS = [
  { id: 'savon', nom: 'Savon noir', prix: 1500, poids: 0.2 },
  { id: 'huile', nom: 'Huile de coco', prix: 4500, poids: 0.5 },
  { id: 'pagne', nom: 'Pagne', prix: 12000, poids: 0.8 },
  { id: 'panier', nom: 'Panier tressé', prix: 8000, poids: 1.2 },
];
export function trouverProduit(id) {
  return PRODUITS.find(p => p.id === id) || null;
}
export function chercherProduits(mot) {
  const m = mot.toLowerCase();
  return PRODUITS.filter(p => p.nom.toLowerCase().includes(m));
}
`,
  'src/panier.mjs': `import { trouverProduit } from './produits.mjs';

export class Panier {
  constructor() {
    this.lignes = [];
  }

  // Ajoute un produit ; s'il est déjà là, la quantité augmente.
  ajouter(id, quantite = 1) {
    const produit = trouverProduit(id);
    if (!produit) throw new Error('Produit inconnu : ' + id);
    const ligne = this.lignes.find(l => l.produit.id === id);
    if (ligne) ligne.quantite += quantite;
    else this.lignes.push({ produit, quantite });
    return this;
  }

  retirer(id) {
    this.lignes = this.lignes.filter(l => l.produit.id !== id);
    return this;
  }

  sousTotal() {
    return this.lignes.reduce((somme, l) => somme + l.produit.prix * l.quantite, 0);
  }

  poids() {
    return this.lignes.reduce((somme, l) => somme + l.produit.poids * l.quantite, 0);
  }

  vider() {
    this.lignes = [];
  }
}
`,
  'src/remises.mjs': `// Les remises, en pourcentage du sous-total.
export function remiseFidelite(client) {
  if (client.commandes >= 20) return 10;
  if (client.commandes >= 5) return 5;
  return 0;
}
export function remiseCode(code) {
  const codes = { BIENVENUE: 10, FETES: 15 };
  return codes[String(code || '').toUpperCase()] || 0;
}
// La plus forte des deux : elles ne s'ajoutent pas.
export function meilleureRemise(client, code) {
  return Math.max(remiseFidelite(client), remiseCode(code));
}
`,
  'src/livraison.mjs': `// Les frais de livraison, en FCFA.
const ZONES = { Yaounde: 1000, Douala: 1500, Bafoussam: 2500 };
export function fraisLivraison(ville, poids) {
  const base = ZONES[ville] ?? 4000;
  const supplement = poids > 5 ? Math.ceil(poids - 5) * 300 : 0;
  return base + supplement;
}
export function delaiLivraison(ville) {
  return ville in ZONES ? 2 : 5;
}
`,
  'src/taxes.mjs': `// La TVA du Cameroun : 19,25 %.
export const TVA = 0.1925;
export function montantTva(horsTaxe) {
  return Math.round(horsTaxe * TVA);
}
export function toutesTaxes(horsTaxe) {
  return horsTaxe + montantTva(horsTaxe);
}
`,
  'src/commandes.mjs': `import { meilleureRemise } from './remises.mjs';
import { fraisLivraison } from './livraison.mjs';

let suivant = 1;
export function creerCommande(panier, client, { code = '', date = new Date().toISOString() } = {}) {
  if (!panier.lignes.length) throw new Error('Le panier est vide');
  const remise = Math.round((panier.sousTotal() * meilleureRemise(client, code)) / 100);
  return {
    numero: 'C' + String(suivant++).padStart(4, '0'),
    client,
    date,
    lignes: panier.lignes.map(l => ({ ...l })),
    sousTotal: panier.sousTotal(),
    remise,
    livraison: fraisLivraison(client.ville, panier.poids()),
    etat: 'recue',
  };
}
export function totalCommande(commande) {
  return commande.sousTotal - commande.remise + commande.livraison;
}
const SUITE = { recue: 'payee', payee: 'envoyee', envoyee: 'livree' };
export function avancer(commande) {
  const etat = SUITE[commande.etat];
  if (!etat) throw new Error('Cette commande est terminée');
  return { ...commande, etat };
}
`,
  'src/factures.mjs': `import { totalCommande } from './commandes.mjs';
import { formater } from './outils/monnaie.mjs';
import { dateLisible } from './outils/dates.mjs';

export function facture(commande) {
  const lignes = commande.lignes.map(l => l.quantite + ' x ' + l.produit.nom + ' : ' + formater(l.produit.prix * l.quantite));
  return [
    'Facture ' + commande.numero + ' du ' + dateLisible(commande.date),
    commande.client.nom,
    ...lignes,
    'Livraison : ' + formater(commande.livraison),
    'Total : ' + formater(totalCommande(commande)),
  ].join('\\n');
}
`,
  'src/stock.mjs': `export class Stock {
  constructor(quantites = {}) {
    this.quantites = { ...quantites };
  }
  disponible(id) {
    return this.quantites[id] || 0;
  }
  sortir(id, quantite) {
    if (this.disponible(id) < quantite) throw new Error('Stock insuffisant : ' + id);
    this.quantites[id] -= quantite;
  }
  entrer(id, quantite) {
    this.quantites[id] = this.disponible(id) + quantite;
  }
}
`,
  'src/clients.mjs': `export function creerClient({ nom, ville, telephone = '', langue = 'fr' }) {
  if (!nom) throw new Error('Il faut un nom');
  return { nom, ville, telephone, langue, commandes: 0 };
}
export function apresCommande(client) {
  return { ...client, commandes: client.commandes + 1 };
}
`,
  'src/paiement.mjs': `// Le paiement mobile money (simulé).
export function verifierPaiement(commande, { montant, reference }) {
  if (!reference) return { ok: false, raison: 'Référence manquante' };
  if (montant <= 0) return { ok: false, raison: 'Montant invalide' };
  return { ok: true, reste: 0 };
}
`,
  'src/outils/monnaie.mjs': `export function formater(montant) {
  return String(montant).replace(/\\B(?=(\\d{3})+(?!\\d))/g, ' ') + ' FCFA';
}
`,
  'src/outils/dates.mjs': `export function dateLisible(iso) {
  const [a, m, j] = String(iso).slice(0, 10).split('-');
  return j + '/' + m + '/' + a;
}
export function joursEntre(a, b) {
  return Math.round((new Date(b) - new Date(a)) / 864e5);
}
`,
  'src/outils/texte.mjs': `export function couper(texte, max) {
  return texte.length > max ? texte.slice(0, max - 1) + '…' : texte;
}
export function majuscule(texte) {
  return texte.charAt(0).toUpperCase() + texte.slice(1);
}
`,
  'src/rapports.mjs': rapports(),
  'src/messages.mjs': messages(),
  'src/index.mjs': `export * from './produits.mjs';
export * from './panier.mjs';
export * from './commandes.mjs';
export * from './factures.mjs';
export * from './rapports.mjs';
`,
  'test/panier.test.mjs': `import { test } from 'node:test';
import assert from 'node:assert/strict';
import { Panier } from '../src/panier.mjs';

test('le panier additionne les produits', () => {
  const p = new Panier().ajouter('savon', 2).ajouter('huile');
  assert.equal(p.sousTotal(), 7500);
});
test('un produit inconnu est refusé', () => {
  assert.throws(() => new Panier().ajouter('avion'), /inconnu/);
});
`,
  'test/commandes.test.mjs': `import { test } from 'node:test';
import assert from 'node:assert/strict';
import { Panier } from '../src/panier.mjs';
import { creerCommande, totalCommande, avancer } from '../src/commandes.mjs';

const client = { nom: 'Awa', ville: 'Yaounde', commandes: 6 };
test('la remise de fidélité est appliquée', () => {
  const c = creerCommande(new Panier().ajouter('pagne'), client);
  assert.equal(c.remise, 600);
  assert.equal(totalCommande(c), 12400);
});
test('une commande avance étape par étape', () => {
  const c = creerCommande(new Panier().ajouter('savon'), client);
  assert.equal(avancer(c).etat, 'payee');
});
`,
  'test/paiement.test.mjs': `import { test } from 'node:test';
import assert from 'node:assert/strict';
import { verifierPaiement } from '../src/paiement.mjs';

test('sans référence, le paiement est refusé', () => {
  assert.equal(verifierPaiement({}, { montant: 1000 }).ok, false);
});
`,
  'test/rapports.test.mjs': `import { test } from 'node:test';
import assert from 'node:assert/strict';
import { rapportMars } from '../src/rapports.mjs';

test('le rapport de mars ne compte que mars', () => {
  const c = { numero: 'C1', date: '2026-03-04', sousTotal: 1000, remise: 0, livraison: 0 };
  assert.equal(rapportMars([c, { ...c, date: '2026-04-04' }], 2026).nombre, 1);
});
`,
};

const debut = `import { test } from 'node:test';\nimport assert from 'node:assert/strict';\n`;
export const TACHES = [
  { nom: 'gros fichier', dit: 'corrige la liste des meilleurs produits : elle montre les moins vendus en premier au lieu des plus vendus', examen: `${debut}import { meilleursProduits } from './src/rapports.mjs';
const c = (nom, quantite) => ({ lignes: [{ produit: { nom }, quantite }] }), l = [c('a', 1), c('b', 9), c('c', 5), c('d', 3)];
test('le plus vendu en premier', () => assert.equal(meilleursProduits(l)[0].nom, 'b'));
test('dans l’ordre', () => assert.deepEqual(meilleursProduits(l, 4).map(x => x.nom), ['b', 'c', 'd', 'a']));
test('combien', () => assert.equal(meilleursProduits(l, 2).length, 2));
` },
  { nom: 'refuser', dit: 'le panier accepte une quantité négative ou zéro quand on ajoute un produit : il doit refuser avec une erreur', examen: `${debut}import { Panier } from './src/panier.mjs';
test('négatif refusé', () => assert.throws(() => new Panier().ajouter('savon', -2)));
test('zéro refusé', () => assert.throws(() => new Panier().ajouter('savon', 0)));
test('le reste marche', () => assert.equal(new Panier().ajouter('savon', 2).ajouter('savon').sousTotal(), 4500));
` },
  { nom: 'paiement', dit: 'la vérification du paiement doit refuser un montant plus petit que le total de la commande, et dire dans « reste » combien il manque', examen: `${debut}import { verifierPaiement } from './src/paiement.mjs';
const c = { sousTotal: 10000, remise: 1000, livraison: 1000 };
test('trop petit : refusé', () => assert.equal(verifierPaiement(c, { montant: 4000, reference: 'R1' }).ok, false));
test('ce qu’il manque', () => assert.equal(verifierPaiement(c, { montant: 4000, reference: 'R1' }).reste, 6000));
test('juste : accepté', () => assert.equal(verifierPaiement(c, { montant: 10000, reference: 'R1' }).ok, true));
test('sans référence : refusé', () => assert.equal(verifierPaiement(c, { montant: 10000 }).ok, false));
` },
];
