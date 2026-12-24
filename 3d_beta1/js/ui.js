/* Oberfläche: Bausteine, Fenster, Felder mit direkter Bindung an die Daten, Aktionen, Seitenwechsel. */
import {$, $$, esc, lies, liesStd, liesDatum, dat, zahl, geld, pfadLesen, pfadSetzen, trifft, neueId, std, kopie} from './kern.js';
import {S, alle, hole, speichere, E, zustand, EINSTNAME} from './daten.js';
/** Einstellungsabschnitt als bearbeitbare Kopie; Listen liegen unter «liste» */
export const einstBasis = id => { const e = E(id); return Array.isArray(e) ? {id, liste: kopie(e)} : Object.assign(kopie(e), {id}); };

// ---------- Symbole ----------
const Z = {
  heute: 'M4 11 12 4l8 7M6 10v10h12V10M10 20v-6h4v6', auftraege: 'M7 4h10v16H7zM10 8h4M10 12h4M10 16h2', verkauf: 'M6 3h9l4 4v14H6zM14 3v5h5M9 13h6M9 17h6', einkauf: 'M3 5h3l2 10h10l2-7H7M9 19.5h.01M17 19.5h.01',
  lager: 'M3 9l9-5 9 5v11H3zM8 20v-7h8v7M8 16.500h8', planung: 'M4 6h16v14H4zM4 10h16M8 3v4M16 3v4M8 14h5', zeit: 'M12 3.500a8.500 8.500 0 1 0 0 17 8.500 8.500 0 0 0 0-17M12 8v4.500l3 2', kontakte: 'M12 4a4 4 0 1 0 0 8 4 4 0 0 0 0-8M4 20c1-4 4-6 8-6s7 2 8 6',
  zahlen: 'M4 20V4M4 20h16M8 16v-4M12 16V8M16 16v-6', einstellungen: 'M4 7h10M18 7h2M4 17h2M10 17h10M16 5v4M8 15v4', aufgaben: 'M4 6l2 2 3-4M4 16l2 2 3-4M12 7h8M12 17h8',
  suche: 'M10.500 4a6.500 6.500 0 1 0 0 13 6.500 6.500 0 0 0 0-13M15.500 15.500 21 21', plus: 'M12 5v14M5 12h14', service: 'M14.500 6a4 4 0 0 0 5 5l-8.500 8.500a2.500 2.500 0 0 1-3.500-3.500L16 7.500M14.500 6l2.500-2.500', spesen: 'M6 3h12v18l-3-2-3 2-3-2-3 2zM9.500 8h5M9.500 12h5', person: 'M12 4a4 4 0 1 0 0 8 4 4 0 0 0 0-8M4 20c1-4 4-6 8-6s7 2 8 6', hilfe: 'M12 3.500a8.500 8.500 0 1 0 0 17 8.500 8.500 0 0 0 0-17M9.500 9.500a2.500 2.500 0 1 1 3.500 2.300c-.700.300-1 .800-1 1.700M12 16.500h.01', stopp: 'M7 7h10v10H7z', start: 'M8 5l11 7-11 7z', pause: 'M8 6v12M16 6v12', unterschrift: 'M3 17c4 0 5-11 8-11s-1 11 2 11 3-5 5-5 1 3 3 3M3 21h18', abnahme: 'M6 3h12v18H6zM9 9l2 2 4-4M9 15h6', cnc: 'M5 20h14M12 4v8M9 4h6M10 12h4l-2 4zM7 16h10', wechsel: 'M4 9h13l-3-3M20 15H7l3 3', auge: 'M3 12c3-5 6-7 9-7s6 2 9 7c-3 5-6 7-9 7s-6-2-9-7zM12 9.500a2.500 2.500 0 1 0 0 5 2.500 2.500 0 0 0 0-5', hoch: 'M6 15l6-6 6 6', runter: 'M6 9l6 6 6-6', scan: 'M4 8V4h4M16 4h4v4M20 16v4h-4M8 20H4v-4M8 8v8M11 8v8M13.500 8v8M16 8v8', menue: 'M4 7h16M4 12h16M4 17h16', zu: 'M6 6l12 12M18 6 6 18', zurueck: 'M15 5l-7 7 7 7',
  weiter: 'M9 5l7 7-7 7', stift: 'M4 20l1-4L16 5l3 3L8 19zM14 7l3 3', weg: 'M5 7h14M9 7V4h6v3M7 7l1 13h8l1-13', druck: 'M7 8V4h10v4M5 8h14v8h-3v4H8v-4H5z', laden: 'M12 4v11M8 11l4 4 4-4M5 20h14', hochladen: 'M12 16V4M8 8l4-4 4 4M5 20h14', mail: 'M3 6h18v12H3zM3 7l9 6 9-6', stern: 'M12 4l2.400 5 5.600.800-4 3.900 1 5.500-5-2.700-5 2.700 1-5.500-4-3.900 5.600-.800z',
  kamera: 'M4 8h4l1.500-2h5L16 8h4v11H4zM12 10.500a3 3 0 1 0 0 6 3 3 0 0 0 0-6', karte: 'M12 21c4-5 6-8 6-11a6 6 0 0 0-12 0c0 3 2 6 6 11zM12 8v4M10 10h4', wuerfel: 'M12 3l8 4.500v9L12 21l-8-4.500v-9zM4 7.500l8 4.500 8-4.500M12 12v9', tuere: 'M6 21V3h12v18M3 21h18M14.5 12v1.500', raum: 'M3 4h18v16H3zM3 13h7M10 4v4M15 20v-5h6', massstab: 'M3 9h18v6H3zM7 9v3M11 9v3M15 9v3', mehr: 'M6 12h.01M12 12h.01M18 12h.01', ordner: 'M3 6h7l2 2h9v11H3z', kopie: 'M8 8h12v12H8zM4 16V4h12', haken: 'M5 12l5 5 9-11', sonne: 'M12 8a4 4 0 1 0 0 8 4 4 0 0 0 0-8M12 3v2M12 19v2M3 12h2M19 12h2', achtung: 'M12 4 2.500 20h19zM12 10v4M12 17h.01',
};
export const zeichen = (n, k = '') => `<svg class="z ${n === 'mehr' ? 'punkte ' : ''}${k}" viewBox="0 0 24 24" aria-hidden="true"><path d="${Z[n] || Z.mehr}"/></svg>`;

