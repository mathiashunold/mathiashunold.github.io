zxing-wasm 3.1.5 (npm, MIT, https://github.com/Sec-ant/zxing-wasm) – enthält zxing-cpp (Apache-2.0).
Dateien: dist/iife/reader/index.js → zxing-reader.js, dist/reader/zxing_reader.wasm
pdf.js 3.11.174 (npm pdfjs-dist, Apache-2.0, https://github.com/mozilla/pdf.js): build/pdf.min.js → pdf.min.js, build/pdf.worker.min.js → pdf.worker.min.js
pdf-lib 1.17.1 (npm, MIT, https://github.com/Hopding/pdf-lib): dist/pdf-lib.min.js → pdf-lib.min.js
three.js 0.128.0 (npm three, MIT, https://github.com/mrdoob/three.js): build/three.min.js → three.min.js, examples/js/controls/OrbitControls.js → OrbitControls.js (seit 07.12.2026, vorher CDN jsdelivr)
plz-ch.txt (14.12.2026): Schweizer Postleitzahlen mit Ortsnamen und Kanton, Zeilen «PLZ|Ort,KT;Ort,KT». Aus npm swiss-zipcodes 1.0.9 (MIT, src/data_geonames.json),
  Daten von GeoNames (https://www.geonames.org, CC BY 4.0); Nummernzusätze («Aarau 1») entfernt. Für Adressen: PLZ ↔ Ort automatisch ausfüllen.
farben.js (14.12.2026): RAL Classic → Bildschirmfarbe aus npm ral-colors 1.0.1 (MIT, © 2022 Ibon Eskudero, RAL/classic.js),
  NCS → Bildschirmfarbe aus npm ncs-color 1.0.1 (MIT, © Frederik Ring, ncscolor.js eingebettet). Für Materialfarben je Auftrag.
pathtracer.js (18.12.2026): ein ES-Modul (esbuild, minifiziert) aus three 0.170.0 (MIT), three-mesh-bvh 0.8.3 (MIT, Garrett Johnson) und three-gpu-pathtracer 0.0.23 (MIT, Garrett Johnson);
  Eintrag: export * as THREE from 'three'; export { WebGLPathTracer, GradientEquirectTexture, PhysicalCamera } from 'three-gpu-pathtracer'. Für das Rendering (render.js).
