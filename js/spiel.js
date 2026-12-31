'use strict';
/* Skripte und Spiele: aus der Zeichnung wird eine einzige HTML5-Seite, in der ein JavaScript die Figuren steuert.
   doc.spiel.s = { t: Skript, r: 1 oder 2 Schärfe der Bilder }
   Drei Teile, jeder für sich:
     skGast   läuft im Worker: Befehle, Figuren, Bewegungen, Berührungen. Nur hier läuft das fremde Skript
     skSeite  läuft in der Seite des Spiels: zeichnet auf ein Canvas, reicht Tasten, Maus und Finger weiter
     skBau    läuft in YugoArt: Bilder aus js/bilderbogen.js holen und alles in eine Datei schreiben
   Das Skript erreicht weder die Seite noch das Netz (Worker und CSP). Hängt es, wird der Worker beendet */
const skCheck = s => ({ t: typeof s?.t === 'string' ? s.t.slice(0, 300000) : '', r: s?.r === 1 ? 1 : 2 });

/* ---------- Im Worker ---------- */
function skGast(skript) {
  const S = self, send = S.postMessage.bind(S), listen = S.addEventListener.bind(S), STEP = 1 / 60;
  for (const k of ['fetch', 'XMLHttpRequest', 'WebSocket', 'WebSocketStream', 'EventSource', 'WebTransport', 'importScripts', 'indexedDB', 'caches', 'BroadcastChannel', 'Worker', 'postMessage', 'close']) try { Object.defineProperty(S, k, { value: undefined, configurable: true, writable: true }); } catch (e) { }
  let D = null, L = [], hit = new Set(), clock = 0, dead = false, nlog = 0, tasks = [], frameF = [], keyF = [], clickF = [], used = new Set(), over = null; const down = new Set();
  const str = v => { if (typeof v === 'string') return v; if (v instanceof Fig) return v.name; if (v instanceof Error) return String(v); try { const j = JSON.stringify(v); return j === undefined ? String(v) : j; } catch (e) { return String(v); } };
  const log = (...a) => { if (nlog++ < 60) send({ t: 'log', s: a.map(str).join(' ').slice(0, 2000) }); };
  const fail = e => { if (dead) return; dead = true; send({ t: 'fehler', s: String(e && e.message || e).slice(0, 600), stack: String(e && e.stack || '').slice(0, 4000), art: e && e.art || null }); };
  const err = (...art) => Object.assign(new Error(art.join(' ')), { art });
  const call = (f, ...a) => { if (dead) return; try { const r = f(...a); if (r && typeof r.then === 'function') r.then(null, fail); } catch (e) { fail(e); } };
  const fn = f => { if (typeof f !== 'function') throw err('funktion'); return f; }, num = (v, d = 0) => typeof v === 'number' && isFinite(v) ? v : d;
  const norm = s => String(s).toLowerCase().trim();
  /* Tasten: deutsche, englische und HTML5-Namen */
  const KEYS = {}; for (const [k, ...n] of [['rechts', 'right', 'arrowright'], ['links', 'left', 'arrowleft'], ['hoch', 'oben', 'up', 'arrowup'], ['runter', 'unten', 'down', 'arrowdown'], ['leer', 'leertaste', 'space', ' ', 'spacebar'], ['enter', 'eingabe', 'return'], ['escape', 'esc'], ['umschalt', 'shift'], ['strg', 'ctrl', 'control'], ['alt'], ['tab', 'tabulator'], ['rück', 'zurück', 'backspace'], ['entf', 'delete']]) for (const q of [k, ...n]) KEYS[q] = k;
  const key = n => { const s = String(n).toLowerCase(), k = KEYS[s] || KEYS[s.trim()] || ([...s].length === 1 ? s : ''); if (!k) throw err('taste', String(n)); if (!used.has(k)) { used.add(k); send({ t: 'tasten', l: [...used] }); } return k; };

  class Base {
    constructor(name, x, y) { this.name = name; this.x = x; this.y = y; this.rotation = 0; this.scale = 1; this.flipped = false; this.alpha = 1; this.visible = true; hide(this, { _dead: false, _click: [], _each: [], _jump: null, _go: null }); }
    get airborne() { return !!this._jump; }
    get outside() { const b = this._aabb(); return !b || b[2] < 0 || b[3] < 0 || b[0] > D.W || b[1] > D.H; }
    get width() { const b = this._box(); return b ? b[2] * Math.abs(this.scale) : 0; }
    get height() { const b = this._box(); return b ? b[3] * Math.abs(this.scale) : 0; }
    _mat() { const r = num(this.rotation) * Math.PI / 180, s = num(this.scale, 1), c = Math.cos(r), n = Math.sin(r), f = this.flipped ? -s : s; return [c * f, n * f, -n * s, c * s, num(this.x), num(this.y)]; }
    _aabb() { const b = this._box(); if (!b) return null; const m = this._mat(); let x0 = 1 / 0, y0 = 1 / 0, x1 = -1 / 0, y1 = -1 / 0; for (const [x, y] of [[b[0], b[1]], [b[0] + b[2], b[1]], [b[0], b[1] + b[3]], [b[0] + b[2], b[1] + b[3]]]) { const X = m[0] * x + m[2] * y + m[4], Y = m[1] * x + m[3] * y + m[5]; x0 = Math.min(x0, X); x1 = Math.max(x1, X); y0 = Math.min(y0, Y); y1 = Math.max(y1, Y); } return [x0, y0, x1, y1]; }
    _test() { const m = this._mat(), d = m[0] * m[3] - m[1] * m[2]; if (Math.abs(d) < 1e-9) return () => false; return (x, y) => { const X = x - m[4], Y = y - m[5]; return this._in((m[3] * X - m[2] * Y) / d, (m[0] * Y - m[1] * X) / d); }; }
    contains(x, y) { return !this._dead && !!this._box() && this._test()(x, y); }
    /* Berührung nach dem gezeichneten Umriss, nicht nach dem Rechteck darum */
    touches(o) {
      if (typeof o === 'string') return sprites(o).some(q => q !== this && this.touches(q)); if (Array.isArray(o)) return o.some(q => this.touches(q)); if (o && !(o instanceof Base) && typeof o.x === 'number') return this.contains(o.x, o.y); if (!(o instanceof Base)) throw err('beruehrt'); if (o === this || this._dead || o._dead || !this.visible || !o.visible) return false;
      const a = this._aabb(), b = o._aabb(); if (!a || !b) return false; const x0 = Math.max(a[0], b[0]), y0 = Math.max(a[1], b[1]), x1 = Math.min(a[2], b[2]), y1 = Math.min(a[3], b[3]), w = x1 - x0, h = y1 - y0; if (!(w > 0 && h > 0)) return false;
      const nx = Math.min(80, Math.ceil(w / 2)), ny = Math.min(80, Math.ceil(h / 2)), f = this._test(), g = o._test(); for (let j = 0; j < ny; j++) for (let i = 0; i < nx; i++) { const x = x0 + (i + .5) / nx * w, y = y0 + (j + .5) / ny * h; if (f(x, y) && g(x, y)) return true; } return false;
    }
    distance(o) { return Math.hypot(num(o.x) - this.x, num(o.y) - this.y); }
    jump(h = 120, sec = .7) { if (this._jump) return false; this._jump = { t: 0, T: Math.max(.05, num(sec, .7)), h: num(h, 120), u: 0 }; return true; }
    moveTo(x, y, sec = 1) { if (this._go) this._go.ok(); return new Promise(ok => { this._go = { a: this.x, b: this.y, x: num(x, this.x), y: num(y, this.y), t: 0, T: Math.max(.001, num(sec, 1)), ok }; }); }
    keepOnStage() { const b = this._aabb(); if (!b) return this; if (b[2] - b[0] <= D.W) { if (b[0] < 0) this.x -= b[0]; else if (b[2] > D.W) this.x -= b[2] - D.W; } if (b[3] - b[1] <= D.H) { if (b[1] < 0) this.y -= b[1]; else if (b[3] > D.H) this.y -= b[3] - D.H; } return this; }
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
  const hide = (o, P) => { for (const k in P) Object.defineProperty(o, k, { value: P[k], writable: true, enumerable: false, configurable: true }); };
  class Fig extends Base {
    constructor(d) { super(d.n[0], d.x, d.y); hide(this, { _d: d, _c: d.c[0], _t: 0, _run: true, _end: false, _sp: 1, _loop: d.c[0].l, _p: null, _ok: null }); }
    get clip() { return this._c.n[0]; } get clips() { return this._d.c.map(c => c.n[0]).filter(Boolean); }
    get frame() { const n = this._c.f.length, i = Math.floor(this._t * D.fps + 1e-6); return (this._loop ? i % n : Math.min(i, n - 1)) + 1; } set frame(v) { const n = this._c.f.length; this._t = Math.max(0, Math.min(n - 1, Math.round(num(v, 1)) - 1)) / D.fps; }
    get frames() { return this._c.f.length; } get playing() { return this._run && !this._end; }
    get speed() { return this._sp; } set speed(v) { this._sp = Math.max(0, num(v, 1)); }
    play(name, o) {
      if (name === undefined) { this._run = true; if (this._end) { this._end = false; this._t = 0; } return this._p || Promise.resolve(); } const k = norm(name), c = this._d.c.find(c => c.n.some(q => q && norm(q) === k)); if (!c) throw err('bewegung', String(name), this.name, this.clips.join(', '));
      if (o && o.speed !== undefined) this.speed = o.speed; if (o && o.tempo !== undefined) this.speed = o.tempo; const lp = o && (o.loop ?? o.schleife); if (c === this._c && this._run && !this._end && this._p) return this._p; if (this._ok) this._ok(); this._c = c; this._loop = lp ?? c.l; this._t = 0; this._run = true; this._end = false; return this._p = new Promise(ok => { this._ok = ok; });
    }
    stop() { this._run = false; return this; }
    _fr() { return D.fr[this._c.f[this.frame - 1]] || null; } _box() { const f = this._fr(); return f && f.b; }
    _in(x, y) { const f = this._fr(), b = f && f.b; if (!b) return false; const u = (x - b[0]) / b[2], v = (y - b[1]) / b[3]; if (u < 0 || v < 0 || u >= 1 || v >= 1) return false; const m = f.m; return !m || !!m[2][Math.floor(v * m[1]) * m[0] + Math.floor(u * m[0])]; }
    _new() { const c = new Fig(this._d); c._c = this._c; c._t = this._t; c._run = this._run; c._sp = this._sp; c._loop = this._loop; c._end = this._end; return c; }
    _step() { if (this._run && !this._end) { this._t += STEP * this._sp; const T = this._c.f.length / D.fps; if (this._t >= T - 1e-6) { if (this._loop) this._t %= T; else this._end = true; const f = this._ok; if (f && !this._loop) { this._ok = null; f(); } } } super._step(); }
    _draw() { const i = this._c.f[this.frame - 1]; return i < 0 ? null : [i, ...this._mat(), num(this.alpha, 1)]; }
  }
  class Text extends Base {
    constructor(s, x, y, o = {}) { super('Text', num(x), num(y)); this.content = s; this.size = num(o.size ?? o.größe ?? o.groesse, 32); this.color = String(o.color ?? o.farbe ?? '#000'); this.align = o.align ?? o.ausrichtung ?? 'left'; this.bold = !!(o.bold ?? o.fett); }
    _al() { return { rechts: 'right', right: 'right', mitte: 'center', center: 'center' }[norm(this.align)] || 'left'; }
    _box() { const z = String(this.content).split('\n'), s = num(this.size, 32), w = Math.max(1, ...z.map(q => [...q].length)) * s * .56, a = this._al(); return [a === 'left' ? 0 : a === 'right' ? -w : -w / 2, 0, w, z.length * s * 1.2]; }
    _in(x, y) { const b = this._box(); return x >= b[0] && y >= b[1] && x < b[0] + b[2] && y < b[1] + b[3]; }
    _new() { return new Text(this.content, this.x, this.y); }
    _draw() { return ['t', ...this._mat(), num(this.alpha, 1), String(this.content).slice(0, 5000), num(this.size, 32), String(this.color), this._al(), !!this.bold]; }
  }
  /* Deutsche Namen neben den englischen, mit und ohne Umlaut */
  const alias = (o, T) => { for (const [en, ...de] of T) for (const n of de) Object.defineProperty(o, n, typeof Object.getOwnPropertyDescriptor(o, en)?.value === 'function' ? { value: o[en], configurable: true, writable: true } : { get() { return this[en]; }, set(v) { this[en] = v; }, configurable: true }); };
  alias(Base.prototype, [['airborne', 'inDerLuft'], ['outside', 'ausserhalb', 'außerhalb'], ['width', 'breite'], ['height', 'hoehe', 'höhe'], ['rotation', 'drehung'], ['scale', 'groesse', 'größe'], ['flipped', 'gespiegelt'], ['alpha', 'deckkraft'], ['visible', 'sichtbar'], ['contains', 'enthaelt', 'enthält'], ['touches', 'beruehrt', 'berührt'], ['distance', 'abstand'], ['jump', 'springe'], ['moveTo', 'geheZu'], ['keepOnStage', 'bleibImBild'], ['toFront', 'nachVorn'], ['toBack', 'nachHinten'], ['remove', 'loesche', 'lösche'], ['onClick', 'beiKlick'], ['onFrame', 'jedesBild'], ['copy', 'kopie']]);
  alias(Fig.prototype, [['clip', 'bewegung'], ['clips', 'bewegungen'], ['frame', 'bild'], ['frames', 'bilder'], ['playing', 'laeuft', 'läuft'], ['speed', 'tempo'], ['play', 'spiele'], ['stop', 'halt']]);
  alias(Text.prototype, [['content', 'inhalt'], ['size', 'schriftgroesse', 'schriftgröße'], ['color', 'farbe'], ['align', 'ausrichtung'], ['bold', 'fett']]);

  const is = (f, k) => f instanceof Fig && f._d.n.some(q => norm(q) === k);
  const sprites = n => n === undefined ? L.filter(f => f instanceof Fig) : (known(n), L.filter(f => is(f, norm(n)))), known = n => { const k = norm(n); if (!D.figs.some(d => d.n.some(q => norm(q) === k))) throw err('figur', String(n), D.figs.map(d => d.n[0]).join(', ')); };
  const first = new Map(), sprite = n => { known(n); const k = norm(n); return L.find(f => is(f, k)) || first.get(D.figs.find(d => d.n.some(q => norm(q) === k))); };
  const stage = { color: '#fff' }; Object.defineProperties(stage, { width: { get: () => D.W, enumerable: true }, height: { get: () => D.H, enumerable: true } }); alias(stage, [['width', 'breite'], ['height', 'hoehe', 'höhe'], ['color', 'farbe']]);
  const pointer = { x: 0, y: 0, down: false }; alias(pointer, [['down', 'gedrueckt', 'gedrückt']]);
  const task = (sec, f, rep) => { const q = { at: clock + Math.max(rep ? STEP : 0, num(sec)), f: fn(f), rep: rep ? Math.max(STEP, num(sec)) : 0 }; tasks.push(q); return () => { tasks = tasks.filter(z => z !== q); }; };
  const API = {
    'sprite figur': sprite, 'sprites figuren': sprites, 'stage buehne bühne': stage, 'pointer maus': pointer, 'log zeige': log,
    'onFrame jedesBild': f => { frameF.push(fn(f)); }, 'key taste': n => { const k = key(n); return down.has(k) || hit.has(k); }, 'onKey beiTaste': (n, f) => { if (typeof n === 'function') keyF.push(['', n]); else keyF.push([key(n), fn(f)]); }, 'onClick beiKlick': f => { clickF.push(fn(f)); },
    'after nach': (s, f) => task(s, f), 'every alle': (s, f) => task(s, f, true), 'wait warte': s => new Promise(ok => task(s, ok)), 'random zufall': (a = 1, b) => { if (b === undefined) { b = a; a = 0; } return Number.isInteger(a) && Number.isInteger(b) && !(a === 0 && b === 1) ? a + Math.floor(Math.random() * (b - a + 1)) : a + Math.random() * (b - a); },
    'newText neuerText': (s, x, y, o) => { const t = new Text(s, x, y, o || {}); L.push(t); return t; }, 'restart neustart': () => { dead = true; send({ t: 'neu' }); }
  };
  for (const k in API) for (const n of k.split(' ')) Object.defineProperty(S, n, { value: API[k], configurable: true, writable: true });
  try { S.console = { log, info: log, warn: log, error: log, debug: log }; } catch (e) { }

  const topAt = (x, y) => { for (let i = L.length - 1; i >= 0; i--) { const f = L[i]; if (!f._click.length || !f.visible || f._dead || !f._box()) continue; const t = f._test(); for (const [a, b] of [[0, 0], [6, 0], [-6, 0], [0, 6], [0, -6]]) if (t(x + a, y + b)) return f; } return null; };
  const step = () => { clock += STEP; const due = tasks.filter(q => q.at <= clock + 1e-9); for (const q of due) { if (!tasks.includes(q)) continue; if (q.rep) q.at += q.rep; else tasks = tasks.filter(z => z !== q); call(q.f); } for (const f of [...frameF]) call(f, clock); for (const f of [...L]) if (!f._dead) f._step(); };
  const picture = () => { const l = []; for (const f of L) if (f.visible && num(f.alpha, 1) > 0) { const d = f._draw(); if (d) l.push(d); } return l; };
  listen('message', ev => {
    const m = ev.data; if (m.t === 'start') { D = m.D; L = D.figs.map(d => { const f = new Fig(d); first.set(d, f); return f; }); stage.color = D.bg; let p; try { p = skript.call(undefined); } catch (e) { fail(e); } p && p.then(null, fail); return send({ t: 'bild', l: picture(), bg: String(stage.color), z: false }); }
    if (m.t !== 'schritt' || dead) return; nlog = 0; for (const [a, b, c] of m.ev) {
      if (a === 'd') { if (!down.has(b)) { down.add(b); hit.add(b); for (const [k, f] of [...keyF]) if (!k || k === b) call(f, b); } } else if (a === 'u') down.delete(b); else if (a === 'los') { down.clear(); pointer.down = false; }
      else { pointer.x = b; pointer.y = c; if (a === 'pu') pointer.down = false; if (a === 'pd') { pointer.down = true; const f = topAt(b, c); if (f) for (const q of [...f._click]) call(q, f); for (const q of [...clickF]) call(q, { x: b, y: c }); } }
    }
    for (let i = 0; i < m.n && !dead; i++) { step(); hit.clear(); } over = topAt(pointer.x, pointer.y); if (!dead) send({ t: 'bild', l: picture(), bg: String(stage.color), z: !!over });
  });
  listen('unhandledrejection', e => { e.preventDefault(); fail(e.reason); });
}

/* ---------- In der Seite des Spiels ---------- */
function skSeite(D, guest, code) {
  const cv = document.querySelector('canvas'), g = cv.getContext('2d'), pad = document.querySelector('nav'), P = window.parent !== window ? window.parent : null, tell = m => { if (P) P.postMessage(m, '*'); };
  let w = null, wait = false, ev = [], acc = 0, last = 0, halt = false, off = false, dog = 0, bilder = null, pic = null, view = { s: 1, x: 0, y: 0 }, touch = matchMedia('(pointer: coarse)').matches, keys = [], neu = 0, S = null;
  const head = '(' + guest + ')(async function () {\n', zeilen = code.split('\n').length, kopf = head.split('\n').length - 1, src = URL.createObjectURL(new Blob([head + code + '\n});'], { type: 'text/javascript' }));
  const line = n => { n -= kopf; return n >= 1 && n <= zeilen + 1 ? Math.min(n, zeilen) : 0; }, lineOf = s => { for (const m of String(s || '').matchAll(/blob:[^\s)]*?:(\d+):(\d+)/g)) { const n = line(+m[1]); if (n) return n; } return 0; };
  const end = () => { off = true; clearTimeout(dog); if (w) w.terminate(); w = null; }, bad = m => { end(); console.error(m.s, m.zeile ? '(' + m.zeile + ')' : ''); tell({ sk: 'fehler', ...m }); };
  /* Meldet sich das Skript zu lange nicht, hängt es in einer Schleife */
  const guard = () => { clearTimeout(dog); const q = w; dog = setTimeout(() => { if (w === q && wait) dog = setTimeout(() => { if (w === q && wait) bad({ s: 'timeout', art: ['haengt'], zeile: 0 }); }, 1000); }, 3000); };
  /* Firefox nennt bei falscher Schreibweise im Worker weder Text noch Zeile. Derselbe Text wird darum hier noch einmal gelesen, aber nie ausgeführt: „throw“ steht ganz vorn */
  const syntax = () => { let r = null; const h = e => { e.preventDefault(); if (/SyntaxError/.test(e.message)) r = { s: String(e.message).replace(/^Uncaught /, ''), art: null, zeile: line(e.lineno || 0) }; }, q = document.createElement('script'); q.textContent = 'throw 0;' + head + code + '\n});'; addEventListener('error', h); document.body.append(q); q.remove(); removeEventListener('error', h); return r; };
  function start() {
    end(); off = false; ev = []; acc = 0; last = 0; keys = []; pads(); wait = true; w = new Worker(src); const me = w;
    w.onerror = e => { e.preventDefault(); if (w !== me) return; if (!e.lineno) { const q = syntax(); if (q) return bad(q); } bad({ s: String(e.message || 'Error').replace(/^Uncaught (\(in promise\) )?/, ''), art: null, zeile: line(e.lineno || 0) }); };
    w.onmessage = e => { if (w !== me) return; const m = e.data; if (m.t === 'bild') { wait = false; clearTimeout(dog); pic = m; draw(); cv.style.cursor = m.z ? 'pointer' : ''; } else if (m.t === 'log') { console.log(m.s); tell({ sk: 'log', s: m.s }); } else if (m.t === 'tasten') { keys = m.l; pads(); } else if (m.t === 'fehler') bad({ s: m.s, art: m.art, zeile: lineOf(m.stack) }); else if (m.t === 'neu') { end(); const t = performance.now(), d = Math.max(0, neu + 300 - t); neu = t + d; setTimeout(() => { if (off && !w) start(); }, d); } };
    w.postMessage({ t: 'start', D: S }); guard(); tell({ sk: 'laeuft' });
  }
  function tick(t) {
    requestAnimationFrame(tick); if (!last) last = t; if (!w || halt) { last = t; return; } if (wait) return; let d = Math.min(.1, (t - last) / 1000); last = t; if (Math.abs(d - 1 / 60) < .004) d = 1 / 60; acc += d; let n = Math.floor(acc * 60 + 1e-6); acc -= n / 60; if (!n && !ev.length) return; wait = true; w.postMessage({ t: 'schritt', n, ev }); ev = []; guard();
  }
  const size = () => { const r = Math.min(3, devicePixelRatio || 1), W = innerWidth, H = innerHeight, s = Math.min(W / D.W, H / D.H); cv.width = Math.max(1, Math.round(W * r)); cv.height = Math.max(1, Math.round(H * r)); view = { s, x: (W - D.W * s) / 2, y: (H - D.H * s) / 2, r }; draw(); };
  function draw() {
    if (!pic || !bilder) return; const { s, x, y, r } = view, k = s * r; g.setTransform(1, 0, 0, 1, 0, 0); g.clearRect(0, 0, cv.width, cv.height); g.save(); g.setTransform(k, 0, 0, k, x * r, y * r); g.beginPath(); g.rect(0, 0, D.W, D.H); g.clip(); g.fillStyle = '#fff'; g.fillStyle = pic.bg; g.fillRect(0, 0, D.W, D.H); g.imageSmoothingQuality = 'high';
    for (const q of pic.l) { g.setTransform(k, 0, 0, k, x * r, y * r); g.transform(q[1], q[2], q[3], q[4], q[5], q[6]); g.globalAlpha = Math.max(0, Math.min(1, q[7])); if (q[0] === 't') { g.font = (q[12] ? 'bold ' : '') + q[9] + 'px system-ui, sans-serif'; g.fillStyle = '#000'; g.fillStyle = q[10]; g.textAlign = q[11]; g.textBaseline = 'top'; q[8].split('\n').forEach((z, i) => g.fillText(z, 0, i * q[9] * 1.2 + q[9] * .1)); } else { const f = D.fr[q[0]]; if (f && f.b) g.drawImage(bilder[f.s], f.r[0], f.r[1], f.r[2], f.r[3], f.b[0], f.b[1], f.b[2], f.b[3]); } } g.restore();
  }
  /* Tasten */
  const NAME = { ArrowRight: 'rechts', ArrowLeft: 'links', ArrowUp: 'hoch', ArrowDown: 'runter', ' ': 'leer', Enter: 'enter', Escape: 'escape', Shift: 'umschalt', Control: 'strg', Alt: 'alt', Tab: 'tab', Backspace: 'rück', Delete: 'entf' }, nm = e => NAME[e.key] || ([...e.key].length === 1 ? e.key.toLowerCase() : '');
  addEventListener('keydown', e => { const k = nm(e); if (!k) return; if (k !== 'tab' && !e.ctrlKey && !e.metaKey && !e.altKey && (keys.includes(k) || ['rechts', 'links', 'hoch', 'runter', 'leer'].includes(k))) e.preventDefault(); if (!e.repeat) ev.push(['d', k]); }); addEventListener('keyup', e => { const k = nm(e); if (k) ev.push(['u', k]); }); addEventListener('blur', () => ev.push(['los']));
  /* Maus und Finger */
  const at = (a, e) => ev.push([a, (e.clientX - view.x) / view.s, (e.clientY - view.y) / view.s]); cv.addEventListener('pointerdown', e => { if (e.button) return; window.focus(); try { cv.setPointerCapture(e.pointerId); } catch (x) { } if (e.pointerType === 'touch' && !touch) { touch = true; pads(); } at('pd', e); }); cv.addEventListener('pointermove', e => { if (ev.length && ev[ev.length - 1][0] === 'pm') ev.pop(); at('pm', e); }); for (const n of ['pointerup', 'pointercancel']) cv.addEventListener(n, e => at('pu', e)); cv.addEventListener('contextmenu', e => e.preventDefault());
  /* Auf Handy und Tablet erscheinen Knöpfe für genau die Tasten, die das Skript benutzt */
  function pads() {
    pad.textContent = ''; if (!touch || !keys.length) return; const PF = { links: '◀', hoch: '▲', runter: '▼', rechts: '▶' }, pf = Object.keys(PF).filter(k => keys.includes(k)), rest = keys.filter(k => !PF[k] && !(pf.length && 'wasd'.includes(k))), box = (L, c) => { const b = document.createElement('div'); b.className = c; for (const k of L) { const q = document.createElement('button'); q.textContent = PF[k] || (k === 'leer' ? '●' : k === 'enter' ? '⏎' : k.length > 1 ? k.slice(0, 3) : k.toUpperCase()); q.setAttribute('aria-label', k); q.onpointerdown = e => { e.preventDefault(); try { q.setPointerCapture(e.pointerId); } catch (x) { } ev.push(['d', k]); q.className = 'an'; }; q.onpointerup = q.onpointercancel = () => { ev.push(['u', k]); q.className = ''; }; q.oncontextmenu = e => e.preventDefault(); b.append(q); } pad.append(b); }; box(pf, 'l'); box(rest, 'r');
  }
  addEventListener('resize', size); document.addEventListener('visibilitychange', () => { last = 0; ev.push(['los']); });
  if (P) addEventListener('message', e => { if (e.source !== P || !e.data) return; if (e.data.sk === 'halt') halt = true; if (e.data.sk === 'weiter') { halt = false; last = 0; } if (e.data.sk === 'neu' && bilder) { halt = false; start(); } if (e.data.sk === 'fokus') window.focus(); });
  /* Bilder laden und ihre Umrisse für die Berührungen in ein grobes Raster übertragen */
  Promise.all(D.img.map(u => new Promise((ok, no) => { const i = new Image(); i.onload = () => ok(i); i.onerror = () => no(new Error('image')); i.src = u; }))).then(B => {
    const fr = D.fr.map(() => null); B.forEach((b, s) => { const c = document.createElement('canvas'); c.width = b.naturalWidth; c.height = b.naturalHeight; const q = c.getContext('2d', { willReadFrequently: true }); q.drawImage(b, 0, 0); D.fr.forEach((f, i) => { if (f.s !== s || !f.b) return; const [x, y, W, H] = f.r, mw = Math.max(1, Math.min(400, Math.round(f.b[2] / 2))), mh = Math.max(1, Math.min(400, Math.round(f.b[3] / 2))), m = new Uint8Array(mw * mh), A = q.getImageData(x, y, W, H).data; for (let v = 0; v < H; v++) { const r = Math.min(mh - 1, Math.floor(v * mh / H)) * mw; for (let u = 0; u < W; u++) if (A[(v * W + u) * 4 + 3] > 60) m[r + Math.min(mw - 1, Math.floor(u * mw / W))] = 1; } fr[i] = { b: f.b, m: [mw, mh, m] }; }); });
    bilder = B; S = { W: D.W, H: D.H, fps: D.fps, bg: D.bg, figs: D.figs, fr }; size(); start(); requestAnimationFrame(tick);
  }).catch(e => bad({ s: String(e.message || e), art: null, zeile: 0 }));
}

