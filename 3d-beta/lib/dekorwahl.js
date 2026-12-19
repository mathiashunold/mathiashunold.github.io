// Dekor-Wähler (19.12., Wunsch Mathias «Egger/Swiss-Krono-Dekore zuordnen, mit Filter und Suche») – gemeinsam für beta.js und den 3D-Viewer.
// DEKORWAHL.oeffnen({titel, wert, bib:{id:{name, dekor, hersteller, art, farbe, standard, holz, stein}}, extra:m => 'Suchwörter', wahl:id => …, zu:() => …})
// Suche über alle Wörter (Name, Dekor-Nr., Hersteller, extra), genaue Dekor-Nr. zuerst; Filter Hersteller + Art; Kacheln mit Farbmuster (Dekorbilder sind nur intern).
(function(){
  const ST = {q:'', h:'', art:''}, MAX = 240;
  const esc = s => String(s == null ? '' : s).replace(/[&<>"']/g, c => ({'&':'&amp;', '<':'&lt;', '>':'&gt;', '"':'&quot;', "'":'&#39;'})[c]);
  const herst = m => m.standard ? (m.art === 'stein' ? 'Stein allgemein' : m.art === 'glas' ? 'Glas' : 'Holz allgemein') : m.hersteller ? String(m.hersteller).toLowerCase().replace(/(^|[\s-])\S/g, c => c.toUpperCase()) : 'Eigene';
  const artText = a => a === 'holz' ? 'Holz' : a === 'stein' ? 'Stein' : a === 'glas' ? 'Glas' : 'Uni';
  const CSS = `#dk-wahl{position:fixed;inset:0;z-index:2147483000;display:flex;align-items:center;justify-content:center;padding:16px;background:rgba(0,0,0,.45);
  --dk-f1:var(--b-f1,var(--surface,#fff));--dk-f2:var(--b-f2,var(--surface2,#f4f2ee));--dk-l:var(--b-linie2,var(--line,#ccc));--dk-t:var(--b-text,var(--ink,#222));
  --dk-m:var(--b-matt,var(--muted,#777));--dk-a:var(--b-akzent,#8E7861);font-family:inherit}
#dk-wahl .dk-box{background:var(--dk-f1);color:var(--dk-t);border:1px solid var(--dk-l);width:min(860px,100%);height:min(760px,calc(100vh - 32px));display:flex;flex-direction:column;gap:10px;padding:18px;box-shadow:0 10px 40px rgba(0,0,0,.3);box-sizing:border-box}
#dk-wahl .dk-kopf{display:flex;justify-content:space-between;align-items:center;gap:10px}
#dk-wahl .dk-kopf b{font-size:17px;overflow:hidden;text-overflow:ellipsis;white-space:nowrap}
#dk-wahl .dk-x{border:1px solid var(--dk-l);background:var(--dk-f2);color:var(--dk-t);font:inherit;font-size:18px;min-width:38px;min-height:38px;cursor:pointer}
#dk-wahl .dk-q{width:100%;box-sizing:border-box;padding:10px;border:1px solid var(--dk-l);background:var(--dk-f1);color:var(--dk-t);font:inherit;font-size:15px}
#dk-wahl .dk-filter{display:flex;flex-wrap:wrap;gap:6px}
#dk-wahl .dk-chip{border:1px solid var(--dk-l);background:var(--dk-f2);color:var(--dk-t);padding:6px 10px;font:inherit;font-size:13px;cursor:pointer;min-height:32px}
#dk-wahl .dk-chip.an{background:var(--dk-a);border-color:var(--dk-a);color:#fff}
#dk-wahl .dk-zahl{font-size:12px;color:var(--dk-m)}
#dk-wahl .dk-raster{flex:1;overflow:auto;display:grid;grid-template-columns:repeat(auto-fill,minmax(190px,1fr));gap:8px;align-content:start}
#dk-wahl .dk-kachel{display:flex;gap:10px;align-items:center;text-align:left;border:1px solid var(--dk-l);background:var(--dk-f2);color:var(--dk-t);padding:8px;font:inherit;cursor:pointer;min-height:52px}
#dk-wahl .dk-kachel:hover{border-color:var(--dk-a)}
#dk-wahl .dk-kachel.an{outline:2px solid var(--dk-a);outline-offset:-2px}
#dk-wahl .dk-muster{flex:none;width:34px;height:34px;border:1px solid var(--dk-l);background:var(--mf)}
#dk-wahl .dk-muster.holz{background:repeating-linear-gradient(100deg,color-mix(in srgb,var(--mf) 82%,#000) 0 2px,var(--mf) 2px 7px,color-mix(in srgb,var(--mf) 90%,#fff) 7px 9px,var(--mf) 9px 13px)}
#dk-wahl .dk-txt{display:flex;flex-direction:column;min-width:0}
#dk-wahl .dk-txt b{font-weight:500;overflow:hidden;text-overflow:ellipsis;white-space:nowrap}
#dk-wahl .dk-txt span{font-size:12px;color:var(--dk-m)}
@media (max-width:560px){#dk-wahl{padding:0}#dk-wahl .dk-box{height:100%;border:0}#dk-wahl .dk-raster{grid-template-columns:1fr}}`;
  function oeffnen({titel, wert, bib, extra, wahl, zu}){
    if (!document.getElementById('dk-wahl-css')) { const s = document.createElement('style'); s.id = 'dk-wahl-css'; s.textContent = CSS; document.head.appendChild(s); }
    const alle = Object.entries(bib || {}).map(([id, m]) => ({id, m, h:herst(m),
      such:[id, m.name, m.dekor, m.hersteller, artText(m.art), extra ? extra(m) : ''].filter(Boolean).join(' ').toLowerCase()}));
    const hs = {}; alle.forEach(x => { hs[x.h] = (hs[x.h] || 0) + 1; });
    const hListe = Object.keys(hs).sort((a, b) => (/allgemein|Eigene|^Glas$/.test(a) - /allgemein|Eigene|^Glas$/.test(b)) || a.localeCompare(b, 'de'));
    if (ST.h && !hs[ST.h]) ST.h = '';
    let box = document.getElementById('dk-wahl'); if (box) box.remove();
    box = document.createElement('div'); box.id = 'dk-wahl'; box.setAttribute('role', 'dialog'); box.setAttribute('aria-label', titel || 'Dekor wählen');
    const chip = (w, t, an, attr) => `<button type="button" class="dk-chip${an ? ' an' : ''}" ${attr}="${esc(w)}" aria-pressed="${an}">${esc(t)}</button>`;
    box.innerHTML = `<div class="dk-box"><div class="dk-kopf"><b>${esc(titel || 'Dekor wählen')}</b><button type="button" class="dk-x" data-dk-zu aria-label="Schliessen">✕</button></div>
      <input class="dk-q" type="search" data-dk-q placeholder="Suchen: Name, Dekor-Nr. (z. B. U999, H1145), Holzart …" value="${esc(ST.q)}" aria-label="Dekor suchen">
      <div class="dk-filter">${chip('', 'Alle Hersteller', !ST.h, 'data-dk-h')}${hListe.map(h => chip(h, h + ' (' + hs[h] + ')', ST.h === h, 'data-dk-h')).join('')}</div>
      <div class="dk-filter">${chip('', 'Alle Arten', !ST.art, 'data-dk-art')}${['uni', 'holz', 'stein', 'glas'].map(a => chip(a, artText(a), ST.art === a, 'data-dk-art')).join('')}</div>
      <div class="dk-zahl" data-dk-zahl></div><div class="dk-raster" data-dk-raster></div></div>`;
    document.body.appendChild(box);
    const q = s => box.querySelector(s), qa = s => Array.from(box.querySelectorAll(s));
    const zeichnen = () => {
      const w = ST.q.toLowerCase().split(/\s+/).filter(Boolean), genau = x => w.length === 1 && String(x.m.dekor || '').toLowerCase() === w[0];
      const t = alle.filter(x => (!ST.h || x.h === ST.h) && (!ST.art || (x.m.art || 'uni') === ST.art) && w.every(s => x.such.includes(s)));
      t.sort((a, b) => (b.id === wert) - (a.id === wert) || genau(b) - genau(a) || String(a.m.name).localeCompare(String(b.m.name), 'de'));
      q('[data-dk-zahl]').textContent = t.length ? `${t.length} Dekor${t.length === 1 ? '' : 'e'}${t.length > MAX ? ` – die ersten ${MAX} gezeigt, Suche verfeinern` : ''}` : 'Keine Treffer.';
      q('[data-dk-raster]').innerHTML = t.slice(0, MAX).map(x => `<button type="button" class="dk-kachel${x.id === wert ? ' an' : ''}" data-dk-id="${esc(x.id)}" title="${esc([x.m.name, x.m.dekor, x.h].filter(Boolean).join(' · '))}">
        <span class="dk-muster${x.m.art === 'holz' ? ' holz' : ''}" style="--mf:${esc(x.m.farbe || '#ccc')}"></span><span class="dk-txt"><b>${esc(x.m.name || x.id)}</b><span>${esc([x.m.dekor, x.h, artText(x.m.art)].filter(Boolean).join(' · '))}</span></span></button>`).join('');
    };
    const taste = ev => { if (ev.key === 'Escape') { ev.stopPropagation(); ev.preventDefault(); schliessen(false); } };
    const schliessen = gewaehlt => { box.remove(); document.removeEventListener('keydown', taste, true); if (!gewaehlt && zu) zu(); };
    document.addEventListener('keydown', taste, true);
    box.addEventListener('input', ev => { if (ev.target.matches('[data-dk-q]')) { ST.q = ev.target.value; zeichnen(); } });
    box.addEventListener('click', ev => {
      const t = ev.target.closest('button');
      if (ev.target === box || (t && t.matches('[data-dk-zu]'))) return schliessen(false);
      if (!t) return;
      const umschalten = attr => qa('[' + attr + ']').forEach(b => { b.classList.toggle('an', b === t); b.setAttribute('aria-pressed', b === t); });
      if (t.matches('[data-dk-h]')) { ST.h = t.dataset.dkH; umschalten('data-dk-h'); zeichnen(); }
      else if (t.matches('[data-dk-art]')) { ST.art = t.dataset.dkArt; umschalten('data-dk-art'); zeichnen(); }
      else if (t.matches('[data-dk-id]')) { schliessen(true); wahl(t.dataset.dkId); }
    });
    zeichnen();
    setTimeout(() => { const i = q('[data-dk-q]'); if (i && !matchMedia('(pointer:coarse)').matches) i.focus(); }, 0);
  }
  window.DEKORWAHL = {oeffnen, herst, artText, zustand:ST};
})();
