/* Produktions- und Montageplanung – Modul der Beta-Oberfläche (Wunsch Mathias 11.12.2026, nach mockup/produktionsplanung.html).
   Entscheide: Raster Stunden pro Tag (07–17 Uhr, ½ h), Zeilen = eigene Mitarbeiterliste (ohne Login, Stunden pro Tag je Person),
   alle auf einer Übersicht; Farben je Projektleitung; Soll-Zeit je Auftrag AVOR / Produktion / Montage (von der PL eingetragen);
   Planen + Abwesenheiten: Admin und Projektleitung (Recht «Planung» Bearbeiten); Werkstatt: Programm Heute/Woche + «Erledigt» melden.
   Speichern: localStorage beta-planung, Branch kontrolle planung/planung.json
   {v, mitarbeiter:{id:{id,name,kuerzel,std,aktiv,reihe,zeit,weg}}, bloecke:{id:{id,ma,nr,art,tag,von,bis,text,notiz,erledigt:{zeit,von}|null,von_name,zeit,weg}},
    abw:{id:{id,ma,art,von,bis,teil,woche,notiz,zeit,weg}}, soll:{nr:{avor,prod,mont,zeit}}}; Zusammenführen je Eintrag nach «zeit». */
(function(){
'use strict';
const B = window.BETA, H = B.h, {$, $$, esc, ls, mz, toast, modal, modalZu, jetztIso, neueId} = H;
const W = () => H.W();
const PFAD = 'planung/planung.json';
const T0 = 7, T1 = 17, SPANNE = T1 - T0;                       // sichtbare Stunden je Tag
const ARTEN = {avor:'AVOR', prod:'Produktion', mont:'Montage'};
const ART_TEXT = {...{avor:'AVOR', prod:'Produktion', mont:'Montage'}, fz:'Fahrzeug'};
const STD = 9;                                                // Standard 07:00–17:00 mit Pause 12–13 (11.12., Mathias)
const stdBasis = m => { const h = zahl(m && m.std); return !h || (h === 8.5 && !m.tage) ? STD : h; };   // 8,5 war der alte Standard
const ABW_ARTEN = ['Ferien', 'Betriebsferien', 'Sitzung', 'Kurs', 'Krank', 'Berufsschule', 'Kompensation', 'Militär/Zivildienst', 'Andere'];
// Abwesenheit für mehrere (11.12., Wunsch Mathias: Betriebsferien, Sitzung): x.alle = alle (auch später erfasste), sonst x.mas = [ids]; altes x.ma gilt weiter
const betrifft = (x, maId) => x.alle || (Array.isArray(x.mas) && x.mas.length ? x.mas.includes(maId) : x.ma === maId);
const werText = x => x.alle ? 'alle' : (Array.isArray(x.mas) && x.mas.length ? x.mas : [x.ma]).map(resName).join(', ');
const VORSCHLAEGE = ['Werkstattplanung', 'Zuschnitt', 'CNC', 'Kanten', 'Bankraum', 'Zusammenbau', 'Oberfläche', 'Beschläge', 'Verpacken', 'Montage', 'Ausmessen'];
const FARBEN = ['#8E7861', '#3f7a9c', '#6f8a3c', '#b5651d', '#7b5aa6', '#2f8f83', '#a0485d', '#5b6f8f'];
const LEER = () => ({v:1, mitarbeiter:{}, fahrzeuge:{}, bloecke:{}, abw:{}, soll:{}, komm:{}});
let P = Object.assign(LEER(), ls.json('beta-planung', {}));
const F = {woche:null, ansicht:null, tag:null, werkWoche:true, grob:false, gewaehlt:'', sel:'', kopie:null, tippEinf:false, maus:null, alleOffen:false};   // sel = ausgewählter Block, kopie = Ctrl+C, maus = Feld unter der Maus (Ctrl+V)
const RUECK = [];
// Ansicht merken (11.12., Mathias: aus dem 3D zurück → wieder in die Wochenplanung): Woche, Ansicht, Tag/Woche in sessionStorage
try { const z = JSON.parse(sessionStorage.getItem('pz-zustand') || 'null'); if (z) ['woche', 'ansicht', 'tag', 'werkWoche'].forEach(k => { if (k in z) F[k] = z[k]; }); } catch(e){}
const zustandMerken = () => { try { sessionStorage.setItem('pz-zustand', JSON.stringify({woche:F.woche, ansicht:F.ansicht, tag:F.tag, werkWoche:F.werkWoche})); } catch(e){} };
// Anderswo hin navigiert → Rücksprung in die Planung vergessen (sonst führte ein 3D aus der Auftragsseite zurück in die Planung)
addEventListener('hashchange', () => { if (!/^#\/planung/.test(location.hash)) try { sessionStorage.removeItem('zurueck-3d'); } catch(e){} });
// 3D aus der Planung geöffnet → Zurück-Knopf im 3D führt hierher (viewer/template.html liest «zurueck-3d»)
document.addEventListener('click', ev => { const l = ev.target.closest && ev.target.closest('#beta [data-pz-3d]'); if (!l) return;
  zustandMerken(); try { sessionStorage.setItem('zurueck-3d', JSON.stringify({nr:l.getAttribute('data-pz-3d'), hash:'#/planung', zeit:Date.now()})); } catch(e){} }, true);                                               // Rückgängig: [[id, Kopie|null] …]   // gewaehlt = Auftrag zum Einplanen per Antippen (Tablet)

// ---------- Hilfen Datum/Zeit ----------
const p2 = n => String(n).padStart(2, '0');
const dstr = d => `${d.getFullYear()}-${p2(d.getMonth() + 1)}-${p2(d.getDate())}`;
const ddate = s => { const [j, m, t] = s.split('-').map(Number); return new Date(j, m - 1, t); };
const heute = () => dstr(new Date());
const plusTage = (s, n) => { const d = ddate(s); d.setDate(d.getDate() + n); return dstr(d); };
const montag = s => { const d = ddate(s), w = (d.getDay() + 6) % 7; d.setDate(d.getDate() - w); return dstr(d); };
const kw = s => { const d = ddate(s); d.setDate(d.getDate() + 3 - (d.getDay() + 6) % 7); const j = new Date(d.getFullYear(), 0, 4); return 1 + Math.round(((d - j) / 864e5 - 3 + (j.getDay() + 6) % 7) / 7); };
const TAGE = ['Mo', 'Di', 'Mi', 'Do', 'Fr', 'Sa', 'So'];
const kurzDatum = s => { const [, m, t] = s.split('-'); return `${t}.${m}.`; };
const tagName = s => TAGE[(ddate(s).getDay() + 6) % 7];
const h2s = h => `${p2(Math.floor(h))}:${p2(Math.round((h % 1) * 60))}`;
const s2h = s => { const [h, m] = String(s || '0:0').split(':').map(Number); return h + (m || 0) / 60; };
const runde = h => Math.round(h * 2) / 2;
const zahl = v => { const n = parseFloat(String(v || '').replace(',', '.')); return isFinite(n) ? n : 0; };
const stunden = h => (Math.round(h * 10) / 10).toLocaleString('de-CH') + ' h';
const wocheTage = () => [0, 1, 2, 3, 4].map(i => plusTage(F.woche, i));
// Zeit als Auswahl in ½-h-Schritten (11.12.: «Zeit von nicht eingeben» – input type=time mit step war auf dem Gerät nicht bedienbar)
const zeitWahl = (name, wert) => { const w = runde(s2h(wert)); let o = ''; for (let h = 6; h <= 20; h += .5) o += `<option value="${h2s(h)}" ${Math.abs(h - w) < .01 ? 'selected' : ''}>${h2s(h)}</option>`; return `<select name="${name}" required>${o}</select>`; };

// Datum als Textfeld (11.12., Mathias: Startdatum in Chrome/Windows nicht eingebbar – wie bei der Uhrzeit das Datumsfeld des Browsers ersetzt).
// Eingabe «15.12.2026», «15.12.26», «15.12», «151226», «2026-12-15»; Knopf 📅 öffnet zusätzlich den Kalender des Browsers.
const dTxt = iso => { if (!iso) return ''; const [j, m, t] = iso.split('-'); return `${t}.${m}.${j}`; };
function isoAus(v){
  v = String(v || '').trim(); if (!v) return '';
  let t, m, j;
  if (/^\d{4}-\d{1,2}-\d{1,2}$/.test(v)) [j, m, t] = v.split('-').map(Number);
  else {
    let g = v.split(/\D+/).filter(Boolean);
    if (g.length === 1 && /^\d{4}(\d{2}|\d{4})?$/.test(g[0])) g = [g[0].slice(0, 2), g[0].slice(2, 4), g[0].slice(4)].filter(Boolean);
    [t, m, j] = g.map(Number);
    if (!j) j = +(F.woche || heute()).slice(0, 4); else if (j < 100) j += 2000;
  }
  const d = new Date(j, m - 1, t);
  return t && m && d.getFullYear() === j && d.getMonth() === m - 1 && d.getDate() === t ? dstr(d) : null;
}
const datumFeld = (name, iso, pflicht) => `<span class="pz-datum"><input type="text" name="${name}" value="${esc(dTxt(iso))}" inputmode="numeric" placeholder="TT.MM.JJJJ" autocomplete="off" data-pz-datum ${pflicht ? 'required' : ''}><button type="button" class="pz-kal" data-a="pz-kal" aria-label="Kalender öffnen" title="Kalender">📅</button><input type="date" class="pz-dpick" tabindex="-1" aria-hidden="true" data-pz-dpick></span>`;
// Datumsfelder eines Formulars lesen → ISO; ungültig → Meldung, null
function daten(d, namen){
  for (const n of namen) { if (!(n in d)) continue; const iso = isoAus(d[n]); if (iso === null) { toast(`Datum «${d[n]}» nicht erkannt – z. B. 15.12.2026 eingeben.`); return null; } d[n] = iso; }
  return d;
}

// Block ohne Auftrag (11.12., Wunsch Mathias: «Service Maschine xy», «Reifenwechsel» – Freitext, keine Kategorie): b.nr = '', Beschreibung = b.text
const bez = (b, a) => b.nr ? b.nr + (a && a.titel ? ' ' + a.titel : '') : (b.text || 'Ohne Auftrag');
const auftrLink = (b, kl) => b.nr ? `<a class="${kl}" href="#/auftrag/${esc(encodeURIComponent(b.nr))}">Auftrag</a>` : '';

// ---------- Daten ----------
const liste = k => Object.values(P[k] || {}).filter(x => x && !x.weg);
const mitarbeiter = () => liste('mitarbeiter').filter(m => m.aktiv !== false).sort((x, y) => (x.reihe || 0) - (y.reihe || 0) || String(x.name).localeCompare(String(y.name), 'de'));
const bloecke = () => liste('bloecke');
// Fahrzeuge (11.12., Wunsch Mathias: Lieferwagen einplanen, zählt nicht zur kalkulierten Zeit): eigene Zeilen, Blöcke mit art 'fz', ma = Fahrzeug-id
const fahrzeuge = () => liste('fahrzeuge').filter(f => f.aktiv !== false).sort((x, y) => (x.reihe || 0) - (y.reihe || 0) || String(x.name).localeCompare(String(y.name), 'de'));
const istFz = id => !!(P.fahrzeuge || {})[id];
const resName = id => { const r = (P.mitarbeiter || {})[id] || (P.fahrzeuge || {})[id]; return r ? r.name : '–'; };
// Überschneidung (nur Fahrzeuge: doppelt belegt)
const ueberlappt = b => bloecke().filter(x => x.id !== b.id && x.ma === b.ma && x.tag === b.tag && s2h(x.von) < s2h(b.bis) && s2h(b.von) < s2h(x.bis));
const darfPlanen = () => H.recht('planung') >= 2;
const ichName = () => { const i = H.ich(); return (i && !i.not && i.name) || ls.get('beta-name') || ''; };
function mischen(a, b){
  const m = LEER();
  for (const q of [a, b]) for (const k of ['mitarbeiter', 'fahrzeuge', 'bloecke', 'abw', 'soll', 'komm']) for (const [id, x] of Object.entries((q && q[k]) || {})) {
    if (!x) continue; const alt = m[k][id];
    if (!alt || String(x.zeit || '') > String(alt.zeit || '')) m[k][id] = JSON.parse(JSON.stringify(x));
  }
  return m;
}
// Speichern nacheinander (11.12., Mathias «nach dem Verschieben erst nach ~5 s sichtbar»): mehrere schnelle Änderungen liefen parallel, kamen sich in die Quere
// (Konflikt → Wiederholung mit Wartezeit) und eine ältere Antwort überschrieb die neuere Lage am Bildschirm. Jetzt: eine Speicherung zur Zeit, weitere werden
// zusammengefasst; das Ergebnis wird mit dem aktuellen Stand gemischt (neuere lokale Änderungen bleiben).
let speichertGerade = null, nochmal = null;
async function speichern(nachricht){
  ls.set('beta-planung', JSON.stringify(P));
  if (!H.repoBereit()) { toast('Nur auf diesem Gerät gespeichert – Gerät unter Verwaltung → Gerät freischalten.'); H.render(); return; }
  if (speichertGerade) { nochmal = nachricht; return speichertGerade; }
  speichertGerade = (async () => {
    let n = nachricht;
    while (n) {
      nochmal = null;
      try { const r = await H.kontrolleSchreiben(PFAD, P, mischen, n); P = mischen(r, P); ls.set('beta-planung', JSON.stringify(P)); }
      catch(e){ toast('Speichern im Repo fehlgeschlagen: ' + e.message); }
      n = nochmal;
    }
  })();
  try { await speichertGerade; } finally { speichertGerade = null; }
  if (zieh) return;                                    // nicht mitten im Ziehen neu zeichnen
  if (!H.modalOffen()) H.render(); else if (H.nachFenster) H.nachFenster();   // Fenster offen → nach dem Schliessen neu zeichnen
}
async function laden(){
  const f = await W().holeKontrolle(PFAD);
  if (f.d) { P = mischen(f.d, P); ls.set('beta-planung', JSON.stringify(P)); }
}

// ---------- Aufträge, Farben ----------
function auftragInfo(){
  const alle = H.auftraege(), m = new Map(alle.map(a => [a.nr, a]));
  const pls = [...new Set(alle.map(a => H.pl(a)).filter(Boolean))].sort((x, y) => x.localeCompare(y, 'de'));
  const farbe = nr => { const a = m.get(nr), p = a ? H.pl(a) : ''; const i = pls.indexOf(p); return i < 0 ? '#958d80' : FARBEN[i % FARBEN.length]; };
  return {m, pls, farbe, farbePl:p => { const i = pls.indexOf(p); return i < 0 ? '#958d80' : FARBEN[i % FARBEN.length]; }};
}
const einzuplanen = info => [...info.m.values()].filter(a => !a.archiv && H.phase(a) <= 2)
  .sort((x, y) => (H.phase(x) === 1 ? 0 : H.phase(x) === 2 ? 1 : 2) - (H.phase(y) === 1 ? 0 : H.phase(y) === 2 ? 1 : 2) || String(y.nr).localeCompare(String(x.nr), 'de', {numeric:true}));
// Arbeitszeit (11.12., bestätigt Mathias): Standard 07:00–17:00, Mittagspause 12–13 zählt nicht (= 9 h), Feierabend = Beginn + Stunden/Tag + Pause
const BEGINN = 7, PAUSE = [12, 13];
const netto = (v, z) => Math.max(0, z - v - Math.max(0, Math.min(z, PAUSE[1]) - Math.max(v, PAUSE[0])));
const dauer = b => b.art === 'fz' ? Math.max(0, s2h(b.bis) - s2h(b.von)) : netto(s2h(b.von), s2h(b.bis));
function endeNach(v, h){            // Uhrzeit, nach der ab v netto h Stunden gearbeitet sind (Pause übersprungen)
  if (v >= PAUSE[0] && v < PAUSE[1]) v = PAUSE[1];
  if (v >= PAUSE[1] || v + h <= PAUSE[0]) return v + h;
  return v + h + (PAUSE[1] - PAUSE[0]);
}
const ABTEILUNGEN = {werkstatt:'Werkstatt', montage:'Montage'};
const artFuer = m => m && m.abt === 'montage' ? 'mont' : 'prod';
// Pensum je Wochentag (11.12., Wunsch Mathias): m.tage = {1:Mo … 6:Sa: Stunden}, 0 = frei; Ausnahme für einen Tag: m.ausnahmen = {'YYYY-MM-DD': Stunden}
const WT = [[1, 'Mo'], [2, 'Di'], [3, 'Mi'], [4, 'Do'], [5, 'Fr'], [6, 'Sa']];
function stdNormal(m, tag){ const w = ddate(tag).getDay(); if (m.tage && m.tage[w] != null) return zahl(m.tage[w]); return w === 0 || w === 6 ? 0 : stdBasis(m); }
const istAusnahme = (m, tag) => !!m.ausnahmen && m.ausnahmen[tag] != null;
const stdAm = (m, tag) => istAusnahme(m, tag) ? zahl(m.ausnahmen[tag]) : stdNormal(m, tag);
function arbeitsFenster(m, tag){
  const h = stdAm(m, tag); if (h <= 0) return [];
  const fa = Math.min(T1, endeNach(BEGINN, h));
  return fa <= PAUSE[0] ? [[BEGINN, fa]] : [[BEGINN, PAUSE[0]], [PAUSE[1], fa]];
}
const feierabendAm = (m, tag) => { const f = arbeitsFenster(m, tag); return f.length ? f[f.length - 1][1] : BEGINN; };
// freie Arbeitszeit eines Tages = Pensum ohne Pause und ohne Abwesenheiten → [[von, bis] …]
function freieZeiten(m, tag){
  let iv = arbeitsFenster(m, tag);
  abwAm(m.id, tag).forEach(x => { const [a, b] = abwSpanne(x);
    iv = iv.flatMap(([p, q]) => b <= p || a >= q ? [[p, q]] : [[p, Math.min(a, q)], [Math.max(b, p), q]].filter(([u, v]) => v - u > .01)); });
  return iv;
}
function pensumText(m){
  const t = WT.map(([w, n]) => [n, m.tage && m.tage[w] != null ? zahl(m.tage[w]) : (w === 6 ? 0 : stdBasis(m))]);
  return t.filter(([, h]) => h > 0).map(([n, h]) => `${n} ${String(h).replace('.', ',')}`).join(' · ') + ' h' + (t.some(([n, h]) => !h && n !== 'Sa') ? ' · ' + t.filter(([n, h]) => !h && n !== 'Sa').map(([n]) => n).join('/') + ' frei' : '');
}
function rest(nr, art){ const s = (P.soll || {})[nr] || {}; return Math.max(0, zahl(s[art]) - geplant(nr)[art]); }
// Stunden h ab Tag/Zeit auf Arbeitstage der Person verteilen → [{tag, von, bis}]
function verteilen(m, tag, von, h){
  const teile = []; let t = tag, v = von, r = h;
  for (let n = 0; r > .01 && n < 90; n++) {
    for (const [a, b] of freieZeiten(m, t)) {
      const s0 = Math.max(a, v); if (s0 >= b - .01) continue;
      const z = Math.min(b, Math.round((s0 + Math.min(r, b - s0)) * 4) / 4), letzt = teile[teile.length - 1];
      if (letzt && letzt.tag === t && Math.abs(letzt.bis - PAUSE[0]) < .01 && Math.abs(s0 - PAUSE[1]) < .01) letzt.bis = z;   // über die Mittagspause = ein Block
      else teile.push({tag:t, von:s0, bis:z});
      r -= z - s0; if (r <= .01) break;
    }
    t = plusTage(t, 1); v = BEGINN;
  }
  return teile;
}
function geplant(nr){ const g = {avor:0, prod:0, mont:0}; bloecke().forEach(b => { if (b.nr === nr && g[b.art] != null) g[b.art] += dauer(b); }); return g; }

// ---------- Montage (11.12., Wunsch Mathias): Start im Auftrag (a.m.mt) + Knopf «Montage einplanen»; eingeplante Montage-Tage erscheinen im Auftrag (auch nicht zusammenhängend) ----------
const naechsterArbeitstag = t => { let x = plusTage(t, 1); while ([0, 6].includes(ddate(x).getDay())) x = plusTage(x, 1); return x; };
function montageTage(nr){ return [...new Set(bloecke().filter(b => b.nr === nr && b.art === 'mont').map(b => b.tag))].sort(); }
function bereiche(tage){
  const r = []; tage.forEach(t => { const l = r[r.length - 1]; if (l && naechsterArbeitstag(l[1]) === t) l[1] = t; else r.push([t, t]); }); return r;
}
const bereichText = ([v, b]) => v === b ? `${tagName(v)} ${kurzDatum(v)}` : `${tagName(v)} ${kurzDatum(v)}–${tagName(b)} ${kurzDatum(b)}`;
const montageText = nr => bereiche(montageTage(nr)).map(bereichText).join(' · ');
const montStart = nr => { const a = H.auftraege().find(x => x.nr === nr), mt = a && H.montage ? H.montage(a) : '', t = montageTage(nr)[0] || ''; return [mt, t].filter(Boolean).sort()[0] || ''; };
// Warnung: Produktion/AVOR endet am oder nach dem Montagestart, oder es ist noch Produktion offen
function montageWarnung(nr){
  const st = montStart(nr); if (!st) return '';
  const spaet = bloecke().filter(b => b.nr === nr && (b.art === 'prod' || b.art === 'avor') && b.tag >= st).map(b => b.tag).sort();
  if (spaet.length) return `Produktion am ${kurzDatum(spaet[spaet.length - 1])} – Montage startet ${kurzDatum(st)}`;
  const r = rest(nr, 'prod'); if (r > .01 && st <= plusTage(heute(), 28)) return `Noch ${stunden(r)} Produktion nicht eingeplant – Montage ab ${kurzDatum(st)}`;
  return '';
}
// Kommentare der Werkstatt am Block (11.12., Wunsch Mathias «xy fehlt noch»): P.komm {id:{id, block, nr, text, von, zeit, erstellt, erledigt:{zeit,von}|null, weg}}
const kommVon = bid => liste('komm').filter(k => k.block === bid).sort((x, y) => String(x.erstellt).localeCompare(String(y.erstellt)));
const kommNr = nr => liste('komm').filter(k => k.nr === nr).sort((x, y) => String(x.erstellt).localeCompare(String(y.erstellt)));
const offeneKomm = bid => kommVon(bid).filter(k => !k.erledigt).length;
function kommListe(l, mitBlock){
  if (!l.length) return '<p class="klein matt">Noch keine Kommentare.</p>';
  return `<ul class="pz-komm">${l.map(k => { const b = (P.bloecke || {})[k.block];
    return `<li class="${k.erledigt ? 'erl' : ''}"><div><b>${esc(k.von || '–')}</b> <span class="matt sehrklein">${esc(String(k.erstellt || '').slice(0, 16).replace('T', ' '))}${mitBlock && b ? ' · ' + esc(tagName(b.tag) + ' ' + kurzDatum(b.tag) + ' ' + resName(b.ma)) : ''}</span></div>
      <div>${esc(k.text)}</div>${k.erledigt ? `<div class="sehrklein t-gut">erledigt${k.erledigt.von ? ' · ' + esc(k.erledigt.von) : ''}</div>` : ''}
      ${darfPlanen() ? `<button class="textknopf sehrklein" type="button" data-a="pz-komm-erl" data-id="${esc(k.id)}">${k.erledigt ? 'wieder offen' : 'erledigt ✓'}</button>` : ''}</li>`; }).join('')}</ul>`;
}
const kommFormular = b => H.recht('planung') >= 1 ? `<form data-form="pz-komm" data-block="${esc(b.id)}" class="pz-kommform"><textarea name="text" rows="2" placeholder="z. B. Beschläge fehlen noch" required></textarea><button class="knopf klein" type="submit">Kommentar senden</button></form>` : '';

// ---------- Abwesenheiten ----------
function abwAm(maId, tag){
  return liste('abw').filter(x => betrifft(x, maId) && (x.woche
    ? tag >= x.von && (!x.bis || tag <= x.bis) && ddate(tag).getDay() === ddate(x.von).getDay()
    : tag >= x.von && tag <= (x.bis || x.von)));
}
const abwSpanne = x => x.teil === 'vm' ? [T0, PAUSE[0]] : x.teil === 'nm' ? [PAUSE[0], T1] : x.teil === 'zeit' ? [s2h(x.zvon), s2h(x.zbis)] : [T0, T1];
const abwZeit = x => x.teil === 'vm' ? 'Vormittag' : x.teil === 'nm' ? 'Nachmittag' : x.teil === 'zeit' ? `${x.zvon}–${x.zbis}` : 'ganzer Tag';
const kapazitaet = (m, tag) => freieZeiten(m, tag).reduce((s, [a, b]) => s + netto(a, b), 0);

// ---------- Raster (Planung und Werkstatt-Woche) ----------
const pos = (von, bis) => `left:${((von - T0) / SPANNE * 100).toFixed(3)}%;width:${(Math.max(.25, bis - von) / SPANNE * 100).toFixed(3)}%`;
function blockHtml(b, info, ziehbar){
  const a = info.m.get(b.nr), von = s2h(b.von), bis = s2h(b.bis);
  const kf = b.art === 'fz' && ueberlappt(b).length;
  return `<button type="button" class="pz-blk${b.erledigt ? ' fertig' : ''}${b.art === 'fz' ? ' fz' : ''}${kf ? ' konflikt' : ''}${F.sel === b.id ? ' sel' : ''}" style="${pos(Math.max(T0, von), Math.min(T1, bis))};background:${info.farbe(b.nr)}" data-a="pz-block" data-id="${esc(b.id)}"
    ${ziehbar ? `data-pz-block="${esc(b.id)}"` : ''} title="${esc(`${b.von}–${b.bis} · ${b.nr}${a && a.titel ? ' ' + a.titel : ''} · ${b.text || ART_TEXT[b.art] || ''}${b.notiz ? ' · Notiz: ' + b.notiz : ''}${kf ? ' · doppelt belegt!' : ''}`)}">
    ${ziehbar ? '<i class="pz-kante l" data-kante="l" title="Ziehen = Beginn ändern"></i><i class="pz-kante r" data-kante="r" title="Ziehen = Ende ändern"></i>' : ''}${b.notiz ? '<i class="pz-notizmark" aria-label="mit Notiz">📝</i>' : ''}${offeneKomm(b.id) ? `<i class="pz-kommmark" aria-label="${offeneKomm(b.id)} offene Kommentare">💬${offeneKomm(b.id) > 1 ? offeneKomm(b.id) : ''}</i>` : ''}<small class="pz-blkzeit">${esc(b.von)}–${esc(b.bis)}</small><b>${esc(bez(b, a))}</b><span>${esc(b.nr ? (b.text || ART_TEXT[b.art] || '') : 'ohne Auftrag')}</span></button>`;
}
// Montage-Start (Auftrag) als kleines Schild im Tageskopf
function mtAm(t){ const l = H.auftraege().filter(a => !a.archiv && H.montage && H.montage(a) === t); return l.length ? ` <span class="pz-mtkopf" title="Montage-Start: ${esc(l.map(a => a.nr + ' ' + (a.titel || '')).join(', '))}">▶ ${esc(l.map(a => a.nr).join(', '))}</span>` : ''; }
function raster(info, ziehbar){
  const tage = wocheTage(), ma = mitarbeiter(), h = heute();
  if (!ma.length) return `<div class="leerhinweis">Noch keine Mitarbeiter erfasst.${darfPlanen() ? ' «Mitarbeiter» oben rechts → «+ Mitarbeiter».' : ''}</div>`;
  return `<div class="pz-scroll"><div class="pz-raster">
    <div class="pz-kopf pz-name"></div>${tage.map(t => `<div class="pz-kopf${t === h ? ' heute' : ''}"><b>${tagName(t)}</b> ${kurzDatum(t)}${mtAm(t)}<div class="pz-skala">${[8, 10, 12, 14, 16].map(x => `<i style="left:${((x - T0) / SPANNE * 100)}%">${x}</i>`).join('')}</div></div>`).join('')}
    ${ma.map(m => `<div class="pz-name"><b>${esc(m.name)}</b>${m.kuerzel ? `<span class="matt sehrklein"> ${esc(m.kuerzel)}</span>` : ''}<div class="sehrklein matt">${esc(ABTEILUNGEN[m.abt] || 'Werkstatt')}</div>${darfPlanen() ? `<button class="textknopf sehrklein" type="button" data-a="pz-ma" data-id="${esc(m.id)}">Pensum</button>` : ''}</div>
      ${tage.map(t => { const bl = bloecke().filter(b => b.ma === m.id && b.tag === t && (ziehbar || b.art !== 'avor')), ab = abwAm(m.id, t), kap = kapazitaet(m, t), last = bl.reduce((s, b) => s + dauer(b), 0), q = kap ? last / kap : (last ? 2 : 0);
        return `<div class="pz-tag${t === h ? ' heute' : ''}" data-pz-ma="${esc(m.id)}" data-pz-tag="${t}" ${ziehbar ? 'data-pz-ziel="1"' : ''}>
          ${stdAm(m, t) <= 0 ? `<button type="button" class="pz-frei" data-a="pz-ausnahme" data-ma="${esc(m.id)}" data-tag="${t}" title="Kein Arbeitstag laut Pensum – antippen für Ausnahme">${istAusnahme(m, t) ? 'frei (Ausnahme)' : 'frei'}</button>`
            : `${feierabendAm(m, t) < T1 ? `<div class="pz-aus" style="${pos(feierabendAm(m, t), T1)}"></div>` : ''}${istAusnahme(m, t) ? `<button type="button" class="pz-ausn" data-a="pz-ausnahme" data-ma="${esc(m.id)}" data-tag="${t}" title="Ausnahme: ${esc(stunden(stdAm(m, t)))} statt ${esc(stunden(stdNormal(m, t)))}">Ausnahme</button>` : ''}`}
          ${ab.map(x => { const [v, z] = abwSpanne(x); return `<button type="button" class="pz-abw" style="${pos(Math.max(T0, v), Math.min(T1, z))}" data-a="pz-abw" data-id="${esc(x.id)}" title="${esc(x.art + ' · ' + abwZeit(x) + (x.alle || (x.mas || []).length > 1 ? ' · ' + werText(x) : '') + (x.notiz ? ': ' + x.notiz : ''))}"><span>${esc(x.art)}</span></button>`; }).join('')}
          ${bl.sort((x, y) => s2h(x.von) - s2h(y.von)).map(b => blockHtml(b, info, ziehbar)).join('')}
          <div class="pz-last${q > 1.05 ? ' zuviel' : q >= .95 ? ' voll' : ''}" title="${esc(`${stunden(last)} von ${stunden(kap)} geplant`)}"><span style="width:${Math.min(100, q * 100).toFixed(0)}%"></span></div></div>`; }).join('')}`).join('')}
    ${fzZeilen(info, ziehbar, tage, h)}
  </div></div>`;
}
function fzZeilen(info, ziehbar, tage, h){
  const fz = fahrzeuge();
  if (!fz.length) return darfPlanen() && ziehbar ? `<div class="pz-name pz-fzname"><button class="textknopf sehrklein" type="button" data-a="pz-fz">+ Fahrzeug (Lieferwagen)</button></div>${tage.map(() => '<div class="pz-tag pz-fztag leer"></div>').join('')}` : '';
  return fz.map(f => `<div class="pz-name pz-fzname"><b>🚐 ${esc(f.name)}</b><div class="sehrklein matt" title="Zählt nicht zur kalkulierten Zeit">Fahrzeug</div>${darfPlanen() ? `<button class="textknopf sehrklein" type="button" data-a="pz-fz" data-id="${esc(f.id)}">Bearbeiten</button>` : ''}</div>
    ${tage.map(t => `<div class="pz-tag pz-fztag${t === h ? ' heute' : ''}" data-pz-ma="${esc(f.id)}" data-pz-tag="${t}" data-pz-fz="1" ${ziehbar ? 'data-pz-ziel="1"' : ''}>
      ${bloecke().filter(b => b.ma === f.id && b.tag === t).sort((x, y) => s2h(x.von) - s2h(y.von)).map(b => blockHtml(b, info, ziehbar)).join('')}</div>`).join('')}`).join('');
}
function legende(info){
  const name = p => { const a = H.auftraege().find(x => H.pl(x) === p); return (a && H.plName(a.nr)) || p; };
  return `<div class="pz-legende">${info.pls.map(p => `<span><i style="background:${info.farbePl(p)}"></i>${esc(name(p))}</span>`).join('')}<span><i class="abw"></i>Abwesend</span><span>📝 = Notiz ansehen</span><span>✓ = erledigt gemeldet</span>${fahrzeuge().length ? '<span><i class="fz"></i>Fahrzeug doppelt belegt = rot umrandet</span>' : ''}</div>`;
}
function wochenNav(){
  return `<div class="pz-woche"><button class="knopf klein leer" type="button" data-a="pz-woche" data-wert="-7" aria-label="Woche zurück">‹</button>
    <b>KW ${kw(F.woche)}</b> <span class="matt">${kurzDatum(F.woche)}–${kurzDatum(plusTage(F.woche, 4))}${F.woche.slice(0, 4)}</span>
    <button class="knopf klein leer" type="button" data-a="pz-woche" data-wert="7" aria-label="Woche vor">›</button>
    ${F.woche !== montag(heute()) ? '<button class="knopf klein leer" type="button" data-a="pz-woche" data-wert="0">Heute</button>' : ''}</div>`;
}

// ---------- Liste «Einzuplanen» (11.12., Vorschlag angenommen: Suche, Gruppen Produktion/Montage/Planung, eine Zeile je Auftrag, Rest-Stunden) ----------
const GRUPPEN = [[1, 'Produktion'], [2, 'Montage'], [0, 'Planung']];
const gruppeZu = () => { try { return JSON.parse(ls.get('pz-gruppen-zu') || 'null') || ['0']; } catch(e){ return ['0']; } };
function restInfo(nr){
  const s = (P.soll || {})[nr] || {}, g = geplant(nr), arten = Object.keys(ARTEN).filter(k => zahl(s[k]));
  if (!arten.length) return {ohne:true, rest:0, titel:'Keine kalkulierte Zeit erfasst'};
  const rest = arten.reduce((x, k) => x + Math.max(0, zahl(s[k]) - g[k]), 0);
  return {rest, fertig:rest < .01, titel:arten.map(k => `${ARTEN[k]}: ${stunden(g[k])} von ${stunden(zahl(s[k]))} eingeplant`).join(' · ')};
}
// Balken je Art (11.12., Wunsch Mathias): AVOR / Produktion / Montage, bis 80 % grün, dann orange, ab 100 % rot
function balken(nr){
  const s = (P.soll || {})[nr] || {}, g = geplant(nr), arten = Object.keys(ARTEN).filter(k => zahl(s[k]));
  if (!arten.length) return '';
  return `<div class="pz-balken">${arten.map(k => { const q = g[k] / zahl(s[k]), f = q >= 1 ? 'rot' : q >= .8 ? 'orange' : 'gruen';
    return `<span class="pz-b ${f}" title="${esc(`${ARTEN[k]}: ${stunden(g[k])} von ${stunden(zahl(s[k]))} eingeplant`)}"><em>${ARTEN[k] === 'Produktion' ? 'Prod.' : ARTEN[k] === 'Montage' ? 'Mont.' : 'AVOR'}</em><i><u style="width:${Math.min(100, q * 100).toFixed(0)}%"></u></i><small>${Math.round(q * 100)} %</small></span>`; }).join('')}</div>`;
}
function offenListe(info, offen){
  const zu = gruppeZu();
  const zeile = a => { const ri = restInfo(a.nr), such = [a.nr, a.titel, a.kunde, H.pl(a)].join(' ').toLowerCase();
    return `<div class="pz-auftrag pz-zeile${F.gewaehlt === a.nr ? ' gewaehlt' : ''}" data-pz-auftrag="${esc(a.nr)}" data-pz-such="${esc(such)}" ${ri.fertig && !F.alleOffen ? 'hidden data-pz-fertig="1"' : ''} style="border-left-color:${info.farbe(a.nr)}">
      <button type="button" class="pz-a-titel" data-a="pz-waehlen" data-nr="${esc(a.nr)}" title="${esc(ri.titel)}"><b>${esc(a.nr)}</b> ${esc(a.titel || '')}</button>
      <span class="pz-rest" title="${esc(ri.titel)}">${ri.ohne ? '<span class="t-pruefen">Zeit fehlt</span>' : ri.fertig ? '<span class="t-gut">eingeplant ✓</span>' : esc(stunden(ri.rest)) + ' offen'}</span>
      <button class="pz-stift" type="button" data-a="pz-soll" data-nr="${esc(a.nr)}" title="Kalkulierte Zeit" aria-label="Kalkulierte Zeit ${esc(a.nr)}">✎</button>
      ${montageWarnung(a.nr) ? `<span class="pz-warn" title="${esc(montageWarnung(a.nr))}">⚠ ${esc(montageWarnung(a.nr))}</span>` : ''}${balken(a.nr)}<span class="pz-griff" aria-hidden="true" title="Ziehen">⠿</span></div>`; };
  return `<aside class="pz-offen"><h3>Einzuplanen</h3>
    <input type="search" class="pz-filter" data-pz-filter placeholder="Nr., Objekt oder Kunde" autocomplete="off">
    <label class="sehrklein pz-alle"><input type="checkbox" data-pz-alle ${F.alleOffen ? 'checked' : ''}> auch fertig eingeplante</label>
    ${GRUPPEN.map(([ph, t]) => { const l = offen.filter(a => H.phase(a) === ph); if (!l.length) return '';
      return `<details class="pz-gruppe" data-pz-gruppe="${ph}" ${zu.includes(String(ph)) ? '' : 'open'}><summary>${t} <span class="matt">(${l.length})</span></summary>${l.map(zeile).join('')}</details>`; }).join('') || '<p class="klein matt">Keine aktiven Aufträge.</p>'}
    <p class="sehrklein matt pz-tipp">Auftrag am ⠿ in den Plan ziehen = sofort eingeplant (Rest der kalkulierten Zeit). Block anklicken = ändern. Freies Feld antippen = Auftrag suchen.</p></aside>`;
}
function offenFiltern(q){
  q = q.trim().toLowerCase();
  $$('#beta .pz-zeile').forEach(z => { z.hidden = q ? !z.dataset.pzSuch.includes(q) : !!z.dataset.pzFertig; });
  $$('#beta .pz-gruppe').forEach(g => { const n = $$('.pz-zeile', g).filter(z => !z.hidden).length; g.hidden = !n && !!q; if (q && n) g.open = true; });
}
// Auswahlleiste (auch fürs Tablet: Bearbeiten / Kopieren / Löschen)
function auswahlLeiste(info){
  const b = F.sel && (P.bloecke || {})[F.sel], rk = RUECK.length ? '<button class="knopf klein leer" type="button" data-a="pz-rueck" title="Ctrl+Z">↶ Rückgängig</button>' : '';
  if (F.tippEinf && F.kopie) return `<div class="pz-leiste">Kopie <b>${esc(F.kopie.nr)}</b> (${esc(stunden(dauer(F.kopie)))}) – auf ein freies Feld tippen zum Einfügen. <button class="knopf klein leer" type="button" data-a="pz-einf-ende">Fertig</button>${rk}</div>`;
  if (!b || b.weg) return rk ? `<div class="pz-leiste">${rk}</div>` : '';
  const a = info.m.get(b.nr);
  return `<div class="pz-leiste"><span><b>${esc(bez(b, a))}</b> · ${tagName(b.tag)} ${kurzDatum(b.tag)} ${esc(b.von)}–${esc(b.bis)} · ${esc(stunden(dauer(b)))}</span>
    <button class="knopf klein leer" type="button" data-a="pz-bearb">Bearbeiten</button><button class="knopf klein leer" type="button" data-a="pz-kopieren" title="Ctrl+C, dann Ctrl+V wo die Maus steht">Kopieren</button>
    <button class="knopf klein leer t-fehler" type="button" data-a="pz-loeschen" title="Entf">Löschen</button>${rk}<button class="textknopf" type="button" data-a="pz-abwaehlen" aria-label="Auswahl aufheben">✕</button>
    <span class="sehrklein matt pz-tasten">Entf = löschen · Ctrl+C / Ctrl+V = kopieren · Kanten ziehen = Zeit ändern · Doppelklick = bearbeiten</span></div>`;
}

// ---------- Seite «Planung» (Admin, Projektleitung) ----------
function seitePlanung(args, q){
  if (!F.woche) F.woche = montag(heute());
  const qnr = q && q.get && q.get('nr');
  if (qnr && darfPlanen()) {   // «Montage einplanen» aus dem Auftrag: Auftrag gewählt, Woche des Montage-Starts
    F.gewaehlt = qnr; F.ansicht = null; F.grob = false; const st = montStart(qnr); F.woche = montag(st || heute());
    history.replaceState(null, '', '#/planung');
  }
  zustandMerken();
  const werk = !darfPlanen() || F.ansicht === 'werkstatt';
  if (werk) return seiteWerkstatt();
  const info = auftragInfo(), offen = einzuplanen(info);
  const sx = ($('#beta .pz-scroll') || {}).scrollLeft || 0, sy = ($('#beta .pz-offen') || {}).scrollTop || 0, fq = ($('#beta [data-pz-filter]') || {}).value || '';
  $('#b-app').innerHTML = `<div class="bw bw-breit">${H.planungReiter('planung')}
  ${H.seitenkopf('Produktion und Montage', 'Planung', `<button class="knopf leer" type="button" data-a="pz-abw-neu">+ Abwesenheit</button><button class="knopf leer" type="button" data-a="pz-ma">Mitarbeiter</button><button class="knopf leer" type="button" data-a="pz-fz">Fahrzeuge</button><button class="knopf leer" type="button" data-a="pz-ansicht" data-wert="werkstatt">Werkstatt-Anzeige</button>`)}
  ${H.keinRepoHinweis()}
  <div class="zwischen" style="flex-wrap:wrap;gap:10px;margin-bottom:10px"><div class="filter pz-umsch"><button type="button" class="${F.grob ? '' : 'an'}" data-a="pz-grob" data-wert="0">Woche</button><button type="button" class="${F.grob ? 'an' : ''}" data-a="pz-grob" data-wert="1">8 Wochen</button></div>${wochenNav()}${F.grob ? '' : legende(info)}</div>
  ${F.grob ? grobplanung(info) : `<div class="pz-layout">
    ${offenListe(info, offen)}
    <div class="pz-haupt">${auswahlLeiste(info)}${F.gewaehlt ? `<div class="hilfebox" style="margin:0 0 8px">Auftrag <b>${esc(F.gewaehlt)}</b> gewählt – jetzt im Plan auf Mitarbeiter und Zeit tippen.${montStart(F.gewaehlt) ? ` Montage-Start: <b>${esc(tagName(montStart(F.gewaehlt)) + ' ' + kurzDatum(montStart(F.gewaehlt)))}</b>` : ''} <button class="textknopf" type="button" data-a="pz-waehlen" data-nr="">Abbrechen</button></div>` : ''}
      ${raster(info, true)}</div>
  </div>`}</div>`;
  const sc = $('#beta .pz-scroll'); if (sc) sc.scrollLeft = sx; const of = $('#beta .pz-offen'); if (of) of.scrollTop = sy;
  if (fq) { const f = $('#beta [data-pz-filter]'); f.value = fq; offenFiltern(fq); }
}

// ---------- Grobplanung 8 Wochen (11.12., Wunsch Mathias: «beides» = je Abteilung und je Mitarbeiter) ----------
function wocheLast(m, mo){
  let kap = 0, last = 0;
  for (let i = 0; i < 5; i++) { const t = plusTage(mo, i); kap += kapazitaet(m, t); last += bloecke().filter(b => b.ma === m.id && b.tag === t && b.art !== 'fz').reduce((s, b) => s + dauer(b), 0); }
  return {kap, last};
}
function grobZelle(x, mo){
  const q = x.kap ? x.last / x.kap : (x.last ? 2 : 0), f = q >= 1 ? 'rot' : q >= .8 ? 'orange' : 'gruen';
  return `<td><button type="button" class="pz-gz ${f}" data-a="pz-zurwoche" data-wert="${mo}" title="${esc(`KW ${kw(mo)}: ${stunden(x.last)} von ${stunden(x.kap)} eingeplant – antippen = Woche öffnen`)}">
    <span>${Math.round(x.last)} / ${Math.round(x.kap)} h</span><i><u style="width:${Math.min(100, q * 100).toFixed(0)}%"></u></i></button></td>`;
}
function grobplanung(info){
  const wochen = [...Array(8)].map((_, i) => plusTage(F.woche, i * 7)), ma = mitarbeiter();
  const summe = (l, mo) => l.reduce((s, m) => { const x = wocheLast(m, mo); return {kap:s.kap + x.kap, last:s.last + x.last}; }, {kap:0, last:0});
  const gruppen = Object.entries(ABTEILUNGEN).map(([k, t]) => [t, ma.filter(m => (m.abt || 'werkstatt') === k)]).filter(([, l]) => l.length);
  return `<div class="pz-scroll"><table class="pz-grob"><thead><tr><th></th>${wochen.map(mo => `<th class="${mo === montag(heute()) ? 'heute' : ''}"><b>KW ${kw(mo)}</b><br><span class="matt sehrklein">${kurzDatum(mo)}–${kurzDatum(plusTage(mo, 4))}</span></th>`).join('')}</tr></thead><tbody>
    ${gruppen.map(([t, l]) => `<tr class="pz-gabt"><th>${esc(t)} <span class="matt sehrklein">(${l.length})</span></th>${wochen.map(mo => grobZelle(summe(l, mo), mo)).join('')}</tr>
      ${l.map(m => `<tr class="pz-gma"><th>${esc(m.name)}</th>${wochen.map(mo => grobZelle(wocheLast(m, mo), mo)).join('')}</tr>`).join('')}`).join('')}
  </tbody></table></div><p class="klein matt">Eingeplant / verfügbar (Pensum minus Abwesenheiten). Grün unter 80 %, orange ab 80 %, rot ab 100 %. Woche antippen = Wochenplanung öffnen.</p>`;
}

// ---------- Werkstatt-Anzeige ----------
let uhr = null;
function seiteWerkstatt(){
  if (!F.tag || montag(F.tag) !== F.woche) F.tag = wocheTage().includes(heute()) ? heute() : F.woche;
  const info = auftragInfo(), ma = mitarbeiter(), jetzt = new Date(), jh = jetzt.getHours() + jetzt.getMinutes() / 60, istHeute = F.tag === heute();
  const zurueck = darfPlanen() ? '<button class="knopf leer" type="button" data-a="pz-ansicht" data-wert="">Zur Planung</button>' : '';
  $('#b-app').innerHTML = `<div class="bw bw-breit pz-werk">${H.planungReiter('planung')}
  ${H.seitenkopf('Programm', 'Werkstatt', `<span class="pz-uhr" data-pz-uhr>${h2s(jh)}</span>${zurueck}`)}
  ${H.keinRepoHinweis()}
  <div class="zwischen" style="flex-wrap:wrap;gap:10px;margin-bottom:12px">${wochenNav()}
    <div class="filter"><button type="button" class="${F.werkWoche ? '' : 'an'}" data-a="pz-werkwoche" data-wert="0">Tag</button><button type="button" class="${F.werkWoche ? 'an' : ''}" data-a="pz-werkwoche" data-wert="1">Woche</button></div></div>
  ${F.werkWoche ? `${legende(info)}${raster(info, false)}<p class="klein matt">Block antippen = Zusammenfassung des Auftrags (✕ = zurück).</p>` : `
  <div class="filter pz-tage">${wocheTage().map(t => `<button type="button" class="${t === F.tag ? 'an' : ''}" data-a="pz-tag" data-wert="${t}">${tagName(t)} ${kurzDatum(t)}${t === heute() ? ' · heute' : ''}</button>`).join('')}</div>
  <div class="pz-karten">${[...ma, ...fahrzeuge()].map(m => { const bl = bloecke().filter(b => b.ma === m.id && b.tag === F.tag && b.art !== 'avor').sort((x, y) => s2h(x.von) - s2h(y.von)), ab = abwAm(m.id, F.tag);
    return `<div class="pz-karte"><h3>${istFz(m.id) ? '🚐 ' : ''}${esc(m.name)}</h3>
      ${stdAm(m, F.tag) <= 0 ? '<p class="pz-abwtext">frei</p>' : ''}${ab.map(x => `<p class="pz-abwtext">${esc(x.art)} (${esc(abwZeit(x))})${x.notiz ? ' – ' + esc(x.notiz) : ''}</p>`).join('')}
      ${bl.map(b => { const a = info.m.get(b.nr), j = istHeute && s2h(b.von) <= jh && s2h(b.bis) > jh;
        return `<div class="pz-job${j ? ' jetzt' : ''}${b.erledigt ? ' fertig' : ''}" style="border-left-color:${info.farbe(b.nr)}">
          <div class="pz-zeit">${esc(b.von)}–${esc(b.bis)}${j ? ' <span class="bchip akzent">jetzt</span>' : ''}${b.erledigt ? ' <span class="bchip gut">erledigt</span>' : ''}</div>
          <div class="pz-was"><b>${esc(bez(b, a))}</b></div>
          <div>${esc(b.text || ART_TEXT[b.art] || '')}</div>${b.notiz ? `<div class="pz-notiz">📝 ${esc(b.notiz)}</div>` : ''}
          <div class="kfuss">${a && a.job ? `<a class="knopf klein leer" data-pz-3d="${esc(b.nr)}" href="${esc(encodeURIComponent(b.nr))}/">3D</a>` : ''}${auftrLink(b, 'knopf klein leer')}
            <button class="knopf klein leer" type="button" data-a="pz-komm-neu" data-id="${esc(b.id)}">💬 Kommentar${kommVon(b.id).length ? ' (' + kommVon(b.id).length + ')' : ''}</button>
            <button class="knopf klein ${b.erledigt ? 'leer' : ''}" type="button" data-a="pz-erledigt" data-id="${esc(b.id)}">${b.erledigt ? 'Wieder offen' : 'Erledigt ✓'}</button></div></div>`; }).join('')
      || (ab.length ? '' : '<p class="klein matt">Nichts eingeplant.</p>')}</div>`; }).join('') || '<div class="leerhinweis">Noch keine Mitarbeiter erfasst.</div>'}</div>`}
  </div>`;
  clearInterval(uhr); uhr = setInterval(() => { const u = $('[data-pz-uhr]'); if (!u) { clearInterval(uhr); return; } const d = new Date(); u.textContent = h2s(d.getHours() + d.getMinutes() / 60); }, 30000);
}

// ---------- Fenster ----------
function blockFenster(b, vor){
  const info = auftragInfo(), x = b || Object.assign({von:'07:00', tag:heute()}, vor || {});
  const ma = (P.mitarbeiter || {})[x.ma] || mitarbeiter()[0];
  if (!b) { x.ma = ma && ma.id; x.art = x.art || artFuer(ma); }
  const a = info.m.get(x.nr), vorschlag = b ? dauer(b) : (x.nr && rest(x.nr, x.art)) || 2;
  modal(`<h3>${b ? 'Eingeplant' : 'Einplanen'}</h3>
    <form data-form="pz-block" data-id="${esc(b ? b.id : '')}">
      <div class="raster r2">
        ${auftragSuche(x.nr, b && !b.nr)}
        <label class="feld"><span>Art</span><select name="art" data-pz-feld="art">${Object.entries(ARTEN).map(([k, t]) => `<option value="${k}" ${x.art === k ? 'selected' : ''}>${t}</option>`).join('')}</select></label>
      </div>
      <label class="feld"><span>Beschreibung</span><input name="text" list="pz-vorschlaege" value="${esc(x.text || '')}" placeholder="z. B. Zuschnitt, CNC, Bankraum"></label>
      <datalist id="pz-vorschlaege">${VORSCHLAEGE.map(v => `<option value="${esc(v)}">`).join('')}</datalist>
      <label class="feld"><span>Notiz für die Werkstatt</span><textarea name="notiz" rows="2">${esc(x.notiz || '')}</textarea></label>
      <div class="raster r2">
        <label class="feld"><span>Mitarbeiter</span><select name="ma" required data-pz-feld="ma">${mitarbeiter().map(m => `<option value="${esc(m.id)}" ${m.id === x.ma ? 'selected' : ''}>${esc(m.name)} · ${esc(ABTEILUNGEN[m.abt] || 'Werkstatt')}</option>`).join('')}</select></label>
        <label class="feld"><span>${b ? 'Tag' : 'Start am'}</span>${datumFeld('tag', x.tag, true)}</label>
        <label class="feld"><span>Von</span>${zeitWahl('von', x.von)}</label>
        ${b ? `<label class="feld"><span>Bis</span>${zeitWahl('bis', x.bis)}</label>`
          : `<label class="feld"><span>Dauer (Stunden)</span><input name="dauer" inputmode="decimal" value="${esc(String(Math.round(vorschlag * 2) / 2))}" data-pz-dauer data-auto="1"></label>`}
      </div>
      ${b ? '' : `<p class="klein matt" data-pz-hinweis>${hinweis(x.nr, x.art)}</p>`}
      ${b ? `<p class="klein">${a && a.job ? `<a data-pz-3d="${esc(b.nr)}" href="${esc(encodeURIComponent(b.nr))}/">3D öffnen</a> · ` : ''}${b.nr ? `<a href="#/auftrag/${esc(encodeURIComponent(b.nr))}">Auftrag öffnen</a>` : 'ohne Auftrag'}${b.erledigt ? ` · <span class="t-gut">erledigt gemeldet${b.erledigt.von ? ' von ' + esc(b.erledigt.von) : ''}</span>` : ''}</p>` : ''}
      ${b && kommVon(b.id).length ? `<h4 style="margin:10px 0 4px">Kommentare der Werkstatt</h4>${kommListe(kommVon(b.id))}` : ''}
      <div class="modal-fuss">${b ? `<button type="button" class="knopf leer t-fehler" data-a="pz-block-weg" data-id="${esc(b.id)}">Entfernen</button><button type="button" class="knopf leer" data-a="pz-erledigt" data-id="${esc(b.id)}" data-zu="1">${b.erledigt ? 'Wieder offen' : 'Erledigt'}</button>` : ''}
        <button type="button" class="knopf leer" data-a="zu">Abbrechen</button><button class="knopf" type="submit">${b ? 'Speichern' : 'Einplanen'}</button></div>
    </form>`);
}
// Auftrag suchen (11.12., Wunsch Mathias: Suche nach Name und Kommissionsnummer, Haken «auch archivierte»)
function treffer(q, archiv){
  q = String(q || '').trim().toLowerCase();
  const l = H.auftraege().filter(a => (archiv || !a.archiv) && (!q || [a.nr, a.titel, a.kunde].join(' ').toLowerCase().includes(q)))
    .sort((x, y) => (x.archiv ? 1 : 0) - (y.archiv ? 1 : 0) || String(y.nr).localeCompare(String(x.nr), 'de', {numeric:true})).slice(0, 12);
  return l.map(a => `<button type="button" class="pz-treffer" data-a="pz-such-wahl" data-nr="${esc(a.nr)}"><b>${esc(a.nr)}</b> ${esc(a.titel || '')}<span class="matt"> ${esc(a.kunde || '')}${a.archiv ? ' · Archiv' : ''}</span></button>`).join('')
    || '<p class="klein matt" style="margin:6px 0">Kein Auftrag gefunden.</p>';
}
function auftragSuche(nr, frei){
  const a = nr && auftragInfo().m.get(nr), modus = frei ? 'frei' : 'suche';
  return `<div class="feld pz-suchfeld" data-pz-modus="${modus}"><span>Auftrag</span><input type="hidden" name="nr" value="${esc(nr || '')}"><input type="hidden" name="modus" value="${modus}">
    <div class="pz-gewaehlt" ${nr ? '' : 'hidden'}><b>${esc(nr || '')}</b> ${esc(a && a.titel || '')} <button class="textknopf" type="button" data-a="pz-such-neu">ändern</button></div>
    <div class="pz-suchbox" ${nr || frei ? 'hidden' : ''}><input type="search" data-pz-q placeholder="Kommissionsnummer oder Name" autocomplete="off">
      <label class="pz-chk"><input type="checkbox" data-pz-archiv><span>auch archivierte</span></label><div class="pz-trefferliste" data-pz-treffer>${nr || frei ? '' : treffer('', false)}</div>
      <div class="pz-andere"><button class="knopf klein leer" type="button" data-a="pz-modus" data-wert="neu">+ Neuer Auftrag</button><button class="knopf klein leer" type="button" data-a="pz-modus" data-wert="frei">Ohne Auftrag (Freitext)</button></div></div>
    <div class="pz-neuauftr" hidden><div class="raster r2"><label class="feld"><span>Auftragsnummer *</span><input name="neu_nr" inputmode="numeric" placeholder="26432"></label>
      <label class="feld"><span>Projektleitung *</span>${H.plFeld ? H.plFeld('').replace('name="pl"', 'name="neu_pl"').replace(' required', '') : '<input name="neu_pl">'}</label>
      <label class="feld"><span>Objekt</span><input name="neu_titel" placeholder="z. B. Küche Meier"></label><label class="feld"><span>Kunde</span><input name="neu_kunde"></label></div>
      <button class="textknopf" type="button" data-a="pz-modus" data-wert="suche">‹ zurück zur Suche</button></div>
    <div class="pz-freiinfo" ${frei ? '' : 'hidden'}><span class="bchip">Ohne Auftrag</span> Was gemacht wird, unten bei «Beschreibung» eintragen (z. B. Service Maschine xy). <button class="textknopf" type="button" data-a="pz-modus" data-wert="suche">‹ doch mit Auftrag</button></div></div>`;
}
// Auftrag aus dem Formular: gewählt, neu angelegt oder ohne (Freitext) → nr bzw. '' oder null (Fehler)
function auftragAusForm(d){
  if (d.modus === 'frei') { if (!String(d.text || '').trim()) { toast('Ohne Auftrag: bitte eine Beschreibung eingeben (z. B. Service Maschine xy).'); return null; } return ''; }
  if (d.modus === 'neu') {
    const nr = String(d.neu_nr || '').trim().replace(/[^0-9A-Za-z_-]/g, '-').replace(/^-+|-+$/g, '');
    if (!nr) { toast('Bitte eine Auftragsnummer eingeben.'); return null; }
    if (!String(d.neu_pl || '').trim()) { toast('Bitte eine Projektleitung wählen.'); return null; }
    const da = H.auftraege().find(a => a.nr === nr);
    if (!da || !da.m) W().speichereUeb(nr, {titel:String(d.neu_titel || '').trim() || (da && da.titel) || '', kunde:String(d.neu_kunde || '').trim() || (da && da.kunde) || '', pl:String(d.neu_pl).trim(), archiv:false}, false);
    toast(`Auftrag ${nr} angelegt.`); return nr;
  }
  if (!d.nr) { toast('Auftrag wählen – oder «+ Neuer Auftrag» / «Ohne Auftrag».'); return null; }
  return d.nr;
}
function sucheAuffrischen(f){ const q = f.querySelector('[data-pz-q]'), ar = f.querySelector('[data-pz-archiv]'), l = f.querySelector('[data-pz-treffer]'); if (l) l.innerHTML = treffer(q.value, ar.checked); }
// Fahrzeug einplanen: Auftrag, Tag(e), Von/Bis – zählt nicht zur kalkulierten Zeit
function fzFenster(b, vor){
  const info = auftragInfo(), x = b || Object.assign({von:'07:00', bis:'17:00', tag:heute()}, vor || {});
  modal(`<h3>${b ? 'Fahrzeug eingeplant' : 'Fahrzeug einplanen'}</h3>
    <form data-form="pz-fzblock" data-id="${esc(b ? b.id : '')}">
      <div class="raster r2">
        <label class="feld"><span>Fahrzeug</span><select name="ma" required>${fahrzeuge().map(f => `<option value="${esc(f.id)}" ${f.id === x.ma ? 'selected' : ''}>${esc(f.name)}</option>`).join('')}</select></label>
        ${auftragSuche(x.nr, b && !b.nr)}
      </div>
      <label class="feld"><span>Wofür / wer fährt</span><input name="text" value="${esc(x.text || '')}" placeholder="z. B. Montage, Lieferung – Toni"></label>
      <label class="feld"><span>Notiz</span><textarea name="notiz" rows="2">${esc(x.notiz || '')}</textarea></label>
      <div class="raster r2">
        <label class="feld"><span>${b ? 'Tag' : 'Von Tag'}</span>${datumFeld('tag', x.tag, true)}</label>
        ${b ? '' : `<label class="feld"><span>Bis Tag <span class="matt">(mehrere Tage, nur Mo–Fr)</span></span>${datumFeld('bistag', x.tag)}</label>`}
        <label class="feld"><span>Von</span>${zeitWahl('von', x.von)}</label>
        <label class="feld"><span>Bis</span>${zeitWahl('bis', x.bis)}</label>
      </div>
      <p class="klein matt">Fahrzeug-Zeit zählt nicht zur kalkulierten Zeit. Ist das Fahrzeug schon belegt, erscheint eine Warnung.</p>
      <div class="modal-fuss">${b ? `<button type="button" class="knopf leer t-fehler" data-a="pz-block-weg" data-id="${esc(b.id)}">Entfernen</button>` : ''}
        <button type="button" class="knopf leer" data-a="zu">Abbrechen</button><button class="knopf" type="submit">${b ? 'Speichern' : 'Einplanen'}</button></div>
    </form>`);
}
function fzVerwalten(id){
  const f = id ? (P.fahrzeuge || {})[id] : null, alle = liste('fahrzeuge');
  modal(`<h3>Fahrzeuge</h3>
    <ul class="liste-einfach">${alle.map(x => `<li><span style="flex:1"><b>🚐 ${esc(x.name)}</b>${x.aktiv === false ? ' <span class="matt">· inaktiv</span>' : ''}</span><button class="knopf klein leer" type="button" data-a="pz-fz" data-id="${esc(x.id)}">Bearbeiten</button></li>`).join('') || '<li class="matt">Noch keine Fahrzeuge.</li>'}</ul>
    <form data-form="pz-fz" data-id="${esc(f ? f.id : '')}" style="margin-top:14px"><h4>${f ? 'Bearbeiten: ' + esc(f.name) : '+ Fahrzeug'}</h4>
      <div class="raster r2"><label class="feld"><span>Name</span><input name="name" value="${esc(f ? f.name : (alle.length ? '' : 'Lieferwagen'))}" required></label>
        <label class="feld"><span>Reihenfolge</span><input name="reihe" inputmode="numeric" value="${esc(f ? String(f.reihe ?? '') : String(alle.length + 1))}"></label></div>
      <label class="feld"><span><input type="checkbox" name="aktiv" ${!f || f.aktiv !== false ? 'checked' : ''}> aktiv (erscheint im Plan)</span></label>
      <div class="modal-fuss">${f ? `<button type="button" class="knopf leer t-fehler" data-a="pz-fz-weg" data-id="${esc(f.id)}">Löschen</button><button type="button" class="knopf leer" data-a="pz-fz">Neu</button>` : ''}
        <button type="button" class="knopf leer" data-a="zu">Schliessen</button><button class="knopf" type="submit">Speichern</button></div></form>`);
}
// Werkstatt (11.12., Wunsch Mathias): Auftrag in der Wochenansicht antippen → kurze Zusammenfassung, ✕ zurück zur Übersicht
function kurzFenster(b){
  const info = auftragInfo(), a = info.m.get(b.nr), m = (P.mitarbeiter || {})[b.ma], g = bloecke().filter(x => x.nr === b.nr && x.ma === b.ma && x.art === b.art).sort((x, y) => (x.tag + x.von).localeCompare(y.tag + y.von));
  const zeile = (k, v) => v ? `<div class="pz-k-zeile"><span>${k}</span><span>${v}</span></div>` : '';
  modal(`<div class="zwischen" style="align-items:flex-start"><h3 style="margin:0">${esc(bez(b, a))}</h3><button type="button" class="pz-kreuz" data-a="zu" aria-label="Schliessen">✕</button></div>
    <div class="pz-kurz" style="border-left-color:${info.farbe(b.nr)}">
      ${zeile('Wann', `${tagName(b.tag)} ${kurzDatum(b.tag)} · ${esc(b.von)}–${esc(b.bis)} (${esc(stunden(dauer(b)))})`)}
      ${zeile(b.art === 'fz' ? 'Fahrzeug' : 'Wer', esc(m ? m.name : resName(b.ma)))}
      ${zeile('Arbeit', esc((b.text || '') + (b.text ? ' · ' : '') + (ART_TEXT[b.art] || '')))}
      ${b.notiz ? zeile('Notiz', `<span class="pz-notiz">📝 ${esc(b.notiz)}</span>`) : ''}
      ${zeile('Kunde', esc(a && a.kunde || ''))}
      ${zeile('Projektleitung', esc(a ? H.plName(a.nr) || H.pl(a) : ''))}
      ${a && H.montage && H.montage(a) ? zeile('Montage', esc(H.montage(a))) : ''}
      ${g.length > 1 ? zeile('Alle Tage', g.map(x => `${tagName(x.tag)} ${kurzDatum(x.tag)} ${esc(x.von)}–${esc(x.bis)}${x.erledigt ? ' ✓' : ''}`).join('<br>')) : ''}
      ${zeile('Stand', b.erledigt ? `<span class="t-gut">erledigt${b.erledigt.von ? ' · ' + esc(b.erledigt.von) : ''}</span>` : 'offen')}
    </div>
    <h4 style="margin:6px 0">Kommentare</h4>${kommListe(kommVon(b.id))}${kommFormular(b)}
    <div class="modal-fuss">${a && a.job ? `<a class="knopf leer" data-pz-3d="${esc(b.nr)}" href="${esc(encodeURIComponent(b.nr))}/">3D</a>` : ''}${auftrLink(b, 'knopf leer')}
      ${H.recht('planung') >= 1 ? `<button type="button" class="knopf ${b.erledigt ? 'leer' : ''}" data-a="pz-erledigt" data-id="${esc(b.id)}" data-zu="1">${b.erledigt ? 'Wieder offen' : 'Erledigt ✓'}</button>` : ''}
      <button type="button" class="knopf leer" data-a="zu">Zurück zur Übersicht</button></div>`);
}
function hinweis(nr, art){
  if (!nr) return 'Auftrag wählen.';
  const s = (P.soll || {})[nr] || {}, k = zahl(s[art]);
  return k ? `Kalkuliert ${ARTEN[art]}: ${stunden(k)} · schon eingeplant ${stunden(geplant(nr)[art])} · Rest <b>${stunden(rest(nr, art))}</b>. Was nicht in einen Tag passt, wird auf die nächsten Arbeitstage verteilt.`
    : `Für ${ARTEN[art]} ist keine kalkulierte Zeit erfasst (links «Kalkulierte Zeit ✎»). Dauer von Hand eingeben.`;
}
function abwFenster(x, vor){
  const v = x || Object.assign({art:'Ferien', von:heute(), bis:heute(), teil:'ganz'}, vor || {});
  modal(`<h3>${x ? 'Abwesenheit' : '+ Abwesenheit'}</h3>
    <form data-form="pz-abw" data-id="${esc(x ? x.id : '')}">
      <div class="feld"><span>Wer ist betroffen?</span><div class="pz-wer">
        <label class="pz-wer-alle"><input type="checkbox" name="alle" data-pz-alleabw ${v.alle ? 'checked' : ''}> <b>Alle</b> <span class="matt sehrklein">(z. B. Betriebsferien – gilt auch für später erfasste)</span></label>
        ${mitarbeiter().map(m => { const an = v.alle || (Array.isArray(v.mas) && v.mas.length ? v.mas.includes(m.id) : v.ma === m.id);
          return `<label><input type="checkbox" name="mas" value="${esc(m.id)}" ${an ? 'checked' : ''} ${v.alle ? 'disabled' : ''}> ${esc(m.name)}</label>`; }).join('')}</div></div>
      <div class="raster r2">
        <label class="feld"><span>Art</span><select name="art">${ABW_ARTEN.map(a => `<option ${a === v.art ? 'selected' : ''}>${a}</option>`).join('')}</select></label>
        <label class="feld"><span>Von</span>${datumFeld('von', v.von, true)}</label>
        <label class="feld"><span>Bis</span>${datumFeld('bis', v.bis || v.von)}</label>
      </div>
      <div class="feld"><span>Dauer</span><div class="filter">${[['ganz', 'Ganzer Tag'], ['vm', 'Vormittag'], ['nm', 'Nachmittag'], ['zeit', 'Von–bis Uhrzeit']].map(([k, t]) => `<label><input type="radio" name="teil" value="${k}" ${v.teil === k ? 'checked' : ''}> ${t}</label>`).join(' ')}</div></div>
      <div class="raster r2 pz-abwzeit"><label class="feld"><span>Uhrzeit von <span class="matt">(bei «Von–bis»)</span></span>${zeitWahl('zvon', v.zvon || '13:00')}</label><label class="feld"><span>Uhrzeit bis</span>${zeitWahl('zbis', v.zbis || '15:00')}</label></div>
      <label class="feld"><span><input type="checkbox" name="woche" ${v.woche ? 'checked' : ''}> Jede Woche am gleichen Tag (z. B. Berufsschule) – «Bis» = letzter Tag</span></label>
      <label class="feld"><span>Notiz</span><input name="notiz" value="${esc(v.notiz || '')}"></label>
      <div class="modal-fuss">${x ? `<button type="button" class="knopf leer t-fehler" data-a="pz-abw-weg" data-id="${esc(x.id)}">Löschen</button>` : ''}
        <button type="button" class="knopf leer" data-a="zu">Abbrechen</button><button class="knopf" type="submit">Speichern</button></div>
    </form>`);
}
function maFenster(id){
  const m = id ? (P.mitarbeiter || {})[id] : null, alle = liste('mitarbeiter').sort((x, y) => (x.reihe || 0) - (y.reihe || 0) || String(x.name).localeCompare(String(y.name), 'de'));
  modal(`<h3>Mitarbeiter</h3>
    <ul class="liste-einfach">${alle.map(x => `<li><span style="flex:1"><b>${esc(x.name)}</b>${x.kuerzel ? ' · ' + esc(x.kuerzel) : ''}<br><span class="sehrklein matt">${esc(ABTEILUNGEN[x.abt] || 'Werkstatt')} · ${esc(pensumText(x))}${x.aktiv === false ? ' · inaktiv' : ''}</span></span>
      <button class="knopf klein leer" type="button" data-a="pz-ma" data-id="${esc(x.id)}">Bearbeiten</button></li>`).join('') || '<li class="matt">Noch keine Mitarbeiter.</li>'}</ul>
    <form data-form="pz-ma" data-id="${esc(m ? m.id : '')}" style="margin-top:14px">
      <h4>${m ? 'Bearbeiten: ' + esc(m.name) : '+ Mitarbeiter'}</h4>
      <div class="raster r2">
        <label class="feld"><span>Name</span><input name="name" value="${esc(m ? m.name : '')}" required></label>
        <label class="feld"><span>Kürzel</span><input name="kuerzel" value="${esc(m ? m.kuerzel || '' : '')}"></label>
        <label class="feld"><span>Abteilung</span><select name="abt">${Object.entries(ABTEILUNGEN).map(([k, t]) => `<option value="${k}" ${(m ? m.abt || 'werkstatt' : 'werkstatt') === k ? 'selected' : ''}>${t}</option>`).join('')}</select></label>
        <label class="feld"><span>Reihenfolge</span><input name="reihe" inputmode="numeric" value="${esc(m ? String(m.reihe ?? '') : String(alle.length + 1))}"></label>
      </div>
      <div class="feld"><span>Pensum – Stunden je Wochentag (0 = frei)</span><div class="pz-pensum">${WT.map(([w, n]) => `<label><span>${n}</span><input name="t${w}" inputmode="decimal" value="${esc(String(m && m.tage && m.tage[w] != null ? m.tage[w] : (w === 6 ? 0 : (m ? stdBasis(m) : STD))))}"></label>`).join('')}</div></div>
      ${m && m.ausnahmen && Object.keys(m.ausnahmen).length ? `<div class="feld"><span>Ausnahmen (einzelne Tage)</span><ul class="liste-einfach">${Object.keys(m.ausnahmen).sort().map(t => `<li><span style="flex:1">${tagName(t)} ${kurzDatum(t)}${t.slice(0, 4)} · ${zahl(m.ausnahmen[t]) ? esc(stunden(zahl(m.ausnahmen[t]))) + ' arbeiten' : 'frei'} <span class="matt">(normal ${esc(stunden(stdNormal(m, t)))})</span></span>
        <button class="textknopf" type="button" data-a="pz-ausnahme-weg" data-ma="${esc(m.id)}" data-tag="${t}" aria-label="Ausnahme löschen">✕</button></li>`).join('')}</ul></div>` : ''}
      <label class="feld"><span><input type="checkbox" name="aktiv" ${!m || m.aktiv !== false ? 'checked' : ''}> aktiv (erscheint im Plan)</span></label>
      <div class="modal-fuss">${m ? `<button type="button" class="knopf leer t-fehler" data-a="pz-ma-weg" data-id="${esc(m.id)}">Löschen</button><button type="button" class="knopf leer" data-a="pz-ma">Neu</button>` : ''}
        <button type="button" class="knopf leer" data-a="zu">Schliessen</button><button class="knopf" type="submit">Speichern</button></div>
    </form>`);
}
function ausnahmeFenster(maId, tag){
  const m = (P.mitarbeiter || {})[maId]; if (!m) return;
  const normal = stdNormal(m, tag), aus = istAusnahme(m, tag);
  modal(`<h3>Ausnahme für einen Tag</h3><p class="klein">${esc(m.name)} · ${tagName(tag)} ${kurzDatum(tag)}${tag.slice(0, 4)} – laut Pensum ${normal ? esc(stunden(normal)) : 'frei'}.</p>
    <form data-form="pz-ausnahme" data-ma="${esc(m.id)}" data-tag="${tag}">
      <label class="feld"><span>Stunden an diesem Tag (0 = frei)</span><input name="std" inputmode="decimal" value="${esc(String(aus ? zahl(m.ausnahmen[tag]) : (normal || zahl(m.tage && m.tage[1]) || STD)))}"></label>
      <div class="modal-fuss">${aus ? `<button type="button" class="knopf leer t-fehler" data-a="pz-ausnahme-weg" data-ma="${esc(m.id)}" data-tag="${tag}" data-zu="1">Ausnahme löschen</button>` : ''}
        <button type="button" class="knopf leer" data-a="zu">Abbrechen</button><button class="knopf" type="submit">Speichern</button></div></form>`);
}
async function ausnahmeSpeichern(f){
  if (!darfPlanen()) return;
  const m = (P.mitarbeiter || {})[f.dataset.ma], tag = f.dataset.tag, h = Math.max(0, zahl(new FormData(f).get('std'))); if (!m) return;
  m.ausnahmen = Object.assign({}, m.ausnahmen, {[tag]:h}); m.zeit = jetztIso();
  modalZu(); toast(`Ausnahme gespeichert: ${m.name} ${kurzDatum(tag)} ${h ? stunden(h) : 'frei'}.`); await speichern(`Planung: Ausnahme ${m.name} ${tag}`);
}
function sollFenster(nr){
  const s = (P.soll || {})[nr] || {}, g = geplant(nr), a = auftragInfo().m.get(nr);
  modal(`<h3>Kalkulierte Zeit</h3><p class="klein matt">${esc(nr)} ${esc(a && a.titel || '')} – Stunden aus der Kalkulation. Eingeplant wird je Art verglichen.</p>
    <form data-form="pz-soll" data-nr="${esc(nr)}"><div class="raster r3">
      ${Object.entries(ARTEN).map(([k, t]) => `<label class="feld"><span>${t} (h)</span><input name="${k}" inputmode="decimal" value="${esc(s[k] != null ? String(s[k]) : '')}"><span class="sehrklein matt">eingeplant ${stunden(g[k])}</span></label>`).join('')}
    </div><div class="modal-fuss"><button type="button" class="knopf leer" data-a="zu">Abbrechen</button><button class="knopf" type="submit">Speichern</button></div></form>`);
}

// ---------- Speichern aus Formularen ----------
async function blockSpeichern(f){
  if (!darfPlanen()) return;
  const d = daten(Object.fromEntries(new FormData(f).entries()), ['tag']), alt = f.dataset.id ? (P.bloecke || {})[f.dataset.id] : null;
  if (!d) return;
  const nr = auftragAusForm(d); if (nr === null) return; d.nr = nr;
  if (!d.ma || !d.tag) { toast('Mitarbeiter und Tag ausfüllen.'); return; }
  const m = (P.mitarbeiter || {})[d.ma], basis = {nr:d.nr, art:d.art, text:String(d.text || '').trim(), notiz:String(d.notiz || '').trim(), ma:d.ma};
  if (alt) {
    const von = runde(s2h(d.von)), bis = runde(s2h(d.bis));
    if (bis <= von) { toast('«Bis» muss nach «Von» liegen.'); return; }
    P.bloecke[alt.id] = Object.assign({}, alt, basis, {tag:d.tag, von:h2s(von), bis:h2s(bis), zeit:jetztIso()});
    modalZu(); toast('Gespeichert.'); await speichern(`Planung: ${d.nr} ${d.tag} ${h2s(von)}–${h2s(bis)}`); return;
  }
  const h = zahl(d.dauer); if (h <= 0) { toast('Dauer in Stunden eingeben.'); return; }
  const teile = verteilen(m, d.tag, s2h(d.von), h);
  if (!teile.length) { toast('Keine freie Arbeitszeit gefunden (Abwesenheit?).'); return; }
  const gruppe = neueId();
  teile.forEach(t => { const id = neueId(); P.bloecke[id] = Object.assign({id, gruppe, tag:t.tag, von:h2s(t.von), bis:h2s(t.bis), erledigt:null, von_name:ichName(), zeit:jetztIso()}, basis); });
  F.gewaehlt = ''; modalZu();
  toast(teile.length > 1 ? `Eingeplant: ${stunden(h)} auf ${teile.length} Tage verteilt.` : 'Eingeplant.');
  await speichern(`Planung: ${d.nr} ${stunden(h)} ab ${d.tag}`);
}
async function fzBlockSpeichern(f){
  if (!darfPlanen()) return;
  const d = daten(Object.fromEntries(new FormData(f).entries()), ['tag', 'bistag']), alt = f.dataset.id ? (P.bloecke || {})[f.dataset.id] : null;
  if (!d) return;
  const nr = auftragAusForm(d); if (nr === null) return; d.nr = nr;
  if (!d.ma || !d.tag) { toast('Fahrzeug und Tag ausfüllen.'); return; }
  const von = runde(s2h(d.von)), bis = runde(s2h(d.bis));
  if (bis <= von) { toast('«Bis» muss nach «Von» liegen.'); return; }
  const basis = {nr:d.nr, art:'fz', ma:d.ma, text:String(d.text || '').trim(), notiz:String(d.notiz || '').trim(), von:h2s(von), bis:h2s(bis)};
  let neu = [];
  if (alt) { P.bloecke[alt.id] = Object.assign({}, alt, basis, {tag:d.tag, zeit:jetztIso()}); neu = [P.bloecke[alt.id]]; }
  else {
    const ende = d.bistag && d.bistag >= d.tag ? d.bistag : d.tag, gruppe = neueId();
    for (let t = d.tag, n = 0; t <= ende && n < 60; t = plusTage(t, 1), n++) {
      const w = ddate(t).getDay(); if ((w === 0 || w === 6) && t !== d.tag) continue;
      const id = neueId(); P.bloecke[id] = Object.assign({id, gruppe, tag:t, erledigt:null, von_name:ichName(), zeit:jetztIso()}, basis); neu.push(P.bloecke[id]);
    }
  }
  const kf = neu.flatMap(b => ueberlappt(b).map(x => `${kurzDatum(x.tag)} ${x.nr}`));
  F.gewaehlt = ''; modalZu();
  toast(kf.length ? `Achtung: ${resName(d.ma)} ist schon belegt (${[...new Set(kf)].join(', ')}).` : (neu.length > 1 ? `Fahrzeug an ${neu.length} Tagen eingeplant.` : 'Fahrzeug eingeplant.'));
  await speichern(`Planung: Fahrzeug ${d.nr} ${d.tag}`);
}
async function fzSpeichern(f){
  if (!darfPlanen()) return;
  const d = Object.fromEntries(new FormData(f).entries()), id = f.dataset.id || neueId(), alt = (P.fahrzeuge || {})[id];
  const name = String(d.name || '').trim(); if (!name) return;
  P.fahrzeuge = P.fahrzeuge || {};
  P.fahrzeuge[id] = Object.assign({}, alt, {id, name, reihe:parseInt(d.reihe, 10) || 0, aktiv:!!d.aktiv, zeit:jetztIso()});
  toast('Fahrzeug gespeichert.'); fzVerwalten(null); await speichern(`Planung: Fahrzeug ${name}`);
}
async function kommSpeichern(f){
  if (H.recht('planung') < 1) return;
  const b = (P.bloecke || {})[f.dataset.block], text = String(new FormData(f).get('text') || '').trim(); if (!b || !text) return;
  const id = neueId(), z = jetztIso(); P.komm = P.komm || {};
  P.komm[id] = {id, block:b.id, nr:b.nr, text, von:ichName() || 'Werkstatt', erstellt:z, zeit:z, erledigt:null};
  kurzFenster(b); toast('Kommentar gesendet.'); H.nachFenster && H.nachFenster(); await speichern(`Planung: Kommentar ${b.nr}`);
}
async function abwSpeichern(f){
  if (!darfPlanen()) return;
  const fd = new FormData(f), d = daten(Object.fromEntries(fd.entries()), ['von', 'bis']), id = f.dataset.id || neueId();
  if (!d) return;
  if (!d.von) { toast('Startdatum eingeben, z. B. 15.12.2026.'); return; }
  const alle = !!d.alle, mas = alle ? [] : fd.getAll('mas');
  if (!alle && !mas.length) { toast('Mindestens eine Person wählen (oder «Alle»).'); return; }
  const bis = d.bis && d.bis >= d.von ? d.bis : d.von;
  const teil = d.teil || 'ganz';
  if (teil === 'zeit' && s2h(d.zbis) <= s2h(d.zvon)) { toast('Uhrzeit «bis» muss nach «von» liegen.'); return; }
  P.abw[id] = {id, alle, mas, ma:mas[0] || '', art:d.art, von:d.von, bis, teil, woche:!!d.woche, notiz:String(d.notiz || '').trim(), zeit:jetztIso(), ...(teil === 'zeit' ? {zvon:d.zvon, zbis:d.zbis} : {})};
  modalZu(); toast(`Abwesenheit gespeichert (${alle ? 'alle' : mas.length === 1 ? resName(mas[0]) : mas.length + ' Personen'}).`); await speichern(`Planung: Abwesenheit ${d.art} ${d.von}`);
}
async function maSpeichern(f){
  if (!darfPlanen()) return;
  const d = Object.fromEntries(new FormData(f).entries()), id = f.dataset.id || neueId(), alt = (P.mitarbeiter || {})[id];
  const name = String(d.name || '').trim(); if (!name) return;
  P.mitarbeiter[id] = Object.assign({}, alt, {id, name, kuerzel:String(d.kuerzel || '').trim(), tage:Object.fromEntries(WT.map(([w]) => [w, Math.max(0, zahl(d['t' + w]))])), std:zahl(d.t1) || STD, abt:d.abt === 'montage' ? 'montage' : 'werkstatt', reihe:parseInt(d.reihe, 10) || 0, aktiv:!!d.aktiv, zeit:jetztIso()});
  toast('Mitarbeiter gespeichert.'); maFenster(null); await speichern(`Planung: Mitarbeiter ${name}`);
}
async function sollSpeichern(f){
  if (!darfPlanen()) return;
  const d = Object.fromEntries(new FormData(f).entries()), nr = f.dataset.nr;
  P.soll[nr] = {avor:zahl(d.avor), prod:zahl(d.prod), mont:zahl(d.mont), zeit:jetztIso()};
  modalZu(); toast('Kalkulierte Zeit gespeichert.'); await speichern(`Planung: kalkulierte Zeit ${nr}`);
}

// ---------- Ziehen, Kanten, Auswahl, Tasten (11.12., Mathias: «Drag and Drop nicht flüssig», Entf, Ctrl+C/V, Zeit an der Kante schieben) ----------
const istPlan = () => darfPlanen() && F.ansicht !== 'werkstatt' && /^#\/planung/.test(location.hash) && !!$('#beta .pz-raster');
const zeitBei = (zelle, x) => { const r = zelle.getBoundingClientRect(); return T0 + (x - r.left) / r.width * SPANNE; };
const grenze = (h, a, b) => Math.min(b, Math.max(a, h));
const endeFuer = (art, start, d) => art === 'fz' ? start + d : endeNach(start, d);
const zielBei = (x, y) => { const e = document.elementFromPoint(x, y); return e && e.closest && e.closest('#beta [data-pz-ziel]'); };
const passt = (art, ma) => (art === 'fz') === istFz(ma);
function merke(ids){ RUECK.push(ids.map(id => [id, (P.bloecke || {})[id] ? JSON.parse(JSON.stringify(P.bloecke[id])) : null])); if (RUECK.length > 30) RUECK.shift(); }
async function rueckgaengig(){
  const e = RUECK.pop(); if (!e) return; const z = jetztIso();
  e.forEach(([id, alt]) => { if (alt) P.bloecke[id] = Object.assign(alt, {zeit:z}); else if (P.bloecke[id]) Object.assign(P.bloecke[id], {weg:true, zeit:z}); });
  toast('Rückgängig gemacht.'); H.render(); await speichern('Planung: rückgängig');
}
async function loeschen(b){
  merke([b.id]); Object.assign(b, {weg:true, zeit:jetztIso()}); F.sel = '';
  toast(`${b.nr} gelöscht – Ctrl+Z oder «Rückgängig».`); H.render(); await speichern(`Planung: ${b.nr} ${b.tag} gelöscht`);
}
async function einfuegen(ort){
  const k = F.kopie; if (!k || !ort) return;
  if (!passt(k.art, ort.ma)) { toast(k.art === 'fz' ? 'Fahrzeug-Kopie nur in eine Fahrzeug-Zeile.' : 'Arbeit nur bei einem Mitarbeiter einfügen.'); return; }
  const d = dauer(k), start = s2h(ort.von), ende = Math.min(T1, endeFuer(k.art, start, d)), id = neueId();
  merke([id]);
  P.bloecke[id] = Object.assign(JSON.parse(JSON.stringify(k)), {id, gruppe:neueId(), ma:ort.ma, tag:ort.tag, von:h2s(start), bis:h2s(Math.max(start + .5, ende)), erledigt:null, weg:false, von_name:ichName(), zeit:jetztIso()});
  F.sel = id; toast(`Eingefügt: ${k.nr} ${tagName(ort.tag)} ${h2s(start)}–${h2s(ende)}${ende < endeFuer(k.art, start, d) - .01 ? ' (gekürzt bis 17:00)' : ''}.`);
  H.render(); await speichern(`Planung: ${k.nr} kopiert auf ${ort.tag}`);
}
// Auftrag aus der Liste hineinziehen → sofort einplanen: Dauer = Rest der kalkulierten Zeit (sonst 2 h), auf Arbeitstage verteilt; Fahrzeug = dieser Tag 07–17
async function direktEinplanen(nr, z){
  const gruppe = neueId(), basis = {nr, text:'', notiz:'', ma:z.ma, erledigt:null, von_name:ichName()}, neu = [];
  let meldung;
  if (istFz(z.ma)) {
    const id = neueId(); P.bloecke[id] = Object.assign({id, gruppe, art:'fz', tag:z.tag, von:h2s(z.start), bis:h2s(T1), zeit:jetztIso()}, basis); neu.push(id);
    meldung = `${resName(z.ma)} eingeplant: ${tagName(z.tag)} ${h2s(z.start)}–17:00.`;
  } else {
    const m = (P.mitarbeiter || {})[z.ma], art = artFuer(m), r0 = rest(nr, art), h = r0 || 2, teile = verteilen(m, z.tag, z.start, h);
    if (!teile.length) { toast('Keine freie Arbeitszeit gefunden (Abwesenheit?).'); H.render(); return; }
    teile.forEach(t => { const id = neueId(); P.bloecke[id] = Object.assign({id, gruppe, art, tag:t.tag, von:h2s(t.von), bis:h2s(t.bis), zeit:jetztIso()}, basis); neu.push(id); });
    meldung = `${nr} eingeplant: ${stunden(h)}${teile.length > 1 ? ` auf ${teile.length} Tage` : ''}${r0 ? '' : ' (keine kalkulierte Zeit → 2 h)'} – anklicken zum Ändern.`;
  }
  RUECK.push(neu.map(id => [id, null])); F.sel = neu[0]; F.gewaehlt = '';
  toast(meldung); H.render(); await speichern(`Planung: ${nr} eingeplant ab ${z.tag}`);
}
// Info-Feld beim Ziehen: Tag, von–bis, Stunden an diesem Tag
function info(x, y, text){
  let el = $('#beta .pz-info'); if (!el) { el = document.createElement('div'); el.className = 'pz-info'; document.getElementById('beta').appendChild(el); }
  el.innerHTML = text; el.style.left = Math.min(innerWidth - 230, x + 16) + 'px'; el.style.top = Math.max(8, y - 58) + 'px';
}
function vorschau(zelle, von, bis, schlecht){
  let v = $('#beta .pz-vorschau'); if (!v) { v = document.createElement('div'); v.className = 'pz-vorschau'; }
  if (v.parentNode !== zelle) zelle.appendChild(v);
  v.classList.toggle('schlecht', !!schlecht); v.style.cssText = pos(Math.max(T0, von), Math.min(T1, bis));
}
const aufraeumen = () => { ['.pz-info', '.pz-vorschau'].forEach(k => { const e = $('#beta ' + k); if (e) e.remove(); }); $$('#beta .pz-zieht').forEach(e => e.classList.remove('pz-zieht')); document.body.classList.remove('pz-ziehen'); };
const tagText = (ma, tag) => `${esc(resName(ma))} · ${tagName(tag)} ${kurzDatum(tag)}`;

let zieh = null, sperrKlick = false, rafId = 0, letztes = null;
document.addEventListener('pointerdown', ev => {
  if (ev.button > 0 || !istPlan()) return;
  const t = ev.target.closest ? ev.target : null; if (!t) return;
  const blk = t.closest('#beta .pz-blk[data-pz-block]'), kante = blk && t.closest('.pz-kante');
  const a = !blk && t.closest('#beta [data-pz-auftrag]');
  if (!blk && !a) return;
  if (a && (t.closest('[data-a=pz-soll]') || (ev.pointerType !== 'mouse' && !t.closest('.pz-griff')))) return;   // Finger: nur am Griff, sonst scrollt die Liste
  const b = blk && (P.bloecke || {})[blk.dataset.pzBlock]; if (blk && !b) return;
  zieh = {modus:kante ? 'kante' : blk ? 'block' : 'auftrag', seite:kante && kante.dataset.kante, b, nr:a && a.dataset.pzAuftrag, el:blk || a, x:ev.clientX, y:ev.clientY, pid:ev.pointerId, aktiv:false, dx:0};
  if (blk) { const z = blk.closest('.pz-tag'); zieh.zelle = z; zieh.dx = zeitBei(z, ev.clientX) - s2h(b.von); }
  if (kante) { ev.preventDefault(); ev.stopPropagation(); }
}, true);
function bewegen(ev){
  const z0 = zieh;
  if (!z0.aktiv) {
    if (Math.hypot(ev.clientX - z0.x, ev.clientY - z0.y) < 4) return;
    z0.aktiv = true; document.body.classList.add('pz-ziehen');
    if (z0.modus !== 'kante') z0.el.classList.add('pz-zieht');
    try { z0.el.setPointerCapture(ev.pointerId); } catch(e){}
  }
  // am Rand automatisch scrollen
  if (ev.clientY < 70) scrollBy(0, -14); else if (ev.clientY > innerHeight - 50) scrollBy(0, 14);
  const sc = $('#beta .pz-scroll'); if (sc) { const r = sc.getBoundingClientRect(); if (ev.clientX > r.right - 40) sc.scrollLeft += 14; else if (ev.clientX < r.left + 170 && ev.clientX > r.left) sc.scrollLeft -= 14; }
  if (z0.modus === 'kante') {
    const b = z0.b, t = runde(zeitBei(z0.zelle, ev.clientX)); let von = s2h(b.von), bis = s2h(b.bis);
    if (z0.seite === 'l') von = grenze(t, T0, bis - .5); else bis = grenze(t, von + .5, T1);
    z0.neu = {von, bis}; z0.el.style.left = pos(von, bis).split(';')[0].slice(5); z0.el.style.width = pos(von, bis).split(';')[1].slice(6);
    info(ev.clientX, ev.clientY, `<b>${h2s(von)} – ${h2s(bis)}</b><br>${stunden(dauer({art:b.art, von:h2s(von), bis:h2s(bis)}))} an diesem Tag`);
    return;
  }
  const z = zielBei(ev.clientX, ev.clientY);
  if (!z) { const v = $('#beta .pz-vorschau'); if (v) v.remove(); info(ev.clientX, ev.clientY, z0.modus === 'auftrag' ? `<b>${esc(z0.nr)}</b><br>in den Plan ziehen` : 'in den Plan ziehen'); z0.ziel = null; return; }
  const ma = z.dataset.pzMa, tag = z.dataset.pzTag, m = (P.mitarbeiter || {})[ma];
  const art = z0.modus === 'block' ? z0.b.art : (istFz(ma) ? 'fz' : artFuer(m));
  const start = z0.modus === 'block' ? grenze(runde(zeitBei(z, ev.clientX) - z0.dx), T0, T1 - .5) : grenze(runde(zeitBei(z, ev.clientX) - .25), T0, T1 - .5);
  const d = z0.modus === 'block' ? dauer(z0.b) : (art === 'fz' ? 10 : (rest(z0.nr, art) || 2));
  const ende = Math.min(T1, art === 'fz' && z0.modus !== 'block' ? T1 : endeFuer(art, start, d)), ok = passt(art, ma) || z0.modus === 'auftrag';
  z0.ziel = {ma, tag, start, ende, ok};
  vorschau(z, start, ende, !ok);
  info(ev.clientX, ev.clientY, ok ? `<b>${tagText(ma, tag)}</b><br>${h2s(start)} – ${h2s(ende)} · ${stunden(dauer({art, von:h2s(start), bis:h2s(ende)}))}${z0.modus === 'auftrag' && d > dauer({art, von:h2s(start), bis:h2s(ende)}) + .01 ? `<br><span class="matt">Rest ${stunden(d)} → wird auf die nächsten Tage verteilt</span>` : ''}`
    : (art === 'fz' ? 'Fahrzeug nur in Fahrzeug-Zeilen' : 'Hier nur Fahrzeuge'));
}
document.addEventListener('pointermove', ev => {
  if (!zieh) {   // Feld unter der Maus merken (Ctrl+V)
    if (ev.pointerType !== 'mouse' || !F.kopie) return;
    const z = ev.target.closest && ev.target.closest('#beta [data-pz-ziel]');
    F.maus = z ? {ma:z.dataset.pzMa, tag:z.dataset.pzTag, von:h2s(grenze(runde(zeitBei(z, ev.clientX) - .25), T0, T1 - .5))} : null; return;
  }
  if (ev.pointerId !== zieh.pid) return;
  ev.preventDefault(); letztes = ev;
  if (!rafId) rafId = requestAnimationFrame(() => { rafId = 0; if (zieh && letztes) bewegen(letztes); });
}, {passive:false});
document.addEventListener('pointercancel', () => { aufraeumen(); zieh = null; H.render(); });
document.addEventListener('pointerup', async ev => {
  if (!zieh || ev.pointerId !== zieh.pid) return;
  if (rafId) { cancelAnimationFrame(rafId); rafId = 0; if (letztes) bewegen(letztes); }
  const was = zieh; zieh = null; letztes = null; aufraeumen();
  if (!was.aktiv) return;                              // nur angetippt → normales Klicken
  sperrKlick = true; setTimeout(() => { sperrKlick = false; }, 60);
  if (was.modus === 'kante') {
    const b = was.b, n = was.neu; if (!n || (h2s(n.von) === b.von && h2s(n.bis) === b.bis)) { H.render(); return; }
    merke([b.id]); Object.assign(b, {von:h2s(n.von), bis:h2s(n.bis), zeit:jetztIso()}); F.sel = b.id;
    H.render(); await speichern(`Planung: ${b.nr} ${b.tag} ${b.von}–${b.bis}`); return;
  }
  const z = was.ziel; if (!z) { H.render(); return; }
  if (was.modus === 'auftrag') { direktEinplanen(was.nr, z); return; }   // 11.12., Mathias: beim Hineinziehen kein Fenster – Fenster nur nach Anklicken
  const b = was.b;
  if (!z.ok) { toast(b.art === 'fz' ? 'Fahrzeug-Blöcke nur in eine Fahrzeug-Zeile ziehen.' : 'In die Fahrzeug-Zeile einen Auftrag von links ziehen.'); H.render(); return; }
  merke([b.id]); Object.assign(b, {ma:z.ma, tag:z.tag, von:h2s(z.start), bis:h2s(Math.max(z.start + .5, z.ende)), zeit:jetztIso()}); F.sel = b.id;
  H.render(); await speichern(`Planung: ${b.nr} verschoben auf ${z.tag} ${b.von}`);
});
document.addEventListener('click', ev => { if (sperrKlick && ev.target.closest && ev.target.closest('#beta .pz-blk,#beta [data-pz-auftrag],#beta [data-pz-ziel]')) { ev.stopPropagation(); ev.preventDefault(); } }, true);
// Freies Feld antippen → neuer Eintrag mit Auftragssuche (oder Kopie einfügen / gewählten Auftrag einplanen)
document.addEventListener('click', ev => {
  if (sperrKlick || !istPlan()) return;
  const z = ev.target.closest && ev.target.closest('#beta [data-pz-ziel]'); if (!z || ev.target.closest('.pz-blk,.pz-abw,.pz-frei,.pz-ausn,button')) return;
  const ort = {ma:z.dataset.pzMa, tag:z.dataset.pzTag, von:h2s(grenze(runde(zeitBei(z, ev.clientX) - .25), T0, T1 - .5))};
  if (F.tippEinf && F.kopie) { einfuegen(ort); return; }
  if (F.sel) { F.sel = ''; H.render(); return; }
  const nr = F.gewaehlt || '';
  if (istFz(ort.ma)) fzFenster(null, Object.assign({nr}, ort)); else blockFenster(null, Object.assign({nr, art:artFuer((P.mitarbeiter || {})[ort.ma])}, ort));
  if (!nr) setTimeout(() => { const q = $('#b-modal [data-pz-q]'); if (q) q.focus(); }, 60);
});
document.addEventListener('dblclick', ev => {
  if (!istPlan() || H.modalOffen()) return;
  const blk = ev.target.closest && ev.target.closest('#beta .pz-blk[data-id]'); if (!blk) return;
  const b = (P.bloecke || {})[blk.dataset.id]; if (b) { if (b.art === 'fz') fzFenster(b); else blockFenster(b); }
});
document.addEventListener('keydown', ev => {
  const t = ev.target;
  if (t && t.matches && t.matches('[data-pz-q]') && ev.key === 'Enter') { ev.preventDefault(); const e = t.form && t.form.querySelector('.pz-treffer'); if (e) e.click(); return; }
  if (!istPlan() || H.modalOffen()) return;
  if (t && t.closest && t.closest('input,textarea,select,[contenteditable="true"]')) return;
  const ctrl = ev.ctrlKey || ev.metaKey, k = ev.key.toLowerCase();
  const b = F.sel && (P.bloecke || {})[F.sel] && !P.bloecke[F.sel].weg ? P.bloecke[F.sel] : null;
  if ((k === 'delete' || k === 'backspace') && b) { ev.preventDefault(); loeschen(b); }
  else if (ctrl && k === 'c' && b) { ev.preventDefault(); F.kopie = JSON.parse(JSON.stringify(b)); toast(`${b.nr} kopiert – Maus an die gewünschte Stelle, dann Ctrl+V.`); }
  else if (ctrl && k === 'v' && F.kopie) { ev.preventDefault(); if (F.maus) einfuegen(F.maus); else toast('Maus über die Stelle im Plan halten, wo die Kopie hin soll, dann Ctrl+V.'); }
  else if (ctrl && k === 'z' && RUECK.length) { ev.preventDefault(); rueckgaengig(); }
  else if (k === 'escape' && (F.sel || F.tippEinf)) { F.sel = ''; F.tippEinf = false; H.render(); }
});
// Gruppen der Liste links merken
document.addEventListener('toggle', ev => {
  const d = ev.target; if (!d || !d.dataset || d.dataset.pzGruppe == null) return;
  const f = $('#beta [data-pz-filter]'); if (f && f.value.trim()) return;
  const zu = new Set(gruppeZu()); if (d.open) zu.delete(d.dataset.pzGruppe); else zu.add(d.dataset.pzGruppe);
  ls.set('pz-gruppen-zu', JSON.stringify([...zu]));
}, true);
// Fenster «Einplanen»: Art folgt der Abteilung des Mitarbeiters, Dauer dem Rest der kalkulierten Zeit (solange nicht von Hand geändert)
function fensterNachfuehren(f, feld){
  const art = f.elements.art, ma = (P.mitarbeiter || {})[f.elements.ma.value], du = f.querySelector('[data-pz-dauer]');
  if (feld === 'ma' && ma) art.value = artFuer(ma);
  if (du && du.dataset.auto && f.elements.nr.value) { const r = rest(f.elements.nr.value, art.value); if (r) du.value = String(Math.round(r * 2) / 2); }
  const h = f.querySelector('[data-pz-hinweis]'); if (h) h.innerHTML = hinweis(f.elements.nr.value, art.value);
}
// ---------- Anmeldung beim Hauptprogramm ----------
// Kachel «Planung» auf der Auftragsseite: Montage-Start, eingeplante Montage-Tage, Warnung, offene Kommentare, Knopf «Montage einplanen»
function planKachel(d){
  const nr = String(d.nr).split('-')[0], a = H.auftraege().find(x => x.nr === nr); if (!a || H.recht('planung') < 1) return null;
  const mt = H.montage ? H.montage(a) : '', mtxt = montageText(nr), w = montageWarnung(nr), k = kommNr(nr), ko = k.filter(x => !x.erledigt).length, g = geplant(nr);
  return {titel:'Planung', reihe:2, modul:'planung',
    status:`${mt ? `Montage-Start <b>${esc(tagName(mt) + ' ' + dTxt(mt))}</b>` : '<span class="matt">Kein Montage-Start</span>'}
      ${mtxt ? `<br>Montage eingeplant: ${esc(mtxt)}` : ''}${w ? `<br><span class="t-fehler">⚠ ${esc(w)}</span>` : ''}${ko ? `<br><span class="t-pruefen">💬 ${ko} offene${ko === 1 ? 'r' : ''} Kommentar${ko === 1 ? '' : 'e'}</span>` : ''}`,
    knopf: darfPlanen() ? `<a class="knopf klein" href="#/planung?nr=${esc(encodeURIComponent(nr))}">Montage einplanen</a>` : `<a class="knopf klein leer" href="#/planung">Zur Planung</a>`,
    mehr:() => `<h3>Planung ${esc(nr)}</h3>
      <p>${mt ? `Montage-Start: <b>${esc(tagName(mt) + ' ' + dTxt(mt))}</b> <span class="matt sehrklein">(unter «Angaben» änderbar)</span>` : 'Kein Montage-Start eingetragen (unter «Angaben»).'}</p>
      <p>Montage eingeplant: ${mtxt ? esc(mtxt) : '<span class="matt">noch nicht</span>'}</p>
      <p>Eingeplant: AVOR ${esc(stunden(g.avor))} · Produktion ${esc(stunden(g.prod))} · Montage ${esc(stunden(g.mont))}</p>
      ${w ? `<p class="t-fehler">⚠ ${esc(w)}</p>` : ''}<h4>Kommentare der Werkstatt</h4>${kommListe(k, true)}`};
}
// Kommentare der Werkstatt direkt auf der Auftragsseite (11.12., Mathias «Kommentar wird nicht im Auftrag angezeigt»): oben neben Aufgaben, nur wenn welche da sind
function kommKarte(a){
  const nr = String(a.nr).split('-')[0], l = kommNr(nr); if (!l.length || H.recht('planung') < 1) return '';
  const o = l.filter(k => !k.erledigt);
  return `<div class="karte" data-modul="planung"><h3 style="margin:0 0 8px">Kommentare der Werkstatt${o.length ? ` <span class="matt klein">(${o.length} offen)</span>` : ''}</h3>
    ${kommListe(o.length ? o : l.slice(-3), true)}${o.length < l.length ? `<p class="klein matt">${l.length - o.length} erledigt – alle unter Kachel «Planung» → Mehr.</p>` : ''}</div>`;
}
B.erweitern({
  // für die Kalkulation (13.12.): kalkulierte Zeit lesen und setzen
  daten:{
    // für die Zeiterfassung (13.12.): Mitarbeiterliste, eingeplante Blöcke eines Tages, Pensum (ohne Abwesenheiten)
    planung:{
      mitarbeiter:() => Object.values(P.mitarbeiter || {}).filter(m => m && !m.weg && m.aktiv !== false).sort((x, y) => (x.reihe || 0) - (y.reihe || 0) || String(x.name).localeCompare(String(y.name), 'de'))
        .map(m => ({id:m.id, name:m.name, kuerzel:m.kuerzel || '', abt:m.abt || 'werkstatt'})),
      bloeckeAm:(ma, tag) => Object.values(P.bloecke || {}).filter(b => b && !b.weg && b.ma === ma && b.tag === tag && b.art !== 'fz')
        .sort((x, y) => s2h(x.von) - s2h(y.von)).map(b => ({id:b.id, nr:b.nr || '', art:b.art, von:b.von, bis:b.bis, h:dauer(b), text:b.text || ''})),
      pensum:(ma, tag) => { const m = (P.mitarbeiter || {})[ma]; return m ? freieZeiten(m, tag).reduce((s, [a, b]) => s + netto(a, b), 0) : 0; },
      artFuer:ma => artFuer((P.mitarbeiter || {})[ma]),
    },
    planungSoll:{lesen:nr => (P.soll || {})[nr] || null,
    async setzen(nr, h, nachricht){ P.soll = P.soll || {}; P.soll[nr] = {avor:zahl(h.avor), prod:zahl(h.prod), mont:zahl(h.mont), zeit:jetztIso()}; await speichern(nachricht || `Planung: kalkulierte Zeit ${nr}`); }}},
  auftragSeite:[kommKarte],
  kacheln:[planKachel],
  seiten:{planung:seitePlanung},
  nav:[['planung', () => darfPlanen() ? 'Planung' : 'Programm', 'aufgaben']],
  laden:[laden],
  aktionen:{
    'pz-woche'(el){ const n = +el.dataset.wert; F.woche = n ? plusTage(F.woche, n) : montag(heute()); if (!n) F.tag = heute(); H.render(); },
    'pz-ansicht'(el){ F.ansicht = el.dataset.wert || null; H.render(); },
    'pz-werkwoche'(el){ F.werkWoche = el.dataset.wert === '1'; H.render(); },
    'pz-tag'(el){ F.tag = el.dataset.wert; H.render(); },
    'pz-waehlen'(el){ if (!darfPlanen()) return; F.gewaehlt = F.gewaehlt === el.dataset.nr ? '' : el.dataset.nr; H.render(); },
    'pz-block'(el){ const b = (P.bloecke || {})[el.dataset.id]; if (!b) return;
      if (!darfPlanen() || F.ansicht === 'werkstatt') { kurzFenster(b); return; }   // Werkstatt: Zusammenfassung, ✕ = zurück zur Übersicht
      if (F.sel !== b.id) { F.sel = b.id; F.tippEinf = false; H.render(); return; }   // 1. Klick = auswählen, 2. Klick / Doppelklick = bearbeiten
      if (b.art === 'fz') fzFenster(b); else blockFenster(b); },
    'pz-bearb'(){ const b = (P.bloecke || {})[F.sel]; if (b) { if (b.art === 'fz') fzFenster(b); else blockFenster(b); } },
    'pz-kopieren'(){ const b = (P.bloecke || {})[F.sel]; if (!b) return; F.kopie = JSON.parse(JSON.stringify(b)); F.tippEinf = true; F.sel = ''; H.render(); },
    'pz-einf-ende'(){ F.tippEinf = false; H.render(); },
    'pz-loeschen'(){ const b = (P.bloecke || {})[F.sel]; if (b && darfPlanen()) loeschen(b); },
    'pz-abwaehlen'(){ F.sel = ''; H.render(); },
    'pz-rueck'(){ if (darfPlanen()) rueckgaengig(); },
    'pz-grob'(el){ F.grob = el.dataset.wert === '1'; H.render(); },
    'pz-zurwoche'(el){ F.woche = el.dataset.wert; F.grob = false; H.render(); },
    'pz-komm-neu'(el){ const b = (P.bloecke || {})[el.dataset.id]; if (b) kurzFenster(b); setTimeout(() => { const t = $('#b-modal .pz-kommform textarea'); if (t) t.focus(); }, 50); },
    async 'pz-komm-erl'(el){ const k = (P.komm || {})[el.dataset.id]; if (!k || !darfPlanen()) return;
      k.erledigt = k.erledigt ? null : {zeit:jetztIso(), von:ichName()}; k.zeit = jetztIso();
      el.closest('li').classList.toggle('erl', !!k.erledigt); el.textContent = k.erledigt ? 'wieder offen' : 'erledigt ✓'; H.nachFenster && H.nachFenster();
      await speichern(`Planung: Kommentar ${k.nr} ${k.erledigt ? 'erledigt' : 'offen'}`); },
    'pz-kal'(el){ const txt = el.parentNode.querySelector('[data-pz-datum]'), pk = el.parentNode.querySelector('[data-pz-dpick]');
      pk.value = isoAus(txt.value) || heute(); try { pk.showPicker(); } catch(e){ txt.focus(); txt.select(); } },
    'pz-such-wahl'(el){ const f = el.closest('form'), nr = el.dataset.nr, a = H.auftraege().find(x => x.nr === nr); if (!f) return;
      f.elements.nr.value = nr; const g = f.querySelector('.pz-gewaehlt'); g.hidden = false; g.querySelector('b').textContent = nr;
      g.childNodes[1].textContent = ' ' + (a && a.titel || '') + ' '; f.querySelector('.pz-suchbox').hidden = true;
      if (f.dataset.form === 'pz-block') fensterNachfuehren(f, 'nr'); },
    'pz-modus'(el){ const f = el.closest('form'); if (!f) return; const m = el.dataset.wert, feld = f.querySelector('.pz-suchfeld');
      feld.dataset.pzModus = m; f.elements.modus.value = m; f.elements.nr.value = m === 'suche' ? f.elements.nr.value : '';
      f.querySelector('.pz-suchbox').hidden = m !== 'suche'; f.querySelector('.pz-neuauftr').hidden = m !== 'neu'; f.querySelector('.pz-freiinfo').hidden = m !== 'frei';
      f.querySelector('.pz-gewaehlt').hidden = true;
      const t = m === 'neu' ? f.elements.neu_nr : m === 'frei' ? f.elements.text : f.querySelector('[data-pz-q]'); if (t) t.focus();
      if (f.dataset.form === 'pz-block') { const h = f.querySelector('[data-pz-hinweis]'); if (h) h.innerHTML = m === 'frei' ? 'Ohne Auftrag – zählt nicht zur kalkulierten Zeit eines Auftrags.' : hinweis(f.elements.nr.value, f.elements.art.value); } },
    'pz-such-neu'(el){ const f = el.closest('form'); if (!f) return; f.querySelector('.pz-gewaehlt').hidden = true; f.querySelector('.pz-suchbox').hidden = false; f.elements.modus.value = 'suche'; f.querySelector('.pz-neuauftr').hidden = true; f.querySelector('.pz-freiinfo').hidden = true;
      sucheAuffrischen(f); const q = f.querySelector('[data-pz-q]'); q.focus(); },
    'pz-fz'(el){ if (darfPlanen()) fzVerwalten(el.dataset.id || null); },
    async 'pz-fz-weg'(el){ const f = (P.fahrzeuge || {})[el.dataset.id]; if (!f || !darfPlanen() || !confirm(`«${f.name}» löschen?`)) return;
      f.weg = true; f.zeit = jetztIso(); fzVerwalten(null); await speichern(`Planung: Fahrzeug ${f.name} gelöscht`); },
    'pz-abw'(el){ if (!darfPlanen()) return; const x = (P.abw || {})[el.dataset.id]; if (x) abwFenster(x); },
    'pz-abw-neu'(){ if (!mitarbeiter().length) { toast('Zuerst Mitarbeiter erfassen.'); maFenster(null); return; } abwFenster(null); },
    'pz-ma'(el){ maFenster(el.dataset.id || null); },
    'pz-soll'(el){ sollFenster(el.dataset.nr); },
    'pz-ausnahme'(el){ if (darfPlanen()) ausnahmeFenster(el.dataset.ma, el.dataset.tag); },
    async 'pz-ausnahme-weg'(el){ const m = (P.mitarbeiter || {})[el.dataset.ma]; if (!m || !darfPlanen() || !m.ausnahmen) return;
      const a = Object.assign({}, m.ausnahmen); delete a[el.dataset.tag]; m.ausnahmen = a; m.zeit = jetztIso();
      if (el.dataset.zu) modalZu(); else maFenster(m.id); toast('Ausnahme gelöscht.'); await speichern(`Planung: Ausnahme ${m.name} ${el.dataset.tag} gelöscht`); },
    async 'pz-erledigt'(el){
      const b = (P.bloecke || {})[el.dataset.id]; if (!b || H.recht('planung') < 1) return;
      b.erledigt = b.erledigt ? null : {zeit:jetztIso(), von:ichName()}; b.zeit = jetztIso();
      if (el.dataset.zu) modalZu(); toast(b.erledigt ? 'Als erledigt gemeldet.' : 'Wieder offen.'); H.render();
      await speichern(`Planung: ${b.nr} ${b.tag} ${b.erledigt ? 'erledigt' : 'wieder offen'}`);
    },
    async 'pz-block-weg'(el){ const b = (P.bloecke || {})[el.dataset.id]; if (!b || !darfPlanen() || !confirm('Diesen Block entfernen?')) return;
      b.weg = true; b.zeit = jetztIso(); modalZu(); await speichern(`Planung: ${b.nr} ${b.tag} entfernt`); },
    async 'pz-abw-weg'(el){ const x = (P.abw || {})[el.dataset.id]; if (!x || !darfPlanen() || !confirm('Abwesenheit löschen?')) return;
      x.weg = true; x.zeit = jetztIso(); modalZu(); await speichern(`Planung: Abwesenheit gelöscht`); },
    async 'pz-ma-weg'(el){ const m = (P.mitarbeiter || {})[el.dataset.id]; if (!m || !darfPlanen() || !confirm(`«${m.name}» löschen? Eingeplante Blöcke bleiben gespeichert, erscheinen aber nicht mehr.`)) return;
      m.weg = true; m.zeit = jetztIso(); maFenster(null); await speichern(`Planung: Mitarbeiter ${m.name} gelöscht`); },
  },
  aenderungen:[ev => { const t = ev.target; if (!t.dataset) return;
    if (t.dataset.pzFeld && t.form) fensterNachfuehren(t.form, t.dataset.pzFeld);
    if (t.dataset.pzArchiv !== undefined && t.form) sucheAuffrischen(t.form);
    if (t.dataset.pzAlle !== undefined) { F.alleOffen = t.checked; H.render(); }
    if (t.dataset.pzAlleabw !== undefined && t.form) t.form.querySelectorAll('[name=mas]').forEach(c => { c.disabled = t.checked; if (t.checked) c.checked = true; });
    if (t.dataset.pzDpick !== undefined) { const txt = t.parentNode.querySelector('[data-pz-datum]'); if (t.value) { txt.value = dTxt(t.value); txt.dispatchEvent(new Event('change', {bubbles:true})); } return; }
    if (t.dataset.pzDatum !== undefined) {
      const iso = isoAus(t.value); t.classList.toggle('falsch', iso === null); if (iso) t.value = dTxt(iso);
      const partner = t.form && ({von:'bis', tag:'bistag'})[t.name], b = partner && t.form.elements[partner];
      if (iso && b) { const bi = isoAus(b.value); if (!bi || bi < iso) b.value = dTxt(iso); }
    } }],
  eingaben:[ev => { const t = ev.target; if (!t.dataset) return;
    if (t.dataset.pzDauer !== undefined) delete t.dataset.auto;
    if (t.dataset.pzQ !== undefined && t.form) sucheAuffrischen(t.form);
    if (t.dataset.pzFilter !== undefined) offenFiltern(t.value); }],
  formulare:{'pz-komm':kommSpeichern, 'pz-fzblock':fzBlockSpeichern, 'pz-fz':fzSpeichern, 'pz-ausnahme':ausnahmeSpeichern, 'pz-block':blockSpeichern, 'pz-abw':abwSpeichern, 'pz-ma':maSpeichern, 'pz-soll':sollSpeichern},
});
})();
