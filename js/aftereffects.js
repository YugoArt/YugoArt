'use strict';
/* Film für After Effects ab CS4: ein Skript (.jsx) baut die Komposition dort auf. Grundlage sind die Ebenen aus js/lottie.js (Schalter ae). Formen, Texte und Bewegungen bleiben bearbeitbar. Verläufe kann ein Skript in After Effects nicht anlegen, sie kommen wie Rauch, Wasser und 3D als durchsichtige PNG-Bilder mit.
   Das erzeugte Skript muss in ExtendScript von 2008 laufen: nur ES3, kein JSON, kein forEach, nur ASCII-Zeichen, kurze Anweisungen */
let aeH = null, aeNr = 0; const aeBild = new Map();

/* ---------- Schlüsselbilder mit weichen Übergängen ---------- */
/* Bilder, an denen der Benutzer selbst Schlüsselbilder gesetzt hat. Dort wird zuerst geteilt */
function aeHalt(an, f) { const H = new Set(), q = t => { if (typeof t === 'number') H.add(Math.round(t * f)); }; if (an) { for (const k of an.k || []) q(k.t); for (const e of ['p', 'dr', 'tx', 'tz', 'tw']) if (an[e]) { q(an[e].a); q(an[e].b); } q(an.i); q(an.o); for (const s of an.sub || []) for (const k of s.k || []) q(k.t); } return H; }
/* Kubische Kurve durch feste Endpunkte: y = y0 + d·u + u(1−u)(c0(1−u) + c1·u). null, wenn sie an einer Stelle um mehr als tol abweicht */
function aeKub(U, Y, y0, y1, tol) {
  const d = y1 - y0, n = U.length; let c0 = 0, c1 = 0, lin = true; for (let i = 0; i < n; i++) if (Math.abs(Y[i] - y0 - d * U[i]) > tol) { lin = false; break; } if (lin) return { lin, s0: d, s1: d }; if (n < 3) return null;
  let aa = 0, ab = 0, bb = 0, ay = 0, by = 0; for (let i = 0; i < n; i++) { const u = U[i], w = u * (1 - u), a = w * (1 - u), b = w * u, y = Y[i] - y0 - d * u; aa += a * a; ab += a * b; bb += b * b; ay += a * y; by += b * y; } const D = aa * bb - ab * ab; if (Math.abs(D) < 1e-14) return null; c0 = (ay * bb - by * ab) / D; c1 = (by * aa - ay * ab) / D;
  for (let i = 0; i < n; i++) { const u = U[i]; if (Math.abs(Y[i] - y0 - d * u - u * (1 - u) * (c0 * (1 - u) + c1 * u)) > tol) return null; } return { s0: d + c0, s1: d - c1 };
}
function aePart(V, at, a, b, tol, art) {
  const T1 = at[b] - at[a], U = []; for (let i = a + 1; i < b; i++) U.push((at[i] - at[a]) / T1); const A = V[a], B = V[b], n = A.length;
  if (art === 'p') { /* Ort: gerade Strecke, Tempo darauf als Kurve. Rückwärts oder über das Ziel hinaus geht so nicht */
    const d = B.map((v, j) => v - A[j]), l = Math.hypot(...d), Y = []; if (l < tol) { for (let i = a + 1; i < b; i++) if (Math.hypot(...V[i].map((v, j) => v - A[j])) > tol) return null; return { lin: true, s0: [0], s1: [0] }; }
    for (let i = a + 1; i < b; i++) { const q = V[i].map((v, j) => v - A[j]), s = q.reduce((r, v, j) => r + v * d[j], 0) / l; if (Math.hypot(...q.map((v, j) => v - s * d[j] / l)) > tol) return null; Y.push(s); } const c = aeKub(U, Y, 0, l, tol); if (!c) return null; if (!c.lin) { if (c.s0 < -.02 * l || c.s1 < -.02 * l) return null; const c0 = c.s0 - l, c1 = l - c.s1; let v0 = 0; for (let i = 1; i <= 40; i++) { const u = i / 40, y = l * u + u * (1 - u) * (c0 * (1 - u) + c1 * u); if (y < v0 - 1e-3 * l || y > l * 1.001) return null; v0 = y; } }
    return { lin: c.lin, s0: [Math.max(0, c.s0) / T1], s1: [Math.max(0, c.s1) / T1] };
  }
  const R = { lin: true, s0: [], s1: [] }; for (let j = 0; j < n; j++) { const Y = []; for (let i = a + 1; i < b; i++) Y.push(V[i][j]); const c = aeKub(U, Y, A[j], B[j], tol); if (!c) return null; if (!c.lin) R.lin = false; R.s0.push(c.s0 / T1); R.s1.push(c.s1 / T1); } return R;
}
/* Liste { i, ei, eo }: Nummer in V, Tempo hinein und hinaus je Bild. Ohne ei und eo gleichmäßig */
function aeKeys(V, at, tol, art) {
  const n = V.length, S1 = []; const add = (a, b, c) => S1.push({ a, b, c }), rec = (a, b) => { let c = aePart(V, at, a, b, tol, art); if (c) return add(a, b, c); while (a < b) { let lo = a + 1, hi = b, best = aePart(V, at, a, lo, tol, art); while (lo < hi) { const m = Math.ceil((lo + hi) / 2), q = aePart(V, at, a, m, tol, art); if (q) { lo = m; best = q; } else hi = m - 1; } add(a, lo, best); a = lo; } };
  let a = 0; for (let i = 1; i < n; i++) if (i === n - 1 || aeH.has(at[i])) { rec(a, i); a = i; }
  const K = S1.map((s, i) => ({ i: s.a, v: S1[i - 1], h: s })); K.push({ i: n - 1, v: S1[S1.length - 1] }); const weich = S1.some(q => !q.c.lin); return K.map(k => weich ? { i: k.i, ei: k.v ? k.v.c.s1 : k.h.c.s0.map(() => 0), eo: k.h ? k.h.c.s0 : k.v.c.s1.map(() => 0) } : { i: k.i });
}

