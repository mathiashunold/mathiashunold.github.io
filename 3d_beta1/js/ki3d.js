/* Anpassungen am 3D für den Kunden: Türen und Schubladen öffnen, Kanten und Flächen anders zeigen, Leuchten und einfache Teile ergänzen, Licht und Blick einstellen, Auswahl anbieten.
   Rechnet auf dem Gerät und auf dem Server gleich (server/ki-aufgaben.mjs), darum hier ohne Seite, ohne three.js und ohne Importe.
   Ein Vorschlag nennt nur, WAS geschehen soll (Teile, Anschlagseite, Farbe). Drehpunkt, Winkel und Platz rechnet dieses Programm selbst. */

export const HOLZARTEN = {eiche: ['Eiche', '#B48A5C'], esche: ['Esche', '#D9C4A0'], ahorn: ['Ahorn', '#EADBB9'], buche: ['Buche', '#D8A878'], nussbaum: ['Nussbaum', '#6E4C35'], kirschbaum: ['Kirschbaum', '#A5653F'], fichte: ['Fichte/Tanne', '#E2C792'], kiefer: ['Kiefer/Oregon', '#D49C62'],
  laerche: ['Lärche', '#C98F58'], arve: ['Arve', '#DDBE8D'], ulme: ['Ulme', '#A57B55'], teak: ['Teak', '#9C6B3F'], wenge: ['Wengé', '#3F2D22'], birke: ['Birke', '#E6CFA5']};
export const ARTEN = ['uni', 'holz', 'sperrholz', 'stein', 'glas', 'metall'], ANSCHLAG = ['links', 'rechts', 'oben', 'unten', 'keiner'], BEREICH = ['kanten', 'flaechen', 'ganz'], UMFANG = ['alle_platten', 'fronten', 'liste'];
/** Licht und Ansicht: je Einstellung die möglichen Werte, der erste ist die Vorgabe */
export const SZENE = {richtung: ['normal', 'oben', 'links', 'rechts', 'vorne'], helligkeit: ['normal', 'hell', 'gedaempft', 'dunkel'], ton: ['neutral', 'warm', 'kalt'], blick: ['schraeg', 'vorne', 'seite', 'oben'], offen: ['nein', 'ja']};
export const FLAECHE = {links: [0, -1], rechts: [0, 1], unten: [1, -1], oben: [1, 1], hinten: [2, -1], vorne: [2, 1]}, LEUCHTE = ['band', 'spot'], LAGE = ['mitte', 'anfang', 'ende'], FORM = ['quader', 'rund', 'pflanze', 'bogenhanf', 'vase', 'schale', 'buecher', 'monitor', 'monitor_gebogen', 'tastatur', 'maus', 'laptop', 'tischlampe', 'pendelleuchte', 'stuhl'], DEKO = FORM.slice(2);
const FARBE = {uni: '#EDEDE8', sperrholz: '#DDBF8F', stein: '#8E9196', glas: '#CFE3E4', metall: '#B8BCC0'}, KLEIN = ['hw', 'el'], HEX = /^#[0-9a-f]{6}$/i;
const FRONT = /t(ü|ue)r|front|klappe|sudoppel/i, KEINE = /sockel|zarge|rahmen|anschlag/i;
const satz = (t, n) => String(t ?? '').replace(/[\x00-\x1f\x7f<>]/g, ' ').replace(/\s+/g, ' ').trim().slice(0, n);

