/* Gemeinsame Bausteine (07.12.2026, Optimierung 8 – nur Beta): GitHub-Zugriff auf den Branch «kontrolle» für Übersicht (index.html),
   Türaufmass (tueren.html) und Planaufmass (planaufmass.html) an einer Stelle statt mehrfach.
   - gh(): Anfrage mit Upload-Schlüssel, 404 → null, sonst Fehler mit .status; hängt in der Beta « · von <Name>» an Commit-Meldungen (Protokoll)
   - holeJson(): liest JSON aus «kontrolle», nur Geändertes (ETag/If-None-Match → 304, Kopie im Cache Storage), Dateien > 1 MB über «raw»
   - schreibe(), branchSicher(), b64enc/b64dec, mischeIndex() (je Auftrag gewinnt die neuere Zeit)
   Wird vor dem Seitenskript geladen: <script src="gemeinsam.js"></script> → window.GEMEINSAM. */
(function(){
'use strict';
// Demo …/3d-demo/ (12.12.): eigener Daten-Branch «demo-kontrolle» (erfundene Daten Musterschreinerei)
const DEMO = /\/3d-demo\//.test(location.pathname);
const API = 'https://api.github.com', BRANCH = DEMO ? 'demo-kontrolle' : 'kontrolle', ETAG_CACHE = 'gh-etag-v1';
const lese = k => { try { return localStorage.getItem(k); } catch(e){ return null; } };
const token = () => lese('upload-schluessel'), repo = () => lese('planung-repo');
// Protokoll (Beta): wer hat gespeichert
const mitWer = b => { try { const w = lese('protokoll-wer'); if (w && b && typeof b.message === 'string' && lese('beta') === '1' && !b.message.includes(' · von ')) return Object.assign({}, b, {message: b.message + ' · von ' + w.replace(/[\r\n]+/g, ' ').slice(0, 60)}); } catch(e){} return b; };
const b64enc = s => btoa(unescape(encodeURIComponent(s))), b64dec = s => decodeURIComponent(escape(atob(String(s).replace(/\s/g, ''))));
const pfad = (p, rp) => '/repos/' + (rp || repo()) + '/contents/' + p.split('/').map(encodeURIComponent).join('/');

async function gh(method, p, body, tok){
  body = mitWer(body);
  const r = await fetch(API + p, {method, headers: Object.assign({'Authorization': 'Bearer ' + (tok || token()), 'Accept': 'application/vnd.github+json',
    'X-GitHub-Api-Version': '2022-11-28'}, body ? {'Content-Type': 'application/json'} : {}), body: body ? JSON.stringify(body) : undefined});
  if (r.status === 404) return null;
  if (!r.ok) { const t = await r.text().catch(() => ''); const e = new Error('GitHub ' + r.status); e.status = r.status; e.text = t; throw e; }
  return r.status === 204 ? {} : r.json();
}
// Abruf mit ETag: unveränderte Dateien kommen als 304 (schneller, zählt nicht ans Limit) → letzte Kopie aus dem Cache Storage
async function mitEtag(url, headers, schluessel){
  const key = schluessel || url; let alt = null;
  try { alt = await (await caches.open(ETAG_CACHE)).match(key); } catch(e){}
  const h = Object.assign({}, headers), et = alt && alt.headers.get('x-etag'); if (et) h['If-None-Match'] = et;
  const r = await fetch(url, {headers: h, cache: 'no-store'});
  if (r.status === 304 && alt) return {status: 200, text: await alt.text()};
  if (!r.ok) return {status: r.status};
  const text = await r.text(), e = r.headers.get('ETag');
  if (e) try { await (await caches.open(ETAG_CACHE)).put(key, new Response(text, {headers: {'x-etag': e}})); } catch(x){}
  return {status: 200, text};
}
async function holeJson(p, opt){
  opt = opt || {};
  const tok = opt.token || token(), url = API + pfad(p, opt.repo) + '?ref=' + BRANCH, auth = {'Authorization': 'Bearer ' + tok};
  const a = await mitEtag(url, Object.assign({'Accept': 'application/vnd.github+json'}, auth));
  if (a.status === 404) return {sha: null, d: null};
  if (a.status !== 200) { const e = new Error('GitHub ' + a.status); e.status = a.status; throw e; }
  const j = JSON.parse(a.text);
  if (j.content || !j.size) return {sha: j.sha, d: j.content ? JSON.parse(b64dec(j.content)) : null};
  const raw = await mitEtag(url, Object.assign({'Accept': 'application/vnd.github.raw'}, auth), url + '#raw');   // > 1 MB: Inhalt nur über raw
  if (raw.status !== 200) { const e = new Error('GitHub ' + raw.status); e.status = raw.status; throw e; }
  return {sha: j.sha, d: JSON.parse(raw.text)};
}
const schreibe = (p, inhaltB64, sha, msg, opt) => gh('PUT', pfad(p, opt && opt.repo), {message: msg, content: inhaltB64, branch: BRANCH, ...(sha ? {sha} : {})}, opt && opt.token);
async function branchSicher(){
  if (await gh('GET', '/repos/' + repo() + '/git/ref/heads/' + BRANCH)) return;
  const main = await gh('GET', '/repos/' + repo() + '/git/ref/heads/main');
  await gh('POST', '/repos/' + repo() + '/git/refs', {ref: 'refs/heads/' + BRANCH, sha: main.object.sha});
}
const neuer = (x, y) => (!x ? y : !y ? x : ((x.zeit || '') >= (y.zeit || '') ? x : y));
function mischeIndex(a, b){
  const m = {}; for (const q of [a, b]) for (const x of (q && q.auftraege) || []) if (x && x.nr) m[x.nr] = neuer(m[x.nr], x);
  return {v: 1, auftraege: Object.values(m).sort((x, y) => String(y.zeit).localeCompare(String(x.zeit)))};
}
const cacheLeeren = () => { try { return caches.delete(ETAG_CACHE); } catch(e){ return Promise.resolve(); } };
window.GEMEINSAM = {API, BRANCH, DEMO, token, repo, mitWer, gh, b64enc, b64dec, pfad, holeJson, schreibe, branchSicher, neuer, mischeIndex, cacheLeeren};
})();
