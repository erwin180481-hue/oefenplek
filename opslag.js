// Alles wat op het toestel bewaard wordt: instellingen (localStorage) en muziek (IndexedDB).
const VOOR = "mi-app:";
export const lees = (k, anders = null) => {
  try { const v = localStorage.getItem(VOOR + k); return v == null ? anders : JSON.parse(v); } catch { return anders; }
};
export const schrijf = (k, v) => {
  try { v == null ? localStorage.removeItem(VOOR + k) : localStorage.setItem(VOOR + k, JSON.stringify(v)); return true; } catch { return false; }
};
export function wisInstellingen(houd = []) {
  try { Object.keys(localStorage).filter(k => k.startsWith(VOOR) && !houd.includes(k.slice(VOOR.length))).forEach(k => localStorage.removeItem(k)); } catch {}
}

const LOS_MAX = 250 * 1024 * 1024; // muziek die je alleen hebt afgespeeld; klaargezette nummers tellen niet mee
let db;
function open() {
  return db ||= new Promise((res, rej) => {
    const r = indexedDB.open("mi-oefenplek-app", 1);
    r.onupgradeneeded = () => { r.result.createObjectStore("bestand"); r.result.createObjectStore("info"); };
    r.onsuccess = () => { r.result.onclose = () => { db = null; }; res(r.result); };
    r.onerror = () => { db = null; rej(r.error); };
  });
}
async function doe(modus, werk) {
  const d = await open();
  return new Promise((res, rej) => {
    const tx = d.transaction(["bestand", "info"], modus);
    let uit;
    werk(tx.objectStore("bestand"), tx.objectStore("info"), v => { uit = v; });
    tx.oncomplete = () => res(uit);
    tx.onabort = tx.onerror = () => rej(tx.error);
  });
}
export async function haal(key) {
  try {
    return await doe("readwrite", (b, i, klaar) => {
      b.get(key).onsuccess = e => {
        klaar(e.target.result || null);
        if (e.target.result) i.get(key).onsuccess = x => { if (x.target.result) i.put({ ...x.target.result, gebruikt: Date.now() }, key); };
      };
    }) || null;
  } catch { return null; }
}
export function overzicht() {
  return doe("readonly", (b, i, klaar) => {
    const uit = [];
    i.openCursor().onsuccess = e => { const c = e.target.result; if (!c) return klaar(uit); uit.push({ key: c.key, ...c.value }); c.continue(); };
  }).catch(() => []);
}
export async function bewaar(key, buf, vast) {
  await doe("readwrite", (b, i) => { b.put(buf, key); i.put({ grootte: buf.byteLength, gebruikt: Date.now(), vast: !!vast }, key); });
  const alle = await overzicht(), id = key.split(":")[0];
  const weg = alle.filter(x => x.key !== key && x.key.split(":")[0] === id).map(x => x.key); // oude versie van hetzelfde bestand
  let som = 0;
  alle.filter(x => !x.vast).sort((a, z) => z.gebruikt - a.gebruikt).forEach(x => { som += x.grootte; if (som > LOS_MAX && x.key !== key) weg.push(x.key); });
  if (weg.length) await verwijder(weg);
}
export const zetVast = key => doe("readwrite", (b, i) => { i.get(key).onsuccess = e => { if (e.target.result) i.put({ ...e.target.result, vast: true }, key); }; });
export const verwijder = keys => doe("readwrite", (b, i) => keys.forEach(k => { b.delete(k); i.delete(k); }));
export const wisMuziek = () => doe("readwrite", (b, i) => { b.clear(); i.clear(); });
