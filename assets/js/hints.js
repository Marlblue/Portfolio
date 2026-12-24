/* Short prompts, one at a time, each shown when it is of use and dropped for good once the player has done it. */
const cap = (code, face = code.replace("Key", "")) => `<kbd data-k="${code}">${face}</kbd>`,
  tri = (turn) =>
    `<svg width="12" height="12" viewBox="0 0 12 12" style="rotate:${turn}deg"><path d="M6 2 11 10H1Z"/></svg>`;
const KEYS = {
  move: `<span class="keys" aria-hidden="true"><i class="pad">${cap("KeyW")}${cap("KeyA")}${cap("KeyS")}${cap("KeyD")}</i>or<i class="pad">${cap("ArrowUp", tri(0))}${cap("ArrowLeft", tri(-90))}${cap("ArrowDown", tri(180))}${cap("ArrowRight", tri(90))}</i></span><span class="vh">Arrow keys or WASD: </span>Walk to the yellow light`,
  ride: `${cap("KeyE")}Hop on and ride`,
  drift: `${cap("Space", "Space")}Hold in corners, let go to boost`,
  jump: `${cap("Space", "Space")}Jump for the taiyaki`,
  run: `${cap("ShiftLeft", "Shift")}Hold to run`,
  look: `<svg class="mouse" width="24" height="32" viewBox="0 0 24 32" aria-hidden="true"><rect x="2" y="2" width="20" height="28" rx="10"/><path d="M12 8v5"/></svg>Drag to look around`,
  map: `${cap("KeyM")}Pick a place to go`,
};
const THUMB = {
  move: `<i class="nub" aria-hidden="true"></i>Push to walk to the yellow light`,
  ride: "Tap Ride to hop on",
  drift: "Hold Drift in corners, then let go",
  jump: "Tap Jump for the taiyaki",
  run: `<i class="nub far" aria-hidden="true"></i>Push further to run`,
  look: "Drag the screen to look around",
  map: "Tap the map to pick a place",
};
const TICK = 0.1,
  LONG = 9; // seconds a prompt waits for someone who is not interested

export function createHints(me) {
  const tip = document.getElementById("tip"),
    play = document.getElementById("play"),
    words = matchMedia("(pointer: coarse)").matches ? THUMB : KEYS;
  let clock = 0,
    walked = 0,
    turned = 0,
    pitch = me.pitch,
    x = me.x,
    z = me.z,
    riding = 0,
    wait = 0,
    rest = 0,
    now = null,
    full = false,
    s = null; // what the town reports this tick
  const speed = () => Math.hypot(me.vx, me.vz);
  // most pressing first
  const list = [
    { id: "move", when: () => true, done: () => walked > 4 || me.ride },
    { id: "ride", when: beside, done: () => me.ride },
    {
      id: "drift",
      when: () => riding > 1.5 && speed() > (now?.id === "drift" ? 2 : 6),
      done: () => me.ride?.boost > 0,
    },
    { id: "jump", when: underFish, done: () => !me.ride && !me.ground && me.vy > 3 },
    { id: "run", when: () => walked > 16 && !me.ride, done: () => !me.ride && !me.down && speed() > 11 },
    { id: "look", when: () => clock > 13 && !me.ride, done: () => turned > 0.12 },
    { id: "map", when: () => clock > 28, done: () => s.open },
  ].map((h) => ({ ...h, seen: 0, held: 0, over: false }));
  function beside() {
    if (me.ride) return false;
    for (const v of s.rides)
      if (Math.hypot(v.x - me.x, v.z - me.z) - v.spec.len * 0.25 < 2.5 && Math.abs(v.y - me.y) < 3.2) return true;
    return false;
  }
  function underFish() {
    if (me.ride) return false;
    for (const f of s.fish) {
      const u = f.userData,
        up = u.y - me.y;
      if (f.visible && up > 1.8 && up < 3.4 && Math.hypot(u.x - me.x, u.z - me.z) < 5) return true;
    }
    return false;
  }
  function put(h, html) {
    now = h;
    tip.hidden = !h;
    tip.classList.remove("ok");
    if (h) {
      tip.innerHTML = html;
      play.dataset.hint = h.id;
    } else delete play.dataset.hint;
  }
  // the drawn keys go down with the real ones
  const press = (e) => now && tip.querySelector(`[data-k="${e.code}"]`)?.classList.toggle("down", e.type === "keydown");
  addEventListener("keydown", press);
  addEventListener("keyup", press);
  return {
    reset() {
      clock = walked = turned = riding = wait = rest = 0;
      full = false;
      pitch = null;
      x = null;
      put(null);
    },
    update(dt, state) {
      if ((wait -= dt) > 0) return;
      wait = TICK;
      s = state;
      if (pitch === null) pitch = me.pitch;
      if (x !== null && !me.ride) walked += Math.min(2, Math.hypot(me.x - x, me.z - z));
      x = me.x;
      z = me.z;
      turned += Math.abs(me.pitch - pitch);
      pitch = me.pitch;
      riding = me.ride ? riding + TICK : 0;
      for (const h of list) if (!h.over && h.done()) h.over = true;
      if (!full && s.fish.length && !s.fish.some((f) => f.visible)) {
        full = true;
        put({ id: "full", when: () => true, seen: LONG - 6 }, "All 20 found. The cat is very full.");
      }
      if (s.open || me.inside) {
        if (now) put(null);
        return;
      }
      clock += TICK;
      if (rest > 0) {
        rest -= TICK;
        if (rest <= 0.8 && now) put(null);
        return;
      }
      if (now) {
        now.seen += TICK;
        if (now.over && now.seen > 1.4) {
          tip.classList.add("ok");
          rest = 1.4;
        } else if (now.id !== "move" && now.seen > LONG) {
          now.over = true;
          put(null);
          rest = 0.8;
        } else if (!now.over && !now.when()) put(null);
      }
      for (const h of list) {
        if (h === now) break;
        h.held = !h.over && h.when() ? h.held + 1 : 0;
        if (h.held > 2 && now?.id !== "full" && !now?.over) {
          put(h, words[h.id]);
          break;
        }
      }
    },
  };
}
