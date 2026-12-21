# CLAUDE.md

CadeauSecret (dépôt `douzeEnsemble/CadeauSecret`) : générateur de tirage du Père Noël secret (Secret Santa). On saisit les participants et, si besoin, des paires à ne pas tirer entre elles (un couple) ; l'organisateur montre à chaque personne **son QR code** : elle le scanne avec son téléphone, la page s'ouvre sur son seul tirage, qu'elle révèle à la demande. Sans téléphone, le tirage d'une personne s'affiche dans une boîte de dialogue et on passe l'appareil. **Mode en direct** : l'organisateur ouvre une salle (code + QR code), chaque participant s'y inscrit depuis son téléphone et reçoit son tirage sur son appareil quand l'organisateur le lance (WebRTC pair à pair via PeerJS). Site statique servi par GitHub Pages : `index.html`, `style.css`, modules ES dans `js/`. Tout se passe dans le navigateur : aucun nom n'est envoyé à un serveur.

Interface, commentaires et messages de commit en français.

## Design

L'apparence suit la famille douzeEnsemble, dont la référence est le `DESIGN.md` du dépôt `Website` : neutres communs, un seul accent (rouge, `--accent` / `--primary`), titres en Bricolage Grotesque auto-hébergée (`fonts/`), cartes à filet supérieur, boutons pilule (rempli pour la seule action principale), préférences en bas à droite, monogramme « dE » (`img/monogramme.svg`). Une couleur se déclare une seule fois avec `light-dark()`.

## Commandes

- `npm run lint` : ESLint (`lint:js`), Stylelint (`lint:css`), html-validate (`lint:html`), dependency-cruiser (`lint:arch`).
- `npm test` : Vitest sous jsdom avec couverture (seuil 100 % sur `js/` et `scripts/`).
- `npm run test:mutation` : Stryker, seuil 100 %.
- `npm run build` : `scripts/build.js` génère `_site/` (fichiers publiés + version injectée).
- `npm run test:e2e` : Playwright (axe, clavier, reflow…) sur `_site/` : lancer `npm run build` avant ; `npx playwright install chromium` la première fois.
- Voir la page en local : `npm run build`, puis `python3 -m http.server 8000 --directory _site` et http://localhost:8000. Il faut passer par le build : le générateur de QR code est copié dans `_site/vendor/` et la page le résout par un `importmap` (chemins relatifs : le site marche aussi sous `/<dépôt>/`). Après un nouveau build, relancer le serveur (le dossier est recréé).
- Lancer un seul test : `npx vitest run tests/draw.test.js -t "<nom du test>"` ; un seul e2e : `npx playwright test -g "<nom>"`.
- Sans Node sur le poste : `docker run --rm -u "$(id -u):$(id -g)" -e HOME=/tmp -v "$PWD":/app -w /app node:24 npm test` (idem pour les autres scripts).
- `package-lock.json` se génère avec **npm 11** (`npx --yes npm@11 install`), sinon `npm ci` peut échouer en CI (SCR-02).

## Architecture

