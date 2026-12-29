'use strict';
/* Nachzeichnen wie das Werkzeug „Trace“ in FreeHand: rastert einen Bereich der Zeichnung und macht daraus neue Vektorpfade */
const TRMODE = { fill: 'Flächen', center: 'Mittellinien', outer: 'Nur Außenkante' }, TRRES = { 600: 'niedrig', 1100: 'normal', 2000: 'hoch' };
const cornerCut = Math.cos(48 * Math.PI / 180);
/* Umlaufende Pixelgrenzen einer Maske */
function maskLoops(on, W, H) {
  const next = new Map(), add = (a, b, c, d) => { const q = a + b * (W + 1), v = c + d * (W + 1), L = next.get(q); L ? L.push(v) : next.set(q, [v]); }, R = [];
  for (let y = 0; y < H; y++) for (let x = 0; x < W; x++) if (on(x, y)) { if (!on(x, y - 1)) add(x, y, x + 1, y); if (!on(x + 1, y)) add(x + 1, y, x + 1, y + 1); if (!on(x, y + 1)) add(x + 1, y + 1, x, y + 1); if (!on(x - 1, y)) add(x, y + 1, x, y); }
  while (next.size) { const k0 = next.keys().next().value; let q = k0, dx = 0, dy = 0; const loop = []; for (;;) { const L = next.get(q); if (!L) break; const X = q % (W + 1), Y = (q - X) / (W + 1); let j = 0; if (L.length > 1) j = L.findIndex(v => { const a = v % (W + 1) - X, b = (v - v % (W + 1)) / (W + 1) - Y; return a === -dy && b === dx; }); if (j < 0) j = 0; const v = L.splice(j, 1)[0]; if (!L.length) next.delete(q); const a = v % (W + 1), b = (v - a) / (W + 1); dx = a - X; dy = b - Y; loop.push([a, b]); q = v; if (q === k0) break; } if (loop.length > 3) R.push(loop); }
  return R;
}
/* Punktfolge in Bézierkurven wandeln, Ecken bleiben Ecken */
function fitCurve(p, closed, tol, up = 1, cfg = null) {
  const cutAt = cfg?.cut ?? cornerCut;
  const n = p.length, w = Math.max(3, Math.min(Math.round(10 + 3 * (up - 1)), n >> 3)), at = i => closed ? p[(i + n) % n] : p[clamp(i, 0, n - 1)], C = [];
  for (let i = 0; i < n; i++) { if (!closed && (i < w || i >= n - w)) { C.push(1); continue; } const a = at(i - w), b = at(i), c = at(i + w), ux = b.x - a.x, uy = b.y - a.y, vx = c.x - b.x, vy = c.y - b.y; C.push((ux * vx + uy * vy) / ((Math.hypot(ux, uy) * Math.hypot(vx, vy)) || 1)); }
  const cut = []; for (let i = 0; i < n; i++) if (C[i] < cutAt) { let best = true; for (let k = 1; k <= w; k++) { const l = closed ? (i - k + n) % n : i - k, r = closed ? (i + k) % n : i + k; if (C[l] <= C[i] || C[r] < C[i]) { best = false; break; } } if (best) cut.push(i); }
  /* Pixeltreppen glätten, Endpunkte und Ecken fest */
  const calm = (L, cl) => { const m = L.length; for (let r = 0; r < 3 * up * up; r++) L = L.map((a, i) => { if (!cl && (i === 0 || i === m - 1)) return a; const b = L[(i - 1 + m) % m], c = L[(i + 1) % m]; return { x: (b.x + 2 * a.x + c.x) / 4, y: (b.y + 2 * a.y + c.y) / 4 }; }); return L; };
  /* Stücke zwischen den Ecken einzeln annähern; ohne Ecken ein geschlossener, überall glatter Zug */
  const out = [], piece = (L, t0, t1) => { const r = []; if (!cfg?.snap || !nearLine(L, cfg.snap, r)) fitBez(L, 0, L.length - 1, t0, t1, tol, r); for (const [a, h1, h2, b] of r) { if (out.length) { const q = out[out.length - 1]; q.ox = h1.x - a.x; q.oy = h1.y - a.y; } else out.push(P(a.x, a.y, 0, 0, h1.x - a.x, h1.y - a.y)); out.push(P(b.x, b.y, h2.x - b.x, h2.y - b.y, 0, 0)); } };
  if (closed && !cut.length) { let L = calm(p, true); L = [...L, L[0]]; const t = unitV(L[2 % n], L[n - 2]), h = n >> 1, m = unitV(L[Math.min(n, h + 3)], L[Math.max(0, h - 3)]); piece(L.slice(0, h + 1), t, { x: -m.x, y: -m.y }); piece(L.slice(h), m, { x: -t.x, y: -t.y }); }
  else { const stops = closed ? [...cut, cut[0] + n] : [0, ...cut, n - 1]; for (let k = 0; k + 1 < stops.length; k++) { let L = []; for (let j = stops[k]; j <= stops[k + 1]; j++) L.push(at(j)); L = calm(L, false); const e = L.length - 1, d = Math.min(5, e); piece(L, unitV(L[d], L[0]), unitV(L[e - d], L[e])); } }
  if (closed && out.length > 1) { const q = out.pop(); out[0].ix = q.ix; out[0].iy = q.iy; } return out;
}
/* Fast gerades Stück zwischen zwei Ecken als Strecke nehmen */
function nearLine(L, lim, R) { const a = L[0], b = L[L.length - 1], l = Math.hypot(b.x - a.x, b.y - a.y); if (l < lim * 6) return false; for (const p of L) if (Math.abs((p.x - a.x) * (b.y - a.y) - (p.y - a.y) * (b.x - a.x)) / l > lim) return false; R.push([a, a, b, b]); return true; }
const unitV = (a, b) => { const x = a.x - b.x, y = a.y - b.y, l = Math.hypot(x, y) || 1; return { x: x / l, y: y / l }; };
/* Kurvenannäherung nach Schneider: kleinste Quadrate bei festen Tangenten, bei zu großer Abweichung teilen */
function fitBez(p, a, b, t0, t1, tol, R) {
  const A = p[a], B = p[b], n = b - a, dist = Math.hypot(B.x - A.x, B.y - A.y), mk4 = (u, v) => [A, { x: A.x + t0.x * u, y: A.y + t0.y * u }, { x: B.x + t1.x * v, y: B.y + t1.y * v }, B]; if (n < 2) { R.push([A, A, B, B]); return; }
  const U = [0]; for (let i = a + 1; i <= b; i++) U.push(U[U.length - 1] + Math.hypot(p[i].x - p[i - 1].x, p[i].y - p[i - 1].y)); const tot = U[n] || 1; for (let i = 0; i <= n; i++) U[i] /= tot;
  /* gerade Strecke bleibt gerade */ let dev = 0; if (dist > 0) for (let i = a + 1; i < b; i++) dev = Math.max(dev, Math.abs((p[i].x - A.x) * (B.y - A.y) - (p[i].y - A.y) * (B.x - A.x)) / dist); if (dist > tot * .97 && dev <= Math.min(tol, .6)) { R.push([A, A, B, B]); return; }
  let best = null, bi = a + (n >> 1), be = Infinity;
  for (let it = 0; it < 5; it++) {
    let c00 = 0, c01 = 0, c11 = 0, x0 = 0, x1 = 0; for (let i = 0; i <= n; i++) { const u = U[i], v = 1 - u, b0 = v * v * v, b1 = 3 * u * v * v, b2 = 3 * u * u * v, b3 = u * u * u, q = p[a + i], dx = q.x - A.x * (b0 + b1) - B.x * (b2 + b3), dy = q.y - A.y * (b0 + b1) - B.y * (b2 + b3), ax = t0.x * b1, ay = t0.y * b1, cx = t1.x * b2, cy = t1.y * b2; c00 += ax * ax + ay * ay; c01 += ax * cx + ay * cy; c11 += cx * cx + cy * cy; x0 += ax * dx + ay * dy; x1 += cx * dx + cy * dy; }
    const det = c00 * c11 - c01 * c01; let u0 = Math.abs(det) > 1e-9 ? (x0 * c11 - x1 * c01) / det : 0, u1 = Math.abs(det) > 1e-9 ? (c00 * x1 - c01 * x0) / det : 0; const mx = tot * 1.2; if (!(u0 > dist * .01 && u1 > dist * .01 && u0 < mx && u1 < mx)) u0 = u1 = dist / 3;
    const C = mk4(u0, u1); let e = 0, ei = bi; for (let i = 1; i < n; i++) { const u = U[i], v = 1 - u, q = p[a + i], f = k => v * v * v * C[0][k] + 3 * u * v * v * C[1][k] + 3 * u * u * v * C[2][k] + u * u * u * C[3][k], d1 = k => 3 * (v * v * (C[1][k] - C[0][k]) + 2 * u * v * (C[2][k] - C[1][k]) + u * u * (C[3][k] - C[2][k])), d2 = k => 6 * (v * (C[2][k] - 2 * C[1][k] + C[0][k]) + u * (C[3][k] - 2 * C[2][k] + C[1][k])), X = f('x') - q.x, Y = f('y') - q.y, d = Math.hypot(X, Y); if (d > e) { e = d; ei = a + i; } const gx = d1('x'), gy = d1('y'), den = gx * gx + gy * gy + X * d2('x') + Y * d2('y'); if (Math.abs(den) > 1e-9) U[i] = clamp(u - (X * gx + Y * gy) / den, 0, 1); }
    if (e < be) { be = e; best = C; bi = ei; } if (be <= tol) break; if (e > tol * 6) break;
  }
  if (be <= tol) { R.push(best); return; } const w = Math.min(4, bi - a, b - bi), t = unitV(p[bi + w], p[bi - w]); fitBez(p, a, bi, t0, { x: -t.x, y: -t.y }, tol, R); fitBez(p, bi, b, t, t1, tol, R);
}
/* Zhang-Suen: Maske bis auf die Mittellinie abtragen */
function thinMask(m, W, H) {
  const at = (x, y) => x >= 0 && y >= 0 && x < W && y < H ? m[y * W + x] : 0; let L = []; for (let i = 0; i < m.length; i++) if (m[i]) L.push(i);
  for (let again = true; again;) { again = false; for (const s of [0, 1]) { const del = []; for (const i of L) { if (!m[i]) continue; const x = i % W, y = (i - x) / W, a = [at(x, y - 1), at(x + 1, y - 1), at(x + 1, y), at(x + 1, y + 1), at(x, y + 1), at(x - 1, y + 1), at(x - 1, y), at(x - 1, y - 1)]; let b = 0, t = 0; for (let k = 0; k < 8; k++) { b += a[k]; if (!a[k] && a[(k + 1) % 8]) t++; } if (b < 2 || b > 6 || t !== 1) continue; if (s ? a[0] && a[2] && a[6] || a[0] && a[4] && a[6] : a[0] && a[2] && a[4] || a[2] && a[4] && a[6]) continue; del.push(i); } if (del.length) { again = true; for (const i of del) m[i] = 0; } } L = L.filter(i => m[i]); }
  return m;
}
/* Dünne Linien zu Punktfolgen verbinden: von Enden und Kreuzungen aus, danach geschlossene Ringe */
function skeletonLines(m, W, H) {
  const N = i => { const x = i % W, r = []; for (const [a, b] of [[0, -1], [1, 0], [0, 1], [-1, 0], [1, -1], [1, 1], [-1, 1], [-1, -1]]) { const X = x + a, Y = (i - x) / W + b; if (X < 0 || Y < 0 || X >= W || Y >= H || !m[Y * W + X]) continue; if (a && b && (m[Y * W + x] || m[(Y - b) * W + X])) continue; r.push(Y * W + X); } return r; };
  const G = new Map(); for (let i = 0; i < m.length; i++) if (m[i]) G.set(i, N(i)); const used = new Set(), key = (a, b) => a < b ? a * W * H + b : b * W * H + a, R = [];
  const go = (a, b) => { const L = [a, b]; used.add(key(a, b)); for (;;) { const c = L[L.length - 1], q = G.get(c); if (q.length !== 2 || c === a) break; const d = q.find(z => !used.has(key(c, z))); if (d === undefined) break; used.add(key(c, d)); L.push(d); } return L; };
  for (const [i, q] of G) if (q.length !== 2) for (const b of q) if (!used.has(key(i, b))) R.push(go(i, b)); for (const [i, q] of G) if (q.length === 2) for (const b of q) if (!used.has(key(i, b))) R.push(go(i, b));
  return R.map(L => L.map(i => ({ x: i % W + .5, y: Math.floor(i / W) + .5, end: G.get(i).length === 1 })));
}
const pxOf = (c, gray) => { const px = c.getContext('2d', { willReadFrequently: true }).getImageData(0, 0, c.width, c.height).data, al = new Uint8Array(px.length / 4); let n = 0; for (let i = 0; i < px.length; i += 4) { if (px[i + 3] > 127) { al[i / 4] = 1; n++; } if (gray) px[i] = px[i + 1] = px[i + 2] = Math.round(px[i] * .299 + px[i + 1] * .587 + px[i + 2] * .114); px[i + 3] = 255; } return { px, al, n }; };
function trPalette(c, o) {
  const W = c.width, H = c.height, { px, al } = pxOf(c, o.gray);
  /* Farben nur aus ruhigen Stellen bestimmen, sonst bekommen die geglätteten Kanten eigene Farben */
  const flat = [], any = [], dif = (i, j) => Math.abs(px[i * 4] - px[j * 4]) + Math.abs(px[i * 4 + 1] - px[j * 4 + 1]) + Math.abs(px[i * 4 + 2] - px[j * 4 + 2]); for (let y = 1; y < H - 1; y++) for (let x = 1; x < W - 1; x++) { const i = y * W + x; if (!al[i]) continue; any.push(i); if (al[i - 1] && al[i + 1] && al[i - W] && al[i + W] && dif(i, i - 1) + dif(i, i + 1) + dif(i, i - W) + dif(i, i + W) < 24) flat.push(i); }
  const src = flat.length > any.length * .15 ? flat : any; if (!src.length) return null; const sm = new Uint8Array(src.length * 4); src.forEach((i, j) => { sm[j * 4] = px[i * 4]; sm[j * 4 + 1] = px[i * 4 + 1]; sm[j * 4 + 2] = px[i * 4 + 2]; sm[j * 4 + 3] = 255; });
  const pal = gifenc.quantize(sm, clamp(o.colors | 0, 1, 256)); const ps = gifenc.applyPalette(sm, pal), ac = pal.map(() => [0, 0, 0, 0]); ps.forEach((v, j) => { const a = ac[v]; a[0] += sm[j * 4]; a[1] += sm[j * 4 + 1]; a[2] += sm[j * 4 + 2]; a[3]++; }); return pal.map((p, i) => ac[i][3] ? ac[i].slice(0, 3).map(v => Math.round(v / ac[i][3])) : p.slice(0, 3));
}
/* c0: dasselbe in Originalauflösung, daraus kommen die Farben. c: Leinwand mit dem gerasterten Bereich, M: Pixel nach Dokument. o: {mode, colors, gray, conf 0–10, noise} */
function vectorize(c, M, o, c0, up = 1) {
  const W = c.width, H = c.height, { px, al, n: solidN } = pxOf(c, o.gray), N = W * H, tol = lerp(4, .4, Math.sqrt(clamp(o.conf, 0, 10) / 10)) * Math.max(1, up * .45), minA = Math.max(4, o.noise * o.noise), items = [], sc = Math.sqrt(Math.abs(M[0] * M[3] - M[1] * M[2]));
  const lum = i => px[i * 4] * .299 + px[i * 4 + 1] * .587 + px[i * 4 + 2] * .114;
  if (!solidN) return items; const loops = (on, mk1) => { const subs = []; for (const L of maskLoops(on, W, H)) { let a = 0; L.forEach(([x, y], i) => { const [u, v] = L[(i + 1) % L.length]; a += x * v - u * y; }); if (Math.abs(a) / 2 < minA) continue; const mid = L.map(([x, y], i) => { const [u, v] = L[(i + 1) % L.length]; return { x: (x + u) / 2, y: (y + v) / 2 }; }), pts = fitCurve(mid, true, tol, up); if (pts.length > 1) subs.push({ closed: true, pts }); } if (subs.length) items.push(mkPath(tfSubs(M, subs), mk1())); };
  /* Vordergrund: deckende Punkte; ist alles gedeckt, was sich vom Rand abhebt */
  const mask = () => { const m = new Uint8Array(N); if (solidN < N * .995) { m.set(al); return m; } const e = [0, W - 1, N - W, N - 1].map(lum).sort((a, b) => a - b), bg = (e[1] + e[2]) / 2; for (let i = 0; i < N; i++) m[i] = Math.abs(lum(i) - bg) > 40 ? 1 : 0; return m; };
  if (o.mode === 'outer') { const m = mask(), out = new Uint8Array(N), st = []; for (let i = 0; i < N; i++) { const x = i % W; if ((x === 0 || x === W - 1 || i < W || i >= N - W) && !m[i] && !out[i]) { out[i] = 1; st.push(i); } } while (st.length) { const i = st.pop(), x = i % W; for (const j of [x ? i - 1 : -1, x < W - 1 ? i + 1 : -1, i - W, i + W]) if (j >= 0 && j < N && !m[j] && !out[j]) { out[j] = 1; st.push(j); } } loops((x, y) => x >= 0 && y >= 0 && x < W && y < H && !out[y * W + x], () => [stroke('#1c1c1e', 1)]); return items; }
  if (o.mode === 'center') {
    /* Trennschwelle nach Otsu, dunkel auf hell; auf leerem Grund zählt alles Gedeckte */
    let m; if (solidN < N * .6) m = mask(); else { const h = new Float64Array(256); let n = 0, sum = 0; for (let i = 0; i < N; i++) { const l = al[i] ? lum(i) | 0 : 255; h[l]++; n++; sum += l; } let a = 0, sa = 0, bv = -1, t = 128; for (let k = 0; k < 256; k++) { a += h[k]; sa += k * h[k]; if (!a || a === n) continue; const v = a * (n - a) * (sa / a - (sum - sa) / (n - a)) ** 2; if (v > bv) { bv = v; t = k; } } m = new Uint8Array(N); let d = 0; for (let i = 0; i < N; i++) if (al[i] && lum(i) <= t) { m[i] = 1; d++; } if (d > N * .6) for (let i = 0; i < N; i++) m[i] ^= 1; }
    let area = 0; for (const v of m) area += v; thinMask(m, W, H); const L = skeletonLines(m, W, H); let tot = 0; for (const q of L) tot += q.length; const w = area / (tot || 1);
    for (const q of L) { if (q.length < 4 || (q[0].end || q[q.length - 1].end) && q.length < Math.max(w * .9, o.noise)) continue; const f = q[0], e = q[q.length - 1], cl = q.length > 8 && f.x === e.x && f.y === e.y, pts = fitCurve(cl ? q.slice(0, -1) : q, cl, tol, up); if (pts.length > 1) items.push(mkPath(tfSubs(M, [{ closed: cl, pts }]), [stroke('#1c1c1e', Math.max(.25, +(w * sc).toFixed(2)), { cap: 'round', join: 'round' })])); }
    return items;
  }
  const pal = trPalette(c0 || c, o); if (!pal) return items;
  const FREE = 65535, q0 = gifenc.applyPalette(px, pal); let ix = new Uint16Array(N); for (let i = 0; i < N; i++) ix[i] = al[i] ? q0[i] : FREE;
  /* Säume von ein, zwei Punkten Breite den Nachbarn zuschlagen */
  for (let r = 0; r < 3; r++) { const o2 = ix.slice(); for (let y = 1; y < H - 1; y++) for (let x = 1; x < W - 1; x++) { const i = y * W + x, me = ix[i]; if (me === FREE || ix[i - 1] === me && ix[i + 1] === me && ix[i - W] === me && ix[i + W] === me) continue; const V = [ix[i - W - 1], ix[i - W], ix[i - W + 1], ix[i - 1], ix[i + 1], ix[i + W - 1], ix[i + W], ix[i + W + 1]]; let mine = 1, b = -1, bn = 0; for (const v of V) { if (v === me) { mine++; continue; } if (v === FREE) continue; let n = 0; for (const u of V) if (u === v) n++; if (n > bn) { bn = n; b = v; } } if (mine <= 3 && bn >= 3 || !mine && b >= 0) o2[i] = b; } ix = o2; }
  /* Kleine Flecken in die größte Nachbarfläche aufnehmen */
  const seen = new Uint8Array(N); for (let i0 = 0; i0 < N; i0++) { if (seen[i0] || ix[i0] === FREE) continue; const me = ix[i0], L = [i0], nb = new Map(); seen[i0] = 1; for (let k = 0; k < L.length; k++) { const i = L[k], x = i % W; for (const j of [x ? i - 1 : -1, x < W - 1 ? i + 1 : -1, i - W, i + W]) { if (j < 0 || j >= N) continue; if (ix[j] === me) { if (!seen[j]) { seen[j] = 1; L.push(j); } } else nb.set(ix[j], (nb.get(ix[j]) || 0) + 1); } } if (L.length < minA) { const b = [...nb].filter(e => e[0] !== FREE).sort((a, c2) => c2[1] - a[1])[0]; if (b) for (const i of L) ix[i] = b[0]; } }
  const cnt = pal.map(() => 0); for (const v of ix) if (v !== FREE) cnt[v]++;
  pal.map((_, i) => i).filter(i => cnt[i]).sort((a, b) => cnt[b] - cnt[a]).forEach(ci => loops((x, y) => x >= 0 && y >= 0 && x < W && y < H && ix[y * W + x] === ci, () => { const col = rgb2hex(pal[ci]); return [solid(col), stroke(col, Math.max(.1, +(1.2 * sc).toFixed(2)), { join: 'round' })]; }));
  return items;
}
const traceOpts = () => { const o = ui.opt; return { mode: o.trMode, colors: o.trCol, gray: o.trGray, conf: o.trConf, noise: o.trNoise, res: +o.trRes }; };
/* Bereich der Zeichnung nachzeichnen, only: nur diese Objekte. Das Original bleibt darunter liegen, außer mit replace. */
async function traceArea(area, only, o = traceOpts(), replace = null) {
  const home = TAB; toast('Wird nachgezeichnet …'); await new Promise(r => setTimeout(r, 40));
  try {
    /* Bilder nicht feiner rastern, als sie sind: verwaschene Kanten bekämen sonst eigene Farben */
    let k = o.res / Math.max(area.w, area.h), den = 0; const L = (only ? only.map(id => find(id)?.it).filter(Boolean) : doc.layers.filter(l => l.vis).flatMap(l => l.items)).flatMap(leaves).filter(i => { const b = !i.hide && bounds(i); return b && hits(b, area); }); if (L.length && L.every(i => i.type === 'image')) { for (const i of L) { const im = new Image(); im.src = assets[i.asset]; await im.decode(); den = Math.max(den, im.naturalWidth / (i.w * Math.hypot(i.m[0], i.m[1]))); } k = Math.min(k, den * 4); }
    const { c } = await rasterArea(area, 72 * k, only ? { only } : {}), M = mul(mT(area.x, area.y), mS(area.w / c.width, area.h / c.height)), items = vectorize(c, M, o, den && den < k * .8 ? (await rasterArea(area, 72 * den, only ? { only } : {})).c : null, den ? Math.max(1, k / den) : 1); if (!items.length) return toast('Hier gibt es nichts nachzuzeichnen'); comeBack({ home }); const n = items.reduce((k, p) => k + p.subs.length, 0), g = items.length > 1 ? mk('group', { items, name: 'Nachgezeichnet' }, []) : items[0];
    if (replace && find(replace.id)) replaceWith([replace], [g]); else { addItem(g); commit(); } toast(`${n} ${n === 1 ? 'Pfad' : 'Pfade'} erzeugt${replace ? '' : '. Das Original liegt darunter'}`);
  } catch (e) { fail(e); }
}
T.trace = { n: 'Nachzeichnen (Trace)', key: '', opts: 'trace', tip: 'Rahmen um einen Bereich ziehen oder ein Bild oder Objekt anklicken. Daraus entstehen neue Vektorpfade.', down(e) { D = { a: e.p, b: e.p }; }, drag(e) { D.b = e.p; redraw(); }, up(e) { const b = boxOf(D.a, D.b), pre = ui.opt.trPre; D = null; redraw(); if (b.w * view.z > 5 && b.h * view.z > 5) return void (pre ? tracePre(b, pre) : traceArea(b)); const h = hitTest(e, true); if (!h) return toast('Bitte einen Rahmen ziehen oder ein Objekt anklicken'); if (pre) { const t = h.type === 'image' ? h : hitTest(e); select([t.id]); return void traceNow(trPreset(pre), [t]); } traceArea(h.type === 'image' ? bounds(h) : grow(visBounds(h) || bounds(h), .5), [h.id]); }, overlay: () => D ? OL.box(boxOf(D.a, D.b), 'mq') : '' };
/* Rahmen mit einer Vorgabe nachzeichnen, das Original bleibt darunter liegen */
async function tracePre(b, pre) { const home = TAB, src = doc.layers.filter(l => l.vis).flatMap(l => l.items).filter(i => { const q = !i.hide && bounds(i); return q && hits(q, b); }).map(clone); if (!src.length) return toast('Hier gibt es nichts nachzuzeichnen'); trSay(0); await new Promise(r => setTimeout(r, 30)); try { const r = await trMake(src, b, trPreset(pre), trSay); if (!r?.L.length) return toast('Mit diesen Einstellungen bleibt nichts übrig'); comeBack({ home }); addItem(mk('live', { kind: 'trace', src, b, m: [1, 0, 0, 1, 0, 0], o: trPreset(pre), key: JSON.stringify(trPreset(pre)), res: trStore(r), st: r.st, view: 'res' })); commit(); toast('Fertig. Das Original liegt darunter'); } catch (e) { if (!(e instanceof TrStop)) fail(e); } }
