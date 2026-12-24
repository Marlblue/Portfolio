/* Every sound is synthesised here, so there is nothing to download. Off until the visitor asks for it.
   A small theme carries it and gains a layer with each parcel delivered; the town and the effects sit around it.
   Everything passes one limiter, and nothing runs while the sound is off or the tab is hidden. */
const hz = (n) => 440 * 2 ** ((n - 69) / 12);
const clamp = (v, a = 0, b = 1) => Math.max(a, Math.min(b, v));
const pick = (l) => l[Math.floor(Math.random() * l.length)];

/* ---------- the theme, in G: a small seaside band, bossa in the hips ----------
   A bar is [bass, chord (low to high), melody in eighth notes, an answer for a second lead]; 0 = keep ringing.
   Melody idea: up a third, back, and lean down a step; each time it comes round it starts a step lower.
   Bass stays at or below 50, chords at or above 52, so the two never blur. MIDI note numbers. */
const bars = (...l) => l.map(([bass, chord, tune, reply]) => ({ bass, chord, tune, reply }));
const _ = [0, 0, 0, 0, 0, 0, 0, 0];
const C9 = [59, 62, 64, 67],
  D9 = [57, 60, 64, 66],
  D13 = [54, 60, 64, 71],
  Bm7 = [57, 59, 62, 66],
  Em7 = [55, 59, 62, 64],
  Am7 = [55, 60, 64, 67],
  G9 = [54, 59, 62, 69],
  G69 = [52, 57, 59, 62];
const VERSE = [
  [48, C9, [76, 0, 79, 76, 0, 74, 0, 0]],
  [50, D9, [0, 0, 69, 74, 0, 72, 0, 69]],
  [47, Bm7, [74, 0, 78, 74, 0, 71, 0, 0], [0, 0, 0, 0, 66, 0, 0, 0]],
  [40, Em7, [0, 0, 67, 71, 0, 69, 0, 67]],
];
export const PARTS = {
  // out of the door and down the hill
  A: bars(
    ...VERSE,
    [45, Am7, [72, 0, 76, 72, 0, 71, 0, 0], [0, 0, 0, 0, 67, 0, 0, 0]],
    [38, D13, [0, 0, 69, 0, 71, 0, 74, 0], [66, 0, 0, 0, 0, 0, 0, 0]],
    [43, G9, [71, 0, 0, 0, 69, 0, 0, 0]],
    [43, G69, _, [0, 0, 74, 78, 74, 0, 71, 0]],
  ),
  // the same road, looking up
  A2: bars(
    ...VERSE,
    [45, Am7, [72, 0, 76, 72, 0, 74, 0, 76]],
    [38, D13, [78, 0, 0, 76, 0, 74, 0, 0]],
    [43, G9, [74, 0, 0, 0, 71, 0, 0, 0], [0, 0, 0, 0, 0, 0, 78, 0]],
    [43, G69, _, [76, 0, 0, 74, 0, 0, 0, 0]],
  ),
  // along the water: long notes
  B: bars(
    [40, [55, 59, 62, 66], [71, 0, 0, 0, 0, 0, 74, 0], [0, 0, 78, 0, 76, 0, 0, 0]],
    [47, [54, 57, 62, 66], [69, 0, 0, 0, 0, 0, 66, 0], [0, 0, 0, 74, 0, 0, 0, 0]],
    [48, [52, 55, 59, 62], [67, 0, 0, 0, 64, 0, 67, 0]],
    [43, [55, 59, 62, 66], [71, 0, 0, 0, 0, 0, 0, 0], [0, 0, 74, 0, 78, 0, 0, 0]],
    [45, Am7, [72, 0, 0, 0, 0, 0, 71, 0]],
    [47, [57, 62, 66, 69], [74, 0, 0, 0, 0, 0, 69, 0], [0, 0, 0, 78, 0, 0, 0, 0]],
    [48, [57, 62, 64, 67], [76, 0, 0, 74, 0, 0, 72, 0]],
    [50, [55, 60, 64, 69], [74, 0, 0, 0, 0, 0, 0, 0], [0, 0, 76, 79, 76, 0, 74, 0]],
  ),
  // sitting on the wall: only pieces of the idea
  C: bars(
    [48, C9, [0, 0, 0, 0, 76, 0, 79, 76]],
    [48, C9, [0, 74, 0, 0, 0, 0, 0, 0]],
    [47, Bm7, [0, 0, 0, 0, 74, 0, 78, 74]],
    [47, Bm7, [0, 71, 0, 0, 0, 0, 0, 0]],
    [45, Am7, [0, 0, 0, 0, 72, 0, 76, 72]],
    [38, D13, [0, 71, 0, 0, 0, 0, 0, 0]],
    [43, G9, [69, 0, 0, 0, 0, 0, 0, 0]],
    [43, G69, _],
  ),
  // nobody plays: let the town be heard
  R: bars([43, null, _], [43, null, _], [43, null, _]),
};
export const FORM = ["A", "A2", "B", "R", "C", "A", "A2", "R", "B", "C", "A2", "R"];
const LINE = FORM.flatMap((part, turn) => PARTS[part].map((b, i) => ({ ...b, part, turn, i })));
export const BARS = LINE.length;
const COMP = [
  [1, 4],
  [2, 5],
  [1, 4, 7],
  [3, 6],
  [2, 4, 7],
]; // where the guitar brushes its chord
const PLUCKS = [[3, 6], [1, 4, 7], [2, 5], [5], [1, 3, 6], [4, 7], [2, 6]];
const FILLS = [[5, 6, 7], [4, 7], [3, 5, 6], [6]];
const lastIn = (tune, i) => {
  while (i >= 0 && !tune[i]) i--;
  return i < 0 ? 0 : tune[i];
};
const nextIn = (tune, i) => tune.find((n, k) => n && k > i) || 0;

/* One eighth note of the piece as a list of [who, note, length in eighths, strength].
   Changes come from rules that count bars in fives, sevens and elevens, so they do not line up again for hours. */
