/* Bildschirm für die Werkstatt: grosse Anzeige ohne Menü. Zeigt, wer heute und am nächsten Arbeitstag was macht, oder die ganze Woche.
   Die Schrift wird so gross, wie alles ohne Scrollen Platz hat. Neue Daten holt der Abgleich jede Minute. */
import {$, $$, esc, heute, plus, montag, vonIso, kw, datKurz, MON, std, nach, ls, trifft} from './kern.js';
import {S, E, alle, eSetzen} from './daten.js';
import {zeichen, knopf, seite, aktionen, fenster, felder, recht, zeichne, leer, meldung, gehe, ort, SUCHE, NEU} from './ui.js';
import {personen, pensum, abwesenheit, einsaetze} from './rechnen.js';
import {farbeVon, montagen} from './planung.js';
import {betriebsTag, WTAG} from './heute.js';
import {adresse, pname} from './teile.js';

// ---------- Mitteilung an alle: auf dem Bildschirm und auf der Startseite ----------
aktionen({'mitteilung': () => { const m = E('mitteilung'); return fenster({titel: 'Mitteilung an alle', ja: 'Speichern', inhalt: `<p class="leise-t">Steht bei allen auf der Startseite und auf dem Bildschirm in der Werkstatt.</p>` + felder({n: 'text', l: 'Text', t: 'lang', w: m.text, k: 'ganz', zeilen: 3, platz: 'z. B. Am Freitag ab 16 Uhr räumen wir gemeinsam auf.'}, {n: 'bis', l: 'Anzeigen bis und mit', t: 'datum', w: m.bis, hilfe: 'Leer = bis du sie löschst'}), links: m.text ? knopf('Löschen', 'mitteilung-weg', {art: 'leise'}) : '',
  fertig: d => { eSetzen('mitteilung', {text: d.text.trim(), bis: d.bis || ''}); if (d.text.trim()) meldung('Alle sehen die Mitteilung.'); }}); },
  'mitteilung-weg'(el){ el.closest('dialog').close(); eSetzen('mitteilung', {text: '', bis: ''}); meldung('Mitteilung gelöscht.'); }});
NEU.push({text: 'Mitteilung an alle', tu: 'mitteilung', wenn: () => recht('planung') > 1});

