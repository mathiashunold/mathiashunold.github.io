/* Vorkalkulation mit Standardbausteinen – Modul der Beta-Oberfläche (Wunsch Mathias 13.12.2026, nach seiner Excel-Vorlage
   «Vorkalkulation V06-06»). Entscheide: Rechenweg wie die Vorlage (Material + MGK, Stunden je Kostenstelle × Stundensatz,
   VVGK, Risiko + Gewinn, Sonderkosten + Zuschlag, MWST, Rundung auf 5 Rappen); eigene Liste mit Offert-Nr. (später einem Auftrag
   zuordnen); Bausteine am Anfang = Materialstamm der Vorlage + Beispiele; Ausgabe: Stunden → Planung (kalkulierte Zeit) und Druck/PDF.
   Offerte und Faktura bleiben im ERP.
   Speichern: localStorage beta-kalkulation, Branch kontrolle kalkulation/kalkulation.json {v, einst:{saetze:{kst:CHF/h}, mgkA, mgkL, vvgk,
   rg, sok, mwst, zeit}, bausteine:{id:{id, art, gruppe, name, kurz, einheit, preis, rabatt, vs, zeiten:{kst:h/Einheit}, notiz, zeit, weg}},
   kalk:{id:{id, nr, titel, kunde, artArbeit, stueck, mass:{b,h,t}, sachb, auftrag, status, zeilen:[…], ruest:{kst:h}, notiz, planung,
   erstellt, von, zeit, weg}}}; Zusammenführen je Eintrag nach «zeit». Standard-Bausteine stehen im Code (STD_BAUSTEINE), gespeicherte
   Bausteine mit gleicher id ersetzen sie. Zeilen sind Kopien des Bausteins (spätere Preisänderungen ändern alte Kalkulationen nicht). */
