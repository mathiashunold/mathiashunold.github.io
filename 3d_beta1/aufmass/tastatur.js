/* Bildschirmtastatur: hält das Feld, in das man tippt, sichtbar und schiebt feste Eingabefenster über die Tastatur. */
(function(){
  const vv = window.visualViewport; if (!vv) return;
  const lage = () => (screen.orientation && screen.orientation.type) || (screen.width > screen.height ? 'quer' : 'hoch'), HOCH = {[lage()]: vv.height};
  const istFeld = el => el && /^(INPUT|TEXTAREA|SELECT)$/.test(el.tagName) && !/^(checkbox|radio|file|button|submit)$/.test(el.type || '');
  const tastaturOffen = () => vv.height < (HOCH[lage()] || vv.height) * 0.8;
  function fest(){
    const unten = Math.max(0, innerHeight - vv.height - vv.offsetTop), offen = tastaturOffen() && istFeld(document.activeElement);
    document.querySelectorAll('.eingabe').forEach(d => {
      d.style.bottom = unten > 40 ? (unten + 8) + 'px' : '';
      d.classList.toggle('tastatur', offen);
      d.style.maxHeight = offen ? Math.max(160, vv.height - 16) + 'px' : '';
    });
  }
  function zeigen(){
    const el = document.activeElement; if (!istFeld(el) || el.closest('.eingabe')) return;
    const r = el.getBoundingClientRect(), kopf = document.querySelector('.top'), kh = kopf ? kopf.getBoundingClientRect().bottom : 0;
    const oben = vv.offsetTop + Math.max(kh, 0) + 12, unten = vv.offsetTop + vv.height - 16;
    if (r.bottom > unten) scrollBy({top: r.bottom - unten + 40, behavior: 'smooth'});
    else if (r.top < oben) scrollBy({top: r.top - oben - 20, behavior: 'smooth'});
  }
  let t = null;
  const spaeter = () => { clearTimeout(t); t = setTimeout(() => { if (!tastaturOffen() || !istFeld(document.activeElement)) HOCH[lage()] = Math.max(HOCH[lage()] || 0, vv.height); fest(); zeigen(); window.dispatchEvent(new Event('tastatur')); }, 150); };
  vv.addEventListener('resize', spaeter); addEventListener('resize', spaeter);
  vv.addEventListener('scroll', fest);
  document.addEventListener('focusin', ev => { if (istFeld(ev.target)) setTimeout(spaeter, 300); });
})();
