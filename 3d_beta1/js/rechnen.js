/* Fachregeln: Belegsummen, Teilzahlungen, Nummern, offene Posten, Lagerbestand, Nachkalkulation, Garantie, Auslastung.
   Nur Rechnen und Lesen, keine Oberfläche. */
import {S, alle, hole, E, zustand, merke, ordne} from './daten.js';
import {r2, r5, summe, heute, plus, tageZw, geld, vonIso, iso, neueId, kopie, nach} from './kern.js';

// ---------- Nummern ----------
const teile = (muster, tag) => { const j = tag.slice(0, 4), m = /\{(#+)\}/.exec(muster), st = m ? m[1].length : 3; const [v, h] = (m ? muster : muster + '{###}').replace('{JJJJ}', j).replace('{JJ}', j.slice(2)).split(/\{#+\}/); return {v, h, st}; };
export function naechsteNr(art, vorhandene, tag = heute()){
  const n = E('nummern'), {v, h, st} = teile(n[art] || '{###}', tag); let max = 0;
  for (const x of vorhandene) { const t = String(x || ''); if (!t.startsWith(v) || !t.endsWith(h)) continue; const z = t.slice(v.length, t.length - h.length); if (/^\d+$/.test(z)) max = Math.max(max, +z); }
  return v + String(Math.max(max + 1, Number((n.start || {})[art]) || 1)).padStart(st, '0') + h;
}
// auch gelöschte Einträge zählen, damit keine Nummer zweimal vergeben wird
const nrn = (s, f = () => true) => Object.values(S[s]).filter(f).map(x => x.nr);
export const neueNr = {
  auftrag: () => naechsteNr('auftrag', nrn('auftraege', a => a.typ !== 'service')), service: () => naechsteNr('service', nrn('auftraege', a => a.typ === 'service')),
  beleg: art => naechsteNr(art, nrn('belege', b => b.art === art)), bestellung: () => naechsteNr('bestellung', nrn('bestellungen')),
  artikel: () => naechsteNr('artikel', nrn('artikel')), kontakt: () => naechsteNr('kontakt', nrn('kontakte')), abnahme: () => naechsteNr('abnahme', nrn('abnahmen')),
};

/** Zwei Geräte ohne Netz können dieselbe Nummer vergeben. Liefert die jeweils später angelegten Einträge samt dem ersten. */
let doppeltM = null;
export function doppelteNummern(){
  if (doppeltM && doppeltM.rev === zustand.rev) return doppeltM.l; const l = [];
  for (const [s, art] of [['auftraege', a => a.typ === 'service' ? 'service' : 'auftrag'], ['belege', b => b.art], ['bestellungen', () => 'bestellung'], ['abnahmen', () => 'abnahme'], ['artikel', () => 'artikel']]) { const m = new Map(); for (const x of alle(s).filter(x => x.nr).sort((a, b) => (b.fest ? 1 : 0) - (a.fest ? 1 : 0) || String(a.erstellt).localeCompare(String(b.erstellt)) || (a.id < b.id ? -1 : 1))) { const k = art(x) + '|' + x.nr; if (m.has(k)) l.push({s, art: art(x), x, erste: m.get(k)}); else m.set(k, x); } }
  doppeltM = {rev: zustand.rev, l}; return l;
}

// ---------- Belege ----------
export const zNetto = z => z.art === 'pos' ? r2((Number(z.menge) || 0) * (Number(z.preis) || 0) * (1 - (Number(z.rabatt) || 0) / 100)) : 0;
export const satzVon = (b, id) => { const m = b.mwst || E('mwst'); if (m.pflichtig === false) return 0; const s = m.saetze.find(x => x.id === id) || m.saetze.find(x => x.id === m.standard); return s ? Number(s.satz) || 0 : 0; };
/** Rechnet einen Beleg durch. Rabatte wirken der Reihe nach und verteilen sich anteilig auf die MWST-Sätze;
    früher gestellte Teilrechnungen werden netto und mit ihrer MWST abgezogen. total = nettoRest + mwstRest + rundung */
export function belegSummen(b){
  const g = {}; let zwischen = 0;
  for (const z of b.zeilen || []) { if (z.art !== 'pos') continue; const n = zNetto(z), s = satzVon(b, z.mwst); zwischen = r2(zwischen + n); g[s] = r2((g[s] || 0) + n); }
  let netto = zwischen; const abz = [];
  for (const k of b.kond || []) { const p = Number(k.proz) || 0; if (!p) continue; const x = r2(netto * p / 100); abz.push({text: k.text, proz: p, betrag: x}); netto = r2(netto - x); }
  if (zwischen && netto !== zwischen) { const ks = Object.keys(g); let v = 0; ks.forEach((s, i) => { g[s] = i === ks.length - 1 ? r2(netto - v) : r2(g[s] * netto / zwischen); v = r2(v + g[s]); }); }
  const gruppen = Object.entries(g).map(([s, n]) => ({satz: +s, netto: n, mwst: r2(n * s / 100)})).sort((x, y) => y.satz - x.satz);
  const mwst = r2(summe(gruppen, x => x.mwst)), brutto = r2(netto + mwst);
  const frueher = (b.abzuege || []).map(id => S.belege[id]).filter(x => x && !x.storno).map(x => { const s = belegSummen(x); return {id: x.id, nr: x.nr, datum: x.datum, titel: x.titel, total: s.total, gruppen: s.rg, netto: s.nettoRest, mwst: s.mwstRest}; });
  const rm = Object.fromEntries(gruppen.map(x => [x.satz, {...x}]));
  for (const f of frueher) for (const x of f.gruppen) { const y = rm[x.satz] || (rm[x.satz] = {satz: x.satz, netto: 0, mwst: 0}); y.netto = r2(y.netto - x.netto); y.mwst = r2(y.mwst - x.mwst); }
  const rg = Object.values(rm).sort((x, y) => y.satz - x.satz), nettoRest = r2(summe(rg, x => x.netto)), mwstRest = r2(summe(rg, x => x.mwst));
  const vor = r2(brutto - summe(frueher, f => f.total)), total = b.runden === false ? vor : r2(r5(vor));
  return {zwischen, abz, gruppen, netto, mwst, brutto, frueher, rg, nettoRest, mwstRest, total, rundung: r2(total - nettoRest - mwstRest)};
}
const gutschriften = id => merke('gutschriften', () => ordne(alle('belege').filter(g => g.art === 'gutschrift' && g.fest), g => g.zu))[id] || [];
export const bezahlt = b => r2(summe(b.zahlungen || [], z => z.betrag) + summe(gutschriften(b.id), g => belegSummen(g).total));
export const offenerBetrag = b => b.art !== 'rechnung' || !b.fest || b.storno ? 0 : r2(belegSummen(b).total - bezahlt(b));
export function belegStand(b){   // [Text, Art]
  const h = heute();
  if (b.storno) return ['Storniert', ''];
  if (b.art === 'offerte') { if (b.stand === 'ersetzt') return ['Ersetzt', '']; if (b.stand === 'angenommen') return ['Angenommen', 'gut']; if (b.stand === 'abgelehnt') return ['Abgelehnt', '']; if (b.stand === 'versendet') return b.gueltig && b.gueltig < h ? ['Abgelaufen', 'warn'] : ['Beim Kunden', 'neu']; return ['Entwurf', '']; }
  if (b.art === 'ab') return b.stand === 'versendet' ? ['Versendet', 'gut'] : b.stand === 'ersetzt' ? ['Ersetzt', ''] : ['Entwurf', ''];
  if (!b.fest) return ['Entwurf', ''];
  if (b.art !== 'rechnung') return ['Ausgestellt', 'gut'];
  const o = offenerBetrag(b); if (o <= 0.004) return ['Bezahlt', 'gut']; if (b.faellig && b.faellig < h) return ['Überfällig', 'rot'];
  return bezahlt(b) > 0 ? ['Teilweise bezahlt', 'warn'] : ['Offen', 'neu'];
}
export const BELEGART = {offerte: 'Offerte', ab: 'Auftragsbestätigung', rechnung: 'Rechnung', gutschrift: 'Gutschrift', lieferschein: 'Lieferschein'};
export const belegeVon = (aid, art) => !aid ? alle('belege').filter(b => b.auftrag === aid && (!art || b.art === art)).sort(nach(b => b.datum + b.erstellt)) : (merke('belege:auftrag', () => ordne(alle('belege').sort(nach(b => b.datum + b.erstellt)), b => b.auftrag))[aid] || []).filter(b => !art || b.art === art);
/** Grundlage für Soll und Zahlungsplan: gültige AB, sonst angenommene, sonst neueste Offerte */
export function massgebend(aid){ const l = belegeVon(aid), ab = l.filter(b => b.art === 'ab' && b.stand !== 'ersetzt').pop(); if (ab) return ab; const o = l.filter(b => b.art === 'offerte' && !['ersetzt', 'abgelehnt'].includes(b.stand)); return o.filter(b => b.stand === 'angenommen').pop() || o.pop() || null; }
export const fakturiert = aid => r2(summe(belegeVon(aid).filter(b => b.fest && !b.storno && (b.art === 'rechnung' || b.art === 'gutschrift')), b => belegSummen(b).nettoRest * (b.art === 'gutschrift' ? -1 : 1)));

export function neuerBeleg(art, a, o = {}){
  const z = E('zahlung'), m = E('mwst'), t = E('texte')[o.typ && E('texte')[o.typ] ? o.typ : art] || {}, k = hole('kontakte', o.kunde || (a && a.kunde)) || {}, h = heute();
  return Object.assign({id: neueId(), art, typ: 'normal', auftrag: a ? a.id : '', kunde: k.id || '', objekt: a ? a.objekt || '' : '', datum: h, titel: t.titel || BELEGART[art], betreff: a ? a.titel : '', kopf: t.kopf || '', fuss: t.fuss || '', zeilen: [], kond: [], stand: 'entwurf',
    mwst: kopie({pflichtig: m.pflichtig, standard: m.standard, saetze: m.saetze}), runden: z.runden, frist: k.frist || z.frist, skonto: z.skontoProz ? {proz: z.skontoProz, tage: z.skontoTage} : null, zust: a ? a.pl || '' : ''},
    art === 'offerte' ? {gueltig: plus(h, z.gueltig)} : {}, art === 'rechnung' || art === 'gutschrift' ? {} : {nr: neueNr.beleg(art)}, art === 'offerte' || art === 'ab' ? {plan: planAus(z.plan)} : {}, o);
}
export const planAus = id => { const p = E('zahlung').plaene.find(p => p.id === id) || E('zahlung').plaene[0]; return (p ? p.teile : []).map(t => ({...t, id: neueId()})); };
export const zeileNeu = (o = {}) => Object.assign({id: neueId(), art: 'pos', text: '', beschrieb: '', menge: 1, einheit: 'Stk.', preis: null, mwst: E('mwst').standard, rabatt: null}, o);
export const abAus = (off, a) => { const b = neuerBeleg('ab', a, {zeilen: kopie(off.zeilen).filter(z => z.art !== 'option'), kond: kopie(off.kond || []), plan: kopie(off.plan || []), quelle: off.id, betreff: off.betreff, mwst: kopie(off.mwst), skonto: off.skonto, frist: off.frist}); return b; };
/** Erstellt den Rechnungsentwurf zu einem Teil des Zahlungsplans; der letzte Teil rechnet den ganzen Auftrag ab */
export function rechnungAusPlan(ab, i, a){
  const teil = ab.plan[i], schluss = i === ab.plan.length - 1;
  if (!schluss) { const s = belegSummen(ab);
    return neuerBeleg('rechnung', a, {typ: 'akonto', titel: E('texte').akonto.titel, quelle: ab.id, planTeil: teil.id, betreff: ab.betreff, mwst: kopie(ab.mwst), frist: ab.frist, skonto: null,
      zeilen: s.gruppen.filter(g => g.netto).map(g => zeileNeu({text: teil.text, beschrieb: `${geld(teil.proz, teil.proz % 1 ? 2 : 0)} % von CHF ${geld(g.netto)} gemäss Auftragsbestätigung ${ab.nr}`, einheit: 'pauschal', preis: r2(g.netto * teil.proz / 100), mwst: (ab.mwst.saetze.find(x => x.satz === g.satz) || {}).id || ab.mwst.standard}))}); }
  const vorher = belegeVon(a.id, 'rechnung').filter(b => b.fest && !b.storno && b.typ === 'akonto' && b.quelle === ab.id).map(b => b.id), typ = vorher.length ? 'schluss' : 'rechnung', t = E('texte')[typ];
  return neuerBeleg('rechnung', a, {typ: vorher.length ? 'schluss' : 'normal', titel: t.titel, kopf: t.kopf, fuss: t.fuss, quelle: ab.id, planTeil: teil.id, betreff: ab.betreff, zeilen: kopie(ab.zeilen), kond: kopie(ab.kond || []), abzuege: vorher, mwst: kopie(ab.mwst), frist: ab.frist, skonto: ab.skonto});
}
export const planBrutto = (ab, i) => { const s = belegSummen(ab), f = s.netto ? s.total / s.netto : 0, eins = k => (ab.runden === false ? r2 : r5)(r2(s.netto * ab.plan[k].proz / 100) * f); return i === ab.plan.length - 1 ? r2(s.total - ab.plan.slice(0, i).reduce((x, t, k) => x + eins(k), 0)) : eins(i); };
export const planBetrag = (ab, i) => { const s = belegSummen(ab), bis = summe(ab.plan.slice(0, i), t => r2(s.netto * t.proz / 100)); return i === ab.plan.length - 1 ? r2(s.netto - bis) : r2(s.netto * ab.plan[i].proz / 100); };
export const planRechnung = t => alle('belege').find(b => b.art === 'rechnung' && b.planTeil === t.id && !b.storno);
/** Nächster fälliger Teil des Zahlungsplans für die Phase des Auftrags */
export function planFaellig(a){ const ab = massgebend(a.id); if (!ab || ab.art !== 'ab' || ab.stand !== 'versendet') return null; const ph = E('phasen').map(p => p.id), jetzt = ph.indexOf(a.phase);
  for (let i = 0; i < (ab.plan || []).length; i++) { const t = ab.plan[i]; if (planRechnung(t)) continue; const ab_ = t.wann === 'auftrag' ? 0 : t.wann === 'montage' ? ph.indexOf('montage') : t.wann === 'produktion' ? ph.indexOf('produktion') : ph.indexOf('abrechnen'); return {ab, i, t, faellig: t.wann === 'datum' ? !!t.datum && t.datum <= heute() : jetzt >= ab_ && ab_ >= 0}; } return null; }
export const mahnStufe = b => (b.mahnungen || []).length;
/** Rechnung, für die jetzt die nächste Mahnstufe dran ist → Stufe (Index) oder null */
export function mahnReif(b){ if (offenerBetrag(b) <= 0.004 || b.mahnstopp) return null; const st = E('mahnung').stufen, n = mahnStufe(b); if (n >= st.length) return null; const seit = n ? b.mahnungen[n - 1].datum : b.faellig; return seit && tageZw(seit, heute()) >= Number(st[n].tage || 0) ? n : null; }

// ---------- Kalkulation einer Position (Preis je Einheit) ----------
export function kalkSummen(k){
  const ar = E('arbeit'), z = E('zuschlag'), m = summe(k.mat || [], x => (x.menge || 0) * (x.ek || 0)), mv = summe(k.mat || [], x => (x.menge || 0) * (x.ek || 0) * (1 + (x.zuschlag ?? z.material) / 100));
  const as = (k.arbeit || []).map(x => ({h: Number(x.std) || 0, a: ar.find(y => y.id === x.art) || {verkauf: 0, kosten: 0}, satz: x.satz})), av = summe(as, x => x.h * (x.satz ?? x.a.verkauf)), ak = summe(as, x => x.h * x.a.kosten);
  const f = summe(k.fremd || [], x => x.betrag), fv = summe(k.fremd || [], x => (x.betrag || 0) * (1 + (x.zuschlag ?? z.fremd) / 100));
  return {material: r2(m), materialV: r2(mv), std: summe(as, x => x.h), arbeitV: r2(av), arbeitK: r2(ak), fremd: r2(f), fremdV: r2(fv), preis: r2(mv + av + fv), kosten: r2(m + ak + f)};
}

// ---------- Lager ----------
export const bewegungenVon = id => alle('bewegungen').filter(b => b.artikel === id).sort(nach(b => (b.datum || '') + b.erstellt));
let bCache = null, bRev = -1;
export function bestaende(rev){ if (bCache && rev === bRev && rev != null) return bCache; const m = {}; for (const b of Object.values(S.bewegungen)) if (!b.weg) m[b.artikel] = r3((m[b.artikel] || 0) + (Number(b.menge) || 0)); bCache = m; bRev = rev; return m; }
const r3 = x => Math.round(x * 1000) / 1000;
export const bestand = id => r3(summe(alle('bewegungen').filter(b => b.artikel === id), b => b.menge));
export const bestelltMenge = id => r3(summe(alle('bestellungen').filter(b => ['bestellt', 'teil'].includes(b.stand)), b => summe((b.zeilen || []).filter(z => z.artikel === id), z => Math.max(0, (z.menge || 0) - (z.geliefert || 0)))));
/** Neuer Durchschnittspreis nach einem Eingang */
export const mittelpreis = (alt, bestandVor, ek, menge) => { const b = Math.max(0, bestandVor); return b + menge > 0 ? Math.round((b * (alt || 0) + menge * (ek || 0)) / (b + menge) * 10000) / 10000 : alt; };
export const lagerwert = () => { const b = bestaende(); return r2(summe(alle('artikel'), a => Math.max(0, b[a.id] || 0) * (a.ek || 0))); };

// ---------- Nachkalkulation ----------
export const stdKosten = z => { const p = hole('team', z.person), a = E('arbeit').find(x => x.id === z.art); return (p && Number(p.kosten)) || (a ? a.kosten : 0); };
export const spesenZaehlt = s => ['freigegeben', 'ausbezahlt'].includes(s.stand);
const NK = {rev: -1, m: new Map(), z: null};
export function nachkalkulation(aid){
  if (NK.rev !== zustand.rev) { NK.rev = zustand.rev; NK.m.clear(); const g = (l, f) => { const m = {}; for (const x of l) for (const k of f(x)) if (k) (m[k] = m[k] || []).push(x); return m; }; NK.z = {zeiten: g(alle('zeiten'), z => [z.auftrag]), eingang: g(alle('eingang'), e => [...new Set((e.zuteilung || []).map(x => x.auftrag))]), bewegungen: g(alle('bewegungen'), b => [b.auftrag]), spesen: g(alle('spesen'), s => [s.auftrag])}; }
  if (!NK.m.has(aid)) NK.m.set(aid, nachkalkulieren(aid, k => NK.z[k][aid] || [])); return NK.m.get(aid);
}
function nachkalkulieren(aid, von){
  const a = hole('auftraege', aid) || {}, basis = massgebend(aid), art = E('arbeit').filter(x => x.bereich !== 'intern'), soll = {std: {}, stdSumme: 0, arbeit: 0, material: 0, fremd: 0, transport: 0, erloes: basis ? belegSummen(basis).netto : 0, ausKalk: false};
  if (basis) for (const z of basis.zeilen) if (z.art === 'pos' && z.kalk) { const n = Number(z.menge) || 0, k = kalkSummen(z.kalk); soll.ausKalk = true; soll.material += k.material * n; soll.fremd += k.fremd * n; soll.arbeit += k.arbeitK * n; for (const x of z.kalk.arbeit || []) soll.std[x.art] = (soll.std[x.art] || 0) + (Number(x.std) || 0) * n; }
  for (const [k, v] of Object.entries((a.soll && a.soll.std) || {})) if (v != null) { soll.arbeit += (v - (soll.std[k] || 0)) * ((art.find(x => x.id === k) || {}).kosten || 0); soll.std[k] = v; }
  for (const k of ['material', 'fremd', 'transport']) if (a.soll && a.soll[k] != null) soll[k] = a.soll[k];
  soll.stdSumme = summe(Object.values(soll.std));
  const ist = {std: {}, stdSumme: 0, arbeit: 0, material: 0, fremd: 0, transport: 0, spesen: 0, spesenOffen: 0, lager: 0, erloes: fakturiert(aid)};
  for (const z of von('zeiten')) { const h = z.min / 60; ist.std[z.art] = (ist.std[z.art] || 0) + h; ist.stdSumme += h; ist.arbeit += h * stdKosten(z); }
  for (const e of von('eingang')) for (const x of e.zuteilung || []) if (x.auftrag === aid) ist[x.konto === 'gemein' ? 'transport' : x.konto] += Number(x.netto) || 0;
  for (const b of von('bewegungen')) { const w = -(Number(b.menge) || 0) * (Number(b.ek) || 0); ist.lager += w; }
  for (const s of von('spesen')) { if (spesenZaehlt(s)) ist.spesen += spesenNetto(s); else if (s.stand === 'eingereicht') ist.spesenOffen += spesenNetto(s); }
  ist.material += ist.lager;
  for (const o of [soll, ist]) { for (const k of ['arbeit', 'material', 'fremd', 'transport', 'spesen', 'lager']) o[k] = r2(o[k] || 0); o.kosten = r2(o.arbeit + o.material + o.fremd + o.transport + (o.spesen || 0)); }
  const erwartet = Math.max(soll.erloes, ist.erloes) || 0; ist.erwartet = erwartet;
  soll.gewinn = r2(soll.erloes - soll.kosten); soll.marge = soll.erloes ? soll.gewinn / soll.erloes : null; ist.gewinn = r2(erwartet - ist.kosten); ist.marge = erwartet ? ist.gewinn / erwartet : null;
  // Laufende Aufträge: am Ende kostet jeder Teil mindestens so viel wie geplant und mindestens so viel wie schon angefallen
  let ende = summe(['material', 'fremd', 'transport'], k => Math.max(soll[k], ist[k])) + ist.spesen, stdEnde = 0; for (const k of new Set([...Object.keys(soll.std), ...Object.keys(ist.std)])) { const s = soll.std[k] || 0, i = ist.std[k] || 0; stdEnde += Math.max(s, i); ende += Math.max(0, s - i) * ((art.find(x => x.id === k) || {}).kosten || 0); } ende += ist.arbeit;
  const fertig = ['abrechnen', 'fertig'].includes(a.phase), kosten = fertig ? ist.kosten : r2(ende), prog = {fertig, kosten, std: fertig ? ist.stdSumme : stdEnde, gewinn: r2(erwartet - kosten), marge: erwartet ? (erwartet - kosten) / erwartet : null};
  return {basis, soll, ist, prog};
}

// ---------- Spesen ----------
/** Wie oft die MWST abgerechnet wird. Mit Saldosteuersatz geht nur halbjährlich oder jährlich */
export const mwstTakt = () => { const m = E('mwst'); return m.methode === 'saldo' ? (m.periode === 'jahr' ? 'jahr' : 'halbjahr') : m.periode === 'halbjahr' ? 'quartal' : m.periode; };
export const spesenArt = id => E('spesen').arten.find(a => a.id === id) || {id, name: 'Anderes'};
export const spesenSatz = s => { const m = E('mwst'), x = m.saetze.find(y => y.id === s.mwst); return x && !spesenArt(s.art).km ? x.satz : 0; };
export const spesenNetto = s => r2((Number(s.betrag) || 0) / (1 + spesenSatz(s) / 100));
/** Darf diese Person diese Spese freigeben? Geregelt über die Gruppe (Einstellungen › Gruppen und Rechte) */
export function darfFreigeben(ich, s){
  const g = E('rollen').find(r => r.id === (ich || {}).rolle), f = g && g.freigabe, p = S.team[s.person]; if (!f || !p) return false;
  if (!(f.gruppen || []).includes(p.rolle)) return false; if (p.id === ich.id && !f.eigene) return false; return f.bis == null || f.bis === '' || Number(s.betrag) <= Number(f.bis);
}
export const darfAuszahlen = ich => { const g = E('rollen').find(r => r.id === (ich || {}).rolle); return !!(g && g.freigabe && g.freigabe.zahlen); };

// ---------- Abnahme, Mängel, Garantie ----------
export const plusMonate = (s, n) => { const d = vonIso(s), t = d.getDate(); d.setDate(1); d.setMonth(d.getMonth() + Number(n || 0)); d.setDate(Math.min(t, new Date(d.getFullYear(), d.getMonth() + 1, 0).getDate())); return iso(d); };
export const abnahmenVon = aid => alle('abnahmen').filter(x => x.auftrag === aid).sort(nach(x => x.datum + x.erstellt));
export const maengelVon = aid => alle('maengel').filter(x => x.auftrag === aid).sort(nach(x => x.nr));
export const MSTAND = {offen: ['Offen', 'warn'], arbeit: ['In Arbeit', 'neu'], behoben: ['Behoben', 'gut'], bestaetigt: ['Vom Kunden bestätigt', 'gut']};
export const mangelOffen = m => m.stand === 'offen' || m.stand === 'arbeit';
/** Garantie läuft ab der letzten unterschriebenen Abnahme mit Ergebnis «abgenommen» oder «mit Mängeln» */
export function garantie(aid){ const x = abnahmenVon(aid).filter(x => x.fest && x.ergebnis !== 'nicht').pop(); if (!x) return null; const t = tageZw(heute(), x.garantieBis); return {abnahme: x, bis: x.garantieBis, verdeckt: x.verdecktBis, tage: t, stand: t < 0 ? 'abgelaufen' : t <= Number(E('garantie').vorlauf) ? 'bald' : 'laeuft'}; }

// ---------- Kundenseite ----------
export const linkVon = aid => alle('kundenlinks').find(l => l.auftrag === aid) || null;
export const rueckVon = aid => alle('rueckmeldungen').filter(r => r.auftrag === aid).sort(nach(r => r.erstellt));
export const rueckOffen = r => r.stand !== 'erledigt';

// ---------- Planung und Auslastung ----------
export const personen = (nurPlan = true) => alle('team').filter(p => p.aktiv !== false && (!nurPlan || p.planbar)).sort(nach(p => (p.mittel ? '1' : '0') + String(p.reihe ?? 50).padStart(3, '0') + p.name));
export const pensum = (p, tag) => { const i = (vonIso(tag).getDay() + 6) % 7; return Number(((p.tage || E('arbeitszeit').tage)[i]) || 0); };
export const abwesenheit = (p, tag) => alle('abwesend').find(x => !['beantragt', 'abgelehnt'].includes(x.stand) && (x.person === p.id || x.person === 'alle' && !p.mittel) && x.von <= tag && x.bis >= tag);
export const kapazitaet = (p, tag) => { const x = abwesenheit(p, tag), k = pensum(p, tag); return !x ? k : x.teil === 'halb' ? k / 2 : 0; };
export const einsaetze = (pid, tag) => (merke('plan:tag', () => ordne(alle('plan').sort(nach(b => (b.um || '99') + b.erstellt)), b => b.person + '|' + b.tag))[pid + '|' + tag] || []).slice();
export const verplant = (pid, tag) => summe(einsaetze(pid, tag), b => b.std);
export const sollStd = aid => summe(Object.values(nachkalkulation(aid).soll.std));
export const eingeplant = aid => summe((merke('plan:auftrag', () => ordne(alle('plan'), b => b.auftrag))[aid] || []).filter(b => !(S.team[b.person] || {}).mittel), b => b.std);
export function auslastung(mo){ let k = 0, v = 0; const ps = personen().filter(p => !p.mittel); for (let i = 0; i < 7; i++) { const t = plus(mo, i); for (const p of ps) { k += kapazitaet(p, t); v += verplant(p.id, t); } } return {kap: k, plan: v, anteil: k ? v / k : 0}; }

/** Schweizer Feiertage eines Jahres: [Datum, Name, in den meisten Kantonen] */
export function feiertage(j){ const a = j % 19, b = Math.floor(j / 100), c = j % 100, d = Math.floor(b / 4), e = b % 4, g = Math.floor((8 * b + 13) / 25), h = (19 * a + b - d - g + 15) % 30, i = Math.floor(c / 4), k = c % 4, l = (32 + 2 * e + 2 * i - h - k) % 7, m = Math.floor((a + 11 * h + 22 * l) / 451), mo = Math.floor((h + l - 7 * m + 114) / 31), t = (h + l - 7 * m + 114) % 31 + 1, o = `${j}-${String(mo).padStart(2, '0')}-${String(t).padStart(2, '0')}`, x = s => `${j}-${s}`;
  return [[x('01-01'), 'Neujahr', 1], [x('01-02'), 'Berchtoldstag', 1], [x('01-06'), 'Heilige Drei Könige', 0], [x('03-19'), 'Josefstag', 0], [plus(o, -2), 'Karfreitag', 1], [plus(o, 1), 'Ostermontag', 1], [x('05-01'), 'Tag der Arbeit', 1], [plus(o, 39), 'Auffahrt', 1], [plus(o, 50), 'Pfingstmontag', 1], [plus(o, 60), 'Fronleichnam', 0], [x('08-01'), 'Bundesfeier', 1], [x('08-15'), 'Mariä Himmelfahrt', 0], [x('11-01'), 'Allerheiligen', 0], [x('12-08'), 'Mariä Empfängnis', 0], [x('12-25'), 'Weihnachten', 1], [x('12-26'), 'Stephanstag', 1]]; }
