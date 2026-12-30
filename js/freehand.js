'use strict';
/* Alte FreeHand-Dateien öffnen (.fh3 bis .fh11, FreeHand 3 bis MX).
   Das Lesen des Dateiformats übernimmt libfreehand (lib/libfreehand.js, MPL 2.0, Quelltext in quelle-libfreehand/).
   Heraus kommt eine Liste von Zeichenaufrufen als JSON, die hier in Freihand-Objekte übersetzt wird.
   Längen sind bereits Punkt, y zeigt nach unten. */
/* Leser aus lib/ laden, einmal je Format */
const RVLIB = { fh: ['libfreehand', 'LibFreeHand', 'FreeHand'], cdr: ['libcdr', 'LibCdr', 'CorelDRAW'] }, rvLibs = {};
function loadRv(k) {
  const [file, fn, nm] = RVLIB[k];
  return rvLibs[k] ||= new Promise((ok, no) => {
    const s = document.createElement('script'), t = window.LIBTEXT?.[file], fail = () => no(new Error(`Der ${nm}-Leser konnte nicht geladen werden`)), go = () => typeof window[fn] === 'function' ? window[fn]().then(ok, no) : fail();
    if (t) { s.textContent = t; document.head.append(s); go(); } else { s.onload = go; s.onerror = fail; s.src = `lib/${file}.js`; document.head.append(s); }
  }).catch(e => { delete rvLibs[k]; throw e; });
}
async function parseRv(k, buf) {
  const M = await loadRv(k), nm = RVLIB[k][2], u = new Uint8Array(buf), p = M._malloc(u.length), bad = `Diese ${nm}-Datei ist beschädigt oder enthält etwas Unbekanntes`; let rc, txt = '';
  try { M.HEAPU8.set(u, p); rc = M[`_${k}_parse`](p, u.length); if (!rc) { const q = M[`_${k}_result`](); txt = new TextDecoder().decode(M.HEAPU8.slice(q, q + M[`_${k}_result_size`]())); } } catch (e) { delete rvLibs[k]; console.error(e); throw new Error(bad); } finally { try { M[`_${k}_free`](); M._free(p); } catch { } }
  if (rc === 1) throw new Error(k === 'fh' ? 'Diese Datei stammt nicht aus FreeHand 3 bis MX. Dateien aus FreeHand 1 und 2 lassen sich nicht lesen.' : 'Das ist keine CorelDRAW-Datei, die sich lesen lässt'); if (rc) throw new Error(bad);
  return JSON.parse(txt);
}

/* Ersatz für Schriften, die nicht in der Datei stecken: ähnlichste mitgelieferte Schrift */
function fhFont(name, bold, ital) {
  const n = (name || '').toLowerCase(), own = Object.keys(FONTS).find(f => f.toLowerCase() === n || f.toLowerCase().replace(/ /g, '') === n.replace(/[ -]|(regular|roman|bold|italic|oblique)/g, ''));
  const fam = own || (/courier|mono|typewriter|consol|ocr/.test(n) ? 'Courier Prime' : /script|brush|zapfino|mistral|chancery|kaufmann/.test(n) ? 'Pacifico' : /marker|comic|hand|felt/.test(n) ? 'Caveat' : /rockwell|slab|clarendon|memphis|lubalin|serifa/.test(n) ? 'Bitter' : /bodoni|didot|didone/.test(n) ? 'Playfair Display' : /times|garamond|hoefler|palatino|baskerville|caslon|georgia|serif(?!a)|minion|sabon|bembo|century|bookman|cambria|goudy|janson|roman/.test(n) && !/sans/.test(n) ? 'Lora' : /condensed|compressed|narrow|impact|haettenschweiler|bahnschrift.*cond|din.*cond/.test(n) ? 'Oswald' : /futura|avant|gotham|century gothic|kabel|bahnschrift|\bdin\b/.test(n) ? 'Montserrat' : 'Inter');
  bold ||= /bold|black|heavy|demi/.test(n); ital ||= /ital|obli|kursiv/.test(n); const F = FONTS[fam], st = [bold && ital && 'Bold Italic', bold && 'Bold', ital && 'Italic', 'Regular'].find(s => s && F[s]) || Object.keys(F)[0];
  return { font: fam, style: st, own: !!own };
}
/* TIFF und andere Bilder in etwas verwandeln, das der Browser zeigen kann */
const b64buf = s => Uint8Array.from(atob(s), c => c.charCodeAt(0));
function tiffUrl(u8) {
  const ifds = UTIF.decode(u8.buffer.slice(u8.byteOffset, u8.byteOffset + u8.length)), I = ifds.filter(i => i.t256).sort((a, b) => b.t256[0] * b.t257[0] - a.t256[0] * a.t257[0])[0]; if (!I) throw new Error('Das TIFF enthält kein Bild'); UTIF.decodeImage(u8.buffer.slice(u8.byteOffset, u8.byteOffset + u8.length), I, ifds);
  const px = UTIF.toRGBA8(I), c = document.createElement('canvas'); c.width = I.width; c.height = I.height; c.getContext('2d').putImageData(new ImageData(new Uint8ClampedArray(px.buffer, px.byteOffset, I.width * I.height * 4), I.width, I.height), 0, 0); return c.toDataURL('image/png');
}

