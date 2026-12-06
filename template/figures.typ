// Circuit drawings shared by notes.
// CeTZ draws the analog schematic. Circuiteria draws the block diagram.
// Both are canvas-like, so callers wrap them in `diagram` when HTML export
// must keep the picture (see template/note.typ).

#import "@preview/cetz:0.5.3"
#import "@preview/circuiteria:0.2.1"

#let rc-lowpass() = {
  cetz.canvas(length: 1cm, {
    import cetz.draw: *
    let wire = 0.9pt
    let plate = 1.25pt
    let ink = black

    line((0.9, 0), (5.55, 0), stroke: wire)
    line((0.9, 2.35), (1.7, 2.35), stroke: wire)
    line((4.25, 2.35), (5.55, 2.35), stroke: wire)

    line((0.9, 0), (0.9, 0.58), stroke: wire)
    line((0.9, 1.78), (0.9, 2.35), stroke: wire)
    circle((0.9, 1.18), radius: 0.6, stroke: wire, fill: white)
    content((0.9, 1.44), text(size: 9pt)[$+$])
    content((0.9, 0.92), text(size: 9pt)[$-$])
    content((0.12, 1.18), $v_s$, anchor: "east")

    rect((1.7, 2.08), (4.25, 2.62), stroke: wire, fill: white)
    content((2.975, 2.86), $R$)

    line((5.55, 2.35), (5.55, 1.42), stroke: wire)
    line((5.22, 1.42), (5.88, 1.42), stroke: plate)
    line((5.22, 1.08), (5.88, 1.08), stroke: plate)
    line((5.55, 1.08), (5.55, 0), stroke: wire)
    content((6.08, 1.25), $C$, anchor: "west")

    line(
      (6.85, 0.28),
      (6.85, 2.12),
      stroke: 0.7pt,
      mark: (end: ">", fill: ink, scale: 0.55),
    )
    content((7.05, 1.2), $v_C$, anchor: "west")

    line((0.9, 0), (0.9, -0.18), stroke: wire)
    line((0.58, -0.18), (1.22, -0.18), stroke: wire)
    line((0.72, -0.34), (1.08, -0.34), stroke: wire)
    line((0.82, -0.48), (0.98, -0.48), stroke: wire)

    for p in ((0.9, 2.35), (5.55, 2.35), (5.55, 0), (0.9, 0)) {
      circle(p, radius: 0.045, fill: ink, stroke: none)
    }
  })
}

#let first-order-block() = {
  circuiteria.circuit(
    length: 0.92cm,
    {
      import circuiteria.element: block
      import circuiteria.wire: wire
      block(
        id: "g",
        x: 0,
        y: 0,
        w: 4.4,
        h: 1.9,
        name: "一阶滞后",
        ports: (
          west: ((id: "in",),),
          east: ((id: "out",),),
        ),
      )
      wire(
        "u",
        ((rel: (-1.7, 0), to: "g-port-in"), "g-port-in"),
        directed: true,
        name: "u",
      )
      wire(
        "y",
        ("g-port-out", (rel: (1.7, 0), to: "g-port-out")),
        directed: true,
        name: "y",
      )
    },
  )
}
