'use strict';
/* Schreiben als Photoshop-Datei (.psd). Das Dateiformat schreibt ag-psd (lib/agpsd.js, MIT).
   Zeichenebenen und Gruppen werden Ebenengruppen, jedes Objekt wird eine Ebene. Einfache Formen und einfacher Text bleiben bearbeitbar,
   alles andere kommt als Pixel. Das Gesamtbild liegt zusätzlich bei, Programme ohne Ebenen zeigen dieses. */
const PSW = { ebenen: 700, px: 260e6 }; /* mehr Ebenen oder Pixel verkraften Browser und Photoshop schlecht */
const PSBACK = Object.fromEntries(Object.entries(PSBM).filter(([k, v]) => !v[1] && k !== 'pass through').map(([k, v]) => [v[0], k]));
const psRgb = h => { const [r, g, b] = hex2rgb(h); return { r, g, b }; };
/* Pfad in Bildpunkten; Reihenfolge der Punkte: Griff davor, Anker, Griff danach */
const psPaths = (subs, eo, X, Y, k) => subs.map((s, i) => ({ open: !s.closed, operation: i ? undefined : 'combine', fillRule: eo ? 'even-odd' : 'non-zero', knots: s.pts.map(p => { const x = (p.x - X) * k, y = (p.y - Y) * k; return { linked: !!p.t, points: [x + p.ix * k, y + p.iy * k, x, y, x + p.ox * k, y + p.oy * k] }; }) }));
/* sRGB-Farbprofil (ICC 2.1), damit Photoshop die Farben nicht in seinen Arbeitsfarbraum umdeutet */
function psIcc() {
  const te = s => Uint8Array.from(s, c => c.charCodeAt(0)), F = v => Math.round(v * 65536), cat = L => { const o = new Uint8Array(L.reduce((n, q) => n + q.length, 0)); let i = 0; for (const q of L) { o.set(q, i); i += q.length; } return o; }, u32 = (...L) => { const o = new Uint8Array(L.length * 4), v = new DataView(o.buffer); L.forEach((q, i) => v.setInt32(i * 4, q)); return o; };
  const xyz = (...L) => cat([te('XYZ '), u32(0, ...L.map(F))]), name = 'sRGB IEC61966-2.1', desc = cat([te('desc'), u32(0, name.length + 1), te(name), new Uint8Array(1 + 8 + 3 + 67)]), N = 1024, trc = new Uint8Array(12 + N * 2), tv = new DataView(trc.buffer); trc.set(te('curv')); tv.setUint32(8, N); for (let i = 0; i < N; i++) { const x = i / (N - 1); tv.setUint16(12 + i * 2, Math.round((x <= .04045 ? x / 12.92 : ((x + .055) / 1.055) ** 2.4) * 65535)); }
  const T = [['desc', desc], ['cprt', cat([te('text'), u32(0), te('Public Domain'), new Uint8Array(1)])], ['wtpt', xyz(.9642, 1, .82491)], ['rXYZ', xyz(.43607, .22249, .01392)], ['gXYZ', xyz(.38515, .71687, .09708)], ['bXYZ', xyz(.14307, .06061, .7141)], ['rTRC', trc]]; let off = 128 + 4 + 9 * 12; const tab = [u32(9)], body = [];
  for (const [k, d] of T) { const p = cat([d, new Uint8Array((4 - d.length % 4) % 4)]); for (const n of k === 'rTRC' ? ['rTRC', 'gTRC', 'bTRC'] : [k]) tab.push(te(n), u32(off, d.length)); body.push(p); off += p.length; }
  const h = new Uint8Array(128), v = new DataView(h.buffer); v.setUint32(0, off); v.setUint32(8, 0x02100000); h.set(te('mntrRGB XYZ '), 12); [2026, 1, 1].forEach((q, i) => v.setUint16(24 + i * 2, q)); h.set(te('acsp'), 36); h.set(u32(F(.9642), F(1), F(.82491)), 68); return cat([h, ...tab, ...body]);
}
/* Kurve, wie Photoshop sie durch die Punkte legt (natürlicher Spline) */
function psSpline(p) {
  const n = p.length, y2 = Array(n).fill(0), u = Array(n).fill(0); for (let i = 1; i < n - 1; i++) { const s = (p[i][0] - p[i - 1][0]) / (p[i + 1][0] - p[i - 1][0]), q = s * y2[i - 1] + 2; y2[i] = (s - 1) / q; u[i] = (6 * ((p[i + 1][1] - p[i][1]) / (p[i + 1][0] - p[i][0]) - (p[i][1] - p[i - 1][1]) / (p[i][0] - p[i - 1][0])) / (p[i + 1][0] - p[i - 1][0]) - s * u[i - 1]) / q; } for (let i = n - 2; i >= 0; i--) y2[i] = y2[i] * y2[i + 1] + u[i];
  return x => { if (x <= p[0][0]) return p[0][1]; if (x >= p[n - 1][0]) return p[n - 1][1]; let i = 0; while (x > p[i + 1][0]) i++; const h = p[i + 1][0] - p[i][0], a = (p[i + 1][0] - x) / h, b = 1 - a; return clamp(a * p[i][1] + b * p[i + 1][1] + ((a ** 3 - a) * y2[i] + (b ** 3 - b) * y2[i + 1]) * h * h / 6, 0, 255); };
}
/* Stützpunkte, mit denen Photoshop die Funktion F (0…1) trifft; P0 = Punkte des Benutzers, die bleiben, wenn sie passen */
function psPoints(F, P0) {
  const y = Array.from({ length: 256 }, (_, i) => clamp(F(i / 255), 0, 1) * 255), err = p => { const f = psSpline(p); let m = 0, k = -1; for (let i = 0; i < 256; i++) { const e = Math.abs(f(i) - y[i]); if (e > m && !p.some(q => Math.abs(q[0] - i) < 4)) { m = e; k = i; } } return [m, k]; }, max = p => { const f = psSpline(p); return Math.max(...y.map((v, i) => Math.abs(f(i) - v))); }, out = p => ({ L: p.map(q => ({ input: q[0], output: q[1] })), e: max(p) });
  if (P0 && P0.length < 15 && max(P0) < 1.6) return out(P0); const p = [[0, Math.round(y[0])], [255, Math.round(y[255])]]; let best = p.slice(), b = max(p); while (p.length < 14) { const [m, k] = err(p); if (m < .8 || k < 0) break; p.push([k, Math.round(y[k])]); p.sort((a, z) => a[0] - z[0]); const e = max(p); if (e < b) { b = e; best = p.slice(); } } return out(best);
}
const psCurves = (F, P) => { const id = { L: [{ input: 0, output: 0 }, { input: 255, output: 255 }], e: 0 }, C = F.length === 1 ? [psPoints(F[0], P), id, id, id] : [id, ...F.map(q => q ? psPoints(q) : id)]; return C.every(q => q.e < 5) ? { type: 'curves', channels: C.map(q => q.L) } : null; };
const psMixer = M => ({ type: 'channel mixer', monochrome: false, ...Object.fromEntries(['red', 'green', 'blue'].map((k, i) => [k, { red: Math.round(M[i * 5] * 100), green: Math.round(M[i * 5 + 1] * 100), blue: Math.round(M[i * 5 + 2] * 100), constant: Math.round((M[i * 5 + 4] || 0) * 100) }])) });
const psGrey = w => ({ type: 'channel mixer', monochrome: true, gray: { red: w[0], green: w[1], blue: w[2], constant: 0 } });
/* Einstellungsebene in Photoshop-Korrekturen, die dort dasselbe Ergebnis geben. Was Photoshop unter demselben Namen anders rechnet, kommt als
   Gradationskurve und Kanalmixer. Ergebnis: Liste von unten nach oben, null = geht so nicht */