/* Griffe unter Rundungsgenauigkeit weg, glatte Punkte als glatt kennzeichnen */
function smoothSubs(out) { for (const c of out) for (const p of c.pts) { const a = Math.hypot(p.ix, p.iy), b = Math.hypot(p.ox, p.oy); if (a < 1e-4) p.ix = p.iy = 0; if (b < 1e-4) p.ox = p.oy = 0; if (a > .01 && b > .01 && Math.abs(p.ix * p.oy - p.iy * p.ox) < .01 * a * b && p.ix * p.ox + p.iy * p.oy < 0) p.s = 1; } return out; }

/* ---------- Aufrufe -> Dokument ---------- */
function fhToDoc(calls, name, cdr) {
  const D = newDoc(595.28, 841.89, 1, 'mm', name), A = {}, note = { fonts: new Map(), images: 0, hidden: 0, texts: [] }, names = new Map(); D.layers = []; D.symbols = symbolsDefault(); D.cmyk = {};
  const col = s => { if (!s) return null; const [v, nm] = s.split('|'), [h, k] = v.split('/'); const hex = k ? regCmyk(k.split(',').map(Number), h, D.cmyk) : /^(black|schwarz|noir|nero)$/i.test(nm || '') && h !== '#ffffff' ? regCmyk([0, 0, 0, 100], h, D.cmyk) : /^(registration|passermarken|passkreuze?)$/i.test(nm || '') ? regCmyk([100, 100, 100, 100], h, D.cmyk) : h; if (!names.has(hex)) names.set(hex, nm || hex); return hex; };
  const num = (v, d = 0) => typeof v === 'number' ? v : v === undefined ? d : parseFloat(v) || d;
  function subsOf(list) {
    const out = []; let s = null, cur = null;
    const push = p => { s.pts.push(cur = p); };
    for (const q of list || []) {
      const x = num(q['svg:x']), y = num(q['svg:y']), t = q['librevenge:path-action'];
      if (t === 'M') { s = { closed: false, pts: [] }; out.push(s); push(P(x, y)); continue; }
      if (!s) continue;
      if (t === 'L') { if (Math.hypot(x - cur.x, y - cur.y) > 1e-4) push(P(x, y)); }
      else if (t === 'C') { cur.ox = num(q['svg:x1']) - cur.x; cur.oy = num(q['svg:y1']) - cur.y; push(P(x, y, num(q['svg:x2']) - x, num(q['svg:y2']) - y)); }
      else if (t === 'Q') { const a = num(q['svg:x1']), b = num(q['svg:y1']); cur.ox = (a - cur.x) * 2 / 3; cur.oy = (b - cur.y) * 2 / 3; push(P(x, y, (a - x) * 2 / 3, (b - y) * 2 / 3)); }
      else if (t === 'A') { const on = v => v === true || v === 'true' || v === '1' || v === 1 ? 1 : 0, pp = new paper.Path({ insert: false, pathData: `M${cur.x} ${cur.y}A${num(q['svg:rx'])} ${num(q['svg:ry'])} ${num(q['librevenge:rotate'])} ${on(q['librevenge:large-arc'])} ${on(q['librevenge:sweep'])} ${x} ${y}` }), g = fromPaper(pp)[0]; if (!g) { push(P(x, y)); continue; } cur.ox = g.pts[0].ox; cur.oy = g.pts[0].oy; g.pts.slice(1).forEach(push); }
      else if (t === 'Z') { s.closed = true; const a = s.pts[0], b = s.pts[s.pts.length - 1]; if (s.pts.length > 2 && Math.hypot(a.x - b.x, a.y - b.y) < .01) { a.ix = b.ix; a.iy = b.iy; s.pts.pop(); } }
    }
    smoothSubs(out);
    return out.filter(c => c.pts.length > 1);
  }
  const stopsFh = (S, rev) => { let l = (S['fh:stops'] || '').split(';').filter(Boolean).map(t => { const i = t.lastIndexOf('@'); return [clamp(+t.slice(i + 1) || 0, 0, 1), col(t.slice(0, i))]; }).filter(q => q[1]); if (l.length < 2) l = [[0, col(S['draw:start-color']) || '#000000'], [1, col(S['draw:end-color']) || '#ffffff']]; const e = clamp(num(S['fh:edge']), 0, .49); if (e) l = S['draw:style'] === 'radial' || S['fh:gradient'] === 4 ? l.map(([o, c]) => [2 * e + o * (1 - 2 * e), c]) : l.map(([o, c]) => [e + o * (1 - 2 * e), c]); return rev ? l.map(([o, c]) => [1 - o, c]).reverse() : l; };
  const nested = b64 => { try { return JSON.parse(new TextDecoder().decode(b64buf(b64))); } catch { return null; } };
  function fillOf(S, subs) {
    const al = num(S['draw:opacity'], 1), t = S['draw:fill'], b = subsBounds(subs) || { x: 0, y: 0, w: 1, h: 1 };
    if (S['fh:lens'] !== undefined) {
      const v = num(S['fh:lens-value']), m = +S['fh:lens'], c = col(S['draw:fill-color']) || '#ffffff', L = { 1: { lens: 'magnify', zoom: clamp(v > 20 ? v / 100 : v, 1, 20) }, 2: { lens: 'lighten', amt: v }, 3: { lens: 'darken', amt: v }, 4: { lens: 'invert' }, 5: { lens: 'mono' } }[m];
      return L ? { k: 'fill', t: 'lens', on: true, color: c, ...L } : t === 'none' ? null : solid(c, clamp(al, 0, 1));
    }
    if (S['fh:pattern']) return { k: 'fill', t: 'pattern', on: true, p: 'bits', bits: S['fh:pattern'], color: col(S['draw:fill-color']) || '#000000', bg: '#ffffff', sc: 1, ang: 0 };
    if (t === 'solid') return solid(col(S['draw:fill-color']) || '#000000', clamp(al, 0, 1));
    if (t === 'gradient' && S['draw:style'] === 'radial') { const cx = num(S['svg:cx'], .5), cy = num(S['svg:cy'], .5), r = cdr ? Math.hypot(b.w, b.h) / 2 : Math.max(Math.max(cx, 1 - cx) * b.w, Math.max(cy, 1 - cy) * b.h); return gradient('radial', stopsFh(S, true).map(q => [...q, al]), [cx, cy, cx + r / (b.w || 1), cy].map(n3)); }
    if (t === 'gradient' && (S['fh:gradient'] === 3 || S['fh:gradient'] === 4)) { const cx = num(S['svg:cx'], .5), cy = num(S['svg:cy'], .5); return gradient(S['fh:gradient'] === 3 ? 'cone' : 'rect', stopsFh(S, S['fh:gradient'] === 4).map(q => [...q, al]), [cx, cy, cx + .5, cy]); }
    if (t === 'gradient') { const a = num(S['fh:angle'], 270) * D2R, c = Math.cos(a), s = Math.sin(a), R = (Math.abs(b.w * c) + Math.abs(b.h * s)) / 2, x = c * R / (b.w || 1), y = s * R / (b.h || 1); return gradient('linear', stopsFh(S).map(q => [...q, al]), [.5 - x, .5 - y, .5 + x, .5 + y].map(n3)); }
    if (t === 'bitmap' && S['librevenge:mime-type'] === 'image/bmp') { const id = uid(); A[id] = `data:image/bmp;base64,${S['draw:fill-image']}`; const rel = q => q > 0 && q <= 1, w = num(S['svg:width'], 20), h = num(S['svg:height'], 20), W = rel(w) ? w * b.w : w || 20, H = rel(h) ? h * b.h : h || W, sid = uid(); D.symbols.push({ id: sid, name: 'Muster ' + (D.symbols.length - 4), items: [mk('image', { asset: id, w: W, h: H, m: mT(0, 0) })] }); return { k: 'fill', t: 'tile', on: true, sym: sid, sc: 1, gap: 0, ang: 0 }; }
    if (t === 'bitmap' && S['style:repeat'] === 'repeat' && S['librevenge:mime-type'] === 'application/x-freihand') { const its = run(nested(S['draw:fill-image'])); if (its.length) { const id = uid(); D.symbols.push({ id, name: 'Kachel ' + (D.symbols.length - 4), items: its }); return { k: 'fill', t: 'tile', on: true, sym: id, sc: 1, gap: 0, ang: 0 }; } }
    return null;
  }
  function strokeOf(S) {
    if (!S['draw:stroke'] || S['draw:stroke'] === 'none') return null; const w = num(S['svg:stroke-width'], 1), c = col(S['svg:stroke-color']) || '#000000';
    const a = stroke(c, Math.max(w, .1)); a.alpha = clamp(num(S['svg:stroke-opacity'], 1), 0, 1); if (S['svg:stroke-linecap']) a.cap = S['svg:stroke-linecap']; if (S['svg:stroke-linejoin']) a.join = S['svg:stroke-linejoin']; if (cdr) a.miter = 10; if (S['fh:dash']) a.dash = S['fh:dash'].trim().split(/\s+/).map(v => n3(+v)).join(' '); if (S['draw:marker-start-path']) a.as = 'tri'; if (S['draw:marker-end-path']) a.ae = 'tri'; return a;
  }
  const fxOf = S => S['draw:shadow'] === 'visible' ? [{ t: 'shadow', dx: n3(num(S['draw:shadow-offset-x'])), dy: n3(num(S['draw:shadow-offset-y'])), blur: 4, color: col(S['draw:shadow-color']) || '#000000', alpha: Math.round(num(S['draw:shadow-opacity'], .65) * 100) }] : [];
  const matOf = q => q['fh:a'] !== undefined ? [q['fh:a'], q['fh:b'], q['fh:c'], q['fh:d'], q['fh:ox'], q['fh:oy']] : mT(num(q['svg:x']), num(q['svg:y']));

  /* Text: ein Objekt mit Formatierung je Zeichen und Absatz */
  const TB = { right: 'r', center: 'c', char: 'd' };
  function runOf(f) { const size = num(f['fo:font-size'], 12), nm = f['fo:font-name'] || '', F = fhFont(nm, f['fo:font-weight'] === 'bold', f['fo:font-style'] === 'italic'), sh = parseFloat(f['style:text-position']) || 0; if (!F.own && nm) note.fonts.set(nm, F.font); return { font: F.font, style: F.style, size, track: Math.round(num(f['fo:letter-spacing']) / size * 1000), hs: Math.round(num(f['style:text-scale'], 1) * 100), shift: sh / 100 * size, color: col(f['fo:color']) || '#000000', ul: !!f['style:text-underline-type'] && f['style:text-underline-type'] !== 'none', so: !!f['style:text-line-through-type'] && f['style:text-line-through-type'] !== 'none', fhf: nm && !F.own ? nm : '' }; }
  function paraOf(p, size) { const lh = p['fo:line-height'], tabs = Array.isArray(p['style:tab-stops']) ? p['style:tab-stops'].map(t => ({ p: num(t['style:position']), t: TB[t['style:type']] || 'l' })).filter(t => t.p > 0) : []; return { lead: +(typeof lh === 'number' && lh > 0 ? lh > 4 ? lh / size : lh * 1.2 : 1.2).toFixed(3), align: { center: 'c', end: 'r', right: 'r', justify: 'j' }[p['fo:text-align']] || 'l', ind: num(p['fo:text-indent']), ml: num(p['fo:margin-left']), mr: num(p['fo:margin-right']), sb: num(p['fo:margin-top']), sa: num(p['fo:margin-bottom']), tabs }; }
  function textData(paras, path) {
    let txt = '', lastF = paras.find(p => p.runs.length)?.runs[0].f || {}; const R = [], PP = []; paras.forEach((p, i) => { let size = 0; for (const r of p.runs) { const o = runOf(r.f); lastF = r.f; if (r.t.trim()) size = Math.max(size, o.size); R.push({ a: txt.length, b: txt.length + r.t.length, o }); txt += r.t; } if (!p.runs.length && p.f) lastF = p.f; PP.push({ n: p.runs.reduce((n, r) => n + r.t.length, 0), o: paraOf(p.p, size || num(lastF['fo:font-size'], 12)) }); if (i < paras.length - 1) { R.push({ a: txt.length, b: txt.length + 1, o: runOf(lastF) }); txt += path ? ' ' : '\n'; } });
    if (!txt.trim()) return null; const most = L => { const m = new Map(); for (const [k, n] of L) m.set(k, (m.get(k) || 0) + n); return JSON.parse([...m].sort((a, b) => b[1] - a[1])[0][0]); }, base = most(R.map(r => [JSON.stringify(r.o), r.b - r.a])), pb = most(PP.map(p => [JSON.stringify(p.o), p.n + .01]));
    const diff = (o, b) => Object.fromEntries(Object.entries(o).filter(([k, v]) => JSON.stringify(v) !== JSON.stringify(b[k]))), strip = o => Object.fromEntries(Object.entries(o).filter(([k, v]) => k === 'hs' || k === 'track' || k === 'align' || (Array.isArray(v) ? v.length : v))), { color, fhf, ...b0 } = base, d = { text: txt, ...strip(b0), ...strip(pb), ...(fhf ? { fhfont: fhf } : {}) };
    d.runs = null; d.paras = null; const T = { text: txt }; putSpans(T, R.map(r => ({ a: r.a, b: r.b, o: diff(r.o, base) }))); if (T.runs) d.runs = T.runs; else delete d.runs; const L = PP.map(p => { const q = diff(p.o, pb); return Object.keys(q).length ? q : 0; }); if (!path && L.some(Boolean)) d.paras = L; else delete d.paras; return { d, color, plain: !T.runs && !d.paras };
  }
  /* Rahmen eines Textobjekts: Spalten in einem Rahmen, Zeilen als weitere Rahmen */
  function framesOf(T) { const c = T.cols || 1, r = T.rows || 1; if (c * r < 2) return [{ w: Math.max(1, T.w), m: T.m }]; const cw = (T.w - (c - 1) * T.cs) / c, rh = (T.h - (r - 1) * T.rs) / r, L = []; if (r < 2 || T.rf) for (let i = 0; i < r; i++) L.push({ w: T.w, h: rh, ...(c > 1 ? { cols: c, gut: T.cs } : {}), m: mul(T.m, mT(0, i * (rh + T.rs))) }); else for (let k = 0; k < c; k++) for (let i = 0; i < r; i++) L.push({ w: cw, h: rh, m: mul(T.m, mT(k * (cw + T.cs), i * (rh + T.rs))) }); return L; }
  const strings = new Map();
  function buildText(paras, geoms, one) {
    const q = textData(paras, geoms[0].path); if (!q) return []; const size = q.d.size, h = mk('text', { ...q.d, ...geoms[0] }, [solid(q.color)]); if (h.w) h.w = Math.max(size, h.w); const F = [h, ...geoms.slice(1).map(g => mk('text', { text: '', font: h.font, style: h.style, size, lead: h.lead, track: 0, align: 'l', hs: 100, ...g }, clone(h.attrs)))];
    if (F.length > 1) { h.chain = F.slice(1).map(f => f.id); F.slice(1).forEach(f => f.link = h.id); } if (h.w) note.texts.push({ it: h, F, rows: q.plain && one && one.h ? Math.max(1, Math.round(one.h / size / h.lead)) : 0, h: one?.h || 0 }); return F;
  }
  function textItems(T) {
    const L = buildText(T.paras, T.path ? [{ path: T.path, m: mT(0, 0) }] : T.base ? [{ m: T.m }] : framesOf(T), T.cols * T.rows > 1 ? null : T); if (T.sid && !T.path && !T.base) (strings.get(T.sid) || strings.set(T.sid, []).get(T.sid)).push({ T, L }); return L;
  }
  /* FreeHand verteilt einen Text über mehrere Rahmen: Stücke mit derselben Textnummer wieder zusammensetzen */
  function joinStrings() {
    for (const L of strings.values()) { if (L.length < 2 || new Set(L.map(q => q.T.beg)).size < L.length) continue; L.sort((a, b) => a.T.beg - b.T.beg); const paras = []; for (const { T } of L) for (const p of T.paras) { const l = paras[paras.length - 1]; if (l && l.p['fh:para'] === p.p['fh:para']) l.runs.push(...p.runs); else paras.push({ ...p, runs: [...p.runs] }); }
      const old = L.flatMap(q => q.L), G = L.flatMap(q => framesOf(q.T).map(g => ({ h: q.T.h, ...g }))); if (old.length !== G.length) continue; note.texts = note.texts.filter(t => !old.includes(t.it)); const N = buildText(paras, G, null); N.forEach((n, i) => { const id = old[i].id; for (const k of Object.keys(old[i])) delete old[i][k]; Object.assign(old[i], n, { id }); }); if (!N.length) continue; old[0].chain = old.slice(1).map(o => o.id); old.slice(1).forEach(o => o.link = old[0].id); const t = note.texts[note.texts.length - 1]; t.it = old[0]; t.F = old; }
  }
  let left = 0, from = 0; if (cdr) D.pages = [];
  function run(list) {
    if (!list) return []; const root = [], stack = [root]; let S = {}, tp = null, T = null, para = null, spf = {};
    const put = it => { if (it) stack[stack.length - 1].push(it); }, open = () => { stack.push([]); }, shut = () => { const g = stack.pop(); if (g.length === 1) put(g[0]); else if (g.length) put(mk('group', { items: g }, [])); };
    for (const [c, q] of list) switch (c) {
      case 'startLayer': if (cdr) { open(); break; } stack.push([]); stack.meta = q; break;
      case 'endLayer': if (cdr) { shut(); break; } { const its = stack.pop(), m = stack.meta || {}, v = +m['fh:visibility'], nm = { Foreground: spT('Vordergrund'), Background: spT('Hintergrund'), Guides: spT('Hilfslinien') }[m['fh:name']] || m['fh:name'] || 'Ebene ' + (D.layers.length + 1); if (!its.length && v !== 3) break; const l = mkLayer(nm, ['#2f7de1', '#e23b2e', '#5aa84f', '#7b4fb5', '#f28c1e', '#1c8c8a'][D.layers.length % 6]); l.items = its; l.vis = !!(v & 1); l.print = !!(v & 2) && !(v & 8); if (!l.vis || !l.print) note.hidden++; D.layers.push(l); break; }
      case 'endPage': if (list === calls && cdr) { while (stack.length > 1) shut(); if (left) root.slice(from).forEach(i => xf(i, mT(left, 0))); left += D.pages[D.pages.length - 1].w + 40; } break;
      case 'openGroup': open(); stack[stack.length - 1].bl = +q?.['fh:blend-steps'] ? q : 0; break; case 'closeGroup': if (stack.length > 1) { const g = stack[stack.length - 1], n = +g.bl?.['fh:blend-originals']; if (n > 1 && g.length >= n) { /* Überblendung: erst die Originale, danach dieselben Formen mit zueinander passenden Punkten */ stack.pop(); const pair = n === 2 && g.length === 4; put(mk('blend', { items: pair ? g.slice(2) : g.slice(0, n), steps: +g.bl['fh:blend-steps'], ...(pair ? { raw: 1 } : {}) }, [])); } else shut(); } break;
      case 'setStyle': S = q; break;
      case 'drawPath': {
        const subs = subsOf(q['svg:d']); if (!subs.length) break;
        if (S['draw:fill'] === 'bitmap' && S['librevenge:mime-type'] === 'application/x-freihand' && S['style:repeat'] !== 'repeat') { /* Inhalt in einer Form */ const its = run(nested(S['draw:fill-image'])); if (its.length) { its.forEach(i => xf(i, mT(num(S['fh:x']), num(S['fh:y'])))); put(mk('group', { items: its, clip: mkPath(subs.map(s => ({ ...s, closed: true })), [], { fr: 'evenodd' }) }, [])); } break; }
        const at = [fillOf(S, subs), strokeOf(S)].filter(Boolean); put(mkPath(subs, at, { fr: S['svg:fill-rule'] === 'evenodd' ? 'evenodd' : 'nonzero', fx: fxOf(S) })); break;
      }
      case 'drawGraphicObject': {
        const mt = q['librevenge:mime-type'], w = num(q['fh:width'] ?? q['svg:width']), h = num(q['fh:height'] ?? q['svg:height']), m = matOf(q); let src = null; try { if (mt === 'image/tiff') src = tiffUrl(b64buf(q['office:binary-data'])); else if (/^image\/(png|jpeg|bmp)$/.test(mt)) src = `data:${mt};base64,${q['office:binary-data']}`; } catch (e) { console.error(e); }
        const st = strokeOf(S); if (src) { const id = uid(); A[id] = src; put(mk('image', { asset: id, w, h, m }, st ? [st] : [])); } else { note.images++; put(mk('rect', { w, h, r: [0, 0, 0, 0], m }, [solid('#d9d9dd'), stroke('#7a7a80', .75, { dash: '4 3' })], { name: 'Nicht lesbares Bild' })); } break;
      }
      case 'defineParagraphStyle': if (q?.['svg:d']) tp = subsOf(q['svg:d'])[0] || null; break;
      case 'startTextObject': T = { m: matOf(q), w: num(q['fh:width'] ?? q['svg:width']), h: num(q['fh:height'] ?? q['svg:height']), base: !!q['fh:baseline'], sid: +q['fh:string-id'] || 0, beg: +q['fh:begin'] || 0, cols: +q['fh:cols'] || 1, rows: +q['fh:rows'] || 1, cs: num(q['fh:col-sep']), rs: num(q['fh:row-sep']), rf: +q['fh:rows-first'] || 0, paras: [], path: tp }; tp = null; break;
      case 'openParagraph': para = { p: q || {}, runs: [] }; T?.paras.push(para); break;
      case 'openSpan': spf = q || {}; if (para) para.f = spf; break; case 'insertText': para?.runs.push({ t: q, f: spf }); break; case 'insertTab': para?.runs.push({ t: '\t', f: spf }); break; case 'insertSpace': para?.runs.push({ t: ' ', f: spf }); break; case 'insertLineBreak': para?.runs.push({ t: '\n', f: spf }); break;
      case 'endTextObject': if (T) textItems(T).forEach(put); T = null; break;
      case 'startPage': if (list === calls && cdr) { const w = num(q['svg:width'], 595.28), h = num(q['svg:height'], 841.89); D.pages.push(mkPage(left, 0, w, h, 'Seite ' + (D.pages.length + 1))); from = root.length; break; } if (list === calls) { const pg = (q['fh:pages'] || '').split(';').filter(Boolean).map(s => s.split(',').map(Number)).filter((p, i, L) => L.findIndex(r => r.join() === p.join()) === i).sort((a, b) => Math.abs(a[1] - b[1]) > 20 ? a[1] - b[1] : a[0] - b[0]), w = num(q['svg:width'], 595.28), h = num(q['svg:height'], 841.89); D.pages = (pg.length ? pg : [[0, 0, w > 5 ? w : 595.28, h > 5 ? h : 841.89]]).map((p, i) => mkPage(p[0], p[1], p[2], p[3], 'Seite ' + (i + 1))); } break;
    }
    while (stack.length > 1) shut(); return root;
  }
  const rest = run(calls); joinStrings(); if (rest.length || !D.layers.length) D.layers.push(Object.assign(mkLayer(spT(cdr ? 'Ebene 1' : 'Vordergrund'), '#2f7de1'), { items: rest })); if (!D.pages.length) D.pages = [mkPage(0, 0, 595.28, 841.89, 'Seite 1')];
  const used = [...names.keys()]; if (used.length) D.swatches = used.slice(0, 80).map(c => ({ name: names.get(c), c })); for (const c of ['#ffffff', '#000000']) if (!D.swatches.some(s => s.c === c)) D.swatches.push({ name: c, c });
  if (!Object.keys(D.cmyk).length) delete D.cmyk; return { doc: D, assets: A, note, count: D.layers.reduce((n, l) => n + l.items.length, 0) };
}
const textAsc = it => { const f = FONTS[it.font]?.[it.style]?.font; return f ? f.ascender / f.unitsPerEm * it.size : it.size * .8; };
/* BMP überall in PNG wandeln, damit jeder Export damit umgehen kann */
async function bmpToPng(A) { for (const k in A) if (/^data:image\/bmp/.test(A[k])) try { const im = new Image(); im.src = A[k]; await im.decode(); const c = document.createElement('canvas'); c.width = im.naturalWidth; c.height = im.naturalHeight; c.getContext('2d').drawImage(im, 0, 0); A[k] = c.toDataURL('image/png'); } catch (e) { console.error(e); } }
async function openFh(file, cdr, into) {
  ladeSag(`${cdr ? 'CorelDRAW' : 'FreeHand'}-Datei wird gelesen …`); const buf = await readAs(file, 'ArrayBuffer'); await lade('Aufbau der Datei wird gelesen', .15); const raw = await parseRv(cdr ? 'cdr' : 'fh', buf); await lade('Objekte werden übersetzt', .5);
  const r = fhToDoc(raw, file.name.replace(/\.(fh\d*|cdr|cdt|cmx)$/i, ''), cdr); await lade('Bilder werden umgerechnet', .7); await bmpToPng(r.assets); await lade('Schriften werden geladen', .85); await Promise.all(r.doc.layers.flatMap(l => [...walk(l.items)]).filter(w => w.it.type === 'text').map(w => loadFonts(w.it)));
  /* FreeHand setzt die erste Grundlinie 0,8 Geviert unter die Rahmenkante. Läuft eine Ersatzschrift breiter und bricht dadurch
     öfter um als im Original, wird sie schmaler gestellt. */
  for (const { it, F, rows, h } of r.note.texts) {
    const G = () => F.map(f => ({ w: f.w, h: f.h, cols: f.cols, gut: f.gut, obs: [] })), own = it.fhfont || it.runs?.some(q => q.fhf), wide = () => { const L = layoutText(it, G()); return rows ? L.lines.length > rows : F.length > 1 || it.h ? L.over : h && L.box.h > h * 1.03; }; let n = 20; if (own) while (n-- && wide()) for (const o of [it, ...(it.runs || [])]) if (o === it || o.hs) o.hs -= 2;
    layoutText(it, G()).frames.forEach((R, i) => { const l = R.lines[0]; if (l) F[i].m = mul(F[i].m, mT(0, .8 * Math.max(...l.gl.map(g => g.s.size), l.gl.length ? 0 : it.size) - l.y)); });
  }
  await lade('Zeichnung wird aufgebaut', .94); const X = into && await placeDoc(r.doc, r.assets, into, r.doc.name); if (into && !X) return; if (!into) { loadDoc({ doc: r.doc, assets: r.assets }); ui.layer = Math.max(0, doc.layers.findLastIndex ? doc.layers.findLastIndex(l => l.items.length) : 0); refresh(); }
  const n = r.note, L = X || []; if (!r.count) L.push('In der Datei wurden keine sichtbaren Objekte gefunden.'); if (n.fonts.size) L.push(fontNote(n.fonts)); if (n.images) L.push(`${n.images === 1 ? 'Ein eingebettetes Bild (EPS oder PICT) lässt' : n.images + ' eingebettete Bilder (EPS oder PICT) lassen'} sich nicht anzeigen und ${n.images === 1 ? 'ist' : 'sind'} durch graue Flächen ersetzt.`); if (n.hidden && !into) L.push('Ausgeblendete oder nicht druckende Ebenen wurden als solche übernommen.');
  if (L.length) await report(`${cdr ? 'CorelDRAW' : 'FreeHand'}-Datei ${into ? 'importiert' : 'geöffnet'}`, L); else toast(into ? `„${r.doc.name}“ importiert` : opened());
}
