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
- **E2E Playwright** (CI-14) : les règles A11Y-02/03/05/06 ne se vérifient que dans un vrai navigateur.

## Plan

- [x] Modules purs — `js/draw.js`, `js/participants.js`, `js/random.js`, `js/store.js`, `js/preferences.js`
- [x] Coque et page — `js/app.js`, `js/main.js`, `index.html`, `style.css`
- [x] Tests unitaires 100 %, mutation 100 % — `tests/`
- [x] E2E d'accessibilité — `e2e/accessibility.spec.js`
- [x] CI, Pages, Dependabot, ruleset, versionnement — `.github/`
- [x] Documentation — `CLAUDE.md`, `doc/`, `README.md`
- [ ] Mise en service : premier push de `main`, ruleset (`apply-rulesets.sh`), réglages du dépôt (GIT-08), Pages « GitHub Actions », secret `UPDATE_TOKEN`
- [ ] Revue manuelle au lecteur d'écran (A11Y-10)

## Vérification

```sh
npm run lint && npm test && npm run test:mutation
npm run build && npm run test:e2e
```

Attendu : zéro avertissement, couverture et mutation à 100 %, 42 e2e verts (21 par thème).
