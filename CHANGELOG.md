# Changelog

All notable changes to Type-o-maths are documented here.
The format follows [Keep a Changelog](https://keepachangelog.com/en/1.1.0/), and the project uses
[Semantic Versioning](https://semver.org/spec/v2.0.0.html).

## [Unreleased]

## [0.9.0] - 2026-11-29

### Added

- Format on save: ⌘S / Ctrl+S tidies the source before saving: spaces around operators in formulas,
  indented equations and environments, aligned `&` columns, blank lines around headings, equations,
  code, graphs and figures, renumbered lists. The rendering does not change, the cursor stays on its
  text and one Undo restores the previous layout. Autosave never changes the text.
  Edit → Format Document (⌘⇧F / Ctrl+Shift+F) tidies without saving; `format: manual` turns it off for ⌘S.

## [0.8.1] - 2026-11-29

### Fixed

- The text cursor was black, hence invisible, in dark mode. It now follows the theme in both modes.

## [0.8.0] - 2026-11-29

### Added

- `\newpage` alone on its line starts a new page, on screen and in the PDF.

### Changed

- The preview is paginated: one sheet per page, each with its header and footer, broken exactly
  where the PDF breaks. It used to be one long sheet with only the first header and the last footer.

## [0.7.1] - 2026-11-29

First published version of the 0.7 features (the 0.7.0 build failed on Windows and was never published).

### Added

- App icon: two panes and an integral, on Mac and Windows.
- Getting started library: ten short pages and two complete exercises that show every feature.
  Open it from Help → Open Getting Started Library, or from the empty library sidebar. It is copied
  to Documents once, then reopened with your changes.
- Units: prefixed ohms (`\SI{10}{kohm}` → 10 kΩ).

### Fixed

- The release build: a test compared example file paths with `/` and failed on Windows.

## [0.7.0] - 2026-11-29 [YANKED]

Not published: the Windows build failed. Its changes are listed under 0.7.1.

## [0.6.0] - 2026-11-29

### Added

- Graphs: a ```` ```graph ```` block draws functions (`plot: g t^2 / 2`) and measured points
  (`points: (1, 4.8) (2, 19.4)`), with axis labels, ticks, grid, legend and title; maths allowed in
  the text. Constants (`g = 9.81`), ranges, line styles and colours are set one per line.
  Insert → Graph (⌘⇧G / Ctrl+Shift+G) inserts a template. Graphs are sharp vector drawings in the PDF.

## [0.5.0] - 2026-11-29

### Added

- Images: paste a screenshot (⌘V / Ctrl+V), drop image files into the editor, or use
  Insert → Image… (⌘⇧I / Ctrl+Shift+I). They are copied into `images/` next to the exercise.
- An image alone in its paragraph is a centred figure, captioned with the text between the brackets;
  `{width=60%}` (or `cm`, `mm`…) right after an image sets its width. Images appear in the PDF.
- Moving an exercise to another chapter takes its images along.
- File → Export PDF… menu item. Before exporting, the app points out formula and reference errors
  (Review errors jumps to the line), then shows where the PDF was saved (Show in folder).
- Library: exercise titles in the tree, Find Exercise and Move to chapter… buttons.

### Changed

- New purple look, in light and dark mode, and clearer messages; shortcuts shown with Ctrl on Windows.
- The divider between the panes can be moved with the arrow keys.
- Installing an update saves the open exercise first.

## [0.4.0] - 2026-11-29

Install this version by hand once: from now on, Type-o-maths offers its own updates.

### Added

- Update check: an **Update to X.Y.Z** button appears when a newer version is published. It shows the
  release notes, downloads and verifies the installer, then installs it on Windows or opens the disk
  image on Mac. *Check for Updates…* is in the Type-o-maths menu (Mac) or the Help menu (Windows).

## [0.3.1] - 2026-11-29

First published version of the 0.3 features (the 0.3.0 build failed and was never published).

### Added

- Physics notation: `\SI{9.81}{m.s^-2}`, `\unit{}`, `\num{6.02e23}` (decimal comma by default),
  `\vec` with a full-width arrow, `\uvec`, `\norm`, `\abs`, `\dv`, `\pdv`, upright `\e`, `\i`, `\d`.
- Numbered equations: `$$ … $$ {#eq:label}` and references with `@eq:label`.
- Autocompletion of LaTeX commands with a rendered preview; Tab moves between the boxes.
  Outside maths, the command is inserted between dollars. `@eq:` suggests equation labels.
- Symbols palette (bottom right, ⌘⇧P / Ctrl+Shift+P): Greek letters, operators, vectors,
  derivatives, units, structures… inserted with one click.
- Insert menu: inline maths (⌘M / Ctrl+M), display maths (⌘⇧M), numbered equation (⌘⌥M / Ctrl+Alt+M).
- The welcome document shows the new notation and helpers.
- `paper:` setting (front matter or `typeomaths.yaml`) to choose the page format: A4 (default), A3, A5,
  Letter, Legal, optionally `landscape`. The preview sheet and the PDF follow it.
- Library: choose a folder (File → Choose Library Folder…) and browse its chapters and exercises in
  a sidebar (⌘⇧L / Ctrl+Shift+L). Create exercises and chapters, rename (F2), move by drag and drop,
  move to the Trash, show in Finder/Explorer from the right-click menu. Changes made by other
  programs appear automatically.
- Find Exercise (⌘P / Ctrl+P): search the library by name, title, chapter or content.

### Changed

- On Mac, ⌘M inserts inline maths instead of minimising the window (Window → Minimize remains).
- The PDF engine now receives the page size explicitly, in addition to the CSS `@page` rule.

### Fixed

- The release build: a type error in an end-to-end test stopped the 0.3.0 installers from being built.

## [0.3.0] - 2026-11-29 [YANKED]

Not published: the release build failed. Its changes are listed under 0.3.1.

## [0.2.0] - 2026-11-29

### Added

- PDF export (File → Export PDF…, ⌘E / Ctrl+E, or the Export PDF button), opened once created.
- "LaTeX article" look shared by the preview and the PDF: Latin Modern fonts, A4 page, LaTeX-style headings.
- Front matter settings: title block (`title`, `subtitle`, `author`, `class`, `date`), header and footer
  templates with `{field}`, `{page}`, `{pages}`, `{today}`, `lang`, `decimal`, `titleblock`.
- `typeomaths.yaml` files: settings shared by every exercise in a folder and its sub-folders.
- Page numbers ("1 / 3") centred in the footer by default, and PDF bookmarks from the headings.
- The preview shows the A4 sheet with its header, footer and estimated page count, scaled to fit the pane.
- About box showing the version.
- Mac (`.dmg`) and Windows (`.exe`) installers built automatically for every version tag.

### Fixed

- The preview stays aligned with the editor while fonts and formulas finish loading.
- The preview keeps updating while the window is in the background.

## [0.1.0] - 2026-11-29

### Added

- Split view: Markdown on the left, live preview on the right.
- Maths with `$…$` and `$$…$$` (KaTeX); LaTeX errors shown in red without breaking the page.
- New, Open, Save, Save As; autosave one second after the last change.
- Two-way scroll synchronisation and a resizable split.
- Light and dark appearance, following the system by default.

[Unreleased]: https://github.com/pierreg256/type-o-maths/compare/v0.9.0...HEAD
[0.9.0]: https://github.com/pierreg256/type-o-maths/compare/v0.8.1...v0.9.0
[0.8.1]: https://github.com/pierreg256/type-o-maths/compare/v0.8.0...v0.8.1
[0.8.0]: https://github.com/pierreg256/type-o-maths/compare/v0.7.1...v0.8.0
[0.7.1]: https://github.com/pierreg256/type-o-maths/compare/v0.6.0...v0.7.1
[0.7.0]: https://github.com/pierreg256/type-o-maths/compare/v0.6.0...v0.7.0
[0.6.0]: https://github.com/pierreg256/type-o-maths/compare/v0.5.0...v0.6.0
[0.5.0]: https://github.com/pierreg256/type-o-maths/compare/v0.4.0...v0.5.0
[0.4.0]: https://github.com/pierreg256/type-o-maths/compare/v0.3.1...v0.4.0
[0.3.1]: https://github.com/pierreg256/type-o-maths/compare/v0.2.0...v0.3.1
[0.3.0]: https://github.com/pierreg256/type-o-maths/compare/v0.2.0...v0.3.0
[0.2.0]: https://github.com/pierreg256/type-o-maths/compare/v0.1.0...v0.2.0
[0.1.0]: https://github.com/pierreg256/type-o-maths/releases/tag/v0.1.0
