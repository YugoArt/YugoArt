'use strict';
/* Bilder, Durchsichtiges und Einstellungsebenen für das Illustrator-8-Format (js/schreiben.js).
   Das Format kennt nur deckende Bilder. Darum wird die Zeichnung nebenbei auf eine Leinwand gemalt: Was durchsichtig ist,
   kommt als Ausschnitt samt Untergrund in die Datei, freigestellt mit seinem Umriss. Alles Deckende bleibt ein Pfad.
   Einstellungsebenen für die ganze Seite werden in die Farben eingerechnet. */
const AIPX = 12e6; /* mehr Bildpunkte machen die Textdatei unhandlich */
/* Wirkt die Einstellungsebene auf jeden Bildpunkt einzeln und auf die ganze Fläche? */
const aiAdj = (it, A) => {
  const F = (it.fx || []).filter(f => !f.off), b = it.adjl && bounds(it); if (!b || !F.length || mkOn(it) || it.bm && it.bm !== 'normal' || b.x > A.x + .5 || b.y > A.y + .5 || b.x + b.w < A.x + A.w - .5 || b.y + b.h < A.y + A.h - .5) return false;
  return F.every(f => XR[f.t] && !XG[f.t] && !/feGaussianBlur|feMorphology|feTurbulence|feConvolve|feDisplacement|feTile|feImage|feDiffuse|feSpecular|feOffset/.test(XR[f.t](f, b)));
};
async function aiMap(c, it) {
  const b = { x: 0, y: 0, w: c.width, h: c.height }, F = it.fx.filter(f => !f.off).map((f, j) => { const x = XR[f.t](f, b); return (j ? x.replaceAll('"SourceGraphic"', `"r${j}"`) : x) + `<feOffset dx="0" dy="0" result="r${j + 1}"/>`; }).join('');
  const r = await svgCanvas(`<svg xmlns="http://www.w3.org/2000/svg" xmlns:xlink="http://www.w3.org/1999/xlink" width="${b.w}" height="${b.h}" viewBox="0 0 ${b.w} ${b.h}"><defs><filter id="k" filterUnits="userSpaceOnUse" x="0" y="0" width="${b.w}" height="${b.h}" color-interpolation-filters="sRGB">${F}</filter></defs><g filter="url(#k)"><image href="${c.toDataURL('image/png')}" width="${b.w}" height="${b.h}" preserveAspectRatio="none"/></g></svg>`, b.w, b.h);
  const q = cvs(b.w, b.h); q.g.drawImage(c, 0, 0); q.g.globalAlpha = clamp(it.op ?? 1, 0, 1); q.g.drawImage(r, 0, 0); return q;
}
/* Umriss einer Bildmaske als Vielecke in Bildpunkten, zwei Punkte größer als das Sichtbare. null = Maske zu zerklüftet */
function aiMask(a, w, h) {
  const grow1 = s => { const d = new Uint8Array(w * h); for (let y = 0, i = 0; y < h; y++) for (let x = 0; x < w; x++, i++) d[i] = s[i] || x && s[i - 1] || x < w - 1 && s[i + 1] || y && s[i - w] || y < h - 1 && s[i + w] ? 1 : 0; return d; };
  const m = grow1(grow1(a)), on = (x, y) => x >= 0 && y >= 0 && x < w && y < h && m[y * w + x], seen = new Uint8Array(w * h), out = [], DX = [1, 0, -1, 0], DY = [0, 1, 0, -1]; let pts = 0;
  for (let y0 = 0; y0 < h; y0++) for (let x0 = 0; x0 < w; x0++) {
    if (!on(x0, y0) || on(x0, y0 - 1) || seen[y0 * w + x0]) continue; const P = []; let x = x0, y = y0, d = 0;
    /* an den Kanten entlang, innen immer rechts */
    do { if (d === 0) seen[y * w + x] = 1; const nx = x + DX[d], ny = y + DY[d]; x = nx; y = ny; const L = [[0, -1], [0, 0], [-1, 0], [-1, -1]][d], R = [[0, 0], [-1, 0], [-1, -1], [0, -1]][d], l = on(x + L[0], y + L[1]), r = on(x + R[0], y + R[1]), e = l ? (d + 3) % 4 : r ? d : (d + 1) % 4; if (e !== d) P.push([x, y]); d = e; } while (x !== x0 || y !== y0 || d !== 0);
    let ar = 0; for (let i = 0; i < P.length; i++) { const p = P[i], q = P[(i + 1) % P.length]; ar += p[0] * q[1] - q[0] * p[1]; } if (Math.abs(ar) < 24) continue; out.push(P); pts += P.length; if (out.length > 600) return null;
  }
  /* Treppen glätten (Douglas-Peucker) */
  const tol = pts > 60000 ? 1.8 : 1.1, simp = P => { if (P.length < 5) return P; let f = 0, b = 0; P.forEach((p, i) => { const q = (p[0] - P[0][0]) ** 2 + (p[1] - P[0][1]) ** 2; if (q > b) { b = q; f = i; } }); const keep = new Uint8Array(P.length + 1), Q = [...P, P[0]], st = [[0, f], [f, P.length]]; keep[0] = keep[f] = 1; while (st.length) { const [i, j] = st.pop(), u = Q[i], v = Q[j], X = v[0] - u[0], Y = v[1] - u[1], l = Math.hypot(X, Y); let g = tol, k = -1; for (let n = i + 1; n < j; n++) { const z = l ? Math.abs((Q[n][0] - u[0]) * Y - (Q[n][1] - u[1]) * X) / l : Math.hypot(Q[n][0] - u[0], Q[n][1] - u[1]); if (z > g) { g = z; k = n; } } if (k > 0) { keep[k] = 1; st.push([i, k], [k, j]); } } return P.filter((_, i) => keep[i]); };
  return out.map(simp).filter(P => P.length > 2);
}
/* L: Ebenen aus artLayers mit Bildern (img) und Einstellungsebenen (adj). Ergebnis: nur Pfade, Masken, Gruppen und deckende Bilder (pic) */
async function aiBake(L, A, dpi, note) {
  const s = rasterSize(A, dpi), k = Math.min(1, Math.sqrt(36e6 / (s.w * s.h))), W = Math.max(1, Math.round(s.w * k)), H = Math.max(1, Math.round(s.h * k)), kx = W / A.w, ky = H / A.h; let sum = 0, g = null, cv = null; const maps = [], ims = new Map();
  const fresh = c => { cv = c; g = c.getContext('2d', { willReadFrequently: true }); g.setTransform(kx, 0, 0, ky, -A.x * kx, -A.y * ky); }; { const c = cvs(W, H); c.g.fillStyle = '#ffffff'; c.g.fillRect(0, 0, W, H); fresh(c); }
  const path = (q, ops) => { q.beginPath(); for (const o of ops) o[0] === 'M' ? q.moveTo(o[1], o[2]) : o[0] === 'L' ? q.lineTo(o[1], o[2]) : o[0] === 'C' ? q.bezierCurveTo(...o.slice(1)) : q.closePath(); };
  const load = async u => { if (!ims.has(u)) { const i = new Image(); i.src = u; await i.decode(); ims.set(u, i); } return ims.get(u); };
  /* p malen, a = Deckung statt der eigenen */
  const paint = (q, p, a) => {
    q.save(); if (p.t === 'img') { q.globalAlpha = a ?? p.fa; q.transform(...p.m); q.imageSmoothingQuality = 'high'; q.drawImage(ims.get(p.href), p.x, p.y, p.w, p.h); q.restore(); return; }
    path(q, p.ops); const r = p.eo ? 'evenodd' : 'nonzero';
    if (p.fill) { q.globalAlpha = a ?? p.fa; q.save(); if (p.shade) { const { c, stops, m } = p.shade, G = c.length === 6 ? q.createRadialGradient(...c) : q.createLinearGradient(...c); stops.forEach(z => G.addColorStop(z[0], z[1])); q.transform(...m); q.fillStyle = G; } else q.fillStyle = scr(p.fill); q.fill(r); q.restore(); }
    if (p.stroke) { const z = p.stroke; q.globalAlpha = a ?? z.alpha * p.sa; q.strokeStyle = scr(z.color); q.lineWidth = z.width; q.lineCap = ['butt', 'round', 'square'][z.cap]; q.lineJoin = ['miter', 'round', 'bevel'][z.join]; q.miterLimit = Math.max(1, z.miter); q.setLineDash(z.dash); q.stroke(); } q.restore();
  }, scr = c => rgb2hex(hex2rgb(c));
  const boxOf = P => P.map(p => { if (p.t === 'img') { const c = [[p.x, p.y], [p.x + p.w, p.y], [p.x, p.y + p.h], [p.x + p.w, p.y + p.h]].map(q => ap(p.m, ...q)), x = Math.min(...c.map(q => q.x)), y = Math.min(...c.map(q => q.y)); return { x, y, w: Math.max(...c.map(q => q.x)) - x, h: Math.max(...c.map(q => q.y)) - y }; } const b = opsBox(p.ops); return p.stroke ? grow(b, p.stroke.width * (p.stroke.join ? .8 : Math.min(4, Math.max(1, p.stroke.miter))) + 1) : b; }).reduce(uni, null);
  /* Ausschnitt der Leinwand mit allem darunter; own: der Pfad selbst ist der Umriss */
  const snap = (P, own) => {
    for (const p of P) paint(g, p); const b = boxOf(P); if (!b) return null; const x = Math.max(0, Math.floor((b.x - A.x) * kx) - 3), y = Math.max(0, Math.floor((b.y - A.y) * ky) - 3), w = Math.min(W, Math.ceil((b.x + b.w - A.x) * kx) + 3) - x, h = Math.min(H, Math.ceil((b.y + b.h - A.y) * ky) + 3) - y; if (w < 1 || h < 1) return null;
    const one = P.length === 1 && P[0].t === 'path' && P[0], mask = () => { const t = cvs(w, h); t.g.setTransform(kx, 0, 0, ky, -A.x * kx - x, -A.y * ky - y); for (const p of P) paint(t.g, p, p.t === 'img' ? undefined : 1); return t.g.getImageData(0, 0, w, h).data; }; let d = null;
    /* Zartes auf ruhigem Grund bleibt ein Pfad, nur in der gemischten Farbe */
    if (one) { d = mask(); const q = g.getImageData(x, y, w, h).data, m = [0, 0, 0]; let n = 0; for (let i = 0; i < q.length; i += 4) if (d[i + 3] > 250) { m[0] += q[i]; m[1] += q[i + 1]; m[2] += q[i + 2]; n++; } if (n) { m.forEach((v, i) => { m[i] = v / n; }); let far = 0; for (let i = 0; i < q.length; i += 4) if (d[i + 3] > 250 && Math.max(Math.abs(q[i] - m[0]), Math.abs(q[i + 1] - m[1]), Math.abs(q[i + 2] - m[2])) > 9) far++; if (far <= n * .01) { const c = rgb2hex(m.map(Math.round)); return { ...one, fa: 1, sa: 1, shade: undefined, ...(one.fill ? { fill: c } : { stroke: { ...one.stroke, color: c, alpha: 1 } }), k: maps.length }; } } }
    let r = { x, y, w, h }, ops = null, eo = true;
    if (own) { ops = own.ops; eo = own.eo; }
    else {
      d ||= mask(); const a = new Uint8Array(w * h); let x0 = w, y0 = h, x1 = -1, y1 = -1, n = 0;
      for (let i = 0, v = 0; v < h; v++) for (let u = 0; u < w; u++, i++) if (d[i * 4 + 3] > 2) { a[i] = 1; if (u < x0) x0 = u; if (u > x1) x1 = u; if (v < y0) y0 = v; if (v > y1) y1 = v; n++; } if (!n) return null;
      const full = n === (x1 - x0 + 1) * (y1 - y0 + 1); if (!full) { const M = aiMask(a, w, h); x0 = Math.max(0, x0 - 2); y0 = Math.max(0, y0 - 2); x1 = Math.min(w - 1, x1 + 2); y1 = Math.min(h - 1, y1 + 2); if (M?.length) ops = M.flatMap(q => [...q.map((z, i) => [i ? 'L' : 'M', A.x + (x + z[0]) / kx, A.y + (y + z[1]) / ky]), ['Z']]); }
      r = { x: x + x0, y: y + y0, w: x1 - x0 + 1, h: y1 - y0 + 1 };
    }
    sum += r.w * r.h; note.pics++; const c = cvs(r.w, r.h); c.g.drawImage(cv, r.x, r.y, r.w, r.h, 0, 0, r.w, r.h); return { t: 'pic', c, x: A.x + r.x / kx, y: A.y + r.y / ky, kx, ky, ops, eo, k: maps.length };
  };
  const split = p => { if (p.t !== 'path' || (!p.fill || p.fa > .995) && (!p.stroke || p.stroke.alpha * p.sa > .995)) return [p]; const o = []; if (p.fill && p.fa > .004) o.push({ ...p, stroke: null }); if (p.stroke && p.stroke.alpha * p.sa > .004) o.push({ ...p, fill: null, shade: null }); return o; };
  const thin = p => p.t === 'path' && (p.fill && p.fa <= .995 || p.stroke && p.stroke.alpha * p.sa <= .995);
  const bake = async K => {
    const out = [], Q = K.flatMap(split); for (let i = 0; i < Q.length; i++) {
      const p = Q[i]; if (p.t === 'adj') { fresh(await aiMap(cv, p.it)); maps.push(p.it); continue; } if (p.t === 'group') { const q = await bake(p.items); if (q.length) out.push(q.length > 1 ? { ...p, items: q } : q[0]); continue; }
      if (p.t === 'clip') { g.save(); path(g, p.ops); g.clip(p.eo ? 'evenodd' : 'nonzero'); const q = await bake(p.items); g.restore(); if (q.length) out.push({ ...p, items: q }); continue; }
      if (p.t === 'img') { try { await load(p.href); } catch { note.images++; continue; } const r = snap([p]); if (r) out.push(r); continue; }
      if (!thin(p)) { paint(g, p); out.push({ ...p, k: maps.length }); continue; }
      /* sehr viele zarte Striche hintereinander kommen in ein gemeinsames Bild */
      let j = i; while (j < Q.length && thin(Q[j])) j++; if (j - i > 30) { const r = snap(Q.slice(i, j)); if (r) out.push(r); i = j - 1; continue; } const r = snap([p], p.fill ? p : null); if (r) out.push(r);
    } return out;
  };
  const R = []; for (const l of L) R.push({ ...l, items: await bake(l.items) }); if (sum > AIPX * 1.05 && dpi > 40) { note.pics = 0; note.images = 0; return aiBake(L, A, Math.max(36, dpi * Math.sqrt(AIPX / sum) * .98), note); } note.dpi = Math.round(kx * 72);
  /* Farben durch die Einstellungsebenen darüber schicken */
  const all = [], walk = K => K.forEach(p => p.items ? walk(p.items) : all.push(p)); R.forEach(l => walk(l.items));
  if (maps.length) {
    const cover = all[0]?.k === 0 && all[0].t === 'path' && all[0].fill && all[0].ops.length < 7 && all[0].ops.every(o => o[0] !== 'C') && (b => b.x < A.x + .5 && b.y < A.y + .5 && b.x + b.w > A.x + A.w - .5 && b.y + b.h > A.y + A.h - .5)(opsBox(all[0].ops)), base = { t: 'path', ops: rectOps(A.x, A.y, A.w, A.h), eo: false, fill: '#ffffff', fa: 1, k: 0 }; all.push(base);
    const want = maps.map(() => new Map()), mid = (u, v, t) => rgb2hex(hex2rgb(u).map((q, i) => lerp(q, hex2rgb(v)[i], t)));
    for (const p of all) if (p.shade && p.k < maps.length) p.shade = { ...p.shade, stops: p.shade.stops.flatMap((q, i, S) => !i || S[i - 1][1] === q[1] || q[0] - S[i - 1][0] < .002 ? [q] : [...Array.from({ length: 15 }, (_, j) => [lerp(S[i - 1][0], q[0], (j + 1) / 16), mid(S[i - 1][1], q[1], (j + 1) / 16)]), q]) };
    const need = (p, c) => { if (c && p.k < maps.length) want[p.k].set(c, c); }; for (const p of all) if (p.t === 'path') { need(p, p.fill); need(p, p.stroke?.color); p.shade?.stops.forEach(q => need(p, q[1])); }
    for (const [i, M] of want.entries()) { const C = [...M.keys()]; if (!C.length) continue; const n = 256, c0 = cvs(n * 3, Math.ceil(C.length / n) * 3); C.forEach((c, j) => { c0.g.fillStyle = scr(c); c0.g.fillRect(j % n * 3, (j / n | 0) * 3, 3, 3); }); let c = c0; for (const it of maps.slice(i)) c = await aiMap(c, it); const d = c.getContext('2d').getImageData(0, 0, c.width, c.height); C.forEach((q, j) => { const z = (((j / n | 0) * 3 + 1) * d.width + j % n * 3 + 1) * 4, v = rgb2hex([d.data[z], d.data[z + 1], d.data[z + 2]]); M.set(q, v === scr(q) ? q : v); }); }
    const slim = S => { for (let tol = 1.2; ; tol *= 1.5) { const keep = new Set([0, S.length - 1]), st = [[0, S.length - 1]], C = S.map(q => hex2rgb(q[1])); while (st.length) { const [i, j] = st.pop(); let b = tol, k = -1; for (let n = i + 1; n < j; n++) { const t = S[j][0] > S[i][0] ? (S[n][0] - S[i][0]) / (S[j][0] - S[i][0]) : 0, e = Math.max(...C[n].map((v, h) => Math.abs(v - lerp(C[i][h], C[j][h], t)))); if (e > b) { b = e; k = n; } } if (k > 0) { keep.add(k); st.push([i, k], [k, j]); } } if (keep.size <= 32) return S.filter((_, i) => keep.has(i)); } };
    for (const p of all) { if (p.k >= maps.length) continue; const M = want[p.k]; if (p.t === 'pic') { for (const it of maps.slice(p.k)) p.c = await aiMap(p.c, it); continue; } if (p.fill) p.fill = M.get(p.fill); if (p.stroke) p.stroke = { ...p.stroke, color: M.get(p.stroke.color) }; if (p.shade) p.shade = { ...p.shade, stops: slim(p.shade.stops.map(q => [q[0], M.get(q[1])])) }; }
    if (!cover && base.fill !== '#ffffff' && R.length) R[0].items.unshift(base);
  }
  return R.filter(l => l.items.length);
}
