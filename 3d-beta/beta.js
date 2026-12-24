/* Beta-Oberfläche der 3D-Werkstatt (Wunsch Mathias 29.11.2026, Etappe 1)
   Wird von index.html nur nach Anmeldung mit dem Beta-Passwort geladen (BETA.start(WERKSTATT)); Planung und Werkstatt behalten die alte Seite.
   Nutzt die Funktionen der Übersicht (Aufträge laden, Upload DWG + STK, Archiv, Scanner) über die Schnittstelle W.
   Eigene Daten im privaten Repo, Branch «kontrolle» (gleiches Muster wie Tür-/Planaufmass, Zusammenführen nach «zeit»):
     tickets/tickets.json        Tickets {v, tickets: {id: {...}}}, Fotos unter tickets/fotos/<id>-<n>.jpg
     verwaltung/firma.json       Firma, Adresse, Akzentfarbe, Logos (Data-URL, max. 600 px)
     verwaltung/rechte.json      Gruppen × Module (gespeichert, steuert noch nichts – wirkt mit den persönlichen Logins)
   Phase und Projektleitung je Auftrag stehen in uebersicht/auftraege.json (Felder phase, pl) – die alte Seite ignoriert sie. */
(function(){
'use strict';
const API = 'https://api.github.com';
let W = null, root = null, letzteRoute = null, fernGeladen = false, nachModal = false;
const $ = (s, el = document) => el.querySelector(s);
const $$ = (s, el = document) => [...el.querySelectorAll(s)];
const esc = s => String(s ?? '').replace(/[&<>"']/g, c => ({'&':'&amp;','<':'&lt;','>':'&gt;','"':'&quot;',"'":'&#39;'}[c]));
const PFEIL = '<svg width="26" height="10" viewBox="0 0 26 10" aria-hidden="true"><path d="M0 5h24M20 1l4 4-4 4" fill="none" stroke="currentColor" stroke-width="1.3"/></svg>';
const ls = {
  get(k){ try { return localStorage.getItem(k); } catch(e){ return null; } },
  set(k, v){ try { v == null ? localStorage.removeItem(k) : localStorage.setItem(k, v); } catch(e){} },
  json(k, d){ try { const v = JSON.parse(localStorage.getItem(k) || 'null'); return v == null ? d : v; } catch(e){ return d; } },
};
const jetztIso = () => new Date().toISOString();
const mz = (n, eins, mehr) => `${n ?? 0} ${+(n ?? 0) === 1 ? eins : mehr}`;     // 1 Raum, 2 Räume
const neueId = () => Date.now().toString(36) + Math.random().toString(36).slice(2, 7);
function kurz(iso){
  if (!iso) return ''; const d = new Date(iso); if (isNaN(d)) return String(iso);
  const tag = d.toDateString() === new Date().toDateString() ? 'heute' : d.toLocaleDateString('de-CH', {day:'2-digit', month:'2-digit', year:'2-digit'});
  return tag + ' ' + d.toLocaleTimeString('de-CH', {hour:'2-digit', minute:'2-digit'});
}
const repoBereit = () => { const s = W.S(); return !!(s.token && s.repo); };
const DEMO = /\/3d-demo\//.test(location.pathname);       // Demo …/3d-demo/ (12.12.): wie Beta, aber eigene erfundene Daten (Branch demo-kontrolle)
const DBRANCH = DEMO ? 'demo-kontrolle' : 'kontrolle', ZW = p => (DEMO ? 'demo-' : '') + p;
const BETA_SEITE = DEMO || /\/3d-beta\//.test(location.pathname);   // separate Testumgebung …/3d-beta/ (Branch «beta»)
// Erweiterungsmodule (beta-raum.js, beta-cnc.js) melden Seiten, Aktionen, Formulare, Navigation und Karten der Auftragsseite an
const MODULDATEIEN = ['beta-raum.js', 'beta-cnc.js', 'beta-aufgaben.js', 'beta-planung.js', 'beta-kunde.js', 'beta-kalkulation.js', 'beta-zeit.js', 'beta-adressen.js', 'beta-suche.js'];
const ERW = {seiten:{}, aktionen:{}, formulare:{}, eingaben:[], aenderungen:[], nav:[], auftragKarten:[], kacheln:[], auftragSeite:[], aufmassZeilen:[], chips:[], laden:[], inhalt:[], hat:{}, daten:{}};
function toast(t){ const el = $('#b-toast'); if (!el) return; el.textContent = t; el.classList.add('an'); clearTimeout(toast.z); toast.z = setTimeout(() => el.classList.remove('an'), 3500); }
function modal(html){ const m = $('#b-modal'); m.innerHTML = '<div class="modal-box">' + html + '</div>'; m.classList.add('offen'); const f = $('input:not([type=radio]):not([type=checkbox]):not([type=file]),textarea,select', m); if (f) f.focus(); }
function modalZu(){ const m = $('#b-modal'); if (!m) return; m.classList.remove('offen'); m.innerHTML = ''; if (nachModal) { nachModal = false; zeichne(); } }
const modalOffen = () => $('#b-modal') && $('#b-modal').classList.contains('offen');

// ---------- Firma, Logo, helle/dunkle Ansicht ----------
const FIRMA_STANDARD = {name:'Schreinerei Schönmann AG', adresse:'Spinnereistrasse 4 · 8135 Langnau am Albis', akzent:'#8E7861', logoHell:'', logoDunkel:'', zeit:''};
const LOGO_DATEI = {hell:'logo-hell.png', dunkel:'logo-dunkel.png'};     // Standard-Logos (web/), leer = Standard
let FIRMA = Object.assign({}, FIRMA_STANDARD, ls.json('beta-firma', {}));
let THEMA = ls.get('beta-thema') || 'hell';
let ENTWURF = null;
const logoVon = (f, art) => f[art === 'dunkel' ? 'logoDunkel' : 'logoHell'] || LOGO_DATEI[art];
function hexRgb(h){ h = String(h || '#8E7861').replace('#', ''); if (h.length === 3) h = h.split('').map(c => c + c).join(''); const n = parseInt(h, 16) || 0; return [n >> 16 & 255, n >> 8 & 255, n & 255]; }
function mischen(a, b, t){ const x = hexRgb(a), y = hexRgb(b); return '#' + x.map((v, i) => Math.round(v + (y[i] - v) * t).toString(16).padStart(2, '0')).join(''); }
function firmaAnwenden(){
  const d = THEMA === 'dunkel', a = FIRMA.akzent || FIRMA_STANDARD.akzent, r = document.documentElement;
  r.dataset.bthema = THEMA;
  r.style.setProperty('--b-akzent', a);
  r.style.setProperty('--b-akzent-text', d ? mischen(a, '#ffffff', .38) : mischen(a, '#000000', .28));
  r.style.setProperty('--b-knopf', d ? a : mischen(a, '#000000', .15));
  r.style.setProperty('--b-linie2', d ? mischen(a, '#000000', .55) : mischen(a, '#ffffff', .58));
  const img = $('#b-logo'); if (img) img.src = logoVon(FIRMA, d ? 'dunkel' : 'hell');
  $$('[data-firma-name]').forEach(e => e.textContent = FIRMA.name);
  const t = $('#b-thema'); if (t) { t.textContent = d ? '☀' : '☾'; t.title = d ? 'Helle Ansicht' : 'Dunkle Ansicht'; }
  const m = document.querySelector('meta[name=theme-color]'); if (m) m.content = d ? '#000000' : '#ffffff';
}

// ---------- Speichern im Branch «kontrolle» ----------
async function kontrolleSchreiben(pfad, lokal, misch, nachricht){
  for (let v = 0; v < 4; v++) {
    try {
      const f = await W.holeKontrolle(pfad);
      const neu = misch(f.d, lokal);
      await W.gh('PUT', '/repos/' + W.S().repo + '/contents/' + pfad, {message:nachricht, content:W.b64utf8(JSON.stringify(neu, null, 1)), branch:DBRANCH, ...(f.sha ? {sha:f.sha} : {})});
      return neu;
    } catch(e){ if (v === 3) throw e; await W.sleep(1200 * (v + 1)); }
  }
}
const blobB64 = b => new Promise((ok, nein) => { const r = new FileReader(); r.onload = () => ok(String(r.result).split(',')[1] || ''); r.onerror = () => nein(r.error); r.readAsDataURL(b); });
async function dateiSchreiben(pfad, blob, nachricht){
  return W.gh('PUT', '/repos/' + W.S().repo + '/contents/' + pfad, {message:nachricht, content:await blobB64(blob), branch:DBRANCH});
}
const fotoCache = {};
async function fotoUrl(pfad){
  if (fotoCache[pfad]) return fotoCache[pfad];
  const s = W.S();
  const r = await fetch(`${API}/repos/${s.repo}/contents/${pfad}?ref=${DBRANCH}`, {headers:{Authorization:'Bearer ' + s.token, Accept:'application/vnd.github.raw'}});
  if (!r.ok) throw new Error('GitHub ' + r.status);
  return fotoCache[pfad] = URL.createObjectURL(await r.blob());
}
async function bildVerkleinern(datei, max, art, q){
  const url = URL.createObjectURL(datei);
  try {
    const img = await new Promise((ok, nein) => { const i = new Image(); i.onload = () => ok(i); i.onerror = () => nein(new Error('Bild nicht lesbar')); i.src = url; });
    const s = Math.min(1, max / Math.max(img.naturalWidth || 1, img.naturalHeight || 1));
    const c = document.createElement('canvas'); c.width = Math.max(1, Math.round(img.naturalWidth * s)); c.height = Math.max(1, Math.round(img.naturalHeight * s));
    c.getContext('2d').drawImage(img, 0, 0, c.width, c.height);
    return {img, c, blob:await new Promise(ok => c.toBlob(ok, art || 'image/jpeg', q || .82))};
  } finally { URL.revokeObjectURL(url); }
}

// ---------- Daten aus der Übersicht ----------
const PHASEN = ['Planung','Produktion','Montage','Verrechnen','Abgeschlossen'];
// Phasen neu seit 03.12. (Wunsch Mathias: + Montage, Verrechnen; Aufmass gehört zur Planung, Kunde entfällt). Gespeichert im Feld `ph` (Index in PHASEN);
// `phase` (alte Nummern 0 Aufmass, 1 Planung, 2 Kunde, 3 Produktion, 4 Abgeschlossen) wird mitgeschrieben, damit ältere Geräte/Seiten weiter passen.
const PH_ALT = [0, 0, 0, 1, 4], PH_ZURUECK = [1, 3, 3, 3, 4];
function phWert(r){
  if (!r) return null;
  if (r.ph != null && r.ph !== '') return Math.max(0, Math.min(4, +r.ph || 0));
  if (r.phase != null && r.phase !== '') return PH_ALT[Math.max(0, Math.min(4, +r.phase || 0))];
  return null;
}
const phSetzen = i => ({ph:i, phase:PH_ZURUECK[i]});
// Werkstatt (persönlicher Login, Gruppe werkstatt) sieht nur Aufträge in Produktion (Wunsch Mathias 03.12.)
const PRODUKTION = 1;
const nurProduktion = () => { const i = ICH(); return !!(i && !i.not && i.gruppe === 'werkstatt'); };
// Ohne Upload-Schlüssel kennt das Gerät die Phasen nicht → veröffentlichte Liste aus archiv.json (Workflow, verschlüsselt); fehlt sie, kein Filter.
function inProduktion(a){
  if (a.archiv) return false;
  const liste = !W.S().token && W.produktion ? W.produktion() : null;
  if (!W.S().token) return !liste || liste.includes(String(a.nr)) || (a.pos || []).some(q => liste.includes(String(q.key)));
  return (a.pos || []).length ? a.pos.some(q => posPhase(q) === PRODUKTION) : phase(a) === PRODUKTION;
}
const sichtbar = liste => nurProduktion() ? liste.filter(inProduktion) : liste;
// ---------- Positionen (Wunsch Mathias 30.11.: je Auftrag mehrere Möbel/Räume mit eigener 3D-Ansicht, Plänen, CNC-Check, Aufmass und Phase) ----------
// Gespeichert in uebersicht/auftraege.json: auftraege[nr].pos = {id: {id, nr, titel, phase, schluessel, zu, erstellt, zeit, weg}}, auftraege[nr].zu.
// Jede Position hat einen Schlüssel «<Auftrag>-<Pos.>» (z. B. 26399-2): 3D-Ansicht und Pläne liegen auf Pages unter diesem Schlüssel.
// Nachträglich zuordnen (Wunsch Mathias 30.11.): 3D und Pläne ziehen um (neuer Link, Workflow), Tür-/Plan-/Raumaufmass und CNC werden nur
// umgehängt: pos.zu[art] = Schlüssel, unter dem die Daten liegen (auftraege[nr].zu für «Ohne Position»). So gehen keine Gerätedaten verloren.
const ARTEN = {'3d':'3D-Ansicht', tu:'Türaufmass', pa:'Planaufmass', ra:'Raumaufmass', cnc:'CNC-Check', plan:'Plan'};
const UMHAENGEN = ['tu', 'pa', 'ra', 'cnc'];   // Verweis statt Umzug
const posListe = a => Object.values((a && a.m && a.m.pos) || {}).filter(p => p && !p.weg)
  .sort((x, y) => String(x.nr).localeCompare(String(y.nr), 'de', {numeric:true}));
const posSchluessel = (nr, p) => p.schluessel || `${nr}-${p.nr}`;
const hatInhalt = d => !!(d && (d.job || d.run || d.tu || d.pa || d.ra || ((PLAENE[d.nr] || {}).liste || []).length || (ERW.inhalt || []).some(fn => fn(d))));
function phase(a){
  const ps = a && a.pos && a.pos.length ? a.pos : null;
  if (ps) return Math.min(...ps.map(p => posPhase(p)));
  const w = phWert(a.m); if (w != null) return w;
  return a.archiv ? 4 : laut(a.nr);
}
function posPhase(p){ const w = phWert(p); return w == null ? laut(p.key) : w; }
// Gerät ohne Upload-Schlüssel: Phase nur aus der veröffentlichten Werkstatt-Liste bekannt (in Produktion oder nicht)
function laut(key){ const l = W && !W.S().token && W.produktion ? W.produktion() : null; return l && key != null && l.includes(String(key)) ? PRODUKTION : 0; }
// Aufträge der Übersicht + Positionen: Einträge unter Schlüsseln eines Auftrags («<nr>-…», Positions- und Zuordnungs-Schlüssel) werden ihm
// zugeordnet und nicht als eigener Auftrag gezeigt. a.pos[] = {…, key, daten}, a.ohne = Daten «Ohne Position», a.frei = nicht zugeordnete Inhalte.
function auftraege(){
  const roh = W.alleAuftraege(), nachNr = new Map(roh.map(a => [a.nr, a])), gehoert = new Map();
  roh.forEach(a => { if (!a.m) return;
    const ks = [...Object.values(a.m.pos || {}).filter(Boolean).flatMap(p => [posSchluessel(a.nr, p), ...Object.values(p.zu || {})]), ...Object.values(a.m.zu || {})];
    ks.forEach(k => { if (k && k !== a.nr) gehoert.set(k, a.nr); }); });
  roh.forEach(a => { if (gehoert.has(a.nr)) return; const v = roh.find(o => o.m && o.nr !== a.nr && String(a.nr).startsWith(o.nr + '-')); if (v) gehoert.set(a.nr, v.nr); });
  return roh.filter(a => !gehoert.has(a.nr)).map(a => aufbereiten(a, nachNr, [...gehoert].filter(([, n]) => n === a.nr).map(([k]) => k)));
}
function aufbereiten(a, nachNr, fremde){
  const e = k => nachNr.get(k) || {nr:k};
  const hat = (k, t) => t === '3d' ? !!e(k).job : (ERW.hat[t] ? ERW.hat[t](k) : !!e(k)[t]);
  const keysVon = (eigen, zu) => Object.fromEntries(UMHAENGEN.map(t => [t, (zu && zu[t]) || eigen]));
  const daten = (eigen, keys, titel) => ({nr:eigen, titel, kunde:a.kunde, job:e(eigen).job, run:e(eigen).run, tu:e(keys.tu).tu, pa:e(keys.pa).pa, ra:e(keys.ra).ra, keys});
  const pos = posListe(a).map(p => { const k = posSchluessel(a.nr, p), keys = keysVon(k, p.zu); return Object.assign({}, p, {key:k, keys, daten:daten(k, keys, posTitel(a, p))}); });
  const keysO = keysVon(a.nr, a.m && a.m.zu);
  const ohne = Object.assign(daten(a.nr, keysO, a.titel), {ohne:true});
  // nicht zugeordnet: Inhalt unter einem Schlüssel des Auftrags, den keine Position (und nicht «Ohne Position») hält
  const alle = [...new Set([a.nr, ...fremde, ...pos.map(p => p.key)])], frei = [];
  alle.forEach(k => ['3d', ...UMHAENGEN].forEach(t => {
    if (!hat(k, t)) return;
    const gehalten = t === '3d' ? (k === a.nr || pos.some(p => p.key === k)) : (keysO[t] === k || pos.some(p => p.keys[t] === k));
    if (!gehalten) frei.push({key:k, typ:t});
  }));
  if (pos.length) Object.assign(a, {pos, ohne, frei, keys:keysO});
  else Object.assign(a, {pos, ohne, frei, keys:keysO, tu:ohne.tu, pa:ohne.pa, ra:ohne.ra});
  a.alleKeys = alle;
  return a;
}
const posTitel = (a, p) => `${a.titel || 'Auftrag ' + a.nr} · Pos. ${p.nr}${p.titel ? ' ' + p.titel : ''}`;
// Auftrag oder Position (Schlüssel) nachschlagen – Module (Raum, CNC) bekommen so auch für Positionen und zugeordnete Schlüssel Titel und Kunde
function auftrag(nr){
  const liste = auftraege(), a = liste.find(x => x.nr === nr);
  if (a) return a;
  for (const x of liste) {
    const p = (x.pos || []).find(q => q.key === nr) || (x.pos || []).find(q => Object.values(q.keys || {}).includes(nr));
    if (p) return Object.assign({}, p.daten, {nr, position:p, auftrag:x});
    if ((x.alleKeys || []).includes(nr)) return Object.assign({nr, titel:x.titel, kunde:x.kunde, auftrag:x});
  }
  return {nr, titel:'', kunde:''};
}
function neuePosNr(a){ const n = (a.pos || []).map(p => parseInt(p.nr, 10)).filter(x => !isNaN(x)); return String((n.length ? Math.max(...n) : 0) + 1); }
// Positionen speichern: ganzer Positions-Satz des Auftrags (Zusammenführen je Position nach «zeit» in index.html uebMischen)
function posSpeichern(a, p){
  const alle = Object.assign({}, (a.m && a.m.pos) || {});
  alle[p.id] = Object.assign({}, alle[p.id], p, {zeit:jetztIso()});
  W.speichereUeb(a.nr, {pos:alle, titel:a.titel, kunde:a.kunde});
}
// Halter = Position (id) oder «Ohne Position» ('_'); eigener Schlüssel und Schlüssel je Art
const halterListe = a => [{id:'_', name:'Ohne Position', key:a.nr, keys:a.keys || {}}, ...(a.pos || []).map(p => ({id:p.id, name:`Pos. ${p.nr}${p.titel ? ' ' + p.titel : ''}`, key:p.key, keys:p.keys}))];
const halterVon = (a, typ, key) => typ === '3d' || typ === 'plan' ? halterListe(a).find(h => h.key === key) : halterListe(a).find(h => h.keys[typ] === key);
// Verweis-Art (Aufmass, CNC) umhängen: Ziel bekommt den Schlüssel; der bisherige Halter bekommt den bisherigen Schlüssel des Ziels (Tausch)
function umhaengen(a, typ, key, zielId){
  const posAll = posAlle(a, null), mzu = Object.assign({}, (a.m && a.m.zu) || {}), z = jetztIso();
  const eigen = id => id === '_' ? a.nr : posSchluessel(a.nr, posAll[id]);
  const eff = id => id === '_' ? (mzu[typ] || a.nr) : ((posAll[id].zu || {})[typ] || eigen(id));
  const setze = (id, k) => { if (id === '_') { if (k === a.nr) delete mzu[typ]; else mzu[typ] = k; return; }
    const p = posAll[id]; p.zu = Object.assign({}, p.zu); if (k === eigen(id)) delete p.zu[typ]; else p.zu[typ] = k; p.zeit = z; };
  const halter = halterVon(a, typ, key), bisher = eff(zielId);
  setze(zielId, key);
  if (halter && halter.id !== zielId) setze(halter.id, bisher);
  W.speichereUeb(a.nr, {pos:posAll, zu:mzu, titel:a.titel, kunde:a.kunde});
}
const pl = a => (a.m && a.m.pl) || '';
const ticketsZu = nr => alleTickets().filter(t => new RegExp('(^|\\D)' + String(nr).replace(/[.*+?^${}()|[\]\\]/g, '\\$&') + '(\\D|$)').test(t.bezug || ''));
const phasenHtml = p => `<span class="phasen" title="${PHASEN[p]}">${PHASEN.map((_, i) => `<i class="${i < p ? 'fertig' : i === p ? 'jetzt' : ''}"></i>`).join('')}</span>`;
function chipsAuftrag(a, mitLink){
  const c = [];
  if (a.run) c.push(a.run.status === 'completed' ? '<span class="bchip fehler">Fehler beim Erzeugen</span>' : '<span class="bchip pruefen">3D wird erzeugt …</span>');
  if (a.job) c.push(mitLink ? `<a class="bchip" href="${esc(encodeURIComponent(a.nr))}/">3D öffnen</a>` : '<span class="bchip akzent">3D</span>');
  if (a.pos && a.pos.length) { const n3d = a.pos.filter(q => q.daten && q.daten.job).length;
    c.push(`<span class="bchip" title="Positionen">${esc(mz(a.pos.length, 'Position', 'Positionen'))}${n3d ? ` · ${n3d}× 3D` : ''}</span>`); }
  if (a.pa) c.push(a.pa.fertig != null ? `<span class="bchip" title="Planaufmass: ${esc(a.pa.fertig)} von ${esc(mz(a.pa.blaetter, 'Blatt', 'Blättern'))} abgeschlossen">Plan ${esc(a.pa.fertig)}/${esc(a.pa.blaetter ?? 0)} fertig</span>`
    : `<span class="bchip" title="Planaufmass">Plan: ${esc(mz(a.pa.blaetter, 'Blatt', 'Blätter'))}</span>`);
  if (a.tu) c.push(`<span class="bchip" title="Türaufmass">${esc(mz(a.tu.anzahl, 'Türe', 'Türen'))}</span>`);
  ERW.chips.forEach(fn => { const h = fn(a); if (h) c.push(h); });
  return c.join('');
}
function seitenkopf(ueber, titel, rechts, brot, meta){
  return `<div class="seitenkopf"><div>${brot ? `<div class="brot">${brot}</div>` : ''}<div class="ueber">${ueber}</div><h1>${titel}</h1>${meta ? `<div class="meta">${meta}</div>` : ''}</div>${rechts ? `<div class="rechts">${rechts}</div>` : ''}</div>`;
}
const keinRepoHinweis = () => repoBereit() ? ablaufHinweis() : '<div class="hilfebox warn">Dieses Gerät ist noch nicht freigeschaltet – Speichern im Repo geht erst mit dem Upload-Schlüssel (Verwaltung → Gerät).</div>';
// Warnung vor Ablauf des Upload-Schlüssels (07.12.): Datum wird beim Freischalten bzw. unter Verwaltung → Gerät eingetragen
function ablaufHinweis(){
  const t = W.ablaufTage ? W.ablaufTage() : null; if (t == null || t > 14) return '';
  return `<div class="hilfebox warn">${t < 0 ? 'Der Freischalt-Schlüssel ist <b>abgelaufen</b>' : `Der Freischalt-Schlüssel läuft in <b>${t} Tag${t === 1 ? '' : 'en'}</b> ab`} – bei GitHub verlängern («Regenerate»), neu einfügen und das neue Datum unter <a href="#/verwaltung/geraet">Verwaltung → Gerät</a> eintragen.</div>`;
}

// ---------- Aufbau, Navigation, Router ----------
// Ticket #5 (07.12.): Aufmass und CNC-Check keine Menüpunkte mehr – nur noch im Auftrag. Ticket #3: Tickets nur für den Admin im Menü.
const NAV = [['', 'Übersicht'], ['auftraege', 'Aufträge'], ['tickets', 'Tickets'], ['verwaltung', 'Verwaltung']];
function aufbauen(){
  document.documentElement.classList.add('beta');
  if (!$('#b-schriften')) document.head.insertAdjacentHTML('beforeend', '<link id="b-schriften" rel="stylesheet" href="https://fonts.googleapis.com/css2?family=Khand:wght@400;500;600&family=Roboto:wght@300;400;500;700&display=swap">');
  root = document.createElement('div'); root.id = 'beta';
  root.innerHTML = `
  <header id="b-kopf">
    <a class="logo" href="#/" aria-label="Zur Übersicht"><img id="b-logo" alt="Firmenlogo">${BETA_SEITE ? `<span class="marke">${DEMO ? 'DEMO' : 'BETA'}</span>` : ''}</a>
    <nav id="b-nav" aria-label="Hauptnavigation"></nav>
    <div class="rechts">
      <button class="such-knopf" id="b-suche" type="button" data-a="suche-auf" aria-label="Alles durchsuchen" title="Alles durchsuchen (Ctrl+K)"><svg viewBox="0 0 24 24" aria-hidden="true"><circle cx="10.5" cy="10.5" r="6.5"/><path d="M15.5 15.5L21 21"/></svg><span>Suchen</span></button>
      <button class="icon-knopf" id="b-thema" type="button" data-a="thema" aria-label="Helle oder dunkle Ansicht">☾</button>
      <span class="klein matt" id="b-wer"></span><button class="textknopf" id="b-abmelden" type="button" data-a="abmelden">Abmelden</button>
      <button class="icon-knopf" id="b-burger" type="button" data-a="menu" aria-label="Menü">☰</button>
    </div>
  </header>
  <main id="b-app"></main>
  <footer id="b-fuss"><span>© ${new Date().getFullYear()} <span data-firma-name></span> · 3D-Werkstatt</span><span>${DEMO ? 'Demo – erfundene Daten · <button class="textknopf" type="button" data-a="beta-sync">Demo-Seite neu schreiben</button> · ' : BETA_SEITE ? 'Testumgebung (Beta) – Daten wie Produktion · <button class="textknopf" type="button" data-a="beta-sync">Beta-Daten aktualisieren</button> · ' : ''}<button class="textknopf" type="button" data-a="abmelden">Abmelden</button></span></footer>
  <button class="knopf ticket-knopf" type="button" data-a="ticket-neu" aria-label="Ticket melden" title="Fehler oder Wunsch melden"><b>!</b><span class="tk-t">Ticket melden</span></button>
  <div id="b-modal" role="dialog" aria-modal="true"></div>
  <div id="b-toast" role="status" aria-live="polite"></div>`;
  document.body.appendChild(root);
  root.addEventListener('click', klick);
  root.addEventListener('submit', absenden);
  root.addEventListener('input', eingabe);
  root.addEventListener('change', aenderung);
  root.addEventListener('keydown', ev => { if (ev.key !== 'Escape') return; if (modalOffen()) modalZu(); else navMehrZu(); });
  document.addEventListener('click', ev => { if (!ev.target.closest || !ev.target.closest('.nav-mehr')) navMehrZu(); });
}
function navListe(){
  // Modul-Einträge nach ihrem Vorgänger einfügen; Reihenfolge des Ladens egal (z. B. Planung nach Aufgaben)
  const n = NAV.slice(), offen = ERW.nav.slice();
  for (let runde = 0; offen.length && runde < 5; runde++) for (const e of offen.slice()) { const i = n.findIndex(x => x[0] === e[2]); if (i < 0 && runde < 4) continue;
    n.splice(i < 0 ? n.length : i + 1, 0, [e[0], e[1], e[3]]); offen.splice(offen.indexOf(e), 1); }
  const erlaubt = n.filter(([r]) => (!SEITE_MODUL.hasOwnProperty(r) || recht(SEITE_MODUL[r]) >= 1) && (r !== 'tickets' || ticketsSehen()));
  if (recht('verwaltung') < 1) erlaubt.push(['verwaltung/geraet', 'Gerät']);
  return erlaubt;
}
function navZeichnen(name){
  const offen = alleTickets().filter(t => AKTIV.includes(t.status)).length;
  const zahl = (r, f) => { const z = r === 'tickets' ? offen : f ? (() => { try { return f(); } catch(e){ return 0; } })() : 0; return z ? `<span class="zahl">${z}</span>` : ''; };
  const l = navListe(), bund = gebuendelt(), istAn = r => r === name || r.split('/')[0] === name || (name === 'auftrag' && r === 'auftraege') || (zeitReiter() && r === 'planung' && name === 'zeit');
  const a = ([r, t, f], kl) => `<a href="#/${r}" class="${istAn(r) ? 'an' : ''}${kl || ''}">${typeof t === 'function' ? t() : t}${zahl(r, f)}</a>`;
  const rest = bund ? l.filter(([r]) => NAV_MEHR.includes(r)) : [], haupt = l.filter(e => !rest.includes(e));
  const offenZahl = rest.some(([r]) => r === 'tickets') ? zahl('tickets') : '';
  $('#b-nav').innerHTML = haupt.map(e => a(e, zeitReiter() && e[0] === 'zeit' ? ' nur-schmal' : '')).join('')
    + (rest.length ? `<div class="nav-mehr"><button type="button" data-a="nav-mehr" aria-expanded="false" aria-controls="b-nav-mehr" class="${rest.some(([r]) => istAn(r)) ? 'an' : ''}">Mehr${offenZahl} <span aria-hidden="true">▾</span></button><div id="b-nav-mehr">${rest.map(e => a(e)).join('')}</div></div>` : '')
    + '<a href="#/" class="nur-menue" data-a="abmelden">Abmelden</a>';
}
// Menü bündeln (24.12., Wunsch Mathias): ab 7 Einträgen Übersicht · Aufträge · Aufgaben · Planung (mit Reiter Zeit) · Mehr; Werkstatt mit wenigen Einträgen bleibt flach.
const NAV_MEHR = ['kalkulation', 'adressen', 'tickets', 'verwaltung', 'verwaltung/geraet'];
const gebuendelt = () => navListe().length > 6;
const zeitReiter = () => gebuendelt() && recht('planung') >= 2;   // Werkstatt stempelt täglich → «Zeit» bleibt direkt im Menü
const navMehrZu = () => { const b = $('#b-nav .nav-mehr button'); if (b) { b.setAttribute('aria-expanded', 'false'); b.parentNode.classList.remove('offen'); } };
// Reiter Planung | Zeit oben auf beiden Seiten, solange «Zeit» nicht selbst im Menü steht
function planungReiter(name){
  const l = navListe(), z = l.find(e => e[0] === 'zeit'), p = l.find(e => e[0] === 'planung'); if (!zeitReiter() || !z || !p) return '';
  let n = 0; try { n = z[2] ? z[2]() : 0; } catch(e){}
  return `<nav class="b-reiter" aria-label="Planung und Zeit"><a href="#/planung" class="${name === 'planung' ? 'an' : ''}">Einplanen</a><a href="#/zeit" class="${name === 'zeit' ? 'an' : ''}">Zeiterfassung${n ? ` <span class="sehrklein">(${n} läuft)</span>` : ''}</a></nav>`;
}
function aktuell(){
  const h = location.hash;
  if (!h.startsWith('#/')) return {name:'', args:[], q:new URLSearchParams()};
  const [p, q] = h.slice(2).split('?');
  const t = p.split('/').filter(Boolean).map(x => { try { return decodeURIComponent(x); } catch(e){ return x; } });
  return {name:t[0] || '', args:t.slice(1), q:new URLSearchParams(q || '')};
}
const SEITEN = {'':seiteUebersicht, auftraege:seiteAuftraege, auftrag:seiteAuftrag, aufmass:seiteAufmass, tickets:seiteTickets, verwaltung:seiteVerwaltung};
function uploadParken(){ const up = document.getElementById('upload'), ab = document.getElementById('ablage'); if (up && ab && root && root.contains(up)) ab.appendChild(up); }
function render(neu){
  if (!root) return;
  const r = aktuell(); if (!(r.name in SEITEN) && !ERW.seiten[r.name]) r.name = '';
  uploadParken();
  $('#b-nav').classList.remove('offen');
  navZeichnen(r.name);
  if (r.name === 'tickets' && !ticketsSehen()) {   // Ticket #3: melden ja, sehen nur Admin
    const q = r.q; history.replaceState(null, '', '#/'); letzteRoute = '#/'; render(false);
    if (r.args[0] === 'neu') ticketFormular({bezug:q.get('bezug') || '', bereich:q.get('bereich') || '', typ:q.get('typ') || 'fehler', prio:q.get('prio') || ''});
    return;
  }
  const m = SEITE_MODUL[r.name], frei = r.name === 'verwaltung' && (r.args[0] === 'geraet' || recht('verwaltung') < 1);
  if (m && recht(m) < 1 && !frei) { if (r.name === '' && navListe()[0]) { location.replace('#/' + navListe()[0][0]); return; } keinZugriff(); }
  else (SEITEN[r.name] || ERW.seiten[r.name])(r.args, r.q);
  firmaAnwenden(); rechteAnwenden();
  if (neu) window.scrollTo(0, 0);
}
function route(){ modalZu(); const k = location.hash; render(k !== letzteRoute); letzteRoute = k; }
// Neu zeichnen, wenn die Übersicht neue Daten hat – nicht während einer Eingabe oder bei offenem Fenster
function zeichne(){
  if (!root) return;
  if (repoBereit() && !fernGeladen) fernLaden();
  if (modalOffen()) { nachModal = true; return; }
  const ae = document.activeElement;
  if (ae && root.contains(ae) && /^(INPUT|TEXTAREA|SELECT)$/.test(ae.tagName) && !(ae.closest && ae.closest('#upload'))) return;
  render(false);
}
async function fernLaden(){
  fernGeladen = true;
  await Promise.all([
    W.holeKontrolle(T_PFAD).then(f => { if (f.d) { TICKETS = ticketsMischen(f.d, TICKETS); ls.set('beta-tickets', JSON.stringify(TICKETS)); } }).catch(() => {}),
    W.holeKontrolle('verwaltung/firma.json').then(f => { if (f.d && String(f.d.zeit || '') > String(FIRMA.zeit || '')) { FIRMA = Object.assign({}, FIRMA_STANDARD, f.d); ls.set('beta-firma', JSON.stringify(FIRMA)); } }).catch(() => {}),
    W.holeKontrolle(B_PFAD).then(f => { if (f.d) { BENUTZER = benutzerMischen(f.d, BENUTZER); ls.set('beta-benutzer', JSON.stringify(BENUTZER)); } }).catch(() => {}),
    W.holeKontrolle('verwaltung/rechte.json').then(f => { if (f.d && String(f.d.zeit || '') > String(RECHTE.zeit || '')) { RECHTE = f.d; ls.set('beta-rechte', JSON.stringify(RECHTE)); } }).catch(() => {}),
    matLaden(),
    ...ERW.laden.map(fn => Promise.resolve().then(fn).catch(() => {})),
  ]);
  zeichne();
}

// ====================================================================
// Seiten
// ====================================================================

// ---------- Übersicht: nur aktuelle Aufträge ----------
let SUCHE = {uebersicht:'', auftraege:'', tickets:''};
// ---------- Übersicht «Mein Tag» (07.12.2026, Wunsch Mathias) ----------
// Kopf (Meine/Alle, Suche auch im Archiv), 4 Zahlen, «Heute und diese Woche» (Aufgaben A/B) + Tickets, Aufträge als Kanban je Phase:
// je Spalte die wichtigsten als Karte (rot → Montagetermin → ★ → zuletzt geändert), Rest einzeilig, ab 3 Zeilen zugeklappt.
// Phase per Ziehen (PC). Sterne je Person (m.stern[id]). Werkstatt: nur Liste «in Produktion mit 3D».
const UEB_KARTEN = 4, UEB_ZEILEN = 3, UEB_SPALTEN = [0, 1, 2, 3];
let UEB_OFFEN = {};
// Meine/Alle je Person merken (07.12.: vorher je Gerät → Projektleiter-Login übernahm «Alle» vom Admin); nur Admin kann umschalten
const uebWerKey = () => 'beta-ueb-wer-' + sternId();
const heuteIso = () => { const d = new Date(); return `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, '0')}-${String(d.getDate()).padStart(2, '0')}`; };
const tagKurz = f => { if (!f) return ''; const [j, m, t] = f.split('-'); return `${+t}.${+m}.${j !== String(new Date().getFullYear()) ? j.slice(2) : ''}`; };
const ichNamen = () => { const i = ICH(); return [i && !i.not && i.kuerzel, i && !i.not && i.name, ls.get('kuerzel'), ls.get('beta-name')].filter(Boolean).map(x => String(x).toLowerCase()); };
const istMein = a => { const p = pl(a).toLowerCase(); return !!p && ichNamen().includes(p); };
const sternId = () => { const i = ICH(); return (i && i.id) || 'ich'; };
// Ordner auf dem Server (09.12., Beispiel Mathias: …\\Daten\\822\\26561\\26561.01\\U_1): Pfad aus der Vorlage in Verwaltung → Firma,
// Browser dürfen UNC-Pfade nicht öffnen → Knopf kopiert den Pfad (im Explorer in die Adresszeile einfügen)
const nasPfad = (nr, pos) => { const v = String(FIRMA.nasPfad || '').trim(); if (!v || !nr) return '';
  let p = v.replace(/\{nr\}/g, nr); if (pos != null) { const pp = /^\d+$/.test(String(pos)) ? String(pos).padStart(2, '0') : String(pos);
    p = /\{pos\}/.test(v) ? p.replace(/\{pos\}/g, pp) : p.replace(/[\\/]+$/, '') + '\\' + nr + '.' + pp; } else p = p.replace(/[\\/]*\{pos\}.*$/, '');
  return p; };
const nasKnopf = (nr, pos, text) => { const p = nasPfad(nr, pos); return p ? `<button class="knopf leer" type="button" data-a="nas-kopieren" data-wert="${esc(p)}" title="${esc(p)}">📁 ${text}</button>` : ''; };
// Stern auch im Kopf der Auftragsseite (Wunsch Mathias 07.12.)
const sternKnopf = a => { const s = hatStern(a); return `<button class="knopf leer ub-sternknopf${s ? ' an' : ''}" type="button" data-a="stern" data-nr="${esc(a.nr)}" aria-pressed="${s}" title="${s ? 'Nicht mehr anheften' : 'Für mich anheften – erscheint in der Übersicht weiter oben'}"><span aria-hidden="true">${s ? '★' : '☆'}</span> ${s ? 'Angeheftet' : 'Anheften'}</button>`; };
const hatStern = a => { const x = a.m && a.m.stern && a.m.stern[sternId()]; return !!x && x.an !== false; };
const montage = a => (a.m && a.m.mt) || '';
const istAdmin = () => { const i = ICH(); return !i || i.not || recht('verwaltung') >= 2; };
const uebWer = () => !istAdmin() ? 'meine' : (ls.get(uebWerKey()) || 'alle');
// Projektleitung sieht nur eigene Aufträge; fremde nur über die Suche (Wunsch Mathias 04.12./07.12.), bearbeiten darf sie sie trotzdem
const nurEigene = () => !istAdmin() && !nurProduktion();
const ticketsSehen = () => istAdmin() && recht('tickets') >= 1;
const aufgabenOffen = () => (ERW.daten.aufgaben ? ERW.daten.aufgaben() : []);
const meinName = () => { const i = ICH(); return (i && !i.not && i.name) || ls.get('beta-name') || ''; };
function auftragDringend(a){ return aufgabenOffen().some(t => t.nr === a.nr && t.wp === 'A'); }   // Tickets zählen nicht mehr (Ticket #3)
function uebRang(x, y){
  // ★ angeheftet zuoberst (11.12., Wunsch Mathias «markiert, aber nicht angepinnt»), dann rot (Aufgabe A) → Montagetermin
  const r = a => [hatStern(a) ? 0 : 1, auftragDringend(a) ? 0 : 1, montage(a) || '9999-99-99'];
  const rx = r(x), ry = r(y);
  return rx[0] - ry[0] || rx[1] - ry[1] || rx[2].localeCompare(ry[2]) || String((y.m && y.m.zeit) || '').localeCompare(String((x.m && x.m.zeit) || '')) || String(y.nr).localeCompare(String(x.nr), 'de', {numeric:true});
}
function montageText(a){
  const m = montage(a); if (!m) return '';
  const spaet = m < heuteIso() && phase(a) <= 2;
  return `<span class="${spaet ? 't-fehler' : ''}">Montage ${esc(tagKurz(m))}${spaet ? ' (vorbei)' : ''}</span>`;
}
function uebKarte(a){
  const s = hatStern(a), rot = auftragDringend(a), href = '#/auftrag/' + esc(encodeURIComponent(a.nr)), chips = chipsAuftrag(a, false);
  return `<div class="ub-karte${istMein(a) ? ' mein' : ''}${rot ? ' rot' : ''}" data-href="${href}" data-nr="${esc(a.nr)}" draggable="true">
    <div class="ub-l1"><b>${esc(a.nr)}</b><span class="ub-obj">${esc(a.titel || '–')}</span>
      <button class="ub-stern${s ? ' an' : ''}" type="button" data-a="stern" data-nr="${esc(a.nr)}" aria-pressed="${s}" title="${s ? 'Nicht mehr anheften' : 'Für mich anheften'}">${s ? '★' : '☆'}</button>
      <span class="ub-pl${pl(a) ? '' : ' fehlt'}">${esc(pl(a) || 'PL fehlt')}</span></div>
    <div class="ub-l2">${esc(a.kunde || '')}${a.kunde && montage(a) ? ' · ' : ''}${montageText(a)}</div>
    ${chips ? `<div class="zeile ub-chips">${chips}</div>` : ''}</div>`;
}
const uebZeile = (a, extra) => `<div class="ub-zeile${istMein(a) ? ' mein' : ''}" data-href="#/auftrag/${esc(encodeURIComponent(a.nr))}" data-nr="${esc(a.nr)}" draggable="true"${extra || ''}>
  <b>${esc(a.nr)}</b><span class="ub-obj">${esc(a.titel || '–')}</span>${hatStern(a) ? '<span class="ub-stern an">★</span>' : ''}<span class="ub-pl${pl(a) ? '' : ' fehlt'}">${esc(pl(a) || 'PL fehlt')}</span></div>`;
function uebSpalte(i, liste){
  const alle = liste.filter(a => phase(a) === i).sort(uebRang), karten = alle.slice(0, UEB_KARTEN), rest = alle.slice(UEB_KARTEN), auf = !!UEB_OFFEN[i];
  const sicht = auf ? rest : rest.slice(0, UEB_ZEILEN), mehr = rest.length - sicht.length;
  return `<section class="ub-sp" data-spalte="${i}" aria-label="${PHASEN[i]}"><h3><span>${PHASEN[i]}</span><span class="ub-zahl">${alle.length}</span></h3>
    ${karten.map(uebKarte).join('') || '<div class="ub-leer">keine</div>'}
    ${sicht.length ? `<div class="ub-rest">${sicht.map(a => uebZeile(a)).join('')}</div>` : ''}
    ${mehr > 0 ? `<button class="ub-mehr" type="button" data-a="ub-mehr" data-sp="${i}">+ ${mehr} weitere ▾</button>`
      : auf && rest.length > UEB_ZEILEN ? `<button class="ub-mehr" type="button" data-a="ub-mehr" data-sp="${i}">weniger ▴</button>` : ''}</section>`;
}
function uebWerkstatt(){   // Werkstatt (Wunsch Mathias 07.12.): nur 3D – aktiv in Produktion und mit 3D-Ansicht
  const q = SUCHE.uebersicht.toLowerCase();
  const zeilen = sichtbar(auftraege().filter(a => !a.archiv)).map(a => {
    const keys = [...(a.job ? [{key:a.nr, name:'3D öffnen'}] : []), ...(a.pos || []).filter(p => p.daten && p.daten.job && posPhase(p) === PRODUKTION).map(p => ({key:p.key, name:`Pos. ${p.nr}${p.titel ? ' ' + p.titel : ''}`}))];
    return keys.length ? {a, keys} : null; }).filter(Boolean).sort((x, y) => String(y.a.nr).localeCompare(String(x.a.nr), 'de', {numeric:true}));
  $('#b-app').innerHTML = `<div class="bw">${seitenkopf('Werkstatt', 'In Produktion', W.hatScanner() ? '<button class="knopf" type="button" data-a="scannen">Etikett scannen</button>' : '')}
    <div class="zwischen" style="margin-bottom:14px"><span class="matt klein">${mz(zeilen.length, 'Auftrag', 'Aufträge')} mit 3D-Ansicht</span>
      <input class="eingabe suche" type="search" placeholder="Suchen: Nr., Objekt" data-suche="uebersicht" value="${esc(SUCHE.uebersicht)}" aria-label="Aufträge suchen"></div>
    <div id="b-liste" class="ub-werk">${zeilen.map(({a, keys}) => { const txt = (a.nr + ' ' + a.titel + ' ' + a.kunde).toLowerCase();
      return `<div class="ub-wz" data-text="${esc(txt)}" ${q && !txt.includes(q) ? 'hidden' : ''}><div class="ub-wt"><b>${esc(a.nr)}</b><span>${esc(a.titel || '–')}</span></div>
        <div class="ub-wk">${keys.map(k => `<a class="knopf" href="${esc(encodeURIComponent(k.key))}/">${esc(k.key === a.nr ? '3D öffnen' : k.name)}</a>`).join('')}</div></div>`; }).join('')
      || '<div class="leerhinweis">Zurzeit ist kein Auftrag in Produktion mit 3D-Ansicht.</div>'}</div></div>`;
}
function seiteUebersicht(){
  if (nurProduktion()) return uebWerkstatt();
  const wer = uebWer(), alleAkt = sichtbar(auftraege().filter(a => !a.archiv && phase(a) < 4));
  const liste = wer === 'meine' ? alleAkt.filter(istMein) : alleAkt;
  const meineNr = new Set(liste.map(a => a.nr)), ich = meinName();
  const aufg = recht('aufgaben') >= 1 ? aufgabenOffen().filter(t => wer === 'alle' || (!!ich && (t.zust || plName(t.nr)) === ich)) : [];   // «Meine»: nur eigene Aufgaben (Wunsch Mathias 07.12.)
  const heuteA = aufg.filter(t => t.wp === 'A'), woche = aufg.filter(t => t.wp === 'A' || t.wp === 'B')
    .sort((x, y) => x.wp.localeCompare(y.wp) || String(x.faellig || '9999').localeCompare(String(y.faellig || '9999')));
  const tick = [];   // Tickets nicht mehr in der Übersicht (Ticket #3)
  const ohnePl = alleAkt.filter(a => !pl(a)).length, q = SUCHE.uebersicht.toLowerCase(), h = new Date().getHours();
  const gruss = (h < 11 ? 'Guten Morgen' : h < 17 ? 'Guten Tag' : 'Guten Abend') + (meinName() ? ', ' + meinName().split(' ')[0] : '');
  const fText = t => !t.faellig ? '' : t.faellig < heuteIso() ? '<span class="t-fehler">überfällig</span>' : t.faellig === heuteIso() ? '<span class="t-fehler">heute</span>' : esc(tagKurz(t.faellig));
  // Suche: alle Aufträge inkl. Archiv (aktive zuerst), statt Kanban
  const such = sichtbar(auftraege()).sort((x, y) => (x.archiv ? 1 : 0) - (y.archiv ? 1 : 0) || String(y.nr).localeCompare(String(x.nr), 'de', {numeric:true}));
  const zahl = (n, text, href, rot) => `<a class="ub-kz${rot && n ? ' rot' : ''}" href="${href}"><b>${n}</b><span>${text}</span></a>`;
  $('#b-app').innerHTML = `<div class="bw ub">
  <div class="ub-kopf"><h1>${esc(gruss)}</h1>
    ${istAdmin() ? `<div class="ub-wer" role="group" aria-label="Aufträge zeigen">${[['meine', 'Meine'], ['alle', 'Alle']].map(([k, t]) => `<button type="button" data-a="ub-wer" data-wert="${k}" aria-pressed="${wer === k}" class="${wer === k ? 'an' : ''}">${t}</button>`).join('')}</div>` : ''}
    <input class="eingabe suche" type="search" placeholder="Suchen: Nr., Objekt, Kunde – auch Archiv" data-suche="uebersicht" value="${esc(SUCHE.uebersicht)}" aria-label="Aufträge suchen">
    ${W.hatScanner() ? '<button class="knopf" type="button" data-a="scannen">Etikett scannen</button>' : ''}<button class="knopf leer" type="button" data-a="auftrag-neu">+ Auftrag</button></div>
  ${keinRepoHinweis()}
  ${ohnePl && istAdmin() ? `<div class="hilfebox warn">${esc(mz(ohnePl, 'Auftrag hat', 'Aufträge haben'))} noch keine Projektleitung – Auftrag öffnen → Angaben. Bei «Meine» erscheinen sie erst mit Projektleitung.</div>` : ''}
  <div class="ub-zahlen">${recht('aufgaben') >= 1 ? zahl(heuteA.length, 'Aufgaben heute fällig', '#/aufgaben', true) : ''}${false ? zahl(tick.length, mz(tick.length, 'Ticket offen', 'Tickets offen').replace(/^\d+ /, ''), '#/tickets') : ''}
    ${zahl(liste.length, wer === 'meine' ? 'meine Aufträge aktiv' : 'Aufträge aktiv', '#/auftraege')}${zahl(liste.filter(a => phase(a) === PRODUKTION).length, 'in Produktion', '#/auftraege')}</div>
  <div id="ub-brett" ${q ? 'hidden' : ''}>
  ${aufg.length || tick.length ? `<div class="ub-oben">
    ${recht('aufgaben') >= 1 ? `<div class="karte ub-box"><h2><span>Heute und diese Woche</span><a href="#/aufgaben">alle Aufgaben →</a></h2>
      ${woche.slice(0, 6).map(t => `<a class="ub-ze" href="#/aufgaben?nr=${esc(encodeURIComponent(t.nr))}"><span class="ub-p ${t.wp}">${t.wp}</span><span class="ub-nr">${esc(t.nr)}</span><span class="ub-t">${esc(t.titel)}</span><span class="ub-m">${fText(t)}</span></a>`).join('')
        || '<p class="klein matt" style="padding:10px 14px;margin:0">Nichts fällig diese Woche.</p>'}${woche.length > 6 ? `<a class="ub-ze matt" href="#/aufgaben">+ ${woche.length - 6} weitere</a>` : ''}</div>` : ''}
    ${false ? `<div class="karte ub-box"><h2><span>Tickets</span><a href="#/tickets">alle →</a></h2>
      ${tick.slice(0, 5).map(t => `<a class="ub-ze" href="#/tickets/${t.nr}"><span class="prio ${t.prio}" style="min-width:0;flex-shrink:0">${PRIO[t.prio][0]}</span><span class="ub-t">#${t.nr} ${esc(t.titel)}</span></a>`).join('')
        || '<p class="klein matt" style="padding:10px 14px;margin:0">Keine offenen Tickets.</p>'}</div>` : ''}</div>` : ''}
  <div class="ub-brett">${UEB_SPALTEN.map(i => uebSpalte(i, liste)).join('')}</div>
  <p class="klein matt" style="margin-top:10px">Je Phase oben die wichtigsten: Dringendes (rot), nächste Montage, ★ angeheftet, zuletzt geändert. Am PC Karte in eine andere Spalte ziehen = Phase ändern.</p></div>
  <div id="b-liste" class="ub-such" ${q ? '' : 'hidden'}>${such.map((a, i) => { const txt = (a.nr + ' ' + a.titel + ' ' + a.kunde + ' ' + pl(a)).toLowerCase();
      const tr = a.archiv && (i === 0 || !such[i - 1].archiv) ? `<div class="ub-trenner" data-trenner ${such.some(x => x.archiv && q && (x.nr + ' ' + x.titel + ' ' + x.kunde + ' ' + pl(x)).toLowerCase().includes(q)) ? '' : 'hidden'}>Archiv</div>` : '';
      return tr + uebZeile(a, ` data-text="${esc(txt)}"${a.archiv ? ' data-archiv="1"' : ''} ${q && txt.includes(q) ? '' : 'hidden'}`).replace('</div>', `<span class="ub-ph">${a.archiv ? 'Archiv' : PHASEN[phase(a)]}</span></div>`); }).join('')}
    <div class="leerhinweis" data-leer ${q && !such.some(a => (a.nr + ' ' + a.titel + ' ' + a.kunde + ' ' + pl(a)).toLowerCase().includes(q)) ? '' : 'hidden'}>Keine Treffer.</div></div>
  <p class="klein" style="margin-top:18px"><a href="#/auftraege">Alle Aufträge als Liste →</a></p></div>`;
  // Phase per Ziehen (Maus); Touch-Geräte öffnen die Karte normal
  $$('#b-app [draggable="true"]').forEach(el => el.addEventListener('dragstart', ev => { ev.dataTransfer.setData('text/plain', el.dataset.nr); ev.dataTransfer.effectAllowed = 'move'; }));
  $$('#b-app [data-spalte]').forEach(sp => {
    sp.addEventListener('dragover', ev => { ev.preventDefault(); sp.classList.add('ziel'); });
    sp.addEventListener('dragleave', ev => { if (!sp.contains(ev.relatedTarget)) sp.classList.remove('ziel'); });
    sp.addEventListener('drop', ev => { ev.preventDefault(); sp.classList.remove('ziel');
      const nr = ev.dataTransfer.getData('text/plain'), i = +sp.dataset.spalte, a = nr && auftrag(nr); if (!a || phase(a) === i) return;
      if (recht('auftraege') < 2) { toast('Nur Ansehen – Phase ändern ist nicht erlaubt.'); return; }
      AKTION.phase({dataset:{nr, wert:String(i)}}); });
  });
}

// ---------- Aufträge (Liste, Archiv) ----------
let AUFTR_FILTER = 'aktiv';
// Sortieren per Klick auf die Spaltenüberschrift (Wunsch Mathias 03.12.), gemerkt auf dem Gerät; 2. Klick = andere Richtung
const AUFTR_SPALTEN = {nr:'Nr.', titel:'Objekt', kunde:'Kunde', pl:'Projektleitung', phase:'Phase'};
let AUFTR_SORT = ls.json('beta-auftr-sort', {k:'nr', r:-1});
function auftrSortieren(liste){
  const {k, r} = AUFTR_SPALTEN[AUFTR_SORT.k] ? AUFTR_SORT : {k:'nr', r:-1}, txt = (x, y) => String(x || '').localeCompare(String(y || ''), 'de', {numeric:true, sensitivity:'base'});
  const wert = a => k === 'phase' ? (a.archiv ? 5 : phase(a)) : k === 'pl' ? pl(a) : a[k];
  return liste.slice().sort((x, y) => {
    const vx = wert(x), vy = wert(y), lx = vx === '' || vx == null, ly = vy === '' || vy == null;
    if (lx !== ly) return lx ? 1 : -1;                     // leere Werte immer ans Ende
    return (k === 'phase' ? vx - vy : txt(vx, vy)) * r || txt(y.nr, x.nr);
  });
}
const sortKnopf = (k, t) => { const an = AUFTR_SORT.k === k; return `<button type="button" class="sortknopf${an ? ' an' : ''}" data-a="auftr-sort" data-k="${k}" aria-label="Sortieren nach ${t}">${t}<span aria-hidden="true">${an ? (AUFTR_SORT.r > 0 ? ' ▲' : ' ▼') : ''}</span></button>`; };
const sortKopf = (k, t) => `<th aria-sort="${AUFTR_SORT.k === k ? (AUFTR_SORT.r > 0 ? 'ascending' : 'descending') : 'none'}">${sortKnopf(k, t)}</th>`;
function seiteAuftraege(){
  // Suche findet bei «Aktiv» auch archivierte Aufträge (Wunsch Mathias 04.12.): sie stehen ausgeblendet (data-aus) in der Liste
  // und erscheinen nur bei einem Suchbegriff; archivierte immer nach den aktiven, mit Trennzeile «Archiv».
  const alle = auftrSortieren(sichtbar(auftraege()).filter(a => AUFTR_FILTER !== 'archiv' || a.archiv));
  const liste = [...alle.filter(a => !a.archiv), ...alle.filter(a => a.archiv)], aus = a => (AUFTR_FILTER === 'aktiv' && a.archiv) || (nurEigene() && !istMein(a));
  const q = SUCHE.auftraege.toLowerCase(), trenner = AUFTR_FILTER !== 'archiv' && liste.some(a => a.archiv) && liste.some(a => !a.archiv);
  const txtVon = a => (a.nr + ' ' + a.titel + ' ' + a.kunde + ' ' + pl(a)).toLowerCase();
  const zeigt = (a, txt) => q ? txt.includes(q) : !aus(a);
  $('#b-app').innerHTML = `<div class="bw">
  ${seitenkopf('Aufträge', nurEigene() ? 'Meine Aufträge' : 'Alle Aufträge', '<button class="knopf" type="button" data-a="auftrag-neu">+ Auftrag</button>')}
  <div class="zwischen" style="margin-bottom:16px">
    <div class="filter">${[['aktiv','Aktiv'],['archiv','Archiv'],['alle','Alle']].map(f => `<button type="button" class="${AUFTR_FILTER === f[0] ? 'an' : ''}" data-a="auftr-filter" data-wert="${f[0]}">${f[1]}</button>`).join('')}</div>
    <input class="eingabe suche" type="search" placeholder="${nurEigene() ? 'Alle Aufträge durchsuchen' : 'Suchen: Nr., Objekt, Kunde'}" data-suche="auftraege" value="${esc(SUCHE.auftraege)}" aria-label="Aufträge suchen">
  </div>
  <label class="sortwahl klein">Sortieren <select class="eingabe" data-auftr-sort aria-label="Aufträge sortieren">${Object.entries(AUFTR_SPALTEN).flatMap(([k, t]) => [1, -1].map(r =>
    `<option value="${k}|${r}" ${AUFTR_SORT.k === k && AUFTR_SORT.r === r ? 'selected' : ''}>${t} ${k === 'phase' ? (r > 0 ? '(Planung zuerst)' : '(Abgeschlossen zuerst)') : k === 'nr' ? (r > 0 ? '(aufsteigend)' : '(absteigend)') : (r > 0 ? 'A–Z' : 'Z–A')}</option>`)).join('')}</select></label>
  <div class="tw"><table class="tabelle mkarten"><thead><tr>${sortKopf('nr', 'Nr.')}<th>${sortKnopf('titel', 'Objekt')} / ${sortKnopf('kunde', 'Kunde')}</th>${sortKopf('pl', 'Projektleitung')}${sortKopf('phase', 'Phase')}<th>Stand</th><th></th></tr></thead>
    <tbody id="b-liste">${liste.map((a, i) => { const txt = txtVon(a);
      const tr = trenner && a.archiv && !liste[i - 1].archiv ? `<tr class="b-trenner" data-trenner ${liste.some(x => x.archiv && zeigt(x, txtVon(x))) ? '' : 'hidden'}><td colspan="6" class="klein matt">Archiv</td></tr>` : '';
      return `${tr}<tr class="klickbar" data-href="#/auftrag/${esc(encodeURIComponent(a.nr))}" data-text="${esc(txt)}"${aus(a) ? ' data-aus="1"' : ''}${a.archiv ? ' data-archiv="1"' : ''} ${zeigt(a, txt) ? '' : 'hidden'}>
      <td class="tnr">${esc(a.nr)}</td><td class="m-haupt"><span style="color:var(--b-stark)">${esc(a.titel || '–')}</span><div class="sehrklein matt">${esc(a.kunde || '')}</div></td>
      <td class="klein m-leer">${pl(a) ? `<span class="m-nur">PL </span>${esc(pl(a))}` : '<span class="matt">–</span>'}</td><td>${phasenHtml(phase(a))}<div class="sehrklein matt">${a.archiv ? 'Archiv' : PHASEN[phase(a)]}</div></td>
      <td><div class="zeile">${chipsAuftrag(a, false)}</div></td><td class="re matt">→</td></tr>`; }).join('') ||
      `<tr><td colspan="6" class="matt" style="text-align:center;padding:28px">${AUFTR_FILTER === 'archiv' ? 'Keine archivierten Aufträge.' : 'Keine Aufträge.'}</td></tr>`}
      <tr data-leer ${liste.length && !liste.some(a => zeigt(a, txtVon(a))) ? '' : 'hidden'}><td colspan="6" class="matt" style="text-align:center;padding:28px">${q ? 'Keine Treffer.' : 'Keine aktiven Aufträge.'}</td></tr></tbody></table></div></div>`;
}

// ---------- Auftrag ----------
// Karten, die für einen Auftrag ohne Positionen und für jede Position gleich sind (d = Eintrag mit nr = Schlüssel, job, run, tu, pa, ra)
function karte3d(d){
  const j = d.job, s = W.S(), enr = esc(encodeURIComponent(d.nr)), link = new URL(encodeURIComponent(d.nr) + '/', location.href).href;
  return `<div class="karte" data-modul="3d"><h3>3D-Ansicht</h3>
    ${j ? `<p>Planstand ${esc(j.stand || '–')} · ${esc(j.teile ?? '?')} Teile${j.beschlaege ? ' · ' + esc(j.beschlaege) + ' Beschläge' : ''}</p>
      <p class="klein matt">Erzeugt ${esc(W.fmtDate(j.hochgeladen || j.aktualisiert))}. Teil antippen zeigt Masse, Material und Bearbeitungen.</p>
      <div class="kfuss"><a class="knopf klein" href="${enr}/">3D öffnen</a><button class="knopf klein leer" type="button" data-a="kopieren" data-wert="${esc(link)}">Link kopieren</button>
      ${BETA_SEITE ? `<button class="knopf klein leer" type="button" data-a="csv" data-nr="${esc(d.nr)}">Positionsliste (CSV)</button>
      ${s.token ? `<a class="knopf klein leer" href="${enr}/#kontrolle">Aufmass-Hilfe</a>` : ''}<a class="knopf klein leer" href="${enr}/#ar">AR</a>` : ''}${zuKnopf('3d', d.nr)}</div>`
    : '<p class="matt">Noch keine 3D-Ansicht. Unten DWG oder DXF (+ STK) hochladen.</p>'}
    ${ZU_LAEUFT[d.nr] ? `<div class="hilfebox" style="margin:10px 0 0"><span class="cnc-dreh" aria-hidden="true"></span> ${esc(ZU_LAEUFT[d.nr])}</div>` : ''}
    ${d.run ? `<p class="klein" style="margin-top:12px">${d.run.status === 'completed' ? `<span class="bchip fehler">Fehler beim Erzeugen</span> <a href="${esc(d.run.url)}" target="_blank" rel="noopener">Details auf GitHub</a>` : '<span class="bchip pruefen">Wird erzeugt …</span> gestartet ' + esc(W.fmtDate(d.run.start))}</p>` : ''}</div>`;
}
// ---------- Kacheln (11.12., Wunsch Mathias «bessere Übersicht, CNC-Check braucht keine so grosse Kachel»): Titel · Status · ein Knopf, «Mehr» = ganze Karte im Fenster ----------
const KACHEL_MEHR = {};
function kachel(k){
  const id = 'k' + Math.random().toString(36).slice(2, 9); if (k.mehr) KACHEL_MEHR[id] = k.mehr;
  return `<div class="kachel"${k.modul ? ` data-modul="${k.modul}"` : ''}${k.attr || ''}><div class="k-kopf"><span class="k-titel">${k.titel}</span>${k.mehr ? `<button class="textknopf k-mehr" type="button" data-a="kachel-mehr" data-k="${id}" aria-label="${esc(k.titel)}: mehr">Mehr</button>` : ''}</div>
    <div class="k-status">${k.status}</div><div class="k-fuss">${k.knopf || ''}</div></div>`;
}
function kachel3d(d){
  const j = d.job, enr = esc(encodeURIComponent(d.nr));
  return ({titel:'3D-Ansicht', modul:'3d', mehr:() => karte3d(d),
    status: d.run && d.run.status !== 'completed' ? '<span class="bchip pruefen">Wird erzeugt …</span>' : d.run ? '<span class="bchip fehler">Fehler beim Erzeugen</span>'
      : j ? `Planstand ${esc(j.stand || '–')}<br><span class="matt">${esc(j.teile ?? '?')} Teile</span>` : '<span class="matt">Noch keine 3D-Ansicht</span>',
    knopf: j ? `<a class="knopf klein" href="${enr}/">3D öffnen</a>` : `<button class="knopf klein leer" type="button" data-a="zum-upload">Hochladen</button>`});
}
function kachelPlaene(d){
  const key = d.nr, pl = PLAENE[key], n = pl && pl.liste ? pl.liste.length : null;
  return ({titel:'Pläne', modul:'3d', attr:` data-kachel-plaene="${esc(key)}"`, mehr: n ? () => kartePlaene({nr:key}) : null,
    status: !pl || pl.laedt ? '<span class="matt">wird geladen …</span>' : pl.fehler ? '<span class="t-fehler">nicht geladen</span>' : n ? esc(mz(n, 'Plan', 'Pläne')) : '<span class="matt">Noch keine Pläne</span>',
    knopf:`<label class="knopf klein leer">+ PDF<input type="file" accept="application/pdf,.pdf" multiple hidden data-plan-datei="${esc(key)}"></label>`});
}
function kachelnAufmass(d){
  const k = t => (d.keys && d.keys[t]) || d.nr, etu = esc(encodeURIComponent(k('tu'))), epa = esc(encodeURIComponent(k('pa')));
  return [{titel:'Türaufmass', modul:'aufmass', mehr: d.tu && zuKnopf('tu', k('tu')) ? () => `<h3>Türaufmass</h3><div class="kfuss">${zuKnopf('tu', k('tu'))}</div>` : null,
      status: d.tu ? esc(mz(d.tu.anzahl, 'Türe', 'Türen')) + ' erfasst' : '<span class="matt">noch nicht begonnen</span>',
      knopf:`<a class="knopf klein ${d.tu ? '' : 'leer'}" href="tueren.html?nr=${etu}&amp;titel=${esc(encodeURIComponent(d.titel || ''))}&amp;kunde=${esc(encodeURIComponent(d.kunde || ''))}">${d.tu ? 'Öffnen' : 'Beginnen'}</a>`},
    {titel:'Planaufmass', modul:'aufmass', mehr: d.pa && zuKnopf('pa', k('pa')) ? () => `<h3>Planaufmass</h3><div class="kfuss">${zuKnopf('pa', k('pa'))}</div>` : null,
      status: d.pa ? (d.pa.fertig != null ? `${esc(d.pa.fertig)} von ${esc(mz(d.pa.blaetter, 'Blatt', 'Blättern'))} abgeschlossen` : esc(mz(d.pa.blaetter, 'Blatt', 'Blätter'))) : '<span class="matt">noch nicht begonnen</span>',
      knopf:`<a class="knopf klein ${d.pa ? '' : 'leer'}" href="planaufmass.html?nr=${epa}&amp;titel=${esc(encodeURIComponent(d.titel || ''))}">${d.pa ? 'Öffnen' : 'Beginnen'}</a>`}];
}
// Nach Phase (24.12., Wunsch Mathias «weniger auf einmal»): oben als Kachel, was in der Phase zählt, der Rest einzeilig unter «Weitere». 3D immer oben, sobald es eine gibt.
const PHASE_KACHELN = [['Pläne', 'Planaufmass', 'Türaufmass', 'Raumaufmass', 'Kalkulation'], ['3D-Ansicht', 'CNC-Check', 'Zeit'], ['3D-Ansicht', 'Planung', 'Kontakte'], ['Kalkulation', 'Zeit', 'Kontakte'], ['3D-Ansicht', 'Pläne']];
function kachelRaster(d, ph){
  const l = [kachel3d(d), kachelPlaene(d), ...kachelnAufmass(d), ...ERW.kacheln.map(fn => fn(d)).filter(Boolean).sort((x, y) => (x.reihe || 0) - (y.reihe || 0))];
  const zuerst = ((d.job || d.run) && !PHASE_KACHELN[ph].includes('3D-Ansicht') ? ['3D-Ansicht'] : []).concat(PHASE_KACHELN[ph]);
  const oben = zuerst.map(t => l.find(k => k.titel === t)).filter(Boolean), rest = l.filter(k => !oben.includes(k));
  return `<div class="b-kacheln">${oben.map(kachel).join('')}</div>${rest.length ? `<section class="b-weitere" aria-label="Weitere Bereiche"><h4>Weitere</h4><div class="b-weitere-liste">${rest.map(kachel).join('')}</div></section>` : ''}`;
}
// Upload zugeklappt (offen, solange es noch keine 3D-Ansicht gibt)
const uploadKlapp = (d, ph) => `<details class="karte abschnitt b-upklapp" data-modul-schreib="3d"${d.job || ph > PRODUKTION ? '' : ' open'}><summary><h3 style="display:inline">${d.job ? 'Neuen Planstand hochladen' : 'DWG/DXF + STK hochladen'}</h3></summary>
  <p class="klein matt">Die neue 3D-Ansicht ersetzt die bisherige. Link und QR-Codes bleiben gleich.</p><div id="b-upplatz"></div></details>`;
function karteAufmass(d){
  const k = t => (d.keys && d.keys[t]) || d.nr, etu = esc(encodeURIComponent(k('tu'))), epa = esc(encodeURIComponent(k('pa')));
  return `<div class="karte" data-modul="aufmass"><h3>Aufmass</h3>
    <ul class="liste-einfach">
      <li><span style="flex:1"><b>Türaufmass</b><br><span class="klein matt">${d.tu ? esc(mz(d.tu.anzahl, 'Türe', 'Türen')) + ' erfasst' : 'noch nicht begonnen'}</span></span>
        ${d.tu ? zuKnopf('tu', k('tu')) : ''}<a class="knopf klein ${d.tu ? '' : 'leer'}" href="tueren.html?nr=${etu}&amp;titel=${esc(encodeURIComponent(d.titel))}&amp;kunde=${esc(encodeURIComponent(d.kunde || ''))}">${d.tu ? 'Öffnen' : 'Beginnen'}</a></li>
      <li><span style="flex:1"><b>Planaufmass</b><br><span class="klein matt">${d.pa ? (d.pa.fertig != null ? `${esc(d.pa.fertig)} von ${esc(mz(d.pa.blaetter, 'Blatt', 'Blättern'))} abgeschlossen` : esc(mz(d.pa.blaetter, 'Blatt', 'Blätter'))) : 'noch nicht begonnen'}</span></span>
        ${d.pa ? zuKnopf('pa', k('pa')) : ''}<a class="knopf klein ${d.pa ? '' : 'leer'}" href="planaufmass.html?nr=${epa}&amp;titel=${esc(encodeURIComponent(d.titel))}">${d.pa ? 'Öffnen' : 'Beginnen'}</a></li>
      ${ERW.aufmassZeilen.map(fn => fn(d)).join('')}
    </ul></div>`;
}
function karteUpload(d){
  return `<div class="karte abschnitt" data-modul-schreib="3d"><h3>${d.job ? 'Neuen Planstand hochladen' : 'DWG/DXF + STK hochladen'}</h3><p class="klein matt">Die neue 3D-Ansicht ersetzt die bisherige. Link und QR-Codes bleiben gleich.</p><div id="b-upplatz"></div></div>`;
}
const stepper = (p, aktion, daten) => `<div class="stepper" role="group" aria-label="Phase">${PHASEN.map((x, i) => `<button type="button" class="${i < p ? 'fertig' : i === p ? 'jetzt' : ''}" data-a="${aktion}" ${daten} data-wert="${i}" aria-pressed="${i === p}">
  <span class="n">0${i + 1}</span><span class="t">${x}</span><span class="u">${i < p ? 'erledigt' : i === p ? 'jetzt' : 'offen'}</span></button>`).join('')}</div>`;
function posChips(p){
  const d = p.daten || {}, c = [];
  if (d.run && d.run.status !== 'completed') c.push('<span class="bchip pruefen">3D wird erzeugt …</span>');
  if (d.job) c.push('<span class="bchip akzent">3D</span>');
  if (d.pa) c.push(`<span class="bchip">Plan ${esc(d.pa.fertig ?? 0)}/${esc(d.pa.blaetter ?? 0)}</span>`);
  if (d.tu) c.push(`<span class="bchip">${esc(mz(d.tu.anzahl, 'Türe', 'Türen'))}</span>`);
  ERW.chips.forEach(fn => { const h = fn(d); if (h) c.push(h); });
  return c.join('') || '<span class="bchip matt">noch leer</span>';
}
function seiteAuftrag(args){
  const nr = args[0] || '', a = auftrag(nr);
  if (args[1]) return seitePosition(a, args[1]);
  // Positionsschlüssel «<nr>-<pos>» (z. B. Zurück aus der 3D-Ansicht) → Positionsseite bzw. Auftrag
  if (a.auftrag && a.auftrag.nr !== nr) { location.replace('#/auftrag/' + encodeURIComponent(a.auftrag.nr) + (a.position ? '/' + encodeURIComponent(a.position.id) : '')); return; }
  const pos = a.pos || [], p = phase(a), enr = esc(encodeURIComponent(nr));
  KONTEXT = a;
  const mitPos = pos.length > 0, eigen = mitPos && (hatInhalt(a.ohne) || (a.frei || []).length > 0);
  $('#b-app').innerHTML = `<div class="bw">
  ${seitenkopf('Auftrag ' + esc(nr), esc(a.titel || 'Ohne Objekt'),
    `${sternKnopf(a)}${nasKnopf(nr, null, 'Auftragsordner')}${a.job && !mitPos ? `<a class="knopf" href="${enr}/">3D öffnen ${PFEIL}</a>` : ''}<button class="knopf leer" type="button" data-a="archiv" data-nr="${esc(nr)}">${a.archiv ? 'Wieder aktiv machen' : 'Archivieren'}</button>${istAdmin() ? `<button class="knopf leer t-fehler" type="button" data-a="auftrag-weg" data-nr="${esc(nr)}">Löschen</button>` : ''}`,
    `<a href="#/auftraege">Aufträge</a> / ${esc(nr)}`,
    `${a.kunde ? `<span>${esc(a.kunde)}</span>` : ''}${pl(a) ? `<span>Projektleitung ${esc(pl(a))}</span>` : ''}${a.archiv ? '<span class="bchip pruefen">Archiviert</span>' : ''}`)}
  ${stepper(p, 'phase', `data-nr="${esc(nr)}"`)}
  ${mitPos ? '<p class="klein matt" style="margin:-8px 0 16px">Phase des Auftrags = die am wenigsten weite Position. Antippen setzt alle Positionen; «Abgeschlossen» archiviert den Auftrag.</p>' : ''}
  <div class="raster r2 b-oben">${ERW.auftragSeite.map(fn => fn(a)).join('')}${karteFotos(nr)}</div>
  ${mitPos ? '' : kachelRaster(a, p)}
  ${mitPos || eigen ? `<div class="karte abschnitt" style="margin-top:0"><div class="zwischen"><h3 style="margin:0">Positionen</h3><button class="knopf klein" type="button" data-a="pos-neu" data-nr="${esc(nr)}">+ Position</button></div>
    <div class="tw" style="margin-top:12px"><table class="tabelle mkarten"><thead><tr><th>Pos.</th><th>Bezeichnung</th><th>Phase</th><th>Inhalt</th><th></th></tr></thead><tbody>
      ${pos.map(q => `<tr class="klickbar" data-href="#/auftrag/${enr}/${esc(encodeURIComponent(q.id))}"><td class="tnr">${esc(q.nr)}</td>
        <td class="m-haupt"><span style="color:var(--b-stark)">${esc(q.titel || 'Position ' + q.nr)}</span>${q.verwaist ? '<div class="sehrklein t-pruefen">noch ohne Angaben – antippen und speichern</div>' : ''}</td>
        <td>${phasenHtml(posPhase(q))}<div class="sehrklein matt">${PHASEN[posPhase(q)]}</div></td><td><div class="zeile">${posChips(q)}</div></td><td class="re matt">→</td></tr>`).join('')}
      ${eigen ? `<tr class="klickbar" data-href="#/auftrag/${enr}/_"><td class="tnr">–</td><td class="m-haupt"><span style="color:var(--b-stark)">Ohne Position</span><div class="sehrklein matt">${(a.frei || []).length ? `<span class="t-pruefen">${esc(mz(a.frei.length, 'Inhalt', 'Inhalte'))} noch keiner Position zugeordnet</span>` : 'direkt beim Auftrag abgelegt – antippen zum Zuordnen'}</div></td><td></td><td><div class="zeile">${hatInhalt(a.ohne) ? posChips({daten:a.ohne}) : ''}</div></td><td class="re matt">→</td></tr>` : ''}
    </tbody></table></div></div>`
    : `<div class="b-poszeile"><span class="klein matt">Mehrere Möbel oder Räume? Jede Position hat eigene 3D-Ansicht, Pläne, Aufmass und Phase.</span><button class="knopf klein leer" type="button" data-a="pos-neu" data-nr="${esc(nr)}">+ Position</button></div>`}
  ${mitPos ? '' : ERW.auftragKarten.map(fn => fn(a)).join('')}
  <details class="karte abschnitt b-angaben"><summary><h3 style="display:inline">Angaben</h3> <span class="klein matt">Objekt, Kunde, Projektleitung, Montagetermin</span></summary>
      <form data-form="angaben" data-nr="${esc(nr)}" style="margin-top:12px"><div class="raster r2">
        <label class="feld"><span>Objekt</span><input name="titel" value="${esc(a.titel)}"></label>
        <label class="feld"><span>Kunde</span><input name="kunde" value="${esc(a.kunde)}"></label>
        <label class="feld"><span>Projektleitung *</span>${plFeld(pl(a))}</label>
        <label class="feld"><span>Montage-Start</span><input type="date" name="mt" value="${esc(montage(a))}"></label></div>
        <div class="kfuss"><button class="knopf klein" type="submit">Speichern</button></div>
      </form>${personenListe()}</details>
  ${mitPos ? '' : uploadKlapp(a, p)}
  </div>`;
  fotosZeichnen(nr); fotosLaden(nr);
  if (!mitPos) { W.uploadEinbetten($('#b-upplatz'), nr, a.titel, a.kunde); plaeneLaden(nr); }
  else if (eigen) plaeneLaden(nr);
}
// ---------- Fotos je Auftrag (Ticket #4, 07.12.): Branch kontrolle fotos/<nr>.json {v, fotos:{id:{id,pfad,von,erstellt,zeit,weg}}}, Bilder fotos/<nr>/<id>.jpg ----------
const FOTOS = {}, FOTOS_LAEDT = {};
const fotosPfad = nr => `fotos/${nr}.json`;
const fotoListe = nr => Object.values(((FOTOS[nr] || {}).fotos) || {}).filter(f => f && !f.weg).sort((x, y) => String(y.erstellt).localeCompare(String(x.erstellt)));
function fotosMischen(fern, lokal){
  const m = {}; for (const q of [fern, lokal]) for (const f of Object.values((q && q.fotos) || {})) if (f && f.id && (!m[f.id] || String(f.zeit || '') >= String(m[f.id].zeit || ''))) m[f.id] = f;
  return {v:1, fotos:m};
}
async function fotosLaden(nr){
  if (!repoBereit() || FOTOS_LAEDT[nr]) return; FOTOS_LAEDT[nr] = true;
  try { const f = await W.holeKontrolle(fotosPfad(nr)); FOTOS[nr] = fotosMischen(f.d, FOTOS[nr]); } catch(e){ if (!FOTOS[nr]) FOTOS[nr] = {v:1, fotos:{}}; }
  finally { FOTOS_LAEDT[nr] = false; }
  fotosZeichnen(nr);
}
function karteFotos(nr){
  return `<div class="karte" id="b-fotos" data-nr="${esc(nr)}"><div class="zwischen"><h3 style="margin:0">Fotos${fotoListe(nr).length ? ` <span class="matt klein">(${fotoListe(nr).length})</span>` : ''}</h3>
    ${repoBereit() ? `<label class="knopf klein leer">+ Fotos<input type="file" accept="image/*" multiple hidden data-fotos-neu="${esc(nr)}"></label>` : ''}</div><div data-fotos-inhalt></div></div>`;
}
function fotosInhalt(nr){
  if (!repoBereit()) return '<p class="klein matt" style="margin-top:10px">Fotos brauchen ein freigeschaltetes Gerät (Verwaltung → Gerät).</p>';
  if (!FOTOS[nr]) return '<p class="klein matt" style="margin-top:10px">Fotos werden geladen …</p>';
  const l = fotoListe(nr);
  if (!l.length) return '<p class="klein matt" style="margin-top:10px">Noch keine Fotos – z. B. Baustelle, Muster, Details. «+ Fotos» nimmt auf oder lädt hoch.</p>';
  return `<div class="fotos" style="margin-top:10px">${l.map(f => `<span class="b-fotobox"><button type="button" class="foto" data-foto="${esc(f.pfad)}" data-a="foto-gross" title="${esc((f.von ? f.von + ' · ' : '') + kurz(f.erstellt))}" aria-label="Foto ansehen">Foto</button><button type="button" class="b-fotoweg" data-a="foto-weg" data-nr="${esc(nr)}" data-id="${esc(f.id)}" aria-label="Foto löschen" title="Foto löschen">×</button></span>`).join('')}</div>`;
}
function fotosZeichnen(nr){
  const k = document.querySelector('#b-fotos[data-nr="' + CSS.escape(nr) + '"]'); if (!k) return;
  const n = fotoListe(nr).length, h = $('h3', k); if (h) h.innerHTML = 'Fotos' + (n ? ` <span class="matt klein">(${n})</span>` : '');
  const i = $('[data-fotos-inhalt]', k); i.innerHTML = fotosInhalt(nr);
  $$('[data-foto]', i).forEach(async b => { try { b.style.backgroundImage = `url("${await fotoUrl(b.dataset.foto)}")`; b.textContent = ''; } catch(e){ b.textContent = 'Foto'; } });
  rechteAnwenden();
}
async function fotosHochladen(nr, dateien){
  if (!repoBereit()) { toast('Zuerst das Gerät freischalten (Verwaltung → Gerät).'); return; }
  const z = jetztIso(), neu = {}, von = meinName();
  toast(`${mz(dateien.length, 'Foto wird', 'Fotos werden')} hochgeladen …`);
  for (let i = 0; i < dateien.length; i++) {
    try { const {blob} = await bildVerkleinern(dateien[i], 1600), id = neueId(), pfad = `fotos/${nr}/${id}.jpg`;
      await dateiSchreiben(pfad, blob, `Auftrag ${nr}: Foto`); neu[id] = {id, pfad, von, erstellt:z, zeit:z}; }
    catch(e){ toast('Foto ' + (i + 1) + ' nicht gespeichert: ' + e.message); }
  }
  if (!Object.keys(neu).length) return;
  FOTOS[nr] = fotosMischen(FOTOS[nr], {fotos:neu}); fotosZeichnen(nr);
  try { FOTOS[nr] = await kontrolleSchreiben(fotosPfad(nr), FOTOS[nr], fotosMischen, `Auftrag ${nr}: ${mz(Object.keys(neu).length, 'Foto', 'Fotos')}`); fotosZeichnen(nr); toast('Fotos gespeichert.'); }
  catch(e){ toast('Fotoliste nicht gespeichert: ' + e.message); }
}
// Position: eigene Phase, 3D, Pläne, Aufmass, CNC, Upload – alles über den Schlüssel «<nr>-<pos>»; «_» = Inhalte ohne Position (Schlüssel = Auftrags-Nr.)
function seitePosition(a, pid){
  const nr = a.nr, enr = esc(encodeURIComponent(nr)), ohne = pid === '_';
  KONTEXT = a;
  const q = ohne ? {id:'_', nr:'–', titel:'Ohne Position', key:nr, daten:a.ohne || a} : (a.pos || []).find(x => x.id === pid);
  if (!q) { $('#b-app').innerHTML = `<div class="bw"><p>Position nicht gefunden. <a href="#/auftrag/${enr}">Zum Auftrag</a></p></div>`; return; }
  const d = q.daten, ekey = esc(encodeURIComponent(q.key)), pp = ohne ? phase(Object.assign({}, a, {pos:[]})) : posPhase(q);
  $('#b-app').innerHTML = `<div class="bw">
  ${seitenkopf(`Auftrag ${esc(nr)} · ${ohne ? 'ohne Position' : 'Position ' + esc(q.nr)}`, esc(ohne ? (a.titel || 'Auftrag ' + nr) : (q.titel || 'Position ' + q.nr)),
    `${d.job ? `<a class="knopf" href="${ekey}/">3D öffnen ${PFEIL}</a>` : ''}${ohne ? nasKnopf(nr, null, 'Auftragsordner') : nasKnopf(nr, q.nr, 'Positionsordner')}${ohne ? '' : `<button class="knopf leer" type="button" data-a="pos-bearb" data-nr="${esc(nr)}" data-id="${esc(q.id)}">Nummer / Bezeichnung</button>`}`,
    `<a href="#/auftraege">Aufträge</a> / <a href="#/auftrag/${enr}">${esc(nr)}</a> / ${ohne ? 'ohne Position' : 'Pos. ' + esc(q.nr)}`,
    `<span>${esc(a.titel || '')}</span>${a.kunde ? `<span>${esc(a.kunde)}</span>` : ''}${ohne ? '' : `<span class="matt">Schlüssel ${esc(q.key)}</span>`}`)}
  ${ohne ? '' : stepper(pp, 'pos-phase', `data-nr="${esc(nr)}" data-id="${esc(q.id)}"`)}
  ${kachelRaster(d, pp)}
  ${ERW.auftragKarten.map(fn => fn(d)).join('') ? `<div class="raster r2">${ERW.auftragKarten.map(fn => fn(d)).join('')}</div>` : ''}
  ${ohne && (a.frei || []).length ? `<div class="karte abschnitt"><h3>Noch keiner Position zugeordnet</h3>
    <p class="klein matt">Inhalte von gelöschten Positionen oder von Uploads unter einer anderen Nummer. «Zuordnen…» hängt sie einer Position an.</p>
    <ul class="liste-einfach">${a.frei.map(f => `<li><span style="flex:1"><b>${esc(ARTEN[f.typ])}</b><br><span class="klein matt">Schlüssel ${esc(f.key)}</span></span>
      ${f.typ === '3d' ? `<a class="knopf klein leer" href="${esc(encodeURIComponent(f.key))}/">Ansehen</a>` : ''}${zuKnopf(f.typ, f.key, '', true)}</li>`).join('')}</ul></div>` : ''}
  ${uploadKlapp(d, pp)}
  ${ohne ? '' : `<p class="klein" style="margin-top:18px"><button class="textknopf" type="button" data-a="pos-weg" data-nr="${esc(nr)}" data-id="${esc(q.id)}">Position löschen</button></p>`}
  </div>`;
  W.uploadEinbetten($('#b-upplatz'), q.key, ohne ? a.titel : posTitel(a, q), a.kunde);
  plaeneLaden(q.key);
}
// ---------- Nachträglich zuordnen ----------
let KONTEXT = null;          // Auftrag der gerade gezeigten Auftrags-/Positionsseite
const ZU_LAEUFT = {};        // Schlüssel → Text, solange ein 3D-Umzug läuft
// Knopf «Zuordnen…» – nur wenn der Auftrag Positionen hat (sonst gibt es kein Ziel)
function zuKnopf(typ, key, planId, immer){
  if (!KONTEXT || !(KONTEXT.pos || []).length) return '';
  return `<button class="knopf klein leer" type="button" data-a="zu-start" data-typ="${esc(typ)}" data-key="${esc(key)}" ${planId ? `data-plan="${esc(planId)}"` : ''}>${immer ? 'Zuordnen…' : 'Zuordnen…'}</button>`;
}
function zuFenster(typ, key, planId){
  const a = KONTEXT; if (!a) return;
  const halter = halterVon(a, typ, key), ziele = halterListe(a).filter(h => !halter || h.id !== halter.id);
  const plan = planId ? ((PLAENE[key] || {}).liste || []).find(x => x.id === planId) : null;
  const was = plan ? `Plan «${plan.name}»` : ARTEN[typ];
  const datenVon = h => h.id === '_' ? (a.ohne || {}) : ((a.pos.find(p => p.id === h.id) || {}).daten || {});
  const hatZiel = h => typ === '3d' ? !!datenVon(h).job : typ === 'cnc' ? !!(ERW.hat.cnc && ERW.hat.cnc(h.keys.cnc)) : UMHAENGEN.includes(typ) ? !!datenVon(h)[typ] : false;
  modal(`<h3>${esc(was)} zuordnen</h3>
    <p class="klein matt">Jetzt bei: <b>${esc(halter ? halter.name : 'keiner Position')}</b></p>
    <form data-form="zu" data-typ="${esc(typ)}" data-key="${esc(key)}" data-plan="${esc(planId || '')}">
      <div class="feld"><span>Zuordnen zu</span><div class="wahlliste">${ziele.map(h => `<label><input type="radio" name="ziel" value="${esc(h.id)}" ${h.id === (ziele.find(x => x.id !== '_') || ziele[0]).id ? 'checked' : ''}>
        <span>${esc(h.name)}${hatZiel(h) ? ` <span class="sehrklein t-pruefen">hat schon ${typ === '3d' ? 'eine 3D-Ansicht' : ARTEN[typ]} – wird getauscht</span>` : ''}</span></label>`).join('')}</div></div>
      ${typ === '3d' ? '<div class="hilfebox warn">Die 3D-Ansicht bekommt den Link der Position. Alte Links und gedruckte QR-Codes funktionieren danach nicht mehr. Der Umzug dauert etwa 1 Minute.</div>'
        : typ === 'plan' ? '<p class="klein matt">Der Plan wird zur gewählten Position verschoben (etwa 1 Minute).</p>'
        : '<p class="klein matt">Die Daten bleiben gespeichert, sie werden nur der gewählten Position angehängt – sofort.</p>'}
      <div class="modal-fuss"><button type="button" class="knopf leer" data-a="zu">Abbrechen</button><button class="knopf" type="submit">Zuordnen</button></div></form>`);
}
async function zuAusfuehren(typ, key, planId, zielId){
  const a = KONTEXT, ziel = halterListe(a).find(h => h.id === zielId); if (!ziel) return;
  if (UMHAENGEN.includes(typ)) { umhaengen(a, typ, key, zielId); toast(`${ARTEN[typ]} → ${ziel.name}.`); render(false); return; }
  if (!repoBereit()) { toast('Zuerst das Gerät freischalten (Verwaltung → Gerät).'); return; }
  if (typ === 'plan') {
    PLAN_LAEUFT[key] = {text:'Plan wird verschoben …'}; plaeneLaden(key, true);
    try { await planAuftrag(key, {schluessel:key, aktion:'verschieben', ids:[planId], ziel:ziel.key, von:ls.get('beta-name') || '', zeit:jetztIso(), dateien:[]}, []);
      planWarten(key, liste => !liste.some(x => x.id === planId)); delete PLAENE[ziel.key]; toast(`Plan wird zu «${ziel.name}» verschoben (etwa 1 Minute).`); }
    catch(e){ delete PLAN_LAEUFT[key]; toast('Verschieben fehlgeschlagen: ' + e.message); plaeneLaden(key, true); }
    return;
  }
  // 3D: Umzug auf Pages (Workflow «Zuordnen»), bei Bedarf Tausch mit der 3D-Ansicht des Ziels
  const id = neueId(), halter = halterVon(a, '3d', key);
  const titelVon = h => h ? (h.id === '_' ? (a.titel || 'Auftrag ' + a.nr) : posTitel(a, a.pos.find(p => p.id === h.id))) : '';
  try {
    ZU_LAEUFT[key] = ZU_LAEUFT[ziel.key] = `3D-Ansicht zieht um nach ${ziel.name} …`; render(false);
    const s = W.S(), repo = '/repos/' + s.repo, basis = BETA_SEITE ? 'beta' : 'main';
    const ref = await W.gh('GET', `${repo}/git/ref/heads/${basis}`), c = await W.gh('GET', `${repo}/git/commits/${ref.object.sha}`);
    const mb = await W.gh('POST', `${repo}/git/blobs`, {content:JSON.stringify({art:'3d', von:key, nach:ziel.key, id, titel_nach:titelVon(ziel), titel_von:titelVon(halter), wer:ls.get('beta-name') || '', zeit:jetztIso()}), encoding:'utf-8'});
    const t = await W.gh('POST', `${repo}/git/trees`, {base_tree:c.tree.sha, tree:[{path:'zuordnen_upload/auftrag.json', mode:'100644', type:'blob', sha:mb.sha}]});
    const k = await W.gh('POST', `${repo}/git/commits`, {message:`3D zuordnen: ${key} → ${ziel.key}`, tree:t.sha, parents:[ref.object.sha]});
    const zweig = ZW('zuordnen/') + `${key}-${jetztIso().replace(/[-:]/g, '').replace('T', '-').slice(0, 15)}`;
    await W.gh('POST', `${repo}/git/refs`, {ref:'refs/heads/' + zweig, sha:k.sha});
    toast('3D-Ansicht zieht um – etwa 1 Minute.');
    for (let i = 0; i < 45; i++) {
      await W.sleep(8000); await W.ladeJobs();
      if ((W.S().jobs || []).some(j => j.nr === ziel.key && j.verschoben === id)) { delete ZU_LAEUFT[key]; delete ZU_LAEUFT[ziel.key]; toast(`3D-Ansicht ist jetzt bei ${ziel.name}.`); render(false); return; }
      const r = await W.gh('GET', `${repo}/actions/runs?branch=${encodeURIComponent(zweig)}&per_page=1`).catch(() => null), run = r && (r.workflow_runs || [])[0];
      if (run && run.status === 'completed' && run.conclusion !== 'success') throw new Error('der Workflow «Zuordnen» ist fehlgeschlagen – Details unter GitHub → Actions → «Zuordnen».');
    }
    ZU_LAEUFT[key] = ZU_LAEUFT[ziel.key] = 'Umzug dauert länger als üblich – später neu laden (GitHub → Actions → «Zuordnen»).'; render(false);
  } catch(e){ delete ZU_LAEUFT[key]; delete ZU_LAEUFT[ziel.key]; toast('Umzug fehlgeschlagen: ' + e.message); render(false); }
}

// ---------- Pläne (PDF) je Auftrag/Position ----------
// Veröffentlicht verschlüsselt (Werkstatt-Passwort) wie die 3D-Seiten: <schlüssel>/plaene.json = Liste, <schlüssel>/plaene/<id>.json = PDF.
// Hochladen/Löschen: Commit auf plaene/<schlüssel>-<zeit> (Baum von beta/main + plaene_upload/) → Workflow «Pläne veröffentlichen».
const PLAENE = {}, PLAN_LAEUFT = {};
const u8b64 = b => Uint8Array.from(atob(b), c => c.charCodeAt(0));
async function entschluesselnBytes(P, pw){
  const base = await crypto.subtle.importKey('raw', new TextEncoder().encode(pw), 'PBKDF2', false, ['deriveKey']);
  const key = await crypto.subtle.deriveKey({name:'PBKDF2', salt:u8b64(P.s), iterations:P.n, hash:'SHA-256'}, base, {name:'AES-GCM', length:256}, false, ['decrypt']);
  const packed = await crypto.subtle.decrypt({name:'AES-GCM', iv:u8b64(P.i)}, key, u8b64(P.c));
  return await new Response(new Blob([packed]).stream().pipeThrough(new DecompressionStream('deflate-raw'))).arrayBuffer();
}
const planPfad = (key, rest) => encodeURIComponent(key) + '/' + rest + (rest.includes('?') ? '&' : '?') + 't=' + Date.now();
async function plaeneLaden(key, neu){
  if (PLAENE[key] && !neu) return;
  if (!PLAENE[key]) PLAENE[key] = {liste:[], laedt:true};
  try {
    const r = await fetch(planPfad(key, 'plaene.json'), {cache:'no-store'});
    if (r.status === 404) PLAENE[key] = {liste:[]};
    else if (!r.ok) throw new Error('Laden fehlgeschlagen (' + r.status + ')');
    else PLAENE[key] = {liste:JSON.parse(new TextDecoder().decode(await entschluesselnBytes(await r.json(), W.S().ansichtPw)))};
  } catch(e){ PLAENE[key] = {liste:[], fehler:e.message}; }
  const el = document.querySelector(`[data-plaene="${CSS.escape(key)}"]`); if (el) el.outerHTML = kartePlaene({nr:key});
  const kp = document.querySelector(`[data-kachel-plaene="${CSS.escape(key)}"]`); if (kp) kp.outerHTML = kachel(kachelPlaene({nr:key}));
  return PLAENE[key];
}
const groesse = n => n > 1e6 ? (n / 1e6).toFixed(1).replace('.', ',') + ' MB' : Math.max(1, Math.round(n / 1e3)) + ' KB';
function kartePlaene(d){
  const key = d.nr, pl = PLAENE[key], lauf = PLAN_LAEUFT[key];
  return `<div class="karte" data-modul="3d" data-plaene="${esc(key)}"><div class="zwischen"><h3 style="margin:0">Pläne</h3>
    <label class="knopf klein leer">+ PDF<input type="file" accept="application/pdf,.pdf" multiple hidden data-plan-datei="${esc(key)}"></label></div>
    ${lauf ? `<div class="hilfebox" style="margin:10px 0 0"><span class="cnc-dreh" aria-hidden="true"></span> ${esc(lauf.text)}</div>` : ''}
    ${!pl || pl.laedt ? '<p class="klein matt" style="margin-top:10px">Pläne werden geladen …</p>'
      : pl.fehler ? `<p class="klein t-fehler" style="margin-top:10px">Pläne nicht geladen: ${esc(pl.fehler)}</p>`
      : pl.liste.length ? `<ul class="liste-einfach" style="margin-top:8px">${pl.liste.map(x => `<li><span style="flex:1;min-width:0"><button class="textknopf plan-name" type="button" data-a="plan-oeffnen" data-key="${esc(key)}" data-id="${esc(x.id)}">${esc(x.name)}</button><br>
          <span class="sehrklein matt">${esc(groesse(x.groesse || 0))} · ${esc(kurz(x.zeit))}${x.von ? ' · ' + esc(x.von) : ''}</span></span>
          <button class="knopf klein leer" type="button" data-a="plan-oeffnen" data-key="${esc(key)}" data-id="${esc(x.id)}">Öffnen</button>
          ${zuKnopf('plan', key, x.id)}<button class="textknopf" type="button" data-a="plan-weg" data-key="${esc(key)}" data-id="${esc(x.id)}" aria-label="Plan entfernen">✕</button></li>`).join('')}</ul>
        <p class="sehrklein matt" style="margin-top:6px">Die Werkstatt sieht die Pläne in der 3D-Ansicht unter «Pläne».</p>`
      : '<p class="klein matt" style="margin-top:10px">Noch keine Pläne. «+ PDF» – Kundenplan, Produktionsplan, Details. Die Werkstatt sieht sie in der 3D-Ansicht unter «Pläne».</p>'}</div>`;
}
const alsB64 = f => new Promise((ok, nein) => { const r = new FileReader(); r.onload = () => ok(String(r.result).split(',')[1] || ''); r.onerror = () => nein(r.error); r.readAsDataURL(f); });
async function planAuftrag(key, auftragJson, dateien){
  const s = W.S(), repo = '/repos/' + s.repo, basis = BETA_SEITE ? 'beta' : 'main';
  const ref = await W.gh('GET', `${repo}/git/ref/heads/${basis}`), c = await W.gh('GET', `${repo}/git/commits/${ref.object.sha}`), tree = [];
  for (let i = 0; i < dateien.length; i++) {
    const b = await W.gh('POST', `${repo}/git/blobs`, {content:await alsB64(dateien[i]), encoding:'base64'});
    const pfad = `plaene_upload/datei-${String(i + 1).padStart(3, '0')}.pdf`; tree.push({path:pfad, mode:'100644', type:'blob', sha:b.sha});
    auftragJson.dateien.push({name:dateien[i].name, datei:pfad, groesse:dateien[i].size});
  }
  const mb = await W.gh('POST', `${repo}/git/blobs`, {content:JSON.stringify(auftragJson), encoding:'utf-8'});
  tree.push({path:'plaene_upload/auftrag.json', mode:'100644', type:'blob', sha:mb.sha});
  const t = await W.gh('POST', `${repo}/git/trees`, {base_tree:c.tree.sha, tree});
  const k = await W.gh('POST', `${repo}/git/commits`, {message:`Pläne ${auftragJson.aktion === 'weg' ? 'entfernen' : 'veröffentlichen'}: ${key}`, tree:t.sha, parents:[ref.object.sha]});
  await W.gh('POST', `${repo}/git/refs`, {ref:`refs/heads/${ZW('plaene/')}${key}-${jetztIso().replace(/[-:]/g, '').replace('T', '-').slice(0, 15)}`, sha:k.sha});
}
async function planWarten(key, fertig){
  for (let i = 0; i < 45; i++) {
    await W.sleep(8000);
    const pl = await plaeneLaden(key, true);
    if (pl && !pl.fehler && fertig(pl.liste)) { delete PLAN_LAEUFT[key]; plaeneLaden(key, true); toast('Pläne aktualisiert.'); return; }
  }
  PLAN_LAEUFT[key] = {text:'Dauert länger als üblich – später neu laden. Läuft auf GitHub unter Actions → «Pläne veröffentlichen».'}; plaeneLaden(key, true);
}
async function planHochladen(key, files){
  if (!repoBereit()) { toast('Zuerst das Gerät freischalten (Verwaltung → Gerät).'); return; }
  const dateien = [...files].filter(f => /\.pdf$/i.test(f.name) || f.type === 'application/pdf');
  if (dateien.length < files.length) toast('Nur PDF-Dateien – andere übersprungen.');
  if (!dateien.length) return;
  if (dateien.some(f => f.size > 40e6)) { toast('Eine Datei ist grösser als 40 MB – bitte verkleinern.'); return; }
  const id = neueId();
  PLAN_LAEUFT[key] = {text:`${mz(dateien.length, 'Plan wird', 'Pläne werden')} hochgeladen …`}; plaeneLaden(key, true);
  try {
    await planAuftrag(key, {schluessel:key, aktion:'hinzu', upload:id, von:ls.get('beta-name') || '', zeit:jetztIso(), dateien:[]}, dateien);
    PLAN_LAEUFT[key] = {text:'Wird verschlüsselt und veröffentlicht – dauert etwa 1 Minute.'}; plaeneLaden(key, true);
    planWarten(key, liste => liste.some(x => x.upload === id));
  } catch(e){ delete PLAN_LAEUFT[key]; toast('Hochladen fehlgeschlagen: ' + e.message); plaeneLaden(key, true); }
}

// Namen für «Zuständig»: aktive Benutzer (Verwaltung → Benutzer), sonst Projektleitung/Ticket-Namen
function personen(){
  const n = new Set(), b = Object.assign({}, B_INFO, (BENUTZER && BENUTZER.benutzer) || {});
  Object.values(b).forEach(x => { if (x && !x.weg && x.aktiv !== false && x.name) n.add(x.name); });
  if (!n.size) { auftraege().forEach(a => pl(a) && n.add(pl(a))); alleTickets().forEach(t => { if (t.zust) n.add(t.zust); }); if (ls.get('beta-name')) n.add(ls.get('beta-name')); }
  return [...n].sort((x, y) => x.localeCompare(y, 'de'));
}
// Name der Projektleitung eines Auftrags (pl = Kürzel → Name aus den Benutzern; sonst das Kürzel) – Standard für «Zuständig» bei Aufgaben (07.12.)
function plName(nr){
  const a = auftraege().find(x => x.nr === nr), k = a ? pl(a).trim() : ''; if (!k) return '';
  const b = Object.assign({}, B_INFO, (BENUTZER && BENUTZER.benutzer) || {});
  const u = Object.values(b).find(x => x && !x.weg && x.name && ((x.kuerzel || '').toLowerCase() === k.toLowerCase() || x.name.toLowerCase() === k.toLowerCase()));
  return u ? u.name : k;
}
// Projektleitung als Auswahl aus den Benutzern (Gruppe Admin/Projektleitung, Wert = Kürzel); ohne Benutzerliste Freitext – immer Pflicht (Wunsch Mathias 07.12.)
function plFeld(wert){
  const b = Object.assign({}, B_INFO, (BENUTZER && BENUTZER.benutzer) || {}), leute = [];
  Object.values(b).forEach(x => { if (x && !x.weg && x.aktiv !== false && x.name && ['admin', 'projektleitung'].includes(x.gruppe)) leute.push({w:x.kuerzel || x.name, t:x.kuerzel ? `${x.name} (${x.kuerzel})` : x.name}); });
  if (!leute.length) return `<input name="pl" value="${esc(wert)}" placeholder="z. B. MH" list="b-personen" required>`;
  leute.sort((x, y) => x.t.localeCompare(y.t, 'de'));
  if (wert && !leute.some(x => x.w.toLowerCase() === wert.toLowerCase())) leute.unshift({w:wert, t:wert + ' (bisher)'});
  return `<select name="pl" required><option value="">– wählen –</option>${leute.map(x => `<option value="${esc(x.w)}" ${x.w.toLowerCase() === String(wert).toLowerCase() ? 'selected' : ''}>${esc(x.t)}</option>`).join('')}</select>`;
}
function personenListe(){
  const n = new Set(); auftraege().forEach(a => pl(a) && n.add(pl(a))); alleTickets().forEach(t => { if (t.von) n.add(t.von); if (t.zust) n.add(t.zust); });
  return `<datalist id="b-personen">${[...n].sort().map(x => `<option value="${esc(x)}">`).join('')}</datalist>`;
}

// ---------- Aufmass ----------
const IKON = {
  tuer:'<svg width="46" height="46" viewBox="0 0 46 46" fill="none" stroke="currentColor" stroke-width="1.4"><path d="M10 42V5h26v37M15 42V9h16v33M27 25h2"/><path d="M4 42h38"/></svg>',
  raum:'<svg width="46" height="46" viewBox="0 0 46 46" fill="none" stroke="currentColor" stroke-width="1.4"><path d="M6 8h22v8h12v24H6z"/><path d="M40 6v8M38 6h4M38 14h4"/></svg>',
  plan:'<svg width="46" height="46" viewBox="0 0 46 46" fill="none" stroke="currentColor" stroke-width="1.4"><path d="M8 4h22l8 8v30H8zM30 4v8h8"/><path d="M13 30h20M13 27v6M33 27v6" stroke="#d84f3f"/></svg>',
};
function seiteAufmass(){
  const liste = [];
  auftraege().forEach(o => [o, ...(o.pos || []).map(q => q.daten)].forEach(a => {
    if (a.tu) liste.push({a, art:'Türe', stand:mz(a.tu.anzahl, 'Türe', 'Türen'), zeit:a.tu.zeit, href:`tueren.html?nr=${encodeURIComponent(a.nr)}&titel=${encodeURIComponent(a.titel)}&kunde=${encodeURIComponent(a.kunde)}`});
    if (a.ra) liste.push({a, art:'Raum', stand:`${mz(a.ra.raeume, 'Raum', 'Räume')}${a.ra.fertig ? ', ' + a.ra.fertig + ' abgeschlossen' : ''}`, zeit:a.ra.zeit, href:'#/raum/' + encodeURIComponent(a.nr), intern:true});
    if (a.pa) liste.push({a, art:'Plan', stand:a.pa.fertig != null ? `${a.pa.fertig} von ${mz(a.pa.blaetter, 'Blatt', 'Blättern')} abgeschlossen` : mz(a.pa.blaetter, 'Blatt', 'Blätter'), zeit:a.pa.zeit, href:`planaufmass.html?nr=${encodeURIComponent(a.nr)}&titel=${encodeURIComponent(a.titel)}`});
  }));
  liste.sort((x, y) => String(y.zeit || '').localeCompare(String(x.zeit || '')));
  $('#b-app').innerHTML = `<div class="bw">
  ${seitenkopf('Türe · Raum · Plan', 'Aufmass')}
  <div class="raster r3">
    <a class="karte klickbar kachel" href="tueren.html" style="color:inherit"><div class="zwischen" style="color:var(--b-akzent-text)">${IKON.tuer}</div>
      <div class="titel" style="font-size:22px;margin-top:10px;color:var(--b-stark)">Türe</div><p class="klein matt" style="margin:4px 0 0">Lichtmass, Wand, Rahmen, Anschlag, Beschläge – mit Skizze je Typ.</p><span class="weiter">Türaufmass öffnen ${PFEIL}</span></a>
    <a class="karte klickbar kachel" href="#/raum" style="color:inherit"><div class="zwischen" style="color:var(--b-akzent-text)">${IKON.raum}<span class="bchip akzent">neu</span></div>
      <div class="titel" style="font-size:22px;margin-top:10px;color:var(--b-stark)">Raum mit Höhen</div><p class="klein matt" style="margin:4px 0 0">Wände mit Winkel (freie Raumform), Höhen an jeder Ecke, Öffnungen, Installationen, Dachschräge.</p><span class="weiter">Raumaufmass öffnen ${PFEIL}</span></a>
    <a class="karte klickbar kachel" href="planaufmass.html" style="color:inherit"><div class="zwischen" style="color:var(--b-akzent-text)">${IKON.plan}</div>
      <div class="titel" style="font-size:22px;margin-top:10px;color:var(--b-stark)">Plan</div><p class="klein matt" style="margin:4px 0 0">Masslinien auf den Architektenplan, am Tablet ausfüllen.</p><span class="weiter">Planaufmass öffnen ${PFEIL}</span></a>
  </div>
  <div class="abschnitt"><h3>Laufende Aufmasse</h3>
  <div class="tw"><table class="tabelle mkarten"><thead><tr><th>Nr.</th><th>Objekt</th><th>Art</th><th>Stand</th><th>Geändert</th><th></th></tr></thead><tbody>
    ${liste.map(x => `<tr class="klickbar" data-href="${esc(x.href)}" ${x.intern ? '' : 'data-extern="1"'}><td class="tnr">${esc(x.a.nr)}</td><td class="m-haupt">${esc(x.a.titel || '–')}${x.a.archiv ? ' <span class="bchip matt">Archiv</span>' : ''}</td><td><span class="bchip">${x.art}</span></td><td>${esc(x.stand)}</td><td class="klein matt">${esc(kurz(x.zeit))}</td><td class="re matt">→</td></tr>`).join('') ||
      '<tr><td colspan="6" class="matt" style="text-align:center;padding:28px">Noch keine Aufmasse.</td></tr>'}
  </tbody></table></div></div></div>`;
}

// ---------- Tickets ----------
const T_PFAD = 'tickets/tickets.json';
const PRIO = {dringend:['Dringend','blockiert die Arbeit – sofort'], hoch:['Hoch','stört stark – diese Woche'], mittel:['Mittel','bald erledigen'], tief:['Tief','wenn Zeit ist']};
const PRIO_RANG = {dringend:0, hoch:1, mittel:2, tief:3};
const TSTATUS = {offen:['Offen','akzent'], quittiert:['Quittiert','hinweis'], in_arbeit:['In Arbeit','pruefen'], erledigt:['Erledigt','gut'], abgelehnt:['Abgelehnt','matt']};
const AKTIV = ['offen','quittiert','in_arbeit'];
const BEREICHE = ['Übersicht','Aufträge','Auftrag','Aufmass','3D-Ansicht','Tickets','Verwaltung','Allgemein'];
let TICKETS = ls.json('beta-tickets', {v:1, tickets:{}});
let T_FILTER = {status:'aktiv', typ:'alle', prio:'alle'};
const alleTickets = () => Object.values((TICKETS && TICKETS.tickets) || {}).filter(t => t && !t.weg);
const ticketSort = (a, b) => PRIO_RANG[a.prio] - PRIO_RANG[b.prio] || b.nr - a.nr;
// Zusammenführen je Ticket nach «zeit»; Kommentare und Fotos werden vereinigt; doppelte Nummern (zwei Geräte gleichzeitig) → jüngeres Ticket neu nummeriert
function ticketsMischen(a, b){
  const m = {};
  for (const quelle of [a, b]) for (const [id, t] of Object.entries((quelle && quelle.tickets) || {})) {
    const x = m[id];
    if (!x) { m[id] = JSON.parse(JSON.stringify(t)); continue; }
    const neuer = String(t.zeit || '') > String(x.zeit || '') ? t : x;
    const komm = {}; [...(x.komm || []), ...(t.komm || [])].forEach(k => { komm[k.id] = k; });
    m[id] = Object.assign({}, JSON.parse(JSON.stringify(neuer)), {komm:Object.values(komm).sort((p, q) => String(p.zeit).localeCompare(String(q.zeit))), fotos:[...new Set([...(x.fotos || []), ...(t.fotos || [])])]});
  }
  const liste = Object.values(m).sort((p, q) => String(p.erstellt).localeCompare(String(q.erstellt)) || String(p.id).localeCompare(String(q.id)));
  let max = Math.max(0, ...liste.map(t => +t.nr || 0)); const genutzt = new Set();
  liste.forEach(t => { if (!t.nr || genutzt.has(+t.nr)) t.nr = ++max; t.nr = +t.nr; genutzt.add(t.nr); });
  return {v:1, tickets:m};
}
async function ticketsSpeichern(nachricht){
  ls.set('beta-tickets', JSON.stringify(TICKETS));
  if (!repoBereit()) { toast('Nur auf diesem Gerät gespeichert – Gerät unter Verwaltung → Gerät freischalten.'); return; }
  try { TICKETS = await kontrolleSchreiben(T_PFAD, TICKETS, ticketsMischen, nachricht); ls.set('beta-tickets', JSON.stringify(TICKETS)); }
  catch(e){ toast('Speichern im Repo fehlgeschlagen: ' + e.message); }
  zeichne();
}
function seiteTickets(args, q){
  if (args[0] === 'neu') { history.replaceState(null, '', '#/tickets'); letzteRoute = '#/tickets'; seiteTickets([]); ticketFormular({bezug:q.get('bezug') || '', bereich:q.get('bereich') || '', typ:q.get('typ') || 'fehler', prio:q.get('prio') || ''}); return; }
  if (args[0]) return seiteTicket(+args[0]);
  const f = T_FILTER, alle = alleTickets(), aktiv = alle.filter(t => AKTIV.includes(t.status)), qq = SUCHE.tickets.toLowerCase();
  const liste = alle.filter(t => (f.status === 'alle' || (f.status === 'aktiv' ? AKTIV.includes(t.status) : !AKTIV.includes(t.status))) && (f.typ === 'alle' || t.typ === f.typ) && (f.prio === 'alle' || t.prio === f.prio)).sort(ticketSort);
  const farbe = p => p === 'dringend' ? 'var(--b-fehler)' : p === 'hoch' ? 'var(--b-pruefen)' : p === 'mittel' ? 'var(--b-hinweis)' : 'var(--b-matt)';
  $('#b-app').innerHTML = `<div class="bw">
  ${seitenkopf('Fehler und Wünsche', 'Tickets', '<button class="knopf" type="button" data-a="ticket-neu">+ Ticket</button>')}
  ${keinRepoHinweis()}
  <div class="raster r4" style="margin-bottom:20px">${Object.keys(PRIO).map(p => `<button type="button" class="kz ${f.prio === p ? 'an' : ''}" data-a="t-prio" data-wert="${p}">
    <div class="zahl" style="color:${farbe(p)}">${aktiv.filter(t => t.prio === p).length}</div><div class="was">${PRIO[p][0]}</div><div class="wo">${PRIO[p][1]}</div></button>`).join('')}</div>
  <div class="zwischen" style="margin-bottom:14px"><div class="zeile">
    <div class="filter">${[['aktiv','Offen / in Arbeit'],['erledigt','Erledigt / abgelehnt'],['alle','Alle']].map(x => `<button type="button" class="${f.status === x[0] ? 'an' : ''}" data-a="t-filter" data-feld="status" data-wert="${x[0]}">${x[1]}</button>`).join('')}</div>
    <div class="filter">${[['alle','Alle'],['fehler','Fehler'],['wunsch','Wünsche']].map(x => `<button type="button" class="${f.typ === x[0] ? 'an' : ''}" data-a="t-filter" data-feld="typ" data-wert="${x[0]}">${x[1]}</button>`).join('')}</div>
    ${f.prio !== 'alle' ? `<button class="textknopf" type="button" data-a="t-prio" data-wert="${f.prio}">Priorität «${PRIO[f.prio][0]}» aufheben</button>` : ''}</div>
    <input class="eingabe suche" type="search" placeholder="Suchen" data-suche="tickets" value="${esc(SUCHE.tickets)}" aria-label="Tickets suchen"></div>
  <div class="tw"><table class="tabelle mkarten"><thead><tr><th>Nr.</th><th>Priorität</th><th>Titel</th><th>Art</th><th>Status</th><th>Bereich</th><th>Gemeldet</th><th>Zuständig</th></tr></thead>
    <tbody id="b-liste">${liste.map(t => { const txt = (t.nr + ' ' + t.titel + ' ' + t.bereich + ' ' + t.bezug + ' ' + t.von).toLowerCase();
      return `<tr class="klickbar" data-href="#/tickets/${t.nr}" data-text="${esc(txt)}" ${qq && !txt.includes(qq) ? 'hidden' : ''}>
      <td class="tnr">#${t.nr}</td><td><span class="prio ${t.prio}">${PRIO[t.prio][0]}</span></td>
      <td class="m-haupt"><span style="color:var(--b-stark)">${esc(t.titel)}</span>${t.bezug ? `<div class="sehrklein matt">${esc(t.bezug)}</div>` : ''}</td>
      <td>${t.typ === 'fehler' ? '<span class="bchip fehler">Fehler</span>' : '<span class="bchip hinweis">Wunsch</span>'}</td>
      <td><span class="bchip ${TSTATUS[t.status][1]}">${TSTATUS[t.status][0]}</span></td><td class="klein">${esc(t.bereich)}</td>
      <td class="klein">${esc(t.von || '–')}<div class="sehrklein matt">${esc(kurz(t.erstellt))}</div></td><td class="klein m-leer">${t.zust ? `<span class="m-nur">Zuständig </span>${esc(t.zust)}` : '<span class="matt">–</span>'}</td></tr>`; }).join('') ||
      '<tr><td colspan="8" class="matt" style="text-align:center;padding:28px">Keine Tickets mit diesem Filter.</td></tr>'}</tbody></table></div>
  <p class="klein matt" style="margin-top:12px">Melden geht von jeder Seite über «Ticket melden» unten rechts – in der 3D-Ansicht direkt mit Position.</p></div>`;
}
function seiteTicket(nr){
  const t = alleTickets().find(x => x.nr === nr);
  if (!t) { $('#b-app').innerHTML = `<div class="bw"><p>Ticket #${esc(nr)} nicht gefunden. <a href="#/tickets">Zur Liste</a></p></div>`; return; }
  $('#b-app').innerHTML = `<div class="bw">
  ${seitenkopf('Ticket #' + t.nr, esc(t.titel), '', '<a href="#/tickets">Tickets</a> / #' + t.nr,
    `<span class="prio ${t.prio}">${PRIO[t.prio][0]}</span>${t.typ === 'fehler' ? '<span class="bchip fehler">Fehler</span>' : '<span class="bchip hinweis">Wunsch</span>'}<span class="bchip ${TSTATUS[t.status][1]}">${TSTATUS[t.status][0]}</span><span>gemeldet von ${esc(t.von || '–')} · ${esc(kurz(t.erstellt))}</span>`)}
  <div class="ticket-kopf">
    <div>
      <div class="karte"><h4>Beschreibung</h4><p style="white-space:pre-wrap">${esc(t.text) || '<span class="matt">Keine Beschreibung.</span>'}</p>
        <dl style="display:grid;grid-template-columns:90px minmax(0,1fr);gap:6px 12px;font-size:14px;margin:14px 0 0"><dt class="matt">Bereich</dt><dd style="margin:0">${esc(t.bereich)}</dd><dt class="matt">Bezug</dt><dd style="margin:0">${t.bezug ? bezugLink(t.bezug) : '–'}</dd></dl>
        ${(t.fotos || []).length ? `<h4 style="margin-top:16px">Fotos</h4><div class="fotos">${t.fotos.map(p => `<button type="button" class="foto" data-foto="${esc(p)}" data-a="foto-gross" aria-label="Foto ansehen">…</button>`).join('')}</div>` : ''}</div>
      <div class="karte" style="margin-top:16px"><h4>Verlauf</h4>
        <div class="kommentar"><div class="wer">${esc(t.von || '–')} · ${esc(kurz(t.erstellt))}</div>Ticket erfasst (${PRIO[t.prio][0]})</div>
        ${(t.komm || []).map(k => `<div class="kommentar"><div class="wer">${esc(k.wer || '–')} · ${esc(kurz(k.zeit))}</div>${esc(k.text)}</div>`).join('')}
        <form data-form="kommentar" data-id="${esc(t.id)}" style="margin-top:14px">
          <label class="feld"><span>Kommentar</span><textarea name="text" required placeholder="Antwort, Rückfrage, Lösung …"></textarea></label>
          <label class="feld"><span>Dein Name</span><input name="wer" value="${esc(ls.get('beta-name') || '')}" list="b-personen" required></label>
          <button class="knopf klein" type="submit">Kommentar senden</button></form>${personenListe()}</div>
    </div>
    <div class="karte"><h4>Bearbeitung</h4>
      <form data-form="ticket-status" data-id="${esc(t.id)}">
        <label class="feld"><span>Status</span><select name="status">${Object.keys(TSTATUS).map(x => `<option value="${x}" ${x === t.status ? 'selected' : ''}>${TSTATUS[x][0]}</option>`).join('')}</select></label>
        <label class="feld"><span>Priorität</span><select name="prio">${Object.keys(PRIO).map(x => `<option value="${x}" ${x === t.prio ? 'selected' : ''}>${PRIO[x][0]}</option>`).join('')}</select></label>
        <p class="sehrklein matt" style="margin-top:-8px">${Object.keys(PRIO).map(x => `<b>${PRIO[x][0]}</b>: ${PRIO[x][1]}`).join(' · ')}</p>
        <label class="feld"><span>Zuständig</span><input name="zust" value="${esc(t.zust || '')}" list="b-personen"></label>
        <button class="knopf voll" type="submit">Speichern</button></form>
    </div>
  </div></div>`;
  $$('[data-foto]').forEach(async b => { try { b.style.backgroundImage = `url("${await fotoUrl(b.dataset.foto)}")`; b.textContent = ''; } catch(e){ b.textContent = 'Foto'; } });
}
function bezugLink(bezug){
  const m = String(bezug).match(/Auftrag\s+([0-9A-Za-z_-]+)/);
  return m ? `<a href="#/auftrag/${esc(encodeURIComponent(m[1]))}">${esc(bezug)}</a>` : esc(bezug);
}
function ticketFormular(vor){
  vor = vor || {};
  const r = aktuell();
  const bereich = vor.bereich || {'':'Übersicht', auftraege:'Aufträge', auftrag:'Auftrag', aufmass:'Aufmass', tickets:'Tickets', verwaltung:'Verwaltung'}[r.name] || 'Allgemein';
  const bezug = vor.bezug != null && vor.bezug !== '' ? vor.bezug : (r.name === 'auftrag' ? 'Auftrag ' + (r.args[0] || '') : '');
  modal(`<h3>${vor.typ === 'wunsch' ? 'Wunsch melden' : 'Ticket melden'}</h3><form data-form="ticket">
    <div class="feld"><span>Art</span><div class="wahl2"><label><input type="radio" name="typ" value="fehler" ${vor.typ !== 'wunsch' ? 'checked' : ''}> Fehler</label><label><input type="radio" name="typ" value="wunsch" ${vor.typ === 'wunsch' ? 'checked' : ''}> Wunsch</label></div></div>
    <label class="feld"><span>Titel</span><input name="titel" required maxlength="140" placeholder="Kurz: Was ist los?" value="${esc(vor.titel || '')}"></label>
    <div class="feld"><span>Priorität</span><div class="wahlliste">${Object.keys(PRIO).map(p => `<label><input type="radio" name="prio" value="${p}" ${p === (vor.prio || 'mittel') ? 'checked' : ''}><span class="prio ${p}">${PRIO[p][0]}</span><span class="klein matt">${PRIO[p][1]}</span></label>`).join('')}</div></div>
    <label class="feld"><span>Beschreibung</span><textarea name="text" placeholder="Was hast du gemacht, was ist passiert, was hättest du erwartet?"></textarea></label>
    <div class="raster r2"><label class="feld"><span>Bereich</span><select name="bereich">${BEREICHE.map(b => `<option ${b === bereich ? 'selected' : ''}>${b}</option>`).join('')}</select></label>
      <label class="feld"><span>Bezug</span><input name="bezug" value="${esc(bezug)}" placeholder="z. B. Auftrag 26431 · Pos. 2.15"></label></div>
    <div class="raster r2"><label class="feld"><span>Dein Name</span><input name="von" required value="${esc(ls.get('beta-name') || '')}" list="b-personen"></label>
      <div class="feld"><span>Fotos (optional)</span><div class="zeile"><label class="knopf klein leer">Fotos wählen<input name="fotos" type="file" accept="image/*" multiple hidden data-fotozahl-quelle></label><span class="klein matt" data-fotozahl>keine</span></div></div></div>
    ${personenListe()}
    <div class="modal-fuss"><button type="button" class="knopf leer" data-a="zu">Abbrechen</button><button class="knopf" type="submit">Ticket senden</button></div></form>`);
}
async function ticketAnlegen(d, dateien){
  const id = neueId(), z = jetztIso();
  ls.set('beta-name', d.von);
  const nr = Math.max(0, ...alleTickets().map(t => t.nr || 0)) + 1;
  const t = {id, nr, typ:d.typ, prio:d.prio, status:d.status || 'offen', titel:d.titel.trim(), text:(d.text || '').trim(), bereich:d.bereich, bezug:(d.bezug || '').trim(), von:d.von.trim(), zust:'', erstellt:z, zeit:z, komm:[], fotos:[]};
  if (dateien.length && repoBereit()) {
    toast('Fotos werden hochgeladen …');
    for (let i = 0; i < dateien.length; i++) {
      try { const {blob} = await bildVerkleinern(dateien[i], 1600); const pfad = `tickets/fotos/${id}-${i + 1}.jpg`; await dateiSchreiben(pfad, blob, `Ticket #${nr}: Foto ${i + 1}`); t.fotos.push(pfad); }
      catch(e){ toast('Foto ' + (i + 1) + ' nicht gespeichert: ' + e.message); }
    }
  } else if (dateien.length) toast('Fotos brauchen ein freigeschaltetes Gerät – Ticket ohne Fotos gespeichert.');
  TICKETS.tickets[id] = t;
  await ticketsSpeichern(`Ticket #${nr}: ${t.titel}`);
  const neu = alleTickets().find(x => x.id === id);
  toast(`Ticket #${neu ? neu.nr : nr} erfasst (${PRIO[t.prio][0]}).`);
  return neu || t;
}

// ---------- Gerätetest (Verwaltung → Gerät): prüft, was die Beta auf diesem Gerät braucht; Ergebnis als Ticket ----------
let GTEST = null;
const kurzUA = () => { const u = navigator.userAgent;
  const geraet = /iPad/.test(u) || (/Macintosh/.test(u) && navigator.maxTouchPoints > 1) ? 'iPad' : /iPhone/.test(u) ? 'iPhone' : (u.match(/Android [\d.]+; ([^;)]+)/) || [])[1] ? 'Android ' + u.match(/Android [\d.]+; ([^;)]+)/)[1] : /Android/.test(u) ? 'Android' : /Windows/.test(u) ? 'Windows-PC' : /Macintosh/.test(u) ? 'Mac' : /Linux/.test(u) ? 'Linux' : 'Gerät';
  const browser = /EdgA?\//.test(u) ? 'Edge' : /CriOS|Chrome\//.test(u) ? 'Chrome' : /FxiOS|Firefox\//.test(u) ? 'Firefox' : /Safari\//.test(u) ? 'Safari' : 'Browser';
  return geraet + ' · ' + browser; };
async function geraetPruefen(){
  const r = [], add = (name, ok, text) => r.push({name, ok, text});
  add('Gerät', null, `${kurzUA()} · Bildschirm ${innerWidth}×${innerHeight}, Pixeldichte ${devicePixelRatio}${matchMedia('(pointer: coarse)').matches ? ', Touch' : ''}`);
  try { const c = document.createElement('canvas'), gl = c.getContext('webgl2') || c.getContext('webgl');
    if (!gl) add('3D-Grafik', false, 'kein WebGL – die 3D-Ansicht geht auf diesem Gerät nicht');
    else { const i = gl.getExtension('WEBGL_debug_renderer_info'); add('3D-Grafik', true, (gl instanceof WebGL2RenderingContext ? 'WebGL 2' : 'WebGL 1') + (i ? ' · ' + gl.getParameter(i.UNMASKED_RENDERER_WEBGL) : '') + ' · Textur bis ' + gl.getParameter(gl.MAX_TEXTURE_SIZE) + ' px'); }
  } catch(e){ add('3D-Grafik', false, e.message); }
  try { localStorage.setItem('gtest', '1'); const ok = localStorage.getItem('gtest') === '1'; localStorage.removeItem('gtest');
    const db = await new Promise((j, n) => { const q = indexedDB.open('gtest', 1); q.onsuccess = () => j(q.result); q.onerror = () => n(q.error); }); db.close(); indexedDB.deleteDatabase('gtest');
    let platz = ''; try { const e = await navigator.storage.estimate(); platz = ` · frei ca. ${Math.round((e.quota - e.usage) / 1e6)} MB`; } catch(e){}
    add('Speicher (offline Aufmass, Fotos)', ok, (ok ? 'Gerätespeicher und Datenbank ok' : 'Gerätespeicher gesperrt (privater Modus?)') + platz);
  } catch(e){ add('Speicher (offline Aufmass, Fotos)', false, 'Datenbank nicht verfügbar: ' + e.message); }
  try { const k = 'caches' in window ? (await caches.keys()).filter(x => x.startsWith('werkstatt')) : [];
    const da = !!(navigator.serviceWorker && navigator.serviceWorker.controller) || k.length > 0;
    add('Offline-Kopie', da || null, da ? 'gespeichert' + (k.length ? ': ' + k.join(', ') : '') : 'noch keine – wird beim nächsten Laden angelegt'); } catch(e){ add('Offline-Kopie', null, 'nicht verfügbar: ' + e.message); }
  add('Kamera (Fotos, Etikett scannen)', !!(navigator.mediaDevices && navigator.mediaDevices.getUserMedia), (navigator.mediaDevices && navigator.mediaDevices.getUserMedia ? 'Kamera ansprechbar' : 'keine Kamera-Schnittstelle') + ('BarcodeDetector' in window ? ' · Etiketten-Erkennung eingebaut' : ' · Etiketten über Zusatzprogramm (zxing)'));
  if (navigator.bluetooth) { let v = null; try { v = navigator.bluetooth.getAvailability ? await navigator.bluetooth.getAvailability() : true; } catch(e){}
    add('Bluetooth (Bosch-Laser)', v !== false, v === false ? 'Bluetooth ist ausgeschaltet oder fehlt' : 'verfügbar – unten «Bosch testen»'); }
  else add('Bluetooth (Bosch-Laser)', null, 'nicht in diesem Browser – Bosch geht nur mit Chrome auf Android oder PC (iPhone/iPad: Masse von Hand eintippen)');
  let ar = false; try { ar = !!(navigator.xr && await navigator.xr.isSessionSupported('immersive-ar')); } catch(e){}
  add('AR (Möbel im Raum)', ar || null, ar ? 'unterstützt' : 'nicht auf diesem Gerät (nur Android mit ARCore und Chrome)');
  add('Freischaltung', repoBereit(), repoBereit() ? 'freigeschaltet – Speichern für alle Geräte' : 'nicht freigeschaltet – Eingaben bleiben auf dem Gerät');
  add('Netz', navigator.onLine, navigator.onLine ? 'online' : 'offline');
  return r;
}
function gtestZeigen(){
  const el = $('#b-gtest'); if (!el || !GTEST) return;
  el.innerHTML = `<ul class="liste-einfach gtest">${GTEST.liste.map(x => `<li><span class="gt-${x.ok === true ? 'ok' : x.ok === false ? 'nein' : 'info'}">${x.ok === true ? '✓' : x.ok === false ? '✗' : 'ℹ'}</span><span><b>${esc(x.name)}</b><br><span class="klein matt">${esc(x.text)}</span></span></li>`).join('')}
    ${GTEST.bosch ? `<li><span class="gt-${GTEST.bosch.ok ? 'ok' : 'nein'}">${GTEST.bosch.ok ? '✓' : '✗'}</span><span><b>Bosch-Messung</b><br><span class="klein matt">${esc(GTEST.bosch.text)}</span></span></li>` : ''}</ul>`;
}
function gtestText(){ return [...GTEST.liste, ...(GTEST.bosch ? [{name:'Bosch-Messung', ok:GTEST.bosch.ok, text:GTEST.bosch.text}] : [])]
  .map(x => `${x.ok === true ? '✓' : x.ok === false ? '✗' : '·'} ${x.name}: ${x.text}`).join('\n') + '\n\n' + navigator.userAgent; }

// ---------- Verwaltung ----------
const V_REITER = [['benutzer','Benutzer'],['gruppen','Gruppen und Rechte'],['protokoll','Protokoll'],['firma','Firma und Logo'],['materialien','Materialien'],['geraet','Gerät']];
const STUFE = ['Kein Zugriff','Ansehen','Bearbeiten'];
const MODULE = [
  {k:'uebersicht', t:'Übersicht', d:'aktuelle Aufträge', stufen:[0,1]},
  {k:'auftraege', t:'Aufträge', d:'Liste, Auftragsseite, Archiv · Bearbeiten: anlegen, archivieren', stufen:[0,1,2]},
  {k:'aufmass', t:'Aufmass', d:'Türe, Raum, Plan · Bearbeiten: erfassen, abschliessen', stufen:[0,1,2]},
  {k:'3d', t:'3D-Ansicht', d:'Werkstattansicht, Etikett scannen · Bearbeiten: DWG/DXF + STK hochladen', stufen:[0,1,2]},
  {k:'bearbeitungen', t:'3D: Bearbeitungen', d:'Bohrungen und Nuten beim Antippen eines Teils', stufen:[0,1]},
  {k:'cnc', t:'CNC-Check', d:'Befunde der CNC-Vorabkontrolle · Bearbeiten: prüfen lassen, quittieren', stufen:[0,1,2]},
  {k:'kunde', t:'Kundenlink', d:'3D-Link mit eigenem Passwort (Etappe 2)', stufen:[0,1,2]},
  {k:'planung', t:'Planung', d:'Produktion und Montage · Ansehen: Programm der Werkstatt, erledigt melden · Bearbeiten: einplanen, Mitarbeiter, Abwesenheiten', stufen:[0,1,2]},
  {k:'zeit', t:'Zeit', d:'Zeiterfassung · Ansehen: stempeln und Rapport der letzten 7 Tage · Bearbeiten: alles korrigieren, Übersicht', stufen:[0,1,2]},
  {k:'adressen', t:'Adressen', d:'Kunden, Planer, Lieferanten · Ansehen: Kontakte sehen · Bearbeiten: erfassen, importieren, zuordnen', stufen:[0,1,2]},
  {k:'kalkulation', t:'Kalkulation', d:'Vorkalkulation mit Standardbausteinen · Bearbeiten: kalkulieren, Bausteine und Ansätze pflegen', stufen:[0,1,2]},
  {k:'aufgaben', t:'Aufgaben', d:'To-do je Auftrag · Ansehen: sehen und eigene abhaken · Bearbeiten: erfassen, zuweisen, ändern', stufen:[0,1,2]},
  {k:'tickets', t:'Tickets', d:'Ansehen: melden und alle sehen · Bearbeiten: Status, Priorität, zuweisen', stufen:[0,1,2]},
  {k:'verwaltung', t:'Verwaltung', d:'Firma, Logo, Gruppen – nur Admin', stufen:[0,2], fix:true},
];
const GRUPPEN_STANDARD = {      // Entscheid Mathias 30.11.: drei Gruppen
  admin:{name:'Verwaltung / Admin', r:{uebersicht:1, auftraege:2, aufmass:2, '3d':2, bearbeitungen:1, cnc:2, kunde:2, aufgaben:2, planung:2, kalkulation:2, zeit:2, adressen:2, tickets:2, verwaltung:2}},
  projektleitung:{name:'Projektleitung / AVOR', r:{uebersicht:1, auftraege:2, aufmass:2, '3d':2, bearbeitungen:1, cnc:2, kunde:2, aufgaben:2, planung:2, kalkulation:2, zeit:2, adressen:2, tickets:2, verwaltung:0}},
  werkstatt:{name:'Werkstatt', r:{uebersicht:1, auftraege:1, aufmass:0, '3d':1, bearbeitungen:1, cnc:0, kunde:0, aufgaben:1, planung:1, kalkulation:0, zeit:1, adressen:1, tickets:1, verwaltung:0}},
};
let RECHTE = ls.json('beta-rechte', {v:1, zeit:'', gruppen:JSON.parse(JSON.stringify(GRUPPEN_STANDARD))});

// ---------- Persönliche Logins und Rechte (nur Beta, Wunsch Mathias 30.11.) ----------
// Anmeldung: index.html probiert das Passwort gegen zugang.json.benutzer (je Person verschlüsselt) → S.benutzer = {id, …}.
// Name/Kürzel/Gruppe + Rechte stehen verschlüsselt (Werkstatt-Passwort) in benutzer.json auf der Beta-Seite; Geräte mit Upload-Schlüssel
// lesen zusätzlich verwaltung/benutzer.json + rechte.json direkt. Beta-Passwort = Admin-Notzugang (alles erlaubt).
// Rechte wirken nur in der Oberfläche (Knöpfe/Bereiche ausblenden) – echte Durchsetzung erst mit eigenem Server.
let B_INFO = ls.json('beta-benutzer-info', {});      // veröffentlichte Angaben {id: {name, kuerzel, gruppe, zeit}} (auch ohne Upload-Schlüssel lesbar)
const ICH = () => {
  const b = W && W.S().benutzer; if (!b) return null;
  const x = (BENUTZER.benutzer || {})[b.id], y = B_INFO[b.id], i = !x ? y : !y ? x : (String(x.zeit || '') >= String(y.zeit || '') ? x : y);
  return Object.assign({}, b, i || {}, {id:b.id, not:!!b.not});
};
async function benutzerVeroeffentlichtLaden(){
  const s = W.S();
  if (s.benutzer && !s.benutzer.not) {
    try { const enc = await W.fetchJSON('benutzer.json');
      if (enc) { const d = JSON.parse(await W.decrypt(enc, s.ansichtPw)); B_INFO = d.benutzer || {}; ls.set('beta-benutzer-info', JSON.stringify(B_INFO));
        if (d.rechte && String(d.rechte.zeit || '') > String(RECHTE.zeit || '')) { RECHTE = d.rechte; ls.set('beta-rechte', JSON.stringify(RECHTE)); } } } catch(e){}
  }
  const ich = ICH();
  if (ich && !ich.not && ich.name) { ls.set('beta-name', ich.name); ls.set('kuerzel', ich.kuerzel || ich.name); }
  ls.set('protokoll-wer', ich ? (ich.not ? (ls.get('beta-name') ? ls.get('beta-name') + ' (Admin)' : 'Admin') : (ich.name || ich.id)) : null);
  ls.set('beta-bearb', recht('bearbeitungen') >= 1 ? null : '0');     // 3D-Ansicht: Bearbeitungen nur mit Recht
  ls.set('beta-recht-3d', String(recht('3d')));                       // 3D-Ansicht: Farbe je Teil ändern nur mit «Bearbeiten» (14.12.)
  if (ls.get('beta-sync-offen')) spaeterVeroeffentlichen();          // beim letzten Mal nicht mehr veröffentlicht → nachholen
}
// Modul, das nach dem Speichern der Rechte dazukam (z. B. Aufgaben 03.12.): Standard der Gruppe, sonst kein Zugriff
const rWert = (k, g, m) => { const v = (g.r || {})[m]; return +(v != null ? v : (((GRUPPEN_STANDARD[k] || {}).r || {})[m] || 0)); };
function recht(m){
  const b = W && W.S().benutzer;
  if (!b || b.not) return 2;                               // Beta-Passwort (Notzugang) oder alte Anmeldung: alles
  const ich = ICH(), g = (RECHTE.gruppen || {})[ich.gruppe];
  if (m === 'verwaltung') return ich.gruppe === 'admin' ? 2 : 0;
  if (!g) return m === 'uebersicht' ? 1 : 0;
  return rWert(ich.gruppe, g, m);
}
const SEITE_MODUL = {'':'uebersicht', auftraege:'auftraege', auftrag:'auftraege', aufmass:'aufmass', raum:'aufmass', cnc:'cnc', 'cnc-quitt':'cnc', aufgaben:'aufgaben', planung:'planung', kalkulation:'kalkulation', zeit:'zeit', adressen:'adressen', tickets:'tickets', verwaltung:'verwaltung'};
// Aktionen/Formulare, die etwas ändern → brauchen «Bearbeiten» im jeweiligen Modul
const SCHREIB = {
  auftraege:['auftrag-neu','archiv','phase','foto-weg','pos-phase','pos-neu','pos-bearb','pos-weg','plan-weg'],
  aufmass:['r-auftrag-neu','r-neu','r-boden','r-fertig','r-glm','r-hoehe-plus','r-inst-plus','r-loeschen','r-oeff-plus','r-wand-minus','r-wand-plus','r-weg'],
  cnc:['cnc-neu','cnc-erneut','cnc-quitt','cnc-quitt-weg','cnc-lauf-weg'],
  aufgaben:['af-neu','af-weg'],
  tickets:['t-prio'],
  verwaltung:['firma-speichern','firma-standard','farbe-standard','logo-standard','gruppe-neu','rechte-standard','benutzer-neu','benutzer-bearb'],
};
const SCHREIB_FORM = {auftraege:['angaben','auftrag-neu','pos'], aufmass:['r-auftrag','r-neu'], cnc:['cnc-quitt','cnc-start'], aufgaben:['aufgabe'], tickets:['ticket-status'], verwaltung:['gruppe','benutzer']};
const ZU_MODUL = {'3d':'3d', plan:'auftraege', tu:'aufmass', pa:'aufmass', ra:'aufmass', cnc:'cnc'};
function schreibModul(el){
  const a = el.dataset && el.dataset.a, f = el.dataset && el.dataset.form;
  if (a === 'zu-start') return ZU_MODUL[el.dataset.typ] || 'auftraege';
  for (const [m, l] of Object.entries(SCHREIB)) if (a && l.includes(a)) return m;
  for (const [m, l] of Object.entries(SCHREIB_FORM)) if (f && l.includes(f)) return m;
  if (el.dataset && el.dataset.planDatei !== undefined) return 'auftraege';
  return null;
}
const darf = el => { const m = schreibModul(el); return !m || recht(m) >= 2; };
// nach jedem Zeichnen: was nicht erlaubt ist, ausblenden; Namensfelder mit dem eigenen Namen füllen
let rechteBeob = null;
function rechteAnwenden(){
  if (!root) return;
  const ich = ICH(), wer = $('#b-wer');
  if (wer) wer.textContent = ich ? (ich.not ? 'Admin (Notzugang)' : (ich.name || 'Angemeldet')) : '';
  const tk = $('.ticket-knopf', root); if (tk) tk.hidden = recht('tickets') < 1;
  if (!ich || ich.not) return;
  $$('[data-a],[data-plan-datei]', root).forEach(el => { if (darf(el)) return;
    if (el.dataset.a === 'phase' || el.dataset.a === 'pos-phase') { el.disabled = true; return; }      // Phase sichtbar lassen, nur nicht änderbar
    const z = el.dataset.planDatei !== undefined ? el.closest('label') || el : el; z.hidden = true; });
  $$('form[data-form]', root).forEach(f => { if (!darf(f)) $$('input,select,textarea,button', f).forEach(x => { x.disabled = true; }); });
  $$('[data-modul]', root).forEach(el => { el.hidden = recht(el.dataset.modul) < 1; });
  $$('[data-modul-schreib]', root).forEach(el => { el.hidden = recht(el.dataset.modulSchreib) < 2; });
  if (recht('aufmass') < 2) $$('a[href^="tueren.html"],a[href^="planaufmass.html"]', root).forEach(a => { if (/Beginnen/.test(a.textContent)) a.hidden = true; });
  const r = aktuell(), m = SEITE_MODUL[r.name];
  if (m && m !== 'tickets' && m !== 'verwaltung' && m !== 'aufgaben' && recht(m) === 1) $$('#b-app input:not([data-suche]):not([type=search]),#b-app select,#b-app textarea', root).forEach(x => { if (!x.closest('#upload')) x.disabled = true; });
  if (ich.name) $$('input[name=wer],input[name=von]', root).forEach(x => { if (x.closest('[data-form]') && x.dataset.ich !== '1') { x.value = ich.name; x.readOnly = true; x.dataset.ich = '1'; } });
}
function rechteBeobachten(){
  if (rechteBeob || !root) return;
  let t = null; rechteBeob = new MutationObserver(() => { if (!t) t = requestAnimationFrame(() => { t = null; rechteAnwenden(); }); });
  rechteBeob.observe(root, {childList:true, subtree:true});
}
function keinZugriff(){
  const erst = navListe()[0];
  $('#b-app').innerHTML = `<div class="bw">${seitenkopf('Kein Zugriff', 'Dieser Bereich ist für deine Gruppe gesperrt')}
    <p>Wenn du ihn brauchst, frag Mathias (Verwaltung → Gruppen und Rechte).</p>${erst ? `<p><a class="knopf" href="#/${erst[0]}">Zu «${esc(erst[1])}»</a></p>` : ''}</div>`;
}

// ---------- Protokoll (Verwaltung, nur Admin; Wunsch Mathias 30.11.) ----------
// Quelle: Commits im Branch «kontrolle» (jede gespeicherte Änderung) + Workflow-Läufe (Upload/3D, CNC, Pläne, Zuordnen).
// Wer: seit 30.11. hängen alle Speicherstellen « · von <Name>» an die Commit-Meldung (localStorage protokoll-wer); ältere Einträge ohne Namen.
const PROT = {eintraege:null, seite:0, mehr:true, laedt:false, fehler:'', filter:{wer:'', bereich:'', q:''}};
const PROT_WF = {'3D-Ansicht erzeugen':'3D / Upload', 'CNC-Vorabkontrolle':'CNC-Check', 'CNC-Prüfung':'CNC-Check', 'Pläne veröffentlichen':'Pläne', 'Zuordnen':'Zuordnen'};
function protBereich(t){
  return /^Verwaltung/.test(t) ? 'Verwaltung' : /^Ticket/.test(t) ? 'Tickets' : /aufmass|Tür|Raum/i.test(t) ? 'Aufmass'
    : /^Übersicht|^Auftrag|Archiv/.test(t) ? 'Aufträge' : /CNC/.test(t) ? 'CNC-Check' : /Aufmass-Hilfe|Kontrolle/i.test(t) ? 'Aufmass-Hilfe' : 'Sonstiges';
}
function protZerlegen(msg){
  const z = String(msg || '').split('\n')[0], m = z.match(/^(.*) · von (.+)$/);
  return m ? {was:m[1], wer:m[2]} : {was:z, wer:''};
}
async function protLaden(weiter){
  if (PROT.laedt || !repoBereit()) return; PROT.laedt = true; PROT.fehler = '';
  const repo = '/repos/' + W.S().repo;
  try {
    if (!weiter) { PROT.eintraege = []; PROT.seite = 0; PROT.mehr = true; }
    const s = ++PROT.seite, neu = [];
    const c = await W.gh('GET', `${repo}/commits?sha=${DBRANCH}&per_page=100&page=${s}`);
    for (const x of c || []) { const z = protZerlegen(x.commit.message);
      if (/: Auftragsliste$|Index$/.test(z.was)) continue;          // Begleit-Commits (Liste/Index) – die eigentliche Änderung steht daneben
      neu.push({zeit:x.commit.author.date, wer:z.wer, was:z.was, bereich:protBereich(z.was)}); }
    if (s === 1) {
      const r = await W.gh('GET', `${repo}/actions/runs?per_page=100`).catch(() => null);
      for (const x of (r && r.workflow_runs) || []) { const b = PROT_WF[x.name]; if (!b || /^(beta|main)$/.test(x.head_branch)) continue;
        const z = protZerlegen((x.head_commit || {}).message);
        neu.push({zeit:x.created_at, wer:z.wer, was:z.was || x.head_branch, bereich:/^uebersicht\//.test(x.head_branch) ? 'Aufträge' : b,
          status:x.status !== 'completed' ? 'läuft' : x.conclusion === 'success' ? '' : 'fehlgeschlagen', url:x.html_url}); }
    }
    PROT.mehr = (c || []).length === 100;
    PROT.eintraege = PROT.eintraege.concat(neu).sort((a, b) => String(b.zeit).localeCompare(String(a.zeit)));
  } catch(e){ PROT.fehler = e.message; }
  PROT.laedt = false;
  if (aktuell().name === 'verwaltung' && aktuell().args[0] === 'protokoll') vProtokoll();
}
function protGefiltert(){
  const f = PROT.filter, q = f.q.toLowerCase(), aus = [];
  for (const e of PROT.eintraege || []) {
    if (f.wer && (e.wer || '–') !== f.wer) continue; if (f.bereich && e.bereich !== f.bereich) continue;
    if (q && !(e.was + ' ' + e.wer).toLowerCase().includes(q)) continue;
    const l = aus[aus.length - 1];   // gleiche Änderung derselben Person kurz hintereinander zusammenfassen (z. B. Rechte-Matrix)
    if (l && l.was === e.was && l.wer === e.wer && !e.status && !l.status && Math.abs(new Date(l.bis || l.zeit) - new Date(e.zeit)) < 15 * 60000) { l.n = (l.n || 1) + 1; l.bis = e.zeit; continue; }
    aus.push(Object.assign({}, e));
  }
  return aus;
}
function vProtokoll(){
  const el = $('#b-v'); if (!el) return;
  if (!repoBereit()) { el.innerHTML = keinRepoHinweis(); return; }
  if (!PROT.eintraege && !PROT.laedt) { protLaden(false); }
  const alle = PROT.eintraege || [], liste = protGefiltert(), f = PROT.filter;
  const wers = [...new Set(alle.map(e => e.wer || '–'))].sort(), bereiche = [...new Set(alle.map(e => e.bereich))].sort();
  el.innerHTML = `<div class="zwischen" style="margin-bottom:12px;gap:10px;flex-wrap:wrap"><h3 style="margin:0">Protokoll</h3>
    <div class="zeile" style="flex-wrap:wrap">
      <select class="eingabe" data-prot="wer" aria-label="Person"><option value="">Alle Personen</option>${wers.map(w => `<option ${w === f.wer ? 'selected' : ''}>${esc(w)}</option>`).join('')}</select>
      <select class="eingabe" data-prot="bereich" aria-label="Bereich"><option value="">Alle Bereiche</option>${bereiche.map(w => `<option ${w === f.bereich ? 'selected' : ''}>${esc(w)}</option>`).join('')}</select>
      <input class="eingabe suche" type="search" data-prot="q" value="${esc(f.q)}" placeholder="Suchen: Auftrag, Ticket …" aria-label="Protokoll durchsuchen">
      <button class="knopf klein leer" type="button" data-a="prot-neu">Aktualisieren</button></div></div>
  ${PROT.fehler ? `<p class="t-fehler klein">Protokoll nicht geladen: ${esc(PROT.fehler)}</p>` : ''}
  ${!PROT.eintraege ? '<p class="matt">Protokoll wird geladen …</p>' : liste.length ? `<div class="tw"><table class="tabelle mkarten"><thead><tr><th>Zeit</th><th>Wer</th><th>Was</th><th>Bereich</th></tr></thead><tbody>
    ${liste.map(e => `<tr><td class="klein" style="white-space:nowrap">${esc(kurz(e.zeit))}</td><td>${e.wer ? esc(e.wer) : '<span class="matt">–</span>'}</td>
      <td class="m-haupt"><span style="color:var(--b-stark)">${esc(e.was)}</span>${e.n ? ` <span class="bchip">${e.n}×</span>` : ''}${e.status ? ` <span class="bchip ${e.status === 'läuft' ? 'pruefen' : 'fehler'}">${esc(e.status)}</span>` : ''}${e.url ? ` <a class="klein" href="${esc(e.url)}" target="_blank" rel="noopener">Lauf</a>` : ''}</td>
      <td class="klein">${esc(e.bereich)}</td></tr>`).join('')}</tbody></table></div>` : '<div class="leerhinweis">Keine Einträge für diese Auswahl.</div>'}
  ${PROT.eintraege && PROT.mehr ? `<p style="margin-top:14px"><button class="knopf leer" type="button" data-a="prot-mehr" ${PROT.laedt ? 'disabled' : ''}>${PROT.laedt ? 'Lädt …' : 'Ältere laden'}</button></p>` : ''}
  <p class="klein matt" style="margin-top:12px">Alle gespeicherten Änderungen (Aufträge, Aufmass, Tickets, CNC, Verwaltung) und Hintergrund-Läufe (3D erzeugen, CNC-Prüfung, Pläne, Zuordnen).
    «Wer» steht seit 30.11.2026 dabei – ältere Einträge ohne Namen. Mehrere gleiche Änderungen kurz hintereinander sind zusammengefasst.</p>`;
}

// ---------- Benutzer (Verwaltung → Benutzer, nur Admin) ----------
const B_PFAD = 'verwaltung/benutzer.json';
let BENUTZER = ls.json('beta-benutzer', {v:1, zeit:'', benutzer:{}});
function benutzerMischen(fern, lokal){
  const a = (fern && fern.benutzer) || {}, b = (lokal && lokal.benutzer) || {}, m = {};
  for (const id of new Set([...Object.keys(a), ...Object.keys(b)])) m[id] = !a[id] ? b[id] : !b[id] ? a[id] : (String(b[id].zeit || '') >= String(a[id].zeit || '') ? b[id] : a[id]);
  return {v:1, zeit:jetztIso(), benutzer:m};
}
// gleiches Format wie tools/krypto.py (PBKDF2-SHA256 310000, deflate-raw, AES-GCM) → index.html kann es mit decrypt() lesen
async function verschluesselnText(text, pw){
  const salz = crypto.getRandomValues(new Uint8Array(16)), iv = crypto.getRandomValues(new Uint8Array(12)), n = 310000;
  const basis = await crypto.subtle.importKey('raw', new TextEncoder().encode(pw), 'PBKDF2', false, ['deriveKey']);
  const key = await crypto.subtle.deriveKey({name:'PBKDF2', salt:salz, iterations:n, hash:'SHA-256'}, basis, {name:'AES-GCM', length:256}, false, ['encrypt']);
  const gepackt = await new Response(new Blob([new TextEncoder().encode(text)]).stream().pipeThrough(new CompressionStream('deflate-raw'))).arrayBuffer();
  const c = new Uint8Array(await crypto.subtle.encrypt({name:'AES-GCM', iv}, key, gepackt));
  const b64 = u => { let s = ''; for (let i = 0; i < u.length; i += 8192) s += String.fromCharCode(...u.subarray(i, i + 8192)); return btoa(s); };
  return {s:b64(salz), i:b64(iv), n, c:b64(c)};
}
function pwVorschlag(){
  const W1 = ['Hobel','Leim','Zwinge','Furnier','Kante','Dübel','Fräse','Säge','Schraube','Platte','Eiche','Buche','Ahorn','Lärche','Nussbaum','Winkel','Falz','Nut'];
  const z = crypto.getRandomValues(new Uint32Array(4));
  return W1[z[0] % W1.length] + '-' + W1[z[1] % W1.length] + '-' + (100 + z[2] % 900);
}
const gruppeName = k => ((RECHTE.gruppen || {})[k] || {}).name || k || '–';
function vBenutzer(){
  const liste = Object.values(BENUTZER.benutzer || {}).filter(b => !b.weg).sort((x, y) => String(x.name).localeCompare(String(y.name), 'de'));
  $('#b-v').innerHTML = `${keinRepoHinweis()}
  <div class="zwischen" style="margin-bottom:12px"><h3 style="margin:0">Benutzer</h3><button class="knopf klein" type="button" data-a="benutzer-neu">+ Benutzer</button></div>
  ${liste.length ? `<div class="tw"><table class="tabelle mkarten"><thead><tr><th>Name</th><th>Kürzel</th><th>Gruppe</th><th>Status</th><th></th></tr></thead><tbody>
    ${liste.map(b => `<tr><td class="m-haupt"><span style="color:var(--b-stark)">${esc(b.name)}</span></td><td>${esc(b.kuerzel || '')}</td><td>${esc(gruppeName(b.gruppe))}</td>
      <td>${b.aktiv === false ? '<span class="bchip fehler">gesperrt</span>' : '<span class="bchip ok">aktiv</span>'}<div class="sehrklein matt">Passwort ${esc(kurz(b.pwzeit))}</div></td>
      <td class="re"><button class="knopf klein leer" type="button" data-a="benutzer-bearb" data-id="${esc(b.id)}">Bearbeiten</button></td></tr>`).join('')}</tbody></table></div>`
    : '<div class="leerhinweis">Noch keine Benutzer. «+ Benutzer» – jede Person bekommt ein eigenes Passwort.</div>'}
  <div class="hilfebox" style="margin-top:16px">Anmelden mit dem <b>eigenen Passwort</b> (gleiches Feld wie bisher). Neue Benutzer, Sperren und Passwörter gelten
    nach etwa <b>1–2 Minuten</b> (Produktion und Beta werden neu veröffentlicht). Planungs- und Beta-Passwort bleiben als Notzugang (Admin), das Werkstatt-Passwort gilt als Gruppe Werkstatt.<br>
    Was jemand sehen und ändern darf, bestimmt die Gruppe (Reiter «Gruppen und Rechte»). Namen bei Tickets, Aufmass und Quittierungen werden automatisch eingetragen.</div>`;
}
function benutzerFenster(id){
  const b = id ? (BENUTZER.benutzer || {})[id] : null, gk = Object.keys(RECHTE.gruppen || {});
  modal(`<h3>${b ? 'Benutzer bearbeiten' : 'Neuer Benutzer'}</h3>
    <form data-form="benutzer" data-id="${esc(id || '')}">
      <div class="raster r2"><label class="feld"><span>Name</span><input name="name" required value="${esc(b ? b.name : '')}" placeholder="Vorname Name"></label>
        <label class="feld"><span>Kürzel</span><input name="kuerzel" value="${esc(b ? b.kuerzel || '' : '')}" placeholder="z. B. MH" maxlength="6"></label></div>
      <label class="feld"><span>Gruppe</span><select name="gruppe">${gk.map(k => `<option value="${esc(k)}" ${(b ? b.gruppe : 'werkstatt') === k ? 'selected' : ''}>${esc(gruppeName(k))}</option>`).join('')}</select></label>
      <label class="feld"><span>${b ? 'Neues Passwort (leer = unverändert)' : 'Passwort'}</span><input name="pw" ${b ? '' : 'required'} minlength="8" autocomplete="new-password" value="${b ? '' : esc(pwVorschlag())}"></label>
      <p class="sehrklein matt" style="margin-top:-6px">Mindestens 8 Zeichen. Vorschlag ist zufällig – der Person mitteilen, sie kann es nicht selbst ändern.</p>
      ${b ? `<div class="wahlliste" style="margin-bottom:14px"><label><input type="checkbox" name="aktiv" value="1" ${b.aktiv === false ? '' : 'checked'}><span>Aktiv – kann sich anmelden<br><span class="sehrklein matt">Haken weg = gesperrt</span></span></label></div>` : ''}
      <div class="modal-fuss">${b ? '<button type="button" class="knopf leer" data-a="benutzer-weg" data-id="' + esc(id) + '">Löschen</button>' : ''}<button type="button" class="knopf leer" data-a="zu">Abbrechen</button><button class="knopf" type="submit">Speichern</button></div>
    </form>`);
}
let syncTimer = null;
// 07.12.: Benutzer-Änderung wurde nicht veröffentlicht, weil die Seite innert 4 s verlassen wurde (Abmelden zum Testen) →
// offenes Veröffentlichen merken (localStorage beta-sync-offen), beim Abmelden sofort ausführen, beim nächsten Start nachholen.
function spaeterVeroeffentlichen(){ if (!repoBereit()) return; ls.set('beta-sync-offen', jetztIso()); clearTimeout(syncTimer); syncTimer = setTimeout(syncJetzt, 4000); }
// Logins/Rechte gelten in Produktion und Beta (10.12.) → beide Seiten neu schreiben lassen
function syncJetzt(){ clearTimeout(syncTimer); syncTimer = null; return Promise.all([betaSync(), prodSync()]).then(() => ls.set('beta-sync-offen', null)).catch(e => toast('Veröffentlichen fehlgeschlagen: ' + e.message)); }
async function benutzerSpeichern(f){
  if (!repoBereit()) { toast('Zuerst das Gerät freischalten (Verwaltung → Gerät).'); return; }
  const s = W.S(), d = Object.fromEntries(new FormData(f).entries()), id = f.dataset.id || neueId(), alt = (BENUTZER.benutzer || {})[id];
  const name = String(d.name || '').trim(), pw = String(d.pw || '');
  if (!name) return;
  if (pw && pw.length < 8) { toast('Passwort: mindestens 8 Zeichen.'); return; }
  if (!alt && !pw) { toast('Passwort fehlt.'); return; }
  if (!s.ansichtPw || !s.repo) { toast('Anmeldedaten fehlen – neu anmelden.'); return; }
  const knopf = $('button[type=submit]', f); if (knopf) { knopf.disabled = true; knopf.textContent = 'Speichern …'; }
  try {
    const b = Object.assign({id, erstellt:jetztIso()}, alt || {}, {name, kuerzel:String(d.kuerzel || '').trim(), gruppe:d.gruppe, aktiv:alt ? d.aktiv === '1' : true, zeit:jetztIso(), weg:false});
    if (pw) { b.zugang = await verschluesselnText(JSON.stringify({rolle:'benutzer', id, ansicht:s.ansichtPw, repo:s.repo}), pw); b.pwzeit = jetztIso(); }
    BENUTZER.benutzer[id] = b; ls.set('beta-benutzer', JSON.stringify(BENUTZER));
    BENUTZER = await kontrolleSchreiben(B_PFAD, BENUTZER, (fern, lokal) => benutzerMischen(fern, lokal), `Verwaltung: Benutzer ${name}`);
    ls.set('beta-benutzer', JSON.stringify(BENUTZER));
    modalZu(); spaeterVeroeffentlichen(); render(false);
    if (pw) modal(`<h3>Passwort für ${esc(name)}</h3><p>Bitte der Person mitteilen (es wird nirgends im Klartext gespeichert):</p>
      <p style="font-size:22px;letter-spacing:.04em"><b data-pw>${esc(pw)}</b></p><p class="klein matt">Gilt in etwa 1–2 Minuten.</p>
      <div class="modal-fuss"><button type="button" class="knopf leer" data-a="kopieren" data-wert="${esc(pw)}">Kopieren</button><button type="button" class="knopf" data-a="zu">Fertig</button></div>`);
    else toast('Gespeichert – gilt in etwa 1 Minute.');
  } catch(e){ toast('Speichern fehlgeschlagen: ' + e.message); if (knopf) { knopf.disabled = false; knopf.textContent = 'Speichern'; } }
}
async function benutzerLoeschen(id){
  const b = (BENUTZER.benutzer || {})[id]; if (!b || !confirm(`Benutzer «${b.name}» löschen? Die Anmeldung mit seinem Passwort geht danach nicht mehr.`)) return;
  Object.assign(b, {weg:true, aktiv:false, zugang:null, zeit:jetztIso()});
  try { BENUTZER = await kontrolleSchreiben(B_PFAD, BENUTZER, (fern, lokal) => benutzerMischen(fern, lokal), `Verwaltung: Benutzer ${b.name} gelöscht`); ls.set('beta-benutzer', JSON.stringify(BENUTZER)); modalZu(); spaeterVeroeffentlichen(); render(false); toast('Gelöscht – gilt in etwa 1 Minute.'); }
  catch(e){ toast('Löschen fehlgeschlagen: ' + e.message); }
}
function seiteVerwaltung(args){
  const admin = recht('verwaltung') >= 2, reiter = admin ? V_REITER : V_REITER.filter(x => x[0] === 'geraet');
  const r = reiter.some(x => x[0] === args[0]) ? args[0] : reiter[0][0];
  $('#b-app').innerHTML = `<div class="bw">${seitenkopf(admin ? 'Benutzer · Rechte · Protokoll · Firma · Gerät' : 'Dieses Gerät', admin ? 'Verwaltung' : 'Gerät')}
    ${reiter.length > 1 ? `<nav class="reiter">${reiter.map(x => `<a href="#/verwaltung/${x[0]}" class="${x[0] === r ? 'an' : ''}">${x[1]}</a>`).join('')}</nav>` : ''}<div id="b-v"></div></div>`;
  ({firma:vFirma, gruppen:vGruppen, geraet:vGeraet, benutzer:vBenutzer, protokoll:vProtokoll, materialien:vMaterialien})[r]();
}
function logoSlot(slot, titel, wo){
  return `<div class="logo-slot"><div class="logo-vorschau ${slot}"><img data-entwurf-logo="${slot}" alt="Logo für ${slot === 'hell' ? 'hellen' : 'dunklen'} Grund"></div>
    <div><b>${titel}</b><div class="klein matt">${wo}</div>
      <div class="zeile" style="margin-top:10px"><label class="knopf klein">Datei wählen<input type="file" accept="image/png,image/jpeg,image/svg+xml,image/webp" data-logo-datei="${slot}" hidden></label>
        <button class="knopf klein leer" type="button" data-a="logo-standard" data-wert="${slot}">Standard</button></div>
      <div class="ablage" data-logo-ablage="${slot}">oder Datei hierher ziehen</div>
      <div class="logo-info" data-logo-info="${slot}">PNG oder SVG mit transparentem Hintergrund, mindestens 400 px breit.</div></div></div>`;
}
function vFirma(){
  ENTWURF = Object.assign({}, FIRMA);
  $('#b-v').innerHTML = `${keinRepoHinweis()}<div class="raster r2">
    <div class="karte"><h3>Firma</h3>
      <label class="feld"><span>Firmenname</span><input data-entwurf="name" value="${esc(ENTWURF.name)}"></label>
      <label class="feld"><span>Adresse</span><input data-entwurf="adresse" value="${esc(ENTWURF.adresse)}"></label>
      <div class="feld"><span>Akzentfarbe</span><div class="farbwahl"><input type="color" data-entwurf="akzent" value="${esc((ENTWURF.akzent || '#8E7861').toLowerCase())}" aria-label="Akzentfarbe"><code id="b-farbcode">${esc((ENTWURF.akzent || '').toUpperCase())}</code><button class="textknopf" type="button" data-a="farbe-standard">Standard</button></div></div>
      <p class="klein matt">Gilt für die ganze Oberfläche, auf allen Geräten. PDFs und Etiketten folgen.</p>
      <label class="feld" style="margin-top:14px"><span>Auftragsordner auf dem Server (Vorlage)</span><input data-entwurf="nasPfad" value="${esc(ENTWURF.nasPfad || '')}" placeholder="\\\\server\\freigabe\\…\\{nr}" spellcheck="false"></label>
      <p class="klein matt">{nr} = Auftragsnummer, {pos} = Position zweistellig (01, 02 …). Ergibt die Knöpfe «Auftragsordner» und «Positionsordner» zum Kopieren des Pfads. Steht nur im privaten Datenbereich, nicht auf der öffentlichen Seite.</p></div>
    <div class="karte"><h3>Logo</h3>
      ${logoSlot('hell', 'Logo für hellen Grund', 'Kopfzeile in der hellen Ansicht, später PDF und Druck')}
      ${logoSlot('dunkel', 'Logo für dunklen Grund', 'Kopfzeile in der dunklen Ansicht')}</div></div>
  <div class="abschnitt"><h3>Vorschau</h3><div class="raster r2 vorschau-raster">
    <div class="vorschau-kopf hell"><img data-entwurf-logo="hell" alt=""><span>Übersicht</span><span class="v-an">Aufträge</span></div>
    <div class="vorschau-kopf dunkel"><img data-entwurf-logo="dunkel" alt=""><span>Übersicht</span><span class="v-an">Aufträge</span></div></div></div>
  <div class="zeile abschnitt" style="margin-top:26px"><button class="knopf" type="button" data-a="firma-speichern">Speichern ${PFEIL}</button><button class="knopf leer" type="button" data-a="firma-standard">Alles auf Standard</button></div>`;
  vorschau();
  $$('[data-logo-ablage]').forEach(abl => {
    ['dragenter','dragover'].forEach(e => abl.addEventListener(e, ev => { ev.preventDefault(); abl.classList.add('drueber'); }));
    ['dragleave','drop'].forEach(e => abl.addEventListener(e, ev => { ev.preventDefault(); abl.classList.remove('drueber'); }));
    abl.addEventListener('drop', ev => { const f = ev.dataTransfer.files[0]; if (f) logoLaden(f, abl.dataset.logoAblage); });
    abl.addEventListener('click', () => $(`[data-logo-datei="${abl.dataset.logoAblage}"]`).click());
  });
}
function vorschau(){
  if (!ENTWURF) return;
  $$('[data-entwurf-logo]').forEach(i => { i.src = logoVon(ENTWURF, i.dataset.entwurfLogo); });
  $$('.vorschau-kopf .v-an').forEach(k => { k.style.borderBottomColor = ENTWURF.akzent; });
  const fc = $('#b-farbcode'); if (fc) fc.textContent = String(ENTWURF.akzent || '').toUpperCase();
}
function bildAnalyse(img){
  try {
    const c = document.createElement('canvas'), w = 64, h = Math.max(1, Math.round(64 * (img.naturalHeight || 1) / (img.naturalWidth || 1)));
    c.width = w; c.height = h; const x = c.getContext('2d'); x.drawImage(img, 0, 0, w, h);
    const d = x.getImageData(0, 0, w, h).data; let s = 0, n = 0, tr = 0;
    for (let i = 0; i < d.length; i += 4) { if (d[i + 3] < 250) tr++; if (d[i + 3] > 40) { s += (.2126 * d[i] + .7152 * d[i + 1] + .0722 * d[i + 2]) / 255; n++; } }
    return {hell:n ? s / n : .5, transparent:tr > 0};
  } catch(e){ return null; }
}
async function logoLaden(datei, slot){
  const info = $(`[data-logo-info="${slot}"]`);
  if (!['image/png','image/jpeg','image/svg+xml','image/webp'].includes(datei.type)) { info.innerHTML = '<span class="t-fehler">Dateiart nicht unterstützt – bitte PNG, JPG, SVG oder WebP.</span>'; return; }
  if (datei.size > 5 * 1024 * 1024) { info.innerHTML = '<span class="t-fehler">Datei zu gross (höchstens 5 MB).</span>'; return; }
  let url, img, w, h; const hinweise = [];
  try {
    if (datei.type === 'image/svg+xml') {
      if (datei.size > 300 * 1024) { info.innerHTML = '<span class="t-fehler">SVG zu gross (höchstens 300 KB).</span>'; return; }
      url = await new Promise((ok, nein) => { const r = new FileReader(); r.onload = () => ok(r.result); r.onerror = nein; r.readAsDataURL(datei); });
      img = await new Promise((ok, nein) => { const i = new Image(); i.onload = () => ok(i); i.onerror = nein; i.src = url; });
      w = img.naturalWidth; h = img.naturalHeight;
    } else {
      const v = await bildVerkleinern(datei, 600, 'image/png'); img = v.img; w = img.naturalWidth; h = img.naturalHeight;
      url = v.c.toDataURL('image/png');
      if (w > 600 || h > 600) hinweise.push(`auf ${v.c.width} × ${v.c.height} px verkleinert (war ${w} × ${h} px)`);
      if (w < 300) hinweise.push('<span class="t-pruefen">wenig Pixel – wirkt im PDF evtl. unscharf, besser SVG oder breiter</span>');
    }
  } catch(e){ info.innerHTML = '<span class="t-fehler">Bild konnte nicht gelesen werden.</span>'; return; }
  const a = bildAnalyse(img);
  if (a) {
    if (datei.type === 'image/jpeg' || !a.transparent) hinweise.push('<span class="t-pruefen">kein transparenter Hintergrund – auf dem Grund ist ein Kasten sichtbar</span>');
    if (slot === 'dunkel' && a.hell < .35) hinweise.push('<span class="t-pruefen">Logo ist dunkel – auf dunklem Grund schlecht lesbar</span>');
    if (slot === 'hell' && a.hell > .82) hinweise.push('<span class="t-pruefen">Logo ist hell – auf weissem Grund schlecht lesbar</span>');
  }
  if (w / h > 6) hinweise.push('sehr breit – wird auf höchstens 42 px Höhe gesetzt');
  ENTWURF[slot === 'dunkel' ? 'logoDunkel' : 'logoHell'] = url;
  info.innerHTML = `<span class="t-gut">✓ ${esc(datei.name)}</span> · ${w} × ${h} px${hinweise.length ? '<br>' + hinweise.join('<br>') : ''}<br><span class="matt">Noch nicht gespeichert.</span>`;
  vorschau();
}
async function firmaSpeichern(){
  FIRMA = Object.assign({}, ENTWURF, {zeit:jetztIso()});
  ls.set('beta-firma', JSON.stringify(FIRMA)); firmaAnwenden();
  if (!repoBereit()) { toast('Nur auf diesem Gerät gespeichert – Gerät freischalten, damit es überall gilt.'); return; }
  try {
    const neu = await kontrolleSchreiben('verwaltung/firma.json', FIRMA, (fern, lokal) => (!fern || String(lokal.zeit) >= String(fern.zeit || '')) ? lokal : fern, 'Verwaltung: Firma und Logo');
    FIRMA = Object.assign({}, FIRMA_STANDARD, neu); ls.set('beta-firma', JSON.stringify(FIRMA)); firmaAnwenden();
    toast('Gespeichert – Logo und Farbe gelten jetzt auf allen Geräten.');
  } catch(e){ toast('Speichern im Repo fehlgeschlagen: ' + e.message); }
}
// ---------- Materialien: echtes Aussehen im 3D (14.12., Wunsch Mathias «Eiche sieht nach Eiche aus») ----------
// verwaltung/materialcodes.json = alle Codes aus den 3D-Ansichten (schreibt beta-seite.yml), verwaltung/materialien.json = Festlegung je Code
// {v, mat:{code:{art 'auto'|'holz'|'uni', holz, farbe, zeit}}}. Wird beim Veröffentlichen in die 3D-Seiten und Kundenlinks eingesetzt;
// auf diesem Gerät sofort über localStorage «beta-materialien». Tabellen gleich wie viewer/template.html und tools/material_aussehen.py.
const STEIN = {jura:['Jura-Kalkstein beige','#D6C7A9','kalk','natur'], kalkstein:['Kalkstein hellbeige','#E2D6BF','kalk','natur'], travertin:['Travertin','#D4C1A0','kalk','natur'],
  sandstein:['Sandstein','#C8AD86','kalk','natur'], marmor_weiss:['Marmor weiss (Carrara)','#E8E7E3','marmor','natur'], marmor_schwarz:['Marmor schwarz (Nero Marquina)','#28282A','marmor','natur'],
  granit_grau:['Granit grau','#8E9196','granit','natur'], granit_schwarz:['Granit schwarz (Nero Assoluto)','#2B2B2D','granit','natur'], granit_beige:['Granit beige','#B9AE9C','granit','natur'],
  quarzit:['Quarzit hell','#D5D2CB','marmor','natur'], schiefer:['Schiefer anthrazit','#3F4246','beton','natur'],
  quarz_weiss:['Quarzkomposit weiss','#EEEDE8','quarz','kunst'], quarz_beige:['Quarzkomposit beige','#DCCFB6','quarz','kunst'], quarz_grau:['Quarzkomposit grau','#A5A39E','quarz','kunst'],
  quarz_schwarz:['Quarzkomposit schwarz','#2E2E30','quarz','kunst'], mineral:['Mineralwerkstoff weiss (z. B. Corian)','#F1F0EC','uni','kunst'], keramik_beton:['Keramik Betonoptik','#9D9992','beton','kunst'],
  keramik_marmor:['Keramik Marmoroptik','#E6E4DF','marmor','kunst'], terrazzo:['Terrazzo hell','#DAD5CB','granit','kunst'], beton:['Beton grau','#8F8C86','beton','kunst']};
const steinOpt = (gew, pre = 'stein:') => [['natur', 'Naturstein'], ['kunst', 'Kunststein']].map(([g, t]) => `<optgroup label="${t}">${Object.entries(STEIN).filter(([, x]) => x[3] === g).map(([k, x]) => `<option value="${pre}${k}" ${gew === pre + k ? 'selected' : ''}>${esc(x[0])}</option>`).join('')}</optgroup>`).join('');
const HOLZ = {eiche:['Eiche','#B48A5C'], esche:['Esche','#D9C4A0'], ahorn:['Ahorn','#EADBB9'], buche:['Buche','#D8A878'], nussbaum:['Nussbaum','#6E4C35'],
  kirschbaum:['Kirschbaum','#A5653F'], fichte:['Fichte/Tanne','#E2C792'], kiefer:['Kiefer/Oregon','#D49C62'], laerche:['Lärche','#C98F58'], arve:['Arve','#DDBE8D'],
  ulme:['Ulme','#A57B55'], teak:['Teak','#9C6B3F'], wenge:['Wengé','#3F2D22'], birke:['Birke/Sperrholz','#E6CFA5']};
const HOLZ_RE = [[/eiche|(^|[_\s])ei([_\s]|$)/i,'eiche'],[/esche/i,'esche'],[/ahorn/i,'ahorn'],[/buche/i,'buche'],[/nuss|(^|_)nb_/i,'nussbaum'],[/kirsch/i,'kirschbaum'],
  [/fichte|(^|_)fi(_|$)|tanne/i,'fichte'],[/kiefer|oregon|pine|f(oe|ö)hre/i,'kiefer'],[/l(ae|ä)rche/i,'laerche'],[/arve/i,'arve'],[/ulme|r(ue|ü)ster/i,'ulme'],
  [/teak/i,'teak'],[/weng/i,'wenge'],[/birke|multiplex|sperrholz|(^|_)ski(_|$)/i,'birke']];
const UNI_RE = [[/schwarz|(^|_)sw(_|$)|black|nero/i,'#26262A','schwarz'],[/anthrazit/i,'#3D4045','anthrazit'],[/weiss|weiß|(^|_)ws(_|$)|white/i,'#F2F1EC','weiss'],
  [/grau|grey|gray/i,'#9A9C9E','grau'],[/granit|stein|beton|marmor/i,'#8E9196','Stein'],[/(^|_)alu|chrom|stahl|inox|metall/i,'#B8BCC0','Metall'],[/(^|_)gf(_|$)|grundierfolie/i,'#EEEDE8','Grundierfolie weiss'],
  [/mdf(?!.*lack)/i,'#B79A73','MDF roh'],[/((^|_)spa_\d|spanplatte|(^|_)sp\d)(?!.*(lack|beschicht|melamin|furn))/i,'#CDB27E','Spanplatte roh']];
// Glas als Materialart (19.12., Mathias «wieso ist Glas nicht in der Materialbibliothek?»): vorher nur am Namen erkannt und ausgefiltert.
// Gleich halten mit GLASART in template.html, render.js, render_blender.py.
const GLASART = {klar:['Klarglas', '#DCEBE8'], weiss:['Weissglas (extraklar)', '#EEF4F4'], satiniert:['Satiniert (Milchglas)', '#E6ECEC'], grau:['Grauglas', '#6F7477'],
  bronze:['Bronzeglas', '#8A6E55'], rauch:['Rauchglas', '#55504B'], spiegel:['Spiegel', '#C9D0D3']};
const glasTypName = t => /satin|milch|matt/i.test(t) ? 'satiniert' : /spiegel|mirror/i.test(t) ? 'spiegel' : /parsol.*grau|grauglas/i.test(t) ? 'grau' : /bronze/i.test(t) ? 'bronze' : /rauch/i.test(t) ? 'rauch' : /extraklar|optiwhite|weissglas/i.test(t) ? 'weiss' : 'klar';
function matErkannt(code, label){
  const t = (code || '') + ' ' + (label || '');
  if (/glas|spiegel/i.test(t)) { const g = glasTypName(t); return {art:'glas', glas:g, farbe:GLASART[g][1], text:GLASART[g][0]}; }
  for (const [re, h] of HOLZ_RE) if (re.test(t)) return {art:'holz', holz:h, farbe:HOLZ[h][1], text:HOLZ[h][0]};
  for (const [re, f, n] of UNI_RE) if (re.test(t)) return {art:'uni', farbe:f, text:n};
  return null;
}
let MATL = ls.json('beta-materialien', {v:2, bibliothek:{}, mat:{}, auftrag:{}}), MATC = ls.json('beta-materialcodes', {v:1, codes:{}});
MATL.v = 2; MATL.bibliothek = MATL.bibliothek || {}; MATL.mat = MATL.mat || {}; MATL.auftrag = MATL.auftrag || {};
const MATF = {q:'', offen:false};
const matMischen = (a, b) => { const m = {v:2, bibliothek:{}, mat:{}, auftrag:{}}, neuer = (z, k, x) => { if (!z[k] || String(x.zeit || '') > String(z[k].zeit || '')) z[k] = x; };
  for (const q of [a, b]) { for (const [k, x] of Object.entries((q && q.mat) || {})) neuer(m.mat, k, x);
    for (const [k, x] of Object.entries((q && q.bibliothek) || {})) neuer(m.bibliothek, k, x);
    for (const [nr, l] of Object.entries((q && q.auftrag) || {})) for (const [k, x] of Object.entries(l || {})) neuer(m.auftrag[nr] = m.auftrag[nr] || {}, k, x); }
  return m; };
function matBibliothek(){
  const b = {};
  const texturHolz = {eiche:'eiche.jpg', kiefer:'kiefer.jpg', esche:'hell.jpg', ahorn:'hell.jpg', fichte:'hell.jpg', birke:'hell.jpg', laerche:'hell.jpg', arve:'hell.jpg', buche:'eiche.jpg'};
  for (const [k, h] of Object.entries(HOLZ)) b['holz-' + k] = {id:'holz-' + k, name:h[0], kategorie:'Holz', art:'holz', holz:k, farbe:h[1], glanz:'naturmatt', textur:texturHolz[k] || 'eiche.jpg', standard:true};
  for (const [k, s] of Object.entries(STEIN)) b['stein-' + k] = {id:'stein-' + k, name:s[0], kategorie:s[3] === 'natur' ? 'Naturstein' : 'Kunststein', art:'stein', stein:k, farbe:s[1], glanz:'matt', standard:true};
  for (const [k, g] of Object.entries(GLASART)) b['glas-' + k] = {id:'glas-' + k, name:g[0], kategorie:'Glas', art:'glas', glas:k, farbe:g[1], standard:true};
  return Object.assign(b, MATL.bibliothek || {});
}
function matWirkung(e, fallback){
  if (!e) return null;
  const art = e.art || 'uni';
  return {art:art === 'holz' ? 'holz' : art === 'stein' ? 'stein' : art === 'glas' ? 'glas' : 'uni', glas:e.glas || '',
    holz:e.holz || '', stein:e.stein || '', farbe:e.farbe || fallback || '#cccccc',
    glanz:e.glanz || '', materialId:e.materialId || '', textur:e.textur || '', text:e.name || e.dekor || e.hersteller || ''};
}
function matWirkt(code, label){
  const e = MATL.mat[code];
  if (e && e.materialId) {
    const b = matBibliothek()[e.materialId];
    if (b) return Object.assign(matWirkung(b, e.farbe), {
      ...(e.farbe ? {farbe:e.farbe} : {}),
      ...(e.glanz ? {glanz:e.glanz} : {}),
      fest:true
    });
  }
  if (e && e.art === 'holz' && HOLZ[e.holz]) return {art:'holz', holz:e.holz, farbe:e.farbe || HOLZ[e.holz][1], text:HOLZ[e.holz][0], fest:true};
  if (e && e.art === 'stein' && STEIN[e.stein]) return {art:'uni', farbe:e.farbe || STEIN[e.stein][1], text:STEIN[e.stein][0], fest:true};
  if (e && e.art === 'glas' && GLASART[e.glas]) return {art:'glas', glas:e.glas, farbe:e.farbe || GLASART[e.glas][1], text:GLASART[e.glas][0], fest:true};
  if (e && e.art === 'uni' && e.farbe) return {art:'uni', farbe:e.farbe, text:'Farbe', fest:true};
  return matErkannt(code, label);
}
const matMuster = w => !w ? '<span class="mt-muster leer" title="nicht festgelegt">?</span>'
  : `<span class="mt-muster${w.art === 'holz' ? ' holz' : ''}" style="--mf:${esc(w.farbe)}"></span>`;
// Dekor-Wähler (19.12., Wunsch Mathias «beim Material zuweisen auch die Egger- oder Swiss-Krono-Dekore zuordnen, mit Filter und Suche»):
// gemeinsamer Wähler web/lib/dekorwahl.js (#dk-wahl, auch im 3D), Suche über Name/Dekor-Nr./Hersteller/Holzart, Filter Hersteller + Art, Kacheln mit Farbmuster (Dekorbilder sind nur intern).
const dkHerst = m => m.standard ? (m.art === 'stein' ? 'Stein allgemein' : 'Holz allgemein') : m.hersteller ? String(m.hersteller).toLowerCase().replace(/(^|[\s-])\S/g, c => c.toUpperCase()) : 'Eigene';
function dekorEintrag(id){
  const m = matBibliothek()[id]; if (!m) return null;
  const e = {materialId:id, art:['holz', 'stein', 'glas'].includes(m.art) ? m.art : 'uni', farbe:m.farbe || '#cccccc', name:[m.name, m.dekor && !String(m.name || '').includes(m.dekor) ? m.dekor : ''].filter(Boolean).join(' ')};
  if (m.hersteller) e.hersteller = m.hersteller;
  if (e.art === 'holz') e.holz = HOLZ[m.holz] ? m.holz : 'eiche';
  if (e.art === 'stein') e.stein = STEIN[m.stein] ? m.stein : Object.keys(STEIN)[0];
  if (e.art === 'glas') e.glas = GLASART[m.glas] ? m.glas : 'klar';
  if (m.textur) e.textur = m.textur;
  return e;
}
const dekorText = e => !e ? '' : [e.name || e.materialId, e.hersteller ? dkHerst(e) : ''].filter(Boolean).join(' · ');
let DEKOR_LADEN = null;
function dekorWahl({titel, wert, wahl, zu}){
  (window.DEKORWAHL ? Promise.resolve() : (DEKOR_LADEN = DEKOR_LADEN || skriptLaden('lib/dekorwahl.js'))).then(() => window.DEKORWAHL.oeffnen({titel, wert, wahl, zu, bib:matBibliothek(),
    extra: m => [m.holz && HOLZ[m.holz] ? HOLZ[m.holz][0] : '', m.stein && STEIN[m.stein] ? STEIN[m.stein][0] : '', m.art === 'glas' ? 'Glas' : ''].join(' ')}));
}
async function matLaden(){
  if (!repoBereit()) return;
  try {
    const [a, b] = await Promise.all([W.holeKontrolle('verwaltung/materialien.json'), W.holeKontrolle('verwaltung/materialcodes.json')]);
    if (a.d) { MATL = matMischen(a.d, MATL); ls.set('beta-materialien', JSON.stringify(MATL)); }
    if (b.d) { MATC = b.d; ls.set('beta-materialcodes', JSON.stringify(MATC)); }
  } catch(e){}
}
function mtDekorWahl(code){
  const e = MATL.mat[code] || {}, c = (MATC.codes || {})[code] || {};
  dekorWahl({titel:'Dekor für ' + (c.label || code), wert:e.materialId || '', wahl: id => { MATL.mat[code] = Object.assign(dekorEintrag(id), {zeit:jetztIso()}); matSpeichern(); vMaterialien(false); }});
}
function vMaterialien(neuLaden = true){
  if (neuLaden) matLaden().then(() => { if (aktuell().name === 'verwaltung' && aktuell().args[0] === 'materialien') vMaterialien(false); });
  const bibliothek = matBibliothek();
  const codes = Object.assign({}, ...Object.keys(MATL.mat).map(k => ({[k]:{label:''}})), MATC.codes || {});
  const alle = Object.entries(codes).filter(([k, c]) => k && !/^__/.test(k) && !/^(Beschläge|Elektro|Bearbeitungen|Bestand \(Gruppe 0\)|Ohne Listeneintrag|Nicht eindeutig)$/.test(c.label || '')).map(([code, c]) => ({code, label:c.label || '', n:(c.auftraege || []).length, w:matWirkt(code, c.label)}));
  alle.sort((x, y) => (!!x.w - !!y.w) || x.label.localeCompare(y.label, 'de') || x.code.localeCompare(y.code));
  const q = MATF.q.toLowerCase(), offen = alle.filter(x => !x.w).length;
  const zeigen = alle.filter(x => (!MATF.offen || !x.w) && (!q || (x.code + ' ' + x.label).toLowerCase().includes(q)));
  const kurzListe = Object.fromEntries(Object.entries(bibliothek).filter(([, m]) => m.standard || !m.quelle));
  const wahl = x => { const e = MATL.mat[x.code], art = e && e.materialId ? 'katalog:' + e.materialId : e && e.art !== 'auto' ? (e.art === 'holz' ? 'holz:' + e.holz : e.art === 'stein' ? 'stein:' + e.stein : 'uni') : 'auto', erk = matErkannt(x.code, x.label);
    return `<div class="zeile" style="gap:6px;flex-wrap:nowrap"><select class="eingabe" data-mt-art="${esc(x.code)}" data-vorher="${esc(art)}" aria-label="Aussehen ${esc(x.label || x.code)}">
      <option value="auto" ${art === 'auto' ? 'selected' : ''}>Automatisch${erk ? ' (' + esc(erk.text) + ')' : ' – nicht erkannt'}</option>
      <option value="dekor">🔍 Dekor suchen (Egger, Swiss Krono …)</option>
      ${art.startsWith('katalog:') && bibliothek[art.slice(8)] && !kurzListe[art.slice(8)] ? `<option value="${esc(art)}" selected>${esc(dekorText(dekorEintrag(art.slice(8))))}</option>` : ''}
      <optgroup label="Holz, Stein, eigene Materialien">${Object.entries(kurzListe).map(([id, m]) => `<option value="katalog:${esc(id)}" ${art === 'katalog:' + id ? 'selected' : ''}>${esc(m.name)}${m.hersteller ? ' · ' + esc(m.hersteller) : ''}</option>`).join('')}</optgroup>
      <option value="uni" ${art === 'uni' ? 'selected' : ''}>Uni-/Lackfarbe (direkt)</option>
      ${art !== 'auto' && art !== 'uni' && !art.startsWith('katalog:') ? `<option value="${esc(art)}" selected>Alte Zuordnung (${esc(x.w ? x.w.text : art)})</option>` : ''}</select>
      <button class="knopf klein leer" type="button" data-a="mt-dekor" data-code="${esc(x.code)}" title="Dekor aus der Bibliothek suchen">🔍</button></div>`; };
  const eigene = Object.entries(MATL.bibliothek || {}).filter(([, m]) => !m.standard && !m.quelle);
  const kollektion = {}; Object.values(MATL.bibliothek || {}).forEach(m => { if (m.quelle && !m.standard) kollektion[dkHerst(m)] = (kollektion[dkHerst(m)] || 0) + 1; });
  const texturen = Object.values(bibliothek).filter(m => !m.standard && m.textur);
  $('#b-v').innerHTML = `${keinRepoHinweis()}<div class="karte"><div class="zwischen" style="flex-wrap:wrap;gap:10px"><div><h3 style="margin:0">Materialien im 3D</h3>
    <p class="klein matt" style="margin:4px 0 0">Materialcodes aus CAD/Cut-Rite werden einer zentralen Materialkarte zugeordnet. Auftragsfarben bleiben eigene Überschreibungen.</p></div>
    <div class="zeile" style="flex-wrap:wrap;gap:8px"><input class="eingabe suche" type="search" placeholder="Code oder Name suchen" data-mt-q value="${esc(MATF.q)}" aria-label="Materialien suchen">
    <label class="mt-chk"><input type="checkbox" data-mt-offen ${MATF.offen ? 'checked' : ''}> nur nicht erkannte (${offen})</label></div></div>
    ${alle.length ? `<div class="tw" style="margin-top:12px"><table class="tabelle mkarten" id="mt-liste"><thead><tr><th></th><th>Material</th><th>Aufträge</th><th>Aussehen</th><th>Farbton</th></tr></thead><tbody>
      ${zeigen.map(x => `<tr data-mt-zeile="${esc(x.code)}"><td>${matMuster(x.w)}</td><td class="m-haupt"><b>${esc(x.label || x.code)}</b><div class="sehrklein matt"><code>${esc(x.code)}</code></div></td>
        <td class="sehrklein">${x.n || ''}</td><td>${wahl(x)}</td>
        <td><div class="zeile" style="gap:6px"><input type="color" data-mt-farbe="${esc(x.code)}" value="${esc(((x.w && x.w.farbe) || '#cccccc').toLowerCase())}" aria-label="Farbton ${esc(x.label || x.code)}" ${MATL.mat[x.code] && MATL.mat[x.code].art !== 'auto' ? '' : 'disabled'}>
          ${MATL.mat[x.code] && MATL.mat[x.code].art !== 'auto' ? `<button class="textknopf" type="button" data-a="mt-auto" data-code="${esc(x.code)}">zurücksetzen</button>` : ''}</div></td></tr>`).join('')}
      </tbody></table></div>${zeigen.length ? '' : '<p class="klein matt">Keine Treffer.</p>'}`
    : `<div class="leerhinweis">Noch keine Materialcodes. Sie werden beim nächsten Veröffentlichen aus allen 3D-Ansichten gesammelt (Knopf «Beta-Daten aktualisieren»).</div>`}
    <p class="sehrklein matt" style="margin-top:10px">Änderungen gelten auf diesem Gerät sofort, auf allen anderen Geräten und in den Kundenlinks nach dem nächsten Veröffentlichen (startet automatisch).</p></div>`;
  $('#b-v').insertAdjacentHTML('beforeend', `<div class="karte"><h3>Eigene Materialbibliothek</h3>
    <p class="klein matt">Lege wiederverwendbare Materialien mit Hersteller-/Dekorangaben, Farbe und Oberfläche an. Die Texturverwaltung kann später ergänzt werden.</p>
    <form id="mt-bib-form">
      <div class="zeile" style="flex-wrap:wrap;gap:8px">
        <input class="eingabe" data-mb-name required maxlength="100" placeholder="Materialname" aria-label="Materialname">
        <input class="eingabe" data-mb-hersteller maxlength="80" placeholder="Hersteller (optional)" aria-label="Hersteller">
        <input class="eingabe" data-mb-dekor maxlength="80" placeholder="Dekor-/Produktcode" aria-label="Dekor- oder Produktcode">
      </div>
      <div class="zeile" style="flex-wrap:wrap;gap:8px;margin-top:8px">
        <label class="klein">Art <select class="eingabe" data-mb-art><option value="uni">Uni / Lack</option><option value="holz">Holz mit Maserung</option><option value="stein">Stein</option></select></label>
        <label class="klein" data-mb-holzbox hidden>Holzart <select class="eingabe" data-mb-holz>${Object.entries(HOLZ).map(([k,h])=>`<option value="${k}">${esc(h[0])}</option>`).join('')}</select></label>
        <label class="klein" data-mb-steinbox hidden>Steinart <select class="eingabe" data-mb-stein>${Object.entries(STEIN).map(([k,s])=>`<option value="${k}">${esc(s[0])}</option>`).join('')}</select></label>
        <label class="klein">Farbe <input type="color" data-mb-farbe value="#b48a5c" aria-label="Materialfarbe"></label>
        <label class="klein">Oberfläche <select class="eingabe" data-mb-glanz>${Object.entries(GLANZ).map(([k,g])=>`<option value="${k}" ${k==='naturmatt'?'selected':''}>${esc(g[0])}</option>`).join('')}</select></label>
        <label class="klein">Textur <select class="eingabe" data-mb-textur><option value="">Automatisch</option><option value="eiche.jpg">Eiche Veneer 02 (CC0)</option><option value="eiche_dunkel.jpg">Black Oak Veneer (CC0)</option><option value="hell.jpg">Helle Holzoberfläche (CC0)</option><option value="kiefer.jpg">Oregon Pine Werkstatt (intern)</option>
          ${texturen.map(m => `<option value="${esc(m.textur)}">${esc([m.hersteller, m.dekor, m.name].filter(Boolean).join(' · '))}</option>`).join('')}</select></label>
      </div>
      <div class="zeile" style="gap:8px;margin-top:8px"><button class="knopf" type="submit" data-mb-submit>Material speichern</button><button class="knopf leer" type="button" data-mb-cancel hidden>Abbrechen</button><span class="sehrklein matt" data-mb-info></span></div>
    </form>
    ${eigene.length ? `<div class="tw" style="margin-top:12px"><table class="tabelle"><thead><tr><th></th><th>Material</th><th>Art</th><th>Aktionen</th></tr></thead><tbody>${eigene.map(([id,m])=>`<tr><td>${matMuster({farbe:m.farbe,art:m.art})}</td><td><b>${esc(m.name)}</b><div class="sehrklein matt">${esc([m.hersteller,m.dekor].filter(Boolean).join(' · '))}</div></td><td>${esc(m.art==='holz'?'Holz':m.art==='stein'?'Stein':'Uni/Lack')}</td><td><button class="textknopf" type="button" data-mb-edit="${esc(id)}">Bearbeiten</button> <button class="textknopf" type="button" data-mb-delete="${esc(id)}">Löschen</button></td></tr>`).join('')}</tbody></table></div>` : '<p class="sehrklein matt">Noch keine eigenen Materialien angelegt.</p>'}
    ${Object.keys(kollektion).length ? `<p class="sehrklein matt" style="margin-top:10px">Hersteller-Kollektionen: ${Object.entries(kollektion).map(([h, n]) => esc(h) + ' ' + n).join(' · ')} Dekore – zuordnen über «🔍 Dekor suchen».</p>` : ''}
  </div>`);
  const tb = $('#mt-liste');
  if (tb) tb.addEventListener('change', ev => {
    const t = ev.target, code = t.dataset.mtArt || t.dataset.mtFarbe; if (!code) return;
    const alt = MATL.mat[code] || {}, z = jetztIso();
    if (t.dataset.mtArt) { const v = t.value;
      if (v === 'dekor') { t.value = t.dataset.vorher || 'auto'; return mtDekorWahl(code); }
      if (v.startsWith('katalog:')) {
        const id = v.slice(8), m = bibliothek[id];
        MATL.mat[code] = m ? Object.assign(dekorEintrag(id), {zeit:z}) : {art:'auto', zeit:z};
      } else MATL.mat[code] = v === 'auto' ? {art:'auto', zeit:z} : v.startsWith('stein:') ? {art:'stein', stein:v.slice(6), farbe:STEIN[v.slice(6)][1], zeit:z} : v === 'uni' ? {art:'uni', farbe:alt.farbe || (matErkannt(code, '') || {}).farbe || '#cccccc', zeit:z} : {art:'holz', holz:v.slice(5), farbe:HOLZ[v.slice(5)][1], zeit:z}; }
    else MATL.mat[code] = alt.materialId ? Object.assign({}, alt, {farbe:t.value, zeit:z}) : Object.assign({}, alt, {art:alt.art && alt.art !== 'auto' ? alt.art : 'uni', farbe:t.value, zeit:z});
    matSpeichern(); vMaterialien(false);
  });
  const form = $('#mt-bib-form');
  if (form){
    const art = $('[data-mb-art]', form), holzbox = $('[data-mb-holzbox]', form), steinbox = $('[data-mb-steinbox]', form);
    const umschalten = () => { holzbox.hidden = art.value !== 'holz'; steinbox.hidden = art.value !== 'stein'; };
    art.addEventListener('change', umschalten);
    $('[data-mb-cancel]', form).addEventListener('click', () => { form.reset(); form.dataset.editId=''; $('[data-mb-submit]', form).textContent='Material speichern'; $('[data-mb-cancel]', form).hidden=true; umschalten(); });
    form.addEventListener('submit', ev => {
      ev.preventDefault();
      const name=$('[data-mb-name]',form).value.trim(), hersteller=$('[data-mb-hersteller]',form).value.trim(), dekor=$('[data-mb-dekor]',form).value.trim(), typ=art.value;
      const slug = s => s.normalize('NFD').replace(/[\u0300-\u036f]/g,'').toLowerCase().replace(/[^a-z0-9]+/g,'-').replace(/^-|-$/g,'').slice(0,60);
      let id=form.dataset.editId || [hersteller,dekor,name].map(slug).filter(Boolean).join('-');
      if (!id) { toast('Bitte einen Materialnamen eingeben.'); return; }
      if (!form.dataset.editId && (bibliothek[id] || MATL.bibliothek[id])) id += '-' + Date.now().toString(36);
      const m=Object.assign({}, MATL.bibliothek[id] || {}, {id,name,hersteller,dekor,art:typ,farbe:$('[data-mb-farbe]',form).value.toUpperCase(),glanz:$('[data-mb-glanz]',form).value,textur:$('[data-mb-textur]',form).value,zeit:jetztIso()});
      if (typ==='holz') m.holz=$('[data-mb-holz]',form).value;
      if (typ==='stein') m.stein=$('[data-mb-stein]',form).value;
      MATL.bibliothek=MATL.bibliothek||{}; MATL.bibliothek[id]=m;
      form.reset(); form.dataset.editId=''; $('[data-mb-submit]',form).textContent='Material speichern'; $('[data-mb-cancel]',form).hidden=true; umschalten();
      matSpeichern('Verwaltung: Materialbibliothek');
      vMaterialien(false);
    });
    if (!MATF.clickBound) {
      $('#b-v').addEventListener('click', ev => {
      const edit=ev.target.closest('[data-mb-edit]'), del=ev.target.closest('[data-mb-delete]');
      const currentForm=$('#mt-bib-form');
      if (!currentForm) return;
      if (edit){
        const m=MATL.bibliothek[edit.dataset.mbEdit]; if (!m) return;
        const a=$('[data-mb-art]',currentForm);
        currentForm.dataset.editId=m.id; $('[data-mb-name]',currentForm).value=m.name||''; $('[data-mb-hersteller]',currentForm).value=m.hersteller||''; $('[data-mb-dekor]',currentForm).value=m.dekor||'';
        a.value=m.art||'uni'; $('[data-mb-holz]',currentForm).value=m.holz||Object.keys(HOLZ)[0]; $('[data-mb-stein]',currentForm).value=m.stein||Object.keys(STEIN)[0];
        $('[data-mb-farbe]',currentForm).value=(m.farbe||'#cccccc').toLowerCase(); $('[data-mb-glanz]',currentForm).value=m.glanz||'naturmatt'; $('[data-mb-textur]',currentForm).value=m.textur||'';
        $('[data-mb-submit]',currentForm).textContent='Änderungen speichern'; $('[data-mb-cancel]',currentForm).hidden=false;
        $('[data-mb-holzbox]',currentForm).hidden=a.value!=='holz'; $('[data-mb-steinbox]',currentForm).hidden=a.value!=='stein';
        currentForm.scrollIntoView({behavior:'smooth',block:'center'});
      }
      if (del){
        const id=del.dataset.mbDelete;
        if (Object.values(MATL.mat||{}).some(e=>e.materialId===id)){ toast('Dieses Material ist noch Materialcodes zugeordnet. Zuordnungen zuerst ändern.'); return; }
        if (!confirm('Material aus der Bibliothek löschen?')) return;
        delete MATL.bibliothek[id]; matSpeichern('Verwaltung: Materialbibliothek'); vMaterialien(false);
      }
      });
      MATF.clickBound=true;
    }
  }
  const qi = $('[data-mt-q]'); if (qi) qi.addEventListener('input', () => { MATF.q = qi.value; clearTimeout(MATF.t); MATF.t = setTimeout(() => { vMaterialien(false); const x = $('[data-mt-q]'); if (x) { x.focus(); x.setSelectionRange(x.value.length, x.value.length); } }, 300); });
  const oc = $('[data-mt-offen]'); if (oc) oc.addEventListener('change', () => { MATF.offen = oc.checked; vMaterialien(false); });
}
// ---------- Materialien je Auftrag (14.12., Wunsch Mathias: «MDF Grundierfolie wird lackiert – dieses Material hat diese Farbe», nach RAL/NCS) ----------
// verwaltung/materialien.json auftrag:{<Auftrags-Nr.>:{code:{art auto|holz|uni, holz, farbe, ral, ncs, zeit}}} – gilt nur für diesen Auftrag (alle Positionen),
// geht vor der Festlegung in der Verwaltung. RAL/NCS → Farbe über lib/farben.js (Näherung am Bildschirm).
let FARBEN_LADEN = null;
// lib/farben.js (RAL/NCS → Farbe) + lib/farbwahl.js (Farbfächer, gemeinsam mit der 3D-Ansicht)
const skriptLaden = src => new Promise(ok => { const sc = document.createElement('script'); sc.src = src; sc.onload = sc.onerror = () => ok(); document.head.appendChild(sc); });
const farbenLaden = () => (window.FARBEN && window.FARBWAHL) ? Promise.resolve() : (FARBEN_LADEN = FARBEN_LADEN || Promise.all([window.FARBEN ? 0 : skriptLaden('lib/farben.js'), window.FARBWAHL ? 0 : skriptLaden('lib/farbwahl.js')]));
const matBasis = nr => String(nr).split('-')[0];
const MAT_INTERN = /^(Beschläge|Elektro|Bearbeitungen|Bestand \(Gruppe 0\)|Ohne Listeneintrag|Nicht eindeutig)$/;
function matCodesVon(nr){
  const b = matBasis(nr);
  return Object.entries(MATC.codes || {}).filter(([k, c]) => (c.auftraege || []).some(x => x === b || x.startsWith(b + '-')) && !/^__/.test(k)
    && !MAT_INTERN.test(c.label || ''))
    .map(([code, c]) => ({code, label:c.label || code})).sort((x, y) => x.label.localeCompare(y.label, 'de'));
}
const matImAuftrag = (nr, code) => { const e = ((MATL.auftrag || {})[matBasis(nr)] || {})[code]; return e && e.art && e.art !== 'auto' ? e : null; };
function kachelMaterial(d){
  if (!d.job || recht('3d') < 1) return null;
  const l = matCodesVon(d.nr), n = l.filter(x => matImAuftrag(d.nr, x.code)).length;
  return {titel:'Materialien', reihe:5, modul:'3d',
    status: l.length ? `${esc(mz(l.length, 'Material', 'Materialien'))}<br><span class="matt">${n ? n + ' im Auftrag festgelegt' : 'wie Verwaltung'}</span>` : '<span class="matt">noch nicht gesammelt</span>',
    knopf: l.length && recht('3d') >= 2 ? `<button class="knopf klein leer" type="button" data-a="mt-auftrag" data-nr="${esc(matBasis(d.nr))}">Farben festlegen</button>` : ''};
}
ERW.kacheln.push(kachelMaterial);
// Gebeiztes Holz (14.12., Wunsch Mathias «Farbe von gebeiztem Holz angeben, Struktur trotzdem sehen»): Holzart + Beizfarbe gemischt,
// die Maserung (Shader) bleibt darüber sichtbar. Gespeichert: {art:'holz', holz, farbe (gemischt), beize:{art grau|schwarz|weiss|dunkel|ral|ncs|frei, wert, farbe}}
const BEIZEN = {grau:['grau gebeizt', '#8A8A86'], schwarz:['schwarz gebeizt', '#1E1E1E'], weiss:['weiss gebeizt', '#F4F2EC'], dunkel:['dunkel gebeizt', '#4A3426']};
const BEIZ_ANTEIL = 0.7;
function farbMix(a, b, t){
  const h = x => [1, 3, 5].map(i => parseInt(String(x).slice(i, i + 2), 16));
  const A = h(a), B = h(b); if (A.some(isNaN) || B.some(isNaN)) return a;
  return '#' + A.map((v, i) => Math.round(v + (B[i] - v) * t).toString(16).padStart(2, '0')).join('').toUpperCase();
}
const beizText = b => !b ? '' : BEIZEN[b.art] ? BEIZEN[b.art][0] : 'gebeizt ' + (b.art === 'ral' ? 'RAL ' + b.wert : b.art === 'ncs' ? 'NCS ' + b.wert : b.farbe);
function mtZeile(nr, x){
  const e = matImAuftrag(nr, x.code) || {}, std = matWirkt(x.code, x.label);
  const art = e.materialId ? 'katalog:' + e.materialId : e.art === 'glas' ? 'glas:' + e.glas : e.art === 'holz' ? 'holz:' + e.holz : e.art === 'stein' ? 'stein:' + e.stein : e.ral ? 'ral' : e.ncs ? 'ncs' : e.art === 'uni' ? 'farbe' : 'auto';
  const farbe = e.farbe || (std && std.farbe) || '#cccccc';
  return `<div class="mta-zeile" data-mta="${esc(x.code)}">
    <span class="mt-muster${(art === 'auto' ? std && std.art === 'holz' : art.startsWith('holz')) ? ' holz' : ''}" style="--mf:${esc(art === 'auto' ? (std ? std.farbe : '#ddd') : farbe)}" data-mta-muster></span>
    <div class="mta-name"><b>${esc(x.label)}</b><div class="sehrklein matt"><code>${esc(x.code)}</code> · Standard: ${esc(std ? std.text : 'nicht festgelegt')}</div></div>
    <div class="mta-wahl"><select class="eingabe" data-mta-art data-vorher="${esc(art)}" aria-label="Aussehen ${esc(x.label)}">
      <option value="auto" ${art === 'auto' ? 'selected' : ''}>Standard (Verwaltung)</option>
      <option value="dekor">🔍 Dekor suchen (Egger, Swiss Krono …)</option>
      ${e.materialId ? `<option value="${esc(art)}" selected>Dekor: ${esc(dekorText(e))}</option>` : ''}
      <option value="ral" ${art === 'ral' ? 'selected' : ''}>RAL-Farbe</option><option value="ncs" ${art === 'ncs' ? 'selected' : ''}>NCS-Farbe</option>
      <optgroup label="Holz">${Object.entries(HOLZ).map(([k, h]) => `<option value="holz:${k}" ${art === 'holz:' + k ? 'selected' : ''}>${esc(h[0])}</option>`).join('')}</optgroup>
      ${steinOpt(art)}
      <optgroup label="Glas">${Object.entries(GLASART).map(([k, g]) => `<option value="glas:${k}" ${art === 'glas:' + k ? 'selected' : ''}>${esc(g[0])}</option>`).join('')}</optgroup>
      <option value="farbe" ${art === 'farbe' ? 'selected' : ''}>Farbe frei wählen</option></select>
    <input class="eingabe" data-mta-code placeholder="${art === 'ncs' ? 'z. B. S 0502-Y' : 'z. B. 9010'}" value="${esc(e.ral || e.ncs || '')}" ${art === 'ral' || art === 'ncs' ? '' : 'hidden'} aria-label="RAL- oder NCS-Nummer">
    <button class="knopf klein leer ff-knopf" type="button" data-a="ff-oeffnen" data-feld="code" ${art === 'ral' || art === 'ncs' ? '' : 'hidden'} title="Farbfächer">🎨 Fächer</button>
    <button class="knopf klein leer" type="button" data-a="mt-dekor" title="Dekor aus der Bibliothek suchen">🔍 Dekor</button>
    <input type="color" data-mta-farbe value="${esc(farbe.toLowerCase())}" ${art === 'farbe' ? '' : 'hidden'} aria-label="Farbe">
    <div class="mta-beize" data-mta-beizbox ${art.startsWith('holz:') ? '' : 'hidden'}><select class="eingabe" data-mta-beize aria-label="Beize">
      <option value="">natur (ungebeizt)</option>${Object.entries(BEIZEN).map(([k, b]) => `<option value="${k}" ${e.beize && e.beize.art === k ? 'selected' : ''}>${esc(b[0])}</option>`).join('')}
      <option value="ral" ${e.beize && e.beize.art === 'ral' ? 'selected' : ''}>gebeizt nach RAL</option><option value="ncs" ${e.beize && e.beize.art === 'ncs' ? 'selected' : ''}>gebeizt nach NCS</option>
      <option value="frei" ${e.beize && e.beize.art === 'frei' ? 'selected' : ''}>gebeizt, Farbe frei</option></select>
      <input class="eingabe" data-mta-bcode placeholder="z. B. 7016" value="${esc(e.beize && (e.beize.art === 'ral' || e.beize.art === 'ncs') ? e.beize.wert : '')}" ${e.beize && (e.beize.art === 'ral' || e.beize.art === 'ncs') ? '' : 'hidden'} aria-label="Beize RAL/NCS">
      <button class="knopf klein leer ff-knopf" type="button" data-a="ff-oeffnen" data-feld="bcode" ${e.beize && (e.beize.art === 'ral' || e.beize.art === 'ncs') ? '' : 'hidden'} title="Farbfächer für die Beize">🎨 Fächer</button>
      <input type="color" data-mta-bfarbe value="${esc(((e.beize && e.beize.art === 'frei' && e.beize.farbe) || '#6b5a48').toLowerCase())}" ${e.beize && e.beize.art === 'frei' ? '' : 'hidden'} aria-label="Beizfarbe"></div>
    <select class="eingabe" data-mta-glanz aria-label="Glanzgrad ${esc(x.label)}" title="Glanzgrad (für das Rendering)"><option value="">Glanzgrad: nicht angegeben</option>${Object.entries(GLANZ).map(([k, g]) => `<option value="${k}" ${e.glanz === k ? 'selected' : ''}>${esc(g[0])} (${g[1]} GE)</option>`).join('')}</select>
    <span class="sehrklein" data-mta-info></span></div></div>`;
}
// Glanzgrad je Material im Auftrag (18.12., Wunsch Mathias «Glanzgrad einstellen, hier naturmatt»; Entscheide: je Material im Auftrag, Schreiner-Stufen)
const GLANZ = {naturmatt:['Naturmatt', 5], stumpfmatt:['Stumpfmatt', 10], matt:['Matt', 20], seidenmatt:['Seidenmatt', 40], seidenglanz:['Seidenglanz', 60], glanz:['Glanz', 80], hochglanz:['Hochglanz', 95]};
function beizeLesen(z){
  const sel = $('[data-mta-beize]', z), code = $('[data-mta-bcode]', z), fa = $('[data-mta-bfarbe]', z); if (!sel) return null;
  const b = sel.value; code.hidden = !(b === 'ral' || b === 'ncs'); fa.hidden = b !== 'frei'; code.placeholder = b === 'ncs' ? 'z. B. S 5005-Y20R' : 'z. B. 7016';
  const fk = $('[data-a=ff-oeffnen][data-feld=bcode]', z); if (fk) fk.hidden = code.hidden;
  if (!b) return null;
  if (BEIZEN[b]) return {art:b, farbe:BEIZEN[b][1]};
  if (b === 'frei') return {art:'frei', farbe:fa.value.toUpperCase()};
  const w = code.value.trim(); if (!w) return {fehler:''};
  if (b === 'ral') { const r = window.FARBEN && FARBEN.ral(w); return r ? {art:'ral', wert:r.code, farbe:r.hex, name:r.name} : {fehler:'unbekannte RAL-Nummer (Beize)'}; }
  const h = window.FARBEN && FARBEN.ncs(w); return h ? {art:'ncs', wert:w.toUpperCase().replace(/^NCS\s*/, ''), farbe:h} : {fehler:'NCS nicht lesbar (Beize)'};
}
function mtAuftragFenster(nr){
  const l = matCodesVon(nr), a = auftraege().find(x => x.nr === nr);
  modal(`<h3>Materialien · ${esc(nr)}${a && a.titel ? ' ' + esc(a.titel) : ''}</h3>
    <p class="klein matt" style="margin-top:0">Gilt nur für diesen Auftrag (alle Positionen) und geht vor der Verwaltung, z. B. MDF Grundierfolie → lackiert RAL 9010. Im 3D mit «Echt» sichtbar, im Kundenlink immer.</p>
    <div id="mta-liste">${l.map(x => mtZeile(nr, x)).join('') || '<p class="matt">Für diesen Auftrag sind noch keine Materialien gesammelt.</p>'}</div>
    <p class="sehrklein matt">RAL und NCS werden am Bildschirm angenähert – verbindlich ist der Farbfächer.</p>
    <div class="modal-fuss"><button class="knopf" type="button" data-a="mt-auftrag-speichern" data-nr="${esc(nr)}">Speichern</button><button class="knopf leer" type="button" data-a="zu">Abbrechen</button></div>`);
  const box = $('#mta-liste'); if (!box) return;
  const auffrischen = z => {
    const art = $('[data-mta-art]', z).value, code = $('[data-mta-code]', z), farbe = $('[data-mta-farbe]', z), info = $('[data-mta-info]', z), mu = $('[data-mta-muster]', z);
    code.hidden = !(art === 'ral' || art === 'ncs'); farbe.hidden = art !== 'farbe'; code.placeholder = art === 'ncs' ? 'z. B. S 0502-Y' : 'z. B. 9010';
    const fk = $('[data-a=ff-oeffnen][data-feld=code]', z); if (fk) fk.hidden = code.hidden;
    let f = null, t = '';
    if (art === 'ral') { const r = window.FARBEN && FARBEN.ral(code.value); f = r && r.hex; t = r ? r.name : code.value.trim() ? 'unbekannte RAL-Nummer' : ''; }
    else if (art === 'ncs') { f = window.FARBEN && FARBEN.ncs(code.value); t = f ? '' : code.value.trim() ? 'NCS nicht lesbar (Form «S 0502-Y»)' : ''; }
    else if (art === 'farbe') f = farbe.value;
    else if (art.startsWith('stein:')) f = STEIN[art.slice(6)][1];
    else if (art.startsWith('glas:')) f = (GLASART[art.slice(5)] || GLASART.klar)[1];
    else if (art.startsWith('katalog:')) { const m = matBibliothek()[art.slice(8)]; f = m && m.farbe; t = m ? [m.dekor, dkHerst(m)].filter(Boolean).join(' · ') : 'Dekor nicht mehr in der Bibliothek'; }
    else if (art.startsWith('holz:')) { f = HOLZ[art.slice(5)][1]; const b = beizeLesen(z, false); if (b && b.farbe) f = farbMix(f, b.farbe, BEIZ_ANTEIL); else if (b && b.fehler) t = b.fehler; }
    else { const std = matWirkt(z.dataset.mta, ''); f = std && std.farbe; }
    const bb = $('[data-mta-beizbox]', z); if (bb) bb.hidden = !art.startsWith('holz:');
    if (!t && art.startsWith('holz:')) { const b = beizeLesen(z); if (b && b.name) t = 'Beize RAL ' + b.wert + ' ' + b.name; }
    info.textContent = t; info.classList.toggle('t-fehler', /unbekannt|nicht lesbar/.test(t));
    if (f) mu.style.setProperty('--mf', f);
    mu.classList.toggle('holz', art.startsWith('holz:') || (art.startsWith('katalog:') && (matBibliothek()[art.slice(8)] || {}).art === 'holz'));
    z.dataset.farbe = f || '';
  };
  farbenLaden().then(() => $$('[data-mta]', box).forEach(auffrischen));
  box.addEventListener('input', ev => { const z = ev.target.closest('[data-mta]'); if (z) auffrischen(z); });
  box.addEventListener('change', ev => { const z = ev.target.closest('[data-mta]'); if (!z) return;
    if (ev.target.matches('[data-mta-art]')) { if (ev.target.value === 'dekor') { ev.target.value = ev.target.dataset.vorher || 'auto'; auffrischen(z); return mtaDekor(z); } ev.target.dataset.vorher = ev.target.value; }
    auffrischen(z);
    if (ev.target.matches('[data-mta-art]')) { const c = $('[data-mta-code]', z); if (!c.hidden) c.focus(); } });
}
function mtaDekor(z){
  const sel = $('[data-mta-art]', z), alt = sel.value.startsWith('katalog:') ? sel.value.slice(8) : '';
  dekorWahl({titel:'Dekor für ' + ($('.mta-name b', z) || {}).textContent, wert:alt, wahl: id => {
    let o = $$('option', sel).find(x => x.value.startsWith('katalog:'));
    if (!o) { o = document.createElement('option'); sel.insertBefore(o, sel.options[2] || null); }
    o.value = 'katalog:' + id; o.textContent = 'Dekor: ' + dekorText(dekorEintrag(id)); sel.value = o.value;
    sel.dispatchEvent(new Event('change', {bubbles:true})); }});
}
async function mtAuftragSpeichern(nr){
  await farbenLaden();
  const z = jetztIso(), alt = (MATL.auftrag || {})[nr] || {}, neu = {};
  let fehler = 0;
  $$('#mta-liste [data-mta]').forEach(r => {
    const code = r.dataset.mta, art = $('[data-mta-art]', r).value, wert = $('[data-mta-code]', r).value.trim(), f = r.dataset.farbe;
    let e;
    if (art === 'auto') e = {art:'auto'};
    else if (art.startsWith('glas:')) { const g = GLASART[art.slice(5)] ? art.slice(5) : 'klar'; e = {art:'glas', glas:g, farbe:GLASART[g][1]}; }
    else if (art.startsWith('katalog:')) { const id = art.slice(8); e = dekorEintrag(id) || (alt[code] && alt[code].materialId === id ? Object.assign({}, alt[code]) : null); if (!e) { fehler++; return; } delete e.zeit; }
    else if (art.startsWith('holz:')) { const b = beizeLesen(r); if (b && (b.fehler !== undefined)) { fehler++; return; }
      e = {art:'holz', holz:art.slice(5), farbe: b ? farbMix(HOLZ[art.slice(5)][1], b.farbe, BEIZ_ANTEIL) : HOLZ[art.slice(5)][1]};
      if (b) e.beize = {art:b.art, ...(b.wert ? {wert:b.wert} : {}), farbe:b.farbe}; }
    else if (art.startsWith('stein:')) e = {art:'stein', stein:art.slice(6), farbe:STEIN[art.slice(6)][1]};
    else if (art === 'ral') { const x = window.FARBEN && FARBEN.ral(wert); if (!x) { fehler++; return; } e = {art:'uni', ral:x.code, farbe:x.hex}; }
    else if (art === 'ncs') { if (!f) { fehler++; return; } e = {art:'uni', ncs:wert.toUpperCase().replace(/^NCS\s*/, ''), farbe:f}; }
    else e = {art:'uni', farbe:f};
    const gl = ($('[data-mta-glanz]', r) || {}).value || ''; if (gl) e.glanz = gl;
    const a = alt[code] || {art:'auto'}, gleich = ['art', 'holz', 'stein', 'glas', 'ral', 'ncs', 'farbe', 'glanz', 'materialId', 'textur'].every(k => (a[k] || '') === (e[k] || '')) && JSON.stringify(a.beize || null) === JSON.stringify(e.beize || null);
    if (!gleich) neu[code] = Object.assign(e, {zeit:z});
  });
  if (fehler) { toast(`${fehler} Angabe${fehler > 1 ? 'n' : ''} nicht lesbar – bitte RAL-Nummer bzw. NCS-Bezeichnung prüfen.`); return; }
  if (!Object.keys(neu).length) { modalZu(); return; }
  MATL.auftrag = MATL.auftrag || {};
  MATL.auftrag[nr] = Object.assign({}, alt, neu);
  modalZu(); render();
  matSpeichern(`Auftrag ${nr}: Materialfarben`);
}
let matTimer = null;
function matSpeichern(nachricht){
  ls.set('beta-materialien', JSON.stringify(MATL));
  if (!repoBereit()) { toast('Nur auf diesem Gerät gespeichert – Gerät freischalten, damit es überall gilt.'); return; }
  clearTimeout(matTimer);
  matTimer = setTimeout(async () => {
    try { MATL = matMischen(await kontrolleSchreiben('verwaltung/materialien.json', MATL, matMischen, nachricht || 'Verwaltung: Materialien (Aussehen im 3D)'), MATL); ls.set('beta-materialien', JSON.stringify(MATL));
      spaeterVeroeffentlichen(); toast('Gespeichert – die 3D-Ansichten werden neu veröffentlicht.'); }
    catch(e){ toast('Speichern im Repo fehlgeschlagen: ' + e.message); }
  }, 1200);
}
function vGruppen(){
  const g = RECHTE.gruppen, gk = Object.keys(g);
  const zelle = (k, m) => {
    if (m.fix) return `<span class="klein matt">${k === 'admin' ? 'Bearbeiten 🔒' : 'Kein Zugriff 🔒'}</span>`;
    const s = rWert(k, g[k], m.k);
    return `<select class="s${s}" data-recht="${esc(k)}|${m.k}" aria-label="${esc(g[k].name)}: ${m.t}">${m.stufen.map(x => `<option value="${x}" ${x === s ? 'selected' : ''}>${STUFE[x]}</option>`).join('')}</select>`;
  };
  $('#b-v').innerHTML = `${keinRepoHinweis()}
  <div class="hilfebox">Die Rechte gelten für alle, die sich mit ihrem <b>persönlichen Passwort</b> anmelden (Reiter «Benutzer»). «Ansehen» blendet Knöpfe zum Ändern aus,
    «Kein Zugriff» den ganzen Bereich. Hinweis: Das ist eine Sperre in der Oberfläche – echte Server-Rechte kommen mit dem eigenen Server. Wer mit dem Planungs- oder Beta-Passwort anmeldet, ist Admin (Notzugang); das Werkstatt-Passwort hat die Rechte der Gruppe Werkstatt.</div>
  <div class="zwischen" style="margin-bottom:12px"><h3 style="margin:0">Gruppen und Rechte</h3><div class="zeile"><button class="knopf klein leer" type="button" data-a="rechte-standard">Standard</button><button class="knopf klein" type="button" data-a="gruppe-neu">+ Gruppe</button></div></div>
  <div class="tw rechte"><table class="tabelle"><thead><tr><th>Modul</th>${gk.map(k => `<th>${esc(g[k].name)}</th>`).join('')}</tr></thead><tbody>
    ${MODULE.map(m => `<tr><td><span style="color:var(--b-stark);font-weight:500">${m.t}</span><div class="sehrklein matt">${m.d}</div></td>${gk.map(k => `<td>${zelle(k, m)}</td>`).join('')}</tr>`).join('')}
  </tbody></table></div>
  <p class="klein matt" style="margin-top:10px">${RECHTE.zeit ? 'Zuletzt gespeichert ' + esc(kurz(RECHTE.zeit)) + '.' : 'Noch nicht gespeichert (Standard).'} Geräte ohne Upload-Schlüssel bekommen Änderungen mit der nächsten Veröffentlichung (etwa 1 Minute).</p>`;
}
let rechteTimer;
function rechteSpeichern(){
  RECHTE.zeit = jetztIso(); ls.set('beta-rechte', JSON.stringify(RECHTE));
  clearTimeout(rechteTimer);
  if (!repoBereit()) return;
  rechteTimer = setTimeout(async () => {
    try { RECHTE = await kontrolleSchreiben('verwaltung/rechte.json', RECHTE, (fern, lokal) => (!fern || String(lokal.zeit) >= String(fern.zeit || '')) ? lokal : fern, 'Verwaltung: Gruppen und Rechte'); ls.set('beta-rechte', JSON.stringify(RECHTE)); toast('Rechte gespeichert.'); spaeterVeroeffentlichen(); }
    catch(e){ toast('Rechte nicht im Repo gespeichert: ' + e.message); }
  }, 1200);
}
function vGeraet(){
  const s = W.S();
  if (!s.token) {
    $('#b-v').innerHTML = `<div class="karte"><h3>Gerät freischalten</h3><p>Damit dieses Gerät Pläne hochladen und Aufmasse, Tickets und Angaben für alle speichern kann, einmal den Freischalt-Schlüssel einfügen (von Mathias). Er bleibt nur auf diesem Gerät.</p>
      <p class="klein matt">Ohne Freischaltung lässt sich alles ansehen; Eingaben bleiben dann nur auf diesem Gerät.</p><div id="b-upplatz"></div></div>${GTEST_KARTE()}`;
    W.uploadEinbetten($('#b-upplatz'), '', '', ''); gtestZeigen();
    return;
  }
  $('#b-v').innerHTML = `<div class="karte"><h3>Gerät</h3><p><span class="t-gut">✓</span> Dieses Gerät ist freigeschaltet: Pläne hochladen, Aufmasse, Tickets und Angaben werden zentral gespeichert und sind auf allen freigeschalteten Geräten gleich.</p>
    ${ablaufHinweis()}<form data-form="ablauf" class="zeile" style="align-items:end;margin:10px 0"><label class="feld" style="margin:0"><span>Schlüssel gültig bis</span><input type="date" name="ablauf" value="${esc((W.ablauf && W.ablauf()) || '')}"></label><button class="knopf klein leer" type="submit">Speichern</button></form>
    <p class="klein matt" style="margin-top:0">Das Datum steht bei GitHub beim Schlüssel. 14 Tage vorher erscheint eine Warnung.</p>
    <details class="klein matt"><summary>Technische Angaben</summary>Speicherort: privates GitHub-Repo <code>${esc(s.repo)}</code>, Branch «kontrolle». Der Schlüssel liegt nur im Browser dieses Geräts.</details>
    <div class="kfuss"><button class="knopf klein leer" type="button" data-a="schluessel-weg">Freischaltung aufheben</button></div></div>
    ${DEMO ? `<div class="karte abschnitt"><h3>Demo</h3><p>Vorführ-Umgebung mit erfundenen Daten (Musterschreinerei). Alles hier ist vom echten System getrennt (eigener Daten-Branch, eigener Speicher auf dem Gerät).</p>
      <p class="klein matt">Bitte nur Test-Dateien hochladen – das Demo-Passwort ist bekannt.</p>
      <div class="kfuss"><button class="knopf klein" type="button" data-a="beta-sync">Demo-Seite neu schreiben</button>${istAdmin() ? '<button class="knopf klein leer" type="button" data-a="demo-reset">Demo zurücksetzen</button>' : ''}</div>
      <p class="klein matt">«Demo zurücksetzen» löscht alles, was in der Demo erfasst wurde, und legt die Musterdaten mit heutigem Datum neu an (vor einer Präsentation). Danach auf anderen Geräten einmal ab- und wieder anmelden.</p></div>` : BETA_SEITE ? `<div class="karte abschnitt"><h3>Testumgebung</h3><p>Hier werden neue Funktionen mit den echten Daten getestet, bevor sie in die normale 3D-Werkstatt kommen. Was hier gespeichert wird (Aufmass, Tickets, Uploads), gilt auch dort.</p>
      <p class="klein matt">Neue 3D-Ansichten erscheinen nach einem Upload automatisch. Wurde in der normalen 3D-Werkstatt hochgeladen: «Beta-Daten aktualisieren» und nach 1–2 Minuten neu laden.</p>
      <p class="klein matt">${ls.get('beta-sync-zeit') ? 'Zuletzt angestossen ' + esc(kurz(ls.get('beta-sync-zeit'))) + '.' : ''}</p>
      <div class="kfuss"><button class="knopf klein" type="button" data-a="beta-sync">Beta-Daten aktualisieren</button><a class="knopf klein leer" href="../3d/">Zur normalen 3D-Werkstatt</a></div></div>` : ''}${GTEST_KARTE()}`;
  gtestZeigen();
}
const GTEST_KARTE = () => `<div class="karte abschnitt"><h3>Gerät prüfen</h3>
  <p class="klein">Prüft mit einem Tipp, was die 3D-Werkstatt auf diesem Handy, Tablet oder PC braucht: 3D-Grafik, Speicher, Offline, Kamera, Bluetooth für den Bosch-Laser, AR.
    Das Ergebnis kann als Ticket gespeichert werden – so sehen wir, welche Geräte funktionieren.</p>
  <div class="kfuss"><button class="knopf klein" type="button" data-a="geraet-test">Gerät prüfen</button>
    <button class="knopf klein leer" type="button" data-a="geraet-bosch">Bosch testen</button>
    <button class="knopf klein leer" type="button" data-a="geraet-bosch" data-alle="1" title="Zeigt alle Bluetooth-Geräte in der Nähe – wenn der Bosch in der normalen Liste fehlt">Bosch: alle Geräte zeigen</button>
    <button class="knopf klein leer" type="button" data-a="geraet-ticket" ${GTEST ? '' : 'disabled'}>Ergebnis als Ticket senden</button></div>
  <div id="b-gtest" style="margin-top:12px"></div></div>`;
// Beta-Testumgebung: leerer Commit (Baum von «beta») auf beta-sync/<zeit> → Workflow «Beta-Seite veröffentlichen» übernimmt die Produktionsdaten
async function ausloesen(basis, praefix, text){
  const repo = '/repos/' + W.S().repo;
  const b = await W.gh('GET', repo + '/git/ref/heads/' + basis), c = await W.gh('GET', repo + '/git/commits/' + b.object.sha);
  const n = await W.gh('POST', repo + '/git/commits', {message:text, tree:c.tree.sha, parents:[b.object.sha]});
  await W.gh('POST', repo + '/git/refs', {ref:'refs/heads/' + praefix + new Date().toISOString().replace(/[-:]/g, '').replace('T', '-').slice(0, 15) + '-' + Math.random().toString(36).slice(2, 6), sha:n.sha});
}
async function betaSync(){
  if (DEMO) { await ausloesen('beta', 'demo-sync/', 'Demo-Seite neu schreiben'); ls.set('beta-sync-zeit', jetztIso()); return; }   // Demo: nur die Demo-Seite, nie Produktionsdaten
  await ausloesen('beta', 'beta-sync/', 'Beta-Seite: Daten aus der Produktion übernehmen'); ls.set('beta-sync-zeit', jetztIso()); }
// Produktion (…/3d/): Branch sync/<zeit> (Baum von main) → Workflow «3D-Ansicht erzeugen», Job einrichten: Zugang, Logins, Rechte neu schreiben
async function prodSync(){ if (DEMO) return; await ausloesen('main', 'sync/', 'Produktion: Zugang und Benutzer veröffentlichen'); }

// ====================================================================
// Ereignisse
// ====================================================================
// alle Positions-Einträge des Auftrags (auch gelöschte), Phase setzen: wert = neue Phase (null = unverändert), nurVon = nur Positionen mit dieser Phase
function posAlle(a, wert, nurVon){
  const alle = JSON.parse(JSON.stringify((a.m && a.m.pos) || {})), z = jetztIso();
  if (wert != null) Object.values(alle).forEach(p => { if (p && !p.weg && (nurVon == null || posPhase(p) === nurVon)) { Object.assign(p, phSetzen(wert)); p.zeit = z; } });
  return alle;
}
function abschliessen(a){
  const n = (a.pos || []).length;
  if (!confirm(`Auftrag ${a.nr} abschliessen und archivieren?${n ? `\nAlle ${n} Positionen werden abgeschlossen.` : ''}\nEr verschwindet aus der Übersicht und bei der Werkstatt; unter Aufträge → Archiv bleibt er erhalten.`)) return;
  W.speichereUeb(a.nr, Object.assign(phSetzen(4), {archiv:true, titel:a.titel, kunde:a.kunde}, n ? {pos:posAlle(a, 4)} : {}), true);
  toast('Abgeschlossen und archiviert – zu finden unter Aufträge → Archiv.'); location.hash = '#/auftraege';
}
function posFenster(a, q){
  modal(`<h3>${q ? 'Position ' + esc(q.nr) : 'Neue Position'}</h3><form data-form="pos" data-nr="${esc(a.nr)}" data-id="${esc(q ? q.id : '')}">
    <div class="raster r2"><label class="feld"><span>Nummer</span><input name="posnr" required value="${esc(q ? q.nr : neuePosNr(a))}" inputmode="numeric" maxlength="12"></label>
      <label class="feld"><span>Bezeichnung</span><input name="titel" value="${esc(q ? q.titel || '' : '')}" placeholder="z. B. Garderobe, Küche, Empfang"></label></div>
    <p class="klein matt">Nummer fortlaufend vorgeschlagen, frei änderbar (z. B. CAD+T-Hauptposition). ${q && hatInhalt(q.daten) ? `Links und QR-Codes bleiben unter ${esc(q.key)}.` : ''}</p>
    <div class="modal-fuss"><button type="button" class="knopf leer" data-a="zu">Abbrechen</button><button class="knopf" type="submit">${q ? 'Speichern' : 'Anlegen'}</button></div></form>`);
}

const AKTION = {
  'kachel-mehr'(el){ const f = KACHEL_MEHR[el.dataset.k]; if (!f) return; modal(`<div class="k-modal">${f()}</div><div class="modal-fuss"><button type="button" class="knopf leer" data-a="zu">Schliessen</button></div>`); },
  'zum-upload'(){ const d = $('.b-upklapp'); if (d) { d.open = true; d.scrollIntoView({behavior:'smooth', block:'start'}); } },
  thema(){ THEMA = THEMA === 'hell' ? 'dunkel' : 'hell'; ls.set('beta-thema', THEMA); firmaAnwenden(); },
  async abmelden(){ if (syncTimer || ls.get('beta-sync-offen')) { toast('Änderungen werden veröffentlicht …'); await syncJetzt(); } W.abmelden(); },
  menu(){ $('#b-nav').classList.toggle('offen'); },
  'nav-mehr'(el){ const an = el.getAttribute('aria-expanded') !== 'true'; el.setAttribute('aria-expanded', String(an)); el.parentNode.classList.toggle('offen', an); },
  zu(){ modalZu(); },
  scannen(){ W.scannen(); },
  'benutzer-neu'(){ benutzerFenster(''); },
  'prot-neu'(){ PROT.eintraege = null; protLaden(false); vProtokoll(); },
  'prot-mehr'(){ protLaden(true); vProtokoll(); },
  'benutzer-bearb'(el){ benutzerFenster(el.dataset.id); },
  'benutzer-weg'(el){ if (recht('verwaltung') >= 2) benutzerLoeschen(el.dataset.id); },
  'nas-kopieren'(el){ const p = el.dataset.wert;
    const ok = () => toast('Pfad kopiert – im Explorer (Windows-Taste + E) oben in die Adresszeile einfügen und Enter.');
    (navigator.clipboard ? navigator.clipboard.writeText(p) : Promise.reject()).then(ok, () => prompt('Pfad kopieren (Ctrl+C):', p)); },
  kopieren(el){ navigator.clipboard.writeText(el.dataset.wert).then(() => toast('Link kopiert.'), () => prompt('Link:', el.dataset.wert)); },
  csv(el){ W.csvLaden(el.dataset.nr); },
  'auftrag-neu'(){
    modal(`<h3>Neuer Auftrag</h3><form data-form="auftrag-neu"><div class="raster r2"><label class="feld"><span>Auftragsnummer</span><input name="nr" required inputmode="numeric" placeholder="26432"></label>
      <label class="feld"><span>Projektleitung *</span>${plFeld(ICH() && !ICH().not ? (ICH().kuerzel || ICH().name || '') : '')}</label></div>
      <label class="feld"><span>Montage-Start</span><input type="date" name="mt"></label>
      <label class="feld"><span>Objekt</span><input name="titel" placeholder="z. B. Küche Wohnung …"></label><label class="feld"><span>Kunde</span><input name="kunde"></label>${personenListe()}
      <div class="modal-fuss"><button type="button" class="knopf leer" data-a="zu">Abbrechen</button><button class="knopf" type="submit">Anlegen und öffnen</button></div></form>`);
  },
  'auftr-filter'(el){ AUFTR_FILTER = el.dataset.wert; render(false); },
  'ub-wer'(el){ ls.set(uebWerKey(), el.dataset.wert); render(false); },
  'ub-mehr'(el){ UEB_OFFEN[el.dataset.sp] = !UEB_OFFEN[el.dataset.sp]; render(false); },
  stern(el){   // je Person anheften (Wunsch Mathias 07.12.): m.stern[benutzer-id]
    const a = auftrag(el.dataset.nr), id = sternId(), st = Object.assign({}, (a.m && a.m.stern) || {});
    st[id] = {an:!hatStern(a), zeit:jetztIso()};   // je Person mit Zeit → Zusammenführen je Person (index.html uebMischen)
    W.speichereUeb(a.nr, {stern:st, titel:a.titel, kunde:a.kunde}); render(false);
  },
  'auftr-sort'(el){ const k = el.dataset.k; AUFTR_SORT = {k, r:AUFTR_SORT.k === k ? -AUFTR_SORT.r : (k === 'nr' ? -1 : 1)}; ls.set('beta-auftr-sort', JSON.stringify(AUFTR_SORT)); render(false); },
  phase(el){
    const a = auftrag(el.dataset.nr), i = +el.dataset.wert, n = (a.pos || []).length;
    if (i === 4) return abschliessen(a);
    if (n) { if (!confirm(`Alle ${n} Positionen auf «${PHASEN[i]}» setzen?`)) return; W.speichereUeb(a.nr, {pos:posAlle(a, i)}, true); }
    else W.speichereUeb(a.nr, phSetzen(i), true);   // true: Werkstatt-Liste (archiv.json) neu schreiben lassen
    toast(`Phase «${PHASEN[i]}» gesetzt.`);
  },
  archiv(el){
    const a = auftrag(el.dataset.nr);
    if (!a.archiv) { if (!confirm(`Auftrag ${a.nr} archivieren?\nEr verschwindet aus der Übersicht und bei der Werkstatt; unter Aufträge → Archiv bleibt er erhalten.`)) return;
      W.speichereUeb(a.nr, {archiv:true, titel:a.titel, kunde:a.kunde}, true); toast('Archiviert – zu finden unter Aufträge → Archiv.'); location.hash = '#/auftraege'; return; }
    // wieder aktiv: abgeschlossene Phase zurück auf Verrechnen, sonst bliebe der Auftrag aus der Übersicht ausgeblendet
    const aend = {archiv:false, titel:a.titel, kunde:a.kunde};
    if ((a.pos || []).length) aend.pos = posAlle(a, 3, 4); else if (phase(a) === 4) Object.assign(aend, phSetzen(3));
    W.speichereUeb(a.nr, aend, true); toast('Wieder aktiv.');
  },
  'pos-neu'(el){ posFenster(auftrag(el.dataset.nr), null); },
  // Auftrag löschen (07.12., nur Admin): Grabstein weg:true in der Übersicht (+ in den Aufmass-Listen) – neueste Zeit gewinnt, Geräte-Kopien bringen ihn nicht zurück
  async 'auftrag-weg'(el){
    if (!istAdmin()) { toast('Löschen dürfen nur Admins.'); return; }
    const a = auftrag(el.dataset.nr), nr = a.nr;
    if (!confirm(`Auftrag ${nr}${a.titel ? ' «' + a.titel + '»' : ''} löschen?\n\nEr verschwindet überall (Übersicht, Archiv, Aufmass-Listen, Werkstatt). 3D-Ansichten, Pläne und Aufmass-Daten bleiben gespeichert, sind aber nicht mehr verlinkt.`)) return;
    W.speichereUeb(nr, Object.assign({weg:true, archiv:true, titel:'', kunde:''}, phSetzen(4)), true);
    if (repoBereit()) for (const pfad of ['tueren/index.json', 'planaufmass/index.json', 'raum/index.json']) {
      try { const f = await W.holeKontrolle(pfad); if (!f.d || !(f.d.auftraege || []).some(x => x.nr === nr && !x.weg)) continue;
        await kontrolleSchreiben(pfad, null, d => Object.assign({}, d, {auftraege:(d.auftraege || []).filter(x => x.nr !== nr).concat([{nr, weg:true, titel:'', zeit:jetztIso()}])}), `Auftrag ${nr} gelöscht: Liste`);
      } catch(e){}
    }
    toast(`Auftrag ${nr} gelöscht.`); location.hash = '#/auftraege';
  },
  'zu-start'(el){ zuFenster(el.dataset.typ, el.dataset.key, el.dataset.plan || ''); },
  'pos-bearb'(el){ const a = auftrag(el.dataset.nr); posFenster(a, (a.pos || []).find(q => q.id === el.dataset.id)); },
  'pos-phase'(el){
    const a = auftrag(el.dataset.nr), q = (a.pos || []).find(x => x.id === el.dataset.id), i = +el.dataset.wert; if (!q) return;
    const alle = posAlle(a, null); const rec = alle[q.id] || {id:q.id, nr:q.nr, titel:q.titel || '', schluessel:q.key, erstellt:jetztIso()};
    alle[rec.id] = Object.assign({}, rec, phSetzen(i), {zeit:jetztIso()});
    const offen = Object.values(alle).filter(x => x && !x.weg && posPhase(x) < 4).length;
    if (i === 4 && !offen && confirm(`Alle Positionen sind abgeschlossen. Auftrag ${a.nr} abschliessen und archivieren?`)) {
      W.speichereUeb(a.nr, Object.assign({pos:alle}, phSetzen(4), {archiv:true, titel:a.titel, kunde:a.kunde}), true); toast('Auftrag abgeschlossen und archiviert.'); location.hash = '#/auftraege'; return;
    }
    W.speichereUeb(a.nr, {pos:alle, titel:a.titel, kunde:a.kunde}, true); toast(`Position ${q.nr}: «${PHASEN[i]}».`);
  },
  'pos-weg'(el){
    const a = auftrag(el.dataset.nr), q = (a.pos || []).find(x => x.id === el.dataset.id); if (!q) return;
    if (!confirm(`Position ${q.nr} löschen?${hatInhalt(q.daten) || (PLAENE[q.key] && PLAENE[q.key].liste.length) ? '\n3D-Ansicht, Pläne und Aufmass bleiben gespeichert, werden hier aber nicht mehr angezeigt.' : ''}`)) return;
    posSpeichern(a, {id:q.verwaist ? neueId() : q.id, nr:q.nr, titel:q.titel || '', schluessel:q.key, weg:true}); toast('Position gelöscht.'); location.hash = '#/auftrag/' + encodeURIComponent(a.nr);
  },
  async 'plan-oeffnen'(el){
    const w = window.open('', '_blank'); if (w) w.document.write('<p style="font:16px system-ui;padding:20px">Plan wird geladen …</p>');
    try {
      const r = await fetch(planPfad(el.dataset.key, 'plaene/' + encodeURIComponent(el.dataset.id) + '.json'), {cache:'no-store'});
      if (!r.ok) throw new Error('nicht gefunden (' + r.status + ')');
      const url = URL.createObjectURL(new Blob([await entschluesselnBytes(await r.json(), W.S().ansichtPw)], {type:'application/pdf'}));
      if (w) w.location.href = url; else location.href = url;
    } catch(e){ if (w) w.close(); toast('Plan nicht geöffnet: ' + e.message); }
  },
  async 'plan-weg'(el){
    const key = el.dataset.key, id = el.dataset.id, x = ((PLAENE[key] || {}).liste || []).find(y => y.id === id);
    if (!repoBereit()) { toast('Zuerst das Gerät freischalten (Verwaltung → Gerät).'); return; }
    if (!confirm(`Plan «${x ? x.name : id}» entfernen? Auch die Werkstatt sieht ihn dann nicht mehr.`)) return;
    PLAN_LAEUFT[key] = {text:'Plan wird entfernt …'}; plaeneLaden(key, true);
    try { await planAuftrag(key, {schluessel:key, aktion:'weg', ids:[id], von:ls.get('beta-name') || '', zeit:jetztIso(), dateien:[]}, []);
      planWarten(key, liste => !liste.some(y => y.id === id)); }
    catch(e){ delete PLAN_LAEUFT[key]; toast('Entfernen fehlgeschlagen: ' + e.message); plaeneLaden(key, true); }
  },
  'ticket-neu'(el){ ticketFormular({bezug:el.dataset.bezug}); },
  't-filter'(el){ T_FILTER[el.dataset.feld] = el.dataset.wert; render(false); },
  't-prio'(el){ T_FILTER.prio = T_FILTER.prio === el.dataset.wert ? 'alle' : el.dataset.wert; render(false); },
  async 'foto-weg'(el){
    const nr = el.dataset.nr, f = ((FOTOS[nr] || {}).fotos || {})[el.dataset.id]; if (!f || !confirm('Foto löschen?')) return;
    const x = Object.assign({}, f, {weg:true, zeit:jetztIso()}); FOTOS[nr] = fotosMischen(FOTOS[nr], {fotos:{[x.id]:x}}); fotosZeichnen(nr);
    try { FOTOS[nr] = await kontrolleSchreiben(fotosPfad(nr), FOTOS[nr], fotosMischen, `Auftrag ${nr}: Foto gelöscht`); toast('Foto gelöscht.'); } catch(e){ toast('Löschen nicht gespeichert: ' + e.message); }
  },
  async 'foto-gross'(el){ try { window.open(await fotoUrl(el.dataset.foto), '_blank', 'noopener'); } catch(e){ toast('Foto nicht geladen.'); } },
  'firma-speichern'(){ firmaSpeichern(); },
  'firma-standard'(){ ENTWURF = Object.assign({}, FIRMA_STANDARD); $$('[data-entwurf]').forEach(i => { i.value = i.type === 'color' ? ENTWURF[i.dataset.entwurf].toLowerCase() : ENTWURF[i.dataset.entwurf]; }); vorschau(); $$('[data-logo-info]').forEach(i => { i.textContent = 'Standard geladen – noch nicht gespeichert.'; }); },
  'logo-standard'(el){ const s = el.dataset.wert; ENTWURF[s === 'dunkel' ? 'logoDunkel' : 'logoHell'] = ''; vorschau(); $(`[data-logo-info="${s}"]`).textContent = 'Standard-Logo – noch nicht gespeichert.'; },
  'mt-auftrag'(el){ const nr = el.dataset.nr; if (Object.keys(MATC.codes || {}).length) mtAuftragFenster(nr); matLaden().then(() => { if (!$('#mta-liste')) mtAuftragFenster(nr); }); },
  'mt-auftrag-speichern'(el){ mtAuftragSpeichern(el.dataset.nr); },
  'ff-oeffnen'(el){ const z = el.closest('[data-mta]'); if (!z) return; farbenLaden().then(() => {
    const feld = el.dataset.feld, art = feld === 'bcode' ? $('[data-mta-beize]', z).value : $('[data-mta-art]', z).value, inp = $(feld === 'bcode' ? '[data-mta-bcode]' : '[data-mta-code]', z);
    window.FARBWAHL.oeffnen({art, wert:inp.value, gruppe: feld === 'bcode' ? '8' : '9', titel:(feld === 'bcode' ? 'Beize · ' : '') + (art === 'ral' ? 'RAL-Farbfächer' : 'NCS-Farbkreis'),
      wahl: w => { inp.value = w; inp.dispatchEvent(new Event('input', {bubbles:true})); }}); }); },
  'mt-dekor'(el){ if (el.closest('[data-mta]')) return mtaDekor(el.closest('[data-mta]')); mtDekorWahl(el.dataset.code); },
  'mt-auto'(el){ MATL.mat[el.dataset.code] = {art:'auto', zeit:jetztIso()}; matSpeichern(); vMaterialien(false); },
  'farbe-standard'(){ ENTWURF.akzent = FIRMA_STANDARD.akzent; const i = $('[data-entwurf=akzent]'); if (i) i.value = ENTWURF.akzent.toLowerCase(); vorschau(); },
  'rechte-standard'(){ if (!confirm('Alle Rechte auf den Standard zurücksetzen?')) return; RECHTE.gruppen = JSON.parse(JSON.stringify(GRUPPEN_STANDARD)); rechteSpeichern(); vGruppen(); },
  'gruppe-neu'(){ modal(`<h3>Neue Gruppe</h3><form data-form="gruppe"><label class="feld"><span>Name</span><input name="name" required placeholder="z. B. Lernende"></label>
    <p class="klein matt">Die neue Gruppe startet ohne Zugriff. Danach die Rechte in der Tabelle setzen.</p>
    <div class="modal-fuss"><button type="button" class="knopf leer" data-a="zu">Abbrechen</button><button class="knopf" type="submit">Anlegen</button></div></form>`); },
  async 'demo-reset'(){
    if (!DEMO || !istAdmin()) return;
    if (!repoBereit()) { toast('Zuerst das Gerät freischalten (Verwaltung → Gerät).'); return; }
    if (!confirm('Demo zurücksetzen? Alles, was in der Demo erfasst wurde (Aufgaben, Aufmass, Uploads, Kundenwünsche), wird gelöscht und die Musterdaten neu angelegt.')) return;
    try { await ausloesen('beta', 'demo-reset/', 'Demo zurücksetzen'); }
    catch(e){ toast('Nicht gestartet: ' + e.message); return; }
    // Kopien auf diesem Gerät löschen, sonst kämen die alten Demo-Daten beim nächsten Speichern zurück (nur Demo-Speicher, Präfix «demo:»)
    const weg = []; for (let i = 0; i < localStorage.length; i++) { const k = localStorage.key(i); if (k && k.startsWith('demo:')) weg.push(k.slice(5)); }
    weg.forEach(k => { try { localStorage.removeItem(k); } catch(e){} });
    for (const n of ['raumaufmass', 'planaufmass', 'tueraufmass', 'cncpruefung']) try { indexedDB.deleteDatabase(n); } catch(e){}
    try { await caches.delete('gh-etag-v1'); } catch(e){}
    alert('Demo wird zurückgesetzt – in etwa 2 Minuten neu anmelden.');
    location.replace(location.pathname);
  },
  async 'beta-sync'(){
    if (!repoBereit()) { toast('Zuerst das Gerät freischalten (Verwaltung → Gerät).'); return; }
    try { await betaSync(); toast(DEMO ? 'Demo-Seite wird neu geschrieben – in 1–2 Minuten neu laden.' : 'Beta-Daten werden übernommen – in 1–2 Minuten neu laden.'); if (aktuell().name === 'verwaltung') render(false); }
    catch(e){ toast('Aktualisieren fehlgeschlagen: ' + e.message); }
  },
  async 'geraet-test'(el){
    el.disabled = true; el.textContent = 'Prüfe …';
    try { GTEST = Object.assign(GTEST || {}, {liste:await geraetPruefen(), zeit:jetztIso()}); } finally { el.disabled = false; el.textContent = 'Nochmals prüfen'; }
    gtestZeigen(); const t = $('[data-a=geraet-ticket]'); if (t) t.disabled = false;
    const n = GTEST.liste.filter(x => x.ok === false).length; toast(n ? `${n} Punkt(e) nicht verfügbar – siehe Liste.` : 'Alles verfügbar.');
  },
  async 'geraet-bosch'(el){
    const alle = !!(el && el.dataset.alle);
    if (!navigator.bluetooth) { toast('Bosch geht nur mit Chrome auf Android oder PC – auf iPhone/iPad Masse von Hand eintippen.'); return; }
    try {
      if (!window.GLM) await new Promise((ok, nein) => { const sc = document.createElement('script'); sc.src = 'glm.js'; sc.onload = ok; sc.onerror = () => nein(new Error('glm.js nicht geladen')); document.head.appendChild(sc); });
      GTEST = Object.assign(GTEST || {liste:[]}, {bosch:{ok:false, text:'Verbinden … am Laser messen, sobald «verbunden» erscheint.'}}); gtestZeigen();
      window.GLM.beiStatus = st => { if (!GTEST.bosch.wert) { GTEST.bosch.text = window.GLM.text() + (st === 'fehler' || st === 'keins' ? ' – ' + window.GLM.hinweis() : st === 'ok' ? ' – jetzt am Laser messen' : ''); gtestZeigen(); } };
      window.GLM.beiWert = v => { GTEST.bosch = {ok:true, wert:v, text:`${window.GLM.name || 'Bosch'}: Messwert ${v} mm empfangen`}; gtestZeigen(); toast(`Bosch: ${v} mm`); };
      await window.GLM.verbinden(alle);
      if (window.GLM.status !== 'ok' && !GTEST.bosch.wert) GTEST.bosch = {ok:false, text:window.GLM.text() + ' – ' + (window.GLM.hinweis() || '') + (window.GLM.diagnose() ? '\nDiagnose: ' + window.GLM.diagnose().split('\n').slice(-6).join(' | ') : '')};
      gtestZeigen();
    } catch(e){ GTEST.bosch = {ok:false, text:'Bosch-Test nicht möglich: ' + e.message}; gtestZeigen(); }
  },
  async 'geraet-ticket'(){
    if (!GTEST || !GTEST.liste) { toast('Zuerst «Gerät prüfen».'); return; }
    const fehlt = GTEST.liste.filter(x => x.ok === false).length + (GTEST.bosch && !GTEST.bosch.ok ? 1 : 0);
    await ticketAnlegen({typ:fehlt ? 'fehler' : 'wunsch', prio:'tief', status:fehlt ? 'offen' : 'erledigt', titel:`Gerätetest: ${kurzUA()}${fehlt ? ` – ${fehlt} Punkt(e) nicht verfügbar` : ' – alles ok'}`,
      text:gtestText(), bereich:'Verwaltung', bezug:'Gerätetest', von:ls.get('beta-name') || 'Gerätetest'}, []);
  },
  'schluessel-weg'(){ const b = document.getElementById('keyDel'); if (b) b.click(); setTimeout(() => render(false), 50); },
};
function klick(ev){
  const a = ev.target.closest('[data-a]');
  const fn = a && root.contains(a) && (AKTION[a.dataset.a] || ERW.aktionen[a.dataset.a]);
  if (fn && !darf(a)) { ev.preventDefault(); toast('Nur Ansehen – dafür fehlt deiner Gruppe die Berechtigung.'); return; }
  if (fn) { if (a.tagName !== 'A') ev.preventDefault(); fn(a, ev); return; }
  if (ev.target.id === 'b-modal') { modalZu(); return; }
  const z = ev.target.closest('[data-href]');
  if (z && !ev.target.closest('a,button,input,select,label,textarea')) { if (z.dataset.extern) location.href = z.dataset.href; else location.hash = z.dataset.href; }
}
function eingabe(ev){
  const t = ev.target;
  if (t.dataset.prot === 'q') { PROT.filter.q = t.value; clearTimeout(PROT.t); PROT.t = setTimeout(() => { vProtokoll(); const x = $('[data-prot=q]'); if (x) { x.focus(); x.setSelectionRange(x.value.length, x.value.length); } }, 300); }
  if (t.dataset.suche) { SUCHE[t.dataset.suche] = t.value; const q = t.value.toLowerCase(); $$('#b-liste [data-text]').forEach(r => { r.hidden = q ? !r.dataset.text.includes(q) : r.dataset.aus === '1'; });
    const brett = $('#ub-brett'); if (brett) { brett.hidden = !!q; $('#b-liste').hidden = !q; }
    const tr = $('#b-liste [data-trenner]'); if (tr) tr.hidden = !$$('#b-liste [data-archiv]').some(r => !r.hidden);
    const leer = $('#b-liste [data-leer]'); if (leer) { const z = $$('#b-liste [data-text]'); leer.hidden = !z.length || z.some(r => !r.hidden); (leer.cells ? leer.cells[0] : leer).textContent = q || !leer.cells ? 'Keine Treffer.' : 'Keine aktiven Aufträge.'; } }
  if (t.dataset.entwurf && ENTWURF) { ENTWURF[t.dataset.entwurf] = t.value; vorschau(); }
  ERW.eingaben.forEach(fn => fn(ev));
}
function aenderung(ev){
  const t = ev.target;
  if (t.dataset.logoDatei && t.files[0]) { logoLaden(t.files[0], t.dataset.logoDatei); t.value = ''; }
  if (t.dataset.fotosNeu !== undefined) { if (darf(t) && t.files && t.files.length) fotosHochladen(t.dataset.fotosNeu, [...t.files]); t.value = ''; return; }
  if (t.dataset.planDatei !== undefined && !darf(t)) { t.value = ''; return; }
  if (t.dataset.planDatei && t.files && t.files.length) { planHochladen(t.dataset.planDatei, [...t.files]); t.value = ''; }
  if (t.dataset.fotozahlQuelle !== undefined) { const z = $('[data-fotozahl]', t.form || root); if (z) z.textContent = t.files.length ? (t.files.length === 1 ? t.files[0].name : t.files.length + ' Fotos') : 'keine'; }
  if (t.dataset.auftrSort !== undefined) { const [k, r] = t.value.split('|'); AUFTR_SORT = {k, r:+r}; ls.set('beta-auftr-sort', JSON.stringify(AUFTR_SORT)); render(false); return; }
  if (t.dataset.prot && t.dataset.prot !== 'q') { PROT.filter[t.dataset.prot] = t.value; vProtokoll(); return; }
  if (t.dataset.recht && recht('verwaltung') < 2) return;
  if (t.dataset.recht) {
    const [k, m] = t.dataset.recht.split('|'), s = +t.value;
    RECHTE.gruppen[k].r = RECHTE.gruppen[k].r || {}; RECHTE.gruppen[k].r[m] = s; t.className = 's' + s; rechteSpeichern();
  }
  ERW.aenderungen.forEach(fn => fn(ev));
}
async function absenden(ev){
  const f = ev.target; if (!f.dataset || !f.dataset.form) return;
  ev.preventDefault();
  if (!darf(f)) { toast('Nur Ansehen – dafür fehlt deiner Gruppe die Berechtigung.'); return; }
  if (f.dataset.form === 'benutzer') return benutzerSpeichern(f);
  if (ERW.formulare[f.dataset.form]) return ERW.formulare[f.dataset.form](f, ev);
  const d = Object.fromEntries([...new FormData(f).entries()].filter(([, v]) => typeof v === 'string'));
  const knopf = $('button[type=submit]', f); if (knopf) knopf.disabled = true;
  try {
    if (f.dataset.form === 'auftrag-neu') {
      const nr = String(d.nr || '').trim().replace(/[^0-9A-Za-z_-]/g, '-').replace(/^-+|-+$/g, '');
      if (!nr) { toast('Bitte eine gültige Auftragsnummer eingeben.'); return; }
      if (!(d.pl || '').trim()) { toast('Bitte eine Projektleitung wählen.'); return; }
      const da = auftraege().find(a => a.nr === nr);
      if (!da || !da.m) W.speichereUeb(nr, {titel:(d.titel || '').trim() || (da && da.titel) || '', kunde:(d.kunde || '').trim() || (da && da.kunde) || '', pl:(d.pl || '').trim(), mt:d.mt || '', archiv:false}, !!(da && da.archiv));
      else if (da.archiv) W.speichereUeb(nr, {archiv:false}, true);
      modalZu(); location.hash = '#/auftrag/' + encodeURIComponent(nr);
    }
    if (f.dataset.form === 'zu') {
      if (!d.ziel) { toast('Bitte ein Ziel wählen.'); return; }
      modalZu(); await zuAusfuehren(f.dataset.typ, f.dataset.key, f.dataset.plan, d.ziel); return;
    }
    if (f.dataset.form === 'pos') {
      const a = auftrag(f.dataset.nr), alt = (a.pos || []).find(x => x.id === f.dataset.id);
      const posnr = String(d.posnr || '').trim().replace(/\s+/g, '').replace(/[^0-9A-Za-z_.]/g, '').replace(/\./g, '_');
      if (!posnr) { toast('Bitte eine Nummer eingeben (Ziffern/Buchstaben).'); return; }
      if ((a.pos || []).some(x => x.id !== f.dataset.id && String(x.nr) === posnr)) { toast(`Position ${posnr} gibt es schon.`); return; }
      const leer = !alt || (!hatInhalt(alt.daten) && !((PLAENE[alt.key] || {}).liste || []).length);
      let schluessel = alt && !leer ? alt.key : `${a.nr}-${posnr}`;
      // Schlüssel, die schon eine andere Position hält oder auf die eine Zuordnung zeigt, nicht doppelt vergeben
      const besetzt = new Set([...(a.pos || []).filter(x => x.id !== f.dataset.id).flatMap(x => [x.key, ...Object.values(x.keys || {})]), ...Object.values(a.keys || {}).filter(k => k !== a.nr)]);
      for (let i = 2; besetzt.has(schluessel) && !(alt && !leer); i++) schluessel = `${a.nr}-${posnr}-${i}`;

      const id = alt && !alt.verwaist ? alt.id : neueId();
      posSpeichern(a, {id, nr:posnr, titel:(d.titel || '').trim(), schluessel, ...(alt ? {phase:alt.phase ?? null, ph:alt.ph ?? null} : phSetzen(0)), erstellt:(alt && alt.erstellt) || jetztIso()});
      modalZu(); toast(alt ? 'Position gespeichert.' : `Position ${posnr} angelegt.`);
      location.hash = `#/auftrag/${encodeURIComponent(a.nr)}/${encodeURIComponent(id)}`;
      if (alt) render(false);
      return;
    }
    if (f.dataset.form === 'ablauf') { W.ablaufSetzen(d.ablauf || ''); toast(d.ablauf ? 'Ablaufdatum gespeichert.' : 'Ablaufdatum entfernt.'); render(false); return; }
    if (f.dataset.form === 'angaben') {
      if (!(d.pl || '').trim()) { toast('Bitte eine Projektleitung wählen.'); return; }
      W.speichereUeb(f.dataset.nr, {titel:(d.titel || '').trim(), kunde:(d.kunde || '').trim(), pl:(d.pl || '').trim(), mt:d.mt || ''}); toast('Angaben gespeichert.');
      document.activeElement && document.activeElement.blur && document.activeElement.blur(); render(false);
    }
    if (f.dataset.form === 'ticket') {
      const dateien = [...((f.fotos && f.fotos.files) || [])];
      modalZu(); await ticketAnlegen(d, dateien);
      if (aktuell().name === 'tickets') render(false);
    }
    if (f.dataset.form === 'kommentar') {
      const t = TICKETS.tickets[f.dataset.id]; if (!t) return;
      ls.set('beta-name', d.wer.trim());
      t.komm = t.komm || []; t.komm.push({id:neueId(), wer:d.wer.trim(), zeit:jetztIso(), text:d.text.trim()}); t.zeit = jetztIso();
      f.reset(); await ticketsSpeichern(`Ticket #${t.nr}: Kommentar`); toast('Kommentar gesendet.');
    }
    if (f.dataset.form === 'ticket-status') {
      const t = TICKETS.tickets[f.dataset.id]; if (!t) return;
      const vorher = t.status, wer = ls.get('beta-name') || 'Beta';
      Object.assign(t, {status:d.status, prio:d.prio, zust:(d.zust || '').trim(), zeit:jetztIso()});
      if (vorher !== d.status) t.komm = (t.komm || []).concat([{id:neueId(), wer, zeit:jetztIso(), text:`Status: ${TSTATUS[vorher][0]} → ${TSTATUS[d.status][0]}`}]);
      await ticketsSpeichern(`Ticket #${t.nr}: ${TSTATUS[d.status][0]}`); toast('Ticket gespeichert.');
    }
    if (f.dataset.form === 'gruppe') {
      const k = 'g' + Date.now().toString(36);
      RECHTE.gruppen[k] = {name:d.name.trim(), r:Object.fromEntries(MODULE.map(m => [m.k, 0]))};
      modalZu(); rechteSpeichern(); vGruppen(); toast(`Gruppe «${d.name.trim()}» angelegt – jetzt Rechte setzen.`);
    }
  } finally { if (knopf) knopf.disabled = false; }
}

// ---------- Schnittstelle zu index.html ----------
const modulLaden = s => new Promise(ok => { const el = document.createElement('script'); el.src = s; el.onload = ok; el.onerror = ok; document.head.appendChild(el); });
window.BETA = {
  async start(w){
    W = w; fernGeladen = false;
    if (!root) aufbauen();
    await benutzerVeroeffentlichtLaden();
    firmaAnwenden();
    if (!BETA.modulGeladen) { BETA.modulGeladen = true; await Promise.all(MODULDATEIEN.map(modulLaden)); }
    addEventListener('hashchange', route);
    letzteRoute = null; route(); rechteBeobachten();
    if (repoBereit()) fernLaden();
  },
  // für Erweiterungsmodule
  erweitern(e){ for (const k of Object.keys(e)) { if (Array.isArray(ERW[k])) ERW[k].push(...[].concat(e[k])); else Object.assign(ERW[k], e[k]); } },
  h: {$, $$, esc, ls, mz, zuKnopf:(t, k) => zuKnopf(t, k), toast, modal, modalZu, modalOffen, plFeld:w => plFeld(w), nachFenster:() => { nachModal = true; }, kurz, jetztIso, neueId, PFEIL, W:() => W, repoBereit, render:() => render(false), aktuell, auftrag, auftraege, seitenkopf,
    kontrolleSchreiben, dateiSchreiben, fotoUrl, bildVerkleinern, keinRepoHinweis, personenListe, firma:() => FIRMA, logoVon, BETA_SEITE, DEMO, ticketFormular,
    recht, ich:ICH, personen, plName, istAdmin, posTitel, phase, pl, PHASEN, montage, sichtbar:l => sichtbar(l), tickets:() => ticketsSehen() ? alleTickets() : [], aktion:k => AKTION[k] || ERW.aktionen[k], planungReiter:n => planungReiter(n),
    seitenliste:() => navListe().map(([r, t]) => [r, typeof t === 'function' ? t() : t]).concat(recht('verwaltung') >= 1 ? V_REITER.map(([k, t]) => ['verwaltung/' + k, t]) : []),
    betaSync:() => betaSync(), ausloesen:(b, p, t) => ausloesen(b, p, t), daten:k => ERW.daten[k]},
  stop(){
    uploadParken();
    removeEventListener('hashchange', route);
    if (rechteBeob) { rechteBeob.disconnect(); rechteBeob = null; }
    if (root) root.remove(); root = null;
    document.documentElement.classList.remove('beta'); delete document.documentElement.dataset.bthema;
    ['--b-akzent','--b-akzent-text','--b-knopf','--b-linie2'].forEach(p => document.documentElement.style.removeProperty(p));
    if (location.hash.startsWith('#/')) history.replaceState(null, '', location.pathname + location.search);
  },
  zeichne,
  async nachUpload(){ if (!repoBereit() || DEMO) return; if (BETA_SEITE) { await betaSync(); toast('Erzeugt – die Beta-Seite übernimmt den neuen Stand.'); } else betaSync().catch(() => {}); },
};
})();
