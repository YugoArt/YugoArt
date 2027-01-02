/* Natürliches Malen auf Bildern nach dem Vorbild von Corel Painter: Malmittel, Papierstrukturen, Farbmischer, Klonen, Spiegeln, automatisches Malen.
   Gerechnet wird Pixel für Pixel in MPaint; Leinwand, Rückgängig und Sichern kommen aus bitmap.js. */
/* k: 'lay' legt eine Schicht über das Bild, 'mix' hat Borsten, die Farbe tragen, abgeben und vom Bild aufnehmen, 'fleck' tupft kurze Striche.
   Regler: grain Papier spürbar, pick Farbe aufnehmen, load Farbe nachladen, br Borsten sichtbar, imp dicker Auftrag, dry Farbe geht aus, jit Farbe schwankt */
const MED = {
  oil: { n: 'Ölfarbe', k: 'mix', s: 34, dep: .55, br: .42, pick: .1, load: .1, grain: .12, imp: .35, jit: .35, tip: 'Nimmt beim Malen Farbe vom Bild auf und mischt sie.' },
  flat: { n: 'Öl, flacher Pinsel', k: 'mix', s: 44, dep: .75, br: .5, pick: .08, load: .08, grain: .15, imp: .4, jit: .4, flat: .22, tip: 'Breiter Borstenpinsel, dreht sich mit der Strichrichtung.' },
  imp: { n: 'Impasto', k: 'mix', s: 38, dep: .7, br: .6, pick: .05, load: .12, grain: 0, imp: 1, jit: .45, tip: 'Trägt die Farbe dick auf, die Borsten hinterlassen Furchen mit Licht und Schatten.' },
  knife: { n: 'Palettmesser', k: 'mix', s: 46, dep: .8, br: .3, pick: .1, load: .03, grain: .1, imp: .7, jit: .15, flat: .12, tip: 'Zieht Farbe flach über das Bild und schiebt sie ineinander.' },
  gou: { n: 'Gouache', k: 'mix', s: 32, dep: .5, br: .2, pick: .02, load: .3, grain: .1, imp: 0, jit: .12, tip: 'Deckt gleichmäßig und matt.' },
  dry: { n: 'Trockener Pinsel', k: 'mix', s: 44, dep: .16, br: 1, pick: .02, load: .2, grain: .75, imp: .12, jit: .35, dry: .35, tip: 'Streift nur die Höhen des Papiers, die Farbe geht beim Ziehen aus.' },
  impr: { n: 'Impressionist', k: 'fleck', s: 60, dep: .9, br: 0, pick: 0, load: 1, grain: .15, imp: .4, jit: 1, tip: 'Setzt viele kurze Striche mit schwankender Farbe. Besonders schön mit „Farben vom Foto“.' },
  water: { n: 'Aquarell', k: 'lay', acc: 'max', soft: 1, s: 60, flow: 1, wet: 1, mul: 1, op: 80, grain: .35, pick: .06, jit: .15, tip: 'Durchscheinend, mit dunklerem Farbrand. Übereinander gemalte Striche werden dunkler.' },
  wet: { n: 'Nasses Aquarell', k: 'wet', s: 60, wat: .6, run: .5, tilt: 0, grain: .45, op: 70, tip: 'Die Farbe läuft nach dem Strich weiter, bis sie trocknet. Neue Striche fließen in die nasse Farbe hinein. „Nur Wasser“ macht das Papier nass oder löst Farbe wieder an.' },
  ink: { n: 'Tuschpinsel', k: 'mix', s: 22, dep: .75, br: .8, pick: 0, load: .5, grain: .25, imp: 0, jit: 0, dry: .22, spd: 1, tip: 'Schnelle Striche werden dünner, die Borsten fransen am Ende aus.' },
  air: { n: 'Airbrush', k: 'lay', acc: 'add', soft: 1, s: 90, flow: .09, spk: .7, grain: 0, pick: 0, jit: .1, tip: 'Sprüht weich, bei langsamer Bewegung dichter.' },
  sponge: { n: 'Schwamm', k: 'lay', acc: 'add', soft: .35, s: 80, flow: .6, blot: 1, step: .5, grain: .2, pick: 0, jit: .5, tip: 'Tupft eine löchrige Struktur.' },
  chalk: { n: 'Kreide', k: 'lay', acc: 'add', soft: .25, s: 28, flow: .3, reach: .62, grain: 1, pick: .12, jit: .25, tip: 'Bleibt an den Höhen des Papiers hängen. Mehrfach darübermalen füllt die Tiefen.' },
  past: { n: 'Ölpastell', k: 'lay', acc: 'add', soft: .15, s: 26, flow: .4, reach: .85, grain: .85, pick: .3, jit: .3, tip: 'Fettig und deckend, mischt sich mit der Farbe darunter.' },
  char: { n: 'Kohle', k: 'lay', acc: 'add', soft: .8, s: 34, flow: .16, reach: .72, grain: .9, mul: 1, pick: 0, jit: .05, tip: 'Weiche, dunkle Striche mit viel Papierkorn. Mit dem Verwischer verreiben.' },
  pencil: { n: 'Bleistift', k: 'lay', acc: 'add', soft: .5, s: 5, flow: .35, reach: .7, grain: .8, mul: 1, pick: 0, jit: 0, op: 85, tip: 'Dünner, körniger Strich.' },
  marker: { n: 'Filzstift', k: 'lay', acc: 'max', soft: .05, s: 24, flow: 1, chis: .3, mul: 1, op: 75, grain: .06, pick: 0, jit: 0, tip: 'Schräge Spitze, Überlagerungen werden dunkler.' },
  stump: { n: 'Verwischer', k: 'mix', s: 40, dep: .3, br: .15, pick: .3, load: 0, grain: .35, imp: 0, jit: 0, smear: 1, tip: 'Verreibt trockene Farbe wie mit dem Finger oder Papierwischer.' },
  wash: { n: 'Nasser Mischpinsel', k: 'mix', s: 50, dep: .32, br: .6, pick: .13, load: 0, grain: 0, imp: 0, jit: 0, smear: 1, tip: 'Zieht die Farben im Bild ineinander, ohne neue Farbe zu geben.' }
};
const MREG = { grain: 'Papier spürbar %', pick: 'Farbe aufnehmen %', load: 'Farbe nachladen %', br: 'Borsten %', imp: 'Dicker Auftrag %', dry: 'Farbe geht aus %', jit: 'Farbe schwankt %', wat: 'Nässe %', run: 'Verlaufen %', tilt: 'Läuft nach unten %' };
/* Für die Regler: Werte zwischen 0 und 1, sehr kleine Raten gestreckt */
const mUp = (k, v) => Math.round((k === 'pick' || k === 'load' ? Math.sqrt(v || 0) : v || 0) * 100), mDn = (k, v) => k === 'pick' || k === 'load' ? (v / 100) ** 2 : v / 100;
Object.assign(ui.opt, { pm: {}, pmPap: 'rau', pmPapS: 100, pmPapI: false, pmMir: '', pmCl: false, pmTr: true, pmTrO: 45 });
const medOf = t => t?.startsWith('m_') ? t.slice(2) : '', medSet = id => ({ ...MED[id], ...ui.opt.pm[id] });

