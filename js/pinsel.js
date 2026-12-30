'use strict';
/* Pinsel wie in Illustrator (Kalligrafie-, Bild-, Borsten-, Spezial- und Musterpinsel) und die Kalligrafiefeder.
   Ein gemalter Strich ist ein gewöhnlicher Pfad mit einer Pinselkontur, Form und Pinsel bleiben also änderbar. */

/* ---------- Eingebaute Vorlagen ---------- */
/* BSYM: Motive, die nicht im Dokument stehen müssen; sym() sucht zuerst im Dokument, dann hier */
const BSYM = new Map(), INKC = '#1c1c1e';
const poly0 = (pts, closed = true) => polySub(pts.map(([x, y]) => ({ x, y })), closed);
(() => {
  const add = (id, name, items) => BSYM.set(id, { id, name, items }), one = (subs, a = 1, c = INKC, more) => mkPath(subs, [solid(c, a)], more), W = 200;
  /* langer, an beiden Enden spitzer Streifen mit leichtem Schwanken */
  const streak = (r, y, x0, x1, h, j) => { const n = 7, U = [], L = []; for (let i = 0; i <= n; i++) { const t = i / n, x = lerp(x0, x1, t), w = h * Math.sin(Math.PI * clamp(.08 + t * .84, 0, 1)) ** .6 * (.7 + r() * .5), m = y + (r() - .5) * j; U.push({ x, y: m - w / 2 }); L.push({ x, y: m + w / 2 }); } return smoothThrough([...U, ...L.reverse()], true); };
  const blot = (r, x, y, s, n = 7) => poly0(Array.from({ length: n }, (_, i) => { const a = i / n * 2 * Math.PI, q = s * (.55 + r() * .75); return [x + Math.cos(a) * q, y + Math.sin(a) * q]; }));
  add('b-ink', 'Tusche', [one([{ closed: true, pts: [P(0, 0, 0, 0, 30, -7), P(130, -5, -30, -3, 25, 2), P(W, 0, -15, -2, -15, 2), P(128, 6, 26, -1, -40, 2)] }])]);
  add('b-lens', 'Spitz zulaufend', [one([{ closed: true, pts: [P(0, 0, 40, 5, 40, -5), P(W, 0, -40, -5, -40, 5)] }])]);
  add('b-drop', 'Schwung', [one([{ closed: true, pts: [P(4, 0, 0, 5, 0, -5), P(30, -7, -14, 0, 60, 0), P(W, 0, -60, 0, -60, 0), P(30, 7, 60, 0, -14, 0)] }])]);
  { const r = rng(11), U = [], L = [], n = 70; for (let i = 0; i <= n; i++) { const t = i / n, k = Math.min(1, t * 9, (1 - t) * 6) ** .5; U.push([t * W, -8 * k + (r() - .5) * 4]); L.push([t * W, 8 * k + (r() - .5) * 4]); } const H = Array.from({ length: 95 }, () => blot(r, 6 + r() * (W - 12), (r() - .5) * 14, .5 + r() * 1.3, 5)); add('b-coal', 'Kohle', [one([poly0([...U, ...L.reverse()]), ...H])]); }
  { const r = rng(5), H = Array.from({ length: 330 }, () => { const x = r() * W, k = Math.min(1, x / 14, (W - x) / 14) ** .5; return blot(r, x, (r() + r() - 1) * 9 * k, .6 + r() * 1.7, 5); }); add('b-chalk', 'Kreide', [one(H, 1, INKC, { fr: 'nonzero' })]); }
  { const r = rng(3); add('b-dry', 'Trockener Pinsel', [one(Array.from({ length: 17 }, (_, i) => { const y = -8 + i, x0 = r() * 14, gap = r() < .45 ? 60 + r() * 90 : 0; return gap ? [streak(r, y, x0, gap, 1.1, .4), streak(r, y, gap + 5 + r() * 20, W - r() * 45, .8, .4)] : [streak(r, y, x0, W - r() * 40, 1.1, .4)]; }).flat(), 1, INKC, { fr: 'nonzero' })]); }
  { const r = rng(8); add('b-bristle', 'Borstenpinsel', Array.from({ length: 24 }, (_, i) => one([streak(r, -8 + i * 16 / 23, r() * 6, W - r() * 10, 1.2 + r() * 1.4, .8)], n3(.22 + r() * .3)))); }
  { const r = rng(21); add('b-water', 'Aquarell', Array.from({ length: 5 }, (_, k) => one([streak(r, (r() - .5) * 2, k * 1.5, W - k * 1.5, 18 - k * 2.4, 2.5)], .2))); }
  add('b-marker', 'Marker', [one([{ closed: true, pts: [P(0, -8), P(W - 5, -8), P(W, 8), P(5, 8)] }], .5)]);
  add('b-arrow', 'Pfeil', [one([poly0([[0, 0], [150, -3], [147, -9], [W, 0], [147, 9], [150, 3]])])]);
  add('b-leaf', 'Blatt', [one([{ closed: true, pts: [P(0, 0, 4, 6, 14, -14), P(40, 0, -14, -14, -14, 14)] }], 1, '#4f9d4a'), one([poly0([[0, -.5], [35, 0], [0, .5]])], 1, '#2d6b33')]);
  add('b-star', 'Stern', [mk('poly', { n: 5, r: 12, ratio: .45, star: true, round: 0, m: [1, 0, 0, 1, 0, 0] }, [solid('#f5b301')])]);
  { const r = rng(14); add('b-splat', 'Spritzer', [one([smoothThrough(flat([blot(r, 0, 0, 5, 9)])[0], true), ...Array.from({ length: 9 }, () => { const a = r() * 7, d = 7 + r() * 9; return blot(r, Math.cos(a) * d, Math.sin(a) * d, .5 + r() * 1.6, 6); })], 1, INKC, { fr: 'nonzero' })]); }
  { const r = rng(4); add('b-confetti', 'Konfetti', ['#e23b2e', '#2f7de1', '#ffd23f', '#5aa84f', '#7b4fb5', '#f28c1e'].map((c, i) => { const x = (i % 3) * 9, y = (i / 3 | 0) * 9, a = r() * 180; return one(tfSubs(mul(mT(x, y), mR(a)), [poly0([[-2.5, -1.3], [2.5, -1.3], [2.5, 1.3], [-2.5, 1.3]])]), 1, c); })); }
  /* Musterpinsel: ein Rapport, links und rechts anschließend */
  add('b-rope', 'Seil', [one([{ closed: true, pts: [P(0, 5, 0, 0, 5, 0), P(16, -5, -5, 0, 0, 0), P(20, -5, 0, 0, -1, 5), P(6, 5, 6, 0, 0, 0)] }]), one([poly0([[0, 5], [20, 5], [20, 5.8], [0, 5.8]]), poly0([[0, -5.8], [20, -5.8], [20, -5], [0, -5]])])]);
  { const E = (cx, w, h) => ({ closed: true, pts: [P(cx, -h, -w * K, 0, w * K, 0), P(cx + w, 0, 0, -h * K, 0, h * K), P(cx, h, w * K, 0, -w * K, 0), P(cx - w, 0, 0, h * K, 0, -h * K)] }); add('b-chain', 'Kette', [one([E(10, 9, 5), E(10, 6.4, 2.6)]), one([poly0([[0, -1.2], [4, -1.2], [4, 1.2], [0, 1.2]]), poly0([[16, -1.2], [20, -1.2], [20, 1.2], [16, 1.2]])])]); add('b-pearl', 'Perlen', [one([E(6, 5, 5)]), one([poly0([[0, -.5], [12, -.5], [12, .5], [0, .5]])])]); }
  { const lf = s => ({ closed: true, pts: [P(4, 0, 0, 0, 2, s * 7), P(20, s * 9, -8, 0, -3, s * -6)] }); add('b-laurel', 'Lorbeer', [one([lf(1), lf(-1)], 1, '#4f9d4a'), one([poly0([[0, -.7], [22, -.7], [22, .7], [0, .7]])], 1, '#2d6b33')]); }
  add('b-lace', 'Spitze', [one([{ closed: true, pts: [P(0, 4), P(0, 2, 0, 0, 0, -9), P(16, 2, 0, -9, 0, 0), P(16, 4)] }, { closed: true, pts: [P(8, -3.6, 1.7, 0, -1.7, 0), P(5, -.6, 0, -1.7, 0, 1.7), P(8, 2.4, -1.7, 0, 1.7, 0), P(11, -.6, 0, 1.7, 0, -1.7)] }])]);
  add('b-zig', 'Zickzackband', [one([poly0([[0, 2], [8, -6], [16, 2], [16, 6], [8, -2], [0, 6]])])]);
})();
const BK = { calli: 'Kalligrafiepinsel', art: 'Bildpinsel', scatter: 'Spezialpinsel', pattern: 'Musterpinsel' };
/* s: Startgröße in pt (Höhe des Motivs oder Federbreite), tint: nimmt die Konturfarbe an */
const BRUSHES = [
  ['c-45', 'Feder 45°', 'calli', 12, { ang: 45, ratio: 12 }], ['c-20', 'Breitfeder 20°', 'calli', 20, { ang: 20, ratio: 8 }], ['c-oval', 'Oval', 'calli', 12, { ang: 60, ratio: 45 }], ['c-flat', 'Flach', 'calli', 14, { ang: 0, ratio: 10 }], ['c-round', 'Rund', 'calli', 8, { ang: 0, ratio: 100 }],
  ...[['ink', 12], ['lens', 10], ['drop', 14], ['dry', 18], ['bristle', 20], ['coal', 16], ['chalk', 18], ['water', 26], ['marker', 16], ['arrow', 18]].map(([k, s]) => ['a-' + k, BSYM.get('b-' + k).name, 'art', s, { sym: 'b-' + k, tint: true }]),
  ['s-leaf', 'Blätter', 'scatter', 14, { sym: 'b-leaf', gap: 90, jit: 50 }], ['s-star', 'Sterne', 'scatter', 14, { sym: 'b-star', gap: 130, jit: 55 }], ['s-confetti', 'Konfetti', 'scatter', 22, { sym: 'b-confetti', gap: 85, jit: 70 }], ['s-splat', 'Spritzer', 'scatter', 26, { sym: 'b-splat', gap: 80, jit: 70, tint: true }],
  ...[['rope', 10], ['chain', 11], ['pearl', 10], ['laurel', 20], ['lace', 12], ['zig', 12]].map(([k, s]) => ['p-' + k, BSYM.get('b-' + k).name, 'pattern', s, { sym: 'b-' + k, tint: k !== 'laurel' }])
].map(([id, n, k, s, a]) => ({ id, n, k, s, a }));
const allBrushes = () => [...BRUSHES, ...(doc.brushes || [])], brushOf = id => allBrushes().find(b => b.id === id) || BRUSHES[5];
const symH = id => { const s = sym(id), b = s && boundsAll(s.items); return b?.h || 1; };
/* Konturattribut für einen Pinsel in der Größe z (pt) */
function brushAttr(B, color, z = B.s) { const o = { ...stroke(color, B.k === 'calli' ? z : 1), ...clone(B.a), br: B.id }; return B.k === 'calli' ? { ...o, t: 'calli' } : { ...o, t: 'brush', mode: { art: 'stretch', scatter: 'spray', pattern: 'pattern' }[B.k], sc: n3(z / symH(B.a.sym)) }; }