// ---------- Teile mit ihren Massen ----------
/** Umriss von oben als Ecken [x, z], höchstens 8. null = Rechteck gerade zu den Achsen, dann sagen lo und hi schon alles */
function umriss(l, lo, hi){
  const b = hi[0] - lo[0], t = hi[2] - lo[2]; if (b < 5 || t < 5 || Math.max(b, t) < 100) return null;
  const p = l.sort((a, b) => a[0] - b[0] || a[1] - b[1]), kr = (o, a, b) => (a[0] - o[0]) * (b[1] - o[1]) - (a[1] - o[1]) * (b[0] - o[0]), halb = l => { const h = []; for (const q of l) { while (h.length > 1 && kr(h[h.length - 2], h[h.length - 1], q) <= 0) h.pop(); h.push(q); } return h.slice(0, -1); };
  const h = [...halb(p), ...halb(p.slice().reverse())], n = h.length, f = h.reduce((s, q, i) => s + q[0] * h[(i + 1) % n][1] - q[1] * h[(i + 1) % n][0], 0) / 2; if (n < 3 || f > b * t * .985) return null;
  while (h.length > 3) { let k = 0, m = Infinity; h.forEach((q, i) => { const w = Math.abs(kr(h[(i + h.length - 1) % h.length], q, h[(i + 1) % h.length])); if (w < m) { m = w; k = i; } }); if (h.length <= 8 && m > f * .004) break; h.splice(k, 1); }
  return h.map(q => q.map(Math.round));
}
/** Kanten eines Umrisses: [{a, b, l Länge, dreh}]. dreh = so gedreht schaut die Vorderseite eines Zusatzes rechtwinklig über diese Kante hinaus */
export const umrissKanten = u => u.map((a, i) => { const b = u[(i + 1) % u.length], x = b[0] - a[0], z = b[1] - a[1]; return {a, b, l: Math.round(Math.hypot(x, z)), dreh: Math.round(Math.atan2(z, -x) * 180 / Math.PI)}; });
/** [{i, k Art, n Name, p Position, m Material, lo, hi, u Umriss von oben, wenn nicht gerade}] in Millimetern: x nach rechts, y nach oben, z nach vorne */
export function masse(D){
  const roh = Uint8Array.from(atob(D.V), c => c.charCodeAt(0)), V = new Int16Array(roh.buffer, 0, roh.length >> 1);
  return D.parts.map((p, i) => {
    const [vo, vc] = D.protos[p[4]], M = p[8] || null, lo = [1e9, 1e9, 1e9], hi = [-1e9, -1e9, -1e9], g = p[0] >= 0 ? D.groups[p[0]] : null, oben = [];
    for (let j = 0; j < vc; j++) { const a = V[(vo + j) * 3] * .5, b = V[(vo + j) * 3 + 1] * .5, c = V[(vo + j) * 3 + 2] * .5, q = M ? [0, 1, 2].map(r => M[r] * a + M[4 + r] * b + M[8 + r] * c + M[12 + r] * 1000) : [a, b, c]; for (let r = 0; r < 3; r++) { if (q[r] < lo[r]) lo[r] = q[r]; if (q[r] > hi[r]) hi[r] = q[r]; } oben.push([q[0], q[2]]); }
    const u = KLEIN.includes(p[5]) || p[5] === 'bst' ? null : umriss(oben, lo, hi);
    return {i, k: p[5] || '', n: satz(g ? g.bez : p[6] || '', 80), p: satz(g ? (g.upos || []).map(u => g.hpos + '.' + u).join(' ') : p[2] || '', 40), m: satz((D.mats[p[1]] || {}).label, 80), lo, hi, ...(u ? {u} : {})};
  });
}
/** Möbelteil: ohne Art, oder 'nl' = steht nicht in der Plattenliste (Zeichnung ohne passende Liste hochgeladen) */
const istTeil = t => !t.k || t.k === 'nl';
const gross = t => t.hi.map((h, a) => h - t.lo[a]), platte = t => { if (!istTeil(t)) return false; const s = gross(t).sort((a, b) => a - b); return s[0] <= 80 && s[1] >= 30; };
export const istFront = t => istTeil(t) && FRONT.test(t.n) && !KEINE.test(t.n);
/** Kennzeichen des Aufbaus: Bleiben Anzahl und Namen der Teile gleich, gelten die Anpassungen auch nach einem neuen Export */
export const aufbau = T => { let h = 5381; for (const c of T.map(t => t.k + '|' + t.n).join('\n')) h = (h * 33 ^ c.charCodeAt(0)) >>> 0; return T.length + '-' + h.toString(36); };

// ---------- Anfrage an Claude ----------
export const HOECHSTENS = 1200;
/** Was Claude vom Möbel erfährt: Namen, Material und Lage der Teile. Nichts über Kunde, Auftrag oder Preise. */
export function anfrageTeile(T){ return T.filter(t => !KLEIN.includes(t.k)).map(t => ({i: t.i, p: t.k === 'bst' ? '' : t.p, n: t.n || 'ohne Namen', m: t.k === 'bst' ? '' : t.m, b: t.k === 'bst' ? 1 : 0, x: [...t.lo, ...t.hi].map(v => Math.round(v)), ...(t.u && t.k !== 'bst' ? {u: t.u} : {})})); }