/* ---------- Papier: 512er Kachel, Höhen 0 bis 1 gleichmäßig verteilt ---------- */
const PAPIERE = { rau: 'Aquarell, rau', fein: 'Zeichenkarton', lein: 'Leinwand', grob: 'Grobe Leinwand', buett: 'Bütten mit Rippen', wabe: 'Pastellpapier', faser: 'Reispapier', holz: 'Holz', putz: 'Putz', glatt: 'Glatt' };
const PAPMEM = new Map(), PSZ = 512;
function noiseTile(seed, cx, cy, oct = 1) {
  const o = new Float32Array(PSZ * PSZ); let amp = 1;
  for (let q = 0; q < oct; q++, cx *= 2, cy *= 2, amp *= .5) {
    const X = Math.min(PSZ, cx), Y = Math.min(PSZ, cy), r = rng(seed + q * 97), g = Float32Array.from({ length: X * Y }, r), ss = t => t * t * (3 - 2 * t);
    for (let y = 0; y < PSZ; y++) { const fy = y * Y / PSZ, y0 = Math.floor(fy), ty = ss(fy - y0), a = y0 * X, b = (y0 + 1) % Y * X; for (let x = 0; x < PSZ; x++) { const fx = x * X / PSZ, x0 = Math.floor(fx), tx = ss(fx - x0), x1 = (x0 + 1) % X; o[y * PSZ + x] += amp * lerp(lerp(g[a + x0], g[a + x1], tx), lerp(g[b + x0], g[b + x1], tx), ty); } }
  } return o;
}
/* gleich viele Pixel je Höhenstufe, damit alle Papiere ähnlich viel Farbe annehmen */
function evenOut(a) { const n = a.length; let lo = Infinity, hi = -Infinity; for (const v of a) { if (v < lo) lo = v; if (v > hi) hi = v; } const B = 4096, H = new Uint32Array(B + 1), k = B / (hi - lo || 1); for (const v of a) H[(v - lo) * k | 0]++; let s = 0; const C = Float32Array.from(H, h => { s += h; return (s - h / 2) / n; }); return a.map(v => C[(v - lo) * k | 0]); }
function paperTile(id) {
  if (PAPMEM.has(id)) return PAPMEM.get(id); const N = PSZ, f = 2 * Math.PI / N, mk1 = fn => { const o = new Float32Array(N * N); for (let y = 0, i = 0; y < N; y++) for (let x = 0; x < N; x++, i++) o[i] = fn(x, y, i); return o; }; let t;
  if (id === 'fleck') t = noiseTile(90, 24, 24, 3); else if (id === 'glatt') t = noiseTile(5, 512, 512); else if (id === 'fein') { const a = noiseTile(11, 170, 170, 2), b = noiseTile(12, 40, 40); t = mk1((x, y, i) => a[i] + b[i] * .3); } else if (id === 'rau') { const a = noiseTile(21, 150, 150, 2), b = noiseTile(22, 52, 52); t = mk1((x, y, i) => a[i] + b[i] * .45); }
  else if (id === 'lein' || id === 'grob') { const n = id === 'lein' ? 84 : 44, w = noiseTile(31, 90, 90, 2), wx = noiseTile(32, 12, 60), wy = noiseTile(33, 60, 12); t = mk1((x, y, i) => { const u = x * n / N + wx[i] * .5, v = y * n / N + wy[i] * .5, over = (Math.floor(u) + Math.floor(v)) & 1, a = Math.sin(Math.PI * (u - Math.floor(u))), b = Math.sin(Math.PI * (v - Math.floor(v))); return (over ? a * (.55 + .45 * b) : b * (.55 + .45 * a)) + w[i] * .3; }); }
  else if (id === 'buett') { const a = noiseTile(41, 128, 128, 2), w = noiseTile(42, 8, 8); t = mk1((x, y, i) => Math.sin(y * f * 72 + w[i] * 2) * .55 + (Math.abs((x + w[i] * 6) % 128 - 64) < 1.6 ? -.7 : 0) + a[i] * .9); }
  else if (id === 'wabe') { const a = noiseTile(51, 128, 128, 2), wx = noiseTile(52, 30, 30), wy = noiseTile(53, 30, 30); t = mk1((x, y, i) => { const u = (x + wx[i] * 5) * f * 48, v = (y + wy[i] * 5) * f * 28; return -(Math.cos(u) + Math.cos(u / 2 + v * 1.5) + Math.cos(u / 2 - v * 1.5)) * .5 + a[i] * .7; }); }
  else if (id === 'holz') { const w = noiseTile(61, 4, 3, 2), a = noiseTile(62, 256, 6), b = noiseTile(63, 128, 4, 2); t = mk1((x, y, i) => Math.sin(x * f * 14 + w[i] * 9) * .45 + a[i] * .8 + b[i] * .5); }
  else if (id === 'putz') { const a = noiseTile(71, 20, 20, 5); t = mk1((x, y, i) => Math.abs(a[i] - .97)); }
  else { const a = noiseTile(81, 100, 100, 2), r = rng(82); t = a.map(v => v * .5); for (let k = 0; k < 420; k++) { let x = r() * N, y = r() * N, d = r() * 7; const l = 40 + r() * 120, h = .25 + r() * .5; for (let s = 0; s < l; s++) { d += (r() - .5) * .22; x += Math.cos(d); y += Math.sin(d); const X = (Math.floor(x) + N * 9) % N, Y = (Math.floor(y) + N * 9) % N; t[Y * N + X] = Math.max(t[Y * N + X], .5 + h); } } }
  const e = evenOut(t); PAPMEM.set(id, e); return e;
}
/* Kachel in Bildpixeln: pp = Punkt je Bildpixel */
let grainMem = null;
function grainFor(pp, id = ui.opt.pmPap, size = ui.opt.pmPapS, inv = ui.opt.pmPapI) {
  const k = clamp(pp / (.48 * size / 100), .25, 1), n = Math.round(PSZ / k), key = [id, n, inv].join(); return grainMem?.key === key ? grainMem : grainMem = { key, n, g: scaleTile(paperTile(id), n, inv) };
}
function scaleTile(s, n, inv) {
  const g = new Float32Array(n * n), f = PSZ / n;
  for (let y = 0; y < n; y++) { const v = y * f, y0 = v | 0, ty = v - y0, a = y0 % PSZ * PSZ, b = (y0 + 1) % PSZ * PSZ; for (let x = 0; x < n; x++) { const u = x * f, x0 = u | 0, tx = u - x0, x1 = (x0 + 1) % PSZ, q = lerp(lerp(s[a + x0], s[a + x1], tx), lerp(s[b + x0], s[b + x1], tx), ty); g[y * n + x] = inv ? 1 - q : q; } } return g;
}

