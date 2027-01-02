'use strict';
/* Darstellung: Objekte -> SVG-Text. Derselbe Code zeichnet Bildschirm und Export. */
let gid = 0; const nid = () => 'd' + (++gid).toString(36);

/* ---------- Live-Vektoreffekte: Liste von Pfadsätzen -> Liste ---------- */
const VFX = {
  bend: { n: 'Biegen (aufblasen/einziehen)', d: { amt: 40 }, f: { amt: ['Stärke %', -100, 100] } },
  env: { n: 'Hülle', d: { p: 'arch', amt: 40 }, f: { p: ['Form', { arch: 'Bogen', archdn: 'Bogen unten', bulge: 'Wölbung', pinch: 'Einschnüren', flag: 'Flagge', wave: 'Welle', fish: 'Fisch', rise: 'Ansteigen', perl: 'Perspektive links', perr: 'Perspektive rechts', perb: 'Perspektive unten', twirl: 'Strudel', fisheye: 'Fischauge' }], amt: ['Stärke %', -100, 100] } },
  ragged: { n: 'Zerfranst', d: { size: 4, freq: 12, smooth: 0, seed: 1 }, f: { size: ['Größe', 0, 60], freq: ['Abstand', 2, 80], smooth: ['Weich', 'bool'], seed: ['Variante', 1, 99] } },
  sketch: { n: 'Skizze', d: { amt: 3, n: 2, seed: 1 }, f: { amt: ['Abweichung', 0, 30], n: ['Striche', 1, 6], seed: ['Variante', 1, 99] } },
  duet: { n: 'Duett (Drehkopien)', d: { n: 6, ox: 50, oy: 100 }, f: { n: ['Anzahl', 2, 48], ox: ['Mitte X %', -200, 300], oy: ['Mitte Y %', -200, 300] } },
  xform: { n: 'Transformieren', d: { n: 3, dx: 12, dy: 12, s: 100, r: 0 }, f: { n: ['Kopien', 1, 40], dx: ['Versatz X', -200, 200], dy: ['Versatz Y', -200, 200], s: ['Skalierung %', 10, 200], r: ['Drehung °', -180, 180] } },
  expand: { n: 'Pfad erweitern', d: { d: 4 }, f: { d: ['Abstand', -60, 60] } },
};
const RFX = {
  extrude: { n: '3D-Extrusion', d: { dx: 24, dy: 24, s: 100, color: '', shade: 60 }, f: { dx: ['Tiefe X', -300, 300], dy: ['Tiefe Y', -300, 300], s: ['Fluchtpunkt %', 5, 150], shade: ['Schattierung', 0, 100] } },
  shadow: { n: 'Schlagschatten', d: { dx: 6, dy: 6, blur: 5, color: '#000000', alpha: 45 }, f: { dx: ['Versatz X', -80, 80], dy: ['Versatz Y', -80, 80], blur: ['Weichheit', 0, 60], color: ['Farbe', 'color'], alpha: ['Deckkraft %', 0, 100] } },
  inshadow: { n: 'Schatten innen', d: { dx: 4, dy: 4, blur: 4, color: '#000000', alpha: 60 }, f: { dx: ['Versatz X', -80, 80], dy: ['Versatz Y', -80, 80], blur: ['Weichheit', 0, 60], color: ['Farbe', 'color'], alpha: ['Deckkraft %', 0, 100] } },
  glow: { n: 'Leuchten', d: { size: 3, blur: 8, color: '#ffd23f', alpha: 90 }, f: { size: ['Breite', 0, 30], blur: ['Weichheit', 0, 60], color: ['Farbe', 'color'], alpha: ['Deckkraft %', 0, 100] } },
  bevel: { n: 'Relief', d: { size: 4, dir: 225, amt: 70 }, f: { size: ['Breite', 1, 30], dir: ['Lichtwinkel °', 0, 360], amt: ['Stärke %', 0, 100] } },
  blur: { n: 'Weichzeichnen', d: { blur: 5 }, f: { blur: ['Radius', 0, 60] } },
  trans: { n: 'Verlaufstransparenz', d: { ang: 0, a0: 100, a1: 0, rad: 0 }, f: { ang: ['Winkel °', 0, 360], a0: ['Start %', 0, 100], a1: ['Ende %', 0, 100], rad: ['Radial', 'bool'] } },
};
const FX = { ...VFX, ...RFX };
function envFn(p, amt, b) {
  const a = amt / 100, w = b.w || 1, h = b.h || 1, pi = Math.PI, cx = b.x + w / 2, cy = b.y + h / 2;
  return (x, y) => {
    let u = (x - b.x) / w, v = (y - b.y) / h; const s = Math.sin(pi * u), c = v - .5;
    switch (p) {
      case 'arch': v -= a * s * .8; break; case 'archdn': v += a * s * v * .8; break;
      case 'bulge': v = .5 + c * (1 + a * s); break; case 'pinch': v = .5 + c * (1 - a * s * .85); break;
      case 'flag': v += a * .4 * Math.sin(2 * pi * u); break; case 'wave': v += a * .25 * Math.sin(4 * pi * u); break;
      case 'fish': v = .5 + c * (1 + a * Math.sin(1.5 * pi * u)); break; case 'rise': v -= a * u; break;
      case 'perl': v = .5 + c * (1 - a * .9 * (1 - u)); break; case 'perr': v = .5 + c * (1 - a * .9 * u); break; case 'perb': u = .5 + (u - .5) * (1 - a * .9 * (1 - v)); break;
      case 'twirl': { const dx = x - cx, dy = y - cy, R = Math.hypot(w, h) / 2, t = a * pi * (1 - Math.hypot(dx, dy) / R); return { x: cx + dx * Math.cos(t) - dy * Math.sin(t), y: cy + dx * Math.sin(t) + dy * Math.cos(t) }; }
      case 'fisheye': { const dx = (x - cx) / (w / 2), dy = (y - cy) / (h / 2), r = Math.min(1.5, Math.hypot(dx, dy)), k = r < 1.42 ? 1 + a * (1 - r / 1.42) : 1; return { x: cx + dx * k * w / 2, y: cy + dy * k * h / 2 }; }
    } return { x: b.x + u * w, y: b.y + v * h };
  };
}
function raggedSubs(subs, f) {
  const r = rng(f.seed * 977); return subs.map(s => { const T = lut(s); if (!T.len) return s; const n = Math.max(3, Math.round(T.len / Math.max(1, f.freq))), pts = [], src = subdivLen([s], f.freq * 1.2)[0]; void src;
    for (let i = 0; i < n + (s.closed ? 0 : 1); i++) { const p = atLen(T, T.len * i / n), k = (i % 2 ? 1 : -1) * f.size * (.35 + .65 * r()) / 2; pts.push({ x: p.x - Math.sin(p.a) * k, y: p.y + Math.cos(p.a) * k }); } return f.smooth ? smoothThrough(pts, s.closed) : polySub(pts, s.closed); });
}
function applyVfx(lists, f, box, it) {
  if (f.off || !VFX[f.t]) return lists; const b = box || lists.flat().length && subsBounds(lists.flat()); if (!b) return lists;
  switch (f.t) {
    case 'bend': { const c = { x: b.x + b.w / 2, y: b.y + b.h / 2 }, a = f.amt / 100; return lists.map(L => subdiv(L, 1).map(s => ({ closed: s.closed, pts: s.pts.map((p, i) => { const n = s.pts.length, A = s.pts[(i + n - 1) % n], B = s.pts[(i + 1) % n], q = { ...p }; const fx = (hx, hy, o, on) => { if (!on) return [0, 0]; if (!hx && !hy) { hx = (o.x - p.x) / 3; hy = (o.y - p.y) / 3; } const X = p.x + hx, Y = p.y + hy; return [hx + (X - c.x) * a, hy + (Y - c.y) * a]; }; [q.ix, q.iy] = fx(p.ix, p.iy, A, i || s.closed); [q.ox, q.oy] = fx(p.ox, p.oy, B, i < n - 1 || s.closed); return q; }) }))); }
    case 'env': return lists.map(L => warpSubs(L, envFn(f.p, f.amt, b), 6));
    case 'ragged': return lists.map(L => raggedSubs(L, f));
    case 'sketch': { const out = []; for (let k = 0; k < f.n; k++) { const r = rng(f.seed * 131 + k * 17), j = () => (r() - .5) * 2 * f.amt; for (const L of lists) out.push(L.map(s => ({ closed: s.closed, pts: s.pts.map(p => P(p.x + j(), p.y + j(), p.ix + j(), p.iy + j(), p.ox + j(), p.oy + j())) }))); } return out; }
    case 'duet': return Array.from({ length: f.n }, (_, i) => lists.map(L => tfSubs(mR(360 / f.n * i, b.x + b.w * f.ox / 100, b.y + b.h * f.oy / 100), L))).flat();
    case 'xform': { const cx = b.x + b.w / 2, cy = b.y + b.h / 2, out = [...lists]; let m = [1, 0, 0, 1, 0, 0]; const st = mul(mT(f.dx, f.dy), mul(mR(f.r, cx, cy), mS(f.s / 100, f.s / 100, cx, cy))); for (let i = 0; i < f.n; i++) { m = mul(m, st); out.push(...lists.map(L => tfSubs(m, L))); } return out.reverse(); }
    case 'expand': return lists.map(L => { const c = L.filter(s => s.closed); return c.length ? offsetSubs(c, f.d, 'round', it?.fr).concat(L.filter(s => !s.closed)) : L; });
  } return XV[f.t] ? XV[f.t](lists, f, b, it) : lists;
}
/* Scribble kommt immer zuletzt, damit die Kontur an der Form bleibt */
const fxOrder = it => { const L = it.fx || []; return L.some(f => f.t === 'scribble') ? [...L.filter(f => f.t !== 'scribble'), ...L.filter(f => f.t === 'scribble')] : L; };
const vlists = (it, subs) => fxOrder(it).reduce((L, f) => applyVfx(L, f, null, it), [subs]);

