# Documentation Looma

Looma est une application web pour dessiner des organigrammes en collaboration temps réel et les relire avec des commentaires. Elle s’adresse aux équipes produit, ingénierie, QA et opérations. L’interface reste sobre, et les panneaux secondaires restent fermés pour laisser le canevas au centre.

## Commencer ici

- [Démarrage](getting-started.md) : créer un compte, ouvrir l’espace, faire le premier organigramme
- [Dessiner un organigramme](drawing.md) : formes, liaisons, alignement et commandes du canevas
- [Collaboration en direct](collaboration.md) : présence, curseurs, état de synchro et annulation locale
- [Commentaires de revue](comments.md) : punaises de nœud, réponses, mentions et suivi ouvert / résolu
- [Partage et droits](sharing.md) : partage par lien, invitation de membres et consultation invitée
- [Export et versions](export-versions.md) : SVG / PNG / JSON, plus restauration d’instantané
- [Import de croquis](sketch-ai.md) : transformer un croquis ou une capture en organigramme éditable
- [Auto-hébergement](self-host.md) : Docker Compose et variables d’environnement
- [Développement local](development.md) : installation, lancement et tests

## Périmètre

Looma se concentre sur les organigrammes standard et les schémas d’architecture légers. Le texte des nœuds, les commentaires et les titres restent dans la langue de l’auteur. Les liens de partage gardent la forme `/canvas/:id?shareToken=`, afin que des collègues puissent ouvrir le même document avec des langues d’interface différentes.
