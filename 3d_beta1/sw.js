/* Offline-Betrieb: Das ganze Programm liegt in einer Fassung auf dem Gerät. So passen alle Dateien immer zusammen, und die App
   startet auch in der Werkstatt ohne Netz. Geschäftsdaten gehen nie durch diesen Speicher, sie liegen in IndexedDB (js/daten.js).
   FASSUNG und DATEIEN setzt tools/app_schreiben.py beim Veröffentlichen; ohne Dateiliste (Entwicklung) greift der Dienst nicht ein. */
const FASSUNG = '76c0ca85f99a';
const DATEIEN = ["app.css", "aufmass/gemeinsam.js", "aufmass/glm.js", "aufmass/plan.html", "aufmass/raum-seite.js", "aufmass/raum.css", "aufmass/raum.html", "aufmass/raum.js", "aufmass/tastatur.js", "aufmass/tueren.html", "icon-180.png", "icon-192.png", "icon-512.png", "icon-maskable-512.png", "icon.svg", "index.html", "js/abnahme.js", "js/app.js", "js/aufgaben.js", "js/auftraege.js", "js/beispiel.js", "js/belege.js", "js/bildschirm.js", "js/buchhaltung.js", "js/daten.js", "js/dia.js", "js/einkauf.js", "js/einstellungen.js", "js/heute.js", "js/hilfe.js", "js/kern.js", "js/ki3d.js", "js/kontakte.js", "js/kunde3d.js", "js/kundenmodell.js", "js/kundenseite.js", "js/lager.js", "js/materialien.js", "js/mischen.js", "js/modell.js", "js/pdf.js", "js/planung.js", "js/rechnen.js", "js/scannen.js", "js/server.js", "js/service.js", "js/skizze.js", "js/skizze3d.js", "js/skizze_teile.js", "js/spesen.js", "js/standard.js", "js/teile.js", "js/uebernahme.js", "js/ui.js", "js/zahlen.js", "js/zeichen.js", "js/zeit.js", "k/drei.css", "k/drei.js", "k/index.html", "k/kunde.css", "k/kunde.js", "kunde3d.css", "lib/OrbitControls.js", "lib/aussehen.js", "lib/codes.js", "lib/farben.js", "lib/farbwahl.js", "lib/krypto.js", "lib/pathtracer.js", "lib/pdf-lib.min.js", "lib/pdf.min.js", "lib/pdf.worker.min.js", "lib/plz-ch.txt", "lib/schrift.woff2", "lib/three.min.js", "lib/werkzeug.css", "lib/werkzeug.js", "lib/zxing-reader.js", "lib/zxing_reader.wasm", "manifest.webmanifest", "modell/ar.js", "modell/index.html", "modell/lader.js", "modell/materialwahl.js", "modell/modell.css", "modell/render.js", "modell/serverbild.js", "skizze.css"];
const PRAEFIX = 'b1-seite-', LAGER = PRAEFIX + FASSUNG, BASIS = self.registration.scope;
const sauber = u => { const x = new URL(u, BASIS); x.search = ''; x.hash = ''; return x.pathname.endsWith('/') ? x.href + 'index.html' : x.href; };

self.addEventListener('install', ev => ev.waitUntil((async () => {
  const c = await caches.open(LAGER), l = [...DATEIEN];
  const hole = async () => { for (let d; (d = l.shift());) { const r = await fetch(new Request(new URL(d + '?f=' + FASSUNG, BASIS), {cache: 'no-cache'})); if (!r.ok) throw new Error(d + ': ' + r.status); await c.put(sauber(d), r); } };
  await Promise.all([hole(), hole(), hole(), hole(), hole(), hole()]);   // fehlt eine Datei, bleibt die bisherige Fassung aktiv
  await self.skipWaiting();
})()));

self.addEventListener('activate', ev => ev.waitUntil((async () => {
  for (const k of await caches.keys()) if (k.startsWith(PRAEFIX) && k !== LAGER) await caches.delete(k);
  await self.clients.claim();
})()));

self.addEventListener('fetch', ev => {
  const q = ev.request; if (q.method !== 'GET' || !DATEIEN.length || !q.url.startsWith(BASIS) || /^(kd|api)\//.test(q.url.slice(BASIS.length))) return;   // kd/ = freigegebene Unterlagen für Kunden, api/ = eigener Server: immer frisch
  ev.respondWith((async () => {
    const c = await caches.open(LAGER), k = sauber(q.url), da = await c.match(k); if (da) return da;
    const r = await fetch(q); if (r.ok && r.type === 'basic' && !r.redirected) c.put(k, r.clone()).catch(() => {}); return r;
  })());
});
