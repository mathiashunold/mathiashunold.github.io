/* Bild in Fotoqualität: schickt die Ansicht an den eigenen Server (server/bilder.py) und zeigt, wie weit er ist.
   Das fertige Bild legt der Server selbst beim Auftrag unter «Fotos» ab, das Fenster muss dafür nicht offen bleiben. */
window.SERVERBILD = (function(){
'use strict';
const GUETE = {rasch: ['Rasch', 1280, 'Zum Beurteilen, dauert einige Minuten'], fein: ['Fein', 1920, 'Für Kunde und Offerte, dauert um ein Mehrfaches länger']};
const esc = t => String(t == null ? '' : t).replace(/[&<>"]/g, c => ({'&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;'})[c]);
let uhr = 0; const bilder = {};
async function ruf(art, pfad, inhalt){
  let r; try { r = await fetch('../api/bilder' + pfad, {method: art, body: inhalt, cache: 'no-store'}); } catch(e) { throw new Error('Keine Verbindung zum Server.'); }
  const j = await r.json().catch(() => ({})); if (!r.ok) throw new Error(j.fehler || 'Der Server antwortet nicht (' + r.status + ').'); return j;
}
const an = () => !!(window.B1.firma && window.B1.info.bilder && window.B1_MODELL.auftrag);
const zeit = t => new Date(t).toLocaleString('de-CH', {day: '2-digit', month: '2-digit', hour: '2-digit', minute: '2-digit'});
const lage = b => b.stand === 'fertig' ? 'Liegt beim Auftrag unter «Fotos»' : b.stand === 'fehler' ? b.fehler : b.stand === 'rechnet' ? 'Wird gerechnet' + (b.prozent ? ', ' + b.prozent + ' %' : '') : b.davor ? `Wartet, ${b.davor} ${b.davor === 1 ? 'Bild' : 'Bilder'} davor` : 'Wartet';
/** h: {panel, szene(b, h), gzip, groesse()} aus render.js */
function zeige(h){
  clearTimeout(uhr); const modell = window.B1_MODELL.id, [b0, h0] = h.groesse(), mass = g => { const f = GUETE[g][1] / Math.max(b0, h0); return [Math.round(b0 * f), Math.round(h0 * f)]; };
  const p = h.panel(`<h3>Bild in Fotoqualität</h3><p>Der Server rechnet die jetzige Ansicht. Du kannst das Fenster schliessen, das Bild liegt danach beim Auftrag unter «Fotos».</p>
    <div class="rd-zeile"><label>Qualität <select data-sb="guete">${Object.entries(GUETE).map(([k, g]) => `<option value="${k}">${g[0]}, ${mass(k).join(' × ')}</option>`).join('')}</select></label></div><p data-sb="was"></p><p data-sb="rest" hidden></p>
    <div class="rd-zeile"><button type="button" class="haupt" data-sb="los">Rechnen lassen</button><button type="button" data-sb="zu">Zurück</button></div><p data-sb="meldung" role="status"></p><div class="rd-bilder" data-sb="liste"></div>`, 'server');
  const q = n => p.querySelector(`[data-sb="${n}"]`), offen = () => p.isConnected && !p.hidden && p.dataset.art === 'server' && q('liste'), was = () => { q('was').textContent = GUETE[q('guete').value][2] + '.'; };
  was(); q('guete').onchange = was; q('zu').onclick = () => { clearTimeout(uhr); h.panel(''); };
  async function holen(){
    clearTimeout(uhr); let l, a; try { a = await ruf('GET', '?modell=' + encodeURIComponent(modell)); l = a.liste; } catch(e) { if (offen()) { q('meldung').textContent = e.message; uhr = setTimeout(holen, 10000); } return; }
    if (!offen()) return; const ziel = q('liste'), mit = Number.isInteger(a.tag); q('rest').hidden = !mit; if (mit) q('rest').textContent = `Heute ${a.heute} von ${a.tag} Bildern gebraucht.`;
    ziel.innerHTML = l.map(b => `<div class="rd-bild" data-stand="${esc(b.stand)}" data-id="${esc(b.id)}">${b.stand === 'fertig' ? '<img alt="Fertiges Bild">' : ''}<span>${esc((GUETE[b.guete] || [''])[0])}, ${zeit(b.zeit)}<br>${esc(lage(b))}</span></div>`).join('');
    for (const b of l) if (b.stand === 'fertig') { if (!bilder[b.id]) bilder[b.id] = fetch('../api/datei/' + b.id).then(r => r.ok ? r.blob() : Promise.reject(new Error(r.status))).then(x => URL.createObjectURL(new Blob([x], {type: 'image/jpeg'})));
      bilder[b.id].then(u => { const d = ziel.querySelector(`[data-id="${b.id}"]`); if (!d) return; d.querySelector('img').src = u; if (!d.querySelector('a')) { const a = document.createElement('a'); a.href = u; a.download = 'Bild-' + String(window.B1_MODELL.nr || 'Modell').replace(/[^\w-]+/g, '_') + '.jpg'; a.textContent = 'Herunterladen'; a.style.cssText = 'display:inline-block;padding:4px 6px 8px;color:inherit;font-size:13px'; d.append(a); } }, () => { delete bilder[b.id]; const i = ziel.querySelector(`[data-id="${b.id}"] img`); if (i) i.remove(); }); }
    if (l.some(b => b.stand === 'wartet' || b.stand === 'rechnet')) uhr = setTimeout(holen, 4000);
  }
  q('los').onclick = async () => { const k = q('los'), m = q('meldung'), g = q('guete').value, [b, ho] = mass(g); k.disabled = true; m.textContent = 'Die Ansicht wird übertragen …';
    try { await new Promise(ok => setTimeout(ok, 30)); const id = Date.now().toString(36) + Math.random().toString(36).slice(2, 10).padEnd(8, '0'), inhalt = await h.gzip(h.szene(b, ho));
      await ruf('PUT', `/${id}?modell=${encodeURIComponent(modell)}&guete=${g}&b=${b}&h=${ho}`, inhalt); if (offen()) m.textContent = 'Übertragen. Der Server rechnet das Bild.'; await holen(); }
    catch(e) { if (offen()) m.textContent = e.message; } if (offen()) k.disabled = false; };
  holen();
}
return {an, zeige, aus: () => clearTimeout(uhr)};
})();
