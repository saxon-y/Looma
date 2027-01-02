# Schéma IA

Le schéma IA transforme une image, du Markdown ou une description en schéma vectoriel éditable du type choisi. Mermaid n’est analysé localement que pour les organigrammes.

## Points d’entrée

- Espace : **Schéma IA**, puis choisir un type
- Barre supérieure du canevas : **Schéma IA** (droit d’édition requis ; suit le type du document)

La boîte de dialogue a deux onglets :

- **Image** : glisser-déposer, choisir un fichier, ou coller avec `Ctrl/Cmd+V`. PNG, JPEG et WebP sont pris en charge.
- **Texte** : décrivez le schéma, ou collez du Markdown / Mermaid.

Vous pouvez ajouter une indication facultative, par exemple que les cadres en pointillés sont des groupes d’étape, ou que les termes anglais doivent être conservés.

## Génération et confirmation

Les images sont analysées pour les formes, le texte, les groupes et les liaisons du type choisi. Le texte est converti en nœuds et relations de ce type. Les cartes mentales et organigrammes hiérarchiques utilisent une disposition en arbre ; le Gantt utilise des barres de tâches. Un organigramme Mermaid valide est d’abord analysé ; si l’analyse échoue, le modèle interprète la source. Les autres types n’utilisent pas l’analyse Mermaid locale.

Avant d’écrire sur le canevas, vous pouvez comparer le matériau d’origine et l’aperçu vectoriel.

Sur le canevas, vous pouvez ajouter au schéma actuel ou le remplacer. Tout le lot peut être annulé en une étape. Depuis l’espace, la génération peut créer directement un nouveau document.

Une génération qui appelle un modèle compte dans le quota IA de l’espace courant. L’analyse locale d’un Mermaid valide ne compte pas. Voir [Offres et quotas](billing.md).

## Configuration

Le schéma IA utilise les modèles configurés dans Réglages → Modèles IA. La reconnaissance d’image nécessite un modèle multimodal ; la génération de texte n’a besoin que du texte. La reconnaissance d’image et la génération de texte ordinaire restent indisponibles tant qu’aucun modèle n’est activé. Un texte Mermaid valide peut encore être analysé sans modèle configuré. Vous pouvez activer un modèle principal et un modèle de secours ; si le principal échoue ou expire, le serveur réessaie avec le secours.
