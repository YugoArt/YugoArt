/* Freude-Filter: ein Plugin für YugoArt. Lizenz: Apache-2.0 */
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
const TAU = Math.PI * 2, lum = (r, g, b) => r * 0.299 + g * 0.587 + b * 0.114;
/* Rauschen: stufenlos, mit Startwert, Wolken aus mehreren Größen */
const noise = seed => {
  const R = dice(seed), G = new Float32Array(65536); for (let i = 0; i < 65536; i++) G[i] = R();
  const one = (x, y) => { const i = Math.floor(x), j = Math.floor(y), u = x - i, v = y - j, a = u * u * (3 - 2 * u), b = v * v * (3 - 2 * v), g = (p, q) => G[((q & 255) << 8) | (p & 255)]; return lerp(lerp(g(i, j), g(i + 1, j), a), lerp(g(i, j + 1), g(i + 1, j + 1), a), b); };
  return { one, cloud(x, y, n = 5) { let s = 0, k = 0.5, t = 0; for (let i = 0; i < n; i++) { s += one(x, y) * k; t += k; x = x * 2.03 + 17.3; y = y * 2.03 + 9.1; k *= 0.5; } return s / t; } };
};
/* Weichzeichnen: erst verkleinern, dann dreimal mitteln. Schnell auch bei großen Fotos. Helles zählt mehr, wie bei einer Linse. */
function soft(im, r) {
  const q = Math.max(1, Math.floor(r / 3)), W = im.width, H = im.height, s = im.data, w = Math.ceil(W / q), h = Math.ceil(H / q); let A = new Float32Array(w * h * 4), B = new Float32Array(w * h * 4);
  for (let y = 0; y < h; y++) for (let x = 0; x < w; x++) { let a = 0, b = 0, c = 0, e = 0, n = 0; for (let j = y * q; j < Math.min(H, y * q + q); j++) for (let i = x * q; i < Math.min(W, x * q + q); i++) { const o = (j * W + i) * 4, k = s[o + 3] / 255; a += s[o] * s[o] * k; b += s[o + 1] * s[o + 1] * k; c += s[o + 2] * s[o + 2] * k; e += k; n++; } const o = (y * w + x) * 4; A[o] = a / n; A[o + 1] = b / n; A[o + 2] = c / n; A[o + 3] = e / n; }
  const m = Math.max(0, Math.round((Math.sqrt(4 * (r / q) ** 2 + 1) - 1) / 2)), pass = (S, D, n, len, st, ln) => { for (let l = 0; l < n; l++) for (let c = 0; c < 4; c++) { const o = l * ln + c, at = i => S[o + clamp(i, 0, len - 1) * st]; let t = 0; for (let i = -m; i <= m; i++) t += at(i); for (let i = 0; i < len; i++) { D[o + i * st] = t / (2 * m + 1); t += at(i + m + 1) - at(i - m); } } };
  if (m) for (let k = 0; k < 3; k++) { pass(A, B, h, w, 4, w * 4); pass(B, A, w, h, w * 4, 4); }
  const out = new Float32Array(4);
  return { at(x, y) { const u = clamp((x + 0.5) / q - 0.5, 0, w - 1), v = clamp((y + 0.5) / q - 0.5, 0, h - 1), i = Math.min(w - 1, Math.floor(u)), j = Math.min(h - 1, Math.floor(v)), a = u - i, b = v - j, i2 = Math.min(w - 1, i + 1), j2 = Math.min(h - 1, j + 1), p = (j * w + i) * 4, p2 = (j * w + i2) * 4, r1 = (j2 * w + i) * 4, r2 = (j2 * w + i2) * 4, k0 = (1 - a) * (1 - b), k1 = a * (1 - b), k2 = (1 - a) * b, k3 = a * b; const e = A[p + 3] * k0 + A[p2 + 3] * k1 + A[r1 + 3] * k2 + A[r2 + 3] * k3; for (let c = 0; c < 3; c++) out[c] = e > 0.001 ? Math.sqrt((A[p + c] * k0 + A[p2 + c] * k1 + A[r1 + c] * k2 + A[r2 + c] * k3) / e) : 0; out[3] = e * 255; return out; } };
}
/* Zwischen vier Pixeln lesen, Durchsichtiges färbt nicht ab */
const reader = (s, W, H) => { const o = new Float32Array(4); return (x, y) => { x = clamp(x, 0, W - 1); y = clamp(y, 0, H - 1); const i = Math.floor(x), j = Math.floor(y), a = x - i, b = y - j, i2 = Math.min(W - 1, i + 1), j2 = Math.min(H - 1, j + 1), P = [(j * W + i) * 4, (j * W + i2) * 4, (j2 * W + i) * 4, (j2 * W + i2) * 4], k = [(1 - a) * (1 - b), a * (1 - b), (1 - a) * b, a * b]; o[0] = o[1] = o[2] = o[3] = 0; for (let n = 0; n < 4; n++) { const f = k[n] * s[P[n] + 3]; o[0] += s[P[n]] * f; o[1] += s[P[n] + 1] * f; o[2] += s[P[n] + 2] * f; o[3] += f; } if (o[3] > 0) { o[0] /= o[3]; o[1] /= o[3]; o[2] /= o[3]; } return o; }; };
const every = (ctx, y, H) => { if (y % 64 === 0) ctx.progress(y / H); };

