/* Rahmen für das Raumaufmass: Seitenwechsel, Fenster, Meldungen und Speichern im Datenbereich des Betriebs. Das Aufmass selbst steht in raum.js. */
(function(){
'use strict';
if (!B1.nr) return B1.zurueck();
const G = window.GEMEINSAM, $ = s => document.querySelector(s), $$ = s => [...document.querySelectorAll(s)];
const esc = s => String(s == null ? '' : s).replace(/[&<>"]/g, c => ({'&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;'}[c]));
const ls = {get(k){ try { return localStorage.getItem(k); } catch(e) { return null; } }, set(k, v){ try { v == null ? localStorage.removeItem(k) : localStorage.setItem(k, v); } catch(e) {} },
  json(k, sonst){ try { return JSON.parse(localStorage.getItem(k)) || sonst; } catch(e) { return sonst; } }};
const kurz = iso => iso ? new Date(iso).toLocaleString('de-CH', {day: '2-digit', month: '2-digit', hour: '2-digit', minute: '2-digit'}) : '';
const verbunden = () => !!(G.token() && G.repo());
const warte = ms => new Promise(ok => setTimeout(ok, ms));

// ---------- Meldung und Fenster ----------
let mt = 0;
function toast(t){ let m = $('#meldung'); if (!m) { m = document.createElement('div'); m.id = 'meldung'; m.setAttribute('role', 'status'); document.body.appendChild(m); } m.textContent = t; m.hidden = false; clearTimeout(mt); mt = setTimeout(() => { m.hidden = true; }, 4200); }
let fen = null;
function modal(html){ modalZu(); fen = document.createElement('dialog'); fen.className = 'fenster'; fen.innerHTML = html; document.body.appendChild(fen); fen.addEventListener('close', () => { if (fen) { fen.remove(); fen = null; } }); fen.showModal(); const e = fen.querySelector('input,select,textarea'); if (e) e.focus(); }
function modalZu(){ if (fen) { const f = fen; fen = null; f.close(); f.remove(); } }

// ---------- Speichern ----------
async function schreibenGemischt(pfad, daten, mische, text){
  for (let v = 0; ; v++) {
    const f = await G.holeJson(pfad), neu = mische(f.d, daten);
    try { await G.schreibe(pfad, G.b64enc(JSON.stringify(neu, null, 1)), f.sha, text); return neu; }
    catch(e) { if ((e.status !== 409 && e.status !== 422) || v > 4) throw e; await warte(400 * (v + 1)); }
  }
}
const b64 = blob => new Promise((ok, nein) => { const r = new FileReader(); r.onload = () => ok(String(r.result).split(',')[1] || ''); r.onerror = () => nein(r.error); r.readAsDataURL(blob); });
async function dateiSchreiben(pfad, blob, text){ try { await G.schreibe(pfad, await b64(blob), null, text); } catch(e) { if (e.status !== 422 && e.status !== 409) throw e; } }   // schon vorhanden
async function fotoUrl(pfad){ if (!verbunden()) throw new Error('nicht auf diesem Gerät'); const r = await fetch(G.API + G.pfad(pfad) + '?ref=' + G.BRANCH, {headers: {Authorization: 'Bearer ' + G.token(), Accept: 'application/vnd.github.raw'}}); if (!r.ok) throw new Error(String(r.status)); return URL.createObjectURL(await r.blob()); }
async function bildVerkleinern(datei, max, typ, q){ const b = await createImageBitmap(datei, {imageOrientation: 'from-image'}), k = Math.min(1, max / Math.max(b.width, b.height)), c = document.createElement('canvas'); c.width = Math.round(b.width * k); c.height = Math.round(b.height * k); c.getContext('2d').drawImage(b, 0, 0, c.width, c.height); return {blob: await new Promise(ok => c.toBlob(ok, typ, q)), b: c.width, h: c.height}; }

// ---------- Seitenwechsel ----------
const E = {seiten: {}, aktionen: {zu: modalZu}, formulare: {}, eingaben: [], aenderungen: []};
const teile = () => location.hash.replace(/^#\/?/, '').split('/').map(decodeURIComponent);
let gezeigt = '';
function render(){
  const [seite, nr, raum] = teile(); if (seite !== 'raum' || nr !== B1.nr) { location.replace('#/raum/' + encodeURIComponent(B1.nr)); return; }
  const y = scrollY, gleich = gezeigt === location.hash; E.seiten.raum([nr, raum]); scrollTo(0, gleich ? y : 0); gezeigt = location.hash;
}
function kopf(ueber, titel, knoepfe, pfad, meta){
  const imRaum = !!teile()[2], n = B1.nr;
  return `<div class="top"><a class="btn icon" href="${imRaum ? '#/raum/' + esc(encodeURIComponent(n)) : esc(B1.ziel)}" aria-label="${imRaum ? 'Alle Räume' : 'Zurück zum Auftrag'}">‹</a><h1>${titel}<small>Raumaufmass · Auftrag ${esc(n)}</small></h1></div>
    ${knoepfe || meta ? `<div class="r-kopf">${meta ? `<p class="hint">${meta}</p>` : ''}${knoepfe ? `<div class="zeile">${knoepfe}</div>` : ''}</div>` : ''}`;
}
const H = {$, $$, esc, ls, mz: (n, ein, viele) => (n || 0) + ' ' + (n === 1 ? ein : viele), toast, modal, modalZu, kurz, jetztIso: () => new Date().toISOString(), neueId: () => Date.now().toString(36) + Math.random().toString(36).slice(2, 6), PFEIL: '›',
  render, seitenkopf: kopf, keinRepoHinweis: () => '', repoBereit: verbunden, kontrolleSchreiben: schreibenGemischt, dateiSchreiben, fotoUrl, bildVerkleinern,
  auftrag: nr => { const a = B1.auftrag(nr), i = (ls.json('raum-index', {auftraege: []}).auftraege || []).find(x => x.nr === nr) || {}; return {titel: a.titel || i.titel || '', kunde: a.kunde || i.kunde || ''}; },
  auftraege: () => [], firma: () => Object.assign({name: '', adresse: '', akzent: '#0F5A66', logo: ''}, B1.info.firma), logoVon: f => f.logo || '',
  W: () => ({holeKontrolle: async p => { if (!verbunden()) throw new Error('nur auf diesem Gerät'); return G.holeJson(p); }, speichereUeb(){}})};
window.RAHMEN = {h: H, erweitern(o){ Object.assign(E.seiten, o.seiten); Object.assign(E.aktionen, o.aktionen); Object.assign(E.formulare, o.formulare); E.eingaben.push(...o.eingaben || []); E.aenderungen.push(...o.aenderungen || []); (o.laden || []).forEach(f => f()); setTimeout(render, 0); }};
document.addEventListener('click', ev => { const el = ev.target.closest('[data-a]'); if (el && E.aktionen[el.dataset.a]) { E.aktionen[el.dataset.a](el, ev); } });
document.addEventListener('submit', ev => { const f = ev.target; if (E.formulare[f.dataset.form]) { ev.preventDefault(); E.formulare[f.dataset.form](f, ev); } });
document.addEventListener('input', ev => E.eingaben.forEach(f => f(ev)));
document.addEventListener('change', ev => E.aenderungen.forEach(f => f(ev)));
addEventListener('hashchange', render);
})();