- `js/` (modules purs, testés à 100 % et mutés) : `draw.js` (tirage), `participants.js` (lecture et validation des listes saisies), `random.js` (hasard du navigateur ramené à [0, 1)), `store.js` (saisie persistante, stockage tolérant aux pannes), `preferences.js` (thème, réglages d'accessibilité), `ticket.js` (lien d'un participant : encodage et lecture du tirage dans le fragment `#t=…`), `room.js` (mode en direct : code de salle, inscriptions, tirage, sans réseau ni DOM), `qr.js` (QR code en `<svg>` construit nœud par nœud, grille fournie par `qrcode-generator`).
- **Le tirage** (`draw.js`) est un couplage biparti par chemins augmentants : il trouve un tirage s'il en existe un, en temps polynomial, et renvoie `null` quand les paires à éviter le rendent impossible. Un retour en arrière naïf devient exponentiel sur un cas impossible (une personne sans receveur possible). Chaque paire à éviter vaut dans les deux sens (`parseExclusions`). Le tirage n'est pas uniforme parmi tous les tirages possibles, mais personne ne peut le prévoir (hasard cryptographique).
- Mode en direct : `js/live.js` (coque DOM + réseau, `initHost` / `initGuest`) et `js/peer.js` (charge `vendor/peerjs.min.js` à la demande, script classique qui pose `window.peerjs`). L'organisateur tient la salle (`createRoom`) ; les participants s'y connectent par un identifiant `cadeausecret-<CODE>` sur le service public PeerJS. Protocole : `join {name, token}` → `joined` | `rejected {reason}` ; au lancement, `result {receiver}` à chacun. Le **jeton** (tiré par le navigateur du participant, gardé avec son prénom dans `localStorage`, clé `cs-live-<CODE>`) prouve l'identité à la reconnexion : sans lui, reprendre un prénom après le tirage est refusé. Le lien d'un participant est `#r=<CODE>`.
- Coque : `js/app.js` (`init(doc, { storage, random, baseUrl, hash, clipboard })`, branche le DOM aux modules purs ; avec un fragment `#t=…` il n'initialise que la page du participant) et `js/main.js` (point d'entrée, quelques lignes). Tout ce qui touche au navigateur arrive en paramètre : c'est ce qui rend `app.js` testable.
- `scripts/build-site.js` copie `SITE_FILES` et `VENDOR` (`qrcode.mjs`, dépendance d'exécution) dans `_site/` et injecte la version (VER-09) ; `scripts/build.js` le lance.
- Icônes des boutons de préférences : masques CSS sur `img/icons/*.svg`, décoratives (le nom accessible est dans `aria-label`).
- Détail des règles de dépendances : `doc/architecture.md`.

## Modèle de confidentialité

- Les noms ne quittent jamais l'appareil de l'organisateur, sauf par les liens des QR codes (voir plus bas). La **saisie** (liste et paires) est gardée dans `localStorage` pour le tirage suivant ; le **résultat** n'est jamais enregistré, ni en stockage, ni dans le DOM, ni en attribut : il n'existe que dans les écouteurs des boutons (un test le vérifie).
- **Le lien d'un QR code porte le tirage de cette personne, et seulement le sien**, dans le fragment `#t=` (base64 de `[donneur, receveur]`). Le fragment n'est jamais envoyé au serveur, mais il n'est **pas chiffré** : quiconque a le lien (ou voit le QR code d'assez près) lit ce tirage. Le QR code n'est dans la page que pendant l'ouverture de sa boîte (retiré à la fermeture, Échap compris). Un lien n'est jamais journalisé ni mis dans une adresse envoyée ailleurs.
- On a écarté un QR code commun où chacun choisit son nom : le lien contiendrait tout le tirage et n'importe qui pourrait lire celui des autres. Un code personnel (PIN) chiffrant chaque tirage reste une piste (`doc/improvement.md`).
- La page le dit à l'utilisateur (section « Vos données ») : ne pas promettre plus que le modèle (SEC-07).
- Les noms sont affichés par `textContent` et le QR code construit avec `createElementNS`, jamais `innerHTML` (SEC-05) ; un nom lu dans un lien est une donnée non fiable.

## Philosophie de test

- Unitaire (Vitest, jsdom) : toute la logique pure et la coque `app.js` sur le **vrai** `index.html`, de sorte que page et code ne puissent pas diverger. Le focus se vérifie en espionnant `focus()` (un document `DOMParser` n'a pas d'élément actif).
- Le hasard est injecté (`random`) : les tests de tirage utilisent un générateur à graine (`tests/fixtures.js`), donc sont reproductibles, et vérifient les propriétés (personne ne se tire, chacun reçoit une fois, paires respectées) sur des dizaines de graines.
- E2E (Playwright, Chromium, thèmes clair puis sombre) : ce que jsdom ne voit pas, c'est-à-dire axe-core (WCAG 2.2 AA), le clavier réel et le `<dialog>` natif, le reflow à 320 px, la taille des cibles, le contraste dans chaque thème et en contraste élevé. Il a déjà attrapé un vrai défaut : `toggleAttribute('aria-invalid')` pose `aria-invalid=""`, que ARIA lit comme *faux* ; on pose `aria-invalid="true"`.
- Couverture 100 % et mutation 100 % (Stryker, runner `vitest`). Un mutant équivalent se traite en **simplifiant le code**, pas en baissant le seuil (MUT-06).

- **Mode en direct** : les prénoms et tirages passent par un canal WebRTC chiffré (DTLS) entre les appareils, jamais par un serveur de ce site. Le service PeerJS public (`0.peerjs.com`) voit le code de salle et les adresses réseau ; des relais TURN publics peuvent faire transiter le trafic chiffré. La salle dépend de l'onglet de l'organisateur : fermé, plus aucun tirage ni reconnexion. Les résultats vivent dans la fermeture de `createRoom`, jamais dans le DOM ni le stockage de l'organisateur (qui ne voit aucun tirage). La page le dit (« Vos données »).

## Accessibilité

