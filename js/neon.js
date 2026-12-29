'use strict';
/* Neon: Leuchtröhren aus Text, Formen und Bildern. Live-Effekt „neon“ (bleibt änderbar), Zeichnen in renderItem über nzRender */
const NEONP = { out: 'Umriss', dbl: 'Doppelte Röhre', fill: 'Leuchtfläche', sign: 'Leuchtschild' }, NEONI = { edge: 'Linien im Bild', sil: 'Umriss des Bildes', both: 'Linien und Umriss' }, NEONC = { one: 'Eine Farbe', two: 'Verlauf aus zwei Farben', rb: 'Regenbogen', own: 'Eigene Farben des Objekts' };
RFX.neon = FX.neon = { n: 'Neon', d: { p: 'out', cs: 'one', color: '#ff2d95', c2: '#22d3ff', size: 3, blur: 22, alpha: 85, core: 75, ip: 'edge', amt: 60, dim: 75, on: 1 },
  f: { p: ['Art der Röhre', NEONP], cs: ['Farbgebung', NEONC], color: ['Farbe', 'color'], c2: ['Zweite Farbe', 'color'], size: ['Dicke der Röhre', .2, 40, .1], blur: ['Weite des Scheins', 0, 200], alpha: ['Stärke des Scheins %', 0, 100], core: ['Heller Kern %', 0, 100], ip: ['Bei Bildern', NEONI], amt: ['Bild: Menge der Linien %', 0, 100], dim: ['Bild abdunkeln %', 0, 100], on: ['Eingeschaltet', 'bool'] } };
