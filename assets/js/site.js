/* Page behaviour: language, scrolling, and handing the scroll position to the town. */
const ID = {
  "nav.about":"Tentang","nav.work":"Karya","nav.contact":"Kontak","nav.play":"Main jadi kucing",
  "hero.role":"Website developer","hero.see":"Lihat karya",
  "about.statement":"Saya mendesain dan membangun website, dan saya peduli pada <em>detail</em> kecil yang sering dilewatkan orang.",
  "about.p1":"Saya pegang seluruh pekerjaannya, dari layout pertama sampai domain live, dan tetap ada setelah rilis.",
  "p0":"Situs perusahaan dan toko kursus, plus tiket bootcamp dengan check-in QR dan sertifikat.",
  "p1":"Kafe dan coworking space di Tegal, dengan reservasi meja.",
  "p2":"Resto Arab di Bogor. Pelanggan pesan antar lewat WhatsApp.",
  "p3":"Company profile perusahaan machining dan fabrikasi di Cikarang. Dibangun ulang dari HTML statis.",
  "p4":"Apotek online dengan katalog, keranjang, checkout, dan panel admin produk.",
  "p5":"Katalog merchandise custom untuk perusahaan di Jakarta. Pesanan lewat WhatsApp.",
  "contact.a":"Ada","contact.b":"proyek?","footer.top":"Kembali ke pagi",
  "play.exit":"Keluar","play.home":"Balik ke kota","play.jump":"Lompat","play.tip":"Panah atau WASD buat jalan, Shift buat lari, spasi buat lompat, E buat naik kendaraan atau masuk rumah, M buat buka peta. Ikuti cahaya kuning buat mulai antar paket, atau bebas ke mana aja cari 20 taiyaki.",
  "map.title":"Mau ke mana?","map.shop":"Karya saya","map.job":"Antaran","map.ride":"Kendaraan","map.close":"Tutup"
};
const WIN = {en:"All 20 found. The cat is very full.", id:"Ketemu semua. Kucingnya kenyang banget."};
const TOUCH = {en:"Drag to walk, further to run. Tap the map to pick a place. Follow the yellow light for a delivery.", id:"Geser buat jalan, lebih jauh buat lari. Ketuk peta buat pilih tujuan. Ikuti cahaya kuning buat antar paket."};
/* what play mode calls out */
const SHOUT = {
  hit:{en:"Ouch!", id:"Aduh!"}, train:{en:"Mind the train!", id:"Awas kereta!"}, wet:{en:"Splash!", id:"Kecebur!"}, sorry:{en:"Sorry!", id:"Maaf!"},
  start:{en:"Delivery! Follow the light", id:"Antar paket! Ikuti cahayanya"}, late:{en:"Too late!", id:"Telat!"}, arrived:{en:"You made it!", id:"Sampai tujuan!"},
  paid:{en:v => `Delivered! +¥${v}`, id:v => `Sampai! +¥${v}`}, air:{en:v => `Big air! ${v.toFixed(1)} s`, id:v => `Terbang! ${v.toFixed(1)} dtk`}
};
const PLACE = {en:{gate:"The red gate", light:"The lighthouse", pier:"The pier", tower:"Hikari Tower", park:"The park", wheel:"The big wheel", base:"Start a delivery"}, id:{gate:"Gerbang merah", light:"Mercusuar", pier:"Dermaga", tower:"Menara Hikari", park:"Taman", wheel:"Bianglala", base:"Mulai antar paket"}};
const SHOPS = [...document.querySelectorAll(".project h3")].map(h => h.textContent);
const VERB = {riding:{en:"Get off", id:"Turun"}, foot:{en:"Ride", id:"Naik"}, enter:{en:"Go in", id:"Masuk"}, exit:{en:"Go out", id:"Keluar"}};
let toastT, tipT;
function say(kind, v){
  const ride = document.getElementById("ride"), jump = document.getElementById("jump"), id = lang === "id";
  if(VERB[kind]){ const on = kind === "riding"; ride.firstElementChild.textContent = VERB[kind][lang]; jump.textContent = on ? "Drift" : (id ? ID["play.jump"] : EN["play.jump"]); if(on) document.getElementById("tip").hidden = true; return; }
  const el = document.getElementById("toast"), s = SHOUT[kind][lang]; el.textContent = typeof s === "function" ? s(v) : s; el.classList.add("on"); clearTimeout(toastT); toastT = setTimeout(() => el.classList.remove("on"), 1700);
}
function showJob(job){
  const el = document.getElementById("job"), key = job.to.key, left = Math.ceil(job.left); el.hidden = false; el.classList.toggle("late", job.on && left <= 6);
  const a = job.on ? `${left} ${lang === "id" ? "dtk" : "s"}` : `¥${job.cash}`, b = (typeof key === "number" ? SHOPS[key] : PLACE[lang][key]) + (job.on && job.cash ? `  ¥${job.cash}` : "");
  if(el.children[0].textContent !== a) el.children[0].textContent = a; if(el.children[1].textContent !== b) el.children[1].textContent = b;
}
const EN = {};
document.querySelectorAll("[data-i18n]").forEach(el => EN[el.dataset.i18n] = el.innerHTML);
let lang = "en";
function setLang(l){
  lang = l; document.documentElement.lang = l;
  const d = l === "id" ? ID : EN;
  document.querySelectorAll("[data-i18n]").forEach(el => { if(d[el.dataset.i18n] != null) el.innerHTML = d[el.dataset.i18n]; });
  document.getElementById("playOpen").setAttribute("aria-label", d["nav.play"]);
  document.getElementById("mapOpen").setAttribute("aria-label", l === "id" ? "Buka peta" : "Open the map");
  document.querySelectorAll("[data-lang]").forEach(b => b.setAttribute("aria-pressed", b.dataset.lang === l));
  document.querySelectorAll(".sound").forEach(b => b.setAttribute("aria-label", l === "id" ? "Suara" : "Sound"));
  measure();
}
document.querySelectorAll("[data-lang]").forEach(b => b.addEventListener("click", () => setLang(b.dataset.lang)));

