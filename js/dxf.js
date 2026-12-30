/* DXF-Dateien (AutoCAD und die meisten Schneideprogramme) öffnen.
   Gelesen wird die Textfassung. Alles wird erst in Zeichnungseinheiten aufgebaut und dann mit einer Matrix auf die Seite gebracht. */
'use strict';

/* Farbnummern: 1 bis 9 fest, 10 bis 249 Farbkreis, 250 bis 255 Grau. 7 ist auf weißem Papier Schwarz. */
function aciColor(n) {
  if (n <= 9) return ['#000000', '#ff0000', '#ffff00', '#00ff00', '#00ffff', '#0000ff', '#ff00ff', '#000000', '#808080', '#c0c0c0'][n] || '#000000';
  if (n >= 250) { const v = [51, 91, 132, 173, 214, 255][n - 250] ?? 0; return rgb2hex([v, v, v]); }
  const h = (Math.floor(n / 10) - 1) * 15 / 60, v = [255, 189, 129, 104, 79][Math.floor(n % 10 / 2)], lo = n % 2 ? v / 2 : 0, f = k => { const t = (k + h) % 6; return lo + (v - lo) * clamp(Math.abs(t - 3) - 1, 0, 1); };
  return rgb2hex([f(0), f(4), f(2)].map(Math.round));
}

/* Bogen um c mit den Halbachsen u und v von t0 bis t1 als Bézierpunkte */
function dxfArc(c, u, v, t0, t1) {
  const n = Math.max(1, Math.ceil(Math.abs(t1 - t0) / (Math.PI / 2) - 1e-6)), d = (t1 - t0) / n, k = 4 / 3 * Math.tan(d / 4), out = [];
  for (let i = 0; i <= n; i++) { const t = t0 + d * i, C = Math.cos(t), S = Math.sin(t), p = P(c.x + u.x * C + v.x * S, c.y + u.y * C + v.y * S), tx = (v.x * C - u.x * S) * k, ty = (v.y * C - u.y * S) * k; if (i) { p.ix = -tx; p.iy = -ty; } if (i < n) { p.ox = tx; p.oy = ty; } out.push(p); }
  return out;
}
/* Punktfolge mit Wölbung (bulge = Tangens des Viertelwinkels) */
function bulgePts(V, closed) {
  const out = V.length ? [P(V[0].x, V[0].y)] : [], add = L => { const a = out[out.length - 1]; a.ox = L[0].ox; a.oy = L[0].oy; out.push(...L.slice(1)); };
  for (let i = 0; i < V.length - (closed ? 0 : 1); i++) {
    const a = V[i], b = V[(i + 1) % V.length], dx = b.x - a.x, dy = b.y - a.y; if (Math.hypot(dx, dy) < 1e-12) continue;
    if (!a.b) { out.push(P(b.x, b.y)); continue; } const h = (1 / a.b - a.b) / 2, c = { x: (a.x + b.x) / 2 - dy * h / 2, y: (a.y + b.y) / 2 + dx * h / 2 }, r = Math.hypot(a.x - c.x, a.y - c.y), t = Math.atan2(a.y - c.y, a.x - c.x); add(dxfArc(c, { x: r, y: 0 }, { x: 0, y: r }, t, t + 4 * Math.atan(a.b)));
  }
  return out;
}
/* B-Spline: jeder Knotenabschnitt wird ein Bézierstück durch vier Kurvenpunkte, bei Grad 3 ohne Gewichte ist das exakt */
function splinePts(p, K, C, W) {
  if (C.length <= p || K.length < C.length + p + 1) return C.map(q => P(q.x, q.y)); const rat = W?.length === C.length && W.some(w => Math.abs(w - W[0]) > 1e-9), out = [];
  const at = (t, k) => { const d = []; for (let j = 0; j <= p; j++) { const i = k - p + j, w = rat ? W[i] : 1; d.push([C[i].x * w, C[i].y * w, w]); } for (let r = 1; r <= p; r++) for (let j = p; j >= r; j--) { const i = k - p + j, q = K[i + p - r + 1] - K[i], a = q ? (t - K[i]) / q : 0; d[j] = d[j].map((v, z) => (1 - a) * d[j - 1][z] + a * v); } return { x: d[p][0] / d[p][2], y: d[p][1] / d[p][2] }; };
  const sub = rat || p > 3 ? 4 : 1; for (let k = p; k < C.length; k++) { const a = K[k], b = K[k + 1]; if (!(b - a > 1e-12)) continue; for (let s = 0; s < sub; s++) { const h = (b - a) / sub, t = a + h * s, [q0, q1, q2, q3] = [0, 1 / 3, 2 / 3, 1].map(f => at(t + h * f, k)); if (!out.length) out.push(P(q0.x, q0.y)); const u = out[out.length - 1], e = P(q3.x, q3.y), B = z => [(-5 * q0[z] + 18 * q1[z] - 9 * q2[z] + 2 * q3[z]) / 6, (2 * q0[z] - 9 * q1[z] + 18 * q2[z] - 5 * q3[z]) / 6], x = B('x'), y = B('y'); u.ox = x[0] - q0.x; u.oy = y[0] - q0.y; e.ix = x[1] - q3.x; e.iy = y[1] - q3.y; out.push(e); } }
  return out;
}
/* nur Stützpunkte vorhanden: weiche Kurve hindurch */
function fitPts(F, closed) { const n = F.length, L = F.map(q => P(q.x, q.y)); L.forEach((q, i) => { const a = F[closed ? (i + n - 1) % n : i - 1], b = F[closed ? (i + 1) % n : i + 1]; if (!a || !b) return; const x = (b.x - a.x) / 6, y = (b.y - a.y) / 6; q.ix = -x; q.iy = -y; q.ox = x; q.oy = y; }); return L; }

