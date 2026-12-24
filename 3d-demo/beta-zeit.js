/* Zeiterfassung – Modul der Beta-Oberfläche (Wunsch Mathias 13.12.2026: «mache 1 und 2» = Zeiterfassung + Nachkalkulation, Adressen).
   Entscheide: Stempeln (Start/Stopp) UND Tagesrapport (Vorschlag aus den Blöcken der Planung, korrigierbar); Personen = Mitarbeiterliste der Planung
   (auch ohne eigenes Login, z. B. am Werkstatt-PC); Recht «Zeit»: Ansehen = erfassen und Einträge der letzten 7 Tage ändern, Bearbeiten = alles + Übersicht.
   Nachkalkulation (Ist-Stunden × Ansatz + Ist-Material gegen Kalkulation) steht in beta-kalkulation.js und liest die Stunden über H.daten('zeitIst').
   Speichern: localStorage beta-zeit, Branch kontrolle zeit/zeit.json {v, eintraege:{id:{id, ma, tag, nr, art avor|prod|mont|intern, std, text,
   quelle stempel|rapport|planung, block, von, erstellt, zeit, weg}}, laeuft:{ma:{ma, nr, art, text, start, zeit, weg}}}; Zusammenführen je Eintrag nach «zeit». */
(function(){
'use strict';
const B = window.BETA, H = B.h, {$, $$, esc, ls, toast, modal, modalZu, kurz, jetztIso, neueId} = H;
const W = () => H.W();
const PFAD = 'zeit/zeit.json';
const ARTEN = {avor:'AVOR', prod:'Produktion', mont:'Montage', intern:'Intern / ohne Auftrag'};
let Z = ls.json('beta-zeit', {v:1, eintraege:{}, laeuft:{}});
const F = {ma:ls.get('zeit-ma') || '', tag:'', woche:'', ansicht:'erfassen'};

// ---------- Hilfen ----------
const p2 = n => String(n).padStart(2, '0');
const dstr = d => `${d.getFullYear()}-${p2(d.getMonth() + 1)}-${p2(d.getDate())}`;
const ddate = s => { const [j, m, t] = s.split('-').map(Number); return new Date(j, m - 1, t); };
const heute = () => dstr(new Date());
const plusTage = (s, n) => { const d = ddate(s); d.setDate(d.getDate() + n); return dstr(d); };
const montag = s => { const d = ddate(s), w = (d.getDay() + 6) % 7; d.setDate(d.getDate() - w); return dstr(d); };
const TAGE = ['So', 'Mo', 'Di', 'Mi', 'Do', 'Fr', 'Sa'];
const tagText = s => `${TAGE[ddate(s).getDay()]} ${s.slice(8)}.${s.slice(5, 7)}.${s.slice(0, 4)}`;
const zahl = v => { const n = parseFloat(String(v == null ? '' : v).replace(',', '.')); return isFinite(n) ? n : 0; };
const std = h => (Math.round(h * 100) / 100).toLocaleString('de-CH', {maximumFractionDigits:2});
const hm = ms => { const m = Math.max(0, Math.round(ms / 6e4)); return `${Math.floor(m / 60)}:${p2(m % 60)} h`; };
// Stunden als h:mm (14.12., Mathias: Zeit auf die Minute), Eingabe «1:15», «1.25», «1,25» oder «75'» (Minuten)
const hmm = h => { const m = Math.round(zahl(h) * 60); return `${m < 0 ? '-' : ''}${Math.floor(Math.abs(m) / 60)}:${p2(Math.abs(m) % 60)}`; };
function stdAus(v){ const t = String(v == null ? '' : v).trim(); if (!t) return '';
  let x = /^(\d+)\s*'$/.exec(t); if (x) return Math.round(+x[1] / 60 * 1e4) / 1e4;
  x = /^(\d*):(\d{0,2})$/.exec(t); if (x) return Math.round(((+x[1] || 0) + (+x[2] || 0) / 60) * 1e4) / 1e4;
  return Math.round(zahl(t) * 1e4) / 1e4; }
const uhr = iso => { const d = new Date(iso); return `${p2(d.getHours())}:${p2(d.getMinutes())}`; };
const recht = () => H.recht('zeit');
const darfAlles = () => recht() >= 2;
const darfTag = tag => darfAlles() || (recht() >= 1 && tag >= plusTage(heute(), -7) && tag <= heute());
const ichName = () => { const i = H.ich(); return (i && !i.not && i.name) || ls.get('beta-name') || ''; };
const pl = () => H.daten && H.daten('planung');
const mitarbeiter = () => (pl() ? pl().mitarbeiter() : []);
const maName = id => { const m = mitarbeiter().find(x => x.id === id); return m ? m.name : '(entfernt)'; };
const eintraege = () => Object.values(Z.eintraege || {}).filter(e => e && !e.weg);
const amTag = (ma, tag) => eintraege().filter(e => e.ma === ma && e.tag === tag).sort((x, y) => String(x.erstellt).localeCompare(String(y.erstellt)));
const summe = l => l.reduce((s, e) => s + zahl(e.std), 0);
const laeuftVon = ma => { const l = (Z.laeuft || {})[ma]; return l && !l.weg ? l : null; };
const auftragText = nr => { if (!nr) return 'Ohne Auftrag'; const a = H.auftraege().find(x => x.nr === nr); return `${nr}${a && a.titel ? ' ' + a.titel : ''}`; };
// Gestempelte Zeit auf die Minute (14.12., Mathias: keine feste Mittagspause, kein Runden auf ¼ h): Ende − Start − Pausen, mindestens 1 Minute
const pausenMs = (l, jetzt) => zahl(l.pausen) + (l.pauseSeit ? Math.max(0, new Date(jetzt || Date.now()) - new Date(l.pauseSeit)) : 0);
const laufMs = (l, jetzt) => Math.max(0, new Date(jetzt || Date.now()) - new Date(l.start) - pausenMs(l, jetzt));
function nettoStd(start, ende, pausen){
  const ms = new Date(ende) - new Date(start) - zahl(pausen); if (!(ms > 0)) return 0;
  return Math.round(Math.max(1, Math.round(ms / 6e4)) / 60 * 1e4) / 1e4;
}

// ---------- Speichern ----------
function mischen(a, b){
  const m = {v:1, eintraege:{}, laeuft:{}};
  for (const k of ['eintraege', 'laeuft']) for (const q of [a, b]) for (const [id, x] of Object.entries((q && q[k]) || {})) {
    const y = m[k][id]; if (!y || String(x.zeit || '') > String(y.zeit || '')) m[k][id] = JSON.parse(JSON.stringify(x));
  }
  return m;
}
let gerade = null, nochmal = null, spaeter = null;
const lokal = () => ls.set('beta-zeit', JSON.stringify(Z));
async function speichern(nachricht){
  lokal();
  if (!H.repoBereit()) { toast('Nur auf diesem Gerät gespeichert – Gerät unter Verwaltung → Gerät freischalten.'); return; }
  if (gerade) { nochmal = nachricht; return; }
  gerade = (async () => { try { const r = await H.kontrolleSchreiben(PFAD, Z, mischen, nachricht); Z = mischen(r, Z); lokal(); } catch(e){ toast('Speichern im Repo fehlgeschlagen: ' + e.message); } })();
  await gerade; gerade = null;
  if (nochmal) { const n = nochmal; nochmal = null; await speichern(n); }
}
function spaeterSpeichern(n){ lokal(); clearTimeout(spaeter); spaeter = setTimeout(() => speichern(n || 'Zeit: Rapport geändert'), 1500); }
async function laden(){ const f = await W().holeKontrolle(PFAD); if (f.d) { Z = mischen(f.d, Z); lokal(); } }

// ---------- Erfassen ----------
function auftragOptionen(wahl, vorschlag){
  const akt = H.auftraege().filter(a => !a.archiv || a.nr === wahl).sort((p, q) => String(q.nr).localeCompare(String(p.nr), 'de', {numeric:true}));
  const vor = [...new Set(vorschlag || [])].filter(Boolean);
  const opt = a => `<option value="${esc(a.nr)}" ${a.nr === wahl ? 'selected' : ''}>${esc(a.nr)}${a.titel ? ' ' + esc(a.titel) : ''}</option>`;
  return `<option value="" ${!wahl ? 'selected' : ''}>Ohne Auftrag (intern)</option>
    ${vor.length ? `<optgroup label="Heute eingeplant">${vor.map(nr => akt.find(a => a.nr === nr)).filter(Boolean).map(opt).join('')}</optgroup>` : ''}
    <optgroup label="Alle Aufträge">${akt.filter(a => !vor.includes(a.nr)).map(opt).join('')}</optgroup>`;
}
const artOptionen = w => Object.entries(ARTEN).map(([k, t]) => `<option value="${k}" ${k === w ? 'selected' : ''}>${t}</option>`).join('');
function stempelKarte(ma, tag){
  const l = laeuftVon(ma), heuteTag = tag === heute(), bl = pl() ? pl().bloeckeAm(ma, tag) : [];
  if (l) return `<div class="karte zt-lauf${l.pauseSeit ? ' pause' : ''}"><div class="zwischen"><div><div class="ueber">${l.pauseSeit ? `Pause seit ${esc(uhr(l.pauseSeit))}` : 'Läuft'} · Start ${esc(uhr(l.start))}${dstr(new Date(l.start)) !== heute() ? ' (' + esc(tagText(dstr(new Date(l.start)))) + ')' : ''}${zahl(l.pausen) || l.pauseSeit ? ` · Pausen <span data-zt-pausen>${esc(hm(pausenMs(l)))}</span>` : ''}</div>
      <h3 style="margin:4px 0">${esc(auftragText(l.nr))}</h3><div class="klein matt">${esc(ARTEN[l.art] || l.art)}${l.text ? ' · ' + esc(l.text) : ''}</div></div>
      <div class="zt-uhr" data-zt-lauf="${esc(l.ma)}">${hm(laufMs(l))}</div></div>
    <div class="zeile" style="margin-top:12px;flex-wrap:wrap">${l.pauseSeit ? '<button class="knopf" type="button" data-a="zt-weiter">▶ Weiter</button>' : '<button class="knopf leer" type="button" data-a="zt-pause">❚❚ Pause</button>'}
      <button class="knopf" type="button" data-a="zt-stopp">■ Stopp</button><button class="knopf leer" type="button" data-a="zt-wechsel">Wechseln …</button></div></div>`;
  if (!heuteTag) return '';
  const art = bl.length ? bl[0].art : (pl() ? pl().artFuer(ma) : 'prod');
  return `<form class="karte" data-form="zt-start"><h3 style="margin-top:0">Stempeln</h3>
    <div class="raster r3"><label class="feld"><span>Auftrag</span><select name="nr">${auftragOptionen(bl.length ? bl[0].nr : '', bl.map(b => b.nr))}</select></label>
      <label class="feld"><span>Arbeit</span><select name="art">${artOptionen(art)}</select></label>
      <label class="feld"><span>Was (optional)</span><input name="text" placeholder="z. B. Zuschnitt"></label></div>
    <button class="knopf" type="submit">▶ Start</button></form>`;
}
function rapportKarte(ma, tag){
  const l = amTag(ma, tag), soll = pl() ? pl().pensum(ma, tag) : 0, edit = darfTag(tag);
  const bl = (pl() ? pl().bloeckeAm(ma, tag) : []).filter(b => !l.some(e => e.block === b.id));
  const zeile = e => `<tr data-zt-zeile="${esc(e.id)}"><td><select class="eingabe" data-zt-e="${esc(e.id)}" data-f="nr" ${edit ? '' : 'disabled'} aria-label="Auftrag">${auftragOptionen(e.nr, [])}</select></td>
    <td><select class="eingabe" data-zt-e="${esc(e.id)}" data-f="art" ${edit ? '' : 'disabled'} aria-label="Arbeit">${artOptionen(e.art)}</select></td>
    <td class="re"><input class="eingabe" data-zt-e="${esc(e.id)}" data-f="std" value="${esc(e.std === '' || e.std == null ? '' : hmm(e.std))}" placeholder="h:mm" title="z. B. 1:15 oder 1.25" style="width:64px" ${edit ? '' : 'disabled'} aria-label="Stunden"></td>
    <td><input class="eingabe" data-zt-e="${esc(e.id)}" data-f="text" value="${esc(e.text || '')}" ${edit ? '' : 'disabled'} aria-label="Text" style="width:100%"></td>
    <td class="sehrklein matt" title="${esc(e.von ? 'erfasst von ' + e.von : '')}">${e.quelle === 'stempel' ? '⏱' : e.quelle === 'planung' ? '📅' : '✎'}</td>
    <td>${edit ? `<button type="button" class="textknopf" data-a="zt-weg" data-id="${esc(e.id)}" aria-label="Eintrag löschen">✕</button>` : ''}</td></tr>`;
  return `<div class="karte"><div class="zwischen"><h3 style="margin:0">Tagesrapport ${esc(tagText(tag))}</h3>
      <div class="klein"><b data-zt-summe>${hmm(summe(l))} h</b>${soll ? ` <span class="matt">von ${hmm(soll)} h Pensum</span>` : ''}</div></div>
    ${l.length ? `<div class="tw" style="margin-top:10px"><table class="tabelle zt-tab"><thead><tr><th>Auftrag</th><th>Arbeit</th><th class="re">Std.</th><th>Text</th><th></th><th></th></tr></thead><tbody>${l.map(zeile).join('')}</tbody></table></div>`
      : '<p class="klein matt" style="margin:10px 0 0">Noch nichts erfasst.</p>'}
    ${bl.length && edit ? `<div class="zt-vorschlag"><div class="zwischen"><b class="klein">Vorschlag aus der Planung</b><button class="knopf klein leer" type="button" data-a="zt-alle">Alle übernehmen</button></div>
      ${bl.map(b => `<div class="zt-vz"><span>${esc(b.von)}–${esc(b.bis)} · ${esc(auftragText(b.nr))} · ${esc(ARTEN[b.art] || b.art)}${b.text ? ' · ' + esc(b.text) : ''}</span>
        <span><b>${hmm(b.h)} h</b> <button class="textknopf" type="button" data-a="zt-uebernehmen" data-block="${esc(b.id)}">Übernehmen</button></span></div>`).join('')}</div>` : ''}
    ${edit ? '<button class="knopf klein leer" type="button" data-a="zt-zeile" style="margin-top:10px">+ Zeile</button>' : `<p class="sehrklein matt" style="margin-top:8px">Nur ansehen – ältere Tage ändert die Projektleitung.</p>`}</div>`;
}
function wocheKarte(ma, tag){
  const mo = montag(tag), tage = [0, 1, 2, 3, 4, 5, 6].map(i => plusTage(mo, i));
  return `<div class="karte"><h3 style="margin-top:0">Woche</h3><div class="zt-woche">${tage.map(t => { const h = summe(amTag(ma, t)), s = pl() ? pl().pensum(ma, t) : 0; if (!h && !s && t !== tag && [0, 6].includes(ddate(t).getDay())) return '';
    return `<button type="button" class="zt-tagk ${t === tag ? 'an' : ''} ${s && h < s - .01 && t < heute() ? 'zu-wenig' : ''}" data-a="zt-tag" data-tag="${t}"><span class="sehrklein">${esc(tagText(t).slice(0, 9))}</span><b>${hmm(h)} h</b><span class="sehrklein matt">${s ? 'von ' + hmm(s) : ''}</span></button>`; }).join('')}</div>
    <p class="klein" style="margin:8px 0 0">Woche: <b>${hmm(tage.reduce((x, t) => x + summe(amTag(ma, t)), 0))} h</b></p></div>`;
}
function seiteErfassen(){
  const mas = mitarbeiter();
  if (!F.tag) F.tag = heute();
  if (!mas.some(m => m.id === F.ma)) F.ma = mas.length ? mas[0].id : '';
  $('#b-app').innerHTML = `<div class="bw zt">${H.planungReiter('zeit')}${kopf()}
  ${!mas.length ? '<div class="leerhinweis">Noch keine Mitarbeiter. Die Liste kommt aus der Planung (Planung → Mitarbeiter).</div>' : `
  <div class="zwischen" style="gap:10px;flex-wrap:wrap;margin-bottom:14px">
    <label class="feld" style="margin:0;min-width:220px"><span>Person</span><select class="eingabe" data-zt="ma">${mas.map(m => `<option value="${esc(m.id)}" ${m.id === F.ma ? 'selected' : ''}>${esc(m.name)}${laeuftVon(m.id) ? ' ⏱' : ''}</option>`).join('')}</select></label>
    <div class="zeile"><button class="knopf klein leer" type="button" data-a="zt-tag" data-tag="${plusTage(F.tag, -1)}" aria-label="Tag zurück">‹</button>
      <button class="knopf klein ${F.tag === heute() ? '' : 'leer'}" type="button" data-a="zt-tag" data-tag="${heute()}">Heute</button>
      <button class="knopf klein leer" type="button" data-a="zt-tag" data-tag="${plusTage(F.tag, 1)}" aria-label="Tag vor" ${F.tag >= heute() ? 'disabled' : ''}>›</button>
      <b style="margin-left:6px">${esc(tagText(F.tag))}</b></div></div>
  ${stempelKarte(F.ma, F.tag)}${rapportKarte(F.ma, F.tag)}${wocheKarte(F.ma, F.tag)}`}
  <p class="sehrklein matt">⏱ gestempelt (auf die Minute, Pausen abgezogen) · 📅 aus der Planung übernommen · ✎ von Hand. Stunden als h:mm, z. B. 1:15.</p></div>`;
  uhrLaufen();
}
function kopf(){
  return H.seitenkopf('Zeiterfassung', 'Zeit', darfAlles() ? `<div class="filter"><button type="button" class="${F.ansicht === 'erfassen' ? 'an' : ''}" data-a="zt-ansicht" data-wert="erfassen">Erfassen</button><button type="button" class="${F.ansicht === 'uebersicht' ? 'an' : ''}" data-a="zt-ansicht" data-wert="uebersicht">Übersicht</button></div>` : '') + H.keinRepoHinweis();
}
let uhrT = null;
function uhrLaufen(){ clearInterval(uhrT); uhrT = setInterval(() => { const u = $$('[data-zt-lauf]'); if (!u.length) { clearInterval(uhrT); return; }
  u.forEach(x => { const l = laeuftVon(x.dataset.ztLauf); if (l) x.textContent = hm(laufMs(l)); }); const p = $('[data-zt-pausen]'), l = laeuftVon(F.ma); if (p && l) p.textContent = hm(pausenMs(l)); }, 15000); }

// ---------- Übersicht (Bearbeiten) ----------
function seiteUebersicht(){
  if (!F.woche) F.woche = montag(heute());
  const mas = mitarbeiter(), alle7 = [0, 1, 2, 3, 4, 5, 6].map(i => plusTage(F.woche, i));
  const tage = alle7.filter(t => ![0, 6].includes(ddate(t).getDay()) || eintraege().some(e => e.tag === t));   // Sa/So nur mit Einträgen
  const proAuftrag = {}; for (const e of eintraege().filter(e => e.tag >= F.woche && e.tag <= alle7[6])) { const k = e.nr || ''; (proAuftrag[k] = proAuftrag[k] || {avor:0, prod:0, mont:0, intern:0})[e.art in ARTEN ? e.art : 'prod'] += zahl(e.std); }
  $('#b-app').innerHTML = `<div class="bw zt">${H.planungReiter('zeit')}${kopf()}
  <div class="zeile" style="margin-bottom:14px"><button class="knopf klein leer" type="button" data-a="zt-woche" data-n="-7">‹</button><button class="knopf klein leer" type="button" data-a="zt-woche" data-n="0">Diese Woche</button><button class="knopf klein leer" type="button" data-a="zt-woche" data-n="7">›</button>
    <b style="margin-left:6px">Woche ab ${esc(tagText(F.woche))}</b></div>
  <div class="karte"><h3 style="margin-top:0">Stunden je Person</h3><div class="tw"><table class="tabelle"><thead><tr><th>Person</th>${tage.map(t => `<th class="re">${esc(tagText(t).slice(0, 9))}</th>`).join('')}<th class="re">Woche</th><th class="re">Pensum</th></tr></thead><tbody>
    ${mas.map(m => { const h = tage.map(t => summe(amTag(m.id, t))), s = tage.reduce((x, t) => x + (pl() ? pl().pensum(m.id, t) : 0), 0), tot = h.reduce((a, b) => a + b, 0);
      return `<tr class="klickbar" data-a="zt-person" data-ma="${esc(m.id)}"><td>${esc(m.name)}${laeuftVon(m.id) ? ' <span title="läuft">⏱</span>' : ''}</td>${h.map(x => `<td class="re">${x ? hmm(x) : '<span class="matt">–</span>'}</td>`).join('')}
        <td class="re"><b class="${s && tot < s - .01 ? 't-pruefen' : ''}">${hmm(tot)}</b></td><td class="re matt">${hmm(s)}</td></tr>`; }).join('')}</tbody></table></div></div>
  <div class="karte"><h3 style="margin-top:0">Stunden je Auftrag (diese Woche)</h3>${Object.keys(proAuftrag).length ? `<div class="tw"><table class="tabelle"><thead><tr><th>Auftrag</th><th class="re">AVOR</th><th class="re">Produktion</th><th class="re">Montage</th><th class="re">Intern</th><th class="re">Total</th></tr></thead><tbody>
    ${Object.entries(proAuftrag).sort((x, y) => String(y[0]).localeCompare(String(x[0]), 'de', {numeric:true})).map(([nr, v]) => `<tr${nr ? ` class="klickbar" data-href="#/auftrag/${esc(encodeURIComponent(nr))}"` : ''}><td>${esc(auftragText(nr))}</td>${['avor', 'prod', 'mont', 'intern'].map(k => `<td class="re">${v[k] ? hmm(v[k]) : ''}</td>`).join('')}<td class="re"><b>${hmm(v.avor + v.prod + v.mont + v.intern)}</b></td></tr>`).join('')}
    </tbody></table></div>` : '<p class="klein matt">Keine Einträge in dieser Woche.</p>'}</div></div>`;
}

// ---------- Auftragsseite / Daten für die Kalkulation ----------
function istVon(nr){
  const r = {avor:0, prod:0, mont:0, intern:0, total:0, anzahl:0};
  for (const e of eintraege()) if (e.nr === nr) { const k = e.art in r ? e.art : 'prod'; r[k] += zahl(e.std); r.total += zahl(e.std); r.anzahl++; }
  return r;
}
function kachelZeit(d){
  const nr = String(d.nr).split('-')[0]; if (recht() < 1 || String(d.nr).includes('-')) return null;
  const i = istVon(nr), s = (H.daten && H.daten('planungSoll')) ? (H.daten('planungSoll').lesen(nr) || {}) : {};
  const z = k => `${std(i[k])}${zahl(s[k]) ? ' / ' + std(zahl(s[k])) : ''} h`;
  return {titel:'Zeit', reihe:4, modul:'zeit',
    status: i.anzahl ? `AVOR ${z('avor')}<br>Produktion ${z('prod')}<br>Montage ${z('mont')}<br><span class="sehrklein matt">Ist${Object.keys(s).length ? ' / kalkuliert' : ''}</span>` : '<span class="matt">Noch keine Stunden erfasst</span>',
    knopf:`<a class="knopf klein leer" href="#/zeit">Zeit erfassen</a>`};
}

// ---------- Aktionen ----------
function neuerEintrag(ma, tag, x){ const z = jetztIso(), id = neueId(); Z.eintraege[id] = Object.assign({id, ma, tag, nr:'', art:'prod', std:'', text:'', quelle:'rapport', von:ichName(), erstellt:z, zeit:z}, x); return Z.eintraege[id]; }
async function stopp(ma, still){
  const l = laeuftVon(ma); if (!l) return null;
  const ende = jetztIso(), p = pausenMs(l, ende), h = nettoStd(l.start, ende, p), tag = dstr(new Date(l.start));
  neuerEintrag(ma, tag, {nr:l.nr, art:l.art, std:h, text:l.text || '', quelle:'stempel', start:l.start, ende, pause:Math.round(p / 6e4)});
  Z.laeuft[ma] = {ma, weg:true, zeit:ende};
  if (!still) toast(`Gestoppt: ${hmm(h)} h auf ${auftragText(l.nr)}${p >= 6e4 ? ` (Pause ${hm(p)} abgezogen)` : ''}.`);
  return h;
}
B.erweitern({
  seiten:{zeit:(args) => { if (args[0] === 'uebersicht' && darfAlles()) { F.ansicht = 'uebersicht'; } return F.ansicht === 'uebersicht' && darfAlles() ? seiteUebersicht() : seiteErfassen(); }},
  nav:[['zeit', 'Zeit', 'planung', () => Object.values(Z.laeuft || {}).filter(l => l && !l.weg).length]],
  laden:[laden],
  kacheln:[kachelZeit],
  daten:{zeitIst:istVon},
  aktionen:{
    'zt-ansicht'(el){ F.ansicht = el.dataset.wert; H.render(); },
    'zt-tag'(el){ F.tag = el.dataset.tag > heute() ? heute() : el.dataset.tag; H.render(); },
    'zt-woche'(el){ const n = +el.dataset.n; F.woche = n ? plusTage(F.woche || montag(heute()), n) : montag(heute()); H.render(); },
    'zt-person'(el){ F.ma = el.dataset.ma; ls.set('zeit-ma', F.ma); F.ansicht = 'erfassen'; H.render(); },
    async 'zt-pause'(){ const l = laeuftVon(F.ma); if (!l || recht() < 1 || l.pauseSeit) return; l.pauseSeit = jetztIso(); l.zeit = jetztIso(); toast('Pause – die Zeit steht.'); H.render(); await speichern(`Zeit: Pause ${maName(F.ma)}`); },
    async 'zt-weiter'(){ const l = laeuftVon(F.ma); if (!l || recht() < 1 || !l.pauseSeit) return; l.pausen = zahl(l.pausen) + Math.max(0, Date.now() - new Date(l.pauseSeit)); l.pauseSeit = null; l.zeit = jetztIso(); toast('Weiter.'); H.render(); await speichern(`Zeit: weiter ${maName(F.ma)}`); },
    async 'zt-stopp'(){ if (recht() < 1) return; await stopp(F.ma); H.render(); await speichern(`Zeit: Stopp ${maName(F.ma)}`); },
    async 'zt-wechsel'(){ if (recht() < 1) return; await stopp(F.ma); F.tag = heute(); H.render(); await speichern(`Zeit: Stopp ${maName(F.ma)}`); const s = $('form[data-form=zt-start] select[name=nr]'); if (s) s.focus(); },
    'zt-zeile'(){ if (!darfTag(F.tag)) return; const ma = F.ma, art = pl() ? pl().artFuer(ma) : 'prod'; neuerEintrag(ma, F.tag, {art}); spaeterSpeichern(); H.render();
      const r = $$('[data-zt-zeile]'); const f = r.length && $('[data-f=std]', r[r.length - 1]); if (f) f.focus(); },
    'zt-uebernehmen'(el){ if (!darfTag(F.tag)) return; const b = (pl() ? pl().bloeckeAm(F.ma, F.tag) : []).find(x => x.id === el.dataset.block); if (!b) return;
      neuerEintrag(F.ma, F.tag, {nr:b.nr, art:b.art, std:b.h, text:b.text, quelle:'planung', block:b.id}); spaeterSpeichern(`Zeit: Rapport ${maName(F.ma)}`); H.render(); },
    'zt-alle'(){ if (!darfTag(F.tag)) return; const da = amTag(F.ma, F.tag).map(e => e.block);
      for (const b of (pl() ? pl().bloeckeAm(F.ma, F.tag) : []).filter(x => !da.includes(x.id))) neuerEintrag(F.ma, F.tag, {nr:b.nr, art:b.art, std:b.h, text:b.text, quelle:'planung', block:b.id});
      spaeterSpeichern(`Zeit: Rapport ${maName(F.ma)}`); H.render(); },
    'zt-weg'(el){ const e = Z.eintraege[el.dataset.id]; if (!e || !darfTag(e.tag)) return; e.weg = true; e.zeit = jetztIso(); spaeterSpeichern(`Zeit: Eintrag gelöscht`); H.render(); },
  },
  formulare:{async 'zt-start'(f){
    if (recht() < 1) return;
    const d = Object.fromEntries(new FormData(f).entries()), ma = F.ma; if (!ma) return;
    if (laeuftVon(ma)) await stopp(ma, true);
    Z.laeuft[ma] = {ma, nr:d.nr || '', art:d.nr ? d.art : 'intern', text:String(d.text || '').trim(), start:jetztIso(), pausen:0, pauseSeit:null, von:ichName(), zeit:jetztIso()};
    toast(`Gestartet: ${auftragText(d.nr)}.`); H.render(); await speichern(`Zeit: Start ${maName(ma)}`);
  }},
  eingaben:[ev => { const t = ev.target; if (!t.dataset || t.dataset.ztE == null || t.tagName === 'SELECT') return;
    const e = Z.eintraege[t.dataset.ztE]; if (!e || !darfTag(e.tag)) return; e[t.dataset.f] = t.dataset.f === 'std' ? stdAus(t.value) : t.value; e.zeit = jetztIso();
    const s = $('[data-zt-summe]'); if (s) s.textContent = hmm(summe(amTag(e.ma, e.tag))) + ' h';
    spaeterSpeichern(`Zeit: Rapport ${maName(e.ma)}`); }],
  aenderungen:[ev => { const t = ev.target; if (!t.dataset) return;
    if (t.dataset.zt === 'ma') { F.ma = t.value; ls.set('zeit-ma', F.ma); H.render(); return; }
    if (t.dataset.ztE != null && t.tagName === 'SELECT') { const e = Z.eintraege[t.dataset.ztE]; if (!e || !darfTag(e.tag)) return; e[t.dataset.f] = t.value; if (t.dataset.f === 'nr' && !t.value) e.art = 'intern'; e.zeit = jetztIso(); spaeterSpeichern(`Zeit: Rapport ${maName(e.ma)}`); } }],
});
B.zeit = {istVon, nettoStd, stdAus, hmm};
})();
