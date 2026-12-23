/* Every sound is synthesised here, so there is nothing to download. Off until the visitor asks for it. */
export function createSound(){
  const ctx = new (window.AudioContext || window.webkitAudioContext)();
  const out = ctx.createGain(); out.gain.value = 0;
  const limit = ctx.createDynamicsCompressor(); out.connect(limit).connect(ctx.destination);
  const gain = (v, to = out) => { const g = ctx.createGain(); g.gain.value = v; g.connect(to); return g; };
  const filter = (type, f, q, to) => { const b = ctx.createBiquadFilter(); b.type = type; b.frequency.value = f; b.Q.value = q; b.connect(to); return b; };
  const osc = (type, f, to) => { const o = ctx.createOscillator(); o.type = type; o.frequency.value = f; o.connect(to); o.start(); return o; };
  const buffer = ctx.createBuffer(1, ctx.sampleRate*4, ctx.sampleRate); { const d = buffer.getChannelData(0); for(let i = 0; i < d.length; i++) d[i] = Math.random()*2 - 1; }
  const noise = to => { const s = ctx.createBufferSource(); s.buffer = buffer; s.loop = true; s.connect(to); s.start(0, Math.random()*3); return s; };

  /* cicadas: hiss with a fast flutter that swells and fades */
  const cicada = gain(0);
  [[4300, 47, .11], [5600, 61, .07]].forEach(([f, rate, swell]) => { const a = gain(.5, cicada), b = gain(.55, a); osc("sine", swell, gain(.35, a.gain)); osc("sawtooth", rate, gain(.45, b.gain)); noise(filter("bandpass", f, 9, b)); });
  /* crickets: short pure chirps */
  const cricket = gain(0); let nextChirp = 0;
  /* waves: low noise that rolls in and out */
  const waves = gain(0); { const w = gain(.5, waves); osc("sine", .13, gain(.35, w.gain)); osc("sine", .083, gain(.15, w.gain)); noise(filter("lowpass", 620, .3, w)); }
  /* train: rumble */
  const train = gain(0); noise(filter("lowpass", 170, .8, train));

  const tone = (f, len, v, {type = "sine", to = out, at = ctx.currentTime, end = f} = {}) => { const g = gain(0, to), o = osc(type, f, g); o.frequency.exponentialRampToValueAtTime(end, at + len); g.gain.setValueAtTime(0, at); g.gain.linearRampToValueAtTime(v, at + .006); g.gain.exponentialRampToValueAtTime(.0001, at + len); o.stop(at + len + .02); };
  const puff = (f, len, v, q = 1, type = "bandpass") => { const t = ctx.currentTime, g = gain(0), s = noise(filter(type, f, q, g)); g.gain.setValueAtTime(v, t); g.gain.exponentialRampToValueAtTime(.0001, t + len); s.stop(t + len + .02); };

  const play = {
    step: () => puff(900 + Math.random()*500, .05, .09),
    paddle: () => puff(500 + Math.random()*200, .22, .16, .8),
    splash: () => { puff(1100, .55, .5, .5); puff(300, .35, .4, .6); },
    land: () => puff(260, .1, .22, .8),
    jump: () => tone(330, .16, .09, {end:620}),
    fish: () => [784, 988, 1319].forEach((f, i) => tone(f, .32, .13, {type:"triangle", at:ctx.currentTime + i*.075})),
    meow: () => { // a voice-like buzz whose vowel opens and closes: n-yaa
      const t = ctx.currentTime, g = gain(0), a = filter("bandpass", 700, 4, g), b = filter("bandpass", 1500, 5, g), o = ctx.createOscillator(), k = .92 + Math.random()*.2;
      o.type = "sawtooth"; o.connect(a); o.connect(b);
      o.frequency.setValueAtTime(480*k, t); o.frequency.linearRampToValueAtTime(760*k, t + .14); o.frequency.linearRampToValueAtTime(520*k, t + .52);
      a.frequency.setValueAtTime(500, t); a.frequency.linearRampToValueAtTime(1150, t + .18); a.frequency.linearRampToValueAtTime(650, t + .5);
      b.frequency.setValueAtTime(2300, t); b.frequency.linearRampToValueAtTime(1750, t + .2); b.frequency.linearRampToValueAtTime(1200, t + .5);
      g.gain.setValueAtTime(0, t); g.gain.linearRampToValueAtTime(.5, t + .07); g.gain.setValueAtTime(.5, t + .26); g.gain.linearRampToValueAtTime(0, t + .54); o.start(t); o.stop(t + .56);
    }
  };

  let on = false, nextBell = 0, high = false, nextClack = 0;
  const wake = () => { if(on && !document.hidden) ctx.resume(); else ctx.suspend(); };
  document.addEventListener("visibilitychange", wake);
  return {
    get on(){ return on; },
    toggle(v){ on = v; if(on) wake(); out.gain.setTargetAtTime(on ? .8 : 0, ctx.currentTime, .12); if(!on) setTimeout(wake, 500); },
    hit(name){ if(on) play[name]?.(); },
    /* called every frame with what the listener is near */
    env({tod, sea, bell, rail}){
      if(!on) return; const t = ctx.currentTime, to = (g, v) => g.gain.setTargetAtTime(v, t, .35);
      const day = Math.max(0, Math.min(1, (2.1 - tod)/.8)), night = Math.max(0, Math.min(1, (tod - 1.8)/.7));
      to(cicada, day*.16*(1 - sea*.45)); to(waves, .06 + sea*.5); to(train, rail*.7); to(cricket, night*.05);
      if(night > .1 && t > nextChirp){ nextChirp = t + .5 + Math.random()*.7; for(let i = 0; i < 4; i++) tone(4350, .035, .9, {to:cricket, at:t + i*.055}); }
      if(bell > .02 && t > nextBell){ nextBell = t + .4; high = !high; const f = high ? 740 : 622; tone(f, .38, .15*bell, {type:"triangle"}); tone(f*2.76, .16, .05*bell); }
      if(rail > .08 && t > nextClack){ nextClack = t + .62; puff(420, .06, .3*rail, 1.4); setTimeout(() => puff(380, .06, .24*rail, 1.4), 110); }
    }
  };
}
