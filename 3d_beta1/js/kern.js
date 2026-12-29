/* Grundwerkzeuge: Text, Zahlen, Datum, kleine Bausteine für die Oberfläche. Ohne Abhängigkeiten. */
export const $ = (s, e = document) => e.querySelector(s), $$ = (s, e = document) => [...e.querySelectorAll(s)];
export const esc = s => String(s ?? '').replace(/[&<>"']/g, c => ({'&':'&amp;', '<':'&lt;', '>':'&gt;', '"':'&quot;', "'":'&#39;'}[c]));
export const neueId = () => Date.now().toString(36) + Math.random().toString(36).slice(2, 7);
export const jetzt = () => new Date().toISOString();

// ---------- Zahlen ----------
export const r2 = x => Math.round((x + Number.EPSILON * Math.sign(x)) * 100) / 100;
export const r5 = x => Math.round((x + 1e-9 * Math.sign(x)) * 20) / 20;
export const geld = (x, st = 2) => { const n = Number(x) || 0, s = Math.abs(n).toFixed(st).split('.'); return (n < 0 && Number(Math.abs(n).toFixed(st)) ? '−' : '') + s[0].replace(/\B(?=(\d{3})+(?!\d))/g, '’') + (s[1] ? '.' + s[1] : ''); };
export const chf = (x, st) => 'CHF ' + geld(x, st);
export const zahl = (x, st = 2) => x == null || x === '' || isNaN(x) ? '' : String(Math.round(Number(x) * 10 ** st) / 10 ** st).replace('-', '−');
export const proz = (x, st = 0) => (isFinite(x) ? geld(x * 100, st) : '–') + ' %';
export const std = h => { const m = Math.round((Number(h) || 0) * 60), v = m < 0 ? '−' : ''; return v + Math.floor(Math.abs(m) / 60) + ':' + String(Math.abs(m) % 60).padStart(2, '0'); };
/** Liest «1'250.50», «1250,5», «12*3.5» oder «2400+35». Ungültig → null */
export function lies(s){
  if (typeof s === 'number') return s;
  s = String(s ?? '').replace(/[\s’'`]/g, '').replace(/(CHF|Fr\.?|%)/gi, '').replace(/−/g, '-').replace(/,/g, '.').replace(/[x×]/g, '*');
  if (s === '') return null;
  if (!/^[-+]?\d*\.?\d+([-+*/]\d*\.?\d+)*$/.test(s)) return null;
  const t = s.match(/^[-+]?\d*\.?\d+|[-+*/]|\d*\.?\d+/g); let summe = 0, glied = parseFloat(t[0]);
  for (let i = 1; i < t.length; i += 2) { const o = t[i], n = parseFloat(t[i + 1]);
    if (o === '*') glied *= n; else if (o === '/') glied /= n; else { summe += glied; glied = o === '-' ? -n : n; } }
  const e = summe + glied; return isFinite(e) ? e : null;
}
/** Stunden: «1:30», «1.5», «90min» oder von bis «7:00-11:30» → Stunden */
export function liesStd(s){ s = String(s ?? '').trim(); let m = /^(\d{1,2})(?:[:.](\d{2}))?\s*(?:-|–|bis)\s*(\d{1,2})(?:[:.](\d{2}))?$/.exec(s); if (m) { const h = +m[3] + (m[4] || 0) / 60 - m[1] - (m[2] || 0) / 60; return h > 0 && +m[3] < 25 ? h : null; } m = /^(\d+):(\d{1,2})$/.exec(s); if (m) return +m[1] + m[2] / 60; m = /^(\d+)\s*(min|')$/i.exec(s); if (m) return m[1] / 60; const n = lies(s.replace(/h$/i, '')); return n; }

// ---------- Datum ----------
export const iso = d => d.getFullYear() + '-' + String(d.getMonth() + 1).padStart(2, '0') + '-' + String(d.getDate()).padStart(2, '0');
export const heute = () => iso(new Date());
/** Datum oder Zeitstempel → der Tag in Ortszeit. Zeitstempel sind in Weltzeit abgelegt, kurz nach Mitternacht steht dort noch das Datum von gestern. */
export const tagVon = z => !z ? '' : /T.*Z$/.test(z) ? iso(new Date(z)) : String(z).slice(0, 10);
export const vonIso = s => new Date(tagVon(s) + 'T12:00:00');
export const plus = (s, n) => { const d = vonIso(s); d.setDate(d.getDate() + Number(n || 0)); return iso(d); };
export const tageZw = (a, b) => Math.round((vonIso(b) - vonIso(a)) / 864e5);
export const dat = s => { if (!s) return ''; const d = vonIso(s); return d.getDate() + '.' + (d.getMonth() + 1) + '.' + d.getFullYear(); };
export const WT = ['So', 'Mo', 'Di', 'Mi', 'Do', 'Fr', 'Sa'], MON = ['Januar', 'Februar', 'März', 'April', 'Mai', 'Juni', 'Juli', 'August', 'September', 'Oktober', 'November', 'Dezember'];
export const datKurz = s => { if (!s) return ''; const d = vonIso(s); return WT[d.getDay()] + ' ' + d.getDate() + '.' + (d.getMonth() + 1) + '.'; };
export const uhr = z => { const d = new Date(z); return String(d.getHours()).padStart(2, '0') + ':' + String(d.getMinutes()).padStart(2, '0'); };
export const montag = s => { const d = vonIso(s); d.setDate(d.getDate() - (d.getDay() + 6) % 7); return iso(d); };
export function kw(s){ const d = vonIso(s); d.setDate(d.getDate() + 3 - (d.getDay() + 6) % 7); const j = new Date(d.getFullYear(), 0, 4, 12); return 1 + Math.round(((d - j) / 864e5 - 3 + (j.getDay() + 6) % 7) / 7); }
/** «24.12», «24.12.26», «241226», «heute», «+30» oder ISO → ISO; ungültig → null */
export function liesDatum(s){
  s = String(s ?? '').trim().toLowerCase(); if (!s) return '';
  if (s === 'heute') return heute(); if (s === 'morgen') return plus(heute(), 1);
  let m = /^\+(\d{1,3})$/.exec(s); if (m) return plus(heute(), +m[1]);
  if (/^\d{4}-\d\d-\d\d$/.test(s)) return s;
  m = /^(\d{1,2})[.\/ -](\d{1,2})(?:[.\/ -](\d{2,4})?)?$/.exec(s) || /^(\d\d)(\d\d)(\d\d(?:\d\d)?)$/.exec(s); if (!m) return null;
  let j = m[3] ? +m[3] : new Date().getFullYear(); if (j < 100) j += 2000;
  const d = new Date(j, m[2] - 1, +m[1], 12); return d.getMonth() === m[2] - 1 && d.getDate() === +m[1] ? iso(d) : null;
}
export const relativ = s => { const n = tageZw(heute(), s); return n === 0 ? 'heute' : n === 1 ? 'morgen' : n === -1 ? 'gestern' : n < 0 ? 'vor ' + -n + ' Tagen' : 'in ' + n + ' Tagen'; };

// ---------- Allgemein ----------
export const summe = (l, f = x => x) => l.reduce((a, x) => a + (Number(f(x)) || 0), 0);
const reihung = new Intl.Collator('de', {numeric: true});
/** Dem Bildschirm Zeit geben, sich zu zeigen, bevor viel gerechnet wird */
export const atem = () => new Promise(ok => setTimeout(ok, 40));
export const nach = f => (a, b) => { const x = f(a), y = f(b); return typeof x === 'number' && typeof y === 'number' ? x - y : reihung.compare(String(x ?? ''), String(y ?? '')); };
export const mz = (n, e, m) => n + ' ' + (n === 1 ? e : m);
export const flach = s => String(s ?? '').toLowerCase().normalize('NFD').replace(/[\u0300-\u036f]/g, '').replace(/ß/g, 'ss');
export const trifft = (text, q) => { const t = flach(text); return flach(q).split(/\s+/).filter(Boolean).every(w => t.includes(w)); };
/** Diese Namen führen aus einem Eintrag hinaus in das Programm selbst und sind als Feld nie erlaubt */
export const FELD_VERBOTEN = ['__proto__', 'constructor', 'prototype'];
export const pfadLesen = (o, p) => p.split('.').reduce((x, k) => x == null || FELD_VERBOTEN.includes(k) ? undefined : x[k], o);
export function pfadSetzen(o, p, v){ const t = p.split('.'); if (t.some(k => FELD_VERBOTEN.includes(k))) return; const l = t.pop(); for (const k of t) o = o[k] == null ? (o[k] = {}) : o[k]; o[l] = v; }
export const kopie = o => JSON.parse(JSON.stringify(o));
export function laden(blob, name){ const a = document.createElement('a'); a.href = URL.createObjectURL(blob); a.download = name; document.body.appendChild(a); a.click(); a.remove(); setTimeout(() => URL.revokeObjectURL(a.href), 60000); }
export const csv = zeilen => new Blob(['\ufeff' + zeilen.map(z => z.map(f => { f = String(f ?? ''); if (/^[=+@\t]/.test(f)) f = "'" + f; return /[;"\n]/.test(f) ? '"' + f.replace(/"/g, '""') + '"' : f; }).join(';')).join('\r\n')], {type: 'text/csv;charset=utf-8'});
/** ZIP-Datei aus [[Pfad, Blob oder Text], …], ohne Verdichtung. Gleiche Namen werden nummeriert */
let crcT; const crc32 = u => { crcT = crcT || Uint32Array.from({length: 256}, (_, n) => { for (let k = 0; k < 8; k++) n = n & 1 ? 0xEDB88320 ^ (n >>> 1) : n >>> 1; return n; }); let c = -1; for (let i = 0; i < u.length; i++) c = crcT[(c ^ u[i]) & 255] ^ (c >>> 8); return (c ^ -1) >>> 0; };
export async function zipDatei(l){
  const te = new TextEncoder(), teile = [], ende = [], da = new Set(), d = new Date(), um = d.getHours() << 11 | d.getMinutes() << 5 | d.getSeconds() >> 1, am = (d.getFullYear() - 1980) << 9 | (d.getMonth() + 1) << 5 | d.getDate(); let pos = 0, gr = 0;
  const kopf = (z, felder) => { const v = new DataView(new ArrayBuffer(felder.reduce((a, [b]) => a + b, 0))); let p = 0; for (const [b, w] of felder) { b === 4 ? v.setUint32(p, w, true) : v.setUint16(p, w, true); p += b; } z.push(v.buffer); return p; };
  for (let [name, blob] of l) {
    if (typeof blob === 'string') blob = new Blob(['\ufeff' + blob], {type: 'text/plain;charset=utf-8'});
    const [, v, e = ''] = /^(.*?)(\.\w+)?$/.exec(name); for (let n = 2; da.has(name.toLowerCase()); n++) name = `${v} (${n})${e}`; da.add(name.toLowerCase());
    const u = new Uint8Array(await blob.arrayBuffer()), nb = te.encode(name), c = crc32(u), gleich = [[2, 0x800], [2, 0], [2, um], [2, am], [4, c], [4, u.length], [4, u.length], [2, nb.length], [2, 0]];
    gr += kopf(ende, [[4, 0x02014b50], [2, 20], [2, 20], ...gleich, [2, 0], [2, 0], [2, 0], [4, 0], [4, pos]]) + nb.length; ende.push(nb);
    pos += kopf(teile, [[4, 0x04034b50], [2, 20], ...gleich]) + nb.length + u.length; teile.push(nb, blob);
  }
  kopf(ende, [[4, 0x06054b50], [2, 0], [2, 0], [2, l.length], [2, l.length], [4, gr], [4, pos], [2, 0]]); return new Blob([...teile, ...ende], {type: 'application/zip'});
}
export const skript = (src, da) => da && window[da] ? Promise.resolve(window[da]) : new Promise((ok, err) => { const s = document.createElement('script'); s.src = src; s.onload = () => ok(da && window[da]); s.onerror = () => err(new Error('Datei nicht geladen: ' + src)); document.head.appendChild(s); });

// ---------- Speicher des Geräts (ein Präfix, damit nichts mit anderen Seiten der gleichen Adresse zusammenstösst) ----------
export const ls = {roh: k => { try { return localStorage.getItem(k); } catch(e){ return null; } },
  get: k => ls.roh('b1:' + k), set: (k, v) => { try { v == null ? localStorage.removeItem('b1:' + k) : localStorage.setItem('b1:' + k, v); } catch(e){} }};

/** Schrift auf farbigem Grund: schwarz oder weiss, je nachdem was besser lesbar ist (WCAG) */
export function aufFarbe(hex){ const n = parseInt(String(hex).slice(1), 16), k = [n >> 16 & 255, n >> 8 & 255, n & 255].map(c => { c /= 255; return c <= .03928 ? c / 12.92 : ((c + .055) / 1.055) ** 2.4; }); const L = .2126 * k[0] + .7152 * k[1] + .0722 * k[2]; return 1.05 / (L + .05) >= (L + .05) / .06 ? '#ffffff' : '#111518'; }
export const mische = (a, b, t) => { const x = parseInt(a.slice(1), 16), y = parseInt(b.slice(1), 16); return '#' + [16, 8, 0].map(s => Math.round((x >> s & 255) * (1 - t) + (y >> s & 255) * t).toString(16).padStart(2, '0')).join(''); };

/** Farbsatz des Betriebs: Fläche, Text darauf, dunklere Stufe, helle Fläche und eine Textfarbe, die auf dem Grund lesbar bleibt */
export function farbsatz(a, dunkel){
  const auf = aufFarbe(a); let t = a; for (let i = 0; i < 12; i++) { const g = aufFarbe(t) === '#ffffff'; if (dunkel ? !g : g) break; t = mische(t, dunkel ? '#ffffff' : '#000000', .14); } if (dunkel) t = mische(t, '#ffffff', .25);
  return {'--f': a, '--auf-f': auf, '--f-tief': mische(a, auf === '#ffffff' ? '#000000' : '#ffffff', .18), '--f-hell': mische(a, dunkel ? '#15191b' : '#ffffff', dunkel ? .72 : .89), '--f-text': t};
}
/** Kurzer Vergleichswert eines Textes (nicht für Geheimnisse) */
export function kurzwert(t){ let a = 0xdeadbeef, b = 0x41c6ce57; for (let i = 0; i < t.length; i++) { const c = t.charCodeAt(i); a = Math.imul(a ^ c, 2654435761); b = Math.imul(b ^ c, 1597334677); } a = Math.imul(a ^ (a >>> 16), 2246822507) ^ Math.imul(b ^ (b >>> 13), 3266489909); b = Math.imul(b ^ (b >>> 16), 2246822507) ^ Math.imul(a ^ (a >>> 13), 3266489909); return (4294967296 * (2097151 & b) + (a >>> 0)).toString(36); }

// ---------- Passwort: gespeichert wird nur der Hash ----------
export const pwHash = async (pw, salt) => { const k = await crypto.subtle.importKey('raw', new TextEncoder().encode(pw), 'PBKDF2', false, ['deriveBits']), b = await crypto.subtle.deriveBits({name: 'PBKDF2', hash: 'SHA-256', salt: new TextEncoder().encode(salt), iterations: 200000}, k, 256); return [...new Uint8Array(b)].map(x => x.toString(16).padStart(2, '0')).join(''); };
export const pwSetzen = async pw => { const salt = neueId() + neueId(); return {salt, hash: await pwHash(pw, salt)}; };
