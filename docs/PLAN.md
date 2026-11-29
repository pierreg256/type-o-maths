# Type-o-maths — Conception et planification

Éditeur de bureau (Mac + Windows) pour rédiger des exercices de physique de prépa
scientifique en Markdown + LaTeX, avec aperçu en direct et export PDF.

> Langue : l'interface et tous les noms de syntaxe (clés, blocs, macros) sont en **anglais**.
> Ce document de conception reste en français.

---

## 1. Principes

1. **Le fichier source est toujours un `.md`** lisible dans n'importe quel éditeur.
2. **Split view permanente** : source à gauche, rendu à droite, mis à jour à chaque frappe.
3. **Ce que l'on voit est ce que l'on exporte** : l'aperçu et le PDF utilisent le même pipeline de rendu.
4. **Simple pour des débutants en LaTeX** : autocomplétion, palette de symboles, erreurs lisibles.
5. **Aucune dépendance lourde** : pas d'installation de LaTeX, tout fonctionne hors ligne.
6. **Aucun format propriétaire** : la bibliothèque est un simple dossier sur le disque.

---

## 2. Choix techniques

| Domaine | Choix | Raison |
|---|---|---|
| Application | Electron + TypeScript + Vite (electron-vite) | Même moteur Chromium sur Mac et Windows : rendu et PDF identiques |
| UI | Svelte | Léger, peu de code, réactif |
| Éditeur | CodeMirror 6 | Coloration MD + LaTeX, autocomplétion, snippets, performant |
| Markdown | markdown-it + plugins | Extensible, attribue les numéros de ligne source (synchro du défilement) |
| Maths | KaTeX | Très rapide (aperçu en direct), macros personnalisées |
| Graphes | Rendu SVG maison (d3-scale / d3-shape) + mathjs pour évaluer les expressions | Vectoriel net dans le PDF, sans `eval` |
| Pagination | CSS `@page` natif de Chromium (marges, `@top-left`… , `counter(page)` / `counter(pages)`) | En-têtes / pieds de page et numéros de page sans bibliothèque ; Paged.js n'est plus nécessaire |
| PDF | `webContents.printToPDF` (Chromium) | Fiable, identique sur les deux OS |
| Police | Latin Modern (Roman + Math) embarquée | Aspect LaTeX `article` |
| Installeurs | electron-builder (`.dmg`, `.exe` NSIS), non signés | Gratuit ; autorisation manuelle à la première ouverture |
| Tests | Vitest (unitaires), Playwright (E2E Electron), PDF de référence | Je maintiens le code : les tests protègent contre les régressions |

### Gestion du code

- Le répertoire du projet est un **dépôt git**.
- Dépôt distant : **`github.com/pierreg256/type-o-maths`** (privé), créé avec le compte GitHub `pierreg256`.
- Identité des commits : `pierreg256 <495169+pierreg256@users.noreply.github.com>` (configurée localement dans le dépôt, sans toucher à la configuration git globale).
- Authentification git limitée à ce dépôt : un credential helper local utilise le jeton `gh` du compte `pierreg256`, quel que soit le compte `gh` actif.
- Branche principale `main` ; une branche par étape (`step-1-core`, …) fusionnée une fois l'étape validée.
- **Versionnage sémantique** (`MAJEUR.MINEUR.CORRECTIF`) : jusqu'à la 1.0.0, chaque étape du plan
  est une version mineure (étape 1 = 0.1.0, étape 2 = 0.2.0…). Les changements sont notés dans
  `CHANGELOG.md` (format *Keep a Changelog*) ; `npm version` vérifie que la version y figure,
  puis crée le commit « Release vX.Y.Z » et le tag `vX.Y.Z`.
- **CI de release** (GitHub Actions, `.github/workflows/release.yml`) : à chaque tag `vX.Y.Z`,
  construction des installeurs Mac (`.dmg` Apple Silicon + Intel) et Windows (`.exe` x64),
  test de fumée de l'app empaquetée (lancement, rendu, export PDF), puis publication d'une
  release GitHub avec la section du changelog. Un tag `vX.Y.Z-label` crée une pré-version.
  Le lancement manuel (« Run workflow ») construit les installeurs sans rien publier.
