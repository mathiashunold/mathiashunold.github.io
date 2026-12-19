/* Rendering (18.12.2026, Wunsch Mathias: «fotorealistisch im Browser», für Kunde/Offerte und Werbung/Flyer).
   Vom Viewer als ../render.js geladen (Knopf «Render», nur /3d-beta/ und /3d-demo/). Rechnet die aktuelle Ansicht mit Pfadverfolgung
   (three-gpu-pathtracer 0.0.23 + three 0.170 als ein Modul in lib/pathtracer.js, MIT) – das Bild wird mit jedem Durchgang ruhiger.
   Farben immer wie «Echt» (Materialien, Farben je Teil, Holz mit Maserung in Laufrichtung, Beize), Glas durchsichtig, Beschläge metallisch.
   Eigener Boden + Studio-Licht (Himmel-Verlauf + grosse Flächenleuchte), Bestand (Gruppe 0) matt hellgrau, ohne Decken und ohne Teile zwischen Kamera und Möbel (template.html bestandFuers). API: Rendering.oeffnen(V3D). */
(function(){
  'use strict';
  const LIB = '../lib/pathtracer.js';
  const FORMATE = {
    bild:'Wie der Bildschirm',
    vorschau:'Vorschau 1280 × 720',
    quer:'Querformat 1920 × 1080',
    hoch:'Hochformat 1080 × 1350',
    gross:'Druck 3000 × 2000'
  };
  let PT = null, ov = null, lauf = null;

  const css = `
#rdov{position:fixed;inset:0;z-index:2147483000;background:#1b1917;color:#f2eee8;display:flex;flex-direction:column;font:14px/1.4 Roboto,system-ui,sans-serif}
#rdov .rd-kopf{display:flex;flex-wrap:wrap;gap:8px;align-items:center;padding:10px 12px;background:#24211e;border-bottom:1px solid #3a352f}
#rdov .rd-titel{font:600 17px Khand,Roboto,sans-serif;letter-spacing:.04em;text-transform:uppercase;margin-right:auto}
#rdov button,#rdov select{font:inherit;min-height:40px;padding:6px 12px;border:1px solid #5a5148;background:#2e2a26;color:#f2eee8;border-radius:0;cursor:pointer}
#rdov button.haupt{background:#8E7861;border-color:#8E7861;color:#fff;font-weight:600}
#rdov button:disabled{opacity:.5;cursor:default}
#rdov .rd-buehne{flex:1;min-height:0;display:flex;align-items:center;justify-content:center;padding:12px;overflow:hidden}
#rdov canvas{max-width:100%;max-height:100%;box-shadow:0 8px 30px rgba(0,0,0,.45);background:#fff}
#rdov .rd-fuss{display:flex;gap:12px;align-items:center;padding:8px 12px;background:#24211e;border-top:1px solid #3a352f;font-size:13px;color:#cfc7bc;flex-wrap:wrap}
#rdov .rd-balken{flex:1;min-width:120px;height:6px;background:#3a352f}
#rdov .rd-balken i{display:block;height:100%;width:0;background:#8E7861;transition:width .3s}
#rdov [hidden]{display:none!important}
#rdov .rd-panel{position:absolute;right:12px;top:64px;z-index:5;width:min(420px,calc(100% - 24px));max-height:calc(100% - 140px);overflow:auto;background:#24211e;border:1px solid #5a5148;padding:14px;box-shadow:0 10px 30px rgba(0,0,0,.5)}
#rdov .rd-panel h3{margin:0 0 8px;font:600 15px Khand,Roboto,sans-serif;letter-spacing:.04em;text-transform:uppercase}
#rdov .rd-panel p{margin:6px 0;color:#cfc7bc;font-size:13px}
#rdov .rd-bilder{display:grid;grid-template-columns:repeat(auto-fill,minmax(120px,1fr));gap:8px;margin-top:8px}
#rdov .rd-bild{background:#1b1917;border:1px solid #3a352f;padding:0;min-height:0;cursor:pointer;color:#cfc7bc;font-size:11px;text-align:left}
#rdov .rd-bild img{display:block;width:100%;aspect-ratio:16/10;object-fit:cover;background:#3a352f}
#rdov .rd-bild span{display:block;padding:4px 6px}
#rdov .rd-zeile{display:flex;gap:8px;flex-wrap:wrap;align-items:center;margin-top:10px}
#rdov .rd-hinweis{position:absolute;inset:0;display:flex;align-items:center;justify-content:center;text-align:center;padding:24px;pointer-events:none}`;

  // ---------- Holz: Bild mit Maserung (x = Laufrichtung, 1 Bild = 1,0 m × 0,5 m), je Farbe einmal ----------
  const HOLZ_M = [1.0, 0.5], holzCache = {};
  function hash(x, y){ const s = Math.sin(x * 127.1 + y * 311.7) * 43758.5453; return s - Math.floor(s); }
  function rausch(x, y){ const xi = Math.floor(x), yi = Math.floor(y), xf = x - xi, yf = y - yi, u = xf*xf*(3-2*xf), v = yf*yf*(3-2*yf);
    const a = hash(xi, yi), b = hash(xi+1, yi), c = hash(xi, yi+1), d = hash(xi+1, yi+1);
    return a + (b - a)*u + (c - a)*v + (a - b - c + d)*u*v; }
  function holzBild(T, farbe){
    if (holzCache[farbe]) return holzCache[farbe];
    const W = 1024, H = 512, cv = document.createElement('canvas'); cv.width = W; cv.height = H;
    const cx = cv.getContext('2d'), img = cx.createImageData(W, H), f = new T.Color(farbe);
    // linear → sRGB-Werte fürs Bild (Textur wird als sRGB gelesen)
    const r0 = f.r, g0 = f.g, b0 = f.b, srgb = c => Math.round(255 * Math.min(1, c <= 0.0031308 ? 12.92*c : 1.055*Math.pow(c, 1/2.4) - 0.055));
    for (let y = 0; y < H; y++) for (let x = 0; x < W; x++){
      // nahtlos: Rauschen auf Kreis abbilden wäre teuer – stattdessen periodisch über cos (gleiche Werte am Rand)
      const X = x / W, Y = y / H;
      const n = rausch(Math.cos(X*2*Math.PI)*1.5 + 10, Y*6)*2.0 + rausch(Math.sin(X*2*Math.PI)*4 + 30, Y*24)*0.6;
      const s = ((Y * 22 + n * 1.6) % 1 + 1) % 1;
      const ring = smooth(0, 0.18, s) * smooth(1, 0.55, s), fein = rausch(X*160, Y*140);
      const streif = rausch(X*3 + 7, Y*90) - 0.5, k = 0.70 + 0.30*ring + 0.08*fein + 0.10*streif, o = (y*W + x)*4;
      img.data[o] = srgb(r0*k); img.data[o+1] = srgb(g0*k); img.data[o+2] = srgb(b0*k); img.data[o+3] = 255;
    }
    cx.putImageData(img, 0, 0);
    const t = new T.CanvasTexture(cv); t.wrapS = t.wrapT = T.RepeatWrapping; t.colorSpace = T.SRGBColorSpace;
    return holzCache[farbe] = t;
  }
  function smooth(a, b, x){ const t = Math.min(1, Math.max(0, (x - a) / (b - a))); return t*t*(3-2*t); }

  // ---------- Geometrie: Teil in Weltkoordinaten, je Dreieck flach; Holz bekommt UV nach Laufrichtung ----------
  function geometrie(T, t){
    const pos = t.g.attributes.position, M = new T.Matrix4().fromArray(t.M.elements);
    const idx = []; for (const g of [t.g, t.gm]) if (g && g.index) for (let k = 0; k < g.index.count; k++) idx.push(g.index.getX(k));
    if (!idx.length) return null;
    const P = new Float32Array(idx.length*3), v = new T.Vector3();
    idx.forEach((j, k)=>{ v.set(pos.getX(j), pos.getY(j), pos.getZ(j)).applyMatrix4(M); P[k*3] = v.x; P[k*3+1] = v.y; P[k*3+2] = v.z; });
    const g = new T.BufferGeometry(); g.setAttribute('position', new T.BufferAttribute(P, 3)); g.computeVertexNormals();
    if (t.holz && t.lauf && t.lauf.ax){
      const ax = new T.Vector3(t.lauf.ax.x, t.lauf.ax.y, t.lauf.ax.z), u = new T.Vector3(t.lauf.u.x, t.lauf.u.y, t.lauf.u.z), n = new T.Vector3(t.lauf.v.x, t.lauf.v.y, t.lauf.v.z);
      const UV = new Float32Array(idx.length*2), a = new T.Vector3(), b = new T.Vector3(), c = new T.Vector3(), nn = new T.Vector3();
      const ver = (t.i * 0.6180339) % 1;   // jedes Teil etwas anders verschoben, damit gleiche Platten nicht gleich aussehen
      for (let k = 0; k < idx.length; k += 3){
        a.fromArray(P, k*3); b.fromArray(P, k*3+3); c.fromArray(P, k*3+6);
        nn.subVectors(b, a).cross(c.clone().sub(a)).normalize();
        const dn = Math.abs(nn.dot(n)), du = Math.abs(nn.dot(u)), da = Math.abs(nn.dot(ax));
        // Fläche → (Lauf, quer); lange Kante → (Lauf, Dicke); Stirnseite → (quer, Dicke)
        const [e1, e2] = dn >= du && dn >= da ? [ax, u] : du >= da ? [ax, n] : [u, n];
        for (let q = 0; q < 3; q++){ const p = [a, b, c][q]; UV[(k+q)*2] = p.dot(e1) / HOLZ_M[0] + ver; UV[(k+q)*2+1] = p.dot(e2) / HOLZ_M[1] + ver * 3; }
      }
      g.setAttribute('uv', new T.BufferAttribute(UV, 2));
    }
    return g;
  }

  // Glanzgrad (Schreiner-Stufen aus dem Auftrag) → Rauheit
  const RAUH = {naturmatt:0.85, stumpfmatt:0.72, matt:0.58, seidenmatt:0.4, seidenglanz:0.26, glanz:0.14, hochglanz:0.05};
  const matCache = {};
  function material(T, t){
    const k = (t.licht ? 'l' + t.licht.k + t.licht.h : t.glas ? 'g' + (t.glasArt || '') : t.k === 'hw' ? 'm' : t.holz ? 'h' : t.stein ? 's' : 'u') + t.farbe + (t.glanz || '');
    if (!matCache[k]){ matCache[k] = materialNeu(T, t); matCache[k].side = T.DoubleSide; if (t.glanz && RAUH[t.glanz] != null && !t.glas && t.k !== 'hw') matCache[k].roughness = RAUH[t.glanz]; }   // CAD+T-Flächen teils verkehrt gedreht (Viewer zeigt auch beide Seiten)
    return matCache[k];
  }
  // LED-Lichtfarbe aus Kelvin (Näherung nach Tanner Helland), Helligkeit je Stufe (19.12., Wunsch Mathias)
  function kelvinRgb(k){ const t = Math.max(1000, Math.min(12000, k)) / 100, c = x => Math.max(0, Math.min(255, x)) / 255;
    const r = t <= 66 ? 255 : 329.698727446 * Math.pow(t - 60, -0.1332047592), g = t <= 66 ? 99.4708025861 * Math.log(t) - 161.1195681661 : 288.1221695283 * Math.pow(t - 60, -0.0755148492),
      b = t >= 66 ? 255 : t <= 19 ? 0 : 138.5177312231 * Math.log(t - 10) - 305.0447927307; return [c(r), c(g), c(b)]; }
  const LICHT_STAERKE = {schwach:3, normal:8, stark:20};
  function materialNeu(T, t){
    if (t.licht){ const [r, g, b] = kelvinRgb(t.licht.k); const c = new T.Color(r, g, b);
      return new T.MeshStandardMaterial({color:c, emissive:c, emissiveIntensity:LICHT_STAERKE[t.licht.h] || 8, roughness:0.5}); }
    if (t.glas){   // Glasarten (19.12.): Spiegel metallisch, satiniert rau, getönt mit Farbe
      const g = t.glasArt || 'klar', GF = {klar:0xd8ebe4, weiss:0xcadcd8, satiniert:0xf2f5f5, grau:0x9ea4a8, bronze:0xb39a82, rauch:0x8a847e};
      if (g === 'spiegel') return new T.MeshStandardMaterial({color:0xe3e7e9, metalness:1, roughness:0.03});
      // Deckkraft statt Lichtbrechung (19.12., Mathias: Glas im lokalen Rendering verspiegelt) – transmission + verkehrt gedrehte CAD+T-Flächen gab Totalreflexion
      const OP = {klar:0.2, weiss:0.45, satiniert:0.7, grau:0.45, bronze:0.45, rauch:0.6};   // sichtbarer (Mathias 19.12.)
      return new T.MeshStandardMaterial({color:GF[g] || GF.klar, transparent:true, opacity:OP[g] != null ? OP[g] : 0.1, depthWrite:false, roughness:g === 'satiniert' ? 0.5 : 0.03, metalness:0.1});
    }
    if (t.k === 'hw') return new T.MeshStandardMaterial({color:t.farbe, metalness:0.75, roughness:0.32});
    if (t.k === 'bst') return new T.MeshStandardMaterial({color:t.farbe, roughness:0.9, metalness:0});   // Bestand (Wände, Boden) matt
    if (t.holz) return new T.MeshStandardMaterial({color:0xffffff, map:holzBild(T, t.farbe), roughness:0.62, metalness:0});
    if (t.stein) return new T.MeshStandardMaterial({color:t.farbe, roughness:0.55, metalness:0});   // Stein: geschliffen, Glanzgrad überschreibt
    return new T.MeshStandardMaterial({color:t.farbe, roughness:0.48, metalness:0});
  }

  function szene(T, V){
    const sc = new T.Scene(), teile = V.renderTeile(), box = new T.Box3(), alle = new T.Box3();
    for (const t of teile){
      const g = geometrie(T, t); if (!g) continue;
      sc.add(new T.Mesh(g, material(T, t)));
      const b = new T.Box3(new T.Vector3(t.box.min.x, t.box.min.y, t.box.min.z), new T.Vector3(t.box.max.x, t.box.max.y, t.box.max.z));
      if (t.k === 'bst') alle.union(b); else box.union(b);   // Licht/Grösse nach dem Möbel, Boden unter allem
    }
    if (box.isEmpty()) return null;
    alle.union(box);
    const gr = box.getSize(new T.Vector3()), mi = box.getCenter(new T.Vector3()), r = Math.max(gr.x, gr.y, gr.z);
    // Boden (hell, matt) knapp unter dem Möbel
    const boden = new T.Mesh(new T.PlaneGeometry(r*400, r*400), new T.MeshStandardMaterial({color:0xe9e5df, roughness:0.92}));
    boden.rotation.x = -Math.PI/2; boden.position.set(mi.x, alle.min.y - 0.0005, mi.z); boden.name = 'boden'; sc.add(boden);
    sc.userData.box = box;
    // Licht: Himmel-Verlauf + grosse weiche Flächenleuchte schräg oben vorne
    const env = new PT.GradientEquirectTexture(); env.topColor.set(0xffffff); env.bottomColor.set(0x8c857c); env.exponent = 1.6; env.update();
    sc.userData.env = env; sc.environment = env; sc.background = new T.Color(0xe9e5df); sc.environmentIntensity = 0.9;
    const L = new T.RectAreaLight(0xfff6ea, 6, r*0.9, r*0.9);
    L.position.set(mi.x + r*0.6, box.max.y + r*1.4, mi.z + r*1.1); L.lookAt(mi); L.name = 'flaeche'; sc.add(L);
    return sc;
  }

  function groesse(V, art){
    const c = V.renderer.domElement, a = c.clientWidth / Math.max(1, c.clientHeight), touch = matchMedia('(pointer: coarse)').matches;
    if (art === 'vorschau') return [1280, 720];
    if (art === 'quer') return [1920, 1080];
    if (art === 'hoch') return [1080, 1350];
    if (art === 'gross') return [3000, 2000];
    const w = touch ? 1200 : 1800; return a >= 1 ? [w, Math.round(w / a)] : [Math.round(w * a), w];
  }

  function aufbauen(){
    if (!document.getElementById('rd-css')){ const st = document.createElement('style'); st.id = 'rd-css'; st.textContent = css; document.head.appendChild(st); }
    ov = document.createElement('div'); ov.id = 'rdov';
    ov.innerHTML = `<div class="rd-kopf"><span class="rd-titel">Rendering</span>
      <select data-rd="format" aria-label="Bildformat">${Object.entries(FORMATE).map(([k, t])=>`<option value="${k}">${t}</option>`).join('')}</select>
      <button data-rd="neu" type="button">Neu rechnen</button>
      <button data-rd="speichern" class="haupt" type="button" disabled>Bild speichern</button>
      <button data-rd="hq" type="button" hidden title="Bild in bester Qualität auf dem Server rechnen (Blender)">Hochqualität …</button>
      <button data-rd="licht" type="button" hidden title="LEDs: Lichtfarbe und Helligkeit">💡 LEDs</button>
      <button data-rd="bilder" type="button" hidden>Bilder</button>
      <button data-rd="zu" type="button" aria-label="Rendering schliessen">Schliessen</button></div>
      <div class="rd-buehne" style="position:relative"><div class="rd-hinweis" data-rd="hinweis">Rendering wird vorbereitet …</div>
        <div class="rd-panel" data-rd="panel" hidden></div></div>
      <div class="rd-fuss"><span data-rd="stand">–</span><span class="rd-balken"><i data-rd="balken"></i></span>
      <span>Ansicht vorher im 3D einrichten (drehen, Teile ausblenden). Je länger, desto ruhiger das Bild.</span><span data-rd="hqstand"></span><span data-rd="gpu" style="opacity:.6"></span></div>`;
    document.body.appendChild(ov);
    return ov;
  }
  const el = k => ov.querySelector(`[data-rd="${k}"]`);

  // Grafikkarte überlastet (18.12., Meldung Mathias «wenn er anfängt zu rechnen, verschwindet das 3D» – weisses Bild): Kontextverlust erkennen,
  // mit weniger Last neu starten (Stufe 1/2: kleinere Kacheln, weniger Lichtsprünge, kleiner rechnen), danach Hinweis auf «Hochqualität».
  let STUFE = 0;
  // Absturz (18.12., Mathias: «Durchgänge null und Browser stürzt ab», Intel Iris Xe/D3D11): vor der Lichtberechnung Merker setzen, nach 3 Durchgängen löschen.
  // Bleibt er stehen (Browser abgestürzt) oder ist es Intel-Grafik über Direct3D → direkt Schnellbild; Knopf «Lichtberechnung trotzdem versuchen».
  const PT_MERK = 'render-pt-start';
  function nurSchnell(rd){
    try { if (localStorage.getItem(PT_MERK)){ localStorage.setItem('render-pt-absturz', '1'); localStorage.removeItem(PT_MERK); }   // gemerkt, bis es einmal klappt
          if (localStorage.getItem('render-pt-absturz')) return 'absturz'; } catch(e){}
    try { const gl = rd.getContext(), x = gl.getExtension('WEBGL_debug_renderer_info'), g = String(x ? gl.getParameter(x.UNMASKED_RENDERER_WEBGL) : gl.getParameter(gl.RENDERER));
      if (/intel/i.test(g) && /direct3d|d3d/i.test(g)) return 'intel'; } catch(e){}
    return '';
  }
  async function starten(V, stufe, erzwingen){
    stoppen(); STUFE = stufe || 0;
    const T = PT.THREE, [w0, h0] = groesse(V, el('format').value), f = [1, 0.75, 0.5][STUFE], w = Math.round(w0 * f), h = Math.round(h0 * f);
    el('hinweis').textContent = 'Modell wird vorbereitet …'; el('hinweis').hidden = false; el('speichern').disabled = true;
    await new Promise(r=>setTimeout(r, 30));
    const sc = szene(T, V); if (!sc){ el('hinweis').textContent = 'Keine sichtbaren Teile.'; return; }
    const rd = new T.WebGLRenderer({antialias:false, preserveDrawingBuffer:true});
    rd.setPixelRatio(1); rd.setSize(w, h, false); rd.toneMapping = T.ACESFilmicToneMapping; rd.toneMappingExposure = 0.88; rd.outputColorSpace = T.SRGBColorSpace;
    const cv = rd.domElement; el('hinweis').parentNode.appendChild(cv);
    const vc = V.camera, cam = new T.PerspectiveCamera(vc.fov, w / h, 0.02, 400);
    cam.position.set(vc.position.x, vc.position.y, vc.position.z); cam.quaternion.set(vc.quaternion.x, vc.quaternion.y, vc.quaternion.z, vc.quaternion.w);
    if (vc.view && vc.view.enabled){ const vw = vc.view; cam.setViewOffset(w, h, vw.offsetX * w / vw.fullWidth, vw.offsetY * h / vw.fullHeight, w, h); }   // gleicher Ausschnitt wie im 3D
    cam.updateMatrixWorld();
    grafikInfo(rd);
    const grund = erzwingen ? '' : nurSchnell(rd);
    if (grund){ const L = lauf = {rd, pt:null, aus:false, t0:performance.now(), grund}; return schnellbild(V, L, sc, cam); }
    try { localStorage.setItem(PT_MERK, String(Date.now())); } catch(e){}
    const pt = new PT.WebGLPathTracer(rd);
    const kach = touchKachel() + STUFE * 2; pt.tiles.set(kach, kach); pt.bounces = [6, 4, 3][STUFE]; pt.filterGlossyFactor = 0.5; pt.minSamples = 1; pt.renderDelay = 0; pt.fadeDuration = 0;
    const L = lauf = {rd, pt, aus:false, t0:performance.now(), erzwingen};
    cv.addEventListener('webglcontextlost', ev => { ev.preventDefault(); L.verloren = true; });
    el('hinweis').textContent = 'Lichtwege werden berechnet …';
    el('balken').style.width = '15%'; await new Promise(r=>setTimeout(r, 60));   // Meldung zeigen, dann rechnen (synchron, ohne Worker: einige Sekunden)
    pt.setScene(sc, cam); el('balken').style.width = '30%';
    if (L.aus) return;
    el('hinweis').hidden = true; el('speichern').disabled = false;
    const ZIEL = 400;
    const schritt = () => {
      if (L.aus) return;
      if (L.verloren || rd.getContext().isContextLost()) return verloren(V, L);
      pt.renderSample();
      const n = Math.floor(pt.samples), s = Math.round((performance.now() - L.t0) / 1000);
      if (n >= 3 && !L.ok){ L.ok = true; try { localStorage.removeItem(PT_MERK); localStorage.removeItem('render-pt-absturz'); } catch(e){} }
      if (!L.geprueft && n >= 8){ L.geprueft = true; if (istWeiss(rd)) return schnellbild(V, L, sc, cam); }
      el('stand').textContent = `Durchgänge ${n} · ${s} s` + (n >= ZIEL ? ' · fertig' : '');
      el('balken').style.width = (30 + Math.min(70, n / ZIEL * 70)) + '%';
      if (n < ZIEL) L.raf = requestAnimationFrame(schritt);
    };
    L.raf = requestAnimationFrame(schritt);
  }
  // Intel Iris Xe + Chrome/Direct3D (18.12., Mathias): der Pfadverfolger liefert ein ganz weisses Bild, ohne Abbruch. Erkennen (fast alle Pixel weiss –
  // der Hintergrund ist beige, ein gültiges Bild ist nie ganz weiss) und auf ein normal gerechnetes «Schnellbild» mit weichen Schatten ausweichen.
  function istWeiss(rd){
    try { if (localStorage.getItem('render-test-weiss') === '1') return true; } catch(e){}
    try { const gl = rd.getContext(); rd.setRenderTarget(null); const W = gl.drawingBufferWidth, H = gl.drawingBufferHeight, px = new Uint8Array(4); let weiss = 0, n = 0;
      for (let i = 1; i < 10; i++) for (let j = 1; j < 10; j++){ gl.readPixels(Math.floor(W * i / 10), Math.floor(H * j / 10), 1, 1, gl.RGBA, gl.UNSIGNED_BYTE, px); n++; if (Math.min(px[0], px[1], px[2]) >= 250) weiss++; }
      return weiss >= n * 0.95;
    } catch(e){ return false; }
  }
  function schnellbild(V, L, sc, cam){
    const T = PT.THREE, rd = L.rd; L.aus = true; cancelAnimationFrame(L.raf); try { L.pt && L.pt.dispose(); } catch(e){}
    try { localStorage.removeItem(PT_MERK); } catch(e){}
    const h = el('hinweis'); h.hidden = false; h.textContent = (L.grund === 'absturz' ? 'Beim letzten Mal ist der Browser bei der Lichtberechnung abgestürzt' : 'Diese Grafikkarte kann die Lichtberechnung nicht') + ' – es wird ein Schnellbild gerechnet …';
    setTimeout(() => {
      try {
        const box = sc.userData.box, mi = box.getCenter(new T.Vector3()), gr = box.getSize(new T.Vector3()), r = Math.max(gr.x, gr.y, gr.z);
        const fl = sc.getObjectByName('flaeche'); if (fl) sc.remove(fl);
        if (sc.userData.env){ const pm = new T.PMREMGenerator(rd); sc.environment = pm.fromEquirectangular(sc.userData.env).texture; pm.dispose(); }
        sc.environmentIntensity = 0.75;
        rd.shadowMap.enabled = true; rd.shadowMap.type = T.VSMShadowMap;
        const d = new T.DirectionalLight(0xfff6ea, 2.2); d.position.set(mi.x + r * 0.6, box.max.y + r * 1.4, mi.z + r * 1.1); d.target.position.copy(mi);
        d.castShadow = true; d.shadow.mapSize.set(2048, 2048); d.shadow.radius = 14; d.shadow.blurSamples = 24; d.shadow.bias = -0.0004; d.shadow.normalBias = 0.01;
        const c = d.shadow.camera; c.left = c.bottom = -r * 0.8; c.right = c.top = r * 0.8; c.near = 0.1; c.far = r * 5; sc.add(d, d.target);
        sc.traverse(o => { if (o.isMesh){ o.castShadow = o.name !== 'boden'; o.receiveShadow = true; } });
        rd.render(sc, cam);
        h.hidden = true; el('speichern').disabled = false;
        el('stand').textContent = 'Schnellbild (ohne Lichtberechnung) – für beste Qualität «Hochqualität …» verwenden'; el('balken').style.width = '100%';
        if (L.grund){ const b = document.createElement('button'); b.type = 'button'; b.dataset.rd = 'pttrotzdem'; b.textContent = 'Lichtberechnung trotzdem versuchen';
          b.style.cssText = 'margin-left:8px;font:inherit;font-size:12px;padding:2px 8px;cursor:pointer';
          b.onclick = () => { if (confirm('Auf diesem Gerät kann der Browser dabei abstürzen. Trotzdem versuchen?')) starten(V, 0, true).catch(e => { h.hidden = false; h.textContent = 'Fehler: ' + e.message; }); };
          el('stand').appendChild(b); }
      } catch(e){ h.textContent = 'Auch das Schnellbild ging nicht (' + e.message + '). Bitte «Hochqualität …» verwenden.'; }
    }, 50);
  }
  function verloren(V, L){
    L.aus = true; cancelAnimationFrame(L.raf);
    const h = el('hinweis'); h.hidden = false; el('speichern').disabled = true;
    if (STUFE < 2){ h.textContent = 'Die Grafikkarte hat das Rechnen abgebrochen (zu viel Last). Neustart mit weniger Last …';
      setTimeout(() => { if (ov) starten(V, STUFE + 1, L.erzwingen).catch(e => { h.textContent = 'Fehler: ' + e.message; }); }, 1200); return; }
    h.textContent = 'Dieses Gerät schafft das Rendering im Browser nicht. Bitte «Hochqualität …» verwenden – das rechnet der Server.';
  }
  function grafikInfo(rd){
    try { const gl = rd.getContext(), x = gl.getExtension('WEBGL_debug_renderer_info');
      const g = x ? gl.getParameter(x.UNMASKED_RENDERER_WEBGL) : gl.getParameter(gl.RENDERER);
      const z = ov && ov.querySelector('[data-rd="gpu"]'); if (z) z.textContent = 'Grafik: ' + String(g).replace(/\s*\(0x[0-9a-f]+\)/gi, '').slice(0, 80) + (STUFE ? ' · Stufe ' + (STUFE + 1) : '');
    } catch(e){}
  }
  function touchKachel(){ return matchMedia('(pointer: coarse)').matches ? 3 : 2; }
  function stoppen(){
    if (!lauf) return; lauf.aus = true; cancelAnimationFrame(lauf.raf);
    try { localStorage.removeItem(PT_MERK); } catch(e){}   // normal beendet (Schliessen/Neu) = kein Absturz
    try { lauf.pt.dispose(); } catch(e){} try { lauf.rd.dispose(); lauf.rd.forceContextLoss(); } catch(e){}
    if (lauf.rd.domElement.parentNode) lauf.rd.domElement.remove(); lauf = null;
  }
  function speichern(V){
    if (!lauf) return;
    const name = 'Rendering-' + String(V.AUFTRAG || 'Ansicht').replace(/[^\w-]+/g, '_') + '.png';
    lauf.rd.domElement.toBlob(b => { if (!b) return; const a = document.createElement('a'); a.href = URL.createObjectURL(b); a.download = name; document.body.appendChild(a); a.click();
      setTimeout(()=>{ URL.revokeObjectURL(a.href); a.remove(); }, 2000); }, 'image/png');
  }
  function schliessen(V){ clearTimeout(warteT); stoppen(); if (ov){ ov.remove(); ov = null; } V.setPause(false); }

  async function oeffnen(V){
    if (ov) return;
    aufbauen(); V.setPause(true);
    el('zu').onclick = () => schliessen(V);
    el('neu').onclick = () => starten(V).catch(fehler);
    el('format').onchange = () => starten(V).catch(fehler);
    el('speichern').onclick = () => speichern(V);
    el('hq').hidden = !freigeschaltet(); el('hq').onclick = () => hqPanel(V);
    el('bilder').onclick = () => bilderPanel();
    const leds = V.renderTeile().filter(t => t.licht).length;
    el('licht').hidden = !leds || !V.licht; el('licht').textContent = '💡 LEDs (' + leds + ')'; el('licht').onclick = () => lichtPanel(V, leds);
    bilderKnopf(); if (laeuft()) warten(fussInfo);
    const fehler = e => { console.error(e); if (ov){ el('hinweis').hidden = false; el('hinweis').textContent = 'Das Rendering ist auf diesem Gerät nicht möglich (' + (e && e.message || e) + ').'; } };
    try { if (!PT) PT = await import(new URL(LIB, document.baseURI).href); await starten(V); } catch(e){ fehler(e); }
  }
  // ---------- LEDs (19.12.): Lichtfarbe (Standard 3000 K) und Helligkeit je Auftrag ----------
  function lichtPanel(V, n){
    const e = V.licht.einst(), KS = [2200, 2700, 3000, 3500, 4000, 5000, 6500];
    const p = panel(`<h3>LEDs (${n} Teile)</h3><p>Leuchten im Rendering (Browser und Hochqualität). Welche Teile leuchten: im 3D Teil antippen → «💡 Leuchtet».</p>
      <div class="rd-zeile"><label>Lichtfarbe <select data-rd="lk">${KS.map(k => `<option value="${k}" ${k === e.k ? 'selected' : ''}>${k} K${k === 2700 ? ' (warmweiss)' : k === 3000 ? ' (Standard)' : k === 4000 ? ' (neutralweiss)' : k === 6500 ? ' (tageslicht)' : ''}</option>`).join('')}${KS.includes(e.k) ? '' : `<option value="${e.k}" selected>${e.k} K</option>`}</select></label>
        <label>oder Kelvin <input data-rd="lkf" type="number" min="1500" max="10000" step="100" value="${e.k}" style="width:90px"></label></div>
      <div class="rd-zeile"><label>Helligkeit <select data-rd="lh">${['schwach', 'normal', 'stark'].map(h => `<option value="${h}" ${h === e.h ? 'selected' : ''}>${h}</option>`).join('')}</select></label></div>
      <div class="rd-zeile"><button type="button" class="haupt" data-rd="lok">Übernehmen</button><button type="button" data-rd="pzu">Abbrechen</button></div>
      <p data-rd="linfo">${V.licht.darf() ? 'Gilt für den ganzen Auftrag (für alle gespeichert).' : 'Nur Projektleitung kann die Lichtfarbe für alle speichern.'}</p>`);
    const sel = p.querySelector('[data-rd="lk"]'), frei = p.querySelector('[data-rd="lkf"]');
    sel.onchange = () => { frei.value = sel.value; };
    p.querySelector('[data-rd="lok"]').onclick = async () => {
      const k = Math.max(1500, Math.min(10000, Math.round(Number(frei.value) || 3000))), h = p.querySelector('[data-rd="lh"]').value;
      if (V.licht.darf()) await V.licht.speichern({k, h}); else { p.querySelector('[data-rd="linfo"]').textContent = 'Keine Berechtigung – nicht gespeichert.'; return; }
      p.hidden = true; starten(V).catch(() => {});
    };
    p.querySelector('[data-rd="pzu"]').onclick = () => panel('');
  }
  // ---------- Hochqualität: Blender auf dem Server (18.12., Wunsch Mathias «Blender einbauen») ----------
  // Szene (sichtbare Teile mit Echt-Farben, Holzart, Beize, Glanzgrad, Kamera) gzip → Branch render/<schlüssel>-<zeit> (Demo: demo-render/…, Baum von beta)
  // → Workflow «Rendering (Blender)» → ./renders.json + ./renders/<id>.json (PNG) neben dieser 3D-Ansicht, verschlüsselt mit dem Werkstatt-Passwort.
  const ORT = (location.pathname.match(/\/(3d(?:-beta|-demo)?)\/([^/]+)\/?/) || []);
  const BEREICH = ORT[1] || '', ORDNER = ORT[2] || '', DEMO = BEREICH === '3d-demo';
  const ls = k => { try { return localStorage.getItem(k) || ''; } catch(e){ return ''; } };
  const lsSet = (k, v) => { try { v == null ? localStorage.removeItem(k) : localStorage.setItem(k, v); } catch(e){} };
  const freigeschaltet = () => !!(ls('upload-schluessel') && ls('planung-repo') && BEREICH && ORDNER);
  const LAUF_KEY = 'render-laeuft-' + ORDNER;
  async function entschl(P){
    const u8 = b => Uint8Array.from(atob(b), c => c.charCodeAt(0));
    const base = await crypto.subtle.importKey('raw', new TextEncoder().encode(ls('ansicht-pw')), 'PBKDF2', false, ['deriveKey']);
    const key = await crypto.subtle.deriveKey({name:'PBKDF2', salt:u8(P.s), iterations:P.n, hash:'SHA-256'}, base, {name:'AES-GCM', length:256}, false, ['decrypt']);
    const packed = await crypto.subtle.decrypt({name:'AES-GCM', iv:u8(P.i)}, key, u8(P.c));
    return new Response(new Blob([packed]).stream().pipeThrough(new DecompressionStream('deflate-raw'))).arrayBuffer();
  }
  async function bilderListe(){
    try { const r = await fetch('renders.json?t=' + Date.now(), {cache:'no-store'}); if (!r.ok) return [];
      return JSON.parse(new TextDecoder().decode(await entschl(await r.json()))) || []; } catch(e){ return []; }
  }
  function szeneJson(V, w, h, profil){
    const T = V.THREE, v = new T.Vector3(), teile = [];
    for (const t of V.renderTeile()){
      const V3 = [], I = [], indizes = new Map();
      for (const g of [t.g, t.gm]){
        if (!g || !g.index) continue;
        const pos = g.attributes.position;
        for (let k = 0; k < g.index.count; k++){
          const j = g.index.getX(k);
          v.set(pos.getX(j), pos.getY(j), pos.getZ(j)).applyMatrix4(t.M);
          const P = [Math.round(v.x * 10000), Math.round(v.y * 10000), Math.round(v.z * 10000)];
          const key = P.join(',');
          let index = indizes.get(key);
          if (index === undefined){ index = V3.length / 3; indizes.set(key, index); V3.push(...P); }
          I.push(index);
        }
      }
      if (!I.length) continue;
      const L = t.lauf && t.lauf.ax ? {ax:t.lauf.ax.toArray(), u:t.lauf.u.toArray(), v:t.lauf.v.toArray()} : null;
      teile.push({i:t.i, k:t.k, farbe:t.farbe, holz:!!t.holz, hart:t.hart || '', beize:t.beize || '', stein:t.stein || '', glas:!!t.glas, glasArt:t.glas ? (t.glasArt || 'klar') : '', licht:t.licht || null, glanz:t.glanz || '', textur:t.textur || '', lauf:L, V:V3, I});
    }
    const c = V.camera, vw = c.view && c.view.enabled ? c.view : null;
    return JSON.stringify({v:2, w, h, profil:profil || 'bild', cam:{pos:c.position.toArray(), q:c.quaternion.toArray(), fov:c.fov, offY: vw ? vw.offsetY / vw.fullHeight : 0}, teile});
  }
  async function gzip(text){ return new Uint8Array(await new Response(new Blob([text]).stream().pipeThrough(new CompressionStream('gzip'))).arrayBuffer()); }
  function b64(u8){ let s = ''; for (let i = 0; i < u8.length; i += 0x8000) s += String.fromCharCode.apply(null, u8.subarray(i, i + 0x8000)); return btoa(s); }
  async function gh(pfad, opt){
    const r = await fetch('https://api.github.com/repos/' + ls('planung-repo') + pfad, Object.assign({}, opt, {headers:{Authorization:'Bearer ' + ls('upload-schluessel'), Accept:'application/vnd.github+json', 'Content-Type':'application/json'}}));
    if (!r.ok) throw new Error('GitHub ' + r.status + ' bei ' + pfad.split('?')[0]);
    return r.status === 204 ? null : r.json();
  }
  async function hqSenden(V, w, h, samples, info){
    const id = Array.from(crypto.getRandomValues(new Uint8Array(8)), b => b.toString(16).padStart(2, '0')).join('');
    const profil = el('format').value || 'bild';
    info('Szene wird zusammengestellt …');
    await new Promise(r => setTimeout(r, 30));
    const gz = await gzip(szeneJson(V, w, h, profil));
    info(`Wird hochgeladen (${Math.round(gz.length / 1e5) / 10} MB) …`);
    const zeit = new Date().toISOString(), von = ls('beta-name') || ls('protokoll-wer') || '';
    const auftrag = {schluessel:ORDNER, bereich:BEREICH, id, w, h, samples, von, zeit, format:profil, profil};
    const ref = await gh('/git/ref/heads/beta'), basis = await gh('/git/commits/' + ref.object.sha);
    const blob = async (inhalt, art) => (await gh('/git/blobs', {method:'POST', body:JSON.stringify({content:inhalt, encoding:art})})).sha;
    const s1 = await blob(b64(gz), 'base64'), s2 = await blob(JSON.stringify(auftrag), 'utf-8');
    const baum = await gh('/git/trees', {method:'POST', body:JSON.stringify({base_tree:basis.tree.sha, tree:[
      {path:'render_upload/szene.json.gz', mode:'100644', type:'blob', sha:s1}, {path:'render_upload/auftrag.json', mode:'100644', type:'blob', sha:s2}]})});
    const commit = await gh('/git/commits', {method:'POST', body:JSON.stringify({message:'Rendering ' + ORDNER + (von ? ' · von ' + von : ''), tree:baum.sha, parents:[ref.object.sha]})});
    const branch = (DEMO ? 'demo-render/' : 'render/') + ORDNER + '-' + Date.now();
    await gh('/git/refs', {method:'POST', body:JSON.stringify({ref:'refs/heads/' + branch, sha:commit.sha})});
    lsSet(LAUF_KEY, JSON.stringify({id, branch, zeit:Date.now(), status:'wartet'}));
    return id;
  }
  let warteT = null;
  async function warten(info){
    clearTimeout(warteT);
    const L = (() => { try { return JSON.parse(ls(LAUF_KEY) || 'null'); } catch(e){ return null; } })(); if (!L) return;
    const min = Math.round((Date.now() - L.zeit) / 60000);
    const status = (z) => { L.status = z; lsSet(LAUF_KEY, JSON.stringify(L)); };
    info(`Wird auf dem Server gerechnet … (${min} Min., meist 4–8 Min.). Du kannst das Fenster schliessen – das Bild kommt trotzdem.`);
    bilderKnopf();
    if ((await bilderListe()).some(x => x.id === L.id)){ lsSet(LAUF_KEY, null); info('Fertig – das Bild ist unter «Bilder».', true); bilderKnopf(); return; }
    if (Date.now() - L.zeit > 40 * 60000){ status('fehler'); L.fehler = 'Keine Antwort vom Server (über 40 Min.)'; lsSet(LAUF_KEY, JSON.stringify(L)); info(L.fehler + '. Bitte nochmals versuchen.', true); return; }
    try { const r = await gh('/actions/runs?per_page=3&branch=' + encodeURIComponent(L.branch));
      const lauf = (r.workflow_runs || [])[0];
      if (lauf && lauf.status === 'in_progress'){ status('rechnet'); info(`Server rechnet … (${min} Min.). ${lauf.html_url ? 'Laufdetails im Browser möglich.' : ''}`); }
      if (lauf && lauf.status === 'completed' && lauf.conclusion !== 'success'){
        status('fehler'); L.fehler = 'Das Rechnen auf dem Server ist fehlgeschlagen'; L.fehlerUrl = lauf.html_url || '';
        lsSet(LAUF_KEY, JSON.stringify(L));
        info(L.fehler + '. Bitte nochmals versuchen.', true);
        return;
      }
    } catch(e){}
    info(`Wird auf dem Server gerechnet … (${min} Min., meist 4–8 Min.). Du kannst das Fenster schliessen – das Bild kommt trotzdem.`);
    warteT = setTimeout(() => warten(info), 15000);
  }
  const laeuft = () => { try { return JSON.parse(ls(LAUF_KEY) || 'null'); } catch(e){ return null; } };
  async function bilderKnopf(){
    if (!ov) return; const n = (await bilderListe()).length, L = laeuft();
    if (!ov) return; const b = el('bilder'); b.hidden = !n && !L; b.textContent = 'Bilder (' + n + ')' + (L ? ' · 1 läuft' : '');
    const p = el('panel'); if (p && !p.hidden && p.dataset.art === 'bilder') bilderPanel();   // offene Liste nachführen
  }
  // Statuszeile unten (auch wenn das Hochqualitäts-Fenster zu ist)
  const fussInfo = (t, ende) => { const z = ov && ov.querySelector('[data-rd="hqstand"]'); if (z) z.textContent = t; const i = ov && ov.querySelector('[data-rd="hqinfo"]'); if (i) i.textContent = t; if (ende) bilderKnopf(); };
  function panel(html, art){ const p = el('panel'); p.innerHTML = html; p.hidden = !html; p.dataset.art = art || ''; return p; }
  function hqPanel(V){
    const [w0, h0] = groesse(V, el('format').value), f = 1920 / Math.max(w0, h0) > 1 && el('format').value === 'bild' ? 1920 / Math.max(w0, h0) : 1;
    const w = Math.round(w0 * f), h = Math.round(h0 * f);
    const p = panel(`<h3>Hochqualität (Blender)</h3>
      <p>Die aktuelle Ansicht wird auf dem Server mit Blender gerechnet: echte Holzbilder, Glanzgrad, abgerundete Kanten, ohne Rauschen.</p>
      <p>Format: <b>${w} × ${h}</b> (oben wählbar)</p>
      <div class="rd-zeile"><label>Qualität <select data-rd="hqq"><option value="64">Schnell</option><option value="128" selected>Standard</option><option value="256">Sehr hoch (länger)</option></select></label></div>
      <div class="rd-zeile"><button type="button" class="haupt" data-rd="hqlos">Rechnen lassen</button><button type="button" data-rd="pzu">Abbrechen</button></div>
      <p data-rd="hqinfo"></p>`);
    const info = (t, ende) => { fussInfo(t, ende); if (ende){ const b = p.querySelector('[data-rd="hqlos"]'); if (b) b.disabled = false; } };
    p.querySelector('[data-rd="pzu"]').onclick = () => panel('');
    p.querySelector('[data-rd="hqlos"]').onclick = async ev => {
      ev.target.disabled = true;
      try { await hqSenden(V, w, h, +p.querySelector('[data-rd="hqq"]').value, info); warten(info); }
      catch(e){ info('Senden fehlgeschlagen: ' + e.message, true); }
    };
    const lauf = laeuft();
    if (lauf){
      const b = p.querySelector('[data-rd="hqlos"]');
      if (lauf.status === 'fehler'){
        b.disabled = false; b.textContent = 'Erneut versuchen';
        const log = lauf.fehlerUrl ? ` <a href="${lauf.fehlerUrl}" target="_blank" rel="noopener">Fehlerdetails</a>` : '';
        info((lauf.fehler || 'Das Rechnen ist fehlgeschlagen') + '.' + log, true);
      }else{
        b.disabled = true; warten(info);
      }
    }
  }
  async function bilderPanel(){
    const l = await bilderListe(); if (!ov) return;
    const L = laeuft(), lk = L ? `<div class="rd-bild" style="cursor:default"><img alt="" style="opacity:.3"><span>Wird gerechnet … seit ${Math.max(0, Math.round((Date.now() - L.zeit) / 60000))} Min.</span></div>` : '';
    const p = panel(`<h3>Bilder (Blender)</h3><p>Antippen = herunterladen (PNG).${L ? ' Das laufende Bild erscheint hier von selbst.' : ''}</p><div class="rd-bilder">${lk}${l.map(x => {
      const details = [x.w + '×' + x.h, x.samples ? 'max. ' + x.samples + ' Samples' : '', x.dauer_s ? Math.round(x.dauer_s / 60) + ' Min.' : '', x.profil || x.format || ''].filter(Boolean).join(' · ');
      return `<button type="button" class="rd-bild" data-bild="${String(x.id).replace(/[^0-9a-f]/g, '')}"><img alt=""><span>${new Date(x.zeit || Date.now()).toLocaleString('de-CH', {day:'2-digit', month:'2-digit', hour:'2-digit', minute:'2-digit'})} · ${details}</span></button>`;
    }).join('')}</div>
      <div class="rd-zeile"><button type="button" data-rd="pzu">Schliessen</button></div>`, 'bilder');
    p.querySelector('[data-rd="pzu"]').onclick = () => panel('');
    for (const b of p.querySelectorAll('[data-bild]')){
      fetch('renders/' + b.dataset.bild + '-k.json', {cache:'no-store'}).then(r => r.json()).then(entschl).then(buf => { b.querySelector('img').src = URL.createObjectURL(new Blob([buf], {type:'image/jpeg'})); }).catch(() => {});
      b.onclick = async () => { const sp = b.querySelector('span'), alt = sp.textContent; sp.textContent = 'wird geladen …';
        try { const buf = await entschl(await (await fetch('renders/' + b.dataset.bild + '.json', {cache:'no-store'})).json());
          const a = document.createElement('a'); a.href = URL.createObjectURL(new Blob([buf], {type:'image/png'}));
          a.download = 'Rendering-' + ORDNER + '-' + b.dataset.bild.slice(0, 6) + '.png'; document.body.appendChild(a); a.click(); setTimeout(() => { URL.revokeObjectURL(a.href); a.remove(); }, 3000);
        } catch(e){ alert('Bild konnte nicht geladen werden.'); }
        sp.textContent = alt; };
    }
  }
  window.Rendering = { oeffnen, schliessen, offen: () => !!ov };
})();
