/* Aufgaben (To-do) je Auftrag – Modul der Beta-Oberfläche (Ticket #1, Wunsch Mathias 03.12.2026).
   Entscheide: Gesamtübersicht nach Priorität A/B/C/D, nur automatisch aus «Fällig bis» (A heute/überfällig, B bis Sonntag oder 96 h, C später, D ohne Termin);
   Felder: Auftrag, Position (optional), Titel, Fällig bis, Zuständig, Notiz, Fotos; eigenes Modul in den Rechten
   (Ansehen = sehen und eigene Aufgaben abhaken, Bearbeiten = erfassen, zuweisen, ändern, löschen); eigener Menüpunkt «Aufgaben».
   Speichern: localStorage beta-aufgaben, Branch kontrolle aufgaben/aufgaben.json {v, aufgaben:{id:{id, nr, pos, titel, notiz, prio, faellig,
   zust, erledigt:{zeit, von}|null, fotos:[], erstellt, von, zeit, weg}}}, Zusammenführen je Aufgabe nach «zeit» (Fotos vereinigt);
   Fotos aufgaben/fotos/<id>-<n>.jpg (1600 px). */
(function(){
'use strict';
const B = window.BETA, H = B.h, {$, $$, esc, ls, mz, toast, modal, modalZu, kurz, jetztIso, neueId} = H;
const W = () => H.W();
const PFAD = 'aufgaben/aufgaben.json';
const PRIO = {A:'heute fällig', B:'diese Woche / 96 h', C:'später', D:'ohne Termin'};
let AUFG = ls.json('beta-aufgaben', {v:1, aufgaben:{}});
const F = {wer:null, status:'offen', nr:'', prio:'', q:''};   // wer null = Standard (Admin: Meine bzw. ohne Namen Alle; sonst immer Meine)

const heute = () => { const d = new Date(); return `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, '0')}-${String(d.getDate()).padStart(2, '0')}`; };
const faelligJetzt = t => !t.erledigt && !!t.faellig && t.faellig <= heute();
// Priorität nur automatisch aus «Fällig bis» (Wunsch Mathias 03.12.): A = heute oder überfällig, B = bis Sonntag dieser Woche
// oder in den nächsten 96 Stunden, C = später, D = ohne Termin
const tag = d => `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, '0')}-${String(d.getDate()).padStart(2, '0')}`;
function prioAus(faellig){
  if (!faellig) return 'D';
  const jetzt = new Date(), so = new Date(jetzt); so.setDate(so.getDate() + (7 - so.getDay()) % 7);
  const in96 = new Date(jetzt.getTime() + 96 * 3600e3), grenze = tag(so) > tag(in96) ? tag(so) : tag(in96);
  return faellig <= heute() ? 'A' : faellig <= grenze ? 'B' : 'C';
}
const wirkPrio = t => prioAus(t.faellig);
const alle = () => Object.values(AUFG.aufgaben || {}).filter(t => t && !t.weg);
const offen = () => alle().filter(t => !t.erledigt);
const ichName = () => { const i = H.ich(); return (i && !i.not && i.name) || ls.get('beta-name') || ''; };
const darfAlles = () => H.recht('aufgaben') >= 2;
// Zuständig (07.12., Wunsch Mathias): Standard = Projektleitung des Auftrags; ältere Aufgaben ohne Zuständigen zählen für die Projektleitung
const zustVon = t => t.zust || H.plName(t.nr) || '';
const istMeine = (t, ich) => !!ich && zustVon(t) === ich;
// Tab «Aufgaben»: nur eigene; nur der Admin kann auf andere/alle umschalten
const darfWaehlen = () => !!H.istAdmin();
const werWahl = () => { if (!darfWaehlen()) return 'meine'; if (F.wer) return F.wer; return ichName() ? 'meine' : 'alle'; };
const darfHaken = t => darfAlles() || (H.recht('aufgaben') >= 1 && istMeine(t, ichName()));
const sortiere = (x, y) => 'ABCD'.indexOf(wirkPrio(x)) - 'ABCD'.indexOf(wirkPrio(y)) || String(x.faellig || '9999').localeCompare(String(y.faellig || '9999')) || String(x.erstellt).localeCompare(String(y.erstellt));
function datum(f){ if (!f) return ''; const [j, m, t] = f.split('-'); return `${t}.${m}.${j.slice(2)}`; }
function faelligText(t){
  if (!t.faellig) return '';
  const h = heute(), m = new Date(); m.setDate(m.getDate() + 1);
  const morgen = `${m.getFullYear()}-${String(m.getMonth() + 1).padStart(2, '0')}-${String(m.getDate()).padStart(2, '0')}`;
  if (t.erledigt) return 'fällig ' + datum(t.faellig);
  if (t.faellig < h) return `<span class="t-fehler">überfällig seit ${datum(t.faellig)}</span>`;
  if (t.faellig === h) return '<span class="t-fehler">heute fällig</span>';
  if (t.faellig === morgen) return '<span class="t-pruefen">morgen fällig</span>';
  return 'fällig ' + datum(t.faellig);
}

// ---------- Speichern ----------
function mischen(a, b){
  const m = {};
  for (const q of [a, b]) for (const [id, t] of Object.entries((q && q.aufgaben) || {})) {
    const x = m[id];
    if (!x) { m[id] = JSON.parse(JSON.stringify(t)); continue; }
    const neu = String(t.zeit || '') > String(x.zeit || '') ? t : x;
    m[id] = Object.assign({}, JSON.parse(JSON.stringify(neu)), {fotos:[...new Set([...(x.fotos || []), ...(t.fotos || [])])]});
  }
  return {v:1, aufgaben:m};
}
async function speichern(nachricht){
  ls.set('beta-aufgaben', JSON.stringify(AUFG));
  if (!H.repoBereit()) { toast('Nur auf diesem Gerät gespeichert – Gerät unter Verwaltung → Gerät freischalten.'); H.render(); return; }
  try { AUFG = await H.kontrolleSchreiben(PFAD, AUFG, mischen, nachricht); ls.set('beta-aufgaben', JSON.stringify(AUFG)); }
  catch(e){ toast('Speichern im Repo fehlgeschlagen: ' + e.message); }
  if (!H.modalOffen()) H.render();
}
async function laden(){
  const f = await W().holeKontrolle(PFAD);
  if (f.d) { AUFG = mischen(f.d, AUFG); ls.set('beta-aufgaben', JSON.stringify(AUFG)); }
}

// ---------- Anzeige ----------
// Auftrag und Position einer Aufgabe (einmal je Zeichnen nachschlagen)
function nachschlagen(){
  const m = new Map(H.auftraege().map(a => [a.nr, a]));
  return t => { const a = m.get(t.nr), p = a && t.pos ? (a.pos || []).find(q => q.id === t.pos) : null;
    return {a, p, text:`${t.nr}${a && a.titel ? ' ' + a.titel : ''}`, pos:t.pos ? (p ? `Pos. ${p.nr}${p.titel ? ' ' + p.titel : ''}` : 'Position gelöscht') : ''}; };
}
const prioHtml = t => `<span class="afprio ${wirkPrio(t)}" title="${esc(PRIO[wirkPrio(t)])} (automatisch aus dem Fälligkeitsdatum)">${wirkPrio(t)}</span>`;
function zeile(t, info, mitAuftrag){
  const i = info(t), txt = `${t.titel} ${t.notiz || ''} ${i.text} ${i.pos} ${zustVon(t)}`.toLowerCase();
  return `<div class="af-zeile${t.erledigt ? ' erledigt' : ''}" data-af-text="${esc(txt)}">
    <button type="button" class="af-haken" data-a="af-haken" data-id="${esc(t.id)}" aria-pressed="${!!t.erledigt}" aria-label="${t.erledigt ? 'Wieder offen' : 'Erledigt'}: ${esc(t.titel)}" ${darfHaken(t) ? '' : 'disabled title="Nur die zuständige Person oder Bearbeiten-Recht"'}>✓</button>
    <button type="button" class="af-inhalt" data-a="af-zeigen" data-id="${esc(t.id)}">
      ${prioHtml(t)}<span class="af-titel">${esc(t.titel)}${(t.fotos || []).length ? ' <small>📷</small>' : ''}${t.notiz ? ' <small title="Notiz">📝</small>' : ''}</span>
      <span class="af-sub sehrklein matt">${mitAuftrag ? esc(i.text) + (i.pos ? ' · ' : '') : ''}${esc(i.pos)}</span></button>
    <span class="af-meta klein">${zustVon(t) ? esc(zustVon(t)) : '<span class="matt">niemand</span>'}<br><span class="sehrklein">${t.erledigt ? `<span class="t-gut">erledigt ${esc(kurz(t.erledigt.zeit))}${t.erledigt.von ? ' · ' + esc(t.erledigt.von) : ''}</span>` : faelligText(t)}</span></span>
  </div>`;
}
function seiteAufgaben(args, q){
  if (q && q.get('nr') != null) { F.nr = q.get('nr'); history.replaceState(null, '', '#/aufgaben'); }
  const info = nachschlagen(), ich = ichName(), liste = alle(), wer = werWahl();
  const passt = t => (F.status === 'alle' || (F.status === 'offen' ? !t.erledigt : !!t.erledigt))
    && (wer === 'alle' || (wer === 'meine' ? istMeine(t, ich) : zustVon(t) === wer))
    && (!F.nr || t.nr === F.nr) && (!F.prio || wirkPrio(t) === F.prio);
  const sicht = liste.filter(passt).sort(sortiere), off = offen();
  const leute = [...new Set([...H.personen(), ...liste.map(zustVon).filter(Boolean)])].sort((x, y) => x.localeCompare(y, 'de'));
  const nrn = [...new Set(liste.map(t => t.nr))].sort((x, y) => String(y).localeCompare(String(x), 'de', {numeric:true}));
  const qq = F.q.toLowerCase();
  $('#b-app').innerHTML = `<div class="bw">
  ${H.seitenkopf('To-do je Auftrag', 'Aufgaben', darfAlles() ? `<button class="knopf" type="button" data-a="af-neu" data-nr="${esc(F.nr)}">+ Aufgabe</button>` : '')}
  ${H.keinRepoHinweis()}
  <div class="raster r4" style="margin-bottom:20px">${'ABCD'.split('').map(p => `<button type="button" class="kz ${F.prio === p ? 'an' : ''}" data-a="af-prio" data-wert="${p}">
    <div class="zahl"><span class="afprio gross ${p}">${p}</span> ${off.filter(t => wirkPrio(t) === p && (wer === 'alle' || (wer === 'meine' ? istMeine(t, ich) : zustVon(t) === wer))).length}</div><div class="was">${PRIO[p]}</div>
    <div class="wo">${p === 'A' ? `${off.filter(faelligJetzt).length} davon fällig` : 'offen'}${wer === 'meine' ? ' · meine' : wer !== 'alle' ? ' · ' + esc(wer) : ''}</div></button>`).join('')}</div>
  <div class="zwischen" style="margin-bottom:14px;gap:10px;flex-wrap:wrap"><div class="zeile" style="flex-wrap:wrap">
    <div class="filter">${[['offen', 'Offen'], ['erledigt', 'Erledigt'], ['alle', 'Alle']].map(x => `<button type="button" class="${F.status === x[0] ? 'an' : ''}" data-a="af-filter" data-feld="status" data-wert="${x[0]}">${x[1]}</button>`).join('')}</div>
    ${darfWaehlen() ? `<select class="eingabe" data-af="wer" aria-label="Zuständig"><option value="alle">Alle Personen</option><option value="meine" ${wer === 'meine' ? 'selected' : ''}>Meine${ich ? ' (' + esc(ich) + ')' : ''}</option>
      ${leute.filter(n => n !== ich).map(n => `<option ${wer === n ? 'selected' : ''}>${esc(n)}</option>`).join('')}</select>` : `<span class="klein matt" data-af-nurmeine>Meine Aufgaben${ich ? ' (' + esc(ich) + ')' : ''}</span>`}
    <select class="eingabe" data-af="nr" aria-label="Auftrag"><option value="">Alle Aufträge</option>${nrn.map(n => `<option value="${esc(n)}" ${F.nr === n ? 'selected' : ''}>${esc(info({nr:n}).text)}</option>`).join('')}</select>
    ${F.prio ? `<button class="textknopf" type="button" data-a="af-prio" data-wert="${F.prio}">Priorität ${F.prio} aufheben</button>` : ''}</div>
    <input class="eingabe suche" type="search" placeholder="Suchen" data-af="q" value="${esc(F.q)}" aria-label="Aufgaben suchen"></div>
  <div id="af-liste">${'ABCD'.split('').map(p => { const g = sicht.filter(t => wirkPrio(t) === p); if (!g.length) return '';
    return `<section class="af-gruppe" data-af-gruppe><h3><span class="afprio ${p}">${p}</span> ${PRIO[p]} <span class="matt klein">(${g.length})</span></h3>
      ${g.map(t => zeile(t, info, true)).join('')}</section>`; }).join('') || `<div class="leerhinweis">${liste.length ? (wer === 'meine' ? 'Keine eigenen Aufgaben mit diesem Filter. Alle Aufgaben eines Auftrags stehen auf der Auftragsseite.' : 'Keine Aufgaben mit diesem Filter.') : 'Noch keine Aufgaben. Oben «+ Aufgabe» oder auf der Auftragsseite.'}</div>`}</div>
  <p class="klein matt" style="margin-top:14px">Priorität A = sofort. Eine Aufgabe wird automatisch A, sobald ihr Fälligkeitsdatum erreicht ist. Abhaken: die zuständige Person oder wer «Bearbeiten» hat.</p></div>`;
  if (qq) filtern();
}
function filtern(){
  const q = F.q.toLowerCase();
  $$('#af-liste [data-af-text]').forEach(r => { r.hidden = !!q && !r.dataset.afText.includes(q); });
  $$('#af-liste [data-af-gruppe]').forEach(g => { g.hidden = !$$('[data-af-text]', g).some(r => !r.hidden); });
}
// Karte auf der Auftragsseite (alle Aufgaben des Auftrags) und auf der Positionsseite (nur diese Position)
function karte(nr, posId, posName){
  const info = nachschlagen(), l = alle().filter(t => t.nr === nr && (!posId || t.pos === posId)), o = l.filter(t => !t.erledigt).sort(sortiere);
  return `<div class="karte" data-modul="aufgaben"><div class="zwischen"><h3 style="margin:0">Aufgaben${o.length ? ` <span class="matt klein">(${o.length} offen)</span>` : ''}</h3>
    ${darfAlles() ? `<button class="knopf klein leer" type="button" data-a="af-neu" data-nr="${esc(nr)}" data-pos="${esc(posId || '')}">+ Aufgabe</button>` : ''}</div>
    ${o.length ? `<div class="af-karte">${o.slice(0, 8).map(t => zeile(t, info, false)).join('')}</div>${o.length > 8 ? `<p class="klein matt">… und ${o.length - 8} weitere</p>` : ''}`
      : `<p class="klein matt" style="margin-top:10px">Keine offenen Aufgaben${posName ? ' für ' + esc(posName) : ''}.</p>`}
    ${l.length ? `<p class="klein" style="margin-top:8px"><a href="#/aufgaben?nr=${esc(encodeURIComponent(nr))}">Alle Aufgaben des Auftrags${l.length > o.length ? ` (inkl. ${l.length - o.length} erledigt)` : ''} →</a></p>` : ''}</div>`;
}

// ---------- Erfassen / Bearbeiten ----------
function posOptionen(nr, wahl){
  const a = H.auftraege().find(x => x.nr === nr), ps = (a && a.pos) || [];
  return `<option value="">Ganzer Auftrag</option>${ps.map(p => `<option value="${esc(p.id)}" ${p.id === wahl ? 'selected' : ''}>Pos. ${esc(p.nr)}${p.titel ? ' ' + esc(p.titel) : ''}</option>`).join('')}`;
}
function fenster(t, vor){
  vor = vor || {};
  const neu = !t, x = t ? Object.assign({}, t, {zust:zustVon(t)}) : {nr:vor.nr || '', pos:vor.pos || '', prio:'B', titel:'', notiz:'', faellig:'', zust:H.plName(vor.nr || ''), fotos:[]};
  const auftr = H.auftraege().filter(a => !a.archiv || a.nr === x.nr).sort((p, q) => String(q.nr).localeCompare(String(p.nr), 'de', {numeric:true}));
  const leute = H.personen(); if (x.zust && !leute.includes(x.zust)) leute.push(x.zust);
  modal(`<h3>${neu ? 'Neue Aufgabe' : 'Aufgabe'}</h3>
    ${!neu && x.erledigt ? `<div class="hilfebox" style="margin:0 0 12px"><span class="t-gut">✓ Erledigt ${esc(kurz(x.erledigt.zeit))}${x.erledigt.von ? ' von ' + esc(x.erledigt.von) : ''}</span></div>` : ''}
    <form data-form="aufgabe" data-id="${esc(t ? t.id : '')}">
    <label class="feld"><span>Was ist zu tun?</span><input name="titel" required maxlength="160" value="${esc(x.titel)}" placeholder="z. B. Muster Fronten beim Kunden abholen"></label>
    <div class="raster r2"><label class="feld"><span>Auftrag</span><select name="nr" required data-af-nr><option value="">– wählen –</option>${auftr.map(a => `<option value="${esc(a.nr)}" ${a.nr === x.nr ? 'selected' : ''}>${esc(a.nr)}${a.titel ? ' ' + esc(a.titel) : ''}</option>`).join('')}</select></label>
      <label class="feld"><span>Position</span><select name="pos" data-af-pos>${posOptionen(x.nr, x.pos)}</select></label></div>
    <div class="raster r2"><label class="feld"><span>Fällig bis</span><input type="date" name="faellig" value="${esc(x.faellig || '')}" data-af-faellig>
      <span class="sehrklein matt" data-af-priohinweis>Priorität: ${prioAus(x.faellig)} – ${PRIO[prioAus(x.faellig)]} (automatisch)</span></label>
      <label class="feld"><span>Zuständig</span><select name="zust" required data-af-zust ${neu ? 'data-auto="1"' : ''}><option value="">– wählen –</option>${leute.map(n => `<option ${n === x.zust ? 'selected' : ''}>${esc(n)}</option>`).join('')}</select></label></div>
    <label class="feld"><span>Notiz</span><textarea name="notiz" placeholder="Details, Masse, Ansprechperson …">${esc(x.notiz || '')}</textarea></label>
    ${(x.fotos || []).length ? `<div class="fotos" style="margin-bottom:10px">${x.fotos.map(p => `<button type="button" class="foto" data-foto="${esc(p)}" data-a="foto-gross" aria-label="Foto ansehen">…</button>`).join('')}</div>` : ''}
    <div class="feld"><span>Fotos ${(x.fotos || []).length ? 'dazu' : '(optional)'}</span><div class="zeile"><label class="knopf klein leer">Fotos wählen<input name="fotos" type="file" accept="image/*" multiple hidden data-fotozahl-quelle></label><span class="klein matt" data-fotozahl>keine</span></div></div>
    ${neu ? '' : `<p class="sehrklein matt">Erfasst ${esc(kurz(x.erstellt))}${x.von ? ' von ' + esc(x.von) : ''}${x.zeit && x.zeit !== x.erstellt ? ' · geändert ' + esc(kurz(x.zeit)) : ''}</p>`}
    <div class="modal-fuss"><button class="knopf" type="submit">${neu ? 'Aufgabe erfassen' : 'Speichern'}</button></div></form>
    <div class="modal-fuss af-fuss">${neu ? '' : `<button type="button" class="textknopf" data-a="af-weg" data-id="${esc(t.id)}">Löschen</button>
      ${darfHaken(t) ? `<button type="button" class="knopf leer" data-a="af-haken" data-id="${esc(t.id)}" data-zu="1">${t.erledigt ? 'Wieder offen' : '✓ Erledigt'}</button>` : ''}`}
      <button type="button" class="knopf leer" data-a="zu">${neu ? 'Abbrechen' : 'Schliessen'}</button></div>`);
  $$('#b-modal [data-foto]').forEach(async b => { try { b.style.backgroundImage = `url("${await H.fotoUrl(b.dataset.foto)}")`; b.textContent = ''; } catch(e){ b.textContent = 'Foto'; } });
}
async function absenden(f){
  const d = Object.fromEntries([...new FormData(f).entries()].filter(([, v]) => typeof v === 'string'));
  if (!d.nr) { toast('Bitte einen Auftrag wählen.'); return; }
  if (!d.zust) { toast('Bitte wählen, wer zuständig ist.'); return; }
  const z = jetztIso(), alt = f.dataset.id && AUFG.aufgaben[f.dataset.id], id = alt ? alt.id : neueId();
  const t = Object.assign(alt ? JSON.parse(JSON.stringify(alt)) : {id, erstellt:z, von:ichName(), erledigt:null, fotos:[]},
    {nr:d.nr, pos:d.pos || '', titel:(d.titel || '').trim(), notiz:(d.notiz || '').trim(), prio:prioAus(d.faellig || ''), faellig:d.faellig || '', zust:d.zust || '', zeit:z});
  if (!t.titel) { toast('Bitte eintragen, was zu tun ist.'); return; }
  const dateien = [...((f.fotos && f.fotos.files) || [])], knopf = $('button[type=submit]', f); if (knopf) knopf.disabled = true;
  modalZu();
  if (dateien.length && H.repoBereit()) {
    toast('Fotos werden hochgeladen …');
    for (let i = 0; i < dateien.length; i++) {
      try { const {blob} = await H.bildVerkleinern(dateien[i], 1600), pfad = `aufgaben/fotos/${id}-${(t.fotos || []).length + 1}.jpg`;
        await H.dateiSchreiben(pfad, blob, `Aufgabe ${t.nr}: Foto`); t.fotos = (t.fotos || []).concat([pfad]); }
      catch(e){ toast('Foto ' + (i + 1) + ' nicht gespeichert: ' + e.message); }
    }
  } else if (dateien.length) toast('Fotos brauchen ein freigeschaltetes Gerät – Aufgabe ohne Fotos gespeichert.');
  AUFG.aufgaben[id] = t;
  toast(alt ? 'Aufgabe gespeichert.' : `Aufgabe erfasst (${wirkPrio(t)}${t.zust ? ', ' + t.zust : ''}).`);
  await speichern(`Aufgabe ${t.nr}: ${alt ? 'geändert' : 'neu'} – ${t.titel}`);
}

// Für beta-kunde.js (Demo, gleiches Gerät): Aufgaben aus Kundenrückmeldungen anlegen – nur neue IDs
window.BETA.aufgabenNeu = async (liste, nachricht) => {
  const neu = liste.filter(t => !AUFG.aufgaben[t.id]); if (!neu.length) return;
  neu.forEach(t => { AUFG.aufgaben[t.id] = t; }); ls.set('beta-aufgaben', JSON.stringify(AUFG)); H.render();
  await speichern(nachricht);
};
// Für beta-kunde.js: Wunsch im Kunden-Fenster erledigt/offen → zugehörige Aufgabe «k<id>» mitziehen
window.BETA.aufgabeKunde = async (wunschId, erledigt) => {
  const t = AUFG.aufgaben['k' + wunschId]; if (!t || !!t.erledigt === !!erledigt) return;
  t.erledigt = erledigt ? {zeit:jetztIso(), von:ichName()} : null; t.zeit = jetztIso();
  await speichern(`Aufgabe ${t.nr}: ${erledigt ? 'erledigt' : 'wieder offen'} (Kundenwunsch) – ${t.titel}`);
};
B.erweitern({
  seiten:{aufgaben:seiteAufgaben},
  nav:[['aufgaben', 'Aufgaben', 'auftraege', () => { const ich = ichName(); return offen().filter(t => faelligJetzt(t) && (!ich || istMeine(t, ich))).length; }]],
  laden:[laden],
  inhalt:[],
  daten:{aufgaben:() => offen().map(t => Object.assign({}, t, {wp:wirkPrio(t)}))},   // für die Übersicht
  chips:[a => { if (!a.alleKeys) return ''; const o = offen().filter(t => t.nr === a.nr); if (!o.length) return '';
    const n = o.filter(t => wirkPrio(t) === 'A').length;
    return `<span class="bchip ${n ? 'fehler' : ''}" title="Offene Aufgaben${n ? ', davon ' + n + ' mit Priorität A' : ''}">${esc(mz(o.length, 'Aufgabe', 'Aufgaben'))}${n ? ` · ${n}× A` : ''}</span>`; }],
  auftragSeite:[a => karte(a.nr, '', '')],
  auftragKarten:[d => { const r = H.auftrag(d.nr); return r && r.position && r.auftrag ? karte(r.auftrag.nr, r.position.id, `Pos. ${r.position.nr}`) : ''; }],
  aktionen:{
    'af-neu'(el){ fenster(null, {nr:el.dataset.nr || F.nr || '', pos:el.dataset.pos || ''}); },
    'af-zeigen'(el){ const t = AUFG.aufgaben[el.dataset.id]; if (t) fenster(t); },
    'af-prio'(el){ F.prio = F.prio === el.dataset.wert ? '' : el.dataset.wert; H.render(); },
    'af-filter'(el){ F[el.dataset.feld] = el.dataset.wert; H.render(); },
    async 'af-haken'(el){
      const t = AUFG.aufgaben[el.dataset.id]; if (!t) return;
      if (!darfHaken(t)) { toast('Abhaken darf die zuständige Person oder wer «Bearbeiten» hat.'); return; }
      t.erledigt = t.erledigt ? null : {zeit:jetztIso(), von:ichName()}; t.zeit = jetztIso();
      if (el.dataset.zu) modalZu();
      toast(t.erledigt ? `Erledigt: ${t.titel}` : `Wieder offen: ${t.titel}`);
      H.render(); await speichern(`Aufgabe ${t.nr}: ${t.erledigt ? 'erledigt' : 'wieder offen'} – ${t.titel}`);
      // Kundenwunsch (12.12., Wunsch Mathias): abhaken = Wunsch beim Kunden «erledigt», wieder offen = «eingegangen»
      if (t.kunde && t.kunde.wunsch && window.BETA.kunde) window.BETA.kunde.wunschStatus(t.kunde.schluessel, t.kunde.wunsch, t.erledigt ? 'erledigt' : 'offen').catch(e => toast('Kundenwunsch nicht nachgeführt: ' + e.message));
    },
    async 'af-weg'(el){
      const t = AUFG.aufgaben[el.dataset.id]; if (!t || !confirm(`Aufgabe «${t.titel}» löschen?`)) return;
      t.weg = true; t.zeit = jetztIso(); modalZu(); toast('Aufgabe gelöscht.'); await speichern(`Aufgabe ${t.nr}: gelöscht – ${t.titel}`);
    },
  },
  formulare:{aufgabe:absenden},
  eingaben:[ev => { const t = ev.target; if (t.dataset && t.dataset.af === 'q') { F.q = t.value; filtern(); }
    if (t.dataset && 'afFaellig' in t.dataset) { const h = document.querySelector('[data-af-priohinweis]'), p = prioAus(t.value); if (h) h.textContent = `Priorität: ${p} – ${PRIO[p]} (automatisch)`; } }],
  aenderungen:[ev => { const t = ev.target; if (!t.dataset) return;
    if (t.dataset.af && t.dataset.af !== 'q') { F[t.dataset.af] = t.value; H.render(); }
    if (t.dataset.afNr !== undefined) { const p = $('[data-af-pos]', t.form); if (p) p.innerHTML = posOptionen(t.value, '');
      const z = $('[data-af-zust]', t.form), n = H.plName(t.value);       // Zuständig folgt der Projektleitung, solange nicht von Hand gewählt
      if (z && z.dataset.auto && n) { if (![...z.options].some(o => o.value === n)) z.add(new Option(n, n)); z.value = n; } }
    if (t.dataset.afZust !== undefined) delete t.dataset.auto; }],
});
})();
