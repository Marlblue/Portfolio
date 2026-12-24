/* Every sound is synthesised here, so there is nothing to download. Off until the visitor asks for it.
   A slow piano piece carries it; the sea, crickets and effects sit underneath, softened and sharing one reverb. */
const hz = (n) => 440 * 2 ** ((n - 69) / 12);

/* The tune: [left hand (low to high), right hand in eighth notes, 0 = rest]. MIDI note numbers. */
const TUNE = [
  [
    [41, 48, 57, 64],
    [76, 0, 0, 72, 74, 0, 76, 0],
  ],
  [
    [43, 50, 59, 62],
    [74, 0, 0, 71, 67, 0, 0, 0],
  ],
  [
    [40, 47, 55, 62],
    [71, 0, 0, 74, 76, 0, 79, 0],
  ],
  [
    [45, 52, 60, 67],
    [76, 0, 0, 0, 72, 0, 0, 0],
  ],
  [
    [41, 48, 57, 64],
    [69, 0, 72, 0, 76, 0, 74, 72],
  ],
  [
    [43, 50, 59, 65],
    [74, 0, 0, 79, 74, 0, 71, 0],
  ],
  [
    [36, 48, 55, 64],
    [72, 0, 0, 0, 67, 0, 0, 0],
  ],
  [
    [36, 48, 55, 62],
    [0, 0, 0, 0, 0, 0, 0, 0],
  ],
  [
    [45, 52, 60, 64],
    [72, 0, 76, 0, 81, 0, 79, 0],
  ],
  [
    [41, 48, 57, 60],
    [77, 0, 76, 0, 72, 0, 0, 0],
  ],
  [
    [36, 48, 55, 64],
    [76, 0, 79, 0, 84, 0, 83, 0],
  ],
  [
    [43, 50, 59, 62],
    [79, 0, 0, 0, 74, 0, 0, 0],
  ],
  [
    [38, 45, 53, 60],
    [77, 0, 0, 76, 74, 0, 69, 0],
  ],
  [
    [43, 50, 59, 65],
    [71, 0, 74, 0, 79, 0, 0, 77],
  ],
  [
    [36, 48, 55, 64],
    [76, 0, 0, 0, 72, 0, 0, 0],
  ],
  [
    [36, 48, 55, 62],
    [0, 0, 0, 0, 0, 0, 0, 0],
  ],
];

