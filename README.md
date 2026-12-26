# Manifold — Scientific equation explorer

**Live demo:** https://manifold-equation-explorer-go73t7.freebuff.site
Zero dependencies · WebGL 2 + vanilla JavaScript · MIT licensed · 19 automated tests

![Manifold plotting the Gyroid surface](https://manifold-equation-explorer-go73t7.freebuff.site/docs/hero.jpg)

Manifold turns equations into interactive 3D geometry for researchers, teachers and students.
Type a formula, pick a plot type, and rotate the result in the browser. Any extra letter in the formula becomes a slider.

## What it does

- **Seven plot types**
  - Surface: `z = f(x, y)`
  - Implicit 3D surface: `F(x, y, z) = 0` (marching tetrahedra, gradient normals)
  - Implicit level surfaces, `F = c`, with a live level slider
  - Parametric surface: `x(u,v), y(u,v), z(u,v)`
  - Parametric curve: `x(t), y(t), z(t)`
  - Dynamical systems: `dx/dt, dy/dt, dz/dt` solved with RK4; step size, step count and start point are editable
  - 2D curve `y = f(x)` and 2D implicit curve `F(x, y) = 0`
- **Expression language:** implicit multiplication (`2x`), constants, 25 functions, clear error messages.
- **Inspection tools:** hover probe shows world coordinates under the cursor; axes with tick labels; height colour maps; mesh lines; camera pan, zoom and keyboard control.
- **Library:** 31 equations across Geometry, Waves & fields, Quantum, Chaos & dynamics, Curves and 2D plots.
- **Share and export:** share link restores the full state; PNG figure export with caption; OBJ mesh export.

## Results

- 19 / 19 automated tests pass (`npm test`, ~0.4 s): parser rules and errors plus known-answer geometry checks (sphere radius, level-shifted sphere, circle radius, torus size, helix height, Lorenz bounds, clipped NaN regions, collapsing curves).
- 31 / 31 library equations build without errors in a real browser.
- Standard-quality build times: `z = f(x, y)` surfaces 30–36 ms; implicit 3D shapes 90–685 ms (Gyroid, 175,308 triangles, slowest); ODE attractors ~85–91 ms (84,000 triangles); all 31 presets together about 2 s.
- Full numbers: [docs/BENCHMARKS.md](docs/BENCHMARKS.md).

## Engineering notes

- Deep dive: [docs/CASE_STUDY.md](docs/CASE_STUDY.md)
- Resume, LinkedIn and interview notes: [docs/RESUME.md](docs/RESUME.md)

## Run locally

```bash
npm start          # python3 -m http.server 3000
```

Open `http://localhost:3000` in a browser with WebGL 2.

## Test and benchmark

```bash
npm test                    # node --test tests/*.test.mjs
node bench/benchmark.mjs    # rebuilds every preset and prints a table
```

## Project layout

```
index.html            page shell
styles.css            UI styles
js/parser.js          tokenizer, recursive-descent parser, compiler (AST -> closure)
js/geometry.js        mesh builders: surfaces, implicit 3D, implicit 2D, parametric, curves, RK4
js/renderer.js        WebGL 2 renderer, camera, axes overlay, packed-depth hover probe
js/colormaps.js       colour maps and LUTs
js/library.js         31 curated equations
js/app.js             state, UI wiring, share links, exports
tests/                node:test suite (19 tests)
bench/                mesh build benchmark
docs/                 case study, benchmark record, resume notes
docs/hero.jpg         hero figure (served by the live site, linked above)
worker.js             static asset worker for the published site
freebuff-site.json    hosting manifest
```

## Supported syntax

- Operators: `+ - * / ^ %`, parentheses, implicit multiplication (`2x`, `3(x+1)`)
- Constants: `pi`, `tau`, `e`, `phi`
- Functions: `sin cos tan asin acos atan atan2 sinh cosh tanh exp ln log sqrt cbrt abs sign floor ceil round min max pow hypot mod clamp step`
- `ln` is natural log, `log` is base 10.
- Implicit equations: write both sides with `=`, for example `x^2 + y^2 = 4`.

## Known limits

- Meshing runs on the CPU with uniform grids. No adaptive refinement yet; very dense meshes are capped at 2.2 M vertices.
- Hover probe precision is about 2% because depth is packed into 8-bit RGBA.
- No accounts, cloud sync or collaboration yet.
- Math coverage: no inequalities or solids, no complex numbers, no derivatives or integrals, no user-defined functions.
- Mobile layout is implemented but not yet checked visually on real phones.

## License

MIT — see `LICENSE`.
