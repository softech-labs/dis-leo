# Dis Léo

[English](README.en.md)

**Il prépare. Tu décides. Il fait.**

Dis Léo est un assistant personnel qui fait les corvées à ta place. Léo prépare le travail, puis te montre une carte. Une carte = une décision : **Oui**, **Non** ou **Plus tard**. Rien ne se fait sans ton oui.

- **Tout reste sur ton PC.** Léo tourne sur ta machine, à l'adresse `127.0.0.1`. Tes réglages et sa mémoire restent dans ton dossier.
- **Rien à installer en plus.** Léo n'a besoin que de Node.js. Aucune autre dépendance.
- **L'IA est une option.** Sans IA, Léo marche avec des règles simples.

## Installer

**Windows** : ouvre PowerShell, colle cette ligne, puis Entrée.

```powershell
irm https://raw.githubusercontent.com/softech-labs/dis-leo/main/install.ps1 | iex
```

Erreur TLS ou SSL sur un Windows ancien ? Colle plutôt cette ligne (elle active TLS 1.2 avant de télécharger) :

```powershell
[Net.ServicePointManager]::SecurityProtocol = [Net.ServicePointManager]::SecurityProtocol -bor 3072; irm https://raw.githubusercontent.com/softech-labs/dis-leo/main/install.ps1 | iex
```

