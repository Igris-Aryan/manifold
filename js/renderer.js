// Manifold — WebGL2 renderer and axis overlay.

import { niceStep } from "./geometry.js";

const VS = `#version 300 es
in vec3 aPos; in vec3 aNorm; in vec3 aCol; in vec3 aBary;
uniform mat4 uView; uniform mat4 uProj;
out vec3 vNorm; out vec3 vCol; out vec3 vBary; out vec3 vViewPos;
void main() {
  vec4 vp = uView * vec4(aPos, 1.0);
  vViewPos = vp.xyz;
  vNorm = mat3(uView) * aNorm;
  vCol = aCol; vBary = aBary;
  gl_Position = uProj * vp;
}`;

const FS = `#version 300 es
precision highp float;
in vec3 vNorm; in vec3 vCol; in vec3 vBary; in vec3 vViewPos;
uniform float uWire; uniform float uBary;
out vec4 outColor;
void main() {
  vec3 n = normalize(vNorm);
  if (!gl_FrontFacing) n = -n;
  vec3 l1 = normalize(vec3(0.42, 0.52, 0.74));
  vec3 l2 = normalize(vec3(-0.62, -0.28, 0.52));
  float diff = max(dot(n, l1), 0.0) * 0.70 + max(dot(n, l2), 0.0) * 0.20;
  float hemi = 0.34 + 0.12 * n.y;
  vec3 col = vCol * (hemi + diff);
  vec3 v = normalize(-vViewPos);
  vec3 h = normalize(l1 + v);
  col += vec3(pow(max(dot(n, h), 0.0), 42.0) * 0.20);
  if (uWire > 0.5 && uBary > 0.5) {
    float e = min(vBary.x, min(vBary.y, vBary.z));
    float w = fwidth(e) * 1.1 + 1e-5;
    float line = 1.0 - smoothstep(0.0, w, e);
    col = mix(col, vCol * 0.16, line * 0.6);
  }
  outColor = vec4(col, 1.0);
}`;

const PROBE_VS = `#version 300 es
in vec3 aPos;
uniform mat4 uView; uniform mat4 uProj;
void main() { gl_Position = uProj * uView * vec4(aPos, 1.0); }`;

// Packs the depth value into RGBA so the CPU can read it on any WebGL 2 device.
const PROBE_FS = `#version 300 es
precision highp float;
out vec4 outColor;
void main() {
  vec4 res = fract(gl_FragCoord.z * vec4(16777216.0, 65536.0, 256.0, 1.0));
  res -= res.xxyz * vec4(0.0, 1.0 / 256.0, 1.0 / 256.0, 1.0 / 256.0);
  outColor = res;
}`;

