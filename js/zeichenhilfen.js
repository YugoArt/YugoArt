'use strict';
/* Kontur innen oder außen, Tropfenpinsel, ähnliche Objekte gemeinsam bearbeiten, Auswahl merken, Fläche messen, Raster und Blendenfleck */

/* ---------- Lage der Kontur (a.lg = in | out) ---------- */
/* Doppelt breit gezeichnet und an der Form abgeschnitten, so bleiben Strichelung und Ecken genau */
function lgHtml(a, subs, it, C) {
  const cl = subs.filter(s => s.closed), op = subs.filter(s => !s.closed), a2 = { ...a, width: a.width * 2, lg: '' }; let h = op.length ? strokeHtml({ ...a, lg: '' }, op, it, C) : ''; if (!cl.length) return h;
  const i = nid(), nz = it.fr === 'nonzero', F = nz && cl.length > 1 && a.lg === 'out' ? fromPaper(toPaper(cl, 'nonzero').unite(undefined, { insert: false })) : cl, b = grow(subsBounds(cl), a.width * 9 + 5), d = (a.lg === 'out' ? `M${n3(b.x)} ${n3(b.y)}H${n3(b.x + b.w)}V${n3(b.y + b.h)}H${n3(b.x)}Z` : '') + toD(F);
  return h + `<defs><clipPath id="${i}"><path d="${d}" clip-rule="${nz && a.lg === 'in' ? 'nonzero' : 'evenodd'}"/></clipPath></defs><g clip-path="url(#${i})">${strokeHtml(a2, cl, it, C)}</g>`;
}
function lgOutline(subs, a) {
  const cl = subs.filter(s => s.closed), op = subs.filter(s => !s.closed), out = op.length ? strokeOutline(op, { ...a, lg: '' }) : []; if (!cl.length) return out;
  const S0 = ClipperLib.Clipper.SimplifyPolygons(toClip(flat(strokeOutline(cl, { ...a, width: a.width * 2, lg: '' }))), 1), F = ClipperLib.Clipper.SimplifyPolygons(toClip(flat(cl)), 0); return [...out, ...fromClip(clipDo(S0, F, a.lg === 'in' ? 0 : 2)).filter(p => p.length > 2).map(p => refit(p, .05))];
}

/* ---------- Tropfenpinsel ---------- */
Object.assign(ui.opt, { blW: 18, blMerge: true });
T.blob = { n: 'Tropfenpinsel (Blob Brush)', key: '', opts: 'blob', tip: 'Malt Flächen statt Linien, in der Füllfarbe. Was sich mit gleicher Farbe berührt, wird eine Form.',
  col: () => curFill() || cur.find(a => a.k === 'fill' && a.stops)?.stops[0].c || brushColor(),
  down(e) { D = { pts: [{ ...e.p, w: e.pen ? e.pr : .5 }] }; redraw(); }, drag(e) { if (!D?.pts) return; const l = D.pts[D.pts.length - 1]; if (len(l, e.p) * view.z < 2) return; D.pts.push({ ...e.p, w: e.pen ? e.pr : .5 }); redraw(); },
  shape(fin) {
    const f = D.pts, W = ui.opt.blW, ws = f.map(p => p.w), va = Math.max(...ws) - Math.min(...ws) > .04; if (f.length < 2) return ellSubs(W, W, 0, 360, 'pie').map(s => tfSubs(mT(f[0].x - W / 2, f[0].y - W / 2), [s])[0]);
    if (!fin || va) return sweep(f, va ? f.map(p => Math.max(.3, W * p.w * 2)) : W, 1, 0).map(p => fin ? refit(p, .12) : polySub(p)); const p = new paper.Path({ insert: false, segments: f.map(q => [q.x, q.y]) }), k = ui.opt.brSm / 10; p.simplify(Math.max(.05, k * k) / (view.z * view.z)); return strokeOutline(fromPaper(p), { width: W, cap: 'round', join: 'round' });
  },
  up() {
    if (!D?.pts) return; let subs = this.shape(true); const c = this.col(); D = null; if (!subs.length) return redraw(); const keep = cur, L = layer().items, no = new Set(), b = subsBounds(subs);
    if (ui.opt.blMerge) { let P0 = toPaper(subs, 'nonzero').unite(undefined, NOI); for (let i = L.length - 1; i >= 0; i--) { const t = L[i], q = !t.hide && bounds(t); if (!q || !hits(q, b)) continue; const A = (t.attrs || []).filter(a => a.on); if (t.type !== 'path' || t.lock || t.mask || t.an || t.op < 1 || t.bm && t.bm !== 'normal' || t.fx?.length || A.length !== 1 || A[0].k !== 'fill' || A[0].t !== 'solid' || A[0].color !== c || A[0].alpha < 1 || foX(A[0]) || t.subs.some(s => !s.closed)) break; const o = closedPaper(t); if (!o.intersects(P0) && paperArea(o.intersect(P0, NOI)) < .01) continue; P0 = P0.unite(o, NOI); no.add(t.id); } if (no.size) { subs = fromPaper(P0); removeIds([...no]); } }
    const it = addItem(mkPath(subs, [solid(c)], { fr: 'nonzero' }), false); if (no.size) it.fr = 'evenodd'; ui.sel = []; cur = keep; commit();
  },
  cancel() { D = null; }, overlay() { const s = D?.pts ? `<g transform="scale(${view.z}) translate(${-view.x} ${-view.y})"><path d="${toD(this.shape())}" fill="${this.col()}" fill-rule="nonzero"/></g>` : ''; return s + (this.h ? (q => `<circle cx="${q.x}" cy="${q.y}" r="${Math.max(1.5, ui.opt.blW / 2 * view.z)}" class="sp"/>`)(toS(this.h.x, this.h.y)) : ''); }, move(e) { this.h = e.p; redraw(); }, leave() { this.h = null; } };

