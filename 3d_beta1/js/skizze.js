/* 3D aus einer Skizze: die Beschreibung eines geraden Schranks. Wird auf Gerät und Server gleich gerechnet, die Platten selbst rechnet pipeline/skizze_bau.py.
   Schrank = {breite, hoehe, tiefe, sockel, deckenblende, blendeLinks, blendeRechts: Mass, sichtLinks, sichtRechts, felder: [{breite: Mass, zonen: [{art, hoehe: Mass, anzahl, anschlag, tablare, stange: Mass, innen, innenArt}]}], tisch: {seite, breite, hoehe, tiefe: Mass, wange}, fragen, hinweise}
   Mass = {mm, woher}. woher: du (eingegeben), skizze (dort angeschrieben), geschaetzt, standard. Felder von links, Zonen von unten nach oben ab Oberkante Sockel.
   stange: Unterkante des Tablars mit Kleiderstange ab Boden, 0 = keine. tablare zählt ohne dieses.
   innen: Anzahl Innenschubladen hinter der Türe, unten im Schrank. innenArt: Höhe des Auszugs (M, C, F). Mit Tablaren liegt das unterste direkt über den Schubladen.
   tisch: seitlich angebaut, seite '' = keiner. breite kommt zur Schrankbreite dazu, hoehe = Oberkante Platte, hinten bündig mit dem Schrank, wange = Platte als Fuss aussen. */
