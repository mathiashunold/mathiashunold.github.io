/* Rahmen für die eigenen Fenster «Aufmass» und «3D»: getrennter Speicher je Betrieb, Angaben aus der App, Farben, Rückweg zum Auftrag.
   Muss vor allen anderen Skripten der Seite stehen. */
(function(){
  'use strict';
  var SERVER = false;   // setzt tools/app_schreiben.py
  var P = Storage.prototype; if (P.b1Rahmen) return; P.b1Rahmen = true;
  var lies = P.getItem, setz = P.setItem, weg = P.removeItem;
  function roh(k){ try { return lies.call(window.localStorage, k); } catch (e) { return null; } }
  var firma = roh('b1:modus') === 'firma', vor = firma ? 'b1f' : 'b1e', info = {};
  try { info = JSON.parse(roh('b1:werkzeug') || '{}') || {}; } catch (e) {}
  function dunkel(){ var t = roh('b1:thema'); return t === 'dunkel' || (!t && matchMedia('(prefers-color-scheme:dark)').matches); }

  // ---------- Speicher: eigene Namen, damit Beispielbetrieb, eigener Betrieb und andere Seiten sich nie mischen ----------
  var FEST = Object.create(null);
  FEST['w-schluessel'] = function(){ return !firma ? null : SERVER ? 'sitzung' : roh('b1:schluessel'); };
  FEST['w-speicher'] = function(){ return !firma ? null : SERVER ? 'betrieb' : roh('b1:repo'); };
  FEST['w-an'] = function(){ return '1'; };
  FEST['w-thema'] = function(){ return dunkel() ? 'dunkel' : 'hell'; };
  FEST['w-name'] = FEST['w-wer'] = function(){ return info.name || null; };
  FEST['kuerzel'] = function(){ return info.kuerzel || null; };
  FEST['w-recht'] = function(){ return info.aendern ? '2' : '1'; };
  P.getItem = function(k){ k = String(k); return /^b1/.test(k) ? lies.call(this, k) : FEST[k] && this === window.localStorage ? FEST[k]() : lies.call(this, vor + ':' + k); };
  P.setItem = function(k, v){ k = String(k); if (/^b1/.test(k)) return setz.call(this, k, v); if (FEST[k] && this === window.localStorage) return; return setz.call(this, vor + ':' + k, v); };
  P.removeItem = function(k){ k = String(k); return weg.call(this, /^b1/.test(k) ? k : vor + ':' + k); };
  function umleiten(proto, namen){ if (proto) namen.forEach(function(n){ var f = proto[n]; if (f) proto[n] = function(name){ var a = [].slice.call(arguments); if (!/^b1-/.test(String(name))) a[0] = vor + '-' + name; return f.apply(this, a); }; }); }
  try { umleiten(window.IDBFactory && IDBFactory.prototype, ['open', 'deleteDatabase']); umleiten(window.CacheStorage && CacheStorage.prototype, ['open', 'delete', 'has']); } catch (e) {}

  // ---------- Farben des Betriebs, hell/dunkel wie in der App ----------
  function farben(){ var d = dunkel(), s = info[d ? 'dunkel' : 'hell'] || {}, r = document.documentElement; r.setAttribute('data-theme', d ? 'dark' : 'light'); for (var k in s) r.style.setProperty(k, s[k]);
    var m = document.querySelector('meta[name=theme-color]'); if (m && s['--f']) m.setAttribute('content', s['--f']); }
  farben(); document.addEventListener('DOMContentLoaded', farben);
  matchMedia('(prefers-color-scheme:dark)').addEventListener('change', farben);
  addEventListener('storage', function(e){ if (e.key === 'b1:thema') farben(); });

  // ---------- Daten der App: Sammlungen und Dateien lesen, Ergebnisse dem Auftrag beilegen ----------
  var db = null;
  function daten(){ return db || (db = new Promise(function(ok, nein){ var r = indexedDB.open('b1-' + (firma ? 'firma' : 'beispiel'));
    r.onupgradeneeded = function(){ r.transaction.abort(); }; r.onerror = function(){ nein(new Error('Auf diesem Gerät sind noch keine Daten vorhanden.')); };
    r.onsuccess = function(){ r.result.onversionchange = function(){ r.result.close(); db = null; }; ok(r.result); }; })); }
  function fach(st, art, f){ return daten().then(function(d){ return new Promise(function(ok, nein){ var t = d.transaction(st, art), q = f(t.objectStore(st)); t.oncomplete = function(){ ok(q && q.result); }; t.onerror = t.onabort = function(){ nein(t.error); }; }); }); }
  function sammlung(s){ return fach('d', 'readonly', function(o){ return o.get(s); }).then(function(x){ return x || {}; }); }
  function datei(id){
    return fach('blob', 'readonly', function(o){ return o.get(id); }).then(function(b){ if (b) return b;
      return sammlung('dateien').then(function(l){ var d = l[id] || {}, holen = d.quelle ? fetch('../' + d.quelle) : firma && SERVER ? fetch('../api/datei/' + encodeURIComponent(id), {cache: 'no-store'}) : firma && roh('b1:schluessel') ? fetch('https://api.github.com/repos/' + roh('b1:repo') + '/contents/dateien/' + encodeURIComponent(id) + '?ref=app-daten', {cache: 'no-store', headers: {Authorization: 'Bearer ' + roh('b1:schluessel'), Accept: 'application/vnd.github.raw'}}) : null;
        if (!holen) return null; return holen.then(function(r){ return r.ok ? r.blob() : null; }).then(function(b){ return b && fach('blob', 'readwrite', function(o){ return o.put(b, id); }).then(function(){ return b; }); }); }); });
  }
  // Die App übernimmt Beigelegtes selbst (daten.js, eingangHolen), damit nur eine Stelle in ihre Sammlungen schreibt
  function ablegen(blob, felder){
    var id = Date.now().toString(36) + Math.random().toString(36).slice(2, 7), d = Object.assign({id: id, name: 'Datei', typ: blob.type, groesse: blob.size}, felder);
    return fach('blob', 'readwrite', function(o){ return o.put(blob, id); }).then(function(){ return fach('meta', 'readwrite', function(o){ return o.put(d, 'eingang:' + id); }); }).then(function(){
      try { var k = new BroadcastChannel('b1'); k.postMessage({modus: firma ? 'firma' : 'beispiel', eingang: true}); k.close(); } catch (e) {} return d; });
  }

  // ---------- Auftrag und Rückweg ----------
  var q = new URLSearchParams(location.search), z = q.get('z') || '', auftrag = info.auftrag || {};
  window.B1 = {firma: firma, info: info, roh: roh, nr: q.get('nr') || '', ziel: '../#/' + (/^[\w\/-]{1,90}$/.test(z) ? z : 'auftraege'), sammlung: sammlung, datei: datei, ablegen: ablegen,
    // Angaben zum Auftrag kommen aus dem Speicher des Geräts, nicht aus der Adresse (die Adresse sieht der Webserver)
    auftrag: function(nr){ return auftrag && String(auftrag.nr) === String(nr) ? auftrag : {}; },
    zurueck: function(){ location.href = window.B1.ziel; }};
})();
