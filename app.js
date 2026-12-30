import * as L from "./logica.js";
import * as O from "./opslag.js";
import * as A from "./api.js";
import * as S from "./speler.js";
import { toonBlad } from "./blad.js";

// ---------- hulpjes ----------
const $ = id => document.getElementById(id);
function h(tag, eig, ...kind) {
  const e = document.createElement(tag);
  for (const [k, v] of Object.entries(eig || {})) {
    if (v == null || v === false) continue;
    if (k.startsWith("on")) e.addEventListener(k.slice(2), v);
    else if (k === "class") e.className = v;
    else if (k === "html") e.innerHTML = v; // alleen voor eigen iconen
    else if (k === "style") e.style.cssText = v;
    else e.setAttribute(k, v === true ? "" : v);
  }
  e.append(...kind.flat(9).filter(x => x != null && x !== false && x !== ""));
  return e;
}
const lijn = p => `<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true">${p}</svg>`;
const vol = p => `<svg viewBox="0 0 24 24" fill="currentColor" aria-hidden="true">${p}</svg>`;
const IC = {
  play: vol('<path d="M7 4l14 8-14 8z"/>'), pauze: vol('<path d="M6 4h4v16H6zM14 4h4v16h-4z"/>'),
  huis: lijn('<path d="M4 11l8-7 8 7v9h-5v-6H9v6H4z"/>'), noot: lijn('<path d="M9 18V5l11-2v13"/><circle cx="6.5" cy="18" r="2.5"/><circle cx="17.5" cy="16" r="2.5"/>'),
  agenda: lijn('<rect x="4" y="5" width="16" height="16" rx="2"/><path d="M4 10h16M8 3v4M16 3v4"/>'), mij: lijn('<circle cx="12" cy="8" r="4"/><path d="M4 21c1-5 4-7 8-7s7 2 8 7"/>'),
  terug: lijn('<path d="M15 5l-7 7 7 7"/>'), neer: lijn('<path d="M12 4v11M7 11l5 5 5-5M5 20h14"/>'), vink: lijn('<path d="M5 13l4 4L19 7"/>'),
  lus: lijn('<path d="M17 2l3 3-3 3M4 11V9a4 4 0 014-4h12M7 22l-3-3 3-3M20 13v2a4 4 0 01-4 4H4"/>'), kruis: lijn('<path d="M6 6l12 12M18 6L6 18"/>'),
  zoom: lijn('<circle cx="11" cy="11" r="6"/><path d="M20 20l-4.5-4.5M11 8.5v5M8.5 11h5"/>'), groot: lijn('<path d="M4 9V4h5M20 9V4h-5M4 15v5h5M20 15v5h-5"/>'),
  mic: '<svg viewBox="0 0 22 36" fill="none" stroke="currentColor" stroke-width="2" aria-hidden="true"><rect x="3" y="1" width="16" height="20" rx="8"/><path d="M5 8h12M5 12h12M5 16h12" stroke-width="1.2"/><path d="M11 21v13M7 34h8"/></svg>'
};
const ico = n => h("span", { class: "ico", html: IC[n] });
const datum = (iso, o) => L.isDatum(iso) ? L.alsDatum(iso).toLocaleDateString("nl-NL", o) : iso;

let meldKlok;
function meld(tekst, knop, doe) {
  const m = $("melding");
  clearTimeout(meldKlok);
  m.replaceChildren(h("div", { class: "toast" }, h("span", null, tekst), knop && h("button", { type: "button", onclick: () => { m.replaceChildren(); doe(); } }, knop)));
  if (!doe) meldKlok = setTimeout(() => m.replaceChildren(), 4500);
}
function laag(titel, ...inhoud) {
  const terug = document.activeElement;
  const dicht = () => { d.remove(); document.removeEventListener("keydown", toets); terug?.focus?.(); };
  const toets = e => {
    if (e.key === "Escape") { e.stopPropagation(); dicht(); }
    if (e.key === "Tab") {
      const f = [...d.querySelectorAll("button")], i = f.indexOf(document.activeElement);
      if (e.shiftKey ? i <= 0 : i === f.length - 1) { e.preventDefault(); f[e.shiftKey ? f.length - 1 : 0].focus(); }
    }
  };
  const d = h("div", { class: "laag", onclick: e => { if (e.target === d) dicht(); } },
    h("div", { class: "vel", role: "dialog", "aria-modal": "true", "aria-label": titel },
      h("header", null, h("h2", null, titel), h("button", { type: "button", class: "rond", "aria-label": "Sluiten", onclick: dicht }, ico("kruis"))), inhoud));
  $("lagen").append(d);
  document.addEventListener("keydown", toets);
  d.querySelector("button").focus();
  return dicht;
}

// ---------- gegevens ----------
let D = A.bewaardeData(), stem = O.lees("stem"), opgehaald = 0, geenNet = false, blok = O.lees("blok", ""), zoekterm = "";
let vast = new Set(), bannerUrl = "img/groep.jpg";
const bezigKlaar = new Map();
const STATUS = ["Nieuw", "Bezig", "Zit erin"];
const statusVan = n => O.lees("status", {})[n] || 0;
function zetStatus(n, s) { const a = O.lees("status", {}); a[n] = s; O.schrijf("status", a); }
const setVoor = s => [...new Set([L.kiesBand(s.bestanden, stem), L.kiesOrkest(s.bestanden), L.kiesPdf(s.bestanden)].filter(Boolean))];
const isKlaar = n => { const s = A.bewaardNummer(n); const f = s?.gevonden ? setVoor(s) : []; return f.length > 0 && f.every(x => vast.has(L.sleutel(x))); };
async function leesVast() { vast = new Set((await O.overzicht()).filter(x => x.vast).map(x => x.key)); }