/* Genauer Abstand jedes Pixels zur nächsten Grenze zwischen zwei Nummern */
function borders(L, W, H) {
  const INF = 1e12, D = new Float32Array(W * H).fill(INF); for (let y = 0; y < H; y++) for (let x = 0; x < W; x++) { const o = y * W + x; if (x + 1 < W && L[o] !== L[o + 1]) D[o] = D[o + 1] = 0; if (y + 1 < H && L[o] !== L[o + W]) D[o] = D[o + W] = 0; }
  const m = Math.max(W, H), f = new Float64Array(m), v = new Int32Array(m), z = new Float64Array(m + 1), run = (n, get, set) => { for (let i = 0; i < n; i++) f[i] = get(i); let k = 0; v[0] = 0; z[0] = -INF; z[1] = INF; for (let q = 1; q < n; q++) { let s; do { const p = v[k]; s = ((f[q] + q * q) - (f[p] + p * p)) / (2 * q - 2 * p); } while (s <= z[k] && --k > -1); k++; v[k] = q; z[k] = s; z[k + 1] = INF; } k = 0; for (let q = 0; q < n; q++) { while (z[k + 1] < q) k++; set(q, (q - v[k]) ** 2 + f[v[k]]); } };
  for (let x = 0; x < W; x++) run(H, i => D[i * W + x], (i, d) => { D[i * W + x] = d; }); for (let y = 0; y < H; y++) run(W, i => D[y * W + i], (i, d) => { D[y * W + i] = d; }); for (let i = 0; i < D.length; i++) D[i] = Math.sqrt(D[i]) + 0.5; return D;
}

/* ---------- Kleiner Planet ---------- */
function planet({ image, params }, ctx) {
  const { width: W, height: H, data: s } = image, out = new Uint8ClampedArray(s.length), turn = params.turn / 360, seam = params.seam / 100, inside = params.mode === 'tunnel', cx = W / 2, cy = H / 2, R0 = Math.hypot(cx, cy) * 100 / params.zoom;
  /* waagerecht gemittelte Fassungen gegen Flimmern in der Mitte */
  const M = [{ w: W, d: s }]; while (M[M.length - 1].w > 8) { const a = M[M.length - 1], w = Math.ceil(a.w / 2), e = new Uint8ClampedArray(w * H * 4); for (let y = 0; y < H; y++) for (let x = 0; x < w; x++) { const o = (y * w + x) * 4, p = (y * a.w + x * 2) * 4, q = (y * a.w + Math.min(a.w - 1, x * 2 + 1)) * 4, f = a.d[p + 3], g = a.d[q + 3], t = f + g || 1; for (let c = 0; c < 3; c++) e[o + c] = (a.d[p + c] * f + a.d[q + c] * g) / t; e[o + 3] = (f + g) / 2; } M.push({ w, d: e }); }
  const L = M.map(m => ({ w: m.w, at: reader(m.d, m.w, H) })), px = new Float32Array(4), read = (u, v, ratio) => { const f = clamp(Math.log2(Math.max(1, ratio)), 0, L.length - 1), i = Math.floor(f), t = f - i; const a = L[i].at(u * L[i].w - 0.5, v * (H - 1)); px.set(a); if (t > 0.02 && i + 1 < L.length) { const b = L[i + 1].at(u * L[i + 1].w - 0.5, v * (H - 1)); for (let c = 0; c < 4; c++) px[c] = lerp(px[c], b[c], t); } return px; }, col = new Float32Array(4);
  for (let y = 0; y < H; y++) {
    every(ctx, y, H); for (let x = 0; x < W; x++) {
      const dx = x + 0.5 - cx, dy = y + 0.5 - cy, r = Math.hypot(dx, dy); let u = Math.atan2(dx, -dy) / TAU + 0.5 + turn; u -= Math.floor(u); const k = r / R0, f = inside ? Math.pow(k, 0.7) : 1 - Math.pow(k, 0.85), v = clamp(f, 0, 1), ratio = W * (1 - seam) / (TAU * Math.max(0.5, r));
      /* die Naht: rechter und linker Rand gehen ineinander über */
      const span = 1 - seam, p = u * span; col.set(read(p, v, ratio)); const e = u * span; if (seam > 0 && e < seam) { const t = e / seam, b = read(span + e, v, ratio), q = t * t * (3 - 2 * t); for (let c = 0; c < 4; c++) col[c] = lerp(b[c], col[c], q); }
      const o = (y * W + x) * 4; out[o] = col[0]; out[o + 1] = col[1]; out[o + 2] = col[2]; out[o + 3] = col[3];
    }
  }
  return { width: W, height: H, data: out };
}

