'use strict';
/* Textsatz: gemischte Formatierung, Absätze, Tabulatoren, Spalten, verkettete Rahmen, Umfließen, Silbentrennung.
   it.text ist der ganze Text. it.runs = [{n: Länge, …Abweichungen}] und it.paras = [{…Abweichungen} oder 0 je Absatz] sind nur da,
   wenn etwas von den Grundwerten des Objekts abweicht. Kopf einer Kette: it.chain = [ids], Folgerahmen: it.link = id des Kopfs. */
const RUNKEYS = ['font', 'style', 'size', 'track', 'hs', 'shift', 'caps', 'color', 'ul', 'so', 'fhf', 'cs', 'sp', 'ot', 'vx', 'gid', 'tt'], PARAKEYS = ['align', 'lead', 'ind', 'ml', 'mr', 'sb', 'sa', 'tabs', 'hy', 'ps', 'li', 'lw', 'ls', 'dir'], FRAMEKEYS = ['w', 'h', 'area', 'cols', 'gut', 'path'];
const TKEYS = ['vert', 'text', 'runs', 'paras', 'off', ...RUNKEYS, ...PARAKEYS];
const LANGS = { '': 'aus', de: 'Deutsch', en: 'Englisch', fr: 'Französisch', it: 'Italienisch' };

/* ---------- Formatierung lesen und ändern ---------- */
const spansOf = it => { const N = it.text.length, R = []; let a = 0; for (const { n, ...o } of it.runs || []) { if (a >= N) break; R.push({ a, b: Math.min(N, a + n), o }); a += n; } if (a < N || !R.length) R.push({ a, b: N, o: {} }); return R; };
const sameObj = (a, b) => { const k = Object.keys(a); return k.length === Object.keys(b).length && k.every(q => JSON.stringify(a[q]) === JSON.stringify(b[q])); };
function putSpans(it, R) { const r = []; for (const { a, b, o } of R) { if (b <= a) continue; const l = r[r.length - 1]; if (l && sameObj(l.o, o)) l.n += b - a; else r.push({ n: b - a, o: { ...o } }); } if (r.some(q => Object.keys(q.o).length)) it.runs = r.map(q => ({ n: q.n, ...q.o })); else delete it.runs; }
/* Eigenschaft für einen Bereich setzen, null = ganzer Text */
function setRun(it, a, b, key, v) {
  if (a === null || a <= 0 && b >= it.text.length) { if (key === 'color') { for (const f of it.attrs) if (f.k === 'fill' && f.t === 'solid') f.color = v; if (!it.attrs.some(f => f.k === 'fill')) it.attrs.unshift(solid(v)); } else if (v === undefined || v === false || v === 0) delete it[key]; else it[key] = v; if (key === 'shift') it.shift = v || 0; putSpans(it, spansOf(it).map(s => { const { [key]: _, ...o } = s.o; void _; return { ...s, o }; })); return; }
  const R = []; for (const s of spansOf(it)) for (const [x, y, on] of [[s.a, Math.min(s.b, a), 0], [Math.max(s.a, a), Math.min(s.b, b), 1], [Math.max(s.a, b), s.b, 0]]) if (y > x) { const o = { ...s.o }; if (on) { if (key !== 'color' && JSON.stringify(it[key] || 0) === JSON.stringify(v || 0)) delete o[key]; else o[key] = v; } R.push({ a: x, b: y, o }); } putSpans(it, R);
}
const paraAt = (it, i) => { let n = 0; for (let k = 0; k < i && k < it.text.length; k++) if (it.text[k] === '\n') n++; return n; };
const paraProps = (it, i) => it.paras?.[i] ? { ...it, ...it.paras[i] } : it;
function setPara(it, a, b, key, v) {
  const N = paraAt(it, it.text.length) + 1; if (a === null) { if (v === undefined || v === '' || v === 0 || Array.isArray(v) && !v.length) delete it[key]; else it[key] = v; it.paras = it.paras?.map(p => { if (!p) return 0; const { [key]: _, ...o } = p; void _; return Object.keys(o).length ? o : 0; }); }
  else { const p0 = paraAt(it, a), p1 = Math.max(p0, paraAt(it, b > a && it.text[b - 1] === '\n' ? b - 1 : b)); if (p0 === 0 && p1 === N - 1) return setPara(it, null, null, key, v); const L = Array.from({ length: N }, (_, i) => it.paras?.[i] ? { ...it.paras[i] } : {}); for (let i = p0; i <= p1; i++) { if (JSON.stringify(it[key] || 0) === JSON.stringify(v || 0)) delete L[i][key]; else L[i][key] = v; } it.paras = L.map(o => Object.keys(o).length ? o : 0); }
  if (it.paras && !it.paras.some(Boolean)) delete it.paras;
}
/* Text zwischen a und b ersetzen; Neues bekommt die Formatierung davor */
function spliceText(it, a, b, ins) {
  const R = it.runs && spansOf(it); if (it.paras) { const p = paraAt(it, a), rm = (it.text.slice(a, b).match(/\n/g) || []).length, add = (ins.match(/\n/g) || []).length; while (it.paras.length <= p) it.paras.push(0); it.paras.splice(p + 1, rm, ...Array.from({ length: add }, () => clone(it.paras[p]))); if (!it.paras.some(Boolean)) delete it.paras; }
  it.text = it.text.slice(0, a) + ins + it.text.slice(b); if (!R) return; const o = (R.find(s => b > a ? a >= s.a && a < s.b : a > s.a && a <= s.b) || R[0]).o, L = []; for (const s of R) if (s.a < a) L.push({ a: s.a, b: Math.min(s.b, a), o: s.o }); if (ins) L.push({ a: 0, b: ins.length, o }); for (const s of R) if (s.b > b) L.push({ a: Math.max(s.a, b), b: s.b, o: s.o }); putSpans(it, L);
}
function newText(it, s) { const o = it.text; if (o === s) return; let a = 0, e = 0; while (a < o.length && a < s.length && o[a] === s[a]) a++; while (e < o.length - a && e < s.length - a && o[o.length - 1 - e] === s[s.length - 1 - e]) e++; spliceText(it, a, o.length - e, s.slice(a, s.length - e)); }
/* alle Schriften eines Textobjekts */
const fontsOf = it => [[it.font, it.style], ...(it.runs || []).filter(r => r.font || r.style).map(r => [r.font || it.font, r.style || it.style])];
const loadFonts = it => Promise.all([...fontsOf(it).map(([f, s]) => loadFont(f, s)), feinLoad(it)]);
function scaleText(it, k) { it.size *= k; for (const o of [it, ...(it.runs || []), ...(it.paras || []).filter(Boolean)]) { if (o !== it && o.size) o.size *= k; for (const q of ['shift', 'ind', 'ml', 'mr', 'sb', 'sa', 'lw']) if (o[q]) o[q] *= k; if (o.tabs) o.tabs = o.tabs.map(t => ({ ...t, p: t.p * k })); } for (const q of ['w', 'h', 'gut']) if (it[q]) it[q] *= k; }

