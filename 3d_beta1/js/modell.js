/* Pläne, 3D-Modelle, Aufmass und CNC-Prüfung am Auftrag. Gerechnet wird im Datenspeicher des Betriebs, angezeigt in eigenen Fenstern (modell/, aufmass/). */
import {$, $$, esc, heute, dat, datKurz, uhr, nach, trifft, zahl, mz, jetzt, ls, summe, neueId, r2, laden} from './kern.js';
import {SERVER, Server} from './server.js';
import {S, E, alle, hole, speichere, loesche, zustand, Fern, dateiInhalt, dateiAblegen, beiAenderung} from './daten.js';
import {zeichen, knopf, verweis, stand, leer, abschnitt, tabelle, fenster, felder, feld, aktionen, meldung, frage, recht, kname, menue, ICH, SUCHE, NEU, CODES, ZUTUN, AKTE, ort, gehe, zeichne} from './ui.js';
import {pname, waehlen, bildKlein, adresse} from './teile.js';
import {aufgabeFenster} from './aufgaben.js';
import {bestellungNeu} from './einkauf.js';
import {skizzeFenster, skizzeFrei} from './skizze3d.js';

const an = k => E('module')[k] !== false, dv = () => recht('auftraege') > 1, MB = b => zahl(b / 1048576, 1) + ' MB';
export const modelleVon = aid => alle('modelle').filter(m => m.auftrag === aid && m.typ !== 'cnc').sort(nach(m => m.name));
export const bereitesModell = aid => an('modell') ? modelleVon(aid).find(m => m.datei) : null;
const pruefungen = aid => alle('modelle').filter(m => m.auftrag === aid && m.typ === 'cnc').sort((a, b) => b.erstellt.localeCompare(a.erstellt));
const plaeneVon = aid => alle('dateien').filter(d => d.auftrag === aid && ['plan', 'datei'].includes(d.art)).sort(nach(d => (d.art === 'plan' ? 0 : 1) + (d.name || '')));

// ---------- Wege in die Werkzeugfenster ----------
/** Unter dieser Nummer liegen die Aufmass-Daten. Sie bleibt, auch wenn der Auftrag später eine andere Nummer bekommt. */
const werkNr = a => a.tnr || (alle('auftraege').some(x => x.tnr === a.nr && x.id !== a.id) ? a.nr + '-' + a.id.slice(-3) : a.nr);
const hier = () => ort().teile.map(t => String(t).replace(/[^\w-]/g, '')).filter(Boolean).join('/') || 'heute';
export const modellZiel = (m, pos = '') => `modell/index.html?id=${encodeURIComponent(m.id)}&z=${hier()}${pos ? '#p-' + pos.split(',')[0].trim().replace('.', '-') : ''}`;
const aufmassZiel = (a, was) => `aufmass/${was}.html?nr=${encodeURIComponent(werkNr(a))}&z=${hier()}`;
// Das Werkzeugfenster zeigt Auftrag und Kunde. Beides reist auf dem Gerät mit, nie in der Adresse.
for (const art of ['pointerdown', 'click']) document.addEventListener(art, ev => {
  const l = ev.target.closest && ev.target.closest('a[href^="aufmass/"],a[href^="modell/"]'); if (!l) return; const p = new URL(l.href).searchParams, nr = p.get('nr');
  const a = nr ? alle('auftraege').find(x => werkNr(x) === nr) || alle('auftraege').find(x => nr.startsWith(werkNr(x) + '-')) : S.auftraege[(S.modelle[p.get('id')] || {}).auftrag]; if (!a) return; const k = S.kontakte[a.kunde];
  let w = {}; try { w = JSON.parse(ls.get('werkzeug') || '{}'); } catch(e) {} w.auftrag = {id: a.id, nr: nr || a.nr, titel: a.titel, kunde: kname(k), objekt: a.objekt || adresse(k)}; ls.set('werkzeug', JSON.stringify(w));
}, true);

// ---------- 3D-Modell lesen ----------
const kurzName = t => String(t || '').replace(/ \(Gruppe 0\)$/, ''), masse = l => l.filter(x => x !== '' && x != null).map(x => typeof x === 'number' ? Math.round(x * 10) / 10 : x).join(' × ');
/** Liest aus den Modelldaten, was die App braucht: teile = [Position, Name, Material, Masse, Stück, CNC-Programme], material = [Name, Stück, m²] */
export function modellLesen(d){
  const mat = {}; for (const m of d.mats) mat[m.code] = kurzName(m.label); const teile = [], fl = {}, zu = (m, n, a) => { const x = fl[m] = fl[m] || [m, 0, 0]; x[1] += n; x[2] += a; };
  for (const g of d.ifc ? [] : d.groups || []) { const m = mat[g.mat] || g.dekor || g.mat || ''; teile.push([(g.upos || []).map(u => g.hpos + '.' + u).join(', '), g.bez || '', m, masse([g.l, g.b, g.d]), g.qty || 1, (g.prog || []).map(p => String(p).split(/[\\/]/).pop()).join('|')]); zu(m, g.qty || 1, (parseFloat(g.l) || 0) * (parseFloat(g.b) || 0) * (g.qty || 1) / 1e6); }
  const ohne = {}; let n = 0;
  for (const p of d.parts) { if (p[5] === 'bst' || p[5] === 'hw' || p[5] === 'mach' || p[5] === 'el') continue; n++; if (p[0] >= 0) continue; const x = p[12] || {}, i = x.ifc, m = i ? i.mat || mat[(d.mats[p[1]] || {}).code] : x.mat || kurzName((d.mats[p[1]] || {}).label); const ma = i ? (i.masse || []).join(', ') : masse(x.dims || []), s = [i ? i.id : x.pos, p[6], m, ma].join('|'); if (ohne[s]) ohne[s][4]++; else ohne[s] = [i ? i.id || '' : x.pos || '', p[6] || '', m || '', ma, 1, '']; }
  const l = teile.concat(Object.values(ohne)).slice(0, 1500).sort((a, b) => String(a[0] || '~').localeCompare(String(b[0] || '~'), 'de', {numeric: true}));
  return {teile: l, anzahl: n, positionen: (d.hpos || []).filter(h => h.h).map(h => [h.h, (h.bez || []).join(', ')]), material: Object.values(fl).filter(m => m[0]).map(m => [m[0], m[1], r2(m[2])]).sort((a, b) => b[2] - a[2]), gebaeude: !!d.ifc};
}
const liest = new Set();
export async function auswerten(m){
  if (!m || !m.datei || m.gelesen === m.datei || liest.has(m.id)) return; liest.add(m.id);
  try { const b = await dateiInhalt(m.datei); if (b) speichere('modelle', Object.assign({}, S.modelle[m.id], modellLesen(JSON.parse(await b.text())), {gelesen: m.datei})); } catch(e) { console.error(e); } finally { liest.delete(m.id); }
}

