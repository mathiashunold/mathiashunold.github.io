/* Einstieg: Anmeldung, Rahmen mit Navigation, Seitenwechsel, Suche über alles, «Neu», Scannen. */
import {$, $$, esc, heute, vonIso, MON, uhr, ls, aufFarbe, farbsatz, trifft, neueId, jetzt, geld, atem, pwHash, pwSetzen} from './kern.js';
import {SERVER, Server} from './server.js';
import {S, E, alle, hole, zustand, beiAenderung, starte, abgleich, speichere, eSetzen, Fern, beispielNeu, fertigGespeichert, geraetLeeren, andereNeuLaden, nochOffen} from './daten.js';
import {zeichen, knopf, verweis, leer, fenster, felder, feld, meldung, frage, aktionen, AKTION, SEITEN, SUCHE, NEU, CODES, LIVE, setzeZeichner, zeichne, ort, gehe, recht, ICH, kname, fensterZu, menue, SUCH} from './ui.js';
import {scanne, handscanner} from './scannen.js';
import './heute.js'; import './aufgaben.js'; import './kontakte.js'; import './auftraege.js'; import './belege.js'; import './einkauf.js'; import './lager.js'; import './planung.js'; import './zeit.js';
import './abnahme.js'; import './service.js'; import './spesen.js'; import './zahlen.js'; import './einstellungen.js'; import {nachStart} from './modell.js'; import './bildschirm.js'; import {nachStart as kundenStart} from './kundenseite.js'; import './hilfe.js';

// ---------- Erscheinungsbild ----------
export function farben(){
  const a = /^#[0-9a-f]{6}$/i.test(E('firma').akzent) ? E('firma').akzent : '#0F5A66', dunkel = (ls.get('thema') || (matchMedia('(prefers-color-scheme:dark)').matches ? 'dunkel' : 'hell')) === 'dunkel', r = document.documentElement;
  r.dataset.thema = dunkel ? 'dunkel' : 'hell'; for (const [k, w] of Object.entries(farbsatz(a, dunkel))) r.style.setProperty(k, w);
  $('meta[name=theme-color]')?.setAttribute('content', a); werkzeugAngaben();
}
// Aufmass und 3D-Ansicht sind eigene Fenster: sie lesen Name, Rechte und Farben aus diesem Eintrag
function werkzeugAngaben(){
  const f = E('firma'), a = /^#[0-9a-f]{6}$/i.test(f.akzent) ? f.akzent : '#0F5A66', p = ICH(), mit = d => { const s = farbsatz(a, d); s['--auf-f-text'] = aufFarbe(s['--f-text']); return s; };
  let alt = {}; try { alt = JSON.parse(ls.get('werkzeug') || '{}'); } catch(e) {}
  const neu = {name: p.name, kuerzel: p.kuerzel || '', aendern: recht('auftraege') > 1, bilder: SERVER && recht('auftraege') > 1 && E('module').bilder !== false, firma: {name: f.name, adresse: [[f.strasse, f.hausnr].filter(Boolean).join(' '), [f.plz, f.ort].filter(Boolean).join(' ')].filter(Boolean).join(', '), akzent: a, logo: f.logo || ''}, hell: mit(false), dunkel: mit(true), auftrag: alt.auftrag || null};
  const t = JSON.stringify(neu); if (t !== ls.get('werkzeug')) ls.set('werkzeug', t);
}
// Aufmass-Daten eines Betriebs auf diesem Gerät entfernen (Beispielbetrieb zurücksetzen, Gerät abmelden)
function werkzeugeLeeren(vor){
  for (const k of Object.keys(localStorage)) if (k.startsWith(vor + ':')) localStorage.removeItem(k);
  for (const n of ['planaufmass', 'tueraufmass', 'raumaufmass']) indexedDB.deleteDatabase(vor + '-' + n);
  if (window.caches) caches.keys().then(l => l.filter(n => n.startsWith(vor + '-')).forEach(n => caches.delete(n))).catch(() => {});
}

