// Zorgt dat de app zelf ook zonder internet opent. Verhoog VERSIE bij elke wijziging in de map site.
const VERSIE = "oefenplek-1";
const SCHIL = ["./", "style.css", "app.js", "api.js", "blad.js", "config.js", "logica.js", "opslag.js", "speler.js", "manifest.webmanifest",
  "fonts/fjalla.woff2", "fonts/questrial.woff2", "img/groep.jpg", "img/icoon-180.png", "img/icoon-192.png", "img/icoon-512.png", "vendor/pdf.min.js", "vendor/pdf.worker.min.js"];
self.addEventListener("install", e => e.waitUntil(caches.open(VERSIE).then(c => c.addAll(SCHIL.map(u => new Request(u, { cache: "reload" }))))));
self.addEventListener("activate", e => e.waitUntil(caches.keys().then(ks => Promise.all(ks.filter(k => k.startsWith("oefenplek-") && k !== VERSIE).map(k => caches.delete(k)))).then(() => self.clients.claim())));
self.addEventListener("message", e => { if (e.data === "ververs") self.skipWaiting(); });
self.addEventListener("fetch", e => {
  if (e.request.method !== "GET" || new URL(e.request.url).origin !== location.origin) return;
  e.respondWith(caches.open(VERSIE).then(async c => (await c.match(e.request.mode === "navigate" ? new URL("./", self.registration.scope).href : e.request, { ignoreSearch: true })) || fetch(e.request)));
});
