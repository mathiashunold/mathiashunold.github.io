/* Buchhaltung: MWST-Abrechnung je Periode mit den Ziffern des Formulars, Buchungsjournal und Unterlagen für den Treuhänder.
   Gerechnet wird aus den Belegen. Was erst nach dem Einreichen einer Periode erfasst wird, zählt in der nächsten offenen Periode,
   damit eine eingereichte Abrechnung gleich bleibt. */
import {$, esc, heute, dat, geld, zahl, summe, nach, mz, r2, plus, tageZw, jetzt, csv, laden, zipDatei, MON} from './kern.js';
import {S, E, alle, speichere, dateiInhalt, zustand} from './daten.js';
import {knopf, verweis, stand, abschnitt, tabelle, fenster, felder, aktionen, meldung, frage, recht, ICH, kname, menue, zeichen, ZUTUN, SUCHE, einstBasis} from './ui.js';
import {belegSummen, bezahlt, belegeVon, spesenNetto, spesenArt, spesenZaehlt, spesenSatz, stdKosten, plusMonate, mwstTakt} from './rechnen.js';
import {pname, link, wert, pdfZeigen} from './teile.js';
import {holePdf} from './belege.js';
import {mwstPdf} from './pdf.js';
import {fortschritt} from './modell.js';

// ---------- Perioden ----------
const zwei = n => String(n).padStart(2, '0');
export function periodeVon(tag){ const j = tag.slice(0, 4), m = +tag.slice(5, 7), a = mwstTakt(); return a === 'jahr' ? j : a === 'monat' ? `${j}-${zwei(m)}` : a === 'halbjahr' ? `${j}-H${m > 6 ? 2 : 1}` : `${j}-Q${Math.ceil(m / 3)}`; }
/** «2026-Q3», «2026-H1», «2026-07» oder «2026» → {key, von, bis, faellig, name} oder null */
export function periode(key){
  const m = /^(\d{4})(?:-(?:(Q)([1-4])|(H)([12])|(0[1-9]|1[0-2])))?$/.exec(key || ''); if (!m) return null;
  const j = m[1], n = m[2] ? 3 : m[4] ? 6 : m[6] ? 1 : 12, i = m[2] ? +m[3] : m[4] ? +m[5] : +(m[6] || 1), von = `${j}-${zwei((i - 1) * n + 1)}-01`, bis = plus(plusMonate(von, n), -1);
  return {key, von, bis, faellig: plus(bis, 60), name: m[2] ? `${i}. Quartal ${j}` : m[4] ? `${i}. Halbjahr ${j}` : m[6] ? `${MON[i - 1]} ${j}` : `Jahr ${j}`};
}
const daneben = (key, n) => { const p = periode(key); return periodeVon(n > 0 ? plus(p.bis, 1) : plus(p.von, -1)); };
export const eingereicht = key => { const x = E('mwstperioden')[key]; return x && x.am ? x : null; };

