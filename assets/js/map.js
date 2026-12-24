/* The corner map and the big one (M). Painted once from the real ground and buildings, so both always agree with the world. */
import { STREETS, BLOCKS, WIDE, route } from "./city.js";
import { PLACES } from "./places.js";
import { createHints } from "./hints.js";
const X0 = -260,
  Z0 = -150,
  WW = 820,
  DD = 330,
  S = 2.4,
  INK = "#18204a";

export function createMap({ surface, shore, solid, SEA, shops, me, clamp }) {
  const paper = document.createElement("canvas");
  paper.width = WW * S;
  paper.height = DD * S;
  {
    const g = paper.getContext("2d"),
      q = 1.25,
      X = (x) => (x - X0) * S,
      Z = (z) => (z - Z0) * S,
      low = document.createElement("canvas"),
      W = (low.width = WW / q),
      H = (low.height = DD / q),
      l = low.getContext("2d"),
      im = l.createImageData(W, H);
    // the ground, one small pixel at a time, then enlarged softly so the coast and hills come out round
    for (let j = 0, n = 0; j < H; j++)
      for (let i = 0; i < W; i++, n += 4) {
        const x = X0 + (i + 0.5) * q,
          z = Z0 + (j + 0.5) * q,
          y = surface(x, z),
          c = y < SEA ? 0x3f9cf0 : shore(x, z) < 5 ? 0xf4dca4 : y > 7 ? 0x3f9447 : y > 3 ? 0x57ab4d : 0x7ccb58;
        im.data[n] = c >> 16;
        im.data[n + 1] = (c >> 8) & 255;
        im.data[n + 2] = c & 255;
        im.data[n + 3] = 255;
      }
    l.putImageData(im, 0, 0);
    g.imageSmoothingQuality = "high";
    g.drawImage(low, 0, 0, paper.width, paper.height);
    const r = (x, z, w, d, c) => {
      g.fillStyle = c;
      g.fillRect(X(x - w / 2), Z(z - d / 2), w * S, d * S);
    };
    BLOCKS.forEach((b) => r(b.x, b.z, b.w, b.d, b.i === 0 && b.j === 2 ? "#6fc24a" : "#d3d8e8"));
    r(60, -11, 420, 2.2, "#8a7565");
    g.lineCap = "round";
    for (const [w, c] of [
      [WIDE + 2.4, INK],
      [WIDE, "#8b93b3"],
    ]) {
      g.lineWidth = w * S;
      g.strokeStyle = c;
      g.beginPath();
      STREETS.forEach(([a, b, c, d]) => {
        g.moveTo(X(a), Z(b));
        g.lineTo(X(c), Z(d));
      });
      g.stroke();
    }
    solid.forEach(([x, z, w, d, h]) => {
      if (x < 900 && w > 3 && d > 2 && h > 3 && h < 40) {
        r(x, z, w + 1, d + 1, INK);
        r(x, z, w, d, x > 280 ? "#b9c6e6" : "#fff0cf");
      }
    });
    shops.forEach((p) => {
      r(p.x, -4.1, 10.4, 5.8, INK);
      r(p.x, -4.1, 9.4, 4.8, "#e2452f");
    });
  }
  const hints = createHints(me);
  const mini = document.getElementById("map"),
    mg = mini.getContext("2d"),
    dlg = document.getElementById("atlas"),
    big = document.getElementById("atlasMap"),
    bg = big.getContext("2d");
  let way = null,
    path = null,
    pathT = 0,
    miniT = 0,
    open = false,
    zoom = 1,
    cx = 130,
    cz = 15,
    seen = {},
    miniFit = false,
    opener = null,
    named = null; // the job the list was last marked for
  const spot = () => (me.inside ? [me.inside.door.x, me.inside.door.z] : [me.x, me.z]);
  const dot = (g, a, b, r, c, k = 3) => {
    g.beginPath();
    g.arc(a, b, r, 0, 7);
    g.fillStyle = c;
    g.fill();
    g.lineWidth = k;
    g.strokeStyle = INK;
    g.stroke();
  };
  const arrow = (g, a, b, turn, r, c = "#e2452f", edge = "#fff") => {
    g.save();
    g.translate(a, b);
    g.rotate(turn);
    g.beginPath();
    g.moveTo(0, -r * 1.35);
    g.lineTo(r, r);
    g.lineTo(0, r * 0.45);
    g.lineTo(-r, r);
    g.closePath();
    g.lineJoin = "round";
    g.lineWidth = r * 0.7;
    g.strokeStyle = edge;
    g.stroke();
    g.fillStyle = c;
    g.fill();
    g.restore();
  };
  const flag = (g, a, b, r) => {
    g.beginPath();
    g.moveTo(a, b);
    g.lineTo(a - r * 0.8, b - r * 1.3);
    g.arc(a, b - r * 1.7, r * 0.9, 2.7, 6.72);
    g.closePath();
    g.fillStyle = "#e8336d";
    g.fill();
    g.lineWidth = r * 0.28;
    g.strokeStyle = INK;
    g.stroke();
  };
  const line = (g, at, w) => {
    if (!path) return;
    g.lineJoin = g.lineCap = "round";
    for (const [k, c] of [
      [w * 1.9, INK],
      [w, way ? "#ff5f96" : "#ffc928"],
    ]) {
      g.lineWidth = k;
      g.strokeStyle = c;
      g.beginPath();
      path.forEach((p, i) => {
        const [a, b] = at(...p);
        i ? g.lineTo(a, b) : g.moveTo(a, b);
      });
      g.stroke();
    }
  };

  /* The corner map is drawn at its real size, so a mark is as many pixels wide on a phone as on a desk. */
  function corner() {
    // turns with the camera; a rounded window like a dashboard satnav
    if (!miniFit) {
      const cw = mini.clientWidth,
        d = Math.min(devicePixelRatio, 2);
      if (!cw) return;
      mini.width = cw * d;
      mini.height = mini.clientHeight * d;
      miniFit = true;
    }
    const w = mini.width,
      h = mini.height,
      small = mini.clientWidth < 200,
      u = w / mini.clientWidth,
      k = ((me.ride ? 0.68 : 1) * (small ? 1.25 : 1.8) * u) / S,
      [px, pz] = spot(),
      ox = w / 2,
      oy = h * 0.68,
      turn = (me.inside ? Math.PI / 2 : me.yaw) - Math.PI / 2,
      ca = Math.cos(turn),
      sa = Math.sin(turn);
    const at = (x, z) => {
      const a = (x - px) * S * k,
        b = (z - pz) * S * k;
      return [ox + a * ca - b * sa, oy + a * sa + b * ca];
    };
    mg.fillStyle = "#3f9cf0";
    mg.fillRect(0, 0, w, h);
    mg.save();
    mg.translate(ox, oy);
    mg.rotate(turn);
    mg.scale(k, k);
    mg.drawImage(paper, (X0 - px) * S, (Z0 - pz) * S);
    mg.restore();
    line(mg, at, (small ? 3.4 : 4.5) * u);
    if (!small)
      seen.fish.forEach((f) => {
        if (f.visible) dot(mg, ...at(f.userData.x, f.userData.z), 3 * u, "#f29a3a", 1.4 * u);
      });
    seen.rides.forEach((v) => {
      if (v !== me.ride) dot(mg, ...at(v.x, v.z), (small ? 2.6 : 4) * u, "#fff", 1.5 * u);
    });
    // where to: a big mark, or an arrow on the rim when it lies outside
    const pin = (x, z, f, c) => {
      const [a, b] = at(x, z),
        e = 13 * u,
        i = clamp(a, e, w - e),
        j = clamp(b, e, h - e);
      if (Math.hypot(a - i, b - j) < 6 * u) f(i, j);
      else arrow(mg, i, j, Math.atan2(b - j, a - i) + Math.PI / 2, 6.5 * u, c, INK);
    };
    const to = seen.job.to;
    pin(to.x, to.z, (a, b) => dot(mg, a, b, (small ? 6 : 7.5) * u, "#ffc928", 2.8 * u), "#ffc928");
    if (way) pin(...way, (a, b) => flag(mg, a, b, 7 * u), "#ff5f96");
    arrow(mg, ox, oy, me.inside ? 0 : me.yaw - me.face, (small ? 6.5 : 7.5) * u);
  }
  /* The next stop is out of sight: an arrow at that side of the screen, turned the way to go. */
  const point = document.getElementById("point"),
    needle = point.firstElementChild;
  let pointed = false,
    side = "",
    aimed = 999,
    hue = "";
  function pointer(gone) {
    const to = seen.job.to,
      tx = way ? way[0] : to.x,
      tz = way ? way[1] : to.z,
      far = Math.hypot(tx - me.x, tz - me.z);
    let rel = 0,
      on = false;
    if (!gone && !me.inside && far > 7) {
      // seen from the camera, which hangs back behind the cat
      const back = me.dist * Math.cos(me.pitch),
        x = tx - me.x + Math.cos(me.yaw) * back,
        z = tz - me.z - Math.sin(me.yaw) * back,
        wide = innerWidth / innerHeight,
        half = Math.atan(Math.tan(((wide < 0.95 ? 34 : 27) * Math.PI) / 180) * wide);
      rel = me.yaw - Math.atan2(-z, x);
      rel = Math.atan2(Math.sin(rel), Math.cos(rel));
      on = Math.abs(rel) > half * (pointed ? 0.86 : 1);
    }
    if (on !== pointed) point.hidden = !(pointed = on);
    if (!on) return;
    // straight behind, it stays on the side it was already showing
    const now = Math.abs(rel) > 2.9 && side ? side : rel > 0 ? "right" : "left",
      c = way ? "way" : "job";
    if (now !== side) point.dataset.side = side = now;
    if (c !== hue) point.dataset.to = hue = c;
    if (Math.abs(rel - aimed) > 0.02) needle.style.transform = `rotate(${(aimed = rel).toFixed(2)}rad)`;
  }
  // an upright screen shows the island on end, east at the top, so all of it fits
  const tall = () => innerHeight > innerWidth,
    scale = () =>
      (tall() ? Math.min(big.width / DD, big.height / WW) : Math.min(big.width / WW, big.height / DD)) * 0.97 * zoom;
  const onBig = (x, z) => {
    const k = scale(),
      a = (x - cx) * k,
      b = (z - cz) * k;
    return tall() ? [big.width / 2 + b, big.height / 2 - a] : [big.width / 2 + a, big.height / 2 + b];
  };
  const turnBack = (a, b) => (tall() ? [-b, a] : [a, b]); // a step on the screen, as a step on the island
  function atlas() {
    const k = scale(),
      w = big.width,
      h = big.height,
      dpr = big.width / (big.clientWidth || 1),
      vw = (tall() ? h : w) / k / 2,
      vh = (tall() ? w : h) / k / 2;
    cx = vw * 2 >= WW ? X0 + WW / 2 : clamp(cx, X0 + vw, X0 + WW - vw);
    cz = vh * 2 >= DD ? Z0 + DD / 2 : clamp(cz, Z0 + vh, Z0 + DD - vh);
    bg.fillStyle = "#3f9cf0";
    bg.fillRect(0, 0, w, h);
    const [a, b] = onBig(X0, Z0);
    bg.save();
    bg.translate(a, b);
    if (tall()) bg.rotate(-Math.PI / 2);
    bg.drawImage(paper, 0, 0, WW * k, DD * k);
    bg.restore();
    line(bg, onBig, 4.5 * dpr);
    seen.fish.forEach((f) => {
      if (f.visible) dot(bg, ...onBig(f.userData.x, f.userData.z), 4.5 * dpr, "#f29a3a", 1.5 * dpr);
    });
    seen.rides.forEach((v) => {
      if (v !== me.ride) dot(bg, ...onBig(v.x, v.z), 5.5 * dpr, "#fff", 1.8 * dpr);
    });
    const at = k / dpr, // screen pixels to a unit of island
      px = 13 * dpr,
      next = seen.job.to;
    marks.length = 0;
    walls.forEach((r) => marks.push(r));
    const block = (a, b, w, h, to) => marks.push({ a, b, w, h, to });
    // the six shops stand close together: spread their numbers along the street until they can be read, each on a stalk
    const step = Math.max(shops[1].x - shops[0].x, 23 / at),
      mid = (shops[0].x + shops[5].x) / 2,
      r = 9.5 * dpr;
    bg.lineCap = "round";
    const heads = shops.map((p, i) => {
      const foot = onBig(p.x, -4),
        head = onBig(mid + (i - 2.5) * step, -4 - 30 / at);
      bg.lineWidth = 2.5 * dpr;
      bg.strokeStyle = INK;
      bg.beginPath();
      bg.moveTo(...foot);
      bg.lineTo(...head);
      bg.stroke();
      return head;
    });
    bg.textAlign = "center";
    bg.textBaseline = "middle";
    bg.lineJoin = "round";
    bg.font = `900 ${px}px "Zen Maru", sans-serif`;
    heads.forEach(([a, b], i) => {
      const on = next.key === i;
      dot(bg, a, b, on ? r * 1.2 : r, on ? "#ffc928" : "#c93421", 2.2 * dpr);
      bg.fillStyle = on ? INK : "#fff";
      bg.fillText(i + 1, a, b + 0.5 * dpr);
      block(a, b, r * 1.2, r * 1.2, spots[i]);
    });
    if (typeof next.key !== "number") dot(bg, ...onBig(next.x, next.z), 9 * dpr, "#ffc928", 3 * dpr);
    const [ax, az] = onBig(...spot());
    block(ax, az, 11 * dpr, 11 * dpr);
    if (way) {
      const [a, b] = onBig(...way);
      block(a, b - 12 * dpr, 9 * dpr, 13 * dpr);
    }
    // names look for a free place around their spot, and wait for a closer look if there is none
    const label = (t, x, z, gap, to) => {
      const [a, b] = onBig(x, z),
        w = bg.measureText(t).width / 2 + 3 * dpr,
        h = px * 0.62,
        free = (a, b) =>
          a > w &&
          a < big.width - w &&
          b > h &&
          b < big.height - h &&
          !marks.some((m) => Math.abs(m.a - a) < m.w + w && Math.abs(m.b - b) < m.h + h);
      for (const q of [gap, gap + 10 * dpr, gap + 22 * dpr])
        for (const [i, j] of AROUND) {
          const m = a + i * (q + w),
            n = b + j * (q + h);
          if (!free(m, n)) continue;
          block(m, n, w, h, to);
          bg.lineWidth = 4.5 * dpr;
          bg.strokeStyle = INK;
          bg.strokeText(t, m, n);
          bg.fillStyle = "#fff";
          bg.fillText(t, m, n);
          return;
        }
    };
    spots.slice(6).forEach((p) => {
      const [a, b] = onBig(p.x, p.z);
      dot(bg, a, b, 3 * dpr, "#fff", 2.5 * dpr);
      label(p.name, p.x, p.z, 5 * dpr, p);
    });
    if (at > 2)
      heads.forEach(([a, b], i) => {
        const [x, z] = tall()
          ? [cx - (b - big.height / 2) / k, cz + (a - big.width / 2) / k]
          : [cx + (a - big.width / 2) / k, cz + (b - big.height / 2) / k];
        label(shops[i].name, x, z, r * 1.2, spots[i]);
      });
    if (way) flag(bg, ...onBig(...way), 9 * dpr);
    arrow(bg, ax, az, (tall() ? 0 : Math.PI / 2) - me.face, 9 * dpr);
  }
  const AROUND = [
      [0, 1],
      [0, -1],
      [1, 0],
      [-1, 0],
    ],
    marks = [], // what is already written on the map: centre, half size, and where a tap on it leads
    spots = [...shops.map((p) => ({ name: p.name, x: p.x, z: -4, go: [p.x, 0.5] })), ...PLACES.map((p) => ({ ...p }))];
  let walls = []; // the buttons that lie over the map
  const fit = () => {
    const d = Math.min(devicePixelRatio, 2),
      o = big.getBoundingClientRect();
    big.width = o.width * d;
    big.height = o.height * d;
    walls = [...dlg.querySelectorAll(".atlas-zoom, .atlas-close, .atlas-key")].map((e) => {
      const r = e.getBoundingClientRect();
      return {
        a: (r.left + r.width / 2 - o.left) * d,
        b: (r.top + r.height / 2 - o.top) * d,
        w: (r.width / 2 + 4) * d,
        h: (r.height / 2 + 4) * d,
      };
    });
  };
  /* the same places as a list of buttons, for anyone who would rather not aim at a map */
  const shut = document.getElementById("atlasClose"),
    picks = spots.map((p, i) => {
      const li = document.createElement("li"),
        b = document.createElement("button"),
        n = document.createElement("b"),
        t = document.createElement("span");
      b.type = "button";
      n.textContent = i < 6 ? i + 1 : "";
      n.setAttribute("aria-hidden", true);
      t.textContent = p.name;
      b.append(n, t);
      b.addEventListener("click", () => {
        choose(way && way.of === p ? null : p);
        if (zoom > 1) [cx, cz] = [p.x, p.z];
      });
      li.append(b);
      document.getElementById(i < 6 ? "atlasShops" : "atlasPlaces").append(li);
      return b;
    });
  const tell = () => {
    const key = seen.job?.to.key;
    if (key !== named) {
      named = key;
      picks.forEach((b, i) => {
        const on = (i < 6 ? i : spots[i].key) === key;
        b.classList.toggle("next", on);
        b.querySelector("em")?.remove();
        if (on) b.append(Object.assign(document.createElement("em"), { textContent: "Next" }));
      });
    }
    picks.forEach((b, i) => b.setAttribute("aria-pressed", !!way && way.of === spots[i]));
    shut.firstElementChild.textContent = way ? "Go" : "Close";
    shut.classList.toggle("go", !!way);
  };
  /* a named spot, a bare point on the ground, or nothing */
  function choose(p) {
    way = p && (p.go ? Object.assign([...p.go], { of: p }) : p);
    pathT = 0;
    tell();
  }
  const grow = (k, x = big.clientWidth / 2, y = big.clientHeight / 2) => {
    const d = big.width / big.clientWidth,
      s = scale(),
      [a, b] = turnBack(x * d - big.width / 2, y * d - big.height / 2);
    zoom = clamp(zoom * k, 1, 9);
    const n = scale();
    cx += a / s - a / n;
    cz += b / s - b / n;
  };
  const fingers = new Map();
  let moved = 0,
    spread = 0;
  big.addEventListener(
    "wheel",
    (e) => {
      e.preventDefault();
      const r = big.getBoundingClientRect();
      grow(Math.exp(-e.deltaY * 0.0015), e.clientX - r.left, e.clientY - r.top);
    },
    { passive: false },
  );
  big.addEventListener("pointerdown", (e) => {
    if (!fingers.size) moved = 0;
    fingers.set(e.pointerId, [e.clientX, e.clientY]);
    big.setPointerCapture(e.pointerId);
    spread = 0;
  });
  big.addEventListener("pointermove", (e) => {
    const p = fingers.get(e.pointerId);
    if (!p) return;
    const dx = e.clientX - p[0],
      dy = e.clientY - p[1];
    p[0] = e.clientX;
    p[1] = e.clientY;
    moved += Math.abs(dx) + Math.abs(dy);
    const d = big.width / big.clientWidth / scale() / fingers.size;
    const [a, b] = turnBack(dx, dy);
    cx -= a * d;
    cz -= b * d;
    if (fingers.size === 2) {
      const [a, b] = [...fingers.values()],
        m = Math.hypot(a[0] - b[0], a[1] - b[1]),
        r = big.getBoundingClientRect();
      if (spread) grow(m / spread, (a[0] + b[0]) / 2 - r.left, (a[1] + b[1]) / 2 - r.top);
      spread = m;
      moved = 99;
    }
  });
  big.addEventListener("pointerup", (e) => {
    if (fingers.delete(e.pointerId) && moved < 7) {
      const r = big.getBoundingClientRect(),
        d = big.width / big.clientWidth,
        [a, b] = turnBack((e.clientX - r.left) * d - big.width / 2, (e.clientY - r.top) * d - big.height / 2),
        x = cx + a / scale(),
        z = cz + b / scale();
      const u = (e.clientX - r.left) * d,
        v = (e.clientY - r.top) * d,
        hit = marks.find((m) => m.to && Math.abs(m.a - u) < m.w + 5 * d && Math.abs(m.b - v) < m.h + 5 * d)?.to;
      if (hit) choose(way?.of === hit ? null : hit);
      else
        choose(
          way && Math.hypot(way[0] - x, way[1] - z) < 14 / zoom ? null : [clamp(x, X0, X0 + WW), clamp(z, Z0, Z0 + DD)],
        );
    }
  });
  big.addEventListener("pointercancel", (e) => fingers.delete(e.pointerId));
  document.getElementById("zoomIn").addEventListener("click", () => grow(1.5));
  document.getElementById("zoomOut").addEventListener("click", () => grow(1 / 1.5));
  const show = (on, from) => {
    if (on === open) return;
    open = on;
    dlg.hidden = !on;
    fingers.clear();
    if (on) {
      // back to whatever had the keyboard, unless a button says it was the one
      opener = from || (document.activeElement === document.body ? null : document.activeElement);
      tell();
      fit();
      zoom = 1;
      cx = X0 + WW / 2;
      cz = Z0 + DD / 2;
      const at = (way && picks.findIndex((b) => b.getAttribute("aria-pressed") === "true")) || 0,
        first = way && at >= 0 ? picks[at] : picks.find((b) => b.classList.contains("next")) || picks[0];
      first.focus({ preventScroll: true });
      first.scrollIntoView({ block: "nearest" });
    } else (opener?.offsetParent ? opener : document.getElementById("play")).focus({ preventScroll: true });
  };
  addEventListener("resize", () => {
    miniFit = false;
    if (open) fit();
  });
  mini.parentElement.addEventListener("click", (e) =>
    show(true, e.detail ? document.getElementById("play") : e.currentTarget),
  );
  shut.addEventListener("click", () => show(false));
  return {
    get open() {
      return open;
    },
    show,
    get way() {
      return way;
    },
    reset() {
      way = path = named = null;
      miniFit = false;
      show(false);
      point.hidden = true;
      pointed = false;
      hints.reset();
    },
    update(dt, state) {
      seen = state;
      const [x, z] = spot();
      if (way && Math.hypot(way[0] - x, way[1] - z) < 7) {
        choose(null);
        state.arrived();
      }
      if ((pathT -= dt) < 0) {
        pathT = 0.4;
        const to = way || [state.job.to.x, state.job.to.z];
        path = Math.hypot(to[0] - x, to[1] - z) > 14 ? route([x, z], to) : null;
      }
      if ((miniT -= dt) < 0) {
        miniT = 0.04;
        open ? atlas() : corner();
      }
      pointer(open);
      state.open = open;
      hints.update(dt, state);
    },
  };
}