const reduce = matchMedia("(prefers-reduced-motion: reduce)").matches || /[?&]static/.test(location.search);

/* Each section names a stop in town. Between stops the position eases, so the camera lingers at each one. */
const sections = [...document.querySelectorAll("[data-stop]")];
let marks = [];
function measure(){
  const max = document.documentElement.scrollHeight - innerHeight;
  marks = sections.map((el, i) => {
    const r = el.getBoundingClientRect();
    const mid = innerWidth <= 860 && el.classList.contains("project") ? r.bottom - innerHeight/2 : r.top + r.height/2;
    return i === 0 ? 0 : Math.min(max, mid + scrollY - innerHeight/2);
  });
}
addEventListener("resize", measure);
document.fonts.ready.then(measure);
measure();
export function progress(){
  const y = scrollY; let i = 0;
  while(i < marks.length - 2 && y > marks[i+1]) i++;
  const f = Math.min(1, Math.max(0, (y - marks[i]) / Math.max(1, marks[i+1] - marks[i])));
  const e = f*f*(3 - 2*f);
  return i + f*.25 + e*.75;
}

/* The project text sits still like a subtitle and changes when the camera reaches the next building. */
const cards = [...document.querySelectorAll(".card")];
function subtitle(){ const at = progress(); cards.forEach((c, i) => c.classList.toggle("on", Math.round(at) === i + 2)); }
addEventListener("scroll", subtitle, {passive:true}); addEventListener("resize", subtitle);
// tabbing to a project that is out of view walks the camera to it
cards.forEach((c, i) => c.addEventListener("focusin", () => { if(!c.classList.contains("on")) lenis ? lenis.scrollTo(marks[i + 2], {duration:1}) : scrollTo(0, marks[i + 2]); }));

/* sound is off until asked for */
let sound = null;
const soundButtons = [...document.querySelectorAll(".sound")];
async function toggleSound(){
  if(!sound) sound = (await import("./sound.js")).createSound();
  sound.toggle(!sound.on); soundButtons.forEach(b => b.setAttribute("aria-pressed", sound.on));
}
soundButtons.forEach(b => b.addEventListener("click", toggleSound));

let lenis = null;
if(!reduce && window.Lenis){
  lenis = new Lenis({lerp:.09});
  const raf = t => { lenis.raf(t); requestAnimationFrame(raf); };
  requestAnimationFrame(raf);
}
document.querySelectorAll('a[href^="#"]').forEach(a => a.addEventListener("click", e => {
  const el = document.querySelector(a.getAttribute("href")); if(!el) return;
  e.preventDefault();
  const id = el.id === "work" ? "shop0" : el.dataset.stop;
  const y = marks[sections.findIndex(s => s.dataset.stop === id)];
  history.pushState(null, "", a.getAttribute("href"));
  lenis ? lenis.scrollTo(y, {duration:1.8}) : scrollTo(0, y);
}));

