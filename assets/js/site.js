/* Page behaviour: scrolling, and handing the scroll position to the town. */
const WIN = "All 20 found. The cat is very full.";
const TOUCH = "Stick to walk, push it to the edge to run. Drag anywhere else to look around. Follow the yellow light.";
/* a short buzz, where the phone can */
const BUZZ = { hit: 60, train: 120, parcel: [30, 40, 60], end: [40, 60, 40, 60, 120], paid: 40, wet: 30 };
/* what play mode calls out */
const SHOUT = {
  hit: "Ouch!",
  train: "Mind the train!",
  wet: "Splash!",
  sorry: "Sorry!",
  start: "Delivery! Follow the light",
  go: "Six parcels to deliver.\nFollow the yellow light!",
  later: "Not this shop yet.\nFollow the yellow light",
  late: "Too late!",
  arrived: "You made it!",
  open: (v) => `${SHOPS[v.key]}\nis open! ${v.n} of 6`,
  end: "All delivered!",
  paid: (v) => `Delivered! +¥${v}`,
  air: (v) => `Big air! ${v.toFixed(1)} s`,
};
const PLACE = {
  gate: "The red gate",
  light: "The lighthouse",
  pier: "The pier",
  tower: "Hikari Tower",
  park: "The park",
  wheel: "The big wheel",
  base: "Timed deliveries",
  station: "The station",
};
const SHOPS = [...document.querySelectorAll(".project h3")].map((h) => h.textContent);
const VERB = { riding: "Get off", foot: "Ride", enter: "Go in", exit: "Go out" };
let toastT,
  tipT,
  endT,
  round = null,
  drifted = false;
const clock = (s) => `${Math.floor(s / 60)}:${String(Math.floor(s % 60)).padStart(2, "0")}`;
/* the little line under the contact card: the time, the best one kept on this device, the snacks and a kind word */
function results() {
  const time = Math.max(1, Math.floor(round.time)),
    snacks = document.getElementById("score").textContent,
    found = parseInt(snacks);
  let best = 0;
  try {
    best = parseInt(localStorage.getItem("courier-best")) || 0;
    if (!best || time < best) localStorage.setItem("courier-best", time);
  } catch {
    // no storage here: the time still shows
  }
  const rank =
    found === 20
      ? "Every parcel and every snack. Legend."
      : found >= 8
        ? "Came for the parcels, stayed for the snacks."
        : time < 75
          ? "Fastest paws in town."
          : time < 150
            ? "Right on time."
            : time < 300
              ? "Steady paws, happy shops."
              : "Took the scenic route. Good choice.";
  document.getElementById("byeRank").textContent = rank;
  document.getElementById("byeStats").textContent = [
    `Time ${clock(time)}`,
    best && time < best ? "New best!" : `Best ${clock(best || time)}`,
    `Taiyaki ${snacks}`,
  ].join(" · ");
}
/* the round is over: clear the screen for the fireworks, then ask the question the whole town leads up to */
function ending(on) {
  const root = document.documentElement,
    bye = document.getElementById("bye");
  clearTimeout(endT);
  root.classList.toggle("finale", on);
  bye.hidden = true;
  if (on)
    endT = setTimeout(() => {
      results();
      root.classList.remove("finale");
      bye.hidden = false;
      document.getElementById("byeMail").focus({ preventScroll: true });
    }, 4600);
}
function say(kind, v) {
  const ride = document.getElementById("ride"),
    jump = document.getElementById("jump");
  if (VERB[kind]) {
    const on = kind === "riding";
    ride.firstElementChild.textContent = VERB[kind];
    jump.textContent = on ? "Drift" : "Jump";
    if (on && !drifted) {
      drifted = true;
      const tip = document.getElementById("tip");
      tip.textContent = matchMedia("(pointer: coarse)").matches
        ? "Hold Drift in a corner, then let go for a boost."
        : "Hold Space in a corner to drift, then let go for a boost.";
      tip.hidden = false;
      clearTimeout(tipT);
      tipT = setTimeout(() => (tip.hidden = true), 6000);
    }
    return;
  }
  if (kind === "end") ending(true);
  if (BUZZ[kind] && !reduce) navigator.vibrate?.(BUZZ[kind]);
  const el = document.getElementById("toast"),
    s = SHOUT[kind];
  if (!s) return;
  if (kind === "open" && v.n === 1) document.getElementById("tip").hidden = true; // it worked, so it has been read
  const [big, small] = (typeof s === "function" ? s(v) : s).split("\n");
  el.textContent = big;
  if (small) el.innerHTML = `<b>${el.innerHTML}</b> ${small}`;
  el.classList.toggle("sign", !!small);
  el.classList.add("on");
  clearTimeout(toastT);
  toastT = setTimeout(() => el.classList.remove("on"), kind === "go" ? 3200 : 1700);
}
function showJob(job) {
  const el = document.getElementById("job"),
    key = job.to.key,
    left = Math.ceil(job.left);
  round = job;
  el.hidden = false;
  el.classList.toggle("late", job.on && left <= 6);
  const c = job.stage === "bonus" ? "" : clock(job.time);
  if (el.children[2].textContent !== c) el.children[2].textContent = c;
  if (job.stage !== "bonus") {
    const a = `${job.count} / 6`,
      b = job.stage === "home" ? "All delivered! Go to the station" : `Deliver to ${SHOPS[key]}`;
    el.classList.remove("late");
    if (el.children[0].textContent !== a) el.children[0].textContent = a;
    if (el.children[1].textContent !== b) el.children[1].textContent = b;
    return;
  }
  const a = job.on ? `${left} s` : `¥${job.cash}`,
    b = (typeof key === "number" ? SHOPS[key] : PLACE[key]) + (job.on && job.cash ? `  ¥${job.cash}` : "");
  if (el.children[0].textContent !== a) el.children[0].textContent = a;
  if (el.children[1].textContent !== b) el.children[1].textContent = b;
}
const reduce = matchMedia("(prefers-reduced-motion: reduce)").matches || /[?&]static/.test(location.search);

