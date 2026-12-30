// Praat met de Oefenplek in Google en bewaart de antwoorden, zodat de app ook zonder internet werkt.
import { API } from "./config.js";
import { lees, schrijf, haal, bewaar, zetVast } from "./opslag.js";
import { sleutel } from "./logica.js";

export class CodeFout extends Error {}
let code = lees("code", "");
export const heeftCode = () => !!code;
export const zetCode = c => { code = c; schrijf("code", c || null); };

async function vraag(body, pogingen = 3) {
  for (let i = 1; ; i++) {
    const stop = new AbortController(), klok = setTimeout(() => stop.abort(), 60000);
    try {
      // text/plain: dan is er geen extra controlevraag (CORS-preflight) nodig, die Apps Script niet kent.
      const r = await fetch(API, { method: "POST", headers: { "Content-Type": "text/plain;charset=utf-8" }, body: JSON.stringify({ ...body, code }), signal: stop.signal });
      const j = await r.json();
      if (j.ok) return j.data;
      if (/CODE/.test(j.fout)) throw new CodeFout(j.fout);
      throw new Error(j.fout);
    } catch (e) {
      if (e instanceof CodeFout || i >= pogingen || navigator.onLine === false) throw e;
      await new Promise(r => setTimeout(r, 600 * i * i));
    } finally { clearTimeout(klok); }
  }
}

export const bewaardeData = () => lees("data");
export async function haalData() {
  const d = await vraag({ actie: "data" });
  if (d.needCode) throw new CodeFout(d.wrong ? "fout" : "leeg");
  schrijf("data", d);
  return d;
}

export const bewaardNummer = n => lees("nummer:" + n);
const bezigNummer = new Map();
export function haalNummer(n) {
  if (!bezigNummer.has(n)) {
    const p = vraag({ actie: "nummer", nummer: n }).then(s => { schrijf("nummer:" + n, s); return s; }).finally(() => bezigNummer.delete(n));
    bezigNummer.set(n, p);
  }
  return bezigNummer.get(n);
}

function naarBytes(b64) {
  const bin = atob(b64), a = new Uint8Array(bin.length);
  for (let i = 0; i < bin.length; i++) a[i] = bin.charCodeAt(i);
  return a;
}
async function download(f, meld) {
  const eerste = await vraag({ actie: "stuk", id: f.id, deel: 0 });
  const totaal = eerste.totaal, delen = [naarBytes(eerste.data)];
  let klaar = 1, volgende = 1;
  meld(klaar / totaal);
  const werker = async () => {
    while (volgende < totaal) {
      const i = volgende++;
      delen[i] = naarBytes((await vraag({ actie: "stuk", id: f.id, deel: i })).data);
      meld(++klaar / totaal);
    }
  };
  await Promise.all([werker(), werker(), werker(), werker()]);
  const uit = new Uint8Array(delen.reduce((n, d) => n + d.length, 0));
  let o = 0;
  for (const d of delen) { uit.set(d, o); o += d.length; }
  return uit.buffer;
}
// Eén download per bestand, ook als het scherm en 'klaarzetten' er tegelijk om vragen.
const bezig = new Map();
export async function haalBestand(f, { meld = () => {}, vast = false } = {}) {
  const key = sleutel(f);
  let b = bezig.get(key);
  if (!b) {
    b = { luister: new Set(), vast: false, deel: 0 };
    bezig.set(key, b);
    b.belofte = (async () => {
      const al = await haal(key);
      if (al) { if (b.vast) await zetVast(key).catch(() => {}); return { buf: al, bewaard: true }; }
      const buf = await download(f, x => { b.deel = x; b.luister.forEach(l => l(x)); });
      let bewaard = true;
      try { await bewaar(key, buf, b.vast); } catch { bewaard = false; } // vol toestel: dan speelt hij nog wel
      return { buf, bewaard };
    })().finally(() => bezig.delete(key));
  }
  if (vast) b.vast = true;
  b.luister.add(meld);
  if (b.deel) meld(b.deel);
  const { buf, bewaard } = await b.belofte;
  if (vast && !bewaard) throw new Error("VOL");
  if (vast) await zetVast(key).catch(() => {});
  return buf;
}
