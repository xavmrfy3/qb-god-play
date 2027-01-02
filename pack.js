// Shared by the door page and the running game: fetches the packed game, opens it, and keeps it on the phone.
const META = 'qbgod-now', KEY = 'qbgod-key-1', root = new URL('./', import.meta.url), at = p => new URL(p, root).href;
const TYPES = { html: 'text/html; charset=utf-8', js: 'text/javascript; charset=utf-8', css: 'text/css', webp: 'image/webp', mp3: 'audio/mpeg', woff2: 'font/woff2', md: 'text/plain', txt: 'text/plain' };
const b64 = u => btoa(String.fromCharCode(...u)), un64 = s => Uint8Array.from(atob(s), c => c.charCodeAt(0));
export class WrongCode extends Error {}
/** Gives up after ms, unless told again that something still arrives. */
function after(ms) { const c = new AbortController(); let t = 0; const on = () => { clearTimeout(t); t = setTimeout(() => c.abort(), ms); }, off = () => clearTimeout(t); on(); return { signal: c.signal, on, off }; }

/** The version this phone will play next, or '' when it has none. */
export async function have() { const r = await (await caches.open(META)).match(at('now')); const v = r ? await r.text() : ''; return v && await caches.has('qbgod-' + v) ? v : ''; }
/** What the newest version is. A phone that loses its connection halfway must not wait for ever. */
export async function latest(most = 15000) { const r = await fetch(at('version.json'), { cache: 'no-store', signal: after(most).signal }); if (!r.ok) throw new Error('version ' + r.status); return r.json(); }
export const saved = () => { try { return localStorage.getItem(KEY); } catch { return null; } };
export const forget = () => { try { localStorage.removeItem(KEY); } catch {} };

/** Spelling is forgiving: capitals, spaces and dashes do not matter. */
export async function keyFrom(code, info) {
  const base = await crypto.subtle.importKey('raw', new TextEncoder().encode(code.toLowerCase().replace(/[^a-z0-9]/g, '')), 'PBKDF2', false, ['deriveBits']);
  return b64(new Uint8Array(await crypto.subtle.deriveBits({ name: 'PBKDF2', hash: 'SHA-256', salt: un64(info.salt), iterations: info.rounds }, base, 256)));
}

/** Downloads one version, opens it and stores it. Nothing changes on the phone unless every step worked. */
export async function fetchGame(info, key, progress = () => {}) {
  if (info.salt && !key) throw new WrongCode();      // the passcode is gone from this phone, so somebody has to type it again
  const W = after(20000), r = await fetch(at(info.file), { signal: W.signal }); if (!r.ok) throw new Error('game ' + r.status);
  const parts = [], reader = r.body.getReader(); let got = 0;
  for (;;) { const { done, value } = await reader.read(); if (done) break; W.on(); parts.push(value); got += value.length; progress(Math.min(1, got / info.size)); }
  W.off(); let data = new Uint8Array(await new Blob(parts).arrayBuffer());
  if (info.salt) {
    const k = await crypto.subtle.importKey('raw', un64(key), 'AES-GCM', false, ['decrypt']);
    try { data = new Uint8Array(await crypto.subtle.decrypt({ name: 'AES-GCM', iv: data.subarray(0, 12) }, k, data.subarray(12))); } catch { throw new WrongCode(); }
  }
  data = new Uint8Array(await new Response(new Blob([data]).stream().pipeThrough(new DecompressionStream('gzip'))).arrayBuffer());
  const n = new DataView(data.buffer).getUint32(0), list = JSON.parse(new TextDecoder().decode(data.subarray(4, 4 + n))), store = await caches.open('qbgod-' + info.v); let o = 4 + n;
  for (const [name, size] of list) { await store.put(at('play/' + name), new Response(data.slice(o, o + size), { headers: { 'content-type': TYPES[name.split('.').pop()] || 'application/octet-stream' } })); o += size; }
  await (await caches.open(META)).put(at('now'), new Response(info.v));
  if (key) try { localStorage.setItem(KEY, key); } catch {}
  for (const c of await caches.keys()) if (/^qbgod-[0-9a-f]{12}$/.test(c) && c !== 'qbgod-' + info.v) await caches.delete(c);
}
