'use strict';
/* Animation: Schlüsselbilder je Objekt, dazwischen wird gerechnet.
   it.an = { k: [{ t, s, e, turn }], i, o, sm, p, dr }
     k   Schlüsselbilder: t Sekunde, s vollständiger Zustand des Objekts, e Übergang zum nächsten (Name oder eigene Kurve, siehe anEase), turn zusätzliche ganze Drehungen bis dahin
     i,o sichtbar von, bis        sm runde Bahn durch die Schlüsselbilder
     p   Bahn { sub, a, b, or, e }: das Objekt fährt von Sekunde a bis b einer Linie entlang
     dr  { a, b }: die Linien entstehen von Sekunde a bis b
   doc.anim = { d Länge, f Bilder je Sekunde, l wiederholen, t Zeiger }
   Was im Dokument steht, ist immer der Zustand am Zeiger. Darum arbeiten alle Werkzeuge und Exporte unverändert. */
const ANM = { open: false, auto: true, whole: false, key: null, play: null, base: new Map(), seg: new WeakMap(), busy: false };
const ANEASE = {
  lin: ['Gleichmäßig', u => u], io: ['Weich', u => u * u * (3 - 2 * u)], in: ['Langsam beginnen', u => u * u * u], out: ['Langsam enden', u => 1 - (1 - u) ** 3],
  back: ['Überschwingen', u => 1 + 2.70158 * (u - 1) ** 3 + 1.70158 * (u - 1) ** 2], bounce: ['Aufprallen', u => { const n = 7.5625, d = 2.75; return u < 1 / d ? n * u * u : u < 2 / d ? n * (u -= 1.5 / d) * u + .75 : u < 2.5 / d ? n * (u -= 2.25 / d) * u + .9375 : n * (u -= 2.625 / d) * u + .984375; }],
  feder: ['Federn', u => u <= 0 ? 0 : u >= 1 ? 1 : 2 ** (-10 * u) * Math.sin((u * 10 - .75) * 2 * Math.PI / 3) + 1], halt: ['Springen (ohne Übergang)', u => u < 1 ? 0 : 1]
};
/* Übergang als Funktion. e ist ein Name aus ANEASE oder eine eigene Kurve: kubische Bézier-Stücke von (0,0) nach (1,1) als flache Zahlenliste
   c1, c2, Punkt, c1, c2, Punkt, … c1, c2 (Länge 6n-2), x Zeit, y Weg. Mit einem Stück ist das dasselbe wie cubic-bezier in CSS */
const ANBEZ = new WeakMap();
function anEOk(e) { if (!Array.isArray(e)) return typeof e === 'string' && Object.hasOwn(ANEASE, e) ? e : 'io'; if (e.length < 4 || e.length > 118 || (e.length + 2) % 6 || !e.every(v => typeof v === 'number' && isFinite(v))) return 'io'; const r = e.map((v, i) => +clamp(v, i % 2 ? -5 : 0, i % 2 ? 6 : 1).toFixed(4)); let x = 0; for (let i = 4; i < r.length; i += 6) x = r[i] = Math.max(x, r[i]); for (let i = 0; i < r.length; i += 6) { const a = i ? r[i - 2] : 0, b = i + 4 < r.length ? r[i + 4] : 1; r[i] = clamp(r[i], a, b); r[i + 2] = clamp(r[i + 2], a, b); } return r; }
function anEase(e) {
  if (!Array.isArray(e)) return (Object.hasOwn(ANEASE, e || 'io') ? ANEASE[e || 'io'] : ANEASE.io)[1]; let f = ANBEZ.get(e); if (f) return f; const q = anEOk(e); if (!Array.isArray(q)) f = ANEASE.io[1]; else { const a = [0, 0, ...q, 1, 1], B = (p, t) => { const u = 1 - t; return u * u * u * a[p] + 3 * u * u * t * a[p + 2] + 3 * u * t * t * a[p + 4] + t * t * t * a[p + 6]; }; f = u => { if (u <= 0) return 0; if (u >= 1) return 1; let i = 0; while (i + 12 < a.length && a[i + 6] <= u) i += 6; let lo = 0, hi = 1; for (let n = 0; n < 34; n++) { const m = (lo + hi) / 2; B(i, m) < u ? lo = m : hi = m; } return B(i + 1, (lo + hi) / 2); }; } ANBEZ.set(e, f); return f;
}
const anDef = () => ({ d: 5, f: 25, l: true, t: 0 }), anT = () => doc.anim?.t || 0, anSnap = t => Math.round(t * (doc.anim?.f || 25)) / (doc.anim?.f || 25);
const ANFIX = ['id', 'an', 'name', 'lock', 'hide', 'ac'], anState = it => { const o = {}; for (const k in it) if (!ANFIX.includes(k)) o[k] = it[k]; return anOhne(clone(o)); };
/* Kennungen der Teile zählen beim Vergleichen nicht */
const anNorm = it => { if (it.d3) { const p = anMid(it); return { ...it, asset: '', w: 0, h: 0, m: [...it.m.slice(0, 4), p.x, p.y], d3: { ...it.d3, bx: 0, z: 0 } }; } return it.items ? { ...it, items: it.items.map(anNorm) } : it; };
const anJs = it => JSON.stringify(anNorm(it), (k, v) => k === 'id' || k === 'an' || k === 'ac' || k === 'name' || k === 'lock' || k === 'hide' || k === 'ub' || k === 'vid' ? undefined : typeof v === 'number' ? +v.toFixed(4) : v);
const anOff = (it, t = anT()) => !!it.an && (it.an.i !== undefined && t < it.an.i - 1e-6 || it.an.o !== undefined && t > it.an.o + 1e-6);
const anTop = () => doc.layers.flatMap(l => l.items), anAny = () => !!camOf() || toList().length > 0 || doc.layers.some(l => l.items.some(i => i.an)) || fluAny();

