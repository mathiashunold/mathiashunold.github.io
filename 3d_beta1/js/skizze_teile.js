/* 3D aus einer Skizze: freie Platten für alles, was der Schrank in skizze.js nicht kennt, und die Lage aller Bauteile, um sie daran zu prüfen.
   Platte = {name, x, y, z, b, t, h: Mass, mat: front|korpus, kbez, ok}. x von der linken Aussenseite des Schranks nach rechts, y ab Vorderkante Front nach hinten (negativ = davor), z ab Boden.
   b, t, h = Ausdehnung nach rechts, hinten, oben, das kleinste ist die Dicke. In die Zeichnung kommt eine Platte erst mit ok: von einer Person bestätigt, mit Bezeichnung für cadt. */
import {INNEN, innenOben, tablarHoehen, unten, linksVon, korpus, sicht, gruppen, feldHoehe, abdeckung, mass, fest} from './skizze.js';

const S = 19, FUGE = 4, TOL = .05;
export const PLATTEN = 20, MAT = {front: 'wie Fronten', korpus: 'wie Korpus'}, KBEZ = {TAB: 'Tablar', MISE: 'Mittelseite', SISE: 'Sichtseite', BLATT: 'Abdeckung Holz', BLEN: 'Blende', BEIS: 'Beistoss', RW: 'Rückwand', SOVO: 'Sockel vorne', FEFR: 'Festfront', ZWBO: 'Zwischenboden', TI_BL: 'Tischblatt', TRAVV: 'Travers vorne', TRAVH: 'Travers hinten'};
export const PMASS = {x: ['von links', -3000, 15000], y: ['ab Front nach hinten', -3000, 3000], z: ['ab Boden', 0, 3500], b: ['breit', 3, 12000], t: ['tief', 3, 3000], h: ['hoch', 3, 3500]};
export const kbezGut = t => /^[A-Za-z][A-Za-z0-9_]{1,39}$/.test(t);
/** Eingabe zu einer Bezeichnung: mit eingelesener Liste [[KBEZ, Name]] nur, was darin steht, in deren Schreibweise. '' = geht nicht */
export function kbezLies(t, liste){ const v = String(t).trim(); if (liste && liste.length) { const x = liste.find(z => z[0] === v) || liste.find(z => z[0].toUpperCase() === v.toUpperCase()); return x ? x[0] : ''; } return kbezGut(v) ? v.toUpperCase() : ''; }
/** KBEZ.csv aus dem CAD: braucht eine Spalte KBEZ, der Name steht in TBEZ_DE */
export function kbezListe(csv){
  const zeilen = []; let z = [], w = '', q = false; for (const c of String(csv).replace(/^\ufeff/, '').replace(/\r\n?/g, '\n') + '\n') { if (c === '"') q = !q; else if (!q && (c === ';' || c === '\n')) { z.push(w.trim()); w = ''; if (c === '\n') { zeilen.push(z); z = []; } } else w += c; }
  const k = (zeilen[0] || []).indexOf('KBEZ'), n = (zeilen[0] || []).indexOf('TBEZ_DE'), da = new Map(); if (k < 0) return []; for (const r of zeilen.slice(1)) if (kbezGut(r[k] || '') && !da.has(r[k]) && da.size < 4000) da.set(r[k], text(n < 0 ? '' : r[n], 90)); return [...da];
}
const text = (t, n) => String(t ?? '').replace(/[\x00-\x1f\x7f]/g, ' ').trim().slice(0, n);
export const platteNeu = s => ({name: 'Platte', x: mass(s.breite.mm), y: mass(0), z: mass(0), b: mass(S, 'standard'), t: mass(s.tiefe.mm), h: mass(700), mat: 'front', kbez: '', ok: false});
export const liesPlatten = l => (Array.isArray(l) ? l : []).slice(0, PLATTEN).filter(p => p && typeof p === 'object').map(p => { const r = {name: text(p.name, 40) || 'Platte'}; for (const [k, [, a, b]] of Object.entries(PMASS)) { const m = mass(p[k] && p[k].mm, p[k] && p[k].woher); m.mm = Math.min(b, Math.max(a, m.mm)); r[k] = m; } const kb = text(p.kbez, 40); r.mat = p.mat === 'korpus' ? 'korpus' : 'front'; r.kbez = kbezGut(kb) ? kb : ''; r.ok = p.ok === true && !!r.kbez; return r; });
export const kasten = p => [p.x.mm, p.y.mm, p.z.mm, p.x.mm + p.b.mm, p.y.mm + p.t.mm, p.z.mm + p.h.mm], dicke = p => Math.min(p.b.mm, p.t.mm, p.h.mm);
const gleich = (a, b) => a.name === b.name && Object.keys(PMASS).every(k => a[k].mm === b[k].mm);
/** Bestätigungen gelten nur, solange Name und Masse gleich bleiben. Was von Claude kommt, ist sonst immer unbestätigt. */
export function uebernimmBestaetigung(neu, alt){ for (const p of neu) { const a = (alt || []).find(x => gleich(x, p)); p.ok = !!(a && a.ok); p.kbez = a ? a.kbez : ''; if (a) p.mat = a.mat; } return neu; }