/* ---------- Silbentrennung nach Liang ---------- */
const hyTrie = {}, hyMemo = new Map();
function hyphenate(word, lang) {
  const id = lang + word; if (hyMemo.has(id)) return hyMemo.get(id); let T = hyTrie[lang]; if (!T) { T = hyTrie[lang] = new Map(); T.max = 0; for (const p of SILBEN[lang].split(' ')) { const k = p.replace(/\d/g, ''), v = []; let i = 0; for (const c of p) if (c >= '0' && c <= '9') v[i] = +c; else i++; T.set(k, v); T.max = Math.max(T.max, k.length); } }
  const w = '.' + word.toLowerCase() + '.', L = new Uint8Array(w.length + 1), min = lang === 'en' ? [2, 3] : [2, 2], r = []; if (word.length >= 5) { for (let i = 0; i < w.length; i++) for (let j = i + 1; j <= Math.min(w.length, i + T.max); j++) { const v = T.get(w.slice(i, j)); if (v) v.forEach((n, k) => { if (n > L[i + k]) L[i + k] = n; }); } for (let i = min[0]; i <= word.length - min[1]; i++) if (L[i + 1] & 1) r.push(i); }
  if (hyMemo.size > 5000) hyMemo.clear(); hyMemo.set(id, r); return r;
}

/* ---------- Umfließen ---------- */
let wrapDepth = 0; const wrapMemo = new Map();
const solidSubs = o => o.type === 'group' ? o.clip ? geo(o.clip) : o.items.flatMap(solidSubs) : o.type === 'blend' ? expandBlend(o).flatMap(solidSubs) : o.type === 'sym' ? symItems(o).flatMap(solidSubs) : o.type === 'live' ? liveItems(o).flatMap(solidSubs) : o.type === 'text' && o.w ? tfSubs(o.m, rectSubs(o.w, o.h || textLayout(o).box.h, [0, 0, 0, 0])) : geo(o);
function wrapPolys(o) {
  const k = JSON.stringify(o); let r = wrapMemo.get(k); if (r) return r; const C = new ClipperLib.ClipperOffset(2, .05 * SC), u = ClipperLib.Clipper.SimplifyPolygons(toClip(flat(solidSubs(o).map(s => ({ ...s, closed: true })))), 1), out = new ClipperLib.Paths(); C.AddPaths(u, ClipperLib.JoinType.jtRound, ClipperLib.EndType.etClosedPolygon); C.Execute(out, Math.max(.01, o.wo) * SC); r = fromClip(out.filter(p => ClipperLib.Clipper.Orientation(p))); if (wrapMemo.size > 200) wrapMemo.clear(); wrapMemo.set(k, r); return r;
}
function obstacles(it) {
  if (wrapDepth || !doc?.layers || !(it.w || it.area)) return []; let L = null; for (const l of doc.layers) if (l.vis) for (const o of l.items) if (o.wo !== undefined && !o.hide && o.id !== it.id && !(o.items && [...walk(o.items)].some(r => r.it.id === it.id))) (L ||= []).push(o); if (!L) return [];
  wrapDepth++; try { const q = inv(it.m); return L.flatMap(wrapPolys).map(p => p.map(a => { const b = ap(q, a.x, a.y); return { x: n3(b.x), y: n3(b.y) }; })); } finally { wrapDepth--; }
}
/* Waagerechte Ausdehnung eines Vielecks im Streifen y0 bis y1 */
function bandOf(p, y0, y1) { let a = Infinity, b = -Infinity; for (let i = 0; i < p.length; i++) { const s = p[i], e = p[(i + 1) % p.length], lo = Math.min(s.y, e.y), hi = Math.max(s.y, e.y); if (hi < y0 || lo > y1) continue; for (const y of [clamp(s.y, y0, y1), clamp(e.y, y0, y1)]) { const x = hi === lo ? s.x : s.x + (y - s.y) / (e.y - s.y) * (e.x - s.x); a = Math.min(a, x); b = Math.max(b, x); } if (hi === lo) { a = Math.min(a, e.x); b = Math.max(b, e.x); } } return a < b ? [a, b] : null; }