export function compose(step, layers, night) {
  const bar = Math.floor(step / 8),
    i = step % 8,
    cycle = Math.floor(bar / BARS),
    { bass, chord, tune, reply, part, i: b } = LINE[bar % BARS],
    then = LINE[(bar + 1) % BARS],
    l = [];
  if (!chord) return l;
  const layer = (n) => clamp(layers - n + 1),
    calm = part === "C",
    dark = night > 0.45,
    talk = layer(5) > 0.5 && !calm ? reply : null, // the second lead only speaks where it was given a line
    lines = [tune, ...(talk ? [talk] : [])],
    rubs = (a, b) => Math.abs(a - b) === 1 || Math.abs(a - b) === 13,
    // a note may not rub a half step against the chord, or against a lead, now or until its next note
    free = (n) =>
      !chord.some((x) => rubs(x, n)) &&
      lines.every((t) => [lastIn(t, i), nextIn(t, i)].every((m) => !m || !rubs(m, n))),
    fit = (len) => Math.min(len, 8 - i); // and it lets go with its chord

  /* lead: as written, or with a weak note left out, or with a step into the next bar */
  let n = tune[i],
    long = 1;
  const dress = (bar + cycle) % 7;
  if (n && dress === 3 && i % 2 && i > 4) n = 0;
  if (!n && dress === 5 && i === 7 && then.chord && then.tune[0]) {
    n = chord.map((x) => x + 12).find((x) => Math.abs(x - then.tune[0]) === 2) || 0;
    if (!free(n)) n = 0;
  }
  if (n) {
    while (i + long < 8 && !tune[i + long]) long++;
    if (i + long === 8 && then.chord && !then.tune[0] && !then.chord.some((x) => rubs(x, n))) long++; // over the bar line, if nobody is waiting there
    const v = [1, 0.8, 0.86, 0.92, 0.94, 0.86, 0.82, 0.74][i] * (calm ? 0.85 : 1);
    l.push([part === "B" && layers > 1.5 && cycle % 2 ? "vibe" : "lead", n, Math.min(long, 6), v]);
    if (layer(6) > 0.2 && i % 4 === 0) l.push(["bell", n + 12, fit(4), 0.5 * layer(6)]);
    // a second voice underneath, on the long notes
    if (layer(4) > 0.2 && long > 1 && !calm && (b + cycle) % 3 !== 2) {
      const under = chord.flatMap((x) => [x, x + 12]).filter((x) => n - x > 2 && n - x < 10 && x > 60 && free(x));
      if (under.length) l.push(["vibe", Math.max(...under), fit(Math.min(long, 4)), 0.55 * layer(4)]);
    }
  }
  if (talk?.[i]) {
    let much = 1;
    while (i + much < 8 && !talk[i + much]) much++;
    l.push(["breath", talk[i], Math.min(much, 4), layer(5)]);
  }

  /* chords: electric piano holds them; the guitar plays round it */
  if (i === 0) for (const x of chord) l.push(["keys", x, dark || calm || layers > 2.5 ? 7.4 : 4.4, 1]);
  if (i === 5 && !dark && !calm && layers <= 2.5 && b % 2 === 0)
    for (const x of chord.slice(1)) if (free(x)) l.push(["keys", x, 2.6, 0.7]);
  if (layer(3) > 0 && !calm && (dark ? i === 4 : COMP[(bar + cycle) % 5].includes(i)))
    for (const x of chord.slice(-3)) if (free(x)) l.push(["guitar", x, fit(3), layer(3) * (i % 2 ? 0.85 : 1)]);
  if (layer(6) > 0 && i === 0) for (const x of [chord[0], chord[2]]) l.push(["pad", x, 8, layer(6)]);

  /* plucks: small, high, in the gaps */
  const rolls = PLUCKS[(bar * 3 + cycle) % 7],
    at = rolls.indexOf(i);
  if (at >= 0 && !tune[i] && !talk?.[i] && !(dark && at)) {
    const x = chord[(bar + at * 2 + cycle) % 4] + 12;
    if (free(x)) l.push(["pluck", x, fit(2), calm ? 0.7 : 1]);
  }
  /* the last bar of a part turns the corner, a different way each time */
  if (b === 7 && !calm && !dark && !talk && layers > 0.5) {
    const k = FILLS[(bar + cycle * 3) % 4].indexOf(i);
    const x = chord[(k + bar) % 4] + 12;
    if (k >= 0 && free(x)) l.push(["pluck", x, fit(2), 1.1]);
  }

  /* bass: one, and the push before three. The fifth goes below when above would reach the chords */
  if (layer(1) > 0) {
    const fifth = bass + 7 > 50 ? bass - 5 : bass + 7,
      v = layer(1);
    if (i === 0) l.push(["bass", bass, dark || calm ? 6.5 : 2.6, v]);
    else if (!dark && !calm) {
      if (i === 3) l.push(["bass", fifth, 0.8, v * 0.6]);
      if (i === 4) l.push(["bass", fifth, 2.4, v * 0.85]);
      if (i === 7 && then.chord && bar % 5 !== 2) l.push(["bass", then.bass, 0.8, v * 0.55]);
    }
  }
  /* hands: shaker, then a brush and a soft heel on the floor */
  if (!calm) {
    const v = layer(2) * (dark ? 0.35 : 1);
    if (v && !(dark && i % 2 === 0)) l.push(["shaker", 0, 0, v * [0.55, 0.4, 0.8, 0.45, 0.55, 0.4, 0.9, 0.6][i]]);
    if (layer(4) > 0 && (i === 2 || i === 6) && !dark) l.push(["brush", 0, 0, layer(4)]);
    if (layer(3) > 0 && !dark && (i === 0 || (i === 3 && bar % 11 < 6)))
      l.push(["heel", 0, 0, layer(3) * (i ? 0.6 : 1)]);
  }
  return l;
}
const PENTA = [79, 81, 83, 86, 88, 91, 93, 95];

