// /data/releases.ts
export type Release = {
  version: string;      // ex: "1.4.2"
  date: string;         // ISO: "2025-10-20"
  title?: string;       // court sous-titre
  changes: string[];    // puces
};

export const releases: Release[] = [
  {
    version: "2.0.0",
    date: "2026-12-15",
    title: "Version 2 : nouvelle navigation, avertissements contre les désistements de dernière minute",
    changes: [
      "Nouveautés — Navigation par icônes en bas de l'écran (Cours, Calendrier, Profil, Admin, Plus) et cartes de cours repensées : un seul bouton clair, une jauge des places et ton statut (inscrit, liste d'attente)",
      "Nouveautés — Les inscriptions et désinscriptions ferment 90 minutes avant chaque cours",
      "Nouveautés — Système d'avertissements : se désinscrire moins de 6 h avant un cours ou être absent sans prévenir donne un avertissement. 3 avertissements en 3 semaines = 4 semaines de pénalité (tu passes après les autres). Ton nombre d'avertissements est toujours visible en haut de l'écran, et le détail dans ton profil",
      "Attention — Le règlement a été mis à jour (articles 3 et 4) : il faut le relire et l'approuver à nouveau. Il est consultable à tout moment depuis ton profil (« Mes avertissements » → « Lire le règlement complet »)",
      "Nouveautés — Tutoriel intégré à l'app : les techniques classées par onglets (une catégorie par onglet), vidéos lues directement depuis YouTube (plus légères, intro et outro coupées même en boucle). Mets tes techniques en favori avec l'étoile pour les retrouver dans l'onglet « Favoris », sur tous tes appareils. Les personnes autorisées par le Super Admin peuvent ajouter des techniques et des catégories",
      "Nouveautés — Administration : publication programmée des cours. Un cours peut être visible, masqué, ou programmé pour apparaître tout seul à la date et l'heure choisies (les membres sont prévenus à ce moment-là). Un bouton permet aussi de dupliquer un cours sur la semaine suivante",
      "Améliorations — Administration repensée pour le téléphone : onglets avec icônes, fiches membres en cartes avec photo et statut (cotisation, licence, sanctions), recherche et filtres rapides, formulaires repliables, messages de confirmation discrets, confirmation avant chaque suppression, et numéros de téléphone cliquables dans la fiche d'un membre",
      "Améliorations — Actions groupées sur les comptes, journal des avertissements, et sécurité renforcée sur les données personnelles. Le Super Admin peut déléguer à un admin le droit de supprimer des comptes de membres (jamais ceux des admins)",
    ],
  },
  {
    version: "1.8.2",
    date: "2026-10-13",
    title: "Rappel d'installation et correction de photos de profil incorrectes",
    changes: [
      "Nouveautés — Un rappel discret pour ajouter l'application à l'écran d'accueil s'affiche désormais sur toutes les pages (Android et iPhone), même une fois connecté, avec la possibilité de le fermer ou de ne plus jamais l'afficher",
      "Corrections — Il arrivait parfois qu'une mauvaise photo de profil s'affiche (liste des participants, Mon Profil), corrigée en rechargeant la page ; ce mélange aléatoire est désormais résolu à la source",
    ],
  },
  {
    version: "1.8.1",
    date: "2026-10-05",
    title: "Liste d'attente sur les cours complets et tutoriel vidéo corrigé",
    changes: [
      "Nouveautés — Liste d'attente : quand un cours est complet, « Présent » permet de rejoindre la file d'attente et d'afficher sa position. Si un participant se désinscrit, la première personne de la file est inscrite automatiquement et reçoit une notification",
      "Attention — Quitter la liste d'attente fait perdre sa place : en se réinscrivant ensuite, on passe en dernière position",
      "Améliorations — Administration : la modification du nombre de places d'un cours est désormais bien enregistrée, et les personnes en attente sont inscrites immédiatement si de nouvelles places se libèrent",
      "Corrections — Tutoriel : les vidéos se lancent à nouveau (lecture, plein écran), y compris sur téléphone et en mode application installée",
    ],
  },
  {
    version: "1.8",
    date: "2026-09-08",
    title: "Grade FMMAF, calendrier mensuel, notifications push et sécurité du mot de passe",
    changes: [
      "Nouveautés — Grade et formation FMMAF : une barre de couleur (grade) et un badge (formation, ex. « BF2 », « Arbitre ») apparaissent désormais devant le nom de chaque licencié FMMAF, partout dans l'application",
      "Nouveautés — Calendrier : nouvelle vue mensuelle (façon Calendrier Apple), avec bascule Liste / Calendrier mémorisée",
      "Nouveautés — Notifications push : activables depuis Mon Profil pour être alerté dès qu'un nouveau cours est ajouté (nécessite d'avoir ajouté l'application à l'écran d'accueil sur iPhone)",
      "Nouveautés — Admin : nouvelle section « Comptes désactivés pour inactivité », avec réactivation ou suppression définitive ; les comptes inactifs depuis plus de 3 mois sont désormais désactivés automatiquement (jamais les comptes administrateurs)",
      "Améliorations — Mot de passe : la liste des caractères spéciaux acceptés est nettement élargie (dont le point et le tiret), et la règle est désormais strictement identique partout dans l'application",
      "Améliorations — Réinitialisation du mot de passe : message clair et lien direct vers « Mot de passe oublié » quand un lien a expiré, a déjà été utilisé, ou est invalide",
      "Améliorations — En mode « ajouté à l'écran d'accueil », l'application se remet correctement à jour après avoir été mise en arrière-plan, et propose un bouton d'actualisation ainsi qu'un bandeau discret pour recharger une nouvelle version",
      "Corrections — Un mot de passe contenant uniquement un point ou un tiret comme caractère spécial n'est plus rejeté à tort",
      "Corrections — Le changement de mot de passe depuis Mon Profil, qui ne fonctionnait pas réellement, est corrigé",
      "Corrections — Une licence renseignée sur une seule fédération n'affiche plus à tort un compte comme « sans aucune licence » dans l'administration",
      "Corrections — La photo et les licences de Mon Profil se mettent à jour immédiatement après modification, sans recharger la page",
      "Notes pour les administrateurs — La photo de profil et le numéro de licence ne sont plus modifiables par les membres eux-mêmes ; un administrateur peut désormais les gérer depuis la fiche de n'importe quel utilisateur",
      "Notes pour les administrateurs — Le grade et la formation FMMAF se renseignent depuis la fiche utilisateur (visibles uniquement pour les licenciés FMMAF)",
      "Notes pour les administrateurs — La désactivation automatique des comptes inactifs tourne chaque nuit ; la durée (3 mois par défaut) et les clés des notifications push se configurent côté serveur",
    ],
  },
  {
    version: "1.7.1",
    date: "2026-07-21",
    title: "Nouvelle rubrique Tutoriel",
    changes: [
      "Ajout d'une rubrique « Tutoriel » (grades MMA), grâce au travail de Mikolaï, accessible depuis le menu à tous les utilisateurs connectés",
    ],
  },
  {
    version: "1.7",
    date: "2026-07-20",
    title: "Thème sombre, mises à jour majeures et nouveautés admin",
    changes: [
      "Ajout d'un thème clair/sombre, avec suivi automatique du réglage de l'appareil et bascule manuelle dans les réglages",
      "Mise à jour majeure de l'application (Nuxt 4, Tailwind 4, NestJS 11)",
      "Admin : ajout de la gestion des badges, sur le même principe que les clés",
      "Admin : purge de fin de saison des licences et des paiements (Super Admin uniquement)",
      "Sécurité : correction d'une faille — les comptes admin classiques ont perdu le droit de supprimer le compte d'un autre membre ; seuls le titulaire d'un compte et le Super Admin peuvent désormais le faire",
      "Sécurité : chiffrement des données automatisé et correction d'une faille sur la gestion des clés",
      "Performance : temps de chargement de l'administration nettement amélioré",
      "Corrections diverses d'affichage (dates, logos, contrastes en thème sombre)",
    ],
  },
  {
    version: "1.6",
    date: "2026-02-19",
    title: "Améliorations administration et calendrier",
    changes: [
      "Ajout du calendrier (Beta)",
      "Informations : liens désormais cliquables",
      "Admin : ajout d’un système de recherche des utilisateurs (nom / prénom)",
      "Admin : correction du bug d’affichage après modification d’un utilisateur",
    ],
  },
  {
    version: "1.5",
    date: "2025-10-21",
    title: "Ajout de features",
    changes: [
      "Users : refonte du design de l’espace « Profil »",
      "Users : gestion de multi-licences et multi-fédérations",
      "Users : ajout du règlement intérieur intégré dans l’app",
      "Admin : possibilité de préparer des cours à l’avance et de les rendre non visibles",
      "Admin : possibilité de créer des fédérations",
      "Admin : correction des erreurs de saisie (nom, prénom, date de naissance) pour chaque utilisateur"
    ],
  }
];
