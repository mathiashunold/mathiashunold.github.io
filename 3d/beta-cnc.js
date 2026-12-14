/* CNC-Check (Beta, Wunsch Mathias 29.11.2026) – Hilfe-Tool für die Projektleitung, Modul der Beta-Oberfläche (beta.js lädt es).
   Ablauf: Dateien eines Auftrags wählen (MPR oder PL3, dazu Stückliste STK/TXT, Werkstoffliste PNX) → als Commit auf den Branch
   cnc/<nr>-<zeit> (Baum von «beta» bzw. «main» + cnc_upload/auftrag.json + cnc_upload/teil-NNN.json) → Workflow «CNC-Vorabkontrolle»
   prüft mit cnc/Programm/mpr_check.py und schreibt in den Branch kontrolle: cnc/index.json, cnc/<nr>/befunde.json, cnc/<nr>/bericht.html.
   Die Dateien selbst werden nicht im Repo gespeichert; für «Erneut prüfen» bleiben sie im Gerät (IndexedDB «cncpruefung»).
   Quittieren schreibt eine Zeile in cnc/quittierungen.csv (Branch kontrolle, gleiches Format wie die Quittierliste des Programms). */
(function(){
'use strict';
const B = window.BETA, H = B.h, {$, $$, esc, ls, mz, toast, modal, modalZu, kurz, jetztIso, neueId, PFEIL} = H;
const W = () => H.W();
const API = 'https://api.github.com';
const ERLAUBT = /\.(mpr|pl3|pl|txt|stk|pnx|csv)$/i;
const SCHWERE = {FEHLER:['Fehler', 'fehler', 'vor der Freigabe klären', 'var(--b-fehler)'], PRUEFEN:['Zu prüfen', 'pruefen', 'anschauen und entscheiden', 'var(--b-pruefen)'],
  HINWEIS:['Hinweise', 'hinweis', 'zur Kenntnis', 'var(--b-hinweis)']};
const QUITT_FELDER = ['regel', 'teil_muster', 'befund_muster', 'auftrag', 'grund', 'wer', 'datum', 'gueltig_bis'];
let INDEX = ls.json('cnc-index', {v:1, auftraege:{}});
const BEF = {};                     // nr → befunde.json
const geholt = {};                  // nr → id der zuletzt geholten Befunde (kein erneutes Laden beim Neuzeichnen)
let QUITT = null;                   // {sha, zeilen:[{…}]}
let FILTER = 'offen';
let WAHL = [];                      // gewählte Dateien im Fenster [{name, file}]
const laeuft = () => ls.json('cnc-laeuft', {});
const setLaeuft = l => ls.set('cnc-laeuft', JSON.stringify(l));

// ---------- GitHub (Branch kontrolle) ----------
async function roh(pfad){
  const s = W().S();
  const r = await fetch(`${API}/repos/${s.repo}/contents/${pfad}?ref=${H.DEMO ? 'demo-kontrolle' : 'kontrolle'}&_=${Date.now()}`, {headers:{Authorization:'Bearer ' + s.token, Accept:'application/vnd.github.raw'}});
  if (r.status === 404) return null;
  if (!r.ok) throw new Error('GitHub ' + r.status);
  return r;
}
async function indexHolen(){
  if (!H.repoBereit()) return;
  const r = await roh('cnc/index.json'); if (!r) return;
  INDEX = await r.json(); ls.set('cnc-index', JSON.stringify(INDEX));
}
async function befundeHolen(nr){
  const r = await roh(`cnc/${nr}/befunde.json`);
  BEF[nr] = r ? await r.json() : null;
  return BEF[nr];
}
function csvLesen(text){
  const zeilen = text.replace(/^﻿/, '').split(/\r?\n/).filter(z => z.trim());
  const kopf = (zeilen.shift() || '').split(';').map(x => x.trim());
  return zeilen.map(z => { const t = z.split(';'); const o = {}; kopf.forEach((k, i) => { o[k] = (t[i] || '').trim(); }); return o; })
    .filter(o => o.regel && !o.regel.startsWith('#'));
}
const csvFeld = v => String(v ?? '').replace(/[;\r\n]+/g, ', ').trim();
function csvSchreiben(zeilen){ return '﻿' + [QUITT_FELDER.join(';'), ...zeilen.map(q => QUITT_FELDER.map(k => csvFeld(q[k])).join(';'))].join('\n') + '\n'; }
async function quittHolen(){
  const s = W().S();
  const r = await fetch(`${API}/repos/${s.repo}/contents/cnc/quittierungen.csv?ref=${H.DEMO ? 'demo-kontrolle' : 'kontrolle'}&_=${Date.now()}`, {headers:{Authorization:'Bearer ' + s.token, Accept:'application/vnd.github+json'}});
  if (r.status === 404) return QUITT = {sha:null, zeilen:[]};
  if (!r.ok) throw new Error('GitHub ' + r.status);
  const j = await r.json();
  return QUITT = {sha:j.sha, zeilen:csvLesen(W().utf8b64(j.content))};
}
// Änderung an der Quittierliste: neu lesen, ändern, schreiben (bei Konflikt nochmals)
async function quittAendern(fn, nachricht){
  for (let v = 0; v < 4; v++) {
    try {
      await quittHolen(); fn(QUITT.zeilen);
      const s = W().S();
      const r = await W().gh('PUT', `/repos/${s.repo}/contents/cnc/quittierungen.csv`, {message:nachricht, content:W().b64utf8(csvSchreiben(QUITT.zeilen)), branch:H.DEMO ? 'demo-kontrolle' : 'kontrolle', ...(QUITT.sha ? {sha:QUITT.sha} : {})});
      QUITT.sha = r.content.sha; return;
    } catch(e){ if (v === 3) throw e; await W().sleep(1200 * (v + 1)); }
  }
}
// gleiche Regeln wie quittierung_fuer() in mpr_check.py
function quittFuer(r, auftrag){
  if (!QUITT) return null;
  const heute = new Date().toISOString().slice(0, 10);
  for (const q of QUITT.zeilen) {
    if (q.regel !== '*' && q.regel !== r.regel) continue;
    if (q.auftrag && q.auftrag !== auftrag) continue;
    let passt = true;
    for (const [feld, wert] of [['teil_muster', r.teil], ['befund_muster', r.befund]]) {
      if (!q[feld]) continue;
      let m; try { m = new RegExp(q[feld]).test(wert); } catch(e){ m = String(wert).includes(q[feld]); }
      if (!m) { passt = false; break; }
    }
    if (!passt || (q.gueltig_bis && q.gueltig_bis < heute)) continue;
    return q;
  }
  return null;
}
const reEsc = s => String(s).replace(/[.*+?^${}()|[\]\\]/g, '\\$&');

// ---------- Dateien im Gerät (für «Erneut prüfen») ----------
function idb(){ return new Promise((ok, nein) => { const q = indexedDB.open('cncpruefung', 1); q.onupgradeneeded = () => q.result.createObjectStore('dateien'); q.onsuccess = () => ok(q.result); q.onerror = () => nein(q.error); }); }
async function idbPut(k, v){ const db = await idb(); return new Promise((ok, nein) => { const tx = db.transaction('dateien', 'readwrite'); tx.objectStore('dateien').put(v, k); tx.oncomplete = () => ok(); tx.onerror = () => nein(tx.error); }); }
async function idbGet(k){ const db = await idb(); return new Promise((ok, nein) => { const q = db.transaction('dateien').objectStore('dateien').get(k); q.onsuccess = () => ok(q.result); q.onerror = () => nein(q.error); }); }
const alsB64 = f => new Promise((ok, nein) => { const r = new FileReader(); r.onload = () => ok(String(r.result).split(',')[1] || ''); r.onerror = () => nein(r.error); r.readAsDataURL(f); });

// ---------- Hochladen und Prüfung starten ----------
async function pruefen(nr, titel, dateien){
  const s = W().S(), repo = '/repos/' + s.repo, basis = H.BETA_SEITE ? 'beta' : 'main';
  const ref = await W().gh('GET', `${repo}/git/ref/heads/${basis}`), c = await W().gh('GET', `${repo}/git/commits/${ref.object.sha}`);
  const teile = []; let akt = {}, gr = 0;
  for (const d of dateien) { if (gr && gr + d.b64.length > 12e6) { teile.push(akt); akt = {}; gr = 0; } akt[d.name] = d.b64; gr += d.b64.length; }
  if (gr) teile.push(akt);
  const id = neueId(), zeit = jetztIso(), tree = [];
  for (let i = 0; i < teile.length; i++) {
    const b = await W().gh('POST', `${repo}/git/blobs`, {content:JSON.stringify({dateien:teile[i]}), encoding:'utf-8'});
    tree.push({path:`cnc_upload/teil-${String(i + 1).padStart(3, '0')}.json`, mode:'100644', type:'blob', sha:b.sha});
  }
  const mb = await W().gh('POST', `${repo}/git/blobs`, {content:JSON.stringify({nr, id, titel, von:ls.get('beta-name') || '', zeit}), encoding:'utf-8'});
  tree.push({path:'cnc_upload/auftrag.json', mode:'100644', type:'blob', sha:mb.sha});
  const t = await W().gh('POST', `${repo}/git/trees`, {base_tree:c.tree.sha, tree});
  const k = await W().gh('POST', `${repo}/git/commits`, {message:`CNC-Vorabkontrolle ${nr}`, tree:t.sha, parents:[ref.object.sha]});
  const zweig = `${H.DEMO ? 'demo-' : ''}cnc/${nr}-${zeit.replace(/[-:]/g, '').replace('T', '-').slice(0, 15)}`;
  await W().gh('POST', `${repo}/git/refs`, {ref:'refs/heads/' + zweig, sha:k.sha});
  const l = laeuft(); l[nr] = {id, zeit, zweig}; setLaeuft(l);
  try { await idbPut(nr, {zeit, titel, dateien}); } catch(e){}
  warten(nr);
}
const wartet = {};
async function warten(nr){
  if (wartet[nr]) return; wartet[nr] = true;
  const start = Date.now();
  try {
    while (Date.now() - start < 8 * 60e3) {
      await W().sleep(8000);
      const l = laeuft()[nr]; if (!l) break;
      try {
        await indexHolen();
        const e = (INDEX.auftraege || {})[nr];
        if (e && e.id === l.id) { const x = laeuft(); delete x[nr]; setLaeuft(x); delete BEF[nr]; toast(`CNC-Check ${nr} fertig.`); H.render(); return; }
        const runs = await W().gh('GET', `/repos/${W().S().repo}/actions/runs?branch=${encodeURIComponent(l.zweig)}&per_page=1`);
        const run = runs && runs.workflow_runs && runs.workflow_runs[0];
        if (run && run.status === 'completed' && run.conclusion !== 'success') {
          const x = laeuft(); x[nr] = Object.assign({}, l, {fehler:run.html_url}); setLaeuft(x); H.render(); return;
        }
      } catch(e){}
    }
  } finally { wartet[nr] = false; }
  H.render();
}

// ---------- Seiten ----------
function zahlen(a){ a = a || {}; return {F:a.FEHLER || 0, P:a.PRUEFEN || 0, Hw:a.HINWEIS || 0}; }
// offene Befunde: sind die Befunde geladen, zählen Quittierungen seit der Prüfung gleich mit (wie auf der Detailseite)
function offeneAnzahl(e, nr){
  const d = BEF[nr];
  if (!e || !d || d.id !== e.id || !QUITT) return e && e.anzahl;
  const a = {FEHLER:0, PRUEFEN:0, HINWEIS:0}; (d.befunde || []).forEach(r => { if (!quittFuer(r, d.auftrag || nr)) a[r.schwere] = (a[r.schwere] || 0) + 1; });
  return a;
}
function ergebnisChips(e, nr){
  if (!e) return '<span class="matt klein">–</span>';
  if (e.status === 'fehler') return '<span class="bchip fehler">Prüfung abgebrochen</span>';
  if (e.status === 'nichts') return '<span class="bchip pruefen">nichts zum Prüfen</span>';
  const z = zahlen(offeneAnzahl(e, nr));
  if (!z.F && !z.P && !z.Hw) return '<span class="bchip gut">keine offenen Befunde</span>';
  return [z.F ? `<span class="bchip fehler">${mz(z.F, 'Fehler', 'Fehler')}</span>` : '', z.P ? `<span class="bchip pruefen">${z.P} zu prüfen</span>` : '',
    z.Hw ? `<span class="bchip hinweis">${mz(z.Hw, 'Hinweis', 'Hinweise')}</span>` : ''].join('');
}
function laufHinweis(nr){
  const l = laeuft()[nr]; if (!l) return '';
  if (l.fehler) return `<div class="hilfebox warn">Die Prüfung ist auf GitHub fehlgeschlagen. <a href="${esc(l.fehler)}" target="_blank" rel="noopener">Details</a> · <button class="textknopf" type="button" data-a="cnc-lauf-weg" data-nr="${esc(nr)}">Meldung ausblenden</button></div>`;
  warten(nr);
  return `<div class="hilfebox"><span class="cnc-dreh" aria-hidden="true"></span> Prüfung läuft (gestartet ${esc(kurz(l.zeit))}) – das Ergebnis erscheint hier nach etwa 1 Minute.</div>`;
}
function seiteListe(){
  const l = laeuft(), auftr = H.auftraege(), titel = nr => (auftr.find(a => a.nr === nr) || {}).titel || ((INDEX.auftraege || {})[nr] || {}).titel || '';
  const nrs = [...new Set([...Object.keys(INDEX.auftraege || {}), ...Object.keys(l)])].sort((a, b) => String((INDEX.auftraege[b] || l[b] || {}).zeit || '').localeCompare(String((INDEX.auftraege[a] || l[a] || {}).zeit || '')));
  $('#b-app').innerHTML = `<div class="bw">
  ${H.seitenkopf('Hilfe-Tool für die Projektleitung', 'CNC-Check', '<button class="knopf" type="button" data-a="cnc-neu">Programme prüfen</button>', '', '<a href="#/cnc-quitt">Quittierungen verwalten</a>')}
  ${H.keinRepoHinweis()}
  <div class="hilfebox">Prüft die CNC-Programme (MPR) eines Auftrags – oder die CAD-Geometrie (PL3) – zusammen mit Stückliste (STK/TXT) und
    Werkstoffliste (PNX) vor der Übergabe an die Maschine: Bohrungen am Rand, Raster, Spiegelpaare, Beschläge, Masse gegen die Liste.
    Das Ergebnis kommt nach etwa einer Minute. Die Dateien selbst werden nicht gespeichert.</div>
  <div class="tw"><table class="tabelle mkarten"><thead><tr><th>Nr.</th><th>Objekt</th><th>Ergebnis</th><th>Geprüft</th><th></th></tr></thead><tbody>
    ${nrs.map(nr => { const e = (INDEX.auftraege || {})[nr]; return `<tr class="klickbar" data-href="#/cnc/${esc(encodeURIComponent(nr))}"><td class="tnr">${esc(nr)}</td>
      <td class="m-haupt">${esc(titel(nr) || '–')}${e ? `<div class="sehrklein matt">${esc(mz(e.dateien, 'Datei', 'Dateien'))}${e.von ? ' · ' + esc(e.von) : ''}</div>` : ''}</td>
      <td><div class="zeile">${l[nr] && !l[nr].fehler ? '<span class="bchip akzent">Prüfung läuft …</span>' : ergebnisChips(e, nr)}</div></td><td class="klein matt">${esc(kurz(e && e.zeit))}</td><td class="re matt">→</td></tr>`; }).join('') ||
      '<tr><td colspan="5" class="matt" style="text-align:center;padding:28px">Noch keine Prüfungen. Oben «Programme prüfen».</td></tr>'}
  </tbody></table></div></div>`;
}
function seiteDetail(nr){
  const a = H.auftrag(nr), e = (INDEX.auftraege || {})[nr], d = BEF[nr];
  if (e && (!d || d.id !== e.id) && H.repoBereit() && geholt[nr] !== e.id) { geholt[nr] = e.id; befundeHolen(nr).then(() => H.render()).catch(() => {}); }
  if (H.repoBereit() && !QUITT) quittHolen().then(() => H.render()).catch(() => {});
  const kopf = H.seitenkopf('CNC-Check · Auftrag ' + esc(nr), esc(a.titel || (d && d.titel) || (e && e.titel) || 'Auftrag ' + nr),
    `${d && d.status === 'ok' ? `<button class="knopf" type="button" data-a="cnc-bericht" data-nr="${esc(nr)}">Visueller Bericht ${PFEIL}</button>` : ''}
     <button class="knopf leer" type="button" data-a="cnc-erneut" data-nr="${esc(nr)}">Erneut prüfen</button><button class="knopf leer" type="button" data-a="cnc-neu" data-nr="${esc(nr)}">Andere Dateien</button>`,
    `<a href="#/cnc">CNC-Check</a> / ${esc(nr)}`,
    d ? `<span>geprüft ${esc(kurz(d.geprueft))}</span>${d.von ? `<span>von ${esc(d.von)}</span>` : ''}<span>${esc(mz((d.dateien || []).length, 'Datei', 'Dateien'))}</span>${d.teile ? `<span>${esc(mz(d.teile, 'Teil', 'Teile'))}</span>` : ''}` : '');
  if (!d) { $('#b-app').innerHTML = `<div class="bw">${kopf}${laufHinweis(nr)}${e ? '<p class="matt">Befunde werden geladen …</p>' : (laeuft()[nr] ? '' : '<p class="matt">Für diesen Auftrag gibt es noch keine Prüfung.</p>')}</div>`; return; }
  const offen = [], neuQuitt = [];
  (d.befunde || []).forEach((r, i) => { const q = quittFuer(r, d.auftrag || nr); (q ? neuQuitt : offen).push(Object.assign({i}, r, q ? {quittung:q, neu:true} : {})); });
  const quittiert = [...(d.quittiert || []), ...neuQuitt];
  const z = {FEHLER:0, PRUEFEN:0, HINWEIS:0}; offen.forEach(r => { z[r.schwere] = (z[r.schwere] || 0) + 1; });
  const liste = FILTER === 'quittiert' ? [] : offen.filter(r => FILTER === 'offen' || r.schwere === FILTER);
  const gruppen = {}; liste.forEach(r => { const k = r.schwere + '|' + r.regel; (gruppen[k] = gruppen[k] || []).push(r); });
  const kachel = (k, zahl, name, text, farbe) => `<button type="button" class="kz ${FILTER === k ? 'an' : ''}" data-a="cnc-filter" data-wert="${k}"><div class="zahl" style="color:${farbe}">${zahl}</div><div class="was">${name}</div><div class="wo">${text}</div></button>`;
  let aktS = '';
  $('#b-app').innerHTML = `<div class="bw">${kopf}${laufHinweis(nr)}
  ${d.status === 'fehler' ? '<div class="hilfebox warn">Die Prüfung ist abgebrochen – meist ist eine Datei beschädigt oder unvollständig. Die Programmausgabe unten zeigt die Stelle.</div>' : ''}
  ${d.status === 'nichts' ? '<div class="hilfebox warn">Es war nichts zum Prüfen dabei: gebraucht werden die CNC-Programme (*.mpr) oder die CAD-Geometrie (*.pl3), dazu am besten die Stückliste (*.stk/*.txt) und die Werkstoffliste (*.pnx).</div>' : ''}
  ${d.status === 'ok' ? `<div class="raster r4" style="margin-bottom:20px">
    ${kachel('FEHLER', z.FEHLER, 'Fehler', 'vor der Freigabe klären', 'var(--b-fehler)')}${kachel('PRUEFEN', z.PRUEFEN, 'Zu prüfen', 'anschauen und entscheiden', 'var(--b-pruefen)')}
    ${kachel('HINWEIS', z.HINWEIS, 'Hinweise', 'zur Kenntnis', 'var(--b-hinweis)')}${kachel('quittiert', quittiert.length, 'Quittiert', 'bewusst abgehakt', 'var(--b-gut)')}</div>
  ${FILTER !== 'offen' ? '<p><button class="textknopf" type="button" data-a="cnc-filter" data-wert="offen">Alle offenen Befunde zeigen</button></p>' : ''}
  ${!offen.length && FILTER !== 'quittiert' ? '<div class="hilfebox gut">Keine offenen Befunde – bereit für die Maschine.</div>' : ''}
  ${Object.entries(gruppen).map(([k, rs]) => { const [s] = k.split('|'); const kopfS = s !== aktS ? (aktS = s, `<h3 class="cnc-schwere" style="color:${SCHWERE[s][3]}">${SCHWERE[s][0]} <span class="klein matt">– ${SCHWERE[s][2]}</span></h3>`) : '';
    return `${kopfS}<div class="karte cnc-gruppe"><div class="zwischen"><b>${esc(rs[0].titel || rs[0].regel)}</b><span class="bchip ${SCHWERE[s][1]}">${rs.length}×</span></div>
      ${rs.map(r => `<div class="cnc-befund"><div><div class="cnc-teil">${esc(r.teil || '–')}</div><div class="klein">${esc(r.befund)}</div></div>
        <button class="knopf klein leer" type="button" data-a="cnc-quitt" data-nr="${esc(nr)}" data-i="${r.i}">Quittieren</button></div>`).join('')}</div>`; }).join('')}
  ${FILTER === 'quittiert' || quittiert.length ? `<details class="karte abschnitt" ${FILTER === 'quittiert' ? 'open' : ''}><summary><b>Quittiert (${quittiert.length})</b></summary>
    ${quittiert.map(r => `<div class="cnc-befund"><div><div class="cnc-teil">${esc(r.titel || r.regel)} · ${esc(r.teil || '–')}</div><div class="klein matt">${esc(r.befund)}</div>
      <div class="klein">✓ ${esc((r.quittung && r.quittung.grund) || 'ohne Grund')}${r.quittung && r.quittung.wer ? ' – ' + esc(r.quittung.wer) : ''}${r.neu ? ' <span class="bchip gut">seit der Prüfung</span>' : ''}</div></div></div>`).join('') || '<p class="matt klein">Keine.</p>'}</details>` : ''}` : ''}
  <details class="karte abschnitt"><summary><b>Geprüfte Dateien und Programmausgabe</b></summary>
    <p class="klein">${(d.dateien || []).map(esc).join(' · ') || '–'}</p><pre class="cnc-aus">${esc(d.ausgabe || '')}</pre></details></div>`;
}
function seiteQuitt(){
  if (H.repoBereit() && !QUITT) quittHolen().then(() => H.render()).catch(e => toast('Quittierungen nicht geladen: ' + e.message));
  const z = (QUITT && QUITT.zeilen) || [];
  $('#b-app').innerHTML = `<div class="bw">${H.seitenkopf('CNC-Check', 'Quittierungen', '', '<a href="#/cnc">CNC-Check</a> / Quittierungen')}
  ${H.keinRepoHinweis()}
  <p class="matt">Bewusst akzeptierte Befunde – sie erscheinen bei den nächsten Prüfungen als «quittiert». Leeres Teil = alle Teile, leerer Auftrag = alle Aufträge.</p>
  <div class="tw"><table class="tabelle mkarten ohne-nr"><thead><tr><th>Regel</th><th>Teil</th><th>Auftrag</th><th>Grund</th><th>Wer / wann</th><th></th></tr></thead><tbody>
    ${z.map((q, i) => `<tr><td class="m-haupt"><b>${esc(q.regel)}</b></td><td class="klein"><span class="m-nur">Teil: </span>${esc(q.teil_muster.replace(/^\^|\$$/g, '').replace(/\\(.)/g, '$1')) || '<span class="matt">alle</span>'}</td>
      <td class="klein"><span class="m-nur">Auftrag: </span>${esc(q.auftrag) || '<span class="matt">alle</span>'}</td><td class="klein">${esc(q.grund)}</td><td class="klein matt">${esc(q.wer)} ${esc(q.datum)}${q.gueltig_bis ? ' · bis ' + esc(q.gueltig_bis) : ''}</td>
      <td class="re"><button class="textknopf" type="button" data-a="cnc-quitt-weg" data-i="${i}" aria-label="Quittierung entfernen">✕</button></td></tr>`).join('') ||
      `<tr><td colspan="6" class="matt" style="text-align:center;padding:28px">${QUITT ? 'Keine Quittierungen.' : 'Wird geladen …'}</td></tr>`}
  </tbody></table></div></div>`;
}
function seiteCnc(args){ if (args[0]) return seiteDetail(args[0]); return seiteListe(); }

// ---------- Fenster «Programme prüfen» ----------
function wahlListe(){
  const n = {mpr:0, pl3:0, stk:0, pnx:0, csv:0};
  WAHL.forEach(w => { const e = w.name.toLowerCase().split('.').pop(); if (e === 'mpr') n.mpr++; else if (e === 'pl3' || e === 'pl') n.pl3++; else if (e === 'txt' || e === 'stk') n.stk++; else if (e === 'pnx') n.pnx++; else n.csv++; });
  const el = $('#cnc-wahl'); if (!el) return;
  el.innerHTML = WAHL.length ? `<div class="zeile">${n.mpr ? `<span class="bchip">${n.mpr} MPR</span>` : ''}${n.pl3 ? `<span class="bchip">${n.pl3} PL3</span>` : ''}${n.stk ? `<span class="bchip">${n.stk} Stückliste</span>` : ''}${n.pnx ? `<span class="bchip">${n.pnx} PNX</span>` : ''}${n.csv ? `<span class="bchip">${n.csv} CSV</span>` : ''}</div>
    ${!n.mpr && !n.pl3 ? '<p class="klein t-fehler">Es fehlen die CNC-Programme (*.mpr) oder die CAD-Geometrie (*.pl3).</p>' : ''}${!n.stk && !n.pnx ? '<p class="klein t-pruefen">Ohne Stückliste/PNX werden weniger Regeln geprüft.</p>' : ''}`
    : '<p class="klein matt">Noch keine Dateien gewählt.</p>';
  const k = $('#cnc-start'); if (k) k.disabled = !(n.mpr || n.pl3);
}
function dateienDazu(liste){
  const neu = [...liste].filter(f => ERLAUBT.test(f.name) && f.size < 40 * 1024 * 1024);
  const namen = new Set(WAHL.map(w => w.name));
  neu.forEach(f => { if (!namen.has(f.name)) { WAHL.push({name:f.name, file:f}); namen.add(f.name); } });
  const weg = liste.length - neu.length; if (weg > 0) toast(`${weg} Datei(en) übersprungen (nur MPR, PL3, STK/TXT, PNX, CSV).`);
  wahlListe();
}
async function ordnerLesen(eintrag, aus){
  if (eintrag.isFile) { aus.push(await new Promise((ok, nein) => eintrag.file(ok, nein))); return; }
  if (!eintrag.isDirectory) return;
  const leser = eintrag.createReader();
  for (;;) { const teil = await new Promise((ok, nein) => leser.readEntries(ok, nein)); if (!teil.length) break; for (const e of teil) await ordnerLesen(e, aus); }
}
function fensterPruefen(nr){
  WAHL = [];
  const liste = H.auftraege().filter(a => !a.archiv);
  modal(`<h3>Programme prüfen</h3><form data-form="cnc-start">
    <label class="feld"><span>Auftrag</span><input name="nr" required list="cnc-nrn" value="${esc(nr || '')}" placeholder="Auftragsnummer" inputmode="numeric"></label>
    <datalist id="cnc-nrn">${liste.map(a => `<option value="${esc(a.nr)}">${esc(a.titel || '')}</option>`).join('')}</datalist>
    <div class="feld"><span>Dateien</span>
      <div class="ablage" id="cnc-ablage">Ordner oder Dateien hierher ziehen</div>
      <div class="zeile" style="margin-top:8px"><label class="knopf klein leer">Ordner wählen<input type="file" webkitdirectory multiple hidden data-cnc-dateien></label>
        <label class="knopf klein leer">Dateien wählen<input type="file" multiple hidden data-cnc-dateien></label>
        <button class="textknopf" type="button" data-a="cnc-wahl-leer">leeren</button></div>
      <div id="cnc-wahl" style="margin-top:10px"></div></div>
    <p class="klein matt">MPR-Programme oder PL3 aus dem CAD+T-Auftragsordner, dazu Stückliste (.stk/.txt) und Werkstoffliste (.pnx).</p>
    <div class="modal-fuss"><button type="button" class="knopf leer" data-a="zu">Abbrechen</button><button class="knopf" type="submit" id="cnc-start" disabled>Prüfung starten</button></div></form>`);
  wahlListe();
  const abl = $('#cnc-ablage');
  ['dragenter', 'dragover'].forEach(e => abl.addEventListener(e, ev => { ev.preventDefault(); abl.classList.add('drueber'); }));
  ['dragleave', 'drop'].forEach(e => abl.addEventListener(e, ev => { ev.preventDefault(); abl.classList.remove('drueber'); }));
  abl.addEventListener('drop', async ev => {
    const eintraege = [...(ev.dataTransfer.items || [])].map(i => i.webkitGetAsEntry && i.webkitGetAsEntry()).filter(Boolean);
    if (eintraege.length) { const aus = []; for (const e of eintraege) await ordnerLesen(e, aus); dateienDazu(aus); }
    else dateienDazu(ev.dataTransfer.files || []);
  });
  abl.addEventListener('click', () => { const i = $$('[data-cnc-dateien]')[1]; if (i) i.click(); });
}
function fensterQuitt(nr, i){
  const d = BEF[nr], r = d && d.befunde && d.befunde[+i]; if (!r) return;
  modal(`<h3>Befund quittieren</h3><p><b>${esc(r.titel || r.regel)}</b><br><span class="klein">${esc(r.teil)} – ${esc(r.befund)}</span></p>
    <form data-form="cnc-quitt" data-nr="${esc(nr)}" data-i="${esc(i)}">
    <label class="feld"><span>Grund</span><input name="grund" required placeholder="z. B. Revisionsdeckel, bewusst so gezeichnet"></label>
    <div class="feld"><span>Gilt für</span><div class="wahl2"><label><input type="radio" name="teil" value="teil" checked> nur dieses Teil</label><label><input type="radio" name="teil" value="alle"> alle Teile</label></div></div>
    <div class="feld"><span>Aufträge</span><div class="wahl2"><label><input type="radio" name="auftrag" value="dieser" checked> nur dieser Auftrag</label><label><input type="radio" name="auftrag" value="alle"> alle Aufträge</label></div></div>
    <div class="raster r2"><label class="feld"><span>Gültig bis (leer = immer)</span><input name="bis" type="date"></label>
      <label class="feld"><span>Dein Name</span><input name="wer" required value="${esc(ls.get('beta-name') || '')}"></label></div>
    <div class="modal-fuss"><button type="button" class="knopf leer" data-a="zu">Abbrechen</button><button class="knopf" type="submit">Quittieren</button></div></form>`);
}

// ---------- Anmeldung bei der Beta-Oberfläche ----------
const cncKarte = a => { const k = (a.keys && a.keys.cnc) || a.nr, e = (INDEX.auftraege || {})[k], l = laeuft()[k];
    return `<div class="karte"><div class="zwischen"><h3 style="margin:0">CNC-Check</h3><button class="knopf klein leer" type="button" data-a="cnc-neu" data-nr="${esc(k)}">Programme prüfen</button></div>
      <p class="klein" style="margin-top:10px">${l && !l.fehler ? '<span class="bchip akzent">Prüfung läuft …</span>' : e ? `<span class="zeile">${ergebnisChips(e, k)}</span><span class="matt"> geprüft ${esc(kurz(e.zeit))}</span>` : '<span class="matt">Noch nicht geprüft – MPR oder PL3 mit Stückliste hochladen.</span>'}</p>
      ${e ? `<div class="kfuss"><a class="knopf klein" href="#/cnc/${esc(encodeURIComponent(k))}">Befunde ansehen</a>${H.zuKnopf ? H.zuKnopf('cnc', k) : ''}</div>` : ''}</div>`; };

B.erweitern({
  seiten:{cnc:seiteCnc, 'cnc-quitt':seiteQuitt},
  inhalt:[d => !!(INDEX.auftraege || {})[(d.keys && d.keys.cnc) || d.nr]],
  hat:{cnc:k => !!(INDEX.auftraege || {})[k]},
  nav:[],   // Ticket #5 (07.12.): kein Menüpunkt mehr, nur noch im Auftrag
  laden:[async () => { await indexHolen(); Object.keys(laeuft()).forEach(nr => { if (!laeuft()[nr].fehler) warten(nr); }); }],
  chips:[a => { const k = (a.keys && a.keys.cnc) || a.nr, e = (INDEX.auftraege || {})[k]; if (!e || e.status !== 'ok') return ''; const z = zahlen(offeneAnzahl(e, k));
    return z.F ? `<span class="bchip fehler" title="CNC-Check">CNC: ${mz(z.F, 'Fehler', 'Fehler')}</span>` : z.P ? `<span class="bchip pruefen" title="CNC-Check">CNC: ${z.P} zu prüfen</span>` : '<span class="bchip gut" title="CNC-Check ohne Fehler">CNC ✓</span>'; }],
  // Kachel statt grosser Karte (11.12., Wunsch Mathias); «Mehr» zeigt die bisherige Karte
  kacheln:[a => { const k = (a.keys && a.keys.cnc) || a.nr, e = (INDEX.auftraege || {})[k], l = laeuft()[k];
    return {titel:'CNC-Check', reihe:9, mehr:() => cncKarte(a),
      status: l && !l.fehler ? '<span class="bchip akzent">Prüfung läuft …</span>' : e ? `<span class="zeile">${ergebnisChips(e, k)}</span><span class="sehrklein matt">geprüft ${esc(kurz(e.zeit))}</span>` : '<span class="matt">Noch nicht geprüft</span>',
      knopf: e ? `<a class="knopf klein" href="#/cnc/${esc(encodeURIComponent(k))}">Befunde</a>` : `<button class="knopf klein leer" type="button" data-a="cnc-neu" data-nr="${esc(k)}">Prüfen</button>`}; }],
  aktionen:{
    'cnc-neu'(el){ if (!H.repoBereit()) { toast('Zuerst das Gerät freischalten (Verwaltung → Gerät).'); return; } fensterPruefen(el.dataset.nr || ''); },
    'cnc-wahl-leer'(){ WAHL = []; wahlListe(); },
    'cnc-filter'(el){ FILTER = FILTER === el.dataset.wert && el.dataset.wert !== 'offen' ? 'offen' : el.dataset.wert; H.render(); },
    'cnc-quitt'(el){ fensterQuitt(el.dataset.nr, el.dataset.i); },
    'cnc-lauf-weg'(el){ const l = laeuft(); delete l[el.dataset.nr]; setLaeuft(l); H.render(); },
    async 'cnc-quitt-weg'(el){
      const q = QUITT && QUITT.zeilen[+el.dataset.i]; if (!q || !confirm(`Quittierung «${q.regel}» entfernen?`)) return;
      const schl = QUITT_FELDER.map(k => q[k]).join('|');
      try { await quittAendern(z => { const i = z.findIndex(x => QUITT_FELDER.map(k => x[k]).join('|') === schl); if (i >= 0) z.splice(i, 1); }, `CNC-Check: Quittierung ${q.regel} entfernt`); toast('Entfernt – gilt ab der nächsten Prüfung.'); }
      catch(e){ toast('Nicht gespeichert: ' + e.message); }
      H.render();
    },
    async 'cnc-erneut'(el){
      const nr = el.dataset.nr; if (!H.repoBereit()) { toast('Zuerst das Gerät freischalten (Verwaltung → Gerät).'); return; }
      const g = await idbGet(nr).catch(() => null);
      if (!g || !g.dateien || !g.dateien.length) { toast('Die Dateien liegen nicht auf diesem Gerät – bitte nochmals wählen.'); fensterPruefen(nr); return; }
      el.disabled = true;
      try { await pruefen(nr, g.titel || H.auftrag(nr).titel || '', g.dateien); toast('Prüfung gestartet.'); }
      catch(e){ toast('Start fehlgeschlagen: ' + e.message); }
      H.render();
    },
    async 'cnc-bericht'(el){
      const w = window.open('', '_blank'); if (w) w.document.write('<p style="font:16px system-ui;padding:20px">Bericht wird geladen …</p>');
      try {
        const r = await roh(`cnc/${el.dataset.nr}/bericht.html`); if (!r) throw new Error('kein Bericht vorhanden');
        const url = URL.createObjectURL(new Blob([await r.arrayBuffer()], {type:'text/html'}));
        if (w) w.location.href = url; else location.href = url;
      } catch(e){ if (w) w.close(); toast('Bericht nicht geladen: ' + e.message); }
    },
  },
  formulare:{
    async 'cnc-start'(f){
      const nr = String(new FormData(f).get('nr') || '').trim().replace(/[^0-9A-Za-z_-]/g, '-').replace(/^-+|-+$/g, '');
      if (!nr) { toast('Bitte eine Auftragsnummer eingeben.'); return; }
      const k = $('#cnc-start'); k.disabled = true; k.textContent = 'Wird hochgeladen …';
      try {
        const dateien = []; for (const w of WAHL) dateien.push({name:w.name, b64:await alsB64(w.file)});
        await pruefen(nr, H.auftrag(nr).titel || '', dateien);
        modalZu(); toast('Hochgeladen – die Prüfung läuft (etwa 1 Minute).'); location.hash = '#/cnc/' + encodeURIComponent(nr);
      } catch(e){ k.disabled = false; k.textContent = 'Prüfung starten'; toast('Hochladen fehlgeschlagen: ' + e.message); }
    },
    async 'cnc-quitt'(f){
      const fd = Object.fromEntries(new FormData(f).entries()), nr = f.dataset.nr, d = BEF[nr], r = d && d.befunde[+f.dataset.i]; if (!r) return;
      ls.set('beta-name', String(fd.wer || '').trim());
      const zeile = {regel:r.regel, teil_muster:fd.teil === 'teil' && r.teil ? '^' + reEsc(r.teil) + '$' : '', befund_muster:'', auftrag:fd.auftrag === 'dieser' ? (d.auftrag || nr) : '',
        grund:String(fd.grund || '').trim(), wer:String(fd.wer || '').trim(), datum:new Date().toISOString().slice(0, 10), gueltig_bis:fd.bis || ''};
      const knopf = $('button[type=submit]', f); knopf.disabled = true;
      try { await quittAendern(z => z.push(zeile), `CNC-Check: ${r.regel} quittiert (${nr})`); modalZu(); toast('Quittiert – gilt auch bei den nächsten Prüfungen.'); }
      catch(e){ knopf.disabled = false; toast('Nicht gespeichert: ' + e.message); }
      H.render();
    },
  },
  aenderungen:[ev => { const t = ev.target; if (t.dataset && t.dataset.cncDateien !== undefined && t.files) { dateienDazu(t.files); t.value = ''; } }],
});
})();
