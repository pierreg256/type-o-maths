# Changelog

All notable changes to Type-o-maths are documented here.
The format follows [Keep a Changelog](https://keepachangelog.com/en/1.1.0/), and the project uses
[Semantic Versioning](https://semver.org/spec/v2.0.0.html).

## [Unreleased]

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

[Unreleased]: https://github.com/pierreg256/type-o-maths/compare/v0.2.0...HEAD
[0.2.0]: https://github.com/pierreg256/type-o-maths/compare/v0.1.0...v0.2.0
[0.1.0]: https://github.com/pierreg256/type-o-maths/releases/tag/v0.1.0