export function createSound(ctx = new (window.AudioContext || window.webkitAudioContext)()) {
  const out = ctx.createGain();
  out.gain.value = 0;
  const limit = ctx.createDynamicsCompressor();
  limit.threshold.value = -14;
  limit.ratio.value = 4;
  out.connect(limit).connect(ctx.destination);
  const gain = (v, to = out) => {
    const g = ctx.createGain();
    g.gain.value = v;
    g.connect(to);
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
  const osc = (type, f, to) => {
    const o = ctx.createOscillator();
    o.type = type;
    o.frequency.value = f;
    o.connect(to);
    o.start();
    return o;
  };
  const make = (ch, sec, fill) => {
    const b = ctx.createBuffer(ch, ctx.sampleRate * sec, ctx.sampleRate);
    for (let c = 0; c < ch; c++) fill(b.getChannelData(c));
    return b;
  };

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
  const noise = (to) => {
    const s = ctx.createBufferSource();
    s.buffer = pink;
    s.loop = true;
    s.loopStart = 0.5;
    s.connect(to);
    s.start(0, 0.5 + Math.random() * 5);
    return s;
  };

  /* one open-air reverb for everything */
  const echo = ctx.createConvolver();
  echo.buffer = make(2, 2.6, (d) => {
    let y = 0;
    for (let i = 0; i < d.length; i++) {
      const k = i / d.length;
      y += (Math.random() * 2 - 1 - y) * (0.5 - 0.42 * k);
      d[i] = y * (1 - k) ** 3;
    }
  });
  echo.connect(out);
  const bus = (v, wet) => {
    const g = gain(v);
    g.connect(gain(wet, echo));
    return g;
  };

  const fx = bus(1, 0.35),
    piano = bus(0, 0.5),
    cricket = bus(0, 0.8);
  const waves = gain(0);
  {
    const w = gain(0.55, waves);
    osc("sine", 0.11, gain(0.3, w.gain));
    osc("sine", 0.071, gain(0.12, w.gain));
    const f = filter("lowpass", 520, 0.2, w);
    osc("sine", 0.11, gain(220, f.frequency));
    noise(f);
  }
  const train = gain(0);
  noise(filter("lowpass", 150, 0.5, train));

  /* engine: a soft putter, lower for the truck and the boat */
  const motorGain = gain(0),
    motorTone = filter("lowpass", 420, 0.4, motorGain),
    motorA = osc("sawtooth", 46, gain(0.5, motorTone)),
    motorB = osc("triangle", 92, gain(0.7, motorTone));

  const tone = (f, len, v, { to = fx, at = ctx.currentTime, end = f, soft = 0.012 } = {}) => {
    const g = gain(0, to),
      o = osc("sine", f, g);
    o.frequency.setValueAtTime(f, at);
    o.frequency.exponentialRampToValueAtTime(end, at + len);
    g.gain.setValueAtTime(0, at);
    g.gain.linearRampToValueAtTime(v, at + soft);
    g.gain.exponentialRampToValueAtTime(0.0001, at + len);
    o.stop(at + len + 0.02);
  };
  /* a felt-piano note: a pure body, with overtones that die away first */
  const key = (n, at, v, len, to = piano) => {
    const f = hz(n);
    tone(f, len, v, { to, at });
    tone(f * 2.001, len * 0.5, v * 0.3, { to, at });
    tone(f * 3.003, len * 0.28, v * 0.13, { to, at });
    tone(f * 4.01, len * 0.14, v * 0.07, { to, at, soft: 0.004 });
  };
  const chime = (n, at, v) => {
    tone(hz(n), 1.6, v, { at, soft: 0.004 });
    tone(hz(n) * 2.76, 0.5, v * 0.18, { at, soft: 0.004 });
  };
  const puff = (f, len, v, at = ctx.currentTime) => {
    const g = gain(0, fx),
      s = noise(filter("lowpass", f, 0.3, g));
    g.gain.setValueAtTime(0, at);
    g.gain.linearRampToValueAtTime(v, at + 0.012);
    g.gain.exponentialRampToValueAtTime(0.0001, at + len);
    s.stop(at + len + 0.02);
  };

  const play = {
    hit: () => {
      puff(700, 0.16, 0.7);
      tone(260, 0.3, 0.16, { end: 110 });
      [84, 88, 91].forEach((n, i) => chime(n, ctx.currentTime + 0.25 + i * 0.11, 0.03));
    },
    bonk: () => {
      puff(620, 0.1, 0.4);
      tone(210, 0.12, 0.12, { end: 140 });
    },
    crash: () => {
      puff(1500, 0.3, 0.55);
      puff(260, 0.35, 0.8);
      tone(150, 0.22, 0.16, { end: 70 });
    },
    horn: () => {
      for (const at of [0, 0.2])
        for (const f of [392, 494]) tone(f, 0.16, 0.05, { at: ctx.currentTime + at, soft: 0.02 });
    },
    mount: () => {
      tone(220, 0.1, 0.08, { end: 330 });
      puff(380, 0.12, 0.2);
    },
    door: () => {
      puff(300, 0.14, 0.5);
      [79, 86].forEach((n, i) => chime(n, ctx.currentTime + 0.1 + i * 0.13, 0.05));
    },
    shutter: () => {
      for (let i = 0; i < 7; i++) puff(900 + i * 130, 0.07, 0.2, ctx.currentTime + i * 0.06);
      [72, 76, 79, 84].forEach((n, i) => chime(n, ctx.currentTime + 0.4 + i * 0.1, 0.07));
    },
    boost: () => {
      puff(1200, 0.45, 0.35);
      tone(180, 0.4, 0.1, { end: 520, soft: 0.03 });
    },
    boom: () => {
      puff(190, 0.7, 0.5);
      puff(2600, 0.5, 0.06, ctx.currentTime + 0.12);
    },
    late: () => [67, 63, 60].forEach((n, i) => tone(hz(n), 0.35, 0.09, { at: ctx.currentTime + i * 0.16 })),
    step: () => puff(420 + Math.random() * 160, 0.09, 0.16),
    paddle: () => puff(520 + Math.random() * 160, 0.3, 0.28),
    splash: () => {
      puff(1500, 0.6, 0.5);
      puff(320, 0.45, 0.5);
    },
    land: () => puff(240, 0.16, 0.4),
    jump: () => tone(300, 0.18, 0.07, { end: 480, soft: 0.03 }),
    fish: () => [79, 84, 88].forEach((n, i) => chime(n, ctx.currentTime + i * 0.09, 0.09)),
    meow: () => {
      // a rounded voice whose vowel opens and closes: n-yaa
      const t = ctx.currentTime,
        k = 0.95 + Math.random() * 0.15,
        g = gain(0, fx),
        top = filter("lowpass", 2400, 0.3, g),
        a = filter("bandpass", 700, 2, top),
        b = filter("bandpass", 1500, 3, gain(0.5, top)),
        o = ctx.createOscillator(),
        body = ctx.createOscillator();
      o.type = "sawtooth";
      body.type = "triangle";
      o.connect(a);
      o.connect(b);
      body.connect(gain(0.3, top));
      const vib = ctx.createOscillator(),
        depth = ctx.createGain();
      vib.frequency.value = 6.5;
      depth.gain.value = 9;
      vib.connect(depth);
      for (const x of [o, body]) {
        depth.connect(x.frequency);
        x.frequency.setValueAtTime(500 * k, t);
        x.frequency.linearRampToValueAtTime(700 * k, t + 0.16);
        x.frequency.linearRampToValueAtTime(470 * k, t + 0.58);
      }
      a.frequency.setValueAtTime(450, t);
      a.frequency.linearRampToValueAtTime(1000, t + 0.2);
      a.frequency.linearRampToValueAtTime(600, t + 0.56);
      b.frequency.setValueAtTime(2000, t);
      b.frequency.linearRampToValueAtTime(1600, t + 0.22);
      b.frequency.linearRampToValueAtTime(1100, t + 0.56);
      g.gain.setValueAtTime(0, t);
      g.gain.linearRampToValueAtTime(0.2, t + 0.1);
      g.gain.linearRampToValueAtTime(0.16, t + 0.3);
      g.gain.linearRampToValueAtTime(0, t + 0.6);
      for (const x of [o, body, vib]) {
        x.start(t);
        x.stop(t + 0.62);
      }
    },
  };

  let on = false,
    nextBell = 0,
    high = false,
    nextClack = 0,
    nextChirp = 0,
    nextChime = 0,
    nextNote = 0,
    beat = 0;
  const wake = () => {
    if (on && !document.hidden) ctx.resume();
    else ctx.suspend();
  };
  document.addEventListener("visibilitychange", wake);
  return {
    get on() {
      return on;
    },
    toggle(v) {
      on = v;
      if (on) wake();
      out.gain.setTargetAtTime(on ? 0.9 : 0, ctx.currentTime, on ? 0.5 : 0.12);
      if (!on) setTimeout(wake, 600);
    },
    hit(name) {
      if (on) play[name]?.();
    },
    /* called every frame with what the listener is near */
    env({ tod, sea, bell, rail, motor = 0, deep = false }) {
      if (!on) return;
      const t = ctx.currentTime,
        to = (g, v) => g.gain.setTargetAtTime(v, t, 0.5);
      const night = Math.max(0, Math.min(1, (tod - 1.8) / 0.7));
      to(piano, 1.35 - night * 0.3);
      to(waves, 0.03 + sea * 0.13);
      to(train, rail * 0.22);
      to(cricket, night * 0.5);
      motorGain.gain.setTargetAtTime(motor ? 0.05 + motor * 0.07 : 0, t, 0.08);
      const rev = (deep ? 34 : 48) * (1 + motor * 1.5);
      motorA.frequency.setTargetAtTime(rev, t, 0.09);
      motorB.frequency.setTargetAtTime(rev * 2, t, 0.09);
      motorTone.frequency.setTargetAtTime(300 + motor * 420, t, 0.09);
      if (nextNote < t) nextNote = t + 0.15;
      while (nextNote < t + 0.25) {
        // slower after dark
        const len = 0.36 + night * 0.07,
          bar = Math.floor(beat / 8) % TUNE.length,
          i = beat % 8,
          [left, right] = TUNE[bar],
          at = nextNote + Math.random() * 0.012;
        if (right[i]) key(right[i], at, 0.15 + (i ? 0 : 0.03), 2.2);
        if (i % 2 === 0) key(left[[0, 1, 2, 3][i / 2]], at, i ? 0.075 : 0.12, i ? 2 : 3);
        nextNote += len;
        beat++;
      }
      if (night < 0.5 && t > nextChime) {
        if (nextChime) {
          chime(91, t, 0.012);
          chime(96, t + 0.22, 0.009);
        }
        nextChime = t + 9 + Math.random() * 10;
      } // glass wind bell
      if (night > 0.1 && t > nextChirp) {
        nextChirp = t + 1.4 + Math.random() * 1.6;
        for (let i = 0; i < 3; i++) tone(3300, 0.06, 0.022, { to: cricket, at: t + i * 0.075, soft: 0.02 });
      }
      if (bell > 0.02 && t > nextBell) {
        nextBell = t + 0.5;
        high = !high;
        tone(hz(high ? 76 : 72), 0.45, 0.05 * bell);
      }
      if (rail > 0.08 && t > nextClack) {
        nextClack = t + 0.66;
        puff(300, 0.1, 0.35 * rail);
        puff(260, 0.1, 0.28 * rail, t + 0.12);
      }
    },
  };
}