// ---------- Zeichnungen und Programme zum Rechnen geben ----------
const PROGRAMM = ['beta', ''];   // Stand mit den Rechenprogrammen, '' = Hauptstand des Speichers
export async function programm(){
  for (const z of PROGRAMM) { const s = z || ((await Fern.ruf('GET', '')) || {}).default_branch; if (!s || !await Fern.ruf('GET', '/contents/.github/workflows/app.yml?ref=' + s)) continue; const r = await Fern.ruf('GET', '/git/ref/heads/' + s); if (r) return {sha: r.object.sha, baum: (await Fern.ruf('GET', '/git/commits/' + r.object.sha)).tree.sha}; }
  throw new Error('In diesem Datenspeicher ist das Rechnen noch nicht eingerichtet.');
}
/** l = [[Pfad, Blob]]. Legt sie in einem eigenen Zweig ab; dadurch startet die Berechnung. */
export async function abgeben(zweig, l, text, weiter = () => {}){
  if (SERVER) return Server.ablage(zweig, l, weiter);
  const p = await programm(), baum = [], alles = summe(l, x => x[1].size) || 1; let da = 0;
  for (const [pfad, b] of l) { weiter(da / alles); const r = await Fern.ruf('POST', '/git/blobs', {content: await Fern.blob64(b), encoding: 'base64'}); if (!r) throw new Error('Der Datenspeicher ist nicht erreichbar.'); baum.push({path: pfad, mode: '100644', type: 'blob', sha: r.sha}); da += b.size; }
  weiter(1); const t = await Fern.ruf('POST', '/git/trees', {base_tree: p.baum, tree: baum}), c = await Fern.ruf('POST', '/git/commits', {message: text, tree: t.sha, parents: [p.sha]});
  await Fern.ruf('POST', '/git/refs', {ref: 'refs/heads/' + zweig, sha: c.sha});
}
const PLAN_MAX = SERVER ? 150 : 40;   // MB je Datei am Auftrag, der Server nimmt höchstens 200
const ARTEN = {dwg: 'Zeichnung (DWG)', dxf: 'Zeichnung (DXF)', stk: 'Stückliste (STK)', ifc: 'Gebäudemodell (IFC)'};
async function dateiArt(f){   // am Inhalt erkennen, die Endung kann je nach Ausgabe anders lauten
  const t = new TextDecoder('windows-1252').decode(await f.slice(0, 400).arrayBuffer());
  if (/^AC10\d\d/.test(t)) return 'dwg'; if (/^AutoCAD Binary DXF/.test(t) || /^\s*(999\s*\r?\n[^\n]*\r?\n\s*)?0\s*\r?\nSECTION\s*\r?\n\s*2\s*\r?\n/.test(t)) return 'dxf';
  if (/^\s*\{1[\d.]*\}\{[^}]+\}/.test(t) && /i:class|posnr|key/.test(t)) return 'stk'; if (/^ISO-10303-21;/.test(t) && /IFC/i.test(t)) return 'ifc'; return (/\.(dwg|dxf|stk|ifc)$/i.exec(f.name) || ['', ''])[1].toLowerCase();
}
/** Ablagefeld: Dateien wählen, hineinziehen oder ganzen Ordner nehmen */
const ablage = (text, ordner) => `<label class="ablage"><input type="file" multiple>${zeichen('ordner')}<b>${esc(text)}</b><span>oder hier antippen und auswählen</span></label>${ordner ? '<p class="ordnerwahl"><label class="k"><input type="file" webkitdirectory multiple hidden><span>Ganzen Ordner wählen</span></label></p>' : ''}<ul class="liste gewaehlt"></ul>`;
async function ausOrdner(e){ if (e.isFile) return [await new Promise((ok, n) => e.file(ok, n))]; const r = e.createReader(), l = []; for (let x; (x = await new Promise((ok, n) => r.readEntries(ok, n))).length;) l.push(...x); return (await Promise.all(l.map(ausOrdner))).flat(); }
function ablageBinden(f, bei){
  const z = $('.ablage', f); $$('input[type=file]', f).forEach(i => { i.onchange = () => { bei([...i.files]); i.value = ''; }; });
  z.ondragover = ev => { ev.preventDefault(); z.classList.add('ziel'); }; z.ondragleave = () => z.classList.remove('ziel');
  z.ondrop = async ev => { ev.preventDefault(); z.classList.remove('ziel'); const e = [...ev.dataTransfer.items].map(i => i.webkitGetAsEntry && i.webkitGetAsEntry()).filter(Boolean); bei(e.length ? (await Promise.all(e.map(ausOrdner))).flat() : [...ev.dataTransfer.files]); };
}
export const fortschritt = f => { const u = $('footer', f), p = document.createElement('div'); p.className = 'laufbalken'; p.innerHTML = '<span></span><i><b></b></i>'; u.before(p); return (t, w) => { $('span', p).textContent = t; $('b', p).style.width = Math.round(100 * w) + '%'; }; };