/** Dekore, die im Wunsch vorkommen könnten: zuerst nach Nummer («U162», «u 162 st9», «162»), dann nach Wörtern im Namen. l = [{name, m: {dekor}}] */
export function dekorTreffer(l, wunsch, n = 60){
  const klar = t => String(t || '').toLowerCase().replace(/[^a-z0-9äöüé]+/g, ' ').trim(), w = klar(wunsch).split(' '), alle = w.concat(w.map((x, i) => /^[a-z]{1,2}$/.test(x) && /^\d{3}/.test(w[i + 1] || '') ? x + w[i + 1] : '')), nr = alle.filter(x => /\d{3}/.test(x)), wort = w.filter(x => x.length > 3 && !/\d/.test(x));
  const punkte = x => { const d = klar(x.m.dekor).replace(/ /g, ''), z = d.replace(/\D/g, ''); if (d && nr.some(t => t === d || t.startsWith(d) && !/^\d/.test(t.slice(d.length)))) return 3; if (z.length > 2 && nr.includes(z)) return 2; return klar(x.name).split(' ').some(a => a.length > 3 && wort.some(b => a.startsWith(b) || b.startsWith(a))) ? 1 : 0; };
  return l.map(x => [punkte(x), x]).filter(([p]) => p).sort((a, b) => b[0] - a[0]).slice(0, n).map(([, x]) => x);
}
/** Teile, von denen der Wunsch spricht: nach Position («Pos 5», «Position 5.1») oder Namen, für die Nahaufnahme. Trifft es fast alles, braucht es keine. */
export function gemeint(T, wunsch){
  const klar = t => t.toLowerCase().replace(/ä/g, 'ae').replace(/ö/g, 'oe').replace(/ü/g, 'ue'), w = klar(wunsch), pos = [...w.matchAll(/pos(?:ition(?:en)?)?\.?\s*(\d+(?:\.\d+)?)/g)].map(m => m[1]), da = T.filter(istTeil), l = da.filter(t => pos.some(p => t.p.split(' ').some(q => q === p || q.startsWith(p + '.'))));
  const wort = w.split(/[^a-z]+/).filter(x => x.length > 4), m = l.length ? l : da.filter(t => klar(t.n).split(/[^a-z]+/).some(n => n.length > 4 && wort.some(x => x.startsWith(n) || n.startsWith(x)))); return m.length <= da.length * .6 ? m.map(t => t.i) : [];
}
const ganz = v => Number.isInteger(v) && v >= 0;
/** Antwort prüfen: nur bekannte Teile und Werte. da = Set der erlaubten Teilnummern. Was nicht stimmt, fällt weg und wird gezählt. */
export function pruefeAntwort(a, da, raum = null){
  if (!a || typeof a !== 'object') return null; let weg = 0; const liste = (l, n) => Array.isArray(l) ? l.slice(0, n) : [], teile = l => { const r = [...new Set(liste(l, 5000))].filter(i => ganz(i) && da.has(i)); weg += new Set(liste(l, 5000)).size - r.length; return r; }, belegt = new Set();
  const bewegungen = liste(a.bewegungen, 200).map(b => { if (!b || !['tuer', 'klappe', 'auszug'].includes(b.art)) { weg++; return null; } const t = teile(b.teile).filter(i => !belegt.has(i)); if (!t.length) { weg++; return null; } t.forEach(i => belegt.add(i)); return {name: satz(b.name, 60) || 'Teil', art: b.art, teile: t, anschlag: ANSCHLAG.includes(b.anschlag) ? b.anschlag : 'keiner'}; }).filter(Boolean);
  const varianten = liste(a.varianten, 12).map(v => pruefeVariante(v, teile, () => weg++, raum)).filter(Boolean), namen = new Set();
  for (const v of varianten) { const n = v.name; for (let i = 2; namen.has(v.name); i++) v.name = n.slice(0, 55) + ' ' + i; namen.add(v.name); }   // der Preis hängt am Namen
  return {zusammenfassung: satz(a.zusammenfassung, 600), hinweis: satz(a.hinweis, 600), rueckfrage: satz(a.rueckfrage, 300), bewegungen, varianten, szene: pruefeSzene(a.szene), ...(() => { const ausnahmen = teile(a.ausnahmen); return {ausnahmen, aufheben: teile(a.aufheben).filter(i => !ausnahmen.includes(i))}; })(), weg};
}
/** Nur bekannte Einstellungen, ohne Angabe bleibt alles. hintergrund: '' = unverändert, 'normal' = zurück zur Vorgabe */
export function pruefeSzene(s){ const r = {}; if (!s || typeof s !== 'object') return null; for (const [k, l] of Object.entries(SZENE)) if (l.includes(s[k])) r[k] = s[k]; if (s.hintergrund === 'normal' || HEX.test(s.hintergrund || '')) r.hintergrund = s.hintergrund; return Object.keys(r).length ? r : null; }
/** b über a legen. Was der Vorgabe entspricht, fällt weg; null = alles wie immer */
export function szeneMit(a, b){ const r = Object.assign({}, a, b); for (const [k, v] of Object.entries(r)) if (v === 'normal' || SZENE[k] && v === SZENE[k][0]) delete r[k]; return Object.keys(r).length ? r : null; }
function pruefeLeuchte(l, teile){ if (!l || !LEUCHTE.includes(l.art) || !FLAECHE[l.seite] || !teile([l.teil]).length) return null; return {name: satz(l.name, 60) || 'Leuchte', art: l.art, teil: l.teil, seite: l.seite, lage: LAGE.includes(l.lage) ? l.lage : 'mitte', anzahl: l.art === 'spot' ? Math.min(8, Math.max(1, Math.round(l.anzahl) || 1)) : 1, farbe: HEX.test(l.farbe || '') ? l.farbe : '#FFDCB0'}; }
const winkel = v => { const w = Number.isFinite(v) ? ((Math.round(v) % 360) + 540) % 360 - 180 : 0; return w === -180 ? 180 : w; };
/** Zusätzliches Teil: Quader, Rundstab oder fertiger Gegenstand in Millimetern, höchstens 2 m neben dem Möbel. von und bis gelten ungedreht, dreh und kipp in Grad um die Mitte (gedreht um die Senkrechte, gekippt um die eigene Breite). an = Teil, mit dem es sich mitbewegt, sonst -1 */
function pruefeZusatz(z, teile, raum){ const m = z && pruefeMaterial(z.material); if (!m || ![z.von, z.bis].every(p => Array.isArray(p) && p.length === 3 && p.every(v => Number.isFinite(v) && Math.abs(v) < 1e5))) return null; const lo = z.von.map((v, a) => Math.round(Math.min(v, z.bis[a]))), hi = z.von.map((v, a) => Math.round(Math.max(v, z.bis[a]))); if (hi.some((h, a) => h - lo[a] < 1 || h - lo[a] > 8000) || raum && lo.some((v, a) => v < raum.lo[a] - 2000 || hi[a] > raum.hi[a] + 2000)) return null; const form = FORM.includes(z.form) ? z.form : 'quader', dreh = winkel(z.dreh), kipp = DEKO.includes(form) ? 0 : winkel(z.kipp); return {name: satz(z.name, 60) || 'Zusatz', form, von: lo, bis: hi, ...(dreh ? {dreh} : {}), ...(kipp ? {kipp} : {}), an: ganz(z.an) && teile([z.an]).length ? z.an : -1, material: m}; }
export function pruefeVariante(v, teile = l => (l || []).filter(ganz), schlecht = () => {}, raum = null){
  if (!v || typeof v !== 'object') return null;
  const aenderungen = (Array.isArray(v.aenderungen) ? v.aenderungen.slice(0, 60) : []).map(x => { const m = x && pruefeMaterial(x.material), umfang = x && UMFANG.includes(x.umfang) ? x.umfang : 'liste', t = x && umfang === 'liste' ? teile(x.teile) : []; if (!m || !BEREICH.includes(x.bereich) || umfang === 'liste' && !t.length) { schlecht(); return null; } return {umfang, teile: t, bereich: x.bereich, material: m}; }).filter(Boolean), ausblenden = teile(v.ausblenden), drehen = teile(v.drehen);
  const je = (l, n, f) => (Array.isArray(l) ? l.slice(0, n) : []).map(x => { const r = f(x); if (!r) schlecht(); return r; }).filter(Boolean), leuchten = je(v.leuchten, 20, l => pruefeLeuchte(l, teile)), zusaetze = je(v.zusaetze, 60, z => pruefeZusatz(z, teile, raum));
  return aenderungen.length || ausblenden.length || drehen.length || leuchten.length || zusaetze.length ? {name: satz(v.name, 60) || 'Variante', aenderungen, ausblenden, drehen, leuchten, zusaetze} : null;
}
export function pruefeMaterial(m){
  if (!m || typeof m !== 'object' || !ARTEN.includes(m.art)) return null; const h = m.art === 'holz' ? (HOLZARTEN[m.holz] ? m.holz : 'eiche') : '', std = h ? HOLZARTEN[h][1] : FARBE[m.art];
  return {name: satz(m.name, 60) || (h ? HOLZARTEN[h][0] : m.art === 'sperrholz' ? 'Sperrholz' : 'Farbe'), art: m.art, holz: h, farbe: HEX.test(m.farbe || '') ? m.farbe : std, ...(ganz(m.dekor) ? {dekor: m.dekor} : {})};
}

