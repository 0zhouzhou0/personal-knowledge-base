# Operator notes

The owner does not write Typst and does not run commands. An assistant edits the sources, compiles, and publishes. This file is for that assistant.

## Layout

- `notes/` — one note per `.typ` file. Subfolders are allowed. A file whose name starts with `_` is ignored.
- `template/note.typ` — page template. Every note starts with `#show: note.with(...)`.
- `template/figures.typ` — CeTZ schematic (`rc-lowpass`) and a circuiteria block (`first-order-block`).
- `assets/` — external SVG and PNG next to the notes. Reference them as `#image("/assets/file.svg")`.
- `web/site.css` — chrome for the generated site. The sheet pages themselves are Typst SVG, not this stylesheet.
- `public/` — build output. Do not edit it. It is gitignored.
- `fonts/` and `.tools/` — downloaded by the build. Gitignored. Notofonts files are SIL OFL.
- `tests/embed.typ` — not a note. The build compiles it to `public/pdf/embed-check.pdf` to prove `image()` of SVG and PNG.

## Add a note

1. Copy `notes/example-first-order-lag.typ`.
2. Keep the two imports and the `#show: note.with(...)` header. Set `title`, `date` (`YYYY-MM-DD`), `summary` (one line, used on the index), `example: false` for a real note, and `tags`.
3. Write the body after the header. Simplified Chinese. Display math is `$ ... $` on its own line. Inline math is `$...$`.
4. Drawings made with CeTZ or circuiteria must be passed through `diagram(...)`. That wraps them in `html.frame` for HTML export; PDF and SVG do not need the frame, and `diagram` is a no-op there. Circuiteria draws block diagrams (the block’s `name` is a string, not math). Analog schematics are CeTZ, or an exported SVG/PNG in `assets/`.
5. Paths that start with `/` are from the repository root. `make` passes `--root`. A bare `typst compile notes/foo.typ` without `--root .` will not find `/template`.

## Build

From the repository root:

```sh
make
```

`scripts/build.py` installs Typst **0.15.1** on Linux x86_64 if that version is not already on `PATH`, downloads Noto Serif SC and Noto Sans SC, and compiles every note. Requirements: Python 3, network on a cold build (Typst binary, fonts, and `@preview` packages from `packages.typst.org`). No typst.app step, no server, no secrets.

Outputs:

- `public/index.html` — note list
- `public/notes/<slug>/index.html` — typeset pages (SVG)
- `public/notes/<slug>/text.html` — experimental HTML export (selectable text, MathML, diagrams via `html.frame`)
- `public/pdf/<slug>.pdf` — print PDF
- `public/pdf/embed-check.pdf` — SVG/PNG embed check

Fonts are applied with `--ignore-system-fonts`, so a missing CJK font fails the build instead of silently falling back to a different machine’s fonts. Latin text is Libertinus Serif (embedded in Typst). Math is New Computer Modern Math.

## Before publish

1. `make` exits 0. Treat any `missing glyph` or `unknown font` line as a failed build.
2. Open `public/pdf/example-first-order-lag.pdf` (and the new note’s PDF). Chinese must be real glyphs, not boxes. Display math and both figures (RC schematic and the block) must be visible.
3. Open `public/index.html` in a browser, then the note. The SVG pages must show the same figures. Open `text.html` and confirm the pictures are there, not empty gaps.
4. Open `public/pdf/embed-check.pdf` when a note gained an external image, and confirm the SVG and the PNG both appear.
5. Do not commit `public/`, `fonts/`, or `.tools/`.

## Publishing

The site is a static `public/` directory with relative links, so either host works without rewriting pages.

- GitHub Pages: the workflow is `.github/workflows/pages.yml`. It runs `make` and deploys `public/`. Pushes to `main`, `master`, and `uy` start it. `main` stays the default branch. The `github-pages` environment currently allows a deploy only from `uy`, so after updating `main`, push that same commit to `uy` until the environment allows `main`.
- Vercel: import the repository. `vercel.json` sets the build command to `make` and the output directory to `public`.

HTML export is experimental (Typst warns on every text page). The reading view is the SVG sheet, which matches the PDF. Text inside those sheets is outlined, so it is not selectable; `text.html` is the selectable copy. Browser MathML does not match New Computer Modern exactly.
