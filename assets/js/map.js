/* The corner map and the big one (M). Painted once from the real ground and buildings, so both always agree with the world. */
import { STREETS, BLOCKS, PLACES, WIDE, route } from "./city.js";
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
    seen = {};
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
  const arrow = (g, a, b, turn, r) => {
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
    g.strokeStyle = "#fff";
    g.stroke();
    g.fillStyle = "#e2452f";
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

  function corner() {
    // turns with the camera; a rounded window like a dashboard satnav
    const w = mini.width,
      h = mini.height,
      k = ((me.ride ? 0.95 : 1.45) * w) / 520,
      [px, pz] = spot(),
      ox = w / 2,
      oy = h * 0.62,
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
    line(mg, at, 9);
    const pin = (x, z, f) => {
      let [a, b] = at(x, z);
      f(clamp(a, 24, w - 24), clamp(b, 34, h - 24));
    };
    seen.fish?.forEach((f) => {
      if (f.visible) dot(mg, ...at(f.userData.x, f.userData.z), 6, "#f29a3a");
    });
    seen.cars?.forEach((c) => dot(mg, ...at(c.x, c.z), 5, "#c3cadb"));
    seen.rides?.forEach((v) => {
      if (v !== me.ride) dot(mg, ...at(v.x, v.z), 8, "#fff");
    });
    pin(seen.job.to.x, seen.job.to.z, (a, b) => dot(mg, a, b, 13, "#ffc928", 5));
    if (way) pin(...way, (a, b) => flag(mg, a, b, 13));
    arrow(mg, ox, oy, me.inside ? 0 : me.yaw - me.face, 13);
  }
  // an upright screen shows the island on end, east at the top, so all of it fits
  const tall = () => big.height > big.width,
    scale = () =>
      (tall() ? Math.min(big.width / DD, (big.height * 0.78) / WW) : Math.min(big.width / WW, big.height / DD)) * zoom;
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
    line(bg, onBig, 5 * dpr);
    seen.fish.forEach((f) => {
      if (f.visible) dot(bg, ...onBig(f.userData.x, f.userData.z), 4.5 * dpr, "#f29a3a", 1.5 * dpr);
    });
    seen.rides.forEach((v) => {
      if (v !== me.ride) dot(bg, ...onBig(v.x, v.z), 5.5 * dpr, "#fff", 1.8 * dpr);
    });
    const px = 13 * dpr;
    bg.font = `900 ${px}px "Zen Maru", sans-serif`;
    bg.textAlign = "center";
    bg.textBaseline = "middle";
    bg.lineJoin = "round";
    const used = [];
    const label = (t, x, z, up) => {
      let [a, b] = onBig(x, z);
      b += up * dpr;
      const q = bg.measureText(t).width / 2 + 4 * dpr,
        clash = () => used.some((u) => Math.abs(u[0] - a) < u[2] + q && Math.abs(u[1] - b) < px * 1.25);
      for (let n = 0; n < 5 && clash(); n++) b += Math.sign(up) * px * 1.3;
      if (clash()) return;
      used.push([a, b, q]);
      bg.lineWidth = 4.5 * dpr;
      bg.strokeStyle = INK;
      bg.strokeText(t, a, b);
      bg.fillStyle = "#fff";
      bg.fillText(t, a, b);
    };
    PLACES.forEach(([x, z, name]) => label(name, x, z, 12));
    k / dpr < 3
      ? label("My projects", 60, -7, -15)
      : shops.forEach((p, i) => label(p.name, p.x, -7, k / dpr > 6 ? -13 : [-13, -30][i % 2]));
    dot(bg, ...onBig(seen.job.to.x, seen.job.to.z), 9 * dpr, "#ffc928", 3 * dpr);
    if (way) flag(bg, ...onBig(...way), 10 * dpr);
    const [ax, az] = onBig(...spot());
    arrow(bg, ax, az, (tall() ? 0 : Math.PI / 2) - me.face, 10 * dpr);
  }
  const fit = () => {
    const d = Math.min(devicePixelRatio, 2);
    big.width = big.clientWidth * d;
    big.height = big.clientHeight * d;
  };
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
      way =
        way && Math.hypot(way[0] - x, way[1] - z) < 14 / zoom ? null : [clamp(x, X0, X0 + WW), clamp(z, Z0, Z0 + DD)];
      pathT = 0;
    }
  });
  big.addEventListener("pointercancel", (e) => fingers.delete(e.pointerId));
  document.getElementById("zoomIn").addEventListener("click", () => grow(1.5));
  document.getElementById("zoomOut").addEventListener("click", () => grow(1 / 1.5));
  const show = (on) => {
    if (on === open) return;
    open = on;
    dlg.hidden = !on;
    fingers.clear();
    if (on) {
      fit();
      zoom = 1;
      cx = X0 + WW / 2;
      cz = Z0 + DD / 2;
      document.getElementById("atlasClose").focus({ preventScroll: true });
    } else document.getElementById("playClose").focus({ preventScroll: true });
  };
  addEventListener("resize", () => open && fit());
  mini.parentElement.addEventListener("click", () => show(true));
  document.getElementById("atlasClose").addEventListener("click", () => show(false));
  return {
    get open() {
      return open;
    },
    show,
    get way() {
      return way;
    },
    reset() {
      way = path = null;
      show(false);
    },
    update(dt, state) {
      seen = state;
      const [x, z] = spot();
      if (way && Math.hypot(way[0] - x, way[1] - z) < 7) {
        way = null;
        pathT = 0;
        state.arrived();
      }
      if ((pathT -= dt) < 0) {
        pathT = 0.4;
        const to = way || (state.job.on ? [state.job.to.x, state.job.to.z] : null);
        path = to && Math.hypot(to[0] - x, to[1] - z) > 14 ? route([x, z], to) : null;
      }
      if ((miniT -= dt) < 0) {
        miniT = 0.04;
        open ? atlas() : corner();
      }
    },
  };
}
