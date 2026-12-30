/* Materialwahl in der 3D-Ansicht: Liste aller Materialien des Modells und Fenster «Farbe» für ein Material oder ein einzelnes Teil.
   Die Ansicht ruft window.B1_MATERIAL(k) mit ihren Bausteinen auf (Stelle in tools/app_werkzeuge.py). Die Wahl für ein Teil geht vor der Wahl für das Material. */
window.B1_MATERIAL = function(k){
'use strict';
const A = window.AUSSEHEN, {D, P, esc} = k, NEBEN = ['hw', 'mach', 'el', 'bst'];
A.dekore('../lib/');
const liste = () => { try { return JSON.parse(localStorage.getItem('w-materialien') || 'null'); } catch(e) { return null; } };
const zaehle = {}; D.mats.forEach(m => { zaehle[m.name0] = (zaehle[m.name0] || 0) + 1; });
/** Materialien, die im Modell sichtbar etwas ausmachen. Teile ohne Stückliste bringen ihr Material selber mit (p.x.mat). */
const MATS = (() => {
  const l = new Map(), eigenes = m => !k.intern.test(m.name0 || '') && !/^__/.test(m.code || '');
  for (const p of P) {
    if (NEBEN.includes(p.k)) continue; const m = D.mats[p.m], x = p.x && p.x.mat; let s, e;
    if (eigenes(m) && (!x || x === m.name0 || x === m.code)) { s = 'm' + p.m; e = {name: m.name0 || m.code, code: m.code, schluessel: [m.code || m.name0], m: p.m}; if (m.code && m.name0 && zaehle[m.name0] === 1) e.schluessel.push(m.name0); }
    else if (x) { s = 'x' + x; e = {name: x, code: '', schluessel: [x], m: p.m, teil: p.i}; } else continue;
    if (!l.has(s)) l.set(s, Object.assign(e, {n: 0})); l.get(s).n++;
  }
  return [...l.values()].sort((a, b) => b.n - a.n || a.name.localeCompare(b.name, 'de', {numeric: true}));
})();
const imAuftrag = m => { const l = ((liste() || {}).auftrag || {})[k.id] || {}; for (const s of m.schluessel) { const e = l[s]; if (e && (e.art !== 'auto' || e.glanz)) return e; } return null; };
const imBetrieb = m => { const l = (liste() || {}).mat || {}; for (const s of m.schluessel) if (l[s] && l[s].art && l[s].art !== 'auto') return l[s]; return null; };
const zeigt = m => { const e = [imAuftrag(m), imBetrieb(m)].find(e => e && e.art !== 'auto'); return e || k.vonSelbst(m); };
const glanz = e => e && e.glanz && A.GLANZ[e.glanz];
const worte = m => { const a = imAuftrag(m), b = imBetrieb(m), t = e => [A.text(e), glanz(e)].filter(Boolean).join(', '); return a && t(a) ? t(a) : b ? t(b) + ' (für alle Aufträge)' : A.erkenne(m.code, m.name) ? 'Erkannt: ' + A.erkenne(m.code, m.name).name : k.vonSelbst(m) ? 'Am Namen erkannt' : 'Noch nicht gewählt'; };

function dialog(titel, text, form, speichern){
  let d = document.getElementById('farbdlg'); if (d) d.remove(); d = document.createElement('div'); d.id = 'farbdlg';
  d.innerHTML = `<div class="fd-box" role="dialog" aria-modal="true" aria-label="Farbe ändern"><div class="fd-kopf"><b>${esc(titel)}</b><button type="button" class="fd-x" data-fd="zu" aria-label="Schliessen">×</button></div><p class="fd-klein">${text}</p><div data-form></div>${form.zusatz || ''}<div class="fd-fuss"><button type="button" class="chip primary" data-fd="speichern">Speichern</button><button type="button" class="chip" data-fd="zu">Abbrechen</button></div></div>`;
  document.body.appendChild(d); const f = A.formular(d.querySelector('[data-form]'), Object.assign({liste: liste(), pfad: '../lib/'}, form));
  const zu = () => { document.removeEventListener('keydown', taste); d.remove(); }, taste = ev => { if (ev.key === 'Escape' && !(window.FARBWAHL && window.FARBWAHL.offen())) zu(); }; document.addEventListener('keydown', taste);
  d.addEventListener('click', ev => { if (ev.target === d) return zu(); const b = ev.target.closest('[data-fd]'); if (!b) return; if (b.dataset.fd === 'zu') return zu(); const e = f.lies(); if (!e) return; const alle = d.querySelector('[data-alle]'); zu(); speichern(e, !!(alle && alle.checked)); });
  d.querySelector('select').focus();
}
/** Farbe für ein Teil (und gleiche Teile derselben Position) */
function teil(p, bez, pos){
  const s = k.teilKeys(p), e = k.teilWahl(p), wo = s[0] && s[0].startsWith('teil:') ? 'dieses Teil (gleicher Name und gleiches Fertigmass)' : pos + ' (auch gleiche Teile)';
  dialog('Farbe ' + pos, `${esc(bez)}, ${esc(D.mats[p.m].label)}<br>Gilt in diesem Auftrag für ${esc(wo)}. Andere Teile aus diesem Material bleiben.`, {wert: e, auto: 'Wie das Material', autoOhneGlanz: true, autoFarbe: k.farbe(p)}, x => k.speichern(s, x));
}
/** Farbe für ein ganzes Material, auf Wunsch für alle Aufträge */
function material(m){
  const a = imAuftrag(m), b = imBetrieb(m), v = k.vonSelbst(m), d = A.erkenne(m.code, m.name);
  dialog(m.name, `${m.n} ${m.n === 1 ? 'Teil' : 'Teile'}. Einzelne Teile mit eigener Farbe bleiben, wie sie sind.`, {wert: a || b || {}, auto: d ? 'Automatisch: ' + d.name + ', ' + d.hersteller : v ? 'Automatisch, am Namen erkannt' : 'Nicht gewählt', autoFarbe: v && v.farbe, autoEintrag: d, vorschlag: !d,
    zusatz: `<label class="fd-alle"><input type="checkbox" data-alle${!a && b ? ' checked' : ''}><span>Für alle Aufträge mit diesem Material<small>Sonst gilt die Wahl nur für diesen Auftrag.</small></span></label>`},
  (e, alle) => { k.speichern(m.schluessel, e, {text: 'Material', betrieb: alle}); zeichne(); });
}

let kasten = null;
const zeichne = () => { if (kasten) kasten.querySelector('.ml').innerHTML = MATS.map((m, i) => { const e = zeigt(m); return `<li><button type="button" data-m="${i}">${A.muster(e || {farbe: k.grund(m)})}<span><b>${esc(m.name)}</b><small>${esc(worte(m))}</small></span><i>${m.n}</i></button></li>`; }).join(''); };
function zu(){ if (!kasten) return; kasten.remove(); kasten = null; k.knopf.setAttribute('aria-expanded', 'false'); k.knopf.focus(); }
function oeffnen(){
  if (kasten) return zu(); A.stil(); k.leeren(); kasten = document.createElement('section'); kasten.id = 'matliste'; kasten.setAttribute('aria-label', 'Materialien');
  kasten.innerHTML = '<div class="row1"><b>Materialien</b><button type="button" class="close" aria-label="Schliessen">×</button></div><p>Material antippen und das Aussehen wählen. Für ein einzelnes Teil: Teil antippen, dann «Farbe».</p><ul class="ml"></ul>';
  document.body.appendChild(kasten); k.knopf.setAttribute('aria-expanded', 'true'); zeichne(); kasten.querySelector('.close').onclick = zu; kasten.addEventListener('click', ev => { const b = ev.target.closest('[data-m]'); if (b) material(MATS[+b.dataset.m]); });
}
if (MATS.length) { k.knopf.hidden = false; k.knopf.addEventListener('click', oeffnen); if (location.hash === '#materialien') setTimeout(oeffnen, 60); }
return {teil, zu};
};