const M4 = {
  perspective(fovy, aspect, near, far) {
    const f = 1 / Math.tan(fovy / 2), nf = 1 / (near - far);
    return new Float32Array([f / aspect, 0, 0, 0, 0, f, 0, 0, 0, 0, (far + near) * nf, -1, 0, 0, 2 * far * near * nf, 0]);
  },
  lookAt(eye, c, up) {
    let zx = eye[0] - c[0], zy = eye[1] - c[1], zz = eye[2] - c[2];
    let l = Math.hypot(zx, zy, zz) || 1; zx /= l; zy /= l; zz /= l;
    let xx = up[1] * zz - up[2] * zy, xy = up[2] * zx - up[0] * zz, xz = up[0] * zy - up[1] * zx;
    l = Math.hypot(xx, xy, xz) || 1; xx /= l; xy /= l; xz /= l;
    const yx = zy * xz - zz * xy, yy = zz * xx - zx * xz, yz = zx * xy - zy * xx;
    return new Float32Array([
      xx, yx, zx, 0, xy, yy, zy, 0, xz, yz, zz, 0,
      -(xx * eye[0] + xy * eye[1] + xz * eye[2]),
      -(yx * eye[0] + yy * eye[1] + yz * eye[2]),
      -(zx * eye[0] + zy * eye[1] + zz * eye[2]), 1,
    ]);
  },
  mul(a, b) {
    const o = new Float32Array(16);
    for (let c = 0; c < 4; c++) for (let r = 0; r < 4; r++)
      o[c * 4 + r] = a[r] * b[c * 4] + a[4 + r] * b[c * 4 + 1] + a[8 + r] * b[c * 4 + 2] + a[12 + r] * b[c * 4 + 3];
    return o;
  },
  invert(m) {
    const inv = new Float32Array(16);
    inv[0] = m[5] * m[10] * m[15] - m[5] * m[11] * m[14] - m[9] * m[6] * m[15] + m[9] * m[7] * m[14] + m[13] * m[6] * m[11] - m[13] * m[7] * m[10];
    inv[4] = -m[4] * m[10] * m[15] + m[4] * m[11] * m[14] + m[8] * m[6] * m[15] - m[8] * m[7] * m[14] - m[12] * m[6] * m[11] + m[12] * m[7] * m[10];
    inv[8] = m[4] * m[9] * m[15] - m[4] * m[11] * m[13] - m[8] * m[5] * m[15] + m[8] * m[7] * m[13] + m[12] * m[5] * m[11] - m[12] * m[7] * m[9];
    inv[12] = -m[4] * m[9] * m[14] + m[4] * m[10] * m[13] + m[8] * m[5] * m[14] - m[8] * m[6] * m[13] - m[12] * m[5] * m[10] + m[12] * m[6] * m[9];
    inv[1] = -m[1] * m[10] * m[15] + m[1] * m[11] * m[14] + m[9] * m[2] * m[15] - m[9] * m[3] * m[14] - m[13] * m[2] * m[11] + m[13] * m[3] * m[10];
    inv[5] = m[0] * m[10] * m[15] - m[0] * m[11] * m[14] - m[8] * m[2] * m[15] + m[8] * m[3] * m[14] + m[12] * m[2] * m[11] - m[12] * m[3] * m[10];
    inv[9] = -m[0] * m[9] * m[15] + m[0] * m[11] * m[13] + m[8] * m[1] * m[15] - m[8] * m[3] * m[13] - m[12] * m[1] * m[11] + m[12] * m[3] * m[9];
    inv[13] = m[0] * m[9] * m[14] - m[0] * m[10] * m[13] - m[8] * m[1] * m[14] + m[8] * m[2] * m[13] + m[12] * m[1] * m[10] - m[12] * m[2] * m[9];
    inv[2] = m[1] * m[6] * m[15] - m[1] * m[7] * m[14] - m[5] * m[2] * m[15] + m[5] * m[3] * m[14] + m[13] * m[2] * m[7] - m[13] * m[3] * m[6];
    inv[6] = -m[0] * m[6] * m[15] + m[0] * m[7] * m[14] + m[4] * m[2] * m[15] - m[4] * m[3] * m[14] - m[12] * m[2] * m[7] + m[12] * m[3] * m[6];
    inv[10] = m[0] * m[5] * m[15] - m[0] * m[7] * m[13] - m[4] * m[1] * m[15] + m[4] * m[3] * m[13] + m[12] * m[1] * m[7] - m[12] * m[3] * m[5];
    inv[14] = -m[0] * m[5] * m[14] + m[0] * m[6] * m[13] + m[4] * m[1] * m[14] - m[4] * m[2] * m[13] - m[12] * m[1] * m[6] + m[12] * m[2] * m[5];
    inv[3] = -m[1] * m[6] * m[11] + m[1] * m[7] * m[10] + m[5] * m[2] * m[11] - m[5] * m[3] * m[10] - m[9] * m[2] * m[7] + m[9] * m[3] * m[6];
    inv[7] = m[0] * m[6] * m[11] - m[0] * m[7] * m[10] - m[4] * m[2] * m[11] + m[4] * m[3] * m[10] + m[8] * m[2] * m[7] - m[8] * m[3] * m[6];
    inv[11] = -m[0] * m[5] * m[11] + m[0] * m[7] * m[9] + m[4] * m[1] * m[11] - m[4] * m[3] * m[9] - m[8] * m[1] * m[7] + m[8] * m[3] * m[5];
    inv[15] = m[0] * m[5] * m[10] - m[0] * m[6] * m[9] - m[4] * m[1] * m[10] + m[4] * m[2] * m[9] + m[8] * m[1] * m[6] - m[8] * m[2] * m[5];
    const det = m[0] * inv[0] + m[1] * inv[4] + m[2] * inv[8] + m[3] * inv[12];
    if (!det) return null;
    for (let i = 0; i < 16; i++) inv[i] /= det;
    return inv;
  },
};

