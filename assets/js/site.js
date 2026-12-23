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
  "play.exit":"Keluar","play.home":"Balik ke kota","play.jump":"Lompat","play.tip":"Panah atau WASD buat jalan, spasi buat lompat, geser mouse buat lihat sekitar. Bebas ke mana aja, cari 20 taiyaki."
};
const WIN = {en:"All 20 found. The cat is very full.", id:"Ketemu semua. Kucingnya kenyang banget."};
const TOUCH = {en:"Drag anywhere to walk. Go anywhere, find 20 taiyaki.", id:"Geser layar buat jalan. Bebas ke mana aja, cari 20 taiyaki."};
const EN = {};
document.querySelectorAll("[data-i18n]").forEach(el => EN[el.dataset.i18n] = el.innerHTML);
let lang = "en";
function setLang(l){
  lang = l; document.documentElement.lang = l;
  const d = l === "id" ? ID : EN;
  document.querySelectorAll("[data-i18n]").forEach(el => { if(d[el.dataset.i18n] != null) el.innerHTML = d[el.dataset.i18n]; });
  document.getElementById("playOpen").setAttribute("aria-label", d["nav.play"]);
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
    onSound: name => sound?.hit(name), onEnv: e => sound?.env(e),
    onScore: (n, total) => {
      document.getElementById("score").textContent = `${n} / ${total}`;
      const tip = document.getElementById("tip");
      if(n === 1) tip.hidden = true;
      if(n === total){ tip.textContent = WIN[lang]; tip.hidden = false; }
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
  const start = () => {
    tip.textContent = matchMedia("(pointer: coarse)").matches ? TOUCH[lang] : (lang === "id" ? ID : EN)["play.tip"]; tip.hidden = false;
    root.classList.add("playing"); root.style.overflow = "hidden"; main.inert = true; lenis?.stop();
    town.play(true); close.focus();
  };
  const stop = () => {
    if(!root.classList.contains("playing")) return;
    root.classList.remove("playing"); root.style.overflow = ""; main.inert = false; lenis?.start();
    town.play(false); open.focus();
  };
  open.addEventListener("click", start); close.addEventListener("click", stop);
  addEventListener("keydown", e => { if(!root.classList.contains("playing")) return;
    const site = document.getElementById("site");
    if(e.key === "Escape") stop();
    if(e.key === "Tab"){ e.preventDefault(); const l = [close, soundButtons[1], site, document.getElementById("home")].filter(b => !b.hidden); l[(l.indexOf(document.activeElement) + 1) % l.length].focus(); }
    // next to a shop, Enter goes in rather than pressing Exit
    if(e.key === "Enter" && !site.hidden && !e.repeat && !document.activeElement.classList.contains("sound")){ e.preventDefault(); site.click(); } });
  if(/[?&]play/.test(location.search)) start();
}
