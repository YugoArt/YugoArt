'use strict';
/* Grundlagen: Matrizen, Pfadgeometrie, Dokumentmodell, Text-Layout.
   Alle Koordinaten sind Punkt (1/72 Zoll). Ein Pfad ist eine Liste von Teilpfaden
   {closed, pts:[{x,y, ix,iy (Griff ein, relativ), ox,oy (Griff aus, relativ), s (glatt)}]} */
const uid = () => Math.random().toString(36).slice(2, 9);
const clone = o => JSON.parse(JSON.stringify(o));
const clamp = (v, a, b) => Math.max(a, Math.min(b, v));
const lerp = (a, b, t) => a + (b - a) * t;
const D2R = Math.PI / 180;
const esc = s => String(s).replace(/[&<>"']/g, c => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[c]));
const n3 = v => { const r = Math.round(v * 1000) / 1000; return Object.is(r, -0) ? 0 : r; };
const rng = seed => () => { seed |= 0; seed = seed + 0x6D2B79F5 | 0; let t = Math.imul(seed ^ seed >>> 15, 1 | seed); t = t + Math.imul(t ^ t >>> 7, 61 | t) ^ t; return ((t ^ t >>> 14) >>> 0) / 4294967296; };

/* ---------- Matrizen ---------- */
const mul = (m, n) => [m[0] * n[0] + m[2] * n[1], m[1] * n[0] + m[3] * n[1], m[0] * n[2] + m[2] * n[3], m[1] * n[2] + m[3] * n[3], m[0] * n[4] + m[2] * n[5] + m[4], m[1] * n[4] + m[3] * n[5] + m[5]];
const ap = (m, x, y) => ({ x: m[0] * x + m[2] * y + m[4], y: m[1] * x + m[3] * y + m[5] });
const inv = m => { const d = m[0] * m[3] - m[1] * m[2] || 1e-9; return [m[3] / d, -m[1] / d, -m[2] / d, m[0] / d, (m[2] * m[5] - m[3] * m[4]) / d, (m[1] * m[4] - m[0] * m[5]) / d]; };
const mT = (x, y) => [1, 0, 0, 1, x, y];
const about = (m, cx, cy) => mul(mT(cx, cy), mul(m, mT(-cx, -cy)));
const mS = (sx, sy, cx = 0, cy = 0) => about([sx, 0, 0, sy, 0, 0], cx, cy);
const mR = (deg, cx = 0, cy = 0) => { const c = Math.cos(deg * D2R), s = Math.sin(deg * D2R); return about([c, s, -s, c, 0, 0], cx, cy); };
const mK = (ax, ay, cx = 0, cy = 0) => about([1, Math.tan(ay * D2R), Math.tan(ax * D2R), 1, 0, 0], cx, cy);
const mF = (deg, cx = 0, cy = 0) => { const c = Math.cos(2 * deg * D2R), s = Math.sin(2 * deg * D2R); return about([c, s, s, -c, 0, 0], cx, cy); };
const mScale = m => Math.sqrt(Math.abs(m[0] * m[3] - m[1] * m[2]));

/* ---------- Pfade ---------- */
const P = (x, y, ix = 0, iy = 0, ox = 0, oy = 0, s = 0) => ({ x, y, ix, iy, ox, oy, s });
const tfSubs = (m, subs) => subs.map(s => ({ closed: s.closed, pts: s.pts.map(p => { const q = ap(m, p.x, p.y); return P(q.x, q.y, m[0] * p.ix + m[2] * p.iy, m[1] * p.ix + m[3] * p.iy, m[0] * p.ox + m[2] * p.oy, m[1] * p.ox + m[3] * p.oy, p.s); }) }));
const segs = s => { const r = [], n = s.pts.length; for (let i = 0; i < (s.closed ? n : n - 1); i++) r.push([s.pts[i], s.pts[(i + 1) % n], i]); return r; };
const isLine = (a, b) => !a.ox && !a.oy && !b.ix && !b.iy;
const bez = (a, b, t) => { const u = 1 - t, x1 = a.x + a.ox, y1 = a.y + a.oy, x2 = b.x + b.ix, y2 = b.y + b.iy; return { x: u * u * u * a.x + 3 * u * u * t * x1 + 3 * u * t * t * x2 + t * t * t * b.x, y: u * u * u * a.y + 3 * u * u * t * y1 + 3 * u * t * t * y2 + t * t * t * b.y }; };
const toD = subs => subs.map(s => {
  if (!s.pts.length) return '';
  let d = `M${n3(s.pts[0].x)} ${n3(s.pts[0].y)}`;
  for (const [a, b] of segs(s)) d += isLine(a, b) ? `L${n3(b.x)} ${n3(b.y)}` : `C${n3(a.x + a.ox)} ${n3(a.y + a.oy)} ${n3(b.x + b.ix)} ${n3(b.y + b.iy)} ${n3(b.x)} ${n3(b.y)}`;
  return d + (s.closed ? 'Z' : '');
}).join('');
const segN = (a, b) => isLine(a, b) ? 1 : clamp(Math.ceil((Math.hypot(a.ox, a.oy) + Math.hypot(b.ix, b.iy) + Math.hypot(b.x - a.x, b.y - a.y)) / 4), 6, 40);
const flat = subs => subs.map(s => {
  const out = s.pts.length ? [{ x: s.pts[0].x, y: s.pts[0].y }] : [];
  for (const [a, b] of segs(s)) { const n = segN(a, b); for (let i = 1; i <= n; i++) out.push(n === 1 ? { x: b.x, y: b.y } : bez(a, b, i / n)); }
  if (s.closed && out.length > 1) out.pop();
  out.closed = s.closed; return out;
});
const polySub = (pts, closed = true) => ({ closed, pts: pts.map(p => P(p.x, p.y)) });
function subsBounds(subs) {
  let x0 = 1e12, y0 = 1e12, x1 = -1e12, y1 = -1e12;
  const add = (x, y) => { if (x < x0) x0 = x; if (x > x1) x1 = x; if (y < y0) y0 = y; if (y > y1) y1 = y; };
  const roots = (a, b, c, d) => { const A = -a + 3 * b - 3 * c + d, B = 2 * (a - 2 * b + c), C = b - a; if (Math.abs(A) < 1e-9) return Math.abs(B) < 1e-9 ? [] : [-C / B]; const q = B * B - 4 * A * C; return q < 0 ? [] : [(-B + Math.sqrt(q)) / (2 * A), (-B - Math.sqrt(q)) / (2 * A)]; };
  for (const s of subs) {
    for (const p of s.pts) add(p.x, p.y);
    for (const [a, b] of segs(s)) if (!isLine(a, b))
      for (const t of [...roots(a.x, a.x + a.ox, b.x + b.ix, b.x), ...roots(a.y, a.y + a.oy, b.y + b.iy, b.y)]) if (t > 0 && t < 1) { const q = bez(a, b, t); add(q.x, q.y); }
  }
  return x1 < x0 ? null : { x: x0, y: y0, w: x1 - x0, h: y1 - y0 };
}
const uni = (a, b) => !a ? b : !b ? a : { x: Math.min(a.x, b.x), y: Math.min(a.y, b.y), w: Math.max(a.x + a.w, b.x + b.w) - Math.min(a.x, b.x), h: Math.max(a.y + a.h, b.y + b.h) - Math.min(a.y, b.y) };
const grow = (b, d) => ({ x: b.x - d, y: b.y - d, w: b.w + 2 * d, h: b.h + 2 * d });
const hits = (a, b) => a && b && a.x < b.x + b.w && a.x + a.w > b.x && a.y < b.y + b.h && a.y + a.h > b.y;
const inside = (b, p) => p.x >= b.x && p.x <= b.x + b.w && p.y >= b.y && p.y <= b.y + b.h;
/* Punkt in ein Segment einfügen (de Casteljau) */
function splitSeg(s, i, t) {
  const a = s.pts[i], b = s.pts[(i + 1) % s.pts.length];
  if (isLine(a, b)) { s.pts.splice(i + 1, 0, P(lerp(a.x, b.x, t), lerp(a.y, b.y, t))); return i + 1; }
  const L = (p, q) => ({ x: lerp(p.x, q.x, t), y: lerp(p.y, q.y, t) });
  const p1 = { x: a.x + a.ox, y: a.y + a.oy }, p2 = { x: b.x + b.ix, y: b.y + b.iy }, q0 = L(a, p1), q1 = L(p1, p2), q2 = L(p2, b), r0 = L(q0, q1), r1 = L(q1, q2), m = L(r0, r1);
  a.ox = q0.x - a.x; a.oy = q0.y - a.y; b.ix = q2.x - b.x; b.iy = q2.y - b.y;
  s.pts.splice(i + 1, 0, P(m.x, m.y, r0.x - m.x, r0.y - m.y, r1.x - m.x, r1.y - m.y, 1)); return i + 1;
}
const subdiv = (subs, k) => subs.map(s => { const o = { closed: s.closed, pts: s.pts.map(p => ({ ...p })) }; const n = segs(s).length; for (let i = n - 1; i >= 0; i--) for (let j = k; j > 1; j--) splitSeg(o, i, (j - 1) / j); return o; });
const subdivLen = (subs, len) => subs.map(s => { const o = { closed: s.closed, pts: s.pts.map(p => ({ ...p })) }, g = segs(s); for (let i = g.length - 1; i >= 0; i--) { const [a, b] = g[i], k = clamp(Math.ceil(Math.hypot(b.x - a.x, b.y - a.y) / len), 1, 40); for (let j = k; j > 1; j--) splitSeg(o, i, (j - 1) / j); } return o; });
/* Beliebige Verzerrung: Punkte abbilden, Griffe über die Ableitung */
const warpSubs = (subs, f, k = 4) => subdiv(subs, k).map(s => {
  const n = s.pts.length;
  return { closed: s.closed, pts: s.pts.map((p, i) => {
    const q = f(p.x, p.y), e = .02;
    const h = (hx, hy, o) => { if (!hx && !hy) { if (!o) return [0, 0]; hx = (o.x - p.x) / 3; hy = (o.y - p.y) / 3; } const r = f(p.x + hx * e, p.y + hy * e); return [(r.x - q.x) / e, (r.y - q.y) / e]; };
    const pr = i ? s.pts[i - 1] : s.closed ? s.pts[n - 1] : null, nx = i < n - 1 ? s.pts[i + 1] : s.closed ? s.pts[0] : null;
    const a = h(p.ix, p.iy, pr), b = h(p.ox, p.oy, nx); return P(q.x, q.y, a[0], a[1], b[0], b[1], p.s);
  }) };
});
/* Bogenlängen-Tabelle */
function lut(sub) { const f = flat([sub])[0]; if (sub.closed && f.length) f.push(f[0]); const L = [0]; for (let i = 1; i < f.length; i++) L.push(L[i - 1] + Math.hypot(f[i].x - f[i - 1].x, f[i].y - f[i - 1].y)); return { f, L, len: L[L.length - 1] || 0 }; }
function atLen(T, d) {
  const { f, L } = T; if (f.length < 2) return { x: f[0]?.x || 0, y: f[0]?.y || 0, a: 0 };
  let i = 1; if (d >= T.len) i = f.length - 1; else if (d > 0) { let lo = 1, hi = f.length - 1; while (lo < hi) { const m = lo + hi >> 1; L[m] < d ? lo = m + 1 : hi = m; } i = lo; }
  const a = f[i - 1], b = f[i], l = L[i] - L[i - 1] || 1e-9, t = (d - L[i - 1]) / l; return { x: a.x + (b.x - a.x) * t, y: a.y + (b.y - a.y) * t, a: Math.atan2(b.y - a.y, b.x - a.x) };
}
function nearest(subs, p) {
  let best = { d: 1e12 };
  subs.forEach((s, si) => { for (const [a, b, i] of segs(s)) { const N = isLine(a, b) ? 50 : 40; for (let k = 0; k <= N; k++) { const q = bez(a, b, k / N), d = Math.hypot(q.x - p.x, q.y - p.y); if (d < best.d) best = { d, si, i, t: k / N, x: q.x, y: q.y }; } } });
  return best;
}
const revSub = s => ({ closed: s.closed, pts: s.pts.slice().reverse().map(p => P(p.x, p.y, p.ox, p.oy, p.ix, p.iy, p.s)) });

/* ---------- Grundformen ---------- */
const K = .5522847498;
function rectSubs(w, h, r) {
  r = r.map(v => clamp(v || 0, 0, Math.min(w, h) / 2)); const [a, b, c, d] = r, p = [], k = 1 - K; void k;
  const cor = (x, y, rad, dx1, dy1, dx2, dy2) => { if (!rad) return p.push(P(x, y)); p.push(P(x + dx1 * rad, y + dy1 * rad, 0, 0, -dx1 * rad * K, -dy1 * rad * K), P(x + dx2 * rad, y + dy2 * rad, -dx2 * rad * K, -dy2 * rad * K, 0, 0)); };
  cor(0, 0, a, 0, 1, 1, 0); cor(w, 0, b, -1, 0, 0, 1); cor(w, h, c, 0, -1, -1, 0); cor(0, h, d, 1, 0, 0, -1);
  return [{ closed: true, pts: p }];
}
function arcPts(cx, cy, rx, ry, a0, a1) {
  const n = Math.max(1, Math.ceil(Math.abs(a1 - a0) / 90 - 1e-6)), st = (a1 - a0) / n * D2R, k = 4 / 3 * Math.tan(st / 4), r = [];
  for (let i = 0; i <= n; i++) { const a = a0 * D2R + st * i, c = Math.cos(a), s = Math.sin(a); r.push(P(cx + rx * c, cy + ry * s, i ? k * rx * s : 0, i ? -k * ry * c : 0, i < n ? -k * rx * s : 0, i < n ? k * ry * c : 0, 1)); }
  return r;
}
function ellSubs(w, h, a0 = 0, a1 = 360, mode = 'pie') {
  const rx = w / 2, ry = h / 2;
  if (a1 - a0 >= 360 || a1 === a0) { const p = arcPts(rx, ry, rx, ry, 0, 360), l = p.pop(); p[0].ix = l.ix; p[0].iy = l.iy; return [{ closed: true, pts: p }]; }
  if (a1 < a0) a1 += 360; const p = arcPts(rx, ry, rx, ry, a0, a1); if (mode === 'pie') p.push(P(rx, ry)); return [{ closed: mode !== 'open', pts: p }];
}
function polyShape(it) {
  const { n, r, ratio, star, round } = it, c = star ? n * 2 : n, v = [];
  for (let i = 0; i < c; i++) { const a = -Math.PI / 2 + i * 2 * Math.PI / c, q = star && i % 2 ? r * ratio : r; v.push({ x: q * Math.cos(a), y: q * Math.sin(a) }); }
  if (!round) return [polySub(v)];
  const p = []; v.forEach((b, i) => { const a = v[(i + c - 1) % c], d = v[(i + 1) % c], A = Math.hypot(a.x - b.x, a.y - b.y), B = Math.hypot(d.x - b.x, d.y - b.y), t = Math.min(A, B) / 2 * clamp(round, 0, 1), u = [(a.x - b.x) / A * t, (a.y - b.y) / A * t], w = [(d.x - b.x) / B * t, (d.y - b.y) / B * t]; p.push(P(b.x + u[0], b.y + u[1], 0, 0, -u[0] * .6, -u[1] * .6), P(b.x + w[0], b.y + w[1], -w[0] * .6, -w[1] * .6, 0, 0)); });
  return [{ closed: true, pts: p }];
}
/* Catmull-Rom durch Punkte */
function smoothThrough(pts, closed) {
  const n = pts.length; return { closed, pts: pts.map((p, i) => { const a = pts[i - 1] || (closed ? pts[n - 1] : p), b = pts[i + 1] || (closed ? pts[0] : p), x = (b.x - a.x) / 6, y = (b.y - a.y) / 6; return P(p.x, p.y, i || closed ? -x : 0, i || closed ? -y : 0, i < n - 1 || closed ? x : 0, i < n - 1 || closed ? y : 0, 1); }) };
}

/* ---------- paper.js / Clipper ---------- */
const toPaper = (subs, rule = 'evenodd') => { const c = new paper.CompoundPath({ insert: false }); c.fillRule = rule; for (const s of subs) c.addChild(new paper.Path({ insert: false, closed: s.closed, segments: s.pts.map(p => [[p.x, p.y], [p.ix, p.iy], [p.ox, p.oy]]) })); return c; };
const fromPaper = it => { const ps = it instanceof paper.Path ? [it] : it.children ? it.children.flatMap(c => c.children ? c.children : [c]) : []; return ps.filter(p => p.segments && p.segments.length > 1).map(p => ({ closed: p.closed, pts: p.segments.map(s => P(s.point.x, s.point.y, s.handleIn.x, s.handleIn.y, s.handleOut.x, s.handleOut.y, s.isSmooth() ? 1 : 0)) })); };
const SC = 1000;
const toClip = polys => polys.map(p => p.map(q => ({ X: Math.round(q.x * SC), Y: Math.round(q.y * SC) })));
const fromClip = c => c.map(p => p.map(q => ({ x: q.X / SC, y: q.Y / SC })));
const clipUnion = polys => { const c = new ClipperLib.Clipper(), r = new ClipperLib.Paths(), N = ClipperLib.PolyFillType.pftNonZero; c.AddPaths(polys, ClipperLib.PolyType.ptSubject, true); c.Execute(ClipperLib.ClipType.ctUnion, r, N, N); return r; };
/* Vieleck in saubere Kurven zurückführen, Ecken bleiben Ecken */
function refit(poly, tol = .15, closed = true) {
  const n = poly.length; if (n < 3) return polySub(poly, closed);
  const cor = []; for (let i = 0; i < n; i++) { if (!closed && (!i || i === n - 1)) { cor.push(i); continue; } const a = poly[(i + n - 1) % n], b = poly[i], c = poly[(i + 1) % n]; let d = Math.abs(Math.atan2(c.y - b.y, c.x - b.x) - Math.atan2(b.y - a.y, b.x - a.x)); if (d > Math.PI) d = 2 * Math.PI - d; if (d > .45) cor.push(i); }
  const fit = (pts, cl) => { const p = new paper.Path({ insert: false, segments: pts.map(q => [q.x, q.y]), closed: cl }); if (pts.length > 2) p.simplify(tol); return fromPaper(p)[0]?.pts || pts.map(q => P(q.x, q.y)); };
  if (!cor.length) return { closed: true, pts: fit(poly, true) };
  const out = [], m = cor.length;
  for (let k = 0; k < (closed ? m : m - 1); k++) {
    const a = cor[k], b = cor[(k + 1) % m], run = [poly[a]]; let i = a; do { i = (i + 1) % n; run.push(poly[i]); } while (i !== b);
    const f = fit(run, false); if (out.length) { const l = out[out.length - 1]; l.ox = f[0].ox; l.oy = f[0].oy; l.s = 0; f.shift(); } out.push(...f);
  }
  if (closed && out.length > 1) { const l = out.pop(); out[0].ix = l.ix; out[0].iy = l.iy; out[0].s = 0; }
  return { closed, pts: out };
}
const JT = { miter: 'jtMiter', round: 'jtRound', bevel: 'jtSquare' };
function offsetSubs(subs, d, join = 'miter', rule) {
  const o = new ClipperLib.ClipperOffset(4, .02 * SC), r = new ClipperLib.Paths();
  let ps = toClip(flat(subs)); ps = ClipperLib.Clipper.SimplifyPolygons(ps, rule === 'nonzero' ? ClipperLib.PolyFillType.pftNonZero : ClipperLib.PolyFillType.pftEvenOdd);
  o.AddPaths(ps, ClipperLib.JoinType[JT[join]], ClipperLib.EndType.etClosedPolygon); o.Execute(r, d * SC); return fromClip(r).map(p => refit(p));
}
function strokeOutline(subs, a) {
  if (a.wp) return wideOutline(subs, a); if (a.lg && a.t === 'basic') return lgOutline(subs, a);
  const o = new ClipperLib.ClipperOffset(a.miter || 4, .02 * SC), r = new ClipperLib.Paths(), E = ClipperLib.EndType;
  for (const f of flat(subs)) o.AddPath(toClip([f])[0], ClipperLib.JoinType[JT[a.join || 'miter']], f.closed ? E.etClosedLine : a.cap === 'round' ? E.etOpenRound : a.cap === 'square' ? E.etOpenSquare : E.etOpenButt);
  o.Execute(r, a.width / 2 * SC); return fromClip(r).map(p => refit(p));
}
const nib = (w, ratio, ang, n = 16) => Array.from({ length: n }, (_, i) => { const t = i / n * 2 * Math.PI, x = w / 2 * Math.cos(t), y = w / 2 * ratio * Math.sin(t), c = Math.cos(ang * D2R), s = Math.sin(ang * D2R); return { x: x * c - y * s, y: x * s + y * c }; });
function hull(p) { p = p.slice().sort((a, b) => a.x - b.x || a.y - b.y); const cr = (o, a, b) => (a.x - o.x) * (b.y - o.y) - (a.y - o.y) * (b.x - o.x), h = q => { const r = []; for (const v of q) { while (r.length > 1 && cr(r[r.length - 2], r[r.length - 1], v) <= 0) r.pop(); r.push(v); } r.pop(); return r; }; return [...h(p), ...h(p.reverse())]; }
/* Spur einer Feder entlang eines Pfades; w kann je Punkt verschieden sein */
function sweep(f, w, ratio, ang, closed) {
  const at = i => { const b = nib(Array.isArray(w) ? w[i] : w, ratio, ang); return b.map(q => ({ x: q.x + f[i].x, y: q.y + f[i].y })); };
  if (f.length === 1) return [at(0)]; const hs = []; for (let i = 0; i < f.length - (closed ? 0 : 1); i++) hs.push(hull([...at(i), ...at((i + 1) % f.length)]));
  return fromClip(clipUnion(toClip(hs)));
}

/* ---------- Farben ---------- */
const hex2rgb = h => { h = h.replace('#', ''); if (h.length === 3) h = [...h].map(c => c + c).join(''); return [0, 2, 4].map(i => parseInt(h.slice(i, i + 2), 16) || 0); };
const rgb2hex = c => '#' + c.map(v => clamp(Math.round(v), 0, 255).toString(16).padStart(2, '0')).join('');
const mix = (a, b, t) => { if (doc?.inks?.length && (spotOf(a) || spotOf(b))) return mixInk(a, b, t); const p = hex2rgb(a), q = hex2rgb(b), h = rgb2hex(p.map((v, i) => lerp(v, q[i], t))), R = doc?.cmyk; if (R && (R[a] || R[b]) && !R[h]) { const x = cmykOf(a), y = cmykOf(b); if (MIXC.size > 5000) MIXC.clear(); MIXC.set(h, x.map((v, i) => lerp(v, y[i], t))); } return h; };
const rgb2hsb = ([r, g, b]) => { const M = Math.max(r, g, b), m = Math.min(r, g, b), d = M - m; let h = !d ? 0 : M === r ? ((g - b) / d + 6) % 6 : M === g ? (b - r) / d + 2 : (r - g) / d + 4; return [h * 60, M ? d / M * 100 : 0, M / 2.55]; };
const hsb2rgb = ([h, s, b]) => { s /= 100; b *= 2.55; const f = n => { const k = (n + h / 60) % 6; return b - b * s * Math.max(0, Math.min(k, 4 - k, 1)); }; return [f(5), f(3), f(1)]; };
const rgb2cmyk = ([r, g, b]) => { const Q = prof(); if (Q) return Math.max(r, g, b) - Math.min(r, g, b) < 4 ? [0, 0, 0, greyK(Q, g)] : Q.toCmyk([r, g, b]); const k = 1 - Math.max(r, g, b) / 255; return k >= 1 ? [0, 0, 0, 100] : [r, g, b].map(v => (1 - v / 255 - k) / (1 - k) * 100).concat(k * 100); };
const cmyk2rgb = ([c, m, y, k]) => prof() ? prof().toRgb([c, m, y, k]).map(v => clamp(v, 0, 255)) : [c, m, y].map(v => 255 * (1 - v / 100) * (1 - k / 100));
/* Feste CMYK-Werte: Farben bleiben im Dokument Hexwerte, doc.cmyk merkt sich dazu die Druckwerte in Prozent.
   Haben zwei verschiedene CMYK-Farben denselben Bildschirmwert, wird einer unsichtbar um eine Stufe verschoben. */
/* CMEM: zuletzt eingegebene Druckwerte, damit sie nach „Rückgängig“ nicht verloren gehen, solange die Farbe noch gewählt ist */
const MIXC = new Map(), CMEM = new Map(), REGCOL = '#010203';
const cmykOf = h => { h = h.toLowerCase(); const q = spotOf(h); if (q) return addSpots(q.c || [0, 0, 0, 0], q.s); return doc?.cmyk?.[h] || CMEM.get(h) || MIXC.get(h) || (h === REGCOL ? [100, 100, 100, 100] : rgb2cmyk(hex2rgb(h))); };
function regCmyk(c, hex, R) {
  const own = !R; R ||= doc.cmyk ||= {}; c = c.map(v => Math.round(clamp(+v || 0, 0, 100) * 10) / 10); const b = hex2rgb(hex || rgb2hex(cmyk2rgb(c)));
  for (let i = 0; i < 343; i++) { const o = [Math.floor(i / 7) % 7, Math.floor(i / 49), i % 7], h = rgb2hex(b.map((v, k) => v > 127 ? v - o[k] : v + o[k])); if (h === REGCOL || own && doc.spots?.[h]) continue; /* ein Hexwert ohne Eintrag kann schon in der Zeichnung stehen und darf seine Druckwerte nicht ändern */ if (R[h] ? R[h].every((v, k) => v === c[k]) : !own || rgb2cmyk(hex2rgb(h)).every((v, k) => Math.abs(v - c[k]) <= 1) || !last?.includes(h)) { R[h] = c; if (own) { CMEM.delete(h); CMEM.set(h, c); if (CMEM.size > 60) CMEM.delete(CMEM.keys().next().value); } return h; } } return rgb2hex(b);
}
const cmykText = h => cmykOf(h).map((v, i) => 'CMYK'[i] + Math.round(v)).join(' ');
/* nicht mehr benutzte Einträge entfernen */
function pruneCmyk() { if (CMEM.size || SPX.size) { const s = JSON.stringify([doc.layers, doc.symbols, doc.styles, doc.swatches, doc.tstyles]); for (const [h, r] of SPX) if (!doc.spots?.[h] && s.includes(h)) (doc.spots ||= {})[h] = r; if (doc.spots && Object.keys(doc.spots).length > 40) for (const h in doc.spots) if (!s.includes(h)) { SPX.set(h, doc.spots[h]); delete doc.spots[h]; } for (const [h, c] of CMEM) if (!doc.cmyk?.[h] && s.includes(h)) (doc.cmyk ||= {})[h] = c; } if (!doc.cmyk || Object.keys(doc.cmyk).length < 40) return; const { cmyk, ...rest } = doc, s = JSON.stringify(rest); for (const h in cmyk) if (!s.includes(h)) delete cmyk[h]; }

/* ---------- Schriften und Text ---------- */
const FONTS = {};
const FONTFILES = { 'Inter': 'RBI', 'Montserrat': 'RBI', 'Oswald': 'RB', 'Bebas Neue': 'R', 'Playfair Display': 'RBI', 'Lora': 'RBI', 'Bitter': 'RB', 'Abril Fatface': 'R', 'Courier Prime': 'RBI', 'Caveat': 'RB', 'Pacifico': 'R', 'Lobster': 'R', 'IBM Plex Sans Var': 'RI', 'Noto Sans Arabic': 'RB', 'Noto Sans Hebrew': 'RB' };
const FNAME = { R: 'Regular', B: 'Bold', I: 'Italic' };
let fontEpoch = 0, onFont = () => { };
for (const f in FONTFILES) { FONTS[f] = {}; for (const s of FONTFILES[f]) FONTS[f][FNAME[s]] = { url: `fonts/${f.replace(/ /g, '')}-${FNAME[s]}.ttf` }; }
const pick = (fam, st) => { const F = FONTS[fam] || FONTS.Inter; return F[st] || F.Regular || Object.values(F)[0]; };
function loadFont(fam, st) {
  const e = pick(fam, st); if (e.font) return Promise.resolve(e.font);
  return e.p ||= (async () => { const u = window.FONTDATA?.[e.url], buf = u ? Uint8Array.from(atob(u), c => c.charCodeAt(0)).buffer : await (await fetch(e.url)).arrayBuffer(); e.font = opentype.parse(buf); e.buf = buf; fontEpoch++; onFont(); return e.font; })().catch(err => { console.error('Schrift', fam, st, err); e.p = null; });
}
const kern = (f, a, b) => { try { return f.getKerningValue(a, b) || 0; } catch { return 0; } };
const gcache = new WeakMap();
function glyphSubs(font, g) {
  let c = gcache.get(font); if (!c) gcache.set(font, c = new Map()); if (c.has(g.index)) return c.get(g.index);
  const out = []; let s = null, cur;
  for (const k of g.getPath(0, 0, 1000).commands) {
    if (k.type === 'M') { s = { closed: true, pts: [cur = P(k.x, k.y)] }; out.push(s); }
    else if (k.type === 'L') s.pts.push(cur = P(k.x, k.y));
    else if (k.type === 'C') { cur.ox = k.x1 - cur.x; cur.oy = k.y1 - cur.y; s.pts.push(cur = P(k.x, k.y, k.x2 - k.x, k.y2 - k.y)); }
    else if (k.type === 'Q') { cur.ox = (k.x1 - cur.x) * 2 / 3; cur.oy = (k.y1 - cur.y) * 2 / 3; s.pts.push(cur = P(k.x, k.y, (k.x1 - k.x) * 2 / 3, (k.y1 - k.y) * 2 / 3)); }
    else if (k.type === 'Z' && s && s.pts.length > 1) { const a = s.pts[0], b = s.pts[s.pts.length - 1]; if (Math.hypot(a.x - b.x, a.y - b.y) < .01) { a.ix = b.ix; a.iy = b.iy; s.pts.pop(); } }
  }
  c.set(g.index, out); return out;
}
/* ---------- Dokument ---------- */
let doc, assets = {};
const UNITS = { mm: 72 / 25.4, cm: 720 / 25.4, pt: 1, px: .75, in: 72 };
const mkLayer = (name, color) => ({ id: uid(), name, color, vis: true, lock: false, print: true, items: [] });
const mkPage = (x, y, w, h, name) => ({ id: uid(), name, x, y, w, h });
const solid = (color, alpha = 1) => ({ k: 'fill', t: 'solid', on: true, color, alpha });
const stroke = (color, width = 1, more) => ({ k: 'stroke', t: 'basic', on: true, color, alpha: 1, width, cap: 'butt', join: 'miter', miter: 4, dash: '', as: '', ae: '', ...more });
const gradient = (t, stops, g = [0, .5, 1, .5]) => ({ k: 'fill', t, on: true, stops: stops.map(([o, c, a = 1]) => ({ o, c, a })), g, cyc: 1, refl: false });
const mk = (type, props, attrs, more) => ({ id: uid(), type, ...props, attrs: attrs || [], fx: [], op: 1, bm: 'normal', ...more });
const mkPath = (subs, attrs, more) => mk('path', { subs }, attrs, more);
function symbolsDefault() {
  const leaf = [{ closed: true, pts: [P(0, 0, 4, 6, 14, -14), P(40, 0, -14, -14, -14, 14)] }];
  const flower = Array.from({ length: 6 }, (_, i) => mkPath(tfSubs(mR(i * 60), [{ closed: true, pts: [P(0, 0, -9, -8, 9, -8), P(0, -20, 9, 0, -9, 0)].map((p, j) => j ? { ...p, ix: 11, iy: 1, ox: -11, oy: 1 } : { ...p, ix: -7, iy: -7, ox: 7, oy: -7 }) }]), [solid('#e8557f')]));
  flower.push(mk('ellipse', { w: 10, h: 10, a0: 0, a1: 360, mode: 'pie', m: mT(-5, -5) }, [solid('#ffc93c')]));
  return [
    { id: 'leaf', name: 'Blatt', items: [mkPath(leaf, [solid('#4f9d4a')]), mkPath([{ closed: false, pts: [P(0, 0), P(36, 0)] }], [stroke('#2d6b33', .8)])] },
    { id: 'flower', name: 'Blume', items: flower },
    { id: 'star', name: 'Stern', items: [mk('poly', { n: 5, r: 14, ratio: .45, star: true, round: 0, m: [1, 0, 0, 1, 0, 0] }, [solid('#f5b301')])] },
    { id: 'ink', name: 'Tusche', items: [mkPath([{ closed: true, pts: [P(0, 0, 0, 0, 30, -7), P(120, -4, -30, -3, 20, 2), P(160, 0, -12, -2, -12, 2), P(118, 5, 22, -1, -35, 2)] }], [solid('#1c1c1e')])] },
    { id: 'chalk', name: 'Trockener Pinsel', items: [[-5, 0, 150], [-2.6, 4, 162], [0, 0, 170], [2.4, 6, 158], [4.8, 2, 140]].map(([y, a, b]) => mkPath([{ closed: true, pts: [P(a, y, 0, 0, 30, -1.6), P(b, y, -40, -.4, -40, 1.8)] }], [solid('#3a3a40', .85)])) },
  ];
}
const newDoc = (w = 841.89, h = 595.28, n = 1, unit = 'mm', name = spT('Unbenannt')) => ({
  v: 1, name, unit, pages: Array.from({ length: n }, (_, i) => mkPage(i * (w + 40), 0, w, h, 'Seite ' + (i + 1))), masters: [],
  layers: [mkLayer(spT('Vordergrund'), '#2f7de1')], symbols: symbolsDefault(), styles: [], guides: [], grid: { size: 14.173, show: false }, persp: { show: false, n: 2, hy: .4, vl: -.2, vr: 1.2, vv: 3 },
  swatches: ['#ffffff', '#c8c8cc', '#7a7a80', '#1c1c1e', '#e23b2e', '#f28c1e', '#ffd23f', '#5aa84f', '#1c8c8a', '#2f7de1', '#28408f', '#7b4fb5', '#e8557f', '#8a5a34'].map(c => ({ name: c, c })), out: null
});

/* Alle Objekte ablaufen */
function* walk(items, parent = null) { for (const it of items) { yield { it, items, parent }; if (it.items) yield* walk(it.items, it); if (it.clip) yield* walk([it.clip], it); } }
/* Merkt sich, wo ein Objekt liegt, und prüft das vor jedem Gebrauch. Sonst dauert „Alles auswählen“ bei Tausenden Objekten sehr lange. */
const FINDM = new Map(); let findMiss = 0;
const findOk = e => { for (let q = e; ; q = q.up) { if (q.clip ? q.up.it.clip !== q.it : q.items[q.i] !== q.it || (q.up ? q.up.it.items : q.layer.items) !== q.items) return false; if (!q.up) return doc.layers.includes(q.layer); } };
function findAll(items, layer, up) { for (let i = 0; i < items.length; i++) { const it = items[i], e = { it, items, i, layer, up }; if (!FINDM.has(it.id)) FINDM.set(it.id, e); if (it.items) findAll(it.items, layer, e); if (it.clip) { const c = { it: it.clip, items: null, i: 0, layer, up: e, clip: true }; if (!FINDM.has(it.clip.id)) FINDM.set(it.clip.id, c); if (it.clip.items) findAll(it.clip.items, layer, c); } } }
function find(id) {
  const hit = () => { const e = FINDM.get(id); return e && e.it.id === id && findOk(e) ? { it: e.it, items: e.items || [e.it], parent: e.up?.it || null, layer: e.layer } : null; }, h = hit(); if (h) return h;
  if (++findMiss > 12) { findMiss = 0; FINDM.clear(); for (const l of doc.layers) findAll(l.items, l, null); return hit(); }
  for (const l of doc.layers) for (const r of walk(l.items)) if (r.it.id === id) return { ...r, layer: l }; return null;
}
const sym = id => doc.symbols.find(s => s.id === id) || BSYM.get(id);
const reid = it => { it.id = uid(); it.items?.forEach(reid); if (it.clip) reid(it.clip); return it; };
const dup = it => dupAll([it])[0];

/* Geometrie eines Objekts in Dokumentkoordinaten (ohne Effekte) */
function geo(it) {
  switch (it.type) {
    case 'path': return it.subs;
    case 'rect': return tfSubs(it.m, rectSubs(it.w, it.h, it.r));
    case 'ellipse': return tfSubs(it.m, ellSubs(it.w, it.h, it.a0, it.a1, it.mode));
    case 'poly': return tfSubs(it.m, polyShape(it));
    case 'shape': return tfSubs(it.m, shapeSubs(it));
    case 'text': return tfSubs(it.m, textLayout(it).subs);
    case 'image': return tfSubs(it.m, rectSubs(it.w, it.h, [0, 0, 0, 0]));
    case 'conn': return connGeo(it);
  } return [];
}
const isLeaf = it => !['group', 'blend', 'sym', 'live'].includes(it.type);
function connGeo(it) {
  const A = find(it.a), B = find(it.b); if (!A || !B) return []; const a = bounds(A.it), b = bounds(B.it); if (!a || !b) return [];
  const mids = r => [[r.x + r.w / 2, r.y, 0, -1], [r.x + r.w, r.y + r.h / 2, 1, 0], [r.x + r.w / 2, r.y + r.h, 0, 1], [r.x, r.y + r.h / 2, -1, 0]];
  let best = null; for (const p of mids(a)) for (const q of mids(b)) { const dx = q[0] - p[0], dy = q[1] - p[1], d = Math.hypot(dx, dy) - (dx * p[2] + dy * p[3] - dx * q[2] - dy * q[3]) * .25; if (!best || d < best.d) best = { d, p, q }; }
  const { p, q } = best;
  if (it.style === 'curve') { const l = Math.hypot(q[0] - p[0], q[1] - p[1]) * .45; return [{ closed: false, pts: [P(p[0], p[1], 0, 0, p[2] * l, p[3] * l), P(q[0], q[1], q[2] * l, q[3] * l)] }]; }
  if (it.style === 'elbow') { const v = [[p[0], p[1]]]; if (p[2] && q[2]) { const x = (p[0] + q[0]) / 2; v.push([x, p[1]], [x, q[1]]); } else if (p[3] && q[3]) { const y = (p[1] + q[1]) / 2; v.push([p[0], y], [q[0], y]); } else v.push(p[2] ? [q[0], p[1]] : [p[0], q[1]]); v.push([q[0], q[1]]); return [polySub(v.map(([x, y]) => ({ x, y })), false)]; }
  return [polySub([{ x: p[0], y: p[1] }, { x: q[0], y: q[1] }], false)];
}
function bounds(it) {
  if (!it) return null;
  if (it.type === 'group') return it.clip ? bounds(it.clip) : it.items.reduce((b, c) => uni(b, bounds(c)), null);
  if (it.type === 'blend') return expandBlend(it).reduce((b, c) => uni(b, bounds(c)), null);
  if (it.type === 'sym') return symItems(it).reduce((b, c) => uni(b, bounds(c)), null) || { x: it.m[4], y: it.m[5], w: 1, h: 1 };
  if (it.kind === 'trace') return trBox(it);
  if (it.type === 'live') return liveItems(it).reduce((b, c) => uni(b, bounds(c)), null);
  if (it.type === 'text') { const b = textLayout(it).box; return subsBounds(tfSubs(it.m, tfSubs(mT(b.x, b.y), rectSubs(b.w, b.h, [0, 0, 0, 0])))); }
  return subsBounds(geo(it));
}
const boundsAll = its => its.reduce((b, i) => uni(b, bounds(i)), null);
/* Transformation einrechnen */
function xf(it, m, sc) {
  if (it.ub) xf(it.ub.it, m, sc);
  if (it.plg) it.plg.src.forEach(c => xf(c, m, sc));
  if (it.mask && it.mask.lk !== false) { it.mask.m = mul(m, it.mask.m); if (it.mask.fth) it.mask.fth *= mScale(m); }
  for (const a of it.attrs || []) { if (a.t === 'mesh') xfMesh(a, m); else if (a.t === 'fluid') xfFlu(a, m); else if (a.t === 'gen') muXf(a, m, sc); if (a.wp && m[0] * m[3] < m[1] * m[2]) a.wp.forEach(w => [w.l, w.r] = [w.r, w.l]); }
  if (it.type === 'path') it.subs = tfSubs(m, it.subs);
  else if (it.type === 'live') { it.items?.forEach(c => xf(c, m, sc)); xfLive(it, m); }
  else if (it.items) { it.items.forEach(c => xf(c, m, sc)); if (it.clip) xf(it.clip, m, sc); if (it.path) it.path = tfSubs(m, [it.path])[0]; }
  else if (it.m) {
    it.m = mul(m, it.m);
    if (it.type === 'rect' || it.type === 'ellipse' || it.type === 'shape') { const [a, b, c, d] = it.m, sx = Math.hypot(a, b), sy = Math.hypot(c, d); if (sx > 1e-6 && sy > 1e-6 && Math.abs(a * c + b * d) < 1e-6 * sx * sy) { it.w *= sx; it.h *= sy; it.m = [a / sx, b / sx, c / sy, d / sy, it.m[4], it.m[5]]; } }
    if (it.type === 'text' && !it.path && !it.area) { const [a, b, c, d] = it.m, sx = Math.hypot(a, b), sy = Math.hypot(c, d); if (Math.abs(sx - sy) < 1e-6 * sx && sx > 1e-6) { if (Math.abs(sx - 1) > 1e-9) scaleText(it, sx); it.m = [a / sx, b / sx, c / sx, d / sx, it.m[4], it.m[5]]; } }
  }
  if (sc && sc !== 1) { for (const a of it.attrs || []) { if (a.width) a.width *= sc; if (a.sc) a.sc *= sc; } for (const f of it.fx || []) for (const k of ['dx', 'dy', 'blur', 'size']) if (f[k]) f[k] *= sc; }
  return it;
}
const symItems = it => { const s = sym(it.sym); return s ? s.items.filter(c => !c.hide).map(c => xf(clone(c), it.m, mScale(it.m))) : []; };
/* In freien Pfad umwandeln */
/* Deckkraft der Fläche und Mischen nach Helligkeit gehen beim Umbauen eines Objekts mit */
const EBK = ['fo', 'bs', 'bu'], mitEb = (n, it) => { for (const k of EBK) if (it[k] !== undefined) n[k] = clone(it[k]); return n; };
/* Gefüllte offene Pfade. Früher hieß das fo = 1, heute ist fo unter 1 die Deckkraft der Fläche */
const offenVoll = it => !!it.offen || it.fo === 1 || it.fo === true;
function bake(it) {
  if (it.type === 'path' || !isLeaf(it) || it.type === 'image') return it;
  const subs = clone(geo(it)), keep = { id: it.id, type: 'path', name: it.name, subs, attrs: it.attrs, fx: it.fx, op: it.op, bm: it.bm }; if (it.mask) keep.mask = it.mask; if (it.an) keep.an = it.an; if (it.type === 'text') keep.fr = 'nonzero'; if (it.wo !== undefined) keep.wo = it.wo; mitEb(keep, it);
  for (const k of Object.keys(it)) delete it[k]; return Object.assign(it, keep);
}
const leaves = it => it.type === 'group' ? [...(it.clip ? [it.clip] : []), ...it.items.flatMap(leaves)] : [it];
/* Gruppe/Symbol/Überblendung in einfache Objekte auflösen, damit Verzerrungen greifen */
function solidify(it) {
  if (it.type === 'sym' || it.type === 'blend' || it.type === 'live') { const items = it.type === 'sym' ? symItems(it) : it.type === 'live' ? liveItems(it) : expandBlend(it); const g = { id: it.id, type: 'group', items: dupAll(items), attrs: [], fx: it.fx || [], op: it.op, bm: it.bm }; if (it.mask) g.mask = it.mask; if (it.an) g.an = it.an; if (it.name) g.name = it.name; mitEb(g, it); for (const k of Object.keys(it)) delete it[k]; Object.assign(it, g); }
  if (it.type === 'group') { it.items.forEach(solidify); if (it.clip) solidify(it.clip); } else it.type === 'text' ? outline(it) : bake(it); return it;
}
function warpItem(it, f, k) { solidify(it); for (const l of leaves(it)) if (l.type === 'path') warpPath(l, f, k); return it; }
/* Pfad verbiegen, ein Verlaufsgitter in der Füllung geht mit */
function warpPath(l, f, k) { l.subs = warpSubs(l.subs, f, k); for (const a of l.attrs) if (a.t === 'mesh') a.n = a.n.map(p => { const q = f(p.x, p.y), h = v => { const e = f(p.x + v[0], p.y + v[1]); return [e.x - q.x, e.y - q.y]; }; return { ...p, x: q.x, y: q.y, l: h(p.l), r: h(p.r), t: h(p.t), b: h(p.b) }; }); }

/* ---------- Überblendung ---------- */
function evenPts(a, b) {
  a = clone(a); b = clone(b); while (a.length < b.length) { const c = subsBounds([b[a.length]]); a.push({ closed: true, pts: [P(c.x + c.w / 2, c.y + c.h / 2), P(c.x + c.w / 2, c.y + c.h / 2)] }); } while (b.length < a.length) { const c = subsBounds([a[b.length]]); b.push({ closed: true, pts: [P(c.x + c.w / 2, c.y + c.h / 2), P(c.x + c.w / 2, c.y + c.h / 2)] }); }
  a.forEach((s, i) => {
    let t = b[i]; const fill = (u, n) => { while (u.pts.length < n) { let bi = 0, bl = -1; for (const [p, q, j] of segs(u)) { const l = Math.hypot(q.x - p.x, q.y - p.y) + Math.hypot(p.ox, p.oy); if (l > bl) { bl = l; bi = j; } } if (bl < 0) { u.pts.push({ ...u.pts[0] }); continue; } splitSeg(u, bi, .5); } };
    fill(s, t.pts.length); fill(t, s.pts.length);
    if (s.closed && t.closed) { const n = s.pts.length, A = subsBounds([s]), B = subsBounds([t]), nm = (p, r) => [(p.x - r.x) / (r.w || 1), (p.y - r.y) / (r.h || 1)]; let bo = 0, bd = 1e12, br = false; for (const rv of [false, true]) { const u = rv ? revSub(t) : t; for (let o = 0; o < n; o++) { let d = 0; for (let j = 0; j < n; j++) { const p = nm(s.pts[j], A), q = nm(u.pts[(j + o) % n], B); d += (p[0] - q[0]) ** 2 + (p[1] - q[1]) ** 2; } if (d < bd - 1e-6) { bd = d; bo = o; br = rv; } } } if (br) b[i] = t = revSub(t); t.pts = t.pts.slice(bo).concat(t.pts.slice(0, bo)); }
  }); return [a, b];
}
function lerpAttr(a, b, t) {
  if (!a || !b || a.k !== b.k) return clone(t < .5 ? a || b : b || a); const r = clone(t < .5 ? a : b); if (a.color && b.color) r.color = mix(a.color, b.color, t); if (a.t === 'gen' && b.t === 'gen' && a.mu === b.mu) return { ...r, ...anRaw(a, b, t) };
  for (const k of ['alpha', 'width']) if (typeof a[k] === 'number' && typeof b[k] === 'number') r[k] = lerp(a[k], b[k], t);
  const st = (x, n) => x.stops || Array.from({ length: n }, (_, i) => ({ o: n > 1 ? i / (n - 1) : 0, c: x.color || '#000000', a: x.alpha ?? 1 }));
  if (a.stops || b.stops) { const n = (a.stops || b.stops).length, A = st(a, n), B = st(b, n); if (A.length === B.length) { Object.assign(r, clone(a.stops ? a : b)); r.stops = A.map((s, i) => ({ o: lerp(s.o, B[i].o, t), c: mix(s.c, B[i].c, t), a: lerp(s.a, B[i].a, t) })); if (a.g && b.g) r.g = a.g.map((v, i) => lerp(v, b.g[i], t)); } } return r;
}
function lerpItem(a, b, t, raw) {
  if (a.type === 'group' && b.type === 'group' && a.items.length === b.items.length) return { ...clone(a), id: uid(), op: lerp(a.op, b.op, t), items: a.items.map((c, i) => lerpItem(c, b.items[i], t)) };
  if (!isLeaf(a) || !isLeaf(b) || a.type === 'image' || b.type === 'image') { const A = bounds(a), B = bounds(b), c = dup(t < .5 ? a : b), C = t < .5 ? A : B, w = lerp(A.w, B.w, t), h = lerp(A.h, B.h, t); xf(c, mul(mT(lerp(A.x, B.x, t), lerp(A.y, B.y, t)), mul(mS(w / (C.w || 1), h / (C.h || 1)), mT(-C.x, -C.y)))); return c; }
  const A0 = geo(a), B0 = geo(b), [p, q] = raw && A0.length === B0.length && A0.every((s, i) => s.pts.length === B0[i].pts.length) ? [A0, B0] : evenPts(A0, B0);
  const subs = p.map((s, i) => ({ closed: s.closed && q[i].closed, pts: s.pts.map((u, j) => { const v = q[i].pts[j]; return P(lerp(u.x, v.x, t), lerp(u.y, v.y, t), lerp(u.ix, v.ix, t), lerp(u.iy, v.iy, t), lerp(u.ox, v.ox, t), lerp(u.oy, v.oy, t), u.s); }) }));
  const n = Math.max(a.attrs.length, b.attrs.length); return mkPath(subs, Array.from({ length: n }, (_, i) => lerpAttr(a.attrs[i], b.attrs[i], t)), { ...mitEb({}, t < .5 ? a : b), ...((a.fo ?? 1) < 1 || (b.fo ?? 1) < 1 ? { fo: lerp(+(a.fo ?? 1), +(b.fo ?? 1), t) } : {}), ...(offenVoll(a) && offenVoll(b) ? { offen: 1 } : {}), op: lerp(a.op, b.op, t), fx: clone(t < .5 ? a.fx : b.fx), fr: a.type === 'text' || b.type === 'text' ? 'nonzero' : undefined });
}
const bcache = new Map();
function expandBlend(it) {
  const key = JSON.stringify([it.items, it.steps, it.path, it.orient, it.raw, fontEpoch]); let r = bcache.get(key); if (r) return r; r = [];
  it.items.forEach((a, i) => { r.push(a); const b = it.items[i + 1]; if (b) for (let k = 1; k <= it.steps; k++) r.push(lerpItem(a, b, k / (it.steps + 1), it.raw)); });
  if (it.path) { const T = lut(it.path), n = r.length - (it.path.closed ? 0 : 1); r = r.map((c, i) => { c = clone(c); const b = bounds(c), p = atLen(T, T.len * i / (n || 1)), cx = b.x + b.w / 2, cy = b.y + b.h / 2; return xf(c, mul(mT(p.x, p.y), mul(it.orient ? mR(p.a / D2R) : [1, 0, 0, 1, 0, 0], mT(-cx, -cy)))); }); }
  if (bcache.size > 60) bcache.clear(); bcache.set(key, r); return r;
}