/* Each section names a stop in town. Between stops the position eases, so the camera lingers at each one. */
const sections = [...document.querySelectorAll("[data-stop]")];
let marks = [],
  place = 0,
  wide = innerWidth;
function measure() {
  const max = document.documentElement.scrollHeight - innerHeight;
  marks = sections.map((el, i) => {
    const r = el.getBoundingClientRect();
    const mid =
      innerWidth <= 860 && el.classList.contains("project") ? r.bottom - innerHeight / 2 : r.top + r.height / 2;
    return i === 0 ? 0 : Math.min(max, mid + scrollY - innerHeight / 2);
  });
}
// turning a phone changes the height of everything: go back to the stop that was on screen
addEventListener("resize", () => {
  const stop = Math.round(place),
    turned = innerWidth !== wide;
  wide = innerWidth;
  measure();
  if (turned) scrollTo(0, marks[stop]);
});
document.fonts.ready.then(measure);
measure();
export function progress() {
  const y = scrollY;
  let i = 0;
  while (i < marks.length - 2 && y > marks[i + 1]) i++;
  const f = Math.min(1, Math.max(0, (y - marks[i]) / Math.max(1, marks[i + 1] - marks[i])));
  const e = f * f * (3 - 2 * f);
  return i + f * 0.25 + e * 0.75;
}

/* The project text sits still like a subtitle and changes when the camera reaches the next building. */
const cards = [...document.querySelectorAll(".card")];
const talkTitle = document.getElementById("contactTitle");
function subtitle() {
  const at = (place = progress()),
    clear = talkTitle.getBoundingClientRect().top > innerHeight; // the last card leaves before "Let's talk" comes in
  cards.forEach((c, i) => c.classList.toggle("on", Math.round(at) === i + 2 && (clear || i < cards.length - 1)));
}
addEventListener("scroll", subtitle, { passive: true });
addEventListener("resize", subtitle);
// tabbing to a project that is out of view walks the camera to it
cards.forEach((c, i) =>
  c.addEventListener("focusin", () => {
    if (!c.classList.contains("on"))
      lenis ? lenis.scrollTo(marks[i + 2], { duration: 1, force: true }) : scrollTo(0, marks[i + 2]);
  }),
);

/* sound is off until asked for */
let sound = null,
  loadingSound = false;
const soundButtons = [...document.querySelectorAll(".sound")];
async function toggleSound() {
  if (!sound) {
    const Audio = window.AudioContext || window.webkitAudioContext;
    if (!Audio || loadingSound) return;
    loadingSound = true;
    const ctx = new Audio();
    ctx.resume(); // before any await: Safari only lets a tap itself start sound
    try {
      sound = (await import("./sound.js")).createSound(ctx);
    } catch (err) {
      console.warn("Sound could not load:", err);
      ctx.close();
      return;
    } finally {
      loadingSound = false;
    }
  }
  sound.toggle(!sound.on);
  soundButtons.forEach((b) => b.setAttribute("aria-pressed", sound.on));
}
soundButtons.forEach((b) => b.addEventListener("click", toggleSound));

let lenis = null;
if (!reduce && window.Lenis) {
  lenis = new Lenis({ lerp: 0.09 });
  const raf = (t) => {
    lenis.raf(t);
    requestAnimationFrame(raf);
  };
  requestAnimationFrame(raf);
}
document.querySelectorAll('a[href^="#"]').forEach((a) =>
  a.addEventListener("click", (e) => {
    const el = document.querySelector(a.getAttribute("href"));
    if (!el) return;
    e.preventDefault();
    const id = el.id === "work" ? "shop0" : el.dataset.stop;
    const y = marks[sections.findIndex((s) => s.dataset.stop === id)];
    history.pushState(null, "", a.getAttribute("href"));
    el.tabIndex = -1;
    el.focus({ preventScroll: true }); // the next Tab starts from here
    lenis ? lenis.scrollTo(y, { duration: 1.8 }) : scrollTo(0, y);
  }),
);

