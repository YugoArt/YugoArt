const N = v => Math.round(v * 100) / 100, TAU = Math.PI * 2, C = ClipperLib, K = 1000;
/* Kurven in feine Linienzüge teilen, in ganzen Tausendstelpunkten für Clipper */
function flat(contours) {
  return contours.map(c => {
    const P = c.points, n = P.length, L = []; if (!n) return { closed: c.closed, pts: L }; L.push({ X: Math.round(P[0].x * K), Y: Math.round(P[0].y * K) });
    for (let i = 1; i < n + (c.closed ? 1 : 0); i++) {
      const a = P[i - 1], b = P[i % n], x1 = a.x + (a.outX || 0), y1 = a.y + (a.outY || 0), x2 = b.x + (b.inX || 0), y2 = b.y + (b.inY || 0), bent = a.outX || a.outY || b.inX || b.inY, l = Math.hypot(x1 - a.x, y1 - a.y) + Math.hypot(x2 - x1, y2 - y1) + Math.hypot(b.x - x2, b.y - y2), m = bent ? clamp(Math.ceil(Math.sqrt(l) * 2.2), 4, 64) : 1;
      for (let k = 1; k <= m; k++) { const t = k / m, u = 1 - t; L.push(k === m ? { X: Math.round(b.x * K), Y: Math.round(b.y * K) } : { X: Math.round((u * u * u * a.x + 3 * u * u * t * x1 + 3 * u * t * t * x2 + t * t * t * b.x) * K), Y: Math.round((u * u * u * a.y + 3 * u * u * t * y1 + 3 * u * t * t * y2 + t * t * t * b.y) * K) }); }
    }
    return { closed: c.closed, pts: L };
  });
}
const ip = L => L.map(p => ({ X: Math.round(p[0] * K), Y: Math.round(p[1] * K) })), area = L => Math.abs(C.Clipper.Area(L)) / K / K;
const d = (P, close = true) => P.map(L => 'M' + L.map(p => N(p.X / K) + ' ' + N(p.Y / K)).join('L') + (close ? 'Z' : '')).join('');
/* Fläche einer Form ohne Überschneidungen; Löcher bleiben Löcher */
const solid = s => C.Clipper.SimplifyPolygons(flat(s.contours).filter(c => (c.closed || s.fill) && c.pts.length > 2).map(c => c.pts), C.PolyFillType.pftEvenOdd);
/* a und b schneiden oder vereinigen; heraus kommen einzelne Inseln, jede mit ihren Löchern */
function bool(a, b, type) {
  const c = new C.Clipper(), t = new C.PolyTree(); c.AddPaths(a, C.PolyType.ptSubject, true); if (b) c.AddPaths(b, C.PolyType.ptClip, true); c.Execute(type, t, C.PolyFillType.pftNonZero, C.PolyFillType.pftNonZero);
  const out = [], walk = n => { for (const k of n.Childs()) { if (!k.IsHole()) out.push([k.Contour(), ...k.Childs().map(h => h.Contour())]); walk(k); } }; walk(t); return out.map(I => I.filter(L => L.length > 2)).filter(I => I.length);
}
const cut = (a, b) => bool(a, b, C.ClipType.ctIntersection), union = a => bool(a, null, C.ClipType.ctUnion);
const cutLines = (lines, b) => { const c = new C.Clipper(), t = new C.PolyTree(); c.AddPaths(lines, C.PolyType.ptSubject, false); c.AddPaths(b, C.PolyType.ptClip, true); c.Execute(C.ClipType.ctIntersection, t, C.PolyFillType.pftNonZero, C.PolyFillType.pftNonZero); return C.Clipper.OpenPathsFromPolyTree(t); };
const shrink = (P, by) => { if (!by) return P; const o = new C.ClipperOffset(2, 20), R = new C.Paths(); o.AddPaths(P, C.JoinType.jtMiter, C.EndType.etClosedPolygon); o.Execute(R, -by * K); return R; };
const EMPTY = T('Dieser Effekt braucht eine geschlossene oder gefüllte Form', 'This effect needs a closed or filled shape', 'Cet effet nécessite une forme fermée ou remplie', 'Questo effetto richiede una forma chiusa o riempita', 'Ovaj efekat treba zatvoren ili ispunjen oblik');
const MANY = T('So entstehen zu viele Teile. Bitte die Größe erhöhen.', 'That makes too many pieces. Please increase the size.', 'Cela donne trop de pièces. Augmentez la taille.', 'Così ci sono troppi pezzi. Aumenta la dimensione.', 'Tako nastaje previše dijelova. Povećaj veličinu.');
const areas = (shapes, ctx) => { const L = shapes.map(s => ({ s, P: solid(s) })); if (!L.some(o => o.P.length)) throw new Error(say(EMPTY, ctx)); return L; };
/* Farbe der Form, leicht heller oder dunkler; reine Linienformen bleiben Linien */
const paint = (s, t = 0) => ({ fill: s.fill ? tone(s.fill, t) : null, stroke: s.stroke, strokeWidth: s.strokeWidth, opacity: s.opacity });