async function modellFenster(a, alt){
  const text = 'Zeichnung aus dem CAD (DWG oder DXF) oder Gebäudemodell (IFC). Mit der Stückliste (STK) bekommt jedes Teil Position, Material und Kanten.';
  if (zustand.modus === 'beispiel') {
    const m = await fenster({titel: '3D-Modell hinzufügen', ja: 'Beispiel hinzufügen', inhalt: `<p class="text">${text}</p><p class="hin">Im Beispielbetrieb werden keine eigenen Zeichnungen umgerechnet. Zum Ausprobieren liegen zwei fertige Modelle bereit.</p>${felder({n: 'was', l: 'Modell', t: 'wahl', w: 'kueche', opt: [['kueche', 'Küche'], ['schrank', 'Einbauschrank']], k: 'ganz'})}`});
    if (!m) return; const d = speichere('dateien', {name: m.was + '.json', typ: 'application/json', art: 'modell', auftrag: a.id, quelle: `beispiel/modell-${m.was}.json`}), b = speichere('dateien', {name: 'Vorschau', typ: 'image/jpeg', art: 'vorschau', auftrag: a.id, quelle: `beispiel/${m.was}-1.jpg`});
    auswerten(speichere('modelle', {auftrag: a.id, name: m.was === 'kueche' ? 'Küche' : 'Einbauschrank', datei: d.id, bild: b.id, stand: 'bereit', fertigAm: jetzt()}, `${a.nr}: 3D-Modell hinzugefügt`)); return;
  }
  const w = {}, liste = f => { $('.gewaehlt', f).innerHTML = Object.entries(w).map(([k, x]) => `<li><span class="t"><b>${esc(x.name)}</b><small>${ARTEN[k]}, ${MB(x.size)}</small></span><button type="button" class="k nur-z leise" data-raus="${k}" aria-label="Entfernen">${zeichen('zu')}</button></li>`).join('') + ((w.dwg || w.dxf) && !w.stk ? '<li class="leise-t">Ohne Stückliste fehlen Materialien und Positionen, das Modell geht trotzdem.</li>' : ''); };
  await fenster({titel: alt ? 'Neue Fassung hochladen' : '3D-Modell hochladen', ja: 'Hochladen', inhalt: `<p class="text">${text}</p>${felder({n: 'name', l: 'Name', w: alt ? alt.name : modelleVon(a.id).length ? '' : a.titel, pflicht: true, k: 'ganz'})}${ablage('Dateien hierher ziehen')}`,
    nach(f){ ablageBinden(f, async l => { const nein = []; for (const x of l) { const k = await dateiArt(x); if (!ARTEN[k]) nein.push(x.name); else { if (k === 'dwg') delete w.dxf; if (k === 'dxf') delete w.dwg; w[k] = x; } } liste(f); if (nein.length) meldung(`Nicht erkannt: ${nein.slice(0, 3).join(', ')}`, 'warn'); }); f.addEventListener('click', ev => { const r = ev.target.closest('[data-raus]'); if (r) { delete w[r.dataset.raus]; liste(f); } }); },
    async fertig(d, f){
      if (!w.dwg && !w.dxf && !w.ifc) { meldung('Bitte eine Zeichnung (DWG, DXF) oder ein Gebäudemodell (IFC) auswählen.', 'warn'); return false; }
      const zeig = fortschritt(f), id = neueId(), nimm = w.ifc && !w.dwg && !w.dxf ? ['ifc'] : ['dwg', 'dxf', 'stk'].filter(k => w[k]), l = [], v = [], T = 20 * 1048576;
      for (const k of nimm) { const x = w[k], teile = []; for (let o = 0, i = 0; o < x.size; o += T, i++) { const p = `upload/teile/${k}.${String(i).padStart(3, '0')}`; l.push([p, x.slice(o, o + T)]); teile.push(p); } v.push({art: k, name: `${k}.${k}`, groesse: x.size, teile}); }
      l.push(['upload/auftrag.json', new Blob([JSON.stringify({v: 1, nr: id, auftrag: a.nr, titel: d.name, kunde: '', hochgeladen: jetzt(), dateien: v})])]);
      try { await abgeben('app-upload/' + id, l, '3D-Modell rechnen', x => zeig(x < 1 ? 'Wird hochgeladen …' : 'Die Berechnung wird gestartet …', x)); } catch(e) { $('.laufbalken', f).remove(); throw e; }
      speichere('modelle', Object.assign({auftrag: a.id}, alt, {name: d.name, stand: 'laeuft', lauf: id, gestartet: jetzt(), fehler: '', quellen: nimm.map(k => w[k].name)}), `${a.nr}: ${alt ? 'neue Fassung von ' : ''}${d.name} hochgeladen`); meldung('Das Modell wird gerechnet. Das dauert meist zwei bis fünf Minuten, du kannst weiterarbeiten.');
    }});
}
/** Antwort der Berechnung holen: jedes Gerät, das offen ist, kann das übernehmen */
let prueft = false;
async function laeufePruefen(){
  const l = alle('modelle').filter(m => m.stand === 'laeuft'); if (!l.length || prueft || zustand.modus !== 'firma' || !Fern.bereit() || document.hidden || !navigator.onLine) return; prueft = true;
  try { for (const m of l) {
    const b = await Fern.datei(`dateien/${m.lauf}-ergebnis.json`), a = S.auftraege[m.auftrag] || {}, alt = Date.now() - new Date(m.gestartet), neu = x => speichere('modelle', Object.assign({}, S.modelle[m.id], x));
    if (b) { const e = JSON.parse(await b.text()); if (m.typ === 'cnc') { neu(Object.assign({stand: e.stand === 'bereit' ? 'bereit' : 'fehler', fehler: e.fehler || '', fertigAm: jetzt()}, e.stand === 'bereit' ? {befunde: e.befunde || [], dateien: e.dateien || 0, bericht: e.bericht ? m.lauf + '-bericht' : ''} : {})); meldung(e.stand === 'bereit' ? `CNC-Prüfung ${a.nr || ''}: ${mz((e.befunde || []).filter(x => x.schwere === 'FEHLER').length, 'Fehler', 'Fehler')}.` : 'Die CNC-Prüfung ist nicht gelungen.', e.stand === 'bereit' ? '' : 'warn'); }
      else if (e.stand === 'bereit') { const x = neu({stand: 'bereit', datei: m.lauf, fertigAm: jetzt(), fassung: (m.fassung || 0) + 1, bild: '', ...(e.cad || m.cad ? {cad: e.cad ? m.lauf : ''} : {})}); meldung(`3D-Modell «${m.name}» ist bereit.`); await auswerten(x); } else { neu({stand: m.datei ? 'bereit' : 'fehler', fehler: e.fehler || 'Die Zeichnung konnte nicht umgerechnet werden.'}); meldung(`3D-Modell «${m.name}» ist nicht gelungen.`, 'warn'); } }
    else if (SERVER) { const r = await Server.lauf(m.lauf); if (r.stand === 'verloren' || r.stand === 'unbekannt' && alt > 60000) neu({stand: m.datei ? 'bereit' : 'fehler', fehler: 'Die Berechnung wurde abgebrochen. Bitte nochmals hochladen.'}); }
    else if (alt > 240000) { const r = await Fern.ruf('GET', '/actions/runs?per_page=1&branch=' + encodeURIComponent((m.typ === 'cnc' ? 'app-cnc/' : 'app-upload/') + m.lauf)).catch(() => null), x = r && (r.workflow_runs || [])[0]; if (x && x.status === 'completed' && x.conclusion !== 'success' || alt > 45 * 60000) neu({stand: m.datei ? 'bereit' : 'fehler', fehler: 'Die Berechnung wurde abgebrochen. Bitte nochmals hochladen.'}); }
  } } catch(e) { if (!e.netz && !e.status) console.error(e); } finally { prueft = false; }
}
setInterval(laeufePruefen, 10000);

