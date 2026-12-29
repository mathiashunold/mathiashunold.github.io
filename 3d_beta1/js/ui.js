/* Oberfläche: Bausteine, Fenster, Felder mit direkter Bindung an die Daten, Aktionen, Seitenwechsel. */
import {$, $$, esc, lies, liesStd, liesDatum, dat, zahl, geld, pfadLesen, pfadSetzen, trifft, neueId, std, kopie} from './kern.js';
import {S, alle, hole, speichere, E, eigeneE, zustand, EINSTNAME} from './daten.js';
import {zeichen} from './zeichen.js';
export {zeichen};
/** Einstellungsabschnitt als bearbeitbare Kopie; Listen liegen unter «liste» */
export const einstBasis = id => { const e = eigeneE(id); return Array.isArray(e) ? {id, liste: kopie(e)} : Object.assign(kopie(e), {id}); };


// ---------- Rechte ----------
export const ICH = () => hole('team', zustand.ich) || {id: '', name: '', rolle: ''};
export function recht(b){ const r = E('rollen').find(r => r.id === ICH().rolle), m = E('module'); if (m[b] === false) return 0; return r ? r.rechte[b] ?? 0 : 0; }

// ---------- Bausteine ----------
const attr = o => Object.entries(o || {}).map(([k, v]) => v == null || v === false ? '' : ` data-${k}="${esc(v === true ? '' : v)}"`).join('');
/** Knopf: tu = Aktion, o = {art: haupt|leise|gefahr, z: Symbol, d: Daten, hilfe, aus} */
export const knopf = (text, tu, o = {}) => `<button type="${o.typ || 'button'}" class="k ${o.art || ''} ${text ? '' : 'nur-z'}"${tu ? ` data-tu="${tu}"` : ''}${attr(o.d)}${o.hilfe ? ` title="${esc(o.hilfe)}"${text ? '' : ` aria-label="${esc(o.hilfe)}"`}` : ''}${o.aus ? ' disabled' : ''}>${o.z ? zeichen(o.z) : ''}${text ? `<span>${esc(text)}</span>` : ''}</button>`;
export const verweis = (text, ziel, o = {}) => `<a class="k ${o.art || ''}" href="${esc(ziel)}"${o.neu ? ' target="_blank" rel="noopener"' : ''}>${o.z ? zeichen(o.z) : ''}<span>${esc(text)}</span></a>`;
export const stand = (text, art = '') => `<span class="stand ${art}">${esc(text)}</span>`;
export const leer = (text, zusatz = '') => `<div class="leer"><p>${esc(text)}</p>${zusatz}</div>`;
export const abschnitt = (titel, inhalt, rechts = '', o = {}) => `<section class="ab ${o.k || ''}"${o.id ? ` id="${o.id}"` : ''}><header><h2>${esc(titel)}</h2><div class="rechts">${rechts}</div></header>${inhalt}</section>`;
export const kopf = (titel, o = {}) => `<div class="kopf">${o.zurueck ? `<a class="zur" href="${esc(o.zurueck[1])}">${zeichen('zurueck')}${esc(o.zurueck[0])}</a>` : ''}<div class="kz"><h1>${o.nr ? `<span class="nr">${esc(o.nr)}</span> ` : ''}${esc(titel)}</h1><div class="rechts">${o.rechts || ''}</div></div>${o.unter ? `<p class="unter">${o.unter}</p>` : ''}</div>`;
/** Reiter: [[schlüssel, text, zahl?]], aktiv, Zieladresse mit {k} */
export const reiter = (l, aktiv, ziel) => `<nav class="reiter">${(l = l.filter(Boolean)).map(([k, t, n]) => `<a href="${esc(ziel.replace('{k}', k))}"${k === (l.some(x => x[0] === aktiv) ? aktiv : l[0][0]) ? ' aria-current="page"' : ''}>${esc(t)}${n ? ` <b>${n}</b>` : ''}</a>`).join('')}</nav>`;
/** Tabelle: spalten [{t, k: 'r' rechts|'h' Haupt|'m' nur PC, f: x => html}], Zeilenziel */
/** Am Handy stehen die Werte einer Zeile ohne Spaltentitel untereinander. Was sich dort nicht von selbst erklärt, bekommt seine Bezeichnung davor. */
const KLAR = new Set(['', 'Nr.', 'Pos.', 'Beleg', 'Kunde', 'Datum', 'Wann', 'Wer', 'Ort', 'Telefon', 'E-Mail', 'Vorgang', 'Grund', 'Einheit', 'Verrechnung', 'Phase', 'Stand']), spk = s => s.k || (KLAR.has(s.t) ? '' : 'l');
export const tabelle = (spalten, zeilen, o = {}) => !zeilen.length ? leer(o.leer || 'Noch nichts erfasst.', o.leerZusatz) : `<table class="tab ${o.k || ''}"><thead><tr>${spalten.map(s => `<th class="${s.k || ''}">${esc(s.t)}</th>`).join('')}</tr></thead><tbody>${zeilen.map(x => { const z = o.ziel && o.ziel(x); return `<tr${z ? ` data-ziel="${esc(z)}" tabindex="0"` : ''}${o.tu ? ` data-tu="${o.tu}" data-id="${esc(x.id)}" tabindex="0"` : ''} class="${z || o.tu ? 'geht' : ''} ${o.zk ? o.zk(x) : ''}">${spalten.map(s => `<td class="${spk(s)}" data-t="${esc(s.t)}">${s.f(x)}</td>`).join('')}</tr>`; }).join('')}</tbody>${o.fuss ? `<tfoot>${o.fuss}</tfoot>` : ''}</table>`;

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
    d.addEventListener('submit', async ev => { ev.preventDefault(); const f = $('form', d), w = formular(f); if (!w) return; const b = $('[type=submit]', d); if (b) { b.disabled = true; b.dataset.laeuft = 1; }
      try { const r = o.fertig ? await o.fertig(w, f) : w; if (r === false) return; ergebnis = r === undefined ? w : r; d.close(); } catch(e) { console.error(e); meldung(e.message || 'Das hat nicht geklappt.', 'warn'); } finally { if (b) { b.disabled = false; delete b.dataset.laeuft; } } });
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