/* ---------- Puzzle ---------- */
function puzzle({ shapes, bounds: b, params, seed }, ctx) {
  const R = dice(seed), z = params.size, nx = Math.max(1, Math.round(b.width / z)), ny = Math.max(1, Math.round(b.height / z)); if (nx * ny > 3000) throw new Error(say(MANY, ctx)); const w = b.width / nx, h = b.height / ny, m = Math.min(w, h), k = params.knob / 100;
  /* eine Kante mit Nase: gemeinsam für beide Nachbarn, darum passen die Teile genau */
  const edge = (x0, y0, x1, y1, o, s) => {
    const l = Math.hypot(x1 - x0, y1 - y0), ux = (x1 - x0) / l, uy = (y1 - y0) / l, c = l * o.c, r = m * 0.125 * k, nk = r * 0.62, P = (a, v) => [x0 + ux * a - uy * v * s, y0 + uy * a + ux * v * s], L = [P(0, 0)], bez = (A, B, D, E, n) => { for (let i = 1; i <= n; i++) { const t = i / n, u = 1 - t; L.push(P(...[0, 1].map(j => u * u * u * A[j] + 3 * u * u * t * B[j] + 3 * u * t * t * D[j] + t * t * t * E[j]))); } };
    const dip = r * 0.18, a0 = Math.asin(nk / r / 1.02), top = r * 0.95 + r * Math.cos(a0), cy = top; bez([0, 0], [c * 0.45, -dip], [c - nk * 1.15, -dip * 1.4], [c - nk, r * 0.75], 12);
    for (let i = 0; i <= 22; i++) { const a = -Math.PI / 2 - a0 - (TAU - 2 * a0) * i / 22; L.push(P(c + Math.cos(a) * r, cy + Math.sin(a) * r)); }
    bez([c + nk, r * 0.75], [c + nk * 1.15, -dip * 1.4], [c + (l - c) * 0.55, -dip], [l, 0], 12); return ip(L);
  };
  const flatEdge = (x0, y0, x1, y1) => ip([[x0, y0], [x1, y1]]), spec = () => ({ s: R() < 0.5 ? 1 : -1, c: 0.5 + (R() - 0.5) * 0.12 }), HS = Array.from({ length: ny + 1 }, () => Array.from({ length: nx }, spec)), VS = Array.from({ length: ny }, () => Array.from({ length: nx + 1 }, spec)), way = L => { let x = 0; for (let i = 1; i < L.length; i++) x += Math.hypot(L[i].X - L[i - 1].X, L[i].Y - L[i - 1].Y); return x; };
  /* der Rand liegt etwas außerhalb, die Form selbst schneidet ihn zu */
  const e = m * 0.02, gx = i => i === 0 ? b.x - e : i === nx ? b.x + b.width + e : b.x + i * w, gy = j => j === 0 ? b.y - e : j === ny ? b.y + b.height + e : b.y + j * h; let H = [], V = [];
  /* Eine Nase, die über den Rand der Form ragt, klappt auf die andere Seite oder fällt weg. So entstehen keine losen Schnipsel. */
  const fitEdge = (x0, y0, x1, y1, o, room) => { for (const s of [o.s, -o.s]) { const L = edge(x0, y0, x1, y1, o, s), knob = L.slice(8, -8); if (Math.abs(cutLines([knob], room).reduce((x, l) => x + way(l), 0) - way(knob)) < m * 0.002 * K) return L; } return flatEdge(x0, y0, x1, y1); };
  const lay = P => { const room = shrink(P, m * 0.05); H = HS.map((r, j) => r.map((o, i) => j === 0 || j === ny ? flatEdge(gx(i), gy(j), gx(i + 1), gy(j)) : fitEdge(gx(i), gy(j), gx(i + 1), gy(j), o, room))); V = VS.map((r, j) => r.map((o, i) => i === 0 || i === nx ? flatEdge(gx(i), gy(j), gx(i), gy(j + 1)) : fitEdge(gx(i), gy(j), gx(i), gy(j + 1), o, room))); };
  const back = L => [...L].reverse(), cell = (i, j) => { const L = [...H[j][i], ...V[j][i + 1], ...back(H[j + 1][i]), ...back(V[j][i])]; return C.Clipper.Orientation(L) ? L : L.reverse(); }, out = [];
  for (const { s, P } of areas(shapes, ctx)) {
    if (!P.length) { out.push(s); continue; } lay(P);
    /* Schnipsel am Rand wachsen mit dem Nachbarn zusammen, der die längste gemeinsame Kante hat */
    const G = Array.from({ length: nx * ny }, (_, i) => i), find = i => { while (G[i] !== i) i = G[i] = G[G[i]]; return i; }, A = G.map(q => cut(P, [cell(q % nx, Math.floor(q / nx))]).reduce((x, I) => x + I.reduce((y, L, n) => y + (n ? -area(L) : area(L)), 0), 0)), want = w * h * 0.3;
    const long = L => cutLines([L], P).reduce((x, l) => x + way(l), 0);
    for (const q of G.map((_, i) => i).filter(i => A[i] > 0 && A[i] < want).sort((x, y) => A[x] - A[y])) { const a = find(q); if (A[a] >= want) continue; const i = q % nx, j = Math.floor(q / nx), L = []; if (i) L.push([q - 1, V[j][i]]); if (i < nx - 1) L.push([q + 1, V[j][i + 1]]); if (j) L.push([q - nx, H[j][i]]); if (j < ny - 1) L.push([q + nx, H[j + 1][i]]); const best = L.filter(o => A[o[0]] > 0 && find(o[0]) !== a).map(o => [o[0], long(o[1])]).sort((x, y) => y[1] - x[1])[0]; if (best && best[1] > 0) { const f = find(best[0]); G[a] = f; A[f] += A[a]; } }
    if (params.mode === 'lines') {
      /* zusammenhängende Kanten werden eine lange Linie: jede Linie nur einmal, wenig Absetzen beim Laser */
      const L = [], chain = E => { let run = null; for (const e of E) { if (!e) run = null; else if (run) run.push(...e.slice(1)); else L.push(run = [...e]); } };
      for (let j = 1; j < ny; j++) chain(H[j].map((e, i) => find(j * nx + i) !== find((j - 1) * nx + i) && e)); for (let i = 1; i < nx; i++) chain(V.map((r, j) => find(j * nx + i) !== find(j * nx + i - 1) && r[i]));
      const c = params.line, lw = params.width, cutsL = cutLines(L, P); out.push({ path: d(P), fill: params.keep ? s.fill : null, stroke: c, strokeWidth: lw, opacity: 1 }); for (const l of cutsL) if (l.length > 1) out.push({ path: d([l], false), fill: null, stroke: c, strokeWidth: lw, opacity: 1 }); continue;
    }
    const Q = new Map(); for (let q = 0; q < G.length; q++) if (A[q] > 0 || find(q) !== q) { const f = find(q); if (!Q.has(f)) Q.set(f, []); Q.get(f).push(cell(q % nx, Math.floor(q / nx))); }
    for (const cells of Q.values()) { const t = (R() - 0.5) * params.vary / 100, U = cells.length > 1 ? union(cells).flat() : cells; for (const I of cut(P, U)) { const S = shrink(I, params.gap / 2); if (S.length && area(S[0]) > m * m * 0.002) out.push({ path: d(S), ...paint(s, t) }); } }
  }
  return { shapes: out };
}