// ---------- Was zählt ----------
export const VST = {material: 'm', fremd: 'm', transport: 'b', gemein: 'b'}, KOSTEN = {material: '4000', fremd: '4400', transport: '6200', gemein: '6700'}, FIBU = {fahrt: '6200', parkieren: '6200', material: '4000'};
const kArt = id => E('kostenarten').find(k => k.id === id) || {}, vstArt = id => kArt(id).vst || VST[id] || 'b', kostKonto = id => kArt(id).konto || KOSTEN[id] || '6700', spKonto = a => a.fibu || FIBU[a.id] || '5820';
const gruppen = b => belegSummen(b).rg.filter(g => g.netto || g.mwst), wer = b => kname(b.empf || S.kontakte[b.kunde]), lief = e => kname(S.kontakte[e.lieferant]) || e.name || '';
/** Teilt eine Zahlung im Verhältnis der Rechnung auf die MWST-Sätze auf */
function anteile(b, brutto){ const l = gruppen(b), t = summe(l, g => g.netto + g.mwst); let rest = brutto; return !t ? [] : l.map((g, i) => { const x = i === l.length - 1 ? rest : r2(brutto * (g.netto + g.mwst) / t), n = r2(x / (1 + g.satz / 100)); rest = r2(rest - x); return {satz: g.satz, netto: n, mwst: r2(x - n)}; }); }
/** Lieferantenrechnung nach Kostenart: [{konto, vst, netto, mwst}], zusammen genau der Rechnungsbetrag */
function posten(e){ const b = Number(e.betrag) || 0, n = Number(e.netto) || 0, z = (e.zuteilung || []).length ? e.zuteilung : [{konto: 'gemein', netto: n}], sz = summe(z, x => x.netto) || 1; let rn = n, rs = r2(b - n); return z.map((x, i) => { const letzt = i === z.length - 1, a = letzt ? rn : r2(Number(x.netto) || 0), s = letzt ? rs : r2((b - n) * (Number(x.netto) || 0) / sz); rn = r2(rn - a); rs = r2(rs - s); return {konto: x.konto || 'gemein', vst: vstArt(x.konto || 'gemein'), netto: a, mwst: s, auftrag: x.auftrag || ''}; }); }
let merk = {rev: -1, l: []};
/** Alle Vorgänge mit MWST: {art umsatz|minderung|vst, tag, periode, satz, netto, mwst, vst, nr, wer, ziel, spaeter} */
export function vorgaenge(){
  if (merk.rev === zustand.rev) return merk.l;
  const m = E('mwst'), bar = m.basis === 'vereinnahmt', ab = E('mwstperioden'), l = [];
  const ziel = (tag, erfasst) => { let k = periodeVon(tag), n = 0; while (ab[k] && ab[k].am && ab[k].am < (erfasst || tag) && n++ < 60) k = daneben(k, 1); return k; };
  const dazu = (art, tag, k, g, v, o) => { if (g.netto || g.mwst) l.push(Object.assign({art, tag, periode: k, spaeter: k !== periodeVon(tag), satz: g.satz || 0, netto: r2(g.netto * v), mwst: r2(g.mwst * v)}, o)); };
  for (const b of alle('belege')) {
    if (!b.fest || !['rechnung', 'gutschrift'].includes(b.art)) continue; const gu = b.art === 'gutschrift', o = {nr: b.nr, wer: wer(b), ziel: '#/beleg/' + b.id};
    if (!bar) { const k = ziel(b.datum, b.fest), ks = b.storno && ziel(b.datum, b.storno); if (ks !== k) for (const g of gruppen(b)) { dazu(gu ? 'minderung' : 'umsatz', b.datum, k, g, gu ? -1 : 1, o); if (ks) dazu(gu ? 'minderung' : 'umsatz', b.datum, ks, g, gu ? 1 : -1, {...o, zusatz: 'Storno'}); } }
    if (bar && gu) { const re = S.belege[b.zu], t = belegSummen(b).total, zu = re ? Math.min(t, r2(bezahlt(re) - belegSummen(re).total)) : t; if (zu > .004) for (const g of anteile(b, zu)) dazu('minderung', b.datum, ziel(b.datum, b.fest), g, -1, {...o, zusatz: 'Rückzahlung'}); }
    if (!gu) for (const z of b.zahlungen || []) if (bar ? z.art !== 'abzug' : z.art === 'abzug') for (const g of anteile(b, Number(z.betrag) || 0)) dazu(bar ? 'umsatz' : 'minderung', z.datum, ziel(z.datum, z.zeit), g, bar ? 1 : -1, {...o, zusatz: bar ? 'Zahlung' : 'Skonto oder Differenz'});
  }
  if (m.methode !== 'saldo') {
    const vor = (tag, erfasst, satz, p, o) => { if (!tag) return; const k = ziel(tag, erfasst); for (const v of ['m', 'b']) { const x = p.filter(y => y.vst === v), s = r2(summe(x, y => y.mwst)); if (s) dazu('vst', tag, k, {satz, netto: r2(summe(x, y => y.netto)), mwst: s}, 1, {...o, vst: v}); } };
    for (const e of alle('eingang')) vor(bar ? (e.stand === 'bezahlt' ? e.bezahltAm : '') : e.datum, bar ? '' : e.erstellt, (m.saetze.find(s => s.id === e.mwst) || {}).satz, posten(e), {nr: e.nr || 'Ohne Nummer', wer: lief(e), ziel: '#/eingang/' + e.id});
    for (const s of alle('spesen')) if (spesenZaehlt(s)) { const n = spesenNetto(s); vor(bar ? (s.auszahlung || {}).datum : s.datum, bar ? '' : (s.freigabe || {}).zeit, spesenSatz(s), [{vst: vstArt(spesenArt(s.art).konto), netto: n, mwst: r2(s.betrag - n)}], {nr: spesenArt(s.art).name, wer: pname(s.person), ziel: '#/spesen/alle'}); }
  }
  merk = {rev: zustand.rev, l}; return l;
}

