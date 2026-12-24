/* The rest of the world for play mode: the road that loops the island, downtown to the east, and the rooms behind the doors.
   Axes as in town.js: x along the street, +z towards the page's camera. */
const GROUND = -0.1,
  ROAD_Y = -0.04,
  KERB = 0.06;
const XS = [285, 345, 405, 465],
  ZS = [-45, 4.6, 42.8, 88];
export const WIDE = 7.4;

/* ---------- roads as a graph: corners and the straight stretches between them ---------- */
const NODES = { w1: [-190, 4.6], w2: [-190, 42.8] },
  EDGES = [
    ["w1", "w2"],
    ["w1", "0,1"],
    ["w2", "0,2"],
  ];
XS.forEach((x, i) =>
  ZS.forEach((z, j) => {
    NODES[`${i},${j}`] = [x, z];
    if (i) EDGES.push([`${i - 1},${j}`, `${i},${j}`]);
    if (j) EDGES.push([`${i},${j - 1}`, `${i},${j}`]);
  }),
);
export const STREETS = EDGES.map(([a, b]) => [...NODES[a], ...NODES[b]]);
const onto = ([x0, z0, x1, z1], x, z) => {
  const dx = x1 - x0,
    dz = z1 - z0,
    t = Math.min(1, Math.max(0, ((x - x0) * dx + (z - z0) * dz) / (dx * dx + dz * dz)));
  return [x0 + dx * t, z0 + dz * t];
};
export const nearRoad = (x, z, d) =>
  STREETS.some((s) => {
    const [a, b] = onto(s, x, z);
    return Math.hypot(a - x, b - z) < d;
  });
/* shortest way by road, as points to draw on the map */
export function route(from, to) {
  const pin = (p) => {
    let best = 1e9,
      r;
    EDGES.forEach(([a, b], i) => {
      const q = onto(STREETS[i], ...p),
        d = Math.hypot(q[0] - p[0], q[1] - p[1]);
      if (d < best) {
        best = d;
        r = { q, a, b, i };
      }
    });
    return r;
  };
  const s = pin(from),
    e = pin(to),
    gap = (p, q) => Math.hypot(p[0] - q[0], p[1] - q[1]);
  if (s.i === e.i) return [from, s.q, e.q, to];
  const dist = {},
    prev = {},
    open = new Set(Object.keys(NODES));
  for (const k of open) dist[k] = Infinity;
  dist[s.a] = gap(s.q, NODES[s.a]);
  dist[s.b] = gap(s.q, NODES[s.b]);
  while (open.size) {
    let k = null;
    for (const n of open) if (k === null || dist[n] < dist[k]) k = n;
    open.delete(k);
    for (const [a, b] of EDGES) {
      const o = a === k ? b : b === k ? a : null;
      if (o && dist[k] + gap(NODES[k], NODES[o]) < dist[o]) {
        dist[o] = dist[k] + gap(NODES[k], NODES[o]);
        prev[o] = k;
      }
    }
  }
  let k = dist[e.a] + gap(NODES[e.a], e.q) < dist[e.b] + gap(NODES[e.b], e.q) ? e.a : e.b;
  const way = [];
  while (k) {
    way.unshift(NODES[k]);
    k = prev[k];
  }
  return [from, s.q, ...way, e.q, to];
}
/* circuits for traffic: corners rounded, then cut into even steps */
function circuit(pts, r = 9) {
  const raw = [],
    n = pts.length,
    step = (a, b) => {
      const d = Math.hypot(b[0] - a[0], b[1] - a[1]);
      return [(b[0] - a[0]) / d, (b[1] - a[1]) / d];
    };
  pts.forEach((p, i) => {
    const u = step(p, pts[(i + n - 1) % n]),
      v = step(p, pts[(i + 1) % n]),
      a = [p[0] + u[0] * r, p[1] + u[1] * r],
      b = [p[0] + v[0] * r, p[1] + v[1] * r];
    for (let k = 0; k <= 8; k++) {
      const t = k / 8,
        q = 1 - t;
      raw.push([q * q * a[0] + 2 * q * t * p[0] + t * t * b[0], q * q * a[1] + 2 * q * t * p[1] + t * t * b[1]]);
    }
  });
  const at = [0];
  for (let i = 0; i < raw.length; i++) {
    const a = raw[i],
      b = raw[(i + 1) % raw.length];
    at.push(at[i] + Math.hypot(b[0] - a[0], b[1] - a[1]));
  }
  const len = at[raw.length];
  return {
    len,
    at(s, out) {
      s = ((s % len) + len) % len;
      let lo = 0,
        hi = raw.length;
      while (hi - lo > 1) {
        const m = (lo + hi) >> 1;
        at[m] <= s ? (lo = m) : (hi = m);
      }
      const a = raw[lo],
        b = raw[(lo + 1) % raw.length],
        t = (s - at[lo]) / (at[lo + 1] - at[lo] || 1);
      out[0] = a[0] + (b[0] - a[0]) * t;
      out[1] = a[1] + (b[1] - a[1]) * t;
      return out;
    },
  };
}
const N = (k) => NODES[k],
  both = (pts) => [circuit(pts), circuit([...pts].reverse())];
export const LOOPS = [
  ...both([N("w1"), N("3,1"), N("3,2"), N("w2")]),
  ...both([N("0,0"), N("2,0"), N("2,1"), N("0,1")]),
  ...both([N("1,2"), N("3,2"), N("3,3"), N("1,3")]),
];

/* city blocks: raised pavements between the streets */
export const BLOCKS = [];
for (let i = 0; i < 3; i++)
  for (let j = 0; j < 3; j++)
    BLOCKS.push({
      x: (XS[i] + XS[i + 1]) / 2,
      z: (ZS[j] + ZS[j + 1]) / 2,
      w: XS[i + 1] - XS[i] - WIDE - 0.6,
      d: ZS[j + 1] - ZS[j] - WIDE - 0.6,
      i,
      j,
    });
export const cityHeight = (x, z) => {
  for (const b of BLOCKS) if (Math.abs(x - b.x) < b.w / 2 && Math.abs(z - b.z) < b.d / 2) return KERB;
  return -9;
};
export const PLACES = [
  [126, -7, "Station"],
  [-84, 80, "Red gate"],
  [-112, -34, "Pier"],
  [252, -72, "Lighthouse"],
  [375, -20, "Downtown tower"],
  [315, 65, "City park"],
  [435, 65, "Ferris wheel"],
  [66, 121, "Beach"],
];