GEOFX.add('neon');
XG.neon = f => f.size * (f.p === 'dbl' ? 3.4 : 1) + (f.on ? f.blur * 1.7 : 0) + 1;
const NEONRB = ['#ff2d55', '#ff9500', '#ffe600', '#2dff6a', '#22d3ff', '#7a5cff', '#ff2dd0'];
const nzOf = it => (it.fx || []).find(f => f.t === 'neon' && !f.off);
/* Farben des Verlaufs von links nach rechts */
const nzCols = f => f.cs === 'two' ? [f.color, f.c2] : f.cs === 'rb' ? NEONRB : [f.color];
const nzGrey = c => mix(mix(c, '#8b8f99', .72), '#ffffff', .12);
function nzBody(it, f, C, W, mode, b) {
  const nz = { f, mode, b, defs: new Map(), exp: !!C.below || C.nglow }, h = renderItem({ ...it, hide: false, op: 1, bm: 'normal', mask: undefined, fx: (it.fx || []).filter(q => VFX[q.t]) }, { ...C, noid: 1, text: 0, nofx: null, below: null, nz }, W);
  return (nz.defs.size ? `<defs>${[...nz.defs.values()].join('')}</defs>` : '') + h;
}
function nzRender(it, f, C, W) {
  let b = bounds(it); if (!b) return ''; if (W) b = uni(b, warpBox(b, W)); const lit = f.on && f.alpha && f.blur && !C.nglow; let h = '';
  if (lit) { if (C.nofx) C.nofx.fx = (C.nofx.fx || 0) + 1; else for (const [m, sd, k] of [['far', f.blur * .5, 1], ['near', f.blur * .13, 1.1]]) { const g = nzBody(it, f, C, W, m, b); if (!/<path/.test(g)) continue; const B = grow(b, XG.neon(f)), i = nid(); h += rgbaR(B, `<defs><filter id="${i}" filterUnits="userSpaceOnUse" x="${n3(B.x)}" y="${n3(B.y)}" width="${n3(B.w)}" height="${n3(B.h)}" color-interpolation-filters="sRGB"><feGaussianBlur stdDeviation="${n3(sd)}"/><feComponentTransfer><feFuncA type="linear" slope="${n3(f.alpha / 100 * k)}"/></feComponentTransfer></filter></defs><g filter="url(#${i})">${g}</g>`); } }
  return h + nzBody(it, f, C, W, 'tube', b);
}
/* Farbe einer Röhre: k = Anteil Weiß */
function nzPaint(nz, c, k) {
  const { f, b } = nz, t = x => mix(f.on ? x : nzGrey(x), '#ffffff', f.on ? k : k * .4); if (f.cs !== 'two' && f.cs !== 'rb') return t(c); const key = n3(k); let d = nz.defs.get(key); const id = d ? d.match(/id="([^"]+)"/)[1] : nid();
  if (!d) { const s = nzCols(f); nz.defs.set(key, `<linearGradient id="${id}" gradientUnits="userSpaceOnUse" x1="${n3(b.x)}" y1="0" x2="${n3(b.x + Math.max(.1, b.w))}" y2="0">${s.map((x, i) => `<stop offset="${n3(i / (s.length - 1))}" stop-color="${t(x)}"/>`).join('')}</linearGradient>`); } return `url(#${id})`;
}
/* Manche Schriften bauen Buchstaben aus überlappenden Teilen: vereinigen, sonst liefe die Röhre quer durch den Buchstaben. Gemerkt je Buchstabe, unabhängig von der Lage */
const NZU = new Map();
function nzUnite(L) {
  const cl = L.filter(s => s.closed && s.pts.length > 1), out = L.filter(s => !cl.includes(s)), G = [];
  for (const s of cl) { const b = subsBounds([s]); if (!b) continue; const g = { b, s: [s] }; for (let i = G.length - 1; i >= 0; i--) if (hits(G[i].b, g.b)) { g.s.unshift(...G[i].s); g.b = uni(g.b, G[i].b); G.splice(i, 1); } G.push(g); }
  for (const g of G) { if (g.s.length < 2 && g.s[0].pts.length < 4) { out.push(...g.s); continue; } const { x, y } = g.b, q = tfSubs(mT(-x, -y), g.s), k = toD(q); let r = NZU.get(k); if (!r) { try { r = fromPaper(toPaper(q, 'nonzero').unite(undefined, { insert: false })); } catch (e) { r = q; } if (!r.length) r = q; if (NZU.size > 600) NZU.clear(); NZU.set(k, r); } out.push(...tfSubs(mT(x, y), r)); }
  return out;
}
/* Umriss einer Linie als feines Vieleck; das Glätten von strokeOutline ist für so dünne Ringe zu grob */
function nzTube(S, w) { const o = new ClipperLib.ClipperOffset(4, .01 * SC), r = new ClipperLib.Paths(), E = ClipperLib.EndType; for (const s of flat(S)) o.AddPath(toClip([s])[0], ClipperLib.JoinType.jtRound, s.closed ? E.etClosedLine : E.etOpenRound); o.Execute(r, w / 2 * SC); return fromClip(r).map(p => polySub(p)); }
/* Ein Pfadsatz als Leuchtröhre, aufgerufen aus renderItem */
function nzLeaf(L, A, it, C) {
  if (it.fr === 'nonzero') L = nzUnite(L); const nz = C.nz; if (nz.mode === 'clip') { const F = A.some(a => a.k === 'fill'), K = A.filter(a => a.k === 'stroke' && a.width > 0); return (F || !A.length ? `<path d="${toD(L)}" data-r1="${it.fr === 'nonzero' ? 'nonzero' : 'evenodd'}"/>` : '') + K.map(a => a.t === 'basic' && !a.dash && !a.as && !a.ae ? `<path d="${toD(strokeOutline(L, a))}" data-r1="nonzero"/>` : '<image/>').join(''); } const { f, mode } = nz, w = f.size, a0 = A.find(a => a.k === 'fill') || A[0]; let c = f.color; if (f.cs === 'own') { const q = a0?.color || a0?.stops?.[0]?.c; if (q && Math.max(...hex2rgb(q)) > 70) c = q; }
  const line = (S, w, k) => { if (!S.length) return ''; /* Verläufe auf Linien kennen PDF, EPS und Illustrator-Dateien nicht: dort wird die Röhre zur gefüllten Fläche */
    if (nz.exp && mode === 'tube' && (f.cs === 'two' || f.cs === 'rb')) return `<path d="${toD(nzTube(S, w))}" fill="${nzPaint(nz, c, k)}" fill-rule="evenodd"/>`; const d = toD(S); return d ? `<path d="${d}" fill="none" stroke="${nzPaint(nz, c, k)}" stroke-width="${n3(w)}" stroke-linecap="round" stroke-linejoin="round"/>` : ''; }, cl = L.filter(s => s.closed && s.pts.length > 2), hasF = cl.length && (f.p === 'fill' || f.p === 'sign'), fr = it.fr || 'evenodd'; let d2 = [];
  if (f.p === 'dbl' && cl.length) try { d2 = offsetSubs(cl, w * 2.4, 'round', it.fr); } catch (x) { d2 = []; }
  const all = (w, k) => line(L, w, k) + line(d2, w, k), area = (k, o = 1) => hasF ? `<path d="${toD(cl)}" fill="${nzPaint(nz, c, k)}" fill-rule="${fr}"${o < 1 ? ` fill-opacity="${o}"` : ''}/>` : '';
  if (mode === 'far') return (f.p === 'fill' ? area(0) : '') + all(w + f.blur * .55, 0); if (mode === 'near') return (f.p === 'fill' ? area(0) : '') + all(w * 1.5 + f.blur * .1, .12);
  const K = f.core / 100, face = f.p === 'sign' && hasF ? A.filter(a => a.k === 'fill').map(a => paintFill(a, L, it, { ...C, nz: null })).join('') + `<path d="${toD(cl)}" fill="#05060d" fill-opacity="${f.on ? .6 : .72}" fill-rule="${fr}"/>` : '';
  if (f.p === 'fill' && hasF) return line(L, w, 0) + area(.35 + K * .5) + line(L, w * .4, .25 + K * .3);
  return face + all(w, 0) + all(w * .68, K * .55) + all(w * .34, K * (f.on ? 1 : .8));
}
/* Bilder: Linien im Motiv suchen (Canny), als Röhren gleicher Dicke malen und mit Schein als durchsichtiges Bild über das abgedunkelte Foto legen.
   Gerechnet wird in den Maßen des Bildes, darum leuchtet es bei jeder Zoomstufe und im Export gleich. Nur im Speicher, nie im Dokument */
