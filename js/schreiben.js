'use strict';
/* Schreiben für andere Programme: Illustrator 8 (Textformat mit Ebenen und Gruppen) und DXF.
   Beide kennen weder Matrizen noch Durchsichtigkeit, darum wird die Zeichnung zuerst in eine einfache Objektliste zerlegt. */

/* ---------- Zeichnung zerlegen ---------- */
/* Liste aus {t: 'path', ops, eo, fill, shade, stroke}, {t: 'group', items}, {t: 'clip', ops, eo, items}, {t: 'img'} */
function listDev(note, patterns, pics) {
  let m = [1, 0, 0, 1, 0, 0], cur = [], ga = 1; const root = cur, st = [], tf = (ops, M = m) => ops.map(o => { const r = [o[0]]; for (let i = 1; i < o.length; i += 2) { const q = ap(M, o[i], o[i + 1]); r.push(q.x, q.y); } return r; }), key = o => o.map(q => q[0] + q.slice(1).map(v => v.toFixed(2))).join();
  /* Füllung und Kontur mit gleicher Form gehören zu einem Objekt */
  const put = p => { p.key = key(p.ops); const l = cur[cur.length - 1]; if (p.stroke && l?.t === 'path' && !l.stroke && l.key === p.key) { l.stroke = p.stroke; l.sa = p.sa; return; } cur.push(p); };
  const replay = (items, M) => items.map(i => { const r = { ...i }; if (i.ops) r.ops = tf(i.ops, M); if (i.items) r.items = replay(i.items, M); else { r.fa = i.fa * ga; r.sa = i.sa * ga; } if (i.stroke) r.stroke = { ...i.stroke, width: i.stroke.width * mScale(M), dash: i.stroke.dash.map(v => v * mScale(M)) }; if (i.shade) r.shade = { ...i.shade, m: mul(M, i.shade.m) }; if (i.t === 'img') r.m = mul(M, i.m); return r; });
  return {
    root, plain: !patterns,
    save() { st.push([m, cur]); }, restore() { [m, cur] = st.pop(); }, concat(k) { m = mul(m, k); },
    clip(ops, eo) { const c = { t: 'clip', ops: tf(ops), eo, items: [] }; cur.push(c); cur = c.items; },
    fill(ops, eo, c, a) { if (a < 1) note.alpha++; put({ t: 'path', ops: tf(ops), eo, fill: c, fa: a * ga }); },
    stroke(ops, s) { if (s.alpha < 1) note.alpha++; put({ t: 'path', ops: tf(ops), eo: false, sa: ga, stroke: { ...s, width: s.width * mScale(m), dash: s.dash.some(v => v > 0) ? s.dash.map(v => v * mScale(m)) : [] } }); },
    shade(ops, eo, c, stops) { put({ t: 'path', ops: tf(ops), eo, fill: stops[0][1], fa: ga, shade: { c, stops, m, box: opsBox(ops) } }); },
    async group(a, fn) { note.alpha++; const k = ga; ga *= a; await fn(); ga = k; },
    async tile(z, fn) { const k = [m, cur]; m = [1, 0, 0, 1, 0, 0]; cur = []; await fn(); const t = cur; [m, cur] = k; return t; }, useTile(t, x, y) { cur.push(...replay(t, mul(m, mT(x, y)))); },
    async image(href, x, y, w, h) { if (pics) cur.push({ t: 'img', href, x, y, w, h, m, fa: ga }); else note.images++; }, mark(it) { cur.push({ t: 'adj', it }); }, open() { const g = { t: 'group', items: [] }; st.push([m, cur]); cur.push(g); cur = g.items; }, close() { [m, cur] = st.pop(); }
  };
}
async function artLayers(A, o, note, patterns) {
  /* pics: Bilder, Schatten und Durchsichtiges mitnehmen (js/aibild.js), sonst fallen sie weg */
  const pics = !!o.pics, skip = it => pics && it?.adjl && aiAdj(it, A), parts = await flatParts(A, pics ? { ...o, cs: undefined, bg: null, sh: 1, skip } : { ...o, nofx: note }, pics ? null : () => false), by = new Map(); parts.forEach((p, i) => { const k = parts.ly[i] || '', G = by.get(k) || by.set(k, [[]]).get(k); if (skip(parts.it[i])) G.push(parts.it[i], []); else G[G.length - 1].push(p); }); const out = [];
  for (const [id, L] of by) {
    const dev = listDev(note, patterns, pics), l = doc.layers.find(q => q.id === id);
    for (const G of L) { if (!Array.isArray(G)) { dev.mark(G); continue; } const d = new DOMParser().parseFromString(`<svg xmlns="http://www.w3.org/2000/svg" xmlns:xlink="http://www.w3.org/1999/xlink">${G.join('\n').replaceAll(' data-r data-b=', ' data-r="" data-b=')}</svg>`, 'image/svg+xml'); if (d.querySelector('parsererror')) throw new Error('Die Zeichnung konnte nicht umgewandelt werden'); await drawSvg(d.documentElement, dev); }
     const tidy = K => K.flatMap(i => { if (i.items) i.items = tidy(i.items); return i.t === 'group' ? i.items.length > 1 ? [i] : i.items : i.t === 'clip' && !i.items.length ? [] : [i]; }), items = tidy(dev.root); if (items.length) out.push({ id, pos: doc.layers.indexOf(l), name: l?.name || 'Musterseite', color: l?.color || '#4f80ff', items });
  } return out;
}
const opSubs = ops => { const out = []; let s = null; for (const o of ops) { if (o[0] === 'M') out.push(s = { closed: false, ops: [o] }); else if (o[0] === 'Z') { if (s) s.closed = true; } else { if (s.closed) out.push(s = { closed: false, ops: [['M', ...s.ops[0].slice(1)]] }); s.ops.push(o); } } return out.filter(q => q.ops.length > 1); };

