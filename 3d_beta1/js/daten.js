/* Datenhaltung. Jede Sammlung ist ein Verzeichnis {id: Eintrag}. Jeder Eintrag trägt «zeit» (letzte Änderung) und bei Löschung «weg».
   Alles liegt auf dem Gerät (IndexedDB) und funktioniert offline. Im Firmenbetrieb wird zusätzlich mit einem privaten Speicher
   abgeglichen: entweder mit dem Branch «app-daten» eines privaten GitHub-Repos («Fern») oder mit dem eigenen Server
   («tauschen», siehe js/server.js und server/). Alles andere im Programm merkt davon nichts. */
import {neueId, jetzt, ls} from './kern.js';
import {FEST, unterschied, einsAus, mische} from './mischen.js';
import {STANDARD} from './standard.js';
import {SERVER, Server, ruf as serverRuf} from './server.js';

export const SAMMLUNGEN = ['einstellungen', 'team', 'kontakte', 'auftraege', 'belege', 'eingang', 'bestellungen', 'artikel', 'bewegungen', 'zeiten', 'plan', 'abwesend', 'aufgaben', 'notizen', 'dateien', 'abnahmen', 'maengel', 'spesen', 'modelle', 'vorlagen', 'kundenlinks', 'rueckmeldungen', 'protokoll'];
export const S = Object.fromEntries(SAMMLUNGEN.map(s => [s, {}]));
export const zustand = {modus: null, ich: null, stand: 'lokal', fehler: '', letzte: null, rev: 0, direkt: false, gesperrt: [], beta: [], tickets: {wartet: [], liste: [], stand: ''}};   // direkt: ohne Zwischenspeicher (beim Anlegen der Beispieldaten)
const hoerer = new Set(); export const beiAenderung = f => { hoerer.add(f); return () => hoerer.delete(f); };
const melde = was => { zustand.rev++; for (const f of hoerer) f(was); };

// ---------- IndexedDB ----------
let db;
const oeffne = name => new Promise((ok, err) => { const r = indexedDB.open(name, 1); r.onupgradeneeded = () => { r.result.createObjectStore('d'); r.result.createObjectStore('blob'); r.result.createObjectStore('meta'); }; r.onsuccess = () => ok(r.result); r.onerror = () => err(r.error); });
const idb = (st, art, f) => new Promise((ok, err) => { const t = db.transaction(st, art), r = f(t.objectStore(st)); t.oncomplete = () => ok(r && r.result); t.onerror = () => err(t.error); t.onabort = () => err(t.error); });
export const blobSetzen = (id, b) => idb('blob', 'readwrite', s => s.put(b, id));
export const blobWeg = async (vor, nicht = []) => { const l = await idb('blob', 'readonly', s => s.getAllKeys(IDBKeyRange.bound(vor, vor + '\uffff'))); for (const k of l || []) if (!nicht.includes(k)) await idb('blob', 'readwrite', s => s.delete(k)); };
export const blobLokal = id => idb('blob', 'readonly', s => s.get(id));
const metaSetzen = (k, v) => idb('meta', 'readwrite', s => s.put(v, k)), metaLesen = k => idb('meta', 'readonly', s => s.get(k));

