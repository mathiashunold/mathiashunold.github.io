/* Anpassungen am 3D für den Kunden: Türen und Schubladen öffnen, Kanten und Flächen anders zeigen, Auswahl anbieten.
   Rechnet auf dem Gerät und auf dem Server gleich (server/ki-aufgaben.mjs), darum hier ohne Seite, ohne three.js und ohne Importe.
   Ein Vorschlag nennt nur, WAS geschehen soll (Teile, Anschlagseite, Farbe). Drehpunkt, Winkel und Platz rechnet dieses Programm selbst. */

export const HOLZARTEN = {eiche: ['Eiche', '#B48A5C'], esche: ['Esche', '#D9C4A0'], ahorn: ['Ahorn', '#EADBB9'], buche: ['Buche', '#D8A878'], nussbaum: ['Nussbaum', '#6E4C35'], kirschbaum: ['Kirschbaum', '#A5653F'], fichte: ['Fichte/Tanne', '#E2C792'], kiefer: ['Kiefer/Oregon', '#D49C62'],
  laerche: ['Lärche', '#C98F58'], arve: ['Arve', '#DDBE8D'], ulme: ['Ulme', '#A57B55'], teak: ['Teak', '#9C6B3F'], wenge: ['Wengé', '#3F2D22'], birke: ['Birke', '#E6CFA5']};
export const ARTEN = ['uni', 'holz', 'sperrholz', 'stein', 'glas', 'metall'], ANSCHLAG = ['links', 'rechts', 'oben', 'unten', 'keiner'], BEREICH = ['kanten', 'flaechen', 'ganz'], UMFANG = ['alle_platten', 'fronten', 'liste'];
const FARBE = {uni: '#EDEDE8', sperrholz: '#DDBF8F', stein: '#8E9196', glas: '#CFE3E4', metall: '#B8BCC0'}, KLEIN = ['hw', 'el'], HEX = /^#[0-9a-f]{6}$/i;
const FRONT = /t(ü|ue)r|front|klappe|sudoppel/i, KEINE = /sockel|zarge|rahmen|anschlag/i;
const satz = (t, n) => String(t ?? '').replace(/[\x00-\x1f\x7f<>]/g, ' ').replace(/\s+/g, ' ').trim().slice(0, n);

// ---------- Teile mit ihren Massen ----------
/** [{i, k Art, n Name, m Material, lo, hi}] in Millimetern: x nach rechts, y nach oben, z nach vorne */
export function masse(D){
  const roh = Uint8Array.from(atob(D.V), c => c.charCodeAt(0)), V = new Int16Array(roh.buffer, 0, roh.length >> 1);
  return D.parts.map((p, i) => {
    const [vo, vc] = D.protos[p[4]], M = p[8] || null, lo = [1e9, 1e9, 1e9], hi = [-1e9, -1e9, -1e9], g = p[0] >= 0 ? D.groups[p[0]] : null;
    for (let j = 0; j < vc; j++) { const a = V[(vo + j) * 3] * .5, b = V[(vo + j) * 3 + 1] * .5, c = V[(vo + j) * 3 + 2] * .5, q = M ? [0, 1, 2].map(r => M[r] * a + M[4 + r] * b + M[8 + r] * c + M[12 + r] * 1000) : [a, b, c]; for (let r = 0; r < 3; r++) { if (q[r] < lo[r]) lo[r] = q[r]; if (q[r] > hi[r]) hi[r] = q[r]; } }
    return {i, k: p[5] || '', n: satz(g ? g.bez : p[6] || '', 80), m: satz((D.mats[p[1]] || {}).label, 80), lo, hi};
  });
}
const gross = t => t.hi.map((h, a) => h - t.lo[a]), platte = t => { if (t.k) return false; const s = gross(t).sort((a, b) => a - b); return s[0] <= 80 && s[1] >= 30; };
export const istFront = t => !t.k && FRONT.test(t.n) && !KEINE.test(t.n);
/** Kennzeichen des Aufbaus: Bleiben Anzahl und Namen der Teile gleich, gelten die Anpassungen auch nach einem neuen Export */
export const aufbau = T => { let h = 5381; for (const c of T.map(t => t.k + '|' + t.n).join('\n')) h = (h * 33 ^ c.charCodeAt(0)) >>> 0; return T.length + '-' + h.toString(36); };

// ---------- Anfrage an Claude ----------
export const HOECHSTENS = 1200;
/** Was Claude vom Möbel erfährt: Namen, Material und Lage der Teile. Nichts über Kunde, Auftrag oder Preise. */
export function anfrageTeile(T){ return T.filter(t => !KLEIN.includes(t.k)).map(t => ({i: t.i, n: t.n || 'ohne Namen', m: t.k === 'bst' ? '' : t.m, b: t.k === 'bst' ? 1 : 0, x: [...t.lo, ...t.hi].map(v => Math.round(v))})); }