// ---------- Abrechnung ----------
/** Ziffern des Formulars der Steuerverwaltung; die alten Sätze gelten für Leistungen vor 2024 */
const ZIFFER = {8.1: '303', 2.6: '313', 3.8: '343', 7.7: '302', 2.5: '312', 3.7: '342'};
export function abrechnung(key){
  const m = E('mwst'), saldo = m.methode === 'saldo', l = vorgaenge().filter(e => e.periode === key), w = e => saldo ? e.netto + e.mwst : e.netto, su = (f, g = w) => r2(summe(l.filter(f), g)), z = [];
  const dazu = (nr, t, u, s, f, k = '') => z.push({nr, t, u, s, k, l: f ? l.filter(f) : []}), um = e => e.art === 'umsatz', mi = e => e.art === 'minderung', um0 = e => e.art !== 'vst' && !e.satz;
  const umsatz = su(um), ohne = su(um0), weg = r2(-su(mi)), netto = r2(umsatz - ohne - weg); let steuer = 0, vorsteuer = 0;
  dazu('200', saldo ? 'Umsatz mit MWST' : 'Umsatz ohne MWST', umsatz, null, um); if (ohne) dazu('220 ff.', 'Ohne MWST: Ausland und Export (220, 221) oder ausgenommen (230)', -ohne, null, um0); if (weg) dazu('235', 'Skonto, Gutschriften und Verluste', -weg, null, mi); dazu('299', 'Steuerbarer Umsatz', netto, null, null, 'zsum');
  if (saldo) { steuer = r2(netto * (Number(m.saldo) || 0) / 100); dazu('323', `Saldosteuersatz ${zahl(m.saldo) || 0} %`, netto, steuer); }
  else for (const satz of [...new Set([...m.saetze.map(s => Number(s.satz) || 0), ...l.filter(e => e.art !== 'vst').map(e => e.satz)])].filter(Boolean).sort((a, b) => b - a)) { const f = e => e.art !== 'vst' && e.satz === satz, u = su(f), s = r2(u * satz / 100); if (!u && !l.some(f)) continue; steuer = r2(steuer + s); dazu(ZIFFER[satz] || '', `${(m.saetze.find(x => Number(x.satz) === satz) || {}).name || 'Satz'} ${zahl(satz)} %`, u, s, f); }
  dazu('399', 'Geschuldete Steuer', null, steuer, null, 'zsum');
  if (!saldo) { const v = k => su(e => e.art === 'vst' && e.vst === k, e => e.mwst), a = v('m'), b = v('b'); vorsteuer = r2(a + b); dazu('400', 'Vorsteuer auf Material und Dienstleistungen', null, -a, e => e.vst === 'm'); dazu('405', 'Vorsteuer auf Investitionen und übrigem Betriebsaufwand', null, -b, e => e.vst === 'b'); dazu('479', 'Vorsteuer zusammen', null, -vorsteuer, null, 'zsum'); }
  const betrag = r2(steuer - vorsteuer); dazu(betrag < 0 ? '510' : '500', betrag < 0 ? 'Guthaben' : 'Zu bezahlen', null, Math.abs(betrag), null, 'ztotal');
  return {zeilen: z, umsatz, steuer, vorsteuer, betrag, vorgaenge: l};
}
/** Letzte Perioden, die abgelaufen und noch nicht eingereicht sind und in denen etwas verbucht ist; älteste zuerst */
export function offenePerioden(){ if (!E('mwst').pflichtig) return []; const l = [], da = new Set(vorgaenge().map(e => e.periode)); let k = periodeVon(heute()); for (let i = 0; i < 4; i++) { k = daneben(k, -1); if (da.has(k) && !eingereicht(k)) l.unshift(periode(k)); } return l; }
/** Was in den nächsten Wochen an MWST zu bezahlen ist, für die Vorschau der flüssigen Mittel */
export function mwstFaellig(){ if (!E('mwst').pflichtig) return []; const h = heute(), l = []; let k = periodeVon(h); for (let i = 0; i < 4; i++) { const p = periode(k), e = eingereicht(k); if (p.faellig >= (e ? h : plus(h, -30))) l.push({...p, betrag: e ? e.werte.betrag : abrechnung(k).betrag, sicher: !!e}); k = daneben(k, -1); } return l.filter(x => x.betrag); }

/** Eingereichte Abrechnungen gelten am Fälligkeitstag als bezahlt */
export const mwstBezahlt = (von, bis) => Object.keys(E('mwstperioden')).map(k => eingereicht(k) && periode(k)).filter(p => p && p.faellig > von && p.faellig < bis).reduce((a, p) => a + eingereicht(p.key).werte.betrag, 0);