export const WOHER = ['du', 'skizze', 'geschaetzt', 'standard'], ZONE = {tuer: 'Türe', doppeltuer: 'Doppeltüre', schubladen: 'Schubladen', klappe: 'Klappe', nische: 'Nische, offen'}, WAS = ['tablare', 'anzahl', 'innen', 'anschlag', 'art', 'sonst'];
/** Platz je Innenschublade in mm. Gleich wie INNEN in pipeline/skizze_bau.py */
export const INNEN = {M: 130, C: 210, F: 270}, INNEN_MAX = 6, mitInnen = z => z.art === 'tuer' || z.art === 'doppeltuer', innenOben = z => z.innen ? S + z.innen * INNEN[z.innenArt] + 3 : 0;
export const RAHMEN = {breite: ['Breite', 200, 12000], hoehe: ['Höhe', 200, 3500], tiefe: ['Tiefe', 150, 1200], sockel: ['Sockel', 0, 400], deckenblende: ['Deckenblende', 0, 800], blendeLinks: ['Blende links', 0, 500], blendeRechts: ['Blende rechts', 0, 500]};
export const TISCH = {breite: ['Tisch, Breite', 200, 3000, 1000], hoehe: ['Tisch, Höhe', 300, 1200, 740], tiefe: ['Tisch, Tiefe', 150, 1200, 600]};
const FELDER = 16, ZONEN = 8, MIN_B = 150, MIN_H = 80, S = 19, SICHTFUGE = 23;
const ganz = v => Number.isFinite(Number(v)) ? Math.round(Number(v)) : 0, zw = (v, a, b) => Math.min(b, Math.max(a, ganz(v))), text = (t, n) => String(t ?? '').replace(/[\x00-\x1f\x7f]/g, ' ').trim().slice(0, n);
export const mass = (mm, woher = 'geschaetzt') => ({mm: ganz(mm), woher: WOHER.includes(woher) ? woher : 'geschaetzt'}), fest = m => m.woher === 'du' || m.woher === 'skizze';
const liesMass = (m, a, b) => mass(zw(m && m.mm, a, b), m && m.woher);
const tischNeu = t => { const da = !!t && typeof t === 'object', r = {seite: da && ['links', 'rechts'].includes(t.seite) ? t.seite : ''}; for (const [k, [, a, b, v]] of Object.entries(TISCH)) r[k] = da && t[k] && t[k].mm ? liesMass(t[k], a, b) : mass(v); r.wange = !da || t.wange !== false; return r; };
export const zoneNeu = (art = 'tuer', mm = 1000) => ({art, hoehe: mass(mm), anzahl: art === 'schubladen' ? 3 : 0, anschlag: art === 'tuer' ? 'links' : '', tablare: art === 'tuer' || art === 'doppeltuer' ? 3 : 0, stange: mass(0), innen: 0, innenArt: 'C'});
export function schrankNeu(b, h, t){
  const s = {breite: mass(b, 'du'), hoehe: mass(h, 'du'), tiefe: mass(t, 'du'), sockel: mass(h > 600 ? 100 : 0, 'standard'), deckenblende: mass(0, 'standard'), blendeLinks: mass(0, 'standard'), blendeRechts: mass(0, 'standard'), sichtLinks: false, sichtRechts: false, tisch: tischNeu(), felder: [], fragen: [], hinweise: []};
  const n = Math.max(1, Math.round(b / 1000)); for (let i = 0; i < n; i++) s.felder.push({breite: mass(b / n), zonen: [Object.assign(zoneNeu(b / n > 650 ? 'doppeltuer' : 'tuer', h - s.sockel.mm))]}); return ausgleichen(s);
}
/** Prüft und kürzt, was von Claude oder aus dem Speicher kommt. Gibt einen Schrank oder null. */
export function pruefeSchrank(x){
  if (!x || typeof x !== 'object' || !Array.isArray(x.felder) || !x.felder.length || x.felder.length > FELDER) return null; const s = {};
  for (const [k, [, a, b]] of Object.entries(RAHMEN)) s[k] = liesMass(x[k], a, b); s.sichtLinks = x.sichtLinks === true; s.sichtRechts = x.sichtRechts === true; s.tisch = tischNeu(x.tisch);
  s.felder = x.felder.map(f => ({breite: liesMass(f && f.breite, 1, 12000), zonen: (f && Array.isArray(f.zonen) ? f.zonen : []).slice(0, ZONEN).filter(z => z && Object.hasOwn(ZONE, z.art)).map(z => ({art: z.art, hoehe: liesMass(z.hoehe, 1, 3500),
    anzahl: z.art === 'schubladen' ? zw(z.anzahl, 1, 12) : 0, anschlag: z.art === 'tuer' ? z.anschlag === 'rechts' ? 'rechts' : 'links' : '', tablare: z.art === 'schubladen' ? 0 : zw(z.tablare, 0, 20), stange: z.art === 'schubladen' || z.art === 'klappe' ? mass(0) : liesMass(z.stange, 0, 3500), innen: mitInnen(z) ? zw(z.innen, 0, INNEN_MAX) : 0, innenArt: Object.hasOwn(INNEN, z.innenArt) ? z.innenArt : 'C'}))}));
  if (s.felder.some(f => !f.zonen.length)) return null;
  s.fragen = (Array.isArray(x.fragen) ? x.fragen : []).slice(0, 6).map(q => ({frage: text(q && q.frage, 240), feld: zw(q && q.feld, 0, s.felder.length), zone: zw(q && q.zone, 0, ZONEN), was: WAS.includes(q && q.was) ? q.was : 'sonst', moeglich: (Array.isArray(q && q.moeglich) ? q.moeglich : []).slice(0, 5).map(t => text(t, 40)).filter(Boolean)})).filter(q => q.frage);
  for (const q of s.fragen) if (q.was !== 'sonst' && !ziel(s, q)) q.was = 'sonst';
  s.hinweise = (Array.isArray(x.hinweise) ? x.hinweise : []).slice(0, 12).map(t => text(t, 300)).filter(Boolean); return s;
}
const ziel = (s, q) => ((s.felder[q.feld - 1] || {}).zonen || [])[q.zone - 1] || null;
/** Antwort auf eine Frage einsetzen. false = dafür braucht es eine Änderung von Hand */
export function antworte(s, i, wahl){
  const q = s.fragen[i], z = q && ziel(s, q); if (!q) return false; const n = parseInt((/\d+/.exec(wahl) || [])[0], 10); let ok = false;
  if (z && q.was === 'tablare' && z.art !== 'schubladen' && n <= 20) { z.tablare = n; ok = true; } if (z && q.was === 'anzahl' && z.art === 'schubladen' && n > 0 && n <= 12) { z.anzahl = n; ok = true; } if (z && q.was === 'innen' && mitInnen(z) && n <= INNEN_MAX) { z.innen = n; ok = true; }
  if (z && q.was === 'anschlag' && z.art === 'tuer' && /links|rechts/i.test(wahl)) { z.anschlag = /links/i.test(wahl) ? 'links' : 'rechts'; ok = true; }
  if (z && q.was === 'art') { const a = Object.keys(ZONE).find(k => k === wahl || ZONE[k].toLowerCase() === wahl.toLowerCase()); if (a) { artSetzen(z, a); ok = true; } }
  if (ok) s.fragen.splice(i, 1); return ok;
}
export function artSetzen(z, art){ const n = zoneNeu(art, z.hoehe.mm); n.hoehe = z.hoehe; if (n.tablare && z.tablare) n.tablare = z.tablare; if (art === 'tuer' || art === 'doppeltuer') { n.stange = z.stange; n.innen = z.innen || 0; n.innenArt = z.innenArt || 'C'; } Object.assign(z, n); }

