/* Freude-Pinsel: ein Plugin für YugoArt. Lizenz: Apache-2.0 */
(() => {
/* ---- Kleine Helfer, in allen YugoArt-Plugins gleich ---- */
/* Text in fünf Sprachen, Kyrillisch entsteht aus der lateinischen Fassung */
const CYR = { 'dž': 'џ', 'lj': 'љ', 'nj': 'њ', a: 'а', b: 'б', c: 'ц', 'č': 'ч', 'ć': 'ћ', d: 'д', 'đ': 'ђ', e: 'е', f: 'ф', g: 'г', h: 'х', i: 'и', j: 'ј', k: 'к', l: 'л', m: 'м', n: 'н', o: 'о', p: 'п', r: 'р', s: 'с', 'š': 'ш', t: 'т', u: 'у', v: 'в', z: 'з', 'ž': 'ж' };
/* Adressen, Startbefehle und Namen bleiben lateinisch */
const cyr = s => s.replace(/--\S+|[\w-]+(?:\.[\w-]+)+(?:\/[\w-]+)*|AI Horde|Stable Diffusion WebUI|Forge|dž|lj|nj|[a-zčćđšž]/gi, m => { const c = CYR[m.toLowerCase()]; return !c ? m : m[0] === m[0].toLowerCase() ? c : c.toUpperCase(); });
const T = (de, en, fr, it, sr) => ({ de, en, fr, it, sr, 'sr-Cyrl': cyr(sr) });
const say = (t, ctx) => t[ctx.language] || t.en;
/* Zufall, der bei gleichem Startwert immer gleich ausfällt */
const dice = seed => { let a = (seed * 2654435761) >>> 0 || 1; return () => { a = (a + 0x6D2B79F5) | 0; let t = Math.imul(a ^ (a >>> 15), 1 | a); t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t; return ((t ^ (t >>> 14)) >>> 0) / 4294967296; }; };
const clamp = (v, a, b) => v < a ? a : v > b ? b : v, lerp = (a, b, t) => a + (b - a) * t;
const rgb = h => [1, 3, 5].map(i => parseInt(h.slice(i, i + 2), 16));
const hex = c => '#' + c.map(v => Math.round(clamp(v, 0, 255)).toString(16).padStart(2, '0')).join('');
const mix = (a, b, t) => { const p = rgb(a), q = rgb(b); return hex(p.map((v, i) => lerp(v, q[i], t))); };
/* heller (t größer 0) oder dunkler (t kleiner 0) */
const tone = (c, t) => mix(c, t > 0 ? '#ffffff' : '#000000', Math.abs(t));
const N = v => Math.round(v * 100) / 100, TAU = Math.PI * 2;
const line = (L, close = true) => L.length ? 'M' + L.map(p => N(p[0]) + ' ' + N(p[1])).join('L') + (close ? 'Z' : '') : '';
/* Weiche Kurve durch alle Punkte */
const curve = (L, close = false) => {
  const n = L.length; if (n < 3) return line(L, close);
  const at = i => close ? L[(i + n) % n] : L[clamp(i, 0, n - 1)]; let d = `M${N(L[0][0])} ${N(L[0][1])}`;
  for (let i = 0; i < n - (close ? 0 : 1); i++) { const a = at(i - 1), b = at(i), c = at(i + 1), e = at(i + 2); d += `C${N(b[0] + (c[0] - a[0]) / 6)} ${N(b[1] + (c[1] - a[1]) / 6)} ${N(c[0] - (e[0] - b[0]) / 6)} ${N(c[1] - (e[1] - b[1]) / 6)} ${N(c[0])} ${N(c[1])}`; }
  return d + (close ? 'Z' : '');
};
const circle = (x, y, r) => `M${N(x - r)} ${N(y)}a${N(r)} ${N(r)} 0 1 0 ${N(2 * r)} 0a${N(r)} ${N(r)} 0 1 0 ${N(-2 * r)} 0Z`;
/* Der Strich wird geglättet und in gleich lange Schritte geteilt. at(s) liefert Ort, Richtung und Druck nach s Punkten Weg. */
function track(points, size, step) {
  let L = points.map(p => ({ x: p.x, y: p.y, p: p.pressure ?? 0.5 }));
  let len = 0; for (let i = 1; i < L.length; i++) len += Math.hypot(L[i].x - L[i - 1].x, L[i].y - L[i - 1].y);
  if (len < size * 0.4) { const { x, y, p } = L[0]; L = [{ x: x - size * 0.75, y, p }, { x, y, p }, { x: x + size * 0.75, y, p }]; }
  for (let k = 0; k < 4; k++) L = L.map((p, i) => i && i < L.length - 1 ? { x: (L[i - 1].x + 2 * p.x + L[i + 1].x) / 4, y: (L[i - 1].y + 2 * p.y + L[i + 1].y) / 4, p: (L[i - 1].p + 2 * p.p + L[i + 1].p) / 4 } : p);
  const S = [0]; for (let i = 1; i < L.length; i++) S.push(S[i - 1] + Math.hypot(L[i].x - L[i - 1].x, L[i].y - L[i - 1].y));
  const all = S[S.length - 1], n = clamp(Math.round(all / step), 2, 20000), Q = []; let j = 1;
  for (let i = 0; i <= n; i++) { const s = all * i / n; while (j < L.length - 1 && S[j] < s) j++; const t = S[j] > S[j - 1] ? (s - S[j - 1]) / (S[j] - S[j - 1]) : 0, a = L[j - 1], b = L[j]; Q.push({ x: lerp(a.x, b.x, t), y: lerp(a.y, b.y, t), p: lerp(a.p, b.p, t), s }); }
  Q.forEach((q, i) => { const a = Q[Math.max(0, i - 1)], b = Q[Math.min(n, i + 1)], l = Math.hypot(b.x - a.x, b.y - a.y) || 1; q.tx = (b.x - a.x) / l; q.ty = (b.y - a.y) / l; });
  const at = s => {
    const f = clamp(s / all, 0, 1) * n, i = Math.min(n - 1, Math.floor(f)), t = f - i, a = Q[i], b = Q[i + 1]; let tx = lerp(a.tx, b.tx, t), ty = lerp(a.ty, b.ty, t); const l = Math.hypot(tx, ty) || 1; tx /= l; ty /= l;
    const o = s < 0 ? s : s > all ? s - all : 0; return { x: lerp(a.x, b.x, t) + tx * o, y: lerp(a.y, b.y, t) + ty * o, p: lerp(a.p, b.p, t), tx, ty, nx: -ty, ny: tx, s };
  };
  return { Q, len: all, at };
}
/* Figur in eigenen Koordinaten (u nach vorn, v zur Seite) an einen Ort setzen */
const place = (x, y, dir, k = 1) => { const c = Math.cos(dir) * k, s = Math.sin(dir) * k; return (u, v) => [x + u * c - v * s, y + u * s + v * c]; };
const press = p => 0.45 + 0.55 * p;
/* Schmaler Halm von a über den Griff q nach b, unten breit und oben spitz */
const blade = (ax, ay, qx, qy, bx, by, w) => { const l = Math.hypot(bx - ax, by - ay) || 1, nx = -(by - ay) / l * w / 2, ny = (bx - ax) / l * w / 2; return `M${N(ax + nx)} ${N(ay + ny)}Q${N(qx + nx * 0.8)} ${N(qy + ny * 0.8)} ${N(bx)} ${N(by)}Q${N(qx - nx * 0.8)} ${N(qy - ny * 0.8)} ${N(ax - nx)} ${N(ay - ny)}Z`; };

const COLORS = (id = 'natural') => ({ id: 'colors', name: T('Farben', 'Colors', 'Couleurs', 'Colori', 'Boje'), type: 'select', default: id, options: [
  { id: 'natural', name: T('Natürliche Farben', 'Natural colors', 'Couleurs naturelles', 'Colori naturali', 'Prirodne boje') },
  { id: 'brush', name: T('Pinselfarbe von oben', 'Brush color from the top bar', 'Couleur du pinceau en haut', 'Colore del pennello in alto', 'Boja kista odozgo') }] });
const DENSITY = { id: 'density', name: T('Dichte', 'Density', 'Densité', 'Densità', 'Gustina'), unit: '%', min: 20, max: 200, default: 100 };

/* ---------- Ranke ---------- */
function vine({ points, size, color, params, seed }) {
  const R = dice(seed), t = track(points, size, size / 12), own = params.colors === 'brush', leaf = own ? color : '#4f8a3c', stem = own ? color : '#55662f', out = [], front = [];
  const W = s => size * 0.042 * press(t.at(s).p) * (0.35 + 0.65 * Math.min(1, (t.len - s) / (size * 2))) * Math.min(1, 0.4 + s / size);
  /* Stängel mit leichtem Schwung */
  const sway = s => Math.sin(s / size * 1.9 + 1) * size * 0.07 * Math.min(1, s / size), mid = s => { const q = t.at(s), k = sway(s); return { ...q, x: q.x + q.nx * k, y: q.y + q.ny * k }; };
  const A = [], B = []; for (let i = 0, n = Math.max(6, Math.round(t.len / size * 6)); i <= n; i++) { const s = t.len * i / n, q = mid(s), w = W(s); A.push([q.x + q.nx * w, q.y + q.ny * w]); B.unshift([q.x - q.nx * w, q.y - q.ny * w]); }
  const stemPath = curve(A) + curve(B).replace('M', 'L') + 'Z';
  const makeLeaf = (x, y, dir, l, tint) => {
    const f = place(x, y, dir, l), bend = (R() - 0.5) * 0.3, P = (u, v) => { const [a, b] = f(u, v + bend * u * u); return N(a) + ' ' + N(b); }, w = params.leaf === 'round' ? 0.36 : params.leaf === 'narrow' ? 0.14 : 0.25, c = tone(leaf, tint), stalk = 0.12;
    const upper = `M${P(0, 0)}L${P(stalk, 0.012)}C${P(0.25, w * 1.25)} ${P(0.65, w * 1.2)} ${P(1, 0)}`, lower = `M${P(0, 0)}L${P(stalk, -0.012)}C${P(0.25, -w * 1.25)} ${P(0.65, -w * 1.2)} ${P(1, 0)}`, mid2 = `C${P(0.7, 0.02)} ${P(0.4, 0.01)} ${P(0, 0)}Z`;
    front.push({ path: upper + mid2, fill: c }, { path: lower + mid2, fill: tone(c, own ? 0.18 : -0.16) });
    let veins = ''; for (const k of [0.3, 0.48, 0.66]) for (const e of [1, -1]) veins += `M${P(k, 0)}Q${P(k + 0.08, e * w * 0.35)} ${P(k + 0.17, e * w * 0.62)}`; front.push({ path: `M${P(0.05, 0)}Q${P(0.5, 0.015)} ${P(0.93, 0)}` + veins, fill: null, stroke: tone(c, own ? 0.45 : 0.32), strokeWidth: N(Math.max(0.1, l * 0.014)) });
  };
  const gap = size * 0.25 / (params.density / 100); let side = R() < 0.5 ? 1 : -1, n = 0;
  for (let s = size * 0.12; s < t.len - size * 0.1; s += gap * (0.8 + R() * 0.4)) {
    const q = mid(s), dir = Math.atan2(q.ty, q.tx), l = size * 0.56 * press(q.p) * (0.8 + R() * 0.35) * (0.55 + 0.45 * Math.min(1, (t.len - s) / size)); side = -side; n++;
    if (n % 5 === 3 && params.curls) { /* Kringel */
      const f = place(q.x, q.y, dir + side * 0.55, l), L = []; for (let i = 0; i <= 34; i++) { const a = i / 34 * TAU * 1.45, r = 0.34 * Math.pow(1 - i / 36, 1.1); L.push(f(0.42 + Math.sin(a) * r, side * (0.34 - Math.cos(a) * r))); } out.push({ path: curve([f(0, 0), f(0.18, 0.0), ...L]), fill: null, stroke: stem, strokeWidth: N(size * 0.022) });
    } else if (n % 6 === 5 && params.flowers) { /* Blüte */
      const f0 = place(q.x, q.y, dir + side * 1.05, l), [cx, cy] = f0(0.72, 0), r = l * 0.34, c = own ? tone(color, 0.35) : params.flower, turn = R() * TAU; out.push({ path: `M${f0(0, 0).map(N).join(' ')}Q${f0(0.35, 0.08 * side).map(N).join(' ')} ${N(cx)} ${N(cy)}`, fill: null, stroke: stem, strokeWidth: N(size * 0.03) });
      for (let k = 0; k < 5; k++) { const f = place(cx, cy, turn + k * TAU / 5, r), P = (u, v) => f(u, v).map(N).join(' '); front.push({ path: `M${P(0, 0)}C${P(0.25, 0.5)} ${P(0.8, 0.62)} ${P(1, 0.14)}Q${P(0.9, 0)} ${P(1, -0.14)}C${P(0.8, -0.62)} ${P(0.25, -0.5)} ${P(0, 0)}Z`, fill: tone(c, k % 2 ? 0.1 : 0), stroke: tone(c, -0.22), strokeWidth: N(r * 0.03) }); }
      front.push({ path: circle(cx, cy, r * 0.24), fill: own ? color : '#f2b632' });
    } else makeLeaf(q.x, q.y, dir + side * (0.75 + R() * 0.35), l, own ? 0 : (R() - 0.5) * 0.3);
  }
  const e = mid(t.len); makeLeaf(e.x, e.y, Math.atan2(e.ty, e.tx) + 0.1, size * 0.38 * press(e.p), own ? 0 : 0.12);
  return { shapes: [...out, { path: stemPath, fill: stem }, ...front] };
}

/* ---------- Fell und Gras ---------- */
function hair({ points, size, color, params, seed }) {
  const R = dice(seed), t = track(points, size, size / 10), grass = params.mode === 'grass', base = params.colors === 'brush' ? color : grass ? '#4e8a34' : '#9a6a3c', wild = params.wild / 100, L = [];
  const n = clamp(Math.round(t.len / size * (grass ? 40 : 170) * params.density / 100), 8, 5000);
  for (let i = 0; i < n; i++) {
    const q = t.at(R() * t.len), k = press(q.p) * size;
    if (grass) {
      const x = q.x + (R() - 0.5) * size * 0.08, depth = R(), y = q.y + (depth - 0.5) * size * 0.16, h = k * (0.45 + 0.55 * R()) * (1.05 - depth * 0.25), lean = (R() - 0.5) * (0.25 + wild * 1.1) * h, w = k * (0.035 + R() * 0.035);
      L.push({ z: y, s: { path: blade(x, y, x + lean * 0.12, y - h * 0.62, x + lean, y - h * (1 - Math.abs(lean / h) * 0.25), w), fill: tone(base, lerp(-0.42, 0.22, depth) + (R() - 0.5) * 0.24) } });
    } else {
      const v = (R() * 2 - 1), side = v * k * 0.42, l = k * (0.42 + R() * 0.35), a = Math.atan2(q.ty, q.tx) + v * 0.5 + (R() - 0.5) * (0.25 + wild * 1.6), x = q.x + q.nx * side, y = q.y + q.ny * side, b = a + (R() - 0.5) * (0.4 + wild), light = R();
      L.push({ z: q.s + light * k * 0.35, s: { path: blade(x, y, x + Math.cos(a) * l * 0.5, y + Math.sin(a) * l * 0.5, x + Math.cos(b) * l, y + Math.sin(b) * l, k * (0.026 + R() * 0.03)), fill: tone(base, lerp(-0.45, 0.4, light) - Math.abs(v) * 0.12) } });
    }
  }
  L.sort((a, b) => a.z - b.z); return { shapes: L.map(o => o.s) };
}

/* ---------- Seil und Kette ---------- */
function rope({ points, size, color, params }) {
  const t = track(points, size, size / 14), out = [];
  if (params.mode === 'chain') {
    const c = params.colors === 'brush' ? color : '#aab2bd', L = size * 1.5, pitch = L * 0.7, n = Math.max(1, Math.round((t.len - L) / (pitch * 2))) * 2 + 1, back = [], front = [];
    /* Glied als Ring entlang des Weges gebogen: u entlang, v quer */
    const oval = (s, hl, hw) => { const P = []; for (let i = 0; i < 28; i++) { const a = i / 28 * TAU, ca = Math.cos(a), sa = Math.sin(a), u = Math.sign(ca) * Math.pow(Math.abs(ca), 0.75) * hl, v = Math.sign(sa) * Math.pow(Math.abs(sa), 0.8) * hw, q = t.at(s + u); P.push([q.x + q.nx * v, q.y + q.ny * v]); } return P; };
    const run = Math.max(t.len - L, 0), real = n > 1 ? run / (n - 1) : 0;
    for (let i = 0; i < n; i++) {
      const s = n > 1 ? L / 2 + i * real : t.len / 2, hl = Math.max(L / 2, real * 0.71), ring = (o, i2) => curve(oval(s, o * hl, size * 0.5 * o), true) + curve(oval(s, hl - size * i2, size * (0.5 - i2)).reverse(), true);
      if (i % 2 === 0) back.push({ path: ring(1, 0.2), fill: c, stroke: tone(c, -0.62), strokeWidth: N(size * 0.03) }, { path: curve(oval(s, hl - size * 0.06, size * 0.44), true) + curve(oval(s, hl - size * 0.11, size * 0.39).reverse(), true), fill: tone(c, 0.6) });
      else front.push({ path: curve(oval(s, hl * 0.98, size * 0.115), true), fill: tone(c, -0.12), stroke: tone(c, -0.62), strokeWidth: N(size * 0.03) }, { path: curve(oval(s, hl * 0.78, size * 0.03).map(p => p), true), fill: tone(c, 0.55) });
    }
    return { shapes: [...back, ...front] };
  }
  /* Seil: schräge Litzen, jede überdeckt die vorige ein wenig */
  const c = params.colors === 'brush' ? color : '#c79a5b', hw = size * 0.36, pitch = size * 0.34, lean = size * 0.36, dark = tone(c, -0.55), A = [], B = [];
  for (let i = 0, m = Math.max(4, Math.round(t.len / size * 6)); i <= m; i++) { const q = t.at(t.len * i / m); A.push([q.x + q.nx * hw * 0.94, q.y + q.ny * hw * 0.94]); B.unshift([q.x - q.nx * hw * 0.94, q.y - q.ny * hw * 0.94]); }
  out.push({ path: curve(A) + curve(B).replace('M', 'L') + 'Z', fill: dark });
  const n = Math.max(2, Math.round((t.len - 2 * lean) / pitch)), real = Math.max(t.len - 2 * lean, size * 0.3) / n, X = (s, v) => { const q = t.at(clamp(s, 0, t.len)); return [q.x + q.nx * v * hw, q.y + q.ny * v * hw]; };
  for (let i = -2; i <= n + 2; i++) {
    const s = lean + i * real, F = [], G = [], H = [], fat = real * 0.62;
    for (let k = 0; k <= 10; k++) { const v = -1 + k / 5, m = s + lean * (v + Math.sin(v * Math.PI) * 0.16), w = fat * Math.pow(Math.max(0, 1 - Math.pow(Math.abs(v), 3.2)), 0.5) + size * 0.012; F.push(X(m - w, v)); G.unshift(X(m + w, v)); if (k > 1 && k < 9) H.push(X(m - w * 0.32, v * 0.92)); }
    out.push({ path: curve([...F, ...G], true), fill: tone(c, i % 3 === 0 ? 0.04 : i % 3 === 1 ? -0.05 : 0.1), stroke: dark, strokeWidth: N(size * 0.022) }, { path: curve(H), fill: null, stroke: tone(c, 0.45), strokeWidth: N(size * 0.03) });
  }
  for (const s of [0.09, t.len / size - 0.09]) { /* Wicklung an den Enden */ const w = size * 0.11, a = s * size, P = [X(a - w, -1.12), X(a + w, -1.12), X(a + w, 1.12), X(a - w, 1.12)]; out.push({ path: line(P), fill: tone(c, -0.35), stroke: dark, strokeWidth: N(size * 0.02) }); }
  return { shapes: out };
}

/* ---------- Lichterkette ---------- */
const BULBS = ['#ff4b4b', '#ffc53d', '#3ecf6e', '#3f9bff', '#ff7ad1', '#ff8a34'];
function lights({ points, size, color, params, seed }) {
  const R = dice(seed), t = track(points, size, size / 10), wire = '#2f3b36', out = [], gap = size * 1.05 / (params.density / 100), n = Math.max(1, Math.round(t.len / gap)), start = Math.floor(R() * BULBS.length), glow = [];
  const P0 = []; for (let i = 0, m = Math.max(4, Math.round(t.len / size * 5)); i <= m; i++) { const q = t.at(t.len * i / m); P0.push([q.x, q.y]); }
  out.push({ path: curve(P0), fill: null, stroke: wire, strokeWidth: N(size * 0.06) });
  for (let i = 0; i < n; i++) {
    const q = t.at(t.len * (i + 0.5) / n), k = size * 0.8 * press(q.p), c = params.light === 'warm' ? '#ffd27a' : params.light === 'brush' ? color : BULBS[(i + start) % BULBS.length], f = place(q.x, q.y, Math.PI / 2 + (R() - 0.5) * 0.3, k), P = (u, v) => f(u, v).map(N).join(' '), [gx, gy] = f(0.58, 0);
    if (params.glow) for (const [r, o] of [[0.95, 0.1], [0.68, 0.16], [0.47, 0.24]]) glow.push({ path: circle(gx, gy, k * r), fill: c, opacity: o });
    out.push({ path: `M${P(0.24, 0.1)}C${P(0.36, 0.34)} ${P(0.72, 0.36)} ${P(1, 0)}C${P(0.72, -0.36)} ${P(0.36, -0.34)} ${P(0.24, -0.1)}Z`, fill: c, stroke: tone(c, -0.35), strokeWidth: N(k * 0.025) }, { path: `M${P(0.4, 0.05)}C${P(0.48, 0.16)} ${P(0.66, 0.15)} ${P(0.78, 0.02)}C${P(0.66, 0.04)} ${P(0.5, 0.04)} ${P(0.4, 0.05)}Z`, fill: '#ffffff', opacity: 0.75 }, { path: `M${P(-0.03, 0.1)}L${P(0.27, 0.12)}L${P(0.27, -0.12)}L${P(-0.03, -0.1)}Z`, fill: wire }, { path: `M${P(0.09, 0.09)}L${P(0.09, -0.09)}M${P(0.17, 0.1)}L${P(0.17, -0.1)}`, fill: null, stroke: tone(wire, 0.4), strokeWidth: N(k * 0.025) });
  }
  return { shapes: [...glow, ...out] };
}

/* ---------- Geschenkband: feste Breite in einer Richtung, beim Wenden zeigt es die Rückseite ---------- */
function ribbon({ points, size, color, params }) {
  const t = track(points, size, Math.max(0.5, size / 16)), a = params.angle * Math.PI / 180, vx = Math.cos(a) * size / 2, vy = -Math.sin(a) * size / 2, c = params.colors === 'brush' ? color : '#d02a40', Q = t.Q, out = [], side = q => q.ty * vx - q.tx * vy, max = size / 2, E = (q, v) => [q.x + vx * v, q.y + vy * v];
  /* Vorderseite ist die Seite, die beim längsten Stück oben liegt */
  const sum = Q.reduce((x, q) => x + Math.sign(side(q)), 0) < 0 ? -1 : 1, front = q => side(q) * sum >= 0; let from = 0, turn = 0;
  const flush = to => {
    if (to <= from) return; const S = Q.slice(from, Math.min(Q.length, to + 2)), f = front(Q[Math.floor((from + to) / 2)]), b = f ? c : tone(c, -0.38), strip = (u, v, L = S) => line([...L.map(q => E(q, u)), ...L.map(q => E(q, v)).reverse()]);
    out.push({ path: strip(-1, 1), fill: b }); if (params.edge) for (const [u, v] of [[-0.86, -0.72], [0.72, 0.86]]) out.push({ path: strip(u, v), fill: f ? params.edgeColor : mix(params.edgeColor, '#000000', 0.35) });
    /* zum Falz hin wird es dunkler */
    for (const [k, o] of [[0.62, 0.1], [0.42, 0.12], [0.22, 0.16]]) { let L = []; const put = () => { if (L.length > 1) out.push({ path: strip(-1, 1, L), fill: '#000000', opacity: o }); L = []; }; for (const q of S) if (Math.abs(side(q)) < max * k) L.push(q); else put(); put(); }
    for (const v of [-1, 1]) out.push({ path: line(S.map(q => E(q, v)), false), fill: null, stroke: tone(b, -0.35), strokeWidth: N(size * 0.018) }); from = to;
  };
  for (let i = 1; i < Q.length; i++) { let d = Math.atan2(Q[i].ty, Q[i].tx) - Math.atan2(Q[i - 1].ty, Q[i - 1].tx); d = Math.atan2(Math.sin(d), Math.cos(d)); turn += Math.abs(d); if (side(Q[i]) * side(Q[i - 1]) < 0 || turn > 0.6) { flush(i); turn = 0; } }
  flush(Q.length - 1);
  /* Schwalbenschwanz an beiden Enden */
  for (const [q, d] of [[Q[0], -1], [Q[Q.length - 1], 1]]) { const l = size * 0.5, x = q.tx * d * l, y = q.ty * d * l, A = E(q, -1), B = E(q, 1), f = front(q) ? c : tone(c, -0.38), I = [q.x + x * 0.35, q.y + y * 0.35], A2 = [A[0] + x, A[1] + y], B2 = [B[0] + x, B[1] + y]; out[d < 0 ? 'unshift' : 'push'](...[{ path: line([A, A2, I, B2, B]), fill: f, stroke: f, strokeWidth: 0.2 }, { path: line([A, A2, I, B2, B], false), fill: null, stroke: tone(f, -0.35), strokeWidth: N(size * 0.018) }]); }
  return { shapes: out };
}

/* ---------- Tannenwald ---------- */
function firs({ points, size, color, params, seed }) {
  const R = dice(seed), t = track(points, size, size / 8), base = params.colors === 'brush' ? color : '#2f6b46', n = clamp(Math.round(t.len / size * 3.4 * params.density / 100), 1, 1500), Z = [];
  for (let i = 0; i < n; i++) { const q = t.at(t.len * (i + 0.5 + (R() - 0.5) * 0.9) / n); Z.push({ x: q.x, y: q.y + (R() - 0.5) * size * 0.28, h: size * press(q.p) * (0.62 + R() * 0.5), c: tone(base, (R() - 0.5) * 0.3), r: R() }); }
  Z.sort((a, b) => a.y - b.y); const out = [];
  for (const { x, y, h, c, r } of Z) {
    const w = h * (0.2 + r * 0.05), tiers = h > size * 0.8 ? 5 : 4, X = (u, v) => [x + u * w, y - v * h];
    out.push({ path: line([X(-0.13, 0), X(0.13, 0), X(0.1, 0.2), X(-0.1, 0.2)]), fill: params.colors === 'brush' ? tone(color, -0.35) : '#5a4030' });
    for (let k = 0; k < tiers; k++) {
      const lo = 0.1 + 0.62 * k / tiers, hi = k === tiers - 1 ? 1 : lo + 0.4, b = 1 - 0.68 * k / (tiers - 1 || 1), L = [], M = []; const teeth = 6;
      for (let j = 0; j <= teeth * 2; j++) { const u = -1 + j / teeth, dip = j % 2 ? 0.035 : -0.012; L.push(X(u * b, lo + Math.abs(u) * -0.03 + dip + 0.03)); if (u >= -0.001) M.push(X(u * b, lo + Math.abs(u) * -0.03 + dip + 0.03)); }
      out.push({ path: line([X(0, hi), ...L]), fill: c }, { path: line([X(0, hi), X(0.12 * b, lo + 0.16), ...M]), fill: tone(c, -0.28) });
      /* Schnee liegt auf jeder Zweigreihe: oben glatt, unten in Zungen */
      if (params.snow) { const y0 = k === tiers - 1 ? hi : Math.min(hi, lo + 0.62 / tiers + 0.13), w0 = b * (hi - y0) / (hi - lo), U = [-1, -0.72, -0.5, -0.22, 0, 0.26, 0.5, 0.75, 1], G = [0.02, 0.09, 0.02, 0.1, 0.03, 0.1, 0.02, 0.08, 0.02]; out.push({ path: line([X(-w0, y0), X(w0, y0), ...U.map((u, i) => X(u * b * 0.86, lo + 0.085 - G[i] * 0.55 + (1 - Math.abs(u)) * 0.03)).reverse()]), fill: '#f3f8ff' }, { path: line([X(0, y0), X(w0, y0), ...U.map((u, i) => X(u * b * 0.86, lo + 0.085 - G[i] * 0.55 + (1 - Math.abs(u)) * 0.03)).slice(4).reverse()]), fill: '#d5e3f2' }); }
    }
  }
  return { shapes: out };
}

yugoart.plugin({
  api: 1, id: 'yugoart.pinsel', name: T('Freude-Pinsel', 'Joyful Brushes', 'Pinceaux joyeux', 'Pennelli allegri', 'Veseli kistovi'), version: '1.0', author: 'YugoArt', license: 'Apache-2.0',
  description: T('Sechs Pinsel aus echten Vektorformen: Ranke, Fell und Gras, Seil und Kette, Lichterkette, Geschenkband, Tannenwald.', 'Six brushes made of real vector shapes: vine, fur and grass, rope and chain, string lights, ribbon, fir forest.', 'Six pinceaux en vraies formes vectorielles : liane, fourrure et herbe, corde et chaîne, guirlande lumineuse, ruban, forêt de sapins.', 'Sei pennelli di vere forme vettoriali: tralcio, pelo ed erba, corda e catena, luci, nastro, bosco di abeti.', 'Šest kistova od pravih vektorskih oblika: loza, krzno i trava, uže i lanac, svjetleći lanac, ukrasna traka, jelova šuma.'),
  brushes: [
    { id: 'vine', name: T('Ranke', 'Vine', 'Liane', 'Tralcio', 'Loza'), stroke: vine, params: [COLORS(), { id: 'leaf', name: T('Blätter', 'Leaves', 'Feuilles', 'Foglie', 'Listovi'), type: 'select', default: 'pointed', options: [{ id: 'pointed', name: T('Spitz', 'Pointed', 'Pointues', 'Appuntite', 'Šiljasti') }, { id: 'round', name: T('Rund', 'Round', 'Rondes', 'Rotonde', 'Okrugli') }, { id: 'narrow', name: T('Schmal', 'Narrow', 'Étroites', 'Strette', 'Uski') }] }, DENSITY, { id: 'curls', name: T('Kringel', 'Curls', 'Vrilles', 'Riccioli', 'Vitice'), type: 'checkbox', default: true }, { id: 'flowers', name: T('Blüten', 'Flowers', 'Fleurs', 'Fiori', 'Cvjetovi'), type: 'checkbox', default: true }, { id: 'flower', name: T('Farbe der Blüten', 'Flower color', 'Couleur des fleurs', 'Colore dei fiori', 'Boja cvjetova'), type: 'color', default: '#e0567d' }] },
    { id: 'hair', name: T('Fell und Gras', 'Fur and grass', 'Fourrure et herbe', 'Pelo ed erba', 'Krzno i trava'), stroke: hair, params: [{ id: 'mode', name: T('Art', 'Type', 'Type', 'Tipo', 'Vrsta'), type: 'select', default: 'grass', options: [{ id: 'grass', name: T('Gras, wächst nach oben', 'Grass, grows upward', 'Herbe, pousse vers le haut', 'Erba, cresce verso l’alto', 'Trava, raste prema gore') }, { id: 'fur', name: T('Fell, folgt dem Strich', 'Fur, follows the stroke', 'Fourrure, suit le trait', 'Pelo, segue il tratto', 'Krzno, prati potez') }] }, COLORS(), DENSITY, { id: 'wild', name: T('Zerzaust', 'Messy', 'Ébouriffé', 'Arruffato', 'Raščupano'), unit: '%', min: 0, max: 100, default: 35 }] },
    { id: 'rope', name: T('Seil und Kette', 'Rope and chain', 'Corde et chaîne', 'Corda e catena', 'Uže i lanac'), stroke: rope, params: [{ id: 'mode', name: T('Art', 'Type', 'Type', 'Tipo', 'Vrsta'), type: 'select', default: 'rope', options: [{ id: 'rope', name: T('Seil', 'Rope', 'Corde', 'Corda', 'Uže') }, { id: 'chain', name: T('Kette', 'Chain', 'Chaîne', 'Catena', 'Lanac') }] }, COLORS()] },
    { id: 'lights', name: T('Lichterkette', 'String lights', 'Guirlande lumineuse', 'Luci a catena', 'Svjetleći lanac'), stroke: lights, params: [{ id: 'light', name: T('Licht', 'Light', 'Lumière', 'Luce', 'Svjetlo'), type: 'select', default: 'mixed', options: [{ id: 'mixed', name: T('Bunt', 'Multicolored', 'Multicolore', 'Multicolore', 'Šareno') }, { id: 'warm', name: T('Warmweiß', 'Warm white', 'Blanc chaud', 'Bianco caldo', 'Toplo bijelo') }, { id: 'brush', name: T('Pinselfarbe von oben', 'Brush color from the top bar', 'Couleur du pinceau en haut', 'Colore del pennello in alto', 'Boja kista odozgo') }] }, DENSITY, { id: 'glow', name: T('Leuchten', 'Glow', 'Halo', 'Bagliore', 'Sjaj'), type: 'checkbox', default: true }] },
    { id: 'ribbon', name: T('Geschenkband', 'Ribbon', 'Ruban', 'Nastro', 'Ukrasna traka'), stroke: ribbon, params: [COLORS(), { id: 'angle', name: T('Winkel des Bandes', 'Ribbon angle', 'Angle du ruban', 'Angolo del nastro', 'Ugao trake'), unit: '°', min: 0, max: 180, default: 60 }, { id: 'edge', name: T('Zierstreifen', 'Edge stripes', 'Bandes décoratives', 'Strisce decorative', 'Ukrasne pruge'), type: 'checkbox', default: true }, { id: 'edgeColor', name: T('Farbe der Streifen', 'Stripe color', 'Couleur des bandes', 'Colore delle strisce', 'Boja pruga'), type: 'color', default: '#f3c969' }] },
    { id: 'firs', name: T('Tannenwald', 'Fir forest', 'Forêt de sapins', 'Bosco di abeti', 'Jelova šuma'), stroke: firs, params: [COLORS(), DENSITY, { id: 'snow', name: T('Schnee', 'Snow', 'Neige', 'Neve', 'Snijeg'), type: 'checkbox', default: false }] }
  ]
});
})();
