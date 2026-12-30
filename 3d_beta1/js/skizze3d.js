/* 3D aus einer Skizze: Foto lesen lassen, Aufteilung und Masse kontrollieren, 3D rechnen lassen. Form und Regeln des Schranks stehen in skizze.js, die Platten rechnet der Server (pipeline/skizze_bau.py). */
import {$, esc, mz, jetzt, neueId, kopie} from './kern.js';
import {S, speichere, zustand, dateiInhalt, dateiAblegen, E} from './daten.js';
import {SERVER, ruf} from './server.js';
import {zeichen, knopf, fenster, meldung, frage} from './ui.js';
import {waehlen} from './teile.js';
import {ZONE, RAHMEN, schrankNeu, zoneNeu, artSetzen, antworte, ausgleichen, ansicht, hinweise, geschaetzt, pruefeSchrank, korpus, mass} from './skizze.js';
import {abgeben, fortschritt} from './modell.js';
import {kiFrage, kiFrei} from './kunde3d.js';

export const skizzeFrei = () => SERVER && zustand.modus === 'firma' && !zustand.gesperrt.includes('skizze') && !zustand.gesperrt.includes('modell') && E('module').skizze !== false && E('module').modell !== false;
const entwuerfe = new Map();   // angefangene Skizzen je Auftrag oder Modell, bis das Programm geschlossen wird
const css = datei => { if (!$(`link[href="${datei}"]`)) document.head.insertAdjacentHTML('beforeend', `<link rel="stylesheet" href="${datei}">`); };
const BEISPIELE = ['Feld 2 soll 900 breit sein.', 'Die mittlere Türe schlägt rechts an.', 'Unten drei Schubladen statt zwei.'], HAUPT = ['breite', 'hoehe', 'tiefe'], NEBEN = ['sockel', 'deckenblende', 'blendeLinks', 'blendeRechts'];

/** Foto als JPEG für Claude: Ausschnitt [x0, y0, x1, y1] von 0 bis 1, so verkleinert, dass es der Server annimmt */
async function fuerClaude(f, a){
  let b; try { b = await createImageBitmap(f, {imageOrientation: 'from-image'}); } catch(e) { throw new Error('Dieses Bild lässt sich nicht öffnen. Bitte ein Foto als JPG oder PNG nehmen.'); }
  const [x0, y0, x1, y1] = a || [0, 0, 1, 1], w = (x1 - x0) * b.width, h = (y1 - y0) * b.height;
  for (const [max, q] of [[2000, .85], [2000, .7], [1600, .7], [1200, .65], [900, .6]]) { const k = Math.min(1, max / Math.max(w, h)), c = document.createElement('canvas'); c.width = Math.max(1, Math.round(w * k)); c.height = Math.max(1, Math.round(h * k)); const x = c.getContext('2d'); x.fillStyle = '#fff'; x.fillRect(0, 0, c.width, c.height); x.drawImage(b, x0 * b.width, y0 * b.height, w, h, 0, 0, c.width, c.height); const d = c.toDataURL('image/jpeg', q).split(',')[1]; if (d.length < 690000) return {daten: d, blob: await new Promise(ok => c.toBlob(ok, 'image/jpeg', q))}; }
  throw new Error('Das Foto ist zu gross. Bitte einen kleineren Ausschnitt wählen.');
}

/** Eine Vierteldrehung nach rechts */
async function gedreht(f){ const b = await createImageBitmap(f, {imageOrientation: 'from-image'}), c = document.createElement('canvas'); c.width = b.height; c.height = b.width; const x = c.getContext('2d'); x.translate(c.width, 0); x.rotate(Math.PI / 2); x.drawImage(b, 0, 0); return new Promise((ok, nein) => c.toBlob(r => r ? ok(r) : nein(new Error('Das Foto lässt sich nicht drehen.')), 'image/jpeg', .92)); }

