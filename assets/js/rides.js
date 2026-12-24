/* Play mode: things to drive, traffic that can hit you, things to knock over, a delivery round and the map.
   Same axes as town.js. A heading of 0 faces +x; vehicles and the cat are modelled facing that way. */
import { LOOPS } from "./city.js";
import { createMap } from "./map.js";

/* top speed, push and brakes in metres and seconds; slip: how far the tail hangs out in a drift; lean: into a bend (+) or out of
   it (-); nod: how far the nose lifts and dives; kick: how much a bump throws the body about */
export const RIDES = {
  // light and eager: leans right over, lifts its front wheel on a boost
  scooter: {
    r: 0.7,
    h: 1.2,
    len: 2.2,
    wide: 0.85,
    seat: [-0.36, 0.84],
    thrown: 15.5,
    mass: 1,
    top: 19,
    acc: 20,
    brake: 26,
    turn: 2.6,
    grip: 9,
    slip: 0.6,
    lean: 0.44,
    nod: 0.03,
    kick: 1.15,
    wheelie: 0.34,
  },
  // heavy and tall: slow to turn, rolls like a ship, shoves everything out of its way
  truck: {
    r: 1.02,
    h: 2,
    len: 3.5,
    wide: 1.7,
    seat: [0.3, 0.5],
    thrown: 99,
    mass: 5,
    top: 16,
    acc: 9.5,
    brake: 19,
    turn: 1.75,
    grip: 8,
    slip: 0.4,
    lean: -0.17,
    nod: 0.034,
    kick: 0.8,
    wheelie: 0.05,
  },
  // the fast one: wide at speed, so it wants to be drifted
  car: {
    r: 1.05,
    h: 1.5,
    len: 3.7,
    wide: 1.75,
    seat: [-0.3, 0.42],
    thrown: 99,
    mass: 3,
    top: 25,
    acc: 16,
    brake: 28,
    turn: 1.95,
    grip: 6,
    slip: 0.72,
    lean: -0.08,
    nod: 0.02,
    kick: 0.6,
    wheelie: 0.07,
  },
  // never quite stops sliding
  boat: {
    r: 1.15,
    h: 0.9,
    len: 3.8,
    wide: 1.7,
    seat: [-0.5, 0.3],
    thrown: 99,
    mass: 3,
    water: true,
    top: 18,
    acc: 8.5,
    brake: 12,
    turn: 1.6,
    grip: 1.6,
    slip: 0.55,
    lean: 0.26,
    nod: 0.03,
    kick: 1,
    wheelie: 0.16,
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
    [-0.075, 0.075].forEach((z) => b.add(CONE, col, M(0.47, 1.17, z, z * 3, 0, 0.1, 0.06, 0.15, 0.05))); // cat ears on the headlamp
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
  const rides = [],
    TRAIL = 10; // the last clear spots each one drove through, to be put back on when it gets wedged
  const park = (kind, model, x, z, h) => {
    const g = new THREE.Group(),
      tilt = new THREE.Group();
    tilt.add(model.build(toon, ink));
    if (kind === "scooter") tilt.children[0].scale.setScalar(1.28);
    g.add(tilt);
    scene.add(g);
    rides.push({
      kind,
      spec: RIDES[kind],
      g,
      tilt,
      home: [x, z, h],
      mover: [0, 0, 1, 1, 1],
      trail: new Float32Array(TRAIL * 2),
    });
  };
  park("scooter", scooter(0xe2452f), -10.4, 0.1, 0);
  park("scooter", scooter(0x35b3a8), 45.4, 0.05, 0);
  park("scooter", scooter(0xffc928), 107, 0.05, Math.PI);
  park("scooter", scooter(0xf58ab0), -80, 50, 1.57);
  park("scooter", scooter(0x2d6fe0), 246, -60, 2.6);
  park("truck", truck(0x9ad0c2), -46, 0.1, 0);
  park("truck", truck(0xf29a3a), 158, 10.8, Math.PI);
  park("boat", boat(), -108.2, -36, 1.57);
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
      f: 0,
      side: 0,
      slide: 0, // which way it is drifting: 1 right, -1 left
      flip: 0,
      touch: 0, // counts down after a wall, whose direction is nx, nz
      nx: 0,
      nz: 0,
      jam: 0,
      jamT: 0,
      jx: x,
      jz: z,
      steps: 0, // how many spots of the trail are filled
      sus: 0, // the body on its springs, up and down
      susV: 0,
      rollV: 0,
      nose: 0,
      fs: 0,
      spin: 0,
      view: 0, // how far the way it is going differs from the way it points, for the camera
      foot: 1,
      puffT: 0,
      markT: 0,
    });
  };

  // keep a round body out of the walls; returns how hard it hit
  function collide(o, r, step = 0.36, dt = -1) {
    let hit = 0;
    const out = (nx, nz, d) => {
      o.x += nx * d;
      o.z += nz * d;
      if (dt >= 0) {
        hit = Math.max(hit, glance(o, nx, nz, dt));
        return;
      }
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
  /* a vehicle against something that will not move: keep the speed and turn it along the wall. Only a square hit bounces back. */
  function glance(v, nx, nz, dt) {
    const into = -(v.vx * nx + v.vz * nz);
    if (into <= 0) return 0;
    const sp = Math.hypot(v.vx, v.vz),
      tx = v.vx + nx * into,
      tz = v.vz + nz * into,
      m = Math.hypot(tx, tz),
      part = m / sp,
      fresh = v.touch <= 0,
      keep = fresh ? (part > 0.25 ? Math.min(0.96, part ** 0.35) : part * 2.46) : Math.exp(-dt * 1.1),
      k = m > 0.001 ? (sp * keep) / m : 0,
      back = fresh ? into * 0.28 : 0;
    v.vx = tx * k + nx * back;
    v.vz = tz * k + nz * back;
    v.touch = 0.25;
    v.nx = nx;
    v.nz = nz;
    return fresh ? into : 0;
  }
  // bring the nose round, the short way, towards a direction
  const swing = (v, x, z, rate, dt) => (v.h += clamp(away(Math.atan2(-z, x), v.h), -1, 1) * Math.min(1, rate * dt));
  /* how far a boat may go: past the islets, well short of the hidden rooms */
  const WEST = -330,
    EAST = 620,
    NORTH = -290,
    SOUTH = 230;
  function simulate(v, gas, turn, drift, dt) {
    const s = v.spec,
      mine = v === ride;
    let c = Math.cos(v.h),
      n = Math.sin(v.h),
      f = v.vx * c - v.vz * n,
      side = v.vx * n + v.vz * c;
    v.touch = Math.max(0, v.touch - dt);
    v.st = lerp(v.st, turn, ease(10, dt));
    if (!v.air) {
      if (gas > 0) f += (f < 0 ? s.brake : s.acc * Math.max(0, 1 - (f / s.top) ** 2)) * gas * dt;
      else if (gas < 0) f += (f > 0 ? s.brake : s.acc * 0.7 * Math.max(0, 1 + f / (s.top * 0.4))) * gas * dt;
      else f *= Math.exp(-dt * (mine ? 0.8 : 2.4));
      // a held drift: it goes round on rails with its tail out. Steer in to tighten it, out to widen it.
      if (drift && !v.slide && f > 6 && Math.abs(turn) > 0.25) {
        v.slide = Math.sign(turn);
        v.flip = 0;
        v.susV += 2.4 * s.kick; // a little hop to start it
      } else if (v.slide && (!drift || f < 3.5)) release(v, !drift);
      if (v.slide) {
        const into = v.st * v.slide;
        if ((v.flip = into < -0.5 ? v.flip + dt : 0) > 0.6) {
          v.slide = -v.slide;
          v.flip = 0;
          v.susV += 1.6 * s.kick;
        } // steering the other way and meaning it: swing across
        let sp = Math.hypot(f, side),
          a = Math.atan2(side, f);
        const way = v.h - a - (v.slide * s.turn * 1.5 * (0.62 + 0.38 * into) * dt) / (1 + sp / 30);
        a = lerp(a, -v.slide * s.slip * (0.82 + 0.26 * into), ease(6.5, dt));
        if (sp > s.top * 0.94 && v.boost <= 0) sp -= (sp - s.top * 0.94) * 1.6 * dt;
        v.h = way + a;
        c = Math.cos(v.h);
        n = Math.sin(v.h);
        f = sp * Math.cos(a);
        side = sp * Math.sin(a);
        v.charge = Math.min(1.6, v.charge + dt * (0.85 + 0.25 * Math.max(0, into)));
      } else {
        // the tyres bite: most of a sideways slide turns into going forwards
        const was = Math.hypot(f, side);
        side *= Math.exp(-dt * s.grip);
        f += (f < 0 ? -1 : 1) * (was - Math.hypot(f, side)) * 0.8;
        if (drift) f *= Math.exp(-dt * 0.5);
      }
      if (v.boost > 0) {
        v.boost -= dt;
        if (f < s.top * 1.4) f += 32 * dt;
      } else if (f > s.top) f -= (f - s.top) * 1.1 * dt;
    }
    if (!v.slide || v.air)
      v.h -=
        ((v.st * s.turn * (s.water && Math.abs(f) < 2 ? 0.4 * Math.sign(gas || f) : clamp(f / 5, -1, 1))) /
          (1 + Math.abs(f) / 30)) *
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
    if (s.water) {
      const beached = no(v.x, v.z),
        ex = v.x < WEST ? 1 : v.x > EAST ? -1 : 0,
        ez = v.z < NORTH ? 1 : v.z > SOUTH ? -1 : 0;
      if (beached || no(v.x + v.vx * 0.4, v.z + v.vz * 0.4)) {
        // the shallows ease a boat back out and bring its bow round to open water
        const e = 3,
          gx = surface(v.x - e, v.z) - surface(v.x + e, v.z),
          gz = surface(v.x, v.z - e) - surface(v.x, v.z + e),
          m = Math.hypot(gx, gz);
        if (m > 0.01) {
          if (beached) {
            const ashore = no(x0, z0) ? 4 * dt : 0;
            v.x = x0 + (gx / m) * ashore;
            v.z = z0 + (gz / m) * ashore;
            bump = glance(v, gx / m, gz / m, dt);
          }
          v.vx += (gx / m) * 9 * dt;
          v.vz += (gz / m) * 9 * dt;
          if (mine && gas > 0) swing(v, gx, gz, 1.8, dt);
        } else if (beached) {
          v.x = x0;
          v.z = z0;
        }
      }
      if (ex || ez) {
        // a current at the edge of the map
        v.vx += ex * 26 * dt;
        v.vz += ez * 26 * dt;
        swing(v, ex, ez, 2.4, dt);
        v.x = clamp(v.x, WEST - 12, EAST + 12);
        v.z = clamp(v.z, NORTH - 12, SOUTH + 12);
      }
    } else if (no(v.x, v.z)) {
      const sp = Math.hypot(v.vx, v.vz) || 1;
      if (!no(v.x, z0)) {
        v.z = z0;
        bump = glance(v, 0, v.vz > 0 ? -1 : 1, dt);
      } else if (!no(x0, v.z)) {
        v.x = x0;
        bump = glance(v, v.vx > 0 ? -1 : 1, 0, dt);
      } else {
        v.x = x0;
        v.z = z0;
        bump = glance(v, -v.vx / sp, -v.vz / sp, dt);
      }
    }
    bump = Math.max(bump, collide(v, s.r, 0.36, dt));
    for (const w of rides)
      if (w !== v) {
        const dx = v.x - w.x,
          dz = v.z - w.z,
          m = Math.hypot(dx, dz) || 1,
          o = s.r + w.spec.r - m;
        if (o > 0 && Math.abs(v.y - w.y) < 1.6) {
          const nx = dx / m,
            nz = dz / m,
            q = (v.vx - w.vx) * nx + (v.vz - w.vz) * nz,
            give = w.spec.mass / (s.mass + w.spec.mass); // the lighter one moves
          v.x += nx * o * give;
          v.z += nz * o * give;
          w.x -= nx * o * (1 - give);
          w.z -= nz * o * (1 - give);
          w.awake = true;
          if (q < 0) {
            bump = Math.max(bump, -q * 0.6 * give);
            v.vx -= nx * q * 1.4 * give;
            v.vz -= nz * q * 1.4 * give;
            w.vx += nx * q * 1.4 * (1 - give);
            w.vz += nz * q * 1.4 * (1 - give);
            w.susV += Math.min(4, -q * 0.3);
          }
        }
      }
    // still pushing at a wall: let the nose come round until it can drive along it
    if (mine && gas > 0 && v.touch > 0.1 && !v.air) {
      const face = Math.cos(v.h) * v.nx - Math.sin(v.h) * v.nz;
      if (face < 0.05) {
        const on = -Math.cos(v.h) * v.nz - Math.sin(v.h) * v.nx, // how much it already points along the wall
          k = Math.abs(on) > 0.25 ? Math.sign(on) : Math.abs(v.st) > 0.2 ? (v.st > 0 ? 1 : -1) : on < 0 ? -1 : 1;
        swing(v, -v.nz * k + v.nx * 0.16, v.nx * k + v.nz * 0.16, 5, dt);
      }
    }
    if (bump > 7 && v.slide) release(v, false);
    // the ground: follow it, or leave it at the top of a rise
    const g = floorAt(v, v.x, v.z);
    if (v.air) {
      v.vy -= 21 * dt;
      v.y += v.vy * dt;
      v.air += dt;
      if (v.y <= g) {
        if (mine) {
          if (v.air > 0.55) {
            say("air", v.air);
            v.boost = Math.max(v.boost, 0.35); // a good jump pays too
          }
          if (v.vy < -6) {
            sound("land", v, -v.vy);
            shake = Math.min(0.3, -v.vy * 0.02);
            if (s.water) spray(6, true, v.x, g + 0.1, v.z);
            else for (let i = 0; i < 8; i++) puff(v.x, g + 0.1, v.z, Math.cos(i * 0.8) * 3.4, Math.sin(i * 0.8) * 3.4);
          }
        }
        v.susV += Math.max(-6, v.vy * 0.45) * s.kick;
        v.y = g;
        v.air = 0;
        v.climb = 0;
      }
    } else if (g < v.y - 0.24) {
      v.air = Math.max(dt, 1e-4);
      v.vy = clamp(v.climb, 0, 9);
      v.y += v.vy * dt;
    } else {
      if (dt > 0) v.climb = lerp(v.climb, clamp((g - v.y) / dt, -12, 12), ease(20, dt));
      if (!s.water) v.susV += clamp(g - v.y, -0.2, 0.2) * 5 * s.kick; // kerbs
      v.y = g;
    }
    v.f = f;
    v.side = side;
    v.awake = mine || v.air > 0 || Math.hypot(v.vx, v.vz) > 0.05;
    return bump;
  }
  // the end of a drift: the longer it was held, the bigger the push
  function release(v, pay) {
    if (pay && v.charge > 0.4) {
      v.boost = v.charge > FULL ? 0.95 : 0.45;
      v.susV += 1.5 * v.spec.kick;
      if (v === ride) {
        sound("boost");
        shake = Math.max(shake, v.charge > FULL ? 0.14 : 0.08);
      }
    }
    v.charge = v.slide = 0;
  }
  const FULL = 1.1; // seconds of drift for the big one

  /* wedged for a second or so with the throttle open: hop back to the last clear spot, facing away from the trouble */
  const roomy = (v, x, z) =>
    !solid.some(
      ([a, b, w, d, h]) =>
        h > floorAt(v, x, z) + 0.36 &&
        Math.abs(x - a) < w / 2 + v.spec.r + 0.3 &&
        Math.abs(z - b) < d / 2 + v.spec.r + 0.3,
    ) &&
    !rides.some((w) => w !== v && Math.hypot(w.x - x, w.z - z) < v.spec.r + w.spec.r + 0.4) &&
    !cars.some((c) => Math.hypot(c.x - x, c.z - z) < 4.5);
  function rescue(v) {
    const { x, z } = v;
    let [tx, tz] = v.home,
      found = false;
    for (let i = 1; i <= Math.min(v.steps, TRAIL); i++) {
      const k = ((v.steps - i) % TRAIL) * 2,
        a = v.trail[k],
        b = v.trail[k + 1],
        d = Math.hypot(a - x, b - z);
      if (d > 3.5 && d < 60 && roomy(v, a, b)) {
        tx = a;
        tz = b;
        found = true;
        break;
      }
    }
    // none of those will do: anywhere clear and level close by, and home only as a last resort
    for (let i = 0; i < 60 && !found; i++) {
      const r = 4 + Math.floor(i / 12) * 3,
        a = x + Math.cos(i * 0.5236) * r,
        b = z + Math.sin(i * 0.5236) * r,
        y = surface(a, b);
      if ((v.spec.water ? y < SEA - 1.2 : Math.abs(y - v.y) < 1) && roomy(v, a, b)) {
        tx = a;
        tz = b;
        found = true;
      }
    }
    const h = Math.hypot(tx - x, tz - z) > 1 ? Math.atan2(z - tz, tx - x) : v.h;
    reset(v);
    Object.assign(v, { x: tx, z: tz, h, jx: tx, jz: tz });
    v.y = floorAt(v, tx, tz) + (v.spec.water ? 0 : 0.7);
    v.air = v.spec.water ? 0 : 0.01;
    v.vy = 2.5;
    sound("jump");
    for (let i = 0; i < 8; i++) puff(tx, v.y, tz, Math.cos(i * 0.8) * 3, Math.sin(i * 0.8) * 3);
  }
  function watch(v, gas, dt) {
    if ((v.jamT += dt) < 0.4) return;
    const d = Math.hypot(v.x - v.jx, v.z - v.jz);
    v.jam = d < 0.5 && Math.abs(gas) > 0.5 && !v.air ? v.jam + v.jamT : 0;
    v.jamT = 0;
    if (d > 1.5 && !v.air && v.touch <= 0) {
      const k = (v.steps++ % TRAIL) * 2;
      v.trail[k] = v.x;
      v.trail[k + 1] = v.z;
    }
    v.jx = v.x;
    v.jz = v.z;
    if (v.jam > 1.1) rescue(v);
  }

  function pose(v, t, dt) {
    const s = v.spec,
      c = Math.cos(v.h),
      n = Math.sin(v.h),
      w = s.water,
      k = s.len * 0.4,
      f = v.f,
      calm = reduce ? 0 : 1;
    const up = v.air
      ? clamp(v.vy * 0.05, -0.5, 0.5)
      : w
        ? clamp(f * 0.012, 0, 0.2) + Math.sin(t * 1.7 + v.home[0]) * 0.03
        : Math.atan2(surface(v.x + c * k, v.z - n * k) - surface(v.x - c * k, v.z + n * k), 2 * k);
    v.pitch = lerp(v.pitch, clamp(up, -0.6, 0.6), ease(12, dt));
    // the nose lifts under power and dives under the brakes
    v.fs = lerp(v.fs, f, ease(5, dt));
    const wheelie = v.boost > 0 && !v.air ? s.wheelie * Math.min(1, v.boost * 5) : 0;
    v.nose = lerp(v.nose, calm * (clamp((f - v.fs) * s.nod, -0.15, 0.15) + wheelie), ease(wheelie ? 11 : 8, dt));
    // springs: the body rolls and bounces a little past where it should be, then settles
    const q = Math.min(dt, 0.05),
      bend = (v.slide ? v.slide * 0.8 + v.st * 0.35 : v.st) * clamp(f / (s.top * 0.6), -1, 1);
    v.rollV += ((bend * s.lean - v.roll) * 130 - v.rollV * 13) * q;
    v.roll += v.rollV * q;
    v.susV += (-v.sus * 230 - v.susV * 11) * q;
    v.sus = clamp(v.sus + v.susV * q, -0.22, 0.4);
    // thrown through the air with nobody on it: over and over, then back on its wheels
    if (v.air && v !== ride && !w) v.spin += 8 * dt;
    else if (v.spin) {
      v.spin = away(v.spin, 0) * Math.exp(-dt * 9);
      if (Math.abs(v.spin) < 0.01) v.spin = 0;
    }
    v.view = lerp(v.view, f > 3 ? -Math.atan2(v.side, f) * 0.6 : 0, ease(6, dt));
    v.show = v.show === null || v.air ? v.y : lerp(v.show, v.y, ease(20, dt));
    if (Math.abs(v.show - v.y) > 0.5) v.show = v.y;
    v.g.position.set(v.x, v.show + (w ? Math.sin(t * 1.9 + v.home[0]) * 0.05 : 0), v.z);
    v.g.rotation.y = v.h;
    v.tilt.rotation.z = v.pitch + v.nose;
    v.tilt.rotation.x = v.roll + v.spin + (w ? Math.sin(t * 1.3 + v.home[0]) * 0.03 : 0);
    // the wheels that stay down stay on the ground, however far the rest tips
    v.tilt.position.y =
      calm * (v.sus > 0 ? v.sus : v.sus * 0.25) +
      (w ? 0 : Math.abs(Math.sin(v.nose)) * s.len * 0.36) +
      (s.lean < 0 ? Math.abs(Math.sin(v.roll)) * s.wide * 0.48 : 0) +
      Math.abs(Math.sin(v.spin / 2)) * s.h;
    v.tilt.scale.y = 1 + calm * clamp(v.sus * 0.7, -0.14, 0.1);
    const a = Math.abs(c),
      b = Math.abs(n),
      m = v.mover;
    m[0] = v.x;
    m[1] = v.z;
    m[2] = s.len * a + s.wide * b;
    m[3] = s.len * b + s.wide * a;
    m[4] = v.y + s.h;
  }

  /* ---------- smoke, sparks and tyre marks: fixed pools, one draw call each, nothing made while driving ---------- */
  const small = matchMedia("(pointer:coarse)").matches;
  const pool = (n, geo, mat) => {
    const m = new THREE.InstancedMesh(geo, mat, n);
    m.frustumCulled = m.visible = false;
    m.instanceMatrix.array.fill(0);
    for (let i = 0; i < n; i++) m.instanceMatrix.array[i * 16 + 15] = 1;
    m.instanceColor = new THREE.InstancedBufferAttribute(new Float32Array(n * 3).fill(1), 3);
    scene.add(m);
    return { m, n, at: 0, live: 0, d: new Float32Array(n * 8) }; // x, y, z, their speeds, life left, size
  };
  const smoke = pool(
      small ? 26 : 48,
      new THREE.IcosahedronGeometry(1, small ? 1 : 2),
      new THREE.MeshToonMaterial({ gradientMap: toon.gradientMap }),
    ),
    sparks = pool(small ? 28 : 56, new THREE.OctahedronGeometry(1, 0), new THREE.MeshBasicMaterial({ fog: false })),
    TINT = new THREE.Color();
  function emit(p, x, y, z, vx, vy, vz, life, size, hex) {
    if (reduce) return;
    const i = p.at++ % p.n,
      d = p.d,
      k = i * 8;
    d[k] = x;
    d[k + 1] = y;
    d[k + 2] = z;
    d[k + 3] = vx;
    d[k + 4] = vy;
    d[k + 5] = vz;
    d[k + 6] = life;
    d[k + 7] = size;
    TINT.set(hex).toArray(p.m.instanceColor.array, i * 3);
    p.m.instanceColor.needsUpdate = true;
    p.live = Math.max(p.live, life);
  }
  const wild = (k) => (Math.random() - 0.5) * k;
  const puff = (x, y, z, vx = wild(1.2), vz = wild(1.2), hex = 0xf7f3ec, size = 0.3) =>
    emit(smoke, x, y, z, vx, 0.7 + Math.random() * 0.6, vz, 0.5 + Math.random() * 0.25, size, hex);
  const spark = (x, y, z, hex, vx = 0, vz = 0, size = 0.075) =>
    emit(sparks, x, y, z, vx + wild(4), 1.5 + Math.random() * 2.6, vz + wild(4), 0.3 + Math.random() * 0.25, size, hex);
  function flow(p, dt, fall, drag) {
    p.live -= dt;
    p.m.visible = p.live > 0;
    if (!p.m.visible) {
      if (p.live > -1) p.d.fill(0);
      return;
    }
    const d = p.d,
      M4 = p.m.instanceMatrix.array,
      q = Math.exp(-dt * drag);
    for (let i = 0; i < p.n; i++) {
      const k = i * 8,
        o = i * 16;
      if (d[k + 6] <= 0) {
        M4[o] = M4[o + 5] = M4[o + 10] = 0;
        continue;
      }
      d[k + 6] -= dt;
      d[k + 3] *= q;
      d[k + 4] = d[k + 4] * q - fall * dt;
      d[k + 5] *= q;
      for (let a = 0; a < 3; a++) M4[o + 12 + a] = d[k + a] += d[k + 3 + a] * dt;
      // puffs swell, then shrink away; sparks only shrink
      const l = Math.max(0, d[k + 6]),
        z = d[k + 7] * (fall ? Math.min(1, l * 4) : Math.min(1.25 - l, l * 3.6));
      M4[o] = M4[o + 5] = M4[o + 10] = Math.max(0, z);
    }
    p.m.instanceMatrix.needsUpdate = true;
  }
  /* tyre marks: a ring of thin strips that fade out by themselves */
  const MARKS = small ? 90 : 200,
    marks = { at: 0, last: -99, prev: [0, 0, 0, 0, 0, 0], on: [false, false], time: { value: 0 } };
  {
    const g = new THREE.BufferGeometry(),
      ix = [];
    marks.p = new THREE.BufferAttribute(new Float32Array(MARKS * 12), 3);
    marks.b = new THREE.BufferAttribute(new Float32Array(MARKS * 4).fill(-99), 1);
    for (let i = 0; i < MARKS; i++) ix.push(i * 4, i * 4 + 1, i * 4 + 2, i * 4 + 2, i * 4 + 1, i * 4 + 3);
    g.setIndex(ix);
    g.setAttribute("position", marks.p);
    g.setAttribute("born", marks.b);
    marks.m = new THREE.Mesh(
      g,
      new THREE.ShaderMaterial({
        transparent: true,
        depthWrite: false,
        side: THREE.DoubleSide,
        polygonOffset: true,
        polygonOffsetFactor: -2,
        polygonOffsetUnits: -2,
        uniforms: { time: marks.time },
        vertexShader:
          "attribute float born; uniform float time; varying float a; void main(){ a = clamp(1. - (time - born)/5., 0., 1.); gl_Position = projectionMatrix*modelViewMatrix*vec4(position, 1.); }",
        fragmentShader: "varying float a; void main(){ gl_FragColor = vec4(.07, .09, .22, .5*a); }",
      }),
    );
    marks.m.frustumCulled = marks.m.visible = false;
    scene.add(marks.m);
  }
  function mark1(i, x, y, z, on) {
    const q = marks.prev,
      k = i * 3,
      dx = x - q[k],
      dz = z - q[k + 2],
      d = Math.hypot(dx, dz);
    if (on && marks.on[i] && d < 0.35) return;
    if (on && marks.on[i] && d < 3) {
      const o = (marks.at++ % MARKS) * 4,
        a = (-dz / d) * 0.085,
        b = (dx / d) * 0.085;
      marks.p.setXYZ(o, q[k] - a, q[k + 1], q[k + 2] - b);
      marks.p.setXYZ(o + 1, q[k] + a, q[k + 1], q[k + 2] + b);
      marks.p.setXYZ(o + 2, x - a, y, z - b);
      marks.p.setXYZ(o + 3, x + a, y, z + b);
      for (let e = 0; e < 4; e++) marks.b.setX(o + e, marks.time.value);
      marks.p.addUpdateRange(o * 3, 12);
      marks.b.addUpdateRange(o, 4);
      if (marks.b.updateRanges.length > 40) {
        marks.p.clearUpdateRanges();
        marks.b.clearUpdateRanges();
      } // nothing drawn for a while, behind the big map: send it all next time
      marks.p.needsUpdate = marks.b.needsUpdate = true;
      marks.last = marks.time.value;
    }
    marks.on[i] = on;
    q[k] = x;
    q[k + 1] = y;
    q[k + 2] = z;
  }
  /* everything the player's vehicle leaves behind it */
  function trails(v, gas, dt) {
    marks.time.value += dt;
    marks.m.visible = marks.time.value - marks.last < 5;
    flow(smoke, dt, 0, 1.6);
    flow(sparks, dt, 12, 1.2);
    if (!v) {
      marks.on[0] = marks.on[1] = false;
      return;
    }
    const s = v.spec,
      c = Math.cos(v.h),
      n = Math.sin(v.h),
      k = s.len * 0.38,
      x = v.x - c * k,
      z = v.z + n * k,
      y = v.y,
      two = s.wide > 1 ? s.wide * 0.44 : 0,
      sp = Math.hypot(v.vx, v.vz),
      brakes = gas < 0 && v.f > 5,
      squeal =
        !v.air && !s.water && (v.slide || Math.abs(v.side) > 3.2 || brakes || (gas > 0.5 && v.f > 0.5 && v.f < 5));
    if (!s.water) {
      const lift = 0.035;
      mark1(0, x + n * two, y + lift, z + c * two, squeal);
      if (two) mark1(1, x - n * two, y + lift, z - c * two, squeal);
    }
    v.puffT = Math.min(
      3,
      v.puffT + dt * (s.water ? (v.slide ? 46 : sp > 7 ? 16 : 0) : v.boost > 0 ? 34 : squeal ? 24 : 0),
    );
    while (v.puffT > 1) {
      v.puffT--;
      const e = two * (v.foot = -v.foot),
        a = x + n * e,
        b = z + c * e;
      if (s.water) spray(1, true, a, y + 0.1, b);
      else if (v.boost > 0) puff(a, y + 0.25, b, -v.vx * 0.1 + wild(1), -v.vz * 0.1 + wild(1), 0xffa04d, 0.24);
      else puff(a, y + 0.12, b, v.vx * 0.12 + wild(1), v.vz * 0.12 + wild(1), 0xf7f3ec, 0.26 + s.mass * 0.03);
    }
    // sparks: yellow says a boost is ready, pink says a big one is; white along a wall
    const scrape = v.touch > 0.15 && sp > 5,
      lit = v.boost > 0 || v.charge > 0.4;
    v.markT = Math.min(3, v.markT + dt * (scrape ? 60 : lit ? 48 : 0));
    while (v.markT > 1) {
      v.markT--;
      if (scrape)
        spark(
          v.x - v.nx * s.r,
          y + 0.4 + wild(0.4),
          v.z - v.nz * s.r,
          0xfff3b0,
          v.nx * 2 + v.vx * 0.3,
          v.nz * 2 + v.vz * 0.3,
        );
      else {
        const big = v.charge > FULL;
        spark(x, y + 0.15, z, v.boost > 0 ? 0xff8a3d : big ? 0xff4d8d : 0xffd23d, 0, 0, big ? 0.13 : 0.085);
      }
    }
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
      off: 0, // how far it has pulled out of its lane, to its right
      kick: 0,
      dive: 0,
      bend: 0,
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
    c.x = P2[0] + (dz / m) * (1.75 - c.off);
    c.z = P2[1] - (dx / m) * (1.75 - c.off);
  };
  // what the car being looked at sees in front of it
  const sight = { x: 0, z: 0, co: 1, si: 0, gap: 99, me: false };
  function look(x, z, half, mine) {
    const dx = x - sight.x,
      dz = z - sight.z;
    if (Math.abs(dx) > 20 || Math.abs(dz) > 20) return;
    const d = dx * sight.co - dz * sight.si - HALF - half,
      e = dx * sight.si + dz * sight.co;
    if (d > -1 && d < sight.gap && Math.abs(e) < 1.25 + half * 0.4) {
      sight.gap = d;
      sight.me = !!mine;
    }
  }
  /* Something in the lane that is not traffic: how far to pull out to get past it, or 0 to stay put. o is the player or a parked
     ride, r its size, want what has been decided so far. */
  function round(c, o, r, want) {
    const { co, si } = sight,
      dx = o.x - c.x,
      dz = o.z - c.z,
      d = dx * co - dz * si;
    const vf = o.vx * co - o.vz * si;
    if (d < -HALF - r - 1.6 - Math.max(0, vf - c.v) || d > 19 - Math.min(0, vf)) return want; // sooner for something fast
    if (vf > 3.5 && d > 0) return want; // it is on its way: follow
    const e = dx * si + dz * co + c.off + clamp((o.vx * si + o.vz * co) * 0.4, -2, 2),
      need = 0.85 + r + 0.5;
    if (Math.abs(e - want) > need) return want;
    const left = e - need,
      right = e + need;
    if (left > -1.2 && (Math.abs(left) < Math.abs(right) || right > 4.6)) return left;
    const edge = e > -0.5 ? Math.min(want, -1.1) : want; // no way round: tuck in at the kerb
    if (right > 4.6) return edge;
    if (right > 1.5)
      // into the other lane, so only when nobody is coming
      for (const q of cars) {
        if (q === c || Math.abs(q.x - c.x) > 32 || Math.abs(q.z - c.z) > 32 || Math.cos(q.h - c.h) > 0.3) continue;
        const X = q.x - c.x,
          Z = q.z - c.z,
          ahead = X * co - Z * si,
          over = X * si + Z * co + c.off;
        if (ahead > -5 && ahead < 14 + q.v * 1.4 && over > 1.6 && over < 6) return edge;
      }
    return right;
  }
  const still = { x: 0, z: 0, vx: 0, vz: 0 };
  function traffic(dt) {
    for (const c of cars) {
      const co = Math.cos(c.h),
        si = Math.sin(c.h);
      Object.assign(sight, { x: c.x, z: c.z, co, si, gap: 99, me: false });
      let want = 0;
      if (me.y < 1.5 && !me.down) {
        const r = ride ? ride.spec.r : 0.3;
        look(me.x, me.z, r, true);
        if (ride && (me.x - c.x) * co > (me.z - c.z) * si + 1) look(me.x + me.vx * 0.45, me.z + me.vz * 0.45, r, true); // about to cross its bows, not catching it up
        if (near(c, 44)) want = round(c, me, r, want);
      }
      for (const v of rides)
        if (v !== ride && !v.spec.water && v.y < 1 && Math.abs(v.x - c.x) < 24 && Math.abs(v.z - c.z) < 24) {
          look(v.x, v.z, v.spec.r);
          still.x = v.x;
          still.z = v.z;
          want = round(c, still, v.spec.r, want);
        }
      const pass = Math.abs(want - c.off) > 0.25 && want !== 0,
        mine = sight.gap,
        rush = ride && want !== 0 && ride.vx * co - ride.vz * si < -5; // head on: jump to it
      if (c.slip <= 0)
        for (const o of cars) {
          if (o === c || Math.abs(o.x - c.x) > 24 || Math.abs(o.z - c.z) > 24) continue;
          const same = Math.cos(o.h - c.h);
          if (same < -0.5) {
            if (c.off > 1 || o.off > 1) look(o.x, o.z, HALF);
            continue;
          }
          look(o.x, o.z, same > 0.7 ? HALF : 1.2);
          if (o.id > c.id) continue;
          // where both will be shortly: the later one in line gives way at a junction
          for (let q = 0; q < 2; q += 0.33) {
            c.loop.at(c.s + Math.max(c.v, 3) * q, P2);
            o.loop.at(o.s + o.v * q, Q2);
            if (Math.hypot(P2[0] - Q2[0], P2[1] - Q2[1]) < 4.6) {
              const d = (o.x - c.x) * co - (o.z - c.z) * si;
              if (d > -3.5) sight.gap = Math.min(sight.gap, q < 0.5 ? 0 : 2 + q * 2);
              break;
            }
          }
        }
      const gap = sight.gap,
        me2 = sight.me;
      c.stun -= dt;
      c.honk -= dt;
      c.slip -= dt;
      let go = c.stun > 0 ? 0 : clamp((gap - 1.4) * 1.25, 0, c.bend > 0.02 || Math.abs(c.off) > 0.6 ? 6.5 : c.max);
      if (pass && c.stun <= 0 && gap === mine && gap > 0.7) go = Math.max(go, 2.4); // creep while it pulls out
      const v0 = c.v;
      c.v = go > c.v ? Math.min(go, c.v + 5 * dt) : Math.max(go, c.v - (me2 && ride ? 19 : 12) * dt); // brakes are only so good: step out late and it hits
      c.dive = lerp(c.dive, dt > 0 ? clamp((c.v - v0) / dt, -14, 5) * 0.006 : c.dive, ease(8, dt));
      if (gap < 9 && me2 && c.honk < 0) {
        sound("horn", c);
        c.honk = 2.2;
      }
      // pull out or back in, at a pace that suits how fast it is rolling
      const o0 = c.off,
        rate = Math.min(5, c.v * 0.8 + (rush ? 3 : want ? 0.5 : 0)) * dt;
      c.kick *= Math.exp(-dt * 4);
      c.off = clamp(c.off + clamp(want - c.off, -rate, rate) + c.kick * dt, -2, 5.4);
      const skew = dt > 0 ? Math.atan2((c.off - o0) / dt, Math.max(4, c.v)) : 0;
      c.skew = lerp(c.skew || 0, clamp(skew, -0.5, 0.5), ease(7, dt));
      c.wait = c.v < 0.3 && c.stun < 0 ? c.wait + dt : 0;
      if (c.wait > 4)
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
      const h0 = c.h,
        run = c.v * dt;
      c.s += run;
      place(c);
      if (run > 0.01) c.bend = Math.abs(away(c.h, h0)) / run;
      c.vx = co * c.v;
      c.vz = -si * c.v;
      c.rock = lerp(c.rock, 0, ease(5, dt));
      c.g.position.set(c.x, c.x > -150 && c.x < 270 && Math.abs(c.z - 4.6) < 4 ? 0 : -0.05, c.z);
      c.g.rotation.set(Math.sin(c.rock * 14) * c.rock * 0.14, c.h - c.skew, c.dive, "YXZ");
      c.g.visible = near(c, 170);
      if (c.v > 1 && near(c, 60))
        for (const o of things) {
          const dx = o.x - c.x,
            dz = o.z - c.z;
          if (Math.abs(dx) > 3 || Math.abs(dz) > 3 || o.y > 1.6) continue;
          const d = dx * co - dz * si;
          if (Math.abs(d) < HALF + o.r && Math.abs(dx * si + dz * co) < 0.85 + o.r)
            knock(o, dx, dz, Math.hypot(dx, dz), c.vx, c.vz, true);
        }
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
        const v = ride,
          heavy = v.spec.mass / (v.spec.mass + 3);
        let f = v.vx * co - v.vz * si,
          e = v.vx * si + v.vz * co;
        const front = ox < oz,
          hard = front ? Math.max(0, (c.v - f) * Math.sign(fx || 1)) : Math.max(0, -e * Math.sign(fz || 1)),
          sx = Math.sign(fx) || 1,
          sz = Math.sign(fz) || 1,
          [px, pz] = front ? turn(sx * ox, 0) : turn(0, sz * oz);
        v.x += px;
        v.z += pz;
        // both give way, the lighter one more
        if (front) {
          if ((f - c.v) * sx < 0) f = c.v * 0.9 - (f - c.v) * 0.35;
          e += (Math.sign(fz) || 1) * Math.min(4, hard * 0.3); // and off to the side, not back into it again
        } else if (e * sz < 0) {
          c.kick += clamp(e * heavy * 1.6, -9, 9);
          e *= -0.35;
        }
        [v.vx, v.vz] = turn(f, e);
        v.touch = 0.25;
        [v.nx, v.nz] = front ? turn(sx, 0) : turn(0, sz);
        me.x = v.x;
        me.z = v.z;
        if (hard > 3) {
          c.stun = 1.2;
          c.rock = Math.min(1.4, 0.3 + hard * 0.07);
          c.v *= 0.3;
          crash(hard, v);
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
  const flat = { x: 0, y: 0, z: 0, vx: 0, vz: 0 },
    FACES = [
      [1, 0, 0],
      [-1, 0, 0],
      [0, 1, 0],
      [0, -1, 0],
      [0, 0, 1],
      [0, 0, -1],
    ];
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
          if (v > 2) sound("bonk", o);
          if (ride) {
            const k = Math.exp(-dt / ride.spec.mass);
            ride.vx *= k;
            ride.vz *= k;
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
      flat.x = o.x;
      flat.y = o.y - o.h;
      flat.z = o.z;
      flat.vx = o.vx;
      flat.vz = o.vz;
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
              for (const a of FACES) {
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

  /* people see a vehicle coming and leap out of its way, land facing it, then walk back to where they were */
  const clearFor = (f, x, z) =>
    Math.abs(surface(x, z) - f.y) < 0.75 &&
    !solid.some(
      (q) =>
        q !== f.solid && q[4] > f.y + 0.3 && Math.abs(x - q[0]) < q[2] / 2 + 0.4 && Math.abs(z - q[1]) < q[3] / 2 + 0.4,
    );
  function leap(f, ox, oz) {
    const vx = ride.vx,
      vz = ride.vz,
      sp = Math.hypot(vx, vz);
    if (sp < 2.5) return false;
    const x = f.x + ox,
      z = f.z + oz,
      dx = x - me.x,
      dz = z - me.z,
      along = (dx * vx + dz * vz) / sp,
      miss = (dz * vx - dx * vz) / sp, // to the right of where it is heading
      need = ride.spec.r + 0.8;
    if (along < -0.6 || along > sp * 0.75 + 1.8 || Math.abs(miss) > need) return false;
    let side = miss < 0 ? -1 : 1;
    for (let i = 0; i < 2; i++, side = -side) {
      const far = need + 0.55 - miss * side,
        tx = ox - (vz / sp) * side * far,
        tz = oz + (vx / sp) * side * far;
      if (!clearFor(f, f.x + tx, f.z + tz)) continue;
      const long = clamp(((along - ride.spec.r) / sp) * 0.8, 0.12, 0.42);
      f.fall = { leap: true, t: 0, long, sx: ox, sz: oz, tx, tz, x: ox, z: oz, up: 0.5 + Math.random() * 0.35 };
      if (f.solid) f.solid[4] = -99;
      if (hushT <= 0) {
        sound("jump");
        hushT = 0.3;
      }
      return true;
    }
    return false;
  }
  let hushT = 0;
  function aside(f, dt) {
    const o = f.fall;
    o.t += dt;
    const cat = f.k ? Math.PI / 2 : 0,
      gx = f.x + o.x - me.x,
      gz = f.z + o.z - me.z;
    let hop = 0,
      stride = 0;
    if (o.t < o.long) {
      const u = o.t / o.long,
        k = 1 - (1 - u) * (1 - u);
      o.x = lerp(o.sx, o.tx, k);
      o.z = lerp(o.sz, o.tz, k);
      hop = Math.sin(u * Math.PI) * o.up;
    } else {
      if (ride && leap(f, o.x, o.z)) return;
      const d = Math.hypot(o.x, o.z),
        busy = Math.hypot(f.x - me.x, f.z - me.z) < (ride ? ride.spec.r : 0.3) + 1.1;
      if (o.t < o.long + 1.2 || busy || (ride && Math.hypot(gx, gz) < 6 && Math.hypot(ride.vx, ride.vz) > 2.5)) {
        // a cross little stamp, facing whoever that was
        hop = o.t < o.long + 0.9 ? Math.abs(Math.sin((o.t - o.long) * 10)) * 0.12 : 0;
        o.want = Math.atan2(-gx, -gz) - cat;
      } else if (d > 0.06) {
        const k = Math.min(1, (2.4 * dt) / d);
        o.want = Math.atan2(-o.x, -o.z) - cat;
        o.x -= o.x * k;
        o.z -= o.z * k;
        stride = 1;
      } else {
        f.fall = null;
        f.g.rotation.set(0, f.turn || 0, 0);
        if (f.solid) f.solid[4] = f.y + 4;
        return;
      }
      f.turn = (f.turn || 0) + away(o.want, f.turn || 0) * ease(9, dt);
    }
    const base = f.kind === "bike" ? 0.42 : 0,
      g = surface(f.x + o.x, f.z + o.z) + base;
    o.y = o.y === undefined ? f.y : lerp(o.y, g, ease(14, dt));
    f.g.position.set(f.x + o.x, o.y + hop, f.z + o.z);
    f.g.rotation.set(0, f.turn || 0, 0, "YXZ");
    f.g.visible = near(f, 80);
    f.limbs?.forEach(
      (l, i) =>
        (l.rotation.x = stride ? Math.sin(o.t * 10 + i * Math.PI) * 0.5 : (i ? 1 : -1) * Math.min(0.9, hop * 1.8)),
    );
    f.k?.legs.forEach((l, i) => (l.rotation.z = stride ? Math.sin(o.t * 12 + i * 2) * 0.5 : (i < 2 ? 1 : -1) * hop));
  }
  /* people: brushed aside on foot, bowled over only when there was nowhere to leap to, and always up again */
  function people(dt) {
    hushT -= dt;
    for (const f of folk) {
      if (f.safe > 0) f.safe -= dt;
      if (ride && !ride.spec.water && !f.fall && f.kind !== "sleep" && near(f, 22) && Math.abs(me.y - f.y) < 2.4)
        leap(f, 0, 0);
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
        sound("bonk", f);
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
      if (f.fall?.leap) aside(f, dt);
      else if (f.fall) {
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
    v.steps = v.jam = v.jamT = 0;
    v.jx = v.x;
    v.jz = v.z;
    v.susV -= 2.6 * v.spec.kick; // it sinks under the cat, and bobs
    Object.assign(me, { ride: v, x: v.x, z: v.z, y: v.y, vx: 0, vz: 0, vy: 0, ground: true, swim: false, look: 0 });
    sound("mount");
  };
  function leave(thrown) {
    const v = ride;
    if (!v) return;
    ride = me.ride = null;
    v.slide = v.charge = v.boost = 0;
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
    const big = speed > 8;
    sound(big ? "crash" : "bonk");
    shake = Math.max(shake, Math.min(0.4, speed * 0.018));
    v.susV += Math.min(4, speed * 0.22) * v.spec.kick;
    const x = v.x - v.nx * v.spec.r,
      z = v.z - v.nz * v.spec.r;
    if (!v.spec.water)
      for (let i = 0; i < (big ? 9 : 5); i++)
        spark(x, v.y + 0.5, z, i % 2 ? 0xffd23d : 0xffffff, v.nx * 3, v.nz * 3, 0.1);
    for (let i = 0; i < (big ? 6 : 2); i++) puff(x, v.y + 0.4, z, v.nx + wild(3), v.nz + wild(3));
    if (speed > v.spec.thrown && !me.safe) {
      const x = v.vx,
        z = v.vz;
      leave(true);
      knockCat(x * 0.5 - Math.sign(x) * 2, z * 0.5 - Math.sign(z) * 2, 9);
      say("hit");
    }
  }
  /* the drift key does nothing for a vehicle standing still, so there it is the horn. Anyone close by jumps. */
  let beepT = 0,
    drifting = false;
  function beep(v) {
    beepT = 0.45;
    sound("horn");
    v.susV += 2.6 * v.spec.kick;
    for (const f of folk)
      if (!f.fall && !f.k && f.kind !== "bike" && Math.abs(me.y - f.y) < 1.6 && Math.hypot(f.x - v.x, f.z - v.z) < 6)
        f.fall = { leap: true, t: 0, long: 0.36, sx: 0, sz: 0, tx: 0, tz: 0, x: 0, z: 0, up: 0.45 };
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
      sound("deliver");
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
        smoke.m.visible = sparks.m.visible = marks.m.visible = false;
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
      smoke.live = sparks.live = 0;
      marks.last = -99;
      things.forEach(rest);
      cars.forEach((c) => {
        Object.assign(c, { s: c.start, v: c.max, stun: 0, wait: 0, rock: 0, slip: 0, off: 0, kick: 0, skew: 0 });
        place(c);
      });
      Object.assign(job, { stage: "round", count: 0, on: false, streak: 0, cash: 0, last: null, time: 0 });
      aim();
    },
    /* gas and turn come from the same stick or keys that walk the cat */
    update(dt, t, gas, turn, drift, fish) {
      // whatever a slow phone or a paused tab sends, only real numbers get as far as the wheels
      dt = dt > 0 ? Math.min(dt, 0.1) : 0;
      gas = clamp(+gas || 0, -1, 1);
      turn = clamp(+turn || 0, -1, 1);
      if (gas > 0.15) gas = Math.min(1, Math.hypot(gas, turn)); // a thumb pushed to a corner of the stick still means full speed
      shake *= Math.exp(-dt * 7);
      beepT -= dt;
      if (ride && drift && !drifting && beepT <= 0 && Math.abs(ride.f) < 2 && Math.abs(gas) < 0.2) beep(ride);
      drifting = !!drift;
      for (const v of rides) {
        const mine = v === ride;
        if (mine || v.awake) {
          // small steps, so nothing fast slips through a wall, and a slow frame drives the same as a quick one
          let bump = 0;
          const steps = Math.min(40, Math.max(1, Math.ceil(dt * 90), Math.ceil((Math.hypot(v.vx, v.vz) * dt) / 0.25)));
          for (let i = 0; i < steps; i++)
            bump = Math.max(bump, simulate(v, mine ? gas : 0, mine ? turn : 0, mine && drift, dt / steps));
          if (!Number.isFinite(v.x + v.y + v.z + v.h + v.vx + v.vy + v.vz + v.st)) reset(v); // cannot happen; if it does, start again
          if (mine) {
            watch(v, gas, dt);
            Object.assign(me, { x: v.x, z: v.z, y: v.y, vx: v.vx, vz: v.vz, ground: !v.air });
            if (bump > 3.5) crash(bump, v);
            else if (bump > 1.5) sound("bump", v, bump);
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
      trails(ride, gas, dt);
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
