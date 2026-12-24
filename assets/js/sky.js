/* The day of the delivery round, and the small life along the road: lamps, lanterns, birds and petals.
   Everything here is instanced and moved by its shader, so each kind costs one draw call however many there are.
   Hours run from 0 (noon, nothing delivered) to 6 (night, all delivered). */

/* same fields as DAY in town.js, plus: sp where the light stands, orb where the sun or moon hangs in the sky
   (+x is down the road), disc its colour, size its radius */
export const ROUND = [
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
    sp: [15, 46, 27],
    orb: [0.5, 0.86, 0.1],
    disc: 0xfffbe8,
    size: 0.05,
  },
  {
    top: 0x226cd2,
    mid: 0x6fb8ee,
    low: 0xf6f2d6,
    cl: 0xffffff,
    cs: 0x9fb8ea,
    sea: 0x2682cc,
    glint: 0xffffff,
    sun: 0xffeab8,
    si: 2.25,
    amb: 0x95a2f8,
    ai: 1.72,
    fog: 0xd2e4e4,
    glow: 0xfff0c4,
    sp: [18, 43, 27],
    orb: [0.76, 0.64, 0.06],
    disc: 0xfff8da,
    size: 0.05,
  },
  {
    top: 0x3079d0,
    mid: 0xa2c8de,
    low: 0xffe29a,
    cl: 0xfff8e2,
    cs: 0xc4abc8,
    sea: 0x3a88c4,
    glint: 0xfff0c0,
    sun: 0xffd27e,
    si: 2.4,
    amb: 0x9c9cf0,
    ai: 1.66,
    fog: 0xf8dea6,
    glow: 0xffe4a0,
    sp: [24, 37, 26],
    orb: [0.92, 0.38, 0.03],
    disc: 0xfff2be,
    size: 0.052,
  },
  {
    top: 0x4472c0,
    mid: 0xf4bd8a,
    low: 0xffd880,
    cl: 0xfff0c8,
    cs: 0xcf8a90,
    sea: 0x5c7cb4,
    glint: 0xffe2a0,
    sun: 0xffc06c,
    si: 2.55,
    amb: 0x9a90ec,
    ai: 1.7,
    fog: 0xf9c88e,
    glow: 0xffd070,
    sp: [32, 28, 23],
    orb: [0.98, 0.185, 0.02],
    disc: 0xfff0b0,
    size: 0.056,
  },
  {
    top: 0x3c3c90,
    mid: 0xe2627e,
    low: 0xffa45a,
    cl: 0xffbc8c,
    cs: 0x824c9a,
    sea: 0x664c94,
    glint: 0xffc08a,
    sun: 0xff8f60,
    si: 2.15,
    amb: 0x8c7ee4,
    ai: 1.64,
    fog: 0xf0967a,
    glow: 0xff9a50,
    sp: [35, 23, 20],
    orb: [0.995, 0.095, 0.02],
    disc: 0xffe08a,
    size: 0.062,
  },
  {
    top: 0x131a5e,
    mid: 0x54409a,
    low: 0xf08c80,
    cl: 0xc48cc0,
    cs: 0x34337e,
    sea: 0x2f3280,
    glint: 0xffb0a0,
    sun: 0xd4b4ff,
    si: 1.45,
    amb: 0x827ee6,
    ai: 1.8,
    fog: 0x8c649e,
    glow: 0xff8a70,
    sp: [30, 28, 24],
    orb: [0.99, -0.09, 0.02],
    disc: 0xff9a5a,
    size: 0.062,
  },
  {
    top: 0x070d3c,
    mid: 0x172a78,
    low: 0x4262b8,
    cl: 0x7088d8,
    cs: 0x1c2a70,
    sea: 0x16245f,
    glint: 0xa8bcff,
    sun: 0xd8cfff,
    si: 1.4,
    amb: 0x9691ea,
    ai: 1.95,
    fog: 0x31489c,
    glow: 0x8fa6ff,
    sp: [24, 34, 26],
    orb: [0.98, 0.165, 0.045],
    disc: 0xf4f2dc,
    size: 0.04,
  },
];

const HUSH = 1e9; // a launch time that never comes