// ---------- Journal für den Treuhänder ----------
/** Einfache Buchungssätze: {tag, beleg, text, soll, haben, betrag, satz, wer, auftrag} */
export function journal(von, bis){
  const m = E('mwst'), k = E('konten'), bar = m.basis === 'vereinnahmt', brutto = m.methode === 'saldo' || m.pflichtig === false, l = [], anr = id => (S.auftraege[id] || {}).nr || '';
  const bu = (tag, beleg, text, soll, haben, betrag, o = {}) => { betrag = r2(betrag); if (!betrag || !tag || tag < von || tag > bis) return; if (betrag < 0) { [soll, haben] = [haben, soll]; betrag = -betrag; } l.push({tag, beleg, text, soll, haben, betrag, satz: o.satz ?? '', wer: o.wer || '', auftrag: o.auftrag || ''}); };
  for (const b of alle('belege')) {
    if (!b.fest || !['rechnung', 'gutschrift'].includes(b.art)) continue; const a = S.auftraege[b.auftrag] || {}, o = {wer: wer(b), auftrag: a.nr}, konto = a.typ === 'service' ? k.service : k.ertrag, s = belegSummen(b), v = b.art === 'gutschrift' ? -1 : 1;
    const erloes = (tag, g, vz, gegen, text) => { for (const x of g) { bu(tag, b.nr, text, gegen, konto, (x.netto + (brutto ? x.mwst : 0)) * vz, {...o, satz: x.satz}); if (!brutto) bu(tag, b.nr, `MWST ${zahl(x.satz)} %`, gegen, k.mwst, x.mwst * vz, {...o, satz: x.satz}); } };
    if (!bar) { const alles = (tag, vz, text) => { erloes(tag, gruppen(b), vz, k.debitoren, text); bu(tag, b.nr, 'Rundung', k.debitoren, k.minderung, s.rundung * vz, o); }; alles(b.datum, v, `${b.titel} ${b.betreff || ''}`.trim()); if (b.storno) alles(b.storno.slice(0, 10) < b.datum ? b.datum : b.storno.slice(0, 10), -v, `Storno ${b.titel}`); }
    for (const z of b.zahlungen || []) { const gegen = k[{bar: 'kasse', karte: 'karte'}[z.art] || 'bank'], n = Number(z.betrag) || 0;
      if (z.art === 'abzug') { if (!bar) for (const x of anteile(b, n)) { bu(z.datum, b.nr, 'Skonto oder Differenz', k.minderung, k.debitoren, x.netto + (brutto ? x.mwst : 0), {...o, satz: x.satz}); if (!brutto) bu(z.datum, b.nr, `MWST ${zahl(x.satz)} % auf Skonto oder Differenz`, k.mwst, k.debitoren, x.mwst, {...o, satz: x.satz}); } }
      else if (bar) erloes(z.datum, anteile(b, n), 1, gegen, 'Zahlung'); else bu(z.datum, b.nr, 'Zahlung', gegen, k.debitoren, n, o); }
  }
  const aufwand = (tag, beleg, text, p, gegen, o, satz) => { for (const x of p) { bu(tag, beleg, text, x.fibu, gegen, x.netto + (brutto ? x.mwst : 0), {...o, satz, auftrag: anr(x.auftrag)}); if (!brutto) bu(tag, beleg, `Vorsteuer ${zahl(satz) || 0} %`, x.vst === 'm' ? k.vorsteuer : k.vorsteuer2, gegen, x.mwst, {...o, satz}); } };
  for (const e of alle('eingang')) { const o = {wer: lief(e)}, t = bar ? (e.stand === 'bezahlt' ? e.bezahltAm : '') : e.datum; aufwand(t, e.nr || '', e.text || 'Lieferantenrechnung', posten(e).map(x => ({...x, fibu: kostKonto(x.konto)})), bar ? k.bank : k.kreditoren, o, (m.saetze.find(s => s.id === e.mwst) || {}).satz); if (!bar && e.stand === 'bezahlt') bu(e.bezahltAm, e.nr || '', 'Zahlung', k.kreditoren, k.bank, Number(e.betrag) || 0, o); }
  for (const s of alle('spesen')) if (spesenZaehlt(s)) { const a = spesenArt(s.art), n = spesenNetto(s), o = {wer: pname(s.person)}, aus = (s.auszahlung || {}).datum; aufwand(bar ? aus : s.datum, 'Spesen', [a.name, s.text].filter(Boolean).join(': '), [{fibu: spKonto(a), vst: vstArt(a.konto), netto: n, mwst: r2(s.betrag - n), auftrag: s.auftrag}], bar ? k.bank : k.personal, o, spesenSatz(s)); if (!bar) bu(aus, 'Spesen', 'Ausbezahlt', k.personal, k.bank, Number(s.betrag) || 0, o); }
  return l.sort(nach(x => x.tag + '|' + x.beleg));
}
export const KONTEN = [['bank', 'Bank'], ['kasse', 'Kasse'], ['karte', 'Karte und Twint'], ['debitoren', 'Forderungen (offene Rechnungen)'], ['vorsteuer', 'Vorsteuer Material und Dienstleistungen'], ['vorsteuer2', 'Vorsteuer Investitionen und Betriebsaufwand'], ['kreditoren', 'Verbindlichkeiten (Lieferantenrechnungen)'], ['mwst', 'Geschuldete MWST'], ['personal', 'Spesen, die wir Mitarbeitenden schulden'], ['ertrag', 'Ertrag aus Aufträgen'], ['service', 'Ertrag aus Service und Reparaturen'], ['minderung', 'Skonto, Verluste und Rundung']];
export function kontosummen(l){ const m = {}, n = {}; for (const [k, t] of KONTEN) n[E('konten')[k]] = n[E('konten')[k]] || t; for (const a of E('kostenarten')) n[kostKonto(a.id)] = n[kostKonto(a.id)] || a.name; for (const a of E('spesen').arten) n[spKonto(a)] = n[spKonto(a)] || 'Spesen'; for (const b of l) for (const [k, i] of [[b.soll, 0], [b.haben, 1]]) (m[k] = m[k] || [0, 0])[i] = r2(m[k][i] + b.betrag); return Object.entries(m).sort(nach(x => x[0])).map(([k, [s, h]]) => ({konto: k, name: n[k] || '', soll: s, haben: h, saldo: r2(s - h)})); }