/* ---------- Miniatur ---------- */
function mini({ image, params }, ctx) {
  const { width: W, height: H, data: s } = image, big = Math.max(W, H), R = big * params.blur / 1000, a = params.angle * Math.PI / 180, nx = Math.sin(a), ny = Math.cos(a), mid = (params.pos / 100 - 0.5) * H, half = params.band / 200 * H, fade = Math.max(1, params.fade / 100 * H), sat = 1 + params.pop / 100, con = 1 + params.pop / 400;
  if (R < 0.3 && !params.pop) return image; ctx.progress(0.1); const L = R >= 0.3 ? [0.22, 0.5, 1].map((k, i) => { const q = soft(image, Math.max(0.6, R * k)); ctx.progress(0.2 + i * 0.15); return q; }) : null, K = [0, 0.22, 0.5, 1], c = [0, 0, 0];
  for (let y = 0; y < H; y++) {
    if (y % 64 === 0) ctx.progress(0.6 + 0.4 * y / H); for (let x = 0; x < W; x++) {
      const o = (y * W + x) * 4, v = (x - W / 2) * nx + (y - H / 2) * ny - mid, e = clamp((Math.abs(v) - half) / fade, 0, 1), t = e * e * (3 - 2 * e); c[0] = s[o]; c[1] = s[o + 1]; c[2] = s[o + 2]; let al = s[o + 3];
      if (L && t > 0) { let i = 0; while (i < 2 && t > K[i + 1]) i++; const f = (t - K[i]) / (K[i + 1] - K[i]); let ar = c[0], ag = c[1], ab = c[2], aa = al; if (i) { const p = L[i - 1].at(x, y); ar = p[0]; ag = p[1]; ab = p[2]; aa = p[3]; } const q = L[i].at(x, y); c[0] = lerp(ar, q[0], f); c[1] = lerp(ag, q[1], f); c[2] = lerp(ab, q[2], f); al = lerp(aa, q[3], f); }
      const g = lum(c[0], c[1], c[2]); for (let k = 0; k < 3; k++) s[o + k] = (g + (c[k] - g) * sat - 128) * con + 128; s[o + 3] = al;
    }
  }
  return image;
}

/* ---------- Lichtstrahlen ---------- */
function rays({ image, params }, ctx) {
  const { width: W, height: H, data: s } = image, q = Math.max(1, Math.ceil(Math.max(W, H) / 700)), w = Math.ceil(W / q), h = Math.ceil(H / q), M = new Float32Array(w * h), col = rgb(params.color), X = params.x / 100 * w, Y = params.y / 100 * h, th = params.from / 100 * 255, far = Math.hypot(w, h), N1 = noise(params.seed);
  for (let y = 0; y < h; y++) for (let x = 0; x < w; x++) { let t = 0, n = 0; for (let j = y * q; j < Math.min(H, y * q + q); j++) for (let i = x * q; i < Math.min(W, x * q + q); i++) { const o = (j * W + i) * 4; t += lum(s[o], s[o + 1], s[o + 2]) * s[o + 3] / 255; n++; } const l = t / n, d = Math.hypot(x - X, y - Y) / far; M[y * w + x] = clamp((l - th) / Math.max(12, 255 - th), 0, 1) * Math.max(0.12, 1 - d * 1.1) + 0.9 * Math.exp(-d * d * 60); }
  const at = (x, y) => { if (x < 0 || y < 0 || x > w - 1 || y > h - 1) return 0; const i = Math.floor(x), j = Math.floor(y), a = x - i, b = y - j, i2 = Math.min(w - 1, i + 1), j2 = Math.min(h - 1, j + 1); return lerp(lerp(M[j * w + i], M[j * w + i2], a), lerp(M[j2 * w + i], M[j2 * w + i2], a), b); };
  const L = new Float32Array(w * h), n = 72, len = params.length / 100, str = params.streaks / 100;
  for (let y = 0; y < h; y++) { if (y % 32 === 0) ctx.progress(0.7 * y / h); for (let x = 0; x < w; x++) { const dx = X - x, dy = Y - y; let t = 0, g = 0, k = 1; for (let i = 0; i < n; i++) { const f = len * i / n; t += at(x + dx * f, y + dy * f) * k; g += k; k *= 0.982; } const a = Math.atan2(dy, dx), z = N1.one(Math.cos(a) * 9 + 40, Math.sin(a) * 9 + 40) * 0.6 + N1.one(Math.cos(a) * 26 + 90, Math.sin(a) * 26 + 90) * 0.4; L[y * w + x] = t / g * lerp(1, clamp((z - 0.3) * 2.6, 0, 1.6), str); } }
  const amt = params.amount / 100 * 1.7; for (let y = 0; y < H; y++) { if (y % 64 === 0) ctx.progress(0.7 + 0.3 * y / H); for (let x = 0; x < W; x++) { const u = clamp((x + 0.5) / q - 0.5, 0, w - 1), v = clamp((y + 0.5) / q - 0.5, 0, h - 1), i = Math.floor(u), j = Math.floor(v), a = u - i, b = v - j, i2 = Math.min(w - 1, i + 1), j2 = Math.min(h - 1, j + 1), l = 1 - Math.exp(-lerp(lerp(L[j * w + i], L[j * w + i2], a), lerp(L[j2 * w + i], L[j2 * w + i2], a), b) * amt), o = (y * W + x) * 4; for (let k = 0; k < 3; k++) s[o + k] = 255 - (255 - s[o + k]) * (1 - l * col[k] / 255); } }
  return image;
}