/* ---------- Zwischen zwei Zuständen rechnen ---------- */
/* Vergleichbare Punkte eines Objekts, daraus ergibt sich, wie es bewegt, gedreht und skaliert wurde */
function anPts(it) {
  const c3 = (w, h) => [[0, 0], [w, 0], [0, h]].map(([x, y]) => ap(it.m, x, y));
  if (it.d3) { const p = ap(it.m, -(it.d3.bx?.[0] || 0), it.d3.bx?.[1] || 0), e = 100; return [p, { x: p.x + it.m[0] * e, y: p.y + it.m[1] * e }, { x: p.x + it.m[2] * e, y: p.y + it.m[3] * e }]; }
  switch (it.type) {
    case 'path': { const r = [], n = it.subs.reduce((s, q) => s + q.pts.length, 0), st = Math.max(1, Math.floor(n / 300)); let i = 0; for (const s of it.subs) for (const p of s.pts) if (!(i++ % st)) r.push({ x: p.x, y: p.y }, { x: p.x + p.ox, y: p.y + p.oy }); r.n = it.subs.map(s => s.pts.length).join(); return r; }
    case 'rect': case 'ellipse': case 'shape': case 'image': return c3(it.w, it.h);
    case 'poly': return c3(it.r, it.r); case 'text': return c3(it.size || 10, it.size || 10); case 'sym': return c3(50, 50); case 'conn': return [];
  }
  if (it.items) { const r = []; let n = ''; for (const c of [...it.items, ...(it.clip ? [it.clip] : [])]) { const q = anPts(c); if (!q) return null; r.push(...q); n += '|' + c.type + (q.n || q.length); } r.n = n; return r; } return null;
}
const anMid = it => { if (it.d3) return anPts(it)[0]; const b = bounds(it); return b ? { x: b.x + b.w / 2, y: b.y + b.h / 2 } : { x: 0, y: 0 }; };
/* Matrix, die A am besten auf B abbildet: erst beliebig, wenn das nicht passt nur Drehen und gleichmäßiges Skalieren */
function anFit(A, B) {
  const I = [1, 0, 0, 1, 0, 0]; if (A.type === 'conn') return I; let P1 = anPts(A), P2 = anPts(B);
  if (!P1 || !P2 || P1.length !== P2.length || P1.n !== P2.n || !P1.length) { const a = bounds(A), b = bounds(B); if (!a || !b) return I; const s = a.w > .01 && b.w > .01 ? b.w / a.w : 1, t = a.h > .01 && b.h > .01 ? b.h / a.h : 1; return mul(mT(b.x + b.w / 2, b.y + b.h / 2), mul([s, 0, 0, t, 0, 0], mT(-a.x - a.w / 2, -a.y - a.h / 2))); }
  const n = P1.length, av = (L, k) => L.reduce((s, p) => s + p[k], 0) / n, ax = av(P1, 'x'), ay = av(P1, 'y'), bx = av(P2, 'x'), by = av(P2, 'y'); let xx = 0, xy = 0, yy = 0, ux = 0, uy = 0, vx = 0, vy = 0;
  for (let i = 0; i < n; i++) { const x = P1[i].x - ax, y = P1[i].y - ay, u = P2[i].x - bx, v = P2[i].y - by; xx += x * x; xy += x * y; yy += y * y; ux += u * x; uy += u * y; vx += v * x; vy += v * y; }
  const fin = L => mul(mT(bx, by), mul([...L, 0, 0], mT(-ax, -ay))), size = Math.sqrt((xx + yy) / n), err = m => Math.sqrt(P1.reduce((s, p, i) => { const q = ap(m, p.x, p.y); return s + (q.x - P2[i].x) ** 2 + (q.y - P2[i].y) ** 2; }, 0) / n); if (size < 1e-6) return fin([1, 0, 0, 1]);
  const d = xx * yy - xy * xy; if (d > 1e-7 * (xx + yy) ** 2) { const m = fin([(ux * yy - uy * xy) / d, (vx * yy - vy * xy) / d, (uy * xx - ux * xy) / d, (vy * xx - vx * xy) / d]); if (err(m) < .02 * size * Math.max(1, mScale(m)) && Math.abs(m[0] * m[3] - m[1] * m[2]) > 1e-9) return m; }
  const c = (ux + vy) / (xx + yy), s = (vx - uy) / (xx + yy); return c * c + s * s > 1e-9 ? fin([c, s, -s, c]) : fin([1, 0, 0, 1]);
}
/* Drehung und Streckung getrennt, damit sich ein gedrehtes Objekt unterwegs nicht verkleinert */
function anSplit(m) { const [a, b, c, d] = m, n = Math.hypot(a, b, c, d), x = a + d, y = b - c; let w = a * d - b * c < 0 && Math.hypot(x, y) < .05 * n ? 0 : Math.atan2(y, x); if (w < -Math.PI + 1e-6) w = Math.PI; const C = Math.cos(w), S1 = Math.sin(w); return { w, p: [C * a + S1 * b, -S1 * a + C * b, C * c + S1 * d, -S1 * c + C * d] }; }
const ANINT = new Set(['n', 'seed', 'cyc', 'steps', 'cols', 'cut']), ANPOS = new Set(['x', 'y', 'ix', 'iy', 'ox', 'oy', 'dx', 'dy', 'm']), anHex = v => typeof v === 'string' && /^#[0-9a-f]{6}$/i.test(v);
/* Effekt, der erst später dazukommt: aus dem Nichts wachsen lassen */
const ANZERO = { shadow: { alpha: 0 }, inshadow: { alpha: 0 }, glow: { alpha: 0 }, bevel: { amt: 0 }, blur: { blur: 0 }, bend: { amt: 0 }, env: { amt: 0 }, expand: { d: 0 }, extrude: { dx: 0, dy: 0 }, trans: { a0: 100, a1: 100 } };
/* Was sich nicht umrechnen lässt (anderes Muster, anderes Bild, andere Art des Verlaufs), wird überblendet: gerechnet werden zwei Fassungen, eine mit den Angaben von a (ANS.s = 0) und eine mit denen von b. ANS.f meldet, dass es nötig ist. anMix legt die zweite Fassung als ub = { it, u Anteil, v zuerst } an das Objekt, renderItem mischt beide */
const ANS = { s: 0, f: false }, anLeer = v => !v || Array.isArray(v) && !v.length, anWahl = (a, b, key) => { if (!(anLeer(a) && anLeer(b)) && !['id', 'name', 'lock', 'an'].includes(key)) ANS.f = true; return clone2(ANS.s ? b : a); };
/* Fassungen zusammenhalten, wenn danach noch etwas mit dem Objekt geschieht */
const anBeide = (r, f) => { const U = r.ub; if (!U) return f(r); delete r.ub; r = f(r); return { ...r, ub: { ...U, it: f(U.it) } }; }, anOhne = s => { delete s.ub; s.items?.forEach?.(anOhne); if (s.clip) anOhne(s.clip); return s; };
/* Zwei Listen nach ihrer Art zuordnen, ohne die Reihenfolge zu ändern */
function anPaare(a, b, k) { const r = []; let i = 0, j = 0; while (i < a.length || j < b.length) { if (i < a.length && j < b.length && a[i][k] === b[j][k]) r.push([a[i++], b[j++]]); else if (j < b.length && (i >= a.length || b.slice(j).some(q => q[k] === a[i][k]))) r.push([null, b[j++]]); else r.push([a[i++], null]); } return r; }
const ANGRAD = new Set(['linear', 'log', 'radial', 'cone', 'rect', 'contour', 'ell', 'star', 'bars', 'ripple', 'waves', 'satin', 'folds']), ANZART = new Set(['solid', 'linear', 'log', 'radial', 'basic', 'fluid', 'gen', 'dither', 'bild', 'ell', 'bars', 'ripple', 'waves', 'satin', 'folds']);
/* Dieselbe Füllung oder Kontur, aber ganz durchsichtig. null: dafür gibt es keine Deckkraft */
const anNull = q => !ANZART.has(q.t) ? null : q.stops ? { ...clone(q), on: true, stops: q.stops.map(s => ({ ...s, a: 0 })) } : { ...clone(q), on: true, alpha: 0 };
const anStops = (a, n) => { const s = a.stops.map(q => ({ ...q })).sort((x, y) => x.o - y.o), O = n.map(q => q.o), r = [...s]; for (const o of O) if (!r.some(q => Math.abs(q.o - o) < 1e-4)) { const c = colAt(s, o); r.push({ ...s[0], o, c: c.c, a: c.a }); } return r.sort((x, y) => x.o - y.o); };
function anAttr(p, q, u) {
  if (!p || !q || !p.on !== !q.on) { const z = p && (!q || p.on) ? p : q, n = z === p ? q : p; if (n && !n.on && !z.on) return clone(z); if (!z.on) return clone(z); const o = anNull(z); if (!o) { ANS.f = true; return (ANS.s ? q : p) ? clone(ANS.s ? q : p) : null; } return z === p ? anAttr(p, o, u) : anAttr(o, q, u); }
  if (p.t !== q.t) { const voll = z => z.t === 'solid' ? z.alpha === 1 : z.stops.every(s => s.a === 1), wie = (z, g) => { const { color, alpha, ...r } = clone(g); return { ...r, stops: g.stops.map(s => ({ ...s, c: z.color, a: z.alpha ?? 1 })) }; }, geht = (z, g) => z.t === 'solid' && ANGRAD.has(g.t) && (ANZART.has(g.t) || voll(z) && voll(g)); if (geht(p, q)) return anAttr(wie(p, q), q, u); if (geht(q, p)) return anAttr(p, wie(q, p), u); return anWahl(p, q); }
  if (p.stops && q.stops && p.stops.length !== q.stops.length) { p = { ...p, stops: anStops(p, q.stops) }; q = { ...q, stops: anStops(q, p.stops) }; } return anRaw(p, q, u);
}
function anEff(p, q, u) { const aus = z => !z || z.off; if (aus(p) && aus(q)) return clone(p || q); if (aus(p) || aus(q)) { const z = aus(p) ? q : p, n = ANZERO[z.t] && { ...clone(z), ...ANZERO[z.t] }; if (!n) { ANS.f = true; const w = ANS.s ? q : p; return w ? clone(w) : null; } return aus(p) ? anRaw(n, q, u) : anRaw(p, n, u); } return anRaw(p, q, u); }
function anList(a, b, u, key) {
  if (key === 'fx') return anPaare(a, b, 't').map(([p, q]) => anEff(p, q, u)).filter(Boolean); if (key === 'attrs') return anPaare(a, b, 'k').map(([p, q]) => anAttr(p, q, u)).filter(Boolean);
  if (key === 'subs' && (a.length !== b.length || a.some((s, i) => s.pts.length !== b[i].pts.length || s.closed !== b[i].closed))) { const [p, q] = evenPts(a, b); return p.map((s, i) => ({ closed: s.closed && q[i].closed, pts: s.pts.map((v, j) => anRaw(v, q[i].pts[j], u)) })); }
  if (key === 'items') return a.length === b.length ? a.map((c, i) => anMix(c, b[i], u)) : anWahl(a, b);
  return a.length === b.length ? a.map((v, i) => anRaw(v, b[i], u, key)) : anWahl(a, b);
}
/* Strichelung: gleich viele Zahlen lassen sich umrechnen */
function anDash(a, b, u) { const f = s => (s.match(/[\d.]+/g) || []).map(Number), p = f(a), q = f(b); return p.length && p.length === q.length ? p.map((v, i) => n3(Math.max(0, lerp(v, q[i], u)))).join(' ') : anWahl(a, b); }
/* Was gilt, wenn ein Schlüsselbild den Wert nicht hat */
const ANDEF = { fo: 1, bs: [0, 0, 255, 0], bu: [0, 0, 255, 0] };
function anRaw(a, b, u, key) {
  if (a === b) return a; if (typeof a === 'number' && typeof b === 'number') { if (key === 's' && (a === 0 || a === 1) && (b === 0 || b === 1)) return u < .5 ? a : b; if (ANINT.has(key)) return anWahl(a, b); const v = lerp(a, b, u); if (key === 'op' || key === 'fo' || key === 'alpha' && a <= 1 && b <= 1 || key === 'o') return clamp(v, 0, 1); return a >= 0 && b >= 0 && !ANPOS.has(key) ? Math.max(0, v) : v; }
  if (key === 'id') return a; if (anHex(a) && anHex(b)) return mix(a, b, clamp(u, 0, 1)); if (key === 'dash' && typeof a === 'string' && typeof b === 'string') return anDash(a, b, u); if (!a || !b || typeof a !== 'object' || typeof b !== 'object' || Array.isArray(a) !== Array.isArray(b)) return anWahl(a, b, key);
  if (Array.isArray(a)) return anList(a, b, u, key); const r = {}; for (const k of new Set([...Object.keys(a), ...Object.keys(b)])) { if (k === 'ub') continue; if (k === 'clip' && a[k] && b[k]) { r[k] = anMix(a[k], b[k], u); continue; } if (ANDEF[k] && typeof (a[k] ?? b[k]) === typeof ANDEF[k] && k in a !== k in b) { const q = anRaw(a[k] ?? ANDEF[k], b[k] ?? ANDEF[k], u, k); if (k !== 'fo' || q < .9995) r[k] = q; continue; } const v = k === 'op' && (a[k] ?? 1) === (b[k] ?? 1) ? a[k] ?? b[k] : k === 'attrs' || k === 'fx' ? anRaw(a[k] || [], b[k] || [], u, k) : k in a && k in b ? anRaw(a[k], b[k], u, k) : anWahl(a[k], b[k], k); if (v !== undefined) r[k] = v; } return r;
}
const clone2 = v => v === undefined || v === null || typeof v !== 'object' ? v : clone(v);
/* Lage der 3D-Körper: Ort, Drehung, Größe getrennt */
function anMat4(a, b, u) { const H = window.D3L?.T || (typeof D3L !== 'undefined' && D3L?.T); if (!H) return a.map((v, i) => lerp(v, b[i], u)); const D1 = m => { const p = new H.Vector3(), q = new H.Quaternion(), s = new H.Vector3(); new H.Matrix4().fromArray(m).decompose(p, q, s); return { p, q, s }; }, A = D1(a), B = D1(b); return new H.Matrix4().compose(A.p.lerp(B.p, u), A.q.slerp(B.q, u), A.s.lerp(B.s, u)).toArray(); }
function anMix3(A, B, u, seg, at) {
  const r = anRaw({ ...A, d3: 0, m: 0, asset: '', w: 0, h: 0 }, { ...B, d3: 0, m: 0, asset: '', w: 0, h: 0 }, u), a = A.d3, b = B.d3, L = anTurnM(seg, u, 0), q = anRaw({ ...a, S: 0, bx: 0 }, { ...b, S: 0, bx: 0 }, u); q.S = a.S.length === b.S.length ? a.S.map((s, i) => { const t = b.S[i], c = s.g.k === t.g.k ? anRaw({ ...s, m: 0 }, { ...t, m: 0 }, u) : anWahl(s, t); c.id = s.id; c.m = anMat4(s.m, t.m, clamp(u, -.2, 1.2)); return c; }) : anWahl(a.S, b.S);
  q.cam.a = a.cam.a + (r3Norm(b.cam.a - a.cam.a) - 360 * (seg.turn || 0)) * u; q.cam.e = a.cam.e + r3Norm(b.cam.e - a.cam.e) * u; r.d3 = q; r.asset = A.asset; r.w = A.w; r.h = A.h; r.neu = 1;
  const l = mul([...L.slice(0, 4), 0, 0], [...A.m.slice(0, 4), 0, 0]); q.bx = [...(a.bx || [0, 0])]; r.m = mul(mT(at.x, at.y), mul(l, mT(q.bx[0], -q.bx[1]))); return r;
}
/* Einmal gerechnete Werte eines Abschnitts aufheben */
function anSeg(A, B, turn) {
  let c = ANM.seg.get(A); if (c && c.B === B && c.f === fontEpoch) { c.turn = turn; return c; } const M = anFit(A, B), p0 = anMid(A), p1 = ap(M, p0.x, p0.y), same = M.every((v, i) => Math.abs(v - [1, 0, 0, 1, 0, 0][i]) < 1e-7);
  c = { B, f: fontEpoch, turn, M, p0, p1, same, ...anSplit(M), B1: A.type === B.type && !A.d3 && !same ? xf(clone(B), inv(M)) : B }; ANM.seg.set(A, c); return c;
}
const anTurnM = (s, u, k = s.turn || 0) => { const w = (s.w + k * 2 * Math.PI) * u, c = Math.cos(w), n = Math.sin(w), p = [1, 0, 0, 1].map((v, i) => lerp(v, s.p[i], u)); return mul([c, n, -n, c, 0, 0], [...p, 0, 0]); };
const anAt = (s, u) => ({ x: lerp(s.p0.x, s.p1.x, u), y: lerp(s.p0.y, s.p1.y, u) });
function anMix(A, B, u, turn = 0, at) {
  const S0 = ANS.s, F0 = ANS.f, w = clamp(u, 0, 1), n = w < .5 ? 0 : 1; try { ANS.s = n; ANS.f = false; const r = anMix1(A, B, u, turn, at); if (ANS.f && w > .001 && w < .999) { ANS.s = 1 - n; r.ub = { it: anMix1(A, B, u, turn, at), u: n ? 1 - w : w, v: n }; } return r; } finally { ANS.s = S0; ANS.f = F0; }
}
function anMix1(A, B, u, turn, at) {
  const s = anSeg(A, B, turn), c = at || anAt(s, u), lage = () => mul(mT(c.x, c.y), mul(anTurnM(s, u), mT(-s.p0.x, -s.p0.y))), ganz = () => { const M = lage(), d = s.M[0] * s.M[3] - s.M[1] * s.M[2], r = anWahl(A, B); r.id = A.id; r.op = lerp(A.op ?? 1, B.op ?? 1, clamp(u, 0, 1)); xf(r, ANS.s ? Math.abs(d) > 1e-9 ? mul(M, inv(s.M)) : LOI : M); if (r.d3) r.neu = 1; return r; }; if (!!A.d3 !== !!B.d3) return ganz(); if (A.d3) return anMix3(A, B, u, s, c);
  let r; if (A.type !== B.type || A.type === 'live' && A.kind !== B.kind || A.type === 'poly' && (A.n !== B.n || A.star !== B.star)) { if (!isLeaf(A) || !isLeaf(B) || A.type === 'image' || B.type === 'image') return ganz(); const z = q => q.type === 'text' ? headOf(q) || q : q; r = { ...lerpItem(A, B, clamp(u, 0, 1)) }; r.attrs = anList(z(A).attrs || [], z(B).attrs || [], u, 'attrs'); r.fx = anList(A.fx || [], B.fx || [], u, 'fx'); for (const k of ['bm', 'mask', 'wo']) { const v = anRaw(A[k], B[k], u, k); if (v !== undefined) r[k] = v; else delete r[k]; } r.id = A.id; if (at) { const q = anMid(r); xf(r, mT(at.x - q.x, at.y - q.y)); } return r; }
  r = anRaw(A, s.B1, u); r = r === A || r === s.B1 ? clone(r) : r; if (s.same && !turn && !at) return r;
  return xf(r, mul(mT(c.x, c.y), mul(anTurnM(s, u), mT(-s.p0.x, -s.p0.y))));
}