export function createLife({ THREE, scene, ramp, Batch, box, toon, C, F, U, doors, lamps, surface, reduce, touch }) {
  const root = new THREE.Group();
  root.visible = false;
  scene.add(root);
  const hour = { value: 0 },
    reach = { value: touch ? 110 : 190 },
    tint = { value: new THREE.Color() },
    shade = { value: new THREE.Color() };
  let seed = 5;
  const rnd = () => (seed = (seed * 16807) % 2147483647) / 2147483647;
  const quad = [-1, -1, 0, 1, -1, 0, 1, 1, 0, -1, -1, 0, 1, 1, 0, -1, 1, 0];
  /* one mesh of n copies; fields: name -> [size, numbers] */
  const many = (pos, fields, mat) => {
    const g = new THREE.InstancedBufferGeometry();
    g.setAttribute("position", new THREE.Float32BufferAttribute(pos, 3));
    let n = 0;
    for (const k in fields) {
      const [w, list] = fields[k];
      g.setAttribute(k, new THREE.InstancedBufferAttribute(new Float32Array(list), w));
      n = list.length / w;
    }
    g.instanceCount = n;
    const m = new THREE.Mesh(g, mat);
    m.frustumCulled = m.matrixAutoUpdate = false;
    root.add(m);
    return m;
  };

  /* ---------- light: halos in the air, and pools on whatever is under them ---------- */
  const AMBER = [1, 0.78, 0.42],
    COOL = [0.8, 0.9, 1],
    WARM = [0.31, 0.2, 0], // what a lamp adds to the ground
    PALE = [0.16, 0.2, 0.22],
    halo = { at: [3, []], hue: [4, []], on: [1, []] },
    pool = { at: [3, []], u: [3, []], v: [3, []], hue: [4, []], on: [1, []] };
  const shine = (x, y, z, size, on, hue = AMBER, core = 1) => {
    halo.at[1].push(x, y, z);
    halo.hue[1].push(...hue.map((c) => c * core), size / 2);
    halo.on[1].push(on);
  };
  // kind: 0 a round pool, 1 light falling out of a doorway, 2 light rising up a wall
  const wash = (at, u, v, on, k = 1, kind = 0, hue = WARM) => {
    pool.at[1].push(...at);
    pool.u[1].push(...u);
    pool.v[1].push(...v);
    pool.hue[1].push(...hue.map((c) => c * k), kind);
    pool.on[1].push(on);
  };
  const floor = (x, z) => (z < -5 && x > 112 && x < 140 ? 1 : Math.max(surface(x, z), x > 280 ? 0.06 : 0.14)) + 0.03;
  // the street lights up from the crossing towards the station, one lamp after another
  const wave = (x) =>
    x > 280 ? 4.1 + rnd() * 0.9 : 3.72 + Math.min(1, Math.max(0, (x + 40) / 170)) * 0.95 + rnd() * 0.1;
  for (const [x, y, z, s] of lamps) {
    const on = wave(x),
      low = y < 2,
      street = y > 4 && y < 7 && s < 5;
    shine(x, y, z, Math.min(s, 6) * (s === 1.6 ? 1.3 : 0.9), on, low ? COOL : AMBER, low ? 0.5 : s === 1.6 ? 1.3 : 0.8); // 1.6: shop lanterns
    if (street) wash([x, floor(x, z + 0.6), z + 0.6], [5.6, 0, 0], [0, 0, -4.2], on, 0.95);
    else if (low) wash([x, floor(x, z + 0.5), z + 0.5], [2, 0, 0], [0, 0, -1.6], on, 1, 0, PALE);
  }
  for (const d of doors) {
    if (d.x > 900) continue;
    const on = wave(d.x) + 0.25,
      z = d.z + d.face * 0.5;
    wash([d.x, floor(d.x, z), z], [1.7, 0, 0], [0, 0, d.face * 1.9], on, 0.9, 1);
    if (d.x > 280) continue;
    // the board over the shop, lit from below
    const w = d.shop === undefined ? d.z + d.face * -0.42 : F + 0.33;
    if (d.kind !== "home")
      wash([d.x + (d.shop === undefined ? 1.6 : -1.7), 4.5, w], [4.3, 0, 0], [0, 1.4, 0], on, 0.8, 2);
  }

  /* ---------- paper lanterns strung over the road, from the power poles to the shops opposite ---------- */
  const STRINGS = [
    [-4.5, -5.5],
    [15.5, 17.5],
    [32, 30],
    [48, 50.5],
    [64, 64],
    [80, 84.5],
    [96, 97.5],
    [113, 119],
  ];
  const HUES = [0xe2452f, 0xfff0cf, 0xffc928].map((c) => new THREE.Color(c)),
    PER = 9;
  let lanterns, wires;
  {
    const p = [];
    [
      [0, 0],
      [0.14, 0],
      [0.14, -0.08],
      [0.27, -0.16],
      [0.34, -0.37],
      [0.27, -0.58],
      [0.14, -0.66],
      [0.14, -0.74],
      [0, -0.74],
    ].forEach(([x, y]) => p.push(new THREE.Vector2(x, y - 0.1)));
    const g = new THREE.LatheGeometry(p.reverse(), touch ? 7 : 10),
      y = g.attributes.position,
      c = [];
    for (let i = 0; i < y.count; i++) {
      const cap = y.getY(i) > -0.2 || y.getY(i) < -0.75;
      c.push(...(cap ? [0.06, 0.07, 0.16] : [1, 1, 1]));
    }
    g.setAttribute("color", new THREE.Float32BufferAttribute(c, 3));
    const n = STRINGS.length * PER,
      on = new Float32Array(n),
      mat = new THREE.MeshToonMaterial({ vertexColors: true, gradientMap: ramp });
    mat.onBeforeCompile = (sh) => {
      sh.uniforms.time = U.time;
      sh.uniforms.hour = hour;
      sh.vertexShader =
        "attribute float on; uniform float time, hour; varying float lit;\n" +
        sh.vertexShader.replace(
          "#include <begin_vertex>",
          `#include <begin_vertex>
          float o = instanceMatrix[3].x*1.7 + instanceMatrix[3].z*.45, a = sin(time*1.25 + o)*.16 + sin(time*2.9 + o*2.)*.04;
          transformed.xy = mat2(cos(a), sin(a), -sin(a), cos(a))*transformed.xy;
          lit = smoothstep(on, on + .14, hour)*(.9 + .1*sin(time*2.3 + o*5.));`,
        );
      // an outline without a second draw: whatever turns away from the eye is ink
      sh.fragmentShader =
        "varying float lit;\n" +
        sh.fragmentShader.replace(
          "#include <opaque_fragment>",
          `outgoingLight = mix(outgoingLight + vColor*.16, vColor*1.15 + vec3(.25, .1, .0)*vColor, lit*.92);
          float rim = dot(normalize(normal), normalize(vViewPosition));
          outgoingLight = mix(vec3(.0091, .0144, .0685), outgoingLight, smoothstep(.26, .34, rim));
          #include <opaque_fragment>`,
        );
    };
    lanterns = new THREE.InstancedMesh(g, mat, n);
    lanterns.frustumCulled = false;
    const b = new Batch(),
      m = new THREE.Matrix4();
    STRINGS.forEach(([x0, x1], s) => {
      const from = [x0, 7.7, -0.75],
        to = [x1, 5.45, 10.55],
        at = (t) => [
          from[0] + (to[0] - from[0]) * t,
          from[1] + (to[1] - from[1]) * t - 4 * t * (1 - t) * 0.95,
          from[2] + (to[2] - from[2]) * t,
        ];
      for (let i = 0; i < PER; i++) {
        const [x, y, z] = at((i + 0.7) / (PER + 0.4)),
          k = s * PER + i,
          q = i % 2 ? 1 : (s + i / 2) % 3 === 1 ? 2 : 0;
        on[k] = 3.75 + s * 0.11 + i * 0.035;
        lanterns.setMatrixAt(k, m.makeRotationY(s + i).setPosition(x, y, z));
        lanterns.setColorAt(k, HUES[q]);
        if (!touch || i % 2 === 0) shine(x, y - 0.45, z, 2.3, on[k], q ? AMBER : [1, 0.5, 0.26], 0.34);
      }
      const N = 14;
      for (let i = 0; i < N; i++) {
        const [x, y, z] = at(i / N),
          [X, Y, Z] = at((i + 1) / N),
          flat = Math.hypot(X - x, Z - z);
        box(
          b,
          (x + X) / 2,
          (y + Y) / 2,
          (z + Z) / 2,
          0.035,
          0.035,
          Math.hypot(flat, Y - y) + 0.02,
          C.dark,
          Math.atan2(X - x, Z - z),
          -Math.atan2(Y - y, flat),
        );
      }
      wash([(x0 + x1) / 2, 0.17, 4.7], [3, 0, 0], [0, 0, -5.4], 3.85 + s * 0.11, 0.6);
    });
    g.setAttribute("on", new THREE.InstancedBufferAttribute(on, 1));
    wires = b.build(toon, null, { cast: false, receive: false });
    wires.matrixAutoUpdate = lanterns.matrixAutoUpdate = false;
    root.add(lanterns, wires);
  }

  /* a lamp stutters for a moment as it comes on. */
  const START = `uniform float hour, time, reach; attribute float on;
      float glow(float far){ float k = smoothstep(on, on + .1, hour);
        if (k < 1.) k *= step(.4, fract(sin(floor(time*13.) + on*91.7)*437.5));
        return k*(1. - smoothstep(reach*.65, reach, far)); }`,
    uniforms = { hour, reach, time: U.time },
    lit = {
      transparent: true,
      depthWrite: false,
      uniforms,
      blending: THREE.CustomBlending,
      blendSrc: THREE.OneFactor,
      blendDst: THREE.OneFactor,
    };
  const pools = many(
    quad,
    pool,
    new THREE.ShaderMaterial({
      ...lit,
      side: THREE.DoubleSide,
      vertexShader: `${START} attribute vec3 at, u, v; attribute vec4 hue; varying vec2 q; varying vec4 c;
      void main(){ q = position.xy; vec4 p = viewMatrix*vec4(at + u*q.x + v*q.y, 1.); float k = glow(-(viewMatrix*vec4(at, 1.)).z);
        c = vec4(hue.rgb*k, hue.w); gl_Position = k > .0 ? projectionMatrix*p : vec4(2., 2., 2., 1.); }`,
      fragmentShader: `varying vec2 q; varying vec4 c;
      void main(){ float f;
        if (c.w > 1.5) { float d = q.y*.5 + .5; f = (1. - d)*(1. - d)*smoothstep(1., .55, abs(q.x))*smoothstep(0., .06, d); }
        else if (c.w > .5) { float d = q.y*.5 + .5; f = smoothstep(1., .8, abs(q.x)/(.62 + .38*d))*(.45*smoothstep(1., .85, d) + .55*smoothstep(.62, .5, d)); }
        else { float r = length(q); f = .34*smoothstep(1., .84, r) + .34*smoothstep(.72, .6, r) + .32*smoothstep(.42, .3, r); }
        gl_FragColor = vec4(c.rgb*f, 1.); }`,
    }),
  );
  pools.renderOrder = -1;
  const halos = many(
    quad,
    halo,
    new THREE.ShaderMaterial({
      ...lit,
      vertexShader: `${START} attribute vec3 at; attribute vec4 hue; varying vec2 q; varying vec4 c;
      void main(){ q = position.xy; vec4 p = viewMatrix*vec4(at, 1.); float k = glow(-p.z); c = vec4(hue.rgb*k, step(1.2, hue.w)); p.xyz *= 1. - .35/max(1., length(p.xyz));
        p.xy += q*hue.w; gl_Position = k > .0 ? projectionMatrix*p : vec4(2., 2., 2., 1.); }`,
      fragmentShader: `varying vec2 q; varying vec4 c; // big lamps show a bulb
      void main(){ float r = length(q), h = max(0., 1. - r); gl_FragColor = vec4(c.rgb*(h*h*.5 + .6*c.w*smoothstep(.17, .1, r)), 1.); }`,
    }),
  );

  /* ---------- birds: sparrows on the ground and on the wires, off as the cat comes; gulls over the shore ---------- */
  const flocks = [];
  const bird = { at: [3, []], way: [4, []], hue: [3, []], go: [1, []] }; // way: heading, size, own number, kind (0 sits, 1 circles)
  const perch = (x, y, z, h, size, kind, hue) => {
    bird.at[1].push(x, y, z);
    bird.way[1].push(h, size, rnd(), kind);
    bird.hue[1].push(...new THREE.Color(hue).toArray());
    bird.go[1].push(HUSH);
  };
  const flock = (x, z, n, near, place) => {
    const from = bird.go[1].length;
    for (let i = 0; i < n; i++) perch(...place(i));
    flocks.push({ x, z, near, from, n, away: false });
  };
  const DOVE = [0xffffff, 0xdfe4f6, 0xb9c3e2],
    ground = (x, z, n) =>
      flock(x, z, n, 8, (i) => {
        const a = i * 2.4,
          r = 0.5 + Math.sqrt(i) * 0.72,
          X = x + Math.cos(a) * r * 1.4,
          Z = z + Math.sin(a) * r;
        return [X, Math.max(surface(X, Z), 0) + 0.02, Z, rnd() * 6.28, 0.95, 0, DOVE[i % 3]];
      }),
    // the lowest of the four wires between two poles, as town.js hangs them
    wire = (x0, x1, n) =>
      flock((x0 + x1) / 2, 2, n, 25, (i) => {
        const t = 0.3 + (i + rnd() * 0.5) * 0.055;
        return [
          x0 + (x1 - x0) * t,
          7.44 - 3.4 * t * (1 - t),
          -0.46,
          1.57 + (rnd() > 0.7 ? 3.14 : 0),
          0.85,
          0,
          0x2c3568,
        ];
      });
  ground(0.5, 3.6, 10);
  wire(-20.5, -4.5, 6);
  wire(32, 48, 8);
  ground(48, 6, 7);
  wire(64, 80, 7);
  ground(80, 1.9, 7);
  wire(96, 113, 8);
  ground(117, 3.4, 10);
  for (let i = 0; i < 6; i++)
    perch(-24 + i * 7, 7.5 + ((i * 5) % 4) * 1.5, -19 - ((i * 3) % 5) * 4, 0, 2.1, 1, 0xffffff);
  for (let i = 0; i < 4; i++) perch(262 + i * 9, 13 + (i % 3) * 2, 18 - i * 9, 0, 2.1, 1, 0xffffff);
  const body = [],
    round = [];
  let wings = 0;
  {
    // facing +x: two balls, a beak and a tail, then the wings, flat, with z for the distance from the hinge
    const egg = (x, y, r, sx, sy, sz, tilt = 0) => {
      const g = new THREE.OctahedronGeometry(1, touch ? 1 : 2),
        p = g.attributes.position,
        v = new THREE.Vector3(),
        c = Math.cos(tilt),
        n = Math.sin(tilt);
      for (let i = 0; i < p.count; i++) {
        v.fromBufferAttribute(p, i);
        const X = v.x * r * sx,
          Y = v.y * r * sy;
        body.push(x + X * c - Y * n, y + X * n + Y * c, v.z * r * sz);
        round.push(v.x * c - v.y * n, v.x * n + v.y * c, v.z);
      }
      g.dispose();
    };
    const tri = (up, ...a) => a.forEach((v) => (body.push(...v), round.push(...up)));
    egg(0, 0.19, 0.17, 1.35, 0.92, 0.95, 0.3);
    egg(0.2, 0.38, 0.105, 1, 1, 1);
    tri([0.5, 0, 0], [0.42, 0.36, 0], [0.28, 0.4, 0.045], [0.28, 0.34, -0.045]);
    tri([0.5, 0, 0], [0.42, 0.36, 0], [0.28, 0.4, -0.045], [0.28, 0.34, 0.045]);
    tri([0, 1, 0], [-0.1, 0.2, 0.05], [-0.44, 0.1, 0.09], [-0.44, 0.1, -0.09]);
    tri([0, 1, 0], [-0.1, 0.2, 0.05], [-0.44, 0.1, -0.09], [-0.1, 0.2, -0.05]);
    wings = body.length / 3;
    for (const s of [1, -1]) {
      tri([0, 1, 0.01 * s], [0.16, 0.26, 0.1 * s], [-0.17, 0.24, 0.1 * s], [-0.13, 0.25, 0.46 * s]);
      tri([0, 1, 0.01 * s], [0.16, 0.26, 0.1 * s], [-0.13, 0.25, 0.46 * s], [0.03, 0.26, 0.48 * s]);
      tri([0, 1, 0.01 * s], [0.03, 0.26, 0.48 * s], [-0.13, 0.25, 0.46 * s], [-0.18, 0.24, 0.82 * s]);
    }
  }
  const birds = many(
    body,
    bird,
    new THREE.ShaderMaterial({
      side: THREE.DoubleSide,
      uniforms: { time: U.time, reach, tint, shade },
      vertexShader: `uniform float time, reach; attribute vec3 at, hue; attribute vec4 way; attribute float go; attribute vec3 round; varying vec3 c, nn, ee;
      void main(){ vec3 p = position, m = round; float n = way.z, a = max(0., time - go), air = way.w > .5 ? 1. : step(.0001, a), h = way.x, w = max(0., abs(p.z) - .1), s = sign(p.z);
        c = p.x > .29 && w < .01 ? vec3(1., .42, .08) : hue;
        if (gl_VertexID >= ${wings}) { // a wing: folded along the back, or beating
          float beat = way.w > .5 ? sin(time*5. + n*9.)*.5*(.4 + .6*max(0., sin(time*.7 + n*9.))) + .12 : sin(time*(24. + n*6.) + n*20.)*.95 + .25;
          c = mix(hue, vec3(.05, .07, .25), step(.35, w)*step(way.w, .5)); if (air < .5) { p = vec3(p.x*.9 - w*.42 - .02, .3 - w*.22, s*.165); m = vec3(0., .5, s); } else { p.y += sin(beat)*w; p.z = s*(.1 + cos(beat)*w); } }
        if (air < .5) { // a look round, a peck, a hop
          float k = step(.45, sin(time*1.7 + n*40.))*step(at.y, 3.); p.xy = mat2(cos(k*.7), -sin(k*.7), sin(k*.7), cos(k*.7))*p.xy;           h += floor(sin(time*.8 + n*30.)*1.6)*.7; p.y += max(0., sin(time*9. + n*50.))*.1*step(.8, sin(time*1.1 + n*70.)); }
        vec3 q = at; float size = way.y;
        if (way.w > .5) { float o = n*9.; q.x += sin(time*.16 + o)*13.; q.y += sin(time*.6 + o)*.6; h = cos(time*.16 + o) > 0. ? 0. : 3.14; }
        else if (a > 0.) { // up and away down the road, fanning out
          float r = a*a/(a + .35), f = (n - .5)*2.2 + .35*sin(a*.9 + n*9.); h = -f;
          q += vec3(cos(f)*r*(7. + n*3.), r*(2.9 + n*1.6) + sin(a*2.5 + n*12.)*.25, sin(f)*r*(5. + n*3.)); size *= 1. - smoothstep(4.5, 6.5, a); }
        p *= size; q += vec3(cos(h)*p.x + sin(h)*p.z, p.y, -sin(h)*p.x + cos(h)*p.z);
        nn = vec3(cos(h)*m.x + sin(h)*m.z, m.y, -sin(h)*m.x + cos(h)*m.z); ee = cameraPosition - q;
        vec4 e = viewMatrix*vec4(q, 1.); gl_Position = -e.z > reach ? vec4(2., 2., 2., 1.) : projectionMatrix*e; }`,
      fragmentShader: `uniform vec3 tint, shade; varying vec3 c, nn, ee;
      void main(){ vec3 n = normalize(nn); float rim = abs(dot(n, normalize(ee))), far = dot(ee, ee);
        vec3 col = c*mix(shade, tint, step(.1, dot(n, vec3(.35, .75, .55)))); // ink where it turns away, near enough to see
        gl_FragColor = vec4(mix(vec3(.0091, .0144, .0685), col, max(step(.34, rim), smoothstep(500., 1100., far))), 1.);
        #include <colorspace_fragment>
      }`,
    }),
  );
  birds.geometry.setAttribute("round", new THREE.Float32BufferAttribute(round, 3));
  const go = birds.geometry.attributes.go;
  function scatter(me, t) {
    for (const f of flocks) {
      const d = Math.hypot(f.x - me.x, f.z - me.z);
      if (!f.away && (d < f.near || (hour.value > 4.7 && f.near < 20))) {
        f.away = true; // small birds are gone by nightfall
        for (let i = 0; i < f.n; i++) go.array[f.from + i] = t + ((i * 5) % 7) * 0.05;
        go.needsUpdate = true;
      } else if (f.away && d > 70 && hour.value < 4) {
        f.away = false;
        go.array.fill(HUSH, f.from, f.from + f.n);
        go.needsUpdate = true;
      }
    }
  }

  /* ---------- petals by day, amber leaves towards evening: a box of them that wraps round the viewer ---------- */
  const petal = { own: [4, []] },
    fall = { value: 1 },
    leaf = { value: new THREE.Color() },
    PINK = new THREE.Color(0xffc4d8),
    GOLD = new THREE.Color(0xffa23c);
  for (let i = 0; i < (touch ? 48 : 110); i++) petal.own[1].push(rnd(), rnd(), rnd(), rnd());
  const petals = many(
    quad,
    petal,
    new THREE.ShaderMaterial({
      side: THREE.DoubleSide,
      uniforms: { time: U.time, fall, leaf, tint },
      vertexShader: `uniform float time, fall; attribute vec4 own; varying vec2 q; varying float s;
      void main(){ q = position.xy; float n = own.w, t = time; vec3 box = vec3(46., 8.5, 34.), p = own.xyz*box;
        p += vec3(-t*(1. + n) + sin(t*.7 + n*40.)*.9, -t*(.55 + n*.35), t*.35 + sin(t*.9 + n*60.)*.7);
        vec3 mid = vec3(cameraPosition.x, 0., cameraPosition.z); p.xz = mod(p.xz - mid.xz + box.xz*.5, box.xz) - box.xz*.5 + mid.xz; p.y = mod(p.y, box.y) + .2;
        float a = t*(1.5 + n*2.) + n*30., b = t*1.1 + n*9.; vec3 u = vec3(cos(a), sin(a)*.6, sin(b)*.5), v = vec3(-sin(a)*.5, cos(b), cos(a)*.7);
        s = .82 + .18*sin(a); float size = (.055 + .045*own.x)*step(n, fall)*smoothstep(1.5, 4., distance(p, cameraPosition));
        gl_Position = projectionMatrix*viewMatrix*vec4(p + (u*q.x*1.35 + v*q.y)*size, 1.); }`,
      fragmentShader: `uniform vec3 leaf, tint; varying vec2 q; varying float s;
      void main(){ if (abs(q.y) > (1. - q.x*q.x)*(.75 + .25*q.x)) discard; gl_FragColor = vec4(leaf*tint*s, 1.);
        #include <colorspace_fragment>
      }`,
    }),
  );

  /* tint: what the light makes of a white wall, in the sun and out of it */
  const over = 1 / Math.PI;
  return {
    root,
    reset() {
      flocks.forEach((f) => (f.away = false));
      go.array.fill(HUSH);
      go.needsUpdate = true;
    },
    update(h, t, me, sun, amb) {
      root.visible = !me.inside;
      if (me.inside) return;
      hour.value = h;
      shade.value.copy(amb.color).multiplyScalar(amb.intensity * over);
      tint.value
        .copy(sun.color)
        .multiplyScalar(sun.intensity * over)
        .add(shade.value);
      pools.visible = halos.visible = h > 3.6;
      fall.value = Math.min(1, Math.max(0, (5 - h) / 1.4));
      petals.visible = !reduce && fall.value > 0.01;
      leaf.value.copy(PINK).lerp(GOLD, Math.min(1, Math.max(0, (h - 1.8) / 1.4)));
      if (!reduce) scatter(me, t);
    },
  };
}
