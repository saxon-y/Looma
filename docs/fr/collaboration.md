# Collaboration en direct

Looma synchronise un document avec Yjs et Hocuspocus. Les attributs de nœud fusionnent par champ, et le texte des nœuds fusionne caractère par caractère.

## Présence

La barre supérieure montre les membres en ligne. Le canevas montre les curseurs distants et les contours de sélection. Un curseur s’estompe après environ 10 secondes d’immobilité. Cliquez l’avatar d’un membre pour suivre sa vue ; un déplacement ou un zoom local quitte le suivi.

## Pointeur laser

Appuyez sur `K` pour utiliser le pointeur laser. Pendant le glissement, les autres membres en ligne voient la trace. Le laser ne modifie pas le canevas, et un accès en lecture seule peut l’utiliser.

## État de synchro

La barre supérieure montre trois états :

- Synchronisé
- Synchronisation
- Hors ligne · enregistré localement

Hors ligne, les changements non envoyés restent sur l’appareil. Fermer la page demande alors une confirmation.

## Annulation

La pile d’annulation n’enregistre que les actions locales. `Ctrl/Cmd+Z` ne revient pas sur les modifications de quelqu’un d’autre. Un déplacement continu de nœud devient une seule étape d’annulation au relâchement. Un schéma IA écrit en un lot peut aussi être annulé en une étape.

## Langue

Chaque collaborateur peut utiliser une langue d’interface différente. Le texte des nœuds, les commentaires et les titres restent dans la langue d’origine de l’auteur.