aktionen({
  'modell-neu': (el, d) => modellFenster(S.auftraege[d.auftrag]),
  'modell-fassung': (el, d) => modellFenster(S.auftraege[S.modelle[d.id].auftrag], S.modelle[d.id]),
  async 'modell-name'(el, d){ const m = S.modelle[d.id], r = await fenster({titel: 'Umbenennen', k: 'klein', inhalt: felder({n: 'name', l: 'Name', w: m.name, pflicht: true, k: 'ganz'})}); if (r) speichere('modelle', Object.assign({}, m, r)); },
  async 'modell-weg'(el, d){ const m = S.modelle[d.id]; if (!await frage(m.typ === 'cnc' ? 'Prüfung löschen?' : '3D-Modell löschen?', m.typ === 'cnc' ? 'Die Befunde dieser Prüfung werden für alle entfernt.' : `«${m.name}» wird für alle entfernt.`, 'Löschen', true)) return; loesche('modelle', d.id, `${(S.auftraege[m.auftrag] || {}).nr || ''}: ${m.typ === 'cnc' ? 'CNC-Prüfung' : m.name} gelöscht`); },
  /** Material aus dem Modell als Bestellung vorbereiten */
  async 'modell-bestellen'(el, d){
    const m = S.modelle[d.id], a = S.auftraege[m.auftrag], l = (m.material || []).filter(x => x[2] > 0); if (!l.length) { meldung('Dieses Modell enthält keine Flächen.', 'warn'); return; }
    const passt = n => { const w = n.toLowerCase().match(/[a-zäöü]{4,}|\d+/g) || []; let b = null, p = 0; for (const x of alle('artikel').filter(x => /m2|m²/.test(x.einheit))) { const t = x.name.toLowerCase(), q = w.filter(y => t.includes(y)).length; if (q > p) { p = q; b = x; } } return p > 1 ? b.id : ''; };
    await fenster({titel: 'Material bestellen', k: 'breit', ja: 'Bestellung vorbereiten', inhalt: `<p class="text">Flächen aus dem 3D-Modell «${esc(m.name)}», mit Zuschlag für Verschnitt. Du kannst alles noch ändern.</p>${felder({n: 'lieferant', l: 'Lieferant', t: 'such', quelle: 'kontakte', filter: 'lieferant', pflicht: true, k: 'ganz'})}<table class="tab matb"><thead><tr><th>Material im Modell</th><th class="r">Fläche</th><th class="r">Bestellen m²</th><th>Lagerartikel</th></tr></thead><tbody>${l.map((x, i) => `<tr><td class="h">${esc(x[0])}</td><td class="r" data-t="Fläche">${zahl(x[2], 1)}</td><td class="r" data-t="Bestellen m²">${feld({n: 'm' + i, l: 'Menge ' + x[0], t: 'zahl', w: Math.ceil(x[2] * 11.5) / 10, nackt: true})}</td><td data-t="Lagerartikel">${feld({n: 'a' + i, l: 'Lagerartikel für ' + x[0], t: 'such', quelle: 'artikel', w: passt(x[0]), nackt: true, platz: 'Ohne Lagerartikel'})}</td></tr>`).join('')}</tbody></table>`,
      fertig: w => { const z = l.map((x, i) => { const n = Number(w['m' + i]) || 0, t = S.artikel[w['a' + i]]; return n > 0 && {id: neueId(), artikel: t ? t.id : '', text: t ? t.name : x[0], menge: n, einheit: t ? t.einheit : 'm²', ek: t ? t.ekLetzt ?? t.ek ?? null : null}; }).filter(Boolean); if (!z.length) { meldung('Bitte mindestens eine Menge eintragen.', 'warn'); return false; } const b = bestellungNeu({lieferant: w.lieferant, auftrag: a.id, zeilen: z}); setTimeout(() => gehe('#/bestellung/' + b.id), 0); }}); },
  async 'plan-neu'(el, d){ const l = []; for (const f of await waehlen({art: '*/*', mehrere: true})) { if (f.size > PLAN_MAX * 1048576) { meldung(`${f.name} ist grösser als ${PLAN_MAX} MB.`, 'warn'); continue; } const b = await bildKlein(f, 2600); l.push(await dateiAblegen(b, {auftrag: d.auftrag, art: /pdf|image/.test(b.type) ? 'plan' : 'datei'})); } if (l.length) meldung(mz(l.length, 'Datei', 'Dateien') + ' gespeichert.'); },
});

// ---------- 3D aus einer Skizze (skizze3d.js) ----------
const AUS_SKIZZE = {cad: ['Zeichnung für cadt (DXF)', '_cadt.dxf'], test: ['Testdatei für cadt (DXF)', '_cadt_Test.dxf'], liste: ['Teileliste (CSV)', '_Teileliste.csv'], bericht: ['Bericht zur Skizze', '']};
aktionen({
  'skizze-neu': (el, d) => skizzeFenster(S.auftraege[d.auftrag]),
  'skizze-aendern': (el, d) => skizzeFenster(S.auftraege[S.modelle[d.id].auftrag], S.modelle[d.id]),
  async 'skizze-datei'(el, d){ const m = S.modelle[d.id], a = S.auftraege[m.auftrag] || {}, b = await Fern.datei(`dateien/${m.cad}-${d.was}`).catch(() => null), ende = AUS_SKIZZE[d.was][1]; if (!b) { meldung('Die Datei ist gerade nicht erreichbar.', 'warn'); return; }
    if (!ende) window.open(URL.createObjectURL(b.slice(0, b.size, 'text/html')), '_blank'); else laden(b, `${a.nr || ''}_${m.name}`.replace(/[^0-9A-Za-zÄÖÜäöüéèà._-]+/g, '_').replace(/^_+/, '') + ende); },
});

