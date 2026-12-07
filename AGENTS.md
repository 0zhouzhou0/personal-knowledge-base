# Operator notes

The owner uploads PDFs and HTML files. The site lists those files. This file is for the assistant.

## Layout

- `pdf/` — the files the site shows. Subfolders are allowed. A file or folder whose name starts with `.` or `_` is ignored. `.pdf`, `.html`, and `.htm` each get a card. Other files in the folder are copied next to them so a page can use its own stylesheet, script, or image. They do not get a card.
- `web/site.css` — catalog chrome. System Chinese fonts only. Do not copy font files into `public/` or add `@font-face`.
- `public/` — build output. Do not edit it. It is gitignored.
- `notes/`, `template/`, `assets/` — the earlier Typst sources. The site does not compile or list them. A note appears only after its PDF is placed in `pdf/`.

## Add a file

Put the PDF or HTML file in `pdf/` and push `main`. The card title is the file name without its extension. The date under it is the day that file was first added to git, shown in Asia/Shanghai. Replacing the file keeps that first date. A card links straight at the file; the browser shows the PDF or the page. Do not add a viewer.

Do not add a browser editor or an SVG reader.

## Build

```sh
make
```

`scripts/build.py` copies `pdf/` to `public/pdf/` and writes `public/index.html`. It needs Python 3 and git history so the upload date is the original add, not the latest commit. The Pages workflow checks out with `fetch-depth: 0` for that reason.

Push `main` to publish. Do not push `uy`. The `github-pages` environment deploys only from `main`.