/* ---------- Satz ---------- */
const DEFTAB = 36;
/* Ergebnis in lokalen Koordinaten; Grundlinie der ersten Zeile bei y=0 (Punkttext).
   frames: Rahmen der Kette mit Hindernissen, der erste ist it selbst */
function layoutText(it, frames = null) {
  if (it.vert && !it.path && !it._v) return layoutVert(it, frames);
  const styles = spansOf(it).map(s => ({ ...s, s: { font: it.font, style: it.style, size: it.size, track: it.track || 0, hs: it.hs || 100, shift: it.shift || 0, caps: it.caps, ul: it.ul, so: it.so, sp: it.sp, ot: it.ot, vx: it.vx, gid: it.gid, tt: it.tt, ...s.o } })), nil = () => ({ subs: [], parts: [], lines: [] });
  let miss = false; for (const q of styles) { const e = pick(q.s.font, q.s.style); if (!e.font) { loadFont(q.s.font, q.s.style); miss = true; continue; } const f = q.s.f = e.font; q.s.e = e; q.s.lh = q.s.size; if (q.s.sp) { q.s.shift = (q.s.shift || 0) + q.s.sp * q.s.size / 3; q.s.size *= .583; } const k = q.s.k = q.s.size / f.unitsPerEm; q.s.asc = f.ascender * k; q.s.desc = -f.descender * k; q.s.x = (q.s.hs || 100) / 100; q.s.tr = (q.s.track || 0) / 1000 * q.s.size; }
  const F = frames || [{ w: it.w, h: it.h, area: it.area, cols: it.cols, gut: it.gut, obs: [] }];
  if (miss) { const b = { x: 0, y: it.w ? 0 : -it.size, w: it.w || it.size * it.text.length * .5, h: it.h || it.size * 1.2 }; return { ...nil(), box: b, frames: F.map((f, i) => i ? { ...nil(), box: frameBox(f) } : { ...nil(), box: b }) }; }
  /* Zeichen */
  const G = [], txt = it.text; { let si = 0; for (let i = 0; i < txt.length;) { while (styles[si + 1] && i >= styles[si].b) si++; const s = styles[si].s, c = String.fromCodePoint(txt.codePointAt(i)); for (const ch of s.caps ? c.toUpperCase() : c) { const vis = ch !== '\n' && ch !== '\t' && ch !== '\u00ad', g = vis ? s.f.charToGlyph(ch) : null; G.push({ i, ch, s, g, adv: g ? g.advanceWidth * s.k * s.x : 0 }); } i += c.length; } }
  const bidi = feinsatz(it, G, txt, styles);
  const kn = (a, b) => a.g && b?.g && a.s === b.s && !a.sh ? kern(a.s.f, a.g, b.g) * a.s.k * a.s.x : 0, stAt = i => (styles.find(q => i < q.b) || styles[styles.length - 1]).s;
  const res = F.map(nil), at = (fr, color) => { let p = res[fr].parts.find(q => q.color === color); if (!p) res[fr].parts.push(p = { color, subs: [], gs: [] }); return p; };
  const draw = (fr, g, m) => { const k = g.s.size / 1000; const p = at(fr, g.s.color); if (g.up) m = mul(m, upM(g)); if (g.s.tt) m = mul(m, ttM(g)); const S0 = g.sh ? (g.sh.length ? g.sh.flatMap(q => tfSubs(mul(m, [k * g.s.x, 0, 0, k, q.x, -q.y]), feinSubs(g.s, q.g))) : []) : tfSubs(mul(m, [k * g.s.x, 0, 0, k, 0, 0]), glyphSubs(g.s.f, g.g)); p.subs.push(...S0); p.gs.push([g.i ?? 1e6, S0.length]); };
  if (it.path) {
    const T = lut(it.path), L = G.filter(g => g.g || g.ch === '\n' || g.ch === '\t').map(g => g.g ? g : { ...g, g: g.s.f.charToGlyph(' '), adv: g.s.f.charToGlyph(' ').advanceWidth * g.s.k * g.s.x }); let W = 0; const X = L.map((g, i) => { const x = W; W += g.adv + kn(g, L[i + 1]) + g.s.tr; return x; }); if (L.length) W -= L[L.length - 1].s.tr;
    let st = (it.off || 0) / 100 * T.len; if (it.align === 'c') st += (T.len - W) / 2; if (it.align === 'r') st += T.len - W;
    L.forEach((g, i) => { let d = st + X[i] + g.adv / 2; if (it.path.closed) d = ((d % T.len) + T.len) % T.len; else if (d < 0 || d > T.len) return; const p = atLen(T, d); draw(0, g, mul(mT(p.x, p.y), mul(mR(p.a / D2R), mT(-g.adv / 2, -g.s.shift)))); }); const subs = res[0].parts.flatMap(p => p.subs); return { ...res[0], subs, box: uni(subsBounds(subs), subsBounds([it.path])) };
  }
  if (it.cols > 1 && it.w && !it.h && !it.area && F.length === 1) { /* Spalten ohne feste Höhe gleich lang machen */ const one = layoutText({ ...it, cols: 1, w: colW(it) }, [{ w: colW(it), obs: [] }]).box.h; let lo = one / it.cols * .9, hi = one + it.size; for (let k = 0; k < 11; k++) { const h = (lo + hi) / 2; layoutText({ ...it, h }, [{ ...F[0], h }]).over ? lo = h : hi = h; } return layoutText({ ...it, h: hi }, [{ ...F[0], h: hi }]); }
  const lastFrame = F.length - 1, B = []; F.forEach((f, fr) => {
    const obs = f.obs || []; if (f.area) { const b = subsBounds(f.area), polys = flat(f.area), n = Math.max(1, f.cols || 1), g = f.gut ?? 12, w = (b.w - g * (n - 1)) / n; for (let c = 0; c < n; c++) B.push({ fr, x0: b.x + c * (w + g), x1: b.x + c * (w + g) + w, top: b.y, bot: b.y + b.h, polys, obs, one: n === 1 }); }
    else if (f.w) { const n = Math.max(1, f.cols || 1), g = f.gut ?? 12, w = (f.w - g * (n - 1)) / n, h = f.h || (fr < lastFrame ? 1e3 : 1e9); for (let c = 0; c < n; c++) B.push({ fr, x0: c * (w + g), x1: c * (w + g) + w, top: 0, bot: h, obs }); } else B.push({ fr, x0: 0, x1: 0, free: true, obs: [] });
  });
  const cuts = (polys, v) => { const xs = []; for (const p of polys) p.forEach((a, i) => { const b = p[(i + 1) % p.length]; if (a.y <= v !== b.y <= v) xs.push(a.x + (v - a.y) / (b.y - a.y) * (b.x - a.x)); }); xs.sort((a, b) => a - b); const r = []; for (let i = 0; i + 1 < xs.length; i += 2) r.push([xs[i], xs[i + 1]]); return r; };
  const spans = (c, y, asc, desc, min) => { let L = [[c.x0, c.x1]]; if (c.free) return L; if (c.polys) { const p = cuts(c.polys, y - asc * .75), q = cuts(c.polys, y); L = []; for (const a of p) for (const b of q) { const s = [Math.max(a[0], b[0], c.x0), Math.min(a[1], b[1], c.x1)]; if (s[1] > s[0]) L.push(s); } if (!c.obs.length) { L.sort((a, b) => b[1] - b[0] - a[1] + a[0]); L = L.slice(0, 1); } } for (const o of c.obs) { const b = bandOf(o, y - asc * .8, y + desc * .8); if (b) L = L.flatMap(([u, v]) => b[1] <= u || b[0] >= v ? [[u, v]] : [[u, b[0]], [b[1], v]].filter(s => s[1] > s[0])); } return c.polys || c.obs.length ? L.filter(s => s[1] - s[0] >= min).sort((a, b) => a[0] - b[0]) : L; };
  /* x-Lagen der Zeichen p bis e. off: Abstand des Zeilenanfangs vom Spaltenrand, wichtig für Tabulatoren. W: verfügbare Breite */
  const widthOf = (p, e) => { let x = 0; for (let j = p; j < e; j++) x += G[j].adv + (j + 1 < e ? kn(G[j], G[j + 1]) + G[j].s.tr : 0); return x; };
  const tabTo = (P, x, off, j, end) => { const t = (P.tabs || []).slice().sort((a, b) => a.p - b.p).find(q => q.p > off + x + .5); if (!t) { const last = P.tabs?.length ? Math.max(...P.tabs.map(q => q.p)) : 0; return { x: Math.max(last, Math.floor((off + x) / DEFTAB + 1.0001) * DEFTAB) - off }; } let e = j + 1; while (e < end && G[e].ch !== '\t') e++; let w = 0; if (t.t === 'r') w = widthOf(j + 1, e); if (t.t === 'c') w = widthOf(j + 1, e) / 2; if (t.t === 'd') { let d = j + 1; while (d < e && !/[.,]/.test(G[d].ch)) d++; while (d < e && G.slice(d + 1, e).some(g => /[.,]/.test(g.ch))) { d++; while (d < e && !/[.,]/.test(G[d].ch)) d++; } w = widthOf(j + 1, d); } return { x: Math.max(x, t.p - off - w), l: t.l }; };
  const hyW = s => s.f.charToGlyph('-').advanceWidth * s.k * s.x, VIS = bidi ? (a, b) => visOrder(G, a, b) : null;
  function fit(P, p, end, W, off) {
    let x = 0, brk = -1; for (let j = p; j < end; j++) {
      const g = G[j]; if (g.ch === '\t') { const t = tabTo(P, x, off, j, end); if (t.x > W && j > p) return { e: j + 1 }; x = t.x; brk = j + 1; continue; }
      if (g.ch !== ' ' && x + g.adv > W + 1e-6 && W > 0) {
        if (P.hy && LANGS[P.hy] && /\p{L}/u.test(g.ch)) { let a = j, b = j; while (a > p && /\p{L}/u.test(G[a - 1].ch)) a--; while (b < end && /\p{L}/u.test(G[b].ch)) b++; const pts = hyphenate(G.slice(a, b).map(q => q.ch).join(''), P.hy); for (let k = pts.length - 1; k >= 0; k--) { const c = a + pts[k]; if (c <= p || c > j || c <= brk) continue; let q = 0, y = 0; for (q = p; q < c; q++) { if (G[q].ch === '\t') y = tabTo(P, y, off, q, end).x; else y += G[q].adv + (q + 1 < c ? kn(G[q], G[q + 1]) + G[q].s.tr : 0); } if (y + hyW(G[c - 1].s) <= W) return { e: c, hy: true }; } }
        if (brk > p) return { e: brk, hy: G[brk - 1].ch === '\u00ad' }; return { e: Math.max(j, p + 1) };
      }
      x += g.adv + kn(g, G[j + 1]) + g.s.tr; if (g.ch === ' ' || g.ch === '-' || g.ch === '\u2013' || g.ch === '\u2014' || g.ch === '\u00ad') brk = j + 1;
    } return { e: end, last: true };
  }
  const wordW = j => { let a = j, b = j; while (a > 0 && !/\s/.test(G[a - 1].ch)) a--; while (b < G.length && !/\s/.test(G[b].ch)) b++; return widthOf(a, b); };
  function emit(P, c, p, end, x0, W, off, y, o) {
    let e = end; if (!c.free || o.trim) while (e > p && G[e - 1].ch === ' ') e--; const X = [], lead = [], O = VIS ? VIS(p, e) : null, nr = e - p, J = k => O ? O[k] : p + k; let x = 0, tab0 = p;
    for (let n = 0; n < nr; n++) { const j = J(n), g = G[j]; if (g.ch === '\t') { const t = tabTo(P, x, off, j, e); if (t.l) lead.push([x, t.x, t.l, g.s]); X[j - p] = x; x = t.x; tab0 = j + 1; continue; } X[j - p] = x; x += g.adv + (n + 1 < nr ? kn(g, G[J(n + 1)]) + g.s.tr : 0); }
    let hx = 0; if (o.hy) { hx = x; x += hyW(G[e - 1].s); } let ex = 0, dx = 0; const al = P.align; if (al === 'c') dx = (W - x) / 2; else if (al === 'r' || al === 'j' && P.rt && o.last) dx = W - x; if (al === 'j' && !o.last && W) { let n = 0; for (let j = tab0; j < e; j++) if (G[j].ch === ' ') n++; if (n && W > x) ex = (W - x) / n; }
    const L = { y, x: x0 + dx, w: x, W, x0, fr: c.fr, a: p < G.length ? G[p].i : txt.length, gl: [], str: '', last: o.last, just: ex > 0 }, R = []; let add = 0;
    for (let n = 0; n < nr; n++) { const j = J(n), g = G[j], gx = L.x + X[j - p] + add; if (g.g && g.ch !== ' ') draw(c.fr, g, mT(gx, y - g.s.shift)); const nx = n + 1 < nr ? L.x + X[J(n + 1) - p] + add + (g.ch === ' ' && j >= tab0 ? ex : 0) : L.x + X[j - p] + g.adv + add; L.gl.push({ i: g.i, x: gx, r: nx, s: g.s, ch: g.ch, ...(g.lv & 1 ? { rt: 1 } : {}) }); if (g.ch === ' ' && j >= tab0) add += ex; if (!O && g.ch !== '\u00ad') L.str += g.ch; if (g.s.ul || g.s.so) { const l = R[R.length - 1]; if (l && l.s === g.s && Math.abs(l.r - gx) < .01) l.r = nx; else R.push({ s: g.s, x: gx, r: nx }); } }
    if (O) { L.rt = P.rt; L.vis = L.gl; L.gl = L.gl.slice().sort((a, b) => a.i - b.i); L.str = L.gl.map(g => g.ch === '\u00ad' ? '' : g.ch).join(''); }
    if (o.hy) { const s = G[e - 1].s, h = { s, i: G[e - 1].i, g: s.f.charToGlyph('-'), ...(s.vx ? { sh: feinText(s, '-').L } : {}) }; draw(c.fr, h, mT(L.x + hx + add, y - s.shift)); L.str += '-'; L.hyx = L.x + hx + add; }
    for (const [u, v, ch, s] of lead) { const g = s.f.charToGlyph(ch), w = g.advanceWidth * s.k * s.x * (ch === '.' ? 1.6 : 1); if (w > 0) for (let q = Math.ceil((L.x + u + w * .4) / w) * w; q + w <= L.x + v; q += w) draw(c.fr, { s, g }, mT(q, y - s.shift)); }
    for (const { s, x: u, r: v } of R) for (const [on, d] of [[s.ul, .11], [s.so, -.27]]) if (on) { const p = at(c.fr, s.color); p.gs.push([1e6, 1]); p.subs.push({ closed: true, pts: [P0(u, y - s.shift + s.size * d), P0(v, y - s.shift + s.size * d), P0(v, y - s.shift + s.size * (d + .055)), P0(u, y - s.shift + s.size * (d + .055))] }); }
    L.b = end < G.length ? G[end].i : txt.length; if (L.gl.length < end - p) L.tail = end; return L;
  }
  const P0 = (x, y) => P(x, y); let ci = 0, C = B[0], y = null, over = false, p = 0, pi = 0; const lines = [];
  out: for (;;) {
    let end = p; while (end < G.length && G[end].ch !== '\n') end++; const PP = bidi || it.li || it.paras ? feinPara(it, pi, bidi) : paraProps(it, pi), ld = PP.lead || 1.2; let first = true, gap = pi ? (paraProps(it, pi - 1).sa || 0) + (PP.sb || 0) : 0;
    do {
      const s0 = p < G.length ? G[p].s : stAt(txt.length - 1); let M = { asc: s0.asc, desc: s0.desc, size: s0.lh }, done = null;
      for (let tries = 0; tries < 60000; tries++) {
        const base = y === null ? C.free ? 0 : C.top + M.asc : y + M.size * ld + gap; if (!C.free && (C.polys ? base > C.bot : base + M.desc * .5 > C.bot)) { if (++ci >= B.length) { over = true; break out; } C = B[ci]; y = null; gap = 0; M = { asc: s0.asc, desc: s0.desc, size: s0.lh }; continue; }
        const mk = PP.li ? liWidth(PP, stAt(p < G.length ? G[p].i : txt.length)) : 0, ind0 = (PP.ml || 0) + mk + (first && !mk ? PP.ind || 0 : 0), ind = PP.rt ? PP.mr || 0 : ind0, outd = PP.rt ? ind0 : PP.mr || 0, S = spans(C, base, M.asc, M.desc, C.polys && !C.obs.length ? it.size : M.size * 1.4); if (!S.length) { y = base - (M.size * ld) / 2; gap = 0; if (y < C.top) y = C.top; continue; }
        const L = []; let q = p; for (let k = 0; k < S.length; k++) { const l = k === 0 ? ind + (C.free ? 0 : 0) : 0, r = k === S.length - 1 ? outd : 0, a = S[k][0] + l, W = C.free ? 0 : Math.max(1, S[k][1] - r - a), f = C.free ? { e: end, last: true } : fit(PP, q, end, W, a - C.x0); /* neben einem Hindernis kein Wort zerreißen */ if (S.length > 1 && k < S.length - 1 && !f.last && f.e > q && !f.hy && !/[ \t\u2013-]/.test(G[f.e - 1].ch)) continue; if ((C.polys || C.obs.length) && !f.last && !f.hy && f.e > q && !/[ \t\u2013\u2014-]/.test(G[f.e - 1].ch) && wordW(f.e) < (C.x1 - C.x0) * .8) continue; L.push({ p: q, e: f.e, a, W, off: a - C.x0, hy: f.hy, last: f.last }); q = f.e; if (f.last) break; }
        if (!L.length) { y = base - M.size * ld / 2; gap = 0; continue; }
        const N = { asc: 0, desc: 0, size: 0 }; for (const l of L) for (let j = l.p; j < l.e; j++) { const s = G[j].s; if (s.asc > N.asc) N.asc = s.asc; if (s.desc > N.desc) N.desc = s.desc; if (s.lh > N.size) N.size = s.lh; } if (!N.size) Object.assign(N, M); if (Math.abs(N.size - M.size) + Math.abs(N.asc - M.asc) > 1e-6 && tries % 4 < 3) { M = N; continue; } done = { L, base, M: N }; break;
      }
      if (!done) { over = true; break out; }
      if (first && PP.li) { const l = done.L[0], s = stAt(p < G.length ? G[p].i : txt.length); PP.mk = [s, liText(it, pi, PP.li), liWidth(PP, s)]; }
      for (const l of done.L) { const o = emit(PP, C, l.p, l.e, l.a, l.W, l.off, done.base, l); o.asc = done.M.asc; o.desc = done.M.desc; o.pi = pi; if (PP.mk) { const [s, tx, w] = PP.mk, q = feinText(s, tx, PP.rt); PP.mk = null; let x = PP.rt ? o.x0 + (o.W ? o.W : o.w) + w - q.w : (o.W && o.x0) + (o.W ? 0 : o.x) - w; o.mk = x; draw(o.fr, { s, sh: q.L, adv: q.w, i: o.a }, mT(x, o.y - s.shift)); }  lines.push(o); p = l.e; } y = done.base; gap = 0; first = false;
    } while (p < end);
    if (p >= G.length) break; p++; pi++;
  }
  const rest = over ? (p < G.length ? G[p].i : txt.length) : txt.length;
  F.forEach((f, fr) => { const R = res[fr], own = lines.filter(l => l.fr === fr); R.lines = own; R.subs = R.parts.flatMap(q => q.subs); let b = null; if (f.area) b = subsBounds(f.area); else if (f.w && f.h) b = { x: 0, y: 0, w: f.w, h: f.h }; else { for (const l of own) b = uni(b, { x: l.W ? 0 : Math.min(l.x, l.mk ?? l.x), y: l.y - l.asc, w: l.W ? f.w : l.w + l.x - Math.min(l.x, l.mk ?? l.x), h: l.asc + l.desc }); b ||= f.w ? { x: 0, y: 0, w: f.w, h: it.size * 1.2 } : { x: 0, y: -styles[0].s.asc, w: 1, h: it.size }; } R.box = b; });
  return { ...res[0], over, rest, frames: res, all: lines };
}
const colW = it => (it.w - (it.gut ?? 12) * (it.cols - 1)) / it.cols, frameBox = f => f.area ? subsBounds(f.area) : { x: 0, y: 0, w: f.w || 10, h: f.h || 20 };
const headOf = it => { if (!it.link) return it; const h = find(it.link)?.it; return h?.chain?.includes(it.id) ? h : null; };
const chainOf = h => [h, ...(h.chain || []).map(id => find(id)?.it).filter(f => f && f.link === h.id)];
const tcache = new Map();
function textAll(h) {
  const L = h.chain ? chainOf(h) : [h], F = L.map(f => ({ w: f.w, h: f.h, area: f.area, cols: f.cols, gut: f.gut, obs: h.path ? [] : obstacles(f) })), k = JSON.stringify([TKEYS.map(q => h[q]), h.path, F, fontEpoch]); let r = tcache.get(k); if (!r) { if (tcache.size > 400) tcache.clear(); tcache.set(k, r = layoutText(h, F)); } return r;
}
const EMPTYL = { subs: [], parts: [], lines: [] };
function textLayout(it) { if (!it.link) return textAll(it); const h = headOf(it); if (!h) return { ...EMPTYL, box: frameBox(it) }; const i = chainOf(h).findIndex(f => f.id === it.id), r = textAll(h).frames?.[i]; return r || { ...EMPTYL, box: frameBox(it) }; }