// ---------- Aufmass: Stand der drei Werkzeuge ----------
const fernIdx = {zeit: 0, d: {}}, INDEX = ['planaufmass', 'tueren', 'raum'];
const idxLokal = k => { try { return (JSON.parse(ls.roh((zustand.modus === 'firma' ? 'b1f:' : 'b1e:') + (k === 'planaufmass' ? k : k === 'tueren' ? 'tueren' : 'raum') + '-index')) || {}).auftraege || []; } catch(e) { return []; } };
function idxVon(k, a){ const n = werkNr(a), l = [...idxLokal(k), ...(fernIdx.d[k] || [])].filter(x => x.nr === n).sort((x, y) => String(y.zeit || '').localeCompare(String(x.zeit || ''))); return l[0]; }
async function idxFern(){
  if (zustand.modus !== 'firma' || !Fern.bereit() || !navigator.onLine || Date.now() - fernIdx.zeit < 60000) return; fernIdx.zeit = Date.now(); const vor = JSON.stringify(fernIdx.d);
  for (const k of INDEX) { const b = await Fern.datei(k + '/index.json').catch(() => null); if (b) fernIdx.d[k] = (JSON.parse(await b.text()).auftraege) || []; } if (JSON.stringify(fernIdx.d) !== vor) zeichne({still: true});
}
function aufmassStand(k, a){
  const x = idxVon(k, a); if (!x) return '';
  if (k === 'planaufmass') return x.vorlagen ? `${mz(x.vorlagen, 'Plan', 'Pläne')}, ${x.fertig || 0} von ${mz(x.blaetter || 0, 'Blatt', 'Blättern')} abgeschlossen` : ''; if (k === 'tueren') return x.anzahl ? mz(x.anzahl, 'Türe', 'Türen') : ''; return x.raeume ? `${mz(x.raeume, 'Raum', 'Räume')}, ${x.fertig || 0} abgeschlossen` : '';
}
const WERKZEUGE = [['planaufmass', 'plan', 'Aufmass im Plan', 'massstab', 'Masslinien am PC vorbereiten, auf der Baustelle ausfüllen'], ['tueren', 'tueren', 'Türen', 'tuere', 'Masse, Anschlag und Fotos je Türe'], ['raum', 'raum', 'Raum', 'raum', 'Grundriss, Höhen, Fenster und Anschlüsse']];
/** Übernommene Aufmasse, die im bisherigen System zu einer einzelnen Position gehörten (Nummer-Position) */
function weitereAufmasse(a){
  const n = werkNr(a) + '-', l = []; for (const [k, s, t] of WERKZEUGE) { const m = {}; for (const x of [...(fernIdx.d[k] || []), ...idxLokal(k)]) if (String(x.nr).startsWith(n) && !x.weg && (x.blaetter || x.vorlagen || x.anzahl || x.raeume) && (!m[x.nr] || String(x.zeit) > String(m[x.nr].zeit))) m[x.nr] = x; for (const x of Object.values(m)) l.push([x, s, t]); }
  return l.length ? `<ul class="liste">${l.map(([x, s, t]) => `<li>${zeichen('massstab')}<a class="t" href="${esc(`aufmass/${s}.html?nr=${encodeURIComponent(x.nr)}&z=${hier()}`)}">${esc(String(x.titel || x.nr).split(' · ').pop())}<small>${esc(t)} ${esc(x.nr)}</small></a></li>`).join('')}</ul>` : '';
}
const aufmassHtml = a => `<div class="werkz">${WERKZEUGE.map(([k, s, t, z, hilfe]) => `<a href="${esc(aufmassZiel(a, s))}">${zeichen(z)}<span><b>${t}</b><small>${esc(aufmassStand(k, a) || hilfe)}</small></span></a>`).join('')}</div>`;

