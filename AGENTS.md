# Operator notes

The owner uploads PDFs. The site only lists those files. This file is for the assistant.

## Layout

- `pdf/` — the files the site shows. Subfolders are allowed. A file or folder whose name starts with `.` or `_` is ignored. Anything that is not a PDF is ignored.
- `web/site.css` — catalog chrome. System Chinese fonts only. Do not copy font files into `public/` or add `@font-face`.
- `public/` — build output. Do not edit it. It is gitignored.
- `notes/`, `template/`, `assets/` — the earlier Typst sources. The site does not compile or list them. A note appears only after its PDF is placed in `pdf/`.

## Add a file

Put the PDF in `pdf/` and push `main`. The card title is the file name without `.pdf`. The date under it is the day that file was first added to git, shown in Asia/Shanghai. Replacing the file keeps that first date.

Do not add a browser editor, a note HTML page, `text.html`, or an SVG reader. A card links straight to the PDF.

## Build

```sh
make
```

`scripts/build.py` copies `pdf/` to `public/pdf/` and writes `public/index.html`. It needs Python 3 and git history so the upload date is the original add, not the latest commit. The Pages workflow checks out with `fetch-depth: 0` for that reason.

Push `main` to publish. Do not push `uy`. The `github-pages` environment deploys only from `main`.