const NZI = new Map(), NZLAST = new Map(), NZQ = new Map();
const nzKey = (it, f) => { const z = mScale(it.m) || 1; return [it.asset, (assets[it.asset] || '').length, n3(it.w / it.h), n3(f.size / z / it.w * 1e4), n3(f.blur / z / it.w * 1e3), f.ip, f.amt, f.cs, f.color, f.c2, f.alpha, f.core, f.on ? 1 : 0].join('|'); };
function nzImage(h, it, f, b, C) {
  if (C.nofx) { C.nofx.fx = (C.nofx.fx || 0) + 1; return h; } const k = nzKey(it, f), hit = NZI.get(k) || NZLAST.get(it.asset), i = nid(), B = grow(b, XG.neon(f)), q = n3(1 - f.dim / 100); if (!NZI.has(k)) nzBake(it, f, k);
  return rgbaR(B, `<defs><filter id="${i}" filterUnits="userSpaceOnUse" x="${n3(B.x)}" y="${n3(B.y)}" width="${n3(B.w)}" height="${n3(B.h)}" color-interpolation-filters="sRGB"><feComponentTransfer>${['R', 'G', 'B'].map(c => `<feFunc${c} type="linear" slope="${q}"/>`).join('')}</feComponentTransfer></filter></defs><g filter="url(#${i})">${h}</g>${hit ? `<image href="${hit.u}" x="${n3(-hit.p * it.w)}" y="${n3(-hit.p * it.w)}" width="${n3(it.w * (1 + 2 * hit.p))}" height="${n3(it.h + 2 * hit.p * it.w)}" preserveAspectRatio="none" transform="matrix(${it.m.map(v => +v.toFixed(5)).join(' ')})"/>` : ''}`);
}
function nzBake(it, f, k) {
  if (NZQ.has(k) || !assets[it.asset]) return; const j = { it: { asset: it.asset, w: it.w, h: it.h, m: [...it.m] }, f: { ...f } };
  const p = (async () => { await new Promise(r => setTimeout(r, 0)); /* beim Ziehen am Regler zählt nur der letzte Stand */ if ([...NZQ.keys()].pop() !== k && [...NZQ.values()].slice([...NZQ.keys()].indexOf(k) + 1).some(q => q.a === it.id)) return; const im = new Image(); im.src = assets[it.asset]; await im.decode(); const r = nzMake(im, j.it, j.f); NZI.set(k, r); NZLAST.set(it.asset, r); while (NZI.size > 24) NZI.delete(NZI.keys().next().value); })().catch(e => { console.warn('Neon', e); NZI.set(k, null); }).finally(() => { NZQ.delete(k); if (NZQ.size) return; for (const q of nodes.values()) if (/"(neon|sym)"/.test(q.key || '')) q.key = ''; redraw(); });
  p.a = it.id; NZQ.set(k, p);
}
/* Vor dem Export warten, bis alle Bilder fertig sind */
async function nzReady() { if (!JSON.stringify(doc).includes('"t":"neon"')) return; for (let n = 0; n < 40; n++) { artHtml(doc.pages.reduce((r, p) => uni(r, p), null)); for (const l of doc.layers) for (const i of l.items) if (l.vis) renderItem(i, { noid: 1 }); if (!NZQ.size) return; await Promise.all([...NZQ.values()]); } }
/* Weichzeichnen mit Kommazahlen, am Rand läuft der letzte Wert weiter */
function nzBlur(a, w, h, r) {
  let s = Float32Array.from(a), t = new Float32Array(w * h); const k = 1 / (2 * r + 1), run = (S, D, o, st, m) => { let v = 0; const L = o + (m - 1) * st; for (let i = -r; i <= r; i++) v += S[o + clamp(i, 0, m - 1) * st]; for (let i = 0; i < m; i++) { const p = o + i * st; D[p] = v * k; v += S[i + r + 1 < m ? p + (r + 1) * st : L] - S[i - r > 0 ? p - r * st : o]; } };
  for (let q = 0; q < 2; q++) { for (let y = 0; y < h; y++) run(s, t, y * w, 1, w); for (let x = 0; x < w; x++) run(t, s, x, w, h); } return s;
}
/* Abstand jedes Bildpunkts zum nächsten Punkt der Linie */
function nzDist(on, w, h) {
  const INF = 1e9, g = Float32Array.from(on, v => v ? 0 : INF), n = Math.max(w, h), v = new Int32Array(n), z = new Float32Array(n + 1), t = new Float32Array(n);
  const run = (o, st, m) => { let k = 0; v[0] = 0; z[0] = -INF; z[1] = INF; for (let q = 0; q < m; q++) t[q] = g[o + q * st]; for (let q = 1; q < m; q++) { let s; do { const r = v[k]; s = (t[q] + q * q - t[r] - r * r) / (2 * q - 2 * r); } while (s <= z[k] && --k > -1); k++; v[k] = q; z[k] = s; z[k + 1] = INF; } k = 0; for (let q = 0; q < m; q++) { while (z[k + 1] < q) k++; g[o + q * st] = (q - v[k]) ** 2 + t[v[k]]; } };
  for (let x = 0; x < w; x++) run(x, w, h); for (let y = 0; y < h; y++) run(y * w, 1, w); return g.map(Math.sqrt);
}
function nzEdges(G, A, w, h, s, amt) {
  const L = nzBlur(nzBlur(G, w, h, Math.max(1, Math.round(s * .3))), w, h, 1), n = w * h, M = new Float32Array(n), D = new Uint8Array(n), E = new Uint8Array(n), In = nzBlur(A, w, h, Math.max(1, Math.round(s * .5)));
  for (let y = 1; y < h - 1; y++) for (let x = 1, i = y * w + 1; x < w - 1; x++, i++) { const gx = L[i - w + 1] + 2 * L[i + 1] + L[i + w + 1] - L[i - w - 1] - 2 * L[i - 1] - L[i + w - 1], gy = L[i + w - 1] + 2 * L[i + w] + L[i + w + 1] - L[i - w - 1] - 2 * L[i - w] - L[i - w + 1]; M[i] = Math.hypot(gx, gy); const a = (Math.atan2(gy, gx) / Math.PI * 4 + 8.5 | 0) % 4; D[i] = a; }
  const off = [1, w + 1, w, w - 1], S = []; let mx = 0; const hs = new Uint32Array(512); for (let i = 0; i < n; i++) mx = Math.max(mx, M[i]); if (!mx) return E; const e = Math.max(2, Math.round(s * .8));
  for (let y = e; y < h - e; y++) for (let x = e, i = y * w + e; x < w - e; x++, i++) { const o = off[D[i]]; if (In[i] > .98 && M[i] > 0 && M[i] >= M[i - o] && M[i] > M[i + o]) { E[i] = 1; hs[M[i] / mx * 511 | 0]++; } }
  /* Schwelle nach Rang: so viele der gefundenen Kantenpunkte bleiben, gleich ob das Foto flau oder kräftig ist */
  let tot = 0; for (const c of hs) tot += c; let keep = tot * (.02 + .5 * (amt / 100) ** 1.6), q = 511; while (q > 0 && (keep -= hs[q]) > 0) q--; const hi = Math.max(q / 511 * mx, mx * .02), lo = hi * .4;
  const R = new Uint8Array(n), nb = [1, -1, w, -w, w + 1, w - 1, -w + 1, -w - 1]; for (let i = 0; i < n; i++) if (E[i] && M[i] >= hi && !R[i]) { const c = [i]; R[i] = 1; for (let p = 0; p < c.length; p++) for (const o of nb) { const j = c[p] + o; if (E[j] && !R[j] && M[j] >= lo) { R[j] = 1; c.push(j); } } if (c.length < s * 3.5) S.push(c); }
  for (const c of S) for (const i of c) R[i] = 0; return R;
}
function nzMake(im, it, f) {
  const nw = im.naturalWidth || 1, ar = it.h * (Math.abs(Math.hypot(it.m[2], it.m[3])) || 1) / (it.w * (Math.hypot(it.m[0], it.m[1]) || 1)), z = mScale(it.m) || 1, sr = f.size / z / it.w, sil = f.ip !== 'edge', edge = f.ip !== 'sil', big = Math.max(1, ar);
  let W = clamp(Math.max(nw, 4 / sr), 500 / big, 1500 / big); W = Math.round(W); const H = Math.max(1, Math.round(W * ar)), s = Math.max(1.2, sr * W), bl = f.on && f.alpha ? f.blur / z / it.w * W : 0, pad = sil ? Math.ceil(s + bl * 1.6) : 0, w = W + 2 * pad, h = H + 2 * pad, n = w * h;
  const c = cvs(w, h, true); c.g.imageSmoothingQuality = 'high'; c.g.drawImage(im, pad, pad, W, H); const px = c.g.getImageData(0, 0, w, h).data, G = new Float32Array(n), A = new Float32Array(n); for (let i = 0, p = 0; i < n; i++, p += 4) { A[i] = px[p + 3] / 255; G[i] = (px[p] * .3 + px[p + 1] * .59 + px[p + 2] * .11) / 255 * A[i]; }
  const on = edge ? nzEdges(G, A, w, h, s, f.amt) : new Uint8Array(n); if (sil) for (let y = pad; y < pad + H; y++) for (let x = pad, i = y * w + pad; x < pad + W; x++, i++) if (A[i] > .5 && (x === pad || y === pad || x === pad + W - 1 || y === pad + H - 1 || A[i - 1] <= .5 || A[i + 1] <= .5 || A[i - w] <= .5 || A[i + w] <= .5)) on[i] = 1;
  const O = c.g.createImageData(w, h), o = O.data, d = on.includes(1) ? nzBlur(nzDist(on, w, h), w, h, 1) : null, cs = nzCols(f).map(x => hex2rgb(f.on ? x : nzGrey(x))), K = f.core / 100 * (f.on ? .95 : .4), r1 = s / 2, r0 = s * .2, soft = Math.max(1, s * .16);
  let Q = null; if (f.cs === 'own' && f.on) { Q = [0, 1, 2].map(k => { const a = new Float32Array(n); for (let i = 0, p = k; i < n; i++, p += 4) a[i] = px[p] * A[i]; return nzBlur(a, w, h, Math.max(1, Math.round(s))); }); Q.push(nzBlur(A, w, h, Math.max(1, Math.round(s)))); }
  if (d) for (let y = 0, i = 0, p = 0; y < h; y++) for (let x = 0; x < w; x++, i++, p += 4) {
    if (d[i] > r1 + 1.5) continue; const a = clamp(r1 + .5 - d[i] + .4, 0, 1); if (a <= 0) continue; let C; if (Q) { const q = Q[3][i] || 1, R = [Q[0][i] / q, Q[1][i] / q, Q[2][i] / q], hi = Math.max(...R), lo = Math.min(...R), gr = (hi - lo) / (hi || 1); C = hi < 12 ? [150, 170, 210] : R.map(v => 255 * clamp(1 - (1 - v / hi) * (gr > .08 ? Math.min(4, .85 / gr) : 1.5), 0, 1)); } else if (cs.length > 1) { const t = clamp((x - pad) / W, 0, 1) * (cs.length - 1), j = Math.min(cs.length - 2, t | 0); C = cs[j].map((v, k) => lerp(v, cs[j + 1][k], t - j)); } else C = cs[0];
    const kn = K * clamp((r0 + soft - d[i]) / soft, 0, 1) + (1 - K * clamp((r0 + soft - d[i]) / soft, 0, 1)) * K * .3 * clamp((r1 - d[i]) / r1, 0, 1); o[p] = lerp(C[0], 255, kn); o[p + 1] = lerp(C[1], 255, kn); o[p + 2] = lerp(C[2], 255, kn); o[p + 3] = a * 255;
  }
  const T = cvs(w, h, true); T.g.putImageData(O, 0, 0); const out = cvs(w, h); if (bl) for (const [sd, k] of [[bl * .42, .4 * bl / s], [bl * .11, .26 * bl / s]]) nzGlow(out, T, sd, clamp(k, 1, 5) * f.alpha / 100); if (pad === 0) { out.g.globalCompositeOperation = 'destination-in'; out.g.drawImage(im, 0, 0, W, H); out.g.globalCompositeOperation = 'source-over'; } out.g.drawImage(T, 0, 0); return { u: out.toDataURL('image/png'), p: pad / W };
}
/* Schein: klein rechnen, weich zeichnen, groß darunterlegen */
function nzGlow(out, T, sd, k) {
  const q = Math.max(1, sd / 4), w = Math.max(1, Math.round(T.width / q)), h = Math.max(1, Math.round(T.height / q)); let c = T, cw = T.width, ch = T.height; while (cw / 2 > w && ch / 2 > h) { cw = Math.max(w, cw >> 1); ch = Math.max(h, ch >> 1); const e = cvs(cw, ch); e.g.drawImage(c, 0, 0, cw, ch); c = e; } const e = cvs(w, h, true); e.g.drawImage(c, 0, 0, w, h);
  const I = e.g.getImageData(0, 0, w, h), d = I.data, n = w * h, P = [0, 1, 2, 3].map(() => new Float32Array(n)), r = Math.max(1, Math.round(sd / q * 1.2)); for (let i = 0, p = 0; i < n; i++, p += 4) { const a = d[p + 3] / 255; P[3][i] = a; for (let j = 0; j < 3; j++) P[j][i] = d[p + j] * a; } const B = P.map(a => nzBlur(a, w, h, r));
  for (let i = 0, p = 0; i < n; i++, p += 4) { const a = B[3][i]; if (a < 1e-5) { d[p + 3] = 0; continue; } for (let j = 0; j < 3; j++) d[p + j] = B[j][i] / a; d[p + 3] = 255 * (1 - Math.exp(-a * k * 1.25)) + (Math.sin(i * 12.9898) * 43758.5453 % 1) * .5; }
  e.g.putImageData(I, 0, 0); out.g.imageSmoothingQuality = 'high'; out.g.drawImage(e, 0, 0, out.width, out.height);
}

