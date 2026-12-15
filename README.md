# Dis Léo

**Il prépare. Tu décides. Il fait.**

Léo fait le travail ennuyeux à ta place (trier tes mails, nettoyer ton PC, chercher des offres d'emploi), puis te présente un tableau de cartes. Une carte = une décision : **Oui**, **Non** ou **Plus tard**. Rien n'est fait sans ton oui.

- **0 jeton par défaut** : tout marche avec des règles, sans IA. L'IA est une option (modèle local ou quota gratuit).
- **Tout reste chez toi** : le tableau tourne sur ta machine (`127.0.0.1`), tes données restent dans `~/.disleo` (l’ancien `~/.mandat` est renommé tout seul).
- **Rien n'est supprimé** : les fichiers vont dans `_corbeille_leo`, les mails sont archivés.
- **S'adapte à ta connexion** : bonne, lente (petits lots, nouvelles tentatives) ou coupée (les actions internet attendent dans une file et repartent au retour du réseau).

## Installer (Windows, sans rien connaître à l'informatique)

1. Double-clique sur **`DisLeo-Setup.exe`**.
2. C'est tout : Léo s'installe dans ton dossier (pas besoin d'être administrateur), télécharge Node.js s'il manque, crée l'icône « Dis Léo » sur le Bureau, se lance au démarrage de Windows et s'ouvre dans ton navigateur.

Relancer `DisLeo-Setup.exe` = mettre Léo à jour. Pour le retirer : Paramètres > Applications > Dis Léo > Désinstaller (tu choisis de garder ou non ses réglages et sa mémoire).

Windows peut afficher « Windows a protégé votre ordinateur » (l'installateur n'est pas encore signé) : clique sur « Informations complémentaires », puis « Exécuter quand même ».

Fabriquer l'installateur (développeurs) : `npm run installateur` → `dist/DisLeo-Setup.exe` (la dernière version enregistrée dans git).

## Démarrer (développeurs)

```bash
node bin/leo.mjs tableau         # ouvre http://127.0.0.1:4747
node bin/leo.mjs --version       # affiche la version de Dis Léo
node bin/leo.mjs nettoyer-secrets        # montre les anciens mots de passe, cartes, IBAN gardés en clair dans tes discussions (rien n'est modifié)
node bin/leo.mjs nettoyer-secrets --oui  # les cache (Léo fermé ; une sauvegarde est faite d'abord, à supprimer toi-même)
```

Node 22 ou plus. Aucune dépendance à installer. Avec `npm link`, la commande devient simplement `leo` (`leo tableau`, `leo --version`…). L'ancienne commande `mandat` marche encore.

Au premier lancement, Léo crée `~/.disleo/config.json`. Remplis ton profil :

```json
{
  "profil": {
    "nom": "Ton nom",
    "competences": ["React", "Spring Boot", "Node.js"],
    "exclure": ["stage non rémunéré"],
    "experience": "3 ans d'expérience en développement full-stack."
  },
  "ia": { "fournisseur": "aucune" },
  "pc": { "tailleMinGrosFichierMo": 200, "ageMinJours": 90 }
}
```

## Modules

| Module | Ce qu'il prépare | Ce qu'il fait après ton oui |
| --- | --- | --- |
| PC | Doublons et gros fichiers pas modifiés depuis longtemps | Les met de côté dans `_corbeille_leo` |
| Emploi | Offres notées selon tes compétences (Remotive, Arbeitnow) | Écrit la lettre de motivation ; tu postules via le lien |
| Mails | Ta boîte Gmail regroupée par expéditeur, en-têtes seulement | Archive et se désabonne en un clic quand c'est possible |

### Relier Gmail (une seule fois)

1. Dans Google Cloud Console, crée un identifiant OAuth de type **Application de bureau** et active l'API Gmail.
2. Ajoute dans `config.json` : `"mails": { "clientId": "...", "clientSecret": "..." }`.
3. Lance `leo connecter-gmail` et autorise l'accès dans ton navigateur.

Tant que l'appli Google reste en mode test, elle sert jusqu'à 100 utilisateurs déclarés, sans audit.

## Brancher tes IA (ChatGPT, Claude, Qwen, Ollama…)

Léo parle le **MCP**, la langue commune des IA pour utiliser des outils. Une IA qui n'a pas accès à ton PC demande à Léo, Léo fait le travail (avec ton oui pour toute action), puis lui répond, et l'IA continue.

Déclare d'abord les dossiers où les IA ont le droit d'agir, dans `config.json` :

```json
{ "espaces": ["C:\\Users\\toi\\Documents\\Projet"] }
```

| Outil | Pour quoi | Ton accord |
| --- | --- | --- |
| `leo_carte_projet` | Résumé compact d'un projet, au lieu de tout lire (en cache) | Non |
| `leo_lire` | Lire un fichier par tranches | Non |
| `leo_chercher` | Chercher dans le code | Non |
| `leo_rediger_local` | Brouillon rédigé par ton IA locale (Ollama), hors ligne | Non |
| `leo_creer_projet` | Créer un dossier, des fichiers, un dépôt git | **Oui** |
| `leo_ecrire_fichier` | Créer ou modifier un fichier | **Oui** |
| `leo_statut` | Suivre une action en attente | Non |

### IA installées sur ton PC (fonctionne sans internet)

Claude Desktop, Qwen Code, Cursor, etc. — ajoute dans leur configuration MCP :

```json
{ "mcpServers": { "dis-leo": { "command": "node", "args": ["C:\\chemin\\vers\\dis-leo\\bin\\leo.mjs", "mcp"] } } }
```

Une ancienne configuration qui pointe vers `bin\mandat.mjs` marche encore.

### ChatGPT (dans le cloud, demande une connexion)

1. Lance le tableau : `leo tableau`.
2. Rends-le joignable depuis internet avec un tunnel, par exemple `cloudflared tunnel --url http://127.0.0.1:4747`.
3. Dans ChatGPT, active le mode développeur et crée une app avec l'adresse `https://<ton-tunnel>/mcp/<clé>` (la clé : `leo cle-mcp`).

**Le tunnel n'ouvre que la porte `/mcp`.** Le tableau, son jeton et toute l'API `/api/*` refusent les demandes qui arrivent par un tunnel (ou d'un autre nom que `127.0.0.1`, `localhost`, `[::1]`) : ils ne s'ouvrent que sur ton PC. Attention : un tunnel « TCP brut » (`ngrok tcp`, `ssh -R`) ne signale pas qu'il est un tunnel ; préfère un tunnel HTTP comme `cloudflared`.

**Où mettre la clé.** Les IA qui le permettent envoient la clé dans l'en-tête `Authorization: Bearer <clé>` vers `https://<ton-tunnel>/mcp` : c'est le plus sûr. La clé dans l'adresse (`/mcp/<clé>`) reste acceptée pour ChatGPT, qui n'envoie pas d'en-tête, mais elle apparaît dans les journaux du tunnel. Si aucune de tes IA n'en a besoin, refuse-la dans `config.json` :

```json
{ "mcp": { "cleDansAdresse": false } }
```

La clé donne accès à tes espaces : ne la partage pas. Même avec la clé, aucune action ne se fait sans ton oui sur le tableau.

### Économies de jetons

`leo economies` affiche ce que les IA n'ont pas eu à lire grâce aux résumés, aux tranches et au cache. Le tableau l'affiche aussi.

## IA optionnelle

| Fournisseur | Coût | Quand |
| --- | --- | --- |
| `aucune` | 0 | Toujours disponible |
| `ollama` | 0 (tourne sur ton PC) | PC allumé, ex. modèle `qwen3:4b` |
| `workers-ai` | Quota gratuit quotidien Cloudflare | Bonne connexion |

## Noter Léo (`npm run eval`)

`npm run eval` pose à Léo 30 demandes types (`eval/cas.json`) et donne une note sur 30, sans réseau ni IA, dans un dossier temporaire (tes vrais fichiers ne sont pas touchés).
Le détail va dans `eval/resultats/derniere.json` ; `npm run eval -- --garder seance-07` garde aussi la note dans `eval/resultats/seance-07.json` pour comparer plus tard.
C'est une note, pas un test : certains cas peuvent échouer. Ne modifie pas un cas juste pour le faire passer.
Compare les notes sur la même machine : Windows et Linux peuvent donner des notes différentes (le résultat note la plateforme et la version de Node). `--garder` refuse d'écraser une note déjà gardée, sauf avec `--ecraser`.

## Sécurité

- Le tableau n'écoute que sur `127.0.0.1` et exige un jeton de session à chaque action.
- Aucune action sans décision explicite. « Tout accepter » demande une confirmation.
- Léo ne lit pas le contenu de tes mails, seulement l'expéditeur et le lien de désabonnement.

## Licence

MIT.
