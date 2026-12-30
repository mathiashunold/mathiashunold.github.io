/* 3D-Modell für die Kundenseite: ohne Programme, Quellen, Listen und Bearbeitungen, dafür mit dem Aussehen, das der Kunde bekommt
   (Holzart, Beize, Stein, RAL, NCS). Tabellen wie in der 3D-Ansicht. */
const HOLZ = {eiche: ['Eiche', '#B48A5C'], esche: ['Esche', '#D9C4A0'], ahorn: ['Ahorn', '#EADBB9'], buche: ['Buche', '#D8A878'], nussbaum: ['Nussbaum', '#6E4C35'], kirschbaum: ['Kirschbaum', '#A5653F'], fichte: ['Fichte/Tanne', '#E2C792'], kiefer: ['Kiefer/Oregon', '#D49C62'],
  laerche: ['Lärche', '#C98F58'], arve: ['Arve', '#DDBE8D'], ulme: ['Ulme', '#A57B55'], teak: ['Teak', '#9C6B3F'], wenge: ['Wengé', '#3F2D22'], birke: ['Birke', '#E6CFA5']};
const STEIN = {jura: ['Jura-Kalkstein', '#D6C7A9'], kalkstein: ['Kalkstein hellbeige', '#E2D6BF'], travertin: ['Travertin', '#D4C1A0'], sandstein: ['Sandstein', '#C8AD86'], marmor_weiss: ['Marmor weiss', '#E8E7E3'], marmor_schwarz: ['Marmor schwarz', '#28282A'], granit_grau: ['Granit grau', '#8E9196'],
  granit_schwarz: ['Granit schwarz', '#2B2B2D'], granit_beige: ['Granit beige', '#B9AE9C'], quarzit: ['Quarzit hell', '#D5D2CB'], schiefer: ['Schiefer', '#3F4246'], quarz_weiss: ['Quarzkomposit weiss', '#EEEDE8'], quarz_beige: ['Quarzkomposit beige', '#DCCFB6'], quarz_grau: ['Quarzkomposit grau', '#A5A39E'],
  quarz_schwarz: ['Quarzkomposit schwarz', '#2E2E30'], mineral: ['Mineralwerkstoff weiss', '#F1F0EC'], keramik_beton: ['Keramik Betonoptik', '#9D9992'], keramik_marmor: ['Keramik Marmoroptik', '#E6E4DF'], terrazzo: ['Terrazzo hell', '#DAD5CB'], beton: ['Beton grau', '#8F8C86']};
const GLAS = {klar: ['Klarglas', '#CFE3E4'], weiss: ['Weissglas', '#EEF4F4'], satiniert: ['Satiniertes Glas', '#E6ECEC'], grau: ['Grauglas', '#6F7477'], bronze: ['Bronzeglas', '#8A6E55'], rauch: ['Rauchglas', '#55504B'], spiegel: ['Spiegel', '#C9D0D3']};
const glasName = t => /satin|milch|matt/i.test(t) ? 'satiniert' : /spiegel|mirror/i.test(t) ? 'spiegel' : /parsol.*grau|grauglas/i.test(t) ? 'grau' : /bronze/i.test(t) ? 'bronze' : /rauch/i.test(t) ? 'rauch' : /extraklar|optiwhite|weissglas/i.test(t) ? 'weiss' : 'klar';
const HOLZ_RE = [[/eiche|(^|[_\s])ei([_\s]|$)/i, 'eiche'], [/esche/i, 'esche'], [/ahorn/i, 'ahorn'], [/buche/i, 'buche'], [/nuss|(^|_)nb_/i, 'nussbaum'], [/kirsch/i, 'kirschbaum'], [/fichte|(^|_)fi(_|$)|tanne/i, 'fichte'], [/kiefer|oregon|pine|f(oe|ö)hre/i, 'kiefer'], [/l(ae|ä)rche/i, 'laerche'], [/arve/i, 'arve'],
  [/ulme|r(ue|ü)ster/i, 'ulme'], [/teak/i, 'teak'], [/weng/i, 'wenge'], [/birke|multiplex|sperrholz|(^|_)ski(_|$)/i, 'birke']];
const UNI_RE = [[/schwarz|(^|_)sw(_|$)|black|nero/i, '#26262A'], [/anthrazit/i, '#3D4045'], [/weiss|weiß|(^|_)ws(_|$)|white/i, '#F2F1EC'], [/grau|grey|gray/i, '#9A9C9E'], [/granit|stein|beton|marmor/i, '#8E9196'], [/(^|_)alu|chrom|stahl|inox|metall/i, '#B8BCC0'], [/(^|_)gf(_|$)|grundierfolie/i, '#EEEDE8'], [/mdf(?!.*lack)/i, '#B79A73'], [/((^|_)spa_\d|spanplatte|(^|_)sp\d)(?!.*(lack|beschicht|melamin|furn))/i, '#CDB27E']];
const INTERN = /^(Beschläge|Elektro|Bearbeitungen|Bestand.*|Ohne Listeneintrag|Nicht eindeutig)$/;