// ---------- Listen auf einen Stichtag ----------
export const offenAm = t => alle('belege').filter(b => b.art === 'rechnung' && b.fest && b.datum <= t && !(b.storno && b.storno.slice(0, 10) <= t)).map(b => ({b, total: belegSummen(b).total, offen: r2(belegSummen(b).total - summe((b.zahlungen || []).filter(z => z.datum <= t), z => z.betrag) - summe(alle('belege').filter(g => g.art === 'gutschrift' && g.fest && g.zu === b.id && g.datum <= t), g => belegSummen(g).total))})).filter(x => Math.abs(x.offen) > .004).sort(nach(x => x.b.datum));
export const schuldenAm = t => alle('eingang').filter(e => e.datum <= t && !(e.stand === 'bezahlt' && e.bezahltAm && e.bezahltAm <= t)).sort(nach(e => e.datum));
export const lagerAm = t => { const m = {}; for (const b of alle('bewegungen')) if ((b.datum || b.erstellt || '').slice(0, 10) <= t) m[b.artikel] = (m[b.artikel] || 0) + (Number(b.menge) || 0); return alle('artikel').map(a => ({a, menge: Math.round((m[a.id] || 0) * 1000) / 1000})).filter(x => x.menge > 0).map(x => ({...x, wert: r2(x.menge * (Number(x.a.ek) || 0))})).sort(nach(x => x.a.nr)); };
/** Begonnene Aufträge ohne Schlussrechnung: was bis zum Stichtag angefallen und was davon verrechnet ist */
export function arbeitAm(t){ const ko = {}, dazu = (id, x) => { if (id) ko[id] = (ko[id] || 0) + x; }; for (const z of alle('zeiten')) if (z.tag <= t) dazu(z.auftrag, z.min / 60 * stdKosten(z)); for (const e of alle('eingang')) if (e.datum <= t) for (const x of e.zuteilung || []) dazu(x.auftrag, Number(x.netto) || 0); for (const b of alle('bewegungen')) if ((b.datum || '') <= t) dazu(b.auftrag, -(Number(b.menge) || 0) * (Number(b.ek) || 0)); for (const s of alle('spesen')) if (spesenZaehlt(s) && s.datum <= t) dazu(s.auftrag, spesenNetto(s));
  return alle('auftraege').filter(a => (ko[a.id] || 0) > 1 && !(a.fertigAm && a.fertigAm <= t)).map(a => { const re = belegeVon(a.id).filter(b => b.fest && !b.storno && b.datum <= t); return {a, kosten: r2(ko[a.id]), verrechnet: r2(summe(re.filter(b => b.art === 'rechnung'), b => belegSummen(b).nettoRest) - summe(re.filter(b => b.art === 'gutschrift'), b => belegSummen(b).nettoRest)), schluss: re.some(b => b.art === 'rechnung' && b.typ !== 'akonto')}; }).filter(x => !x.schluss).sort(nach(x => x.a.nr)); }