// ---------- Anzeige ----------
const svc = a => a && a.typ === 'service', ortVon = a => (a.service || {}).ort || a.objekt || adresse(S.kontakte[a.kunde]);
const einsatz = (p, kurz) => b => { const a = S.auftraege[b.auftrag], raus = a && (svc(a) || b.art === 'montage') && !kurz && ortVon(a); return `<button type="button" class="einsatz${b.fertig ? ' fertig' : ''}" style="--pf:${b.auftrag ? farbeVon(b.auftrag) : '#e2e4e4'}" data-tu="einsatz" data-id="${b.id}"><b>${b.fertig ? zeichen('haken') : ''}${b.um ? esc(b.um) + ' ' : ''}${esc(a ? (kurz ? '' : a.nr + ' ') + a.titel : b.text || 'Ohne Auftrag')}</b>${[a && b.text, !p.mittel && std(b.std) + ' h', raus].filter(Boolean).map(esc).join(', ')}</button>`; };
const tagInhalt = (p, t, kurz) => { const x = !p.mittel && abwesenheit(p, t), l = einsaetze(p.id, t); return (x ? `<span class="weg">${esc(x.art)}${x.teil === 'halb' ? ', halber Tag' : ''}</span>` : '') + (x && x.teil !== 'halb' ? '' : l.map(einsatz(p, kurz)).join('')) || (p.mittel ? '' : `<span class="weg">${pensum(p, t) ? (kurz ? '' : 'Noch offen') : 'Frei'}</span>`); };
const tagName = (t, ab) => t === heute() ? 'Heute' : t === plus(heute(), 1) ? 'Morgen' : WTAG[vonIso(t).getDay()] + (t >= plus(ab, 7) ? ` ${vonIso(t).getDate()}.` : '');
function heuteHtml(){
  const a = betriebsTag(), b = betriebsTag(plus(a, 1)), ps = personen().filter(p => !p.mittel || einsaetze(p.id, a).length || einsaetze(p.id, b).length), bis = plus(a, 8);
  const l = [...alle('auftraege').filter(x => !svc(x) && x.montage && !['fertig', 'anfrage'].includes(x.phase) && x.montage <= bis && (x.montageBis || x.montage) >= a).map(x => ({t: x.montage < a ? a : x.montage, um: '', a: x, was: x.montage < a ? 'Montage läuft' : 'Montage'})), ...alle('auftraege').filter(x => svc(x) && x.phase !== 'fertig' && (x.service || {}).termin >= a && x.service.termin <= bis).map(x => ({t: x.service.termin, um: x.service.um || '', a: x, was: 'Service' + (x.service.monteur ? ', ' + pname(x.service.monteur) : '')}))].sort(nach(x => x.t + ' ' + x.um)).slice(0, 8);
  return `<div class="sg"><table class="stab"><thead><tr><th></th><th>${tagName(a, a)}</th><th>${tagName(b, a)}</th></tr></thead><tbody>${ps.map(p => `<tr><th scope="row">${esc(p.name)}</th><td><div>${tagInhalt(p, a)}</div></td><td><div>${tagInhalt(p, b)}</div></td></tr>`).join('')}</tbody></table><aside><h2>Beim Kunden</h2>${l.length ? `<ul>${l.map(x => `<li><b>${datKurz(x.t)}${x.um ? ' ' + esc(x.um) : ''}</b><span>${esc(x.a.titel)}</span><small>${esc([x.was, ortVon(x.a)].filter(Boolean).join(', '))}</small></li>`).join('')}</ul>` : '<p>In den nächsten Tagen keine Termine.</p>'}</aside></div>`;
}
function wocheHtml(){
  const w = montag(betriebsTag()), ps = personen(), ta = [0, 1, 2, 3, 4, 5, 6].map(i => plus(w, i)).filter((t, i) => i < 5 || alle('plan').some(b => b.tag === t)), mt = ta.map(montagen);
  return `<div class="woche" style="--tage:${ta.length}"><div class="wk"></div>${ta.map(t => `<div class="wk${t === heute() ? ' heute' : ''}">${WTAG[vonIso(t).getDay()]} ${vonIso(t).getDate()}.</div>`).join('')}${mt.some(x => x.length) ? `<div class="wp">Montage</div>${mt.map(l => `<div class="mt">${l.map(a => `<a href="#/auftrag/${a.id}" style="--pf:${farbeVon(a.id)}">${esc(a.titel)}</a>`).join('')}</div>`).join('')}` : ''}${ps.map(p => `<div class="wp">${esc(p.name)}</div>${ta.map(t => `<div class="tag${!p.mittel && !pensum(p, t) ? ' frei' : ''}">${tagInhalt(p, t, true)}</div>`).join('')}`).join('')}</div>`;
}
const uhrzeit = () => { const d = new Date(); return `${d.getHours()}:${String(d.getMinutes()).padStart(2, '0')}`; };
let gezeichnet = '', wann = 0, wach = null, zuletztBedient = Date.now();
/** Schrift so gross wählen, dass alles ohne Scrollen Platz hat. Am Handy bleibt sie normal. */
function passe(){ const e = $('.schirm'); if (!e) return; if (innerWidth < 761) { e.style.fontSize = ''; return; } let g = Math.min(64, innerWidth / 70), k = 12; const gross = () => { e.style.fontSize = g + 'px'; return e.offsetHeight > innerHeight - ($('#hinweis').offsetHeight || 0); }; if (!gross()) return; let u = k, o = g; for (let i = 0; i < 9; i++) { g = (u + o) / 2; if (gross()) o = g; else u = g; } g = u; gross(); }
/** Anzeige nicht einschlafen lassen, solange sie offen ist */
async function wachHalten(an){ try { if (an && !wach && !document.hidden && navigator.wakeLock) { wach = await navigator.wakeLock.request('screen'); wach.addEventListener('release', () => { wach = null; }); } else if (!an && wach) { const w = wach; wach = null; await w.release(); } } catch(e) {} }
seite('bildschirm', {recht: 'planung', nav: 'planung', voll: true, zeige([, r]){
  const d = new Date(), w = r === 'woche', m = E('mitteilung'), text = m.text && (!m.bis || m.bis >= heute()) ? m.text : ''; gezeichnet = heute(); wann = Date.now();
  return `<div class="schirm"><header><div><h1>${WTAG[d.getDay()]}, ${d.getDate()}. ${MON[d.getMonth()]}</h1><p>Woche ${kw(heute())}</p></div><div class="reihe">${w ? knopf('Heute zeigen', 'gehe', {art: 'leise', d: {hin: '#/bildschirm'}}) : knopf('Ganze Woche zeigen', 'gehe', {art: 'leise', d: {hin: '#/bildschirm/woche'}})}${document.fullscreenEnabled ? knopf('Ganzer Bildschirm', 'schirm-voll', {art: 'leise'}) : ''}${knopf('Schliessen', 'schirm-zu', {art: 'leise'})}</div><time>${uhrzeit()}</time></header>${text ? `<p class="mitteilung">${esc(text).replace(/\n/g, '<br>')}</p>` : ''}${personen().length ? w ? wocheHtml() : heuteHtml() : leer('Noch niemand ist einplanbar.')}</div>`; },
  nach(){ passe(); wachHalten(true); if (document.fonts && document.fonts.status !== 'loaded') document.fonts.ready.then(passe); }});
aktionen({'schirm-voll'(){ document.fullscreenElement ? document.exitFullscreen() : document.documentElement.requestFullscreen().catch(() => meldung('Dieses Gerät erlaubt hier keine Vollanzeige.', 'warn')); },
  'schirm-zu'(){ if (document.fullscreenElement) document.exitFullscreen().catch(() => {}); gehe('#/planung'); }});
addEventListener('resize', passe); for (const e of ['pointerdown', 'keydown', 'wheel']) addEventListener(e, () => { zuletztBedient = Date.now(); }, {passive: true, capture: true});
document.addEventListener('visibilitychange', () => { if (!document.hidden && ort().teile[0] === 'bildschirm') wachHalten(true); });
setInterval(() => {
  const da = ort().teile[0] === 'bildschirm', t = $('.schirm time'); if (!da) { wachHalten(false); if (document.fullscreenElement && $('#seite') && Date.now() - zuletztBedient > 180000 && !$('dialog[open]')) gehe('#/bildschirm'); return; }   // an der Wand: nach drei Minuten ohne Eingabe zurück zur Anzeige
  if (t && t.textContent !== uhrzeit()) t.textContent = uhrzeit(); if (gezeichnet && (gezeichnet !== heute() || Date.now() - wann > 600000)) zeichne({still: true});
}, 2000);
SUCHE.push({titel: 'Anzeige', wenn: () => recht('planung') > 0, suche: t => t && trifft('Bildschirm Anzeige Werkstatt Monitor', t) ? [{text: 'Bildschirm für die Werkstatt', unter: 'Planung gross anzeigen', ziel: '#/bildschirm'}] : []});
