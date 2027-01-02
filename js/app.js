'use strict';
/* Zustand, Ansicht, Auswahl, Rückgängig, Zeichenfläche */
const $ = s => document.querySelector(s), $$ = s => [...document.querySelectorAll(s)];
const ui = { tool: 'pointer', prev: 'pointer', layer: 0, page: 0, sel: [], psel: new Set(), target: 'fill', attr: 0, stop: 0, mode: 'preview', snap: { grid: false, guide: true, obj: true, pt: true }, rulers: true, tabA: 'obj', tabB: 'layers', cmode: 'hsb', scaleStrokes: false, alignTo: 'sel', opt: { polyN: 6, star: false, ratio: .45, round: 0, radius: 0, spiral: 4, pencil: 'free', penW: 8, ratioN: 25, angN: 45, brush: 20, eraser: 12, hose: 'flower', hoseGap: 36, conn: 'elbow', blend: 25, bev: 1, trMode: 'fill', trCol: 16, trGray: false, trConf: 8, trNoise: 4, trRes: '1100', brId: 'a-ink', brS: 12, brSm: 20, brPr: 'pen', caW: 14, caA: 40, caR: 12, dimMode: 'a', contN: 4, contJoin: 'round', contCol: '#ffffff' } };
const view = { x: -40, y: -40, z: 1 };
let cur = [solid('#2f7de1'), stroke('#1c1c1e', 1)];
const S = () => ui.sel.map(id => find(id)?.it).filter(Boolean);
const targets = () => { const f = i => i.type === 'group' || i.type === 'blend' || i.type === 'live' && i.items ? [...(i.clip ? [i.clip] : []), ...i.items.flatMap(f)] : i.type === 'sym' ? [] : [i.link ? headOf(i) || i : i]; return [...new Set(S().flatMap(f))]; };
const layer = () => doc.layers[ui.layer] || doc.layers[0];
const page = () => doc.pages[ui.page] || doc.pages[0];
const usable = l => l.vis && !l.lock;

/* ---------- Rückgängig, Sichern ---------- */
let past = [], future = [], last = '', saveT;
const ser = () => anReal(() => JSON.stringify(doc));
function commit() { simSync(); malSync(); viCommit(); anCommit(); fixChains(); pruneCmyk(); const n = ser(); if (n === last) return refresh(); past.push(last); if (past.length > 150) past.shift(); last = n; future = []; pkMerk(n); refresh(); autosave(); lsSoon(); }
function restoreDoc(s) { doc = JSON.parse(s); last = s; ui.layer = clamp(ui.layer, 0, doc.layers.length - 1); ui.page = clamp(ui.page, 0, doc.pages.length - 1); ui.sel = ui.sel.filter(id => find(id)); ui.psel.clear(); anRebase(); refresh(); autosave(); }
const undo = () => { anStop(true); if (ffLauf()) return ffWeg(); T[ui.tool].cancel?.(); if (past.length) { future.push(last); restoreDoc(past.pop()); } };
const redo = () => { anStop(true); if (future.length) { past.push(last); restoreDoc(future.pop()); } };
const revert = () => { doc = JSON.parse(last); };
const packed = () => { const d = soPrune(JSON.parse(ser())), s = JSON.stringify(d); return { app: 'freihand', doc: d, assets: usedAssets(s) }; };