/* ---------- Illustrator 8 ---------- */
const isInky = () => !!(doc.icc || Object.keys(doc.cmyk || {}).length || Object.keys(doc.spots || {}).length);
async function aiClassic(A, o) {
  const note = { alpha: 0, images: 0, pics: 0 }, pics = o.fmt === 'ai' && o.afx !== 'weg', dpi = o.adpi || 300, L0 = await artLayers(A, { ...o, pics, dpi: pics ? dpi : o.dpi }, note, true), L = pics ? await aiBake(L0, A, dpi, note) : L0, out = [], w = s => out.push(s), W = n4(A.w), H = n4(A.h), n = v => (Math.round(v * 1e4) / 1e4 || 0).toFixed(4).replace(/\.?0+$/, ''), X = x => n(x - A.x), Y = y => n(A.y + A.h - y);
  const str = s => '(' + [...s].map(c => { const k = c.charCodeAt(0); return '()\\'.includes(c) ? '\\' + c : k > 31 && k < 127 ? c : k > 159 && k < 256 ? '\\' + k.toString(8) : '_'; }).join('') + ')', used = new Set(), rgb = o.fmt === 'ai' && o.acs ? o.acs === 'rgb' : !isInky(), Q = !rgb && !doc.icc && o.fmt === 'ai' ? await loadProfile('i3') : null, /* ohne Farbprofil im Dokument rechnet ISO Coated v2 um, sonst verfärbt sich alles */ sep = c => { const h = hex2rgb(c); return !Q || spotOf(c.toLowerCase()) || doc.cmyk?.[c.toLowerCase()] ? cmykOf(c) : Math.max(...h) - Math.min(...h) < 4 ? [0, 0, 0, greyK(Q, h[1])] : Q.toCmyk(h); }, ink = c => sep(c).map(v => n(clamp(v, 0, 100) / 100)).join(' '), rink = c => `${ink(c)} ${hex2rgb(c).map(v => n(v / 255)).join(' ')}`, paint = (c, up) => { if (rgb && !spotOf(c.toLowerCase())) return `${rink(c)} ${up ? 'XA' : 'Xa'}`; const q = inkOf(c), k = Object.keys(q.s); if (k.length !== 1 || q.c.some(v => v)) return `${ink(c)} ${up ? 'K' : 'k'}`; used.add(k[0]); return `${(inkDef(k[0])?.c || [0, 0, 0, 100]).map(v => n(v / 100)).join(' ')} ${str(k[0])} ${n(1 - q.s[k[0]])} ${up ? 'X' : 'x'}`; };
  /* Geschlossene Pfade müssen den Startpunkt am Ende wiederholen. Sonst macht Illustrator aus dem letzten Punkt einen Kurvengriff und rundet die Ecke weg. */
  const line = s => { let q = s.ops, end = q[q.length - 1].slice(-2); const a = q[0].slice(1); if (s.closed && Math.hypot(end[0] - a[0], end[1] - a[1]) > 1e-3) { q = [...q, ['L', ...a]]; end = a; } w(`${X(a[0])} ${Y(a[1])} m`); q.slice(1).forEach((k, i) => { const nx = q[i + 2] || s.closed && Math.hypot(end[0] - a[0], end[1] - a[1]) < .01 && q[1], e = k.slice(-2); let sm = false; if (nx && nx[0] === 'C' && k[0] === 'C') { const u = [e[0] - k[3], e[1] - k[4]], v = [nx[1] - e[0], nx[2] - e[1]], p = Math.hypot(...u) * Math.hypot(...v); sm = p > 1e-6 && Math.abs(u[0] * v[1] - u[1] * v[0]) < .01 * p && u[0] * v[0] + u[1] * v[1] > 0; } let r = ''; for (let j = 1; j < k.length; j += 2) r += `${X(k[j])} ${Y(k[j + 1])} `; w(r + (k[0] === 'L' ? 'L' : sm ? 'c' : 'C')); }); };
  const shape = (ops, eo, op) => { const S = opSubs(ops); if (!S.length) return; w(eo ? '1 XR' : '0 XR'); if (S.length > 1) w('*u'); for (const s of S) { line(s); w(op(s)); } if (S.length > 1) w('*U'); };
  const clip = (ops, eo, fn) => { w('q'); const S = opSubs(ops); w(eo ? '1 XR' : '0 XR'); if (S.length > 1) w('*u'); for (const s of S) { line(s); w('H\nW\nn'); } if (S.length > 1) w('*U'); fn(); w('Q'); };
  /* Echter Verlauf nach der Formatbeschreibung zu Illustrator 7: Farben im Vorspann, am Pfad nur Startpunkt, Winkel und Länge.
     Gestauchte runde Verläufe, zusammengesetzte Pfade und sehr viele Farben gehen über die Farbstufen darunter. */
  const grads = new Map(), native = p => {
    const { c, stops, m } = p.shade, rad = c.length === 6, det = m[0] * m[3] - m[1] * m[2]; if (stops.length < 2 || stops.length > 32 || Math.abs(det) < 1e-9 || opSubs(p.ops).length !== 1) return null; const a = ap(m, c[0], c[1]); let dx, dy;
    if (rad) { const u = Math.hypot(m[0], m[1]), v = Math.hypot(m[2], m[3]); if (Math.abs(u - v) > .002 * u || Math.abs(m[0] * m[2] + m[1] * m[3]) > .002 * u * v) return null; dx = c[5] * u; dy = 0; }
    else { const x = c[2] - c[0], y = c[3] - c[1], l = x * x + y * y, gx = (m[3] * x - m[1] * y) / det / l, gy = (m[0] * y - m[2] * x) / det / l, g = gx * gx + gy * gy; dx = gx / g; dy = gy / g; }
    const len = Math.hypot(dx, dy); if (!(len > .01) || !isFinite(len)) return null;
    /* Orte müssen streng steigen, harte Kanten bekommen einen winzigen Abstand */
    const T = stops.map(q => q[0] * 100); for (let i = 1; i < T.length; i++) T[i] = Math.max(T[i], T[i - 1] + .01); for (let i = T.length - 1, top = 100; i >= 0; i--, top -= .01) T[i] = Math.min(T[i], top);
    /* Illustrator liest gerade Verläufe von hinten nach vorn, runde von vorn nach hinten. So stehen sie auch in seinen eigenen Dateien. */
    const def = `${stops.length} Bd\n[\n${stops.map((q, i) => `${rgb ? rink(q[1]) + ' 2' : ink(q[1]) + ' 1'} 50 ${n(T[i])} %_Bs`)[rad ? 'slice' : 'reverse']().join('\n')}\nBD`, key = +rad + ' ' + def; if (!grads.has(key)) grads.set(key, `Verlauf ${grads.size + 1}`);
    return `Bb\n${rad ? '0 0 0 0 Bh\n' : ''}1 (${grads.get(key)}) ${X(a.x)} ${Y(a.y)} ${n(rad ? 0 : Math.atan2(-dy, dx) * 180 / Math.PI)} ${n(len)} 1 0 0 1 0 0 Bg`;
  };
  /* Verlauf als Farbstufen, das versteht jedes Programm */
  const bands = p => {
    const { c, stops, m, box: b } = p.shade, at = t => { let i = stops.findIndex(q => q[0] >= t); if (i < 0) return hex2rgb(stops[stops.length - 1][1]); if (!i) return hex2rgb(stops[0][1]); const u = stops[i - 1], v = stops[i], k = v[0] > u[0] ? (t - u[0]) / (v[0] - u[0]) : 1, a = hex2rgb(u[1]), z = hex2rgb(v[1]); return a.map((q, j) => lerp(q, z[j], k)); };
    let N = 2; stops.slice(1).forEach((q, i) => { const a = hex2rgb(stops[i][1]), z = hex2rgb(q[1]); N += Math.max(...a.map((v, j) => Math.abs(v - z[j]))); }); N = clamp(Math.round(N / 2), 2, 128); const col = i => rgb2hex(at((i + .5) / N)), poly = P4 => P4.map((q, i) => { const r = ap(m, ...q); return [i ? 'L' : 'M', r.x, r.y]; }).concat([['Z']]), corners = [[b.x, b.y], [b.x + b.w, b.y], [b.x + b.w, b.y + b.h], [b.x, b.y + b.h]], put = (ops, h) => { w(rgb ? rink(h) + ' Xa' : ink(h) + ' k'); shape(ops, false, () => 'f'); };
    clip(p.ops, p.eo, () => {
      if (c.length === 6) { put(poly(corners), rgb2hex(at(1))); const far = Math.max(...corners.map(q => Math.hypot(q[0] - c[0], q[1] - c[1]))); for (let i = N - 1; i >= 0; i--) { const r = c[5] * (i + 1) / N; if (c[5] * i / N > far) continue; put(ellOps(c[0], c[1], r, r).map(q => { const z = [q[0]]; for (let j = 1; j < q.length; j += 2) { const e = ap(m, q[j], q[j + 1]); z.push(e.x, e.y); } return z; }), col(i)); } return; }
      const dx = c[2] - c[0], dy = c[3] - c[1], l2 = dx * dx + dy * dy || 1, T = corners.map(q => ((q[0] - c[0]) * dx + (q[1] - c[1]) * dy) / l2), S = corners.map(q => ((q[0] - c[0]) * -dy + (q[1] - c[1]) * dx) / l2), t1 = Math.max(...T) + .001, t0 = Math.min(...T) - .001, s0 = Math.min(...S) - .001, s1 = Math.max(...S) + .001, pt = (t, s) => [c[0] + dx * t - dy * s, c[1] + dy * t + dx * s]; let first = true;
      for (let i = 0; i < N; i++) { const e = i === N - 1 ? 1e9 : (i + 1) / N; if (e <= t0) continue; const a = first ? t0 : i / N; if (a >= t1) break; first = false; put(poly([pt(a, s0), pt(t1, s0), pt(t1, s1), pt(a, s1)]), col(i)); }
    });
  };
  /* Deckendes Bild nach der Formatbeschreibung (Operator XI): erst die Breite, dann die Höhe. Ohne N danach stimmt der nächste Pfad nicht. */
  const HX = Array.from({ length: 256 }, (_, i) => i.toString(16).padStart(2, '0').toUpperCase()), P3 = rgb ? null : Q || prof();
  const pic = p => {
    const { width: W, height: H } = p.c, d = p.c.getContext('2d').getImageData(0, 0, W, H).data, N = W * H, n = rgb ? 3 : 4, u = new Uint8Array(N * n), z = [], G = P3 && grid3(P3);
    for (let i = 0, a = 0, b = 0; i < N; i++, a += 4, b += n) { const r = d[a], g = d[a + 1], l = d[a + 2]; if (rgb) { u[b] = r; u[b + 1] = g; u[b + 2] = l; } else if (Math.max(r, g, l) - Math.min(r, g, l) < 4) u[b + 3] = Math.round((P3 ? greyK(P3, g) : 100 - g / 2.55) * 2.55); else if (G) { simplex(G, 33, 3, 4, [r / 255, g / 255, l / 255], z); for (let k = 0; k < 4; k++) u[b + k] = z[k] + .5; } else { const q = cmykOf(rgb2hex([r, g, l])); for (let k = 0; k < 4; k++) u[b + k] = Math.round(q[k] * 2.55); } }
    const R = []; for (let i = 0; i < u.length; i += 36) { let s = '%'; for (let j = i, e = Math.min(u.length, i + 36); j < e; j++) s += HX[u[j]]; R.push(s); }
    w(`%AI5_File:\n%AI5_BeginRaster\n[ ${num6(1 / p.kx)} 0 0 ${num6(1 / p.ky)} ${X(p.x)} ${Y(p.y)} ] 0 0 ${W} ${H} ${W} ${H} 8 ${n} 0 0 0 0 XI`); w(R.join('\n')); w('%AI5_EndRaster\nN');
  }, num6 = v => v.toFixed(6).replace(/\.?0+$/, '');
  const draw = K => { for (const p of K) {
    if (p.t === 'pic') { if (p.ops) clip(p.ops, p.eo, () => pic(p)); else pic(p); continue; }
    if (p.t === 'group') { w('u'); draw(p.items); w('U'); continue; } if (p.t === 'clip') { clip(p.ops, p.eo, () => draw(p.items)); continue; } if (p.t !== 'path') continue; let f = p.fill && !p.shade; const s = p.stroke, g = p.shade && o.agr === 'echt' && native(p); if (p.shade && !g) bands(p); if (g) { w('0 O'); shape(p.ops, p.eo, () => `${g}\nf\n0 BB`); } if (!f && !s) continue;
    if (f) w(`0 O\n${paint(p.fill)}`); if (s) w(`0 R\n${paint(s.color, 1)}\n${n(Math.max(.01, s.width))} w ${s.cap} J ${s.join} j ${n(Math.max(1, s.miter))} M [${s.dash.map(n).join(' ')}]0 d`); shape(p.ops, p.eo, q => { const c = f && s ? 'b' : f ? 'f' : 's'; return q.closed ? c : c.toUpperCase(); });
  } };
  for (const l of L) { const c = hex2rgb(l.color); w(`%AI5_BeginLayer\n1 1 1 1 0 0 0 ${c.join(' ')} Lb\n${str(l.name)} Ln\n0 A`); draw(l.items); w('LB\n%AI5_EndLayer--'); }
  const t = str(doc.name), head = `%!PS-Adobe-3.0\n%%Creator: Adobe Illustrator(R) 8.0 (Exported from ${ANG.name})\n%%Title: ${t}\n%%CreationDate: ${new Date().toISOString().slice(0, 16)}\n%%BoundingBox: 0 0 ${Math.ceil(A.w - 1e-3)} ${Math.ceil(A.h - 1e-3)}\n%%HiResBoundingBox: 0 0 ${W} ${H}\n%%DocumentProcessColors: Cyan Magenta Yellow Black\n${[...used].map((k, i) => `%%${i ? '+' : 'DocumentCustomColors:'} ${str(k)}\n`).join('')}${[...used].map((k, i) => `%%${i ? '+' : 'CMYKCustomColor:'} ${(inkDef(k)?.c || [0, 0, 0, 100]).map(v => n(v / 100)).join(' ')} ${str(k)}\n`).join('')}%AI5_FileFormat 4.0\n%AI3_ColorUsage: Color\n${rgb ? '%AI9_ColorModel: 1\n' : o.fmt === 'ai' ? '%AI9_ColorModel: 2\n' : ''}%AI3_TemplateBox: ${n(A.w / 2)} ${n(A.h / 2)} ${n(A.w / 2)} ${n(A.h / 2)}\n%AI3_TileBox: 0 0 ${W} ${H}\n%AI3_DocumentPreview: None\n%AI5_ArtSize: ${W} ${H}\n%AI5_RulerUnits: 1\n%AI5_NumLayers: ${L.length || 1}\n%%EndComments\n%%BeginProlog\n%%EndProlog\n%%BeginSetup\n${grads.size ? `%AI5_Begin_NonPrinting\nNp\n${grads.size} Bn\n${[...grads].map(([k, q]) => `%AI5_BeginGradient: (${q})\n(${q}) ${k}\n%AI5_EndGradient\n`).join('')}%AI5_End_NonPrinting--\n` : ''}%%EndSetup\n`;
  if (!L.length) throw new Error('Es gibt nichts zu exportieren'); return { blob: new Blob([head + out.join('\n') + '\n%%PageTrailer\ngsave annotatepage grestore showpage\n%%Trailer\n%%EOF\n'], { type: 'application/postscript' }), note, rgb };
}