/* Konturen, deren Punktzahl sich ständig ändert (Pinselstriche), ergäben für jedes Bild eine eigene Ebene. Zusammengefasst wird daraus eine Ebene mit Sprung von Bild zu Bild */
function aeFassen(runs, art) { const S2 = runs.map(R => R.F[0].L.map(art).join(';') + '#' + R.F[0].bm); for (let i = 0; i < runs.length; i++) { let j = i + 1; while (j < runs.length && S2[j] === S2[i] && runs[j].a === runs[j - 1].b) j++; const n = j - i; if (n < 3 || (runs[j - 1].b - runs[i].a) / n > 8) continue; const F = runs.slice(i, j).flatMap(R => R.F); runs.splice(i, n, { s: runs[i].s, F, a: runs[i].a, b: runs[j - 1].b, wild: true }); S2.splice(i, n, S2[i]); } }
function aeHart(V, at, c) { const K = []; let vor = ''; V.forEach((v, i) => { const j = JSON.stringify(v); if (j === vor) return; vor = j; K.push({ t: at[i], s: loShape([v], [0], c, .06).k }); }); return K.length < 2 ? { a: 0, k: K[0].s } : { a: 1, hart: 1, k: K }; }

/* ---------- Bilder und Verläufe ---------- */
const aeD = v => 'M' + v.map((p, i) => i ? `C${v[i - 1].slice(4).map(n3)} ${p.slice(2, 4).map(n3)} ${p.slice(0, 2).map(n3)}` : p.slice(0, 2).map(n3)).join('') + `C${v[v.length - 1].slice(4).map(n3)} ${v[0].slice(2, 4).map(n3)} ${v[0].slice(0, 2).map(n3)}Z`;
const aeBox = P1 => { let a = 1e9, b = -1e9, c = 1e9, d = -1e9; for (const [x, y] of P1) { a = Math.min(a, x); b = Math.max(b, x); c = Math.min(c, y); d = Math.max(d, y); } return { x: a, y: c, w: Math.max(.01, b - a), h: Math.max(.01, d - c) }; }, aePts = v => v.flatMap(p => [[p[0], p[1]], [p[2], p[3]], [p[4], p[5]]]);
/* Gerastertes Teil in Seitenmaßen, Beschneidung schon eingerechnet */
function aeKlar(l) {
  if (l.k !== 'ras' || !l.gr && !l.clip.length) return l; let h = `<g transform="matrix(${l.m.map(v => +v.toFixed(6)).join(' ')})">${l.h}</g>`, b = l.gr ? grow(aeBox(l.gr.s.flatMap(s => aePts(s.v))), l.gr.w * 2 + 1) : null;
  l.clip.forEach((c, i) => { h = `<clipPath id="aeclip${i}"><path d="${aeD(c.v)}"/></clipPath><g clip-path="url(#aeclip${i})">${h}</g>`; const q = aeBox(aePts(c.v)); if (!b) b = q; else { const x = Math.max(b.x, q.x), y = Math.max(b.y, q.y); b = { x, y, w: Math.max(.01, Math.min(b.x + b.w, q.x + q.w) - x), h: Math.max(.01, Math.min(b.y + b.h, q.y + q.h) - y) }; } });
  return { ...l, h, b, m: LOID, clip: [], ...(l.gr ? { gr: { ...l.gr, c: l.clip.map(c => c.v) } } : {}) };
}
const aeImg = X => ({ k: 'ras', frei: 1, op: X.op, clip: X.clip, m: X.m, b: null, h: `<image href="${X.href}" width="${X.w}" height="${X.h}" preserveAspectRatio="none"/>` });
/* Bewegt sich eine Fläche mit Verlauf nur, genügt ein Bild. Antwort: Nummer r der größten Fassung und je Bild die Matrix, sonst null */
function aePass(L) {
  if (L.some(g => !g)) return null; const art = p => p && [p.t, p.n, p.st, p.o, p.c], look = g => JSON.stringify([art(g.f), art(g.l), g.x, g.s.map(s => [s.v.length, s.c]), g.c?.map(v => v.length)]), l0 = look(L[0]); if (L.some(g => look(g) !== l0)) return null;
  const mit = p => p?.t === 1 ? [[p.p[0], p.p[1]], [p.p[2], p.p[3]]] : p?.t === 2 ? [[p.p[0], p.p[1]]] : [], P1 = L.map(g => [...g.s.flatMap(s => aePts(s.v)), ...(g.c || []).flatMap(aePts), ...mit(g.f), ...mit(g.l)]); let r = 0, best = -1; L.forEach((g, i) => { const b = aeBox(g.s.flatMap(s => aePts(s.v))); if (b.w * b.h > best * 1.0001) { best = b.w * b.h; r = i; } });
  const M = P1.map(P2 => loFit(P1[r], P2)); if (M.some(m => !m)) return null; const R = p => Math.hypot(p.p[2] - p.p[0], p.p[3] - p.p[1]), ref0 = L[r];
  for (const [i, m] of M.entries()) { const g = L[i], q = loScale(m); if (loSim(m)) { if (g.l && Math.abs(g.w - ref0.w * q) > .02 * ref0.w + .02) return null; for (const e of ['f', 'l']) if (g[e]?.t === 2 && Math.abs(R(g[e]) - R(ref0[e]) * q) > .01 * R(ref0[e]) + .05) return null; continue; } if (g.l || g.f?.t !== 1) return null; const [a, b, c, d] = ref0.f.p, x = c - a, y = d - b, u = [m[0] * x + m[2] * y, m[1] * x + m[3] * y], v = [-m[0] * y + m[2] * x, -m[1] * y + m[3] * x]; if (Math.abs(u[0] * v[0] + u[1] * v[1]) > .02 * Math.hypot(...u) * Math.hypot(...v) + 1e-6) return null; }
  return { r, M };
}
async function aeLade(u) { let p = aeBild.get(u); if (!p) { const im = new Image(); im.src = u; await im.decode(); aeBild.set(u, p = im); if (aeBild.size > 60) aeBild.delete(aeBild.keys().next().value); } return p; }
/* Viele verschiedene Bilder hintereinander (Rauch, Wasser, 3D): eine Bildfolge in gleich großen PNG-Bildern */
async function aeFolge(V, at, R, o) {
  let seg = 1; for (let i = 1; i < V.length; i++) if (V[i].a !== V[i - 1].a) seg++; if (seg < 3 || (R.b - R.a) / seg > 8) return null; const S0 = new Map(o.assets2.map(a => [a.id, a])), rect = v => { const m = mul(o.W, v.m); return aeBox([[0, 0], [v.a.w, 0], [0, v.a.h], [v.a.w, v.a.h]].map(([x, y]) => { const p = ap(m, x, y); return [p.x, p.y]; })); };
  let b = null; for (const v of V) b = uni(b, rect(v)); const u0 = ap(o.W, o.U.x, o.U.y), u1 = ap(o.W, o.U.x + o.U.w, o.U.y + o.U.h), x = Math.floor(Math.max(b.x, u0.x)), y = Math.floor(Math.max(b.y, u0.y)), w = Math.ceil(Math.min(b.x + b.w, u1.x)) - x, h = Math.ceil(Math.min(b.y + b.h, u1.y)) - y; if (w < 1 || h < 1) return {};
  const s = Math.min(o.kr / o.k, 4000 / Math.max(w, h)), c = document.createElement('canvas'); c.width = Math.max(4, Math.ceil(w * s)); c.height = Math.max(4, Math.ceil(h * s)); const g = c.getContext('2d'), seq = []; let j = 0, vor = null, dat = null;
  for (let i = R.a; i < R.b; i++) { while (j + 1 < at.length && at[j + 1] <= i) j++; const v = V[j]; if (!vor || vor.a !== v.a || vor.m.some((q, n) => Math.abs(q - v.m[n]) > 1e-6)) { const im = await aeLade(S0.get(v.a.id).p); g.setTransform(1, 0, 0, 1, 0, 0); g.clearRect(0, 0, c.width, c.height); g.imageSmoothingQuality = 'high'; g.setTransform(...mul([s, 0, 0, s, -x * s, -y * s], mul(o.W, v.m))); g.drawImage(im, 0, 0, v.a.w, v.a.h); dat = new Uint8Array(await (await toBlob(c, 'image/png')).arrayBuffer()); vor = v; } seq.push(dat); }
  const id = 'folge' + (++aeNr); o.assets2.push({ id, nm: o.nm, seq, w: c.width, h: c.height }); return { id, m: [1 / s, 0, 0, 1 / s, x, y] };
}

