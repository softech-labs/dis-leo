# Vitrine « Bureau Softech »

Une page publique qui montre, en direct, les agents IA de Dis Léo au travail.
La page **montre**. Elle ne **commande** jamais le PC : c'est le PC qui envoie, le site ne fait qu'écouter.

Comment ça marche, en très simple :

1. Sur le PC, Léo fabrique un petit résumé du bureau (qui travaille, qui est en réunion, qui se repose).
2. Toutes les 30 s à 2 min, il l'envoie au service Cloudflare, avec un jeton secret.
3. Le service garde le dernier résumé et le montre sur la page `/bureau` (par exemple `https://ton-domaine.example/bureau`).
4. Si le PC ne donne plus de nouvelles depuis 5 min, la page affiche « Bureau fermé » et l'heure de la dernière activité.

## Les fichiers

| Fichier | Rôle |
|---|---|
| `schema.mjs` | Le format du résumé et les listes fermées (partagé avec le PC). |
| `worker.mjs` | Le service Cloudflare (routes, jeton, base, cache). |
| `page.mjs` | La page publique (personnages dessinés en CSS, aucune ressource externe). |
| `schema.sql` | La table de la base (une seule ligne). |
| `wrangler.toml.exemple` | Le modèle de configuration, sans identifiant réel. |

## Ce qui part du PC, et ce qui ne part jamais

**Part** (et rien d'autre, c'est vérifié des deux côtés) :

- l'état de Léo : au repos, au travail ou en réunion ;
- pour chaque service du bureau (direction, commercial, dev…) : la liste des postes, chacun avec son état.

Chaque valeur vient d'une **liste fermée** écrite dans `schema.mjs`. Un poste inconnu devient « Agent sur mesure ».
Le service refuse tout le reste (champ en trop, texte libre, mauvaise version).

**Ne part jamais** : le nom de tes projets, de tes clients, de tes fichiers, le texte des missions, tes clés,
tes mots de passe, le contenu de tes conversations. Le PC n'envoie même pas l'heure : c'est le serveur qui la note.

À savoir : comme pour tout site, Cloudflare voit l'adresse IP de la connexion du PC. Le service ne l'enregistre pas.

## Mettre en ligne (pas à pas)

Il te faut un compte Cloudflare (gratuit) et Node.js. `npx wrangler` télécharge l'outil de Cloudflare au moment
où tu t'en sers ; rien n'est ajouté au projet Dis Léo.

Toutes les commandes se tapent dans le dossier `vitrine`.

1. **Se connecter à Cloudflare**
   ```
   npx wrangler login
   ```
2. **Préparer la configuration**
   ```
   cp wrangler.toml.exemple wrangler.toml
   ```
   (Sous Windows PowerShell : `Copy-Item wrangler.toml.exemple wrangler.toml`.)
3. **Créer la base D1**
   ```
   npx wrangler d1 create bureau-softech
   ```
   Copie l'identifiant affiché (`database_id`) dans `wrangler.toml`, à la place de `A_REMPLACER`.
   Dans le même fichier, écris ton prénom dans `PRENOM_VITRINE` si tu veux qu'il s'affiche
   (« Les agents IA de <prénom> au travail, en direct. »). Laisse vide sinon.
   Ton prénom n'est écrit que dans ce fichier privé, jamais dans le code public.
4. **Créer la table**
   ```
   npx wrangler d1 execute bureau-softech --remote --file=schema.sql
   ```
5. **Poser le jeton secret**
   - Sur le PC, `leo vitrine jeton` te donne le jeton.
   - Puis :
     ```
     npx wrangler secret put JETON_VITRINE
     ```
     et colle le jeton quand on te le demande. Il doit faire au moins 32 caractères, sinon le service refuse tout envoi.
6. **Déployer**
   ```
   npx wrangler deploy
   ```
   Wrangler affiche l'adresse du service, du genre `https://bureau-softech.<ton-compte>.workers.dev`.