/* ---------- Malmaschine ---------- */
const MPOOL = {}, sstep = (a, b, x) => { const t = clamp((x - a) / (b - a), 0, 1); return t * t * (3 - 2 * t); };
const vary = (c, j, r) => { if (!j) return c; const l = (r() - .5) * 46 * j; return [c[0] + l + (r() - .5) * 26 * j, c[1] + l + (r() - .5) * 26 * j, c[2] + l + (r() - .5) * 26 * j]; };
class MPaint {
  constructor(c, o) {
    const w = this.w = c.width, h = this.h = c.height, n = w * h; this.c = c; Object.assign(this, { m: o.m, op: 1, sel: o.sel, grain: o.grain, src: o.src, reps: o.reps || null, pool: o.pool || 'bild', echt: o.echt ?? false }); this.I = c.g.getImageData(0, 0, w, h); this.out = this.I.data;
    const P0 = MPOOL[this.pool]; this.B = P0?.n === n ? P0 : MPOOL[this.pool] = { n, A: new Float32Array(n), C: new Uint8ClampedArray(n * 4), H: new Float32Array(n), px: new Uint8ClampedArray(n * 4) }; this.px = this.B.px; this.px.set(this.out); this.rnd = rng(o.seed || 7); this.prof = new Map(); this.blot = new Map(); this.dirty = this.used = null;
  }
  /* Borstenbild quer zum Strich */
  bristles(r) {
    const k = Math.round(r * 2), q = this.prof.get(k); if (q) return q; const n = 2 * Math.ceil(r) + 3, R = rng(k + 3), cell = Math.max(1.3, r / 11), g = Float32Array.from({ length: Math.ceil(n / cell) + 3 }, R), g2 = Float32Array.from({ length: Math.ceil(n / cell / 3) + 3 }, R), b = new Float32Array(n), t = new Float32Array(n), j = Array.from({ length: n }, () => null), br = this.m.br || 0;
    for (let i = 0; i < n; i++) { const u = i / cell, a = u | 0, v = lerp(g[a], g[a + 1], u - a), u2 = u / 3, a2 = u2 | 0, v2 = lerp(g2[a2], g2[a2 + 1], u2 - a2), z = v * .65 + v2 * .35; t[i] = z; b[i] = lerp(1, sstep(.3, .72, z) ** 2 * 1.15 + .02, br); const l = (v2 - .5) * 2 + (v - .5); j[i] = [l + (g[(a + 5) % g.length] - .5) * .8, l, l + (g[(a + 9) % g.length] - .5) * .8]; }
    const o = { n, b, t, j, mid: Math.ceil(r) + 1 }; this.prof.set(k, o); return o;
  }
  /* Fleckenmuster passend zur Pinselgröße */
  blots() { const m = this.m; if (!m.blot && !m.wet) return null; const n = Math.round(PSZ / clamp((m.blot ? 75 : 46) / this.r, .3, 1)); let g = this.blot.get(n); if (!g) this.blot.set(n, g = scaleTile(paperTile('fleck'), n)); return { n, g }; }
  colAt(x, y) { const s = this.src; if (!s) return null; const X = clamp(x * s.fx | 0, 0, s.w - 1), Y = clamp(y * s.fy | 0, 0, s.h - 1), i = (Y * s.w + X) * 4, d = s.d; return d[i + 3] > 8 ? [d[i], d[i + 1], d[i + 2]] : [255, 255, 255]; }
  start(r, col, op = 1, load = null) { this.r = Math.max(.6, r); this.col = col; this.op = op; this.load = load; this.path = []; this.len = 0; this.rest = 0; this.n = 0; this.st = (this.reps || [null]).map(() => ({ F: null, amt: 1 })); this.last = null; this.used = null; this.sw = 1; this.bl = this.blots(); this.jcol = null; this.step = Math.max(.75, this.r * (this.m.step || (this.m.k === 'fleck' ? .3 : this.m.flat || this.m.chis ? .07 : .12))); }
  /* geglätteter Weg: Kurven durch die Mitten der Mauspunkte */
  point(x, y, p = 1) {
    const L = this.path, l = L[L.length - 1]; if (l && Math.hypot(x - l.x, y - l.y) < .5) return; if (l && this.m.spd) this.sw = lerp(this.sw, clamp(1.15 - Math.hypot(x - l.x, y - l.y) / this.r * .14, .35, 1), .3); L.push({ x, y, p: p * (this.m.spd ? this.sw : 1) }); if (L.length < 2) return;
    const b = L[L.length - 2], a = L.length > 2 ? L[L.length - 3] : null, m0 = a ? { x: (a.x + b.x) / 2, y: (a.y + b.y) / 2, p: (a.p + b.p) / 2 } : b, c = L[L.length - 1], m1 = { x: (b.x + c.x) / 2, y: (b.y + c.y) / 2, p: (b.p + c.p) / 2 }, n = Math.max(1, Math.ceil(Math.hypot(m1.x - m0.x, m1.y - m0.y) / Math.max(2, this.r * .2)));
    for (let i = 1; i <= n; i++) { const t = i / n, u = 1 - t; this.line(u * u * m0.x + 2 * u * t * b.x + t * t * m1.x, u * u * m0.y + 2 * u * t * b.y + t * t * m1.y, lerp(m0.p, m1.p, t), m0); } if (L.length > 4) L.shift();
  }
  line(x, y, p, from) { const a = this.last || from, d = Math.hypot(x - a.x, y - a.y); if (d < 1e-6) return; const dx = (x - a.x) / d, dy = (y - a.y) / d; let s = this.n ? this.step - this.rest : 0; for (; s <= d; s += this.step) { const t = s / d; this.dabs(lerp(a.x, x, t), lerp(a.y, y, t), dx, dy, lerp(a.p ?? p, p, t)); this.len += this.step; } this.rest = d - (s - this.step); this.last = { x, y, p }; }
  /* Rest bis zum letzten Punkt, ein Klick ohne Bewegung setzt einen Tupfer */
  stop() { const L = this.path, l = L?.[L.length - 1]; if (!l) return; if (!this.n) { for (let i = 0; i < 4; i++) this.dabs(l.x + i * .3, l.y, .8, .6, l.p); } else this.line(l.x, l.y, l.p); }
  dabs(x, y, dx, dy, p) { this.n++; const R = this.reps; if (!R) return this.dab(this.st[0], x, y, dx, dy, p); R.forEach((m, i) => this.dab(this.st[i], m[0] * x + m[2] * y + m[4], m[1] * x + m[3] * y + m[5], m[0] * dx + m[2] * dy, m[1] * dx + m[3] * dy, p)); }
  dab(S0, x, y, dx, dy, p) { const r = this.r * (this.m.k === 'mix' && !this.m.spd ? .55 + .45 * p : p); const k = this.m.k; k === 'lay' ? this.layDab(x, y, r, p) : k === 'mix' ? this.mixDab(S0, x, y, dx, dy, Math.max(.6, r)) : this.flecks(x, y, dx, dy, r); }
  mark(x, y, r) { const q = clipR(this.c, x - r - 2, y - r - 2, 2 * r + 5, 2 * r + 5); if (q) { this.dirty = uni(this.dirty, q); this.used = uni(this.used, q); } return q; }
  under(x, y, r) { const d = this.out, w = this.w; let R = 0, G = 0, B = 0, A = 0; for (let j = -2; j <= 2; j++) for (let i = -2; i <= 2; i++) { const X = Math.round(x + i * r * .3), Y = Math.round(y + j * r * .3); if (X < 0 || Y < 0 || X >= w || Y >= this.h) continue; const o = (Y * w + X) * 4, a = d[o + 3]; R += d[o] * a; G += d[o + 1] * a; B += d[o + 2] * a; A += a; } return A ? [R / A, G / A, B / A, A / 6375] : null; }
  layDab(x, y, r, p) {
    const q = this.mark(x, y, r); if (!q) return; const { m, w } = this, { A, C } = this.B, G = m.grain ? this.grain : null, gn = G?.n, gg = G?.g, ga = m.grain || 0, so = Math.max(.02, m.soft ?? .3), flow = m.flow * (m.acc === 'add' ? lerp(.5, 1, p) : 1), rc = m.reach ? m.reach * (.55 + .45 * p) : 1, chis = m.chis, R = this.rnd, bo = m.blot ? this.bl.g : null, bn = this.bl?.n, bx = R() * bn | 0, by = R() * bn | 0;
    let col = this.colAt(x, y) || this.col; if (m.pick) { const u = this.under(x, y, r); if (u) { this.mixc = this.mixc && this.path.length > 1 && this.n > 1 ? this.mixc : u; const M = this.mixc; for (let c = 0; c < 3; c++) M[c] = lerp(M[c], u[c], .15); const k = Math.min(.85, Math.sqrt(m.pick)) * u[3]; col = this.echt ? [...pgMix(col[0], col[1], col[2], M[0], M[1], M[2], k)] : [0, 1, 2].map(c => lerp(col[c], M[c], k)); } } if (this.jcol === null || R() < .2) this.jcol = vary([0, 0, 0], m.jit, R); const cr = col[0] + this.jcol[0], cg = col[1] + this.jcol[1], cb = col[2] + this.jcol[2];
    for (let Y = q.y; Y < q.y + q.h; Y++) for (let X = q.x, gy = gn ? Y % gn * gn : 0; X < q.x + q.w; X++) {
      const dx = X + .5 - x, dy = Y + .5 - y; let d; if (chis) { const u = (dx - dy) * .7071, t = (dx + dy) * .7071; d = Math.max(Math.abs(t) / r, Math.abs(u) / (r * chis)); } else d = Math.sqrt(dx * dx + dy * dy) / r; if (d >= 1) continue; let v = d <= 1 - so ? 1 : (1 - d) / so; if (so > .4) v = m.wet ? v : v * v * (3 - 2 * v);
      if (bo) { const z = bo[(Y + by) % bn * bn + (X + bx) % bn]; v *= clamp((z - .62) * 7, 0, 1); } if (gg && !m.wet) { const g = gg[gy + X % gn]; v = lerp(v, clamp((g - 1 + v * rc) / .22, 0, 1), ga); } if (m.spk) v *= lerp(1, R() * 2, m.spk); if (v <= .002) continue;
      const i = Y * w + X, a = A[i], n = m.acc === 'max' ? Math.max(a, v) : a + (1 - a) * v * flow; if (n <= 0) continue; const k = Math.max((n - a) / n, this.src && m.acc === 'max' ? v * .25 : 0), j = i * 4; A[i] = n; C[j] += (cr - C[j]) * k; C[j + 1] += (cg - C[j + 1]) * k; C[j + 2] += (cb - C[j + 2]) * k;
    }
  }
  mixDab(S0, x, y, dx, dy, r) {
    const q = this.mark(x, y, r); if (!q) return; const { m, w, px, echt } = this, H = this.B.H, W = this.bristles(r), { n, b, t, j, mid } = W, G = m.grain ? this.grain : null, gn = G?.n, gg = G?.g, ga = m.grain || 0, sel = this.sel?.a, flat = m.flat, imp = m.imp > 0, own = this.src, jt = (m.jit || 0) * 26;
    if (!S0.F || S0.F.length !== n * 4) { const o = S0.F, on = o ? o.length / 4 : 0, F = S0.F = new Float32Array(n * 4); S0.col = new Float32Array(n * 3); for (let i = 0; i < n; i++) if (o) { const k = clamp(Math.round(i * on / n), 0, on - 1) * 4; for (let c = 0; c < 4; c++) F[i * 4 + c] = o[k + c]; } S0.s = new Float32Array(n * 5); S0.neu = !o; S0.set = false; S0.tick = 0; }
    const F = S0.F, T0 = S0.col, s = S0.s; if (!m.smear && (S0.neu || own && S0.tick++ % 3 === 0 || !own && !S0.set)) { for (let i = 0; i < n; i++) { const u = i - mid, c = own ? this.colAt(x - dy * u, y + dx * u) : this.load ? this.load[clamp(Math.floor(i / n * this.load.length), 0, this.load.length - 1)] : this.col; for (let k = 0; k < 3; k++) T0[i * 3 + k] = clamp(c[k] + j[i][k] * jt, 0, 255); } S0.set = !own; }
    if (S0.neu && !m.smear) for (let i = 0; i < n; i++) { F[i * 4] = T0[i * 3]; F[i * 4 + 1] = T0[i * 3 + 1]; F[i * 4 + 2] = T0[i * 3 + 2]; F[i * 4 + 3] = 1; }
    s.fill(0); if (m.dry) S0.amt = Math.max(0, 1 - this.len / (this.r * lerp(170, 20, m.dry))); const amt = S0.amt, dep = m.dep, first = S0.neu && m.smear, band = Math.max(1, r * .16), fl = flat ? r * flat : r;
    for (let Y = q.y; Y < q.y + q.h; Y++) for (let X = q.x, gy = gn ? Y % gn * gn : 0; X < q.x + q.w; X++) {
      const ex = X + .5 - x, ey = Y + .5 - y, u = ey * dx - ex * dy, al = ex * dx + ey * dy, i = Math.round(u) + mid; if (i < 0 || i >= n) continue; let v; if (flat) { v = Math.min(r - Math.abs(u), fl - Math.abs(al)) + .5; } else v = r - Math.sqrt(ex * ex + ey * ey) + .5; if (v <= 0) continue; if (v > 1) v = 1; const o = Y * w + X, z = o * 4, ca = px[z + 3] / 255;
      if (al < band && al > -band) { const e = i * 5; s[e] += px[z] * ca; s[e + 1] += px[z + 1] * ca; s[e + 2] += px[z + 2] * ca; s[e + 3] += ca; s[e + 4]++; } if (first) continue;
      v *= b[i] * dep; if (amt < 1) v *= clamp((amt * 1.25 - 1 + t[i]) * 4, 0, 1); if (gg) v *= lerp(1, clamp((gg[gy + X % gn] - .42) * 4, 0, 1), ga); if (sel) v *= sel[o] / 255; v *= F[i * 4 + 3]; if (v <= .003) continue; if (v > 1) v = 1;
      const na = ca + (1 - ca) * v, k = v / na, f = i * 4; if (echt) { const q = pgMix(px[z], px[z + 1], px[z + 2], F[f], F[f + 1], F[f + 2], k); px[z] = q[0]; px[z + 1] = q[1]; px[z + 2] = q[2]; } else { px[z] += (F[f] - px[z]) * k; px[z + 1] += (F[f + 1] - px[z + 1]) * k; px[z + 2] += (F[f + 2] - px[z + 2]) * k; } px[z + 3] = na * 255; if (imp) H[o] += (t[i] * amt - H[o]) * v;
    }
    const pk = first ? 1 : m.pick, ld = m.load; for (let i = 0; i < n; i++) { const e = i * 5, f = i * 4, c = s[e + 4]; if (c) { const a = s[e + 3], A = a / c; if (a > .01) { const k = first ? 1 : pk * A / Math.max(.05, pk * A + F[f + 3] * (1 - pk)); if (echt) { const q = pgMix(F[f], F[f + 1], F[f + 2], s[e] / a, s[e + 1] / a, s[e + 2] / a, k); F[f] = q[0]; F[f + 1] = q[1]; F[f + 2] = q[2]; } else { F[f] += (s[e] / a - F[f]) * k; F[f + 1] += (s[e + 1] / a - F[f + 1]) * k; F[f + 2] += (s[e + 2] / a - F[f + 2]) * k; } } if (m.smear) F[f + 3] += (A - F[f + 3]) * pk; } if (ld) { const g = i * 3; if (echt) { const q = pgMix(F[f], F[f + 1], F[f + 2], T0[g], T0[g + 1], T0[g + 2], ld); F[f] = q[0]; F[f + 1] = q[1]; F[f + 2] = q[2]; } else { F[f] += (T0[g] - F[f]) * ld; F[f + 1] += (T0[g + 1] - F[f + 1]) * ld; F[f + 2] += (T0[g + 2] - F[f + 2]) * ld; } } } S0.neu = false;
  }
  flecks(x, y, dx, dy, r) {
    const R = this.rnd, m = this.m; for (let k = 0; k < 3; k++) { const a = R() * 7, d = Math.sqrt(R()) * r * .8, cx = x + Math.cos(a) * d, cy = y + Math.sin(a) * d, t = Math.atan2(dy, dx) + (R() - .5) * .7; this.fleck(cx, cy, r * (.26 + R() * .16), Math.max(.8, r * (.07 + R() * .05)), t, vary(this.colAt(cx, cy) || (this.load ? this.load[R() * this.load.length | 0] : this.col), m.jit, R), m.dep); }
  }
  fleck(x, y, L, B, t, col, al) {
    const q = this.mark(x, y, L); if (!q) return; const { px, w, m } = this, H = this.B.H, c = Math.cos(t), s = Math.sin(t), sel = this.sel?.a, G = m.grain ? this.grain : null, sd = this.rnd() * 9; for (let Y = q.y; Y < q.y + q.h; Y++) for (let X = q.x; X < q.x + q.w; X++) { const ex = X + .5 - x, ey = Y + .5 - y, u = ex * c + ey * s, v0 = ey * c - ex * s, e = Math.max(0, Math.abs(u) - L + B), d = Math.sqrt(e * e + v0 * v0); if (d >= B) continue; const o = Y * w + X, z = o * 4; let v = Math.min(1, (B - d) * 1.2) * al; if (G) v *= lerp(1, clamp((G.g[Y % G.n * G.n + X % G.n] - .3) * 4, 0, 1), m.grain); if (sel) v *= sel[o] / 255; if (v <= 0) continue; const ca = px[z + 3] / 255, na = ca + (1 - ca) * v, k = v / na, st = m.imp ? .5 + .5 * Math.sin(v0 * 2.4 / Math.max(1, B * .3) + sd) * .6 : 0; px[z] += (col[0] - px[z]) * k; px[z + 1] += (col[1] - px[z + 1]) * k; px[z + 2] += (col[2] - px[z + 2]) * k; px[z + 3] = na * 255; if (m.imp) H[o] += (st - H[o]) * v; }
  }
  /* geänderten Bereich ausrechnen und zeigen */
  flush(show = true) {
    const q0 = this.dirty; if (!q0) return; this.dirty = null; const q = clipR(this.c, q0.x - 1, q0.y - 1, q0.w + 2, q0.h + 2), { w, px, out, m } = this, { A, C, H } = this.B, X1 = q.x + q.w, Y1 = q.y + q.h;
    if (m.k === 'lay') {
      const op = this.op, sel = this.sel?.a, G = m.wet ? this.grain : null, bl = this.bl?.g, bn = this.bl?.n; for (let Y = q.y; Y < Y1; Y++) for (let X = q.x; X < X1; X++) {
        const i = Y * w + X; let a = A[i]; if (!a) continue; const z = i * 4;
        if (m.wet) { const n = bl[Y % bn * bn + X % bn], g = G.g[Y % G.n * G.n + X % G.n]; a += (n - .5) * .16 + (g - .5) * .05; const e = (a - .29) / .075; a = clamp((a - .17) / .07, 0, 1) * (.4 + .42 * Math.exp(-e * e) + (n - .5) * .16) * (1 - m.grain * .55 * g); }
        a *= op; if (sel) a *= sel[i] / 255; if (a <= 0) { out[z] = px[z]; out[z + 1] = px[z + 1]; out[z + 2] = px[z + 2]; out[z + 3] = px[z + 3]; continue; } const ab = px[z + 3] / 255, na = ab + (1 - ab) * a; for (let c = 0; c < 3; c++) { const cb = px[z + c], cs = C[z + c], mx = m.mul ? cs * (1 - ab) + ab * cs * cb / 255 : cs; out[z + c] = (cb * ab * (1 - a) + mx * a) / na; } out[z + 3] = na * 255;
      }
    } else { const k = (m.imp || 0) * 105, h = this.h; for (let Y = q.y; Y < Y1; Y++) for (let X = q.x; X < X1; X++) { const i = Y * w + X, z = i * 4; let l = 0; if (k && H[i] && X && Y && X < w - 1 && Y < h - 1) l = clamp((H[i + 1] - H[i - 1] + H[i + w] - H[i - w]) * k, -70, 80); if (l) l *= px[z + 3] / 255; out[z] = px[z] + l; out[z + 1] = px[z + 1] + l; out[z + 2] = px[z + 2] + l; out[z + 3] = px[z + 3]; } }
    if (show) this.c.g.putImageData(this.I, 0, 0, q.x, q.y, q.w, q.h);
  }
  /* Strich festhalten, damit der nächste darauf aufbaut */
  end(show = true) { this.stop(); this.flush(show); const u = this.used; if (!u) return; const q = clipR(this.c, u.x - 1, u.y - 1, u.w + 2, u.h + 2), { A, C, H } = this.B; for (let Y = q.y; Y < q.y + q.h; Y++) { const a = Y * this.w + q.x, b = a + q.w; A.fill(0, a, b); C.fill(0, a * 4, b * 4); H.fill(0, a, b); this.px.set(this.out.subarray(a * 4, b * 4), a * 4); } this.used = null; this.mixc = null; }
}

