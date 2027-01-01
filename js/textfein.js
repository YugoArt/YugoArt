'use strict';
/* Feinsatz: OpenType-Funktionen, variable Schriften, hoch- und tiefgestellt, einzeln bewegte Zeichen, Listen,
   Schrift von rechts nach links (Arabisch, Hebräisch) und senkrechter Text. Das Formen der Zeichen rechnet HarfBuzz (lib/harfbuzz.js), es wird erst geladen, wenn ein Text es braucht.
   Zeichenwerte: sp 1 hoch, -1 tief · ot 'smcp,onum' · vx {wght: 650} · gid Nummer einer Glyphe · tt [dx, dy, Grad, Größe %], Verschiebung in Geviert
   Absatzwerte: li Aufzählungszeichen oder '1.' · lw Breite davor · ls erste Nummer · dir 'l' oder 'r'. Ganzer Text: vert 'u' Buchstaben übereinander, 'a' Zeilen gedreht */
const HB = { m: null, p: null, bidi: null }, KOMPLEX = /[\u0590-\u08ff\u0900-\u0dff\u0e80-\u109f\u1780-\u17ff\ufb1d-\ufdff\ufe70-\ufefc]/, RECHTS = /[\u0590-\u08ff\ufb1d-\ufdff\ufe70-\ufefc]/, CJK = /[\u1100-\u11ff\u2e80-\ua4cf\uac00-\ud7af\uf900-\ufaff\ufe30-\ufe4f\uff00-\uffef]/;
function hbLoad() {
  return HB.p ||= (async () => {
    if (!window.LIBHB) await new Promise((ok, no) => { const s = document.createElement('script'), t = window.LIBTEXT?.harfbuzz; if (t) s.textContent = t; else { s.src = 'lib/harfbuzz.js'; s.onload = ok; s.onerror = () => no(new Error('Der Feinsatz konnte nicht geladen werden')); } document.head.append(s); if (t) ok(); });
    HB.m = await window.LIBHB.create(); HB.bidi = window.LIBHB.bidi(); fontEpoch++; onFont();
  })().catch(e => { console.error(e); HB.p = null; });
}
const feinKeys = ['ot', 'vx', 'gid', 'tt'], hatFein = it => [it, ...(it.runs || [])].some(o => feinKeys.some(k => o[k])), hatRechts = it => RECHTS.test(it.text || '') || it.dir === 'r' || !!it.paras?.some(p => p && p.dir === 'r');
/* Text, den andere Programme nicht als einfachen Text nachbauen können */
const istFein = it => it.type === 'text' && (hatFein(it) || hatRechts(it) || KOMPLEX.test(it.text || '') || !!it.vert || [it, ...(it.runs || [])].some(o => o.sp) || [it, ...(it.paras || [])].some(o => o && o.li));
const feinLoad = it => { const L = []; if ([it, ...(it.runs || [])].some(o => o.ot || o.vx) || hatRechts(it) || KOMPLEX.test(it.text || '')) L.push(hbLoad()); for (const [f, r] of ERSATZ) if (r.test(it.text || '')) L.push(loadFont(f, 'Regular'), loadFont(f, 'Bold')); return Promise.all(L); };
const ERSATZ = [['Noto Sans Hebrew', /[\u0590-\u05ff\ufb1d-\ufb4f]/], ['Noto Sans Arabic', /[\u0600-\u06ff\u0750-\u077f\u08a0-\u08ff\ufb50-\ufdff\ufe70-\ufefc]/]];