- **CI des pull requests** (`.github/workflows/ci.yml`) : sur chaque PR et chaque push sur `main`,
  vérification des types, tests unitaires et tests de bout en bout sur l'application réelle
  (Linux, écran virtuel). Une PR ne se fusionne que si elle est verte : une erreur ne doit plus
  être découverte au moment de poser un tag de version (cas de la 0.3.0).
- **Mises à jour** : l'application installée interroge `releases/latest` du dépôt (public) au
  démarrage puis toutes les 6 heures, ou via « Check for Updates… ». Si une version plus récente
  existe, un bouton « Update to X.Y.Z » apparaît : notes de version, téléchargement de l'installeur
  du système (`-mac-arm64.dmg`, `-mac-x64.dmg`, `-win-x64.exe`), vérification de la taille et de
  l'empreinte SHA-256 publiée par GitHub, puis :
  Windows → l'application quitte (en sauvegardant) et lance l'installeur ;
  Mac (application non signée) → l'image disque s'ouvre et l'application quitte ; l'élève glisse
  l'application dans Applications (« Remplacer »). Une signature Apple permettrait plus tard une
  mise à jour silencieuse. Seuls les fichiers des releases de ce dépôt sont acceptés.

### Architecture

```
src/
  main/        processus principal Electron : fenêtres, fichiers, export PDF, IPC
  preload/     pont IPC minimal et typé (contextIsolation activé)
  renderer/    UI Svelte : éditeur, aperçu, bibliothèque, palette
  render/      pipeline de rendu PARTAGÉ (MD → HTML) utilisé par l'aperçu ET le PDF
    markdown.ts    configuration markdown-it
    math.ts        KaTeX + macros physique + cache
    units.ts       \SI, \unit, \num
    graph.ts       bloc ```graph → SVG
    frontmatter.ts lecture du bloc YAML + en-tête/pied
  themes/
    theme/article.css  thème « LaTeX article » commun à l'aperçu et au PDF (+ polices Latin Modern)
    page.ts        géométrie A4, règle @page, en-tête/pied, bloc de titre
docs/
tests/
```

Sécurité : le renderer n'a pas accès à Node ; le processus principal n'autorise les
lectures/écritures qu'à l'intérieur du dossier bibliothèque. Les images sont servies
via un protocole interne (`tom-asset://`).

### Aperçu en direct