// ---------- Anmeldung ----------
const appName = () => E('app').name;
const rahmenLogin = (rechts, links = '') => { document.body.className = 'draussen'; $('#app').innerHTML = `<div id="anmeldung"><div class="li"><div><h1>${esc(E('firma').name || appName())}</h1><p>${links || 'Aufträge, Offerten, Rechnungen, Lager, Planung und Zeit an einem Ort.'}</p></div>${E('firma').name ? `<p class="fu">${esc(appName())}</p>` : ''}</div><div class="re"><main>${rechts}</main></div></div>`; farben(); };
function willkommen(){
  const alt = ls.roh('upload-schluessel') && ls.roh('planung-repo');
  rahmenLogin(`<h2>Wie möchtest du beginnen?</h2><div class="personen"><button type="button" data-tu="start-beispiel"><span><b>Beispielbetrieb öffnen</b><small>Eine erfundene Schreinerei mit fertigen Daten zum Ausprobieren. Ohne Anmeldung, alles bleibt auf diesem Gerät.</small></span>${zeichen('weiter')}</button><button type="button" data-tu="start-firma"><span><b>Eigenen Betrieb verbinden</b><small>${alt ? 'Dieses Gerät ist schon freigeschaltet. Der Zugang kann übernommen werden.' : 'Mit dem Zugang, den du von der Betreuung erhalten hast.'}</small></span>${zeichen('weiter')}</button></div>`);
}
function personenWahl(){
  const l = alle('team').filter(p => p.aktiv !== false && !p.mittel && p.rolle).sort((a, b) => (a.reihe ?? 50) - (b.reihe ?? 50) || a.name.localeCompare(b.name)), g = id => (E('rollen').find(r => r.id === id) || {}).name || '';
  if (!l.length) return einrichten();
  rahmenLogin(`<h2>Wer bist du?</h2><div class="personen">${l.map(p => `<button type="button" data-tu="ich-bin" data-id="${p.id}"><span><b>${esc(p.name)}</b><small>${esc(g(p.rolle))}${!p.pw && zustand.modus === 'firma' ? ', noch ohne Passwort' : ''}</small></span>${zeichen('weiter')}</button>`).join('')}</div><p>${knopf(zustand.modus === 'beispiel' ? 'Beispielbetrieb verlassen' : 'Gerät abmelden', 'geraet-trennen', {art: 'leise'})}</p>`, zustand.modus === 'beispiel' ? 'Beispielbetrieb. Jede Person sieht nur, was sie für ihre Arbeit braucht. Probiere mehrere aus.' : '');
}
function einrichten(){
  rahmenLogin(`<h2>Betrieb einrichten</h2><p class="leise-t">Zwei Angaben genügen für den Anfang. Alles Weitere steht später unter Einstellungen.</p><form id="ersteinrichtung">${felder({n: 'firma', l: 'Name des Betriebs', pflicht: true, k: 'ganz', w: E('firma').name}, {n: 'name', l: 'Dein Name', pflicht: true, k: 'ganz'}, {n: 'pw', l: 'Dein Passwort', t: 'pw', pflicht: true, k: 'ganz', hilfe: 'Mindestens 12 Zeichen'})}<p style="margin-top:18px"><button class="k haupt gross">Betrieb anlegen</button></p></form>`);
  $('#ersteinrichtung').onsubmit = async ev => { ev.preventDefault(); const f = ev.target, d = Object.fromEntries(new FormData(f)); if (!d.firma.trim() || !d.name.trim() || d.pw.length < 12) { meldung('Bitte alle Felder ausfüllen, das Passwort mit mindestens 12 Zeichen.', 'warn'); return; }
    eSetzen('firma', {name: d.firma.trim()}); const p = speichere('team', {name: d.name.trim(), kuerzel: d.name.trim().split(/\s+/).map(x => x[0]).join('').toUpperCase(), rolle: 'leitung', aktiv: true, planbar: true, pw: await pwSetzen(d.pw)}); await fertigGespeichert(); abgleich(); anmelden(p.id); };
}
/** Im eigenen Betrieb meldet sich niemand ohne Passwort an. Hat noch gar niemand mit Zugriff auf die Einstellungen eines, darf es diese Person jetzt setzen. */
async function ohnePasswort(p){
  const leitet = x => x.aktiv !== false && ((E('rollen').find(r => r.id === x.rolle) || {}).rechte || {}).einstellungen > 1, l = alle('team').filter(leitet), mit = l.filter(x => x.pw);
  if (!leitet(p) || mit.length) return void await fenster({titel: p.name, k: 'klein', ja: null, nein: 'Schliessen', inhalt: `<p class="text">Für ${esc(p.name)} ist noch kein Passwort gesetzt.</p><p class="text">${mit.length ? `${esc(mit.map(x => x.name).slice(0, 3).join(' oder '))} kann es unter «Einstellungen, Personen und Fahrzeuge» vergeben.` : 'Das macht eine Person mit Zugriff auf die Einstellungen.'}</p>`});
  if (await fenster({titel: 'Passwort setzen', k: 'klein', ja: 'Speichern und anmelden', inhalt: felder({n: 'pw', l: 'Neues Passwort', t: 'pw', pflicht: true, k: 'ganz', hilfe: 'Mindestens 12 Zeichen'}), fertig: async x => { if (x.pw.length < 12) { meldung('Das Passwort braucht mindestens 12 Zeichen.', 'warn'); return false; } speichere('team', Object.assign({}, p, {pw: await pwSetzen(x.pw)}), 'Passwort gesetzt: ' + p.name); }})) anmelden(p.id);
}
// ---------- Anmeldung am eigenen Server ----------
/* Wer angemeldet ist, weiss der Server (Cookie). Das Gerät behält die Daten dieser Person, damit sie ohne Netz weiterarbeiten kann.
   Beim Abmelden und wenn sich jemand anderes anmeldet, werden sie entfernt: Jede Person bekommt nur, was sie sehen darf. */
