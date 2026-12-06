// Page template for one note.
// PDF and SVG use the paged layout. HTML export is experimental: page setup
// is dropped by the compiler, and canvas drawings only survive inside
// `diagram` (html.frame). External SVG/PNG go through `image`, which HTML
// export already understands.

#let ink = rgb("#1c1916")
#let quiet = rgb("#6e675f")
#let rule = rgb("#d3cbbf")
#let mark = rgb("#8c3a32")

#let serif = (
  (name: "Libertinus Serif", covers: "latin-in-cjk"),
  "Noto Serif SC",
)

#let format-date(iso) = {
  let parts = iso.split("-")
  if parts.len() != 3 {
    return iso
  }
  [#int(parts.at(0)) 年 #int(parts.at(1)) 月 #int(parts.at(2)) 日]
}

// Wrap CeTZ / circuiteria (and any other paged drawing) so HTML export
// emits an inline SVG instead of dropping the canvas.
#let diagram(body) = context {
  if target() == "html" {
    html.frame(body)
  } else {
    body
  }
}

#let note(
  title: "未命名",
  date: none,
  summary: "",
  example: false,
  tags: (),
  body,
) = {
  set document(
    title: title,
    author: "Zhongjie Yang",
    description: summary,
    keywords: tags,
  )
  set text(
    lang: "zh",
    region: "cn",
    size: 11pt,
    fill: ink,
    font: serif,
    hyphenate: false,
  )
  set par(
    justify: true,
    leading: 0.88em,
    spacing: 0.72em,
    first-line-indent: (amount: 2em, all: true),
  )
  set heading(numbering: (..nums) => {
    text(fill: mark, numbering("1.1", ..nums))
    h(0.55em)
  })
  set math.equation(numbering: "(1)")
  set figure(supplement: [图], numbering: "1")
  set list(indent: 0.4em, body-indent: 0.45em, spacing: 0.55em, marker: [--])
  set footnote(numbering: "1")
  show raw: set text(font: ("DejaVu Sans Mono", "Noto Sans SC"), size: 0.92em)
  show link: set text(fill: mark)
  show heading: it => {
    set text(weight: "bold", fill: ink, font: serif)
    set par(first-line-indent: 0pt, justify: false, spacing: 0.35em)
    block(above: 1.25em, below: 0.55em, breakable: false, it)
  }
  show heading.where(level: 1): set text(size: 13.5pt)
  show figure.caption: it => {
    set text(size: 9.5pt, fill: quiet)
    set par(first-line-indent: 0pt, justify: false, leading: 0.7em)
    align(center, it)
  }
  show list: it => {
    set par(first-line-indent: 0pt)
    it
  }
  // HTML export discards `align` together with whatever it centers, so a
  // verse would vanish from the selectable page. Keep the lines there.
  // PDF and SVG still receive the original centered element.
  show align: it => context {
    if target() == "html" {
      it.body
    } else {
      it
    }
  }
  set page(
    paper: "a4",
    margin: (top: 2.15cm, bottom: 1.85cm, x: 2.3cm),
    header-ascent: 0.55em,
    footer-descent: 0.45em,
    header: {
      set text(size: 8.5pt, fill: quiet, font: serif, weight: "regular")
      set par(first-line-indent: 0pt, spacing: 0pt, justify: false)
      grid(
        columns: (1fr, auto),
        align(left)[Zhongjie Yang · 笔记],
        align(right)[#if example [示例]],
      )
      v(0.32em)
      line(length: 100%, stroke: 0.4pt + rule)
    },
    footer: context {
      set text(size: 8.5pt, fill: quiet, font: serif)
      set par(first-line-indent: 0pt, justify: false)
      line(length: 100%, stroke: 0.4pt + rule)
      v(0.38em)
      align(center, counter(page).display())
    },
  )

  align(center)[
    #set par(first-line-indent: 0pt, justify: false, spacing: 0.35em)
    #if example {
      text(size: 9pt, fill: mark, tracking: 0.18em)[示例笔记]
      v(0.55em)
    }
    #text(size: 18pt, weight: "bold", font: serif)[#title]
    #if date != none {
      v(0.4em)
      text(size: 9.5pt, fill: quiet)[#format-date(date)]
    }
  ]
  v(0.85em)

  body
}
