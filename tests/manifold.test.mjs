// Manifold — core tests. Run with: npm test
import test from "node:test";
import assert from "node:assert/strict";
import { parse, collectVars, compile } from "../js/parser.js";
import * as G from "../js/geometry.js";

// Evaluate an expression; unknown variables take the value from env or 1.
function val(src, env = {}) {
  const ast = parse(src);
  const vars = [...collectVars(ast)];
  const fn = compile(ast, [], vars);
  return fn(...vars.map((v) => (v in env ? env[v] : 1)));
}
const near = (a, b, eps = 1e-9) => assert.ok(Math.abs(a - b) <= eps, `${a} is not close to ${b}`);

// ---------------- parser ----------------
test("parser: precedence and associativity", () => {
  near(val("2 + 3 * 4"), 14);
  near(val("(2 + 3) * 4"), 20);
  near(val("2^3^2"), 512);
  near(val("-2^2"), -4);
  near(val("(-2)^2"), 4);
  near(val("2^-2"), 0.25);
  near(val("10 % 3"), 1);
  near(val("8 / 4 / 2"), 1);
});

test("parser: implicit multiplication", () => {
  near(val("2x", { x: 3 }), 6);
  near(val("3(x + 1)", { x: 1 }), 6);
  near(val("2pi"), 2 * Math.PI);
  near(val("x y", { x: 2, y: 5 }), 10);
});

test("parser: functions and constants", () => {
  near(val("sin(pi/2)"), 1);
  near(val("cos(0)"), 1);
  near(val("ln(e)"), 1, 1e-12);
  near(val("log(1000)"), 3, 1e-12);
  near(val("sqrt(9) + cbrt(27)"), 6);
  near(val("hypot(3, 4)"), 5);
  near(val("min(4, 2, 9)"), 2);
  near(val("max(4, 2, 9)"), 9);
  near(val("pow(2, 10)"), 1024);
  near(val("clamp(9, 0, 5)"), 5);
  near(val("mod(-1, 5)"), 4);
  near(val("step(2, 3)"), 1);
  near(val("step(2, 1)"), 0);
  near(val("tau"), 2 * Math.PI);
  near(val("phi^2 - phi - 1"), 0, 1e-12);
});

test("parser: unicode operators", () => {
  near(val("2·π"), 2 * Math.PI);
  near(val("5 − 2"), 3);
  near(val("10 ÷ 2"), 5);
});

test("parser: malformed input gives a clear error", () => {
  assert.throws(() => parse(""), /empty/);
  assert.throws(() => parse("sin(x"), /Expected/);
  assert.throws(() => parse("2 +"), /end/);
  assert.throws(() => parse("2 + * 3"), /Unexpected/);
  assert.throws(() => parse("x @ y"), /Unexpected character/);
  assert.throws(() => parse("sin(x, y)"), /1 argument/);
  assert.throws(() => parse("clamp(x)"), /3 arguments/);
  assert.throws(() => parse("sin x"), /parentheses/);
});

test("parser: variable detection", () => {
  const vars = collectVars(parse("a*sin(x) + b*y - a"));
  assert.deepEqual([...vars].sort(), ["a", "b", "x", "y"]);
});

// ---------------- geometry ----------------
test("surface: z = x^2 + y^2 on [-1, 1]", () => {
  const g = G.buildSurface((x, y) => x * x + y * y, 1, 16);
  assert.equal(g.triangles, 2 * 16 * 16);
  near(g.bounds.min[2], 0, 1e-9);
  near(g.bounds.max[2], 2, 1e-9);
  near(g.bounds.max[0], 1, 1e-9);
  near(g.scalarMax, 2, 1e-9);
});

test("surface: NaN regions are clipped, not drawn", () => {
  const g = G.buildSurface((x, y) => Math.sqrt(1 - x * x - y * y), 2, 30);
  assert.ok(g.triangles > 100);
  near(g.bounds.max[2], 1, 1e-9);
  assert.ok(g.bounds.min[2] >= 0, "min z " + g.bounds.min[2]);
  for (let i = 0; i < g.positions.length; i += 3)
    assert.ok(Number.isFinite(g.positions[i] + g.positions[i + 1] + g.positions[i + 2]));
});