/* ---------- In YugoArt ---------- */
/* Fertige Bilder bleiben gemerkt, solange sich an der Zeichnung nichts ändert. Dann startet „Spiel testen“ sofort */
let skMem = null; const skMap = new Map();
const skOpt = S => { const o = { ...S.o, was: 'einzeln', lay: 'eng', k: 100 * S.s.r, gap: 2, ex: 1, pot: false, max: 4096 }; return { ...S, o }; };
/* Beschreibung der Bühne und ihre Bilder. null: abgebrochen */
async function skDaten(S, say = () => true) {
  const Q = skOpt(S), D0 = JSON.parse(ser()); delete D0.spiel; if (D0.anim) delete D0.anim.t; const key = JSON.stringify([D0, Q.clips, Q.aus, Q.o, S.s.r]); if (skMem?.key === key) return skMem.D;
  const R = await boRender(Q, say, skMap); if (!R) return null; const P1 = boPack(R, Q.o), k = S.s.r, n = v => +(v / k).toFixed(3), fr = [], at = new Map(), nr = f => { if (f.leer) return -1; const q = [f.s, f.x, f.y, f.w, f.h, f.ox - f.px, f.oy - f.py].join(); let i = at.get(q); if (i === undefined) { at.set(q, i = fr.length); fr.push({ s: f.s, r: [f.x, f.y, f.w, f.h], b: [n(f.ox - f.px), n(f.oy - f.py), n(f.w), n(f.h)] }); } return i; };
  const F = boFigs(Q), nam = new Map(F.map(f => [f.id, f.name])), rein = S.clips.filter(c => c.b >= c.a), figs = R.figs.map(f => { const C = rein.filter(c => !c.f || c.f === f.id || !F.some(q => q.id === c.f)); return { n: [...new Set([nam.get(f.id), f.name])], x: n(f.x), y: n(f.y), c: P1.G.filter(g => g.f === f).map((g, i) => ({ n: g.one ? [''] : [...new Set([C[i]?.n || g.c.name, g.c.name])], l: !!g.c.loop, f: P1.fr.filter(q => q.g === g).map(nr) })) }; });
  /* gleiche Namen unterscheiden: der zweite „Baum“ heißt im Spiel „Baum_2“ */ const da = new Set(); for (const f of figs) { if (da.has(f.n[0].toLowerCase()) && f.n[1]) f.n.shift(); da.add(f.n[0].toLowerCase()); }
  const D = { W: n(R.W), H: n(R.H), fps: R.fps, bg: '#ffffff', figs, fr, img: P1.sheets.map(c => c.toDataURL('image/png')) }; skMem = { key, D }; return D;
}
const skJs = v => JSON.stringify(v).replace(/</g, '\\u003c').replace(/\u2028/g, '\\u2028').replace(/\u2029/g, '\\u2029');
const SKCSP = "default-src 'none'; img-src data:; script-src 'unsafe-inline' blob:; style-src 'unsafe-inline'; worker-src blob:; connect-src 'none'; base-uri 'none'; form-action 'none'";
/* Das ganze Spiel als eine Seite. Dieselbe Seite läuft beim Testen im Fenster und später allein im Browser */
const skHtml = (D, code, titel) => `<!DOCTYPE html>
<html lang="${{ sr: 'sr-Latn', sc: 'sr-Cyrl' }[LANG] || LANG}"><head><meta charset="utf-8"><meta http-equiv="Content-Security-Policy" content="${SKCSP}"><meta name="viewport" content="width=device-width,initial-scale=1,viewport-fit=cover"><title>${esc(titel)}</title>
<style>html,body{margin:0;height:100%;overflow:hidden;background:#17181b;overscroll-behavior:none}canvas{position:fixed;inset:0;width:100%;height:100%;touch-action:none;outline:none;-webkit-user-select:none;user-select:none}nav div{position:fixed;bottom:max(14px,env(safe-area-inset-bottom));display:flex;gap:10px;touch-action:none}nav .l{left:14px}nav .r{right:14px}nav button{width:58px;height:58px;border:1px solid #fff9;border-radius:50%;background:#0006;color:#fff;font:22px system-ui,sans-serif;touch-action:none;-webkit-user-select:none;user-select:none;-webkit-touch-callout:none}nav button.an{background:#fff8;color:#000}</style></head>
<body><canvas tabindex="0" aria-label="${esc(titel)}"></canvas><nav></nav>
<script>
(${skSeite})(${skJs(D)}, ${skJs(String(skGast))}, ${skJs(code)});
<\/script></body></html>
`;
