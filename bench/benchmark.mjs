// Manifold — mesh build benchmark. Run with: node bench/benchmark.mjs
import { parse, collectVars, compile } from "../js/parser.js";
import * as G from "../js/geometry.js";
import { LIBRARY } from "../js/library.js";

const COORDS = {
  surface: ["x", "y"], implicit3d: ["x", "y", "z"], parametric: ["u", "v"],
  curve3d: ["t"], ode: ["x", "y", "z"], function2d: ["x"], implicit2d: ["x", "y"],
};
const STANDARD_RES = {
  surface: 120, implicit3d: 56, parametric: 104, curve3d: 2600,
  ode: 7000, function2d: 1100, implicit2d: 500,
};

function splitTop(s) {
  const out = []; let depth = 0, cur = "";
  for (const ch of s) {
    if (ch === "(") depth++;
    else if (ch === ")") depth--;
    if (ch === "," && depth === 0) { out.push(cur); cur = ""; } else cur += ch;
  }
  out.push(cur);
  return out.map((x) => x.trim()).filter(Boolean);
}
function topEq(s) {
  let d = 0;
  for (let i = 0; i < s.length; i++) {
    if (s[i] === "(") d++;
    else if (s[i] === ")") d--;
    else if (s[i] === "=" && d === 0) return i;
  }
  return -1;
}
function build(p) {
  const mode = p.mode, coords = COORDS[mode], multi = mode === "parametric" || mode === "curve3d" || mode === "ode";
  const parts = multi ? splitTop(p.expr) : [p.expr];
  const asts = parts.map((part) => {
    let src = part.trim();
    if (!multi) {
      if (mode === "surface") src = src.replace(/^\s*z\s*=/i, "");
      else if (mode === "function2d") src = src.replace(/^\s*y\s*=/i, "");
      else { const eq = topEq(src); if (eq !== -1) src = "(" + src.slice(0, eq) + ") - (" + src.slice(eq + 1) + ")"; }
    }
    return parse(src);
  });
  const cset = new Set(coords), free = [];
  for (const ast of asts) for (const v of collectVars(ast)) if (!cset.has(v) && !free.includes(v)) free.push(v);
  const params = free.map((n) => (p.params && n in p.params ? p.params[n] : 1));
  const fns = asts.map((ast) => compile(ast, coords, free));
  const bind = (f) => (...c) => f(...c, ...params);
  const res = STANDARD_RES[mode], R = p.range != null ? p.range : 5;
  if (mode === "surface") return G.buildSurface(bind(fns[0]), R, res);
  if (mode === "implicit3d") return G.buildImplicit3D(bind(fns[0]), R, res);
  if (mode === "implicit2d") return G.buildImplicit2D(bind(fns[0]), R, res);
  if (mode === "function2d") return G.buildFunction2D(bind(fns[0]), R, res);
  if (mode === "parametric") { const [a, b, c] = fns.map(bind); return G.buildParametric(a, b, c, res); }
  if (mode === "curve3d") { const [a, b, c] = fns.map(bind); return G.buildCurve3D(a, b, c, res, p.t0 ?? 0, p.t1 ?? Math.PI * 2); }
  const [a, b, c] = fns.map(bind);
  return G.buildODE([a, b, c], p.ode.init, p.ode.dt, res);
}

const rows = [];
for (const p of LIBRARY) {
  // one warm-up run, then take the best of 3
  let best = null;
  for (let i = 0; i < 3; i++) {
    const g = build(p);
    if (!best || g.ms < best.ms) best = g;
  }
  rows.push({ name: p.name, mode: p.mode, tris: best.triangles, ms: best.ms });
}
const pad = (s, n) => String(s).padEnd(n);
const padL = (s, n) => String(s).padStart(n);
console.log("| Equation | Mode | Triangles | Build time, standard quality |");
console.log("|---|---|---:|---:|");
for (const r of rows) console.log("| " + pad(r.name, 0) + " | " + r.mode + " | " + r.tris.toLocaleString("en-US") + " | " + r.ms.toFixed(0) + " ms |");
const total = rows.reduce((a, r) => a + r.ms, 0);
console.log("\nTotal for " + rows.length + " presets: " + total.toFixed(0) + " ms, slowest: " + rows.slice().sort((a, b) => b.ms - a.ms)[0].name);