/* The town is built behind a closed barrier. Only then does the train run, with the town paused, so nothing
   competes with it for the graphics card. When it has passed, the barrier lifts. */
const loader = document.getElementById("loader");
async function openCrossing(){
  const frames = async n => { while(n--) await new Promise(requestAnimationFrame); };
  town?.run(true); await frames(6);
  if(!reduce){
    town?.run(false); await frames(2);
    loader.classList.add("pass");
    await new Promise(r => setTimeout(r, 2000));
    town?.run(true); await frames(3);
  }
  loader.classList.add("open");
  setTimeout(() => { document.documentElement.classList.remove("loading"); loader.remove(); lenis?.start(); }, reduce ? 0 : 1080);
}
lenis?.stop();

let town = null;
try{
  await Promise.all([document.fonts.load('80px "Dela Gothic"', "HILMY"), document.fonts.load('80px "Dela Gothic"', "学校")]);
  const { createTown } = await import("./town.js");
  town = await createTown({
    canvas: document.getElementById("world"), progress, reduce,
    urls: [...document.querySelectorAll(".project a")].map(a => a.href),
    // shop boards indoors: the same words as the page, in the language of the moment
    projects: [...document.querySelectorAll(".project")].map((p, i) => ({name:SHOPS[i], host:new URL(p.querySelector("a").href).hostname, get text(){ return p.querySelector("p").textContent; }, say:[EN["p" + i], ID["p" + i]]})),
    onSound: name => sound?.hit(name), onEnv: e => sound?.env(e), onSay: say, onJob: showJob,
    onScore: (n, total) => {
      document.getElementById("score").textContent = `${n} / ${total}`;
      const tip = document.getElementById("tip");
      if(n === 1) tip.hidden = true;
      if(n === total){ clearTimeout(tipT); tip.textContent = WIN[lang]; tip.hidden = false; }
    }
  });
  document.documentElement.classList.add("ready"); measure(); subtitle();
}catch(err){
  // No WebGL: the page still reads as a page, on a plain sky.
  console.warn("Town could not start:", err);
  document.getElementById("playOpen").parentElement.remove();
}

openCrossing();

if(town){
  const open = document.getElementById("playOpen"), close = document.getElementById("playClose");
  const root = document.documentElement, main = document.getElementById("main");
  const tip = document.getElementById("tip");
  let visit = 0;
  const start = async () => {
    tip.textContent = matchMedia("(pointer: coarse)").matches ? TOUCH[lang] : (lang === "id" ? ID : EN)["play.tip"]; tip.hidden = false; clearTimeout(tipT); tipT = setTimeout(() => tip.hidden = true, 11000);
    root.classList.add("playing"); root.style.overflow = "hidden"; main.inert = true; lenis?.stop();
    close.focus();
    // the island is built the first time: cut to dark while that happens
    const fade = document.getElementById("fade"), frames = async n => { while(n--) await new Promise(requestAnimationFrame); }, mine = ++visit;
    await frames(2); fade.classList.add("on"); await new Promise(r => setTimeout(r, 210));
    if(mine === visit && root.classList.contains("playing")){ town.play(true); await frames(4); }
    if(mine === visit) fade.classList.remove("on");
  };
  const stop = () => {
    if(!root.classList.contains("playing")) return;
    visit++; document.getElementById("fade").classList.remove("on");
    root.classList.remove("playing"); root.style.overflow = ""; main.inert = false; lenis?.start();
    town.play(false); open.focus();
  };
  open.addEventListener("click", start); close.addEventListener("click", stop);
  addEventListener("keydown", e => { if(!root.classList.contains("playing")) return;
    const site = document.getElementById("site");
    const atlas = document.getElementById("atlas"), mapOpen = document.getElementById("mapOpen"), inMap = !atlas.hidden;
    if(e.key === "Escape") inMap ? document.getElementById("atlasClose").click() : stop();
    if(e.key === "Tab"){ e.preventDefault(); const l = (inMap ? ["atlasClose", "zoomIn", "zoomOut"].map(i => document.getElementById(i)) : [close, soundButtons[1], site, document.getElementById("home"), document.getElementById("ride"), mapOpen]).filter(b => !b.hidden); l[(l.indexOf(document.activeElement) + 1) % l.length].focus(); }
    // next to a shop, Enter goes in rather than pressing Exit
    if(e.key === "Enter" && !site.hidden && !inMap && document.activeElement !== mapOpen && !e.repeat && !document.activeElement.classList.contains("sound")){ e.preventDefault(); site.click(); } });
  if(/[?&]play/.test(location.search)) start();
}