// ---------- Lesen ----------
/** Zwischenspeicher für Auswertungen: gilt, bis sich irgendwo Daten ändern (zustand.rev). Was herauskommt, nicht verändern. */
const MERK = new Map(); let merkRev = -1;
export function merke(k, f){ if (zustand.direkt) return f(); if (merkRev !== zustand.rev) { MERK.clear(); merkRev = zustand.rev; } if (!MERK.has(k)) MERK.set(k, f()); return MERK.get(k); }
/** Nach einem oder mehreren Schlüsseln geordnet: {schlüssel: [Einträge]} */
export const ordne = (l, f) => { const m = Object.create(null); for (const x of l) for (const k of [f(x)].flat()) if (k) (m[k] = m[k] || []).push(x); return m; };
/** Alle Einträge einer Sammlung ohne die gelöschten, jedes Mal eine eigene Liste */
export const alle = s => merke(s, () => Object.values(S[s]).filter(x => !x.weg)).slice();
export const hole = (s, id) => { const x = id && S[s][id]; return x && !x.weg ? x : null; };
/** Einstellungen eines Abschnitts; was die Firma nicht gesetzt hat, kommt aus dem Standard */
export const eigeneE = k => { const x = S.einstellungen[k], st = STANDARD[k]; return Array.isArray(st) ? (x && x.liste) || st : Object.assign({}, st, x || {}); };
/** Wie eigeneE. Module, die die Verwaltung des Servers nicht freigibt, sind hier immer aus (zustand.gesperrt). */
export const E = k => k === 'module' && zustand.gesperrt.length ? Object.assign(eigeneE(k), Object.fromEntries(zustand.gesperrt.map(m => [m, false]))) : eigeneE(k);
export function eSetzen(k, wert){ speichere('einstellungen', Array.isArray(STANDARD[k]) ? {id: k, liste: wert} : Object.assign({}, S.einstellungen[k], wert, {id: k})); }
/** So heissen die Einstellungen im Änderungsverlauf */
export const EINSTNAME = {firma: 'Firma und Logo', app: 'Firma und Logo', mitteilung: 'Mitteilung an alle', kundenseite: 'Kundenseite', konto: 'Bank und QR-Rechnung', ebill: 'eBill', mwst: 'MWST', mwstperioden: 'MWST-Abrechnungen', konten: 'Buchhaltung', zahlung: 'Fristen und Teilzahlungen', mahnung: 'Mahnungen', texte: 'Texte auf Belegen', nummern: 'Nummern', arbeit: 'Arbeiten und Ansätze', zuschlag: 'Zuschläge', phasen: 'Schritte eines Auftrags', einheiten: 'Einheiten', kategorien: 'Kategorien im Lager', lagerorte: 'Lagerorte', kostenarten: 'Kostenarten', garantie: 'Abnahme und Garantie', service: 'Service', spesen: 'Spesen', arbeitszeit: 'Arbeitszeit und Ferien', ziele: 'Ziele und Fixkosten', skizze: '3D aus Skizze', module: 'Bereiche', rollen: 'Gruppen und Rechte'};

// ---------- Schreiben ----------
/* Im Speicher der Firma liegt eine Sammlung entweder in einer Datei (Stammdaten) oder je Monat in einer eigenen. So überträgt
   eine Stempelung oder eine Zahlung nur ein kleines Stück. Wechselt der Monat eines Eintrags, gilt überall die neuere Fassung. */
