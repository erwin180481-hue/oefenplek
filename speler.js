// Eén speler voor de hele app: muziek loopt door als je naar een ander scherm gaat.
import { lees, schrijf } from "./opslag.js";
import { dagSleutel } from "./logica.js";

const audio = new Audio();
audio.preload = "auto";
audio.preservesPitch = audio.webkitPreservesPitch = true; // langzamer, maar op dezelfde toonhoogte
const luister = new Set();
export const bijWijziging = f => { luister.add(f); return () => luister.delete(f); };
const roep = wat => luister.forEach(f => f(wat));

export const staat = { nummer: null, band: null, laden: false, klaar: false, lus: null, tempo: 1, pieken: null, wil: false };
let url = null;
export const speelt = () => !stil && !audio.paused && !audio.ended;
export const positie = () => audio.currentTime || 0;
export const duur = () => isFinite(audio.duration) ? audio.duration : 0;

// iPhone staat geluid alleen toe na een tik. Tikt iemand op play terwijl de band nog laadt,
// dan speelt deze stilte van een tiende seconde, zodat de band daarna vanzelf mag starten.
let stil = false, vrij = false;
function maakVrij() {
  if (vrij || staat.klaar) return;
  vrij = stil = true;
  const n = 800, b = new DataView(new ArrayBuffer(44 + n)), w = (o, s) => [...s].forEach((c, i) => b.setUint8(o + i, c.charCodeAt(0)));
  w(0, "RIFF"); b.setUint32(4, 36 + n, true); w(8, "WAVEfmt "); b.setUint32(16, 16, true); b.setUint16(20, 1, true); b.setUint16(22, 1, true);
  b.setUint32(24, 8000, true); b.setUint32(28, 8000, true); b.setUint16(32, 1, true); b.setUint16(34, 8, true); w(36, "data"); b.setUint32(40, n, true);
  for (let i = 0; i < n; i++) b.setUint8(44 + i, 128);
  audio.src = URL.createObjectURL(new Blob([b.buffer], { type: "audio/wav" }));
  audio.play().catch(() => { vrij = false; });
}

export function maakLeeg(nummer, bewaarPlek) {
  schrijfOefentijd();
  staat.plek = bewaarPlek ? { t: positie(), d: duur() } : null;
  if (!bewaarPlek) { staat.wil = false; staat.lus = null; } else staat.wil = staat.wil || speelt();
  audio.pause();
  Object.assign(staat, { nummer, band: null, klaar: false, laden: true, pieken: null });
  roep("staat");
}
export function zet(band, buf) {
  stil = false;
  if (url) URL.revokeObjectURL(url);
  url = URL.createObjectURL(new Blob([buf], { type: band.mime || "audio/mpeg" }));
  Object.assign(staat, { band, laden: false });
  audio.src = url;
  audio.load();
  roep("staat");
}
export function stop() {
  schrijfOefentijd();
  audio.pause(); audio.removeAttribute("src"); audio.load();
  Object.assign(staat, { nummer: null, band: null, klaar: false, laden: false, lus: null, pieken: null, wil: false });
  roep("staat");
}
export function mislukt() { staat.laden = false; staat.klaar = false; staat.wil = false; roep("staat"); }

audio.addEventListener("loadedmetadata", () => {
  if (stil) return;
  audio.playbackRate = audio.defaultPlaybackRate = staat.tempo;
  // Andere band van hetzelfde nummer: ga door op dezelfde plek, als de banden even lang zijn.
  if (staat.plek && Math.abs(staat.plek.d - duur()) < 4) audio.currentTime = staat.plek.t;
  else staat.lus = null;
  staat.plek = null;
  staat.klaar = true;
  roep("staat");
  if (staat.wil) speel();
});
audio.addEventListener("error", () => { if (audio.getAttribute("src")) mislukt(); });

