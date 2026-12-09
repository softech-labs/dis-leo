---
name: organiser-dossier
description: Créer ou réorganiser un dossier de projet avec une structure professionnelle (code, client, vidéo, études, administratif), des noms de fichiers propres et un README. Utiliser quand l'utilisateur crée un projet, dit que son dossier est en désordre, ou demande de structurer, ranger ou organiser un projet.
---

# Organiser un dossier de projet

## Principes
- On ne supprime rien : on déplace, et tout doit pouvoir être annulé.
- 2 à 3 niveaux de profondeur maximum. Un dossier = une raison d'exister.
- Noms : `AAAA-MM-JJ_sujet_v2.ext` pour les documents datés ; minuscules-et-tirets pour le code ; jamais « final final2 ».
- À la racine : `README.md` (à quoi sert le projet, comment s'y retrouver) et, si utile, `PLAN.md`.

## Structures types
**Logiciel** : `src/`, `tests/`, `docs/`, `scripts/`, `assets/`, `README.md`, `.gitignore`
**Mission client** : `01-Contrat-et-devis/`, `02-Echanges/`, `03-Livrables/`, `04-Factures/`, `05-Ressources/`, `README.md`
**Vidéo / contenu** : `01-Rushes/`, `02-Sons-et-musiques/`, `03-Images/`, `04-Montages/`, `05-Exports/`, `Scripts/`
**Études / recherche** : `Cours/`, `Lectures/`, `Notes/`, `Travaux-rendus/`, `Sources.md`
**Administratif** : `Identite/`, `Banque/`, `Impots/`, `Logement/`, `Sante/`, `Contrats/`

## Méthode
1. Lister ce qui existe (noms, types, dates) sans ouvrir le contenu.
2. Deviner le type de projet ; s'il est ambigu, poser UNE question.
3. Proposer l'arborescence cible ET la liste des déplacements, sous forme d'arbre lisible.
4. Attendre le oui de l'utilisateur, puis appliquer, puis écrire/mettre à jour le README.
5. Finir par : ce qui a bougé, et « dis “remets comme avant” pour annuler ».
