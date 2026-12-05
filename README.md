# CadeauSecret

Tirage au sort du Père Noël secret (Secret Santa) : on saisit les participants (et, si besoin, des paires à ne pas tirer entre elles, comme un couple), puis chacun affiche **seul** son tirage avant de passer l'appareil.

- Tout se passe dans le navigateur : aucun nom n'est envoyé à un serveur. La liste saisie est gardée sur l'appareil pour le prochain tirage ; le résultat n'est jamais enregistré.
- Tirage garanti quand il existe : chacun offre à une autre personne, chacun reçoit d'une seule ; si les paires à éviter le rendent impossible, l'application le dit.
- Thème Auto / Clair / Sombre, texte plus grand, contraste élevé, animations réduites. Cible : WCAG 2.2 AA, vérifiée par axe-core en CI.

## Développer

```sh
npm ci
npm run lint
npm test                 # unitaires + couverture 100 %
npm run test:mutation    # mutation 100 %
npm run build && npx playwright install chromium && npm run test:e2e
python3 -m http.server   # voir la page sur http://localhost:8000
git config core.hooksPath .githooks   # messages de commit conventionnels
```

Le guide de contribution (architecture, règles, pièges) est dans [`CLAUDE.md`](CLAUDE.md) ; les pratiques suivies sont celles de [dev-good-practices](https://github.com/douzeEnsemble/dev-good-practices).
