// Manifold — application state and UI wiring.

import { parse, collectVars, compile } from "./parser.js";
import * as G from "./geometry.js";
import { Renderer } from "./renderer.js";
import { COLORMAPS, getLUT, cssGradient } from "./colormaps.js";
import { LIBRARY, CATEGORIES } from "./library.js";

const TAU = Math.PI * 2;
const $ = (id) => document.getElementById(id);

const MODES = {
  surface: { label: "Surface — z = f(x, y)", coords: ["x", "y"], multi: false, range: true,
    hint: "Variables: x, y. Write z = … or just the expression. Parameters you add (like a) get sliders.",
    example: "z = sin(x)*cos(y)", defRange: 5 },
  implicit3d: { label: "Implicit surface — F(x, y, z) = 0", coords: ["x", "y", "z"], multi: false, range: true,
    hint: "Variables: x, y, z. Write the equation as F = 0, for example x^2 + y^2 + z^2 = 4.",
    example: "x^2 + y^2 + z^2 = 4", defRange: 3 },
  parametric: { label: "Parametric surface — (u, v)", coords: ["u", "v"], multi: true, range: false,
    hint: "Three parts, commas between: x(u,v), y(u,v), z(u,v). Both u and v run from 0 to 2π.",
    example: "cos(u)*(2 + cos(v)), sin(u)*(2 + cos(v)), sin(v)", defRange: 5 },
  curve3d: { label: "Parametric curve — (t)", coords: ["t"], multi: true, range: false,
    hint: "Three parts, commas between: x(t), y(t), z(t). t runs from 0 to 2π.",
    example: "cos(t), sin(t), t/4", defRange: 5 },
  ode: { label: "Dynamical system — dx/dt, dy/dt, dz/dt", coords: ["x", "y", "z"], multi: true, range: false,
    hint: "Three rates, commas between. The trajectory starts at (1, 1, 1) and is solved with RK4.",
    example: "10*(y - x), x*(28 - z) - y, x*y - 8/3*z", defRange: 5 },
  function2d: { label: "2D curve — y = f(x)", coords: ["x"], multi: false, range: true,
    hint: "Variable: x. Write y = … or just the expression.",
    example: "y = sin(x)", defRange: 5 },
  implicit2d: { label: "2D implicit curve — F(x, y) = 0", coords: ["x", "y"], multi: false, range: true,
    hint: "Variables: x, y. Write the equation as F = 0, for example x^2 + y^2 = 4.",
    example: "x^2 + y^2 = 4", defRange: 3 },
};

const QUALITY = {
  surface: { draft: 80, standard: 120, high: 180 },
  implicit3d: { draft: 42, standard: 56, high: 72 },
  parametric: { draft: 72, standard: 104, high: 144 },
  curve3d: { draft: 1400, standard: 2600, high: 4200 },
  ode: { draft: 4000, standard: 7000, high: 10000 },
  function2d: { draft: 600, standard: 1100, high: 1800 },
  implicit2d: { draft: 300, standard: 500, high: 760 },
};

const state = {
  mode: "surface", params: {}, range: 5, level: 0, quality: "standard",
  colormap: "viridis", wire: false, axes: true, presetId: null,
};
const odeSpec = { dt: 0.005, steps: 7000, init: [1, 1, 1] };
const tSpec = { t0: 0, t1: TAU };

let renderer, lastGeometry = null, paramsKey = "", libraryFilter = { cat: "All", q: "" };
let busyTimer = 0, pending = 0;