/* ---------- Nebel ---------- */
function fog({ image, params }, ctx) {
  const { width: W, height: H, data: s } = image, c = rgb(params.color), F = noise(params.seed), top = 1 - params.height / 100, d = params.amount / 100, big = Math.max(W, H), z = 5 * 100 / params.size, q = Math.max(1, Math.round(big / 900)), w = Math.ceil(W / q) + 1, h = Math.ceil(H / q) + 1, A = new Float32Array(w * h);
  for (let y = 0; y < h; y++) { if (y % 32 === 0) ctx.progress(0.6 * y / h); for (let x = 0; x < w; x++) { const u = x * q / big * z, v = y * q / big * z * 2.3, a = F.cloud(u + 3, v + 7, 4), b = F.cloud(u + 31, v + 13, 4), n = F.cloud(u + a * 2.2, v + b * 1.6, 6), t = y * q / H, e = clamp((t - top + 0.18) / 0.45, 0, 1), up = e * e * (3 - 2 * e); A[y * w + x] = clamp((n - 0.5) * 2.4 * (params.wisps / 100) + 0.62, 0, 1.25) * up; } }
  for (let y = 0; y < H; y++) { if (y % 64 === 0) ctx.progress(0.6 + 0.4 * y / H); for (let x = 0; x < W; x++) { const u = x / q, v = y / q, i = Math.floor(u), j = Math.floor(v), a = u - i, b = v - j, p = j * w + i, r = p + w, f = 1 - Math.exp(-lerp(lerp(A[p], A[p + 1], a), lerp(A[r], A[r + 1], a), b) * d * 2.6), o = (y * W + x) * 4; for (let k = 0; k < 3; k++) s[o + k] = lerp(s[o + k], c[k], f); } }
  return image;
}

