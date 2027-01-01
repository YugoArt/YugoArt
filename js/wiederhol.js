'use strict';
/* Wiederholungen, Objekte entlang eines Pfads, Verflechten und Hülle: Objekte vom Typ „live“.
   Die Vorlage liegt in items, die Kopien werden daraus gerechnet.
   rep: m = Lage, x und y = Mitte oder Achse vor m, art = rad | gri | mir
   weg: items[0] ist der Pfad, der Rest wird darauf verteilt
   flecht: pk = angeklickte Stellen, an denen die Reihenfolge wechselt
   huelle: g = Gitter wie beim Verlaufsgitter, b = Rahmen der Vorlage vor m */

const REPN = { rad: 'Wiederholung im Kreis', gri: 'Wiederholung als Raster', mir: 'Gespiegelte Wiederholung' };
const LIVEID = new Set(['rep', 'weg', 'flecht']); /* hier bleiben die Teile in der Zeichnung anklickbar */
const mFlip = m => m[0] * m[3] - m[1] * m[2] < 0;
/* Kopie an neue Lage setzen; Verläufe und Muster drehen sich mit */
function repCopy(c, T0) {
  const o = clone(c), turn = Math.abs(T0[0] - 1) + Math.abs(T0[1]) + Math.abs(T0[2]) + Math.abs(T0[3] - 1) > 1e-9; if (!turn) return xf(o, T0);
  const V = []; (function go(q) { if (q.items) q.items.forEach(go); if (q.clip) go(q.clip); if (isLeaf(q) && q.attrs?.some(a => a.g || a.ang !== undefined && a.k === 'fill')) V.push([q, gradBox(q)]); })(o);
  xf(o, T0); const w = Math.atan2(T0[1], T0[0]) / D2R, fl = mFlip(T0);
  for (const [q, b] of V) { const n = gradBox(q); if (!b || !n) continue; for (const a of q.attrs) { if (a.g) { const A = ap(T0, b.x + a.g[0] * b.w, b.y + a.g[1] * b.h), B = ap(T0, b.x + a.g[2] * b.w, b.y + a.g[3] * b.h); a.g = [(A.x - n.x) / (n.w || 1), (A.y - n.y) / (n.h || 1), (B.x - n.x) / (n.w || 1), (B.y - n.y) / (n.h || 1)]; } else if (a.k === 'fill' && a.ang !== undefined && !fl) a.ang += w; } } return o;
}
/* Abbildungen aller Kopien vor m, die erste ist immer die Vorlage */
function repMs(it) {
  const L = [], { x, y } = it, n = Math.max(1, it.n | 0);
  if (it.art === 'rad') { const sp = it.span ?? 360, full = Math.abs(sp) >= 360; for (let k = 0; k < Math.min(n, 720); k++) { const a = sp * k / (full ? n : Math.max(1, n - 1)), R = mR(a, x, y); if (it.turn === false) { const p = ap(R, it.ox, it.oy); L.push(mT(p.x - it.ox, p.y - it.oy)); } else L.push(R); } }
  else if (it.art === 'gri') { const nx = clamp(it.nx | 0, 1, 200), ny = clamp(it.ny | 0, 1, 200), dx = it.w0 + it.gx, dy = it.h0 + it.gy; for (let r = 0; r < ny; r++) for (let c = 0; c < nx && L.length < 3000; c++) { const q = mT(c * dx + (it.off === 'r' && r % 2 ? dx / 2 : 0), r * dy + (it.off === 'c' && c % 2 ? dy / 2 : 0)), fx = it.fx2 && c % 2, fy = it.fy2 && r % 2; L.push(fx || fy ? mul(q, mS(fx ? -1 : 1, fy ? -1 : 1, x, y)) : q); } }
  else { const R = a => mul(mul(mR(a, x, y), mS(1, -1, x, y)), mR(-a, x, y)), A = R(it.a), B = R(it.a + 90); L.push([1, 0, 0, 1, 0, 0], A); if (it.quad) L.push(B, mul(A, B)); } return L;
}
function repItems(it) { const M = it.m, Q = inv(M), L = repMs(it).map((t, k) => k ? it.items.map(c => repCopy(c, mul(mul(M, t), Q))) : it.items.map(clone)); if (it.rev) L.reverse(); return L.flat(); }

