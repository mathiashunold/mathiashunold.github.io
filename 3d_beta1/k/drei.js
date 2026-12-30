/* 3D-Ansicht für den Kunden: drehen, Teile antippen, Fronten ausblenden, eine Stelle für einen Wunsch markieren, freigeben.
   Gezeichnet wird nur, wenn sich etwas bewegt. */
import {esc} from '../js/kern.js';
import {zeichen} from '../js/zeichen.js';
import {aussehen} from '../js/ki3d.js';

const HOLZ = `
uniform vec3 uAx; uniform vec3 uU; uniform vec3 uV; varying vec3 vWP;
float hHash(vec3 p){ return fract(sin(dot(p, vec3(12.9898, 78.233, 37.719))) * 43758.5453); }
float hNoise(vec3 p){ vec3 i = floor(p), f = fract(p); f = f*f*(3.0-2.0*f);
  return mix(mix(mix(hHash(i), hHash(i+vec3(1.,0.,0.)), f.x), mix(hHash(i+vec3(0.,1.,0.)), hHash(i+vec3(1.,1.,0.)), f.x), f.y),
             mix(mix(hHash(i+vec3(0.,0.,1.)), hHash(i+vec3(1.,0.,1.)), f.x), mix(hHash(i+vec3(0.,1.,1.)), hHash(i+vec3(1.,1.,1.)), f.x), f.y), f.z); }
float holzF(vec3 w){
  vec3 q = vec3(dot(w, uAx), dot(w, uU), dot(w, uV)) * 1000.0;
  float n = hNoise(vec3(q.x*0.0012, q.y*0.015, q.z*0.015))*2.0 + hNoise(vec3(q.x*0.004, q.y*0.06, q.z*0.06))*0.6;
  float s = fract(length(q.yz + vec2(173.0, 911.0)) * 0.075 + n * 1.6);
  float ring = smoothstep(0.0, 0.18, s) * smoothstep(1.0, 0.55, s);
  float fein = hNoise(vec3(q.x*0.003, q.y*0.45, q.z*0.45));
  return 0.80 + 0.19*ring + 0.06*fein;
}`;
const SCHICHT = HOLZ + `
float schichtF(vec3 w){ float d = dot(w, uV) * 1000.0 / 4.2, t = abs(fract(d) - 0.5) * 2.0, s = smoothstep(0.35, 0.65, t); return mix(mix(1.04, 0.66, s), 0.86, smoothstep(0.35, 0.8, fwidth(d))); }`;
/** ruhe = Lage des Teils, wenn alles geschlossen ist: So bleibt die Maserung am Teil, auch wenn die Türe aufgeht. schicht = Kante einer Sperrholzplatte */
function maserung(mat, {ax, u, v}, ruhe, schicht){
  mat.onBeforeCompile = sh => { Object.assign(sh.uniforms, {uAx: {value: ax}, uU: {value: u}, uV: {value: v}, uRuhe: {value: ruhe}});
    sh.vertexShader = sh.vertexShader.replace('#include <common>', '#include <common>\nvarying vec3 vWP; uniform mat4 uRuhe;').replace('#include <project_vertex>', '#include <project_vertex>\nvWP = (uRuhe * vec4(transformed, 1.0)).xyz;');
    sh.fragmentShader = sh.fragmentShader.replace('#include <common>', '#include <common>\n' + (schicht ? SCHICHT : HOLZ)).replace('#include <color_fragment>', '#include <color_fragment>\ndiffuseColor.rgb *= ' + (schicht ? 'schichtF(vWP);' : 'holzF(vWP);')); };
  mat.customProgramCacheKey = () => schicht ? 'schicht' : 'holz';
}
/** Fertige Dekoration in einem Quader von s = [breit, hoch, tief] Metern, Mitte unten bei 0/0/0: [{g Form, v = eigene Farben, sonst Farbe des Materials}] */
export function deko(form, s){
  const V3 = THREE.Vector3, [w, h, d] = s, m = Math.min(w, d), F = c => new THREE.Color(c); let saat = 7; const zufall = () => (saat = saat * 16807 % 2147483647) / 2147483647;
  const dreh = l => new THREE.LatheGeometry(l.map(([x, y]) => new THREE.Vector2(Math.max(0, x), y)), 40), rund = l => dreh(new THREE.SplineCurve(l.map(([x, y]) => new THREE.Vector2(x, y))).getPoints(48).map(p => [p.x, Math.min(h, Math.max(0, p.y))]));
  const fertig = (pos, far, idx) => { const g = new THREE.BufferGeometry(); g.setAttribute('position', new THREE.Float32BufferAttribute(pos, 3)); g.setAttribute('color', new THREE.Float32BufferAttribute(far, 3)); g.setIndex(idx); g.computeVertexNormals(); return g; };
  if (form === 'vase') { const r = m / 2; return [{g: rund([[0, 0], [r * .55, 0], [r * .88, h * .2], [r * .98, h * .4], [r * .74, h * .68], [r * .42, h * .87], [r * .5, h], [r * .43, h], [r * .34, h * .86], [0, h * .7]])}]; }
  if (form === 'schale') { const r = m / 2; return [{g: rund([[0, 0], [r * .42, 0], [r * .5, h * .1], [r * .84, h * .5], [r * .99, h], [r * .94, h], [r * .76, h * .56], [r * .4, h * .2], [0, h * .16]])}]; }
  if (form === 'buecher') {
    const quer = d > w, L = Math.max(w, d), t = m, TON = ['#7A2E2A', '#26404F', '#C9B48A', '#3D5245', '#D8D3C8', '#8A5A33', '#2B2B2E', '#5E6E7C', '#B0562F', '#E6E0D2'], pos = [], far = [], idx = [];
    const brett = (x0, x1, y1, z0, z1, c, y0 = 0) => { const b = new THREE.BoxGeometry(x1 - x0, y1 - y0, z1 - z0); b.translate((x0 + x1) / 2, (y0 + y1) / 2, (z0 + z1) / 2); if (quer) b.rotateY(Math.PI / 2); const n = pos.length / 3; pos.push(...b.attributes.position.array); for (let i = 0; i < 24; i++) far.push(c.r, c.g, c.b); idx.push(...Array.from(b.index.array, i => i + n)); };
    let x = -L / 2, k = 0; while (L / 2 - x > .008) { const rest = L / 2 - x; let b = .018 + .024 * zufall(); if (rest - b < .012) b = rest; const x1 = x + b - .0006, y = h * (.76 + .24 * zufall()), v = t / 2, z = v - t * (.8 + .2 * zufall()), c = F(TON[k++ * 7 % TON.length]), p = Math.min(.0025, b / 5); brett(x, x + p, y, z, v, c); brett(x1 - p, x1, y, z, v, c); brett(x + p, x1 - p, y, v - p, v, c); brett(x + p, x1 - p, y - .004, z + .004, v - p, F('#EFE8D8'), .002); x += b; if (k > 120) break; }
    return [{g: fertig(pos, far, idx), v: 1}];
  }
  // Pflanzen: Topf aus dem Material, Erde und Blätter in eigenen Farben. Jedes Blatt ist ein gebogener Streifen mit einem Falz in der Mitte.
  const hp = Math.min(h * .34, m * .5), rp = m * .25, pos = [], far = [], idx = [], topf = dreh([[0, 0], [rp * .74, 0], [rp * .74, 0], [rp, hp], [rp, hp], [rp * .9, hp], [rp * .9, hp], [rp * .87, hp * .8]]), erde = new THREE.CircleGeometry(rp * .9, 28); erde.rotateX(-Math.PI / 2); erde.translate(0, hp * .86, 0);
  const blatt = (P, seite, breite, mitte, rand, falz) => {
    const N = 14, bez = t => P[0].clone().multiplyScalar((1 - t) * (1 - t)).addScaledVector(P[1], 2 * t * (1 - t)).addScaledVector(P[2], t * t), n0 = pos.length / 3;
    for (let k = 0; k <= N; k++) { const t = k / N, c = bez(t), ri = bez(Math.min(1, t + .02)).sub(bez(Math.max(0, t - .02))).normalize(), q = seite.clone().addScaledVector(ri, -seite.dot(ri)).normalize(), n = new V3().crossVectors(q, ri).normalize(), b = breite(t) / 2; for (const [x, f] of [[-1, rand], [0, mitte], [1, rand]]) { const p = c.clone().addScaledVector(q, x * b).addScaledVector(n, x ? b * falz : 0); pos.push(p.x, Math.min(h, p.y), p.z); far.push(f.r, f.g, f.b); }
      if (k < N) { const a = n0 + k * 3; for (const j of [0, 1]) idx.push(a + j, a + j + 1, a + j + 3, a + j + 1, a + j + 4, a + j + 3); } } };
  if (form === 'bogenhanf') for (let i = 0; i < 13; i++) { const q = (i + .5) / 13, a = i * 2.4, r = rp * .68 * Math.sqrt(q), ho = (h - hp) * (1 - .5 * q * (.55 + .45 * zufall())), x = Math.cos(a), z = Math.sin(a), aus = r + m * .15 * q, dr = a + Math.PI / 2 + (zufall() - .5) * 1.4, g = F('#3E6B45').lerp(F('#5C8A58'), zufall() * .7), bb = m * (.12 + .035 * zufall()); blatt([new V3(x * r, hp * .82, z * r), new V3(x * r, hp + ho * .55, z * r), new V3(x * aus, hp + ho, z * aus)], new V3(Math.cos(dr), 0, Math.sin(dr)), t => bb * (.72 + .28 * Math.sin(Math.PI * Math.min(1, t * 1.3))) * Math.pow(Math.max(0, Math.min(1, (1 - t) * 2.6)), .75), g, F('#B7B767').lerp(g, .25), .16); }
  else for (let i = 0; i < 34; i++) { const q = (i + .5) / 34, a = i * 2.4 + (zufall() - .5) * .5, x = Math.cos(a), z = Math.sin(a), R = m * .455 * (.22 + .78 * Math.sqrt(q)) * (.88 + .12 * zufall()), ho = (h - hp) * (1 - .66 * q) * (.9 + .1 * zufall()), g = F('#3C6B3E').lerp(F('#6E9A55'), zufall() * .75), bb = m * (.15 + .05 * zufall()), st = .36; blatt([new V3(x * rp * .25, hp * .82, z * rp * .25), new V3(x * R * .32, hp + ho, z * R * .32), new V3(x * R, hp + ho * (.92 - .42 * q), z * R)], new V3(-z, 0, x), t => t < st ? m * .012 : m * .012 * (1 - t) + bb * Math.sin(Math.PI * Math.pow((t - st) / (1 - st), .8)), g.clone().lerp(F('#A9C37E'), .3), g, .22); }
  const eb = new Float32Array(erde.attributes.position.count * 3), ec = F('#43342A'); for (let i = 0; i < eb.length; i += 3) { eb[i] = ec.r; eb[i + 1] = ec.g; eb[i + 2] = ec.b; } erde.setAttribute('color', new THREE.BufferAttribute(eb, 3));
  return [{g: topf}, {g: erde, v: 1}, {g: fertig(pos, far, idx), v: 1}];
}
/** Eigene Achsen einer Platte: Dicke aus den Flächennormalen, in der Ebene das kleinste umschliessende Rechteck */
function achsen(g, M){
  const pos = g.attributes.position, idx = g.index, V3 = THREE.Vector3; if (!pos || !idx || !idx.count) return null; const P = i => { const v = new V3().fromBufferAttribute(pos, i); return M ? v.applyMatrix4(M) : v; }, C = [0, 0, 0, 0, 0, 0, 0, 0, 0];
  for (let t = 0; t < idx.count; t += 3) { const a = P(idx.getX(t)), n = P(idx.getX(t + 1)).sub(a).cross(P(idx.getX(t + 2)).sub(a)), A = n.length(); if (A < 1e-12) continue; const k = n.divideScalar(A).toArray(); for (let i = 0; i < 3; i++) for (let j = 0; j < 3; j++) C[i * 3 + j] += A * k[i] * k[j]; }
  let n = new V3(.577, .577, .577); for (let i = 0; i < 30; i++) { const x = C[0] * n.x + C[1] * n.y + C[2] * n.z, y = C[3] * n.x + C[4] * n.y + C[5] * n.z, z = C[6] * n.x + C[7] * n.y + C[8] * n.z, l = Math.hypot(x, y, z); if (l < 1e-12) return null; n.set(x / l, y / l, z / l); }
  const a = Math.abs(n.x) < .9 ? new V3(1, 0, 0) : new V3(0, 1, 0); a.sub(n.clone().multiplyScalar(a.dot(n))).normalize(); const b = new V3().crossVectors(n, a), pt = [];
  for (let i = 0; i < pos.count; i++) { const q = P(i); pt.push([q.dot(a), q.dot(b)]); } pt.sort((x, y) => x[0] - y[0] || x[1] - y[1]);
  const kr = (o, p, q) => (p[0] - o[0]) * (q[1] - o[1]) - (p[1] - o[1]) * (q[0] - o[0]), halb = l => { const h = []; for (const q of l) { while (h.length >= 2 && kr(h[h.length - 2], h[h.length - 1], q) <= 0) h.pop(); h.push(q); } return h.slice(0, -1); }, huelle = [...halb(pt), ...halb(pt.slice().reverse())];
  let th = 0, best = Infinity; for (let i = 0; i < huelle.length; i++) { const p = huelle[i], q = huelle[(i + 1) % huelle.length], w = Math.atan2(q[1] - p[1], q[0] - p[0]), c = Math.cos(w), s = Math.sin(w), x = huelle.map(q => q[0] * c + q[1] * s), y = huelle.map(q => -q[0] * s + q[1] * c), f = (Math.max(...x) - Math.min(...x)) * (Math.max(...y) - Math.min(...y)); if (f < best - 1e-12) { best = f; th = w; } }
  const u = a.clone().multiplyScalar(Math.cos(th)).add(b.clone().multiplyScalar(Math.sin(th))).normalize(), v = new V3().crossVectors(n, u), weit = d => { let lo = Infinity, hi = -Infinity; for (let i = 0; i < pos.count; i++) { const q = P(i).dot(d); lo = Math.min(lo, q); hi = Math.max(hi, q); } return (hi - lo) * 1000; };
  return {u, v, n, eu: weit(u), ev: weit(v)};
}
/** Die Maserung läuft entlang der Länge aus der Stückliste, sonst entlang der längeren Seite */
function laufrichtung(g, M, s, L){
  const t = achsen(g, M); if (t) { const u = L > 0 ? Math.abs(t.eu - L) <= Math.abs(t.ev - L) : t.eu >= t.ev; return {ax: u ? t.u : t.v, u: u ? t.v : t.u, v: t.n}; }
  const a = [s.x, s.y, s.z], k = a.indexOf(Math.max(...a)), E = [new THREE.Vector3(1, 0, 0), new THREE.Vector3(0, 1, 0), new THREE.Vector3(0, 0, 1)]; return {ax: E[k], u: E[(k + 1) % 3], v: E[(k + 2) % 3]};
}
/** Dreiecke einer Platte nach Fläche und Kante sortieren, damit beide ein eigenes Material bekommen. false, wenn es keine Platte ist */
function teilen(pg){
  if (pg.s !== undefined) return pg.s; const g = pg.g, t = achsen(g, null), p = g.attributes.position, ix = g.index, V3 = THREE.Vector3, a = new V3(), b = new V3(), c = new V3(), f = [], k = []; if (!t) return pg.s = false;
  for (let i = 0; i < ix.count; i += 3) { const x = ix.getX(i), y = ix.getX(i + 1), z = ix.getX(i + 2); a.fromBufferAttribute(p, x); b.fromBufferAttribute(p, y).sub(a); c.fromBufferAttribute(p, z).sub(a); (Math.abs(b.cross(c).normalize().dot(t.n)) > .9 ? f : k).push(x, y, z); }
  if (!f.length || !k.length) return pg.s = false; g.setIndex(new THREE.BufferAttribute(new Uint16Array([...f, ...k]), 1)); g.addGroup(0, f.length, 0); g.addGroup(f.length, k.length, 1); return pg.s = true;
}
/** Kantenlinien ohne Striche zwischen Bohrungen: sehr schmale Dreiecke zählen nur, wenn ihre Spitze neben der Nachbarfläche liegt */
function kanten(g){
  const p = g.attributes.position.array, ix = g.index.array, nT = ix.length / 3, cos = Math.cos(Math.PI / 6), nr = new Map(), vid = new Int32Array(p.length / 3), N = new Float32Array(nT * 3), D = new Float32Array(nT), duenn = new Uint8Array(nT), K = new Map(), V3 = THREE.Vector3, a = new V3(), b = new V3(), c = new V3(), n = new V3(), t1 = new V3();
  for (let i = 0; i < vid.length; i++) { const k = p[3 * i] + ',' + p[3 * i + 1] + ',' + p[3 * i + 2]; let v = nr.get(k); if (v === undefined) { v = nr.size; nr.set(k, v); } vid[i] = v; }
  for (let t = 0; t < nT; t++) { a.fromArray(p, 3 * ix[3 * t]); b.fromArray(p, 3 * ix[3 * t + 1]); c.fromArray(p, 3 * ix[3 * t + 2]); const l = Math.max(a.distanceTo(b), b.distanceTo(c), c.distanceTo(a)); n.subVectors(b, a).cross(t1.subVectors(c, a)); const f = n.length(); if (f > 0) n.divideScalar(f); duenn[t] = (l > 0 ? f / l : 0) < .0015 ? 1 : 0; N[3 * t] = n.x; N[3 * t + 1] = n.y; N[3 * t + 2] = n.z; D[t] = n.dot(a);
    for (let j = 0; j < 3; j++) { const i0 = ix[3 * t + j], i1 = ix[3 * t + (j + 1) % 3], x = vid[i0], y = vid[i1]; if (x === y) continue; const k = x < y ? x + '_' + y : y + '_' + x; let e = K.get(k); if (!e) K.set(k, e = {i: i0, j: i1, t: [], s: []}); e.t.push(t); e.s.push(ix[3 * t + (j + 2) % 3]); } }
  const ab = (v, u) => Math.abs(N[3 * u] * p[3 * v] + N[3 * u + 1] * p[3 * v + 1] + N[3 * u + 2] * p[3 * v + 2] - D[u]), out = [];
  for (const e of K.values()) { let z = e.t.length === 1; for (let q = 1; q < e.t.length && !z; q++) { const t = e.t[0], u = e.t[q]; if (Math.abs(N[3 * t] * N[3 * u] + N[3 * t + 1] * N[3 * u + 1] + N[3 * t + 2] * N[3 * u + 2]) >= cos) continue; if ((duenn[t] || duenn[u]) && (!duenn[t] || ab(e.s[0], u) < .0006) && (!duenn[u] || ab(e.s[q], t) < .0006)) continue; z = true; } if (z) out.push(p[3 * e.i], p[3 * e.i + 1], p[3 * e.i + 2], p[3 * e.j], p[3 * e.j + 1], p[3 * e.j + 2]); }
  const r = new THREE.BufferGeometry(); r.setAttribute('position', new THREE.Float32BufferAttribute(out, 3)); return r;
}
const lk = (lang, kurz) => `<span class="lang">${lang}</span><span class="kurz">${kurz}</span>`;   // am Handy der kurze Text
const b64 = (s, T) => new T(Uint8Array.from(atob(s), c => c.charCodeAt(0)).buffer), num = v => parseFloat(String(v ?? '').replace(',', '.')) || 0, RICHT = {iso: [1.1, .75, 1.75], oben: [0, 1, .0001], vorne: [0, .02, 1], seite: [1, .02, 0]};
const FRONT = /t(ü|ue)r|front|klappe|sudoppel/i, KEINE = /sockel|zarge|rahmen|anschlag/i;