/* ---------- Scherben: Voronoi-Zellen, vom Mittelpunkt weggeschoben ---------- */
function voronoi(S, x0, y0, x1, y1) {
  return S.map((p, i) => {
    let L = [[x0, y0], [x1, y0], [x1, y1], [x0, y1]]; const near = S.map((q, j) => [j, (q[0] - p[0]) ** 2 + (q[1] - p[1]) ** 2]).filter(o => o[0] !== i).sort((a, b) => a[1] - b[1]);
    for (const [j, dd] of near) { let far = 0; for (const v of L) far = Math.max(far, (v[0] - p[0]) ** 2 + (v[1] - p[1]) ** 2); if (dd > 4 * far) break; const q = S[j], mx = (p[0] + q[0]) / 2, my = (p[1] + q[1]) / 2, nx = q[0] - p[0], ny = q[1] - p[1], f = v => (v[0] - mx) * nx + (v[1] - my) * ny, M = []; for (let k = 0; k < L.length; k++) { const a = L[k], b = L[(k + 1) % L.length], fa = f(a), fb = f(b); if (fa <= 0) M.push(a); if (fa * fb < 0) { const t = fa / (fa - fb); M.push([lerp(a[0], b[0], t), lerp(a[1], b[1], t)]); } } L = M; if (L.length < 3) break; }
    return L;
  });
}
function shards({ shapes, bounds: b, params, seed }, ctx) {
  const R = dice(seed), n = params.count, S = [], cx = b.x + b.width * params.cx / 100, cy = b.y + b.height * params.cy / 100, far = Math.hypot(b.width, b.height), e = far * 0.05 + 1;
  if (params.mode === 'hit') { const rays = Math.max(6, Math.round(Math.sqrt(n * 3))), rings = Math.max(1, Math.round(n / rays)); for (let i = 0; i < rings; i++) for (let k = 0; k < rays; k++) { const r = far * 0.75 * Math.pow((i + 0.45 + (R() - 0.5) * 0.45) / rings, 1.7), a = (k + (i % 2) * 0.5 + (R() - 0.5) * 0.5) / rays * TAU; S.push([cx + Math.cos(a) * r, cy + Math.sin(a) * r]); } }
  else { const g = Math.sqrt(b.width * b.height / n) || 1, w = Math.max(1, Math.round(b.width / g)), h = Math.max(1, Math.round(b.height / g)); for (let j = 0; j < h; j++) for (let i = 0; i < w; i++) S.push([b.x + (i + 0.5 + (R() - 0.5) * 0.95) / w * b.width, b.y + (j + 0.5 + (R() - 0.5) * 0.95) / h * b.height]); }
  const W = voronoi(S, Math.min(b.x, cx) - e, Math.min(b.y, cy) - e, Math.max(b.x + b.width, cx) + e, Math.max(b.y + b.height, cy) + e), out = [], F = S.map(p => ({ t: (R() - 0.5) * params.vary / 100, a: (R() - 0.5) * 2, k: 0.7 + R() * 0.6 }));
  for (const { s, P } of areas(shapes, ctx)) {
    if (!P.length) { out.push(s); continue; }
    W.forEach((L, i) => { if (L.length < 3) return; const c = ip(L); if (!C.Clipper.Orientation(c)) c.reverse(); for (const I of cut(P, [c])) { const Q = shrink(I, params.gap / 2); if (!Q.length) continue; let x = 0, y = 0; for (const p of Q[0]) { x += p.X; y += p.Y; } x /= Q[0].length; y /= Q[0].length; const dx = x / K - cx, dy = y / K - cy, f = params.boom / 100 * F[i].k * (0.35 + Math.hypot(dx, dy) / far * 1.6), a = params.spin * Math.PI / 180 * F[i].a, ca = Math.cos(a), sa = Math.sin(a), mx = dx * f * K, my = dy * f * K; out.push({ path: d(Q.map(l => l.map(p => ({ X: x + (p.X - x) * ca - (p.Y - y) * sa + mx, Y: y + (p.X - x) * sa + (p.Y - y) * ca + my })))), ...paint(s, F[i].t) }); } });
  }
  return { shapes: out };
}

