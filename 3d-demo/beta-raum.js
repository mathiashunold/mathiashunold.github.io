/* Raumaufmass mit Höhen (Beta, Etappe 2, Wunsch Mathias 29.11.2026) – Modul der Beta-Oberfläche (beta.js lädt es).
   Freie Raumform: Wände der Reihe nach (Länge + Innenwinkel am Ende), der Grundriss wird daraus gezeichnet («Schildkröte»:
   Wand entlang gehen, an der Ecke um 180° − Innenwinkel nach rechts drehen; Uhrzeigersinn, y nach unten). Keine Diagonalen.
   Höhen an jeder Ecke + Mitte + weitere Punkte (ab Fertigboden oder Meterriss), Öffnungen, Installationen, Dachschräge je Wand
   (Kniestock + Neigung), Fotos, Notiz, Bosch GLM (glm.js), Rechnen (2400+35-12), Abschliessen, PDF (Druckansicht), DXF für CAD+T.
   Speichern: sofort lokal (localStorage raum-<nr>, raum-index; Fotos in IndexedDB «raumaufmass»), dann Branch kontrolle:
   raum/<nr>.json {v, nr, titel, kunde, raeume:{id:{…, zeit}}}, raum/index.json {auftraege:[{nr,titel,kunde,raeume,fertig,zeit}]},
   Fotos raum/<nr>/<raum>-<foto>.jpg. Zusammenführen je Raum nach «zeit». */