function psAdj(f) {
  const one = (...L) => L.every(Boolean) ? L : null;
  /* In Photoshop nachgemessen: Diese drei stimmen auch unter ihrem eigenen Namen und behalten dort ihre Regler */
  if (f.t === 'expo' && !f.ofs && f.g === 1) return [{ type: 'exposure', exposure: f.ev, offset: 0, gamma: 1 }];
  if (f.t === 'huesat' && !f.col && !f.h && !f.s && f.l > 0) { const z = { hue: 0, saturation: 0, lightness: 0 }, w = a => ({ a: (a + 360) % 360, b: (a + 390) % 360, c: (a + 420) % 360, d: (a + 450) % 360, ...z }); return [{ type: 'hue/saturation', colorize: false, colorization: { hue: 0, saturation: 25, lightness: 0 }, master: { ...z, lightness: Math.round(f.l) }, reds: w(-45), yellows: w(15), greens: w(75), cyans: w(135), blues: w(195), magentas: w(255) }]; }
  if (f.t === 'selc' && f.rel && !['w', 'n', 'k'].some(k => f.c[k]?.some(Boolean))) { const o = { type: 'selective color', mode: 'relative' }; for (const [k, n] of Object.entries({ r: 'reds', y: 'yellows', g: 'greens', c: 'cyans', b: 'blues', m: 'magentas', w: 'whites', n: 'neutrals', k: 'blacks' })) { const q = f.c[k] || [0, 0, 0, 0]; o[n] = { c: Math.round(q[0]), m: Math.round(q[1]), y: Math.round(q[2]), k: Math.round(q[3]) }; } return [o]; }
  switch (f.t) {
    case 'bricon': case 'expo': { const F = XTAB(f); return one(psCurves([F[0]])); }
    case 'levels': return one({ type: 'levels', channels: ['m', 'r', 'g', 'b'].map(c => c === f.ch ? { shadowInput: Math.round(f.b), highlightInput: Math.round(f.w), shadowOutput: Math.round(f.ob), highlightOutput: Math.round(f.ow), midtoneInput: f.g } : { shadowInput: 0, highlightInput: 255, shadowOutput: 0, highlightOutput: 255, midtoneInput: 1 }) });
    case 'curves': { const P = c => (f.c[c] || LIN()).map(p => p.map(Math.round)).sort((a, b) => a[0] - b[0]).filter((q, i, A) => !i || q[0] > A[i - 1][0]), C = ['m', 'r', 'g', 'b'].map(c => psPoints(curveFn(f.c[c] || LIN()), P(c))); return C.every(q => q.e < 5) ? [{ type: 'curves', channels: C.map(q => q.L) }] : null; }
    case 'balance': return one(psCurves(XTAB(f)));
    case 'negativ': return f.amt === 100 ? [{ type: 'invert' }] : one(psCurves([x => lerp(x, 1 - x, f.amt / 100)]));
    case 'poster': return [{ type: 'posterize', levels: Math.round(f.k) }];
    case 'mixer': return [psMixer(['r', 'g', 'b'].flatMap(a => [f[a + 'r'] / 100, f[a + 'g'] / 100, f[a + 'b'] / 100, 0, 0]))];
    case 'pfilter': { const M = XMAT(f); return one(psCurves([0, 6, 12].map(i => x => x * M[0][i]))); }
    case 'bw': { const T = XTAB(f); return one(psGrey([f.r, f.g, f.b].map(Math.round)), ...(T ? [psCurves(T)] : [])); }
    case 'gmap': return f.amt < 100 ? null : one(psGrey([30, 59, 11]), psCurves(XTAB(f)));
    case 'thresh': return one(psGrey([30, 59, 11]), f.soft ? psCurves([XTAB(f)[0]]) : { type: 'threshold', level: Math.round(f.lim) });
    case 'huesat': { const T = XTAB(f), t = T ? [psCurves(f.col ? T : [T[0]])] : []; if (f.col) return one(psGrey([30, 59, 11]), ...t); const h = f.h * D2R, c = Math.cos(h), s = Math.sin(h), L = []; if (f.h) L.push(psMixer([.213 + c * .787 - s * .213, .715 - c * .715 - s * .715, .072 - c * .072 + s * .928, 0, 0, .213 - c * .213 + s * .143, .715 + c * .285 + s * .14, .072 - c * .072 - s * .283, 0, 0, .213 - c * .213 - s * .787, .715 - c * .715 + s * .715, .072 + c * .928 + s * .072, 0, 0])); if (f.s) L.push(psMixer(satM(f.s < 0 ? 1 + f.s / 100 : 1 + f.s / 50))); return one(...L, ...t) || null; }
  } return null;
}
/* Tabellen und Matrizen aus dem Filter der Korrektur selbst lesen, damit es nur eine Formel gibt */
const XTAB = f => { const m = FX[f.t].x(f).match(/<feFunc([RGB]) type="table" tableValues="([^"]+)"/g); if (!m) return null; const T = {}; for (const q of m) { const z = q.match(/<feFunc([RGB]) type="table" tableValues="([^"]+)"/), v = z[2].trim().split(/[\s,]+/).map(Number), n = v.length - 1; T[z[1]] = x => { const i = Math.min(n - 1, Math.floor(x * n)), t = x * n - i; return lerp(v[i], v[i + 1], t); }; } return ['R', 'G', 'B'].map(k => T[k] || null); };
const XMAT = f => [...FX[f.t].x(f).matchAll(/<feColorMatrix values="([^"]+)"/g)].map(m => m[1].trim().split(/[\s,]+/).map(Number));
/* Umriss einer Linie, genauer als strokeOutline: Der Rand wird an Ecken, an Übergängen zwischen Gerade und Bogen und spätestens alle 80 Grad geteilt und dazwischen eng angepasst */
function psOutline(subs, a) {
  const K = 1000, o = new ClipperLib.ClipperOffset(a.miter || 4, .01 * K), r = new ClipperLib.Paths(), E = ClipperLib.EndType, J = ClipperLib.JoinType[JT[a.join || 'miter']], fine = s => { const q = new paper.Path({ insert: false, closed: s.closed, segments: s.pts.map(p => [[p.x, p.y], [p.ix, p.iy], [p.ox, p.oy]]) }); q.flatten(.01); return q.segments.map(g => ({ X: Math.round(g.point.x * K), Y: Math.round(g.point.y * K) })); };
  for (const s of subs) o.AddPath(fine(s), J, s.closed ? E.etClosedLine : a.cap === 'round' ? E.etOpenRound : a.cap === 'square' ? E.etOpenSquare : E.etOpenButt);
  o.Execute(r, a.width / 2 * K); return r.map(q => q.map(v => ({ x: v.X / K, y: v.Y / K }))).filter(q => q.length > 2).map(q => {
    const n = q.length, len = i => Math.hypot(q[(i + 1) % n].x - q[i].x, q[(i + 1) % n].y - q[i].y), dir = i => Math.atan2(q[(i + 1) % n].y - q[i].y, q[(i + 1) % n].x - q[i].x), turn = i => { let d = dir(i) - dir((i + n - 1) % n); if (d > Math.PI) d -= 2 * Math.PI; if (d < -Math.PI) d += 2 * Math.PI; return Math.abs(d); }, hard = i => { const u = len((i + n - 1) % n), v = len(i); return turn(i) > .25 || Math.max(u, v) > 6 * Math.min(u, v); };
    let s0 = 0; while (s0 < n && !hard(s0)) s0++; s0 %= n; const cut = [0]; let t = 0; for (let j = 1; j < n; j++) { t += turn((s0 + j) % n); if (hard((s0 + j) % n) || t > 1.4) { cut.push(j); t = 0; } } cut.push(n);
    const out = []; for (let c = 0; c < cut.length - 1; c++) { const run = []; for (let j = cut[c]; j <= cut[c + 1]; j++) run.push(q[(s0 + j) % n]); let f; if (run.length === 2) f = run.map(v => P(v.x, v.y)); else { const g = new paper.Path({ insert: false, segments: run.map(v => [v.x, v.y]) }); g.simplify(.0004); f = fromPaper(g)[0].pts; } if (out.length) { const l = out[out.length - 1]; l.ox = f[0].ox; l.oy = f[0].oy; f.shift(); } out.push(...f); }
    const l = out.pop(); out[0].ix = l.ix; out[0].iy = l.iy; return { closed: true, pts: out };
  });
}
/* Umrechnung der Bildpunkte nach CMYK für ag-psd: feste CMYK-Werte und Schmuckfarben der Zeichnung genau, alles andere über das Farbprofil. Eingabe und Ausgabe 0 bis 1 */
function psInk() {
  const T = new Map(), Q = prof(), G = Q && grid3(Q), z = [], add = h => { const [r, g, b] = hex2rgb(h), k = r << 16 | g << 8 | b; if (!T.has(k)) T.set(k, cmykOf(h).slice(0, 4).map(v => clamp(v, 0, 100) / 100)); return T.get(k); }; for (const h of new Set((JSON.stringify([doc.layers, doc.symbols, doc.masters]).match(/#[0-9a-f]{6}\b/gi) || []).map(q => q.toLowerCase()))) add(h); add('#ffffff'); add('#000000');
  let last = -1, L = null; const f = (r, g, b, O) => { const R = Math.round(r * 255), H = Math.round(g * 255), B = Math.round(b * 255), k = R << 16 | H << 8 | B; if (k !== last) { last = k; L = T.get(k); if (!L) { if (G) { simplex(G, 33, 3, 4, [r, g, b], z); L = z.slice(0, 4).map(v => clamp(v / 255, 0, 1)); } else L = rgb2cmyk([R, H, B]).map(v => v / 100); } } O[0] = L[0]; O[1] = L[1]; O[2] = L[2]; O[3] = L[3]; }; f.add = add; return f;
}
async function psdFile(A, o) {
  const cmy = o.pla === 'cmyke'; if (cmy) o = { ...o, pad: 'fest' };
  if (o.pla === 'cmyk') return psCmyk(A, o); const flat1 = o.pla === 'eine', pix = o.pla === 'pix'; const X = await loadPsdLib(), S = rasterSize(A, o.dpi || 150), kx = S.w / A.w, ky = S.h / A.h, note = { merged: 0 }, fonts = new Set(); let sum = 0, tick = 0;
  /* Bild eines SVG-Stücks, auf ganze Bildpunkte gelegt und auf den Bereich beschnitten */
  const shot = async (h, b, free) => {
    const ex = free && sum < PSW.px / 4 && S.w * S.h < PSW.px / 8 ? 1 : 0, x0 = Math.max(-ex * S.w, Math.floor((b.x - A.x) * kx) - 1), y0 = Math.max(-ex * S.h, Math.floor((b.y - A.y) * ky) - 1), x1 = Math.min(S.w * (1 + ex), Math.ceil((b.x + b.w - A.x) * kx) + 1), y1 = Math.min(S.h * (1 + ex), Math.ceil((b.y + b.h - A.y) * ky) + 1), w = x1 - x0, H = y1 - y0; if (!(w > 0 && H > 0)) return null;
    sum += w * H; if (++tick % 25 === 0) await new Promise(r => setTimeout(r)); return { left: x0, top: y0, right: x1, bottom: y1, canvas: await svgCanvas(svgDoc({ x: A.x + x0 / kx, y: A.y + y0 / ky, w: w / kx, h: H / ky }, { parts: [].concat(h), px: [w, H] }), w, H) };
  };
  const plain = it => ({ ...it, op: 1, bm: 'normal', hide: false }), html = (it, C) => mtSplit(renderItem(plain(it), C)).join(''), box = it => visBounds(it) || (bounds(it) && grow(bounds(it), 1)), fxOf = it => (it.fx || []).filter(f => !f.off);
  const base = (it, name) => ({ name: (it.name || spT(name || ebName(it))).slice(0, 200), opacity: clamp(it.op ?? 1, 0, 1), blendMode: PSBACK[it.bm] || 'normal', hidden: !!it.hide });
  const lensIn = it => !it.adjl && /"t":"lens"/.test(JSON.stringify(it.items ? it.items : it.attrs || []));
  const adjOf = it => { const F = fxOf(it); if (F.length !== 1 && (F.length === 0 || mkOn(it) || (it.op ?? 1) < .999 || it.bm && it.bm !== 'normal')) return null; const L = F.map(psAdj); if (!L.every(q => q?.length)) return null; const R = L.flat(); return R.length < 2 || !(mkOn(it) || (it.op ?? 1) < .999 || it.bm && it.bm !== 'normal') ? R : null; };
  const isGrp = it => it.type === 'group' && !fxOf(it).length;
  /* kann die Gruppe als Ebenengruppe stehen bleiben? */
  const native = it => it.adjl ? o.pad !== 'fest' && !!adjOf(it) : isGrp(it) ? it.items.every(native) : !lensIn(it) && !(it.items && adjIn(it.items));
  const count = L => L.reduce((n, it) => n + (isGrp(it) && native(it) ? 1 + count(it.items) : 1), 0);
  const maskOf = async (it, cut) => { const m = mkOn(it), b = (m || cut) && box({ ...it, fx: [] }); if (!b) return null; const w = cut ? `<path d="${toD(geo(it))}" fill="#fff"/>` : `<rect x="${b.x - 4}" y="${b.y - 4}" width="${b.w + 8}" height="${b.h + 8}" fill="#fff"/>`, h = m ? maskWrap(w, m, b, it.id) : w, s = await shot(h, b, !cut); if (!s) return null; const g = s.canvas.getContext('2d'), d = g.getImageData(0, 0, s.canvas.width, s.canvas.height), q = d.data; for (let i = 0; i < q.length; i += 4) { q[i] = q[i + 1] = q[i + 2] = q[i + 3]; q[i + 3] = 255; } g.putImageData(d, 0, 0); return { ...s, defaultColor: 0 }; };
  const color = h => ({ type: 'color', color: psRgb(h) }), px = v => ({ units: 'Pixels', value: v });
  /* Form mit einer Farbe und höchstens einer einfachen Linie */
  const shapeOf = (it, any) => {
    const txt = it.type === 'text'; if (txt && (o.ptx !== 'form' || textLayout(it).parts.length > 1 || textLayout(it).parts[0]?.color) || it.type === 'image' || !txt && !isLeaf(it) || fxOf(it).length) return null; const at = (txt ? headOf(it) || it : it).attrs.filter(a => a.on), f = at.filter(a => a.k === 'fill'), s = at.filter(a => a.k === 'stroke'); if (f.length > 1 || s.length > 1 || !at.length || f[0] && s[0] && at.indexOf(f[0]) > at.indexOf(s[0])) return null; if (f[0] && (f[0].t !== 'solid' || foX(f[0])) || s[0] && (s[0].t !== 'basic' || s[0].wp || s[0].as || s[0].ae || s[0].inn) || /* Füllung und Linie als zwei Flächen, siehe splitOf */ s[0] && !any && o.pst === 'zwei' && !s[0].dash || at.some(a => a.ovp)) return null; if (f[0] && s[0] && at.some(a => (a.alpha ?? 1) < 1)) return null;
    let G = geo(it); if (txt && G.length) G = fromPaper(toPaper(G, 'nonzero').unite(undefined, { insert: false })); /* Buchstaben, die sich überlappen, bekämen sonst Löcher */ if (!G.length || G.reduce((n, q) => n + q.pts.length, 0) > (txt ? 12000 : 4000) || f[0] && !offenVoll(it) && G.some(q => !q.closed)) return null; const al = (f[0] || s[0]).alpha ?? 1, a = s[0], w = a ? a.width * kx : 1;
    return { al, vectorMask: { paths: psPaths(G, !txt && it.fr !== 'nonzero', A.x, A.y, kx) }, vectorFill: color(f[0]?.color || '#ffffff'), /* ohne Linie im alten Aufbau, den auch Photoshop vor CS6 als Form kennt */ ...(!a ? {} : { vectorStroke: { strokeEnabled: true, fillEnabled: !!f[0], lineWidth: px(w), lineDashOffset: px(0), miterLimit: a?.miter || 4, lineCapType: a?.cap || 'butt', lineJoinType: a?.join || 'miter', lineAlignment: { in: 'inside', out: 'outside' }[a?.lg] || 'center', scaleLock: false, strokeAdjust: false, lineDashSet: a ? String(a.dash || '').split(/[\s,]+/).filter(Boolean).map(v => ({ units: 'None', value: a.width ? v / a.width : 0 })) : [], blendMode: 'normal', opacity: 1, content: color(a?.color || '#000000'), resolution: S.dpi } }) };
  };
  /* Für Photoshop vor CS6: Linie als eigene Fläche, damit beides eine bearbeitbare Form ist. Ergebnis: Teile von unten nach oben */
  const splitOf = it => {
    if (o.pst !== 'zwei' || it.type === 'text' && o.ptx !== 'form' || it.type === 'image' || fxOf(it).length) return null; const H = it.type === 'text' ? headOf(it) || it : it, at = (H.attrs || []).filter(a => a.on), s = at.filter(a => a.k === 'stroke'), f = at.filter(a => a.k === 'fill'); if (s.length !== 1 || s[0].lg || f.length > 1 || f[0] && at.indexOf(f[0]) > at.indexOf(s[0]) || s[0].dash || at.some(a => (a.alpha ?? 1) < 1)) return null;
    const probe = { ...it, attrs: [...f, { ...s[0] }] }; if (!shapeOf(probe, 1)) return null; const L = psOutline(it.type === 'text' ? fromPaper(toPaper(geo(it), 'nonzero').unite(undefined, { insert: false })) : geo(it), s[0]); if (!L.length) return null;
    const own = { op: 1, bm: 'normal', mask: null, hide: false, fx: [] }; return [...(f.length ? [{ ...it, ...own, id: uid(), attrs: f, runs: undefined, name: spT('Füllung') }] : []), { ...mkPath(L, [solid(s[0].color)]), name: spT('Linie') }];
  };
  const textOf = it => {
    if (it.type !== 'text' || o.ptx === 'form' || istFein(it) || it.path || it.shape || it.link || it.chain?.length || it.runs?.length || it.paras?.some(Boolean) || it.caps || it.shift || it.cols > 1 || fxOf(it).length || !it.text?.trim() || /\t/.test(it.text)) return null; const at = it.attrs.filter(a => a.on); if (at.length !== 1 || at[0].k !== 'fill' || at[0].t !== 'solid') return null;
    const e = pick(it.font, it.style), n = e.font?.names?.postScriptName, ps = n?.en || (n && Object.values(n)[0]) || it.font.replace(/ /g, '') + '-' + it.style, L = layoutText(it), m = it.m, bx = it.w ? [0, 0, it.w * kx, (it.h || L.box?.h || it.size * 1.5) * kx] : null;
    return { al: at[0].alpha ?? 1, fnt: e, text: { text: it.text, transform: [m[0], m[1], m[2], m[3], (m[4] - A.x) * kx, (m[5] - A.y) * ky], antiAlias: 'smooth', orientation: 'horizontal', style: { font: { name: ps }, fontSize: it.size * kx, fillColor: psRgb(at[0].color), tracking: Math.round(it.track || 0), horizontalScale: (it.hs || 100) / 100, verticalScale: 1, autoLeading: false, leading: (it.lead || 1.2) * it.size * kx, underline: !!it.ul, strikethrough: !!it.so }, paragraphStyle: { justification: { l: 'left', r: 'right', c: 'center', j: 'justify-left' }[it.align] || 'left', firstLineIndent: (it.ind || 0) * kx, startIndent: (it.ml || 0) * kx, endIndent: (it.mr || 0) * kx, spaceBefore: (it.sb || 0) * kx, spaceAfter: (it.sa || 0) * kx }, ...(bx ? { shapeType: 'box', boxBounds: bx } : { shapeType: 'point', pointBase: [0, 0] }) } };
  };
  const pixel = async (it, C, name) => { const b = box(it), s = b && await shot(html(it, C), b, !lensIn(it)); return s && { ...base(it, name), ...s }; };
  const layerOf = async (it, C) => {
    const b = box(it); if (!b || !it.adjl && !hits(b, A)) return [];
    if (it.adjl) { const L = adjOf(it), g = bounds(it), full = g && g.x <= A.x + .5 && g.y <= A.y + .5 && g.x + g.w >= A.x + A.w - .5 && g.y + g.h >= A.y + A.h - .5, m = await maskOf(it, !full); return L.map((a, i) => ({ ...base({ ...it, name: L.length > 1 ? `${it.name || spT('Korrektur')} ${i + 1}` : it.name }, 'Korrektur'), adjustment: a, ...(m ? { mask: m } : {}) })); }
    if (isGrp(it) && native(it)) {
      const m = await maskOf(it), c = it.clip, CK = cmy && c ? { below: under(C) } : C; if (CK !== C) { const F = (c.attrs || []).filter(a => a.on && a.k === 'fill'); if (F.length) CK.below.push(...mtSplit(renderItem({ ...c, attrs: F, fx: [], id: uid() }, C))); } const kids = await layers(it.items, CK); if (!kids.length && !c) return []; const g = { ...base(it, 'Gruppe'), opened: false, children: kids }; if (g.opacity > .999 && g.blendMode === 'normal' && !it.iso && !m) g.blendMode = 'pass through'; if (m) g.mask = m; if (!c) return [g];
      /* in Form eingefügt: Form als Vektormaske, ihre eigene Füllung und Linie als Ebenen darunter und darüber */
      const V = { paths: psPaths(geo(c), c.fr !== 'nonzero', A.x, A.y, kx) }, at = (c.attrs || []).filter(a => a.on), part = async k => { const L = at.filter(a => a.k === k), q = L.length && { ...c, attrs: L, fx: [], id: uid() }; return q ? cmy ? inkLayer(q, C) : layerOf(q, C) : []; }, dn = await part('fill'), up = await part('stroke');
      if (!dn.length && !up.length) { g.vectorMask = V; return [g]; } return [{ ...g, children: [...dn, { name: spT('Inhalt'), opacity: 1, blendMode: 'pass through', opened: false, children: kids, vectorMask: V }, ...up] }];
    }
    const Q = splitOf(it); if (Q) { const kids = []; for (const q of Q) kids.push(...await layerOf(q, C)); const m = await maskOf(it); if (!kids.length) return []; return Q.length === 1 && !m ? [{ ...kids[0], ...base(it) }] : [{ ...base(it), opened: false, children: kids, ...(m ? { mask: m } : {}) }]; }
    const T = textOf(it) || shapeOf(it), m = !fxOf(it).length && await maskOf(it), bare = m ? { ...it, mask: null } : it, l = await pixel(bare, C); if (!l) return []; if (m) l.mask = m; if (!T) return [l];
    const { al, fnt, ...v } = T; if (fnt) fonts.add(fnt); if (al < .999) { const at = clone(bare.attrs); at.forEach(a => { a.alpha = 1; }); const s = await pixel({ ...bare, attrs: at }, C); Object.assign(l, s, { opacity: l.opacity * al }); } return [{ ...l, ...v }];
  };
  /* CMYK mit Ebenen: Photoshop mischt dort in Druckfarben, das gäbe andere Farben. Deckendes bleibt eine eigene, bearbeitbare Ebene.
     Durchsichtiges und Mischmodi werden zum deckenden Bild samt Untergrund, Einstellungsebenen für die ganze Seite in die Farben gerechnet (post) */
  let post = []; const ink = cmy && psInk(), done = new Map(), paper = c => { if (!o.bg) return c; const q = cvs(c.width, c.height); q.g.fillStyle = o.bg; q.g.fillRect(0, 0, c.width, c.height); q.g.drawImage(c, 0, 0); return q; }, mapped = async c0 => {
    if (!post.length) return c0; const w = c0.width, h = c0.height; let c = cvs(w, h); c.g.drawImage(c0, 0, 0); const d = c.g.getImageData(0, 0, w, h), al = new Uint8Array(w * h); for (let i = 0; i < al.length; i++) { al[i] = d.data[i * 4 + 3]; if (al[i]) d.data[i * 4 + 3] = 255; } c.g.putImageData(d, 0, 0);
    /* aiMap rechnet nur mit deckenden Bildern richtig, die Deckkraft kommt danach zurück */
    for (const a of post) c = await aiMap(c, a); const r = c.getContext('2d').getImageData(0, 0, w, h); for (let i = 0; i < al.length; i++) r.data[i * 4 + 3] = al[i]; const q = cvs(w, h); q.g.putImageData(r, 0, 0); return q;
  };
  const inkOfRgb = async q => { let h = rgb2hex([q.r, q.g, q.b]); if (post.length) { const k = h + post.map(a => a.id); if (!done.has(k)) { const c = cvs(2, 2); c.g.fillStyle = h; c.g.fillRect(0, 0, 2, 2); const d = (await mapped(c)).getContext('2d').getImageData(0, 0, 1, 1).data; done.set(k, rgb2hex([d[0], d[1], d[2]])); } h = done.get(k); } const v = ink.add(h); return { h, c: v[0] * 255, m: v[1] * 255, y: v[2] * 255, k: v[3] * 255 }; };
  const inked = async l => {
    if (l.children) { for (const q of l.children) await inked(q); return l; } const solo = l.text || l.vectorFill && !l.vectorStroke, pick1 = l.text ? l.text.style.fillColor : l.vectorFill?.color; let h = '';
    const cv = async q => { const { h: x, ...v } = await inkOfRgb(q); h = x; return v; }; if (l.vectorStroke) l.vectorStroke.content.color = await cv(l.vectorStroke.content.color); if (pick1) { const v = await cv(pick1); if (l.text) l.text.style.fillColor = v; else l.vectorFill.color = v; }
    if (l.canvas) { if (solo) { const c = cvs(l.canvas.width, l.canvas.height); c.g.drawImage(l.canvas, 0, 0); c.g.globalCompositeOperation = 'source-in'; c.g.fillStyle = h; c.g.fillRect(0, 0, c.width, c.height); l.canvas = c; } else if (post.length) l.canvas = await mapped(l.canvas); } return l;
  };
  /* Bild eines Objekts samt allem darunter, genau so weit, wie das Objekt reicht */
  const under = C => { const B = [...C.below]; if (C.below.col) B.col = { ...C.below.col }; return B; };
  const bake = async (it, C) => {
    const b = box(it), s = b && await shot(html(it, C), b); if (!s) return []; const B = under(C); B.push(...mtSplit(renderItem(it, C))); if (it.adjl) adjCol(it, B); for (const a of post) { B.push(...mtSplit(renderItem(a, { below: B }))); adjCol(a, B); } const t = await shot(belowOf(B), b); if (!t) return [];
    const c = paper(t.canvas), q = cvs(c.width, c.height); q.g.drawImage(c, 0, 0); const d = q.g.getImageData(0, 0, c.width, c.height), a = s.canvas.getContext('2d').getImageData(0, 0, c.width, c.height).data; for (let i = 3; i < a.length; i += 4) if (!a[i]) d.data[i] = 0; q.g.putImageData(d, 0, 0); note.inked = 1; return [{ ...base({ ...it, op: 1, bm: 'normal' }, it.adjl ? 'Korrektur (eingerechnet)' : ''), left: t.left, top: t.top, right: t.right, bottom: t.bottom, canvas: q }];
  };
  /* Hat das Bild Flächen, die weder deckend noch leer sind? Kanten zählen nicht */
  const soft = c => { const w = c.width, h = c.height, d = c.getContext('2d').getImageData(0, 0, w, h).data, half = i => d[i * 4 + 3] > 6 && d[i * 4 + 3] < 249; let n = 0, all = 0; for (let y = 1; y < h - 1; y++) for (let x = 1; x < w - 1; x++) { const i = y * w + x; if (d[i * 4 + 3] > 6) all++; if (half(i) && half(i - 1) && half(i + 1) && half(i - w) && half(i + w) && half(i - w - 1) && half(i + w + 1) && half(i - w + 1) && half(i + w - 1)) n++; } return n > 8 && n > all * .004; };
  const mixes = L => L.some(c => c.bm && c.bm !== 'normal' || c.adjl || c.items && mixes(c.items));
  const inkLayer = async (it, C, one) => {
    if (!box(it) || !hits(box(it), A)) return []; if (it.hide) return [await pixel(it, C)].filter(Boolean); if (it.adjl || (it.op ?? 1) < .999 || it.bm && it.bm !== 'normal' || mkOn(it) || lensIn(it) || it.iso && it.items && mixes(it.items)) return bake(it, C);
    if (isGrp(it)) { if (!native(it) || one) return one && !mixes(it.items) ? inkPix(it, C) : bake(it, C); const L = await layerOf(it, C); return L; }
    if (!one) { const T = textOf(it) || shapeOf(it, 1); if (T && T.al > .999) { const L = await layerOf(it, C); for (const l of L) await inked(l); return L; } }
    return inkPix(it, C);
  };
  const inkPix = async (it, C) => { const l = await pixel(it, C); if (!l) return []; return soft(l.canvas) ? bake(it, C) : [await inked(l)]; };
  const inkLayers = async (L, C) => { const out = [], C2 = { below: under(C) }; for (const it of L) { out.push(...await inkLayer(it, C2)); if (!it.hide) C2.below.push(...mtSplit(renderItem(it, C2))); } return out; };
  const layers = async (L, C) => { if (cmy) return inkLayers(L, C); const out = []; for (const it of L) out.push(...await layerOf(it, C)); return out; };

  const flat0 = flat1 && (await rasterArea(A, o.dpi || 150, { bg: o.bg, only: o.only })).c, root = [], C0 = { below: [] };  if (o.bg && !flat1) { const c = cvs(S.w, S.h); c.g.fillStyle = o.bg; c.g.fillRect(0, 0, S.w, S.h); root.push({ name: spT('Hintergrund'), left: 0, top: 0, right: S.w, bottom: S.h, canvas: c }); }
  if (!flat1) for (const p of doc.pages) if (hits(p, A)) { const h = masterHtml(p, C0); if (h) { C0.below.push(h); const s = await shot(h, p); if (s) root.push({ name: spT('Musterseite'), ...s }); } }
  const LY = doc.layers.map(l => ({ l, L: l.items.filter(it => (!o.only || o.only.includes(it.id)) && (it.adjl || box(it) && hits(box(it), A))) })).filter(q => q.L.length && (q.l.vis || !o.only) && q.l.print), all = LY.reduce((n, q) => n + count(q.L), 0), tops = LY.reduce((n, q) => n + q.L.length, 0), lvl = all <= PSW.ebenen && !pix ? 0 : tops <= PSW.ebenen ? 1 : 2; if (lvl > (pix ? 1 : 0) && !flat1) note.merged = lvl;
  if (flat1) { if (LY.length) root.push({ name: spT(o.bg ? 'Hintergrund' : 'Zeichnung'), left: 0, top: 0, right: S.w, bottom: S.h, canvas: flat0 }); } else for (const { l, L } of LY) {
    const late = i => cmy && l.vis ? L.slice(i + 1).filter(q => q.adjl && !q.hide && aiAdj(q, A)) : []; const kids = [], C = l.vis ? C0 : { below: [] }; let pack = [];
    for (const it of L) {
      const h = l.vis && !it.hide ? mtSplit(renderItem(it, C)) : [], bakeIt = !native(it); if (sum > PSW.px && !note.merged) note.merged = 1; const all1 = lvl === 2 || sum > PSW.px;
      if (cmy && !all1) { const n = LY.findIndex(q => q.l === l), up = LY.slice(n + 1).filter(q => q.l.vis).flatMap(q => q.L.filter(w => w.adjl && !w.hide && aiAdj(w, A))); post = l.vis ? [...late(L.indexOf(it)), ...up] : []; if (it.adjl && !it.hide && l.vis && aiAdj(it, A)) note.inked = 1; else kids.push(...await inkLayer(it, C, lvl === 1)); }
      else if (bakeIt) { await flush(); const p = await pixel(it, C, it.adjl ? 'Korrektur (eingerechnet)' : ''); if (p) kids.push(p); note.baked = 1; }
      else if (it.adjl) { await flush(); kids.push(...await layerOf(it, C)); }
      else if (all1) pack.push(...h); else if (lvl === 1) { const p = await pixel(it, C); if (p) kids.push(p); } else kids.push(...await layerOf(it, C));
      if (l.vis && !it.hide) { C0.below.push(...h); if (it.adjl) adjCol(it, C0.below); }
    }
    async function flush() { if (!pack.length) return; const s = await shot(pack, A); pack = []; if (s) kids.push({ name: l.name, ...s }); }
    await flush(); if (kids.length) root.push({ name: l.name || 'Ebene', opacity: 1, blendMode: 'pass through', opened: true, hidden: !l.vis, children: kids });
  }
  if (!root.length || !LY.length && root.length === (o.bg && !flat1 ? 1 : 0)) throw new Error('Es gibt nichts zu exportieren');
  /* Das Papier ist in der Zeichnung kein Untergrund für Mischmodi. Mit Hintergrundebene muss die Zeichnung darum eine Gruppe für sich sein */
  if (o.bg && !flat1 && !cmy && LY.some(q => q.L.some(i => [...walk([i])].some(w => w.it.adjl || w.it.bm && w.it.bm !== 'normal')))) root.push({ name: spT('Zeichnung'), opacity: 1, blendMode: 'normal', opened: true, children: root.splice(1) });
  const c = flat0 || (await rasterArea(A, o.dpi || 150, { bg: o.bg || (cmy ? '#ffffff' : null), only: o.only })).c, gd = (doc.guides || []).map(g => ({ direction: g.o === 'v' ? 'vertical' : 'horizontal', location: g.o === 'v' ? (g.p - A.x) * kx : (g.p - A.y) * ky })).filter(g => g.location >= 0 && g.location <= (g.direction === 'vertical' ? S.w : S.h));
  if (cmy) { window.PSINK = ink; if (o.bg && root[0]) ink.add(o.bg); } let u; try { u = X.writePsdUint8Array({ width: S.w, height: S.h, channels: cmy ? 4 : 3, bitsPerChannel: 8, colorMode: cmy ? 4 : 3, children: root, canvas: c, imageResources: { ...(cmy ? prof()?.bytes ? { iccProfile: prof().bytes } : {} : { iccProfile: psIcc() }), resolutionInfo: { horizontalResolution: S.dpi, horizontalResolutionUnit: 'PPI', widthUnit: 'Centimeters', verticalResolution: S.dpi, verticalResolutionUnit: 'PPI', heightUnit: 'Centimeters' }, ...(gd.length ? { gridAndGuidesInformation: { grid: { horizontal: 576, vertical: 576 }, guides: gd } } : {}) } }, { generateThumbnail: true, trimImageData: true, noBackground: !o.bg }); } finally { delete window.PSINK; }
  let n = 0; (function f(L) { for (const l of L) { n++; if (l.children) f(l.children); } })(root);
  return { blob: new Blob([u], { type: 'image/vnd.adobe.photoshop' }), fonts: [...fonts], info: flat1 ? `${S.w} × ${S.h} px` : `${cmy ? 'CMYK · ' : ''}${n} Ebenen · ${S.w} × ${S.h} px`, warn: [note.merged && 'Die Zeichnung ist sehr groß, darum sind Objekte zusammengefasst.', note.inked && 'Durchsichtiges, Mischmodi und Korrekturen sind fest eingerechnet.', note.baked && 'Lupen und einige Korrekturen sind fest eingerechnet.'].filter(Boolean).join(' ') };
}
/* Alles auf einer Ebene in CMYK, mit Farbprofil. Farben genau wie beim CMYK-TIFF */
async function psCmyk(A, o) {
  const { w, h, dpi } = rasterSize(A, o.dpi || 150), px = platesCmyk(await plates(A, dpi, artHtml(A, { text: false, only: o.only }), { kop: o.kop, px: [w, h] })), icc = prof()?.bytes, te = s => Uint8Array.from(s, c => c.charCodeAt(0)), be = (n, k) => { const u = new Uint8Array(k); for (let i = k - 1; i >= 0; i--) { u[i] = n & 255; n = Math.floor(n / 256); } return u; };
  const res = (id, d) => [te('8BIM'), be(id, 2), be(0, 2), be(d.length, 4), d, new Uint8Array(d.length % 2)], fix = be(Math.round(dpi * 65536), 4), ri = new Uint8Array(16); ri.set(fix); ri.set([0, 1, 0, 2], 4); ri.set(fix, 8); ri.set([0, 1, 0, 2], 12); const R = [...res(1005, ri), ...(icc ? res(1039, icc instanceof Uint8Array ? icc : new Uint8Array(icc)) : [])];
  /* PackBits, zeilenweise, 255 = keine Farbe */
  const lens = new Uint8Array(4 * h * 2), rows = [], row = new Uint8Array(w), tmp = new Uint8Array(w + Math.ceil(w / 128) + 2);
  for (let c = 0; c < 4; c++) for (let y = 0; y < h; y++) {
    for (let x = 0, p = y * w * 4 + c; x < w; x++, p += 4) row[x] = 255 - px[p]; let n = 0, x = 0;
    while (x < w) { let r = 1; while (r < 128 && x + r < w && row[x + r] === row[x]) r++; if (r > 2) { tmp[n++] = 257 - r; tmp[n++] = row[x]; x += r; continue; } let e = x + 1; while (e < w && e - x < 128 && !(e + 2 < w && row[e] === row[e + 1] && row[e] === row[e + 2])) e++; tmp[n++] = e - x - 1; tmp.set(row.subarray(x, e), n); n += e - x; x = e; }
    lens.set(be(n, 2), (c * h + y) * 2); rows.push(tmp.slice(0, n));
  }
  return { blob: new Blob([te('8BPS'), be(1, 2), new Uint8Array(6), be(4, 2), be(h, 4), be(w, 4), be(8, 2), be(4, 2), be(0, 4), be(R.reduce((n, q) => n + q.length, 0), 4), ...R, be(0, 4), be(1, 2), lens, ...rows], { type: 'image/vnd.adobe.photoshop' }), info: `CMYK · ${w} × ${h} px`, warn: '', fonts: [] };
}
/* Schriften, die Photoshop zum Bearbeiten des Texts braucht: Name wie in Photoshop, eigene Schriften ohne Datei zum Mitgeben */
const psFontName = e => { for (const f in FONTS) for (const s in FONTS[f]) if (FONTS[f][s] === e) return s === 'Regular' ? f : f + ' ' + s; return ''; };
const psFontInfo = L => { const N = L.map(psFontName).filter(Boolean).sort(), own = L.filter(e => !e.url).length; return N.length ? `<p>Damit der Text in Photoshop bearbeitbar bleibt, müssen dort diese Schriften installiert sein: ${esc(N.join(', '))}</p>${own < L.length ? '<button type="button" id="exfb">Schriften speichern (ZIP)</button>' : ''}${own ? '<p>Eigene, selbst geladene Schriften sind nicht im ZIP.</p>' : ''}` : ''; };
async function psFontZip(L) {
  const F = await Promise.all(L.filter(e => e.url).map(async e => { const u = window.FONTDATA?.[e.url]; return { name: e.url.split('/').pop(), data: u ? Uint8Array.from(atob(u), c => c.charCodeAt(0)) : new Uint8Array(await (await fetch(e.url)).arrayBuffer()) }; }));
  const t = await ueLiz(), a = t.indexOf('Schriften: SIL Open Font License'), z = a < 0 ? -1 : t.indexOf('\n=====', t.indexOf('PREAMBLE', a)); if (z < 0) throw new Error('Die Lizenztexte konnten nicht geladen werden.');
  return zip([...F, { name: 'LIZENZ.txt', data: new TextEncoder().encode(t.slice(a, z).trim() + '\n') }]);
}
