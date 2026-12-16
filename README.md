# Dis Léo

[English](README.en.md)

**Il prépare. Tu décides. Il fait.**

Dis Léo est un assistant personnel qui fait les corvées à ta place. Léo prépare le travail, puis te montre une carte. Une carte = une décision : **Oui**, **Non** ou **Plus tard**. Rien ne se fait sans ton oui.

- **Tout reste sur ton PC.** Léo tourne sur ta machine, à l'adresse `127.0.0.1`. Tes réglages et sa mémoire restent dans ton dossier.
- **Rien à installer en plus.** Léo n'a besoin que de Node.js. Aucune autre dépendance.
- **L'IA est une option.** Sans IA, Léo marche avec des règles simples.

## Trois corvées que Léo fait pour toi

| Corvée | Ce que Léo prépare | Ce qu'il fait après ton oui |
| --- | --- | --- |
| **Ranger ton PC** | Les doublons, les gros fichiers oubliés, un dossier en vrac (Téléchargements, Bureau…) | Il range, ou met de côté dans sa corbeille `_corbeille_leo` |
| **Trier tes mails Gmail** | Ta boîte regroupée par expéditeur. Il ne lit que les en-têtes, jamais le contenu | Il archive (il ne supprime jamais), ou demande le désabonnement, sur une carte à part |
| **Préparer LinkedIn** | Des brouillons de posts, de relances et de messages, des conseils pour ton profil | Il copie le texte et ouvre la page : c'est toi qui cliques sur Publier ou Envoyer |

**La règle d'or : rien n'est publié, envoyé, supprimé ou déplacé sans ton oui.**
Ce que Léo déplace et ce qu'il archive dans Gmail s'annule : dis « remets comme avant ». Deux choses ne se défont pas : la suppression définitive d'un fichier (jamais proposée par défaut, elle demande deux clics) et une demande de désabonnement déjà envoyée.

