# CadeauSecret

En ligne : https://cadeausecret.douzeensemble.app/

Tirage au sort du Père Noël secret (Secret Santa) : on saisit les participants (et, si besoin, des paires à ne pas tirer entre elles, comme un couple), puis chaque personne scanne **son QR code** avec son téléphone et voit son tirage, et seulement le sien (sans téléphone : copie du lien, ou affichage sur l'appareil).

- **Mode en direct** : l'organisateur ouvre une salle (code et QR code), les participants s'inscrivent depuis leur téléphone, puis chacun reçoit son tirage sur son appareil quand l'organisateur le lance. Connexion pair à pair (WebRTC, PeerJS) : l'onglet de l'organisateur doit rester ouvert.
- Tout se passe dans le navigateur : aucun nom n'est envoyé à un serveur. Le lien d'un QR code porte le tirage de cette personne dans le fragment `#`, que le navigateur n'envoie à personne ; il n'est pas chiffré, donc à ne pas partager. La liste saisie est gardée sur l'appareil pour le prochain tirage ; le résultat n'est jamais enregistré.
- Tirage garanti quand il existe : chacun offre à une autre personne, chacun reçoit d'une seule ; si les paires à éviter le rendent impossible, l'application le dit.
- Thème Auto / Clair / Sombre, texte plus grand, contraste élevé, animations réduites. Cible : WCAG 2.2 AA, vérifiée par axe-core en CI.

## Développer

```sh
npm ci
npm run lint
npm test                 # unitaires + couverture 100 %
npm run test:mutation    # mutation 100 %
npm run build && npx playwright install chromium && npm run test:e2e
python3 -m http.server 8000 --directory _site   # après le build : http://localhost:8000
git config core.hooksPath .githooks   # messages de commit conventionnels
```

Le guide de contribution (architecture, règles, pièges) est dans [`CLAUDE.md`](CLAUDE.md) ; les pratiques suivies sont celles de [dev-good-practices](https://github.com/douzeEnsemble/dev-good-practices).