/* The town is built behind a closed barrier. Only then does the train run, with the town paused, so nothing
   competes with it for the graphics card. When it has passed, the barrier lifts. If there is no town after
   six seconds, the barrier lifts without the train: the page never stays locked. */
const loader = document.getElementById("loader");
let town = null,
  opened = false;
async function openCrossing() {
  if (opened) return;
  opened = true;
  clearTimeout(tooLong);
  const frames = async (n) => {
    while (n--) await new Promise(requestAnimationFrame);
  };
  if (town) {
    town.run(true);
    await frames(6);
    if (!reduce) {
      town.run(false);
      await frames(2);
      loader.classList.add("pass");
      await new Promise((r) => setTimeout(r, 2000));
      town.run(true);
      await frames(3);
    }
  }
  loader.classList.add("open");
  setTimeout(
    () => {
      document.documentElement.classList.remove("loading");
      loader.remove();
      if (!document.documentElement.classList.contains("playing")) lenis?.start();
    },
    reduce ? 0 : 1080,
  );
}
const tooLong = setTimeout(openCrossing, 6000);
lenis?.stop();

let packed = 0;
try {
  await Promise.allSettled([
    document.fonts.load('80px "Dela Gothic"', "HILMY"),
    document.fonts.load('80px "Dela Gothic"', "学校"),
  ]);
  const { createTown } = await import("./town.js");
  town = await createTown({
    canvas: document.getElementById("world"),
    progress,
    reduce,
    urls: [...document.querySelectorAll(".project a")].map((a) => a.href),
    // shop boards indoors: the same words as the page
    projects: [...document.querySelectorAll(".project")].map((p, i) => ({
      name: SHOPS[i],
      host: new URL(p.querySelector("a").href).hostname,
      text: p.querySelector("p").textContent,
    })),
    onSound: (name) => sound?.hit(name),
    onEnv: (e) => sound?.env(e),
    onSay: say,
    onJob: showJob,
    onLoad: (v) => (packed = v),
    onScore: (n, total) => {
      document.getElementById("score").textContent = `${n} / ${total}`;
      const tip = document.getElementById("tip");
      if (n === 1) tip.hidden = true;
      if (n === total) {
        clearTimeout(tipT);
        tip.textContent = WIN;
        tip.hidden = false;
      }
    },
  });
  document.documentElement.classList.add("ready");
  measure();
  subtitle();
} catch (err) {
  // No WebGL: the page still reads as a page, on a plain sky.
  console.warn("Town could not start:", err);
  document.getElementById("playOpen").parentElement.remove();
  document.getElementById("playHero").remove();
}

if (town && opened)
  town.run(true); // it came after the barrier had already lifted
else openCrossing();