/* ---------- Malen ---------- */
const PRESS = { pen: 'Stiftdruck', speed: 'Tempo der Maus', none: 'gleichmäßig' };
function paintTool(n, tip, opts, attr) {
  return { n, key: '', opts, tip,
    down(e) { D = { pts: [{ ...e.p, w: e.pen ? e.pr : .5 }], t: performance.now(), pen: e.pen }; },
    drag(e) { if (!D?.pts) return; const l = D.pts[D.pts.length - 1], d = len(l, e.p); if (d * view.z < 2) return; const now = performance.now(); let w = .5; if (ui.opt.brPr === 'speed') w = lerp(l.w, clamp(.95 - d * view.z / Math.max(1, now - D.t) * .3, .12, 1), .25); else if (e.pen && ui.opt.brPr === 'pen') w = e.pr; D.t = now; D.pts.push({ ...e.p, w }); redraw(); },
    /* Druck oder Tempo als Breitenverlauf auf der Länge des Strichs */
    look() { const a = attr(), f = D.pts, W0 = f.map(p => p.w); if (ui.opt.brPr === 'none' || Math.max(...W0) - Math.min(...W0) < .04) return a; const L = [0]; f.forEach((p, i) => i && L.push(L[i - 1] + len(p, f[i - 1]))); const T0 = L[L.length - 1] || 1, m = clamp(Math.round(f.length / 6), 3, 14); a.wp = Array.from({ length: m + 1 }, (_, k) => { const t = k / m; let i = L.findIndex(v => v >= t * T0 - 1e-9); if (i < 0) i = f.length - 1; const s = f.slice(Math.max(0, i - 2), i + 3), w = +(s.reduce((q, p) => q + p.w, 0) / s.length * 2).toFixed(3); return { t: +t.toFixed(4), l: w, r: w }; }); return a; },
    up(e) { if (!D?.pts) return; const f = D.pts, a = f.length > 1 && this.look(); D = null; if (!a) return redraw(); const cl = e.alt && f.length > 8, p = new paper.Path({ insert: false, segments: f.map(q => [q.x, q.y]), closed: cl }), k = ui.opt.brSm / 10; p.simplify(Math.max(.05, k * k) / (view.z * view.z)); const subs = fromPaper(p), keep = cur; if (!subs.length) return redraw(); addItem(mkPath(subs, [a])); cur = keep; commit(); },
    overlay() { if (!D?.pts || D.pts.length < 2) return ''; return `<g transform="scale(${view.z}) translate(${-view.x} ${-view.y})">${paintStroke(this.look(), [polySub(D.pts, false)], { attrs: [] }, {})}</g>`; } };
}
const brushColor = () => cur.find(a => a.k === 'stroke' && a.on && a.color)?.color || INKC;
T.paint = paintTool('Pinsel (Brush)', 'Frei malen mit dem gewählten Pinsel. Alle Pinsel stehen rechts unten in der Palette „Pinsel“. Mit Alt loslassen schließt den Pfad.', 'paint', () => brushAttr(brushOf(ui.opt.brId), brushColor(), ui.opt.brS));
T.calli = paintTool('Kalligrafie (Calligraphic Pen)', 'Schreiben wie mit einer Breitfeder. Winkel, Breite und Dicke der Feder oben einstellen, sie bleiben am fertigen Strich änderbar.', 'calli', () => ({ ...stroke(brushColor(), ui.opt.caW), t: 'calli', ang: ui.opt.caA, ratio: ui.opt.caR }));

