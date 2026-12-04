# Spatial Glass

One page, three acts, every claim recomputed in the page with a control that must fail.

- **Airlock (React + shadcn/ui + Tailwind):** a real React app rendered by react-dom into a small visible DOM. The browser lays it out; a projector lifts each box into 3D glass. New Tailwind utilities: `lift-N` (mm), `glass-N` (frost %), `press-N` (travel mm), `glow-N`, `solid`, `elevate-N`. The keeper reads the panel through a SemanticSensor (traits only) and presses with its own IK finger through the same tactile physics: front-face rule, Schmitt hysteresis, scroll-vs-poke.
- **Mixer (Vue, no DOM):** a custom Vue renderer whose host elements are Spatial Glass nodes; a headless flex engine checked against the browser's CSS engine; patch counts per change.
- **Depth (Material 3):** M3 elevation levels lifted dp x 2 mm with shadows; colour roles from material-color-utilities 0.3.0 seeded by the style accent.
- **Style Loom grammar:** the 12 x3d.style styles (G1-G14 lint and repair, run unchanged from x3d.loom, `src/vendor/xst/SOURCE`) theme all three acts; two glass rules added (S1, S2).

Renderer: a new real-time WebGL2 glass renderer (not Lux: Lux accumulates frames, which suits stills, not interactive UI). Dual-Kawase blur pyramid, analytic rounded-box SDF panels, one text atlas. Not yet ported to x3d.wgpu.

Build: `node build.mjs [--serve PORT]` -> `dist/glass.html`. Libraries load at runtime from cdnjs/jsdelivr/cdn.tailwindcss.com (React 18.3.1, Vue 3.4.21, Tailwind 3.4.16, material-color-utilities 0.3.0).
