# FAQ

## Puis-je changer le type de schéma plus tard ?

Non. Le type est choisi à la création. Créez un autre document pour un autre type. Lors de l’import d’un `.looma.json`, le type du fichier doit correspondre au document actuel.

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

## Rejoindre une organisation passe-t-il mon espace personnel en Pro ?

Non. Une offre personnelle s’applique seulement à l’espace personnel. Une offre d’organisation s’applique seulement à cet espace d’organisation. Voir [Offres et quotas](billing.md).

## Un collègue invité sur un seul document prend-il un siège d’organisation ?

Non. Les sièges comptent seulement les membres d’organisation qui ont accepté une invitation. Une personne invitée sur un seul document ne prend pas de siège, et l’usage reste sur l’espace propriétaire du document.

## Les plafonds d’offre sont-ils déjà appliqués ?

Pas encore. Le produit enregistre le nombre de documents et les lancements de schéma IA. Les plafonds numériques ne sont pas encore écrits, et le paiement en ligne n’est pas branché. Voir [Offres et quotas](billing.md) pour la base.

## Comment héberger Looma moi-même ?

Utilisez Docker Compose dans le dépôt pour démarrer ensemble l’application, MySQL et Redis. Un site auto-hébergé n’active pas le paiement en ligne par défaut, et n’applique pas les plafonds du site hébergé. Voir [Auto-hébergement](self-host.md).
