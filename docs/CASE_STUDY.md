# Manifold — Engineering case study

**Live:** https://manifold-equation-explorer-go73t7.freebuff.site

## The problem

Scientific plotting tools fall into two camps. Simple graphers are friendly but only draw `y = f(x)`.
Research tools are powerful but heavy, licensed and hard to share.
Manifold aims at the gap: a fast browser tool that draws many equation families in 3D, lets the user inspect the result, and costs nothing to share.

## Scope chosen

A one-person, zero-dependency build. Every layer is written from scratch so it can be explained end to end:

| Layer | Choice | Why |
|---|---|---|
| Input | Own parser + compiler to closure | No `eval`, clear errors, fast inner loops |
| Meshing | CPU: grids, marching tetrahedra, marching squares, swept tubes | Readable, testable without a GPU, works in Node for tests |
| Rendering | Raw WebGL 2, no framework | Small bundle, full control of the shader |
| State | Plain object + URL hash | Share links need no server |
| Hosting | Static asset worker | Free, global, no backend to maintain |

## Architecture

```
formula text
   -> parser.js      tokenizer -> recursive-descent AST -> JS closure
   -> geometry.js    positions, normals, scalars, bounds (non-indexed triangles)
   -> renderer.js    interleaved VBO -> WebGL 2 shader (lambert + fill + rim + spec)
                     + 2D overlay canvas for axes and tick labels
                     + offscreen depth pass for the hover probe
app.js                state, sliders, library, share links, PNG / OBJ export
```

## Hard parts and how they were solved

### 1. Implicit 3D surfaces without a lookup table
Marching cubes needs a 256-entry edge table and has ambiguous cases. I used **marching tetrahedra**: split each grid cube into 6 tetrahedra around one diagonal. Each tetrahedron has only four corner values, so the code is a few cases: 1-in / 3-in make one triangle, 2-in makes a quad, 0-in / 4-in skip.
- **Bug I hit:** cells crossed by the surface can still contain tetrahedra completely inside or outside. Those first produced `Infinity` coordinates and the whole mesh was rejected. Fixed by skipping those tets, and splitting the "three inside" case from "one inside".
- **Normals** come from central differences of `F`, not from triangle winding, so shading is smooth and does not depend on face order.
- **Result:** Gyroid (175,308 triangles) in ~0.7 s; sphere in ~0.15 s, including normals.

### 2. 2D implicit curves
Marching squares with the classic edge table; the two ambiguous saddle cases draw both segments.
Each segment becomes a thin ribbon mesh in the `z = 0` plane, so it shares the same WebGL pipeline and stays visible at any zoom.

### 3. Curves and ODE trajectories
A polyline alone is one pixel wide. Each curve becomes a hexagonal **tube**: tangent from neighbours, a stable normal frame, six-sided rings, quads between rings. Dynamical systems use fourth-order Runge–Kutta (RK4) and stop cleanly if the state blows up.

### 4. Reading a point under the cursor on the GPU
The hover probe needs the 3D point behind a screen pixel.
- Direct depth reads from a framebuffer failed on this Chromium (INVALID_OPERATION on `DEPTH_COMPONENT` readback).
- Fix: a second tiny shader renders depth into an RGBA8 colour buffer, packing the depth value into four bytes. JS reads one pixel, decodes the depth, and unprojects it with the inverse of `projection × view`.
- Better precision comes from a tight near/far range around the object, not the full camera frustum.
- **Checked:** hovering the centre of `x² + y² + z² = 4` reads radius 2.05 against a true 2.00 (about 2% error from 8-bit packing).

### 5. Correctness by construction
- Parser: precedence and associativity tests (`2^3^2 = 512`, `-2^2 = -4`), unicode operators, helpful errors.
- Geometry: known-answer tests — sphere radius 2, level-shifted sphere √7, circle radius 2, torus radius 3 / height ±1, helix z = π, Lorenz bounds, NaN clipping.
- 19 tests in total, all runnable in Node in ~0.4 s.

## Measured results

See [BENCHMARKS.md](BENCHMARKS.md). Summary at standard quality:

- Surfaces `z = f(x, y)`: 28,800 triangles, 30–36 ms.
- Implicit 3D: 23k–175k triangles, 90–685 ms.
- ODE attractors: 84,000 triangles, 84–91 ms.
- Curves: 31,188 triangles, 33–43 ms.
- All 31 library presets rebuild in about 2 s.

## Limits and next steps

1. **Adaptive meshing** near sharp features and slivers (better accuracy per triangle).
2. **Higher-precision probe** (float render target where supported).
3. **More math:** inequalities, user-defined functions, complex numbers, derivatives.
4. **Accounts and saved notebooks** — needs a backend; natural next phase.
5. **Visual check on real phones** and a screen-reader walkthrough.

## What this project shows

- Building a complete tool across parser, geometry, GPU rendering, UI and tests.
- Debugging on the GPU with fallbacks when a platform refuses an operation.
- Turning correctness into numbers: tests and benchmarks, not claims.
- Clear writing about limits and trade-offs.
