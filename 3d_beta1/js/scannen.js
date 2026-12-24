/* Scanner: Kamera, Foto, Handscanner (USB oder Bluetooth, tippt wie eine Tastatur) oder Eingabe von Hand.
   Liest Strichcodes (EAN, Code 128, Code 39, ITF), QR-Codes und Data Matrix. */
import {$, $$, esc, skript, ls} from './kern.js';
import {zeichen, meldung, fenster} from './ui.js';

const ZX = ['EAN13', 'EAN8', 'UPCA', 'UPCE', 'Code128', 'Code39', 'Code93', 'ITF', 'Codabar', 'QRCode', 'DataMatrix'];
const BD = ['ean_13', 'ean_8', 'upc_a', 'upc_e', 'code_128', 'code_39', 'code_93', 'itf', 'codabar', 'qr_code', 'data_matrix'];
let leser = null, ohneEigenen = false;
async function eigenerLeser(){
  if (ohneEigenen || !('BarcodeDetector' in window)) return null;
  try { const f = await BarcodeDetector.getSupportedFormats(); if (!f.includes('data_matrix') || !f.includes('ean_13')) return null; const d = new BarcodeDetector({formats: BD.filter(x => f.includes(x))}), p = document.createElement('canvas'); p.width = p.height = 32; p.getContext('2d').fillRect(0, 0, 8, 8); await d.detect(p);
    return async c => { try { return (await d.detect(c)).map(x => x.rawValue).filter(Boolean); } catch(e) { ohneEigenen = true; leser = null; return []; } }; } catch(e) { ohneEigenen = true; return null; }
}
/** Rückgabe: Funktion (canvas) → [Texte] */
export function holeLeser(){
  if (!leser) { leser = (async () => { const e = await eigenerLeser(); if (e) return e;
    await skript('lib/zxing-reader.js', 'ZXingWASM'); const basis = new URL('lib/', location.href).href; ZXingWASM.prepareZXingModule({overrides: {locateFile: (p, v) => p.endsWith('.wasm') ? basis + 'zxing_reader.wasm' : v + p}, fireImmediately: true});
    return async c => { const r = await ZXingWASM.readBarcodes(c.getContext('2d', {willReadFrequently: true}).getImageData(0, 0, c.width, c.height), {formats: ZX, tryHarder: true, tryRotate: true, tryInvert: false, maxNumberOfSymbols: 4}); return r.filter(x => x.isValid && x.text).map(x => x.text); }; })(); leser.catch(() => { leser = null; }); }
  return leser;
}
/** Sucht Codes in einem Bild (File, Blob, Canvas); probiert das ganze Bild und Ausschnitte */
export async function ausBild(quelle, pruefe = () => true){
  const b = quelle instanceof HTMLCanvasElement ? quelle : await createImageBitmap(quelle), l = await holeLeser(), c = document.createElement('canvas'), x = c.getContext('2d', {willReadFrequently: true});
  const teile = [[0, 0, 1, 1]]; for (const n of [2, 3]) for (let i = 0; i < n; i++) for (let j = 0; j < n; j++) teile.push([j / (n + .5), i / (n + .5), 1.5 / (n + .5), 1.5 / (n + .5)]);
  for (const [fx, fy, fb, fh] of teile) { const w = b.width * fb, h = b.height * fh, k = Math.min(2, 1800 / Math.max(w, h)); c.width = Math.max(1, w * k); c.height = Math.max(1, h * k); x.fillStyle = '#fff'; x.fillRect(0, 0, c.width, c.height); x.drawImage(b, b.width * fx, b.height * fy, w, h, 0, 0, c.width, c.height); const t = (await l(c)).filter(pruefe); if (t.length) return t; }
  return [];
}
/** Liest Codes aus einem PDF: jede Seite (höchstens 6) wird gezeichnet und durchsucht */
export async function ausPdf(datei, pruefe){
  await skript('lib/pdf.min.js', 'pdfjsLib'); pdfjsLib.GlobalWorkerOptions.workerSrc = 'lib/pdf.worker.min.js'; const p = await pdfjsLib.getDocument({data: new Uint8Array(await datei.arrayBuffer()), isEvalSupported: false}).promise;
  for (let i = p.numPages; i >= Math.max(1, p.numPages - 5); i--) { const s = await p.getPage(i), v = s.getViewport({scale: 3}), c = document.createElement('canvas'); c.width = v.width; c.height = v.height; await s.render({canvasContext: c.getContext('2d', {willReadFrequently: true}), viewport: v}).promise; const t = await ausBild(c, pruefe); if (t.length) return t; } return [];
}
const ton = ok => { try { navigator.vibrate && navigator.vibrate(ok ? 50 : [60, 60, 60]); const a = ton.a || (ton.a = new AudioContext()), o = a.createOscillator(), g = a.createGain(); o.frequency.value = ok ? 1320 : 260; g.gain.value = .07; o.connect(g).connect(a.destination); o.start(); o.stop(a.currentTime + (ok ? .09 : .25)); } catch(e) {} };
/** Öffnet den Scanner. beiCode(text) → Text für die Rückmeldung | false (unbekannt, weiter) | undefined (fertig, schliessen) */
export function scanne(o){
  return new Promise(ok => {
    const d = document.createElement('dialog'); d.className = 'scanner'; d.innerHTML = `<video playsinline muted autoplay></video><div class="sucher" aria-hidden="true"></div><header><h2 tabindex="-1" autofocus>${esc(o.titel || 'Code scannen')}</h2><p>${esc(o.hinweis || 'Strichcode oder QR-Code in den Rahmen halten')}</p></header><div class="treffer" role="status" hidden></div><footer><form><input type="text" autocomplete="off" placeholder="Nummer eingeben" aria-label="Nummer eingeben"><button class="k">OK</button></form><div class="reihe"><button type="button" class="k licht" hidden>Licht</button><label class="k">${zeichen('kamera')}<span>Foto</span><input type="file" accept="image/*,application/pdf" hidden></label><button type="button" class="k zu">${o.mehrfach ? 'Fertig' : 'Abbrechen'}</button></div></footer>`;
    document.body.appendChild(d); d.showModal(); const v = $('video', d), tr = $('.treffer', d); let strom = null, an = true, letzter = '', letzteZeit = 0, gelesen = 0;
    const zu = () => { if (!an) return; an = false; if (strom) strom.getTracks().forEach(t => t.stop()); d.close(); d.remove(); ok(gelesen); };
    const zeig = (t, art) => { tr.hidden = !t; tr.textContent = t || ''; tr.className = 'treffer ' + (art || ''); };
    const nimm = async t => { const r = await o.beiCode(t); if (r === undefined) { ton(true); gelesen++; zu(); return; } if (r === false) { ton(false); zeig('Unbekannt: ' + t.slice(0, 40), 'warn'); return; } ton(true); gelesen++; zeig(r, 'gut'); if (!o.mehrfach) setTimeout(zu, 700); };
    d.addEventListener('cancel', ev => { ev.preventDefault(); zu(); }); $('.zu', d).onclick = zu;
    $('form', d).onsubmit = ev => { ev.preventDefault(); const i = $('form input', d), t = i.value.trim(); if (t) { i.value = ''; nimm(t); } };
    $('input[type=file]', d).onchange = async ev => { const f = ev.target.files[0]; ev.target.value = ''; if (!f) return; zeig('Bild wird gelesen …'); try { const t = await (/pdf$/.test(f.type) ? ausPdf(f, o.pruefe) : ausBild(f, o.pruefe)); if (t.length) nimm(t[0]); else zeig('Kein Code gefunden. Bitte näher und schärfer fotografieren.', 'warn'); } catch(e) { zeig('Das Bild lässt sich nicht lesen.', 'warn'); } };
    const c = document.createElement('canvas'), x = c.getContext('2d', {willReadFrequently: true});
    (async () => {
      if (!navigator.mediaDevices || !navigator.mediaDevices.getUserMedia) { zeig('Hier ist keine Kamera verfügbar. Nummer eingeben oder Foto wählen.', 'warn'); return; }
      try { strom = await navigator.mediaDevices.getUserMedia({audio: false, video: {facingMode: {ideal: 'environment'}, width: {ideal: 1280}, height: {ideal: 720}}}); } catch(e) { zeig(e.name === 'NotAllowedError' ? 'Die Kamera ist gesperrt. Bitte im Browser für diese Seite erlauben oder ein Foto wählen.' : 'Keine Kamera gefunden. Nummer eingeben oder Foto wählen.', 'warn'); return; }
      if (!an) { strom.getTracks().forEach(t => t.stop()); return; } v.srcObject = strom; v.play().catch(() => {}); const sp = strom.getVideoTracks()[0], kann = sp.getCapabilities ? sp.getCapabilities() : {};
      if (kann.torch) { const l = $('.licht', d); l.hidden = false; let li = false; l.onclick = () => { li = !li; sp.applyConstraints({advanced: [{torch: li}]}).catch(() => {}); }; }
      if (kann.focusMode && kann.focusMode.includes('continuous')) sp.applyConstraints({advanced: [{focusMode: 'continuous'}]}).catch(() => {});
      let l; try { l = await holeLeser(); } catch(e) { zeig('Der Scanner liess sich nicht laden. Bitte die Nummer eingeben.', 'warn'); return; }
      while (an) { if (v.readyState >= 2 && v.videoWidth) { const w = v.videoWidth, h = v.videoHeight, b = Math.min(w, h * 1.5), hh = Math.min(h, b * .8), k = Math.min(1, 1100 / b); c.width = b * k; c.height = hh * k; x.drawImage(v, (w - b) / 2, (h - hh) / 2, b, hh, 0, 0, c.width, c.height);
          let t = []; try { t = (await l(c)).filter(o.pruefe || (() => true)); } catch(e) {} const j = Date.now(); if (t.length && an && (t[0] !== letzter || j - letzteZeit > 2500)) { letzter = t[0]; letzteZeit = j; await nimm(t[0]); } else if (t.length) letzteZeit = j; }
        await new Promise(r => setTimeout(r, 90)); }
    })();
  });
}
/** Handscanner: schnelle Tastenfolge mit Enter am Schluss, wenn gerade kein Eingabefeld aktiv ist */
let puffer = '', letzteTaste = 0; export const handscanner = {bei: null};
document.addEventListener('keydown', ev => {
  if (ev.ctrlKey || ev.metaKey || ev.altKey) return; const j = Date.now(), feld = ev.target.matches && ev.target.matches('input,textarea,select'); if (feld) { puffer = ''; return; }
  if (ev.key === 'Enter') { if (puffer.length >= 4 && j - letzteTaste < 120 && handscanner.bei) { ev.preventDefault(); ev.stopImmediatePropagation(); const t = puffer; puffer = ''; ton(true); handscanner.bei(t); } puffer = ''; return; }
  if (ev.key.length !== 1) return; puffer = j - letzteTaste < 60 ? puffer + ev.key : ev.key; letzteTaste = j;
}, true);
