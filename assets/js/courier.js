/* The delivery round: six parcels on the cat's back, a shutter on every shop, and what happens when a parcel arrives. */
const PARTY = [0xe2452f, 0xffc928, 0x35b3a8, 0x2d6fe0, 0xf58ab0, 0xffffff];
/* The order of the shops, numbered as on the page. Three forward, two back: every leg is long enough to run or ride,
   there is a corner to turn between any two, and the last shop is the one beside the station. */
const ROUTE = [0, 3, 1, 4, 2, 5];
const TOSS = 0.45; // seconds a parcel is in the air

export function createCourier({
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
  shopX,
  back,
  addGlow,
  reduce,
  lerp,
  clamp,
}) {
  const root = new THREE.Group();
  root.visible = false;
  scene.add(root);
  const basic = (c) => new THREE.MeshBasicMaterial({ color: c, side: THREE.DoubleSide });

  /* parcels: two short stacks, the last one on top goes first */
  const load = new THREE.Group();
  load.position.set(-0.1, 0.92, 0);
  load.visible = false;
  back.add(load);
  const makeParcel = (i) => {
    const b = new Batch();
    box(b, 0, 0, 0, 0.34, 0.22, 0.36, 0xd9a566);
    box(b, 0, 0.005, 0, 0.08, 0.222, 0.37, 0xfff0cf);
    box(b, 0.1, 0.22, 0.08, 0.1, 0.02, 0.12, PARTY[i]);
    return b.build(toon, ink);
  };
  const parcels = shopX.map((_, i) => {
    const m = makeParcel(i),
      n = 5 - i;
    m.userData.n = n;
    return m;
  });
  const stack = (m) => {
    const { n } = m.userData;
    m.position.set(n % 2 ? 0.18 : -0.18, Math.floor(n / 2) * 0.225, 0);
    m.rotation.set(0, (((n * 7) % 5) - 2) * 0.05, 0);
    m.scale.setScalar(1);
    load.add(m);
  };
  parcels.forEach(stack);

  const shops = shopX.map((x, i) => {
    const door = doors.find((d) => d.shop === i).x,
      front = F + 0.5;
    const s = new Batch();
    for (let k = 0; k < 9; k++)
      box(s, 0, -2.62 + k * 0.29, 0, 2.5, 0.265, 0.1 + (k % 2) * 0.03, k % 2 ? 0xc3cce0 : 0xd9e0ee);
    box(s, 0, -2.68, 0.03, 2.5, 0.1, 0.16, C.dark);
    const shutter = s.build(toon, ink);
    shutter.position.set(door, 2.72, front);
    root.add(shutter);
    const h = new Batch();
    box(h, door, 2.68, front, 2.7, 0.26, 0.3, C.dark);
    root.add(h.build(toon, ink));
    // flags and bulbs, strung up once the shop is open
    const gala = new THREE.Group(),
      g = new Batch(),
      at = (u) => [x + (u - 0.5) * 9.4, 5.15 - Math.sin(u * Math.PI) * 0.75, F + 0.95];
    for (let k = 0; k < 12; k++) {
      const [a, b] = at(k / 12),
        [c, d] = at((k + 1) / 12);
      box(
        g,
        (a + c) / 2,
        (b + d) / 2,
        F + 0.95,
        Math.hypot(c - a, d - b),
        0.035,
        0.035,
        C.dark,
        0,
        0,
        Math.atan2(d - b, c - a),
      );
    }
    for (let k = 1; k < 12; k++) {
      const [a, b, z] = at(k / 12);
      if (k % 2) {
        const t = new THREE.Shape();
        t.moveTo(-0.24, 0);
        t.lineTo(0.24, 0);
        t.lineTo(0, -0.52);
        t.closePath();
        const m = new THREE.Mesh(new THREE.ShapeGeometry(t), basic(PARTY[(k >> 1) % 5]));
        m.position.set(a, b, z + 0.03);
        gala.add(m);
      } else {
        ball(g, a, b - 0.12, z, 0.13, 0xfff0a8);
        if (k % 4 === 0) addGlow(a, b - 0.1, z + 0.1, 1.7, gala);
      }
    }
    gala.add(g.build(toon, ink, { cast: false }));
    root.add(gala);
    // where its parcel is left: beside the door, clear of the workshop's crates
    return { door, step: door + (i === 3 ? 1.6 : -1.6), front, shutter, gala, open: 0, done: false, parcel: null };
  });

  /* paper and sparks: one draw call each */
  const zero = new THREE.Matrix4().makeScale(0, 0, 0),
    mx = new THREE.Matrix4(),
    qt = new THREE.Quaternion(),
    eu = new THREE.Euler(),
    ps = new THREE.Vector3(),
    sc = new THREE.Vector3(),
    col = new THREE.Color();
  const pool = (n, geo, mat) => {
    const m = new THREE.InstancedMesh(geo, mat, n);
    m.frustumCulled = false;
    for (let i = 0; i < n; i++) {
      m.setMatrixAt(i, zero);
      m.setColorAt(i, col.set(0xffffff));
    }
    m.count = 0;
    root.add(m);
    return { m, n, list: [] };
  };
  const paper = pool(110, new THREE.PlaneGeometry(0.16, 0.24), basic(0xffffff)),
    sparks = pool(
      420,
      new THREE.IcosahedronGeometry(0.32, 0),
      new THREE.MeshBasicMaterial({ color: 0xffffff, fog: false }),
    );
  const add = (p, o) => {
    if (p.list.length < p.n) p.list.push(o);
  };
  function fly(p, dt, drag, g) {
    p.list = p.list.filter((o) => (o.life -= dt) > 0);
    p.m.count = p.list.length;
    p.list.forEach((o, i) => {
      const k = Math.exp(-dt * drag);
      o.vx *= k;
      o.vy = o.vy * k - g * dt;
      o.vz *= k;
      o.x += o.vx * dt;
      o.y += o.vy * dt;
      o.z += o.vz * dt;
      o.r += dt * o.spin;
      const s = Math.min(1, o.life / o.fade);
      p.m.setMatrixAt(
        i,
        mx.compose(ps.set(o.x, o.y, o.z), qt.setFromEuler(eu.set(o.r, o.r * 0.7, 0)), sc.setScalar(s * (o.size || 1))),
      );
      p.m.setColorAt(i, col.set(o.c));
    });
    p.m.instanceMatrix.needsUpdate = p.m.instanceColor.needsUpdate = true;
  }
  const cheer = (x, z) => {
    if (!reduce)
      for (let i = 0; i < 70; i++) {
        const a = Math.random() * 6.28,
          v = 1 + Math.random() * 3.4;
        add(paper, {
          x,
          y: 2.6,
          z,
          vx: Math.cos(a) * v,
          vy: 4 + Math.random() * 5,
          vz: Math.sin(a) * v * 0.6 + 1,
          r: a,
          spin: 4 + Math.random() * 7,
          life: 2.2 + Math.random(),
          fade: 0.5,
          c: PARTY[i % 6],
        });
      }
  };
  let show = 0,
    burstT = 0,
    sky = [0, 0],
    now = null,
    sent = 0;
  const burst = (onSound) => {
    const x = sky[0] + (Math.random() - 0.5) * 46,
      y = 21 + Math.random() * 13,
      z = sky[1] - Math.random() * 12,
      c = PARTY[Math.floor(Math.random() * 6)],
      v = 9 + Math.random() * 6;
    for (let i = 0; i < 56; i++) {
      const u = 1 - (2 * (i + 0.5)) / 56,
        a = i * 2.4,
        r = Math.sqrt(1 - u * u);
      add(sparks, {
        x,
        y,
        z,
        vx: Math.cos(a) * r * v,
        vy: u * v,
        vz: Math.sin(a) * r * v,
        r: 0,
        spin: 0,
        life: 1.5 + Math.random() * 0.5,
        fade: 1.1,
        c: i % 4 ? c : 0xffffff,
      });
    }
    onSound("boom", { x, z });
  };

  /* the parcel is on the step: up goes the shutter */
  const land = (onSound) => {
    const s = shops[now.i];
    s.parcel.position.set(s.step, 0.12, s.front + 0.35);
    s.parcel.rotation.y = 0.3;
    s.parcel.scale.setScalar(1.5);
    s.opening = true;
    cheer(s.door, s.front + 0.8);
    onSound("shutter");
    now.landed();
    now = null;
  };

  return {
    shops,
    /* parcels handed over so far, 0 to 6 */
    get delivered() {
      return sent;
    },
    /* the shop the top parcel is for, or -1 when the back is empty */
    get next() {
      return sent < ROUTE.length ? ROUTE[sent] : -1;
    },
    visible(on) {
      root.visible = load.visible = on;
    },
    reset() {
      shops.forEach((s) => Object.assign(s, { open: 0, done: false, parcel: null }));
      parcels.forEach(stack);
      sent = 0;
      now = null;
      show = 0;
      paper.list = [];
      sparks.list = [];
    },
    /* from: where the cat is. The parcel flies to the step, the shutter goes up, and landed() is called. */
    deliver(i, from, landed) {
      if (now) land(() => {});
      const p = parcels[sent++];
      root.add(p);
      shops[i].done = true;
      shops[i].parcel = p;
      now = { i, t: 0, from, landed };
    },
    spark(x, y, z, c) {
      if (!reduce)
        add(sparks, {
          x,
          y,
          z,
          vx: (Math.random() - 0.5) * 5,
          vy: 1.5 + Math.random() * 3,
          vz: (Math.random() - 0.5) * 5,
          r: 0,
          spin: 0,
          life: 0.35 + Math.random() * 0.25,
          fade: 0.3,
          size: 0.22,
          c,
        });
    },
    finale(x, z) {
      show = reduce ? 0 : 14;
      sky = [x, z];
      burstT = 0.3;
      cheer(x + 2, 1.4);
    },
    update(dt, t, speed, onSound) {
      load.rotation.z = reduce ? 0 : Math.sin(t * 9) * 0.02 * Math.min(1, speed / 6);
      load.rotation.x = reduce ? 0 : Math.sin(t * 6.3) * 0.025 * Math.min(1, speed / 6);
      if (now) {
        const s = shops[now.i],
          u = Math.min(1, (now.t += dt) / TOSS),
          f = now.from;
        s.parcel.position.set(
          lerp(f.x, s.step, u),
          lerp(f.y + 1.5, 0.12, u) + Math.sin(u * Math.PI) * 1.5,
          lerp(f.z, s.front + 0.35, u),
        );
        s.parcel.rotation.set(reduce ? 0 : -u * 6.28, 0.3 * u, 0);
        s.parcel.scale.setScalar(1.1 + 0.4 * u);
        if (u === 1) land(onSound);
      }
      for (const s of shops) {
        if (!s.done) s.opening = false;
        if (s.opening && s.open < 1) {
          s.open = Math.min(1, s.open + dt * 2);
          if (!reduce) s.parcel.scale.y = 1.5 * (1 - 0.4 * Math.sin(Math.min(1, s.open * 2.5) * Math.PI)); // a soft landing
        }
        const e = 1 - (1 - s.open) ** 3;
        s.shutter.scale.y = Math.max(0.04, 1 - e);
        s.shutter.visible = s.open < 1;
        s.gala.visible = s.open > 0.4;
      }
      if (show > 0) {
        show -= dt;
        if ((burstT -= dt) < 0) {
          burstT = 0.35 + Math.random() * 0.5;
          burst(onSound);
        }
      }
      if (paper.list.length || paper.m.count) fly(paper, dt, 1.6, 6);
      if (sparks.list.length || sparks.m.count) fly(sparks, dt, 1.5, 4);
    },
  };
}