/* ---------- Zustand zu einer Zeit ---------- */
const anIdx = (K, t) => { let i = 0; while (i < K.length - 1 && K[i + 1].t <= t + 1e-6) i++; return i; };
function anCurve(K, i, s, u) { const a = i ? anMid(K[i - 1].s) : s.p0, d = K[i + 2] ? anMid(K[i + 2].s) : s.p1, f = k => { const A = s.p0[k], B = s.p1[k], m0 = (B - a[k]) / 2, m1 = (d[k] - A) / 2, v = u * u, w = v * u; return (2 * w - 3 * v + 1) * A + (w - 2 * v + u) * m0 + (3 * v - 2 * w) * B + (w - v) * m1; }; return { x: f('x'), y: f('y') }; }
/* Mitte und Drehung auf der Bahn */
function anRail(an, t) { const p = an.p; if (!p) return null; const T1 = lut(p.sub), u = clamp((t - p.a) / Math.max(1e-6, p.b - p.a), 0, 1), q = atLen(T1, T1.len * clamp(anEase(p.e)(u), 0, 1)); return { x: q.x, y: q.y, a: p.or ? q.a / D2R : 0 }; }
/* Zustand des Objekts zur Zeit t, ohne die festen Felder. null heißt: unverändert */
function anPose(it, t) {
  const an = it.an, K = an.k; let r; if (!K.length) r = anState(it); else { const i = anIdx(K, t), a = K[i], b = K[i + 1]; if (!b || t <= a.t + 1e-6) r = clone(a.s); else { const u = anEase(a.e)((t - a.t) / (b.t - a.t)), s = anSeg(a.s, b.s, a.turn); r = u === 0 && !a.turn ? clone(a.s) : anMix(a.s, b.s, u, a.turn || 0, an.sm && K.length > 2 ? anCurve(K, i, s, u) : undefined); } }
  const R = anRail(an, t); if (R) { const c = anMid(r); xf(r, mul(mT(R.x, R.y), mul(mR(R.a), mT(-c.x, -c.y)))); if (r.d3 && R.a) { r.neu = 1; if (r.ub?.it.d3) r.ub.it.neu = 1; } } if (an.sub) suApply(r, an, t); if (an.dr && t < an.dr.b - 1e-6) r = anBeide(r, q => anTrace(q, clamp((t - an.dr.a) / Math.max(1e-6, an.dr.b - an.dr.a), 0, 1))); return an.tx || an.tz || an.tw ? anBeide(r, q => buPose(q, an, t, it.id)) : r;
}
/* nur die Mitte, für die Bahn auf der Zeichenfläche */
function anCentre(it, t) { const R = anRail(it.an, t); if (R) return R; const K = it.an.k, i = anIdx(K, t), a = K[i], b = K[i + 1]; if (!b || t <= a.t) return anMid(a.s); const s = anSeg(a.s, b.s, a.turn), u = anEase(a.e)((t - a.t) / (b.t - a.t)); return it.an.sm && K.length > 2 ? anCurve(K, i, s, u) : anAt(s, u); }

