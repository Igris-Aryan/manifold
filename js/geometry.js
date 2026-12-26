// Manifold — mesh generation for every plot mode.
const TAU = Math.PI * 2;
const CAP = 2200000; // max vertices (non-indexed triangles)

export function niceStep(x) {
  const e = Math.pow(10, Math.floor(Math.log10(x)));
  const f = x / e;
  return (f < 1.5 ? 1 : f < 3.5 ? 2 : f < 7.5 ? 5 : 10) * e;
}

class Mesh {
  constructor(label, wireable = true) {
    this.P = []; this.N = []; this.S = [];
    this.label = label; this.wireable = wireable;
    this.capped = false; this.t0 = performance.now();
  }
  tri(a, b, c) {
    if (this.P.length / 3 >= CAP) { this.capped = true; return; }
    const q = [a, b, c];
    for (let i = 0; i < 3; i++) {
      const v = q[i];
      this.P.push(v[0], v[1], v[2]);
      this.N.push(v[3], v[4], v[5]);
      this.S.push(v[6]);
    }
  }
  finish() {
    const P = new Float32Array(this.P), N = new Float32Array(this.N), S = new Float32Array(this.S);
    const nv = P.length / 3;
    if (!nv) throw new Error("No surface in this domain. Widen the domain or change the equation.");
    const min = [Infinity, Infinity, Infinity], max = [-Infinity, -Infinity, -Infinity];
    for (let i = 0; i < P.length; i += 3) for (let a = 0; a < 3; a++) {
      const v = P[i + a];
      if (v < min[a]) min[a] = v;
      if (v > max[a]) max[a] = v;
    }
    if (!isFinite(min[0] + min[1] + min[2] + max[0] + max[1] + max[2]))
      throw new Error("The surface went to infinity. Shrink the domain or soften the singularity.");
    let smin = Infinity, smax = -Infinity;
    for (let i = 0; i < S.length; i++) { const s = S[i]; if (s < smin) smin = s; if (s > smax) smax = s; }
    if (!(smax > smin)) { smin -= 1; smax += 1; }
    return {
      positions: P, normals: N, scalars: S, bounds: { min, max }, scalarMin: smin, scalarMax: smax,
      scalarLabel: this.label, triangles: Math.floor(nv / 3), vertices: nv,
      ms: performance.now() - this.t0, wireable: this.wireable, capped: this.capped,
    };
  }
}

// ---------- z = f(x, y) ----------
export function buildSurface(f, R, res) {
  const n = Math.max(8, res), vp = n + 1, h = (2 * R) / n;
  const X = new Float64Array(vp), Z = new Float64Array(vp * vp);
  for (let i = 0; i < vp; i++) X[i] = -R + h * i;
  for (let i = 0; i < vp; i++) for (let j = 0; j < vp; j++) Z[i * vp + j] = f(X[i], X[j]);
  const mesh = new Mesh("height z");
  const vert = (i, j) => {
    const z = Z[i * vp + j];
    if (!isFinite(z)) return null;
    const i0 = Math.max(0, i - 1), i1 = Math.min(n, i + 1), j0 = Math.max(0, j - 1), j1 = Math.min(n, j + 1);
    const zx = (Z[i1 * vp + j] - Z[i0 * vp + j]) / ((i1 - i0) * h);
    const zy = (Z[i * vp + j1] - Z[i * vp + j0]) / ((j1 - j0) * h);
    if (!isFinite(zx) || !isFinite(zy)) return null;
    const l = Math.hypot(zx, zy, 1);
    return [X[i], X[j], z, -zx / l, -zy / l, 1 / l, z];
  };
  for (let i = 0; i < n; i++) for (let j = 0; j < n; j++) {
    const a = vert(i, j), b = vert(i + 1, j), c = vert(i + 1, j + 1), d = vert(i, j + 1);
    if (!a || !b || !c || !d) continue;
    mesh.tri(a, b, c); mesh.tri(a, c, d);
  }
  return mesh.finish();
}

// ---------- y = f(x) ----------
export function buildFunction2D(f, R, res) {
  const n = Math.max(64, res), mesh = new Mesh("x position", false), w = R * 0.011;
  let prev = null;
  for (let i = 0; i <= n; i++) {
    const x = -R + (2 * R * i) / n, y = f(x);
    if (!isFinite(y) || Math.abs(y) > 1e5) { prev = null; continue; }
    if (prev) {
      const dx = x - prev[0], dy = y - prev[1], l = Math.hypot(dx, dy);
      if (l > 1e-12) {
        const px = (-dy / l) * w, py = (dx / l) * w;
        const A = [prev[0] + px, prev[1] + py, 0, 0, 0, 1, prev[0] + px];
        const B = [prev[0] - px, prev[1] - py, 0, 0, 0, 1, prev[0] - px];
        const C = [x - px, y - py, 0, 0, 0, 1, x - px];
        const D = [x + px, y + py, 0, 0, 0, 1, x + px];
        mesh.tri(A, B, C); mesh.tri(A, C, D);
      }
    }
    prev = [x, y];
  }
  return mesh.finish();
}

