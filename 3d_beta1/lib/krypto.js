/* Verschlüsselung im Browser: Inhalt packen (deflate), dann AES-256-GCM. Der Schlüssel entsteht aus einem Passwort (PBKDF2-SHA256)
   oder ist eine Zufallszahl. Ohne Abhängigkeiten, auch auf der Kundenseite verwendet. */
const te = new TextEncoder(), td = new TextDecoder(), RUNDEN = 310000;
export const zu64 = b => { const r = b instanceof Uint8Array ? b : new Uint8Array(b); let t = ''; for (let i = 0; i < r.length; i += 32768) t += String.fromCharCode(...r.subarray(i, i + 32768)); return btoa(t); };
export const von64 = s => Uint8Array.from(atob(String(s).replace(/\s/g, '')), c => c.charCodeAt(0));
export const zufall = n => crypto.getRandomValues(new Uint8Array(n));
export const hex = b => [...new Uint8Array(b)].map(x => x.toString(16).padStart(2, '0')).join('');
export const fingerabdruck = async b => hex(await crypto.subtle.digest('SHA-256', typeof b === 'string' ? te.encode(b) : b));
const strom = async (b, s) => new Uint8Array(await new Response(new Blob([b]).stream().pipeThrough(s)).arrayBuffer());
const packen = b => strom(b, new CompressionStream('deflate-raw')), auspacken = b => strom(b, new DecompressionStream('deflate-raw'));
const roh = x => typeof x === 'string' ? te.encode(x) : x instanceof Uint8Array ? x : new Uint8Array(x);
async function ausPasswort(pw, salz, runden, zweck){ const k = await crypto.subtle.importKey('raw', te.encode(pw), 'PBKDF2', false, ['deriveKey']); return crypto.subtle.deriveKey({name: 'PBKDF2', hash: 'SHA-256', salt: salz, iterations: runden}, k, {name: 'AES-GCM', length: 256}, false, zweck); }
/** Mit Passwort: {s: Salz, i: Startwert, n: Runden, c: Inhalt}, alles base64 */
export async function mitPasswort(inhalt, pw){ const s = zufall(16), i = zufall(12), k = await ausPasswort(pw, s, RUNDEN, ['encrypt']); return {s: zu64(s), i: zu64(i), n: RUNDEN, c: zu64(await crypto.subtle.encrypt({name: 'AES-GCM', iv: i}, k, await packen(roh(inhalt))))}; }
export async function ohnePasswort(o, pw){ const k = await ausPasswort(pw, von64(o.s), o.n, ['decrypt']); return auspacken(await crypto.subtle.decrypt({name: 'AES-GCM', iv: von64(o.i)}, k, von64(o.c))); }
/** Mit Schlüssel (32 Byte, base64): 12 Byte Startwert, danach der Inhalt */
const aes = (k, zweck) => crypto.subtle.importKey('raw', von64(k), 'AES-GCM', false, zweck);
export async function zu(inhalt, schluessel){ const i = zufall(12), c = new Uint8Array(await crypto.subtle.encrypt({name: 'AES-GCM', iv: i}, await aes(schluessel, ['encrypt']), await packen(roh(inhalt)))), a = new Uint8Array(12 + c.length); a.set(i); a.set(c, 12); return a; }
export async function auf(b, schluessel){ const r = b instanceof Uint8Array ? b : new Uint8Array(b); return auspacken(await crypto.subtle.decrypt({name: 'AES-GCM', iv: r.subarray(0, 12)}, await aes(schluessel, ['decrypt']), r.subarray(12))); }
export const text = b => td.decode(b);