/* ---------- Füllungen ---------- */
const PAT = {
  lines: ['Linien', 8, c => `<path d="M0 4H8" stroke="${c}" stroke-width="2"/>`], cross: ['Kreuzschraffur', 8, c => `<path d="M0 4H8M4 0V8" stroke="${c}"/>`], dots: ['Punkte', 8, c => `<circle cx="4" cy="4" r="2" fill="${c}"/>`],
  dots2: ['Versetzte Punkte', 10, c => `<circle cx="2.5" cy="2.5" r="1.7" fill="${c}"/><circle cx="7.5" cy="7.5" r="1.7" fill="${c}"/>`], check: ['Schachbrett', 12, c => `<path d="M0 0H6V6H0ZM6 6H12V12H6Z" fill="${c}"/>`], brick: ['Mauer', 16, c => `<path d="M0 .5H16M0 8.5H16M4 .5V8.5M12 8.5V16" stroke="${c}" fill="none"/>`],
  zig: ['Zickzack', 12, c => `<path d="M0 9L3 3L6 9L9 3L12 9" stroke="${c}" stroke-width="1.5" fill="none"/>`], wave: ['Wellen', 16, c => `<path d="M0 8C3 2 5 2 8 8C11 14 13 14 16 8" stroke="${c}" stroke-width="1.6" fill="none"/>`], scale: ['Schuppen', 12, c => `<path d="M0 0A6 6 0 0 0 12 0M-6 6A6 6 0 0 0 6 6M6 6A6 6 0 0 0 18 6" stroke="${c}" fill="none"/>`], tri: ['Dreiecke', 10, c => `<path d="M0 10L5 0L10 10Z" fill="${c}"/>`], plus: ['Plus', 10, c => `<path d="M5 2.5V7.5M2.5 5H7.5" stroke="${c}" stroke-width="1.4"/>`], weave: ['Gewebe', 8, c => `<path d="M0 1H4M4 5H8M1 4V8M5 0V4" stroke="${c}" stroke-width="1.5"/>`]
};
/* 8 × 8 Punkte aus FreeHand-Dateien, eine Hexzahl je Zeile */
const bitTile = b => c => { let d = ''; for (let y = 0; y < 8; y++) { const v = parseInt((b || '').slice(y * 2, y * 2 + 2), 16) || 0; for (let x = 0; x < 8; x++) if (v >> 7 - x & 1) { let e = x; while (e < 7 && v >> 6 - e & 1) e++; d += `M${x} ${y}H${e + 1}V${y + 1}H${x}Z`; x = e; } } return d ? `<path d="${d}" fill="${c}"/>` : ''; };
function stopsOf(a) {
  let s = a.stops.slice().sort((x, y) => x.o - y.o); if (a.ip && a.t !== 'log') s = ipStops(s, a.ip); if (a.t === 'log') { const r = []; s.forEach((p, i) => { r.push(p); const q = s[i + 1]; if (q) for (let k = 1; k < 8; k++) { const t = k / 8; r.push({ o: lerp(p.o, q.o, 1 - Math.log2(2 - t)), c: a.ip ? okMix(p.c, q.c, t, a.ip === 'bunt') : mix(p.c, q.c, t), a: lerp(p.a, q.a, t) }); } }); s = r.sort((x, y) => x.o - y.o); }
  const n = a.cyc || 1; if (n > 1 || a.refl) { const r = [], N = a.refl ? n * 2 : n; for (let k = 0; k < N; k++) { const f = a.refl && k % 2; (f ? s.slice().reverse() : s).forEach(p => r.push({ ...p, o: (k + (f ? 1 - p.o : p.o)) / N })); } s = r; } return s;
}
const colAt = (s, t) => { if (t <= s[0].o) return s[0]; for (let i = 1; i < s.length; i++) if (t <= s[i].o) { const a = s[i - 1], b = s[i], k = (t - a.o) / (b.o - a.o || 1e-9); return { c: mix(a.c, b.c, k), a: lerp(a.a, b.a, k) }; } return s[s.length - 1]; };
const rgbaR = (b, html) => `<g data-r data-b="${[b.x, b.y, b.w, b.h].map(n3).join()}">${html}</g>`;
const ovWrap = (a, h) => a.ovp && h ? `<g data-op="1">${h}</g>` : h;
const paintFill = (a, subs, it, C) => ovWrap(a, foFill(a, subs, it, C)), paintStroke = (a, subs, it, C) => ovWrap(a, a.lg && a.t === 'basic' && !a.wp ? lgHtml(a, subs, it, C) : strokeHtml(a, subs, it, C));
/* B0: Rahmen der eigentlichen Form, wenn für eine weiche Kante eine größere Fläche gefüllt wird */
function fillHtml(a, subs, it, C, B0) {
  if (!offenVoll(it)) subs = subs.filter(s => s.closed); /* offene Pfade bleiben wie in FreeHand ungefüllt */
  const d = toD(subs), rule = `fill-rule="${it.fr || 'evenodd'}"`, b = subsBounds(subs); if (!b || !d) return '';
  const B = B0 || b, g = a.g && [B.x + a.g[0] * B.w, B.y + a.g[1] * B.h, B.x + a.g[2] * B.w, B.y + a.g[3] * B.h];
  const clip = inner => { const i = nid(); return `<defs><clipPath id="${i}"><path d="${d}" clip-rule="${it.fr || 'evenodd'}"/></clipPath></defs><g clip-path="url(#${i})">${inner}</g>`; };
  switch (a.t) {
    case 'solid': return `<path d="${d}" fill="${a.color}"${a.alpha < 1 ? ` fill-opacity="${a.alpha}"` : ''} ${rule}/>`;
    case 'linear': case 'log': case 'radial': {
      const i = nid(), s = stopsOf(a), st = s.map(q => `<stop offset="${n3(q.o)}" stop-color="${q.c}"${q.a < 1 ? ` stop-opacity="${n3(q.a)}"` : ''}/>`).join(''), G = a.t === 'radial' ? `<radialGradient id="${i}" gradientUnits="userSpaceOnUse" cx="${n3(g[0])}" cy="${n3(g[1])}" fx="${n3(g[0])}" fy="${n3(g[1])}" r="${n3(Math.hypot(g[2] - g[0], g[3] - g[1]) || 1)}">${st}</radialGradient>` : `<linearGradient id="${i}" gradientUnits="userSpaceOnUse" x1="${n3(g[0])}" y1="${n3(g[1])}" x2="${n3(g[2])}" y2="${n3(g[3])}">${st}</linearGradient>`;
      const h = `<defs>${G}</defs><path d="${d}" fill="url(#${i})" ${rule}/>`; return s.some(q => q.a < 1) ? rgbaR(b, h) : h;
    }
    case 'cone': { const s = stopsOf(a), R = Math.hypot(b.w, b.h) * 1.5, a0 = Math.atan2(g[3] - g[1], g[2] - g[0]), N = 180; let h = ''; for (let i = 0; i < N; i++) { const c = colAt(s, i / (N - 1)), u = a0 + i / N * 2 * Math.PI, v = a0 + (i + (i < N - 1 ? 1.6 : 1)) / N * 2 * Math.PI; h += `<path d="M${n3(g[0])} ${n3(g[1])}L${n3(g[0] + R * Math.cos(u))} ${n3(g[1] + R * Math.sin(u))}L${n3(g[0] + R * Math.cos(v))} ${n3(g[1] + R * Math.sin(v))}Z" fill="${c.c}"/>`; } return clip(h); }
    case 'rect': { const s = stopsOf(a), N = 64, mx = Math.max(g[0] - B.x, B.x + B.w - g[0]), my = Math.max(g[1] - B.y, B.y + B.h - g[1]); let h = B0 ? `<path d="${d}" fill="${colAt(s, 1).c}"/>` : ''; for (let i = N; i >= 0; i--) { const t = Math.max(i, .5) / N; h += `<rect x="${n3(g[0] - mx * t)}" y="${n3(g[1] - my * t)}" width="${n3(2 * mx * t)}" height="${n3(2 * my * t)}" fill="${colAt(s, i / N).c}"/>`; } return clip(h); }
    case 'contour': { const s = stopsOf(a), N = 40, w = Math.min(b.w, b.h) * (a.cw || 1); let h = `<path d="${d}" fill="${colAt(s, 1).c}" ${rule}/>`; for (let i = N; i > 0; i--) h += `<path d="${d}" fill="none" stroke="${colAt(s, (i - 1) / (N - 1)).c}" stroke-width="${n3(w * i / N)}" stroke-linejoin="round"/>`; return clip(h); }
    case 'pattern': { const i = nid(), p = a.p === 'bits' ? ['', 8, bitTile(a.bits)] : PAT[a.p] || PAT.lines, z = p[1], bg = a.bg ? `<path d="${d}" fill="${a.bg}" ${rule}/>` : ''; return `<defs><pattern id="${i}" patternUnits="userSpaceOnUse" width="${z}" height="${z}" patternTransform="translate(${n3(B.x)} ${n3(B.y)}) rotate(${a.ang || 0}) scale(${a.sc || 1})">${p[2](a.color)}</pattern></defs>${bg}<path d="${d}" fill="url(#${i})" ${rule}/>`; }
    case 'tile': {
      const s = sym(a.sym); if (!s) return ''; const o0 = B0 || b, B = boundsAll(s.items); if (!B) return ''; const gap = (a.gap ?? 10) / 100, k = a.sc || 1, tw = B.w * (1 + gap), th = B.h * (1 + gap), M = mul(mT(o0.x + o0.w / 2, o0.y + o0.h / 2), mul(mR(a.ang || 0), mS(k, k))), Q = inv(M), cs = [[b.x, b.y], [b.x + b.w, b.y], [b.x, b.y + b.h], [b.x + b.w, b.y + b.h]].map(c => ap(Q, ...c)), x0 = Math.floor(Math.min(...cs.map(c => c.x)) / tw), x1 = Math.ceil(Math.max(...cs.map(c => c.x)) / tw), y0 = Math.floor(Math.min(...cs.map(c => c.y)) / th), y1 = Math.ceil(Math.max(...cs.map(c => c.y)) / th);
      let h = '', n = 0; const one = s.items.map(c => renderItem(c, { ...C, below: null }, null)).join(''); for (let y = y0; y <= y1 && n < 900; y++) for (let x = x0; x <= x1 && n < 900; x++, n++) { const o = a.brick && y & 1 ? tw / 2 : 0; h += `<g transform="translate(${n3(x * tw + o - B.x - B.w / 2)} ${n3(y * th - B.y - B.h / 2)})">${one}</g>`; } return clip(`<g transform="matrix(${M.map(v => +v.toFixed(5)).join(' ')})">${h}</g>`);
    }
    case 'mesh': return paintMesh(a, b, clip); case 'fluid': return fluHtml(a, subs, b, clip); case 'gen': return muHtml(a, subs, it);
    case 'dither': case 'bild': case 'ell': case 'star': case 'bars': case 'ripple': case 'waves': case 'satin': case 'folds': return foHtml(a, subs, it, C, d, b, g, clip, B);
    case 'lens': {
      const amt = (a.amt ?? 50) / 100;
      if (a.lens === 'magnify') { const k = a.zoom || 2, cx = b.x + b.w / 2, cy = b.y + b.h / 2; return clip(`${C.iso ? '' : `<path d="${d}" fill="#fff"/>`}<g transform="translate(${n3(cx * (1 - k))} ${n3(cy * (1 - k))}) scale(${k})">${belowOf(C.below)}</g>`); }
      if (a.lens === 'invert') return `<path d="${d}" fill="#fff" ${rule} style="mix-blend-mode:difference"/>`;
      if (a.lens === 'mono') return `<path d="${d}" fill="${a.color}" ${rule} style="mix-blend-mode:color"/>`;
      if (a.lens === 'mult') return `<path d="${d}" fill="${a.color}" ${rule} style="mix-blend-mode:multiply"/>`;
      return `<path d="${d}" fill="${a.lens === 'lighten' ? '#fff' : a.lens === 'darken' ? '#000' : a.color}" fill-opacity="${amt}" ${rule}/>`;
    }
  } return '';
}
/* ---------- Konturen ---------- */
const ARROW = { '': 'keine', tri: 'Dreieck', open: 'offen', stealth: 'spitz', dot: 'Punkt', sq: 'Quadrat', bar: 'Balken', dia: 'Raute' };
function arrow(kind, x, y, ang, w, c, al, z = 100) {
  const s = Math.max(w * 3.2, 4) * z / 100, D = { tri: 'M-1.1 -.5L0 0L-1.1 .5Z', stealth: 'M-1.4 -.5L0 0L-1.4 .5L-1 0Z', dot: 'M-.5 0A.5 .5 0 0 1 .5 0A.5 .5 0 0 1 -.5 0Z', sq: 'M-.4 -.4H.4V.4H-.4Z', bar: 'M-.05 -.6H.15V.6H-.05Z', dia: 'M-.6 0L0 -.5L.6 0L0 .5Z', open: 'M-.6 -.6L0 0L-.6 .6' }[kind];
  return `<path transform="translate(${n3(x)} ${n3(y)}) rotate(${n3(ang)}) scale(${n3(s)})" d="${D}" ${kind === 'open' ? `fill="none" stroke="${c}" stroke-width="${n3(w / s)}" stroke-linecap="round"` : `fill="${c}"`}${al < 1 ? ` opacity="${al}"` : ''}/>`;
}
function strokeHtml(a, subs, it, C) {
  const op = a.alpha < 1 ? ` stroke-opacity="${a.alpha}"` : '', fo = a.alpha < 1 ? ` fill-opacity="${a.alpha}"` : '';
  if (a.t === 'calli') { const h = subs.map(s => { let f = flat([s])[0], w = a.width; if (a.wp) { const T = lut(s), st = Math.max(1.5, T.len / 300), n = Math.ceil(T.len / st); if (!n) return ''; f = Array.from({ length: n + (s.closed ? 0 : 1) }, (_, i) => atLen(T, T.len * i / n)); w = f.map((_, i) => { const [l, q] = wideAt(a.wp, i / n, s.closed); return Math.max(.05, a.width * (l + q) / 2); }); } return toD(sweep(f, w, (a.ratio ?? 20) / 100, a.ang ?? 45, s.closed).map(p => polySub(p))); }).join(''); return `<path d="${h}" fill="${a.color}"${fo}/>`; }
  if (a.t === 'brush') {
    const s = sym(a.sym); if (!s) return ''; const B = boundsAll(s.items); if (!B) return ''; let h = ''; const k = (a.sc || 1), cy = B.y + B.h / 2, cx = B.x + B.w / 2;
    for (const sub of subs) { const T = lut(sub); if (T.len < .5) continue; const wk = t => { if (!a.wp) return k; const [l, q] = wideAt(a.wp, t, sub.closed); return k * (l + q) / 2; };
      /* Richtung über ein kurzes Stück gemittelt, damit das Motiv an Ecken nicht aufreißt */
      const dl = Math.max(.05, Math.min(B.h * k * .3, T.len / 16)), wr = d => sub.closed ? ((d % T.len) + T.len) % T.len : clamp(d, 0, T.len), al = d => { const p = atLen(T, clamp(d, 0, T.len)), u = atLen(T, wr(d - dl)), v = atLen(T, wr(d + dl)), x = v.x - u.x, y = v.y - u.y; return Math.hypot(x, y) > dl * .2 ? { x: p.x, y: p.y, a: Math.atan2(y, x) } : p; };
      if (a.mode === 'pattern') { const n = clamp(Math.round(T.len / Math.max(.5, B.w * k)), 1, 400), g = T.len / n, N = clamp(Math.ceil(g / 10), 1, 8); for (let i = 0; i < n; i++) { const f = (x, y) => { const d = (i + (x - B.x) / B.w) * g, p = al(d), o = (y - cy) * wk(d / T.len); return { x: p.x - Math.sin(p.a) * o, y: p.y + Math.cos(p.a) * o }; }; h += s.items.map(c => renderItem(c, { ...C, below: null, noid: 1, tint: a.tint ? a.color : null }, L => warpSubs(subdivLen(L, B.w / N), f, 1))).join(''); } continue; }
      if (a.mode === 'spray') { const st = Math.max(2, B.w * k * (a.gap ?? 120) / 100), n = Math.min(500, Math.max(1, Math.floor(T.len / st))), r = rng(7), j = (a.jit || 0) / 100; for (let i = 0; i < n + (sub.closed ? 0 : 1); i++) { const p = atLen(T, T.len * i / n), z = wk(i / n) * (1 + (r() - .5) * j * 1.4), R = (a.orient === false ? 0 : p.a / D2R) + (a.ang || 0) + (r() - .5) * j * 180, o = (r() - .5) * j * B.h * k * 2, m = mul(mT(p.x - Math.sin(p.a) * o, p.y + Math.cos(p.a) * o), mul(mR(R), mul(mS(z, z), mT(-cx, -cy)))); h += s.items.map(c => renderItem(xf(clone(c), m, z), { ...C, below: null, noid: 1, tint: a.tint ? a.color : null }, null)).join(''); } }
      else { const f = (x, y) => { const p = al(clamp((x - B.x) / B.w, 0, 1) * T.len), o = (y - cy) * wk((x - B.x) / B.w); return { x: p.x - Math.sin(p.a) * o, y: p.y + Math.cos(p.a) * o }; }; const N = clamp(Math.ceil(T.len / 12), 6, 60); h += s.items.map(c => renderItem(c, { ...C, below: null, noid: 1, tint: a.tint ? a.color : null }, L => warpSubs(subdivLen(L, B.w / N), f, 1))).join(''); }
    } return h && a.alpha < 1 ? `<g opacity="${a.alpha}">${h}</g>` : h;
  }
  if (a.wp) { let h = toD(wideOutline(subs, a)); h = h && `<path d="${h}" fill="${a.color}"${fo}/>`; for (const s of subs) if (!s.closed && s.pts.length > 1 && (a.as || a.ae)) { const T = lut(s), p = atLen(T, 0), q = atLen(T, T.len); if (a.as) h += arrow(a.as, p.x, p.y, p.a / D2R + 180, a.width, a.color, a.alpha, a.az); if (a.ae) h += arrow(a.ae, q.x, q.y, q.a / D2R, a.width, a.color, a.alpha, a.az); } return h; }
  const trim = { tri: .9, stealth: .9 }, S = Math.max(a.width * 3.2, 4) * (a.az || 100) / 100, cutEnd = (s, k) => { const T = lut(s), n = s.pts.length, q = { closed: false, pts: s.pts.map(p => ({ ...p })) }, u = q.pts[n - 2], v = q.pts[n - 1], N = 60; let l = 0, p = v; if (T.len < k * 1.2) return s; if (isLine(u, v)) { const g = Math.hypot(v.x - u.x, v.y - u.y); if (g > k) q.pts[n - 1] = { ...v, x: lerp(v.x, u.x, k / g), y: lerp(v.y, u.y, k / g) }; return q; } for (let i = N - 1; i > 0; i--) { const r = bez(u, v, i / N); l += Math.hypot(r.x - p.x, r.y - p.y); p = r; if (l >= k) { splitSeg(q, n - 2, i / N); q.pts.pop(); return q; } } return s; };
  const d = toD(!trim[a.as] && !trim[a.ae] ? subs : subs.map(s => { if (s.closed || s.pts.length < 2) return s; if (trim[a.ae]) s = cutEnd(s, trim[a.ae] * S); if (trim[a.as]) s = revSub(cutEnd(revSub(s), trim[a.as] * S)); return s; })); if (!d) return '';
  let h = `<path d="${d}" fill="none" stroke="${a.color}" stroke-width="${n3(a.width)}"${op}${a.cap !== 'butt' ? ` stroke-linecap="${a.cap}"` : ''}${a.join !== 'miter' ? ` stroke-linejoin="${a.join}"` : ` stroke-miterlimit="${a.miter || 4}"`}${a.dash ? ` stroke-dasharray="${a.dash.split(/[\s,;]+/).map(v => n3(Math.max(0, parseFloat(v) || 0))).join(' ')}"` : ''}/>`;
  if (a.as || a.ae) for (const s of subs) if (!s.closed && s.pts.length > 1) { const T = lut(s); if (!T.len) continue; const e = Math.min(1, T.len / 4), p = atLen(T, 0), p2 = atLen(T, e), q = atLen(T, T.len), q2 = atLen(T, T.len - e); if (a.as) h += arrow(a.as, p.x, p.y, Math.atan2(p.y - p2.y, p.x - p2.x) / D2R, a.width, a.color, a.alpha, a.az); if (a.ae) h += arrow(a.ae, q.x, q.y, Math.atan2(q.y - q2.y, q.x - q2.x) / D2R, a.width, a.color, a.alpha, a.az); }
  return h;
}
/* ---------- Extrusion ---------- */
function extrude(f, subs, it, box) {
  const b = box || subsBounds(subs); if (!b) return ''; const base = f.color || (it.attrs.find(a => a.on && a.k === 'fill') || it.attrs[0] || {}), col = typeof base === 'string' ? base : base.color || base.stops?.[0].c || '#888888', s = f.s / 100, cx = b.x + b.w / 2, cy = b.y + b.h / 2, bk = p => ({ x: cx + (p.x - cx) * s + f.dx, y: cy + (p.y - cy) * s + f.dy }), W = [];
  const polys = fromClip(ClipperLib.Clipper.SimplifyPolygons(toClip(flat(subs)), it.fr === 'nonzero' ? 1 : 0));
  for (const p of polys) p.forEach((a, i) => { const c = p[(i + 1) % p.length], A = bk(a), C = bk(c), nx = c.y - a.y, ny = a.x - c.x, l = Math.hypot(nx, ny) || 1, mx = (a.x + c.x) / 2, my = (a.y + c.y) / 2, M = bk({ x: mx, y: my }), vx = M.x - mx, vy = M.y - my; if ((nx * vx + ny * vy) / l <= 0) return; const lt = (nx * -.5 + ny * -.86) / l; W.push({ z: mx * f.dx + my * f.dy, d: `M${n3(a.x)} ${n3(a.y)}L${n3(c.x)} ${n3(c.y)}L${n3(C.x)} ${n3(C.y)}L${n3(A.x)} ${n3(A.y)}Z`, c: mix(col, lt > 0 ? '#ffffff' : '#000000', Math.abs(lt) * f.shade / 100 * .7 + (lt < 0 ? .1 * f.shade / 100 : 0)) }); });
  const back = f.s > 100 ? `<path d="${toD(warpSubs(subs, (x, y) => bk({ x, y }), 1))}" fill="${mix(col, '#000000', .4)}"/>` : '';
  return back + W.sort((a, b) => a.z - b.z).map(w => `<path d="${w.d}" fill="${w.c}" stroke="${w.c}" stroke-width=".35" stroke-linejoin="round"/>`).join('');
}
/* ---------- Rastereffekte als SVG-Filter ---------- */
function rasterFx(h, f, b) {
  if (f.off || !b) return [h, b]; const i = nid(), wrap = (B, fl) => { B = grow(B, 2); return [rgbaR(B, `<defs><filter id="${i}" filterUnits="userSpaceOnUse" x="${n3(B.x)}" y="${n3(B.y)}" width="${n3(B.w)}" height="${n3(B.h)}" color-interpolation-filters="sRGB">${fl}</filter></defs><g filter="url(#${i})">${h}</g>`), B]; }, al = (f.alpha ?? 100) / 100, r = (f.blur || 0) / 2;
  switch (f.t) {
    case 'shadow': return wrap(uni(b, grow({ x: b.x + f.dx, y: b.y + f.dy, w: b.w, h: b.h }, f.blur * 1.6)), `<feGaussianBlur in="SourceAlpha" stdDeviation="${r}"/><feOffset dx="${f.dx}" dy="${f.dy}" result="o"/><feFlood flood-color="${f.color}" flood-opacity="${al}"/><feComposite in2="o" operator="in"/><feMerge><feMergeNode/><feMergeNode in="SourceGraphic"/></feMerge>`);
    case 'inshadow': return wrap(b, `<feGaussianBlur in="SourceAlpha" stdDeviation="${r}"/><feOffset dx="${f.dx}" dy="${f.dy}" result="o"/><feFlood flood-color="${f.color}" flood-opacity="${al}"/><feComposite in2="o" operator="out"/><feComposite in2="SourceAlpha" operator="in" result="s"/><feMerge><feMergeNode in="SourceGraphic"/><feMergeNode in="s"/></feMerge>`);
    case 'glow': return wrap(grow(b, f.size + f.blur * 1.6), `<feMorphology in="SourceAlpha" operator="dilate" radius="${f.size}"/><feGaussianBlur stdDeviation="${r}" result="o"/><feFlood flood-color="${f.color}" flood-opacity="${al}"/><feComposite in2="o" operator="in"/><feMerge><feMergeNode/><feMergeNode in="SourceGraphic"/></feMerge>`);
    case 'blur': return wrap(grow(b, f.blur * 1.6), `<feGaussianBlur stdDeviation="${r}"/>`);
    case 'bevel': { const L = (az, k) => `<feSpecularLighting in="b" surfaceScale="${n3(f.size * 1.2)}" specularConstant="${n3(f.amt / 90)}" specularExponent="26" lighting-color="#fff" result="l${k}"><feDistantLight azimuth="${az}" elevation="30"/></feSpecularLighting>`; return wrap(b, `<feGaussianBlur in="SourceAlpha" stdDeviation="${n3(f.size / 2)}" result="b"/>${L(f.dir, 1)}<feComposite in="l1" in2="SourceAlpha" operator="in" result="h"/>${L((f.dir + 180) % 360, 2)}<feColorMatrix in="l2" values="0 0 0 0 0 0 0 0 0 0 0 0 0 0 0 0 0 0 .8 0"/><feComposite in2="SourceAlpha" operator="in" result="s"/><feMerge><feMergeNode in="SourceGraphic"/><feMergeNode in="s"/><feMergeNode in="h"/></feMerge>`); }
    case 'trans': { const j = nid(), B = grow(b, 2), st = `<stop offset="0" stop-color="#fff" stop-opacity="${f.a0 / 100}"/><stop offset="1" stop-color="#fff" stop-opacity="${f.a1 / 100}"/>`, cx = b.x + b.w / 2, cy = b.y + b.h / 2, c = Math.cos(f.ang * D2R), s = Math.sin(f.ang * D2R), R = (Math.abs(b.w * c) + Math.abs(b.h * s)) / 2; const g = f.rad ? `<radialGradient id="${j}" gradientUnits="userSpaceOnUse" cx="${n3(cx)}" cy="${n3(cy)}" r="${n3(Math.max(b.w, b.h) / 2)}">${st}</radialGradient>` : `<linearGradient id="${j}" gradientUnits="userSpaceOnUse" x1="${n3(cx - c * R)}" y1="${n3(cy - s * R)}" x2="${n3(cx + c * R)}" y2="${n3(cy + s * R)}">${st}</linearGradient>`; const q = `x="${n3(B.x)}" y="${n3(B.y)}" width="${n3(B.w)}" height="${n3(B.h)}"`; return [rgbaR(B, `<defs>${g}<mask id="${i}" maskUnits="userSpaceOnUse" ${q}><rect ${q} fill="url(#${j})"/></mask></defs><g mask="url(#${i})">${h}</g>`), B]; }
  } return moreFx(h, f, b, i, wrap);
}
const brushGrow = a => { const s = sym(a.sym), b = s && boundsAll(s.items), k = (a.sc || 1) * (a.wp ? Math.max(1, ...a.wp.map(w => w.l)) : 1); return b ? (a.mode === 'spray' ? Math.hypot(b.w, b.h) / 2 * (1 + (a.jit || 0) / 100 * .7) + b.h * (a.jit || 0) / 100 : b.h / 2) * k + 1 : 0; };
const strokeGrow = it => (it.attrs || []).reduce((m, a) => a.on && a.k === 'stroke' ? Math.max(m, a.t === 'brush' ? brushGrow(a) : a.width * (a.lg === 'out' && a.t === 'basic' ? 2 : 1) * (a.wp ? Math.max(1, ...a.wp.flatMap(w => [w.l, w.r])) : a.join === 'miter' ? 2 : .7) + (a.as || a.ae ? (a.width * 3.5 + 4) * (a.az || 100) / 100 : 0)) : Math.max(m, foGrow(a)), 0);
/* sichtbare Ausdehnung inkl. Kontur und Effekte */
function visBounds(it) {
  if (it.ub) { const { ub, ...a } = it; return uni(visBounds(a), visBounds({ ...ub.it, ub: undefined })); }
  let b; if (it.type === 'group') b = it.clip ? visBounds(it.clip) : it.items.reduce((r, c) => uni(r, visBounds(c)), null); else if (it.type === 'blend') b = expandBlend(it).reduce((r, c) => uni(r, visBounds(c)), null); else if (it.kind === 'trace') b = trBox(it); else if (it.type === 'sym' || it.type === 'live') b = (it.type === 'sym' ? symItems(it) : liveItems(it)).reduce((r, c) => uni(r, visBounds(c)), null); else { const L = vlists(it, geo(it)).flat(); b = subsBounds(L); if (b) b = grow(b, strokeGrow(it)); }
  if (!b) return null; for (const f of it.fx || []) if (!f.off) { if (VFX[f.t] && !isLeaf(it) && !['scribble', 'pf'].includes(f.t)) b = uni(b, subsBounds(applyVfx([tfSubs(mT(b.x, b.y), rectSubs(b.w, b.h, [0, 0, 0, 0]))], f, b).flat())); if (f.t === 'revolve') { const h = Math.abs(Math.sin(f.tilt * D2R)) * b.w, q = f.side === 'r' ? 0 : -b.w; b = { x: b.x + q - 1, y: b.y - h, w: b.w * 2 + 2, h: b.h + 2 * h }; } if (XG[f.t]) b = grow(b, XG[f.t](f, b)); if (f.t === 'shadow') b = uni(b, grow({ x: b.x + f.dx, y: b.y + f.dy, w: b.w, h: b.h }, f.blur * 1.6)); if (f.t === 'glow') b = grow(b, f.size + f.blur * 1.6); if (f.t === 'blur') b = grow(b, f.blur * 1.6); if (f.t === 'extrude') b = grow(b, Math.hypot(f.dx, f.dy) + Math.max(0, f.s / 100 - 1) * b.w); } return b;
}
/* ---------- Hauptfunktion ---------- */
/* Überblenden zwischen zwei Fassungen: beide werden in einer eigenen Ebene addiert, Anteil 1 − u und u. So bleibt eine deckende Fläche unterwegs deckend. Bei verschiedenen Mischmodi liegen sie übereinander */
function ubHtml(it, C, W) {
  const { ub, ...a } = it, b = { ...ub.it, ub: undefined }; if (C.nofx || C.nz || C.text) return renderItem(a, C, W); const bm = a.bm || 'normal', gl = bm === (b.bm || 'normal') && !BX[bm], C2 = { ...C, noid: 1, sh: undefined }, L = [[a, 1 - ub.u], [b, ub.u]]; if (ub.v) L.reverse(); const id = C.noid ? '' : ` data-id="${it.id}"`;
  if (!gl) return `<g${id}>${L.map(([q, w]) => renderItem({ ...q, an: undefined, op: (q.op ?? 1) * w }, C2, W)).join('')}</g>`;
  /* Lottie: zwei deckende Füllungen derselben Form gehen als Vektoren, die neue legt sich über die alte */
  const dicht = q => isLeaf(q) && q.type !== 'image' && !mkOn(q) && !(q.fx || []).some(f => !f.off) && (q.attrs || []).filter(s => s.on).length === 1 && q.attrs.some(s => s.on && s.k === 'fill' && !foX(s) && (s.t === 'solid' ? s.alpha === 1 : ['linear', 'log', 'radial'].includes(s.t) && s.stops.every(p => p.a === 1)));
  if (C.sh && bm === 'normal' && (it.op ?? 1) >= 1 && dicht(a) && dicht(b) && toD(geo(a)) === toD(geo(b))) return `<g${id}>${renderItem({ ...L[0][0], an: undefined }, { ...C, noid: 1 }, W)}<g opacity="${+L[1][1].toFixed(4)}">${renderItem({ ...L[1][0], an: undefined }, { ...C, noid: 1 }, W)}</g></g>`;
  return `<g${id}${(it.op ?? 1) < 1 ? ` opacity="${n3(it.op)}"` : ''} ${bm === 'normal' ? '' : ` style="mix-blend-mode:${bm}"`}><g data-ub="" style="isolation:isolate">${L.map(([q, w], i) => `<g opacity="${+w.toFixed(4)}"${i ? ' style="mix-blend-mode:plus-lighter"' : ''}>${renderItem({ ...q, an: undefined, op: 1, bm: 'normal' }, C2, W)}</g>`).join('')}</g></g>`;
}
const xesc = s => esc(s).replace(/ {2}/g, ' \u00a0');
function renderItem(it, C = {}, W = null) {
  if (it.hide || it.an && anOff(it)) return ''; if (it.ub) return ubHtml(it, C, W); let h = '';
  const vf = fxOrder(it).filter(f => VFX[f.t] && !f.off), rf = C.nz ? [] : (it.fx || []).filter(f => RFX[f.t] && !f.off && !GEOFX.has(f.t)), exA = (it.fx || []).filter(f => GEOFX.has(f.t) && !f.off), ex = exA.filter(f => f.t === 'extrude'), rv = exA.find(f => f.t === 'revolve'), mk0 = exA.filter(f => f.t === 'marks');
  const nf = !C.nz && nzOf(it), mf = !nf && !C.nz && mtOf(it); if (nf) h = nzRender(it, nf, C, W); else if (mf) h = mtRender(it, mf, C, W);
  else if (it.type === 'group' || it.type === 'sym' || it.type === 'blend' || it.type === 'live') {
    const quick = it.kind === 'trace' && !C.nz && !W && !vf.length && !ex.length && !rv; let items = quick ? [] : it.type === 'group' ? it.items : it.type === 'sym' ? symItems(it) : it.type === 'live' ? liveItems(it) : expandBlend(it), gb = vf.length ? it.clip ? bounds(it.clip) : boundsAll(items) : null, one = vf.filter(f => f.t !== 'sketch' && f.t !== 'duet' && f.t !== 'xform' && f.t !== 'pf');
    for (const f of vf) if (f.t === 'pf') items = pfItems(items, f);
    const W2 = one.length ? L => { const r = one.reduce((A, f) => applyVfx(A, f, gb), [L])[0]; return W ? W(r) : r; } : W, C2 = it.type === 'group' || LIVEID.has(it.kind) ? C : { ...C, noid: 1 };
    const deep = ex.length || rv ? items.flatMap(deepLeaves).filter(l => l.type !== 'image') : [], gw = l => { const q = geo(l); return W2 ? W2(q) : q; }, body = () => rv ? deep.map(l => revolve(rv, gw(l), l)).join('') : ex.map(f => deep.map(l => extrude(f, gw(l), l, boundsAll(items))).join('')).join('') + (quick ? trHtml(it) : !C.nz && (it.type === 'group' || it.type === 'sym') && adjIn(items) ? isoHtml(items, C2, W2, it.iso || it.type === 'sym' || it.op < 1 || it.bm && it.bm !== 'normal' || it.fx?.some(f => !f.off) || mkOn(it) ? null : C.below) : items.map(c => renderItem(c, C2, W2)).join(''));
    if (it.clip) { let L = geo(it.clip); L = vlists(it.clip, L)[0]; if (W2) L = W2(L); const i = nid(), A = it.clip.attrs.filter(a => a.on), fl = C.nz ? '' : A.filter(a => a.k === 'fill').map(a => paintFill(a, L, it.clip, C)).join(''), /* clip-path trennt vom Untergrund: soll sich der Inhalt mit der Füllung mischen, muss sie mit hinein */ mx = bxMix(items); h = `${mx ? '' : fl}<defs><clipPath id="${i}"><path d="${toD(L)}" clip-rule="${it.clip.fr || 'evenodd'}"/></clipPath></defs><g clip-path="url(#${i})">${mx ? fl : ''}${body()}</g>` + (C.nz ? A.length ? nzLeaf(L, A, it.clip, C) : '' : A.filter(a => a.k === 'stroke').map(a => paintStroke(a, L, it.clip, C)).join('')); }
    else h = body();
    for (const f of vf) if (f.t === 'duet' || f.t === 'xform') { const n = f.n + (f.t === 'xform' ? 1 : 0); let r = '', m = [1, 0, 0, 1, 0, 0]; const cx = gb.x + gb.w / 2, cy = gb.y + gb.h / 2; for (let k = 0; k < n; k++) { const q = f.t === 'duet' ? mR(360 / n * k, gb.x + gb.w * f.ox / 100, gb.y + gb.h * f.oy / 100) : m; const g = `<g transform="matrix(${q.map(v => +v.toFixed(5)).join(' ')})">${body()}</g>`; r = f.t === 'duet' ? r + g : g + r; m = mul(m, mul(mT(f.dx || 0, f.dy || 0), mul(mR(f.r || 0, cx, cy), mS((f.s || 100) / 100, (f.s || 100) / 100, cx, cy)))); } h = r; }
  } else if (it.type === 'image') {
    const src = it.vid ? viSrc(it) : assets[it.asset]; h = src ? `<image href="${src}" width="${n3(it.w)}" height="${n3(it.h)}" preserveAspectRatio="none" transform="matrix(${it.m.map(v => +v.toFixed(5)).join(' ')})"/>` : ''; const L = geo(it); h += it.attrs.filter(a => a.on && a.k === 'stroke').map(a => paintStroke(a, L, it, C)).join(''); if (C.nz) h = C.nz.mode === 'tube' && h ? nzImage(h, it, C.nz.f, bounds(it), C) : '';
  } else if (C.text && it.type === 'text' && !it.path && !istFein(headOf(it) || it) && !W && !vf.length && !exA.length && (headOf(it) || it).attrs.every(a => !a.on || a.k === 'fill' && a.t === 'solid' && !foX(a)) && [it, ...((headOf(it) || it).runs || [])].every(q => !q.hs || q.hs === 100)) {
    const H = headOf(it) || it, a = H.attrs.find(q => q.on && q.k === 'fill'), css = (s, all) => `font-family="${esc(s.font)}, sans-serif" font-size="${n3(s.size)}"${s.style.includes('Bold') ? ' font-weight="700"' : all ? ' font-weight="400"' : ''}${s.style.includes('Italic') ? ' font-style="italic"' : all ? ' font-style="normal"' : ''}${s.track || all ? ` letter-spacing="${n3((s.track || 0) / 1000 * s.size)}"` : ''}`, deco = s => `${s.ul || s.so ? ` text-decoration="${[s.ul && 'underline', s.so && 'line-through'].filter(Boolean).join(' ')}"` : ''}`; let base = null;
    /* Stücke gleicher Formatierung; im Blocksatz und nach Tabulatoren wortweise */
    const T = textLayout(it).lines.map(l => { const R = []; let c = null; for (const g of l.gl) { if (g.ch === '\t') { c = null; continue; } if (g.ch === '\u00ad') continue; if (!c || c.s !== g.s || l.just && c.t.endsWith(' ')) R.push(c = { s: g.s, x: g.x, t: '' }); c.t += g.ch; } if (l.hyx !== undefined && c) c.t += '-'; base ||= R[0]?.s; return R.filter(q => q.t.trim()).map(q => `<tspan x="${n3(q.x)}" y="${n3(l.y - q.s.shift)}"${q.s === base ? '' : ' ' + css(q.s, 1)}${deco(q.s)}${q.s.color ? ` fill="${q.s.color}"` : ''}>${xesc(q.t)}</tspan>`).join(''); }).join('');
    h = base ? `<text transform="matrix(${it.m.map(v => +v.toFixed(5)).join(' ')})" ${css(base)} fill="${a ? a.color : 'none'}"${a && a.alpha < 1 ? ` fill-opacity="${a.alpha}"` : ''}>${T}</text>` : '';
  } else {
    const L0 = geo(it); if (!L0.length) return C.noid ? '' : `<g data-id="${it.id}"></g>`; const H = it.type === 'text' ? headOf(it) || it : it, fr = it.type === 'text' ? { ...it, fr: 'nonzero' } : it, A = H.attrs.filter(a => a.on), parts = it.type === 'text' ? textLayout(it).parts : [];
    if (rv) h = vlists(fr, L0).map(L => revolve(rv, W ? W(L) : L, { ...fr, attrs: H.attrs })).join('');
    else if (parts.length > 1 || parts[0]?.color) { let P = parts.map(p => [tfSubs(it.m, p.subs)]); for (const f of vf) { const b = subsBounds(P.flat(2)); P = P.map(L => applyVfx(L, f, b, fr)); } P.forEach((Q, i) => { const B = partAttrs(H, parts[i].color).filter(a => a.on); for (let L of Q) { if (W) L = W(L); if (C.nz) { h += nzLeaf(L.src || L, B, fr, C); continue; } h += ex.map(f => extrude(f, L, fr)).join('') + B.map(a => { if (C.tint && a.color) a = { ...a, color: C.tint }; return a.k === 'fill' ? paintFill(a, L, fr, C) : paintStroke(a, L.src || L, fr, C); }).join(''); } }); }
    else for (let L of vlists(fr, L0)) { if (W) L = W(L); if (C.nz) { h += nzLeaf(L.src || L, A, fr, C); continue; } h += ex.map(f => extrude(f, L, fr)).join('') + A.map(a => { if (C.tint && a.color) a = { ...a, color: C.tint }; return a.k === 'fill' ? paintFill(a, L, fr, C) : paintStroke(a, L.src || L, fr, C); }).join(''); }
    if (!A.length && !exA.length && !C.nz) h = `<path d="${toD(L0)}" fill="none" class="empty"/>`;
  }
  if (mk0.length) { const b = it.clip ? bounds(it.clip) : isLeaf(it) ? subsBounds(vlists(it, geo(it)).flat()) : bounds(it); if (b) h += mk0.map(f => cropMarks(f, b)).join(''); }
  const ms = mkOn(it); if ((it.fo ?? 1) < 1 && !it.adjl && !C.nz) h = flHtml(h, it, rf, ms, C, W); else if (C.sh && rf.length && !ms && rf.every(f => f.t === 'shadow' || f.t === 'glow')) { /* Schatten für Illustrator getrennt vom Objekt, damit das Objekt ein Pfad bleibt */ let b = visBounds({ ...it, fx: it.fx.filter(f => !rf.includes(f)) }), u = ''; if (W && b) b = uni(b, warpBox(b, W)); const b0 = b; for (const f of rf) { const [q, c] = rasterFx(f.own ? h : u + h, f, f.own ? b0 : b); if (b) u = q.replace('<feMergeNode in="SourceGraphic"/></feMerge>', '</feMerge>') + u; b = uni(b, c); } h = u + h; }
  else if ((rf.length || ms) && C.nofx) C.nofx.fx = (C.nofx.fx || 0) + 1; else if (rf.length || ms) { let b = visBounds({ ...it, fx: it.fx.filter(f => !rf.includes(f)) }); if (W && b) { const c = warpBox(b, W); b = uni(b, c); } const st = ms ? rf.findIndex(f => STYLEFX.has(f.t)) : -1; let h0 = h, b0 = b; rf.forEach((f, i) => { if (i === st && b) h = maskWrap(h, ms, b, it.id); if (f.t === 'glow') { h0 = h; b0 = b; } /* own: Schatten vom Objekt selbst, nicht vom Schein (aus Photoshop) */ if (f.own && f.t === 'shadow' && b0) { const [q, c] = rasterFx(h0, f, b0); h = q + h; b = uni(b, c); } else [h, b] = rasterFx(h, f, b); }); if (ms && st < 0 && b) h = maskWrap(h, ms, b, it.id); }
  if (C.sh && it.op < 1 && (h.match(/<(path|image|rect|circle|ellipse)\b/g) || []).length > 1) { const b = visBounds(it); if (b) h = rgbaR(grow(b, 1), h); }
  if ((it.bs || it.bu) && !it.adjl && !C.nz && !C.nofx) h = biHtml(h, it, C, W);
  if (BX[it.bm] && !C.nz && !C.nofx && !it.adjl) return bxHtml(h, it, C, W);
  const o = it.op < 1 ? ` opacity="${n3(it.op)}"` : '', m = it.bm && it.bm !== 'normal' && !(BX[it.bm] && (C.nz || C.nofx)) ? ` style="mix-blend-mode:${BX[it.bm]?.alt || it.bm}"` : it.iso ? ' style="isolation:isolate"' : '';
  return `<g${C.noid ? '' : ` data-id="${it.id}"`}${it.adjl ? ' pointer-events="none"' : ''}${o}${m}>${h}</g>`;
}
const warpBox = (b, W) => subsBounds(W(tfSubs(mT(b.x, b.y), rectSubs(b.w, b.h, [0, 0, 0, 0]))));