/** Lage aller Bauteile [x0, y0, z0, x1, y1, z1], gleich gerechnet wie in pipeline/skizze_bau.py und cadt_bau.py */
export function koerper(s){
  const l = [], B = s.breite.mm, H = s.hoehe.mm, T = s.tiefe.mm, SO = s.sockel.mm, DB = s.deckenblende.mm, F = s.felder, n = F.length, zu = (name, x0, y0, z0, x1, y1, z1, front = 0) => l.push({name, front, k: [x0, y0, z0, x1, y1, z1]});
  const ni = F.map(f => f.zonen.some(z => z.art === 'nische')), gr = [s.blendeLinks.mm + (s.sichtLinks ? S : 0)];
  F.forEach((f, i) => {
    const x0 = linksVon(s, i) + (sicht(s, i, 0) ? S : 0), x1 = linksVon(s, i) + f.breite.mm - (sicht(s, i, 1) ? S : 0), b = x1 - x0, re = [0, b], wo = `Feld ${i + 1}: `;
    for (const [q, nb] of [[0, i - 1], [1, i + 1]]) { const da = nb >= 0 && nb < n, v = sicht(s, i, q) || da && sicht(s, nb, 1 - q) ? 2 : ni[i] && da && !ni[nb] ? -2 : !ni[i] && da && ni[nb] ? 2 : 0; re[q] += q ? -v : v; }
    f.zonen.forEach((z, j) => {
      const u = unten(s, i, j), h = z.hoehe.mm, TK = z.art === 'nische' ? T : T - S - 2.5, v = T - TK, a = x0 + S, e = x1 - S;
      zu(wo + 'Seite', x0, v, u, a, T, u + h); zu(wo + 'Seite', e, v, u, x1, T, u + h); zu(wo + 'Boden', a, v, u, e, T, u + S); zu(wo + 'Deckel', a, v, u + h - S, e, T, u + h); zu(wo + 'Rückwand', a, T - 20, u + S, e, T - 12, u + h - S);
      const tab = t => zu(wo + 'Tablar', a + .5, v + 10, u + t, e - .5, T - 28, u + t + S); tablarHoehen(s, i, j).forEach(tab); if (z.stange.mm) tab(z.stange.mm - u);
      if (innenOben(z)) for (let k = 0; k < z.innen; k++) { const R = INNEN[z.innenArt]; zu(wo + 'Innenschublade', a + 3, v + 10, u + S + k * R + 3, e - 3, v + 10 + S, u + S + (k + 1) * R); }
      if (z.art === 'nische') return; const un = j && f.zonen[j - 1].art === 'nische' ? 2 : 0, ob = h - (f.zonen[j + 1] && f.zonen[j + 1].art === 'nische' ? 2 : 0), fr = (p, q, c, d) => zu(wo + 'Front', x0 + p + 2, 0, u + c, x0 + q - 2, S, u + d - FUGE, 1);
      if (z.art === 'doppeltuer') { const mi = (re[0] + re[1]) / 2; fr(re[0], mi, un, ob); fr(mi, re[1], un, ob); } else if (z.art === 'schubladen') for (let k = 0; k < z.anzahl; k++) { const E = (ob - un) / z.anzahl; fr(re[0], re[1], un + k * E, un + (k + 1) * E); } else fr(re[0], re[1], un, ob);
    }); const o = feldHoehe(s, i) - abdeckung(s, i), li = i ? linksVon(s, i) : 0, r = i < n - 1 ? linksVon(s, i + 1) : B; if (sicht(s, i, 0)) zu(i ? wo + 'Sichtseite' : 'Sichtseite links', li, 0, i ? SO : 0, li + S, T, o); if (sicht(s, i, 1)) zu(i < n - 1 ? wo + 'Sichtseite' : 'Sichtseite rechts', r - S, 0, i < n - 1 ? SO : 0, r, T, o); gr.push(linksVon(s, i) + f.breite.mm);
  }); if (s.sichtRechts) gr[n] -= S;
  if (SO) { zu('Sockel', s.sichtLinks ? S : 0, 50, 0, B - (s.sichtRechts ? S : 0), 69, SO); const hi = T - 80; if (hi - 69 > 80) { zu('Sockel hinten', gr[0], hi, 0, gr[n], hi + S, SO); gr.forEach((g, k) => { const x = k === 0 ? gr[0] : k === n ? gr[n] - S : g - 10; zu('Sockel Travers', x, 69, 0, x + S, hi, SO); }); } }
  for (const g of gruppen(s)) if (g.d) zu('Abdeckung', g.a, 0, g.h - S, g.e, T, g.h); else if (DB && !g.n) zu('Deckenblende', g.a + (g.li ? 23 : 0), 0, H - DB + 2, g.e - (g.re ? 23 : 0), S, H); if (s.blendeLinks.mm) zu('Blende links', 0, 0, SO + 2, s.blendeLinks.mm - (ni[0] ? 4 : 2), S, SO + korpus(s, 0) - 2); if (s.blendeRechts.mm) zu('Blende rechts', B - s.blendeRechts.mm + (ni[n - 1] ? 4 : 2), 0, SO + 2, B, S, SO + korpus(s, n - 1) - 2);
  const ti = s.tisch; if (ti && ti.seite) { const r = ti.seite === 'rechts', a = r ? B : -ti.breite.mm, e = r ? B + ti.breite.mm : 0, v = T - ti.tiefe.mm, h = ti.hoehe.mm; zu('Tischplatte', a, v, h - S, e, T, h); if (ti.wange) zu('Wange Tisch', r ? e - S : a, v, 0, r ? e : a + S, T, h - S); } return l;
}
const ueber = (a, b) => Math.min(...[0, 1, 2].map(k => Math.min(a[k + 3], b[k + 3]) - Math.max(a[k], b[k])));
/** liegen an: in einer Richtung höchstens 1 mm auseinander, in den anderen übereinander */
const beruehrt = (a, b) => { const d = [0, 1, 2].map(k => Math.min(a[k + 3], b[k + 3]) - Math.max(a[k], b[k])); return d.filter(v => v > 5).length >= 2 && d.every(v => v >= -1); };
/** Je Platte {fehler, warnung}: Texte. Fehler verhindern das Bestätigen. */
export function pruefePlatten(s){
  const P = s.platten || []; if (!P.length) return []; const K = koerper(s), k = P.map(kasten), T = s.tiefe.mm, halt = k.map(q => q[2] <= .5 || Math.abs(q[4] - T) <= 1 || K.some(t => !t.front && beruehrt(q, t.k)));
  for (let neu = true; neu;) { neu = false; k.forEach((q, i) => { if (!halt[i] && k.some((w, j) => halt[j] && beruehrt(q, w))) halt[i] = neu = true; }); }
  return P.map((p, i) => { const q = k[i], d = dicke(p), fehler = [], warnung = [], in_ = [...new Set(K.filter(t => ueber(q, t.k) > TOL).map(t => t.name)), ...k.flatMap((w, j) => j !== i && ueber(q, w) > TOL ? [`Platte ${j + 1}, ${P[j].name}`] : [])];
    if (d < 8 || d > 60) fehler.push(`Die Dicke ist ${d} mm. Es gehen 8 bis 60.`); if (in_.length) fehler.push(`Steckt in: ${in_.slice(0, 4).join(', ')}${in_.length > 4 ? ` und ${in_.length - 4} weiteren` : ''}.`);
    if (!halt[i]) warnung.push('Hängt in der Luft: liegt weder auf dem Boden noch am Schrank noch an der Wand dahinter auf.'); if (d !== S && !fehler.length) warnung.push(`${d} mm dick, das Material hat 19 mm. In cadt anpassen.`); if (q[4] > T + .5) warnung.push('Ragt hinten über den Schrank hinaus, in die Wand.');
    if (K.some(t => t.front && ueber([q[0], -1e5, q[2], q[3], 1e5, q[5]], t.k) > 5 && q[1] < -.5)) warnung.push('Steht vor einer Front. Prüfen, ob sie aufgeht.'); return {fehler, warnung}; });
}
export const plattenOffen = s => (s.platten || []).filter(p => !p.ok).length;
export const plattenGeschaetzt = s => (s.platten || []).flatMap((p, i) => p.ok ? Object.entries(PMASS).filter(([k]) => !fest(p[k])).map(([k, [n]]) => [`Platte ${i + 1}, ${p.name}, ${n}`, p[k].mm, p[k].woher]) : []);