/* ---------- Facetten: Dreiecke nach Delaunay, jedes eine Farbe nach dem Licht ---------- */
function delaunay(P) {
  const n = P.length, big = 1e6, Q = [...P, [-big, -big], [big, -big], [0, big]]; let L = [];
  const tri = (a, b, c) => { const [ax, ay] = Q[a], bx = Q[b][0] - ax, by = Q[b][1] - ay, cx = Q[c][0] - ax, cy = Q[c][1] - ay, D = 2 * (bx * cy - by * cx); if (Math.abs(D) < 1e-9) return null; const x = (cy * (bx * bx + by * by) - by * (cx * cx + cy * cy)) / D, y = (bx * (cx * cx + cy * cy) - cx * (bx * bx + by * by)) / D; return { v: [a, b, c], x: ax + x, y: ay + y, r: x * x + y * y }; };
  L.push(tri(n, n + 1, n + 2)); const order = P.map((_, i) => i).sort((a, b) => P[a][0] - P[b][0]), done = [];
  for (const i of order) { const [x, y] = Q[i], E = new Map(), keep = []; for (const t of L) { const dx = x - t.x; if (dx > 0 && dx * dx > t.r) { done.push(t); continue; } if (dx * dx + (y - t.y) ** 2 < t.r) for (let k = 0; k < 3; k++) { const a = t.v[k], b = t.v[(k + 1) % 3], key = Math.min(a, b) + '_' + Math.max(a, b); if (E.has(key)) E.set(key, null); else E.set(key, [a, b]); } else keep.push(t); } L = keep; for (const e of E.values()) if (e) { const t = tri(e[0], e[1], i); if (t) L.push(t); } }
  return [...done, ...L].map(t => t.v).filter(v => v.every(i => i < n));
}
function facets({ shapes, bounds: b, params, seed }, ctx) {
  const R = dice(seed), z = params.size, w = Math.max(1, Math.round(b.width / z)), h = Math.max(1, Math.round(b.height / z)); if (w * h > 4000) throw new Error(say(MANY, ctx)); const P = [], Zz = [];
  for (let j = -1; j <= h + 1; j++) for (let i = -1; i <= w + 1; i++) { P.push([b.x + (i + 0.5 + (j & 1 ? 0.25 : -0.25) + (R() - 0.5) * 0.7) / w * b.width, b.y + (j + 0.5 + (R() - 0.5) * 0.7) / h * b.height]); Zz.push(R()); }
  const a = params.light * Math.PI / 180, l = [Math.cos(a) * 0.75, -Math.sin(a) * 0.75, 0.66], D = delaunay(P), F = D.map(v => { const [p, q, r] = v.map(i => [P[i][0], P[i][1], Zz[i] * z * 0.9]), u = [q[0] - p[0], q[1] - p[1], q[2] - p[2]], k = [r[0] - p[0], r[1] - p[1], r[2] - p[2]]; let n = [u[1] * k[2] - u[2] * k[1], u[2] * k[0] - u[0] * k[2], u[0] * k[1] - u[1] * k[0]]; if (n[2] < 0) n = n.map(c => -c); const m = Math.hypot(...n) || 1; return (n[0] * l[0] + n[1] * l[1] + n[2] * l[2]) / m - 0.55; }), out = [];
  for (const { s, P: A } of areas(shapes, ctx)) {
    if (!A.length) { out.push(s); continue; } const base = s.fill || s.stroke || '#8899aa';
    D.forEach((v, i) => { const c = ip(v.map(k => P[k])); if (!C.Clipper.Orientation(c)) c.reverse(); const y = ((P[v[0]][1] + P[v[1]][1] + P[v[2]][1]) / 3 - b.y) / (b.height || 1), f = clamp(F[i] * 1.15 * params.contrast / 100, -0.8, 0.8), col = tone(params.two ? mix(base, params.second, clamp(y, 0, 1)) : base, f); for (const I of cut(A, [c])) out.push({ path: d(I), fill: col, stroke: params.edges ? tone(col, 0.35) : col, strokeWidth: params.edges ? 0.5 : 0.25, opacity: s.opacity }); });
  }
  return { shapes: out };
}