/* ---------- downtown ---------- */
export async function buildCity(kit) {
  const {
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
    addGlow,
    group,
    doors,
  } = kit;
  const T = new Batch(),
    G = new Batch(T.faces),
    panes = [],
    r = rng(77);
  /* tarmac: one strip per stretch, longer than it needs to be so corners fill in */
  const slab = (x0, z0, x1, z1, y, w, c) => {
    const g = new THREE.PlaneGeometry(1, 1);
    g.rotateX(-Math.PI / 2);
    G.add(g, c, M((x0 + x1) / 2, y, (z0 + z1) / 2, 0, 0, 0, Math.abs(x1 - x0) || w, 1, Math.abs(z1 - z0) || w));
  };
  STREETS.forEach(([x0, z0, x1, z1]) => {
    const along = z0 === z1,
      from =
        along && x0 < -140 && z0 < 10
          ? [
              [x0, -150],
              [270, x1],
            ]
          : along
            ? [[x0, x1]]
            : [[z0, z1]]; // the old street is already there between -150 and 270
    from.forEach(([a, b]) => {
      const e = WIDE / 2;
      along
        ? slab(a - (a === 270 || a === -150 ? 0 : e), z0, b + (b === -150 ? 0 : e), z0, ROAD_Y, WIDE, C.road)
        : slab(x0, a - e, x0, b + e, ROAD_Y, WIDE, C.road);
      for (let k = a + 9; k < b - 7; k += 5)
        along
          ? slab(k, z0, k + 2.4, z0, ROAD_Y + 0.012, 0.14, C.line)
          : slab(x0, k, x0, k + 2.4, ROAD_Y + 0.012, 0.14, C.line);
    });
  });
  // zebra crossings where downtown streets meet
  XS.forEach((x) =>
    ZS.forEach((z) => {
      for (let k = -3; k <= 3; k++) {
        slab(x + k - 0.27, z - 5.2, x + k + 0.27, z - 5.2, ROAD_Y + 0.014, 1.9, C.line);
        slab(x - 5.2, z + k - 0.27, x - 5.2, z + k + 0.27, ROAD_Y + 0.014, 1.9, C.line);
      }
    }),
  );

  const pane = (x, y, z, w, h, dir, side) => panes.push([x, y, z, w, h, dir, side]);
  const WORDS = ["カラオケ", "ラーメン", "ホテル", "ゲーム", "寿司", "カフェ", "薬", "本", "カメラ", "銀行"],
    NEON = ["#e8336d", "#1f9bd8", "#e2452f", "#7d4fd0", "#1fa36b", "#f29a1f"],
    WALL = [0xdfe6f5, 0xb9c6e6, 0xf3dcc6, 0xcfd8ea, 0xe8c9d4, 0xa9b9d9, 0xf0e6d2, 0xc4dcd8];
  const put = (m, x, y, z, ry = 0) => {
    m.position.set(x, y, z);
    m.rotation.y = ry;
    group.add(m);
  };
  let shop = 0;
  function tower(x, z, w, d, h, face) {
    // face: which way along z the front looks
    const c = WALL[Math.floor(r() * WALL.length)],
      zf = z + (face * d) / 2,
      y0 = KERB;
    box(T, x, y0 - 0.3, z, w, h + 0.3, d, c);
    box(T, x, h + y0, z, w + 0.4, 0.45, d + 0.4, C.concrete);
    solid.push([x, z, w, d, h + 0.5]);
    const floors = Math.floor((h - 4.4) / 2.7),
      cols = Math.max(2, Math.floor(w / 2.3)),
      deep = Math.max(2, Math.floor(d / 2.6));
    for (let f = 0; f < floors; f++) {
      const y = 5.4 + f * 2.7;
      box(G, x, y - 1.15, z, w + 0.1, 0.12, d + 0.1, C.white);
      for (let k = 0; k < cols; k++) {
        const o = (k - (cols - 1) / 2) * (w / cols);
        pane(x + o, y, z + d / 2 + 0.07, (w / cols) * 0.62, 1.5, 1);
        pane(x + o, y, z - d / 2 - 0.07, (w / cols) * 0.62, 1.5, -1);
      }
      for (let k = 0; k < deep; k++) {
        const o = (k - (deep - 1) / 2) * (d / deep);
        pane(x + w / 2 + 0.07, y, z + o, (d / deep) * 0.6, 1.5, -1, 1);
        pane(x - w / 2 - 0.07, y, z + o, (d / deep) * 0.6, 1.5, 1, 1);
      }
    }
    // street level: glass, a door, a board above
    const col = [0x26367f, 0xe2452f, 0x2f7f67, 0x7d5f9c, 0xc9694a][Math.floor(r() * 5)];
    box(T, x, 3.05, zf + face * 0.12, w * 0.94, 0.9, 0.3, col);
    pane(x - w * 0.2, 1.6, zf + face * 0.08, w * 0.48, 2.3, face);
    box(T, x + w * 0.27, y0, zf + face * 0.05, 1.9, 2.65, 0.2, col);
    pane(x + w * 0.27, 1.35, zf + face * 0.17, 1.5, 2.2, face);
    const kind = ["arcade", "konbini", "ramen", "books", "catcafe", "home"][shop % 6];
    doors.push({ x: x + w * 0.27, z: zf + face * 0.9, face, kind, seed: shop });
    shop++;
    const word = WORDS[Math.floor(r() * WORDS.length)],
      bg = NEON[Math.floor(r() * NEON.length)];
    if (h > 9) {
      const sx = x - w / 2 - 0.55,
        tall = Math.min(5.2, word.length * 1.25),
        sy = 4.4 + tall / 2;
      box(T, sx, sy - tall / 2 - 0.1, zf - face * 1, 0.3, tall + 0.2, 1.3, C.dark);
      for (const s of [1, -1])
        put(
          sign(word, 1.1, tall, { vertical: true, bg, fg: "#fff", edge: "#fff" }),
          sx + s * 0.17,
          sy,
          zf - face * 1,
          (s * Math.PI) / 2,
        );
      addGlow(sx, sy, zf - face * 0.4, 5);
    }
    if (r() < 0.5) {
      cyl(T, x + w * 0.2, h + y0 + 0.4, z, 0.9, 1.5, 0x98a4bd);
      cyl(T, x + w * 0.2, h + y0 + 1.9, z, 1, 0.2, C.concrete);
    } else box(T, x - w * 0.15, h + y0 + 0.4, z, 2.2, 1.3, 1.8, C.concrete);
    if (h > 15) {
      cyl(T, x, h + y0, z, 0.07, 4.4, C.metal);
      ball(T, x, h + 4.6, z, 0.2, C.red);
    }
  }
  const lamp = (x, z, dx, dz) => {
    cyl(T, x, 0, z, 0.08, 5.2, C.dark);
    box(T, x + dx * 0.8, 5.1, z + dz * 0.8, dx ? 1.8 : 0.16, 0.14, dz ? 1.8 : 0.16, C.dark);
    addGlow(x + dx * 1.5, 4.95, z + dz * 1.5, 4.2);
    solid.push([x, z, 0.2, 0.2, 5.2]);
  };
  const tree = (x, z, s) => {
    cyl(T, x, 0, z, 0.16 * s, 1.8 * s, C.trunk);
    solid.push([x, z, 0.36 * s, 0.36 * s, 3]);
    leaves.push([x, 2.6 * s, z, 1.6 * s]);
    T.sway = 0.06 * s;
    ball(T, x, 2.5 * s, z, 1.1 * s, C.leaf);
    ball(T, x + 0.7 * s, 2.2 * s, z + 0.2, 0.8 * s, C.leaf2);
    ball(T, x - 0.7 * s, 2.3 * s, z - 0.1, 0.8 * s, C.leaf);
    ball(T, x + 0.1, 3.3 * s, z, 0.75 * s, C.leaf2);
    T.sway = 0;
  };

  for (const b of BLOCKS) {
    await share();
    box(G, b.x, -0.4, b.z, b.w, 0.4 + KERB, b.d, C.walk);
    box(T, b.x, -0.4, b.z - b.d / 2 + 0.12, b.w + 0.02, 0.4 + KERB + 0.012, 0.24, C.curb);
    box(T, b.x, -0.4, b.z + b.d / 2 - 0.12, b.w + 0.02, 0.4 + KERB + 0.012, 0.24, C.curb);
    [-1, 1].forEach((s) => {
      box(T, b.x + s * (b.w / 2 - 0.12), -0.4, b.z, 0.24, 0.4 + KERB + 0.012, b.d - 0.5, C.curb);
      [-0.3, 0.3].forEach((k) => lamp(b.x + b.w * k, b.z + s * (b.d / 2 - 0.6), 0, s));
    });
    const id = `${b.i},${b.j}`;
    if (id === "1,0") {
      // the tower, on its own plaza
      const red = 0xe2452f,
        legs = 5.2;
      box(G, b.x, KERB - 0.2, b.z, 26, 0.23, 26, 0xe6d9c4);
      for (let f = 0; f < 11; f++) {
        const y0 = f * 3.4,
          y1 = y0 + 3.4,
          a = legs * (1 - f / 11) ** 1.6 + 0.5,
          c = legs * (1 - (f + 1) / 11) ** 1.6 + 0.5,
          col = f % 3 === 2 ? C.white : red;
        [
          [1, 1],
          [1, -1],
          [-1, 1],
          [-1, -1],
        ].forEach(([sx, sz]) => {
          const p = new THREE.Vector3(b.x + sx * a, y0, b.z + sz * a),
            q = new THREE.Vector3(b.x + sx * c, y1, b.z + sz * c),
            d = q.clone().sub(p),
            l = d.length();
          T.add(
            BOX,
            col,
            new THREE.Matrix4().compose(
              p.add(q).multiplyScalar(0.5),
              new THREE.Quaternion().setFromUnitVectors(new THREE.Vector3(0, 1, 0), d.normalize()),
              new THREE.Vector3(0.5, l, 0.5),
            ),
          );
        });
        [-1, 1].forEach((s) => {
          box(T, b.x, y1 - 0.12, b.z + s * c, 2 * c, 0.24, 0.24, col);
          box(T, b.x + s * c, y1 - 0.12, b.z, 0.24, 0.24, 2 * c - 0.3, col);
        });
      }
      box(T, b.x, 13.2, b.z, 7, 2.6, 7, C.white);
      box(T, b.x, 15.8, b.z, 7.6, 0.4, 7.6, red);
      [-2.2, 0, 2.2].forEach((o) => {
        pane(b.x + o, 14.5, b.z + 3.58, 1.8, 1.6, 1);
        pane(b.x + o, 14.5, b.z - 3.58, 1.8, 1.6, -1);
        pane(b.x + 3.58, 14.5, b.z + o, 1.8, 1.6, -1, 1);
        pane(b.x - 3.58, 14.5, b.z + o, 1.8, 1.6, 1, 1);
      });
      cyl(T, b.x, 37, b.z, 0.25, 7, C.white);
      ball(T, b.x, 44.2, b.z, 0.5, red);
      [12, 24, 40].forEach((y) => addGlow(b.x, y, b.z, 15));
      [
        [1, 1],
        [1, -1],
        [-1, 1],
        [-1, -1],
      ].forEach(([sx, sz]) => {
        solid.push([b.x + sx * 5.4, b.z + sz * 5.4, 1.1, 1.1, 5]);
        tree(b.x + sx * 10.5, b.z + sz * 10.5, 1.2);
      });
      [
        [-19.5, 1],
        [19.5, 1],
        [-19.5, -1],
        [19.5, -1],
      ].forEach(([o, s]) => tower(b.x + o, b.z + s * 9.5, 10, 11, 11 + r() * 9, s));
    } else if (id === "0,2") {
      // the park
      box(G, b.x, KERB - 0.3, b.z, b.w - 5, 0.32, b.d - 5, C.grass);
      T.add(new THREE.CylinderGeometry(7.4, 7.4, 0.5, 26), C.curb, M(b.x + 6, KERB - 0.04, b.z));
      G.add(new THREE.CylinderGeometry(6.8, 6.8, 0.5, 26), 0x4aa8e8, M(b.x + 6, KERB, b.z));
      solid.push([b.x + 6, b.z, 10.6, 10.6, 0.27], [b.x + 6, b.z, 14, 5, 0.27], [b.x + 6, b.z, 5, 14, 0.27]);
      cyl(T, b.x + 6, 0.2, b.z, 0.5, 1.6, C.concrete);
      T.add(new THREE.CylinderGeometry(1.7, 0.5, 0.5, 18), C.concrete, M(b.x + 6, 2, b.z));
      solid.push([b.x + 6, b.z, 1.2, 1.2, 2.2]);
      [
        [-19, -9, 1.5],
        [-19, 1, 1.3],
        [-18, 10, 1.6],
        [-9, 11, 1.2],
        [19, -10, 1.5],
        [19, 10, 1.4],
        [-6, -11, 1.3],
        [6, -12, 1.2],
      ].forEach(([x, z, s]) => tree(b.x + x, b.z + z, s));
      [
        [-9, -3],
        [-9, 4],
      ].forEach(([x, z]) => {
        box(T, b.x + x, 0.45, b.z + z, 2.2, 0.12, 0.7, C.wood);
        [-0.8, 0.8].forEach((o) => box(T, b.x + x + o, 0, b.z + z, 0.14, 0.45, 0.6, C.metal));
        solid.push([b.x + x, b.z + z, 2.2, 0.7, 0.57]);
      });
    } else if (id === "2,2") {
      // fairground: the wheel itself turns, so it is made below
      box(G, b.x, KERB - 0.3, b.z, b.w - 5, 0.32, b.d - 5, 0xe9c9a0);
      [-1, 1].forEach((s) => {
        [-1, 1].forEach((k) => {
          const p = new THREE.Vector3(b.x + k * 5.5, 0, b.z + s * 2),
            q = new THREE.Vector3(b.x, 14, b.z + s * 1.3),
            d = q.clone().sub(p),
            l = d.length();
          T.add(
            CYL,
            C.white,
            new THREE.Matrix4().compose(
              p.add(q).multiplyScalar(0.5),
              new THREE.Quaternion().setFromUnitVectors(new THREE.Vector3(0, 1, 0), d.normalize()),
              new THREE.Vector3(0.28, l, 0.28),
            ),
          );
          solid.push([b.x + k * 5.5, b.z + s * 2, 0.7, 0.7, 4]);
        });
      });
      [
        [-20, -10, C.red],
        [-20, 0, 0x2d6fe0],
        [-20, 10, C.yellow],
        [20, -10, 0xf58ab0],
        [20, 0, 0x35b3a8],
        [20, 10, C.red],
      ].forEach(([x, z, c]) => {
        box(T, b.x + x, 0, b.z + z, 3.2, 1, 2.6, C.wood);
        [-1.4, 1.4].forEach((o) => box(T, b.x + x + o, 1, b.z + z, 0.12, 1.7, 0.12, C.white));
        T.add(CONE, c, M(b.x + x, 3.4, b.z + z, 0, 0, 0, 2.7, 1.5, 2.7));
        solid.push([b.x + x, b.z + z, 3.2, 2.6, 1]);
        addGlow(b.x + x, 2.4, b.z + z, 4);
      });
    } else {
      const deep = Math.min(12, b.d / 2 - 3.4);
      [-1, 1].forEach((s) => {
        let x = b.x - b.w / 2 + 3;
        while (x < b.x + b.w / 2 - 10) {
          const w = Math.min(9 + r() * 4, b.x + b.w / 2 - 3 - x);
          tower(
            x + w / 2,
            b.z + s * (b.d / 2 - 3 - deep / 2),
            w,
            deep,
            (b.j === 0 ? 11 : 7.5) + r() * (b.j === 0 ? 15 : 8),
            s,
          );
          x += w + 1.9;
        }
      });
      [-1, 1].forEach((s) => tree(b.x + s * (b.w / 2 - 1.4), b.z, 1.1));
    }
  }
  // harbour wall and a line of palms-to-be along the east shore
  for (let z = -70; z < 116; z += 13) tree(481 + r() * 8, z, 1.2 + r() * 0.5);
  for (let x = 292; x < 470; x += 12) tree(x, 99 + r() * 8, 1.2 + r() * 0.5);
  group.add(
    await T.tilesSlowly(toon, ink, { cast: false }),
    await G.tilesSlowly(toon, null, { cast: false }),
    buildPanes(panes),
  );

  /* the wheel */
  const hub = new THREE.Group(),
    rim = new Batch(),
    cabins = [];
  hub.position.set(435, 14, (ZS[2] + ZS[3]) / 2);
  [-0.9, 0.9].forEach((z) => rim.add(new THREE.TorusGeometry(11.5, 0.16, 6, 48), C.white, M(0, 0, z)));
  cyl(rim, 0, 0, 0, 0.7, 3, C.red, Math.PI / 2);
  for (let i = 0; i < 12; i++) {
    const a = (i / 12) * Math.PI * 2;
    [-0.9, 0.9].forEach((z) =>
      rim.add(BOX, C.white, M(Math.cos(a) * 5.75, Math.sin(a) * 5.75, z, 0, 0, a, 11.5, 0.12, 0.12)),
    );
  }
  hub.userData.turns = true;
  hub.add(rim.build(toon, ink, { cast: false }));
  for (let i = 0; i < 12; i++) {
    const q = new Batch(),
      c = [C.red, C.yellow, 0x2d6fe0, 0xf58ab0, 0x35b3a8, 0xf29a3a][i % 6];
    box(q, 0, -1.9, 0, 1.5, 0.8, 1.4, c);
    box(q, 0, -0.55, 0, 1.6, 0.16, 1.5, c);
    [
      [0.65, 0.6],
      [-0.65, 0.6],
      [0.65, -0.6],
      [-0.65, -0.6],
    ].forEach(([x, z]) => box(q, x, -1.1, z, 0.1, 0.56, 0.1, C.white));
    cyl(q, 0, -0.45, 0, 0.06, 0.5, C.dark);
    const g = new THREE.Group(),
      a = (i / 12) * Math.PI * 2;
    g.add(q.build(toon, ink, { cast: false }));
    g.position.set(Math.cos(a) * 11.5, Math.sin(a) * 11.5, 0);
    hub.add(g);
    cabins.push(g);
  }
  group.add(hub);
  return {
    turn(t) {
      hub.rotation.z = t * 0.09;
      cabins.forEach((g) => (g.rotation.z = -hub.rotation.z));
    },
  };
}

