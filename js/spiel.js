'use strict';
/* Skripte und Spiele: aus der Zeichnung wird eine einzige HTML5-Seite, in der ein JavaScript die Figuren steuert.
   doc.spiel.s = { t: Skript, r: 1 oder 2 Schärfe der Bilder, id: Kennung für den Spielstand, snd: [{ a Eintrag in assets, n Name }] eigene Töne, v: Verhalten zum Anklicken, siehe js/verhalten.js }. Jede Seite der Zeichnung ist eine Szene
   Drei Teile, jeder für sich:
     skGast   läuft im Worker: Befehle, Figuren, Bewegungen, Berührungen. Nur hier läuft das fremde Skript
     skSeite  läuft in der Seite des Spiels: zeichnet auf ein Canvas, reicht Tasten, Maus und Finger weiter
     skBau    läuft in YugoArt: Bilder aus js/bilderbogen.js holen und alles in eine Datei schreiben
   Das Skript erreicht weder die Seite noch das Netz (Worker und CSP). Hängt es, wird der Worker beendet */
const skCheck = s => ({ t: typeof s?.t === 'string' ? s.t.slice(0, 300000) : '', r: s?.r === 1 ? 1 : 2, id: typeof s?.id === 'string' && /^[a-z0-9]{4,40}$/i.test(s.id) ? s.id : Math.random().toString(36).slice(2, 10) + Date.now().toString(36), v: skVerCheck(s?.v), snd: (Array.isArray(s?.snd) ? s.snd : []).filter(x => typeof x?.a === 'string' && typeof x.n === 'string').slice(0, 60).map(x => { const q = x.q && tzQ(x.q); return { a: x.a, n: x.n.slice(0, 80), ...(q ? { q } : {}) }; }) });