// ---------- Rechte ----------
export const ICH = () => hole('team', zustand.ich) || {id: '', name: '', rolle: ''};
export function recht(b){ const r = E('rollen').find(r => r.id === ICH().rolle), m = E('module'); if (m[b] === false) return 0; return r ? r.rechte[b] ?? 0 : 0; }

// ---------- Bausteine ----------
const attr = o => Object.entries(o || {}).map(([k, v]) => v == null || v === false ? '' : ` data-${k}="${esc(v === true ? '' : v)}"`).join('');
/** Knopf: tu = Aktion, o = {art: haupt|leise|gefahr, z: Symbol, d: Daten, hilfe, aus} */
export const knopf = (text, tu, o = {}) => `<button type="${o.typ || 'button'}" class="k ${o.art || ''} ${text ? '' : 'nur-z'}"${tu ? ` data-tu="${tu}"` : ''}${attr(o.d)}${o.hilfe || !text ? ` title="${esc(o.hilfe || '')}" aria-label="${esc(o.hilfe || text)}"` : ''}${o.aus ? ' disabled' : ''}>${o.z ? zeichen(o.z) : ''}${text ? `<span>${esc(text)}</span>` : ''}</button>`;
export const verweis = (text, ziel, o = {}) => `<a class="k ${o.art || ''}" href="${esc(ziel)}"${o.neu ? ' target="_blank" rel="noopener"' : ''}>${o.z ? zeichen(o.z) : ''}<span>${esc(text)}</span></a>`;
export const stand = (text, art = '') => `<span class="stand ${art}">${esc(text)}</span>`;
export const leer = (text, zusatz = '') => `<div class="leer"><p>${esc(text)}</p>${zusatz}</div>`;
export const abschnitt = (titel, inhalt, rechts = '', o = {}) => `<section class="ab ${o.k || ''}"${o.id ? ` id="${o.id}"` : ''}><header><h2>${esc(titel)}</h2><div class="rechts">${rechts}</div></header>${inhalt}</section>`;
export const kopf = (titel, o = {}) => `<div class="kopf">${o.zurueck ? `<a class="zur" href="${esc(o.zurueck[1])}">${zeichen('zurueck')}${esc(o.zurueck[0])}</a>` : ''}<div class="kz"><h1>${o.nr ? `<span class="nr">${esc(o.nr)}</span> ` : ''}${esc(titel)}</h1><div class="rechts">${o.rechts || ''}</div></div>${o.unter ? `<p class="unter">${o.unter}</p>` : ''}</div>`;
/** Reiter: [[schlüssel, text, zahl?]], aktiv, Zieladresse mit {k} */
export const reiter = (l, aktiv, ziel) => `<nav class="reiter">${(l = l.filter(Boolean)).map(([k, t, n]) => `<a href="${esc(ziel.replace('{k}', k))}"${k === (l.some(x => x[0] === aktiv) ? aktiv : l[0][0]) ? ' aria-current="page"' : ''}>${esc(t)}${n ? ` <b>${n}</b>` : ''}</a>`).join('')}</nav>`;
/** Tabelle: spalten [{t, k: 'r' rechts|'h' Haupt|'m' nur PC, f: x => html}], Zeilenziel */
export const tabelle = (spalten, zeilen, o = {}) => !zeilen.length ? leer(o.leer || 'Noch nichts erfasst.', o.leerZusatz) : `<table class="tab ${o.k || ''}"><thead><tr>${spalten.map(s => `<th class="${s.k || ''}">${esc(s.t)}</th>`).join('')}</tr></thead><tbody>${zeilen.map(x => { const z = o.ziel && o.ziel(x); return `<tr${z ? ` data-ziel="${esc(z)}" tabindex="0"` : ''}${o.tu ? ` data-tu="${o.tu}" data-id="${esc(x.id)}" tabindex="0"` : ''} class="${z || o.tu ? 'geht' : ''} ${o.zk ? o.zk(x) : ''}">${spalten.map(s => `<td class="${s.k || ''}" data-t="${esc(s.t)}">${s.f(x)}</td>`).join('')}</tr>`; }).join('')}</tbody>${o.fuss ? `<tfoot>${o.fuss}</tfoot>` : ''}</table>`;

