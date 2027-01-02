# Espace de travail

Après connexion, ouvrez `/app` pour atteindre l’espace personnel. La barre du haut peut passer à un espace d’organisation déjà rejoint, à `/app/o/:orgId`. Un invité ne peut pas entrer dans un espace ; il peut seulement consulter un document via un lien de partage.

Les documents et l’usage IA de l’espace personnel débitent l’offre personnelle. Les documents et l’usage IA d’un espace d’organisation débitent cette organisation. Voir [Offres et quotas](billing.md).

## Vues et recherche

L’espace a quatre vues :

- Tous les documents
- Créés par moi
- Partagés avec moi
- Corbeille

La barre du haut peut rechercher par titre. Les cartes montrent une miniature, le titre, la dernière modification et le nombre de collaborateurs.

## Créer un document

Vous pouvez :

- choisir **Nouveau**, puis un type de schéma, et ouvrir un canevas vide
- partir du modèle **Flux d’inscription et de vérification** pour créer un organigramme
- utiliser [Schéma IA](sketch-ai.md) pour choisir un type, puis créer un document depuis une image ou un texte

Les types disponibles sont listés verticalement, en commençant par le tableau blanc, puis organigramme, couloirs, carte mentale, organigramme hiérarchique, UML, ER, BPMN et Gantt, chacun avec un petit croquis. Le type reste fixe après la création. Les cartes affichent le nom du type. Le dernier type utilisé est mémorisé dans ce navigateur ; sans enregistrement, le tableau blanc est sélectionné.

## Actions sur un document

Le menu de la carte permet de renommer, dupliquer, ou déplacer vers la corbeille. Un document dans la corbeille peut être restauré ou supprimé définitivement. La corbeille conserve les documents 30 jours.

## Réglages

Ouvrez **Réglages** depuis l’espace pour configurer les modèles utilisés par le schéma IA. La reconnaissance d’image et la génération de texte ordinaire restent indisponibles tant qu’aucun modèle n’est activé. Un texte Mermaid valide peut encore être analysé sans modèle configuré.

Un espace d’organisation peut aussi ouvrir **Gérer l’organisation** pour inviter des membres et consulter les sièges et l’usage.