function compileShader(gl, type, src) {
  const s = gl.createShader(type);
  gl.shaderSource(s, src);
  gl.compileShader(s);
  if (!gl.getShaderParameter(s, gl.COMPILE_STATUS)) throw new Error(gl.getShaderInfoLog(s) || "Shader error");
  return s;
}

export class Renderer {
  constructor(canvas, overlay) {
    this.canvas = canvas;
    this.overlay = overlay;
    this.ctx = overlay.getContext("2d");
    const gl = canvas.getContext("webgl2", { antialias: true, alpha: true });
    if (!gl) throw new Error("This browser does not support WebGL 2.");
    this.gl = gl;

    const prog = gl.createProgram();
    gl.attachShader(prog, compileShader(gl, gl.VERTEX_SHADER, VS));
    gl.attachShader(prog, compileShader(gl, gl.FRAGMENT_SHADER, FS));
    gl.linkProgram(prog);
    if (!gl.getProgramParameter(prog, gl.LINK_STATUS)) throw new Error(gl.getProgramInfoLog(prog) || "Link error");
    this.program = prog;
    const L = (n) => gl.getUniformLocation(prog, n);
    this.u = { view: L("uView"), proj: L("uProj"), wire: L("uWire"), bary: L("uBary") };

    this.vao = gl.createVertexArray();
    this.vbo = gl.createBuffer();
    gl.bindVertexArray(this.vao);
    gl.bindBuffer(gl.ARRAY_BUFFER, this.vbo);
    const stride = 12 * 4;
    const attr = (name, size, off) => {
      const l = gl.getAttribLocation(prog, name);
      gl.enableVertexAttribArray(l);
      gl.vertexAttribPointer(l, size, gl.FLOAT, false, stride, off * 4);
    };
    attr("aPos", 3, 0); attr("aNorm", 3, 3); attr("aCol", 3, 6); attr("aBary", 3, 9);
    gl.bindVertexArray(null);
    gl.enable(gl.DEPTH_TEST);

    this.fov = (38 * Math.PI) / 180;
    this.cam = { yaw: -0.62, pitch: 0.5, dist: 10, target: [0, 0, 0] };
    this.fitDist = 10;
    this.wire = false; this.showAxes = true;
    this.geom = null; this.lut = null; this.inter = null; this.count = 0;
    this.W = 1; this.H = 1; this.dpr = 1;
    this.dirty = true; this.raf = 0;
    // Probe target: RGBA8 colour + depth renderbuffers. The probe shader packs
    // depth into RGBA, which reads back as bytes on every WebGL 2 device.
    const pprog = gl.createProgram();
    gl.attachShader(pprog, compileShader(gl, gl.VERTEX_SHADER, PROBE_VS));
    gl.attachShader(pprog, compileShader(gl, gl.FRAGMENT_SHADER, PROBE_FS));
    gl.linkProgram(pprog);
    if (!gl.getProgramParameter(pprog, gl.LINK_STATUS)) throw new Error(gl.getProgramInfoLog(pprog) || "Probe link error");
    this.probeProgram = pprog;
    this.uProbe = { view: gl.getUniformLocation(pprog, "uView"), proj: gl.getUniformLocation(pprog, "uProj") };
    this.probeVao = gl.createVertexArray();
    gl.bindVertexArray(this.probeVao);
    gl.bindBuffer(gl.ARRAY_BUFFER, this.vbo);
    const pa = gl.getAttribLocation(pprog, "aPos");
    gl.enableVertexAttribArray(pa);
    gl.vertexAttribPointer(pa, 3, gl.FLOAT, false, stride, 0);
    gl.bindVertexArray(null);
    this.fbo = gl.createFramebuffer();
    this.fboColor = gl.createRenderbuffer();
    this.fboDepth = gl.createRenderbuffer();
    this.pixBuf = new Uint8Array(4);
    this.probeOk = true;
    this._bind();
    this.resize();
  }