/* ---------- Text ---------- */
const aePs = (e, w = 'postScriptName') => { const n = e.font?.names, q = n?.[w] || n?.windows?.[w] || n?.macintosh?.[w]; return q ? q.en || Object.values(q)[0] : ''; };
/* Einfarbiger Text ohne Effekte als Zeilen mit Schrift und Größe. null: geht nur als Form */
function aeText(it) {
  if (it.type !== 'text' || istFein(it) || it.path || it.link || it.chain || it.ub || it.paras && it.align !== 'l' || mkOn(it) || (it.fx || []).some(f => !f.off)) return null; const A = it.attrs.filter(a => a.on); if (A.length !== 1 || A[0].k !== 'fill' || A[0].t !== 'solid' || foX(A[0]) || !loCol(A[0].color) || [it, ...(it.runs || [])].some(q => q.track || q.ul || q.so || q.hs && q.hs !== 100)) return null; const L = [];
  for (const l of textLayout(it).lines) { const R = []; let c = null; for (const g of l.gl) { if (g.ch === '\t') { c = null; continue; } if (g.ch === '\u00ad') continue; if (!c || c.s !== g.s || l.just && / $/.test(c.t)) { if (g.ch === ' ') { c = null; continue; } R.push(c = { s: g.s, x: g.x, t: '' }); } c.t += g.ch; } if (l.hyx !== undefined && c) c.t += '-';
    for (const q of R) { const t = q.t.trimEnd(), e = pick(q.s.font, q.s.style), f = aePs(e); if (!t) continue; if (!f) return null; const al = R.length === 1 && !it.paras && 'cr'.includes(it.align || 'l') ? it.align : 'l'; L.push({ x: loR(al === 'c' ? l.x + l.w / 2 : al === 'r' ? l.x + l.w : q.x), y: loR(l.y - (q.s.shift || 0)), t, z: q.s.size, f, u: e.url || '', n: aePs(e, 'fullName') || f, c: q.s.color || A[0].color, a: A[0].alpha ?? 1, al }); } }
  return L.length && L.length <= 40 ? { m: [...it.m], L } : null;
}
function aeZeilen(G, at, W, lay, po) {
  if (G.some(g => !g.tx || g.L.some(l => l.k !== 'path' || l.clip.length))) return null; const j = JSON.stringify(G[0].tx.L); if (G.some(g => JSON.stringify(g.tx.L) !== j)) return null; const q = Math.max(...G.map(g => loScale(mul(W, g.tx.m)))); if (!(q > 0)) return null;
  return G[0].tx.L.map(z => { const fs = +Math.max(.5, z.z * q).toFixed(2), s = z.z / fs, ks = loKs(G.map(g => mul(W, mul(g.tx.m, [s, 0, 0, s, z.x, z.y]))), at, [0, 0], G.map(() => 1)); ks.o = z.a >= 1 ? po : po.a ? { a: 1, k: po.k.map(k => ({ ...k, s: k.s.map(v => v * z.a), ...(k.ei ? { ei: k.ei.map(v => v * z.a), eo: k.eo.map(v => v * z.a) } : {}) })) } : { a: 0, k: po.k * z.a }; return { ...lay(z.t, ks), text: { ...z, z: fs } }; });
}