/** a = Auftrag, alt = Modell, das schon aus einer Skizze entstanden ist */
export async function skizzeFenster(a, alt){
  css('k/drei.css'); css('skizze.css'); const merk = alt ? alt.id : a.id; let lebt = true, laeuft = 0, konto = null, url = '', f, zieht = null;
  const Z = entwuerfe.get(merk) || {foto: null, fotoId: alt && alt.skizze ? alt.skizze.foto || '' : '', ausschnitt: null, masse: {breite: '', hoehe: '', tiefe: ''}, text: '', wunsch: '', s: alt && alt.skizze ? pruefeSchrank(alt.skizze.schrank) : null, wahl: [0, 0], name: alt ? alt.name : a.titel}; entwuerfe.set(merk, Z); if (Z.s) ausgleichen(Z.s);
  const bild = b => { if (url) URL.revokeObjectURL(url); url = b ? URL.createObjectURL(b) : ''; };
  if (!Z.foto && Z.fotoId) dateiInhalt(Z.fotoId).then(b => { if (b && lebt) { Z.foto = b; Z.schonDa = true; bild(b); male(); } }).catch(() => { /* ohne Foto geht es auch */ }); else if (Z.foto) bild(Z.foto);

  // ---------- Bausteine ----------
  const feldM = (n, pfad, m, o = {}) => `<label class="skm${m.woher === 'geschaetzt' && !(o.leer && !m.mm) ? ' gesch' : ''}"><span>${esc(n)}</span><span class="an"><input type="text" inputmode="numeric" autocomplete="off" data-m="${pfad}" value="${o.leer && !m.mm ? '' : m.mm}"${o.leer ? ` placeholder="${esc(o.leer)}"` : ''}><i>mm</i></span><small>${o.leer && !m.mm ? '' : m.woher === 'geschaetzt' ? 'geschätzt' : m.woher === 'skizze' ? 'aus der Skizze' : m.woher === 'du' ? 'von dir' : 'Vorgabe'}</small></label>`;
  const feldZ = (n, pfad, w) => `<label class="skm"><span>${esc(n)}</span><input type="text" inputmode="numeric" autocomplete="off" data-n="${pfad}" value="${w}"></label>`, wahl = (n, pfad, l, w, k = '') => `<label class="skm ${k}"><span>${esc(n)}</span><select data-w="${pfad}">${l.map(([v, t]) => `<option value="${v}"${v === w ? ' selected' : ''}>${esc(t)}</option>`).join('')}</select></label>`;
  const zoneHtml = (i, n) => { const z = Z.s.felder[i].zonen[n], p = `felder.${i}.zonen.${n}.`, viele = Z.s.felder[i].zonen.length > 1; return `<li class="${Z.wahl[1] === n ? 'an' : ''}"><div class="skr">${wahl('Inhalt', p + 'art', Object.entries(ZONE), z.art, 'zwei')}${viele ? feldM('Höhe', p + 'hoehe', z.hoehe) : ''}${z.art === 'schubladen' ? feldZ('Anzahl', p + 'anzahl', z.anzahl) : ''}${z.art === 'tuer' ? wahl('Bänder', p + 'anschlag', [['links', 'links'], ['rechts', 'rechts']], z.anschlag) : ''}${z.art !== 'schubladen' ? feldZ('Tablare', p + 'tablare', z.tablare) : ''}${['tuer', 'doppeltuer', 'nische'].includes(z.art) ? feldM('Stange ab Boden', p + 'stange', z.stange, {leer: 'keine'}) : ''}</div><p class="reihe">${knopf('Darüber einfügen', '', {art: 'leise', d: {dazu: i + '.' + n}})}${viele ? knopf('Entfernen', '', {art: 'leise', d: {raus: i + '.' + n}}) : ''}</p></li>`; };
  const start = () => `<section><h3>1. Foto der Skizze</h3>${Z.foto ? `<p class="reihe">${knopf('Drehen', '', {d: {dreh: 1}})}${knopf('Anderes Foto', '', {d: {foto: 1}})}${Z.ausschnitt ? knopf('Ganzes Bild nehmen', '', {art: 'leise', d: {ganz: 1}}) : ''}</p><p class="leise-t klein">Die Skizze muss aufrecht stehen. Ziehe auf dem Foto einen Rahmen darum. Kundennamen und Adressen lässt du draussen.</p>` : `<p class="reihe">${knopf('Foto wählen', '', {art: 'haupt', z: 'kamera', d: {foto: 1}})}</p>`}</section>
    <section><h3>2. Masse aussen</h3><p class="leise-t klein">Falls sie nicht auf der Skizze stehen. Was du hier eingibst, gilt immer.</p><div class="skr">${HAUPT.map(k => `<label class="skm"><span>${RAHMEN[k][0]}</span><span class="an"><input type="text" inputmode="numeric" autocomplete="off" data-haupt="${k}" value="${esc(Z.masse[k])}"><i>mm</i></span></label>`).join('')}</div></section>
    <section><h3>3. Was man noch wissen sollte</h3><textarea rows="3" maxlength="1000" data-text placeholder="Zum Beispiel: Links steht er frei, rechts an der Wand."${laeuft ? ' disabled' : ''}>${esc(Z.text)}</textarea>
      <p class="reihe">${kiFrei() ? knopf(laeuft ? 'Claude liest …' : 'Skizze lesen', '', {art: 'haupt', aus: !!laeuft || !Z.foto || !konto || konto.lage !== 'bereit', d: {lesen: 1}}) : ''}${knopf('Ohne KI selber eingeben', '', {art: kiFrei() ? '' : 'haupt', aus: !!laeuft, d: {selber: 1}})}<small data-uhr></small></p>${kiHinweis('das Foto in deinem Ausschnitt, die Masse und dein Text')}</section>`;
  const kiHinweis = was => `<p class="leise-t klein">${!kiFrei() ? 'Zum Lesen der Skizze braucht es das Modul «KI-Assistent». Von Hand geht es auch ohne.' : !konto ? '' : konto.lage !== 'bereit' ? 'Der KI-Assistent ist gerade nicht verfügbar. Von Hand geht es trotzdem.' : (konto.monat === null ? '' : `${konto.gebraucht} von ${konto.monat} Vorschlägen in diesem Monat gebraucht. `) + `An Claude (Anthropic, USA) gehen ${was}.`}</p>`;
  function kontrolle(){
    const s = Z.s, i = Math.min(Z.wahl[0], s.felder.length - 1), g = geschaetzt(s), offen = g.filter(x => x[2] === 'geschaetzt'), hin = [...s.hinweise, ...hinweise(s)];
    return `${s.fragen.length ? `<section class="skf"><h3>Bitte beantworten</h3>${s.fragen.map((q, n) => `<div><p>${q.feld ? `<b>Feld ${q.feld}:</b> ` : ''}${esc(q.frage)}</p><p class="reihe">${q.was === 'sonst' ? '' : q.moeglich.map(t => knopf(ZONE[t] || t, '', {d: {antwort: n, wert: t}})).join('')}${knopf(q.was === 'sonst' ? 'Erledigt' : 'Passt so', '', {art: 'leise', d: {weg: n}})}</p></div>`).join('')}</section>` : ''}
    ${s.fehler.length ? `<section class="skx" role="alert"><h3>Geht noch nicht auf</h3><ul>${s.fehler.map(x => `<li>${esc(x.text)}</li>`).join('')}</ul>${nachgeben().length ? `<p class="reihe">${knopf('Masse aus der Skizze nachgeben lassen', '', {d: {locker: 1}})}</p>` : ''}</section>` : ''}
    <section><h3>Ganzer Schrank</h3><div class="skr">${HAUPT.map(k => feldM(RAHMEN[k][0], k, s[k])).join('')}${NEBEN.map(k => k === 'blendeLinks' && s.sichtLinks || k === 'blendeRechts' && s.sichtRechts ? '' : feldM(RAHMEN[k][0], k, s[k], k === 'sockel' ? {} : {leer: 'keine'})).join('')}</div>
      <label class="haken"><input type="checkbox" data-sicht="sichtLinks"${s.sichtLinks ? ' checked' : ''}><span>Sichtseite links</span></label><label class="haken"><input type="checkbox" data-sicht="sichtRechts"${s.sichtRechts ? ' checked' : ''}><span>Sichtseite rechts</span></label></section>
    <section><h3>Feld ${i + 1} von ${s.felder.length}</h3><p class="reihe skn">${s.felder.map((_, n) => `<button type="button" data-feld="${n}" aria-pressed="${n === i}">${n + 1}</button>`).join('')}</p><div class="skr">${feldM('Breite', `felder.${i}.breite`, s.felder[i].breite)}</div>
      <p class="leise-t klein">Von oben nach unten${s.felder[i].zonen.length > 1 ? `, zusammen ${korpus(s)} mm` : ''}. Leere Masse rechnet das Programm aus.</p><ul class="skz-l">${s.felder[i].zonen.map((_, n) => zoneHtml(i, n)).reverse().join('')}</ul>
      <p class="reihe">${knopf('Feld rechts daneben', '', {d: {felddazu: i}})}${s.felder.length > 1 ? knopf('Feld entfernen', '', {art: 'leise', d: {feldraus: i}}) : ''}</p></section>
    ${kiFrei() ? `<section><h3>In Worten ändern</h3><textarea rows="2" maxlength="1000" data-wunsch placeholder="${esc(BEISPIELE[0])}"${laeuft ? ' disabled' : ''}>${esc(Z.wunsch)}</textarea><p class="reihe">${knopf(laeuft ? 'Claude arbeitet …' : 'Ändern', '', {aus: !!laeuft || !konto || konto.lage !== 'bereit', d: {aendern: 1}})}<small data-uhr></small></p>${kiHinweis('das Foto, der Schrank und dein Text')}</section>` : ''}
    ${hin.length ? `<section><h3>Beachten</h3><ul class="skh">${hin.map(t => `<li>${esc(t)}</li>`).join('')}</ul></section>` : ''}
    <section class="skend"><h3>3D erzeugen</h3><label class="skm lang"><span>Name</span><input type="text" data-name maxlength="80" value="${esc(Z.name)}"></label>${offen.length ? `<p class="hin">${zeichen('achtung')}<span>${mz(offen.length, 'Mass ist', 'Masse sind')} nur geschätzt, gelb markiert. Sie kommen so in die Zeichnung und stehen im Bericht.</span></p>` : ''}
      <p class="reihe">${knopf('3D erzeugen', '', {art: 'haupt', z: 'wuerfel', aus: !!laeuft || !!s.fehler.length, d: {bauen: 1}})}${alt ? '' : knopf('Neu beginnen', '', {art: 'leise', d: {neu: 1}})}</p><p class="leise-t klein">Gibt das 3D am Auftrag, eine Zeichnung für cadt, eine Teileliste und einen Bericht.</p></section>`;
  }
  const nachgeben = () => { const s = Z.s, l = []; for (const x of s.fehler) for (const m of x.feld ? s.felder[x.feld - 1].zonen.map(z => z.hoehe) : s.felder.map(f => f.breite)) if (m.woher === 'skizze') l.push(m); return l; };
  function male(){
    if (!lebt || !f) return; const l = $('.skz-links', f), r = $('.skz-rechts', f), da = document.activeElement, w = da && f.contains(da) ? ['m', 'n', 'w', 'sicht', 'feld', 'zone', 'haupt', 'name', 'wunsch', 'text'].map(k => da.dataset[k] !== undefined ? `[data-${k}="${da.dataset[k]}"]` : '').find(Boolean) : '', oben = r.scrollTop;
    l.innerHTML = `${url ? `<figure class="skfoto"><div class="skrahmen${Z.s ? '' : ' geht'}"><img src="${url}" alt="Foto der Skizze" draggable="false">${Z.ausschnitt ? `<i style="left:${Z.ausschnitt[0] * 100}%;top:${Z.ausschnitt[1] * 100}%;width:${(Z.ausschnitt[2] - Z.ausschnitt[0]) * 100}%;height:${(Z.ausschnitt[3] - Z.ausschnitt[1]) * 100}%"></i>` : ''}</div></figure>` : ''}${Z.s ? `<figure class="skplan">${ansicht(Z.s, {wahl: Z.wahl, tippen: true})}<figcaption>So wird er gebaut. Tippe auf einen Teil, um ihn zu ändern.</figcaption></figure>` : !url ? `<p class="leer">Fotografiere die Skizze gerade von oben, mit gutem Licht. Je mehr Masse darauf stehen, desto weniger muss geschätzt werden.</p>` : ''}`; l.classList.toggle('zwei-b', !!(url && Z.s));
    r.innerHTML = Z.s ? kontrolle() : start(); r.scrollTop = oben; const e = w && $(w, f); if (e) { e.focus({preventScroll: true}); if (e.select && e.type === 'text') e.select(); }
  }
  const neuRechnen = () => { ausgleichen(Z.s); Z.wahl = [Math.min(Z.wahl[0], Z.s.felder.length - 1), 0].map((v, k) => k ? Math.min(Z.wahl[1], Z.s.felder[Math.min(Z.wahl[0], Z.s.felder.length - 1)].zonen.length - 1) : v); setTimeout(male, 0); };
  const beiPfad = p => { const t = p.split('.'), k = t.pop(); return [t.reduce((o, x) => o[x], Z.s), k]; }, zahlVon = t => { const v = String(t).replace(/[\s'’]/g, '').replace(/mm$/i, ''); return /^\d+([.,]\d+)?$/.test(v) ? Math.round(Number(v.replace(',', '.'))) : NaN; };

  // ---------- Claude ----------
  async function fragen(ein){
    if (laeuft) return; laeuft = Date.now(); male(); const uhr = setInterval(() => { const e = $('[data-uhr]', f); if (e) e.textContent = `${Math.round((Date.now() - laeuft) / 1000)} s, meistens unter einer Minute`; }, 1000); let r = null;
    try { r = await kiFrage('skizze_lesen', Object.assign({bilder: Z.foto ? [{titel: 'Handskizze', daten: (await fuerClaude(Z.foto, Z.ausschnitt)).daten}] : []}, ein), () => lebt); if (lebt && r && r.grund) { meldung(r.grund, 'warn'); r = null; } } catch(e) { if (lebt) meldung(e.message, 'warn'); r = null; } finally { clearInterval(uhr); laeuft = 0; }
    if (!lebt) return; konto = await ruf('GET', 'ki').catch(() => konto); const s = r && pruefeSchrank(r.schrank); if (s) { Z.s = ausgleichen(s); Z.wahl = [0, 0]; Z.wunsch = ''; } male(); if (s) $('.skz-rechts', f).scrollTop = 0;
  }
  function hauptmasse(noetig){ const m = {}; for (const k of HAUPT) { const t = Z.masse[k].trim(), v = t ? zahlVon(t) : 0, [n, von, bis] = RAHMEN[k]; if (t || noetig) if (!(v >= von && v <= bis)) { meldung(`${n}: Bitte ein Mass zwischen ${von} und ${bis} mm eingeben.`, 'warn'); $(`[data-haupt=${k}]`, f).focus(); return null; } m[k] = v; } return m; }

  // ---------- Rechnen lassen ----------
  async function erzeugen(){
    const s = pruefeSchrank(Z.s), name = Z.name.trim() || a.titel || 'Schrank'; if (!s || ausgleichen(s).fehler.length) { male(); return; } if (s.fragen.length && !await frage('Offene Fragen', `${mz(s.fragen.length, 'Frage ist', 'Fragen sind')} noch nicht beantwortet. Das 3D nimmt die Werte, die jetzt in der Ansicht stehen.`, 'Trotzdem erzeugen')) return;
    laeuft = Date.now(); male(); const id = neueId(); delete s.fehler;
    try {
      if (Z.foto && !Z.schonDa) { const d = await dateiAblegen(new File([(await fuerClaude(Z.foto, Z.ausschnitt)).blob], 'Skizze.jpg', {type: 'image/jpeg'}), {auftrag: a.id, art: 'plan'}); Z.fotoId = d.id; Z.schonDa = true; }
      const inhalt = {v: 1, id, titel: name, schrank: s, annahmen: geschaetzt(s), hinweise: [...s.hinweise, ...hinweise(s)], offeneFragen: s.fragen.map(q => (q.feld ? `Feld ${q.feld}: ` : '') + q.frage)};
      await abgeben('app-skizze/' + id, [['skizze_upload/auftrag.json', new Blob([JSON.stringify(inhalt)])]], '3D aus Skizze rechnen');
      const jetztM = alt ? S.modelle[alt.id] : {}; speichere('modelle', Object.assign({auftrag: a.id}, jetztM, {name, stand: 'laeuft', lauf: id, gestartet: jetzt(), fehler: '', quellen: ['Skizze'], skizze: {schrank: s, foto: Z.fotoId || ''}}), `${a.nr}: ${alt ? 'neue Fassung von ' : ''}${name} aus Skizze`);
      entwuerfe.delete(merk); meldung('Das 3D wird gerechnet. Das dauert meist unter einer Minute.'); $('dialog.skz [data-zu]').click();
    } catch(e) { laeuft = 0; male(); throw e; }
  }

  // ---------- Fenster ----------
  if (kiFrei()) ruf('GET', 'ki').then(k => { konto = k; if (!laeuft) male(); }).catch(() => { konto = {lage: 'steht'}; male(); });
  await fenster({titel: alt ? `Skizze ändern: ${alt.name}` : '3D aus Skizze', k: 'voll skz', ohneFuss: true, ohneFokus: true, inhalt: '<div class="skz-links"></div><div class="skz-rechts"></div>', fertig: () => false, beimSchliessen: () => { lebt = false; if (url) URL.revokeObjectURL(url); }, nach(d){
    f = d; male(); const tu = async (e, was) => { const [i, n] = String(was || '').split('.').map(Number), s = Z.s;
      if (e.foto) { const [b] = await waehlen({art: 'image/*'}); if (b) { Z.foto = b; Z.schonDa = false; Z.ausschnitt = null; bild(b); male(); } } else if (e.dreh) { Z.foto = await gedreht(Z.foto); Z.schonDa = false; Z.ausschnitt = null; bild(Z.foto); male(); } else if (e.ganz) { Z.ausschnitt = null; male(); }
      else if (e.lesen) { const m = hauptmasse(false); if (m) await fragen({masse: m, wunsch: Z.text}); } else if (e.selber) { const m = hauptmasse(true); if (m) { Z.s = schrankNeu(m.breite, m.hoehe, m.tiefe); Z.wahl = [0, 0]; male(); } }
      else if (e.aendern) { if (!Z.wunsch.trim()) { meldung('Bitte zuerst schreiben, was geändert werden soll.', 'warn'); return; } await fragen({masse: {}, wunsch: Z.wunsch, schrank: s}); }
      else if (e.antwort !== undefined) { const q = s.fragen[e.antwort]; if (antworte(s, +e.antwort, e.wert)) { if (q.feld) Z.wahl = [q.feld - 1, Math.max(0, q.zone - 1)]; neuRechnen(); } else meldung('Bitte unten beim Feld eintragen.', 'warn'); } else if (e.weg !== undefined) { s.fragen.splice(+e.weg, 1); male(); }
      else if (e.locker) { for (const m of nachgeben()) m.woher = 'geschaetzt'; neuRechnen(); } else if (e.feld !== undefined) { Z.wahl = [i, 0]; male(); }
      else if (e.zone !== undefined) { Z.wahl = [i, n]; male(); const x = $('.skz-l .an', f); if (x) x.scrollIntoView({block: 'nearest'}); }
      else if (e.dazu) { const h = s.felder[i].zonen[n].hoehe; if (s.felder[i].zonen.length > 7) return; const neu = zoneNeu('tuer', Math.max(80, Math.round(h.mm / 2))); neu.tablare = 1; if (s.felder[i].zonen.length === 1) h.woher = 'geschaetzt'; h.mm = h.woher === 'geschaetzt' ? h.mm - neu.hoehe.mm : h.mm; s.felder[i].zonen.splice(n + 1, 0, neu); s.fragen = s.fragen.filter(q => q.feld !== i + 1); Z.wahl = [i, n + 1]; neuRechnen(); }
      else if (e.raus) { s.felder[i].zonen.splice(n, 1); if (s.felder[i].zonen.length === 1) s.felder[i].zonen[0].hoehe.woher = 'geschaetzt'; s.fragen = s.fragen.filter(q => q.feld !== i + 1); neuRechnen(); }
      else if (e.felddazu !== undefined) { if (s.felder.length > 15) return; const b = s.felder[i].breite, x = kopie(s.felder[i]); x.breite = mass(Math.round(b.mm / 2)); if (b.woher !== 'du') { b.woher = 'geschaetzt'; b.mm -= x.breite.mm; } s.felder.splice(i + 1, 0, x); s.fragen = []; Z.wahl = [i + 1, 0]; neuRechnen(); }
      else if (e.feldraus !== undefined) { s.felder.splice(i, 1); s.fragen = []; if (!s.felder.some(x => x.breite.woher === 'geschaetzt')) for (const x of s.felder) if (x.breite.woher !== 'du') x.breite.woher = 'geschaetzt'; neuRechnen(); }
      else if (e.neu) { if (await frage('Neu beginnen?', 'Deine Eingaben zu dieser Skizze gehen verloren.', 'Neu beginnen', true)) { Z.s = null; male(); } } else if (e.bauen) await erzeugen(); };
    d.addEventListener('click', ev => { const e = ev.target.closest('button,[data-zone]'); if (!e || !d.contains(e) || e.closest('dialog') !== d || laeuft || 'zu' in e.dataset) return; const x = e.dataset; tu(x, x.zone ?? x.feld ?? x.dazu ?? x.raus ?? x.felddazu ?? x.feldraus).catch(e => { console.error(e); meldung(e.message || 'Das hat nicht geklappt.', 'warn'); }); });
    d.addEventListener('keydown', ev => { const e = ev.target; if (e.dataset && e.dataset.zone && (ev.key === 'Enter' || ev.key === ' ')) { ev.preventDefault(); tu(e.dataset, e.dataset.zone); } if (ev.key === 'Enter' && e.matches('input[type=text]')) { ev.preventDefault(); e.blur(); } });
    d.addEventListener('input', ev => { const x = ev.target.dataset; if (x.haupt) Z.masse[x.haupt] = ev.target.value; if ('text' in x) Z.text = ev.target.value; if ('wunsch' in x) Z.wunsch = ev.target.value; if ('name' in x) Z.name = ev.target.value; });
    d.addEventListener('change', ev => { const e = ev.target, x = e.dataset; if (!Z.s) return;
      if (x.m) { const [o, k] = beiPfad(x.m), leer = !e.value.trim(), v = leer ? 0 : zahlVon(e.value), haupt = RAHMEN[x.m], [von, bis] = haupt ? haupt.slice(1) : [0, 12000]; if (Number.isNaN(v) || !leer && (v < von || v > bis) || leer && HAUPT.includes(x.m)) { meldung(`Bitte ein Mass zwischen ${von} und ${bis} mm eingeben.`, 'warn'); setTimeout(male, 0); return; }
        o[k] = leer && !haupt && k !== 'stange' ? mass(o[k].mm, 'geschaetzt') : mass(v, 'du'); neuRechnen(); }
      if (x.n) { const [o, k] = beiPfad(x.n), v = zahlVon(e.value), max = k === 'anzahl' ? 12 : 20; if (Number.isNaN(v) || v > max || k === 'anzahl' && v < 1) { meldung(`Bitte eine Zahl ${k === 'anzahl' ? 'von 1' : 'von 0'} bis ${max} eingeben.`, 'warn'); setTimeout(male, 0); return; } o[k] = v; neuRechnen(); }
      if (x.w) { const [o, k] = beiPfad(x.w); if (k === 'art') artSetzen(o, e.value); else o[k] = e.value; neuRechnen(); } if (x.sicht) { Z.s[x.sicht] = e.checked; neuRechnen(); } });
    // Ausschnitt auf dem Foto ziehen
    const ort = ev => { const r = $('.skrahmen img', f).getBoundingClientRect(); return [(ev.clientX - r.left) / r.width, (ev.clientY - r.top) / r.height].map(v => Math.min(1, Math.max(0, v))); };
    d.addEventListener('pointerdown', ev => { if (Z.s || laeuft || !ev.target.closest('.skrahmen')) return; ev.preventDefault(); zieht = ort(ev); });
    d.addEventListener('pointermove', ev => { if (!zieht) return; const [x, y] = ort(ev); Z.ausschnitt = [Math.min(x, zieht[0]), Math.min(y, zieht[1]), Math.max(x, zieht[0]), Math.max(y, zieht[1])]; const b = $('.skrahmen', f); let i = $('i', b); if (!i) { i = document.createElement('i'); b.appendChild(i); } Object.assign(i.style, {left: Z.ausschnitt[0] * 100 + '%', top: Z.ausschnitt[1] * 100 + '%', width: (Z.ausschnitt[2] - Z.ausschnitt[0]) * 100 + '%', height: (Z.ausschnitt[3] - Z.ausschnitt[1]) * 100 + '%'}); });
    for (const n of ['pointerup', 'pointercancel']) d.addEventListener(n, () => { if (!zieht) return; zieht = null; const q = Z.ausschnitt; if (q && (q[2] - q[0] < .08 || q[3] - q[1] < .08)) Z.ausschnitt = null; male(); });
  }});
}