/* ---------- Entlang eines Pfads ---------- */
function wegItems(it) {
  const [p, ...O] = it.items, out = it.zeig === false ? [] : [clone(p)], S0 = geo(p).map(s => ({ s, T: lut(s) })).filter(q => q.T.len > .01); if (!S0.length || !O.length) return out;
  const tot = S0.reduce((a, q) => a + q.T.len, 0), n = clamp(it.n | 0, 1, 1500), a0 = (it.a ?? 0) / 100, a1 = (it.e ?? 100) / 100, ring = S0.length === 1 && S0[0].s.closed && Math.abs(a1 - a0) > .9999, B = O.map(o => bounds(o)), W = [];
  for (let k = 0; k < n; k++) { const t = n === 1 ? (a0 + a1) / 2 : k / (ring ? n : n - 1); let d = n === 1 && !ring ? t * tot : lerp(a0, a1, t) * tot, q = S0[0]; for (const z of S0) { q = z; if (d <= z.T.len + 1e-6) break; d -= z.T.len; } const l = Math.min(d, q.T.len), e = Math.max(.2, q.T.len / 400), u = atLen(q.T, Math.max(0, l - e)), v = atLen(q.T, Math.min(q.T.len, l + e)), c = atLen(q.T, l); W.push({ x: c.x, y: c.y, a: Math.hypot(v.x - u.x, v.y - u.y) > 1e-6 ? Math.atan2(v.y - u.y, v.x - u.x) : c.a, t: n > 1 ? k / (n - 1) : 0 }); }
  const r = rng(it.sd || 3); W.forEach((w, k) => { const i = it.mix ? Math.floor(r() * O.length) % O.length : k % O.length, b = B[i]; if (!b) return; const z = lerp(it.z0 ?? 100, it.z1 ?? 100, w.t) / 100 * (1 + (r() - .5) * (it.jit || 0) / 100), h = it.sh || 0; if (Math.abs(z) < 1e-4) return;
    out.push(repCopy(O[i], mul(mT(w.x + Math.sin(w.a) * h, w.y - Math.cos(w.a) * h), mul(mR((it.ori === false ? 0 : w.a / D2R) + (it.r || 0) + (r() - .5) * (it.jit || 0) * 1.8), mul(mS(z, z), mT(-b.x - b.w / 2, -b.y - b.h / 2)))))); }); return out;
}

