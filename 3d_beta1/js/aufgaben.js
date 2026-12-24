/* Aufgaben: überall gleich, am Auftrag, am Mangel oder allein. «ab» = erst ab diesem Tag sichtbar (z. B. Garantie-Erinnerung). */
import {$, esc, heute, plus, relativ, dat, datKurz, jetzt, nach, trifft, mz, tageZw} from './kern.js';
import {S, alle, hole, speichere, loesche} from './daten.js';
import {zeichen, knopf, stand, leer, kopf, abschnitt, reiter, fenster, felder, seite, aktionen, meldung, recht, ICH, frage, NEU, SUCHE, ZUTUN, gehe, ort, zeichne} from './ui.js';
import {pOpt, pname, auftragLink} from './teile.js';

export const offen = (f = () => true) => alle('aufgaben').filter(a => !a.fertig && !(a.ab && a.ab > heute()) && f(a)).sort(nach(a => (a.faellig || '9999') + a.erstellt));
export const meine = () => offen(a => a.zust === ICH().id);
export const faelligText = a => !a.faellig ? '' : a.faellig < heute() ? stand('seit ' + dat(a.faellig), 'rot') : a.faellig === heute() ? stand('heute', 'warn') : `<span class="leise-t">${relativ(a.faellig)}</span>`;
const bezug = a => [a.auftrag && !a.ohneBezug ? auftragLink(a.auftrag) : '', pname(a.zust)].filter(Boolean).join(' · ');
export const zeile = (a, o = {}) => `<li class="aufgabe ${a.fertig ? 'fertig' : ''}"><button type="button" class="hak" data-tu="aufgabe-fertig" data-id="${a.id}" aria-pressed="${!!a.fertig}" aria-label="${a.fertig ? 'Wieder öffnen' : 'Erledigt'}: ${esc(a.titel)}">${a.fertig ? zeichen('haken') : ''}</button><button type="button" class="t" data-tu="aufgabe" data-id="${a.id}">${esc(a.titel)}<small>${o.ohneAuftrag ? esc(pname(a.zust)) : esc([a.auftrag && S.auftraege[a.auftrag] ? S.auftraege[a.auftrag].nr + ' ' + S.auftraege[a.auftrag].titel : '', o.ohnePerson ? '' : pname(a.zust)].filter(Boolean).join(' · '))}</small></button>${a.fertig ? `<small>${dat(a.fertig.zeit)}</small>` : faelligText(a)}</li>`;
export const liste = (l, o = {}) => l.length ? `<ul class="liste">${l.map(a => zeile(a, o)).join('')}</ul>` : leer(o.leer || 'Keine offenen Aufgaben.');
export async function aufgabeFenster(a = {}, o = {}){
  const neu = !a.id, r = await fenster({titel: neu ? 'Neue Aufgabe' : 'Aufgabe', ja: 'Speichern', links: neu ? '' : knopf('Löschen', 'aufgabe-weg', {art: 'leise', d: {id: a.id}}),
    inhalt: felder({n: 'titel', l: 'Was ist zu tun?', w: a.titel, pflicht: true, k: 'ganz'}, {n: 'zust', l: 'Wer', t: 'wahl', w: a.zust ?? (neu ? ICH().id : ''), opt: pOpt({leer: 'Noch niemand'})}, {n: 'faellig', l: 'Bis wann', t: 'datum', w: a.faellig ?? ''}, {n: 'auftrag', l: 'Auftrag', t: 'such', quelle: 'auftraege', w: a.auftrag, neu: false, k: 'ganz'}, {n: 'text', l: 'Notiz', t: 'lang', w: a.text, k: 'ganz'}),
    fertig: d => { const x = speichere('aufgaben', Object.assign({}, a, d), neu ? 'Aufgabe erfasst: ' + d.titel : undefined); if (a.mangel && S.maengel[a.mangel]) speichere('maengel', Object.assign({}, S.maengel[a.mangel], {zust: d.zust, frist: d.faellig})); return x; }});
  if (r && neu) meldung('Aufgabe gespeichert.'); return r;
}
aktionen({
  'neu-aufgabe': (el, d) => aufgabeFenster({auftrag: d.auftrag || (ort().teile[0] === 'auftrag' ? ort().teile[1] : '')}),
  aufgabe: (el, d) => aufgabeFenster(S.aufgaben[d.id]),
  async 'aufgabe-weg'(el, d){ el.closest('dialog').close(); const x = S.aufgaben[d.id]; loesche('aufgaben', d.id, 'Aufgabe gelöscht: ' + x.titel); meldung('Aufgabe gelöscht.', '', () => speichere('aufgaben', Object.assign({}, S.aufgaben[d.id], {weg: false}))); },
  'aufgabe-fertig'(el, d){ const a = S.aufgaben[d.id], f = a.fertig ? null : {zeit: jetzt(), von: ICH().id}; speichere('aufgaben', Object.assign({}, a, {fertig: f}), (f ? 'Erledigt: ' : 'Wieder offen: ') + a.titel);
    if (a.mangel && S.maengel[a.mangel]) speichere('maengel', Object.assign({}, S.maengel[a.mangel], f ? {stand: 'behoben', behoben: {zeit: f.zeit, von: f.von}} : {stand: 'offen', behoben: null}));
    if (f) meldung('Erledigt.', '', () => { speichere('aufgaben', Object.assign({}, S.aufgaben[d.id], {fertig: null})); if (a.mangel && S.maengel[a.mangel]) speichere('maengel', Object.assign({}, S.maengel[a.mangel], {stand: 'offen', behoben: null})); }); },
});
NEU.push({text: 'Aufgabe', tu: 'neu-aufgabe'});
SUCHE.push({titel: 'Aufgaben', suche: t => t ? offen(a => trifft([a.titel, a.text, pname(a.zust)].join(' '), t)).map(a => ({text: a.titel, unter: [pname(a.zust), a.faellig ? 'bis ' + dat(a.faellig) : ''].filter(Boolean).join(' · '), ziel: '#/aufgaben/alle?id=' + a.id})) : []});
seite('aufgaben', {nav: 'heute', zeige([, r = 'meine']){
  const l = r === 'fertig' ? alle('aufgaben').filter(a => a.fertig).sort((a, b) => b.fertig.zeit.localeCompare(a.fertig.zeit)).slice(0, 100) : r === 'alle' ? offen() : r === 'spaeter' ? alle('aufgaben').filter(a => !a.fertig && a.ab && a.ab > heute()).sort(nach(a => a.ab)) : meine(), h = heute(), so = plus(h, 7);
  const gr = r === 'fertig' ? [['Zuletzt erledigt', l]] : r === 'spaeter' ? [['Erscheint später', l]] : [['Überfällig', l.filter(a => a.faellig && a.faellig < h)], ['Heute', l.filter(a => a.faellig === h)], ['Nächste sieben Tage', l.filter(a => a.faellig > h && a.faellig <= so)], ['Später', l.filter(a => a.faellig > so)], ['Ohne Termin', l.filter(a => !a.faellig)]];
  const sp = alle('aufgaben').filter(a => !a.fertig && a.ab && a.ab > h).length;
  return kopf('Aufgaben', {rechts: knopf('Neue Aufgabe', 'neu-aufgabe', {art: 'haupt', z: 'plus'})}) + reiter([['meine', 'Meine', meine().length], ['alle', 'Alle', offen().length], sp && ['spaeter', 'Später', sp], ['fertig', 'Erledigt']], r, '#/aufgaben/{k}') + (gr.some(g => g[1].length) ? gr.filter(g => g[1].length).map(([t, x]) => abschnitt(t, liste(x))).join('') : leer(r === 'meine' ? 'Für dich ist nichts offen.' : 'Hier ist nichts offen.')); },
  nach(s, t, q){ if (q.id && S.aufgaben[q.id]) { history.replaceState(null, '', '#/aufgaben/alle'); aufgabeFenster(S.aufgaben[q.id]); } }});
ZUTUN.push(() => meine().filter(a => !a.faellig || a.faellig <= plus(heute(), 3)).map(a => ({prio: a.faellig && a.faellig <= heute() ? 1 : 3, aufgabe: a, faellig: a.faellig})));
