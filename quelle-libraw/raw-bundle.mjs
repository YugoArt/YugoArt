/* Worker für Kamera-RAW: LibRaw (wlibraw 0.3.0). Gebaut mit build.sh, Ergebnis lib/libraw.js */
import factory from './wlibraw.js';
import { createBindings } from './api.js';
import { WLibRawFile } from './file.js';
let B = null, buf = null;
const los = async w => { const m = await factory({ wasmBinary: w, locateFile: p => p, print() { }, printErr() { } }); B = { m, b: createBindings(m) }; };
self.onmessage = async e => {
  const { id, op, data, o, wasm } = e.data;
  try {
    if (wasm) await los(wasm); if (op === 'start') return self.postMessage({ id, r: 1 });
    if (data) buf = new Uint8Array(data); const f = WLibRawFile.open(B.m, B.b, buf);
    try {
      if (op === 'meta') { const r = { meta: f.metadata }; try { const t = f.thumbnail(); if (t.mime === 'image/jpeg') r.thumb = t.data; } catch { } return self.postMessage({ id, r }); }
      const im = f.decode(o); try { const p = im.toPixels(), d = p.data.slice(); self.postMessage({ id, r: { w: p.width, h: p.height, c: p.colors, d, meta: f.metadata } }, [d.buffer]); } finally { im.free(); }
    } finally { f.close(); }
  } catch (x) { self.postMessage({ id, f: String(x?.message || x), code: x?.code }); }
};