/* ---------- Klonen: Farben aus einem Foto ---------- */
/* it.cl = { a: Bild, r: Ausschnitt x, y, w, h in Anteilen }, sonst liefert das Bild selbst die Farben */
let cloneMem = null;
const cloneAsset = it => it.cl && assets[it.cl.a] ? it.cl.a : it.asset;
function cloneSrc(it, w, h, r) {
  const k = cloneAsset(it), b = BM.get(k); if (!b) { void bmGet({ asset: k, w: it.w, h: it.h }).catch(() => { }); return null; } const R = it.cl?.r || [0, 0, 1, 1], f = Math.max(1, 2 ** Math.round(Math.log2(Math.max(1, r * .3)))), W = Math.max(1, Math.round(w / f)), H = Math.max(1, Math.round(h / f)), key = [k, W, H, R].join(); if (cloneMem?.key === key) return cloneMem;
  const c = shrink(b.c, R[0] * b.c.width, R[1] * b.c.height, R[2] * b.c.width, R[3] * b.c.height, W, H); return cloneMem = { key, w: W, h: H, fx: W / w, fy: H / h, d: c.g.getImageData(0, 0, W, H).data };
}
/* sauber in Halbierungen verkleinern */
function shrink(s, x, y, w, h, W, H) { let c = s; while (w > W * 2 || h > H * 2) { const a = Math.max(W, Math.ceil(w / 2)), b = Math.max(H, Math.ceil(h / 2)), n = cvs(a, b); n.g.imageSmoothingQuality = 'high'; n.g.drawImage(c, x, y, w, h, 0, 0, a, b); c = n; x = y = 0; w = a; h = b; } const o = cvs(W, H, true); o.g.imageSmoothingQuality = 'high'; o.g.drawImage(c, x, y, w, h, 0, 0, W, H); return o; }

