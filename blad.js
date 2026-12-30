// Bladmuziek: tekent alleen de pagina's die je bijna ziet en onthoudt waar je gebleven was.
import { lees, schrijf } from "./opslag.js";
let laden;
function pdfjs() {
  return laden ||= new Promise((res, rej) => {
    const s = document.createElement("script");
    s.src = "vendor/pdf.min.js";
    s.onload = () => { window.pdfjsLib.GlobalWorkerOptions.workerSrc = "vendor/pdf.worker.min.js"; res(window.pdfjsLib); };
    s.onerror = () => { laden = null; rej(new Error("pdf")); };
    document.head.append(s);
  });
}
export async function toonBlad(vak, buf, key, bijPagina) {
  const lib = await pdfjs();
  const taak = lib.getDocument({ data: buf.slice(0), isEvalSupported: false });
  const pdf = await taak.promise;
  let weg = false, zoom = lees("zoom:" + key, 1), kijker, breedte = 0;
  const bladen = [];
  const eerste = (await pdf.getPage(1)).getViewport({ scale: 1 });
  if (weg) return null;
  vak.replaceChildren();
  for (let n = 1; n <= pdf.numPages; n++) {
    const d = document.createElement("div");
    d.className = "blad"; d.dataset.n = n;
    d.setAttribute("role", "img"); d.setAttribute("aria-label", "Bladmuziek, pagina " + n + " van " + pdf.numPages);
    vak.append(d);
    bladen.push({ d, n, hoogte: eerste.height / eerste.width, taak: null, getekend: 0 });
  }
  async function teken(b) {
    if (b.getekend === breedte || b.bezig) return;
    b.bezig = true;
    const doel = breedte;
    try {
      const p = await pdf.getPage(b.n), v1 = p.getViewport({ scale: 1 });
      b.hoogte = v1.height / v1.width;
      const dpr = Math.min(devicePixelRatio || 1, 2.5), schaal = Math.min(doel * dpr, 2400) / v1.width;
      const vp = p.getViewport({ scale: schaal }), c = document.createElement("canvas");
      c.width = vp.width; c.height = vp.height;
      b.taak = p.render({ canvasContext: c.getContext("2d"), viewport: vp });
      await b.taak.promise;
      if (weg) return;
      b.d.style.height = doel * b.hoogte + "px";
      b.d.replaceChildren(c); b.getekend = doel;
    } catch {} finally { b.bezig = false; b.taak = null; }
    if (!weg && b.zicht && b.getekend && b.getekend !== breedte) teken(b);
  }
  function wis(b) { b.taak?.cancel(); const c = b.d.firstChild; if (c) { c.width = c.height = 0; c.remove(); } b.getekend = 0; }
  function meet() {
    const nieuw = Math.floor(Math.min(vak.clientWidth - 12, 1100) * zoom);
    if (nieuw <= 0 || nieuw === breedte) return;
    const plek = plekNu();
    breedte = nieuw;
    bladen.forEach(b => { b.d.style.width = breedte + "px"; b.d.style.height = breedte * b.hoogte + "px"; });
    naarPlek(plek);
    bladen.filter(b => b.zicht).forEach(teken);
  }
  // plek = paginanummer met deel, bijvoorbeeld 3.25
  function plekNu() {
    if (!breedte) return lees("plek:" + key, 1);
    const y = vak.scrollTop + 8, b = bladen.filter(x => x.d.offsetTop <= y).pop() || bladen[0];
    return b.n + Math.min(0.99, Math.max(0, (y - b.d.offsetTop) / b.d.offsetHeight));
  }
  function naarPlek(p) { const b = bladen[Math.floor(p) - 1] || bladen[0]; vak.scrollTop = b.d.offsetTop + (p % 1) * b.d.offsetHeight - 8; }
  let wacht;
  const scroll = () => {
    const p = plekNu(), half = vak.scrollTop + vak.clientHeight / 2;
    bijPagina((bladen.filter(x => x.d.offsetTop <= half).pop() || bladen[0]).n, pdf.numPages);
    clearTimeout(wacht); wacht = setTimeout(() => { if (!weg) schrijf("plek:" + key, p); }, 300);
  };
  meet();
  kijker = new IntersectionObserver(es => es.forEach(e => {
    const b = bladen[e.target.dataset.n - 1];
    b.zicht = e.isIntersecting;
    b.zicht ? teken(b) : wis(b);
  }), { root: vak, rootMargin: "120% 0px" });
  bladen.forEach(b => kijker.observe(b.d));
  const maat = new ResizeObserver(meet); maat.observe(vak);
  vak.addEventListener("scroll", scroll, { passive: true });
  scroll();
  return {
    paginas: pdf.numPages,
    zoom() { zoom = zoom >= 2 ? 1 : zoom + 0.5; schrijf("zoom:" + key, zoom); meet(); return zoom; },
    naarPagina: n => { vak.scrollTop = bladen[n - 1].d.offsetTop - 8; },
    sluit() { weg = true; clearTimeout(wacht); kijker.disconnect(); maat.disconnect(); vak.removeEventListener("scroll", scroll); taak.destroy(); }
  };
}
