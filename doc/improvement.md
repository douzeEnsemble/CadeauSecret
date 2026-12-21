# Pistes d'amélioration

Backlog priorisé. Une ligne par piste ; la retirer quand elle est faite.

| Piste | Impact | Effort | Remarque |
|---|---|---|---|
| Revue manuelle au lecteur d'écran (A11Y-10) | élevé | faible | NVDA ou VoiceOver sur le parcours saisie → tirage → révélation ; noter les écarts dans `doc/accessibilite.md`. |
| Code personnel (PIN) pour chiffrer chaque tirage | moyen | moyen | Permettrait un QR code commun où chacun choisit son nom ; aujourd'hui un QR par personne, lisible par qui a le lien. |
| Envoyer le lien par message (`navigator.share`) | moyen | faible | Évite de montrer l'écran ; à ajouter à côté de « Copier le lien ». |
| Exclusions « pas la personne qui m'a offert l'an dernier » | moyen | moyen | Demande de mémoriser le résultat, aujourd'hui volontairement jamais enregistré. |
| Salle en direct sans onglet organisateur | moyen | élevé | Aujourd'hui la salle meurt avec l'onglet ; un relais serveur changerait le modèle de confidentialité. |
| Service de mise en relation auto-hébergé | faible | moyen | Évite de dépendre de `0.peerjs.com` (option `host` de `Peer`). |
| Voir qui a déjà révélé son tirage | faible | faible | Marquer le bouton après ouverture ; attention à ne pas perdre le focus. |
| PWA hors ligne | faible | moyen | Voir les règles PWA-01 à 05 du guide avant de s'y lancer. |