// ---------- Bewegungen rechnen ----------
const UP = [0, 1, 0], kreuz = (a, b) => [a[1] * b[2] - a[2] * b[1], a[2] * b[0] - a[0] * b[2], a[0] * b[1] - a[1] * b[0]], achse = (a, s) => [0, 1, 2].map(i => i === a ? s : 0), mal = (v, f) => v.map(x => x * f || 0), hinzu = (a, b) => a.map((x, i) => x + b[i]);
const drehe = (p, um, d, w) => { const v = p.map((x, i) => x - um[i]), c = Math.cos(w), s = Math.sin(w), k = kreuz(d, v), e = (d[0] * v[0] + d[1] * v[1] + d[2] * v[2]) * (1 - c); return v.map((x, i) => x * c + k[i] * s + d[i] * e + um[i]); };
const drin = (p, t, luft = 4) => p.every((x, a) => x > t.lo[a] + luft && x < t.hi[a] - luft), deckt = (a, b, ax, luft = 0) => Math.min(a.hi[ax], b.hi[ax]) - Math.max(a.lo[ax], b.lo[ax]) > luft;
const huelle = l => ({lo: [0, 1, 2].map(a => Math.min(...l.map(t => t.lo[a]))), hi: [0, 1, 2].map(a => Math.max(...l.map(t => t.hi[a])))});
const beruehrt = (a, b, luft = 2) => [0, 1, 2].every(x => a.lo[x] <= b.hi[x] + luft && a.hi[x] >= b.lo[x] - luft);

