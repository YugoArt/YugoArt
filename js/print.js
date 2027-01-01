'use strict';
/* Druckausgabe: eigener PDF- und EPS-Schreiber mit CMYK. Beide lesen dasselbe SVG, das auch den Bildschirm zeichnet.
   EPS kennt keine Transparenz: solche Objekte werden samt Untergrund in der gewählten Auflösung flach gerechnet. */
const TE = new TextEncoder(), latin = s => { const u = new Uint8Array(s.length); for (let i = 0; i < s.length; i++) u[i] = s.charCodeAt(i); return u; };
const joinU8 = L => { const r = new Uint8Array(L.reduce((n, a) => n + a.length, 0)); let o = 0; for (const a of L) { r.set(a, o); o += a.length; } return r; };
const n4 = v => { const r = Math.round(v * 10000) / 10000; return Object.is(r, -0) ? 0 : r; };

/* ---------- Pfaddaten ---------- */
function dOps(d) {
  const T = d.match(/[a-zA-Z]|-?(?:\d+\.?\d*|\.\d+)(?:e-?\d+)?/g) || [], out = []; let i = 0, c = '', x = 0, y = 0, sx = 0, sy = 0; const n = () => +T[i++];
  while (i < T.length) {
    if (/[a-zA-Z]/.test(T[i])) c = T[i++]; else if (c === 'M') c = 'L';
    if (c === 'M') { x = sx = n(); y = sy = n(); out.push(['M', x, y]); } else if (c === 'L') { x = n(); y = n(); out.push(['L', x, y]); } else if (c === 'l') { x += n(); y += n(); out.push(['L', x, y]); } else if (c === 'q') { const a = x + n(), b = y + n(), u = x + n(), v = y + n(); out.push(['C', x + (a - x) * 2 / 3, y + (b - y) * 2 / 3, u + (a - u) * 2 / 3, v + (b - v) * 2 / 3, u, v]); x = u; y = v; } else if (c === 'H') { x = n(); out.push(['L', x, y]); } else if (c === 'V') { y = n(); out.push(['L', x, y]); }
    else if (c === 'C') { const q = [n(), n(), n(), n(), n(), n()]; out.push(['C', ...q]); x = q[4]; y = q[5]; } else if (c === 'Q') { const a = n(), b = n(), u = n(), v = n(); out.push(['C', x + (a - x) * 2 / 3, y + (b - y) * 2 / 3, u + (a - u) * 2 / 3, v + (b - v) * 2 / 3, u, v]); x = u; y = v; }
    else if (c === 'A') { const q = [n(), n(), n(), n(), n(), n(), n()], s = fromPaper(new paper.Path({ insert: false, pathData: `M${x} ${y}A${q.join(' ')}` }))[0]; if (s) for (const [a, b] of segs(s)) out.push(['C', a.x + a.ox, a.y + a.oy, b.x + b.ix, b.y + b.iy, b.x, b.y]); x = q[5]; y = q[6]; }
    else if (c === 'Z') { out.push(['Z']); x = sx; y = sy; } else throw new Error('Unbekannter Pfadbefehl ' + c);
  } return out;
}
function opsBox(ops) { let a = 1e12, b = 1e12, c = -1e12, d = -1e12; for (const o of ops) for (let i = 1; i < o.length; i += 2) { a = Math.min(a, o[i]); c = Math.max(c, o[i]); b = Math.min(b, o[i + 1]); d = Math.max(d, o[i + 1]); } return { x: a, y: b, w: c - a, h: d - b }; }
const ellOps = (cx, cy, rx, ry) => dOps(toD(tfSubs(mT(cx - rx, cy - ry), ellSubs(rx * 2, ry * 2))));
const rectOps = (x, y, w, h) => [['M', x, y], ['L', x + w, y], ['L', x + w, y + h], ['L', x, y + h], ['Z']];
const elMat = s => { let m = [1, 0, 0, 1, 0, 0]; for (const [, f, a] of (s || '').matchAll(/(\w+)\(([^)]*)\)/g)) { const v = a.split(/[\s,]+/).filter(Boolean).map(Number); m = mul(m, f === 'matrix' ? v : f === 'translate' ? mT(v[0], v[1] || 0) : f === 'scale' ? mS(v[0], v[1] ?? v[0]) : f === 'rotate' ? mR(v[0], v[1] || 0, v[2] || 0) : [1, 0, 0, 1, 0, 0]); } return m; };