  resize() {
    const r = this.canvas.getBoundingClientRect();
    this.dpr = Math.min(window.devicePixelRatio || 1, 2);
    this.W = Math.max(1, Math.round(r.width));
    this.H = Math.max(1, Math.round(r.height));
    for (const c of [this.canvas, this.overlay]) {
      c.width = Math.round(this.W * this.dpr);
      c.height = Math.round(this.H * this.dpr);
    }
    const gl = this.gl;
    gl.bindRenderbuffer(gl.RENDERBUFFER, this.fboColor);
    gl.renderbufferStorage(gl.RENDERBUFFER, gl.RGBA8, this.canvas.width, this.canvas.height);
    gl.bindRenderbuffer(gl.RENDERBUFFER, this.fboDepth);
    gl.renderbufferStorage(gl.RENDERBUFFER, gl.DEPTH_COMPONENT24, this.canvas.width, this.canvas.height);
    gl.bindFramebuffer(gl.FRAMEBUFFER, this.fbo);
    gl.framebufferRenderbuffer(gl.FRAMEBUFFER, gl.COLOR_ATTACHMENT0, gl.RENDERBUFFER, this.fboColor);
    gl.framebufferRenderbuffer(gl.FRAMEBUFFER, gl.DEPTH_ATTACHMENT, gl.RENDERBUFFER, this.fboDepth);
    this.probeOk = gl.checkFramebufferStatus(gl.FRAMEBUFFER) === gl.FRAMEBUFFER_COMPLETE;
    gl.bindFramebuffer(gl.FRAMEBUFFER, null);
    this.invalidate();
  }

  invalidate() {
    this.dirty = true;
    if (!this.raf) this.raf = requestAnimationFrame(() => { this.raf = 0; this.draw(); });
  }

  setGeometry(geom) {
    this.geom = geom;
    const nv = geom.vertices, pos = geom.positions, nrm = geom.normals;
    this.inter = new Float32Array(nv * 12);
    for (let i = 0; i < nv; i++) {
      const o = i * 12, p = i * 3;
      this.inter[o] = pos[p]; this.inter[o + 1] = pos[p + 1]; this.inter[o + 2] = pos[p + 2];
      this.inter[o + 3] = nrm[p]; this.inter[o + 4] = nrm[p + 1]; this.inter[o + 5] = nrm[p + 2];
      if (geom.wireable) {
        const b = i % 3;
        this.inter[o + 9] = b === 0 ? 1 : 0; this.inter[o + 10] = b === 1 ? 1 : 0; this.inter[o + 11] = b === 2 ? 1 : 0;
      } else { this.inter[o + 9] = 1; this.inter[o + 10] = 1; this.inter[o + 11] = 1; }
    }
    this.count = nv;
    this.applyColors(true);
    this.fit();
    this.invalidate();
  }

  applyColors(upload) {
    if (!this.inter) return;
    const g = this.geom, lut = this.lut;
    if (lut) {
      const s = g.scalars, inv = 1 / (g.scalarMax - g.scalarMin);
      for (let i = 0, n = g.vertices; i < n; i++) {
        let t = (s[i] - g.scalarMin) * inv;
        t = t < 0 ? 0 : t > 1 ? 1 : t;
        const li = ((t * 255) | 0) * 3, o = i * 12 + 6;
        this.inter[o] = lut[li]; this.inter[o + 1] = lut[li + 1]; this.inter[o + 2] = lut[li + 2];
      }
    }
    if (upload) {
      const gl = this.gl;
      gl.bindVertexArray(this.vao);
      gl.bindBuffer(gl.ARRAY_BUFFER, this.vbo);
      gl.bufferData(gl.ARRAY_BUFFER, this.inter, gl.DYNAMIC_DRAW);
      gl.bindVertexArray(null);
    } else {
      const gl = this.gl;
      gl.bindBuffer(gl.ARRAY_BUFFER, this.vbo);
      gl.bufferSubData(gl.ARRAY_BUFFER, 0, this.inter);
    }
  }