const ganz = v => Number.isInteger(v) && v >= 0;
/** Antwort prüfen: nur bekannte Teile und Werte. da = Set der erlaubten Teilnummern. Was nicht stimmt, fällt weg und wird gezählt. */
export function pruefeAntwort(a, da){
  if (!a || typeof a !== 'object') return null; let weg = 0; const liste = (l, n) => Array.isArray(l) ? l.slice(0, n) : [], teile = l => { const r = [...new Set(liste(l, 5000))].filter(i => ganz(i) && da.has(i)); weg += new Set(liste(l, 5000)).size - r.length; return r; }, belegt = new Set();
  const bewegungen = liste(a.bewegungen, 200).map(b => { if (!b || !['tuer', 'klappe', 'auszug'].includes(b.art)) { weg++; return null; } const t = teile(b.teile).filter(i => !belegt.has(i)); if (!t.length) { weg++; return null; } t.forEach(i => belegt.add(i)); return {name: satz(b.name, 60) || 'Teil', art: b.art, teile: t, anschlag: ANSCHLAG.includes(b.anschlag) ? b.anschlag : 'keiner'}; }).filter(Boolean);
  const varianten = liste(a.varianten, 12).map(v => pruefeVariante(v, teile, () => weg++)).filter(Boolean);
  return {zusammenfassung: satz(a.zusammenfassung, 600), hinweis: satz(a.hinweis, 600), bewegungen, varianten, weg};
}
export function pruefeVariante(v, teile = l => (l || []).filter(ganz), schlecht = () => {}){
  if (!v || typeof v !== 'object') return null;
  const aenderungen = (Array.isArray(v.aenderungen) ? v.aenderungen.slice(0, 60) : []).map(x => { const m = x && pruefeMaterial(x.material), umfang = x && UMFANG.includes(x.umfang) ? x.umfang : 'liste', t = x && umfang === 'liste' ? teile(x.teile) : []; if (!m || !BEREICH.includes(x.bereich) || umfang === 'liste' && !t.length) { schlecht(); return null; } return {umfang, teile: t, bereich: x.bereich, material: m}; }).filter(Boolean), ausblenden = teile(v.ausblenden);
  return aenderungen.length || ausblenden.length ? {name: satz(v.name, 60) || 'Variante', aenderungen, ausblenden} : null;
}
export function pruefeMaterial(m){
  if (!m || typeof m !== 'object' || !ARTEN.includes(m.art)) return null; const h = m.art === 'holz' ? (HOLZARTEN[m.holz] ? m.holz : 'eiche') : '', std = h ? HOLZARTEN[h][1] : FARBE[m.art];
  return {name: satz(m.name, 60) || (h ? HOLZARTEN[h][0] : m.art === 'sperrholz' ? 'Sperrholz' : 'Farbe'), art: m.art, holz: h, farbe: HEX.test(m.farbe || '') ? m.farbe : std};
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
  const l = b.teile.map(i => T[i]).filter(t => t && !t.k); if (!l.length) return {grund: 'Das Teil gibt es in diesem Modell nicht.'};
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

// ---------- Ins Modell für den Kunden einsetzen ----------
export const preisText = p => p === 'anfrage' ? 'Preis auf Anfrage' : typeof p === 'number' && p !== 0 ? (p < 0 ? '− ' : '+ ') + 'CHF ' + Math.abs(p).toFixed(2).replace(/\B(?=(\d{3})+(?!\d))/g, "'") : '';
const alsMat = m => Object.assign({label: m.name, color: m.farbe}, m.art === 'holz' || m.art === 'sperrholz' ? {holz: 1} : {}, m.art === 'sperrholz' ? {schicht: 1} : {}, m.art === 'glas' ? {glas: 1} : {});
const befehle = (T, v) => ({o: v.aenderungen.map(x => ({t: x.umfang === 'liste' ? x.teile : T.filter(x.umfang === 'fronten' ? istFront : platte).map(t => t.i), b: x.bereich[0], m: alsMat(x.material)})), w: v.ausblenden || []});
export const leereAnpassung = () => ({bewegungen: [], fest: [], gruppen: []});
/** Setzt D.anp. a = {aufbau, bewegungen, fest: [Variante], gruppen: [{titel, varianten: [Variante mit preis]}]}. Passt der Aufbau nicht mehr, bleibt das Modell unverändert. Antwortet mit dem, was nicht geht. */
export function setzeEin(D, a){
  if (!a || !(a.bewegungen.length || a.fest.length || a.gruppen.length)) return {schlecht: []}; const T = masse(D); if (a.aufbau && a.aufbau !== aufbau(T)) return {veraltet: true, schlecht: []};
  const {gut, schlecht} = bewegungenRechnen(T, a.bewegungen), fest = {o: [], w: []}; for (const v of a.fest) { const x = befehle(T, v); fest.o.push(...x.o); fest.w.push(...x.w); }
  D.anp = {beweg: gut, fest, wahl: a.gruppen.map(g => ({t: g.titel, v: g.varianten.map(v => Object.assign({n: v.name, p: preisText(v.preis)}, befehle(T, v)))}))}; return {schlecht};
}
/** Eigene Kanten gehen vor: Sperrholzkanten bleiben, auch wenn dazu eine Frontfarbe für Flächen und Kanten gewählt ist.
    Aussehen aller Teile bei dieser Wahl (je Gruppe eine Nummer, 0 = wie geplant): Map Teil → {f Fläche, k Kante}, dazu weg = ausgeblendete Teile */
export function aussehen(D, wahl = []){
  const a = D.anp, r = new Map(), weg = new Set(), eigen = new Set(); if (!a) return {teile: r, weg};
  const tu = x => { for (const o of x.o) for (const i of o.t) { const e = r.get(i) || {}; if (o.b !== 'k') e.f = o.m; if (o.b === 'k') { e.k = o.m; eigen.add(i); } else if (o.b === 'g' && !eigen.has(i)) e.k = o.m; r.set(i, e); } for (const i of x.w) weg.add(i); };
  tu(a.fest); a.wahl.forEach((g, i) => { const v = g.v[(wahl[i] || 0) - 1]; if (v) tu(v); }); return {teile: r, weg};
}
/** Was der Kunde gewählt hat, als Liste {t Gruppe, n Name, p Preis}. Ohne Wahl gilt die Ausführung wie geplant. */
export const wahlListe = (gruppen, wahl = []) => (gruppen || []).map((g, i) => { const v = g.v[(wahl[i] || 0) - 1]; return v ? {t: g.t, n: v.n, p: v.p || ''} : {t: g.t, n: 'Wie geplant', p: ''}; });
