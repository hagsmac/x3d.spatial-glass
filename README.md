# Spatial Glass

One page, three acts, every claim recomputed in the page with a control that must fail.

- **Airlock (React + shadcn/ui + Tailwind):** a real React app rendered by react-dom into a small visible DOM. The browser lays it out; a projector lifts each box into 3D glass. New Tailwind utilities: `lift-N` (mm), `glass-N` (frost %), `press-N` (travel mm), `glow-N`, `solid`, `elevate-N`. The keeper reads the panel through a SemanticSensor (traits only) and presses with its own IK finger through the same tactile physics: front-face rule, Schmitt hysteresis, scroll-vs-poke.
- **Mixer (Vue, no DOM):** a custom Vue renderer whose host elements are Spatial Glass nodes; a headless flex engine checked against the browser's CSS engine; patch counts per change.
- **Depth (Material 3):** M3 elevation levels lifted dp x 2 mm with shadows; colour roles from material-color-utilities 0.3.0 seeded by the style accent.
- **Style Loom grammar:** the 12 x3d.style styles (G1-G14 lint and repair, run unchanged from x3d.loom, `src/vendor/xst/SOURCE`) theme all three acts; two glass rules added (S1, S2).

Renderer: a new real-time WebGL2 glass renderer (not Lux: Lux accumulates frames, which suits stills, not interactive UI). Dual-Kawase blur pyramid, analytic rounded-box SDF panels, one text atlas. Not yet ported to x3d.wgpu.

Build: `node build.mjs [--serve PORT]` -> `dist/glass.html`. Libraries load at runtime from cdnjs/jsdelivr/cdn.tailwindcss.com (React 18.3.1, Vue 3.4.21, Tailwind 3.4.16, material-color-utilities 0.3.0).

## x3d.wgpu engine (Engine: x3d.wgpu)

The glass pass is ported to WGSL in x3d.wgpu (branch `pm-gpu`, `crates/x3d-render/src/glass.rs`, `shaders/glass.wgsl`): backdrop copy, five-level dual-Kawase pyramid, instanced SDF panels and atlas text, depth-tested against the scene inside the MSAA target, before bloom and tone mapping. The environment goes over as X3D (one Transform and PhysicalMaterial per mesh, moved every frame through `set_trs` and `set_materials`; a dormant interpolator ROUTE to each is what lets live edits reach them).

Witnesses:
- Native, exact: `cargo test -p x3d-render --test glass`. A solid panel against an exact rounded box: 0 of 6,992 pixels differ (control, the shape shifted 20 mm: 266). With MSAA x4 and a box in front: 0 of 4,720 (control, ignoring the box: 1,956).
- In the page, logged and not judged (the user's call, 2026-12-03): WebGL2 against x3d.wgpu on the act's real panels over black. First run 46.9/255 mean difference: x3d.wgpu's HDR buffer holds display-encoded values and the port wrote linear ones; fixed. After the fix: 6.8/255 mean, 6.5 % of lit pixels over 32, at 1398x429 px (the 3 mm-shifted control: 10.8, 11.5 %). Known sources of the residual: MSAA x4 there and none here; blur of display values there and linear values here; text mips made by a 2D canvas there and by GL here. Each run is logged to the console and `window.__crossEngineLog`.
- The same fix found a WebGL2 slip: the text atlas (sRGB canvas colours) was treated as linear, so text drew too light. Fixed.

Not done: phones and Safari, portrait aspect (x3d.wgpu treats fieldOfView as horizontal on tall screens, the WebGL renderer as vertical), the Material and Vue acts were not compared at a large size.