/* ---------- Kreise: die Form wird mit Kreisen gefüllt, die großen zuerst ---------- */
const PARTY = ['#ef476f', '#ffb52e', '#06b58c', '#118ab2', '#7a5cff', '#ff7f51'];
function dots({ shapes, bounds, params, seed }, ctx) {
  const R = dice(seed), out = [], hi = params.max / 2, lo = Math.min(hi, params.min / 2);
  for (const { s, P } of areas(shapes, ctx)) {
    if (!P.length) { out.push(s); continue; } let x0 = 1e9, y0 = 1e9, x1 = -1e9, y1 = -1e9; for (const L of P) for (const p of L) { x0 = Math.min(x0, p.X / K); y0 = Math.min(y0, p.Y / K); x1 = Math.max(x1, p.X / K); y1 = Math.max(y1, p.Y / K); }
    const q = Math.max(lo / 3, Math.sqrt((x1 - x0) * (y1 - y0) / 250000), 0.05), w = Math.ceil((x1 - x0) / q) + 1, h = Math.ceil((y1 - y0) / q) + 1; if (w * h > 3e6) throw new Error(say(MANY, ctx));
    const D = new Float32Array(w * h), rows = Array.from({ length: h }, () => []); for (const L of P) for (let i = 0; i < L.length; i++) { const a = L[i], b = L[(i + 1) % L.length], ay = (a.Y / K - y0) / q, by = (b.Y / K - y0) / q, ax = (a.X / K - x0) / q, bx = (b.X / K - x0) / q, m0 = Math.max(0, Math.ceil(Math.min(ay, by) - 0.5)), m1 = Math.min(h - 1, Math.ceil(Math.max(ay, by) - 0.5) - 1); for (let j = m0; j <= m1; j++) rows[j].push(ax + (j + 0.5 - ay) / (by - ay) * (bx - ax)); }
    rows.forEach((r, j) => { r.sort((a, b) => a - b); for (let k = 0; k + 1 < r.length; k += 2) for (let i = Math.max(0, Math.ceil(r[k] - 0.5)); i + 0.5 < r[k + 1] && i < w; i++) D[j * w + i] = 1e9; });
    /* Abstand zum Rand, genau gerechnet in der Nähe jeder Kante */
    const reach = hi + q; for (const L of P) for (let i = 0; i < L.length; i++) { const ax = L[i].X / K, ay = L[i].Y / K, b = L[(i + 1) % L.length], ux = b.X / K - ax, uy = b.Y / K - ay, ll = ux * ux + uy * uy || 1; const i0 = Math.max(0, Math.floor((Math.min(ax, ax + ux) - reach - x0) / q)), i1 = Math.min(w - 1, Math.ceil((Math.max(ax, ax + ux) + reach - x0) / q)), j0 = Math.max(0, Math.floor((Math.min(ay, ay + uy) - reach - y0) / q)), j1 = Math.min(h - 1, Math.ceil((Math.max(ay, ay + uy) + reach - y0) / q)); for (let j = j0; j <= j1; j++) for (let k = i0; k <= i1; k++) { const o = j * w + k; if (!D[o]) continue; const px = x0 + (k + 0.5) * q - ax, py = y0 + (j + 0.5) * q - ay, t = clamp((px * ux + py * uy) / ll, 0, 1), v = Math.hypot(px - ux * t, py - uy * t); if (v < D[o]) D[o] = v; } }
    const steps = 14, room = params.gap; let count = 0;
    for (let k = 0; k <= steps; k++) {
      const r = hi * Math.pow(lo / hi, k / steps), cand = []; for (let o = 0; o < D.length; o++) if (D[o] >= r) cand.push(o); for (let i = cand.length - 1; i > 0; i--) { const j = Math.floor(R() * (i + 1)), t = cand[i]; cand[i] = cand[j]; cand[j] = t; }
      let put = 0; const most = k < 3 ? Math.max(2, cand.length * q * q / (r * r * 9)) : Infinity; /* große Kreise sparsam, sonst sieht es aus wie Eierkarton */
      for (const o of cand) {
        if (D[o] < r) continue; if (++put > most) break; if (++count > 8000) throw new Error(say(MANY, ctx)); const rr = Math.min(D[o], hi), cx = x0 + (o % w + 0.5) * q, cy = y0 + (Math.floor(o / w) + 0.5) * q, base = s.fill || s.stroke || '#444444', c = params.colors === 'party' ? PARTY[Math.floor(R() * PARTY.length)] : params.colors === 'two' ? mix(base, params.second, R()) : tone(base, (R() - 0.45) * 0.55), v = Math.max(rr - room / 2, rr * 0.3);
        out.push({ path: `M${N(cx - v)} ${N(cy)}a${N(v)} ${N(v)} 0 1 0 ${N(2 * v)} 0a${N(v)} ${N(v)} 0 1 0 ${N(-2 * v)} 0Z`, fill: params.rings ? null : c, stroke: params.rings ? c : null, strokeWidth: params.rings ? Math.max(0.4, v * 0.14) : 0, opacity: s.opacity });
        const a = rr + hi, i0 = Math.max(0, Math.floor((cx - a - x0) / q)), i1 = Math.min(w - 1, Math.ceil((cx + a - x0) / q)), j0 = Math.max(0, Math.floor((cy - a - y0) / q)), j1 = Math.min(h - 1, Math.ceil((cy + a - y0) / q)); for (let j = j0; j <= j1; j++) for (let i = i0; i <= i1; i++) { const e = j * w + i; if (D[e]) { const t = Math.hypot(x0 + (i + 0.5) * q - cx, y0 + (j + 0.5) * q - cy) - rr; if (t < D[e]) D[e] = Math.max(0, t); } }
      }
    }
  }
  return { shapes: out };
}