// ---------- Felder ----------
const anzeige = (t, w) => t === 'datum' ? dat(w) : t === 'geld' ? (w == null || w === '' ? '' : geld(w)) : t === 'zahl' ? zahl(w, 3) : t === 'std' ? (w == null || w === '' ? '' : std(w)) : w ?? '';
/** Feld: {n Name | b Bindung «sammlung|id|pfad», l Beschriftung, t Art, w Wert, opt [[wert,text]], hilfe, platz, pflicht, k Klasse, an Zusatz (z. B. «CHF»)} */
export function feld(f){
  const t = f.t || 'text', id = 'f' + neueId();
  let w = f.w; if (f.b && w === undefined) { const [s, i, p] = f.b.split('|'); w = pfadLesen(s === 'einstellungen' ? einstBasis(i) : S[s][i] || {}, p); }
  const a = `id="${id}" ${f.n ? `name="${esc(f.n)}"` : ''} ${f.b ? `data-b="${esc(f.b)}"` : ''} data-art="${t}" ${f.pflicht ? 'required' : ''} ${f.aus ? 'disabled' : ''} ${f.platz ? `placeholder="${esc(f.platz)}"` : ''}${attr(f.d)}`;
  let e;
  if (t === 'wahl') e = `<select ${a}>${f.opt.map(([v, x]) => `<option value="${esc(v)}"${String(v) === String(w ?? '') ? ' selected' : ''}>${esc(x)}</option>`).join('')}</select>`;
  else if (t === 'lang') e = `<textarea ${a} rows="${f.zeilen || 3}">${esc(w)}</textarea>`;
  else if (t === 'haken') return `<label class="haken ${f.k || ''}"><input type="checkbox" ${a}${w ? ' checked' : ''}><span>${esc(f.l)}${f.hilfe ? `<small>${esc(f.hilfe)}</small>` : ''}</span></label>`;
  else if (t === 'datum') e = `<span class="mit"><input type="text" inputmode="numeric" autocomplete="off" ${a} value="${esc(dat(w))}" ${f.platz ? '' : 'placeholder="TT.MM.JJJJ"'}><button type="button" class="k nur-z" data-tu="kalender" tabindex="-1" aria-label="Kalender">${zeichen('planung')}</button><input type="date" class="kal" tabindex="-1" aria-hidden="true"></span>`;
  else if (t === 'such') { const x = f.quelle === 'auftraege' ? hole('auftraege', w) : f.quelle === 'artikel' ? hole('artikel', w) : hole('kontakte', w);
    e = `<span class="such"><input type="search" autocomplete="off" id="${id}" role="combobox" aria-expanded="false" data-such="${f.quelle}" ${f.neu === false ? 'data-ohneneu' : ''} ${f.frei ? 'data-frei' : ''} data-filter="${esc(f.filter || '')}" value="${esc(x ? SUCH[f.quelle].text(x) : '')}" placeholder="${esc(f.platz || 'Suchen')}" ${f.aus ? 'disabled' : ''}><input type="hidden" ${f.n ? `name="${esc(f.n)}"` : ''} ${f.b ? `data-b="${esc(f.b)}"` : ''} data-art="text" value="${esc(w || '')}" ${f.pflicht ? 'data-pflicht' : ''}${attr(f.d)}></span>`; }
  else if (t === 'farbe') e = `<input type="color" ${a} value="${esc(w || '#0F5A66')}">`;
  else { const typ = {mail: 'email', tel: 'tel', pw: 'password', web: 'text'}[t] || 'text', im = /zahl|geld|std/.test(t) ? 'inputmode="decimal" autocomplete="off"' : ''; e = `<input type="${typ}" ${im} ${a} value="${esc(anzeige(t, w))}" ${f.liste ? `list="${id}l"` : ''}>${f.liste ? `<datalist id="${id}l">${f.liste.map(x => `<option value="${esc(x)}">`).join('')}</datalist>` : ''}`; if (f.an) e = `<span class="an">${e}<i>${esc(f.an)}</i></span>`; }
  if (f.nackt) return e;
  return `<div class="feld ${f.k || ''}"><label for="${id}">${esc(f.l)}${f.pflicht ? ' <i class="pf">nötig</i>' : ''}</label>${e}${f.hilfe ? `<small>${esc(f.hilfe)}</small>` : ''}</div>`;
}
export const felder = (...f) => `<div class="felder">${f.flat().filter(Boolean).map(x => typeof x === 'string' ? x : feld(x)).join('')}</div>`;
/** Liest ein Feld. {ok, wert} */
export function lesen(el){
  const t = el.dataset.art; if (el.type === 'checkbox') return {ok: true, wert: el.checked};
  const v = el.value.trim(); if (v === '') return {ok: !(el.required || 'pflicht' in el.dataset), wert: /zahl|geld|std/.test(t) ? null : '', leer: true};
  if (t === 'zahl' || t === 'geld') { const n = lies(v); return {ok: n != null, wert: n}; }
  if (t === 'std') { const n = liesStd(v); return {ok: n != null, wert: n}; }
  if (t === 'datum') { const d = liesDatum(v); return {ok: d != null, wert: d}; }
  return {ok: true, wert: t === 'lang' ? el.value : v};
}
export function formular(f){ const d = {}; let ok = true, erstes = null;
  for (const el of $$('[name]', f)) { if (!el.dataset.art) continue; const r = lesen(el), sicht = el.type === 'hidden' ? el.previousElementSibling : el; sicht.classList.toggle('falsch', !r.ok); if (!r.ok) { ok = false; erstes = erstes || sicht; } pfadSetzen(d, el.name, r.wert); }
  if (erstes) { erstes.focus(); meldung('Bitte das markierte Feld prüfen.', 'warn'); } return ok ? d : null; }