// ---------- helpers ----------
function splitTop(s) {
  const out = []; let depth = 0, cur = "";
  for (const ch of s) {
    if (ch === "(") depth++;
    else if (ch === ")") depth--;
    if (ch === "," && depth === 0) { out.push(cur); cur = ""; } else cur += ch;
  }
  out.push(cur);
  return out.map((x) => x.trim()).filter((x) => x.length);
}
function topLevelEq(s) {
  let depth = 0;
  for (let i = 0; i < s.length; i++) {
    const ch = s[i];
    if (ch === "(") depth++;
    else if (ch === ")") depth--;
    else if (ch === "=" && depth === 0) return i;
  }
  return -1;
}
function fmtNum(v) {
  if (!isFinite(v)) return "∞";
  const a = Math.abs(v);
  if (a !== 0 && (a >= 10000 || a < 0.001)) return v.toExponential(2);
  return String(Number(v.toPrecision(3)));
}
function showError(msg) {
  const el = $("error");
  el.textContent = msg;
  el.hidden = false;
}
function clearError() { $("error").hidden = true; }
function download(name, blob) {
  const a = document.createElement("a");
  a.href = URL.createObjectURL(blob);
  a.download = name;
  document.body.appendChild(a);
  a.click();
  a.remove();
  setTimeout(() => URL.revokeObjectURL(a.href), 5000);
}
function presetName() {
  const p = LIBRARY.find((x) => x.id === state.presetId);
  return p && p.expr === $("expr").value.trim() ? p : null;
}
function fileBase() {
  const p = presetName();
  return "manifold-" + (p ? p.id : state.mode);
}

// ---------- rebuild ----------
function schedule(ms = 120) {
  if (pending) clearTimeout(pending);
  pending = setTimeout(() => { pending = 0; requestRebuild(); }, ms);
}
function requestRebuild() {
  const busy = $("busy");
  busy.hidden = false;
  requestAnimationFrame(() => requestAnimationFrame(() => {
    try { rebuild(); }
    catch (e) { showError(e && e.message ? e.message : String(e)); }
    finally { busy.hidden = true; }
  }));
}

function rebuild() {
  clearError();
  const mode = state.mode, meta = MODES[mode];
  const text = $("expr").value.trim();
  if (!text) throw new Error("Type an equation first.");
  const parts = meta.multi ? splitTop(text) : [text];
  if (meta.multi && parts.length !== 3)
    throw new Error("Enter three expressions separated by commas: x, y, z.");
  const asts = parts.map((part) => {
    let src = part.trim();
    if (!meta.multi) {
      if (mode === "surface") src = src.replace(/^\s*z\s*=/i, "");
      else if (mode === "function2d") src = src.replace(/^\s*y\s*=/i, "");
      else {
        const eq = topLevelEq(src);
        if (eq !== -1) src = "(" + src.slice(0, eq) + ") - (" + src.slice(eq + 1) + ")";
        src = "(" + src + ") - (" + state.level + ")";
      }
    } else if (topLevelEq(src) !== -1) {
      throw new Error("Write expressions only, without “=”.");
    }
    return parse(src);
  });

  const coords = new Set(meta.coords);
  const free = [];
  for (const ast of asts) for (const v of collectVars(ast)) if (!coords.has(v) && !free.includes(v)) free.push(v);
  for (const name of free) if (typeof state.params[name] !== "number" || !isFinite(state.params[name])) state.params[name] = 1;
  for (const k of Object.keys(state.params)) if (!free.includes(k)) delete state.params[k];
  renderParams(free);

  const fns = asts.map((ast) => compile(ast, meta.coords, free));
  const pv = free.map((n) => state.params[n]);
  const bind = (f) => (...c) => f(...c, ...pv);
  const f1 = bind(fns[0]);
  const res = QUALITY[mode][state.quality];
  let geom;
  if (mode === "surface") geom = G.buildSurface(f1, state.range, res);
  else if (mode === "implicit3d") geom = G.buildImplicit3D(f1, state.range, res);
  else if (mode === "implicit2d") geom = G.buildImplicit2D(f1, state.range, res);
  else if (mode === "function2d") geom = G.buildFunction2D(f1, state.range, res);
  else if (mode === "parametric") { const [fx, fy, fz] = fns.map(bind); geom = G.buildParametric(fx, fy, fz, res); }
  else if (mode === "curve3d") { const [fx, fy, fz] = fns.map(bind); geom = G.buildCurve3D(fx, fy, fz, res, tSpec.t0, tSpec.t1); }
  else if (mode === "ode") { const [fx, fy, fz] = fns.map(bind); geom = G.buildODE([fx, fy, fz], odeSpec.init, odeSpec.dt, res); }

  lastGeometry = geom;
  renderer.setGeometry(geom);
  updateInfo(text, free);
  updateLegend(geom);
  updateStats(geom);
}