export function speel() {
  staat.wil = true;
  if (!staat.klaar) { maakVrij(); return roep("staat"); }
  audio.play().catch(() => { staat.wil = false; roep("staat"); });
}
export function pauze() { staat.wil = false; audio.pause(); roep("staat"); }
export const wissel = () => (speelt() || (staat.wil && !staat.klaar)) ? pauze() : speel();
export function naar(t) {
  if (!staat.klaar) return;
  audio.currentTime = Math.max(0, Math.min(t, duur() - 0.05));
  roep("tijd");
}
export const spring = d => naar(positie() + d);
export function zetTempo(x) { staat.tempo = x; audio.playbackRate = audio.defaultPlaybackRate = x; roep("staat"); }
export function zetLus(a, b) {
  staat.lus = a == null ? null : { a, b };
  if (staat.lus && b != null && (positie() < a || positie() > b)) naar(a);
  roep("staat");
}

// Klok: herhalen en oefentijd bijhouden
let vorige = 0, spaar = 0, klok = null;
function tik() {
  const nu = performance.now(), l = staat.lus;
  spaar += Math.min(3, (nu - vorige) / 1000);
  vorige = nu;
  if (l && l.b != null && positie() >= l.b) audio.currentTime = l.a;
  if (spaar >= 10) schrijfOefentijd();
  roep("tijd");
}
function schrijfOefentijd() {
  if (spaar < 1 || !staat.nummer) return;
  const log = lees("log", {}), dag = dagSleutel();
  (log[dag] ||= {})[staat.nummer] = Math.round((log[dag][staat.nummer] || 0) + spaar);
  spaar = 0;
  schrijf("log", log);
  roep("log");
}
let wakker = null;
async function houdWakker(aan) {
  try {
    if (aan && document.visibilityState === "visible" && !wakker) { wakker = await navigator.wakeLock?.request("screen"); wakker?.addEventListener("release", () => { wakker = null; }); if (!speelt()) houdWakker(false); }
    else if (!aan && wakker) { await wakker.release(); wakker = null; }
  } catch { wakker = null; }
}
document.addEventListener("visibilitychange", () => { if (speelt()) houdWakker(true); });
audio.addEventListener("playing", () => { if (stil) return; vorige = performance.now(); clearInterval(klok); klok = setInterval(tik, 60); houdWakker(true); media(); roep("staat"); });
audio.addEventListener("pause", () => { clearInterval(klok); schrijfOefentijd(); houdWakker(false); roep("staat"); });
audio.addEventListener("ended", () => {
  if (stil) return;
  const l = staat.lus;
  if (l && l.b != null) { naar(l.a); speel(); } else { staat.wil = false; roep("staat"); }
});
audio.addEventListener("timeupdate", () => { const l = staat.lus; if (l && l.b != null && speelt() && positie() >= l.b) audio.currentTime = l.a; });
audio.addEventListener("seeked", () => roep("tijd"));

function media() {
  const m = navigator.mediaSession;
  if (!m) return;
  m.metadata = new MediaMetadata({ title: staat.nummer, artist: "Musical Intermezzo", album: "De Oefenplek", artwork: [{ src: "img/icoon-512.png", sizes: "512x512", type: "image/png" }] });
  const zetActie = (n, f) => { try { m.setActionHandler(n, f); } catch {} };
  zetActie("play", speel); zetActie("pause", pauze);
  zetActie("seekbackward", () => spring(-10)); zetActie("seekforward", () => spring(10));
  zetActie("seekto", d => naar(d.seekTime));
}

// Geluidsgolf op lage kwaliteit uitrekenen, zodat het op een telefoon licht blijft.
export async function maakPieken(buf, key, n = 600) {
  const al = lees("golf:" + key);
  if (al?.length === n) return al;
  if (buf.byteLength > 25e6) return null;
  const Ctx = window.OfflineAudioContext || window.webkitOfflineAudioContext;
  const a = await new Ctx(1, 1, 8000).decodeAudioData(buf.slice(0));
  const d = a.getChannelData(0), stap = Math.floor(d.length / n), uit = [];
  for (let i = 0; i < n; i++) { let s = 0; for (let j = i * stap; j < (i + 1) * stap; j += 4) s += d[j] * d[j]; uit.push(Math.sqrt(s / (stap / 4))); }
  const max = Math.max(...uit) || 1, p = uit.map(x => Math.round(x / max * 100) / 100);
  schrijf("golf:" + key, p);
  return p;
}
