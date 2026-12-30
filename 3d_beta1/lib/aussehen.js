/* Aussehen eines Materials wählen: eigene Materialien, RAL, NCS, Holz mit Beize, Stein, Glas, freie Farbe, Glanzgrad.
   Gemeinsam für die 3D-Ansicht (modell/) und Einstellungen → Materialien (js/materialien.js). Tabellen gleich halten mit viewer/template.html
   und js/kundenmodell.js. Ergebnis ist ein Eintrag für modell/materialien.json: {art, farbe, ral|ncs|holz+beize|stein|glas, glanz, materialId, name}. */
(function(){
'use strict';
// Zentrale Materialbibliothek: gibt es nur am eigenen Server (tools/app_schreiben.py setzt den Schalter). Die Verwaltung pflegt sie und gibt sie frei (server/material.mjs), Angaben und Bilder kommen aus api/dekore
const DEKORE = false;
const BILD = /^(?:(?:egger|swisskrono)\/[a-z]{3}-[a-z0-9]+\.webp|zentral\/[a-z0-9]{6,40}\.jpg)$/, MERK = 'w-bibliothek';
let dekorListe = [], dekorOrt = '', dekorLauf = null, sammlungen = [], nummern = new Map(), codes = new Map();
/** pfad = Ordner lib/ von der Seite aus. Liefert die Liste, ohne Server oder ohne Netz eine leere. */
function dekore(pfad){
  if (!DEKORE) return Promise.resolve([]); dekorOrt = new URL(pfad + '../api/dekore/', location.href).href;
  if (!DEKORE) return Promise.resolve([]); dekorOrt = new URL(pfad + '../api/dekore/', location.href).href; if (dekorLauf) return dekorLauf;
  const ab = new AbortController(), uhr = setTimeout(() => ab.abort(), 6000);
  return dekorLauf = fetch(dekorOrt + 'bibliothek.json', {credentials: 'same-origin', signal: ab.signal}).then(r => { if (!r.ok) throw Object.assign(new Error('Bibliothek ' + r.status), {status: r.status}); return r.json(); }).then(l => { setze(l); try { localStorage.setItem(MERK, JSON.stringify(l)); } catch(e) { /* dann nur mit Netz */ } return dekorListe; })
    .catch(e => { dekorLauf = null; let l = null; if (!e.status || e.status >= 500) try { l = JSON.parse(localStorage.getItem(MERK) || 'null'); } catch(x) { /* nichts gemerkt */ } if (l) setze(l); return dekorListe; }).finally(() => clearTimeout(uhr));   // ohne Netz gilt der letzte Stand
}
const glatt = t => String(t == null ? '' : t).toLowerCase().replace(/[^a-z0-9äöü]+/g, ' ').trim();
/** l = {sammlungen: [{id, name, namen im CAD}], materialien}. ort nur, wo dekore() nicht läuft (Verwaltung) */
function setze(l, ort){
  if (ort) dekorOrt = new URL(ort, location.href).href; sammlungen = l.sammlungen; nummern = new Map(); codes = new Map();
  dekorListe = l.materialien.map(m => Object.assign({}, m, {hersteller: (sammlungen.find(s => s.id === m.sammlung) || {name: m.hersteller || ''}).name})).map(m => Object.assign(m, {such: [m.name, m.dekor, m.struktur, m.hersteller, m.art === 'uni' ? 'Farbe Uni' : m.art, m.holz && HOLZ[m.holz] ? HOLZ[m.holz][0] : '', m.stein && STEIN[m.stein] ? STEIN[m.stein][0] : ''].join(' ').toLowerCase()}));
  for (const m of dekorListe) { for (const c of m.codes || []) codes.set(glatt(c), m); const n = glatt(m.dekor).replace(/ /g, ''), k = m.sammlung + ' ' + n; if (n) nummern.set(k, (nummern.get(k) || []).concat(m)); }
}
/** Dekor zu einem Materialnamen aus dem CAD: ein eingetragener Name, oder Hersteller und Dekornummer («Kronospan U570VL 19», «spa_bs_egg_u999st7_30»).
    Ohne Hersteller im Namen wird nichts geraten, dieselbe Nummer gibt es bei mehreren. */
function erkenne(code, name){
  if (!dekorListe.length) return null; let m = codes.get(glatt(code)) || codes.get(glatt(name));
  if (!m) {
    const w = (glatt(code) + ' | ' + glatt(name)).split(' '), satz = ' ' + w.join(' ') + ' ', l = w.concat(w.map((x, i) => /^[a-z]$/.test(x) && /^\d{3,5}/.test(w[i + 1] || '') ? x + w[i + 1] : '')), da = new Set();
    for (const s of sammlungen) if (s.namen.some(n => satz.includes(' ' + n + ' '))) for (const x of l) { const t = /^([a-z]{0,2}\d{3,5})([a-z]{1,4}\d{0,2})?$/.exec(x); let k = t && nummern.get(s.id + ' ' + t[1]); if (!k) continue; if (k.length > 1) k = k.filter(y => glatt(y.struktur).replace(/ /g, '') === (t[2] || '').replace(/^st(?=\d)/, '')); if (k.length === 1) da.add(k[0]); }
    if (da.size === 1) m = [...da][0];
  }
  return m ? ausBibliothek(m.id, m) : null;
}
/** Ergänzt die Materialliste l für ein Modell: Wo niemand etwas gewählt hat, gilt das erkannte Dekor. D = Modelldaten mit mats und parts */
function erkannte(l, D){
  const zu = (code, name) => { const e = l[code] || l[name]; if (e && e.art && e.art !== 'auto') return; const d = erkenne(code, name); if (d) l[code || name] = e && e.glanz ? Object.assign(d, {glanz: e.glanz}) : d; };
  if (dekorListe.length) { for (const m of D.mats || []) zu(m.code || '', m.name0 || m.label || ''); for (const p of D.parts || []) if (p[12] && p[12].mat) zu('', p[12].mat); } return l;
}
const dekorBild = (t, klein) => DEKORE && dekorOrt && BILD.test(t || '') ? dekorOrt + (klein ? 'klein/' : 'bild/') + t : '';
const dekorVon = t => t ? dekorListe.find(m => m.id === t) || dekorListe.find(m => m.textur === t) : undefined, dekorNr = m => [m.hersteller, m.dekor, m.struktur].filter(Boolean).join(' ');
/** Suchfeld mit Trefferliste. wahl(m) = angetippt, ohne wahl nur zum Ansehen; gewaehlt() = Bildname des gewählten Dekors */
function dekorSuche(el, {pfad, wahl, gewaehlt = () => ''}){
  stil(); el.innerHTML = '<input type="search" autocomplete="off" placeholder="Name, Nummer oder Holzart" aria-label="Dekor suchen"><p class="au-info" role="status"></p><ul class="au-liste"></ul>';
  const feld = el.querySelector('input'), info = el.querySelector('p'), ul = el.querySelector('ul'), MAX = 40;
  const zeig = () => { const w = feld.value.toLowerCase().split(/\s+/).filter(Boolean), l = dekorListe.filter(m => w.every(x => m.such.includes(x))), g = gewaehlt(), vorn = !w.length && g && dekorVon(g), z = (vorn ? [vorn, ...l.filter(m => m !== vorn)] : l).slice(0, MAX);
    info.textContent = !dekorListe.length ? 'Die Dekore können gerade nicht geladen werden.' : !l.length ? 'Nichts gefunden.' : l.length > MAX ? `${l.length} Dekore, die ersten ${MAX} sind zu sehen. Suche weiter eingrenzen.` : `${l.length} ${l.length === 1 ? 'Dekor' : 'Dekore'}`;
    ul.innerHTML = z.map(m => { const innen = `${muster(m)}<span><b>${esc(m.name)}</b><small>${esc(dekorNr(m))}</small></span>`; return `<li>${wahl ? `<button type="button" data-dekor="${esc(m.id)}" aria-pressed="${!!g && (m.id === g || m.textur === g)}">${innen}</button>` : `<div>${innen}</div>`}</li>`; }).join(''); };
  feld.addEventListener('input', ev => { ev.stopPropagation(); zeig(); ul.scrollTop = 0; }); feld.addEventListener('keydown', ev => { if (ev.key === 'Enter') ev.preventDefault(); });
  if (wahl) ul.addEventListener('click', ev => { const b = ev.target.closest('[data-dekor]'); if (!b) return; wahl(dekorVon(b.dataset.dekor)); ul.querySelectorAll('[data-dekor]').forEach(x => x.setAttribute('aria-pressed', String(x === b))); });
  info.textContent = 'Dekore werden geladen …'; return dekore(pfad).then(zeig);
}
const HOLZ = {eiche: ['Eiche', '#B48A5C'], esche: ['Esche', '#D9C4A0'], ahorn: ['Ahorn', '#EADBB9'], buche: ['Buche', '#D8A878'], nussbaum: ['Nussbaum', '#6E4C35'], kirschbaum: ['Kirschbaum', '#A5653F'], fichte: ['Fichte/Tanne', '#E2C792'],
  kiefer: ['Kiefer/Oregon', '#D49C62'], laerche: ['Lärche', '#C98F58'], arve: ['Arve', '#DDBE8D'], ulme: ['Ulme', '#A57B55'], teak: ['Teak', '#9C6B3F'], wenge: ['Wengé', '#3F2D22'], birke: ['Birke/Sperrholz', '#E6CFA5']};
const STEIN = {jura: ['Jura-Kalkstein', '#D6C7A9'], kalkstein: ['Kalkstein hellbeige', '#E2D6BF'], travertin: ['Travertin', '#D4C1A0'], sandstein: ['Sandstein', '#C8AD86'], marmor_weiss: ['Marmor weiss', '#E8E7E3'], marmor_schwarz: ['Marmor schwarz', '#28282A'],
  granit_grau: ['Granit grau', '#8E9196'], granit_schwarz: ['Granit schwarz', '#2B2B2D'], granit_beige: ['Granit beige', '#B9AE9C'], quarzit: ['Quarzit hell', '#D5D2CB'], schiefer: ['Schiefer', '#3F4246'], quarz_weiss: ['Quarzkomposit weiss', '#EEEDE8'],
  quarz_beige: ['Quarzkomposit beige', '#DCCFB6'], quarz_grau: ['Quarzkomposit grau', '#A5A39E'], quarz_schwarz: ['Quarzkomposit schwarz', '#2E2E30'], mineral: ['Mineralwerkstoff weiss', '#F1F0EC'], keramik_beton: ['Keramik Betonoptik', '#9D9992'],
  keramik_marmor: ['Keramik Marmoroptik', '#E6E4DF'], terrazzo: ['Terrazzo hell', '#DAD5CB'], beton: ['Beton grau', '#8F8C86']};
const GLAS = {klar: ['Klarglas', '#DCEBE8'], weiss: ['Weissglas', '#EEF4F4'], satiniert: ['Satiniertes Glas', '#E6ECEC'], grau: ['Grauglas', '#6F7477'], bronze: ['Bronzeglas', '#8A6E55'], rauch: ['Rauchglas', '#55504B'], spiegel: ['Spiegel', '#C9D0D3']};
const BEIZEN = {grau: ['grau gebeizt', '#8A8A86'], schwarz: ['schwarz gebeizt', '#1E1E1E'], weiss: ['weiss gebeizt', '#F4F2EC'], dunkel: ['dunkel gebeizt', '#4A3426']};
const GLANZ = {naturmatt: 'Naturmatt', stumpfmatt: 'Stumpfmatt', matt: 'Matt', seidenmatt: 'Seidenmatt', seidenglanz: 'Seidenglanz', glanz: 'Glanz', hochglanz: 'Hochglanz'};
const esc = s => String(s == null ? '' : s).replace(/[&<>"']/g, c => ({'&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;'})[c]);
const FARBE = /^#[0-9a-f]{6}$/i, farbe = f => FARBE.test(f || '') ? f : '#cccccc';
const mix = (a, b, t) => { const h = x => [1, 3, 5].map(i => parseInt(x.slice(i, i + 2), 16)), A = h(a), B = h(b); return '#' + A.map((v, i) => Math.round(v + (B[i] - v) * t).toString(16).padStart(2, '0')).join('').toUpperCase(); };
const ncsForm = t => t.toUpperCase().replace(/^NCS\s*/, '');

/** Was der Eintrag zeigt, in Worten */
function text(e){
  if (!e || !e.art || e.art === 'auto') return '';
  if (e.materialId && e.name) return e.name;
  const b = e.beize ? ' ' + (BEIZEN[e.beize.art] ? BEIZEN[e.beize.art][0] : e.beize.art === 'ral' ? 'gebeizt RAL ' + e.beize.wert : e.beize.art === 'ncs' ? 'gebeizt NCS ' + e.beize.wert : 'gebeizt') : '';
  return e.art === 'glas' ? (GLAS[e.glas] || GLAS.klar)[0] : e.ral ? 'RAL ' + e.ral : e.ncs ? 'NCS ' + e.ncs : e.art === 'holz' ? (HOLZ[e.holz] || ['Holz'])[0] + b : e.art === 'stein' ? (STEIN[e.stein] || ['Stein'])[0] : 'Eigene Farbe';
}
const musterStil = e => { const b = dekorBild(e && e.textur, true); return {holz: !!e && e.art === 'holz' && !b, bild: b ? `url("${b}")` : ''}; };
const muster = e => { const s = musterStil(e); return `<span class="au-muster${s.holz ? ' holz' : ''}" style="background-color:${esc(farbe(e && e.farbe))}${s.bild ? ';background-image:' + esc(s.bild) : ''}"></span>`; };

/** Zwei Stände der Liste zusammenführen: je Eintrag gewinnt die neuere Zeit, es geht nie einer verloren */
function mischen(a, b){
  const m = {v: 2, bibliothek: {}, mat: {}, auftrag: {}}, neuer = (z, k, x) => { if (!z[k] || String(x.zeit || '') > String(z[k].zeit || '')) z[k] = x; };
  for (const q of [a, b]) if (q) { for (const f of ['mat', 'bibliothek']) for (const [k, x] of Object.entries(q[f] || {})) neuer(m[f], k, x);
    for (const [n, l] of Object.entries(q.auftrag || {})) for (const [k, x] of Object.entries(l || {})) neuer(m.auftrag[n] = m.auftrag[n] || {}, k, x); }
  return m;
}
/** Materialien der Schreinerei nach Name, ohne entfernte */
const bibliothek = l => Object.entries((l && l.bibliothek) || {}).filter(([, m]) => m && !m.weg && m.name).sort((x, y) => String(x[1].name).localeCompare(String(y[1].name), 'de', {numeric: true}));
/** Eintrag für einen Auftrag aus einem eigenen Material. Farbe und Name reisen mit, damit der Auftrag auch später gleich aussieht. */
function ausBibliothek(id, m){ const {zeit, weg, dekor, such, struktur, breite, sammlung, codes: _c, id: _, ...x} = m; return Object.assign(x, {materialId: id, name: [m.name, dekor && !String(m.name).includes(dekor) ? dekor : ''].filter(Boolean).join(' ')}); }

let lib = null;
const laden = pfad => lib = lib || Promise.all(['farben.js', 'farbwahl.js'].map(n => new Promise(ok => { const s = document.createElement('script'); s.src = pfad + n; s.onload = s.onerror = ok; document.head.appendChild(s); })));
const CSS = `.au-z{display:flex;gap:8px;align-items:center;margin:8px 0;flex-wrap:wrap}.au [hidden]{display:none!important}.au select,.au input:not([type=color]){flex:1;min-width:0}.au input[type=color]{width:52px;height:44px;padding:2px;flex:none}
.au-muster{display:inline-block;width:44px;height:44px;flex:none;border:1px solid rgba(128,128,128,.55);border-radius:3px;vertical-align:middle}.au-muster.klein{width:28px;height:28px}
.au-muster.holz{background-image:repeating-linear-gradient(100deg,rgba(0,0,0,.18) 0 2px,transparent 2px 7px,rgba(255,255,255,.12) 7px 9px,transparent 9px 13px)}.au-info{min-height:1.4em;margin:6px 0;font-size:14px}.au-info.falsch{color:var(--warn,#b3261e)}.au-muster{background-size:cover}
.au-dekore input[type=search]{width:100%;box-sizing:border-box}.au-liste{list-style:none;margin:0;padding:0;max-height:min(300px,38vh);overflow:auto;border:1px solid rgba(128,128,128,.4);border-radius:4px}.au-liste li+li{border-top:1px solid rgba(128,128,128,.25)}.au-liste li>*{display:flex;gap:12px;align-items:center;width:100%;box-sizing:border-box;min-height:56px;padding:6px 10px;border:0;background:none;color:inherit;font:inherit;text-align:left}
.au-liste button{cursor:pointer}.au-liste button[aria-pressed=true]{background:rgba(15,90,102,.16);box-shadow:inset 4px 0 0 var(--f,#0f5a66)}.au-liste li>*>span:last-child{flex:1;min-width:0}.au-liste b{display:block;font-weight:550;overflow-wrap:anywhere}.au-liste small{display:block;font-size:14px;opacity:.8}`;
function stil(){ if (document.getElementById('au-stil')) return; const s = document.createElement('style'); s.id = 'au-stil'; s.textContent = CSS; document.head.appendChild(s); }

/** Formular in el aufbauen. o = {wert, auto: Text für «nichts gewählt» (fehlt = Wahl nötig), autoFarbe, liste: Materialliste mit Bibliothek, pfad: Ordner lib/, knopf: Klasse der Knöpfe}
    Rückgabe: {lies(): Eintrag oder null, wenn etwas fehlt} */
function formular(el, o){
  stil(); const w = o.wert || {}, bib = bibliothek(o.liste), eigen = Object.fromEntries(bib), kl = o.knopf || 'chip';
  let dekor = eigen[w.materialId] ? '' : /^(egger|swisskrono|zentral)-/.test(w.materialId || '') ? w.materialId : w.textur || '';
  const art0 = dekor ? 'dekor' : w.materialId ? 'eigen:' + w.materialId : w.art === 'holz' ? 'holz:' + w.holz : w.art === 'stein' ? 'stein:' + w.stein : w.art === 'glas' ? 'glas:' + w.glas : w.ral ? 'ral' : w.ncs ? 'ncs' : w.art === 'uni' ? 'frei' : o.auto ? 'auto' : 'ral';
  const gruppe = (t, v, l) => `<optgroup label="${t}">${Object.entries(l).map(([k, x]) => `<option value="${v}:${k}">${esc(x[0])}</option>`).join('')}</optgroup>`;
  const altesEigen = w.materialId && !dekor && !eigen[w.materialId] ? {[w.materialId]: [w.name || 'Bisheriges Material']} : {};
  const eigene = Object.assign(altesEigen, Object.fromEntries(bib.map(([k, m]) => [k, [[m.name, m.dekor, m.hersteller].filter(Boolean).join(', ')]])));
  el.innerHTML = `<div class="au"><div class="au-z"><span data-au="muster" class="au-muster"></span><select data-au="art" aria-label="Aussehen">${o.auto ? `<option value="auto">${esc(o.auto)}</option>` : ''}${DEKORE || dekor ? '<optgroup label="Materialbibliothek"><option value="dekor">Dekor suchen</option></optgroup>' : ''}${Object.keys(eigene).length ? gruppe('Eigene Materialien', 'eigen', eigene) : ''}
      <optgroup label="Lack und Farbe"><option value="ral">RAL-Farbe</option><option value="ncs">NCS-Farbe</option><option value="frei">Farbe frei wählen</option></optgroup>${gruppe('Holz', 'holz', HOLZ)}${gruppe('Stein', 'stein', STEIN)}${gruppe('Glas', 'glas', GLAS)}</select></div>
    <div class="au-dekore" data-au="dekorzeile"></div>
    <div class="au-z" data-au="codezeile"><input data-au="code" type="text" autocomplete="off" value="${esc(w.materialId ? '' : w.ral || w.ncs || '')}" aria-label="RAL- oder NCS-Nummer"><button type="button" class="${kl}" data-au="faecher">Fächer</button></div>
    <div class="au-z" data-au="freizeile"><input data-au="frei" type="color" value="${farbe(w.art === 'uni' ? w.farbe : '').toLowerCase()}" aria-label="Farbe"></div>
    <div class="au-z" data-au="beizzeile"><select data-au="beize" aria-label="Beize"><option value="">natur, ohne Beize</option>${Object.entries(BEIZEN).map(([k, b]) => `<option value="${k}">${b[0]}</option>`).join('')}<option value="ral">gebeizt nach RAL</option><option value="ncs">gebeizt nach NCS</option><option value="frei">gebeizt, Farbe frei</option></select></div>
    <div class="au-z" data-au="bcodezeile"><input data-au="bcode" type="text" autocomplete="off" value="${esc((w.beize || {}).wert || '')}" aria-label="Beize nach RAL oder NCS"><button type="button" class="${kl}" data-au="bfaecher">Fächer</button></div>
    <div class="au-z" data-au="bfreizeile"><input data-au="bfrei" type="color" value="${farbe((w.beize || {}).farbe || '#6b5a48').toLowerCase()}" aria-label="Beizfarbe"></div>
    <div class="au-z" data-au="glanzzeile"><select data-au="glanz" aria-label="Glanzgrad"><option value="">Glanzgrad nicht angegeben</option>${Object.entries(GLANZ).map(([k, t]) => `<option value="${k}">${t}</option>`).join('')}</select></div>
    <p class="au-info" data-au="info" role="status"></p></div>`;
  const q = n => el.querySelector(`[data-au=${n}]`), zeig = (n, an) => { q(n).hidden = !an; }; q('art').value = art0; if (q('art').selectedIndex < 0) q('art').value = o.auto ? 'auto' : 'ral'; q('beize').value = (w.beize || {}).art || ''; q('glanz').value = w.glanz || '';
  let ergebnis = null, gesucht = false, geladen = false;
  const code = (art, t, was) => { const F = window.FARBEN; if (!t) return {fehlt: `${was}${art === 'ral' ? 'RAL-Nummer' : 'NCS-Nummer'} eingeben`}; if (!F) return {fehlt: 'Die Farbtabelle wird geladen …'};
    if (art === 'ral') { const r = F.ral(t); return r ? {wert: r.code, farbe: r.hex, info: `RAL ${r.code} ${r.name}`} : {fehlt: 'Diese RAL-Nummer gibt es nicht', falsch: true}; }
    const h = F.ncs(t); return h ? {wert: ncsForm(t), farbe: h, info: 'NCS ' + ncsForm(t)} : {fehlt: 'NCS bitte in der Form S 0502-Y', falsch: true}; };
  function rechne(){
    const [a, k] = q('art').value.split(/:(.*)/s), b = q('beize').value, holz = a === 'holz'; let e = null, info = '', falsch = false; const nimm = c => { info = c.info || c.fehlt; falsch = !!c.falsch; return c.fehlt ? null : c; };
    const suchen = a === 'dekor' || a === 'auto' && !!o.vorschlag && DEKORE && (!geladen || dekorListe.length > 0); zeig('dekorzeile', suchen); if (suchen && !gesucht) { gesucht = true; dekorSuche(q('dekorzeile'), {pfad: o.pfad, gewaehlt: () => dekor, wahl: m => { dekor = m.id; q('art').value = 'dekor'; q('glanz').value = m.glanz || ''; rechne(); }}).then(rechne); }
    zeig('codezeile', a === 'ral' || a === 'ncs'); zeig('freizeile', a === 'frei'); zeig('beizzeile', holz); zeig('bcodezeile', holz && (b === 'ral' || b === 'ncs')); zeig('bfreizeile', holz && b === 'frei'); zeig('glanzzeile', a !== 'glas' && a !== 'eigen' && !(a === 'auto' && o.autoOhneGlanz));
    q('code').placeholder = a === 'ncs' ? 'z. B. S 0502-Y' : 'z. B. 9010'; q('bcode').placeholder = b === 'ncs' ? 'z. B. S 5005-Y20R' : 'z. B. 7016';
    if (a === 'auto') e = {art: 'auto'};
    else if (a === 'dekor') { const m = dekorVon(dekor); if (m) { e = ausBibliothek(m.id, m); delete e.glanz; info = m.name + ', ' + dekorNr(m); } else if (dekor) { e = Object.assign({}, w); delete e.zeit; delete e.imAuftrag; info = w.name || ''; } else info = geladen && !dekorListe.length ? 'Die Bibliothek ist gerade nicht erreichbar.' : 'Dekor in der Liste antippen'; }
    else if (a === 'eigen') { e = eigen[k] ? ausBibliothek(k, eigen[k]) : Object.assign({}, w); delete e.zeit; delete e.imAuftrag; info = eigen[k] ? [text(Object.assign({}, e, {materialId: ''})), GLANZ[e.glanz]].filter(Boolean).join(', ') : 'Dieses Material ist nicht mehr in der Liste.'; }
    else if (a === 'ral' || a === 'ncs') { const c = nimm(code(a, q('code').value.trim(), '')); if (c) e = {art: 'uni', [a]: c.wert, farbe: c.farbe}; }
    else if (a === 'frei') e = {art: 'uni', farbe: q('frei').value.toUpperCase()};
    else if (a === 'stein') e = {art: 'stein', stein: k, farbe: STEIN[k][1]}; else if (a === 'glas') e = {art: 'glas', glas: k, farbe: GLAS[k][1]};
    else if (holz) { e = {art: 'holz', holz: k, farbe: HOLZ[k][1]}; let z = null; if (BEIZEN[b]) z = {art: b, farbe: BEIZEN[b][1]}; else if (b === 'frei') z = {art: b, farbe: q('bfrei').value.toUpperCase()}; else if (b) { const c = nimm(code(b, q('bcode').value.trim(), 'Beize: ')); if (c) z = {art: b, wert: c.wert, farbe: c.farbe}; else e = null; } if (z) Object.assign(e, {beize: z, farbe: mix(HOLZ[k][1], z.farbe, .7)}); }
    if (e && !q('glanzzeile').hidden && q('glanz').value) e.glanz = q('glanz').value;
    ergebnis = e; const m = q('muster'); m.style.backgroundColor = e && e.farbe ? farbe(e.farbe) : a === 'auto' && o.autoFarbe ? farbe(o.autoFarbe) : 'transparent'; const s = musterStil(a === 'auto' && o.autoEintrag || e); m.classList.toggle('holz', s.holz); m.style.backgroundImage = s.bild; q('info').textContent = info; q('info').classList.toggle('falsch', falsch);
  }
  el.addEventListener('input', rechne); el.addEventListener('change', rechne);
  el.addEventListener('click', ev => { const b = ev.target.closest('[data-au=faecher],[data-au=bfaecher]'); if (!b) return; ev.preventDefault(); const bz = b.dataset.au === 'bfaecher', feld = q(bz ? 'bcode' : 'code'), art = q(bz ? 'beize' : 'art').value;
    laden(o.pfad).then(() => { if (!window.FARBWAHL) { q('info').textContent = 'Der Farbfächer konnte nicht geladen werden.'; return; } window.FARBWAHL.oeffnen({art, wert: feld.value, gruppe: bz ? '8' : '9', titel: (bz ? 'Beize, ' : '') + (art === 'ncs' ? 'NCS-Farbkreis' : 'RAL-Farbfächer'), wahl: x => { feld.value = x; rechne(); }});
      const d = el.closest('dialog'); if (d) document.querySelectorAll('body > .ff-hinter, body > .ff-pop').forEach(x => d.appendChild(x)); }); });   // ein offenes <dialog> liegt über allem, der Fächer muss hinein
  laden(o.pfad).then(rechne); rechne();
  if (DEKORE) dekore(o.pfad).then(l => { geladen = true; const x = q('art').querySelector('[value=dekor]'); if (x && l.length) x.textContent = 'Dekor suchen (' + sammlungen.filter(s => l.some(m => m.sammlung === s.id)).map(s => s.name).join(', ') + ')'; else if (x && !dekor && navigator.onLine && q('art').value !== 'dekor') x.parentNode.remove(); rechne(); });   // nichts freigegeben: keine leere Auswahl
  return {lies(){ rechne(); if (!ergebnis) { const i = q('info'); i.classList.add('falsch'); if (!i.textContent) i.textContent = 'Bitte das Aussehen wählen.'; } return ergebnis; }};
}
window.AUSSEHEN = {HOLZ, STEIN, GLAS, GLANZ, text, muster, mischen, bibliothek, ausBibliothek, formular, stil, DEKORE, dekore, dekorBild, dekorVon, dekorSuche, setze, erkenne, erkannte, sammlungen: () => sammlungen.map(s => ({name: s.name, n: dekorListe.filter(m => m.sammlung === s.id).length}))};
})();