/* ---------- Wellenlinien: Streifen, die dicker und dünner werden ---------- */
function waves({ shapes, bounds: b, params, seed }, ctx) {
  const R = dice(seed), z = params.gap, far = Math.hypot(b.width, b.height), cx = b.x + b.width / 2, cy = b.y + b.height / 2, L = [], ph = R() * TAU, ph2 = R() * TAU, amp = params.wave / 100 * z * 3.2, wl = params.length, thin = params.thin / 100; if (far / z > 900) throw new Error(say(MANY, ctx));
  if (params.mode === 'rings') {
    const ox = cx + (R() - 0.5) * b.width * 0.5, oy = cy + (R() - 0.5) * b.height * 0.5, m = Math.ceil((far * 0.8) / z);
    for (let i = 0; i < m; i++) { const A = [], B = [], r = (i + 0.5) * z, n = clamp(Math.round(r * 1.6), 40, 720); for (let k = 0; k < n; k++) { const a = k / n * TAU, wob = amp * 0.55 * Math.min(1, r / (z * 4)) * (Math.sin(a * 3 + ph) + 0.6 * Math.sin(a * 5 + ph2 + r / wl)), t = z * lerp(0.5, lerp(0.12, 0.88, 0.5 + 0.5 * Math.sin(a * 2 + r / wl * 2 + ph)), thin) / 2; A.push([ox + Math.cos(a) * (r + wob + t), oy + Math.sin(a) * (r + wob + t)]); const q = Math.max(0.01, r + wob - t); B.push([ox + Math.cos(a) * q, oy + Math.sin(a) * q]); } const o = ip(A), n2 = ip(B); if (!C.Clipper.Orientation(o)) o.reverse(); if (C.Clipper.Orientation(n2)) n2.reverse(); L.push([o, n2]); }
  } else {
    const a = params.angle * Math.PI / 180, ca = Math.cos(a), sa = -Math.sin(a), m = Math.ceil((far / 2 + amp * 2) / z), step = clamp(Math.min(z, wl / 16), far / 1500, far / 40);
    for (let i = -m; i <= m; i++) { const A = [], B = []; for (let u = -far / 2 - step; u <= far / 2 + step; u += step) { const v = i * z, wob = amp * (Math.sin(u / wl * TAU + ph + v / wl * 1.3) + 0.45 * Math.sin(u / wl * TAU * 0.47 + ph2 - v / wl * 2.1)), t = z * lerp(0.5, lerp(0.12, 0.88, 0.5 + 0.5 * Math.sin(u / wl * TAU * 0.8 + v / wl * 2.6 + ph2)), thin) / 2, P = q => [cx + u * ca - q * sa, cy + u * sa + q * ca]; A.push(P(v + wob - t)); B.unshift(P(v + wob + t)); } const o = ip([...A, ...B]); if (!C.Clipper.Orientation(o)) o.reverse(); L.push([o]); }
  }
  const out = []; for (const { s, P } of areas(shapes, ctx)) { if (!P.length) { out.push(s); continue; } const c = s.fill || s.stroke || '#222222'; if (params.ground) out.push({ path: d(P), fill: tone(c, 0.72), stroke: null, strokeWidth: 0, opacity: s.opacity }); for (const S of L) { const I = cut(S, P); if (I.length) out.push({ path: I.map(q => d(q)).join(''), fill: c, stroke: null, strokeWidth: 0, opacity: s.opacity }); } }
  return { shapes: out };
}