// ---------- Unterlagen als ZIP ----------
const ENDUNG = {'application/pdf': 'pdf', 'image/jpeg': 'jpg', 'image/png': 'png', 'image/webp': 'webp'}, sauber = s => String(s || '').replace(/[\\/:*?"<>|\s]+/g, ' ').trim().slice(0, 80), nrA = id => (S.auftraege[id] || {}).nr || '';
const journalCsv = l => csv([['Datum', 'Beleg', 'Text', 'Soll', 'Haben', 'Betrag', 'MWST-Satz', 'Name', 'Auftrag'], ...l.map(b => [dat(b.tag), b.beleg, b.text, b.soll, b.haben, b.betrag.toFixed(2), b.satz, b.wer, b.auftrag])]);
export async function unterlagen({von, bis, belege = true}, sag = () => {}){
  const l = [], in_ = t => t && t >= von && t <= bis, j = journal(von, bis), am = dat(bis), ohne = [];
  sag('Buchungen'); l.push(['Buchungen.csv', journalCsv(j)], ['Kontosummen.csv', csv([['Konto', 'Bezeichnung', 'Soll', 'Haben', 'Saldo'], ...kontosummen(j).map(k => [k.konto, k.name, k.soll.toFixed(2), k.haben.toFixed(2), k.saldo.toFixed(2)])])]);
  l.push([`Offene Rechnungen am ${am}.csv`, csv([['Nummer', 'Kunde', 'Datum', 'Fällig', 'Total', 'Offen'], ...offenAm(bis).map(({b, total, offen}) => [b.nr, wer(b), dat(b.datum), dat(b.faellig), total, offen])])], [`Offene Lieferantenrechnungen am ${am}.csv`, csv([['Lieferant', 'Nummer', 'Datum', 'Fällig', 'Betrag'], ...schuldenAm(bis).map(e => [lief(e), e.nr, dat(e.datum), dat(e.faellig), e.betrag])])]);
  l.push([`Lager am ${am}.csv`, csv([['Nummer', 'Bezeichnung', 'Menge', 'Einheit', 'Einkaufspreis heute', 'Wert'], ...lagerAm(bis).map(({a, menge, wert}) => [a.nr, a.name, menge, a.einheit, a.ek, wert])])], [`Angefangene Arbeiten am ${am}.csv`, csv([['Auftrag', 'Bezeichnung', 'Kunde', 'Kosten bisher', 'Schon verrechnet ohne MWST'], ...arbeitAm(bis).map(x => [x.a.nr, x.a.titel, kname(S.kontakte[x.a.kunde]), x.kosten, x.verrechnet])])]);
  if (E('mwst').pflichtig) for (let k = periodeVon(von), n = 0; n < 14; n++, k = daneben(k, 1)) { const p = periode(k); if (p.von > bis) break; if (p.von < von || p.bis > bis) continue; const d = await mwstPdf(p, abrechnung(k), eingereicht(k)); l.push([d.name, d]); }
  if (belege) {
    const re = alle('belege').filter(b => b.fest && ['rechnung', 'gutschrift'].includes(b.art) && in_(b.datum)).sort(nach(b => b.nr)), ei = alle('eingang').filter(e => in_(e.datum)).sort(nach(e => e.datum)), sp = alle('spesen').filter(s => spesenZaehlt(s) && in_(s.datum)).sort(nach(s => s.datum)), ges = re.length + ei.length + sp.length; let n = 0;
    const datei = async (id, pfad, wo) => { const d = id && await dateiInhalt(id).catch(() => null); if (d) l.push([`${pfad}.${ENDUNG[d.type] || ENDUNG[(S.dateien[id] || {}).typ] || 'pdf'}`, d]); else ohne.push(wo); };
    for (const b of re) { sag('Rechnungen', ++n / ges); const d = await holePdf(b); l.push([`Rechnungen/${sauber(`${b.nr} ${wer(b)}`)}.pdf`, d]); }
    for (const e of ei) { sag('Lieferantenrechnungen', ++n / ges); await datei(e.datei, `Lieferantenrechnungen/${sauber(`${e.datum} ${lief(e)} ${e.nr || ''}`)}`, `${dat(e.datum)}  ${lief(e)}  ${e.nr || 'ohne Nummer'}  CHF ${geld(e.betrag)}`); }
    for (const s of sp) { sag('Spesen', ++n / ges); if (s.datei || !spesenArt(s.art).km) await datei(s.datei, `Spesen/${sauber(`${s.datum} ${pname(s.person)} ${spesenArt(s.art).name}`)}`, `${dat(s.datum)}  Spesen ${pname(s.person)}, ${spesenArt(s.art).name}  CHF ${geld(s.betrag)}`); }
    if (ohne.length) l.push(['Belege fehlen.txt', `Zu diesen Buchungen ist kein Beleg gespeichert:\r\n\r\n${ohne.join('\r\n')}\r\n`]);
  }
  sag('Datei wird geschrieben', 1); return {datei: await zipDatei(l), anzahl: l.length, ohne: ohne.length, namen: l.map(x => x[0])};
}

// ---------- Seite «MWST und Treuhand» ----------
const ziel = k => '#/zahlen/mwst/' + k, zelle = x => x == null ? '' : geld(x);
export function mwstSeite(key){
  const m = E('mwst'), of = offenePerioden(), p = periode(key) || of[0] || periode(periodeVon(heute())), pf = m.pflichtig, h = heute(), laeuft = p.bis >= h, ein = eingereicht(p.key), dv = recht('verkauf') > 1;
  const st = !pf ? '' : ein ? stand(`Eingereicht am ${dat(ein.am)}`, 'gut') : laeuft ? stand('Läuft noch') : p.faellig < h ? stand(`Überfällig seit ${dat(p.faellig)}`, 'rot') : stand(`Einreichen bis ${dat(p.faellig)}`, 'warn');
  const leiste = `<div class="planleiste"><div class="reihe">${knopf('', 'gehe', {z: 'zurueck', hilfe: 'Zeitraum zurück', d: {hin: ziel(daneben(p.key, -1))}})}${laeuft ? '' : knopf('', 'gehe', {z: 'weiter', hilfe: 'Zeitraum vor', d: {hin: ziel(daneben(p.key, 1))}})}<h2>${p.name}</h2></div>${st}</div>`;
  const treu = abschnitt('Für den Treuhänder', `<p class="text">Alles für den Abschluss in einer Datei: Buchungen mit Kontonummern, Rechnungen, Lieferantenrechnungen und Spesen als PDF oder Bild, dazu offene Rechnungen, Lager und angefangene Arbeiten auf den letzten Tag.</p><p class="reihe text">${knopf('Unterlagen zusammenstellen', 'treuhand', {z: 'laden', art: pf ? '' : 'haupt', d: {p: p.key}})}${knopf('Nur die Buchungen (CSV)', 'treuhand-csv', {art: 'leise', d: {p: p.key}})}</p><p class="leise-t text">${recht('einstellungen') > 1 ? `Die Kontonummern stehen unter ${link('Buchhaltung', '#/einstellungen/buchhaltung')}.` : 'Die Kontonummern stehen in den Einstellungen unter «Buchhaltung».'}</p>`);
  if (!pf) return leiste + treu;
  const r = abrechnung(p.key), n = r.vorgaenge.length, sp = r.vorgaenge.filter(e => e.spaeter), ent = alle('belege').filter(b => b.art === 'rechnung' && !b.fest && b.datum >= p.von && b.datum <= p.bis), frei = alle('spesen').filter(s => s.stand === 'eingereicht' && s.datum >= p.von && s.datum <= p.bis);
  // Eine eingereichte Abrechnung wird so gezeigt, wie sie eingereicht wurde
  const w = ein ? ein.werte : r, zl = (ein && ein.werte.zeilen || r.zeilen).map(z => { const i = r.zeilen.findIndex(x => x.nr === z.nr && x.t === z.t); return {...z, i, l: i < 0 ? [] : r.zeilen[i].l}; });
  const hin = (t, a = '') => `<p class="hin ${a}">${zeichen('achtung')}<span class="t">${t}</span></p>`, anders = ein && (Math.abs(r.betrag - ein.werte.betrag) > .05 || Math.abs(r.umsatz - ein.werte.umsatz) > .05);
  const pruefen = ein || laeuft || !n ? [] : [ent.length && `<li><a class="t" href="#/verkauf/rechnungen/entwurf">${mz(ent.length, 'Rechnung ist', 'Rechnungen sind')} noch ein Entwurf<small>Zählt erst, wenn sie fertiggestellt ist.</small></a></li>`, frei.length && `<li><a class="t" href="#/spesen/freigeben">${mz(frei.length, 'Spesenbeleg wartet', 'Spesenbelege warten')} auf die Freigabe<small>Die Vorsteuer daraus zählt erst danach.</small></a></li>`].filter(Boolean);
  return leiste + `<div class="werte">${wert(m.methode === 'saldo' ? 'Umsatz mit MWST' : 'Umsatz ohne MWST', 'CHF ' + geld(w.umsatz, 0))}${wert('Geschuldete Steuer', 'CHF ' + geld(w.steuer, 0))}${m.methode === 'saldo' ? '' : wert('Vorsteuer', 'CHF ' + geld(w.vorsteuer, 0), 'aus Einkauf und Spesen')}${wert(w.betrag < 0 ? 'Guthaben' : laeuft ? 'Bisher zu bezahlen' : 'Zu bezahlen', 'CHF ' + geld(Math.abs(w.betrag), 0), laeuft || ein ? `fällig am ${dat(p.faellig)}` : '')}</div>` +
    (m.methode === 'saldo' && !m.saldo ? hin(`Der bewilligte Saldosteuersatz fehlt noch. ${recht('einstellungen') > 1 ? link('Eintragen', '#/einstellungen/mwst') : 'Er wird in den Einstellungen unter «MWST» eingetragen.'}`) : '') +
    (anders ? hin(`Seit dem Einreichen wurden Belege aus diesem Zeitraum geändert. Eingereicht: CHF ${geld(ein.werte.betrag)}, jetzt: CHF ${geld(r.betrag)}. Den Unterschied meldest du im ESTV-Portal mit einer Korrekturabrechnung.`) : '') +
    (pruefen.length ? abschnitt('Vor dem Einreichen prüfen', `<ul class="liste">${pruefen.join('')}</ul>`) : '') +
    abschnitt('Abrechnung', !n && !ein ? '<p class="leise-t">In diesem Zeitraum ist nichts verbucht.</p>' : `<table class="tab mwstt"><thead><tr><th>Ziffer</th><th></th><th class="r">Umsatz</th><th class="r">Steuer</th></tr></thead><tbody>${zl.map(z => `<tr class="${z.k} ${z.l.length ? 'geht' : ''}"${z.l.length ? ` data-tu="mwst-belege" data-p="${p.key}" data-i="${z.i}" tabindex="0"` : ''}><td class="zi">${z.nr}</td><td class="h">${esc(z.t)}${z.l.length ? `<small>${mz(z.l.length, 'Beleg', 'Belege')}</small>` : ''}</td><td class="r um" data-t="Umsatz">${zelle(z.u)}</td><td class="r st" data-t="Steuer">${zelle(z.s)}</td></tr>`).join('')}</tbody></table>${sp.length ? `<p class="leise-t text">${mz(sp.length, 'Beleg', 'Belege')} mit älterem Datum ${sp.length === 1 ? 'zählt' : 'zählen'} hier mit, weil der frühere Zeitraum schon eingereicht war.</p>` : ''}
      <div class="reihe text">${ein || laeuft || !dv ? '' : knopf('Als eingereicht vermerken', 'mwst-ein', {art: 'haupt', z: 'haken', d: {p: p.key}})}${ein || laeuft ? '' : verweis('Zum ESTV-Portal', 'https://www.estv.admin.ch/de/mwst-online-abrechnen', {neu: true, z: 'extern'})}${knopf('PDF', 'mwst-pdf', {z: 'druck', d: {p: p.key}})}${ein && dv ? menue([['Vermerk «Eingereicht» entfernen', 'mwst-auf', {p: p.key}]]) : ''}</div>
      ${ein ? `<p class="leise-t text">Vermerkt von ${esc(pname(ein.von))}. Belege, die jetzt noch mit einem Datum aus diesem Zeitraum dazukommen, zählen in der nächsten Abrechnung.</p>` : laeuft ? `<p class="leise-t text">Stand heute. Abgerechnet wird ab dem ${dat(plus(p.bis, 1))}, bezahlt bis zum ${dat(p.faellig)}.</p>` : `<p class="leise-t text">Im ESTV-Portal trägst du die Beträge mit den gleichen Ziffern ein. Privatanteile, Subventionen und Leistungen aus dem Ausland (Bezugsteuer, Ziffer 383) kennt das Programm nicht, die ergänzt du dort.</p>`}`) + treu;
}
export const werteVon = r => ({umsatz: r.umsatz, steuer: r.steuer, vorsteuer: r.vorsteuer, betrag: r.betrag, zeilen: r.zeilen.map(({l, ...z}) => z)});
const vermerken = (key, x) => { const b = einstBasis('mwstperioden'); b[key] = x; speichere('einstellungen', b, `MWST ${periode(key).name}: ${x ? 'eingereicht' : 'Vermerk entfernt'}`); };
aktionen({
  'mwst-belege'(el, d){ const z = abrechnung(d.p).zeilen[+d.i]; return fenster({titel: `${z.nr ? 'Ziffer ' + z.nr + ': ' : ''}${z.t}`, k: 'breit', ja: null, nein: 'Schliessen', ohneFokus: true, inhalt: tabelle([{t: 'Beleg', k: 'h', f: e => `<a href="${e.ziel}">${esc(e.nr)}</a><small>${esc([e.wer, e.zusatz].filter(Boolean).join(', '))}</small>`}, {t: 'Datum', f: e => dat(e.tag)}, {t: 'Satz', k: 'r', f: e => `${zahl(e.satz) || 0} %`}, {t: 'Ohne MWST', k: 'r', f: e => geld(e.netto)}, {t: 'MWST', k: 'r', f: e => geld(e.mwst)}], [...z.l].sort(nach(e => e.tag + e.nr)), {fuss: `<tr><td class="h">Total</td><td></td><td></td><td class="r" data-t="Ohne MWST">${geld(summe(z.l, e => e.netto))}</td><td class="r" data-t="MWST">${geld(summe(z.l, e => e.mwst))}</td></tr>`})}); },
  async 'mwst-ein'(el, d){ const p = periode(d.p), r = abrechnung(d.p), of = offenePerioden()[0]; if (of && of.key < p.key && !await frage('Frühere Abrechnung offen', `${of.name} ist noch nicht als eingereicht vermerkt. Trotzdem weiter?`, 'Weiter')) return;
    await fenster({titel: `MWST ${p.name}`, k: 'klein', ja: 'Als eingereicht vermerken', inhalt: `<p class="text">${r.betrag < 0 ? 'Guthaben' : 'Zu bezahlen'}: <b>CHF ${geld(Math.abs(r.betrag))}</b>${r.betrag > 0 ? `, bis ${dat(p.faellig)}` : ''}</p><p class="leise-t">Danach bleibt diese Abrechnung so stehen. Belege, die du später mit einem Datum aus diesem Zeitraum erfasst, zählen in der nächsten.</p>`, fertig: () => { vermerken(d.p, {am: jetzt(), von: ICH().id, werte: werteVon(r)}); meldung(`MWST ${p.name} ist erledigt.`); }}); },
  async 'mwst-auf'(el, d){ if (await frage('Vermerk entfernen?', 'Die Abrechnung wird danach wieder neu gerechnet. Bei der Steuerverwaltung ändert sich nichts.', 'Entfernen')) vermerken(d.p, null); },
  async 'mwst-pdf'(el, d){ await pdfZeigen(await mwstPdf(periode(d.p), abrechnung(d.p), eingereicht(d.p))); },
  'treuhand-csv'(el, d){ const p = periode(d.p), l = journal(p.von, p.bis); if (!l.length) { meldung('In diesem Zeitraum ist nichts verbucht.', 'warn'); return; } laden(journalCsv(l), `Buchungen ${p.name}.csv`); },
  async treuhand(el, d){
    const p = periode(d.p), j = p.von.slice(0, 4); let r = null; const f = await fenster({titel: 'Unterlagen für den Treuhänder', ja: 'Datei erstellen', inhalt: felder({n: 'von', l: 'Von', t: 'datum', w: p.von, pflicht: true}, {n: 'bis', l: 'Bis', t: 'datum', w: p.bis > heute() ? heute() : p.bis, pflicht: true}, {n: 'belege', l: 'Mit allen Belegen', t: 'haken', w: true, k: 'ganz', hilfe: 'Rechnungen als PDF, dazu die fotografierten oder hochgeladenen Lieferantenrechnungen und Spesenbelege.'}) + `<p class="reihe text"><button type="button" class="k leise" data-jahr>Ganzes Jahr ${j}</button></p>`,
      nach: x => { $('[data-jahr]', x).onclick = () => { $('[name=von]', x).value = dat(j + '-01-01'); $('[name=bis]', x).value = dat(j + '-12-31' > heute() ? heute() : j + '-12-31'); }; },
      fertig: async (w, x) => { if (w.von > w.bis) { meldung('«Von» liegt nach «Bis».', 'warn'); return false; } const z = fortschritt(x); try { r = await unterlagen(w, (t, a = 0) => { if (!x.isConnected) throw new Error('Abgebrochen.'); z(t, a); }); } finally { const b = $('.laufbalken', x); if (b) b.remove(); } laden(r.datei, `Unterlagen ${w.von} bis ${w.bis}.zip`); return w; }});
    if (f && r) meldung(`Gespeichert, ${mz(r.anzahl, 'Datei', 'Dateien')}.${r.ohne ? ` ${mz(r.ohne, 'Beleg fehlt', 'Belege fehlen')}, siehe «Belege fehlen» in der Datei.` : ''}`, r.ohne ? 'warn' : ''); },
});
ZUTUN.push(() => { if (recht('zahlen') < 1 || recht('verkauf') < 2) return []; const h = heute(); return offenePerioden().map(p => { const t = tageZw(h, p.faellig), b = abrechnung(p.key).betrag; return {prio: t < 0 ? 1 : t <= 14 ? 2 : 3, z: 'verkauf', titel: `MWST ${p.name} abrechnen`, unter: `${t < 0 ? `Überfällig seit ${dat(p.faellig)}` : `Bis ${dat(p.faellig)}`}, ${b < 0 ? 'Guthaben' : 'zu bezahlen'} CHF ${geld(Math.abs(b), 0)}`, ziel: ziel(p.key), k: 'Abrechnen'}; }); });
SUCHE.push({titel: 'Büro', wenn: () => recht('zahlen') > 0, suche: t => t && /^(mwst|mehrwert|steuer|treuh|buchhalt|journal|abschluss|vorsteuer)/i.test(t) ? [{text: E('mwst').pflichtig ? 'MWST und Treuhand' : 'Treuhand', unter: 'Abrechnung und Unterlagen für den Treuhänder', ziel: '#/zahlen/mwst'}] : []});