/** Ansicht von oben, nur mit freien Platten nötig. wahl: gewählte Platte ab 0 */
export function aufsicht(s, o = {}){
  const P = s.platten || [], k = P.map(kasten), ti = s.tisch && s.tisch.seite ? s.tisch : null, B = s.breite.mm, T = s.tiefe.mm, tb = ti ? ti.breite.mm : 0, re = ti && ti.seite === 'rechts';
  const X0 = Math.min(0, ti && !re ? -tb : 0, ...k.map(q => q[0])), X1 = Math.max(B, re ? B + tb : 0, ...k.map(q => q[3])), Y0 = Math.min(0, ti ? T - ti.tiefe.mm : 0, ...k.map(q => q[1])), Y1 = Math.max(T, ...k.map(q => q[4])), m = Math.max(X1 - X0, 1000) / 50, fs = Math.max((X1 - X0) / 38, 60), v = y => Y1 - y;
  const r = (x0, y0, x1, y1, c, mehr = '') => `<rect class="${c}" x="${x0}" y="${v(y1)}" width="${x1 - x0}" height="${y1 - y0}"${mehr}/>`, t = (x, y, w, c = 'sk-t') => `<text class="${c}" x="${x}" y="${v(y) + fs * .35}" font-size="${fs}" text-anchor="middle">${w}</text>`;
  return `<svg xmlns="http://www.w3.org/2000/svg" class="sk sk-auf" viewBox="${X0 - m} ${-m} ${X1 - X0 + 2 * m} ${Y1 - Y0 + 2 * m + fs * 1.6}" role="img" aria-label="Ansicht von oben">${o.druck ? `<style>${o.druck}</style><rect x="${X0 - m}" y="${-m}" width="${X1 - X0 + 2 * m}" height="${Y1 - Y0 + 2 * m + fs * 1.6}" fill="#fff"/>` : ''}${r(0, 0, B, T, 'sk-bl')}${t(B / 2, T / 2, 'Schrank')}${ti ? r(re ? B : -tb, T - ti.tiefe.mm, re ? B + tb : 0, T, 'sk-si') + t(re ? B + tb / 2 : -tb / 2, T - ti.tiefe.mm / 2, 'Tisch') : ''}<line class="sk-m" x1="${X0}" y1="${v(T)}" x2="${X1}" y2="${v(T)}"/>${P.map((p, i) => `<g${o.tippen ? ` data-platte="${i}" tabindex="0" role="button" aria-label="Platte ${i + 1}"` : ''}${o.wahl === i ? ' class="sk-an"' : ''}>${r(k[i][0], k[i][1], k[i][3], k[i][4], p.ok ? 'sk-pl' : 'sk-pu')}${t((k[i][0] + k[i][3]) / 2, (k[i][1] + k[i][4]) / 2, 'P' + (i + 1))}</g>`).join('')}<text class="sk-t" x="${(X0 + X1) / 2}" y="${Y1 - Y0 + fs * 1.3}" font-size="${fs * .8}" text-anchor="middle">von oben, vorne ist unten</text></svg>`;
}