/* ---------- Spiegeln und Kaleidoskop ---------- */
const MIRR = { '': 'aus', v: 'links und rechts', h: 'oben und unten', q4: 'vierfach', k6: 'Kaleidoskop, 6 Teile', k8: 'Kaleidoskop, 8 Teile', k12: 'Kaleidoskop, 12 Teile' };
function mirReps(k, w, h) {
  if (!k) return null; const X = w / 2, Y = h / 2, about = m => mul(mul(mT(X, Y), m), mT(-X, -Y)), I = [1, 0, 0, 1, 0, 0]; if (k === 'v') return [I, about([-1, 0, 0, 1, 0, 0])]; if (k === 'h') return [I, about([1, 0, 0, -1, 0, 0])]; if (k === 'q4') return [I, about([-1, 0, 0, 1, 0, 0]), about([1, 0, 0, -1, 0, 0]), about([-1, 0, 0, -1, 0, 0])];
  const n = +k.slice(1) / 2, o = []; for (let i = 0; i < n; i++) { const a = i * 2 * Math.PI / n, c = Math.cos(a), s = Math.sin(a), R = [c, s, -s, c, 0, 0]; o.push(about(R), about(mul(R, [-1, 0, 0, 1, 0, 0]))); } return o;
}
const mirAxes = k => ({ v: [90], h: [0], q4: [0, 90], k6: [30, 90, 150], k8: [0, 45, 90, 135], k12: [0, 30, 60, 90, 120, 150] })[k] || [];
function mirGuides() {
  const it = imgOf(), k = ui.opt.pmMir; if (!k) return ''; let c, R; if (it) { c = ap(it.m, it.w / 2, it.h / 2); R = Math.max(it.w, it.h) * mScale(it.m); if (it.leer) { const g = page(); c = { x: g.x + g.w / 2, y: g.y + g.h / 2 }; R = Math.max(g.w, g.h); } } else { const g = page(); c = { x: g.x + g.w / 2, y: g.y + g.h / 2 }; R = Math.max(g.w, g.h); }
  const s = toS(c.x, c.y), r = R * view.z * .6, rot = it && !it.leer ? Math.atan2(it.m[1], it.m[0]) : 0; return mirAxes(k).map(a => { const t = a * D2R + rot, x = Math.cos(t) * r, y = Math.sin(t) * r; return `<path d="M${s.x - x} ${s.y - y}L${s.x + x} ${s.y + y}" class="mir"/>`; }).join('');
}

/* ---------- Werkzeuge ---------- */
let mixLoad = null; /* Mehrere Farben aus dem Mischer */
function medStart(id, e) {
  const L = strokeStart(e, true, {}); if (!L) return null; const m = medSet(id), c = L.c, r = dabR(L.it, L.b), pp = pixScale(L.it, c.width); let src = null; if (ui.opt.pmCl && !m.smear) { src = cloneSrc(L.it, c.width, c.height, r); if (!src && !L.fresh) { toast('Das Foto wird noch geladen, bitte gleich noch einmal'); bmAbort(); D = null; return null; } }
  if (L.fresh || L.it.leer) src = null; const E = L.eng = new MPaint(c, { m, sel: L.sel, grain: grainFor(pp), src, reps: mirReps(ui.opt.pmMir, c.width, c.height), echt: ui.opt.pmEcht, seed: Date.now() & 0xffff }); E.start(r, hex2rgb(ui.opt.bmCol), m.k === 'lay' ? (m.op ?? 100) / 100 : 1, mixLoad && !src ? mixLoad : null); if (mixLoad && m.k === 'lay') E.col = mixLoad[mixLoad.length >> 1];
  L.finish = () => { E.end(); if (m.k !== 'lay' && (m.op ?? 100) < 100) { const g = c.g; g.save(); g.globalAlpha = 1 - m.op / 100; g.drawImage(L.base, 0, 0); g.restore(); } }; return L;
}
const medTool = id => pixTool(MED[id].n, MED[id].tip + (MED[id].smear ? '' : ' Alt + Klick nimmt eine Farbe auf.'), { opts: 'med', alt: MED[id].smear ? null : e => { mixLoad = null; altPick(e); }, start: e => medStart(id, e), dab(L, q, e) { L.eng.point(q.x, q.y, e.pen ? clamp(e.pr * 1.3, .1, 1) : 1); L.eng.flush(); }, over: mirGuides });
for (const id in MED) T['m_' + id] = medTool(id);
const MFLY = { mfarb: { n: 'Öl und deckende Farben', L: ['oil', 'flat', 'imp', 'knife', 'gou', 'dry', 'impr'] }, mnass: { n: 'Aquarell, Tusche und Sprühfarbe', L: ['water', 'wet', 'ink', 'air', 'sponge'] }, mtrock: { n: 'Kreide, Kohle und Stifte', L: ['chalk', 'past', 'char', 'pencil', 'marker'] }, mwisch: { n: 'Verwischen und Mischen', L: ['stump', 'wash'] } };
for (const f of Object.values(MFLY)) { f.L = f.L.map(k => 'm_' + k); f.at = f.L[0]; }
T.m_wet = pixTool(MED.wet.n, MED.wet.tip + ' Alt + Klick nimmt eine Farbe auf.', { opts: 'med', alt: e => { mixLoad = null; altPick(e); }, start: wetStart, dab: wetPut, over: mirGuides }); T.m_wet.up = wetUp; { const lv = T.m_wet.leave; T.m_wet.leave = function () { lv?.call(this); wetDry(); }; }
/* Jedes Malmittel merkt sich seine Größe */
let medNow = '', medS0 = 0;
function medRefresh() { const id = medOf(ui.tool); if (id !== medNow) { if (medNow) (ui.opt.pm[medNow] ||= {}).s = ui.opt.bmS; else medS0 = ui.opt.bmS; if (id) { ui.opt.bmS = medSet(id).s; if (!medNow) ui.tabB = 'med'; } else ui.opt.bmS = medS0 || ui.opt.bmS; medNow = id; } if (id && ui.opt.pmCl) { const it = imgOf(); if (it && !BM.has(cloneAsset(it))) void bmGet({ asset: cloneAsset(it), w: it.w, h: it.h }).catch(() => { }); } }
/* Pauspapier: das Foto scheint beim Klonen durch, wird aber nicht gedruckt */
let trcEl = null;
function medOverlay() {
  const it = medOf(ui.tool) && ui.opt.pmTr && imgOf(), src = it?.cl && assets[it.cl.a]; if (!src) { if (trcEl) { trcEl.remove(); trcEl = null; } return; } if (trcEl?.k !== it.cl.a) { trcEl?.remove(); trcEl = new Image(); trcEl.k = it.cl.a; trcEl.id = 'trcv'; trcEl.draggable = false; trcEl.alt = ''; trcEl.onload = () => redraw(); trcEl.src = src; } if (trcEl.nextSibling !== ov) rotEl.insertBefore(trcEl, ov); const W = trcEl.naturalWidth, H = trcEl.naturalHeight; if (!W) return;
  const R = it.cl.r, m = mul([view.z, 0, 0, view.z, -view.x * view.z, -view.y * view.z], mul(it.m, mul(mS(it.w / (R[2] * W), it.h / (R[3] * H)), mT(-R[0] * W, -R[1] * H)))); trcEl.style.transform = `matrix(${m.join(',')})`; trcEl.style.opacity = ui.opt.pmTrO / 100; trcEl.style.clipPath = `inset(${R[1] * H}px ${(1 - R[0] - R[2]) * W}px ${(1 - R[1] - R[3]) * H}px ${R[0] * W}px)`;
}