/* ---------- Pixel ---------- */
function cmykTable() { const M = new Map(); for (const h in doc.cmyk || {}) { const [r, g, b] = hex2rgb(h); M.set(r << 16 | g << 8 | b, doc.cmyk[h].map(v => Math.round(v * 2.55))); } return M; }
/* RGBA -> dichte Farbwerte; key: durchsichtige Punkte bekommen den Schlüsselwert 255 in allen Kanälen */
function pixels(px, cs, key) {
  const N = px.length / 4, n = cs === 'cmyk' ? 4 : 3, out = new Uint8Array(N * n), Q = n === 4 && prof(), G = Q && grid3(Q), z = [], T = cs === 'cmyk' ? cmykTable() : null, tab = T?.size;
  for (let i = 0, p = 0, q = 0; i < N; i++, p += 4, q += n) {
    const al = px[p + 3]; let r = px[p], g = px[p + 1], b = px[p + 2]; if (!al) { if (key) { for (let k = 0; k < n; k++) out[q + k] = 255; continue; } r = g = b = 255; } else if (key && al < 255) { r = 255 + (r - 255) * al / 255; g = 255 + (g - 255) * al / 255; b = 255 + (b - 255) * al / 255; }
    if (n === 3) { out[q] = r; out[q + 1] = g; out[q + 2] = b; if (key && r > 254 && g > 254 && b > 254) out[q] = out[q + 1] = out[q + 2] = 254; continue; }
    const f = tab && T.get(Math.round(r) << 16 | Math.round(g) << 8 | Math.round(b)); if (f) { out[q] = f[0]; out[q + 1] = f[1]; out[q + 2] = f[2]; out[q + 3] = f[3]; continue; }
    if (G) { simplex(G, 33, 3, 4, [r / 255, g / 255, b / 255], z); for (let k = 0; k < 4; k++) out[q + k] = z[k] + .5; continue; } const m = r > g ? r > b ? r : b : g > b ? g : b; if (m < 1) { out[q + 3] = 255; continue; } const k = 255 / m; out[q] = 255 - r * k + .5; out[q + 1] = 255 - g * k + .5; out[q + 2] = 255 - b * k + .5; out[q + 3] = 255.5 - m;
  } return out;
}
/* Baseline-JPEG für 3 oder 4 Kanäle ohne Farbumrechnung */
const ZZ = [0, 1, 8, 16, 9, 2, 3, 10, 17, 24, 32, 25, 18, 11, 4, 5, 12, 19, 26, 33, 40, 48, 41, 34, 27, 20, 13, 6, 7, 14, 21, 28, 35, 42, 49, 56, 57, 50, 43, 36, 29, 22, 15, 23, 30, 37, 44, 51, 58, 59, 52, 45, 38, 31, 39, 46, 53, 60, 61, 54, 47, 55, 62, 63];
const JQ = [16, 11, 10, 16, 24, 40, 51, 61, 12, 12, 14, 19, 26, 58, 60, 55, 14, 13, 16, 24, 40, 57, 69, 56, 14, 17, 22, 29, 51, 87, 80, 62, 18, 22, 37, 56, 68, 109, 103, 77, 24, 35, 55, 64, 81, 104, 113, 92, 49, 64, 78, 87, 103, 121, 120, 101, 72, 92, 95, 98, 112, 100, 103, 99];
const JDC = [[0, 1, 5, 1, 1, 1, 1, 1, 1, 0, 0, 0, 0, 0, 0, 0], [0, 1, 2, 3, 4, 5, 6, 7, 8, 9, 10, 11]];
const JAC = [[0, 2, 1, 3, 3, 2, 4, 3, 5, 5, 4, 4, 0, 0, 1, 125], [...'\x01\x02\x03\x00\x04\x11\x05\x12\x21\x31\x41\x06\x13\x51\x61\x07\x22\x71\x14\x32\x81\x91\xa1\x08\x23\x42\xb1\xc1\x15\x52\xd1\xf0\x24\x33\x62\x72\x82\x09\x0a\x16\x17\x18\x19\x1a\x25\x26\x27\x28\x29\x2a\x34\x35\x36\x37\x38\x39\x3a\x43\x44\x45\x46\x47\x48\x49\x4a\x53\x54\x55\x56\x57\x58\x59\x5a\x63\x64\x65\x66\x67\x68\x69\x6a\x73\x74\x75\x76\x77\x78\x79\x7a\x83\x84\x85\x86\x87\x88\x89\x8a\x92\x93\x94\x95\x96\x97\x98\x99\x9a\xa2\xa3\xa4\xa5\xa6\xa7\xa8\xa9\xaa\xb2\xb3\xb4\xb5\xb6\xb7\xb8\xb9\xba\xc2\xc3\xc4\xc5\xc6\xc7\xc8\xc9\xca\xd2\xd3\xd4\xd5\xd6\xd7\xd8\xd9\xda\xe1\xe2\xe3\xe4\xe5\xe6\xe7\xe8\xe9\xea\xf1\xf2\xf3\xf4\xf5\xf6\xf7\xf8\xf9\xfa'].map(c => c.charCodeAt(0))];
function jpegRaw(data, w, h, n, q = 93) {
  const huff = ([b, v]) => { const code = new Uint16Array(256), len = new Uint8Array(256); let c = 0, k = 0; for (let i = 0; i < 16; i++) { for (let j = 0; j < b[i]; j++) { code[v[k]] = c++; len[v[k++]] = i + 1; } c <<= 1; } return [code, len]; }, [dc, dl] = huff(JDC), [ac, al] = huff(JAC), s = q < 50 ? 5000 / q : 200 - q * 2, Q = JQ.map(v => clamp(Math.floor((v * s + 50) / 100), 1, 255));
  let out = new Uint8Array(Math.max(4096, w * h >> 1)), o = 0, acc = 0, nb = 0; const by = v => { if (o === out.length) { const t = new Uint8Array(o * 2); t.set(out); out = t; } out[o++] = v; }, w16 = v => { by(v >> 8); by(v & 255); }, bits = (v, l) => { acc = acc << l | v; nb += l; while (nb >= 8) { const c = acc >> nb - 8 & 255; by(c); if (c === 255) by(0); nb -= 8; } acc &= (1 << nb) - 1; };
  w16(0xFFD8); w16(0xFFEE); w16(14); for (const c of latin('Adobe')) by(c); w16(100); w16(0); w16(0); by(0); w16(0xFFDB); w16(67); by(0); for (const z of ZZ) by(Q[z]); w16(0xFFC0); w16(8 + 3 * n); by(8); w16(h); w16(w); by(n); for (let i = 0; i < n; i++) { by(i + 1); by(0x11); by(0); }
  for (const [id, t] of [[0, JDC], [16, JAC]]) { w16(0xFFC4); w16(19 + t[1].length); by(id); t[0].forEach(by); t[1].forEach(by); } w16(0xFFDA); w16(6 + 2 * n); by(n); for (let i = 0; i < n; i++) { by(i + 1); by(0); } by(0); by(63); by(0);
  const C = new Float64Array(64), B = new Float64Array(64), M = new Float64Array(64), pred = new Int32Array(n), D = new Int32Array(64); for (let u = 0; u < 8; u++) for (let x = 0; x < 8; x++) C[u * 8 + x] = (u ? .5 : Math.SQRT1_2 / 2) * 1 * Math.cos((2 * x + 1) * u * Math.PI / 16);
  for (let Y = 0; Y < h; Y += 8) for (let X = 0; X < w; X += 8) for (let c = 0; c < n; c++) {
    let flat1 = true, first = 0; for (let y = 0; y < 8; y++) { const r = Math.min(h - 1, Y + y) * w; for (let x = 0; x < 8; x++) { const v = data[(r + Math.min(w - 1, X + x)) * n + c]; if (!x && !y) first = v; else if (v !== first) flat1 = false; B[y * 8 + x] = v - 128; } }
    if (flat1) { D.fill(0); D[0] = Math.round((first - 128) * 8 / Q[0]); } else {
      for (let y = 0; y < 8; y++) { const i = y * 8; for (let u = 0; u < 8; u++) { let t = 0; const k = u * 8; for (let x = 0; x < 8; x++) t += C[k + x] * B[i + x]; M[i + u] = t; } }
      for (let u = 0; u < 8; u++) for (let v = 0; v < 8; v++) { let t = 0; const k = v * 8; for (let y = 0; y < 8; y++) t += C[k + y] * M[y * 8 + u]; D[k + u] = Math.round(t / Q[k + u]); }
    }
    let d = D[0] - pred[c]; pred[c] = D[0]; let a = Math.abs(d), l = a ? 32 - Math.clz32(a) : 0; bits(dc[l], dl[l]); if (l) bits(d < 0 ? d + (1 << l) - 1 : d, l); if (flat1) { bits(ac[0], al[0]); continue; }
    let e = 63; while (e && !D[ZZ[e]]) e--; let z = 0; for (let i = 1; i <= e; i++) { d = D[ZZ[i]]; if (!d) { z++; continue; } while (z > 15) { bits(ac[240], al[240]); z -= 16; } a = Math.abs(d); l = 32 - Math.clz32(a); const k = z << 4 | l; bits(ac[k], al[k]); bits(d < 0 ? d + (1 << l) - 1 : d, l); z = 0; } if (e < 63) bits(ac[0], al[0]);
  }
  if (nb) bits((1 << 8 - nb) - 1, 8 - nb); w16(0xFFD9); return out.slice(0, o);
}
async function imgPixels(href) { const im = new Image(); im.src = href; await im.decode(); const w = im.naturalWidth || 1, h = im.naturalHeight || 1, c = document.createElement('canvas'); c.width = w; c.height = h; const x = c.getContext('2d', { willReadFrequently: true }); x.drawImage(im, 0, 0, w, h); const px = x.getImageData(0, 0, w, h).data; let alpha = false; for (let i = 3; i < px.length; i += 4) if (px[i] < 255) { alpha = true; break; } return { w, h, px, alpha }; }

