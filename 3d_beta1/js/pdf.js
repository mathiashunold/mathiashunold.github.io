/* Druckstücke als echtes PDF: Offerte, Auftragsbestätigung, Rechnung mit QR-Zahlteil, Mahnung, Bestellung, Abnahmeprotokoll,
   Arbeitsrapport, Spesenabrechnung, Etiketten. Gerechnet wird in Millimetern ab der oberen linken Blattecke. */
import {skript, geld, dat as datKurz, zahl, std, r2, summe, plus, heute, MON} from './kern.js';
import {S, E, hole, dateiInhalt} from './daten.js';
import {belegSummen, zNetto, planBrutto, offenerBetrag, spesenArt, spesenNetto, spesenSatz, MSTAND} from './rechnen.js';
import * as C from '../lib/codes.js';

const dat = s => datKurz(s).replace(/\b\d\b/g, z => '0' + z);   // auf Druckstücken immer 01.01.2027
const MM = 72 / 25.4, L = 22, R = 192, UNTEN = 272;
const kn = k => !k ? '' : k.firma || [k.vorname, k.nachname].filter(Boolean).join(' ');
// Standardschrift kann nur den westeuropäischen Zeichensatz
const ERSATZ = {'−': '-', '→': '->', '≤': '<=', '≥': '>=', '\u202f': ' ', '\u00a0': ' ', '✓': 'x', '\t': '  ', '′': "'", '″': '"'};
const rein = s => String(s ?? '').replace(/[^\x20-\x7e\xa1-\xff€‚ƒ„…†‡ˆ‰Š‹ŒŽ‘’“”•–—˜™š›œžŸ\n]/g, c => ERSATZ[c] ?? (c === '\r' ? '' : c.normalize('NFD').replace(/[^\x20-\x7e\xa1-\xff]/g, '') || '?'));
const farbe = h => { const n = parseInt(h.slice(1), 16); return PDFLib.rgb((n >> 16 & 255) / 255, (n >> 8 & 255) / 255, (n & 255) / 255); };