/* ---------- Buntglas: die Scheiben legen sich an das Motiv ---------- */
function glass({ image, params }, ctx) {
  const { width: W, height: H, data: s } = image, R = dice(params.seed), big = Math.max(W, H), z = big * params.size / 100, nx = Math.max(2, Math.round(W / z)), ny = Math.max(2, Math.round(H / z)), cw = W / nx, ch = H / ny, follow = params.follow / 100, B = soft(image, Math.max(1, big * 0.007)), S = [], lead = rgb(params.lead);
  for (let j = 0; j < ny; j++) for (let i = 0; i < nx; i++) { const x = (i + 0.5 + (R() - 0.5) * 0.8) * cw, y = (j + 0.5 + (R() - 0.5) * 0.8) * ch; S.push([x, y, ...B.at(x, y)].slice(0, 5)); }
  const kc = follow * follow * 9 * (z / 255) ** 2, near = (x, y, col, hit) => { const i = Math.floor(x / cw), j = Math.floor(y / ch); for (let b = Math.max(0, j - 2); b <= Math.min(ny - 1, j + 2); b++) for (let a = Math.max(0, i - 2); a <= Math.min(nx - 1, i + 2); a++) { const n = b * nx + a, p = S[n]; hit(n, (x - p[0]) ** 2 + (y - p[1]) ** 2 + kc * ((col[0] - p[2]) ** 2 + (col[1] - p[3]) ** 2 + (col[2] - p[4]) ** 2)); } };
  const st = Math.max(1, Math.round(Math.sqrt(W * H / 90000))); let G;
  for (let it = 0; it < 7; it++) { ctx.progress(it * 0.05); G = S.map(() => [0, 0, 0, 0, 0, 0]); for (let y = st >> 1; y < H; y += st) for (let x = st >> 1; x < W; x += st) { const c = B.at(x, y); let m = -1, d = 1e30; near(x, y, c, (n, e) => { if (e < d) { d = e; m = n; } }); const g = G[m], o = (Math.floor(y) * W + x) * 4; g[0] += x; g[1] += y; g[2] += s[o]; g[3] += s[o + 1]; g[4] += s[o + 2]; g[5]++; } if (it < 6) G.forEach((g, n) => { if (g[5]) { const i = n % nx, j = Math.floor(n / nx); S[n] = [clamp(g[0] / g[5], (i - 0.6) * cw, (i + 1.6) * cw), clamp(g[1] / g[5], (j - 0.6) * ch, (j + 1.6) * ch), g[2] / g[5], g[3] / g[5], g[4] / g[5]]; } }); }
  const sat = 1 + params.pop / 100, C = S.map((p, n) => { const g = G[n], c = g[5] ? [g[2] / g[5], g[3] / g[5], g[4] / g[5]] : [p[2], p[3], p[4]], l = lum(...c), k = 1 + (R() - 0.5) * 0.18; return c.map(v => clamp((l + (v - l) * sat) * k * 1.06 + 4, 0, 255)); }), lw = z * params.width / 100, N1 = noise(params.seed + 5);
  const Lb = new Int32Array(W * H); for (let y = 0; y < H; y++) { if (y % 32 === 0) ctx.progress(0.35 + 0.35 * y / H); for (let x = 0; x < W; x++) { let m = 0, d = 1e30; near(x, y, B.at(x, y), (n, e) => { if (e < d) { d = e; m = n; } }); Lb[y * W + x] = m; } }
  const E = lw > 0 ? borders(Lb, W, H) : null;
  for (let y = 0; y < H; y++) {
    if (y % 64 === 0) ctx.progress(0.8 + 0.2 * y / H); for (let x = 0; x < W; x++) {
      const i = y * W + x, m = Lb[i], p = S[m], e = E ? E[i] : 1e6, o = i * 4, u = (x - p[0]) / z, v = (y - p[1]) / z, shine = 1 + params.shine / 100 * (-(u + v) * 0.42 + (N1.one(x / z * 5 + m * 3.7, y / z * 5) - 0.5) * 0.3), f = lw > 0 ? clamp((e - lw / 2) / 1.4 + 0.5, 0, 1) : 1, r = lw > 0 ? 1 - clamp(e / (lw / 2), 0, 1) : 0, bev = 0.75 + r * 0.75, sh = lerp(0.62, 1, clamp((e - lw / 2) / (lw * 0.8 + 0.01), 0, 1));
      for (let k = 0; k < 3; k++) s[o + k] = lerp(lead[k] * bev + r * 26, C[m][k] * shine * sh, f);
    }
  }
  return image;
}

/* ---------- Spiegelung im Wasser ---------- */
function water({ image, params }, ctx) {
  const { width: W, height: H, data: s } = image, src = new Uint8ClampedArray(s), at = reader(src, W, H), h0 = params.line / 100 * H, deep = Math.max(1, H - h0), F = noise(params.seed), amp = params.waves / 100, tint = rgb(params.color), z = params.size / 100;
  for (let y = Math.max(0, Math.floor(h0)); y < H; y++) {
    every(ctx, y, H); const t = (y - h0) / deep, near = 0.05 + t * 0.95, row = Math.log(1 + Math.max(0, t) * 22) * 13 / z; for (let x = 0; x < W; x++) {
      const u = x / H / z / near * 1.1, a = F.one(u + 50, row * 1.6) - 0.5, b = F.one(u * 2.3 + 9, row * 3.1 + 70) - 0.5, w = a + b * 0.55, dx = w * amp * H * 0.045 * near * 2, dy = w * amp * H * 0.075 * near; let yy = h0 - (y - h0) * params.stretch / 100 - dy; if (yy < 0) yy = -yy; yy = clamp(yy, 0, Math.max(0, h0 - 1)); const c = at(x + dx, yy), o = (y * W + x) * 4, e = params.tint / 100 * (0.45 + t * 0.55), g = clamp(w * 1.5 - 0.42, 0, 1) * amp * 190, edge = clamp((y - h0) / Math.max(1, H * 0.004), 0, 1); for (let k = 0; k < 3; k++) s[o + k] = lerp(src[o + k], lerp(c[k], tint[k], e) * (1 - 0.1 * t) + g, edge); s[o + 3] = lerp(src[o + 3], c[3], edge);
    }
  }
  return image;
}

