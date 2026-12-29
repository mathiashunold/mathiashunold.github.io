/* Betrieb am eigenen Server. Ob diese Ausgabe des Programms dafür gedacht ist, legt tools/app_schreiben.py beim Schreiben fest
   (Aufruf mit «server»); sonst bleibt alles hier unbenutzt. Der Server steht in server/, die Anmeldung läuft über ein Cookie. */
import {neueId} from './kern.js';

export const SERVER = false;
export const API = new URL('../api/', import.meta.url).href;

export async function ruf(art, pfad, body, o = {}){
  const roh = body instanceof Blob, r = await fetch(API + pfad, {method: art, cache: 'no-store', credentials: 'same-origin', headers: Object.assign(body && !roh ? {'Content-Type': 'application/json'} : {}, o.kopf), body: body && !roh ? JSON.stringify(body) : body || undefined})
    .catch(() => { throw Object.assign(new Error('Der Server ist gerade nicht erreichbar.'), {netz: true}); });
  if (r.ok) return o.blob ? r.blob() : r.json(); if (r.status === 404 && !o.streng) return null; const j = await r.json().catch(() => ({}));
  throw Object.assign(new Error(j.fehler || (r.status >= 502 && r.status <= 504 ? 'Der Server ist gerade nicht erreichbar.' : 'Der Server meldet Fehler ' + r.status + '.')), {status: r.status, start: !!j.start, netz: [502, 503, 504].includes(r.status)});
}
export const Server = {
  lage: () => ruf('GET', 'lage', null, {streng: true}),
  anmelden: (wer, pw) => ruf('POST', 'anmelden', {wer, pw}, {streng: true}),
  abmelden: () => ruf('POST', 'abmelden', {}, {streng: true}),
  passwort: d => ruf('POST', 'passwort', d, {streng: true}),
  abgleich: d => ruf('POST', 'abgleich', d, {streng: true}),
  ticket: t => ruf('POST', 'tickets', t, {streng: true}),
  tickets: () => ruf('GET', 'tickets', null, {streng: true}),
  hoch: (id, b) => ruf('PUT', 'datei/' + encodeURIComponent(id), b.slice(0, b.size, 'application/octet-stream'), {streng: true}),
  lauf: async id => ((await ruf('GET', 'lauf/' + encodeURIComponent(id))) || {}),
  /** l = [[Pfad, Blob]]. Der Zweig sagt, was damit geschehen soll, gleich wie beim Speicher ohne Server. */
  async ablage(zweig, l, weiter = () => {}){ const st = neueId() + neueId(), alles = l.reduce((a, x) => a + x[1].size, 0) || 1; let da = 0; for (const [p, b] of l) { weiter(da / alles); await ruf('PUT', 'ablage/' + st + '/' + p, b.slice(0, b.size, 'application/octet-stream'), {streng: true}); da += b.size; } weiter(1); await ruf('POST', 'ablage/' + st, {zweig}, {streng: true}); }
};