  setColormap(lut) {
    this.lut = lut;
    this.applyColors(false);
    this.invalidate();
  }

  fit() {
    if (!this.geom) return;
    const b = this.geom.bounds;
    const c = [0, 1, 2].map((i) => (b.min[i] + b.max[i]) / 2);
    const r = Math.max(1e-6, 0.5 * Math.hypot(b.max[0] - b.min[0], b.max[1] - b.min[1], b.max[2] - b.min[2]));
    const aspect = this.W / Math.max(1, this.H);
    let d = (r / Math.sin(this.fov / 2)) * 1.04;
    if (aspect < 1) d /= Math.max(0.35, aspect) * 0.92;
    this.cam.target = c;
    this.fitDist = d;
    this.cam.dist = d;
  }

  viewMatrix() {
    const { yaw, pitch, dist, target } = this.cam;
    const cp = Math.cos(pitch);
    const eye = [
      target[0] + dist * cp * Math.sin(yaw),
      target[1] - dist * cp * Math.cos(yaw),
      target[2] + dist * Math.sin(pitch),
    ];
    return M4.lookAt(eye, target, [0, 0, 1]);
  }

  projMatrix() {
    const aspect = this.W / Math.max(1, this.H);
    const near = Math.max(0.01, this.cam.dist * 0.03);
    const far = this.cam.dist * 30 + this.fitDist * 10;
    return M4.perspective(this.fov, aspect, near, far);
  }

  projectPoint(x, y, z, view, proj, W, H) {
    const ex = view[0] * x + view[4] * y + view[8] * z + view[12];
    const ey = view[1] * x + view[5] * y + view[9] * z + view[13];
    const ez = view[2] * x + view[6] * y + view[10] * z + view[14];
    const ew = view[3] * x + view[7] * y + view[11] * z + view[15];
    const cx = proj[0] * ex + proj[4] * ey + proj[8] * ez + proj[12] * ew;
    const cy = proj[1] * ex + proj[5] * ey + proj[9] * ez + proj[13] * ew;
    const cw = proj[3] * ex + proj[7] * ey + proj[11] * ez + proj[15] * ew;
    if (cw <= 1e-6) return null;
    return [((cx / cw) * 0.5 + 0.5) * W, (1 - ((cy / cw) * 0.5 + 0.5)) * H];
  }

  draw() {
    const gl = this.gl, W = this.W, H = this.H;
    this.dirty = false;
    gl.viewport(0, 0, this.canvas.width, this.canvas.height);
    gl.clearColor(0, 0, 0, 0);
    gl.clear(gl.COLOR_BUFFER_BIT | gl.DEPTH_BUFFER_BIT);
    const view = this.viewMatrix(), proj = this.projMatrix();
    if (this.geom && this.count) {
      gl.useProgram(this.program);
      gl.uniformMatrix4fv(this.u.view, false, view);
      gl.uniformMatrix4fv(this.u.proj, false, proj);
      gl.uniform1f(this.u.wire, this.wire ? 1 : 0);
      gl.uniform1f(this.u.bary, this.geom.wireable ? 1 : 0);
      gl.bindVertexArray(this.vao);
      gl.drawArrays(gl.TRIANGLES, 0, this.count);
      gl.bindVertexArray(null);
    }
    const ctx = this.ctx;
    ctx.setTransform(this.dpr, 0, 0, this.dpr, 0, 0);
    ctx.clearRect(0, 0, W, H);
    if (this.showAxes && this.geom) this.drawAxes(ctx, view, proj, W, H);
  }

