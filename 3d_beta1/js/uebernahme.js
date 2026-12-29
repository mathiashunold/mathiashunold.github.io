/* Einmalige Übernahme aus dem bisherigen System (Branch «kontrolle», nur lesend geholt).
   Feste Kennungen «alt-…» sorgen dafür, dass ein zweites Übernehmen nichts doppelt anlegt und Änderungen hier nicht überschreibt. */
import {S, E, alle, speichere, eSetzen, Fern, abgleich, fertigGespeichert, dateiAblegen} from './daten.js';
import {heute, montag, jetzt, ls, tagVon} from './kern.js';
import {auswerten} from './modell.js';
import {ohnePasswort, text} from '../lib/krypto.js';
import {SERVER} from './server.js';

const PH = ['planung', 'produktion', 'montage', 'abrechnen', 'fertig'], ALT = [0, 0, 0, 1, 4], schluessel = t => String(t || '').trim().toLowerCase();
const GRUPPE = {admin: 'leitung', projektleitung: 'projekt', werkstatt: 'werkstatt'}, ARBEIT = {avor: 'avor', prod: 'bank', mont: 'montage'};
const minuten = t => { const m = /^(\d{1,2}):(\d{2})/.exec(t || ''); return m ? +m[1] * 60 + +m[2] : null; };
/** Dauer eines Blocks in Stunden, die Mittagsstunde zählt nicht */
const dauer = b => { const v = minuten(b.von), e = minuten(b.bis); return v == null || e == null || e <= v ? 0 : Math.round((e - v - Math.max(0, Math.min(e, 780) - Math.max(v, 720))) / 15) / 4; };
const phaseVon = a => PH[a.ph != null ? a.ph : ALT[a.phase] ?? 0] || 'planung';
export function uebernehmen({auf = [], ad, pl, au, be, fi}){
  const n = {auftraege: 0, kontakte: 0, team: 0, aufgaben: 0, einsaetze: 0}, neu = (s, id, x, z) => { if (S[s][id]) return S[s][id]; n[z]++; return speichere(s, Object.assign({id}, x)); };
  // Personen aus der Planung und den persönlichen Zugängen; gleiche Namen werden zusammengeführt
  const person = {}, merke = (t, id) => { const k = schluessel(t); if (k && !person[k]) person[k] = id; }; for (const p of alle('team')) { merke(p.name, p.id); merke(p.kuerzel, p.id); }
  // Persönliche Zugänge: Name, Kürzel und Gruppe. Passwörter kommen nicht mit, sie werden hier neu gesetzt.
  for (const b of Object.values((be || {}).benutzer || {})) { if (b.weg || !b.name) continue; let id = person[schluessel(b.name)]; const g = GRUPPE[b.gruppe] || 'werkstatt'; if (!id) id = neu('team', 'alt-b-' + b.id, {name: b.name, kuerzel: b.kuerzel || '', rolle: g, art: g === 'werkstatt' ? 'bank' : 'avor', aktiv: b.aktiv !== false, planbar: false, reihe: 20}, 'team').id; merke(b.name, id); merke(b.kuerzel, id); }
  for (const m of Object.values((pl || {}).mitarbeiter || {})) { if (m.weg || !m.name || person[schluessel(m.name)]) continue; const t = m.tage ? [1, 2, 3, 4, 5, 6, 0].map(i => Number(m.tage[i]) || 0) : null, mo = m.abt === 'montage', x = neu('team', 'alt-m-' + m.id, {name: m.name, kuerzel: m.kuerzel || '', rolle: 'werkstatt', art: mo ? 'montage' : 'bank', aktiv: m.aktiv !== false, planbar: true, reihe: 30 + (m.reihe || 0), tage: t}, 'team'); merke(m.name, x.id); merke(m.kuerzel, x.id); }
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
    auftrag[a.nr] = neu('auftraege', 'alt-a-' + a.nr, {nr: String(a.nr), titel: a.titel || 'Auftrag ' + a.nr, kunde: k, objekt: '', pl: person[schluessel(a.pl)] || '', phase: ph, phaseSeit: heute(), montage: a.mt || '', text: pos.length ? 'Positionen: ' + pos.map(p => `${p.nr} ${p.titel || ''}`.trim()).join(', ') : '', archiv: !!a.archiv, fertigAm: a.archiv ? tagVon(a.zeit) : '', stern: {}, beteiligte: bet, ...stundenVon((pl || {}).soll, a.nr)}, 'auftraege').id; }
  for (const t of Object.values((au || {}).aufgaben || {})) { if (t.weg || t.erledigt || !t.titel) continue; neu('aufgaben', 'alt-t-' + t.id, {titel: t.titel, text: t.notiz || '', zust: person[schluessel(t.zust)] || '', faellig: t.faellig || '', auftrag: auftrag[t.nr] || '', fertig: null}, 'aufgaben'); }
  // Planung ab dieser Woche und alle noch laufenden Abwesenheiten
  const ab = montag(heute()), wer = {}; for (const m of Object.values((pl || {}).mitarbeiter || {})) wer[m.id] = person[schluessel(m.name)]; for (const f of Object.values((pl || {}).fahrzeuge || {})) wer[f.id] = S.team['alt-f-' + f.id] ? 'alt-f-' + f.id : person[schluessel(f.name)];
  for (const b of Object.values((pl || {}).bloecke || {})) { const h = dauer(b); if (b.weg || !wer[b.ma] || !h || !(b.tag >= ab)) continue; neu('plan', 'alt-p-' + b.id, {person: wer[b.ma], tag: b.tag, um: b.von || '', std: h, auftrag: auftrag[b.nr] || '', art: b.art === 'fz' ? '' : ARBEIT[b.art] || 'bank', text: [auftrag[b.nr] ? '' : b.nr, b.text, b.notiz].filter(Boolean).join(', '), fertig: !!b.erledigt}, 'einsaetze'); }
  for (const x of Object.values((pl || {}).abw || {})) { if (x.weg || x.woche || !((x.bis || x.von) >= ab)) continue; const l = x.alle ? ['alle'] : (x.mas || [x.ma]).map(i => wer[i]).filter(Boolean); l.forEach((p, i) => { const id = `alt-w-${x.id}${i ? '-' + i : ''}`; if (!S.abwesend[id]) speichere('abwesend', {id, person: p, von: x.von, bis: x.bis || x.von, teil: x.teil && x.teil !== 'ganz' ? 'halb' : 'ganz', art: x.art || 'Ferien', text: x.notiz || ''}); }); }
  firmaUebernehmen(fi); return n;
}
/** Kalkulierte Stunden je Auftrag; Offerten mit Stunden gibt es im bisherigen System nicht */
function stundenVon(soll, nr){ const s = (soll || {})[nr], std = {}; for (const [k, z] of Object.entries(ARBEIT)) { const h = Number(s && s[k]); if (h > 0) std[z] = h; } return Object.keys(std).length ? {soll: {std}} : {}; }
/** Angaben zum Betrieb, aber nur wo hier noch nichts steht */
function firmaUebernehmen(fi){
  if (!fi) return; const f = E('firma'), m = /^(.*?)\s+(\d+\s*[a-zA-Z]?)\s*[,·|\n]\s*(?:CH-)?(\d{4})\s+([^,·|\n]+)/.exec(fi.adresse || ''), x = {};
  if (m && !f.strasse && !f.ort) Object.assign(x, {strasse: m[1].trim(), hausnr: m[2].trim(), plz: m[3], ort: m[4].trim()}); if (!f.name && fi.name) x.name = fi.name; if (!f.logo && /^data:image\//.test(fi.logoHell || '')) x.logo = fi.logoHell;
  if (Object.keys(x).length) eSetzen('firma', x); if (fi.nasPfad && !E('app').ordner) eSetzen('app', {ordner: fi.nasPfad});
}

// ---------- Holen ----------
export async function altHolen(zeig = () => {}){
  zeig('Daten werden gelesen …', .05); const q = await Fern.baum('kontrolle'); if (!q) throw new Error('Im verbundenen Speicher liegen keine Daten des bisherigen Systems.');
  const holen = async p => q.l[p] ? Fern.lies(q.l[p]) : null, l = Object.keys(q.l).filter(p => /^uebersicht\/a\/[^/]+\.json$/.test(p)), auf = []; if (!l.length) { const x = await holen('uebersicht/auftraege.json'); auf.push(...Object.values((x || {}).auftraege || {})); }
  for (let i = 0; i < l.length; i += 6) { auf.push(...await Promise.all(l.slice(i, i + 6).map(holen))); zeig('Aufträge werden gelesen …', .05 + .25 * i / l.length); }
  const [ad, pl, au, be, fi, farben] = await Promise.all(['adressen/adressen.json', 'planung/planung.json', 'aufgaben/aufgaben.json', 'verwaltung/benutzer.json', 'verwaltung/firma.json', 'verwaltung/materialien.json'].map(holen));
  const n = uebernehmen({auf, ad, pl, au, be, fi}); await fertigGespeichert(); await abgleich();
  zeig('Aufmass wird übernommen …', .4); n.aufmass = await aufmassHolen(q.l);
  zeig('3D-Ansichten werden übernommen …', .5); Object.assign(n, await modelleHolen(farben, x => zeig('3D-Ansichten werden übernommen …', .5 + .45 * x))); await abgleich(); return n;
}
// Aufmass-Dateien liegen in beiden Systemen gleich. Im selben Speicher genügt ein Verweis auf den vorhandenen Inhalt.
async function aufmassHolen(quelle){
  const ziel = ((await Fern.baum(Fern.DB)) || {l: {}}).l, l = Object.entries(quelle).filter(([p]) => /^(planaufmass|tueren|raum)\/./.test(p) && !ziel[p] && !/\/index\.json$/.test(p)); let n = 0;
  for (const k of ['planaufmass', 'tueren', 'raum']) { const p = k + '/index.json'; if (!quelle[p]) continue; const x = ((await Fern.lies(quelle[p])) || {}).auftraege || [], y = ziel[p] ? ((await Fern.lies(ziel[p])) || {}).auftraege || [] : [], m = {}; for (const a of [...x, ...y]) if (!m[a.nr] || String(a.zeit || '') > String(m[a.nr].zeit || '')) m[a.nr] = a;
    const neu = JSON.stringify({v: 1, auftraege: Object.values(m)}); n += x.filter(a => !y.some(b => b.nr === a.nr) && !a.weg && (a.blaetter || a.anzahl || a.raeume)).length; if (neu !== JSON.stringify({v: 1, auftraege: y})) l.push([p, null, Fern.b64(neu)]); }
  if (l.length) await Fern.beilegen(l, 'Aufmass aus dem bisherigen System'); return n;
}
/** 3D-Ansichten liegen verschlüsselt auf der bisherigen Seite. Lesen kann sie nur ein Gerät, das dort angemeldet ist. */
async function modelleHolen(farben, zeig){
  const pw = ls.roh('ansicht-pw'), json = async p => { const r = await fetch(p, {cache: 'no-store'}).catch(() => null); return r && r.ok ? r.json() : null; }; if (!pw) return {modelle: 0, ohne3d: true};
  let l = [], ort = ''; for (const o of ['../3d-beta/', '../3d/']) { try { const x = await json(o + 'auftraege.json'); if (!x) continue; l = JSON.parse(text(await ohnePasswort(x, pw))).auftraege || []; ort = o; break; } catch(e) { /* dieses Passwort gilt dort nicht */ } } if (!ort) return {modelle: 0, ohne3d: true};
  const auf = {}; let n = 0, i = 0; for (const x of l) { zeig(i++ / l.length); const nr = String(x.nr), a = alle('auftraege').find(a => a.nr === nr) || alle('auftraege').find(a => a.nr === nr.split('-')[0]), id = 'alt-3d-' + nr; if (!a || S.modelle[id]) continue;
    try { const h = await (await fetch(`${ort}${encodeURIComponent(nr)}/index.html`, {cache: 'no-store'})).text(), p = /<script id="payload" type="application\/json">([\s\S]*?)<\/script>/.exec(h), s = text(await ohnePasswort(JSON.parse(p[1]), pw)), d = JSON.parse(/<script id="data" type="application\/json">([\s\S]*?)<\/script>/.exec(s)[1]);
      const f = await dateiAblegen(new File([JSON.stringify(d)], nr + '.json', {type: 'application/json'}), {art: 'modell', auftrag: a.id}); await auswerten(speichere('modelle', {id, auftrag: a.id, name: nr === a.nr ? x.titel || a.titel : String(x.titel || nr).split(' · ').pop(), datei: f.id, stand: 'bereit', fertigAm: x.aktualisiert || x.hochgeladen || jetzt(), fassung: 1})); n++;
      const w = {}; for (const [k, y] of Object.entries(((farben || {}).auftrag || {})[nr.split('-')[0]] || {})) { const m = /^(pos|teil|licht):([^:]+)(:.*)?$/.exec(k); if (!m) w[k] = nurFarbe(y); else if (m[2] === nr) w[`${m[1]}:${id}${m[3] || ''}`] = nurFarbe(y); } if (Object.keys(w).length) auf[id] = w; } catch(e) { console.error(e); } }
  if (n && farben) { const p = 'modell/materialien.json', da_ = await Fern.datei(p), alt = da_ ? JSON.parse(await da_.text()) : {}, mat = {}; for (const [k, y] of Object.entries(farben.mat || {})) mat[k] = nurFarbe(y);
    await Fern.beilegen([[p, null, Fern.b64(JSON.stringify({v: 2, bibliothek: alt.bibliothek || {}, mat: {...mat, ...alt.mat}, auftrag: {...auf, ...alt.auftrag}}, null, 1))]], 'Farben aus dem bisherigen System'); }
  return {modelle: n};
}
/** Farbe und Art bleiben. Dekore behalten ihr Bild nur am eigenen Server, dort gehört die Standardbibliothek dazu. */
const nurFarbe = ({textur, materialId, ...x}) => SERVER && /^(egger|swisskrono)\//.test(textur || '') ? {...x, textur, materialId} : x;