(function(){
'use strict';
const B = window.BETA, H = B.h, {$, $$, esc, ls, toast, modal, modalZu, kurz, jetztIso, neueId} = H;
const W = () => H.W();
const PFAD = 'kalkulation/kalkulation.json';

// ---------- Stammdaten ----------
// Kostenstellen wie Blatt «Regielohn» der Vorlage; 3. Wert = Art in der Planung (avor / prod / mont)
const KST = [['avor', 'AVOR', 'avor'], ['bank', 'Werkstatt / Bank', 'prod'], ['masch', 'Normalmaschinen', 'prod'], ['spez', 'Spezialmaschinen', 'prod'],
  ['cnc', 'CNC-Maschine', 'prod'], ['ober', 'Oberflächenbehandlung', 'prod'], ['mont', 'Monteur (inkl. Kleinmaschinen)', 'mont'],
  ['hilf', 'Hilfsschreiner', 'prod'], ['lief', 'Lieferung', 'mont']];
const KST_NAME = Object.fromEntries(KST.map(k => [k[0], k[1]]));
// Beispielwerte, bis eigene Ansätze gespeichert sind (Vorlage ist leer; MWST 8,1 % aus der Vorlage)
// Regieansätze 2026 aus Mathias' Kalkulation Welcome Desk (Regie = Verrechnung, NAKA = Kalkulationssatz); in «Ansätze» bearbeitbar (einst.regie)
const REGIE_STD = [['r-gl', 'Geschäftsleitung / Beratung', 148, 134], ['r-pl', 'Projektleiter', 142, 129], ['r-avor', 'Arbeitsvorbereitung', 142, 122],
  ['r-moebel', 'Möbelschreiner inkl. Maschinennutzung', 135, 122], ['r-kunde', 'Kundenschreiner inkl. Handmaschinen', 128, 116],
  ['r-l1', 'Lehrling 1. Lehrjahr', 43, 45], ['r-l2', 'Lehrling 2. Lehrjahr', 53, 45], ['r-l3', 'Lehrling 3. Lehrjahr', 68, 65], ['r-l4', 'Lehrling 4. Lehrjahr', 76, 65]]
  .map(([id, name, regie, naka]) => ({id, name, regie, naka}));
const SATZ_ART = {naka:'NAKA-Kalkulationssätze', regie:'Regiesätze'};
const EINST_STD = {saetze:{avor:110, bank:95, masch:105, spez:115, cnc:130, ober:95, mont:95, hilf:75, lief:85}, mgkA:10, mgkL:15, vvgk:15, rg:8, sok:10, mwst:8.1, zeit:''};
// Bereiche der Kalkulation (wohin ein Baustein zählt)
const ARTEN = {
  lager:{t:'Material ab Lager', d:'Platten, Massivholz, Beläge, Kanten, Hilfsmaterial – mit MGK Lager'},
  auftrag:{t:'Material auftragsbedingt', d:'Beschläge, Glas, Spezialmaterial für diesen Auftrag – mit MGK auftragsbedingt'},
  arbeit:{t:'Arbeit', d:'nur Stunden je Kostenstelle'},
  dritte:{t:'Arbeiten Dritter', d:'Sonderkosten mit Zuschlag'},
  transport:{t:'Transporte / Spesen', d:'Sonderkosten mit Zuschlag'},
  preis:{t:'Fertigpreis', d:'fester Verkaufspreis netto, ohne Zuschläge'},
};
const ART_REIHE = ['lager', 'auftrag', 'arbeit', 'dritte', 'transport', 'preis'];
const EINHEITEN = ['m2', 'm1', 'm3', 'Stk', 'h', 'pausch'];
const STATUS = ['Entwurf', 'Offeriert', 'Bestellt', 'Abgelehnt'];
const EINH_TEXT = {m2:'m²', m1:'m', m3:'m³', Stk:'Stk', h:'h', pausch:'Gl.'};

// Standard-Bausteine: Materialstamm der Vorlage (Preise dort fast alle leer → hier 0, bitte ergänzen) + Beispiele + Arbeitsschritte (Blatt «Arbeitszeit»)
const STD_BAUSTEINE = (() => {
  const l = [];
  const platte = (id, gruppe, kurz, name, d, vs, preis, rabatt) => l.push({id:'m' + id, art:'lager', gruppe, name:`${name} ${d} mm`, kurz, einheit:'m2', preis:preis || 0, rabatt:rabatt || 0, vs, zeiten:{}});
  [8, 10, 12, 13, 16, 19, 22, 25, 28, 30, 36, 38, 40, 50].forEach((d, i) => platte(1001 + i, 'Platten', 'Spa', 'Spanplatte roh', d, 10, i === 0 ? 7.5 : 0, i === 0 ? 5 : 0));
  [8, 10, 13, 16, 19, 22, 25, 30, 40].forEach((d, i) => platte(2001 + i, 'Platten', 'Spa/bes', 'Spanplatte beschichtet weiss', d, 20));
  [8, 10, 12, 16, 19, 22, 25, 30, 35, 40, 50].forEach((d, i) => platte(2101 + i, 'Platten', 'Mdf', 'MDF', d, 10));
  [8, 10].forEach((d, i) => platte(2150 + i, 'Platten', 'MDF/Top', 'MDF Top', d, 15));
  [['AH', 'Ahorn'], ['BU', 'Buche'], ['EI', 'Eiche'], ['FI', 'Fichte'], ['TA', 'Tanne']].forEach(([k, n], j) => [16, 19].forEach((d, i) => platte(2201 + j * 2 + i, 'Platten', 'Spa/' + k, 'Spanplatte furniert ' + n, d, 20)));
  const holz = [['AB', 40], ['AH', 50], ['BU', 60], ['BU g', 50], ['BB', 50], ['DG', 35], ['EI a', 60], ['EI e', 60], ['ES', 60], ['FI', 40], ['FO', 50], ['KI', 70], ['LA', 70], ['NU a', 70], ['NU e', 70], ['TA I-I/II', 40], ['TA I/II', 40], ['UL', 60]];
  holz.forEach(([k, vs], i) => l.push({id:'m' + (6001 + i), art:'lager', gruppe:'Massivholz', name:'Massivholz Klotzbretter ' + k, kurz:k, einheit:'m3', preis:i === 0 ? 950 : 0, rabatt:0, vs, zeiten:{}}));
  const furn = [['AB', 30], ['AH', 40], ['BU', 40], ['BU g', 40], ['BB', 40], ['DG', 50], ['EI a', 50], ['EI e', 50], ['ES', 40], ['FI', 50], ['FO', 50], ['KI', 60], ['LA', 60], ['NU a', 50], ['NU e', 60], ['TA I-I/II', 50], ['UL', 60]];
  furn.forEach(([k, vs], i) => l.push({id:'m' + (6501 + i), art:'lager', gruppe:'Beläge / Furnier', name:'Furnier ' + k, kurz:k, einheit:'m2', preis:i === 0 ? 3.5 : 0, rabatt:0, vs, zeiten:{}}));
  [['Max', 'Max'], ['Dur', 'Duropal'], ['For/Alu', 'Formica Alu'], ['For/CNS', 'Formica CNS'], ['For/Mes', 'Formica Messing']].forEach(([k, n], i) =>
    l.push({id:'m' + (7001 + i), art:'lager', gruppe:'Beläge / Furnier', name:'HPL ' + n, kurz:k, einheit:'m2', preis:0, rabatt:0, vs:30, zeiten:{}}));
  // Beispiele (Wunsch Mathias: «U570 VL Span 19 mm 12 CHF pro m²», «Schublade 200 Franken»)
  l.push({id:'b-u570', art:'lager', gruppe:'Platten', name:'U570 VL Span 19 mm', kurz:'U570', einheit:'m2', preis:12, rabatt:0, vs:10, zeiten:{}, notiz:'Beispiel'});
  l.push({id:'b-kante', art:'lager', gruppe:'Hilfsmaterial', name:'Kante ABS 1 mm', kurz:'ABS1', einheit:'m1', preis:0, rabatt:0, vs:10, zeiten:{}, notiz:'Preis ergänzen'});
  l.push({id:'b-schublade', art:'preis', gruppe:'Fertigpreise', name:'Schublade Standard', kurz:'SL', einheit:'Stk', preis:200, rabatt:0, vs:0, zeiten:{}, notiz:'Beispiel – fester Preis inkl. Arbeit'});
  // Arbeitsschritte aus dem Blatt «Arbeitszeit» (Stunden, Kostenstelle fest)
  const arb = [['avor', 'Massnehmen'], ['avor', 'Pläne zeichnen'], ['masch', 'Ablängen, auftrennen'], ['masch', 'Platten zuschneiden'], ['masch', 'Furnier zuschneiden'],
    ['spez', 'Furnieren'], ['masch', 'Hobeln'], ['masch', 'Kanten anleimen'], ['masch', 'Formatschnitt'], ['masch', 'Fälzen, nuten, profilieren'], ['masch', 'Schlitzen / stemmen'],
    ['masch', 'Bohren / dübeln'], ['cnc', 'CNC bearbeiten'], ['masch', 'Schleifen'], ['bank', 'Verleimen / verputzen'], ['bank', 'Zusammenbau'], ['bank', 'Beschläge montieren'],
    ['bank', 'Verglasen'], ['ober', 'Beizen'], ['ober', 'Lackieren'], ['ober', 'Zwischenschleifen'], ['mont', 'Fahrzeit'], ['mont', 'Vertragen'], ['mont', 'Montieren'], ['lief', 'Lieferung']];
  arb.forEach(([k, n], i) => l.push({id:'a' + (i + 1), art:'arbeit', gruppe:'Arbeit · ' + KST_NAME[k], name:n, kurz:'', einheit:'h', preis:0, rabatt:0, vs:0, zeiten:{[k]:1}}));
  l.push({id:'s-dritte', art:'dritte', gruppe:'Fremdleistungen', name:'Arbeiten Dritter', kurz:'', einheit:'pausch', preis:0, rabatt:0, vs:0, zeiten:{}});
  l.push({id:'s-transport', art:'transport', gruppe:'Fremdleistungen', name:'Transport / Spesen', kurz:'', einheit:'pausch', preis:0, rabatt:0, vs:0, zeiten:{}});
  return Object.fromEntries(l.map(b => [b.id, Object.assign({notiz:'', std:true}, b)]));
})();

let K = ls.json('beta-kalkulation', {v:1, einst:null, bausteine:{}, kalk:{}});
const F = {q:'', status:'', bq:'', bgruppe:'', offen:{}};

// ---------- Hilfen ----------
const zahl = v => { const n = parseFloat(String(v == null ? '' : v).replace(/['’\s]/g, '').replace(',', '.')); return isFinite(n) ? n : 0; };
const r05 = x => Math.round(x * 20) / 20;
const chf = x => (Math.round(x * 100) / 100).toLocaleString('de-CH', {minimumFractionDigits:2, maximumFractionDigits:2});
const std = x => (Math.round(x * 100) / 100).toLocaleString('de-CH', {maximumFractionDigits:2});
const fz = v => v === '' || v == null ? '' : String(v);
const darf = () => H.recht('kalkulation') >= 2;
const ichName = () => { const i = H.ich(); return (i && !i.not && i.name) || ls.get('beta-name') || ''; };
const einst = () => { const e = K.einst || {}; return Object.assign({}, EINST_STD, e, {saetze:Object.assign({}, EINST_STD.saetze, e.saetze || {}), regie:(e.regie && e.regie.length ? e.regie : REGIE_STD)}); };
const satzArt = k => (k && k.satzArt === 'regie') ? 'regie' : 'naka';
const regieVon = id => einst().regie.find(r => r.id === id);
const regieSatz = (id, art) => { const r = regieVon(id); return r ? zahl(r[art]) : null; };
// Zuschläge je Kalkulation überschreibbar (k.zuschl, leer = Ansatz aus «Ansätze»)
const ZU_FELDER = [['mgkA', 'MGK auftragsbedingt %'], ['mgkL', 'MGK Lager %'], ['vvgk', 'VVGK %'], ['rg', 'Risiko + Gewinn %'], ['sok', 'Zuschlag Sonderkosten %'], ['mwst', 'MWST %']];
const einstFuer = k => { const E = einst(), z = (k && k.zuschl) || {}; for (const [f] of ZU_FELDER) if (z[f] !== '' && z[f] != null && isFinite(parseFloat(String(z[f]).replace(',', '.')))) E[f] = zahl(z[f]); return E; };
const bausteine = () => { const m = Object.assign({}, STD_BAUSTEINE); for (const [id, b] of Object.entries(K.bausteine || {})) m[id] = Object.assign({}, STD_BAUSTEINE[id] || {}, b); return m; };
const aktiveBausteine = () => Object.values(bausteine()).filter(b => !b.weg);
const kalks = () => Object.values(K.kalk || {}).filter(k => k && !k.weg);

// ---------- Rechnen (wie Blatt «Vorkalkulation») ----------
function mengeVon(z){
  const st = z.st === '' || z.st == null ? 1 : zahl(z.st), L = zahl(z.l) / 1000, Bb = zahl(z.b) / 1000, D = zahl(z.d) / 1000;
  if (z.einheit === 'm2' && L && Bb) return st * L * Bb;
  if (z.einheit === 'm1' && L) return st * L;
  if (z.einheit === 'm3' && L && Bb && D) return st * L * Bb * D;
  return z.menge !== '' && z.menge != null ? zahl(z.menge) : st;
}
const mengeAusMass = z => (z.einheit === 'm2' && zahl(z.l) && zahl(z.b)) || (z.einheit === 'm1' && zahl(z.l)) || (z.einheit === 'm3' && zahl(z.l) && zahl(z.b) && zahl(z.d));
const preisNetto = z => zahl(z.preis) * (1 - zahl(z.rabatt) / 100) * (1 + zahl(z.vs) / 100);
const betragVon = z => z.art === 'arbeit' ? 0 : mengeVon(z) * preisNetto(z);
const stdProEinh = z => Object.values(z.zeiten || {}).reduce((s, v) => s + zahl(v), 0);
// Arbeit mit eigenem Ansatz (z. B. Welcome Desk: AVOR 134 / 122, Montage inkl. Lehrling 161): Kosten = Stunden × Ansatz statt × Satz der Kostenstelle
const hatAnsatz = z => z.art === 'arbeit' && z.ansatz !== '' && z.ansatz != null && isFinite(parseFloat(String(z.ansatz).replace(',', '.')));
const arbeitKosten = (z, E) => Object.entries(z.zeiten || {}).reduce((sum, [x, v]) => sum + mengeVon(z) * zahl(v) * (hatAnsatz(z) ? zahl(z.ansatz) : zahl(E.saetze[x])), 0);
function rechne(k, E){
  E = E || einstFuer(k);
  const s = {lager:0, auftrag:0, dritte:0, transport:0, preis:0}, h = Object.fromEntries(KST.map(([x]) => [x, 0])), fert = Object.fromEntries(KST.map(([x]) => [x, 0]));
  for (const z of k.zeilen || []) {
    const m = mengeVon(z);
    if (z.art in s) s[z.art] += betragVon(z);
    for (const [x, v] of Object.entries(z.zeiten || {})) if (x in h) { h[x] += m * zahl(v); fert[x] += m * zahl(v) * (hatAnsatz(z) ? zahl(z.ansatz) : zahl(E.saetze[x])); }
  }
  for (const [x, v] of Object.entries(k.ruest || {})) if (x in h) { h[x] += zahl(v); fert[x] += zahl(v) * zahl(E.saetze[x]); }
  const mgkA = s.auftrag * E.mgkA / 100, mgkL = s.lager * E.mgkL / 100, material = s.auftrag + mgkA + s.lager + mgkL;
  const fertTot = Object.values(fert).reduce((a, b) => a + b, 0);
  const stunden = Object.values(h).reduce((a, b) => a + b, 0), hk = material + fertTot;
  const vvgk = hk * E.vvgk / 100, sk = hk + vvgk, rg = sk * E.rg / 100, vp = r05(sk + rg);
  const sokBasis = r05(s.dritte + s.transport), sokZ = r05(sokBasis * E.sok / 100), sok = r05(sokBasis + sokZ), fix = r05(s.preis);
  const netto = r05(vp + sok + fix), mwst = r05(netto * E.mwst / 100), brutto = r05(netto + mwst);
  const plan = {avor:0, prod:0, mont:0}; for (const [x, , art] of KST) plan[art] += h[x];
  const stk = Math.max(1, zahl(k.stueck) || 1), b = zahl((k.mass || {}).b) / 1000, hh = zahl((k.mass || {}).h) / 1000;
  // Vergleich mit der Offerte (wie Kalkulation Welcome Desk: Einnahmen brutto − Rabatt − Bauabzüge, Gewinn gegenüber Selbstkosten)
  const o = k.offerte || {}, ob = zahl(o.brutto), ein = ob * (1 - zahl(o.rabatt) / 100) * (1 - zahl(o.abzug) / 100), kosten = sk + sokBasis + fix;
  const off = ob ? {brutto:ob, netto:ein, kosten, gewinn:ein - kosten, pct:ein ? (ein - kosten) / ein * 100 : 0} : null;
  return {s, h, mgkA, mgkL, material, fert, fertTot, stunden, hk, vvgk, sk, rg, vp, sokBasis, sokZ, sok, fix, netto, mwst, brutto, plan, E, off,
    kz:{proStk:netto / stk, umsatzH:stunden ? netto / stunden : 0, wertschH:stunden ? (netto - s.auftrag - s.lager) / stunden : 0,
      proM1:b ? netto / b : 0, proM2:b && hh ? netto / (b * hh) : 0, hProStk:stunden / stk}};
}

// ---------- Speichern ----------
function mischen(a, b){
  const m = {v:1, einst:null, bausteine:{}, kalk:{}};
  const e = [a && a.einst, b && b.einst].filter(Boolean).sort((x, y) => String(x.zeit || '').localeCompare(String(y.zeit || '')));
  m.einst = e.length ? JSON.parse(JSON.stringify(e[e.length - 1])) : null;
  for (const k of ['bausteine', 'kalk']) for (const q of [a, b]) for (const [id, x] of Object.entries((q && q[k]) || {})) {
    const y = m[k][id]; if (!y || String(x.zeit || '') > String(y.zeit || '')) m[k][id] = JSON.parse(JSON.stringify(x));
  }
  return m;
}
let speichertGerade = null, nochmal = null, spaeter = null;
function lokal(){ ls.set('beta-kalkulation', JSON.stringify(K)); }
async function speichern(nachricht){
  lokal();
  if (!H.repoBereit()) { toast('Nur auf diesem Gerät gespeichert – Gerät unter Verwaltung → Gerät freischalten.'); return; }
  if (speichertGerade) { nochmal = nachricht; return; }
  speichertGerade = (async () => {
    try { const r = await H.kontrolleSchreiben(PFAD, K, mischen, nachricht); K = mischen(r, K); lokal(); }
    catch(e){ toast('Speichern im Repo fehlgeschlagen: ' + e.message); }
  })();
  await speichertGerade; speichertGerade = null;
  if (nochmal) { const n = nochmal; nochmal = null; await speichern(n); }
}
// Eingaben im Editor: lokal sofort, Repo 1,5 s nach der letzten Änderung
function spaeterSpeichern(k){ k.zeit = jetztIso(); lokal(); clearTimeout(spaeter); spaeter = setTimeout(() => speichern(`Kalkulation ${k.nr}: geändert`), 1500); }
addEventListener('pagehide', () => { if (spaeter) { clearTimeout(spaeter); spaeter = null; lokal(); } });
async function laden(){
  const f = await W().holeKontrolle(PFAD);
  if (f.d) { K = mischen(f.d, K); lokal(); }
}

// ---------- Liste ----------
function naechsteNr(){
  const j = String(new Date().getFullYear()).slice(2), re = new RegExp('^K' + j + '-(\\d+)$');
  const max = kalks().reduce((m, k) => { const x = re.exec(k.nr || ''); return x ? Math.max(m, +x[1]) : m; }, 0);
  return `K${j}-${String(max + 1).padStart(3, '0')}`;
}
const auftragText = nr => { if (!nr) return ''; const a = H.auftraege().find(x => x.nr === nr); return `${nr}${a && a.titel ? ' ' + a.titel : ''}`; };
function seiteListe(){
  const E = einst(), q = F.q.toLowerCase();
  const l = kalks().filter(k => !F.status || k.status === F.status).sort((x, y) => String(y.nr).localeCompare(String(x.nr), 'de', {numeric:true}));
  const rechts = `<a class="knopf leer" href="#/kalkulation/bausteine">Bausteine</a><a class="knopf leer" href="#/kalkulation/ansaetze">Ansätze</a>${darf() ? '<button class="knopf" type="button" data-a="kk-neu">+ Kalkulation</button>' : ''}`;
  $('#b-app').innerHTML = `<div class="bw">${H.seitenkopf('Vorkalkulation', 'Kalkulation', `<div class="zeile" style="flex-wrap:wrap">${rechts}</div>`)}
  ${H.keinRepoHinweis()}${!K.einst ? '<div class="hilfebox warn">Es gelten noch Beispiel-Ansätze (Stundensätze, Zuschläge). Bitte unter «Ansätze» eure Werte eintragen.</div>' : ''}
  <div class="zwischen" style="margin-bottom:14px;gap:10px;flex-wrap:wrap"><div class="filter">${[['', 'Alle'], ...STATUS.map(s => [s, s])].map(([v, t]) => `<button type="button" class="${F.status === v ? 'an' : ''}" data-a="kk-status-filter" data-wert="${esc(v)}">${t}</button>`).join('')}</div>
    <input class="eingabe suche" type="search" placeholder="Nr., Objekt, Kunde suchen" data-kk="q" value="${esc(F.q)}" aria-label="Kalkulationen suchen"></div>
  ${l.length ? `<div class="tw"><table class="tabelle mkarten" id="kk-liste"><thead><tr><th>Nr.</th><th>Objekt / Kunde</th><th>Auftrag</th><th>Status</th><th class="re">Netto CHF</th><th>Geändert</th><th></th></tr></thead><tbody>
    ${l.map(k => { const r = rechne(k), txt = `${k.nr} ${k.titel || ''} ${k.kunde || ''} ${k.auftrag || ''}`.toLowerCase();
      return `<tr class="klickbar" data-href="#/kalkulation/${esc(encodeURIComponent(k.id))}" data-kk-text="${esc(txt)}"${q && !txt.includes(q) ? ' hidden' : ''}><td class="tnr">${esc(k.nr)}</td>
      <td class="m-haupt">${esc(k.titel || '–')}<div class="sehrklein matt">${esc(k.kunde || '')}</div></td><td>${k.auftrag ? `<a href="#/auftrag/${esc(encodeURIComponent(k.auftrag))}">${esc(auftragText(k.auftrag))}</a>` : '<span class="matt">–</span>'}</td>
      <td><span class="bchip ${k.status === 'Bestellt' ? 'gut' : k.status === 'Abgelehnt' ? 'fehler' : ''}">${esc(k.status || 'Entwurf')}</span></td><td class="re">${chf(r.netto)}${r.off ? `<div class="sehrklein matt">Offerte ${chf(r.off.brutto)} · Gewinn ${std(r.off.pct)} %</div>` : ''}</td><td class="sehrklein">${esc(kurz(k.zeit))}</td><td class="re matt">→</td></tr>`; }).join('')}
  </tbody></table></div>` : `<div class="leerhinweis">Noch keine Kalkulation. ${darf() ? 'Oben «+ Kalkulation».' : ''}</div>`}
  <p class="klein matt" style="margin-top:14px">Gerechnet wie die Vorlage «Vorkalkulation V06-06»: Material + MGK, Stunden je Kostenstelle × Stundensatz, VVGK, Risiko + Gewinn, Sonderkosten, MWST (auf 5 Rappen gerundet). Die Offerte selbst entsteht im ERP.</p></div>`;
}

// ---------- Editor ----------
function zeileHtml(z, i){
  const m = mengeVon(z), dims = z.einheit === 'm2' || z.einheit === 'm1' || z.einheit === 'm3', ausMass = mengeAusMass(z), arbeit = z.art === 'arbeit';
  const inp = (f, w, ph) => `<input class="eingabe kk-in" data-kk-z="${i}" data-f="${f}" value="${esc(fz(z[f]))}" inputmode="decimal" style="width:${w}px" ${ph ? `placeholder="${ph}"` : ''} aria-label="${f}">`;
  return `<tr data-kk-zeile="${i}"><td class="m-haupt"><input class="eingabe kk-name" data-kk-z="${i}" data-f="name" value="${esc(z.name || '')}" aria-label="Bezeichnung">${z.kurz ? `<div class="sehrklein matt">${esc(z.kurz)}</div>` : ''}</td>
    <td>${inp('st', 46, '1')}</td>
    <td class="kk-mass">${dims ? `${inp('l', 58, 'L')}${z.einheit !== 'm1' ? inp('b', 58, 'B') : ''}${z.einheit === 'm3' ? inp('d', 46, 'D') : ''}` : ''}</td>
    <td class="re" style="white-space:nowrap" data-kk-mcell="${i}">${mengeZelle(z, i)}</td>
    <td class="re" style="white-space:nowrap">${arbeit ? `<select class="eingabe kk-regie" data-kk-regie="${i}" aria-label="Regieansatz" title="Regieansatz wählen (${esc(SATZ_ART[satzArt(aktuelleKalk())])})"><option value="">Satz …</option>${einst().regie.map(r => `<option value="${esc(r.id)}" ${r.id === z.regie ? 'selected' : ''}>${esc(r.name)} · ${std(zahl(r[satzArt(aktuelleKalk())]))}</option>`).join('')}</select> <input class="eingabe kk-in" data-kk-z="${i}" data-f="ansatz" value="${esc(fz(z.ansatz))}" inputmode="decimal" style="width:70px" placeholder="${esc(std(zahl(einstFuer(aktuelleKalk()).saetze[Object.keys(z.zeiten || {})[0]])))}" title="Ansatz CHF/h (leer = Satz der Kostenstelle)" aria-label="Ansatz">` : inp('preis', 70)}</td>
    <td class="re">${arbeit || z.art === 'preis' ? '' : inp('vs', 42)}</td>
    <td class="re"><b data-kk-betrag="${i}">${arbeit ? chf(arbeitKosten(z, einstFuer(aktuelleKalk()))) : chf(betragVon(z))}</b></td>
    <td class="re"><button type="button" class="textknopf" data-a="kk-zeiten" data-i="${i}" title="Stunden je Einheit und Kostenstelle">${stdProEinh(z) ? std(stdProEinh(z)) + ' h' : 'Std.'}</button><div class="sehrklein matt" data-kk-std="${i}">${stdProEinh(z) ? '= ' + std(m * stdProEinh(z)) + ' h' : ''}</div></td>
    <td><button type="button" class="textknopf" data-a="kk-zeile-weg" data-i="${i}" aria-label="Zeile entfernen">✕</button></td></tr>`;
}
function mengeZelle(z, i){
  const m = mengeVon(z), e = `<span class="sehrklein matt">${EINH_TEXT[z.einheit] || esc(z.einheit)}</span>`;
  return mengeAusMass(z) ? `<span data-kk-menge="${i}">${std(m)}</span> ${e}`
    : `<input class="eingabe kk-in" data-kk-z="${i}" data-f="menge" value="${esc(fz(z.menge))}" inputmode="decimal" style="width:62px" placeholder="${std(m)}" aria-label="menge"> ${e}`;
}
function zeilenHtml(k){
  const z = k.zeilen || [];
  return ART_REIHE.map(art => { const idx = z.map((x, i) => [x, i]).filter(([x]) => x.art === art); if (!idx.length) return '';
    return `<tr class="b-trenner"><td colspan="9"><b>${ARTEN[art].t}</b> <span class="sehrklein matt">${ARTEN[art].d}</span></td></tr>${idx.map(([x, i]) => zeileHtml(x, i)).join('')}`; }).join('');
}
function bausteinPanel(){
  const q = F.bq.toLowerCase(), g = {};
  for (const b of aktiveBausteine()) (g[b.gruppe || 'Weitere'] = g[b.gruppe || 'Weitere'] || []).push(b);
  const gruppen = Object.keys(g).sort((a, b) => a.localeCompare(b, 'de'));
  return `<div class="kk-panel"><div class="zwischen"><h3 style="margin:0">Bausteine</h3><a class="klein" href="#/kalkulation/bausteine">verwalten</a></div>
    <input class="eingabe suche" type="search" placeholder="Baustein suchen" data-kk="bq" value="${esc(F.bq)}" aria-label="Baustein suchen" style="width:100%;margin:8px 0">
    <div id="kk-bausteine">${gruppen.map(gr => `<details data-kk-gruppe ${F.offen[gr] || q ? 'open' : ''}${q && !g[gr].some(b => `${b.name} ${b.kurz} ${b.gruppe}`.toLowerCase().includes(q)) ? ' hidden' : ''} data-name="${esc(gr)}"><summary>${esc(gr)} <span class="matt sehrklein">(${g[gr].length})</span></summary>
      ${g[gr].sort((a, b) => a.name.localeCompare(b.name, 'de', {numeric:true})).map(b => { const t = `${b.name} ${b.kurz} ${b.gruppe}`.toLowerCase();
        return `<button type="button" class="kk-bst" data-a="kk-einfuegen" data-id="${esc(b.id)}" data-kk-btext="${esc(t)}"${q && !t.includes(q) ? ' hidden' : ''} title="Einfügen">
        <span>${esc(b.name)}</span><span class="sehrklein ${b.art !== 'arbeit' && !zahl(b.preis) ? 't-pruefen' : 'matt'}">${b.art === 'arbeit' ? esc(KST_NAME[Object.keys(b.zeiten || {})[0]] || 'h') : zahl(b.preis) ? chf(zahl(b.preis)) + ' / ' + (EINH_TEXT[b.einheit] || b.einheit) : 'Preis fehlt'}</span></button>`; }).join('')}</details>`).join('')}</div>
    <button type="button" class="knopf klein leer" data-a="kk-frei" style="margin-top:10px">+ Freie Zeile</button></div>`;
}
// ---------- Nachkalkulation (13.12., Wunsch Mathias): Ist-Stunden aus der Zeiterfassung × Ansatz + Ist-Material (Rechnungen) gegen Soll ----------
const ART_PLAN = {avor:'AVOR', prod:'Produktion', mont:'Montage'};
const ART_SATZ = {avor:'avor', prod:'bank', mont:'mont'};      // Ansatz, falls die Kalkulation für diesen Bereich keine Stunden hat
const istMaterial = k => ((k.ist || {}).material || []).filter(x => x && !x.weg);
function nachRechnen(k){
  const r = rechne(k), E = r.E, fn = H.daten && H.daten('zeitIst'), ist = k.auftrag && fn ? fn(k.auftrag) : null;
  const soll = {}, istA = {};
  for (const a of Object.keys(ART_PLAN)) {
    const hS = r.plan[a], cS = KST.filter(x => x[2] === a).reduce((s, [x]) => s + r.fert[x], 0), satz = hS ? cS / hS : zahl(E.saetze[ART_SATZ[a]]);
    soll[a] = {h:hS, c:cS}; istA[a] = {h:ist ? ist[a] : 0, c:(ist ? ist[a] : 0) * satz, satz};
  }
  const matSollRoh = r.s.auftrag + r.s.lager, matIstRoh = istMaterial(k).reduce((s, x) => s + zahl(x.betrag), 0);
  const faktor = matSollRoh ? r.material / matSollRoh : 1 + E.mgkA / 100, matIst = matIstRoh * faktor;
  const hkIst = matIst + Object.values(istA).reduce((s, x) => s + x.c, 0), skIst = hkIst * (1 + E.vvgk / 100) + r.sokBasis + r.fix;
  const skSoll = r.sk + r.sokBasis + r.fix, erloes = r.off ? r.off.netto : r.netto;
  return {r, ist, soll, istA, matSollRoh, matIstRoh, matSoll:r.material, matIst, hkSoll:r.hk, hkIst, skSoll, skIst, erloes,
    gewinnSoll:erloes - skSoll, gewinnIst:erloes - skIst, intern:ist ? ist.intern : 0};
}
function nachHtml(k){
  if (!k.auftrag) return '<p class="klein matt" style="margin:0">Für die Nachkalkulation unter «Angaben» einen Auftrag wählen – dann kommen die Ist-Stunden aus der Zeiterfassung.</p>';
  const n = nachRechnen(k), d = (a, b) => { const x = b - a; return `<span class="${x > 0.005 ? 't-fehler' : x < -0.005 ? 't-gut' : 'matt'}">${x > 0 ? '+' : ''}${chf(x)}</span>`; };
  const dh = (a, b) => { const x = b - a; return `<span class="${x > 0.005 ? 't-fehler' : x < -0.005 ? 't-gut' : 'matt'}">${x > 0 ? '+' : ''}${std(x)}</span>`; };
  const pct = (g, e) => e ? ` <span class="sehrklein">${std(g / e * 100)} %</span>` : '';
  return `<div class="tw"><table class="tabelle kk-nach"><thead><tr><th></th><th class="re">Soll h</th><th class="re">Ist h</th><th class="re">±</th><th class="re">Soll CHF</th><th class="re">Ist CHF</th><th class="re">±</th></tr></thead><tbody>
    ${Object.entries(ART_PLAN).map(([a, t]) => `<tr><td>${t}</td><td class="re">${std(n.soll[a].h)}</td><td class="re">${std(n.istA[a].h)}</td><td class="re">${dh(n.soll[a].h, n.istA[a].h)}</td>
      <td class="re">${chf(n.soll[a].c)}</td><td class="re">${chf(n.istA[a].c)}</td><td class="re">${d(n.soll[a].c, n.istA[a].c)}</td></tr>`).join('')}
    <tr><td>Material inkl. MGK</td><td></td><td></td><td></td><td class="re">${chf(n.matSoll)}</td><td class="re">${chf(n.matIst)}</td><td class="re">${d(n.matSoll, n.matIst)}</td></tr>
    <tr class="kk-sum"><td><b>Herstellkosten</b></td><td class="re">${std(n.r.stunden)}</td><td class="re">${std(Object.values(n.istA).reduce((s, x) => s + x.h, 0))}</td><td></td><td class="re"><b>${chf(n.hkSoll)}</b></td><td class="re"><b>${chf(n.hkIst)}</b></td><td class="re">${d(n.hkSoll, n.hkIst)}</td></tr>
    <tr><td>Selbstkosten <span class="sehrklein matt">+ VVGK, Sonderkosten, Fertigpreise</span></td><td></td><td></td><td></td><td class="re">${chf(n.skSoll)}</td><td class="re">${chf(n.skIst)}</td><td class="re">${d(n.skSoll, n.skIst)}</td></tr>
    <tr><td>${n.r.off ? 'Einnahmen netto (Offerte)' : 'Verkaufspreis netto'}</td><td></td><td></td><td></td><td class="re">${chf(n.erloes)}</td><td class="re">${chf(n.erloes)}</td><td></td></tr>
    <tr class="kk-total"><td><b>Gewinn</b></td><td></td><td></td><td></td><td class="re"><b>${chf(n.gewinnSoll)}</b>${pct(n.gewinnSoll, n.erloes)}</td><td class="re"><b class="${n.gewinnIst < 0 ? 't-fehler' : ''}">${chf(n.gewinnIst)}</b>${pct(n.gewinnIst, n.erloes)}</td><td class="re">${d(n.gewinnIst, n.gewinnSoll)}</td></tr>
  </tbody></table></div>
  <p class="sehrklein matt" style="margin:6px 0 0">Ist-Stunden aus der Zeiterfassung (Auftrag ${esc(k.auftrag)}) × Ansatz der Kalkulation je Bereich${n.intern ? ` · ${std(n.intern)} h intern nicht gerechnet` : ''}. Ist-Material = Rechnungen unten (+ gleicher MGK wie kalkuliert).</p>`;
}
function istMaterialHtml(k){
  const l = istMaterial(k), ed = darf();
  return `<p class="klein" style="margin:12px 0 4px"><b>Ist-Material (Rechnungen)</b> <span class="matt" data-kk-istsum>${chf(l.reduce((s, x) => s + zahl(x.betrag), 0))} CHF</span></p>
    ${l.length ? `<div class="tw"><table class="tabelle kk-ist"><tbody>${l.map(x => `<tr><td><input class="eingabe" data-kk-ist="${esc(x.id)}" data-f="datum" value="${esc(x.datum || '')}" placeholder="Datum" style="width:96px" ${ed ? '' : 'disabled'}></td>
      <td><input class="eingabe" data-kk-ist="${esc(x.id)}" data-f="text" value="${esc(x.text || '')}" placeholder="Lieferant / was" style="width:100%" ${ed ? '' : 'disabled'}></td>
      <td class="re"><input class="eingabe" data-kk-ist="${esc(x.id)}" data-f="betrag" value="${esc(fz(x.betrag))}" inputmode="decimal" placeholder="CHF" style="width:96px" ${ed ? '' : 'disabled'}></td>
      <td>${ed ? `<button class="textknopf" type="button" data-a="kk-ist-weg" data-id="${esc(x.id)}" aria-label="Entfernen">✕</button>` : ''}</td></tr>`).join('')}</tbody></table></div>` : ''}
    ${ed ? '<button class="knopf klein leer" type="button" data-a="kk-ist-neu">+ Rechnung</button>' : ''}`;
}
function ergebnisHtml(k){
  const r = rechne(k), E = r.E, z = (t, w, cls) => `<tr class="${cls || ''}"><td>${t}</td><td class="re">${w}</td></tr>`;
  const plan = `AVOR ${std(r.plan.avor)} h · Produktion ${std(r.plan.prod)} h · Montage ${std(r.plan.mont)} h`;
  return `<table class="tabelle kk-erg"><tbody>
    ${z(`Material auftragsbedingt`, chf(r.s.auftrag))}${z(`MGK ${std(E.mgkA)} %`, chf(r.mgkA))}${z('Material ab Lager', chf(r.s.lager))}${z(`MGK ${std(E.mgkL)} %`, chf(r.mgkL))}
    ${z('<b>Materialkosten</b>', '<b>' + chf(r.material) + '</b>', 'kk-sum')}
    ${KST.filter(([x]) => r.h[x]).map(([x, n]) => z(`${esc(n)} <span class="sehrklein matt">${std(r.h[x])} h × ${chf(r.fert[x] / r.h[x])}</span>`, chf(r.fert[x]))).join('') || z('<span class="matt">noch keine Stunden</span>', '')}
    ${z(`<b>Fertigungskosten</b> <span class="sehrklein matt">${std(r.stunden)} h</span>`, '<b>' + chf(r.fertTot) + '</b>', 'kk-sum')}
    ${z('<b>Herstellkosten</b>', '<b>' + chf(r.hk) + '</b>', 'kk-sum')}${z(`VVGK ${std(E.vvgk)} %`, chf(r.vvgk))}${z('Selbstkosten', chf(r.sk))}${z(`Risiko + Gewinn ${std(E.rg)} %`, chf(r.rg))}
    ${z('<b>Verkaufspreis ohne Sonderkosten</b>', '<b>' + chf(r.vp) + '</b>', 'kk-sum')}
    ${r.sokBasis ? z(`Sonderkosten ${chf(r.sokBasis)} + Zuschlag ${std(E.sok)} %`, chf(r.sok)) : ''}${r.fix ? z('Fertigpreise', chf(r.fix)) : ''}
    ${z('<b>Verkaufspreis netto</b>', '<b>' + chf(r.netto) + '</b>', 'kk-total')}${z(`MWST ${std(E.mwst)} %`, chf(r.mwst))}${z('<b>Verkaufspreis inkl. MWST</b>', '<b>' + chf(r.brutto) + '</b>', 'kk-sum')}
    ${r.off ? `${z('<b>Offerte</b> (Einnahmen brutto)', chf(r.off.brutto), 'kk-sum')}${z(`Einnahmen netto <span class="sehrklein matt">− ${std(zahl(k.offerte.rabatt))} % Rabatt − ${std(zahl(k.offerte.abzug))} % Bauabzüge</span>`, chf(r.off.netto))}
      ${z('Kosten (Selbstkosten + Sonderkosten + Fertigpreise)', chf(r.off.kosten))}${z(`<b>Gewinn</b> <span class="sehrklein ${r.off.gewinn < 0 ? 't-fehler' : 't-gut'}">${std(r.off.pct)} %</span>`, `<b class="${r.off.gewinn < 0 ? 't-fehler' : ''}">${chf(r.off.gewinn)}</b>`, 'kk-total')}` : ''}
  </tbody></table>
  <div class="kk-kz sehrklein">${zahl(k.stueck) > 1 ? `<span>pro Stück <b>${chf(r.kz.proStk)}</b></span>` : ''}<span>Umsatz / h <b>${chf(r.kz.umsatzH)}</b></span><span>Wertschöpfung / h <b>${chf(r.kz.wertschH)}</b></span>
    ${r.kz.proM1 ? `<span>CHF / m <b>${chf(r.kz.proM1)}</b></span>` : ''}${r.kz.proM2 ? `<span>CHF / m² <b>${chf(r.kz.proM2)}</b></span>` : ''}</div>
  <p class="klein" style="margin:10px 0 0">Stunden für die Planung: <b>${plan}</b>${k.planung ? `<br><span class="sehrklein t-gut">In die Planung übernommen ${esc(kurz(k.planung.zeit))}${k.planung.nr ? ' (Auftrag ' + esc(k.planung.nr) + ')' : ''}</span>` : ''}</p>`;
}
function seiteEditor(id){
  const k = (K.kalk || {})[id];
  if (!k || k.weg) { $('#b-app').innerHTML = `<div class="bw">${H.seitenkopf('Kalkulation', 'Nicht gefunden', '<a class="knopf leer" href="#/kalkulation">Zur Liste</a>')}</div>`; return; }
  const auftr = H.auftraege().filter(a => !a.archiv || a.nr === k.auftrag).sort((p, q) => String(q.nr).localeCompare(String(p.nr), 'de', {numeric:true}));
  const kopfFeld = (f, t, w, extra) => `<label class="feld"${w ? ` style="max-width:${w}px"` : ''}><span>${t}</span><input class="eingabe" data-kk-k="${f}" value="${esc(fz(k[f]))}" ${extra || ''}></label>`;
  const m = k.mass || {};
  $('#b-app').innerHTML = `<div class="bw kk">${H.seitenkopf('Kalkulation', esc(k.nr) + (k.titel ? ' · ' + esc(k.titel) : ''),
    `<div class="zeile" style="flex-wrap:wrap"><button class="knopf leer" type="button" data-a="kk-druck">Drucken / PDF</button>${darf() ? `<button class="knopf leer" type="button" data-a="kk-planung">Stunden → Planung</button>
     <button class="knopf leer" type="button" data-a="kk-kopie">Kopieren</button><button class="textknopf" type="button" data-a="kk-weg">Löschen</button>` : ''}</div>`,
    '<a href="#/kalkulation">Kalkulation</a> / ' + esc(k.nr))}
  ${H.keinRepoHinweis()}
  <details class="karte kk-kopf" ${k.zeilen && k.zeilen.length ? '' : 'open'}><summary><b>Angaben</b> <span class="klein matt">${esc([k.kunde, k.artArbeit, k.auftrag ? 'Auftrag ' + k.auftrag : '', k.status].filter(Boolean).join(' · '))}</span></summary>
    <div class="raster r4" style="margin-top:10px">${kopfFeld('nr', 'Offert-Nr.', 0, 'required')}${kopfFeld('titel', 'Objekt')}${kopfFeld('kunde', 'Kunde', 0, 'list="kk-adr"')}<datalist id="kk-adr">${(H.daten && H.daten('adressen') ? H.daten('adressen')() : []).filter(a => a.art === 'kunde').map(a => `<option value="${esc(a.titel)}">`).join('')}</datalist>${kopfFeld('artArbeit', 'Art der Arbeit', 0, 'placeholder="z. B. furniert"')}</div>
    <div class="raster r4">${kopfFeld('stueck', 'Stück / Serie', 0, 'inputmode="decimal"')}
      <label class="feld"><span>Ausmass B × H × T (mm)</span><span class="zeile">${['b', 'h', 't'].map(x => `<input class="eingabe" data-kk-mass="${x}" value="${esc(fz(m[x]))}" inputmode="decimal" style="width:70px" aria-label="${x}">`).join(' × ')}</span></label>
      ${kopfFeld('sachb', 'Sachbearbeiter')}
      <label class="feld"><span>Regieansätze</span><select class="eingabe" data-kk-satzart>${Object.entries(SATZ_ART).map(([v, t]) => `<option value="${v}" ${v === satzArt(k) ? 'selected' : ''}>${t}</option>`).join('')}</select></label>
      <label class="feld"><span>Status</span><select class="eingabe" data-kk-k="status">${STATUS.map(s => `<option ${s === (k.status || 'Entwurf') ? 'selected' : ''}>${s}</option>`).join('')}</select></label></div>
    <div class="raster r2"><label class="feld"><span>Auftrag (optional, für Planung und Auftragsseite)</span><select class="eingabe" data-kk-k="auftrag"><option value="">– noch keiner –</option>${auftr.map(a => `<option value="${esc(a.nr)}" ${a.nr === k.auftrag ? 'selected' : ''}>${esc(a.nr)}${a.titel ? ' ' + esc(a.titel) : ''}</option>`).join('')}</select></label>
      <label class="feld"><span>Notiz</span><input class="eingabe" data-kk-k="notiz" value="${esc(k.notiz || '')}"></label></div>
    <p class="klein" style="margin:6px 0 4px"><b>Zuschläge für diese Kalkulation</b> <span class="matt">(leer = Ansatz unter «Ansätze»)</span></p>
    <div class="raster r3">${ZU_FELDER.map(([f, t]) => `<label class="feld"><span>${t}</span><input class="eingabe" data-kk-zu="${f}" value="${esc(fz((k.zuschl || {})[f]))}" placeholder="${esc(std(einst()[f]))}" inputmode="decimal"></label>`).join('')}</div></details>
  <div class="kk-layout">${darf() ? bausteinPanel() : ''}
    <div class="kk-haupt"><div class="karte"><h3 style="margin-top:0">Positionen der Kalkulation</h3>
      ${(k.zeilen || []).length ? `<div class="tw"><table class="tabelle kk-tab"><thead><tr><th>Bezeichnung</th><th>St.</th><th>L / B / D mm</th><th class="re">Menge</th><th class="re">Preis CHF</th><th class="re">VS %</th><th class="re">Betrag</th><th class="re">Std.</th><th></th></tr></thead>
        <tbody>${zeilenHtml(k)}</tbody></table></div>` : `<div class="leerhinweis">${darf() ? 'Links einen Baustein antippen, um ihn einzufügen.' : 'Noch keine Positionen.'}</div>`}
      <details class="kk-ruest" style="margin-top:12px"><summary class="klein"><b>Zusätzliche Rüstzeiten</b> <span class="matt">${std(Object.values(k.ruest || {}).reduce((s, v) => s + zahl(v), 0))} h</span></summary>
        <div class="raster r3" style="margin-top:8px">${KST.map(([x, n]) => `<label class="feld"><span>${esc(n)} (h)</span><input class="eingabe" data-kk-ruest="${x}" value="${esc(fz((k.ruest || {})[x]))}" inputmode="decimal"></label>`).join('')}</div></details></div>
      <div class="karte"><h3 style="margin-top:0">Ergebnis</h3><div id="kk-erg">${ergebnisHtml(k)}</div>
        <details class="kk-off" style="margin-top:12px" ${zahl((k.offerte || {}).brutto) ? 'open' : ''}><summary class="klein"><b>Vergleich mit der Offerte</b> <span class="matt">(Preis aus dem ERP, Rabatt, Bauabzüge → Gewinn)</span></summary>
          <div class="raster r3" style="margin-top:8px">${[['brutto', 'Offerte / Einnahmen brutto CHF'], ['rabatt', 'Rabatt %'], ['abzug', 'Bauabzüge %']].map(([f, t]) => `<label class="feld"><span>${t}</span><input class="eingabe" data-kk-off="${f}" value="${esc(fz((k.offerte || {})[f]))}" inputmode="decimal"></label>`).join('')}</div></details></div>
      <div class="karte"><h3 style="margin-top:0">Nachkalkulation</h3><div id="kk-nach">${nachHtml(k)}</div>${k.auftrag ? istMaterialHtml(k) : ''}</div></div></div>
  <p class="sehrklein matt">Erstellt ${esc(kurz(k.erstellt))}${k.von ? ' von ' + esc(k.von) : ''} · geändert ${esc(kurz(k.zeit))} · Preise der Zeilen sind beim Einfügen kopiert (Änderungen am Baustein ändern diese Kalkulation nicht).</p></div>`;
}
// nur Zahlen nachführen (Fokus bleibt im Feld)
function nachfuehren(k){
  (k.zeilen || []).forEach((z, i) => {
    const b = $(`[data-kk-betrag="${i}"]`); if (b) b.textContent = z.art === 'arbeit' ? chf(arbeitKosten(z, einstFuer(k))) : chf(betragVon(z));
    const m = $(`[data-kk-menge="${i}"]`); if (m) m.textContent = std(mengeVon(z));
    const c = $(`[data-kk-mcell="${i}"]`);   // Menge-Feld ↔ berechnete Menge umschalten, ohne die Zeile neu zu zeichnen
    if (c && !c.contains(document.activeElement) && !!$('input', c) === !!mengeAusMass(z)) c.innerHTML = mengeZelle(z, i);
    const s = $(`[data-kk-std="${i}"]`); if (s) s.textContent = stdProEinh(z) ? '= ' + std(mengeVon(z) * stdProEinh(z)) + ' h' : '';
  });
  const e = $('#kk-erg'); if (e) e.innerHTML = ergebnisHtml(k);
  const n = $('#kk-nach'); if (n) n.innerHTML = nachHtml(k);
  const is = $('[data-kk-istsum]'); if (is) is.textContent = chf(istMaterial(k).reduce((s, x) => s + zahl(x.betrag), 0)) + ' CHF';
}
const aktuelleKalk = () => { const r = H.aktuell(); return r.name === 'kalkulation' && r.args[0] ? (K.kalk || {})[decodeURIComponent(r.args[0])] : null; };
function zeileAusBaustein(b){
  return {id:neueId(), bst:b.id, art:b.art, name:b.name, kurz:b.kurz || '', einheit:b.einheit, st:'1', l:'', b:'', d:'', menge:'', preis:fz(b.preis), rabatt:fz(b.rabatt || 0), vs:fz(b.vs || 0), zeiten:Object.assign({}, b.zeiten || {})};
}
function zeitenFenster(k, i){
  const z = k.zeilen[i]; if (!z) return;
  modal(`<h3>Stunden je ${EINH_TEXT[z.einheit] || esc(z.einheit)}</h3><p class="klein matt">${esc(z.name)} – Stunden pro Einheit je Kostenstelle. Menge ${std(mengeVon(z))} ${EINH_TEXT[z.einheit] || ''}.</p>
    <form data-form="kk-zeiten" data-i="${i}"><div class="raster r3">${KST.map(([x, n]) => `<label class="feld"><span>${esc(n)}</span><input class="eingabe" name="${x}" value="${esc(fz((z.zeiten || {})[x]))}" inputmode="decimal"></label>`).join('')}</div>
    <div class="modal-fuss"><button class="knopf" type="submit">Übernehmen</button><button class="knopf leer" type="button" data-a="zu">Abbrechen</button></div></form>`);
}

// ---------- Bausteine verwalten ----------
function seiteBausteine(){
  const q = F.bq.toLowerCase(), alle = aktiveBausteine(), gr = [...new Set(alle.map(b => b.gruppe || 'Weitere'))].sort((a, b) => a.localeCompare(b, 'de'));
  const l = alle.filter(b => !F.bgruppe || (b.gruppe || 'Weitere') === F.bgruppe).sort((a, b) => (a.gruppe || '').localeCompare(b.gruppe || '', 'de') || a.name.localeCompare(b.name, 'de', {numeric:true}));
  const ohnePreis = alle.filter(b => b.art !== 'arbeit' && !zahl(b.preis)).length;
  $('#b-app').innerHTML = `<div class="bw">${H.seitenkopf('Kalkulation', 'Standardbausteine', darf() ? '<button class="knopf" type="button" data-a="kk-bst-neu">+ Baustein</button>' : '', '<a href="#/kalkulation">Kalkulation</a> / Bausteine')}
  ${ohnePreis ? `<div class="hilfebox">${ohnePreis} Bausteine haben noch keinen Preis (aus dem Materialstamm der Vorlage, dort leer) – antippen und ergänzen.</div>` : ''}
  <div class="zwischen" style="margin-bottom:14px;gap:10px;flex-wrap:wrap"><select class="eingabe" data-kk="bgruppe" aria-label="Gruppe"><option value="">Alle Gruppen</option>${gr.map(g => `<option ${g === F.bgruppe ? 'selected' : ''}>${esc(g)}</option>`).join('')}</select>
    <input class="eingabe suche" type="search" placeholder="Baustein suchen" data-kk="bq" value="${esc(F.bq)}" aria-label="Baustein suchen"></div>
  <div class="tw"><table class="tabelle mkarten" id="kk-bliste"><thead><tr><th>Baustein</th><th>Gruppe</th><th>Bereich</th><th class="re">Preis</th><th class="re">VS %</th><th class="re">Std. / Einh.</th></tr></thead><tbody>
  ${l.map(b => { const t = `${b.name} ${b.kurz} ${b.gruppe}`.toLowerCase();
    return `<tr class="klickbar" data-a="kk-bst" data-id="${esc(b.id)}" data-kk-btext="${esc(t)}"${q && !t.includes(q) ? ' hidden' : ''}><td class="m-haupt">${esc(b.name)}${b.kurz ? ` <span class="sehrklein matt">${esc(b.kurz)}</span>` : ''}${b.notiz ? `<div class="sehrklein matt">${esc(b.notiz)}</div>` : ''}</td>
      <td>${esc(b.gruppe || '')}</td><td class="sehrklein">${esc(ARTEN[b.art] ? ARTEN[b.art].t : b.art)}</td>
      <td class="re">${b.art === 'arbeit' ? '<span class="matt">–</span>' : zahl(b.preis) ? chf(zahl(b.preis)) + ' / ' + (EINH_TEXT[b.einheit] || b.einheit) : '<span class="t-pruefen">fehlt</span>'}</td>
      <td class="re">${zahl(b.vs) ? std(zahl(b.vs)) : ''}</td><td class="re">${stdProEinh(b) ? std(stdProEinh(b)) : ''}</td></tr>`; }).join('')}</tbody></table></div></div>`;
}
function bausteinFenster(b){
  const neu = !b; b = b || {id:'', art:'lager', gruppe:F.bgruppe || '', name:'', kurz:'', einheit:'m2', preis:'', rabatt:0, vs:0, zeiten:{}, notiz:''};
  const gruppen = [...new Set(aktiveBausteine().map(x => x.gruppe).filter(Boolean))].sort((x, y) => x.localeCompare(y, 'de'));
  const ro = darf() ? '' : 'disabled';
  modal(`<h3>${neu ? 'Neuer Baustein' : 'Baustein'}</h3><form data-form="kk-bst" data-id="${esc(b.id)}"><fieldset ${ro} style="border:0;padding:0;margin:0">
    <label class="feld"><span>Bezeichnung</span><input name="name" required value="${esc(b.name)}" placeholder="z. B. U570 VL Span 19 mm"></label>
    <div class="raster r3"><label class="feld"><span>Bereich</span><select name="art">${ART_REIHE.map(a => `<option value="${a}" ${a === b.art ? 'selected' : ''}>${ARTEN[a].t}</option>`).join('')}</select></label>
      <label class="feld"><span>Gruppe</span><input name="gruppe" list="kk-gruppen" value="${esc(b.gruppe || '')}" placeholder="z. B. Platten"><datalist id="kk-gruppen">${gruppen.map(g => `<option value="${esc(g)}">`).join('')}</datalist></label>
      <label class="feld"><span>Kurzzeichen</span><input name="kurz" value="${esc(b.kurz || '')}"></label></div>
    <div class="raster r4"><label class="feld"><span>Einheit</span><select name="einheit">${EINHEITEN.map(e => `<option value="${e}" ${e === b.einheit ? 'selected' : ''}>${EINH_TEXT[e]}</option>`).join('')}</select></label>
      <label class="feld"><span>Preis CHF / Einheit</span><input name="preis" value="${esc(fz(b.preis))}" inputmode="decimal"></label>
      <label class="feld"><span>Rabatt %</span><input name="rabatt" value="${esc(fz(b.rabatt))}" inputmode="decimal"></label>
      <label class="feld"><span>Verschnitt / VS %</span><input name="vs" value="${esc(fz(b.vs))}" inputmode="decimal"></label></div>
    <p class="klein" style="margin:6px 0 4px"><b>Stunden pro Einheit</b> <span class="matt">(optional, z. B. 0,25 h Normalmaschinen pro m²)</span></p>
    <div class="raster r3">${KST.map(([x, n]) => `<label class="feld"><span>${esc(n)}</span><input name="z_${x}" value="${esc(fz((b.zeiten || {})[x]))}" inputmode="decimal"></label>`).join('')}</div>
    <label class="feld"><span>Notiz</span><input name="notiz" value="${esc(b.notiz || '')}"></label></fieldset>
    <p class="sehrklein matt">«Fertigpreis» = fester Verkaufspreis netto (z. B. Schublade 200.–), kommt ohne Zuschläge dazu. Material und Fremdleistungen bekommen die Zuschläge aus den Ansätzen.</p>
    <div class="modal-fuss">${darf() ? `<button class="knopf" type="submit">${neu ? 'Anlegen' : 'Speichern'}</button>` : ''}${!neu && darf() ? `<button class="textknopf" type="button" data-a="kk-bst-weg" data-id="${esc(b.id)}">Löschen</button>` : ''}<button class="knopf leer" type="button" data-a="zu">Schliessen</button></div></form>`);
}
async function bausteinSpeichern(f){
  if (!darf()) return;
  const d = Object.fromEntries(new FormData(f).entries()), id = f.dataset.id || 'u' + neueId(), alt = bausteine()[id];
  const zeiten = {}; for (const [x] of KST) if (zahl(d['z_' + x])) zeiten[x] = zahl(d['z_' + x]);
  K.bausteine = K.bausteine || {};
  K.bausteine[id] = Object.assign({}, alt || {}, {id, art:d.art, gruppe:String(d.gruppe || '').trim(), name:String(d.name || '').trim(), kurz:String(d.kurz || '').trim(), einheit:d.einheit,
    preis:zahl(d.preis), rabatt:zahl(d.rabatt), vs:zahl(d.vs), zeiten, notiz:String(d.notiz || '').trim(), zeit:jetztIso()});
  if (!K.bausteine[id].name) return;
  modalZu(); toast('Baustein gespeichert.'); H.render(); await speichern(`Kalkulation: Baustein ${K.bausteine[id].name}`);
}

// ---------- Ansätze (Blatt «Regielohn») ----------
function seiteAnsaetze(){
  const E = einst(), ro = darf() ? '' : 'disabled';
  const feld = (n, t, v) => `<label class="feld"><span>${t}</span><input name="${n}" value="${esc(fz(v))}" inputmode="decimal" ${ro}></label>`;
  $('#b-app').innerHTML = `<div class="bw">${H.seitenkopf('Kalkulation', 'Ansätze', '', '<a href="#/kalkulation">Kalkulation</a> / Ansätze')}
  ${!K.einst ? '<div class="hilfebox warn">Das sind Beispielwerte. Bitte eure Stundensätze und Zuschläge eintragen und speichern.</div>' : `<p class="klein matt">Gespeichert ${esc(kurz(E.zeit))}${E.von ? ' von ' + esc(E.von) : ''}.</p>`}
  <form data-form="kk-ansaetze"><div class="karte"><h3 style="margin-top:0">Stundensätze (Fertigungslohn CHF / h)</h3>
    <div class="raster r3">${KST.map(([x, n, art]) => feld('s_' + x, `${esc(n)} <span class="sehrklein matt">→ Planung ${art === 'avor' ? 'AVOR' : art === 'prod' ? 'Produktion' : 'Montage'}</span>`, E.saetze[x])).join('')}</div></div>
  <div class="karte"><h3 style="margin-top:0">Zuschläge in %</h3><div class="raster r3">
    ${feld('mgkA', 'MGK Material auftragsbedingt', E.mgkA)}${feld('mgkL', 'MGK Material ab Lager', E.mgkL)}${feld('vvgk', 'Verwaltung + Vertrieb (VVGK)', E.vvgk)}
    ${feld('rg', 'Risiko + Gewinn', E.rg)}${feld('sok', 'Zuschlag Sonderkosten', E.sok)}${feld('mwst', 'Mehrwertsteuer', E.mwst)}</div></div>
  <div class="karte"><h3 style="margin-top:0">Regieansätze (CHF / h)</h3><p class="klein matt" style="margin-top:0">Zur Auswahl je Arbeitszeile. Je Kalkulation gilt entweder die Spalte NAKA (Kalkulationssatz) oder Regie. Leerer Name = Zeile entfernen.</p>
    <div class="tw"><table class="tabelle" id="kk-regie"><thead><tr><th>Bezeichnung</th><th class="re">Regie</th><th class="re">NAKA</th></tr></thead><tbody>
    ${E.regie.map((r, i) => regieZeile(r, i, ro)).join('')}</tbody></table></div>
    ${darf() ? '<button class="knopf klein leer" type="button" data-a="kk-regie-neu" style="margin-top:8px">+ Regieansatz</button>' : ''}</div>
  ${darf() ? '<div class="zeile"><button class="knopf" type="submit">Ansätze speichern</button></div>' : ''}</form>
  <p class="klein matt" style="margin-top:14px">Gelten für alle Kalkulationen (auch bestehende rechnen mit den aktuellen Ansätzen). Rundung wie in der Vorlage auf 5 Rappen.</p></div>`;
}
function regieZeile(r, i, ro){
  return `<tr><td><input type="hidden" name="rid_${i}" value="${esc(r.id || '')}"><input class="eingabe" name="rname_${i}" value="${esc(r.name || '')}" style="width:100%" ${ro || ''}></td>
    <td class="re"><input class="eingabe" name="rregie_${i}" value="${esc(fz(r.regie))}" inputmode="decimal" style="width:80px" ${ro || ''}></td><td class="re"><input class="eingabe" name="rnaka_${i}" value="${esc(fz(r.naka))}" inputmode="decimal" style="width:80px" ${ro || ''}></td></tr>`;
}
async function ansaetzeSpeichern(f){
  if (!darf()) return;
  const d = Object.fromEntries(new FormData(f).entries());
  const regie = []; for (let i = 0; ('rname_' + i) in d; i++) { const n = String(d['rname_' + i] || '').trim(); if (n) regie.push({id:d['rid_' + i] || 'r-' + neueId(), name:n, regie:zahl(d['rregie_' + i]), naka:zahl(d['rnaka_' + i])}); }
  K.einst = {saetze:Object.fromEntries(KST.map(([x]) => [x, zahl(d['s_' + x])])), mgkA:zahl(d.mgkA), mgkL:zahl(d.mgkL), vvgk:zahl(d.vvgk), rg:zahl(d.rg), sok:zahl(d.sok), mwst:zahl(d.mwst), regie, von:ichName(), zeit:jetztIso()};
  toast('Ansätze gespeichert.'); H.render(); await speichern('Kalkulation: Ansätze');
}

// ---------- Druck / PDF ----------
function druckHtml(k){
  const r = rechne(k), E = r.E, Fm = H.firma(), m = k.mass || {};
  const zeilen = ART_REIHE.map(art => { const l = (k.zeilen || []).filter(z => z.art === art); if (!l.length) return '';
    return `<tr class="g"><td colspan="7">${ARTEN[art].t}</td></tr>${l.map(z => { const mm = [z.l, z.b, z.d].filter(x => zahl(x)).join(' × ');
      return `<tr><td>${esc(z.name)}${z.kurz ? ` <span class="m">${esc(z.kurz)}</span>` : ''}</td><td class="r">${esc(fz(z.st) || '1')}</td><td>${esc(mm)}</td><td class="r">${std(mengeVon(z))} ${EINH_TEXT[z.einheit] || ''}</td>
        <td class="r">${z.art === 'arbeit' ? (hatAnsatz(z) ? chf(zahl(z.ansatz)) + ' /h' + (z.regie && regieVon(z.regie) ? ` <span class="m">${esc(regieVon(z.regie).name)}</span>` : '') : '') : chf(zahl(z.preis))}${zahl(z.vs) ? ` <span class="m">+${std(zahl(z.vs))} %</span>` : ''}</td><td class="r">${z.art === 'arbeit' ? chf(arbeitKosten(z, E)) : chf(betragVon(z))}</td><td class="r">${stdProEinh(z) ? std(mengeVon(z) * stdProEinh(z)) : ''}</td></tr>`; }).join('')}`; }).join('');
  const z = (t, w, c) => `<tr class="${c || ''}"><td>${t}</td><td class="r">${w}</td></tr>`;
  return `<!doctype html><html lang="de-CH"><head><meta charset="utf-8"><title>Kalkulation ${esc(k.nr)}</title><style>
    @page{size:A4;margin:14mm} body{font:9.5pt/1.35 Roboto,Arial,sans-serif;color:#222;margin:0} h1{font:600 17pt Khand,'Arial Narrow',sans-serif;text-transform:uppercase;letter-spacing:.05em;margin:0}
    h2{font:600 12pt Khand,'Arial Narrow',sans-serif;text-transform:uppercase;letter-spacing:.05em;margin:12px 0 4px}
    .kopf{display:flex;justify-content:space-between;align-items:flex-end;border-bottom:2px solid ${Fm.akzent};padding-bottom:8px;margin-bottom:8px} .kopf img{max-height:40px;max-width:170px}
    table{border-collapse:collapse;width:100%} th,td{border-bottom:1px solid #ddd;padding:2.5px 5px;text-align:left;vertical-align:top} th{background:#f2efe9;font-weight:500}
    .r{text-align:right;white-space:nowrap} .m{color:#777} tr.g td{background:#f7f5f1;font-weight:600} tr.s td{font-weight:600;border-top:1.5px solid #999} tr.t td{font-weight:700;font-size:11pt;border-top:2px solid #222}
    .angaben td{border:0;padding:1px 8px 1px 0} .zwei{display:grid;grid-template-columns:1.25fr 1fr;gap:16px} .fuss{margin-top:12px;color:#777;font-size:8pt}
  </style></head><body>
  <div class="kopf"><div><h1>Vorkalkulation ${esc(k.nr)}</h1><div>${esc(k.titel || '')}${k.kunde ? ' · ' + esc(k.kunde) : ''}</div></div><div style="text-align:right"><img data-logo alt=""><div class="m" style="font-size:8pt">${esc(Fm.name)} · ${esc(Fm.adresse)}</div></div></div>
  <table class="angaben"><tr><td class="m">Datum</td><td>${esc(new Date().toLocaleDateString('de-CH'))}</td><td class="m">Art der Arbeit</td><td>${esc(k.artArbeit || '–')}</td><td class="m">Stück</td><td>${esc(fz(k.stueck) || '1')}</td></tr>
    <tr><td class="m">Sachbearbeiter</td><td>${esc(k.sachb || '–')}</td><td class="m">Ausmass B × H × T</td><td>${esc([m.b, m.h, m.t].map(x => fz(x) || '–').join(' × '))} mm</td><td class="m">Auftrag</td><td>${esc(k.auftrag ? auftragText(k.auftrag) : '–')}</td></tr></table>
  <h2>Positionen</h2><table><thead><tr><th>Bezeichnung</th><th class="r">St.</th><th>L × B × D mm</th><th class="r">Menge</th><th class="r">Preis CHF</th><th class="r">Betrag CHF</th><th class="r">Std.</th></tr></thead><tbody>${zeilen || '<tr><td colspan="7" class="m">keine</td></tr>'}</tbody></table>
  <div class="zwei"><div><h2>Kalkulation</h2><table>
    ${z('Material auftragsbedingt', chf(r.s.auftrag))}${z(`MGK ${std(E.mgkA)} %`, chf(r.mgkA))}${z('Material ab Lager', chf(r.s.lager))}${z(`MGK ${std(E.mgkL)} %`, chf(r.mgkL))}${z('Materialkosten', chf(r.material), 's')}
    ${z(`Fertigungskosten (${std(r.stunden)} h)`, chf(r.fertTot))}${z('Herstellkosten', chf(r.hk), 's')}${z(`VVGK ${std(E.vvgk)} %`, chf(r.vvgk))}${z('Selbstkosten', chf(r.sk))}${z(`Risiko + Gewinn ${std(E.rg)} %`, chf(r.rg))}
    ${z('Verkaufspreis ohne Sonderkosten', chf(r.vp), 's')}${r.sokBasis ? z(`Sonderkosten ${chf(r.sokBasis)} + Zuschlag ${std(E.sok)} %`, chf(r.sok)) : ''}${r.fix ? z('Fertigpreise', chf(r.fix)) : ''}
    ${z('Verkaufspreis netto (ohne MWST)', chf(r.netto), 't')}${z(`MWST ${std(E.mwst)} %`, chf(r.mwst))}${z('Verkaufspreis inkl. MWST', chf(r.brutto), 's')}
    ${r.off ? `${z('Offerte (Einnahmen brutto)', chf(r.off.brutto), 's')}${z(`Einnahmen netto (− ${std(zahl(k.offerte.rabatt))} % Rabatt − ${std(zahl(k.offerte.abzug))} % Bauabzüge)`, chf(r.off.netto))}${z('Kosten', chf(r.off.kosten))}${z(`Gewinn (${std(r.off.pct)} %)`, chf(r.off.gewinn), 't')}` : ''}</table></div>
  <div><h2>Stunden je Kostenstelle</h2><table><thead><tr><th>Kostenstelle</th><th class="r">h</th><th class="r">CHF/h</th><th class="r">CHF</th></tr></thead><tbody>
    ${KST.filter(([x]) => r.h[x]).map(([x, n]) => `<tr><td>${esc(n)}</td><td class="r">${std(r.h[x])}</td><td class="r">${chf(r.fert[x] / r.h[x])}</td><td class="r">${chf(r.fert[x])}</td></tr>`).join('')}
    <tr class="s"><td>Total</td><td class="r">${std(r.stunden)}</td><td></td><td class="r">${chf(r.fertTot)}</td></tr></tbody></table>
    <h2>Kennzahlen</h2><table>${zahl(k.stueck) > 1 ? z('Preis pro Stück', chf(r.kz.proStk)) : ''}${z('Umsatz / h', chf(r.kz.umsatzH))}${z('Wertschöpfung / h', chf(r.kz.wertschH))}
    ${r.kz.proM1 ? z('CHF / m Ausmass', chf(r.kz.proM1)) : ''}${r.kz.proM2 ? z('CHF / m² Ausmass', chf(r.kz.proM2)) : ''}${z('Planung', `AVOR ${std(r.plan.avor)} · Prod. ${std(r.plan.prod)} · Mont. ${std(r.plan.mont)} h`)}</table></div></div>
  ${k.notiz ? `<h2>Notiz</h2><p>${esc(k.notiz)}</p>` : ''}
  <div class="fuss">Vorkalkulation – Grundlage für die Offerte im ERP · erstellt ${esc(kurz(k.erstellt))}${k.von ? ' von ' + esc(k.von) : ''} · Stand ${esc(kurz(k.zeit))}</div></body></html>`;
}
async function drucken(k){
  const w = window.open('', '_blank'); if (!w) { toast('Popup blockiert – bitte erlauben.'); return; }
  w.document.write(druckHtml(k)); w.document.close();
  try { const src = H.logoVon(H.firma(), 'hell'), url = src.startsWith('data:') ? src : await new Promise(async (ok, nein) => {
      const b = await (await fetch(src)).blob(), r = new FileReader(); r.onload = () => ok(r.result); r.onerror = nein; r.readAsDataURL(b); });
    w.document.querySelectorAll('img[data-logo]').forEach(i => { i.src = url; }); }
  catch(e){ w.document.querySelectorAll('img[data-logo]').forEach(i => i.remove()); }
  setTimeout(() => w.print(), 500);
}

// ---------- Kachel auf der Auftragsseite ----------
function kachelKalk(d){
  const nr = String(d.nr).split('-')[0]; if (H.recht('kalkulation') < 1 || String(d.nr).includes('-')) return null;
  const l = kalks().filter(k => k.auftrag === nr).sort((x, y) => String(y.zeit).localeCompare(String(x.zeit)));
  return {titel:'Kalkulation', reihe:3, modul:'kalkulation',
    status: l.length ? l.slice(0, 2).map(k => `<a href="#/kalkulation/${esc(encodeURIComponent(k.id))}">${esc(k.nr)}</a> · ${(r => r.off ? `Offerte ${chf(r.off.brutto)} · Gewinn ${std(r.off.pct)} %` : `${chf(r.netto)} CHF netto`)(rechne(k))} · ${esc(k.status || 'Entwurf')}`).join('<br>') + (l.length > 2 ? `<br><span class="matt">+ ${l.length - 2} weitere</span>` : '')
      : '<span class="matt">Keine Kalkulation verknüpft</span>',
    knopf: darf() ? `<button class="knopf klein${l.length ? ' leer' : ''}" type="button" data-a="kk-neu" data-nr="${esc(nr)}">+ Kalkulation</button>` : ''};
}

// ---------- Seite ----------
function seite(args){
  const a = args[0] ? decodeURIComponent(args[0]) : '';
  if (a === 'bausteine') return seiteBausteine();
  if (a === 'ansaetze') return seiteAnsaetze();
  if (a) return seiteEditor(a);
  return seiteListe();
}
function filtern(sel, attr, q){ $$(sel).forEach(r => { r.hidden = !!q && !r.getAttribute(attr).includes(q); }); }

B.erweitern({
  seiten:{kalkulation:seite},
  nav:[['kalkulation', 'Kalkulation', 'zeit']],
  laden:[laden],
  kacheln:[kachelKalk],
  daten:{kalkulationen:() => kalks().map(({id, nr, titel, kunde, auftrag, status}) => ({id, nr, titel, kunde, auftrag, status}))},   // für die Suche
  aktionen:{
    async 'kk-neu'(el){
      if (!darf()) return;
      const nr = el.dataset.nr || '', a = nr ? H.auftraege().find(x => x.nr === nr) : null, z = jetztIso(), id = neueId();
      K.kalk = K.kalk || {};
      K.kalk[id] = {id, nr:naechsteNr(), titel:a ? a.titel || '' : '', kunde:a ? a.kunde || '' : '', artArbeit:'', stueck:'1', mass:{}, sachb:ichName(), auftrag:nr, status:'Entwurf', zeilen:[], ruest:{}, notiz:'', erstellt:z, von:ichName(), zeit:z};
      location.hash = '#/kalkulation/' + encodeURIComponent(id);
      await speichern(`Kalkulation ${K.kalk[id].nr}: neu`);
    },
    'kk-ist-neu'(){ const k = aktuelleKalk(); if (!k || !darf()) return; k.ist = k.ist || {}; k.ist.material = (k.ist.material || []).concat([{id:neueId(), datum:new Date().toLocaleDateString('de-CH'), text:'', betrag:''}]);
      spaeterSpeichern(k); H.render(); const f = $$('[data-kk-ist][data-f=text]'); if (f.length) f[f.length - 1].focus(); },
    'kk-ist-weg'(el){ const k = aktuelleKalk(); if (!k || !darf()) return; const x = istMaterial(k).find(y => y.id === el.dataset.id); if (x) { x.weg = true; spaeterSpeichern(k); H.render(); } },
    'kk-regie-neu'(){ const tb = $('#kk-regie tbody'); if (tb) tb.insertAdjacentHTML('beforeend', regieZeile({}, tb.rows.length, '')); const f = tb && $('tr:last-child input[name^=rname]', tb); if (f) f.focus(); },
    'kk-status-filter'(el){ F.status = el.dataset.wert; H.render(); },
    'kk-einfuegen'(el){
      const k = aktuelleKalk(), b = bausteine()[el.dataset.id]; if (!k || !b || !darf()) return;
      k.zeilen = (k.zeilen || []).concat([zeileAusBaustein(b)]);
      const g = el.closest('[data-kk-gruppe]'); if (g) F.offen[g.dataset.name] = true;
      spaeterSpeichern(k); H.render();
      const i = k.zeilen.length - 1, f = $(`[data-kk-zeile="${i}"] [data-f="${b.einheit === 'm2' || b.einheit === 'm1' || b.einheit === 'm3' ? 'l' : b.art === 'arbeit' ? 'menge' : 'st'}"]`); if (f) f.focus();
      toast(`${b.name} eingefügt.`);
    },
    'kk-frei'(){ const k = aktuelleKalk(); if (!k || !darf()) return;
      k.zeilen = (k.zeilen || []).concat([{id:neueId(), bst:'', art:'auftrag', name:'', kurz:'', einheit:'Stk', st:'1', l:'', b:'', d:'', menge:'', preis:'', rabatt:'0', vs:'0', zeiten:{}}]);
      spaeterSpeichern(k); H.render(); const f = $(`[data-kk-zeile="${k.zeilen.length - 1}"] [data-f="name"]`); if (f) f.focus(); },
    'kk-zeile-weg'(el){ const k = aktuelleKalk(); if (!k || !darf()) return; k.zeilen.splice(+el.dataset.i, 1); spaeterSpeichern(k); H.render(); },
    'kk-zeiten'(el){ const k = aktuelleKalk(); if (k) zeitenFenster(k, +el.dataset.i); },
    'kk-druck'(){ const k = aktuelleKalk(); if (k) drucken(k); },
    async 'kk-kopie'(){ const k = aktuelleKalk(); if (!k || !darf()) return;
      const z = jetztIso(), id = neueId(), n = Object.assign(JSON.parse(JSON.stringify(k)), {id, nr:naechsteNr(), status:'Entwurf', planung:null, erstellt:z, von:ichName(), zeit:z});
      n.zeilen.forEach(x => { x.id = neueId(); }); K.kalk[id] = n; location.hash = '#/kalkulation/' + encodeURIComponent(id); toast(`Kopie ${n.nr} angelegt.`); await speichern(`Kalkulation ${n.nr}: Kopie von ${k.nr}`); },
    async 'kk-weg'(){ const k = aktuelleKalk(); if (!k || !darf() || !confirm(`Kalkulation ${k.nr} löschen?`)) return;
      k.weg = true; k.zeit = jetztIso(); location.hash = '#/kalkulation'; toast('Kalkulation gelöscht.'); await speichern(`Kalkulation ${k.nr}: gelöscht`); },
    async 'kk-planung'(){
      const k = aktuelleKalk(); if (!k || !darf()) return;
      if (!k.auftrag) { toast('Zuerst unter «Angaben» einen Auftrag wählen.'); const d = $('.kk-kopf'); if (d) d.open = true; return; }
      const pl = H.daten && H.daten('planungSoll');
      if (!pl || H.recht('planung') < 2) { toast('Dafür braucht es das Recht «Planung bearbeiten».'); return; }
      const r = rechne(k), runde = x => Math.round(x * 10) / 10, neu = {avor:runde(r.plan.avor), prod:runde(r.plan.prod), mont:runde(r.plan.mont)}, alt = pl.lesen(k.auftrag);
      if (alt && (alt.avor || alt.prod || alt.mont) && !confirm(`Auftrag ${k.auftrag} hat schon kalkulierte Zeit (AVOR ${alt.avor || 0} h, Produktion ${alt.prod || 0} h, Montage ${alt.mont || 0} h). Ersetzen durch AVOR ${neu.avor} h, Produktion ${neu.prod} h, Montage ${neu.mont} h?`)) return;
      await pl.setzen(k.auftrag, neu, `Planung: kalkulierte Zeit ${k.auftrag} aus Kalkulation ${k.nr}`);
      k.planung = {zeit:jetztIso(), nr:k.auftrag, h:neu}; k.zeit = jetztIso();
      toast(`In die Planung übernommen: AVOR ${neu.avor} h, Produktion ${neu.prod} h, Montage ${neu.mont} h.`); H.render(); await speichern(`Kalkulation ${k.nr}: Stunden → Planung`);
    },
    'kk-bst'(el){ const b = bausteine()[el.dataset.id]; if (b) bausteinFenster(b); },
    'kk-bst-neu'(){ bausteinFenster(null); },
    async 'kk-bst-weg'(el){ const b = bausteine()[el.dataset.id]; if (!b || !darf() || !confirm(`Baustein «${b.name}» löschen? (Bestehende Kalkulationen bleiben unverändert.)`)) return;
      K.bausteine[b.id] = Object.assign({}, b, {weg:true, zeit:jetztIso()}); modalZu(); toast('Baustein gelöscht.'); H.render(); await speichern(`Kalkulation: Baustein ${b.name} gelöscht`); },
  },
  formulare:{'kk-bst':bausteinSpeichern, 'kk-ansaetze':ansaetzeSpeichern,
    'kk-zeiten'(f){ const k = aktuelleKalk(), z = k && k.zeilen[+f.dataset.i]; if (!z || !darf()) return;
      const d = Object.fromEntries(new FormData(f).entries()); z.zeiten = {}; for (const [x] of KST) if (zahl(d[x])) z.zeiten[x] = zahl(d[x]);
      modalZu(); spaeterSpeichern(k); H.render(); }},
  eingaben:[ev => { const t = ev.target; if (!t.dataset) return;
    if (t.dataset.kk === 'q') { F.q = t.value; filtern('#kk-liste [data-kk-text]', 'data-kk-text', t.value.toLowerCase()); return; }
    if (t.dataset.kk === 'bq') { F.bq = t.value; const q = t.value.toLowerCase();
      filtern('[data-kk-btext]', 'data-kk-btext', q); $$('#kk-bausteine [data-kk-gruppe]').forEach(g => { g.hidden = !$$('[data-kk-btext]', g).some(b => !b.hidden); if (q) g.open = true; }); return; }
    const k = aktuelleKalk(); if (!k || !darf()) return;
    if (t.dataset.kkZ != null) { const z = k.zeilen[+t.dataset.kkZ]; if (!z) return; z[t.dataset.f] = t.value;
      if (t.dataset.f === 'ansatz' && z.regie) { z.regie = ''; const sel = $(`[data-kk-regie="${t.dataset.kkZ}"]`); if (sel) sel.value = ''; }
      spaeterSpeichern(k); nachfuehren(k); return; }
    if (t.dataset.kkK) { k[t.dataset.kkK] = t.value; spaeterSpeichern(k); if (t.dataset.kkK === 'stueck') nachfuehren(k); return; }
    if (t.dataset.kkMass) { k.mass = Object.assign({}, k.mass, {[t.dataset.kkMass]:t.value}); spaeterSpeichern(k); nachfuehren(k); return; }
    if (t.dataset.kkRuest) { k.ruest = Object.assign({}, k.ruest, {[t.dataset.kkRuest]:t.value}); spaeterSpeichern(k); nachfuehren(k); return; }
    if (t.dataset.kkZu) { k.zuschl = Object.assign({}, k.zuschl, {[t.dataset.kkZu]:t.value}); spaeterSpeichern(k); nachfuehren(k); return; }
    if (t.dataset.kkOff) { k.offerte = Object.assign({}, k.offerte, {[t.dataset.kkOff]:t.value}); spaeterSpeichern(k); nachfuehren(k); return; }
    if (t.dataset.kkIst) { const x = istMaterial(k).find(y => y.id === t.dataset.kkIst); if (x) { x[t.dataset.f] = t.value; spaeterSpeichern(k); nachfuehren(k); } } }],
  aenderungen:[ev => { const t = ev.target; if (!t.dataset) return;
    if (t.dataset.kk === 'bgruppe') { F.bgruppe = t.value; H.render(); return; }
    const k = aktuelleKalk(); if (!k || !darf()) return;
    if (t.dataset.kkK === 'status' || t.dataset.kkK === 'auftrag') { k[t.dataset.kkK] = t.value; spaeterSpeichern(k); }
    if (t.dataset.kkRegie != null) { const i = +t.dataset.kkRegie, z = k.zeilen[i]; if (!z) return; z.regie = t.value;
      if (t.value) { z.ansatz = fz(regieSatz(t.value, satzArt(k))); const a = $(`[data-kk-zeile="${i}"] [data-f=ansatz]`); if (a) a.value = z.ansatz; }
      spaeterSpeichern(k); nachfuehren(k); }
    if ('kkSatzart' in t.dataset) { k.satzArt = t.value;   // alle gewählten Regieansätze auf die andere Spalte umstellen
      for (const z of k.zeilen || []) if (z.art === 'arbeit' && z.regie && regieVon(z.regie)) z.ansatz = fz(regieSatz(z.regie, k.satzArt));
      spaeterSpeichern(k); H.render(); } }],
});
// für Tests
B.kalkulation = {rechne, mengeVon, STD_BAUSTEINE, KST, einst, nachRechnen};
})();
