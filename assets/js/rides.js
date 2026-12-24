/* Play mode: things to drive, traffic that can hit you, things to knock over, a delivery round and the map.
   Same axes as town.js. A heading of 0 faces +x; vehicles and the cat are modelled facing that way. */
import { LOOPS } from "./city.js";
import { createMap } from "./map.js";

export const RIDES = {
  scooter: {
    r: 0.7,
    top: 21,
    acc: 15,
    turn: 2.5,
    grip: 8,
    h: 1.2,
    len: 2.2,
    wide: 0.85,
    seat: [-0.36, 0.84],
    thrown: 11,
  },
  truck: { r: 1.02, top: 18, acc: 10, turn: 1.9, grip: 7, h: 2, len: 3.5, wide: 1.7, seat: [0.3, 0.5], thrown: 99 },
  car: { r: 1.05, top: 27, acc: 15, turn: 2, grip: 6, h: 1.5, len: 3.7, wide: 1.75, seat: [-0.3, 0.42], thrown: 99 },
  boat: {
    r: 1.15,
    top: 20,
    acc: 9,
    turn: 1.7,
    grip: 1.8,
    h: 0.9,
    len: 3.8,
    wide: 1.7,
    seat: [-0.5, 0.3],
    thrown: 99,
    water: true,
  },
};