/* ---------- Verflechten ---------- */
/* Fläche, die ein Teil wirklich bedeckt, samt Konturen */
function flFl(o) {
  const all = []; for (const l of deepLeaves(o)) { const H = l.type === 'text' ? headOf(l) || l : l, g = geo(l), c = g.filter(s => s.closed), A = l.type === 'image' ? [{ on: true, k: 'fill' }] : H.attrs.filter(a => a.on); if (c.length && A.some(a => a.k === 'fill')) all.push(...ClipperLib.Clipper.SimplifyPolygons(toClip(flat(c)), l.type === 'text' || l.fr === 'nonzero' ? 1 : 0)); for (const a of A) if (a.k === 'stroke' && a.width > 0) all.push(...ClipperLib.Clipper.SimplifyPolygons(toClip(flat(strokeOutline(g, a))), 1)); } return clipUnion(all);
}
const clipDo = (a, b, k) => { const c = new ClipperLib.Clipper(), r = new ClipperLib.Paths(); c.AddPaths(a, 0, true); c.AddPaths(b, 1, true); c.Execute(k, r, 1, 1); return r; };
/* Zusammenhängende Überlappung der obersten zwei Teile an der Stelle p */
function flAt(it, p) {
  const A = (it._f ||= it.items.map(flFl)), q = [], hit = P0 => { const pt = { X: Math.round(p.x * SC), Y: Math.round(p.y * SC) }; let n = 0; for (const s of P0) if (ClipperLib.Clipper.PointInPolygon(pt, s)) n += ClipperLib.Clipper.Orientation(s) ? 1 : -1; return n > 0; }; for (let i = it.items.length - 1; i >= 0 && q.length < 2; i--) if (hit(A[i])) q.push(i); if (q.length < 2) return null;
  const R = splitParts(fromClip(clipDo(A[q[0]], A[q[1]], 0)).map(s => polySub(s))), r = R.find(s => inRegion(s, p)); return r && { ob: q[0], un: q[1], F: r.F };
}
function flechtItems(it) {
  const w = { ...it, items: it.items.map(clone) }, out = w.items.slice(), seen = [], own = { ...it }; for (const p of it.pk || []) { const r = flAt(own, p); if (!r || seen.some(s => s.ob === r.ob && s.un === r.un && inRegion(s, p))) continue; seen.push(r); const O = new ClipperLib.ClipperOffset(2, .02 * SC), R = new ClipperLib.Paths(); O.AddPaths(toClip(r.F), 2, 0); O.Execute(R, .15 * SC);
    out.push(mk('group', { items: [clone(it.items[r.un])], clip: mkPath(fromClip(R).map(s => polySub(s)), [], { fr: 'nonzero' }) }, [])); } return out;
}
T.flecht = { n: 'Verflechten', key: '', tip: 'Überlappende Objekte auswählen, dann auf eine Überlappung klicken: Was oben lag, geht dort nach unten. Nochmals klicken macht es rückgängig.',
  get() { const s = S(); if (s.length === 1 && s[0].kind === 'flecht') return s[0]; return null; }, tmp: null,
  reg(p) { const it = this.get(); let o = it; if (!o) { const L = ordered().filter(i => !i.hide); if (L.length < 2) return null; o = { items: L }; } const k = last + ui.sel.join(); if (this.k !== k) { this.k = k; this.o = { items: o.items }; } return flAt(this.o, p); },
  down(e) { let it = this.get(); const r = this.reg(e.p); if (!r) { const h = hitTest(e); if (!S().length || h && !ui.sel.includes(h.id)) { if (h) select([h.id], !it && (e.sh || S().length === 1)); else select([]); return; } return toast(S().length > 1 || it ? 'Bitte auf eine Stelle klicken, an der sich zwei Objekte überlappen' : 'Bitte mindestens zwei überlappende Objekte auswählen'); }
    if (!it) { const o = ordered(); replaceWith(o, [it = mk('live', { kind: 'flecht', items: o.map(clone), pk: [] }, [])]); it = this.get() || it; } const n = it.pk.length, O = { items: it.items }; it.pk = it.pk.filter(q => { const a = flAt(O, q); return !(a && a.ob === r.ob && a.un === r.un && inRegion(a, e.p)); }); if (it.pk.length === n) it.pk.push({ x: +e.p.x.toFixed(3), y: +e.p.y.toFixed(3) }); this.k = ''; commit(); },
  move(e) { const r = this.reg(e.p); if (!r !== !this.h || r && r.F[0][0].x !== this.h.F[0][0].x) { this.h = r; redraw(); } }, leave() { this.h = null; }, overlay() { return this.h ? OL.path(this.h.F.map(f => polySub(f)), 'rgn') : ''; } };