/* ---------- Skript schreiben ---------- */
const aeAsc = s => JSON.stringify(String(s)).replace(/[\u007f-\uffff]/g, c => '\\u' + c.charCodeAt(0).toString(16).padStart(4, '0')), aeZ = v => String(loR(v, 4)), aeA = v => Array.isArray(v) ? '[' + v.map(aeA).join(',') + ']' : aeZ(v);
/* Dateinamen ohne Umlaute und Sonderzeichen, damit jedes Entpackprogramm sie gleich schreibt */
const aeDatei = s => String(s).replace(/ä/g, 'ae').replace(/ö/g, 'oe').replace(/ü/g, 'ue').replace(/Ä/g, 'Ae').replace(/Ö/g, 'Oe').replace(/Ü/g, 'Ue').replace(/ß/g, 'ss').normalize('NFD').replace(/[\u0300-\u036f]/g, '').replace(/[^\w-]+/g, '_').replace(/^_+|_+$/g, '').slice(0, 40) || 'Film';
const AEBM = ['NORMAL', 'MULTIPLY', 'SCREEN', 'OVERLAY', 'DARKEN', 'LIGHTEN', 'COLOR_DODGE', 'COLOR_BURN', 'HARD_LIGHT', 'SOFT_LIGHT', 'DIFFERENCE', 'EXCLUSION', 'HUE', 'SATURATION', 'COLOR', 'LUMINOSITY'];
/* Teil des Skripts, der immer gleich ist. Beim Anfügen an eine Gruppe werden in After Effects ältere Verweise auf deren Teile ungültig, darum wird jeder Teil fertig eingestellt, bevor der nächste kommt */
const AEKOPF = String.raw`
  var BI = KeyframeInterpolationType.BEZIER, LI = KeyframeInterpolationType.LINEAR, warn = 0, warnText = "";
  function merke(e) { warn++; if (!warnText) { warnText = e.toString() + (e.line ? " (" + e.line + ")" : ""); } }
  /* Werte mit Schluesselbildern: Bild, Wert, Tempo hinein, Tempo hinaus */
  function Reihe() { this.t = []; this.v = []; this.i = []; this.o = []; this.halt = false; }
  Reihe.prototype.k = function (t, v, i, o) { this.t.push(t / FPS); this.v.push(v); this.i.push(i || null); this.o.push(o || null); };
  function form(v, zu) {
    var s = new Shape(), p = [], a = [], b = [], n;
    for (n = 0; n < v.length; n += 6) { p.push([v[n], v[n + 1]]); a.push([v[n + 2], v[n + 3]]); b.push([v[n + 4], v[n + 5]]); }
    s.vertices = p; s.inTangents = a; s.outTangents = b; s.closed = zu;
    return s;
  }
  function ecken(v, zu) {
    var w = [], n;
    for (n = 0; n < v.length; n += 2) { w.push(v[n], v[n + 1], 0, 0, 0, 0); }
    return form(w, zu);
  }
  function ease(v, n) {
    var r = [], j;
    for (j = 0; j < n; j++) { r.push(new KeyframeEase(j < v.length ? v[j] * FPS : 0, 33.3333)); }
    return r;
  }
  function setze(p, w) {
    var n, j, raum, dim, null0, typ;
    if (!(w instanceof Reihe)) { p.setValue(w); return; }
    p.setValuesAtTimes(w.t, w.v);
    typ = p.propertyValueType;
    raum = typ === PropertyValueType.TwoD_SPATIAL || typ === PropertyValueType.ThreeD_SPATIAL;
    dim = typ === PropertyValueType.ThreeD ? 3 : (typ === PropertyValueType.TwoD ? 2 : 1);
    if (raum) {
      null0 = typ === PropertyValueType.TwoD_SPATIAL ? [0, 0] : [0, 0, 0];
      for (j = 1; j <= w.t.length; j++) {
        p.setSpatialAutoBezierAtKey(j, false);
        p.setSpatialContinuousAtKey(j, false);
        p.setSpatialTangentsAtKey(j, null0, null0);
      }
    }
    for (n = 1; n <= w.t.length; n++) {
      if (w.halt) {
        p.setInterpolationTypeAtKey(n, KeyframeInterpolationType.HOLD, KeyframeInterpolationType.HOLD);
      } else if (w.i[n - 1]) {
        p.setInterpolationTypeAtKey(n, BI, BI);
        p.setTemporalAutoBezierAtKey(n, false);
        p.setTemporalContinuousAtKey(n, false);
        p.setTemporalEaseAtKey(n, ease(w.i[n - 1], dim), ease(w.o[n - 1], dim));
      } else {
        p.setInterpolationTypeAtKey(n, LI, LI);
      }
    }
  }
  function lage(y, a, p, s, r, o) {
    var g = y.property("ADBE Transform Group");
    setze(g.property("ADBE Anchor Point"), a);
    setze(g.property("ADBE Position"), p);
    if (s) { setze(g.property("ADBE Scale"), s); }
    if (r) { setze(g.property("ADBE Rotate Z"), r); }
    if (o !== null) { setze(g.property("ADBE Opacity"), o); }
  }
  function zeit(y, name, a, b, start) {
    y.name = name;
    y.startTime = start / FPS;
    y.inPoint = a / FPS;
    y.outPoint = b / FPS;
    return y;
  }
  function eltern(y, z) { y.setParentWithJump(z); }
  /* Ganze Komposition an ein Null-Objekt haengen */
  function haenge(C, z) {
    var i, y;
    for (i = 1; i <= C.numLayers; i++) { y = C.layer(i); if (y.index !== z.index && !y.parent) { eltern(y, z); } }
  }
  function maske(y, art, w) {
    var m = y.property("ADBE Mask Parade").addProperty("ADBE Mask Atom");
    setze(m.property("ADBE Mask Shape"), w);
    m.maskMode = art;
  }
  function gruppe(G, name) { var g = G.addProperty("ADBE Vector Group"); g.name = name; return g.property("ADBE Vectors Group"); }
  function drehe(g, a, p, s, r, sk) {
    var t = g.property("ADBE Vector Transform Group");
    setze(t.property("ADBE Vector Anchor"), a);
    setze(t.property("ADBE Vector Position"), p);
    setze(t.property("ADBE Vector Scale"), s);
    setze(t.property("ADBE Vector Rotation"), r);
    if (sk !== null) { setze(t.property("ADBE Vector Skew"), sk); }
  }
  function pfad(g, w) { setze(g.addProperty("ADBE Vector Shape - Group").property("ADBE Vector Shape"), w); }
  function flaeche(g, c, o, regel) {
    var f = g.addProperty("ADBE Vector Graphic - Fill");
    f.property("ADBE Vector Fill Rule").setValue(regel);
    setze(f.property("ADBE Vector Fill Color"), c);
    setze(f.property("ADBE Vector Fill Opacity"), o);
  }
  function kontur(g, c, o, w, ende, ecke, spitz, strich) {
    var f = g.addProperty("ADBE Vector Graphic - Stroke"), d, n, i;
    setze(f.property("ADBE Vector Stroke Color"), c);
    setze(f.property("ADBE Vector Stroke Opacity"), o);
    setze(f.property("ADBE Vector Stroke Width"), w);
    f.property("ADBE Vector Stroke Line Cap").setValue(ende);
    f.property("ADBE Vector Stroke Line Join").setValue(ecke);
    if (ecke === 1) { f.property("ADBE Vector Stroke Miter Limit").setValue(spitz); }
    if (strich) {
      n = ["ADBE Vector Stroke Dash 1", "ADBE Vector Stroke Gap 1", "ADBE Vector Stroke Dash 2", "ADBE Vector Stroke Gap 2", "ADBE Vector Stroke Dash 3", "ADBE Vector Stroke Gap 3"];
      try {
        d = f.property("ADBE Vector Stroke Dashes");
        for (i = 0; i < strich.length - 1; i++) { setze(d.addProperty(n[i]), strich[i]); }
        /* Der Versatz ist verborgen, bis er hinzugefuegt wird. Null ist schon voreingestellt */
        if (strich[strich.length - 1] !== 0) { setze(d.addProperty("ADBE Vector Stroke Offset"), strich[strich.length - 1]); }
      } catch (e) { merke(e); }
    }
  }
  function text(C, s, schrift, gr, c, al) {
    var y = C.layers.addText(s), p = y.property("ADBE Text Properties").property("ADBE Text Document"), d = p.value;
    d.resetCharStyle();
    d.resetParagraphStyle();
    d.font = schrift;
    d.fontSize = gr;
    d.applyFill = true;
    d.fillColor = c;
    d.applyStroke = false;
    d.justification = al;
    p.setValue(d);
    return y;
  }
  function mische(y, m) { y.blendingMode = m; }
  function datei(pfad) { return new File(ORT.fsName + "/" + pfad); }
  function lade(pfad, name, folge) {
    var io = new ImportOptions(datei(pfad)), it;
    if (io.canImportAs(ImportAsType.FOOTAGE)) { io.importAs = ImportAsType.FOOTAGE; }
    if (folge) { io.sequence = true; io.forceAlphabetical = false; }
    it = app.project.importFile(io);
    it.name = name;
    it.parentFolder = MAPPE;
    if (it.hasVideo && it.mainSource.hasAlpha) { it.mainSource.alphaMode = AlphaMode.STRAIGHT; }
    if (folge) { it.mainSource.conformFrameRate = FPS; }
    return it;
  }
  function komp(name, w, h) { var c = app.project.items.addComp(name, w, h, 1, DAUER, FPS); c.parentFolder = MAPPE; return c; }
`;
const aeWav = L => { const n = L[0].length, b = new ArrayBuffer(44 + n * 4), v = new DataView(b), s = (o, t) => { for (let i = 0; i < 4; i++) v.setUint8(o + i, t.charCodeAt(i)); }; s(0, 'RIFF'); v.setUint32(4, 36 + n * 4, true); s(8, 'WAVE'); s(12, 'fmt '); v.setUint32(16, 16, true); v.setUint16(20, 1, true); v.setUint16(22, 2, true); v.setUint32(24, 48000, true); v.setUint32(28, 192000, true); v.setUint16(32, 4, true); v.setUint16(34, 16, true); s(36, 'data'); v.setUint32(40, n * 4, true); for (let i = 0, o = 44; i < n; i++) for (const c of L) { v.setInt16(o, Math.round(clamp(c[i], -1, 1) * 32767), true); o += 2; } return new Uint8Array(b); };
/* Bild als Datei, die auch ein altes After Effects lesen kann: PNG oder einfaches JPEG, sonst neu als PNG */
async function aeBytes(a) { const kopf = /^data:image\/(png|jpeg);base64,/.exec(a.p), roh = kopf && new Uint8Array(await anBlob(a.p).arrayBuffer()), exif = roh && kopf[1] === 'jpeg' && String.fromCharCode(...roh.subarray(0, 4000)).includes('Exif'), s = roh && headSize(a.p); if (roh && !exif && s && s[0] === a.w && s[1] === a.h) return { data: roh, e: kopf[1] === 'png' ? 'png' : 'jpg' }; const im = await aeLade(a.p), c = document.createElement('canvas'); c.width = a.w; c.height = a.h; c.getContext('2d').drawImage(im, 0, 0, a.w, a.h); return { data: new Uint8Array(await (await toBlob(c, 'image/png')).arrayBuffer()), e: 'png' }; }
/* Matrix einer Ebene zu einem Bild */
function aeAt(q, t) { if (!q) return null; if (!q.a) return [].concat(q.k); const K = q.k; let i = 0; while (i + 1 < K.length && K[i + 1].t <= t) i++; const a = K[i], b = K[i + 1]; if (!b || t <= a.t) return a.s; const d = b.t - a.t, u = (t - a.t) / d; return a.s.map((v, j) => { const w = b.s[j], l = w - v; if (!a.eo) return v + l * u; /* Ort: Tempo gilt der ganzen Strecke */ const raum = q.raum, L = raum ? Math.hypot(...b.s.map((e, n) => e - a.s[n])) : 0, s0 = raum ? L && a.eo[0] * d / L * l : (a.eo[j] || 0) * d, s1 = raum ? L && b.ei[0] * d / L * l : (b.ei[j] || 0) * d; return v + l * u + u * (1 - u) * ((s0 - l) * (1 - u) + (l - s1) * u); }); }
const aeMat = (ks, t) => { const [ax, ay] = aeAt(ks.a, t), [px, py] = aeAt({ ...ks.p, raum: 1 }, t), [sx, sy] = aeAt(ks.s, t), r = aeAt(ks.r, t)[0], k = ks.sk ? -aeAt(ks.sk, t)[0] : 0; return mul(mT(px, py), mul(mR(r), mul([1, 0, Math.tan(k * D2R), 1, 0, 0], mul([sx / 100, 0, 0, sy / 100, 0, 0], mT(-ax, -ay))))); };
/* Scheren kennt After Effects nur in Formen. Für Bilder und Texte: Matrix = Drehen · Strecken (Null-Objekt) mal Drehen (Ebene) */
function aeScher(ks, von, bis) {
  const at = [], N1 = [], L1 = [], S2 = []; let vor = null; for (let t = von; t < bis; t++) { const [a, b, c, d] = aeMat({ ...ks }, t), E = (a + d) / 2, F = (a - d) / 2, G = (b + c) / 2, H = (b - c) / 2, Q = Math.hypot(E, H), R = Math.hypot(F, G), a1 = Math.atan2(G, F), a2 = Math.atan2(H, E); let th = (a1 + a2) / 2, ph = (a2 - a1) / 2, sx = Q + R, sy = Q - R; /* M = Drehen(th) · (sx, sy) · Drehen(ph) */
    if (vor) { let best = null; for (const [T1, P1, X, Y] of [[th, ph, sx, sy], [th + Math.PI / 2, ph - Math.PI / 2, sy, sx], [th + Math.PI, ph + Math.PI, sx, sy], [th - Math.PI / 2, ph + Math.PI / 2, sy, sx]]) { const n = v => Math.round(v / (2 * Math.PI)) * 2 * Math.PI, t1 = T1 - n(T1 - vor[0]), p1 = P1 - n(P1 - vor[1]), e = Math.abs(t1 - vor[0]) + Math.abs(p1 - vor[1]); if (!best || e < best[4]) best = [t1, p1, X, Y, e]; } [th, ph, sx, sy] = best; } vor = [th, ph]; at.push(t); N1.push([th / D2R]); L1.push([ph / D2R]); S2.push([sx * 100, sy * 100]); }
  if (at.length === 1) { at.push(at[0] + 1); for (const q of [N1, L1, S2]) q.push(q[0]); } aeH = new Set(); try { return { r: loProp(N1, at, .02, undefined, 'v'), s: loProp(S2, at, .02, v => [loR(v[0]), loR(v[1]), 100], 'v'), l: loProp(L1, at, .02, undefined, 'v') }; } finally { aeH = null; }
}