/* ---------- Schriftdatei für HarfBuzz ---------- */
function toSfnt(buf) {
  const d = new DataView(buf), tag = d.getUint32(0); if (tag !== 0x774f4646) return buf; const n = d.getUint16(12), T = []; let len = 12 + 16 * n; for (let i = 0; i < n; i++) { const o = 44 + 20 * i, c = d.getUint32(o + 8), l = d.getUint32(o + 12), raw = new Uint8Array(buf, d.getUint32(o + 4), c); T.push({ tag: d.getUint32(o), sum: d.getUint32(o + 16), l, b: c < l ? pako.inflate(raw) : raw, at: len }); len += l + 3 & ~3; }
  const r = new Uint8Array(len), v = new DataView(r.buffer); v.setUint32(0, d.getUint32(4)); v.setUint16(4, n); T.forEach((t, i) => { const o = 12 + 16 * i; v.setUint32(o, t.tag); v.setUint32(o + 4, t.sum); v.setUint32(o + 8, t.at); v.setUint32(o + 12, t.l); r.set(t.b, t.at); }); return r.buffer;
}
/* Aus einer Sammlung (.ttc) die Schrift mit dem passenden PostScript-Namen holen */
function ttcPick(buf, ps) {
  const d = new DataView(buf); if (d.getUint32(0) !== 0x74746366) return buf; let best = null;
  for (let i = 0; i < d.getUint32(8); i++) { const at = d.getUint32(12 + 4 * i), n = d.getUint16(at + 4), T = []; let len = 12 + 16 * n; for (let k = 0; k < n; k++) { const o = at + 12 + 16 * k, l = d.getUint32(o + 12); T.push([d.getUint32(o), d.getUint32(o + 4), d.getUint32(o + 8), l, len]); len += l + 3 & ~3; } const r = new Uint8Array(len), v = new DataView(r.buffer); r.set(new Uint8Array(buf, at, 12)); T.forEach(([t, s, f, l, to], k) => { const o = 12 + 16 * k; v.setUint32(o, t); v.setUint32(o + 4, s); v.setUint32(o + 8, to); v.setUint32(o + 12, l); r.set(new Uint8Array(buf, f, l), to); }); best ||= r.buffer; if (!ps) return best; try { const nm = opentype.parse(r.buffer).names, q = nm.postScriptName || nm.macintosh?.postScriptName; if (q && Object.values(q).includes(ps)) return r.buffer; } catch { } } return best;
}
function hbFont(e, vx) {
  if (!HB.m || !e?.buf) return null; const M = e.hb ||= new Map(), k = vx ? JSON.stringify(vx) : ''; let f = M.get(k); if (f) return f; e.face ||= HB.m.createFace(HB.m.createBlob(toSfnt(e.buf)), 0); f = { h: HB.m.createFont(e.face) }; const u = e.face.upem; f.u = u; f.h.setScale(u, u); if (vx) f.h.setVariations(vx);
  f.glyph = g => ({ index: g, getPath: () => ({ commands: f.h.glyphToJson(g).map(({ type, values: v }) => { const z = v.map((q, i) => (i % 2 ? -q : q) * 1000 / u), c = { type }; if (type === 'C') [c.x1, c.y1, c.x2, c.y2, c.x, c.y] = z; else if (type === 'Q') [c.x1, c.y1, c.x, c.y] = z; else if (type !== 'Z') [c.x, c.y] = z; return c; }) }) });
  if (M.size > 60) { const [o, q] = [...M].find(r => r[0]) || []; if (q) { q.h.destroy(); M.delete(o); } } M.set(k, f); return f;
}
const axesOf = e => e?.font?.tables?.fvar?.axes || [];
function feinSubs(s, g) { const f = s.vx && hbFont(s.e, s.vx); return f ? glyphSubs(f, f.glyph(g)) : glyphSubs(s.f, s.f.glyphs.get(g)); }
function otString(s, komplex) { const on = (s.ot || '').split(',').filter(Boolean); return [...on.filter(k => k !== 'frac'), ...(komplex ? [] : ['liga', 'clig', 'calt'].filter(k => !on.includes(k) && !(k === 'clig' && on.includes('liga'))).map(k => '-' + k))].join(','); }
function shapeStr(s, str, rtl, more = '') {
  /* Brüche nur dort, wo wirklich Zahl/Zahl steht */ if (/\bfrac\b/.test(s.ot || '')) for (const m of str.matchAll(/\d+[\/\u2044]\d+/g)) more += `${more ? ',' : ''}frac[${m.index}:${m.index + m[0].length}]=1`;
  const f = hbFont(s.e, s.vx); if (!f) return null; const b = HB.m.createBuffer(); b.addText(str); b.guessSegmentProperties(); b.setDirection(rtl ? 'rtl' : 'ltr'); HB.m.shape(f.h, b, [otString(s, KOMPLEX.test(str)), s.tr && !KOMPLEX.test(str) ? '-liga,-clig,-dlig' : '', more].filter(Boolean).join(',')); const r = b.json(); b.destroy(); return r;
}
/* Ein kurzer Text für sich, etwa eine Nummer: Glyphen mit Lage und Breite */
function feinText(s, str, rtl) {
  const R = shapeStr(s, str, rtl), L = []; let x = 0; if (!R) { for (const c of str) { const g = s.f.charToGlyph(c); L.push({ g: g.index, x, y: 0 }); x += g.advanceWidth * s.k * s.x; } return { L, w: x }; } for (const q of R) { L.push({ g: q.g, x: x + q.dx * s.k * s.x, y: q.dy * s.k }); x += q.ax * s.k * s.x; } return { L, w: x };
}