const GAP = (v, max = 20) => ({ id: 'gap', name: T('Spalt zwischen den Teilen', 'Gap between pieces', 'Espace entre les pièces', 'Spazio tra i pezzi', 'Razmak između dijelova'), unit: 'pt', min: 0, max, step: 0.1, default: v }), VARY = v => ({ id: 'vary', name: T('Farben abwechseln', 'Vary colors', 'Varier les couleurs', 'Variare i colori', 'Mijenjaj boje'), unit: '%', min: 0, max: 150, default: v });
const SECOND = c => ({ id: 'second', name: T('Zweite Farbe', 'Second color', 'Deuxième couleur', 'Secondo colore', 'Druga boja'), type: 'color', default: c }), ANGLE = (id, n, v, max) => ({ id, name: n, unit: '°', min: 0, max, default: v });
yugoart.plugin({
  api: 1, id: 'yugoart.effekte', name: T('Freude-Effekte', 'Joyful Effects', 'Effets joyeux', 'Effetti allegri', 'Veseli efekti'), version: '1.0', author: 'YugoArt', license: 'Apache-2.0, Clipper: BSL-1.0',
  description: T('Fünf Effekte für Formen und Text: Puzzle (auch als Schnittlinien für den Laser), Scherben, Facetten, Kreise, Wellenlinien.', 'Five effects for shapes and text: jigsaw (also as cut lines for a laser), shards, facets, circles, wavy lines.', 'Cinq effets pour formes et textes : puzzle (aussi en lignes de coupe pour le laser), éclats, facettes, cercles, lignes ondulées.', 'Cinque effetti per forme e testo: puzzle (anche come linee di taglio per il laser), schegge, faccette, cerchi, linee ondulate.', 'Pet efekata za oblike i tekst: slagalica (i kao linije reza za laser), krhotine, brušene plohe, krugovi, valovite linije.'),
  effects: [
    { id: 'puzzle', name: T('Puzzle', 'Jigsaw puzzle', 'Puzzle', 'Puzzle', 'Slagalica'), run: puzzle, params: [{ id: 'mode', name: T('Ergebnis', 'Result', 'Résultat', 'Risultato', 'Rezultat'), type: 'select', default: 'pieces', options: [{ id: 'pieces', name: T('Einzelne Teile', 'Separate pieces', 'Pièces séparées', 'Pezzi separati', 'Pojedinačni dijelovi') }, { id: 'lines', name: T('Schnittlinien für den Laser', 'Cut lines for a laser', 'Lignes de coupe pour le laser', 'Linee di taglio per il laser', 'Linije reza za laser') }] }, { id: 'size', name: T('Größe der Teile', 'Piece size', 'Taille des pièces', 'Dimensione dei pezzi', 'Veličina dijelova'), unit: 'pt', min: 10, max: 300, default: 60 }, { id: 'knob', name: T('Größe der Nasen', 'Tab size', 'Taille des tenons', 'Dimensione delle linguette', 'Veličina jezičaka'), unit: '%', min: 50, max: 140, default: 100 }, GAP(0.8, 10), VARY(35), { id: 'line', name: T('Farbe der Schnittlinien', 'Cut line color', 'Couleur des lignes de coupe', 'Colore delle linee di taglio', 'Boja linija reza'), type: 'color', default: '#ff0000' }, { id: 'width', name: T('Dicke der Schnittlinien', 'Cut line width', 'Épaisseur des lignes de coupe', 'Spessore delle linee di taglio', 'Debljina linija reza'), unit: 'pt', min: 0.05, max: 5, step: 0.05, default: 0.25 }, { id: 'keep', name: T('Füllung unter den Schnittlinien behalten', 'Keep the fill under the cut lines', 'Garder le remplissage sous les lignes', 'Mantieni il riempimento sotto le linee', 'Zadrži ispunu ispod linija'), type: 'checkbox', default: false }] },
    { id: 'shards', name: T('Scherben', 'Shards', 'Éclats', 'Schegge', 'Krhotine'), run: shards, params: [{ id: 'mode', name: T('Bruch', 'Break', 'Cassure', 'Rottura', 'Lom'), type: 'select', default: 'hit', options: [{ id: 'hit', name: T('Einschlag an einem Punkt', 'Hit at one point', 'Impact en un point', 'Impatto in un punto', 'Udar u jednu tačku') }, { id: 'even', name: T('Gleichmäßig, wie ein Mosaik', 'Even, like a mosaic', 'Régulier, comme une mosaïque', 'Uniforme, come un mosaico', 'Ravnomjerno, kao mozaik') }] }, { id: 'count', name: T('Anzahl der Scherben', 'Number of shards', 'Nombre d’éclats', 'Numero di schegge', 'Broj krhotina'), min: 5, max: 500, default: 80 }, { id: 'boom', name: T('Auseinanderfliegen', 'Fly apart', 'Éclatement', 'Dispersione', 'Razlijetanje'), unit: '%', min: 0, max: 200, default: 25 }, { id: 'spin', name: T('Verdrehen', 'Twist', 'Rotation', 'Rotazione', 'Zakretanje'), unit: '°', min: 0, max: 180, default: 12 }, GAP(0.6), VARY(45), { id: 'cx', name: T('Einschlag waagerecht', 'Hit, horizontal', 'Impact, horizontal', 'Impatto, orizzontale', 'Udar vodoravno'), unit: '%', min: 0, max: 100, default: 50 }, { id: 'cy', name: T('Einschlag senkrecht', 'Hit, vertical', 'Impact, vertical', 'Impatto, verticale', 'Udar uspravno'), unit: '%', min: 0, max: 100, default: 50 }] },
    { id: 'facets', name: T('Facetten', 'Facets', 'Facettes', 'Faccette', 'Brušene plohe'), run: facets, params: [{ id: 'size', name: T('Größe der Facetten', 'Facet size', 'Taille des facettes', 'Dimensione delle faccette', 'Veličina ploha'), unit: 'pt', min: 4, max: 200, default: 28 }, { id: 'contrast', name: T('Licht und Schatten', 'Light and shadow', 'Lumière et ombre', 'Luce e ombra', 'Svjetlo i sjena'), unit: '%', min: 0, max: 200, default: 100 }, ANGLE('light', T('Licht aus Richtung', 'Light from', 'Lumière depuis', 'Luce da', 'Svjetlo iz smjera'), 125, 360), { id: 'two', name: T('Verlauf zur zweiten Farbe', 'Blend to the second color', 'Dégradé vers la deuxième couleur', 'Sfumatura al secondo colore', 'Preliv u drugu boju'), type: 'checkbox', default: false }, SECOND('#7a3cff'), { id: 'edges', name: T('Kanten zeigen', 'Show edges', 'Montrer les arêtes', 'Mostra gli spigoli', 'Prikaži ivice'), type: 'checkbox', default: false }] },
    { id: 'dots', name: T('Kreise', 'Circles', 'Cercles', 'Cerchi', 'Krugovi'), run: dots, params: [{ id: 'max', name: T('Größter Kreis', 'Largest circle', 'Plus grand cercle', 'Cerchio più grande', 'Najveći krug'), unit: 'pt', min: 2, max: 200, default: 30 }, { id: 'min', name: T('Kleinster Kreis', 'Smallest circle', 'Plus petit cercle', 'Cerchio più piccolo', 'Najmanji krug'), unit: 'pt', min: 1, max: 50, step: 0.5, default: 3 }, { id: 'gap', name: T('Abstand', 'Spacing', 'Espacement', 'Spaziatura', 'Razmak'), unit: 'pt', min: 0, max: 10, step: 0.1, default: 0.8 }, { id: 'colors', name: T('Farben', 'Colors', 'Couleurs', 'Colori', 'Boje'), type: 'select', default: 'own', options: [{ id: 'own', name: T('Farbe der Form', 'Color of the shape', 'Couleur de la forme', 'Colore della forma', 'Boja oblika') }, { id: 'two', name: T('Zwischen zwei Farben', 'Between two colors', 'Entre deux couleurs', 'Tra due colori', 'Između dvije boje') }, { id: 'party', name: T('Bunt', 'Multicolored', 'Multicolore', 'Multicolore', 'Šareno') }] }, SECOND('#ffb52e'), { id: 'rings', name: T('Nur Ringe', 'Rings only', 'Anneaux seulement', 'Solo anelli', 'Samo prstenovi'), type: 'checkbox', default: false }] },
    { id: 'waves', name: T('Wellenlinien', 'Wavy lines', 'Lignes ondulées', 'Linee ondulate', 'Valovite linije'), run: waves, params: [{ id: 'mode', name: T('Art', 'Type', 'Type', 'Tipo', 'Vrsta'), type: 'select', default: 'waves', options: [{ id: 'waves', name: T('Wellen', 'Waves', 'Vagues', 'Onde', 'Valovi') }, { id: 'rings', name: T('Ringe, wie Holz oder Wasser', 'Rings, like wood or water', 'Anneaux, comme le bois ou l’eau', 'Anelli, come legno o acqua', 'Prstenovi, kao drvo ili voda') }] }, { id: 'gap', name: T('Abstand der Linien', 'Line spacing', 'Espacement des lignes', 'Distanza tra le linee', 'Razmak linija'), unit: 'pt', min: 1, max: 60, step: 0.5, default: 7 }, { id: 'wave', name: T('Höhe der Wellen', 'Wave height', 'Hauteur des vagues', 'Altezza delle onde', 'Visina valova'), unit: '%', min: 0, max: 200, default: 60 }, { id: 'length', name: T('Länge der Wellen', 'Wave length', 'Longueur des vagues', 'Lunghezza delle onde', 'Dužina valova'), unit: 'pt', min: 10, max: 600, default: 130 }, { id: 'thin', name: T('Dick und dünn', 'Thick and thin', 'Pleins et déliés', 'Spesso e sottile', 'Debelo i tanko'), unit: '%', min: 0, max: 100, default: 80 }, ANGLE('angle', T('Winkel', 'Angle', 'Angle', 'Angolo', 'Ugao'), 0, 180), { id: 'ground', name: T('Heller Grund darunter', 'Light ground below', 'Fond clair dessous', 'Fondo chiaro sotto', 'Svijetla podloga ispod'), type: 'checkbox', default: false }] }
  ]
});