/** Verteilt, was noch nicht feststeht, im bisherigen Verhältnis auf das Soll (auf 10 mm, der Rest beim grössten). '' oder Fehlertext */
function verteile(l, soll, min, was){
  const frei = l.filter(m => !fest(m)), da = l.filter(fest).reduce((s, m) => s + m.mm, 0), rest = soll - da;
  if (!frei.length) return rest === 0 ? '' : `${was}: zusammen ${da} statt ${soll} mm, also ${Math.abs(rest)} mm zu ${rest > 0 ? 'wenig' : 'viel'}.`;
  if (rest < min * frei.length) return `${was}: Für die übrigen Teile bleiben nur ${rest} mm.`;
  const alt = frei.reduce((s, m) => s + Math.max(1, m.mm), 0); if (alt === rest && frei.every(m => m.mm >= min)) return '';
  for (const m of frei) m.mm = Math.max(min, Math.round(Math.max(1, m.mm) * rest / alt / 10) * 10);
  for (let k = 0; k < 40; k++) { const d = rest - frei.reduce((s, m) => s + m.mm, 0); if (!d) break; const g = frei.reduce((a, m) => m.mm > a.mm ? m : a); g.mm = Math.max(min, g.mm + d); } return '';
}
/** Macht die Summen passend. s.fehler: was nicht aufgeht, mit Ort */
export function ausgleichen(s){
  const fehler = [], zu = (t, feld = 0) => t && fehler.push({text: t, feld}); const ti = s.tisch = s.tisch || tischNeu(); if (s.sichtLinks || ti.seite === 'links') s.blendeLinks = mass(0, 'standard'); if (s.sichtRechts || ti.seite === 'rechts') s.blendeRechts = mass(0, 'standard');
  zu(verteile(s.felder.map(f => f.breite), s.breite.mm - s.blendeLinks.mm - s.blendeRechts.mm, MIN_B, 'Breite der Felder')); const k = korpus(s);
  s.felder.forEach((f, i) => zu(verteile(f.zonen.map(z => z.hoehe), k, MIN_H, `Feld ${i + 1}, Höhen`), i + 1));
  s.felder.forEach((f, i) => { if (f.breite.mm < MIN_B) zu(`Feld ${i + 1} ist nur ${f.breite.mm} mm breit.`, i + 1); f.zonen.forEach((z, n) => { const h = z.hoehe.mm, v = `Feld ${i + 1}, ${ZONE[z.art]}`; if (h < MIN_H) zu(`${v}: nur ${h} mm hoch.`, i + 1); if (z.art === 'schubladen' && h / z.anzahl < 70) zu(`${v}: ${z.anzahl} Schubladen haben auf ${h} mm keinen Platz.`, i + 1);
    const u = unten(s, i, n); if (z.stange.mm && (z.stange.mm < u + 100 || z.stange.mm > u + h - 2 * S - 30)) zu(`${v}: Die Kleiderstange auf ${z.stange.mm} mm liegt ausserhalb des Schranks.`, i + 1); const io = innenOben(z); if (io && (io > h - 2 * S - 40 || z.stange.mm && io + S > z.stange.mm - u - 340)) zu(`${v}: ${z.innen} Innenschubladen Höhe ${z.innenArt} haben keinen Platz.`, i + 1); else if (z.tablare && tablarHoehen(s, i, n).some((t, k, l) => t - (k ? l[k - 1] : 0) < S + 60)) zu(`${v}: ${z.tablare} Tablare haben keinen Platz.`, i + 1); }); });
  for (const [m, t] of [[s.deckenblende.mm, 'Deckenblende'], [s.blendeLinks.mm, 'Blende links'], [s.blendeRechts.mm, 'Blende rechts']]) if (m > 0 && m < 30) zu(`${t}: ${m} mm ist zu schmal, mindestens 30.`); if (s.sockel.mm > 0 && s.sockel.mm < 40) zu(`Sockel: ${s.sockel.mm} mm ist zu niedrig, mindestens 40.`);
  if (ti.seite) { for (const [k, [n, a, b]] of Object.entries(TISCH)) if (ti[k].mm < a || ti[k].mm > b) zu(`${n}: Bitte ${a} bis ${b} mm.`); if (ti.hoehe.mm > s.hoehe.mm) zu('Der Tisch ist höher als der Schrank.'); }
  s.fehler = fehler; return s;
}
export const korpus = s => s.hoehe.mm - s.sockel.mm - s.deckenblende.mm, unten = (s, i, n) => s.sockel.mm + s.felder[i].zonen.slice(0, n).reduce((a, z) => a + z.hoehe.mm, 0), linksVon = (s, i) => s.blendeLinks.mm + s.felder.slice(0, i).reduce((a, f) => a + f.breite.mm, 0);
/** Unterkanten der Tablare ab Unterkante Korpus. Mit Kleiderstange bleiben darunter 1000 mm frei. Gleich gerechnet wie in pipeline/skizze_bau.py */
export function tablarHoehen(s, i, n){
  const z = s.felder[i].zonen[n], h = z.hoehe.mm, k = z.tablare, io = innenOben(z); if (!k) return [];
  if (io) { const e = k - 1, zu = z.stange.mm ? z.stange.mm - unten(s, i, n) - 1040 - io : 0, f = (h - 2 * S - io - e * S) / k; return Array.from({length: k}, (_, j) => !j ? io : Math.round(z.stange.mm ? io + j * zu / e : io + S + j * f + (j - 1) * S)); } if (z.stange.mm) { const o = z.stange.mm - unten(s, i, n) - 1040; return Array.from({length: k}, (_, j) => Math.round((j + 1) * o / k)); }
  const f = (h - 2 * S - k * S) / (k + 1); return Array.from({length: k}, (_, j) => Math.round(S + (j + 1) * f + j * S));
}
/** Worauf man achten soll. Blockiert nichts. */
export function hinweise(s){
  const l = [], h = korpus(s), dia = Math.round(Math.hypot(Math.max(...s.felder.flatMap(f => f.zonen.map(z => z.hoehe.mm))), s.tiefe.mm));
  s.felder.forEach((f, i) => { const b = f.breite.mm, licht = b - 2 * S - (i === 0 && s.sichtLinks || i === s.felder.length - 1 && s.sichtRechts ? S : 0);
    for (const z of f.zonen) if (z.innen) l.push(`Feld ${i + 1}: ${z.innen} Innenschublade${z.innen > 1 ? 'n' : ''} Höhe ${z.innenArt}, je ${INNEN[z.innenArt]} mm Platz (Vorgabe des Programms). Die Bänder dürfen offen nicht in den Schrank vorstehen, sonst braucht es Distanzleisten.`);
    if (f.zonen.some(z => z.tablare || z.stange.mm) && licht > 900) l.push(`Feld ${i + 1}: Tablare ${licht} mm lang ohne Mittelseite, Durchbiegung prüfen.`); if (b > 650 && f.zonen.some(z => z.art === 'tuer')) l.push(`Feld ${i + 1}: Eine einzelne Türe mit ${b} mm Breite ist sehr breit.`); if (f.zonen.some(z => z.art === 'schubladen' && z.hoehe.mm / z.anzahl < 140)) l.push(`Feld ${i + 1}: Die Schubladenfronten sind niedrig, den Auszug in cadt anpassen.`); });
  const ti = s.tisch; if (ti && ti.seite) { l.push(`Tisch ${ti.seite}: Platte 19 mm${ti.wange ? ' auf einer Wange' : ' ohne Fuss'}, hinten bündig mit dem Schrank. Die Befestigung an Schrank und Wand ist nicht gezeichnet.`); if (ti.breite.mm > 900) l.push(`Tisch: Platte ${ti.breite.mm} mm lang und nur 19 mm dick, Durchbiegung prüfen oder eine Traverse ergänzen.`); if (ti.tiefe.mm > s.tiefe.mm) l.push('Tisch: Er steht vorne über den Schrank vor. Prüfen, ob die Türe daneben ganz aufgeht.'); if (!(ti.seite === 'links' ? s.sichtLinks : s.sichtRechts)) l.push(`Tisch ${ti.seite}: Über dem Tisch sieht man die Schrankseite, sie ist jetzt keine Sichtseite.`); }
  if (dia > s.hoehe.mm && h > 1500) l.push(`Aufstellen: Der höchste Korpus braucht zum Kippen ${dia} mm. Ist der Raum nicht höher, lässt er sich nicht liegend aufrichten.`); if (s.breite.mm > 2780 && (s.sockel.mm || s.deckenblende.mm)) l.push(`Sockel und Deckenblende sind bis ${s.breite.mm} mm lang. Plattenlänge und Transport prüfen, sonst teilen.`); return l;
}
/** Was der Bericht als Annahme nennt */
export function geschaetzt(s){ const l = [], r = (n, m) => { if (!fest(m)) l.push([n, m.mm, m.woher]); }; for (const [k, [n]] of Object.entries(RAHMEN)) if (s[k].mm || s[k].woher === 'geschaetzt') r(n, s[k]); if (s.tisch && s.tisch.seite) for (const [k, [n]] of Object.entries(TISCH)) r(n, s.tisch[k]); s.felder.forEach((f, i) => { r(`Feld ${i + 1}, Breite`, f.breite); if (f.zonen.length > 1) f.zonen.forEach(z => r(`Feld ${i + 1}, ${ZONE[z.art]}, Höhe`, z.hoehe)); f.zonen.forEach(z => z.stange.mm && r(`Feld ${i + 1}, Kleiderstange ab Boden`, z.stange)); }); return l; }