Pour LinkedIn, Léo ne clique jamais à ta place (ni « J'aime », ni invitation) : LinkedIn l'interdit. Et il ne relance jamais quelqu'un qui ne t'a jamais répondu.

## Installer sous Windows

1. Double-clique sur **`DisLeo-Setup.exe`**.
2. C'est tout. Léo s'installe dans ton dossier (pas besoin d'être administrateur), télécharge Node.js s'il manque, crée l'icône « Dis Léo » sur le Bureau, se lance au démarrage de Windows et s'ouvre dans ton navigateur.

Relancer `DisLeo-Setup.exe` met Léo à jour. Pour le retirer : Paramètres > Applications > Dis Léo > Désinstaller. Tu choisis de garder ou non ses réglages et sa mémoire.

L'installateur n'est pas encore signé. Windows peut afficher « Windows a protégé votre ordinateur » : clique sur « Informations complémentaires », puis « Exécuter quand même ».

---

## Pour les développeurs

### Démarrer

Il faut Node.js 22 ou plus. Aucune dépendance à installer.

```bash
npm link          # crée la commande « leo » (sinon : node bin/leo.mjs …)
leo tableau       # ouvre le tableau sur http://127.0.0.1:4747
```

| Commande | Ce qu'elle fait |
| --- | --- |
| `leo tableau` | Ouvre le tableau de décisions (commande par défaut) |
| `leo pc <dossier>` | Cherche les doublons et les gros fichiers oubliés |
| `leo emploi [mot-clé]` | Cherche des offres selon ton profil |
| `leo mails` | Regroupe ta boîte Gmail par expéditeur |
| `leo connecter-gmail` | Relie Léo à ton Gmail (une seule fois) |
| `leo relancer` | Exécute les actions qui attendaient la connexion |
| `leo reseau` | Affiche la qualité de connexion détectée |
| `leo mcp` | Porte MCP pour les IA installées sur le PC |
| `leo cle-mcp` | Affiche l'adresse et la clé MCP (pour un tunnel) |
| `leo economies` | Jetons évités grâce à Léo |
| `leo nettoyer-secrets [--oui]` | Montre, puis cache avec `--oui`, les anciens mots de passe, cartes et IBAN gardés en clair (Léo doit être fermé) |
| `leo version` (ou `--version`, `-v`) | Affiche la version |

L'ancienne commande `mandat` marche encore.

Variables d'environnement :

| Variable | Effet |
| --- | --- |
| `PORT` | Port du tableau (4747 par défaut) |
| `DISLEO_DIR` | Dossier de données (par défaut `~/.disleo` ; l'ancien `MANDAT_DIR` marche encore) |
| `MANDAT_OUVRIR` | Ouvre le navigateur au lancement du tableau |
| `MANDAT_SANS_NAVIGATEUR` | N'ouvre jamais le navigateur (utilisé au démarrage de Windows) |

Fabriquer l'installateur (sous Windows) : `npm run installateur` crée `dist/DisLeo-Setup.exe` avec la dernière version enregistrée dans git.

### Tes données

Tout est dans `~/.disleo` (ou dans `DISLEO_DIR`). L'ancien dossier `~/.mandat` est renommé tout seul. Au premier lancement, Léo crée `config.json` :

```json
{
  "profil": { "nom": "", "ville": "", "site": "", "competences": [], "exclure": [], "langues": ["fr"] },
  "ia": { "fournisseur": "auto" },
  "pc": { "tailleMinGrosFichierMo": 200, "ageMinJours": 90 }
}
```

### Les modules

Le code des corvées est dans [`src/modules/`](src/modules/) (17 modules) : `pc`, `rangement`, `rangement-intelligent`, `mails`, `linkedin`, `emploi`, `messages`, `publications`, `routines`, `projets`, `applis`, `sante`, `reglages`, `dev`, `atelier`, `boutique`, `profil`. Chaque module prépare des cartes ; l'action ne part qu'après ton oui.

### L'IA

Réglage `ia.fournisseur` dans `config.json` (voir [`src/ia.mjs`](src/ia.mjs)) :

- **`auto`** (par défaut) : Léo cherche un moteur local qui tourne sur ton PC : Ollama, LM Studio, Jan ou llama.cpp. Gratuit, privé, marche sans internet.
- **Cerveaux en ligne** (optionnel) : OpenRouter, Z.ai, NVIDIA, Groq, DeepSeek, Qwen (Alibaba), Kimi (Moonshot). Tu crées toi-même ta clé ; elle reste dans `~/.disleo/cles.json`. Si l'un est épuisé ou en panne, Léo passe au suivant. Attention : ce que tu leur demandes part chez ce service.
- **`workers-ai`** : quota gratuit de Cloudflare (il faut `ia.compte` et la variable `CLOUDFLARE_API_TOKEN`).
- **`aucune`** : mode sans IA, 0 jeton, règles seulement.

Par défaut, le moteur local passe avant les cerveaux en ligne. Une clé ou un mot de passe est masqué avant tout envoi à un cerveau.

### Les connecteurs

- **Gmail (trier)** : crée dans Google Cloud Console un identifiant OAuth de type « Application de bureau » et active l'API Gmail. Ajoute `"mails": { "clientId": "...", "clientSecret": "..." }` dans `config.json`, puis lance `leo connecter-gmail`.
- **Boîte mail par IMAP** (Gmail, Outlook, Yahoo) : avec un « mot de passe d'application », Léo voit tes derniers mails (expéditeur, objet, date) et dépose des brouillons. Il n'envoie jamais : tu cliques sur Envoyer. Voir [`src/courriel.mjs`](src/courriel.mjs).
- **LinkedIn** : brouillons copiés dans le presse-papiers ; tu publies toi-même.
- **Postiz** : un compte pour programmer tes posts (TikTok, YouTube, Instagram, Facebook, LinkedIn, X…). Chaque publication demande son oui.
- **Zapier** (par MCP) et **GitHub** : voir [`src/connecteurs.mjs`](src/connecteurs.mjs).

### L'extension de navigateur

Le dossier [`extension/`](extension/) contient une extension Manifest V3 (Chrome, Edge, Opera, Brave…). Elle montre Léo sur n'importe quelle page. Pour l'installer : page des extensions du navigateur, « Mode développeur », puis « Charger l'extension non empaquetée » et choisis le dossier `extension`. Le tableau affiche un code à 6 chiffres pour l'appairer ; l'extension reçoit un jeton révocable qui n'ouvre que les routes `/api/ext/*`.

### MCP : brancher tes autres IA

Léo parle le MCP. Une IA (Claude Desktop, Qwen Code, Cursor, ChatGPT…) peut lui demander d'agir sur ton PC. Léo expose **32 outils** (liste dans [`src/outils.mjs`](src/outils.mjs)). Ceux qui agissent sur ta machine créent une carte et attendent ton oui sur le tableau : `leo_creer_projet`, `leo_ecrire_fichier`, `leo_executer`, `leo_examiner`, `leo_routine`, et `leo_utiliser_outil` pour une action.

Une IA ne touche qu'aux dossiers que tu déclares dans `config.json` :

```json
{ "espaces": ["C:\\Users\\toi\\Documents\\Projet"] }
```

IA installée sur le PC (ajoute dans sa configuration MCP) :

```json
{ "mcpServers": { "dis-leo": { "command": "node", "args": ["C:\\chemin\\vers\\dis-leo\\bin\\leo.mjs", "mcp"] } } }
```

IA dans le cloud (ChatGPT) : rends le tableau joignable avec un tunnel HTTP (par exemple `cloudflared tunnel --url http://127.0.0.1:4747`), puis donne l'adresse affichée par `leo cle-mcp`. Le tunnel n'ouvre que `/mcp` : le tableau et l'API `/api/*` refusent les demandes venues d'un tunnel. Préfère la clé dans l'en-tête `Authorization: Bearer <clé>` ; la clé dans l'adresse (`/mcp/<clé>`) se refuse avec `"mcp": { "cleDansAdresse": false }`. Ne partage jamais la clé.

### Tests et éval

```bash
npm test          # tous les tests (node --test), aucune dépendance
npm run eval      # note Léo sur 30 demandes types, sans réseau ni IA
```

La CI ([`.github/workflows/tests.yml`](.github/workflows/tests.yml)) lance `npm test` sous Ubuntu et Windows, avec Node 22 et 24, à chaque envoi sur `main` et à chaque pull request.

`npm run eval` travaille dans un dossier temporaire et écrit `eval/resultats/derniere.json` ; `npm run eval -- --garder <nom>` garde aussi la note. C'est une note, pas un test : certains cas peuvent échouer. On ne modifie jamais un cas pour le faire passer.

### Sécurité

Le tableau n'écoute que sur `127.0.0.1` et demande un jeton de session. Pour signaler une faille : [SECURITY.md](SECURITY.md).

### Contribuer

Lis [CONTRIBUTING.md](CONTRIBUTING.md).

## Licence

Dis Léo est sous licence [AGPL-3.0-or-later](LICENSE). Tu peux l'utiliser, le modifier et le partager. Si tu proposes une version modifiée comme service en ligne, tu dois aussi partager ton code. Composants tiers et copyright : [NOTICE](NOTICE).
