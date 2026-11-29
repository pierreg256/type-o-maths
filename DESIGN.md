# Type-o-maths — Table de composition

Direction choisie le 29 novembre 2026. L’interface privilégie la rapidité de saisie et la précision typographique. Les deux usages décrits dans PRODUCT.md gardent la même priorité.

## Couleurs

| Rôle | Clair | Sombre |
|---|---|---|
| Cadre et barre d’état | `#ECEAF1` | `#22202C` |
| Surface de saisie | `#FAF9FC` | `#191820` |
| Fond autour de la feuille | `#DDDCE6` | `#302D40` |
| Texte et commandes | `#252333` | `#F0EDF7` |
| Texte secondaire | `#575368` | `#B9B2CD` |
| Accent et focus | `#55339A` | `#C5ACFF` |
| Sélection | `#E8DDFB` | `#423263` |

Le violet distingue le focus, la sélection et les commandes LaTeX. Le rouge et l’ambre signalent les problèmes. La feuille reste blanche et l’encre noire dans les deux thèmes.

## Typographie et densité

- Interface en police système, 13 px. Raccourcis en chasse fixe, alignés à droite dans les menus.
- Source en monospace système, 14 px sur 22 px. La distinction entre caractères similaires prime sur la densité.
- Aperçu et PDF en Latin Modern pour le texte et KaTeX pour les équations. La mise à l’échelle de l’aperçu suit le panneau et les dimensions du PDF restent celles du document.
- Commandes courantes dans une barre compacte. La palette Symbols se replie pour libérer la hauteur de saisie.

## Repère de composition

Un filet violet de 2 px dans la marge gauche suit la ligne active. Il donne un point de reprise après un regard vers la feuille. Les autres lignes se lisent sans repère décoratif.

Les suggestions LaTeX présentent la commande et son rendu. Tab permet de valider la suggestion puis de passer entre les champs. Le mode sombre suit le système par défaut.

## Icône

**Double page + Intégrale**, validée le 29 novembre 2026. Deux panneaux séparés par
un filet violet représentent la vue scindée de l’éditeur. À gauche, deux traits
sur fond lavande évoquent la source Markdown. À droite, une intégrale violette
sur fond clair représente la composition mathématique.

Le [SVG de référence](design/app-icon.svg) a été vérifié à 16, 32 et 48 px sur
fonds clair et sombre. C'est la source unique de l'icône :
- application : `build/icon.png` (1024 px, rendu par `scripts/render-icon.cjs`), d'où
  electron-builder tire les icônes macOS et Windows ;
- site : `site/assets/mark.svg` (logo, favicon) en est une copie exacte, vérifiée par
  `tests/brand.test.ts`, et `site/assets/apple-touch-icon.png` (180 px) vient de `build/icon.png`.

## Site de documentation

Le site reprend les couleurs claires de ce document (mêmes valeurs), Latin Modern pour les titres
et la feuille, la police système pour l'interface. La maquette de la page d'accueil reproduit
l'éditeur réel : barre d'état en bas (Library, fichier, état d'enregistrement, Symbols, Export PDF)
et feuille avec son pied de page. Toute évolution visible de l'éditeur se reporte sur cette
maquette.