/* ---------- Linie entsteht ---------- */
function anCut(sub, f) {
  const T1 = lut(sub), g = segs(sub), o = { closed: false, pts: [] }; let left = T1.len * f; if (!g.length) return sub;
  for (const [a, b] of g) { const N = isLine(a, b) ? 1 : 24; let l = 0, p = a, u = 1; for (let i = 1; i <= N; i++) { const q = N === 1 ? b : bez(a, b, i / N), d = Math.hypot(q.x - p.x, q.y - p.y); if (l + d >= left) { u = (i - 1 + (d ? (left - l) / d : 1)) / N; l = left; break; } l += d; p = q; } const A = { ...a }, B = { ...b }; if (o.pts.length) { const z = o.pts[o.pts.length - 1]; z.ox = a.ox; z.oy = a.oy; } else o.pts.push({ ...A, ix: 0, iy: 0 }); if (u < 1) { const h = { closed: false, pts: [A, B] }; splitSeg(h, 0, clamp(u, .0001, .9999)); const z = o.pts[o.pts.length - 1]; z.ox = h.pts[0].ox; z.oy = h.pts[0].oy; o.pts.push({ ...h.pts[1], ox: 0, oy: 0 }); return o; } o.pts.push({ ...B, ox: 0, oy: 0 }); left -= l; if (left <= 1e-9) return o; } return { closed: sub.closed, pts: sub.pts.map(p => ({ ...p })) };
}
function anTrace(it, f) {
  if (it.type === 'group') { it.items = it.items.map(c => anTrace(c, f)); return it; } if (!isLeaf(it) || it.type === 'conn') return f <= 0 ? { ...it, op: 0 } : it; if (it.type === 'image') return { ...it, op: it.op * f };
  const g = clone(it); g.id ||= 'x'; bake(g); const line = g.attrs.filter(a => a.k === 'stroke' && a.on), fill = g.attrs.filter(a => a.k === 'fill' && a.on), col = fill[0] && (fill[0].color || fill[0].stops?.[0]?.c) || '#1c1c1e', b = subsBounds(g.subs), z = clamp((f - .7) / .3, 0, 1), h = clamp(f / .85, 0, 1), own = line.length ? line : [{ ...stroke(col, clamp(Math.min(b?.w || 1, b?.h || 1) / 60, .6, 3), { cap: 'round', join: 'round' }), alpha: 1 - z }], items = [];
  if (fill.length && z > 0) items.push({ ...clone(g), id: 'f', attrs: clone(fill), fx: [], op: z }); if (h > 0) items.push({ ...clone(g), id: 'l', subs: g.subs.map(s => anCut(s, h)), attrs: clone(own), fx: [], op: 1, fo: undefined }); return { type: 'group', id: it.id, items, attrs: [], fx: clone(it.fx || []), op: it.op, bm: it.bm };
}