/** Liste {name, art, teile, anschlag} → {gut: [{n, a, t, p, d, w, k, h}], schlecht: [{b, grund}]}. p, d, w in Metern und Bogenmass, k = angedeuteter Schubkasten, h = Türen, die zuerst aufgehen müssen */
export function bewegungenRechnen(T, liste){
  const bewegt = new Set(liste.flatMap(b => b.teile)), fest = T.filter(t => !bewegt.has(t.i) && !KLEIN.includes(t.k)), bretter = fest.filter(t => t.k !== 'bst'), klein = T.filter(t => KLEIN.includes(t.k)), gut = [], schlecht = [];
  liste.forEach((b, nr) => { const r = eine(T, b, fest, bretter); if (r.grund) schlecht.push({b, nr, grund: r.grund}); else gut.push(Object.assign(r, {nr})); });
  // Griffe gehen mit, wenn sie nur das bewegte Teil berühren. Scharniere sitzen auch am Korpus und bleiben.
  for (const g of klein) { const zu = gut.find(b => b.t.some(i => beruehrt(g, T[i]))); if (zu && !bretter.some(t => beruehrt(g, t, 0))) zu.t.push(g.i); }
  for (const z of gut) if (z.a === 'zug') { const v = z.haupt, ax = z.ax, s = z.s; z.h = gut.map((x, i) => x.a === 'dreh' && x.ax === ax && x.s === s && [0, 1, 2].every(a => a === ax || deckt(x.haupt, v, a, 20)) && (s > 0 ? x.haupt.lo[ax] >= v.hi[ax] - 5 && x.haupt.lo[ax] < v.hi[ax] + 300 : x.haupt.hi[ax] <= v.lo[ax] + 5 && x.haupt.hi[ax] > v.lo[ax] - 300) ? i : -1).filter(i => i >= 0); }
  const rund = v => v.map(x => Math.round(x) / 1000);
  return {schlecht, gut: gut.map(x => Object.assign({nr: x.nr, n: x.n, a: x.a, t: x.t, d: x.d, w: x.w}, x.p ? {p: rund(x.p)} : {}, x.k ? {k: {lo: rund(x.k.lo), hi: rund(x.k.hi), v: [x.ax, x.s]}} : {}, x.h && x.h.length ? {h: x.h} : {}))};
}
function eine(T, b, fest, bretter){
  const da = b.teile.map(i => T[i]).filter(Boolean), l = da.filter(istTeil); if (!l.length) return {grund: da.length ? 'Beschläge und Wände lassen sich nicht einzeln bewegen.' : 'Das Teil gibt es in diesem Modell nicht mehr. Bitte entfernen und neu einrichten.'};
  const flaeche = t => { const s = gross(t).sort((a, b) => b - a); return s[0] * s[1]; }, steht = l.filter(t => { const s = gross(t); return Math.min(s[0], s[2]) <= 80 && s[1] >= 30; }), front = b.art === 'auszug' && steht.find(t => /front|doppel|blende/i.test(t.n)), haupt = front || steht.sort((a, b) => flaeche(b) - flaeche(a))[0];
  if (!haupt) return {grund: 'Das Teil steht schräg oder ist keine stehende Platte.'};
  const s0 = gross(haupt), ax = s0[0] < s0[2] ? 0 : 2, quer = ax ? 0 : 2, mitte = haupt.lo.map((v, a) => (v + haupt.hi[a]) / 2);
  // Nach aussen heisst: weg von dem, was dahinter fest eingebaut ist
  let zug = 0; for (const t of bretter) { if (!deckt(t, haupt, 1, 5) || !deckt(t, haupt, quer, 5)) continue; const s = gross(t), d = (t.lo[ax] + t.hi[ax]) / 2 - mitte[ax]; if (Math.abs(d) < 1200) zug += Math.sign(d) * s[0] * s[1] * s[2]; }
  const s = zug > 0 ? -1 : 1, aus = achse(ax, s), rechts = kreuz(UP, aus), rs = rechts[quer] > 0, vorn = s > 0 ? haupt.hi[ax] : haupt.lo[ax], n = b.name;
  if (b.art === 'auszug') {
    const k = huelle(l), tief = k.hi[ax] - k.lo[ax]; let kasten = null, weg = Math.min(450, tief * .85);
    if (tief < 90) {   // Nur die Front ist gezeichnet: Kasten andeuten, soweit dahinter Platz ist
      const innen = s > 0 ? haupt.lo[ax] : haupt.hi[ax]; let frei = 500; for (const t of bretter) { if (t.hi[1] - t.lo[1] < 60 || !deckt(t, haupt, 1, 30) || !deckt(t, haupt, quer, s0[quer] * .5)) continue; const d = s > 0 ? innen - t.hi[ax] : t.lo[ax] - innen; if (d > 0) frei = Math.min(frei, d - 15); }
      if (frei > 120 && s0[quer] > 140) { const u = haupt.lo[1] + 15, o = Math.min(haupt.hi[1] - 25, u + 220); if (o - u > 30) { kasten = {lo: [0, 0, 0], hi: [0, 0, 0]}; kasten.lo[quer] = haupt.lo[quer] + 35; kasten.hi[quer] = haupt.hi[quer] - 35; kasten.lo[1] = u; kasten.hi[1] = o; kasten.lo[ax] = s > 0 ? innen - frei : innen; kasten.hi[ax] = s > 0 ? innen : innen + frei; } }
      weg = kasten ? Math.min(400, frei * .8) : 250;
    }
    const pt = []; for (const u of [.1, .5, .9]) for (const v of [.1, .5, .9]) { const p = [0, 0, 0]; p[ax] = vorn; p[quer] = haupt.lo[quer] + u * s0[quer]; p[1] = haupt.lo[1] + v * s0[1]; pt.push(p); } let g = 0; for (let x = 20; x <= weg + 1; x += 20) { if (pt.some(p => { const q = hinzu(p, mal(aus, x)); return fest.some(t => drin(q, t) && !drin(p, t)); })) break; g = x; }
    return g < 80 ? {grund: 'Davor ist kein Platz zum Herausziehen.'} : {n, a: 'zug', t: l.map(t => t.i), d: aus, w: Math.round(g) / 1000, k: kasten, haupt, ax, s};
  }
  const hoch = ['oben', 'unten'].includes(b.anschlag), p = mitte.slice(); let frei; p[ax] = vorn;
  if (hoch) { p[1] = b.anschlag === 'oben' ? haupt.hi[1] : haupt.lo[1]; frei = achse(1, b.anschlag === 'oben' ? -1 : 1); }
  else { const re = b.anschlag === 'rechts'; p[quer] = re === rs ? haupt.hi[quer] : haupt.lo[quer]; frei = mal(rechts, re ? -1 : 1); }
  const d = kreuz(frei, aus), weit = hoch ? s0[1] : s0[quer], laengs = hoch ? quer : 1, voll = hoch ? 90 : 100, pt = []; if (weit < 40) return {grund: 'Das Teil ist zu schmal für eine Türe.'};
  for (const f of [.2, .4, .6, .8, 1]) for (const v of [.03, .25, .5, .75, .97]) for (const dick of [0, 1]) { const q = hinzu(p, mal(frei, weit * f)); q[laengs] = haupt.lo[laengs] + v * s0[laengs]; q[ax] -= s * dick * s0[ax]; pt.push(q); }
  const block = pt.map(q => fest.filter(t => !drin(q, t))); let w = 0; for (let g = 5; g <= voll; g += 5) { if (pt.some((q, i) => { const r = drehe(q, p, d, g * Math.PI / 180); return block[i].some(t => drin(r, t)); })) break; w = g; }
  return w < 25 ? {grund: 'Zum Aufgehen ist auf dieser Seite kein Platz.'} : {n, a: 'dreh', t: l.map(t => t.i), p, d: mal(d, 1), w: Math.round(w * Math.PI / 180 * 1e4) / 1e4, haupt, ax, s};
}