/* ---------- Ansicht ---------- */
const stage = $('#stage'), rotEl = $('#rot'), art = $('#art'), ov = $('#ov'), vp = $('#vp'), gPages = $('#gPages'), gMast = $('#gMast'), gLay = $('#gLay');
const toS = (x, y) => ({ x: (x - view.x) * view.z, y: (y - view.y) * view.z }), toW = (x, y) => ({ x: x / view.z + view.x, y: y / view.z + view.y });
let sz = { w: 800, h: 600 }, rafed = false;
const redraw = () => { if (!rafed) { rafed = true; requestAnimationFrame(() => { rafed = false; draw(); }); } };
function zoomAt(z, sx = sz.w / 2, sy = sz.h / 2) { z = clamp(z, .03, 64); const p = toW(sx, sy); view.z = z; view.x = p.x - sx / z; view.y = p.y - sy / z; redraw(); }
function fit(b, pad = 36) { if (!b) return; { const q = vrMass(b); view.z = clamp(Math.min((sz.w - pad * 2) / q.w, (sz.h - pad * 2) / q.h), .03, 32); } view.x = b.x + b.w / 2 - sz.w / 2 / view.z; view.y = b.y + b.h / 2 - sz.h / 2 / view.z; redraw(); }
const nodes = new Map(), tmp = document.createElementNS('http://www.w3.org/2000/svg', 'g');
/* Kacheln, Pinsel und Symbole ändern sich nur mit der Symbolliste */
let symKey = '', symDoc = '', symN = 0;
const symVer = () => { if (symDoc !== last) { symDoc = last; const k = JSON.stringify(doc.symbols); if (k !== symKey) { symKey = k; symN++; } } return symN; }, moving = /"type":"conn"|"lens":"magnify"/;
const volatile = /"type":"(conn|sym)"|"t":"(tile|brush)"|"mu":"motiv"|"lens":"magnify"/;
let tick = 0, flowOf = '', flowOn = false;
/* Gibt es Umfließen oder verkettete Rahmen? Dann hängen Texte von anderen Objekten ab */
const flows = () => { if (flowOf !== last) { flowOf = last; flowOn = /"(wo|link|chain)":/.test(last); } return flowOn; };
function draw() {
  tick++; vrSetz(); vp.setAttribute('transform', `scale(${view.z}) translate(${-view.x} ${-view.y})`);
  const pg = [...doc.pages, ...doc.masters].map(p => `<rect x="${p.x + 3 / view.z}" y="${p.y + 3 / view.z}" width="${p.w}" height="${p.h}" class="psh"/><rect x="${p.x}" y="${p.y}" width="${p.w}" height="${p.h}" class="pg" stroke-width="${1 / view.z}"/>`).join(''); if (gPages._h !== pg) gPages.innerHTML = gPages._h = pg;
  const mh = doc.masters.length ? doc.pages.map(p => masterHtml(p)).join('') : ''; if (gMast._h !== mh) gMast._h = mh, gMast.innerHTML = foBlob(mh);
  const fl = flows() || S().some(i => i.wo !== undefined); let adjU = ''; const below = [], useLens = last.includes('"lens":"magnify"') || last.includes('"bu":[') || S().some(i => /"magnify"|"bu":\[/.test(JSON.stringify(i))), seen = new Set(); if (useLens && mh) below.push(mh);
  doc.layers.forEach((l, li) => {
    let g = gLay.children[li]; if (!g) gLay.append(g = document.createElementNS('http://www.w3.org/2000/svg', 'g')); g.style.display = l.vis ? '' : 'none'; g.style.pointerEvents = l.lock ? 'none' : ''; g.classList.toggle('noprint', !l.print); g.style.setProperty('--lc', l.color);
    l.items.forEach((it, i) => {
      seen.add(it.id); const js = JSON.stringify(it), key = js + fontEpoch + gkKey(js) + (it.an && anOff(it) ? '~' : '') + (bxHas(js) ? '%' + bxKey(it) : '') + (fluMov(js) ? '!' + (viJs(js) ? fluT() : fluQ(fluT())) + ',' + FLU.v : '') + (volatile.test(js) && !moving.test(js) ? '@' + symVer() : '') + ((!it.adjl && moving.test(js)) || fl && js.includes('"type":"text"') ? '#' + tick : ''); let n = nodes.get(it.id);
      /* Einstellungsebenen nur neu zeichnen, wenn sich darunter etwas geändert hat */ if (it.adjl || js.includes('"bu":[')) { const u = l.vis ? belowOf(below) : ''; if (n && n.under !== u) n.key = null; adjU = u; }
      if (!n || n.key !== key) { const h = renderItem(it, { below, paper: 1 }) || `<g data-id="${it.id}"></g>`; if (!n || n.html !== h) { tmp.innerHTML = foBlob(h); let el = tmp.firstElementChild; if (ANM.play && n && anPatch(n.el, el)) el = n.el; else n?.el.replaceWith(el); n = { el, html: h }; nodes.set(it.id, n); } n.key = key; if (it.adjl || js.includes('"bu":[')) n.under = adjU; }
      if (useLens && l.vis) { below.push(n.html.replace(/ data-id="[^"]*"/g, '')); if (it.adjl) adjCol(it, below); } if (g.children[i] !== n.el) g.insertBefore(n.el, g.children[i] || null);
    });
    while (g.children.length > l.items.length) g.lastChild.remove();
  });
  while (gLay.children.length > doc.layers.length) gLay.lastChild.remove(); for (const id of nodes.keys()) if (!seen.has(id)) nodes.delete(id);
  overlay(); rulers(); $('#zoomv').value = Math.round(view.z * 100) + ' %';
}
/* ---------- Überlagerung: Raster, Hilfslinien, Griffe ---------- */
let hint = '', guidesLive = [];
const OL = { pt: (p, on, k = 3) => { const s = toS(p.x, p.y); return `<rect x="${s.x - k}" y="${s.y - k}" width="${2 * k}" height="${2 * k}" class="pt${on ? ' on' : ''}"/>`; }, line: (a, b, c = 'hl') => { const p = toS(a.x, a.y), q = toS(b.x, b.y); return `<line x1="${p.x}" y1="${p.y}" x2="${q.x}" y2="${q.y}" class="${c}"/>`; }, dot: (p, on) => { const s = toS(p.x, p.y); return `<circle cx="${s.x}" cy="${s.y}" r="3" class="ht${on ? ' on' : ''}"/>`; }, path: (subs, c = 'sp') => `<path d="${toD(tfSubs([view.z, 0, 0, view.z, -view.x * view.z, -view.y * view.z], subs))}" class="${c}"/>`, box: (b, c = 'bx') => { const p = toS(b.x, b.y); return `<rect x="${p.x}" y="${p.y}" width="${Math.max(0, b.w * view.z)}" height="${Math.max(0, b.h * view.z)}" class="${c}"/>`; } };
const handlesOf = b => { const { x, y, w, h } = b, a = toS(x, y), W = w * view.z, H = h * view.z, r = []; for (const [n, u, v] of [['nw', 0, 0], ['n', .5, 0], ['ne', 1, 0], ['e', 1, .5], ['se', 1, 1], ['s', .5, 1], ['sw', 0, 1], ['w', 0, .5]]) { if ((n === 'n' || n === 's') && W < 26 || (n === 'e' || n === 'w') && H < 26) continue; r.push({ n, u, v, x: a.x + W * u + (u - .5) * 8, y: a.y + H * v + (v - .5) * 8 }); } r.push({ n: 'rot', x: a.x + W / 2, y: a.y - 24 }); return r; };
function overlay() {
  let h = ''; const vx = vrRand(), A = toW(-vx, -vx), B = toW(sz.w + vx, sz.h + vx);
  if (doc.grid.show) { let g = doc.grid.size; while (g * view.z < 6) g *= 5; let d = ''; for (const p of doc.pages) { const x0 = Math.max(p.x, A.x), x1 = Math.min(p.x + p.w, B.x), y0 = Math.max(p.y, A.y), y1 = Math.min(p.y + p.h, B.y); if (x1 <= x0 || y1 <= y0) continue; for (let x = p.x + Math.ceil((x0 - p.x) / g) * g; x <= x1; x += g) { const a = toS(x, y0), b = toS(x, y1); d += `M${a.x} ${a.y}V${b.y}`; } for (let y = p.y + Math.ceil((y0 - p.y) / g) * g; y <= y1; y += g) { const a = toS(x0, y), b = toS(x1, y); d += `M${a.x} ${a.y}H${b.x}`; } } h += `<path d="${d}" class="grid"/>`; }
  if (doc.persp.show) h += perspOverlay();
  for (const p of doc.pages) if (p.bleed) h += OL.box(grow(p, p.bleed), 'bleed');
  if (doc.out) h += OL.box(doc.out, 'outb');
  for (const g of doc.guides) { const s = toS(g.p, g.p); h += g.o === 'v' ? `<line x1="${s.x}" x2="${s.x}" y1="${-vx}" y2="${sz.h + vx}" class="guide"/>` : `<line y1="${s.y}" y2="${s.y}" x1="${-vx}" x2="${sz.w + vx}" class="guide"/>`; }
  for (const g of guidesLive) { const s = toS(g.p, g.p); h += g.o === 'v' ? `<line x1="${s.x}" x2="${s.x}" y1="${-vx}" y2="${sz.h + vx}" class="smart"/>` : `<line y1="${s.y}" y2="${s.y}" x1="${-vx}" x2="${sz.w + vx}" class="smart"/>`; }
  const its = S(), t = T[ui.tool];
  if (t !== T.mock) for (const it of its) { const f = find(it.id), c = f.layer.color; let q = ''; for (const l of leaves(it)) { if (l.type === 'text') { const b = textLayout(l).box; q += OL.path(tfSubs(l.m, tfSubs(mT(b.x, b.y), rectSubs(b.w, b.h, [0, 0, 0, 0])))); if (l.path) q += OL.path(tfSubs(l.m, [l.path])); if (l.area) q += OL.path(tfSubs(l.m, l.area)); q += colLines(l); } else if (isLeaf(l)) q += OL.path(geo(l)); else { const b = bounds(l); if (b) q += OL.box(b, 'sp'); } } h += `<g style="--lc:${c}">${q}</g>`; }
  if (t.points && its.length) for (const it of its) if (it.type === 'path') h += pointsOverlay(it);
  if (its.length && t.box) { const b = boundsAll(its); if (b) { h += OL.box(b); for (const k of handlesOf(b)) h += k.n === 'rot' ? `<line x1="${k.x}" y1="${k.y + 5}" x2="${k.x}" y2="${k.y + 20}" class="bx"/><circle cx="${k.x}" cy="${k.y}" r="5" class="hd"/>` : `<rect x="${k.x - 4}" y="${k.y - 4}" width="8" height="8" class="hd"/>`; } }
  bmOverlay(); h += anOv() + (t.overlay?.() || '') + calmOv() + lcOv() + awOv() + tedOverlay(); ov.innerHTML = h; if (tedId) placeTed();
}
function pointsOverlay(it) { let h = ''; it.subs.forEach((s, si) => s.pts.forEach((p, i) => { const k = `${it.id}:${si}:${i}`, on = ui.psel.has(k); const n = s.pts.length, near = on || ui.psel.has(`${it.id}:${si}:${(i + 1) % n}`) || ui.psel.has(`${it.id}:${si}:${(i + n - 1) % n}`); if (near) { if (p.ix || p.iy) { const q = { x: p.x + p.ix, y: p.y + p.iy }; h += OL.line(p, q) + OL.dot(q); } if (p.ox || p.oy) { const q = { x: p.x + p.ox, y: p.y + p.oy }; h += OL.line(p, q) + OL.dot(q); } } h += OL.pt(p, on); })); return h; }
function perspGeo() { const p = page(), g = doc.persp, hy = p.y + p.h * g.hy, vl = { x: p.x + p.w * (g.n === 1 ? .5 : g.vl), y: hy }, vr = { x: p.x + p.w * (g.n === 1 ? .5 : g.vr), y: hy }, vc = { x: p.x + p.w / 2, y: hy }; return { p, hy, vl, vr, vc }; }
function perspOverlay() { const { p, hy, vl, vr, vc } = perspGeo(); let h = OL.line({ x: Math.min(p.x, vl.x), y: hy }, { x: Math.max(p.x + p.w, vr.x), y: hy }, 'hor'); const n = 12; for (let i = 0; i <= n; i++) { const y = p.y + p.h * i / n, x = p.x + p.w * i / n; if (doc.persp.n === 1) { h += OL.line({ x, y: p.y }, vc, 'pg1') + OL.line({ x, y: p.y + p.h }, vc, 'pg2') + OL.line({ x: p.x, y }, vc, 'pg1') + OL.line({ x: p.x + p.w, y }, vc, 'pg1'); } else { h += OL.line({ x: vc.x, y }, vl, 'pg1') + OL.line({ x: vc.x, y }, vr, 'pg2'); } } if (doc.persp.n > 1) h += OL.line({ x: vc.x, y: p.y }, { x: vc.x, y: p.y + p.h }, 'hor'); if (doc.persp.n === 3) { const v3 = { x: vc.x, y: p.y + p.h * doc.persp.vv }; for (let i = 0; i <= n; i++) h += OL.line({ x: p.x + p.w * i / n, y: hy }, v3, 'pg3'); } return h; }
const rh = $('#rh'), rv = $('#rv');
function rulers() {
  if (!ui.rulers) return; const u = UNITS[doc.unit], dpr = devicePixelRatio || 1, css = getComputedStyle(rh), p0 = page(); let st = 1; for (const s of [.1, .5, 1, 2, 5, 10, 20, 50, 100, 200, 500, 1000, 5000]) { st = s; if (s * u * view.z >= 46) break; }
  for (const [c, hz] of [[rh, 1], [rv, 0]]) { const L = hz ? sz.w : sz.h; c.width = (hz ? L : 18) * dpr; c.height = (hz ? 18 : L) * dpr; const x = c.getContext('2d'); x.scale(dpr, dpr); x.strokeStyle = x.fillStyle = css.color; x.globalAlpha = .75; x.font = '9px system-ui'; x.lineWidth = 1; const o = hz ? p0.x : p0.y, v0 = hz ? view.x : view.y, a = Math.floor((v0 - o) / u / st) * st; x.beginPath(); if (!vrOn()) for (let v = a; ; v += st) { const s = (v * u + o - v0) * view.z; if (s > L) break; for (let k = 0; k < 10; k++) { const q = Math.round(s + k * st * u * view.z / 10) + .5, l = k ? k === 5 ? 6 : 3 : 18; if (hz) { x.moveTo(q, 18); x.lineTo(q, 18 - l); } else { x.moveTo(18, q); x.lineTo(18 - l, q); } } const t = String(+v.toFixed(1)); if (hz) x.fillText(t, s + 3, 9); else { x.save(); x.translate(9, s + 3); x.rotate(-Math.PI / 2); x.textAlign = 'right'; x.fillText(t, 0, 0); x.restore(); } } x.stroke(); }
}
new ResizeObserver(() => { const r = stage.getBoundingClientRect(), first = !sz.ok; sz = { w: r.width, h: r.height, ok: 1 }; if (doc) first ? fit(page()) : redraw(); }).observe(stage);

/* ---------- Fang ---------- */
function snap(p, o = {}) {
  let { x, y } = p, dx = 7 / view.z, dy = dx; guidesLive = []; const X = v => { const d = Math.abs(v - p.x); if (d < dx) { dx = d; x = v; return true; } }, Y = v => { const d = Math.abs(v - p.y); if (d < dy) { dy = d; y = v; return true; } };
  if (ui.snap.guide) { for (const g of doc.guides) g.o === 'v' ? X(g.p) : Y(g.p); for (const q of doc.pages) { [q.x, q.x + q.w / 2, q.x + q.w].forEach(X); [q.y, q.y + q.h / 2, q.y + q.h].forEach(Y); } }
  if (ui.snap.pt && !o.noPt) { let bd = 7 / view.z; for (const l of doc.layers) if (usable(l)) for (const { it } of walk(l.items)) if ((it.type === 'path' || o.all && isLeaf(it) && it.type !== 'text') && (o.all || !ui.sel.includes(it.id))) for (const s of geo(it)) for (const q of s.pts) { const d = Math.hypot(q.x - p.x, q.y - p.y); if (d < bd) { bd = d; x = q.x; y = q.y; dx = dy = 0; } } }
  if (ui.snap.grid) { const g = doc.grid.size, q = page(); if (x === p.x) x = q.x + Math.round((p.x - q.x) / g) * g; if (y === p.y) y = q.y + Math.round((p.y - q.y) / g) * g; } return { x, y };
}
let snapCache = null;
function snapMove(b, dx, dy) {
  guidesLive = []; const lim = 6 / view.z; snapCache ||= (() => { const xs = [], ys = [], add = r => { xs.push(r.x, r.x + r.w / 2, r.x + r.w); ys.push(r.y, r.y + r.h / 2, r.y + r.h); }; if (ui.snap.obj) for (const l of doc.layers) if (usable(l)) for (const i of l.items) if (!ui.sel.includes(i.id)) { const r = bounds(i); if (r) add(r); } if (ui.snap.guide) { doc.pages.forEach(add); doc.guides.forEach(g => (g.o === 'v' ? xs : ys).push(g.p)); } return { xs, ys }; })();
  const best = (v, L) => { let r = null; for (const a of v) for (const c of L) if (Math.abs(c - a) < (r ? Math.abs(r.d) : lim)) r = { d: c - a, p: c }; return r; }; const X = best([b.x + dx, b.x + b.w / 2 + dx, b.x + b.w + dx], snapCache.xs), Y = best([b.y + dy, b.y + b.h / 2 + dy, b.y + b.h + dy], snapCache.ys);
  if (X) { dx += X.d; guidesLive.push({ o: 'v', p: X.p }); } if (Y) { dy += Y.d; guidesLive.push({ o: 'h', p: Y.p }); }
  if (ui.snap.grid) { const g = doc.grid.size, q = page(); if (!X) dx = q.x + Math.round((b.x + dx - q.x) / g) * g - b.x; if (!Y) dy = q.y + Math.round((b.y + dy - q.y) / g) * g - b.y; } return [dx, dy];
}
const snap45 = (a, p) => { const d = Math.hypot(p.x - a.x, p.y - a.y), t = Math.round(Math.atan2(p.y - a.y, p.x - a.x) / (Math.PI / 4)) * Math.PI / 4; return { x: a.x + d * Math.cos(t), y: a.y + d * Math.sin(t) }; };

/* ---------- Treffer ---------- */
function hitTest(e, leaf) {
  const r = stage.getBoundingClientRect(); for (const [dx, dy] of [[0, 0], [3, 0], [-3, 0], [0, 3], [0, -3]]) for (const n of document.elementsFromPoint(...vrAus(e.sx, e.sy, r.left + dx, r.top + dy))) { if (!gLay.contains(n)) continue; let q = n.closest('[data-id]'); if (!q) continue; if (!leaf) while (q.parentNode.closest('[data-id]')) q = q.parentNode.closest('[data-id]'); const f = find(q.dataset.id); if (f && !f.it.lock) return f.it; }
  for (const l of doc.layers.slice().reverse()) if (usable(l)) for (const it of l.items.slice().reverse()) if (it.type === 'text' && !it.lock && !it.hide && inside(bounds(it), e.p)) return it; return null;
}
function hitPoint(e) {
  const R = 6 / view.z, its = S().filter(i => i.type === 'path'); for (const it of its) for (let si = 0; si < it.subs.length; si++) { const s = it.subs[si], n = s.pts.length; for (let i = 0; i < n; i++) { const p = s.pts[i], k = `${it.id}:${si}:`; if (ui.psel.has(k + i) || ui.psel.has(k + (i + 1) % n) || ui.psel.has(k + (i + n - 1) % n)) for (const h of ['o', 'i']) if ((p[h + 'x'] || p[h + 'y']) && Math.hypot(p.x + p[h + 'x'] - e.p.x, p.y + p[h + 'y'] - e.p.y) < R) return { it, si, i, h }; } }
  for (const it of its) for (let si = 0; si < it.subs.length; si++) for (let i = 0; i < it.subs[si].pts.length; i++) { const p = it.subs[si].pts[i]; if (Math.hypot(p.x - e.p.x, p.y - e.p.y) < R) return { it, si, i }; } return null;
}
function select(ids, add) { ids = ids.filter(Boolean); if (add) { const s = new Set(ui.sel); ids.forEach(i => s.has(i) ? s.delete(i) : s.add(i)); ui.sel = [...s]; } else ui.sel = ids; ui.psel.clear(); ui.attr = 0; ui.stop = 0; const f = ui.sel.length && find(ui.sel[ui.sel.length - 1]); if (f) { ui.layer = doc.layers.indexOf(f.layer); const a = targets()[0]?.attrs; if (a?.length) cur = clone(a); } refresh(); }
function addItem(it, sel = true) { let l = layer(); if (!usable(l)) { const i = doc.layers.findIndex(usable); if (i < 0) { doc.layers.push(l = mkLayer(spT('Ebene') + ' ' + (doc.layers.length + 1), '#e23b2e')); ui.layer = doc.layers.length - 1; } else { ui.layer = i; l = doc.layers[i]; } } l.items.push(it); if (sel) { ui.sel = [it.id]; ui.psel.clear(); } return it; }
function removeIds(ids) { for (const l of doc.layers) { const f = a => { for (let i = a.length - 1; i >= 0; i--) { if (ids.includes(a[i].id)) a.splice(i, 1); else if (a[i].type === 'group') { f(a[i].items); if (!a[i].items.length && !a[i].clip) a.splice(i, 1); } } }; f(l.items); } }
const setObj = (it, o) => { for (const k of Object.keys(it)) delete it[k]; Object.assign(it, clone(o)); };
const plainAttrs = L => clone(L).map(a => a.t === 'mesh' ? solid(a.n[0].c, a.alpha) : a.t === 'fluid' || a.t === 'gen' ? { ...a, L: [1, 0, 0, 1] } : (profOf(a) === 'own' && delete a.wp, a)), curAttrs = () => plainAttrs(cur), openAttrs = () => { const a = plainAttrs(cur).filter(q => q.k === 'stroke'); return a.length ? a : [stroke('#1c1c1e', 1)]; };
/* Transformation auf Originale anwenden */
const grab = () => S().filter(i => !i.lock).map(i => ({ id: i.id, o: clone(i) }));
const applyTo = (G, m, sc) => G.forEach(g => { const f = find(g.id); if (f) { setObj(f.it, g.o); xf(f.it, m, sc); } });
let toastT; function toast(s) { const t = $('#toast'); t.textContent = s; t.hidden = false; clearTimeout(toastT); toastT = setTimeout(() => t.hidden = true, 3200); }
