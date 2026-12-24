/* Suche für alles (24.12., Wunsch Mathias): ein Fenster von jeder Seite aus (Kopf «Suchen», Ctrl+K oder /).
   Findet Aufträge (auch Archiv), Positionen, Teile im 3D (Pos. 2.15 oder Bezeichnung), Aufgaben, Adressen, Kalkulationen, Tickets und Seiten –
   nur, was die Person sehen darf (H.recht, H.sichtbar). Teile kommen aus <schlüssel>/positionen.json (verschlüsselte CSV), erst beim Suchen geladen. */
(() => {
'use strict';
const B = window.BETA; if (!B || !B.erweitern) return;
const H = B.h, {$, $$, esc} = H;
const norm = s => String(s == null ? '' : s).toLowerCase().normalize('NFD').replace(/[\u0300-\u036f]/g, '').replace(/ß/g, 'ss');
const JE_GRUPPE = 6, MAX_3D = 12;
let lauf = 0, warte = 0, treffer = [], wahl = 0, letzte = '';
const TEILE = {};                       // Schlüssel|Planstand → Promise<[{pos, bez, mat, mass}]>

function csvZeilen(t){                  // «;», Anführungszeichen nach CSV-Regel
  const z = []; let f = '', r = [], q = false; t = t.replace(/^\ufeff/, '');
  for (let i = 0; i < t.length; i++) { const c = t[i];
    if (q) { if (c === '"') { if (t[i + 1] === '"') { f += '"'; i++; } else q = false; } else f += c; }
    else if (c === '"') q = true; else if (c === ';') { r.push(f); f = ''; }
    else if (c === '\n') { r.push(f.replace(/\r$/, '')); z.push(r); r = []; f = ''; } else f += c; }
  if (f || r.length) { r.push(f); z.push(r); }
  return z;
}
function teileLaden(q){
  const k = q.key + '|' + q.stand;
  return TEILE[k] || (TEILE[k] = (async () => {
    const W = H.W(), enc = await W.fetchJSON(encodeURIComponent(q.key) + '/positionen.json'); if (!enc) return [];
    const roh = await W.decrypt(enc, W.S().ansichtPw), z = csvZeilen(typeof roh === 'string' ? roh : new TextDecoder().decode(roh)), kopf = z.shift() || [];
    if (kopf[0] !== 'Pos') return [];   // Bauteilliste aus IFC: keine Positionen
    return z.filter(r => /^\d+\.\d+$/.test(r[0])).map(r => ({pos:r[0], bez:r[1] || '', mat:r[2] || '', mass:[r[3], r[4], r[5]].filter(Boolean).join(' × '), im3d:r[7] !== 'nein', n:norm(r[0] + ' ' + r[1] + ' ' + r[2])}));
  })().catch(() => { delete TEILE[k]; return null; }));
}
const alle = (text, w) => w.every(x => text.includes(x));
const rang = (a, b) => a.r - b.r;
const hier = () => { const r = H.aktuell(); return r.name === 'auftrag' && r.args[0] ? String(r.args[0]).split('-')[0] : ''; };
const quellen3d = a => [...(a.job ? [{key:a.nr, stand:a.job.stand || '', name:''}] : []), ...(a.pos || []).filter(p => p.daten && p.daten.job).map(p => ({key:p.key, stand:p.daten.job.stand || '', name:' · Pos. ' + p.nr}))].map(q => Object.assign(q, {a}));

function sofort(q){
  const w = norm(q).split(/\s+/).filter(Boolean), g = [], auf = H.recht('auftraege') >= 1 ? H.sichtbar(H.auftraege()) : [], jetzt = hier();
  const dazu = (name, l) => { if (l.length) g.push({name, l:l.sort(rang), n:l.length}); };
  dazu('Aufträge', auf.filter(a => alle(norm(`${a.nr} ${a.titel} ${a.kunde}`), w)).map(a => ({r:(a.nr === q.trim() ? 0 : String(a.nr).startsWith(w[0]) ? 1 : 2) + (a.archiv ? 5 : 0), t:`${a.nr} ${a.titel || ''}`, u:[a.kunde, a.archiv ? 'Archiv' : H.PHASEN[H.phase(a)]].filter(Boolean).join(' · '), href:'#/auftrag/' + encodeURIComponent(a.nr)})));
  dazu('Positionen', auf.flatMap(a => (a.pos || []).filter(p => p.titel && alle(norm(`${a.nr} ${p.nr} ${p.titel} ${a.titel}`), w) && w.some(x => norm(p.titel).includes(x)))
    .map(p => ({r:a.nr === jetzt ? 0 : a.archiv ? 5 : 1, t:p.titel, u:`Auftrag ${a.nr} ${a.titel || ''} · Pos. ${p.nr}`, href:`#/auftrag/${encodeURIComponent(a.nr)}/${encodeURIComponent(p.id)}`}))));
  const ich = H.ich(), eigene = H.recht('aufgaben') < 2;
  if (H.recht('aufgaben') >= 1) dazu('Aufgaben', (H.daten('aufgaben') ? H.daten('aufgaben')() : []).filter(t => (!eigene || (ich && t.zust === ich.name)) && alle(norm(`${t.titel} ${t.notiz} ${t.nr} ${t.zust}`), w))
    .map(t => ({r:'ABCD'.indexOf(t.wp), t:t.titel, u:`Auftrag ${t.nr}${t.zust ? ' · ' + t.zust : ''}`, href:'#/aufgaben?nr=' + encodeURIComponent(t.nr)})));
  if (H.recht('adressen') >= 1) dazu('Adressen', (H.daten('adressen') ? H.daten('adressen')() : []).filter(a => alle(norm(`${a.titel} ${a.such || ''}`), w)).map(a => ({r:norm(a.titel).startsWith(w[0]) ? 0 : 1, t:a.titel, u:[a.ort, a.tel].filter(Boolean).join(' · '), adr:a.id})));
  if (H.recht('kalkulation') >= 1) dazu('Kalkulationen', (H.daten('kalkulationen') ? H.daten('kalkulationen')() : []).filter(k => alle(norm(`${k.nr} ${k.titel} ${k.kunde} ${k.auftrag}`), w)).map(k => ({r:1, t:`${k.nr} ${k.titel || ''}`, u:[k.kunde, k.status].filter(Boolean).join(' · '), href:'#/kalkulation/' + encodeURIComponent(k.id)})));
  dazu('Tickets', H.tickets().filter(t => alle(norm(`${t.nr} ${t.titel} ${t.text} ${t.bezug}`), w)).map(t => ({r:t.status === 'erledigt' ? 2 : 1, t:`#${t.nr} ${t.titel}`, u:t.status === 'erledigt' ? 'erledigt' : 'offen', href:'#/tickets/' + encodeURIComponent(t.nr)})));
  dazu('Seiten', H.seitenliste().filter(([, t]) => alle(norm(t), w)).map(([r, t]) => ({r:1, t, u:'Seite öffnen', href:'#/' + r})));
  return g;
}
// Teile: genannter Auftrag («26399 2.15»), sonst zuerst der offene Auftrag, dann die neusten mit 3D
async function teile(q, id){
  if (H.recht('3d') < 1) return null;
  let w = norm(q).split(/\s+/).filter(Boolean); const auf = H.sichtbar(H.auftraege()), genannt = auf.filter(a => w.includes(norm(a.nr))), jetzt = hier();
  if (genannt.length) w = w.filter(x => !genannt.some(a => norm(a.nr) === x));
  const pos = w.find(x => /^\d+[.,]\d+$/.test(x)); if (!w.length || (!pos && w.join('').length < 3)) return null;
  const rein = w.filter(x => x !== pos), p = pos && pos.replace(',', '.');
  const kand = (genannt.length ? genannt : auf.filter(a => !a.archiv).sort((x, y) => (y.nr === jetzt) - (x.nr === jetzt) || String(y.nr).localeCompare(String(x.nr), 'de', {numeric:true}))).flatMap(quellen3d);
  const quellen = kand.slice(0, MAX_3D); if (!quellen.length) return null;
  const listen = await Promise.all(quellen.map(teileLaden)); if (id !== lauf) return null;
  const l = quellen.flatMap((s, i) => (listen[i] || []).filter(x => (!p || x.pos === p || (x.pos.startsWith(p) && genannt.length)) && alle(x.n, rein))
    .map(x => ({r:(s.a.nr === jetzt ? 0 : 10 + i) + (x.pos === p ? 0 : .5), t:`${x.pos} ${x.bez}`, u:`${s.a.nr} ${s.a.titel || ''}${s.name} · ${[x.mass, x.mat].filter(Boolean).join(' · ')}${x.im3d ? '' : ' · fehlt im 3D'}`, extern:`${encodeURIComponent(s.key)}/#p-${x.pos.replace('.', '-')}`})));
  return {name:'Teile im 3D', l:l.sort(rang), n:l.length, fehler:listen.filter(x => x === null).length, mehr:kand.length - quellen.length};
}
function zeigen(g, laedt, th){
  const el = $('#su-liste'); if (!el) return;
  treffer = []; const gr = g.slice(); if (th && th.n) { const i = gr.findIndex(x => x.name === 'Aufträge'); gr.splice(/\d[.,]\d/.test(letzte) ? 0 : i + 1, 0, th); }
  el.innerHTML = gr.map(x => `<div class="su-gruppe" role="presentation"><div class="su-titel">${esc(x.name)}${x.n > JE_GRUPPE ? ` <span>${JE_GRUPPE} von ${x.n}</span>` : ''}</div>${x.l.slice(0, JE_GRUPPE).map(t => { treffer.push(t);
    return `<button type="button" role="option" id="su-${treffer.length - 1}" class="su-zeile" data-a="su-auf" data-i="${treffer.length - 1}"><b>${esc(t.t)}</b><span>${esc(t.u)}</span></button>`; }).join('')}</div>`).join('')
    + (laedt ? '<p class="su-info">Teile in den 3D-Ansichten werden durchsucht …</p>' : !treffer.length ? `<p class="su-info">Keine Treffer für «${esc(letzte)}».</p>` : '')
    + (!laedt && th && th.mehr ? `<p class="su-info">Teile nur in den neusten ${MAX_3D} 3D-Ansichten gesucht. Mit Auftrags-Nr. gezielt suchen, z. B. «26399 2.15».</p>` : '')
    + (!laedt && th && th.fehler ? `<p class="su-info t-pruefen">${th.fehler} Positionsliste(n) konnten nicht geladen werden.</p>` : '');
  markieren(Math.min(wahl, Math.max(0, treffer.length - 1)));
}
function markieren(i){
  wahl = i; $$('#su-liste .su-zeile').forEach((e, k) => { e.classList.toggle('an', k === i); e.setAttribute('aria-selected', String(k === i)); if (k === i) e.scrollIntoView({block:'nearest'}); });
  const f = $('#su-feld'); if (f) { if (treffer.length) f.setAttribute('aria-activedescendant', 'su-' + i); else f.removeAttribute('aria-activedescendant'); }
}
const START = '<p class="su-info">Nr., Objekt, Kunde, Position (2.15), Teil, Aufgabe, Adresse …<br>In einem bestimmten Auftrag: «26399 2.15».</p>';
function suchen(q){
  const id = ++lauf; letzte = q.trim(); wahl = 0; clearTimeout(warte);
  if (!letzte) { treffer = []; const l = $('#su-liste'); if (l) l.innerHTML = START; return; }
  const g = sofort(letzte), kann = H.recht('3d') >= 1 && (/\d[.,]\d/.test(letzte) || letzte.length >= 3); zeigen(g, kann, null);
  if (kann) warte = setTimeout(async () => { const th = await teile(letzte, id).catch(() => null); if (id === lauf) zeigen(g, false, th); }, 300);
}
function oeffnen(){
  if ($('#su-feld')) { $('#su-feld').select(); return; }
  if (H.modalOffen()) return;           // offenes Formular nicht verwerfen
  H.modal(`<div class="su"><div class="su-kopf"><input id="su-feld" class="eingabe" type="search" role="combobox" aria-expanded="true" aria-controls="su-liste" autocomplete="off" autocapitalize="off" spellcheck="false" placeholder="Alles durchsuchen" aria-label="Alles durchsuchen"><button class="knopf leer klein" type="button" data-a="zu">Schliessen</button></div><div id="su-liste" role="listbox" aria-label="Treffer">${START}</div></div>`);
  $('#b-modal .modal-box').classList.add('su-box');
  const f = $('#su-feld'); f.focus();
  f.addEventListener('input', () => suchen(f.value));
  f.addEventListener('keydown', ev => {
    if (ev.key === 'ArrowDown' || ev.key === 'ArrowUp') { ev.preventDefault(); if (treffer.length) markieren((wahl + (ev.key === 'ArrowDown' ? 1 : treffer.length - 1)) % treffer.length); }
    if (ev.key === 'Enter') { ev.preventDefault(); auf(treffer[wahl]); }
  });
}
function auf(t){
  if (!t) return; lauf++; clearTimeout(warte); H.modalZu();
  if (t.adr) { const a = H.aktion('ad-zeigen'); if (a) a({dataset:{id:t.adr}}); return; }
  if (t.extern) location.href = t.extern; else location.hash = t.href;
}
addEventListener('keydown', ev => {
  if (!$('#b-kopf')) return; const e = ev.target, tippt = e && (e.isContentEditable || /^(INPUT|TEXTAREA|SELECT)$/.test(e.tagName));
  if (((ev.ctrlKey || ev.metaKey) && !ev.altKey && !ev.shiftKey && ev.key.toLowerCase() === 'k') || (ev.key === '/' && !tippt && !ev.ctrlKey && !ev.metaKey)) { ev.preventDefault(); oeffnen(); }
});
B.erweitern({aktionen:{'suche-auf':oeffnen, 'su-auf'(el){ auf(treffer[+el.dataset.i]); }}});
})();