/* ---------- Hülle aus Form oder Gitter ---------- */
/* Gitter über den Rahmen b, das der Form folgt: die vier Seiten laufen zwischen den Punkten, die den Ecken am nächsten liegen */
function hGrid(sub, N = 6) {
  const T1 = lut(sub), b = subsBounds([sub]), M = 400, at = d => atLen(T1, ((d % T1.len) + T1.len) % T1.len), E = [[0, 0], [1, 0], [1, 1], [0, 1]].map(([u, v]) => { let m = null; const cs = sub.pts.map((_, i) => { let l = 0; for (let j = 0; j < i; j++) l += lut({ closed: false, pts: [sub.pts[j], sub.pts[j + 1]] }).len; return [l, 1]; }), L = [...cs, ...Array.from({ length: M }, (_, i) => [i / M * T1.len, 0])]; for (const [l, c] of L) { const p = at(l), d = Math.hypot((p.x - b.x) / (b.w || 1) - u, (p.y - b.y) / (b.h || 1) - v) - (c ? .04 : 0); if (!m || d < m.d) m = { d, l }; } return m.l; });
  const fwd = (a, c) => ((c - a) % T1.len + T1.len) % T1.len, cw = Math.abs(fwd(E[0], E[1]) + fwd(E[1], E[2]) + fwd(E[2], E[3]) + fwd(E[3], E[0]) - T1.len) < 1, side = (i, j) => t => at(cw ? E[i] + fwd(E[i], E[j]) * t : E[i] - fwd(E[j], E[i]) * t), un = side(2, 3), li = side(3, 0), c = E.map(at), sd = { u: side(0, 1), r: side(1, 2), d: t => un(1 - t), l: t => li(1 - t) };
  const f = (u, v) => { const a = sd.u(u), d = sd.d(u), l = sd.l(v), r = sd.r(v), g = k => (1 - v) * a[k] + v * d[k] + (1 - u) * l[k] + u * r[k] - ((1 - u) * (1 - v) * c[0][k] + u * (1 - v) * c[1][k] + (1 - u) * v * c[3][k] + u * v * c[2][k]); return { x: g('x'), y: g('y') }; };
  const a = newMesh(b, N, N, '#000000'), e = 1e-3; for (let r = 0; r <= N; r++) for (let q = 0; q <= N; q++) { const u = q / N, v = r / N, p = a.n[r * (N + 1) + q], z = f(u, v), der = (du, dv) => { const w = f(clamp(u + du * e, 0, 1), clamp(v + dv * e, 0, 1)); return [(w.x - z.x) / e / N / 3, (w.y - z.y) / e / N / 3]; }; Object.assign(p, z, { l: q ? der(-1, 0) : [0, 0], r: q < N ? der(1, 0) : [0, 0], t: r ? der(0, -1) : [0, 0], b: r < N ? der(0, 1) : [0, 0] }); } return a;
}
function hMap(it) { const a = it.g, Q = inv(it.m), b = it.b; return (x, y) => { const p = ap(Q, x, y), u = (p.x - b.x) / (b.w || 1) * a.C, v = (p.y - b.y) / (b.h || 1) * a.R, c = clamp(Math.floor(u), 0, a.C - 1), r = clamp(Math.floor(v), 0, a.R - 1), uu = clamp(u - c, 0, 1), vv = clamp(v - r, 0, 1), q = meshPt(a, r, c, uu, vv); /* kleine Überstände geradeaus weiterführen */ if (u - c !== uu) { const e = uu ? .99 : .01, w = meshPt(a, r, c, e, vv), k = (u - c - uu) / (uu - e); q.x += (q.x - w.x) * k; q.y += (q.y - w.y) * k; } if (v - r !== vv) { const e = vv ? .99 : .01, w = meshPt(a, r, c, uu, e), k = (v - r - vv) / (vv - e); q.x += (q.x - w.x) * k; q.y += (q.y - w.y) * k; } return q; }; }
function huelleItems(it) { const f = hMap(it), st = Math.max(.5, Math.hypot(it.b.w, it.b.h) * mScale(it.m) / 36); return it.items.map(c => { const o = solidify(clone(c)); for (const l of leaves(o)) if (l.type === 'path') { l.subs = subdivLen(l.subs, st); warpPath(l, f, 1); } return o; }); }
const hBox = L => { /* bei Text die Buchstaben selbst, nicht die Zeilenhöhe */ const b = L.flatMap(deepLeaves).reduce((r, l) => uni(r, subsBounds(geo(l))), null) || boundsAll(L); return { x: b.x, y: b.y, w: b.w || 1, h: b.h || 1 }; };

Object.assign(LIVE, { rep: repItems, weg: wegItems, flecht: flechtItems, huelle: huelleItems });
/* true, wenn hier erledigt */
function xfRep(it, m) { if (it.kind === 'weg') { it.sh = (it.sh || 0) * mScale(m); return true; } if (it.kind === 'male') { const k = Math.abs(mScale(m)); it.fs = (it.fs || []).map(s => ({ ...s, ...ap(m, s.x, s.y) })); it.gap = +((it.gap || 0) * k).toFixed(3); it.h = ''; return true; } if (it.kind === 'flecht') { it.pk = (it.pk || []).map(p => ap(m, p.x, p.y)); return true; } if (it.kind === 'huelle') { xfMesh(it.g, m); it.m = mul(m, it.m); return true; }
  if (it.kind === 'rep') { const s = mScale(m) || 1; it.m = mul(mul(m, it.m), mS(1 / s, 1 / s)); for (const k of ['x', 'y', 'ox', 'oy', 'w0', 'h0', 'gx', 'gy']) if (it[k] !== undefined) it[k] *= s; return true; } return false; }