/** Materialliste für dieses Modell: Betrieb, darüber die Wahl beim Auftrag, Bibliothek eingesetzt */
function listeFuer(f, mid){
  const l = Object.assign({}, (f || {}).mat || {}), a = ((f || {}).auftrag || {})[mid] || {}, bib = (f || {}).bibliothek || {};
  for (const [k, v] of Object.entries(a)) if (v && v.art && v.art !== 'auto') l[k] = Object.assign({}, v, {imAuftrag: true});
  for (const [k, e] of Object.entries(l)) if (e && e.materialId) { let m = bib[e.materialId]; const h = e.materialId.replace(/^(holz|stein)-/, '');
    if (!m && /^holz-/.test(e.materialId) && HOLZ[h]) m = {name: HOLZ[h][0], art: 'holz', holz: h, farbe: HOLZ[h][1]}; else if (!m && /^stein-/.test(e.materialId) && STEIN[h]) m = {name: STEIN[h][0], art: 'stein', stein: h, farbe: STEIN[h][1]}; if (m) l[k] = Object.assign({}, m, e, {farbe: e.farbe || m.farbe}); }
  return l;
}
const beizText = b => !b ? '' : ({grau: 'grau gebeizt', schwarz: 'schwarz gebeizt', weiss: 'weiss gebeizt', dunkel: 'dunkel gebeizt'})[b.art] || 'gebeizt' + (b.art === 'ral' ? ' RAL ' + b.wert : b.art === 'ncs' ? ' NCS ' + b.wert : '');
/** {farbe, holz, glas, text} oder null, wenn das Material nichts über sein Aussehen verrät */
function aussehen(code, name, l){
  const e = l[code] || l[name];
  if (e) {
    const text = !e.imAuftrag ? '' : e.materialId && e.name ? e.name : e.art === 'glas' && GLAS[e.glas] ? GLAS[e.glas][0] : e.ral ? 'RAL ' + e.ral : e.ncs ? 'NCS ' + e.ncs : e.art === 'holz' && HOLZ[e.holz] ? [HOLZ[e.holz][0], beizText(e.beize)].filter(Boolean).join(' ') : e.art === 'stein' && STEIN[e.stein] ? STEIN[e.stein][0] : '';
    if (e.art === 'holz' && HOLZ[e.holz]) return {farbe: e.farbe || HOLZ[e.holz][1], holz: true, text}; if (e.art === 'stein' && STEIN[e.stein]) return {farbe: e.farbe || STEIN[e.stein][1], text};
    if (e.art === 'glas') return {farbe: e.farbe || GLAS[GLAS[e.glas] ? e.glas : 'klar'][1], glas: e.glas !== 'spiegel', text}; if (e.art === 'uni' && e.farbe) return {farbe: e.farbe, text};
  }
  const t = (code || '') + ' ' + (name || ''); if (/glas|spiegel/i.test(t)) return {farbe: GLAS[glasName(t)][1], glas: glasName(t) !== 'spiegel'};
  for (const [re, h] of HOLZ_RE) if (re.test(t)) return {farbe: HOLZ[h][1], holz: true}; for (const [re, f] of UNI_RE) if (re.test(t)) return {farbe: f}; return null;
}
const mm = v => { const n = parseFloat(String(v ?? '').replace(',', '.')); return isFinite(n) ? n : 0; }, merkmale = a => Object.assign({color: a.farbe}, a.holz ? {holz: 1} : {}, a.glas ? {glas: 1} : {});
export function kundenModell(daten, mid, farben){
  const D = JSON.parse(JSON.stringify(daten)), L = ((l, A) => A ? A.erkannte(l, D) : l)(listeFuer(farben, mid), globalThis.AUSSEHEN), wahl = ((farben || {}).auftrag || {})[mid] || {}, gruppen = D.groups || [], teile = [], tf = {}, laenge = {};
  for (const p of D.parts) {
    const art = p[5] || '', g = p[0] >= 0 ? gruppen[p[0]] : null, x = p[12] && typeof p[12] === 'object' ? p[12] : null; if (art === 'mach') continue; const i = teile.length;
    if (!['hw', 'el', 'bst'].includes(art)) {
      const e = (g ? (g.upos || []).map(u => `pos:${mid}:${g.hpos}.${u}`) : p[6] && x && x.dims ? [`teil:${mid}:${p[2] || '-'}:${p[6]}:${x.dims.join('x')}`] : []).map(k => wahl[k]).find(e => e && e.art && e.art !== 'auto' && e.farbe), a = e ? {farbe: e.farbe, holz: e.art === 'holz', glas: e.art === 'glas' && e.glas !== 'spiegel'} : x && x.mat ? aussehen('', x.mat, L) : null;
      if (a) tf[i] = merkmale(a);
    }
    if (!g && x && x.dims && mm(x.dims[0])) laenge[i] = mm(x.dims[0]);
    teile.push([p[0], p[1], p[2], '', p[4], art, p[6] || '', p[7] || 0, p[8] || 0]);
  }
  return {fmt: D.fmt, V: D.V, I: D.I, protos: D.protos, parts: teile, groups: gruppen.map(g => ({hpos: g.hpos, upos: g.upos, bez: g.bez, l: g.l, b: g.b, d: g.d})), teilfarben: tf, laenge,
    mats: D.mats.map(m => { const a = INTERN.test(m.label || '') || /^__/.test(m.code || '') ? null : aussehen(m.code || '', m.label || '', L); return Object.assign({label: (m.label || '') + (a && a.text ? ', ' + a.text : ''), color: m.color}, a ? merkmale(a) : {}); })};
}
