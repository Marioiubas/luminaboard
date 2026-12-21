# Living canvas (Phase 23)

Diagrams on the board are no longer pictures: they carry numbers you can change while you teach.

## What is live

| Diagram | Live numbers | Where they come from |
|---|---|---|
| Graph | any single letter in a curve other than `x`, `t`, `e`, `π` (up to 4), e.g. `a`, `b`, `k`, `ω` | declared by the AI (`spec.params`) or detected automatically (default 1, range −5…5) |
| Projectile | `angle` (10–80°), `v0` (1–60 m/s), `height` (horizontal launch), `g` (1–25 m/s²) | filled in on first use (v0 20, g 9.81) |

A projectile with `v0` is drawn **to scale** and labelled with real numbers: range `R`, maximum
height `h_max`, launch height, and the launch speed and angle, using a Greek decimal comma (`R = 40,8 m`).

## Ways to change them

- **Sliders.** Select a live diagram and a small panel appears under it with one slider per number,
  plus a ▶ button that sweeps the first number through its range. Every move is shared with the class.
- **Formula → graph.** Select a formula that starts with `y =` or `f(x) =` and press *Plot this formula*.
  A graph appears beside it and stays **linked**: edit the formula and the graph redraws, keeping the
  values you already set.
- **Voice.** Two new tools, in both the spoken-command path and the realtime (Gemini Live) path:
  - `set_parameter` — “βάλε το a ίσο με 3”, “γωνία 60 μοίρες”, “στη Σελήνη” (g = 1,62).
  - `animate_parameter` — “δείξε τι γίνεται καθώς το a πάει από −2 σε 2”.
  Greek names resolve: γωνία/θ → angle, ταχύτητα → v0, ύψος → height, βαρύτητα → g.
  Each change is one undo step. If no diagram on the slide has that number, nothing changes and
  Lumina is told so.

Lumina's board summary lists each diagram's live numbers (`settable: a=1, v0=20 m/s`), so it knows
what it can move.

## Code map

- `shared/diagram/params.ts` — which numbers are live, defaults, ranges, name aliases, clamping.
- `shared/diagram/expr.ts` — `compileExpression(src, params)` evaluates curves with those values.
- `shared/diagram/layout.ts` — `projectileNumbers` and the to-scale projectile layout.
- `shared/diagram/presets.ts` — `graphFromLatex` turns a board formula into a graph.
- `client/src/utils/livingDiagram.ts` — relayout in place, pick the target diagram, eased sweeps.
- `client/src/components/LiveDiagramControls.tsx` — the slider panel.
- Tests: `tests/phase23.test.ts`; browser check `p23-living` (plot, sliders, linked edit, voice set/sweep).