/* ---------- Im Worker ---------- */
function skGast(skript, satz) {
  const S = self, send = S.postMessage.bind(S), listen = S.addEventListener.bind(S), STEP = 1 / 60;
  for (const k of ['fetch', 'XMLHttpRequest', 'WebSocket', 'WebSocketStream', 'EventSource', 'WebTransport', 'importScripts', 'indexedDB', 'caches', 'BroadcastChannel', 'Worker', 'postMessage', 'close']) try { Object.defineProperty(S, k, { value: undefined, configurable: true, writable: true }); } catch (e) { }
  let D = null, L = [], hit = new Set(), clock = 0, dead = false, nlog = 0, tasks = [], used = new Map(), over = null; /* q ist die Szene, zu der etwas gehört. 0 gilt im ganzen Spiel */ let H = [], sceneF = [], SZ = null, sz = 0, nr = 0, top = true, went = false, next = null, nton = 0; const down = new Set();
  const str = v => { if (typeof v === 'string') return v; if (v instanceof Fig) return v.name; if (v instanceof Error) return String(v); try { const j = JSON.stringify(v); return j === undefined ? String(v) : j; } catch (e) { return String(v); } };
  const log = (...a) => { if (nlog++ < 60) send({ t: 'log', s: a.map(str).join(' ').slice(0, 2000) }); };
  const fail = e => { if (dead) return; dead = true; send({ t: 'fehler', s: String(e && e.message || e).slice(0, 600), stack: String(e && e.stack || '').slice(0, 4000), art: e && e.art || null }); };
  const err = (...art) => Object.assign(new Error(art.join(' ')), { art });
  const call = (f, ...a) => { if (dead) return; try { const r = f(...a); if (r && typeof r.then === 'function') r.then(null, fail); } catch (e) { fail(e); } };
  const fn = f => { if (typeof f !== 'function') throw err('funktion'); return f; }, num = (v, d = 0) => typeof v === 'number' && isFinite(v) ? v : d;
  const norm = s => String(s).toLowerCase().trim();
  /* Tasten: deutsche, englische und HTML5-Namen */
  const KEYS = {}; for (const [k, ...n] of [['rechts', 'right', 'arrowright'], ['links', 'left', 'arrowleft'], ['hoch', 'oben', 'up', 'arrowup'], ['runter', 'unten', 'down', 'arrowdown'], ['leer', 'leertaste', 'space', ' ', 'spacebar'], ['enter', 'eingabe', 'return'], ['escape', 'esc'], ['umschalt', 'shift'], ['strg', 'ctrl', 'control'], ['alt'], ['tab', 'tabulator'], ['rück', 'zurück', 'backspace'], ['entf', 'delete']]) for (const q of [k, ...n]) KEYS[q] = k;
  const key = n => { const s = String(n).toLowerCase(), k = KEYS[s] || KEYS[s.trim()] || ([...s].length === 1 ? s : ''); if (!k) throw err('taste', String(n)); if (!used.has(k) || used.get(k) && top) { used.set(k, top ? 0 : nr); tell(); } return k; }, tell = () => send({ t: 'tasten', l: knoepfe ? [...used.keys()] : [], alle: [...used.keys()] }); let knoepfe = true, handy = false, mass = 1;

  let spaet = null;
  class Base {
    constructor(name, x, y) { this.name = name; this.x = x; this.y = y; this.rotation = 0; this.scale = 1; this.flipped = false; this.alpha = 1; this.visible = true; this.parallax = 1; hide(this, { _dead: false, _click: [], _each: [], _jump: null, _go: null, _vor: null }); }
    get airborne() { return !!this._jump; }
    get outside() { const b = this._aabb(), [w, h] = this._feld(); return !b || b[2] < 0 || b[3] < 0 || b[0] > w || b[1] > h; }
    get onScreen() { if (this._dead || !this.visible) return false; const b = this._aabb(this._sm()); return !!b && b[2] > 0 && b[3] > 0 && b[0] < K.w && b[1] < K.h; }
    /* parallax: 1 geht mit der Kamera wie alles andere, 0 bleibt fest auf dem Bildschirm, dazwischen wirkt es weiter weg */
    get fixed() { return this.parallax === 0; } set fixed(v) { this.parallax = v ? 0 : 1; }
    _feld() { return this.parallax === 0 ? [K.w, K.h] : [SZ.W, SZ.H]; }
    _sm() { const v = sicht(num(this.parallax, 1)), m = this._mat(); return [m[0] * v[0], m[1] * v[0], m[2] * v[0], m[3] * v[0], m[4] * v[0] + v[1], m[5] * v[0] + v[2]]; }
    /* Mitte des Bildes. x und y sind der Bezugspunkt, meist unten in der Mitte */
    _mitte() { const b = this._box(), m = this._mat(); if (!b) return [this.x, this.y]; const x = b[0] + b[2] / 2, y = b[1] + b[3] / 2; return [m[0] * x + m[2] * y + m[4], m[1] * x + m[3] * y + m[5]]; }
    get centerX() { return this._mitte()[0]; } set centerX(v) { this.x += num(v, this._mitte()[0]) - this._mitte()[0]; } get centerY() { return this._mitte()[1]; } set centerY(v) { this.y += num(v, this._mitte()[1]) - this._mitte()[1]; }
    /* Welche Kästchen dieser Größe die Zeichnung füllt, von ihrer linken oberen Ecke aus gezählt */
    cells(size) { const a = this._aabb(), t = this._test(), k = Math.max(2, num(size, 32)), r = []; if (!a) return r; const n = Math.min(200, Math.max(1, Math.round((a[2] - a[0]) / k))), m = Math.min(200, Math.max(1, Math.round((a[3] - a[1]) / k))), w = (a[2] - a[0]) / n, h = (a[3] - a[1]) / m; for (let z = 0; z < m; z++) for (let s = 0; s < n; s++) if (t(a[0] + (s + .5) * w, a[1] + (z + .5) * h)) r.push(ort2(s, z)); return r; }
    get width() { const b = this._box(); return b ? b[2] * Math.abs(this.scale) : 0; }
    get height() { const b = this._box(); return b ? b[3] * Math.abs(this.scale) : 0; }
    _mat() { const r = num(this.rotation) * Math.PI / 180, s = num(this.scale, 1), c = Math.cos(r), n = Math.sin(r), f = this.flipped ? -s : s; return [c * f, n * f, -n * s, c * s, num(this.x), num(this.y)]; }
    _aabb(m = this._mat()) { const b = this._box(); if (!b) return null; let x0 = 1 / 0, y0 = 1 / 0, x1 = -1 / 0, y1 = -1 / 0; for (const [x, y] of [[b[0], b[1]], [b[0] + b[2], b[1]], [b[0], b[1] + b[3]], [b[0] + b[2], b[1] + b[3]]]) { const X = m[0] * x + m[2] * y + m[4], Y = m[1] * x + m[3] * y + m[5]; x0 = Math.min(x0, X); x1 = Math.max(x1, X); y0 = Math.min(y0, Y); y1 = Math.max(y1, Y); } return [x0, y0, x1, y1]; }
    _test(m = this._mat()) { const d = m[0] * m[3] - m[1] * m[2]; if (Math.abs(d) < 1e-9) return () => false; return (x, y) => { const X = x - m[4], Y = y - m[5]; return this._in((m[3] * X - m[2] * Y) / d, (m[0] * Y - m[1] * X) / d); }; }
    contains(x, y) { return !this._dead && !!this._box() && this._test()(x, y); }
    /* Berührung nach dem gezeichneten Umriss, nicht nach dem Rechteck darum */
    touches(o) {
      if (typeof o === 'string') return sprites(o).some(q => q !== this && this.touches(q)); if (Array.isArray(o)) return o.some(q => this.touches(q)); if (o === pointer) return this.visible && !this._dead && !!this._box() && this._test(this._sm())(maus.x, maus.y); if (o && !(o instanceof Base) && typeof o.x === 'number') return this.contains(o.x, o.y); if (!(o instanceof Base)) throw err('beruehrt'); if (o === this || this._dead || o._dead || !this.visible || !o.visible) return false;
      const S1 = this.parallax !== o.parallax, ma = S1 ? this._sm() : this._mat(), mb = S1 ? o._sm() : o._mat(), a = this._aabb(ma), b = o._aabb(mb); if (!a || !b) return false; const x0 = Math.max(a[0], b[0]), y0 = Math.max(a[1], b[1]), x1 = Math.min(a[2], b[2]), y1 = Math.min(a[3], b[3]), w = x1 - x0, h = y1 - y0; if (!(w > 0 && h > 0)) return false;
      const nx = Math.min(80, Math.ceil(w / 2)), ny = Math.min(80, Math.ceil(h / 2)), f = this._test(ma), g = o._test(mb); for (let j = 0; j < ny; j++) for (let i = 0; i < nx; i++) { const x = x0 + (i + .5) / nx * w, y = y0 + (j + .5) / ny * h; if (f(x, y) && g(x, y)) return true; } return false;
    }
    /* Dieselbe Prüfung an einer anderen Stelle, ohne die Figur zu bewegen */
    _hit(w, x, y) { const X = this.x, Y = this.y; this.x = x; this.y = y; try { return this.touches(w); } finally { this.x = X; this.y = Y; } }
    /* Bereich, in dem sich die beiden Umrisse wirklich überdecken */
    _reg(w) { const a = this._aabb(), b = w._aabb(), x0 = Math.max(a[0], b[0]), y0 = Math.max(a[1], b[1]), W = Math.min(a[2], b[2]) - x0, H = Math.min(a[3], b[3]) - y0, nx = Math.max(1, Math.min(80, Math.ceil(W / 2))), ny = Math.max(1, Math.min(80, Math.ceil(H / 2))), f = this._test(), g = w._test(); let i0 = nx, i1 = -1, j0 = ny, j1 = -1; for (let j = 0; j < ny; j++) for (let i = 0; i < nx; i++) { const x = x0 + (i + .5) / nx * W, y = y0 + (j + .5) / ny * H; if (f(x, y) && g(x, y)) { i0 = Math.min(i0, i); i1 = Math.max(i1, i); j0 = Math.min(j0, j); j1 = Math.max(j1, j); } } return [(i1 - i0 + 1) / nx * W, (j1 - j0 + 1) / ny * H]; }
    /* Oberkante der anderen Figur unter den Füßen, oder null */
    _ober(w) { const b = w._aabb(), g = w._test(), r = this.width * .12; if (!b) return null; let o = null; for (const d of [-1, -.5, 0, .5, 1]) { const x = this.x + d * r; if (x <= b[0] || x >= b[2]) continue; const n = 60, H = b[3] - b[1]; for (let i = 0; i < n; i++) { const y = b[1] + (i + .01) / n * H; if (g(x, y)) { if (o === null || y < o) o = y; break; } } } return o; }
    /* Nicht durch andere hindurch. War die Figur vorher frei, zählt, welche Richtung allein schon anstößt. Steckt sie schon drin, darf sie weg, aber nicht weiter hinein. Im Sprung landet sie mit den Füßen darauf und fällt herunter, wenn sie darüber hinausläuft */
    blockedBy(o) {
      /* Am Ende des Bildes noch einmal, denn andere Teile des Skripts können die Figur danach noch bewegt haben */
      if (spaet) spaet.push([this, o]); if (!this._wand) hide(this, { _wand: new WeakMap(), _auf: null, _grund: 0, _fall: [.7, 120] }); const L1 = typeof o === 'string' ? sprites(o) : Array.isArray(o) ? o : [o], M = this._wand;
      for (const w of L1) {
        if (w === this || !(w instanceof Base) || w._dead || !w.visible || !this._box() || !w._box()) continue; let e = M.get(w); if (!e) M.set(w, e = { x: this.x, y: this.y, a: '' }); const j = this._jump;
        if (j && this.y > e.y) { const t = this._ober(w); if (t !== null && e.y <= t + 1 && this.y >= t) { if (!this._auf) this._grund = this.y + j.u; this._auf = w; this._fall = [j.T, j.h]; this._jump = null; this.y = t; } }
        if (!this.touches(w)) e.a = ''; else if (w !== this._auf || this._jump) {
          const a = this._aabb(), b = w._aabb(), X = this.x, Y = this.y, dx = X - e.x, dy = Y - e.y; let sx, sy;
          if (!this._hit(w, e.x, e.y)) { sx = this._hit(w, X, e.y); sy = this._hit(w, e.x, Y); if (!sx && !sy) sx = true; if (sy && this._jump) { sy = false; sx = true; } e.a = sx ? 'x' : 'y'; } else if (e.a) { sx = e.a === 'x'; sy = !sx; } else { sy = X > b[0] && X < b[2] || Math.min(Math.abs(Y - b[1]), Math.abs(b[3] - a[1])) <= Math.max(8, (a[3] - a[1]) * .06); if (!sy && dy) { const r = this._reg(w); sy = r[0] >= r[1]; } sx = !sy; }
          if (sx && dx * ((b[0] + b[2]) / 2 - (a[0] + a[2]) / 2) > 0) this.x = e.x;
          if (sy && !this._jump && dy * ((b[1] + b[3]) / 2 - (a[1] + a[3]) / 2) > 0) this.y = e.y;
        }
        e.x = this.x; e.y = this.y;
      }
      const w = this._auf; if (w && !this._jump && (w._dead || L1.includes(w))) { const h = this._grund - this.y; if (h < 1) this._auf = null; else if (!L1.some(q => { const t = q === this || q._dead || !q.visible ? null : this._ober(q); return t !== null && Math.abs(t - this.y) < 4; })) { const [T, H] = this._fall, D1 = Math.max(.1, T * Math.sqrt(h / Math.max(1, H))); this._jump = { t: D1 / 2, T: D1, h, u: h }; } } return this;
    }
    distance(o) { return Math.hypot(num(o.x) - this.x, num(o.y) - this.y); }
    jump(h = 120, sec = .7) { if (this._jump) return false; this._jump = { t: 0, T: Math.max(.05, num(sec, .7)), h: num(h, 120), u: 0 }; return true; }
    moveTo(x, y, sec = 1) { if (this._go) this._go.ok(); return new Promise(ok => { this._go = { a: this.x, b: this.y, x: num(x, this.x), y: num(y, this.y), t: 0, T: Math.max(.001, num(sec, 1)), ok }; }); }
    keepOnStage() { const b = this._aabb(), [w, h] = this._feld(); if (!b) return this; if (b[2] - b[0] <= w) { if (b[0] < 0) this.x -= b[0]; else if (b[2] > w) this.x -= b[2] - w; } /* Im Sprung bleibt die Höhe, sonst landet die Figur zu tief */ if (!this._jump && b[3] - b[1] <= h) { if (b[1] < 0) this.y -= b[1]; else if (b[3] > h) this.y -= b[3] - h; } return this; }
    /* Drehen um die Mitte des Bildes, nicht um die Füße */
    turn(d = 0) { const b = this._box(), at = () => { const m = this._mat(), x = b[0] + b[2] / 2, y = b[1] + b[3] / 2; return [m[0] * x + m[2] * y + m[4], m[1] * x + m[3] * y + m[5]]; }; if (!b) { this.rotation += num(d); return this; } const p = at(); this.rotation = (num(this.rotation) + num(d)) % 360; const q = at(); this.x += p[0] - q[0]; this.y += p[1] - q[1]; return this; }
    toFront() { const i = L.indexOf(this); if (i >= 0) { L.splice(i, 1); L.push(this); } return this; }
    toBack() { const i = L.indexOf(this); if (i >= 0) { L.splice(i, 1); L.unshift(this); } return this; }
    remove() { this._dead = true; const i = L.indexOf(this); if (i >= 0) L.splice(i, 1); }
    onClick(f) { this._click.push(fn(f)); return this; }
    onFrame(f) { this._each.push(fn(f)); return this; }
    copy() { const c = this._new(); for (const k of Object.keys(this)) if (k[0] !== '_') c[k] = this[k]; const i = L.indexOf(this); L.splice(i < 0 ? L.length : i + 1, 0, c); return c; }
    _step() {
      const j = this._jump; if (j) { j.t += STEP; const u = Math.min(1, j.t / j.T), h = u >= 1 ? 0 : 4 * j.h * u * (1 - u); this.y -= h - j.u; j.u = h; if (u >= 1) { this.y = Math.round(this.y * 1e6) / 1e6; this._jump = null; } }
      const g = this._go; if (g) { g.t += STEP; const u = Math.min(1, g.t / g.T); this.x = g.a + (g.x - g.a) * u; this.y = g.b + (g.y - g.b) * u; if (u >= 1) { this._go = null; g.ok(); } } for (const f of [...this._each]) if (!this._dead) call(f, this);
    }
  }
  /* Ein Feld im Raster. Beide Sprachen stehen nebeneinander */
  const ort2 = (s, z, v) => ({ col: s, row: z, spalte: s, reihe: z, ...(v === undefined ? {} : { value: v, wert: v }) });
  /* Spielfeld aus Kästchen oder Waben. Gezählt wird ab 0. size ist die Breite eines Feldes, x und y die linke obere Ecke */
  class Grid {
    constructor(cols, rows, size, o) { o ||= {}; this.cols = Math.max(1, Math.min(500, Math.round(num(cols, 10)))); this.rows = Math.max(1, Math.min(500, Math.round(num(rows, 10)))); this.size = Math.max(1, num(size, 32)); this.x = num(o.x); this.y = num(o.y); this.hex = !!(o.hex ?? o.waben); hide(this, { _v: new Map() }); }
    get _h() { return this.hex ? this.size * Math.sqrt(3) / 2 : this.size; }
    inside(s, z) { return Number.isInteger(s) && Number.isInteger(z) && s >= 0 && z >= 0 && z < this.rows && s < this.cols - (this.hex && z % 2 ? 1 : 0); }
    place(s, z) { return { x: this.x + (s + (this.hex && Math.abs(z % 2) === 1 ? 1 : .5)) * this.size, y: this.y + z * this._h + this.size / 2 }; }
    cell(x, y) { if (x instanceof Base) [x, y] = x._mitte(); else if (x && typeof x === 'object') { y = x.y; x = x.x; } if (!this.hex) return ort2(Math.floor((x - this.x) / this.size), Math.floor((y - this.y) / this.size)); const z0 = Math.round((y - this.y - this.size / 2) / this._h); let b = null, e = 1 / 0; for (let z = z0 - 1; z <= z0 + 1; z++) { const s = Math.round((x - this.x) / this.size - (Math.abs(z % 2) === 1 ? 1 : .5)), q = this.place(s, z), d = (q.x - x) ** 2 + (q.y - y) ** 2; if (d < e) { e = d; b = ort2(s, z); } } return b; }
    get(s, z) { return this.inside(s, z) ? this._v.get(z * 1000 + s) : undefined; }
    set(s, z, v) { if (this.inside(s, z)) { if (v === undefined || v === null) this._v.delete(z * 1000 + s); else this._v.set(z * 1000 + s, v); } return this; }
    clear() { this._v.clear(); return this; }
    all() { const r = []; for (let z = 0; z < this.rows; z++) for (let s = 0; s < this.cols; s++) if (this.inside(s, z)) r.push(ort2(s, z, this.get(s, z))); return r; }
    /* Figur mit ihrer Mitte auf ein Feld stellen */
    put(f, s, z) { if (!(f instanceof Base)) throw err('beruehrt'); const q = this.place(s, z); f.centerX = q.x; f.centerY = q.y; return f; }
    /* Felder merken, deren Mitte von einer Figur der Zeichnung bedeckt ist. So wird aus gezeichneten Mauern ein Spielfeld */
    cover(w, v = true) { const L1 = typeof w === 'string' ? sprites(w) : Array.isArray(w) ? w : [w]; for (const f of L1) { if (!(f instanceof Base)) throw err('beruehrt'); if (f._dead || !f._box()) continue; const t = f._test(); for (const q of this.all()) { const p = this.place(q.col, q.row); if (t(p.x, p.y)) this.set(q.col, q.row, v); } } return this; }
    neighbors(s, z) { const u = z % 2 ? 0 : -1; return (this.hex ? [[1, 0], [u + 1, 1], [u, 1], [-1, 0], [u, -1], [u + 1, -1]] : [[1, 0], [0, 1], [-1, 0], [0, -1]]).map(([a, b]) => [s + a, z + b]).filter(q => this.inside(...q)).map(q => ort2(...q, this.get(...q))); }
    /* Zusammenhängende Felder. Ohne Regel zählen Felder mit demselben Wert */
    group(s, z, f) { if (!this.inside(s, z)) return []; const v0 = this.get(s, z), ok = f ? fn(f) : v => v === v0, r = [ort2(s, z, v0)], da = new Set([z * 1000 + s]); for (let i = 0; i < r.length; i++) for (const q of this.neighbors(r[i].col, r[i].row)) { const k = q.row * 1000 + q.col; if (!da.has(k) && ok(q.value, q.col, q.row)) { da.add(k); r.push(q); } } return r; }
    /* Kürzester Weg als Liste der Felder nach dem Start. Leer, wenn es keinen gibt. Ohne Regel sind Felder ohne Wert frei */
    path(a, b, f) { const k = q => q.row * 1000 + q.col, norm1 = q => q instanceof Base ? this.cell(q) : ort2(q.col ?? q.spalte, q.row ?? q.reihe), A = norm1(a), B = norm1(b), ok = f ? fn(f) : v => v === undefined || v === false, vor = new Map([[k(A), null]]), W = [A]; if (!this.inside(A.col, A.row) || !this.inside(B.col, B.row)) return []; for (let i = 0; i < W.length; i++) { if (k(W[i]) === k(B)) { const r = []; for (let q = W[i]; vor.get(k(q)); q = vor.get(k(q))) r.unshift(q); return r; } for (const q of this.neighbors(W[i].col, W[i].row)) if (!vor.has(k(q)) && ok(q.value, q.col, q.row)) { vor.set(k(q), W[i]); W.push(q); } } return []; }
  }
  const hide = (o, P) => { for (const k in P) Object.defineProperty(o, k, { value: P[k], writable: true, enumerable: false, configurable: true }); };
  class Fig extends Base {
    constructor(d) { super(d.n[0], d.x, d.y); hide(this, { _d: d, _c: d.c[0], _t: 0, _run: true, _end: false, _sp: 1, _loop: d.c[0].l, _p: null, _ok: null }); }
    get clip() { return this._c.n[0]; } get clips() { return this._d.c.map(c => c.n[0]).filter(Boolean); }
    get frame() { const n = this._c.f.length, i = Math.floor(this._t * D.fps + 1e-6); return (this._loop ? i % n : Math.min(i, n - 1)) + 1; } set frame(v) { const n = this._c.f.length; this._t = Math.max(0, Math.min(n - 1, Math.round(num(v, 1)) - 1)) / D.fps; }
    get frames() { return this._c.f.length; } get playing() { return this._run && !this._end; }
    get speed() { return this._sp; } set speed(v) { this._sp = Math.max(0, num(v, 1)); }
    play(name, o) {
      if (name === undefined) { this._run = true; if (this._end) { this._end = false; this._t = 0; } return this._p || Promise.resolve(); } const k = norm(name), c = this._d.c.find(c => c.n.some(q => q && norm(q) === k)); if (!c) { /* Gleich benannte Figuren teilen sich ein Verhalten. Kann es nur eine davon, bleiben die anderen, wie sie sind */ if (D.sz.some(z => z.figs.some(g => g.b === this._d.b && g !== this._d && g.c.some(c => c.n.some(q => q && norm(q) === k))))) return Promise.resolve(); throw err('bewegung', String(name), this.name, this.clips.join(', ')); }
      if (o && o.speed !== undefined) this.speed = o.speed; if (o && o.tempo !== undefined) this.speed = o.tempo; const lp = o && (o.loop ?? o.schleife); if (c === this._c && this._run && !this._end && this._p) return this._p; if (this._ok) this._ok(); this._c = c; this._loop = lp ?? c.l; this._t = 0; this._run = true; this._end = false; return this._p = new Promise(ok => { this._ok = ok; });
    }
    stop() { this._run = false; return this; }
    _fr() { return D.fr[this._c.f[this.frame - 1]] || null; } _box() { const f = this._fr(); return f && f.b; }
    _in(x, y) { const f = this._fr(), b = f && f.b; if (!b) return false; const u = (x - b[0]) / b[2], v = (y - b[1]) / b[3]; if (u < 0 || v < 0 || u >= 1 || v >= 1) return false; const m = f.m; return !m || !!m[2][Math.floor(v * m[1]) * m[0] + Math.floor(u * m[0])]; }
    _new() { const c = neu(this._d); c._c = this._c; c._t = this._t; c._run = this._run; c._sp = this._sp; c._loop = this._loop; c._end = this._end; return c; }
    _step() { if (this._run && !this._end) { this._t += STEP * this._sp; const T = this._c.f.length / D.fps; if (this._t >= T - 1e-6) { if (this._loop) this._t %= T; else this._end = true; const f = this._ok; if (f && !this._loop) { this._ok = null; f(); } } } super._step(); }
    _draw() { const i = this._c.f[this.frame - 1]; if (i < 0) return null; const m = this._sm(), b = this._aabb(m); return !b || b[2] < 0 || b[3] < 0 || b[0] > K.w || b[1] > K.h ? null : [i, ...m, num(this.alpha, 1)]; }
  }
  /* Textfeld der Zeichnung. Unverändert erscheint sein Bild. Hat das Skript etwas geändert, wird es aus den Buchstabenformen neu gesetzt */
  class Feld extends Fig {
    constructor(d) { super(d); const t = D.txt[d.t]; hide(this, { _t0: t, _s: t.s, _z: t.z, _f: '', _q: null }); }
    get content() { return this._s; } set content(v) { v = v === null || v === undefined ? '' : (typeof v === 'object' ? str(v) : String(v)).slice(0, 5000); if (v === this._s) return; this._s = v; this._q = null; }
    get size() { return this._z; } set size(v) { this._z = Math.max(.1, Math.min(5000, num(v, this._z))); this._q = null; }
    get color() { return this._f || this._t0.c; } set color(v) { this._f = String(v ?? ''); }
    get _neu() { const t = this._t0; return t.f >= 0 && (this._s !== t.s || this._z !== t.z || !!this._f); }
    _satz() { const t = this._t0; return this._q ||= satz(D.font[t.f], t, this._s, t.g * this._z / t.z); }
    _box() { if (!this._neu) return super._box(); const b = this._satz().b, m = this._t0.m; if (!b) return null; const X = [], Y = []; for (const x of [b[0], b[0] + b[2]]) for (const y of [b[1], b[1] + b[3]]) { X.push(m[0] * x + m[2] * y + m[4]); Y.push(m[1] * x + m[3] * y + m[5]); } const x0 = Math.min(...X), y0 = Math.min(...Y); return [x0, y0, Math.max(...X) - x0, Math.max(...Y) - y0]; }
    _in(x, y) { if (!this._neu) return super._in(x, y); const b = this._box(); return !!b && x >= b[0] && y >= b[1] && x < b[0] + b[2] && y < b[1] + b[3]; }
    _new() { const c = super._new(); c._s = this._s; c._z = this._z; c._f = this._f; return c; }
    _draw() { return !this._neu ? super._draw() : !this._s ? null : ['v', ...this._sm(), num(this.alpha, 1), this._d.t, this._s, this._t0.g * this._z / this._t0.z, this._f]; }
  }
  const neu = d => d.t === undefined ? new Fig(d) : new Feld(d);
  class Text extends Base {
    constructor(s, x, y, o = {}) { super('Text', num(x), num(y)); this.content = s; this.size = num(o.size ?? o.größe ?? o.groesse, 32); this.color = String(o.color ?? o.farbe ?? '#000'); this.align = o.align ?? o.ausrichtung ?? 'left'; this.bold = !!(o.bold ?? o.fett); if (o.fixed ?? o.fest) this.fixed = true; }
    _al() { return { rechts: 'right', right: 'right', mitte: 'center', center: 'center' }[norm(this.align)] || 'left'; }
    _box() { const z = String(this.content).split('\n'), s = num(this.size, 32), w = Math.max(1, ...z.map(q => [...q].length)) * s * .56, a = this._al(); return [a === 'left' ? 0 : a === 'right' ? -w : -w / 2, 0, w, z.length * s * 1.2]; }
    _in(x, y) { const b = this._box(); return x >= b[0] && y >= b[1] && x < b[0] + b[2] && y < b[1] + b[3]; }
    _new() { return new Text(this.content, this.x, this.y); }
    _draw() { return ['t', ...this._sm(), num(this.alpha, 1), String(this.content).slice(0, 5000), num(this.size, 32), String(this.color), this._al(), !!this.bold]; }
  }
  /* Deutsche Namen neben den englischen, mit und ohne Umlaut */
  const alias = (o, T) => { for (const [en, ...de] of T) for (const n of de) Object.defineProperty(o, n, typeof Object.getOwnPropertyDescriptor(o, en)?.value === 'function' ? { value: o[en], configurable: true, writable: true } : { get() { return this[en]; }, set(v) { this[en] = v; }, configurable: true }); };
  alias(Base.prototype, [['airborne', 'inDerLuft'], ['outside', 'ausserhalb', 'außerhalb'], ['onScreen', 'zuSehen'], ['fixed', 'fest'], ['parallax', 'parallaxe'], ['centerX', 'mitteX'], ['centerY', 'mitteY'], ['cells', 'felder'], ['width', 'breite'], ['height', 'hoehe', 'höhe'], ['rotation', 'drehung'], ['scale', 'groesse', 'größe'], ['flipped', 'gespiegelt'], ['alpha', 'deckkraft'], ['visible', 'sichtbar'], ['contains', 'enthaelt', 'enthält'], ['touches', 'beruehrt', 'berührt'], ['distance', 'abstand'], ['blockedBy', 'nichtDurch'], ['jump', 'springe'], ['moveTo', 'geheZu'], ['keepOnStage', 'bleibImBild'], ['turn', 'drehe'], ['toFront', 'nachVorn'], ['toBack', 'nachHinten'], ['remove', 'loesche', 'lösche'], ['onClick', 'beiKlick'], ['onFrame', 'jedesBild'], ['copy', 'kopie']]);
  alias(Fig.prototype, [['clip', 'bewegung'], ['clips', 'bewegungen'], ['frame', 'bild'], ['frames', 'bilder'], ['playing', 'laeuft', 'läuft'], ['speed', 'tempo'], ['play', 'spiele'], ['stop', 'halt']]);
  for (const [q, L1] of [[Text.prototype, [['align', 'ausrichtung'], ['bold', 'fett']]], [Feld.prototype, []]]) alias(q, [['content', 'inhalt'], ['size', 'schriftgroesse', 'schriftgröße'], ['color', 'farbe'], ...L1]);

  alias(Grid.prototype, [['inside', 'drin'], ['place', 'ort'], ['cell', 'feld'], ['get', 'lies'], ['set', 'setze'], ['clear', 'leere'], ['all', 'alle'], ['put', 'stelle'], ['cover', 'belege'], ['neighbors', 'nachbarn'], ['group', 'gruppe'], ['path', 'weg']]); for (const [en, de] of [['cols', 'spalten'], ['rows', 'reihen'], ['size', 'kante']]) Object.defineProperty(Grid.prototype, de, { get() { return this[en]; }, configurable: true });

  /* Kamera. w und h: Größe des sichtbaren Ausschnitts, x und y seine Mitte in der Welt. Die Welt ist die Seite der Zeichnung. vor: Ausschnitt, der für alle Seiten gilt */
  const K = { w: 0, h: 0, x: 0, y: 0, z: 1, f: null, ox: 0, oy: 0, weg: .15, frei: false, go: null, zo: null, sh: null, sx: 0, sy: 0, neu: true, vor: null }, maus = { x: 0, y: 0 };
  const sicht = p => { const z = 1 + (K.z - 1) * p, cx = K.w / 2 + (K.x - K.w / 2) * p, cy = K.h / 2 + (K.y - K.h / 2) * p; return [z, K.w / 2 - cx * z + (p ? K.sx : 0), K.h / 2 - cy * z + (p ? K.sy : 0)]; };
  const rand = () => { K.z = Math.max(.05, Math.min(20, num(K.z, 1))); K.x = num(K.x, K.w / 2); K.y = num(K.y, K.h / 2); if (K.frei) return; const u = K.w / K.z / 2, v = K.h / K.z / 2; K.x = u * 2 >= SZ.W ? SZ.W / 2 : Math.max(u, Math.min(SZ.W - u, K.x)); K.y = v * 2 >= SZ.H ? SZ.H / 2 : Math.max(v, Math.min(SZ.H - v, K.y)); };
  const zeiger = () => { const v = sicht(1); pointer.x = (maus.x - v[1]) / v[0]; pointer.y = (maus.y - v[2]) / v[0]; };
  const ziel = () => { K.x = K.f.x + K.ox; K.y = K.f.y + K.oy; }, weich = u => u * u * (3 - 2 * u);
  const kamNeu = () => { for (const q of [K.go, K.zo]) if (q) q.ok(); const v = K.vor; Object.assign(K, { w: v ? v[0] : SZ.W, h: v ? v[1] : SZ.H, z: 1, f: null, ox: 0, oy: 0, frei: false, go: null, zo: null, sh: null, sx: 0, sy: 0, neu: true }); K.x = K.w / 2; K.y = K.h / 2; rand(); };
  const kamSchritt = () => {
    K.neu = false; if (K.zo) { const q = K.zo; q.t += STEP; const u = Math.min(1, q.t / q.T); K.z = q.a * (q.z / q.a) ** weich(u); if (u >= 1) { K.zo = null; q.ok(); } }
    if (K.go) { const q = K.go; q.t += STEP; const u = Math.min(1, q.t / q.T), w = weich(u); K.x = q.a + (q.x - q.a) * w; K.y = q.b + (q.y - q.b) * w; if (u >= 1) { K.go = null; q.ok(); } }
    else if (K.f) { if (K.f._dead) K.f = null; else { K.x += (K.f.x + K.ox - K.x) * K.weg; K.y += (K.f.y + K.oy - K.y) * K.weg; } }
    if (K.sh) { const q = K.sh; q.t += STEP; const v = q.s * Math.max(0, 1 - q.t / q.T); K.sx = (Math.random() * 2 - 1) * v; K.sy = (Math.random() * 2 - 1) * v; if (q.t >= q.T) { K.sh = null; K.sx = K.sy = 0; } } rand(); zeiger();
  };
  const camera = {
    get x() { return K.x; }, set x(v) { K.x = num(v, K.x); rand(); }, get y() { return K.y; }, set y(v) { K.y = num(v, K.y); rand(); }, get zoom() { return K.z; }, set zoom(v) { K.z = num(v, 1); if (K.neu && K.f) ziel(); rand(); }, get width() { return K.w; }, get height() { return K.h; }, get free() { return K.frei; }, set free(v) { K.frei = !!v; rand(); },
    view(w, h) { w = Math.max(16, Math.min(8000, num(w, SZ.W))); h = Math.max(16, Math.min(8000, num(h, SZ.H))); const still = K.neu && !K.f; K.w = w; K.h = h; if (top) K.vor = [w, h]; if (still) { K.x = w / 2; K.y = h / 2; } else if (K.neu) ziel(); rand(); return camera; },
    follow(f, o = {}) { if (typeof f === 'string') f = sprite(f); if (f && !(f instanceof Base)) throw err('folge'); if (K.go) { K.go.ok(); K.go = null; } K.f = f || null; if (!f) return camera; o ||= {}; K.ox = num(o.x); K.oy = num(o.y); K.weg = 1 - Math.max(0, Math.min(.99, num(o.smooth ?? o.weich, .85))); if (K.neu) ziel(); rand(); return camera; },
    moveTo(x, y, sec = 1) { K.f = null; if (K.go) K.go.ok(); return new Promise(ok => { K.go = { a: K.x, b: K.y, x: num(x, K.x), y: num(y, K.y), t: 0, T: Math.max(.001, num(sec, 1)), ok }; }); },
    zoomTo(z, sec = 1) { if (K.zo) K.zo.ok(); return new Promise(ok => { K.zo = { a: K.z, z: Math.max(.05, Math.min(20, num(z, 1))), t: 0, T: Math.max(.001, num(sec, 1)), ok }; }); },
    shake(s = 10, sec = .4) { K.sh = { s: Math.max(0, num(s, 10)), t: 0, T: Math.max(.02, num(sec, .4)) }; return camera; }
  };
  alias(camera, [['width', 'breite'], ['height', 'hoehe', 'höhe'], ['free', 'frei'], ['view', 'ausschnitt'], ['follow', 'folge'], ['moveTo', 'geheZu'], ['zoomTo', 'zoomAuf'], ['shake', 'wackle']]);


  const is = (f, k) => f instanceof Fig && f._d.n.some(q => norm(q) === k);
  const sprites = n => n === undefined ? L.filter(f => f instanceof Fig) : (known(n), L.filter(f => is(f, norm(n)) || f instanceof Fig && f._d.b && norm(f._d.b) === norm(n))), known = n => { const k = norm(n); if (SZ.figs.some(d => d.n.some(q => norm(q) === k))) return; const o = D.sz.find(z => z.figs.some(d => d.n.some(q => norm(q) === k))); throw o ? err('andere', String(n), o.n, SZ.n) : err('figur', String(n), SZ.figs.map(d => d.n[0]).join(', ')); };
  const first = new Map(), sprite = n => { known(n); const k = norm(n); return L.find(f => is(f, k)) || first.get(SZ.figs.find(d => d.n.some(q => norm(q) === k))); };
  const field = n => { const f = sprite(n); if (!(f instanceof Feld)) throw err('feld', String(n), SZ.figs.filter(d => d.t !== undefined).map(d => d.n[0]).join(', ')); return f; };
  const stage = { color: '#fff' }; Object.defineProperties(stage, { width: { get: () => SZ.W, enumerable: true }, height: { get: () => SZ.H, enumerable: true }, touch: { get: () => handy, enumerable: true }, buttons: { get: () => knoepfe, set: v => { if (knoepfe === !!v) return; knoepfe = !!v; tell(); }, enumerable: true }, volume: { get: () => laut, set: v => { laut = Math.max(0, Math.min(2, num(v, 1))); send({ t: 'ton', w: 'alle', v: laut }); }, enumerable: true }, muffle: { get: () => dumpfB, set: v => { dumpfB = an01(v); send({ t: 'ton', w: 'welt', f: dumpfB, h: hallB }); }, enumerable: true }, reverb: { get: () => hallB, set: v => { hallB = an01(v); send({ t: 'ton', w: 'welt', f: dumpfB, h: hallB }); }, enumerable: true }, level: { get: () => pegel, enumerable: true } }); const an01 = v => Math.max(0, Math.min(1, num(v))); let laut = 1, dumpfB = 0, hallB = 0, pegel = 0; alias(stage, [['muffle', 'dumpf'], ['reverb', 'hall'], ['level', 'pegel'], ['width', 'breite'], ['height', 'hoehe', 'höhe'], ['color', 'farbe'], ['volume', 'lautstaerke', 'lautstärke'], ['touch', 'handy'], ['buttons', 'knoepfe', 'knöpfe']]);
  const pointer = { x: 0, y: 0, down: false }; alias(pointer, [['down', 'gedrueckt', 'gedrückt']]);
  const task = (sec, f, rep) => { const q = { q: scope(), at: clock + Math.max(rep ? STEP : 0, num(sec)), f: fn(f), rep: rep ? Math.max(STEP, num(sec)) : 0 }; tasks.push(q); return () => { tasks = tasks.filter(z => z !== q); }; };
  /* Töne: Dateien aus der Zeichnung und fertige Klänge. Abgespielt wird in der Seite, hier gehen nur Aufträge hinaus */
  const TON = { coin: ['pling', 'muenze', 'münze'], jump: ['sprung'], hit: ['treffer'], boom: ['knall'], click: ['klick'], win: ['gewonnen'], lose: ['verloren'], laser: [], tune: ['melodie'] }, tons = new Map(), auf = m => { if (nton++ < 40) send({ t: 'ton', ...m }); };
  /* Auskunft der Seite, wenn ein Ton zu Ende ist: n ist die Nummer des Abspielens */
  let tnr = 0; const tonAus = n => { for (const t of tons.values()) if (t._an.delete(n)) { if (!t._an.size) { t._l = 0; t._pau = false; run('ton', t._i, t); } return; } };
  /* Ort einer Figur als Seite (-1 bis 1) und Lautstärke nach Entfernung, gemessen von der Mitte des sichtbaren Bilds */
  const ort = o => { const f = o.f, W = K.w / K.z, x = num(f.x) - K.x, y = num(f.y) - num(f.height) / 2 - K.y, fern = o.fern || W * 1.5, nah = Math.min(o.nah ?? W * .25, fern * .99), d = Math.hypot(x, y); return [Math.round(Math.max(-1, Math.min(1, x / W * 1.6)) * 100) / 100, Math.round(Math.max(0, Math.min(1, (fern - d) / (fern - nah))) ** 1.6 * 100) / 100]; };
  const opt = (o, ...n) => { if (o) for (const k of n) if (o[k] !== undefined) return o[k]; };
  class Ton {
    constructor(name, k, i) { this.name = name; hide(this, { _k: k, _i: i, _v: 1, _r: 1, _p: 0, _f: 0, _h: 0, _e: 0, _l: 0, _an: new Set(), _ort: null, _pau: false }); }
    get volume() { return this._v; } set volume(v) { this._v = Math.max(0, Math.min(4, num(v, 1))); auf({ w: 'v', i: this._i, v: this._v }); } get speed() { return this._r; } set speed(v) { this._r = Math.max(.1, Math.min(8, num(v, 1))); auf({ w: 'r', i: this._i, r: this._r }); }
    /* seite: -1 links bis 1 rechts. dumpf, hall, echo: 0 bis 1 */
    get pan() { return this._p; } set pan(v) { this._p = Math.max(-1, Math.min(1, num(v))); this._ort = null; this._neu(); } get muffle() { return this._f; } set muffle(v) { this._f = an01(v); this._neu(); } get reverb() { return this._h; } set reverb(v) { this._h = an01(v); this._neu(); } get echo() { return this._e; } set echo(v) { this._e = an01(v); this._neu(); }
    get playing() { return this._an.size > 0 && !this._pau; }
    _neu() { if (this._an.size) auf({ w: 'x', i: this._i, x: [this._p, this._f, this._h, this._e, this._ort && this._ort.a ? this._ort.a[1] : 1] }); }
    play(o) {
      const l = !!opt(o, 'loop', 'schleife'), z = Math.max(0, Math.min(.9, num(opt(o, 'vary', 'zufall')))), f = opt(o, 'from', 'von'); if (l && this._l && this._an.size) { if (this._pau) this.resume(); return this; } const p = opt(o, 'pan', 'seite'), u = opt(o, 'muffle', 'dumpf'), h = opt(o, 'reverb', 'hall'), e = opt(o, 'echo'); if (p !== undefined) this._p = Math.max(-1, Math.min(1, num(p))); if (u !== undefined) this._f = an01(u); if (h !== undefined) this._h = an01(h); if (e !== undefined) this._e = an01(e);
      if (f !== undefined) { if (!(f instanceof Base)) throw err('von', this.name); this._ort = { f, nah: opt(o, 'near', 'nah'), fern: num(opt(o, 'far', 'fern')), a: null }; this._ort.a = ort(this._ort); } else if (p !== undefined) this._ort = null;
      if (nton >= 40) return this; const n = ++tnr, r = num(opt(o, 'speed', 'tempo'), this._r) * (z ? 2 ** ((Math.random() * 2 - 1) * z) : 1), q = this._ort, x = q ? [q.a[0], this._f, this._h, this._e, q.a[1]] : this._p || this._f || this._h || this._e ? [this._p, this._f, this._h, this._e, 1] : null; this._an.add(n); if (l) this._l = n; this._pau = false;
      auf({ w: 'an', i: this._i, n, k: this._k, v: Math.max(0, Math.min(4, num(opt(o, 'volume', 'lautstaerke', 'lautstärke'), this._v))) * (z ? 1 - Math.random() * z * .5 : 1), r: Math.max(.1, Math.min(8, r)), l, x, ein: Math.max(0, num(opt(o, 'fadeIn', 'einblenden'))), ab: Math.max(0, num(opt(o, 'start', 'ab'))) }); return this;
    }
    stop(o) { const s = typeof o === 'number' ? o : num(opt(o, 'fadeOut', 'ausblenden')); this._an.clear(); this._l = 0; this._pau = false; this._ort = null; auf({ w: 'aus', i: this._i, s: Math.max(0, s) }); return this; }
    pause() { if (this._an.size) { this._pau = true; auf({ w: 'pause', i: this._i, p: true }); } return this; } resume() { if (this._pau) { this._pau = false; auf({ w: 'pause', i: this._i, p: false }); } return this; }
    fadeTo(v, s = 1) { this._v = Math.max(0, Math.min(4, num(v, 1))); auf({ w: 'v', i: this._i, v: this._v, s: Math.max(0, num(s, 1)) }); return this; }
    onEnd(f) { on('ton', this._i, f); return this; }
  }
  /* Töne, die an einer Figur hängen, wandern mit. Geschickt wird nur, was sich hörbar ändert */
  const tonOrte = () => { let L = null; for (const t of tons.values()) { const o = t._ort; if (!o || !t._an.size) continue; if (o.f._dead) { if (t._l) t.stop(.1); continue; } const a = ort(o); if (Math.abs(a[0] - o.a[0]) + Math.abs(a[1] - o.a[1]) < .02) continue; o.a = a; (L ||= []).push([t._i, a[0], t._f, t._h, t._e, a[1]]); } if (L) send({ t: 'ton', w: 'ort', L }); };
  /* Musik: immer nur ein Stück. Ein neues blendet das alte aus */
  let stueck = null; const music = (n, o) => { const s = num(opt(o, 'fade', 'blende'), 1); if (n === undefined || n === null || n === '') { if (stueck) stueck.stop(s); stueck = null; return null; } const t = sound(n); if (t === stueck && t._l) return t; if (stueck) stueck.stop(s); stueck = t; const ein = opt(o, 'fadeIn', 'einblenden'); return t.play({ ...(o || {}), loop: true, fadeIn: ein === undefined && nr ? s : num(ein) }); };
  /* Einzelne Noten: 'C4', 'Fis3', 'Bb4', eine Nummer (60 ist das mittlere C) oder eine Liste davon */
  const HTON = { c: 0, d: 2, e: 4, f: 5, g: 7, a: 9, h: 11, b: 11 }, note = (n, s, o) => { const L = (Array.isArray(n) ? n : [n]).slice(0, 8).map(q => { if (typeof q === 'number') return q; const m = /^\s*([a-h])(is|es|s|#|b|♯|♭)?(-?\d)?\s*$/i.exec(String(q)); if (!m) throw err('note', String(q)); const v = m[2] ? /is|#|♯/i.test(m[2]) ? 1 : -1 : 0; return HTON[m[1].toLowerCase()] + v + 12 * (num(m[3] === undefined ? 4 : +m[3]) + 1); }); auf({ w: 'note', L, s: Math.max(.03, Math.min(20, num(s, .4))), k: norm(opt(o, 'instrument', 'klang') ?? 'klavier'), v: Math.max(0, Math.min(4, num(opt(o, 'volume', 'lautstaerke', 'lautstärke'), 1))), p: Math.max(-1, Math.min(1, num(opt(o, 'pan', 'seite')))), ab: Math.max(0, Math.min(60, num(opt(o, 'start', 'ab')))) }); };
  alias(Ton.prototype, [['volume', 'lautstaerke', 'lautstärke'], ['speed', 'tempo'], ['play', 'spiele'], ['stop', 'halt'], ['pan', 'seite'], ['muffle', 'dumpf'], ['reverb', 'hall'], ['playing', 'laeuft', 'läuft'], ['resume', 'weiter'], ['fadeTo', 'blende'], ['onEnd', 'beiEnde']]);
  const sound = n => { const k = norm(n); let t = tons.get(k); if (t) return t; let j = D.ton.findIndex(x => x.n.some(q => norm(q) === k)); if (j < 0) j = Object.keys(TON).find(q => q === k || TON[q].includes(k)); if (j === undefined) throw err('ton', String(n), [...D.ton.map(x => x.n[0]), ...Object.keys(TON).map(q => TON[q][0] || q)].join(', ')); tons.set(k, t = new Ton(String(n), j, tons.size + 1)); return t; };
  /* Szenen. Was beim Start des Skripts angelegt wird, gilt im ganzen Spiel. Was in beiSzene entsteht, endet mit der Szene */
  const scope = () => top ? 0 : nr, sameScene = n => typeof n === 'number' ? D.sz[n - 1] === SZ : norm(n) === norm(SZ.n), findScene = n => { const i = typeof n === 'number' ? Math.round(n) - 1 : D.sz.findIndex(z => norm(z.n) === norm(n)); if (!D.sz[i]) throw err('szene', String(n), D.sz.map(z => z.n).join(', ')); return i; };
  const scene = n => { if (n === undefined) return SZ.n; next = findScene(n); }, onScene = (n, f) => { findScene(n); sceneF.push([n, fn(f)]); if (went && sameScene(n)) call(f); };
  const cast = i => { sz = i; SZ = D.sz[i]; first.clear(); L = SZ.figs.map(d => { const f = neu(d); first.set(d, f); return f; }); kamNeu(); zeiger(); };
  const change = () => { const i = next; next = null; H = H.filter(h => !h.q); tasks = tasks.filter(t => !t.q); loslassen(); G0 = null; if (wisch && wisch.q) wisch = null; for (const [k, q] of [...used]) if (q) used.delete(k); knoepfe = knopf0; nr++; tell(); for (const f of L) f._dead = true; hit.clear(); cast(i); enter(); }, enter = () => { went = true; for (const [n, f] of [...sceneF]) if (sameScene(n)) call(f); };
  const on = (t, k, f) => { H.push({ t, k, f: fn(f), q: scope() }); }, run = (t, k, ...a) => { for (const h of [...H]) if (h.t === t && (!h.k || h.k === k) && H.includes(h)) call(h.f, ...a); };
  /* Finger auf dem Bildschirm, auch mit der Maus. G0: laufende Geste in Pixeln des sichtbaren Ausschnitts. mass: wie groß ein Spielpixel auf dem Bildschirm ist, damit sich Wischen auf jedem Gerät gleich anfühlt */
  let G0 = null, wisch = null, knopf0 = true; const druck = k => { if (!down.has(k)) { down.add(k); hit.add(k); run('k', k, k); } }, los = k => down.delete(k), loslassen = () => { if (G0 && G0.k) { los(G0.k); G0.k = ''; } }, richtung = (x, y) => Math.abs(x) > Math.abs(y) ? x > 0 ? 'rechts' : 'links' : y > 0 ? 'runter' : 'hoch';
  const geste = (a, x, y) => {
    if (a === 'pd') { loslassen(); G0 = { x, y, ax: x, ay: y, sx: x, sy: y, t: clock, k: '', weit: false, fertig: false }; return; } const g = G0; if (!g) return; const px = 1 / mass;
    if (a === 'pu') { loslassen(); G0 = null; if (!g.weit && clock - g.t < .5) run('tipp', '', { x: pointer.x, y: pointer.y }); return; }
    const dx = x - g.x, dy = y - g.y, D1 = Math.hypot(dx, dy); if (D1 > 12 * px) g.weit = true;
    if (wisch) { const u = x - g.ax, v = y - g.ay, d = Math.hypot(u, v); if (d > 14 * px) { const k = richtung(u, v); if (k !== g.k) { loslassen(); g.k = k; druck(k); } } /* Der Ausgangspunkt kommt nach, darum wirkt eine Wende sofort */ if (d > 30 * px) { g.ax = x - u / d * 30 * px; g.ay = y - v / d * 30 * px; } }
    const W = H.filter(h => h.t === 'wisch'); for (const h of W) { if (!h.o) continue; const w = h.k === 'links' || h.k === 'rechts', s = h.k === 'rechts' || h.k === 'runter' ? 1 : -1; for (let i = 0; i < 50 && G0 === g; i++) { if (((w ? x - g.sx : y - g.sy) * s) < h.o) break; if (w ? Math.abs(dx) < Math.abs(dy) * .8 && !g.fertig : Math.abs(dy) < Math.abs(dx) * .8 && !g.fertig) break; if (w) g.sx += s * h.o; else g.sy += s * h.o; g.fertig = true; call(h.f, h.k); } }
    if (!g.fertig && G0 === g && D1 > 40 * px) { const k = richtung(dx, dy); if (W.some(h => h.k === k && !h.o)) { g.fertig = true; for (const h of W) if (h.k === k && !h.o) call(h.f, k); } }
  };
  /* Spielstand: ein gewöhnliches Objekt. Nach jedem Schritt wird verglichen, ob sich etwas geändert hat */
  let store = {}, stand = '{}', touched = false; const storage = new Proxy({}, { get: (t, k) => { touched = true; return store[k]; }, set: (t, k, v) => { touched = true; store[k] = v; return true; }, deleteProperty: (t, k) => { touched = true; delete store[k]; return true; }, has: (t, k) => k in store, ownKeys: () => Reflect.ownKeys(store), getOwnPropertyDescriptor: (t, k) => k in store ? { value: store[k], enumerable: true, configurable: true, writable: true } : undefined });
  const merke = () => { if (!touched) return; touched = false; let j; try { j = JSON.stringify(store); } catch (e) { return fail(err('stand')); } if (j === stand) return; if (j.length > 500000) return fail(err('gross')); stand = j; send({ t: 'stand', j }); };
  /* Zahlen, die alle Seiten gemeinsam benutzen. Der Rekord ist der höchste Punktestand und bleibt gespeichert */
  let punkte = 0; const values = { lives: 3, time: 0 }; Object.defineProperties(values, { score: { get: () => punkte, set: v => { punkte = num(v); if (punkte > num(store.rekord)) { store.rekord = punkte; touched = true; } }, enumerable: true }, best: { get: () => num(store.rekord), set: v => { store.rekord = num(v); touched = true; }, enumerable: true } }); alias(values, [['score', 'punkte'], ['lives', 'leben'], ['time', 'zeit'], ['best', 'rekord']]);
  const API = {
    'sound ton': sound, 'music musik': music, note, 'scene szene': scene, 'onScene beiSzene': onScene, 'storage speicher': storage, 'values werte': values,
    'sprite figur': sprite, 'sprites figuren': sprites, 'text': field, 'camera kamera': camera, 'stage buehne bühne': stage, 'pointer maus': pointer, 'log zeige': log,
    'onFrame jedesBild': f => on('f', '', f), 'key taste': n => { const k = key(n); return down.has(k) || hit.has(k); }, 'raster grid': (s, z, k, o) => new Grid(s, z, k, o),
    /* wiederhole: Sekunden zwischen zwei Läufen, solange die Taste unten bleibt */
    'onKey beiTaste': (n, f, o) => { if (typeof n === 'function') return on('k', '', n); const k = key(n), r = o && num(o.repeat ?? o.wiederhole); if (!r) return on('k', k, f); fn(f); let t = 0; on('k', k, () => { t = clock + Math.max(.2, r); f(k); }); on('f', '', () => { if (down.has(k) && !hit.has(k) && t && clock >= t - 1e-9) { t = clock + Math.max(STEP, r); f(k); } else if (!down.has(k)) t = 0; }); }, 'onClick beiKlick': f => on('c', '', f),
    /* wischen: der Finger ersetzt die Pfeiltasten. beiWisch: einmal je Wischen, oder mit schritt immer wieder nach so vielen Pixeln. beiTipp: kurz antippen, ohne zu wischen */
    'swipe wischen': () => { wisch = { q: scope() }; }, 'onSwipe beiWisch': (n, f, o) => { const k = KEYS[String(n).toLowerCase().trim()]; if (!['rechts', 'links', 'hoch', 'runter'].includes(k)) throw err('taste', String(n)); on('wisch', k, f); H[H.length - 1].o = o ? Math.max(0, num(o.step ?? o.schritt)) : 0; }, 'onTap beiTipp': f => on('tipp', '', f),
    'after nach': (s, f) => task(s, f), 'every alle': (s, f) => task(s, f, true), 'wait warte': s => new Promise(ok => task(s, ok)), 'random zufall': (a = 1, b) => { if (Array.isArray(a)) return a[Math.floor(Math.random() * a.length)]; if (b === undefined) { b = a; a = 0; } return Number.isInteger(a) && Number.isInteger(b) && !(a === 0 && b === 1) ? a + Math.floor(Math.random() * (b - a + 1)) : a + Math.random() * (b - a); },
    'newText neuerText': (s, x, y, o) => { const t = new Text(s, x, y, o || {}); L.push(t); return t; }, 'restart neustart': () => { dead = true; send({ t: 'neu' }); }
  };
  for (const k in API) for (const n of k.split(' ')) Object.defineProperty(S, n, { value: API[k], configurable: true, writable: true });
  try { S.console = { log, info: log, warn: log, error: log, debug: log }; } catch (e) { }

  const topAt = (x, y) => { for (let i = L.length - 1; i >= 0; i--) { const f = L[i]; if (!f._click.length || !f.visible || f._dead || !f._box()) continue; const t = f._test(f._sm()); for (const [a, b] of [[0, 0], [6, 0], [-6, 0], [0, 6], [0, -6]]) if (t(x + a, y + b)) return f; } return null; };
  const step = () => { spaet = []; clock += STEP; const due = tasks.filter(q => q.at <= clock + 1e-9); for (const q of due) { if (!tasks.includes(q)) continue; if (q.rep) q.at += q.rep; else tasks = tasks.filter(z => z !== q); call(q.f); } run('f', '', clock); for (const f of [...L]) if (!f._dead) f._step(); const W = spaet; spaet = null; for (const [f, o] of W) if (!f._dead) call(() => void f.blockedBy(o)); kamSchritt(); tonOrte(); };
  const picture = () => { const l = []; for (const f of L) if (f.visible && num(f.alpha, 1) > 0) { const d = f._draw(); if (d) l.push(d); } return l; };
  const show = z => send({ t: 'bild', l: picture(), bg: String(stage.color), z, w: K.w, h: K.h });
  listen('message', ev => {
    const m = ev.data; if (m.t === 'start') { D = m.D; try { store = JSON.parse(m.st || '{}') || {}; stand = JSON.stringify(store); } catch (e) { store = {}; } stage.color = D.bg; handy = !!m.touch; mass = num(m.s, 1) || 1; cast(0); let p; try { p = skript.call(undefined); } catch (e) { fail(e); } top = false; knopf0 = knoepfe; nr = 1; p && p.then(null, fail); if (!dead) { if (next !== null) change(); else enter(); } merke(); return show(false); }
    if (m.t !== 'schritt' || dead) return; nlog = nton = 0; mass = num(m.s, 1) || 1; handy = !!m.touch; pegel = num(m.pg); for (const [a, b, c] of m.ev) {
      if (a === 'te') tonAus(b); else if (a === 'd') druck(b); else if (a === 'u') los(b); else if (a === 'los') { G0 = null; down.clear(); pointer.down = false; }
      else { maus.x = b; maus.y = c; zeiger(); if (a === 'pu') pointer.down = false; if (a === 'pd') { pointer.down = true; const f = topAt(b, c); if (f) for (const q of [...f._click]) call(q, f); run('c', '', { x: pointer.x, y: pointer.y }); } geste(a, b, c); }
    }
    for (let i = 0; i < m.n && !dead; i++) { if (next !== null) change(); step(); hit.clear(); } if (next !== null && !dead) change(); over = topAt(maus.x, maus.y); merke(); if (!dead) show(!!over);
  });
  listen('unhandledrejection', e => { e.preventDefault(); fail(e.reason); });
}

/* ---------- In der Seite des Spiels ---------- */
function skSeite(D, guest, code, klang, satz) {
  const cv = document.querySelector('canvas'), g = cv.getContext('2d'), pad = document.querySelector('nav'), /* Nur beim Testen in YugoArt steckt ein Spielstand in den Daten. Eingebettet in einer fremden Seite ist es ein gewöhnliches Spiel */ P = window.parent !== window && D.st !== undefined ? window.parent : null, tell = m => { if (P) P.postMessage(m, '*'); };
  let w = null, wait = false, ev = [], acc = 0, last = 0, halt = false, off = false, dog = 0, bilder = null, pic = null, view = { s: 1, x: 0, y: 0 }, touch = matchMedia('(pointer: coarse)').matches, keys = [], alle = [], platz = { l: 0, r: 0, u: 0 }, finger = null, hinweis = 0, neu = 0, S = null, sw = D.sz[0].W, sh = D.sz[0].H; const LS = 'yugoart-spiel-' + D.id;
  /* Spielstand: beim Testen merkt ihn sich YugoArt, im fertigen Spiel der Browser */
  let st = D.st || ''; if (!P) try { st = localStorage.getItem(LS) || ''; } catch (e) { }
  const head = '(' + guest + ')(async function () {\n', tail = '\n}, ' + satz + ');', zeilen = code.split('\n').length, kopf = head.split('\n').length - 1, src = URL.createObjectURL(new Blob([head + code + tail], { type: 'text/javascript' }));
  const line = n => { n -= kopf; return n >= 1 && n <= zeilen + 1 ? Math.min(n, zeilen) : 0; }, lineOf = s => { for (const m of String(s || '').matchAll(/blob:[^\s)]*?:(\d+):(\d+)/g)) { const n = line(+m[1]); if (n) return n; } return 0; };
  const end = () => { off = true; still(); clearTimeout(dog); if (w) w.terminate(); w = null; }, bad = m => { end(); console.error(m.s, m.zeile ? '(' + m.zeile + ')' : ''); tell({ sk: 'fehler', ...m }); };
  /* Meldet sich das Skript zu lange nicht, hängt es in einer Schleife */
  const guard = () => { clearTimeout(dog); const q = w; dog = setTimeout(() => { if (w === q && wait) dog = setTimeout(() => { if (w === q && wait) bad({ s: 'timeout', art: ['haengt'], zeile: 0 }); }, 1000); }, 3000); };
  /* Firefox nennt bei falscher Schreibweise im Worker weder Text noch Zeile. Derselbe Text wird darum hier noch einmal gelesen, aber nie ausgeführt: „throw“ steht ganz vorn */
  const syntax = () => { let r = null; const h = e => { e.preventDefault(); if (/SyntaxError/.test(e.message)) r = { s: String(e.message).replace(/^Uncaught /, ''), art: null, zeile: line(e.lineno || 0) }; }, q = document.createElement('script'); q.textContent = 'throw 0;' + head + code + tail; addEventListener('error', h); document.body.append(q); q.remove(); removeEventListener('error', h); return r; };
  function start() {
    end(); off = false; ev = []; acc = 0; last = 0; keys = []; alle = []; finger = null; pads(); wait = true; w = new Worker(src); const me = w;
    w.onerror = e => { e.preventDefault(); if (w !== me) return; if (!e.lineno) { const q = syntax(); if (q) return bad(q); } bad({ s: String(e.message || 'Error').replace(/^Uncaught (\(in promise\) )?/, ''), art: null, zeile: line(e.lineno || 0) }); };
    w.onmessage = e => { if (w !== me) return; const m = e.data; if (m.t === 'bild') { wait = false; clearTimeout(dog); pic = m; if (m.w !== sw || m.h !== sh) { sw = m.w; sh = m.h; tell({ sk: 'mass', w: sw, h: sh }); size(); } else draw(); cv.style.cursor = m.z ? 'pointer' : ''; } else if (m.t === 'log') { console.log(m.s); tell({ sk: 'log', s: m.s }); } else if (m.t === 'ton') ton(m); else if (m.t === 'stand') { st = m.j; if (P) tell({ sk: 'stand', j: st }); else try { localStorage.setItem(LS, st); } catch (e) { console.warn(e); } } else if (m.t === 'tasten') { alle = m.alle; if (keys.join() !== m.l.join()) { keys = m.l; pads(); } } else if (m.t === 'fehler') bad({ s: m.s, art: m.art, zeile: lineOf(m.stack) }); else if (m.t === 'neu') { end(); const t = performance.now(), d = Math.max(0, neu + 300 - t); neu = t + d; setTimeout(() => { if (off && !w) start(); }, d); } };
    w.postMessage({ t: 'start', D: S, st, touch, s: view.s }); guard(); tell({ sk: 'laeuft' });
  }
  function tick(t) {
    requestAnimationFrame(tick); if (!last) last = t; if (!w || halt) { last = t; return; } if (wait) return; let d = Math.min(.1, (t - last) / 1000); last = t; if (Math.abs(d - 1 / 60) < .004) d = 1 / 60; acc += d; let n = Math.floor(acc * 60 + 1e-6); acc -= n / 60; if (!n && !ev.length) return; wait = true; w.postMessage({ t: 'schritt', n, ev, touch, s: view.s, pg: pegel() }); ev = []; guard();
  }
  /* Das Spiel füllt den Platz, den die Knöpfe übrig lassen: im Hochformat liegen sie darunter, im Querformat links und rechts. rand: Aussparungen des Geräts */
  const size = () => { const r = Math.min(3, devicePixelRatio || 1), W = innerWidth, H = innerHeight, c = getComputedStyle(pad), rd = k => parseFloat(c['padding' + k]) || 0, l = rd('Left'), o = rd('Top'), re = rd('Right'), u = rd('Bottom'), b = Math.max(40, W - l - re - platz.l - platz.r), h = Math.max(40, H - o - u - platz.u), s = Math.min(b / sw, h / sh); cv.width = Math.max(1, Math.round(W * r)); cv.height = Math.max(1, Math.round(H * r));
    /* Passt das Spiel in die Mitte, ohne dass Knöpfe darauf liegen, steht es dort */
    let x = l + platz.l + (b - sw * s) / 2; const m = (W - sw * s) / 2; if (m >= l + platz.l && m >= re + platz.r) x = m; view = { s, x, y: o + (h - sh * s) / 2, r }; draw(); };
  function draw() {
    if (!pic || !bilder) return; const { s, x, y, r } = view, k = s * r; g.setTransform(1, 0, 0, 1, 0, 0); g.clearRect(0, 0, cv.width, cv.height); g.save(); g.setTransform(k, 0, 0, k, x * r, y * r); g.beginPath(); g.rect(0, 0, sw, sh); g.clip(); g.fillStyle = '#fff'; g.fillStyle = pic.bg; g.fillRect(0, 0, sw, sh); g.imageSmoothingQuality = 'high';
    for (const q of pic.l) { g.setTransform(k, 0, 0, k, x * r, y * r); g.transform(q[1], q[2], q[3], q[4], q[5], q[6]); g.globalAlpha = Math.max(0, Math.min(1, q[7])); if (q[0] === 't') { g.font = (q[12] ? 'bold ' : '') + q[9] + 'px system-ui, sans-serif'; g.fillStyle = '#000'; g.fillStyle = q[10]; g.textAlign = q[11]; g.textBaseline = 'top'; q[8].split('\n').forEach((z, i) => g.fillText(z, 0, i * q[9] * 1.2 + q[9] * .1)); } else if (q[0] === 'v') feld(q); else { const f = D.fr[q[0]]; if (f && f.b) for (const t of f.k || [f]) g.drawImage(bilder[t.s], t.r[0], t.r[1], t.r[2], t.r[3], t.b[0], t.b[1], t.b[2], t.b[3]); } } g.restore();
  }
  /* Geändertes Textfeld: Buchstabenformen aus YugoArt, mit Füllung, Kontur, Schatten und Schein des Felds */
  const pfade = new Map(), form = (F, c) => { const e = F.g[c]; if (!e) return null; if (typeof e[1] === 'string') e[1] = new Path2D(e[1]); return e[1]; };
  function feld(q) {
    const [, , , , , , , , n, s, z, farbe] = q, t = D.txt[n], F = D.font[t.f], key = n + '|' + z + '|' + s; let e = pfade.get(key); if (!e) { const S1 = satz(F, t, s, z), p = new Path2D(), k = z / 1000, frei = []; for (const [c, x, y] of S1.g) { const d = form(F, c); if (d) p.addPath(d, new DOMMatrix([k * t.h, 0, 0, k, x, y])); else frei.push([c, x, y]); } if (pfade.size > 300) pfade.clear(); pfade.set(key, e = { p, frei, i: S1.i || S1.b }); }
    const M = t.m; g.transform(M[0], M[1], M[2], M[3], M[4], M[5]); g.globalAlpha *= t.o; const T = g.getTransform(), k = Math.hypot(T.a, T.b), [bx, by, bw, bh] = e.i || [0, 0, 1, 1];
    const ton1 = a => { if (farbe && a.k === 'f' || !a.g) { g.globalAlpha = al * (a.a ?? 1); return a.k === 'f' && farbe || a.c; } g.globalAlpha = al; const [x, y, X, Y] = [bx + a.g[0] * bw, by + a.g[1] * bh, bx + a.g[2] * bw, by + a.g[3] * bh], G = a.r ? g.createRadialGradient(x, y, 0, x, y, Math.hypot(X - x, Y - y) || 1) : g.createLinearGradient(x, y, X, Y); for (const [o, c] of a.s) G.addColorStop(Math.max(0, Math.min(1, o)), c); return G; }, al = g.globalAlpha;
    const male = a => { if (a.k === 'f') { g.fillStyle = '#000'; g.fillStyle = ton1(a); g.fill(e.p); for (const [c, x, y] of e.frei) { g.font = z + 'px system-ui, sans-serif'; g.textAlign = 'left'; g.textBaseline = 'alphabetic'; g.fillText(c, x, y); } } else { g.strokeStyle = ton1(a); g.lineWidth = a.w * z / t.g; g.lineJoin = a.j; g.miterLimit = a.m; g.setLineDash([]); g.stroke(e.p); } };
    const P1 = t.p; for (const f of t.x) { if (!P1.length) break; /* nur der Schatten: die Form selbst liegt weit außerhalb des Bilds */ const W = cv.width * 4 + 4e4; g.save(); g.shadowColor = f.c; g.shadowBlur = f.b * k; g.shadowOffsetX = T.a * f.x + T.c * f.y + W; g.shadowOffsetY = T.b * f.x + T.d * f.y; g.setTransform(T.a, T.b, T.c, T.d, T.e - W, T.f); for (const a of P1) male(a); g.restore(); } for (const a of P1) male(a);
  }
  /* Ton. Browser erlauben ihn erst nach einem Klick oder Tastendruck. Musik wartet so lange, kurze Klänge verfallen */
  /* Aufbau: Ton, Filter, Blende, Lautstärke, Seite, dann voll (Lautstärke des Spiels), welt (dumpf), Lautsprecher. Hall und Echo hängen als Abzweige daneben und entstehen erst, wenn sie gebraucht werden */
  let ac = null, voll = null, welt = null, mess = null, hallB = null, echoB = null, hallW = null, warten = [], laufen = []; const zuEnde = n => { if (n) ev.push(['te', n]); }, still = () => { for (const q of laufen) for (const s of q.s) try { s.stop(); } catch (e) { } laufen = []; warten = []; if (ac) { voll.gain.value = 1; welt.frequency.value = ac.sampleRate / 2; if (hallW) hallW.gain.value = 0; } };
  const wach = () => { if (!ac || halt || document.hidden || ac.state === 'running') return; const p = ac.resume(); if (p) p.catch(() => { }); }, los = () => { if (!ac || ac.state !== 'running') return; const W = warten, t = performance.now(); warten = []; for (const m of W) if (m.l || m.lang || t - m.at < 400) spiel(m); else zuEnde(m.n); };
  const sanft = (p, v, s) => { const t = ac.currentTime; if (p.cancelAndHoldAtTime) p.cancelAndHoldAtTime(t); else { const x = p.value; p.cancelScheduledValues(t); p.setValueAtTime(x, t); } if (s > .001) p.linearRampToValueAtTime(v, t + s); else p.setTargetAtTime(v, t, .008); }, grenz = u => Math.min(ac.sampleRate / 2, 22000 * Math.pow(.008, u));
  let mb = null; const pegel = () => { if (!ac || ac.state !== 'running' || !laufen.length) return 0; if (!mb) mb = new Uint8Array(mess.fftSize); mess.getByteTimeDomainData(mb); let m = 0; for (const v of mb) m = Math.max(m, Math.abs(v - 128)); return Math.round(Math.min(1, m / 110) * 100) / 100; };
  const halle = () => { if (!hallB) { hallB = ac.createConvolver(); const n = Math.floor(ac.sampleRate * 2), B = ac.createBuffer(2, n, ac.sampleRate); for (let c = 0; c < 2; c++) { const a = B.getChannelData(c); let y = 0; for (let i = 0; i < n; i++) { y += .35 * (Math.random() * 2 - 1 - y); a[i] = y * Math.exp(-6 * i / n) * Math.min(1, i / 400); } } hallB.buffer = B; const g = ac.createGain(); g.gain.value = 2; hallB.connect(g); g.connect(voll); } return hallB; }, echos = () => { if (!echoB) { echoB = ac.createDelay(1); const r = ac.createGain(); echoB.delayTime.value = .29; r.gain.value = .42; echoB.connect(r); r.connect(echoB); echoB.connect(voll); } return echoB; };
  /* x = [Seite, dumpf, Hall, Echo, Nähe] auf einen laufenden Ton legen */
  const faerbe = (q, x, s) => { if (!q.f) return; const t = s ? .03 : 0, z = (p, v) => t ? p.setTargetAtTime(v, ac.currentTime, t) : p.setValueAtTime(v, ac.currentTime); z(q.f.frequency, grenz(x[1])); if (q.p) z(q.p.pan, x[0]); z(q.n.gain, x[4] / (1 + .414 * Math.abs(x[0]))); for (const [k, i, b] of [['h', 2, halle], ['e', 3, echos]]) { if (x[i] && !q[k]) { q[k] = ac.createGain(); q[k].gain.value = 0; q.n.connect(q[k]); q[k].connect(b()); } if (q[k]) z(q[k].gain, x[i]); } };
  const puff = {}, daten = k => puff[k] || (puff[k] = new Promise((ok, no) => { if (typeof k !== 'number') { const O = new (window.OfflineAudioContext || window.webkitOfflineAudioContext)(1, Math.round(44100 * (k === 'tune' ? 7.68 : 1)), 44100); klang(O, O.destination, k, 1, 0); O.oncomplete = e => ok(e.renderedBuffer); const p = O.startRendering(); if (p && p.catch) p.catch(no); return; } const u = D.ton[k].u, b = atob(u.slice(u.indexOf(',') + 1)), a = new Uint8Array(b.length); for (let i = 0; i < b.length; i++) a[i] = b.charCodeAt(i); const p = ac.decodeAudioData(a.buffer, ok, no); if (p) p.catch(no); }));
  function ton(m) {
    if (!ac) { const A = window.AudioContext || window.webkitAudioContext; if (!A) return zuEnde(m.n); try { ac = new A(); } catch (e) { return zuEnde(m.n); } voll = ac.createGain(); welt = ac.createBiquadFilter(); welt.type = 'lowpass'; welt.Q.value = .5; welt.frequency.value = ac.sampleRate / 2; mess = ac.createAnalyser(); mess.fftSize = 512; voll.connect(welt); welt.connect(ac.destination); voll.connect(mess); ac.onstatechange = los; for (let k = 0; k < D.ton.length; k++) daten(k).catch(() => { }); }
    if (m.w === 'alle') voll.gain.value = m.v; else if (m.w === 'v') { for (const q of laufen) if (q.i === m.i) { if (m.s) sanft(q.g.gain, m.v * q.b, m.s); else { q.g.gain.cancelScheduledValues(0); q.g.gain.value = m.v * q.b; } } for (const q of warten) if (q.i === m.i) q.v = m.v; } else if (m.w === 'r') { for (const q of laufen) if (q.i === m.i) for (const s of q.s) if (s.playbackRate) s.playbackRate.value = m.r; }
    else if (m.w === 'aus') { warten = warten.filter(q => q.i !== m.i); laufen = laufen.filter(q => { if (q.i !== m.i) return true; q.nr = 0; if (m.s && !q.pau) { sanft(q.g.gain, 0, m.s); for (const s of q.s) try { s.stop(ac.currentTime + m.s + .02); } catch (e) { } q.i = -1; return true; } for (const s of q.s) try { s.stop(); } catch (e) { } return false; }); }
    else if (m.w === 'welt') { welt.frequency.setTargetAtTime(grenz(m.f), ac.currentTime, .06); if (m.h && !hallW) { hallW = ac.createGain(); hallW.gain.value = 0; /* eigener Eingang, sonst hallte der Hall sich selbst */ hallW.connect(halle()); for (const q of laufen) if (q.n) q.n.connect(hallW); } if (hallW) hallW.gain.setTargetAtTime(m.h, ac.currentTime, .05); }
    else if (m.w === 'x') { for (const q of laufen) if (q.i === m.i) faerbe(q, m.x, 1); for (const q of warten) if (q.i === m.i) q.x = m.x; } else if (m.w === 'ort') for (const [i, ...x] of m.L) { for (const q of laufen) if (q.i === i) faerbe(q, x, 1); for (const q of warten) if (q.i === i) q.x = x; }
    else if (m.w === 'pause') { /* Anhalten über die Abspielgeschwindigkeit ginge nicht überall, darum merken, wie weit der Ton war */ for (const q of laufen) if (q.i === m.i && q.B && !!q.pau !== m.p) { if (m.p) { q.pos = stelle(q); q.pau = true; for (const s of q.s) { s.onended = null; try { s.stop(); } catch (e) { } } } else { q.pau = false; quelle(q, q.pos); } } for (const q of warten) if (q.i === m.i) q.pa = m.p; }
    else if (m.w === 'note') { if (ac.state === 'running') noten(m); else wach(); }
    else if (m.w === 'an') { m.at = performance.now(); m.lang = m.k === 'tune' || typeof m.k === 'number' && D.ton[m.k].d > 8; if (ac.state !== 'running') { if (warten.length < 40) warten.push(m); else zuEnde(m.n); wach(); } else spiel(m); }
  }
  /* Ausschnitt [a, e] des Puffers ab Stelle pos abspielen */
  const stelle = q => { const r = q.s[0].playbackRate.value, t = q.pos + Math.max(0, ac.currentTime - q.t0) * r; return q.l ? q.a + (t - q.a) % (q.e - q.a) : Math.min(t, q.e); };
  function quelle(q, pos) { const s = ac.createBufferSource(); s.buffer = q.B; s.playbackRate.value = q.r; s.connect(q.f || q.g); q.s = [s]; q.pos = pos; q.t0 = ac.currentTime; s.onended = q.weg; if (q.l) { s.loop = true; s.loopStart = q.a; s.loopEnd = q.e; s.start(0, pos); } else s.start(0, pos, Math.max(.001, q.e - pos)); }
  function spiel(m) {
    if (laufen.length > 40) return zuEnde(m.n); const g = ac.createGain(), q = { i: m.i, nr: m.n, l: m.l, r: m.r, g, s: [], b: 1 }; laufen.push(q); let raus = g; if (m.x || m.l || m.lang) { q.f = ac.createBiquadFilter(); q.f.type = 'lowpass'; q.f.Q.value = .5; q.f.connect(g); if (ac.createStereoPanner) { q.p = ac.createStereoPanner(); /* immer als zwei Spuren, sonst wird ein Ton mit einer Spur in der Mitte leiser */ g.channelCount = 2; g.channelCountMode = 'explicit'; g.connect(q.p); raus = q.p; } faerbeN(); }
    function faerbeN() { q.n = ac.createGain(); } if (q.n) { raus.connect(q.n); raus = q.n; faerbe(q, m.x || [0, 0, 0, 0, 1], 0); } else q.n = g; raus.connect(voll); if (hallW) q.n.connect(hallW);
    const weg = q.weg = () => { laufen = laufen.filter(z => z !== q); zuEnde(q.nr); setTimeout(() => raus.disconnect(), 60); }, auf = v => { if (m.ein) { g.gain.setValueAtTime(0, ac.currentTime); g.gain.linearRampToValueAtTime(v, ac.currentTime + m.ein); } else g.gain.value = v; };
    if (m.k !== 'tune' && !m.l && typeof m.k !== 'number') { auf(m.v); q.s = klang(ac, q.f || g, m.k, m.r, ac.currentTime + .005); q.s[0].onended = weg; return; }
    const x = D.ton[m.k] || { o: 0, e: 0, v: 1 }; daten(m.k).then(B => { if (!laufen.includes(q)) return; q.B = B; q.a = Math.min(x.o || 0, Math.max(0, B.duration - .02)); q.e = Math.min(x.e || B.duration, B.duration); q.b = x.v; auf(m.v * x.v); const pos = Math.min(q.a + (m.ab || 0), q.e - .01); if (m.pa) { q.pau = true; q.pos = pos; } else quelle(q, pos); }).catch(e => { weg(); console.warn(e); });
  }
  /* Noten aus Schwingungen: [Wellenform, Obertöne, Anstieg, Abklingen je Sekunde, Lautstärke] */
  const NIN = { klavier: ['', [1, .6, .35, .25, .15, .1], .004, 2.2, .3], gitarre: ['', [1, .8, .5, .4, .25, .2, .1], .002, 3.2, .26], glocke: ['', [1, 0, .5, 0, .3, 0, 0, .2], .002, 1.6, .28], marimba: ['', [1, 0, 0, .4], .002, 6, .5], orgel: ['', [1, .8, .5, .5, 0, .3, 0, .25], .015, 0, .17], akkordeon: ['', [1, .75, .8, .5, .5, .3, .3, .2], .035, 0, .15], floete: ['', [1, .18, .08], .05, 0, .34], geige: ['sawtooth', 0, .08, 0, .15], trompete: ['', [.9, 1, 1, .8, .6, .4, .3, .2], .03, 0, .15], bass: ['', [1, .6, .35, .2, .1], .004, 1.6, .5], synth: ['sawtooth', 0, .005, .8, .15], bit: ['square', 0, .002, 1, .1] }, NALT = { piano: 'klavier', guitar: 'gitarre', bell: 'glocke', glocken: 'glocke', organ: 'orgel', accordion: 'akkordeon', flute: 'floete', violin: 'geige', trumpet: 'trompete', retro: 'bit' }, wellen = {};
  function noten(m) {
    const k = NALT[m.k] || (NIN[m.k] ? m.k : 'klavier'), [typ, H, an, ab, v] = NIN[k], t = ac.currentTime + .005 + m.ab; if (H && !wellen[k]) wellen[k] = ac.createPeriodicWave(new Float32Array(H.length + 1), Float32Array.from([0, ...H]), { disableNormalization: true });
    for (const n of m.L) { const o = ac.createOscillator(), g = ac.createGain(), q = { i: -2, g, s: [o], b: 1, n: g }, e = t + Math.max(an, m.s), z = m.v * v * (m.p ? 1.41 : 1); if (laufen.length > 60) return; if (H) o.setPeriodicWave(wellen[k]); else o.type = typ; o.frequency.value = 440 * Math.pow(2, (n - 69) / 12); g.gain.setValueAtTime(0, t); g.gain.linearRampToValueAtTime(z, t + an); const r = z * Math.exp(-ab * (e - t - an)); g.gain.exponentialRampToValueAtTime(Math.max(1e-5, r), e); g.gain.setTargetAtTime(0, e, .035); o.connect(g); let raus = g; if (m.p && ac.createStereoPanner) { raus = ac.createStereoPanner(); raus.pan.value = m.p; g.connect(raus); } raus.connect(voll); if (hallW) g.connect(hallW); laufen.push(q); o.onended = () => { laufen = laufen.filter(y => y !== q); raus.disconnect(); }; o.start(t); o.stop(e + .25); }
  }
  for (const n of ['pointerdown', 'pointerup', 'keydown', 'touchend']) addEventListener(n, wach, true);
  /* Tasten */
  const NAME = { ArrowRight: 'rechts', ArrowLeft: 'links', ArrowUp: 'hoch', ArrowDown: 'runter', ' ': 'leer', Enter: 'enter', Escape: 'escape', Shift: 'umschalt', Control: 'strg', Alt: 'alt', Tab: 'tab', Backspace: 'rück', Delete: 'entf' }, nm = e => NAME[e.key] || ([...e.key].length === 1 ? e.key.toLowerCase() : '');
  addEventListener('keydown', e => { const k = nm(e); if (!k) return; if (k !== 'tab' && !e.ctrlKey && !e.metaKey && !e.altKey && (alle.includes(k) || ['rechts', 'links', 'hoch', 'runter', 'leer'].includes(k))) e.preventDefault(); if (!e.repeat) ev.push(['d', k]); }); addEventListener('keyup', e => { const k = nm(e); if (k) ev.push(['u', k]); }); addEventListener('blur', () => ev.push(['los']));
  /* Maus und Finger */
  const at = (a, e) => ev.push([a, (e.clientX - view.x) / view.s, (e.clientY - view.y) / view.s]); cv.addEventListener('pointerdown', e => { /* Ein zweiter Finger auf dem Bild stört den ersten nicht */ if (e.button || finger !== null && finger !== e.pointerId) return; finger = e.pointerId; window.focus(); try { cv.setPointerCapture(e.pointerId); } catch (x) { } if (e.pointerType === 'touch' && !touch) { touch = true; pads(); } at('pd', e); }); cv.addEventListener('pointermove', e => { if (finger !== null && finger !== e.pointerId) return; if (ev.length && ev[ev.length - 1][0] === 'pm') ev.pop(); at('pm', e); }); for (const n of ['pointerup', 'pointercancel']) cv.addEventListener(n, e => { if (finger !== e.pointerId) return; finger = null; at('pu', e); }); cv.addEventListener('contextmenu', e => e.preventDefault());
  /* Auf Handy und Tablet erscheinen Knöpfe für genau die Tasten, die das Skript benutzt */
  function pads() {
    pad.textContent = ''; platz = { l: 0, r: 0, u: 0 }; const W = innerWidth, H = innerHeight, hoch = H > W; pad.className = hoch ? 'hoch' : 'quer'; if (touch) dreh(hoch); if (!touch || !keys.length) { voller(hoch); return size(); }
    const PF = { links: '◀', hoch: '▲', runter: '▼', rechts: '▶' }, pf = Object.keys(PF).filter(k => keys.includes(k)), rest = keys.filter(k => !PF[k] && !(pf.length && 'wasd'.includes(k))), kreuz = pf.some(k => k === 'hoch' || k === 'runter') && pf.some(k => k === 'links' || k === 'rechts'), g = Math.round(hoch ? Math.max(46, Math.min(76, (W - 60) / 5)) : Math.max(42, Math.min(64, (H - 40) / 5))); pad.style.setProperty('--g', g + 'px');
    const box = (L, c) => { if (!L.length) return null; const b = document.createElement('div'); b.className = c; for (const k of L) { const q = document.createElement('button'); q.textContent = PF[k] || (k === 'leer' ? '●' : k === 'enter' ? '⏎' : k.length > 1 ? k.slice(0, 3) : k.toUpperCase()); q.setAttribute('aria-label', k); q.dataset.k = k; q.onpointerdown = e => { e.preventDefault(); try { q.setPointerCapture(e.pointerId); } catch (x) { } ev.push(['d', k]); q.classList.add('an'); }; q.onpointerup = q.onpointercancel = () => { ev.push(['u', k]); q.classList.remove('an'); }; q.oncontextmenu = e => e.preventDefault(); b.append(q); } pad.append(b); return b; }, A = box(pf, 'l' + (kreuz ? ' kreuz' : '')), B = box(rest, 'r');
    if (hoch) platz.u = Math.max(A ? A.offsetHeight : 0, B ? B.offsetHeight : 0) + 28; else { platz.l = A ? A.offsetWidth + 24 : 0; platz.r = B ? B.offsetWidth + 24 : 0; } voller(hoch); size();
  }
  /* Vollbild, wo der Browser es kann. iPhones können es nur über den Home-Bildschirm */
  function voller(hoch) { const E = document.documentElement; if (!touch || P || !document.fullscreenEnabled || document.fullscreenElement) return; const q = document.createElement('button'); q.className = 'voll'; q.textContent = '⛶'; q.setAttribute('aria-label', pad.dataset.voll); q.onclick = () => { E.requestFullscreen({ navigationUI: 'hide' }).then(() => screen.orientation && screen.orientation.lock && sw > sh * 1.1 ? screen.orientation.lock('landscape') : 0).catch(() => { }); }; pad.append(q); if (hoch && !platz.u) platz.u = 60; else if (!hoch && platz.r < 60) platz.r = 60; }
  /* Breites Spiel im Hochformat: einmal kurz der Rat, das Gerät zu drehen */
  function dreh(hoch) { const t = document.getElementById('dreh'); if (!hoch) { t.className = ''; return; } if (hinweis || sw < sh * 1.1) return; hinweis = 1; t.className = 'an'; setTimeout(() => { t.className = ''; }, 5000); }
  for (const n of ['resize', 'orientationchange', 'fullscreenchange']) addEventListener(n, () => { pads(); setTimeout(pads, 350); });  document.addEventListener('visibilitychange', () => { last = 0; ev.push(['los']); if (document.hidden) { if (ac) ac.suspend(); } else wach(); });
  if (P) addEventListener('message', e => { if (e.source !== P || !e.data) return; if (e.data.sk === 'halt') { halt = true; if (ac) ac.suspend(); } if (e.data.sk === 'weiter') { halt = false; last = 0; wach(); } if (e.data.sk === 'neu' && bilder) { halt = false; start(); } if (e.data.sk === 'fokus') window.focus(); });
  /* Bilder laden und ihre Umrisse für die Berührungen in ein grobes Raster übertragen */
  Promise.all(D.img.map(u => new Promise((ok, no) => { const i = new Image(); i.onload = () => ok(i); i.onerror = () => no(new Error('image')); i.src = u; }))).then(B => {
    const fr = D.fr.map(() => null); B.forEach((b, s) => { const c = document.createElement('canvas'); c.width = b.naturalWidth; c.height = b.naturalHeight; const q = c.getContext('2d', { willReadFrequently: true }); q.drawImage(b, 0, 0); D.fr.forEach((f, i) => { if (f.b) for (const t of f.k || [f]) { if (t.s !== s) continue; const [x, y, W, H] = t.r, mx = f.k ? 1600 : 400, mw = Math.max(1, Math.min(mx, Math.round(f.b[2] / 2))), mh = Math.max(1, Math.min(mx, Math.round(f.b[3] / 2))), m = (fr[i] ||= { b: f.b, m: [mw, mh, new Uint8Array(mw * mh)] }).m[2], A = q.getImageData(x, y, W, H).data, vy = mh / f.b[3], vx = mw / f.b[2], oy = t.b[1] - f.b[1], ox = t.b[0] - f.b[0]; for (let v = 0; v < H; v++) { const r = Math.min(mh - 1, Math.floor((oy + v * t.b[3] / H) * vy)) * mw; for (let u = 0; u < W; u++) if (A[(v * W + u) * 4 + 3] > 60) m[r + Math.min(mw - 1, Math.floor((ox + u * t.b[2] / W) * vx))] = 1; } } }); });
    bilder = B; S = { fps: D.fps, bg: D.bg, sz: D.sz, ton: D.ton.map(x => ({ n: x.n })), fr, txt: D.txt, font: D.font }; pads(); start(); requestAnimationFrame(tick);
  }).catch(e => bad({ s: String(e.message || e), art: null, zeile: 0 }));
}

/* Setzt einen Text aus den mitgegebenen Buchstaben. Läuft im Worker für die Maße und in der Seite fürs Zeichnen. F Schrift: g { Zeichen: [Breite, Form, Umriss x0 y0 x1 y1] }, k Abstände einzelner Paare, a Oberlänge, alles in Tausendsteln der Schriftgröße. f Feld: w Breite für den Umbruch oder 0, x0, y0 Lage, al Ausrichtung, l Zeilenabstand, tr Laufweite, h Breite der Zeichen, v Versatz */
function skSatz(F, f, text, size) {
  const k = size / 1000, L = [], adv = c => (F.g[c] ? F.g[c][0] : 600) * k * f.h, paar = (a, b) => b === undefined ? 0 : (F.k[a + b] || 0) * k * f.h + f.tr * k, breit = A => A.reduce((s, c, i) => s + adv(c) + paar(c, A[i + 1]), 0);
  for (const z of (f.c1 ? text.toUpperCase() : text).replace(/\t/g, ' ').split('\n')) {
    let A = [...z]; if (!f.w) { L.push(A); continue; } for (;;) { let x = 0, br = -1, i = 0; for (; i < A.length; i++) { if (A[i] !== ' ' && i && x + adv(A[i]) > f.w + .01) break; x += adv(A[i]) + paar(A[i], A[i + 1]); if (A[i] === ' ' || A[i] === '-') br = i + 1; } if (i >= A.length) { L.push(A); break; } const e = br > 0 ? br : i, R = A.slice(0, e); while (R.length && R[R.length - 1] === ' ') R.pop(); L.push(R); A = A.slice(e); }
  }
  const g = []; let x0 = 1 / 0, x1 = -1 / 0, i0 = 1 / 0, j0 = 1 / 0, i1 = -1 / 0, j1 = -1 / 0; const y0 = f.y0 + (f.w ? F.a * k : 0);
  L.forEach((A, n) => { const w = breit(A), y = y0 + n * f.l * size - f.v; let x = f.x0 + (f.al === 'c' ? (f.w - w) / 2 : f.al === 'r' ? f.w - w : 0); x0 = Math.min(x0, x); x1 = Math.max(x1, x + w); A.forEach((c, i) => { if (c !== ' ') { g.push([c, x, y]); const e = F.g[c]; if (e && e.length > 2) { i0 = Math.min(i0, x + e[2] * k * f.h); j0 = Math.min(j0, y + e[3] * k); i1 = Math.max(i1, x + e[4] * k * f.h); j1 = Math.max(j1, y + e[5] * k); } } x += adv(c) + paar(c, A[i + 1]); }); });
  return { g, b: text ? [x0, y0 - F.a * k - f.v, Math.max(1, x1 - x0), (L.length - 1) * f.l * size + (F.a + F.d) * k] : null, i: i1 > i0 ? [i0, j0, i1 - i0, j1 - j0] : null };
}

/* Fertige Klänge, aus Schwingungen gerechnet. Gibt die Quellen zurück, die letzte zu Ende gehende zuerst */
function skKlang(C, out, name, r, t) {
  const S = [], o = (f, a, d, v, typ, f2) => { const q = C.createOscillator(), g = C.createGain(); q.type = typ; q.frequency.setValueAtTime(f * r, t + a); if (f2) q.frequency.exponentialRampToValueAtTime(f2 * r, t + a + d); g.gain.setValueAtTime(.0001, t + a); g.gain.exponentialRampToValueAtTime(v, t + a + .008); g.gain.exponentialRampToValueAtTime(.0001, t + a + d); q.connect(g); g.connect(out); q.start(t + a); q.stop(t + a + d + .02); S.unshift(q); };
  const n = (d, v, von, bis) => { const L = Math.ceil(C.sampleRate * d), B = C.createBuffer(1, L, C.sampleRate), A = B.getChannelData(0), q = C.createBufferSource(), f = C.createBiquadFilter(), g = C.createGain(); for (let i = 0; i < L; i++) A[i] = Math.random() * 2 - 1; q.buffer = B; f.type = 'lowpass'; f.frequency.setValueAtTime(von * r, t); f.frequency.exponentialRampToValueAtTime(bis * r, t + d); g.gain.setValueAtTime(v, t); g.gain.exponentialRampToValueAtTime(.0001, t + d); q.connect(f); f.connect(g); g.connect(out); q.start(t); q.stop(t + d); S.unshift(q); };
  if (name === 'coin') { o(988, 0, .09, .22, 'square'); o(1319, .08, .34, .22, 'square'); } else if (name === 'jump') o(260, 0, .22, .3, 'triangle', 760); else if (name === 'hit') { o(220, 0, .16, .3, 'sawtooth', 70); n(.18, .45, 2400, 400); } else if (name === 'boom') { o(110, 0, .5, .5, 'sine', 35); n(.8, .8, 1400, 60); } else if (name === 'click') o(1400, 0, .04, .25, 'sine', 900);
  else if (name === 'win') [523, 659, 784, 1047].forEach((f, i) => o(f, i * .11, i === 3 ? .5 : .16, .25, 'triangle')); else if (name === 'lose') [440, 370, 311, 220].forEach((f, i) => o(f, i * .17, i === 3 ? .6 : .2, .25, 'triangle')); else if (name === 'tune') { /* vier Takte, die nahtlos wieder von vorn beginnen */
    const s = .24, M = [72, 0, 76, 79, 0, 76, 72, 0, 74, 0, 77, 81, 0, 77, 74, 0, 71, 0, 74, 79, 0, 74, 71, 0, 72, 76, 79, 76, 72, 0, 67, 0], K = [48, 55, 50, 57, 43, 55, 48, 52], h = m => 440 * 2 ** ((m - 69) / 12); K.forEach((m, i) => o(h(m), i * 4 * s, s * 3.4, .16, 'triangle')); M.forEach((m, i) => { if (m) o(h(m), i * s, s * .92, .1, 'square'); });
  } else o(1500, 0, .2, .2, 'sawtooth', 180); return S;
}

/* ---------- In YugoArt ---------- */
/* Fertige Bilder bleiben gemerkt, solange sich an der Zeichnung nichts ändert. Dann startet „Spiel testen“ sofort */
let skMem = null; const skMap = new Map();
const skOpt = S => { const o = { ...S.o, was: 'einzeln', lay: 'eng', k: 100 * S.s.r, gap: 2, ex: 1, pot: false, max: 4096 }; return { ...S, o }; };
/* Figuren einer Seite im Spiel. Eine bewegte Figur gehört nur auf die Seite, auf der sie gerade steht, auch wenn alte Schlüsselbilder anderswo liegen */
const skFigs = (S, pg) => boFigs(S, [], pg).filter(f => { const it = f.its[0]; if (!it.an) return true; const b = visBounds(it) || bounds(it); return !b || hits(b, pg) || !doc.pages.some(p => hits(b, p)); });
/* Zerrissene Figuren heilen: früher wanderte beim Verschieben nur ein Schlüsselbild mit, die übrigen blieben am alten Ort. Erkennbar daran, dass höchstens drei Schlüsselbilder weit weg vom geschlossenen Rest liegen. Alle kommen dorthin, wo die Figur gerade zu sehen ist. Antwort: Namen der geheilten Figuren */
function skHeilen(S) {
  const r = []; for (const it of doc.layers.flatMap(l => l.items)) {
    if (!it.an || it.an.p || it.an.k.length < 4 || !boClips(S, it).length) continue; const b = bounds(it); if (!b) continue; const K = it.an.k, M = K.map(k => anMid(k.s)), nah = (p, q) => Math.abs(p.x - q.x) < b.w && Math.abs(p.y - q.y) < b.h, N = M.map(p => M.filter(q => nah(p, q)).length), kern = M[N.indexOf(Math.max(...N))], rest = M.map(p => nah(p, kern)), weg = rest.filter(q => !q).length; if (!weg || weg > 3 || weg > K.length * .4) continue;
    const t = anT(), da = { x: b.x + b.w / 2, y: b.y + b.h / 2 }, jetzt = nah(da, kern), bei = t => M[K.reduce((a, k, i) => rest[i] && (a < 0 || Math.abs(k.t - t) < Math.abs(K[a].t - t)) ? i : a, -1)], n0 = bei(t), dx = jetzt ? 0 : da.x - n0.x, dy = jetzt ? 0 : da.y - n0.y;
    K.forEach((k, i) => { const z = rest[i] ? null : bei(k.t); xf(k.s, z ? mT(z.x + dx - M[i].x, z.y + dy - M[i].y) : mT(dx, dy)); }); r.push(ebName(it));
  } if (r.length) { ANM.seg = new WeakMap(); anApply(anT()); anRebase(); commit(); } return r;
}
/* Beschreibung aller Szenen und ihre Bilder. Jede Seite wird für sich gezeichnet und gepackt. null: abgebrochen */
async function skDaten(S, say = () => true) {
  const Q = skOpt(S), D0 = JSON.parse(ser()); delete D0.spiel; if (D0.anim) { delete D0.anim.t; delete D0.anim.snd; } const key = JSON.stringify([D0, Q.clips, Q.aus, Q.o]); let D = skMem?.key === key ? skMem.D : null; if (!D) {
    const k = S.s.r, n = v => +(v / k).toFixed(3), fr = [], img = [], sz = [], txt = [], P0 = doc.pages, fps = Q.o.fps; for (const [pi, pg] of P0.entries()) {
      const F = skFigs(Q, pg).filter(f => !Q.aus.includes(f.id)), gr = new Map(), von = new Map(F.map(f => [f.id, f.its[0]])), hier = new Set(F.map(f => f.id)), Qp = { ...Q, aus: [...Q.aus, ...boFigs(Q, [], pg).map(f => f.id).filter(id => !hier.has(id))] }, R = await boRender(Qp, p => say((pi + p) / P0.length), skMap, { seite: pg, gross: gr }); if (!R) return null;
      const P1 = boPack(R, Q.o), s0 = img.length, at = new Map(), nr = f => { if (f.leer) return -1; const q = [f.s, f.x, f.y, f.w, f.h, f.ox - f.px, f.oy - f.py].join(); let i = at.get(q); if (i === undefined) { at.set(q, i = fr.length); fr.push({ s: f.s + s0, r: [f.x, f.y, f.w, f.h], b: [n(f.ox - f.px), n(f.oy - f.py), n(f.w), n(f.h)] }); } return i; };
      const nam = skNamen(F), figs = R.figs.map(f => { const C = boClips(Q, von.get(f.id)); return { ...nam.get(f.id), x: n(f.x), y: n(f.y), c: P1.G.filter(g => g.f === f).map((g, i) => ({ n: g.one ? [''] : [...new Set([C[i]?.n || g.c.name, g.c.name])], l: !!g.c.loop, f: P1.fr.filter(q => q.g === g).map(nr) })) }; });
      /* Was größer ist als ein Bogen, etwa der Boden einer langen Welt, kommt in Kacheln */
      img.push(...P1.sheets.map(c => c.toDataURL('image/png'))); const ord = new Map(F.map((f, i) => [f.id, i])), nr1 = new Map(R.figs.map((f, i) => [figs[i], ord.get(f.id)])); for (const [id, b] of gr) { const X = b.x + b.pv[0], Y = b.y + b.pv[1], K1 = b.teile.map(t => { img.push(t.c.toDataURL('image/png')); return { s: img.length - 1, r: [0, 0, t.w, t.h], b: [n(t.x - X), n(t.y - Y), n(t.w), n(t.h)] }; }), g = { ...nam.get(id), x: n(b.ox + X), y: n(b.oy + Y), c: [{ n: [''], l: false, f: [fr.length] }] }; fr.push({ b: [n(b.x - X), n(b.y - Y), n(b.w), n(b.h)], k: K1 }); figs.push(g); nr1.set(g, ord.get(id)); } figs.sort((a, b) => nr1.get(a) - nr1.get(b));
      for (const g of figs) { const it = F[nr1.get(g)].its; if (it.length === 1 && it[0].type === 'text') { g.t = txt.length; txt.push(skFeld(it[0], pg, g)); } }
      sz.push({ n: pg.name || `Seite ${pi + 1}`, W: n(R.W), H: n(R.H), figs });
    } D = { fps, bg: '#ffffff', sz, fr, img, txt }; skMem = { key, D };
  } return { ...D, ...await skSchrift(D.txt, skCode(S).t), id: S.s.id, ton: await skTon(S) };
}
/* Textfeld fürs Spiel: Maße, Farben und Lage. m führt von den Koordinaten des Textes zum Bezugspunkt der Figur */
function skFeld(it, pg, g) {
  const H = headOf(it) || it, kb = boKb(), R = spansOf(H)[0]?.o || {}, o = { font: H.font, style: H.style, size: H.size, track: H.track || 0, hs: H.hs || 100, shift: H.shift || 0, caps: H.caps, ...R }, PP = paraProps(H, 0), q = 5, z5 = v => +(+v).toFixed(q), sc = mScale(it.m) || 1, B = it.area ? subsBounds(it.area) : null; let w = B ? B.w : it.w || 0, x0 = B ? B.x : 0, y0 = B ? B.y : 0; if (it.path) { const b = subsBounds([it.path]); w = 0; x0 = PP.align === 'c' ? b.x + b.w / 2 : PP.align === 'r' ? b.x + b.w : b.x; y0 = b.y + b.h / 2; }
  const rgba = (c, a = 1) => { const v = parseInt(String(c || '#000000').slice(1, 7), 16) || 0; return a >= 1 ? c : `rgba(${v >> 16},${v >> 8 & 255},${v & 255},${n3(a)})`; }, p = partAttrs(H, o.color).filter(a => a.on).map(a => { const lin = a.stops && ['linear', 'log', 'radial'].includes(a.t), c = a.color || a.stops?.[0]?.c || '#000000'; return a.k === 'stroke' ? { k: 's', c, a: a.alpha ?? 1, w: z5((a.width || 1) / sc), j: a.join || 'miter', m: a.miter || 4 } : { k: 'f', c, a: lin ? 1 : a.alpha ?? 1, ...(lin && a.g ? { g: a.g, r: a.t === 'radial' ? 1 : 0, s: stopsOf(a).map(s => [n3(s.o), rgba(s.c, s.a)]) } : {}) }; });
  const x = (it.fx || []).filter(f => !f.off && (f.t === 'shadow' || f.t === 'glow')).map(f => ({ c: rgba(f.color, (f.alpha ?? 100) / 100), b: f.t === 'glow' ? f.blur + f.size * 2 : f.blur, x: f.t === 'glow' ? 0 : f.dx, y: f.t === 'glow' ? 0 : f.dy })).map(f => { const m = inv(it.m), a = ap(m, f.x, f.y), b = ap(m, 0, 0); return { c: f.c, b: z5(f.b / sc), x: z5(a.x - b.x), y: z5(a.y - b.y) }; });
  const M = mul(mT(-g.x, -g.y), mul(mS(kb, kb), mul(mT(-pg.x, -pg.y), it.m))); return { s: H.text, z: +(o.size * sc * kb).toFixed(2), g: o.size, m: M.map(z5), sf: [o.font, o.style], w: z5(w), x0: z5(x0), y0: z5(y0), al: PP.align === 'c' || PP.align === 'r' ? PP.align : 'l', l: PP.lead || 1.2, tr: o.track, h: o.hs / 100, v: o.shift, c1: o.caps ? 1 : 0, o: it.op ?? 1, p, x, c: p.find(a => a.k === 'f')?.c || '#000000' };
}
/* Buchstabenformen für Textfelder, die das Skript ändern könnte. Mit dabei sind lateinische und kyrillische Buchstaben, Ziffern, Zeichen und alles, was im Skript oder in den Feldern steht */
const SKZEI = [[32, 126], [160, 383], [0x400, 0x45f], [0x2010, 0x2026], [0x20ac, 0x20ac], [0x2190, 0x2193]].flatMap(([a, b]) => Array.from({ length: b - a + 1 }, (_, i) => String.fromCharCode(a + i))), skForm = new Map();
async function skSchrift(txt, code) {
  const T1 = txt.map(t => ({ ...t, f: -1 })), font = []; for (const t of T1) delete t.sf; if (!txt.length || !/inhalt|content|schriftgr|size|farbe|color/.test(code)) return { txt: T1, font }; const nr = new Map(), mehr = [...new Set(code + txt.map(t => t.s + t.s.toUpperCase()).join(''))].filter(c => c > '~' && !SKZEI.includes(c)).slice(0, 2000);
  for (const [i, t] of txt.entries()) {
    const key = t.sf.join('|'); if (!nr.has(key)) {
      const f = await loadFont(...t.sf); if (!f) continue; const mk1 = key + mehr.join(''); let F = skForm.get(mk1); if (!F || F.f !== f) {
        const u = 1000 / f.unitsPerEm, r = Math.round, g = {}, k = {}, G = new Map(); for (const c of [...SKZEI, ...mehr]) { const q = f.charToGlyph(c); if (!q?.index) continue; const S1 = glyphSubs(f, q), b = S1.length && subsBounds(S1); G.set(c, q); g[c] = [r(q.advanceWidth * u), S1.length ? toD(S1).replace(/-?\d*\.\d+/g, v => r(+v * 10) / 10) : '', ...(b ? [r(b.x), r(b.y), r(b.x + b.w), r(b.y + b.h)] : [])]; }
        const eng = [...G].filter(([c]) => c < '\u0180' && /[\p{L}\p{N}\p{P} ]/u.test(c)); for (const [a, p] of eng) for (const [b, q] of eng) { const v = r(kern(f, p, q) * u); if (v) k[a + b] = v; } F = { f, d: { g, k, a: r(f.ascender * u), d: r(-f.descender * u) } }; if (skForm.size > 12) skForm.clear(); skForm.set(mk1, F);
      } nr.set(key, font.length); font.push(F.d);
    } T1[i].f = nr.get(key);
  } return { txt: T1, font };
}
/* Name eines Tons ohne Dateiendung */
const skTonName = n => String(n).replace(TOAC, '').trim() || 'Ton', skTonAlle = S => { const da = new Set(), L = []; for (const x of [...S.s.snd.map(x => ({ ...x, eig: 1 })), ...toList()]) { const n = skTonName(x.n), k = n.toLowerCase(); if (!assets[x.a] || da.has(k)) continue; da.add(k); L.push({ n, x }); } return L; };
/* Töne für das Spiel. Aus der Zeitleiste kommt nur mit, was im Skript vorkommt. Zugeschnittenes bleibt die Datei, Klang, Tempo und Verlauf werden vorher eingerechnet */
async function skTon(S) {
  const code = skCode(S).t, t = code.toLowerCase(), frei = /(?<![\p{L}\p{N}_$])(ton|sound)\s*\(\s*[^'"\s]/u.test(code), R = []; for (const { n, x } of skTonAlle(S)) {
    if (!x.eig && !frei && !t.includes(n.toLowerCase())) continue; let B; try { B = await toBuf(x.a); } catch { throw new Error(`Der Ton „${n}“ lässt sich nicht lesen`); } const r = { n: [...new Set([n, x.n])], u: assets[x.a], d: B.duration, o: 0, e: 0, v: 1 }; if (!x.eig) {
      const { a, b } = toSeg(x, B); if (toRoh(x) && !toLean(x.fx) && !toKurve(x.hk).length && !x.fi && !x.fo) { r.o = a; r.e = b; r.v = toVol(x); r.d = b - a; }
      else { await toFertig(x); const d = (b - a) / toTs(x), y = { ...clone(x), s: 0, l: false, mu: false }; const C = new (window.OfflineAudioContext || window.webkitOfflineAudioContext)(2, Math.max(1, Math.ceil(d * 44100)), 44100); toPlan(C, { anim: { d, snd: [y] } }, 0, 0); const E = await new Promise((ok, no) => { C.oncomplete = e => ok(e.renderedBuffer); const p = C.startRendering(); p?.catch?.(no); }); r.u = await readAs(skWav(E), 'DataURL'); r.d = d; }
    } R.push(r);
  } return R;
}
/* Unkomprimierter Ton mit 16 Bit. Sind beide Spuren gleich, genügt eine */
function skWav(B) {
  const a = B.getChannelData(0), b = B.numberOfChannels > 1 ? B.getChannelData(1) : a, mono = a === b || a.every((v, i) => Math.abs(v - b[i]) < 1e-5), c = mono ? 1 : 2, n = a.length, D1 = new DataView(new ArrayBuffer(44 + n * c * 2)), s = (o, t) => [...t].forEach((q, i) => D1.setUint8(o + i, q.charCodeAt(0))), sr = B.sampleRate; s(0, 'RIFF'); D1.setUint32(4, 36 + n * c * 2, true); s(8, 'WAVEfmt '); D1.setUint32(16, 16, true); D1.setUint16(20, 1, true); D1.setUint16(22, c, true); D1.setUint32(24, sr, true); D1.setUint32(28, sr * c * 2, true); D1.setUint16(32, c * 2, true); D1.setUint16(34, 16, true); s(36, 'data'); D1.setUint32(40, n * c * 2, true);
  const w = (o, v) => D1.setInt16(o, Math.round(clamp(v, -1, 1) * 32767), true); for (let i = 0, o = 44; i < n; i++) { w(o, a[i]); o += 2; if (!mono) { w(o, b[i]); o += 2; } } return new Blob([D1.buffer], { type: 'audio/wav' });
}
const skJs = v => JSON.stringify(v).replace(/</g, '\\u003c').replace(/\u2028/g, '\\u2028').replace(/\u2029/g, '\\u2029');
const SKCSP = "default-src 'none'; img-src data:; script-src 'unsafe-inline' blob:; style-src 'unsafe-inline'; worker-src blob:; connect-src 'none'; base-uri 'none'; form-action 'none'";
/* Das ganze Spiel als eine Seite. Dieselbe Seite läuft beim Testen im Fenster und später allein im Browser */
const skHtml = (D, code, titel) => `<!DOCTYPE html>
<html lang="${{ sr: 'sr-Latn', sc: 'sr-Cyrl' }[LANG] || LANG}"><head><meta charset="utf-8"><meta http-equiv="Content-Security-Policy" content="${SKCSP}"><meta name="viewport" content="width=device-width,initial-scale=1,viewport-fit=cover"><meta name="mobile-web-app-capable" content="yes"><meta name="apple-mobile-web-app-capable" content="yes"><meta name="apple-mobile-web-app-status-bar-style" content="black"><meta name="apple-mobile-web-app-title" content="${esc(titel)}"><meta name="theme-color" content="#17181b"><title>${esc(titel)}</title>
<style>html,body{margin:0;height:100%;overflow:hidden;background:#17181b;overscroll-behavior:none}canvas{position:fixed;inset:0;width:100%;height:100%;touch-action:none;outline:none;-webkit-user-select:none;user-select:none}nav{position:fixed;left:0;top:0;width:0;height:0;padding:env(safe-area-inset-top,0) env(safe-area-inset-right,0) env(safe-area-inset-bottom,0) env(safe-area-inset-left,0);--g:58px}nav div{position:fixed;display:flex;gap:8px;touch-action:none}nav .l{left:calc(12px + env(safe-area-inset-left,0px))}nav .r{right:calc(12px + env(safe-area-inset-right,0px));flex-wrap:wrap-reverse;justify-content:flex-end}.hoch div{bottom:calc(14px + env(safe-area-inset-bottom,0px))}.hoch .r{max-width:calc(var(--g)*2 + 8px)}.quer div{bottom:calc(20px + env(safe-area-inset-bottom,0px))}.quer .r{flex-direction:column-reverse;flex-wrap:nowrap}nav .kreuz{display:grid;gap:2px;grid-template:repeat(3,var(--g))/repeat(3,var(--g))}.kreuz [data-k=hoch]{grid-area:1/2}.kreuz [data-k=links]{grid-area:2/1}.kreuz [data-k=rechts]{grid-area:2/3}.kreuz [data-k=runter]{grid-area:3/2}nav button{width:var(--g);height:var(--g);padding:0;border:1px solid #fff9;border-radius:50%;background:#fff2;color:#fff;font:calc(var(--g)*.38) system-ui,sans-serif;touch-action:none;-webkit-user-select:none;user-select:none;-webkit-touch-callout:none;-webkit-tap-highlight-color:transparent}nav button.an{background:#fffc;color:#000}nav .voll{position:fixed;right:calc(8px + env(safe-area-inset-right,0px));top:calc(8px + env(safe-area-inset-top,0px));width:44px;height:44px;border-radius:10px;font-size:22px;touch-action:manipulation}#dreh{position:fixed;left:calc(12px + env(safe-area-inset-left,0px));top:calc(14px + env(safe-area-inset-top,0px));margin:0;padding:8px 14px;border-radius:18px;background:#fff;color:#17181b;font:15px system-ui,sans-serif;text-align:center;width:max-content;max-width:calc(100vw - 110px);opacity:0;transition:opacity .4s;pointer-events:none}#dreh.an{opacity:1}</style></head>
<body><canvas tabindex="0" aria-label="${esc(titel)}"></canvas><nav data-voll="${esc(spT('Vollbild'))}"></nav><p id="dreh">${esc(spT('Quer gehalten ist das Spiel größer'))}</p>
<script>
(${skSeite})(${skJs(D)}, ${skJs(String(skGast))}, ${skJs(code)}, ${skKlang}, ${skSatz});
<\/script></body></html>
`;