export class Blatt {
  static async neu(o = {}){
    await skript('lib/pdf-lib.min.js', 'PDFLib'); const b = new Blatt(); b.o = o; b.pdf = await PDFLib.PDFDocument.create(); b.f = await b.pdf.embedFont('Helvetica'); b.ff = await b.pdf.embedFont('Helvetica-Bold');
    b.firma = E('firma'); b.pdf.setTitle(rein(o.titel || '')); b.pdf.setAuthor(rein(b.firma.name)); b.pdf.setCreator(rein(E('app').name)); b.pdf.setLanguage('de-CH');
    b.schwarz = farbe('#171c1e'); b.grau = farbe('#566063'); b.akz = farbe(/^#[0-9a-f]{6}$/i.test(b.firma.akzent) ? b.firma.akzent : '#171c1e');
    if (b.firma.logo) try { b.logo = /^data:image\/png/.test(b.firma.logo) ? await b.pdf.embedPng(b.firma.logo) : await b.pdf.embedJpg(b.firma.logo); } catch(e) { console.warn('Logo', e); }
    b.seiten = []; b.neueSeite(true); return b;
  }
  neueSeite(erste){ this.s = this.pdf.addPage([210 * MM, 297 * MM]); this.seiten.push(this.s); this.y = 20; if (!erste && this.o.folge !== false) { this.t(L, 14, this.o.titel || '', {g: 9, farbe: this.grau}); this.linie(L, 17.500, R, 17.500, .5, this.grau); this.y = 26; } return this; }
  breite(t, g = 10, fett){ return (fett ? this.ff : this.f).widthOfTextAtSize(rein(t), g) / MM; }
  /** Schreibt eine Zeile; y = Grundlinie in mm von oben */
  t(x, y, text, o = {}){ const g = o.g || 10, z = rein(text).replace(/\n/g, ' '); if (!z) return; let px = x; if (o.r) px = x - this.breite(z, g, o.fett); else if (o.m) px = x - this.breite(z, g, o.fett) / 2; this.s.drawText(z, {x: px * MM, y: (297 - y) * MM, size: g, font: o.fett ? this.ff : this.f, color: o.farbe || this.schwarz}); }
  umbruch(text, b, g = 10, fett){ const aus = []; for (const abs of rein(text).split('\n')) { let z = ''; for (let w of abs.split(' ')) { const v = z ? z + ' ' + w : w; if (this.breite(v, g, fett) <= b) { z = v; continue; } if (z) aus.push(z); while (this.breite(w, g, fett) > b && w.length > 1) { let n = w.length - 1; while (n > 1 && this.breite(w.slice(0, n), g, fett) > b) n--; aus.push(w.slice(0, n)); w = w.slice(n); } z = w; } aus.push(z); } return aus; }
  platz(h){ if (this.y + h > (this.unten || UNTEN)) { this.neueSeite(); return true; } return false; }
  /** Absatz ab this.y; rückt this.y vor */
  absatz(text, o = {}){ if (!String(text || '').trim()) return this; const g = o.g || 10, zh = g * .3528 * 1.38; for (const z of this.umbruch(text, o.b || R - (o.x || L), g, o.fett)) { this.platz(zh); this.y += zh; this.t(o.x || L, this.y - zh * .24, z, o); } this.y += o.nach ?? 2; return this; }
  linie(x1, y1, x2, y2, d = .6, f = this.schwarz, dash){ this.s.drawLine({start: {x: x1 * MM, y: (297 - y1) * MM}, end: {x: x2 * MM, y: (297 - y2) * MM}, thickness: d, color: f, ...(dash ? {dashArray: dash} : {})}); }
  flaeche(x, y, b, h, f){ this.s.drawRectangle({x: x * MM, y: (297 - y - h) * MM, width: b * MM, height: h * MM, color: f}); }
  async bild(blob, x, y, b, h){ let e; const d = new Uint8Array(await blob.arrayBuffer()); try { e = d[0] === 0x89 ? await this.pdf.embedPng(d) : await this.pdf.embedJpg(d); } catch(x_) { return null; } const k = Math.min(b / e.width, h / e.height), w = e.width * k, hh = e.height * k; this.s.drawImage(e, {x: x * MM, y: (297 - y - hh) * MM, width: w * MM, height: hh * MM}); return {b: w, h: hh}; }
  strich(u, x, y, b, h){ if (!u || !u.s) return; const k = Math.min(b / u.b, h / u.h); for (const z of u.s) { if (z.length < 4) continue; let p = `M ${z[0] * k * MM} ${z[1] * k * MM}`; for (let i = 2; i < z.length; i += 2) p += ` L ${z[i] * k * MM} ${z[i + 1] * k * MM}`; this.s.drawSvgPath(p, {x: x * MM, y: (297 - y) * MM, borderColor: farbe('#10226b'), borderWidth: 1.2, borderLineCap: 1}); } }
  /** Briefkopf mit Adresse im Fenster */
  briefkopf(adr, o = {}){
    const f = this.firma, re = f.fenster !== 'links', xa = re ? 118 : L, xk = re ? L : 118; let y = 16;
    if (this.logo) { const k = Math.min(62 / this.logo.width, 21 / this.logo.height), b = this.logo.width * k, h = this.logo.height * k; this.s.drawImage(this.logo, {x: L * MM, y: (297 - 14 - h) * MM, width: b * MM, height: h * MM}); y = 14 + h + 6; if (!re) y = 14; } else { this.t(L, y + 5, f.name || '', {g: 16, fett: true, farbe: this.akz}); if (f.zusatz) this.t(L, y + 10.500, f.zusatz, {g: 9, farbe: this.grau}); y += re ? 17 : 0; }
    for (const z of [f.name, [f.strasse, f.hausnr].filter(Boolean).join(' '), [f.plz, f.ort].filter(Boolean).join(' '), f.tel, f.mail, f.web].filter(Boolean)) { this.t(xk, y, z, {g: 8.500, farbe: this.grau}); y += 3.900; }
    let ya = 52; const abs = [f.name, [f.strasse, f.hausnr].filter(Boolean).join(' '), [f.plz, f.ort].filter(Boolean).join(' ')].filter(Boolean).join(', '); this.t(xa, ya - 5, abs, {g: 6.500, farbe: this.grau}); for (const z of adr) { this.t(xa, ya, z, {g: 10.500}); ya += 4.900; }
    this.y = Math.max(ya + 10, y + 8, 88); if (o.titel) { this.t(L, this.y, o.titel, {g: 17, fett: true}); this.y += 4; }
  }
  angaben(l){ const zeilen = l.filter(x => x && x[1]); let y = this.y + 3.500; const h = Math.ceil(zeilen.length / 2); zeilen.forEach(([a, w], i) => { const x = i < h ? L : 110, yy = y + (i % h) * 5; this.t(x, yy, a, {g: 9, farbe: this.grau}); this.t(x + 32, yy, this.umbruch(w, i < h ? 54 : 50, 9.500)[0], {g: 9.500}); }); this.y = y + h * 5 + 3; }
  fuss(o = {}){ const f = this.firma, k = E('konto'), l = [f.name, f.uid ? (E('mwst').pflichtig && !/MWST/i.test(f.uid) ? f.uid + ' MWST' : f.uid) : '', k.iban || k.qriban ? 'IBAN ' + C.ibanForm(k.iban || k.qriban) : '', f.web].filter(Boolean).join('  ·  '); this.seiten.forEach((s, i) => { if (s.ohneFuss) return; this.s = s; this.t(L, 287, l, {g: 7.500, farbe: this.grau}); this.t(R, 287, `Seite ${i + 1} von ${this.seiten.length}`, {g: 7.500, farbe: this.grau, r: true}); }); }
  async fertig(name){ this.fuss(); const b = await this.pdf.save(); return new File([b], name.replace(/[\\/:*?"<>|]/g, '-') + '.pdf', {type: 'application/pdf'}); }
}

// ---------- Adressen ----------
export const adrZeilen = k => !k ? [] : [k.firma, [k.anrede === 'keine' ? '' : k.anrede, k.vorname, k.nachname].filter(Boolean).join(' '), k.adresszusatz, [k.strasse, k.hausnr].filter(Boolean).join(' '), [k.land && k.land !== 'CH' ? k.land + '-' + k.plz : k.plz, k.ort].filter(Boolean).join(' ')].filter(Boolean);
export const empfaenger = b => b.empf || hole('kontakte', b.kunde) || S.kontakte[b.kunde] || {};

// ---------- QR-Zahlteil ----------
export function referenz(nr){ const k = E('konto'), z = String(nr || '').replace(/\D/g, ''); if (k.qriban) { const vor = String(k.kundennr || '').replace(/\D/g, '').slice(0, 10), b = vor + z.slice(-(26 - vor.length)).padStart(26 - vor.length, '0'); return b + C.qrPruefziffer(b); } const r = String(nr || '').replace(/[^0-9A-Za-z]/g, '').toUpperCase().slice(0, 21); return 'RF' + C.scorPruefziffer(r) + r; }
const clip = (s, n) => String(s || '').trim().slice(0, n);
/** Angaben für den Swiss QR Code (Schema 2.0, strukturierte Adressen). Fehlt etwas, kommt {fehlt: Text} */
export function qrAngaben(b, betrag, text){
  const f = E('firma'), k = E('konto'), iban = (k.qriban || k.iban || '').replace(/\s/g, ''), e = empfaenger(b), eb = E('ebill');
  if (!iban) return {fehlt: 'In den Einstellungen fehlt das Bankkonto (IBAN).'}; if (!C.ibanGueltig(iban)) return {fehlt: 'Die IBAN in den Einstellungen ist ungültig.'};
  if (k.qriban && !C.istQrIban(iban)) return {fehlt: 'Die QR-IBAN in den Einstellungen ist keine QR-IBAN.'};
  if (!f.name || !f.plz || !f.ort || !f.strasse) return {fehlt: 'In den Einstellungen fehlt die Firmenadresse.'};
  const d = {currency: 'CHF', amount: r2(betrag), creditor: {account: iban, name: clip(f.name, 70), address: clip(f.strasse, 70), buildingNumber: clip(f.hausnr, 16) || undefined, zip: f.plz, city: clip(f.ort, 35), country: f.land || 'CH'}, reference: b.ref || referenz(b.nr)};
  if (text) d.message = clip(rein(text), 140);
  if (kn(e) && e.plz && e.ort && e.strasse) d.debtor = {name: clip(kn(e), 70), address: clip(e.strasse, 70), buildingNumber: clip(e.hausnr, 16) || undefined, zip: e.plz, city: clip(e.ort, 35), country: e.land || 'CH'};
  const id = ebillId(S.kontakte[b.kunde]); if (eb.an && id && !b.ohneEbill) d.av1 = 'eBill/B/' + id;
  return {d};
}
export const ebillId = k => k && k.ebill && k.ebill.an ? String(k.ebill.id || k.mail || '').trim().replace(/\s/g, '') : '';
function zahlteil(b, d){
  const T = C.texte.DE, y0 = 192, s = b.s, nz = (x, y, z, o) => b.t(x, y0 + y, z, {farbe: PDFLib.rgb(0, 0, 0), ...o}); s.ohneFuss = true;
  b.flaeche(0, y0, 210, 105, PDFLib.rgb(1, 1, 1)); const sw = PDFLib.rgb(0, 0, 0); b.linie(0, y0, 210, y0, .75, sw, [2, 2]); b.linie(62, y0, 62, 297, .75, sw, [2, 2]); b.t(105, y0 - 1.500, T.separate, {g: 7, m: true, farbe: b.grau});
  const adr = a => [a.name, [a.address, a.buildingNumber].filter(Boolean).join(' '), (a.country !== 'CH' ? a.country + '-' : '') + a.zip + ' ' + a.city];
  const block = (x, y, br, g1, g2, zl, titel, zeilen) => { nz(x, y, titel, {g: g1, fett: true}); y += zl; for (const z of zeilen) for (const u of b.umbruch(z, br, g2)) { nz(x, y, u, {g: g2}); y += zl; } return y + zl * .55; };
  const konto = [C.ibanForm(d.creditor.account), ...adr(d.creditor)], ref = C.refForm(d.reference);
  nz(5, 9, T.receipt, {g: 11, fett: true}); let y = 14.500; y = block(5, y, 52, 6, 8, 3.200, T.account, konto); y = block(5, y, 52, 6, 8, 3.200, T.reference, [ref]);
  if (d.debtor) block(5, y, 52, 6, 8, 3.200, T.payableBy, adr(d.debtor)); else { nz(5, y, T.payableByName, {g: 6, fett: true}); ecken(b, 5, y0 + y + 1.500, 52, 20); }
  nz(5, 70, T.currency, {g: 6, fett: true}); nz(5, 74, 'CHF', {g: 8}); nz(20, 70, T.amount, {g: 6, fett: true}); nz(20, 74, C.betragForm(d.amount), {g: 8}); nz(57, 84, T.acceptancePoint, {g: 6, fett: true, r: true});
  nz(67, 9, T.paymentPart, {g: 11, fett: true}); const q = C.qrRechnungMatrix(C.qrDaten(d)), m = 46 / q.n; for (let i = 0; i < q.n; i++) { let st = -1; for (let j = 0; j <= q.n; j++) { const an = j < q.n && q.an(j, i); if (an && st < 0) st = j; else if (!an && st >= 0) { b.flaeche(67 + st * m, y0 + 17 + i * m, (j - st) * m + .015, m + .015, sw); st = -1; } } }
  const c = 67 + 23, cy = y0 + 17 + 23, w = PDFLib.rgb(1, 1, 1); b.flaeche(c - 3.500, cy - 3.500, 7, 7, w); b.flaeche(c - 3, cy - 3, 6, 6, sw); b.flaeche(c - 1.945, cy - .585, 3.890, 1.170, w); b.flaeche(c - .585, cy - 1.945, 1.170, 3.890, w);
  nz(67, 70, T.currency, {g: 8, fett: true}); nz(67, 75, 'CHF', {g: 10}); nz(82, 70, T.amount, {g: 8, fett: true}); nz(82, 75, C.betragForm(d.amount), {g: 10});
  y = 8.500; y = block(118, y, 87, 8, 10, 4.100, T.account, konto); y = block(118, y, 87, 8, 10, 4.100, T.reference, [ref]); if (d.message) y = block(118, y, 87, 8, 10, 4.100, T.additionalInformation, [d.message]);
  if (d.debtor) block(118, y, 87, 8, 10, 4.100, T.payableBy, adr(d.debtor)); else { nz(118, y, T.payableByName, {g: 8, fett: true}); ecken(b, 118, y0 + y + 1.500, 65, 25); }
  if (d.av1) { nz(67, 92, 'eBill', {g: 7, fett: true}); nz(67 + b.breite('eBill', 7, true), 92, d.av1.slice(5, 92), {g: 7}); }
}
function ecken(b, x, y, w, h){ const l = 3, sw = PDFLib.rgb(0, 0, 0); for (const [a, c, dx, dy] of [[x, y, 1, 1], [x + w, y, -1, 1], [x, y + h, 1, -1], [x + w, y + h, -1, -1]]) { b.linie(a, c, a + l * dx, c, .75, sw); b.linie(a, c, a, c + l * dy, .75, sw); } }

// ---------- Offerte, Auftragsbestätigung, Rechnung, Gutschrift, Lieferschein ----------
function positionen(b, x, o){
  const kopf = () => { b.y += 5; b.t(L, b.y, 'Pos.', {g: 8.500, farbe: b.grau}); b.t(L + 11, b.y, 'Beschrieb', {g: 8.500, farbe: b.grau}); b.t(130, b.y, 'Menge', {g: 8.500, farbe: b.grau, r: true}); if (!o.ohnePreis) { b.t(165, b.y, 'Preis', {g: 8.500, farbe: b.grau, r: true}); b.t(R, b.y, 'Betrag CHF', {g: 8.500, farbe: b.grau, r: true}); } b.y += 2; b.linie(L, b.y, R, b.y, .8); b.y += 1.500; };
  kopf(); let n = 0;
  for (const z of x.zeilen) {
    const titel = z.art === 'titel', tx = L + (titel ? 0 : 11), br = titel ? R - L : z.art === 'text' ? R - tx : 78, g = titel ? 11 : 10, kopfz = b.umbruch(z.text || '', br, g, titel || !!z.beschrieb), text = z.beschrieb ? b.umbruch(z.beschrieb, br, 9) : [], h = kopfz.length * 4.700 + Math.min(text.length, 3) * 4.200 + 4;
    const alt = b.s; b.platz(h); if (b.s !== alt) kopf(); if (titel) b.y += 3; let y = b.y + 4.200; const y1 = y;
    if (z.art === 'pos') b.t(L, y1, String(++n), {farbe: b.grau}); if (z.art === 'option') b.t(L, y1, 'Option', {g: 8, farbe: b.grau});
    for (const t of kopfz) { b.t(tx, y, t, {g, fett: titel || !!z.beschrieb}); y += 4.700; }
    if (z.art === 'pos' || z.art === 'option') { b.t(130, y1, `${zahl(z.menge, 3)} ${z.einheit === 'pauschal' ? 'psch.' : z.einheit || ''}`, {r: true}); if (!o.ohnePreis) { b.t(165, y1, geld(z.preis), {r: true}); const bet = zNetto({...z, art: 'pos'}); b.t(R, y1, z.art === 'option' ? `(${geld(bet)})` : geld(bet), {r: true}); if (z.rabatt) b.t(165, y1 + 4.200, `- ${zahl(z.rabatt)} %`, {g: 8.500, farbe: b.grau, r: true}); } }
    for (const t of text) { if (y > (b.unten || UNTEN)) { b.neueSeite(); y = b.y + 4; } b.t(tx, y, t, {g: 9, farbe: b.grau}); y += 4.200; }
    b.y = y - 1.800; if (!titel) b.linie(L, b.y, R, b.y, .3, farbe('#d6dada'));
  }
}
function summenBlock(b, x, s){
  const z = (t, w, o = {}) => { b.platz(6); b.y += o.g ? 6.500 : 5; b.t(110, b.y, t, {g: o.g || 10, fett: o.fett}); b.t(R, b.y, w, {g: o.g || 10, fett: o.fett, r: true}); };
  b.platz(28); b.y += 2; if (s.abz.length) { z('Zwischentotal', geld(s.zwischen)); for (const a of s.abz) z(`${a.text || 'Rabatt'} ${zahl(a.proz)} %`, '-' + geld(a.betrag)); }
  if (s.frueher.length) {
    z('Gesamtbetrag ohne MWST', geld(s.netto)); for (const g of s.gruppen) if (g.satz) z(`MWST ${zahl(g.satz)} % auf ${geld(g.netto)}`, geld(g.mwst)); z('Gesamtbetrag inkl. MWST', geld(s.brutto), {fett: true});
    for (const f of s.frueher) { z(`abzüglich ${f.titel} ${f.nr}`, '-' + geld(f.total)); b.y += 3.800; b.t(110, b.y, `vom ${dat(f.datum)}, darin MWST ${geld(f.mwst)}`, {g: 8.500, farbe: b.grau}); }
    z('Restbetrag ohne MWST', geld(s.nettoRest)); for (const g of s.rg) if (g.satz) z(`MWST ${zahl(g.satz)} % auf ${geld(g.netto)}`, geld(g.mwst));
  } else if (s.gruppen.some(g => g.satz)) { z('Total ohne MWST', geld(s.netto)); for (const g of s.gruppen) if (g.satz) z(`MWST ${zahl(g.satz)} % auf ${geld(g.netto)}`, geld(g.mwst)); }
  if (Math.abs(s.rundung) >= .005) z('Rundung', geld(s.rundung).replace('−', '-'));
  b.y += 2.500; b.linie(110, b.y, R, b.y, 1); z(x.art === 'rechnung' ? 'Zu bezahlen CHF' : x.art === 'gutschrift' ? 'Gutschrift CHF' : s.gruppen.some(g => g.satz) ? 'Total CHF inkl. MWST' : 'Total CHF', geld(s.total), {fett: true, g: 12.500}); b.y += x.art === 'rechnung' ? 3.500 : 5;
}
export async function belegPdf(x){
  const a = hole('auftraege', x.auftrag), p = hole('team', x.zust), s = belegSummen(x), re = x.art === 'rechnung', ohnePreis = x.art === 'lieferschein', titel = `${x.titel}${x.nr ? ' ' + x.nr : ' (Entwurf)'}`, b = await Blatt.neu({titel}), wo = a ? a.objektAdresse || a.objekt : '';
  b.briefkopf(adrZeilen(empfaenger(x)), {titel});
  b.angaben([['Datum', dat(x.datum)], ['Auftrag', a ? a.nr + ' ' + a.titel : ''], ['Objekt', x.objekt || wo], ['Kontaktperson', p ? p.name : ''], ['Telefon', p && x.kontaktZeilen ? p.tel : ''], ['E-Mail', p && x.kontaktZeilen ? p.mail : ''], [x.art === 'offerte' ? 'Gültig bis' : re ? 'Zahlbar bis' : '', x.art === 'offerte' ? dat(x.gueltig) : re ? dat(x.faellig || plus(x.datum, x.frist)) : ''], ['Ihre Referenz', x.ihreRef]]);
  if (x.betreff) b.absatz(x.betreff, {g: 12, fett: true, nach: 2.500}); b.absatz(x.kopf, {nach: 1}); positionen(b, x, {ohnePreis}); if (!ohnePreis) summenBlock(b, x, s);
  if (re && x.fest) { const t = [`Zahlbar bis ${dat(x.faellig)} ohne Abzug.`]; if (x.skonto && x.skonto.proz) t.push(`Bei Zahlung bis ${dat(plus(x.datum, x.skonto.tage))} gewähren wir ${zahl(x.skonto.proz)} % Skonto: CHF ${geld(s.total * (1 - x.skonto.proz / 100))}.`); b.absatz(t.join(' ')); }
  if ((x.art === 'offerte' || x.art === 'ab') && (x.plan || []).length) { b.platz(12 + x.plan.length * 5); b.absatz('Zahlungsplan', {fett: true, nach: .5}); x.plan.forEach((t, i) => { b.platz(6); b.y += 4.800; b.t(L, b.y, t.text, {g: 9.500}); b.t(150, b.y, zahl(t.proz) + ' %', {g: 9.500, r: true}); b.t(R, b.y, 'CHF ' + geld(planBrutto(x, i)), {g: 9.500, r: true}); }); b.y += 5; b.absatz(`Beträge inkl. MWST. Zahlbar innert ${x.frist} Tagen${x.skonto && x.skonto.proz ? `, ${zahl(x.skonto.proz)} % Skonto innert ${x.skonto.tage} Tagen` : ''}.`, {g: 9, farbe: b.grau}); }
  b.absatz(x.fuss, {nach: 4});
  if (x.art === 'offerte' || x.art === 'lieferschein') { b.platz(26); b.y += 4; b.t(L, b.y, x.art === 'offerte' ? 'Auftrag gemäss dieser Offerte erteilt:' : 'Ware erhalten:', {g: 9.500, fett: true}); b.y += 16; b.linie(L, b.y, 92, b.y, .5); b.linie(110, b.y, R, b.y, .5); b.t(L, b.y + 4, 'Ort und Datum', {g: 8.500, farbe: b.grau}); b.t(110, b.y + 4, 'Unterschrift', {g: 8.500, farbe: b.grau}); b.y += 8; }
  if ((x.art === 'offerte' || x.art === 'ab') && E('texte').agb) { b.neueSeite(); b.absatz('Allgemeine Bedingungen', {g: 12, fett: true}); b.absatz(E('texte').agb, {g: 8.500}); }
  let hinweis = '';
  if (re && s.total > 0) { const offen = x.fest ? offenerBetrag(x) : s.total, q = qrAngaben(x, offen > 0 ? offen : s.total, `${x.titel} ${x.nr || ''}`); if (q.fehlt) hinweis = q.fehlt; else if (x.fest && !x.stempel) { if (b.y > 188.500) b.neueSeite(); zahlteil(b, q.d); } }
  const stempel = x.stempel || (!x.fest && (re || x.art === 'gutschrift') ? 'ENTWURF' : ''); if (stempel) for (const st of b.seiten) st.drawText(stempel, {x: 60 * MM, y: 120 * MM, size: 90, font: b.ff, color: farbe('#e2e5e5'), rotate: PDFLib.degrees(38), opacity: .6});
  const datei = await b.fertig(`${x.titel} ${x.nr || 'Entwurf'} ${kn(empfaenger(x))}`.trim()); datei.hinweis = hinweis; return datei;
}
export async function mahnPdf(x, m){
  const st = E('mahnung').stufen[m.stufe] || {name: 'Mahnung'}, s = belegSummen(x), offen = offenerBetrag(x), tot = r2(offen + (m.gebuehr || 0)), b = await Blatt.neu({titel: `${st.name} zu ${x.titel} ${x.nr}`});
  b.briefkopf(adrZeilen(empfaenger(x)), {titel: st.name}); b.angaben([['Datum', dat(m.datum)], ['Rechnung', x.nr], ['Rechnungsdatum', dat(x.datum)], ['War zahlbar bis', dat(x.faellig)]]); b.absatz(st.text, {nach: 5});
  const z = (t, w, o = {}) => { b.y += 6; b.t(L, b.y, t, o); b.t(R, b.y, geld(w), {...o, r: true}); }; b.linie(L, b.y, R, b.y, .8); z(`${x.titel} ${x.nr} vom ${dat(x.datum)}`, s.total); if (offen !== s.total) z('Bereits bezahlt oder gutgeschrieben', offen - s.total); if (m.gebuehr) z('Mahngebühr', m.gebuehr); b.y += 2; b.linie(L, b.y, R, b.y, .8); z('Offener Betrag CHF', tot, {fett: true, g: 12}); b.y += 8;
  b.absatz('Freundliche Grüsse'); b.absatz(E('firma').name); const q = qrAngaben(x, tot, `${st.name} zu ${x.nr}`); if (!q.fehlt) { if (q.d.av1) q.d.av1 = q.d.av1.replace('eBill/B/', 'eBill/R/'); if (b.y > 188.500) b.neueSeite(); zahlteil(b, q.d); } return b.fertig(`${st.name} ${x.nr}`);
}
export async function bestellPdf(x){
  const l = hole('kontakte', x.lieferant) || {}, t = E('texte').bestellung, a = hole('auftraege', x.auftrag), p = hole('team', x.von), b = await Blatt.neu({titel: `${t.titel} ${x.nr}`}); b.briefkopf(adrZeilen(l), {titel: `${t.titel} ${x.nr}`});
  b.angaben([['Datum', dat(x.datum)], ['Liefertermin', dat(x.liefer)], ['Kommission', a ? a.nr + ' ' + a.titel : ''], ['Besteller', p ? p.name : ''], ['Unsere Kundennr.', l.unsereNr]]); b.absatz(t.kopf, {nach: 1});
  positionen(b, {zeilen: x.zeilen.map(z => { const ar = hole('artikel', z.artikel); return {art: 'pos', text: z.text || (ar || {}).name, beschrieb: z.liefNr || (ar && ar.liefNr) ? 'Ihre Artikelnummer ' + (z.liefNr || ar.liefNr) : '', menge: z.menge, einheit: z.einheit, preis: z.ek}; })}, {ohnePreis: !x.zeilen.some(z => z.ek)}); b.y += 6;
  if (x.lieferAn) b.absatz('Lieferadresse: ' + x.lieferAn); b.absatz(x.notiz); b.absatz(t.fuss); return b.fertig(`${t.titel} ${x.nr} ${kn(l)}`);
}

// ---------- Protokolle ----------
function unterschriften(b, l){ if (b.y + 37 > 281) b.neueSeite(); b.y += 6; const y = b.y; l.forEach((u, i) => { const x = i ? 112 : L; if (u.bild) b.strich(u.bild, x, y, 74, 22); b.linie(x, y + 23, x + 76, y + 23, .5); b.t(x, y + 27, `${u.rolle}: ${u.name || ''}`, {g: 9}); if (u.zeit) b.t(x, y + 31, `${dat(u.zeit)}, ${new Date(u.zeit).toLocaleTimeString('de-CH', {hour: '2-digit', minute: '2-digit'})} Uhr`, {g: 8, farbe: b.grau}); }); b.y = y + 36; }
export async function abnahmePdf(x){
  const a = hole('auftraege', x.auftrag) || {}, k = hole('kontakte', a.kunde) || {}, g = E('garantie'), m = Object.values(S.maengel).filter(m => !m.weg && (x.maengel || []).includes(m.id)).sort((p, q) => p.nr - q.nr), b = await Blatt.neu({titel: `Abnahmeprotokoll ${x.nr}`});
  b.briefkopf(adrZeilen(k), {titel: `Abnahmeprotokoll ${x.nr}`}); b.angaben([['Datum', dat(x.datum)], ['Auftrag', `${a.nr} ${a.titel}`], ['Objekt', a.objekt], ['Kunde', kn(k)]]);
  b.absatz('Anwesend', {fett: true, nach: .5}); b.absatz((x.anwesende || []).filter(p => p.name).map(p => p.name + (p.rolle ? ` (${p.rolle})` : '')).join(', ') || 'Keine Angaben', {nach: 4});
  b.absatz('Ergebnis', {fett: true, nach: .5}); b.absatz({ok: 'Das Werk ist abgenommen.', mangel: `Das Werk ist mit den unten aufgeführten Mängeln abgenommen (${m.length}).`, nicht: 'Das Werk ist nicht abgenommen. Nach der Behebung der Mängel findet eine neue Abnahme statt.'}[x.ergebnis] || '', {g: 11, nach: 4});
  if (x.bemerkung) { b.absatz('Bemerkungen', {fett: true, nach: .5}); b.absatz(x.bemerkung, {nach: 4}); }
  if (m.length) { b.absatz('Mängel', {fett: true, g: 12, nach: 1}); for (const z of m) { const fotos = []; for (const id of (z.fotos || []).slice(0, 3)) { const f = await dateiInhalt(id); if (f) fotos.push(f); } b.platz(fotos.length ? 44 : 22); b.linie(L, b.y + 1, R, b.y + 1, .4); b.y += 3; const y = b.y; b.absatz(`${z.nr}. ${z.ort || 'Ohne Ort'}`, {fett: true, b: 100, nach: .5}); b.absatz(z.beschrieb, {b: 100, nach: 1}); b.absatz(`Zuständig: ${(hole('team', z.zust) || {}).name || 'offen'} · Frist: ${dat(z.frist) || 'offen'} · ${MSTAND[z.stand][0]}`, {g: 9, farbe: b.grau, b: 100, nach: 1}); let fx = 126; for (const f of fotos) { await b.bild(f, fx, y, fotos.length > 1 ? 21 : 66, 38); fx += 22.500; } if (fotos.length) b.y = Math.max(b.y, y + 40); } b.y += 3; }
  if (x.ergebnis !== 'nicht' && x.garantieBis) { b.platz(16); b.absatz('Garantie', {fett: true, nach: .5}); b.absatz(`Garantiefrist bis ${dat(x.garantieBis)}${x.verdecktBis ? `, für verdeckte Mängel bis ${dat(x.verdecktBis)}` : ''}.`, {nach: 3}); }
  b.absatz(g.text, {g: 9, farbe: b.grau}); const u = x.unterschriften || {}; unterschriften(b, [{rolle: 'Kunde', ...(u.kunde || {})}, {rolle: 'Für den Unternehmer', ...(u.monteur || {})}]); return b.fertig(`Abnahmeprotokoll ${x.nr} ${kn(k)}`);
}
export async function rapportPdf(a, o){
  const s = a.service || {}, r = s.rapport || {}, k = hole('kontakte', a.kunde) || {}, b = await Blatt.neu({titel: `Arbeitsrapport ${a.nr}`}); b.briefkopf(adrZeilen(k), {titel: `Arbeitsrapport ${a.nr}`});
  b.angaben([['Datum', dat(r.datum || heute())], ['Ausgeführt durch', (hole('team', s.monteur) || {}).name], ['Einsatzort', s.ort], ['Art', s.verrechnen === 'garantie' ? 'Garantie, nicht verrechenbar' : 'Verrechenbar']]);
  b.absatz('Problem', {fett: true, nach: .5}); b.absatz([a.titel, s.problem].filter(Boolean).join('\n'), {nach: 3}); b.absatz('Ausgeführte Arbeiten', {fett: true, nach: .5}); b.absatz(r.text || '', {nach: 3});
  const liste = (t, l) => { if (!l.length) return; b.platz(14 + 5 * Math.min(l.length, 3)); b.absatz(t, {fett: true, nach: 0}); b.linie(L, b.y + .5, R, b.y + .5, .6); for (const [x, w] of l) { b.platz(6); b.y += 5.200; b.t(L, b.y, b.umbruch(x, 130, 10)[0]); b.t(R, b.y, w, {r: true}); } b.y += 5; };
  liste('Arbeitszeit', o.zeiten); liste('Material', o.material); if (r.fahrt) liste('Anfahrt', [[E('service').fahrtText, '1']]);
  for (const id of o.fotos.slice(0, 6)) { const f = await dateiInhalt(id); if (!f) continue; if (!b.reihe || b.reihe >= 3 || b.fy == null) { b.platz(48); b.fy = b.y; b.reihe = 0; b.y += 46; } await b.bild(f, L + b.reihe * 58, b.fy, 54, 42); b.reihe++; }
  b.platz(56); b.absatz(E('service').text, {g: 9, farbe: b.grau}); unterschriften(b, [{rolle: 'Kunde', ...(r.kunde || {})}, {rolle: 'Monteur', name: (hole('team', s.monteur) || {}).name, ...(r.monteur || {})}]); return b.fertig(`Arbeitsrapport ${a.nr} ${kn(k)}`);
}
export async function spesenPdf(p, monat, l, o = {}){
  const [j, m] = monat.split('-'), t = `Spesenabrechnung ${MON[m - 1]} ${j}`, b = await Blatt.neu({titel: `${t} ${p.name}`}), f = b.firma; b.t(L, 22, f.name || '', {g: 10, farbe: b.grau}); b.y = 34; b.t(L, b.y, t, {g: 17, fett: true}); b.y += 7; b.t(L, b.y, p.name, {g: 12}); b.y += 5;
  const kopf = () => { b.y += 5; [['Datum', L], ['Beleg', L + 20], ['Art und Zweck', L + 32], ['Auftrag', 122]].forEach(([x, y]) => b.t(y, b.y, x, {g: 8.500, farbe: b.grau})); b.t(172, b.y, 'MWST', {g: 8.500, farbe: b.grau, r: true}); b.t(R, b.y, 'CHF', {g: 8.500, farbe: b.grau, r: true}); b.y += 2; b.linie(L, b.y, R, b.y, .8); }; kopf(); let n = 0; const belege = [];
  for (const s of l) { const ar = spesenArt(s.art), au = hole('auftraege', s.auftrag), z = b.umbruch(ar.name + (s.km ? `, ${zahl(s.km)} km zu ${geld(s.ansatz)}` : '') + (s.text ? ': ' + s.text : ''), 66, 9.500), h = Math.max(1, z.length) * 4.500 + 2; const alt = b.s; b.platz(h); if (alt !== b.s) kopf(); const y = b.y + 5; b.t(L, y, dat(s.datum), {g: 9.500}); if (s.datei) { belege.push([++n, s]); b.t(L + 20, y, String(n), {g: 9.500}); } z.forEach((q, i) => b.t(L + 32, y + i * 4.500, q, {g: 9.500})); b.t(122, y, au ? au.nr : 'Allgemein', {g: 9.500}); b.t(172, y, geld(s.betrag - spesenNetto(s)), {g: 9.500, r: true}); b.t(R, y, geld(s.betrag), {g: 9.500, r: true}); b.y += h; b.linie(L, b.y + .8, R, b.y + .8, .3, farbe('#d6dada')); b.y += .8; }
  b.y += 7; b.t(122, b.y, 'Total CHF', {fett: true, g: 11}); b.t(172, b.y, geld(summe(l, s => s.betrag - spesenNetto(s))), {r: true}); b.t(R, b.y, geld(summe(l, s => s.betrag)), {fett: true, g: 11, r: true}); b.y += 6;
  const gr = {}; for (const s of l) gr[spesenArt(s.art).name] = (gr[spesenArt(s.art).name] || 0) + Number(s.betrag); b.platz(10 + 5 * Object.keys(gr).length); for (const [k, v] of Object.entries(gr)) { b.y += 5; b.t(122, b.y, k, {g: 9, farbe: b.grau}); b.t(R, b.y, geld(v), {g: 9, farbe: b.grau, r: true}); }
  b.y += 8; b.platz(34); if (o.freigaben) b.absatz('Freigegeben durch: ' + o.freigaben, {g: 9, farbe: b.grau}); b.y += 16; b.linie(L, b.y, 92, b.y, .5); b.linie(110, b.y, R, b.y, .5); b.t(L, b.y + 4, p.name, {g: 8.500, farbe: b.grau}); b.t(110, b.y + 4, 'Ausbezahlt am / Unterschrift', {g: 8.500, farbe: b.grau});
  let i = 0; for (const [nr, s] of belege) { const d = await dateiInhalt(s.datei); if (!d) continue; if (/pdf$/.test(d.type)) { try { const q = await PDFLib.PDFDocument.load(await d.arrayBuffer(), {ignoreEncryption: true}), [e] = await b.pdf.embedPdf(q, [0]); if (i % 2 === 0) b.neueSeite(); const x = i % 2 ? 110 : L, k = Math.min(80 * MM / e.width, 220 * MM / e.height); b.t(x, 32, `Beleg ${nr}`, {fett: true}); b.s.drawPage(e, {x: x * MM, y: (297 - 36) * MM - e.height * k, width: e.width * k, height: e.height * k}); i++; } catch(x) { console.warn(x); } } else { if (i % 2 === 0) b.neueSeite(); const x = i % 2 ? 110 : L; b.t(x, 32, `Beleg ${nr}`, {fett: true}); await b.bild(d, x, 36, 80, 220); i++; } }
  return b.fertig(`Spesen ${monat} ${p.name}`);
}

/** MWST-Abrechnung einer Periode: Ziffern wie im Formular, danach die Belege dahinter. ein = Vermerk «Eingereicht» */
export async function mwstPdf(p, r, ein){
  const m = E('mwst'), saldo = m.methode === 'saldo', t = `MWST-Abrechnung ${p.name}`, b = await Blatt.neu({titel: t}), f = b.firma, hell = farbe('#d6dada'), z0 = ein && ein.werte.zeilen || r.zeilen; b.t(L, 22, f.name || '', {g: 10, farbe: b.grau}); b.y = 34; b.t(L, b.y, t, {g: 17, fett: true}); b.y += 5;
  b.angaben([['Zeitraum', `${dat(p.von)} bis ${dat(p.bis)}`], ['MWST-Nummer', f.uid], ['Zahlbar bis', dat(p.faellig)], ['Methode', saldo ? `Saldosteuersatz ${zahl(m.saldo) || 0} %` : 'Effektiv, mit Vorsteuer'], ['Nach', m.basis === 'vereinnahmt' ? 'Zahlungseingang' : 'Rechnungsdatum'], ['Eingereicht', ein ? dat(ein.am) : 'noch nicht']]);
  const kopf = sp => { b.y += 6; for (const [x, y, re] of sp) b.t(y, b.y, x, {g: 8.500, farbe: b.grau, r: re}); b.y += 2; b.linie(L, b.y, R, b.y, .8); };
  kopf([['Ziffer', L], ['Umsatz CHF', 160, 1], ['Steuer CHF', R, 1]]);
  for (const z of z0) { const fett = !!z.k, zl = b.umbruch(z.t, 90, 10, fett), h = zl.length * 4.800 + 2.400; b.platz(h); if (z.k === 'ztotal') { b.linie(L, b.y, R, b.y, .8); } b.t(L, b.y + 5, z.nr, {fett}); zl.forEach((x, i) => b.t(L + 16, b.y + 5 + i * 4.800, x, {fett})); if (z.u != null) b.t(160, b.y + 5, geld(z.u), {r: true, fett}); if (z.s != null) b.t(R, b.y + 5, geld(z.s), {r: true, fett}); b.y += h; b.linie(L, b.y, R, b.y, .3, hell); }
  b.y += 5; b.absatz('Zusammengestellt aus den verbuchten Belegen. Eingereicht wird die Abrechnung online im ESTV-Portal. Bezugsteuer, Privatanteile und Subventionen sind nicht enthalten.', {g: 9, farbe: b.grau});
  const l = r.zeilen.filter(z => z.l.length && z.nr !== '200' || (saldo && z.nr === '200' && z.l.length)); if (!l.length) return b.fertig(t);
  b.neueSeite(); b.absatz('Belege', {g: 13, fett: true, nach: 0}); const sp = [['Datum', L], ['Beleg', L + 20], ['Name', L + 52], ['Satz', 138, 1], ['Ohne MWST', 166, 1], ['MWST', R, 1]];
  for (const z of l) { b.platz(26); b.y += 4; b.absatz(`${z.nr ? z.nr + '  ' : ''}${z.t}`, {fett: true, nach: -3}); kopf(sp); for (const e of [...z.l].sort((x, y) => (x.tag + x.nr).localeCompare(y.tag + y.nr))) { const alt = b.s; b.platz(5); if (alt !== b.s) kopf(sp); b.y += 4.600; b.t(L, b.y, dat(e.tag), {g: 9}); b.t(L + 20, b.y, b.umbruch(e.nr, 30, 9)[0], {g: 9}); b.t(L + 52, b.y, b.umbruch([e.wer, e.zusatz].filter(Boolean).join(', '), 58, 9)[0], {g: 9}); b.t(138, b.y, `${zahl(e.satz) || 0} %`, {g: 9, r: true}); b.t(166, b.y, geld(e.netto), {g: 9, r: true}); b.t(R, b.y, geld(e.mwst), {g: 9, r: true}); } b.y += 2; b.linie(L, b.y, R, b.y, .3, hell); b.y += 4.600; b.t(L, b.y, 'Total', {g: 9, fett: true}); b.t(166, b.y, geld(summe(z.l, e => e.netto)), {g: 9, r: true, fett: true}); b.t(R, b.y, geld(summe(z.l, e => e.mwst)), {g: 9, r: true, fett: true}); b.y += 3; }
  return b.fertig(t);
}

/** QR-Code als zusammenhängende Balken je Zeile, so entstehen keine feinen Lücken */
function qrBalken(text, g, balken){ const q = C.qrMatrix(text), z = g / q.n; for (let r = 0; r < q.n; r++) for (let c = 0; c < q.n; c++) if (q.an(c, r)) { let e = c; while (e < q.n && q.an(e, r)) e++; balken(c * z, r * z, (e - c) * z, z + .02); c = e; } }

// ---------- Auftragsblatt für die Werkstatt ----------
/** Ohne Preise. Der QR-Code enthält die Auftragsnummer: Scannen öffnet den Auftrag in der App */
export async function auftragsblattPdf(a, o){
  const b = await Blatt.neu({titel: `Auftrag ${a.nr} ${a.titel}`}), k = hole('kontakte', a.kunde) || {}, g = 30; qrBalken(a.nr, g, (x, y, w, h) => b.flaeche(R - g + x, 14 + y, w, h, b.schwarz)); b.t(R - g / 2, 48, 'Mit der App scannen', {g: 7.500, m: true, farbe: b.grau});
  b.t(L, 20, b.firma.name || '', {g: 9.500, farbe: b.grau}); b.t(L, 31, a.nr, {g: 24, fett: true}); b.y = 33.500; for (const t of b.umbruch(a.titel, R - g - L - 6, 15, true).slice(0, 2)) { b.y += 6.500; b.t(L, b.y, t, {g: 15, fett: true}); }
  b.y = Math.max(b.y + 4, 52); b.angaben([['Kunde', kn(k)], ['Telefon', k.tel], ['Montageort', a.objekt || adrZeilen(k).slice(-2).join(', ')], ['Projektleitung', (hole('team', a.pl) || {}).name], ['Montage', a.montage ? dat(a.montage) + (a.montageBis && a.montageBis !== a.montage ? ' bis ' + dat(a.montageBis) : '') : 'noch offen'], ['Gedruckt am', dat(heute())]]);
  const titel = t => { b.platz(20); b.y += 3; b.absatz(t, {fett: true, g: 11, nach: 0}); b.linie(L, b.y + .5, R, b.y + .5, .8); b.y += 1.500; }, zeile = (l, r, kasten) => { const zl = b.umbruch(l, kasten ? 138 : 143, 10); b.platz(5 * zl.length + 1.500); zl.forEach((t, i) => { b.y += 5; b.t(kasten ? L + 6 : L, b.y, t); if (!i) { if (kasten) b.s.drawRectangle({x: L * MM, y: (297 - b.y - .4) * MM, width: 3.4 * MM, height: 3.4 * MM, borderWidth: .8, borderColor: b.schwarz}); if (r) b.t(R, b.y, r, {r: true}); } }); b.y += 1; };
  if (a.text) { titel('Beschreibung'); b.y += 1; b.absatz(a.text); }
  if (o.positionen.length) { titel('Positionen'); let n = 0; for (const p of o.positionen) { if (p.art === 'titel') { b.platz(12); b.y += 1.500; b.absatz(p.text, {fett: true, nach: .5}); continue; } if (p.art === 'text') { b.absatz(p.text, {g: 9, farbe: b.grau}); continue; }
    n++; const zl = b.umbruch(p.text, 128, 10, true), bz = p.beschrieb ? b.umbruch(p.beschrieb, 128, 9) : []; b.platz(5 * zl.length + Math.min(3, bz.length) * 4.200 + 2); b.y += 5; b.t(L, b.y, String(n)); zl.forEach((t, i) => { if (i) b.y += 5; b.t(L + 8, b.y, t, {fett: true}); if (!i) b.t(R, b.y, `${zahl(p.menge)} ${p.einheit || ''}`, {r: true}); }); for (const t of bz) { b.platz(4.200); b.y += 4.200; b.t(L + 8, b.y, t, {g: 9, farbe: b.grau}); } b.y += 1.800; } }
  if (o.stunden.length) { titel('Vorgesehene Stunden'); for (const [n, s] of o.stunden) zeile(n, s); } if (o.einsaetze.length) { titel('Eingeplant'); for (const [n, s] of o.einsaetze) zeile(n, s); } if (o.material.length) { titel('Bestelltes Material'); for (const [n, s] of o.material) zeile(n, s); } if (o.aufgaben.length) { titel('Offene Aufgaben'); for (const [n, s] of o.aufgaben) zeile(n, s, true); }
  titel('Notizen'); b.platz(40); for (let i = 0; i < 5; i++) { b.y += 8.500; b.linie(L, b.y, R, b.y, .3, farbe('#b9c0c1')); } return b.fertig(`Auftrag ${a.nr} ${a.titel}`);
}

// ---------- Etiketten ----------
/** format: a4 (3 × 8 Etiketten 70 × 37 mm) oder rolle (62 × 29 mm je Seite) */
export async function etikettenPdf(l, format = 'a4', start = 0){
  await skript('lib/pdf-lib.min.js', 'PDFLib'); const pdf = await PDFLib.PDFDocument.create(), f = await pdf.embedFont('Helvetica'), ff = await pdf.embedFont('Helvetica-Bold'), rolle = format === 'rolle', b = Object.assign(new Blatt(), {f, ff}); let s, i = rolle ? 0 : start;
  for (const a of l) { const bx = rolle ? 62 : 70, hy = rolle ? 29 : 37, H = rolle ? 29 : 297; if (rolle || i % 24 === 0 || !s) s = pdf.addPage(rolle ? [62 * MM, 29 * MM] : [210 * MM, 297 * MM]); const x = rolle ? 0 : (i % 3) * 70, y = rolle ? 0 : 0.500 + Math.floor((i % 24) / 3) * 37, sw = PDFLib.rgb(0, 0, 0); i++;
    const t = (tx, ty, z, g, fett) => s.drawText(rein(z), {x: (x + tx) * MM, y: (H - y - ty) * MM, size: g, font: fett ? ff : f, color: sw}), re = (rx, ry, w, h) => s.drawRectangle({x: (x + rx) * MM, y: (H - y - ry - h) * MM, width: w * MM, height: h * MM, color: sw});
    b.umbruch(a.name, bx - 28, 10, true).slice(0, 2).forEach((z, k) => t(4, (rolle ? 6.300 : 8) + k * 4.200, z, 10, true)); t(4, hy - (rolle ? 14.300 : 14.800), [a.ort, a.einheit].filter(Boolean).join(' · '), 7.500);
    const code = (a.codes || [])[0] || a.nr, m = C.code128(a.nr); if (m) { const w = Math.min(.33, (bx - 32) / m.length); let st = -1; for (let k = 0; k <= m.length; k++) { const an = m[k] === '1'; if (an && st < 0) st = k; else if (!an && st >= 0) { re(4 + st * w, hy - 13, (k - st) * w, 6); st = -1; } } } t(4, hy - 3.800, a.nr, 8.500);
    qrBalken(a.nr, 18, (rx, ry, w, h) => re(bx - 22 + rx, (hy - 18) / 2 + ry, w, h)); }
  return new File([await pdf.save()], 'Etiketten.pdf', {type: 'application/pdf'});
}
