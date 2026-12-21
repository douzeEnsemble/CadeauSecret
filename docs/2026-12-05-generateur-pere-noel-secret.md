# Générateur de Père Noël secret

> Spec puis plan, datés (DOC-05). Un plan réussi sert de modèle au suivant.

## Contexte et objectif

Tirer au sort « qui offre à qui » pour un Père Noël secret, sans compte, sans serveur, de façon que chacun ne connaisse que son propre tirage. Au standard des autres projets (`dev-good-practices`, version 3.17), accessible comme eux.

## Décisions

- **Famille « site statique »**, JS sans build (modules ES). Raison : aucune donnée à synchroniser, donc ni Worker ni base ; mêmes outils et noms de checks que les sites voisins.
- **Tout dans le navigateur, résultat jamais enregistré.** Raison : les noms sont des données personnelles et le résultat est le secret ; seule la saisie est mémorisée (confort), le résultat vit dans les écouteurs des boutons.
- **Tirage « on se passe l'appareil » : une boîte de dialogue par personne.** Raison : pas de serveur pour envoyer à distance ; un `<dialog>` natif donne focus, Échap et retour du focus sans code.
- **Couplage biparti (chemins augmentants) plutôt qu'un retour en arrière.** Raison : trouve un tirage s'il existe, en temps polynomial, et détecte l'impossible sans exploser. Contrepartie : tirage non uniforme parmi les possibles, sans effet sur la confidentialité.
- **Paires à éviter, symétriques, au format « Prénom - Prénom ».** Raison : cas d'usage principal (couples), saisie sans contrôle dynamique à construire, `Jean-Paul` non coupé grâce aux espaces.
- **`crypto.getRandomValues` injecté** (`random.js`, `random` en paramètre). Raison : hasard non prévisible en production, reproductible en test.
- **Un QR code par participant, tirage dans le fragment du lien** (ajout du 2026-12-05). Raison : sans serveur, le tirage doit voyager dans le lien ; le fragment n'est jamais envoyé au serveur. Un QR commun avec choix du nom a été écarté : le lien contiendrait tout le tirage. Limite assumée : le lien n'est pas chiffré, il est secret par discrétion de son porteur. `qrcode-generator` (MIT, déjà utilisé ailleurs) copié dans `_site/vendor/` et résolu par importmap, car le site n'a pas de bundler.
- **« Copier le lien » à côté du QR code.** Raison : un QR code est inutilisable sans caméra (A11Y).
- **Mode en direct en WebRTC pair à pair (PeerJS)** (ajout du 2026-12-05). Raison : l'organisateur est l'hôte, le tirage se calcule chez lui et chacun reçoit seulement le sien ; aucun serveur à héberger et les prénoms ne passent pas par un serveur du site. Écartés : un backend (Worker + Durable Object) et un pub/sub tiers, qui font transiter les prénoms par un serveur. Contreparties assumées : dépendance au service de mise en relation public de PeerJS, salle liée à l'onglet de l'organisateur, jusqu'à 50 participants. Un jeton secret par participant permet de se reconnecter (veille, rechargement) sans que quelqu'un puisse reprendre un prénom pour lire son tirage. `peerjs.min.js` est chargé à la demande, `bundler.mjs` n'étant pas autonome.
- **E2E Playwright** (CI-14) : les règles A11Y-02/03/05/06 ne se vérifient que dans un vrai navigateur.

## Plan

- [x] Modules purs — `js/draw.js`, `js/participants.js`, `js/random.js`, `js/store.js`, `js/preferences.js`
- [x] Coque et page — `js/app.js`, `js/main.js`, `index.html`, `style.css`
- [x] Tests unitaires 100 %, mutation 100 % — `tests/`
- [x] E2E d'accessibilité — `e2e/accessibility.spec.js`
- [x] CI, Pages, Dependabot, ruleset, versionnement — `.github/`
- [x] QR code par participant — `js/ticket.js`, `js/qr.js`, `js/app.js`, `index.html`
- [x] Mode en direct — `js/room.js`, `js/live.js`, `js/peer.js`, `index.html`
- [x] Documentation — `CLAUDE.md`, `doc/`, `README.md`
- [x] Mise en service (2026-12-21) : `main` poussée, Pages en « GitHub Actions » (site en ligne, v1.2.0), ruleset `main` appliqué avec `apply-rulesets.sh` (9 checks), `pages.yml` corrigé (`npm ci` avant le build, PR #6)
- [ ] Secret `UPDATE_TOKEN` : supposé défini au niveau de l'organisation, non vérifié (droits insuffisants)
- [ ] Revue manuelle au lecteur d'écran (A11Y-10)

## Vérification

```sh
npm run lint && npm test && npm run test:mutation
npm run build && npm run test:e2e
```

Attendu : zéro avertissement, couverture et mutation à 100 %, 64 e2e verts (32 par thème).