/* ---------- 3D-Bilder für Zwischenstände ---------- */
const AN3 = new Map(); let an3N = 0;
function an3Img(it, k) {
  const q = it.d3, key = JSON.stringify([q.S, q.cam, q.lt, q.sh, +k.toFixed(2)], (n, v) => n === 'id' ? undefined : typeof v === 'number' ? +v.toFixed(3) : v); let r = AN3.get(key);
  if (!r) { const s = d3Shot(clone(q), k); r = { u: s.c.toDataURL('image/png'), x: s.x, y: s.y, w: s.w, h: s.h, id: 'an3' + (++an3N).toString(36) + uid() }; AN3.set(key, r); an3N++; let sum = 0; for (const v of AN3.values()) sum += v.u.length; while (sum > 1.5e8 && AN3.size > 2) { const [k0, v0] = AN3.entries().next().value; sum -= v0.u.length; AN3.delete(k0); if (!last.includes(v0.id) && ![...past, ...future].some(q => q.includes(v0.id))) delete assets[v0.id]; } }
  assets[r.id] = r.u; const had = q.bx || [0, 0]; it.m = mul(it.m, mT(r.x - had[0], had[1] - r.y)); q.bx = [r.x, r.y]; it.w = r.w; it.h = r.h; it.asset = r.id; delete it.neu; return it;
}
const anHas3 = () => doc.layers.some(l => l.items.some(i => i.an && JSON.stringify(i.an).includes('"d3":{'))), an3On = () => typeof D3L !== 'undefined' && !!D3L?.T, an3Load = () => d3Lib().then(d3Need);
function anBake3(it, k) { if (it.neu) { if (an3On()) try { an3Img(it, clamp(k * mScale(it.m), .3, 12)); } catch (e) { console.warn(e); } delete it.neu; } else delete it.neu; it.items?.forEach(c => anBake3(c, k)); if (it.ub) anBake3(it.ub.it, k); return it; }

/* ---------- Zeiger setzen ---------- */
/* Kennungen der Teile vom vorhandenen Objekt übernehmen, sonst gäbe es sie doppelt */
function anIds(n, o) { if (o && n.items && o.items && n.items.length === o.items.length) n.items.forEach((c, i) => { c.id = o.items[i].id; anIds(c, o.items[i]); }); else n.items?.forEach(reid); if (n.clip) { if (o?.clip) n.clip.id = o.clip.id; else reid(n.clip); } return n; }
function anApply(t, k = view.z * (devicePixelRatio || 1)) { for (const it of anTop()) if (it.an) { const p = anBake3(anIds(anPose(it, t), it), k), keep = {}; for (const f of ANFIX) if (f in it) keep[f] = it[f]; for (const f of Object.keys(it)) delete it[f]; Object.assign(it, p, keep); } FINDM.clear(); }
function anSeek(t, live) {
  if (!doc.anim) doc.anim = anDef(); anStop(true); t = clamp(anSnap(t), 0, doc.anim.d); if (anHas3() && !an3On()) an3Load().then(() => { if (doc.anim && !ANM.play) anSeek(anT()); }).catch(d3Fail); doc.anim.t = t; anApply(t); viAlt(); if (live) { anHead(); return redraw(); }
  anSettle(); ANM.key = ANM.key && anFind(ANM.key.id)?.an?.k.some(k => Math.abs(k.t - t) < 1e-4) ? { id: ANM.key.id, t } : null; refresh();
}
/* Das Verschieben des Zeigers ist keine Änderung am Dokument */
function anSettle() { const clean = TAB && !isDirty(TAB); last = ser(); if (clean) TAB.saved = last; anRebase(); }
function anRebase() { ANM.base.clear(); if (!doc) return; const all = ANM.open && ANM.auto; if (!all && !anAny()) return; for (const it of anTop()) if (all || it.an) ANM.base.set(it.id, { js: anJs(it), s: anState(it) }); }