function aeSkript(J, o) {
  const Z = [], ein = [], ueber = J.zoom > 1.01 ? Math.min(4, J.zoom) : 1, byId = new Map(J.assets.map(a => [a.id, a])), pfade = [], benutzt = new Map(), S0 = new Map(), schriften = new Map(); let nv = 0, nk = 0, wahl = false;
  const art = { n: v => aeA(v), z: v => aeA(Array.isArray(v) ? v[0] : v), f: v => { const r = []; if (v.i.every(p => !p[0] && !p[1]) && v.o.every(p => !p[0] && !p[1])) return `ecken(${aeA(v.v.flat())},${v.c ? 'true' : 'false'})`; v.v.forEach((p, i) => r.push(p[0], p[1], v.i[i][0], v.i[i][1], v.o[i][0], v.o[i][1])); return `form(${aeA(r)},${v.c ? 'true' : 'false'})`; } };
  /* Wert ausgeben. Bewegte Werte bekommen eine eigene Variable, je Schlüsselbild eine Zeile */
  const W = (R, q, a = 'n', fak = 1) => { const m = v => fak === 1 ? v : Array.isArray(v) ? v.map(m) : typeof v === 'object' ? { ...v, v: m(v.v), i: m(v.i), o: m(v.o) } : v * fak; if (!q.a) return art[a](m(q.k)); const n = 'w' + (++nv); R.push(`var ${n} = new Reihe();`); if (q.hart) R.push(`${n}.halt = true;`); for (const k of q.k) { nk++; const v = a === 'f' ? k.s[0] ?? k.s : k.s; R.push(`${n}.k(${aeZ(k.t)}, ${art[a](m(v))}${k.ei ? `, ${aeA(m(k.ei))}, ${aeA(m(k.eo))}` : ''});`); } return n; };
  const fest = k => ({ a: 0, k }), leer = (q, v) => !q.a && [].concat(q.k).every((e, i) => Math.abs(e - [].concat(v)[i]) < 1e-3), zwei = q => q.a ? { a: 1, k: q.k.map(k => ({ ...k, s: k.s.slice(0, 2) })) } : fest(q.k.slice(0, 2));
  const lage = (R, y, ks, neu = {}) => { const k = { ...ks, ...neu }; R.push(`lage(${y}, ${W(R, k.a)}, ${W(R, k.p)}, ${leer(k.s, [100, 100, 100]) ? 'null' : W(R, k.s)}, ${leer(k.r, 0) ? 'null' : W(R, k.r, 'z')}, ${leer(k.o, 100) ? 'null' : W(R, k.o, 'z')});`); };
  /* Bild, Bildfolge, Vorkomposition oder Text lagern. Gescherte Ebenen hängen an einem Null-Objekt */
  const lagere = (R, l) => { if (!l.ks.sk) return lage(R, 'y', l.ks); const q = aeScher(l.ks, l.ip, l.op); lage(R, 'y', l.ks, { p: fest([0, 0, 0]), s: fest([100, 100, 100]), r: q.l }); R.push(`z = zeit(C.layers.addNull(), ${aeAsc(l.nm + ' (Bewegung)')}, ${l.ip}, ${l.op}, 0);`); lage(R, 'z', l.ks, { a: fest([0, 0, 0]), s: q.s, r: q.r, o: fest(100) }); R.push('eltern(y, z);'); };
  const Fo = (R, l, fak = 1) => (l.masksProperties || []).forEach((m, i) => R.push(`maske(y, MaskMode.${i ? 'INTERSECT' : 'ADD'}, ${W(R, m.pt, 'f', fak)});`));
  const farbe = q => q.a ? q : fest(q.k), stand = l => `${aeAsc(l.nm)}, ${l.ip}, ${l.op}, ${l.seq ? l.ip : 0}`;
  function ebene(l) {
    if (l.wahl) { if (!l.tx) return l.wahl.flatMap(ebene); wahl = true; const a = l.wahl.flatMap(ebene), b = l.tx.flatMap(ebene); return ['if (TEXT) {', ...b, '} else {', ...a, '}']; }
    const R = [`/* ${l.nm.replace(/[^\x20-\x7e]|\*\//g, '_').slice(0, 60)} */`];
    if (l.ty === 4) { R.push(`y = zeit(C.layers.addShape(), ${stand(l)});`, 'G = y.property("ADBE Root Vectors Group");'); if (l.ks.sk) R.push('g = gruppe(G, "Bewegung");', 'G = g;');
      l.shapes.forEach((s, i) => { R.push(`g = gruppe(G, ${aeAsc(s.nm)});`); const tr = s.it[s.it.length - 1]; for (const e of s.it) { if (e.ty === 'sh') R.push(`pfad(g, ${W(R, e.ks, 'f')});`); if (e.ty === 'fl') R.push(`flaeche(g, ${W(R, e.c)}, ${W(R, e.o, 'z')}, ${e.r});`); if (e.ty === 'st') { const d = (e.d || []).length > 7 ? [...e.d.slice(0, 6), e.d[e.d.length - 1]] : e.d; R.push(`kontur(g, ${W(R, e.c)}, ${W(R, e.o, 'z')}, ${W(R, e.w, 'z')}, ${e.lc}, ${e.lj}, ${aeZ(e.ml)}, ${d ? '[' + d.map(q => W(R, q.v, 'z')).join(', ') + ']' : 'null'});`); } }
        if (!(leer(tr.p, [0, 0]) && leer(tr.a, [0, 0]) && leer(tr.s, [100, 100]) && leer(tr.r, 0) && leer(tr.sk, 0))) R.push(`drehe(G.property(${i + 1}), ${W(R, tr.a)}, ${W(R, tr.p)}, ${W(R, tr.s)}, ${W(R, tr.r, 'z')}, ${leer(tr.sk, 0) ? 'null' : W(R, tr.sk, 'z')});`); });
      if (l.ks.sk) { const k = l.ks; R.push(`drehe(y.property("ADBE Root Vectors Group").property(1), ${W(R, zwei(k.a))}, ${W(R, zwei(k.p))}, ${W(R, zwei(k.s))}, ${W(R, k.r, 'z')}, ${W(R, k.sk, 'z')});`); lage(R, 'y', { ...LOKS(), o: k.o }); } else lage(R, 'y', l.ks); Fo(R, l);
    } else if (l.ty === 5) { const t = l.text; schriften.set(t.f, t); R.push(`y = zeit(text(C, ${aeAsc(t.t)}, ${aeAsc(t.f)}, ${aeZ(t.z)}, ${aeA(loCol(t.c))}, ParagraphJustification.${{ c: 'CENTER', r: 'RIGHT' }[t.al] || 'LEFT'}_JUSTIFY), ${stand(l)});`); lagere(R, l);
    } else if (l.ty === 2) { const a = byId.get(l.refId); if (!benutzt.has(a.id)) benutzt.set(a.id, { a, nm: l.nm }); R.push(`y = zeit(C.layers.add(B[${aeAsc(a.id)}]${l.seq ? '' : ', DAUER'}), ${stand(l)});`); lagere(R, l);
    } else if (l.ty === 0) { const n = comp(byId.get(l.refId).layers, l.nm); R.push(`y = zeit(C.layers.add(K[${n}]), ${stand(l)});`); lage(R, 'y', l.ks, ueber > 1 ? { s: fest([100 / ueber, 100 / ueber, 100]) } : {}); Fo(R, l, ueber); }
    if (l.bm) R.push(`mische(y, BlendingMode.${AEBM[l.bm]});`); return R;
  }
  /* Vorkomposition. Fährt die Kamera nah heran, wird sie größer angelegt, damit sie scharf bleibt */
  function comp(L, nm) { const R = [], n = S0.size + 1; S0.set(n, 1); const q = [...L].reverse().map(ebene); R.push(`K[${n}] = C = komp(${aeAsc(nm + ' (Gruppe ' + n + ')')}, ${Math.round(o.z.w * ueber)}, ${Math.round(o.z.h * ueber)});`); Z.push(fn(R)); for (const e of q) Z.push(fn([`C = K[${n}];`, ...e])); if (ueber > 1) Z.push(fn([`C = K[${n}];`, `z = zeit(C.layers.addNull(), ${aeAsc('Größe')}, 0, BILDER, 0);`, `lage(z, [0,0,0], [0,0,0], [${aeZ(ueber * 100)},${aeZ(ueber * 100)},100], null, null);`, 'haenge(C, z);'])); return n; }
  const fn = R => '  A.push(function () {\n    var C, y, z, g, G;\n    ' + R.join('\n    ') + '\n  });';
  const H = J.L.map(ebene), haupt = H.map(e => fn(['C = HAUPT;', ...e]));
  if (J.kam) { const R = ['C = HAUPT;', `z = zeit(C.layers.addNull(), ${aeAsc(spT('Kamera'))}, 0, BILDER, 0);`]; lage(R, 'z', J.kam); R.push('haenge(C, z);'); haupt.push(fn(R)); }
  const lad = []; for (const [id, { a, nm }] of benutzt) { const n = aeDatei(nm) + '_' + (pfade.length + 1); if (a.seq) { pfade.push({ a, p: i => `bilder/${n}/${n}_${String(i + 1).padStart(4, '0')}.png`, n: a.seq.length }); lad.push([id, `bilder/${n}/${n}_0001.png`, nm, true]); } else { const q = { a, basis: `bilder/${n}` }; pfade.push(q); lad.push([id, q, nm, false]); } }
  return { Z, haupt, lad, pfade, schriften, wahl, keys: nk };
}