// ---------- panels ----------
function updateInfo(text, free) {
  const p = presetName();
  $("info-name").textContent = p ? p.name : "Custom equation";
  let line = text.replace(/\s+/g, " ");
  if (free.length) line += "   ·   " + free.map((n) => n + " = " + fmtNum(state.params[n])).join(", ");
  if (state.mode === "implicit3d" || state.mode === "implicit2d") line += "   ·   level c = " + fmtNum(state.level);
  $("info-formula").textContent = line;
}
function updateStats(geom) {
  const parts = [
    geom.triangles.toLocaleString("en-US") + " triangles",
    "built in " + Math.round(geom.ms) + " ms",
    MODES[state.mode].label.split(" — ")[0],
  ];
  if (geom.capped) parts.push("mesh capped at current quality");
  $("stats").textContent = parts.join("  ·  ");
}
function updateLegend(geom) {
  $("legend-title").textContent = "Colour = " + geom.scalarLabel;
  $("legend-bar").style.background = cssGradient(state.colormap);
  $("legend-max").textContent = fmtNum(geom.scalarMax);
  $("legend-min").textContent = fmtNum(geom.scalarMin);
}
function renderParams(free) {
  const key = free.join(",");
  $("sec-params").hidden = free.length === 0;
  if (key === paramsKey) return;
  paramsKey = key;
  const box = $("params");
  box.innerHTML = "";
  for (const name of free) {
    const row = document.createElement("div");
    row.className = "param-row";
    const label = document.createElement("span");
    label.className = "param-name";
    label.textContent = name;
    const slider = document.createElement("input");
    slider.type = "range"; slider.min = "-10"; slider.max = "10"; slider.step = "0.05";
    slider.value = String(state.params[name]);
    slider.setAttribute("aria-label", "Parameter " + name);
    const num = document.createElement("input");
    num.type = "number"; num.step = "0.1"; num.value = String(state.params[name]);
    num.setAttribute("aria-label", "Value of " + name);
    slider.addEventListener("input", () => {
      state.params[name] = parseFloat(slider.value);
      num.value = slider.value;
      schedule(70);
    });
    num.addEventListener("input", () => {
      const v = parseFloat(num.value);
      if (!isFinite(v)) return;
      state.params[name] = v;
      slider.value = String(v);
      schedule(90);
    });
    row.append(label, slider, num);
    box.appendChild(row);
  }
}

// ---------- UI sync ----------
function syncModeUI() {
  const meta = MODES[state.mode];
  $("hint").textContent = meta.hint;
  $("expr").placeholder = meta.example;
  $("sec-domain").hidden = !meta.range;
  $("sec-level").hidden = !(state.mode === "implicit3d" || state.mode === "implicit2d");
  $("sec-ode").hidden = state.mode !== "ode";
}
function syncUI() {
  $("mode").value = state.mode;
  $("range").value = String(state.range);
  $("range-val").textContent = "±" + fmtNum(state.range);
  $("level").value = String(state.level);
  $("level-val").textContent = "c = " + fmtNum(state.level);
  $("ode-dt").value = odeSpec.dt;
  $("ode-steps").value = odeSpec.steps;
  $("ode-x").value = odeSpec.init[0];
  $("ode-y").value = odeSpec.init[1];
  $("ode-z").value = odeSpec.init[2];
  $("colormap").value = state.colormap;
  $("quality").value = state.quality;
  $("wire").checked = state.wire;
  $("axes").checked = state.axes;
  syncModeUI();
  highlightPreset();
}
function setExpr(text) { $("expr").value = text; }

function highlightPreset() {
  for (const el of $("lib").querySelectorAll(".lib-item"))
    el.classList.toggle("active", el.dataset.id === state.presetId);
}