/* Musterseiten: Objekte, deren Mitte auf der Musterseite liegt */
const onPage = (it, p) => { const b = bounds(it); return b && inside(p, { x: b.x + b.w / 2, y: b.y + b.h / 2 }); };
function masterHtml(pg, C = {}) { const m = pg.master && doc.masters.find(q => q.id === pg.master); if (!m) return ''; const h = doc.layers.filter(l => l.vis && l.print).flatMap(l => l.items).filter(i => onPage(i, m)).map(i => renderItem(i, { ...C, noid: 1 })).join(''); return h && `<g transform="translate(${n3(pg.x - m.x)} ${n3(pg.y - m.y)})">${h}</g>`; }

/* ---------- Export-SVG für einen Bereich ---------- */
/* Beim Export ändern sich die Objekte nicht: ihre Ausdehnung nur einmal rechnen, sonst dauern viele Seiten sehr lange. makeExport schaltet AHB ein */
let AHB = null; const artBox = it => { if (AHB?.has(it)) return AHB.get(it); const b = visBounds(it) || bounds(it) && grow(bounds(it), 1); AHB?.set(it, b); return b; };
function artHtml(area, o = {}) {
  const below = [], C = { text: o.text, below, nofx: o.nofx, sh: o.sh, paper: o.paper ?? !!o.bg }; below.bb = []; below.ly = []; below.it = []; if (!o.items) for (const p of doc.pages) if (hits(p, area)) { const h = masterHtml(p, C); if (h) { below.bb[below.length] = p; below.push(h); } }
  for (const l of o.items ? [{ vis: 1, print: 1, id: '', name: 'x', items: o.items }] : doc.layers) { if (!l.vis || !l.print || (o.layers && !o.layers.includes(l.id))) continue; const first = below.length; for (const it of l.items) { if (o.only && !o.only.includes(it.id)) continue; const vb = !it.hide && artBox(it); if (vb && hits(vb, area)) { for (const h of mtSplit(renderItem(it, C))) { below.bb[below.length] = vb; below.ly[below.length] = l.id; below.it[below.length] = it; below.push(h); } if (it.adjl) adjCol(it, below); } } if (o.named && below.length > first) { const part = below.splice(first); delete below.col; below.push(`<g id="${esc(l.name.replace(/\s+/g, '_'))}">${part.join('')}</g>`); } }
  return below;
}
/* Unter Einstellungsebenen kommt dasselbe Bild mehrfach vor: nur einmal ablegen und darauf verweisen */
function onceImg(s) {
  if (s.length < 2e5) return s; const n = new Map(); for (let i = 0; (i = s.indexOf('<image href="data:', i)) >= 0;) { const e = s.indexOf('/>', i) + 2; if (e < 2) break; if (e - i > 20000) { const t = s.slice(i, e); n.set(t, (n.get(t) || 0) + 1); } i = e; } let d = '', k = 0;
  for (const [t, c] of n) if (c > 1) { const i = 'bild' + ++k; s = s.split(t).join(`<use href="#${i}"/>`); d += `<image id="${i}" ` + t.slice(7); } if (!d) return s; const e = s.indexOf('>') + 1; return s.slice(0, e) + '\n<defs>' + d + '</defs>' + s.slice(e);
}
function svgDoc(area, o = {}) {
  const u = doc.unit === 'px' ? 'px' : 'mm', k = u === 'px' ? 4 / 3 : 25.4 / 72, body = (o.parts || artHtml(area, o)).join('\n').replace(/ data-id="[^"]*"/g, o.keep ? '$&' : '');
  let s = `<svg xmlns="http://www.w3.org/2000/svg" xmlns:xlink="http://www.w3.org/1999/xlink" width="${o.px ? o.px[0] : n3(area.w * k) + u}" height="${o.px ? o.px[1] : n3(area.h * k) + u}" viewBox="${[area.x, area.y, area.w, area.h].map(n3).join(' ')}">\n${o.title ? `<title>${esc(o.title)}</title>\n` : ''}${o.bg ? `<rect x="${n3(area.x)}" y="${n3(area.y)}" width="${n3(area.w)}" height="${n3(area.h)}" fill="${o.bg}"/>\n` : ''}${body}\n</svg>`;
  if (!o.keep) s = s.replace(/ data-r data-b="[^"]*"| data-op="1"| data-bx="1"| data-mk="[^"]*"/g, ''); return onceImg(s);
}