/* ---------- Ketten ---------- */
/* Vor dem Löschen: Text eines Kopfs an den nächsten Rahmen weitergeben */
function passText(ids) { for (const l of doc.layers) for (const { it } of walk(l.items)) if (it.chain && ids.includes(it.id)) { const rest = chainOf(it).slice(1).filter(f => !ids.includes(f.id)); if (!rest.length) continue; const n = rest[0]; for (const k of TKEYS) { delete n[k]; if (it[k] !== undefined) n[k] = clone(it[k]); } n.attrs = clone(it.attrs); delete n.link; if (rest.length > 1) { n.chain = rest.slice(1).map(f => f.id); rest.slice(1).forEach(f => f.link = n.id); } } }
function fixChains() { if (!/"(chain|link)":/.test(last) && !doc.layers.some(l => l.items.some(i => i.chain || i.link))) return; for (const l of doc.layers) for (const { it } of walk(l.items)) { if (it.chain) { it.chain = it.chain.filter(id => find(id)?.it.link === it.id); if (!it.chain.length) delete it.chain; } if (it.link && !headOf(it)) { delete it.link; it.text ||= ''; } } }
/* Rahmen b (und was daran hängt) an die Kette von a anhängen */
function linkText(a, b) {
  const h = headOf(a) || a, L = chainOf(h), k = headOf(b) || b; if (h === k) return toast('Diese Rahmen sind schon verkettet'), false; if (a.path || b.path) return toast('Text am Pfad lässt sich nicht verketten'), false; const M = chainOf(k); for (const f of [...L, ...M]) if (!f.area) { const x = textLayout(f).box; f.w ||= Math.max(20, x.w); f.h ||= Math.max(f.size * 1.3, x.h); }
  if (k.text) { const n = h.text.length, add = (h.text && !/\n$/.test(h.text) ? '\n' : ''), R = [...spansOf(h)], base = {}; const c0 = k.attrs.find(q => q.k === 'fill' && q.t === 'solid')?.color, c1 = h.attrs.find(q => q.k === 'fill' && q.t === 'solid')?.color; for (const q of RUNKEYS) if (q !== 'color' && JSON.stringify(k[q] || 0) !== JSON.stringify(h[q] || 0)) base[q] = k[q] ?? (typeof h[q] === 'number' ? 0 : ''); if (c0 && c0 !== c1) base.color = c0; if (add) R.push({ a: n, b: n + 1, o: {} }); const o = n + add.length; for (const s of spansOf(k)) R.push({ a: o + s.a, b: o + s.b, o: { ...base, ...s.o } }); const np = paraAt(h, n) + (add ? 1 : 0), PB = {}; for (const q of PARAKEYS) if (JSON.stringify(k[q] || 0) !== JSON.stringify(h[q] || 0)) PB[q] = k[q] ?? (typeof h[q] === 'number' ? 0 : ''); const pk = Array.from({ length: paraAt(k, k.text.length) + 1 }, (_, i) => { const q = { ...PB, ...(k.paras?.[i] || {}) }; return Object.keys(q).length ? q : 0; }), ph = Array.from({ length: np }, (_, i) => h.paras?.[i] || 0); if (pk.some(Boolean) || ph.some(Boolean)) h.paras = [...ph, ...pk]; h.text += add + k.text; putSpans(h, R); }
  /* eingefügt wird direkt hinter a */ const ids = L.map(f => f.id), i = ids.indexOf(a.id) + 1; ids.splice(i, 0, ...M.map(f => f.id)); h.chain = ids.slice(1); for (const f of M) { f.link = h.id; delete f.chain; f.text = ''; delete f.runs; delete f.paras; } return true;
}
function unlinkText(it) { const h = headOf(it); if (!h?.chain) return false; const L = chainOf(h), i = L.findIndex(f => f.id === it.id), cut = i ? i : 1, r = textAll(h), pos = r.frames[cut]?.lines[0]?.a ?? r.rest, R = L.slice(cut); if (pos < h.text.length || true) { const n = R[0], t = clone({ ...h }); spliceText(t, 0, pos, ''); for (const k of TKEYS) { delete n[k]; if (t[k] !== undefined) n[k] = t[k]; } n.attrs = clone(h.attrs); delete n.link; if (R.length > 1) { n.chain = R.slice(1).map(f => f.id); R.slice(1).forEach(f => f.link = n.id); } spliceText(h, pos, h.text.length, ''); h.text = h.text.replace(/\n$/, ''); } h.chain = L.slice(1, cut).map(f => f.id); if (!h.chain.length) delete h.chain; return true; }