// ---------- presets ----------
function loadPreset(p) {
  state.presetId = p.id;
  state.mode = p.mode;
  state.params = { ...(p.params || {}) };
  state.level = 0;
  state.range = p.range != null ? p.range : (MODES[p.mode].defRange || 5);
  if (p.colormap) state.colormap = p.colormap;
  if (p.ode) { odeSpec.dt = p.ode.dt; odeSpec.steps = p.ode.steps; odeSpec.init = p.ode.init.slice(); }
  else { odeSpec.dt = 0.005; odeSpec.steps = 7000; odeSpec.init = [1, 1, 1]; }
  tSpec.t0 = p.t0 != null ? p.t0 : 0;
  tSpec.t1 = p.t1 != null ? p.t1 : TAU;
  paramsKey = "";
  setExpr(p.expr);
  syncUI();
  renderer.setColormap(getLUT(state.colormap));
  requestRebuild();
}

// ---------- library ----------
function renderLibrary() {
  const box = $("lib");
  box.innerHTML = "";
  const q = libraryFilter.q.toLowerCase();
  const items = LIBRARY.filter((p) =>
    (libraryFilter.cat === "All" || p.cat === libraryFilter.cat) &&
    (!q || p.name.toLowerCase().includes(q) || p.expr.toLowerCase().includes(q) || p.cat.toLowerCase().includes(q)));
  if (!items.length) {
    const empty = document.createElement("div");
    empty.className = "lib-empty";
    empty.textContent = "No equations match this search.";
    box.appendChild(empty);
    return;
  }
  for (const p of items) {
    const b = document.createElement("button");
    b.type = "button";
    b.className = "lib-item";
    b.dataset.id = p.id;
    const n = document.createElement("div");
    n.className = "lib-name";
    n.textContent = p.name;
    const e = document.createElement("div");
    e.className = "lib-eq";
    e.textContent = p.expr;
    b.append(n, e);
    b.addEventListener("click", () => loadPreset(p));
    box.appendChild(b);
  }
  highlightPreset();
}
function renderChips() {
  const box = $("cats");
  box.innerHTML = "";
  for (const c of ["All", ...CATEGORIES]) {
    const b = document.createElement("button");
    b.type = "button";
    b.className = "chip" + (c === libraryFilter.cat ? " active" : "");
    b.textContent = c;
    b.addEventListener("click", () => {
      libraryFilter.cat = c;
      renderChips();
      renderLibrary();
    });
    box.appendChild(b);
  }
}