/** Leuchte an einer Fläche eines Teils: b = Leuchtkörper, p = Lichtpunkte (der mittlere zuerst), r = wie weit sie reichen, alles in Metern */
export function leuchteRechnen(T, l){
  const t = T[l.teil]; if (!t) return null; const [ax, s] = FLAECHE[l.seite], g = gross(t), [lang, quer] = [0, 1, 2].filter(a => a !== ax).sort((a, b) => g[b] - g[a]), flaeche = s > 0 ? t.hi[ax] : t.lo[ax], mitte = t.lo.map((v, a) => (v + t.hi[a]) / 2), rand = Math.min(25, g[quer] / 2), q = l.lage === 'anfang' ? t.lo[quer] + rand : l.lage === 'ende' ? t.hi[quer] - rand : mitte[quer];
  let frei = 1500; for (const x of T) { if (x.i === t.i || KLEIN.includes(x.k) || q < x.lo[quer] || q > x.hi[quer] || mitte[lang] < x.lo[lang] || mitte[lang] > x.hi[lang]) continue; const d = s > 0 ? x.lo[ax] - flaeche : flaeche - x.hi[ax]; if (d > 10) frei = Math.min(frei, d); }
  const band = l.art === 'band', n = band ? Math.min(3, Math.max(1, Math.round(g[lang] / 500))) : l.anzahl, halb = band ? 5 : Math.min(28, g[quer] / 2), stelle = i => t.lo[lang] + g[lang] * (i + .5) / n, ort = (lo, hi, a, b, tief) => { const u = [0, 0, 0], o = [0, 0, 0]; u[lang] = lo; o[lang] = hi; u[quer] = a; o[quer] = b; u[ax] = Math.min(flaeche, flaeche + s * tief); o[ax] = Math.max(flaeche, flaeche + s * tief); return {lo: u.map(v => v / 1000), hi: o.map(v => v / 1000)}; };
  const luft = Math.min(10, g[lang] / 10), p = [...Array(n).keys()].map(i => { const v = [0, 0, 0]; v[lang] = stelle(i); v[quer] = q; v[ax] = flaeche + s * Math.min(30, frei / 2); return v.map(x => Math.round(x) / 1000); }); p.unshift(...p.splice(n >> 1, 1));
  return {an: l.teil, f: l.farbe, r: Math.round(Math.min(2200, Math.max(450, frei * 1.7))) / 1000, p, b: band ? [ort(t.lo[lang] + luft, t.hi[lang] - luft, q - halb, q + halb, 6)] : [...Array(n).keys()].map(i => ort(stelle(i) - halb, stelle(i) + halb, q - halb, q + halb, 6))};
}