// ---------- Suchfelder (Kontakt, Auftrag, Artikel) ----------
export const kname = k => !k ? '' : k.firma || [k.vorname, k.nachname].filter(Boolean).join(' ') || 'Ohne Name';
export const atext = a => a ? a.nr + ' ' + a.titel : '';
export const SUCH = {
  kontakte: {text: kname, zeile: k => `<b>${esc(kname(k))}</b><small>${esc([k.plz, k.ort].filter(Boolean).join(' '))}</small>`, stoff: k => [k.nr, kname(k), k.vorname, k.nachname, k.ort, k.mail, ...(k.personen || []).map(p => p.name)].join(' '), liste: f => alle('kontakte').filter(k => !f || (k.typ || []).includes(f)), neu: 'Neuer Kontakt'},
  auftraege: {text: atext, zeile: a => `<b>${esc(a.nr)}</b> ${esc(a.titel)}<small>${esc(kname(hole('kontakte', a.kunde)))}</small>`, stoff: a => [a.nr, a.titel, kname(hole('kontakte', a.kunde))].join(' '), liste: f => alle('auftraege').filter(a => f === 'alle' || !a.archiv).sort((x, y) => String(y.nr).localeCompare(String(x.nr), 'de', {numeric: true})), neu: 'Neuer Auftrag'},
  artikel: {text: a => a.nr + ' ' + a.name, zeile: a => `<b>${esc(a.name)}</b><small>${esc(a.nr)} · ${esc(a.einheit)}</small>`, stoff: a => [a.nr, a.name, a.kategorie, ...(a.codes || [])].join(' '), liste: () => alle('artikel'), neu: 'Neuer Artikel'},
};
export const neuAnlegen = {};   // Seiten tragen hier ein: {kontakte: (name) => Promise<Eintrag>}
function suchListe(el){
  const q = SUCH[el.dataset.such], t = el.value, l = q.liste(el.dataset.filter).filter(x => trifft(q.stoff(x), t)).slice(0, 8), alt = $('.vorschlag', el.parentNode); if (alt) alt.remove();
  const d = document.createElement('div'); d.className = 'vorschlag'; d.setAttribute('role', 'listbox');
  d.innerHTML = l.map(x => `<button type="button" role="option" data-w="${x.id}">${q.zeile(x)}</button>`).join('') + ('ohneneu' in el.dataset || !neuAnlegen[el.dataset.such] ? (l.length ? '' : '<p>Nichts gefunden</p>') : `<button type="button" data-w="+">${zeichen('plus')}${esc(q.neu)}${t.trim() ? ' «' + esc(t.trim()) + '»' : ''}</button>`);
  el.parentNode.appendChild(d); el.setAttribute('aria-expanded', 'true');
}
const suchZu = el => { const d = $('.vorschlag', el.parentNode); if (d) d.remove(); el.setAttribute('aria-expanded', 'false'); };
function suchWahl(el, id){ const q = SUCH[el.dataset.such], h = el.nextElementSibling; h.value = id || ''; const x = id && hole(el.dataset.such, id); el.value = x ? q.text(x) : ''; suchZu(el); h.dispatchEvent(new Event('change', {bubbles: true})); }
// Die Vorschläge kommen beim Antippen, Tippen oder mit Pfeil nach unten, nicht schon wenn ein Fenster aufgeht
document.addEventListener('focusin', ev => { if (ev.target.dataset && ev.target.dataset.such) ev.target.select(); });
document.addEventListener('click', ev => { const el = ev.target; if (el.matches && el.matches('input[data-such]') && !$('.vorschlag', el.parentNode)) suchListe(el); });
document.addEventListener('input', ev => { if (ev.target.dataset.such) suchListe(ev.target); });
document.addEventListener('focusout', ev => { const el = ev.target; if (el.dataset && el.dataset.such) setTimeout(() => { if (!el.isConnected || el.parentNode.contains(document.activeElement)) return; suchZu(el); const h = el.nextElementSibling; if (!el.value.trim() && h.value) suchWahl(el, ''); else { const x = hole(el.dataset.such, h.value); if (x || !('frei' in el.dataset)) el.value = x ? SUCH[el.dataset.such].text(x) : ''; } }, 160); });
document.addEventListener('mousedown', ev => { if (ev.target.closest('.vorschlag')) ev.preventDefault(); });
document.addEventListener('click', async ev => { const b = ev.target.closest('.vorschlag [data-w]'); if (!b) return; const el = $('[data-such]', b.closest('.such'));
  if (b.dataset.w !== '+') { suchWahl(el, b.dataset.w); return; } const text = el.value.trim(); suchZu(el); const x = await neuAnlegen[el.dataset.such](text, el.dataset.filter); if (x) suchWahl(el, x.id); });