// ---------- CNC-Prüfung ----------
const SCHWERE = [['FEHLER', 'Fehler', 'rot'], ['PRUEFEN', 'Zu prüfen', 'warn'], ['HINWEIS', 'Hinweis', 'neu']], CNC_ART = /\.(mpr|pl3|pl|txt|stk|pnx|csv)$/i;
/** Ein Befund bleibt erledigt, auch wenn dieselben Programme später nochmals geprüft werden */
const befundKey = b => [b.regel, b.teil, b.befund].join('|'), erledigt = (a, b) => ((a.cncOk || {})[befundKey(b).replace(/\./g, ',')] || {}).von ? a.cncOk[befundKey(b).replace(/\./g, ',')] : null;
const offeneBefunde = (a, p) => (p.befunde || []).filter(b => !erledigt(a, b));
async function cncFenster(a){
  if (zustand.modus === 'beispiel') { await fenster({titel: 'CNC-Programme prüfen', ja: null, nein: 'Schliessen', inhalt: '<p class="text">Im eigenen Betrieb wählst du hier den Ordner mit den Programmen (MPR, PL3) und der Stückliste. Geprüft werden Bohrungen, Beschläge, Nuten, Bekantung und Masse, bevor die erste Platte auf der Maschine liegt.</p><p class="hin">Im Beispielbetrieb werden keine eigenen Programme geprüft. Beim Auftrag «Einbauschrank Schlafzimmer» liegt ein Beispiel-Ergebnis.</p>'}); return; }
  let w = []; const liste = f => { const z = {}; for (const x of w) { const e = x.name.split('.').pop().toUpperCase(); z[e] = (z[e] || 0) + 1; } $('.gewaehlt', f).innerHTML = w.length ? `<li><span class="t"><b>${mz(w.length, 'Datei', 'Dateien')}</b><small>${Object.entries(z).map(([k, n]) => n + ' × ' + k).join(', ')}</small></span><button type="button" class="k nur-z leise" data-raus aria-label="Entfernen">${zeichen('zu')}</button></li>` : ''; };
  await fenster({titel: 'CNC-Programme prüfen', ja: 'Prüfen', inhalt: `<p class="text">Programme (MPR, PL3) und wenn vorhanden die Stückliste (STK, PNX). Geprüft werden Bohrungen, Beschläge, Nuten, Bekantung und Masse. Die Dateien selbst werden nicht gespeichert.</p>${ablage('Dateien oder Ordner hierher ziehen', true)}`,
    nach(f){ ablageBinden(f, l => { const g = l.filter(x => CNC_ART.test(x.name) && x.size < 40 * 1048576 && !/^\./.test(x.name)); w = [...w.filter(x => !g.some(y => y.name === x.name)), ...g]; liste(f); if (l.length && !g.length) meldung('Darin sind keine CNC-Programme.', 'warn'); }); f.addEventListener('click', ev => { if (ev.target.closest('[data-raus]')) { w = []; liste(f); } }); },
    async fertig(d, f){
      if (!w.length) { meldung('Bitte zuerst Programme auswählen.', 'warn'); return false; } const zeig = fortschritt(f), id = neueId(), l = []; let b = {}, gr = 0; const weg = () => { if (gr) l.push([`cnc_upload/teil-${String(l.length + 1).padStart(3, '0')}.json`, new Blob([JSON.stringify({dateien: b})])]); b = {}; gr = 0; };
      for (const x of w) { if (gr + x.size > 12 * 1048576) weg(); b[x.name] = await Fern.blob64(x); gr += x.size; } weg(); l.push(['cnc_upload/auftrag.json', new Blob([JSON.stringify({v: 1, nr: a.nr, id, zeit: jetzt()})])]);
      try { await abgeben('app-cnc/' + id, l, 'CNC-Programme prüfen', x => zeig(x < 1 ? 'Wird hochgeladen …' : 'Die Prüfung wird gestartet …', x)); } catch(e) { $('.laufbalken', f).remove(); throw e; }
      speichere('modelle', {typ: 'cnc', auftrag: a.id, stand: 'laeuft', lauf: id, gestartet: jetzt(), dateien: w.length}, `${a.nr}: ${mz(w.length, 'CNC-Datei', 'CNC-Dateien')} zur Prüfung gegeben`); meldung('Die Programme werden geprüft. Das dauert etwa eine Minute.');
    }});
}
aktionen({
  'cnc-neu': (el, d) => cncFenster(S.auftraege[d.auftrag]),
  async 'cnc-ok'(el, d){ const a = S.auftraege[d.auftrag], b = (S.modelle[d.id].befunde || [])[+d.i], k = befundKey(b).replace(/\./g, ','), da = erledigt(a, b);
    if (da) { speichere('auftraege', Object.assign({}, a, {cncOk: Object.assign({}, a.cncOk, {[k]: {}})})); return; }
    const r = await fenster({titel: 'Befund ist in Ordnung', k: 'klein', ja: 'In Ordnung', inhalt: `<p class="text"><b>${esc(b.teil)}</b>: ${esc(b.befund)}</p>${felder({n: 'grund', l: 'Warum? (freiwillig)', k: 'ganz', platz: 'z. B. Sonderlösung laut Plan'})}`}); if (r) speichere('auftraege', Object.assign({}, S.auftraege[a.id], {cncOk: Object.assign({}, S.auftraege[a.id].cncOk, {[k]: {von: ICH().id, zeit: jetzt(), grund: r.grund}})}), `${a.nr}: CNC-Befund bestätigt (${b.teil})`); },
  async 'cnc-bericht'(el, d){ const b = await Fern.datei('dateien/' + d.datei).catch(() => null); if (!b) { meldung('Der Bericht ist gerade nicht erreichbar.', 'warn'); return; } window.open(URL.createObjectURL(b.slice(0, b.size, 'text/html')), '_blank'); },
});
function cncHtml(a){
  const p = pruefungen(a.id), x = p[0]; if (!x) return leer('Noch nicht geprüft.');
  if (x.stand === 'laeuft') return `<p class="text">${stand('Wird geprüft', 'neu')} ${mz(x.dateien || 0, 'Datei', 'Dateien')}, gestartet um ${uhr(x.gestartet)}</p>`; if (x.stand === 'fehler') return `<p class="hin">${esc(x.fehler || 'Die Prüfung ist nicht gelungen.')}</p>`;
  const o = offeneBefunde(a, x), ok = (x.befunde || []).filter(b => erledigt(a, b)), zeile = (b, i, da) => `<li><span class="t"><b>${esc(b.teil)}</b><small>${esc(b.befund)}${da ? `<br>Bestätigt von ${esc(pname(da.von))}${da.grund ? ': ' + esc(da.grund) : ''}` : ''}</small></span>${recht('auftraege') > 1 ? knopf(da ? 'Wieder öffnen' : 'In Ordnung', 'cnc-ok', {d: {auftrag: a.id, id: x.id, i}, art: da ? 'leise' : ''}) : ''}</li>`, nr = b => x.befunde.indexOf(b);
  return `<p class="text">${SCHWERE.map(([s, t, f]) => { const n = o.filter(b => b.schwere === s).length; return n ? stand(`${n} ${t === 'Hinweis' && n > 1 ? 'Hinweise' : t}`, f) : ''; }).filter(Boolean).join(' ') || stand('Alles in Ordnung', 'gut')} <span class="leise-t">Geprüft am ${dat(x.fertigAm || x.erstellt)}, ${mz(x.dateien || 0, 'Datei', 'Dateien')}</span></p>` +
    SCHWERE.map(([s, , f]) => { const g = {}; for (const b of o.filter(b => b.schwere === s)) (g[b.titel || b.regel] = g[b.titel || b.regel] || []).push(b); return Object.entries(g).map(([t, l]) => `<details class="mehr" data-auf="cnc-${esc(t)}"${s === 'FEHLER' ? ' open' : ''}><summary>${esc(t)} ${stand(String(l.length), f)}</summary><ul class="liste">${l.map(b => zeile(b, nr(b))).join('')}</ul></details>`).join(''); }).join('') +
    (ok.length ? `<details class="mehr" data-auf="cnc-ok"><summary>Bestätigt (${ok.length})</summary><ul class="liste">${ok.map(b => zeile(b, nr(b), erledigt(a, b))).join('')}</ul></details>` : '') + (x.bericht ? `<p class="text">${knopf('Ausführlicher Bericht', 'cnc-bericht', {z: 'auge', d: {datei: x.bericht}})}</p>` : '');
}