// ---------- F(x, y) = 0 (marching squares with ribbons) ----------
const SEG2 = {
  1: [[3, 0]], 2: [[0, 1]], 3: [[3, 1]], 4: [[1, 2]], 5: [[3, 0], [1, 2]], 6: [[0, 2]], 7: [[3, 2]],
  8: [[2, 3]], 9: [[0, 2]], 10: [[0, 1], [2, 3]], 11: [[2, 1]], 12: [[3, 1]], 13: [[0, 1]], 14: [[3, 0]],
};

export function buildImplicit2D(f, R, res) {
  const n = Math.max(32, res), vp = n + 1, h = (2 * R) / n;
  const V = new Float64Array(vp * vp);
  for (let i = 0; i < vp; i++) for (let j = 0; j < vp; j++) V[i * vp + j] = f(-R + i * h, -R + j * h);
  const mesh = new Mesh("x position", false), w = R * 0.009;
  const ribbon = (P, Q) => {
    const dx = Q[0] - P[0], dy = Q[1] - P[1], l = Math.hypot(dx, dy);
    if (l < 1e-12) return;
    const px = (-dy / l) * w, py = (dx / l) * w;
    const A = [P[0] + px, P[1] + py, 0, 0, 0, 1, P[0] + px];
    const B = [P[0] - px, P[1] - py, 0, 0, 0, 1, P[0] - px];
    const C = [Q[0] - px, Q[1] - py, 0, 0, 0, 1, Q[0] - px];
    const D = [Q[0] + px, Q[1] + py, 0, 0, 0, 1, Q[0] + px];
    mesh.tri(A, B, C); mesh.tri(A, C, D);
  };
  for (let i = 0; i < n; i++) for (let j = 0; j < n; j++) {
    const vA = V[i * vp + j], vB = V[(i + 1) * vp + j], vC = V[(i + 1) * vp + j + 1], vD = V[i * vp + j + 1];
    if (!isFinite(vA) || !isFinite(vB) || !isFinite(vC) || !isFinite(vD)) continue;
    const mask = (vA < 0 ? 1 : 0) | (vB < 0 ? 2 : 0) | (vC < 0 ? 4 : 0) | (vD < 0 ? 8 : 0);
    const segs = SEG2[mask];
    if (!segs) continue;
    const x0 = -R + i * h, y0 = -R + j * h;
    const edge = (k) => {
      if (k === 0) { const t = vA / (vA - vB); return [x0 + t * h, y0]; }
      if (k === 1) { const t = vB / (vB - vC); return [x0 + h, y0 + t * h]; }
      if (k === 2) { const t = vD / (vD - vC); return [x0 + t * h, y0 + h]; }
      const t = vA / (vA - vD); return [x0, y0 + t * h];
    };
    for (const s of segs) ribbon(edge(s[0]), edge(s[1]));
  }
  return mesh.finish();
}

// ---------- F(x, y, z) = 0 (marching tetrahedra) ----------
const TETS = [[0, 1, 3, 7], [0, 3, 2, 7], [0, 2, 6, 7], [0, 6, 4, 7], [0, 4, 5, 7], [0, 5, 1, 7]];

