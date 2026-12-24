/* A small seaside town, drawn entirely in code.
   x runs along the street, +z comes towards the camera, y is up.
   The camera travels along x as the page scrolls, and the day passes with it. */
import * as THREE from "../vendor/three.module.min.js"; // r170, kept here so no outside server can hold up the page
import { createRides } from "./rides.js";
import { createCourier } from "./courier.js";
import { buildCity, buildRoom, cityHeight, nearRoad, ROOM } from "./city.js";
import { createLife, ROUND } from "./sky.js";

const DISPLAY = '"Dela Gothic", sans-serif';
const SHOP_X = [24, 40, 56, 72, 88, 104];
const STATION_X = 126;
const TRACK_Z = -11;

/* ---------- small helpers ---------- */
function rng(seed) {
  return () => {
    seed |= 0;
    seed = (seed + 0x6d2b79f5) | 0;
    let t = Math.imul(seed ^ (seed >>> 15), 1 | seed);
    t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t;
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
  };
}
const lerp = (a, b, t) => a + (b - a) * t;
const clamp = (v, a, b) => Math.min(b, Math.max(a, v));
const smooth = (a, b, v) => {
  const t = clamp((v - a) / (b - a), 0, 1);
  return t * t * (3 - 2 * t);
};
const raw = (hex) => new THREE.Color().setHex(hex, THREE.LinearSRGBColorSpace); // sRGB numbers for shaders that write sRGB directly

/* ---------- batches: many simple parts, one draw call, plus an ink outline ---------- */
const IDENTITY = new THREE.Matrix4(),
  NM = new THREE.Matrix3(),
  known = new WeakMap();
// per shape, once: its triangles, and which face normals meet at each corner
function facets(geo) {
  let f = known.get(geo);
  if (f) return f;
  const g = geo.index ? geo.toNonIndexed() : geo,
    p = g.attributes.position.array,
    n = g.attributes.normal.array,
    at = new Map(),
    meet = [];
  for (let i = 0; i < p.length; i += 3) {
    const k = `${Math.round(p[i] * 1e4)},${Math.round(p[i + 1] * 1e4)},${Math.round(p[i + 2] * 1e4)}`;
    let l = at.get(k);
    if (!l) at.set(k, (l = []));
    let seen = false;
    for (let j = 0; j < l.length; j += 3)
      if (l[j] * n[i] + l[j + 1] * n[i + 1] + l[j + 2] * n[i + 2] > 0.98) {
        seen = true;
        break;
      }
    if (!seen) l.push(n[i], n[i + 1], n[i + 2]);
    meet.push(l);
  }
  known.set(geo, (f = { p, n, meet }));
  return f;
}
const TILES = [],
  PLAIN = [];
class Batch {
  constructor(faces = new Map()) {
    this.faces = faces;
    this.p = [];
    this.n = [];
    this.c = [];
    this.o = [];
    this.s = [];
    this.sway = 0;
    this.grow = false;
  }
  add(geo, color, m) {
    const f = facets(geo),
      n = f.p.length,
      col = new THREE.Color(color),
      e = (m || IDENTITY).elements;
    NM.getNormalMatrix(m || IDENTITY);
    const q = NM.elements;
    const P = this.p,
      N = this.n,
      C = this.c,
      O = this.o,
      S = this.s,
      base = P.length;
    let lo = Infinity,
      hi = -Infinity;
    for (let i = 0; i < n; i += 3) {
      const x = f.p[i],
        y = f.p[i + 1],
        z = f.p[i + 2],
        Y = e[1] * x + e[5] * y + e[9] * z + e[13];
      P.push(e[0] * x + e[4] * y + e[8] * z + e[12], Y, e[2] * x + e[6] * y + e[10] * z + e[14]);
      if (Y < lo) lo = Y;
      if (Y > hi) hi = Y;
      let a = f.n[i],
        b = f.n[i + 1],
        c = f.n[i + 2],
        X = q[0] * a + q[3] * b + q[6] * c,
        V = q[1] * a + q[4] * b + q[7] * c,
        Z = q[2] * a + q[5] * b + q[8] * c,
        d = Math.hypot(X, V, Z) || 1;
      N.push(X / d, V / d, Z / d);
      C.push(col.r, col.g, col.b);
      // outline normal: the average of every face that meets at this point, so corners stay closed
      let ox = 0,
        oy = 0,
        oz = 0;
      const l = f.meet[i / 3];
      for (let k = 0; k < l.length; k += 3) {
        a = l[k];
        b = l[k + 1];
        c = l[k + 2];
        X = q[0] * a + q[3] * b + q[6] * c;
        V = q[1] * a + q[4] * b + q[7] * c;
        Z = q[2] * a + q[5] * b + q[8] * c;
        d = Math.hypot(X, V, Z) || 1;
        ox += X / d;
        oy += V / d;
        oz += Z / d;
      }
      d = Math.hypot(ox, oy, oz) || 1;
      O.push(ox / d, oy / d, oz / d);
    }
    for (let i = 0; i < n; i += 3)
      S.push(this.grow ? (this.sway * (P[base + i + 1] - lo)) / (hi - lo || 1) : this.sway); // how far the wind moves it
    return this;
  }
  /* The town is far bigger than any one view. Cut into tiles, whatever is off screen costs nothing. */
  *cut(mat, ink, opts, size = 56) {
    const cells = new Map(),
      n = this.p.length / 9,
      group = new THREE.Group(),
      P = this.p;
    for (let i = 0; i < n; i++) {
      const k = i * 9,
        key =
          Math.floor((P[k] + P[k + 3] + P[k + 6]) / 3 / size) * 4096 +
          Math.floor((P[k + 2] + P[k + 5] + P[k + 8]) / 3 / size);
      let l = cells.get(key);
      if (!l) cells.set(key, (l = []));
      l.push(i);
    }
    for (const list of cells.values()) {
      const part = new Batch(null);
      for (const [k, w] of [
        ["p", 9],
        ["n", 9],
        ["c", 9],
        ["o", 9],
        ["s", 3],
      ]) {
        const from = this[k],
          to = new Float32Array(list.length * w);
        for (let a = 0, q = 0; a < list.length; a++) for (let j = list[a] * w, e = j + w; j < e; j++) to[q++] = from[j];
        part[k] = to;
      }
      const m = part.build(mat, ink, opts);
      m.matrixAutoUpdate = false;
      group.add(m);
      (ink ? TILES : PLAIN).push(m);
      yield;
    }
    return group;
  }
  tiles(...a) {
    const it = this.cut(...a);
    for (;;) {
      const { done, value } = it.next();
      if (done) return value;
    }
  }
  async tilesSlowly(...a) {
    const it = this.cut(...a);
    for (;;) {
      const { done, value } = it.next();
      if (done) return value;
      await share();
    }
  }
  build(mat, ink, { cast = true, receive = true } = {}) {
    const g = new THREE.BufferGeometry();
    g.setAttribute(
      "position",
      new THREE.BufferAttribute(this.p instanceof Float32Array ? this.p : new Float32Array(this.p), 3),
    );
    g.setAttribute(
      "normal",
      new THREE.BufferAttribute(this.n instanceof Float32Array ? this.n : new Float32Array(this.n), 3),
    );
    g.setAttribute(
      "color",
      new THREE.BufferAttribute(this.c instanceof Float32Array ? this.c : new Float32Array(this.c), 3),
    );
    g.setAttribute(
      "sway",
      new THREE.BufferAttribute(this.s instanceof Float32Array ? this.s : new Float32Array(this.s), 1),
    );
    g.setAttribute(
      "onormal",
      new THREE.BufferAttribute(this.o instanceof Float32Array ? this.o : new Float32Array(this.o), 3),
    );
    g.computeBoundingSphere();
    g.boundingSphere.radius += 0.5; // room for the outline and the wind
    const mesh = new THREE.Mesh(g, mat);
    mesh.castShadow = cast;
    mesh.receiveShadow = receive;
    if (ink) {
      const line = new THREE.Mesh(g, ink);
      mesh.add(line);
    }
    return mesh;
  }
}
const M = (x, y, z, rx = 0, ry = 0, rz = 0, sx = 1, sy = 1, sz = 1) =>
  new THREE.Matrix4().compose(
    new THREE.Vector3(x, y, z),
    new THREE.Quaternion().setFromEuler(new THREE.Euler(rx, ry, rz)),
    new THREE.Vector3(sx, sy, sz),
  );
const BOX = new THREE.BoxGeometry(1, 1, 1),
  BALL = new THREE.IcosahedronGeometry(1, 3),
  BALL_S = new THREE.IcosahedronGeometry(1, 2),
  BALL_XS = new THREE.IcosahedronGeometry(1, 1),
  CYL = new THREE.CylinderGeometry(1, 1, 1, 14),
  CONE = new THREE.ConeGeometry(1, 1, 14);
const GABLE = (() => {
  const s = new THREE.Shape();
  s.moveTo(-0.5, 0);
  s.lineTo(0.5, 0);
  s.lineTo(0, 1);
  s.closePath();
  const g = new THREE.ExtrudeGeometry(s, { depth: 1, bevelEnabled: false });
  g.translate(0, 0, -0.5);
  return g;
})();
const WEDGE = (() => {
  const s = new THREE.Shape();
  s.moveTo(-0.5, 0);
  s.lineTo(0.5, 0);
  s.lineTo(0.5, 1);
  s.closePath();
  const g = new THREE.ExtrudeGeometry(s, { depth: 1, bevelEnabled: false });
  g.translate(0, 0, -0.5);
  return g;
})();
// y is always the underside of the part
/* Two faces in the same plane flicker, because the graphics card cannot tell which is in front. So an upright box whose
   face would land on (or within 5 mm of) one already there, in another colour, is grown until it stands 6 mm proud. */
const GAP = 0.006,
  NEARLY = 0.0055;
function proud(faces, x, y, z, w, h, d, c) {
  const lo = [x - w / 2, y, z - d / 2],
    hi = [x + w / 2, y + h, z + d / 2],
    KEY = 50;
  for (let k = 0; k < 3; k++)
    for (const s of [1, -1]) {
      if (k === 1 && s < 0 && y < 0.3) continue; // undersides on the ground are never seen
      const u = (k + 1) % 3,
        v = (k + 2) % 3,
        end = s > 0 ? hi : lo,
        at = (p) => `${k}${s}${p}`;
      for (let n = 0, moved = true; moved && n < 12; n++) {
        moved = false;
        const g = Math.round(end[k] * KEY);
        for (let q = g - 1; q <= g + 1; q++)
          for (const f of faces.get(at(q)) || [])
            if (
              f[5] !== c &&
              Math.abs(f[0] - end[k]) < NEARLY &&
              f[1] < hi[u] - 0.002 &&
              f[2] > lo[u] + 0.002 &&
              f[3] < hi[v] - 0.002 &&
              f[4] > lo[v] + 0.002
            ) {
              end[k] = f[0] + s * GAP;
              moved = true;
            }
      }
    }
  for (let k = 0; k < 3; k++)
    for (const s of [1, -1]) {
      const u = (k + 1) % 3,
        v = (k + 2) % 3,
        p = s > 0 ? hi[k] : lo[k],
        id = `${k}${s}${Math.round(p * KEY)}`;
      let l = faces.get(id);
      if (!l) faces.set(id, (l = []));
      l.push([p, lo[u], hi[u], lo[v], hi[v], c]);
    }
  return M(
    (lo[0] + hi[0]) / 2,
    (lo[1] + hi[1]) / 2,
    (lo[2] + hi[2]) / 2,
    0,
    0,
    0,
    hi[0] - lo[0],
    hi[1] - lo[1],
    hi[2] - lo[2],
  );
}
const box = (b, x, y, z, w, h, d, c, ry = 0, rx = 0, rz = 0) =>
  b.add(BOX, c, ry || rx || rz ? M(x, y + h / 2, z, rx, ry, rz, w, h, d) : proud(b.faces, x, y, z, w, h, d, c));
const cyl = (b, x, y, z, r, h, c, rx = 0, rz = 0) =>
  b.add(CYL, c, M(x, y + (rx || rz ? 0 : h / 2), z, rx, 0, rz, r, h, r));
const ball = (b, x, y, z, r, c, sy = 1, sx = 1, sz = 1) =>
  b.add(r < 0.13 ? BALL_XS : r < 0.3 ? BALL_S : BALL, c, M(x, y, z, 0, 0, 0, r * sx, r * sy, r * sz));
// roof with the ridge along x (or along z when turned)
const roof = (b, x, y, z, w, h, d, c, alongZ) =>
  b.add(GABLE, c, alongZ ? M(x, y, z, 0, 0, 0, w, h, d) : M(x, y, z, 0, Math.PI / 2, 0, d, h, w));

/* ---------- the day, from noon to night ---------- */
const DAY = [
  {
    top: 0x0f5bd0,
    mid: 0x3f9cf0,
    low: 0xc4ecff,
    cl: 0xffffff,
    cs: 0x8fbdf0,
    sea: 0x1f7fd0,
    glint: 0xffffff,
    sun: 0xfff4dc,
    si: 2.15,
    amb: 0x8ea6ff,
    ai: 1.75,
    fog: 0xa9dcfb,
    glow: 0xffffff,
  },
  {
    top: 0x2a69c4,
    mid: 0x8fb8e0,
    low: 0xffdf9c,
    cl: 0xfff3d6,
    cs: 0xd79a8e,
    sea: 0x3a7dbb,
    glint: 0xffe9a8,
    sun: 0xffc478,
    si: 2.35,
    amb: 0x9d95ec,
    ai: 1.6,
    fog: 0xf6d3a6,
    glow: 0xffd98a,
  },
  {
    top: 0x37338c,
    mid: 0xc9558f,
    low: 0xffae6e,
    cl: 0xffb48c,
    cs: 0x7a4796,
    sea: 0x59458f,
    glint: 0xffb48c,
    sun: 0xff9273,
    si: 1.7,
    amb: 0x8575de,
    ai: 1.55,
    fog: 0xe08d88,
    glow: 0xffa060,
  },
  {
    top: 0x0a1040,
    mid: 0x1b2c7c,
    low: 0x4664b8,
    cl: 0x6f86d6,
    cs: 0x1d2a70,
    sea: 0x16225f,
    glint: 0x9db4ff,
    sun: 0x9fb2ff,
    si: 0.95,
    amb: 0x7f84dc,
    ai: 1.75,
    fog: 0x32479a,
    glow: 0x8fa6ff,
  },
];

/* ---------- painted clouds: heaps of spheres, lit per pixel, then pushed towards two tones ----------
   red channel is how lit, alpha is coverage */
function paintCloud(seed, W, H, lobes) {
  const r = rng(seed),
    balls = [];
  const noise = (() => {
    const N = 64,
      v = Float32Array.from({ length: N * N }, () => r());
    return (x, y) => {
      const xi = Math.floor(x),
        yi = Math.floor(y),
        fx = x - xi,
        fy = y - yi,
        a = fx * fx * (3 - 2 * fx),
        b = fy * fy * (3 - 2 * fy),
        q = (i, j) => v[(j & 63) * N + (i & 63)];
      return lerp(lerp(q(xi, yi), q(xi + 1, yi), a), lerp(q(xi, yi + 1), q(xi + 1, yi + 1), a), b);
    };
  })();
  const puff = (x, y, z, q, depth, px, py, pq) => {
    balls.push([x, y, z, q, px, py, pq]);
    if (!depth) return;
    for (let i = 0, n = depth === 2 ? 11 : 7; i < n; i++) {
      const a = -Math.PI * (r() * 1.16 - 0.08),
        e = r() * 1.1,
        d = q * (0.72 + r() * 0.2),
        k = q * (0.3 + r() * 0.24);
      puff(
        x + Math.cos(a) * Math.cos(e) * d,
        y + Math.sin(a) * Math.cos(e) * d,
        z + Math.sin(e) * d * 0.8,
        k,
        depth - 1,
        x,
        y,
        q,
      );
    }
  };
  lobes.forEach(([x, y, q]) => puff(x * W, y * H, 0, q * H, 2, x * W, y * H + q * H * 0.4, q * H * 1.5));
  const deep = new Float32Array(W * H).fill(-1e9),
    lit = new Float32Array(W * H),
    cov = new Float32Array(W * H);
  const LX = 0.5,
    LY = -0.74,
    LZ = 0.45;
  for (const [bx, by, bz, q, px, py, pq] of balls) {
    const x0 = Math.max(0, Math.floor(bx - q * 1.2)),
      x1 = Math.min(W - 1, Math.ceil(bx + q * 1.2)),
      y0 = Math.max(0, Math.floor(by - q * 1.2)),
      y1 = Math.min(H - 1, Math.ceil(by + q * 1.2));
    for (let y = y0; y <= y1; y++)
      for (let x = x0; x <= x1; x++) {
        // wobble the edge so no puff is a true circle
        const w = 1 + (noise(x * 0.045, y * 0.045) - 0.5) * 0.34 + (noise(x * 0.13 + 9, y * 0.13) - 0.5) * 0.16;
        const nx = (x - bx) / (q * w),
          ny = (y - by) / (q * w),
          d = nx * nx + ny * ny;
        if (d >= 1) continue;
        const nz = Math.sqrt(1 - d),
          h = bz + nz * q,
          i = y * W + x;
        cov[i] = Math.max(cov[i], Math.min(1, (1 - Math.sqrt(d)) * q * 0.6));
        if (h <= deep[i]) continue;
        deep[i] = h;
        const gx = clamp((x - px) / pq, -1, 1),
          gy = clamp((y - py) / pq, -1, 1); // the big form underneath
        const small = nx * LX + ny * LY + nz * LZ,
          big = gx * LX + gy * LY + 0.3;
        lit[i] =
          small * 0.5 +
          big * 0.62 +
          (noise(x * 0.03 + 30, y * 0.03) - 0.5) * 0.22 +
          0.1 -
          Math.max(0, y / H - 0.5) * 0.35;
      }
  }
  const c = document.createElement("canvas");
  c.width = W;
  c.height = H;
  const g = c.getContext("2d"),
    im = g.createImageData(W, H);
  for (let i = 0; i < W * H; i++) {
    const v = lit[i],
      tone = smooth(0.02, 0.16, v) * 0.42 + smooth(0.24, 0.36, v) * 0.4 + smooth(0.3, 0.9, v) * 0.18,
      y = Math.floor(i / W) / H;
    im.data[i * 4] = im.data[i * 4 + 1] = im.data[i * 4 + 2] = 255 * tone;
    im.data[i * 4 + 3] = 255 * cov[i] * (1 - smooth(0.72, 0.97, y + (noise((i % W) * 0.02, 5) - 0.5) * 0.1));
  }
  g.putImageData(im, 0, 0);
  const t = new THREE.CanvasTexture(c);
  t.anisotropy = 4;
  t.premultiplyAlpha = false;
  return t;
}

/* ---------- painted signs ---------- */
function sign(
  text,
  w,
  h,
  { bg = "#fff", fg = "#18204a", edge = "#18204a", vertical = false, size = 0.62, round = 0, draw } = {},
) {
  const S = 512 / Math.max(w, h),
    W = Math.round(w * S),
    H = Math.round(h * S);
  const c = document.createElement("canvas");
  c.width = W;
  c.height = H;
  const g = c.getContext("2d");
  g.fillStyle = bg;
  g.beginPath();
  g.roundRect(0, 0, W, H, round * Math.min(W, H));
  g.fill();
  if (edge) {
    g.strokeStyle = edge;
    g.lineWidth = 8;
    g.beginPath();
    g.roundRect(4, 4, W - 8, H - 8, round * Math.min(W, H));
    g.stroke();
  }
  g.fillStyle = fg;
  g.textAlign = "center";
  g.textBaseline = "middle";
  if (draw) draw(g, W, H);
  else {
    const lines = vertical ? [...text] : text.split("\n");
    const lh = (H * 0.88) / lines.length;
    let px = lh * (vertical ? 0.86 : size * 1.25);
    g.font = `${px}px ${DISPLAY}`;
    const wide = Math.max(...lines.map((l) => g.measureText(l).width));
    if (wide > W * 0.86) {
      px *= (W * 0.86) / wide;
      g.font = `${px}px ${DISPLAY}`;
    }
    lines.forEach((l, i) => g.fillText(l, W / 2, H * 0.06 + lh * (i + 0.5) + px * 0.04));
  }
  const t = new THREE.CanvasTexture(c);
  t.colorSpace = THREE.SRGBColorSpace;
  t.anisotropy = 8;
  return new THREE.Mesh(new THREE.PlaneGeometry(w, h), new THREE.MeshBasicMaterial({ map: t, transparent: round > 0 }));
}

/* ====================================================================== */
// hand the browser a frame, so the loading screen keeps moving while the town goes up
const breathe = () => new Promise((r) => requestAnimationFrame(() => setTimeout(r)));
/* for long jobs: hands the thread back once this frame's share is used up */
let shareFrom = 0;
const share = async () => {
  if (performance.now() - shareFrom > 9) {
    await breathe();
    shareFrom = performance.now();
  }
};