/* ---------- Automatisch malen ---------- */
/* Strichlängen und Strichgrößen je Stil: von grob nach fein, jeder Strich folgt der Form im Foto */
const AUTOS = { oil: 'Ölgemälde', imp: 'Impasto, dick aufgetragen', impr: 'Impressionistisch', flat: 'Breite Pinselstriche', knife: 'Palettmesser', water: 'Aquarell', past: 'Ölpastell', chalk: 'Kreide', char: 'Kohlezeichnung', pencil: 'Bleistiftzeichnung' };
/* Aquarell: Farben zu Flecken zusammenziehen (Kuwahara), Ränder verlaufen lassen und abdunkeln, Pigment nach Papier verteilen */
async function autoWater(full, c, o, tick) {
  const w = c.width, h = c.height, big = Math.max(w, h), k = Math.min(1, 1100 / big), W = Math.max(8, Math.round(w * k)), H = Math.max(8, Math.round(h * k)); let d = Float32Array.from(shrink(full, 0, 0, w, h, W, H).g.getImageData(0, 0, W, H).data); const rad = Math.round(lerp(11, 3, o.det / 100) * Math.max(W, H) / 1100) + 1, V = W + 1;
  for (let pass = 0; pass < 2; pass++) {
    const r = pass ? Math.max(1, rad >> 1) : rad, S5 = [0, 1, 2, 3].map(() => new Float64Array(V * (H + 1))); for (let y = 0; y < H; y++) { let a = 0, b = 0, e = 0, q = 0; for (let x = 0; x < W; x++) { const i = (y * W + x) * 4, l = d[i] * .3 + d[i + 1] * .59 + d[i + 2] * .11; a += d[i]; b += d[i + 1]; e += d[i + 2]; q += l * l; const p = (y + 1) * V + x + 1; S5[0][p] = S5[0][p - V] + a; S5[1][p] = S5[1][p - V] + b; S5[2][p] = S5[2][p - V] + e; S5[3][p] = S5[3][p - V] + q; } } await tick(.15 + pass * .3);
    const n = new Float32Array(d.length); for (let y = 0; y < H; y++) { if (y % 60 === 0) await tick(.2 + pass * .3 + y / H * .2); for (let x = 0; x < W; x++) { let bv = 1e18, B = null; const z = (y * W + x) * 4; for (let q = 0; q < 4; q++) { const x0 = Math.max(0, q & 1 ? x : x - r), x1 = Math.min(W, (q & 1 ? x + r : x) + 1), y0 = Math.max(0, q & 2 ? y : y - r) * V, y1 = Math.min(H, (q & 2 ? y + r : y) + 1) * V, m = (x1 - x0) * (y1 - y0) / V, f = T0 => (T0[y1 + x1] - T0[y0 + x1] - T0[y1 + x0] + T0[y0 + x0]) / m, R = f(S5[0]), G = f(S5[1]), L = f(S5[2]), l = R * .3 + G * .59 + L * .11, v = f(S5[3]) - l * l; if (v < bv) { bv = v; B = [R, G, L]; } } n[z] = B[0]; n[z + 1] = B[1]; n[z + 2] = B[2]; n[z + 3] = d[z + 3]; } } d = n;
  }
  const E = new Float32Array(W * H); for (let y = 1; y < H - 1; y++) for (let x = 1; x < W - 1; x++) { const i = (y * W + x) * 4; let g = 0; for (let q = 0; q < 3; q++) g += Math.abs(d[i + 4 + q] - d[i - 4 + q]) + Math.abs(d[i + 4 * W + q] - d[i - 4 * W + q]); E[y * W + x] = Math.min(1, g / 260); }
  const I = c.g.getImageData(0, 0, w, h), D0 = I.data, G = grainFor(o.pp), fn = clamp(Math.round(big / 2.2), 256, 1400), F1 = scaleTile(paperTile('fleck'), fn), wob = big / 260, brd = big * .035, sm = (x, y, q) => { x = clamp(x, 0, W - 1.001); y = clamp(y, 0, H - 1.001); const a = x | 0, b = y | 0, u = x - a, v = y - b, i = (b * W + a) * 4 + q; return lerp(lerp(d[i], d[i + 4], u), lerp(d[i + 4 * W], d[i + 4 * W + 4], u), v); };
  for (let y = 0; y < h; y++) { if (y % 40 === 0) await tick(.8 + .2 * y / h); for (let x = 0; x < w; x++) { const n1 = F1[y % fn * fn + x % fn], n2 = F1[(y + 371) % fn * fn + (x + 193) % fn], g = G.g[y % G.n * G.n + x % G.n], X = (x + (n1 - .5) * wob * 2.4) * k, Y = (y + (n2 - .5) * wob * 2.4) * k, i = (y * w + x) * 4, e = E[clamp(Y | 0, 0, H - 1) * W + clamp(X | 0, 0, W - 1)], al = sm(X, Y, 3) / 255; if (al < .1) continue; const ed = Math.min(x, y, w - 1 - x, h - 1 - y) - brd * (.25 + n1 * 1.5 + n2 * .5), rim = clamp(ed / 3 + .5, 0, 1); if (!rim) continue; const wet = Math.exp(-(((ed - 7) / 6) ** 2)) * .35, dn = (.72 + (n1 - .5) * .42 + (.5 - g) * .3 + e * .55 + wet) * rim * al; for (let q = 0; q < 3; q++) { const t = clamp(sm(X, Y, q) + 10, 6, 255) / 255, a = D0[i + 3] / 255, p = D0[i + q] / 255 * a + 1 - a; D0[i + q] = 255 * p * Math.pow(t, dn); } if (D0[i + 3] < 255) D0[i + 3] = Math.max(D0[i + 3], 255 * rim * al); } }
  c.g.putImageData(I, 0, 0); return c;
}
async function autoPaint(src, c, id, o, tick, seed = 5) {
  let E0 = null; tick.sync = () => E0 && c.g.putImageData(E0.I, 0, 0);
  const w = c.width, h = c.height, m0 = { ...MED[id] }, dark = id === 'char' || id === 'pencil', wet = id === 'water', dry = id === 'chalk' || id === 'past', R = rng(seed), full = shrink(src, 0, 0, src.width, src.height, w, h); if (o.sat) { const t = cvs(w, h, true); t.g.filter = `saturate(${1 + o.sat / 100})`; t.g.drawImage(full, 0, 0); if (!CFILT) { const I = t.g.getImageData(0, 0, w, h), d = I.data, k = 1 + o.sat / 100; for (let i = 0; i < d.length; i += 4) { const y = d[i] * .2126 + d[i + 1] * .7152 + d[i + 2] * .0722; for (let j = 0; j < 3; j++) d[i + j] = y + (d[i + j] - y) * k; } t.g.putImageData(I, 0, 0); } full.g.drawImage(t, 0, 0); }
  if (wet) return autoWater(full, c, o, tick);
  const m = { ...m0, pick: m0.pick * .3, load: Math.max(m0.load || 0, .12), grain: dry || dark ? Math.min(m0.grain, .8) : m0.grain, jit: (m0.jit || 0) * o.jit / 50, dry: 0, step: .28, dep: m0.k === 'mix' ? 1 - (1 - m0.dep) ** 2.4 : m0.dep, flow: m0.flow && 1 - (1 - m0.flow) ** 2.2, soft: dark ? .5 : m0.soft }, E = new MPaint(c, { m, grain: grainFor(o.pp), seed }), big = Math.max(w, h), fine = lerp(1 / 70, 1 / 330, o.det / 100) * big, LV = dark ? [fine * 2.2, fine * 1.1, fine * .6] : dry ? [big / 40, fine * 1.8, fine] : [big / 22, big / 48, Math.max(fine * 1.7, 2), Math.max(fine, 1.6)].filter((v, i, L) => !i || v < L[i - 1] * .85);
  E0 = E;
  for (let li = 0; li < LV.length; li++) {
    const r = LV[li], f = Math.max(1, r * .4), W = Math.max(2, Math.round(w / f)), H = Math.max(2, Math.round(h / f)), ref = shrink(full, 0, 0, w, h, W, H).g.getImageData(0, 0, W, H).data, lum = Float32Array.from({ length: W * H }, (_, i) => (ref[i * 4] * .3 + ref[i * 4 + 1] * .59 + ref[i * 4 + 2] * .11)), gap = dark ? (li === 2 ? 1 : 1.5) : dry ? .75 : m.flat ? .7 : .9, gw = Math.ceil(w / (r * gap)), gh = Math.ceil(h / (r * gap)), srt = Float32Array.from(lum).sort(), lo = srt[srt.length * .02 | 0], hi = srt[srt.length * .98 | 0], ord = Array.from({ length: gw * gh }, (_, i) => i), cut = li ? lerp(34, 9, o.det / 100) : -1; for (let i = ord.length - 1; i > 0; i--) { const k = R() * (i + 1) | 0;[ord[i], ord[k]] = [ord[k], ord[i]]; }
    const at = (x, y) => clamp(y / f | 0, 0, H - 1) * W + clamp(x / f | 0, 0, W - 1), grad = (x, y) => { const X = clamp(x / f | 0, 1, W - 2), Y = clamp(y / f | 0, 1, H - 2), i = Y * W + X; if (W < 3 || H < 3) return [0, 0]; return [lum[i + 1] - lum[i - 1] + (lum[i + 1 - W] - lum[i - 1 - W] + lum[i + 1 + W] - lum[i - 1 + W]) / 2, lum[i + W] - lum[i - W] + (lum[i + W - 1] - lum[i - W - 1] + lum[i + W + 1] - lum[i - W + 1]) / 2]; };
    for (let n = 0; n < ord.length; n++) {
      if (n % 40 === 0) await tick((li + n / ord.length) / LV.length); const g = ord[n]; let x = (g % gw + .2 + R() * .6) * r * gap, y = ((g / gw | 0) + .2 + R() * .6) * r * gap; if (x >= w || y >= h) continue; const i0 = at(x, y), j = i0 * 4; if (ref[j + 3] < 20) continue; let col = [ref[j], ref[j + 1], ref[j + 2]], op = 1; const cu = E.under(x, y, r) || [255, 255, 255, 1], L0 = lum[i0], lc = cu[0] * .3 + cu[1] * .59 + cu[2] * .11;
      if (dark) { if (li === 2) { const [gx, gy] = grad(x, y), G = Math.hypot(gx, gy); if (G < 16 || R() > G / 60) continue; op = clamp(G / 90, .3, .95); } else { const z = clamp((L0 - lo) / (hi - lo || 1), 0, 1), need = lc / 255 - lerp(.2, 1, Math.pow(z, .7)); if (need < .04 || R() > need * 2.5 + .2) continue; op = clamp(need * 1.1 + .06, .08, .8); } col = id === 'char' ? [38, 34, 32] : [62, 62, 68]; } else { const er = Math.hypot(cu[0] - col[0], cu[1] - col[1], cu[2] - col[2]); if (er < cut) continue; }
      const jx = vary([0, 0, 0], m.jit * .8, R); col = col.map((v, k) => v + jx[k]); if (id === 'impr') { const [gx, gy] = grad(x, y), t = Math.hypot(gx, gy) > 5 ? Math.atan2(gx, -gy) : .7 + Math.sin(x / big * 7) * .6 + (R() - .5) * .5; E.fleck(x, y, r * 1.5, r * .55, t, col, .92); if (E.dirty && n % 60 === 0) { E.flush(); } continue; }
      E.start(r, col, op); const maxL = (li === 0 ? 5 : 7) * (o.len / 50), P1 = [[x, y]]; let dx = 0, dy = 0, X = x, Y = y; const sl = r * .8, hatch = dark ? -.8 + (R() - .5) * .25 : 0;
      for (let s = 0; s < maxL / .8; s++) { let vx, vy; const [gx, gy] = grad(X, Y), G = Math.hypot(gx, gy); if (dark && li < 2) { vx = Math.cos(hatch); vy = Math.sin(hatch); } else if (G < 3) { if (dx || dy) { vx = dx; vy = dy; } else { const t = .5 + Math.sin(x / big * 6 + y / big * 4) * .9; vx = Math.cos(t); vy = Math.sin(t); } } else { vx = -gy / G; vy = gx / G; } if (vx * dx + vy * dy < 0) { vx = -vx; vy = -vy; } if (dx || dy) { vx = lerp(dx, vx, .55); vy = lerp(dy, vy, .55); const q = Math.hypot(vx, vy) || 1; vx /= q; vy /= q; } X += vx * sl; Y += vy * sl; if (X < -r || Y < -r || X > w + r || Y > h + r) break; const k = at(X, Y) * 4; if (s > 1 && Math.hypot(ref[k] - ref[j], ref[k + 1] - ref[j + 1], ref[k + 2] - ref[j + 2]) > (dark ? 40 : 34 + cut * .3)) break; P1.push([X, Y]); dx = vx; dy = vy; }
      const N = P1.length; P1.forEach(([a, b], i) => E.point(a, b, N < 3 ? .9 : lerp(.75, 1, Math.min(1, Math.min(i + 1, N - i) / 2)))); E.end(false);
    }
    E.c.g.putImageData(E.I, 0, 0); if (id === 'impr') E.end();
  } return c;
}
/* Neue Leinwand genau über dem Foto */
function overPhoto(it, b, ground, side) { const s = Math.max(b.c.width, b.c.height), k = clamp(side / s, .2, Math.max(1, 1600 / s)), c = cvs(Math.round(b.c.width * k), Math.round(b.c.height * k), true); if (ground) { c.g.fillStyle = ground; c.g.fillRect(0, 0, c.width, c.height); } return { c, n: mk('image', { asset: '', w: it.w, h: it.h, m: [...it.m], cl: { a: it.asset, r: [0, 0, 1, 1] }, name: 'Gemälde' }, [], {}) }; }
const GROUND = { '#ffffff': 'Weiß', '#f3ead7': 'Naturweiß', '#c9b18a': 'Packpapier', '#8d8f94': 'Grau', '#2a2a2e': 'Schwarz', '': 'durchsichtig' };
/* über dem Foto und über allen Gemälden, die schon davon gemacht wurden */
const aboveAll = f => f.items.findLastIndex(i => i === f.it || i.cl?.a === f.it.asset);
const needPhoto = () => { const it = imgOf(); if (!it) toast('Bitte zuerst ein Foto auswählen'); return it; };
let autoRun = 0;
const MCMD = {
  async clone() {
    const it = needPhoto(); if (!it) return; const v = await form('Foto als Gemälde klonen', [['g', 'Malgrund', GROUND, '#ffffff'], ['t', 'Foto als Pauspapier durchscheinen lassen', 'check', true]], 'Leinwand anlegen'); if (!v) return; const b = await bmGet(it), f = find(it.id); if (!b || !f) return; const { c, n } = overPhoto(it, b, v.g, 2400); n.asset = bmStore({ c, opaque: !!v.g }); f.items.splice(aboveAll(f) + 1, 0, n); ui.sel = [n.id]; Object.assign(ui.opt, { pmCl: true, pmTr: v.t }); if (!medOf(ui.tool) || MED[medOf(ui.tool)].smear) setTool('m_oil'); ui.tabB = 'med'; commit(); toast('Leinwand liegt über dem Foto. Jetzt malen, die Farben kommen vom Foto.');
  },
  async auto() {
    const it = needPhoto(); if (!it) return; const v = await form('Foto automatisch malen', [['s', 'Stil', AUTOS, ui.opt.pmAuto || 'oil'], ['det', 'Einzelheiten %', 'range', ui.opt.pmDet ?? 60, 0, 100, 1], ['len', 'Strichlänge %', 'range', 50, 10, 100, 1], ['jit', 'Farbe schwankt %', 'range', 40, 0, 100, 1], ['sat', 'Farben kräftiger %', 'range', 10, 0, 100, 1], ['g', 'Malgrund', GROUND, '#f3ead7']], 'Malen'); if (!v) return; ui.opt.pmAuto = v.s; ui.opt.pmDet = +v.det;
    const b = await bmGet(it), home = TAB, f0 = find(it.id); if (!b || !f0) return; const { c, n } = overPhoto(it, b, v.g, 2000), my = ++autoRun;
    const bar = $('#dlg'); bar.innerHTML = '<div class="amal"><h2>Das Foto wird gemalt</h2><canvas></canvas><progress max="1" value="0"></progress><div class="bt"><button type="button" class="stopm">Abbrechen</button></div></div>'; const show = bar.querySelector('canvas'), kk = Math.min(1, 520 / c.width, 380 / c.height); show.width = c.width * kk; show.height = c.height * kk; const G = show.getContext('2d'), P1 = bar.querySelector('progress'), stop = () => { autoRun++; }; bar.querySelector('.stopm').onclick = stop; bar.addEventListener('cancel', stop, { once: true }); bar.showModal(); let t = performance.now();
    const tick = async k => { if (performance.now() - t < 90) return; P1.value = k; tick.sync(); G.clearRect(0, 0, show.width, show.height); G.drawImage(c, 0, 0, show.width, show.height); await new Promise(r => setTimeout(r, 0)); if (my !== autoRun) throw new TrStop(); t = performance.now(); };
    try { await autoPaint(b.c, c, v.s, { det: +v.det, len: +v.len, jit: +v.jit, sat: +v.sat, pp: pixScale(n, c.width) }, tick); if (TAB !== home) comeBack({ home }); const f = find(it.id); if (!f) return; n.asset = bmStore({ c, opaque: !!v.g }); f.items.splice(aboveAll(f) + 1, 0, n); ui.sel = [n.id]; ui.opt.pmTr = false; commit(); toast('Fertig. Das Gemälde liegt über dem Foto, mit den Malwerkzeugen kannst du weitermalen.'); } catch (x) { if (!(x instanceof TrStop)) throw x; } finally { if (bar.open) bar.close(); bar.innerHTML = ''; }
  },
  async tex() {
    if (!needPhoto()) return; const v = await form('Papierstruktur auf das Bild legen', [['p', 'Papier', PAPIERE, ui.opt.pmPap], ['a', 'Stärke %', 'range', 40, 1, 100, 1], ['s', 'Größe %', 'range', ui.opt.pmPapS, 25, 400, 5], ['i', 'Höhen und Tiefen vertauschen', 'check', false]]); if (!v) return; await withImg((it, b) => { const c = b.c, w = c.width, h = c.height, G = grainFor(pixScale(it, w), v.p, +v.s, v.i), n = G.n, g = G.g, I = c.g.getImageData(0, 0, w, h), d = I.data, k = v.a * 1.5, P0 = pxFor(it, c); for (let y = 0, i = 0; y < h; y++) { const a = y % n * n, q = (y + 1) % n * n; for (let x = 0; x < w; x++, i += 4) { const X = x % n, z = g[a + X], l = clamp((g[a + (X + 1) % n] - z + g[q + X] - z) * k + (z - .5) * v.a * .3, -90, 90) * (P0 ? P0.a[i >> 2] / 255 : 1); d[i] += l; d[i + 1] += l; d[i + 2] += l; } } c.g.putImageData(I, 0, 0); bmShow(it, c); bmCommit(it, b, true); });
  }
};
const MMENU = [...FPMENU, ['Foto als Gemälde klonen …', '', () => void MCMD.clone().catch(fail)], ['Foto automatisch malen …', '', () => void MCMD.auto().catch(fail)], ['Papierstruktur auf das Bild legen …', '', () => void MCMD.tex().catch(fail)], '-', ['Farben mischen wie echte Farbe', '', () => { ui.opt.pmEcht = !ui.opt.pmEcht; }, () => ui.opt.pmEcht], ['Zwei Farben mischen …', '', () => pgAsk()], '-', ['Farben vom Foto nehmen', '', () => { ui.opt.pmCl = !ui.opt.pmCl; }, () => ui.opt.pmCl], ['Foto als Pauspapier zeigen', '', () => { ui.opt.pmTr = !ui.opt.pmTr; }, () => ui.opt.pmTr], '-', ...Object.entries(MIRR).map(([k, n]) => [k ? (k[0] === 'k' ? n : 'Spiegeln: ' + n) : 'Ohne Spiegeln malen', '', () => { ui.opt.pmMir = k; if (k && !medOf(ui.tool)) setTool('m_oil'); }, () => ui.opt.pmMir === k]), '-', ['Palette „Malen“ mit Papier und Farbmischer', '', () => { ui.tabB = 'med'; }, () => ui.tabB === 'med']];

