/* Bausteine, die mehrere Bereiche brauchen: Personen, Fotos und Dateien, Unterschrift, PDF-Anzeige, Versand, Beträge. */
import {$, $$, esc, dat, datKurz, uhr, geld, chf, laden, skript, mz, jetzt, ls, heute, neueId, nach} from './kern.js';
import {S, E, alle, hole, speichere, loesche, dateiInhalt, dateiAblegen, zustand} from './daten.js';
import {zeichen, knopf, stand, fenster, feld, felder, formular, meldung, frage, aktionen, kname, ICH, recht, leer, menue} from './ui.js';

// ---------- Personen ----------
export const pname = id => (S.team[id] || {}).name || '';
export const pkurz = id => { const p = S.team[id]; return p ? p.kuerzel || p.name.split(' ').map(x => x[0]).join('') : ''; };
export const pOpt = (o = {}) => [...(o.leer === false ? [] : [['', o.leer || 'Noch offen']]), ...alle('team').filter(p => p.aktiv !== false && !p.mittel && (!o.f || o.f(p))).sort(nach(p => p.name)).map(p => [p.id, p.name])];
export const link = (text, ziel) => `<a href="${esc(ziel)}">${esc(text)}</a>`;
export const auftragZiel = a => (a.typ === 'service' ? '#/serviceauftrag/' : '#/auftrag/') + a.id;
export const auftragLink = id => { const a = S.auftraege[id]; return a ? link(a.nr + ' ' + a.titel, auftragZiel(a)) : ''; };
export const telLink = t => t ? `<a href="tel:${esc(String(t).replace(/[^\d+]/g, ''))}">${esc(t)}</a>` : '';
export const mailLink = m => m ? `<a href="mailto:${esc(m)}">${esc(m)}</a>` : '';
export const kartenLink = t => 'https://www.google.com/maps/search/?api=1&query=' + encodeURIComponent(t);
export const adresse = k => !k ? '' : [[k.strasse, k.hausnr].filter(Boolean).join(' '), [k.plz, k.ort].filter(Boolean).join(' ')].filter(Boolean).join(', ');
export const angaben = l => `<dl class="angaben">${l.filter(x => x && x[1]).map(([a, w]) => `<div><dt>${esc(a)}</dt><dd>${w}</dd></div>`).join('')}</dl>`;
export const wert = (titel, zahl, unter = '', ziel = '') => `<${ziel ? `a href="${esc(ziel)}"` : 'div'}><span>${esc(titel)}</span><b class="zahl">${String(zahl).replace(/(^|>)CHF /, '$1<i>CHF</i> ')}</b>${unter ? `<small>${unter}</small>` : ''}</${ziel ? 'a' : 'div'}>`;