/* ---------- DXF (AutoCAD 2000), Maße in Millimetern ---------- */
const DXFW = [0, 5, 9, 13, 15, 18, 20, 25, 30, 35, 40, 50, 53, 60, 70, 80, 90, 100, 106, 120, 140, 158, 200, 211]; let aciTab = null;
function nearAci(h) { const c = hex2rgb(h); if (Math.max(...c) < 40 || Math.min(...c) > 235) return 7; aciTab ||= Array.from({ length: 255 }, (_, i) => i + 1).filter(i => i !== 7).map(i => [i, hex2rgb(aciColor(i))]); let b = 1e9, r = 7; for (const [i, q] of aciTab) { const d = 2 * (q[0] - c[0]) ** 2 + 4 * (q[1] - c[1]) ** 2 + 3 * (q[2] - c[2]) ** 2; if (d < b) { b = d; r = i; } } return r; }
/* Kurve in Strecken teilen, Abweichung höchstens tol */
function cubicPts(a, k, tol, out) { const [, x1, y1, x2, y2, x3, y3] = k, d = Math.max(Math.hypot(a[0] - 2 * x1 + x2, a[1] - 2 * y1 + y2), Math.hypot(x1 - 2 * x2 + x3, y1 - 2 * y2 + y3)), N = clamp(Math.ceil(Math.sqrt(.75 * d / tol)), 1, 400); for (let i = 1; i <= N; i++) { const t = i / N, u = 1 - t; out.push([u * u * u * a[0] + 3 * u * u * t * x1 + 3 * u * t * t * x2 + t * t * t * x3, u * u * u * a[1] + 3 * u * u * t * y1 + 3 * u * t * t * y2 + t * t * t * y3]); } }
async function dxfFile(A, o) {
  const note = { alpha: 0, images: 0, clips: 0 }, L = await artLayers(A, o, note, false), k = 25.4 / 72, E = [], names = new Map(), box = [1e9, 1e9, -1e9, -1e9]; let hd = parseInt(/\$HANDSEED\n5\n(\w+)/.exec(DXFTPL)[1], 16); const hnd = () => (hd++).toString(16).toUpperCase(), f = v => (Math.round(v * 1e6) / 1e6 || 0).toFixed(6).replace(/0+$/, '').replace(/\.$/, '.0'), XY = (x, y) => { const p = [(x - A.x) * k, (A.y + A.h - y) * k]; box[0] = Math.min(box[0], p[0]); box[1] = Math.min(box[1], p[1]); box[2] = Math.max(box[2], p[0]); box[3] = Math.max(box[3], p[1]); return p; };
  const MS = /0\nBLOCK_RECORD\n5\n(\w+)\n330\n\w+\n100\nAcDbSymbolTableRecord\n100\nAcDbBlockTableRecord\n2\n\*Model_Space/i.exec(DXFTPL)[1], safe = s => s.replace(/[<>/\\":;?*|=`,\x00-\x1f]/g, '_').replace(/[^\x00-\xff]/g, c => '\\U+' + c.charCodeAt(0).toString(16).toUpperCase().padStart(4, '0')).trim().slice(0, 200) || 'Ebene';
  function entity(type, sub, ly, p, body) { const c = nearAci(p.stroke ? p.stroke.color : p.fill), w = p.stroke ? p.stroke.width * k * 100 : -1, lw = w < 0 ? -1 : DXFW.reduce((a, b) => Math.abs(b - w) < Math.abs(a - w) ? b : a); E.push(`0\n${type}\n5\n${hnd()}\n330\n${MS}\n100\nAcDbEntity\n8\n${ly}\n62\n${c}\n370\n${lw}\n100\n${sub}\n${body}`); }
  /* Kreis aus vier Viertelbögen erkennen */
  const circle = s => { const q = s.ops; if (q.length !== 5 || q.slice(1).some(c => c[0] !== 'C')) return null; const P4 = q.slice(1).map(c => c.slice(-2)); if (Math.hypot(P4[3][0] - q[0][1], P4[3][1] - q[0][2]) > .01) return null; const x = (P4[0][0] + P4[2][0]) / 2, y = (P4[0][1] + P4[2][1]) / 2, r = Math.hypot(P4[0][0] - x, P4[0][1] - y), e = Math.max(.002, r * .0015); let a = P4[3]; for (const c of q.slice(1)) { const z = c.slice(-2); if (Math.abs(Math.hypot(z[0] - x, z[1] - y) - r) > e || Math.abs(Math.hypot(c[1] - a[0], c[2] - a[1]) - .5523 * r) > e * 2 || Math.abs(Math.hypot(c[3] - z[0], c[4] - z[1]) - .5523 * r) > e * 2 || Math.abs(Math.hypot((a[0] + 3 * c[1] + 3 * c[3] + z[0]) / 8 - x, (a[1] + 3 * c[2] + 3 * c[4] + z[1]) / 8 - y) - r) > e) return null; a = z; } return [x, y, r]; };
  const draw = (K, ly) => { for (const p of K) {
    if (p.items) { if (p.t === 'clip') note.clips++; draw(p.items, ly); continue; } if (p.t !== 'path') continue;
    for (const s of opSubs(p.ops)) {
      const c = circle(s); if (c) { const [x, y] = XY(c[0], c[1]); XY(c[0] - c[2], c[1] - c[2]); XY(c[0] + c[2], c[1] + c[2]); entity('CIRCLE', 'AcDbCircle', ly, p, `10\n${f(x)}\n20\n${f(y)}\n30\n0.0\n40\n${f(c[2] * k)}`); continue; }
      const a = s.ops[0].slice(1), z = s.ops[s.ops.length - 1].slice(-2), joined = Math.hypot(a[0] - z[0], a[1] - z[1]) < .003, closed = s.closed || !p.stroke || joined, curve = s.ops.some(q => q[0] === 'C');
      if (curve && o.dcurve !== 'poly') {
        const C = [XY(...a)]; let u = a; const add = q => { if (q[0] === 'C') C.push(XY(q[1], q[2]), XY(q[3], q[4]), XY(q[5], q[6])); else C.push(XY(u[0] + (q[1] - u[0]) / 3, u[1] + (q[2] - u[1]) / 3), XY(u[0] + (q[1] - u[0]) * 2 / 3, u[1] + (q[2] - u[1]) * 2 / 3), XY(q[1], q[2])); u = q.slice(-2); }; s.ops.slice(1).forEach(add); if (closed && !joined) add(['L', ...a]); if (closed) C[C.length - 1] = C[0]; const N = (C.length - 1) / 3, kn = [0, 0, 0, 0]; for (let i = 1; i < N; i++) kn.push(i, i, i); kn.push(N, N, N, N);
        entity('SPLINE', 'AcDbSpline', ly, p, `210\n0.0\n220\n0.0\n230\n1.0\n70\n${closed ? 9 : 8}\n71\n3\n72\n${kn.length}\n73\n${C.length}\n74\n0\n42\n0.0000001\n43\n0.0000001\n${kn.map(v => `40\n${v}.0`).join('\n')}\n${C.map(q => `10\n${f(q[0])}\n20\n${f(q[1])}\n30\n0.0`).join('\n')}`); continue;
      }
      let V = [a], u = a; for (const q of s.ops.slice(1)) { if (q[0] === 'C') cubicPts(u, q, .02 / k / 2, V); else V.push(q.slice(1)); u = q.slice(-2); } V = V.map(q => XY(...q)).filter((q, i, B) => !i || Math.hypot(q[0] - B[i - 1][0], q[1] - B[i - 1][1]) > 1e-5); if (closed && V.length > 2 && Math.hypot(V[0][0] - V[V.length - 1][0], V[0][1] - V[V.length - 1][1]) < .002) V.pop(); if (V.length < 2) continue;
      entity('LWPOLYLINE', 'AcDbPolyline', ly, p, `90\n${V.length}\n70\n${closed ? 1 : 0}\n43\n0.0\n${V.map(q => `10\n${f(q[0])}\n20\n${f(q[1])}`).join('\n')}`);
    }
  } };
  for (const l of L) { let nm = safe(l.name), j = 2; while (names.has(nm.toLowerCase()) || nm.toLowerCase() === 'defpoints') nm = safe(l.name) + ' ' + j++; names.set(nm.toLowerCase(), nm === '0' ? null : [nm, nearAci(l.color)]); draw(l.items, nm); }
  if (!E.length) throw new Error('Es gibt keine Pfade für die DXF-Datei. Bilder lassen sich nicht als DXF speichern.');
  let s = DXFTPL; const lt = /(0\nTABLE\n2\nLAYER\n5\n(\w+)\n330\n0\n100\nAcDbSymbolTable\n70\n)(\d+)\n([\s\S]*?)(?=0\nENDTAB)/.exec(s), ps = /\n390\n(\w+)/.exec(lt[4])[1], add = [...names.values()].filter(Boolean); s = s.replace(lt[0], () => `${lt[1]}${+lt[3] + add.length}\n${lt[4]}${add.map(([nm, c]) => `0\nLAYER\n5\n${hnd()}\n330\n${lt[2]}\n100\nAcDbSymbolTableRecord\n100\nAcDbLayerTableRecord\n2\n${nm}\n70\n0\n62\n${c}\n6\nContinuous\n370\n-3\n390\n${ps}\n`).join('')}`);
  s = s.replace(/(0\nSECTION\n2\nENTITIES\n)/, m => m + E.join('\n') + '\n').replace(/(\$HANDSEED\n5\n)\w+/, (_, m) => m + hd.toString(16).toUpperCase()).replace(/(\$EXTMIN\n10\n)\S+(\n20\n)\S+/, (_, m, q) => m + f(box[0]) + q + f(box[1])).replace(/(\$EXTMAX\n10\n)\S+(\n20\n)\S+/, (_, m, q) => m + f(box[2]) + q + f(box[3]));
  const u = latin(s.replace(/\n/g, '\r\n') + (s.endsWith('\n') ? '' : '\r\n')); return { blob: new Blob([u], { type: 'application/dxf' }), note, count: E.length };
}

/* ---------- gemeinsamer Einstieg ---------- */
async function cadExport(A, o) {
  const q = { ...o, bg: null, only: o.only, agr: o.fmt === 'ai' ? o.agr : '' }, viele = (k, a, b) => k === 1 ? a : `${k} ${b}`; if (o.fmt === 'dxf') { const r = await dxfFile(A, q), n = r.note; return { blob: r.blob, info: [viele(r.count, 'eine Kontur', 'Konturen'), 'Millimeter'].join(' · '), warn: [n.images && `${viele(n.images, 'Ein Bild fehlt', 'Bilder fehlen')}, DXF kennt nur Linien.`, n.fx && 'Schatten und andere Effekte fallen weg.', n.clips && 'Masken schneiden in DXF nichts ab, die Pfade darin sind vollständig.'].filter(Boolean).join(' ') }; }
  if (o.av === '8') { const r = await aiClassic(A, q), n = r.note; return { blob: r.blob, info: ['Illustrator 8', r.rgb ? 'RGB' : 'CMYK', n.pics && viele(n.pics, 'ein Bild', 'Bilder') + (n.dpi < (o.adpi || 300) * .95 ? ` mit ${n.dpi} dpi` : '')].filter(Boolean).join(' · '), warn: [n.images && `${viele(n.images, 'Ein Bild fehlt', 'Bilder fehlen')} in dieser Fassung.`, n.fx && 'Schatten und andere Effekte fallen weg.', n.alpha && !(o.fmt === 'ai' && o.afx !== 'weg') && 'Durchsichtige Objekte erscheinen deckend.'].filter(Boolean).map((t, i, L) => i === L.length - 1 ? t + ' Mit der anderen Fassung bleibt alles erhalten.' : t).join(' ') }; }
  return { blob: (await printDoc([A], { fmt: 'pdf', cs: o.acs, dpi: o.dpi, bg: o.transparent ? null : o.bg || '#ffffff', only: o.only }))[0], info: o.acs === 'cmyk' ? 'CMYK' : 'RGB' };
}