/* ---------- Ähnliche Objekte gemeinsam bearbeiten ---------- */
let SIM = null; /* { doc, lead, ids } */
const simOn = () => SIM && SIM.t === TAB.id && ui.sel.length === 1 && ui.sel[0] === SIM.lead && find(SIM.lead) ? SIM : null;
function simSig(it) { const G = leaves(it).map(l => [l.type === 'image' ? 'i' + l.asset : 'g', isLeaf(l) ? geo(l) : rectSubs(1, 1, [0, 0, 0, 0])]), b = bounds(it); if (!b || !(b.w > .01 || b.h > .01)) return null; const z = Math.max(b.w, b.h); return { k: leaves(it).map(l => l.type === 'image' ? l.asset : isLeaf(l) ? 'x' : l.type + (l.sym || l.kind || '')).join() + '|' + G.map(g => g[1].map(s => s.pts.length + (s.closed ? 'c' : 'o')).join()).join(';'), z, v: [b.w / z, b.h / z, ...G.flatMap(g => g[1].flatMap(s => s.pts.flatMap(p => [(p.x - b.x) / z, (p.y - b.y) / z, p.ox / z, p.oy / z])))] }; }
function simStart() {
  if (simOn()) return simEnd(); const s = S(); if (s.length !== 1) return toast('Bitte genau ein Objekt auswählen'); const A = simSig(s[0]); if (!A) return toast('Bitte genau ein Objekt auswählen'); const ids = [], go = L => { for (const it of L) { if (it === s[0]) continue; const B = it.hide || it.lock || it.type === 'conn' ? null : simSig(it); if (B && B.k === A.k && B.v.every((v, i) => Math.abs(v - A.v[i]) < .02)) { ids.push(it.id); continue; } if (it.type === 'group') go(it.items); } };
  doc.layers.filter(usable).forEach(l => go(l.items)); if (!ids.length) return toast('Es gibt keine ähnlichen Objekte'); SIM = { t: TAB.id, lead: s[0].id, ids }; ui.tabA = 'obj'; toast(spT('{0} ähnliche Objekte ändern sich mit').replace('{0}', ids.length)); refresh();
}
function simEnd() { SIM = null; refresh(); return 1; }
const simPanel = () => `<p class="note">${SIM.ids.filter(i => find(i)).length} ähnliche Objekte ändern sich mit.</p><div class="bt">${btn('Gemeinsames Bearbeiten beenden', 'simend')}</div>`;
/* Vor dem Sichern: Änderung am gewählten Objekt auf die ähnlichen übertragen. Verglichen wird mit dem letzten gesicherten Stand, darum bleibt Rückgängig richtig */
function simSync() {
  const M = simOn(); if (!M || D) return; let old = null; for (const l of JSON.parse(last).layers) for (const r of walk(l.items)) if (r.it.id === M.lead) old = r.it; const neu = find(M.lead).it, J = JSON.stringify; if (!old || J(old) === J(neu)) return;
  const b0 = bounds(old), b1 = bounds(neu); if (!b0 || !b1) return; const mid = b => [b.x + b.w / 2, b.y + b.h / 2], c0 = mid(b0), c1 = mid(b1);
  for (const id of M.ids) { const t = find(id)?.it, b = t && bounds(t); if (!b || t.lock) continue; const s = Math.max(b.w, b.h) / (Math.max(b0.w, b0.h) || 1), c = mid(b), n = clone(neu); xf(n, mul(mT(c[0] + c1[0] - c0[0], c[1] + c1[1] - c0[1]), mul(mS(s, s), mT(-c1[0], -c1[1])))); if (n.items) reid(n); n.id = id; for (const k of ['attrs', 'fx', 'op', 'bm', ...EBK]) if (J(old[k]) === J(neu[k]) && t[k] !== undefined) n[k] = t[k]; for (const k of ['name', 'an', 'st']) { if (t[k] !== undefined) n[k] = t[k]; else delete n[k]; } setObj(t, n); }
}

