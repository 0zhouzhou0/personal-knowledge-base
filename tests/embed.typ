// Build check, not a note. Confirms image() of an external SVG and PNG.
#set page(paper: "a5", margin: 1.3cm)
#set text(
  lang: "zh",
  font: ((name: "Libertinus Serif", covers: "latin-in-cjk"), "Noto Serif SC"),
  size: 11pt,
)

= 嵌入检查

外置 SVG。

#image("/assets/rc-lowpass.svg", width: 92%)

外置 PNG。

#image("/assets/rc-lowpass.png", width: 86%)