/* ---------- Regentropfen auf der Scheibe ---------- */
function rain({ image, params }, ctx) {
  const { width: W, height: H, data: s } = image, big = Math.max(W, H), R = dice(params.seed), src = new Uint8ClampedArray(s), at = reader(src, W, H), base = big * params.size / 1000, D = [], cell = Math.max(2, base * 1.2), gw = Math.ceil(W / cell) + 1, G = new Map(), mist = params.mist / 100;
  const free = (x, y, r) => { const n = Math.ceil((r + base * 2.6) / cell), i = Math.floor(x / cell), j = Math.floor(y / cell); for (let b = j - n; b <= j + n; b++) for (let a = i - n; a <= i + n; a++) for (const q of G.get(b * gw + a) || []) if (Math.hypot(q.x - x, q.y - y) < (q.r * q.k + r) * 1.04) return false; return true; }, put = (x, y, r, k = 1) => { const q = { x, y, r, k, w: (R() - 0.5) * 0.16, p: R() * TAU }; D.push(q); const c = Math.floor(y / cell) * gw + Math.floor(x / cell); if (!G.has(c)) G.set(c, []); G.get(c).push(q); };
  const C = new Float32Array(params.trails ? W * H : 0), per = W * H / (base * base) * params.amount / 100;
  if (params.trails) for (let i = 0, n = Math.max(1, Math.round(W / base / 7 * params.amount / 100)); i < n; i++) { let x = R() * W; const r = base * (0.95 + R() * 0.5), y1 = H * (0.2 + R() * 0.75), y0 = y1 - H * (0.15 + R() * 0.55), ph = R() * TAU; if (!free(x, y1, r * 1.3)) continue; put(x, y1, r, 1.35); const X = y => x + Math.sin((y1 - y) / base * 0.23 + ph) * base * 0.35 * Math.min(1, (y1 - y) / base / 4); for (let y = Math.max(0, Math.floor(y0)); y < y1; y++) { const c = X(y), e = r * 0.72 * Math.min(1, (y - y0) / base / 2); for (let q = Math.max(0, Math.floor(c - e)); q <= Math.min(W - 1, c + e); q++) { const t = clamp((e - Math.abs(q - c)) / Math.max(1, e * 0.25), 0, 1); C[y * W + q] = Math.max(C[y * W + q], t); } } for (let y = y1 - r * 2.6; y > y0; y -= base * (0.5 + R() * 1.6)) { const q = base * (0.12 + R() * 0.24); if (y > 0) put(X(y) + (R() - 0.5) * r * 0.5, y, q, 1.15); } }
  for (const [n, a, b] of [[0.035, 0.7, 1.2], [0.11, 0.35, 0.7], [0.5, 0.12, 0.33], [0.9, 0.05, 0.12]]) for (let i = 0; i < Math.min(60000, per * n); i++) { const r = base * lerp(a, b, R()), x = R() * W, y = R() * H; if (r > 0.6 && free(x, y, r)) put(x, y, r, 1 + R() * 0.16); }
  ctx.progress(0.3); if (mist > 0) { const B = soft(image, Math.max(0.6, big * 0.012 * mist)); for (let y = 0; y < H; y++) { if (y % 64 === 0) ctx.progress(0.3 + 0.4 * y / H); for (let x = 0; x < W; x++) { const o = (y * W + x) * 4, c = B.at(x, y), k = C.length ? 1 - C[y * W + x] * 0.85 : 1; for (let e = 0; e < 3; e++) s[o + e] = lerp(src[o + e], c[e] * (1 - 0.1 * mist) + 24 * mist, k); } } }
  D.forEach((q, n) => {
    if (n % 500 === 0) ctx.progress(0.7 + 0.3 * n / D.length); const r = q.r, ry = r * q.k, x0 = Math.max(0, Math.floor(q.x - r * 1.35)), x1 = Math.min(W - 1, Math.ceil(q.x + r * 1.35)), y0 = Math.max(0, Math.floor(q.y - ry * 1.35)), y1 = Math.min(H - 1, Math.ceil(q.y + ry * 1.45)), reach = Math.min(big * 0.22, r * 9);
    for (let y = y0; y <= y1; y++) for (let x = x0; x <= x1; x++) {
      const v = (y - q.y) / ry, pinch = v < 0 && q.k > 1.2 ? 1 + v * v * 0.35 : 1, u = (x - q.x) / r * pinch, a = Math.atan2(v, u), wob = 1 + q.w * Math.sin(a * 2 + q.p) + q.w * 0.5 * Math.sin(a * 3 + q.p * 2), d = Math.hypot(u, v) / wob, o = (y * W + x) * 4, e = clamp((1 - d) * r + 0.5, 0, 1);
      if (e < 1) { const sh = clamp(1 - (Math.hypot(u, v - 0.16) / wob - 0.86) / 0.36, 0, 1) * 0.34 * (1 - e); if (sh > 0) for (let k = 0; k < 3; k++) s[o + k] *= 1 - sh; }
      if (e > 0) { const lens = d * d * 0.75 + 0.25, c = at(q.x - u * reach * lens, q.y - v * reach * lens), rim = 1 - Math.pow(clamp(d, 0, 1), 5) * 0.62, lit = clamp(v * 0.5 + 0.08, 0, 0.5) * 60 * d, hx = u + 0.34, hy = v + 0.42, spot = Math.exp(-(hx * hx * 1.3 + hy * hy * 2.6) * 26) * 210; for (let k = 0; k < 3; k++) s[o + k] = lerp(s[o + k], c[k] * rim * 1.06 + lit + spot, e); s[o + 3] = Math.max(s[o + 3], c[3] * e); }
    }
  });
  return image;
}