const STAMM = ['einstellungen', 'team', 'kontakte', 'artikel', 'abwesend', 'vorlagen'], NACH = {zeiten: 'tag', plan: 'tag', bewegungen: 'datum', protokoll: 'zeit'};
const stueck = (s, x) => STAMM.includes(s) ? s : s + '/' + (String(x[NACH[s] || 'erstellt'] || '').slice(0, 7) || 'ohne');
const inhaltVon = t => { const s = t.split('/')[0]; return s === t ? S[s] : Object.fromEntries(Object.entries(S[s]).filter(([, x]) => stueck(s, x) === t)); };
const offen = new Set(), TAB = neueId(); let spTimer;   // offen: Dateien, die noch übertragen werden müssen
const kanal = 'BroadcastChannel' in self ? new BroadcastChannel('b1') : null;   // mehrere offene Fenster auf demselben Gerät
const sende = m => { try { kanal && kanal.postMessage(Object.assign({modus: zustand.modus}, m)); } catch(e) { /* das andere Fenster liest beim nächsten Laden */ } };
if (kanal) kanal.onmessage = ({data: m}) => { if (!zustand.modus || m.modus !== zustand.modus) return; if (m.neu) { location.reload(); return; } if (m.eingang) { eingangHolen(); return; } for (const [s, x] of m.l) if (S[s]) S[s][x.id] = S[s][x.id] ? einsAus(S[s][x.id], x) : x; melde('fern'); };
/** Jetzt, aber sicher nach der Fassung, die schon da ist: Auch wenn die Uhr dieses Geräts nachgeht, gilt die neue Änderung. */
const nachher = z => { const j = jetzt(); return z && z >= j ? new Date(Date.parse(z) + 1).toISOString() : j; };
export function speichere(s, x, text){
  x.id = x.id || neueId(); const alt = S[s][x.id]; x.zeit = nachher(alt && alt.zeit); if (!x.erstellt) { x.erstellt = x.zeit; x.von = x.von || zustand.ich || ''; }
  if (!alt) delete x._f; else { const f = Object.assign({}, alt._f); for (const p of alt === x ? Object.keys(x).filter(k => !FEST.includes(k)) : unterschied(alt, x, '', [])) { for (const q of Object.keys(f)) if (q.startsWith(p + '.')) delete f[q]; f[p] = x.zeit; } x._f = f; }
  S[s][x.id] = x; const l = [[s, x]];
  if (s === 'einstellungen') { text = text || 'Einstellungen geändert: ' + (EINSTNAME[x.id] || x.id); const ab = new Date(Date.now() - 9e5).toISOString(); if (Object.values(S.protokoll).some(p => p.zeit > ab && p.text === text && p.wer === (zustand.ich || ''))) text = ''; }
  if (text) { const id = neueId(), z = jetzt(), p = S.protokoll[id] = {id, zeit: z, erstellt: z, wer: zustand.ich || '', text, s, ref: x.id}; l.push(['protokoll', p]); ablegen('protokoll', [p]); }
  ablegen(s, [x]); sende({l}); melde(s); return x;
}
export const loesche = (s, id, text) => { const x = S[s][id]; if (x) speichere(s, Object.assign({}, x, {weg: true}), text); };
const samml = p => p.slice(4, -5).split('/')[0], shas = {};   // shas: welche Fassung jeder Datei auf diesem Gerät schon eingeflossen ist
/** Sammlung samt Fassungen in einem Zug ablegen, damit beides immer zusammenpasst */
const ablage = s => { const h = Object.fromEntries(Object.entries(shas).filter(([p]) => samml(p) === s)); return idb('d', 'readwrite', st => { st.put(h, s + ':sha'); return st.put(S[s], s); }); };
let idbKette = Promise.resolve(); const wartet = new Set();
function ablegen(s, geaendert){
  if (zustand.modus === 'firma') { for (const x of geaendert) offen.add(SERVER ? s + '/' + x.id : stueck(s, x)); clearTimeout(spTimer); spTimer = setTimeout(abgleich, 1500); }
  if (wartet.has(s)) return; wartet.add(s); const hier = db;   // viele Änderungen im selben Augenblick ergeben ein einziges Ablegen
  idbKette = idbKette.then(async () => { wartet.delete(s); if (hier !== db) return; await ablage(s); if (zustand.modus === 'firma') await metaSetzen('offen:' + TAB, [...offen]); }).catch(e => { zustand.stand = 'fehler'; zustand.fehler = 'Der Speicher dieses Geräts meldet: ' + (e && e.message); melde('stand'); });
}
export const fertigGespeichert = () => idbKette;
/** Vom Protokoll bleiben auf dem Gerät rund 100 Tage (immer ganze Monate), im Speicher der Firma alles */
const altAb = () => new Date(Date.now() - 100 * 864e5).toISOString().slice(0, 7), zuAlt = p => { const m = /^app\/protokoll\/(\d{4}-\d{2})\.json$/.exec(p); return !!m && m[1] < altAb(); };

