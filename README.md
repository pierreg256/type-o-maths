# Type-o-maths

Markdown + LaTeX editor for physics exercises: source on the left, live preview on the right, PDF export.

See [docs/PLAN.md](docs/PLAN.md) for the design and roadmap.

## Development

```bash
npm install
npm run dev        # start the app with hot reload
npm test           # unit tests (render pipeline)
npm run test:e2e   # build, then end-to-end tests on the real Electron app
npm run check      # type checking
```

Every pull request and every push to `main` runs the [CI workflow](.github/workflows/ci.yml):
type checking, unit tests, and the end-to-end tests on the real app (Linux, virtual display).
Merge only when it is green, so that tagging a version never fails on a test.

## Versions and releases

Type-o-maths follows [semantic versioning](https://semver.org): `MAJOR.MINOR.PATCH`.

- **PATCH** (0.2.0 → 0.2.1): bug fixes only.
- **MINOR** (0.2.0 → 0.3.0): new features that keep existing `.md` files and settings working.
- **MAJOR** (0.x → 1.0.0): changes that break existing files or settings.
  Until 1.0.0, a step of the plan is a minor version.

To publish a version:

1. In [CHANGELOG.md](CHANGELOG.md), move the notes from `## [Unreleased]` into a new
   `## [X.Y.Z] - date` section (`npm version` refuses to continue without it).
2. Bump the version, commit "Release vX.Y.Z" and tag `vX.Y.Z`:
   ```bash
   npm version minor
   ```
3. Push the commit and the tag:
   ```bash
   git push --follow-tags
   ```

The [Release workflow](.github/workflows/release.yml) then builds the Mac (`.dmg`, Apple Silicon
and Intel) and Windows (`.exe`) installers, launches each packaged app to check it renders and
exports a PDF, and publishes them as a GitHub release with the changelog section as notes.
A tag that does not match `package.json` or has no changelog section fails the build.
From the Actions tab, "Run workflow" builds the installers without publishing anything.

The installers are not code-signed: the first time, macOS needs right-click → Open
(or System Settings → Privacy & Security → Open Anyway), and Windows SmartScreen needs
"More info" → "Run anyway".

Local packaging: `npm run package:mac` or `npm run package:win` (output in `release/`).

The app icon is drawn in [design/app-icon.svg](design/app-icon.svg). After changing it, render the
1024 px PNG that electron-builder turns into the Mac and Windows icons:

```bash
npx electron scripts/render-icon.cjs design/app-icon.svg build/icon.png
```

The *Getting started* example library lives in [resources/getting-started](resources/getting-started);
it ships with the app and opens from *Help → Open Getting Started Library*.

### Updates

The installed app checks GitHub for a newer release a few seconds after starting, then every
6 hours (and on demand: *Type-o-maths → Check for Updates…* on Mac, *Help → Check for Updates…*
on Windows). When there is one, an **Update to X.Y.Z** button appears in the status bar:

- it shows the release notes, downloads the installer for this computer and checks its SHA-256
  against the one GitHub publishes;
- **Windows**: the app quits (saving the open exercise) and the installer runs;
- **Mac**: the app quits and the disk image opens; drag Type-o-maths onto Applications and choose
  Replace (the app is not code-signed, so macOS does not allow a silent replacement).

The check reads `releases/latest` of this repository, which must therefore be public.
Pre-releases (`vX.Y.Z-label`) are never offered.

## Project website

The project website and user guide are available at
[Type-o-maths on GitHub Pages](https://pierreg256.github.io/type-o-maths/).

The static files are in `site/`. Preview locally with `python3 -m http.server 8000 --directory site`.
The Pages workflow publishes this directory when it changes on `main`. Downloads point to the
latest GitHub release and do not require a website update for each new version.


When changing the document syntax, update the [Syntax Reference](site/reference.html) with
the keyword, its behavior, its syntax, and a working example. Pull request CI checks the
reference when a syntax implementation file changes. Tagged release builds repeat the check
against the previous reachable version tag before packaging the installers.