/* ---------- Farbmischer ---------- */
const mixer = cvs(268, 120, true); mixer.id = 'mixcv'; let mixMode = 'mal', mixE = null;
function mixClear() { mixer.g.clearRect(0, 0, 268, 120); } mixClear();
const mixAt = e => { const r = mixer.getBoundingClientRect(); return [(e.clientX - r.left) * 268 / r.width, (e.clientY - r.top) * 120 / r.height]; };
function mixPick(x, y) { const at = (X, Y) => [...mixer.g.getImageData(clamp(X | 0, 0, 267), clamp(Y | 0, 0, 119), 1, 1).data], c = at(x, y); if (c[3] < 40) return; if (mixMode === 'multi') { const L = Array.from({ length: 24 }, (_, i) => { const q = at(x, y - 13 + i * 26 / 23); return q[3] < 40 ? null : q; }); mixLoad = L.map((q, i) => { if (!q) for (let k = 1; k < 24 && !q; k++) q = L[i - k] || L[i + k]; return (q || c).slice(0, 3); }); } else mixLoad = null; setColor(rgb2hex(c.slice(0, 3)), 1); const b = $('#mload'); if (b) b.style.background = loadCss(); }
const loadCss = () => mixLoad ? `linear-gradient(${mixLoad.map(c => rgb2hex(c.map(Math.round))).join()})` : ui.opt.bmCol;
mixer.addEventListener('pointerdown', e => { e.preventDefault(); mixer.setPointerCapture(e.pointerId); const q = mixAt(e); if (mixMode === 'pick' || mixMode === 'multi') { mixE = 'p'; return mixPick(...q); } const k = mixMode === 'misch', m = k ? { ...MED.wash, br: .2, dep: .22, pick: .3 } : { ...MED.oil, grain: 0, jit: .1, imp: .15, load: .05, pick: .12 }; mixE = new MPaint(mixer, { m, pool: 'mix', echt: ui.opt.pmEcht, seed: Date.now() & 0xffff }); mixE.start(k ? 11 : 9, hex2rgb(ui.opt.bmCol)); mixE.point(...q); });
mixer.addEventListener('pointermove', e => { if (!mixE) return; const q = mixAt(e); if (mixE === 'p') return mixPick(...q); mixE.point(...q); mixE.flush(); });
for (const t of ['pointerup', 'pointercancel']) mixer.addEventListener(t, () => { const p = mixE === 'p'; if (mixE && !p) mixE.end(); mixE = null; if (p) refresh(); });