// ---------- Speicherort der Firma ----------
const DB = 'app-daten';
const zu64 = roh => { let t = ''; for (let i = 0; i < roh.length; i += 32768) t += String.fromCharCode(...roh.subarray(i, i + 32768)); return btoa(t); };
const b64 = s => zu64(new TextEncoder().encode(s)), blob64 = async b => zu64(new Uint8Array(await b.arrayBuffer()));
const zuPfad = p => p.split('/').map(encodeURIComponent).join('/');
export const Fern = {
  repo: () => SERVER ? 'betrieb' : ls.get('repo') || '', schluessel: () => ls.get('schluessel') || '', zuletzt: null,
  bereit: () => SERVER || !!(Fern.repo() && Fern.schluessel()),
  async ruf(art, pfad, body, roh){
    if (SERVER) return serverRuf(art, 'repos/betrieb' + pfad, body, {blob: roh, kopf: roh ? {Accept: 'application/vnd.github.raw'} : {}});
    const r = await fetch('https://api.github.com/repos/' + Fern.repo() + pfad, {method: art, cache: 'no-store', headers: Object.assign({Authorization: 'Bearer ' + Fern.schluessel(), Accept: roh ? 'application/vnd.github.raw' : 'application/vnd.github+json'}, body ? {'Content-Type': 'application/json'} : {}), body: body && JSON.stringify(body)}).catch(() => { throw Object.assign(new Error('Der Datenspeicher ist gerade nicht erreichbar.'), {netz: true}); });
    if (r.status === 404) return null;
    if (!r.ok) throw Object.assign(new Error(r.status === 401 ? 'Der Zugangsschlüssel gilt nicht (mehr).' : r.status === 403 || r.status === 429 ? (r.headers.get('x-ratelimit-remaining') === '0' || r.status === 429 ? 'Der Datenspeicher ist ausgelastet, es geht in ein paar Minuten weiter.' : 'Der Zugangsschlüssel darf hier nicht schreiben.') : 'Der Datenspeicher meldet Fehler ' + r.status + '.'), {status: r.status, netz: r.status >= 500});
    return roh ? r.blob() : r.status === 204 ? {} : r.json();
  },
  /** Welche Fassung jede Datei hat: {pfad: sha}, null = Speicher noch leer. Ohne Änderung genügt eine Abfrage. */
  async liste(){
    const ref = await Fern.ruf('GET', '/git/ref/heads/' + DB), v = Fern.zuletzt; if (!ref) return null; if (v && v.commit === ref.object.sha) return v.l;
    const a = ((await Fern.ruf('GET', '/git/trees/' + ref.object.sha)).tree || []).find(x => x.path === 'app' && x.type === 'tree');
    const l = !a ? {} : v && v.app === a.sha ? v.l : Object.fromEntries(((await Fern.ruf('GET', '/git/trees/' + a.sha + '?recursive=1')).tree || []).filter(x => x.type === 'blob').map(x => ['app/' + x.path, x.sha]));
    Fern.zuletzt = {commit: ref.object.sha, app: a && a.sha, l}; return l;
  },
  async anlegen(){   // leerer Branch nur mit Daten
    const b = await Fern.ruf('POST', '/git/blobs', {content: 'Daten der Betriebssoftware. Nicht von Hand ändern.\n', encoding: 'utf-8'});
    const t = await Fern.ruf('POST', '/git/trees', {tree: [{path: 'LIESMICH.txt', mode: '100644', type: 'blob', sha: b.sha}]});
    const c = await Fern.ruf('POST', '/git/commits', {message: 'Datenspeicher angelegt', tree: t.sha, parents: []});
    await Fern.ruf('POST', '/git/refs', {ref: 'refs/heads/' + DB, sha: c.sha}); Fern.zuletzt = null; return Fern.liste();
  },
  lies: async sha => JSON.parse(await (await Fern.ruf('GET', '/git/blobs/' + sha, null, true)).text()),
  schreib: async (pfad, inhalt64, sha, text) => { const r = await Fern.ruf('PUT', '/contents/' + zuPfad(pfad), {message: text, content: inhalt64, branch: DB, ...(sha ? {sha} : {})}); if (!r) throw new Error('Der Datenspeicher ist nicht mehr da.'); return r.content.sha; },
  /** Mehrere Dateien in einem Schritt, aufbauend auf dem zuletzt gelesenen Stand; war jemand schneller, meldet GitHub 422 */
  async schreibViele(l, text){
    const vor = Fern.zuletzt.commit, aus = {}, r = [...l], eins = async () => { for (let x; (x = r.shift());) aus[x[0]] = (await Fern.ruf('POST', '/git/blobs', {content: x[1], encoding: 'base64'})).sha; }; await Promise.all([eins(), eins(), eins(), eins()]);
    const t = await Fern.ruf('POST', '/git/trees', {base_tree: vor, tree: Object.entries(aus).map(([path, sha]) => ({path, mode: '100644', type: 'blob', sha}))});
    const c = await Fern.ruf('POST', '/git/commits', {message: text, tree: t.sha, parents: [vor]}); await Fern.ruf('PATCH', '/git/refs/heads/' + DB, {sha: c.sha, force: false}); return aus;
  },
  datei: pfad => SERVER && pfad.startsWith('dateien/') ? serverRuf('GET', 'datei/' + encodeURIComponent(pfad.slice(8)), null, {blob: true}) : Fern.ruf('GET', '/contents/' + zuPfad(pfad) + '?ref=' + DB, null, true),
  /** Alle Dateien eines Zweigs: {commit, l: {Pfad: sha}}, null = Zweig gibt es nicht */
  async baum(zweig){ const r = await Fern.ruf('GET', '/git/ref/heads/' + zweig); if (!r) return null; return {commit: r.object.sha, l: Object.fromEntries((((await Fern.ruf('GET', '/git/trees/' + r.object.sha + '?recursive=1')) || {}).tree || []).filter(x => x.type === 'blob').map(x => [x.path, x.sha]))}; },
  /** Dateien neben den Sammlungen ablegen: l = [[Pfad, sha des vorhandenen Inhalts oder null, neuer Inhalt base64]] */
  async beilegen(l, text){
    const e = []; for (const [path, sha, inhalt] of l) e.push({path, mode: '100644', type: 'blob', sha: sha || (await Fern.ruf('POST', '/git/blobs', {content: inhalt, encoding: 'base64'})).sha});
    for (let v = 0; ; v++) { const r = await Fern.ruf('GET', '/git/ref/heads/' + DB), t = await Fern.ruf('POST', '/git/trees', {base_tree: r.object.sha, tree: e}), c = await Fern.ruf('POST', '/git/commits', {message: text, tree: t.sha, parents: [r.object.sha]});
      try { await Fern.ruf('PATCH', '/git/refs/heads/' + DB, {sha: c.sha, force: false}); return; } catch(x) { if (x.status !== 422 && x.status !== 409 || v > 5) throw x; await new Promise(ok => setTimeout(ok, 300 * (v + 1))); } }
  },
  b64, blob64, DB
};
/** Gibt es im verbundenen Speicher ein bisheriges System zum Übernehmen? Einmal je Start gefragt, null = noch nicht bekannt. */
let alt = null; export const altBekannt = () => alt;
export async function altSuchen(){ if (SERVER) return alt = false; if (alt == null) { alt = false; try { alt = !!await Fern.ruf('GET', '/git/ref/heads/kontrolle'); } catch(e) { alt = null; } } return alt; }
// ---------- Meldungen an die Betreuung (nur eigener Server) ----------
/** Schickt, was auf diesem Gerät noch wartet. Die Kennung sorgt dafür, dass nichts doppelt entsteht. */
async function ticketsSenden(){
  const rest = []; for (const k of ((await idb('meta', 'readonly', st => st.getAllKeys())) || []).filter(k => /^ticket:/.test(k))) {
    const t = await metaLesen(k); if (!t || t.person !== zustand.ich) continue; try { await Server.ticket(t); await idb('meta', 'readwrite', st => st.delete(k)); } catch(e) { rest.push(Object.assign(t, {fehler: e.netz ? '' : e.message})); } } zustand.tickets.wartet = rest;
}
async function ticketsHolen(){ const r = await Server.tickets(); zustand.tickets.liste = r.liste; zustand.tickets.stand = r.stand; await metaSetzen('tickets', {liste: r.liste, stand: r.stand}); }
/** Neue Meldung: zuerst auf dem Gerät sichern, dann senden. Antwortet mit dem Ticket oder null, solange es wartet. */
export async function ticketMelden(t){ await metaSetzen('ticket:' + t.id, t); try { await ticketsSenden(); await ticketsHolen(); } catch(e) { /* der nächste Abgleich holt es nach */ } melde('fern'); return zustand.tickets.liste.find(x => x.id === t.id) || null; }
let laeuft = null, nochmal = false;
/** Abgleich mit dem eigenen Server: eigene Änderungen hin, Änderungen der anderen zurück. Der Server prüft die Rechte jeder Änderung. */
async function tauschen(){
  let neu = false, m = (await metaLesen('server')) || {};
  for (let erste = true; erste || offen.size; erste = false) {
    const l = [...offen].slice(0, 400), ein = {}; for (const t of l) { const [s, id] = t.split('/'), x = S[s] && S[s][id]; offen.delete(t); if (x) (ein[s] = ein[s] || []).push(x); }
    let r; try { r = await Server.abgleich({ich: zustand.ich || ls.get('ich') || '', seit: m.rev || 0, sicht: m.sicht || '', eintraege: ein}); } catch(e) { for (const t of l) offen.add(t); throw e; }
    const b = new Set(), hier = zustand.modus === 'firma'; if (!hier) return false;
    if (r.voll) { for (const s of SAMMLUNGEN) { const alt = S[s]; S[s] = Object.fromEntries((r.eintraege[s] || []).map(x => [x.id, x])); for (const t of offen) { const [o, id] = t.split('/'); if (o === s && alt[id]) S[s][id] = S[s][id] ? einsAus(alt[id], S[s][id]) : alt[id]; } b.add(s); } neu = true; }
    else for (const [s, n] of Object.entries(r.eintraege)) if (S[s]) { for (const x of n) { const alt = S[s][x.id]; if (!alt || alt.zeit !== x.zeit || !alt.pw !== !x.pw) neu = true; S[s][x.id] = alt && offen.has(s + '/' + x.id) ? einsAus(alt, x) : x; } b.add(s); }
    for (const {s, id, statt} of r.nein || []) { if (statt) S[s][id] = statt; else delete S[s][id]; b.add(s); neu = true; } for (const [s, id] of r.weg || []) if (S[s] && S[s][id]) { delete S[s][id]; b.add(s); neu = true; }
    zustand.rev++; await idbKette; for (const s of b) await ablage(s); zustand.tickets.fern = r.tickets || ''; m = {rev: r.rev, sicht: r.sicht, gesperrt: r.gesperrt || [], beta: r.beta || []}; if (String([m.gesperrt, '|', m.beta]) !== String([zustand.gesperrt, '|', zustand.beta])) { zustand.gesperrt = m.gesperrt; zustand.beta = m.beta; zustand.rev++; neu = true; } await metaSetzen('server', m); await metaSetzen('offen:' + TAB, [...offen]); if ((r.nein || []).length) melde('abgelehnt');
  }
  return neu;
}
export const nochOffen = () => offen.size + zustand.tickets.wartet.length + alle('dateien').filter(d => d.lokal === zustand.geraet && !d.oben).length;
/** Neuere Dateien lesen und zusammenführen; antwortet, ob etwas dazukam */
async function holen(){
  const l = (await Fern.liste()) || (await Fern.anlegen()) || {}, an = Object.keys(l).filter(p => shas[p] !== l[p] && S[samml(p)] && !zuAlt(p)), b = new Set();
  for (let i = 0; i < an.length; i += 6) for (const [p, f] of await Promise.all(an.slice(i, i + 6).map(async p => [p, await Fern.lies(l[p])]))) { const s = samml(p); S[s] = mische(S[s], f); shas[p] = l[p]; b.add(s); zustand.rev++; }
  for (const s of b) await ablage(s); return b.size > 0;
}
export function abgleich(){
  if (zustand.modus !== 'firma' || !Fern.bereit()) return Promise.resolve();
  if (laeuft) { nochmal = true; return laeuft; }
  laeuft = (async () => {
    if (!navigator.onLine) { zustand.stand = 'offline'; melde('stand'); return; }
    zustand.stand = 'laeuft'; melde('stand');
    try {
      if (SERVER) await ticketsSenden().catch(() => {});   // zuerst: Eine Meldung soll auch ankommen, wenn der Abgleich gerade nicht geht
      let neu = SERVER ? await tauschen() : await holen(), versuch = 0; if (SERVER && zustand.modus === 'firma' && zustand.tickets.fern !== zustand.tickets.stand) neu = await ticketsHolen().then(() => true, () => neu); const zuTun = new Set(SERVER ? [] : offen), pfad = t => 'app/' + t + '.json';
      while (zuTun.size) {
        const l = [...zuTun].slice(0, 60), text = l.length > 3 ? l.length + ' Bereiche' : l.join(', '); for (const t of l) { offen.delete(t); zuTun.delete(t); }
        const inhalt = l.map(t => [pfad(t), b64(JSON.stringify(inhaltVon(t)))]);
        try {
          if (l.length <= 2) for (const [p, i] of inhalt) shas[p] = await Fern.schreib(p, i, shas[p], text); else Object.assign(shas, await Fern.schreibViele(inhalt, text));
          for (const s of new Set(l.map(t => t.split('/')[0]))) await ablage(s); if (zuTun.size) await holen();
        } catch(e) { for (const t of l) { offen.add(t); zuTun.add(t); } if (e.status !== 409 && e.status !== 422 || ++versuch > 8) throw e;   // jemand war schneller: neu lesen, zusammenführen, nochmals
          await new Promise(ok => setTimeout(ok, 120 + Math.random() * 400 * versuch)); Fern.zuletzt = null; const da = (await Fern.liste()) || {}; for (const t of l) if (!da[pfad(t)]) delete shas[pfad(t)]; neu = await holen() || neu; }
      }
      for (const d of alle('dateien').filter(d => d.lokal === zustand.geraet && !d.oben)) {   // Fotos und PDF dieses Geräts nachreichen
        const b = await blobLokal(d.id); if (!b) continue;
        try { SERVER ? await Server.hoch(d.id, b) : await Fern.schreib('dateien/' + d.id, await blob64(b), null, 'Datei'); } catch(e) { if (e.status !== 422) throw e; }
        speichere('dateien', Object.assign({}, S.dateien[d.id], {oben: true}));
      }
      await metaSetzen('offen:' + TAB, [...offen]); zustand.stand = 'gut'; zustand.fehler = ''; zustand.letzte = jetzt(); melde(neu ? 'fern' : 'stand');
    } catch(e) { if (!e.status && !e.netz) console.error(e); zustand.stand = e.netz || !navigator.onLine ? 'offline' : 'fehler'; zustand.fehler = e.message; melde(SERVER && (e.status === 401 || e.start) ? 'anmelden' : 'stand'); }
  })().finally(() => { laeuft = null; if (nochmal) { nochmal = false; clearTimeout(spTimer); spTimer = setTimeout(abgleich, 1000); } });
  return laeuft;
}
/** Wartet, bis die Änderungen einer Sammlung im Speicher der Firma stehen; false, wenn das gerade nicht geht */
export async function uebertragen(s){ if (zustand.modus !== 'firma') return true; for (let i = 0; i < 8; i++) { await idbKette; await abgleich(); if (zustand.stand !== 'gut') return false; if (![...offen].some(t => t.split('/')[0] === s)) return true; } return false; }
export async function dateiInhalt(id){
  let b = await blobLokal(id); if (b) return b; const q = (S.dateien[id] || {}).quelle;
  if (q) { try { const r = await fetch(q); if (r.ok) { b = await r.blob(); await blobSetzen(id, b); return b; } } catch(e) { /* offline: Bild fehlt */ } }
  if (zustand.modus === 'firma' && Fern.bereit()) { b = await Fern.datei('dateien/' + id); if (b) { b = b.slice(0, b.size, (S.dateien[id] || {}).typ || ''); await blobSetzen(id, b); } }
  return b || null;
}
export async function dateiAblegen(f, felder){
  const id = neueId(); await blobSetzen(id, f);
  return speichere('dateien', Object.assign({id, name: f.name || 'Datei', typ: f.type, groesse: f.size, lokal: zustand.geraet}, felder));
}