/* Engines: idle and top pitch, gears, how open the tone is, how much it putters, how loud */
const ENGINES = {
  scooter: { low: 58, high: 150, gears: 1, dull: 480, open: 950, putt: 0.5, v: 0.05 },
  car: { low: 42, high: 118, gears: 3, dull: 300, open: 760, putt: 0.22, v: 0.062 },
  truck: { low: 33, high: 78, gears: 4, dull: 260, open: 520, putt: 0.42, v: 0.07 },
  boat: { low: 36, high: 72, gears: 1, dull: 250, open: 460, putt: 0.6, v: 0.06 },
};
/* Paws: [pitch, length, level, a second, higher grain]; loose ground has grain and hisses, hard ground knocks */
const FLOORS = {
  stone: [620, 0.07, 0.2, 0],
  wood: [380, 0.1, 0.22, 0],
  grass: [1100, 0.12, 0.17, 0.05],
  sand: [1700, 0.16, 0.19, 0.03],
  gravel: [1900, 0.08, 0.19, 0.13],
};
/* Cat: [length, pitch points, vowel points, level]; points are spread evenly over the length */
const MEOWS = {
  mew: [0.34, [600, 800, 640], [520, 950, 700], 0.15],
  meow: [0.62, [500, 700, 620, 470], [450, 1000, 900, 560], 0.18],
  ask: [0.5, [470, 520, 640, 830], [450, 800, 950, 1000], 0.15],
  mrrp: [0.27, [330, 400, 560], [420, 520, 760], 0.17],
  proud: [0.95, [480, 720, 700, 560, 450], [450, 1050, 1000, 760, 500], 0.18],
};