  drawAxes(ctx, view, proj, W, H) {
    const b = this.geom.bounds;
    const ext = [0, 1, 2].map((i) => Math.max(Math.abs(b.min[i]), Math.abs(b.max[i])));
    const maxExt = Math.max(ext[0], ext[1], ext[2], 1e-6);
    for (let i = 0; i < 3; i++) if (ext[i] < maxExt * 0.05) ext[i] = maxExt * 0.6;
    const names = ["x", "y", "z"];
    const colors = ["rgba(255,120,120,0.8)", "rgba(110,230,150,0.8)", "rgba(130,175,255,0.85)"];
    const mono = '"SF Mono", ui-monospace, Menlo, Consolas, monospace';
    ctx.font = "11px " + mono;
    ctx.textBaseline = "middle";
    for (let a = 0; a < 3; a++) {
      const step = niceStep(ext[a] / 3.2);
      const range = Math.ceil(ext[a] / step) * step;
      const P = (v) => {
        const q = [0, 0, 0]; q[a] = v;
        return this.projectPoint(q[0], q[1], q[2], view, proj, W, H);
      };
      const A = P(-range), B = P(range);
      if (!A || !B) continue;
      ctx.strokeStyle = colors[a];
      ctx.lineWidth = 1.3;
      ctx.beginPath(); ctx.moveTo(A[0], A[1]); ctx.lineTo(B[0], B[1]); ctx.stroke();
      const ticks = Math.round((2 * range) / step);
      const dec = Math.max(0, -Math.floor(Math.log10(step) + 1e-9));
      if (ticks <= 14) {
        ctx.fillStyle = "rgba(200,210,235,0.72)";
        for (let k = 0; k <= ticks; k++) {
          const v = -range + k * step;
          if (Math.abs(v) < step * 1e-6) continue;
          const T = P(v);
          if (!T) continue;
          ctx.fillText(Number(v.toFixed(dec)).toString(), T[0] + 6, T[1] + 2);
        }
      }
      const E = A[0] > B[0] ? A : B;
      ctx.fillStyle = colors[a];
      ctx.font = '600 12px ' + mono;
      ctx.fillText(names[a], E[0] + 8, E[1] - 10);
      ctx.font = "11px " + mono;
    }
  }

  resetView() {
    this.cam.yaw = -0.62;
    this.cam.pitch = 0.5;
    this.cam.dist = this.fitDist;
    this.invalidate();
  }

  // Reads the world point under the cursor: renders depth into an offscreen
  // buffer with a tight near/far range, reads one pixel, then unprojects it.
  probe(cssX, cssY) {
    if (!this.probeOk || !this.geom || !this.count) return null;
    const gl = this.gl, w = this.canvas.width, h = this.canvas.height;
    const px = Math.floor(cssX * this.dpr), py = Math.floor((this.H - cssY) * this.dpr);
    if (px < 0 || py < 0 || px >= w || py >= h) return null;
    const view = this.viewMatrix(), dist = this.cam.dist;
    const near = Math.max(0.01, dist - this.fitDist * 0.48);
    const far = dist + this.fitDist * 0.62;
    const proj = M4.perspective(this.fov, this.W / Math.max(1, this.H), near, far);
    gl.bindFramebuffer(gl.FRAMEBUFFER, this.fbo);
    gl.viewport(0, 0, w, h);
    gl.clearColor(0, 0, 0, 0);
    gl.clear(gl.COLOR_BUFFER_BIT | gl.DEPTH_BUFFER_BIT);
    gl.useProgram(this.probeProgram);
    gl.uniformMatrix4fv(this.uProbe.view, false, view);
    gl.uniformMatrix4fv(this.uProbe.proj, false, proj);
    gl.bindVertexArray(this.probeVao);
    gl.drawArrays(gl.TRIANGLES, 0, this.count);
    gl.bindVertexArray(null);
    gl.readPixels(px, py, 1, 1, gl.RGBA, gl.UNSIGNED_BYTE, this.pixBuf);
    const err = gl.getError();
    gl.bindFramebuffer(gl.FRAMEBUFFER, null);
    if (err) { this.probeOk = false; return null; }
    const b = this.pixBuf;
    const d = b[0] / (255 * 16777216) + b[1] / (255 * 65536) + b[2] / (255 * 256) + b[3] / 255;
    if (d <= 0 || d >= 0.9999) return null;
    const ndc = [((px + 0.5) / w) * 2 - 1, ((py + 0.5) / h) * 2 - 1, d * 2 - 1];
    const inv = M4.invert(M4.mul(proj, view));
    if (!inv) return null;
    const ww = inv[3] * ndc[0] + inv[7] * ndc[1] + inv[11] * ndc[2] + inv[15];
    if (!ww) return null;
    return [
      (inv[0] * ndc[0] + inv[4] * ndc[1] + inv[8] * ndc[2] + inv[12]) / ww,
      (inv[1] * ndc[0] + inv[5] * ndc[1] + inv[9] * ndc[2] + inv[13]) / ww,
      (inv[2] * ndc[0] + inv[6] * ndc[1] + inv[10] * ndc[2] + inv[14]) / ww,
    ];
  }