// ---------- Reiter am Auftrag ----------
function modellHtml(m){
  const d = {id: m.id}, l = m.teile || [], zeit = m.fertigAm || m.erstellt, was = [l.length && mz(m.anzahl || summe(l, t => t[4]), 'Teil', 'Teile'), (m.positionen || []).length && mz(m.positionen.length, m.gebaeude ? 'Geschoss' : 'Position', m.gebaeude ? 'Geschosse' : 'Positionen'), m.datei && 'Stand ' + dat(zeit)].filter(Boolean).join(', ');
  return `<div class="modell"><div class="mz">${m.bild ? `<a class="mbild" href="${esc(modellZiel(m))}" tabindex="-1" aria-hidden="true"><img data-datei="${esc(m.bild)}" alt=""></a>` : ''}<div class="t"><b>${esc(m.name)}</b><small>${esc(was)}</small>${m.stand === 'laeuft' ? stand('Wird gerechnet', 'neu') : m.fehler ? `<span class="rot">${esc(m.fehler)}</span>` : m.freigabe ? stand(m.freigabe.datei === m.datei ? `Freigegeben am ${datKurz(m.freigabe.zeit)}` : 'Freigabe gilt für einen älteren Stand', m.freigabe.datei === m.datei ? 'gut' : 'warn') : ''}</div>${m.datei ? `<a class="k haupt" href="${esc(modellZiel(m))}">${zeichen('wuerfel')}<span>3D öffnen</span></a>` : ''}${m.datei && dv() && !m.gebaeude ? `<a class="k" href="${esc(modellZiel(m))}#materialien"><span>Materialien</span></a>` : ''}${dv() ? menue([m.stand !== 'laeuft' && ['Neue Fassung hochladen', 'modell-fassung', d], m.stand !== 'laeuft' && m.skizze && skizzeFrei() && ['Skizze ändern', 'skizze-aendern', d], ...(m.cad ? Object.entries(AUS_SKIZZE).map(([k, [t]]) => [t, 'skizze-datei', {id: m.id, was: k}]) : []), (m.material || []).length && recht('einkauf') > 1 && ['Material bestellen', 'modell-bestellen', d], ['Umbenennen', 'modell-name', d], ['Löschen', 'modell-weg', d, true]]) : ''}</div>` +
    (l.length ? `<details class="mehr" data-auf="teile-${m.id}"><summary>Teileliste (${l.length})</summary>${l.length > 12 ? `<div class="filter"><input type="search" data-filter="#teile-${m.id} tbody tr" placeholder="Position, Teil oder Material" aria-label="Teile filtern"></div>` : ''}<div id="teile-${m.id}">${tabelle([{t: 'Pos.', f: t => t[0] ? `<a href="${esc(modellZiel(m, t[0]))}" title="Im 3D zeigen">${esc(t[0])}</a>` : ''}, {t: 'Teil', k: 'h', f: t => `${esc(t[1])}<small>${esc(t[2])}</small>`}, {t: 'Fertigmass mm', f: t => `<span class="zahl">${esc(t[3])}</span>`}, {t: 'Stück', k: 'r', f: t => t[4]}], l)}</div></details>` : '') +
    ((m.material || []).some(x => x[2]) ? `<details class="mehr" data-auf="mat-${m.id}"><summary>Material (${m.material.length})</summary>${tabelle([{t: 'Material', k: 'h', f: x => esc(x[0])}, {t: 'Teile', k: 'r', f: x => x[1]}, {t: 'Fläche m²', k: 'r', f: x => zahl(x[2], 1)}], m.material)}</details>` : '') + '</div>';
}
const planZeile = d => `<li>${zeichen(/^image/.test(d.typ || '') ? 'kamera' : 'verkauf')}<button type="button" class="t" data-tu="datei" data-id="${d.id}">${esc(d.name || 'Datei')}<small>${datKurz(d.erstellt)}${d.von && pname(d.von) ? ', ' + esc(pname(d.von)) : ''}${d.werkzeug ? ', aus dem Aufmass' : ''}</small></button>${dv() || d.von === ICH().id ? knopf('', 'datei-weg', {art: 'leise', z: 'weg', hilfe: 'Löschen', d: {id: d.id}}) : ''}</li>`;
AKTE.reiter.push({id: 'technik', text: 'Pläne und 3D', reihe: 20, zahl: a => (an('modell') ? modelleVon(a.id).length : 0) + plaeneVon(a.id).length, zeige(a){
  idxFern(); const m = modelleVon(a.id), p = plaeneVon(a.id), d = {auftrag: a.id};
  return `<div class="zwei"><div>${an('modell') ? abschnitt('3D-Modell', m.length ? m.map(modellHtml).join('') : leer('Noch kein 3D-Modell. Aus der CAD-Zeichnung entsteht eine Ansicht, in der die Werkstatt jedes Teil mit Mass und Material antippen kann.'), dv() ? (skizzeFrei() ? knopf('Aus Skizze', 'skizze-neu', {z: 'kamera', d}) : '') + knopf('3D hochladen', 'modell-neu', {z: 'plus', d}) : '') : ''}${an('cnc') ? abschnitt('CNC-Programme', cncHtml(a), dv() ? knopf(pruefungen(a.id).length ? 'Nochmals prüfen' : 'Prüfen', 'cnc-neu', {z: 'cnc', d}) : '') : ''}</div><div>${abschnitt('Pläne und Dateien', p.length ? `<ul class="liste">${p.map(planZeile).join('')}</ul>` : leer('Noch keine Pläne.'), knopf('Hinzufügen', 'plan-neu', {z: 'plus', d}))}${an('aufmass') ? abschnitt('Aufmass', aufmassHtml(a) + weitereAufmasse(a)) : ''}</div></div>`; }});
// In «Mein Tag»: direkt ins 3D des eingeplanten Auftrags
AKTE.kurz.push(a => { const m = an('modell') && bereitesModell(a.id); return m ? `<a class="k nur-z" href="${esc(modellZiel(m))}" aria-label="3D-Modell: ${esc(m.name)}" title="3D-Modell öffnen">${zeichen('wuerfel')}</a>` : ''; });
// Auf der Übersicht des Auftrags: der schnellste Weg zu 3D und Plänen
AKTE.bloecke.push({spalte: 'rechts', reihe: 5, wenn: a => !!(bereitesModell(a.id) || plaeneVon(a.id).some(d => d.art === 'plan')), zeige: a => abschnitt('Pläne und 3D', `<ul class="liste">${(an('modell') ? modelleVon(a.id).filter(m => m.datei) : []).map(m => `<li>${zeichen('wuerfel')}<a class="t" href="${esc(modellZiel(m))}">${esc(m.name)}<small>${m.freigabe && m.freigabe.datei === m.datei ? 'Vom Kunden freigegeben' : '3D-Modell'}</small></a></li>`).join('')}${plaeneVon(a.id).filter(d => d.art === 'plan').slice(0, 5).map(d => `<li>${zeichen('verkauf')}<button type="button" class="t" data-tu="datei" data-id="${d.id}">${esc(d.name)}<small>Plan vom ${datKurz(d.erstellt)}</small></button></li>`).join('')}</ul>`, verweis('Alles', `#/auftrag/${a.id}/technik`))});