export function buildImplicit3D(f, R, res) {
  const n = Math.max(16, res), vp = n + 1, h = (2 * R) / n, e = h * 0.5, vp2 = vp * vp;
  const V = new Float64Array(vp * vp * vp);
  for (let k = 0; k < vp; k++) for (let j = 0; j < vp; j++) for (let i = 0; i < vp; i++)
    V[i + vp * j + vp2 * k] = f(-R + i * h, -R + j * h, -R + k * h);
  const mesh = new Mesh("height z");
  const nrm = (x, y, z) => {
    const gx = f(x + e, y, z) - f(x - e, y, z);
    const gy = f(x, y + e, z) - f(x, y - e, z);
    const gz = f(x, y, z + e) - f(x, y, z - e);
    const l = Math.hypot(gx, gy, gz);
    return l > 1e-14 && isFinite(l) ? [gx / l, gy / l, gz / l] : [0, 0, 1];
  };
  const px = new Float64Array(8), py = new Float64Array(8), pz = new Float64Array(8), vv = new Float64Array(8);
  const mk = (a, b) => {
    const t = vv[a] / (vv[a] - vv[b]);
    return [px[a] + (px[b] - px[a]) * t, py[a] + (py[b] - py[a]) * t, pz[a] + (pz[b] - pz[a]) * t];
  };
  const vert = (p) => { const N = nrm(p[0], p[1], p[2]); return [p[0], p[1], p[2], N[0], N[1], N[2], p[2]]; };
  const ins = new Int32Array(4), outs = new Int32Array(4);
  for (let k = 0; k < n; k++) for (let j = 0; j < n; j++) for (let i = 0; i < n; i++) {
    const base = i + vp * j + vp2 * k;
    let neg = 0, bad = false;
    for (let c = 0; c < 8; c++) {
      const dx = c & 1, dy = (c >> 1) & 1, dz = (c >> 2) & 1;
      const v = V[base + dx + vp * dy + vp2 * dz];
      if (!isFinite(v)) { bad = true; break; }
      vv[c] = v; if (v < 0) neg++;
      px[c] = -R + (i + dx) * h; py[c] = -R + (j + dy) * h; pz[c] = -R + (k + dz) * h;
    }
    if (bad || neg === 0 || neg === 8) continue;
    for (let t = 0; t < 6; t++) {
      const T = TETS[t];
      let ni = 0, no = 0;
      for (let s = 0; s < 4; s++) { const c = T[s]; if (vv[c] < 0) ins[ni++] = c; else outs[no++] = c; }
      if (ni === 0 || ni === 4) continue;
      if (ni === 1) {
        const P = ins[0];
        mesh.tri(vert(mk(P, outs[0])), vert(mk(P, outs[1])), vert(mk(P, outs[2])));
      } else if (ni === 3) {
        const O = outs[0];
        mesh.tri(vert(mk(ins[0], O)), vert(mk(ins[1], O)), vert(mk(ins[2], O)));
      } else {
        const A = vert(mk(ins[0], outs[0])), B = vert(mk(ins[0], outs[1]));
        const C = vert(mk(ins[1], outs[1])), D = vert(mk(ins[1], outs[0]));
        mesh.tri(A, B, C); mesh.tri(A, C, D);
      }
    }
  }
  return mesh.finish();
}

// ---------- parametric surface (u, v) ----------
export function buildParametric(fx, fy, fz, res) {
  const n = Math.max(16, res), vp = n + 1;
  const X = new Float64Array(vp * vp), Y = new Float64Array(vp * vp), Z = new Float64Array(vp * vp);
  for (let i = 0; i < vp; i++) {
    const u = (TAU * i) / n;
    for (let j = 0; j < vp; j++) {
      const v = (TAU * j) / n, k = i * vp + j;
      X[k] = fx(u, v); Y[k] = fy(u, v); Z[k] = fz(u, v);
    }
  }
  const mesh = new Mesh("height z");
  const vert = (i, j) => {
    const k = i * vp + j;
    if (!isFinite(X[k] + Y[k] + Z[k])) return null;
    const i0 = ((i - 1 + n) % n) * vp + j, i1 = ((i + 1) % n) * vp + j;
    const j0 = i * vp + ((j - 1 + n) % n), j1 = i * vp + ((j + 1) % n);
    const ux = X[i1] - X[i0], uy = Y[i1] - Y[i0], uz = Z[i1] - Z[i0];
    const vx = X[j1] - X[j0], vy = Y[j1] - Y[j0], vz = Z[j1] - Z[j0];
    let nx = uy * vz - uz * vy, ny = uz * vx - ux * vz, nz = ux * vy - uy * vx;
    const l = Math.hypot(nx, ny, nz);
    if (!(l > 1e-14)) { nx = 0; ny = 0; nz = 1; } else { nx /= l; ny /= l; nz /= l; }
    return [X[k], Y[k], Z[k], nx, ny, nz, Z[k]];
  };
  for (let i = 0; i < n; i++) for (let j = 0; j < n; j++) {
    const a = vert(i, j), b = vert(i + 1, j), c = vert(i + 1, j + 1), d = vert(i, j + 1);
    if (!a || !b || !c || !d) continue;
    mesh.tri(a, b, c); mesh.tri(a, c, d);
  }
  return mesh.finish();
}