/* ---------- Einfügemarke ---------- */
const caretLine = (r, i) => { const L = r.all || r.lines; let k = L.findIndex((l, j) => i >= l.a && (i < l.b || i === l.b && (!L[j + 1] || L[j + 1].a > i || L[j + 1].pi !== l.pi))); return k < 0 ? L.length - 1 : k; };
const caretX = (l, i) => { for (const g of l.gl) if (g.i >= i) return g.rt ? g.r : g.x; const g = l.gl[l.gl.length - 1]; return g ? g.rt ? g.x : g.r : l.rt ? l.x + l.w : l.x; };
/* Textstelle zu einem Punkt in lokalen Koordinaten des Rahmens */
function textIndex(lines, p) { if (lines[0]?.vm) p = ap(inv(lines[0].vm), p.x, p.y); let b = null, bd = Infinity; for (const l of lines) { const dy = p.y < l.y - l.asc ? l.y - l.asc - p.y : p.y > l.y + l.desc ? p.y - l.y - l.desc : 0, dx = p.x < l.x ? l.x - p.x : p.x > l.x + l.w ? p.x - l.x - l.w : 0, d = dy * 4 + dx; if (d < bd) { bd = d; b = l; } } if (!b) return 0; if (b.vis) { const V = b.vis; if (!V.length) return b.a; const g = V.find(g => p.x < g.r) || V[V.length - 1]; return (p.x < (g.x + g.r) / 2) === !g.rt ? g.i : g.i + 1; } for (const g of b.gl) if (p.x < (g.x + g.r) / 2) return g.i; const e = b.gl[b.gl.length - 1]; return e ? e.i + 1 : b.a; }