let bezigVers;
function ververs() {
  return bezigVers ||= (async () => {
    try {
      D = await A.haalData(); opgehaald = Date.now(); geenNet = false;
      if (D.banner) A.haalBestand({ id: D.banner }).then(b => { bannerUrl = URL.createObjectURL(new Blob([b])); if (route().naam === "vandaag") teken(); }).catch(() => {});
      return true;
    } catch (e) {
      if (e instanceof A.CodeFout) { A.zetCode(""); D = null; O.schrijf("data", null); if (S.staat.nummer) S.stop(); toonCode(e.message === "fout"); return false; }
      geenNet = true;
      return null;
    } finally { bezigVers = null; }
  })();
}
async function verversEnTeken() { if (await ververs() !== false && D && !kamer) teken(); }

async function zetKlaar(nummers) {
  let mis = 0, leeg = 0;
  navigator.storage?.persist?.().catch(() => {});
  for (const n of nummers) {
    if (bezigKlaar.has(n) || isKlaar(n)) continue;
    bezigKlaar.set(n, 0); klaarBeeld(n);
    try {
      const s = await A.haalNummer(n), f = s.gevonden ? setVoor(s) : [];
      if (!f.length) leeg++;
      for (let i = 0; i < f.length; i++) await A.haalBestand(f[i], { vast: true, meld: x => { bezigKlaar.set(n, (i + x) / f.length); klaarBeeld(n); } });
    } catch (e) {
      mis++;
      if (e.message === "VOL") { bezigKlaar.delete(n); meld("Je toestel heeft te weinig ruimte. Ruim iets op bij Mij."); break; }
    }
    bezigKlaar.delete(n);
    await leesVast(); klaarBeeld(n);
  }
  if (mis) meld("Niet alles is gelukt. Controleer je internet en probeer het opnieuw.");
  else if (leeg) meld("Van " + (leeg === 1 ? "één nummer" : leeg + " nummers") + " staat nog geen muziek in de Drive.");
  else meld("Klaargezet. Je kunt nu ook zonder internet oefenen.");
  if (!kamer) teken();
}
function klaarBeeld(n) {
  document.querySelectorAll("[data-klaar]").forEach(e => { if (e.dataset.klaar === n) vulKlaar(e, n); });
}
function vulKlaar(e, n) {
  const p = bezigKlaar.get(n), k = isKlaar(n);
  e.className = "klaar" + (k ? " ja" : "") + (p != null ? " bezig" : "");
  e.style.setProperty("--p", Math.round((p || 0) * 100) + "%");
  e.setAttribute("aria-label", k ? n + " staat klaar zonder internet" : p != null ? n + " wordt klaargezet" : n + " klaarzetten voor zonder internet");
  e.disabled = k || p != null;
  e.innerHTML = p != null ? "" : IC[k ? "vink" : "neer"];
}
const klaarKnop = n => { const b = h("button", { type: "button", "data-klaar": n, onclick: e => { e.stopPropagation(); zetKlaar([n]); } }); vulKlaar(b, n); return b; };