export function createSound(ctx = new (window.AudioContext || window.webkitAudioContext)()) {
  /* ---------- the desk ---------- */
  const gain = (v, to) => {
    const g = ctx.createGain();
    g.gain.value = v;
    if (to) g.connect(to);
    return g;
  };
  const filter = (type, f, q, to) => {
    const b = ctx.createBiquadFilter();
    b.type = type;
    b.frequency.value = f;
    b.Q.value = q;
    b.connect(to);
    return b;
  };
  const squeeze = (threshold, ratio, knee, attack, release, to) => {
    const c = ctx.createDynamicsCompressor();
    Object.assign(c.threshold, { value: threshold });
    Object.assign(c.ratio, { value: ratio });
    Object.assign(c.knee, { value: knee });
    Object.assign(c.attack, { value: attack });
    Object.assign(c.release, { value: release });
    c.connect(to);
    return c;
  };
  const panner = (p, to) => {
    if (!ctx.createStereoPanner) return gain(1, to); // old Safari: centre
    const n = ctx.createStereoPanner();
    n.pan.value = p;
    n.connect(to);
    return n;
  };
  const make = (ch, sec, fill) => {
    const b = ctx.createBuffer(ch, ctx.sampleRate * sec, ctx.sampleRate);
    for (let c = 0; c < ch; c++) fill(b.getChannelData(c));
    return b;
  };

  // last in line: straight up to 0.7, then bends, so no peak can ever pass 0.9
  const stop = ctx.createWaveShaper();
  stop.curve = Float32Array.from({ length: 4097 }, (_, i) => {
    const x = i / 2048 - 1,
      a = Math.abs(x);
    return a < 0.7 ? x : Math.sign(x) * (0.7 + 0.2 * Math.tanh((a - 0.7) / 0.2));
  });
  stop.connect(ctx.destination);
  const out = gain(0, squeeze(-10, 12, 6, 0.003, 0.18, gain(0.62, stop)));

  /* pink noise: falls off towards the top like real wind and water, where white noise hisses */
  const pink = make(1, 6, (d) => {
    let a = 0,
      b = 0,
      c = 0;
    for (let i = 0; i < d.length; i++) {
      const w = Math.random() * 2 - 1;
      a = 0.99765 * a + w * 0.099;
      b = 0.963 * b + w * 0.2965;
      c = 0.57 * c + w * 1.0527;
      d[i] = (a + b + c + w * 0.1848) * 0.16;
    }
    const n = (ctx.sampleRate * 0.5) | 0,
      m = d.length - n;
    for (let i = 0; i < n; i++) {
      const k = i / n;
      d[m + i] = d[m + i] * Math.sqrt(1 - k) + d[i] * Math.sqrt(k);
    }
  });
  /* one open-air reverb for everything */
  const echo = ctx.createConvolver();
  echo.buffer = make(2, 2.2, (d) => {
    let y = 0;
    for (let i = 0; i < d.length; i++) {
      const k = i / d.length;
      y += (Math.random() * 2 - 1 - y) * (0.5 - 0.42 * k);
      d[i] = y * (1 - k) ** 3;
    }
  });
  echo.connect(out);
  const bus = (v, wet, to = out) => {
    const g = gain(v, to);
    g.connect(gain(wet, echo));
    return g;
  };

  /* music: seats on a small stage, one dimmer for the hour and one that makes room for the big moments */
  const room = gain(1, out),
    hour = gain(1, room),
    warmth = filter("lowpass", 5200, 0.3, filter("highpass", 38, 0.5, hour)),
    air = gain(0.42);
  hour.connect(air);
  const musicEcho = gain(1, echo); // follows the same dip as the dry sound
  air.connect(musicEcho);
  const seat = (p) => panner(p, warmth);
  const S = { lead: seat(-0.06), bass: seat(0), guitar: seat(0.34), pluck: seat(-0.42), vibe: seat(0.18) };
  Object.assign(S, { breath: seat(0.12), pad: seat(0), brush: seat(0.26), bell: seat(-0.3) });
  S.keys = seat(-0.12); // its sway from side to side is wired up below

  /* the town: outdoors goes dull behind a closed door */
  const outside = filter("lowpass", 9000, 0.2, out),
    fx = bus(1, 0.3),
    birds = bus(0, 0.7, outside),
    cricket = bus(0, 0.7, outside);

  /* ---------- voices ---------- */
  const live = new Set(),
    FEW = 30, // small sounds are left out beyond this many at once
    MANY = 44;
  const begin = (src, at, end, nodes) => {
    live.add(src);
    src.onended = () => {
      live.delete(src);
      src.disconnect();
      for (const n of nodes) n.disconnect();
    };
    src.stop(end);
  };
  const full = (small) => live.size >= (small ? FEW : MANY);
  const soon = (at) => Math.max(at, ctx.currentTime + 0.004);
  // up in a moment, down like something struck, and all the way to nothing before it stops
  const pluckEnv = (p, at, a, len, v) => {
    p.setValueAtTime(0, at);
    p.linearRampToValueAtTime(v, at + a);
    p.exponentialRampToValueAtTime(v * 0.003, at + len);
    p.linearRampToValueAtTime(0, at + len + 0.02);
  };
  const swellEnv = (p, at, a, len, r, v) => {
    p.setValueAtTime(0, at);
    p.linearRampToValueAtTime(v, at + a);
    p.setValueAtTime(v, Math.max(at + a, at + len - r));
    p.linearRampToValueAtTime(0, Math.max(at + a, at + len - r) + r);
  };
  const wave = (...partials) =>
    ctx.createPeriodicWave(new Float32Array(partials.length + 1), Float32Array.from([0, ...partials]), {
      disableNormalization: true,
    });
  const WAVES = {
    bass: wave(1, 0.55, 0.22, 0.08),
    flute: wave(1, 0.12, 0.05, 0.01),
    pad: wave(1, 0.35, 0.22, 0.1, 0.07, 0.04),
    horn: wave(1, 0.5, 0.35, 0.2, 0.1),
  };
  const source = (kind, f, at) => {
    const o = ctx.createOscillator();
    if (WAVES[kind]) o.setPeriodicWave(WAVES[kind]);
    else o.type = kind;
    o.frequency.setValueAtTime(f, at);
    return o;
  };
  /* one struck or bowed note. `cut` closes over its length, so overtones die away first */
  const note = (kind, f, when, len, v, to, { a = 0.006, r = 0, cut = 0, end = 0, small = false } = {}) => {
    if (full(small)) return;
    const at = soon(when),
      g = gain(0, to),
      nodes = [g];
    let into = g;
    if (cut) {
      into = filter("lowpass", cut, 0.3, g);
      into.frequency.setValueAtTime(cut, at);
      into.frequency.exponentialRampToValueAtTime(Math.max(180, Math.min(f * 1.3, cut)), at + len * 0.7);
      nodes.push(into);
    }
    const o = source(kind, f, at);
    if (end) o.frequency.exponentialRampToValueAtTime(end, at + len);
    o.connect(into);
    r ? swellEnv(g.gain, at, a, len, r, v) : pluckEnv(g.gain, at, a, len, v);
    o.start(at);
    begin(o, at, at + len + 0.05, nodes);
  };
  /* a breath of noise: a step, a wave, a rattle */
  const puff = (
    f,
    len,
    v,
    { at = ctx.currentTime, to = fx, type = "lowpass", q = 0.3, end = 0, a = 0.01, small } = {},
  ) => {
    if (full(small)) return;
    const t = soon(at),
      g = gain(0, to),
      b = filter(type, f, q, g),
      s = ctx.createBufferSource();
    s.buffer = pink;
    s.loop = true;
    s.loopStart = 0.5;
    s.connect(b);
    if (end) {
      b.frequency.setValueAtTime(f, t);
      b.frequency.exponentialRampToValueAtTime(end, t + len);
    }
    pluckEnv(g.gain, t, a, len, v);
    s.start(t, 0.5 + Math.random() * 5);
    begin(s, t, t + len + 0.05, [g, b]);
  };
  const pluck = (n, at, len, v, to = S.pluck) => {
    note("sine", hz(n), at, 0.3 + len, v, to, { a: 0.003, small: true });
    note("sine", hz(n) * 3.93, at, 0.09, v * 0.2, to, { a: 0.002, small: true });
  };
  const chime = (n, at, v, to = fx, small = false) => {
    note("sine", hz(n), at, 1.5, v, to, { a: 0.004, small });
    note("sine", hz(n) * 2.76, at, 0.45, v * 0.16, to, { a: 0.003, small: true });
  };
  const dip = (depth, hold) => {
    const t = ctx.currentTime;
    for (const p of [room.gain, musicEcho.gain]) {
      p.cancelScheduledValues(t);
      p.setTargetAtTime(depth, t, 0.06);
      p.setTargetAtTime(1, t + hold, 0.55);
    }
  };

  /* ---------- what never stops while the sound is on: sea, train, engine, wind, tyres ---------- */
  const osc = (type, f, to) => {
    const o = ctx.createOscillator();
    o.type = type;
    o.frequency.value = f;
    o.connect(to);
    o.start();
    return o;
  };
  const noise = (to) => {
    const s = ctx.createBufferSource();
    s.buffer = pink;
    s.loop = true;
    s.loopStart = 0.5;
    s.connect(to);
    s.start(0, 0.5 + Math.random() * 5);
  };
  if (S.keys.pan) osc("sine", 4.3, gain(0.22, S.keys.pan));
  const waves = gain(0, outside);
  {
    const w = gain(0.55, waves);
    osc("sine", 0.11, gain(0.3, w.gain));
    osc("sine", 0.071, gain(0.12, w.gain));
    const f = filter("lowpass", 520, 0.2, w);
    osc("sine", 0.11, gain(220, f.frequency));
    noise(f);
  }
  const railPan = panner(0, outside),
    train = gain(0, railPan);
  noise(filter("lowpass", 170, 0.5, train));
  const wind = gain(0, filter("bandpass", 420, 0.5, out)),
    skidTone = filter("bandpass", 900, 1.1, out),
    skid = gain(0, skidTone);
  noise(wind);
  noise(skid);
  const motor = gain(0, out),
    motorTone = filter("lowpass", 420, 0.4, motor),
    putter = gain(0.8, motorTone),
    puttDepth = gain(0, putter.gain),
    motorA = osc("sawtooth", 46, gain(0.42, putter)),
    motorB = osc("triangle", 92, gain(0.6, putter)),
    motorC = osc("sine", 23, puttDepth);

  /* ---------- the band ---------- */
  let night = 0,
    layers = 3,
    playing = false,
    delivered = 0,
    inside = false;
  let step = 0,
    nextStep = 0,
    chord = C9;
  // a nylon string: a burst of soft noise going round a loop that wears it down. Drawn once per pitch, then kept
  const strings = new Map();
  const string = (n) => {
    if (strings.has(n)) return strings.get(n);
    const N = Math.round(ctx.sampleRate / hz(n)),
      s = make(1, 1.4, (d) => {
        let y = 0,
          mean = 0;
        for (let i = 0; i < N; i++) mean += d[i] = y += (Math.random() * 2 - 1 - y) * 0.3;
        for (let i = 0; i < N; i++) d[i] -= mean / N;
        for (let i = N; i < d.length; i++) d[i] = 0.994 * (d[i - N] * 0.5 + (d[i - N + 1] || 0) * 0.5);
        let top = 0;
        for (const x of d) top = Math.max(top, Math.abs(x));
        for (let i = 0; i < d.length; i++) d[i] *= Math.min(1, i / 90) / top;
      });
    strings.set(n, { buffer: s, rate: (hz(n) * (N - 0.5)) / ctx.sampleRate });
    return strings.get(n);
  };
  const guitar = (n, when, len, v) => {
    if (full(true)) return;
    const at = soon(when),
      g = gain(0, S.guitar),
      s = ctx.createBufferSource(),
      { buffer, rate } = string(n);
    s.buffer = buffer;
    s.playbackRate.value = rate;
    s.connect(g);
    swellEnv(g.gain, at, 0.004, len, 0.12, v);
    s.start(at);
    begin(s, at, at + len + 0.05, [g]);
  };
  /* an electric piano: one tone gently bending another, brighter when struck harder, plus the tick of the tine */
  const keys = (n, when, len, v, to, small = false) => {
    if (full(small)) return;
    const at = soon(when),
      f = hz(n),
      g = gain(0, to),
      o = source("sine", f, at),
      m = source("sine", f * 1.001, at),
      bend = gain(0, o.frequency),
      deep = f * (0.55 + v * 7) * clamp(1.5 - n / 110, 0.6, 1);
    m.connect(bend);
    o.connect(g);
    bend.gain.setValueAtTime(deep, at);
    bend.gain.exponentialRampToValueAtTime(deep * 0.22, at + 0.55);
    // falls quickly, then sings; lifted at the end like a finger
    const p = g.gain,
      end = at + len;
    p.setValueAtTime(0, at);
    p.linearRampToValueAtTime(v, at + 0.009);
    p.exponentialRampToValueAtTime(v * 0.55, at + Math.min(0.4, len * 0.5));
    p.exponentialRampToValueAtTime(v * 0.55 * Math.exp(-len * 0.55), at + Math.max(len, 0.45));
    p.linearRampToValueAtTime(0, Math.max(end, at + 0.45) + 0.16);
    for (const x of [o, m]) {
      x.detune.value = (Math.random() - 0.5) * 7;
      x.start(at);
      begin(x, at, Math.max(end, at + 0.45) + 0.2, x === o ? [g] : [bend]);
    }
    if (!small) note("sine", f * 7.1, at, 0.07, v * 0.05, to, { a: 0.002, small: true });
  };
  const vibe = (n, at, len, v) => {
    note("sine", hz(n), at, len + 0.7, v, S.vibe, { a: 0.012 });
    note("sine", hz(n) * 3.98, at, 0.16, v * 0.1, S.vibe, { a: 0.003, small: true });
  };
  const breath = (n, when, len, v) => {
    if (full(true)) return;
    const at = soon(when),
      f = hz(n),
      g = gain(0, S.breath),
      o = source("flute", f, at),
      vib = source("sine", 5.1, at),
      depth = gain(0, o.frequency);
    vib.connect(depth);
    depth.gain.setValueAtTime(0, at + 0.18);
    depth.gain.linearRampToValueAtTime(f * 0.006, at + 0.5);
    o.frequency.setValueAtTime(f * 0.985, at); // slides into the note
    o.frequency.linearRampToValueAtTime(f, at + 0.09);
    o.connect(g);
    swellEnv(g.gain, at, 0.08, len, 0.16, v);
    o.start(at);
    vib.start(at);
    begin(o, at, at + len + 0.2, [g]);
    begin(vib, at, at + len + 0.2, [depth]);
    puff(f * 2, len, v * 0.5, { at, to: S.breath, type: "bandpass", q: 1.4, a: 0.05, small: true });
  };
  const PLAYERS = {
    lead: (n, at, len, v) => keys(n, at, len, 0.098 * v, S.lead),
    keys: (n, at, len, v) => keys(n, at, len, 0.034 * v, S.keys, true),
    vibe: (n, at, len, v) => vibe(n, at, len, 0.055 * v),
    breath: (n, at, len, v) => breath(n, at, len, 0.034 * v),
    guitar: (n, at, len, v) => guitar(n, at + (n % 7) * 0.004, len, 0.062 * v),
    pluck: (n, at, len, v) => pluck(n, at, len, 0.034 * v),
    bell: (n, at, len, v) => chime(n, at, 0.018 * v, S.bell, true),
    pad: (n, at, len, v) => {
      for (const k of [0.9975, 1.0025])
        note("pad", hz(n) * k, at, len + 0.5, 0.012 * v, S.pad, { a: 0.6, r: 0.6, cut: 1100, small: true });
    },
    bass: (n, at, len, v) => note("bass", hz(n), at, len, 0.068 * v, S.bass, { a: 0.014, r: 0.09, cut: 760 }),
    shaker: (n, at, len, v) =>
      puff(5600, 0.07, 0.036 * v, { at, to: S.brush, type: "bandpass", q: 0.7, a: 0.022, small: true }),
    brush: (n, at, len, v) =>
      puff(2100, 0.15, 0.04 * v, { at, to: S.brush, type: "bandpass", q: 0.5, a: 0.018, small: true }),
    heel: (n, at, len, v) => note("sine", 92, at, 0.15, 0.05 * v, S.bass, { end: 50, a: 0.005, small: true }),
  };
  // on the page there is no round to follow: a middling band, smaller after dark
  const goalLayers = () => (playing ? delivered : 3 - night);

  /* the finish quotes the tune's idea three times, climbing, then the town is left alone for a moment */
  function flourish() {
    const at = Math.max(nextStep, ctx.currentTime + 0.05),
      e = 0.29,
      rolled = (l, t, len) => l.forEach((n, i) => keys(n, t + i * 0.04, len, 0.03, S.keys));
    [
      [48, C9, [76, 79, 76, 74]],
      [50, D13, [78, 81, 78, 76]],
      [43, G9, [79, 83, 86, 91]],
    ].forEach(([bass, ch, tune], k) => {
      const t = at + k * 6 * e,
        last = k === 2,
        len = last ? 4.5 : 5.6 * e;
      rolled(ch, t, len);
      note("bass", hz(bass), t, len, 0.075, S.bass, { a: 0.015, r: last ? 1.5 : 0.1, cut: 620 });
      for (const n of [ch[0], ch[2]]) note("pad", hz(n), t, len + 0.5, 0.024, S.pad, { a: 0.4, r: 0.5, cut: 1100 });
      tune.forEach((n, i) => {
        const when = t + [0, 2, 3, 5][i] * e * (last ? 1.15 : 1);
        keys(n, when, last && i === 3 ? 2.6 : e * 1.8, 0.084, S.lead);
        chime(n + (last ? 0 : 12), when, 0.016 + k * 0.004, S.bell);
      });
    });
    step = 24 * 8; // the empty bars, then the quiet part
    nextStep = at + 18 * e + 2;
  }

  /* looks a little ahead, so a slow frame does not make the music stumble */
  function pump() {
    const t = ctx.currentTime;
    if (nextStep < t) nextStep = t + 0.12;
    while (nextStep < t + 0.5) {
      const len = 30 / (100 - night * 8), // an eighth note
        i = step % 8;
      if (i === 0) {
        layers += (goalLayers() - layers) * 0.7; // new players come in on the bar line, not in the middle of one
        chord = LINE[(step / 8) % BARS].chord || G9;
      }
      const lilt = i % 2 ? len * 0.13 : 0;
      for (const [who, n, long, v] of compose(step, layers, night)) {
        const loose = who === "bass" || who === "heel" ? 0.004 : 0.013;
        PLAYERS[who](n, nextStep + lilt + Math.random() * loose, long * len, v * (0.9 + Math.random() * 0.2));
      }
      nextStep += len;
      step++;
    }
    if (t - heardAt > 0.4) hush(); // the town has stopped drawing: let its engine and train fall silent
    birdsong(t);
  }

  /* ---------- placing a sound: louder when near, left or right as the camera sees it ---------- */
  const ear = { x: 0, z: 0, yaw: Math.PI / 2 };
  const spots = Array.from({ length: 8 }, () => {
    const pan = panner(0, fx);
    return { pan: pan.pan, level: gain(1, pan) };
  });
  let spot = 0;
  const side = (x, z) => {
    const dx = x - ear.x,
      dz = z - ear.z,
      d = Math.hypot(dx, dz);
    return d < 0.5 ? 0 : ((dx * Math.sin(ear.yaw) + dz * Math.cos(ear.yaw)) / d) * 0.75 * clamp(d / 6);
  };
  function place(at, reach = 14) {
    if (!at || !Number.isFinite(at.x) || !Number.isFinite(at.z)) return fx;
    const near = 1 / (1 + (Math.hypot(at.x - ear.x, at.z - ear.z) / reach) ** 2);
    if (near < 0.04) return null;
    const s = spots[(spot = (spot + 1) % spots.length)],
      t = ctx.currentTime;
    s.level.gain.setValueAtTime(near, t);
    s.pan?.setValueAtTime(side(at.x, at.z), t);
    return s.level;
  }

  /* ---------- effects ---------- */
  let lastMeow = "",
    lastMrrp = 0,
    lastFish = 0,
    lastHorn = 0,
    honk = 1,
    fishes = 0;
  function speak(kind, to, k) {
    const [len, pitch, vowel, v] = MEOWS[kind],
      t = ctx.currentTime + 0.01;
    if (full()) return;
    const spread = (p, l, m) => {
      p.setValueAtTime(l[0] * m, t);
      l.slice(1).forEach((x, i) => p.linearRampToValueAtTime(x * m, t + (len * (i + 1)) / (l.length - 1)));
    };
    const g = gain(0, to),
      purr = gain(1, g),
      top = filter("lowpass", 2600, 0.3, purr),
      a = filter("bandpass", 700, 2, top),
      low = gain(0.3, top),
      half = gain(0.45, top),
      b = filter("bandpass", 1500, 3, half),
      o = source("sawtooth", 500, t),
      body = source("triangle", 500, t),
      vib = source("sine", 5.8 + Math.random() * 1.5, t),
      depth = gain(8);
    o.connect(a);
    o.connect(b);
    body.connect(low);
    vib.connect(depth);
    for (const x of [o, body]) {
      depth.connect(x.frequency);
      spread(x.frequency, pitch, k);
    }
    spread(a.frequency, vowel, 1);
    spread(b.frequency, [2000, 1650, 1150], 1);
    const p = g.gain;
    p.setValueAtTime(0, t);
    p.linearRampToValueAtTime(v, t + Math.min(0.09, len * 0.25));
    p.linearRampToValueAtTime(v * 0.8, t + len * 0.55);
    p.linearRampToValueAtTime(0, t + len);
    const nodes = [g, purr, top, a, low, half, b, depth];
    if (kind === "mrrp") {
      // rolled: the voice flutters
      const roll = source("sine", 27, t),
        much = gain(0.45, purr.gain);
      roll.connect(much);
      roll.start(t);
      begin(roll, t, t + len + 0.03, [much]);
    }
    for (const x of [body, vib, o]) {
      x.start(t);
      begin(x, t, t + len + 0.03, x === o ? nodes : []);
    }
  }
  const say = (kinds, to = fx, k = 0.96 + Math.random() * 0.12) => {
    lastMeow = pick(kinds.filter((m) => m !== lastMeow));
    speak(lastMeow, to, k);
  };
  /* things that touch keep touching: only the first contact of a scrape makes a sound */
  const touched = {};
  const first = (name) => {
    const t = ctx.currentTime,
      was = touched[name] ?? -9;
    touched[name] = t;
    return t - was > 0.28;
  };
  const wobble = () => 0.9 + Math.random() * 0.2;
  const paws = (floor, v) => {
    const [f, len, much, grain] = FLOORS[floor] || FLOORS.stone;
    puff(f * wobble(), len, much * v * wobble(), {
      type: grain ? "bandpass" : "lowpass",
      a: grain ? 0.018 : 0.006,
      small: true,
    });
    if (grain) puff(f * 2.6, len * 0.6, grain * v, { type: "bandpass", q: 0.7, small: true });
    if (floor === "wood") note("sine", 190 * wobble(), ctx.currentTime, 0.07, 0.035 * v, fx, { small: true });
  };

  /* each takes where it happened (or nothing, for the cat itself), how hard, and what is underfoot */
  const play = {
    step: (at, speed = 6, floor) => paws(floor, 0.6 + clamp(speed / 12) * 0.4),
    land: (at, force = 8, floor) => {
      const v = clamp(force / 14, 0.35, 1);
      paws(floor, 1.3 * v);
      puff(230, 0.16, 0.34 * v);
    },
    jump: () => {
      const t = ctx.currentTime;
      note("sine", 290 * wobble(), t, 0.17, 0.05, fx, { end: 470, a: 0.025 });
      puff(700, 0.12, 0.06, { end: 1400, a: 0.04, small: true });
      if (t - lastMrrp > 7 && Math.random() < 0.3) {
        lastMrrp = t;
        speak("mrrp", fx, 1 + Math.random() * 0.15);
      }
    },
    paddle: () => puff(480 * wobble(), 0.32, 0.2, { end: 900, a: 0.05, small: true }),
    splash: () => {
      puff(1500, 0.6, 0.34, { end: 500 });
      puff(320, 0.45, 0.36);
      for (let i = 0; i < 3; i++) {
        const f = 500 + Math.random() * 500;
        note("sine", f, ctx.currentTime + 0.16 + i * 0.09, 0.07, 0.022, fx, { end: f * 1.7, small: true });
      }
    },
    /* the parcel leaves the cat's back: card, a soft toss, two notes that wait for the shutter */
    deliver: () => {
      dip(0.5, 1.9);
      puff(520, 0.11, 0.34);
      puff(1100, 0.32, 0.09, { at: ctx.currentTime + 0.05, end: 2600, a: 0.12 });
      [chord[1] + 12, chord[2] + 12].forEach((n, i) => chime(n, ctx.currentTime + 0.06 + i * 0.12, 0.045));
    },
    /* up it rattles, then the chord the band is on, a note taller each time */
    shutter: () => {
      dip(0.5, 1.5);
      const t = ctx.currentTime;
      puff(210, 0.12, 0.3);
      for (let i = 0; i < 8; i++)
        puff(1000 + i * 150, 0.05, 0.12 * wobble(), { at: t + 0.03 + i * 0.055, type: "bandpass", q: 0.9 });
      puff(260, 0.14, 0.26, { at: t + 0.5 });
      const l = [chord[0] + 24, chord[1] + 24, chord[2] + 24, chord[3] + 24, chord[1] + 36, chord[2] + 36];
      l.slice(0, clamp(delivered, 3, 6)).forEach((n, i) => chime(n, t + 0.52 + i * 0.1, 0.05));
    },
    /* a taiyaki: a crisp bite and two notes, climbing while they keep coming */
    fish: () => {
      const t = ctx.currentTime;
      fishes = t - lastFish < 2.6 ? Math.min(fishes + 1, 5) : 0;
      lastFish = t;
      puff(2600, 0.035, 0.09, { type: "bandpass", q: 0.8 });
      [PENTA[fishes], PENTA[fishes + 2]].forEach((n, i) => chime(n, t + 0.02 + i * 0.085, 0.05));
    },
    finale: flourish,
    late: () => [67, 64, 62].forEach((n, i) => keys(n, ctx.currentTime + i * 0.17, 0.3, 0.06, fx)),
    mount: () => {
      note("sine", 220, ctx.currentTime, 0.11, 0.06, fx, { end: 330 });
      puff(380, 0.12, 0.2);
    },
    door: () => {
      puff(300, 0.14, 0.34);
      [79, 86].forEach((n, i) => chime(n, ctx.currentTime + 0.1 + i * 0.13, 0.035));
    },
    boost: () => {
      puff(700, 0.5, 0.2, { end: 2200, a: 0.05 });
      note("sine", 180, ctx.currentTime, 0.4, 0.07, fx, { end: 520, a: 0.03 });
    },
    hit: () => {
      dip(0.6, 0.5);
      puff(700, 0.16, 0.45);
      note("sine", 260, ctx.currentTime, 0.3, 0.12, fx, { end: 110 });
      [83, 86, 91].forEach((n, i) => chime(n, ctx.currentTime + 0.25 + i * 0.11, 0.022));
    },
    bonk: (at) => {
      const to = first("bonk") && place(at);
      if (!to) return;
      const k = wobble();
      puff(620 * k, 0.1, 0.26, { to });
      note("sine", 210 * k, ctx.currentTime, 0.13, 0.1, to, { end: 135 * k });
    },
    bump: (at, force = 3) => {
      if (!first("bump")) return;
      const v = clamp(force / 5, 0.35, 1);
      puff(300 * wobble(), 0.13, 0.36 * v);
      note("sine", 130, ctx.currentTime, 0.14, 0.09 * v, fx, { end: 80 });
    },
    crash: () => {
      dip(0.55, 0.6);
      puff(1500, 0.3, 0.32, { end: 500 });
      puff(260, 0.35, 0.5);
      note("sine", 150, ctx.currentTime, 0.24, 0.13, fx, { end: 65 });
    },
    horn: (at) => {
      const to = first("horn") && place(at, 18);
      if (!to) return;
      const now = ctx.currentTime,
        k = pick([1, 0.89, 1.12]);
      honk = now - lastHorn < 5 ? Math.max(0.3, honk * 0.6) : 1; // whoever stands in the road is asked more and more politely
      lastHorn = now;
      for (const t of [0, 0.19])
        for (const f of [392, 494])
          note("horn", f * k, now + t, 0.15, 0.03 * honk, to, { a: 0.015, r: 0.05, cut: 1800 });
    },
    boom: (at) => {
      const to = place(at, 90) || fx,
        t = ctx.currentTime + 0.08; // light first
      puff(170 * wobble(), 0.8, 0.42, { at: t, to });
      for (let i = 0; i < 4; i++)
        puff(3200, 0.09, 0.035, { at: t + 0.25 + Math.random() * 0.5, to, type: "bandpass", q: 0.7, small: true });
    },
    meow: (at) => {
      const to = place(at);
      if (!to) return;
      // every cat in town keeps its own voice
      if (at) say(["mew", "meow", "ask", "mrrp"], to, 0.82 + ((Math.abs(Math.sin(at.x * 12.9)) * 7.3) % 1) * 0.4);
      else if (delivered > 5) speak("proud", fx, 1);
      else say(["mew", "meow", "ask"]);
    },
  };

  /* ---------- the town around ---------- */
  let nextBell = 0,
    high = false,
    nextClack = 0,
    nextChirp = 0,
    nextGlass = 0,
    nextBird = 0,
    heardAt = 0,
    setAt = -1;
  function birdsong(t) {
    if (inside) return;
    if (night < 0.5 && t > nextGlass) {
      if (nextGlass) {
        chime(91, t, 0.009, fx, true);
        chime(86, t + 0.24, 0.007, fx, true);
      }
      nextGlass = t + 11 + Math.random() * 14;
    } // glass wind bell
    if (night < 0.35 && t > nextBird) {
      if (nextBird) {
        const f = 2300 + Math.random() * 900,
          count = 2 + Math.floor(Math.random() * 3);
        for (let i = 0; i < count; i++)
          note("sine", f * wobble(), t + i * 0.13, 0.09, 0.02, birds, { end: f * 1.25, a: 0.02, small: true });
      }
      nextBird = t + 5 + Math.random() * 9;
    }
    if (night > 0.1 && t > nextChirp) {
      nextChirp = t + 1.6 + Math.random() * 2.2;
      for (let i = 0; i < 3; i++) note("sine", 3300, t + i * 0.075, 0.06, 0.02, cricket, { a: 0.02, small: true });
    }
  }
  // a parameter is only told about changes, or a phone collects sixty instructions a second for each
  const told = new Map();
  const glide = (p, v, tau = 0.4) => {
    const was = told.get(p);
    if (was !== undefined && Math.abs(was - v) <= Math.abs(v) * 0.004 + 1e-5) return;
    told.set(p, v);
    p.setTargetAtTime(v, ctx.currentTime, tau);
  };
  const hush = () => {
    for (const g of [motor, wind, skid, train]) glide(g.gain, 0, 0.12);
  };

  /* ---------- on, off, and out of sight ---------- */
  let on = false,
    clock = 0,
    rest = 0;
  const wake = () => {
    clearTimeout(rest);
    clearInterval(clock);
    if (on && !document.hidden) {
      ctx.resume();
      out.gain.setTargetAtTime(0.9, ctx.currentTime, 0.35);
      clock = setInterval(pump, 120);
      return;
    }
    // fade, then stop the whole engine; what was still ringing does not come back later
    out.gain.setTargetAtTime(0, ctx.currentTime, 0.05);
    rest = setTimeout(() => {
      for (const s of live) s.stop();
      nextStep = 0;
      ctx.suspend();
    }, 420);
  };
  document.addEventListener("visibilitychange", wake);
  addEventListener("pagehide", () => ctx.suspend()); // a phone may freeze the page before the fade is over
  // a phone call can stop the sound behind our back; the next touch brings it back
  document.addEventListener("pointerdown", () => {
    if (on && !document.hidden && ctx.state !== "running") ctx.resume();
  });
  return {
    get on() {
      return on;
    },
    toggle(v) {
      on = v;
      wake();
    },
    hit(name, at, force, floor) {
      if (on && ctx.state === "running") play[name]?.(at, force, floor);
    },
    /* called every frame with what the listener is near */
    env(e) {
      if (!on) return;
      const t = ctx.currentTime;
      heardAt = t;
      const { tod = 0, sea = 0, bell = 0, rail = 0, slide = 0, ride = null } = e,
        speed = e.motor || 0;
      if (!!e.playing !== playing || (e.delivered || 0) < delivered) {
        step = 0; // a new round starts the piece from the top
        layers = e.playing ? 0 : 2;
      }
      playing = !!e.playing;
      delivered = e.delivered || 0;
      inside = !!e.inside;
      if (!inside) night = clamp((tod - 1.8) / 0.7); // rooms are always lit
      ear.x = e.x || 0;
      ear.z = e.z || 0;
      ear.yaw = e.yaw ?? Math.PI / 2;
      if (t - setAt < 0.05) return;
      setAt = t;

      const door = inside ? 0.35 : 1;
      glide(outside.frequency, inside ? 500 : 9000, 0.2);
      glide(hour.gain, 1 - night * 0.3, 0.8);
      glide(warmth.frequency, 5200 - night * 2500, 0.8);
      glide(waves.gain, (0.022 + sea * 0.1) * door);
      glide(train.gain, rail * 0.2 * door);
      glide(cricket.gain, night * 0.4 * door);
      glide(birds.gain, (1 - night) * door);
      if (railPan.pan) glide(railPan.pan, side(e.trainX ?? ear.x, -11), 0.15);

      const m = ENGINES[ride] || ENGINES.scooter,
        k = clamp((speed - 0.25) / 0.75), // 0.25 is standing still with the engine on
        boat = ride === "boat",
        gear = m.gears > 1 ? Math.min(m.gears - 1, Math.floor(k * m.gears)) : 0,
        rev = m.gears > 1 ? 0.12 + 0.88 * clamp((k * m.gears - gear) * (0.62 - gear * 0.06) + gear * 0.16) : k,
        f = m.low + (m.high - m.low) * rev;
      glide(motor.gain, speed ? 1.35 * m.v * (0.55 + 0.45 * k) : 0, 0.1);
      if (speed) {
        glide(motorA.frequency, f, 0.09);
        glide(motorB.frequency, f * 2, 0.09);
        glide(motorC.frequency, f / 4, 0.09);
        glide(puttDepth.gain, m.putt * (1 - k * 0.7), 0.1);
        glide(motorTone.frequency, m.dull + (m.open - m.dull) * k, 0.1);
      }
      glide(wind.gain, boat ? 0.02 + k * 0.13 : k * k * 0.1, 0.15);
      glide(skidTone.frequency, boat ? 520 : 820 + slide * 420, 0.08);
      glide(skid.gain, slide * (boat ? 0.24 : 0.15), 0.05);

      if (bell > 0.02 && t > nextBell) {
        nextBell = t + 0.5;
        high = !high;
        const v = 0.042 * bell * door;
        note("sine", hz(high ? 76 : 72), t, 0.45, v, railPan, { a: 0.006, small: true });
      }
      if (rail > 0.08 && t > nextClack) {
        nextClack = t + 0.66;
        puff(300, 0.1, 0.26 * rail * door, { to: railPan, small: true });
        puff(260, 0.1, 0.2 * rail * door, { at: t + 0.12, to: railPan, small: true });
      }
    },
  };
}
