# Offres et quotas

Looma utilise un compte personnel pour la connexion. L’offre décide de l’espace utilisable, et du quota débité pour les documents et les schémas IA.

Cette page décrit la politique tarifaire de base d’un site hébergé. Les prix et plafonds pourront changer. La séparation entre facturation personnelle et facturation d’organisation reste la même.

## Trois offres

| Offre | Facturé à | Espace | Prix de base |
| --- | --- | --- | --- |
| Personnel gratuit | Compte personnel | Espace personnel | ¥0 |
| Personnel Pro | Compte personnel | Espace personnel | ¥29 / mois, ou ¥290 / an |
| Entreprise | Organisation | Espace d’organisation | ¥49 / siège / mois, minimum 3 sièges |

Personnel gratuit et Personnel Pro s’appliquent seulement à l’espace personnel. Entreprise s’applique seulement à l’espace de cette organisation. Rejoindre une organisation ne passe pas l’espace personnel en Pro. Acheter Personnel Pro ne donne pas de siège d’organisation.

## Espaces et usage

- Créer un document ou lancer un schéma IA dans l’espace personnel débite le quota personnel du compte
- Créer un document ou lancer un schéma IA dans un espace d’organisation débite le pool de cette organisation
- Une personne invitée sur un seul document ne prend pas de siège, et ne bascule pas la facturation vers son quota personnel
- Une même personne peut garder une offre personnelle et appartenir à une ou plusieurs organisations

La barre de l’espace permet de passer de l’espace personnel aux espaces d’organisation déjà rejoints. Voir [Espace de travail](workspace.md).

## Quotas de base

Le nombre de documents compte ceux qui ne sont pas dans la corbeille. L’usage du schéma IA est compté par mois civil et se réinitialise le premier jour du mois. L’analyse locale d’un Mermaid valide ne compte pas comme une génération IA.

| Élément | Personnel gratuit | Personnel Pro | Entreprise |
| --- | --- | --- | --- |
| Documents | 15 | 200 | Illimité |
| Schémas IA | 10 / mois | 150 / mois | 80 / siège / mois, partagés dans l’organisation |
| Sièges | Aucun | Aucun | Membres actifs ayant accepté une invitation, minimum 3 sièges |
| Collaboration et export | Inclus | Inclus | Inclus |

Les générations IA Entreprise vont dans un pool partagé. Une organisation de 3 sièges a 240 générations par mois. La première version ne fixe pas de plafond par membre.

## Plafonds et expiration

Une fois le plafond de documents atteint, les documents existants restent ouvrables, modifiables, partageables et exportables. Les nouveaux documents et les copies sont bloqués.

Une fois le plafond IA atteint, le dessin et l’analyse Mermaid locale restent possibles. Les lancements de schéma IA qui appellent un modèle s’arrêtent.

À l’expiration de Personnel Pro, le compte revient à Personnel gratuit. Les documents déjà au-dessus du plafond gratuit restent, mais aucun nouveau document ne peut être créé.

Si Entreprise expire ou est suspendue, l’espace d’organisation passe en lecture seule : consultation et export restent possibles, mais plus de création de document ni de consommation du quota IA de l’organisation. Les espaces personnels des membres ne changent pas.

## Sièges et membres

Un siège d’organisation est un propriétaire, un admin ou un membre actif. Une invitation en attente ne prend pas de siège. Accepter l’invitation prend un siège.

Retirer un membre libère le siège tout de suite. Les documents créés par cette personne dans l’organisation restent à l’organisation.

Les invités et les personnes invitées sur un seul document ne prennent pas de siège.

## Auto-hébergement

Un déploiement auto-hébergé n’active pas le paiement en ligne par défaut, et n’applique pas les plafonds de documents ou d’IA ci-dessus. Le site continue d’utiliser les modèles configurés par l’exploitant. Si la facturation hébergée est activée plus tard, l’usage suit toujours les mêmes règles de sujet et d’espace.

## État actuel

Le produit enregistre déjà les champs d’offre personnelle, les organisations, le changement d’espace, les invitations et l’usage. Le paiement en ligne, l’écriture des plafonds ci-dessus et le blocage en cas de dépassement suivront cette politique. D’ici là, la page d’usage affiche les compteurs, et les plafonds apparaissent comme non définis.