// ---------- navigatie ----------
function route() {
  const [naam, ...rest] = location.hash.replace(/^#\/?/, "").split("/");
  let nummer = "";
  try { nummer = decodeURIComponent(rest.join("/")); } catch {}
  return { naam: ["vandaag", "repertoire", "agenda", "mij", "nummer"].includes(naam) ? naam : "vandaag", nummer };
}
const ga = p => { location.hash = "#/" + p; };
const open = n => { vanuitApp = true; ga("nummer/" + encodeURIComponent(n)); };
let vanuitApp = false, laatste = "vandaag";
const rol = {};
addEventListener("hashchange", () => { $("lagen").replaceChildren(); toon(); });
function toon() {
  if (!A.heeftCode() || !D) return;
  const r = route();
  if (r.naam === "nummer" && r.nummer) return openKamer(r.nummer);
  if (kamer) sluitKamer();
  else rol[laatste] = $("scherm").dataset.r === laatste ? scrollY : rol[laatste];
  laatste = r.naam;
  teken();
  scrollTo(0, rol[r.naam] || 0);
}
function teken() {
  const r = route().naam === "nummer" ? laatste : route().naam, y = scrollY, zelfde = $("scherm").dataset.r === r;
  $("scherm").dataset.r = r;
  $("scherm").replaceChildren(...{ vandaag: vandaag, repertoire: repertoire, agenda: agenda, mij: mij }[r]().filter(Boolean));
  tekenOnder(r);
  if (zelfde) scrollTo(0, y);
}
function tekenOnder(r = laatste) {
  if (!D) return $("onder").replaceChildren();
  const s = S.staat;
  $("onder").replaceChildren(
    s.nummer && !kamer ? h("div", { class: "mini" },
      h("i", { class: "vul", id: "minivul" }),
      h("button", { type: "button", class: "minititel", onclick: () => open(s.nummer) }, h("b", null, s.nummer), h("small", null, s.laden ? "Band laden" : "Terug naar het nummer")),
      h("button", { type: "button", class: "rond rood", "aria-label": S.speelt() ? "Pauze" : "Afspelen", onclick: S.wissel }, ico(S.speelt() ? "pauze" : "play")),
      h("button", { type: "button", class: "rond", "aria-label": "Speler sluiten", onclick: S.stop }, ico("kruis"))) : "",
    h("nav", { "aria-label": "Hoofdmenu" }, [["vandaag", "Vandaag", "huis"], ["repertoire", "Repertoire", "noot"], ["agenda", "Agenda", "agenda"], ["mij", "Mij", "mij"]].map(([k, t, i]) =>
      h("a", { href: "#/" + k, "aria-current": k === r && "page", onclick: () => { if (k === r) scrollTo({ top: 0, behavior: "smooth" }); } }, ico(i), t))));
}

// ---------- schermen ----------
function lampjes() {
  const log = O.lees("log", {}), dagen = L.weekDagen(), nu = L.dagSleutel(), som = dagen.reduce((a, d) => a + L.dagTotaal(log, d), 0);
  const aan = dagen.filter(d => L.dagTotaal(log, d) >= 60).length;
  return h("section", { class: "lampjes", "aria-label": aan + " van de 7 dagen geoefend, " + L.minuten(som) + " deze week" },
    h("div", { class: "rij", "aria-hidden": "true" }, dagen.map((d, i) => h("span", { class: (L.dagTotaal(log, d) >= 60 ? "aan" : "") + (d === nu ? " nu" : "") }, h("i"), ["ma", "di", "wo", "do", "vr", "za", "zo"][i]))),
    h("p", null, som ? L.minuten(som) + " geoefend deze week" : "Oefen een minuut en je eerste lampje gaat aan"));
}
function kaart(n, opdracht) {
  const s = statusVan(n);
  return h("li", { class: "kaart" + (opdracht != null ? " huis" : "") },
    h("button", { type: "button", class: "open", onclick: () => open(n) },
      h("span", { class: "speel" }, ico("play")),
      h("span", { class: "tekst" }, h("b", null, n), opdracht && h("span", null, opdracht), s ? h("small", { class: "st st" + s }, STATUS[s]) : "")),
    klaarKnop(n));
}
const kop = (t, sub) => h("div", { class: "kop" }, h("h2", null, t), sub && h("p", null, sub));
const netBalk = () => geenNet && h("p", { class: "net" }, "Geen verbinding. Je ziet de laatst bewaarde versie.");
const titelbalk = (t, ...x) => h("header", { class: "titel" }, h("h1", null, t), x);

function vandaag() {
  const v = L.volgendOptreden(D.producties), week = D.week || [], nieuws = D.nieuws || [];
  const nogNiet = week.filter(w => !isKlaar(w.nummer));
  return [
    h("header", { class: "doek", style: `--foto:url("${bannerUrl}")` }, h("div", { class: "logo" }, h("span", { html: IC.mic, class: "mic" }), h("h1", null, "Musical Intermezzo")), h("p", null, "De oefenplek")),
    h("main", null, lampjes(), netBalk(),
      h("section", null, kop("Huiswerk", D.repetitie && "Voor " + D.repetitie),
        week.length ? h("ol", { class: "lijst" }, week.map(w => kaart(w.nummer, w.opdracht || ""))) : h("p", { class: "leeg" }, "Er staat nu geen huiswerk klaar. Kies een nummer uit het repertoire."),
        nogNiet.length ? h("button", { type: "button", class: "knop zacht", onclick: () => zetKlaar(nogNiet.map(w => w.nummer)) }, ico("neer"), "Huiswerk offline klaarzetten") : "",
        D.extra && h("p", { class: "noot" }, D.extra)),
      installeerTip(),
      v && h("section", null, kop("Volgende optreden"),
        h("button", { type: "button", class: "ticket", onclick: () => { blok = v.naam; O.schrijf("blok", blok); ga("repertoire"); } },
          h("span", { class: "tel" }, h("b", null, String(L.dagenTot(v.datum))), L.dagenTot(v.datum) === 1 ? "dag" : "dagen"),
          h("span", { class: "tekst" }, h("b", null, v.naam), h("span", null, datum(v.datum, { weekday: "long", day: "numeric", month: "long" })), v.waar && h("span", null, v.waar), h("small", null, "Bekijk de " + v.nummers.length + " nummers")))),
      nieuws.length ? h("section", null, kop("Nieuws"), nieuws.map(n => {
        const regel = n.tekst.replace(/^[•\s]+/, "").split("\n")[0], kort = regel.length > 74 ? regel.slice(0, 72).replace(/\s\S*$/, "") + "…" : regel;
        return h("details", { class: "nieuws" }, h("summary", null, h("time", null, datum(n.datum, { day: "numeric", month: "long" })), h("span", null, kort)), h("p", null, n.tekst));
      })) : "")
  ];
}
function repertoire() {
  const prods = (D.producties || []).filter(p => p.vast || !L.isDatum(p.datum) || L.dagenTot(p.datum) >= 0);
  if (blok !== "*" && !prods.some(p => p.naam === blok)) blok = "*";
  const lijstVak = h("div");
  const vul = () => {
    const p = prods.find(x => x.naam === blok), bron = zoekterm ? D.nummers : p ? p.nummers : D.nummers, uit = zoekterm ? L.zoek(D.nummers, zoekterm) : bron;
    lijstVak.replaceChildren(
      !zoekterm && p ? h("div", { class: "blokinfo" }, h("h2", null, p.naam), h("p", null, [L.isDatum(p.datum) && datum(p.datum, { weekday: "long", day: "numeric", month: "long", year: "numeric" }), p.waar, p.info].filter(Boolean).join(" · "))) : "",
      uit.length ? h("ol", { class: "lijst" }, uit.map(n => kaart(n))) : h("p", { class: "leeg" }, zoekterm ? "Geen nummer gevonden met “" + zoekterm + "”." : "De nummers voor dit blok volgen nog."));
  };
  const chips = h("div", { class: "chips", role: "group", "aria-label": "Kies een blok" }, [["*", "Alles"], ...prods.map(p => [p.naam, p.naam.replace(/^Productie (\d{4}): /, "$1 ")])].map(([k, t]) =>
    h("button", { type: "button", class: "chip", "aria-pressed": String(k === blok), onclick: () => { blok = k; zoekterm = ""; O.schrijf("blok", k); const x = chips.scrollLeft; teken(); document.querySelector(".chips").scrollLeft = x; } }, t)));
  vul();
  requestAnimationFrame(() => { const a = chips.querySelector('[aria-pressed="true"]'); if (a && !chips.scrollLeft) chips.scrollLeft = a.offsetLeft - 16; });
  return [titelbalk("Repertoire", h("input", { type: "search", placeholder: "Zoek een nummer", "aria-label": "Zoek een nummer", value: zoekterm, enterkeyhint: "search", oninput: e => { zoekterm = e.target.value.trim(); vul(); } })), h("main", null, netBalk(), chips, lijstVak)];
}
function agenda() {
  const rijen = L.komend(D.agenda);
  return [titelbalk("Agenda"), h("main", null, netBalk(), D.vasteRepetitie && h("p", { class: "noot" }, D.vasteRepetitie),
    rijen.length ? h("ul", { class: "agenda" }, rijen.map(a => {
      const echt = L.isDatum(a.datum);
      return h("li", { class: a.optreden ? "opt" : /g[eé]{2}n repetitie/i.test(a.wat) ? "vrij" : "" },
        h("div", { class: "dag" }, echt ? [h("b", null, String(L.alsDatum(a.datum).getDate())), datum(a.datum, { month: "short" }).replace(".", "")] : a.datum),
        h("div", { class: "tekst" }, h("b", null, a.wat), h("span", null, [echt && datum(a.datum, { weekday: "long" }), a.tijd, a.waar, echt && L.dagenTot(a.datum) <= 14 && L.overDagen(a.datum)].filter(Boolean).join(" · "))));
    })) : h("p", { class: "leeg" }, "Er staan geen data in de agenda."))];
}
function mij() {
  const log = O.lees("log", {}), namen = [...new Set(Object.values(log).flatMap(Object.keys))].map(n => [n, L.nummerTotaal(log, n)]).sort((a, b) => b[1] - a[1]).slice(0, 8);
  const opslag = h("p", null, "Even kijken hoeveel er staat");
  O.overzicht().then(a => { const mb = a.reduce((x, y) => x + y.grootte, 0) / 1e6; opslag.textContent = a.length ? Math.round(mb) + " MB muziek en bladmuziek op dit toestel." : "Er staat nog geen muziek op dit toestel."; });
  return [titelbalk("Mij"), h("main", null, lampjes(),
    h("section", null, kop("Mijn stem"), stemKeuze(s => { zetStem(s); teken(); })),
    namen.length ? h("section", null, kop("Meest geoefend"), h("ul", { class: "stand" }, namen.map(([n, s]) => h("li", null, h("button", { type: "button", onclick: () => open(n) }, h("span", null, n), h("i", { style: "--b:" + Math.max(4, s / namen[0][1] * 100) + "%" }), h("small", null, L.minuten(s))))))) : "",
    h("section", null, kop("Opslag"), opslag, h("button", { type: "button", class: "knop zacht", onclick: () => vraagZeker("Muziek van dit toestel halen?", "Je kunt alles later opnieuw downloaden. Je voortgang blijft bewaard.", "Haal weg", async () => { await O.wisMuziek(); await leesVast(); teken(); meld("De muziek is van dit toestel gehaald."); }) }, "Muziek van dit toestel halen")),
    installeerd() ? "" : h("section", null, kop("Als app op je telefoon"), installeerUitleg()),
    h("section", { class: "voet" }, D.bijgewerkt && h("p", null, "Bijgewerkt: " + D.bijgewerkt), h("p", null, "Je oefentijd en voortgang staan alleen op dit toestel. Niemand anders ziet ze."), h("p", null, "Gemaakt door Erwin voor de leden van Musical Intermezzo. Klopt er iets niet? Laat het Erwin weten."),
      h("button", { type: "button", class: "link", onclick: () => vraagZeker("Uitloggen op dit toestel?", "Je hebt daarna de toegangscode weer nodig. Ook de muziek en je voortgang op dit toestel gaan weg.", "Log uit", async () => { S.stop(); await O.wisMuziek().catch(() => {}); O.wisInstellingen(); location.hash = ""; location.reload(); }) }, "Uitloggen")))];
}
function vraagZeker(t, uitleg, ja, doe) {
  const dicht = laag(t, h("p", null, uitleg), h("div", { class: "knoppen" }, h("button", { type: "button", class: "knop", onclick: () => { dicht(); doe(); } }, ja), h("button", { type: "button", class: "knop zacht", onclick: () => dicht() }, "Annuleer")));
}
function zetStem(s) { stem = s; O.schrijf("stem", s); }
const stemKeuze = kies => h("div", { class: "stemmen", role: "group", "aria-label": "Mijn stem" }, L.STEMMEN.map(s => h("button", { type: "button", class: "chip", "aria-pressed": String(s === stem), onclick: () => kies(s) }, s)));

// ---------- installeren ----------
let vraagInstall = null;
addEventListener("beforeinstallprompt", e => { e.preventDefault(); vraagInstall = e; if (D && !kamer) teken(); });
const installeerd = () => matchMedia("(display-mode: standalone)").matches || navigator.standalone === true;
const isApple = /iPhone|iPad|iPod/.test(navigator.userAgent) || (navigator.platform === "MacIntel" && navigator.maxTouchPoints > 1);
function installeerUitleg() {
  if (vraagInstall) return h("button", { type: "button", class: "knop", onclick: async () => { await vraagInstall.prompt(); vraagInstall = null; teken(); } }, "Installeer de app");
  return h("ol", { class: "stappen" }, (isApple ? ["Open deze pagina in Safari.", "Tik op Deel (het vierkantje met de pijl omhoog).", "Kies Zet op beginscherm en tik op Voeg toe."] : ["Open deze pagina in Chrome.", "Tik op de drie puntjes.", "Kies Toevoegen aan startscherm."]).map(x => h("li", null, x)));
}
function installeerTip() {
  if (installeerd() || O.lees("tipweg") || !(isApple || /Android/.test(navigator.userAgent))) return "";
  return h("section", { class: "tip" }, h("div", null, h("b", null, "Zet de Oefenplek op je beginscherm"), h("p", null, "Dan opent hij als app, ook zonder internet.")),
    h("button", { type: "button", class: "knop klein", onclick: () => laag("Als app op je telefoon", installeerUitleg()) }, "Zo doe je dat"),
    h("button", { type: "button", class: "rond", "aria-label": "Tip verbergen", onclick: () => { O.schrijf("tipweg", 1); teken(); } }, ico("kruis")));
}

// ---------- oefenruimte ----------
let kamer = null;
function openKamer(n) {
  if (kamer?.n === n) return;
  if (kamer) sluitKamer(); else rol[laatste] = scrollY;
  const k = kamer = { n, blad: null, song: null, opruimen: [] };
  const oud = S.staat.nummer === n;
  if (!oud) S.maakLeeg(n);
  k.st = h("button", { type: "button", onclick: () => { zetStatus(n, (statusVan(n) + 1) % 3); tekenStatus(); } });
  const tekenStatus = () => { const s = statusVan(n); k.st.className = "status st" + s; k.st.textContent = STATUS[s]; k.st.setAttribute("aria-label", "Hoe ver ben je: " + STATUS[s] + ". Tik om te wijzigen."); };
  tekenStatus();
  k.banden = h("div", { class: "banden", role: "group", "aria-label": "Kies een band" });
  k.vak = h("div", { class: "bladvak", tabindex: "0", "aria-label": "Bladmuziek" }, h("p", { class: "wacht" }, "Bladmuziek zoeken"));
  k.pag = h("button", { type: "button", class: "pil", hidden: true, onclick: () => bladKeuze(k) });
  k.zoom = h("button", { type: "button", class: "rond", "aria-label": "Bladmuziek groter", hidden: true, onclick: () => k.blad?.zoom() }, ico("zoom"));
  const focus = h("button", { type: "button", class: "rond", "aria-label": "Alleen bladmuziek tonen", "aria-pressed": "false", onclick: () => { const a = $("kamer").classList.toggle("focus"); focus.setAttribute("aria-pressed", String(a)); } }, ico("groot"));
  k.naam = h("p", { class: "bandnaam", role: "status" });
  k.golf = h("canvas", { class: "golf", tabindex: "0", role: "slider", "aria-label": "Positie in de band", "aria-valuemin": "0" });
  k.t1 = h("span", null, "0:00"); k.t2 = h("span", null, "0:00");
  k.stukjes = h("div", { class: "stukjes" });
  k.pp = h("button", { type: "button", class: "pp", onclick: S.wissel });
  k.tempo = h("button", { type: "button", class: "actie", onclick: () => tempoKeuze() });
  k.lus = h("button", { type: "button", class: "actie", onclick: lusTik });
  $("kamer").replaceChildren(
    h("header", { class: "khoofd" }, h("button", { type: "button", class: "rond", "aria-label": "Terug", onclick: () => vanuitApp ? history.back() : ga(laatste) }, ico("terug")), h("h1", null, n), k.st, klaarKnop(n)),
    k.banden, h("div", { class: "bladwrap" }, k.vak, h("div", { class: "bladknop" }, k.pag, k.zoom, focus)),
    h("div", { class: "speler" }, k.naam, k.stukjes, k.golf, h("div", { class: "tijden" }, k.t1, k.t2),
      h("div", { class: "bediening" }, k.tempo, h("button", { type: "button", class: "actie sprong", "aria-label": "10 seconden terug", onclick: () => S.spring(-10) }, "−10"), k.pp, h("button", { type: "button", class: "actie sprong", "aria-label": "10 seconden vooruit", onclick: () => S.spring(10) }, "+10"), k.lus)));
  $("kamer").className = ""; $("kamer").hidden = false;
  document.body.classList.add("inkamer");
  tekenOnder();
  golfBediening(k);
  k.opruimen.push(S.bijWijziging(w => { if (w === "staat") tekenSpeler(); if (w === "tijd") tekenTijd(); }));
  const ro = new ResizeObserver(() => tekenTijd()); ro.observe(k.golf); k.opruimen.push(() => ro.disconnect());
  tekenSpeler();
  laadNummer(k, oud);
}
function sluitKamer() {
  kamer.opruimen.forEach(f => f()); kamer.blad?.sluit(); kamer = null;
  if (!S.speelt() && !S.staat.wil) S.stop();
  $("kamer").hidden = true; $("kamer").replaceChildren(); document.body.classList.remove("inkamer");
}
async function laadNummer(k, oud) {
  const al = A.bewaardNummer(k.n);
  if (al?.gevonden) vulNummer(k, al, oud);
  try {
    const s = await A.haalNummer(k.n);
    if (kamer !== k) return;
    if (!al?.gevonden || JSON.stringify(s) !== JSON.stringify(al)) vulNummer(k, s, oud || !!al?.gevonden);
  } catch (e) {
    if (kamer !== k) return;
    if (e instanceof A.CodeFout) return verversEnTeken();
    if (!al?.gevonden) { fout(k.vak, navigator.onLine === false ? "Je hebt geen internet en dit nummer staat nog niet klaar op je toestel." : "Dit nummer kon niet laden.", () => { k.vak.replaceChildren(h("p", { class: "wacht" }, "Opnieuw proberen")); laadNummer(k); }); S.mislukt(); k.naam.textContent = "Geen band geladen"; }
  }
}
function fout(vak, tekst, weer, url) {
  vak.replaceChildren(h("div", { class: "wacht" }, h("p", null, tekst), weer && h("button", { type: "button", class: "knop", onclick: weer }, "Probeer opnieuw"), url && h("p", null, h("a", { href: url, target: "_blank", rel: "noopener" }, "Open in Google Drive"))));
}
function vulNummer(k, s, houdBand) {
  k.song = s;
  if (!s.gevonden) { S.mislukt(); k.naam.textContent = "Nog geen band"; return fout(k.vak, "De banden en bladmuziek van dit nummer staan nog niet in de Drive."); }
  k.lijst = L.sorteerBanden(s.bestanden, stem);
  k.labels = L.bandLabels(k.lijst);
  const huidig = houdBand && S.staat.band && k.lijst.find(b => b.id === S.staat.band.id);
  const b = huidig || k.lijst.find(x => x.id === O.lees("band:" + k.n + ":" + stem)) || L.kiesBand(s.bestanden, stem);
  k.keuze = b;
  k.banden.replaceChildren(...k.lijst.map((f, i) => h("button", { type: "button", class: "chip", "data-id": f.id, "aria-pressed": String(f === b), onclick: () => { if (k.keuze === f) return; O.schrijf("band:" + k.n + ":" + stem, f.id); speelBand(k, f, true); } }, k.labels[i])));
  k.banden.hidden = !k.lijst.length;
  if (!b) { S.mislukt(); k.naam.textContent = "Voor dit nummer staat nog geen band in de Drive"; }
  else if (!huidig || L.sleutel(huidig) !== L.sleutel(S.staat.band)) speelBand(k, b, false);
  else tekenSpeler();
  k.pdfs = s.bestanden.filter(f => f.soort === "pdf");
  const p = k.pdfs.find(f => f.id === O.lees("pdf:" + k.n + ":" + stem)) || L.kiesPdf(s.bestanden);
  if (!p) return fout(k.vak, "Voor dit nummer staat geen bladmuziek in de Drive.");
  if (k.pdf && L.sleutel(k.pdf) === L.sleutel(p)) return;
  laadBlad(k, p);
}
async function speelBand(k, f, wissel) {
  k.keuze = f; k.fout = false;
  k.banden.querySelectorAll("button").forEach(b => b.setAttribute("aria-pressed", String(b.dataset.id === f.id)));
  S.maakLeeg(k.n, wissel);
  k.deel = 0; tekenSpeler();
  try {
    const buf = await A.haalBestand(f, { meld: x => { k.deel = x; if (kamer === k && k.keuze === f) tekenNaam(); } });
    if (S.staat.nummer !== k.n || k.keuze !== f || (kamer && kamer !== k)) return;
    S.zet(f, buf);
    S.maakPieken(buf, L.sleutel(f)).then(p => { if (S.staat.band === f) { S.staat.pieken = p; tekenTijd(); } }).catch(() => {});
  } catch (e) {
    if (S.staat.nummer !== k.n || k.keuze !== f || (kamer && kamer !== k)) return;
    k.fout = true; S.mislukt();
    if (e instanceof A.CodeFout) verversEnTeken();
  }
}
async function laadBlad(k, p) {
  k.pdf = p; k.blad?.sluit(); k.blad = null; k.pag.hidden = k.zoom.hidden = true;
  const balk = h("p", { class: "wacht" }, "Bladmuziek laden");
  k.vak.replaceChildren(balk);
  try {
    const buf = await A.haalBestand(p, { meld: x => { balk.textContent = "Bladmuziek laden, " + Math.round(x * 100) + "%"; } });
    if (kamer !== k || k.pdf !== p) return;
    const blad = await toonBlad(k.vak, buf, p.id, (n, van) => { k.pagina = n; k.pag.textContent = n + " / " + van; k.pag.setAttribute("aria-label", "Pagina " + n + " van " + van + ". Kies een pagina of ander bestand."); });
    if (kamer !== k || k.pdf !== p) return blad?.sluit();
    k.blad = blad; k.pag.hidden = k.zoom.hidden = false;
  } catch { if (kamer === k && k.pdf === p) fout(k.vak, "De bladmuziek kon niet laden.", () => laadBlad(k, p), /^https:\/\//.test(p.url || "") && p.url); }
}
function bladKeuze(k) {
  const dicht = laag("Bladmuziek",
    k.pdfs.length > 1 ? h("div", { class: "keuzes" }, k.pdfs.map(p => h("button", { type: "button", "aria-pressed": String(p === k.pdf), onclick: () => { dicht(); O.schrijf("pdf:" + k.n + ":" + stem, p.id); laadBlad(k, p); } }, L.kaal(p.naam)))) : "",
    h("p", { class: "noot links" }, "Ga naar pagina. De app onthoudt waar je gebleven bent."),
    h("div", { class: "paginas" }, Array.from({ length: k.blad.paginas }, (_, i) => h("button", { type: "button", "aria-pressed": String(i + 1 === k.pagina), onclick: () => { dicht(); k.blad.naarPagina(i + 1); } }, String(i + 1)))));
}
function tempoKeuze() {
  const dicht = laag("Tempo", h("p", { class: "noot links" }, "De toonhoogte blijft hetzelfde."), h("div", { class: "paginas breed" }, [0.6, 0.7, 0.8, 0.9, 1, 1.1].map(x => h("button", { type: "button", "aria-pressed": String(x === S.staat.tempo), onclick: () => { S.zetTempo(x); dicht(); } }, Math.round(x * 100) + "%"))));
}
function lusTik() {
  const l = S.staat.lus, p = S.positie();
  if (!S.staat.klaar) return;
  if (!l) S.zetLus(p, null);
  else if (l.b == null) { if (Math.abs(p - l.a) < 0.5) return meld("Laat de muziek doorlopen en tik aan het eind van het stukje."); S.zetLus(Math.min(l.a, p), Math.max(l.a, p)); }
  else S.zetLus(null);
}
const stukjesVan = n => O.lees("stukjes:" + n, []);
function tekenStukjes(k) {
  const l = S.staat.lus, alle = stukjesVan(k.n), hier = alle.filter(s => Math.abs(s.d - S.duur()) < 4), gelijk = s => l && l.b != null && Math.abs(s.a - l.a) < .05 && Math.abs(s.b - l.b) < .05;
  const nu = hier.find(gelijk), zet = x => { O.schrijf("stukjes:" + k.n, x); tekenStukjes(k); };
  k.stukjes.replaceChildren(...[
    l && l.b == null && h("p", null, "Begin staat op " + L.tijd(l.a) + ". Tik op Einde als het stukje klaar is."),
    ...(S.staat.klaar && !(l && l.b == null) ? hier.map(s => h("button", { type: "button", class: "stuk", "aria-pressed": String(s === nu), onclick: () => s === nu ? S.zetLus(null) : S.zetLus(s.a, s.b) }, L.tijd(s.a) + "–" + L.tijd(s.b))) : []),
    l && l.b != null && !nu && h("button", { type: "button", class: "stuk nieuw", onclick: () => zet([...alle, { a: l.a, b: l.b, d: S.duur() }].sort((x, y) => x.a - y.a)) }, "Bewaar " + L.tijd(l.a) + "–" + L.tijd(l.b)),
    nu && h("button", { type: "button", class: "stuk weg", onclick: () => { zet(alle.filter(s => s !== nu && !(s.a === nu.a && s.b === nu.b))); } }, "Verwijder")
  ].filter(Boolean));
}
function tekenNaam() {
  const k = kamer, s = S.staat;
  if (!k.keuze) { if (!k.song) k.naam.textContent = "Band zoeken"; return; }
  k.naam.replaceChildren(...(k.fout ? ["De band kon niet laden. ", h("button", { type: "button", class: "link", onclick: () => speelBand(k, k.keuze, false) }, "Probeer opnieuw")]
    : [s.laden ? "Band laden" + (k.deel ? ", " + Math.round(k.deel * 100) + "%" : "") + (s.wil ? ". Start vanzelf." : "") : (stem && k.keuze.stem !== stem && !k.lijst.some(b => b.stem === stem) ? "Geen aparte band voor " + stem.toLowerCase() + ". " : "") + L.kaal(k.keuze.naam)]));
}
function tekenSpeler() {
  const k = kamer, s = S.staat;
  if (!k) return;
  const aan = S.speelt() || (s.wil && s.laden), l = s.lus;
  k.pp.replaceChildren(ico(aan ? "pauze" : "play")); k.pp.setAttribute("aria-label", aan ? "Pauze" : "Afspelen");
  k.pp.disabled = !s.klaar && !s.laden; k.pp.classList.toggle("laadt", s.laden && s.wil);
  k.tempo.replaceChildren(h("b", null, Math.round(s.tempo * 100) + "%"), "Tempo");
  k.lus.replaceChildren(ico("lus"), !l ? "Herhaal" : l.b == null ? "Einde" : "Stop");
  k.lus.classList.toggle("aan", !!l); k.lus.disabled = !s.klaar;
  k.lus.setAttribute("aria-label", !l ? "Begin van een stukje om te herhalen" : l.b == null ? "Einde van het stukje" : "Stop met herhalen");
  tekenNaam(); tekenStukjes(k); tekenTijd();
}
// Bij een herhaald stukje zoomt de golf in, zodat je begin en eind precies kunt verslepen.
function beeld() {
  const l = S.staat.lus, d = S.duur();
  if (kamer?.vastBeeld) return kamer.vastBeeld;
  if (!l || l.b == null) return [0, d];
  const rand = Math.max(1.5, (l.b - l.a) * .3);
  return [Math.max(0, l.a - rand), Math.min(d, l.b + rand)];
}
// De golf bestaat uit lampjes: wat je gehad hebt, brandt.
function tekenTijd() {
  const k = kamer, c = k?.golf;
  if (!c || !c.clientWidth) return;
  const d = S.duur(), t = S.positie(), s = S.staat, r = devicePixelRatio || 1, w = c.clientWidth, H = c.clientHeight;
  if (c.width !== Math.round(w * r) || c.height !== Math.round(H * r)) { c.width = Math.round(w * r); c.height = Math.round(H * r); }
  const g = c.getContext("2d"); g.setTransform(r, 0, 0, r, 0, 0); g.clearRect(0, 0, w, H);
  const l = s.lus, [v0, v1] = beeld(), x = v => v1 > v0 ? (v - v0) / (v1 - v0) * w : 0;
  if (l && l.b != null) { g.fillStyle = "rgba(240,182,72,.16)"; g.fillRect(x(l.a), 0, x(l.b) - x(l.a), H); }
  const n = Math.floor(w / 5), p = s.pieken;
  for (let i = 0; i < n; i++) {
    const at = v0 + (i + .5) / n * (v1 - v0), v = p && d ? golfWaarde(p, at / d, (v1 - v0) / n / d) : 0.06, hh = Math.max(3, v * (H - 14)), buiten = l && l.b != null && (at < l.a || at > l.b);
    g.fillStyle = s.klaar && at <= t ? "#f0b648" : "#6d6480"; g.globalAlpha = buiten ? .4 : 1;
    g.beginPath(); g.roundRect ? g.roundRect(i * 5 + 1, (H - hh) / 2, 3, hh, 1.5) : g.rect(i * 5 + 1, (H - hh) / 2, 3, hh); g.fill();
  }
  g.globalAlpha = 1;
  if (l) { g.fillStyle = "#fff"; [l.a, l.b].forEach(v => { if (v == null) return; g.fillRect(x(v) - 1, 0, 2, H); g.beginPath(); g.arc(x(v), H - 6, 6, 0, 7); g.fill(); }); }
  if (s.klaar) { g.fillStyle = "#ef5a5d"; g.fillRect(x(t) - 1, 0, 2, H); }
  k.t1.textContent = L.tijd(t); k.t2.textContent = L.tijd(d);
  c.setAttribute("aria-valuemax", Math.round(d)); c.setAttribute("aria-valuenow", Math.round(t)); c.setAttribute("aria-valuetext", L.tijd(t) + " van " + L.tijd(d));
}
function golfWaarde(p, midden, breed) {
  const a = Math.max(0, Math.floor((midden - breed / 2) * p.length)), b = Math.min(p.length, Math.max(a + 1, Math.floor((midden + breed / 2) * p.length)));
  let som = 0;
  for (let i = a; i < b; i++) som += p[i];
  return som / (b - a) || 0;
}
function golfBediening(k) {
  let sleep = null;
  const tijdBij = e => { const r = k.golf.getBoundingClientRect(); const [a, b] = beeld(); return a + Math.min(1, Math.max(0, (e.clientX - r.left) / r.width)) * (b - a); };
  k.golf.addEventListener("pointerdown", e => {
    if (!S.staat.klaar) return;
    k.golf.setPointerCapture(e.pointerId);
    const l = S.staat.lus, t = tijdBij(e), [v0, v1] = beeld(), marge = 22 / k.golf.clientWidth * (v1 - v0);
    k.vastBeeld = [v0, v1];
    sleep = l && l.b != null && Math.min(Math.abs(t - l.a), Math.abs(t - l.b)) < marge ? (Math.abs(t - l.a) < Math.abs(t - l.b) ? "a" : "b") : "t";
    if (sleep === "t") S.naar(t);
  });
  k.golf.addEventListener("pointermove", e => {
    if (!sleep) return;
    const t = tijdBij(e), l = S.staat.lus;
    if (sleep === "t" || !l) S.naar(t);
    else { l[sleep] = sleep === "a" ? Math.min(t, l.b - .5) : Math.max(t, l.a + .5); tekenTijd(); }
  });
  const los = () => { k.vastBeeld = null; if (sleep && sleep !== "t" && S.staat.lus) S.zetLus(S.staat.lus.a, S.staat.lus.b); else if (sleep && S.staat.lus?.b != null) { const l = S.staat.lus, p = S.positie(); if (p > l.b) S.naar(l.a); } sleep = null; };
  k.golf.addEventListener("pointerup", los); k.golf.addEventListener("pointercancel", los);
  k.golf.addEventListener("keydown", e => { const d = { ArrowLeft: -5, ArrowRight: 5, ArrowDown: -5, ArrowUp: 5 }[e.key]; if (d) { e.preventDefault(); S.spring(d); } });
}
addEventListener("keydown", e => {
  if (!kamer || $("lagen").firstChild) return;
  if (e.key === " " && !/BUTTON|INPUT/.test(e.target.tagName)) { e.preventDefault(); S.wissel(); }
  if (e.key === "Escape") $("kamer").querySelector("header button").click();
});
S.bijWijziging(w => {
  if (kamer) return;
  if (w === "staat") tekenOnder();
  if (w === "tijd" && $("minivul")) $("minivul").style.width = (S.duur() ? S.positie() / S.duur() * 100 : 0) + "%";
  if (w === "log" && ["vandaag", "mij"].includes(laatste)) document.querySelectorAll(".lampjes").forEach(e => e.replaceWith(lampjes()));
});

// ---------- begin ----------
function toonCode(mis) {
  if (kamer) sluitKamer();
  $("onder").replaceChildren(); $("scherm").dataset.r = "code";
  const inp = h("input", { type: "text", id: "code", autocomplete: "off", autocapitalize: "none", autocorrect: "off", spellcheck: "false", required: true });
  const knop = h("button", { type: "submit", class: "knop" }, "Naar de oefenplek"), let_op = h("p", { class: "mis", role: "alert" }, mis ? "Die code klopt niet. Kijk hem na in de groepsapp." : "");
  $("scherm").replaceChildren(h("div", { class: "welkom", style: `--foto:url("${bannerUrl}")` }, h("div", { class: "logo" }, h("span", { html: IC.mic, class: "mic" }), h("h1", null, "Musical Intermezzo")), h("p", null, "De oefenplek"),
    h("form", { onsubmit: async e => {
      e.preventDefault(); knop.disabled = true; knop.textContent = "Even kijken"; let_op.textContent = "";
      A.zetCode(inp.value.trim());
      const ok = await ververs();
      if (ok) return stem ? toon() : toonStem();
      if (ok === null) { A.zetCode(""); knop.disabled = false; knop.textContent = "Naar de oefenplek"; let_op.textContent = "De oefenplek is niet bereikbaar. Controleer je internet en probeer het opnieuw."; }
    } }, h("label", { for: "code" }, "Toegangscode uit de groepsapp"), inp, knop, let_op)));
}
function toonStem() {
  $("scherm").dataset.r = "stem";
  $("scherm").replaceChildren(h("div", { class: "welkom", style: `--foto:url("${bannerUrl}")` }, h("h1", { class: "los" }, "Welke stem zing je?"), h("p", null, "Dan zet de app steeds jouw band klaar. Je kunt dit later wijzigen."), stemKeuze(s => { zetStem(s); toon(); })));
}
document.addEventListener("visibilitychange", () => { if (!document.hidden && A.heeftCode() && D && Date.now() - opgehaald > 6e5) verversEnTeken(); });
addEventListener("online", () => { if (A.heeftCode() && D) verversEnTeken(); });

(async () => {
  await leesVast();
  if (!A.heeftCode()) toonCode();
  else if (D) { stem ? toon() : toonStem(); verversStil(); }
  else {
    $("scherm").replaceChildren(h("p", { class: "wacht vol" }, "De oefenplek laden"));
    const ok = await ververs();
    if (ok) stem ? toon() : toonStem();
    else if (ok === null) $("scherm").replaceChildren(h("div", { class: "wacht vol" }, h("p", null, "De oefenplek is niet bereikbaar."), h("button", { type: "button", class: "knop", onclick: () => location.reload() }, "Probeer opnieuw")));
  }
})();
async function verversStil() { if (await ververs() !== false && stem && !kamer) teken(); }

if ("serviceWorker" in navigator) navigator.serviceWorker.register("sw.js").then(reg => {
  const nieuw = w => meld("Er is een nieuwe versie van de app.", "Vernieuw", () => { navigator.serviceWorker.addEventListener("controllerchange", () => location.reload(), { once: true }); w.postMessage("ververs"); });
  if (reg.waiting && navigator.serviceWorker.controller) nieuw(reg.waiting);
  reg.addEventListener("updatefound", () => { const w = reg.installing; w.addEventListener("statechange", () => { if (w.state === "installed" && navigator.serviceWorker.controller) nieuw(w); }); });
  document.addEventListener("visibilitychange", () => { if (!document.hidden) reg.update().catch(() => {}); });
}).catch(() => {});
