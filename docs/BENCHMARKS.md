# Manifold — benchmark record

Measured with `node bench/benchmark.mjs` in the development container (Node.js, single core).
Each preset is built once as a warm-up, then the best of three runs is recorded.
Browser timings in the live app are similar, with small variation by machine and quality setting.

**Standard quality settings:** surface grid 120 × 120; implicit 3D grid 56³; parametric 104 × 104; curves 2,600 samples; ODE 7,000 RK4 steps; 2D function 1,100 samples; 2D implicit 500².

| Equation | Mode | Triangles | Build time, standard quality |
|---|---|---:|---:|
| Gyroid | implicit3d | 175,308 | 685 ms |
| Sphere | implicit3d | 61,248 | 145 ms |
| Cylinder | implicit3d | 50,624 | 132 ms |
| Torus | implicit3d | 33,456 | 90 ms |
| Hydrogen 2p orbital (isosurface) | implicit3d | 23,624 | 96 ms |
| Hyperbolic paraboloid | surface | 28,800 | 35 ms |
| Monkey saddle | surface | 28,800 | 30 ms |
| Standing wave | surface | 28,800 | 30 ms |
| Radial ripple | surface | 28,800 | 36 ms |
| Gaussian pulse | surface | 28,800 | 31 ms |
| Mexican hat | surface | 28,800 | 29 ms |
| Point-charge potential | surface | 28,800 | 30 ms |
| Two-source interference | surface | 28,800 | 35 ms |
| Sombrero (sinc) | surface | 28,800 | 30 ms |
| Möbius strip | parametric | 21,632 | 26 ms |
| Klein bottle | parametric | 21,632 | 26 ms |
| Helicoid | parametric | 21,632 | 25 ms |
| Dini's surface | parametric | 10,400 | 12 ms |
| Spherical harmonic (l=2, m=1) | parametric | 21,632 | 26 ms |
| Lorenz attractor | ode | 84,000 | 91 ms |
| Rössler attractor | ode | 84,000 | 91 ms |
| Thomas attractor | ode | 84,000 | 87 ms |
| Aizawa attractor | ode | 84,000 | 84 ms |
| Trefoil knot | curve3d | 31,188 | 33 ms |
| Helix | curve3d | 31,188 | 43 ms |
| Viviani's curve | curve3d | 31,188 | 40 ms |
| Sine wave | function2d | 2,200 | 2 ms |
| Damped oscillation | function2d | 2,200 | 3 ms |
| Heart curve | implicit2d | 2,364 | 7 ms |
| Lemniscate | implicit2d | 2,840 | 9 ms |
| Folium of Descartes | implicit2d | 2,734 | 7 ms |

**Totals:** 31 presets rebuilt in 2,047 ms. Slowest: Gyroid (685 ms). Fastest: 2D curves (2–9 ms).

## Other measured facts

- Automated test suite: 19 tests, 19 pass, about 0.43 s (`npm test`).
- Implicit surface accuracy: marching-tetrahedra points stay within 0.05 of the true radius for a radius-2 sphere at the standard grid (see `tests/manifold.test.mjs`).
- Hover probe accuracy: sphere centre reads radius 2.05 against a true 2.00 (about 2% error; depth is packed into 8-bit RGBA).
- Mesh cap: 2,200,000 vertices (non-indexed triangles) per build; when reached, the app notes it in the stats line.
