// Beta-Erscheinungsbild für Türaufmass und Planaufmass (Wunsch Mathias 30.11.: Beta-Seite einheitlich und kundenfreundlich).
// Nur wenn mit dem Beta-Passwort angemeldet (localStorage beta=1): Schrift, Akzentfarbe der Firma (Verwaltung), eckige Karten,
// helle/dunkle Ansicht wie in der Beta-Oberfläche (beta-thema). Ohne Beta bleibt alles wie bisher. Synchron im <head> laden (kein Flackern).
(function(){
  try {
    if (localStorage.getItem('beta') !== '1') return;
    var d = document.documentElement, dunkel = localStorage.getItem('beta-thema') === 'dunkel';
    d.classList.add('beta-look'); d.setAttribute('data-theme', dunkel ? 'dark' : 'light');
    var f = {}; try { f = JSON.parse(localStorage.getItem('beta-firma') || '{}') || {}; } catch(e){}
    var a = /^#[0-9a-f]{6}$/i.test(f.akzent || '') ? f.akzent : '#8E7861';
    var mische = function(h, z, t){ var x = parseInt(h.slice(1), 16), y = parseInt(z.slice(1), 16);
      return '#' + [16, 8, 0].map(function(s){ var p = x >> s & 255, q = y >> s & 255; return ('0' + Math.round(p + (q - p) * t).toString(16)).slice(-2); }).join(''); };
    d.style.setProperty('--accent', dunkel ? a : mische(a, '#000000', .15));
    d.style.setProperty('--b-akzent', a);
    var src = (document.currentScript && document.currentScript.src) || 'beta-look.js';
    document.write('<link rel="stylesheet" href="' + src.replace(/beta-look\.js(\?.*)?$/, 'beta-look.css') + '">');
    var m = document.querySelector('meta[name=theme-color]'); if (m) m.content = dunkel ? '#000000' : '#ffffff';
    // «‹ Zur Übersicht» führt in der Beta zurück zum Auftrag (Ticket #5, 07.12.: Aufmass ist kein Menüpunkt mehr), ohne Nr. zur Auftragsliste
    document.addEventListener('click', function(ev){ var z = ev.target && ev.target.closest && ev.target.closest('a[href="./"]'); if (!z) return;
      var nr = new URLSearchParams(location.search).get('nr') || ''; z.setAttribute('href', nr ? './#/auftrag/' + encodeURIComponent(nr.split('-')[0]) : './#/auftraege'); }, true);
  } catch(e){}
})();
