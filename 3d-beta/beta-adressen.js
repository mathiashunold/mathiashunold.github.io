/* Adressen – Modul der Beta-Oberfläche (Wunsch Mathias 13.12.2026; Entscheide: alle Arten (Kunde, Architekt/Planer, Lieferant, Unternehmer, Andere)
   mit Ansprechpersonen, einmaliger CSV-Import aus dem ERP, danach in der Beta pflegen; im Auftrag zuordnen (Rolle), in der Kalkulation als Kunde vorschlagen).
   Speichern: localStorage beta-adressen, Branch kontrolle adressen/adressen.json {v, adressen:{id:{id, art, firma, vorname, name, strasse, plz, ort, land,
   tel, mobil, email, web, notiz, nrErp, kontakte:[{id,name,funktion,tel,email}], erstellt, zeit, weg}}, zuordnung:{"<nr>|<adr>":{nr, adr, rolle, zeit, weg}}};
   Zusammenführen je Eintrag nach «zeit». Personendaten → nur im privaten Repo (Branch kontrolle), nie auf Pages. */
(function(){
'use strict';
const B = window.BETA, H = B.h, {$, $$, esc, ls, mz, toast, modal, modalZu, kurz, jetztIso, neueId} = H;
const W = () => H.W();
const PFAD = 'adressen/adressen.json';
const ARTEN = {kunde:'Kunde', architekt:'Architekt / Planer', lieferant:'Lieferant', unternehmer:'Unternehmer', andere:'Andere'};
const ROLLEN = ['Kunde', 'Architekt', 'Bauleitung', 'Planer', 'Unternehmer', 'Lieferant', 'Andere'];
const FELDER = [['firma', 'Firma'], ['vorname', 'Vorname'], ['name', 'Name'], ['strasse', 'Strasse'], ['plz', 'PLZ'], ['ort', 'Ort'], ['land', 'Land'],
  ['tel', 'Telefon'], ['mobil', 'Mobile'], ['email', 'E-Mail'], ['web', 'Web'], ['nrErp', 'Nr. im ERP'], ['art', 'Art'], ['notiz', 'Notiz']];
let A = ls.json('beta-adressen', {v:1, adressen:{}, zuordnung:{}});
const F = {q:'', art:'', imp:null};

const alle = () => Object.values(A.adressen || {}).filter(a => a && !a.weg);
const titel = a => a.firma || [a.vorname, a.name].filter(Boolean).join(' ') || '(ohne Namen)';
const person = a => a.firma ? [a.vorname, a.name].filter(Boolean).join(' ') : '';
const ortZeile = a => [a.strasse, [a.plz, a.ort].filter(Boolean).join(' ')].filter(Boolean).join(', ');
const darf = () => H.recht('adressen') >= 2;
const suchText = a => [titel(a), person(a), a.strasse, a.plz, a.ort, a.tel, a.mobil, a.email, a.nrErp, ...(a.kontakte || []).map(k => k.name)].join(' ').toLowerCase();
const telLink = t => t ? `<a href="tel:${esc(String(t).replace(/[^\d+]/g, ''))}">${esc(t)}</a>` : '';
const mailLink = m => m ? `<a href="mailto:${esc(m)}">${esc(m)}</a>` : '';
const mapsUrl = q => 'https://www.google.com/maps/search/?api=1&query=' + encodeURIComponent(q);
const mapsText = a => [a.firma || [a.vorname, a.name].filter(Boolean).join(' '), a.strasse, [a.plz, a.ort].filter(Boolean).join(' '), a.land && !/^(ch|schweiz)$/i.test(a.land) ? a.land : ''].filter(Boolean).join(', ');
const mapsLink = (q, text, attr) => `<a class="knopf klein leer ad-maps" href="${esc(mapsUrl(q))}" target="_blank" rel="noopener" ${attr || ''}>📍 ${esc(text)}</a>`;
const zuordnungen = nr => Object.values(A.zuordnung || {}).filter(z => z && !z.weg && (!nr || z.nr === nr));

// ---------- Speichern ----------
function mischen(a, b){
  const m = {v:1, adressen:{}, zuordnung:{}};
  for (const k of ['adressen', 'zuordnung']) for (const q of [a, b]) for (const [id, x] of Object.entries((q && q[k]) || {})) {
    const y = m[k][id]; if (!y || String(x.zeit || '') > String(y.zeit || '')) m[k][id] = JSON.parse(JSON.stringify(x));
  }
  return m;
}
async function speichern(nachricht){
  ls.set('beta-adressen', JSON.stringify(A));
  if (!H.repoBereit()) { toast('Nur auf diesem Gerät gespeichert – Gerät unter Verwaltung → Gerät freischalten.'); return; }
  try { A = mischen(await H.kontrolleSchreiben(PFAD, A, mischen, nachricht), A); ls.set('beta-adressen', JSON.stringify(A)); }
  catch(e){ toast('Speichern im Repo fehlgeschlagen: ' + e.message); }
}
async function laden(){ const f = await W().holeKontrolle(PFAD); if (f.d) { A = mischen(f.d, A); ls.set('beta-adressen', JSON.stringify(A)); } }

// ---------- PLZ ↔ Ort (lib/plz-ch.txt: «PLZ|Ort,Kanton;Ort,Kanton», Quelle GeoNames, siehe lib/README.txt) ----------
let PLZ = null, PLZ_LADEN = null;
function plzLaden(){
  if (PLZ || PLZ_LADEN) return PLZ_LADEN;
  PLZ_LADEN = fetch('lib/plz-ch.txt').then(r => r.ok ? r.text() : '').then(t => {
    const nachPlz = new Map(), nachOrt = new Map();
    for (const z of t.split('\n')) { const [plz, rest] = z.split('|'); if (!rest) continue;
      const orte = rest.split(';').map(x => { const i = x.lastIndexOf(','); return {ort:x.slice(0, i), kt:x.slice(i + 1)}; })
        .sort((a, b) => (a.ort.includes('(') ? 1 : 0) - (b.ort.includes('(') ? 1 : 0));
      nachPlz.set(plz, orte);
      for (const o of orte) { const k = o.ort.toLowerCase(); if (!nachOrt.has(k)) nachOrt.set(k, {ort:o.ort, plz:[]}); nachOrt.get(k).plz.push(plz); } }
    PLZ = {nachPlz, nachOrt, namen:[...nachOrt.values()].map(x => x.ort).sort((a, b) => a.localeCompare(b, 'de'))};
  }).catch(() => { PLZ_LADEN = null; });
  return PLZ_LADEN;
}
const istSchweiz = f => { const l = f.elements.land && f.elements.land.value.trim(); return !l || /^(ch|schweiz|suisse|svizzera|switzerland)$/i.test(l); };
function plzOrtEingabe(t){
  const f = t.form; if (!f || !PLZ || !istSchweiz(f)) return;
  const plz = f.elements.plz, ort = f.elements.ort, dlPlz = $('#ad-plz-dl'), dlOrt = $('#ad-ort-dl');
  const setze = (el, v) => { if (!el.value.trim() || el.dataset.auto === '1') { el.value = v; el.dataset.auto = '1'; } };
  if (t === plz) {
    plz.dataset.auto = ''; const p = plz.value.trim(), orte = /^\d{4}$/.test(p) ? PLZ.nachPlz.get(p) : null;
    if (dlOrt) dlOrt.innerHTML = (orte || []).map(o => `<option value="${esc(o.ort)}">`).join('');
    if (orte && orte.length) setze(ort, orte[0].ort);
    else if (/^\d{1,3}$/.test(p) && dlPlz) dlPlz.innerHTML = [...PLZ.nachPlz].filter(([z]) => z.startsWith(p)).slice(0, 30).map(([z, o]) => `<option value="${z}" label="${esc(o[0].ort)}">${esc(o[0].ort)}</option>`).join('');
  } else if (t === ort) {
    ort.dataset.auto = ''; const q = ort.value.trim().toLowerCase(), hit = PLZ.nachOrt.get(q);
    if (dlOrt && q.length >= 2 && !hit) dlOrt.innerHTML = PLZ.namen.filter(n => n.toLowerCase().startsWith(q)).slice(0, 30).map(n => `<option value="${esc(n)}">`).join('');
    if (hit) {
      if (dlPlz) dlPlz.innerHTML = hit.plz.map(z => `<option value="${z}" label="${esc(hit.ort)}">${esc(hit.ort)}</option>`).join('');
      if (hit.plz.length === 1) setze(plz, hit.plz[0]);
      else if (!plz.value.trim() || plz.dataset.auto === '1') { plz.value = ''; plz.dataset.auto = ''; plz.placeholder = hit.plz[0] + ' – ' + hit.plz[hit.plz.length - 1]; }
    }
  }
  const h = $('[data-ad-plzhinweis]', f);
  if (h) { const o = PLZ.nachPlz.get(plz.value.trim()); h.textContent = o && ort.value.trim() && !o.some(x => x.ort.toLowerCase() === ort.value.trim().toLowerCase()) ? `PLZ ${plz.value.trim()} gehört zu ${o.map(x => x.ort).join(', ')}` : ''; }
}
function mapsNachfuehren(f){
  const a = $('[data-ad-mapslink]', f); if (!a) return;
  const d = Object.fromEntries(['firma', 'vorname', 'name', 'strasse', 'plz', 'ort', 'land'].map(k => [k, f.elements[k] ? f.elements[k].value.trim() : '']));
  const q = mapsText(d); a.href = mapsUrl(q || ' '); a.classList.toggle('aus', !q);
  a.textContent = '📍 ' + (d.strasse ? 'Auf Google Maps zeigen' : 'Adresse in Google Maps suchen');
}

// ---------- Liste ----------
function seiteListe(){
  const q = F.q.toLowerCase(), l = alle().filter(a => !F.art || a.art === F.art).sort((x, y) => titel(x).localeCompare(titel(y), 'de'));
  const anz = art => alle().filter(a => a.art === art).length;
  $('#b-app').innerHTML = `<div class="bw">${H.seitenkopf('Kunden, Planer, Lieferanten', 'Adressen', darf() ? `<div class="zeile" style="flex-wrap:wrap"><button class="knopf leer" type="button" data-a="ad-import">CSV-Import</button><button class="knopf" type="button" data-a="ad-neu">+ Adresse</button></div>` : '')}
  ${H.keinRepoHinweis()}
  <div class="zwischen" style="margin-bottom:14px;gap:10px;flex-wrap:wrap"><div class="filter">${[['', 'Alle (' + alle().length + ')'], ...Object.entries(ARTEN).map(([k, t]) => [k, `${t} (${anz(k)})`])].map(([v, t]) => `<button type="button" class="${F.art === v ? 'an' : ''}" data-a="ad-art" data-wert="${v}">${esc(t)}</button>`).join('')}</div>
    <div class="zeile ad-suchzeile"><input class="eingabe suche" type="search" placeholder="Name, Ort, Telefon, Nr. suchen" data-ad="q" value="${esc(F.q)}" aria-label="Adressen suchen">
      <a class="knopf leer ad-maps${F.q ? '' : ' aus'}" data-ad-gsuche href="${esc(mapsUrl(F.q || ' '))}" target="_blank" rel="noopener" title="Suchbegriff in Google Maps suchen">📍 Google Maps</a></div></div>
  <div class="leerhinweis" data-ad-keine hidden>Keine Adresse gefunden. <a href="${esc(mapsUrl(F.q || ' '))}" target="_blank" rel="noopener" data-ad-gsuche>«<span data-ad-qtext>${esc(F.q)}</span>» in Google Maps suchen</a>${darf() ? ' · <a href="#" data-a="ad-neu">als neue Adresse erfassen</a>' : ''}</div>
  ${l.length ? `<div class="tw"><table class="tabelle mkarten" id="ad-liste"><thead><tr><th>Name</th><th>Art</th><th>Adresse</th><th>Telefon / E-Mail</th><th>Aufträge</th></tr></thead><tbody>
    ${l.map(a => { const n = zuordnungen().filter(z => z.adr === a.id).length;
      return `<tr class="klickbar" data-a="ad-zeigen" data-id="${esc(a.id)}" data-ad-text="${esc(suchText(a))}"${q && !suchText(a).includes(q) ? ' hidden' : ''}><td class="m-haupt"><b>${esc(titel(a))}</b>${person(a) ? `<div class="sehrklein matt">${esc(person(a))}</div>` : ''}${(a.kontakte || []).length ? `<div class="sehrklein matt">${esc(mz(a.kontakte.length, 'Ansprechperson', 'Ansprechpersonen'))}</div>` : ''}</td>
      <td class="sehrklein">${esc(ARTEN[a.art] || a.art || '')}${a.nrErp ? `<div class="matt">Nr. ${esc(a.nrErp)}</div>` : ''}</td><td>${esc(ortZeile(a))}</td><td class="klein">${esc(a.tel || a.mobil || '')}${a.email ? `<div class="matt">${esc(a.email)}</div>` : ''}</td><td class="re">${n || ''}</td></tr>`; }).join('')}
  </tbody></table></div>` : `<div class="leerhinweis">Noch keine Adressen. ${darf() ? 'Oben «+ Adresse» oder «CSV-Import» (Export aus dem ERP).' : ''}</div>`}</div>`;
}

// ---------- Erfassen / Ansehen ----------
function kontaktZeile(k, i, ro){
  return `<div class="ad-kontakt" data-ad-kontakt="${i}"><input type="hidden" name="k_id_${i}" value="${esc(k.id || '')}">
    <div class="raster r2"><label class="feld"><span>Name</span><input name="k_name_${i}" value="${esc(k.name || '')}" ${ro}></label><label class="feld"><span>Funktion</span><input name="k_funktion_${i}" value="${esc(k.funktion || '')}" placeholder="z. B. Bauleitung" ${ro}></label>
    <label class="feld"><span>Telefon</span><input name="k_tel_${i}" type="tel" value="${esc(k.tel || '')}" ${ro}></label><label class="feld"><span>E-Mail</span><input name="k_email_${i}" type="email" value="${esc(k.email || '')}" ${ro}></label></div>
    ${ro ? '' : '<button class="textknopf ad-kweg" type="button" data-a="ad-kontakt-weg" title="Ansprechperson entfernen">✕ entfernen</button>'}</div>`;
}
function fenster(a){
  const neu = !a, x = a || {art:F.art || 'kunde', kontakte:[]}, ro = darf() ? '' : 'disabled';
  const f = (n, t, extra) => `<label class="feld"><span>${t}</span><input name="${n}" value="${esc(x[n] || '')}" ${ro} ${extra || ''}></label>`;
  const auftr = neu ? [] : zuordnungen().filter(z => z.adr === x.id);
  const schnell = neu ? '' : [x.tel && `<a class="knopf klein leer" href="tel:${esc(String(x.tel).replace(/[^\d+]/g, ''))}">📞 ${esc(x.tel)}</a>`,
    x.mobil && `<a class="knopf klein leer" href="tel:${esc(String(x.mobil).replace(/[^\d+]/g, ''))}">📱 ${esc(x.mobil)}</a>`,
    x.email && `<a class="knopf klein leer" href="mailto:${esc(x.email)}">✉ E-Mail</a>`,
    x.web && `<a class="knopf klein leer" href="${esc(/^https?:/i.test(x.web) ? x.web : 'https://' + x.web)}" target="_blank" rel="noopener">🌐 Web</a>`,
    mapsText(x) && mapsLink(mapsText(x), 'Karte')].filter(Boolean).join('');
  const abschnitt = (t, inhalt) => `<section class="ad-abschnitt"><h4>${t}</h4>${inhalt}</section>`;
  modal(`<h3>${neu ? 'Neue Adresse' : esc(titel(x))}</h3>
    ${!neu ? `<p class="klein matt" style="margin:-4px 0 8px">${esc(ARTEN[x.art] || '')}${person(x) ? ' · ' + esc(person(x)) : ''}${ortZeile(x) ? ' · ' + esc(ortZeile(x)) : ''}</p>${schnell ? `<div class="zeile ad-schnell">${schnell}</div>` : ''}` : ''}
    <form data-form="ad" data-id="${esc(x.id || '')}" autocomplete="off">
    ${abschnitt('Wer', `<div class="ad-artwahl" role="radiogroup" aria-label="Art">${Object.entries(ARTEN).map(([k, t]) => `<label class="${k === x.art ? 'an' : ''}"><input type="radio" name="art" value="${k}" ${k === x.art ? 'checked' : ''} ${ro}>${t}</label>`).join('')}</div>
      ${f('firma', 'Firma', 'placeholder="leer lassen bei Privatpersonen"')}
      <div class="raster r2">${f('vorname', 'Vorname')}${f('name', 'Name')}</div>`)}
    ${abschnitt('Adresse', `${f('strasse', 'Strasse, Nr.')}
      <div class="ad-plzort"><label class="feld"><span>PLZ</span><input name="plz" value="${esc(x.plz || '')}" inputmode="numeric" maxlength="6" list="ad-plz-dl" data-ad-plz ${ro}></label>
        <label class="feld"><span>Ort</span><input name="ort" value="${esc(x.ort || '')}" list="ad-ort-dl" data-ad-ort ${ro}></label>
        <label class="feld"><span>Land</span><input name="land" value="${esc(x.land || '')}" placeholder="Schweiz" ${ro}></label></div>
      <datalist id="ad-plz-dl"></datalist><datalist id="ad-ort-dl"></datalist>
      <div class="zwischen" style="gap:8px;flex-wrap:wrap;margin-top:-6px"><span class="sehrklein" style="color:var(--b-pruefen)" data-ad-plzhinweis></span>
        <a class="knopf klein leer ad-maps" data-ad-mapslink href="#" target="_blank" rel="noopener">📍 Google Maps</a></div>`)}
    ${abschnitt('Telefon und E-Mail', `<div class="raster r2">${f('tel', 'Telefon', 'type="tel"')}${f('mobil', 'Mobile', 'type="tel"')}${f('email', 'E-Mail', 'type="email"')}${f('web', 'Web', 'placeholder="www.…"')}</div>`)}
    ${abschnitt('Ansprechpersonen', `<div data-ad-kontakte>${(x.kontakte || []).map((k, i) => kontaktZeile(k, i, ro)).join('')}</div>
      ${darf() ? '<button class="knopf klein leer" type="button" data-a="ad-kontakt-neu">+ Ansprechperson</button>' : (x.kontakte || []).length ? '' : '<p class="sehrklein matt">Keine</p>'}`)}
    ${abschnitt('Weitere Angaben', `<div class="raster r2">${f('nrErp', 'Nr. im ERP')}</div><label class="feld"><span>Notiz</span><textarea name="notiz" ${ro}>${esc(x.notiz || '')}</textarea></label>`)}
    ${auftr.length ? abschnitt('Aufträge', `<ul class="klein" style="margin:0">${auftr.map(z => { const au = H.auftraege().find(y => y.nr === z.nr);
      return `<li><a href="#/auftrag/${esc(encodeURIComponent(z.nr))}" data-a="zu">${esc(z.nr)}${au && au.titel ? ' ' + esc(au.titel) : ''}</a> · ${esc(z.rolle)}</li>`; }).join('')}</ul>`) : ''}
    ${!neu ? `<p class="sehrklein matt">Erfasst ${esc(kurz(x.erstellt))} · geändert ${esc(kurz(x.zeit))}</p>` : ''}
    <div class="modal-fuss">${darf() ? `<button class="knopf" type="submit">${neu ? 'Anlegen' : 'Speichern'}</button>` : ''}${!neu && darf() ? `<button class="textknopf" type="button" data-a="ad-weg" data-id="${esc(x.id)}">Löschen</button>` : ''}<button class="knopf leer" type="button" data-a="zu">Schliessen</button></div></form>`);
  const form = $('form[data-form="ad"]'); if (form) { mapsNachfuehren(form); plzLaden(); }
}
async function absenden(f){
  if (!darf()) return;
  const d = Object.fromEntries(new FormData(f).entries()), id = f.dataset.id || neueId(), alt = A.adressen[id], z = jetztIso();
  const kontakte = []; for (const i of Object.keys(d).filter(k => /^k_name_\d+$/.test(k)).map(k => k.slice(7))) { const n = String(d['k_name_' + i] || '').trim(); if (n) kontakte.push({id:d['k_id_' + i] || neueId(), name:n, funktion:d['k_funktion_' + i] || '', tel:d['k_tel_' + i] || '', email:d['k_email_' + i] || ''}); }
  const a = Object.assign({}, alt || {id, erstellt:z}, {art:d.art || (alt && alt.art) || 'kunde', kontakte, zeit:z});
  for (const [k] of FELDER) if (k !== 'art') a[k] = String(d[k] || '').trim();
  if (!a.firma && !a.name && !a.vorname) { toast('Bitte Firma oder Name eintragen.'); return; }
  A.adressen[id] = a; modalZu(); toast(alt ? 'Adresse gespeichert.' : 'Adresse angelegt.'); H.render(); await speichern(`Adresse: ${titel(a)}`);
}

// ---------- CSV-Import ----------
function csvParsen(text){
  const erste = text.split(/\r?\n/)[0] || '', trenner = [';', '\t', ','].map(t => [t, erste.split(t).length]).sort((x, y) => y[1] - x[1])[0][0];
  const zeilen = []; let z = [], f = '', q = false;
  for (let i = 0; i < text.length; i++) {
    const c = text[i];
    if (q) { if (c === '"') { if (text[i + 1] === '"') { f += '"'; i++; } else q = false; } else f += c; continue; }
    if (c === '"') q = true; else if (c === trenner) { z.push(f); f = ''; } else if (c === '\n' || c === '\r') { if (c === '\r' && text[i + 1] === '\n') i++; z.push(f); f = ''; if (z.some(x => x.trim())) zeilen.push(z); z = []; } else f += c;
  }
  z.push(f); if (z.some(x => x.trim())) zeilen.push(z);
  return zeilen.map(r => r.map(x => x.trim()));
}
const ERKENNEN = [['firma', /firma|unternehmen|company|name ?1|^organisation/i], ['vorname', /vorname|first/i], ['name', /^(name|nachname|last ?name|name ?2)$/i],
  ['strasse', /stra(ss|ß)e|adresse|street/i], ['plz', /^plz|postleitzahl|zip/i], ['ort', /^ort|stadt|city|ortschaft/i], ['land', /^land|country/i],
  ['mobil', /mobil|natel|handy/i], ['tel', /telefon|^tel|phone/i], ['email', /mail/i], ['web', /web|internet|homepage|url/i],
  ['art', /^(art|typ|kategorie|gruppe|adressart)/i], ['nrErp', /^(nr|nummer|adr.*nr|kunden.?nr|lieferanten.?nr|id)\.?$/i], ['notiz', /bemerk|notiz|info/i]];
function spalteErkennen(kopf){ for (const [k, re] of ERKENNEN) if (re.test(kopf)) return k; return ''; }
function artAus(v, std){ const s = String(v || '').toLowerCase(); if (/kund|client|debitor/.test(s)) return 'kunde'; if (/archit|planer|ingen/.test(s)) return 'architekt';
  if (/liefer|kreditor|supplier/.test(s)) return 'lieferant'; if (/unternehm|handwerk|bau/.test(s)) return 'unternehmer'; return s ? 'andere' : std; }
async function importDatei(datei){
  const buf = await datei.arrayBuffer(); let t = new TextDecoder('utf-8').decode(buf);
  if (t.includes('�')) t = new TextDecoder('windows-1252').decode(buf);
  t = t.replace(/^﻿/, '');
  const z = csvParsen(t); if (z.length < 2) { toast('Die Datei hat keine Datenzeilen.'); return; }
  F.imp = {kopf:z[0], zeilen:z.slice(1), map:z[0].map(spalteErkennen), std:'kunde', name:datei.name};
  importFenster();
}
function importFenster(){
  const I = F.imp; if (!I) return;
  const opt = w => `<option value="">– nicht übernehmen –</option>${FELDER.map(([k, t]) => `<option value="${k}" ${k === w ? 'selected' : ''}>${t}</option>`).join('')}`;
  modal(`<h3>CSV-Import</h3><p class="klein" style="margin-top:0">${esc(I.name)} · ${esc(mz(I.zeilen.length, 'Zeile', 'Zeilen'))}. Spalten zuordnen – erkannt wurde, was passt.</p>
    <div class="tw"><table class="tabelle ad-imp"><thead><tr>${I.kopf.map((k, i) => `<th><div class="sehrklein">${esc(k)}</div><select class="eingabe" data-ad-map="${i}">${opt(I.map[i])}</select></th>`).join('')}</tr></thead>
      <tbody>${I.zeilen.slice(0, 5).map(r => `<tr>${I.kopf.map((_, i) => `<td class="sehrklein">${esc(r[i] || '')}</td>`).join('')}</tr>`).join('')}</tbody></table></div>
    <div class="raster r2" style="margin-top:10px"><label class="feld"><span>Art, wenn keine Spalte «Art»</span><select data-ad-std>${Object.entries(ARTEN).map(([k, t]) => `<option value="${k}" ${k === I.std ? 'selected' : ''}>${t}</option>`).join('')}</select></label></div>
    <p class="sehrklein matt">Gleiche Nr. im ERP → Adresse wird aktualisiert. Gleiche Firma/Name + PLZ ohne Nr. → wird übersprungen.</p>
    <div class="modal-fuss"><button class="knopf" type="button" data-a="ad-import-los">Importieren</button><button class="knopf leer" type="button" data-a="zu">Abbrechen</button></div>`);
}
async function importAusfuehren(){
  const I = F.imp; if (!I || !darf()) return;
  const z = jetztIso(), nachNr = new Map(alle().filter(a => a.nrErp).map(a => [String(a.nrErp), a])), schluessel = a => `${titel(a)}|${a.plz || ''}`.toLowerCase(), da = new Set(alle().map(schluessel));
  let neu = 0, akt = 0, weg = 0;
  for (const r of I.zeilen) {
    const x = {}; I.map.forEach((k, i) => { if (k && r[i] != null && r[i] !== '') x[k] = x[k] ? x[k] + ' ' + r[i] : r[i]; });
    if (!x.firma && !x.name && !x.vorname) { weg++; continue; }
    x.art = artAus(x.art, I.std);
    const alt = x.nrErp && nachNr.get(String(x.nrErp));
    if (alt) { Object.assign(alt, x, {zeit:z}); akt++; continue; }
    if (da.has(schluessel(x))) { weg++; continue; }
    const id = neueId(); A.adressen[id] = Object.assign({id, kontakte:[], erstellt:z, zeit:z}, x); da.add(schluessel(x)); neu++;
  }
  F.imp = null; modalZu(); toast(`Import: ${neu} neu, ${akt} aktualisiert, ${weg} übersprungen.`); H.render(); await speichern(`Adressen: CSV-Import (${neu} neu, ${akt} aktualisiert)`);
}

// ---------- Auftragsseite: Kontakte ----------
function kachelKontakte(d){
  const nr = String(d.nr).split('-')[0]; if (H.recht('adressen') < 1 || String(d.nr).includes('-')) return null;
  const z = zuordnungen(nr).map(x => ({z:x, a:A.adressen[x.adr]})).filter(x => x.a && !x.a.weg);
  return {titel:'Kontakte', reihe:1, modul:'adressen',
    status: z.length ? z.slice(0, 3).map(({z, a}) => `<b>${esc(z.rolle)}:</b> <a href="#" data-a="ad-zeigen" data-id="${esc(a.id)}">${esc(titel(a))}</a>${a.tel || a.mobil ? '<br>' + telLink(a.tel || a.mobil) : ''}`).join('<br>') + (z.length > 3 ? `<br><span class="matt">+ ${z.length - 3} weitere</span>` : '')
      : '<span class="matt">Noch keine Adresse zugeordnet</span>',
    knopf: darf() ? `<button class="knopf klein leer" type="button" data-a="ad-zuordnen" data-nr="${esc(nr)}">+ Zuordnen</button>` : '',
    mehr: z.length ? () => `<h3>Kontakte ${esc(nr)}</h3>${z.map(({z, a}) => `<div class="karte" style="margin-bottom:8px;padding:12px"><div class="zwischen"><b>${esc(z.rolle)}: ${esc(titel(a))}</b>${darf() ? `<button class="textknopf" type="button" data-a="ad-ent" data-k="${esc(z.nr + '|' + z.adr)}">entfernen</button>` : ''}</div>
      <div class="klein">${esc(person(a))}${person(a) ? '<br>' : ''}${esc(ortZeile(a))}<br>${[telLink(a.tel), telLink(a.mobil), mailLink(a.email)].filter(Boolean).join(' · ')}</div>
      ${(a.kontakte || []).length ? `<div class="sehrklein matt" style="margin-top:4px">${a.kontakte.map(k => `${esc(k.name)}${k.funktion ? ' (' + esc(k.funktion) + ')' : ''} ${telLink(k.tel)}`).join('<br>')}</div>` : ''}</div>`).join('')}` : null};
}
function zuordnenFenster(nr){
  const l = alle().sort((x, y) => titel(x).localeCompare(titel(y), 'de'));
  modal(`<h3>Adresse zuordnen · ${esc(nr)}</h3><form data-form="ad-zu" data-nr="${esc(nr)}">
    <label class="feld"><span>Adresse</span><input name="such" list="ad-wahl" placeholder="Name tippen …" required autocomplete="off"><datalist id="ad-wahl">${l.map(a => `<option value="${esc(titel(a))}${a.ort ? ' · ' + esc(a.ort) : ''}">`).join('')}</datalist></label>
    <label class="feld"><span>Rolle</span><select name="rolle">${ROLLEN.map(r => `<option>${r}</option>`).join('')}</select></label>
    <p class="sehrklein matt">Nicht in der Liste? Zuerst unter «Adressen» anlegen.</p>
    <div class="modal-fuss"><button class="knopf" type="submit">Zuordnen</button><button class="knopf leer" type="button" data-a="zu">Abbrechen</button></div></form>`);
}

B.erweitern({
  seiten:{adressen:seiteListe},
  nav:[['adressen', 'Adressen', 'kalkulation']],
  laden:[laden],
  kacheln:[kachelKontakte],
  daten:{adressen:() => alle().map(a => ({id:a.id, art:a.art, titel:titel(a), ort:a.ort || '', tel:a.tel || a.mobil || '', such:suchText(a)}))},
  aktionen:{
    'ad-art'(el){ F.art = el.dataset.wert; H.render(); },
    'ad-neu'(el, ev){ if (ev && ev.preventDefault) ev.preventDefault(); fenster(null); },
    'ad-zeigen'(el, ev){ if (ev && ev.preventDefault) ev.preventDefault(); const a = A.adressen[el.dataset.id]; if (a) fenster(a); },
    'ad-kontakt-weg'(el){ const k = el.closest('[data-ad-kontakt]'); if (k) k.remove(); },
    'ad-kontakt-neu'(){ const c = $('[data-ad-kontakte]'); if (c) { const n = Math.max(-1, ...$$('[data-ad-kontakt]', c).map(e => +e.dataset.adKontakt)) + 1; c.insertAdjacentHTML('beforeend', kontaktZeile({}, n, '')); const f = $$('[data-ad-kontakt] input[name^=k_name]', c); if (f.length) f[f.length - 1].focus(); } },
    async 'ad-weg'(el){ const a = A.adressen[el.dataset.id]; if (!a || !darf() || !confirm(`Adresse «${titel(a)}» löschen?`)) return; a.weg = true; a.zeit = jetztIso(); modalZu(); H.render(); await speichern(`Adresse gelöscht: ${titel(a)}`); },
    'ad-import'(){ const i = document.createElement('input'); i.type = 'file'; i.accept = '.csv,.txt,text/csv'; i.onchange = () => { if (i.files[0]) importDatei(i.files[0]).catch(e => toast('Import: ' + e.message)); }; i.click(); },
    'ad-import-los'(){ importAusfuehren(); },
    'ad-zuordnen'(el){ zuordnenFenster(el.dataset.nr); },
    async 'ad-ent'(el){ const z = A.zuordnung[el.dataset.k]; if (!z || !darf()) return; z.weg = true; z.zeit = jetztIso(); modalZu(); H.render(); await speichern(`Auftrag ${z.nr}: Kontakt entfernt`); },
  },
  formulare:{ad:absenden, async 'ad-zu'(f){
    if (!darf()) return; const d = Object.fromEntries(new FormData(f).entries()), nr = f.dataset.nr, s = String(d.such || '').split(' · ')[0].trim().toLowerCase();
    const a = alle().find(x => titel(x).toLowerCase() === s) || alle().find(x => titel(x).toLowerCase().includes(s));
    if (!a) { toast('Adresse nicht gefunden.'); return; }
    A.zuordnung[nr + '|' + a.id] = {nr, adr:a.id, rolle:d.rolle, zeit:jetztIso()}; modalZu(); toast(`${titel(a)} als ${d.rolle} zugeordnet.`); H.render(); await speichern(`Auftrag ${nr}: Kontakt ${titel(a)}`);
  }},
  eingaben:[ev => { const t = ev.target; if (!t.dataset) return;
    if (t.dataset.ad === 'q') { F.q = t.value; const q = t.value.trim().toLowerCase(); let n = 0;
      $$('#ad-liste [data-ad-text]').forEach(r => { r.hidden = !!q && !r.dataset.adText.includes(q); if (!r.hidden) n++; });
      $$('[data-ad-gsuche]').forEach(a => { a.href = mapsUrl(t.value.trim() || ' '); a.classList.toggle('aus', !q); });
      $$('[data-ad-qtext]').forEach(e => { e.textContent = t.value.trim(); });
      const k = $('[data-ad-keine]'); if (k) k.hidden = !q || n > 0; return; }
    if (t.form && t.form.dataset.form === 'ad') {
      if (t.type === 'radio' && t.name === 'art') $$('.ad-artwahl label', t.form).forEach(l => l.classList.toggle('an', l.contains(t) ? t.checked : false));
      if (t.name === 'plz' || t.name === 'ort') { if (PLZ) plzOrtEingabe(t); else plzLaden().then(() => plzOrtEingabe(t)); }
      mapsNachfuehren(t.form); } }],
  aenderungen:[ev => { const t = ev.target; if (!t.dataset) return;
    if (t.type === 'radio' && t.name === 'art' && t.form) $$('.ad-artwahl label', t.form).forEach(l => l.classList.toggle('an', l.contains(t) ? t.checked : false));
    if (!F.imp) return;
    if (t.dataset.adMap != null) F.imp.map[+t.dataset.adMap] = t.value;
    if ('adStd' in t.dataset) F.imp.std = t.value; }],
});
B.adressen = {csvParsen, spalteErkennen, artAus, mapsUrl, mapsText, plzLaden, plz:() => PLZ};
})();
