'use strict';
/* Serienbilder: aus einer Vorlage (der aktuellen Seite) und einer Tabelle viele Karten machen.
   {Spalte} oder «Spalte» steht für den Wert der Zeile: in Texten, in QR- und Strichcodes und als Name eines Objekts.
   Ein so benanntes Objekt bekommt das Bild oder die Farbe aus der Spalte. {#} zählt hoch, {###} mit führenden Nullen.
   Tabelle und Einstellungen liegen im Dokument unter doc.serie, die Fotos nur im Speicher (SE.files). */
const SE = { files: new Map(), made: new Map(), im: new Map() };
const SERX = /\{\{([^{}\n]{1,60})\}\}|\{([^{}\n]{1,60})\}|«([^«»\n]{1,60})»/g, SEPIC = /\.(jpe?g|png|webp|gif|svg|avif|bmp|heic|tiff?)$/i;
const SEMM = UNITS.mm;
/* Etikettenbogen: Breite, Höhe, Rand links, Rand oben, Schritt waagerecht und senkrecht in mm, Spalten, Zeilen, Blatt */
const SELAB = {
  c32011: ['Visitenkarten 85 × 54 (Avery C32011)', 85, 54, 15, 13.5, 95, 54, 2, 5], l3474: ['Etiketten 70 × 37 (Avery 3474)', 70, 37.1, 0, 0, 70, 37.1, 3, 8], l3475: ['Etiketten 70 × 36 (Avery 3475)', 70, 36, 0, 4.5, 70, 36, 3, 8], l7160: ['Etiketten 63,5 × 38,1 (Avery L7160)', 63.5, 38.1, 7.2, 15.15, 66.04, 38.1, 3, 7], l7159: ['Etiketten 63,5 × 33,9 (Avery L7159)', 63.5, 33.9, 7.2, 12.9, 66.04, 33.9, 3, 8], l7163: ['Etiketten 99,1 × 38,1 (Avery L7163)', 99.1, 38.1, 4.65, 15.15, 101.6, 38.1, 2, 7], l7165: ['Etiketten 99,1 × 67,7 (Avery L7165)', 99.1, 67.7, 4.65, 13.1, 101.6, 67.7, 2, 4], l3425: ['Etiketten 105 × 57 (Avery 3425)', 105, 57, 0, 6, 105, 57, 2, 5], l7651: ['Etiketten 38,1 × 21,2 (Avery L7651)', 38.1, 21.2, 4.65, 10.7, 40.64, 21.2, 5, 13], u5160: ['US-Etiketten 2,63 × 1 Zoll (Avery 5160)', 66.68, 25.4, 4.78, 12.7, 69.85, 25.4, 3, 10, 215.9, 279.4], u5371: ['US-Visitenkarten 3,5 × 2 Zoll (Avery 5371)', 88.9, 50.8, 19.05, 12.7, 88.9, 50.8, 2, 5, 215.9, 279.4]
};
const SEPAP = { a4: ['A4', 210, 297], a3: ['A3', 297, 420], a5: ['A5', 148, 210], us: ['US Letter', 215.9, 279.4], own: ['Eigenes Maß'] };
const seOpt = () => ({ m: 'bogen', bk: '', pa: 'a4', or: 'auto', pw: 210, ph: 297, mg: 10, gx: 0, gy: 0, mk: 'marken', fi: 1, qty: '', nr: 1, cnt: 10, leer: true, klein: true, bild: 'mitte', name: '', nach: '' });
const seNew = () => ({ cols: [], rows: [], o: seOpt() });
const seKey = s => s.normalize('NFC').trim().toLowerCase();
const seToks = s => [...String(s || '').matchAll(SERX)].map(m => ({ a: m.index, b: m.index + m[0].length, k: m[1] ?? m[2] ?? m[3] }));
const seOnly = s => { const t = seToks(String(s || '').trim()); return t.length === 1 && t[0].a === 0 && t[0].b === String(s).trim().length ? t[0].k : null; };
/* Wert eines Platzhalters, undefined = kein bekannter Name */
function seVal(X, k) { if (/^#+$/.test(k.trim())) return String(X.nr).padStart(k.trim().length, '0'); const i = X.ix.get(seKey(k)); return i === undefined ? undefined : String(X.row[i] ?? '').trim(); }
const seFill = (s, X) => { let o = '', p = 0; for (const t of seToks(s)) { const v = seVal(X, t.k); if (v === undefined) { X.w.unb.add(t.k); continue; } o += s.slice(p, t.a) + v; p = t.b; } return o + s.slice(p); };
/* Text einsetzen, die Formatierung des Platzhalters bleibt. Zeilen, von denen nichts übrig bleibt, fallen weg. Liefert, ob sich etwas geändert hat */
function seText(it, X) {
  if (!SERX.test(it.text)) { SERX.lastIndex = 0; return false; } SERX.lastIndex = 0; let hit = false; const L = []; { let a = 0; for (const l of it.text.split('\n')) { L.push([a, a + l.length]); a += l.length + 1; } }
  for (const [a, b] of L.reverse()) {
    const T1 = seToks(it.text.slice(a, b)).map(t => ({ ...t, v: seVal(X, t.k) })); for (const t of T1) if (t.v === undefined) X.w.unb.add(t.k); const K1 = T1.filter(t => t.v !== undefined); if (!K1.length) continue; hit = true; let e = b;
    for (const t of K1.reverse()) { let x = a + t.a, y = a + t.b; if (!t.v) { /* doppelte Leerstelle vermeiden */ if (/[ \u00a0]/.test(it.text[y] || '') && y < e && (x === a || /\s/.test(it.text[x - 1]))) y++; else if (y === e && x > a && it.text[x - 1] === ' ') x--; } spliceText(it, x, y, t.v); e += t.v.length - (y - x); }
    if (X.o.leer && K1.every(t => !t.v) && !it.text.slice(a, e).replace(/[\s,;:·|/–-]/g, '')) e < it.text.length ? spliceText(it, a, e + 1, '') : spliceText(it, Math.max(0, a - 1), e, '');
  } return hit;
}
/* ---------- Bilder und Farben ---------- */
const seFile = v => { const b = seKey(v.split(/[\\/]/).pop()); return b && (SE.files.get(b) || SE.files.get(b.replace(/\.\w+$/, '')) || null); };
function seAddFiles(L) { let n = 0; for (const f of L) if (/^image\//.test(f.type) || SEPIC.test(f.name)) { const k = seKey(f.name), e = { f, id: uid() }; SE.files.set(k, e); SE.files.set(k.replace(/\.\w+$/, ''), e); n++; } return n; }
/* Fotos einer Karte bereitlegen, wenige gleichzeitig im Speicher halten */
async function seLoad(e) { if (SE.im.has(e.id)) { const i = SE.im.get(e.id); SE.im.delete(e.id); SE.im.set(e.id, i); return; } if (e.bad) return; const u = URL.createObjectURL(e.f), im = new Image(); im.src = u; try { await im.decode(); } catch { e.bad = true; } URL.revokeObjectURL(u); if (!e.bad && !(im.naturalWidth > 0)) e.bad = true; if (e.bad) return; SE.im.set(e.id, im); while (SE.im.size > 16) SE.im.delete(SE.im.keys().next().value); }
/* Ausschnitt in Druckauflösung als Eintrag in assets */
function seAsset(e, w, h, how) {
  const im = SE.im.get(e.id); if (!im) return null; const iw = im.naturalWidth, ih = im.naturalHeight; let sx = 0, sy = 0, sw = iw, sh = ih; if (how !== 'ganz') { const q = w / h; if (iw / ih > q) { sw = ih * q; sx = (iw - sw) / 2; } else { sh = iw / q; sy = (ih - sh) * (how === 'oben' ? .12 : .5); } } else { const k = Math.min(w / iw, h / ih); w = iw * k; h = ih * k; }
  const px = /svg/.test(e.f.type) ? 1e9 : sw, W = Math.max(1, Math.round(Math.min(px, w / 72 * 300, 3000))), H = Math.max(1, Math.round(W * sh / sw)), k = [e.id, W, H, how].join('|'); let id = SE.made.get(k); if (!id || !assets[id]) { const c = document.createElement('canvas'); c.width = W; c.height = H; const g = c.getContext('2d'); g.imageSmoothingQuality = 'high'; g.drawImage(im, sx, sy, sw, sh, 0, 0, W, H); id = uid(); assets[id] = /jpe?g|heic/i.test(e.f.type + e.f.name) ? c.toDataURL('image/jpeg', .92) : c.toDataURL('image/png'); SE.made.set(k, id); } return { id, w, h };
}
const SECOL = { rot: '#e2231a', blau: '#1f5fd1', 'grün': '#2f9e44', gelb: '#ffd43b', schwarz: '#000000', weiss: '#ffffff', 'weiß': '#ffffff', grau: '#868e96', braun: '#8a5a34', rosa: '#f783ac', violett: '#7b4fb5', lila: '#9c6ade', 'türkis': '#1c9c9a', crvena: '#e2231a', plava: '#1f5fd1', zelena: '#2f9e44', 'žuta': '#ffd43b', crna: '#000000', bijela: '#ffffff', siva: '#868e96' };
let seCx = null; function seColor(v) { v = v.trim(); const k = v.toLowerCase(); if (SECOL[k]) return SECOL[k]; if (/^[0-9a-f]{6}$/i.test(v)) return '#' + k; if (!/^(#[0-9a-f]{3}|#[0-9a-f]{6}|[a-z]{3,20}|rgb\([\d\s,.%]+\))$/i.test(v)) return null; seCx ||= document.createElement('canvas').getContext('2d'); seCx.fillStyle = '#123456'; seCx.fillStyle = v; const a = seCx.fillStyle; seCx.fillStyle = '#654321'; seCx.fillStyle = v; return a === seCx.fillStyle && /^#[0-9a-f]{6}$/.test(a) ? a : null; }
/* Objekt mit einem Platzhalter als Namen. Liefert null, wenn es wegfällt */
function seObj(it, k, X) {
  const v = seVal(X, k); if (v === undefined) { X.w.unb.add(k); return it; } const e = v && seFile(v), c = v && !e && seColor(v); it.name = v || it.name; if (!v) return null;
  if (c) { for (const { it: q } of walk([it])) if (isLeaf(q) && q.attrs) { const i = q.attrs.findIndex(a => a.k === 'fill'), n = solid(c, q.attrs[i]?.alpha ?? 1); if (i < 0) q.attrs.unshift(n); else q.attrs[i] = n; } return it; }
  if (!e || e.bad || !SE.im.has(e.id)) { X.w.bild.add(v); return it; }
  if (it.type === 'image') { const sx = Math.hypot(it.m[0], it.m[1]) || 1, sy = Math.hypot(it.m[2], it.m[3]) || 1, r = seAsset(e, it.w * sx, it.h * sy, X.o.bild), w = r.w / sx, h = r.h / sy; it.m = mul(it.m, mT((it.w - w) / 2, (it.h - h) / 2)); it.w = w; it.h = h; it.asset = r.id; return it; }
  const grp = !isLeaf(it), b = bounds(it), clip = grp ? mk('rect', { w: b.w, h: b.h, r: [0, 0, 0, 0], m: mT(b.x, b.y) }, []) : { ...clone(it), id: uid(), fx: [], op: 1, bm: 'normal' }; if (!b?.w || !b.h) return it; delete clip.name; delete clip.mask; clip.attrs = (clip.attrs || []).filter(a => a.k !== 'fill');
  const r = seAsset(e, b.w, b.h, X.o.bild), im = mk('image', { asset: r.id, w: r.w, h: r.h, m: mT(b.x + (b.w - r.w) / 2, b.y + (b.h - r.h) / 2) }, []), g = mk('group', { items: [im], clip, name: v }, [], { fx: it.fx || [], op: it.op ?? 1, bm: it.bm || 'normal' }); g.id = it.id; if (it.mask) g.mask = it.mask; if (it.wo !== undefined) g.wo = it.wo; return g;
}
/* QR- und Strichcode: neuer Inhalt, gleiche Breite wie in der Vorlage */
function seCode(it, X) {
  if (!seToks(it.text).length) return it; const w0 = codeWidth(it), t = seFill(it.text, X).trim(), all = seToks(it.text).filter(q => seVal(X, q.k) !== undefined); if (!all.length) return it; if (!t || all.every(q => !seVal(X, q.k))) return null;
  const n = { ...it, text: t }; try { const b = it.sym === 'qr' ? qrMods(t, it.ec) : barBits(it.sym, t); if (typeof b === 'string') { X.w.code.set(t, b); return null; } } catch { X.w.code.set(t, 'Der Text ist zu lang für einen QR-Code'); return null; } it.text = t; const k = w0 / codeWidth(n); it.m = mul(it.m, mS(k, k)); if (it.sym !== 'qr') it.h = (it.h || 50) / k; return it;
}
function seItem(it, X) {
  const nm = it.name && seOnly(it.name); if (nm !== null && nm !== undefined && nm !== '' && it.type !== 'text') { const r = seObj(it, nm, X); if (r !== it || !r) return r; }
  if (it.type === 'text') { if (seText(it, X)) { X.tx.push(it); if (!it.text.trim() && !it.chain) return null; } return it; }
  if (it.type === 'live' && it.kind === 'code') return seCode(it, X);
  if (it.type === 'sym' && !soOf(it) && seHas(sym(it.sym)?.items)) { const g = mk('group', { items: dupAll(symItems(it)), name: it.name }, [], { fx: it.fx || [], op: it.op ?? 1, bm: it.bm || 'normal' }); if (it.mask) g.mask = it.mask; if (it.wo !== undefined) g.wo = it.wo; g.id = it.id; it = g; }
  if (it.items) { it.items = it.items.map(c => seItem(c, X)).filter(Boolean); if (!it.items.length && !it.clip) return null; if (it.type === 'blend' && it.items.length < 2) return it.items[0]; } return it;
}
const seHas = L => { SERX.lastIndex = 0; const r = !!L && SERX.test(JSON.stringify(L)); SERX.lastIndex = 0; return r; };
/* Kurz so tun, als bestünde das Dokument nur aus diesen Objekten: verkettete Texte, Verbinder und Umfließen beziehen sich dann auf die Karte */
function seWith(items, f) { const keep = doc; doc = { ...keep, layers: [{ ...mkLayer('', '#000000'), items }], masters: [] }; FINDM.clear(); try { return f(); } finally { doc = keep; FINDM.clear(); } }

/* ---------- Vorlage ---------- */
/* Objekte der Vorlagenseite, auf 0,0 geschoben */
function seSource(pg) {
  return anReal(() => { const L = doc.layers.filter(l => l.vis && l.print).flatMap(l => l.items).filter(i => !i.hide), R = [], M = pg.master && doc.masters.find(q => q.id === pg.master); if (M) R.push(...dupAll(L.filter(i => onPage(i, M))).map(i => xf(i, mT(-M.x, -M.y), 1))); const ids = new Set(), own = L.filter(i => { const b = bounds(i), y = b && (hits(b, pg) || onPage(i, pg)); if (y) for (const r of walk([i])) ids.add(r.it.id); return y; }); R.push(...clone(own.filter(i => i.type !== 'conn' || ids.has(i.a) && ids.has(i.b))).map(i => xf(i, mT(-pg.x, -pg.y), 1))); for (const { it } of walk(R)) delete it.an; return R; });
}
/* Alle Platzhalter der Vorlage: Name → wo benutzt (t Text, o Objekt, c Code) */
function seUsed(src) { const U = new Map(), add = (k, w) => { k = /^#+$/.test(k.trim()) ? '#' : seKey(k); if (!U.has(k)) U.set(k, new Set()); U.get(k).add(w); }, go = L => { for (const { it } of walk(L)) { if (it.type === 'text') seToks(it.text).forEach(t => add(t.k, 't')); else { const n = it.name && seOnly(it.name); if (n) add(n, 'o'); } if (it.kind === 'code') seToks(it.text).forEach(t => add(t.k, 'c')); if (it.type === 'sym' && !soOf(it)) go(sym(it.sym)?.items || []); } }; go(src); return U; }
const seWarn = () => ({ unb: new Set(), bild: new Set(), code: new Map(), klein: 0, eng: 0 });
/* Zu langen Text verkleinern: in Rahmen, an Pfaden und am Rand der Karte */
function seShrink(it, pw, ph, X) {
  const one = () => { if (it.path) return it.path.closed ? layoutText({ ...it, path: undefined }).box.w <= lut(it.path).len : layoutText({ ...it, path: undefined }).box.w <= lut(it.path).len * (1 - (it.align === 'l' ? (it.off || 0) / 100 : 0)); if (it.h || it.area) return !textLayout(it).over; const g = Math.min(2.5 * SEMM, Math.min(pw, ph) * .05), b = bounds(it); return b.x >= g - .01 && b.y >= -.01 && b.x + b.w <= pw - g + .01 && b.y + b.h <= ph + .01; };
  if (it.link || one()) return; if (!X.o.klein) { X.w.eng++; return; } const o = clone(it), at = k => { for (const q of Object.keys(it)) delete it[q]; Object.assign(it, clone(o)); if (k < 1) { const f = { w: it.w, h: it.h, gut: it.gut }; scaleText(it, k); for (const q in f) if (f[q] !== undefined) it[q] = f[q]; } return one(); };
  let lo = .35, hi = 1; if (!at(lo)) { X.w.eng++; /* liegt schon die Vorlage außerhalb, hilft Verkleinern nicht */ if (!it.h && !it.area && !it.path) at(1); return; } for (let i = 0; i < 7; i++) { const m = (lo + hi) / 2; at(m) ? lo = m : hi = m; } at(lo); X.w.klein++;
}
/* Eine Karte: Kopien der Vorlage mit eingesetzten Werten. Die Fotos müssen mit sePics geladen sein */
function seCard(S1, src, c, pg, w) { const X = { ix: S1.ix, row: c.row, nr: c.nr, o: S1.o, w, tx: [] }, L = seWith(clone(src), () => { const R = doc.layers[0].items.map(i => seItem(i, X)).filter(Boolean); doc.layers[0].items = R; FINDM.clear(); for (const t of X.tx) seShrink(t, pg.w, pg.h, X); return R; }); return L; }
async function sePics(S1, U, c) { for (const [k, w] of U) if (w.has('o')) { const i = S1.ix.get(k), e = i !== undefined && c.row[i] && seFile(String(c.row[i])); if (e) await seLoad(e); } }
/* Liste der Karten: Anzahl aus der Spalte, fortlaufende Nummer */
function seCards(S) {
  const R = S.rows.filter(r => r.some(c => String(c).trim())), q = S.o.qty === '' ? -1 : S.cols.findIndex(c => c === S.o.qty), L = [], nr = Math.round(+S.o.nr) || 0; const src = R.length ? R : Array.from({ length: clamp(Math.round(+S.o.cnt) || 1, 1, 5000) }, () => []);
  for (const row of src) { let n = 1; if (q >= 0 && R.length) { const v = String(row[q]).trim(), z = parseInt(v, 10); n = v && isFinite(z) ? clamp(z, 0, 5000) : 1; } for (let i = 0; i < n && L.length < 5001; i++) L.push({ row, nr: nr + L.length, i: S.rows.indexOf(row) }); } return L;
}
/* ---------- Bogen ---------- */
function sePlan(S, pg) {
  const o = S.o, w = pg.w, h = pg.h; if (o.m !== 'bogen') return { W: w, H: h, n: 1, k: 1, cells: [{ x: 0, y: 0, cw: w, ch: h, c: 0 }], gx: 0, gy: 0 };
  const L = SELAB[o.pa]; if (L) { const [, cw, ch, l, t, dx, dy, nx, ny, W = 210, H = 297] = L, M = SEMM, k0 = Math.min(cw * M / w, ch * M / h), k = Math.abs(k0 - 1) < .012 ? 1 : k0, cells = []; for (let j = 0; j < ny; j++) for (let i = 0; i < nx; i++) cells.push({ x: (l + i * dx) * M, y: (t + j * dy) * M, cw: cw * M, ch: ch * M, c: i }); return { W: W * M, H: H * M, n: cells.length, nx, ny, k, cells, lab: 1, gx: (dx - cw) * M, gy: (dy - ch) * M }; }
  const P0 = SEPAP[o.pa] || SEPAP.a4, own = o.pa === 'own', A = own ? [+o.pw || 210, +o.ph || 297] : [P0[1], P0[2]], pos = v => Math.max(0, +v || 0) * SEMM, mg = pos(o.mg), gx = pos(o.gx), gy = pos(o.gy);
  const one = (W, H) => { const nx = Math.max(0, Math.floor((W - 2 * mg + gx) / (w + gx) + 1e-4)), ny = Math.max(0, Math.floor((H - 2 * mg + gy) / (h + gy) + 1e-4)), x0 = (W - nx * w - (nx - 1) * gx) / 2, y0 = (H - ny * h - (ny - 1) * gy) / 2, cells = []; for (let j = 0; j < ny; j++) for (let i = 0; i < nx; i++) cells.push({ x: x0 + i * (w + gx), y: y0 + j * (h + gy), cw: w, ch: h, c: i }); return { W, H, n: cells.length, nx, ny, k: 1, cells, gx, gy }; };
  const a = Math.min(...A) * SEMM, b = Math.max(...A) * SEMM, p = one(a, b), q = one(b, a); return own ? one(A[0] * SEMM, A[1] * SEMM) : o.or === 'p' ? p : o.or === 'l' ? q : q.n > p.n ? q : p;
}
/* Kartenteile eines Bogens: welche Karte auf welchem Platz, Rückseite spiegelbildlich */
function seSheet(S, P0, N, s) { const f = S.o.m === 'bogen' ? clamp(Math.round(+S.o.fi) || 1, 1, P0.n) - 1 : 0, L = []; for (let i = 0; i < P0.n; i++) { const c = s * P0.n + i - f; if (c >= 0 && c < N) L.push([c, P0.cells[i]]); } return L; }
const seSheets = (S, P0, N) => Math.ceil((N + (S.o.m === 'bogen' ? clamp(Math.round(+S.o.fi) || 1, 1, P0.n) - 1 : 0)) / P0.n);
/* Karte an ihren Platz: verschieben, bei Etiketten einpassen, Überstehendes abschneiden */
function sePut(items, cell, P0, pg, back, name) {
  const x = back ? P0.W - cell.x - cell.cw : cell.x, k = P0.k, M = [k, 0, 0, k, x + (cell.cw - pg.w * k) / 2, cell.y + (cell.ch - pg.h * k) / 2], wo = items.some(i => i.wo !== undefined); for (const i of items) xf(i, M, k); if (!items.length) return []; if (wo) return items;
  const single = P0.n === 1 && !P0.nx, bl = pg.bleed || 0, bx1 = single ? bl : Math.min(bl, P0.gx / 2), by1 = single ? bl : Math.min(bl, P0.gy / 2), B = { x: M[4] - bx1, y: M[5] - by1, w: pg.w * k + 2 * bx1, h: pg.h * k + 2 * by1 }, over = seWith(items, () => items.some(i => { const b = visBounds(i) || bounds(i); return b && (b.x < B.x - .05 || b.y < B.y - .05 || b.x + b.w > B.x + B.w + .05 || b.y + b.h > B.y + B.h + .05); }));
  const sp = i => i.adjl || i.bm && i.bm !== 'normal' || i.type === 'group' && !i.iso && i.items.some(sp), g = mk('group', { items, name }, []); if (items.some(sp)) g.iso = 1; if (over) g.clip = mk('rect', { w: B.w, h: B.h, r: [0, 0, 0, 0], m: mT(B.x, B.y) }, []); return [g];
}
/* Schnittmarken im Rand oder Linien um jede Karte, gemeinsame Kanten nur einmal */
function seMarks(S, P0, used, back) {
  if (S.o.m !== 'bogen' || P0.lab || S.o.mk === 'keine' || !used.length) return []; const C1 = used.map(([, c]) => ({ x: back ? P0.W - c.x - c.cw : c.x, y: c.y, w: c.cw, h: c.ch })), seg = new Map(), add = (a, b, c, d) => { const k = [a, b, c, d].map(v => Math.round(v * 20)).join(); if (!seg.has(k)) seg.set(k, polySub([{ x: a, y: b }, { x: c, y: d }], false)); };
  if (S.o.mk === 'linien') for (const c of C1) { add(c.x, c.y, c.x + c.w, c.y); add(c.x, c.y + c.h, c.x + c.w, c.y + c.h); add(c.x, c.y, c.x, c.y + c.h); add(c.x + c.w, c.y, c.x + c.w, c.y + c.h); }
  else { const A = P0.cells, x0 = Math.min(...A.map(c => c.x)), y0 = Math.min(...A.map(c => c.y)), x1 = Math.max(...A.map(c => c.x + c.cw)), y1 = Math.max(...A.map(c => c.y + c.ch)), of = 1.5 * SEMM, ln = 5 * SEMM, e = 2 * SEMM; for (const x of new Set(C1.flatMap(c => [c.x, c.x + c.w]))) { const a = Math.max(e, y0 - of - ln), b = Math.min(P0.H - e, y1 + of + ln); if (y0 - of - a > 2) add(x, a, x, y0 - of); if (b - y1 - of > 2) add(x, y1 + of, x, b); } const X0 = back ? P0.W - x1 : x0, X1 = back ? P0.W - x0 : x1; for (const y of new Set(C1.flatMap(c => [c.y, c.y + c.h]))) { const a = Math.max(e, X0 - of - ln), b = Math.min(P0.W - e, X1 + of + ln); if (X0 - of - a > 2) add(a, y, X0 - of, y); if (b - X1 - of > 2) add(X1 + of, y, b, y); } }
  return seg.size ? [mkPath([...seg.values()], [stroke('#000000', .25)], { name: spT('Schnittmarken') })] : [];
}
/* Alles bauen. say(fertig, gesamt) meldet den Stand und liefert false zum Abbrechen */
async function seBuild(S, say) {
  const S1 = { ...S, ix: new Map(S.cols.map((c, i) => [seKey(c), i])) }, cards = seCards(S), w = seWarn(), front = page(), P0 = sePlan(S, front), back = S.o.bk !== '' && doc.pages[+S.o.bk] !== front ? doc.pages[+S.o.bk] : null, sides = [front, ...(back ? [back] : [])]; if (!P0.n) throw new Error('Die Karte ist größer als der Bogen. Wähle ein größeres Papier, weniger Rand oder „Eine Seite je Karte“.');
  const Q = sides.map(p => { const src = seSource(p); return { p, src, U: seUsed(src) }; }), N = seSheets(S, P0, cards.length), lay = mkLayer(spT('Karten'), '#2f7de1'), ml = mkLayer(spT('Schnittmarken'), '#e23b2e'), pages = [], per = Math.max(1, Math.round(Math.sqrt(N * sides.length * P0.H / P0.W / 1.0))), nc = back ? per + per % 2 : per, nameI = S.cols.indexOf(S.o.name), bl = S.o.m === 'bogen' ? 0 : front.bleed || 0; let t = performance.now(), n = 0;
  await Promise.all(Q.flatMap(q => [...walk(q.src)]).filter(r => r.it.type === 'text').map(r => loadFonts(r.it)));
  for (let s = 0; s < N; s++) for (const [bi, q] of Q.entries()) {
    const no = pages.length, X = no % nc * (P0.W + 40 + 2 * bl), Y = Math.floor(no / nc) * (P0.H + 40 + 2 * bl), L = seSheet(S, P0, cards.length, s), c0 = cards[L[0]?.[0]], nm = S.o.m === 'bogen' ? spT('Druckbogen') + ' ' + (s + 1) : (nameI >= 0 && String(c0.row[nameI] || '').trim() || spT('Karte') + ' ' + String(c0.nr).padStart(String(cards[cards.length - 1].nr).length, '0')); const pn = mkPage(X, Y, P0.W, P0.H, nm + (bi ? ' ' + spT('Rückseite') : '')); if (bl) pn.bleed = bl; pages.push(pn);
    for (const [ci, cell] of L) { const c = cards[ci]; await sePics(S1, q.U, c); const its = seCard(S1, q.src, c, q.p, w), g = sePut(seWith(its, () => dupAll(its)), cell, P0, q.p, bi === 1, nameI >= 0 ? String(c.row[nameI] || '') : c.row.filter(v => String(v).trim()).slice(0, 2).join(' ') || spT('Karte') + ' ' + c.nr); for (const i of g) lay.items.push(xf(i, mT(X, Y), 1)); n++; if (performance.now() - t > 60) { if (say && say(n, cards.length * sides.length) === false) return null; await ladePause(); t = performance.now(); } }
    for (const i of seMarks(S, P0, L, bi === 1)) ml.items.push(xf(i, mT(X, Y), 1));
  }
  const d = clone({ ...doc, layers: [], pages: [], masters: [], guides: [] }); delete d.serie; delete d.anim; d.out = null; d.pages = pages; d.layers = [lay, ...(ml.items.length ? [ml] : [])]; d.name = freeName(doc.name + ' ' + spT('Serie')); return { d, w, P0, N, cards: cards.length };
}
