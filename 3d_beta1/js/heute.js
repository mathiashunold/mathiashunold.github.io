/* Startseite: was jetzt zu tun ist und was heute läuft. Für die Werkstatt zuerst die Uhr und der eigene Tag. */
import {$, esc, heute, plus, vonIso, WT, MON, datKurz, std, nach, mz, ls, relativ, montag, summe} from './kern.js';
import {S, E, alle, zustand, altBekannt, altSuchen} from './daten.js';
import {zeichen, knopf, verweis, stand, leer, kopf, abschnitt, seite, aktionen, recht, ICH, ZUTUN, AKTE, zeichne, kname} from './ui.js';
import {einsaetze, abwesenheit, personen, kapazitaet} from './rechnen.js';
import {pname, link, auftragZiel, adresse, kartenLink} from './teile.js';
import {zeile as aufgabenZeile} from './aufgaben.js';
import {uhrHtml} from './zeit.js';

export const WTAG = ['Sonntag', 'Montag', 'Dienstag', 'Mittwoch', 'Donnerstag', 'Freitag', 'Samstag'];
const zuTun = () => ZUTUN.flatMap(f => { try { return f() || []; } catch(e) { console.error(e); return []; } }).sort((a, b) => a.prio - b.prio || String(a.faellig || '9').localeCompare(String(b.faellig || '9')));
const zeile = x => x.aufgabe ? aufgabenZeile(x.aufgabe, {ohnePerson: true}) : `<li class="zutun${x.prio === 1 ? ' eilt' : ''}"><span class="zi">${zeichen(x.z || 'aufgaben')}</span>${x.ziel ? `<a class="t" href="${esc(x.ziel)}">` : '<span class="t">'}${esc(x.titel)}<small>${esc(x.unter || '')}</small>${x.ziel ? '</a>' : '</span>'}${x.knopf ? knopf(x.knopf, x.tu, {d: x.d}) : x.ziel ? verweis(x.k || 'Öffnen', x.ziel) : ''}</li>`;
function zuTunHtml(){
  const l = zuTun(), MAX = 9; if (!l.length) return leer('Alles erledigt. Für dich ist nichts offen.');
  return `<ul class="liste">${l.slice(0, MAX).map(zeile).join('')}</ul>${l.length > MAX ? `<details class="mehr" data-auf="zutun"><summary>${l.length - MAX} weitere anzeigen</summary><ul class="liste">${l.slice(MAX).map(zeile).join('')}</ul></details>` : ''}`;
}
const ortVon = a => (a.service || {}).ort || a.objekt || adresse(S.kontakte[a.kunde]);
const einsatzZeile = b => { const a = S.auftraege[b.auftrag], vorOrt = a && (b.art === 'montage' || a.typ === 'service'), o = vorOrt && ortVon(a); return `<li>${a ? `<a class="t" href="${auftragZiel(a)}">` : '<span class="t">'}<b>${esc(a ? a.titel : b.text || 'Ohne Auftrag')}</b><small>${esc([a && a.nr, a && b.text, vorOrt && kname(S.kontakte[a.kunde])].filter(Boolean).join(', '))}</small>${a ? '</a>' : '</span>'}${a ? AKTE.kurz.map(f => f(a)).join('') : ''}${o ? `<a class="k nur-z" href="${kartenLink(o)}" target="_blank" rel="noopener" aria-label="Karte: ${esc(o)}" title="${esc(o)}">${zeichen('karte')}</a>` : ''}<span class="zahl">${b.um ? esc(b.um) + '<br>' : ''}${std(b.std)} h</span></li>`; };
function meinTag(){
  const p = ICH(), h = heute(), l = einsaetze(p.id, h), ab = abwesenheit(p, h); let m = plus(h, 1); for (let i = 0; i < 7 && !einsaetze(p.id, m).length; i++) m = plus(m, 1); const mo = einsaetze(p.id, m);
  return abschnitt('Heute eingeplant', ab && ab.teil !== 'halb' ? `<p class="text">${stand(ab.art, 'neu')}</p>` : l.length ? `<ul class="liste">${l.map(einsatzZeile).join('')}</ul>` : leer('Für heute ist nichts eingeplant.')) + (mo.length ? abschnitt(m === plus(h, 1) ? 'Morgen' : datKurz(m), `<ul class="liste">${mo.map(einsatzZeile).join('')}</ul>`) : '');
}
/** heute, oder an freien Tagen der nächste Tag, an dem jemand arbeitet */
export function betriebsTag(ab = heute()){ const ps = personen().filter(p => !p.mittel); let t = ab; for (let i = 0; i < 21; i++, t = plus(t, 1)) if (ps.some(p => kapazitaet(p, t) > 0 || einsaetze(p.id, t).length)) return t; return ab; }
function imBetrieb(){
  const h = betriebsTag(), jetzt = h === heute(), ta = WTAG[vonIso(h).getDay()], ps = personen().filter(p => !p.mittel), mt = alle('auftraege').filter(a => a.typ !== 'service' && a.montage && a.phase !== 'fertig' && a.montage <= h && (a.montageBis || a.montage) >= h), sv = alle('auftraege').filter(a => a.typ === 'service' && (a.service || {}).termin === h && a.phase !== 'fertig'), uhr = pid => { const l = (S.zeiten['uhr-' + pid] || {}).lauf; return l && jetzt && recht('zeit') > 1 ? S.auftraege[l.auftrag] || {titel: l.text || 'Interne Arbeit'} : null; };
  const wer = ps.map(p => { const l = einsaetze(p.id, h), ab = abwesenheit(p, h), u = uhr(p.id); return `<li><span class="t"><b>${esc(p.name)}</b><small>${ab && ab.teil !== 'halb' ? esc(ab.art) : l.length ? l.map(b => { const a = S.auftraege[b.auftrag]; return a ? link(a.nr + ' ' + a.titel, auftragZiel(a)) : esc(b.text); }).join(', ') : kapazitaet(p, h) ? 'Nicht eingeplant' : jetzt ? 'Arbeitet heute nicht' : 'Arbeitet nicht'}</small></span>${u ? stand('arbeitet', 'gut') : ''}</li>`; }).join('');
  return (mt.length || sv.length ? abschnitt(jetzt ? 'Heute vor Ort' : ta + ' vor Ort', `<ul class="liste">${mt.map(a => `<li><a class="t" href="${auftragZiel(a)}">${esc(a.titel)}<small>Montage, ${esc(kname(S.kontakte[a.kunde]))}</small></a>${ortVon(a) ? `<a class="k nur-z" href="${kartenLink(ortVon(a))}" target="_blank" rel="noopener" aria-label="Karte: ${esc(ortVon(a))}">${zeichen('karte')}</a>` : ''}</li>`).join('')}${sv.map(a => `<li><a class="t" href="${auftragZiel(a)}">${esc(a.titel)}<small>Service, ${esc(kname(S.kontakte[a.kunde]))}, ${esc(pname(a.service.monteur))}</small></a><span class="zahl">${esc(a.service.um || '')}</span></li>`).join('')}</ul>`) : '') + abschnitt(jetzt ? 'Wer macht was' : 'Wer macht was am ' + ta, wer ? `<ul class="liste">${wer}</ul>` : leer('Noch niemand ist einplanbar.'), verweis('Planung', '#/planung'));
}
function mitteilung(){ const m = E('mitteilung'); return !m.text || m.bis && m.bis < heute() ? '' : `<div class="hin"><span class="t">${esc(m.text).replace(/\n/g, '<br>')}</span>${recht('planung') > 1 ? knopf('Ändern', 'mitteilung') : ''}</div>`; }
// ---------- Erste Schritte im eigenen Betrieb ----------
function ersteSchritte(){
  if (zustand.modus !== 'firma' || recht('einstellungen') < 2 || ls.get('schritte') === 'weg') return ''; if (altBekannt() == null) altSuchen().then(x => x && zeichne({still: true})); const f = E('firma'), k = E('konto'), l = [altBekannt() && ['Daten aus dem bisherigen System übernehmen', alle('auftraege').some(a => /^alt-/.test(a.id)), '#/einstellungen/daten'], ['Adresse und Logo', !!(f.strasse && f.plz && f.ort), '#/einstellungen/firma'], ['Bankverbindung für Rechnungen', !!(k.iban || k.qriban), '#/einstellungen/konto'], ['Team erfassen', alle('team').length > 1, '#/einstellungen/team'], ['Stundenansätze prüfen', !!S.einstellungen.arbeit, '#/einstellungen/arbeit'], ['Ziele und Fixkosten', !!E('ziele').umsatz, '#/einstellungen/ziele'], ['Ersten Auftrag anlegen', alle('auftraege').length > 0, '#/auftraege']].filter(Boolean), n = l.filter(x => x[1]).length; if (n === l.length) return '';
  return abschnitt(`Einrichten, ${n} von ${l.length} erledigt`, `<ul class="liste">${l.map(([t, ok, z]) => `<li><span class="hak${ok ? ' an' : ''}">${ok ? zeichen('haken') : ''}</span><a class="t" href="${z}">${t}</a></li>`).join('')}</ul>`, knopf('Ausblenden', 'schritte-weg', {art: 'leise'}));
}
aktionen({'schritte-weg'(){ ls.set('schritte', 'weg'); zeichne(); }});
seite('heute', {zahl: () => zuTun().filter(x => x.prio === 1).length, zeige(){
  const d = vonIso(heute()), p = ICH(), titel = `${WTAG[d.getDay()]}, ${d.getDate()}. ${MON[d.getMonth()]}`, arbeitet = p.planbar && recht('zeit') > 0, leitend = recht('planung') > 1 || recht('zeit') > 1;
  if (!leitend) return kopf(titel) + mitteilung() + (arbeitet ? uhrHtml(p.id) : '') + `<div class="zwei"><div>${meinTag()}</div><div>${abschnitt('Zu tun', zuTunHtml(), verweis('Alle Aufgaben', '#/aufgaben'))}</div></div>`;
  return kopf(titel) + mitteilung() + `<div class="zwei"><div>${ersteSchritte()}${abschnitt('Zu tun', zuTunHtml(), verweis('Alle Aufgaben', '#/aufgaben'))}</div><div>${arbeitet ? uhrHtml(p.id) : ''}${einsaetze(p.id, heute()).length ? abschnitt('Mein Tag', `<ul class="liste">${einsaetze(p.id, heute()).map(einsatzZeile).join('')}</ul>`) : ''}${imBetrieb()}</div></div>`; }});
