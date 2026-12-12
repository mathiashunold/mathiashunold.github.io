/* Kundenlink (Beta, 12.12.2026, Wunsch Mathias) – Modul der Beta-Oberfläche (beta.js lädt es).
   Je 3D-Ansicht (Auftrag oder Position) entsteht beim Veröffentlichen automatisch ein Kundenlink (tools/kunden.py schreiben):
   …/3d-beta/k/<id>/ mit eigenem Passwort (3 Wörter + Zahl). Daten im Branch kontrolle:
     kunden/index.json      {v, links:{<schlüssel>:{id, pw, key, erstellt, zeit, code, stand, gesperrt}}}
     kunden/<schlüssel>.json {v, freigaben:{id:{name, bemerkung, zeit, code, stand, eingang}}, wuensche:{id:{text, name, zeit, ort, teil, code, status, antwort, aenderung}}}
   Rückmeldungen des Kunden holt der Workflow «Kundenrückmeldungen» (alle 15 Min. oder Knopf «Jetzt abholen») und legt sie zusätzlich als Aufgabe an.
   Hier: Kachel «Kunde» auf Auftrags-/Positionsseite, Fenster mit Link/Passwort, Freigaben, Wünschen (Status + Antwort), sperren, neues Passwort. */
(function(){
'use strict';
const B = window.BETA, H = B.h, {esc, ls, mz, toast, modal, modalZu, kurz, jetztIso} = H;
const W = () => H.W();
const I_PFAD = 'kunden/index.json', r_pfad = k => 'kunden/' + k + '.json';
let IDX = ls.json('beta-kunden', {v:1, links:{}});
const RUECK = {};            // schlüssel → kunden/<schlüssel>.json
const holen = {};            // schlüssel → Promise (einmal je Seitenaufruf)
const WOERTER = ('ahorn birke buche eiche erle esche fichte kiefer linde nuss ulme weide arve falz fuge kante leiste nut sockel tablar zarge hobel ' +
  'winkel zinke duebel blau gelb gruen rot grau braun weiss berg see fluss wald wiese stern mond sonne wolke regen schnee').split(' ');
const STATUS = {offen:'Eingegangen', bearbeitung:'In Bearbeitung', erledigt:'Erledigt'};

// ---------- Daten ----------
function idxMischen(a, b){
  const m = {v:1, links:{}}, la = (a && a.links) || {}, lb = (b && b.links) || {};
  new Set([...Object.keys(la), ...Object.keys(lb)]).forEach(k => { const x = la[k], y = lb[k]; m.links[k] = !x ? y : !y ? x : String(y.zeit || '') > String(x.zeit || '') ? Object.assign({}, x, y) : Object.assign({}, y, x); });
  return m;
}
function rueckMischen(a, b){
  const m = {v:1, freigaben:{}, wuensche:{}};
  for (const art of ['freigaben', 'wuensche']) {
    const xa = (a && a[art]) || {}, xb = (b && b[art]) || {};
    new Set([...Object.keys(xa), ...Object.keys(xb)]).forEach(k => { const x = xa[k], y = xb[k];
      m[art][k] = !x ? y : !y ? x : String(y.aenderung || '') > String(x.aenderung || '') ? y : x; });
  }
  return m;
}
async function idxLaden(){
  if (!H.repoBereit()) return;
  try { const f = await W().holeKontrolle(I_PFAD); if (f.d) { IDX = idxMischen(IDX, f.d); ls.set('beta-kunden', JSON.stringify(IDX)); } } catch(e){}
}
function rueckLaden(k){
  if (!holen[k]) holen[k] = (async () => {
    try { const f = await W().holeKontrolle(r_pfad(k)); RUECK[k] = rueckMischen(RUECK[k], f.d); } catch(e){ RUECK[k] = RUECK[k] || null; }
    H.render();
  })();
  return holen[k];
}
const link = k => (IDX.links || {})[k];
const url = L => new URL('k/' + L.id + '/', location.href.split('#')[0]).href;
const neuesPw = () => { const z = new Uint32Array(4); crypto.getRandomValues(z); return [0, 1, 2].map(i => WOERTER[z[i] % WOERTER.length]).join('-') + '-' + (10 + z[3] % 90); };
const offeneWuensche = r => Object.values((r && r.wuensche) || {}).filter(w => !w.weg && w.status !== 'erledigt');
function freigabeAktuell(L, r){ return Object.values((r && r.freigaben) || {}).filter(f => !f.weg && L && f.code === L.code).sort((a, b) => String(a.zeit).localeCompare(String(b.zeit))).pop() || null; }
async function linkAendern(k, aenderung, text){
  const neu = Object.assign({}, link(k), aenderung, {zeit:jetztIso()});
  IDX = idxMischen(IDX, {links:{[k]:neu}}); ls.set('beta-kunden', JSON.stringify(IDX));
  IDX = await H.kontrolleSchreiben(I_PFAD, {links:{[k]:neu}}, (alt, lokal) => idxMischen(alt, lokal), text);
  ls.set('beta-kunden', JSON.stringify(IDX));
  await H.betaSync();      // Kundenseiten neu schreiben (Workflow «Beta-Seite veröffentlichen»)
}

// ---------- Kachel ----------
function kachelKunde(d){
  if (!H.BETA_SEITE || !d.job) return null;          // Kundenseiten gibt es (vorerst) nur in der Testumgebung, und nur mit 3D-Ansicht
  const k = d.nr, L = link(k);
  if (!L) return {titel:'Kunde', reihe:3, modul:'3d', status:'<span class="matt">Link entsteht beim nächsten Veröffentlichen</span>',
    knopf:`<button class="knopf klein leer" type="button" data-a="kunde-erzeugen">Jetzt erzeugen</button>`};
  if (H.repoBereit()) rueckLaden(k);
  const r = RUECK[k], f = freigabeAktuell(L, r), n = offeneWuensche(r).length;
  return {titel:'Kunde', reihe:3, modul:'3d', mehr:() => fenster(k),
    status: L.gesperrt ? '<span class="bchip fehler">Link gesperrt</span>'
      : `${f ? `<span class="bchip gut">Freigegeben</span> <span class="sehrklein matt">${esc(f.name)}, ${esc(kurz(f.eingang || f.zeit))}</span>` : '<span class="matt">nicht freigegeben</span>'}<br>` +
        (r === undefined ? '<span class="sehrklein matt">wird geladen …</span>' : n ? `<span class="bchip pruefen">${esc(mz(n, 'Wunsch offen', 'Wünsche offen'))}</span>` : '<span class="sehrklein matt">keine offenen Wünsche</span>'),
    knopf:`<button class="knopf klein" type="button" data-a="kachel-mehr-kunde" data-k="${esc(k)}">Link + Passwort</button>`};
}

// ---------- Fenster ----------
function fenster(k){
  const L = link(k), r = RUECK[k] || {}, a = H.auftrag(k) || {};
  if (!L) return '<p>Noch kein Kundenlink.</p>';
  const u = url(L);
  const mail = `Guten Tag\n\nUnter folgendem Link sehen Sie Ihr Möbel in 3D:\n${u}\nPasswort: ${L.pw}\n\nSie können das Modell drehen, Teile antippen, Wünsche direkt an die Stelle im Modell setzen und die Planung mit «Freigeben» zur Ausführung freigeben.\n\nFreundliche Grüsse\n${(H.ich() || {}).name || ''}`;
  const fr = Object.values(r.freigaben || {}).filter(f => !f.weg).sort((a, b) => String(b.zeit).localeCompare(String(a.zeit)));
  const ws = Object.values(r.wuensche || {}).filter(w => !w.weg).sort((a, b) => String(a.zeit).localeCompare(String(b.zeit)));
  return `<h3>Kundenlink ${esc(a.titel ? '· ' + a.titel : k)}</h3>
    ${L.gesperrt ? '<div class="hilfebox">Der Link ist gesperrt – der Kunde kann die Seite nicht mehr öffnen.</div>' : ''}
    <div class="raster r2" style="margin-top:8px"><label class="feld"><span>Link</span><input readonly value="${esc(u)}"></label>
      <label class="feld"><span>Passwort</span><input readonly value="${esc(L.pw)}"></label></div>
    <p class="klein matt">Planstand ${esc(L.stand || '–')} · Code ${esc(L.code || '–')}. Neuer Upload = neuer Planstand, der Link bleibt gleich.</p>
    <div class="kfuss" style="margin-top:8px">
      <button class="knopf klein" type="button" data-a="kopieren" data-wert="${esc(mail)}">Text für E-Mail kopieren</button>
      <button class="knopf klein leer" type="button" data-a="kopieren" data-wert="${esc(u)}">Link kopieren</button>
      <button class="knopf klein leer" type="button" data-a="kopieren" data-wert="${esc(L.pw)}">Passwort kopieren</button>
      <a class="knopf klein leer" href="${esc(u)}" target="_blank" rel="noopener">Öffnen</a></div>
    <h3 style="margin-top:18px">Freigabe</h3>
    ${fr.length ? fr.map(f => `<p style="margin:6px 0">${f.code === L.code ? '<span class="bchip gut">aktuell</span>' : '<span class="bchip">früherer Planstand</span>'}
      <b>${esc(f.name)}</b> · ${esc(kurz(f.zeit))} · Planstand ${esc(f.stand || '')} (${esc(f.code)})${f.bemerkung ? `<br><span class="klein">Bemerkung: ${esc(f.bemerkung)}</span>` : ''}</p>`).join('')
      : '<p class="matt">Noch keine Freigabe.</p>'}
    <h3 style="margin-top:18px">Wünsche</h3>
    ${ws.length ? ws.map((w, i) => `<form class="karte" style="margin:8px 0;padding:10px 12px" data-form="kunde-wunsch" data-k="${esc(k)}" data-id="${esc(w.id)}">
      <div class="zeile" style="justify-content:space-between"><b>${i + 1}. ${esc(w.teil ? (w.teil.pos + ' ' + w.teil.bez).trim() : 'Stelle im Modell')}</b>
        <span class="sehrklein matt">${esc(w.name)} · ${esc(kurz(w.zeit))}${w.code && w.code !== L.code ? ' · früherer Planstand' : ''}</span></div>
      <p style="white-space:pre-wrap;margin:6px 0">${esc(w.text)}</p>
      <div class="raster r2"><label class="feld"><span>Status</span><select name="status">${Object.entries(STATUS).map(([v, t]) => `<option value="${v}"${(w.status || 'offen') === v ? ' selected' : ''}>${t}</option>`).join('')}</select></label>
        <label class="feld"><span>Antwort an den Kunden (sieht er im Link)</span><input name="antwort" value="${esc(w.antwort || '')}" maxlength="500"></label></div>
      <div class="kfuss"><button class="knopf klein" type="submit">Speichern</button></div></form>`).join('') : '<p class="matt">Noch keine Wünsche.</p>'}
    <p class="klein matt" style="margin-top:12px">Neue Rückmeldungen kommen alle 15 Minuten automatisch (auch als Aufgabe für die Projektleitung).</p>
    <div class="kfuss" style="margin-top:6px">
      <button class="knopf klein leer" type="button" data-a="kunde-abholen">Jetzt abholen</button>
      <button class="knopf klein leer" type="button" data-a="kunde-pw" data-k="${esc(k)}">Neues Passwort</button>
      <button class="knopf klein leer" type="button" data-a="kunde-sperren" data-k="${esc(k)}">${L.gesperrt ? 'Link wieder freigeben' : 'Link sperren'}</button></div>`;
}
function fensterOeffnen(k){ modal(`<div class="k-modal">${fenster(k)}</div><div class="modal-fuss"><button type="button" class="knopf leer" data-a="zu">Schliessen</button></div>`); }

B.erweitern({
  kacheln:[kachelKunde],
  laden:[idxLaden],
  aktionen:{
    'kachel-mehr-kunde'(el){ const k = el.dataset.k; fensterOeffnen(k); rueckLaden(k).then(() => { if (document.querySelector('.k-modal')) fensterOeffnen(k); }); },
    async 'kunde-erzeugen'(el){
      if (!H.repoBereit()) { toast('Zuerst das Gerät freischalten (Verwaltung → Gerät).'); return; }
      el.disabled = true; try { await H.betaSync(); toast('Wird erzeugt – in 1–2 Minuten neu laden.'); } catch(e){ toast('Nicht gestartet: ' + e.message); el.disabled = false; }
    },
    async 'kunde-abholen'(el){
      el.disabled = true;
      try { await H.ausloesen('beta', 'kunden-sync/', 'Kundenrückmeldungen abholen'); toast('Abholen gestartet – in 1–2 Minuten neu laden.'); }
      catch(e){ toast('Nicht gestartet: ' + e.message); el.disabled = false; }
    },
    async 'kunde-pw'(el){
      const k = el.dataset.k; if (!confirm('Neues Passwort erzeugen? Das bisherige gilt danach nicht mehr – der Kunde braucht das neue.')) return;
      el.disabled = true;
      try { await linkAendern(k, {pw:neuesPw(), pw_geaendert:true}, `Kundenlink ${k}: neues Passwort`); toast('Neues Passwort gespeichert – gilt in 1–2 Minuten.'); fensterOeffnen(k); }
      catch(e){ toast('Nicht gespeichert: ' + e.message); el.disabled = false; }
    },
    async 'kunde-sperren'(el){
      const k = el.dataset.k, L = link(k), sperren = !L.gesperrt;
      if (sperren && !confirm('Link sperren? Der Kunde kann die 3D-Ansicht dann nicht mehr öffnen.')) return;
      el.disabled = true;
      try { await linkAendern(k, {gesperrt:sperren}, `Kundenlink ${k}: ${sperren ? 'gesperrt' : 'freigegeben'}`); toast(sperren ? 'Gesperrt – gilt in 1–2 Minuten.' : 'Wieder freigegeben – gilt in 1–2 Minuten.'); fensterOeffnen(k); }
      catch(e){ toast('Nicht gespeichert: ' + e.message); el.disabled = false; }
    },
  },
  formulare:{
    async 'kunde-wunsch'(f, ev){
      ev.preventDefault();
      const k = f.dataset.k, id = f.dataset.id, alt = ((RUECK[k] || {}).wuensche || {})[id]; if (!alt) return;
      const neu = Object.assign({}, alt, {status:f.status.value, antwort:f.antwort.value.trim(), aenderung:jetztIso(), von:(H.ich() || {}).name || ''});
      const knopf = f.querySelector('[type=submit]'); knopf.disabled = true;
      try {
        RUECK[k] = await H.kontrolleSchreiben(r_pfad(k), {wuensche:{[id]:neu}}, (a, l) => rueckMischen(a, l), `Kundenlink ${k}: Wunsch ${STATUS[neu.status]}`);
        await H.betaSync();
        toast('Gespeichert – der Kunde sieht es in 1–2 Minuten.');
      } catch(e){ toast('Nicht gespeichert: ' + e.message); }
      knopf.disabled = false; H.render();
    },
  },
});
})();