  zoomBy(f) {
    this.cam.dist = Math.max(this.fitDist * 0.12, Math.min(this.fitDist * 8, this.cam.dist * f));
    this.invalidate();
  }

  _bind() {
    const c = this.canvas;
    let drag = null;
    const panBy = (dx, dy) => {
      const { yaw, pitch, dist, target } = this.cam;
      const k = dist * 0.0011;
      const rx = Math.cos(yaw), ry = Math.sin(yaw);
      const ux = -Math.sin(pitch) * Math.sin(yaw), uy = Math.sin(pitch) * Math.cos(yaw), uz = Math.cos(pitch);
      target[0] += -dx * k * rx + dy * k * ux;
      target[1] += -dx * k * ry + dy * k * uy;
      target[2] += dy * k * uz;
    };
    c.addEventListener("pointerdown", (e) => {
      drag = { x: e.clientX, y: e.clientY, pan: e.button === 2 || e.shiftKey };
      c.setPointerCapture(e.pointerId);
      c.classList.add("grabbing");
    });
    c.addEventListener("pointermove", (e) => {
      if (!drag) return;
      const dx = e.clientX - drag.x, dy = e.clientY - drag.y;
      drag.x = e.clientX; drag.y = e.clientY;
      if (drag.pan) panBy(dx, dy);
      else {
        this.cam.yaw -= dx * 0.0075;
        this.cam.pitch = Math.max(-1.45, Math.min(1.45, this.cam.pitch + dy * 0.006));
      }
      this.invalidate();
    });
    const up = () => { drag = null; c.classList.remove("grabbing"); };
    c.addEventListener("pointerup", up);
    c.addEventListener("pointercancel", up);
    c.addEventListener("contextmenu", (e) => e.preventDefault());
    c.addEventListener("wheel", (e) => {
      e.preventDefault();
      this.zoomBy(Math.exp(e.deltaY * 0.0011));
    }, { passive: false });
    c.addEventListener("dblclick", () => this.resetView());
    c.addEventListener("keydown", (e) => {
      const step = 0.09;
      let used = true;
      if (e.key === "ArrowLeft") this.cam.yaw += step;
      else if (e.key === "ArrowRight") this.cam.yaw -= step;
      else if (e.key === "ArrowUp") this.cam.pitch = Math.min(1.45, this.cam.pitch + step);
      else if (e.key === "ArrowDown") this.cam.pitch = Math.max(-1.45, this.cam.pitch - step);
      else if (e.key === "+" || e.key === "=") this.zoomBy(0.88);
      else if (e.key === "-" || e.key === "_") this.zoomBy(1 / 0.88);
      else if (e.key === "0" || e.key === "r" || e.key === "R") this.resetView();
      else used = false;
      if (used) { e.preventDefault(); this.invalidate(); }
    });
  }
}
