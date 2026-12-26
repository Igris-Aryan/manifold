# Manifold — resume, LinkedIn and interview notes

Use these as written or trim to fit. Every number here was measured; see `BENCHMARKS.md`.

## Project line

**Manifold — Scientific Equation Explorer** (2026)
Live: https://manifold-equation-explorer-go73t7.freebuff.site
Code: https://github.com/Igris-Aryan/manifold
Solo build · vanilla JavaScript, WebGL 2, zero dependencies · MIT license

## Resume bullets

Pick 3–4 lines that match the role.

- Built **Manifold**, a zero-dependency browser tool that turns equations into interactive 3D geometry, live at https://manifold-equation-explorer-go73t7.freebuff.site. Supports 7 plot types: explicit surfaces, implicit 3D level sets, parametric surfaces, parametric curves, ODE trajectories (RK4), and 2D explicit and implicit curves.
- Wrote a **tokenizer, recursive-descent parser and compiler** (AST to closure) for a math expression language with implicit multiplication, 25 functions and auto-generated parameter sliders; ships with a 31-equation searchable library.
- Implemented **marching tetrahedra** with gradient-based normals for implicit surfaces — a 175,000-triangle Gyroid mesh builds in about 0.7 s; surfaces build in 30–36 ms — and **marching squares** with ribbon meshing for 2D implicit curves.
- Built a **WebGL 2 renderer** from scratch (two-sided lighting, height colour maps, mesh-line shader, axis overlay) and a **GPU hover probe** that reads world coordinates under the cursor by packing depth into RGBA in an offscreen pass.
- Wrote **19 automated tests** with known-answer geometry checks (sphere radius, level-shifted sphere, torus size, Lorenz bounds, parser rules); all pass in about 0.4 s. Benchmark script measures every preset.

### Shorter, two-line version

- Built **Manifold**, a live, zero-dependency WebGL 2 web app that visualises 7 families of equations in 3D (including implicit surfaces via marching tetrahedra and chaotic attractors via RK4), with a custom parser, parameter sliders, hover coordinate probe, PNG/OBJ export and share links.
- Backed by 19 automated tests and a benchmark suite: 31 equations, 175k-triangle implicit mesh in ~0.7 s, verified live in the browser.

## LinkedIn — Projects section

**Manifold — Scientific Equation Explorer**
I built a free browser tool that turns equations into interactive 3D shapes. It handles surfaces, implicit surfaces like the Gyroid, parametric forms, and chaotic systems like the Lorenz attractor. You type a formula, extra letters become sliders, and you can hover to read exact coordinates, export figures, or share a link to the exact view.
Built from scratch with vanilla JavaScript and WebGL 2 — including the math parser, mesh generators, renderer and test suite. No frameworks or libraries.
Try it: https://manifold-equation-explorer-go73t7.freebuff.site
Code: https://github.com/Igris-Aryan/manifold

## LinkedIn post draft

> I kept thinking about how an equation "looks" in 3D. Today I published Manifold: a free browser tool that turns formulas into interactive 3D geometry.
>
> - 7 plot types: surfaces, implicit level sets, parametric surfaces, curves and ODE trajectories
> - a math parser where any extra letter becomes a slider
> - hover to read coordinates, export a PNG or OBJ, or share a link to the exact view
> - 31 built-in equations across geometry, waves, quantum and chaos
>
> It is built from scratch with vanilla JavaScript and WebGL 2 — parser, meshing (marching tetrahedra), renderer and 19 automated tests, with zero dependencies.
>
> Try it here: https://manifold-equation-explorer-go73t7.freebuff.site
> Code: https://github.com/Igris-Aryan/manifold
> Feedback welcome — especially on which equations you would add.

## Portfolio / GitHub description

> Zero-dependency scientific equation explorer. Type an equation; get an interactive 3D surface, curve or attractor. Custom parser and compiler, marching tetrahedra for implicit surfaces, RK4 for dynamical systems, raw WebGL 2 renderer with a packed-depth hover probe, PNG/OBJ export, share links, 19 automated tests and a benchmark script.

## Interview talking points

- **Why write your own parser?** No `eval`, precise error messages with positions, and a compiled closure that runs in tight geometry loops. Precedence was tested (`2^3^2 = 512`, `-2^2 = -4`), implicit multiplication handles `2x` and `3(x+1)`.
- **Why marching tetrahedra instead of marching cubes?** No 256-entry table and no ambiguous cases; each tetrahedron has only four corners. Cost: more triangles, so the grid is kept moderate.
- **Hardest bug?** Tetrahedra inside or outside the surface produced non-finite vertices and made the whole mesh fail. Fixed by skipping those cases and separating the 1-inside and 3-inside branches; then added known-answer tests so it cannot regress.
- **How does the hover probe work?** A second shader packs `gl_FragCoord.z` into RGBA in an offscreen pass with tight near/far planes; JS reads one pixel and unprojects it with the inverse of projection × view. Direct depth readback was blocked on one browser, so the packed approach is portable. Accuracy is about 2% on a sphere of radius 2.
- **Performance?** Surfaces 30–36 ms, Gyroid 175k triangles ~0.7 s, attractors ~90 ms; all measured with `bench/benchmark.mjs`.
- **What would you do next?** Adaptive meshing, higher-precision probe, inequalities and more math, then a backend for saved notebooks. Also honest: the mesh is CPU-side and precision is limited by 8-bit depth packing.

## What not to claim

- Not "all equations in the universe" — it plots the families listed above.
- No accounts, cloud saving or collaboration yet.
- No adaptive meshing; dense implicit meshes can hit the 2.2 M vertex cap.
- Do not quote probe error as "exact"; say about 2%.

## Small steps that multiply the impact

1. Put the live link in your GitHub profile, LinkedIn Featured section and portfolio site.
2. Pin the repository on your GitHub profile: https://github.com/Igris-Aryan/manifold
3. Ask 3–5 people (a teacher, a student, a developer) to try it and note what they ask for. Even one quoted piece of feedback helps in interviews.
4. Post the demo as a short screen recording or GIF and link the site.
5. Add a 5-line "Try this equation" example to the post so readers click something specific, for example `z = sin(3*sqrt(x^2+y^2))*exp(-(x^2+y^2)/4)`.
