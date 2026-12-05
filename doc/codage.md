# Conventions de code

Le détail de la philosophie de test et de la CI est dans `CLAUDE.md` ; ce fichier fixe les conventions du quotidien.

## À faire

- Commits au format conventionnel `type(portée): sujet`, à l'impératif, qui disent le pourquoi (hook : `git config core.hooksPath .githooks`). La version se déduit des commits : ne jamais l'écrire à la main.
- Ajouter un test à côté du fichier modifié ; couverture et mutation restent à 100 %.
- Garder la logique dans des fonctions pures, la coque (DOM, stockage, hasard) la plus fine possible ; le navigateur arrive en paramètre.
- Construire le DOM avec `createElement` et `textContent` (jamais `innerHTML` avec une donnée, SEC-05) : un nom saisi est une donnée non fiable.
- Garder le résultat du tirage hors du DOM et du stockage (voir « Modèle de confidentialité » dans `CLAUDE.md`).
- Un état d'erreur se pose avec `aria-invalid="true"` (jamais `toggleAttribute`, qui écrit `""`, lu comme faux).
- Tailles en `rem`/`em`, chemins **relatifs**, `:focus-visible` toujours visible, couleur jamais seule.
- Un nouveau module s'ajoute sans toucher à `stryker.config.json` (`mutate` couvre `js/**` et `scripts/**`).

## À éviter

- Baisser un seuil (couverture, mutation) ou ajouter un `Stryker disable` sans raison écrite.
- Introduire un cycle d'imports ou un fichier que rien n'importe (voir `doc/architecture.md`) : `npm run lint` échoue.
- Référencer une action GitHub par un tag : toujours par SHA.
- `Math.random()` pour le tirage : on utilise `crypto.getRandomValues` (via `random.js`), injecté.
- Un retour en arrière naïf pour le tirage : exponentiel quand un tirage est impossible (voir `draw.js`).