const P = (id, name, def, min, max, unit = '%', step = 1) => ({ id, name, min, max, step, default: def, unit }), COL = (n, def, id = 'color') => ({ id, name: n, type: 'color', default: def }), SEED = P('seed', T('Variante', 'Variation', 'Variante', 'Variante', 'Varijanta'), 1, 1, 99, ''), AMOUNT = T('Stärke', 'Strength', 'Intensité', 'Intensità', 'Jačina');
yugoart.plugin({
  api: 1, id: 'yugoart.filter', name: T('Freude-Filter', 'Joyful Filters', 'Filtres joyeux', 'Filtri allegri', 'Veseli filteri'), version: '1.0', author: 'YugoArt', license: 'Apache-2.0',
  description: T('Sieben Filter für Fotos: Kleiner Planet, Miniatur, Lichtstrahlen, Nebel, Buntglas, Spiegelung im Wasser, Regentropfen.', 'Seven photo filters: little planet, miniature, light rays, fog, stained glass, water reflection, raindrops.', 'Sept filtres photo : petite planète, miniature, rayons de lumière, brouillard, vitrail, reflet dans l’eau, gouttes de pluie.', 'Sette filtri per foto: piccolo pianeta, miniatura, raggi di luce, nebbia, vetrata, riflesso nell’acqua, gocce di pioggia.', 'Sedam filtera za fotografije: mala planeta, minijatura, zraci svjetla, magla, vitraž, odraz u vodi, kapi kiše.'),
  filters: [
    { id: 'planet', name: T('Kleiner Planet', 'Little planet', 'Petite planète', 'Piccolo pianeta', 'Mala planeta'), run: planet, params: [{ id: 'mode', name: T('Art', 'Type', 'Type', 'Tipo', 'Vrsta'), type: 'select', default: 'planet', options: [{ id: 'planet', name: T('Planet, Boden in der Mitte', 'Planet, ground in the middle', 'Planète, sol au centre', 'Pianeta, terreno al centro', 'Planeta, tlo u sredini') }, { id: 'tunnel', name: T('Tunnel, Himmel in der Mitte', 'Tunnel, sky in the middle', 'Tunnel, ciel au centre', 'Tunnel, cielo al centro', 'Tunel, nebo u sredini') }] }, P('zoom', T('Größe', 'Size', 'Taille', 'Dimensione', 'Veličina'), 100, 50, 200, '%'), P('turn', T('Drehen', 'Rotate', 'Tourner', 'Ruota', 'Okreni'), 0, 0, 360, '°'), P('seam', T('Naht weich machen', 'Soften the seam', 'Adoucir le raccord', 'Ammorbidisci la giunzione', 'Omekšaj spoj'), 12, 0, 40)] },
    { id: 'mini', name: T('Miniatur', 'Miniature', 'Miniature', 'Miniatura', 'Minijatura'), run: mini, params: [P('pos', T('Scharfer Streifen, Lage von oben', 'Sharp band, position from top', 'Bande nette, position depuis le haut', 'Fascia nitida, posizione dall’alto', 'Oštra traka, položaj odozgo'), 58, 0, 100), P('band', T('Breite des Streifens', 'Band width', 'Largeur de la bande', 'Larghezza della fascia', 'Širina trake'), 14, 0, 100), P('fade', T('Weicher Übergang', 'Soft transition', 'Transition douce', 'Transizione morbida', 'Mekan prelaz'), 28, 1, 100), P('blur', T('Unschärfe', 'Blur', 'Flou', 'Sfocatura', 'Zamućenje'), 9, 0, 40, '‰', 0.5), P('angle', T('Winkel', 'Angle', 'Angle', 'Angolo', 'Ugao'), 0, -90, 90, '°'), P('pop', T('Kräftige Farben', 'Vivid colors', 'Couleurs vives', 'Colori vivaci', 'Jarke boje'), 35, 0, 100)] },
    { id: 'rays', name: T('Lichtstrahlen', 'Light rays', 'Rayons de lumière', 'Raggi di luce', 'Zraci svjetla'), run: rays, params: [P('x', T('Lichtquelle waagerecht', 'Light source, horizontal', 'Source de lumière, horizontal', 'Sorgente di luce, orizzontale', 'Izvor svjetla vodoravno'), 70, -50, 150), P('y', T('Lichtquelle senkrecht', 'Light source, vertical', 'Source de lumière, vertical', 'Sorgente di luce, verticale', 'Izvor svjetla uspravno'), 10, -50, 150), P('amount', AMOUNT, 90, 0, 300), P('length', T('Länge der Strahlen', 'Ray length', 'Longueur des rayons', 'Lunghezza dei raggi', 'Dužina zraka'), 85, 10, 100), P('streaks', T('Einzelne Strahlen', 'Separate streaks', 'Rayons distincts', 'Raggi distinti', 'Pojedinačni zraci'), 60, 0, 100), P('from', T('Nur helle Stellen ab', 'Only bright areas from', 'Zones claires à partir de', 'Solo zone chiare da', 'Samo svijetla mjesta od'), 55, 0, 95), COL(T('Farbe des Lichts', 'Light color', 'Couleur de la lumière', 'Colore della luce', 'Boja svjetla'), '#ffe2a8'), SEED] },
    { id: 'fog', name: T('Nebel', 'Fog', 'Brouillard', 'Nebbia', 'Magla'), run: fog, params: [P('amount', T('Dichte', 'Density', 'Densité', 'Densità', 'Gustina'), 65, 0, 200), P('height', T('Höhe von unten', 'Height from the bottom', 'Hauteur depuis le bas', 'Altezza dal basso', 'Visina odozdo'), 60, 5, 130), P('wisps', T('Schwaden', 'Wisps', 'Volutes', 'Banchi', 'Pramenovi'), 100, 0, 200), P('size', T('Größe der Schwaden', 'Wisp size', 'Taille des volutes', 'Dimensione dei banchi', 'Veličina pramenova'), 100, 20, 400), COL(T('Farbe', 'Color', 'Couleur', 'Colore', 'Boja'), '#e6ebf0'), SEED] },
    { id: 'glass', name: T('Buntglas', 'Stained glass', 'Vitrail', 'Vetrata', 'Vitraž'), run: glass, params: [P('size', T('Größe der Scheiben', 'Pane size', 'Taille des morceaux', 'Dimensione dei vetri', 'Veličina stakala'), 5, 1, 20, '%', 0.5), P('follow', T('Dem Motiv folgen', 'Follow the subject', 'Suivre le motif', 'Segui il soggetto', 'Prati motiv'), 60, 0, 100), P('width', T('Bleiruten', 'Lead lines', 'Plombs', 'Piombature', 'Olovne trake'), 9, 0, 30), P('pop', T('Kräftige Farben', 'Vivid colors', 'Couleurs vives', 'Colori vivaci', 'Jarke boje'), 45, 0, 150), P('shine', T('Glanz', 'Shine', 'Éclat', 'Lucentezza', 'Sjaj'), 50, 0, 150), COL(T('Farbe der Bleiruten', 'Lead color', 'Couleur des plombs', 'Colore delle piombature', 'Boja olovnih traka'), '#1d1f24', 'lead'), SEED] },
    { id: 'water', name: T('Spiegelung im Wasser', 'Water reflection', 'Reflet dans l’eau', 'Riflesso nell’acqua', 'Odraz u vodi'), run: water, params: [P('line', T('Wasserlinie von oben', 'Waterline from top', 'Ligne d’eau depuis le haut', 'Linea dell’acqua dall’alto', 'Linija vode odozgo'), 62, 5, 98), P('waves', T('Wellen', 'Waves', 'Vagues', 'Onde', 'Valovi'), 45, 0, 200), P('size', T('Größe der Wellen', 'Wave size', 'Taille des vagues', 'Dimensione delle onde', 'Veličina valova'), 100, 30, 300), P('stretch', T('Spiegelbild stauchen', 'Compress the reflection', 'Comprimer le reflet', 'Comprimi il riflesso', 'Sabij odraz'), 130, 50, 300), P('tint', T('Wasserfarbe', 'Water color', 'Couleur de l’eau', 'Colore dell’acqua', 'Boja vode'), 30, 0, 100), COL(T('Farbe', 'Color', 'Couleur', 'Colore', 'Boja'), '#1c4a63'), SEED] },
    { id: 'rain', name: T('Regentropfen auf der Scheibe', 'Raindrops on the window', 'Gouttes de pluie sur la vitre', 'Gocce di pioggia sul vetro', 'Kapi kiše na staklu'), run: rain, params: [P('amount', T('Menge', 'Amount', 'Quantité', 'Quantità', 'Količina'), 100, 10, 250), P('size', T('Größe der Tropfen', 'Drop size', 'Taille des gouttes', 'Dimensione delle gocce', 'Veličina kapi'), 16, 4, 60, '‰'), P('mist', T('Beschlagene Scheibe', 'Misted window', 'Vitre embuée', 'Vetro appannato', 'Zamagljeno staklo'), 70, 0, 100), { id: 'trails', name: T('Laufspuren', 'Running trails', 'Traces de coulure', 'Scie di gocce', 'Tragovi kapanja'), type: 'checkbox', default: true }, SEED] }
  ]
});
})();