const bekannte = () => { try { return JSON.parse(ls.get('bekannte') || '[]'); } catch(e) { return []; } };
async function serverStart(){
  const ich = ls.get('ich'); if (ich) { try { await starte('firma'); } catch(e) { console.error(e); return; } farben(); if (hole('team', ich)) return anmelden(ich); }
  let l = null, fehler = ''; try { l = await Server.lage(); } catch(e) { fehler = e.message; } const f = l && l.firma; if (l && l.angemeldet && !l.angemeldet.start) return hinein(l.angemeldet); if (l && l.angemeldet) return neuesPasswort(l.angemeldet); serverLogin({firma: f, fehler});
}
function serverLogin({firma, wer = '', fehler = ''} = {}){
  zustand.ich = null; const fi = firma || {}, a = /^#[0-9a-f]{6}$/i.test(fi.akzent || E('firma').akzent) ? fi.akzent || E('firma').akzent : '#0F5A66', name = fi.name || E('firma').name || '', b = bekannte(); if (!wer && b.length === 1) wer = b[0];
  document.body.className = 'draussen'; $('#app').innerHTML = `<div id="anmeldung"><div class="li"><div><h1>${esc(name || appName())}</h1><p>Aufträge, Offerten, Rechnungen, Lager, Planung und Zeit an einem Ort.</p></div>${name ? `<p class="fu">${esc(fi.app || appName())}</p>` : ''}</div><div class="re"><main><h2>Anmelden</h2>${fehler ? `<p class="hin">${esc(fehler)}</p>` : ''}<form id="login">${felder({n: 'wer', l: 'Name, Kürzel oder E-Mail', w: wer, pflicht: true, k: 'ganz'}, {n: 'pw', l: 'Passwort', t: 'pw', pflicht: true, k: 'ganz'})}<p style="margin-top:18px"><button class="k haupt gross">Anmelden</button></p></form>${b.length > 1 ? `<p class="leise-t">Auf diesem Gerät schon angemeldet:</p><p class="reihe">${b.map(n => knopf(n, 'login-wer', {d: {n}})).join('')}</p>` : ''}<p class="leise-t">Passwort vergessen? Wer im Betrieb die Einstellungen verwaltet, kann ein neues setzen.</p></main></div></div>`;
  const d = document.documentElement; farben(); for (const [k, w] of Object.entries(farbsatz(a, d.dataset.thema === 'dunkel'))) d.style.setProperty(k, w); const f = $('#login'), w = f.elements.wer, p = f.elements.pw; w.autocomplete = 'username'; w.autocapitalize = 'none'; p.autocomplete = 'current-password'; (w.value ? p : w).focus();
  f.onsubmit = async ev => { ev.preventDefault(); const k = $('button.haupt', f); if (k.disabled) return; if (!w.value.trim() || !p.value) { meldung('Bitte Name und Passwort eingeben.', 'warn'); return; }
    k.disabled = true; k.dataset.laeuft = ''; try { const r = await Server.anmelden(w.value, p.value); if (r.start) return neuesPasswort(r, p.value); await hinein(r); } catch(e) { meldung(e.message, 'warn'); p.select(); } finally { k.disabled = false; delete k.dataset.laeuft; } };
}
function neuesPasswort(r, alt = ''){
  rahmenLogin(`<h2>Eigenes Passwort wählen</h2><p class="leise-t">Guten Tag ${esc(r.name)}. Das Startpasswort gilt nur für die erste Anmeldung.</p><form id="pwneu">${felder(...(alt ? [] : [{n: 'alt', l: 'Startpasswort', t: 'pw', pflicht: true, k: 'ganz'}]), {n: 'neu', l: 'Neues Passwort', t: 'pw', pflicht: true, k: 'ganz', hilfe: 'Mindestens 12 Zeichen'}, {n: 'nochmals', l: 'Nochmals', t: 'pw', pflicht: true, k: 'ganz'})}<p style="margin-top:18px"><button class="k haupt gross">Speichern und anmelden</button></p></form>`);
  $('#pwneu').onsubmit = async ev => { ev.preventDefault(); const d = Object.fromEntries(new FormData(ev.target)); if (d.neu.length < 12) return void meldung('Das Passwort braucht mindestens 12 Zeichen.', 'warn'); if (d.neu !== d.nochmals) return void meldung('Die beiden Eingaben sind nicht gleich.', 'warn'); try { await Server.passwort({person: r.id, alt: alt || d.alt, neu: d.neu}); await hinein(r); } catch(e) { meldung(e.message, 'warn'); } };
}
async function hinein(r){
  const vor = ls.get('besitzer'); if (vor && vor !== r.id) {
    if (zustand.modus !== 'firma') await starte('firma'); const n = nochOffen(); if (n && !await frage('Noch nicht übertragene Änderungen', `Auf diesem Gerät liegen ${n} Änderungen von ${ls.get('besitzername') || 'einer anderen Person'}, die noch nicht auf dem Server sind. Nur diese Person kann sie übertragen, dazu muss sie sich hier nochmals anmelden. Meldest du dich jetzt an, gehen sie verloren.`, 'Trotzdem anmelden', true)) { await Server.abmelden().catch(() => {}); return serverLogin({}); }
    await geraetLeeren(); }
  ls.set('besitzer', r.id); ls.set('besitzername', r.name); ls.set('bekannte', JSON.stringify([r.name, ...bekannte().filter(x => x !== r.name)].slice(0, 6))); ls.set('ich', r.id); rahmenLogin('<h2>Deine Daten werden geladen …</h2>');
  if (zustand.modus === 'firma') await abgleich(); else await starte('firma'); andereNeuLaden(); if (!hole('team', r.id)) return serverLogin({fehler: zustand.fehler || 'Die Daten liessen sich nicht laden. Bitte nochmals versuchen.'}); farben(); if (!recht('auftraege') && !recht('service')) werkzeugeLeeren('b1f'); anmelden(r.id);
}
async function serverAbmelden(){
  await fertigGespeichert(); if (nochOffen()) await abgleich(); const n = nochOffen(); if (n && !await frage('Noch nicht alles übertragen', `${n} Änderungen sind noch nicht auf dem Server. Wenn du dich jetzt abmeldest, gehen sie verloren.`, 'Trotzdem abmelden', true)) return;
  try { await Server.abmelden(); } catch(e) { if (e.netz) return void meldung('Abmelden braucht eine Verbindung zum Server.', 'warn'); } zustand.ich = null; await geraetLeeren(); for (const k of ['ich', 'besitzer', 'besitzername', 'modus']) ls.set(k, null); andereNeuLaden(); location.hash = ''; location.reload();
}
aktionen({'login-wer'(el, d){ const f = $('#login'); f.elements.wer.value = d.n; f.elements.pw.focus(); }});
function anmelden(id){ zustand.ich = id; ls.set('ich', id); document.body.className = ''; werkzeugAngaben(); rahmen(); if (!location.hash || location.hash === '#') history.replaceState(null, '', '#/heute'); zeichne(); nachStart(); kundenStart(); }
aktionen({
  async 'start-beispiel'(el){ const k = $('small', el); if (k) k.textContent = 'Wird vorbereitet …'; await atem(); await starte('beispiel'); farben(); personenWahl(); },
  async 'start-firma'(){
    const r = ls.roh('planung-repo') || '', k = ls.roh('upload-schluessel') || '';
    await fenster({titel: 'Eigenen Betrieb verbinden', ja: 'Verbinden', inhalt: `<p class="leise-t">Die Daten liegen in einem privaten Speicher, den nur dein Betrieb öffnen kann.</p>${felder({n: 'repo', l: 'Speicher', pflicht: true, k: 'ganz', w: ls.get('repo') || r, platz: 'konto/speicher'}, {n: 'schluessel', l: 'Zugangsschlüssel', t: 'pw', pflicht: true, k: 'ganz', w: ls.get('schluessel') || k, hilfe: k ? 'Vom bisherigen System auf diesem Gerät übernommen.' : 'Bleibt nur auf diesem Gerät.'})}`, fertig: async d => {
      ls.set('repo', d.repo.replace(/^https:\/\/github\.com\//, '').replace(/\/$/, '')); ls.set('schluessel', d.schluessel); const x = await Fern.ruf('GET', ''); if (!x) { throw new Error('Diesen Speicher gibt es nicht oder der Schlüssel darf ihn nicht lesen.'); } if (!x.private) throw new Error('Dieser Speicher ist öffentlich. Bitte einen privaten verwenden.');
      await starte('firma'); if (zustand.stand === 'fehler') throw new Error(zustand.fehler); }}) && (farben(), personenWahl()); },
  async 'ich-bin'(el, d){ const p = hole('team', d.id); if (!p) return; if (!p.pw) return zustand.modus === 'firma' ? ohnePasswort(p) : anmelden(p.id);
    if (await fenster({titel: p.name, k: 'klein', ja: 'Anmelden', inhalt: felder({n: 'pw', l: 'Passwort', t: 'pw', pflicht: true, k: 'ganz'}), fertig: async x => { if (await pwHash(x.pw, p.pw.salt) !== p.pw.hash) { meldung('Das Passwort stimmt nicht.', 'warn'); return false; } }})) anmelden(p.id); },
  async 'passwort'(){ const p = ICH(), d = await fenster({titel: 'Passwort ändern', k: 'klein', ja: 'Ändern', inhalt: felder({n: 'alt', l: 'Bisheriges Passwort', t: 'pw', pflicht: true, k: 'ganz'}, {n: 'neu', l: 'Neues Passwort', t: 'pw', pflicht: true, k: 'ganz', hilfe: 'Mindestens 12 Zeichen'}), fertig: async x => { if (SERVER) { if (x.neu.length < 12) { meldung('Das neue Passwort braucht mindestens 12 Zeichen.', 'warn'); return false; } await Server.passwort({person: p.id, alt: x.alt, neu: x.neu}); return true; } if (p.pw && await pwHash(x.alt, p.pw.salt) !== p.pw.hash) { meldung('Das bisherige Passwort stimmt nicht.', 'warn'); return false; } if (x.neu.length < 12) { meldung('Das neue Passwort braucht mindestens 12 Zeichen.', 'warn'); return false; } speichere('team', Object.assign({}, S.team[p.id], {pw: await pwSetzen(x.neu)}), 'Passwort geändert: ' + p.name); }}); if (d) meldung('Das neue Passwort gilt ab sofort auf allen Geräten.'); },
  abmelden(){ if (SERVER) return serverAbmelden(); zustand.ich = null; ls.set('ich', null); location.hash = ''; personenWahl(); },
  async 'geraet-trennen'(){ if (SERVER) { if (await frage('Gerät abmelden?', 'Die Daten des Betriebs werden von diesem Gerät entfernt, auch Aufmasse, die noch nicht übertragen sind. Auf dem Server bleibt alles erhalten.', 'Abmelden', true)) { werkzeugeLeeren('b1f'); ls.set('bekannte', null); await serverAbmelden(); } return; } if (zustand.modus === 'firma' && !await frage('Gerät abmelden?', 'Der Zugangsschlüssel wird von diesem Gerät entfernt. Noch nicht übertragene Änderungen gehen verloren.', 'Abmelden', true)) return; if (zustand.modus === 'firma') { ls.set('schluessel', null); indexedDB.deleteDatabase('b1-firma'); werkzeugeLeeren('b1f'); } for (const k of ['modus', 'ich']) ls.set(k, null); location.hash = ''; location.reload(); },
  async 'beispiel-neu'(){ if (await frage('Beispielbetrieb zurücksetzen?', 'Alle Änderungen im Beispielbetrieb gehen verloren. Die Daten werden frisch auf das heutige Datum angelegt.', 'Zurücksetzen')) { const ich = zustand.ich; meldung('Der Beispielbetrieb wird neu angelegt …'); await atem(); werkzeugeLeeren('b1e'); await beispielNeu(); if (hole('team', ich)) { gehe('#/heute'); meldung('Der Beispielbetrieb ist wieder wie am Anfang.'); } else personenWahl(); } },
  thema(){ ls.set('thema', document.documentElement.dataset.thema === 'dunkel' ? 'hell' : 'dunkel'); farben(); },
});

// ---------- Rahmen ----------
const NAV = [['heute', 'Heute', 'heute'], ['auftraege', 'Aufträge', 'auftraege', 'auftraege'], ['service', 'Service', 'service', 'service'], ['planung', 'Planung', 'planung', 'planung'], ['zeit', 'Zeit', 'zeit', 'zeit'], null,
  ['verkauf', 'Offerten und Rechnungen', 'verkauf', 'verkauf'], ['einkauf', 'Einkauf', 'einkauf', 'einkauf'], ['lager', 'Lager', 'lager', 'lager'], ['spesen', 'Spesen', 'spesen', 'spesen'], ['kontakte', 'Kontakte', 'kontakte', 'kontakte'], null, ['zahlen', 'Zahlen', 'zahlen', 'zahlen'], ['einstellungen', 'Einstellungen', 'einstellungen', 'einstellungen']];
const LEISTE = {leitung: ['heute', 'auftraege', 'verkauf', 'zahlen'], projekt: ['heute', 'auftraege', 'planung', 'service'], buero: ['heute', 'verkauf', 'einkauf', 'spesen'], werkstatt: ['heute', 'zeit', 'service', 'lager']};
const NAVKURZ = {verkauf: 'Belege'};
const sichtbar = () => NAV.filter(n => !n || !n[3] || recht(n[3]) > 0);
const aktiverPunkt = () => { const t = ort().teile[0] || 'heute', s = SEITEN[t]; return (s && s.nav) || t; };
function navHtml(){
  const a = aktiverPunkt(), zahl = k => { const s = SEITEN[k], n = s && s.zahl ? s.zahl() : 0; return n ? `<b>${n}</b>` : ''; }; let vor = null; const l = sichtbar().filter((n, i, x) => { const ok = n || (vor && i < x.length - 1); vor = n; return ok; });
  $('#nav').innerHTML = `<div>${l.map(n => n ? `<a href="#/${n[0]}"${n[0] === a ? ' aria-current="page"' : ''}>${zeichen(n[2])}${NAVKURZ[n[0]] ? `<span class="lang">${esc(n[1])}</span><span class="kurz">${esc(NAVKURZ[n[0]])}</span>` : `<span>${esc(n[1])}</span>`}${zahl(n[0])}</a>` : '<hr>').join('')}<hr><a href="#/hilfe"${a === 'hilfe' ? ' aria-current="page"' : ''}>${zeichen('hilfe')}<span>Hilfe</span></a><p class="speicher">${speicherText()}</p></div>`;
  const s = sichtbar().filter(Boolean).map(n => n[0]), u = [...(LEISTE[ICH().rolle] || []).filter(k => s.includes(k)), ...s].filter((k, i, x) => x.indexOf(k) === i).slice(0, 4);
  $('#unten').innerHTML = u.map(k => { const n = NAV.find(n => n && n[0] === k); return `<a href="#/${k}"${k === a ? ' aria-current="page"' : ''}>${zeichen(n[2])}${esc(NAVKURZ[k] || n[1])}</a>`; }).join('') + `<button type="button" data-tu="nav-auf"${u.includes(a) ? '' : ' aria-current="page"'}>${zeichen('menue')}Mehr</button>`;
}
const speicherText = () => zustand.modus !== 'firma' ? '' : {laeuft: 'Wird gespeichert …', gut: zustand.letzte ? 'Gespeichert um ' + uhr(zustand.letzte) : 'Gespeichert', offline: 'Ohne Netz. Wird später übertragen.', fehler: 'Speichern fehlgeschlagen', lokal: ''}[zustand.stand] || '';
let neueFassung = false;
function hinweis(){
  const h = $('#hinweis'); if (!h) return; let t = '';
  if (zustand.modus === 'beispiel') t = `<span>Beispielbetrieb<span class="lang">. Alle Daten sind erfunden und bleiben auf diesem Gerät.</span></span><button type="button" data-tu="abmelden">Person wechseln</button><button type="button" data-tu="beispiel-neu">Zurücksetzen</button>`;
  else if (zustand.stand === 'fehler') t = `<span>${zeichen('achtung')} ${esc(zustand.fehler)} Deine Eingaben sind auf dem Gerät gesichert.</span><button type="button" data-tu="abgleichen">Nochmals versuchen</button>`;
  else if (zustand.stand === 'offline') t = '<span>Ohne Netz. Du kannst normal weiterarbeiten, die Daten werden später übertragen.</span>';
  if (neueFassung) t = `<span>Eine neue Fassung ist bereit.</span><button type="button" data-tu="neu-laden">Jetzt laden</button>` + (zustand.stand === 'fehler' ? t : '');
  h.hidden = !t; h.innerHTML = t; h.className = zustand.modus === 'beispiel' ? 'ruhig' : '';
}
function rahmen(){
  const p = ICH();
  $('#app').innerHTML = `<a class="sprung" href="#seite">Zum Inhalt</a><header id="oben"><a class="firma" href="#/heute">${esc(E('firma').name || appName())}</a><button type="button" class="suchknopf" data-tu="suche">${zeichen('suche')}<span>Suchen</span><kbd>Ctrl K</kbd></button><span class="luft"></span>${menue(NEU.filter(n => !n.wenn || n.wenn()).map(n => [n.text, n.tu, n.d]), {z: 'plus', text: 'Neu', art: 'neu'}).replace('class="menue"', 'class="menue neu"')}${knopf('', 'scannen', {z: 'scan', hilfe: 'Scannen'})}<details class="menue"><summary class="k nur-z" aria-label="Angemeldet als ${esc(p.name)}"><b>${esc(p.kuerzel || (p.name || '?')[0])}</b></summary><div><p class="wer">${esc(p.name)}</p><button type="button" data-tu="abmelden">${SERVER ? 'Abmelden' : 'Person wechseln'}</button><button type="button" data-tu="thema">Hell oder dunkel</button>${zustand.modus === 'firma' ? '<button type="button" data-tu="passwort">Passwort ändern</button>' : ''}<button type="button" data-tu="gehe" data-hin="#/hilfe">Hilfe</button><button type="button" data-tu="melden">Problem melden</button>${recht('einstellungen') ? '' : '<button type="button" data-tu="gehe" data-hin="#/geraet">Dieses Gerät</button>'}</div></details></header><div id="hinweis" hidden></div><div id="rahmen"><nav id="nav" aria-label="Hauptmenü"></nav><main id="seite" tabindex="-1"></main></div><nav id="unten" aria-label="Schnellzugriff"></nav>`;
  farben(); hinweis();
}

// ---------- Seite zeichnen ----------
const schluessel = a => a.dataset.b ? `[data-b="${CSS.escape(a.dataset.b)}"]` : a.dataset.k ? `[data-k="${CSS.escape(a.dataset.k)}"]` : a.name ? `[name="${CSS.escape(a.name)}"]` : a.id === 'filter' ? '#filter' : null;
let letzte = '', offenZeichnen = false;
setzeZeichner((o = {}) => {
  if (!zustand.ich) return; const s = $('#seite'); if (!s) return; if (LIVE.zieht) { offenZeichnen = true; return; }
  if (!hole('team', zustand.ich)) { AKTION.abmelden(); return; }
  const {teile, frage: q} = ort(), n = teile[0] || 'heute', p = SEITEN[n], hier = location.hash.split('?')[0], gleich = letzte === hier; let akt = document.activeElement, fk = null;
  if (o.still && akt && s.contains(akt) && akt.matches('input,textarea,select')) { const k = schluessel(akt); if (!k) { offenZeichnen = true; akt.addEventListener('blur', () => { if (offenZeichnen) setTimeout(() => zeichne({still: true}), 250); }, {once: true}); return; } fk = {k, v: akt.value, a: akt.selectionStart, e: akt.selectionEnd, typ: akt.type}; }
  document.body.classList.toggle('voll', !!(p && p.voll)); offenZeichnen = false; const halt = gleich ? $$('[data-halt]', s).map(e => [e.dataset.halt, e.scrollLeft, e.scrollTop]) : [], auf = gleich ? $$('details[data-auf]', s).map(e => [e.dataset.auf, e.open]) : [], y = scrollY;
  let h, f = null; const darf = p && (!p.recht || recht(p.recht) > 0);
  if (!p) h = leer('Diese Seite gibt es nicht.', verweis('Zur Startseite', '#/heute')); else if (!darf) h = leer('Für diesen Bereich hast du keinen Zugriff.', verweis('Zur Startseite', '#/heute'));
  else try { h = p.zeige(teile, q); } catch(e) { console.error(e); f = e; h = leer('Diese Seite lässt sich gerade nicht anzeigen.', `<p class="leise-t">${esc(e.message)}</p>${knopf('Nochmals laden', 'neu-laden')}`); }
  for (const e of ['oninput', 'onkeydown', 'onclick', 'onpointerdown', 'onpointermove', 'onpointerup', 'onpointercancel', 'ondragover', 'ondrop', 'ondragstart', 'ondragleave', 'ondragend']) s[e] = null;
  s.style.minHeight = gleich ? s.offsetHeight + 'px' : ''; s.innerHTML = h; $('#nav').classList.remove('auf'); navHtml(); hinweis();
  if (p && darf && !f && p.nach) p.nach(s, teile, q);
  for (const e of $$('.reiter,.phasen', s)) { const a = $('[aria-current],[aria-pressed=true],.ist', e); if (a && e.scrollWidth > e.clientWidth + 2) e.scrollLeft = a.offsetLeft - e.offsetLeft - (e.clientWidth - a.offsetWidth) / 2; }   // am Handy: der gewählte Reiter ist immer zu sehen
  for (const [k, l, t] of halt) { const e = $(`[data-halt="${CSS.escape(k)}"]`, s); if (e) { e.scrollLeft = l; e.scrollTop = t; } } for (const [k, a] of auf) { const e = $(`details[data-auf="${CSS.escape(k)}"]`, s); if (e) e.open = a; }
  if (fk) { const e = $(fk.k, s); if (e) { if (!['checkbox', 'color'].includes(fk.typ) && e.tagName !== 'SELECT') e.value = fk.v; e.focus({preventScroll: true}); try { e.setSelectionRange(fk.a, fk.e); } catch(x) {} } }
  if (gleich) { scrollTo(0, y); requestAnimationFrame(() => { s.style.minHeight = ''; }); } else { scrollTo(0, 0); const t = $('h1', s); document.title = (t ? t.textContent.trim() + ' · ' : '') + appName(); if (letzte) s.focus({preventScroll: true}); } letzte = hier;
});
addEventListener('hashchange', () => { if (!zustand.ich) return; fensterZu(); zeichne(); });
let zt = 0; beiAenderung(was => { if (was === 'anmelden') { if (!zustand.ich) return; const n = ICH().name; fensterZu(); return serverLogin({wer: n, fehler: zustand.fehler}); } if (was === 'abgelehnt') { meldung('Eine Änderung wurde nicht gespeichert, weil dir dafür das Recht fehlt.', 'warn'); was = 'fern'; } if (was === 'stand') { hinweis(); const p = $('.speicher'); if (p) p.textContent = speicherText(); return; } if (was === 'einstellungen' || was === 'alles' || was === 'fern') { farben(); const f = $('#oben .firma'); if (f) f.textContent = E('firma').name || appName(); } if (!zt) zt = setTimeout(() => { zt = 0; zeichne({still: true}); }, 15); });
aktionen({'nav-auf': () => $('#nav').classList.toggle('auf'), 'neu-laden': () => location.reload(), abgleichen: () => abgleich()});

// ---------- Suche ----------
async function suche(){
  let i = 0; const treffer = t => { const l = []; for (const q of SUCHE) if (!q.wenn || q.wenn()) { const g = q.suche(t).slice(0, t ? 6 : 3); if (g.length) l.push([q.titel, g]); } if (t) { const seiten = sichtbar().filter(n => n && trifft(n[1], t)).map(n => ({text: n[1], unter: 'Seite', ziel: '#/' + n[0]})), neu = NEU.filter(n => (!n.wenn || n.wenn()) && trifft('neu neue neuer erfassen ' + n.text, t)).map(n => ({text: n.lang || n.text + ' erfassen', unter: 'Neu', tu: n.tu})); if (seiten.length) l.push(['Seiten', seiten]); if (neu.length) l.push(['Erfassen', neu]); } return l; };
  await fenster({titel: 'Suchen', k: 'suchfenster', ohneFuss: true, inhalt: `<input type="search" id="sq" autofocus autocomplete="off" placeholder="Auftrag, Kunde, Rechnung, Artikel, Telefonnummer …" aria-label="Suchbegriff"><div id="sr" role="listbox"></div>`, nach: f => { const q = $('#sq', f), r = $('#sr', f);
    const mal = () => { const g = treffer(q.value.trim()); i = 0; r.innerHTML = g.length ? g.map(([t, l]) => `<h3>${esc(t)}</h3>${l.map(x => `<a role="option" href="${esc(x.ziel || '#')}"${x.tu ? ` data-neu="${x.tu}"` : ''}><b>${esc(x.text)}</b><small>${esc(x.unter || '')}</small></a>`).join('')}`).join('') : `<p class="leer">Nichts gefunden. Versuche es mit weniger Buchstaben.</p>`; marke(); };
    const marke = () => $$('a', r).forEach((a, k) => { a.classList.toggle('an', k === i); if (k === i) a.scrollIntoView({block: 'nearest'}); });
    q.oninput = mal; q.onkeydown = ev => { const n = $$('a', r).length; if (ev.key === 'ArrowDown' || ev.key === 'ArrowUp') { ev.preventDefault(); i = (i + (ev.key === 'ArrowDown' ? 1 : -1) + n) % n; marke(); } else if (ev.key === 'Enter') { ev.preventDefault(); $$('a', r)[i]?.click(); } };
    r.onclick = ev => { const a = ev.target.closest('a'); if (!a) return; if (a.dataset.neu) { ev.preventDefault(); f.close(); AKTION[a.dataset.neu](a, {}); } else { f.close(); if (a.getAttribute('href') === location.hash) ev.preventDefault(); } }; mal(); q.focus(); }});
}
aktionen({suche});
document.addEventListener('keydown', ev => { if (!zustand.ich) return; if ((ev.ctrlKey || ev.metaKey) && ev.key.toLowerCase() === 'k' || ev.key === '/' && !ev.target.matches('input,textarea,select')) { ev.preventDefault(); if (!$('dialog[open]')) suche(); } });

// ---------- Scannen ----------
/** Sucht heraus, was ein Code bedeutet. Jede Quelle: (text) → {titel, tu()} oder null */
export async function codeVerarbeiten(t){ for (const f of CODES) { const r = await f(t); if (r) { await r.tu(); return true; } } return false; }
aktionen({async scannen(){ let fund = null; await scanne({titel: 'Scannen', hinweis: 'Artikel, Auftrag, Werkstattetikett oder QR-Rechnung', beiCode: async t => { for (const f of CODES) { const r = await f(t); if (r) { fund = r; return undefined; } } return false; }}); if (fund) await fund.tu(); }});
handscanner.bei = async t => { if (!zustand.ich || $('dialog.scanner')) return; if (!await codeVerarbeiten(t)) meldung('Unbekannter Code: ' + t.slice(0, 40), 'warn'); };

// ---------- Los ----------
(async () => {
  if (SERVER) return serverStart(); const m = ls.get('modus'); farben();
  if (!m) { const alt = new URLSearchParams(location.search).get('beispiel'); if (alt == null) return willkommen(); await starte('beispiel'); return personenWahl(); }
  try { await starte(m); } catch(e) { console.error(e); $('#app').innerHTML = `<main class="leer" style="padding:40px"><h1>Der Speicher des Browsers ist gesperrt</h1><p>Bitte die Seite in einem normalen (nicht privaten) Fenster öffnen.</p></main>`; return; }
  const ich = ls.get('ich'); farben(); if (ich && hole('team', ich) && hole('team', ich).aktiv !== false) anmelden(ich); else personenWahl();
})();
// Programm auf dem Gerät halten (ohne Netz benutzbar) und melden, wenn eine neue Fassung bereit ist
if ('serviceWorker' in navigator && (location.protocol === 'https:' || ls.get('offline-test'))) {
  const w = navigator.serviceWorker, hatte = !!w.controller; let r = null; w.register('sw.js', {updateViaCache: 'none'}).then(x => { r = x; }).catch(() => {});
  w.addEventListener('controllerchange', () => { if (hatte) { if (document.body.classList.contains('voll')) return location.reload(); neueFassung = true; hinweis(); } }); document.addEventListener('visibilitychange', () => { if (!document.hidden && r) r.update().catch(() => {}); });
}
