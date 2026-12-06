# Operator notes

The owner does not write Typst and does not run commands. An assistant edits the sources, compiles, and publishes. This file is for that assistant.

## Layout

- `notes/` — one note per `.typ` file. Subfolders are allowed. A file whose name starts with `_` is ignored.
- `template/note.typ` — page template. Every note starts with `#show: note.with(...)`.
- `template/figures.typ` — CeTZ schematic (`rc-lowpass`) and a circuiteria block (`first-order-block`).
- `assets/` — external SVG and PNG next to the notes. Reference them as `#image("/assets/file.svg")`.
- `web/site.css` — chrome for the generated site. The note itself is the PDF, shown by the browser. Chrome uses a system Chinese font stack. Do not copy the Noto files into `public/` or load them with `@font-face`.
- `web/write/` — the in-browser editor. `make` copies its html, css, and js to `public/write/`. Do not put fonts or note bodies in that folder.
- `public/` — build output. Do not edit it. It is gitignored.
- `fonts/` and `.tools/` — downloaded by the build. Gitignored. Notofonts files are SIL OFL.
- `tests/embed.typ` — not a note. The build compiles it to `public/pdf/embed-check.pdf` to prove `image()` of SVG and PNG.

## Add a note

1. Copy `notes/example-first-order-lag.typ`.
2. Keep the two imports and the `#show: note.with(...)` header. Set `title`, `date` (`YYYY-MM-DD`), `summary` (one line, used on the index), `example: false` for a real note, and `tags`.
3. Write the body after the header. Simplified Chinese. Display math is `$ ... $` on its own line. Inline math is `$...$`.
4. Drawings made with CeTZ or circuiteria must be passed through `diagram(...)`. The published site does not export HTML; `diagram` is a no-op in the PDF. Circuiteria draws block diagrams (the block’s `name` is a string, not math). Analog schematics are CeTZ, or an exported SVG/PNG in `assets/`.
5. Paths that start with `/` are from the repository root. `make` passes `--root`. A bare `typst compile notes/foo.typ` without `--root .` will not find `/template`.

## Build

From the repository root:

```sh
make
```

`scripts/build.py` installs Typst **0.15.1** on Linux x86_64 if that version is not already on `PATH`, downloads Noto Serif SC and Noto Sans SC, and compiles every note. Requirements: Python 3, network on a cold build (Typst binary, fonts, and `@preview` packages from `packages.typst.org`). No typst.app step, no server, no secrets.

Outputs:

- `public/index.html` — note list, with a link to the editor
- `public/notes.json` — titles, dates, tags, and slugs for the editor. No note bodies.
- `public/write/index.html` — the editor
- `public/notes/<slug>/index.html` — reading page: catalog link, title, and the PDF in the browser viewer
- `public/pdf/<slug>.pdf` — the note
- `public/pdf/embed-check.pdf` — SVG/PNG embed check

Do not compile SVG pages or Typst HTML, and do not publish `text.html`.

Fonts are applied with `--ignore-system-fonts`, so a missing CJK font fails the build instead of silently falling back to a different machine’s fonts. Latin text is Libertinus Serif (embedded in Typst). Math is New Computer Modern Math.

## Before publish

1. `make` exits 0. Treat any `missing glyph` or `unknown font` line as a failed build.
2. Open `public/pdf/example-first-order-lag.pdf` (and the new note’s PDF). Chinese must be real glyphs, not boxes. Display math and both figures (RC schematic and the block) must be visible.
3. Open `public/index.html` in a browser, then the note. The page should show the PDF, with a link back to the catalog. There should be no SVG sheets and no `text.html`.
4. Open `public/pdf/embed-check.pdf` when a note gained an external image, and confirm the SVG and the PNG both appear.
5. Do not commit `public/`, `fonts/`, or `.tools/`.

## Editor

The owner writes at `write/` on the published site (a header link, 写笔记). Preview runs Typst in the browser and may load CJK fonts from a CDN; those files are not part of `public/`. Publish creates a private GitHub App in the owner's browser and commits `notes/<slug>.typ` to `main` only. Do not add a write path that works without that authorization. Do not push `uy`.

## Publishing

The site is a static `public/` directory with relative links, so either host works without rewriting pages.

- GitHub Pages: the workflow is `.github/workflows/pages.yml`. It runs `make` and deploys `public/`. Pushes to `main`, `master`, and `uy` start the workflow. The `github-pages` environment allows a deploy only from `main`. Publish by pushing `main`. Do not push `uy`.
- Vercel: import the repository. `vercel.json` sets the build command to `make` and the output directory to `public`.
