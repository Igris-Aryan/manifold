// Manifold — curated equation library.

export const CATEGORIES = ["Geometry", "Waves & fields", "Quantum", "Chaos & dynamics", "Curves", "2D plots"];

export const LIBRARY = [
  // ---- Geometry ----
  { id: "gyroid", name: "Gyroid", cat: "Geometry", mode: "implicit3d",
    expr: "sin(x)*cos(y) + sin(y)*cos(z) + sin(z)*cos(x) = 0", range: 6.283 },
  { id: "sphere", name: "Sphere", cat: "Geometry", mode: "implicit3d",
    expr: "x^2 + y^2 + z^2 = 4", range: 2.4 },
  { id: "cylinder", name: "Cylinder", cat: "Geometry", mode: "implicit3d",
    expr: "x^2 + y^2 = 1", range: 1.7 },
  { id: "torus", name: "Torus", cat: "Geometry", mode: "implicit3d",
    expr: "(x^2 + y^2 + z^2 + 3)^2 = 16*(x^2 + y^2)", range: 4 },
  { id: "saddle", name: "Hyperbolic paraboloid", cat: "Geometry", mode: "surface",
    expr: "z = (x^2 - y^2)/4", range: 4 },
  { id: "monkey", name: "Monkey saddle", cat: "Geometry", mode: "surface",
    expr: "z = x^3 - 3*x*y^2", range: 2 },
  { id: "mobius", name: "Möbius strip", cat: "Geometry", mode: "parametric",
    expr: "cos(u)*(2 + (v - pi)*cos(u/2)/pi), sin(u)*(2 + (v - pi)*cos(u/2)/pi), (v - pi)*sin(u/2)/pi" },
  { id: "klein", name: "Klein bottle", cat: "Geometry", mode: "parametric",
    expr: "(2 + cos(u/2)*sin(v) - sin(u/2)*sin(2*v))*cos(u), (2 + cos(u/2)*sin(v) - sin(u/2)*sin(2*v))*sin(u), sin(u/2)*sin(v) + cos(u/2)*sin(2*v)" },
  { id: "helicoid", name: "Helicoid", cat: "Geometry", mode: "parametric",
    expr: "(u - pi)*cos(v), (u - pi)*sin(v), v/2" },
  { id: "dini", name: "Dini's surface", cat: "Geometry", mode: "parametric",
    expr: "cos(u)*sin(v), sin(u)*sin(v), cos(v) + log(tan(v/2)) + u/5" },

  // ---- Waves & fields ----
  { id: "standing", name: "Standing wave", cat: "Waves & fields", mode: "surface",
    expr: "z = sin(2*x)*cos(3*y)", range: 4 },
  { id: "ripple", name: "Radial ripple", cat: "Waves & fields", mode: "surface",
    expr: "z = sin(3*sqrt(x^2 + y^2))*exp(-(x^2 + y^2)/4)", range: 6 },
  { id: "gauss", name: "Gaussian pulse", cat: "Waves & fields", mode: "surface",
    expr: "z = exp(-(x^2 + y^2)/2)", range: 4 },
  { id: "mexhat", name: "Mexican hat", cat: "Waves & fields", mode: "surface",
    expr: "z = a*exp(-(x^2 + y^2)/2) - b*exp(-(x^2 + y^2)/8)", params: { a: 1, b: 0.4 }, range: 5 },
  { id: "charge", name: "Point-charge potential", cat: "Waves & fields", mode: "surface",
    expr: "z = 1/sqrt(x^2 + y^2 + 0.05)", range: 3 },
  { id: "interf", name: "Two-source interference", cat: "Waves & fields", mode: "surface",
    expr: "z = cos(3*sqrt((x - 3)^2 + y^2)) + cos(3*sqrt((x + 3)^2 + y^2))", range: 6.5 },
  { id: "sinc", name: "Sombrero (sinc)", cat: "Waves & fields", mode: "surface",
    expr: "z = sin(sqrt(x^2 + y^2) + 0.001)/(sqrt(x^2 + y^2) + 0.001)", range: 12 },

  // ---- Quantum ----
  { id: "p2", name: "Hydrogen 2p orbital (isosurface)", cat: "Quantum", mode: "implicit3d",
    expr: "z*exp(-sqrt(x^2 + y^2 + z^2)/a) = 0.22", params: { a: 1.2 }, range: 3.2 },
  { id: "ylm", name: "Spherical harmonic (l=2, m=1)", cat: "Quantum", mode: "parametric",
    expr: "sin(v)^2*cos(v)*cos(u)^2, sin(v)^2*cos(v)*cos(u)*sin(u), sin(v)*cos(v)^2*cos(u)" },

  // ---- Chaos & dynamics ----
  { id: "lorenz", name: "Lorenz attractor", cat: "Chaos & dynamics", mode: "ode",
    expr: "10*(y - x), x*(28 - z) - y, x*y - 8/3*z", range: 8, ode: { dt: 0.005, steps: 7000, init: [1, 1, 1] } },
  { id: "rossler", name: "Rössler attractor", cat: "Chaos & dynamics", mode: "ode",
    expr: "-(y + z), x + 0.2*y, 0.2 + z*(x - 5.7)", range: 8, ode: { dt: 0.03, steps: 7000, init: [1, 1, 1] } },
  { id: "thomas", name: "Thomas attractor", cat: "Chaos & dynamics", mode: "ode",
    expr: "sin(y) - b*x, sin(z) - b*y, sin(x) - b*z", params: { b: 0.208 }, ode: { dt: 0.1, steps: 7000, init: [0.1, 0, 0] } },
  { id: "aizawa", name: "Aizawa attractor", cat: "Chaos & dynamics", mode: "ode",
    expr: "(z - b)*x - d*y, d*x + (z - b)*y, c + a*z - z^3/3 - (x^2 + y^2)*(1 + h*z) + f*z*x^3",
    params: { a: 0.95, b: 0.7, c: 0.6, d: 3.5, h: 0.25, f: 0.1 }, ode: { dt: 0.01, steps: 8000, init: [0.1, 0, 0] } },

  // ---- Curves ----
  { id: "trefoil", name: "Trefoil knot", cat: "Curves", mode: "curve3d",
    expr: "sin(t) + 2*sin(2*t), cos(t) - 2*cos(2*t), -sin(3*t)" },
  { id: "helix", name: "Helix", cat: "Curves", mode: "curve3d",
    expr: "cos(t), sin(t), t/4", t0: 0, t1: 12.566 },
  { id: "viviani", name: "Viviani's curve", cat: "Curves", mode: "curve3d",
    expr: "1 + cos(t), sin(t), 2*sin(t/2)" },

  // ---- 2D plots ----
  { id: "sine", name: "Sine wave", cat: "2D plots", mode: "function2d",
    expr: "y = sin(x)", range: 6.5 },
  { id: "damped", name: "Damped oscillation", cat: "2D plots", mode: "function2d",
    expr: "y = exp(-x/5)*sin(3*x)", range: 10 },
  { id: "heart", name: "Heart curve", cat: "2D plots", mode: "implicit2d",
    expr: "(x^2 + y^2 - 1)^3 = x^2*y^3", range: 2 },
  { id: "lemniscate", name: "Lemniscate", cat: "2D plots", mode: "implicit2d",
    expr: "(x^2 + y^2)^2 = 4*(x^2 - y^2)", range: 2.4 },
  { id: "folium", name: "Folium of Descartes", cat: "2D plots", mode: "implicit2d",
    expr: "x^3 + y^3 = 3*x*y", range: 3 },
];
