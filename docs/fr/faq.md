# FAQ

## Pourquoi un invité peut-il seulement consulter ?

Un lien de partage peut ouvrir le document, mais commenter et modifier exigent un compte enregistré. Même si le lien est réglé sur commentaire ou édition, un invité non connecté peut seulement consulter. Voir [Partage et droits](sharing.md).

## Pourquoi le schéma IA est-il indisponible ?

La reconnaissance d’image et la génération de texte ordinaire ont besoin d’au moins un modèle activé dans **Réglages → Modèles IA**. Un texte Mermaid valide peut encore être analysé sans modèle configuré. Voir [Schéma IA](sketch-ai.md).

## Pourquoi les punaises de commentaire manquent-elles dans les exports ?

SVG, PNG, PDF et PPTX n’exportent que les formes et liaisons du canevas. Les curseurs distants et les punaises restent dehors, pour que le fichier soit prêt pour l’étape suivante.

## Ma bibliothèque personnelle se synchronise-t-elle avec l’équipe ?

Non. La bibliothèque personnelle reste dans ce navigateur. Les formes publiques sont disponibles pour chaque éditeur. Pour partager un groupe, copiez les nœuds, exportez le JSON, ou partagez le document.

## La langue d’interface réécrit-elle le texte des nœuds ?

Non. Chaque collaborateur peut utiliser une langue d’interface différente. Le texte des nœuds, les commentaires et les titres restent dans la langue d’origine de l’auteur.

## Comment héberger Looma moi-même ?

Utilisez Docker Compose dans le dépôt pour démarrer ensemble l’application, MySQL et Redis. Voir [Auto-hébergement](self-host.md).
