# Product

<!-- impeccable:product-schema 1 -->

## Platform

web

## Users

Priorité : Renaud et ses proches ; ensuite, toute personne qui arrive par un lien. L'application doit se comprendre sans explication de la part de Renaud.

La personne qui organise un Père Noël secret, et les participants qui découvrent leur tirage sur leur téléphone.

## Product Purpose

Tirer au sort un Père Noël secret et révéler à chaque personne son tirage, et seulement le sien.

## Positioning

Tout se passe dans le navigateur : aucun nom n'est envoyé à un serveur.

## Operating Context

En groupe (famille, amis), l'organisateur montre un QR code à chacun, ou ouvre une salle en direct que les participants rejoignent.

## Capabilities and Constraints

- Paires à ne pas tirer entre elles ; tirage garanti quand il existe, sinon message explicite.
- QR code individuel, copie du lien ou affichage sur l'appareil ; mode en direct pair à pair (WebRTC, PeerJS), l'onglet de l'organisateur doit rester ouvert.
- Le lien d'un QR code n'est pas chiffré : ne pas promettre plus que le modèle de confidentialité. Le résultat n'est jamais enregistré.
- Site statique sur GitHub Pages, modules ES sans framework.

## Brand Commitments

- Nom : CadeauSecret.
- Fait partie d'une seule famille douzeEnsemble, reconnaissable d'un produit à l'autre.
- La référence est l'identité actuelle du site douzeensemble.fr (dépôt `Website`) : monogramme, orange de marque, police Bricolage Grotesque auto-hébergée. L'application s'aligne dessus au fil des chantiers ; son apparence actuelle n'est pas forcément conforme.
- Interface en français.
- **Logo** : `img/logo.svg`, un paquet cadeau blanc à serrure sur carré arrondi rouge (`#b3261e`, l'accent de l'application). Le paquet dit le cadeau, la serrure dit le secret. Le même dessin sert de favicon (`img/favicon.svg`) et d'icône iPhone (`img/apple-touch-icon.png`, carré plein de 180 px). Pas de mascotte, pas de dégradé : un seul objet, une seule couleur d'accent, comme le reste de la famille.
- **Émoticône** : 🎁 (U+1F381). Pour parler de l'application hors de l'interface (messages, partages, README) ; jamais dans l'interface elle-même, la famille évite les emojis (`DESIGN.md` du dépôt `Website`).

## Evidence on Hand

- Aucune capture ni page de présentation sur douzeensemble.fr à ce jour.
- Aucun témoignage, chiffre d'usage ou retour utilisateur disponible : ne pas en inventer.

## Product Principles

1. Le secret d'abord : un tirage ne s'affiche que quand la personne concernée le demande.
2. Fonctionner aussi sans téléphone.
3. Dire honnêtement ce qui est protégé et ce qui ne l'est pas.
4. Un participant n'a rien à apprendre : ouvrir, révéler.

## Accessibility & Inclusion

Cible : WCAG 2.2 AA. axe-core tourne dans les tests e2e.

Thème Auto / Clair / Sombre et réglages d'accessibilité (texte plus grand, contraste, animations réduites). Écarts connus et revue manuelle : `doc/accessibilite.md`.
