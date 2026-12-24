/* Einmalige Übernahme aus dem bisherigen System (Branch «kontrolle», nur lesend geholt).
   Feste Kennungen «alt-…» sorgen dafür, dass ein zweites Übernehmen nichts doppelt anlegt und Änderungen hier nicht überschreibt. */
import {S, alle, speichere} from './daten.js';
import {heute} from './kern.js';

const PH = ['planung', 'produktion', 'montage', 'abrechnen', 'fertig'], ALT = [0, 0, 0, 1, 4], schluessel = t => String(t || '').trim().toLowerCase();
const phaseVon = a => PH[a.ph != null ? a.ph : ALT[a.phase] ?? 0] || 'planung';
export function uebernehmen({auf = [], ad, pl, au}){
  const n = {auftraege: 0, kontakte: 0, team: 0, aufgaben: 0}, neu = (s, id, x, z) => { if (S[s][id]) return S[s][id]; n[z]++; return speichere(s, Object.assign({id}, x)); };
  // Personen aus der Planung und den persönlichen Zugängen; gleiche Namen werden zusammengeführt
  const person = {}; for (const p of alle('team')) { person[schluessel(p.name)] = p.id; if (p.kuerzel) person[schluessel(p.kuerzel)] = p.id; }
  for (const m of Object.values((pl || {}).mitarbeiter || {})) { if (m.weg || !m.name || person[schluessel(m.name)]) continue; const t = m.tage ? [1, 2, 3, 4, 5, 6, 0].map(i => Number(m.tage[i]) || 0) : null, mo = m.abt === 'montage', x = neu('team', 'alt-m-' + m.id, {name: m.name, kuerzel: m.kuerzel || '', rolle: 'werkstatt', art: mo ? 'montage' : 'bank', aktiv: m.aktiv !== false, planbar: true, reihe: 30 + (m.reihe || 0), tage: t}, 'team'); person[schluessel(m.name)] = x.id; if (m.kuerzel) person[schluessel(m.kuerzel)] = x.id; }
  for (const f of Object.values((pl || {}).fahrzeuge || {})) if (!f.weg && f.name && !person[schluessel(f.name)]) neu('team', 'alt-f-' + f.id, {name: f.name, kuerzel: '', rolle: '', mittel: true, aktiv: f.aktiv !== false, planbar: true, reihe: 90 + (f.reihe || 0)}, 'team');
  // Kontakte
  const ART = {kunde: 'kunde', architekt: 'architekt', lieferant: 'lieferant', unternehmer: 'lieferant', andere: 'kunde'}, kont = {}, name = k => schluessel(k.firma || [k.vorname, k.nachname].filter(Boolean).join(' ')); for (const k of alle('kontakte')) kont[name(k)] = k.id;
  for (const a of Object.values((ad || {}).adressen || {})) { if (a.weg) continue; const m = /^(.*?)\s+(\d+\s*[a-zA-Z]?)$/.exec(a.strasse || ''), x = {nr: a.nrErp || '', typ: [ART[a.art] || 'kunde'], firma: a.firma || '', vorname: a.vorname || '', nachname: a.name || '', strasse: m ? m[1] : a.strasse || '', hausnr: m ? m[2] : '', plz: a.plz || '', ort: a.ort || '', land: !a.land || /schweiz|^ch$/i.test(a.land) ? 'CH' : a.land, tel: a.tel || a.mobil || '', mail: a.email || '', web: a.web || '', notiz: a.notiz || '', personen: (a.kontakte || []).map(p => ({name: p.name, rolle: p.funktion || '', tel: p.tel || '', mail: p.email || ''}))}; if (!name(x) || kont[name(x)]) continue; kont[name(x)] = neu('kontakte', 'alt-k-' + a.id, x, 'kontakte').id; }
  // Aufträge; Positionen bleiben als Zeilen im Beschrieb sichtbar
  const auftrag = {}; for (const a of alle('auftraege')) auftrag[a.nr] = a.id;
  const zu = Object.values((ad || {}).zuordnung || {}).filter(z => !z.weg);
  for (const a of auf) { if (!a || !a.nr || a.weg || auftrag[a.nr]) continue;
    let k = ''; if (a.kunde) { k = kont[schluessel(a.kunde)]; if (!k) { k = neu('kontakte', 'alt-n-' + schluessel(a.kunde).replace(/[^a-z0-9]+/g, '-'), {nr: '', typ: ['kunde'], firma: a.kunde, land: 'CH', personen: []}, 'kontakte').id; kont[schluessel(a.kunde)] = k; } }
    const pos = Object.values(a.pos || {}).filter(p => !p.weg).sort((x, y) => (x.nr || 0) - (y.nr || 0)), ph = a.archiv ? 'fertig' : phaseVon(a), bet = zu.filter(z => String(z.nr) === String(a.nr) && S.kontakte['alt-k-' + z.adr]).map(z => ({kontakt: 'alt-k-' + z.adr, rolle: z.rolle || ''}));
    auftrag[a.nr] = neu('auftraege', 'alt-a-' + a.nr, {nr: String(a.nr), titel: a.titel || 'Auftrag ' + a.nr, kunde: k, objekt: '', pl: person[schluessel(a.pl)] || '', phase: ph, phaseSeit: heute(), montage: a.mt || '', text: pos.length ? 'Positionen: ' + pos.map(p => `${p.nr} ${p.titel || ''}`.trim()).join(', ') : '', archiv: !!a.archiv, fertigAm: a.archiv ? (a.zeit || '').slice(0, 10) : '', stern: {}, beteiligte: bet}, 'auftraege').id; }
  for (const t of Object.values((au || {}).aufgaben || {})) { if (t.weg || t.erledigt || !t.titel) continue; neu('aufgaben', 'alt-t-' + t.id, {titel: t.titel, text: t.notiz || '', zust: person[schluessel(t.zust)] || '', faellig: t.faellig || '', auftrag: auftrag[t.nr] || '', fertig: null}, 'aufgaben'); }
  return n;
}