/** o: {m Modell, daten, fenster, skript, meldung, nadeln(), frei() (undefined = keine Freigabe nötig), freigeben(), wunsch(ort, teil), zeigR(r)} */
export async function dreiFenster(o){
  await o.skript('../lib/three.min.js'); await o.skript('../lib/OrbitControls.js'); let ende = () => {};
  await o.fenster({titel: o.m.name, k: 'voll drei', inhalt: dreiInnen(), nach: d => { ende = bauen(d, o); }, zu: () => ende() });
}
/** Bühne mit allen Knöpfen. Die App braucht sie auch (js/kunde3d.js) */
export function dreiInnen(){
  const leiste = `<div class="d-leiste"><div class="d-wahl" role="group" aria-label="Ansicht">${[['iso', '3D'], ['vorne', 'Vorne'], ['oben', 'Oben'], ['seite', 'Seite']].map(([k, t]) => `<button type="button" data-v="${k}">${t}</button>`).join('')}</div><button type="button" class="k" data-auf aria-pressed="false" hidden></button><button type="button" class="k" data-fronten aria-pressed="false" hidden></button><button type="button" class="k" data-alle hidden>Alles zeigen</button><button type="button" class="k" data-stelle aria-pressed="false">${zeichen('stift')}<span>${lk('Wunsch anbringen', 'Wunsch')}</span></button><button type="button" class="k haupt" data-frei hidden>Freigeben</button></div>`;
  return `<div class="d-buehne"></div><div class="d-nadeln"></div><div class="d-auswahl" hidden></div><div class="d-teil" hidden></div>${leiste}`;
}
/** Möbel aufbauen: {szene, kam, P, PG, netze, linien, WB (Umrisse), alles, strich, iso (Blick für «3D»), faerbe(Wahl) → ausgeblendete Teile} */
function moebel(D, dunkel){
  const V3 = THREE.Vector3, szene = new THREE.Scene(), kam = new THREE.PerspectiveCamera(38, 1, .05, 200), licht = new THREE.DirectionalLight(0xffffff, .5), himmel = new THREE.HemisphereLight(0xffffff, 0x8d8f90, .82); szene.add(himmel); kam.add(licht); licht.position.set(.6, 1, .4); szene.add(kam);
  const V = b64(D.V, Int16Array), IX = b64(D.I, Uint16Array), P = D.parts.map((a, i) => ({i, g: a[0], m: a[1], h: a[2], pr: a[4], k: a[5] || '', n: a[6] || '', M: a[8] || null}));
  const PG = D.protos.map(([vo, vc, io, ic, mo, mc]) => { const pos = new Float32Array(vc * 3); for (let j = 0; j < pos.length; j++) pos[j] = V[vo * 3 + j] * .0005; const g = new THREE.BufferGeometry(); g.setAttribute('position', new THREE.BufferAttribute(pos, 3)); const ix = new Uint16Array(ic + mc); ix.set(IX.subarray(io, io + ic)); if (mc) ix.set(IX.subarray(mo, mo + mc), ic); g.setIndex(new THREE.BufferAttribute(ix, 1)); g.computeBoundingBox(); g.computeBoundingSphere(); return {g, k: null}; });
  const strich = new THREE.Color(dunkel ? '#0b0e0f' : '#30383b'), netze = [], linien = [], WB = [], leerG = new THREE.BufferGeometry();
  const basis = p => (D.teilfarben || {})[p.i] || D.mats[p.m], klein = p => p.k === 'hw' || p.k === 'el';
  function stoff(p, m, kante, quer){
    const bst = p.k === 'bst', kl = klein(p), glas = !!m.glas && !kl && !bst, c = new THREE.Color(m.color || '#cccccc'); if (glas) c.lerp(new THREE.Color('#5DA9E9'), .45);
    const mat = new THREE.MeshPhongMaterial({color: c, flatShading: true, side: THREE.DoubleSide, shininess: 14, specular: 0x141414, polygonOffset: true, polygonOffsetFactor: 1, polygonOffsetUnits: 1, transparent: bst || glas, opacity: bst ? .2 : glas ? .38 : 1, depthWrite: !(bst || glas)});
    if (m.holz && !bst && !kl && !glas) { const g = D.groups[p.g]; p.lauf = p.lauf || laufrichtung(PG[p.pr].g, p.M ? p.ruhe : null, p.umriss, g && g.l ? num(g.l) : num((D.laenge || {})[p.i])); maserung(mat, quer ? {ax: p.lauf.u, u: p.lauf.ax, v: p.lauf.v} : p.lauf, p.ruhe, kante && !!m.schicht); } return mat;
  }
  for (const p of P) {
    const pg = PG[p.pr], bst = p.k === 'bst', n = new THREE.Mesh(pg.g); n.userData.i = p.i; p.ruhe = new THREE.Matrix4(); if (p.M) p.ruhe.fromArray(p.M);
    if (!klein(p) && !pg.k) pg.k = kanten(pg.g); const l = new THREE.LineSegments(klein(p) ? leerG : pg.k, new THREE.LineBasicMaterial({color: strich, transparent: true, opacity: bst ? .25 : .5})); for (const x of [n, l]) if (p.M) { x.matrixAutoUpdate = false; x.matrix.fromArray(p.M); }
    szene.add(n, l); netze.push(n); linien.push(l); const b = pg.g.boundingBox.clone(); if (p.M) b.applyMatrix4(n.matrix); WB.push(b); const s = p.umriss = b.getSize(new V3()); p.gr = [s.x, s.y, s.z].map(v => Math.round(v * 1000)).sort((a, b) => b - a);
  }
  /** Leuchten und zusätzliche Teile: [{an Teil, mit dem es sich mitbewegt, g Gruppe}]. Höchstens 16 Lichtpunkte, zuerst einer je Leuchte, damit es auch am Handy flüssig bleibt */
  const extra = [], alles = new THREE.Box3(); let extraKey = '[]';
  function extraNeu(leuchten, zusaetze){
    const key = JSON.stringify([leuchten, zusaetze]); if (key === extraKey || !(leuchten.length + zusaetze.length + extra.length)) return; extraKey = key; extraWeg();
    const neu = an => { const g = new THREE.Group(); g.matrixAutoUpdate = false; szene.add(g); const x = {an, g}; extra.push(x); return x; }, box = ({lo, hi}, rund) => { const s = lo.map((v, i) => hi[i] - v); let b; if (rund) { const l = s[0] > s[1] && s[0] >= s[2] ? 0 : s[2] > s[1] ? 2 : 1, [u, v] = [0, 1, 2].filter(i => i !== l); b = new THREE.CylinderGeometry(.5, .5, 1, 20); if (l === 0) b.rotateZ(Math.PI / 2); if (l === 2) b.rotateX(Math.PI / 2); const f = [0, 0, 0]; f[l] = s[l]; f[u] = s[u]; f[v] = s[v]; b.scale(...f); } else b = new THREE.BoxGeometry(...s); b.translate(...lo.map((v, i) => (v + hi[i]) / 2)); return b; };
    let frei = 16; const reihe = Math.max(0, ...leuchten.map(l => l.p.length)), dabei = leuchten.map(() => []); for (let j = 0; j < reihe; j++) leuchten.forEach((l, i) => { if (l.p[j] && frei > 0) { frei--; dabei[i].push(l.p[j]); } });
    leuchten.forEach((l, i) => { const {g} = neu(l.an), hell = new THREE.Color(l.f), mat = new THREE.MeshBasicMaterial({color: hell.clone().lerp(new THREE.Color('#ffffff'), .45)}); for (const b of l.b) g.add(new THREE.Mesh(box(b), mat)); for (const p of dabei[i]) { const q = new THREE.PointLight(hell, l.p.length > 1 ? .75 : 1, l.r, 1.4); q.position.set(...p); g.add(q); } });
    for (const z of zusaetze) if (z.f) { const {g} = neu(z.an), s = z.lo.map((v, i) => z.hi[i] - v), glas = !!z.m.glas;
      for (const t of deko(z.f, s)) { t.g.translate((z.lo[0] + z.hi[0]) / 2, z.lo[1], (z.lo[2] + z.hi[2]) / 2); const kl = glas && !t.v, mat = new THREE.MeshPhongMaterial({color: t.v ? '#ffffff' : z.m.color, vertexColors: !!t.v, side: THREE.DoubleSide, shininess: 18, specular: 0x1a1a1a, transparent: kl, opacity: kl ? .45 : 1, depthWrite: !kl}); if (z.m.holz && !t.v) maserung(mat, {ax: new V3(1, 0, 0), u: new V3(0, 0, 1), v: new V3(0, 1, 0)}, new THREE.Matrix4(), false); const n = new THREE.Mesh(t.g, mat); n.castShadow = !kl; n.receiveShadow = true; g.add(n); t.g.computeBoundingBox(); if (!alles.isEmpty()) alles.union(t.g.boundingBox); }
    } else { const {g} = neu(z.an), b = box(z, z.r), glas = !!z.m.glas, mat = new THREE.MeshPhongMaterial({color: z.m.color, flatShading: !z.r, shininess: 14, specular: 0x141414, polygonOffset: true, polygonOffsetFactor: 1, polygonOffsetUnits: 1, transparent: glas, opacity: glas ? .38 : 1, depthWrite: !glas}); if (z.m.holz && !glas) { const s = z.lo.map((v, i) => z.hi[i] - v), [u, v, n] = [0, 1, 2].sort((a, b) => s[b] - s[a]), a = i => new V3(...[0, 1, 2].map(x => x === i ? 1 : 0)); maserung(mat, {ax: a(u), u: a(v), v: a(n)}, new THREE.Matrix4(), false); }
      const n = new THREE.Mesh(b, mat); n.castShadow = !glas; n.receiveShadow = true; g.add(n, new THREE.LineSegments(new THREE.EdgesGeometry(b, 30), new THREE.LineBasicMaterial({color: strich, transparent: true, opacity: .5}))); if (!alles.isEmpty()) alles.union(b.boundingBox || (b.computeBoundingBox(), b.boundingBox)); }
  }
  function extraWeg(){ for (const x of extra) { szene.remove(x.g); for (const n of x.g.children) { if (n.geometry) n.geometry.dispose(); if (n.material) n.material.dispose(); } } extra.length = 0; }
  /** Licht im Raum nach D.anp.szene. Kommt es aus einer Richtung, wirft das Möbel Schatten, sonst wandert es mit der Kamera mit */
  let normalen = false; function stimme(ren){
    const s = (D.anp || {}).szene || {}, r = {oben: [.12, 1, .28], links: [-1, .7, .6], rechts: [1, .7, .6], vorne: [0, .4, 1]}[s.richtung], f = {hell: 1.25, gedaempft: .55, dunkel: .28}[s.helligkeit] || (extra.some(x => x.g.children.some(n => n.isLight)) ? .75 : 1), c = {warm: '#ffe6c8', kalt: '#dfeaff'}[s.ton] || '#ffffff'; himmel.color.set(c); licht.color.set(c); ren.shadowMap.enabled = true; ren.shadowMap.type = THREE.PCFSoftShadowMap; ren.shadowMap.autoUpdate = false; ren.shadowMap.needsUpdate = true;
    if (!r) { if (licht.parent !== kam) { kam.add(licht); licht.position.set(.6, 1, .4); licht.target.position.set(0, 0, 0); licht.target.updateMatrixWorld(); } licht.castShadow = false; himmel.intensity = .82 * f; licht.intensity = .5 * f; return s; }
    if (!normalen) { normalen = true; for (const {g} of PG) { g.computeVertexNormals(); const n = g.attributes.normal; for (let i = 0; i < n.count; i++) if (!(n.getX(i) || n.getY(i) || n.getZ(i))) n.setY(i, 1); } for (const p of P) { const an = p.k !== 'bst' && !([].concat(netze[p.i].material)[0].transparent); netze[p.i].castShadow = an; netze[p.i].receiveShadow = true; } }
    const m = alles.getCenter(new V3()), w = Math.max(.3, alles.getSize(new V3()).length() / 2 + .1), k = licht.shadow.camera; szene.add(licht); licht.position.copy(m).add(new V3(...r).normalize().multiplyScalar(w * 2)); licht.target.position.copy(m); licht.target.updateMatrixWorld(); licht.castShadow = true; licht.shadow.mapSize.set(2048, 2048); licht.shadow.bias = -.0008; k.left = k.bottom = -w; k.right = k.top = w; k.near = w * .5; k.far = w * 3.5; k.updateProjectionMatrix(); himmel.intensity = .66 * f; licht.intensity = .8 * f; return s;
  }
  /** Farben, Kanten und Ausgeblendetes nach der Wahl des Kunden. Ohne Anpassung bleibt alles, wie es aus dem CAD kommt. */
  const jetzt = {teile: new Map()}; function faerbe(wahl){
    const {teile, weg, leuchten, zusaetze} = aussehen(D, wahl); jetzt.teile = teile; extraNeu(leuchten, zusaetze);
    for (const p of P) { const r = klein(p) || p.k === 'bst' ? null : teile.get(p.i), key = r ? JSON.stringify(r) : '-', n = netze[p.i]; if (p.key === key) continue; if (p.key) for (const m of [].concat(n.material)) m.dispose(); p.key = key; const f = r && r.f || basis(p), k = r && r.k || basis(p), q = !!(r && r.d);
      n.material = r && (f !== k || f.schicht) && teilen(PG[p.pr]) ? [stoff(p, f, false, q), stoff(p, k, true, q)] : stoff(p, f, false, q); n.renderOrder = p.k === 'bst' ? 3 : f.glas && !klein(p) ? 1 : 0; linien[p.i].renderOrder = n.renderOrder + 1; } return weg;
  }
  for (const i of faerbe([])) netze[i].visible = linien[i].visible = false;
  for (const p of P) if (p.k !== 'bst') alles.union(WB[p.i]); if (alles.isEmpty()) for (const b of WB) alles.union(b); for (const x of extra) for (const n of x.g.children) if (n.isMesh) { n.geometry.computeBoundingBox(); alles.union(n.geometry.boundingBox); }
  // Schräg von der offenen Seite schauen: Steht rechts eine Wand und links keine, kommt der Blick von links
  const wand = f => P.some(p => p.k === 'bst' && WB[p.i].max.y - WB[p.i].min.y > 1 && f(WB[p.i])), iso = RICHT.iso.slice(); if (wand(b => b.min.x >= alles.max.x - .1) && !wand(b => b.max.x <= alles.min.x + .1)) iso[0] = -iso[0];
  return {szene, kam, P, PG, netze, linien, WB, alles, strich, iso, faerbe, jetzt, basis, extra, extraWeg, stimme};
}
/** Kamera so weit weg, dass alles in W × H passt; oben und unten bleibt Platz frei. r = Blickrichtung */
function abstand(kam, alles, r, W, H, oben, unten){
  const V3 = THREE.Vector3, c = alles.getCenter(new V3()), up = Math.abs(r.y) > .99 ? new V3(0, 0, -1) : new V3(0, 1, 0), re = new V3().crossVectors(up, r).normalize(), uv = new V3().crossVectors(r, re).normalize(), t = Math.tan(THREE.MathUtils.degToRad(kam.fov / 2)), tv = t * Math.max(.3, (H - oben - unten) / H), th = t * (W / H) * Math.max(.5, (W - 60) / W), q = new V3(); let ab = .3;
  for (const x of [alles.min.x, alles.max.x]) for (const y of [alles.min.y, alles.max.y]) for (const z of [alles.min.z, alles.max.z]) { q.set(x, y, z).sub(c); const zz = q.dot(r); ab = Math.max(ab, Math.abs(q.dot(re)) / th + zz, Math.abs(q.dot(uv)) / tv + zz); }
  return {mitte: c, ziel: c.clone().add(r.clone().multiplyScalar(ab * 1.06))};
}
/** Vorschaubild (JPEG) desselben Modells für die Übersicht der Kundenseite */
export async function dreiBild(D, skript, basis, w = 960, h = 720){
  await skript(basis + 'three.min.js', 'THREE'); const ren = new THREE.WebGLRenderer({antialias: true, preserveDrawingBuffer: true}); try { ren.setPixelRatio(1); ren.setSize(w, h, false); ren.setClearColor(0xf3f4f4, 1); const {szene, kam, alles, iso, stimme} = moebel(D, false), s = stimme(ren), b = abstand(kam, alles, new THREE.Vector3(...(RICHT[s.blick] || iso)).normalize(), w, h, 20, 20); if (s.hintergrund) ren.setClearColor(s.hintergrund, 1); if (s.blick === 'oben') kam.up.set(0, 0, -1); kam.aspect = w / h; kam.updateProjectionMatrix(); kam.position.copy(b.ziel); kam.lookAt(b.mitte); ren.render(szene, kam); return await new Promise(ok => ren.domElement.toBlob(ok, 'image/jpeg', .86)); } finally { ren.dispose(); ren.forceContextLoss(); }
}
/** Schubkasten andeuten, wo im CAD nur die Front gezeichnet ist: Boden, zwei Seiten, Rückwand */
function kasten(k, strich){
  const g = new THREE.Group(), [ax, s] = k.v, quer = ax ? 0 : 2, DICK = .012, mat = new THREE.MeshPhongMaterial({color: '#E8DFCF', flatShading: true, shininess: 8, specular: 0x111111, polygonOffset: true, polygonOffsetFactor: 1, polygonOffsetUnits: 1}), li = new THREE.LineBasicMaterial({color: strich, transparent: true, opacity: .4});
  const brett = (a, von, bis) => { const lo = k.lo.slice(), hi = k.hi.slice(); lo[a] = von; hi[a] = bis; const b = new THREE.BoxGeometry(...lo.map((v, i) => hi[i] - v)); b.translate(...lo.map((v, i) => (v + hi[i]) / 2)); g.add(new THREE.Mesh(b, mat), new THREE.LineSegments(new THREE.EdgesGeometry(b), li)); };
  brett(1, k.lo[1], k.lo[1] + DICK); brett(quer, k.lo[quer], k.lo[quer] + DICK); brett(quer, k.hi[quer] - DICK, k.hi[quer]); if (s > 0) brett(ax, k.lo[ax], k.lo[ax] + DICK); else brett(ax, k.hi[ax] - DICK, k.hi[ax]); g.matrixAutoUpdate = false; g.visible = false; return g;
}
/** Baut die Ansicht in d auf und gibt eine Funktion zum Aufräumen zurück, daran neu(Wahl) = Anpassungen in o.daten.anp haben sich geändert.
    Zusätzlich in o: wahl (Vorgabe), wahlNeu(Wahl), wahlFest (nur zeigen), wahlSenden(Wahl), teilKnopf {text, tu(i)} statt «Wunsch dazu», tippen(i) = true: Das Antippen ist damit erledigt, teilDrehen(i) = Knopf «Maserung drehen» bei Holz */