/* ---------- Änderungen in Schlüsselbilder schreiben ---------- */
/* Neuer Wortlaut oder neue Schrift gilt für die ganze Bewegung */
function buSame(it, o) { if (it.type !== 'text' || o.type !== 'text') return; for (const q of ['text', 'runs', 'paras', 'font', 'style']) if (JSON.stringify(o[q]) !== JSON.stringify(it[q])) for (const k of it.an.k) if (k.s.type === 'text') { if (it[q] === undefined) delete k.s[q]; else k.s[q] = clone2(it[q]); } }
const anKeyAt = (an, t) => an.k.find(k => Math.abs(k.t - t) < .5 / (doc.anim?.f || 25));
function anPut(it, t, s = anState(it), e) { const an = it.an ||= { k: [] }, k = anKeyAt(an, t); if (k) { k.s = s; if (e) k.e = e; return k; } const n = { t, s, e: e || an.k[anIdx(an.k, t)]?.e || 'io' }; an.k.push(n); an.k.sort((a, b) => a.t - b.t); return n; }
const ANGEO = new Set(['m', 'subs', 'w', 'h', 'items', 'clip', 'd3', 'asset', 'path', 'area', 'size', 'type', 'mask', 'a', 'b']);
/* Aussehen von n auf s übertragen, soweit es sich gegenüber o geändert hat */
function anLook(s, o, n) { if (s.type !== n.type) return; for (const k of new Set([...Object.keys(o), ...Object.keys(n)])) if (!ANGEO.has(k) && k !== 'id' && JSON.stringify(o[k]) !== JSON.stringify(n[k])) { if (n[k] === undefined) delete s[k]; else s[k] = clone2(n[k]); } if (s.items && o.items && n.items && s.items.length === n.items.length && o.items.length === n.items.length) s.items.forEach((c, i) => anLook(c, o.items[i], n.items[i])); }
function anShift(it, M) { ANM.seg = new WeakMap(); it.an.k.forEach(k => xf(k.s, M)); if (it.an.p) it.an.p.sub = tfSubs(M, [it.an.p.sub])[0]; }
/* Spielfigur mit benannten Bewegungen, die nur verschoben wurde: alle Schlüsselbilder wandern mit, sonst zerreißt die Figur zwischen altem und neuem Ort. Wer ein Schlüsselbild angeklickt hat, meint nur dieses */
function anZug(it, b) { if (ANM.whole || ANM.key?.click && ANM.key.id === it.id || !doc.spiel?.clips?.length || !boClips(doc.spiel, it).length) return null; const M = anFit(b.s, it), s = Math.abs(M[0] - 1) + Math.abs(M[1]) + Math.abs(M[2]) + Math.abs(M[3] - 1) < 1e-4 ? mT(M[4], M[5]) : null; if (!s) return null; const Z = v => v.replace(/-?\d+\.\d+/g, n => (+n).toFixed(2).replace(/^-0\.00$/, '0.00').replace(/\.?0+$/, '')); return Z(anJs(xf(clone2(b.s), s))) === Z(anJs(it)) ? s : null; }
/* Objekte samt allen Schlüsselbildern verschieben, etwa mit ihrer Seite */
function anMit(its, M) { for (const it of its) if (it.an) { anShift(it, M); if (ANM.base.has(it.id)) ANM.base.set(it.id, { js: anJs(it), s: anState(it) }); } }
let anZugSag = false;
/* läuft bei jedem Arbeitsschritt vor dem Merken */
function anCommit() {
  anStop(true); let any = fluAny(); const rec = ANM.open && ANM.auto, t = anT(); for (const l of doc.layers) for (const it of l.items) { if (it.an) any = true; if (it.items && walkAn(it)) toast('Beim Gruppieren wird aus den Teilen ein einziges Objekt, ihre eigenen Bewegungen fallen weg'); } if (!any && !rec) return; if (any && !doc.anim) doc.anim = anDef();
  let zug; for (const it of anTop()) {
    const js = rec || it.an ? anJs(it) : '', b = ANM.base.get(it.id); if (it.an) {
      if (!it.an.k.length) it.an.k.push({ t, s: anState(it), e: 'io' });
      if (!b) { /* neu im Dokument, etwa eine Kopie: die ganze Bewegung geht mit */ const p = anPose(it, t), M = anBusy(it.an, t) ? null : anFit(p, it); if (M && !M.every((v, i) => Math.abs(v - [1, 0, 0, 1, 0, 0][i]) < 1e-4)) anShift(it, M); }
      else if (b.js !== js) { anOhne(it); buSame(it, b.s); if (anBusy(it.an, t)) { toast(it.an.dr ? 'Während die Linie entsteht, lässt sich das Objekt nicht ändern. Bitte den Zeiger dahinter stellen.' : 'Während der Effekt läuft, lässt sich das Objekt nicht ändern. Bitte den Zeiger auf eine andere Zeit stellen.'); anApplyOne(it, t); } else if (suRec(it, b.s, t)) { const r = suRows()[0]; ANM.key = r && anKeyAt(r.an, t) ? { id: r.id, t } : null; anApplyOne(it, t); } else if (it.an.sub && suSig(b.s) !== suSig(it)) { suRemap(it, b.s, t); ANM.seg = new WeakMap(); } else if (zug = anZug(it, b)) { anShift(it, zug); if (!anZugSag && ANM.open) { anZugSag = true; toast('Die Figur ist mit allen Bewegungen verschoben. Soll nur ein Schlüsselbild anders liegen, klicke es vorher in der Zeitleiste an.'); } } else if (ANM.whole || it.an.p) { anShift(it, anFit(b.s, it)); it.an.k.forEach(k => anLook(k.s, b.s, it)); if (anKeyAt(it.an, t) && !it.an.p) anKeyAt(it.an, t).s = suState(it, t); } else { anPut(it, t, suState(it, t)); ANM.key = { id: it.id, t }; } }
      else continue;
    } else if (rec && b && b.js !== js && t > 0 && suRec(it, b.s, t)) { const r = suRow(it, it.an.sub[0]); ANM.key = { id: r.id, t }; if (!doc.anim) doc.anim = anDef(); toast(`Bewegung angelegt: „${r.name}“ von 0 bis ${nf(t)} s`); } else if (rec && b && b.js !== js && t > 0) { it.an = { k: [{ t: 0, s: b.s, e: 'io' }, { t, s: anState(it), e: 'io' }] }; ANM.key = { id: it.id, t }; if (!doc.anim) doc.anim = anDef(); toast(`Bewegung angelegt: „${ebName(it)}“ von 0 bis ${nf(t)} s`); }
    if (rec || it.an) ANM.base.set(it.id, { js: anJs(it), s: anState(it) });
  }
}
function anApplyOne(it, t) { const p = anIds(anPose(it, t), it), keep = {}; for (const f of ANFIX) if (f in it) keep[f] = it[f]; for (const f of Object.keys(it)) delete it[f]; Object.assign(it, p, keep); FINDM.clear(); }
const walkAn = g => { let n = 0; for (const { it } of walk(g.items)) { delete it.ub; if (it.an) { delete it.an; n++; } } return n; };