// ---------- Start ----------
/** Aufmass und 3D-Ansicht sind eigene Fenster und legen ihre PDF und Bilder nur ab; hier werden sie zu Dateien des Auftrags */
async function eingangHolen(){
  for (const k of ((await idb('meta', 'readonly', st => st.getAllKeys())) || []).filter(k => /^eingang:/.test(k))) { const d = await metaLesen(k); await idb('meta', 'readwrite', st => st.delete(k)); if (!d || S.dateien[d.id]) continue;
    if (d.werkzeug) for (const x of alle('dateien')) if (x.auftrag === d.auftrag && x.werkzeug === d.werkzeug && x.name === d.name) loesche('dateien', x.id);   // dasselbe Blatt nochmals ausgegeben: nur die neueste Fassung behalten
    speichere('dateien', Object.assign({lokal: zustand.geraet}, d)); if (d.art === 'vorschau' && S.modelle[d.modell]) speichere('modelle', Object.assign({}, S.modelle[d.modell], {bild: d.id})); }
}
export async function starte(modus){
  await idbKette; zustand.modus = modus; ls.set('modus', modus);
  zustand.geraet = ls.get('geraet') || neueId(); ls.set('geraet', zustand.geraet);
  if (db) db.close();
  db = await oeffne('b1-' + modus); for (const p of Object.keys(shas)) delete shas[p]; Fern.zuletzt = null; offen.clear(); { const m = SERVER && modus === 'firma' && await metaLesen('server') || {}; zustand.gesperrt = m.gesperrt || []; zustand.beta = m.beta || []; }
  zustand.tickets = Object.assign({liste: [], stand: ''}, SERVER && modus === 'firma' ? await metaLesen('tickets') : null, {wartet: []}); if (SERVER && modus === 'firma') for (const x of ((await idb('meta', 'readonly', st => st.getAllKeys())) || []).filter(x => /^ticket:/.test(x))) zustand.tickets.wartet.push(await metaLesen(x));
  for (const s of SAMMLUNGEN) { S[s] = (await idb('d', 'readonly', st => st.get(s))) || {}; Object.assign(shas, (await idb('d', 'readonly', st => st.get(s + ':sha'))) || {}); }
  S.protokoll = Object.fromEntries(Object.entries(S.protokoll).filter(([, x]) => (x.zeit || '').slice(0, 7) >= altAb()));
  // noch nicht übertragene Änderungen aus früheren (auch geschlossenen) Fenstern übernehmen
  const k = ((await idb('meta', 'readonly', st => st.getAllKeys())) || []).filter(k => /^offen/.test(k)); for (const x of k) for (const t of (await metaLesen(x)) || []) if (!zuAlt('app/' + t + '.json')) offen.add(t);
  if (k.length) { await metaSetzen('offen:' + TAB, [...offen]); await idb('meta', 'readwrite', st => { for (const x of k) if (x !== 'offen:' + TAB) st.delete(x); }); }
  zustand.rev++; await eingangHolen();
  if (modus === 'beispiel' && !Object.keys(S.auftraege).length) await beispielNeu();
  if (modus === 'firma') { if (Object.keys(S.team).length) abgleich(); else await abgleich(); }
}
export async function beispielNeu(){
  const {beispiel} = await import('./beispiel.js'), d = beispiel(); await idbKette;
  for (const s of SAMMLUNGEN) S[s] = d[s] || {}; zustand.rev++; for (const s of SAMMLUNGEN) await ablage(s);
  await idb('blob', 'readwrite', s => s.clear()); melde('alles'); sende({neu: true});
}
/** Alle Daten des Betriebs von diesem Gerät entfernen (sie liegen auf dem Server) */
export async function geraetLeeren(){ await idbKette; clearTimeout(spTimer); zustand.modus = null; zustand.gesperrt = []; zustand.beta = []; zustand.tickets = {wartet: [], liste: [], stand: ''}; offen.clear(); for (const s of SAMMLUNGEN) S[s] = {}; if (db) { db.close(); db = null; } await new Promise(ok => { const r = indexedDB.deleteDatabase('b1-firma'); r.onsuccess = r.onerror = r.onblocked = ok; }); zustand.rev++; }
export const andereNeuLaden = () => { try { kanal && kanal.postMessage({modus: 'firma', neu: true}); } catch(e) { /* nur dieses Fenster */ } };
export async function allesErsetzen(d){ for (const s of SAMMLUNGEN) if (d[s]) { S[s] = mische(S[s], d[s]); ablegen(s, Object.values(d[s])); } zustand.rev++; await idbKette; melde('alles'); sende({neu: true}); }
addEventListener('online', abgleich);
addEventListener('visibilitychange', () => { if (!document.hidden) abgleich(); });
setInterval(() => { if (!document.hidden) abgleich(); }, 60000);