/* ---------- Befehle ---------- */
const repSel = () => { finishPen(); if (tedId) endText(); const o = ordered().filter(i => !i.lock); if (!o.length) { toast('Bitte zuerst ein Objekt auswählen'); return null; } if (o.some(i => i.type === 'conn')) { toast('Verbindungslinien lassen sich nicht wiederholen'); return null; } return o; };
const repShow = () => { setTool('pointer'); ui.tabA = 'obj'; commit(); };
const REPCMD = {
  rep(art) {
    const s0 = S()[0], one = S().length === 1 && s0.kind === 'rep'; if (one && s0.art === art) { ui.tabA = 'obj'; return refresh(); } const o = repSel(); if (!o) return; const b = boundsAll(o), z = Math.max(b.w, b.h, 4), cx = b.x + b.w / 2, cy = b.y + b.h / 2, E = { kind: 'rep', art, items: o.map(clone), m: [1, 0, 0, 1, 0, 0] };
    replaceWith(o, [mk('live', art === 'rad' ? { ...E, x: cx, y: cy + z * 1.5, ox: cx, oy: cy, n: 8, span: 360, turn: true } : art === 'gri' ? { ...E, x: cx, y: cy, w0: b.w, h0: b.h, nx: 4, ny: 3, gx: +(z * .2).toFixed(2), gy: +(z * .2).toFixed(2), off: '' } : { ...E, x: b.x + b.w + z * .1, y: cy, a: 90 }, [])]); repShow();
  },
  weg() {
    const o = repSel(); if (!o) return; const P0 = o.filter(i => isLeaf(i) && !['text', 'image'].includes(i.type) && geo(i).some(s => lut(s).len > 1)); if (o.length < 2 || !P0.length) return toast('Bitte einen Pfad und mindestens ein Objekt auswählen');
    /* Der Pfad ist eine offene Linie oder eine Form ohne Füllung, sonst die längste Form */ const len0 = i => geo(i).reduce((a, s) => a + lut(s).len, 0), rank = i => (geo(i).every(s => !s.closed) ? 2e9 : i.attrs.some(a => a.on && a.k === 'fill') ? 0 : 1e9) + len0(i), p = P0.sort((a, b) => rank(b) - rank(a))[0], R = o.filter(i => i !== p), L = len0(p), w = Math.max(1, ...R.map(i => bounds(i)).map(b => Math.max(b.w, b.h)));
    const it = mk('live', { kind: 'weg', items: [p, ...R].map(clone), n: clamp(Math.round(L / w / 1.35), 2, 60), a: 0, e: 100, ori: true, r: 0, z0: 100, z1: 100, sh: 0, jit: 0, zeig: true }, []); replaceWith(o, [it]); repShow();
  },
  flecht() { const s = S(); if (s.length === 1 && s[0].kind === 'flecht' || s.length > 1) return setTool('flecht'); toast('Bitte mindestens zwei überlappende Objekte auswählen'); },
  hform() {
    const o = repSel(); if (!o) return; if (o.length < 2) return toast('Bitte den Inhalt und obenauf die Form auswählen'); const top = o[o.length - 1]; if (!isLeaf(top) || ['image', 'text', 'conn'].includes(top.type) || !geo(top).some(s => s.closed)) return toast('Das oberste Objekt muss eine geschlossene Form sein'); const sub = geo(top).filter(s => s.closed).sort((a, b) => lut(b).len - lut(a).len)[0], R = o.slice(0, -1); hNo(R);
    replaceWith(o, [mk('live', { kind: 'huelle', items: R.map(clone), b: hBox(R), m: [1, 0, 0, 1, 0, 0], g: hGrid(clone(sub)) }, [])]); repShow();
  },
  async hgrid() {
    const s = S(); if (s.length === 1 && s[0].kind === 'huelle') { T.mesh.k = null; return setTool('mesh'); } const o = repSel(); if (!o) return; const v = await form('Hülle aus Gitter', [['r', 'Zeilen', 'number', 2], ['c', 'Spalten', 'number', 2]]); if (!v || !S().length) return; const R = ordered(), b = hBox(R); hNo(R);
    replaceWith(R, [mk('live', { kind: 'huelle', items: R.map(clone), b, m: [1, 0, 0, 1, 0, 0], g: newMesh(b, clamp(v.r | 0, 1, 12), clamp(v.c | 0, 1, 12), '#000000') }, [])]); T.mesh.k = null; setTool('mesh'); commit();
  }
};
const hNo = L => { if (L.flatMap(deepLeaves).some(i => i.type === 'image')) toast('Bilder bleiben in der Hülle unverzerrt'); };
const REPMENU = [['Wiederholen: im Kreis', '', () => REPCMD.rep('rad')], ['Wiederholen: als Raster', '', () => REPCMD.rep('gri')], ['Wiederholen: gespiegelt', '', () => REPCMD.rep('mir')], ['Objekte entlang eines Pfads', '', () => REPCMD.weg()], ['Verflechten', '', () => REPCMD.flecht()], ['Hülle aus oberster Form', '', () => REPCMD.hform()], ['Hülle aus Gitter …', '', () => REPCMD.hgrid()]];