/* ---------- Auswahl unter Namen ---------- */
async function selSave() { const s = need(1); if (!s) return; const ids = s.map(i => i.id), v = await form('Auswahl speichern', [['n', 'Name', 'text', spT('Auswahl') + ' ' + ((doc.sels?.length || 0) + 1)]], 'Speichern'); if (!v) return; const n = v.n.trim() || spT('Auswahl'); doc.sels = [...(doc.sels || []).filter(q => q.n !== n), { n, ids }]; commit(); toast('Gespeichert, zu finden im Menü „Bearbeiten“'); }
const selMenu = () => !doc?.sels?.length ? [] : [...doc.sels.map(q => [`<span data-roh>${esc(q.n)}</span>`, '', () => { const ids = q.ids.filter(i => find(i)); if (!ids.length) return toast('Diese Objekte gibt es nicht mehr'); setTool('pointer'); select(ids); }]), ['Gespeicherte Auswahl löschen …', '', () => void selDel()]];
async function selDel() { const p = form('Gespeicherte Auswahl löschen', [['n', 'Name', Object.fromEntries(doc.sels.map((q, i) => [i, q.n])), '0']], 'Löschen'); dlg.querySelector('select').dataset.roh = ''; const v = await p; if (!v) return; doc.sels.splice(+v.n, 1); if (!doc.sels.length) delete doc.sels; commit(); }

/* ---------- Fläche und Umfang ---------- */
const MESSU = { mm: UNITS.mm, cm: UNITS.cm, m: UNITS.mm * 1000, in: UNITS.in, px: UNITS.px };
function messen(L) { const A = L.flatMap(deepLeaves).filter(l => l.type !== 'conn'), one = A.map(l => { const c = geo(l).filter(s => s.closed); return c.length ? ClipperLib.Clipper.SimplifyPolygons(toClip(flat(c)), l.type === 'text' || l.fr === 'nonzero' ? 1 : 0) : []; }), ar = P0 => Math.abs(P0.reduce((s, p) => s + ClipperLib.Clipper.Area(p), 0)) / SC / SC; return { sum: one.reduce((s, p) => s + ar(p), 0), uni: ar(clipUnion(one.flat())), len: A.reduce((s, l) => s + geo(l).reduce((q, c) => q + lut(c).len, 0), 0), n: A.length }; }
async function flMess() {
  const s = need(1); if (!s) return; const R = messen(ordered()), b = boundsAll(s), nz = v => v.toLocaleString(SPLOC[LANG] || 'de-CH', { maximumFractionDigits: v >= 100 ? 1 : v >= 1 ? 2 : 4 }), keep = flMess.v || { u: MESSU[doc.unit] ? doc.unit : 'mm', k: 1 };
  const p = form('Fläche und Umfang', [['u', 'Maßeinheit', { mm: 'mm', cm: 'cm', m: 'm', in: 'in', px: 'px' }, keep.u], ['k', 'Maßstab 1 zu', 'number', keep.k]], 'Als Text einfügen'), box = document.createElement('div'); box.className = 'mess'; dlg.querySelector('menu').before(box); const rows = () => { const q = dlg.querySelectorAll('select,input'), u = q[0].value, k = Math.max(1e-6, parseFloat(String(q[1].value).replace(',', '.')) || 1) / MESSU[u], ob = R.n > 1 && R.sum - R.uni > R.sum * 1e-4; flMess.v = { u, k: +q[1].value || 1 }; return [['Flächeninhalt', nz(R.sum * k * k) + ' ' + u + '²'], ...(ob ? [['Flächeninhalt ohne Überlappungen', nz(R.uni * k * k) + ' ' + u + '²']] : []), ['Länge aller Linien (Umfang)', nz(R.len * k) + ' ' + u], ['Breite × Höhe', nz(b.w * k) + ' × ' + nz(b.h * k) + ' ' + u]]; };
  const show = () => { box.innerHTML = rows().map(([a, c]) => `<div><span>${a}</span><b data-roh>${c}</b></div>`).join(''); }; show(); dlg.querySelector('form').addEventListener('input', show); let txt = ''; dlg.querySelector('form').addEventListener('submit', () => { txt = rows().slice(0, -1).map(([a, c]) => spT(a) + ': ' + c).join('\n'); }, true); const v = await p; if (!v) return;
  addItem(mk('text', { text: txt, font: 'Inter', style: 'Regular', size: 10, lead: 1.3, track: 0, align: 'l', hs: 100, m: mT(b.x, b.y + b.h + 16) }, [solid('#1c1c1e')])); commit();
}

