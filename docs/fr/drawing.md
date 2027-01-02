# Dessiner sur le canevas

Choisissez un type à la création du document. La barre de gauche montre alors d’abord les formes courantes de ce type. Les autres outils sont sous **Plus**. Le droit d’édition est requis pour créer ou modifier des formes. Les lecteurs et commentateurs peuvent encore sélectionner, déplacer la vue et utiliser le pointeur laser. Le type ne change plus ensuite ; créez un autre document pour un autre type.

## Sélection et vue

- `V` sélection et cadre
- `Shift+V` sélection au lasso
- `H` main pour déplacer, ou maintenir Espace et faire glisser
- Zoom à la molette ou avec les commandes du bas, environ `10%–400%`
- `Ctrl/Cmd+0` ajuster le canevas

Des guides d’alignement et une aimantation apparaissent pendant le déplacement d’un nœud. La barre du bas peut aussi afficher la grille et l’aimantation à la grille.

## Formes d’organigramme

Looma fournit ces formes standard :

- Début / fin (`O`)
- Processus (`R`)
- Décision (`D`)
- Entrée / sortie
- Sous-processus
- Texte (`T`)
- Cadre de groupe (`F`)

Choisissez un outil, puis cliquez ou faites glisser sur le canevas. Double-cliquez un nœud, ou sélectionnez-le et tapez, pour modifier le libellé sur place. Le texte se coupe et agrandit le nœud vers le bas.

Quand un seul nœud est sélectionné, des poignées `+` apparaissent sur quatre côtés pour créer et relier un nœud suivant en une étape.

Déposer un nœud dans un cadre de groupe l’y rattache. Déplacer le cadre déplace aussi ses enfants.

## Tableau blanc

La barre du tableau blanc propose, dans l’ordre, note, rectangle, ellipse, texte, crayon, liaison et image. Les nouvelles liaisons sont droites par défaut. Le tableau blanc n’affiche pas les poignées `+`. Le schéma IA produit les formes du tableau blanc.

**Plus** propose encore :

- Ligne (`Shift+L`)
- Gomme (`E`)
- Remplissage (`B`) : cliquez une forme pour appliquer la couleur de remplissage courante
- Losange et cadre de groupe
- Intégration web : saisissez une adresse `https://` et placez-la sur le canevas

Un organigramme peut encore utiliser notes, crayon, images et intégrations depuis **Plus**. Les tracés libres restent sélectionnables et déplaçables. La gomme supprime les formes sous le pointeur.

## Autres types

- **Couloirs** : démarre avec une piscine et deux couloirs. La barre montre liaison, couloir, processus, décision, texte et piscine.
- **Carte mentale** : démarre avec un sujet central. Sélectionnez un sujet, puis `Tab` pour un enfant ou `Entrée` pour un frère.
- **Organigramme hiérarchique** : démarre avec un poste racine. Sélectionnez un poste, puis `Tab` pour un subordonné ou `Entrée` pour un pair.
- **UML** : classe, acteur, cas d’utilisation, note et texte sont sur la barre principale ; paquetage et composant sont sous **Plus**.
- **ER** : entité, attribut, relation et liaison sont sur la barre principale.
- **BPMN** : événement de début, tâche, passerelle exclusive, événement de fin et liaison sont sur la barre principale ; passerelle parallèle, événement intermédiaire, piscine et couloir sont sous **Plus**.
- **Gantt** : démarre avec une chronologie et deux tâches. La barre montre barre de tâche, jalon, chronologie et texte.

Le modèle d’exemple crée pour l’instant uniquement des organigrammes. Le schéma IA suit le type du document courant.

## Liaisons

Appuyez sur `L` pour le mode liaison. Chaque nœud a quatre ancres qui suivent sa position, donc les liaisons restent attachées quand un nœud bouge. Les liaisons prennent en charge :

- le tracé orthogonal (par défaut), droit ou courbe
- les flèches de départ / d’arrivée : aucune, pleine ou creuse
- le trait plein, tireté ou pointillé

Double-cliquez le milieu d’une liaison pour modifier un libellé de branche comme « Oui / Non ».

## Édition

- `Ctrl/Cmd+D` dupliquer les nœuds sélectionnés
- `Ctrl/Cmd+G` grouper ou dégrouper
- `Delete` / `Backspace` supprimer la sélection
- Clic droit pour ajouter un commentaire, dupliquer, mettre au premier plan, envoyer à l’arrière, ou supprimer

Voir [Styles et mise en page](styles.md) pour l’alignement, et [Bibliothèque de formes](library.md) pour les groupes réutilisables.
