# Product

<!-- impeccable:product-schema 1 -->

## Platform

web

Application de bureau Electron pour macOS et Windows, avec la même interface sur les deux systèmes.

## Users

Élèves de prépa scientifique qui rédigent des exercices de physique, y compris des débutants en LaTeX.

## Product Purpose

Rédiger une copie à rendre en PDF et constituer une bibliothèque d’exercices pour réviser. Les deux usages ont la même priorité.

## Positioning

Le fichier source reste un Markdown local et modifiable. L’élève écrit à gauche et voit immédiatement le texte et les formules interprétés à droite. Le PDF se génère depuis le même document sans installation de LaTeX.

## Operating Context

L’application fonctionne hors ligne. Les exercices sont organisés dans des dossiers locaux. La bibliothèque par chapitres, l’import de schémas et les graphes de fonctions déclaratifs font partie du périmètre prévu dans [le plan](docs/PLAN.md).

## Capabilities and Constraints

- Vue scindée toujours active et export PDF A4 de type LaTeX. Les sauts de page exacts sont visibles dans le PDF.
- En-têtes et pieds de page déclaratifs en YAML. Les valeurs communes peuvent être définies dans un dossier, puis surchargées dans un exercice.
- Interface et noms des extensions en anglais. Le contenu des exercices peut être en français. Le séparateur décimal est configurable en YAML et vaut par défaut la virgule.
- Apparence claire ou sombre configurable, suivant le système par défaut. La feuille et le PDF restent noirs sur blanc.

## Brand Commitments

Le nom de l’application est **Type-o-maths**.

## Evidence on Hand

Le [plan produit](docs/PLAN.md) consigne les décisions et la feuille de route. Le document de bienvenue livré avec l’application sert d’exemple Markdown et LaTeX.

## Product Principles

- Donner autant de poids à la remise d’une copie qu’à sa consultation pour réviser.
- Aider les débutants à écrire des formules sans interrompre la rédaction.
- Garder le fichier source lisible et portable.
- Utiliser le même rendu pour l’aperçu et le PDF, avec une pagination exacte à l’export.