/* ---------- Zeichen formen ---------- */
/* G: alle Zeichen des Textes. Setzt sh (Glyphen mit Lage), adv, lv (Ebene der Schreibrichtung). Antwort: null oder Angaben zur Richtung je Absatz */
function feinsatz(it, G, txt, styles) {
  const rechts = hatRechts(it), komplex = rechts || KOMPLEX.test(txt), fein = styles.some(q => feinKeys.some(k => q.s[k])); if (!rechts && !komplex && !fein && !it._v) return null;
  if (komplex) { const alt = new Map(); for (const g of G) { if (!g.g || !KOMPLEX.test(g.ch) || g.s.f.charToGlyphIndex(g.ch)) continue; const q = ERSATZ.find(r => r[1].test(g.ch)); if (!q) continue; const st = /Bold/.test(g.s.style) ? 'Bold' : 'Regular', e = pick(q[0], st), k = g.s; if (!e.font) { loadFont(q[0], st); continue; } let m = alt.get(k); if (!m) alt.set(k, m = {}); const s = m[q[0]] ||= { ...k, e, f: e.font, k: k.size / e.font.unitsPerEm, font: q[0], style: st, vx: undefined, asc: e.font.ascender * k.size / e.font.unitsPerEm, desc: -e.font.descender * k.size / e.font.unitsPerEm }; g.s = s; g.g = e.font.charToGlyph(g.ch); g.adv = g.g.advanceWidth * s.k * s.x; } }
  if (!HB.m && (komplex || rechts || styles.some(q => q.s.ot || q.s.vx))) hbLoad();
  let info = null; if (rechts && HB.bidi) { info = { rt: [] }; let a = 0, pi = 0; for (let i = 0; i <= G.length; i++) if (i === G.length || G[i].ch === '\n') { const D = paraProps(it, pi).dir, str = G.slice(a, i).map(g => g.ch).join(''), lv = HB.bidi.getEmbeddingLevels(str, D === 'r' ? 'rtl' : D === 'l' ? 'ltr' : 'auto'); let o = 0; for (let j = a; j < i; j++) { G[j].lv = lv.levels[o]; o += G[j].ch.length; } info.rt.push((lv.paragraphs[0]?.level ?? (D === 'r' ? 1 : 0)) & 1); a = i + 1; pi++; } }
  for (let a = 0; a < G.length;) {
    const s = G[a].s, lv = G[a].lv || 0; if (!G[a].g) { a++; continue; }
    if (s.gid) { const g = s.f.glyphs.get(s.gid); if (g) { const w = s.vx ? shapeAdv(s, s.gid) : g.advanceWidth; G[a].sh = [{ g: s.gid, x: 0, y: 0 }]; G[a].adv = w * s.k * s.x; } a++; continue; }
    let b = a + 1; while (b < G.length && G[b].s === s && (G[b].g || G[b].ch === '\u00ad') && (G[b].lv || 0) === lv) b++; const str = G.slice(a, b).map(g => g.ch).join('');
    if (s.ot || s.vx || KOMPLEX.test(str) || lv & 1) { const R = shapeStr(s, str, lv & 1, it._v && CJK.test(str) ? 'vert' : ''); if (R) { const at = []; for (let j = a; j < b; j++) for (let k = 0; k < G[j].ch.length; k++) at.push(j); const C = new Map(); for (const q of R) { const j = at[q.cl]; if (!C.has(j)) C.set(j, []); C.get(j).push(q); } const K = [...C.keys()].sort((x, y) => x - y); for (let j = a; j < b; j++) { G[j].sh = []; G[j].adv = 0; } K.forEach((j, n) => { const e = n + 1 < K.length ? K[n + 1] : b, own = []; for (let q = j; q < e; q++) if (!/\p{M}|\u00ad/u.test(G[q].ch)) own.push(q); if (!own.length) own.push(j); let x = 0; const sh = C.get(j).map(q => { const o = { g: q.g, x: x + q.dx * s.k * s.x, y: q.dy * s.k }; x += q.ax * s.k * s.x; return o; }); for (const q of own) G[q].adv = x / own.length; G[lv & 1 ? own[own.length - 1] : own[0]].sh = sh; }); } }
    a = b;
  }
  for (const g of G) if (g.g) { if (g.s.tt) g.adv *= (g.s.tt[3] || 100) / 100; if (it._v && (it._v === 'u' || CJK.test(g.ch))) { g.sh ||= [{ g: g.g.index, x: 0, y: 0 }]; g.up = 1; g.hadv = g.adv; g.adv = g.ch === ' ' ? g.s.size * .5 : g.s.size; } }
  return info;
}
function shapeAdv(s, gid) { const f = hbFont(s.e, s.vx), g = s.f.glyphs.get(gid); if (!f) return g.advanceWidth; if (f.adv?.has(gid)) return f.adv.get(gid); const u = g.unicode, r = u ? shapeStr({ ...s, ot: '' }, String.fromCodePoint(u), 0)?.[0]?.ax : undefined, w = r ?? g.advanceWidth; (f.adv ||= new Map()).set(gid, w); return w; }
/* Zeichen a bis b in der Reihenfolge von links nach rechts (Regel L2), zwischen Tabulatoren je für sich */
function visOrder(G, a, b) {
  const O = []; for (let i = a; i <= b; i++) if (i === b || G[i].ch === '\t') { let s = O.length ? O[O.length - 1] + 1 : a; s = a; for (let k = i - 1; k >= a; k--) if (G[k].ch === '\t') { s = k + 1; break; } const q = []; for (let k = s; k < i; k++) q.push(k); let hi = 0, lo = 99; for (const k of q) { const l = G[k].lv || 0; hi = Math.max(hi, l); if (l & 1) lo = Math.min(lo, l); } for (let l = hi; l >= lo; l--) for (let k = 0; k < q.length; k++) if ((G[q[k]].lv || 0) >= l) { let e = k; while (e < q.length && (G[q[e]].lv || 0) >= l) e++; q.splice(k, e - k, ...q.slice(k, e).reverse()); k = e; } O.push(...q); if (i < b) O.push(i); } return O;
}
/* Einzeln bewegte Zeichen (Touch Type) und aufrechte Zeichen im senkrechten Text, in Koordinaten ab Zeichenanfang */
const ttM = g => { const [x, y, r, z] = g.s.tt, k = (z || 100) / 100, w = g.hadv ?? g.adv; return mul(mT(x * g.s.size, y * g.s.size), mul(mR(r || 0, w / 2, -.35 * g.s.size * k), [k, 0, 0, k, 0, 0])); }, upM = g => [0, -1, 1, 0, .85 * g.s.size, -.35 * g.s.size + g.hadv / 2];