- Re-rendu complet du document à chaque modification, temporisé à ~50 ms.
- Cache KaTeX par formule (une formule inchangée n'est pas recalculée).
- Mise à jour du DOM par différence (morphdom) : pas de clignotement, images non rechargées.
- Défilement synchronisé gauche ↔ droite grâce aux attributs `data-line`.
- Objectif : < 100 ms entre la frappe et l'affichage sur un exercice de 5 pages.

---

## 3. Syntaxe du fichier

### 3.1 Bloc d'en-tête déclaratif (front matter YAML)

Les métadonnées et la mise en page de l'en-tête/pied de page du PDF sont déclarées dans
le bloc YAML en tête de fichier. Les champs sont libres ; `{champ}` insère sa valeur.

```yaml
---
title: Free fall
author: Léa
class: MPSI 2
date: 2026-11-29
sheet: TD 4

header:
  left: "{author} — {class}"
  center: "{sheet}"
  right: "{date}"
footer:
  center: "{page} / {pages}"
titleblock: true        # affiche le grand titre en haut de la première page
paper: A4               # format de page (A4 par défaut)
---
```

Variables réservées : `{page}`, `{pages}`, `{today}`. Un `{nom}` inconnu reste affiché tel quel
pour repérer facilement une faute de frappe.
Dates : `date: today` donne la date du jour ; une date `AAAA-MM-JJ` est écrite en toutes lettres
dans la langue du document (`lang: fr` par défaut → « 29 novembre 2026 »).
Format de page : `paper:` accepte `A4` (défaut), `A3`, `A5`, `Letter`, `Legal`, en majuscules ou
minuscules, éventuellement suivi de `landscape` (`paper: A4 landscape`). Il s'hérite comme les autres
clés (un `paper:` dans `typeomaths.yaml` vaut pour tout le dossier). Une valeur inconnue est signalée
en haut de l'aperçu et A4 est utilisé. Les marges suivent le format (A5 : marges réduites).
Autres clés : `subtitle` (sous le titre), `lang` (langue : dates et césure),
`titleblock` (vrai par défaut dès qu'il y a un `title`).
`header` et `footer` se combinent case par case entre les niveaux ; `header: false` supprime l'en-tête.
Par défaut : pas d'en-tête, pied de page `{page} / {pages}` centré (comme LaTeX `article`).

**Valeurs par défaut au niveau de la bibliothèque** : un fichier `typeomaths.yaml` à la
racine (et optionnellement dans un chapitre) définit les valeurs communes (`author`,
`class`, `header`, `footer`…). Le front matter d'un exercice les complète ou les remplace.
Ordre de priorité : fichier > chapitre > racine > défauts de l'application.
Concrètement, l'application lit un `typeomaths.yaml` dans chaque dossier, du dossier de l'exercice
jusqu'au dossier personnel de l'utilisateur. Un YAML invalide est signalé en haut de l'aperçu,
sans bloquer le rendu.

```yaml
# typeomaths.yaml (racine de la bibliothèque)
author: Léa
class: MPSI 2
decimal: ","            # séparateur décimal pour \num et \SI ("," par défaut, ou ".")
header:
  left: "{author} — {class}"
  right: "{date}"
footer:
  center: "{page} / {pages}"
```

### 3.2 Texte et maths

- Markdown standard (CommonMark + tableaux GFM).
- Maths en ligne : `$...$` ; en bloc : `$$...$$`.
- Équations numérotées : `$$ ... $$ {#eq:newton}` puis référence `@eq:newton` → « (1) ».
  Seules les équations étiquetées sont numérotées (comme `equation` / `equation*` en LaTeX),
  dans l'ordre du document. Une référence inconnue s'affiche « (??) » en rouge, une étiquette
  utilisée deux fois est signalée ; la barre d'état compte ces problèmes.
- Erreur LaTeX : la formule s'affiche en rouge avec le message KaTeX, le reste du document continue de s'afficher.

### 3.3 Macros physique

| Macro | Rendu |
|---|---|
| `\SI{9,81}{m.s^-2}` | 9,81 m·s⁻² (espace fine, unités droites) |
| `\unit{kg.m^2}` | kg·m² |
| `\num{6.02e23}` | 6,02 × 10²³ |
| `\vec{F}`, `\vec{AB}` | flèche sur tout le nom (convention française, `\overrightarrow`) |
| `\uvec{x}` | vecteur unitaire $\vec{u_x}$ (convention prépa) |
| `\norm{\vec{v}}` | ‖v‖ |
| `\dv{x}{t}`, `\dv[2]{x}{t}` | dx/dt, d²x/dt² (d droit) |
| `\pdv{f}{x}`, `\pdv[2]{f}{x}`, `\pdv{f}{x}{y}` | ∂f/∂x, ∂²f/∂x², dérivée croisée |
| `\abs{x}` | \|x\| |
| `\e`, `\i`, `\d` | e, i, d droits |

Unités (`\SI`, `\unit`) : facteurs séparés par `.`, `*` ou un espace, puissances `^-2` ;
tout ce qui suit `/` passe au dénominateur en puissances négatives (`m/s^2` → m·s⁻²).
Symboles spéciaux : `ohm` → Ω, `deg` → °, `degC` → °C, `%`, préfixe micro `u` (`uF` → µF) ou `µ`.
Nombres (`\num`, `\SI`) : `,` ou `.` acceptés en entrée, `e` pour les puissances de 10,
incertitude avec `+-` ; chiffres groupés par trois à partir de 5 chiffres.
Une erreur de syntaxe (argument manquant…) s'affiche dans le cadre rouge avec une explication.

### 3.4 Images

```markdown
![Experimental setup](images/free-fall-1.png){width=60%}
```

Glisser-déposer ou coller une capture d'écran → copie automatique dans `images/` à côté
de l'exercice, nom unique généré, lien inséré au curseur.

- Une image seule dans son paragraphe devient une **figure** centrée ; le texte entre crochets
  devient sa légende. Dans une phrase, l'image reste en ligne.
- `{width=…}` juste après l'image : `%` (par défaut), `cm`, `mm`, `px`, `em`, `in`.
- Noms : capture collée → `<exercice>-1.png`, `-2`… ; fichier déposé ou choisi → son nom simplifié
  (`Schéma Circuit.PNG` → `schema-circuit.png`). Un fichier existant n'est jamais écrasé.
  Formats : PNG, JPEG, GIF, WebP, SVG ; 20 Mo maximum.
- Un exercice pas encore enregistré est d'abord enregistré (ses images vont à côté de lui).
- Déplacer un exercice vers un autre chapitre déplace aussi ses images (copiées si un autre
  exercice du chapitre les utilise) ; rien ne bouge si une image du même nom existe déjà.
- Les images sont servies à l'aperçu et au PDF par le protocole interne `tom-asset:`, limité aux
  images de la bibliothèque et des dossiers des fichiers ouverts.

### 3.5 Graphes

```graph
title: Position vs time
g = 9.81
x: t from 0 to 3, label "t (s)"
y: label "$z$ (m)"
plot: g t^2 / 2, label "$z(t)$"
plot: 5t, label "5t", dashed, color red
points: (0.5, 1.3) (1, 4.8) (2, 19.4), label "measures"
grid: true
```

- Une indication par ligne : `title`, `x`, `y`, `plot` (plusieurs autorisés), `points`, `grid`,
  `legend` (`off` pour la masquer), `width` (`70%`, `12cm`…). Les lignes `nom = valeur`
  définissent des constantes (utilisables dans les fonctions et les bornes : `x: t from 0 to 2T`).
  `#` commence un commentaire.
- `x:` nomme la variable (`x` par défaut) et fixe l'intervalle ; `y: from a to b` fixe l'échelle,
  sinon elle est automatique (les pics d'une asymptote sont ignorés et la courbe y est coupée).
- Options d'une courbe : `label "…"`, `dashed`, `dotted`, `color red` (blue, red, green, purple,
  orange, teal, black, gray ou `#rrggbb`). Couleurs automatiques sinon.
- Formules : langage de calcul intégré (pas de dépendance, rien n'est exécuté comme du code) :
  `+ - * / ^`, parenthèses, multiplication implicite (`2t`, `2 pi f t`), `sin cos tan asin acos atan
  atan2 sinh cosh tanh exp ln log sqrt abs min max…`, constantes `pi` (ou `π`) et `e`. Le point est le
  séparateur décimal dans les formules (la virgule sépare les options) ; les graduations suivent
  `decimal:`.
- Titre, étiquettes et légende peuvent contenir des maths `$…$`. La légende se place dans le coin
  le moins chargé du graphe.
- Rendu : SVG vectoriel (net dans le PDF) et texte HTML superposé dans la police du document.
- Erreur → cadre rouge « graph, line N » avec une explication ; comptée dans la barre d'état.

---

## 4. Interface

```
┌───────────────────────────────────────────────────────────────────┐
│ ☰  Type-o-maths   Free fall.md              [Symbols] [Export PDF] │
├────────────┬──────────────────────────┬───────────────────────────┤
│ LIBRARY    │ ---                      │   Free fall               │
│ ▾ Mechanics│ title: Free fall         │   Léa — MPSI 2            │
│   Free fall│ ---                      │                           │
│   Pendulum │ ## Exercise 1            │   Exercise 1              │
│ ▸ Optics   │ $\sum \vec{F} = m\vec{a}$│   ΣF⃗ = m a⃗               │
│ + New      │                          │                           │
└────────────┴──────────────────────────┴───────────────────────────┘
```

- Barre latérale repliable (bibliothèque), éditeur, aperçu **paginé** : une feuille par page, avec
  son en-tête et son pied de page (« 2 / 3 »), réduit automatiquement si le panneau est plus étroit
  que le papier. Le texte coule dans des colonnes CSS empilées en lignes (`column-height` +
  `column-wrap`, Chromium 145+) : une ligne par page, coupée par les mêmes règles que l'impression
  (titres gardés avec leur texte, équations, figures, graphes et tableaux insécables, veuves et
  orphelines). Les sauts de page de l'aperçu et du PDF coïncident (vérifié par un test), et
  l'aperçu reste instantané à chaque frappe. `\newpage` seul sur sa ligne force une nouvelle page.
- **Symbols** : palette de symboles (grec, opérateurs, flèches, vecteurs, unités, modèles d'équations) ; un clic insère au curseur.
- Autocomplétion : taper `\fr` propose `\frac{}{}` avec tabulation entre les champs.
- Enregistrement automatique (après 1 s d'inactivité) ; pas de bouton « Save » nécessaire.
- **Thème** clair / sombre : réglage `Appearance` dans les préférences de l'application
  (`System` | `Light` | `Dark`), **par défaut `System`** (suit le réglage de macOS / Windows
  et bascule en direct). Le thème s'applique à l'éditeur, à la barre latérale et au fond de
  l'aperçu ; les pages A4 de l'aperçu et le PDF restent toujours noir sur blanc.
- Raccourcis : `Cmd/Ctrl+E` export PDF, `Cmd/Ctrl+N` nouvel exercice, `Cmd/Ctrl+P` recherche rapide,
  `Cmd/Ctrl+M` maths en ligne `$…$`, `Cmd/Ctrl+Shift+M` maths en bloc, `Cmd/Ctrl+Alt+M` équation
  numérotée, `Cmd/Ctrl+Shift+P` palette Symbols. Sur Mac, ⌘M remplace donc « Réduire la fenêtre »
  (toujours disponible dans le menu Window, sans raccourci).
- Autocomplétion : dès `\` + une lettre ; Entrée ou Tab choisit, Tab passe d'un champ à l'autre,
  un aperçu rendu de la commande s'affiche à côté. Hors maths, la commande est insérée entre `$…$`.
  `@eq:` propose les étiquettes d'équations du document.
- Palette Symbols : onglets Structures, Greek, Operators, Relations, Calculus, Vectors, Units,
  Arrows, Functions, Accents. Le texte sélectionné va dans la première case de la commande.

---

## 5. Étapes

Chaque étape produit une version utilisable, testée par les enfants avant la suivante.

### Étape 1 — Socle
- Projet Electron + Svelte + TypeScript, fenêtre split view.
- CodeMirror 6 (coloration MD + LaTeX), rendu markdown-it + KaTeX en direct.
- Ouvrir / enregistrer un `.md`, enregistrement automatique.
- Défilement synchronisé.
- Thème clair / sombre qui suit le système (préférence `Appearance`).
- ✅ Critère : taper une équation → visible à droite en < 100 ms ; une erreur LaTeX n'efface pas l'aperçu.

### Étape 2 — Export PDF
- Thème `latex-article` (Latin Modern, A4, marges LaTeX).
- Front matter, `typeomaths.yaml`, en-tête/pied déclaratifs, titleblock.
- Aperçu paginé comme le PDF (voir §4) ; export `printToPDF` dans une fenêtre cachée qui utilise le même
  pipeline de rendu, avec règle CSS `@page` (Chromium natif, sans Paged.js).
- Signets du PDF générés à partir des titres ; le PDF s'ouvre après l'export.
- Format de page choisi dans l'en-tête YAML (`paper:`, A4 par défaut) : appliqué à la feuille de
  l'aperçu, à la règle `@page` et explicitement à `printToPDF` (dont la valeur par défaut serait Letter).
- ✅ Critère : le PDF est identique à l'aperçu ; tests de non-régression sur des PDF de référence.

### Étape 3 — Aide à la saisie
- Macros physique (§3.3), `\SI`/`\num` avec séparateur décimal configurable.
- Autocomplétion LaTeX + snippets, palette Symbols, modèles d'équations.
- Équations numérotées et références.
- ✅ Critère : un débutant écrit l'exemple de §3 sans connaître la syntaxe LaTeX par cœur.
- Catalogue unique (`src/renderer/src/editor/catalog.ts`) pour l'autocomplétion et la palette ;
  un test vérifie que chaque entrée se rend sans erreur.

### Étape 4 — Bibliothèque
- Choix du dossier racine au premier lancement.
- Arborescence chapitres / exercices, création depuis un modèle, renommer, déplacer, supprimer (vers la corbeille).
- Recherche rapide par nom et contenu.
- ✅ Critère : gérer 50 exercices sur 6 chapitres sans quitter l'application.
- Réalisé ainsi :
  - Barre latérale « Library » (bouton en bas à gauche, ⌘⇧L / Ctrl+Shift+L) ; tant qu'aucun dossier
    n'est choisi, elle propose « Choose Library Folder… » (aussi dans le menu File).
  - Arborescence : chapitres d'abord, puis exercices, en ordre naturel (« Exercise 2 » avant
    « Exercise 10 ») ; fichiers cachés, `images/` et fichiers non Markdown masqués ; le chapitre de
    l'exercice ouvert est toujours déplié ; l'état déplié est mémorisé.
  - Boutons « + » (nouvel exercice, dans le chapitre de l'exercice ouvert) et « nouveau chapitre » ;
    nom saisi directement dans l'arbre, erreurs expliquées sur place (nom déjà pris, caractères
    interdits sous Windows…). Un nouvel exercice reçoit `title` et la date de création.
  - Clic droit : New Exercise, New Chapter, Rename, Show in Finder/Explorer, Move to Trash
    (avec confirmation, récupérable). F2 renomme. Glisser-déposer pour déplacer vers un chapitre.
  - Renommer ou déplacer l'exercice ouvert (ou son chapitre) le garde ouvert au bon endroit.
  - L'arbre se met à jour quand un autre programme modifie le dossier (surveillance du disque).
  - « Find Exercise… » (⌘P / Ctrl+P) : recherche par nom, titre, chapitre et contenu, sans tenir
    compte des majuscules ni des accents ; tous les mots doivent être présents ; les correspondances
    dans le nom passent en premier, avec un extrait du texte sinon.
  - Sécurité : l'application n'écrit que dans le dossier bibliothèque et dans les fichiers ouverts
    via un dialogue.

### Étape 5 — Images
- Glisser-déposer, coller depuis le presse-papiers, attribut `{width=…}`.
- ✅ Critère : une capture d'écran collée apparaît dans l'aperçu et dans le PDF.
- Réalisé : coller (⌘V), glisser-déposer dans l'éditeur, **Insert → Image…** (⌘⇧I / Ctrl+Shift+I) ;
  figures légendées ; images déplacées avec leur exercice (détails en §3.4).

### Étape 6 — Graphes
- Bloc ```` ```graph ```` → SVG, erreurs lisibles.
- ✅ Critère : courbes nettes dans le PDF, axes et légendes corrects.
- Réalisé : **Insert → Graph** (⌘⇧G / Ctrl+Shift+G) insère un modèle ; détails de la syntaxe en §3.5.

### Étape 7 — Distribution
- Installeurs `.dmg` (Apple Silicon + Intel) et `.exe`.
- Bibliothèque d'exemple « Getting started » qui montre toutes les fonctionnalités.
- Notice d'installation (autoriser une app non signée sur Mac et Windows).
- Réalisé :
  - installeurs et notice : depuis la v0.2 (release CI, README et site) ;
  - **icône** « double page + intégrale » (voir `DESIGN.md`) : source `design/app-icon.svg`,
    rendue en `build/icon.png` 1024 px par `scripts/render-icon.cjs` ; electron-builder en tire le
    `.icns` (Mac) et le `.ico` (Windows) ; utilisée aussi pour le Dock et la fenêtre en
    développement ;
  - **bibliothèque « Getting started »** (`resources/getting-started`, embarquée dans l'application) :
    *Help → Open Getting Started Library* ou le bouton du panneau vide. Copiée une seule fois dans
    Documents (`Type-o-maths Getting Started`) puis rouverte telle quelle, avec les modifications de
    l'élève ; confirmation avant de remplacer la bibliothèque en cours. Dix pages : premiers pas,
    réglages et PDF, équations, notation physique, aide à la saisie, images, graphes, deux exercices
    complets. Un test vérifie que chaque page se rend sans aucune erreur.

### Plus tard
- Exports `.tex`, `.docx`, `.html`.
- Thèmes PDF supplémentaires.
- Schémas de circuits / forces.
- Signature de code et mises à jour automatiques.

### Formatage à l'enregistrement (décidé le 29 novembre 2026, réalisé)
- **Déclencheur** : ⌘S / Ctrl+S met en forme puis enregistre ; *Edit → Format Document*
  (⌘⇧F / Ctrl+Shift+F) met en forme sans enregistrer. L'enregistrement automatique (une seconde
  après la frappe) ne touche jamais au texte.
- **Réglage YAML** `format: on-save` (défaut) ou `format: manual` (⌘S enregistre seulement ; la
  commande reste disponible), dans `typeomaths.yaml` ou l'en-tête d'un exercice.
- **Règles** (`src/render/format.ts`, `src/render/latexFormat.ts`) :
  - structure Markdown : une ligne vide autour des titres, formules `$$`, blocs de code, graphes
    et figures (au premier niveau ; rien n'est ajouté dans une liste, pour ne pas changer son
    rendu), une seule ligne vide d'affilée, listes numérotées renumérotées, pas d'espace en fin de
    ligne, un saut de ligne final ;
  - espacement LaTeX : une espace autour de `= + - < >` et des relations (`\leq`, `\approx`,
    `\to`…), pas autour des signes (`-g`, `x = -1`), une espace après les virgules ; textes,
    unités, exposants et indices (`\text{}`, `\SI`, `^{-2}`, `t_0`) laissés tels quels ;
  - indentation : contenu d'une formule `$$` décalé de deux espaces, plus deux par
    environnement `\begin…\end` ouvert ;
  - alignement des `&` en colonnes dans `aligned`, `cases`, matrices… (`v(t) &= …`), une ligne
    par rangée `\\` ;
  - lignes `clé: valeur` et virgules des blocs `graph` (étiquettes entre guillemets intactes).
  - Laissés tels quels : bloc de réglages, blocs de code, texte.
- **Garanties** (tests) : le rendu est identique avant et après mise en forme (exemples de la
  bibliothèque et document d'accueil), mettre en forme deux fois ne change plus rien, le curseur
  reste sur le même texte (modifications minimales, ligne par ligne) et un seul Annuler rétablit
  la version précédente.

---

## 6. Décisions de configuration

| Réglage | Où | Défaut | Valeurs |
|---|---|---|---|
| Séparateur décimal | `typeomaths.yaml` ou front matter (`decimal:`) | `","` (convention française : virgule, espace fine entre milliers, `×` pour les puissances de 10) | `","`, `"."` |
| Thème de l'interface | Préférences de l'application (`Appearance`) | `System` | `System`, `Light`, `Dark` |