export function createRides(kit) {
  const {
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
    me,
    folk,
    shops,
    reduce,
    addGlow,
    courier,
    onDeliver,
    onFinish,
    sound,
    spray,
    say,
    knockCat,
    clamp,
    lerp,
    shore,
  } = kit;
  const ease = (rate, dt) => 1 - Math.exp(-dt * rate),
    away = (a, b) => Math.atan2(Math.sin(a - b), Math.cos(a - b));
  const WHEEL = new THREE.TorusGeometry(1, 0.28, 8, 18);
  const near = (o, d) => Math.abs(o.x - me.x) < d && Math.abs(o.z - me.z) < d;

  /* ---------- models ---------- */
  const wheel = (b, x, y, z, r) => {
    b.add(WHEEL, C.dark, M(x, y, z, 0, 0, 0, r * 0.78, r * 0.78, r * 0.9));
    cyl(b, x, y, z, r * 0.45, 0.13, C.concrete, Math.PI / 2);
  };
  function scooter(col) {
    const b = new Batch();
    wheel(b, 0.66, 0.27, 0, 0.27);
    wheel(b, -0.6, 0.27, 0, 0.27);
    box(b, 0.02, 0.24, 0, 0.86, 0.1, 0.4, col);
    box(b, 0.5, 0.3, 0, 0.1, 0.72, 0.46, col, 0, 0, 0.2);
    ball(b, 0.66, 0.5, 0, 0.16, col, 0.6, 1.5, 1);
    box(b, -0.48, 0.3, 0, 0.66, 0.34, 0.4, col);
    box(b, -0.42, 0.64, 0, 0.62, 0.1, 0.36, C.dark);
    box(b, -0.86, 0.6, 0, 0.3, 0.28, 0.4, C.wood);
    cyl(b, 0.4, 1.12, 0, 0.035, 0.72, C.dark, Math.PI / 2);
    ball(b, 0.5, 1.02, 0, 0.12, 0xfff0b0);
    box(b, -0.84, 0.42, 0, 0.05, 0.1, 0.24, C.red);
    [-0.3, 0.3].forEach((z) => {
      cyl(b, 0.38, 1.1, z, 0.02, 0.22, C.metal);
      ball(b, 0.38, 1.36, z, 0.07, C.white);
    });
    return b;
  }
  const GLASS = 0x2a4a8c;
  function truck(col) {
    // open windows, so the driver shows
    const b = new Batch();
    [
      [1.1, 0.8],
      [1.1, -0.8],
      [-1.1, 0.8],
      [-1.1, -0.8],
    ].forEach(([x, z]) => wheel(b, x, 0.34, z, 0.34));
    box(b, 0, 0.36, 0, 3.5, 0.22, 1.6, C.dark);
    box(b, 1.2, 0.5, 0, 1.1, 0.62, 1.66, col);
    box(b, 0.58, 0.5, 0, 0.14, 0.5, 1.66, col);
    box(b, -0.2, 0.5, 0, 0.14, 1.55, 1.66, col);
    [-0.78, 0.78].forEach((z) => {
      box(b, 1.5, 1.1, z, 0.1, 0.95, 0.1, col);
      box(b, 0.3, 0.5, z, 0.9, 0.5, 0.1, col);
    });
    box(b, 0.66, 2.03, 0, 1.86, 0.12, 1.72, col);
    box(b, -1.05, 0.58, 0, 1.6, 0.1, 1.66, C.white);
    [-0.8, 0.8].forEach((z) => box(b, -1.05, 0.64, z, 1.6, 0.34, 0.08, C.white));
    box(b, -1.82, 0.64, 0, 0.08, 0.34, 1.66, C.white);
    [-0.55, 0.55].forEach((z) => {
      ball(b, 1.76, 0.8, z, 0.15, 0xfff0b0);
      box(b, -1.87, 0.5, z, 0.04, 0.12, 0.24, C.red);
    });
    box(b, 1.78, 0.42, 0, 0.06, 0.16, 0.5, C.white);
    return b;
  }
  function roadster(col) {
    // open top, so the driver shows
    const b = new Batch();
    [
      [1.15, 0.82],
      [1.15, -0.82],
      [-1.15, 0.82],
      [-1.15, -0.82],
    ].forEach(([x, z]) => wheel(b, x, 0.34, z, 0.34));
    box(b, 0, 0.26, 0, 3.7, 0.34, 1.7, col);
    box(b, 1.15, 0.6, 0, 1.36, 0.24, 1.6, col);
    box(b, -1.35, 0.6, 0, 0.96, 0.34, 1.62, col);
    [-0.76, 0.76].forEach((z) => box(b, -0.2, 0.6, z, 1.4, 0.26, 0.14, col));
    box(b, 0.42, 0.8, 0, 0.06, 0.42, 1.44, 0x8fd0f5, 0, 0, 0.45);
    box(b, -0.72, 0.6, 0, 0.2, 0.62, 1.2, C.dark);
    box(b, 1.15, 0.85, 0, 1.2, 0.014, 0.4, C.white);
    box(b, -1.72, 0.94, 0, 0.3, 0.3, 0.1, C.dark);
    box(b, -1.74, 1.2, 0, 0.4, 0.07, 1.6, col);
    [-0.55, 0.55].forEach((z) => {
      ball(b, 1.8, 0.62, z, 0.15, 0xfff0b0);
      box(b, -1.85, 0.62, z, 0.05, 0.12, 0.34, C.red);
    });
    return b;
  }
  function boat() {
    const b = new Batch();
    box(b, -0.4, -0.1, 0, 2.7, 0.6, 1.6, C.white);
    b.add(CONE, C.white, M(1.55, 0.2, 0, 0, 0, -Math.PI / 2, 0.8, 1.6, 0.3));
    b.add(CONE, C.white, M(1.5, 0.3, 0, 0, Math.PI / 2, 0, 0.01, 0.01, 0.01));
    box(b, -0.4, 0.5, 0, 2.76, 0.1, 1.7, 0x2d6fe0);
    box(b, 0.55, 0.55, 0, 0.1, 0.5, 1.2, 0x8fd0f5, 0, 0, 0.3);
    box(b, -0.75, 0.5, 0, 0.5, 0.16, 1.1, C.wood);
    box(b, -1.85, -0.1, 0, 0.3, 0.95, 0.4, C.dark);
    return b;
  }
  function closed(col, taxi) {
    // traffic
    const b = new Batch();
    [
      [1.15, 0.8],
      [1.15, -0.8],
      [-1.15, 0.8],
      [-1.15, -0.8],
    ].forEach(([x, z]) => wheel(b, x, 0.34, z, 0.34));
    box(b, 0, 0.34, 0, 3.8, 0.62, 1.7, col);
    const w = taxi ? 2 : 3,
      x = taxi ? -0.15 : -0.3;
    box(b, x, 0.96, 0, w, 0.72, 1.56, taxi ? col : C.white);
    box(b, x, 1.02, 0, w + 0.06, 0.5, 1.4, GLASS);
    box(b, x, 1.02, 0, w - 0.5, 0.5, 1.62, GLASS);
    box(b, x, 1.02, 0, 0.12, 0.5, 1.66, col);
    box(b, x, 1.66, 0, w + 0.1, 0.1, 1.62, col);
    if (taxi) box(b, x, 1.76, 0, 0.3, 0.2, 0.5, C.yellow);
    [-0.55, 0.55].forEach((z) => {
      ball(b, 1.88, 0.7, z, 0.15, 0xfff0b0);
      box(b, -1.92, 0.6, z, 0.04, 0.16, 0.28, C.red);
    });
    box(b, 1.9, 0.42, 0, 0.06, 0.14, 0.6, C.white);
    return b;
  }

  /* ---------- vehicles anyone can take ---------- */
  const rides = [];
  const park = (kind, model, x, z, h) => {
    const g = new THREE.Group(),
      tilt = new THREE.Group();
    tilt.add(model.build(toon, ink));
    if (kind === "scooter") tilt.children[0].scale.setScalar(1.28);
    g.add(tilt);
    scene.add(g);
    rides.push({ kind, spec: RIDES[kind], g, tilt, home: [x, z, h], mover: [0, 0, 1, 1, 1] });
  };
  park("scooter", scooter(0xe2452f), -10.4, 0.1, 0);
  park("scooter", scooter(0x35b3a8), 45.4, 0.05, 0);
  park("scooter", scooter(0xffc928), 107, 0.05, Math.PI);
  park("scooter", scooter(0xf58ab0), -80, 50, 1.57);
  park("scooter", scooter(0x2d6fe0), 246, -60, 2.6);
  park("truck", truck(0x9ad0c2), -46, 0.1, 0);
  park("truck", truck(0xf29a3a), 158, 10.8, Math.PI);
  park("boat", boat(), -108.2, -34, 1.57);
  {
    let z = 124,
      x = 512;
    while (surface(96, z) > SEA - 1.6) z++;
    while (surface(x, 40) > SEA - 1.6) x++;
    park("boat", boat(), 96, z, -1.57);
    park("boat", boat(), x, 40, 0);
  } // moored just off the beach
  park("car", roadster(0xe2452f), 121, 1.1, 0);
  park("car", roadster(0x2d6fe0), 290.4, 15, 1.57);
  park("car", roadster(0xffc928), 391, 9.5, 0);
  park("scooter", scooter(0xfbfcff), 350.6, 60, 1.57);
  park("scooter", scooter(0x7d5f9c), -194.6, 26, 1.57);
  rides.forEach((v) => addGlow(v.spec.len * 0.55, v.spec.h * 0.6, 0, 2.6, v.tilt)); // headlamps, lit after dark with the street
  const floorAt = (v, x, z) => (v.spec.water ? SEA + 0.02 : surface(x, z));
  const reset = (v) => {
    const [x, z, h] = v.home;
    Object.assign(v, {
      x,
      z,
      h,
      y: floorAt(v, x, z),
      vx: 0,
      vz: 0,
      vy: 0,
      st: 0,
      charge: 0,
      boost: 0,
      climb: 0,
      air: 0,
      pitch: 0,
      roll: 0,
      show: null,
      awake: true,
    });
  };

  // keep a round body out of the walls; returns how hard it hit
  function collide(o, r, step = 0.36) {
    let hit = 0;
    const out = (nx, nz, d) => {
      o.x += nx * d;
      o.z += nz * d;
      const v = o.vx * nx + o.vz * nz;
      if (v < 0) {
        hit = Math.max(hit, -v);
        o.vx -= nx * v * 1.25;
        o.vz -= nz * v * 1.25;
      }
    };
    for (const [x, z, w, d, h] of solid) {
      if (o.y >= h - step || Math.abs(o.x - x) > w / 2 + r || Math.abs(o.z - z) > d / 2 + r) continue;
      const qx = clamp(o.x, x - w / 2, x + w / 2),
        qz = clamp(o.z, z - d / 2, z + d / 2),
        dx = o.x - qx,
        dz = o.z - qz,
        m = Math.hypot(dx, dz);
      if (m > r) continue;
      if (m > 0.001) out(dx / m, dz / m, r - m);
      else {
        const ox = w / 2 - Math.abs(o.x - x),
          oz = d / 2 - Math.abs(o.z - z);
        ox < oz ? out(Math.sign(o.x - x) || 1, 0, ox + r) : out(0, Math.sign(o.z - z) || 1, oz + r);
      }
    }
    return hit;
  }

  let shake = 0;
  function simulate(v, gas, turn, drift, dt) {
    const s = v.spec,
      c = Math.cos(v.h),
      n = Math.sin(v.h);
    let f = v.vx * c - v.vz * n,
      side = v.vx * n + v.vz * c;
    if (!v.air) {
      if (gas > 0) f += (f < 0 ? 24 : s.acc * Math.max(0, 1 - f / s.top)) * gas * dt;
      else if (gas < 0) f += (f > 0 ? 24 : s.acc * 0.6 * Math.max(0, 1 + f / (s.top * 0.35))) * gas * dt;
      f *= Math.exp(-dt * (gas ? 0.12 : v === ride ? 0.8 : 2.4));
      side *= Math.exp(-dt * (drift ? 1.5 : s.grip));
      if (drift) f *= Math.exp(-dt * 0.4);
      // hold a slide, then let go: it pays back as a push
      if (drift && Math.abs(side) > 1.8 && f > 5) v.charge = Math.min(1.4, v.charge + dt);
      else if (!drift) {
        if (v.charge > 0.45) {
          v.boost = 0.35 + v.charge * 0.5;
          if (v === ride) {
            sound("boost");
            shake = Math.max(shake, 0.1);
          }
        }
        v.charge = 0;
      }
      if (v.boost > 0) {
        v.boost -= dt;
        if (f < s.top * 1.35) f += 30 * dt;
      } else if (f > s.top) f -= (f - s.top) * 1.1 * dt;
    }
    v.st = lerp(v.st, turn, ease(9, dt));
    v.h -=
      ((v.st * s.turn * (s.water && Math.abs(f) < 2 ? 0.4 * Math.sign(gas || f) : clamp(f / 5, -1, 1))) /
        (1 + Math.abs(f) / 30)) *
      (drift ? 1.45 : 1) *
      (v.air ? 0.35 : 1) *
      dt;
    v.vx = f * c + side * n;
    v.vz = -f * n + side * c;
    const x0 = v.x,
      z0 = v.z;
    v.x += v.vx * dt;
    v.z += v.vz * dt;
    // too steep to climb, dry land for a boat, or open sea for wheels
    const no = (x, z) => (s.water ? surface(x, z) > SEA - 0.7 : surface(x, z) > v.y + 0.55);
    let bump = 0;
    if (no(v.x, v.z)) {
      bump = Math.hypot(v.vx, v.vz);
      if (!no(v.x, z0)) {
        v.z = z0;
        bump = Math.abs(v.vz);
        v.vz *= -0.25;
      } else if (!no(x0, v.z)) {
        v.x = x0;
        bump = Math.abs(v.vx);
        v.vx *= -0.25;
      } else {
        v.x = x0;
        v.z = z0;
        v.vx *= -0.25;
        v.vz *= -0.25;
      }
    }
    if (s.water && (bump || no(v.x + v.vx * 0.4, v.z + v.vz * 0.4))) {
      // the shallows ease a boat back out and bring its bow round to open water
      const e = 3,
        gx = surface(v.x - e, v.z) - surface(v.x + e, v.z),
        gz = surface(v.x, v.z - e) - surface(v.x, v.z + e),
        m = Math.hypot(gx, gz);
      if (m > 0.01) {
        v.vx += (gx / m) * 9 * dt;
        v.vz += (gz / m) * 9 * dt;
        if (v === ride && gas > 0) v.h += clamp(away(Math.atan2(-gz, gx), v.h), -1, 1) * 1.8 * dt;
      }
    }
    bump = Math.max(bump, collide(v, s.r));
    for (const w of rides)
      if (w !== v) {
        const dx = v.x - w.x,
          dz = v.z - w.z,
          m = Math.hypot(dx, dz) || 1,
          o = s.r + w.spec.r - m;
        if (o > 0 && Math.abs(v.y - w.y) < 1.6) {
          const nx = dx / m,
            nz = dz / m,
            q = (v.vx - w.vx) * nx + (v.vz - w.vz) * nz;
          v.x += nx * o * 0.5;
          v.z += nz * o * 0.5;
          w.x -= nx * o * 0.5;
          w.z -= nz * o * 0.5;
          w.awake = true;
          if (q < 0) {
            bump = Math.max(bump, -q * 0.6);
            v.vx -= nx * q * 0.7;
            v.vz -= nz * q * 0.7;
            w.vx += nx * q * 0.7;
            w.vz += nz * q * 0.7;
          }
        }
      }
    // the ground: follow it, or leave it at the top of a rise
    const g = floorAt(v, v.x, v.z);
    if (v.air) {
      v.vy -= 21 * dt;
      v.y += v.vy * dt;
      v.air += dt;
      if (v.y <= g) {
        if (v === ride) {
          if (v.air > 0.55) say("air", v.air);
          if (v.vy < -6) {
            sound("land");
            shake = Math.min(0.3, -v.vy * 0.02);
            spray(6, !!s.water, v.x, g + 0.1, v.z);
          }
        }
        v.y = g;
        v.air = 0;
        v.climb = 0;
      }
    } else if (g < v.y - 0.24) {
      v.air = dt;
      v.vy = clamp(v.climb, 0, 9);
      v.y += v.vy * dt;
    } else {
      v.climb = lerp(v.climb, (g - v.y) / dt, ease(20, dt));
      v.y = g;
    }
    v.f = f;
    v.side = side;
    v.awake = v === ride || v.air || Math.hypot(v.vx, v.vz) > 0.05;
    return bump;
  }
  function pose(v, t, dt) {
    const c = Math.cos(v.h),
      n = Math.sin(v.h),
      w = v.spec.water,
      k = v.spec.len * 0.4,
      f = v.f || 0;
    const up = v.air
      ? clamp(v.vy * 0.05, -0.5, 0.5)
      : w
        ? clamp(f * 0.012, 0, 0.2) + Math.sin(t * 1.7 + v.home[0]) * 0.03
        : Math.atan2(surface(v.x + c * k, v.z - n * k) - surface(v.x - c * k, v.z + n * k), 2 * k);
    const lean = v.kind === "truck" || v.kind === "car" ? -0.005 : w ? 0.012 : 0.024;
    v.pitch = lerp(v.pitch, clamp(up, -0.6, 0.6), ease(12, dt));
    v.roll = lerp(v.roll, v.st * lean * f + (w ? Math.sin(t * 1.3 + v.home[0]) * 0.03 : 0), ease(9, dt));
    v.show = v.show === null || v.air ? v.y : lerp(v.show, v.y, ease(20, dt));
    if (Math.abs(v.show - v.y) > 0.5) v.show = v.y;
    v.g.position.set(v.x, v.show + (w ? Math.sin(t * 1.9 + v.home[0]) * 0.05 : 0), v.z);
    v.g.rotation.y = v.h;
    v.tilt.rotation.z = v.pitch;
    v.tilt.rotation.x = v.roll;
    const a = Math.abs(c),
      b = Math.abs(n),
      m = v.mover;
    m[0] = v.x;
    m[1] = v.z;
    m[2] = v.spec.len * a + v.spec.wide * b;
    m[3] = v.spec.len * b + v.spec.wide * a;
    m[4] = v.y + v.spec.h;
  }

  /* ---------- traffic: circuits of the town and downtown, keeping left, braking if it can ---------- */
  const PAINT = [0xe2452f, 0x3f9a80, 0xffc928, 0x4c8fe0, 0xf58ab0, 0x8a93b0],
    fleet = PAINT.map((c, i) => closed(c, i === 1 || i === 2).build(toon, ink)),
    HALF = 1.9,
    P2 = [0, 0],
    Q2 = [0, 0];
  // [circuit, how far along it to start]. The two long ones run past the shops.
  const cars = [
    [0, 120],
    [0, 330],
    [0, 520],
    [0, 760],
    [0, 1080],
    [1, 60],
    [1, 300],
    [1, 560],
    [1, 820],
    [1, 1160],
    [2, 40],
    [2, 210],
    [3, 120],
    [3, 260],
    [4, 60],
    [5, 190],
    [5, 20],
  ].map(([l, s], i) => {
    const g = fleet[i % 6].clone();
    scene.add(g);
    return {
      g,
      loop: LOOPS[l],
      id: i,
      start: s,
      s,
      x: 0,
      y: 0,
      z: 0,
      h: 0,
      max: 9.5 + (i % 4) * 1.5,
      v: 9,
      vx: 0,
      vz: 0,
      stun: 0,
      wait: 0,
      honk: 0,
      rock: 0,
      slip: 0,
      mover: [0, 0, 3.8, 1.7, 1.76],
    };
  });
  const place = (c) => {
    c.loop.at(c.s, P2);
    c.loop.at(c.s + 1.6, Q2);
    const dx = Q2[0] - P2[0],
      dz = Q2[1] - P2[1],
      m = Math.hypot(dx, dz) || 1;
    c.h = Math.atan2(-dz, dx);
    c.x = P2[0] + (dz / m) * 1.75;
    c.z = P2[1] - (dx / m) * 1.75;
  };
  function traffic(dt) {
    for (const c of cars) {
      const co = Math.cos(c.h),
        si = Math.sin(c.h);
      let gap = 99,
        me2 = false;
      const look = (x, z, half, mine) => {
        const dx = x - c.x,
          dz = z - c.z;
        if (Math.abs(dx) > 20 || Math.abs(dz) > 20) return;
        const d = dx * co - dz * si - HALF - half,
          e = dx * si + dz * co;
        if (d > -1 && d < gap && Math.abs(e) < 1.25 + half * 0.4) {
          gap = d;
          me2 = !!mine;
        }
      };
      if (me.y < 1.5 && !me.down) look(me.x, me.z, ride ? ride.spec.r : 0.3, true);
      if (c.slip <= 0)
        for (const o of cars) {
          if (o === c || Math.abs(o.x - c.x) > 24 || Math.abs(o.z - c.z) > 24) continue;
          const same = Math.cos(o.h - c.h);
          if (same < -0.5) continue;
          look(o.x, o.z, same > 0.7 ? HALF : 1.2);
          if (o.id > c.id) continue;
          // where both will be shortly: the later one in line gives way at a junction
          for (let q = 0; q < 2; q += 0.33) {
            c.loop.at(c.s + Math.max(c.v, 3) * q, P2);
            o.loop.at(o.s + o.v * q, Q2);
            if (Math.hypot(P2[0] - Q2[0], P2[1] - Q2[1]) < 4.6) {
              const d = (o.x - c.x) * co - (o.z - c.z) * si;
              if (d > -3.5) gap = Math.min(gap, q < 0.5 ? 0 : 2 + q * 2);
              break;
            }
          }
        }
      for (const v of rides) if (v !== ride && !v.spec.water && v.y < 1) look(v.x, v.z, v.spec.r);
      c.stun -= dt;
      c.honk -= dt;
      c.slip -= dt;
      const bend = Math.abs(away(c.h, c.last ?? c.h)) / (dt || 0.016);
      c.last = c.h;
      const go = c.stun > 0 ? 0 : clamp((gap - 1.4) * 1.25, 0, bend > 0.15 ? 6.5 : c.max);
      c.v = go > c.v ? Math.min(go, c.v + 5 * dt) : Math.max(go, c.v - 11 * dt); // brakes are only so good: step out late and it hits
      if (gap < 9 && me2 && c.honk < 0) {
        sound("horn");
        c.honk = 2.2;
      }
      c.wait = c.v < 0.3 && c.stun < 0 ? c.wait + dt : 0;
      if (c.wait > 2.5)
        for (const v of rides)
          if (v !== ride && Math.hypot(v.z - c.z, v.x - c.x) < 5) {
            const e = (v.x - c.x) * si + (v.z - c.z) * co > 0 ? 1 : -1;
            v.vx += si * e * 9 * dt;
            v.vz += co * e * 9 * dt;
            v.awake = true;
          } // shoves an abandoned scooter aside
      if (c.wait > 5) {
        c.slip = 4;
        c.wait = 0;
      } // two cars politely blocking each other: one squeezes by
      c.s += c.v * dt;
      place(c);
      c.vx = co * c.v;
      c.vz = -si * c.v;
      c.rock = lerp(c.rock, 0, ease(5, dt));
      c.g.position.set(c.x, c.x > -150 && c.x < 270 && Math.abs(c.z - 4.6) < 4 ? 0 : -0.05, c.z);
      c.g.rotation.set(Math.sin(c.rock * 14) * c.rock * 0.14, c.h, 0, "YXZ");
      c.g.visible = near(c, 170);
      const a = Math.abs(co),
        b = Math.abs(si),
        q = c.mover;
      q[0] = c.x;
      q[1] = c.z;
      q[2] = 3.8 * a + 1.7 * b;
      q[3] = 3.8 * b + 1.7 * a;
      if (!near(c, 6)) continue;
      const r = ride ? ride.spec.r : 0.34,
        X = me.x - c.x,
        Z = me.z - c.z,
        fx = X * co - Z * si,
        fz = X * si + Z * co,
        ox = HALF + r - Math.abs(fx),
        oz = 0.85 + r - Math.abs(fz);
      if (ox <= 0 || oz <= 0 || me.y > 1.4) continue;
      const turn = (f, e) => [f * co + e * si, -f * si + e * co]; // out of the car's frame
      if (ride) {
        const v = ride;
        let f = v.vx * co - v.vz * si,
          e = v.vx * si + v.vz * co;
        const rel = Math.hypot(f - c.v, e),
          sx = Math.sign(fx) || 1,
          sz = Math.sign(fz) || 1,
          [px, pz] = ox < oz ? turn(sx * ox, 0) : turn(0, sz * oz);
        v.x += px;
        v.z += pz;
        if (ox < oz) {
          if ((f - c.v) * sx < 0) f = c.v * 0.9 - (f - c.v) * 0.35;
        } else if (e * sz < 0) e *= -0.35;
        [v.vx, v.vz] = turn(f, e);
        me.x = v.x;
        me.z = v.z;
        if (rel > 3) {
          c.stun = 1.6;
          c.rock = 1;
          c.v *= 0.3;
          crash(rel, v);
        }
      } else if (!me.down && !me.safe && c.v > 3.5) {
        c.stun = 1.8;
        c.rock = 0.6;
        const [vx, vz] = turn(c.v * 0.95, (Math.sign(fz) || 1) * 3.4);
        knockCat(vx, vz, 8.5);
        say("hit");
      }
    }
  }

  /* ---------- things to knock over ---------- */
  const things = [];
  {
    const q = (o, ...f) => {
      const b = new Batch();
      f.forEach((k) => k(b));
      return Object.assign(o, { mesh: b.build(toon, ink) });
    };
    const KIND = {
      cone: q(
        { r: 0.24, h: 0.36, bounce: 0.3 },
        (b) => b.add(CONE, 0xff7a2a, M(0, 0.04, 0, 0, 0, 0, 0.24, 0.68, 0.24)),
        (b) => b.add(CYL, C.white, M(0, 0.02, 0, 0, 0, 0, 0.145, 0.13, 0.145)),
        (b) => box(b, 0, -0.36, 0, 0.56, 0.07, 0.56, 0xff7a2a),
      ),
      crate: q(
        { r: 0.36, h: 0.36, bounce: 0.2, cube: true },
        (b) => box(b, 0, -0.36, 0, 0.72, 0.72, 0.72, 0xd9a560),
        (b) => box(b, 0, -0.37, 0, 0.16, 0.74, 0.74, 0xf0d9a8),
      ),
      bin: q(
        { r: 0.27, h: 0.4, bounce: 0.35 },
        (b) => cyl(b, 0, -0.4, 0, 0.27, 0.72, 0x4c8fe0),
        (b) => cyl(b, 0, 0.32, 0, 0.31, 0.08, 0x2d6fe0),
      ),
      ball: q(
        { r: 0.42, h: 0.42, bounce: 0.72, round: true },
        (b) => ball(b, 0, 0, 0, 0.42, C.white),
        (b) => ball(b, 0, 0.1, 0, 0.4, C.red, 0.9),
        (b) => ball(b, 0, -0.1, 0, 0.4, 0x2d6fe0, 0.9),
      ),
    };
    const put = (k, x, z, lift = 0) => {
      const q = KIND[k],
        m = q.mesh.clone();
      scene.add(m);
      things.push({
        ...q,
        m,
        home: [x, z, lift],
        x,
        y: 0,
        z,
        vx: 0,
        vy: 0,
        vz: 0,
        spin: new THREE.Vector3(),
        awake: false,
      });
    };
    const clear = (x, z) =>
      !solid.some(([a, b, w, d]) => Math.abs(x - a) < w / 2 + 0.5 && Math.abs(z - b) < d / 2 + 0.5);
    [
      [-9, 9.6],
      [-7.6, 9.6],
      [-6.2, 9.6],
      [19.6, 9.5],
      [34.6, 9.7],
      [59, 9.5],
      [84, 9.6],
      [116, 9.6],
      [117.4, 9.6],
      [140, 0.1],
      [141.4, 0.1],
      [142.8, 0.1],
      [-52, 0.1],
      [-53.4, 0.1],
      [-54.8, 0.1],
    ].forEach(([x, z]) => clear(x, z) && put("cone", x, z));
    [
      [-30.6, 9.6],
      [13.2, 9.6],
      [48, 9.6],
      [72, 9.6],
      [95, 9.7],
      [30.4, 0],
      [111.2, 0],
      [150, 0],
    ].forEach(([x, z]) => clear(x, z) && put("bin", x, z));
    // stacks to drive through, past the end of each ramp
    [
      [-119, 10.4],
      [216, 10.4],
      [-56, 60],
    ].forEach(([x, z]) => {
      for (let l = 0; l < 3; l++)
        for (let i = 0; i < 3 - l; i++) put("crate", x, z + (i - (2 - l) / 2) * 0.78, l * 0.73);
    });
    [
      [62, 113],
      [72, 115],
      [-24, 115],
      [144, 114],
      [-100, 16],
      [26, 22],
      [-22, 10.4],
    ].forEach(([x, z]) => clear(x, z) && put("ball", x, z));
  }
  const rest = (o) => {
    const [x, z, lift] = o.home;
    Object.assign(o, { x, z, y: surface(x, z) + o.h + lift, vx: 0, vy: 0, vz: 0, awake: false, touched: false });
    o.m.quaternion.identity();
    o.m.rotation.y = o.round ? 0 : x % 1;
    o.m.position.set(o.x, o.y, o.z);
  };
  const Q = new THREE.Quaternion(),
    V = new THREE.Vector3(),
    U = new THREE.Vector3(),
    Y = new THREE.Vector3(0, 1, 0);
  function knock(o, dx, dz, m, vx, vz, heavy) {
    const nx = dx / (m || 1),
      nz = dz / (m || 1),
      v = Math.max(0, (vx - o.vx) * nx + (vz - o.vz) * nz);
    if (v < 0.3) return 0;
    const k = heavy ? 1.25 : 1.05;
    o.vx += nx * v * k + vx * 0.15;
    o.vz += nz * v * k + vz * 0.15;
    o.vy = Math.max(o.vy, v * (heavy ? 0.34 : 0.22));
    o.spin.set(-nz, (Math.random() - 0.5) * 0.6, nx).multiplyScalar(-Math.min(14, v * 1.3));
    o.awake = o.touched = true;
    return v;
  }
  function tumble(dt) {
    const mx = ride ? ride.vx : me.vx,
      mz = ride ? ride.vz : me.vz,
      r = ride ? ride.spec.r : 0.42;
    for (const o of things) {
      o.m.visible = near(o, 80);
      if (!o.m.visible && !o.awake) continue;
      if (near(o, 3) && Math.abs(me.y + 0.4 - o.y) < o.h + 0.8) {
        const dx = o.x - me.x,
          dz = o.z - me.z,
          m = Math.hypot(dx, dz),
          over = r + o.r - m;
        if (over > 0) {
          const v = knock(o, dx, dz, m, mx, mz, !!ride);
          o.x += (dx / (m || 1)) * over;
          o.z += (dz / (m || 1)) * over;
          if (v > 2) sound("bonk");
          if (ride) {
            ride.vx *= 0.985;
            ride.vz *= 0.985;
          }
        }
      }
      if (!o.awake) continue;
      for (const p of things)
        if (p !== o && Math.abs(p.x - o.x) < 1 && Math.abs(p.z - o.z) < 1) {
          const dx = p.x - o.x,
            dy = p.y - o.y,
            dz = p.z - o.z,
            m = Math.hypot(dx, dy, dz) || 1,
            over = o.r + p.r - m;
          if (over > 0.02) {
            p.awake = p.touched = true;
            const k = Math.min(over, 0.08) * 0.5;
            o.x -= (dx / m) * k;
            o.z -= (dz / m) * k;
            p.x += (dx / m) * k;
            p.y += Math.max(0, (dy / m) * k);
            p.z += (dz / m) * k;
            const v = ((o.vx - p.vx) * dx + (o.vy - p.vy) * dy + (o.vz - p.vz) * dz) / m;
            if (v > 0.2) {
              o.vx -= (dx / m) * v * 0.5;
              o.vz -= (dz / m) * v * 0.5;
              p.vx += (dx / m) * v * 0.6;
              p.vy += Math.max(0, (dy / m) * v * 0.4);
              p.vz += (dz / m) * v * 0.6;
              p.spin.set(p.vz, 0, -p.vx).multiplyScalar(1.4);
            }
          }
        }
      o.vy -= 19 * dt;
      o.x += o.vx * dt;
      o.y += o.vy * dt;
      o.z += o.vz * dt;
      const flat = { x: o.x, y: o.y - o.h, z: o.z, vx: o.vx, vz: o.vz };
      collide(flat, o.r, 0.1);
      o.x = flat.x;
      o.z = flat.z;
      o.vx = flat.vx;
      o.vz = flat.vz;
      const sea = surface(o.x, o.z) < SEA,
        g = Math.max(surface(o.x, o.z), SEA - 0.1);
      U.copy(Y).applyQuaternion(o.m.quaternion);
      const low = o.round ? o.r : o.cube ? o.h : lerp(o.r, o.h, Math.abs(U.y));
      let still = false;
      if (o.y <= g + low) {
        o.y = lerp(o.y, g + low, 0.5);
        if (o.y < g + low - 0.1) o.y = g + low - 0.1;
        if (o.vy < -1.5) {
          o.vy *= -o.bounce;
          o.spin.multiplyScalar(0.7);
        } else o.vy = 0;
        const k = Math.exp(-dt * (o.round ? 0.7 : sea ? 1.5 : 3.2));
        o.vx *= k;
        o.vz *= k;
        const sp = Math.hypot(o.vx, o.vz);
        if (o.round) o.spin.set(o.vz, 0, -o.vx).divideScalar(o.r);
        else {
          // come to rest on a face, never on an edge
          o.spin.multiplyScalar(Math.exp(-dt * 5));
          if (sp < 3) {
            if (o.cube) {
              V.copy(U);
              let best = -2;
              for (const a of [
                [1, 0, 0],
                [-1, 0, 0],
                [0, 1, 0],
                [0, -1, 0],
                [0, 0, 1],
                [0, 0, -1],
              ]) {
                U.set(...a).applyQuaternion(o.m.quaternion);
                if (U.y > best) {
                  best = U.y;
                  V.copy(U);
                }
              }
              Q.setFromUnitVectors(V, Y);
            } else {
              V.copy(U);
              if (U.y > 0.8) U.copy(Y);
              else {
                U.y = 0;
                U.normalize();
              }
              Q.setFromUnitVectors(V, U);
            }
            Q.multiply(o.m.quaternion);
            o.m.quaternion.slerp(Q, ease(9, dt));
            still = sp < 0.06 && o.m.quaternion.angleTo(Q) < 0.02;
          }
        }
        if (o.round) still = sp < 0.05;
      }
      const w = o.spin.length();
      if (w > 0.01) {
        Q.setFromAxisAngle(V.copy(o.spin).divideScalar(w), w * dt);
        o.m.quaternion.premultiply(Q);
      }
      o.m.position.set(o.x, o.y, o.z);
      if (still && Math.abs(o.y - g - low) < 0.02) {
        o.awake = false;
        o.vx = o.vz = o.vy = 0;
        o.spin.set(0, 0, 0);
      }
      if (o.touched && !near(o, 95)) rest(o); // tidied up once you are far away
    }
  }

  /* people: brushed aside on foot, bowled over by anything faster, and always up again */
  function people(dt) {
    for (const f of folk) {
      if (f.safe > 0) f.safe -= dt;
      if (f.fall || f.kind === "sleep" || f.k || !near(f, 5) || Math.abs(me.y - f.y) > 1.6) continue;
      const vx = ride ? ride.vx : me.vx,
        vz = ride ? ride.vz : me.vz,
        sp = Math.hypot(vx, vz),
        r = ride ? ride.spec.r + 0.65 : 0.76,
        dx = f.x - me.x,
        dz = f.z - me.z,
        m = Math.hypot(dx, dz) || 0.01;
      if (m > r) continue;
      const into = (vx * dx + vz * dz) / m;
      if (into > (ride ? 3.5 : 9.5) && !(f.safe > 0)) {
        f.fall = {
          t: 0,
          vx: vx * 0.7 + (dx / m) * 2,
          vz: vz * 0.7 + (dz / m) * 2,
          vy: clamp(sp * 0.38, 2.5, 7),
          x: 0,
          y: 0,
          z: 0,
        };
        if (f.solid) f.solid[4] = -99;
        sound("bonk");
        say("sorry");
        if (ride) {
          ride.vx *= 0.8;
          ride.vz *= 0.8;
        }
      } else if (f.a !== undefined) {
        const o = ride || me;
        o.x -= (dx / m) * (r - m);
        o.z -= (dz / m) * (r - m);
      }
    }
    for (const f of folk)
      if (f.fall) {
        const o = f.fall;
        o.t += dt;
        const base = f.kind === "bike" ? 0.42 : 0,
          g = surface(f.x + o.x, f.z + o.z) - f.y + base;
        if (o.t < 2.3) {
          const p = { x: f.x + o.x + o.vx * dt, y: f.y + o.y, z: f.z + o.z + o.vz * dt, vx: o.vx, vz: o.vz };
          collide(p, 0.35);
          o.x = p.x - f.x;
          o.z = p.z - f.z;
          o.vx = p.vx;
          o.vz = p.vz;
          o.vy -= 20 * dt;
          o.y += o.vy * dt;
          if (o.y < g) {
            o.y = g;
            o.vy *= -0.25;
            const k = Math.exp(-dt * 5);
            o.vx *= k;
            o.vz *= k;
          }
        } else {
          const k = ease(3.5, dt);
          o.x -= o.x * k;
          o.z -= o.z * k;
          o.y = lerp(o.y, surface(f.x + o.x, f.z + o.z) - f.y + base, ease(12, dt));
        }
        const tip = o.t < 0.35 ? o.t / 0.35 : o.t < 1.9 ? 1 : Math.max(0, 1 - (o.t - 1.9) / 0.4);
        f.g.position.set(f.x + o.x, f.y + o.y + tip * 0.24, f.z + o.z);
        f.g.rotation.set(-tip * 1.5, f.turn || 0, 0, "YXZ");
        f.g.visible = true;
        f.limbs?.forEach(
          (l, i) =>
            (l.rotation.x =
              o.t < 1.9 ? Math.sin(o.t * 13 + i * 3) * 0.5 * tip : Math.sin(o.t * 11 + i * Math.PI) * 0.5),
        );
        if (o.t > 2.3 && Math.hypot(o.x, o.z) < 0.08) {
          f.fall = null;
          f.safe = 1.5;
          f.g.rotation.set(0, f.turn || 0, 0);
          if (f.solid) f.solid[4] = f.y + 4;
        }
      }
  }

  /* ---------- getting on and off ---------- */
  let ride = null,
    close = null;
  const board = (v) => {
    ride = v;
    v.awake = true;
    Object.assign(me, { ride: v, x: v.x, z: v.z, y: v.y, vx: 0, vz: 0, vy: 0, ground: true, swim: false, look: 0 });
    sound("mount");
  };
  function leave(thrown) {
    const v = ride;
    if (!v) return;
    ride = me.ride = null;
    const n = Math.sin(v.h),
      c = Math.cos(v.h),
      d = v.spec.wide / 2 + 0.6;
    const free = (s) => {
        const x = v.x - n * d * s,
          z = v.z - c * d * s;
        return (
          !solid.some(
            ([a, b, w, e, h]) => v.y < h - 0.3 && Math.abs(x - a) < w / 2 + 0.36 && Math.abs(z - b) < e / 2 + 0.36,
          ) && Math.abs(surface(x, z) - v.y) < 0.6
        );
      },
      s = free(1) || !free(-1) ? 1 : -1;
    if (thrown) {
      me.y = v.y + 0.9;
      return;
    }
    me.x = v.x - n * d * s;
    me.z = v.z - c * d * s;
    me.y = Math.max(v.y, surface(me.x, me.z)) + 0.1;
    me.vy = 0;
    me.face = me.aim = v.h;
    const sp = Math.hypot(v.vx, v.vz);
    me.vx = v.vx;
    me.vz = v.vz;
    if (sp > 8) knockCat(v.vx * 0.7, v.vz * 0.7, 4);
    sound("mount");
  }
  function crash(speed, v) {
    sound("crash");
    shake = Math.min(0.45, speed * 0.022);
    spray(8, false, v.x, v.y + 0.5, v.z);
    if (speed > v.spec.thrown && !me.safe) {
      const x = v.vx,
        z = v.vz;
      leave(true);
      knockCat(x * 0.5 - Math.sign(x) * 2, z * 0.5 - Math.sign(z) * 2, 9);
      say("hit");
    }
  }
  const use = () => {
    if (me.down) return;
    if (ride) leave();
    else if (close) board(close);
  };

  /* ---------- the delivery round ---------- */
  const ringMat = new THREE.MeshBasicMaterial({
      color: 0xffc928,
      transparent: true,
      opacity: 0.9,
      side: THREE.DoubleSide,
      depthWrite: false,
      fog: false,
    }),
    beamMat = new THREE.ShaderMaterial({
      transparent: true,
      depthWrite: false,
      side: THREE.DoubleSide,
      vertexShader:
        "varying float h; void main(){ h = position.y + .5; gl_Position = projectionMatrix*modelViewMatrix*vec4(position, 1.); }",
      fragmentShader: "varying float h; void main(){ gl_FragColor = vec4(1., .82, .2, .42*pow(1. - h, 1.6)); }",
    });
  const mark = new THREE.Group(),
    hoop = new THREE.Mesh(new THREE.TorusGeometry(2.2, 0.1, 6, 36), ringMat),
    beam = new THREE.Mesh(new THREE.CylinderGeometry(2.1, 2.1, 1, 28, 1, true), beamMat);
  hoop.rotation.x = Math.PI / 2;
  hoop.position.y = 0.25;
  beam.scale.y = 22;
  beam.position.y = 11;
  // the same light, faint, over whatever stands in front of it: the way is never lost behind a block
  const ghostMat = beamMat.clone();
  ghostMat.depthTest = false;
  ghostMat.uniforms.k = { value: 0.16 };
  ghostMat.fragmentShader = "uniform float k; " + beamMat.fragmentShader.replace(".42*", "k*");
  const ghost = new THREE.Mesh(beam.geometry, ghostMat);
  ghost.scale.y = 40;
  ghost.position.y = 20;
  mark.add(hoop, beam, ghost);
  scene.add(mark);
  // an arrow on the ground beside the cat, shown while the light is off to the side or behind
  const arrow = new THREE.Group();
  {
    const head = (k, c, y) => {
      const s = new THREE.Shape();
      s.moveTo(0.75 + k, 0);
      s.lineTo(-0.5 - k * 0.9, 0.62 + k * 1.3);
      s.lineTo(-0.2 - k * 0.4, 0);
      s.lineTo(-0.5 - k * 0.9, -0.62 - k * 1.3);
      s.closePath();
      const m = new THREE.Mesh(
        new THREE.ShapeGeometry(s),
        new THREE.MeshBasicMaterial({ color: c, side: THREE.DoubleSide, fog: false }),
      );
      m.rotation.x = -Math.PI / 2;
      m.position.y = y;
      arrow.add(m);
    };
    head(0.13, C.dark, 0);
    head(0, 0xffc928, 0.03);
    arrow.visible = false;
    scene.add(arrow);
  }
  const BASE = { x: 3, z: 0.2, key: "base" },
    STATION = { x: 128, z: 1.4, key: "station" },
    FAR = [
      { x: -84, z: 74, key: "gate" },
      { x: 247, z: -66, key: "light" },
      { x: -112, z: -17, key: "pier" },
      { x: 375, z: -6, key: "tower" },
      { x: 324, z: 80, key: "park" },
      { x: 435, z: 74, key: "wheel" },
    ];
  /* first the round: six parcels for six shops, no clock. Then the station. After that, timed errands all over the island. */
  const job = { stage: "round", count: 0, on: false, left: 0, streak: 0, cash: 0, to: BASE, last: null, time: 0 };
  const setMark = (p) => {
    job.to = p;
    mark.position.set(p.x, surface(p.x, p.z), p.z);
  };
  function next() {
    const far = job.streak % 4 === 3,
      pool = (far ? FAR : shops).filter((p) => p !== job.last),
      p = pool[Math.floor(Math.random() * pool.length)];
    const d = Math.hypot(p.x - me.x, p.z - me.z);
    job.on = true;
    job.pay = Math.round(300 + d * 8);
    job.left = Math.max(14, 11 + d / (8.5 + Math.min(4, job.streak * 0.4)));
    job.last = p;
    setMark(p);
  }
  const aim = () => {
    const i = courier.next;
    setMark(i < 0 ? STATION : { x: courier.shops[i].door, z: 0.5, key: i });
  };
  let since = 0, // seconds since the round began on screen
    wrong = 0, // seconds spent waiting at a shop whose turn has not come
    glad = null,
    gladT = 0;
  /* whoever stands outside a shop is glad when it opens: they turn to the cat and hop */
  const calm = () => {
    if (glad) Object.assign(glad, { y: glad.floor, ry: glad.faced });
    glad = null;
  };
  const delight = (x) => {
    calm();
    glad = folk.find((f) => f.kind === "stand" && Math.abs(f.x - x) < 6 && f.z < 1 && f.z > -2) || null;
    if (glad) Object.assign(glad, { floor: glad.y, faced: glad.ry });
    gladT = 0;
  };
  function errands(dt, t) {
    const far = Math.hypot(job.to.x - me.x, job.to.z - me.z),
      round = job.stage !== "bonus";
    if (!reduce) hoop.scale.setScalar(1 + Math.sin(t * 4) * 0.05);
    ghost.visible = far > 14; // up close the plain light is plenty
    arrow.visible = far > 7 && !me.inside && !me.down && !me.swim && (round || job.on);
    ghostMat.uniforms.k.value = clamp(far / 130, 0.16, 0.75); // stronger the further there is to go
    ghost.scale.x = ghost.scale.z = 1 + far * 0.008;
    if (arrow.visible) {
      // it sits at the cat's side when the light is behind, clear of the buttons along the bottom
      const to = Math.atan2(me.z - job.to.z, job.to.x - me.x),
        turn = away(to, me.yaw),
        off = Math.abs(turn),
        at = me.yaw + clamp(turn, -1.75, 1.75),
        r = (ride ? ride.spec.len * 0.5 + 0.8 : 1.7) + (reduce ? 0 : Math.sin(t * 5) * 0.12),
        x = me.x + Math.cos(at) * r,
        z = me.z - Math.sin(at) * r;
      arrow.position.set(x, Math.max(surface(x, z), me.y, SEA) + 0.12, z);
      arrow.rotation.y = to;
      arrow.scale.setScalar(clamp((off - 0.2) * 5, 0.001, 1));
    }
    if (glad && !glad.fall) {
      gladT += dt;
      glad.ry = Math.atan2(me.x - glad.x, me.z - glad.z);
      glad.y = glad.floor + (reduce ? 0 : Math.abs(Math.sin(gladT * 7.5)) * 0.62 * Math.max(0, 1 - gladT / 1.7));
      if (gladT > 1.7) calm();
    }
    if (round) {
      if (since < 1.1 && (since += dt) >= 1.1) say("go");
      // the clock waits for the first step, and stops for the map and indoors
      if ((job.time || Math.hypot(me.vx, me.vz) > 0.5) && !me.inside && !chart.open) job.time += dt;
      if (me.down || me.inside) return;
    }
    if (job.stage === "round") {
      if (far > (ride ? 3.8 : 3) || me.y > 2.5) {
        // a closed shop is not a dead end: say where the light is
        const idle = Math.hypot(me.vx, me.vz) < 1.5,
          here = idle && courier.shops.some((s) => !s.done && Math.hypot(me.x - s.door, me.z - 0.5) < 2.4);
        if (!here) wrong = 0;
        else if (wrong < 0.7 && (wrong += dt) >= 0.7) say("later");
        return;
      }
      const key = courier.next,
        n = ++job.count;
      if (n === shops.length) job.stage = "home";
      courier.deliver(key, { x: me.x, y: me.y, z: me.z }, () => {
        delight(shops[key].x);
        say("open", { key, n });
      });
      aim();
      sound("fish");
      onDeliver(n);
      return;
    }
    if (job.stage === "home") {
      if (Math.hypot(me.x - STATION.x, me.z - STATION.z) < 3.2 && me.y < 2.5) {
        job.stage = "bonus";
        calm();
        if (ride) leave();
        setMark(BASE);
        onFinish();
      }
      return;
    }
    if (job.on) {
      job.left -= dt;
      if (job.left <= 0) {
        job.on = false;
        job.streak = 0;
        job.last = null;
        setMark(BASE);
        say("late");
        sound("late");
      }
    }
    if (
      !me.down &&
      !me.inside &&
      Math.hypot(me.x - job.to.x, me.z - job.to.z) < 2.9 &&
      Math.abs(me.y - mark.position.y) < 2.5
    ) {
      if (job.on) {
        job.cash += job.pay;
        job.streak++;
        say("paid", job.pay);
      } else say("start");
      sound("fish");
      next();
    }
  }

  const chart = createMap({ surface, shore, solid, SEA, shops, me, clamp });
  const beacon = new THREE.Mesh(beam.geometry, beamMat.clone());
  beacon.material.fragmentShader = beamMat.fragmentShader.replace("1., .82, .2", "1., .3, .56");
  beacon.scale.set(0.8, 40, 0.8);
  beacon.visible = false;
  scene.add(beacon);

  const all = (on) => {
    rides.forEach((v) => (v.g.visible = on));
    cars.forEach((c) => (c.g.visible = on));
    things.forEach((o) => (o.m.visible = on));
    mark.visible = on;
    arrow.visible = false;
  };
  const movers = [...rides.map((v) => ({ v, box: v.mover })), ...cars.map((v) => ({ v, box: v.mover }))];
  return {
    rides,
    cars,
    things,
    job,
    movers,
    map: chart,
    use,
    leave,
    crash,
    near: () => close,
    get shake() {
      return shake;
    },
    show(on) {
      all(on);
      beacon.visible = false;
      chart.reset();
      ride = me.ride = close = null;
      shake = since = wrong = 0;
      calm();
      if (!on) {
        folk.forEach((f) => {
          if (f.fall) {
            f.fall = null;
            f.g.rotation.set(0, f.turn || 0, 0);
            if (f.solid) f.solid[4] = f.y + 4;
          }
        });
        return;
      }
      rides.forEach((v) => {
        reset(v);
        pose(v, 0, 0.016);
      });
      things.forEach(rest);
      cars.forEach((c) => {
        Object.assign(c, { s: c.start, v: c.max, stun: 0, wait: 0, rock: 0, slip: 0 });
        place(c);
      });
      Object.assign(job, { stage: "round", count: 0, on: false, streak: 0, cash: 0, last: null, time: 0 });
      aim();
    },
    /* gas and turn come from the same stick or keys that walk the cat */
    update(dt, t, gas, turn, drift, fish) {
      shake *= Math.exp(-dt * 7);
      for (const v of rides) {
        const mine = v === ride;
        if (mine || v.awake) {
          // small steps, so nothing fast slips through a wall
          let bump = 0;
          const steps = Math.max(1, Math.ceil((Math.hypot(v.vx, v.vz) * dt) / 0.25));
          for (let i = 0; i < steps; i++)
            bump = Math.max(bump, simulate(v, mine ? gas : 0, mine ? turn : 0, mine && drift, dt / steps));
          if (mine) {
            Object.assign(me, { x: v.x, z: v.z, y: v.y, vx: v.vx, vz: v.vz, ground: !v.air });
            if (bump > 4.5) crash(bump, v);
          }
          if (!v.spec.water && surface(v.x, v.z) < SEA - 0.5) {
            spray(18, true, v.x, SEA, v.z);
            if (ride === v) {
              leave(true);
              me.vy = 7;
              me.ground = false;
              sound("splash");
              say("wet");
            }
            reset(v);
          }
        }
        v.g.visible = near(v, 110);
        pose(v, t, dt);
      }
      traffic(dt);
      people(dt);
      tumble(dt);
      errands(dt, t);
      if (ride && Math.abs(ride.side) > 3.2 && !ride.air && Math.random() < dt * 40)
        spray(1, !!ride.spec.water, ride.x - Math.cos(ride.h) * 0.8, ride.y + 0.1, ride.z + Math.sin(ride.h) * 0.8);
      if (ride && (ride.charge > 0.45 || ride.boost > 0) && Math.random() < dt * 55) {
        const c = Math.cos(ride.h),
          n = Math.sin(ride.h),
          k = ride.spec.len * 0.45;
        courier.spark(ride.x - c * k, ride.y + 0.15, ride.z + n * k, ride.boost > 0 ? 0xff8a3d : 0xffe27a);
      }
      close = null;
      if (!ride && !me.down) {
        let best = 2.6;
        for (const v of rides) {
          const d = Math.hypot(v.x - me.x, v.z - me.z) - v.spec.len * 0.25;
          if (d < best && Math.abs(v.y - me.y) < 3.2) {
            best = d;
            close = v;
          }
        }
      }
      chart.update(dt, {
        fish,
        cars,
        rides,
        job,
        arrived: () => {
          say("arrived");
          sound("fish");
        },
      });
      beacon.visible = !!chart.way && !me.inside;
      if (beacon.visible) beacon.position.set(chart.way[0], Math.max(SEA, surface(...chart.way)) + 20, chart.way[1]);
    },
  };
}
