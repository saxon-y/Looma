# Import de croquis

L’import de croquis transforme un croquis de tableau blanc, un organigramme papier ou une capture d’un ancien schéma en organigramme vectoriel éditable.

## Points d’entrée

- Espace : **Import de croquis**
- Barre supérieure du canevas : **Restaurer depuis une image** (droit d’édition requis)

Vous pouvez glisser-déposer, choisir un fichier, ou coller avec `Ctrl/Cmd+V`. Les formats pris en charge sont PNG, JPEG et WebP.

## Reconnaissance et confirmation

Le service détecte les types de formes, le texte, les groupes, les liaisons et les libellés de branche, puis normalise la mise en page. Avant d’écrire sur le canevas, vous pouvez comparer l’image d’origine et l’aperçu vectoriel.

Sur le canevas, vous pouvez ajouter au schéma actuel ou le remplacer. Tout le lot peut être annulé en une étape. Depuis l’espace, la reconnaissance peut créer directement un nouveau document.

## Configuration

L’import de croquis utilise les modèles multimodaux configurés dans Réglages → Modèles IA. La fonction reste indisponible tant qu’aucun modèle n’est activé. Vous pouvez activer un modèle principal et un modèle de secours ; si le principal échoue ou expire, le serveur réessaie avec le secours.