// ---------- Dateien ----------
/** Verkleinert ein Foto (richtig gedreht) auf handliche Grösse */
export async function bildKlein(f, max = 1600, q = .82){
  if (!/^image\//.test(f.type) || f.type === 'image/svg+xml') return f;
  let b; try { b = await createImageBitmap(f, {imageOrientation: 'from-image'}); } catch(e) { return f; }
  const k = Math.min(1, max / Math.max(b.width, b.height)); if (k === 1 && f.size < 500000 && f.type === 'image/jpeg') return f;
  const c = document.createElement('canvas'); c.width = Math.round(b.width * k); c.height = Math.round(b.height * k); const x = c.getContext('2d'); x.fillStyle = '#fff'; x.fillRect(0, 0, c.width, c.height); x.drawImage(b, 0, 0, c.width, c.height); b.close && b.close();
  const r = await new Promise(ok => c.toBlob(ok, 'image/jpeg', q)); return r ? new File([r], (f.name || 'Foto').replace(/\.\w+$/, '') + '.jpg', {type: 'image/jpeg'}) : f;
}
/** Lässt Dateien wählen. kamera: direkt die Kamera öffnen (Handy) */
export const waehlen = (o = {}) => new Promise(ok => { const i = document.createElement('input'); i.type = 'file'; i.accept = o.art || 'image/*'; i.multiple = !!o.mehrere; if (o.kamera) i.setAttribute('capture', 'environment'); i.style.display = 'none'; i.className = 'dateiwahl'; ($$('dialog.fen').pop() || document.body).appendChild(i);
  i.addEventListener('change', () => { ok([...i.files]); i.remove(); }); i.addEventListener('cancel', () => { ok([]); i.remove(); }); i.click(); });
export async function fotosAufnehmen(felderzusatz = {}, o = {}){ const fs = await waehlen({kamera: o.kamera, mehrere: o.mehrere !== false, art: o.art}), l = []; for (const f of fs) l.push(await dateiAblegen(await bildKlein(f), Object.assign({art: /^image/.test(f.type) ? 'foto' : 'datei'}, felderzusatz))); return l; }
const URLS = new Map();
export async function dateiUrl(id){ if (URLS.has(id)) return URLS.get(id); const b = await dateiInhalt(id); if (!b) return ''; const u = URL.createObjectURL(b); URLS.set(id, u); return u; }
/** Bilder mit data-datei werden gefüllt, sobald sie auf der Seite stehen */
const fuellen = async w => { for (const i of $$('img[data-datei]:not([data-da])', w)) { i.dataset.da = 1; const u = await dateiUrl(i.dataset.datei).catch(() => ''); if (u) i.src = u; else i.closest('button')?.classList.add('fehlt'); } };
new MutationObserver(l => { if (l.some(m => m.addedNodes.length)) fuellen(document); }).observe(document.documentElement, {childList: true, subtree: true});
export const bilder = (ids, o = {}) => { const l = ids.filter(id => S.dateien[id] && !S.dateien[id].weg); return `<div class="bilder ${o.k || ''}">${l.map(id => `<button type="button" data-tu="bild" data-id="${esc(id)}" data-liste="${esc(l.join(' '))}"${o.weg ? ` data-weg="${esc(o.weg)}"` : ''} aria-label="Bild ansehen"><img data-datei="${esc(id)}" alt="${esc(S.dateien[id].name || 'Foto')}"></button>`).join('')}${o.neu || ''}</div>`; };
aktionen({
  async bild(el, d){ const l = d.liste.split(' ').filter(x => S.dateien[x] && !S.dateien[x].weg); let i = Math.max(0, l.indexOf(d.id));
    const zeig = async f => { const u = await dateiUrl(l[i]), x = S.dateien[l[i]]; $('.grossbild', f).innerHTML = u ? `<img src="${u}" alt="">` : '<p>Das Bild ist auf diesem Gerät noch nicht vorhanden.</p>'; $('.bildtext', f).textContent = [x.name, dat(x.erstellt), pname(x.von)].filter(Boolean).join(' · ') + (l.length > 1 ? ` · ${i + 1} von ${l.length}` : ''); };
    await fenster({titel: 'Bild', k: 'breit', ja: null, nein: 'Schliessen', ohneFokus: true, inhalt: '<div class="grossbild"></div><p class="bildtext leise-t"></p>', links: `${l.length > 1 ? `<button type="button" class="k nur-z" data-r="-1" aria-label="Vorheriges Bild">${zeichen('zurueck')}</button><button type="button" class="k nur-z" data-r="1" aria-label="Nächstes Bild">${zeichen('weiter')}</button>` : ''}<button type="button" class="k" data-s>${zeichen('laden')}<span>Speichern</span></button>${d.weg != null && recht('auftraege') ? `<button type="button" class="k leise" data-w>${zeichen('weg')}<span>Löschen</span></button>` : ''}`,
      nach: f => { zeig(f); f.addEventListener('click', async ev => { const r = ev.target.closest('[data-r]'); if (r) { i = (i + +r.dataset.r + l.length) % l.length; zeig(f); } else if (ev.target.closest('[data-s]')) { const b = await dateiInhalt(l[i]); if (b) laden(b, S.dateien[l[i]].name || 'Foto.jpg'); } else if (ev.target.closest('[data-w]') && await frage('Bild löschen?', 'Das Bild wird für alle entfernt.', 'Löschen', true)) { loesche('dateien', l[i], 'Bild gelöscht'); f.close(); } }); }}); },
  async datei(el, d){ const b = await dateiInhalt(d.id), x = S.dateien[d.id]; if (!b) { meldung('Die Datei ist auf diesem Gerät noch nicht vorhanden. Bitte kurz mit dem Netz verbinden.', 'warn'); return; } const f = new File([b], x.name || 'Datei', {type: x.typ || b.type}); if (/pdf$/.test(f.type)) await pdfZeigen(f); else if (/^image/.test(f.type)) await aktionBild(d.id); else laden(b, x.name); },
  async 'datei-weg'(el, d){ if (await frage('Datei löschen?', `«${S.dateien[d.id].name}» wird für alle entfernt.`, 'Löschen', true)) loesche('dateien', d.id, 'Datei gelöscht: ' + S.dateien[d.id].name); },
});
const aktionBild = id => fenster({titel: S.dateien[id].name || 'Bild', k: 'breit', ja: null, nein: 'Schliessen', inhalt: `<div class="grossbild"><img data-datei="${esc(id)}" alt=""></div>`});

// ---------- PDF anzeigen, speichern, drucken, teilen ----------
export async function pdfSeiten(datei, box, breite){
  await skript('lib/pdf.min.js', 'pdfjsLib'); pdfjsLib.GlobalWorkerOptions.workerSrc = 'lib/pdf.worker.min.js';
  const p = await pdfjsLib.getDocument({data: new Uint8Array(await datei.arrayBuffer()), isEvalSupported: false}).promise;
  for (let i = 1; i <= p.numPages; i++) { if (!box.isConnected) return p.numPages; const s = await p.getPage(i), v0 = s.getViewport({scale: 1}), b = breite || Math.min(box.clientWidth, 860) || 700, v = s.getViewport({scale: b / v0.width * Math.min(2, devicePixelRatio || 1)}), c = document.createElement('canvas'); c.width = v.width; c.height = v.height; c.style.width = b + 'px'; c.setAttribute('role', 'img'); c.setAttribute('aria-label', 'Seite ' + i); box.appendChild(c); await s.render({canvasContext: c.getContext('2d'), viewport: v}).promise; }
  return p.numPages;
}
export function drucken(datei){ const u = URL.createObjectURL(datei), f = document.createElement('iframe'); f.style.cssText = 'position:fixed;right:0;bottom:0;width:1px;height:1px;border:0;opacity:0'; f.src = u; f.onload = () => { try { f.contentWindow.focus(); f.contentWindow.print(); } catch(e) { window.open(u); } }; document.body.appendChild(f); setTimeout(() => { f.remove(); URL.revokeObjectURL(u); }, 180000); }
export const kannTeilen = f => !!(navigator.canShare && navigator.canShare({files: [f]}) && matchMedia('(pointer:coarse)').matches);
/** Zeigt ein PDF im Fenster. o.unten = weitere Knöpfe (HTML), o.beimKnopf(tu, fenster) */
export const pdfZeigen = (datei, o = {}) => fenster({titel: o.titel || datei.name.replace(/\.pdf$/, ''), k: 'breit pdf', ja: null, nein: 'Schliessen', ohneFokus: true, inhalt: `${datei.hinweis ? `<p class="hin">${zeichen('achtung')}${esc(datei.hinweis)}</p>` : ''}<div class="seiten"><p class="leise-t">Wird aufgebaut …</p></div>`,
  links: `<button type="button" class="k" data-p="speichern">${zeichen('laden')}<span>Speichern</span></button><button type="button" class="k" data-p="drucken">${zeichen('druck')}<span>Drucken</span></button>${kannTeilen(datei) ? `<button type="button" class="k" data-p="teilen">${zeichen('mail')}<span>Teilen</span></button>` : ''}${o.unten || ''}`,
  nach: f => { const b = $('.seiten', f); pdfSeiten(datei, b).then(() => $('p', b)?.remove()).catch(e => { $('p', b).textContent = 'Die Vorschau klappt auf diesem Gerät nicht. Speichern und Drucken gehen trotzdem.'; console.warn(e); });
    f.addEventListener('click', ev => { const k = ev.target.closest('[data-p]'); if (!k) return; if (k.dataset.p === 'speichern') laden(datei, datei.name); else if (k.dataset.p === 'drucken') drucken(datei); else if (k.dataset.p === 'teilen') navigator.share({files: [datei], title: datei.name}).catch(() => {}); else o.beimKnopf(k.dataset.p, f); }); }});

// ---------- Termin für den Kalender des Handys ----------
export function kalenderDatei(o){
  const f = d => d.toISOString().replace(/[-:]|\.\d+/g, ''), t = x => String(x || '').replace(/([\\;,])/g, '\\$1').replace(/\r?\n/g, '\\n'), a = new Date(o.tag + 'T' + (o.um || '07:00') + ':00'), e = new Date(+a + (o.std || 1) * 36e5);
  laden(new Blob([['BEGIN:VCALENDAR', 'VERSION:2.0', 'PRODID:-//Werkstattbuch//DE', 'BEGIN:VEVENT', `UID:${o.id || neueId()}@werkstattbuch`, `DTSTAMP:${f(new Date())}`, `DTSTART:${f(a)}`, `DTEND:${f(e)}`, `SUMMARY:${t(o.titel)}`, `LOCATION:${t(o.ort)}`, `DESCRIPTION:${t(o.text)}`, 'END:VEVENT', 'END:VCALENDAR', ''].join('\r\n')], {type: 'text/calendar'}), 'Termin.ics');
}

// ---------- Mail ----------
const mb = s => { const b = new TextEncoder().encode(s); let t = ''; for (const x of b) t += String.fromCharCode(x); return btoa(t); };
/** Entwurf mit Anhang als .eml: Outlook (Windows) und Thunderbird öffnen ihn als neue Nachricht */
export async function mailDatei(an, betreff, text, dateien){
  const g = 'b1' + neueId(), z = ['X-Unsent: 1', 'To: ' + an.replace(/[^\x20-\x7e]/g, ''), 'Subject: =?UTF-8?B?' + mb(betreff) + '?=', 'MIME-Version: 1.0', `Content-Type: multipart/mixed; boundary="${g}"`, '', '--' + g, 'Content-Type: text/plain; charset=UTF-8', 'Content-Transfer-Encoding: base64', '', mb(text.replace(/\r?\n/g, '\r\n')).replace(/.{76}/g, '$&\r\n')];
  for (const f of dateien) { const d = new Uint8Array(await f.arrayBuffer()); let t = ''; for (let i = 0; i < d.length; i += 32768) t += String.fromCharCode(...d.subarray(i, i + 32768)); const n = '=?UTF-8?B?' + mb(f.name) + '?='; z.push('--' + g, `Content-Type: ${f.type || 'application/octet-stream'}; name="${n}"`, 'Content-Transfer-Encoding: base64', `Content-Disposition: attachment; filename="${n}"`, '', btoa(t).replace(/.{76}/g, '$&\r\n')); }
  return new File([z.concat('--' + g + '--', '').join('\r\n')], betreff.replace(/[\\/:*?"<>|]/g, '-') + '.eml', {type: 'message/rfc822'});
}
/** Mail mit Anhang auf dem Weg, den dieses Gerät kann */
export async function mailSenden(an, betreff, text, datei){
  if (kannTeilen(datei)) { try { await navigator.share({files: [datei], title: betreff, text}); return 'geteilt'; } catch(e) { if (e.name === 'AbortError') return ''; } }
  if (ls.get('mailart') === 'entwurf') { laden(await mailDatei(an, betreff, text, [datei]), betreff + '.eml'); meldung('Der Entwurf mit Anhang liegt im Download-Ordner. Mit einem Doppelklick öffnet er sich im Mailprogramm.'); return 'entwurf'; }
  laden(datei, datei.name); setTimeout(() => { location.href = 'mailto:' + encodeURIComponent(an) + '?subject=' + encodeURIComponent(betreff) + '&body=' + encodeURIComponent(text); }, 600); meldung('Das PDF ist gespeichert. Bitte im Mail anhängen.'); return 'mailto';
}

// ---------- Unterschrift ----------
const strichPfad = u => (u.s || []).map(z => 'M' + z[0] + ' ' + z[1] + (z.length > 2 ? 'L' + z.slice(2).join(' ') : 'l0 .1')).join('');
export const strichSvg = (u, k = '') => u ? `<svg class="strich ${k}" viewBox="0 0 ${u.b} ${u.h}" role="img" aria-label="Unterschrift"><path d="${strichPfad(u)}"/></svg>` : '';
/** Schneidet die Striche auf ihren Umriss zu, damit die Unterschrift überall gross genug erscheint */
function zuschnitt(s){ const xs = s.flatMap(z => z.filter((_, i) => i % 2 === 0)), ys = s.flatMap(z => z.filter((_, i) => i % 2)), r = 8, x0 = Math.min(...xs) - r, y0 = Math.min(...ys) - r, w = Math.max(160, Math.max(...xs) - x0 + r), h = Math.max(50, Math.max(...ys) - y0 + r); return {b: Math.round(w), h: Math.round(h), s: s.map(z => z.map((v, i) => Math.round((v - (i % 2 ? y0 : x0)) * 10) / 10))}; }
/** Unterschrift auf dem Bildschirm. Rückgabe {name, bild: {b, h, s: [[x, y, …]]}, zeit} oder null */
export function unterschrift(o){
  const s = []; let z = null, b = 0, h = 0;
  return fenster({titel: o.titel || 'Unterschrift', k: 'breit', ja: 'Übernehmen', ohneFokus: true, inhalt: `${o.text ? `<p class="leise-t">${esc(o.text)}</p>` : ''}${felder({n: 'name', l: o.rolle || 'Name', w: o.name || '', pflicht: true, k: 'ganz'})}<div class="signier"><canvas aria-label="Hier unterschreiben"></canvas><span>Hier unterschreiben</span></div>`, links: '<button type="button" class="k" data-neu>Nochmals</button>',
    nach: f => { const c = $('canvas', f), x = c.getContext('2d'), k = Math.min(2, devicePixelRatio || 1); const gr = () => { b = c.clientWidth; h = c.clientHeight; c.width = b * k; c.height = h * k; }; gr();
      const mal = () => { x.setTransform(k, 0, 0, k, 0, 0); x.clearRect(0, 0, b, h); x.lineWidth = 2.6; x.lineCap = x.lineJoin = 'round'; x.strokeStyle = '#10226b'; x.stroke(new Path2D(strichPfad({s}))); $('.signier span', f).hidden = s.length > 0; };
      const pt = ev => { const r = c.getBoundingClientRect(); return [Math.round((ev.clientX - r.left) * 10) / 10, Math.round((ev.clientY - r.top) * 10) / 10]; };
      c.addEventListener('pointerdown', ev => { ev.preventDefault(); c.setPointerCapture(ev.pointerId); z = pt(ev); s.push(z); mal(); });
      c.addEventListener('pointermove', ev => { if (!z) return; for (const e of ev.getCoalescedEvents ? ev.getCoalescedEvents() : [ev]) { const p = pt(e), n = z.length; if (Math.hypot(p[0] - z[n - 2], p[1] - z[n - 1]) > 1.2) z.push(...p); } mal(); });
      for (const e of ['pointerup', 'pointercancel']) c.addEventListener(e, () => { z = null; });
      $('[data-neu]', f).addEventListener('click', () => { s.length = 0; mal(); }); },
    fertig: d => { if (s.reduce((a, z) => a + z.length, 0) < 8) { meldung('Bitte zuerst im Feld unterschreiben.', 'warn'); return false; } return {name: d.name, bild: zuschnitt(s), zeit: jetzt()}; }});
}
export const unterschriftFeld = (u, rolle, tu, d, aus) => `<div class="unter-feld">${u && u.bild ? `${strichSvg(u.bild)}<b>${esc(u.name || '')}</b><small>${esc(rolle)}, ${dat(u.zeit)} um ${uhr(u.zeit)}</small>${aus ? '' : knopf('Neu unterschreiben', tu, {art: 'leise', d})}` : `<b>${esc(rolle)}</b>${aus ? '<small>Nicht unterschrieben</small>' : knopf('Unterschreiben', tu, {z: 'stift', d})}`}</div>`;

// ---------- Verlauf ----------
export const verlauf = (l, max = 8) => l.length ? `<ul class="liste verlauf">${l.slice(0, max).map(x => `<li><span class="t">${esc(x.text)}<small>${datKurz(x.zeit)} ${uhr(x.zeit)}${x.wer ? ' · ' + esc(pname(x.wer) || x.wer) : ''}</small></span></li>`).join('')}</ul>` : leer('Noch keine Einträge.');
export const protokollZu = (...ids) => alle('protokoll').filter(p => ids.includes(p.ref)).sort((a, b) => b.zeit.localeCompare(a.zeit));