// ---------- Vorschlag nachrechnen ----------
const HAENGT = ['pendelleuchte'], STEHT = DEKO.filter(f => !HAENGT.includes(f)), FUSS = {pflanze: .5, bogenhanf: .5, monitor: .35, monitor_gebogen: .35, tischlampe: .6};
/** Was sich ohne Hinsehen prüfen lässt: Steht jeder Gegenstand auf etwas, ragt er über den Rand, stecken zwei ineinander? → Sätze für die Selbstprüfung */
export function befunde(T, v){
  const r = [], weg = new Set(v.ausblenden || []), z = v.zusaetze || [], da = T.filter(t => !weg.has(t.i) && !KLEIN.includes(t.k)), ecken = (q, f = 1) => { const w = (q.dreh || 0) * Math.PI / 180, m = [0, 2].map(a => (q.von[a] + q.bis[a]) / 2), b = (q.bis[0] - q.von[0]) / 2 * f, t = (q.bis[2] - q.von[2]) / 2 * f; return [[-b, -t], [b, -t], [b, t], [-b, t]].map(([x, y]) => [m[0] + x * Math.cos(w) + y * Math.sin(w), m[1] - x * Math.sin(w) + y * Math.cos(w)]); };
  const flaeche = t => t.u || [[t.lo[0], t.lo[2]], [t.hi[0], t.lo[2]], [t.hi[0], t.hi[2]], [t.lo[0], t.hi[2]]], abst = (p, u) => Math.max(...u.map((a, i) => { const b = u[(i + 1) % u.length], l = Math.hypot(b[0] - a[0], b[1] - a[1]) || 1; return ((b[1] - a[1]) * (p[0] - a[0]) - (b[0] - a[0]) * (p[1] - a[1])) / l; }));   // grösser als 0 = ausserhalb
  const alsTeil = q => ({n: q.name, lo: q.von, hi: q.bis, u: ecken(q)}), getrennt = (a, b) => [a, b].some(u => u.some((p, i) => { const q = u[(i + 1) % u.length], n = [q[1] - p[1], p[0] - q[0]], l = Math.hypot(...n) || 1, s = k => k.map(c => (c[0] * n[0] + c[1] * n[1]) / l), x = s(a), y = s(b); return Math.max(...x) < Math.min(...y) + 3 || Math.max(...y) < Math.min(...x) + 3; }));
  z.forEach((q, i) => {
    if (STEHT.includes(q.form)) {
      const m = [(q.von[0] + q.bis[0]) / 2, (q.von[2] + q.bis[2]) / 2], unter = [...da, ...z.filter((x, j) => j !== i && !DEKO.includes(x.form)).map(alsTeil)].filter(t => abst(m, flaeche(t)) <= 0 && t.hi[1] <= q.von[1] + 60), hoch = Math.max(...unter.map(t => t.hi[1])), boden = Math.min(...da.map(t => t.lo[1])), auf = unter.filter(t => hoch - t.hi[1] < 2);
      if (!unter.length) { if (Math.abs(q.von[1] - boden) > 60 || q.form !== 'stuhl' && q.von[1] > boden + 5) r.push(`«${q.name}» steht auf keinem Teil.`); }
      else { const d = Math.round(q.von[1] - hoch); if (Math.abs(d) > 3) r.push(`«${q.name}» ${d > 0 ? `schwebt ${d} mm über` : `steckt ${-d} mm in`} «${auf[0].n}», Oberseite bei y = ${Math.round(hoch)}.`);
        const ueber = Math.max(...ecken(q, FUSS[q.form] || 1).map(p => Math.min(...auf.map(t => abst(p, flaeche(t)))))); if (ueber > 5) r.push(`«${q.name}» steht ${Math.round(ueber)} mm über den Rand von «${auf[0].n}» hinaus.`); }
    }
    for (let j = i + 1; j < z.length; j++) if (DEKO.includes(q.form) && DEKO.includes(z[j].form) && Math.min(q.bis[1], z[j].bis[1]) - Math.max(q.von[1], z[j].von[1]) > 3 && !getrennt(ecken(q), ecken(z[j]))) r.push(`«${q.name}» und «${z[j].name}» stecken ineinander.`);
  }); return r.slice(0, 12);
}