/* ---------- Raster und Blendenfleck ---------- */
const rasMid = () => { const s = S(), b = s.length ? boundsAll(s) : null; if (b) return { x: b.x + b.w / 2, y: b.y + b.h / 2 }; const a = toW(0, 0), z = toW(sz.w, sz.h), p = page(), x0 = Math.max(a.x, p.x), x1 = Math.min(z.x, p.x + p.w), y0 = Math.max(a.y, p.y), y1 = Math.min(z.y, p.y + p.h); return x1 > x0 && y1 > y0 ? { x: (x0 + x1) / 2, y: (y0 + y1) / 2 } : { x: (a.x + z.x) / 2, y: (a.y + z.y) / 2 }; };
/* Lage von n Teilungen zwischen 0 und 1, k verdichtet sie zu einer Seite */
const rasT = (n, k) => Array.from({ length: n + 1 }, (_, i) => { const t = i / n, q = Math.pow(2, Math.abs(k) / 50); return !n ? 0 : k >= 0 ? 1 - Math.pow(1 - t, q) : Math.pow(t, q); });
const rasLn = (x, y, X, Y) => ({ closed: false, pts: [P(x, y), P(X, Y)] });
function rasRect(v, c) { const w = v.w * UNITS.mm, h = v.h * UNITS.mm, x = c.x - w / 2, y = c.y - h / 2, A = openAttrs(), X = rasT(v.nx, v.sx), Y = rasT(v.ny, v.sy), L = [], q = (X0, Y0) => X0.length > 2 && L.push(mkPath(Y0, clone(A))); if (v.fa) for (let r = 0; r < v.ny; r++) for (let k = 0; k < v.nx; k++) L.push(mk('rect', { w: (X[k + 1] - X[k]) * w, h: (Y[r + 1] - Y[r]) * h, r: [0, 0, 0, 0], m: mT(x + X[k] * w, y + Y[r] * h) }, [solid((r + k) % 2 ? v.c2 : v.c1)])); q(X, X.slice(1, -1).map(t => rasLn(x + t * w, y, x + t * w, y + h))); q(Y, Y.slice(1, -1).map(t => rasLn(x, y + t * h, x + w, y + t * h))); L.push(mk('rect', { w, h, r: [0, 0, 0, 0], m: mT(x, y) }, clone(A))); return mk('group', { items: L }, [], { name: spT('Rechteckiges Raster') }); }
function rasPol(v, c) { const w = v.w * UNITS.mm, h = v.h * UNITS.mm, A = openAttrs(), R = rasT(v.nr, v.sr).slice(1), W = rasT(v.ns, v.ss).slice(0, Math.max(0, v.ns)), E = t => mk('ellipse', { w: w * t, h: h * t, a0: 0, a1: 360, mode: 'pie', m: mT(c.x - w * t / 2, c.y - h * t / 2) }, clone(A)), L = []; if (v.fa) R.slice().reverse().forEach((t, i) => { const e = E(t); e.attrs = [solid(i % 2 ? v.c2 : v.c1)]; L.push(e); }); if (v.ns) L.push(mkPath(W.map(t => { const a = t * 2 * Math.PI - Math.PI / 2; return rasLn(c.x, c.y, c.x + Math.cos(a) * w / 2, c.y + Math.sin(a) * h / 2); }), clone(A))); R.forEach(t => L.push(E(t))); return mk('group', { items: L }, [], { name: spT('Polares Raster') }); }
function rasFleck(v, c) {
  const R = v.d * UNITS.mm / 2, r = rng(v.sd), L = [], S4 = (col, st) => ({ ...gradient('radial', st.map(([o, a]) => [o, col, a]), [.5, .5, 1, .5]) }), E = (x, y, z, col, st, more) => L.push(mk('ellipse', { w: z * 2, h: z * 2, a0: 0, a1: 360, mode: 'pie', m: mT(x - z, y - z) }, [S4(col, st)], { bm: 'screen', ...more })), k = v.hell / 100, W = mix(v.col, '#ffffff', .75);
  E(c.x, c.y, R, v.col, [[0, .75 * k], [.35, .28 * k], [1, 0]]); E(c.x, c.y, R * 1.15, mix(v.col, '#ff7a30', .5), [[0, 0], [.72, 0], [.84, .22 * k], [.95, 0], [1, 0]]);
  for (let i = 0; i < v.ns; i++) { const a = (i + r() * .7) / v.ns * 2 * Math.PI, l = R * (1 + r() * 1.3), b = R * (.012 + r() * .03), q = mkPath(tfSubs(mul(mT(c.x, c.y), mR(a / D2R)), [{ closed: true, pts: [P(0, -b), P(l, 0), P(0, b)] }]), [S4(W, [[0, .7 * k], [1, 0]])], { bm: 'screen' }), B = subsBounds(q.subs); q.attrs[0].g = [(c.x - B.x) / (B.w || 1), (c.y - B.y) / (B.h || 1), (c.x + Math.cos(a) * l - B.x) / (B.w || 1), (c.y + Math.sin(a) * l - B.y) / (B.h || 1)]; q.attrs[0].t = 'linear'; L.push(q); }
  const a = v.w * D2R, D0 = R * 4.2 * v.l / 100; for (let i = 0; i < v.nr; i++) { const t = (i + .6 + r() * .5) / v.nr, z = R * (.08 + r() * .34) * (.6 + t * .7), h = mix(v.col, ['#40d0ff', '#60ff90', '#ff8040', '#c070ff'][Math.floor(r() * 4)], .65); E(c.x + Math.cos(a) * D0 * t, c.y + Math.sin(a) * D0 * t, z, h, r() > .5 ? [[0, .1 * k], [.8, .2 * k], [.97, .34 * k], [1, 0]] : [[0, .36 * k], [.6, .2 * k], [1, 0]]); }
  E(c.x, c.y, R * .24, '#ffffff', [[0, k], [.4, .9 * k], [1, 0]]); return mk('group', { items: L }, [], { name: spT('Blendenfleck') });
}
const rasOpen = (key, title, F, make, o) => { const c = rasMid(); krForm(key, title, F, v => { addItem(make(v, c)); }, { ...o, done: () => setTool('pointer') }); }, RASF = [['fa', 'Felder füllen', 'check', false], ['c1', 'Farbe 1', 'color', '#f4f4f0'], ['c2', 'Farbe 2', 'color', '#2f7de1']], rasShow = { show: (k, v) => k !== 'c1' && k !== 'c2' || v.fa };
const RASMENU = [
  ['Rechteckiges Raster …', '', () => rasOpen('rasr', 'Rechteckiges Raster', [['w', 'Breite (mm)', 'range', 100, 5, 600], ['h', 'Höhe (mm)', 'range', 80, 5, 600], ['nx', 'Spalten', 'range', 6, 1, 60], ['ny', 'Zeilen', 'range', 5, 1, 60], ['sx', 'Spalten verdichten', 'range', 0, -100, 100], ['sy', 'Zeilen verdichten', 'range', 0, -100, 100], ...RASF], rasRect, rasShow)],
  ['Polares Raster …', '', () => rasOpen('rasp', 'Polares Raster', [['w', 'Breite (mm)', 'range', 90, 5, 600], ['h', 'Höhe (mm)', 'range', 90, 5, 600], ['nr', 'Ringe', 'range', 5, 1, 60], ['ns', 'Strahlen', 'range', 12, 0, 120], ['sr', 'Ringe verdichten', 'range', 0, -100, 100], ['ss', 'Strahlen verdichten', 'range', 0, -100, 100], ...RASF], rasPol, rasShow)],
  ['Blendenfleck …', '', () => rasOpen('rasf', 'Blendenfleck', [['d', 'Größe (mm)', 'range', 40, 5, 300], ['col', 'Farbe', 'color', '#ffd890'], ['hell', 'Helligkeit %', 'range', 90, 10, 100], ['ns', 'Strahlen', 'range', 14, 0, 60], ['nr', 'Ringe', 'range', 8, 0, 30], ['w', 'Richtung °', 'range', 30, -180, 180], ['l', 'Länge %', 'range', 100, 10, 300], ['sd', 'Zufall', 'range', 4, 1, 99]], rasFleck)]
];
const ZEACT = { simend: () => simEnd() };