export async function createTown({
  canvas,
  progress,
  reduce,
  urls,
  projects = [],
  onScore,
  onSound = () => {},
  onEnv = () => {},
  onSay = () => {},
  onJob = () => {},
  onLoad = () => {},
}) {
  const renderer = new THREE.WebGLRenderer({ canvas, antialias: true, powerPreference: "high-performance" });
  renderer.debug.checkShaderErrors = false; // asking for errors makes the page wait on every shader
  /* phones: a lighter shadow filter, shadows redrawn every other frame, and in the open town a nearer horizon */
  const touch = matchMedia("(pointer:coarse)").matches,
    FAR = 175;
  renderer.shadowMap.enabled = true;
  renderer.shadowMap.type = touch ? THREE.PCFShadowMap : THREE.PCFSoftShadowMap;
  renderer.shadowMap.autoUpdate = !touch;
  const scene = new THREE.Scene();
  scene.fog = new THREE.Fog(0xa9dcfb, 46, 300);
  const camera = new THREE.PerspectiveCamera(35, 1, 0.5, 600);
  scene.add(camera);

  await breathe();
  /* materials */
  const steps = new Uint8Array([70, 70, 70, 70, 70, 255, 255, 255]);
  const ramp = new THREE.DataTexture(steps, 8, 1, THREE.RedFormat);
  ramp.minFilter = ramp.magFilter = THREE.NearestFilter;
  ramp.needsUpdate = true;
  const toon = new THREE.MeshToonMaterial({ vertexColors: true, gradientMap: ramp });
  toon.onBeforeCompile = (sh) => {
    sh.uniforms.time = U.time;
    sh.vertexShader =
      "attribute float sway; uniform float time;\n" +
      sh.vertexShader.replace(
        "#include <begin_vertex>",
        `#include <begin_vertex>\n transformed.x += sin(time*1.7 + position.x*.45 + position.z*.6)*sway + sin(time*3.9 + position.x*1.3)*sway*.35;`,
      );
  };
  const ink = new THREE.ShaderMaterial({
    side: THREE.BackSide,
    uniforms: { ink: { value: raw(0x18204a) }, time: { value: 0 } },
    vertexShader: `attribute vec3 onormal; attribute float sway; uniform float time; void main(){ vec3 q = position; q.x += sin(time*1.7 + position.x*.45 + position.z*.6)*sway + sin(time*3.9 + position.x*1.3)*sway*.35; vec4 p = modelViewMatrix*vec4(q,1.); vec3 n = normalize(normalMatrix*onormal); p.xyz += n*clamp(-p.z*.00165,.008,.07); gl_Position = projectionMatrix*p; }`,
    fragmentShader: `uniform vec3 ink; void main(){ gl_FragColor = vec4(ink,1.); }`,
  });

  /* light */
  const sun = new THREE.DirectionalLight(0xffffff, 2);
  sun.castShadow = true;
  const shadowSize = Math.min(innerWidth, innerHeight) > 600 ? 4096 : 2048;
  sun.shadow.mapSize.setScalar(shadowSize);
  sun.shadow.bias = -0.0012;
  sun.shadow.normalBias = 0.03;
  Object.assign(sun.shadow.camera, { left: -26, right: 26, top: 20, bottom: -16, near: 1, far: 110 });
  const amb = new THREE.AmbientLight(0xffffff, 1);
  scene.add(sun, sun.target, amb);

  /* sky */
  const U = {
    top: { value: new THREE.Color() },
    mid: { value: new THREE.Color() },
    low: { value: new THREE.Color() },
    glow: { value: new THREE.Color() },
    night: { value: 0 },
    time: { value: 0 },
    orb: { value: new THREE.Vector3(0.62, 0.3, -0.72).normalize() }, // where the glow is; play mode moves it
    disc: { value: new THREE.Vector4(0, 0, 0, 0) }, // play mode only: colour of the sun or moon, and its size
  };
  const ORB = U.orb.value.clone();
  const sky = new THREE.Mesh(
    new THREE.SphereGeometry(400, 32, 24),
    new THREE.ShaderMaterial({
      side: THREE.BackSide,
      depthWrite: false,
      fog: false,
      uniforms: U,
      vertexShader: `varying vec3 d; void main(){ d = position; gl_Position = projectionMatrix*modelViewMatrix*vec4(position,1.); }`,
      fragmentShader: `uniform vec3 top,mid,low,glow,orb; uniform vec4 disc; uniform float night,time; varying vec3 d;
      float h(vec2 p){ return fract(sin(dot(p,vec2(127.1,311.7)))*43758.5453); }
      void main(){ vec3 v = normalize(d); float y = v.y;
        vec3 c = mix(low, mid, smoothstep(-.02,.2,y)); c = mix(c, top, smoothstep(.14,.5,y));
        float s = max(dot(v, orb),0.); c = mix(c, glow, pow(s,14.)*.42*(1.-night));
        vec2 g = vec2(atan(v.x,-v.z)*70., y*78.); vec2 f = fract(g)-.5; float r = h(floor(g));
        float st = step(.9,r)*smoothstep(.16*r,.0,length(f+vec2(h(floor(g)+3.)-.5,h(floor(g)+7.)-.5)*.6));
        c += st*night*smoothstep(.02,.2,y)*(.65+.35*sin(time*2.+r*90.));
        if (disc.w > 0.) { float a = distance(v, orb)/disc.w; // a flat disc in two rings of haze
          vec3 face = disc.rgb*(1. - .1*smoothstep(.75,.95,night)*(step(distance(v, orb + disc.w*vec3(0.,.3,-.32)), disc.w*.26) + step(distance(v, orb + disc.w*vec3(0.,-.28,.2)), disc.w*.36)));
          c = mix(c, disc.rgb, (1.-.45*night)*(.16*smoothstep(2.9,2.8,a) + .2*smoothstep(1.75,1.68,a))); c = mix(c, face, smoothstep(1.02,.98,a)); }
        gl_FragColor = vec4(c,1.); }`,
    }),
  );
  sky.renderOrder = -10;
  sky.frustumCulled = false;
  scene.add(sky);

  /* clouds */
  const cu = { cl: { value: new THREE.Color() }, cs: { value: new THREE.Color() } };
  const tex = [];
  for (const args of [
    [
      7,
      768,
      768,
      [
        [0.5, 0.72, 0.17],
        [0.36, 0.74, 0.13],
        [0.66, 0.75, 0.13],
        [0.52, 0.52, 0.16],
        [0.42, 0.4, 0.12],
        [0.6, 0.36, 0.12],
        [0.5, 0.25, 0.09],
        [0.24, 0.8, 0.08],
        [0.79, 0.81, 0.08],
      ],
    ],
    [
      21,
      1024,
      512,
      [
        [0.5, 0.62, 0.24],
        [0.34, 0.68, 0.2],
        [0.67, 0.68, 0.19],
        [0.2, 0.76, 0.12],
        [0.82, 0.76, 0.11],
        [0.56, 0.42, 0.16],
      ],
    ],
    [
      40,
      768,
      288,
      [
        [0.3, 0.66, 0.2],
        [0.5, 0.6, 0.24],
        [0.7, 0.68, 0.18],
        [0.14, 0.75, 0.12],
        [0.86, 0.76, 0.11],
      ],
    ],
  ]) {
    await breathe();
    tex.push(paintCloud(...args));
  }
  const clouds = [];
  // [texture, x, y (underside), z, width, how much it drifts with the camera]
  [
    [0, 34, -8, -205, 104, 0.93],
    [0, -74, -14, -215, 78, 0.94],
    [1, -28, -6, -200, 96, 0.92],
    [1, 104, -4, -210, 100, 0.93],
    [2, 6, 58, -225, 58, 0.95],
    [0, 176, -10, -205, 96, 0.92],
    [1, 240, -5, -200, 100, 0.92],
    [2, 128, 56, -215, 70, 0.94],
    [2, 214, 66, -215, 62, 0.94],
    [1, -128, -4, -200, 96, 0.93],
    [2, 14, 3, -128, 58, 0.86],
    [2, -52, 1, -130, 46, 0.86],
  ].forEach(([i, x, y, z, w, k], n) => {
    const im = tex[i].image,
      h = (w * im.height) / im.width;
    const m = new THREE.Mesh(
      new THREE.PlaneGeometry(w, h),
      new THREE.ShaderMaterial({
        transparent: true,
        depthWrite: false,
        uniforms: { map: { value: tex[i] }, ...cu },
        vertexShader: `varying vec2 u; void main(){ u = uv; gl_Position = projectionMatrix*modelViewMatrix*vec4(position,1.); }`,
        fragmentShader: `uniform sampler2D map; uniform vec3 cl,cs; varying vec2 u; void main(){ vec4 t = texture2D(map,u); float a = t.a; if(a<.01) discard; gl_FragColor = vec4(mix(cs,cl,t.r),a); }`,
      }),
    );
    m.position.set(x, y + h / 2, z);
    if (n % 2) m.scale.x = -1;
    m.material.side = THREE.DoubleSide;
    clouds.push({ m, x, k: k - 0.38 });
    scene.add(m);
  });

  await breathe();
  /* name in the sky: scrolls like text, but the town and the nearer clouds pass in front of it */
  const name = (() => {
    const c = document.createElement("canvas"),
      g = c.getContext("2d");
    c.width = 2048;
    c.height = 1024;
    const f = `430px ${DISPLAY}`;
    g.font = f;
    const w = Math.max(g.measureText("HILMY").width, g.measureText("HAFIZH").width);
    c.width = Math.ceil(w + 90);
    g.font = f;
    g.textBaseline = "alphabetic";
    g.lineJoin = "round";
    [
      ["HILMY", 420],
      ["HAFIZH", 890],
    ].forEach(([t, y]) => {
      g.strokeStyle = "#18204a";
      g.lineWidth = 56;
      g.strokeText(t, 45, y);
    });
    [
      ["HILMY", 420],
      ["HAFIZH", 890],
    ].forEach(([t, y]) => {
      g.fillStyle = "#fff";
      g.fillText(t, 45, y);
    });
    const t = new THREE.CanvasTexture(c);
    t.anisotropy = 8;
    t.colorSpace = THREE.SRGBColorSpace;
    const m = new THREE.Mesh(
      new THREE.PlaneGeometry(c.width / c.height, 1),
      new THREE.MeshBasicMaterial({ map: t, transparent: true, depthWrite: false, fog: false }),
    );
    m.userData.ar = c.width / c.height;
    camera.add(m);
    return m;
  })();

  await breathe();
  /* sea */
  const su = {
    sea: { value: new THREE.Color() },
    glint: { value: new THREE.Color() },
    fogc: { value: new THREE.Color() },
    time: U.time,
  };
  const sea = new THREE.Mesh(
    new THREE.PlaneGeometry(900, 330),
    new THREE.ShaderMaterial({
      uniforms: su,
      vertexShader: `varying vec3 w; void main(){ vec4 p = modelMatrix*vec4(position,1.); w = p.xyz; gl_Position = projectionMatrix*viewMatrix*p; }`,
      fragmentShader: `uniform vec3 sea,glint,fogc; uniform float time; varying vec3 w;
      float h(vec2 p){ return fract(sin(dot(p,vec2(127.1,311.7)))*43758.5453); }
      void main(){ float far = smoothstep(35.,330.,distance(cameraPosition.xz, w.xz)); vec3 c = mix(sea, fogc, far*.62);
        vec2 g = vec2(w.x*.35, w.z*.9); g.x += h(vec2(floor(g.y),1.))*9.; vec2 id = floor(g); float r = h(id);
        float tw = step(.55, sin(time*1.6 + r*40.)); vec2 f = abs(fract(g)-.5);
        c = mix(c, glint, step(.8,r)*tw*step(f.y,.24)*step(f.x,.46*r)*.85);
        gl_FragColor = vec4(c,1.); }`,
    }),
  );
  sea.rotation.x = -Math.PI / 2;
  sea.position.set(60, -2.2, -181);
  scene.add(sea);

  /* ---------- the town ---------- */
  let T = new Batch(),
    G = new Batch(T.faces),
    panes = []; // T has outlines, G does not
  const C = {
    road: 0x737b98,
    line: 0xf4f6ff,
    walk: 0xc9cede,
    curb: 0xe6e9f4,
    grass: 0x6fc24a,
    grass2: 0x4fa63f,
    leaf: 0x3f9a3d,
    leaf2: 0x62bb45,
    trunk: 0x8a5a3c,
    pole: 0xaab0c0,
    dark: 0x343b63,
    metal: 0x98a4bd,
    wood: 0xb97a45,
    cream: 0xfff0cf,
    white: 0xfbfcff,
    red: 0xe2452f,
    yellow: 0xffc928,
    navy: 0x26367f,
    concrete: 0xc3c9da,
  };
  let signs = new THREE.Group();
  scene.add(signs);
  const put = (m, x, y, z, ry = 0) => {
    m.position.set(x, y, z);
    m.rotation.y = ry;
    signs.add(m);
    return m;
  };
  const pane = (x, y, z, w, h, dir = 1) => panes.push([x, y, z, w, h, dir]);
  /* What the cat bumps into or can stand on: [x, z, width, depth, height]. Leaves only matter to the camera. */
  const solid = [],
    leaves = [];
  let turned = false;
  const wx = (x) => (turned ? -x : x),
    wz = (z) => (turned ? 8.9 - z : z);
  const block = (x, z, w, d, h) => solid.push([wx(x), wz(z), w, d, h]);
  const winBack = (x, y, z, w, h) => {
    box(T, x, y - 0.1, z, w + 0.24, h + 0.2, 0.14, C.white);
    pane(x, y + h / 2, z - 0.08, w, h, -1);
  };
  const win = (x, y, z, w, h, frame = C.white, bars = 1) => {
    // framed window, y at the sill
    box(T, x, y - 0.1, z, w + 0.24, h + 0.2, 0.14, frame);
    pane(x, y + h / 2, z + 0.08, w, h);
    for (let i = 1; i <= bars; i++) box(G, x - w / 2 + (w * i) / (bars + 1), y, z + 0.1, 0.07, h, 0.04, frame);
  };
  let lampAt = [];

  await breathe();
  // ground
  box(G, 60, -0.3, 4.6, 420, 0.3, 8.4, C.road);
  box(G, 60, -0.3, -0.6, 420, 0.42, 2, C.walk);
  box(T, 60, -0.3, 0.5, 420, 0.44, 0.22, C.curb);
  box(G, 60, -0.3, 24, 420, 0.42, 30.6, C.walk);
  box(T, 60, -0.3, 8.8, 420, 0.44, 0.22, C.curb);
  box(G, 60, -0.35, -5.2, 420, 0.4, 7.4, C.grass);
  box(G, 60, -0.5, TRACK_Z, 420, 0.52, 4.4, 0xb3a596);
  box(G, 60, -0.4, 1, 420, 0.405, 0.12, C.line);
  box(G, 60, -0.4, 8.2, 420, 0.405, 0.12, C.line);
  for (let x = -60; x < 190; x += 5) box(G, x, -0.4, 4.6, 2.4, 0.405, 0.14, C.line);
  for (let x = -70; x < 190; x += 0.9) box(G, x, 0, TRACK_Z, 0.28, 0.1, 2.6, 0x7a6354);
  [-0.75, 0.75].forEach((z) => box(G, 60, 0.1, TRACK_Z + z, 420, 0.14, 0.1, 0xdfe6f5));
  // sea wall on the open stretch
  box(T, -40, -0.2, -14.2, 108, 1.25, 0.5, C.concrete);
  box(T, -40, 1.02, -14.2, 108, 0.16, 0.76, C.curb);
  box(G, -40, -3, -15.4, 110, 3, 2, 0x9aa3bd);
  for (let x = -92; x < 14; x += 6) box(G, x, 0.1, -13.93, 0.08, 0.9, 0.04, 0x9aa3bd);
  // land behind the shops
  box(G, 109, -2.4, -46, 190, 2.4, 64, C.grass2);

  const R = rng(11);
  const tree = (x, z, s, y = 0, c1 = C.leaf, c2 = C.leaf2, b = T) => {
    cyl(b, x, y, z, 0.16 * s, 1.7 * s, C.trunk);
    block(x, z, 0.34 * s, 0.34 * s, y + 3);
    leaves.push([wx(x), y + 2.6 * s, wz(z), 1.75 * s]);
    b.sway = 0.06 * s;
    ball(b, x, y + 2.5 * s, z, 1.15 * s, c1);
    ball(b, x - 0.8 * s, y + 2.1 * s, z + 0.2 * s, 0.8 * s, c1);
    ball(b, x + 0.85 * s, y + 2.2 * s, z + 0.1 * s, 0.82 * s, c1);
    ball(b, x + 0.2 * s, y + 3.2 * s, z + 0.2 * s, 0.8 * s, c2);
    ball(b, x - 0.45 * s, y + 2.8 * s, z + 0.65 * s, 0.55 * s, c2);
    ball(b, x + 0.65 * s, y + 2.65 * s, z + 0.6 * s, 0.5 * s, c2);
    b.sway = 0;
  };
  const bush = (x, z, s, c = C.leaf2, y = 0.1) => {
    ball(T, x, y + 0.3 * s, z, 0.5 * s, c);
    ball(T, x + 0.5 * s, y + 0.22 * s, z + 0.08, 0.38 * s, c);
    ball(T, x - 0.48 * s, y + 0.2 * s, z + 0.05, 0.36 * s, c);
  };
  const flower = (x, z, h) => {
    // sunflower
    G.sway = 0.1;
    G.grow = true;
    cyl(G, x, 0, z, 0.035, h, 0x3f8c3a);
    G.grow = false;
    G.sway = 0.05;
    ball(G, x + 0.14, h * 0.5, z, 0.15, C.leaf2, 0.35);
    ball(G, x - 0.14, h * 0.35, z, 0.15, C.leaf2, 0.35);
    G.sway = 0;
    T.sway = 0.1;
    T.add(CYL, C.yellow, M(x, h, z + 0.05, Math.PI / 2 - 0.12, 0, 0, 0.26, 0.06, 0.26));
    T.add(CYL, 0x7b4a26, M(x, h, z + 0.1, Math.PI / 2 - 0.12, 0, 0, 0.13, 0.06, 0.13));
    T.sway = 0;
  };
  const hydrangea = (x, z, s) => {
    bush(x, z, s, C.leaf);
    [
      [-0.4, 0.5, 0],
      [0.1, 0.62, 1],
      [0.5, 0.42, 2],
      [-0.1, 0.36, 1],
      [0.32, 0.3, 0],
    ].forEach(([a, h, k]) =>
      ball(T, x + a * s, h * s + 0.08, z + 0.4 * s, 0.17 * s, [0x6f7ff0, 0xa78bf5, 0x7fb8ff][k]),
    );
  };

  // hills, with tree tops along them. Backdrop for the page; play mode has hills you can climb.
  const HB = new Batch();
  [
    [66, -70, 34, 12],
    [104, -78, 42, 17],
    [146, -68, 36, 12],
    [180, -80, 44, 18],
    [44, -84, 26, 9],
  ].forEach(([x, z, r, h], i) => {
    ball(HB, x, -3, z, r, i % 2 ? 0x3f9558 : 0x4da75a, h / r, 1, 0.5);
    for (let k = 0; k < 46; k++) {
      const a = (R() * 2 - 1) * 0.9,
        d = R() * 0.75;
      const y = h * Math.sqrt(Math.max(0, 1 - a * a - d * d)) - 3;
      const q = 1.5 + R() * 2;
      ball(HB, x + a * r, y + q * 0.2, z + d * r * 0.5, q, [0x3b9150, 0x57b257, 0x2f8250][k % 3], 0.85);
    }
  });
  // the near pavement: only a phone held upright looks down on this much of it
  const paving = (() => {
    const b = new Batch(),
      joint = 0xb7bed3;
    for (let x = -44; x < 152; x += 2.6) box(b, x, 0.12, 17, 0.07, 0.012, 16, joint);
    for (let z = 11.6; z < 25; z += 2.6) box(b, 54, 0.12, z, 200, 0.012, 0.07, joint);
    box(b, 54, 0.12, 9.9, 200, 0.02, 0.9, 0xdccb9c);
    for (let x = -44; x < 152; x += 0.9) box(b, x, 0.14, 9.9, 0.12, 0.02, 0.9, 0xc9b684);
    return b.build(toon, null, { cast: false });
  })();
  scene.add(paving);
  const farHills = HB.build(toon, null, { cast: false });
  scene.add(farHills);
  // islands on the horizon
  [
    [-58, -205, 22, 6],
    [-30, -212, 14, 3.4],
    [2, -230, 30, 7],
  ].forEach(([x, z, r, h]) => ball(G, x, -3, z, r, 0x5fa6b8, h / r, 1, 0.4));

  await breathe();
  // houses across the track
  const roofs = [0x4a62b5, 0xc7573f, 0x3f7f86, 0x7d5f9c, 0x5a6b94],
    walls = [0xfff2d8, 0xe9f0fb, 0xffe0cf, 0xe3f1dd];
  for (let x = 20, i = 0; x < 168; x += 7.4 + R() * 3, i++) {
    const z = -18 - R() * 3,
      w = 5.4 + R() * 1.6,
      h = 3.4 + (i % 3) * 1.2,
      d = 5;
    box(T, x, 0, z, w, h, d, walls[i % 4]);
    roof(T, x, h, z, w + 0.9, 1.9, d + 1, roofs[i % 5], i % 2);
    win(x - 1.3, h - 2, z + d / 2, 1.1, 1.1, C.white, 1);
    win(x + 1.3, h - 2, z + d / 2, 1.1, 1.1, C.white, 1);
    block(x, z, w, d, h + 1);
    winBack(x - 1.3, h - 2, z - d / 2, 1.1, 1.1);
    winBack(x + 1.3, h - 2, z - d / 2, 1.1, 1.1);
    if (i % 2) tree(x + w / 2 + 1.2, z + 1.8, 1.2);
    const z2 = -30 - R() * 5;
    box(T, x + 3, 0, z2, w, h + 2.6, d, walls[(i + 2) % 4]);
    roof(T, x + 3, h + 2.6, z2, w + 0.8, 2, d + 1, roofs[(i + 3) % 5], (i + 1) % 2);
    block(x + 3, z2, w, d, h + 3.6);
    winBack(x + 1.7, h, z2 - d / 2, 1.1, 1.1);
    winBack(x + 4.3, h, z2 - d / 2, 1.1, 1.1);
    win(x + 1.7, h + 0.4, z2 + d / 2, 1.1, 1.1);
    win(x + 4.3, h + 0.4, z2 + d / 2, 1.1, 1.1);
  }

  await breathe();
  // power poles and sagging wires
  const wire = (a, b, sag, r = 0.022) => {
    const mid = a.clone().add(b).multiplyScalar(0.5);
    mid.y -= sag;
    G.add(new THREE.TubeGeometry(new THREE.QuadraticBezierCurve3(a, mid, b), 12, r, 4), C.dark);
  };
  const poles = [-38, -20.5, -4.5, 15.5, 32, 48, 64, 80, 96, 113];
  poles.forEach((x, i) => {
    const z = -0.9,
      H = 10.4;
    cyl(T, x, 0, z, 0.17, H, C.pole);
    box(T, x, H - 1.1, z, 2.6, 0.16, 0.16, C.metal);
    box(T, x, H - 2.2, z, 2, 0.14, 0.14, C.metal);
    [-1.15, -0.45, 0.45, 1.15].forEach((o) => cyl(T, x + o, H - 0.94, z, 0.07, 0.24, C.white));
    if (i % 2) {
      cyl(T, x + 0.52, H - 4, z, 0.3, 1, C.metal);
    }
    for (let k = 0; k < 5; k++) box(G, x, 2.4 + k * 1.1, z + 0.2, 0.5, 0.05, 0.05, C.dark);
    box(G, x, 1, z, 0.36, 0.8, 0.36, C.yellow);
    box(G, x, 1.2, z, 0.37, 0.16, 0.37, C.dark);
    box(G, x, 1.52, z, 0.37, 0.16, 0.37, C.dark);
    if (i < poles.length - 1)
      [
        [-0.7, 1.1],
        [-0.7, 0.9],
        [-1.8, 1.4],
        [-3, 1.7],
      ].forEach(([y, s], k) =>
        wire(
          new THREE.Vector3(x, H + y + (k ? 0 : 0.3), z + (k - 1) * 0.22),
          new THREE.Vector3(poles[i + 1], H + y + (k ? 0 : 0.3), z + (k - 1) * 0.22),
          s,
        ),
      );
    // street lamp
    box(T, x, 5.6, z + 0.8, 0.1, 0.1, 1.7, C.metal);
    box(T, x, 5.42, z + 1.6, 0.34, 0.16, 0.8, C.white);
    lampAt.push([x, 5.3, z + 1.6, 3.4]);
  });

  await breathe();
  // the crossing
  const CX = -1;
  box(G, CX, -0.38, -6.6, 5, 0.5, 14.6, C.road);
  box(G, CX, 0.1, TRACK_Z, 5, 0.12, 3.4, 0x8b7f86);
  [-2.3, 2.3].forEach((o) => box(G, CX + o, -0.36, -5, 0.12, 0.49, 8.6, C.line));
  box(G, CX, -0.36, -3.4, 4.4, 0.49, 0.34, C.line);
  const blink = [];
  const stripes = (x, y, z, h, n, w = 0.22) => {
    for (let i = 0; i < n; i++) box(T, x, y + (h * i) / n, z, w, h / n, w, i % 2 ? C.dark : C.yellow);
  };
  [
    [CX + 3.2, -8, 1],
    [CX - 3.2, -13.4, -1],
  ].forEach(([x, z]) => {
    stripes(x, 0, z, 4.7, 9);
    box(T, x, 3.95, z + 0.16, 2, 0.3, 0.08, C.yellow, 0, 0, 0.62);
    box(T, x, 3.95, z + 0.2, 2, 0.3, 0.08, C.yellow, 0, 0, -0.62);
    box(G, x, 4.05, z + 0.26, 0.5, 0.1, 0.02, C.dark, 0, 0, 0.62);
    box(G, x, 4.05, z + 0.27, 0.5, 0.1, 0.02, C.dark, 0, 0, -0.62);
    box(T, x, 2.85, z + 0.1, 1.7, 0.5, 0.2, C.dark);
    [-0.55, 0.55].forEach((o, k) => {
      const m = new THREE.Mesh(new THREE.CircleGeometry(0.2, 20), new THREE.MeshBasicMaterial({ color: 0x7a1f1a }));
      m.position.set(x + o, 3.1, z + 0.215);
      scene.add(m);
      blink.push([m, k]);
    });
  });
  const arm = new THREE.Group();
  {
    const b = new Batch();
    for (let i = 0; i < 9; i++) box(b, -0.35 - i * 0.62, -0.06, 0, 0.62, 0.13, 0.1, i % 2 ? C.dark : C.yellow);
    arm.add(b.build(toon, ink));
  }
  arm.position.set(CX + 3.05, 1.15, -7.7);
  scene.add(arm);
  box(T, CX + 3.2, 0, -7.7, 0.5, 1.35, 0.5, C.yellow);
  put(
    sign("止まれ", 1.5, 1.3, {
      draw: (g, W, H) => {
        g.clearRect(0, 0, W, H);
        g.beginPath();
        g.moveTo(10, 14);
        g.lineTo(W - 10, 14);
        g.lineTo(W / 2, H - 10);
        g.closePath();
        g.fillStyle = "#e2452f";
        g.fill();
        g.lineWidth = 14;
        g.strokeStyle = "#fff";
        g.lineJoin = "round";
        g.stroke();
        g.fillStyle = "#fff";
        g.font = `${H * 0.23}px ${DISPLAY}`;
        g.fillText("止まれ", W / 2, H * 0.3);
      },
      round: 0.01,
    }),
    CX - 2.3,
    3.1,
    -1.5,
  );
  cyl(T, CX - 2.3, 0, -1.62, 0.07, 3.8, C.metal);
  block(CX - 2.3, -1.6, 0.14, 0.14, 4);
  {
    const t = new THREE.Shape();
    t.moveTo(-0.7, 0.6);
    t.lineTo(0.7, 0.6);
    t.lineTo(0, -0.6);
    t.closePath();
    const m = new THREE.Mesh(new THREE.ShapeGeometry(t), new THREE.MeshBasicMaterial({ color: 0x8c96b4 }));
    m.rotation.y = Math.PI;
    m.position.set(CX - 2.3, 3.1, -1.51);
    scene.add(m);
  }

  // open stretch: rail, flowers, bench, bus stop feel
  for (let x = -60; x < 13; x += 3.1) {
    if (Math.abs(x - CX) < 3.6) continue;
    box(T, x, 0, -8.2, 0.14, 1, 0.14, C.white);
  }
  [
    [-34, 57],
    [8, 11],
  ].forEach(([x, w]) => {
    box(T, x, 0.82, -8.2, w, 0.1, 0.1, C.white);
    box(T, x, 0.42, -8.2, w, 0.1, 0.1, C.white);
  });
  for (let i = 0; i < 26; i++) flower(4.5 + R() * 9, -3 - R() * 3.6, 1.2 + R() * 0.9);
  for (let i = 0; i < 12; i++) flower(-31.5 + R() * 8, -4 - R() * 3, 1.1 + R() * 0.8);
  for (let x = -33; x < -21; x += 1.5) hydrangea(x, -2.6 - (x % 2) * 0.2, 1.25);
  [
    [-12, -4],
    [-9, -5.4],
    [-14.5, -5],
  ].forEach(([x, z]) => bush(x, z, 1.2));
  hydrangea(-6.6, -2.7, 1.1);
  hydrangea(-8.2, -2.9, 1.3);
  tree(15, -5.4, 1.7);

  const vending = (x, z, c = C.red) => {
    box(T, x, 0.1, z, 1.15, 2.1, 0.9, c);
    pane(x, 1.65, z + 0.47, 0.92, 0.78);
    for (let r = 0; r < 2; r++)
      for (let k = 0; k < 5; k++)
        box(
          G,
          x - 0.34 + k * 0.17,
          1.32 + r * 0.37,
          z + 0.48,
          0.1,
          0.24,
          0.04,
          [C.red, C.yellow, 0x2fa56a, C.navy, 0xf58ab0][(k + r * 2) % 5],
        );
    box(G, x, 0.45, z + 0.46, 0.8, 0.26, 0.03, C.dark);
    box(G, x + 0.3, 0.95, z + 0.46, 0.16, 0.2, 0.03, C.white);
    lampAt.push([x, 1.5, z + 1, 2.2]);
  };
  vending(-23.5, -0.95, 0x2d6fe0);
  vending(-22.2, -0.95);
  const bench = (x) => {
    box(T, x, 0.5, -1.1, 2.2, 0.12, 0.6, C.wood);
    box(T, x, 0.9, -1.4, 2.2, 0.4, 0.1, C.wood);
    [-0.8, 0.8].forEach((o) => box(T, x + o, 0, -1.1, 0.12, 0.5, 0.5, C.metal));
  };
  bench(-26.5);

  await breathe();
  /* ---------- six projects, six buildings ---------- */
  const F = -1.7; // shop fronts
  const shades = []; // awnings the play camera has to stay under or in front of
  const awning = (x, y, w, c1, c2, n = 10, z = F) => {
    shades.push([x, w, z]);
    for (let i = 0; i < n; i++)
      box(T, x - w / 2 + (w * (i + 0.5)) / n, y, z + 0.62, w / n, 0.1, 1.5, i % 2 ? c1 : c2, 0, 0.42);
    for (let i = 0; i < n; i++)
      box(G, x - w / 2 + (w * (i + 0.5)) / n, y - 0.55, z + 1.3, (w / n) * 0.98, 0.32, 0.05, i % 2 ? c1 : c2);
  };
  const pot = (x, z, s = 1) => {
    block(x, z, 0.5 * s, 0.5 * s, 1.25 * s);
    cyl(T, x, 0.1, z, 0.24 * s, 0.4 * s, 0xc9694a);
    ball(T, x, 0.1 + 0.75 * s, z, 0.38 * s, C.leaf);
    ball(T, x + 0.12, 0.1 + 1.02 * s, z + 0.08, 0.26 * s, C.leaf2);
  };
  const ac = (x, y, z) => {
    box(T, x, y, z + 0.25, 1, 0.7, 0.5, C.white);
    T.add(CYL, C.metal, M(x - 0.15, y + 0.35, z + 0.5, Math.PI / 2, 0, 0, 0.26, 0.06, 0.26));
  };
  const door = (x, w, c) => {
    box(T, x, 0.1, F + 0.06, w + 0.24, 2.5, 0.16, c);
    [-1, 1].forEach((s) => pane(x + (s * w) / 4, 1.3, F + 0.15, w / 2 - 0.1, 2.2));
  };
  const lantern = (x, y, z, c = C.red) => {
    ball(T, x, y, z, 0.3, c, 1.2);
    cyl(T, x, y + 0.3, z, 0.14, 0.1, C.dark);
    cyl(T, x, y - 0.4, z, 0.14, 0.1, C.dark);
    lampAt.push([x, y, z + 0.3, 1.6]);
  };

  // 0: the school
  {
    const x = SHOP_X[0],
      z = F - 0.6;
    box(T, x, 0, z - 2.2, 11.4, 7.4, 4.4, C.cream);
    box(T, x, 7.4, z - 2.2, 11.8, 0.4, 4.8, C.white);
    box(T, x, 0, z - 1.9, 3.2, 9, 4.8, 0xfff8e6);
    roof(T, x, 9, z - 1.9, 3.8, 1.3, 5.2, 0x4a62b5, true);
    for (let f = 0; f < 2; f++)
      [-4.55, -2.75, 2.75, 4.55].forEach((o) => win(x + o, 1.2 + f * 3.4, z, 1.4, 1.7, C.white, 1));
    T.add(CYL, C.white, M(x, 8, z + 0.52, Math.PI / 2, 0, 0, 0.78, 0.14, 0.78));
    box(G, x, 8, z + 0.62, 0.08, 0.5, 0.03, C.dark);
    box(G, x + 0.16, 7.95, z + 0.62, 0.4, 0.08, 0.03, C.dark);
    win(x, 4.4, z + 0.5, 1.8, 0.9, C.white, 2);
    put(sign("SEKOLAH DIGITAL\nBISNIS INDONESIA", 5.2, 1.25, { bg: "#1f4fae", fg: "#fff" }), x, 3.6, z + 0.62);
    box(T, x, 2.92, z + 0.5, 5.4, 1.38, 0.2, C.navy);
    box(T, x, 0.1, z + 0.52, 2, 2.5, 0.16, C.navy);
    [-1, 1].forEach((s) => pane(x + s * 0.47, 1.35, z + 0.62, 0.82, 2.1));
    box(T, x - 5.2, 0, F + 1.1, 0.7, 1.9, 0.7, C.concrete);
    put(sign("学校", 0.5, 1.3, { vertical: true }), x - 5.2, 1.1, F + 1.47);
    [-3.6, 3.6].forEach((o) => {
      box(T, x + o, 0, F + 1.1, 2.4, 0.7, 0.2, C.concrete);
      bush(x + o, F + 0.55, 1.1);
      bush(x + o + 0.9, F + 0.5, 0.9);
    });
    cyl(T, x + 4.9, 0, F + 0.5, 0.06, 7.2, C.white);
    box(T, x + 4.15, 6.1, F + 0.5, 1.4, 0.9, 0.04, C.yellow);
  }
  // 1: the cafe
  {
    const x = SHOP_X[1];
    box(T, x, 0, F - 2.4, 8.6, 6.3, 4.8, 0xc8764b);
    box(T, x, 6.3, F - 2.4, 9, 0.35, 5.2, 0x7b4430);
    box(T, x, 3.15, F + 0.05, 8.6, 0.9, 0.2, 0x4b2f2a);
    put(sign("KALIH SIGNATURE", 6.6, 0.74, { bg: "#4b2f2a", fg: "#ffe2ae", edge: null, size: 0.75 }), x, 3.6, F + 0.17);
    [-2.9, 0, 2.9].forEach((o) => win(x + o, 4.55, F, 1.7, 1.15, 0xffe2ae, 1));
    win(x - 1.9, 0.75, F, 3.7, 2, 0x4b2f2a, 2);
    door(x + 2.3, 1.7, 0x4b2f2a);
    awning(x, 3, 8.4, 0x2f7f67, C.white, 12);
    box(T, x + 4.55, 3.4, F + 0.16, 0.7, 2.5, 0.1, C.yellow);
    put(sign("喫茶", 0.62, 2.3, { vertical: true, bg: "#ffc928" }), x + 4.5, 4.65, F + 0.23);
    // cup on the roof
    cyl(T, x - 2.4, 6.65, F - 0.9, 0.85, 1.1, C.white);
    T.add(new THREE.TorusGeometry(0.36, 0.1, 8, 18), C.white, M(x - 1.4, 7.2, F - 0.9));
    cyl(T, x - 2.4, 7.7, F - 0.9, 0.7, 0.08, 0x6b3a22);
    box(T, x - 0.4, 0.1, F + 1.5, 0.8, 1.1, 0.1, C.wood, 0.15, -0.16);
    put(
      sign("コーヒー", 0.64, 0.85, { bg: "#2c4a41", fg: "#fff", size: 0.3 }),
      x - 0.4,
      0.68,
      F + 1.62,
      0.15,
    ).rotation.x = -0.16;
    pot(x + 3.7, F + 0.7, 1.1);
    pot(x - 3.9, F + 0.8);
    [-2.9, -1.7].forEach((o) => {
      cyl(T, x + o, 0.1, F + 1.6, 0.24, 0.55, C.wood);
    });
    cyl(T, x - 2.3, 0.1, F + 1.7, 0.06, 0.9, C.dark);
    cyl(T, x - 2.3, 1, F + 1.7, 0.5, 0.07, C.white);
  }
  await breathe();
  // 2: the restaurant
  {
    const x = SHOP_X[2],
      sand = 0xf6cf8d,
      teal = 0x1f8a8a;
    box(T, x, 0, F - 2.4, 9, 4.9, 4.8, sand);
    box(T, x, 4.9, F - 2.4, 9.4, 0.4, 5.2, teal);
    for (let i = 0; i < 9; i++) box(T, x - 4.2 + i * 1.05, 5.3, F - 0.1, 0.6, 0.5, 0.4, sand);
    box(T, x, 5.3, F - 2.4, 3.6, 0.8, 3.4, sand);
    ball(T, x, 6.1, F - 2.4, 1.65, teal, 1.1);
    cyl(T, x, 7.8, F - 2.4, 0.07, 0.9, C.yellow);
    ball(T, x, 8.7, F - 2.4, 0.17, C.yellow);
    const arch = (cx, w, h) => {
      const s = new THREE.Shape();
      s.moveTo(-w / 2, 0);
      s.lineTo(-w / 2, h * 0.6);
      s.quadraticCurveTo(-w / 2, h * 0.86, 0, h);
      s.quadraticCurveTo(w / 2, h * 0.86, w / 2, h * 0.6);
      s.lineTo(w / 2, 0);
      s.closePath();
      T.add(new THREE.ExtrudeGeometry(s, { depth: 0.16, bevelEnabled: false, curveSegments: 10 }), teal, M(cx, 0.1, F));
      pane(cx, 0.1 + h * 0.36, F + 0.18, w * 0.76, h * 0.62);
    };
    arch(x - 3, 1.9, 2.9);
    arch(x, 2.2, 3.2);
    arch(x + 3, 1.9, 2.9);
    box(T, x, 3.6, F + 0.05, 6.6, 1, 0.24, 0x7c1f2c);
    put(
      sign("NAWWAF & FRIENDS", 6.3, 0.82, { bg: "#7c1f2c", fg: "#ffe2ae", edge: null, size: 0.72 }),
      x,
      4.1,
      F + 0.19,
    );
    [-0.75, 0, 0.75].forEach((o) => box(T, x + o, 2.1, F + 0.3, 0.7, 0.7, 0.05, 0x7c1f2c));
    [-4, -1.6, 1.6, 4].forEach((o) => lantern(x + o, 3.05, F + 0.55, 0xffb13d));
    box(T, x + 4.8, 2.6, F + 0.16, 0.7, 1.9, 0.12, C.white);
    put(sign("食堂", 0.62, 1.75, { vertical: true, fg: "#c43326" }), x + 4.8, 3.55, F + 0.24);
    // delivery scooter
    const sx = x - 3.1,
      sz = F + 1.9;
    [-0.62, 0.62].forEach((o) => {
      T.add(new THREE.TorusGeometry(0.24, 0.1, 8, 18), C.dark, M(sx + o, 0.44, sz));
    });
    box(T, sx - 0.1, 0.48, sz, 1, 0.2, 0.36, C.red);
    box(T, sx - 0.5, 0.66, sz, 0.62, 0.3, 0.36, C.red);
    box(T, sx + 0.52, 0.5, sz, 0.14, 0.95, 0.32, C.red, 0, 0, 0.25);
    box(T, sx + 0.4, 1.42, sz, 0.1, 0.08, 0.7, C.dark);
    box(T, sx - 0.55, 1, sz, 0.7, 0.66, 0.62, C.white);
    put(sign("NF", 0.5, 0.4, { edge: null, fg: "#7c1f2c", size: 0.7 }), sx - 0.55, 1.33, sz + 0.33);
    pot(x + 4.4, F + 0.9, 1.2);
  }
  // 3: the machine shop
  {
    const x = SHOP_X[3],
      st = 0x8fa9cf;
    box(T, x, 0, F - 2.6, 10.4, 4.6, 5.2, st);
    for (let i = 0; i < 26; i++) box(G, x - 5 + i * 0.4, 2.95, F + 0.02, 0.08, 1.65, 0.06, 0x7590ba);
    for (let i = 0; i < 3; i++) {
      const s = new THREE.Shape();
      s.moveTo(0, 0);
      s.lineTo(3.5, 0);
      s.lineTo(3.5, 1.9);
      s.closePath();
      T.add(
        new THREE.ExtrudeGeometry(s, { depth: 5.4, bevelEnabled: false }),
        0x4c669c,
        M(x - 5.25 + i * 3.5, 4.6, F - 5.3),
      );
    }
    box(T, x - 1.7, 0.02, F + 0.02, 5, 3, 0.1, C.dark);
    pane(x - 1.7, 0.85, F + 0.09, 4.7, 1.5);
    for (let i = 0; i < 6; i++) box(T, x - 1.7, 1.7 + i * 0.22, F + 0.12, 4.9, 0.2, 0.1, 0xdbe3f1);
    // machine inside the half-open shutter
    box(T, x - 2.8, 0.1, F + 0.3, 1.3, 0.9, 0.5, 0x2f8f6b);
    cyl(T, x - 2.1, 0.72, F + 0.45, 0.2, 0.7, C.metal, 0, Math.PI / 2);
    box(T, x - 0.9, 0.1, F + 0.3, 0.9, 0.6, 0.5, C.yellow);
    door(x + 3.4, 1.5, 0x4c669c);
    box(T, x, 3.4, F + 0.1, 7.2, 1, 0.2, C.white);
    put(sign("ARASI NUSANTARA", 7, 0.86, { bg: "#fff", fg: "#24469c", edge: null, size: 0.74 }), x, 3.9, F + 0.22);
    // gear
    const gx = x + 4.3,
      gy = 5.2;
    T.add(CYL, C.yellow, M(gx, gy, F + 0.3, Math.PI / 2, 0, 0, 0.8, 0.24, 0.8));
    for (let i = 0; i < 9; i++) {
      const a = (i / 9) * Math.PI * 2;
      T.add(BOX, C.yellow, M(gx + Math.cos(a) * 0.88, gy + Math.sin(a) * 0.88, F + 0.3, 0, 0, a, 0.34, 0.3, 0.24));
    }
    T.add(CYL, C.dark, M(gx, gy, F + 0.34, Math.PI / 2, 0, 0, 0.3, 0.24, 0.3));
    box(T, gx, 4.4, F, 0.2, 0.8, 0.2, C.dark);
    put(sign("工場", 0.7, 1.6, { vertical: true, bg: "#ffc928" }), x + 5, 2, F + 0.1);
    for (let i = 0; i < 5; i++)
      cyl(
        T,
        x - 4.1 + (i % 3) * 0.42 + (i > 2 ? 0.2 : 0),
        0.3 + (i > 2 ? 0.36 : 0),
        F + 1,
        0.2,
        1.4,
        C.metal,
        Math.PI / 2,
      );
    [
      [1.6, 0],
      [2.2, 0],
      [1.9, 0.52],
    ].forEach(([o, y]) => box(T, x + o, 0.1 + y, F + 1.1, 0.55, 0.5, 0.6, C.wood));
    cyl(T, x - 4.6, 4.6, F - 3.5, 0.3, 3.6, C.metal);
  }
  await breathe();
  // 4: the pharmacy
  {
    const x = SHOP_X[4],
      gn = 0x1fa36b;
    box(T, x, 0, F - 2.4, 8.4, 6.8, 4.8, C.white);
    box(T, x, 6.8, F - 2.4, 8.8, 0.35, 5.2, gn);
    box(T, x, 3.1, F + 0.1, 8.4, 1.05, 0.3, gn);
    put(
      sign("EMPAT SAUDARA FARMA", 7.6, 0.8, { bg: "#1fa36b", fg: "#fff", edge: null, size: 0.72 }),
      x,
      3.63,
      F + 0.27,
    );
    [-2.7, 0, 2.7].forEach((o) => win(x + o, 4.8, F, 1.8, 1.25, 0xd9efe4, 1));
    [-2.7, 2.7].forEach((o) => {
      box(T, x + o, 4.35, F + 0.35, 2.1, 0.16, 0.7, C.concrete);
      [-0.6, 0, 0.6].forEach((k) => ball(T, x + o + k, 4.65, F + 0.4, 0.22, k ? 0xf58ab0 : C.leaf2));
    });
    win(x - 2.3, 0.6, F, 3, 2.1, gn, 0);
    door(x + 1.7, 2.2, gn);
    for (let r = 0; r < 3; r++) {
      box(G, x - 2.3, 0.95 + r * 0.62, F + 0.1, 2.8, 0.05, 0.06, C.white);
      for (let i = 0; i < 9; i++)
        box(
          G,
          x - 3.5 + i * 0.3,
          1 + r * 0.62,
          F + 0.12,
          0.18,
          0.22 + ((i * 7) % 3) * 0.07,
          0.06,
          [C.red, 0x3f7fe0, C.yellow, gn, 0xf58ab0][(i + r) % 5],
        );
    }
    // green cross
    const px = x + 3.5,
      py = 7.2;
    box(T, px, py, F - 0.4, 0.7, 2.1, 0.34, gn);
    box(T, px, py + 0.7, F - 0.4, 2.1, 0.7, 0.34, gn);
    lampAt.push([px, py + 1, F, 3]);
    box(T, x - 4.65, 2.9, F + 0.14, 0.8, 2.9, 0.12, C.white);
    put(sign("薬局", 0.72, 2.7, { vertical: true, fg: "#12804f" }), x - 4.65, 4.35, F + 0.23);
    vending(x + 3.7, F + 0.5, C.white);
    pot(x - 0.2, F + 0.8, 0.9);
    ac(x - 3, 7.15, F - 1.6);
  }
  // 5: the merch shop
  {
    const x = SHOP_X[5],
      pk = 0xf47c9d;
    box(T, x, 0, F - 2.4, 9, 5.6, 4.8, pk);
    box(T, x, 5.6, F - 2.4, 9.4, 0.35, 5.2, C.white);
    box(T, x, 3.1, F + 0.1, 9, 1.05, 0.3, C.navy);
    put(sign("NATHANMERCH", 6.2, 0.86, { bg: "#26367f", fg: "#ffc928", edge: null, size: 0.8 }), x, 3.63, F + 0.27);
    [-3, 0, 3].forEach((o) => win(x + o, 4.5, F, 1.8, 0.85, C.white, 0));
    win(x - 1.8, 0.5, F, 4.7, 2.3, C.navy, 0);
    door(x + 2.7, 1.8, C.navy);
    const tee = (cx, cy, z, s, c) => {
      box(T, cx, cy - 0.5 * s, z, 0.62 * s, 0.9 * s, 0.08, c);
      box(T, cx - 0.42 * s, cy + 0.06 * s, z, 0.36 * s, 0.28 * s, 0.08, c, 0, 0, 0.5);
      box(T, cx + 0.42 * s, cy + 0.06 * s, z, 0.36 * s, 0.28 * s, 0.08, c, 0, 0, -0.5);
    };
    [
      [-3.3, C.white],
      [-2.3, C.yellow],
      [-1.3, 0x35b3a8],
      [-0.3, C.red],
    ].forEach(([o, c], i) => tee(x + o, 1.7, F + 0.2 + (i % 2) * 0.012, 0.95, c));
    box(T, x - 1.8, 2.42, F + 0.22, 4.4, 0.05, 0.05, C.dark);
    // a very large shirt on the roof
    tee(x + 1.6, 7.35, F - 0.6, 2.7, C.white);
    put(sign("NM", 1, 0.62, { edge: null, fg: "#e2452f", size: 0.85 }), x + 1.6, 7.3, F - 0.54);
    [x + 0.7, x + 2.5].forEach((k) => box(T, k, 5.9, F - 0.8, 0.1, 1.2, 0.1, C.metal));
    // capsule machines
    [-4, -3.2, -2.4].forEach((o, i) => {
      const c = [C.red, 0x2d6fe0, C.yellow][i];
      box(T, x + o, 0.1, F + 0.95, 0.68, 0.8, 0.6, c);
      box(T, x + o, 0.9, F + 0.95, 0.62, 0.7, 0.54, 0xd9f1ff);
      for (let k = 0; k < 6; k++)
        ball(
          G,
          x + o - 0.18 + (k % 3) * 0.18,
          1.04 + Math.floor(k / 3) * 0.18,
          F + 1.2,
          0.09,
          [C.red, C.yellow, 0x35b3a8, pk][(k + i) % 4],
        );
    });
    put(sign("グッズ", 0.7, 2.1, { vertical: true, bg: "#fff", fg: "#d8321f" }), x + 4.85, 4.5, F + 0.22);
    box(T, x + 4.85, 3.4, F + 0.1, 0.8, 2.2, 0.1, C.white);
    awning(x + 2.7, 3, 2.8, C.yellow, C.white, 6);
  }
  [
    [24, 7.4],
    [40, 6.3],
    [56, 4.9],
    [72, 4.6],
    [88, 6.8],
    [104, 5.6],
  ].forEach(([x, h], n) =>
    [-2.8, 0, 2.8].forEach((o) => winBack(x + o, h - 2.2, [-6.7, -6.5, -6.5, -6.9, -6.5, -6.5][n], 1.5, 1.1)),
  );
  await breathe();
  // between the buildings
  [32, 48, 64, 80, 96].forEach((x, i) => {
    tree(x + (i % 2 ? 1 : -1), -5.6, 1.25 + (i % 3) * 0.15);
    [i % 2 ? hydrangea : (a, b, s) => bush(a, b, s)][0](x + 1.2, -2.6, 1.1);
    for (let k = 0; k < 4; k++) flower(x - 1.6 + k * 0.5, -3.4 - (k % 2) * 0.5, 1.1 + (k % 3) * 0.3);
  });

  const globe = (x) => {
    const m = new THREE.Mesh(BALL, new THREE.MeshBasicMaterial({ color: 0xfff3cf }));
    m.position.set(x, 4.65, -1.4);
    m.scale.setScalar(0.36);
    scene.add(m);
  };
  await breathe();
  // the station
  {
    const x = STATION_X,
      z = -6.2;
    box(T, x, 0, z - 0.9, 27, 1, 5, C.concrete);
    box(G, x, 1, z - 2.9, 27, 0.02, 0.3, C.yellow);
    box(T, x, 1, z + 1.4, 27, 0.16, 0.2, C.curb);
    [-10.5, -4.5, 1.5, 7.5].forEach((o) => {
      cyl(T, x + o, 1, z - 0.4, 0.1, 3.7, 0x2f7f67);
    });
    box(T, x - 1.5, 4.7, z - 0.7, 21.4, 0.24, 4.6, 0x2f7f67);
    box(T, x - 1.5, 4.94, z - 0.7, 21, 0.16, 2.4, 0x3f9a80);
    [-8, -2, 4].forEach((o) => {
      box(T, x + o, 4.42, z - 0.2, 1.7, 0.12, 0.24, C.white);
      lampAt.push([x + o, 4.3, z + 0.1, 4.4]);
    });
    put(
      sign("", 4.4, 1.7, {
        draw: (g, W, H) => {
          g.fillStyle = "#18204a";
          g.font = `${H * 0.36}px ${DISPLAY}`;
          g.fillText("ヒルミー", W / 2, H * 0.3);
          g.font = `${H * 0.2}px ${DISPLAY}`;
          g.fillText("HILMY", W / 2, H * 0.6);
          g.fillStyle = "#1fa36b";
          g.fillRect(0, H * 0.76, W, H * 0.24);
          g.fillStyle = "#e2452f";
          g.fillRect(W * 0.45, H * 0.76, W * 0.1, H * 0.24);
        },
      }),
      x + 0.4,
      3.2,
      z + 1.05,
    );
    box(T, x + 0.4, 2.3, z + 0.95, 4.6, 1.86, 0.14, C.white);
    [-1.8, 1.8].forEach((o) => box(T, x + 0.4 + o, 1, z + 0.95, 0.12, 1.4, 0.12, C.metal));
    // waiting room
    box(T, x + 10.8, 1, z - 0.5, 4.4, 3.2, 3.2, C.cream);
    roof(T, x + 10.8, 4.2, z - 0.5, 5.4, 1.5, 4.2, 0x4a62b5);
    win(x + 9.9, 2, z + 1.1, 1.4, 1.3, C.wood, 1);
    box(T, x + 11.8, 1, z + 1.1, 1.3, 2.3, 0.12, C.wood);
    pane(x + 11.8, 2.3, z + 1.18, 1, 1.6);
    put(sign("駅", 0.9, 0.9, { bg: "#1f4fae", fg: "#fff" }), x + 11.8, 3.85, z + 1.16);
    [-6.6, 5].forEach((o) => {
      box(T, x + o, 1.42, z + 0.4, 2.3, 0.1, 0.55, C.wood);
      box(T, x + o, 1.75, z + 0.12, 2.3, 0.4, 0.08, C.wood);
      [-0.9, 0.9].forEach((k) => box(T, x + o + k, 1, z + 0.4, 0.1, 0.42, 0.45, C.metal));
    });
    // front steps, machines, flowers
    for (let i = 0; i < 4; i++) box(T, x + 11.8, 0, z + 1.9 + i * 0.38, 2, 0.95 - i * 0.22, 0.4, C.curb);
    vending(x + 6.6, -2.2, 0x2d6fe0);
    vending(x + 7.9, -2.2, C.red);
    for (let k = -12; k < 5; k += 1.7) hydrangea(x + k, -3.4, 1.15);
    cyl(T, x + 3.6, 0, -1.4, 0.1, 4.4, C.dark);
    globe(x + 3.6);
    lampAt.push([x + 3.6, 4.6, -1.1, 4.6]);
    cyl(T, x - 9, 0, -1.4, 0.1, 4.4, C.dark);
    globe(x - 9);
    lampAt.push([x - 9, 4.6, -1.1, 4.6]);
  }

  await breathe();
  scene.add(T.tiles(toon, ink));
  scene.add(G.tiles(toon, null, { cast: false }));
  T = new Batch();
  G = new Batch(T.faces); // the graphics card has it now; free about 40 MB of build lists

  await breathe();
  /* glass: sky by day, lit rooms by night, switching on one at a time */
  const paneMat = new THREE.ShaderMaterial({
    uniforms: { night: U.night, low: U.low, mid: U.mid, reach: { value: 1e5 } },
    vertexShader: `attribute float seed; uniform float reach; varying vec2 u; varying float s; void main(){ u = uv; s = seed; vec4 p = modelViewMatrix*vec4(position,1.); gl_Position = length(p.xyz) > reach ? vec4(2.,2.,2.,1.) : projectionMatrix*p; }`,
    fragmentShader: `uniform float night; uniform vec3 low,mid; varying vec2 u; varying float s;
      void main(){ vec3 day = mix(mid*.62, low, u.y*.75); float k = u.x*.8+u.y*.6; day = mix(day, vec3(1.), .5*(step(.62,k)*step(k,.78)+step(.86,k)*step(k,.91)));
        vec3 lit = mix(vec3(1.,.74,.34), vec3(1.,.94,.68), u.y); float on = smoothstep(s*.62+.12, s*.62+.2, night); gl_FragColor = vec4(mix(day,lit,on),1.); }`,
  });
  function buildPanes(list) {
    const p = [],
      uv = [],
      sd = [],
      r = rng(5);
    for (const [x, y, z, w, h, dir = 1, side] of list) {
      const a = [
          [-1, -1],
          [1, -1],
          [1, 1],
          [-1, -1],
          [1, 1],
          [-1, 1],
        ],
        q = r();
      for (const [i, j] of a) {
        side ? p.push(x, y + (j * h) / 2, z + (i * dir * w) / 2) : p.push(x + (i * dir * w) / 2, y + (j * h) / 2, z);
        uv.push((i + 1) / 2, (j + 1) / 2);
        sd.push(q);
      }
    }
    const g = new THREE.BufferGeometry();
    g.setAttribute("position", new THREE.Float32BufferAttribute(p, 3));
    g.setAttribute("uv", new THREE.Float32BufferAttribute(uv, 2));
    g.setAttribute("seed", new THREE.Float32BufferAttribute(sd, 1));
    return new THREE.Mesh(g, paneMat);
  }
  scene.add(buildPanes(panes));

  /* ====================================================================
     The open town. Only needed once someone plays, so it is built on first use.
     The land is one height grid: what you see is exactly what the cat walks on. */
  const SEA = -2.2,
    GX = -260,
    GZ = -140,
    STEP = 2.5,
    NX = 325,
    NZ = 125;
  const HILLS = [
    [66, -68, 30, 9],
    [108, -71, 31, 12],
    [150, -68, 30, 9],
    [196, -64, 33, 12],
    [20, 84, 38, 12],
    [74, 90, 34, 10],
    [124, 82, 36, 13],
    [180, 80, 36, 11],
    [-30, 88, 30, 8],
    [-84, 84, 38, 14],
    [228, 78, 26, 8],
  ];
  const ISLETS = [
    [-58, -205, 22, 6],
    [-30, -212, 14, 3.4],
    [2, -230, 30, 7],
  ];
  const inside = (x, z, x0, x1, z0, z1, r) => {
    const dx = Math.abs(x - (x0 + x1) / 2) - (x1 - x0) / 2 + r,
      dz = Math.abs(z - (z0 + z1) / 2) - (z1 - z0) / 2 + r;
    return r - Math.hypot(Math.max(dx, 0), Math.max(dz, 0)) - Math.min(Math.max(dx, dz), 0);
  };
  // rounded blocks of land, with a coastline that wanders in and out
  const shore = (x, z) =>
    6 +
    4 * Math.sin(x * 0.043 + z * 0.021 + 1) +
    2.4 * Math.sin(z * 0.071 - x * 0.019) +
    1.6 * Math.sin(x * 0.11 + 2) +
    Math.max(
      inside(x, z, -160, 280, -17, 118, 40),
      inside(x, z, 12, 280, -97, 60, 34),
      inside(x, z, -222, -100, -17, 84, 36),
      inside(x, z, 200, 514, -92, 122, 44),
    );
  const heights = new Float32Array(NX * NZ);
  for (let j = 0; j < NZ; j++)
    for (let i = 0; i < NX; i++) {
      const x = GX + i * STEP,
        z = GZ + j * STEP;
      let y = -0.1 - clamp(-shore(x, z) / 16, 0, 1) * 6;
      for (const [a, b, r, h] of HILLS) {
        const t = 1 - ((x - a) ** 2 + (z - b) ** 2) / (r * r);
        if (t > 0) y += h * t * t;
      }
      heights[j * NX + i] = y;
    }
  const land = (x, z) => {
    const u = (x - GX) / STEP,
      v = (z - GZ) / STEP,
      i = Math.floor(u),
      j = Math.floor(v);
    if (i < 0 || j < 0 || i >= NX - 1 || j >= NZ - 1) return -6.1;
    const a = u - i,
      b = v - j,
      k = j * NX + i; // same diagonal as the mesh, so paws never sink
    return a + b <= 1
      ? heights[k] + (heights[k + 1] - heights[k]) * a + (heights[k + NX] - heights[k]) * b
      : heights[k + NX + 1] +
          (heights[k + NX] - heights[k + NX + 1]) * (1 - a) +
          (heights[k + 1] - heights[k + NX + 1]) * (1 - b);
  };
  const RAMPS = [
    [-92, 10.4, 8, 3.2, 2.2, -1],
    [-72, 10.4, 8, 3.2, 2.2, 1],
    [188, 10.4, 8, 3.2, 2.2, 1],
  ]; // x, z, length, width, height, which way it launches
  function surface(x, z) {
    if (x > 900) return 0; // indoors
    let y = land(x, z);
    if (x > -150 && x < 270 && z > -13.2 && z < 39.3)
      y = Math.max(y, z < -8.8 ? 0.02 : z < -1.6 ? 0.05 : z < 0.6 ? 0.12 : z < 8.7 ? 0 : 0.14);
    if (x > 14 && x < 204 && z > -78 && z < -13) y = Math.max(y, 0);
    for (const [a, b, r, h] of ISLETS) {
      const t = 1 - ((x - a) / r) ** 2 - ((z - b) / (r * 0.4)) ** 2;
      if (t > 0) y = Math.max(y, -3 + h * Math.sqrt(t));
    }
    for (const [a, b, l, w, h, d] of RAMPS)
      if (Math.abs(x - a) < l / 2 && Math.abs(z - b) < w / 2) y = Math.max(y, 0.14 + h * (((x - a) * d) / l + 0.5));
    if (x > 280) y = Math.max(y, cityHeight(x, z));
    return y;
  }

  const across = new THREE.Group();
  across.visible = false;
  scene.add(across);
  const ring = new THREE.Group();
  ring.visible = false;
  scene.add(ring);
  let courier = null,
    rides = null,
    city = null,
    life = null;
  const cityGroup = new THREE.Group();
  across.add(cityGroup);
  /* doors: where to stand, which way the front faces (+1 towards +z), and what is behind it */
  const doors = [
    [0, "school"],
    [2.3, "cafe"],
    [0, "ramen"],
    [3.4, "workshop"],
    [1.7, "pharmacy"],
    [2.7, "merch"],
  ].map(([o, kind], i) => ({ x: SHOP_X[i] + o, z: -0.6, face: 1, kind, shop: i }));
  async function openWorld() {
    shareFrom = performance.now();
    const keep = [T, G, panes, signs, lampAt],
      lamps = [...lampAt], // every light out of doors; sky.js draws them all at once
      lamp = (...l) => lamps.push(l);
    const fresh = () => {
      T = new Batch();
      G = new Batch(T.faces);
      panes = [];
      signs = new THREE.Group();
      lampAt = [];
    };
    const finish = async (to) => {
      to.add(
        await T.tilesSlowly(toon, ink, { cast: false }),
        await G.tilesSlowly(toon, null, { cast: false }),
        signs,
        buildPanes(panes),
      );
      lampAt.forEach(([x, y, z, q]) => lamp(wx(x), y, wz(z), q));
    };
    const door2 = (x, z) => {
      box(T, x, 0.1, z, 1.5, 2.4, 0.16, C.wood);
      pane(x, 1.4, z + 0.1, 1, 1.6);
    };

    /* across the street: built facing +z like everything else, then turned round */
    const south = new THREE.Group();
    south.rotation.y = Math.PI;
    south.position.z = 8.9;
    across.add(south);
    fresh();
    turned = true;
    {
      const r = rng(31),
        kinds = [
          ["パン屋", 0xffe0b0, 0xc9694a, "#c9694a"],
          ["花屋", 0xe3f1dd, 0xf47c9d, "#d8447a"],
          ["本屋", 0xe9f0fb, 0x26367f, "#26367f"],
          ["魚屋", 0xd6ecf7, 0x2d6fe0, "#1f4fae"],
          ["猫カフェ", 0xfff0cf, 0x2f7f67, "#2f7f67"],
          ["銭湯", 0xf3e6da, 0x7d5f9c, "#5c4380"],
        ];
      for (let sx = -40, i = 0; sx < 150; sx += 11.5, i++) {
        await share();
        const x = -sx,
          shop = i % 3 !== 1,
          w = 8 + r() * 1.4,
          h = shop ? 5.6 + (i % 2) * 1 : 4.2,
          k = kinds[(i - Math.floor((i + 1) / 3)) % 6];
        box(T, x, 0, F - 2.6, w, h, 5.2, shop ? k[1] : walls[i % 4]);
        block(x, F - 2.6, w, 5.2, h + 1);
        [-2.4, 2.4].forEach((o) => winBack(x + o, h - 1.75, F - 5.2, 1.5, 1.1));
        if (i % 2 && shop) box(T, x, h, F - 2.6, w + 0.5, 0.35, 5.6, k[2]);
        else roof(T, x, h, F - 2.6, w + 0.9, 2, 6.2, roofs[i % 5]);
        [-2.4, 0, 2.4].forEach((o) => win(x + o, h - 1.75, F, 1.5, 1.1, C.white, 1));
        doors.push({
          x: -(x + (shop ? 2.2 : 1.6)),
          z: 9.9,
          face: -1,
          kind: shop
            ? ["bakery", "florist", "books", "fish", "catcafe", "sento"][(i - Math.floor((i + 1) / 3)) % 6]
            : "home",
          seed: i,
        });
        if (shop) {
          win(x - 1.5, 0.6, F, 3.6, 1.9, k[2], 1);
          door(x + 2.2, 1.7, k[2]);
          awning(x, 2.95, w - 0.4, k[2], C.white, 10);
          shades[shades.length - 1] = [-x, w, 8.06 - F];
          box(T, x + w / 2 + 0.35, 2.7, F + 0.15, 0.8, 2.7, 0.12, C.white);
          put(sign(k[0], 0.72, 2.5, { vertical: true, fg: k[3] }), x + w / 2 + 0.35, 4.05, F + 0.23);
          pot(x - w / 2 + 0.4, F + 0.6, 1.1);
        } else {
          door(x + 1.6, 1.4, C.wood);
          win(x - 1.6, 1, F, 2, 1.3, C.white, 1);
          [-3, -2, 3.4].forEach((o) => bush(x + o, F + 0.6, 1));
        }
        tree(x - 5.7, -5.5 - r() * 2, 1.4);
        hydrangea(x - 5.7, -2.6, 1.1);
        const z2 = -15 - r() * 4;
        box(T, x + 3, 0, z2, 7, 5.5 + (i % 3), 6, walls[(i + 1) % 4]);
        roof(T, x + 3, 5.5 + (i % 3), z2, 7.8, 2.2, 7, roofs[(i + 2) % 5], i % 2);
        block(x + 3, z2, 7, 6, 6.5 + (i % 3));
        [1, 5].forEach((o) => {
          win(x + o, 3.4, z2 + 3, 1.3, 1.2);
          winBack(x + o, 3.4, z2 - 3, 1.3, 1.2);
        });
        door2(x + 3, z2 + 3);
      }
      // rail along the track, where the shops usually hide it
      for (let wx = 14.5; wx < 112; wx += 3.1) box(T, -wx, 0, 17.1, 0.14, 1, 0.14, C.white);
      [0.82, 0.42].forEach((y) => box(T, -63, y, 17.1, 98, 0.1, 0.1, C.white));
      block(-63, 17.1, 98, 0.14, 0.95);
      box(G, -60, -0.3, -19.25, 420.1, 0.44, 22.5, C.grass); // lawns behind the shops
      box(G, 98, -0.3, -4.9, 104, 0.44, 6.2, C.grass);
      box(G, -211.5, -0.3, -4.9, 117, 0.44, 6.2, C.grass);
    }
    await finish(south);
    turned = false;
    onLoad(0.15);

    /* the rest of the island */
    fresh();
    const r = rng(9);
    {
      const p = [],
        c = [],
        idx = [],
        grass = new THREE.Color(0x63b746),
        dark = new THREE.Color(0x4ca344),
        sand = new THREE.Color(0xf4dca4),
        wet = new THREE.Color(0xcfae78),
        path = new THREE.Color(0xd9c39a),
        q = new THREE.Color();
      for (let j = 0; j < NZ; j++, await share())
        for (let i = 0; i < NX; i++) {
          const x = GX + i * STEP,
            z = GZ + j * STEP,
            y = heights[j * NX + i],
            d = shore(x, z);
          p.push(x, y, z);
          if (y < -1.9) q.copy(wet);
          else if (d < 5) q.copy(sand);
          else if (Math.abs(x + 84) < 2.2 && z > 38 && z < 82) q.copy(path);
          else
            q.copy(grass).lerp(
              dark,
              Math.min(1, Math.max(0, y) / 11 + 0.25 * Math.abs(Math.sin(x * 0.07) * Math.cos(z * 0.09))),
            );
          c.push(q.r, q.g, q.b);
          if (i < NX - 1 && j < NZ - 1) {
            const k = j * NX + i;
            idx.push(k, k + NX, k + 1, k + 1, k + NX, k + NX + 1);
          }
        }
      const g = new THREE.BufferGeometry();
      g.setAttribute("position", new THREE.Float32BufferAttribute(p, 3));
      g.setAttribute("color", new THREE.Float32BufferAttribute(c, 3));
      g.setIndex(idx);
      g.computeVertexNormals();
      const m = new THREE.Mesh(g, toon);
      m.receiveShadow = true;
      across.add(m);
    }
    // woods, on real ground, with gaps to run through
    const LEAF = new THREE.IcosahedronGeometry(1, 2);
    for (let n = 0, tries = 0; n < 150 && tries < 3600; tries++) {
      await share();
      const x = -216 + r() * 486,
        z = -90 + r() * 204;
      if (shore(x, z) < 9) continue;
      if ((z > -15 && z < 11.5) || x > 266 || nearRoad(x, z, 6.5)) continue;
      if (x > -52 && x < 215 && z > -45 && z < 41) continue;
      if (Math.abs(x + 84) < 6 && z > 36) continue;
      if (Math.hypot(x - 252, z + 72) < 9) continue;
      if (leaves.some(([a, , b]) => Math.hypot(a - x, b - z) < 5.5)) continue;
      const y = surface(x, z),
        q = 1.3 + r() * 0.8;
      n++;
      cyl(T, x, y - 0.3, z, 0.17 * q, 2 * q, C.trunk);
      block(x, z, 0.36 * q, 0.36 * q, y + 4);
      leaves.push([x, y + 2.7 * q, z, 1.6 * q]);
      T.sway = 0.08 * q;
      [
        [0, 2.5, 0, 1.2, C.leaf],
        [0.7, 2.2, 0.3, 0.8, C.leaf],
        [-0.7, 2.3, -0.2, 0.85, C.leaf],
        [0.1, 3.3, 0.1, 0.8, C.leaf2],
      ].forEach(([a, h, b, k, col]) =>
        T.add(LEAF, col, M(x + a * q, y + h * q, z + b * q, 0, 0, 0, k * q, k * q, k * q)),
      );
      T.sway = 0;
    }
    for (let i = 0; i < 150; i++) {
      const x = -146 + r() * 92,
        z = 13 + r() * 24,
        y = surface(x, z);
      if (Math.abs(x + 84) > 3) {
        G.sway = 0.12;
        G.grow = true;
        cyl(G, x, y, z, 0.035, 1.5, 0x3f8c3a);
        G.grow = false;
        G.add(CYL, C.yellow, M(x, y + 1.5, z - 0.05, Math.PI / 2 + 0.12, 0, 0, 0.26, 0.06, 0.26));
        G.add(CYL, 0x7b4a26, M(x, y + 1.5, z, Math.PI / 2, 0, 0, 0.13, 0.14, 0.13));
        G.sway = 0;
      }
    }
    await share();
    onLoad(0.3);
    // hilltop gate
    {
      const x = -84,
        z = 80,
        y = surface(x, z) - 0.2,
        v = 0xe2452f;
      [-2.3, 2.3].forEach((o) => {
        cyl(T, x + o, y, z, 0.28, 5.4, v);
        cyl(T, x + o, y, z, 0.36, 0.6, C.dark);
        block(x + o, z, 0.6, 0.6, y + 6);
      });
      box(T, x, y + 4, z, 6, 0.36, 0.36, v);
      box(T, x, y + 5.3, z, 7.6, 0.4, 0.6, v);
      box(T, x, y + 5.7, z, 8.2, 0.22, 0.8, C.dark);
      box(T, x, y + 4.36, z, 0.4, 0.95, 0.3, v);
    }
    // lighthouse
    {
      const x = 252,
        z = -72,
        y = surface(x, z);
      for (let i = 0; i < 6; i++)
        T.add(
          new THREE.CylinderGeometry(2.3 - i * 0.17 - 0.17, 2.3 - i * 0.17, 2.4, 20),
          i % 2 ? C.red : C.white,
          M(x, y + 1.2 + i * 2.4, z),
        );
      cyl(T, x, y + 14.4, z, 2, 0.3, C.dark);
      cyl(G, x, y + 14.7, z, 1, 1.7, 0xfff0b0);
      T.add(CONE, C.red, M(x, y + 17.1, z, 0, 0, 0, 1.6, 1.4, 1.6));
      block(x, z, 3.9, 3.9, 18);
      lampAt.push([x, y + 15.5, z, 9]);
    }
    // pier
    {
      const x = -112;
      box(T, x, -0.22, -30, 3, 0.3, 28, C.wood);
      for (let z = -18; z > -44; z -= 5) [-1.3, 1.3].forEach((o) => cyl(T, x + o, -5, z, 0.15, 5.6, C.trunk));
      block(x, -30, 3, 28, 0.08);
    }
    // launch ramps
    RAMPS.forEach(([x, z, l, w, h, d]) => {
      const a = Math.atan2(h, l),
        q = Math.hypot(l, h);
      T.add(WEDGE, 0xf0a04a, M(x, 0.1, z, 0, d > 0 ? 0 : Math.PI, 0, l, h, w));
      [-1.5, 0, 1.5].forEach((o) =>
        T.add(BOX, C.white, M(x + d * o, 0.15 + h * (o / l + 0.5), z, 0, 0, d * a, q * 0.09, 0.05, w * 0.98)),
      );
    });
    // parasols on the south beach
    [
      [58, 119, C.red],
      [66, 120, C.yellow],
      [-20, 119, 0x2d6fe0],
      [150, 119, C.red],
    ].forEach(([x, z, c]) => {
      while (shore(x, z) > 4) z += 0.5;
      while (shore(x, z) < 3) z -= 0.5;
      const y = surface(x, z);
      cyl(T, x, y, z, 0.06, 2.6, C.white);
      T.add(CONE, c, M(x, y + 2.7, z, 0, 0, 0, 1.7, 0.8, 1.7));
      block(x, z, 0.16, 0.16, y + 2.6);
      box(T, x + 1.6, y + 0.05, z, 1, 0.12, 2.2, C.white);
    });
    // tunnels, so the train has somewhere to come from
    [
      [-137, 1],
      [257, -1],
    ].forEach(([x, d]) => {
      box(T, x, -0.2, TRACK_Z, 27, 5.6, 5, C.concrete);
      box(T, x, 5.4, TRACK_Z, 28, 0.5, 5.8, C.curb);
      box(G, x + d * 13.5, 0, TRACK_Z, 0.1, 4.5, 3.4, 0x141a3c);
      block(x, TRACK_Z, 27, 5, 9);
    });
    for (let x = -149; x < 270; x += 0.9) if (x < -70 || x > 190) box(G, x, 0, TRACK_Z, 0.28, 0.1, 2.6, 0x7a6354);
    for (let x = -147; x < 268; x += 5) if (x < -60 || x > 190) box(G, x, -0.4, 4.6, 2.4, 0.405, 0.14, C.line);
    await finish(across);
    [T, G, panes, signs, lampAt] = keep;
    // a full ring of cloud, now that the camera can turn
    for (let i = 0; i < 11; i++) {
      const src = clouds[[0, 1, 3, 7, 5, 2, 8][i % 7]].m,
        m = new THREE.Mesh(src.geometry, src.material),
        a = (i / 11) * Math.PI * 2 + 0.2,
        h = src.geometry.parameters.height,
        k = 0.8 + ((i * 3) % 4) * 0.1;
      m.scale.setScalar(k);
      m.position.set(Math.cos(a) * 265, (h * k) / 2 - (i % 7 === 6 ? -48 : 10), Math.sin(a) * 265);
      m.rotation.y = -a - Math.PI / 2;
      ring.add(m);
    }
    fish.forEach((f) => {
      if (f.userData.y === null) f.userData.y = Math.max(surface(f.userData.x, f.userData.z), SEA) + 0.9;
    });
    onLoad(0.4);
    await share();
    city = await buildCity({
      share,
      THREE,
      Batch,
      box,
      cyl,
      ball,
      M,
      BOX,
      CYL,
      CONE,
      C,
      rng,
      sign,
      solid,
      leaves,
      toon,
      ink,
      buildPanes,
      addGlow: lamp,
      group: cityGroup,
      doors,
    });
    onLoad(0.55);
    await share();
    courier = createCourier({
      THREE,
      scene,
      toon,
      ink,
      Batch,
      box,
      ball,
      M,
      C,
      F,
      doors,
      shopX: SHOP_X,
      back: body,
      addGlow,
      reduce,
      lerp,
      clamp,
    });
    await share();
    rides = createRides({
      addGlow,
      courier,
      onDeliver: (n) => onSay("parcel", n),
      onFinish: allDone,
      THREE,
      scene,
      toon,
      ink,
      Batch,
      box,
      cyl,
      ball,
      M,
      CYL,
      CONE,
      C,
      SEA,
      solid,
      surface,
      shore,
      me,
      folk,
      reduce,
      sound: onSound,
      spray,
      say: onSay,
      knockCat,
      clamp,
      lerp,
      shops: SHOP_X.map((x, i) => ({ x, z: 0.5, key: i, name: projects[i].name })),
    });
    rides.show(false);
    await share();
    life = createLife({ THREE, scene, ramp, Batch, box, toon, C, F, U, doors, lamps, surface, reduce, touch });
    settleWorld();
    await share();
    onLoad(0.6);
  }

  await breathe();
  /* trains */
  function makeTrain() {
    const g = new THREE.Group(),
      b = new Batch(),
      ps = [],
      gn = 0x2c8a5c;
    for (const o of [-6.1, 6.1]) {
      box(b, o, 0.75, 0, 11.8, 1.15, 2.5, gn);
      box(b, o, 1.9, 0, 11.8, 1.35, 2.5, 0xfff0cf);
      box(b, o, 3.25, 0, 11.9, 0.25, 2.6, 0x8d9ab8);
      box(b, o, 3.5, 0, 4, 0.3, 1.5, 0x8d9ab8);
      box(b, o, 0.35, 0, 10, 0.4, 1.8, C.dark);
      [-4, -2.6, 2.6, 4].forEach((w) => cyl(b, o + w, 0.5, 1, 0.4, 0.16, C.dark, Math.PI / 2));
      [-3.6, -1.2, 1.2, 3.6].forEach((w) => ps.push([o + w, 2.6, 1.27, 1.7, 0.95]));
      [-5.1, 5.1].forEach((w) => {
        ps.push([o + w, 2.2, 1.27, 0.85, 1.8]);
      });
    }
    box(b, 0, 1, 0, 0.5, 2, 1.8, C.dark);
    g.add(b.build(toon, ink), buildPanes(ps));
    g.position.z = TRACK_Z;
    scene.add(g);
    return g;
  }
  const express = makeTrain(),
    parked = makeTrain();
  parked.position.set(STATION_X - 3, 0.1, TRACK_Z + 0.4);

  /* lamp glow */
  const glowTex = (() => {
    const c = document.createElement("canvas");
    c.width = c.height = 128;
    const g = c.getContext("2d"),
      r = g.createRadialGradient(64, 64, 0, 64, 64, 64);
    r.addColorStop(0, "rgba(255,232,170,.85)");
    r.addColorStop(0.25, "rgba(255,206,120,.36)");
    r.addColorStop(1, "rgba(255,190,90,0)");
    g.fillStyle = r;
    g.fillRect(0, 0, 128, 128);
    return new THREE.CanvasTexture(c);
  })();
  const glowMat = new THREE.SpriteMaterial({
    map: glowTex,
    blending: THREE.AdditiveBlending,
    depthWrite: false,
    transparent: true,
    opacity: 0,
    fog: false,
  });
  const glows = new THREE.Group();
  const addGlow = (x, y, z, s, to = glows) => {
    const m = new THREE.Sprite(glowMat);
    m.position.set(x, y, z);
    m.scale.setScalar(s);
    to.add(m);
  };
  lampAt.forEach((l) => addGlow(...l));
  scene.add(glows);

  await breathe();
  /* gulls */
  const gulls = [];
  {
    const wing = new THREE.BufferGeometry();
    wing.setAttribute(
      "position",
      new THREE.Float32BufferAttribute(
        [
          0, 0.05, 0, 0.75, 0.3, 0, 0.7, 0.16, 0, 0, 0.05, 0, 0.7, 0.16, 0, 0, -0.09, 0, 0.75, 0.3, 0, 1.6, 0.02, 0,
          0.7, 0.16, 0,
        ],
        3,
      ),
    );
    const white = new THREE.MeshBasicMaterial({ color: 0xffffff, side: THREE.DoubleSide });
    for (let i = 0; i < 6; i++) {
      const g = new THREE.Group(),
        l = new THREE.Mesh(wing, white),
        r = new THREE.Mesh(wing, white),
        b = new THREE.Mesh(BALL, white);
      r.scale.x = -1;
      b.scale.set(0.11, 0.1, 0.3);
      b.position.y = -0.02;
      g.add(l, r, b);
      g.userData = { l, r, o: i * 1.7, x: -24 + i * 7, y: 7.5 + ((i * 5) % 4) * 1.5, z: -19 - ((i * 3) % 5) * 4 };
      g.scale.setScalar(0.8);
      scene.add(g);
      gulls.push(g);
    }
  }

  /* ---------- the cat ---------- */
  function makeCat({ or, st, wh, collar = C.red }) {
    const cat = new THREE.Group(),
      body = new THREE.Group(),
      head = new THREE.Group(),
      legs = [],
      tail = [];
    cat.add(body);
    const b = new Batch();
    ball(b, 0, 0.62, 0, 0.34, or, 0.92, 1.62, 0.9);
    ball(b, 0.3, 0.54, 0, 0.27, wh, 0.9, 1, 0.82);
    body.add(b.build(toon, ink));
    const fur = new Batch();
    [-0.3, -0.1, 0.1].forEach((x) => {
      const k = Math.sqrt(1 - (x / 0.55) ** 2);
      fur.add(
        new THREE.TorusGeometry(0.3, 0.035, 6, 20, Math.PI * 0.7),
        st,
        M(x, 0.62, 0, 0, Math.PI / 2, 0, k, k * 1.02, 1.3).multiply(M(0, 0, 0, 0, 0, Math.PI * 0.15)),
      );
    });
    body.add(fur.build(toon, null));
    const h = new Batch();
    ball(h, 0, 0, 0, 0.36, or, 0.88, 1, 1.08);
    ball(h, 0.24, -0.1, 0, 0.17, wh, 0.75, 1, 1.35);
    ball(h, 0.4, -0.04, 0, 0.045, 0xe86a7a);
    [-0.2, 0.2].forEach((z) => {
      h.add(CONE, or, M(-0.02, 0.36, z, z > 0 ? 0.22 : -0.22, 0, 0, 0.13, 0.28, 0.15));
      h.add(CONE, 0xf7a9a9, M(0.04, 0.34, z, z > 0 ? 0.22 : -0.22, 0, 0, 0.075, 0.2, 0.09));
    });
    [-0.09, 0.02, 0.13].forEach((x) =>
      h.add(BOX, st, M(-0.02 + x * 0.3, 0.31 - Math.abs(x) * 0.1, x * 0.9, 0, 0, 0, 0.2, 0.04, 0.045)),
    );
    head.add(h.build(toon, ink));
    const eye = new THREE.MeshBasicMaterial({ color: 0x18204a }),
      shine = new THREE.MeshBasicMaterial({ color: 0xffffff });
    head.userData.eyes = [];
    [-0.155, 0.155].forEach((z) => {
      const e = new THREE.Mesh(BALL, eye);
      e.position.set(0.3, 0.05, z);
      e.scale.set(0.05, 0.085, 0.062);
      const s = new THREE.Mesh(BALL, shine);
      s.position.set(0.345, 0.085, z + 0.015);
      s.scale.setScalar(0.022);
      head.add(e, s);
      head.userData.eyes.push(e, s);
    });
    head.position.set(0.6, 0.95, 0);
    body.add(head);
    [
      [0.34, 0.15],
      [0.34, -0.15],
      [-0.34, 0.15],
      [-0.34, -0.15],
    ].forEach(([x, z]) => {
      const g = new THREE.Group(),
        l = new Batch();
      cyl(l, 0, -0.46, 0, 0.085, 0.46, or);
      ball(l, 0.03, -0.44, 0, 0.105, wh, 0.7, 1.2);
      g.add(l.build(toon, ink));
      g.position.set(x, 0.5, z);
      cat.add(g);
      legs.push(g);
    });
    let par = body,
      first = true;
    for (let i = 0; i < 6; i++) {
      const g = new THREE.Group(),
        l = new Batch();
      ball(l, 0, 0.1, 0, 0.085, i > 4 ? wh : i % 2 ? st : or, 1.6);
      g.add(l.build(toon, ink));
      g.position.set(first ? -0.5 : 0, first ? 0.72 : 0.17, 0);
      par.add(g);
      par = g;
      first = false;
      tail.push(g);
    }
    // collar and bell
    const c = new Batch();
    c.add(new THREE.TorusGeometry(0.2, 0.04, 8, 20), collar, M(0.43, 0.77, 0, 0, Math.PI / 2, 0.5));
    ball(c, 0.62, 0.64, 0, 0.07, C.yellow);
    body.add(c.build(toon, ink));
    cat.scale.setScalar(1.12);
    scene.add(cat);
    return { cat, body, head, legs, tail };
  }
  const { cat, body, head, legs, tail } = makeCat({ or: 0xf29a3a, st: 0xcf6f22, wh: 0xfff8ea });
  const me = {
    x: -10,
    z: 3.4,
    y: 0,
    vy: 0,
    vx: 0,
    vz: 0,
    face: -0.55,
    aim: -0.55,
    step: 0,
    meow: 0,
    floor: 0,
    ground: true,
    swim: false,
    yaw: 0,
    pitch: 0.3,
    dist: 6.4,
  };

  const ripple = new THREE.Mesh(
    new THREE.RingGeometry(0.9, 1, 28),
    new THREE.MeshBasicMaterial({ color: 0xffffff, transparent: true, depthWrite: false }),
  );
  ripple.rotation.x = -Math.PI / 2;
  ripple.visible = false;
  scene.add(ripple);

  await breathe();
  /* ---------- everyone else in town ---------- */
  function makePerson({
    skin = 0xffd9b8,
    hair = 0x3a2a3a,
    top = 0xffffff,
    legs: lc = C.navy,
    long = false,
    skirt = false,
    hat = 0,
    apron = 0,
    bag = 0,
  }) {
    const g = new THREE.Group(),
      b = new Batch(),
      limbs = [];
    b.add(new THREE.CylinderGeometry(0.2, 0.3, 0.78, 14), top, M(0, 1.12, 0));
    if (skirt) b.add(new THREE.CylinderGeometry(0.25, 0.44, 0.42, 14), lc, M(0, 0.72, 0));
    if (apron) box(b, 0, 0.62, 0.25, 0.4, 0.66, 0.08, apron, 0, -0.1);
    if (bag) box(b, 0, 0.85, -0.34, 0.46, 0.55, 0.26, bag);
    [-1, 1].forEach((s) => {
      b.add(CYL, top, M(s * 0.3, 1.18, 0.02, 0, 0, s * 0.22, 0.085, 0.5, 0.085));
      ball(b, s * 0.37, 0.9, 0.04, 0.095, skin);
    });
    cyl(b, 0, 1.45, 0, 0.1, 0.16, skin);
    ball(b, 0, 1.92, 0, 0.38, skin, 0.98);
    // hair: a cap set back from the face, then a fringe
    ball(b, 0, 2.02, -0.08, 0.415, hair, 0.95);
    [-0.23, -0.08, 0.09, 0.24].forEach((x, i) =>
      ball(b, x, 2.13 - Math.abs(x) * 0.25, 0.27 - Math.abs(x) * 0.35, 0.15, hair, 0.85),
    );
    [-1, 1].forEach((s) => ball(b, s * 0.36, 1.88, 0.02, 0.12, hair, 1.7));
    if (long) ball(b, 0, 1.6, -0.24, 0.33, hair, 1.35);
    if (hat) {
      ball(b, 0, 2.2, -0.03, 0.42, hat, 0.62);
      cyl(b, 0, 2.17, 0.1, 0.46, 0.05, hat);
    }
    g.add(b.build(toon, ink));
    [-0.14, 0.14].forEach((x) => {
      const e = new THREE.Mesh(BALL, eyeMat);
      e.position.set(x, 1.88, 0.355);
      e.scale.set(0.042, 0.075, 0.03);
      const c = new THREE.Mesh(BALL, blushMat);
      c.position.set(x * 1.65, 1.79, 0.315);
      c.scale.set(0.055, 0.03, 0.02);
      g.add(e, c);
    });
    [-0.13, 0.13].forEach((x) => {
      const l = new THREE.Group(),
        q = new Batch();
      cyl(q, 0, -0.72, 0, 0.1, 0.74, skirt ? skin : lc);
      box(q, 0, -0.75, 0.05, 0.225, 0.13, 0.36, C.dark);
      l.add(q.build(toon, ink));
      l.position.set(x, 0.75, 0);
      g.add(l);
      limbs.push(l);
    });
    scene.add(g);
    return { g, limbs };
  }
  const eyeMat = new THREE.MeshBasicMaterial({ color: 0x18204a }),
    blushMat = new THREE.MeshBasicMaterial({ color: 0xff9d9d });
  const folk = [];
  // standing about: looks, x, z, height of the ground, which way they face, what they say
  [
    [
      { hair: 0x2b2440, top: 0xffffff, legs: C.navy, long: true, skirt: true, bag: 0x7c1f2c },
      27.4,
      0.1,
      0,
      -0.4,
      "That clock has said three o'clock all day.",
    ],
    [{ hair: 0x7a4a2c, top: 0x2f7f67, apron: 0xfff0cf }, 42.6, 0.2, 0, -0.3, "You again! Mind the table legs."],
    [
      { hair: 0x2b2440, top: 0xe2452f, legs: 0x4a5270, hat: C.red },
      54.6,
      0.3,
      0,
      0.4,
      "Small cat, big road. Look both ways.",
    ],
    [
      { hair: 0x3a2a3a, top: 0x4c669c, legs: 0x4c669c, hat: C.yellow },
      71.5,
      0.2,
      0,
      0.2,
      "Something tasty is floating over those crates.",
    ],
    [
      { hair: 0x584060, top: 0xffffff, legs: 0x8a93b0, long: true },
      87.6,
      0.1,
      0,
      -0.2,
      "No medicine for cats. Pats are free, though.",
    ],
    [{ hair: 0xd8577a, top: 0x35b3a8, legs: 0x4a5270 }, 104.6, 0.2, 0, -0.3, "That shirt on the roof fits nobody."],
    [
      { hair: 0x8d93a8, top: 0x7d5f9c, legs: 0x4a5270, hat: 0x5c6480 },
      120.6,
      -5.6,
      1,
      0.3,
      "Swim off the shore some day. Nobody stops you.",
    ],
    [
      { hair: 0x3a2a3a, top: 0xfff0cf, legs: 0xc7573f, long: true, skirt: true },
      129.4,
      -5.9,
      1,
      -0.3,
      "There's a red gate on the hill, far west.",
    ],
    [
      { hair: 0xc9824a, top: 0x2d6fe0, legs: 0xffe0b0, hat: 0xffe2ae },
      60.4,
      116.6,
      null,
      0.5,
      "The water is lovely. Jump in!",
    ],
    [
      { hair: 0x8d93a8, top: C.navy, legs: 0x4a5270, hat: 0xffffff },
      248.6,
      -67.4,
      null,
      0.2,
      "You walked all this way? Good cat.",
    ],
  ].forEach(([look, x, z, y, ry, say], n) => {
    const p = makePerson(look);
    y = Math.max(y ?? -9, surface(x, z));
    p.g.position.set(x, y, z);
    const post = [x, z, 0.5, 0.5, y + 4];
    solid.push(post);
    folk.push({ ...p, solid: post, x, y, z, ry, say, tall: 2.7, kind: "stand", o: n * 1.3 });
  });
  await breathe();
  // walking: back and forth between two points
  [
    [
      { hair: 0x2b2440, top: 0xffc928, legs: C.navy, bag: C.red },
      8,
      60,
      1.15,
      1.7,
      "School's out! Race you to the station.",
    ],
    [
      { hair: 0x6b3a22, top: 0xf58ab0, legs: 0xffffff, long: true, skirt: true },
      100,
      58,
      1.0,
      1.5,
      "I keep forgetting what I came to buy.",
    ],
  ].forEach(([look, a, b, z, v, say], n) =>
    folk.push({
      ...makePerson(look),
      x: a,
      y: 0,
      z,
      a,
      b,
      dir: Math.sign(b - a),
      v,
      say,
      tall: 2.7,
      kind: "walk",
      o: n,
    }),
  );
  // a cyclist
  {
    const p = makePerson({ hair: 0x3a2a3a, top: 0x35b3a8, legs: 0x4a5270, hat: 0xffffff }),
      b = new Batch();
    [-0.62, 0.62].forEach((o) =>
      b.add(new THREE.TorusGeometry(0.4, 0.05, 8, 22), C.dark, M(0, 0.44, o, 0, Math.PI / 2, 0)),
    );
    box(b, 0, 0.72, 0, 0.08, 0.08, 1, C.red);
    box(b, 0, 0.5, -0.2, 0.08, 0.5, 0.08, C.red);
    box(b, 0, 0.5, 0.5, 0.08, 0.85, 0.08, C.red);
    box(b, 0, 1.3, 0.46, 0.62, 0.06, 0.08, C.dark);
    box(b, 0, 0.98, 0.8, 0.46, 0.34, 0.36, C.wood);
    const bike = new THREE.Group();
    bike.add(b.build(toon, ink));
    p.g.add(bike);
    bike.position.y = -0.42;
    p.g.position.y = 0.42;
    folk.push({
      ...p,
      x: -50,
      y: 0.42,
      z: 4.9,
      a: -50,
      b: 148,
      dir: 1,
      v: 5.2,
      say: "Ding ding! Coming through.",
      tall: 2.9,
      kind: "bike",
      o: 0,
    });
  }
  await breathe();
  // other cats: asleep, or on their own rounds
  [
    [{ or: 0x3b3d55, st: 0x2a2c42, wh: 0x565a78, collar: C.yellow }, "sleep", -28.8, -3.4, 0.05, "Zzz..."],
    [
      { or: 0xfaf6f0, st: 0xf29a3a, wh: 0xffffff, collar: 0x2d6fe0 },
      "sleep",
      62.2,
      -0.3,
      0.1,
      "Mrrp? Five more minutes.",
    ],
    [{ or: 0x9aa3b8, st: 0x737b98, wh: 0xffffff, collar: 0xf58ab0 }, "sleep", 124.8, -6.9, 1, "This is my platform."],
    [{ or: 0xffe0b0, st: 0xe0b070, wh: 0xffffff, collar: 0x2f7f67 }, "prowl", 66, 90, 2.3, "Nyaa. The pier. Trust me."],
    [{ or: 0x3b3d55, st: 0xfaf6f0, wh: 0xfaf6f0, collar: C.red }, "prowl", -14, 14, -6.6, "Nyaa! My garden."],
  ].forEach(([look, kind, a, b, c, say], n) => {
    const k = makeCat(look),
      me2 = kind === "sleep" ? { x: a, z: b, y: c } : { x: a, z: c, y: c < -1 ? 0.05 : 0, a, b, dir: 1, v: 1.9 };
    k.cat.scale.setScalar(0.92);
    folk.push({ ...me2, g: k.cat, k, kind, say, tall: 1.7, o: n * 2.1, ry: n * 1.9 });
    if (kind === "sleep") {
      // curled up: legs tucked, chin down
      k.body.position.y = -0.3;
      k.head.position.set(0.56, 0.74, 0.14);
      k.legs.forEach((l, i) => {
        l.rotation.z = i < 2 ? 1.45 : -1.45;
        l.position.y = 0.24;
      });
      k.head.userData.eyes.forEach((e, i) => {
        if (i % 2) e.visible = false;
        else e.scale.y = 0.012;
      });
      k.tail.forEach((q, i) => {
        q.rotation.set(i ? 0.34 : 1.2, 0, i ? 0.04 : 1.5);
      });
      solid.push([me2.x, me2.z, 1.1, 0.6, me2.y + 0.62]);
    }
  });
  const [pupil, shopper, cyclist, pinkCat, gardenCat] = folk.filter((f) => f.a !== undefined); // the ones on the move
  const talk = document.getElementById("talk"),
    bye = document.getElementById("bye");
  let talker = null;
  function live(t, dt) {
    let best = 2.8,
      who = null;
    for (const f of folk) {
      if (f.fall) continue; // rides.js has them
      const far = Math.hypot(f.x - camera.position.x, f.z - camera.position.z);
      f.g.visible = far < (f.g.visible ? 80 : 75);
      if (!f.g.visible && f.kind !== "bike") continue;
      {
        const near = far < (playing ? 38 : 70);
        if (f.inked !== near) {
          f.inked = near;
          f.lines ||= ((l) => {
            f.g.traverse((o) => {
              if (o.material === ink) l.push(o);
            });
            return l;
          })([]);
          f.lines.forEach((l) => (l.visible = near));
        }
      }
      const d = playing && !me.ride && !me.down ? Math.hypot(f.x - me.x, f.z - me.z, (f.y - me.y) * 0.6) : 99,
        close = (f.close = d < (f.close ? 3.1 : 2.6)); // a little slack, so nobody dithers at the edge
      if (d < best) {
        best = d;
        who = f;
      }
      if (f.a !== undefined) {
        const ahead = playing && Math.abs(me.z - f.z) < 1.4 && (me.x - f.x) * f.dir > 0 && Math.abs(me.x - f.x) < 3.2,
          off = (me.x - f.x) * f.dir,
          waits = playing && f.kind === "bike" && off > 8 && off < 14 && (hold || !bye.hidden),
          go = !reduce && !(close || ahead || waits); // the cyclist does not ride through the fireworks
        f.pace = lerp(f.pace ?? f.v, go ? f.v : 0, 1 - Math.exp(-dt * 5));
        f.x += f.dir * f.pace * dt;
        f.step = (f.step || 0) + f.pace * dt * (f.k ? 5.5 : f.kind === "bike" ? 2 : 3.4);
        const [lo, hi] = (!playing && f.beat) || [Math.min(f.a, f.b), Math.max(f.a, f.b)];
        if (f.x > hi) {
          f.dir = -1;
          if (!playing) f.x = hi;
        } else if (f.x < lo) {
          f.dir = 1;
          if (!playing) f.x = lo;
        }
      }
      // people are modelled facing the camera, cats facing along the street
      let want =
        f.a !== undefined && !(close && f.kind !== "bike")
          ? f.k
            ? f.dir > 0
              ? 0
              : Math.PI
            : (f.dir * Math.PI) / 2
          : close && f.kind !== "sleep"
            ? Math.atan2(me.x - f.x, me.z - f.z) - (f.k ? Math.PI / 2 : 0)
            : (f.ry ?? 0);
      f.turn = f.turn ?? want;
      f.turn += Math.atan2(Math.sin(want - f.turn), Math.cos(want - f.turn)) * (1 - Math.exp(-dt * 7));
      f.g.rotation.y = f.turn;
      f.g.position.set(f.x, f.y, f.z);
      const w = f.a !== undefined ? f.pace / f.v : 0;
      if (f.k && f.kind === "prowl") {
        f.k.legs.forEach((l, n) => (l.rotation.z = Math.sin(f.step + (n % 3 ? Math.PI : 0)) * 0.6 * w));
        f.k.tail.forEach((q, n) => (q.rotation.z = (n ? 0.16 : 0.95) + Math.sin(t * 2 - n * 0.6 + f.o) * 0.13));
      } else if (f.k) f.k.body.scale.set(1, 1 + Math.sin(t * 1.5 + f.o) * 0.025, 1);
      else if (f.kind === "bike")
        f.limbs.forEach((l, n) => (l.rotation.x = -0.7 + Math.sin(f.step + n * Math.PI) * 0.45));
      else {
        f.limbs.forEach((l, n) => (l.rotation.x = Math.sin((f.step || 0) + n * Math.PI) * 0.55 * w));
        f.g.position.y = f.y + (w > 0.1 ? Math.abs(Math.sin(f.step)) * 0.05 : 0);
        f.g.scale.y = 1 + Math.sin(t * 1.9 + f.o) * 0.008 + (close ? Math.max(0, Math.sin(t * 3)) * 0.012 : 0);
      }
    }
    if (who !== talker) {
      talker = who;
      if (who) {
        talk.textContent = (playing && day > 4 && who.eve) || who.say;
        if (who.k && who.kind !== "sleep") onSound("meow", who);
      }
    }
    if (who) {
      v3.set(who.x, who.y + who.tall, who.z).project(camera);
      const half = talk.offsetWidth / 2 + 8;
      talk.classList.toggle("on", v3.z < 1);
      talk.style.transform = `translate(${Math.round(clamp(((v3.x + 1) / 2) * W, half, W - half))}px,${Math.round(clamp(((1 - v3.y) / 2) * H, 130, H - 90))}px) translate(-50%,-100%)`;
    } else talk.classList.remove("on");
  }

  /* evening: other things to say, and the two from the far shore come to the station for the fireworks */
  [
    "The clock still says three. It is not three.",
    "Closing soon. The chairs are yours, though.",
    "Lanterns are lit! Now I can see you coming.",
    "Last machine off. Listen, crickets.",
    "Open late. Cats still not on the list.",
    "The shirt glows a little. I didn't plan that.",
    "Last train soon. Fireworks first.",
    "I came for the fireworks. You too?",
    "Best spot in town, right here. Look up!",
    "I left the lighthouse on. It'll manage.",
  ].forEach((s, i) => (folk[i].eve = s));
  const crowd = [
    [folk[8], 122.6, -0.9],
    [folk[9], 132.2, -0.7],
  ].map(([f, x, z]) => ({ f, there: [x, z, Math.PI], home: [f.x, f.z, f.ry], out: false }));
  function muster(on) {
    for (const c of crowd) {
      const [x, z, ry] = on ? c.there : c.home,
        f = c.f;
      if (c.out === on || f.fall || (on && Math.hypot(x - me.x, z - me.z) < 45)) continue; // never in plain sight
      c.out = on;
      Object.assign(f, { x, z, ry, turn: ry, y: surface(x, z) });
      f.solid[0] = x;
      f.solid[1] = z;
      f.solid[4] = f.y + 4;
    }
  }

  /* dust and drops */
  const bits = Array.from({ length: 44 }, () => {
    const m = new THREE.Mesh(
      BALL,
      new THREE.MeshBasicMaterial({ color: 0xffffff, transparent: true, depthWrite: false }),
    );
    m.visible = false;
    m.userData = { life: 0 };
    scene.add(m);
    return m;
  });
  let bit = 0;
  const spray = (n, water, x, y, z) => {
    if (reduce) return;
    for (let i = 0; i < n; i++) {
      const m = bits[bit++ % bits.length],
        a = Math.random() * 6.28,
        q = water ? 1 + Math.random() * 2.4 : 0.3 + Math.random() * 0.7;
      Object.assign(m.userData, {
        life: 1,
        water,
        size: water ? 0.06 + Math.random() * 0.09 : 0.13 + Math.random() * 0.13,
        vx: Math.cos(a) * q,
        vz: Math.sin(a) * q,
        vy: water ? 3 + Math.random() * 4 : 0.5 + Math.random() * 0.7,
      });
      m.position.set(x, y, z);
      m.material.color.setHex(water ? 0xdff4ff : 0xf3ead8);
      m.visible = true;
    }
  };
  const drift = (dt) =>
    bits.forEach((m) => {
      const u = m.userData;
      if (!m.visible) return;
      u.life -= dt * (u.water ? 1.3 : 2.1);
      if (u.life <= 0) {
        m.visible = false;
        return;
      }
      if (u.water) u.vy -= 13 * dt;
      m.position.x += u.vx * dt;
      m.position.y += u.vy * dt;
      m.position.z += u.vz * dt;
      m.scale.setScalar(u.size * (u.water ? 1 : 1.7 - u.life * 0.8));
      m.material.opacity = u.life * (u.water ? 0.95 : 0.6);
    });

  /* fireflies: a loose cloud that stays round the viewer and wraps at its edges */
  const FLY = 70,
    flyPos = new Float32Array(FLY * 3),
    flyHome = Array.from({ length: FLY }, () => [
      Math.random() * 44,
      0.5 + Math.random() * 3.2,
      Math.random() * 30,
      Math.random() * 6.28,
    ]);
  const flyGeo = new THREE.BufferGeometry();
  flyGeo.setAttribute("position", new THREE.BufferAttribute(flyPos, 3));
  const flyMat = new THREE.PointsMaterial({
    map: glowTex,
    color: 0xdcff7a,
    size: 0.75,
    transparent: true,
    opacity: 0,
    depthWrite: false,
    blending: THREE.AdditiveBlending,
    fog: false,
  });
  const flies = new THREE.Points(flyGeo, flyMat);
  flies.frustumCulled = false;
  scene.add(flies);
  function glowworms(t) {
    flyMat.opacity = smooth(1.95, 2.7, tod) * 0.95;
    flies.visible = flyMat.opacity > 0.02 && !me.inside;
    if (!flies.visible) return;
    const ox = L.x - 22,
      oz = (playing ? me.z : -4) - 15;
    flyHome.forEach(([x, y, z, o], i) => {
      const px = ox + ((((x + Math.sin(t * 0.5 + o) * 1.4 - ox) % 44) + 44) % 44),
        pz = oz + ((((z + Math.cos(t * 0.4 + o) * 1.2 - oz) % 30) + 30) % 30);
      flyPos[i * 3] = px;
      flyPos[i * 3 + 1] =
        Math.sin(t * 1.1 + o * 3) > -0.35
          ? y + Math.sin(t * 0.8 + o) * 0.5 + Math.max(0, playing ? surface(px, pz) : 0)
          : -50;
      flyPos[i * 3 + 2] = pz;
    });
    flyGeo.attributes.position.needsUpdate = true;
  }

  await breathe();
  /* taiyaki for play mode */
  const fish = [];
  {
    const s = new THREE.Shape();
    s.moveTo(0.5, 0);
    s.quadraticCurveTo(0.3, 0.36, -0.1, 0.3);
    s.quadraticCurveTo(-0.32, 0.24, -0.42, 0.06);
    s.lineTo(-0.7, 0.28);
    s.quadraticCurveTo(-0.6, 0, -0.7, -0.28);
    s.lineTo(-0.42, -0.06);
    s.quadraticCurveTo(-0.32, -0.24, -0.1, -0.3);
    s.quadraticCurveTo(0.3, -0.36, 0.5, 0);
    const b = new Batch();
    b.add(
      new THREE.ExtrudeGeometry(s, {
        depth: 0.14,
        bevelEnabled: true,
        bevelSize: 0.05,
        bevelThickness: 0.05,
        bevelSegments: 2,
      }),
      0xd98a35,
      M(0, 0, -0.07),
    );
    [-0.13, 0.13].forEach((z) => {
      ball(b, 0.24, 0.07, z, 0.045, 0x5a2c12);
      ball(b, -0.05, 0, z, 0.09, 0xb96a22, 1.3);
    });
    [
      [-26.5, -1.1, 1.55],
      [-30, 7, 0.9],
      [-1, -13, 0.9],
      [9, -5.5, 0.9],
      [32, -4.4, 0.9],
      [38.4, 9.2, 0.9],
      [56, 4.6, 2.3],
      [73.9, -0.6, 2.1],
      [80, -4.4, 0.9],
      [97, 8.6, 2],
      [106, 2, 0.9],
      [118, -6.4, 1.9],
      [-84, 79, null],
      [252, -67, null],
      [-112, -42.5, 1],
      [62, 117, null],
      [108, -71, null],
      [-60, -24, null],
      [214, 25, null],
      [44, 20, null],
    ].forEach(([x, z, y]) => {
      const m = b.build(toon, ink);
      m.visible = false;
      m.userData = { x, y, z };
      m.position.set(m.userData.x, m.userData.y, m.userData.z);
      scene.add(m);
      fish.push(m);
    });
  }

  /* ---------- where the camera stands at each stop ---------- */
  // pos, look, time of day (0 noon to 3 night), where the cat waits
  let playing = false;
  let stops = [],
    narrow = false,
    W = 1,
    H = 1;
  /* Phones that cannot keep up in play mode get a lighter picture, one step at a time: sharpness, then shadow detail. From
     the first step shadows are redrawn every other frame. If no step helps, something else sets the pace, so it all goes back. */
  const ECO = [
      [1, 1],
      [0.8, 1],
      [0.65, 0.5],
      [0.5, 0.5],
    ],
    eco = { on: matchMedia("(pointer:coarse)").matches, level: 0, t: -2, n: 0, sum: 0, bad: 0, first: 0 };
  function setEco(level) {
    eco.level = level;
    eco.t = -1;
    eco.n = eco.sum = eco.bad = 0;
    const l = level,
      size = shadowSize * ECO[l][1];
    if (sun.shadow.mapSize.x !== size) {
      sun.shadow.mapSize.setScalar(size);
      sun.shadow.map?.dispose();
      sun.shadow.map = null;
    }
    renderer.shadowMap.autoUpdate = !l && !touch;
    renderer.shadowMap.needsUpdate = true;
    renderer.setPixelRatio(ratio());
    renderer.setSize(W, H, false);
  }
  const ratio = () => Math.min(devicePixelRatio, Math.min(W, H) < 600 ? 1.75 : 2) * ECO[eco.level][0];
  function pace(ms) {
    if ((eco.t += ms / 1000) < 0) return;
    eco.n++;
    eco.sum += Math.min(ms, 200);
    if (eco.t < 1.5) return;
    const avg = eco.sum / eco.n;
    eco.t = eco.n = eco.sum = 0;
    if (avg < 21) {
      eco.bad = 0;
      return;
    }
    if (++eco.bad < 2) return; // under 48 frames a second, twice in a row
    if (!eco.level) eco.first = avg;
    if (eco.level < ECO.length - 1) setEco(Math.min(ECO.length - 1, eco.level + (avg > 34 ? 2 : 1)));
    else {
      eco.on = false;
      if (avg > eco.first * 0.93) setEco(0);
    }
  }
  function frame() {
    W = innerWidth;
    H = canvas.clientHeight || innerHeight;
    const a = W / H;
    narrow = a < 0.95;
    renderer.setPixelRatio(ratio());
    renderer.setSize(W, H, false);
    renderer.shadowMap.needsUpdate = true;
    camera.aspect = a;
    if (playing) camera.fov = narrow ? 68 : 54;
    camera.updateProjectionMatrix();
    const S = (p, l, t, c, z = 3.4) => ({ p: new THREE.Vector3(...p), l: new THREE.Vector3(...l), t, c, z });
    if (narrow) {
      const far = clamp(15 / a, 22, 32); // far enough back to fit a whole shop
      stops = [
        S([0.5, 2.6, 20], [0.7, 4.7, -8], 0, 2, -0.2),
        S([-28, 3, 19], [-27.4, 5.8, -8], 0.3, -27.4, 0.2),
        ...SHOP_X.map((x, i) =>
          S([x, 5.4, far], [x, 1.7 - (far - 18) * 0.06, F], [0.7, 1, 1.3, 1.6, 1.95, 2.35][i], x + 1.5),
        ),
        S([STATION_X - 1, 3.8, 24], [STATION_X - 1, 5.6, -8], 3, STATION_X, 0.6),
      ];
    } else {
      const back = clamp(27 / a, 16.8, 19),
        off = 1.9 * clamp(a / 1.6, 0.8, 1.25);
      stops = [
        S([-9.5, 1.9, 15], [-7.2, 5.45, -8], 0, -2.6, 0.1),
        S([-27, 2.2, 15.5], [-26, 6, -8], 0.3, -29.6, 0),
        ...SHOP_X.map((x, i) =>
          S([x - off - 0.9, 3.3, back], [x - off, 3.9, F], [0.7, 1, 1.3, 1.6, 1.95, 2.35][i], x + 1.2, 2.7),
        ),
        S([STATION_X - 3.5, 2.8, 17], [STATION_X - 2.6, 5.5, -8], 3, STATION_X + 1.6, 0.6),
      ];
    }
    // in the scroll view the walkers keep to a stretch where they never pass behind a subtitle
    {
      const card = document.querySelector(".card"),
        z = 1.7,
        seen = 2 * Math.tan(THREE.MathUtils.degToRad(17.5)) * a * (stops[2].p.z - z),
        mid = stops[2].l.x - SHOP_X[0];
      const lo = narrow ? -4 : clamp(mid + ((card.offsetLeft + card.offsetWidth) / W - 0.5) * seen + 0.7, -6, 1),
        hi = narrow ? 4 : clamp(SHOP_X[1] - SHOP_X[0] + mid - seen / 2 - 0.7, lo + 2.5, 4.5);
      [
        [pupil, 0],
        [pinkCat, 3],
        [shopper, 4],
      ].forEach(([f, i]) => (f.beat = [SHOP_X[i] + lo, SHOP_X[i] + hi]));
      gardenCat.beat = [-8, 3];
      cyclist.beat = [STATION_X - 11, 148];
    }
    // name: laid out like the heading it stands in for
    const vh = 2 * 150 * Math.tan(THREE.MathUtils.degToRad(17.5)),
      vw = vh * a,
      pad = (clamp(0.04 * W, 18, 64) / W) * vw;
    const w = Math.min(
        narrow ? vw - pad * 1.3 : vw * 0.62,
        vh * (narrow ? 0.4 : H < 500 ? 0.42 : 0.56) * name.userData.ar,
      ),
      h = w / name.userData.ar;
    name.scale.set(h, h, 1);
    name.userData.home = [-vw / 2 + pad * 0.8 + w / 2, vh / 2 - vh * Math.max(0.1, H < 500 ? 72 / H : 0) - h / 2, vh];
  }
  addEventListener("resize", () => {
    if (innerWidth !== W || canvas.clientHeight !== H) frame();
  });
  frame(); // a browser bar sliding away is no reason to redraw everything

  /* ---------- pointer ---------- */
  const ptr = { x: 0, y: 0, sx: 0, sy: 0, down: false, cx: 0, cy: 0 };
  addEventListener("pointermove", (e) => {
    if (ptr.down && e.pointerId !== ptr.id) return;
    ptr.cx = e.clientX;
    ptr.cy = e.clientY;
    if (e.pointerType === "mouse") {
      ptr.x = (e.clientX / innerWidth) * 2 - 1;
      ptr.y = (e.clientY / innerHeight) * 2 - 1;
    }
  });
  const ray = new THREE.Raycaster(),
    hitMat = new THREE.MeshBasicMaterial({ visible: false });
  const hits = SHOP_X.map((x, i) => {
    const m = new THREE.Mesh(new THREE.BoxGeometry(10, 8, 5), hitMat);
    m.position.set(x, 4, F - 1.5);
    m.userData.url = urls[i];
    scene.add(m);
    return m;
  });
  const catHit = new THREE.Mesh(new THREE.BoxGeometry(2, 1.8, 1.2), hitMat);
  catHit.position.y = 0.8;
  cat.add(catHit);
  const pick = (e) => {
    ray.setFromCamera(new THREE.Vector2((e.clientX / innerWidth) * 2 - 1, 1 - (e.clientY / H) * 2), camera);
    return ray.intersectObjects([catHit, ...hits], false)[0]?.object;
  };
  const bubble = document.getElementById("meow");
  const hop = () => {
    if (me.ride || me.down || hold) return;
    if (playing)
      me.ask = 0.13; // remembered for a moment, so a press just before landing still counts
    else if (me.ground) {
      me.vy = me.swim ? 13 : 8.6;
      me.ground = false;
      onSound("jump");
    }
  };
  canvas.addEventListener("pointermove", (e) => {
    if (!playing) canvas.style.cursor = pick(e) ? "pointer" : "";
  });
  canvas.addEventListener("click", (e) => {
    if (playing) return;
    const o = pick(e);
    if (!o) return;
    if (o === catHit) {
      hop();
      me.meow = 1.4;
      onSound("meow");
    } else open(o.userData.url, "_blank", "noopener");
  });
  // mouse: drag to look round. Touch: the first finger is a stick, anywhere on screen.
  const eye = { on: false, id: -1, x: 0, y: 0 },
    stick = document.getElementById("stick"),
    knob = stick.firstElementChild,
    RUN = 60;
  let held = "";
  // the stick never moves: it is worked from its own centre, and a thumb may land a little outside the ring
  const base = () => {
    const r = stick.getBoundingClientRect();
    return [r.left + r.width / 2, r.top + r.height / 2];
  };
  const onStick = (e) => {
    const [x, y] = base();
    return Math.hypot(e.clientX - x, e.clientY - y) < stick.offsetWidth * 0.5 + 34;
  };
  const look = (dx, dy) => {
    if (me.ride) {
      me.look -= dx;
      me.lookT = 1.2;
    } else me.yawT -= dx;
    me.pitch = clamp(me.pitch + dy, 0.08, 1.05);
  };
  canvas.addEventListener("pointerdown", (e) => {
    if (playing && e.pointerType !== "mouse" && !eye.on && (ptr.down || !onStick(e))) {
      Object.assign(eye, { on: true, id: e.pointerId, x: e.clientX, y: e.clientY });
      canvas.setPointerCapture(e.pointerId);
    }
  });
  canvas.addEventListener("pointermove", (e) => {
    if (playing && eye.on && e.pointerId === eye.id) {
      look((e.clientX - eye.x) * 0.0085, (e.clientY - eye.y) * 0.0055);
      eye.x = e.clientX;
      eye.y = e.clientY;
    }
  });
  function thumb() {
    const on = ptr.down && ptr.touch,
      dx = on ? ptr.cx - ptr.ox : 0,
      dy = on ? ptr.cy - ptr.oy : 0,
      far = Math.hypot(dx, dy),
      now = on ? `${dx | 0},${dy | 0}` : "";
    if (now === held) return;
    held = now;
    stick.classList.toggle("on", on);
    stick.classList.toggle("run", far > RUN);
    const k = far > 42 ? 42 / far : 1;
    knob.style.transform = on ? `translate(${dx * k}px,${dy * k}px)` : "";
  }
  canvas.addEventListener("pointerdown", (e) => {
    if (playing && !ptr.down && e.pointerId !== eye.id) {
      ptr.down = true;
      ptr.id = e.pointerId;
      ptr.touch = e.pointerType !== "mouse";
      ptr.ox = ptr.cx = e.clientX;
      ptr.oy = ptr.cy = e.clientY;
      if (ptr.touch) [ptr.ox, ptr.oy] = base();
      canvas.setPointerCapture(e.pointerId);
    }
  });
  canvas.addEventListener("pointermove", (e) => {
    if (playing && ptr.down && !ptr.touch) look(e.movementX * 0.006, e.movementY * 0.004);
  });
  const jump = document.getElementById("jump"),
    rideBtn = document.getElementById("ride");
  let brake = false,
    thumbJump = false; // held: the jump goes all the way up
  jump.addEventListener("pointerdown", (e) => {
    e.preventDefault();
    brake = !!me.ride;
    thumbJump = true;
    hop();
  });
  ["pointerup", "pointercancel", "pointerleave"].forEach((n) =>
    jump.addEventListener(n, () => (brake = thumbJump = false)),
  );
  /* going in and out: a blink of dark, then the other side of the door */
  const fade = document.getElementById("fade"),
    rooms = [];
  let doorway = null,
    passing = false;
  // what the paws, the body and the camera are in the middle of; cleared whenever the cat is put somewhere
  const FEEL = {
    ask: 0,
    cut: false,
    coy: 0,
    swing: 0,
    hand: 9,
    back: 0,
    lead: 0,
    side: 0,
    idle: 0,
    sit: 0,
    tilt: 0,
    skid: 0,
    sq: 0,
    sqv: 0,
    ix: 0,
    iz: 0,
  };
  const kitty = (o) =>
    Object.assign(
      me,
      {
        vx: 0,
        vz: 0,
        vy: 0,
        tx: 0,
        tz: 0,
        show: null,
        on: null,
        pitch: 0.3,
        safe: 1,
        ground: true,
        swim: false,
        okx: o.x,
        okz: o.z,
        ...FEEL,
      },
      o,
    );
  function leaveRoom() {
    if (me.inside) {
      me.inside.group.visible = false;
      me.inside = null;
    }
    doorway = null;
  }
  function pass() {
    const d = doorway;
    if (!d || passing) return;
    passing = true;
    fade.classList.add("on");
    onSound("door");
    setTimeout(() => {
      if (playing) {
        if (me.inside) {
          const o = me.inside.door,
            yaw = o.face > 0 ? -Math.PI / 2 : Math.PI / 2;
          leaveRoom();
          const y = surface(o.x, o.z + o.face * 0.5);
          kitty({
            x: o.x,
            z: o.z + o.face * 0.5,
            y,
            floor: y,
            lift: y,
            yaw,
            yawT: yaw,
            face: yaw,
            aim: yaw,
            up: undefined,
          });
        } else {
          const i = doors.indexOf(d);
          rooms[i] ||= buildRoom(
            {
              THREE,
              Batch,
              box,
              cyl,
              ball,
              M,
              CYL,
              C,
              rng,
              sign,
              solid,
              toon,
              ink,
              buildPanes,
              scene,
              makePerson,
              makeCat,
              folk,
              eats: [],
              project: projects[d.shop],
            },
            d,
            i,
          );
          me.inside = rooms[i];
          me.inside.group.visible = true;
          const yaw = Math.PI / 2;
          kitty({
            x: rooms[i].x,
            z: rooms[i].z + ROOM.d / 2 - 4.3,
            y: 0,
            floor: 0,
            lift: 0,
            yaw,
            yawT: yaw,
            face: yaw,
            aim: yaw,
            up: undefined,
            dist: 2.4,
            want: 2.4,
          });
        }
      }
      setTimeout(() => {
        fade.classList.remove("on");
        passing = false;
      }, 90);
    }, 230);
  }
  const use = () => {
    if (passing || me.down || hold) return;
    if (!me.ride && doorway)
      pass(); // the button says "Go in", so the door wins over a parked ride
    else rides?.use();
  };
  rideBtn.addEventListener("click", () => {
    use();
    document.getElementById("play").focus({ preventScroll: true });
  });
  ["pointerup", "pointercancel"].forEach((n) =>
    addEventListener(n, (e) => {
      if (e.pointerId === ptr.id) ptr.down = false;
      if (e.pointerId === eye.id) {
        eye.on = false;
        eye.id = -1;
      }
    }),
  );
  // browsers only send a click for the first finger; with a thumb on the stick, buttons need this
  addEventListener("pointerup", (e) => {
    if (playing && e.pointerType === "touch" && !e.isPrimary)
      e.target.closest?.("#play button:not(#jump), #play a")?.click();
  });
  const keys = {};
  addEventListener("keyup", (e) => (keys[e.code] = false));
  addEventListener("blur", () => {
    for (const k in keys) keys[k] = false;
  });
  addEventListener("keydown", (e) => {
    if (!playing) return;
    if (rides?.map.open) {
      if (e.code === "KeyM" && !e.repeat) rides.map.show(false);
      return;
    }
    if (e.code === "KeyM" && !e.repeat) {
      for (const k in keys) keys[k] = false;
      ptr.down = false;
      rides?.map.show(true);
      return;
    }
    if (e.code === "KeyE" && !e.repeat) use();
    if (e.code === "Space" && !e.repeat) hop();
    keys[e.code] = true;
    if (e.code.startsWith("Arrow") || (e.code === "Space" && document.activeElement?.tagName !== "BUTTON"))
      e.preventDefault();
  });
  // props around the shops and the station
  [11.8, 9, 9.4, 10.4, 8.8, 9.4].forEach((w, n) => solid.push([SHOP_X[n], F - 2.4, w, 4.8, 8]));
  poles.forEach((x) => solid.push([x, -0.9, 0.36, 0.36, 12]));
  solid.push(
    [-23.5, -0.95, 1.15, 0.9, 2.2],
    [-22.2, -0.95, 1.15, 0.9, 2.2],
    [-26.5, -1.1, 2.2, 0.6, 0.62],
    [CX + 3.2, -7.7, 0.5, 0.5, 1.35],
    [CX - 3.2, -13.4, 0.3, 0.3, 5],
    [18.8, -0.6, 0.7, 0.7, 1.9],
    [20.4, -0.6, 2.4, 0.5, 0.7],
    [27.6, -0.6, 2.4, 0.5, 0.7],
    [37.7, 0, 1, 1, 1.07],
    [37.1, -0.1, 0.5, 0.5, 0.65],
    [38.3, -0.1, 0.5, 0.5, 0.65],
    [39.6, -0.2, 0.8, 0.3, 1.2],
    [52.9, 0.2, 1.7, 0.5, 1],
    [73.9, -0.6, 1.2, 0.6, 1.12],
    [68.4, -0.7, 1.3, 1.4, 0.85],
    [91.7, -1.2, 1.15, 0.9, 2.2],
    [100.8, -0.75, 2.3, 0.6, 1.6],
    [STATION_X, -7.1, 27, 5, 1],
    [STATION_X + 10.8, -6.7, 4.4, 3.2, 6],
    [STATION_X + 0.4, -5.25, 4.6, 0.2, 4],
    [STATION_X - 6.6, -5.9, 2.3, 0.6, 1.52],
    [STATION_X + 5, -5.9, 2.3, 0.6, 1.52],
    [STATION_X + 6.6, -2.2, 1.15, 0.9, 2.2],
    [STATION_X + 7.9, -2.2, 1.15, 0.9, 2.2],
  );
  for (let n = 0; n < 4; n++) solid.push([STATION_X + 11.8, -4.3 + n * 0.38, 2, 0.4, 0.95 - n * 0.22]);
  solid.push(
    [STATION_X - 10.5, -6.6, 0.2, 0.2, 5],
    [STATION_X - 4.5, -6.6, 0.2, 0.2, 5],
    [STATION_X + 1.5, -6.6, 0.2, 0.2, 5],
    [STATION_X + 7.5, -6.6, 0.2, 0.2, 5],
    [STATION_X + 3.6, -1.4, 0.2, 0.2, 5],
    [STATION_X - 9, -1.4, 0.2, 0.2, 5],
    [-40, -14.2, 108, 0.7, 1.18],
    [-40, -15.4, 110, 2, 0],
    [-34, -8.2, 57, 0.14, 0.92],
    [8, -8.2, 11, 0.14, 0.92],
  );
  const RAD = 0.34;
  let trainV = 0;
  // sent flying: no control until the cat has landed and shaken it off
  function knockCat(vx, vz, vy) {
    if (me.down || me.safe > 0) return;
    Object.assign(me, {
      vx,
      vz,
      vy,
      y: me.y + 0.05,
      ground: false,
      down: 1.25,
      roll: 0,
      rollV: clamp(Math.hypot(vx, vz) * 0.9, 5, 13),
    });
    me.face = me.aim = Math.atan2(-vz, vx);
    onSound("hit");
    if (!reduce) spray(8, false, me.x, me.y + 0.5, me.z);
  }
  const train = [0, TRACK_Z, 24.4, 2.6, 3.7]; // moves, so it is checked separately
  const by = [],
    close = []; // what the cat could touch this frame
  function gather() {
    by.length = close.length = 0;
    for (const b of solid) if (Math.abs(me.x - b[0]) < b[2] / 2 + 2 && Math.abs(me.z - b[1]) < b[3] / 2 + 2) by.push(b);
    if (rides)
      for (const m of rides.movers) if (Math.abs(m.box[0] - me.x) < 5 && Math.abs(m.box[1] - me.z) < 5) close.push(m);
  }
  function settle() {
    const push = ([x, z, w, d, h], sideways) => {
      const dx = me.x - x,
        dz = me.z - z,
        ox = w / 2 + RAD - Math.abs(dx),
        oz = d / 2 + RAD - Math.abs(dz);
      if (ox <= 0 || oz <= 0 || me.y >= h - 0.32) return;
      if (ox < RAD && oz < RAD && !sideways) {
        // past the end of both sides: the corner is round, and the cat slips by instead of catching on it
        const u = RAD - ox,
          v = RAD - oz,
          far = Math.hypot(u, v);
        if (far >= RAD) return;
        const nx = (u / far) * Math.sign(dx),
          nz = (v / far) * Math.sign(dz),
          into = me.vx * nx + me.vz * nz;
        me.x += nx * (RAD - far);
        me.z += nz * (RAD - far);
        if (into < 0) {
          me.vx -= nx * into * (me.down ? 1.4 : 1);
          me.vz -= nz * into * (me.down ? 1.4 : 1);
        }
      } else if (ox < oz && !sideways) {
        const s = Math.sign(dx) || 1;
        me.x += s * ox;
        if (me.vx * s < 0) me.vx = me.down ? me.vx * -0.4 : 0;
      } else {
        const s = Math.sign(dz) || 1;
        me.z += s * oz;
        if (me.vz * s < 0) me.vz = me.down ? me.vz * -0.4 : 0;
      }
    };
    for (let n = 0; n < 3; n++) {
      for (const m of close) push(m.box);
      for (const b of by) push(b);
    } // walls have the last word
    // squeezed into a wall by a gap narrower than the cat: back to where it last fitted
    if (by.some(([x, z, w, d, h]) => me.y < h - 0.32 && Math.abs(me.x - x) < w / 2 && Math.abs(me.z - z) < d / 2)) {
      if (Math.hypot(me.x - me.okx, me.z - me.okz) < 2) {
        me.x = me.okx;
        me.z = me.okz;
      }
    } else {
      me.okx = me.x;
      me.okz = me.z;
    }
    if (express.visible) {
      if (
        Math.abs(trainV) > 3 &&
        !me.down &&
        !(me.safe > 0) &&
        me.y < 3.2 &&
        Math.abs(me.x - train[0]) < train[2] / 2 + RAD &&
        Math.abs(me.z - TRACK_Z) < 1.3 + RAD
      ) {
        knockCat(trainV * 0.7, (me.z > TRACK_Z ? 1 : -1) * 7, 11);
        onSay("train");
      }
      const z = me.z;
      push(train, true);
      if (me.z > z && me.y < 1 && Math.abs(me.x - STATION_X) < 13.9) {
        me.y = 1;
        me.z = Math.max(me.z, -9.2);
      } // nudged by an arriving train: up onto the platform
    }
    // highest thing under the paws
    const ground = surface(me.x, me.z);
    me.swim = ground < SEA - 0.5;
    me.floor = Math.max(ground, SEA - 0.5);
    for (const [x, z, w, d, h] of by)
      if (h > me.floor && me.y >= h - 0.33 && Math.abs(me.x - x) < w / 2 + RAD && Math.abs(me.z - z) < d / 2 + RAD) {
        me.floor = h;
        me.swim = false;
      }
    me.on = null;
    for (const m of close) {
      const [x, z, w, d, h] = m.box;
      if (h > me.floor && me.y >= h - 0.33 && Math.abs(me.x - x) < w / 2 + RAD && Math.abs(me.z - z) < d / 2 + RAD) {
        me.floor = h;
        me.swim = false;
        me.on = m.v;
      }
    }
  }
  // pull the camera in when a building, a treetop or a hill would come between it and the cat
  let tallNear = [],
    crownNear = []; // only what stands around the cat, gathered once a frame
  const around = () => {
    const R = 13;
    tallNear = solid.filter(
      (s) => s[4] >= 3.5 && s[2] > 3 && Math.abs(me.x - s[0]) < s[2] / 2 + R && Math.abs(me.z - s[1]) < s[3] / 2 + R,
    );
    crownNear = leaves.filter((l) => Math.abs(me.x - l[0]) < l[3] + R && Math.abs(me.z - l[2]) < l[3] + R);
  };
  const shaded = (x, z) => shades.some(([a, w, b]) => Math.abs(x - a) < w / 2 + 0.35 && z > b - 0.25 && z < b + 1.75);
  const blocked = (x, y, z) =>
    me.inside
      ? Math.abs(x - me.inside.x) > ROOM.w / 2 - 0.35 ||
        Math.abs(z - me.inside.z) > ROOM.d / 2 - 0.35 ||
        y > ROOM.h - 0.3
      : y < Math.max(surface(x, z), SEA) + 0.35 ||
        (y > 2.25 && y < 3.8 && shaded(x, z)) ||
        tallNear.some(
          ([a, b, w, d, h]) => y < h + 0.6 && Math.abs(x - a) < w / 2 + 0.45 && Math.abs(z - b) < d / 2 + 0.45,
        ) ||
        crownNear.some(([a, b, c, r]) => (x - a) ** 2 + (y - b) ** 2 + (z - c) ** 2 < r * r);
  // how far back from the cat the camera can go along a line before something is in the way
  function room(x, y, z, yaw, ch, sh, full) {
    const c = Math.cos(yaw) * ch,
      n = Math.sin(yaw) * ch;
    let d = 0.3;
    while (d < full && !blocked(x - c * d, y + sh * d, z + n * d)) d += 0.2;
    if (d >= full) return full;
    let lo = d - 0.2,
      hi = d;
    for (let k = 0; k < 5; k++) {
      const mid = (lo + hi) / 2;
      if (blocked(x - c * mid, y + sh * mid, z + n * mid)) hi = mid;
      else lo = mid;
    }
    return lo;
  }

  const site = document.getElementById("site");
  let score = 0,
    near = -1;
  const HOME = {
    x: -14,
    y: 0,
    z: 1.2,
    vx: 0,
    vz: 0,
    vy: 0,
    floor: 0,
    ground: true,
    swim: false,
    face: 0,
    aim: 0,
    yaw: 0,
    yawT: 0,
    pitch: 0.3,
    dist: 6.4,
    want: 6.4,
    clear: 0,
    lift: 0,
    look: 0,
    lookT: 0,
    down: 0,
    safe: 0,
    roll: 0,
    tx: 0,
    tz: 0,
    show: null,
    on: null,
    inside: null,
    ...FEEL,
  };
  const home = document.getElementById("home");
  home.addEventListener("click", () => {
    rides?.leave(true);
    leaveRoom();
    Object.assign(me, HOME);
    home.hidden = true;
    document.getElementById("play").focus();
  });
  function play(on) {
    playing = on;
    setEco(eco.level);
    eco.t = -1.5;
    farHills.visible = parked.visible = paving.visible = !on;
    eye.on = false;
    if (touch) {
      scene.fog.near = on ? 34 : 46;
      scene.fog.far = on ? FAR : 300;
      paneMat.uniforms.reach.value = on ? FAR * 0.86 : 1e5;
    }
    home.hidden = true;
    playT = 6;
    sea.position.set(60, SEA, -181);
    sea.scale.y = on ? 3 : 1;
    const sc = sun.shadow.camera,
      e = on ? 42 : 26;
    sc.left = -e;
    sc.right = e;
    sc.top = on ? 42 : 20;
    sc.bottom = on ? -42 : -16;
    sc.far = on ? 160 : 110;
    sc.updateProjectionMatrix();
    canvas.style.cursor = "";
    fish.forEach((f) => (f.visible = on));
    across.visible = ring.visible = on;
    clouds.forEach((c) => (c.m.visible = !on));
    site.hidden = true;
    near = -1;
    ptr.down = false;
    for (const k in keys) keys[k] = false;
    camera.fov = on ? (narrow ? 68 : 54) : 35;
    camera.updateProjectionMatrix();
    leaveRoom();
    hold = 0;
    moonlit = false;
    day = dayV = 0; // every round starts at noon
    hues = on ? ROUND : DAY;
    U.orb.value.copy(ORB);
    U.disc.value.set(0, 0, 0, 0);
    glows.visible = !on; // the open town has its own lamps and gulls, a draw call for each kind
    gulls.forEach((g) => (g.visible = !on));
    if (life) {
      life.root.visible = on;
      life.reset();
    }
    muster(false);
    courier?.reset();
    courier?.visible(on);
    rides?.show(on);
    if (on) {
      score = 0;
      onScore(0, fish.length);
      Object.assign(me, HOME);
    } else {
      Object.assign(me, { ride: null, down: 0, safe: 0, roll: 0, show: null, y: 0, floor: 0 });
      rideBtn.hidden = true;
      me.ground = true;
      me.swim = false;
      me.face = me.aim = -0.55;
      relax();
      snap = true;
    }
  }

  /* what the paws are on, for the sound of a step */
  const underfoot = () => {
    if (!playing) return "stone";
    const { x, z } = me,
      y = surface(x, z);
    if (me.inside || me.floor > y + 0.1) return "wood"; // floorboards, roofs, crates
    const h = land(x, z);
    if (x > -150 && x < 270 && z > -13.2 && z < 39.3 && h < 0.2) return z < -8.8 ? "gravel" : "stone";
    if (nearRoad(x, z, 3.7) || (x > 280 && cityHeight(x, z) > h)) return "stone";
    if (shore(x, z) < 5) return "sand";
    return Math.abs(x + 84) < 2.2 && z < 82 ? "gravel" : "grass";
  };
  // what the listener is near: one object, refilled every frame
  const heard = {};

  /* ---------- the loop ---------- */
  const P = new THREE.Vector3(),
    L = new THREE.Vector3(),
    A = new THREE.Color(),
    B = new THREE.Color(),
    A2 = new THREE.Color(),
    v3 = new THREE.Vector3();
  /* the round is done: night falls, and the camera turns to the fireworks over the station */
  let hold = 0,
    moonlit = false,
    gaze = 0;
  function allDone() {
    moonlit = true;
    hold = 4.4;
    me.vx = me.vz = 0;
    courier.finale(STATION_X, -48);
    me.meow = 2;
    onSound("meow");
    onSound("finale");
    onSay("end");
  }
  /* things that never move need no arithmetic every frame; small signs are dropped once they are specks */
  const specks = [];
  const freeze = (o) => {
    if (!o || o.userData.still || o.userData.turns) return;
    o.updateMatrixWorld(true);
    o.updateMatrixWorld = () => {};
    o.userData.still = true;
  };
  const letters = (g) =>
    g.children.forEach((m) => {
      if (m.isMesh && m.material.map && !m.userData.seen) {
        m.geometry.computeBoundingSphere();
        m.userData.seen = Math.max(38, m.geometry.boundingSphere.radius * 60);
        specks.push(m);
      }
    });
  function settleWorld() {
    [...across.children, ...cityGroup.children].forEach((o) => {
      if (o !== cityGroup) freeze(o);
    });
    across.children.forEach(letters);
    letters(cityGroup);
  }
  let tileT = 0,
    tock = false,
    raf = 0,
    jobT = 0,
    playT = 0,
    trainDue = false,
    tod = 0,
    catGoal = 0,
    snap = true,
    last = performance.now(),
    clock = 0;
  /* The hour in play mode: 0 at noon, one more for each parcel, 6 at night. It eases like a weight on a spring, about twelve
     seconds to settle, so two quick deliveries run together. A new round winds the day back in three or four. */
  let day = 0,
    dayV = 0,
    hues = DAY;
  const delivered = () => {
    if (moonlit) return 6;
    if (courier.delivered !== undefined) return courier.delivered;
    let n = 0;
    for (const s of courier.shops) if (s.done) n++;
    return n;
  };
  function pass24(dt) {
    const to = delivered(),
      w = to < day - 0.5 ? 1.6 : 0.48;
    dayV += (w * w * (to - day) - 2 * w * dayV) * dt;
    day = clamp(day + dayV * dt, 0, 6);
    muster(to > 2);
    return me.inside ? 0.2 : day; // indoors the lights are on
  }
  const mixRaw = (out, k, i, f) => {
    A.setHex(hues[i][k], THREE.LinearSRGBColorSpace);
    B.setHex(hues[i + 1][k], THREE.LinearSRGBColorSpace);
    out.copy(A).lerp(B, f);
  };
  const mixLit = (out, k, i, f) => {
    A.setHex(hues[i][k]);
    B.setHex(hues[i + 1][k]);
    out.copy(A).lerp(B, f);
  };

  const LEG = legs.map((l) => l.position.clone()),
    TROT = [0, 0.5, 0.5, 0],
    BOUND = [0, 0.13, 0.52, 0.64];
  /* the cat on its own paws, in play. Each paw is set down ahead, stays where it is on the ground while the body passes
     over it, then lifts and swings forward again. */
  function carry(speed, gallop, reach, down, turn, air, sat, t, dt) {
    const ease = (rate) => 1 - Math.exp(-dt * rate),
      wade = me.swim && me.ground,
      run = Math.min(1, speed / 2),
      going = run * (1 - gallop),
      pace = me.step / (Math.PI * 2);
    // left alone: sit and look about, now and then get up for a stretch. At the fireworks, sit at once.
    const still =
      !sat && !me.down && !air && !wade && speed < 0.4 && Math.hypot(me.ix, me.iz) < 0.1 && me.floor >= me.y;
    me.idle = still ? me.idle + dt : 0;
    const round = me.idle % 21,
      bow = still && !reduce ? smooth(13, 13.5, round) * (1 - smooth(14.6, 15.2, round)) : 0,
      rests = still && me.idle > (hold ? 0.5 : 3.5) && (reduce || round < 12.7 || round > 15.6);
    me.sit = lerp(me.sit, rests ? 1 : 0, ease(still ? 6 : 18));
    if (me.sit < 0.002) me.sit = 0;
    const sit = me.sit;
    // squash and stretch: a stiff spring, in short steps so it cannot run away
    for (let left = dt; left > 1e-5;) {
      const h = Math.min(left, 0.008);
      left -= h;
      me.sqv += (-420 * me.sq - 17 * me.sqv) * h;
      me.sq += me.sqv * h;
    }
    // nose up or down with the slope, unless standing on something flat
    let hill = 0;
    if (!air && !wade && !sat && !me.inside && surface(me.x, me.z) > me.floor - 0.02) {
      const c = Math.cos(me.face) * 0.42,
        n = Math.sin(me.face) * 0.42;
      hill = clamp(Math.atan2(surface(me.x + c, me.z - n) - surface(me.x - c, me.z + n), 0.84), -0.5, 0.5);
    }
    me.tilt = lerp(me.tilt, hill, ease(12));
    cat.rotation.set(me.side, me.face, me.tilt, "YXZ");
    const k = me.sq + bow * 0.03,
      long = 1 + k * 0.5 + Math.sin(me.step + 0.6) * 0.05 * gallop;
    cat.scale.set(1.12 * long, 1.12 * (1 - k), 1.12 * (1 + k * 0.5));

    const breath = still ? Math.sin(t * 2.4) * 0.008 : 0;
    body.position.set(
      sit * 0.2 - bow * 0.06,
      breath +
        Math.abs(Math.sin(me.step + 0.5)) * 0.045 * going +
        Math.max(0, Math.sin(me.step + 0.4)) * 0.12 * gallop -
        sit * 0.13 +
        bow * 0.02,
      0,
    );
    const pitch = air
      ? clamp(me.vy * 0.05, -0.3, 0.35)
      : Math.sin(me.step + 1.2) * 0.13 * gallop + sit * 0.52 - bow * 0.4;
    body.rotation.z = lerp(body.rotation.z, pitch, ease(16));
    body.rotation.x = 0;

    legs.forEach((l, n) => {
      const at = LEG[n];
      let a = 0,
        lift = 0;
      if (air) a = lerp(n < 2 ? 0.9 : -0.9, n < 2 ? -0.5 : 0.5, smooth(2, -7, me.vy));
      else if (wade) a = Math.sin(me.step + (n % 3 ? Math.PI : 0)) * 0.75 * run;
      else {
        let f = pace + lerp(TROT[n], BOUND[n], gallop);
        f -= Math.floor(f);
        if (f < down) {
          a = Math.asin((1 - (2 * f) / down) * Math.sin(reach));
          lift = -0.44 * (1 - Math.cos(a)); // reaches down at both ends of the stride, so the paw stays put
        } else {
          const w = (f - down) / (1 - down);
          a = -reach * Math.cos(w * Math.PI);
          lift = Math.sin(w * Math.PI) * 0.13 - 0.44 * (1 - Math.cos(reach)) * (1 - Math.sin(w * Math.PI));
        }
        a *= run;
        lift *= run;
      }
      l.position.set(at.x, at.y + lift, at.z);
      l.scale.y = 1;
      if (sit || bow) {
        // sitting: front paws straight under the chest, back ones folded forward. Bowing: front paws far out.
        if (n < 2) {
          l.position.x = lerp(l.position.x, 0.33, sit) + bow * 0.05;
          l.position.y += sit * 0.02 - bow * 0.16;
          a += bow * 0.95;
          l.scale.y = 1 + sit * 0.04;
        } else {
          l.position.x = lerp(l.position.x, -0.24, sit);
          l.position.y = lerp(l.position.y, 0.13, sit);
          l.position.z = at.z * (1 + sit * 0.35);
          a += sit * 1.45;
        }
      }
      l.rotation.z = a;
    });

    // the head stays level while the body rocks, and turns first
    const about =
      sit * (reduce ? 0 : clamp(Math.sin(t * 0.8) * 2.4, -1, 1) * clamp(Math.sin(t * 0.31) * 3, -1, 1) * 0.75);
    head.rotation.z = lerp(
      head.rotation.z,
      Math.sin(t * 1.1) * 0.05 * (1 - gallop) -
        body.rotation.z * (air ? 0.4 : 0.85) +
        bow * 0.12 +
        (hold ? sit * 0.3 : 0),
      ease(14),
    );
    head.rotation.y = lerp(head.rotation.y, clamp(turn * 0.9 - me.side * 0.9, -0.7, 0.7) + about, ease(about ? 5 : 10));
    // the tail comes along late: out behind in a run, up in a fall, wide in a bend, round the paws at rest
    me.whip = lerp(me.whip || 0, clamp(me.side * 1.1 - turn * 0.25, -0.4, 0.4), ease(5));
    me.fall = lerp(me.fall || 0, air ? clamp(me.vy * 0.05, -0.45, 0.4) : 0, ease(8));
    tail.forEach((s, n) => {
      s.rotation.z =
        (n ? 0.16 - gallop * 0.08 : 0.95 + gallop * 0.3 + sit * 0.35) +
        me.fall * (n ? 0.35 : 0.8) +
        Math.sin(t * 2.1 - n * 0.6) * 0.13 * (1 - gallop) +
        Math.sin(me.step - n * 0.7) * 0.12 * gallop;
      s.rotation.x =
        Math.sin(t * 1.5 - n * 0.5) * 0.07 * (1 + bow * 3) + me.whip * (n ? 0.45 : 0.7) + sit * (n ? 0.22 : 0.1);
    });
  }
  // back to how the page has always drawn it
  function relax() {
    legs.forEach((l, n) => {
      l.position.copy(LEG[n]);
      l.scale.y = 1;
    });
    body.position.set(0, 0, 0);
    Object.assign(me, FEEL);
  }
  /* on a saddle, or tumbling: both take over the pose set above */
  let posed = false;
  const stars = new THREE.Group();
  for (let i = 0; i < 3; i++) {
    const m = new THREE.Mesh(BALL, new THREE.MeshBasicMaterial({ color: 0xffc928 }));
    m.scale.setScalar(0.085);
    stars.add(m);
  }
  stars.visible = false;
  scene.add(stars);
  function seated(v, t, dt) {
    if (posed && !v) {
      posed = false;
      legs.forEach((l, n) => l.position.copy(LEG[n]));
      body.position.set(0, 0, 0);
    }
    if (v) {
      // upright, front paws on the bars
      posed = true;
      v.g.updateMatrixWorld(true);
      const [x, y] = v.spec.seat;
      cat.position.set(x, y, 0).applyMatrix4(v.tilt.matrixWorld);
      v.tilt.getWorldQuaternion(cat.quaternion);
      cat.scale.setScalar(0.92);
      const buzz = reduce ? 0 : Math.sin(t * 42) * 0.004 * Math.min(1, Math.abs(v.f || 0) / 6);
      body.position.set(0.12, -0.12 + buzz, 0);
      // into the bend, and down over the bars on a boost
      const tuck = (v.tuck = lerp(v.tuck || 0, v.boost > 0 ? 1 : 0, 1 - Math.exp(-dt * 9)));
      body.rotation.set(clamp(v.st * 0.16 + v.slide * 0.14, -0.3, 0.3), 0, 0.72 - tuck * 0.3);
      head.rotation.set(0, -v.st * 0.45 + v.slide * 0.3, -0.66 + tuck * 0.3);
      legs.forEach((l, n) => {
        const s = n % 2 ? -1 : 1;
        if (n < 2) {
          l.position.set(0.12, 0.7, s * 0.17);
          l.rotation.z = 1.2;
        } else {
          l.position.set(-0.12, 0.22, s * 0.2);
          l.rotation.z = 1.15;
        }
      });
      tail.forEach((s, n) => {
        s.rotation.z = (n ? 0.12 : 1.1) + Math.sin(t * 6 - n * 0.8) * 0.09;
        s.rotation.x = -v.slide * 0.16 - v.st * 0.06; // the tail swings wide
      });
    }
    if (me.down) {
      // head over heels, then flat out
      if (me.ground) {
        const flat = Math.round(me.roll / (Math.PI * 2)) * Math.PI * 2;
        me.roll = lerp(me.roll, flat + 1.45 * Math.min(1, me.down * 3), 1 - Math.exp(-dt * 9));
      } else me.roll += me.rollV * dt;
      cat.rotation.set(0, me.face, 0, "YXZ");
      if (me.ground) cat.rotation.x = me.roll % (Math.PI * 2);
      else cat.rotation.z = -me.roll;
      const k = me.ground ? Math.sin(cat.rotation.x) : 0,
        a = -me.roll;
      if (me.ground) cat.position.y += 0.3 * Math.abs(k);
      else {
        cat.position.y += 0.6 - Math.cos(a) * 0.6;
        cat.position.x += Math.sin(a) * 0.6 * Math.cos(me.face);
        cat.position.z -= Math.sin(a) * 0.6 * Math.sin(me.face);
      }
      legs.forEach((l, n) => (l.rotation.z = Math.sin(t * 15 + n * 2) * (me.ground ? 0.2 : 0.9)));
    }
    stars.visible = me.down > 0 && me.ground && !me.swim;
    if (stars.visible) {
      stars.position.set(me.x + Math.cos(me.face) * 0.5, me.y + 1.35, me.z - Math.sin(me.face) * 0.5);
      stars.children.forEach((m, n) =>
        m.position.set(Math.cos(t * 5 + n * 2.1) * 0.5, Math.sin(t * 7 + n) * 0.07, Math.sin(t * 5 + n * 2.1) * 0.5),
      );
    }
  }

  function tick(now) {
    raf = requestAnimationFrame(tick);
    if (document.hidden) {
      last = now;
      return;
    }
    if (eco.on && !rides?.map.open) pace(now - last);
    if (eco.level || touch) renderer.shadowMap.needsUpdate = !(tock = !tock);
    const dt = clamp((now - last) / 1000, 0.001, 0.05);
    last = now;
    clock += dt;
    const t = reduce ? 8.6 : clock;

    /* scroll position to camera, hour and cat */
    const pr = progress(),
      i = Math.min(stops.length - 2, Math.floor(pr)),
      f = clamp(pr - i, 0, 1),
      a = stops[i],
      b = stops[i + 1];
    let goalT, hourNow;
    if (playing) {
      let ax = (keys.ArrowRight || keys.KeyD ? 1 : 0) - (keys.ArrowLeft || keys.KeyA ? 1 : 0),
        az = (keys.ArrowUp || keys.KeyW ? 1 : 0) - (keys.ArrowDown || keys.KeyS ? 1 : 0);
      thumb();
      if (ptr.down && ptr.touch) {
        const dx = (ptr.cx - ptr.ox) / 42,
          dy = (ptr.oy - ptr.cy) / 42,
          m = Math.hypot(dx, dy);
        if (m > 0.15) {
          const k = Math.min(1, m) / m;
          ax = dx * k;
          az = dy * k;
        }
      }
      const m = Math.hypot(ax, az);
      if (m > 1 && !me.ride) {
        ax /= m;
        az /= m;
      }
      const ease = (rate) => 1 - Math.exp(-dt * rate),
        was = me.ride,
        dragging = (ptr.down && !ptr.touch) || eye.on;
      me.safe = Math.max(rides.map.open || passing ? 0.5 : 0, me.safe - dt);
      if (hold) {
        ax = az = 0;
        me.safe = Math.max(me.safe, 0.5);
        hold = Math.max(0, hold - dt);
        me.yawT = lerp(me.yawT, me.yaw + Math.atan2(Math.cos(me.yaw), Math.sin(me.yaw)), 1 - Math.exp(-dt * 5));
        me.pitch = lerp(me.pitch, 0.1, 1 - Math.exp(-dt * 4));
      }
      if (passing) ax = az = 0;
      city.turn(t);
      if (!me.ride) {
        // yaw 0 looks down the street, along +x. Steering sideways swings the camera round with you.
        // A hand on the camera always wins: the swing waits until it lets go, then comes back gently.
        me.hand = dragging ? 0 : me.hand + dt;
        me.swing = lerp(me.swing, dragging || me.down ? 0 : ax * smooth(0.15, 1, me.hand), ease(dragging ? 30 : 9));
        me.yawT -= me.swing * 1.75 * dt;
        if (me.hand > 2.5 && me.hand < 9 && !hold && Math.hypot(me.vx, me.vz) > 3)
          me.pitch = lerp(me.pitch, 0.3, ease(0.7));
        me.yaw += (me.yawT - me.yaw) * ease(20);
        const c = Math.cos(me.yaw),
          n = Math.sin(me.yaw),
          fast =
            keys.ShiftLeft ||
            keys.ShiftRight ||
            (ptr.down && ptr.touch && Math.hypot(ptr.cx - ptr.ox, ptr.cy - ptr.oy) > RUN),
          pace = me.swim ? 6 : fast ? 13 : 8.4;
        me.ask -= dt;
        me.ix = me.down ? 0 : (c * az + n * ax) * pace;
        me.iz = me.down ? 0 : (-n * az + c * ax) * pace;
        if (me.ask > 0 && !me.down && !hold && !passing && (me.ground || (me.coy > 0 && me.vy <= 0))) {
          me.cut = !(me.swim && me.ground); // out of the water always takes the full leap
          me.vy = me.cut ? 8.6 : 13;
          me.ground = false;
          me.ask = me.coy = 0;
          me.sqv = -4;
          onSound("jump");
          if (!me.swim) spray(2, false, me.x, me.y + 0.1, me.z);
        }
        gather();
        const u0 = me.vx,
          w0 = me.vz,
          v0 = Math.hypot(u0, w0);
        // short steps, so a slow machine gets the same walk and nothing thin is ever jumped over
        for (let left = dt; left > 1e-5;) {
          const h = Math.min(left, 0.02);
          left -= h;
          let dx, dz;
          if (me.down) {
            dx = me.vx * h;
            dz = me.vz * h;
            if (me.ground || me.swim) {
              const k = Math.exp(-h * (me.swim ? 2 : 4));
              me.vx *= k;
              me.vz *= k;
              me.down -= h;
              if (me.down <= 0) {
                me.down = 0;
                me.safe = 1.3;
              }
            }
          } else {
            // quick off the mark and quick to stop from a walk; heavier near a full run; loose in the air
            const heavy = clamp((Math.hypot(me.vx, me.vz) - 8.4) / 4.6, 0, 1),
              go = m > 0.1,
              rate = !me.ground
                ? go
                  ? 4.5
                  : 1.2
                : me.swim
                  ? go
                    ? 5
                    : 3
                  : go
                    ? lerp(13, 8, heavy)
                    : lerp(14, 10, heavy),
              q = 1 - Math.exp(-h * rate);
            dx = me.ix * h + ((me.vx - me.ix) * q) / rate;
            dz = me.iz * h + ((me.vz - me.iz) * q) / rate;
            me.vx = lerp(me.vx, me.ix, q);
            me.vz = lerp(me.vz, me.iz, q);
          }
          const x0 = me.x,
            z0 = me.z;
          me.x += dx + (me.on?.vx || 0) * h;
          me.z += dz + (me.on?.vz || 0) * h;
          if (surface(me.x, me.z) > me.y + 0.95) {
            if (surface(me.x, z0) <= me.y + 0.95) me.z = z0;
            else if (surface(x0, me.z) <= me.y + 0.95) me.x = x0;
            else {
              me.x = x0;
              me.z = z0;
            }
          } // the tall side of a ramp
          settle();
        }
        const v1 = Math.hypot(me.vx, me.vz),
          paws = me.ground && !me.swim && !me.down;
        // how hard the path is bending, to lean into it
        me.side = lerp(
          me.side,
          paws && v0 > 2 && v1 > 2 ? clamp(((u0 * me.vz - w0 * me.vx) / (v0 * dt)) * 0.017, -0.3, 0.3) : 0,
          ease(8),
        );
        // paws scrabbling: turning back at speed, or pulling up from a run
        if (paws && (me.vx * me.ix + me.vz * me.iz < -8 || (v1 > 9 && m < 0.1))) {
          me.skid += dt * 26;
          for (; me.skid > 1; me.skid--) spray(1, false, me.x + me.vx * 0.05, me.y + 0.08, me.z + me.vz * 0.05);
        }
      }
      rides.update(dt, t, me.ride ? az : 0, me.ride ? ax : 0, !hold && (keys.Space || brake), fish);
      courier.update(dt, t, Math.hypot(me.vx, me.vz), onSound);
      if (
        me.ride &&
        express.visible &&
        !(me.safe > 0) &&
        Math.abs(me.x - train[0]) < train[2] / 2 + 0.6 &&
        Math.abs(me.z - TRACK_Z) < 2 &&
        me.y < 3
      ) {
        const v = me.ride,
          s = me.z > TRACK_Z && Math.abs(me.x - STATION_X) > 15 ? 1 : -1;
        /* the platform is on the near side */ if (Math.abs(trainV) > 3) {
          rides.leave(true);
          v.vx = trainV * 0.8;
          v.vz = s * 12;
          v.air = 0.01;
          v.vy = 8;
          v.awake = true;
          knockCat(trainV * 0.6, s * 8, 12);
          onSay("train");
        } else {
          v.z = me.z = TRACK_Z + s * 2;
          v.vz = 0;
        }
      }
      if (was && !me.ride) {
        me.yawT = me.yaw;
        me.lift = me.y;
      }
      if (me.ride) {
        me.lookT -= dt;
        if (me.lookT < 0 && !dragging) me.look *= Math.exp(-dt * 3);
        const w = me.ride.h + me.ride.view + me.look - me.yaw; // in a drift, look where it is going
        me.yaw += Math.atan2(Math.sin(w), Math.cos(w)) * ease(dragging ? 14 : 5);
        me.yawT = me.yaw;
      }
      {
        let best = 1.7,
          was = doorway;
        doorway = null;
        if (me.inside) {
          if (Math.hypot(me.x - me.inside.x, me.z - me.inside.z - ROOM.d / 2 + 0.6) < 1.9) doorway = me.inside.door;
        } else if (!me.ride && !me.down)
          for (const d of doors) {
            if (d.shop !== undefined && !courier.shops[d.shop].done) continue;
            const q = Math.hypot(d.x - me.x, d.z - me.z);
            if (q < best && me.y < 1.2) {
              best = q;
              doorway = d;
            }
          }
        if (!!was !== !!doorway) rideBtn.dataset.on = "";
      }
      const near2 = !!rides.near() || !!doorway;
      if (rideBtn.hidden === (near2 || !!me.ride) || rideBtn.dataset.on !== String(!!me.ride)) {
        rideBtn.hidden = !near2 && !me.ride;
        rideBtn.dataset.on = !!me.ride;
        onSay(me.ride ? "riding" : doorway ? (me.inside ? "exit" : "enter") : "foot");
      }
      jobT -= dt;
      if (jobT < 0) {
        jobT = 0.2;
        onJob(rides.job);
      }
      hourNow = pass24(dt); // the day passes with the round, not with the clock
      const c = Math.cos(me.yaw),
        n = Math.sin(me.yaw),
        going = Math.hypot(me.vx, me.vz),
        free = !me.ride && !me.down && !reduce, // reduced motion: the camera just follows
        fore = me.vx * c - me.vz * n;
      // running at the camera: it backs off, rises a little and looks at the ground in front of the cat
      me.back = lerp(me.back, free ? clamp(-fore / 7, 0, 1) : 0, ease(2.5));
      me.lead = lerp(me.lead, free ? clamp((me.vx * n + me.vz * c) * 0.1, -1.1, 1.1) : 0, ease(3));
      const ch = Math.cos(me.pitch + me.back * 0.12),
        sh = Math.sin(me.pitch + me.back * 0.12),
        full =
          (me.inside ? 5 : narrow ? 7.4 : 6.4) +
          (me.ride ? 1.4 + going * 0.07 : 0) +
          (me.ride?.spec.r > 0.8 ? 1.6 : 0) +
          (me.inside ? 0 : me.back * 1.3);
      // the camera trails a touch behind a change of speed instead of being bolted on
      me.tx = lerp(me.tx, me.ride ? me.vx * 0.055 : free ? c * Math.max(0, fore) * 0.055 : 0, ease(4));
      me.tz = lerp(me.tz, me.ride ? me.vz * 0.055 : free ? -n * Math.max(0, fore) * 0.055 : 0, ease(4));
      const X = me.x - me.tx,
        Z = me.z - me.tz;
      around();
      const eyes = me.y + 1.1;
      const d = room(X, eyes, Z, me.yaw, ch, sh, full);
      // come in at once, go out only when it has stayed clear for a moment, or it pumps in and out past every tree
      if (d < me.want - 0.02) {
        me.want = lerp(me.want, d, ease(11));
        me.clear = me.want < 2.5 ? 0.1 : 0.35;
      } else if ((me.clear -= dt) < 0) me.want = lerp(me.want, d, ease(me.want < 2.5 ? 5 : 2.6));
      // gently past a tree, but never slower than the cat can back into a wall
      const near3 = lerp(me.dist, me.want, ease(13));
      me.dist = me.dist > d + 0.42 ? Math.min(near3, Math.max(d + 0.42, me.dist - 15 * dt)) : near3;
      // a jump stays in the picture without dragging the picture along
      const rest = me.ride || me.ground ? me.y : clamp(me.lift, me.y - 1.2, me.y);
      me.lift = Math.abs(me.lift - me.y) > 12 ? me.y : lerp(me.lift, rest, ease(me.ride ? 9 : 7));
      const cx = X - c * ch * me.dist,
        cz = Z + n * ch * me.dist,
        up = Math.max(
          me.lift + 1.1 + sh * me.dist + (me.y < 1.5 && shaded(cx, cz) ? 0 : Math.max(0, full - me.dist) * 0.45),
          Math.max(surface(cx, cz), SEA) + 0.4,
        );
      me.up = me.up === undefined || Math.abs(me.up - up) > 6 ? up : lerp(me.up, up, ease(16));
      const q2 = reduce ? 0 : rides.shake,
        ahead = me.ride ? 2.6 : 1.6 - me.back * 2 * smooth(2, 5, me.dist);
      P.set(cx + Math.sin(t * 61) * q2, me.up + Math.sin(t * 73) * q2, cz + Math.cos(t * 67) * q2);
      gaze = lerp(gaze, hold ? 1 : 0, ease(2));
      L.set(
        X + c * ahead + n * me.lead,
        me.lift + 1.25 + gaze * (narrow ? 1.9 : 1.5), // up, for the fireworks
        Z - n * ahead + c * me.lead,
      );
      const wide =
        (narrow ? 68 : 54) + (reduce ? 0 : me.ride ? clamp((going - 8) * 0.75, 0, 11) : smooth(8.6, 12.5, going) * 6);
      if (Math.abs(camera.fov - wide) > 0.02) {
        camera.fov = lerp(camera.fov, wide, ease(4));
        camera.updateProjectionMatrix();
      }
      for (const f of fish)
        if (
          f.visible &&
          Math.hypot(f.userData.x - me.x, f.userData.z - me.z) < 1.05 &&
          Math.abs(f.userData.y - (me.y + 0.8)) < 1
        ) {
          f.visible = false;
          onSound("fish");
          onScore(++score, fish.length);
          if (score === fish.length) me.meow = 3;
        }
      home.hidden = !!me.ride || !!me.inside || !(me.x < -262 || me.x > 545 || me.z < -120 || me.z > 150);
      sea.position.set(me.x, SEA, me.z);
      const at = me.inside
        ? (me.inside.door.shop ?? -1)
        : SHOP_X.findIndex((x) => !me.ride && Math.abs(me.x - x) < 5 && me.z < 3.2 && me.z > -2.2);
      if (at !== near) {
        near = at;
        site.hidden = at < 0;
        if (at >= 0) {
          site.href = urls[at];
          site.firstElementChild.textContent = new URL(urls[at]).hostname;
        }
      }
    } else {
      v3.copy(a.p).lerp(b.p, f);
      if (snap || reduce) P.copy(v3);
      else P.lerp(v3, 1 - Math.exp(-dt * 14));
      v3.copy(a.l).lerp(b.l, f);
      if (snap || reduce) L.copy(v3);
      else L.lerp(v3, 1 - Math.exp(-dt * 14));
      goalT = lerp(a.t, b.t, f);
      catGoal = lerp(a.c, b.c, f);
      const d = catGoal - me.x;
      const want = Math.abs(d) < 0.15 ? 0 : clamp(d * 3.2, -26, 26);
      if (snap || reduce || Math.abs(d) > 24) {
        me.x = catGoal - (reduce || snap ? 0 : Math.sign(d) * 18);
        me.vx = 0;
      } else {
        me.vx = lerp(me.vx, want, 1 - Math.exp(-dt * 8));
        me.x += me.vx * dt;
      }
      me.z = lerp(me.z, lerp(a.z, b.z, f), reduce ? 1 : 1 - Math.exp(-dt * 5));
      me.vz = 0;
    }
    if (playing) tod = hourNow / 2;
    else hourNow = tod = snap || reduce ? goalT : lerp(tod, goalT, 1 - Math.exp(-dt * 6));
    snap = false;

    /* colour of the hour */
    const k = Math.min(hues.length - 2, Math.floor(hourNow)),
      q = hourNow - k;
    mixRaw(U.top.value, "top", k, q);
    mixRaw(U.mid.value, "mid", k, q);
    mixRaw(U.low.value, "low", k, q);
    mixRaw(U.glow.value, "glow", k, q);
    mixRaw(cu.cl.value, "cl", k, q);
    mixRaw(cu.cs.value, "cs", k, q);
    mixRaw(su.sea.value, "sea", k, q);
    mixRaw(su.glint.value, "glint", k, q);
    mixRaw(su.fogc.value, "low", k, q);
    mixLit(sun.color, "sun", k, q);
    mixLit(amb.color, "amb", k, q);
    mixLit(scene.fog.color, "fog", k, q);
    sun.intensity = lerp(hues[k].si, hues[k + 1].si, q);
    amb.intensity = lerp(hues[k].ai, hues[k + 1].ai, q);
    U.night.value = playing ? smooth(1.62, 2.85, tod) : smooth(1.7, 2.9, tod);
    if (playing) {
      // the sun comes down to the end of the road, slips behind downtown, and the moon takes its place
      const moon = hourNow > 5,
        a = hues[moon ? 5 : k],
        b = hues[k + 1],
        f = moon ? 1 : q,
        up = moon ? lerp(-0.12, b.orb[1], smooth(0.25, 1, q)) : lerp(a.orb[1], b.orb[1], f);
      U.orb.value.set(lerp(a.orb[0], b.orb[0], f), up, lerp(a.orb[2], b.orb[2], f)).normalize();
      mixRaw(A2, "disc", moon ? 5 : k, f);
      U.disc.value.set(A2.r, A2.g, A2.b, lerp(a.size, b.size, f));
    }
    U.time.value = ink.uniforms.time.value = t;
    glowMat.opacity = smooth(1.6, 2.6, tod) * (playing ? 0.45 : 1);
    glowMat.visible = glowMat.opacity > 0.01;

    /* camera */
    ptr.sx = playing ? 0 : lerp(ptr.sx, reduce ? 0 : ptr.x, 0.05);
    ptr.sy = playing ? 0 : lerp(ptr.sy, reduce ? 0 : ptr.y, 0.05);
    camera.position.set(P.x + ptr.sx * 0.5, P.y - ptr.sy * 0.2, P.z);
    camera.lookAt(L.x + ptr.sx * 0.2, L.y, L.z);
    sky.position.copy(camera.position);
    clouds.forEach(
      (c, n) => (c.m.position.x = c.x + camera.position.x * c.k + (reduce ? 0 : Math.sin(t * 0.02 + n) * 3)),
    );
    const [nx, ny, nv] = name.userData.home;
    name.position.set(nx, ny + (scrollY / H) * nv, -150);
    name.visible = !playing && scrollY < H * 1.2;
    ring.position.set(camera.position.x, 0, camera.position.z);
    const sz = playing ? me.z : 0;
    sun.target.position.set(L.x, 0, sz);
    sun.position.set(
      L.x + lerp(15, 30, clamp(tod / 2, 0, 1)),
      me.inside ? 17 : lerp(34, 17, clamp(tod / 2, 0, 1)) + (playing ? 12 : 0),
      27 + sz,
    );
    if (playing && !me.inside) {
      const a = hues[k].sp,
        b = hues[k + 1].sp;
      sun.position.set(L.x + lerp(a[0], b[0], q), lerp(a[1], b[1], q), sz + lerp(a[2], b[2], q));
      life.update(hourNow, t, me, sun, amb);
    } else if (playing) life.root.visible = false;
    {
      // move the shadow map by whole texels, or every edge crawls as the camera travels
      const s = sun.shadow.camera,
        n = sun.shadow.mapSize.x,
        z = v3.copy(sun.position).sub(sun.target.position).normalize(),
        rx = z.z,
        rz = -z.x,
        m = Math.hypot(rx, rz),
        ax = rx / m,
        az = rz / m,
        ux = z.y * az,
        uy = z.z * ax - z.x * az,
        uz = -z.y * ax,
        o = sun.target.position;
      const a = o.x * ax + o.z * az,
        b = o.x * ux + o.y * uy + o.z * uz,
        tx = (s.right - s.left) / n,
        ty = (s.top - s.bottom) / n,
        da = Math.round(a / tx) * tx - a,
        db = Math.round(b / ty) * ty - b,
        X = ax * da + ux * db,
        Y = uy * db,
        Z = az * da + uz * db;
      o.x += X;
      o.y += Y;
      o.z += Z;
      sun.position.x += X;
      sun.position.y += Y;
      sun.position.z += Z;
    }

    /* trains and crossing */
    let ex;
    if (playing) {
      // out of one tunnel, a stop at the station, into the other
      playT = (playT + dt) % 58;
      const u = playT;
      ex =
        u < 26
          ? -137 + 260 * (1 - (1 - u / 26) ** 1.6)
          : u < 34
            ? STATION_X - 3
            : -13 + (STATION_X + 10) + 134 * Math.min(1, (u - 34) / 16) ** 1.6;
      express.visible = u < 50;
      train[0] = ex;
    } else {
      ex = ((t * 13 + 62) % 210) - 125;
      express.visible = ex < 84;
    }
    {
      const v = (ex - express.position.x) / (dt || 0.016);
      trainV = Math.abs(v) < 60 ? v : 0;
    }
    express.position.x = ex;
    express.position.y = 0.1;
    trainDue = ex > -52 && ex < 14;
    const on = Math.floor(t * 2.4) % 2;
    arm.rotation.z = lerp(arm.rotation.z, trainDue ? 0 : -1.25, reduce ? 1 : 1 - Math.exp(-dt * 3));
    blink.forEach(([m, n]) => m.material.color.setHex(trainDue && on === n ? 0xff3b2a : 0x7a1f1a));

    /* gulls */
    gulls.forEach((g) => {
      const u = g.userData,
        w = Math.sin(t * 5 + u.o) * 0.5 * (0.4 + 0.6 * Math.max(0, Math.sin(t * 0.7 + u.o)));
      g.position.set(u.x + Math.sin(t * 0.16 + u.o) * 13, u.y + Math.sin(t * 0.6 + u.o) * 0.6, u.z);
      g.rotation.z = Math.sin(t * 0.3 + u.o) * 0.18;
      u.l.rotation.z = w;
      u.r.rotation.z = -w;
    });

    /* cat */
    if (!playing) me.floor = 0;
    const sat = playing ? me.ride : null,
      stood = me.ground;
    if (!sat && playing && !me.down) {
      // up while the key is held, cut short when it is let go, and down a little quicker than up
      const held = !me.cut || keys.Space || thumbJump;
      for (let left = dt; left > 1e-5;) {
        const h = Math.min(left, 0.008),
          g = me.vy <= 0 ? 27 : held ? 21 : 52;
        left -= h;
        me.y += me.vy * h - (g * h * h) / 2;
        me.vy -= g * h;
      }
    } else if (!sat) {
      me.vy -= 21 * dt;
      me.y += me.vy * dt;
    }
    if (sat) me.ground = true;
    else if (me.down && me.y <= me.floor && me.vy < -5 && !me.swim) {
      me.y = me.floor;
      onSound("land", me, -me.vy, underfoot());
      me.vy *= -0.35;
      me.rollV *= 0.6;
      spray(4, false, me.x, me.floor + 0.1, me.z);
    } else if (me.y <= me.floor || (me.ground && me.y - me.floor < 0.4)) {
      if (!me.ground && me.vy < -3) {
        onSound(me.swim ? "splash" : "land", me, -me.vy, underfoot());
        const n = me.swim ? 18 : clamp(-me.vy | 0, 4, 10);
        spray(n, me.swim, me.x, me.swim ? SEA : me.floor + 0.1, me.z);
        if (playing && !me.swim && !reduce)
          for (let i = 1; i <= n; i++) {
            // a ring of dust, thrown out from under the paws
            const m = bits[(bit - i + bits.length * 2) % bits.length],
              u = m.userData,
              a = (i / n) * 6.28,
              q = 2 - me.vy * 0.12;
            u.vx = Math.cos(a) * q + me.vx * 0.3;
            u.vz = Math.sin(a) * q + me.vz * 0.3;
            u.size *= 0.8;
            // already apart when first seen, or the puffs stack into one white ball
            m.position.x += Math.cos(a) * 0.55;
            m.position.z += Math.sin(a) * 0.55;
          }
        me.sqv = clamp(-me.vy * 0.6, 0, 8);
      }
      me.y = me.floor;
      me.vy = 0;
      me.ground = true;
    } else me.ground = false; // the second half keeps paws down on slopes and steps
    if (me.ground) me.cut = false;
    me.coy = me.ground && !sat ? 0.12 : me.coy - dt; // a step past the edge still counts as standing on it
    const air = !me.ground,
      wade = me.swim && me.ground;
    const speed = Math.hypot(me.vx, me.vz),
      run = Math.min(1, speed / 3);
    // on foot the legs go exactly as fast as the ground passes under them: reach is how far a paw swings, down how
    // much of the stride it spends on the ground
    const gallop = playing ? smooth(9, 12, speed) : 0, // from a trot, legs in diagonal pairs, to a bound, front then back
      reach = lerp(0.35, 0.78, clamp(speed / 7, 0, 1)) + gallop * 0.24,
      down = lerp(0.6, 0.36, clamp(speed / 7, 0, 1)) - gallop * 0.11;
    me.step +=
      playing && !me.swim
        ? (dt * Math.PI * 2 * speed * down) / (2 * Math.sin(reach) * 0.53)
        : dt * (4 + Math.min(speed, 12) * 1.35);
    const beat = Math.floor(me.step / (playing && !me.swim ? Math.PI * 2 : Math.PI));
    if (beat !== me.beat) {
      me.beat = beat;
      if (speed > 1.5 && me.ground && !sat && !me.down) {
        onSound(me.swim ? "paddle" : "step", me, speed, underfoot());
        if (playing)
          spray(me.swim ? 3 : 1, me.swim, me.x - me.vx * 0.07, me.swim ? SEA : me.y + 0.1, me.z - me.vz * 0.07);
      }
    }
    // facing is an angle that takes the short way round, turning through the camera side
    if (playing) {
      // look where the player points, tempered by where the cat is really going
      const u = me.vx + me.ix,
        w = me.vz + me.iz;
      if (!me.down && Math.hypot(u, w) > 0.5) me.aim = Math.atan2(-w, u);
    } else if (speed > 0.4) me.aim = me.vx >= 0 ? -0.12 : -Math.PI + 0.12;
    else me.aim = me.aim < -1.5 ? -Math.PI + 0.55 : -0.55;
    const turn = playing ? Math.atan2(Math.sin(me.aim - me.face), Math.cos(me.aim - me.face)) : me.aim - me.face;
    me.face += turn * (1 - Math.exp(-dt * (reduce ? 60 : playing ? 15 : 8)));
    if (sat) me.face = me.aim = sat.h;
    me.show =
      me.show == null || air || !stood || me.swim || Math.abs(me.show - me.y) > 0.5
        ? me.y
        : lerp(me.show, me.y, 1 - Math.exp(-dt * 24)); // glide over kerbs
    cat.position.set(me.x, me.show + (wade ? Math.sin(t * 2.6) * 0.06 : 0), me.z);
    ripple.visible = wade;
    if (wade) {
      const k = (t * 0.9) % 1;
      ripple.position.set(me.x, SEA + 0.04, me.z);
      ripple.scale.setScalar(0.8 + k * 1.1);
      ripple.material.opacity = 0.8 * (1 - k);
    }
    cat.rotation.set(0, me.face, 0, "YXZ");
    if (playing) carry(speed, gallop, reach, down, turn, air, sat, t, dt);
    else {
      legs.forEach(
        (l, n) =>
          (l.rotation.z = air
            ? lerp(n < 2 ? 0.9 : -0.9, n < 2 ? -0.5 : 0.5, smooth(2, -7, me.vy))
            : Math.sin(me.step + (n % 3 ? Math.PI : 0)) * 0.75 * run),
      );
      body.position.y = Math.abs(Math.sin(me.step)) * 0.05 * run;
      body.rotation.z = air ? clamp(me.vy * 0.05, -0.3, 0.35) : 0;
      body.rotation.x = 0;
      cat.scale.setScalar(1.12);
      head.rotation.z = Math.sin(t * 1.1) * 0.05;
      head.rotation.y = speed > 0.4 ? 0 : -0.5 + Math.sin(t * 0.5) * 0.18;
      tail.forEach((s, n) => {
        s.rotation.z = (n ? 0.16 : 0.95) + Math.sin(t * 2.1 - n * 0.6) * 0.13;
        s.rotation.x = Math.sin(t * 1.5 - n * 0.5) * 0.07;
      });
    }
    if (playing) seated(sat, t, dt);
    const shut = t % 4.2 < 0.13;
    head.userData.eyes.forEach((e, n) => {
      if (n % 2) e.visible = !shut;
      else e.scale.y = shut ? 0.012 : 0.085;
    });
    fish.forEach((m, n) => {
      if (m.visible) {
        m.rotation.y = Math.sin(t * 1.6 + n) * 0.7;
        m.position.y = m.userData.y + Math.sin(t * 2.4 + n) * 0.1;
      }
    });
    if (!playing) stars.visible = false;
    me.meow -= dt;
    bubble.classList.toggle("on", me.meow > 0);
    if (me.meow > 0) {
      v3.set(me.x + (me.aim < -1.5 ? -1 : 0.9), me.y + 2.2, me.z).project(camera);
      bubble.style.transform = `translate(${clamp(((v3.x + 1) / 2) * W, 10, W - 100)}px,${((1 - v3.y) / 2) * H - 24}px)`;
    }

    live(t, dt);
    drift(dt);
    glowworms(t);
    const near01 = (x, z, r) => clamp(1 - Math.hypot(x - L.x, z - (playing ? me.z : 0)) / r, 0, 1);
    heard.tod = tod;
    heard.sea = playing ? clamp(1 - shore(me.x, me.z) / 38, 0, 1) : 1 - smooth(4, 40, L.x) * 0.9;
    heard.bell = trainDue ? near01(CX, -8, 60) : 0;
    heard.rail = express.visible ? near01(express.position.x, TRACK_Z, 42) : 0;
    heard.trainX = express.position.x;
    heard.motor = sat ? 0.25 + 0.75 * Math.min(1, Math.abs(sat.f || 0) / sat.spec.top) : 0;
    heard.ride = sat ? sat.kind : null;
    heard.slide = sat && !sat.air ? clamp((Math.abs(sat.side || 0) - 2.2) / 6, 0, 1) : 0;
    heard.playing = playing;
    heard.delivered = playing && rides ? rides.job.count : 0;
    heard.inside = !!me.inside;
    heard.x = playing ? me.x : L.x;
    heard.z = playing ? me.z : 0;
    heard.yaw = playing ? me.yaw : Math.PI / 2;
    onEnv(heard);

    // outlines thinner than a hair on the horizon are not worth drawing twice
    if ((tileT = (tileT + 1) % 8) === 0)
      for (const m of TILES) {
        const b = m.geometry.boundingSphere,
          d = Math.hypot(b.center.x - camera.position.x, b.center.z - camera.position.z) - b.radius;
        m.children[0].visible = d < (playing ? (touch ? 60 : 95) : 220);
        if (touch) m.visible = !playing || d < FAR;
      }
    if (touch && tileT === 2) {
      for (const m of PLAIN) {
        const b = m.geometry.boundingSphere;
        m.visible =
          !playing || Math.hypot(b.center.x - camera.position.x, b.center.z - camera.position.z) - b.radius < FAR;
      }
      cityGroup.visible = !playing || camera.position.x > 285 - FAR;
    } // all of it already lost in the haze
    if (tileT === 4)
      for (const m of specks)
        m.visible =
          !playing || Math.hypot(m.position.x - camera.position.x, m.position.z - camera.position.z) < m.userData.seen;
    if (!rides?.map.open) renderer.render(scene, camera); // the full map covers everything
  }
  /* Before anyone sees it: compile the shaders off the main thread, then send the town to the graphics card piece by piece. */
  camera.position.copy(stops[0].p);
  camera.lookAt(stops[0].l);
  await Promise.race([renderer.compileAsync(scene, camera), new Promise((r) => setTimeout(r, 5000))]);
  {
    const parts = scene.children.filter((o) => o.visible && !o.isLight && !o.isCamera);
    parts.forEach((o) => (o.visible = false));
    for (let n = 0; n < parts.length;) {
      const t0 = performance.now();
      do ((parts[n++].visible = true), renderer.render(scene, camera));
      while (n < parts.length && performance.now() - t0 < 7);
      await breathe();
    }
  }
  /* The open town, made on first use. build() can run early, unseen, while someone reaches for the button. warm() sends the
     result to the graphics card a little at a time; every step puts the scene back as it was, so leaving halfway is safe. */
  let building = null,
    warming = null,
    ready = false;
  const known = new Set(scene.children);
  const build = () => (building ||= openWorld());
  async function warm() {
    await Promise.race([renderer.compileAsync(scene, camera), new Promise((r) => setTimeout(r, 5000))]);
    const nodes = [],
      parts = [];
    [across, ring, ...scene.children.filter((o) => !known.has(o))].forEach((root) =>
      root.traverse((o) => {
        nodes.push(o);
        if (o.geometry && !o.parent.geometry) parts.push(o);
      }),
    );
    const rest = scene.children.filter((o) => known.has(o) && !o.isLight && o !== across && o !== ring),
      all = [...nodes, ...rest];
    for (let n = 0; n < parts.length;) {
      const t0 = performance.now();
      do {
        const now = parts.slice(n, (n += 5)),
          was = all.map((o) => [o.visible, o.frustumCulled]),
          auto = renderer.shadowMap.autoUpdate;
        nodes.forEach((o) => (o.visible = true));
        parts.forEach((o) => (o.visible = false));
        rest.forEach((o) => (o.visible = false));
        renderer.shadowMap.autoUpdate = false;
        now.forEach((o) => {
          o.visible = true;
          o.traverse((q) => (q.frustumCulled = false));
        });
        renderer.render(scene, camera);
        all.forEach((o, i) => ([o.visible, o.frustumCulled] = was[i]));
        renderer.shadowMap.autoUpdate = auto;
      } while (n < parts.length && performance.now() - t0 < 9);
      onLoad(0.6 + 0.4 * Math.min(1, n / parts.length));
      await breathe();
    }
    ready = true;
  }
  const prepare = async () => {
    await build();
    await (warming ||= warm());
  };
  // the page decides when to draw: the loading train needs the graphics card to itself
  const run = (on) => {
    cancelAnimationFrame(raf);
    if (on) {
      last = performance.now();
      raf = requestAnimationFrame(tick);
    }
  };
  return {
    run,
    play,
    build,
    prepare,
    get ready() {
      return ready;
    },
    eco,
    cat: me,
    surface,
    solid,
    get rides() {
      return rides;
    },
  };
}