document.addEventListener('keydown', ev => { const el = ev.target; if (!el.dataset || !el.dataset.such) return; const o = $$('.vorschlag button', el.parentNode); if (!o.length) { if (ev.key === 'ArrowDown') { ev.preventDefault(); suchListe(el); } return; } let i = o.findIndex(x => x.classList.contains('an'));
  if (ev.key === 'ArrowDown' || ev.key === 'ArrowUp') { ev.preventDefault(); o[i] && o[i].classList.remove('an'); i = (i + (ev.key === 'ArrowDown' ? 1 : -1) + o.length) % o.length; o[i].classList.add('an'); o[i].scrollIntoView({block: 'nearest'}); }
  else if (ev.key === 'Enter') { ev.preventDefault(); (o[i] || o[0]).click(); } else if (ev.key === 'Escape') { ev.stopPropagation(); ev.preventDefault(); suchZu(el); } }, true);

// ---------- Fenster ----------
/** Öffnet ein Fenster. fertig(daten, form) → false lässt es offen. Rückgabe: Promise mit dem Ergebnis oder null */
export function fenster(o){
  return new Promise(ok => {
    const d = document.createElement('dialog'); d.className = 'fen ' + (o.k || ''); let ergebnis = null;
    d.innerHTML = `<form method="dialog" novalidate><header><h2>${esc(o.titel)}</h2><button type="button" class="k nur-z leise" data-zu aria-label="Schliessen">${zeichen('zu')}</button></header><div class="inhalt">${o.inhalt}</div>${o.ohneFuss ? '' : `<footer>${o.links || ''}<span class="luft"></span><button type="button" class="k" data-zu>${esc(o.nein || 'Abbrechen')}</button>${o.ja === null ? '' : `<button type="submit" class="k ${o.gefahr ? 'gefahr' : 'haupt'}">${esc(o.ja || 'Speichern')}</button>`}</footer>`}</form>`;
    document.body.appendChild(d);
    d.addEventListener('submit', async ev => { ev.preventDefault(); const f = $('form', d), w = formular(f); if (!w) return; const b = $('[type=submit]', d); if (b) b.disabled = true;
      try { const r = o.fertig ? await o.fertig(w, f) : w; if (r === false) return; ergebnis = r === undefined ? w : r; d.close(); } catch(e) { console.error(e); meldung(e.message || 'Das hat nicht geklappt.', 'warn'); } finally { if (b) b.disabled = false; } });
    d.addEventListener('click', ev => { if (ev.target.closest('[data-zu]')) d.close(); });
    d.addEventListener('close', () => { d.remove(); if (o.beimSchliessen) o.beimSchliessen(ergebnis); ok(ergebnis); });
    d.showModal(); if (o.nach) o.nach(d); const e = $('[autofocus]', d) || $('.inhalt input:not([type=hidden]):not(.kal):not([type=checkbox]), .inhalt textarea', d); if (e && !o.ohneFokus && matchMedia('(pointer:fine)').matches) e.focus();
  });
}
export const frage = (titel, text, ja = 'Ja', gefahr = false) => fenster({titel, inhalt: `<p>${esc(text)}</p>`, ja, gefahr, k: 'klein', fertig: () => true}).then(r => r === true);
export const fensterZu = () => $$('dialog.fen').forEach(d => d.close());

