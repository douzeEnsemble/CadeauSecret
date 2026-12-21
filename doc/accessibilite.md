# Accessibilité

Cible : WCAG 2.2 niveau AA (guide qualité, § 3.15). Ce fichier note ce qui est vérifié, les écarts connus et l'état de la revue manuelle.

## Vérifié automatiquement (CI, `e2e/accessibility.spec.js`)

- axe-core (`wcag2a`, `wcag2aa`, `wcag21a`, `wcag21aa`, `wcag22aa`) : page, résultat affiché, boîte du tirage ouverte, erreur affichée, thèmes clair et sombre du système, thème forcé, contraste élevé + texte plus grand, 320 px (A11Y-02, A11Y-05).
- Clavier : lien d'évitement, tirage complet sans souris avec focus sur le résultat, boîtes de dialogue (focus gardé, Échap, focus rendu au déclencheur) (A11Y-03).
- QR code : boîte au clavier (focus gardé, Échap, focus rendu), axe avec la boîte ouverte, alternative sans caméra « Copier le lien » (A11Y-03, A11Y-08) ; page du participant : axe masquée et révélée, clavier, alerte du lien abîmé, reflow à 320 px.
- Noms accessibles : champs par `getByRole('textbox', { name })`, boutons de révélation « Voir le tirage de … » (A11Y-04).
- Statut et erreurs : `role="status"` présent au chargement et annonce le tirage, `role="alert"`, `aria-invalid="true"` et focus sur le champ fautif, saisie conservée (A11Y-08).
- Reflow : aucun défilement horizontal de la page à 320 px, aussi avec « texte plus grand » (A11Y-06).
- Cibles : boutons ≥ 44 px (A11Y-06).
- Mouvement : « réduire les animations » et `prefers-reduced-motion` (A11Y-07).
- Structure : `lang`, `<title>`, un seul `<h1>`, repères banner / main / contentinfo (A11Y-01) ; `html-validate` dans `npm run lint`.

## Écarts connus

| Écart | Raison | Date |
|---|---|---|
| Le QR code se lit à la caméra ; un participant sans caméra copie le lien, mais l'organisateur doit le lui transmettre |  Alternative textuelle fournie, transmission hors page | 2026-12-05 |
| Le tirage se révèle à l'écran : une personne qui regarde le voit | Usage « on se passe l'appareil » assumé ; la page le dit. Ce n'est pas un écart WCAG | 2026-12-05 |

## Revue manuelle (A11Y-10)

À cocher dans la description de la PR qui change l'interface :

- [ ] Parcours complet au clavier seul
- [ ] Zoom navigateur à 200 %
- [ ] Lecteur d'écran (NVDA ou VoiceOver) sur saisie → tirage → révélation
- [ ] Mode sombre et contraste élevé du système
- [ ] `prefers-reduced-motion`

État au 2026-12-05 : **non faite** (aucun lecteur d'écran disponible lors de la livraison initiale) ; seule la partie automatique est couverte.
