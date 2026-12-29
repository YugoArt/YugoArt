'use strict';
/* Nasses Aquarell: Der Strich trägt Wasser und Pigment auf, danach rechnet eine kleine Strömung auf einem Raster weiter, bis alles trocken ist.
   w Wasser, c gelöstes Pigment, d abgesetztes Pigment (je drei Farbdichten). Solange es nass ist, laufen neue Striche hinein.
   WET lebt nur, solange das Bild unverändert bleibt; im Verlauf steht je Strich ein Schritt, beim Trocknen wird er nur aufgefrischt. */
let WET = null; ui.opt.wetClean = false;
class WetSim {
  constructor(c, m, pp) {
    const w = this.W = c.width, h = this.H = c.height, f = this.f = Math.max(1, Math.max(w, h) / 680), gw = this.gw = Math.ceil(w / f), gh = this.gh = Math.ceil(h / f), n = gw * gh; this.c = c; this.m = m; this.base = c.g.getImageData(0, 0, w, h).data; this.w = new Float32Array(n); this.a = new Float32Array(n); this.C = new Float32Array(n * 3); this.D = new Float32Array(n * 3); this.box = null; this.dirty = null; this.flip = 0; this.ek = 1; this.sel = null;
    const P0 = paperTile(ui.opt.pmPap), Q = paperTile('fleck'), k = clamp(pp * f / .9, .4, 3), z = (a, x, y, s) => a[(y * s | 0) % PSZ * PSZ + (x * s | 0) % PSZ]; this.pa = new Float32Array(n); this.no = new Float32Array(n); for (let y = 0, i = 0; y < gh; y++) for (let x = 0; x < gw; x++, i++) { this.pa[i] = z(P0, x, y, k); this.no[i] = z(Q, x, y, k * .8) * .6 + z(Q, x + 91, y + 37, k * 3) * .4; } this.grain = grainFor(pp);
  }
  stroke() { if (this.used) { const q = this.used; for (let y = q.y; y < q.y + q.h; y++) this.a.fill(0, y * this.gw + q.x, y * this.gw + q.x + q.w); } this.used = null; }
  /* Tupfer in Bildpunkten; K = Farbdichten oder null für klares Wasser */
  dab(X, Y, R, K, amt, wat) {
    const { gw, gh, f, a, w, C, no } = this, x = X / f, y = Y / f, r = Math.max(.8, R / f), q = clipR({ width: gw, height: gh }, x - r - 2, y - r - 2, 2 * r + 5, 2 * r + 5); if (!q) return; this.used = uni(this.used, q); this.box = uni(this.box, q); this.dirty = uni(this.dirty, q); const s = Math.max(1.2, r * .22);
    for (let j = q.y; j < q.y + q.h; j++) for (let i = q.x; i < q.x + q.w; i++) { const k = j * gw + i, d = r - Math.hypot(i + .5 - x, j + .5 - y) + (no[k] - .5) * Math.min(5, r * .3), v = clamp(d / s, 0, 1); if (v <= a[k]) continue; const dv = v - a[k]; a[k] = v; w[k] = Math.max(w[k], Math.min(1.6, w[k] * .5 + v * wat)); if (K) { const e = dv * amt * (.75 + no[k] * .5); C[k * 3] += K[0] * e; C[k * 3 + 1] += K[1] * e; C[k * 3 + 2] += K[2] * e; } else { /* klares Wasser löst Farbe wieder an */ const D = this.D; for (let o = 0; o < 3; o++) { const t = D[k * 3 + o] * dv * .55; D[k * 3 + o] -= t; C[k * 3 + o] += t; } } }
  }
  step() {
    const B = this.box; if (!B) return false; const { gw, gh, w, C, D, pa, no, m } = this, q = this.box = clipR({ width: gw, height: gh }, B.x - 1, B.y - 1, B.w + 2, B.h + 2), run = m.run, k = .1 + run * .14, dif = .012 + run * .19, tilt = (m.tilt || 0) * .16, thr = 1.02 - run * .92, ev = lerp(.0030, .0008, m.wat) * this.ek, x1 = q.x + q.w, y1 = q.y + q.h, back = this.flip ^= 1; let x2 = gw, y2 = gh, x3 = -1, y3 = -1;
    const flow = (i, j, g) => {
      const wi = w[i], wj = w[j]; if (wi <= 0 && wj <= 0) return; let t = (wi + pa[i] * .12 - wj - pa[j] * .12) * k + g * wi; let a = i, b = j; if (t < 0) { t = -t; a = j; b = i; } const wa = w[a]; if (wa <= 0) return;
      if (w[b] <= 0) { if (wa < thr * (.35 + no[b] * .9) - g * 2.4) return; } if (t > wa * .22) t = wa * .22; if (t > 0) { const s = t / wa, A = a * 3, E = b * 3; w[a] -= t; w[b] += t; for (let o = 0; o < 3; o++) { const v = C[A + o] * s; C[A + o] -= v; C[E + o] += v; } }
      const u = w[i], z = w[j]; if (u > .04 && z > .04) { const mn = (u < z ? u : z) * dif, A = i * 3, E = j * 3; for (let o = 0; o < 3; o++) { const v = (C[A + o] / u - C[E + o] / z) * mn; C[A + o] -= v; C[E + o] += v; } }
    };
    for (let Y = 0; Y < q.h; Y++) { const y = back ? y1 - 1 - Y : q.y + Y; for (let X = 0; X < q.w; X++) { const x = back ? x1 - 1 - X : q.x + X, i = y * gw + x; if (x < gw - 1) flow(i, i + 1, 0); if (y < gh - 1) flow(i, i + gw, tilt); } }
    for (let y = q.y; y < y1; y++) for (let x = q.x, i = y * gw + x; x < x1; x++, i++) {
      let v = w[i]; if (v <= 0) continue; const rim = !x || !y || x === gw - 1 || y === gh - 1 || w[i - 1] <= 0 || w[i + 1] <= 0 || w[i - gw] <= 0 || w[i + gw] <= 0; v -= ev * (rim ? 5 : 1); let s = v < .2 ? .02 : .0009; if (v < .03) { v = 0; s = 1; } w[i] = v; const o = i * 3; for (let c = 0; c < 3; c++) { const t = C[o + c] * s; C[o + c] -= t; D[o + c] += t; }
      if (v > 0) { if (x < x2) x2 = x; if (x > x3) x3 = x; if (y < y2) y2 = y; if (y > y3) y3 = y; }
    }
    this.dirty = uni(this.dirty, q); this.box = x3 < 0 ? null : { x: x2, y: y2, w: x3 - x2 + 1, h: y3 - y2 + 1 }; return !!this.box;
  }
  dry() { const { w, C, D } = this; for (let i = 0; i < C.length; i++) if (C[i]) { D[i] += C[i]; C[i] = 0; } w.fill(0); if (this.box) this.dirty = uni(this.dirty, this.box); this.box = null; }
  /* Farbdichten auf das Ausgangsbild rechnen, wie Farbfolien übereinander */
  draw() {
    const B = this.dirty; if (!B) return; this.dirty = null; const { gw, gh, f, C, D, W, H, base, sel } = this, q = clipR(this.c, (B.x - 1) * f, (B.y - 1) * f, (B.w + 2) * f, (B.h + 2) * f); if (!q) return; const I = this.c.g.createImageData(q.w, q.h), O = I.data, G = this.grain, gn = G.n, gg = G.g, gr = this.m.grain * .75, S1 = new Float32Array((q.w + 1) * 3), T = [0, 0, 0];
    const xi = new Int32Array(q.w), xf1 = new Float32Array(q.w); for (let x = 0; x < q.w; x++) { const u = clamp((x + q.x + .5) / f - .5, 0, gw - 1.001); xi[x] = Math.max(0, u | 0); xf1[x] = u - xi[x]; }
    for (let y = 0; y < q.h; y++) {
      const Y = y + q.y, v = clamp((Y + .5) / f - .5, 0, gh - 1.001), y0 = v | 0, fy = v - y0, r0 = y0 * gw, r1 = Math.min(gh - 1, y0 + 1) * gw, gy = Y % gn * gn;
      for (let x = 0; x < q.w; x++) {
        const X = x + q.x, z = (Y * W + X) * 4, o = (y * q.w + x) * 4, a = (r0 + xi[x]) * 3, b = (r1 + xi[x]) * 3, e = a + (xi[x] < gw - 1 ? 3 : 0), h = b + (xi[x] < gw - 1 ? 3 : 0), fx = xf1[x], w1 = (1 - fx) * (1 - fy), w2 = fx * (1 - fy), w3 = (1 - fx) * fy, w4 = fx * fy; let sum = 0; for (let c = 0; c < 3; c++) { const t = (C[a + c] + D[a + c]) * w1 + (C[e + c] + D[e + c]) * w2 + (C[b + c] + D[b + c]) * w3 + (C[h + c] + D[h + c]) * w4; T[c] = t; sum += t; }
        const ab = base[z + 3] / 255; if (sum < .004) { O[o] = base[z]; O[o + 1] = base[z + 1]; O[o + 2] = base[z + 2]; O[o + 3] = base[z + 3]; continue; } let g = 1 + (.5 - gg[gy + X % gn]) * gr; if (sel) g *= sel[Y * W + X] / 255; let mn = 1; for (let c = 0; c < 3; c++) { const t = Math.exp(-T[c] * g); T[c] = t; if (t < mn) mn = t; } const ao = 1 - (1 - ab) * mn; for (let c = 0; c < 3; c++) O[o + c] = ao > .002 ? ((base[z + c] / 255 * ab + 1 - ab) * T[c] - (1 - ao)) / ao * 255 + .5 : 0; O[o + 3] = ao * 255 + .5;
      }
    }
    this.c.g.putImageData(I, q.x, q.y);
  }
}
const wetK = (col, op) => hex2rgb(col).map(v => -Math.log(clamp(v / 255, .025, 1)) * op);
/* Läuft bei jedem Bild weiter, auch während des Malens */
function wetTick() {
  const S1 = WET; if (!S1) return; const it = find(S1.id)?.it; if (TAB !== S1.tab || !it || it.asset !== S1.asset || !bmCv || bmCv !== S1.sim.c) return wetKill(); const t0 = performance.now(); let on = true; let k = 0; while (k < 6 && on) { on = S1.sim.step(); k++; if (performance.now() - t0 > 15) break; } S1.sim.ek = lerp(S1.sim.ek, 6 / k, .1); S1.skip = (S1.skip || 0) - 1; if (S1.skip <= 0 || !on) { const t1 = performance.now(); S1.sim.draw(); S1.skip = Math.min(6, Math.round((performance.now() - t1) / 9)); } if (bmCv.el && !bmCv.el.isConnected || !bmCv.el) bmShow(it, S1.sim.c); if (!on && !bmLive) return wetDry(); S1.f = requestAnimationFrame(wetTick);
}
function wetKill() { if (!WET) return; cancelAnimationFrame(WET.f); const c = WET.sim.c; WET = null; if (bmCv === c && !bmLive) { bmHide(); redraw(); } }
/* Trocknen und das fertige Bild in den letzten Schritt des Verlaufs schreiben */
function wetDry() {
  const S1 = WET; if (!S1 || bmLive) return; cancelAnimationFrame(S1.f); WET = null; const it = find(S1.id)?.it, c = S1.sim.c; if (TAB !== S1.tab || !it || it.asset !== S1.asset) { if (bmCv === c) bmHide(); return; } S1.sim.dry(); S1.sim.draw(); const clean = ser() === last, old = it.asset; if (it.leer) bmTight(it, S1.b); BM.delete(old); it.asset = bmStore(S1.b); if (clean) last = ser(); bmTrim(); refresh(); redraw(); autosave(); const im = new Image(); im.src = assets[it.asset]; const off = () => { if (bmCv === c && !bmLive) bmHide(); }; im.decode().then(() => requestAnimationFrame(() => requestAnimationFrame(off)), off);
}
function wetStart(e) {
  let S1 = WET, L; const it = imgOf(); if (S1 && it && it.id === S1.id && it.asset === S1.asset && TAB === S1.tab && bmCv === S1.sim.c && (it.leer || bmInside(it, e.p))) { const base = cvs(S1.sim.W, S1.sim.H); base.g.drawImage(S1.sim.c, 0, 0); S1.snap = base; L = bmLive = { it, b: S1.b, c: S1.sim.c, base, sel: pxFor(it, S1.sim.c) }; D = { k: 'bm' }; }
  else { wetDry(); L = strokeStart(e, true, {}); if (!L) return null; S1 = WET = { id: L.it.id, asset: L.it.asset, tab: TAB, b: L.b, sim: new WetSim(L.c, medSet('wet'), pixScale(L.it, L.c.width)), snap: null }; S1.f = requestAnimationFrame(wetTick); }
  const m = S1.sim.m = medSet('wet'); S1.sim.sel = L.sel?.a || null; S1.sim.stroke(); L.wet = { r: dabR(L.it, L.b), K: ui.opt.wetClean ? null : wetK(ui.opt.bmCol, 1), amt: .1 + (m.op ?? 60) / 100 * .85, wat: .55 + m.wat * .75, reps: mirReps(ui.opt.pmMir, L.c.width, L.c.height) }; return L;
}
function wetPut(L, q, e) { const o = L.wet, pr = e.pen ? clamp(e.pr * 1.4, .2, 1) : 1, r = o.r * pr; along(L, q, Math.max(1, r * .3), (x, y) => { for (const m of o.reps || [null]) { const p = m ? ap(m, x, y) : { x, y }; WET?.sim.dab(p.x, p.y, r, o.K, o.amt * (e.pen ? lerp(.6, 1, pr) : 1), o.wat); } }); }
function wetUp() {
  const L = bmLive, S1 = WET; D = null; bmLive = null; if (!L || !S1) { bmHide(); return; } const it = find(S1.id)?.it; if (!it) return wetKill(); S1.sim.draw(); const old = it.asset; if (S1.snap) { const id = uid(); assets[id] = S1.snap.toDataURL('image/png'); BMLOG.push(id); last = last.split(old).join(id); S1.snap = null; } BM.delete(old); it.asset = S1.asset = bmStore(S1.b); commit(); bmTrim(); bmShow(it, S1.sim.c);
}
/* Probestrich für die Palette: sofort bis zum Trocknen gerechnet */
function wetPic(c) { const s = new WetSim(c, { ...MED.wet, grain: .3 }, .8), K = wetK('#2d6eb4', 1), K2 = wetK('#c8452f', 1); s.stroke(); for (let i = 0; i <= 40; i++) { const x = 13 + i * 2.25; s.dab(x, 17 + Math.sin(i / 40 * 6.28) * 5, 7, i < 24 ? K : K2, .8, .9); } for (let i = 0; i < 900 && s.step(); i++); s.dry(); s.draw(); }
