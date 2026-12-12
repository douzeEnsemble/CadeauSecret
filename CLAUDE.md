# CLAUDE.md

CadeauSecret (dépôt `douzeEnsemble/CadeauSecret`) : générateur de tirage du Père Noël secret (Secret Santa). On saisit les participants et, si besoin, des paires à ne pas tirer entre elles (un couple) ; chacun affiche ensuite **seul** son tirage dans une boîte de dialogue, puis la referme avant de passer l'appareil. Site statique servi par GitHub Pages : `index.html`, `style.css`, modules ES dans `js/`. Tout se passe dans le navigateur : aucun nom n'est envoyé à un serveur.

Interface, commentaires et messages de commit en français.

## Design

L'apparence suit la famille douzeEnsemble, dont la référence est le `DESIGN.md` du dépôt `Website` : neutres communs, un seul accent (rouge, `--accent` / `--primary`), titres en Bricolage Grotesque auto-hébergée (`fonts/`), cartes à filet supérieur, boutons pilule (rempli pour la seule action principale), préférences en bas à droite, monogramme « dE » (`img/monogramme.svg`). Une couleur se déclare une seule fois avec `light-dark()`.

## Commandes

- `npm run lint` : ESLint (`lint:js`), Stylelint (`lint:css`), html-validate (`lint:html`), dependency-cruiser (`lint:arch`).
- `npm test` : Vitest sous jsdom avec couverture (seuil 100 % sur `js/` et `scripts/`).
- `npm run test:mutation` : Stryker, seuil 100 %.
- `npm run build` : `scripts/build.js` génère `_site/` (fichiers publiés + version injectée).
- `npm run test:e2e` : Playwright (axe, clavier, reflow…) sur `_site/` : lancer `npm run build` avant ; `npx playwright install chromium` la première fois.
- Voir la page en local : `python3 -m http.server` à la racine du dépôt, puis http://localhost:8000 (chemins relatifs : le site marche aussi sous `/<dépôt>/`).
- Lancer un seul test : `npx vitest run tests/draw.test.js -t "<nom du test>"` ; un seul e2e : `npx playwright test -g "<nom>"`.
- Sans Node sur le poste : `docker run --rm -u "$(id -u):$(id -g)" -e HOME=/tmp -v "$PWD":/app -w /app node:24 npm test` (idem pour les autres scripts).
- `package-lock.json` se génère avec **npm 11** (`npx --yes npm@11 install`), sinon `npm ci` peut échouer en CI (SCR-02).

## Architecture