/* ---------- SVG ablaufen und an einen Schreiber geben ---------- */
async function drawSvg(root, dev) {
  const ids = new Map([...root.querySelectorAll('[id]')].map(e => [e.id, e])), ref = v => { const m = /url\(["']?#([^"')]+)/.exec(v || ''); return m && ids.get(m[1]); }, num = (e, k, d = 0) => { const v = parseFloat(e.getAttribute(k)); return isFinite(v) ? v : d; }, hex = v => v?.[0] === '@' ? v : /^#/.test(v || '') ? rgb2hex(hex2rgb(v)) : v === 'white' ? '#ffffff' : '#000000';
  const opsOf = e => ({ path: () => dOps(e.getAttribute('d') || ''), rect: () => rectOps(num(e, 'x'), num(e, 'y'), num(e, 'width'), num(e, 'height')), circle: () => ellOps(num(e, 'cx'), num(e, 'cy'), num(e, 'r'), num(e, 'r')), ellipse: () => ellOps(num(e, 'cx'), num(e, 'cy'), num(e, 'rx'), num(e, 'ry')) })[e.localName]?.();
  /* Überdrucken: eigens eingeschaltet oder reines Schwarz. Weiß überdruckt nie, es würde verschwinden */
  let ovd = 0; const over = c => dev.inks && (ovd || dev.kop && pureK(c)) && !noInk(c);
  async function shape(e) {
    const ops = opsOf(e); if (!ops || !ops.length) return; const f = e.getAttribute('fill'), s = e.getAttribute('stroke'), eo = e.getAttribute('fill-rule') === 'evenodd';
    if (f !== 'none' && !(f === null && s)) {
      const p = ref(f); if (p?.localName === 'pattern' && dev.plain) dev.fill(ops, eo, '#808080', 1); else if (!p) dev.fill(ops, eo, hex(f), num(e, 'fill-opacity', 1), over(hex(f)));
      else if (p.localName === 'pattern') {
        const z = num(p, 'width', 8), M = elMat(p.getAttribute('patternTransform')), Q = inv(M), b = opsBox(ops), c = [[b.x, b.y], [b.x + b.w, b.y], [b.x, b.y + b.h], [b.x + b.w, b.y + b.h]].map(q => ap(Q, ...q)), x0 = Math.floor(Math.min(...c.map(q => q.x)) / z), x1 = Math.ceil(Math.max(...c.map(q => q.x)) / z), y0 = Math.floor(Math.min(...c.map(q => q.y)) / z), y1 = Math.ceil(Math.max(...c.map(q => q.y)) / z);
        if ((x1 - x0) * (y1 - y0) > 150000) throw new Error('Das Füllmuster ist für diese Fläche zu fein. Bitte das Muster vergrößern.');
        const t = await dev.tile(z, async () => { for (const k of p.children) await node(k); }); dev.save(); dev.clip(ops, eo); dev.concat(M); for (let y = y0; y < y1; y++) for (let x = x0; x < x1; x++) dev.useTile(t, x * z, y * z); dev.restore();
      } else {
        let st = [...p.children].map(q => [clamp(num(q, 'offset'), 0, 1), hex(q.getAttribute('stop-color'))]); st = st.map((q, i) => [Math.max(q[0], ...st.slice(0, i).map(r => r[0])), q[1]]); if (st.length === 1) dev.fill(ops, eo, st[0][1], 1, over(st[0][1])); else if (st.length) dev.shade(ops, eo, p.localName === 'radialGradient' ? [num(p, 'cx'), num(p, 'cy'), 0, num(p, 'cx'), num(p, 'cy'), num(p, 'r')] : ['x1', 'y1', 'x2', 'y2'].map(k => num(p, k)), st, dev.inks && !!ovd);
      }
    }
    if (s && s !== 'none') { const w = num(e, 'stroke-width', 1); if (w > 0) dev.stroke(ops, { ov: over(hex(s)), color: hex(s), alpha: num(e, 'stroke-opacity', 1), width: w, cap: { round: 1, square: 2 }[e.getAttribute('stroke-linecap')] || 0, join: { round: 1, bevel: 2 }[e.getAttribute('stroke-linejoin')] || 0, miter: num(e, 'stroke-miterlimit', 4), dash: (e.getAttribute('stroke-dasharray') || '').split(/[\s,]+/).filter(Boolean).map(Number) }); }
  }
  async function node(e) {
    const t = e.localName; if (t === 'defs' || t === 'title') return; const tr = e.getAttribute('transform'), cp = ref(e.getAttribute('clip-path')), op = num(e, 'opacity', 1), wrap = tr || cp; if (wrap) dev.save(); if (tr) dev.concat(elMat(tr)); if (cp) { const q = cp.firstElementChild; const o = q ? opsOf(q) : []; dev.clip(o?.length ? o : rectOps(0, 0, 0, 0), q?.getAttribute('clip-rule') === 'evenodd'); }
    const body = async () => { if (t === 'g' || t === 'svg') { const u = dev.open && t === 'g' && e.children.length > 1; if (u) dev.open(); for (const k of e.children) await node(k); if (u) dev.close(); } else if (t === 'image') { const href = e.getAttribute('href') || e.getAttribute('xlink:href'); if (href) await dev.image(href, num(e, 'x'), num(e, 'y'), num(e, 'width'), num(e, 'height')); } else await shape(e); };
    const o1 = e.hasAttribute('data-op'); if (o1) ovd++; if (op < 1) await dev.group(op, body); else await body(); if (o1) ovd--; if (wrap) dev.restore();
  }
  for (const k of root.children) await node(k);
}
const colNums = (h, cs) => typeof cs === 'object' ? cs.names.map(n => n4(cs.gray ? 1 - inkv(h, n) : inkv(h, n))).join(' ') : (cs === 'cmyk' ? cmykOf(h).map(v => v / 100) : hex2rgb(h).map(v => v / 255)).map(n4).join(' ');
function shadeDict(c, st, cs) {
  st = st.map(q => q.slice()); if (st[0][0] > 0) st.unshift([0, st[0][1]]); if (st[st.length - 1][0] < 1) st.push([1, st[st.length - 1][1]]); for (let i = 1; i < st.length - 1; i++) st[i][0] = Math.min(1 - (st.length - 1 - i) * 1e-4, Math.max(st[i][0], st[i - 1][0] + 1e-4));
  const fs = st.slice(1).map((q, i) => `<</FunctionType 2/Domain[0 1]/C0[${colNums(st[i][1], cs)}]/C1[${colNums(q[1], cs)}]/N 1>>`), b = st.slice(1, -1).map(q => n4(q[0])).join(' '); return `<</ShadingType ${c.length === 6 ? 3 : 2}/ColorSpace ${typeof cs === 'object' ? cs.ref : cs === 'cmyk' ? '/DeviceCMYK' : '/DeviceRGB'}/Coords[${c.map(n4).join(' ')}]/Extend[true true]/Function${fs.length > 1 ? `<</FunctionType 3/Domain[0 1]/Functions[${fs.join('\n')}]/Bounds[${b}]/Encode[${fs.map(() => '0 1').join(' ')}]>>` : fs[0]}>>`;
}

/* ---------- PDF ---------- */
/* o.x: '' | 'x1' (PDF/X-1a) | 'x4' (PDF/X-4), o.plate: nur dieser Auszug als Graubild, o.kop: Schwarz überdruckt */
function pdfWriter(cs, title, o = {}) {
  let plate = o.plate || null;
  const objs = [], add = b => { objs.push(b); return objs.length; }, res = { XObject: [], Shading: [], ExtGState: [], ColorSpace: [] }, csMap = new Map(), gsMap = new Map(), imgMap = new Map(), CS = cs === 'gray' ? 'DeviceGray' : cs === 'cmyk' ? 'DeviceCMYK' : 'DeviceRGB'; const pagesId = add(null), resId = add(null), pageIds = [];
  const stream = (dict, u8, filt) => { if (!filt) { u8 = pako.deflate(u8); filt = '/FlateDecode'; } return add([latin(`<<${dict}/Filter${filt}/Length ${u8.length}>>\nstream\n`), u8, latin('\nendstream')]); };
  let buf = []; const w = s => buf.push(s), path = o => { for (const q of o) w(q[0] === 'Z' ? 'h' : q.slice(1).map(n4).join(' ') + { M: ' m', L: ' l', C: ' c' }[q[0]]); };
  const gs = d => { let n = gsMap.get(d); if (!n) { gsMap.set(d, n = 'G' + (gsMap.size + 1)); res.ExtGState.push(`/${n} <<${d}>>`); } return n; }, alpha = (a, k) => { if (a < 1) w(`/${gs(`/${k} ${n4(a)}`)} gs`); }, 
    /* Farbraum für einzelne Druckfarben oder Mischungen mit Schmuckfarben */
    space = names => { const k = names.join('|'); let q = csMap.get(k); if (!q) { const fn = stream(`/FunctionType 4/Domain[${'0 1 '.repeat(names.length).trim()}]/Range[0 1 0 1 0 1 0 1]`, latin(k === 'All' ? '{dup dup dup}' : tintFn(names))), id = add(names.length > 1 ? `[/DeviceN[${names.map(pdfName).join('')}]/DeviceCMYK ${fn} 0 R]` : `[/Separation ${pdfName(names[0])}/DeviceCMYK ${fn} 0 R]`); q = { n: 'C' + (csMap.size + 1), id, names, ref: `${id} 0 R` }; res.ColorSpace.push(`/${q.n} ${id} 0 R`); csMap.set(k, q); } return q; },
    ovOn = () => w(`/${gs('/OP true/op true/OPM 1')} gs`),
    col = (h, up, ov) => {
      if (cs === 'gray') return n4(1 - inkv(h, plate)) + (up ? ' G' : ' g'); if (cs === 'cmyk') { if (h === REGCOL) return `/${space(['All']).n} ${up ? 'CS 1 SCN' : 'cs 1 scn'}`; const q = inkOf(h); if (ov || h[0] === '@' || Object.keys(q.s).length) { const L = inkNames([h]); if (L.length) { const s = space(L); return `/${s.n} ${up ? 'CS' : 'cs'} ${colNums(h, s)} ${up ? 'SCN' : 'scn'}`; } } }
      return colNums(h, cs) + (cs === 'cmyk' ? up ? ' K' : ' k' : up ? ' RG' : ' rg');
    }, away = (ov, hs) => ov && cs === 'gray' && hs.every(h => inkv(h, plate) < .0005), isOv = ov => ov && cs === 'cmyk';
  const form = async (box, grp, fn) => { const keep = buf; buf = []; await fn(); const c = buf; buf = keep; const n = 'F' + (res.XObject.length + 1), id = stream(`/Type/XObject/Subtype/Form/BBox[${box.join(' ')}]/Resources ${resId} 0 R${grp ? `/Group<</S/Transparency/CS/${CS}>>` : ''}`, latin(c.join('\n'))); res.XObject.push(`/${n} ${id} 0 R`); return n; };
  const dev = {
    inks: cs !== 'rgb', kop: o.kop,
    save: () => w('q'), restore: () => w('Q'), concat: m => w(m.map(v => +v.toFixed(6)).join(' ') + ' cm'), clip: (o, eo) => { path(o); w(eo ? 'W* n' : 'W n'); },
    fill: (o, eo, c, a, ov) => { if (away(ov, [c])) return; const q = a < 1 || isOv(ov); if (q) w('q'); if (a < 1) alpha(a, 'ca'); if (isOv(ov)) ovOn(); w(col(c, 0, ov)); path(o); w(eo ? 'f*' : 'f'); if (q) w('Q'); },
    stroke: (o, s) => { if (away(s.ov, [s.color])) return; w('q'); alpha(s.alpha, 'CA'); if (isOv(s.ov)) ovOn(); w(`${col(s.color, 1, s.ov)} ${n4(s.width)} w ${s.cap} J ${s.join} j ${Math.max(1, s.miter)} M${s.dash.some(v => v > 0) ? ` [${s.dash.map(n4).join(' ')}] 0 d` : ''}`); path(o); w('S Q'); },
    shade: (o, eo, c, st, ov) => { const hs = st.map(q => q[1]); if (away(ov, hs)) return; const L = cs === 'cmyk' && (ov || hs.some(h => Object.keys(inkOf(h).s).length)) ? inkNames(hs) : null, M = cs === 'gray' ? { gray: 1, names: [plate], ref: '/DeviceGray' } : L?.length ? space(L) : cs, n = 'S' + (res.Shading.length + 1); res.Shading.push(`/${n} ${add(shadeDict(c, st, M))} 0 R`); w('q'); if (isOv(ov)) ovOn(); path(o); w(`${eo ? 'W*' : 'W'} n /${n} sh Q`); },
    group: async (a, fn) => { const n = await form([-20000, -20000, 20000, 20000], true, fn); w('q'); alpha(a, 'ca'); w(`/${n} Do Q`); }, tile: (z, fn) => form([0, 0, z, z], false, fn), useTile: (n, x, y) => w(`q 1 0 0 1 ${n4(x)} ${n4(y)} cm /${n} Do Q`),
    image: async (href, x, y, W, H) => {
      const key = href + (plate || ''); let n = imgMap.get(key); if (!n && PL.has(href)) {
        const P = PL.get(href), sp = P.names.length > 4, N = P.w * P.h; let d, C = CS; if (cs === 'gray') { d = new Uint8Array(N); const c = P.ch[P.names.indexOf(plate)]; for (let i = 0; i < N; i++) d[i] = 255 - (c ? c[i] : 0); } else { const m = P.names.length; d = new Uint8Array(N * m); for (let j = 0; j < m; j++) { const c = P.ch[j]; for (let i = 0, q = j; i < N; i++, q += m) d[q] = c[i]; } if (sp) C = space(P.names).ref; }
        const sm = P.al ? `/SMask ${stream(`/Type/XObject/Subtype/Image/Width ${P.w}/Height ${P.h}/ColorSpace/DeviceGray/BitsPerComponent 8`, P.al)} 0 R` : '', id = stream(`/Type/XObject/Subtype/Image/Width ${P.w}/Height ${P.h}/ColorSpace ${C[0] === 'D' ? '/' + C : C}/BitsPerComponent 8${sm}`, d); n = 'I' + id; res.XObject.push(`/${n} ${id} 0 R`); imgMap.set(key, n);
      } if (!n) { const I = await imgPixels(href), k = cs === 'cmyk' ? 4 : cs === 'gray' ? 1 : 3; let d = pixels(I.px, cs === 'gray' ? 'cmyk' : cs); if (cs === 'gray') { const j = PROC.indexOf(plate), e = new Uint8Array(I.w * I.h).fill(255); if (j >= 0) for (let i = 0; i < e.length; i++) e[i] = 255 - d[i * 4 + j]; d = e; } let sm = ''; if (I.alpha) { const a = new Uint8Array(I.w * I.h); for (let i = 0; i < a.length; i++) a[i] = I.px[i * 4 + 3]; sm = `/SMask ${stream(`/Type/XObject/Subtype/Image/Width ${I.w}/Height ${I.h}/ColorSpace/DeviceGray/BitsPerComponent 8`, a)} 0 R`; } const di = `/Type/XObject/Subtype/Image/Width ${I.w}/Height ${I.h}/ColorSpace/${CS}/BitsPerComponent 8${sm}`; const id = k > 1 && /^data:image\/jpe?g/.test(href) ? stream(di, jpegRaw(d, I.w, I.h, k), '/DCTDecode') : stream(di, d); n = 'I' + id; res.XObject.push(`/${n} ${id} 0 R`); imgMap.set(key, n); }
      w(`q ${[W, 0, 0, -H, x, y + H].map(n4).join(' ')} cm /${n} Do Q`);
    }
  };
  return {
    dev, set plate(p) { plate = p; }, async page(A, fn, trim, bleed) { buf = []; w(`1 0 0 -1 ${n4(-A.x)} ${n4(A.y + A.h)} cm`); await fn(); const c = stream('', latin(buf.join('\n'))), bx = b => `[${[b.x - A.x, A.y + A.h - b.y - b.h, b.x + b.w - A.x, A.y + A.h - b.y].map(n4).join(' ')}]`; pageIds.push(add(`<</Type/Page/Parent ${pagesId} 0 R/MediaBox[0 0 ${n4(A.w)} ${n4(A.h)}]${trim ? `/TrimBox${bx(trim)}/BleedBox${bx(bleed || trim)}` : ''}/Resources ${resId} 0 R${o.x === 'x1' ? '' : `/Group<</S/Transparency/CS/${CS}>>`}/Contents ${c} 0 R>>`)); },
    blob() {
      objs[pagesId - 1] = `<</Type/Pages/Count ${pageIds.length}/Kids[${pageIds.map(i => i + ' 0 R').join(' ')}]>>`; objs[resId - 1] = `<<${Object.entries(res).filter(e => e[1].length).map(([k, v]) => `/${k}<<${v.join('\n')}>>`).join('')}>>`; const d = new Date(), z = v => String(v).padStart(2, '0'), u16 = 'FEFF' + [...Array(title.length)].map((_, i) => title.charCodeAt(i).toString(16).padStart(4, '0')).join(''), ds = `D:${d.getUTCFullYear()}${z(d.getUTCMonth() + 1)}${z(d.getUTCDate())}${z(d.getUTCHours())}${z(d.getUTCMinutes())}${z(d.getUTCSeconds())}Z`, hx = () => [...crypto.getRandomValues(new Uint8Array(16))].map(v => v.toString(16).padStart(2, '0')).join(''), uu = hx().replace(/^(.{8})(.{4})(.{4})(.{4})/, '$1-$2-$3-$4-'), info = add(`<</Title<${u16}>/Creator(${ANG.name})/Producer(${ANG.name})/Trapped/False/CreationDate(${ds})/ModDate(${ds})${o.x === 'x1' ? '/GTS_PDFXVersion(PDF/X-1a:2003)' : ''}>>`);
      let extra = ''; if (o.icc) { const P = o.icc, id = stream('/N 4', P.bytes), q = s => s.replace(/[^\x20-\x7e]/g, '').replace(/[()\\]/g, '\\$&'), known = P.cond && /^FOGRA\d+$/.test(P.cond); extra += `/OutputIntents[<</Type/OutputIntent/S/GTS_PDFX/OutputConditionIdentifier(${known ? P.cond : 'Custom'})/OutputCondition(${q(P.name)})/Info(${q(P.name)})${known ? '/RegistryName(http://www.color.org)' : ''}/DestOutputProfile ${id} 0 R>>]`; }
      if (o.x === 'x4') { const iso = d.toISOString().slice(0, 19) + 'Z', xm = TE.encode(`<?xpacket begin="\ufeff" id="W5M0MpCehiHzreSzNTczkc9d"?>\n<x:xmpmeta xmlns:x="adobe:ns:meta/"><rdf:RDF xmlns:rdf="http://www.w3.org/1999/02/22-rdf-syntax-ns#"><rdf:Description rdf:about="" xmlns:dc="http://purl.org/dc/elements/1.1/" xmlns:xmp="http://ns.adobe.com/xap/1.0/" xmlns:pdf="http://ns.adobe.com/pdf/1.3/" xmlns:xmpMM="http://ns.adobe.com/xap/1.0/mm/" xmlns:pdfxid="http://www.npes.org/pdfx/ns/id/"><dc:format>application/pdf</dc:format><dc:title><rdf:Alt><rdf:li xml:lang="x-default">${esc(title)}</rdf:li></rdf:Alt></dc:title><xmp:CreatorTool>${ANG.name}</xmp:CreatorTool><xmp:CreateDate>${iso}</xmp:CreateDate><xmp:ModifyDate>${iso}</xmp:ModifyDate><xmp:MetadataDate>${iso}</xmp:MetadataDate><pdf:Producer>${ANG.name}</pdf:Producer><pdf:Trapped>False</pdf:Trapped><xmpMM:DocumentID>uuid:${uu}</xmpMM:DocumentID><xmpMM:InstanceID>uuid:${uu}</xmpMM:InstanceID><xmpMM:RenditionClass>default</xmpMM:RenditionClass><xmpMM:VersionID>1</xmpMM:VersionID><pdfxid:GTS_PDFXVersion>PDF/X-4</pdfxid:GTS_PDFXVersion></rdf:Description></rdf:RDF></x:xmpmeta>\n${(' '.repeat(99) + '\n').repeat(20)}<?xpacket end="w"?>`); extra += `/Metadata ${add([latin(`<</Type/Metadata/Subtype/XML/Length ${xm.length}>>\nstream\n`), xm, latin('\nendstream')])} 0 R`; }
      const cat = add(`<</Type/Catalog/Pages ${pagesId} 0 R${extra}>>`), fid = hx();
      const parts = [latin(`%PDF-1.${o.x === 'x4' ? 6 : 4}\n%\xe2\xe3\xcf\xd3\n`)], off = []; let pos = parts[0].length; const put = u => { parts.push(u); pos += u.length; }; objs.forEach((o, i) => { off.push(pos); put(latin(`${i + 1} 0 obj\n`)); if (typeof o === 'string') put(latin(o)); else o.forEach(put); put(latin('\nendobj\n')); }); const x = pos; put(latin(`xref\n0 ${objs.length + 1}\n0000000000 65535 f \n${off.map(v => String(v).padStart(10, '0') + ' 00000 n \n').join('')}trailer\n<</Size ${objs.length + 1}/Root ${cat} 0 R/Info ${info} 0 R/ID[<${fid}><${fid}>]>>\nstartxref\n${x}\n%%EOF\n`)); return new Blob(parts, { type: 'application/pdf' });
    }
  };
}

/* ---------- EPS ---------- */
function a85(u8) {
  const out = []; let line = ''; const put = s => { line += s; if (line.length >= 76) { out.push(line[0] === '%' ? ' ' + line : line); line = ''; } }; const L = u8.length;
  for (let i = 0; i < L; i += 4) { const k = Math.min(4, L - i); let v = ((u8[i] << 24 | (u8[i + 1] || 0) << 16 | (u8[i + 2] || 0) << 8 | (u8[i + 3] || 0)) >>> 0); if (!v && k === 4) { put('z'); continue; } const c = [0, 0, 0, 0, 0]; for (let j = 4; j >= 0; j--) { c[j] = v % 85 + 33; v = Math.floor(v / 85); } put(String.fromCharCode(...c.slice(0, k + 1))); }
  out.push((line[0] === '%' ? ' ' : '') + line + '~>'); return out.join('\n');
}
async function epsFile(A, svg, cs, title, trim, bleed, kop) {
  const out = [], K = cs === 'cmyk' ? 'k' : 'rg', CS = cs === 'cmyk' ? '/DeviceCMYK' : '/DeviceRGB', nc = cs === 'cmyk' ? 4 : 3, spaces = new Map(), space = names => { const k = names.join('|'); let q = spaces.get(k); if (!q) spaces.set(k, q = { names, ref: 'cs' + (spaces.size + 1), def: names.length > 1 ? `[/DeviceN [${names.map(psName).join(' ')}] /DeviceCMYK ${tintFn(names)}]` : `[/Separation ${k === 'All' ? '/All' : psName(names[0])} /DeviceCMYK ${k === 'All' ? '{dup dup dup}' : tintFn(names)}]` }); return q; },
    col = (h, ov) => { if (cs === 'cmyk') { if (h === REGCOL) return space(['All']).ref + ' setcolorspace 1 setcolor'; if (ov || h[0] === '@' || Object.keys(inkOf(h).s).length) { const L = inkNames([h]); if (L.length) { const s = space(L); return `${s.ref} setcolorspace ${colNums(h, s)} setcolor`; } } } return `${colNums(h, cs)} ${K}`; }, ovp = on => on && cs === 'cmyk'; let tn = 0; const w = s => out.push(s), path = o => { for (const q of o) w(q[0] === 'Z' ? 'h' : q.slice(1).map(n4).join(' ') + { M: ' m', L: ' l', C: ' c' }[q[0]]); };
  const dev = {
    save: () => w('q'), restore: () => w('Q'), concat: m => w(`[${m.map(v => +v.toFixed(6)).join(' ')}] concat`), clip: (o, eo) => { w('newpath'); path(o); w(eo ? 'eoclip newpath' : 'clip newpath'); }, inks: cs === 'cmyk', kop, fill: (o, eo, c, a, ov) => { if (ovp(ov)) w('q true setoverprint'); w(col(c, ov)); path(o); w(eo ? 'f*' : 'f'); if (ovp(ov)) w('Q'); },
    stroke: (o, s) => { w(`q ${ovp(s.ov) ? 'true setoverprint ' : ''}${col(s.color, s.ov)} ${n4(s.width)} setlinewidth ${s.cap} setlinecap ${s.join} setlinejoin ${Math.max(1, s.miter)} setmiterlimit${s.dash.some(v => v > 0) ? ` [${(s.dash.length > 11 ? s.dash.slice(0, 10) : s.dash).map(n4).join(' ')}] 0 setdash` : ''}`); path(o); w('stroke Q'); },
    shade: (o, eo, c, st, ov) => { const hs = st.map(q => q[1]), L = cs === 'cmyk' && (ov || hs.some(h => Object.keys(inkOf(h).s).length)) ? inkNames(hs) : null, M = L?.length ? space(L) : cs; w('q newpath'); if (ovp(ov)) w('true setoverprint'); path(o); w(`${eo ? 'eoclip' : 'clip'} newpath\n${shadeDict(c, st, M)} shfill Q`); }, group: async (a, fn) => { await fn(); }, tile: async (z, fn) => { const n = 't' + ++tn; w(`/${n}{q translate newpath 0 0 m ${z} 0 l ${z} ${z} l 0 ${z} l h clip newpath`); await fn(); w('Q}bind def'); return n; }, useTile: (n, x, y) => w(`${n4(x)} ${n4(y)} ${n}`),
    image: async (href, x, y, W, H) => {
      if (PL.has(href)) { const P = PL.get(href), m = P.names.length, N = P.w * P.h, d = new Uint8Array(N * m); for (let j = 0; j < m; j++) { const c = P.ch[j]; for (let i = 0, q = j; i < N; i++, q += m) { const v = P.al ? c[i] * P.al[i] / 255 : c[i]; d[q] = P.al && !P.al[i] ? 255 : v; } } return w(`q [${[W, 0, 0, H, x, y].map(n4).join(' ')}] concat ${m > 4 ? space(P.names).ref : CS} setcolorspace\n<</ImageType ${P.al ? 4 : 1}/Width ${P.w}/Height ${P.h}/BitsPerComponent 8/Decode[${'0 1 '.repeat(m).trim()}]${P.al ? `/MaskColor[${'255 '.repeat(m).trim()}]` : ''}/ImageMatrix[${P.w} 0 0 ${P.h} 0 0]\n/DataSource currentfile /ASCII85Decode filter /FlateDecode filter>>image\n${a85(pako.deflate(d))}\nQ`); }
      const I = await imgPixels(href), key = I.alpha, d = pixels(I.px, cs, key), jpg = /^data:image\/jpe?g/.test(href), u = jpg ? jpegRaw(d, I.w, I.h, nc) : pako.deflate(d); w(`q [${[W, 0, 0, H, x, y].map(n4).join(' ')}] concat ${CS} setcolorspace\n<</ImageType ${key ? 4 : 1}/Width ${I.w}/Height ${I.h}/BitsPerComponent 8/Decode[${'0 1 '.repeat(nc).trim()}]${key ? `/MaskColor[${'255 '.repeat(nc).trim()}]` : ''}/ImageMatrix[${I.w} 0 0 ${I.h} 0 0]\n/DataSource currentfile /ASCII85Decode filter /${jpg ? 'DCTDecode' : 'FlateDecode'} filter>>image\n${a85(u)}\nQ`); }
  };
  await drawSvg(svg, dev); const t = title.normalize('NFKD').replace(/[^\x20-\x7e]/g, '').replace(/[()\\]/g, ' ') || ANG.name, bx = b => [b.x - A.x, A.y + A.h - b.y - b.h, b.x + b.w - A.x, A.y + A.h - b.y].map(n4).join(' ');
  const sp = [...new Set([...spaces.values()].flatMap(q => q.names))].filter(n => n !== 'All' && !PROC.includes(n));
  const head = `%!PS-Adobe-3.0 EPSF-3.0\n%%BoundingBox: 0 0 ${Math.ceil(A.w - 1e-3)} ${Math.ceil(A.h - 1e-3)}\n%%HiResBoundingBox: 0 0 ${n4(A.w)} ${n4(A.h)}\n${trim ? `%%CropBox: ${bx(bleed || trim)}\n` : ''}%%Creator: ${ANG.name}\n%%Title: (${t})\n%%CreationDate: ${new Date().toISOString().slice(0, 16)}\n%%LanguageLevel: 3\n%%DocumentData: Clean7Bit\n${cs === 'cmyk' ? '%%DocumentProcessColors: Cyan Magenta Yellow Black\n' : ''}${sp.length ? sp.map((n, i) => `%%${i ? '+' : 'DocumentCustomColors:'} ${psName(n).replace(/ cvn$/, '')}\n`).join('') + sp.map((n, i) => `%%${i ? '+' : 'CMYKCustomColor:'} ${(inkDef(n)?.c || [0, 0, 0, 100]).map(v => n4(v / 100)).join(' ')} ${psName(n).replace(/ cvn$/, '')}\n`).join('') : ''}%%Pages: 1\n%%EndComments\n%%BeginProlog\n/FreihandDict ${80 + spaces.size} dict def FreihandDict begin\n/m{moveto}bind def/l{lineto}bind def/c{curveto}bind def/h{closepath}bind def/f{fill}bind def/f*{eofill}bind def\n/q{gsave}bind def/Q{grestore}bind def/k{setcmykcolor}bind def/rg{setrgbcolor}bind def\n${[...spaces.values()].map(q => `/${q.ref} ${q.def} def\n`).join('')}end\n%%EndProlog\n%%Page: 1 1\nsave FreihandDict begin\n0 0 m ${n4(A.w)} 0 l ${n4(A.w)} ${n4(A.h)} l 0 ${n4(A.h)} l h clip newpath\n[1 0 0 -1 ${n4(-A.x)} ${n4(A.y + A.h)}] concat\n`;
  return new Blob([head + out.join('\n') + '\nend restore\nshowpage\n%%Trailer\n%%EOF\n'], { type: 'application/postscript' });
}

/* ---------- Seiten zusammenstellen ---------- */
const alphaCache = new Map();
async function hasAlpha(href) { const k = href.length + href.slice(-80); if (/^data:image\/jpe?g/.test(href)) return false; if (!alphaCache.has(k)) alphaCache.set(k, (await imgPixels(href)).alpha); return alphaCache.get(k); }
async function needsFlat(p) { if (/ data-r[ =]|mix-blend-mode| opacity="|-opacity="/.test(p)) return true; for (const m of p.matchAll(/<image [^>]*?href="([^"]+)"/g)) if (await hasAlpha(m[1])) return true; return false; }
/* o: {fmt, cs, dpi, bg, only, bleed, marks, bars, x, kop, sep} */
async function printDoc(areas, o) {
  if (doc.icc && o.cs === 'cmyk') await loadProfile(doc.icc); const icc = o.cs === 'cmyk' ? prof() : null, x1 = o.x === 'x1'; if (o.x && !icc) throw new Error('Für PDF/X bitte ein Farbprofil wählen'); PL.clear(); if (o.cs === 'cmyk') await dxFuellen();
  const pdf = o.fmt === 'pdf' ? pdfWriter(o.sep ? 'gray' : o.cs, doc.name, { x: o.sep ? '' : o.x, icc: o.x && !o.sep ? icc : null, kop: o.kop }) : null, out = [], when = new Date().toLocaleString(spLoc(), { dateStyle: 'short', timeStyle: 'short' }); if (pdf) pdf.names = new Set();
  try {
    for (const [ti, T] of areas.entries()) {
      const bl = o.bleed ? T.bleed || 0 : 0, bars = o.bars && o.cs === 'cmyk', mg = bars ? bl + 29 : o.marks ? bl + 17 : bl, A = grow(T, mg), B = grow(T, bl), parts = await flatParts(B, { ...o, text: false, bg: x1 ? '#ffffff' : o.bg }, o.fmt === 'eps' || x1 ? needsFlat : null), root = svgNode(`${o.bg ? `<rect x="${n3(B.x)}" y="${n3(B.y)}" width="${n3(B.w)}" height="${n3(B.h)}" fill="${o.bg}"/>` : ''}${parts.join('\n')}`), d = root.ownerDocument, NS = root.namespaceURI;
      if (mg) { const cp = d.createElementNS(NS, 'g'); cp.setAttribute('clip-path', 'url(#beschnitt)'); while (root.firstChild) cp.append(root.firstChild); const cl = d.createElementNS(NS, 'clipPath'); cl.id = 'beschnitt'; const p = d.createElementNS(NS, 'path'); p.setAttribute('d', `M${n3(B.x)} ${n3(B.y)}L${n3(B.x + B.w)} ${n3(B.y)}L${n3(B.x + B.w)} ${n3(B.y + B.h)}L${n3(B.x)} ${n3(B.y + B.h)}Z`); cl.append(p); const df = d.createElementNS(NS, 'defs'); df.append(cl); root.append(df, cp); }
      const names = o.cs === 'cmyk' ? [...PROC, ...new Set([...spotsIn(parts.join('\n')), ...[...PL].filter(([k]) => k.startsWith('data:,')).flatMap(([, p]) => p.names.slice(4))])] : [], mark = async text => { root.querySelector('#marken')?.remove(); if (!o.marks && !bars) return; const g = d.createElementNS(NS, 'g'); g.id = 'marken'; for (const n of [...svgNode(await pressMarks(T, bl, names, { marks: o.marks, bars, lab: o.sep ? REGCOL : null }, text)).childNodes]) g.append(d.importNode(n, true)); root.append(g); }, title = `${doc.name}${areas.length > 1 ? ', ' + (T.name || 'Seite ' + (ti + 1)) : ''}`, trim = T.id || o.x ? T : null;
      if (o.sep) { for (const n of names) { await mark(`${title} · ${PROCDE[n] || n} · ${when}`); pdf.plate = n; pdf.names.add(n); await pdf.page(A, () => drawSvg(root, pdf.dev), trim, B); } continue; }
      await mark(`${title} · ${names.map(n => PROCDE[n] || n).join(', ')} · ${when}`); if (pdf) { names.slice(4).forEach(n => pdf.names.add(n)); await pdf.page(A, () => drawSvg(root, pdf.dev), trim, B); } else out.push(await epsFile(A, root, o.cs, doc.name, mg ? T : null, B, o.kop));
    } if (pdf) { const b = pdf.blob(); b.inks = [...pdf.names]; return [b]; } return out;
  } finally { PL.clear(); }
}
/* CMYK-TIFF aus den Auszügen, Schmuckfarben als CMYK-Ersatz, mit eingebettetem Farbprofil */
async function tiffCmyk(A, o) {
  if (doc.icc) await loadProfile(doc.icc); const { w, h, dpi } = rasterSize(A, o.dpi), P = await plates(A, dpi, artHtml(A, { text: false, only: o.only }), { kop: o.kop, px: [w, h] }), px = platesCmyk(P), E = [[256, 4, 1, w], [257, 4, 1, h], [258, 3, 4, 'bps'], [259, 3, 1, 1], [262, 3, 1, 5], [273, 4, 1, 'data'], [277, 3, 1, 4], [278, 4, 1, h], [279, 4, 1, px.length], [282, 5, 1, 'res'], [283, 5, 1, 'res'], [284, 3, 1, 1], [296, 3, 1, 2], [332, 3, 1, 1]], icc = prof()?.bytes; if (icc) E.push([34675, 7, icc.length, 'icc']); return { blob: tiffPack(E, px, dpi, icc), w, h };
}