test("implicit 3D: sphere x^2 + y^2 + z^2 = 4 has radius 2", () => {
  const g = G.buildImplicit3D((x, y, z) => x * x + y * y + z * z - 4, 2.4, 24);
  assert.ok(g.triangles > 500, "triangles: " + g.triangles);
  const P = g.positions;
  let worst = 0;
  for (let i = 0; i < P.length; i += 3)
    worst = Math.max(worst, Math.abs(Math.hypot(P[i], P[i + 1], P[i + 2]) - 2));
  assert.ok(worst < 0.05, "max radius error " + worst);
  for (let a = 0; a < 3; a++) {
    near(g.bounds.min[a], -2, 0.05);
    near(g.bounds.max[a], 2, 0.05);
  }
});

test("implicit 3D: level shift draws a larger sphere", () => {
  // F = r^2 - 4; with level c = 3 the plotted surface is F - 3 = 0  ->  radius sqrt(7)
  const g = G.buildImplicit3D((x, y, z) => x * x + y * y + z * z - 4 - 3, 3.2, 24);
  const P = g.positions;
  let worst = 0;
  for (let i = 0; i < P.length; i += 3)
    worst = Math.max(worst, Math.abs(Math.hypot(P[i], P[i + 1], P[i + 2]) - Math.sqrt(7)));
  assert.ok(worst < 0.06, "max radius error " + worst);
});

test("implicit 2D: circle x^2 + y^2 = 4 has radius 2", () => {
  const g = G.buildImplicit2D((x, y) => x * x + y * y - 4, 3, 180);
  assert.ok(g.triangles > 200, "triangles: " + g.triangles);
  const P = g.positions;
  let worst = 0;
  for (let i = 0; i < P.length; i += 3)
    worst = Math.max(worst, Math.abs(Math.hypot(P[i], P[i + 1]) - 2));
  assert.ok(worst < 0.03, "max radius error " + worst);
});

test("implicit 2D: empty equation throws", () => {
  assert.throws(() => G.buildImplicit2D(() => 1, 2, 40), /No surface/);
});

test("2D function: y = sin(x) stays within [-1, 1]", () => {
  const g = G.buildFunction2D((x) => Math.sin(x), 2, 400);
  assert.ok(g.triangles > 100);
  // the stroke has a small half-width, so allow 0.03
  near(g.bounds.max[1], 1, 0.03);
  near(g.bounds.min[1], -1, 0.03);
});

test("parametric: ring torus has radius 3 and half-height 1", () => {
  const R = 2, r = 1;
  const g = G.buildParametric(
    (u, v) => (R + r * Math.cos(v)) * Math.cos(u),
    (u, v) => (R + r * Math.cos(v)) * Math.sin(u),
    (u, v) => r * Math.sin(v), 64);
  assert.ok(g.triangles > 2000);
  near(g.bounds.max[0], R + r, 0.02);
  near(g.bounds.min[0], -(R + r), 0.02);
  near(g.bounds.max[2], r, 0.02);
  near(g.bounds.min[2], -r, 0.02);
});

test("curve: helix turns over z in [0, pi]", () => {
  const g = G.buildCurve3D(Math.cos, Math.sin, (t) => t / 4, 800, 0, 4 * Math.PI);
  assert.ok(g.triangles > 1000);
  // the tube has a small radius, so allow 0.05 at the ends
  near(g.bounds.max[2], Math.PI, 0.05);
  near(g.bounds.max[0], 1, 0.05);
});

test("curve: a constant curve is rejected", () => {
  assert.throws(() => G.buildCurve3D(() => 0, () => 0, () => 0, 100, 0, 6.28), /collapsed/);
});

test("ODE: Lorenz stays bounded and produces a long trajectory", () => {
  const g = G.buildODE(
    [(x, y) => 10 * (y - x), (x, y, z) => x * (28 - z) - y, (x, y, z) => x * y - (8 / 3) * z],
    [1, 1, 1], 0.005, 3000);
  assert.ok(g.triangles > 5000);
  assert.ok(g.bounds.max[2] < 60 && g.bounds.min[2] > -10, "z bounds " + g.bounds.min[2] + ".." + g.bounds.max[2]);
  assert.ok(g.bounds.max[0] < 25 && g.bounds.min[0] > -25, "x bounds " + g.bounds.min[0] + ".." + g.bounds.max[0]);
});

test("ODE: an explosive system stops without hanging", () => {
  const g = G.buildODE([(x) => x * x, (x) => x, (x) => x], [1, 1, 1], 0.5, 1000);
  assert.ok(g.triangles > 0);
});

test("niceStep picks 1, 2 or 5 times a power of ten", () => {
  near(G.niceStep(1), 1);
  near(G.niceStep(1.7), 2);
  near(G.niceStep(4), 5);
  near(G.niceStep(8), 10);
  near(G.niceStep(0.03), 0.02);
});