/* ---------- Abspielen ---------- */
/* Die Objekte im Dokument werden dabei kurz durch Zwischenstände ersetzt und am Ende zurückgesetzt */
function anFrame(t) { const P1 = ANM.play, D1 = doc; if (D1 !== P1.doc) return anStop(true); for (const [L, i, it] of P1.L) { const p = anBake3(anIds(anPose(it, t), it), P1.k); p.id = it.id; if (it.hide || anOff(it, t)) p.hide = true; L[i] = p; } camView(t, P1); const keep = assets; assets = P1.as; try { draw(); } finally { assets = keep; } anHead(t); }
function anImgs() { const N = Object.create(assets), plain = new Set(), no = new Set(); for (const it of anTop()) { const s = JSON.stringify(it); for (const m of s.matchAll(/"asset":"([^"]+)"/g)) (it.an && it.type === 'image' && !it.d3 && !it.adjl && !it.mask && !(it.fx || []).length && !(it.bm && it.bm !== 'normal') ? plain : no).add(m[1]); } const U = []; for (const id of plain) if (!no.has(id) && /^data:/.test(assets[id] || '') && assets[id].length > 2e4) try { const u = URL.createObjectURL(anBlob(assets[id])); U.push(u); N[id] = u; } catch { } return { N, U }; }
const anBlob = u => { const i = u.indexOf(','), h = u.slice(5, i), b = /base64/.test(h) ? atob(u.slice(i + 1)) : decodeURIComponent(u.slice(i + 1)), a = new Uint8Array(b.length); for (let j = 0; j < a.length; j++) a[j] = b.charCodeAt(j); return new Blob([a], { type: h.split(';')[0] }); };
async function anPlay(from) {
  if (ANM.play) return anStop(); if (!anAny()) return toast('Noch bewegt sich nichts. Wähle ein Objekt und eine fertige Bewegung, oder stelle den Zeiger weiter und verschiebe das Objekt.'); if (anHas3() && !an3On()) try { toast('3D wird vorbereitet …'); await an3Load(); } catch (e) { return d3Fail(e); } if (ANM.play || !doc.anim) return; if (!await fluPlay() || ANM.play || !doc.anim) return; if (toList().length) try { toCx().resume?.(); } catch { } if (!toBereit()) { if (toList().some(x => !toRoh(x))) toast('Der Ton wird berechnet …'); await toLoad(); } if (ANM.play || !doc.anim) return;
  settle(); let t0 = from ?? anT(); if (t0 >= doc.anim.d - 1e-3) t0 = 0; const { N, U } = anImgs(), L = []; await Promise.all(U.map(u => { const i = new Image(); i.src = u; return i.decode().catch(() => { }); })); for (const l of doc.layers) l.items.forEach((it, i) => { if (it.an) L.push([l.items, i, it]); }); const Q = ANM.play = { doc, L, as: N, U, k: Math.min(1.5, view.z * (devicePixelRatio || 1)), s: performance.now(), t0, t: t0, ov: true }; ov.style.visibility = 'hidden'; if (bmCv) bmHide(); anUi();
  const go = n => { if (ANM.play !== Q) return; let t = Q.t0 + Math.max(0, n - Q.s) / 1000; const d = doc.anim.d; if (Q.von !== undefined) { /* nur ein Übergang, immer wieder */ if (t >= Q.bis + .35) { Q.s = n; t = Q.t0 = Q.von; toStart(Q, t); } t = Math.min(t, Q.bis); } else if (t >= d) { if (!doc.anim.l) { Q.t = d; return anStop(); } Q.s = n; Q.t0 = 0; t = 0; toStart(Q, 0); } t = Math.floor(t * doc.anim.f + 1e-6) / doc.anim.f; if (t !== Q.last) { Q.last = Q.t = t; try { anFrame(t); } catch (e) { console.error(e); anStop(); return toast('Das Abspielen hat nicht geklappt'); } } Q.r = requestAnimationFrame(go); }; toStart(Q, t0); Q.r = requestAnimationFrame(go);
}
function anStop(quiet) { const Q = ANM.play; if (!Q) return; ANM.play = null; camOff(Q); toStop(Q); cancelAnimationFrame(Q.r); for (const [L, i, it] of Q.L) L[i] = it; FINDM.clear(); nodes.clear(); gLay.innerHTML = ''; ov.style.visibility = ''; setTimeout(() => Q.U.forEach(u => URL.revokeObjectURL(u)), 2000); kvNach(); if (!quiet) anSeek(Q.von ?? Q.t); else { redraw(); anUi(); } }
/* Beim Abspielen stehen Zwischenbilder im Dokument. Gespeichert werden immer die Objekte selbst mit ihren Bewegungen */
function anReal(f) { const Q = ANM.play; if (!Q || Q.doc !== doc) return f(); const now = Q.L.map(([L, i]) => L[i]); Q.L.forEach(([L, i, it]) => L[i] = it); try { return f(); } finally { Q.L.forEach(([L, i], n) => L[i] = now[n]); } }
/* Beim Abspielen vorhandene Knoten ändern statt ersetzen, sonst flackern Bilder */
function anPatch(a, b) { if (a.nodeName !== b.nodeName) return false; for (const { name } of [...a.attributes]) if (!b.hasAttribute(name)) a.removeAttribute(name); for (const { name, value } of b.attributes) if (a.getAttribute(name) !== value) a.setAttribute(name, value); const A = [...a.childNodes], B = [...b.childNodes]; for (let i = 0; i < B.length; i++) { const p = A[i], q = B[i]; if (!p) a.append(q); else if (p.nodeType === 3 && q.nodeType === 3) { if (p.data !== q.data) p.data = q.data; } else if (p.nodeType !== 1 || q.nodeType !== 1 || !anPatch(p, q)) p.replaceWith(q); } for (let i = B.length; i < A.length; i++) A[i].remove(); return true; }

/* ---------- Fertige Bewegungen ---------- */
const anOut = (it, x, y) => { const b = visBounds(it) || bounds(it), p = doc.pages.find(q => hits(q, b)) || page(); return x < 0 ? mT(p.x - b.x - b.w - 10, 0) : x > 0 ? mT(p.x + p.w - b.x + 10, 0) : y < 0 ? mT(0, p.y - b.y - b.h - 10) : mT(0, p.y + p.h - b.y + 10); };
const anC = (it, f) => { const c = anMid(it); return f(c.x, c.y, bounds(it)); };
/* jeweils: Liste aus [Zeitanteil, Änderung am Zustand, Übergang zum nächsten]; I = unverändert */
const ANI = s => s, anX = (f) => (s, o) => xf(s, f(o)), ANPRE = {
  ein: ['Sanft einblenden', 'ein', [[0, s => { s.op = 0; }, 'lin'], [1, ANI]]], aus: ['Sanft ausblenden', 'aus', [[0, ANI, 'lin'], [1, s => { s.op = 0; }]]],
  vl: ['Von links hereinfliegen', 'ein', [[0, anX(o => anOut(o, -1, 0)), 'out'], [1, ANI]]], vr: ['Von rechts hereinfliegen', 'ein', [[0, anX(o => anOut(o, 1, 0)), 'out'], [1, ANI]]], vo: ['Von oben hereinfallen', 'ein', [[0, anX(o => anOut(o, 0, -1)), 'bounce'], [1, ANI]]], vu: ['Von unten hereinfliegen', 'ein', [[0, anX(o => anOut(o, 0, 1)), 'out'], [1, ANI]]],
  pop: ['Aufploppen', 'ein', [[0, anX(o => anC(o, (x, y) => mS(.02, .02, x, y))), 'back'], [1, ANI]]], hl: ['Nach links hinausfliegen', 'aus', [[0, ANI, 'in'], [1, anX(o => anOut(o, -1, 0))]]], hr: ['Nach rechts hinausfliegen', 'aus', [[0, ANI, 'in'], [1, anX(o => anOut(o, 1, 0))]]], weg: ['Wegschrumpfen', 'aus', [[0, ANI, 'in'], [1, anX(o => anC(o, (x, y) => mS(.02, .02, x, y)))]]],
  dreh: ['Drehen', 'dauer', [[0, ANI, 'lin', 1], [1, ANI]], 2], puls: ['Pulsieren', 'dauer', [[0, ANI, 'io'], [.5, anX(o => anC(o, (x, y) => mS(1.15, 1.15, x, y))), 'io'], [1, ANI]]], wipp: ['Wippen', 'dauer', [[0, ANI, 'io'], [.25, anX(o => anC(o, (x, y, b) => mR(-10, x, b.y + b.h))), 'io'], [.75, anX(o => anC(o, (x, y, b) => mR(10, x, b.y + b.h))), 'io'], [1, ANI]]],
  huepf: ['Hüpfen', 'dauer', [[0, ANI, 'out'], [.45, anX(o => anC(o, (x, y, b) => mT(0, -Math.max(20, b.h * .6)))), 'in'], [.9, ANI, 'lin'], [.95, anX(o => anC(o, (x, y, b) => mS(1.06, .9, x, b.y + b.h))), 'lin'], [1, ANI]]], schweb: ['Schweben', 'dauer', [[0, ANI, 'io'], [.5, anX(o => anC(o, (x, y, b) => mT(0, -Math.max(6, b.h * .12)))), 'io'], [1, ANI]], 2],
  flug: ['Um den 3D-Körper herum', '3d', [0, .25, .5, .75, 1].map((f, i) => [f, s => { if (!s.d3) return; s.d3.cam.a += 90 * i; s.d3.cam.e = clamp(s.d3.cam.e + [0, 14, 0, -10, 0][i], -85, 85); s.neu = 1; }, 'lin']), 4],
  kipp: ['Umklappen', 'dauer', [[0, ANI, 'in'], [.5, anX(o => anC(o, (x, y) => mS(.02, 1, x, y))), 'out'], [1, ANI]]], zitter: ['Schütteln', 'dauer', [[0, ANI, 'lin'], ...[-1, 1, -1, 1, -1].map((v, i) => [(i + 1) / 6, anX(o => anC(o, (x, y, b) => mT(v * Math.max(3, b.w * .04), 0))), 'lin']), [1, ANI]], .5]
};
async function anPreset(id, sec, rep, piv, fein) {
  if (ANPRE[id] && ANPRE[id][1] !== '3d' && !S().some(i => anTop().includes(i)) && suSel().length) return suPreset(id, sec || ANPRE[id][3] || 1, rep, piv, fein);
  const L = S().filter(i => anTop().includes(i) && !i.lock); if (!L.length) return toast('Bitte zuerst ein ganzes Objekt auswählen'); if (!doc.anim) doc.anim = anDef(); if (id === 'linie') return anDraw(L, sec); const [, art, , d0] = ANPRE[id], K = efK(id, fein), d = sec || d0 || 1, t0 = anT(), n = (art === 'dauer' || art === '3d') && rep ? Math.max(1, Math.floor((doc.anim.d - t0) / d + 1e-6)) : 1;
  /* Zustände erst alle rechnen, dann eintragen */
  for (const it of L) { const s0 = suState(it, t0); if (it.an) it.an.k = it.an.k.filter(k => k.t <= t0 + 1e-6 || k.t >= t0 + n * d - 1e-6); if (it.an && it.an.k.length && t0 > it.an.k[0].t && !anKeyAt(it.an, t0)) anPut(it, t0, clone(s0)); for (let r = 0; r < n; r++) for (const [f, fn, e, turn] of K) { if (r < n - 1 && f === 1) continue; const s = clone(s0); fn(s, s0); const k = anPut(it, anSnap(t0 + (r + f) * d), s, e); if (turn) k.turn = turn; else if (f < 1) delete k.turn; } }
  doc.anim.d = Math.max(doc.anim.d, +(t0 + n * d).toFixed(2)); anDone(L, t0);
}
/* Eintragen ohne den Umweg über „Änderung erkennen“ */
function anDone(L, t0) { ANM.open = true; doc.anim.t = t0; ANM.seg = new WeakMap(); anApply(t0); anRebase(); ANM.key = null; const n = ser(); if (n !== last) { past.push(last); if (past.length > 150) past.shift(); last = n; future = []; autosave(); lsSoon(); } anRebase(); refresh(); if (anHas3() && !an3On()) an3Load().catch(d3Fail); }
function anDraw(L, sec = 2) { const t0 = anT(); for (const it of L) { if (!it.an) it.an = { k: [{ t: t0, s: anState(it), e: 'io' }] }; it.an.dr = { a: t0, b: anSnap(t0 + sec) }; } doc.anim.d = Math.max(doc.anim.d, t0 + sec); anDone(L, t0); }
function anRailSet(sec = 3, or = true) {
  const L = S().filter(i => anTop().includes(i)), line = L.filter(i => i.type === 'path' && !i.an && i.subs[0]?.pts.length > 1).sort((a, b) => a.subs[0].closed - b.subs[0].closed || (a.attrs.some(q => q.on && q.k === 'fill') ? 1 : 0) - (b.attrs.some(q => q.on && q.k === 'fill') ? 1 : 0))[0], O = L.filter(i => i !== line);
  if (!line || !O.length) return toast('Bitte eine gezeichnete Linie und das Objekt auswählen, das ihr entlang fahren soll'); if (!doc.anim) doc.anim = anDef(); const t0 = anT(); for (const it of O) { if (!it.an) it.an = { k: [{ t: t0, s: anState(it), e: 'io' }] }; it.an.p = { sub: clone(line.subs[0]), a: t0, b: anSnap(t0 + sec), or, e: 'io' }; } doc.anim.d = Math.max(doc.anim.d, t0 + sec); ui.sel = O.map(i => i.id); anDone(O, t0); toast('Die Linie selbst wird nicht mehr gebraucht und lässt sich ausblenden');
}