/* ---------- Palette ---------- */
const brushPrev = B => { const c = { closed: false, pts: [P(8, 20, 0, 0, 28, -22), P(104, 14, -28, 20, 0, 0)] }, a = brushAttr(B, INKC, Math.min(B.s, B.k === 'pattern' ? 10 : 15)); return `<svg viewBox="0 0 112 32">${paintStroke(a, [c], { attrs: [] }, {})}</svg>`; };
const prevMemo = new Map();
function brushPanel() {
  const L = allBrushes(), h = Object.entries(BK).map(([k, n]) => { const G = L.filter(b => b.k === k); return G.length ? `<h3>${n}</h3><div class="brs">${G.map(b => { const own = doc.brushes?.includes(b), key = own ? '' : b.id; let v = key && prevMemo.get(key); if (!v) { v = brushPrev(b); if (key) prevMemo.set(key, v); } return `<div><button data-a="brush:${b.id}" class="${ui.opt.brId === b.id && ui.tool !== 'plug' ? 'on' : ''}" title="${esc(b.n)}">${v}<span>${esc(b.n)}</span></button>${own ? btn('×', 'brdel:' + b.id, 'Pinsel löschen') : ''}</div>`; }).join('')}</div>` : ''; }).join('');
  return `<p class="note">Ein Klick gibt der Auswahl diesen Pinsel. Ohne Auswahl malst du damit frei.</p><div class="bt">${btn('Neuer Pinsel …', 'brnew', 'Aus der Auswahl einen eigenen Pinsel machen')}${btn('Pinsel entfernen', 'broff', 'Die Auswahl bekommt wieder eine einfache Kontur')}${btn('In Pfade', 'brout', 'Pinselkonturen in Flächen umwandeln')}</div>${plBrPal()}${h}`;
}
function useBrush(id) {
  const B = brushOf(id), L = targets().filter(t => t.attrs && t.type !== 'image' && t.kind !== 'dim'); Object.assign(ui.opt, { brId: id, brS: B.s }); if (!L.length) { setTool('paint'); return; }
  for (const t of L) { const i = t.attrs.findIndex(a => a.k === 'stroke' && a.on), o = t.attrs[i], a = brushAttr(B, o?.color || INKC); if (o?.wp) a.wp = o.wp; i >= 0 ? t.attrs[i] = a : t.attrs.push(a); ui.attr = i >= 0 ? i : t.attrs.length - 1; } ui.target = 'stroke';
}
async function newBrush() {
  const o = ordered(), s0 = o.length === 1 && o[0].attrs?.find(a => a.k === 'stroke' && a.t === 'calli'); if (!o.length) return toast('Bitte zuerst das Motiv für den Pinsel auswählen'); const b = boundsAll(o);
  const v = await form('Neuer Pinsel', [['n', 'Name', 'text', 'Pinsel ' + ((doc.brushes?.length || 0) + 1)], ['k', 'Pinselart', { art: 'Bildpinsel (über den ganzen Strich gestreckt)', scatter: 'Spezialpinsel (entlang des Strichs verstreut)', pattern: 'Musterpinsel (am Strich entlang wiederholt)', ...(s0 ? { calli: 'Kalligrafiepinsel (Feder dieses Strichs)' } : {}) }, s0 ? 'calli' : 'art'], ['s', 'Größe (pt)', 'number', +clamp(b.h, 1, 60).toFixed(1)], ['tint', 'Farbe der Kontur annehmen', 'check', false]], 'Anlegen'); if (!v) return;
  const id = uid(), B = { id, n: v.n || 'Pinsel', k: v.k, s: Math.max(.5, v.s || 10) }; if (v.k === 'calli') { B.a = { ang: s0.ang ?? 45, ratio: s0.ratio ?? 20 }; B.s = s0.width; } else { const q = uid(), its = detachCopy(o.map(clone)); doc.symbols.push({ id: q, name: B.n, items: dupAll(its).map(i => xf(i, mT(-b.x, -b.y))) }); B.a = { sym: q, tint: v.tint, ...(v.k === 'scatter' ? { gap: 120, jit: 40 } : {}) }; }
  (doc.brushes ||= []).push(B); Object.assign(ui.opt, { brId: id, brS: B.s }); ui.tabB = 'brush'; commit(); toast('Pinsel „' + B.n + '“ ist angelegt');
}
const BRACT = { brush: id => useBrush(id), brnew: () => void newBrush(), brdel: id => { doc.brushes = (doc.brushes || []).filter(b => b.id !== id); if (ui.opt.brId === id) ui.opt.brId = 'a-ink'; }, brout: () => { cmd.outline(); return 1; }, broff: () => { for (const t of targets()) t.attrs?.forEach((a, i) => { if (a.k === 'stroke' && a.t !== 'basic') t.attrs[i] = { ...stroke(a.color || INKC, a.t === 'calli' ? a.width : 1), alpha: a.alpha }; }); } };
/* Gezeichnete Kontur als Objekt, für „Kontur in Fläche umwandeln“ */
const strokeItem = (a, it) => { const h = paintStroke(a, geo(it), it, {}); return h ? importSvg(`<svg xmlns="http://www.w3.org/2000/svg" width="100pt" height="100pt" viewBox="0 0 100 100">${h}</svg>`) : null; };