// ---------- share ----------
function encodeState() {
  const payload = {
    v: 1, m: state.mode, e: $("expr").value, p: state.params, r: state.range, l: state.level,
    q: state.quality, c: state.colormap, w: state.wire, a: state.axes,
    o: [odeSpec.dt, odeSpec.steps, odeSpec.init], t: [tSpec.t0, tSpec.t1],
  };
  return btoa(unescape(encodeURIComponent(JSON.stringify(payload)))).replace(/\+/g, "-").replace(/\//g, "_").replace(/=+$/, "");
}
function decodeState(str) {
  try {
    const s = atob(str.replace(/-/g, "+").replace(/_/g, "/"));
    const d = JSON.parse(decodeURIComponent(escape(s)));
    if (!d || d.v !== 1 || !MODES[d.m] || typeof d.e !== "string") return false;
    state.mode = d.m;
    state.params = d.p && typeof d.p === "object" ? d.p : {};
    state.range = Number.isFinite(d.r) ? d.r : 5;
    state.level = Number.isFinite(d.l) ? d.l : 0;
    state.quality = QUALITY[d.m][d.q] ? d.q : "standard";
    state.colormap = COLORMAPS.some((c) => c.id === d.c) ? d.c : "viridis";
    state.wire = !!d.w;
    state.axes = d.a !== false;
    state.presetId = null;
    if (Array.isArray(d.o)) { odeSpec.dt = d.o[0]; odeSpec.steps = d.o[1]; odeSpec.init = d.o[2]; }
    if (Array.isArray(d.t)) { tSpec.t0 = d.t[0]; tSpec.t1 = d.t[1]; }
    paramsKey = "";
    setExpr(d.e);
    syncUI();
    return true;
  } catch (e) { return false; }
}
function shareLink() {
  const hash = "s=" + encodeState();
  try { history.replaceState(null, "", "#" + hash); } catch (e) { location.hash = hash; }
  const btn = $("btn-share");
  const say = (t) => { btn.textContent = t; setTimeout(() => { btn.textContent = "Share link"; }, 1800); };
  if (navigator.clipboard && navigator.clipboard.writeText) {
    navigator.clipboard.writeText(location.href).then(() => say("Link copied ✓"), () => say("Link is in the address bar"));
  } else say("Link is in the address bar");
}

// ---------- export ----------
function exportPNG() {
  if (!lastGeometry) return;
  renderer.invalidate();
  renderer.draw();
  const W = renderer.W, H = renderer.H;
  const out = document.createElement("canvas");
  out.width = Math.round(W * 2); out.height = Math.round(H * 2);
  const c = out.getContext("2d");
  c.scale(out.width / W, out.height / H);
  const g = c.createRadialGradient(W * 0.5, H * 0.42, 30, W * 0.5, H * 0.5, Math.max(W, H) * 0.75);
  g.addColorStop(0, "#141a35"); g.addColorStop(1, "#080b18");
  c.fillStyle = g; c.fillRect(0, 0, W, H);
  c.drawImage(renderer.canvas, 0, 0, W, H);
  c.drawImage(renderer.overlay, 0, 0, W, H);
  const p = presetName();
  c.fillStyle = "rgba(232,236,250,0.92)";
  c.font = "600 15px system-ui, sans-serif";
  c.fillText((p ? p.name + "  —  " : "") + "Manifold", 16, H - 32);
  c.fillStyle = "rgba(200,210,235,0.75)";
  c.font = '13px "SF Mono", ui-monospace, Menlo, monospace';
  c.fillText($("expr").value.replace(/\s+/g, " "), 16, H - 12);
  out.toBlob((blob) => { if (blob) download(fileBase() + ".png", blob); }, "image/png");
}

function exportOBJ() {
  const g = lastGeometry;
  if (!g) return;
  const P = g.positions, N = g.normals, nv = g.vertices;
  const lines = ["# Manifold export — " + $("expr").value, "o manifold"];
  const f = (v) => (Math.round(v * 1e5) / 1e5).toString();
  for (let i = 0; i < nv; i++) lines.push("v " + f(P[i * 3]) + " " + f(P[i * 3 + 1]) + " " + f(P[i * 3 + 2]));
  for (let i = 0; i < nv; i++) lines.push("vn " + f(N[i * 3]) + " " + f(N[i * 3 + 1]) + " " + f(N[i * 3 + 2]));
  for (let i = 0; i < nv; i += 3) {
    const a = i + 1, b = i + 2, c = i + 3;
    lines.push("f " + a + "//" + a + " " + b + "//" + b + " " + c + "//" + c);
  }
  download(fileBase() + ".obj", new Blob([lines.join("\n")], { type: "text/plain" }));
}

// ---------- setup ----------
function fillSelect(el, options, value) {
  el.innerHTML = "";
  for (const o of options) {
    const opt = document.createElement("option");
    opt.value = o.value;
    opt.textContent = o.label;
    el.appendChild(opt);
  }
  el.value = value;
}

function init() {
  renderer = new Renderer($("gl"), $("ov"));

  fillSelect($("mode"), Object.keys(MODES).map((k) => ({ value: k, label: MODES[k].label })), state.mode);
  fillSelect($("colormap"), COLORMAPS.map((c) => ({ value: c.id, label: c.label })), state.colormap);
  fillSelect($("quality"), [
    { value: "draft", label: "Draft — fast" },
    { value: "standard", label: "Standard" },
    { value: "high", label: "High — slow" },
  ], state.quality);

  $("mode").addEventListener("change", () => {
    state.mode = $("mode").value;
    state.presetId = null;
    state.params = {};
    state.level = 0;
    state.range = MODES[state.mode].defRange || 5;
    odeSpec.dt = 0.005; odeSpec.steps = 7000; odeSpec.init = [1, 1, 1];
    tSpec.t0 = 0; tSpec.t1 = TAU;
    paramsKey = "";
    setExpr(MODES[state.mode].example);
    syncUI();
    renderLibrary();
    requestRebuild();
  });

  $("expr").addEventListener("input", () => { state.presetId = null; highlightPreset(); schedule(380); });
  $("expr").addEventListener("keydown", (e) => {
    if (e.key === "Enter" && (e.ctrlKey || e.metaKey || !e.shiftKey)) {
      e.preventDefault();
      if (pending) { clearTimeout(pending); pending = 0; }
      requestRebuild();
    }
  });
  $("btn-plot").addEventListener("click", () => {
    if (pending) { clearTimeout(pending); pending = 0; }
    requestRebuild();
  });

  $("range").addEventListener("input", () => {
    state.range = parseFloat($("range").value);
    $("range-val").textContent = "±" + fmtNum(state.range);
    schedule(110);
  });
  $("level").addEventListener("input", () => {
    state.level = parseFloat($("level").value);
    $("level-val").textContent = "c = " + fmtNum(state.level);
    schedule(90);
  });
  for (const id of ["ode-dt", "ode-steps", "ode-x", "ode-y", "ode-z"]) {
    $(id).addEventListener("input", () => {
      const dt = parseFloat($("ode-dt").value), st = parseFloat($("ode-steps").value);
      const x = parseFloat($("ode-x").value), y = parseFloat($("ode-y").value), z = parseFloat($("ode-z").value);
      if (isFinite(dt) && dt > 0) odeSpec.dt = dt;
      if (isFinite(st) && st >= 10) odeSpec.steps = Math.min(60000, Math.round(st));
      if (isFinite(x) && isFinite(y) && isFinite(z)) odeSpec.init = [x, y, z];
      schedule(180);
    });
  }
  $("colormap").addEventListener("change", () => {
    state.colormap = $("colormap").value;
    renderer.setColormap(getLUT(state.colormap));
    if (lastGeometry) updateLegend(lastGeometry);
    syncHashQuietly();
  });
  $("quality").addEventListener("change", () => {
    state.quality = $("quality").value;
    requestRebuild();
  });
  $("wire").addEventListener("change", () => {
    state.wire = $("wire").checked;
    renderer.wire = state.wire;
    renderer.invalidate();
  });
  $("axes").addEventListener("change", () => {
    state.axes = $("axes").checked;
    renderer.showAxes = state.axes;
    renderer.invalidate();
  });

  $("search").addEventListener("input", () => {
    libraryFilter.q = $("search").value.trim();
    renderLibrary();
  });
  $("btn-reset").addEventListener("click", () => renderer.resetView());
  $("btn-share").addEventListener("click", shareLink);
  $("btn-png").addEventListener("click", exportPNG);
  $("btn-obj").addEventListener("click", exportOBJ);

  // Hover probe: show the world coordinates of the point under the cursor.
  const glc = $("gl");
  let probeRaf = 0, probePt = null;
  const runProbe = () => {
    probeRaf = 0;
    const el = $("probe");
    if (!probePt || !lastGeometry) { el.hidden = true; return; }
    const p = renderer.probe(probePt[0], probePt[1]);
    if (!p) { el.hidden = true; return; }
    el.textContent = "x " + fmtNum(p[0]) + "   y " + fmtNum(p[1]) + "   z " + fmtNum(p[2]);
    el.hidden = false;
  };
  glc.addEventListener("pointermove", (e) => {
    if (e.buttons) { $("probe").hidden = true; return; }
    const r = glc.getBoundingClientRect();
    probePt = [e.clientX - r.left, e.clientY - r.top];
    if (!probeRaf) probeRaf = requestAnimationFrame(runProbe);
  });
  glc.addEventListener("pointerleave", () => { probePt = null; $("probe").hidden = true; });

  if (window.ResizeObserver) {
    new ResizeObserver(() => renderer.resize()).observe($("stage"));
  } else {
    window.addEventListener("resize", () => renderer.resize());
  }

  renderChips();
  renderLibrary();

  const hash = location.hash || "";
  const shared = hash.startsWith("#s=") ? hash.slice(3) : (new URLSearchParams(location.search).get("s") || "");
  if (!(shared && decodeState(shared))) {
    const landing = LIBRARY.find((p) => p.id === "gyroid") || LIBRARY[0];
    renderer.setColormap(getLUT(state.colormap));
    loadPreset(landing);
  } else {
    renderer.setColormap(getLUT(state.colormap));
    syncModeUI();
    highlightPreset();
    requestRebuild();
  }
}

function syncHashQuietly() { /* the hash updates when the user presses Share */ }

init();