const DXFUNIT = { 1: 72, 2: 864, 4: 72 / 25.4, 5: 720 / 25.4, 6: 72000 / 25.4, 10: 2592 };
function dxfParse(u8) {
  const head = latinText(u8.subarray(0, 4096)); if (head.startsWith('AutoCAD Binary DXF')) throw new Error('Das ist eine binäre DXF-Datei. Bitte im Ursprungsprogramm als Text-DXF (ASCII) speichern.');
  let s; const big = latinText(u8.subarray(0, 65536)), ver = /\$ACADVER\s+1\s+AC(\d+)/.exec(big), cp = /\$DWGCODEPAGE\s+3\s+(?:ANSI_|DOS)?(\d+)/i.exec(big)?.[1];
  if (ver && +ver[1] >= 1021) s = new TextDecoder().decode(u8); else { let d; try { d = new TextDecoder({ 932: 'shift_jis', 936: 'gbk', 949: 'euc-kr', 950: 'big5' }[cp] || 'windows-' + (cp || 1252)); } catch { d = new TextDecoder('windows-1252'); } s = d.decode(u8); }
  const L = s.replace(/^\ufeff/, '').split(/\r\n|\n|\r/), G = []; for (let i = 0; i + 1 < L.length; i += 2) { const c = parseInt(L[i], 10); if (Number.isNaN(c)) { if (!L[i].trim() && i + 2 >= L.length) break; throw new Error('Die DXF-Datei ist beschädigt oder keine Text-DXF'); } G.push([c, c === 1 || c === 3 ? L[i + 1] : L[i + 1].trim()]); }
  if (!G.some(g => g[0] === 0 && g[1] === 'SECTION')) throw new Error('Das ist keine DXF-Datei');
  /* Objekte: {t, g: [[Nummer, Wert]…]} nach Abschnitt */
  const R = { vars: {}, layers: new Map(), ltypes: new Map(), styles: new Map(), blocks: new Map(), ents: [] }; let sec = '', o = null, blk = null, hv = '';
  const done = () => {
    if (!o) return; const e = o; o = null; const g = (c, d) => { const q = e.g.find(z => z[0] === c); return q ? q[1] : d; };
    if (sec === 'TABLES') { const nm = g(2, ''); if (e.t === 'LAYER') { const c = +g(62, 7); R.layers.set(nm, { c: g(420) !== undefined ? '#' + (+g(420) & 0xffffff).toString(16).padStart(6, '0') : aciColor(Math.abs(c)), on: c >= 0 && !(+g(70, 0) & 1), lock: !!(+g(70, 0) & 4), print: g(290) !== '0', w: +g(370, -3), lt: g(6, '') }); } if (e.t === 'LTYPE') R.ltypes.set(nm.toUpperCase(), e.g.filter(z => z[0] === 49).map(z => +z[1])); if (e.t === 'STYLE') R.styles.set(nm, g(1000) || g(3, '')); return; }
    if (sec === 'BLOCKS') { if (e.t === 'BLOCK') { blk = { x: +g(10, 0), y: +g(20, 0), ents: [] }; R.blocks.set(g(2, ''), blk); } else if (e.t === 'ENDBLK') blk = null; else blk?.ents.push(e); return; }
    if (sec === 'ENTITIES') R.ents.push(e);
  };
  for (const [c, v] of G) {
    if (c === 0) { done(); if (v === 'SECTION') { sec = '?'; continue; } if (v === 'ENDSEC' || v === 'EOF') { sec = ''; continue; } if (sec && sec !== 'HEADER') o = { t: v, g: [] }; continue; }
    if (sec === '?') { if (c === 2) sec = v; continue; } if (sec === 'HEADER') { if (c === 9) hv = v; else (R.vars[hv] ||= {})[c] = v; continue; } o?.g.push([c, v]);
  } done(); return R;
}