/* ---------- Dialog ---------- */
const NEONS = { pink: ['Pink', 'one', '#ff2d95'], rot: ['Rot', 'one', '#ff2b2b'], orange: ['Orange', 'one', '#ff7a1a'], gelb: ['Gelb', 'one', '#ffd91a'], gruen: ['Grün', 'one', '#2dff6a'], tuerkis: ['Türkis', 'one', '#16e8e0'], blau: ['Blau', 'one', '#2a7bff'], lila: ['Violett', 'one', '#a04bff'], weiss: ['Warmweiß', 'one', '#ffd9a0'], miami: ['Pink und Türkis', 'two', '#ff2d95', '#22d3ff'], abend: ['Orange und Pink', 'two', '#ff8a1a', '#ff2d95'], eis: ['Blau und Violett', 'two', '#22a6ff', '#b14bff'], rb: ['Regenbogen', 'rb'], own: ['Eigene Farben des Objekts', 'own'] };
const NEONW = { no: ['Keine Wand'], nacht: ['Nachtblau', '#0b1026'], schwarz: ['Schwarz', '#08080a'], stein: ['Backsteine'], platte: ['Dunkles Grau', '#24272e'] };
const nzColTile = k => { const c = NEONS[k], g = c[1] === 'rb' ? NEONRB : c[1] === 'own' ? null : c[1] === 'two' ? [c[2], c[3]] : [c[2], c[2]]; return `<svg viewBox="0 0 44 32" width="44" height="32" aria-hidden="true"><defs>${g ? `<linearGradient id="nzt_${k}">${g.map((x, i) => `<stop offset="${i / (g.length - 1)}" stop-color="${x}"/>`).join('')}</linearGradient>` : ''}</defs><rect width="44" height="32" fill="#0b1026"/>${[[13, .16], [9, .25], [4.5, 1]].map(([w, o]) => g ? `<rect x="${9 - w / 2}" y="${16 - w / 2}" width="${26 + w}" height="${w}" rx="${w / 2}" fill="url(#nzt_${k})" opacity="${o}"/>` : ['#ff5a5a', '#ffe14d', '#4dd2ff'].map((x, i) => `<circle cx="${10 + i * 12}" cy="16" r="${w / 2}" fill="${x}" opacity="${o}"/>`).join('')).join('')}${g ? '<rect x="9" y="15.2" width="26" height="1.6" rx=".8" fill="#fff"/>' : ''}</svg>`; };
const nzStTile = k => { const A = 'M10 27L20 5H24L34 27H29L26.6 21H17.4L15 27Z', s = (d, w, c, o = 1) => `<path d="${d}" fill="none" stroke="${c}" stroke-width="${w}" stroke-linejoin="round" opacity="${o}"/>`; return `<svg viewBox="0 0 44 32" width="44" height="32" aria-hidden="true"><rect width="44" height="32" fill="#0b1026"/>${s(A, 6, '#ff2d95', .3)}${k === 'fill' ? `<path d="${A}" fill="#ffd0e6" stroke="#ff2d95" stroke-width="1.6"/>` : k === 'sign' ? `<path d="${A}" fill="#6d2347"/>` : ''}${k === 'fill' ? '' : s(A, 1.8, '#ff2d95') + s(A, .7, '#fff')}${k === 'dbl' ? s('M15.5 25L22 10L28.5 25', 1.2, '#ff8ac4') : ''}</svg>`; };
const nzWTile = k => `<svg viewBox="0 0 44 32" width="44" height="32" aria-hidden="true">${k === 'no' ? '<rect width="44" height="32" fill="#fff"/><path d="M6 27L38 5" stroke="#c0392b" stroke-width="2"/>' : k === 'stein' ? '<rect width="44" height="32" fill="#17100f"/>' + Array.from({ length: 4 }, (_, r) => [-8, 6, 20, 34].map(x => `<rect x="${x + r % 2 * 7}" y="${r * 8 + .6}" width="13" height="7" fill="${(x + r) % 3 ? '#4a2620' : '#5a2f27'}"/>`).join('')).join('') : `<rect width="44" height="32" fill="${NEONW[k][1]}"/>`}</svg>`;
/* Wand hinter dem Objekt, ganze Seite oder rund um das Objekt */
function nzWall(k, b, s) {
  const pg = doc.pages.find(p => s.some(i => onPage(i, p))), R = pg ? { x: pg.x, y: pg.y, w: pg.w, h: pg.h } : grow(b, Math.max(b.w, b.h) * .25), box = (r, c, n) => mkPath([polySub([{ x: r.x, y: r.y }, { x: r.x + r.w, y: r.y }, { x: r.x + r.w, y: r.y + r.h }, { x: r.x, y: r.y + r.h }], true)], [solid(c)], { name: n });
  if (k !== 'stein') return box(R, NEONW[k][1], 'Wand'); const H = Math.max(R.h / 34, 6), Wd = H * 3, g = H * .1, T = ['#43231d', '#4d2922', '#3a1f1a', '#54301f'], P0 = T.map(() => []), r = rng(11);
  for (let y = 0, n = 0; y * H < R.h; y++) for (let x = y % 2 ? -.5 : 0; x * Wd < R.w; x++, n++) { const x0 = Math.max(0, x * Wd + g / 2), x1 = Math.min(R.w, (x + 1) * Wd - g / 2), y0 = y * H + g / 2, y1 = Math.min(R.h, (y + 1) * H - g / 2); if (x1 - x0 < .5 || y1 - y0 < .5) continue; P0[r() * T.length | 0].push(polySub([[x0, y0], [x1, y0], [x1, y1], [x0, y1]].map(([X, Y]) => ({ x: R.x + X, y: R.y + Y })), true)); }
  return mk('group', { items: [box(R, '#150e0d', 'Fugen'), ...P0.map((q, i) => q.length && mkPath(q, [solid(T[i])], { name: 'Steine' })).filter(Boolean)] }, [], { name: 'Wand' });
}
function krNeon(edit) {
  const s = krSel(); if (!s) return; const b = boundsAll(s), old = s.map(i => (i.fx || []).find(f => f.t === 'neon')).find(Boolean), lv = s.flatMap(deepLeaves), img = lv.some(i => i.type === 'image'), vec = lv.some(i => i.type !== 'image'), txt = lv.find(i => i.type === 'text');
  const m = Math.min(b.w || b.h, b.h || b.w), size = +clamp(txt && vec ? txt.size * mScale(txt.m) * .035 : m * (img ? .008 : .022), .4, 14).toFixed(1), far = Math.max(b.w, b.h), wall = doc.layers.some(l => l.items.some(i => i.name === 'Wand')), d = FX.neon.d, r2 = v => Math.round(v);
  const set = old ? { ...Object.fromEntries(Object.keys(d).map(k => [k, old[k] ?? d[k]])), on: !!old.on, pre: Object.keys(NEONS).find(k => NEONS[k][1] === old.cs && (!NEONS[k][2] || NEONS[k][2] === old.color) && (!NEONS[k][3] || NEONS[k][3] === old.c2)) || '', wall: 'no' } : { size, blur: r2(clamp(size * 8, 6, 160)), on: true, wall: wall || !vec ? 'no' : 'nacht' };
  krForm('neon', 'Neon', [['p', 'Art der Röhre', 'tiles', 'out', NEONP, nzStTile], ['ip', 'Was im Bild leuchtet', NEONI, 'edge'], ['pre', 'Farbe', 'tiles', 'pink', NEONS, nzColTile], ['color', 'Eigene Farbe', 'color', d.color], ['c2', 'Zweite Farbe', 'color', d.c2], ['size', 'Dicke der Röhre', 'range', size, .2, Math.max(20, r2(far * .05)), .1], ['blur', 'Weite des Scheins', 'range', 20, 0, Math.max(100, r2(size * 24))], ['alpha', 'Stärke des Scheins %', 'range', d.alpha, 0, 100], ['core', 'Heller Kern %', 'range', d.core, 0, 100], ['amt', 'Menge der Linien im Bild %', 'range', d.amt, 0, 100], ['dim', 'Bild abdunkeln %', 'range', d.dim, 0, 100], ['wall', old ? 'Wand dahinter hinzufügen' : 'Wand dahinter', 'tiles', 'nacht', NEONW, nzWTile], ['on', 'Eingeschaltet', 'check', true]], v => {
    const cs = NEONS[v.pre]?.[1] || old?.cs || 'one', f = { t: 'neon', p: v.p, cs, color: v.color, c2: v.c2, size: v.size, blur: v.blur, alpha: v.alpha, core: v.core, ip: v.ip, amt: v.amt, dim: v.dim, on: v.on ? 1 : 0 };
    for (const it of S()) { const L = it.fx ||= [], i = L.findIndex(q => q.t === 'neon'); if (i >= 0) L[i] = { ...f }; else L.push({ ...f }); } lastFx = { ...f };
    if (v.wall !== 'no') { const o = find(ordered()[0].id); o.items.splice(o.items.indexOf(o.it), 0, nzWall(v.wall, b, S())); }
  }, { set, forget: ['size', 'blur', 'wall', 'on'], show: (k, v) => { const cs = NEONS[v.pre]?.[1] || old?.cs || 'one'; return k === 'p' ? vec : ['ip', 'dim'].includes(k) ? img : k === 'amt' ? img && v.ip !== 'sil' : k === 'c2' ? cs === 'two' : k === 'color' ? cs === 'one' || cs === 'two' : ['blur', 'alpha'].includes(k) ? v.on : true; }, pick: (v, put) => { const c = NEONS[v.pre]; if (!c) return; if (v.pre !== krNeon.last) { krNeon.last = v.pre; if (c[2]) put('color', c[2]); if (c[3]) put('c2', c[3]); } } });
  krNeon.last = dlg.querySelector('[data-tk="pre"].on')?.dataset.tv;
}
KRMENU.splice(5, 0, ['Neon …', '', () => krNeon()]);
FXMENU.splice(FXMENU.findIndex(m => m.h === 'Stilisierungsfilter') + 1, 0, ['Neon …', '', () => krNeon()]);