(function(){
'use strict';
const B = window.BETA, H = B.h, {$, $$, esc, ls, mz, toast, modal, modalZu, kurz, jetztIso, neueId, PFEIL} = H;
const W = () => H.W();

const FORMEN = {
  rechteck:{name:'Rechteck', winkel:[90, 90, 90, 90], skizze:[4000, 3000, 4000, 3000]},
  l:{name:'L-Form', winkel:[90, 90, 270, 90, 90, 90], skizze:[4200, 1800, 1700, 1600, 2500, 3400]},
  u:{name:'U-Form', winkel:[90, 90, 90, 90, 270, 270, 90, 90], skizze:[4500, 3500, 1500, 1500, 1500, 1500, 1500, 3500]},
};
const FORM_BILD = {
  rechteck:'<svg width="40" height="32" viewBox="0 0 40 32" fill="none" stroke="currentColor" stroke-width="2"><path d="M4 4h32v24H4z"/></svg>',
  l:'<svg width="40" height="32" viewBox="0 0 40 32" fill="none" stroke="currentColor" stroke-width="2"><path d="M4 4h32v13H22v11H4z"/></svg>',
  u:'<svg width="40" height="32" viewBox="0 0 40 32" fill="none" stroke="currentColor" stroke-width="2"><path d="M4 4h32v24h-9V15H13v13H4z"/></svg>',
};
const OEFF = {fenster:['Fenster', 'F', '#39699a'], tuer:['Tür', 'T', '#8a5a2b'], durchgang:['Durchgang', 'D', '#6b645a'], heizkoerper:['Heizkörper', 'HK', '#c2412f'], nische:['Nische', 'N', '#6b645a']};
const INST = {wasser_k:['Wasser kalt', 'WK', '#2f7fd0'], wasser_w:['Wasser warm', 'WW', '#d04a2f'], abwasser:['Abwasser', 'AW', '#7a6a55'], strom:['Strom 230 V', 'S', '#c99a12'],
  strom400:['Strom 400 V', 'S4', '#b0750c'], abluft:['Abluft', 'L', '#4a8436'], gas:['Gas', 'G', '#8a3fb0'], daten:['Daten/Netz', 'DN', '#39699a']};
const buchstabe = i => i < 26 ? String.fromCharCode(65 + i) : 'W' + (i + 1);
// Wert eines Feldes: Zahl oder einfache Rechnung «2400+35-12» (Komma erlaubt)
function wert(s){
  s = String(s ?? '').replace(/\s/g, '').replace(/,/g, '.').replace(/−/g, '-');
  if (!s || !/^[-+]?\d+(\.\d+)?([-+]\d+(\.\d+)?)*$/.test(s)) return null;
  return Math.round((s.match(/[-+]?\d+(\.\d+)?/g) || []).reduce((a, b) => a + parseFloat(b), 0) * 10) / 10;
}
const zahl = v => v == null ? '–' : String(v).replace('.', ',');

// ---------- Daten ----------
const daten = {};
let index = ls.json('raum-index', {v:1, auftraege:[]});
const geholt = {};
function auftragDaten(nr){ return daten[nr] || (daten[nr] = ls.json('raum-' + nr, null) || {v:1, nr, titel:'', kunde:'', raeume:{}, zeit:''}); }
function mischeAuftrag(a, b){
  const m = {v:1, nr:(b && b.nr) || (a && a.nr), titel:(b && b.titel) || (a && a.titel) || '', kunde:(b && b.kunde) || (a && a.kunde) || '', raeume:{}, zeit:''};
  for (const q of [a, b]) for (const [id, r] of Object.entries((q && q.raeume) || {})) if (!m.raeume[id] || String(r.zeit || '') > String(m.raeume[id].zeit || '')) m.raeume[id] = r;
  m.zeit = [a && a.zeit, b && b.zeit].filter(Boolean).sort().pop() || '';
  return m;
}
function mischeIndex(a, b){ const m = {}; for (const q of [a, b]) for (const x of (q && q.auftraege) || []) if (x && x.nr && (!m[x.nr] || String(x.zeit || '') > String(m[x.nr].zeit || ''))) m[x.nr] = x; return {v:1, auftraege:Object.values(m)}; }
const raeume = nr => Object.values(auftragDaten(nr).raeume).filter(r => !r.weg).sort((a, b) => String(a.erstellt).localeCompare(String(b.erstellt)));
function indexNachfuehren(nr){
  const d = auftragDaten(nr), rs = raeume(nr);
  index = mischeIndex(index, {auftraege:[{nr, titel:d.titel, kunde:d.kunde, raeume:rs.length, fertig:rs.filter(r => r.fertig).length, zeit:jetztIso()}]});
  ls.set('raum-index', JSON.stringify(index));
}
let STATUS = '';
function status(t){ STATUS = t; const el = $('#r-status'); if (el) el.textContent = t; }
const timer = {};
function speichern(nr){
  const d = auftragDaten(nr); d.zeit = jetztIso();
  ls.set('raum-' + nr, JSON.stringify(d)); indexNachfuehren(nr);
  status('Auf dem Gerät gespeichert ' + kurz(d.zeit));
  clearTimeout(timer[nr]); timer[nr] = setTimeout(() => hochladen(nr), 1500);
}
const offen = () => ls.json('raum-offen', []);
async function hochladen(nr){
  const liste = new Set(offen()); liste.add(nr); ls.set('raum-offen', JSON.stringify([...liste]));
  if (!H.repoBereit()) { status('Auf dem Gerät gespeichert – für alle Geräte: Verwaltung → Gerät freischalten'); return; }
  if (!navigator.onLine) { status('Offline – auf dem Gerät gespeichert, wird bei Netz hochgeladen'); return; }
  try {
    await fotosHochladen();
    for (const n of [...liste]) {
      const neu = await H.kontrolleSchreiben(`raum/${n}.json`, auftragDaten(n), mischeAuftrag, `Raumaufmass ${n}`);
      daten[n] = mischeAuftrag(neu, auftragDaten(n)); ls.set('raum-' + n, JSON.stringify(daten[n]));
      liste.delete(n); ls.set('raum-offen', JSON.stringify([...liste]));
    }
    index = await H.kontrolleSchreiben('raum/index.json', index, mischeIndex, 'Raumaufmass: Auftragsliste'); ls.set('raum-index', JSON.stringify(index));
    status('Im System gespeichert ' + kurz(jetztIso()));
  } catch(e){ status('Hochladen fehlgeschlagen (' + e.message + ') – auf dem Gerät gespeichert'); }
}
addEventListener('online', () => { const o = offen(); if (o.length) hochladen(o[0]); });
async function fernHolen(nr){
  if (geholt[nr] || !H.repoBereit() || !navigator.onLine) return;
  geholt[nr] = true;
  try { const f = await W().holeKontrolle(`raum/${nr}.json`); if (f.d) { daten[nr] = mischeAuftrag(f.d, auftragDaten(nr)); ls.set('raum-' + nr, JSON.stringify(daten[nr])); H.render(); } } catch(e){}
}
async function indexHolen(){
  try { const f = await W().holeKontrolle('raum/index.json'); if (f.d) { index = mischeIndex(f.d, index); ls.set('raum-index', JSON.stringify(index)); } } catch(e){}
}
// ---------- Fotos (zuerst im Gerät, dann ins Repo) ----------
function idb(){ return new Promise((ok, nein) => { const q = indexedDB.open('raumaufmass', 1); q.onupgradeneeded = () => q.result.createObjectStore('fotos'); q.onsuccess = () => ok(q.result); q.onerror = () => nein(q.error); }); }
async function idbPut(k, v){ const db = await idb(); return new Promise((ok, nein) => { const tx = db.transaction('fotos', 'readwrite'); tx.objectStore('fotos').put(v, k); tx.oncomplete = () => ok(); tx.onerror = () => nein(tx.error); }); }
async function idbGet(k){ const db = await idb(); return new Promise((ok, nein) => { const q = db.transaction('fotos').objectStore('fotos').get(k); q.onsuccess = () => ok(q.result); q.onerror = () => nein(q.error); }); }
async function fotosHochladen(){
  const liste = ls.json('raum-fotos-offen', []);
  for (const pfad of liste.slice()) {
    const blob = await idbGet(pfad).catch(() => null);
    if (blob) await H.dateiSchreiben(pfad, blob, 'Raumaufmass: Foto');
    liste.splice(liste.indexOf(pfad), 1); ls.set('raum-fotos-offen', JSON.stringify(liste));
  }
}
const fotoUrls = {};
async function fotoUrl(pfad){
  if (fotoUrls[pfad]) return fotoUrls[pfad];
  const b = await idbGet(pfad).catch(() => null);
  if (b) return fotoUrls[pfad] = URL.createObjectURL(b);
  return fotoUrls[pfad] = await H.fotoUrl(pfad);
}

// ---------- Geometrie ----------
function geometrie(r){
  const n = r.waende.length; let x = 0, y = 0, th = 0, skizze = false;
  const P = [{x:0, y:0}];
  r.waende.forEach((w, i) => {
    let L = wert(w.l); if (!(L > 0)) { L = (r.skizze && r.skizze[i]) || 3000; skizze = true; }
    x += L * Math.cos(th); y += L * Math.sin(th); P.push({x, y});
    const a = wert(w.w); th += (180 - (a > 0 ? a : 90)) * Math.PI / 180;
  });
  const ende = P[n], fehler = Math.hypot(ende.x, ende.y);
  const winkelSumme = r.waende.reduce((s, w) => s + (wert(w.w) > 0 ? wert(w.w) : 90), 0);
  return {P:P.slice(0, n), ende, fehler, skizze, winkelSumme, soll:(n - 2) * 180, n};
}
const ecke = (g, i) => g.P[((i % g.n) + g.n) % g.n];
const wandEnde = (g, i) => i === g.n - 1 ? g.ende : g.P[i + 1];
function richtung(g, i){ const a = g.P[i], b = wandEnde(g, i), L = Math.hypot(b.x - a.x, b.y - a.y) || 1; return {dx:(b.x - a.x) / L, dy:(b.y - a.y) / L, L}; }
function innen(pt, P){ let c = false; for (let i = 0, j = P.length - 1; i < P.length; j = i++) { if ((P[i].y > pt.y) !== (P[j].y > pt.y) && pt.x < (P[j].x - P[i].x) * (pt.y - P[i].y) / (P[j].y - P[i].y) + P[i].x) c = !c; } return c; }
function schwerpunkt(P){ let a = 0, cx = 0, cy = 0; for (let i = 0; i < P.length; i++) { const p = P[i], q = P[(i + 1) % P.length], f = p.x * q.y - q.x * p.y; a += f; cx += (p.x + q.x) * f; cy += (p.y + q.y) * f; }
  if (Math.abs(a) < 1e-6) return {x:P.reduce((s, p) => s + p.x, 0) / P.length, y:P.reduce((s, p) => s + p.y, 0) / P.length}; return {x:cx / (3 * a), y:cy / (3 * a)}; }
function hoehen(r){ return [...r.hoehen.ecken.map(wert), wert(r.hoehen.mitte)].filter(v => v > 0); }      // Raumhöhe: Ecken + Mitte
const zusatz = r => (r.hoehen.weitere || []).map(h => ({name:h.name || 'Punkt', v:wert(h.v)})).filter(h => h.v > 0);   // Unterzug, Sturz …

// ---------- Hinweise ----------
function hinweise(r){
  const g = geometrie(r), h = [], alle = r.waende.every(w => wert(w.l) > 0);
  if (!alle) h.push(['warn', `${r.waende.filter(w => !(wert(w.l) > 0)).length} Wandlänge(n) fehlen – Grundriss ist eine Skizze.`]);
  else if (g.fehler > 10) h.push(['warn', `Grundriss schliesst nicht: ${Math.round(g.fehler)} mm Differenz – Länge oder Winkel prüfen.`]);
  else h.push(['gut', `Grundriss schliesst (${Math.round(g.fehler)} mm).`]);
  if (Math.abs(g.winkelSumme - g.soll) > .5) h.push(['warn', `Winkelsumme ${zahl(g.winkelSumme)}° statt ${g.soll}° für ${g.n} Ecken.`]);
  const hs = hoehen(r);
  if (hs.length >= 2) { const d = Math.max(...hs) - Math.min(...hs); h.push([d >= 10 ? 'warn' : 'gut', `Raumhöhe ${zahl(Math.min(...hs))}–${zahl(Math.max(...hs))} mm: ${zahl(Math.round(d * 10) / 10)} mm Unterschied${d >= 10 ? ' – bei Möbeln bis zur Decke Passleiste oder Kranz vorsehen.' : '.'}`]); }
  else h.push(['warn', 'Noch keine oder nur eine Raumhöhe erfasst.']);
  const zs = zusatz(r); if (zs.length) { const t = zs.reduce((a, b) => b.v < a.v ? b : a); h.push(['info', `Tiefster weiterer Punkt: ${t.name} ${zahl(t.v)} mm.`]); }
  const hmin = hs.length ? Math.min(...hs) : null;
  r.oeffnungen.forEach((o, k) => {
    const L = wert((r.waende[o.wand] || {}).l), ab = wert(o.ab), br = wert(o.breite), bru = wert(o.bruestung), ho = wert(o.hoehe), nm = `${OEFF[o.art][1]}${k + 1}`;
    if (L > 0 && ab != null && br > 0 && ab + br > L + 1) h.push(['warn', `${nm} (${OEFF[o.art][0]}) ragt über Wand ${buchstabe(+o.wand)} hinaus (${zahl(ab + br)} > ${zahl(L)} mm).`]);
    if (hmin && ho > 0 && (bru || 0) + ho > hmin) h.push(['warn', `${nm}: Brüstung + Höhe ${zahl((bru || 0) + ho)} mm höher als der Raum (${zahl(hmin)} mm).`]);
  });
  r.waende.forEach((w, i) => { if (w.schraege && !(wert(w.kniestock) > 0 && wert(w.neigung) > 0)) h.push(['warn', `Dachschräge an Wand ${buchstabe(i)}: Kniestock und Neigung fehlen.`]); });
  return h;
}

// ---------- Grundriss (SVG) ----------
function planSvg(r, opt){
  opt = opt || {};
  const g = geometrie(r), pts = [...g.P, g.ende];
  const xs = pts.map(p => p.x), ys = pts.map(p => p.y), minx = Math.min(...xs), maxx = Math.max(...xs), miny = Math.min(...ys), maxy = Math.max(...ys);
  const eng = innerWidth < 700, BW = eng ? 470 : 640, BH = eng ? 390 : 500, RAND = eng ? 64 : 78, s = Math.min((BW - 2 * RAND) / Math.max(maxx - minx, 1), (BH - 2 * RAND) / Math.max(maxy - miny, 1));
  const ox = RAND - minx * s + ((BW - 2 * RAND) - (maxx - minx) * s) / 2, oy = RAND - miny * s + ((BH - 2 * RAND) - (maxy - miny) * s) / 2;
  const X = p => ox + p.x * s, Y = p => oy + p.y * s, at = (p, dx, dy, d) => ({x:p.x + dx * d, y:p.y + dy * d});
  let o = `<svg viewBox="0 0 ${BW} ${BH}" role="img" aria-label="Grundriss ${esc(r.name)}">`;
  const poly = g.P.map(p => X(p) + ',' + Y(p)).join(' ');
  if (!(g.fehler > 10) || g.skizze) o += `<polygon class="rp-flaeche" points="${poly}"/>`;
  const hmax = Math.max(2500, ...hoehen(r));
  // Wände, Dachschräge, Masse
  r.waende.forEach((w, i) => {
    const a = g.P[i], b = wandEnde(g, i), d = richtung(g, i), nx = -d.dy, ny = d.dx;   // nx/ny = nach innen
    const L = wert(w.l), aktiv = opt.aktiv === 'waende.' + i;
    o += `<line class="rp-wand ${L > 0 ? '' : 'skizze'} ${aktiv ? 'aktiv' : ''}" x1="${X(a)}" y1="${Y(a)}" x2="${X(b)}" y2="${Y(b)}"/>`;
    if (w.schraege) {
      const kn = wert(w.kniestock), ng = wert(w.neigung), dist = (kn > 0 && ng > 0 && ng < 89) ? Math.max(0, (hmax - kn) / Math.tan(ng * Math.PI / 180)) : 600;
      const a2 = at(a, nx, ny, dist), b2 = at(b, nx, ny, dist);
      o += `<line class="rp-schraege" x1="${X(a2)}" y1="${Y(a2)}" x2="${X(b2)}" y2="${Y(b2)}"/>`;
      const m2 = at({x:a2.x + (b2.x - a2.x) * .3, y:a2.y + (b2.y - a2.y) * .3}, nx, ny, 14 / s);   // Beschriftung bei 30 %, damit sie die Raummitte (HM) nicht verdeckt
      o += `<text class="rp-tx klein" x="${X(m2)}" y="${Y(m2) + 4}" text-anchor="middle">Schräge ${kn > 0 ? 'Kn ' + zahl(kn) : ''}${ng > 0 ? ' · ' + zahl(ng) + '°' : ''}</text>`;
    }
    const lt = L > 0 ? zahl(L) : '?', tw = lt.length * 6.8, ax = Math.abs(d.dx), ay = Math.abs(d.dy);
    const m = {x:(a.x + b.x) / 2, y:(a.y + b.y) / 2}, mt = at(m, -nx, -ny, (12 + ay * tw / 2 + ax * 8) / s), mk = at(mt, -d.dx, -d.dy, (ax * (tw / 2 + 15) + ay * 20) / s);
    o += `<g class="rp-mk ${aktiv ? 'aktiv' : ''}"><circle cx="${X(mk)}" cy="${Y(mk)}" r="11"/><text x="${X(mk)}" y="${Y(mk) + 4.5}" text-anchor="middle">${buchstabe(i)}</text></g>`;
    o += `<text class="rp-tx" x="${X(mt)}" y="${Y(mt) + 4}" text-anchor="middle">${lt}</text>`;
  });
  if (!g.skizze && g.fehler > 10) o += `<line class="rp-luecke" x1="${X(g.ende)}" y1="${Y(g.ende)}" x2="${X(g.P[0])}" y2="${Y(g.P[0])}"/>`;
  // Öffnungen
  r.oeffnungen.forEach((op, k) => {
    const i = +op.wand; if (!(i >= 0 && i < g.n)) return;
    const d = richtung(g, i), a = g.P[i], ab = wert(op.ab), br = wert(op.breite); if (ab == null || !(br > 0)) return;
    const p1 = at(a, d.dx, d.dy, ab), p2 = at(a, d.dx, d.dy, ab + br), [nm, kurzz, farbe] = OEFF[op.art];
    if (op.art === 'heizkoerper') {
      const q1 = at(p1, -d.dy, d.dx, 80), q2 = at(p2, -d.dy, d.dx, 80);
      o += `<polygon class="rp-hk" style="stroke:${farbe}" points="${X(p1)},${Y(p1)} ${X(p2)},${Y(p2)} ${X(q2)},${Y(q2)} ${X(q1)},${Y(q1)}"/>`;
    } else o += `<line class="rp-oeff" style="stroke:${farbe}" x1="${X(p1)}" y1="${Y(p1)}" x2="${X(p2)}" y2="${Y(p2)}"/>`;
    if (op.art === 'tuer') { const rr = br * s, q = at(p1, -d.dy, d.dx, br);     // Türblatt nach innen, Band an p1
      o += `<line class="rp-bogen" x1="${X(p1)}" y1="${Y(p1)}" x2="${X(q)}" y2="${Y(q)}"/><path class="rp-bogen" d="M${X(p2)} ${Y(p2)} A ${rr} ${rr} 0 0 1 ${X(q)} ${Y(q)}"/>`; }
    const lb = at({x:(p1.x + p2.x) / 2, y:(p1.y + p2.y) / 2}, d.dy, -d.dx, 16 / s);
    o += `<text class="rp-tx klein" x="${X(lb)}" y="${Y(lb) + 4}" text-anchor="middle" style="fill:${farbe}">${kurzz}${k + 1}</text>`;
  });
  // Installationen
  r.installationen.forEach((it, k) => {
    const i = +it.wand; if (!(i >= 0 && i < g.n)) return;
    const d = richtung(g, i), ab = wert(it.ab); if (ab == null) return;
    const p = at(at(g.P[i], d.dx, d.dy, ab), -d.dy, d.dx, 22 / s), [nm, kurzz, farbe] = INST[it.art];
    o += `<g class="rp-inst"><circle cx="${X(p)}" cy="${Y(p)}" r="10" style="fill:${farbe}"/><text x="${X(p)}" y="${Y(p) + 3.5}" text-anchor="middle">${kurzz}</text></g>`;
  });
  // Ecken und Höhen
  g.P.forEach((p, i) => {
    const dIn = richtung(g, (i - 1 + g.n) % g.n), dOut = richtung(g, i);
    let vx = (-dIn.dy) + (-dOut.dy), vy = dIn.dx + dOut.dx; const l = Math.hypot(vx, vy) || 1; vx /= l; vy /= l;
    let q = at(p, vx, vy, 34 / s); if (!innen(q, g.P)) { vx = -vx; vy = -vy; q = at(p, vx, vy, 34 / s); }
    const nr = at(p, -vx, -vy, 14 / s), hv = wert(r.hoehen.ecken[i]), aktiv = opt.aktiv === 'hoehen.ecken.' + i;
    o += `<text class="rp-tx ecke" x="${X(nr)}" y="${Y(nr) + 4}" text-anchor="middle">${i + 1}</text>`;
    o += `<g class="rp-hk2 ${aktiv ? 'aktiv' : ''} ${hv > 0 ? '' : 'leer'}"><rect x="${X(q) - 17}" y="${Y(q) - 10}" width="34" height="20"/><text x="${X(q)}" y="${Y(q) + 4.5}" text-anchor="middle">H${i + 1}</text></g>`;
  });
  const c = schwerpunkt(g.P), hm = wert(r.hoehen.mitte);
  o += `<g class="rp-hk2 ${opt.aktiv === 'hoehen.mitte' ? 'aktiv' : ''} ${hm > 0 ? '' : 'leer'}"><rect x="${X(c) - 17}" y="${Y(c) - 10}" width="34" height="20"/><text x="${X(c)}" y="${Y(c) + 4.5}" text-anchor="middle">HM</text></g>`;
  o += `<text class="rp-tx" x="${BW / 2}" y="${BH - 10}" text-anchor="middle">${esc(r.name)}${r.geschoss ? ' · ' + esc(r.geschoss) : ''} · Grundriss${g.skizze ? ' (Skizze – Masse fehlen)' : ''} · H = Raumhöhe ab ${r.bezug === 'mr' ? 'Meterriss' : 'Fertigboden'}</text>`;
  return o + '</svg>';
}

// ---------- Seiten ----------
let AKT = {nr:null, rid:null, feld:null};
const raumVon = (nr, rid) => auftragDaten(nr).raeume[rid];
function seiteRaum(args){
  const nr = args[0], rid = args[1];
  if (!nr) return seiteWahl();
  const a = H.auftrag(nr), d = auftragDaten(nr);
  if (!d.titel && a.titel) { d.titel = a.titel; d.kunde = a.kunde; }
  fernHolen(nr);
  if (rid) return seiteEditor(nr, rid);
  const rs = raeume(nr);
  $('#b-app').innerHTML = `<div class="bw">
  ${H.seitenkopf('Raumaufmass · Auftrag ' + esc(nr), esc(a.titel || d.titel || 'Räume'), `<button class="knopf" type="button" data-a="r-neu" data-nr="${esc(nr)}">+ Raum</button>${rs.length ? `<button class="knopf leer" type="button" data-a="r-pdf-alle" data-nr="${esc(nr)}">PDF alle Räume</button><button class="knopf leer" type="button" data-a="r-dxf-alle" data-nr="${esc(nr)}">DXF alle Räume</button>` : ''}`,
    `<a href="#/aufmass">Aufmass</a> / <a href="#/auftrag/${esc(encodeURIComponent(nr))}">${esc(nr)}</a> / Räume`, a.kunde ? `<span>${esc(a.kunde)}</span>` : '')}
  ${H.keinRepoHinweis()}
  <div class="raster r3">${rs.map(r => { const g = geometrie(r), hs = hoehen(r);
    return `<a class="karte klickbar" href="#/raum/${esc(encodeURIComponent(nr))}/${esc(r.id)}" style="color:inherit">
      <div class="zwischen"><span class="titel" style="font-size:22px;color:var(--b-stark)">${esc(r.name)}</span>${r.fertig ? '<span class="bchip gut">abgeschlossen</span>' : '<span class="bchip pruefen">in Arbeit</span>'}</div>
      <div class="klein matt">${esc(r.geschoss || '')}${r.geschoss ? ' · ' : ''}${mz(g.n, 'Wand', 'Wände')} · ${mz(hs.length, 'Höhe', 'Höhen')} · ${mz(r.oeffnungen.length, 'Öffnung', 'Öffnungen')} · ${mz(r.installationen.length, 'Installation', 'Installationen')}</div>
      <div class="r-mini">${planSvg(r)}</div></a>`; }).join('') || '<div class="leerhinweis">Noch keine Räume. Oben «+ Raum».</div>'}</div>
  <p class="klein matt" style="margin-top:14px" id="r-status">${esc(STATUS)}</p></div>`;
}
function seiteWahl(){
  const idx = {}; (index.auftraege || []).forEach(x => { idx[x.nr] = x; });
  const liste = H.auftraege().filter(a => !a.archiv);
  $('#b-app').innerHTML = `<div class="bw">
  ${H.seitenkopf('Aufmass', 'Raumaufmass', '<button class="knopf" type="button" data-a="r-auftrag-neu">+ Aufmass-Auftrag</button>', '<a href="#/aufmass">Aufmass</a> / Raum')}
  <p class="matt">Auftrag wählen – oder einen neuen Aufmass-Auftrag anlegen (ohne Plan).</p>
  <div class="tw"><table class="tabelle mkarten"><thead><tr><th>Nr.</th><th>Objekt</th><th>Räume</th><th></th></tr></thead><tbody>
    ${liste.map(a => { const x = idx[a.nr] || a.ra; return `<tr class="klickbar" data-href="#/raum/${esc(encodeURIComponent(a.nr))}"><td class="tnr">${esc(a.nr)}</td><td class="m-haupt">${esc(a.titel || '–')}<div class="sehrklein matt">${esc(a.kunde || '')}</div></td>
      <td class="m-leer">${x ? `<span class="bchip">${esc(mz(x.raeume, 'Raum', 'Räume'))}${x.fertig ? ', ' + esc(x.fertig) + ' abgeschlossen' : ''}</span>` : '<span class="matt klein">–</span>'}</td><td class="re matt">→</td></tr>`; }).join('') ||
      '<tr><td colspan="4" class="matt" style="text-align:center;padding:28px">Keine aktiven Aufträge.</td></tr>'}
  </tbody></table></div></div>`;
}
function feld(pfad, wertStr, opt){
  opt = opt || {};
  return `<input class="eingabe ${opt.cls || ''}" data-r="${pfad}" ${opt.mass ? 'data-mass="1"' : ''} inputmode="${opt.text ? 'text' : 'decimal'}" value="${esc(wertStr ?? '')}" ${opt.zu ? 'readonly' : ''} placeholder="${opt.ph || ''}" aria-label="${esc(opt.label || pfad)}">`;
}
// Bodenaufbau je Raum (Wunsch Mathias 01.12.): Höhen ab Boden – Schalter «Laser-Höhen minus Bodenaufbau» + Knopf «−Boden» je Höhenfeld
const IST_HOEHE = /^(hoehen\.(ecken\.\d+|mitte|weitere\.\d+\.v)|oeffnungen\.\d+\.bruestung|installationen\.\d+\.hoehe|waende\.\d+\.kniestock)$/;
function bodenKnopf(r, pfad, zu){ const bo = wert(r.boden); return !zu && bo > 0 ? `<button class="textknopf r-boden" type="button" data-a="r-boden" data-p="${pfad}" title="Bodenaufbau ${zahl(bo)} mm abziehen">−Boden</button>` : ''; }
function hole(r, pfad){ return pfad.split('.').reduce((o, k) => o == null ? o : o[k], r); }
function rechnungHinweis(s){ const v = wert(s); return /[+\-−]/.test(String(s || '').slice(1)) && v != null ? `<span class="sehrklein matt">= ${zahl(v)}</span>` : ''; }
function seiteEditor(nr, rid){
  const r = raumVon(nr, rid);
  if (!r || r.weg) { $('#b-app').innerHTML = `<div class="bw"><p>Raum nicht gefunden. <a href="#/raum/${esc(encodeURIComponent(nr))}">Zur Raumliste</a></p></div>`; return; }
  AKT.nr = nr; AKT.rid = rid;
  const zu = !!r.fertig, wSel = i => r.waende.map((_, k) => `<option value="${k}" ${+i === k ? 'selected' : ''}>${buchstabe(k)}</option>`).join('');
  $('#b-app').innerHTML = `<div class="bw">
  ${H.seitenkopf('Raumaufmass · Auftrag ' + esc(nr), esc(r.name),
    zu ? '' : `<button class="knopf leer" type="button" data-a="r-glm">${esc(glmText())}</button>`,
    `<a href="#/aufmass">Aufmass</a> / <a href="#/raum/${esc(encodeURIComponent(nr))}">${esc(nr)}</a> / ${esc(r.name)}`,
    `${r.geschoss ? `<span>${esc(r.geschoss)}</span>` : ''}<span>erfasst von ${esc(r.von || '–')}</span>${zu ? `<span class="bchip gut">abgeschlossen ${esc(kurz(r.fertig.zeit))}</span>` : ''}`)}
  ${zu ? '<div class="hilfebox">Abgeschlossen und gesperrt. «Wieder öffnen», um zu ändern.</div>' : ''}
  <div class="raster r2 r-editor">
    <div class="r-links">
      <div class="karte r-plan" id="r-plan">${planSvg(r, {aktiv:AKT.feld})}</div>
      <div class="zeile klein matt" style="margin-top:8px">
        <span><i class="punkt" style="background:#d84f3f"></i> Wand</span><span><i class="punkt" style="background:var(--b-hinweis)"></i> Höhe</span>
        ${Object.values(OEFF).slice(0, 3).map(x => `<span><i class="punkt" style="background:${x[2]}"></i> ${x[0]}</span>`).join('')}<span>— — Dachschräge</span></div>
      <div id="r-hinweise" style="margin-top:14px">${hinweiseHtml(r)}</div>
      <div class="kfuss">
        <button class="knopf" type="button" data-a="r-fertig">${zu ? 'Wieder öffnen' : 'Abschliessen'}</button>
        <button class="knopf leer" type="button" data-a="r-pdf">PDF</button><button class="knopf leer" type="button" data-a="r-dxf">DXF für CAD+T</button>
        ${zu ? '' : '<button class="knopf leer" type="button" data-a="r-loeschen">Raum löschen</button>'}</div>
      <p class="klein matt" id="r-status" style="margin-top:10px">${esc(STATUS)}</p>
    </div>
    <div>
      <div class="karte"><div class="zwischen"><h4 style="margin:0">Wände (mm) · Winkel am Ende (°)</h4>
        <span class="klein matt">${FORMEN[r.form] ? FORMEN[r.form].name : 'frei'}</span></div>
        <p class="sehrklein matt" style="margin:6px 0 8px">Im Uhrzeigersinn von Ecke 1. Winkel = Innenwinkel an der Ecke am Wandende (90 = rechter Winkel, 270 = Ecke nach innen).</p>
        <table class="r-tab"><thead><tr><th></th><th>Länge</th><th>Winkel</th><th>Schräge</th></tr></thead><tbody>
        ${r.waende.map((w, i) => `<tr><td><span class="r-bst">${buchstabe(i)}</span></td>
          <td>${feld(`waende.${i}.l`, w.l, {mass:true, zu, label:'Wand ' + buchstabe(i)})}${rechnungHinweis(w.l)}</td>
          <td>${feld(`waende.${i}.w`, w.w, {zu, label:'Winkel Ecke ' + ((i + 1) % r.waende.length + 1), cls:'kurz'})}</td>
          <td><label class="umschalter"><input type="checkbox" data-r="waende.${i}.schraege" ${w.schraege ? 'checked' : ''} ${zu ? 'disabled' : ''}> ja</label></td></tr>
          ${w.schraege ? `<tr class="r-unter"><td></td><td><span class="sehrklein matt">Kniestock (mm)</span>${feld(`waende.${i}.kniestock`, w.kniestock, {mass:true, zu, label:'Kniestock Wand ' + buchstabe(i)})}${bodenKnopf(r, `waende.${i}.kniestock`, zu)}</td><td colspan="2"><span class="sehrklein matt">Neigung (°)</span>${feld(`waende.${i}.neigung`, w.neigung, {zu, label:'Neigung Wand ' + buchstabe(i), cls:'kurz'})}</td></tr>` : ''}`).join('')}
        </tbody></table>
        ${zu ? '' : '<div class="kfuss"><button class="knopf klein leer" type="button" data-a="r-wand-plus">+ Wand</button><button class="knopf klein leer" type="button" data-a="r-wand-minus">− letzte Wand</button></div>'}</div>
      <div class="karte" style="margin-top:16px"><h4>Höhen (mm)</h4>
        <div class="wahl2" style="margin-bottom:8px"><label><input type="radio" name="r-bezug" data-r="bezug" value="fb" ${r.bezug !== 'mr' ? 'checked' : ''} ${zu ? 'disabled' : ''}> ab Fertigboden</label>
          <label><input type="radio" name="r-bezug" data-r="bezug" value="mr" ${r.bezug === 'mr' ? 'checked' : ''} ${zu ? 'disabled' : ''}> ab Meterriss</label></div>
        ${r.bezug === 'mr' ? `<div class="r-zeile"><span>Meterriss über Fertigboden</span>${feld('meterriss', r.meterriss, {mass:true, zu, label:'Meterriss'})}</div>` : ''}
        <div class="r-zeile"><span>Bodenaufbau (mm)</span>${feld('boden', r.boden, {zu, label:'Bodenaufbau in mm', ph:'z. B. 120'})}</div>
        ${wert(r.boden) > 0 ? `<label class="umschalter" style="margin:2px 0 8px;display:flex;gap:8px;align-items:center"><input type="checkbox" data-r="bodenAb" ${r.bodenAb ? 'checked' : ''} ${zu ? 'disabled' : ''}> Laser-Höhen minus Bodenaufbau (${zahl(wert(r.boden))} mm)</label>` : ''}
        ${r.hoehen.ecken.map((v, i) => `<div class="r-zeile"><span><span class="r-bst h">H${i + 1}</span> Ecke ${i + 1}</span>${feld(`hoehen.ecken.${i}`, v, {mass:true, zu, label:'Höhe Ecke ' + (i + 1)})}${bodenKnopf(r, `hoehen.ecken.${i}`, zu)}${rechnungHinweis(v)}</div>`).join('')}
        <div class="r-zeile"><span><span class="r-bst h">HM</span> Raummitte</span>${feld('hoehen.mitte', r.hoehen.mitte, {mass:true, zu, label:'Höhe Mitte'})}${bodenKnopf(r, 'hoehen.mitte', zu)}${rechnungHinweis(r.hoehen.mitte)}</div>
        ${(r.hoehen.weitere || []).map((x, k) => `<div class="r-zeile"><span>${feld(`hoehen.weitere.${k}.name`, x.name, {text:true, zu, ph:'Bezeichnung', label:'Bezeichnung Höhenpunkt'})}</span>${feld(`hoehen.weitere.${k}.v`, x.v, {mass:true, zu, label:'Höhe ' + (x.name || 'Punkt')})}${bodenKnopf(r, `hoehen.weitere.${k}.v`, zu)}${rechnungHinweis(x.v)}${zu ? '' : `<button class="textknopf" type="button" data-a="r-weg" data-liste="hoehen.weitere" data-k="${k}" aria-label="Höhenpunkt löschen">✕</button>`}</div>`).join('')}
        ${zu ? '' : '<div class="kfuss"><button class="knopf klein leer" type="button" data-a="r-hoehe-plus">+ Höhenpunkt</button></div>'}</div>
      <div class="karte" style="margin-top:16px"><h4>Öffnungen</h4>
        ${r.oeffnungen.length ? `<table class="r-tab r-liste"><thead><tr><th>Art</th><th>Wand</th><th>ab Ecke</th><th>Breite</th><th>Brüstung</th><th>Höhe</th><th></th></tr></thead><tbody>
        ${r.oeffnungen.map((o, k) => `<tr><td data-l="${OEFF[o.art][1]}${k + 1}"><select class="eingabe" data-r="oeffnungen.${k}.art" ${zu ? 'disabled' : ''}>${Object.entries(OEFF).map(([kk, v]) => `<option value="${kk}" ${o.art === kk ? 'selected' : ''}>${v[0]}</option>`).join('')}</select></td>
          <td data-l="Wand"><select class="eingabe" data-r="oeffnungen.${k}.wand" ${zu ? 'disabled' : ''}>${wSel(o.wand)}</select></td>
          <td data-l="ab Ecke">${feld(`oeffnungen.${k}.ab`, o.ab, {mass:true, zu, label:'ab Ecke'})}</td><td data-l="Breite">${feld(`oeffnungen.${k}.breite`, o.breite, {mass:true, zu, label:'Breite'})}</td>
          <td data-l="Brüstung">${feld(`oeffnungen.${k}.bruestung`, o.bruestung, {mass:true, zu, label:'Brüstung'})}${bodenKnopf(r, `oeffnungen.${k}.bruestung`, zu)}${rechnungHinweis(o.bruestung)}</td><td data-l="Höhe">${feld(`oeffnungen.${k}.hoehe`, o.hoehe, {mass:true, zu, label:'Höhe'})}</td>
          <td class="r-x">${zu ? '' : `<button class="textknopf" type="button" data-a="r-weg" data-liste="oeffnungen" data-k="${k}" aria-label="Öffnung löschen">✕</button>`}</td></tr>`).join('')}</tbody></table>
        <p class="sehrklein matt" style="margin:6px 0 0">ab Ecke = vom Wandanfang (Ecke mit gleicher Nummer wie die Wand) · Brüstung und Höhe ab Bezug · Sturz = Brüstung + Höhe</p>` : '<p class="klein matt">Fenster, Türen, Durchgänge, Heizkörper, Nischen.</p>'}
        ${zu ? '' : '<div class="kfuss"><button class="knopf klein leer" type="button" data-a="r-oeff-plus">+ Öffnung</button></div>'}</div>
      <div class="karte" style="margin-top:16px"><h4>Installationen</h4>
        ${r.installationen.length ? `<table class="r-tab r-liste"><thead><tr><th>Art</th><th>Wand</th><th>ab Ecke</th><th>Höhe</th><th>Notiz</th><th></th></tr></thead><tbody>
        ${r.installationen.map((x, k) => `<tr><td data-l="${INST[x.art][1]}"><select class="eingabe" data-r="installationen.${k}.art" ${zu ? 'disabled' : ''}>${Object.entries(INST).map(([kk, v]) => `<option value="${kk}" ${x.art === kk ? 'selected' : ''}>${v[0]}</option>`).join('')}</select></td>
          <td data-l="Wand"><select class="eingabe" data-r="installationen.${k}.wand" ${zu ? 'disabled' : ''}>${wSel(x.wand)}</select></td>
          <td data-l="ab Ecke">${feld(`installationen.${k}.ab`, x.ab, {mass:true, zu, label:'ab Ecke'})}</td><td data-l="Höhe">${feld(`installationen.${k}.hoehe`, x.hoehe, {mass:true, zu, label:'Höhe ab Bezug'})}${bodenKnopf(r, `installationen.${k}.hoehe`, zu)}${rechnungHinweis(x.hoehe)}</td>
          <td data-l="Notiz" class="r-notiz">${feld(`installationen.${k}.notiz`, x.notiz, {text:true, zu, label:'Notiz'})}</td>
          <td class="r-x">${zu ? '' : `<button class="textknopf" type="button" data-a="r-weg" data-liste="installationen" data-k="${k}" aria-label="Installation löschen">✕</button>`}</td></tr>`).join('')}</tbody></table>` : '<p class="klein matt">Wasser, Abwasser, Strom, Abluft, Gas, Daten – mit Lage und Höhe.</p>'}
        ${zu ? '' : '<div class="kfuss"><button class="knopf klein leer" type="button" data-a="r-inst-plus">+ Installation</button></div>'}</div>
      <div class="karte" style="margin-top:16px"><h4>Fotos und Notiz</h4>
        <div class="fotos" id="r-fotos">${(r.fotos || []).map(p => `<button type="button" class="foto" data-rfoto="${esc(p)}" data-a="r-foto-gross" aria-label="Foto ansehen">…</button>`).join('')}
          ${zu ? '' : '<label class="foto" title="Foto aufnehmen">+ Foto<input type="file" accept="image/*" capture="environment" multiple hidden data-r-foto="1"></label>'}</div>
        <label class="feld" style="margin-top:12px"><span>Notiz</span><textarea data-r="notiz" ${zu ? 'readonly' : ''}>${esc(r.notiz || '')}</textarea></label></div>
    </div>
  </div></div>`;
  $$('[data-rfoto]').forEach(async b => { try { b.style.backgroundImage = `url("${await fotoUrl(b.dataset.rfoto)}")`; b.textContent = ''; } catch(e){ b.textContent = 'Foto'; } });
}
function hinweiseHtml(r){ return hinweise(r).map(([art, t]) => `<div class="hilfebox ${art === 'warn' ? 'warn' : art === 'gut' ? 'gut' : ''}" style="margin:6px 0">${esc(t)}</div>`).join(''); }
function teilNeu(){ const r = raumVon(AKT.nr, AKT.rid); if (!r) return; const p = $('#r-plan'); if (p) p.innerHTML = planSvg(r, {aktiv:AKT.feld}); const h = $('#r-hinweise'); if (h) h.innerHTML = hinweiseHtml(r); }
function setze(r, pfad, v){ const t = pfad.split('.'); let o = r; for (let i = 0; i < t.length - 1; i++) o = o[t[i]]; o[t[t.length - 1]] = v; }
function geaendert(r){ r.zeit = jetztIso(); speichern(AKT.nr); }

// ---------- Neuer Raum ----------
function raumAnlegen(nr, name, geschoss, form){
  const f = FORMEN[form] || FORMEN.rechteck, z = jetztIso(), id = neueId();
  const r = {id, name, geschoss, form, bezug:'fb', meterriss:'', skizze:f.skizze.slice(),
    waende:f.winkel.map(w => ({id:neueId(), l:'', w:String(w), schraege:false, kniestock:'', neigung:''})),
    hoehen:{ecken:f.winkel.map(() => ''), mitte:'', weitere:[]}, oeffnungen:[], installationen:[], fotos:[], notiz:'',
    fertig:null, von:ls.get('beta-name') || '', erstellt:z, zeit:z, weg:false};
  const d = auftragDaten(nr); d.raeume[id] = r;
  const a = H.auftrag(nr); if (a.titel) { d.titel = a.titel; d.kunde = a.kunde; }
  speichern(nr);
  return id;
}

// ---------- PDF (Druckansicht) und DXF ----------
function druckHtml(nr, liste){
  const a = H.auftrag(nr), F = H.firma();
  const tab = (kopf, zeilen) => zeilen.length ? `<table><thead><tr>${kopf.map(k => `<th>${k}</th>`).join('')}</tr></thead><tbody>${zeilen.map(z => `<tr>${z.map(x => `<td>${esc(x)}</td>`).join('')}</tr>`).join('')}</tbody></table>` : '<p class="m">–</p>';
  return `<!doctype html><html lang="de-CH"><head><meta charset="utf-8"><title>Raumaufmass ${esc(nr)}</title><style>
    @page{size:A4;margin:14mm} body{font:10.5pt/1.4 Roboto,Arial,sans-serif;color:#222;margin:0} h1{font:600 18pt Khand,'Arial Narrow',sans-serif;text-transform:uppercase;letter-spacing:.05em;margin:0}
    .kopf{display:flex;justify-content:space-between;align-items:flex-end;border-bottom:2px solid ${F.akzent};padding-bottom:8px;margin-bottom:10px} .kopf img{max-height:40px;max-width:170px}
    .raum{page-break-after:always} .raum:last-child{page-break-after:auto} h2{font:600 14pt Khand,'Arial Narrow',sans-serif;text-transform:uppercase;letter-spacing:.05em;margin:12px 0 4px}
    h3{font-size:10.5pt;margin:10px 0 3px} table{border-collapse:collapse;width:100%;font-size:9.5pt} th,td{border:1px solid #ccc;padding:3px 5px;text-align:left} th{background:#f2efe9}
    .m{color:#777} svg{width:100%;max-height:115mm;border:1px solid #ddd} .fotos img{width:31%;margin:1%;border:1px solid #ccc} .hw{color:#8a5a00}
    .rp-flaeche{fill:#f6f2ea}.rp-wand{stroke:#222;stroke-width:4;stroke-linecap:round}.rp-wand.skizze{stroke-dasharray:8 6;stroke:#888}.rp-luecke{stroke:#d84f3f;stroke-dasharray:4 4;stroke-width:2}
    .rp-mk circle{fill:#d84f3f}.rp-mk text,.rp-hk2 text,.rp-inst text{fill:#fff;font:600 12px Khand,Arial,sans-serif}.rp-hk2 rect{fill:#39699a}.rp-hk2.leer rect{fill:#9db4cc}
    .rp-tx{fill:#333;font:11px Roboto,Arial,sans-serif}.rp-tx.klein{font-size:10px}.rp-tx.ecke{fill:#777;font-weight:600}.rp-oeff{stroke-width:7}.rp-hk{fill:none;stroke-width:2}.rp-bogen{fill:none;stroke:#8a5a2b;stroke-dasharray:3 3}.rp-schraege{stroke:#b0750c;stroke-dasharray:10 5;stroke-width:2}
  </style></head><body>${liste.map(r => { const g = geometrie(r);
    return `<section class="raum"><div class="kopf"><div><h1>Raumaufmass</h1><div>Auftrag ${esc(nr)} · ${esc(a.titel || '')}${a.kunde ? ' · ' + esc(a.kunde) : ''}</div></div><div style="text-align:right"><img data-logo alt=""><div class="m" style="font-size:8.5pt">${esc(F.name)} · ${esc(F.adresse)}</div></div></div>
    <h2>${esc(r.name)}${r.geschoss ? ' · ' + esc(r.geschoss) : ''}</h2><div class="m">Erfasst von ${esc(r.von || '–')} · ${r.fertig ? 'abgeschlossen ' + esc(kurz(r.fertig.zeit)) : 'in Arbeit, Stand ' + esc(kurz(r.zeit))} · Höhen ab ${r.bezug === 'mr' ? 'Meterriss (' + esc(r.meterriss || '?') + ' mm über Fertigboden)' : 'Fertigboden'}</div>
    ${planSvg(r)}
    ${hinweise(r).filter(h => h[0] === 'warn').map(h => `<div class="hw">⚠ ${esc(h[1])}</div>`).join('')}
    <h3>Wände</h3>${tab(['Wand', 'Länge mm', 'Winkel am Ende', 'Dachschräge'], r.waende.map((w, i) => [buchstabe(i), zahl(wert(w.l)), (wert(w.w) || 90) + '°', w.schraege ? `Kniestock ${zahl(wert(w.kniestock))} mm, ${zahl(wert(w.neigung))}°` : '–']))}
    <h3>Höhen</h3>${tab(['Punkt', 'Höhe mm'], [...r.hoehen.ecken.map((v, i) => ['H' + (i + 1) + ' Ecke ' + (i + 1), zahl(wert(v))]), ['HM Raummitte', zahl(wert(r.hoehen.mitte))], ...(r.hoehen.weitere || []).map(x => [x.name || 'Punkt', zahl(wert(x.v))])])}
    <h3>Öffnungen</h3>${tab(['', 'Art', 'Wand', 'ab Ecke', 'Breite', 'Brüstung', 'Höhe', 'Sturz'], r.oeffnungen.map((o, k) => [OEFF[o.art][1] + (k + 1), OEFF[o.art][0], buchstabe(+o.wand), zahl(wert(o.ab)), zahl(wert(o.breite)), zahl(wert(o.bruestung)), zahl(wert(o.hoehe)), wert(o.hoehe) > 0 ? zahl((wert(o.bruestung) || 0) + wert(o.hoehe)) : '–']))}
    <h3>Installationen</h3>${tab(['', 'Art', 'Wand', 'ab Ecke', 'Höhe', 'Notiz'], r.installationen.map(x => [INST[x.art][1], INST[x.art][0], buchstabe(+x.wand), zahl(wert(x.ab)), zahl(wert(x.hoehe)), x.notiz || '']))}
    ${r.notiz ? `<h3>Notiz</h3><p>${esc(r.notiz)}</p>` : ''}
    ${(r.fotos || []).length ? `<h3>Fotos</h3><div class="fotos">${r.fotos.map(p => `<img data-foto="${esc(p)}" alt="">`).join('')}</div>` : ''}
    <div class="m" style="font-size:8.5pt;margin-top:8px">${g.n} Wände · Schliessfehler ${g.skizze ? '–' : Math.round(g.fehler) + ' mm'}</div></section>`; }).join('')}</body></html>`;
}
async function pdf(nr, liste){
  const w = window.open('', '_blank'); if (!w) { toast('Popup blockiert – bitte erlauben.'); return; }
  w.document.write(druckHtml(nr, liste)); w.document.close();
  try {   // Logo als Data-URL (das leere Druckfenster lädt relative Bilder nicht zuverlässig)
    const src = H.logoVon(H.firma(), 'hell'), url = src.startsWith('data:') ? src : await new Promise(async (ok, nein) => {
      const b = await (await fetch(src)).blob(), r = new FileReader(); r.onload = () => ok(r.result); r.onerror = nein; r.readAsDataURL(b); });
    w.document.querySelectorAll('img[data-logo]').forEach(i => { i.src = url; });
  } catch(e){ w.document.querySelectorAll('img[data-logo]').forEach(i => i.remove()); }
  for (const img of w.document.querySelectorAll('img[data-foto]')) { try { img.src = await fotoUrl(img.dataset.foto); } catch(e){ img.remove(); } }
  setTimeout(() => w.print(), 600);
}
// DXF R12 (ASCII, Windows-1252), Einheit mm, y nach oben; Layer RAUM_WAND, RAUM_OEFFNUNG, RAUM_INSTALLATION, RAUM_HOEHE (Punkt mit Z = Höhe), RAUM_SCHRAEGE, RAUM_TEXT
function dxf(nr, liste){
  const z = [], g0 = (...p) => { for (let i = 0; i < p.length; i += 2) z.push(String(p[i]), String(p[i + 1])); };
  const f = v => (Math.round(v * 10) / 10).toFixed(1);
  const linie = (lay, a, b) => g0(0, 'LINE', 8, lay, 10, f(a.x), 20, f(-a.y), 30, '0.0', 11, f(b.x), 21, f(-b.y), 31, '0.0');
  const text = (lay, p, t, hoch) => g0(0, 'TEXT', 8, lay, 10, f(p.x), 20, f(-p.y), 30, '0.0', 40, hoch || 80, 1, t);
  g0(0, 'SECTION', 2, 'HEADER', 9, '$ACADVER', 1, 'AC1009', 9, '$DWGCODEPAGE', 3, 'ANSI_1252', 0, 'ENDSEC');
  g0(0, 'SECTION', 2, 'ENTITIES');
  let versatz = 0;
  liste.forEach(r => {
    const g = geometrie(r), xs = [...g.P, g.ende].map(p => p.x), dx = versatz - Math.min(...xs), V = p => ({x:p.x + dx, y:p.y});
    r.waende.forEach((w, i) => {
      linie('RAUM_WAND', V(g.P[i]), V(wandEnde(g, i)));
      const d = richtung(g, i), m = {x:(g.P[i].x + wandEnde(g, i).x) / 2 - d.dy * 250, y:(g.P[i].y + wandEnde(g, i).y) / 2 + d.dx * 250};
      text('RAUM_TEXT', V(m), `${buchstabe(i)} ${wert(w.l) > 0 ? zahl(wert(w.l)) : '?'}`);
      if (w.schraege) {
        const hmax = Math.max(2500, ...hoehen(r)), kn = wert(w.kniestock), ng = wert(w.neigung), dist = (kn > 0 && ng > 0 && ng < 89) ? (hmax - kn) / Math.tan(ng * Math.PI / 180) : 600;
        const a2 = {x:g.P[i].x - d.dy * dist, y:g.P[i].y + d.dx * dist}, b2 = {x:wandEnde(g, i).x - d.dy * dist, y:wandEnde(g, i).y + d.dx * dist};
        linie('RAUM_SCHRAEGE', V(a2), V(b2)); text('RAUM_SCHRAEGE', V({x:(a2.x + b2.x) / 2, y:(a2.y + b2.y) / 2}), `Schraege Kniestock ${zahl(kn)} ${zahl(ng)} Grad`, 60);
      }
    });
    r.oeffnungen.forEach((o, k) => { const i = +o.wand, d = richtung(g, i), ab = wert(o.ab), br = wert(o.breite); if (!(i >= 0 && i < g.n) || ab == null || !(br > 0)) return;
      const p1 = {x:g.P[i].x + d.dx * ab, y:g.P[i].y + d.dy * ab}, p2 = {x:p1.x + d.dx * br, y:p1.y + d.dy * br};
      linie('RAUM_OEFFNUNG', V(p1), V(p2)); text('RAUM_OEFFNUNG', V({x:(p1.x + p2.x) / 2 - d.dy * 150, y:(p1.y + p2.y) / 2 + d.dx * 150}), `${OEFF[o.art][1]}${k + 1} B${zahl(br)} Br${zahl(wert(o.bruestung))} H${zahl(wert(o.hoehe))}`, 60); });
    r.installationen.forEach(x => { const i = +x.wand, d = richtung(g, i), ab = wert(x.ab); if (!(i >= 0 && i < g.n) || ab == null) return;
      const p = {x:g.P[i].x + d.dx * ab - d.dy * 100, y:g.P[i].y + d.dy * ab + d.dx * 100};
      g0(0, 'CIRCLE', 8, 'RAUM_INSTALLATION', 10, f(V(p).x), 20, f(-p.y), 30, '0.0', 40, 40); text('RAUM_INSTALLATION', V({x:p.x + 60, y:p.y}), `${INST[x.art][1]} H${zahl(wert(x.hoehe))}`, 60); });
    g.P.forEach((p, i) => { const h = wert(r.hoehen.ecken[i]); if (h > 0) { g0(0, 'POINT', 8, 'RAUM_HOEHE', 10, f(V(p).x), 20, f(-p.y), 30, f(h)); text('RAUM_HOEHE', V({x:p.x + 80, y:p.y + 120}), `H${i + 1} ${zahl(h)}`, 60); } });
    const c = schwerpunkt(g.P), hm = wert(r.hoehen.mitte);
    if (hm > 0) { g0(0, 'POINT', 8, 'RAUM_HOEHE', 10, f(V(c).x), 20, f(-c.y), 30, f(hm)); text('RAUM_HOEHE', V({x:c.x + 80, y:c.y}), `HM ${zahl(hm)}`, 60); }
    text('RAUM_TEXT', V({x:c.x, y:c.y + 300}), `${r.name}${r.geschoss ? ' ' + r.geschoss : ''} (Hoehen ab ${r.bezug === 'mr' ? 'Meterriss' : 'FB'})`, 100);
    versatz += Math.max(...xs) - Math.min(...xs) + 2000;
  });
  g0(0, 'ENDSEC', 0, 'EOF');
  const s = z.join('\r\n') + '\r\n', bytes = new Uint8Array(s.length);
  const cp = {'€':0x80, '–':0x96, '—':0x97, '‘':0x91, '’':0x92, '“':0x93, '”':0x94, '…':0x85, '•':0x95};
  for (let i = 0; i < s.length; i++) { const c = s.charCodeAt(i); bytes[i] = c < 256 ? c : (cp[s[i]] || 63); }
  const ascii = t => String(t).replace(/ä/g, 'ae').replace(/ö/g, 'oe').replace(/ü/g, 'ue').replace(/Ä/g, 'Ae').replace(/Ö/g, 'Oe').replace(/Ü/g, 'Ue').replace(/[^\w-]+/g, '_');
  const a = document.createElement('a'); a.href = URL.createObjectURL(new Blob([bytes], {type:'application/octet-stream'}));   // mit application/dxf ignoriert Chrome den Dateinamen
  a.download = `Raumaufmass_${ascii(nr)}${liste.length === 1 ? '_' + ascii(liste[0].name) : ''}.dxf`;
  document.body.appendChild(a); a.click(); a.remove(); setTimeout(() => URL.revokeObjectURL(a.href), 3000);
  toast('DXF gespeichert – in CAD+T als Raumkontur einlesen (Layer RAUM_*).');
}

// ---------- Bosch GLM ----------
function glmLaden(){ return window.GLM ? Promise.resolve() : new Promise((ok, nein) => { const s = document.createElement('script'); s.src = 'glm.js'; s.onload = ok; s.onerror = () => nein(new Error('glm.js nicht geladen')); document.head.appendChild(s); }); }
const glmText = () => window.GLM ? (window.GLM.status === 'ok' ? '● ' : '○ ') + window.GLM.text() : '○ Bosch verbinden';
function glmEinrichten(){
  if (!window.GLM || window.GLM.raumBereit) return;
  window.GLM.raumBereit = true;
  window.GLM.beiStatus = s => {
    const b = document.querySelector('[data-a="r-glm"]'); if (b) b.textContent = glmText();
    if (s === 'fehler' || s === 'keins') { const h = window.GLM.hinweis(); if (h) toast(h); }
  };
  window.GLM.beiWert = v => {
    if (!AKT.nr || !location.hash.startsWith('#/raum/')) return;
    const r = raumVon(AKT.nr, AKT.rid); if (!r || r.fertig) return;
    const el = AKT.feld ? document.querySelector(`[data-r="${AKT.feld}"][data-mass]:not([readonly]):not([disabled])`) : null;   // nur ins angewählte Feld
    if (!el) { toast('Zuerst ein Feld antippen – der Laser schreibt nur ins angewählte Feld.'); return; }
    const mm = Math.round(v), bo = r.bodenAb && wert(r.boden) > 0 && IST_HOEHE.test(el.dataset.r) ? Math.round(wert(r.boden)) : 0;
    el.value = bo ? `${mm}-${bo}` : String(mm); el.dispatchEvent(new Event('input', {bubbles:true}));
    const alle = $$('[data-mass]:not([readonly]):not([disabled])'), i = alle.indexOf(el), n = alle[i + 1];
    if (n) { AKT.feld = n.dataset.r; window.GLM.waehle(n); } else { AKT.feld = null; el.blur(); }   // automatisch zum nächsten Feld (ohne Tastatur)
    toast(bo ? `Gemessen: ${mm} − Boden ${bo} = ${mm - bo} mm` : `Gemessen: ${mm} mm`);
  };
}

// ---------- Anmeldung bei der Beta-Oberfläche ----------
const aktRaum = () => raumVon(AKT.nr, AKT.rid);
B.erweitern({
  seiten:{raum:seiteRaum},
  laden:[indexHolen],
  chips:[a => a.ra ? `<span class="bchip" title="Raumaufmass: ${esc(a.ra.fertig || 0)} von ${esc(mz(a.ra.raeume, 'Raum', 'Räumen'))} abgeschlossen">Raum ${esc(a.ra.fertig || 0)}/${esc(a.ra.raeume ?? 0)} fertig</span>` : ''],
  // Schlüssel je Art: bei Positionen kann das Raumaufmass einem anderen Schlüssel zugeordnet sein (a.keys.ra)
  kacheln:[a => { const k = (a.keys && a.keys.ra) || a.nr; return {titel:'Raumaufmass', reihe:1, modul:'aufmass',
    mehr: a.ra && H.zuKnopf && H.zuKnopf('ra', k) ? () => `<h3>Raumaufmass</h3><div class="kfuss">${H.zuKnopf('ra', k)}</div>` : null,
    status: a.ra ? `${esc(mz(a.ra.raeume, 'Raum', 'Räume'))}${a.ra.fertig ? ', ' + esc(a.ra.fertig) + ' abgeschlossen' : ''}` : '<span class="matt">noch nicht begonnen</span>',
    knopf:`<a class="knopf klein ${a.ra ? '' : 'leer'}" href="#/raum/${esc(encodeURIComponent(k))}">${a.ra ? 'Öffnen' : 'Beginnen'}</a>`}; }],
  aufmassZeilen:[a => { const k = (a.keys && a.keys.ra) || a.nr; return `<li><span style="flex:1"><b>Raumaufmass mit Höhen</b><br><span class="klein matt">${a.ra ? `${esc(mz(a.ra.raeume, 'Raum', 'Räume'))}${a.ra.fertig ? ', ' + esc(a.ra.fertig) + ' abgeschlossen' : ''}` : 'noch nicht begonnen'}</span></span>
    ${a.ra && H.zuKnopf ? H.zuKnopf('ra', k) : ''}<a class="knopf klein ${a.ra ? '' : 'leer'}" href="#/raum/${esc(encodeURIComponent(k))}">${a.ra ? 'Öffnen' : 'Beginnen'}</a></li>`; }],
  aktionen:{
    'r-neu'(el){ modal(`<h3>Neuer Raum</h3><form data-form="r-neu" data-nr="${esc(el.dataset.nr)}">
      <div class="raster r2"><label class="feld"><span>Raum</span><input name="name" required placeholder="z. B. Küche"></label><label class="feld"><span>Geschoss</span><input name="geschoss" placeholder="z. B. EG"></label></div>
      <div class="feld"><span>Raumform</span><div class="wahl2 r-formen">${Object.entries(FORMEN).map(([k, f], i) => `<label><input type="radio" name="form" value="${k}" ${i === 0 ? 'checked' : ''}>${FORM_BILD[k]}<span>${f.name}<br><span class="sehrklein matt">${f.winkel.length} Wände</span></span></label>`).join('')}</div></div>
      <p class="klein matt">Passt keine Form: die ähnlichste wählen – Wände lassen sich danach hinzufügen oder entfernen und Winkel frei ändern (z. B. 135° für eine schräge Ecke).</p>
      <div class="modal-fuss"><button type="button" class="knopf leer" data-a="zu">Abbrechen</button><button class="knopf" type="submit">Anlegen</button></div></form>`); },
    'r-auftrag-neu'(){ modal(`<h3>Neuer Aufmass-Auftrag</h3><form data-form="r-auftrag"><div class="raster r2"><label class="feld"><span>Auftragsnummer</span><input name="nr" required inputmode="numeric"></label>
      <label class="feld"><span>Kunde</span><input name="kunde"></label></div><label class="feld"><span>Objekt</span><input name="titel" placeholder="z. B. Wohnung Seestrasse"></label>
      <div class="modal-fuss"><button type="button" class="knopf leer" data-a="zu">Abbrechen</button><button class="knopf" type="submit">Anlegen</button></div></form>`); },
    'r-wand-plus'(){ const r = aktRaum(); r.waende.push({id:neueId(), l:'', w:'90', schraege:false, kniestock:'', neigung:''}); r.hoehen.ecken.push(''); (r.skizze = r.skizze || []).push(2500); geaendert(r); H.render(); },
    'r-wand-minus'(){ const r = aktRaum(); if (r.waende.length <= 3) { toast('Ein Raum hat mindestens 3 Wände.'); return; }
      const i = r.waende.length - 1, belegt = r.oeffnungen.some(o => +o.wand === i) || r.installationen.some(x => +x.wand === i);
      if ((r.waende[i].l || belegt) && !confirm(`Wand ${buchstabe(i)} entfernen${belegt ? ' (mit Öffnungen/Installationen)' : ''}?`)) return;
      r.waende.pop(); r.hoehen.ecken.pop(); r.oeffnungen = r.oeffnungen.filter(o => +o.wand !== i); r.installationen = r.installationen.filter(x => +x.wand !== i); geaendert(r); H.render(); },
    'r-boden'(el){ const r = aktRaum(); if (!r || r.fertig) return; const bo = wert(r.boden); if (!(bo > 0)) return;
      const t = String(hole(r, el.dataset.p) ?? '').replace(/\s/g, '').replace(/[−–]/g, '-').replace(/[+-]+$/, ''), b = String(bo);
      if (!t) { toast('Zuerst Mass eintragen oder mit dem Laser messen.'); return; }
      if (t.endsWith('-' + b)) { toast('Bodenaufbau ist schon abgezogen.'); return; }
      setze(r, el.dataset.p, t + '-' + b); geaendert(r); H.render(); toast(`${t} − ${zahl(bo)} = ${zahl(wert(t + '-' + b))} mm`); },
    'r-hoehe-plus'(){ const r = aktRaum(); (r.hoehen.weitere = r.hoehen.weitere || []).push({id:neueId(), name:'', v:''}); geaendert(r); H.render(); },
    'r-oeff-plus'(){ const r = aktRaum(); r.oeffnungen.push({id:neueId(), art:'fenster', wand:'0', ab:'', breite:'', bruestung:'', hoehe:''}); geaendert(r); H.render(); },
    'r-inst-plus'(){ const r = aktRaum(); r.installationen.push({id:neueId(), art:'strom', wand:'0', ab:'', hoehe:'', notiz:''}); geaendert(r); H.render(); },
    'r-weg'(el){ const r = aktRaum(), t = el.dataset.liste.split('.'); let o = r; t.forEach(k => { o = o[k]; }); o.splice(+el.dataset.k, 1); geaendert(r); H.render(); },
    'r-fertig'(){ const r = aktRaum();
      if (!r.fertig) { const fehlt = r.waende.filter(w => !(wert(w.l) > 0)).length; if (fehlt && !confirm(`${fehlt} Wandlänge(n) fehlen. Trotzdem abschliessen?`)) return; r.fertig = {zeit:jetztIso(), von:ls.get('beta-name') || ''}; toast('Abgeschlossen und gesperrt.'); }
      else { r.fertig = null; toast('Wieder geöffnet.'); }
      geaendert(r); H.render(); },
    'r-loeschen'(){ const r = aktRaum(); if (!confirm(`Raum «${r.name}» löschen?`)) return; r.weg = true; geaendert(r); location.hash = '#/raum/' + encodeURIComponent(AKT.nr); },
    'r-pdf'(){ pdf(AKT.nr, [aktRaum()]); },
    'r-dxf'(){ dxf(AKT.nr, [aktRaum()]); },
    'r-pdf-alle'(el){ pdf(el.dataset.nr, raeume(el.dataset.nr)); },
    'r-dxf-alle'(el){ dxf(el.dataset.nr, raeume(el.dataset.nr)); },
    async 'r-glm'(){ try { await glmLaden(); glmEinrichten();
      if (!window.GLM.moeglich()) { toast('Bluetooth geht nur mit Chrome auf Android oder am PC – auf dem iPhone nicht.'); return; }
      await window.GLM.verbinden(); } catch(e){ toast('Bosch-Anbindung nicht verfügbar: ' + e.message); } },
    async 'r-foto-gross'(el){ try { window.open(await fotoUrl(el.dataset.rfoto), '_blank', 'noopener'); } catch(e){ toast('Foto nicht geladen.'); } },
  },
  formulare:{
    'r-neu'(f){ const d = Object.fromEntries(new FormData(f).entries()), nr = f.dataset.nr; modalZu();
      const id = raumAnlegen(nr, d.name.trim(), (d.geschoss || '').trim(), d.form); location.hash = `#/raum/${encodeURIComponent(nr)}/${id}`; },
    'r-auftrag'(f){ const d = Object.fromEntries(new FormData(f).entries()), nr = String(d.nr || '').trim().replace(/[^0-9A-Za-z_-]/g, '-').replace(/^-+|-+$/g, '');
      if (!nr) { toast('Bitte eine gültige Auftragsnummer eingeben.'); return; }
      const da = H.auftraege().find(a => a.nr === nr); if (!da || !da.m) W().speichereUeb(nr, {titel:(d.titel || '').trim(), kunde:(d.kunde || '').trim(), archiv:false});
      modalZu(); location.hash = '#/raum/' + encodeURIComponent(nr); },
  },
  eingaben:[ev => {
    const t = ev.target, p = t.dataset && t.dataset.r; if (!p || !AKT.nr || t.type === 'checkbox' || t.type === 'radio' || t.tagName === 'SELECT') return;
    const r = aktRaum(); if (!r || r.fertig) return;
    setze(r, p, t.value); AKT.feld = p; geaendert(r); teilNeu();
  }],
  aenderungen:[ev => {
    const t = ev.target;
    if (t.dataset && t.dataset.rFoto && t.files && t.files.length) {
      const nr = AKT.nr, rid = AKT.rid; if (!raumVon(nr, rid)) return; const dateien = [...t.files]; t.value = '';
      (async () => { for (const datei of dateien) { try {
        const {blob} = await H.bildVerkleinern(datei, 1600, 'image/jpeg', .8); const pfad = `raum/${nr}/${rid}-${neueId()}.jpg`;
        await idbPut(pfad, blob); const l = ls.json('raum-fotos-offen', []); l.push(pfad); ls.set('raum-fotos-offen', JSON.stringify(l));
        const r = raumVon(nr, rid); (r.fotos = r.fotos || []).push(pfad); r.zeit = jetztIso(); speichern(nr);
      } catch(e){ toast('Foto nicht gespeichert: ' + e.message); } } H.render(); toast('Foto gespeichert.'); })();
      return;
    }
    const p = t.dataset && t.dataset.r; if (!p || !AKT.nr) return;
    if (p === 'boden') { setTimeout(() => H.render(), 0); return; }      // Bodenaufbau eingetragen → Schalter und «−Boden»-Knöpfe zeigen (nicht während blur neu zeichnen)
    if (!(t.type === 'checkbox' || t.type === 'radio' || t.tagName === 'SELECT')) return;
    const r = aktRaum(); if (!r || r.fertig) return;
    setze(r, p, t.type === 'checkbox' ? t.checked : t.value); geaendert(r); H.render();
  }],
});
// zuletzt angetipptes Massfeld (für den Bosch-Laser und die Hervorhebung im Plan)
document.addEventListener('focusin', ev => { const p = ev.target && ev.target.dataset && ev.target.dataset.r; if (p && location.hash.startsWith('#/raum/')) { AKT.feld = p; teilNeu(); } });
})();