// ---------- tube around a polyline (curves and ODE trajectories) ----------
function buildTube(pts, label) {
  let min = [Infinity, Infinity, Infinity], max = [-Infinity, -Infinity, -Infinity];
  for (let i = 0; i < pts.length; i++) {
    const p = pts[i];
    for (let a = 0; a < 3; a++) { if (p[a] < min[a]) min[a] = p[a]; if (p[a] > max[a]) max[a] = p[a]; }
  }
  const ext = Math.max(max[0] - min[0], max[1] - min[1], max[2] - min[2]);
  if (!(ext > 1e-9) || !isFinite(ext)) throw new Error("The curve collapsed to a point on this domain.");
  const r = 0.012 * ext, SIDES = 6;
  const mesh = new Mesh(label, false);
  const ring = (p, tx, ty, tz) => {
    let rx = 0, ry = 0, rz = 1;
    if (Math.abs(tz) >= 0.9) { rx = 1; ry = 0; rz = 0; }
    let n1x = ty * rz - tz * ry, n1y = tz * rx - tx * rz, n1z = tx * ry - ty * rx;
    let l = Math.hypot(n1x, n1y, n1z) || 1; n1x /= l; n1y /= l; n1z /= l;
    const n2x = ty * n1z - tz * n1y, n2y = tz * n1x - tx * n1z, n2z = tx * n1y - ty * n1x;
    const out = [];
    for (let s = 0; s < SIDES; s++) {
      const a = (TAU * s) / SIDES, c = Math.cos(a), sn = Math.sin(a);
      const ox = c * n1x + sn * n2x, oy = c * n1y + sn * n2y, oz = c * n1z + sn * n2z;
      out.push([p[0] + r * ox, p[1] + r * oy, p[2] + r * oz, ox, oy, oz, p[2]]);
    }
    return out;
  };
  let prev = null;
  for (let i = 0; i < pts.length; i++) {
    const a = pts[Math.max(0, i - 1)], b = pts[Math.min(pts.length - 1, i + 1)];
    let tx = b[0] - a[0], ty = b[1] - a[1], tz = b[2] - a[2];
    const l = Math.hypot(tx, ty, tz);
    if (!(l > 1e-15)) continue;
    tx /= l; ty /= l; tz /= l;
    const cur = ring(pts[i], tx, ty, tz);
    if (prev) for (let s = 0; s < SIDES; s++) {
      const s2 = (s + 1) % SIDES;
      mesh.tri(prev[s], cur[s], cur[s2]);
      mesh.tri(prev[s], cur[s2], prev[s2]);
    }
    prev = cur;
  }
  return mesh.finish();
}

export function buildCurve3D(fx, fy, fz, res, t0, t1) {
  const n = Math.max(64, res), pts = [];
  for (let i = 0; i < n; i++) {
    const t = t0 + ((t1 - t0) * i) / (n - 1);
    const p = [fx(t), fy(t), fz(t)];
    if (isFinite(p[0] + p[1] + p[2]) && Math.max(Math.abs(p[0]), Math.abs(p[1]), Math.abs(p[2])) < 1e7) pts.push(p);
  }
  if (pts.length < 2) throw new Error("The curve has no finite points.");
  return buildTube(pts, "height z");
}

// ---------- ODE trajectories (RK4) ----------
export function buildODE(fns, init, dt, steps) {
  const fx = fns[0], fy = fns[1], fz = fns[2];
  let p = init.slice(), pts = [p.slice()];
  for (let i = 0; i < steps; i++) {
    const k1 = [fx(p[0], p[1], p[2]), fy(p[0], p[1], p[2]), fz(p[0], p[1], p[2])];
    let q = [p[0] + 0.5 * dt * k1[0], p[1] + 0.5 * dt * k1[1], p[2] + 0.5 * dt * k1[2]];
    const k2 = [fx(q[0], q[1], q[2]), fy(q[0], q[1], q[2]), fz(q[0], q[1], q[2])];
    q = [p[0] + 0.5 * dt * k2[0], p[1] + 0.5 * dt * k2[1], p[2] + 0.5 * dt * k2[2]];
    const k3 = [fx(q[0], q[1], q[2]), fy(q[0], q[1], q[2]), fz(q[0], q[1], q[2])];
    q = [p[0] + dt * k3[0], p[1] + dt * k3[1], p[2] + dt * k3[2]];
    const k4 = [fx(q[0], q[1], q[2]), fy(q[0], q[1], q[2]), fz(q[0], q[1], q[2])];
    p = [
      p[0] + (dt / 6) * (k1[0] + 2 * k2[0] + 2 * k3[0] + k4[0]),
      p[1] + (dt / 6) * (k1[1] + 2 * k2[1] + 2 * k3[1] + k4[1]),
      p[2] + (dt / 6) * (k1[2] + 2 * k2[2] + 2 * k3[2] + k4[2]),
    ];
    if (!isFinite(p[0] + p[1] + p[2]) || Math.abs(p[0]) + Math.abs(p[1]) + Math.abs(p[2]) > 1e7) break;
    pts.push(p.slice());
  }
  if (pts.length < 2) throw new Error("The trajectory blew up at once. Use a smaller step size.");
  return buildTube(pts, "height z");
}