// ---------- Suche, Werkstattetikett, Hinweise ----------
SUCHE.push({titel: 'Teile im 3D', wenn: () => an('modell') && recht('auftraege') > 0, suche: t => {
  if (!t || t.length < 2) return []; const aus = [], pos = /^(\S+)?\s*(\d+\.\d+)$/.exec(t.trim());
  for (const m of alle('modelle')) { const a = S.auftraege[m.auftrag]; if (!a || !m.datei) continue; for (const x of m.teile || []) if (pos ? x[0].split(', ').includes(pos[2]) && (!pos[1] || trifft(a.nr + ' ' + a.titel, pos[1])) : trifft([a.nr, x[1], x[2]].join(' '), t)) { aus.push({r: a.phase === 'produktion' ? 0 : a.phase === 'fertig' ? 2 : 1, text: `${x[0]} ${x[1]}`, unter: `${a.nr} ${m.name} · ${x[3]} · ${x[2]}`, ziel: modellZiel(m, x[0])}); if (aus.length > 60) break; } }
  return aus.sort((x, y) => x.r - y.r); }});
/** Etikett aus dem Zuschnitt: der Code enthält den Pfad des CNC-Programms, sein letzter Teil nennt das Bauteil */
CODES.push(t => {
  const n = t.trim().split(/[\\/]/).pop().replace(/\.(mpr|cix|bpp)$/i, ''); if (!/^\d{1,3}_\d{1,3}_/.test(n)) return null; const [h, u] = n.split('_').map(Number), l = [];
  for (const m of alle('modelle')) { const a = S.auftraege[m.auftrag]; if (!a || !m.datei) continue; const genau = (m.teile || []).find(x => x[5] && x[5].split('|').some(p => p.toLowerCase() === n.toLowerCase())), x = genau || (m.teile || []).find(x => x[0].split(', ').includes(h + '.' + u)); if (x) l.push({m, x, a, r: (genau ? 0 : 10) + (a.phase === 'produktion' ? 0 : a.phase === 'fertig' ? 5 : 1)}); }
  l.sort((x, y) => x.r - y.r); if (!l.length || recht('auftraege') < 1) return null; const f = e => { const v = document.createElement('a'); v.href = modellZiel(e.m, h + '.' + u); document.body.appendChild(v); v.click(); v.remove(); };
  return {tu: async () => { const g = l.filter(e => e.r < 10 === l[0].r < 10); if (g.length === 1) return f(g[0]); await fenster({titel: `Teil ${h}.${u}`, k: 'klein', ja: null, nein: 'Schliessen', inhalt: `<p class="text">Dieses Teil gibt es in mehreren Aufträgen.</p><ul class="liste">${g.slice(0, 8).map((e, i) => `<li><button type="button" class="t" data-i="${i}">${esc(e.a.nr + ' ' + e.a.titel)}<small>${esc(e.x[1] + ', ' + e.x[3])}</small></button></li>`).join('')}</ul>`, nach: w => w.addEventListener('click', ev => { const b = ev.target.closest('[data-i]'); if (b) f(g[+b.dataset.i]); })}); }};
});
ZUTUN.push(() => !an('cnc') || recht('auftraege') < 2 ? [] : alle('auftraege').filter(a => ['planung', 'produktion'].includes(a.phase) && a.pl === ICH().id).flatMap(a => { const p = pruefungen(a.id)[0], n = p && p.stand === 'bereit' ? offeneBefunde(a, p).filter(b => b.schwere === 'FEHLER').length : 0; return n ? [{prio: 2, z: 'cnc', titel: `${mz(n, 'Fehler', 'Fehler')} in den CNC-Programmen`, unter: a.nr + ' ' + a.titel, k: 'Ansehen', ziel: `#/auftrag/${a.id}/technik`}] : []; }));

// ---------- Beim Start ----------
/** Beispiel-Aufmasse bereitlegen (nur Beispielbetrieb, einmal je Gerät) */
async function beispielAufmass(){
  if (zustand.modus !== 'beispiel' || ls.roh('b1e:saat')) return; localStorage.setItem('b1e:saat', '1');
  try { const d = await (await fetch('beispiel/aufmass.json')).json(), idx = {}; for (const x of d) { const a = S.auftraege[x.auftrag]; if (!a) continue; const t = JSON.stringify(x.daten).split('@NR@').join(a.nr).split('@TITEL@').join(a.titel).split('@KUNDE@').join(kname(S.kontakte[a.kunde])).split('@HEUTE@').join(jetzt()); if (!ls.roh('b1e:' + x.art + '-' + a.nr)) { localStorage.setItem('b1e:' + x.art + '-' + a.nr, t); (idx[x.art] = idx[x.art] || []).push(Object.assign({nr: a.nr, titel: a.titel, zeit: jetzt()}, x.index)); } }
    for (const [k, l] of Object.entries(idx)) { const n = 'b1e:' + k + '-index', alt = JSON.parse(localStorage.getItem(n) || 'null') || {v: 1, auftraege: []}; alt.auftraege = alt.auftraege.filter(x => !l.some(y => y.nr === x.nr)).concat(l); localStorage.setItem(n, JSON.stringify(alt)); } zeichne({still: true}); } catch(e) { localStorage.removeItem('b1e:saat'); }
}
export function nachStart(){
  beispielAufmass(); for (const m of alle('modelle')) if (m.typ !== 'cnc' && m.stand === 'bereit') auswerten(m); laeufePruefen();
  const r = sessionStorage.getItem('b1:aufgabe'); if (r) { sessionStorage.removeItem('b1:aufgabe'); try { aufgabeFenster(JSON.parse(r)); } catch(e) {} }   // im 3D auf «Aufgabe erfassen» getippt
}