if (town) {
  // if the graphics card drops the picture, the plain heading stands in for the painted name
  const world = document.getElementById("world");
  world.addEventListener("webglcontextlost", () => document.documentElement.classList.add("lost"));
  world.addEventListener("webglcontextrestored", () => document.documentElement.classList.remove("lost"));
  const open = document.getElementById("playOpen"),
    close = document.getElementById("playClose");
  const root = document.documentElement,
    main = document.getElementById("main");
  const tip = document.getElementById("tip"),
    keysTip = tip.textContent;
  let visit = 0;
  const pack = document.getElementById("pack"),
    boxes = [...pack.querySelectorAll(".p-box")],
    fade = document.getElementById("fade");
  const frames = async (n) => {
      while (n--) await new Promise(requestAnimationFrame);
    },
    wait = (ms) => new Promise((r) => setTimeout(r, ms));
  const coarse = matchMedia("(pointer: coarse)").matches;
  let from = open;
  const start = async (e) => {
    from = e?.currentTarget || open;
    if (coarse) root.requestFullscreen?.({ navigationUI: "hide" }).catch(() => {}); // the whole phone, where the browser allows it
    const mine = ++visit,
      here = () => mine === visit;
    root.classList.add("playing");
    root.style.overflow = "hidden";
    main.inert = true;
    lenis?.stop();
    tip.hidden = true;
    if (!history.state?.play) history.pushState({ play: true }, ""); // so the phone's Back button leaves the game, not the site
    if (town.ready) {
      // been here before: a short cut to dark
      close.focus();
      await frames(2);
      fade.classList.add("on");
      await wait(210);
      if (!here()) return;
      town.play(true);
      await frames(4);
      if (!here()) return;
      fade.classList.remove("on");
    } else if (!(await load(here))) return;
    close.focus();
    tip.textContent = coarse ? TOUCH : keysTip;
    tip.hidden = false;
    clearTimeout(tipT);
    tipT = setTimeout(() => (tip.hidden = true), 11000);
  };
  /* The first time, the rest of the town has to be built. Meanwhile the cat loads up: each parcel on its back is a sixth of the work. */
  async function load(here) {
    boxes.forEach((b) => b.classList.remove("on"));
    pack.className = "pack";
    pack.hidden = false;
    pack.focus();
    let failed = false;
    const stacking = (async () => {
      for (let i = 0; i < 6 && here() && !failed; i++) {
        while (packed < (i + 1) / 6 - 0.001 && here() && !failed) await wait(40);
        boxes[i].classList.add("on");
        await wait(reduce ? 0 : 110);
      }
    })();
    try {
      await wait(reduce ? 0 : 340);
      if (!here()) return false; // covered: nothing needs drawing behind it
      town.run(false);
      await town.prepare();
      await stacking;
      if (!here()) return false;
      town.play(true);
      town.run(true);
      await frames(5);
      await wait(reduce ? 0 : 260);
      if (!here()) return false;
    } catch (err) {
      failed = true;
      console.warn("The open town could not be built:", err);
      if (here()) leave();
      return false;
    }
    pack.classList.add("go");
    setTimeout(
      () => {
        if (here()) pack.hidden = true;
      },
      reduce ? 0 : 620,
    );
    return true;
  }
  const stop = () => {
    if (!root.classList.contains("playing")) return;
    visit++;
    fade.classList.remove("on");
    pack.hidden = true;
    ending(false);
    root.classList.remove("playing");
    root.style.overflow = "";
    main.inert = false;
    lenis?.start();
    town.play(false);
    town.run(true);
    if (document.fullscreenElement) document.exitFullscreen().catch(() => {});
    from.focus({ preventScroll: true });
  };
  const leave = () => (history.state?.play ? history.back() : stop());
  document.getElementById("byeStay").addEventListener("click", () => {
    ending(false);
    close.focus({ preventScroll: true });
  });
  document.getElementById("byeAgain").addEventListener("click", async () => {
    const mine = ++visit;
    ending(false);
    close.focus({ preventScroll: true });
    fade.classList.add("on");
    await wait(210);
    if (mine !== visit) return;
    town.play(true);
    await frames(4);
    if (mine === visit) fade.classList.remove("on");
  });
  // a head start, unseen, for anyone about to press it
  ["pointerenter", "focus"].forEach((e) =>
    open.addEventListener(e, () => {
      if (!root.classList.contains("loading")) town.build().catch(() => {});
    }),
  );
  document.getElementById("world").addEventListener("pointerdown", () => {
    if (coarse && root.classList.contains("playing") && tip.textContent === TOUCH)
      setTimeout(() => {
        if (tip.textContent === TOUCH) tip.hidden = true;
      }, 2500);
  }); // read it, tried it, gone
  document.getElementById("playHero").addEventListener("click", start);
  open.addEventListener("click", start);
  close.addEventListener("click", leave);
  addEventListener("popstate", stop);
  addEventListener("keydown", (e) => {
    if (!root.classList.contains("playing")) return;
    const site = document.getElementById("site");
    const atlas = document.getElementById("atlas"),
      mapOpen = document.getElementById("mapOpen"),
      inMap = !atlas.hidden;
    const bye = document.getElementById("bye");
    if (e.key === "Escape" && !bye.hidden && !inMap) {
      document.getElementById("byeStay").click();
      return;
    }
    if (e.key === "Escape") inMap ? document.getElementById("atlasClose").click() : leave();
    if (e.key === "Tab") {
      e.preventDefault();
      if (!pack.hidden) return;
      const l = (
        inMap
          ? ["atlasClose", "zoomIn", "zoomOut"].map((i) => document.getElementById(i))
          : [
              ...(bye.hidden ? [] : ["byeMail", "byeAgain", "byeStay"].map((i) => document.getElementById(i))),
              close,
              soundButtons[1],
              site,
              document.getElementById("home"),
              document.getElementById("ride"),
              mapOpen,
            ]
      ).filter((b) => !b.hidden && getComputedStyle(b).visibility !== "hidden");
      const at = l.indexOf(document.activeElement);
      l[e.shiftKey ? (Math.max(at, 0) - 1 + l.length) % l.length : (at + 1) % l.length].focus();
    }
    // next to a shop, Enter goes in rather than pressing Exit
    if (
      e.key === "Enter" &&
      !site.hidden &&
      !inMap &&
      bye.hidden &&
      !e.repeat &&
      [close, document.body].includes(document.activeElement)
    ) {
      e.preventDefault();
      site.click();
    }
  });
  if (/[?&]play/.test(location.search)) start();
}