/* ---------- rooms: built the first time you walk in, well away from the island ---------- */
export const ROOM = { w: 14, d: 11, h: 4.4 };
export function buildRoom(kit, door, index) {
  const {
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
    eats,
    project,
  } = kit;
  const X = 1200 + index * 60,
    Z = 1200,
    { w: W, d: D, h: H } = ROOM,
    T = new Batch(),
    G = new Batch(T.faces),
    panes = [],
    group = new THREE.Group(),
    r = rng(index * 31 + 7),
    kind = door.kind;
  scene.add(group);
  const LOOK = {
      school: [0xfff2d8, 0xc98f55],
      cafe: [0xf0dcc0, 0x7b4430],
      ramen: [0xf6cf8d, 0x7c4a2c],
      workshop: [0xbccbe4, 0x8089a5],
      pharmacy: [0xf4fbf6, 0xcfe6da],
      merch: [0xffd9e4, 0xe9c4a4],
      bakery: [0xffe9c8, 0xc98f55],
      florist: [0xe9f5e2, 0xb9a98c],
      books: [0xe6ddcf, 0x8a5a3c],
      fish: [0xd9ecf6, 0x9fb4c8],
      catcafe: [0xfff0cf, 0xd9a560],
      sento: [0xd6ecf0, 0xe6e0d0],
      home: [0xfbf1dd, 0xcdb87a],
      arcade: [0x34306e, 0x23204c],
      konbini: [0xffffff, 0xdfe6ee],
    },
    [wall, floor] = LOOK[kind];
  const at = (x, z) => [X + x, Z + z],
    b = (x, y, z, w, h, d, c, ry = 0) => box(T, X + x, y, Z + z, w, h, d, c, ry),
    hard = (x, z, w, d, h) => solid.push([X + x, Z + z, w, d, h]);
  // shell
  box(G, X, -0.3, Z, W, 0.3, D, floor);
  for (let k = -W / 2 + 1; k < W / 2; k += 1) box(G, X + k, -0.2, Z, 0.03, 0.208, D, C.trunk);
  box(G, X, H, Z, W, 0.2, D, C.white);
  box(G, X, 0, Z - D / 2 - 0.1, W + 0.4, H, 0.2, wall);
  box(G, X, 0, Z + D / 2 + 0.1, W + 0.4, H, 0.2, wall);
  [-1, 1].forEach((s) => {
    box(G, X + s * (W / 2 + 0.1), 0, Z, 0.2, H, D, wall);
    box(G, X + s * (W / 2 - 0.03), 0, Z, 0.08, 0.28, D, C.wood);
  });
  box(G, X, 0, Z - D / 2 + 0.03, W, 0.28, 0.08, C.wood);
  solid.push(
    [X, Z - D / 2 - 0.5, W + 2, 1, 9],
    [X, Z + D / 2 + 0.5, W + 2, 1, 9],
    [X - W / 2 - 0.5, Z, 1, D + 2, 9],
    [X + W / 2 + 0.5, Z, 1, D + 2, 9],
  );
  box(T, X, 0, Z + D / 2 - 0.06, 2.2, 2.8, 0.14, C.wood);
  panes.push([X, 1.45, Z + D / 2 - 0.15, 1.7, 2.2, -1]);
  box(G, X, 0.012, Z + D / 2 - 1.2, 2.2, 0.02, 1.4, 0xc9694a);
  [-4.6, 4.6].forEach((o) => {
    box(T, X + o, 1.1, Z + D / 2 - 0.04, 2.7, 1.9, 0.1, C.white);
    panes.push([X + o, 2.05, Z + D / 2 - 0.11, 2.4, 1.6, -1]);
  });
  const put = (m, x, y, z, ry = 0) => {
    m.position.set(X + x, y, Z + z);
    m.rotation.y = ry;
    group.add(m);
  };
  // furniture
  const BRIGHT = [C.red, C.yellow, 0x35b3a8, 0x2d6fe0, 0xf58ab0, C.white, 0x7d5f9c, 0xf29a3a];
  const table = (x, z, w = 1.5, d = 1.1, h = 0.8, c = C.wood) => {
    b(x, h - 0.09, z, w, 0.09, d, c);
    [
      [1, 1],
      [1, -1],
      [-1, 1],
      [-1, -1],
    ].forEach(([i, j]) => b(x + i * (w / 2 - 0.1), 0, z + j * (d / 2 - 0.1), 0.09, h - 0.09, 0.09, C.trunk));
    hard(x, z, w, d, h);
  };
  const stool = (x, z, c = C.red) => {
    cyl(T, X + x, 0, Z + z, 0.07, 0.42, C.dark);
    cyl(T, X + x, 0.42, Z + z, 0.27, 0.1, c);
    hard(x, z, 0.5, 0.5, 0.52);
  };
  const counter = (x, z, w, c = C.wood, top = C.white) => {
    b(x, 0, z, w, 1, 0.8, c);
    b(x, 1, z, w + 0.15, 0.1, 0.95, top);
    hard(x, z, w, 0.9, 1.1);
  };
  const shelf = (x, z, w, fill, c = C.wood, h = 2.5) => {
    b(x, 0, z - 0.24, w, h, 0.07, c);
    [-1, 1].forEach((s) => b(x + (s * w) / 2, 0, z, 0.07, h, 0.55, c));
    for (let l = 0; l < 4; l++) {
      const y = 0.12 + (l * (h - 0.3)) / 3.6;
      b(x, y, z, w, 0.06, 0.54, c);
      for (let k = -w / 2 + 0.24; k < w / 2 - 0.12; k += 0.3) fill(X + x + k, y + 0.06, Z + z + 0.04, l);
    }
    hard(x, z, w, 0.55, h);
  };
  const boxes = (x, y, z) => box(G, x, y, z, 0.2, 0.2 + r() * 0.22, 0.26, BRIGHT[Math.floor(r() * 8)]),
    tomes = (x, y, z) => {
      for (let k = 0; k < 3; k++)
        box(G, x - 0.1 + k * 0.09, y, z, 0.075, 0.3 + r() * 0.14, 0.3, BRIGHT[Math.floor(r() * 8)]);
    },
    buns = (x, y, z) => ball(G, x, y + 0.1, z, 0.12, [0xd98a35, 0xe9b060, 0xb96a22][Math.floor(r() * 3)], 0.75);
  const plant = (x, z, s = 1) => {
    cyl(T, X + x, 0, Z + z, 0.26 * s, 0.45 * s, 0xc9694a);
    ball(T, X + x, 0.85 * s, Z + z, 0.42 * s, C.leaf);
    ball(T, X + x + 0.15, 1.15 * s, Z + z, 0.3 * s, C.leaf2);
    hard(x, z, 0.55 * s, 0.55 * s, 1.2 * s);
  };
  const light = (x, z, c = 0xfff3cf) => {
    cyl(T, X + x, H - 0.7, Z + z, 0.03, 0.7, C.dark);
    ball(G, X + x, H - 0.85, Z + z, 0.24, c);
  };
  const machine = (x, z, ry, c) => {
    b(x, 0, z, 0.95, 1.1, 1, c);
    b(x, 1.1, z - 0.2, 0.95, 1, 0.6, c);
    box(G, X + x, 1.25, Z + z + 0.12, 0.74, 0.62, 0.05, 0x7fe0ff);
    box(G, X + x, 1.42, Z + z + 0.15, 0.3, 0.2, 0.03, C.yellow);
    b(x, 1.02, z + 0.4, 0.9, 0.1, 0.3, C.dark);
    ball(T, X + x - 0.2, 1.25, Z + z + 0.42, 0.08, C.red);
    b(x, 2.1, z - 0.1, 0.95, 0.3, 0.8, C.yellow);
    hard(x, z, 0.95, 1.1, 2.4);
  };
  const keeper = {
    skin: 0xffd9b8,
    hair: [0x2b2440, 0x7a4a2c, 0x584060, 0xd8577a, 0xc9824a][index % 5],
    top: [0xffffff, 0x2f7f67, 0xe2452f, 0x4c669c, 0x7d5f9c, 0xf58ab0][index % 6],
    legs: 0x4a5270,
    long: index % 2 === 0,
    apron: ["cafe", "ramen", "bakery", "florist", "fish", "catcafe"].includes(kind) ? 0xfff0cf : 0,
  };
  let stand = [0, -3.9],
    say = null;
  ({
    school() {
      b(0, 1.2, -5.3, 6.4, 1.9, 0.12, C.wood);
      box(G, X, 1.32, Z - 5.22, 6.1, 1.66, 0.06, 0x2c5a48);
      for (const z of [-1.6, 0.5])
        for (const x of [-4, -1.6, 1.6, 4]) {
          table(x, z, 1.3, 0.7, 0.72);
          box(G, X + x, 0.73, Z + z, 0.5, 0.03, 0.34, C.dark);
          box(G, X + x, 0.75, Z + z - 0.17, 0.5, 0.32, 0.03, 0x7fd0ff);
          stool(x, z + 0.8, 0x2d6fe0);
        }
      stand = [-4.6, -4];
    },
    cafe() {
      counter(2.6, -3.6, 6, C.trunk);
      shelf(2.6, -5.1, 5, (x, y, z) => cyl(G, x, y, z, 0.08, 0.2, BRIGHT[Math.floor(r() * 8)]));
      [
        [-4.6, -2.6],
        [-4.6, 0.6],
        [-1.4, 0.4],
        [3.6, 1],
      ].forEach(([x, z]) => {
        table(x, z, 1.2, 1.2);
        cyl(G, X + x, 0.8, Z + z, 0.09, 0.14, C.white);
        stool(x - 1, z);
        stool(x + 1, z);
      });
      cyl(T, X + 4.6, 1.1, Z - 3.6, 0.25, 0.7, C.metal);
      stand = [2, -4.35];
      [-3, 0, 3].forEach((x) => light(x, 0, 0xffd98a));
    },
    ramen() {
      counter(0, -2.9, 9, 0x7c1f2c);
      for (let k = -4; k <= 4; k += 1.6) {
        stool(k, -1.8, C.yellow);
        cyl(G, X + k, 1.1, Z - 2.9, 0.22, 0.14, C.white);
        ball(G, X + k, 1.22, Z - 2.9, 0.17, 0xe9b060, 0.4);
      }
      [-3, 3].forEach((x) => {
        table(x, 1.6, 2, 1.1, 0.6);
        stool(x - 1.5, 1.6);
        stool(x + 1.5, 1.6);
      });
      [-5, -2.5, 0, 2.5, 5].forEach((x) => {
        ball(T, X + x, 3.3, Z - 2.9, 0.3, C.red, 1.2);
        cyl(T, X + x, 3.6, Z - 2.9, 0.03, 0.8, C.dark);
      });
      stand = [0, -3.9];
    },
    workshop() {
      [
        [-4.6, -3.4, 0x2f8f6b],
        [4.6, -3.4, 0xf29a3a],
        [4.6, 0.3, 0x4c8fe0],
      ].forEach(([x, z, c]) => {
        b(x, 0, z, 2.6, 1.2, 1.5, c);
        b(x - 0.7, 1.2, z, 0.9, 1.1, 1.2, c);
        cyl(T, X + x + 0.5, 1.45, Z + z, 0.28, 1, C.metal, 0, Math.PI / 2);
        box(G, X + x + 0.9, 0.7, Z + z + 0.77, 0.4, 0.3, 0.04, C.red);
        hard(x, z, 2.6, 1.5, 2.3);
      });
      table(-4.4, 0.6, 2.6, 1.2, 0.9, C.metal);
      for (let k = 0; k < 4; k++) cyl(T, X - 5.1 + k * 0.45, 0.9, Z + 0.6, 0.14, 0.22, [C.yellow, C.metal][k % 2]);
      for (let k = 0; k < 3; k++) {
        b(-1.4 + k * 0.8, 0, -4.7, 0.7, 0.7, 0.7, 0xd9a560);
        hard(-1.4 + k * 0.8, -4.7, 0.7, 0.7, 0.7);
      }
      stand = [0.6, -2.9];
    },
    pharmacy() {
      counter(0, -3.6, 5, 0x1fa36b);
      [-5.1, 5.1].forEach((x) => shelf(x, -4.9, 3, boxes, C.white));
      [-3.4, 3.4].forEach((x) => shelf(x, 0.2, 3.6, boxes, C.white, 1.7));
      box(G, X, 2.1, Z - 5.4, 0.5, 1.5, 0.1, 0x1fa36b);
      box(G, X, 2.6, Z - 5.4, 1.5, 0.5, 0.1, 0x1fa36b);
      stand = [0, -4.4];
    },
    merch() {
      counter(4.2, -3.4, 3.4, C.navy);
      for (const [x, z] of [
        [-4.2, -3.6],
        [-4.2, -0.2],
        [0.2, -0.8],
      ]) {
        b(x, 1.75, z, 3, 0.06, 0.06, C.dark);
        [-1.45, 1.45].forEach((o) => b(x + o, 0, z, 0.07, 1.78, 0.5, C.dark));
        for (let k = -4; k <= 4; k++) {
          box(G, X + x + k * 0.3, 0.95, Z + z, 0.08, 0.75, 0.62, BRIGHT[(k + 8) % 8]);
        }
        hard(x, z, 3, 0.7, 1.8);
      }
      table(3.6, 0.6, 2, 1.2);
      for (let k = 0; k < 6; k++)
        cyl(G, X + 2.9 + (k % 3) * 0.6, 0.8, Z + 0.35 + Math.floor(k / 3) * 0.5, 0.1, 0.2, BRIGHT[k]);
      stand = [4.2, -4.3];
    },
    bakery() {
      counter(0, -3.5, 7, C.wood);
      for (let k = -3; k <= 3; k += 0.5) buns(X + k, 1.1, Z - 3.5);
      [-5.2, 5.2].forEach((x) => shelf(x, -4.9, 2.8, buns));
      [-3, 3].forEach((x) => {
        table(x, 0.3, 2.6, 1.3);
        for (let k = 0; k < 8; k++) buns(X + x - 0.9 + (k % 4) * 0.6, 0.8, Z + Math.floor(k / 4) * 0.5);
      });
      stand = [0, -4.4];
    },
    florist() {
      counter(4, -3.8, 4);
      for (const [x, z] of [
        [-5, -4],
        [-3, -4],
        [-1, -4],
        [-5, -1.6],
        [-2.6, -1.4],
        [-5, 1],
        [-2.6, 1.2],
        [2.4, 0.4],
        [4.8, 0.6],
      ]) {
        cyl(T, X + x, 0, Z + z, 0.4, 0.6, [C.metal, 0x2d6fe0, 0xc9694a][Math.floor(r() * 3)]);
        const c = BRIGHT[Math.floor(r() * 8)];
        for (let k = 0; k < 7; k++) {
          const a = k * 0.9,
            q = k ? 0.32 : 0;
          cyl(G, X + x + Math.cos(a) * q, 0.5, Z + z + Math.sin(a) * q, 0.025, 0.7, C.leaf);
          ball(G, X + x + Math.cos(a) * q, 1.25 + (k % 2) * 0.12, Z + z + Math.sin(a) * q, 0.16, c);
        }
        hard(x, z, 0.8, 0.8, 0.7);
      }
      stand = [4, -4.7];
    },
    books() {
      for (const x of [-5, -1.7, 1.6]) shelf(x, -5, 3, tomes, C.trunk, 3);
      [-3.6, 0.2].forEach((x) => shelf(x, -1, 3.2, tomes, C.trunk, 1.9));
      counter(4.9, -2.6, 2.6);
      table(4.4, 1.4);
      for (let k = 0; k < 4; k++) box(G, X + 4.4, 0.8 + k * 0.09, Z + 1.4, 0.5, 0.085, 0.36, BRIGHT[k]);
      stand = [4.9, -3.6];
    },
    fish() {
      for (const x of [-3.8, 0.2]) {
        b(x, 0, -2.6, 3.4, 0.85, 1.5, 0x2d6fe0);
        box(G, X + x, 0.85, Z - 2.6, 3.2, 0.1, 1.3, C.white);
        for (let k = 0; k < 6; k++) {
          ball(
            G,
            X + x - 1.2 + (k % 3) * 1.1,
            1.02,
            Z - 2.9 + Math.floor(k / 3) * 0.6,
            0.2,
            [0x7f9cc0, 0xe86a5a, 0xc9d4e6][k % 3],
            0.5,
            1.8,
            0.8,
          );
        }
        hard(x, -2.6, 3.4, 1.5, 0.95);
      }
      counter(4.8, -3, 2.6, 0x2d6fe0);
      for (let k = 0; k < 3; k++) {
        b(-4 + k * 1, 0, 1.2, 0.85, 0.5, 0.7, C.white);
        hard(-4 + k, 1.2, 0.85, 0.7, 0.5);
      }
      stand = [1, -4.2];
    },
    catcafe() {
      counter(4.4, -3.8, 4);
      b(-4.4, 0, -4.5, 4, 0.5, 1.1, 0xf58ab0);
      b(-4.4, 0.5, -4.95, 4, 0.6, 0.25, 0xf58ab0);
      hard(-4.4, -4.5, 4, 1.1, 0.5);
      [
        [-5.6, 0],
        [-1, -4],
      ].forEach(([x, z]) => {
        cyl(T, X + x, 0, Z + z, 0.5, 0.12, 0xd9b48a);
        cyl(T, X + x, 0.12, Z + z, 0.13, 2, 0xe6d2b0);
        cyl(T, X + x, 1.1, Z + z, 0.5, 0.1, 0x7d5f9c);
        cyl(T, X + x, 2.1, Z + z, 0.6, 0.1, 0x7d5f9c);
        hard(x, z, 0.9, 0.9, 2.2);
      });
      table(1.4, 0.4, 1.4, 1.4, 0.5);
      [
        [0.2, 0.4],
        [2.6, 0.4],
      ].forEach(([x, z]) => stool(x, z, 0x35b3a8));
      eats.push(index);
      stand = [4.4, -4.7];
    },
    sento() {
      b(0, 0, -3.2, 11, 0.7, 0.4, 0x8fc4d8);
      b(-5.4, 0, -4.4, 0.4, 0.7, 2.2, 0x8fc4d8);
      b(5.4, 0, -4.4, 0.4, 0.7, 2.2, 0x8fc4d8);
      box(G, X, 0.3, Z - 4.4, 10.4, 0.22, 2.1, 0x59b8e8);
      hard(0, -4.4, 11.2, 2.8, 0.52);
      box(G, X, 1.5, Z - 5.42, 12, 2.4, 0.06, 0x8fd0f5);
      G.add(new THREE.ConeGeometry(3, 1.9, 5), 0x4a62b5, M(X, 2.45, Z - 5.4, 0, 0, 0, 1, 1, 0.04));
      G.add(new THREE.ConeGeometry(1, 0.62, 5), C.white, M(X, 3.1, Z - 5.35, 0, 0, 0, 1, 1, 0.04));
      for (let k = -4; k <= 4; k += 2) {
        stool(k, -1, C.yellow);
        cyl(T, X + k + 0.6, 0, Z - 1, 0.2, 0.22, C.wood);
      }
      stand = [5, 1.5];
    },
    home() {
      table(-0.4, -1.2, 2, 2, 0.5);
      box(T, X - 0.4, 0.1, Z - 1.2, 2.7, 0.3, 2.7, [0xc7573f, 0x4a62b5, 0x3f7f86][index % 3]);
      for (let k = 0; k < 3; k++) ball(G, X - 0.6 + k * 0.24, 0.6, Z - 1.2, 0.12, 0xf29a3a);
      b(-5, 0, -3.6, 2.6, 0.4, 3.4, C.wood);
      b(-5, 0.4, -3.6, 2.4, 0.22, 3.2, C.white);
      b(-5, 0.6, -2.9, 2.44, 0.1, 1.9, 0x7fb8ff);
      b(-5, 0.6, -4.8, 1.4, 0.18, 0.6, 0xfff0cf);
      hard(-5, -3.6, 2.6, 3.4, 0.62);
      b(-0.4, 0, -4.9, 2.4, 0.5, 0.6, C.trunk);
      b(-0.4, 0.55, -4.9, 1.7, 1, 0.1, C.dark);
      box(G, X - 0.4, 0.62, Z - 4.83, 1.56, 0.86, 0.05, 0x7fe0ff);
      hard(-0.4, -4.9, 2.4, 0.6, 0.5);
      counter(4.9, -4.3, 3.6);
      b(6.2, 0, -2.4, 1, 2, 1, C.white);
      hard(6.2, -2.4, 1, 1, 2);
      plant(-6.2, 2.6, 1.2);
      stand = [3, -1.6];
    },
    arcade() {
      for (let k = 0; k < 6; k++) machine(-5.6 + k * 1.35, -4.4, 0, BRIGHT[k]);
      for (let k = 0; k < 4; k++) machine(-3 + k * 1.6, -0.6, 0, BRIGHT[7 - k]);
      b(5, 0, -3.8, 1.8, 0.9, 1.6, 0xf58ab0);
      b(5, 2.4, -3.8, 1.8, 0.4, 1.6, 0xf58ab0);
      [
        [0.85, 0.75],
        [-0.85, 0.75],
        [0.85, -0.75],
        [-0.85, -0.75],
      ].forEach(([x, z]) => b(5 + x, 0.9, -3.8 + z, 0.08, 1.5, 0.08, C.white));
      for (let k = 0; k < 9; k++)
        ball(G, X + 4.5 + (k % 3) * 0.5, 1.05, Z - 4.3 + Math.floor(k / 3) * 0.45, 0.22, BRIGHT[k % 8]);
      hard(5, -3.8, 1.8, 1.6, 2.8);
      stand = [5.4, 0.6];
      [-4, 0, 4].forEach((x, k) => light(x, -2.4, [0xff6fb0, 0x6fe0ff, 0xffe06f][k]));
    },
    konbini() {
      counter(4.8, -3.2, 3.6, 0x2d6fe0);
      [-4.6, -0.8].forEach((x) => {
        shelf(x, -1.2, 3.4, boxes, C.white, 1.7);
        shelf(x, 1, 3.4, boxes, C.white, 1.7);
      });
      for (let k = 0; k < 5; k++) {
        b(-5.8 + k * 1.5, 0, -4.9, 1.4, 2.5, 0.8, C.concrete);
        box(G, X - 5.8 + k * 1.5, 0.3, Z - 4.48, 1.2, 1.9, 0.05, 0xbfe6fb);
        for (let l = 0; l < 3; l++)
          for (let q = 0; q < 4; q++)
            cyl(G, X - 6.2 + k * 1.5 + q * 0.27, 0.45 + l * 0.6, Z - 4.42, 0.08, 0.34, BRIGHT[(q + l + k) % 8]);
        hard(-5.8 + k * 1.5, -4.9, 1.4, 0.9, 2.5);
      }
      stand = [4.8, -4.2];
    },
  })[kind]();
  if (kind !== "arcade" && kind !== "cafe") (light(-3, 0), light(3, 0));
  if (kind !== "home") (plant(6.3, 4.6), plant(-6.3, 4.6));

  /* a project's own shop: its name and what it is, on a board by the counter */
  if (project) {
    const m = sign("", 4.2, 2.3, {
      draw: (g, w, h) => {
        g.fillStyle = "#fbfcff";
        g.fillRect(0, 0, w, h);
        g.fillStyle = "#18204a";
        g.fillRect(0, 0, w, h * 0.13);
        ["#e2452f", "#ffc928", "#3fb56a"].forEach((c, i) => {
          g.fillStyle = c;
          g.beginPath();
          g.arc(w * (0.035 + i * 0.035), h * 0.065, h * 0.026, 0, 7);
          g.fill();
        });
        g.textAlign = "left";
        g.fillStyle = "#c9d3ea";
        g.font = `700 ${h * 0.07}px "Zen Maru", sans-serif`;
        g.fillText(project.host, w * 0.17, h * 0.068);
        const wrap = (text, font, y, step, max) => {
          g.font = font;
          let line = "";
          for (const q of text.split(" ")) {
            if (g.measureText(line + q).width > w * 0.88 && line) {
              g.fillText(line, w * 0.06, y);
              y += step;
              line = "";
              if (!--max) return y;
            }
            line += q + " ";
          }
          g.fillText(line, w * 0.06, y);
          return y + step;
        };
        g.fillStyle = "#18204a";
        const y = wrap(project.name, `${h * 0.115}px "Dela Gothic", sans-serif`, h * 0.27, h * 0.14, 2);
        wrap(project.text, `500 ${h * 0.082}px "Zen Maru", sans-serif`, y + h * 0.03, h * 0.108, 5);
      },
    });
    box(T, X - 6.93, 1.25, Z + 1, 0.1, 2.5, 4.4, C.dark);
    put(m, -6.85, 2.5, 1, Math.PI / 2);
    say = project.text;
  }
  const HELLO = {
    bakery: "Fresh out of the oven!",
    florist: "Please don't eat the tulips.",
    books: "Quiet, please. Purring is fine.",
    fish: "I'm watching you, cat.",
    catcafe: "You work here now.",
    sento: "Cats in the bath? First time for everything.",
    home: "Oh! Shoes off, please. Never mind.",
    arcade: "High score is still mine.",
    konbini: "Welcome! Heating that up?",
    ramen: "Extra fish cake for you.",
  };
  const p = makePerson(keeper);
  p.g.traverse((o) => {
    o.receiveShadow = false;
  });
  group.add(p.g);
  const spot = [X + stand[0], Z + stand[1], 0.5, 0.5, 4];
  solid.push(spot);
  folk.push({
    ...p,
    solid: spot,
    x: spot[0],
    y: 0,
    z: spot[1],
    ry: 0,
    say: say || HELLO[kind],
    tall: 2.7,
    kind: "stand",
    o: index,
  });
  if (kind === "catcafe" || kind === "home")
    for (let k = 0; k < (kind === "home" ? 1 : 3); k++) {
      const [a, q] =
        kind === "home"
          ? [2.4, 1.5]
          : [
              [-3.4, 1.6],
              [-3, -2],
              [4.4, 1.6],
            ][k];
      const c = makeCat(
        [
          { or: 0xfaf6f0, st: 0xf29a3a, wh: 0xffffff, collar: C.red },
          { or: 0x3b3d55, st: 0x2a2c42, wh: 0x565a78, collar: C.yellow },
          { or: 0x9aa3b8, st: 0x737b98, wh: 0xffffff, collar: 0x2d6fe0 },
        ][(k + index) % 3],
      );
      c.cat.scale.setScalar(0.92);
      group.add(c.cat);
      folk.push({
        g: c.cat,
        k: c,
        kind: "prowl",
        x: X + a,
        y: 0,
        z: Z + q,
        a: X + a - 1.3,
        b: X + a + 1.3,
        dir: 1,
        v: 0.9,
        say: "Nyaa.",
        tall: 1.7,
        o: k * 2,
        ry: 0,
      });
    }
  group.add(T.tiles(toon, ink, { cast: false }), G.tiles(toon, null, { cast: false }), buildPanes(panes));
  return { group, x: X, z: Z, door };
}
