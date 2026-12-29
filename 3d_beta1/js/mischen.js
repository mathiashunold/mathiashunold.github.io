/* Zusammenführen von Einträgen. Diese Datei benutzen die App und der eigene Server (server/betrieb.mjs), damit beide gleich rechnen. */
import {kopie, pfadLesen, pfadSetzen} from './kern.js';

/* Ändern zwei Personen gleichzeitig verschiedene Felder desselben Eintrags, bleibt beides erhalten: «_f» merkt sich je geändertes
   Feld, wann das war. Beim gleichen Feld gilt die spätere Änderung. Verschachtelte Angaben zählen einzeln, Listen als Ganzes. */
export const istObj = x => !!x && typeof x === 'object' && !Array.isArray(x), FEST = ['id', 'zeit', 'erstellt', '_f'];
export function unterschied(a, b, vor, l){ for (const k of new Set([...Object.keys(a), ...Object.keys(b)])) { if (!vor && FEST.includes(k)) continue; const x = a[k], y = b[k]; if (x === y || JSON.stringify(x) === JSON.stringify(y)) continue; if (istObj(x) && istObj(y) && vor.split('.').length < 4) unterschied(x, y, vor + k + '.', l); else l.push(vor + k); } return l; }
const verwandt = (p, q) => p === q || p.startsWith(q + '.') || q.startsWith(p + '.');
export function einsAus(a, b){
  const [n, o] = (a.zeit || '') >= (b.zeit || '') ? [a, b] : [b, a]; if (!o._f) return n; let r = n;
  for (const [p, z] of Object.entries(o._f)) { const f = r._f || {}; if (Object.entries(f).some(([q, y]) => y >= z && verwandt(p, q))) continue;   // schon bekannt oder dort später geändert
    if (r === n) { r = kopie(n); r._f = r._f || {}; } for (const q of Object.keys(r._f)) if (verwandt(p, q)) delete r._f[q]; const w = pfadLesen(o, p); if (w === undefined && !p.includes('.')) delete r[p]; else pfadSetzen(r, p, w === undefined ? null : kopie(w)); r._f[p] = z; }
  return r;
}
export const mische = (a, b) => { const m = Object.assign({}, a); for (const [k, v] of Object.entries(b || {})) m[k] = !m[k] ? v : m[k] === v ? v : einsAus(m[k], v); return m; };