/* ---------- Palette und Anfasser ---------- */
function repPanel(it) {
  const end = `<div class="bt">${btn('In Einzelteile', 'ungroup')}${btn('Zurück zur Vorlage', 'repback', 'Kopien entfernen und die Vorlage behalten')}</div>`, U = o => ({ t: 'len', ...o });
  if (it.kind === 'weg') return fRng('Anzahl', 'n', it.n, 1, Math.max(60, it.n)) + fRng('Anfang %', 'a', it.a, 0, 100) + fRng('Ende %', 'e', it.e, 0, 100) + fChk('Am Pfad ausrichten', 'ori', it.ori) + fRng('Drehen °', 'r', it.r || 0, -180, 180) + fNum('Abstand vom Pfad', 'sh', it.sh || 0, U()) + `<div class="g2">${fNum('Größe Anfang %', 'z0', it.z0, { min: 1, max: 1000 })}${fNum('Größe Ende %', 'z1', it.z1, { min: 1, max: 1000 })}</div>` + fRng('Zufall %', 'jit', it.jit || 0, 0, 100) + (it.items.length > 2 ? fChk('Objekte zufällig mischen', 'mix', it.mix) : '') + fChk('Pfad zeigen', 'zeig', it.zeig !== false) + end;
  if (it.kind === 'flecht') return `<p class="note">${(it.pk || []).length ? 'Ein Klick auf eine Überlappung wechselt, was dort oben liegt.' : 'Klicke mit dem Werkzeug „Verflechten“ auf eine Überlappung.'}</p><div class="bt">${btn('Überlappungen anklicken', 'flecht')}</div>` + end;
  if (it.kind === 'huelle') return `<p class="note">Punkte und Griffe des Gitters verbiegen den Inhalt.</p><div class="bt">${btn('Gitter bearbeiten', 'hgrid')}</div>` + end;
  if (it.art === 'rad') return fRng('Anzahl', 'n', it.n, 1, Math.max(60, it.n)) + fRng('Winkel gesamt °', 'span', it.span ?? 360, 10, 360) + fNum('Radius', 'rr', Math.hypot(it.ox - it.x, it.oy - it.y), U({ min: 0 })) + fChk('Kopien mitdrehen', 'turn', it.turn !== false) + fChk('Reihenfolge umkehren', 'rev', it.rev) + end;
  if (it.art === 'gri') return `<div class="g2">${fNum('Spalten', 'nx', it.nx, { min: 1, max: 200 })}${fNum('Zeilen', 'ny', it.ny, { min: 1, max: 200 })}${fNum('Abstand ↔', 'gx', it.gx, U())}${fNum('Abstand ↕', 'gy', it.gy, U())}</div>` + fSel('Versatz', 'off', it.off || '', { '': 'keiner', r: 'jede zweite Zeile', c: 'jede zweite Spalte' }) + fChk('Jede zweite Spalte spiegeln', 'fx2', it.fx2) + fChk('Jede zweite Zeile spiegeln', 'fy2', it.fy2) + fChk('Reihenfolge umkehren', 'rev', it.rev) + end;
  return fRng('Winkel der Achse °', 'a', it.a, 0, 180) + fChk('Vierfach spiegeln', 'quad', it.quad) + fChk('Reihenfolge umkehren', 'rev', it.rev) + end;
}
/* Radius in der Palette: Mitte auf derselben Linie verschieben */
const repR = (it, r) => { const d = Math.hypot(it.ox - it.x, it.oy - it.y), u = d > 1e-6 ? [(it.x - it.ox) / d, (it.y - it.oy) / d] : [0, 1]; it.x = it.ox + u[0] * r; it.y = it.oy + u[1] * r; };
const repLen = it => Math.max(it.w0 || 0, (() => { const b = it.items.reduce((q, c) => uni(q, bounds(c)), null); return b ? Math.max(b.w, b.h) / (mScale(it.m) || 1) : 20; })()) * .9 + 6;
function repHandles(it) {
  if (it.kind !== 'rep') return []; const q = (id, x, y, t) => ({ id, ...ap(it.m, x, y), t });
  if (it.art === 'rad') { const sp = it.span ?? 360; return [q('c', it.x, it.y, `Mitte: Radius ${u2(Math.hypot(it.ox - it.x, it.oy - it.y) * mScale(it.m))}`), ...(sp < 360 ? [(() => { const p = ap(mR(sp, it.x, it.y), it.ox, it.oy); return q('w', p.x, p.y, `Winkel ${Math.round(sp)}°`); })()] : [])]; }
  if (it.art === 'gri') { const dx = it.w0 + it.gx, dy = it.h0 + it.gy, l = it.x - it.w0 / 2, t = it.y - it.h0 / 2; return [q('nx', l + it.nx * dx, t + (it.ny * dy) / 2, `${it.nx} Spalten`), q('ny', l + it.nx * dx / 2, t + it.ny * dy, `${it.ny} Zeilen`), q('g', l + it.w0 + it.gx / 2, t + it.h0 + it.gy / 2, `Abstand ${u2(it.gx)} · ${u2(it.gy)}`)]; }
  const L = repLen(it), a = it.a * D2R; return [q('c', it.x, it.y, 'Achse verschieben'), q('a', it.x + Math.cos(a) * L, it.y + Math.sin(a) * L, `Winkel ${Math.round(it.a)}°`)];
}
function repDrag(it, o, id, e) {
  const p = ap(inv(o.m), e.p.x, e.p.y); if (it.art === 'rad') { if (id === 'c') { it.x = p.x; it.y = p.y; if (e.sh) Math.abs(p.x - o.ox) > Math.abs(p.y - o.oy) ? it.y = o.oy : it.x = o.ox; } else { let w = (Math.atan2(p.y - o.y, p.x - o.x) - Math.atan2(o.oy - o.y, o.ox - o.x)) / D2R; w = ((w % 360) + 360) % 360; if (e.sh) w = Math.round(w / 15) * 15; it.span = clamp(Math.round(w), 10, 359); } }
  else if (it.art === 'gri') { const dx = o.w0 + o.gx, dy = o.h0 + o.gy, l = o.x - o.w0 / 2, t = o.y - o.h0 / 2; if (id === 'nx') it.nx = clamp(Math.round((p.x - l) / (dx || 1)), 1, 200); else if (id === 'ny') it.ny = clamp(Math.round((p.y - t) / (dy || 1)), 1, 200); else { it.gx = +((p.x - l - o.w0) * 2).toFixed(2); it.gy = +((p.y - t - o.h0) * 2).toFixed(2); it.gx = Math.max(-o.w0 * .95, it.gx); it.gy = Math.max(-o.h0 * .95, it.gy); if (e.sh) it.gy = it.gx; } }
  else if (id === 'c') { it.x = p.x; it.y = p.y; } else { let w = Math.atan2(p.y - o.y, p.x - o.x) / D2R; if (e.sh) w = Math.round(w / 15) * 15; it.a = +(((w % 180) + 180) % 180).toFixed(1); }
  hint = repHandles(it).find(h => h.id === id)?.t || '';
}
function repLines() {
  const it = S().length === 1 && S()[0]; if (!it || it.kind !== 'rep') return ''; const A = (x, y) => ap(it.m, x, y); if (it.art === 'mir') { const L = repLen(it), a = it.a * D2R, c = Math.cos(a) * L, s = Math.sin(a) * L; return OL.line(A(it.x - c, it.y - s), A(it.x + c, it.y + s), 'rub') + (it.quad ? OL.line(A(it.x + s, it.y - c), A(it.x - s, it.y + c), 'rub') : ''); } return it.art === 'rad' ? OL.line(A(it.x, it.y), A(it.ox, it.oy), 'rub') : '';
}
const REPACT = { repback: () => { const ids = []; for (const it of S().filter(i => i.type === 'live' && i.items)) { const f = find(it.id), c = it.items; f.items.splice(f.items.indexOf(it), 1, ...c); ids.push(...c.map(i => i.id)); } if (!ids.length) return 1; ui.sel = ids; commit(); return 1; }, flecht: () => { setTool('flecht'); return 1; }, hgrid: () => { void REPCMD.hgrid(); return 1; } };