/* ---------- Listen und Absatzrichtung ---------- */
const LISTEN = { '': 'keine', '•': '• Punkt', '–': '– Strich', '▪': '▪ Quadrat', '→': '→ Pfeil', '✓': '✓ Haken', '1.': '1. 2. 3.', '1)': '1) 2) 3)', '01': '01 02 03', 'a.': 'a. b. c.', 'a)': 'a) b) c)', 'A.': 'A. B. C.', 'i.': 'i. ii. iii.', 'I.': 'I. II. III.' };
const roman = n => { let r = ''; for (const [v, s] of [[1000, 'M'], [900, 'CM'], [500, 'D'], [400, 'CD'], [100, 'C'], [90, 'XC'], [50, 'L'], [40, 'XL'], [10, 'X'], [9, 'IX'], [5, 'V'], [4, 'IV'], [1, 'I']]) while (n >= v) { r += s; n -= v; } return r; }, abc = n => { let r = ''; while (n > 0) { n--; r = String.fromCharCode(97 + n % 26) + r; n = Math.floor(n / 26); } return r; };
function liText(it, pi, li) {
  if (!/^(0?1|[aAiI])/.test(li)) return li; const me = paraProps(it, pi); let n = 0, st = me.ls; for (let k = pi - 1; k >= 0 && st === undefined; k--) { const q = paraProps(it, k); if (!q.li) break; if ((q.ml || 0) > (me.ml || 0) + .01) continue; if (q.li !== li || Math.abs((q.ml || 0) - (me.ml || 0)) > .01) break; n++; st = q.ls; } n += st ?? 1; const end = li.replace(/^(0?1|[aAiI])/, ''), c = li.startsWith('01') ? '0' : li[0];
  return (n < 1 ? String(n) : c === '0' ? String(n).padStart(2, '0') : c === '1' ? n : c === 'a' ? abc(n) : c === 'A' ? abc(n).toUpperCase() : c === 'i' ? roman(n).toLowerCase() : roman(n)) + end;
}
const liWidth = (P, s) => P.lw || s.lh * 1.5, feinPara = (it, i, info) => ({ ...paraProps(it, i), rt: info?.rt[i] || 0 });