export function bauen(d, o){
  const $ = s => d.querySelector(s), D = o.daten, V3 = THREE.Vector3, buehne = $('.d-buehne'), css = getComputedStyle(document.documentElement), wert = n => css.getPropertyValue(n).trim(), dunkel = document.documentElement.dataset.thema === 'dunkel', TOUCH = matchMedia('(pointer:coarse)').matches, DPR = window.devicePixelRatio || 1;
  let ren; try { ren = new THREE.WebGLRenderer({antialias: DPR < 2, alpha: true}); } catch(e) { buehne.innerHTML = '<p class="laden">Dieses Gerät kann die 3D-Ansicht nicht darstellen. Bitte öffnen Sie den Link in Safari oder Chrome.</p>'; return () => {}; }
  ren.setPixelRatio(Math.min(DPR, TOUCH ? 1.5 : 2)); ren.setClearColor(0, 0); buehne.append(ren.domElement); ren.domElement.setAttribute('aria-label', 'Drehbare 3D-Ansicht');
  const {szene, kam, P, PG, netze, linien, WB, alles, strich, iso, faerbe, jetzt, basis, extra, extraWeg, stimme} = moebel(D, dunkel), farbe = new THREE.Color(wert('--f-text') || '#0F5A66');
  const st = new THREE.OrbitControls(kam, ren.domElement); st.enableDamping = true; st.dampingFactor = TOUCH ? .2 : .12; if (TOUCH) { st.rotateSpeed = .5; st.zoomSpeed = .6; st.panSpeed = .6; } st.screenSpacePanning = true; st.maxDistance = 60; st.minDistance = .15; st.touches = {ONE: THREE.TOUCH.ROTATE, TWO: THREE.TOUCH.DOLLY_PAN};
  // Kamera: Das Möbel füllt den Platz zwischen Titel und Leiste
  let dreck = true, flug = null, offY = 0, bild = 0; const breite = () => buehne.clientWidth || 1, hoehe = () => buehne.clientHeight || 1, unten = () => { const t = $('.d-teil'), l = $('.d-leiste').offsetHeight; return 14 + l + (!t.hidden && breite() < 760 ? t.offsetHeight : 0); };
  const versatz = y => { offY = y; kam.setViewOffset(breite(), hoehe(), 0, y, breite(), hoehe()); }, groesse = () => { ren.setSize(breite(), hoehe(), false); kam.aspect = breite() / hoehe(); versatz(offY); dreck = true; };
  const oben = () => { const a = $('.d-auswahl'); return !a.hidden && breite() < 760 ? a.offsetHeight + 24 : 20; };
  function passe(k, sofort){
    const r = k ? new V3(...(k === 'iso' ? iso : RICHT[k])).normalize() : kam.position.clone().sub(st.target).normalize(), u = unten(), ob = oben(), {mitte: c, ziel} = abstand(kam, alles, r, breite(), hoehe(), ob, u), oy = (u - ob) / 2; if (k) kam.up.set(0, k === 'oben' ? 0 : 1, k === 'oben' ? -1 : 0); if (sofort || matchMedia('(prefers-reduced-motion:reduce)').matches) { kam.position.copy(ziel); st.target.copy(c); versatz(oy); st.update(); dreck = true; } else flug = {t0: performance.now(), p0: kam.position.clone(), p1: ziel, c0: st.target.clone(), c1: c, o0: offY, o1: oy};
    for (const b of d.querySelectorAll('[data-v]')) b.setAttribute('aria-pressed', b.dataset.v === k); }
  // Nadeln der Wünsche liegen als Knöpfe über dem Bild
  let nadeln = []; const nadelBox = $('.d-nadeln'), nadelnNeu = () => { nadeln = o.nadeln().map((r, i) => { const b = document.createElement('button'); b.type = 'button'; b.className = r.stand === 'erledigt' ? 'fertig' : ''; b.textContent = i + 1; b.setAttribute('aria-label', 'Wunsch ' + (i + 1)); b.onclick = () => o.zeigR(r); return {b, p: new V3(...r.ort)}; }); nadelBox.replaceChildren(...nadeln.map(n => n.b)); dreck = true; }, v2 = new V3();
  // Türen und Schubladen
  let B = [], letzte = 0; const ruhig = matchMedia('(prefers-reduced-motion:reduce)').matches, vonTeil = i => B.findIndex(b => b.t.includes(i)), I4 = () => new THREE.Matrix4();
  function lege(b){ const s = b.e * b.e * (3 - 2 * b.e), a = new V3(...b.d); b.m = I4(); if (b.a === 'dreh') b.m.makeTranslation(...b.p).multiply(I4().makeRotationAxis(a, b.w * s)).multiply(I4().makeTranslation(...b.p.map(v => -v))); else b.m.makeTranslation(...a.multiplyScalar(b.w * s).toArray());
    for (const i of b.t) for (const x of [netze[i], linien[i]]) { x.matrixAutoUpdate = false; x.matrix.multiplyMatrices(b.m, P[i].ruhe); x.matrixWorldNeedsUpdate = true; } if (b.kiste) { b.kiste.visible = b.e > 0; b.kiste.matrix.copy(b.m); b.kiste.matrixWorldNeedsUpdate = true; } extraLage(); }
  /** Griffe und Leuchten gehen mit ihrer Türe mit und verschwinden, wenn jemand diese ausblendet */
  function extraLage(){ for (const x of extra) { const b = x.an < 0 ? null : B[vonTeil(x.an)]; if (b && b.m) x.g.matrix.copy(b.m); else x.g.matrix.identity(); x.g.matrixWorldNeedsUpdate = true; x.g.visible = !weg.has(x.an); } ren.shadowMap.needsUpdate = true; }
  /** Eine Schublade hinter Türen wartet, bis diese offen sind. Umgekehrt geht die Türe erst zu, wenn die Schublade drin ist. */
  function bewege(now){ const dt = Math.min(50, now - letzte) / 650; letzte = now; let etwas = false; B.forEach((b, i) => { if (b.e === b.ziel) return; if (b.ziel ? (b.h || []).some(h => B[h].e < .85) : B.some(x => (x.h || []).includes(i) && x.e > 0)) return; b.e = ruhig ? b.ziel : b.ziel ? Math.min(1, b.e + dt) : Math.max(0, b.e - dt); lege(b); etwas = true; }); return etwas; }
  const aufKnopf = () => { const b = $('[data-auf]'), ja = B.length > 0 && B.every(x => x.ziel); b.hidden = !B.length; b.setAttribute('aria-pressed', ja); b.innerHTML = ja ? lk('Alles schliessen', 'Schliessen') : lk('Alles öffnen', 'Öffnen'); };
  function oeffne(i, ja){ const b = B[i]; b.ziel = ja ? 1 : 0; if (ja) for (const h of b.h || []) B[h].ziel = 1; else for (const x of B) if ((x.h || []).includes(i)) x.ziel = 0; aufKnopf(); }
  $('[data-auf]').onclick = () => { const ja = !B.every(x => x.ziel); for (const b of B) b.ziel = ja ? 1 : 0; aufKnopf(); };
  function bewegungenNeu(){ for (const b of B) { b.e = 0; lege(b); if (b.kiste) { szene.remove(b.kiste); kisteWeg(b.kiste); } } B = ((D.anp || {}).beweg || []).map(b => Object.assign({}, b, {e: 0, ziel: 0, kiste: b.k ? kasten(b.k, strich) : null})); for (const b of B) if (b.kiste) szene.add(b.kiste); aufKnopf(); dreck = true; }
  const kisteWeg = g => { for (const x of g.children) { x.geometry.dispose(); x.material.dispose(); } };
  function takt(now){ bild = requestAnimationFrame(takt); if (document.hidden) return; if (bewege(now)) dreck = true; if (flug) { const t = Math.min(1, (now - flug.t0) / 450), e = 1 - Math.pow(1 - t, 3); kam.position.lerpVectors(flug.p0, flug.p1, e); st.target.lerpVectors(flug.c0, flug.c1, e); versatz(flug.o0 + (flug.o1 - flug.o0) * e); if (t >= 1) flug = null; dreck = true; }
    if (st.update()) dreck = true; if (!dreck) return; dreck = false; ren.render(szene, kam); for (const n of nadeln) { v2.copy(n.p).project(kam); const da = v2.z < 1; n.b.hidden = !da; if (da) n.b.style.transform = `translate(${(v2.x * .5 + .5) * breite()}px,${(-v2.y * .5 + .5) * hoehe()}px) translate(-50%,-50%)`; } }
  // Teile
  let wahl = -1, stelle = false, punkt = null, fehlt = new Set(), gew = (o.wahl || []).slice(); const weg = new Set(), info = p => { const g = p.g >= 0 ? D.groups[p.g] : null; return g ? {bez: g.bez, pos: g.upos.map(u => g.hpos + '.' + u).join(', '), mass: [g.l, g.b, g.d].join(' × ')} : {bez: p.n || 'Teil', pos: p.h ? String(p.h) : '', mass: p.gr.join(' × ')}; };
  const kurz = p => { const t = info(p); return {pos: t.pos, bez: t.bez}; };
  const stoffe = i => [].concat(netze[i].material);
  function waehle(i){ if (wahl >= 0) { for (const m of stoffe(wahl)) m.emissive.setHex(0); linien[wahl].material.color.copy(strich); linien[wahl].material.opacity = .5; } wahl = i; const el = $('.d-teil'); dreck = true; if (i < 0) { el.hidden = true; return; } for (const m of stoffe(i)) m.emissive.copy(farbe).multiplyScalar(.3); linien[i].material.color.copy(farbe); linien[i].material.opacity = 1; const p = P[i], t = info(p), neu = jetzt.teile.get(i) || {}, bw = vonTeil(i), beschlag = p.k === 'hw' || p.k === 'el';
    el.innerHTML = `<header><div><b>${esc(t.bez)}</b>${t.pos ? `<small>Pos. ${esc(t.pos)}</small>` : ''}</div><button type="button" class="k nur-z leise" data-zuteil aria-label="Schliessen">${zeichen('zu')}</button></header>${beschlag ? '' : `<p>${esc(t.mass)} mm</p><p class="d-mat"><i style="background:${esc((neu.f || basis(p)).color)}"></i>${esc((neu.f || D.mats[p.m]).label)}</p>${neu.k && neu.k !== neu.f ? `<p class="d-mat"><i style="background:${esc(neu.k.color)}"></i>Kante: ${esc(neu.k.label)}</p>` : ''}`}<p class="reihe">${bw >= 0 ? `<button type="button" class="k" data-beweg>${B[bw].ziel ? 'Schliessen' : 'Öffnen'}</button>` : ''}<button type="button" class="k" data-weg>Ausblenden</button><button type="button" class="k" data-teilwunsch${o.teilKnopf && beschlag ? ' hidden' : ''}>${zeichen('stift')}<span>${o.teilKnopf ? esc(o.teilKnopf.text) : 'Wunsch dazu'}</span></button>${o.teilDrehen && !beschlag && p.k !== 'bst' && (neu.f || basis(p)).holz ? '<button type="button" class="k" data-maser>Maserung drehen</button>' : ''}</p>`; el.hidden = false; el.style.bottom = breite() < 760 ? $('.d-leiste').offsetHeight + 'px' : '';
    el.querySelector('[data-zuteil]').onclick = () => waehle(-1); el.querySelector('[data-weg]').onclick = () => { waehle(-1); zeige([i], false); }; el.querySelector('[data-teilwunsch]').onclick = () => o.teilKnopf ? o.teilKnopf.tu(i) : wunsch(punkt || WB[i].getCenter(new V3()), kurz(p)); const ma = el.querySelector('[data-maser]'); if (ma) ma.onclick = () => o.teilDrehen(i); const be = el.querySelector('[data-beweg]'); if (be) be.onclick = () => { oeffne(bw, !B[bw].ziel); be.textContent = B[bw].ziel ? 'Schliessen' : 'Öffnen'; }; }
  async function wunsch(ort, teil){ if (await o.wunsch(ort.toArray().map(x => Math.round(x * 1e4) / 1e4), teil)) nadelnNeu(); }
  function zeige(l, ja){ for (const i of l) { if (ja) weg.delete(i); else weg.add(i); netze[i].visible = linien[i].visible = ja && !fehlt.has(i); } extraLage(); if (weg.has(wahl)) waehle(-1); const f = $('[data-fronten]'), zu = fronten.length > 0 && fronten.every(i => weg.has(i)); $('[data-alle]').hidden = !weg.size || (zu && weg.size === fronten.length); f.setAttribute('aria-pressed', zu); f.innerHTML = zu ? 'Fronten zeigen' : lk('Fronten ausblenden', 'Fronten weg'); dreck = true; }
  const fronten = P.filter(p => p.k !== 'bst' && p.k !== 'hw' && FRONT.test(info(p).bez) && !KEINE.test(info(p).bez)).map(p => p.i), strahl = new THREE.Raycaster(); let ab = null;
  ren.domElement.addEventListener('pointerdown', ev => { ab = {x: ev.clientX, y: ev.clientY, t: performance.now()}; flug = null; for (const b of d.querySelectorAll('[data-v]')) b.setAttribute('aria-pressed', false); });
  ren.domElement.addEventListener('pointerup', ev => { if (!ab) return; const dx = ev.clientX - ab.x, dy = ev.clientY - ab.y, z = performance.now() - ab.t; ab = null; if (dx * dx + dy * dy > 64 || z > 500) return; const r = ren.domElement.getBoundingClientRect(); strahl.setFromCamera(new THREE.Vector2((ev.clientX - r.left) / r.width * 2 - 1, -(ev.clientY - r.top) / r.height * 2 + 1), kam); const l = strahl.intersectObjects(netze, false).filter(h => h.object.visible), t = l.find(h => P[h.object.userData.i].k !== 'bst') || (stelle ? l[0] : null);
    if (stelle) { if (!t) { o.meldung('Bitte direkt auf das Möbel tippen.'); return; } setStelle(false); const p = P[t.object.userData.i]; wunsch(zurueck(t), p.k === 'bst' ? null : kurz(p)); return; } punkt = t ? zurueck(t) : null; const i = t ? t.object.userData.i : -1, bw = i < 0 ? -1 : vonTeil(i); if (i >= 0 && o.tippen && o.tippen(i)) return; if (bw >= 0) oeffne(bw, !B[bw].ziel); waehle(i); });
  // Die Stelle gilt für das geschlossene Möbel, auch wenn jemand auf eine offene Türe tippt
  const zurueck = t => { const b = B[vonTeil(t.object.userData.i)], p = t.point.clone(); return b && b.m ? p.applyMatrix4(I4().copy(b.m).invert()) : p; };
  const setStelle = ja => { stelle = ja; $('[data-stelle]').setAttribute('aria-pressed', ja); ren.domElement.style.cursor = ja ? 'crosshair' : ''; if (ja) { waehle(-1); o.meldung('Tippen Sie auf die Stelle, um die es geht.'); } };
  // Auswahl: Ausführungen, die die Schreinerei anbietet
  const gruppen = () => (D.anp || {}).wahl || [];
  function faerben(){ waehle(-1); const alt = fehlt; fehlt = faerbe(gew); for (const i of new Set([...alt, ...fehlt])) netze[i].visible = linien[i].visible = !fehlt.has(i) && !weg.has(i); buehne.style.background = stimme(ren).hintergrund || ''; extraLage(); dreck = true; }
  /** Erster Blick, wie ihn die Schreinerei eingestellt hat */
  const erster = () => { const b = ((D.anp || {}).szene || {}).blick; return RICHT[b] ? b : 'iso'; }, amAnfang = () => { if (((D.anp || {}).szene || {}).offen === 'ja' && B.length) { for (const b of B) b.ziel = 1; aufKnopf(); } };
  function auswahl(){ const el = $('.d-auswahl'), g = gruppen(); el.hidden = !g.length; if (!g.length) return; const anders = g.some((x, i) => gew[i]);
    el.innerHTML = g.map((x, i) => `<fieldset><legend>${esc(x.t)}</legend><div>${[{n: 'Wie geplant', p: ''}, ...x.v].map((v, j) => { const m = j && v.o.length ? v.o[0].m : null; return `<button type="button" data-g="${i}" data-j="${j}" aria-pressed="${(gew[i] || 0) === j}"${o.wahlFest ? ' disabled' : ''}>${m ? `<i style="background:${esc(m.color)}"></i>` : ''}<span>${esc(v.n)}${v.p ? `<small>${esc(v.p)}</small>` : ''}</span></button>`; }).join('')}</div></fieldset>`).join('') + (o.wahlSenden && !o.wahlFest ? `<button type="button" class="k haupt" data-wahlsenden${anders ? '' : ' hidden'}>Diese Wahl senden</button>` : '') + (o.wahlFest ? '<p>Diese Ausführung haben Sie freigegeben.</p>' : '');
    for (const b of el.querySelectorAll('[data-g]')) b.onclick = () => { gew[b.dataset.g] = Number(b.dataset.j); gew = g.map((x, i) => gew[i] || 0); faerben(); auswahl(); el.querySelector(`[data-g="${b.dataset.g}"][data-j="${b.dataset.j}"]`).focus({preventScroll: true}); if (o.wahlNeu) o.wahlNeu(gew.slice()); }; const s = el.querySelector('[data-wahlsenden]'); if (s) s.onclick = () => o.wahlSenden(gew.slice()); }
  function anpNeu(w){ if (w) gew = w.slice(); gew = gruppen().map((g, i) => gew[i] <= g.v.length ? gew[i] || 0 : 0); bewegungenNeu(); faerben(); auswahl(); }
  $('[data-stelle]').hidden = !o.wunsch; $('[data-stelle]').onclick = () => setStelle(!stelle); $('[data-alle]').onclick = () => zeige([...weg], true); const bf = $('[data-fronten]'); bf.hidden = !fronten.length; zeige([], true); bf.onclick = () => zeige(fronten, bf.getAttribute('aria-pressed') === 'true'); for (const b of d.querySelectorAll('[data-v]')) b.onclick = () => passe(b.dataset.v);
  const freiKnopf = () => { const f = o.frei(), b = $('[data-frei]'); b.hidden = f === undefined || !!f; }; $('[data-frei]').onclick = async () => { await o.freigeben(gew.slice()); if (o.frei()) { o.wahlFest = gruppen().length > 0; auswahl(); } freiKnopf(); }; freiKnopf(); nadelnNeu(); anpNeu();
  let verloren = false; ren.domElement.addEventListener('webglcontextlost', ev => { ev.preventDefault(); if (verloren) return; o.meldung('Die 3D-Ansicht wurde vom Gerät unterbrochen. Bitte schliessen und nochmals öffnen.', 'warn'); });
  const ro = new ResizeObserver(() => { groesse(); if (!ab && !flug && !bewegt) passe(erster(), true); }); let bewegt = false; st.addEventListener('start', () => { bewegt = true; }); ro.observe(buehne); groesse(); passe(erster(), true); amAnfang(); bild = requestAnimationFrame(takt); d.dataset.bereit = 1;
  const ende = () => { verloren = true; cancelAnimationFrame(bild); ro.disconnect(); st.dispose(); for (const n of [...netze, ...linien]) for (const m of [].concat(n.material)) m.dispose(); for (const b of B) if (b.kiste) kisteWeg(b.kiste); extraWeg(); for (const p of PG) { p.g.dispose(); if (p.k) p.k.dispose(); } ren.dispose(); ren.forceContextLoss(); };
  ende.neu = anpNeu; ende.anfang = () => { passe(erster()); amAnfang(); }; ende.oeffne = (i, ja) => { if (B[i]) oeffne(i, ja); }; ende.teil = i => waehle(i); ende.lage = () => ({offen: B.map(b => b.e), wahl: gew.slice()}); d.drei = ende; return ende;
}