/* ---------- Palette „Malen“ ---------- */
const medPrev = new Map(), papPrev = new Map();
function medPic(id) { if (medPrev.has(id)) return medPrev.get(id); const c = cvs(116, 34, true), sm = MED[id].smear; c.g.fillStyle = '#fff'; c.g.fillRect(0, 0, 116, 34); if (sm) { c.g.fillStyle = '#c8452f'; c.g.fillRect(8, 0, 34, 34); c.g.fillStyle = '#2f6fb3'; c.g.fillRect(42, 0, 34, 34); } if (MED[id].k === 'part') { ptPic(id, c); const u = c.toDataURL(); medPrev.set(id, u); return u; } if (id === 'wet') { wetPic(c); const u = c.toDataURL(); medPrev.set(id, u); return u; } const m = { ...MED[id], pick: sm ? MED[id].pick : 0 }, E = new MPaint(c, { m, pool: 'vor', grain: grainFor(1, 'rau', 60, false), seed: 4 }), r = id === 'pencil' ? 1.8 : id === 'air' ? 13 : id === 'impr' ? 14 : id === 'sponge' ? 13 : 9; E.start(r, dark2(id), (m.op ?? 100) / 100); for (let i = 0; i <= 24; i++) E.point(12 + i * 3.8, 17 + Math.sin(i / 24 * 6.28) * 6, lerp(.6, 1, Math.sin(i / 24 * Math.PI))); E.end(); const u = c.toDataURL(); medPrev.set(id, u); return u; }
const dark2 = id => ({ char: [40, 36, 34], pencil: [60, 60, 64], ink: [24, 24, 30], water: [45, 110, 180], marker: [240, 150, 40], air: [120, 70, 170], chalk: [200, 80, 60], past: [70, 140, 80], impr: [220, 150, 50] })[id] || [200, 70, 45];
function papPic(id) { if (papPrev.has(id)) return papPrev.get(id); const c = cvs(56, 34, true), t = paperTile(id), I = c.g.createImageData(56, 34); for (let y = 0; y < 34; y++) for (let x = 0; x < 56; x++) { const g = (X, Y) => t[Y * PSZ + X], v = 214 + (g(x + 1, y) - g(x, y) + g(x, y + 1) - g(x, y)) * 110 + (g(x, y) - .5) * 46, i = (y * 56 + x) * 4; I.data[i] = v + 4; I.data[i + 1] = v; I.data[i + 2] = v - 8; I.data[i + 3] = 255; } c.g.putImageData(I, 0, 0); const u = c.toDataURL(); papPrev.set(id, u); return u; }
const mRng = (l, k, v, a, b, s = 1) => `<label class="f r"><span>${l}</span><input type="range" id="mr_${k}" data-m="${k}" min="${a}" max="${b}" step="${s}" value="${v}"><output>${nf(v)}</output></label>`;
function medPanel() {
  const id = medOf(ui.tool), o = ui.opt, m = id && medSet(id), it = imgOf(); let h = fpPanel() + `<div class="bt">${btn('Foto klonen …', 'mcmd:clone', 'Leinwand über das ausgewählte Foto legen und mit dessen Farben malen')}${btn('Automatisch malen …', 'mcmd:auto', 'Das ausgewählte Foto als Gemälde malen lassen')}</div>`;
  h += Object.values(MFLY).map(f => `<h3>${f.n}</h3><div class="brs m3">${f.L.map(t => { const q = medOf(t); return `<div><button data-a="med:${q}" class="${q === id ? 'on' : ''}" title="${esc(MED[q].tip)}"><img src="${medPic(q)}" alt=""><span>${MED[q].n}</span></button></div>`; }).join('')}</div>`).join('');
  if (id) h += `<h3>${m.n}: Einstellungen</h3>` + mRng('Deckkraft %', 'op', m.op ?? 100, 1, 100) + Object.entries(MREG).filter(([k]) => k in MED[id] && !(MED[id].smear && (k === 'load' || k === 'imp' || k === 'jit')) && !(MED[id].k === 'lay' && (k === 'br' || k === 'imp')) && !(id === 'impr' && ['br', 'pick', 'load'].includes(k))).map(([k, n]) => mRng(n, k, mUp(k, m[k]), 0, 100)).join('') + `<div class="bt">${btn('Zurücksetzen', 'medreset', 'Einstellungen dieses Malmittels zurücksetzen')}</div>`;
  h += `<h3>Farbmischer</h3><label class="ck" title="Blau und Gelb ergeben Grün"><input type="checkbox" data-m="pmEcht" id="mr_pmEcht"${o.pmEcht ? ' checked' : ''}><span>Farben mischen wie echte Farbe</span></label><div id="mixbox"></div><div class="bt mixb">${[['mal', 'Malen'], ['misch', 'Mischen'], ['pick', 'Aufnehmen'], ['multi', 'Mehrere Farben']].map(([k, n]) => `<button data-a="mixm:${k}" class="${mixMode === k ? 'on' : ''}">${n}</button>`).join('')}${btn('Leeren', 'mixclr')}</div><p class="note"><i id="mload" style="background:${loadCss()}"></i>${mixLoad ? 'Der Pinsel trägt mehrere Farben.' : 'So malt der Pinsel.'}</p>`;
  h += `<h3>Papier</h3><div class="pap">${Object.entries(PAPIERE).map(([k, n]) => `<button data-a="pap:${k}" class="${o.pmPap === k ? 'on' : ''}" title="${n}" aria-label="${n}"><img src="${papPic(k)}" alt=""></button>`).join('')}</div><p class="note">${PAPIERE[o.pmPap]}</p>` + mRng('Größe %', 'pmPapS', o.pmPapS, 25, 400, 5) + `<label class="ck"><input type="checkbox" data-m="pmPapI" id="mr_pmPapI"${o.pmPapI ? ' checked' : ''}><span>Höhen und Tiefen vertauschen</span></label><div class="bt">${btn('Auf das Bild legen …', 'mcmd:tex', 'Die Papierstruktur mit Licht und Schatten in das ausgewählte Bild rechnen')}</div>`;
  h += `<h3>Klonen und Spiegeln</h3><label class="ck"><input type="checkbox" data-m="pmCl" id="mr_pmCl"${o.pmCl ? ' checked' : ''}><span>Farben vom Foto nehmen</span></label><label class="ck"><input type="checkbox" data-m="pmTr" id="mr_pmTr"${o.pmTr ? ' checked' : ''}><span>Foto als Pauspapier zeigen</span></label>` + (it?.cl && o.pmTr ? mRng('Pauspapier %', 'pmTrO', o.pmTrO, 5, 95) : '') + `<label class="f"><span>Spiegeln</span><select data-m="pmMir" id="mr_pmMir">${Object.entries(MIRR).map(([k, n]) => `<option value="${k}"${k === o.pmMir ? ' selected' : ''}>${n}</option>`).join('')}</select></label>`; return h;
}
const mountMixer = () => { const b = $('#mixbox'); if (b) b.append(mixer); };
const MACT = { med: k => { if (MED[k]) setTool('m_' + k); return 1; }, medreset: () => { const id = medOf(ui.tool); if (id) { delete ui.opt.pm[id]; ui.opt.bmS = MED[id].s; } return 1; }, pap: k => { if (PAPIERE[k]) ui.opt.pmPap = k; return 1; }, mixm: k => { mixMode = k; return 1; }, mixclr: () => { mixClear(); mixLoad = null; return 1; }, mcmd: k => { MCMD[k]?.().catch(fail); return 1; } };
function medInput(e, done) {
  const n = e.target, k = n.dataset?.m; if (!k) return; e.stopPropagation(); const v = n.type === 'checkbox' ? n.checked : n.type === 'range' ? +n.value : n.value; if (n.type === 'range') n.nextElementSibling.value = nf(v); if (k in ui.opt) ui.opt[k] = v; else { const id = medOf(ui.tool); if (id) (ui.opt.pm[id] ||= {})[k] = k === 'op' ? v : mDn(k, v); } if (done) { if (k === 'pmCl' && !v) cloneMem = null; refresh(); } else redraw();
}
$('#dock').addEventListener('input', e => medInput(e, false), true); $('#dock').addEventListener('change', e => medInput(e, true), true);
