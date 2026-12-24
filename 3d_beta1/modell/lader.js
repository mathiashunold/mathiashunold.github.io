/* Lädt das 3D-Modell eines Auftrags aus dem Speicher der App (beim ersten Mal aus dem Speicher der Firma) und startet danach die Ansicht. */
(function(){
'use strict';
const G = window.GEMEINSAM, $ = s => document.querySelector(s), id = new URLSearchParams(location.search).get('id') || '';
const FARBEN = 'modell/materialien.json', lokal = () => { try { return JSON.parse(localStorage.getItem('w-materialien') || 'null'); } catch(e) { return null; } };
// Farben und Materialien gelten für alle Geräte des Betriebs: Einträge einzeln zusammenführen, die neuere Zeit gewinnt
function mischen(a, b){
  const m = {v: 2, bibliothek: {}, mat: {}, auftrag: {}}, neuer = (z, k, x) => { if (!z[k] || String(x.zeit || '') > String(z[k].zeit || '')) z[k] = x; };
  for (const q of [a, b]) if (q) { for (const [k, x] of Object.entries(q.mat || {})) neuer(m.mat, k, x); for (const [k, x] of Object.entries(q.bibliothek || {})) neuer(m.bibliothek, k, x);
    for (const [n, l] of Object.entries(q.auftrag || {})) for (const [k, x] of Object.entries(l || {})) neuer(m.auftrag[n] = m.auftrag[n] || {}, k, x); }
  return m;
}
const setze = l => { try { localStorage.setItem('w-materialien', JSON.stringify(l)); } catch(e) {} };
window.B1_FARBEN = {mischen, async sichern(text){
  if (!B1.firma || !G.token()) return false;
  for (let v = 0; ; v++) { const f = await G.holeJson(FARBEN), neu = mischen(f.d, lokal());
    try { await G.schreibe(FARBEN, G.b64enc(JSON.stringify(neu, null, 1)), f.sha, text); setze(neu); return true; } catch(e) { if ((e.status !== 409 && e.status !== 422) || v > 4) throw e; await new Promise(ok => setTimeout(ok, 400 * (v + 1))); } }
}};
// Beim ersten Öffnen entsteht das kleine Bild, das in der App beim Auftrag steht
function vorschau(m){
  const V = window.V3D; if (!V || !V.renderer || document.hidden || document.querySelector('dialog[open],#rendern')) return;
  try { V.renderer.render(V.scene, V.camera); const q = V.renderer.domElement, c = document.createElement('canvas'), b = Math.min(q.width, q.height * 4 / 3), h = b * 3 / 4; c.width = 640; c.height = 480;
    c.getContext('2d').drawImage(q, (q.width - b) / 2, (q.height - h) / 2, b, h, 0, 0, 640, 480); c.toBlob(x => { if (x) B1.ablegen(x, {name: 'Vorschau', art: 'vorschau', auftrag: m.auftrag, modell: id}).catch(() => {}); }, 'image/jpeg', .82); } catch(e) {}
}
function fehler(t){ const l = $('#laden'); l.innerHTML = '<div><p></p><a class="chip primary">Zurück zum Auftrag</a></div>'; l.querySelector('p').textContent = t; l.querySelector('a').href = B1.ziel; }
(async () => {
  const [modelle, auftraege] = await Promise.all([B1.sammlung('modelle'), B1.sammlung('auftraege')]), m = modelle[id];
  if (!m || m.weg || !m.datei) return fehler('Dieses 3D-Modell ist auf dem Gerät nicht vorhanden. Bitte in der App den Auftrag öffnen und nochmals versuchen.');
  const a = auftraege[m.auftrag] || {}, holen = B1.firma && navigator.onLine ? Promise.race([G.holeJson(FARBEN).then(f => { if (f.d) setze(mischen(f.d, lokal())); }), new Promise(ok => setTimeout(ok, 4000))]).catch(() => {}) : null;
  const b = await B1.datei(m.datei); if (!b) return fehler(navigator.onLine ? 'Das 3D-Modell konnte nicht geladen werden.' : 'Dieses 3D-Modell war auf dem Gerät noch nie offen. Dafür braucht es einmal Internet.');
  window.B1_DATEN = JSON.parse(await b.text()); await holen;
  window.B1_MODELL = {id, nr: a.nr || '', auftrag: m.auftrag, titel: m.name || a.titel || '3D-Modell'};
  document.title = window.B1_MODELL.titel + (a.nr ? ' · ' + a.nr : ''); $('header h1').textContent = window.B1_MODELL.titel;
  window.B1_START(); $('#laden').remove();
  if (!m.bild) setTimeout(() => vorschau(m), 3500);
})().catch(e => { console.error(e); fehler('Das 3D-Modell konnte nicht geöffnet werden (' + e.message + ').'); });
})();
