/* Einstellungen → Materialien: eigene Platten, Hölzer, Farben und Abdeckungen der Schreinerei. Sie stehen im 3D zur Auswahl.
   Abgelegt in modell/materialien.json, zusammen mit der Wahl je Auftrag (schreibt die 3D-Ansicht, modell/lader.js). */
import '../lib/aussehen.js';
import {$, esc, ls, neueId, jetzt} from './kern.js';
import {zustand, Fern} from './daten.js';
import {knopf, tabelle, fenster, felder, aktionen, meldung, frage, recht, zeichne} from './ui.js';

const M = window.AUSSEHEN, PFAD = 'modell/materialien.json', platz = () => (zustand.modus === 'firma' ? 'b1f:' : 'b1e:') + 'w-materialien';
const lokal = () => { try { return JSON.parse(ls.roh(platz()) || 'null'); } catch(e) { return null; } }, merken = l => localStorage.setItem(platz(), JSON.stringify(l));
const ART = {uni: 'Farbe', holz: 'Holz', stein: 'Stein', glas: 'Glas'}, darf = () => recht('auftraege') > 1 && recht('einstellungen') > 1;
const text64 = t => { const b = new TextEncoder().encode(t); let s = ''; for (let i = 0; i < b.length; i += 32768) s += String.fromCharCode(...b.subarray(i, i + 32768)); return btoa(s); };
const fern = async () => { const r = await Fern.ruf('GET', `/contents/${PFAD}?ref=${Fern.DB}`); return r ? {sha: r.sha, d: JSON.parse(new TextDecoder().decode(Uint8Array.from(atob(String(r.content).replace(/\s/g, '')), c => c.charCodeAt(0))))} : {sha: null, d: null}; };

let geholt = 0;
/** Beim Öffnen den Stand der anderen Geräte holen, höchstens einmal je Minute */
async function holen(){
  if (zustand.modus !== 'firma' || !Fern.bereit() || !navigator.onLine || Date.now() - geholt < 60000) return; geholt = Date.now();
  try { const f = await fern(), vor = JSON.stringify(lokal()), neu = M.mischen(f.d, lokal()); if (JSON.stringify(neu) !== vor) { merken(neu); zeichne({still: true}); } } catch(e) { if (!e.netz) console.error(e); }
}
/** Speichert ein Material. Zuerst auf dem Gerät, dann für alle; war jemand schneller, wird nochmals zusammengeführt. */
async function sichern(id, m, text){
  const l = M.mischen(lokal(), null); l.bibliothek[id] = Object.assign({}, m, {zeit: jetzt()}); merken(l); let alle = true;
  if (zustand.modus === 'firma') for (let v = 0; ; v++) {
    try { const f = await fern(), neu = M.mischen(f.d, lokal()); await Fern.schreib(PFAD, text64(JSON.stringify(neu, null, 1)), f.sha, text); merken(neu); break; }
    catch(e) { if ((e.status === 409 || e.status === 422) && v < 4) { await new Promise(ok => setTimeout(ok, 400 * (v + 1))); continue; } if (!e.netz && navigator.onLine) throw e; alle = false; break; }
  }
  zeichne(); return alle;
}
const fertig = (t, alle) => meldung(alle ? t : t + ' Übertragen wird beim nächsten Speichern mit Internet.', alle ? '' : 'warn');

async function materialFenster(id){
  const alt = id ? (lokal() || {}).bibliothek[id] : null; if (id && !alt) return; let form;
  await fenster({titel: alt ? 'Material' : 'Neues Material', links: alt ? knopf('Entfernen', 'material-weg', {art: 'leise', d: {id}}) : '',
    inhalt: felder({n: 'name', l: 'Name', w: alt && alt.name, pflicht: true, k: 'ganz', platz: 'z. B. Fronten weiss matt'}, {n: 'hersteller', l: 'Hersteller', w: alt && alt.hersteller}, {n: 'dekor', l: 'Dekor- oder Artikelnummer', w: alt && alt.dekor}) + '<h3 class="zh">Aussehen</h3><div class="auform"></div>' + (alt ? '<p class="leise-t">Aufträge, die dieses Material schon verwenden, behalten das bisherige Aussehen.</p>' : ''),
    nach: d => { form = M.formular($('.auform', d), {wert: alt && Object.assign({}, alt, {materialId: ''}), pfad: 'lib/', knopf: 'k'}); },
    async fertig(w){ const e = form.lies(); if (!e) return false; const m = Object.assign(e, {name: w.name, hersteller: w.hersteller || '', dekor: w.dekor || ''}); fertig('Material gespeichert.', await sichern(id || neueId(), m, 'Material: ' + w.name)); }});
}
aktionen({
  'dekore-ansehen': () => fenster({titel: 'Materialbibliothek', ohneFuss: true, inhalt: '<p class="leise-t">Diese Dekore sind für euch freigegeben. Steht Hersteller und Dekornummer im Materialnamen aus dem CAD, wählt das 3D sie von selbst. Sonst wählst du sie dort über «Materialien».</p><div class="au-dekore"></div>', nach: d => { M.dekorSuche($('.au-dekore', d), {pfad: 'lib/'}); }}),
  material: (el, d) => darf() && materialFenster(d.id), 'material-neu': () => materialFenster(),
  async 'material-weg'(el, d){ const m = (lokal() || {}).bibliothek[d.id], f = el.closest('dialog'); if (!m || !await frage('Material entfernen?', `«${m.name}» steht dann nicht mehr zur Auswahl. Aufträge, die es verwenden, behalten ihr Aussehen.`, 'Entfernen', true)) return; f.close(); fertig('Material entfernt.', await sichern(d.id, Object.assign({}, m, {weg: true}), 'Material entfernt: ' + m.name)); },
});

export function materialienHtml(){
  holen(); M.stil(); M.dekore('lib/'); const l = M.bibliothek(lokal()).map(([id, m]) => Object.assign({}, m, {id}));
  return `<p class="leise-t text">Platten, Hölzer, Farben und Abdeckungen, die ihr oft braucht. Im 3D eines Auftrags wählst du sie über den Knopf «Materialien» für ein ganzes Material oder in der Karte eines Teils über «Farbe».</p>` +
    (M.DEKORE ? `<p class="reihe text">${knopf('Materialbibliothek ansehen', 'dekore-ansehen')}</p>` : '') +
    (l.length > 12 ? '<div class="filter"><input type="search" data-filter=".matliste tbody tr" placeholder="Name, Hersteller oder Nummer" aria-label="Materialien filtern"></div>' : '') +
    tabelle([{t: '', f: m => M.muster(m).replace('au-muster', 'au-muster klein')}, {t: 'Name', k: 'h', f: m => `${esc(m.name)}<small>${esc([m.hersteller, m.dekor].filter(Boolean).join(', '))}</small>`}, {t: 'Art', f: m => esc(ART[m.art] || '')}, {t: 'Aussehen', f: m => esc([M.text(m), M.GLANZ[m.glanz]].filter(Boolean).join(', '))}], l, Object.assign({k: 'matliste', leer: 'Noch keine eigenen Materialien. ' + (M.DEKORE ? 'Dekore, ' : '') + 'RAL, NCS, Holz, Stein und Glas stehen im 3D immer zur Auswahl.'}, darf() ? {tu: 'material'} : {})) +
    (darf() ? `<p class="reihe text">${knopf('Material', 'material-neu', {z: 'plus', art: 'haupt'})}</p>` : '');
}
