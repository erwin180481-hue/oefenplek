// Rekenwerk zonder scherm of netwerk. Getest in test/logica.test.mjs.
export const STEMMEN = ["Sopraan", "Mezzo", "Alt", "Tenor", "Bariton/Bas"];

const ISO = /^\d{4}-\d\d-\d\d$/;
export const isDatum = s => ISO.test(s || "");
export const alsDatum = iso => new Date(iso + "T12:00:00");
export function dagSleutel(d = new Date()) {
  return d.getFullYear() + "-" + String(d.getMonth() + 1).padStart(2, "0") + "-" + String(d.getDate()).padStart(2, "0");
}
export function dagenTot(iso, nu = new Date()) {
  return Math.round((alsDatum(iso) - alsDatum(dagSleutel(nu))) / 864e5);
}
export function overDagen(iso, nu) {
  const n = dagenTot(iso, nu);
  if (n === 0) return "vandaag";
  if (n === 1) return "morgen";
  if (n < 0) return "geweest";
  return "over " + n + " dagen";
}
// Vandaag of later. Regels zonder echte datum blijven staan.
export const komend = (rijen, nu) => (rijen || []).filter(r => !isDatum(r.datum) || dagenTot(r.datum, nu) >= 0);

export function volgendOptreden(producties, nu) {
  return (producties || [])
    .filter(p => !p.vast && isDatum(p.datum) && dagenTot(p.datum, nu) >= 0)
    .sort((a, b) => a.datum < b.datum ? -1 : 1)[0] || null;
}

export function weekDagen(nu = new Date()) {
  const ma = new Date(nu.getFullYear(), nu.getMonth(), nu.getDate() - (nu.getDay() + 6) % 7, 12);
  return Array.from({ length: 7 }, (_, i) => dagSleutel(new Date(ma.getFullYear(), ma.getMonth(), ma.getDate() + i, 12)));
}
// log = { "2026-12-30": { "Human Nature": 95 } } in seconden
export const dagTotaal = (log, dag) => Object.values(log[dag] || {}).reduce((a, b) => a + b, 0);
export function nummerTotaal(log, nummer) {
  return Object.values(log).reduce((a, d) => a + (d[nummer] || 0), 0);
}

export function tijd(s) {
  if (!isFinite(s) || s < 0) return "0:00";
  s = Math.floor(s);
  return Math.floor(s / 60) + ":" + String(s % 60).padStart(2, "0");
}
export function minuten(s) {
  const m = Math.floor(s / 60);
  if (s > 0 && m === 0) return "minder dan 1 min";
  return m < 60 ? m + " min" : Math.floor(m / 60) + " u " + (m % 60 ? m % 60 + " min" : "").trim();
}

export const kaal = naam => String(naam || "").replace(/\.(mp3|wav|m4a|aac|pdf)$/i, "").replace(/_/g, " ").replace(/\s+/g, " ").trim();

export function bandSoort(f) {
  if (f.stem) return "stem";
  if (/orkest|instrumentaal|karaoke|begeleiding/i.test(f.naam)) return "orkest";
  if (/tutti|totaal|compleet|alle stemmen|ruwe mix|combo/i.test(f.naam)) return "tutti";
  return "anders";
}
const zwaar = f => /\.wav$/i.test(f.naam) || /wav/i.test(f.mime || "");
const banden = files => (files || []).filter(f => f.soort === "band");

// Zelfde keuze als op de website: eigen stem, anders tutti, ruwe mix, orkest. Bij gelijke keuze liever geen grote wav.
export function kiesBand(files, stem) {
  const alle = banden(files).slice().sort((a, b) => zwaar(a) - zwaar(b));
  if (!alle.length) return null;
  const mijn = stem ? alle.filter(f => f.stem === stem) : [];
  if (mijn.length) return mijn.find(f => /oefen|studie|partij/i.test(f.naam)) || mijn[0];
  for (const re of [/tutti|totaal/i, /ruwe mix|compleet|alle stemmen|demo|combo/i, /orkest|begeleiding|instrumentaal|karaoke/i]) {
    const m = alle.find(f => !f.stem && re.test(f.naam));
    if (m) return m;
  }
  return alle[0];
}
export function kiesOrkest(files) {
  return banden(files).sort((a, b) => zwaar(a) - zwaar(b)).find(f => bandSoort(f) === "orkest") || null;
}
export function kiesPdf(files) {
  const p = (files || []).filter(f => f.soort === "pdf");
  return p.find(f => /rehearsel|rehearsal|zang|vocal|koor/i.test(f.naam)) || p[0] || null;
}
export function sorteerBanden(files, stem) {
  const rang = f => f.stem && f.stem === stem ? 0 : { tutti: 1, orkest: 2, stem: 3, anders: 4 }[bandSoort(f)];
  return banden(files).map((f, i) => [f, i]).sort((a, b) => rang(a[0]) - rang(b[0]) || a[1] - b[1]).map(x => x[0]);
}
// Korte knoptekst. Komt een tekst vaker voor, dan volgt wat de banden onderscheidt.
export function bandLabels(files) {
  const basis = files.map(f => {
    const s = bandSoort(f);
    if (s === "stem") {
      const extra = /\b(hoog|laag)\b/i.exec(kaal(f.naam)) || /(?:sopraan|soprano|mezzo|alto?|tenor|bari(?:ton)?|bass?)\s?([1-4])\b/i.exec(kaal(f.naam));
      return f.stem + (extra ? " " + extra[1].toLowerCase() : "");
    }
    return s === "tutti" ? "Tutti" : s === "orkest" ? "Orkest" : kaal(f.naam);
  });
  return basis.map((b, i) => {
    const zelfde = basis.map((x, j) => x === b ? j : -1).filter(j => j >= 0);
    return zelfde.length > 1 ? b + " (" + (zelfde.indexOf(i) + 1) + ")" : b;
  });
}
export const sleutel = f => f.id + ":" + (f.versie || "") + ":" + (f.grootte || "");
export function zoek(nummers, q) {
  const plat = s => s.toLowerCase().normalize("NFD").replace(/[^a-z0-9 ]/g, "");
  const w = plat(q).split(" ").filter(Boolean);
  return nummers.filter(n => w.every(x => plat(n).includes(x)));
}
