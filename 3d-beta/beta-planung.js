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
const ABW_ARTEN = ['Ferien', 'Kurs', 'Krank', 'Berufsschule', 'Kompensation', 'Militär/Zivildienst', 'Andere'];
const VORSCHLAEGE = ['Werkstattplanung', 'Zuschnitt', 'CNC', 'Kanten', 'Bankraum', 'Zusammenbau', 'Oberfläche', 'Beschläge', 'Verpacken', 'Montage', 'Ausmessen'];
const FARBEN = ['#8E7861', '#3f7a9c', '#6f8a3c', '#b5651d', '#7b5aa6', '#2f8f83', '#a0485d', '#5b6f8f'];
const LEER = () => ({v:1, mitarbeiter:{}, bloecke:{}, abw:{}, soll:{}});
let P = Object.assign(LEER(), ls.json('beta-planung', {}));
const F = {woche:null, ansicht:null, tag:null, werkWoche:false, gewaehlt:''};   // gewaehlt = Auftrag zum Einplanen per Antippen (Tablet)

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

// ---------- Daten ----------
const liste = k => Object.values(P[k] || {}).filter(x => x && !x.weg);
const mitarbeiter = () => liste('mitarbeiter').filter(m => m.aktiv !== false).sort((x, y) => (x.reihe || 0) - (y.reihe || 0) || String(x.name).localeCompare(String(y.name), 'de'));
const bloecke = () => liste('bloecke');
const darfPlanen = () => H.recht('planung') >= 2;
const ichName = () => { const i = H.ich(); return (i && !i.not && i.name) || ls.get('beta-name') || ''; };
function mischen(a, b){
  const m = LEER();
  for (const q of [a, b]) for (const k of ['mitarbeiter', 'bloecke', 'abw', 'soll']) for (const [id, x] of Object.entries((q && q[k]) || {})) {
    if (!x) continue; const alt = m[k][id];
    if (!alt || String(x.zeit || '') > String(alt.zeit || '')) m[k][id] = JSON.parse(JSON.stringify(x));
  }
  return m;
}
async function speichern(nachricht){
  ls.set('beta-planung', JSON.stringify(P));
  if (!H.repoBereit()) { toast('Nur auf diesem Gerät gespeichert – Gerät unter Verwaltung → Gerät freischalten.'); H.render(); return; }
  try { P = await H.kontrolleSchreiben(PFAD, P, mischen, nachricht); ls.set('beta-planung', JSON.stringify(P)); }
  catch(e){ toast('Speichern im Repo fehlgeschlagen: ' + e.message); }
  if (!H.modalOffen()) H.render();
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
const dauer = b => Math.max(0, s2h(b.bis) - s2h(b.von));
function geplant(nr){ const g = {avor:0, prod:0, mont:0}; bloecke().forEach(b => { if (b.nr === nr && g[b.art] != null) g[b.art] += dauer(b); }); return g; }

// ---------- Abwesenheiten ----------
function abwAm(maId, tag){
  return liste('abw').filter(x => x.ma === maId && (x.woche
    ? tag >= x.von && (!x.bis || tag <= x.bis) && ddate(tag).getDay() === ddate(x.von).getDay()
    : tag >= x.von && tag <= (x.bis || x.von)));
}
const abwSpanne = x => x.teil === 'vm' ? [T0, 12] : x.teil === 'nm' ? [12, T1] : [T0, T1];
function kapazitaet(m, tag){
  let k = zahl(m.std) || 8.5;
  abwAm(m.id, tag).forEach(x => { k -= x.teil === 'vm' || x.teil === 'nm' ? k / 2 : k; });
  return Math.max(0, k);
}

// ---------- Raster (Planung und Werkstatt-Woche) ----------
const pos = (von, bis) => `left:${((von - T0) / SPANNE * 100).toFixed(3)}%;width:${(Math.max(.25, bis - von) / SPANNE * 100).toFixed(3)}%`;
function blockHtml(b, info, ziehbar){
  const a = info.m.get(b.nr), von = s2h(b.von), bis = s2h(b.bis);
  return `<button type="button" class="pz-blk${b.erledigt ? ' fertig' : ''}" style="${pos(Math.max(T0, von), Math.min(T1, bis))};background:${info.farbe(b.nr)}" data-a="pz-block" data-id="${esc(b.id)}"
    ${ziehbar ? `draggable="true" data-pz-block="${esc(b.id)}"` : ''} title="${esc(`${b.von}–${b.bis} · ${b.nr}${a && a.titel ? ' ' + a.titel : ''} · ${b.text || ARTEN[b.art] || ''}`)}">
    <b>${esc(b.nr)}${a && a.titel ? ' ' + esc(a.titel) : ''}</b><span>${esc(b.text || ARTEN[b.art] || '')}${b.notiz ? ' 📝' : ''}</span></button>`;
}
function raster(info, ziehbar){
  const tage = wocheTage(), ma = mitarbeiter(), h = heute();
  if (!ma.length) return `<div class="leerhinweis">Noch keine Mitarbeiter erfasst.${darfPlanen() ? ' «Mitarbeiter» oben rechts → «+ Mitarbeiter».' : ''}</div>`;
  return `<div class="pz-scroll"><div class="pz-raster">
    <div class="pz-kopf pz-name"></div>${tage.map(t => `<div class="pz-kopf${t === h ? ' heute' : ''}"><b>${tagName(t)}</b> ${kurzDatum(t)}<div class="pz-skala">${[8, 10, 12, 14, 16].map(x => `<i style="left:${((x - T0) / SPANNE * 100)}%">${x}</i>`).join('')}</div></div>`).join('')}
    ${ma.map(m => `<div class="pz-name"><b>${esc(m.name)}</b>${m.kuerzel ? `<span class="matt sehrklein"> ${esc(m.kuerzel)}</span>` : ''}</div>
      ${tage.map(t => { const bl = bloecke().filter(b => b.ma === m.id && b.tag === t), ab = abwAm(m.id, t), kap = kapazitaet(m, t), last = bl.reduce((s, b) => s + dauer(b), 0), q = kap ? last / kap : (last ? 2 : 0);
        return `<div class="pz-tag${t === h ? ' heute' : ''}" data-pz-ma="${esc(m.id)}" data-pz-tag="${t}" ${ziehbar ? 'data-pz-ziel="1"' : ''}>
          ${ab.map(x => { const [v, z] = abwSpanne(x); return `<button type="button" class="pz-abw" style="${pos(v, z)}" data-a="pz-abw" data-id="${esc(x.id)}" title="${esc(x.art + (x.notiz ? ': ' + x.notiz : ''))}"><span>${esc(x.art)}</span></button>`; }).join('')}
          ${bl.sort((x, y) => s2h(x.von) - s2h(y.von)).map(b => blockHtml(b, info, ziehbar)).join('')}
          <div class="pz-last${q > 1.05 ? ' zuviel' : q >= .95 ? ' voll' : ''}" title="${esc(`${stunden(last)} von ${stunden(kap)} geplant`)}"><span style="width:${Math.min(100, q * 100).toFixed(0)}%"></span></div></div>`; }).join('')}`).join('')}
  </div></div>`;
}
function legende(info){
  const name = p => { const a = H.auftraege().find(x => H.pl(x) === p); return (a && H.plName(a.nr)) || p; };
  return `<div class="pz-legende">${info.pls.map(p => `<span><i style="background:${info.farbePl(p)}"></i>${esc(name(p))}</span>`).join('')}<span><i class="abw"></i>Abwesend</span><span>✓ = erledigt gemeldet</span></div>`;
}
function wochenNav(){
  return `<div class="pz-woche"><button class="knopf klein leer" type="button" data-a="pz-woche" data-wert="-7" aria-label="Woche zurück">‹</button>
    <b>KW ${kw(F.woche)}</b> <span class="matt">${kurzDatum(F.woche)}–${kurzDatum(plusTage(F.woche, 4))}${F.woche.slice(0, 4)}</span>
    <button class="knopf klein leer" type="button" data-a="pz-woche" data-wert="7" aria-label="Woche vor">›</button>
    ${F.woche !== montag(heute()) ? '<button class="knopf klein leer" type="button" data-a="pz-woche" data-wert="0">Heute</button>' : ''}</div>`;
}

// ---------- Seite «Planung» (Admin, Projektleitung) ----------
function seitePlanung(args, q){
  if (!F.woche) F.woche = montag(heute());
  const werk = !darfPlanen() || F.ansicht === 'werkstatt';
  if (werk) return seiteWerkstatt();
  const info = auftragInfo(), offen = einzuplanen(info);
  $('#b-app').innerHTML = `<div class="bw bw-breit">
  ${H.seitenkopf('Produktion und Montage', 'Planung', `<button class="knopf leer" type="button" data-a="pz-abw-neu">+ Abwesenheit</button><button class="knopf leer" type="button" data-a="pz-ma">Mitarbeiter</button><button class="knopf leer" type="button" data-a="pz-ansicht" data-wert="werkstatt">Werkstatt-Anzeige</button>`)}
  ${H.keinRepoHinweis()}
  <div class="zwischen" style="flex-wrap:wrap;gap:10px;margin-bottom:10px">${wochenNav()}${legende(info)}</div>
  <div class="pz-layout">
    <aside class="pz-offen"><h3>Einzuplanen</h3><p class="sehrklein matt" style="margin:0 0 8px">In den Plan ziehen – oder antippen und dann im Plan auf Mitarbeiter und Zeit tippen.</p>
      ${offen.map(a => { const s = (P.soll || {})[a.nr] || {}, g = geplant(a.nr);
        const balken = k => { const z = zahl(s[k]); return z ? `<div class="pz-soll"><span>${ARTEN[k]}</span><span class="pz-bar"><i style="width:${Math.min(100, g[k] / z * 100).toFixed(0)}%"></i></span><span class="matt">${Math.round(g[k] / z * 100)} %</span></div>` : ''; };
        return `<div class="pz-auftrag${F.gewaehlt === a.nr ? ' gewaehlt' : ''}" draggable="true" data-pz-auftrag="${esc(a.nr)}" style="border-left-color:${info.farbe(a.nr)}">
          <button type="button" class="pz-a-titel" data-a="pz-waehlen" data-nr="${esc(a.nr)}"><b>${esc(a.nr)}</b> ${esc(a.titel || '')}<br><span class="sehrklein matt">${esc(H.PHASEN[H.phase(a)])}${H.pl(a) ? ' · ' + esc(H.pl(a)) : ''}</span></button>
          ${balken('avor')}${balken('prod')}${balken('mont')}
          <button class="textknopf sehrklein" type="button" data-a="pz-soll" data-nr="${esc(a.nr)}">Kalkulierte Zeit ✎${!(s.avor || s.prod || s.mont) ? ' <span class="t-pruefen">fehlt</span>' : ''}</button></div>`; }).join('') || '<p class="klein matt">Keine aktiven Aufträge.</p>'}
    </aside>
    <div class="pz-haupt">${F.gewaehlt ? `<div class="hilfebox" style="margin:0 0 8px">Auftrag <b>${esc(F.gewaehlt)}</b> gewählt – jetzt im Plan auf Mitarbeiter und Zeit tippen. <button class="textknopf" type="button" data-a="pz-waehlen" data-nr="">Abbrechen</button></div>` : ''}
      ${raster(info, true)}</div>
  </div></div>`;
}

// ---------- Werkstatt-Anzeige ----------
let uhr = null;
function seiteWerkstatt(){
  if (!F.tag || montag(F.tag) !== F.woche) F.tag = wocheTage().includes(heute()) ? heute() : F.woche;
  const info = auftragInfo(), ma = mitarbeiter(), jetzt = new Date(), jh = jetzt.getHours() + jetzt.getMinutes() / 60, istHeute = F.tag === heute();
  const zurueck = darfPlanen() ? '<button class="knopf leer" type="button" data-a="pz-ansicht" data-wert="">Zur Planung</button>' : '';
  $('#b-app').innerHTML = `<div class="bw bw-breit pz-werk">
  ${H.seitenkopf('Programm', 'Werkstatt', `<span class="pz-uhr" data-pz-uhr>${h2s(jh)}</span>${zurueck}`)}
  ${H.keinRepoHinweis()}
  <div class="zwischen" style="flex-wrap:wrap;gap:10px;margin-bottom:12px">${wochenNav()}
    <div class="filter"><button type="button" class="${F.werkWoche ? '' : 'an'}" data-a="pz-werkwoche" data-wert="0">Tag</button><button type="button" class="${F.werkWoche ? 'an' : ''}" data-a="pz-werkwoche" data-wert="1">Woche</button></div></div>
  ${F.werkWoche ? `${legende(info)}${raster(info, false)}<p class="klein matt">Block antippen = diesen Tag gross anzeigen.</p>` : `
  <div class="filter pz-tage">${wocheTage().map(t => `<button type="button" class="${t === F.tag ? 'an' : ''}" data-a="pz-tag" data-wert="${t}">${tagName(t)} ${kurzDatum(t)}${t === heute() ? ' · heute' : ''}</button>`).join('')}</div>
  <div class="pz-karten">${ma.map(m => { const bl = bloecke().filter(b => b.ma === m.id && b.tag === F.tag).sort((x, y) => s2h(x.von) - s2h(y.von)), ab = abwAm(m.id, F.tag);
    return `<div class="pz-karte"><h3>${esc(m.name)}</h3>
      ${ab.map(x => `<p class="pz-abwtext">${esc(x.art)}${x.teil === 'vm' ? ' (Vormittag)' : x.teil === 'nm' ? ' (Nachmittag)' : ''}${x.notiz ? ' – ' + esc(x.notiz) : ''}</p>`).join('')}
      ${bl.map(b => { const a = info.m.get(b.nr), j = istHeute && s2h(b.von) <= jh && s2h(b.bis) > jh;
        return `<div class="pz-job${j ? ' jetzt' : ''}${b.erledigt ? ' fertig' : ''}" style="border-left-color:${info.farbe(b.nr)}">
          <div class="pz-zeit">${esc(b.von)}–${esc(b.bis)}${j ? ' <span class="bchip akzent">jetzt</span>' : ''}${b.erledigt ? ' <span class="bchip gut">erledigt</span>' : ''}</div>
          <div class="pz-was"><b>${esc(b.nr)}</b> ${esc(a && a.titel || '')}</div>
          <div>${esc(b.text || ARTEN[b.art] || '')}</div>${b.notiz ? `<div class="pz-notiz">📝 ${esc(b.notiz)}</div>` : ''}
          <div class="kfuss">${a && a.job ? `<a class="knopf klein leer" href="${esc(encodeURIComponent(b.nr))}/">3D</a>` : ''}<a class="knopf klein leer" href="#/auftrag/${esc(encodeURIComponent(b.nr))}">Auftrag</a>
            <button class="knopf klein ${b.erledigt ? 'leer' : ''}" type="button" data-a="pz-erledigt" data-id="${esc(b.id)}">${b.erledigt ? 'Wieder offen' : 'Erledigt ✓'}</button></div></div>`; }).join('')
      || (ab.length ? '' : '<p class="klein matt">Nichts eingeplant.</p>')}</div>`; }).join('') || '<div class="leerhinweis">Noch keine Mitarbeiter erfasst.</div>'}</div>`}
  </div>`;
  clearInterval(uhr); uhr = setInterval(() => { const u = $('[data-pz-uhr]'); if (!u) { clearInterval(uhr); return; } const d = new Date(); u.textContent = h2s(d.getHours() + d.getMinutes() / 60); }, 30000);
}

// ---------- Fenster ----------
function blockFenster(b, vor){
  const info = auftragInfo(), x = b || Object.assign({art:'prod', von:'07:00', bis:'09:00', tag:heute()}, vor || {});
  const auftr = [...info.m.values()].filter(a => !a.archiv || a.nr === x.nr).sort((p, q) => String(q.nr).localeCompare(String(p.nr), 'de', {numeric:true}));
  const a = info.m.get(x.nr);
  modal(`<h3>${b ? 'Eingeplant' : 'Einplanen'}</h3>
    <form data-form="pz-block" data-id="${esc(b ? b.id : '')}">
      <div class="raster r2">
        <label class="feld"><span>Auftrag</span><select name="nr" required><option value="">– wählen –</option>${auftr.map(o => `<option value="${esc(o.nr)}" ${o.nr === x.nr ? 'selected' : ''}>${esc(o.nr)} ${esc(o.titel || '')}</option>`).join('')}</select></label>
        <label class="feld"><span>Art</span><select name="art">${Object.entries(ARTEN).map(([k, t]) => `<option value="${k}" ${x.art === k ? 'selected' : ''}>${t}</option>`).join('')}</select></label>
      </div>
      <label class="feld"><span>Beschreibung</span><input name="text" list="pz-vorschlaege" value="${esc(x.text || '')}" placeholder="z. B. Zuschnitt, CNC, Bankraum"></label>
      <datalist id="pz-vorschlaege">${VORSCHLAEGE.map(v => `<option value="${esc(v)}">`).join('')}</datalist>
      <label class="feld"><span>Notiz für die Werkstatt</span><textarea name="notiz" rows="2">${esc(x.notiz || '')}</textarea></label>
      <div class="raster r2">
        <label class="feld"><span>Mitarbeiter</span><select name="ma" required>${mitarbeiter().map(m => `<option value="${esc(m.id)}" ${m.id === x.ma ? 'selected' : ''}>${esc(m.name)}</option>`).join('')}</select></label>
        <label class="feld"><span>Tag</span><input type="date" name="tag" value="${esc(x.tag)}" required></label>
        <label class="feld"><span>Von</span><input type="time" name="von" step="1800" min="06:00" max="20:00" value="${esc(x.von)}" required></label>
        <label class="feld"><span>Bis</span><input type="time" name="bis" step="1800" min="06:00" max="20:00" value="${esc(x.bis)}" required></label>
      </div>
      ${b ? `<p class="klein">${a && a.job ? `<a href="${esc(encodeURIComponent(b.nr))}/">3D öffnen</a> · ` : ''}<a href="#/auftrag/${esc(encodeURIComponent(b.nr))}">Auftrag öffnen</a>${b.erledigt ? ` · <span class="t-gut">erledigt gemeldet${b.erledigt.von ? ' von ' + esc(b.erledigt.von) : ''}</span>` : ''}</p>` : ''}
      <div class="modal-fuss">${b ? `<button type="button" class="knopf leer t-fehler" data-a="pz-block-weg" data-id="${esc(b.id)}">Entfernen</button><button type="button" class="knopf leer" data-a="pz-erledigt" data-id="${esc(b.id)}" data-zu="1">${b.erledigt ? 'Wieder offen' : 'Erledigt'}</button>` : ''}
        <button type="button" class="knopf leer" data-a="zu">Abbrechen</button><button class="knopf" type="submit">Speichern</button></div>
    </form>`);
}
function abwFenster(x, vor){
  const v = x || Object.assign({art:'Ferien', von:heute(), bis:heute(), teil:'ganz'}, vor || {});
  modal(`<h3>${x ? 'Abwesenheit' : '+ Abwesenheit'}</h3>
    <form data-form="pz-abw" data-id="${esc(x ? x.id : '')}">
      <div class="raster r2">
        <label class="feld"><span>Mitarbeiter</span><select name="ma" required>${mitarbeiter().map(m => `<option value="${esc(m.id)}" ${m.id === v.ma ? 'selected' : ''}>${esc(m.name)}</option>`).join('')}</select></label>
        <label class="feld"><span>Art</span><select name="art">${ABW_ARTEN.map(a => `<option ${a === v.art ? 'selected' : ''}>${a}</option>`).join('')}</select></label>
        <label class="feld"><span>Von</span><input type="date" name="von" value="${esc(v.von)}" required></label>
        <label class="feld"><span>Bis</span><input type="date" name="bis" value="${esc(v.bis || v.von)}"></label>
      </div>
      <div class="feld"><span>Dauer</span><div class="filter">${[['ganz', 'Ganzer Tag'], ['vm', 'Vormittag'], ['nm', 'Nachmittag']].map(([k, t]) => `<label><input type="radio" name="teil" value="${k}" ${v.teil === k ? 'checked' : ''}> ${t}</label>`).join(' ')}</div></div>
      <label class="feld"><span><input type="checkbox" name="woche" ${v.woche ? 'checked' : ''}> Jede Woche am gleichen Tag (z. B. Berufsschule) – «Bis» = letzter Tag</span></label>
      <label class="feld"><span>Notiz</span><input name="notiz" value="${esc(v.notiz || '')}"></label>
      <div class="modal-fuss">${x ? `<button type="button" class="knopf leer t-fehler" data-a="pz-abw-weg" data-id="${esc(x.id)}">Löschen</button>` : ''}
        <button type="button" class="knopf leer" data-a="zu">Abbrechen</button><button class="knopf" type="submit">Speichern</button></div>
    </form>`);
}
function maFenster(id){
  const m = id ? (P.mitarbeiter || {})[id] : null, alle = liste('mitarbeiter').sort((x, y) => (x.reihe || 0) - (y.reihe || 0) || String(x.name).localeCompare(String(y.name), 'de'));
  modal(`<h3>Mitarbeiter</h3>
    <ul class="liste-einfach">${alle.map(x => `<li><span style="flex:1"><b>${esc(x.name)}</b>${x.kuerzel ? ' · ' + esc(x.kuerzel) : ''}<br><span class="sehrklein matt">${stunden(zahl(x.std) || 8.5)} pro Tag${x.aktiv === false ? ' · inaktiv' : ''}</span></span>
      <button class="knopf klein leer" type="button" data-a="pz-ma" data-id="${esc(x.id)}">Bearbeiten</button></li>`).join('') || '<li class="matt">Noch keine Mitarbeiter.</li>'}</ul>
    <form data-form="pz-ma" data-id="${esc(m ? m.id : '')}" style="margin-top:14px">
      <h4>${m ? 'Bearbeiten: ' + esc(m.name) : '+ Mitarbeiter'}</h4>
      <div class="raster r2">
        <label class="feld"><span>Name</span><input name="name" value="${esc(m ? m.name : '')}" required></label>
        <label class="feld"><span>Kürzel</span><input name="kuerzel" value="${esc(m ? m.kuerzel || '' : '')}"></label>
        <label class="feld"><span>Stunden pro Tag</span><input name="std" inputmode="decimal" value="${esc(m ? String(m.std ?? 8.5) : '8.5')}"></label>
        <label class="feld"><span>Reihenfolge</span><input name="reihe" inputmode="numeric" value="${esc(m ? String(m.reihe ?? '') : String(alle.length + 1))}"></label>
      </div>
      <label class="feld"><span><input type="checkbox" name="aktiv" ${!m || m.aktiv !== false ? 'checked' : ''}> aktiv (erscheint im Plan)</span></label>
      <div class="modal-fuss">${m ? `<button type="button" class="knopf leer t-fehler" data-a="pz-ma-weg" data-id="${esc(m.id)}">Löschen</button><button type="button" class="knopf leer" data-a="pz-ma">Neu</button>` : ''}
        <button type="button" class="knopf leer" data-a="zu">Schliessen</button><button class="knopf" type="submit">Speichern</button></div>
    </form>`);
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
  const d = Object.fromEntries(new FormData(f).entries()), id = f.dataset.id || neueId(), alt = (P.bloecke || {})[id];
  let von = runde(s2h(d.von)), bis = runde(s2h(d.bis));
  if (!d.nr || !d.ma || !d.tag) { toast('Auftrag, Mitarbeiter und Tag ausfüllen.'); return; }
  if (bis <= von) { toast('«Bis» muss nach «Von» liegen.'); return; }
  P.bloecke[id] = Object.assign({}, alt, {id, nr:d.nr, art:d.art, text:String(d.text || '').trim(), notiz:String(d.notiz || '').trim(), ma:d.ma, tag:d.tag, von:h2s(von), bis:h2s(bis),
    erledigt:alt ? alt.erledigt || null : null, von_name:alt ? alt.von_name : ichName(), zeit:jetztIso()});
  F.gewaehlt = ''; modalZu(); toast(alt ? 'Gespeichert.' : 'Eingeplant.');
  await speichern(`Planung: ${d.nr} ${d.tag} ${h2s(von)}–${h2s(bis)}`);
}
async function abwSpeichern(f){
  if (!darfPlanen()) return;
  const d = Object.fromEntries(new FormData(f).entries()), id = f.dataset.id || neueId();
  const bis = d.bis && d.bis >= d.von ? d.bis : d.von;
  P.abw[id] = {id, ma:d.ma, art:d.art, von:d.von, bis, teil:d.teil || 'ganz', woche:!!d.woche, notiz:String(d.notiz || '').trim(), zeit:jetztIso()};
  modalZu(); toast('Abwesenheit gespeichert.'); await speichern(`Planung: Abwesenheit ${d.art} ${d.von}`);
}
async function maSpeichern(f){
  if (!darfPlanen()) return;
  const d = Object.fromEntries(new FormData(f).entries()), id = f.dataset.id || neueId(), alt = (P.mitarbeiter || {})[id];
  const name = String(d.name || '').trim(); if (!name) return;
  P.mitarbeiter[id] = Object.assign({}, alt, {id, name, kuerzel:String(d.kuerzel || '').trim(), std:zahl(d.std) || 8.5, reihe:parseInt(d.reihe, 10) || 0, aktiv:!!d.aktiv, zeit:jetztIso()});
  toast('Mitarbeiter gespeichert.'); maFenster(null); await speichern(`Planung: Mitarbeiter ${name}`);
}
async function sollSpeichern(f){
  if (!darfPlanen()) return;
  const d = Object.fromEntries(new FormData(f).entries()), nr = f.dataset.nr;
  P.soll[nr] = {avor:zahl(d.avor), prod:zahl(d.prod), mont:zahl(d.mont), zeit:jetztIso()};
  modalZu(); toast('Kalkulierte Zeit gespeichert.'); await speichern(`Planung: kalkulierte Zeit ${nr}`);
}

// ---------- Ziehen (Maus) und Antippen (Tablet) ----------
const zeitAus = (el, clientX) => { const r = el.getBoundingClientRect(); return Math.min(T1 - .5, Math.max(T0, runde(T0 + (clientX - r.left) / r.width * SPANNE - .25))); };
let zieh = null;
document.addEventListener('dragstart', ev => {
  const a = ev.target.closest && ev.target.closest('#beta [data-pz-auftrag]'), b = ev.target.closest && ev.target.closest('#beta [data-pz-block]');
  if (!a && !b) return;
  if (!darfPlanen()) { ev.preventDefault(); return; }
  zieh = a ? {nr:a.dataset.pzAuftrag} : {id:b.dataset.pzBlock, dx:0};
  if (b) { const r = b.getBoundingClientRect(), t = b.closest('.pz-tag').getBoundingClientRect(); zieh.dx = (ev.clientX - r.left) / t.width * SPANNE; }
  try { ev.dataTransfer.setData('text/plain', a ? a.dataset.pzAuftrag : b.dataset.pzBlock); ev.dataTransfer.effectAllowed = 'move'; } catch(e){}
});
document.addEventListener('dragover', ev => { const z = zieh && ev.target.closest && ev.target.closest('#beta [data-pz-ziel]'); if (!z) return; ev.preventDefault();
  $$('#beta .pz-tag.drop').forEach(x => { if (x !== z) x.classList.remove('drop'); }); z.classList.add('drop'); });
document.addEventListener('dragend', () => { zieh = null; $$('#beta .pz-tag.drop').forEach(x => x.classList.remove('drop')); });
document.addEventListener('drop', async ev => {
  const z = zieh && ev.target.closest && ev.target.closest('#beta [data-pz-ziel]'); if (!z) return; ev.preventDefault();
  const was = zieh; zieh = null; z.classList.remove('drop');
  const ma = z.dataset.pzMa, tag = z.dataset.pzTag;
  if (was.nr) { const v = zeitAus(z, ev.clientX); blockFenster(null, {nr:was.nr, ma, tag, von:h2s(v), bis:h2s(Math.min(T1, v + 2)), art:H.phase(auftragInfo().m.get(was.nr) || {}) === 2 ? 'mont' : 'prod'}); return; }
  const b = (P.bloecke || {})[was.id]; if (!b) return;
  const d = dauer(b), v = Math.min(T1 - d, Math.max(T0, runde(T0 + (ev.clientX - z.getBoundingClientRect().left) / z.getBoundingClientRect().width * SPANNE - was.dx)));
  Object.assign(b, {ma, tag, von:h2s(v), bis:h2s(v + d), zeit:jetztIso()});
  H.render(); await speichern(`Planung: ${b.nr} verschoben auf ${tag} ${h2s(v)}`);
});
// Tablet: gewählten Auftrag mit Antippen eines Tages einplanen
document.addEventListener('click', ev => {
  if (!F.gewaehlt) return;
  const z = ev.target.closest && ev.target.closest('#beta [data-pz-ziel]'); if (!z || ev.target.closest('.pz-blk,.pz-abw')) return;
  const v = zeitAus(z, ev.clientX);
  blockFenster(null, {nr:F.gewaehlt, ma:z.dataset.pzMa, tag:z.dataset.pzTag, von:h2s(v), bis:h2s(Math.min(T1, v + 2))});
});

// ---------- Anmeldung beim Hauptprogramm ----------
B.erweitern({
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
      if (!darfPlanen() || F.ansicht === 'werkstatt') { F.tag = b.tag; F.werkWoche = false; H.render(); return; }
      blockFenster(b); },
    'pz-abw'(el){ if (!darfPlanen()) return; const x = (P.abw || {})[el.dataset.id]; if (x) abwFenster(x); },
    'pz-abw-neu'(){ if (!mitarbeiter().length) { toast('Zuerst Mitarbeiter erfassen.'); maFenster(null); return; } abwFenster(null, {ma:mitarbeiter()[0].id}); },
    'pz-ma'(el){ maFenster(el.dataset.id || null); },
    'pz-soll'(el){ sollFenster(el.dataset.nr); },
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
  formulare:{'pz-block':blockSpeichern, 'pz-abw':abwSpeichern, 'pz-ma':maSpeichern, 'pz-soll':sollSpeichern},
});
})();
