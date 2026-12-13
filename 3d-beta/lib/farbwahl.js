/* Farbfächer RAL / NCS (14.12.2026, Wunsch Mathias «bei NCS oder RAL ein Farbkreis, auch für die Beize»).
   Gemeinsam für die Beta-Oberfläche (Auftrag → Materialien) und die 3D-Ansicht (Teil → Farbe). Braucht lib/farben.js (window.FARBEN).
   FARBWAHL.oeffnen({art:'ral'|'ncs', wert:'7016'|'S 2030-Y40R', titel:'…', wahl: w => …}) – legt sich über die Seite, schliesst nach der Wahl. */
(function(){
'use strict';
const RAL_GRUPPEN = [['1', 'Gelb/Beige'], ['2', 'Orange'], ['3', 'Rot'], ['4', 'Violett'], ['5', 'Blau'], ['6', 'Grün'], ['7', 'Grau'], ['8', 'Braun'], ['9', 'Weiss/Schwarz']];
const NCS_TOENE = (() => { const l = []; for (const [a, b] of [['Y', 'R'], ['R', 'B'], ['B', 'G'], ['G', 'Y']]) { l.push(a); for (let i = 10; i <= 90; i += 10) l.push(a + i + b); } return l; })();
const NCS_STUFEN = ['05', '10', '20', '30', '40', '50', '60', '70', '80'];
const GRAU = ['0300', '0500', '1000', '1500', '2000', '2500', '3000', '4000', '5000', '6000', '7000', '8000', '8500', '9000'];
const esc = s => String(s == null ? '' : s).replace(/[&<>"']/g, c => ({'&':'&amp;', '<':'&lt;', '>':'&gt;', '"':'&quot;', "'":'&#39;'})[c]);
const CSS = `
.ff-hinter{position:fixed;inset:0;z-index:2147483000;background:rgba(0,0,0,.35)}
.ff-pop{position:fixed;top:4vh;left:50%;transform:translateX(-50%);width:min(660px,96vw);max-height:92vh;z-index:2147483001;overflow:auto;padding:14px;
  background:var(--b-f1,var(--surface,#fff));color:var(--b-stark,var(--ink,#222));border:1px solid rgba(0,0,0,.18);box-shadow:0 10px 40px rgba(0,0,0,.3);font:14px/1.4 Roboto,system-ui,sans-serif;text-align:left}
.ff-pop .ff-kopf{display:flex;justify-content:space-between;align-items:center;gap:10px}
.ff-pop .ff-zu{background:none;border:0;color:inherit;text-decoration:underline;cursor:pointer;font:inherit;padding:4px}
.ff-pop .ff-hinweis{font-size:12px;opacity:.7;margin:8px 0 0}
.ff-reiter{display:flex;flex-wrap:wrap;gap:6px;margin:10px 0}
.ff-reiter button{display:inline-flex;align-items:center;gap:6px;border:1px solid rgba(0,0,0,.2);background:transparent;color:inherit;padding:5px 9px;font:13px Roboto,system-ui,sans-serif;cursor:pointer}
.ff-reiter button.an{border-color:#8E7861;box-shadow:inset 0 0 0 1px #8E7861}
.ff-reiter span{width:14px;height:14px;display:inline-block;border:1px solid rgba(0,0,0,.2)}
.ff-raster{display:grid;grid-template-columns:repeat(auto-fill,minmax(92px,1fr));gap:6px}
.ff-raster.ff-ncs{grid-template-columns:repeat(auto-fill,minmax(70px,1fr))}
.ff-muster{display:flex;flex-direction:column;justify-content:flex-end;min-height:64px;padding:6px;border:1px solid rgba(0,0,0,.15);background:var(--c);cursor:pointer;text-align:left}
.ff-muster b,.ff-muster small{display:block;background:rgba(255,255,255,.85);color:#222;padding:1px 4px;font-size:11px;line-height:1.3;font-weight:600;overflow:hidden;text-overflow:ellipsis;white-space:nowrap}
.ff-muster small{font-weight:400}
.ff-muster:hover,.ff-zelle:hover{outline:2px solid #8E7861;outline-offset:1px}
.ff-ncsbox{display:flex;flex-wrap:wrap;gap:14px;align-items:flex-start;margin-top:10px}
.ff-kreis{width:220px;max-width:100%;flex:0 0 auto}
.ff-kreis path,.ff-kreis circle{cursor:pointer}
.ff-kreis path.an,.ff-kreis circle.an{stroke:#111;stroke-width:2.5}
.ff-kreis text{font-size:13px;font-weight:700;fill:#fff;user-select:none;pointer-events:none}
.ff-kreis .ff-achse{fill:currentColor;font-size:12px}
.ff-ncsrechts{flex:1 1 260px;min-width:0}
.ff-dreieck{border-collapse:separate;border-spacing:3px}
.ff-dreieck th{font-size:10px;opacity:.6;font-weight:400;padding:0 2px}
.ff-zelle{width:28px;height:28px;border:1px solid rgba(0,0,0,.15);background:var(--c);cursor:pointer;display:block;padding:0}`;
let Z = null;
function stil(){ if (document.getElementById('ff-stil')) return; const s = document.createElement('style'); s.id = 'ff-stil'; s.textContent = CSS; document.head.appendChild(s); }
function zeigen(){
  const F = window.FARBEN; if (!F || !Z) return;
  let inhalt = '';
  if (Z.art === 'ral') {
    const codes = Object.keys(F.RAL).filter(k => k[0] === Z.gruppe);
    inhalt = `<div class="ff-reiter">${RAL_GRUPPEN.map(([g, t]) => `<button type="button" class="${g === Z.gruppe ? 'an' : ''}" data-fw="gruppe" data-g="${g}"><span style="background:${F.RAL[Object.keys(F.RAL).find(k => k[0] === g)][0]}"></span>${t}</button>`).join('')}</div>
      <div class="ff-raster">${codes.map(k => `<button type="button" class="ff-muster" data-fw="wahl" data-wert="${k}" title="RAL ${k} ${esc(F.RAL[k][1])}" style="--c:${F.RAL[k][0]}"><b>${k}</b><small>${esc(F.RAL[k][1])}</small></button>`).join('')}</div>`;
  } else {
    const n = NCS_TOENE.length, r1 = 96, r0 = 58, P = (r, a) => `${(110 + r * Math.cos(a)).toFixed(1)},${(110 + r * Math.sin(a)).toFixed(1)}`;
    const seg = i => { const a0 = (i - .5) / n * 2 * Math.PI - Math.PI / 2, a1 = (i + .5) / n * 2 * Math.PI - Math.PI / 2;
      return `M${P(r0, a0)} L${P(r1, a0)} A${r1},${r1} 0 0 1 ${P(r1, a1)} L${P(r0, a1)} A${r0},${r0} 0 0 0 ${P(r0, a0)} Z`; };
    const kreis = `<svg class="ff-kreis" viewBox="0 0 220 220" role="group" aria-label="NCS-Farbkreis">${NCS_TOENE.map((t, i) => `<path d="${seg(i)}" fill="${F.ncs('S 1060-' + t) || '#ccc'}" data-fw="ton" data-ton="${t}" class="${t === Z.ton ? 'an' : ''}"><title>${t}</title></path>`).join('')}
      <circle cx="110" cy="110" r="50" fill="#9a9a9a" data-fw="ton" data-ton="N" class="${Z.ton === 'N' ? 'an' : ''}"><title>N (unbunt)</title></circle><text x="110" y="115" text-anchor="middle">N</text>
      ${['Y', 'R', 'B', 'G'].map((t, i) => { const a = i / 4 * 2 * Math.PI - Math.PI / 2; return `<text x="${(110 + 106 * Math.cos(a)).toFixed(0)}" y="${(114 + 106 * Math.sin(a)).toFixed(0)}" text-anchor="middle" class="ff-achse">${t}</text>`; }).join('')}</svg>`;
    let rechts = '<p class="ff-hinweis">Im Kreis einen Farbton wählen (Y gelb, R rot, B blau, G grün, Mitte N = grau).</p>';
    if (Z.ton === 'N') rechts = `<div class="ff-raster ff-ncs">${GRAU.map(sv => { const w = 'S ' + sv + '-N', c = F.ncs(w); return c ? `<button type="button" class="ff-muster" data-fw="wahl" data-wert="${w}" title="${w}" style="--c:${c}"><b>${sv}-N</b></button>` : ''; }).join('')}</div>`;
    else if (Z.ton) rechts = `<p class="ff-hinweis" style="margin:0 0 6px">${esc(Z.ton)} · nach unten dunkler (Schwarzanteil), nach rechts bunter (Buntanteil)</p><table class="ff-dreieck"><tbody>${NCS_STUFEN.map(sv => `<tr><th>${sv}</th>${NCS_STUFEN.map(cv => {
        if (+sv + +cv > 90) return '<td></td>'; const w = `S ${sv}${cv}-${Z.ton}`, c = F.ncs(w);
        return `<td>${c ? `<button type="button" class="ff-zelle" data-fw="wahl" data-wert="${w}" title="${w}" style="--c:${c}"></button>` : ''}</td>`; }).join('')}</tr>`).join('')}
        <tr><th></th>${NCS_STUFEN.map(cv => `<th>${cv}</th>`).join('')}</tr></tbody></table>`;
    inhalt = `<div class="ff-ncsbox">${kreis}<div class="ff-ncsrechts">${rechts}</div></div>`;
  }
  Z.pop.innerHTML = `<div class="ff-kopf"><b>${esc(Z.titel || (Z.art === 'ral' ? 'RAL-Farbfächer' : 'NCS-Farbkreis'))}</b><button class="ff-zu" type="button" data-fw="zu">✕ schliessen</button></div>${inhalt}
    <p class="ff-hinweis">Bildschirmfarben sind Näherungen – verbindlich ist der echte Farbfächer.</p>`;
}
function schliessen(){ if (!Z) return; Z.pop.remove(); Z.hinter.remove(); document.removeEventListener('keydown', Z.taste, true); Z = null; }
function oeffnen(o){
  if (!window.FARBEN) return false;
  schliessen(); stil();
  const w = String(o.wert || '').trim().toUpperCase(), r = o.art === 'ral' ? window.FARBEN.ral(w) : null, m = w.match(/-(N|[YRBG](\d0[YRBG])?)$/);
  Z = {art:o.art, titel:o.titel, wahl:o.wahl, gruppe: r ? r.code[0] : (o.gruppe || '9'), ton: m ? m[1] : ''};
  Z.hinter = document.createElement('div'); Z.hinter.className = 'ff-hinter';
  Z.pop = document.createElement('div'); Z.pop.className = 'ff-pop'; Z.pop.setAttribute('role', 'dialog');
  document.body.append(Z.hinter, Z.pop);
  Z.hinter.addEventListener('click', schliessen);
  Z.taste = ev => { if (ev.key === 'Escape') { ev.stopPropagation(); schliessen(); } };
  document.addEventListener('keydown', Z.taste, true);
  Z.pop.addEventListener('click', ev => {
    ev.stopPropagation();
    const el = ev.target.closest('[data-fw]'); if (!el || !Z) return;
    const a = el.dataset.fw;
    if (a === 'zu') schliessen();
    else if (a === 'gruppe') { Z.gruppe = el.dataset.g; zeigen(); }
    else if (a === 'ton') { Z.ton = el.dataset.ton; zeigen(); }
    else if (a === 'wahl') { const f = Z.wahl, wert = el.dataset.wert; schliessen(); if (f) f(wert); }
  });
  zeigen();
  return true;
}
window.FARBWAHL = {oeffnen, schliessen, offen: () => !!Z};
})();