/** Vorderansicht als SVG. o: {wahl: [Feld, Zone] ab 0, masse, tippen}. Farben kommen von aussen über CSS (sk-*), mit druck fest eingesetzt. */
export function ansicht(s, o = {}){
  const B = s.breite.mm, H = s.hoehe.mm, ti = s.tisch && s.tisch.seite ? s.tisch : null, TB = ti ? ti.breite.mm : 0, TL = ti && ti.seite === 'links' ? TB : 0, W = B + TB, m = Math.max(W, H) / 100, r = [], esc = t => String(t).replace(/[&<>"]/g, c => ({'&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;'}[c])), y = z => H - z, fs = Math.max(W / 38, H / 34);
  const q = (x0, z0, x1, z1, k, mehr = '') => r.push(`<rect class="${k}" x="${x0}" y="${y(z1)}" width="${Math.max(0, x1 - x0)}" height="${Math.max(0, z1 - z0)}"${mehr}/>`), li = (x0, z0, x1, z1, k) => r.push(`<line class="${k}" x1="${x0}" y1="${y(z0)}" x2="${x1}" y2="${y(z1)}"/>`), t = (x, z, w, k = 'sk-t', a = 'middle', g = fs) => r.push(`<text class="${k}" x="${x}" y="${y(z) + g * .35}" font-size="${g}" text-anchor="${a}">${esc(w)}</text>`);
  const KS = s.sockel.mm, KO = H - s.deckenblende.mm, x0 = s.sichtLinks ? 0 : 0;
  if (KS) q(s.sichtLinks ? S : x0, 0, s.sichtRechts ? B - S : B, KS, 'sk-so'); if (s.deckenblende.mm) q(s.sichtLinks ? SICHTFUGE : 0, KO + 2, s.sichtRechts ? B - SICHTFUGE : B, H, 'sk-bl'); if (s.blendeLinks.mm) q(0, KS, s.blendeLinks.mm - 2, KO, 'sk-bl'); if (s.blendeRechts.mm) q(B - s.blendeRechts.mm + 2, KS, B, KO, 'sk-bl');
  if (s.sichtLinks) q(0, 0, S, H, 'sk-si'); if (s.sichtRechts) q(B - S, 0, B, H, 'sk-si');
  s.felder.forEach((f, i) => { const a = linksVon(s, i) + (i === 0 && s.sichtLinks ? S : 0), e = linksVon(s, i) + f.breite.mm - (i === s.felder.length - 1 && s.sichtRechts ? S : 0), mi = (a + e) / 2;
    f.zonen.forEach((z, n) => { const u = unten(s, i, n), h = z.hoehe.mm, ob = u + h, an = o.wahl && o.wahl[0] === i && o.wahl[1] === n; r.push(`<g${o.tippen ? ` data-zone="${i}.${n}" tabindex="0" role="button" aria-label="Feld ${i + 1}, ${esc(ZONE[z.art])}"` : ''}${an ? ' class="sk-an"' : ''}>`);
      q(a + 2, u + 2, e - 2, ob - 2, z.art === 'nische' ? 'sk-ni' : 'sk-fr'); const T = tablarHoehen(s, i, n); for (const v of T) li(a + S, u + v + S / 2, e - S, u + v + S / 2, z.art === 'nische' ? 'sk-l' : 'sk-g'); if (z.stange.mm) { li(a + S, z.stange.mm, e - S, z.stange.mm, 'sk-g'); li(a + S * 2, z.stange.mm - 50, e - S * 2, z.stange.mm - 50, 'sk-st'); }
      for (let k = 0; k < z.innen; k++) { const R = INNEN[z.innenArt], v0 = u + S + k * R + 8, v1 = u + S + (k + 1) * R - 8, p0 = a + S + 14, p1 = e - S - 14; li(p0, v0, p1, v0, 'sk-is'); li(p0, v1, p1, v1, 'sk-is'); li(p0, v0, p0, v1, 'sk-is'); li(p1, v0, p1, v1, 'sk-is'); }
      const zeig = (p0, p1, sp) => { const lx = sp === 'links' ? p0 : p1, sx = sp === 'links' ? p1 : p0; li(sx, u + 4, lx, u + h / 2, 'sk-b'); li(sx, ob - 4, lx, u + h / 2, 'sk-b'); };
      if (z.art === 'tuer') zeig(a + 4, e - 4, z.anschlag); if (z.art === 'doppeltuer') { li(mi, u, mi, ob, 'sk-l'); zeig(a + 4, mi - 2, 'links'); zeig(mi + 2, e - 4, 'rechts'); } if (z.art === 'klappe') { li(a + 4, u + 4, mi, ob - 4, 'sk-b'); li(e - 4, u + 4, mi, ob - 4, 'sk-b'); }
      if (z.art === 'schubladen') for (let k = 1; k < z.anzahl; k++) li(a, u + h * k / z.anzahl, e, u + h * k / z.anzahl, 'sk-l');
      const w = z.art === 'schubladen' ? `${z.anzahl} Schubl.` : z.art === 'klappe' ? 'Klappe' : [z.stange.mm ? 'Stange' : '', z.innen ? z.innen + ' Innensch.' : '', z.tablare ? z.tablare + ' Tab' : ''].filter(Boolean).join(', ') || (z.art === 'nische' ? 'Nische' : ''); if (w && h > fs * 1.3) { const g = Math.min(fs, (e - a) / (w.length * .6)), bw = g * w.length * .56; r.push(`<rect class="sk-h" x="${mi - bw / 2}" y="${y(u + h * .5) - g * .7}" width="${bw}" height="${g * 1.4}"/>`); t(mi, u + h * .5, w, 'sk-t', 'middle', g); } r.push('</g>'); }); });
  if (ti) { const h = ti.hoehe.mm, a = TL ? -TB : B, e = a + TB, mi = (a + e) / 2; q(a, h - S, e, h, 'sk-si'); if (ti.wange) q(TL ? a : e - S, 0, TL ? a + S : e, h - S, 'sk-si'); li(a, 0, e, 0, 'sk-m'); t(mi, h / 2 + fs * .7, 'Tisch'); if (o.masse !== false) t(mi, h / 2 - fs * .7, `${h} hoch`, fest(ti.hoehe) ? 'sk-t' : 'sk-t sk-u', 'middle', Math.min(fs, TB / 5)); }
  if (o.masse !== false) { const mz = -fs * 1.5; s.felder.forEach((f, i) => { const a = linksVon(s, i), e = a + f.breite.mm, g = Math.min(fs, f.breite.mm / 2.6); li(a, mz + fs * .7, e, mz + fs * .7, 'sk-m'); li(a, mz + fs, a, mz + fs * .4, 'sk-m'); li(e, mz + fs, e, mz + fs * .4, 'sk-m'); t((a + e) / 2, mz - fs * .1, f.breite.mm, fest(f.breite) ? 'sk-t' : 'sk-t sk-u', 'middle', g); }); if (ti) { const a = TL ? -TB : B, e = a + TB; li(a, mz + fs * .7, e, mz + fs * .7, 'sk-m'); li(a, mz + fs, a, mz + fs * .4, 'sk-m'); li(e, mz + fs, e, mz + fs * .4, 'sk-m'); t((a + e) / 2, mz - fs * .1, TB, fest(ti.breite) ? 'sk-t' : 'sk-t sk-u', 'middle', Math.min(fs, TB / 2.6)); } t(B / 2, mz - fs * 1.4, `${B} × ${H} × ${s.tiefe.mm}`, 'sk-t'); }
  const ra = m * 2, ua = o.masse === false ? ra : fs * 4; return `<svg xmlns="http://www.w3.org/2000/svg" class="sk" viewBox="${-ra - TL} ${-ra} ${W + 2 * ra} ${H + ra + ua}" role="img" aria-label="Vorderansicht">${o.druck ? `<style>${DRUCK}</style><rect x="${-ra - TL}" y="${-ra}" width="${W + 2 * ra}" height="${H + ra + ua}" fill="#fff"/>` : ''}${r.join('')}</svg>`;
}
const DRUCK = '.sk rect{fill:#fff;stroke:#222;stroke-width:5}.sk .sk-ni{fill:#ead9bf}.sk .sk-so,.sk .sk-bl,.sk .sk-si{fill:#ddd}.sk line{stroke:#222;stroke-width:5}.sk .sk-g{stroke:#4a77a8;stroke-dasharray:24 14}.sk .sk-st{stroke:#4a77a8;stroke-width:14}.sk .sk-is{stroke:#4a77a8;stroke-width:5}.sk .sk-b{stroke:#999;stroke-width:3}.sk .sk-m{stroke:#666;stroke-width:3}.sk .sk-h{stroke:none}.sk text{fill:#111;font-family:Arial,sans-serif}';
