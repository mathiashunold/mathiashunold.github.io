/* Rendering (18.12.2026, Wunsch Mathias: «fotorealistisch im Browser», für Kunde/Offerte und Werbung/Flyer).
   Vom Viewer als ../render.js geladen (Knopf «Render», nur /3d-beta/ und /3d-demo/). Rechnet die aktuelle Ansicht mit Pfadverfolgung
   (three-gpu-pathtracer 0.0.23 + three 0.170 als ein Modul in lib/pathtracer.js, MIT) – das Bild wird mit jedem Durchgang ruhiger.
   Farben immer wie «Echt» (Materialien, Farben je Teil, Holz mit Maserung in Laufrichtung, Beize), Glas durchsichtig, Beschläge metallisch.
   Eigener Boden + Studio-Licht (Himmel-Verlauf + grosse Flächenleuchte), Bestand (Wände) weggelassen. API: Rendering.oeffnen(V3D). */
(function(){
  'use strict';
  const LIB = '../lib/pathtracer.js';
  const FORMATE = { bild:'Wie der Bildschirm', quer:'Querformat 1920 × 1080', hoch:'Hochformat 1080 × 1350', gross:'Gross 3000 × 2000' };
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
    const k = (t.glas ? 'g' : t.k === 'hw' ? 'm' : t.holz ? 'h' : 'u') + t.farbe + (t.glanz || '');
    if (!matCache[k]){ matCache[k] = materialNeu(T, t); matCache[k].side = T.DoubleSide; if (t.glanz && RAUH[t.glanz] != null && !t.glas && t.k !== 'hw') matCache[k].roughness = RAUH[t.glanz]; }   // CAD+T-Flächen teils verkehrt gedreht (Viewer zeigt auch beide Seiten)
    return matCache[k];
  }
  function materialNeu(T, t){
    if (t.glas) return new T.MeshPhysicalMaterial({color:0xeaf4fb, transmission:1, roughness:0.04, ior:1.5, thickness:0.006, metalness:0});
    if (t.k === 'hw') return new T.MeshStandardMaterial({color:t.farbe, metalness:0.75, roughness:0.32});
    if (t.holz) return new T.MeshStandardMaterial({color:0xffffff, map:holzBild(T, t.farbe), roughness:0.62, metalness:0});
    return new T.MeshStandardMaterial({color:t.farbe, roughness:0.48, metalness:0});
  }

  function szene(T, V){
    const sc = new T.Scene(), teile = V.renderTeile(), box = new T.Box3();
    for (const t of teile){
      const g = geometrie(T, t); if (!g) continue;
      sc.add(new T.Mesh(g, material(T, t)));
      box.union(new T.Box3(new T.Vector3(t.box.min.x, t.box.min.y, t.box.min.z), new T.Vector3(t.box.max.x, t.box.max.y, t.box.max.z)));
    }
    if (box.isEmpty()) return null;
    const gr = box.getSize(new T.Vector3()), mi = box.getCenter(new T.Vector3()), r = Math.max(gr.x, gr.y, gr.z);
    // Boden (hell, matt) knapp unter dem Möbel
    const boden = new T.Mesh(new T.PlaneGeometry(r*400, r*400), new T.MeshStandardMaterial({color:0xe9e5df, roughness:0.92}));
    boden.rotation.x = -Math.PI/2; boden.position.set(mi.x, box.min.y - 0.0005, mi.z); sc.add(boden);
    // Licht: Himmel-Verlauf + grosse weiche Flächenleuchte schräg oben vorne
    const env = new PT.GradientEquirectTexture(); env.topColor.set(0xffffff); env.bottomColor.set(0x8c857c); env.exponent = 1.6; env.update();
    sc.environment = env; sc.background = new T.Color(0xe9e5df); sc.environmentIntensity = 0.9;
    const L = new T.RectAreaLight(0xfff6ea, 6, r*0.9, r*0.9);
    L.position.set(mi.x + r*0.6, box.max.y + r*1.4, mi.z + r*1.1); L.lookAt(mi); sc.add(L);
    return sc;
  }

  function groesse(V, art){
    const c = V.renderer.domElement, a = c.clientWidth / Math.max(1, c.clientHeight), touch = matchMedia('(pointer: coarse)').matches;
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
      <button data-rd="zu" type="button" aria-label="Rendering schliessen">Schliessen</button></div>
      <div class="rd-buehne" style="position:relative"><div class="rd-hinweis" data-rd="hinweis">Rendering wird vorbereitet …</div></div>
      <div class="rd-fuss"><span data-rd="stand">–</span><span class="rd-balken"><i data-rd="balken"></i></span>
      <span>Ansicht vorher im 3D einrichten (drehen, Teile ausblenden). Je länger, desto ruhiger das Bild.</span></div>`;
    document.body.appendChild(ov);
    return ov;
  }
  const el = k => ov.querySelector(`[data-rd="${k}"]`);

  async function starten(V){
    stoppen();
    const T = PT.THREE, [w, h] = groesse(V, el('format').value);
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
    const pt = new PT.WebGLPathTracer(rd);
    pt.tiles.set(touchKachel(), touchKachel()); pt.bounces = 6; pt.filterGlossyFactor = 0.5; pt.minSamples = 1; pt.renderDelay = 0; pt.fadeDuration = 0;
    const L = lauf = {rd, pt, aus:false, t0:performance.now()};
    el('hinweis').textContent = 'Lichtwege werden berechnet …';
    el('balken').style.width = '15%'; await new Promise(r=>setTimeout(r, 60));   // Meldung zeigen, dann rechnen (synchron, ohne Worker: einige Sekunden)
    pt.setScene(sc, cam); el('balken').style.width = '30%';
    if (L.aus) return;
    el('hinweis').hidden = true; el('speichern').disabled = false;
    const ZIEL = 400;
    const schritt = () => {
      if (L.aus) return;
      pt.renderSample();
      const n = Math.floor(pt.samples), s = Math.round((performance.now() - L.t0) / 1000);
      el('stand').textContent = `Durchgänge ${n} · ${s} s` + (n >= ZIEL ? ' · fertig' : '');
      el('balken').style.width = (30 + Math.min(70, n / ZIEL * 70)) + '%';
      if (n < ZIEL) L.raf = requestAnimationFrame(schritt);
    };
    L.raf = requestAnimationFrame(schritt);
  }
  function touchKachel(){ return matchMedia('(pointer: coarse)').matches ? 3 : 2; }
  function stoppen(){
    if (!lauf) return; lauf.aus = true; cancelAnimationFrame(lauf.raf);
    try { lauf.pt.dispose(); } catch(e){} try { lauf.rd.dispose(); lauf.rd.forceContextLoss(); } catch(e){}
    if (lauf.rd.domElement.parentNode) lauf.rd.domElement.remove(); lauf = null;
  }
  function speichern(V){
    if (!lauf) return;
    const name = 'Rendering-' + String(V.AUFTRAG || 'Ansicht').replace(/[^\w-]+/g, '_') + '.png';
    lauf.rd.domElement.toBlob(b => { if (!b) return; const a = document.createElement('a'); a.href = URL.createObjectURL(b); a.download = name; document.body.appendChild(a); a.click();
      setTimeout(()=>{ URL.revokeObjectURL(a.href); a.remove(); }, 2000); }, 'image/png');
  }
  function schliessen(V){ stoppen(); if (ov){ ov.remove(); ov = null; } V.setPause(false); }

  async function oeffnen(V){
    if (ov) return;
    aufbauen(); V.setPause(true);
    el('zu').onclick = () => schliessen(V);
    el('neu').onclick = () => starten(V).catch(fehler);
    el('format').onchange = () => starten(V).catch(fehler);
    el('speichern').onclick = () => speichern(V);
    const fehler = e => { console.error(e); if (ov){ el('hinweis').hidden = false; el('hinweis').textContent = 'Das Rendering ist auf diesem Gerät nicht möglich (' + (e && e.message || e) + ').'; } };
    try { if (!PT) PT = await import(new URL(LIB, document.baseURI).href); await starten(V); } catch(e){ fehler(e); }
  }
  window.Rendering = { oeffnen, schliessen, offen: () => !!ov };
})();