Cible WCAG 2.2 AA (A11Y-01 à 11). Choix à connaître, avec leur raison :
- Un seul bouton en haut à droite ouvre « Apparence et accessibilité » (thème Auto / Clair / Sombre et trois réglages), premier dans l'ordre de tabulation (A11Y-11). Les boîtes (réglages et tirage) sont des `<dialog>` natifs : focus piégé, Échap, retour du focus au déclencheur gérés par le navigateur.
- Le résultat s'annonce par `role="status"` (présent dès le chargement) et reçoit le focus (titre `tabindex="-1"`) ; une erreur passe par `role="alert"`, le champ fautif porte `aria-invalid="true"` et reçoit le focus, la saisie est conservée (A11Y-08).
- Couleur jamais seule : une erreur est écrite et bordée, pas seulement colorée.
- Un QR code exige une caméra : chaque boîte propose aussi « Copier le lien » (statut annoncé), et le QR code est un `<svg role="img">` nommé. Page du participant : tirage masqué par défaut, bouton à `aria-expanded`.
- Écarts connus et revue manuelle (A11Y-10) : `doc/accessibilite.md`.

## CI/CD

- `ci.yml` : Linter, Tests unitaires + couverture, Tests fonctionnels (Playwright), Mutation testing, Audit des dépendances, Build de production ; `codeql.yml` (« Analyse »), `audit.yml` et `conventional_commits.yml` en complément. Les noms des checks sont ceux que le ruleset exige.
- La mutation (un seul job) ne tourne que la nuit (2 h UTC) et en `workflow_dispatch` ; elle est sautée sur PR et push, le check requis passe donc sans elle (MUT-10). Si elle échoue la nuit, corriger dans la PR suivante (GIT-04). `build` garde `if: !failure() && !cancelled()`, sans quoi il serait sauté avec elle.
- `pages.yml` déploie sur GitHub Pages quand la CI réussit sur `main` (jamais sur un simple push). Pages doit être configuré sur « GitHub Actions » dans les réglages du dépôt. Le site est servi sur le domaine personnalisé `cadeausecret.douzeensemble.app` (réglé dans Pages, « Enforce HTTPS » coché ; aucun fichier `CNAME` dans le dépôt, le déploiement par workflow n'en a pas besoin). L'ancienne adresse `douzeensemble.github.io/CadeauSecret/` redirige vers lui.
- Ruleset de `main` : `.github/rulesets/main.json` (9 checks : site statique, sans « Vérification des types »), appliqué avec `apply-rulesets.sh` à la demande du propriétaire, **après le premier push de `main`** (GIT-03).

## Documentation, versionnement et architecture

- `doc/` : `architecture.md` (règles vérifiées), `codage.md` (conventions), `improvement.md` (backlog), `accessibilite.md` (écarts et revue manuelle). `docs/` : travail daté, un spec puis un plan par chantier.
- Commits au format conventionnel (`type(portée): sujet`), en français, atomiques ; hook : `git config core.hooksPath .githooks`. La version se déduit des commits (semantic-release, `release.yml`) : ne jamais éditer un numéro de version ni un changelog à la main.
- Audit (CI-13) : le niveau `high` complet passe par `.github/scripts/audit-check.mjs` (identique dans tous les dépôts, ne pas le modifier ici) ; un avis sans correctif se déclare dans `.github/audit-exceptions.json` (raison + expiration, 30 jours au plus), jamais en baissant le seuil.
- Version affichée (VER-09) : dernier tag `v*`, lu à la construction par `.github/scripts/app-version.mjs` (identique partout) ; `scripts/build-site.js` (`injectVersion`) remplace le marqueur du pied de page. `pages.yml` fait un checkout en `fetch-depth: 0` et attend la release du commit (`.github/scripts/wait-release.sh`), sans quoi la page affiche `dev`. Les tests figent la valeur.
- `qrcode-generator` est la seule dépendance d'exécution (MIT) : Dependabot et l'audit de production la couvrent ; elle est copiée telle quelle dans le site, hors couverture et mutation.
- Mises à jour : Dependabot (une PR par semaine, SEC-02), `node-updates.yml` et `major-updates.yml` (secret `UPDATE_TOKEN`, UPD-02).
- **`UPDATE_TOKEN`** (UPD-02) : secret de l'organisation `douzeEnsemble`, lu par les deux workflows ci-dessus. Une PR ouverte avec `GITHUB_TOKEN` ne déclenche pas la CI, d'où un jeton dédié. C'est un jeton fine-grained dont le **propriétaire est l'organisation** (pas `RenaudDouze` : il pouvait lire le dépôt mais pas y écrire, erreur 403 à la poussée), avec Contents, Pull requests et **Workflows** en lecture et écriture (la montée de Node réécrit `.github/workflows/*.yml`). Un jeton n'a qu'un propriétaire : les dépôts sous `RenaudDouze` ont leur propre secret. Il expire (1 an au plus) : le renouveler avant, sinon les workflows échouent à l'étape qui pousse. Vérifié le 2026-12-21 : « Montée de version de Node » a ouvert une PR dont la CI s'est déclenchée. « Montées majeures npm » n'a pas encore eu de paquet à pousser, sa poussée reste à confirmer au premier cas.

## Pièges locaux

- **PeerJS** : seul `dist/peerjs.min.js` (UMD) est autonome ; `bundler.mjs` importe des paquets nus. `reliable: true` est obligatoire à la connexion (sinon des messages peuvent se perdre). Les tests utilisent `fakeNetwork()` (`tests/fixtures.js`), l'e2e un faux `window.peerjs` sur `BroadcastChannel` : aucun ne touche le vrai service. Une vérification réelle (3 navigateurs sur le service public) a été faite à la main.

- **Paire à éviter avec 3 participants** : A et B ne peuvent alors offrir qu'à C, le tirage est impossible. C'est voulu : l'application le dit (« retirez-en une ») au lieu de boucler.
- **Séparateur des paires** : « Alice - Bob » avec des espaces autour du tiret, pour ne pas couper « Jean-Paul ». Deux participants au même prénom (casse ignorée) sont refusés.
- **Importmap** : une valeur doit commencer par `./`, `../` ou `/` (`vendor/…` seul est refusé et casse toute la page). jsdom ne lit pas les importmaps : seul l'e2e le voit.
- **Noms dans les tests** : « Alice » et « Bob » figurent dans l'aide de la page (« Alice - Bob »). Un test qui vérifie qu'un nom *n'est pas* affiché en prend d'autres.
- **Tu et vous** : l'organisateur est vouvoyé, le participant (page d'un QR code, salle rejointe, erreurs de salle) est tutoyé. Les messages partagés par les deux rôles ont une version par rôle (`LOAD_ERROR` / `GUEST_LOAD_ERROR`).
- **Refaire un tirage** : le lien d'un QR code porte le tirage, donc en refaire un rend caducs les liens déjà montrés. Dès qu'un QR code ou un « Voir » a été ouvert, `app.js` demande confirmation (`redraw-dialog`) ; le bouton s'appelle alors « Refaire un tirage » et la ligne de la personne porte « déjà vu ». Les boutons d'une ligne affichent « QR code » et « Voir », leur nom accessible (`aria-label`) garde le prénom.
- **Un seul mode à la fois** : salle ouverte, `live.js` replie le tirage classique (`#classic`, avec `#classic-note` à la place) ; salle lancée, il retire QR code, lien, code et paires (`launched`). Le tirage classique déjà fait reste dans la page et réapparaît à la fermeture de la salle.
- **`hidden` et `display`** : une règle globale `[hidden] { display: none !important }` est indispensable, sinon un `display: flex` de classe (`.field`) l'emporte et l'élément reste visible. jsdom ne le voit pas (il lit l'attribut, pas le rendu) : seul l'e2e le vérifie, avec `toBeHidden()`.
- **Colonne** : celle de la famille pour une page à cartes (`DESIGN.md` du dépôt `Website`) : 60 rem centrés (`.top`, `main`, `.foot`), marge latérale d'au moins 1.25 rem, texte, champs et liste des résultats sur 40 rem. Le bouton d'apparence s'aligne sur la colonne. Ne pas poser un `max-width` plus bas dans la feuille sur ces éléments : il annulerait la mesure.
- **Focus de départ** : sur la page d'un participant le titre a le focus, donc la première touche Tab mène au bouton « Voir mon tirage ».
- **Chemins** : tout est relatif (`img/…`, `url("img/icons/…")` dans le CSS), car le site peut être servi sous `/<dépôt>/` (adresse `github.io`) comme à la racine (domaine personnalisé). Un `/` en tête casse le déploiement.
- **Tab dans un `<dialog>` modal** : à la fin de la boîte, le focus sort vers le navigateur (`document.body`), pas vers la page, qui est inerte. Les e2e l'acceptent, ils refusent un focus sur la page.
- **`Stryker disable`** : aucune directive dans le projet ; en ajouter exige la raison écrite à côté.

## Écarts au guide

- **A11Y-10** : la revue manuelle au lecteur d'écran (NVDA ou VoiceOver) n'a pas été faite, voir `doc/accessibilite.md`.
- Règles sans objet pour un site statique : LINT-02 / CI-02 (pas de TypeScript), PWA-*, CD-03 à CD-06 (pas de Worker), SEC-06, MUT-04/05 (un seul job de mutation).