/* ---------- Senkrechter Text ---------- */
/* Gesetzt wird waagerecht in einem gedrehten Rahmen, danach dreht VM alles um 90 Grad: Zeilen laufen nach unten, die nächste steht links davon */
function layoutVert(it, frames) {
  const F = (frames || [{ w: it.w, h: it.h, area: it.area, cols: it.cols, gut: it.gut, obs: [] }]).map(f => { const W0 = f.area ? 0 : f.w || 0, vm = [0, 1, -1, 0, W0, 0], iv = inv(vm); return { vm, f: { ...f, w: f.w ? f.h || f.w : f.w, h: f.w, area: f.area && tfSubs(iv, f.area), obs: (f.obs || []).map(p => p.map(a => ap(iv, a.x, a.y))) } }; }), r = layoutText({ ...it, _v: it.vert, w: F[0].f.w, h: F[0].f.h, area: F[0].f.area }, F.map(q => q.f));
  const fr = r.frames.map((R, i) => { const vm = F[i].vm, b = R.box, parts = R.parts.map(p => ({ ...p, subs: tfSubs(vm, p.subs) })); for (const l of R.lines) l.vm = vm; return { ...R, parts, subs: parts.flatMap(p => p.subs), box: b && subsBounds(tfSubs(vm, rectSubs(b.w, b.h, [0, 0, 0, 0]).map(s => ({ ...s, pts: s.pts.map(p => ({ ...p, x: p.x + b.x, y: p.y + b.y })) })))) }; }); return { ...fr[0], over: r.over, rest: r.rest, frames: fr, all: r.all };
}