- `js/` (modules purs, testés à 100 % et mutés) : `draw.js` (tirage), `participants.js` (lecture et validation des listes saisies), `random.js` (hasard du navigateur ramené à [0, 1)), `store.js` (saisie persistante, stockage tolérant aux pannes), `preferences.js` (thème, réglages d'accessibilité).
- **Le tirage** (`draw.js`) est un couplage biparti par chemins augmentants : il trouve un tirage s'il en existe un, en temps polynomial, et renvoie `null` quand les paires à éviter le rendent impossible. Un retour en arrière naïf devient exponentiel sur un cas impossible (une personne sans receveur possible). Chaque paire à éviter vaut dans les deux sens (`parseExclusions`). Le tirage n'est pas uniforme parmi tous les tirages possibles, mais personne ne peut le prévoir (hasard cryptographique).
- Coque : `js/app.js` (`init(doc, { storage, random })`, branche le DOM aux modules purs) et `js/main.js` (point d'entrée, quelques lignes). Tout ce qui touche au navigateur arrive en paramètre : c'est ce qui rend `app.js` testable.
- `scripts/build-site.js` copie `SITE_FILES` dans `_site/` et injecte la version (VER-09) ; `scripts/build.js` le lance.
- Icônes des boutons de préférences : masques CSS sur `img/icons/*.svg`, décoratives (le nom accessible est dans `aria-label`).
- Détail des règles de dépendances : `doc/architecture.md`.

## Modèle de confidentialité

- Les noms ne quittent jamais l'appareil. La **saisie** (liste et paires) est gardée dans `localStorage` pour le tirage suivant ; le **résultat** n'est jamais enregistré : il n'existe que dans les écouteurs des boutons « Voir le tirage de … », jamais dans le DOM ni en attribut (un test le vérifie). Ne rien ajouter qui l'écrirait (stockage, URL, journal).
- La page le dit à l'utilisateur (section « Vos données ») : ne pas promettre plus que le modèle (SEC-07). Quelqu'un qui regarde l'écran pendant qu'une personne révèle son tirage le voit : c'est un tirage « on se passe l'appareil », pas un tirage à distance.
- Les noms sont affichés par `textContent`, jamais `innerHTML` (SEC-05).

## Philosophie de test

- Unitaire (Vitest, jsdom) : toute la logique pure et la coque `app.js` sur le **vrai** `index.html`, de sorte que page et code ne puissent pas diverger. Le focus se vérifie en espionnant `focus()` (un document `DOMParser` n'a pas d'élément actif).
- Le hasard est injecté (`random`) : les tests de tirage utilisent un générateur à graine (`tests/fixtures.js`), donc sont reproductibles, et vérifient les propriétés (personne ne se tire, chacun reçoit une fois, paires respectées) sur des dizaines de graines.
- E2E (Playwright, Chromium, thèmes clair puis sombre) : ce que jsdom ne voit pas, c'est-à-dire axe-core (WCAG 2.2 AA), le clavier réel et le `<dialog>` natif, le reflow à 320 px, la taille des cibles, le contraste dans chaque thème et en contraste élevé. Il a déjà attrapé un vrai défaut : `toggleAttribute('aria-invalid')` pose `aria-invalid=""`, que ARIA lit comme *faux* ; on pose `aria-invalid="true"`.
- Couverture 100 % et mutation 100 % (Stryker, runner `vitest`). Un mutant équivalent se traite en **simplifiant le code**, pas en baissant le seuil (MUT-06).

## Accessibilité

Cible WCAG 2.2 AA (A11Y-01 à 11). Choix à connaître, avec leur raison :
- Un seul bouton en haut à droite ouvre « Apparence et accessibilité » (thème Auto / Clair / Sombre et trois réglages), premier dans l'ordre de tabulation (A11Y-11). Les boîtes (réglages et tirage) sont des `<dialog>` natifs : focus piégé, Échap, retour du focus au déclencheur gérés par le navigateur.
- Le résultat s'annonce par `role="status"` (présent dès le chargement) et reçoit le focus (titre `tabindex="-1"`) ; une erreur passe par `role="alert"`, le champ fautif porte `aria-invalid="true"` et reçoit le focus, la saisie est conservée (A11Y-08).
- Couleur jamais seule : une erreur est écrite et bordée, pas seulement colorée.
- Écarts connus et revue manuelle (A11Y-10) : `doc/accessibilite.md`.

## CI/CD

- `ci.yml` : Linter, Tests unitaires + couverture, Tests fonctionnels (Playwright), Mutation testing, Audit des dépendances, Build de production ; `codeql.yml` (« Analyse »), `audit.yml` et `conventional_commits.yml` en complément. Les noms des checks sont ceux que le ruleset exige.
- La mutation (un seul job) ne tourne que la nuit (2 h UTC) et en `workflow_dispatch` ; elle est sautée sur PR et push, le check requis passe donc sans elle (MUT-10). Si elle échoue la nuit, corriger dans la PR suivante (GIT-04). `build` garde `if: !failure() && !cancelled()`, sans quoi il serait sauté avec elle.
- `pages.yml` déploie sur GitHub Pages quand la CI réussit sur `main` (jamais sur un simple push). Pages doit être configuré sur « GitHub Actions » dans les réglages du dépôt.
- Ruleset de `main` : `.github/rulesets/main.json` (9 checks : site statique, sans « Vérification des types »), appliqué avec `apply-rulesets.sh` à la demande du propriétaire, **après le premier push de `main`** (GIT-03).

## Documentation, versionnement et architecture

- `doc/` : `architecture.md` (règles vérifiées), `codage.md` (conventions), `improvement.md` (backlog), `accessibilite.md` (écarts et revue manuelle). `docs/` : travail daté, un spec puis un plan par chantier.
- Commits au format conventionnel (`type(portée): sujet`), en français, atomiques ; hook : `git config core.hooksPath .githooks`. La version se déduit des commits (semantic-release, `release.yml`) : ne jamais éditer un numéro de version ni un changelog à la main.
- Audit (CI-13) : le niveau `high` complet passe par `.github/scripts/audit-check.mjs` (identique dans tous les dépôts, ne pas le modifier ici) ; un avis sans correctif se déclare dans `.github/audit-exceptions.json` (raison + expiration, 30 jours au plus), jamais en baissant le seuil.
- Version affichée (VER-09) : dernier tag `v*`, lu à la construction par `.github/scripts/app-version.mjs` (identique partout) ; `scripts/build-site.js` (`injectVersion`) remplace le marqueur du pied de page. `pages.yml` fait un checkout en `fetch-depth: 0` et attend la release du commit (`.github/scripts/wait-release.sh`), sans quoi la page affiche `dev`. Les tests figent la valeur.
- Mises à jour : Dependabot (une PR par semaine, SEC-02), `node-updates.yml` et `major-updates.yml` (secret `UPDATE_TOKEN`, UPD-02).

## Pièges locaux

- **Paire à éviter avec 3 participants** : A et B ne peuvent alors offrir qu'à C, le tirage est impossible. C'est voulu : l'application le dit (« retirez-en une ») au lieu de boucler.
- **Séparateur des paires** : « Alice - Bob » avec des espaces autour du tiret, pour ne pas couper « Jean-Paul ». Deux participants au même prénom (casse ignorée) sont refusés.
- **Chemins** : tout est relatif (`img/…`, `url("img/icons/…")` dans le CSS), car Pages sert le site sous `/<dépôt>/`. Un `/` en tête casse le déploiement.
- **Tab dans un `<dialog>` modal** : à la fin de la boîte, le focus sort vers le navigateur (`document.body`), pas vers la page, qui est inerte. Les e2e l'acceptent, ils refusent un focus sur la page.
- **`Stryker disable`** : aucune directive dans le projet ; en ajouter exige la raison écrite à côté.

## Écarts au guide

- **A11Y-10** : la revue manuelle au lecteur d'écran (NVDA ou VoiceOver) n'a pas été faite, voir `doc/accessibilite.md`.
- Mise en service non faite, à la demande du propriétaire : application du ruleset (GIT-01/03), réglages du dépôt (GIT-08), source Pages « GitHub Actions » (§ 4 étape 11), secret `UPDATE_TOKEN` (UPD-02).
- Règles sans objet pour un site statique : LINT-02 / CI-02 (pas de TypeScript), PWA-*, CD-03 à CD-06 (pas de Worker), SEC-06, MUT-04/05 (un seul job de mutation).