// ---------- Meldungen ----------
let mTimer;
export function meldung(text, art = '', rueck){
  let m = $('#meldung'); if (m) m.remove(); m = document.createElement('div'); m.id = 'meldung'; m.className = art; m.setAttribute('role', 'status'); m.innerHTML = `<span>${esc(text)}</span>${rueck ? '<button type="button">Rückgängig</button>' : ''}`;
  ($$('dialog.fen').pop() || document.body).appendChild(m); if (rueck) $('button', m).onclick = () => { m.remove(); rueck(); };
  clearTimeout(mTimer); mTimer = setTimeout(() => m.remove(), rueck || art === 'warn' ? 8000 : 3500);
}

// ---------- Aktionen und Seiten ----------
export const AKTION = {}, SEITEN = {}, LIVE = {zieht: false};
/** Hinweise für «Heute»: jede Seite trägt Funktionen ein, die [{prio 1 dringend…4, titel, unter, ziel, knopf, tu, d, zeichen}] liefern */
export const ZUTUN = [];
/** Eigene Karten auf der Auftragsseite und Suchquellen der Module */
export const SUCHE = [], NEU = [], CODES = [];
/** Auftragsseite: Module tragen eigene Reiter {id, text, reihe, wenn(a), zahl(a), zeige(a), nach(s, a)} und Blöcke {reihe, spalte 'links'|'rechts', wenn(a), zeige(a)} ein */
export const AKTE = {reiter: [], bloecke: [], kurz: []};
export const aktionen = o => Object.assign(AKTION, o);
export const seite = (name, o) => { SEITEN[name] = o; };
export const gehe = h => { if (location.hash === h) zeichne(); else location.hash = h; };
export const ort = () => { const [p, q] = location.hash.replace(/^#\/?/, '').split('?'); return {teile: p.split('/').map(decodeURIComponent), frage: Object.fromEntries(new URLSearchParams(q || ''))}; };
let zeichner = () => {}; export const setzeZeichner = f => { zeichner = f; }; export const zeichne = (...a) => zeichner(...a);
document.addEventListener('click', async ev => {
  const el = ev.target.closest('[data-tu]'); if (el && !el.disabled) { const f = AKTION[el.dataset.tu]; if (!f) return; if (el.tagName !== 'INPUT' && el.tagName !== 'LABEL') ev.preventDefault(); ev.stopPropagation(); if (el.dataset.laeuft) return; el.dataset.laeuft = 1; try { await f(el, el.dataset, ev); } catch(e) { console.error(e); meldung(e.message || 'Das hat nicht geklappt.', 'warn'); } finally { delete el.dataset.laeuft; } return; }
  const z = ev.target.closest('[data-ziel]'); if (z && !ev.target.closest('a,button,input,select,textarea,label')) { if (ev.ctrlKey || ev.metaKey) window.open(z.dataset.ziel); else location.hash = z.dataset.ziel; }
});
document.addEventListener('keydown', ev => { if (ev.key === 'Enter' && ev.target.matches('tr[data-ziel],tr[data-tu]')) ev.target.click(); });
/** Gebundene Felder: jede Änderung wird sofort gespeichert */
export const nachAenderung = new Set();
document.addEventListener('change', ev => {
  const el = ev.target; if (el.classList.contains('kal')) { const t = el.parentNode.firstElementChild; t.value = dat(el.value); t.dispatchEvent(new Event('change', {bubbles: true})); return; }
  if (!el.dataset || !el.dataset.b) { if (el.dataset && el.dataset.art && el.value && !el.closest('dialog')) el.classList.toggle('falsch', !lesen(el).ok); if (el.dataset && el.dataset.art === 'datum') { const r = lesen(el); if (r.ok && r.wert) el.value = dat(r.wert); } return; }
  const r = lesen(el), sicht = el.type === 'hidden' ? el.previousElementSibling : el; sicht.classList.toggle('falsch', !r.ok); if (!r.ok) { meldung(el.required && r.leer ? 'Dieses Feld darf nicht leer sein.' : el.dataset.art === 'datum' ? 'Datum bitte als 24.12.2026 eingeben.' : 'Hier wird eine Zahl erwartet.', 'warn'); return; }
  const [s, id, p] = el.dataset.b.split('|'), x = s === 'einstellungen' ? einstBasis(id) : S[s][id]; if (!x) return;
  pfadSetzen(x, p, r.wert); if (el.dataset.art && el.tagName === 'INPUT' && el.type !== 'hidden' && el.type !== 'checkbox' && el.type !== 'color') el.value = anzeige(el.dataset.art, r.wert);
  const name = s === 'einstellungen' ? (el.getAttribute('aria-label') || ($('label', el.closest('.feld') || el.parentNode) || {}).textContent || '').replace(/\s*nötig$/, '').trim() : '';
  speichere(s, x, name && `Einstellungen geändert: ${EINSTNAME[id] || id}, ${name}`); for (const f of nachAenderung) f(s, id, p, el, r.wert);
});
aktionen({kalender(el){ const k = $('.kal', el.parentNode), t = el.parentNode.firstElementChild, d = liesDatum(t.value); k.value = d || ''; try { k.showPicker(); } catch(e) { k.focus(); k.click(); } }, zu: () => fensterZu(), gehe: (el, d) => gehe(d.hin)});
/** Kleines Menü an einem Knopf: [[text, tu, daten, gefahr?]] */
export const menue = (eintraege, o = {}) => { const l = eintraege.filter(Boolean); return !l.length ? '' : `<details class="menue"><summary class="k ${o.art || ''} ${o.text ? '' : 'nur-z'}" aria-label="${esc(o.text || 'Weitere Aktionen')}">${zeichen(o.z || 'mehr')}${o.text ? `<span>${esc(o.text)}</span>` : ''}</summary><div>${l.map(([t, tu, d, g]) => `<button type="button" data-tu="${tu}"${attr(d)} class="${g ? 'rot' : ''}">${esc(t)}</button>`).join('')}</div></details>`; };
document.addEventListener('click', ev => $$('details.menue[open]').forEach(d => { if (!d.contains(ev.target) || ev.target.closest('div button')) d.open = false; }));