function dxfToDoc(R, name, unit) {
  const B = docBuilder(name), { D, note } = B; Object.assign(note, { skipped: new Map(), hatch: 0, hidden: 0 }); const texts = [], byLayer = new Map(), lts = +R.vars.$LTSCALE?.[40] || 1, ID = [1, 0, 0, 1, 0, 0];
  const layerOf = n => R.layers.get(n) || { c: '#000000', on: true, print: true, w: -3, lt: '' };
  const txt = s => s.replace(/\\U\+([0-9A-Fa-f]{4})/g, (_, h) => String.fromCharCode(parseInt(h, 16))).replace(/%%([cdp])/gi, (_, c) => ({ c: 'Ø', d: '°', p: '±' })[c.toLowerCase()]).replace(/%%[uok]/gi, '').replace(/%%(\d{3})/g, (_, c) => String.fromCharCode(+c));
  const mtxt = s => txt(s.replace(/\\\\/g, '\u0001').replace(/\\[{}]/g, m => m[1] === '{' ? '\u0002' : '\u0003').replace(/\\P|\^J/g, '\n').replace(/\\~/g, '\u00a0').replace(/\\S([^;]*);/g, (_, q) => q.replace(/[\^#]/, '/')).replace(/\\[ACHQTWfFp][^;]*;/g, '').replace(/\\[LlOoKk]/g, '').replace(/[{}]/g, '')).replace(/\u0001/g, '\\').replace(/\u0002/g, '{').replace(/\u0003/g, '}');
  /* Begrenzung einer Schraffur, Gruppe für Gruppe */
  function hatchSubs(g) {
    let i = g.findIndex(z => z[0] === 91); if (i < 0) return []; const val = c => { while (i < g.length && g[i][0] !== c) i++; return i < g.length ? +g[i++][1] : 0; }, opt = (c, d) => g[i]?.[0] === c ? +g[i++][1] : d, out = []; const n = val(91);
    for (let k = 0; k < n && i < g.length; k++) {
      const f = val(92); if (f & 2) { const hb = val(72); val(73); const m = val(93), V = []; for (let j = 0; j < m; j++) { const x = val(10), y = val(20); V.push({ x, y, b: hb ? opt(42, 0) : 0 }); } const s = { closed: false, pts: bulgePts(V, true) }; closeSub(s); out.push(s); continue; }
      const m = val(93); let s = null; for (let j = 0; j < m; j++) {
        const t = val(72); let L; if (t === 1) { const a = P(val(10), val(20)); L = [a, P(val(11), val(21))]; } else if (t === 2 || t === 3) { const c = { x: val(10), y: val(20) }; let u, v; if (t === 2) { const r = val(40); u = { x: r, y: 0 }; v = { x: 0, y: r }; } else { u = { x: val(11), y: val(21) }; const q = val(40); v = { x: -u.y * q, y: u.x * q }; } let a = val(50) * D2R, b = val(51) * D2R; const ccw = val(73); if (b <= a) b += 2 * Math.PI; if (!ccw) { a = -a; b = -b; } L = dxfArc(c, u, v, a, b); }
        else { const p = val(94), rat = val(73); val(74); const nk = val(95), nc = val(96), K = [], C = [], W = []; for (let q = 0; q < nk; q++) K.push(val(40)); for (let q = 0; q < nc; q++) { C.push({ x: val(10), y: val(20) }); if (rat) W.push(opt(42, 1)); } L = splinePts(p, K, C, W); }
        if (!L?.length) continue; if (!s) { s = { closed: false, pts: L }; continue; } const e = s.pts[s.pts.length - 1], z = L[L.length - 1], d = q => Math.hypot(q.x - e.x, q.y - e.y); if (d(z) < d(L[0])) L = revPts(L); e.ox = L[0].ox; e.oy = L[0].oy; s.pts.push(...L.slice(1));
      } if (s) { closeSub(s); s.closed = true; out.push(s); }
    } return out;
  }
  const revPts = L => L.slice().reverse().map(p => { const q = P(p.x, p.y); q.ix = p.ox; q.iy = p.oy; q.ox = p.ix; q.oy = p.iy; return q; });

  function build(ents, M, into, ctx, depth) {
    let chain = null; for (let n = 0; n < ents.length; n++) {
      const e = ents[n], g = e.g, v = (c, d = 0) => { const q = g.find(z => z[0] === c); return q ? +q[1] : d; }, str = (c, d = '') => { const q = g.find(z => z[0] === c); return q ? q[1] : d; }, all = (a, b) => { const o = []; for (const [c, w] of g) if (c === a) o.push({ x: +w, y: 0 }); else if (c === b && o.length) o[o.length - 1].y = +w; return o; };
      if (v(67) || v(60) || e.t === 'VERTEX' || e.t === 'SEQEND' || e.t === 'VIEWPORT') continue; let ln = str(8, '0'); if (ln === '0' && ctx) ln = ctx.ln; const lay = layerOf(ln);
      const aci = v(62, 256), rgb = g.find(z => z[0] === 420), col = B.col(hex2rgb(rgb ? '#' + (+rgb[1] & 0xffffff).toString(16).padStart(6, '0') : aci === 256 ? lay.c : aci === 0 ? ctx?.col || '#000000' : aciColor(Math.abs(aci))));
      let lw = v(370, -1); if (lw === -1) lw = lay.w; if (lw === -2) lw = ctx?.lw ?? -3; let lt = str(6, 'BYLAYER').toUpperCase(); if (lt === 'BYLAYER') lt = lay.lt.toUpperCase(); if (lt === 'BYBLOCK') lt = ctx?.lt || ''; const sc = Math.sqrt(Math.abs(M[0] * M[3] - M[1] * M[2])) || 1, dash = (R.ltypes.get(lt) || []).map(d => n3(Math.max(.2, Math.abs(d) * sc * lts * v(48, 1)))).join(' ');
      const pen = w => stroke(col, w || Math.max(.1, lw >= 0 ? lw / 100 * 72 / 25.4 : .25 * 72 / 25.4), { cap: 'round', join: 'round', dash }), m = v(230, 1) < 0 && !['LINE', 'SPLINE', 'ELLIPSE', 'MTEXT', 'POINT'].includes(e.t) ? mul(M, [-1, 0, 0, 1, 0, 0]) : M;
      const key = ln + '|' + col + '|' + lw + '|' + lt, put = it => into(ln, it), path = (subs, attrs, fr) => { subs = smoothSubs(tfSubs(m, subs.filter(s => s.pts.length > 1))); if (!subs.length) return null; const it = mkPath(subs, attrs || [pen()], fr ? { fr } : {}); put(it); return it; };
      /* Einzelne Linien und Bögen, die aneinander anschließen, werden ein Pfad */
      const seg = L => { let s = smoothSubs(tfSubs(m, [{ closed: false, pts: L }]))[0]; const near = (a, b) => Math.hypot(a.x - b.x, a.y - b.y) < .005; if (chain && chain.key === key && !chain.sub.closed) { const E = chain.sub.pts, z = E[E.length - 1]; let q = s.pts; if (!near(q[0], z) && near(q[q.length - 1], z)) q = revPts(q); if (near(q[0], z)) { z.ox = q[0].ox; z.oy = q[0].oy; E.push(...q.slice(1)); if (E.length > 2 && near(E[0], E[E.length - 1])) closeSub(chain.sub); return; } } const it = mkPath([s], [pen()]); put(it); chain = { key, sub: it.subs[0] }; };
      const was = chain; chain = null;
      switch (e.t) {
        case 'LINE': chain = was; seg([P(v(10), v(20)), P(v(11), v(21))]); break;
        case 'ARC': { chain = was; const r = v(40), a = v(50) * D2R; let b = v(51) * D2R; if (b <= a) b += 2 * Math.PI; seg(dxfArc({ x: v(10), y: v(20) }, { x: r, y: 0 }, { x: 0, y: r }, a, b)); break; }
        case 'CIRCLE': { const r = v(40), s = { closed: false, pts: dxfArc({ x: v(10), y: v(20) }, { x: r, y: 0 }, { x: 0, y: r }, 0, 2 * Math.PI) }; const a = s.pts[0], z = s.pts.pop(); a.ix = z.ix; a.iy = z.iy; s.closed = true; path([s]); break; }
        case 'ELLIPSE': { const u = { x: v(11), y: v(21) }, q = v(40, 1) * (v(230, 1) < 0 ? -1 : 1), a = v(41, 0); let b = v(42, 2 * Math.PI); if (b <= a) b += 2 * Math.PI; const s = { closed: false, pts: dxfArc({ x: v(10), y: v(20) }, u, { x: -u.y * q, y: u.x * q }, a, b) }; if (b - a > 2 * Math.PI - 1e-6) { const z = s.pts.pop(); s.pts[0].ix = z.ix; s.pts[0].iy = z.iy; s.closed = true; } path([s]); break; }
        case 'LWPOLYLINE': case 'POLYLINE': {
          let V = [], w = v(43) || v(40); const fl = v(70); if (e.t === 'LWPOLYLINE') { for (const [c, x] of g) if (c === 10) V.push({ x: +x, y: 0, b: 0 }); else if (V.length && c === 20) V[V.length - 1].y = +x; else if (V.length && c === 42) V[V.length - 1].b = +x; }
          else { let k = n + 1; for (; k < ents.length && ents[k].t === 'VERTEX'; k++) { const q = c => +(ents[k].g.find(z => z[0] === c)?.[1] ?? 0); if (q(70) & 16 || q(70) & 128 && !(q(70) & 64)) continue; V.push({ x: q(10), y: q(20), b: q(42) }); } if (fl & 80) { note.skipped.set('3D-Netz', (note.skipped.get('3D-Netz') || 0) + 1); break; } }
          if (V.length > 1) { const s = { closed: false, pts: bulgePts(V, !!(fl & 1)) }; if (fl & 1) { closeSub(s); s.closed = true; } path([s], [pen(w ? w * sc : 0)]); } break;
        }
        case 'SPLINE': { const C = all(10, 20), K = g.filter(z => z[0] === 40).map(z => +z[1]), W = g.filter(z => z[0] === 41).map(z => +z[1]), F = all(11, 21), fl = v(70), s = { closed: false, pts: C.length ? splinePts(v(71, 3), K, C, W) : fitPts(F, !!(fl & 1)) }, a = s.pts[0], z = s.pts[s.pts.length - 1]; if (a && s.pts.length > 2 && Math.hypot(a.x - z.x, a.y - z.y) * sc < .01) { a.ix = z.ix; a.iy = z.iy; s.pts.pop(); s.closed = true; } else if (!C.length && fl & 1) s.closed = true; path([s]); break; }
        case 'LEADER': path([{ closed: false, pts: all(10, 20).map(q => P(q.x, q.y)) }]); break;
        case 'SOLID': case 'TRACE': case '3DFACE': { const q = [10, 11, 12, 13].map(c => P(v(c), v(c + 10))); if (!g.some(z => z[0] === 13)) q.pop(); const o = e.t === '3DFACE' ? q : [q[0], q[1], q[3], q[2]].filter(Boolean); path([{ closed: true, pts: o }], e.t === '3DFACE' ? [pen()] : [solid(col)]); break; }
        case 'HATCH': { const so = v(70); if (!so) note.hatch++; path(hatchSubs(g), [solid(col, so ? 1 : .25)], 'evenodd'); break; }
        case 'TEXT': case 'ATTRIB': case 'MTEXT': {
          const mt = e.t === 'MTEXT', t = mt ? mtxt(g.filter(z => z[0] === 3).map(z => z[1]).join('') + str(1)) : txt(str(1)); if (!t.trim()) break; const h = v(40, 1), al = mt ? (v(71, 1) - 1) % 3 : [0, 1, 2, 0, 1, 0][v(72)] || 0, va = mt ? Math.floor((v(71, 1) - 1) / 3) : 0, two = !mt && (v(72) || v(73)) && g.some(z => z[0] === 11), vj = v(73); let x = two && v(72) !== 3 && v(72) !== 5 ? v(11) : v(10), y = two && v(72) !== 3 && v(72) !== 5 ? v(21) : v(20);
          let a = v(50) * D2R; if (mt && g.some(z => z[0] === 11)) a = Math.atan2(v(21), v(11)); const size = h / .72 * sc, lines = t.split('\n').length, lead = 1.2 * (mt ? v(44, 1) : 1), total = h + (lines - 1) * h / .72 * lead, down = mt ? [h, h - total / 2, h - total][va] : two ? [0, 0, h / 2, h][vj] || (v(72) === 4 ? h / 2 : 0) : 0, k = mul(m, mul(mT(x, y), mR(a / D2R))), o = ap(k, 0, -down), f = R.styles.get(str(7, 'STANDARD')) || R.styles.get('Standard') || '', fn = f.replace(/\.(ttf|shx|otf|ttc)$/i, ''), F = fhFont(fn, false, false); if (!F.own && fn) note.fonts.set(fn, F.font);
          const wd = mt ? v(41) * sc : 0, wrap = wd > size && t.length * size * .5 > wd; note.texts++; const it = mk('text', { text: t, font: F.font, style: F.style, size: n3(size), lead, track: 0, align: 'lcr'[al], hs: Math.round((mt ? 1 : v(41, 1)) * 100), m: [k[0] / sc, k[1] / sc, -k[2] / sc, -k[3] / sc, o.x, o.y] }, [solid(col)]); if (wrap) { it.w = wd; it.m = mul(it.m, mT(-wd * al / 2, -size * .8)); } texts.push(it); put(it); break;
        }
        case 'INSERT': case 'DIMENSION': {
          const b = R.blocks.get(str(2)); if (!b || depth > 12) break; const dim = e.t === 'DIMENSION', items = [], sub = (_, it) => items.push(it), cc = { ln, col, lw, lt }; const nc = dim ? 1 : clamp(v(70, 1) || 1, 1, 500), nr = dim ? 1 : clamp(v(71, 1) || 1, 1, 500);
          for (let r = 0; r < nr; r++) for (let c = 0; c < nc; c++) { const k = dim ? M : mul(m, mul(mT(v(10), v(20)), mul(mR(v(50)), mul(mT(c * v(44), r * v(45)), mul(mS(v(41, 1), v(42, 1)), mT(-b.x, -b.y)))))); build(b.ents, k, sub, cc, depth + 1); }
          if (items.length) put(items.length === 1 ? items[0] : mk('group', { items }, [], dim ? {} : { name: str(2) })); break;
        }
        case 'POINT': case 'ATTDEF': case 'XLINE': case 'RAY': break;
        default: note.skipped.set(e.t, (note.skipped.get(e.t) || 0) + 1);
      }
    }
  }
  const M = [unit, 0, 0, -unit, 0, 0]; build(R.ents, M, (ln, it) => { if (!byLayer.has(ln)) byLayer.set(ln, []); byLayer.get(ln).push(it); }, null, 0);
  for (const [n, L] of byLayer) { const q = layerOf(n), l = B.layer(n === '0' ? 'Ebene 0' : n, q.on, q.print, q.c === '#000000' ? undefined : q.c); l.lock = !!q.lock; l.items = L; if (!q.on) note.hidden++; }
  const r = B.finish(); r.texts = texts.map(it => ({ it, w: 0 })); return r;
}

async function openDxf(file, into) {
  ladeSag('DXF-Datei wird gelesen …'); const buf = new Uint8Array(await readAs(file, 'ArrayBuffer')); await lade('Aufbau der Datei wird gelesen', .15); const R = dxfParse(buf); await lade('Objekte werden übersetzt', .45); const nm = file.name.replace(/\.dxf$/i, ''); let code = +R.vars.$INSUNITS?.[70] || 0, unit = DXFUNIT[code]; const size = r => r.doc.layers.reduce((b, l) => l.items.length ? uni(b, boundsAll(l.items)) : b, null);
  if (!unit) {
    /* Einheit fehlt: vergleichsweise kleine Zahlen oder das Zollblatt 12 × 9 sprechen für Zoll */
    const b = size(dxfToDoc(R, nm, 1)), g = Math.max(b?.w || 0, b?.h || 0), lx = +R.vars.$LIMMAX?.[10], ly = +R.vars.$LIMMAX?.[20], inch = g < 40 && (g < 12 || lx === 12 && ly === 9), f = (k, d) => `${((b?.w || 0) * k).toLocaleString(spLoc(), { maximumFractionDigits: d })} × ${((b?.h || 0) * k).toLocaleString(spLoc(), { maximumFractionDigits: d })} mm`;
    const o = await ladeFrage(() => form('Maße der Zeichnung', [['u', 'Einheit, in der Datei nicht angegeben', { e4: `Millimeter: ${f(1, 1)}`, e5: `Zentimeter: ${f(10, 0)}`, e1: `Zoll: ${f(25.4, 0)}`, e6: `Meter: ${f(1000, 0)}` }, inch ? 'e1' : 'e4']], into ? 'Importieren' : 'Öffnen')); if (!o) return; unit = DXFUNIT[o.u.slice(1)];
  }
  let r = dxfToDoc(R, nm, unit), b = size(r), k = 1; const lim = 14400; if (b && Math.max(b.w, b.h) > lim) { k = [10, 20, 50, 100, 200, 500, 1000, 5000, 10000, 1e5, 1e6].find(q => Math.max(b.w, b.h) / q <= lim) || 1e7; r = dxfToDoc(R, nm, unit / k); b = size(r); }
  if (b) { const p = 10 * 72 / 25.4; r.doc.pages = [mkPage(0, 0, Math.max(10, b.w + 2 * p), Math.max(10, b.h + 2 * p), 'Seite 1')]; const m = mT(p - b.x, p - b.y); r.doc.layers.forEach(l => l.items.forEach(i => xf(i, m))); }
  await lade('Schriften werden geladen', .85); await Promise.all(r.texts.map(q => loadFont(q.it.font, q.it.style))); await lade('Zeichnung wird aufgebaut', .94); const X = into && await placeDoc(r.doc, r.assets, into, nm); if (into && !X) return; if (!into) loadDoc({ doc: r.doc, assets: r.assets });
  const n = r.note, L = X || []; if (!r.count) L.push('In der Datei wurden keine lesbaren Objekte gefunden.'); if (k > 1) L.push(`Die Zeichnung ist sehr groß und wurde im Maßstab 1:${k.toLocaleString(spLoc())} ${into ? 'importiert' : 'geöffnet'}.`); if (n.fonts.size) L.push(fontNote(n.fonts)); if (n.hatch) L.push('Schraffuren mit Linienmuster erscheinen als helle Flächen.'); if (n.hidden && !into) L.push('Ausgeschaltete Ebenen wurden als ausgeblendete Ebenen übernommen.'); if (n.skipped.size) L.push(`Nicht übernommen wurden: ${[...n.skipped].map(([a, c]) => `${esc(a)} (${c})`).join(', ')}.`);
  if (L.length) await report(`DXF-Datei ${into ? 'importiert' : 'geöffnet'}`, L); else toast(into ? `„${nm}“ importiert` : opened());
}