async function aeFilm(D1, A, U, cam, z, N, f, k, bg, step, name) {
  aeNr = 0; try {
    const J = await anLottie(D1, A, U, cam, z, N, f, k, bg, step, true), S1 = aeSkript(J, { z }), F = [], kurz = aeDatei(name), sag = (s, ...v) => aeAsc(spT(s).replace(/\{(\d)\}/g, (_, i) => v[i]));
    for (const q of S1.pfade) if (q.basis) { const b = await aeBytes(q.a); q.name = `${q.basis}.${b.e}`; F.push({ name: q.name, data: b.data }); } else for (let i = 0; i < q.n; i++) F.push({ name: q.p(i), data: q.a.seq[i] });
    const pcm = toList(D1).length ? await toMix(D1) : null, ton = pcm ? 'ton.wav' : ''; if (ton) F.push({ name: ton, data: aeWav(pcm) });
    const fehlt = []; for (const t of S1.schriften.values()) { if (!t.u) { fehlt.push(t.n); continue; } const u = window.FONTDATA?.[t.u], b = u ? Uint8Array.from(atob(u), c => c.charCodeAt(0)) : new Uint8Array(await (await fetch(t.u)).arrayBuffer()); F.push({ name: 'schriften/' + t.u.split('/').pop(), data: b }); }
    const lad = S1.lad.map(([id, p, nm, sq]) => [id, p.name || p, nm, sq]), namen = [...S1.schriften.values()].map(t => t.n), proben = [...lad.map(l => l[1]), ...(ton ? [ton] : [])];
    const hex = bg ? loCol(bg) : [0, 0, 0], js = `/* YugoArt: ${kurz}
   After Effects CS4 (9.0) or later. File > Scripts > Run Script File
   After Effects CS4 (9.0) oder neuer. Datei > Skripten > Skriptdatei ausfuehren */
(function () {
  var FPS = ${aeZ(f)}, BILDER = ${N}, DAUER = BILDER / FPS, A = [], B = {}, K = [], MAPPE, HAUPT, ORT, TEXT = false, i, y, fehler = "", PROBEN = [];
${proben.map(p => `  PROBEN.push(${aeAsc(p)});`).join('\n')}
${AEKOPF}
  if (parseFloat(app.version) < 9) { alert(${sag('Dieses Skript braucht After Effects CS4 oder neuer.')}); return; }
  function vollstaendig(o) { var j; if (!o) { return false; } for (j = 0; j < PROBEN.length; j++) { if (!(new File(o.fsName + "/" + PROBEN[j])).exists) { return false; } } return true; }
  ORT = (new File($.fileName)).parent;
  if (PROBEN.length && !vollstaendig(ORT)) {
    alert(${sag('Die Bilder zu diesem Skript fehlen. Bitte zuerst die ganze ZIP-Datei entpacken und danach den entpackten Ordner auswählen.')});
    ORT = Folder.selectDialog(${sag('Ordner mit dem Skript und dem Ordner „bilder“ auswählen')});
    if (!ORT) { return; }
    if (!vollstaendig(ORT)) { alert(${sag('In diesem Ordner fehlen die Bilder. Es wurde nichts angelegt.')}); return; }
  }
${S1.wahl ? `  TEXT = confirm(${[sag('Texte bearbeitbar anlegen?'), sag('Ja: Du kannst sie in After Effects ändern. Diese Schriften müssen installiert sein: {0}', namen.join(', ')), sag('Nein: Die Texte werden zu Formen und sehen genau aus wie in YugoArt.')].join(' + "\\n\\n" + ')});\n` : ''}
${[...S1.Z, ...S1.haupt].join('\n')}

  app.beginUndoGroup("YugoArt");
  try {
    if (!app.project) { app.newProject(); }
    MAPPE = app.project.items.addFolder(${aeAsc('YugoArt ' + name)});
    app.beginSuppressDialogs();
    try {
${lad.map(l => `      B[${aeAsc(l[0])}] = lade(${aeAsc(l[1])}, ${aeAsc(l[2])}, ${l[3]});`).join('\n')}${ton ? `\n      B.ton = lade("${ton}", ${sag('Ton')}, false);` : ''}
    } finally { app.endSuppressDialogs(false); }
    HAUPT = komp(${aeAsc(name)}, ${z.w}, ${z.h});
    HAUPT.bgColor = ${aeA(hex)};
${ton ? `    y = HAUPT.layers.add(B.ton);\n    y.name = ${sag('Ton')};\n` : ''}${bg ? `    zeit(HAUPT.layers.addSolid(${aeA(hex)}, ${sag('Hintergrund')}, ${z.w}, ${z.h}, 1, DAUER), ${sag('Hintergrund')}, 0, BILDER, 0);\n` : ''}    for (i = 0; i < A.length; i++) { A[i](); }
    if (HAUPT.openInViewer) { HAUPT.openInViewer(); }
  } catch (e) { fehler = e.toString() + (e.line ? " (" + e.line + ")" : ""); }
  app.endUndoGroup();
  if (fehler) { alert(${sag('Beim Aufbauen gab es einen Fehler. Bitte diese Meldung weitergeben:')} + "\\n\\nAE " + app.version + "\\n" + fehler); }
  else if (warn) { alert(${sag('Fertig, aber nicht alles ließ sich übernehmen:')} + "\\n\\n" + warn + " x " + warnText); }
  else { alert(${sag('Fertig. Die Komposition liegt im Projektfenster:')} + "\\n\\n" + HAUPT.name); }
})();
`;
    const jsx = new TextEncoder().encode(js), keys = S1.keys, bild = J.bild; if (!F.length) { const b = new Blob([jsx], { type: 'text/plain' }); return { name: kurz + '.jsx', blob: b, info: mbOf(b), keys, bild }; }
    F.unshift({ name: kurz + '.jsx', data: jsx }, { name: 'LIESMICH.txt', data: new TextEncoder().encode('\ufeff' + [spT('1. Diese ZIP-Datei ganz entpacken.'), spT('2. In After Effects: Datei › Skripten › Skriptdatei ausführen, dann die Datei {0} wählen.').replace('{0}', kurz + '.jsx'), spT('3. Danach das Projekt in After Effects speichern. Der Ordner „bilder“ muss dort bleiben, wo er liegt.'), ...(namen.length ? [spT('Für bearbeitbare Texte vorher diese Schriften installieren:') + ' ' + namen.join(', ') + '.' + (namen.length > fehlt.length ? ' ' + spT('Sie liegen im Ordner „schriften“.') : '')] : [])].join('\r\n\r\n') + '\r\n') }); const b = zip(F); return { name: kurz + '-after-effects.zip', blob: b, info: mbOf(b), keys, bild };
  } finally { aeH = null; aeBild.clear(); }
}