7. **Tester sur l'adresse workers.dev**
   Ouvre cette adresse suivie de `/bureau`. Tu dois voir « Bureau fermé » (normal : le PC n'a encore rien envoyé).
8. **Seulement quand tout va bien : brancher ton domaine (ex. `ton-domaine.example/bureau`)**
   Dans `wrangler.toml`, enlève les `#` devant le bloc `routes`, remplace `ton-domaine.example` par ton domaine
   (route `ton-domaine.example/bureau*`), puis relance `npx wrangler deploy`. Le domaine doit être géré par Cloudflare.
9. **Activer l'envoi sur le PC**
   ```
   leo vitrine activer https://ton-domaine.example/bureau
   ```
   (ou l'adresse workers.dev suivie de `/bureau` si tu n'as pas fait l'étape 8).
   Léo te demande alors le jeton : colle **le même jeton qu'à l'étape 5** puis appuie sur Entrée.
   Plus simple : dans le tableau de Léo, panneau « Vitrine en ligne », remplis l'adresse et le jeton,
   puis clique sur « Allumer la vitrine ».

## À savoir avant d'allumer

- La page montre presque en direct quand ton PC est allumé et quand tes agents travaillent.
  Un inconnu peut donc deviner quand tu n'es pas là. Allume-la seulement si ça te va.
- Le cache de Cloudflare ne marche pas sur l'adresse `*.workers.dev` : chaque visite relit la base.
  Pour une page publique, utilise ton propre domaine (étape 8).
- Contre les abus, tu peux ajouter chez Cloudflare une règle de limitation de débit (« Rate limiting », gratuite)
  sur `ton-domaine.example/bureau*`.

## Combien ça coûte : 0 €

Tout tient dans l'offre gratuite de Cloudflare :

- **Workers (gratuit)** : 100 000 requêtes par jour. Au-delà, les requêtes en trop sont refusées jusqu'au lendemain ;
  rien n'est facturé sur l'offre gratuite.
- **D1 (gratuit)** : un seul enregistrement est gardé (la ligne est remplacée à chaque envoi). Un envoi toutes les
  30 s fait au plus 2 880 écritures par jour. Les limites exactes de l'offre gratuite D1 sont sur la page des tarifs
  de Cloudflare : vérifie-les avant la mise en ligne.

Pour économiser : la page ne relit l'état que toutes les 20 s, s'arrête quand l'onglet est caché, et le service garde
`etat.json` 20 s en cache pour ne pas relire la base à chaque visiteur. Le PC ne peut pas envoyer plus d'une fois
toutes les 10 s (sinon réponse 429).

## Changer le jeton

À faire si tu penses que le jeton a fuité :

1. Crée un nouveau jeton sur le PC : `leo vitrine jeton`.
2. `npx wrangler secret put JETON_VITRINE` et colle le nouveau jeton.
3. Sur le PC, redonne-le à Léo : `leo vitrine activer https://ton-domaine.example/bureau` puis colle le nouveau jeton.

L'ancien jeton ne marche plus dès que le nouveau secret est posé.

## Tout couper

- **Arrêter l'envoi depuis le PC** : désactive la vitrine dans Léo : `leo vitrine couper` (ou le bouton « Éteindre la vitrine » du tableau).
  La page passera d'elle-même à « Bureau fermé » au bout de 5 min.
- **Retirer la page de ton domaine** : remets les `#` devant le bloc `routes` et relance `npx wrangler deploy`.
- **Tout supprimer chez Cloudflare** :
  ```
  npx wrangler delete
  npx wrangler d1 delete bureau-softech
  ```

## Sécurité, en bref

- Le dépôt d'un résumé (`POST /bureau/etat`) exige `Authorization: Bearer <jeton>` ; la comparaison ne laisse
  pas deviner le jeton par le temps de réponse.
- Corps limité à 20 Ko, JSON seulement, forme vérifiée champ par champ, aucun écho du contenu reçu.
- La page a une politique de sécurité stricte (CSP avec nonce, aucune ressource externe, aucune fenêtre intégrée).
- Pas de CORS sur le dépôt : un autre site ne peut pas envoyer à ta place depuis un navigateur.