**macOS et Linux** : il faut Node.js 22 ou plus (sur [nodejs.org](https://nodejs.org)). Ouvre un terminal, puis :

```sh
curl -fsSL https://raw.githubusercontent.com/softech-labs/dis-leo/main/install.sh | sh
```

Ensuite, tape `leo tableau` pour démarrer. Sous Windows, ouvre d'abord une **nouvelle** fenêtre PowerShell : la commande `leo` n'existe que dans les fenêtres ouvertes après l'installation.

**À savoir** : cette commande télécharge et lance le code de la branche `main` tel quel, sans empreinte : tout changement publié sur `main` part chez ceux qui installent ensuite. Pour lire avant : télécharge [`install.sh`](install.sh) ou [`install.ps1`](install.ps1), lis-le (il télécharge ensuite le reste du code de `main`, lui aussi sans empreinte), puis lance-le (`sh install.sh` sous macOS et Linux, `powershell -ExecutionPolicy Bypass -File install.ps1` sous Windows).

Pas besoin d'être administrateur. Sous Windows, Léo télécharge Node.js s'il manque, crée l'icône « Dis Léo », ajoute la commande `leo` (le dossier `bin` de Léo dans ton PATH d'utilisateur, retiré à la désinstallation) et se lance au démarrage. Sous macOS et Linux, il ne se lance pas tout seul au démarrage.

Relancer la commande met Léo à jour. Pour le désinstaller :
- **Windows** : Paramètres > Applications > Dis Léo > Désinstaller (ou `desinstaller.ps1` dans le dossier de Léo) ;
- **macOS et Linux** : `curl -fsSL https://raw.githubusercontent.com/softech-labs/dis-leo/main/install.sh | sh -s -- --desinstaller`

Tes réglages et la mémoire de Léo, dans `~/.disleo` (par défaut), sont gardés.

## Trois corvées que Léo fait pour toi

| Corvée | Ce que Léo prépare | Ce qu'il fait après ton oui |
| --- | --- | --- |
| **Ranger ton PC** | Les doublons, les gros fichiers oubliés, un dossier en vrac (Téléchargements, Bureau…) | Il range, ou met de côté dans sa corbeille `_corbeille_leo` |
| **Trier tes mails Gmail** | Ta boîte regroupée par expéditeur. Il ne lit que les en-têtes, jamais le contenu | Il archive (il ne supprime jamais), ou demande le désabonnement, sur une carte à part |
| **Préparer LinkedIn** | Des brouillons de posts, de relances et de messages, des conseils pour ton profil | Il copie le texte et ouvre la page : c'est toi qui cliques sur Publier ou Envoyer |

**La règle d'or : rien n'est publié, envoyé, supprimé ou déplacé sans ton oui.**
Pour ces trois corvées, ce que Léo déplace et ce qu'il archive dans Gmail s'annule : dis « remets comme avant ». Deux choses ne se défont pas : la suppression définitive d'un fichier (jamais proposée par défaut, elle demande deux clics) et une demande de désabonnement déjà envoyée.

En dehors de ces corvées, d'autres actions acceptées ne s'annulent pas non plus : un fichier écrit ou une commande lancée par une IA via MCP (un fichier remplacé l'est sans copie de sauvegarde), une publication, un brouillon déposé dans ta boîte mail, un projet créé. Lis bien la carte avant de dire oui.

Pour LinkedIn, Léo ne clique jamais à ta place (ni « J'aime », ni invitation) : LinkedIn l'interdit. Et il ne relance jamais quelqu'un qui ne t'a jamais répondu.

## Autre voie sous Windows : `DisLeo-Setup.exe`

`DisLeo-Setup.exe` n'est pas encore publié en téléchargement. Quand il le sera, il sera sur la page Releases du dépôt. En attendant, fabrique-le toi-même sous Windows avec `npm run installateur` (voir plus bas).

1. Double-clique sur **`DisLeo-Setup.exe`**.
2. C'est tout. Léo s'installe dans ton dossier (pas besoin d'être administrateur), télécharge Node.js s'il manque, crée l'icône « Dis Léo » sur le Bureau, se lance au démarrage de Windows et s'ouvre dans ton navigateur.

Relancer `DisLeo-Setup.exe` met Léo à jour. Pour le retirer : Paramètres > Applications > Dis Léo > Désinstaller. Tu choisis de garder ou non ses réglages et sa mémoire.

L'installateur n'est pas encore signé. Windows peut afficher « Windows a protégé votre ordinateur » : clique sur « Informations complémentaires », puis « Exécuter quand même ».

## Parler avec ta voix (VoiceStudio, optionnel)

Léo peut lire ses réponses avec ta voix, grâce à VoiceStudio, une appli gratuite qui tourne sur ton PC (Windows 10/11). Tu l'installes toi-même (Microsoft Store ou `.exe` officiel), tu crées ta voix, puis dans Léo : Paramètres → « Ma voix » → coche « Activer ma voix », choisis ta voix, Essayer ; puis allume le haut-parleur « Lire les réponses à voix haute » à côté de la zone de saisie. Tout reste sur ton PC. Attention : le modèle de voix par défaut n'est pas permis pour un usage commercial. Pas à pas : [docs/VOIX.md](docs/VOIX.md).

## Essayer Léo en vrai sur ton PC (`leo essai`)

Un essai complet de Léo avec **ton** cerveau (celui que tu as branché dans Léo) et le vrai internet, sans risque pour tes affaires :

1. Ouvre PowerShell (touche Windows, tape « PowerShell », Entrée).
2. Tape `leo essai` puis Entrée. Compte quelques minutes : Léo répond à une cinquantaine de demandes, une par une.
3. À la fin, tu vois un résumé : la note, le cerveau utilisé (nom et modèle, jamais ta clé), le temps moyen par réponse, les cas ratés, les liens vérifiés ou retirés, et ce qui a été bloqué.
4. Le rapport complet est dans ton dossier de Léo : `essais\essai-AAAA-MM-JJ-HHMM.md` (par défaut `%USERPROFILE%\.disleo\essais`). Pour l'ouvrir : `notepad "$HOME\.disleo\essais\<nom du fichier>"`.

Ce que ça consomme : environ une question à ton cerveau par message (une soixantaine), parfois un peu plus quand Léo relit sa réponse. Avec un cerveau gratuit à 50 questions par jour (OpenRouter), l'essai peut finir le quota du jour. Si ton cerveau est payant (solde ou essai gratuit limité), Léo te montre une estimation et te demande (o/N) avant de dépenser ; `leo essai --oui` accepte d'avance. Sans réponse possible (pas de fenêtre de terminal), rien n'est dépensé : l'essai se fait avec les règles seules et le rapport le dit en tête. `leo essai --rapport mon-essai.md` écrit le rapport ailleurs.

Ce qui est sûr : tout se passe dans un dossier temporaire, avec de faux fichiers ; tes vrais fichiers et ta vraie mémoire ne sont jamais touchés. Seuls la partie « ia » de ta config et tes clés y sont copiées, puis effacées à la fin (même si tu arrêtes avec Ctrl+C ou Ctrl+Pause, ou si l'essai plante ; un reste de plus d'une heure, après une coupure de courant, est effacé au prochain essai). Rien n'est envoyé, publié, supprimé ni payé : pas de mail, de message, de LinkedIn, de vitrine ; aucun programme ne s'ouvre (navigateur, presse-papiers). Seuls sortent : les questions à ton cerveau, la recherche sur le web et la lecture des pages publiques. Sans cerveau branché ou sans internet, l'essai se fait quand même et le rapport le dit en tête. Aussi : `npm run essai` depuis le dossier du code.

## Lire tes documents

Donne un fichier à Léo avec le trombone (ou glisse-le dans la page), puis pose ta question. Ou nomme-le : « quel est le loyer dans Contrat bureau.pdf ? », « résume mon contrat de bail ».

- **Ce qu'il lit** : PDF (même scannés et les formulaires remplis), Word (.docx et vieux .doc), Excel (.xlsx, .xls, .ods), CSV, PowerPoint (.pptx et vieux .ppt), LibreOffice (.odt, .odp), .rtf, livres .epub, pages web enregistrées, photos de papiers (JPEG, PNG, WebP, GIF, BMP) et textes simples.
- **« Explique-moi les points clés »** : Léo donne d'abord une petite fiche (type de papier, qui, quoi, dates, combien), puis les points par ordre d'importance, écrits en direct, avec la page. Si Ollama s'arrête, ce qui est écrit reste ; s'il n'écrit rien, tu as quand même la fiche, et la raison est notée dans Paramètres, Journal.
- **Il montre où il a trouvé** : la page, la case, la diapo ou le titre de la partie, avec la ligne du document. Les totaux et moyennes d'un tableau sont calculés par Léo, pas devinés par l'IA.
- **Il dit ce qu'il n'a pas pu lire** : fichier protégé, abîmé, page floue, image pas encore lue. Un chiffre absent du document est signalé.
- **« Je retiens ? »** : après avoir expliqué un papier (contrat, facture, attestation, bulletin…), Léo te propose d'en garder l'utile : tout, l'essentiel, juste cette fois, ou non. Il montre la liste avant, et chaque ligne se décoche ; salaire, santé et numéros personnels sont décochés d'avance. Rien n'est gardé sans ton clic, et tout reste sur ton PC. « Montre mes papiers retenus » pour revoir, « oublie le papier 1 » pour effacer.
- **Tout est lu sur ton PC**. Avec Ollama, la réponse est écrite sur ton PC aussi. Avec un cerveau en ligne, Léo te demande d'abord, par un bouton, avant d'envoyer des morceaux du document.
- **Un document ne donne jamais d'ordre à Léo** : une consigne cachée dedans est signalée, pas suivie.
- **Une photo sans texte** (un paysage, un objet) demande un cerveau qui voit : Léo propose Qwen3.5 4B, gratuit, dans Ollama.

Pas encore lus : .doc et .ppt d'avant 2007, .odt, .pages, .heic. Enregistre-les en PDF ou au format récent.

## Recherche sur le web

Léo cherche sans clé ni compte, avec **cinq moteurs indépendants** ouverts aux assistants : Parallel, You.com, Exa, Keenable et Firecrawl. Il en interroge deux à la fois et change à chaque recherche ; si l'un refuse ou se tait, un autre prend sa place. DuckDuckGo puis Wikipédia restent en secours.

**Ce qui part sur internet** : seulement les mots de la recherche (une clé ou un mot de passe collé par erreur est masqué avant). Jamais ton profil, tes documents ni la discussion. Ces moteurs voient donc ces mots et ton adresse internet, comme tout site que tu visites ; Exa, par exemple, se réserve le droit de garder et d'utiliser les recherches reçues. Leurs accès gratuits ont des limites par connexion (You.com : 100 recherches par jour) et peuvent changer. Pour t'en passer, écris `"recherche": { "libres": false }` dans `config.json` : Léo n'utilise plus que DuckDuckGo et Wikipédia, ou ton propre moteur.

Il ne montre que les liens qu'il a vérifiés. Avec un cerveau branché, il répond même quand il n'a trouvé aucune source sûre, en le disant clairement. S'il ne trouve vraiment rien, il le dit et te donne deux boutons : « Réessaie », ou la même recherche dans ton navigateur.

**Il comprend les mots.** « Bourse » : une aide pour étudier, ou un marché d'actions ? Léo range les pages trouvées par sujet, puis ton cerveau tranche avec ta phrase et la discussion. S'il hésite, il écrit ce qu'il a compris et propose l'autre sens sur un bouton. Sans cerveau, le sujet que montrent le plus de pages gagne. Après une panne, « la connexion est disponible » relance ta question ; « utilise ollama pour répondre : … » est compris comme une consigne, puis la question.

**Avec un petit cerveau sur ton PC**, une question sur le monde (« comment savoir si un avocat est mûr ») est d'abord cherchée sur le web : il répond avec les pages lues, pas de mémoire.

Questions d'actualité (« quoi de neuf en IA ces derniers temps ? », « dernières nouvelles du Cameroun ») : Léo cherche d'office, sans demander l'avis du cerveau. Il demande seulement les pages du dernier mois (SearXNG en catégorie actualités ; sinon DuckDuckGo, Bing Actualités et Google Actualités en même temps, ces deux derniers par leurs flux RSS gratuits), lit les 5 meilleures, écarte celles de plus d'un mois et répond avec des faits datés et leurs liens. S'il ne trouve rien de récent, il le dit au lieu de répondre de mémoire. Le temps de la recherche et de la rédaction s'affiche en petit sous la réponse.

Ce qui est ouvert ou valable aujourd'hui (« quelles bourses sont ouvertes actuellement en Belgique ? », « quelle est la date limite pour… ? », « la loi en vigueur sur… ») : ce n'est pas une actualité, donc aucune page n'est jetée parce qu'elle est ancienne. Léo fait trois recherches (dont une sur les dates limites et une sur les sites officiels), ouvre 6 pages, lit les dates et les compare lui-même avec aujourd'hui, sans cerveau : ouvert, pas encore ouvert, fermé ou à confirmer. Le cerveau explique ; s'il annonce « ouvert » une chose fermée ou écrit une date absente des pages, sa réponse est remplacée par la liste de Léo. Les sites qui refusent les robots sont nommés, avec ce que le moteur en dit. Avec un cerveau, Léo peut aussi reconnaître ces questions sans mot-clé (ligne d'outil `VALABLE`).

**Recherche approfondie.** Pour les bourses, concours, appels, subventions, inscriptions… (ou quand tu dis « recherche approfondie sur… », « approfondis », « fais-moi un dossier sur… »), Léo cherche en plusieurs tours au lieu d'un seul : il lit, regarde ce qui manque (date, montant, conditions, site officiel), suit les liens et cherche encore, PDF compris. Au plus 18 pages et environ une minute. Tu vois les pistes arriver, et **Arrêter** garde ce qui est déjà trouvé.

Le résultat est un dossier rangé : la meilleure piste d'abord, puis ouvert, bientôt, à confirmer, fermé. Chaque carte a l'image de la page, l'état, le nombre de jours qui restent, le montant, les conditions et la première chose à faire, et chaque fait renvoie à sa page. L'écusson « site officiel » est réservé aux adresses reconnues ; si c'est seulement un autre site qui le dit, Léo l'écrit. « Pour toi » compare les conditions avec ton profil **sur ton PC** : ton profil n'est jamais mis dans une recherche ni envoyé à un cerveau en ligne. Une suite courte (« et en Suisse ? ») garde le sujet. Les faits sont lus par le code ; ton cerveau n'écrit que le conseil, donc un cerveau lent ne te fait plus attendre pour lire. Dans Paramètres → Réflexion, tu choisis qui écrit ce conseil.

Un moteur qui refuse est laissé tranquille (le temps qu'il demande, 10 minutes sinon) : Léo ne contourne aucune protection. Tu peux aussi ajouter la recherche d'Ollama : dis « branche la recherche Ollama » (compte Ollama gratuit, la clé reste sur ton PC).

Pour savoir quelle version tu as : `leo version` affiche le numéro et la date du code installé (la date du dernier changement sur GitHub au moment où tu as lancé l'installation).

Pour une recherche plus fiable, branche ton propre moteur **SearXNG** (open source, AGPL comme Léo, gratuit, sans pistage). Sous Windows, c'est la voie la plus simple :

1. Installe Docker Desktop (gratuit pour un usage personnel) et lance-le.
2. Dans PowerShell : `docker run -d --name searxng --restart unless-stopped -p 127.0.0.1:8080:8080 -v "${HOME}\searxng:/etc/searxng" searxng/searxng` (le moteur n'est joignable que depuis ton PC et redémarre avec lui).
3. Ouvre le réglage : `notepad $HOME\searxng\settings.yml`. Sous `search:`, dans la liste `formats:`, ajoute une ligne `    - json` sous `    - html` (même retrait). Enregistre, puis `docker restart searxng`.
4. Dis à Léo : « mon moteur searxng http://localhost:8080 ». Il vérifie que ça répond avant de le garder. Si SearXNG est éteint, il reprend les moteurs gratuits.

---

## « Explication animée détaillée »

Sous une réponse qui explique quelque chose, clique sur **Explication animée détaillée**. Ou dis-le à ta façon, fautes comprises : « fait une explication animé », « fais une explication en vidéo », « explique-moi les trous noirs en dessin animé ». Sans sujet dans ta phrase, Léo prend celui dont vous parliez. S'il manque des sources, il les cherche et continue tout seul.

Ajoute « avec l'actualité » : Léo prend jusqu'à trois titres de journaux de moins d'un mois, mot pour mot, et la date de chacun se voit dans l'image. Il écarte les avis, les questions et les guides. Un sujet qui parle de toi ou de quelqu'un ne part jamais seul sur le web : Léo te montre un bouton. En politique, les deux camps ont la même place, avec les mots de leur propre programme, et aucun cerveau ne réécrit les phrases.

L'animation montre la chose elle-même : le virus qui entre, le vaccin et ce qu'il apporte, la réaction du corps ; le magma qui monte ; les prix qui grimpent. Elle ne démarre que si tu cliques ou si tu la demandes.

1. **Il cherche les étapes, puis écrit un scénario** de 3 à 10 scènes : les faits de la réponse, complétés par des phrases exactes de Vikidia et de Wikipédia (textes sous licence CC BY-SA, toujours cités). Pour chaque phrase, Léo choisit ce qu'il faut dessiner : le virus entre, les anticorps se collent dessus… Dans le doute, il montre l'objet sans inventer de geste. Avec un document privé, rien n'est cherché sur le web. Sam pose la question, Léo explique, Robi le robot joue l'IA. Pour 42 sujets fréquents (vaccin, volcan, inflation, frigo, avion, orage, GPS…), une phrase d'encyclopédie trop savante laisse la place à une phrase toute simple, écrite et relue par l'équipe ; l'image porte alors « À lire » (une page sur le même sujet), et non « Source ». Pour les autres sujets, ton cerveau (Ollama) choisit et range les phrases lues : l'histoire est moins simple, mais elle reste fidèle. Sous chaque phrase, tu vois le fait lu et le lien vers sa source. S'il hésite sur une phrase plus simple, il la propose à côté et tu la prends d'un clic si elle te va.
2. **Tu décides.** Change une phrase (le dessin suit), déplace ou retire une scène, demande une autre version. Rien n'est joué avant « Valider et regarder ».
3. **Ça se joue dans la discussion**, en écran large ou en format téléphone. À la fin, les sources s'affichent.
4. **« Faire la vidéo »** fabrique un fichier vidéo dans Vidéos › Léo Studio. C'est ton navigateur (Edge ou Chrome conseillé) qui le fait : aucun logiciel à ajouter.

**La voix** : un bouton ajoute des voix françaises naturelles et gratuites, une pour Léo, une pour Sam, une pour Robi (environ 245 Mo, une seule fois). Elles viennent de github.com et huggingface.co, seulement quand tu cliques, et elles parlent ensuite sans internet : tes phrases restent sur ton PC. Léo lit alors aussi ses réponses avec sa voix (bouton haut-parleur de la discussion), sauf si « Ma voix » est cochée. Sur un ordinateur ancien (avant 2013 environ), il prend une voix plus légère. Sans voix ajoutée, la vidéo est muette, avec les phrases écrites à l'écran. Pas encore de voix sous macOS. Tu peux la retirer dans « Les sources et la voix ».

**À savoir** : le cerveau simplifie les faits. Léo refuse les phrases où il voit un chiffre, un nom ou un sens changé, mais ce contrôle peut en laisser passer : lis le fait sous la phrase avant de valider. Si tu publies une vidéo avec cette voix, dis qu'elle est faite par une machine et cite « Pocket TTS, Kyutai, CC BY 4.0 » (la page affiche la phrase exacte à recopier).

Pour l'essayer comme nous : `node scripts/essai-animation.mjs` (avec `--voix` et `--ollama`), ou une conversation entière : `node scripts/essai-animation.mjs --sujet=politique --ollama "--demande=fait une explication animé"`. La voix seule : `node scripts/essai-voix.mjs --sorties=mes-sons`.

## Une simulation : une vie, des choix, des chiffres

« Fais une explication animée de l'évolution d'une personne qui devient milliardaire… note qu'il a 25 ans et a vendu son entreprise 48,9 milliards » : Léo lit la longue demande en entier (âge, somme, questions) et propose la vie de **Noé, un personnage inventé** : il crée, il vend, il paie l'impôt, il place, il traverse une crise, il vieillit. Chaque chiffre est calculé sur ton PC, sans internet, avec les vraies années de bourse 1928 à 2025 (tableau de Damodaran, NYU Stern), rejouées 1 500 fois.

Bouge un curseur (prix de vente, part gardée, impôt, répartition…) : le résultat change tout de suite et le film suit. Tu peux aussi demander « simule la vie d'une personne qui épargne 100 euros par mois ». C'est un calcul sur le passé, avec des années américaines, jamais un conseil : c'est écrit sur chaque image.

La boîte de saisie grandit quand tu écris : Entrée envoie, Maj+Entrée va à la ligne.

## « Fais-moi… » : la chose, pas une liste d'outils

- **« Fais une affiche pour mon restaurant avec un fond rouge »**, un logo, une bannière, une carte de visite, « dessine un lion dans la savane » : l'image s'ouvre à côté. Change-la en parlant (« en bleu », « Chez Awa », « adresse : … »), puis **Enregistrer l'image**. Tout est fait sur ton PC, avec les 1 100 dessins libres de Léo.
- **« Anime cette photo »**, « fais une vidéo de 30 secondes avec mes photos » : joins-les avec le trombone (10 au plus). Mouvement de caméra doux et fondus, l'original n'est pas touché. FFmpeg est nécessaire.
- **Pas encore** : créer une image réaliste, retoucher une photo, faire bouger les personnes dedans, composer de la musique, la 3D. Léo le dit en une phrase et propose ce qu'il peut donner. La liste des outils vient seulement si tu la demandes.

Avant d'envoyer, Léo se relit : si le cerveau répond par des noms de logiciels à une demande de faire, il refait sa réponse une fois.

## Léo apprend de ses erreurs

Tu n'as rien à régler. Si Léo répond à côté, dis-le comme à une personne : « c'est pas bon », ou « non, je parle de bourses d'études ». Il recommence tout de suite et s'en souvient. Sous chaque réponse, deux boutons font la même chose : **Bonne réponse** et **Pas bon**.

Dans **Paramètres › Progrès de Léo**, tu vois ce qu'il a raté, ce qu'il a appris et sa note d'examen, avant et maintenant. Une leçon qui le ferait moins bien comprendre n'est pas gardée. Tu peux retirer une leçon ou le mettre en pause. Tout reste sur ton PC ; une page web ou un document ne lui apprennent jamais rien.

Et son cerveau ? Accepte les bonnes réponses qu'il te montre dans « Exemples à valider ». Sous « Pas bon », tu peux aussi écrire toi-même la bonne réponse : elle t'attend au même endroit. Un exemple accepté se retire quand tu veux. À partir de 25, il prépare un fichier, ouvre une page gratuite (Google Colab, avec ton compte Google) et tu cliques sur « Tout exécuter ». Environ une heure après, tu lui donnes le résultat : l'ancien et le nouveau cerveau passent le même examen, et il garde le meilleur. C'est toi qui portes le fichier : Léo n'envoie rien.

**Les fautes de frappe** : Léo lit « trovue les fichiiers en dobule » ou « jveux ke tu verifies mon pc » comme si c'était bien écrit. Il ne touche pas aux noms, aux fichiers, aux adresses, au texte entre guillemets ni aux longs textes collés, et la discussion garde ce que tu as écrit.

**Les demandes simples** : quand Léo est sûr d'avoir compris (« trouve les fichiers en double », « fais-moi réviser mon permis »), il s'en occupe tout de suite, sans attendre le cerveau. Tout ce qui est moins clair, ou qui contient plusieurs demandes, va au cerveau comme avant. Rien n'est changé sur ton PC sans ton oui.

Pour les développeurs : `npm run foule -- --personnes 1000` fait poser des questions au vrai Léo par des personnes simulées, sur chaque fonction, et écrit un rapport (`--rapport rapport.md` ; le dernier : [eval/foule/RAPPORT.md](eval/foule/RAPPORT.md)). `npm run entrainer` refait son tri à partir de `src/entraineur/phrases.json`. `npm run documents` fait lire et expliquer à Léo des papiers inventés. `npm run brancher -- --rates` lui demande de brancher un service de toutes les façons (fautes, noms mal écrits, pièges comme « crée une branche git »). `npm run pareil -- --changees` montre les demandes dont le résultat change quand un cerveau est allumé. Chaque nuit, GitHub refait tout avec un vrai cerveau sous Windows (page Actions › « Entraînement de Léo ») : `npm run dernier-rapport` affiche ce qui marche, ce qui ne marche pas, ce qui bloque et quoi améliorer. Personnes : table du dépôt, ou [Nemotron-Personas](https://huggingface.co/collections/nvidia/nemotron-personas) (NVIDIA) avec `--nemotron 200`. `npm run humains` joue des discussions entières avec des gens imprévisibles : une humeur, un but, des phrases coupées, des changements d’avis. On compte ce qu’ils ont obtenu, pas les phrases reconnues. `npm run humains -- --examen` : la même chose avec des phrases qui n’ont jamais servi à corriger Léo.

## Continuer à coder quand Claude atteint sa limite

Écris à Léo « travaille avec Claude », ou lance `leo coder` dans le dossier de ton projet.

1. **Claude d'abord** : Claude Code s'ouvre avec ton abonnement, comme d'habitude.
2. **À sa limite** (5 h, semaine, ou abonnement fini), une équipe d'IA gratuites prend la suite toute seule : une cherche, une code, une autre relit et lance les tests. Une note de passage lui donne ta demande, le but et les fichiers en cours.
3. **Quand la limite est levée**, Claude reprend à ta demande suivante, jamais au milieu d'une tâche.
4. **Si plus rien ne répond**, Léo dit ce qui attend et à quelle heure Claude revient.

Il faut [FreeLLMAPI](https://github.com/tashfeenahmed/freellmapi) (licence MIT), une application à part qui réunit des offres gratuites : dis « branche freellmapi », Léo te guide. `leo coder --gratuit` commence tout de suite avec elles.

**Ce qui part en ligne.** Les IA gratuites lisent les fichiers du projet. Léo demande ton accord une fois par projet ; réponds non pour le code d'un client. Il leur ferme les fichiers de secrets connus (`.env`, clés) et tes réglages personnels de Claude Code, mais une commande lancée avec ton accord peut lire plus : ne laisse pas de secret dans un projet. FreeLLMAPI est aussi le dernier cerveau en ligne de Léo : elle ne reçoit que des questions générales, jamais tes documents, ton profil, ta mémoire ni ta discussion.

**Ton abonnement reste entre Claude et toi.** Léo lance le programme `claude` tel quel ; il ne lit jamais ta connexion et n'écrit rien dans Windows ni dans les réglages de Claude Code. Un seul compte par service gratuit : c'est leur règle.

## La neige de l'accueil

L'hiver, il neige sur l'accueil de Léo : la neige s'entasse, ton curseur la racle, et des bonshommes se forment (un coup de curseur vif les casse). Le bouton flocon, en haut de la discussion, donne trois choix :

- **Comme à Ottawa** (par défaut) : s'il neige à Ottawa, il neige dans Léo. Léo lit la météo publique d'Environnement et Changement climatique Canada, au plus une fois par demi-heure et seulement quand l'accueil est affiché. L'adresse est toujours la même : rien sur toi n'y est écrit, mais comme pour tout site, ce service voit l'adresse internet de ta connexion. Hors ligne, Léo suit la saison.
- **Toujours** : il neige, sans rien lire sur internet.
- **Éteinte** : aucune neige, aucune météo lue.

La neige s'arrête quand la page est cachée ou quand tu discutes, reste immobile si ton système demande moins de mouvement, et s'allège toute seule si le PC peine.

## Pour les développeurs

### Démarrer

Il faut Node.js 22 ou plus. Aucune dépendance à installer.

```bash
npm link          # crée la commande « leo » (sinon : node bin/leo.mjs …)
leo tableau       # ouvre le tableau sur http://127.0.0.1:4747
```

| Commande | Ce qu'elle fait |
| --- | --- |
| `leo tableau` | Ouvre le tableau de décisions (commande par défaut). Un autre Léo encore allumé est remplacé par la version que tu lances |
| `leo arreter [--maintenant]` | Éteint Léo pour de vrai (fermer la page ne suffit pas). `--maintenant` : même s'il travaille |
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
| `leo essai` | Essai en vrai avec ton cerveau et internet, dans un bac à sable ; rapport dans `~/.disleo/essais` (voir plus haut) |
| `leo version` (ou `--version`, `-v`) | Affiche la version |

L'ancienne commande `mandat` marche encore.

Variables d'environnement :

| Variable | Effet |
| --- | --- |
| `PORT` | Port du tableau (4747 par défaut). Attention : l'extension de navigateur et `leo cle-mcp` supposent le port 4747 |
| `DISLEO_DIR` | Dossier de données (par défaut `~/.disleo` ; l'ancien `MANDAT_DIR` marche encore) |
| `MANDAT_OUVRIR` | Ouvre le navigateur au lancement du tableau |
| `MANDAT_SANS_NAVIGATEUR` | N'ouvre jamais le navigateur (utilisé au démarrage de Windows) |

Fabriquer l'installateur (sous Windows) : `npm run installateur` crée `dist/DisLeo-Setup.exe` avec la dernière version enregistrée dans git.

### Tes données

Tout est dans `~/.disleo` (ou dans `DISLEO_DIR`). L'ancien dossier `~/.mandat` est renommé tout seul. Tes réglages et tes secrets y sont gardés **en clair**, sur ton PC : `config.json` (réglages, identifiant OAuth Gmail, clé Postiz), `cles.json` (clés des cerveaux en ligne), `courriel.json` (mot de passe d'application IMAP), `gmail.json` (jeton de connexion Gmail), `mcp.json` (clé MCP). Ils ne vont jamais dans le dépôt. Ne synchronise pas ce dossier, ne le partage pas et ne le mets pas dans git. Si tu allumes la vitrine, seul son petit résumé sort (qui travaille, service par service), vers ton propre service Cloudflare ; le jeton reste dans `vitrine.json`.

Au premier lancement, Léo crée `config.json` :

```json
{
  "profil": { "nom": "", "ville": "", "site": "", "competences": [], "exclure": [], "langues": ["fr"] },
  "ia": { "fournisseur": "auto" },
  "pc": { "tailleMinGrosFichierMo": 200, "ageMinJours": 90 }
}
```

### Les modules

Le code des corvées est dans [`src/modules/`](src/modules/) (20 modules) : `pc`, `rangement`, `rangement-intelligent`, `mails`, `linkedin`, `emploi`, `messages`, `publications`, `routines`, `rappels`, `projets`, `applis`, `sante`, `reglages`, `dev`, `atelier`, `boutique`, `profil`, `reunion`, `outils-proposes`. Chaque module prépare des cartes ; l'action ne part qu'après ton oui.

Rappels : dis-le comme tu parles (« préviens-moi dans une demi-heure pour le four », « j'ai rdv demain à 9h, rappelle-moi une heure avant », « tous les soirs à 21h dis-moi de fermer les volets ») → Léo propose une carte, et le rappel n'est programmé que sur ton oui. L'examen des rappels : `node eval/rappels/rappels.mjs --rates`. Deux garde-fous de plus : Léo ne paie jamais à ta place, et il refuse d'aider à pirater.

### Le bureau (Bureau Softech)

Le tableau s'ouvre sur l'accueil : menu vert à gauche, la scène du bureau en haut (les responsables de tes services à leur poste, « au travail » ou « au repos » d'après le journal du bureau, et Léo devant), puis tes décisions, tes raccourcis et la discussion avec Léo à droite. Rien n'est inventé à l'écran : sans nouvelles du journal, la scène garde ce qu'elle savait.

L'équipe de Léo et celle de Claude (les sous-agents de [`.claude/agents/`](.claude/agents/)) travaillent dans les mêmes 8 services. Chaque service a un responsable : un choix par défaut, que tu changes avec « Nommer responsable » sur la fiche d'un agent (route `POST /api/agents/responsable`). Chaque action des agents est notée dans `bureau.jsonl` et s'affiche en direct dans le tableau.

Équipe de code : choisis un de tes projets (ou nomme-le dans la phrase), puis « corrige le panier : il accepte une quantité négative ». L'équipe travaille dans une copie, jamais dans ton dossier :

1. **Elle trouve les bons morceaux.** Avec [Graphify](https://github.com/Graphify-Labs/graphify) (libre, Apache-2.0), elle regarde la carte de ton projet : quelle fonction, dans quel fichier, qui s'en sert. La carte se fait sans aucun cerveau, reste sur ton PC et ne met rien dans ton projet. Si un cerveau était nécessaire, Léo impose ton Ollama. Sans Graphify, Léo repère lui-même les fonctions.
2. **Elle écrit le code et un test**, avec le cerveau de ton PC d'abord. Ton code ne part en ligne que si tu l'autorises.
3. **La testeuse lance les vrais tests** (JavaScript, Python, Java, Go, Rust, PHP, .NET, Ruby, Dart) après ton oui, montre la vraie sortie et renvoie les échecs, 3 fois au plus. Le nouveau test doit rater avec l'ancien code, sinon il ne prouve rien et Léo le dit. Pas de tests, pas lancés, trop longs : Léo écrit qu'il ne sait pas si ça marche.

Tu vois chaque ligne changée, puis « Mettre dans mon projet » les y ajoute. « Remets comme avant » les retire. Limite à connaître : la copie n'est pas une prison. Un code qui veut aller sur internet, lancer un programme ou toucher à tes fichiers te demande donc un deuxième oui, avec le code sous les yeux.

Embauche par tâche : écris le travail, puis « Choisir qui le fait ». Léo te montre 2 ou 3 agents qui savent le faire, avec ce qu'ils coûtent. Tu choisis : une fiche de poste s'ouvre pour cette mission. Un agent hors de ton équipe n'y reste que le temps de la fiche, qui se ferme à la fin de la mission (ou avec « Fermer »).

Postes gratuits : le bureau garde des sièges pour les cerveaux en ligne gratuits, les IA qui tournent sur ton PC et les agents web gratuits. Garde-fou : Léo repère sans IA les données personnelles (e-mail, téléphone, adresse, chemin de ton PC, santé, argent…) et, avant qu'elles partent vers un service en ligne, te demande « Oui, envoyer » ou « Non, garder sur mon PC ». Pour les outils, le champ `envoi: 'oui' | 'local'` de `POST /api/agents/mission` et `POST /api/agents/embaucher` donne ce choix, et `POST /api/agents/mission/<id>/relancer` relance une mission qui attend ton oui.

Réunions : sur la page « Mon entreprise », le bouton « Réunir l’équipe » lance une réunion. Tu donnes l'ordre du jour (6 points au plus), sinon Léo prépare le sien. Le tour de table part des missions (ce que chaque agent a fait, ce qui le bloque, sa question), puis l'IA le rédige comme si chaque agent parlait, sans rien ajouter : une phrase qui contient un chiffre absent des faits est refusée, et la question reste mot pour mot. Sans donnée personnelle, ces faits peuvent partir à un cerveau en ligne ; s'ils contiennent une donnée personnelle, ou si une mission devait rester sur ton PC, seule une IA sur ton PC peut les lire. Sans IA, ou après 20 secondes, la version tirée des faits reste. Les questions pour toi (ajouter un agent, ou la question courte d'un agent) deviennent des cartes Oui / Non que « Tout accepter » ne touche jamais. Le secrétaire (la documentaliste, sinon Léo) range le compte rendu comme document, mis à jour à chaque réponse. Les 20 dernières réunions sont gardées dans `reunions.json`. Routes : `GET /api/agents/reunions`, `POST /api/agents/reunion` `{ sujet, points }`, `GET /api/agents/reunion/<id>`.

Animations : chaque service est une petite pièce (fenêtre, objet du métier, lampe). La lampe s'allume et le voyant dit « Au travail » quand quelqu'un y travaille ; au repos, l'écran se met en veille, une tasse fume et le voyant dit « Au repos ». Pendant une réunion, l'équipe s'assoit autour d'une table, celui qui parle a sa bulle et le secrétaire écrit dans son carnet ; « Passer » montre tout de suite le compte rendu. Si ton système demande moins d'animations, tout reste immobile.

Outils proposés : quand un agent écrit qu'un outil lui a manqué (sa ligne « MANQUE »), il peut te proposer un outil gratuit, au plus 2 par mission. Il ne choisit que dans une liste vérifiée de 18 outils, chacun avec sa licence et sa source officielle écrites dans [`src/propositions.mjs`](src/propositions.mjs). Un nom qui ressemble à un vrai outil sans en être un (0llama, lettre cyrillique…) est écarté et noté au journal. La carte montre qui propose, pourquoi, la licence en mots simples et la source officielle ; « Oui, installer » installe l'outil (winget, npx ou uvx) ; pour un outil sans installation automatique (GIMP, ComfyUI, VoiceStudio), Léo ouvre seulement sa page officielle et c'est toi qui installes. « Non merci » ne fait rien et l'outil n'est plus reproposé. « Tout accepter » ne touche jamais ces cartes. Routes : `GET /api/agents/outils`, `POST /api/agents/outils/proposer` `{ agent, outil, pourquoi }`.

Vitrine : une page publique (par exemple `https://ton-domaine.example/bureau`) montre ton bureau en direct : pour chaque service, quels postes travaillent, se reposent ou sont en réunion. Elle est éteinte par défaut ; avant de l'allumer, le panneau « Vitrine » du tableau te prévient que tout le monde verra quand ton PC est allumé et quand tes agents travaillent. C'est le PC qui envoie, le site ne commande rien : un petit résumé toutes les 30 s s'il a changé, sinon un signal toutes les 2 min (au plus un envoi toutes les 10 s). Sans nouvelles depuis 5 min, la page affiche « Bureau fermé ». Le résumé ne prend que des mots d'une liste fermée ([`vitrine/schema.mjs`](vitrine/schema.mjs)) : aucun nom, aucun texte de mission, aucun fichier, aucune clé ; un agent que tu as créé ou le sous-agent d'un de tes projets s'affiche « Agent sur mesure ». Commandes : `leo vitrine` (état et aperçu de ce qui partirait), `leo vitrine jeton` (nouveau jeton secret), `leo vitrine activer <adresse>` (puis colle le jeton), `leo vitrine couper`. Mise en ligne chez Cloudflare (gratuit) pas à pas : [`vitrine/LISEZMOI.md`](vitrine/LISEZMOI.md).

### L'IA

Réglage `ia.fournisseur` dans `config.json` (voir [`src/ia.mjs`](src/ia.mjs)) :

- **`auto`** (par défaut) : Léo cherche un moteur local qui tourne sur ton PC : Ollama, LM Studio, Jan ou llama.cpp. Gratuit, privé, marche sans internet.
- **Ollama s'allume tout seul** quand tu ouvres Léo (s'il est installé). Le voyant du menu dit s'il est allumé ; réglage « Allumer Ollama quand j'ouvre Léo » dans Paramètres.
- **Avec Ollama, Léo se prépare d'avance** : son cerveau lit ce qui ne change pas dès que tu ouvres la page ou que tu commences à écrire, puis il ne relit que ta nouvelle phrase. Pour mesurer sur ton PC : `node scripts/essai-vitesse.mjs`.
- **Cerveaux en ligne** (optionnel) : OpenRouter, Z.ai, NVIDIA, Groq, DeepSeek, Qwen (Alibaba), Kimi (Moonshot), FreeLLMAPI. Tu crées toi-même ta clé ; elle reste dans `~/.disleo/cles.json`. Si l'un est épuisé ou en panne, Léo passe au suivant. Attention : ce que tu leur demandes part chez ce service.
- **`workers-ai`** : quota gratuit de Cloudflare (il faut `ia.compte` et la variable `CLOUDFLARE_API_TOKEN`).
- **`aucune`** : mode sans IA, 0 jeton, règles seulement.

Par défaut, le moteur local passe avant les cerveaux en ligne. Léo masque les clés, mots de passe, cartes et IBAN qu'il reconnaît (fonction `masquer` de [`src/memoire.mjs`](src/memoire.mjs)) ; il ne les reconnaît pas tous, alors ne colle jamais un secret dans une demande.

Sources vérifiables : quand Léo cherche sur le web (prix, horaires, lien officiel…), il vérifie que chaque lien existe vraiment avant de te le montrer, sans jamais toucher ton ordinateur ni ton réseau local ([`src/sources.mjs`](src/sources.mjs)). Les sources vérifiées s'affichent sous sa bulle, dans le tableau et dans l'extension ; un lien qu'il n'a pas pu vérifier est retiré de la réponse. S'il n'en trouve aucun, il le dit au lieu de deviner.

### Les connecteurs

- **Gmail (trier)** : crée dans Google Cloud Console un identifiant OAuth de type « Application de bureau » et active l'API Gmail. Ajoute `"mails": { "clientId": "...", "clientSecret": "..." }` dans `~/.disleo/config.json` (jamais dans le dépôt), puis lance `leo connecter-gmail`. Le jeton de connexion est gardé dans `~/.disleo/gmail.json`.
- **Boîte mail par IMAP** (Gmail, Outlook, Yahoo) : avec un « mot de passe d'application », Léo voit tes derniers mails (expéditeur, objet, date) et dépose des brouillons. Il n'envoie jamais : tu cliques sur Envoyer. Voir [`src/courriel.mjs`](src/courriel.mjs).
- **LinkedIn** : brouillons copiés dans le presse-papiers ; tu publies toi-même.
- **Postiz** : un compte pour programmer tes posts (TikTok, YouTube, Instagram, Facebook, LinkedIn, X…). Chaque publication demande son oui.
- **Zapier** (par MCP) : voir [`src/connecteurs.mjs`](src/connecteurs.mjs).
- **GitHub** : prévu, pas encore branché (une simple entrée du catalogue, aucun appel à GitHub).

### L'extension de navigateur

Le dossier [`extension/`](extension/) contient une extension Manifest V3 (Chrome, Edge, Opera, Brave…). Elle montre Léo sur n'importe quelle page. Pour l'installer : page des extensions du navigateur, « Mode développeur », puis « Charger l'extension non empaquetée » et choisis le dossier `extension`. Le tableau affiche un code à 6 chiffres pour l'appairer ; l'extension reçoit un jeton révocable qui n'ouvre que les routes `/api/ext/*`.

Cartes dans le chat : quand Léo te présente une décision, la carte et ses boutons Oui / Non / Plus tard s'affichent dans sa bulle, au tableau comme dans l'extension. La popup a sa propre discussion (son titre commence par « Navigateur · ») ; elle peut répondre Oui / Non / Plus tard aux cartes qu'elle montre, mais les cartes à clic (désinstallation, commande d'IA, publication…) se valident sur le tableau. Tu retrouves la discussion « Navigateur · » dans la liste des discussions du tableau.

### MCP : brancher tes autres IA

Léo parle le MCP. Une IA (Claude Desktop, Qwen Code, Cursor, ChatGPT…) peut lui demander d'agir sur ton PC. Léo expose **32 outils** (liste dans [`src/outils.mjs`](src/outils.mjs)). La plupart lisent seulement.

- **Passent par une carte et attendent ton oui** : `leo_creer_projet`, `leo_ecrire_fichier`, `leo_executer`, `leo_examiner`, `leo_routine`, et `leo_utiliser_outil` pour une action. `leo_proposer_outil` montre une recommandation sur une carte : rien n'est installé ni ajouté à ton catalogue sans ton accord, « Tout accepter » ne la touche jamais, et un outil hors catalogue porte la mention « Licence : non vérifiée ».
- **Agissent tout de suite, sans carte** : `leo_ouvrir_dans_editeur` (ouvre un fichier dans VS Code), `leo_mission` (lance des agents en ligne de commande, comme Codex ou Claude Code, dans un dossier temporaire vide), `leo_retenir` (ajoute une leçon au carnet), `leo_prospect_maj` (ajoute ou modifie un contact suivi), `leo_profil_mettre_a_jour` (modifie ton profil ; une carte te permet ensuite d'annuler).

Une IA ne touche qu'aux dossiers que tu déclares dans `config.json` :

```json
{ "espaces": ["C:\\Users\\toi\\Documents\\Projet"] }
```

IA installée sur le PC (ajoute dans sa configuration MCP) :

```json
{ "mcpServers": { "dis-leo": { "command": "node", "args": ["C:\\chemin\\vers\\dis-leo\\bin\\leo.mjs", "mcp"] } } }
```

IA dans le cloud (ChatGPT) : rends le tableau joignable avec un tunnel HTTP (par exemple `cloudflared tunnel --url http://127.0.0.1:4747`), puis donne l'adresse affichée par `leo cle-mcp`. Avec un tunnel HTTP (`cloudflared`, `ngrok http`), seul `/mcp` répond : le tableau et l'API `/api/*` reconnaissent les en-têtes de relais et le nom d'hôte du tunnel, et refusent la demande. N'utilise jamais un tunnel TCP brut (`ssh -R`, `ngrok tcp`) : il n'ajoute pas ces en-têtes et ouvrirait tout le tableau.

Préfère la clé dans l'en-tête `Authorization: Bearer <clé>` ; la clé dans l'adresse (`/mcp/<clé>`) se refuse avec `"mcp": { "cleDansAdresse": false }`. La clé MCP donne accès en lecture, sans carte, aux espaces autorisés (et aux outils qui agissent tout de suite, voir plus haut). Ne la partage jamais. Si elle a fuité : supprime `~/.disleo/mcp.json` et relance Léo ; il crée une nouvelle clé et l'ancienne ne marche plus.

### Tests et éval

```bash
npm test          # tous les tests (node --test), aucune dépendance
npm run eval      # note Léo sur 30 demandes types + 8 échanges à plusieurs tours, sans réseau ni IA
npm run essai     # la même note EN VRAI : ton cerveau + internet, bac à sable, rien n'est envoyé (voir « Essayer Léo en vrai »)
```

La CI ([`.github/workflows/tests.yml`](.github/workflows/tests.yml)) lance `npm test` sous Ubuntu et Windows, avec Node 22 et 24, à chaque envoi sur `main` et à chaque pull request.

Option pour ceux qui codent avec Claude Code ou Codex : [gstack](docs/GSTACK.md) (gratuit, MIT) ajoute `/qa`, `/review` et `/careful` au circuit qualité. Sans gstack, rien ne change.

`npm run eval` travaille dans un dossier temporaire et écrit `eval/resultats/derniere.json` ; `npm run eval -- --garder <nom>` garde aussi la note. C'est une note, pas un test : certains cas peuvent échouer. On ne modifie jamais un cas pour le faire passer.

### Sécurité

Le tableau n'écoute que sur `127.0.0.1` et demande un jeton de session. Pour signaler une faille : [SECURITY.md](SECURITY.md).

### Contribuer

Lis [CONTRIBUTING.md](CONTRIBUTING.md).

## Licence

Dis Léo est sous licence [AGPL-3.0-or-later](LICENSE). Tu peux l'utiliser, le modifier et le partager. Si tu partages une version modifiée, tu partages aussi son code sous la même licence. Si tu proposes une version modifiée comme service en ligne, tu dois aussi partager ton code. Composants tiers et copyright : [NOTICE](NOTICE).