// ---------- Ins Modell für den Kunden einsetzen ----------
export const preisText = p => p === 'anfrage' ? 'Preis auf Anfrage' : typeof p === 'number' && p !== 0 ? (p < 0 ? '− ' : '+ ') + 'CHF ' + Math.abs(p).toFixed(2).replace(/\B(?=(\d{3})+(?!\d))/g, "'") : '';
const alsMat = m => Object.assign({label: m.name, color: m.farbe}, m.art === 'holz' || m.art === 'sperrholz' ? {holz: 1} : {}, m.art === 'sperrholz' ? {schicht: 1} : {}, m.art === 'glas' ? {glas: 1} : {});
/** Was sich für eine Materialauswahl antippen lässt: alles ausser Beschlägen, Geräten und Bestand */
export const waehlbar = t => !!t && istTeil(t);
/** Aus gewählten Teilen den Umfang: «alle Platten» und «alle Fronten» bleiben allgemein und gelten so auch nach einem neuen Export, sonst eine Liste */
export function umfangVon(T, l, ausnahmen = []){ const aus = new Set(ausnahmen), s = new Set(l); for (const u of ['alle_platten', 'fronten']) { const a = imUmfang(T, u).filter(i => !aus.has(i)); if (a.length && a.length === s.size && a.every(i => s.has(i))) return {umfang: u, teile: []}; } return {umfang: 'liste', teile: [...s].sort((a, b) => a - b)}; }
/** Teile, die «alle Platten» oder «alle Fronten» trifft */
export const imUmfang = (T, umfang) => T.filter(umfang === 'fronten' ? istFront : platte).map(t => t.i);
/** Teile aus Auswahlen mit fester Teileliste nehmen. Was danach nichts mehr ändert, fällt weg. */
export function ohneTeile(gruppen, l){
  if (!l.length) return gruppen; const w = new Set(l);
  return gruppen.map(g => Object.assign({}, g, {varianten: g.varianten.map(v => Object.assign({}, v, {aenderungen: v.aenderungen.map(x => x.umfang === 'liste' ? Object.assign({}, x, {teile: x.teile.filter(i => !w.has(i))}) : x).filter(x => x.umfang !== 'liste' || x.teile.length)})).filter(v => v.aenderungen.length || (v.ausblenden || []).length || (v.drehen || []).length || (v.leuchten || []).length || (v.zusaetze || []).length)})).filter(g => g.varianten.length);
}
/** aus = Set der Teile, die «alle Platten» und «alle Fronten» auslassen. Wer ein Teil in einer Liste nennt, meint es ausdrücklich. */
const befehle = (T, v, aus = new Set()) => ({o: v.aenderungen.map(x => ({t: x.umfang === 'liste' ? x.teile : imUmfang(T, x.umfang).filter(i => !aus.has(i)), b: x.bereich[0], m: alsMat(x.material)})), w: v.ausblenden || [], ...((v.drehen || []).length ? {d: v.drehen} : {}), ...((v.leuchten || []).length ? {l: v.leuchten.map(l => leuchteRechnen(T, l)).filter(Boolean)} : {}), ...((v.zusaetze || []).length ? {z: v.zusaetze.map(z => ({r: z.form === 'rund' ? 1 : 0, ...(DEKO.includes(z.form) ? {f: z.form} : {}), ...(z.dreh ? {d: z.dreh * Math.PI / 180} : {}), ...(z.kipp ? {q: z.kipp * Math.PI / 180} : {}), lo: z.von.map(x => x / 1000), hi: z.bis.map(x => x / 1000), an: z.an, m: alsMat(z.material)}))} : {})});
export const leereAnpassung = () => ({bewegungen: [], fest: [], gruppen: [], szene: null, ausnahmen: []});
/** Setzt D.anp. a = {aufbau, ausnahmen: [Teilnummern], bewegungen, fest: [Variante], gruppen: [{titel, varianten: [Variante mit preis]}]}. Passt der Aufbau nicht mehr, bleibt das Modell unverändert. Antwortet mit dem, was nicht geht. */
export function setzeEin(D, a){
  if (!a || !(a.bewegungen.length || a.fest.length || a.gruppen.length || a.szene)) return {schlecht: []}; const T = masse(D); if (a.aufbau && a.aufbau !== aufbau(T)) return {veraltet: true, schlecht: []};
  const {gut, schlecht} = bewegungenRechnen(T, a.bewegungen), aus = new Set(a.ausnahmen || []), fest = {o: [], w: []}; for (const v of a.fest) { const x = befehle(T, v, aus); fest.o.push(...x.o); fest.w.push(...x.w); for (const k of ['l', 'z', 'd']) if (x[k]) fest[k] = (fest[k] || []).concat(x[k]); }
  D.anp = {beweg: gut, fest, wahl: a.gruppen.map(g => ({t: g.titel, v: g.varianten.map(v => Object.assign({n: v.name, p: preisText(v.preis)}, befehle(T, v, aus)))})), ...(a.szene ? {szene: a.szene} : {})}; return {schlecht};
}
/** Eigene Kanten gehen vor: Sperrholzkanten bleiben, auch wenn dazu eine Frontfarbe für Flächen und Kanten gewählt ist.
    Aussehen aller Teile bei dieser Wahl (je Gruppe eine Nummer, 0 = wie geplant): Map Teil → {f Fläche, k Kante, d Maserung quer}, zweimal gedreht ist wieder wie geplant, dazu weg = ausgeblendete Teile, leuchten und zusaetze */
export function aussehen(D, wahl = []){
  const a = D.anp, r = new Map(), weg = new Set(), eigen = new Set(), leuchten = [], zusaetze = []; if (!a) return {teile: r, weg, leuchten, zusaetze};
  const tu = x => { for (const o of x.o) for (const i of o.t) { const e = r.get(i) || {}; if (o.b !== 'k') e.f = o.m; if (o.b === 'k') { e.k = o.m; eigen.add(i); } else if (o.b === 'g' && !eigen.has(i)) e.k = o.m; r.set(i, e); } for (const i of x.d || []) { const e = r.get(i) || {}; if (e.d) delete e.d; else e.d = 1; r.set(i, e); } for (const i of x.w) weg.add(i); leuchten.push(...(x.l || [])); zusaetze.push(...(x.z || [])); };
  tu(a.fest); a.wahl.forEach((g, i) => { const v = g.v[(wahl[i] || 0) - 1]; if (v) tu(v); }); return {teile: r, weg, leuchten, zusaetze};
}
/** Was der Kunde gewählt hat, als Liste {t Gruppe, n Name, p Preis}. Ohne Wahl gilt die Ausführung wie geplant. */
export const wahlListe = (gruppen, wahl = []) => (gruppen || []).map((g, i) => { const v = g.v[(wahl[i] || 0) - 1]; return v ? {t: g.t, n: v.n, p: v.p || ''} : {t: g.t, n: 'Wie geplant', p: ''}; });