/* ---------- Farbteile, Umwandeln, Ketten auflösen ---------- */
/* Attribute eines Textteils: eigene Farbe ersetzt alle Füllungen */
function partAttrs(it, color) { if (!color) return it.attrs; const i = it.attrs.findIndex(a => a.k === 'fill' && a.on), f = { ...solid(color), alpha: it.attrs[i]?.alpha ?? 1 }, r = it.attrs.filter(a => a.k !== 'fill'); r.splice(Math.max(0, i < 0 ? 0 : it.attrs.slice(0, i).filter(a => a.k !== 'fill').length), 0, f); return r; }
const textParts = it => { const h = headOf(it) || it; return textLayout(it).parts.map(p => ({ subs: tfSubs(it.m, p.subs), attrs: partAttrs(h, p.color) })); };
/* Text in Pfade: einfarbig ein Pfad, mehrfarbig eine Gruppe */
function outline(it) { const L = textParts(it); if (L.length <= 1) { if (L[0]) it.attrs = clone(L[0].attrs); return bake(it); } const g = { id: it.id, type: 'group', name: it.name, items: L.map(p => mkPath(clone(p.subs), clone(p.attrs), { fr: 'nonzero' })), attrs: [], fx: it.fx || [], op: it.op, bm: it.bm }; if (it.wo !== undefined) g.wo = it.wo; if (it.mask) g.mask = it.mask; if (it.an) g.an = it.an; mitEb(g, it); for (const k of Object.keys(it)) delete it[k]; return Object.assign(it, g); }
/* Jeder Rahmen einer Kette behält als eigener Text, was gerade darin steht */
function splitChain(h) { h = headOf(h) || h; const L = chainOf(h); for (let i = L.length - 1; i > 0; i--) unlinkText(L[i]); }
/* Ketten, die nur teilweise in items liegen, vorher auflösen */
function detachLive(items, all) { const ids = new Set([...walk(items)].map(r => r.it.id)); for (const { it } of [...walk(items)]) if (it.chain || it.link) { const h = headOf(it); if (h?.chain && (all || chainOf(h).some(f => !ids.has(f.id)))) splitChain(h); } }
/* Dasselbe für Kopien: losgelöste Folgerahmen bekommen ihren sichtbaren Text */
function detachCopy(L) { const ids = new Set([...walk(L)].map(r => r.it.id)); for (const { it } of walk(L)) if (it.link && !ids.has(it.link)) { const h = headOf(it), r = h && textLayout(it); if (!h) continue; const a = r.lines[0]?.a ?? 0, b = r.lines.length ? r.lines[r.lines.length - 1].b : a, t = clone(h); spliceText(t, b, t.text.length, ''); spliceText(t, 0, a, ''); for (const k of TKEYS) { delete it[k]; if (t[k] !== undefined) it[k] = t[k]; } it.text = it.text.replace(/\n$/, ''); it.attrs = clone(h.attrs); delete it.link; } return L; }
