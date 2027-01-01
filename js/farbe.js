'use strict';
/* Farbprofile (ICC) und Schmuckfarben.
   Farben sind im Dokument Hexwerte. doc.cmyk merkt sich feste Druckwerte, doc.spots die Rezepte mit Schmuckfarben:
   {'#e30613': {c: [0, 0, 0, 0], s: {'HKS 13': 1}}}. doc.inks beschreibt die Schmuckfarben: {n: Name, c: CMYK-Ersatz, h: Bildschirmfarbe}. */

/* ---------- ICC-Profil lesen ---------- */
const D50 = [.9642, 1, .8249];
const lab2xyz = ([L, a, b]) => { const y = (L + 16) / 116, f = t => t > 6 / 29 ? t * t * t : (t - 4 / 29) * 108 / 841; return [f(y + a / 500), f(y), f(y - b / 200)]; };
const xyz2lab = v => { const f = t => t > 216 / 24389 ? Math.cbrt(t) : t * 841 / 108 + 4 / 29, [x, y, z] = v.map(f); return [116 * y - 16, 500 * (x - y), 200 * (y - z)]; };
const lin = v => v <= .04045 ? v / 12.92 : ((v + .055) / 1.055) ** 2.4, unlin = v => v <= 0 ? 0 : v >= 1 ? 1 : v <= .0031308 ? v * 12.92 : 1.055 * v ** (1 / 2.4) - .055;
/* sRGB auf D50, X und Z auf den Weißpunkt bezogen */
const rgbXyz = ([r, g, b]) => { r = lin(r / 255); g = lin(g / 255); b = lin(b / 255); return [(.4360747 * r + .3850649 * g + .1430804 * b) / D50[0], .2225045 * r + .7168786 * g + .0606169 * b, (.0139322 * r + .0971045 * g + .7141733 * b) / D50[2]]; };
const xyzRgb = ([x, y, z]) => { x *= D50[0]; z *= D50[2]; return [3.1338561 * x - 1.6168667 * y - .4906146 * z, -.9787684 * x + 1.9161415 * y + .033454 * z, .0719453 * x - .2289914 * y + 1.4052427 * z].map(v => unlin(v) * 255); };
/* Farbwürfel beliebiger Dimension: Zerlegung in Simplizes, also ohne Farbstich auf der Grauachse */
function simplex(t, g, n, m, v, out) {
  let p = 0; const f = [], s = []; for (let i = 0, st = m * g ** (n - 1); i < n; i++, st /= g) { const x = clamp(v[i], 0, 1) * (g - 1), k = Math.min(g - 2, Math.floor(x)); p += k * st; f.push([x - k, st]); } f.sort((a, b) => b[0] - a[0]);
  let w = 1 - f[0][0]; for (let j = 0; j < m; j++) s[j] = t[p + j] * w; for (let i = 0; i < n; i++) { p += f[i][1]; w = f[i][0] - (i + 1 < n ? f[i + 1][0] : 0); if (w) for (let j = 0; j < m; j++) s[j] += t[p + j] * w; } for (let j = 0; j < m; j++) out[j] = s[j]; return out;
}
const curve = (t, v) => { const x = clamp(v, 0, 1) * (t.length - 1), i = Math.min(t.length - 2, Math.floor(x)); return t.length < 2 ? t[0] : t[i] + (t[i + 1] - t[i]) * (x - i); };
function iccLut(D, o, isLabIn) {
  const u8 = i => D.getUint8(o + i), u16 = i => D.getUint16(o + i), u32 = i => D.getUint32(o + i), ty = String.fromCharCode(u8(0), u8(1), u8(2), u8(3)), n = u8(8), m = u8(9);
  if (ty === 'mft1' || ty === 'mft2') {
    const w = ty === 'mft2', g = u8(10), ni = w ? u16(48) : 256, no = w ? u16(50) : 256; let q = w ? 52 : 48; const rd = c => { const r = new Float32Array(c); for (let i = 0; i < c; i++, q += w ? 2 : 1) r[i] = w ? u16(q) / 65535 : u8(q) / 255; return r; };
    const I = Array.from({ length: n }, () => rd(ni)), T = rd(g ** n * m), O = Array.from({ length: m }, () => rd(no)), k = w ? 65280 / 65535 : 1, a = w ? 65280 / 65535 : 1, z = [];
    const enc = L => [L[0] / 100 * k, (L[1] + 128) / 255 * a, (L[2] + 128) / 255 * a], dec = v => [v[0] / k * 100, v[1] / a * 255 - 128, v[2] / a * 255 - 128];
    return v => { v = isLabIn ? enc(v) : v; const r = simplex(T, g, n, m, v.map((x, i) => curve(I[i], x)), z).map((x, j) => curve(O[j], x)); return isLabIn ? r : dec(r); };
  }
  if (ty !== 'mAB ' && ty !== 'mBA ') throw new Error('Dieses Farbprofil hat einen Aufbau, den das Programm nicht lesen kann');
  const off = [12, 16, 20, 24, 28].map(u32), [oB, oM, oMc, oC, oA] = off;
  const curves = (p, c) => { if (!p) return null; const r = []; for (let i = 0; i < c; i++) { const t = String.fromCharCode(u8(p), u8(p + 1), u8(p + 2), u8(p + 3)); if (t === 'curv') { const k = u32(p + 8); if (!k) r.push(x => x); else if (k === 1) { const e = u16(p + 12) / 256; r.push(x => clamp(x, 0, 1) ** e); } else { const a = new Float32Array(k); for (let j = 0; j < k; j++) a[j] = u16(p + 12 + 2 * j) / 65535; r.push(x => curve(a, x)); } p += 12 + 2 * k; } else { const f = u16(p + 8), N = [1, 3, 4, 5, 7][f], a = Array.from({ length: N }, (_, j) => D.getInt32(o + p + 12 + 4 * j) / 65536), [e, A = 1, B = 0, C = 0, d = 0, E = 0, F = 0] = a; r.push([x => x ** e, x => x >= -B / A ? (A * x + B) ** e : 0, x => x >= -B / A ? (A * x + B) ** e + C : C, x => x >= d ? (A * x + B) ** e : C * x, x => x >= d ? (A * x + B) ** e + E : C * x + F][f]); p += 12 + 4 * N; } p = p + 3 & ~3; } return r; };
  const ab = ty === 'mAB ', B = curves(oB, ab ? m : n), M = curves(oMc, 3), A = curves(oA, ab ? n : m), X = oM && Array.from({ length: 12 }, (_, i) => D.getInt32(o + oM + 4 * i) / 65536); let T, G; if (oC) { G = Array.from({ length: n }, (_, i) => u8(oC + i)); if (G.some(g => g !== G[0])) throw new Error('Dieses Farbprofil hat einen Aufbau, den das Programm nicht lesen kann'); const w = u8(oC + 16) === 2, c = G[0] ** n * m; T = new Float32Array(c); for (let i = 0; i < c; i++) T[i] = w ? u16(oC + 20 + 2 * i) / 65535 : u8(oC + 20 + i) / 255; }
  const cv = (c, v) => c ? v.map((x, i) => c[i](x)) : v, mx = v => X ? [0, 1, 2].map(i => X[i * 3] * v[0] + X[i * 3 + 1] * v[1] + X[i * 3 + 2] * v[2] + X[9 + i]) : v, cl = v => T ? simplex(T, G[0], n, m, v, []) : v;
  return v => { if (isLabIn) v = [v[0] / 100, (v[1] + 128) / 255, (v[2] + 128) / 255]; v = ab ? cv(B, mx(cv(M, cl(cv(A, v))))) : cv(A, cl(cv(M, mx(cv(B, v))))); return isLabIn ? v.map(x => clamp(x, 0, 1)) : [v[0] * 100, v[1] * 255 - 128, v[2] * 255 - 128]; };
}
/* Farbmetrisch mit Tiefenkompensation, wie es Adobe-Programme voreinstellen */
function iccOpen(bytes) {
  const D = new DataView(bytes.buffer, bytes.byteOffset, bytes.byteLength), str = (o, n) => String.fromCharCode(...bytes.slice(o, o + n)); if (bytes.length < 200 || str(36, 4) !== 'acsp') throw new Error('Das ist kein Farbprofil'); if (str(16, 4) !== 'CMYK') throw new Error('Für den Druck wird ein CMYK-Profil gebraucht. Dieses Profil ist für ' + str(16, 4).trim() + '.'); if (str(20, 4) !== 'Lab ' || str(12, 4) !== 'prtr') throw new Error('Dieses Farbprofil hat einen Aufbau, den das Programm nicht lesen kann');
  const T = {}; for (let i = 0, n = D.getUint32(128); i < n; i++) T[str(132 + i * 12, 4)] = [D.getUint32(136 + i * 12), D.getUint32(140 + i * 12)]; const t = (a, b) => T[a] || T[b]; if (!t('A2B1', 'A2B0') || !t('B2A1', 'B2A0')) throw new Error('Dem Farbprofil fehlen die Tabellen für den Druck');
  let name = 'Eigenes Profil'; const d = T.desc; if (d) { const ty = str(d[0], 4); name = ty === 'desc' ? str(d[0] + 12, D.getUint32(d[0] + 8) - 1) : (() => { const l = D.getUint32(d[0] + 20), o = D.getUint32(d[0] + 24); let s = ''; for (let i = 0; i < l; i += 2) s += String.fromCharCode(D.getUint16(d[0] + o + i)); return s; })(); }
  const cond = T.targ ? /FOGRA\d+/.exec(str(T.targ[0], Math.min(T.targ[1], 400)))?.[0] : null, a2b = iccLut(D, t('A2B1', 'A2B0')[0], false), b2a = iccLut(D, t('B2A1', 'B2A0')[0], true), blk = iccLut(D, t('B2A0', 'B2A1')[0], true);
  const by = lab2xyz([Math.min(50, a2b(blk([0, 0, 0]))[0]), 0, 0])[1], P = { name: name.replace(/\0/g, '').trim(), cond, bytes, by };
  P.toCmyk = rgb => b2a(xyz2lab(rgbXyz(rgb).map(v => v * (1 - by) + by))).map(v => clamp(v, 0, 1) * 100);
  P.toRgb = c => xyzRgb(lab2xyz(a2b(c.map(v => v / 100))).map(v => (v - by) / (1 - by)));
  P.K = Array.from({ length: 101 }, (_, k) => P.toRgb([0, 0, 0, k])[1]); return P;
}
/* Graue Farben kommen nur ins Schwarz, damit feine Linien und Schrift nicht vierfarbig werden */
function greyK(P, v) { if (v >= 254.5) return 0; if (v <= P.K[100]) return 100; let k = 0; while (k < 100 && P.K[k + 1] > v) k++; return clamp(k + (P.K[k] - v) / (P.K[k] - P.K[k + 1] || 1), 0, 100); }
/* Rechenwürfel für Bilder und für die Bildschirmansicht */
const grid3 = P => P.g3 ||= (() => { const N = 33, t = new Float32Array(N ** 3 * 4); let p = 0; for (let r = 0; r < N; r++) for (let g = 0; g < N; g++) for (let b = 0; b < N; b++) for (const v of P.toCmyk([r, g, b].map(q => q * 255 / 32))) t[p++] = v * 2.55; return t; })();
const grid4 = P => P.g4 ||= (() => { const N = 13, t = new Float32Array(N ** 4 * 3); let p = 0; for (let c = 0; c < N; c++) for (let m = 0; m < N; m++) for (let y = 0; y < N; y++) for (let k = 0; k < N; k++) for (const v of P.toRgb([c, m, y, k].map(q => q * 100 / 12))) t[p++] = v; return t; })();

/* ---------- Profile laden ---------- */
const PROFILES = { i3: { n: 'ISO Coated v2 300 % (gestrichenes Papier)', f: 'isocoated_v2_300', cond: 'FOGRA39' }, u2: { n: 'PSO Uncoated (ungestrichenes Papier)', f: 'pso_uncoated', cond: 'FOGRA47' } }, PREADY = new Map(), PWAIT = new Map();
const profOpts = () => ({ '': 'ohne Farbprofil', ...Object.fromEntries(Object.entries(PROFILES).map(([k, p]) => [k, p.n])), ...(doc.icc && !PROFILES[doc.icc] ? { [doc.icc]: PREADY.get(doc.icc)?.name || 'Eigenes Profil' } : {}), own: 'Anderes Profil laden …' });
/* Das Profil des Dokuments, falls schon geladen */
const prof = () => doc?.icc ? PREADY.get(doc.icc) : null;
function loadProfile(id) {
  if (!id) return Promise.resolve(null); if (PREADY.has(id)) return Promise.resolve(PREADY.get(id)); if (PWAIT.has(id)) return PWAIT.get(id);
  const w = (async () => { let u8; if (PROFILES[id]) { const f = PROFILES[id].f; if (!window.ICCDATA?.[f]) await new Promise((r, j) => { const s = document.createElement('script'); s.src = `lib/icc_${f}.js`; s.onload = r; s.onerror = () => { s.remove(); j(new Error('Das Farbprofil konnte nicht geladen werden')); }; document.head.append(s); }); u8 = pako.inflate(Uint8Array.from(atob(window.ICCDATA[f]), c => c.charCodeAt(0))); } else { const s = assets[id]; if (!s) throw new Error('Das Farbprofil dieser Zeichnung fehlt'); u8 = Uint8Array.from(atob(s.split(',')[1]), c => c.charCodeAt(0)); } const P = iccOpen(u8); P.cond = PROFILES[id]?.cond || P.cond; PREADY.set(id, P); return P; })().finally(() => PWAIT.delete(id)); PWAIT.set(id, w); return w;
}
const useProfile = async id => { await loadProfile(id); doc.icc = id || ''; MIXC.clear(); };
const pickFile = accept => new Promise(r => { const f = document.createElement('input'); f.type = 'file'; f.accept = accept; f.onchange = () => r(f.files[0] || null); f.oncancel = () => r(null); f.click(); });
async function ownProfile() { const f = await pickFile('.icc,.icm'); if (!f) return null; const u8 = new Uint8Array(await f.arrayBuffer()), P = iccOpen(u8); let s = ''; for (let i = 0; i < u8.length; i += 32768) s += String.fromCharCode(...u8.subarray(i, i + 32768)); const id = 'icc:' + crc32(u8).toString(36); assets[id] = 'data:application/vnd.iccprofile;base64,' + btoa(s); PREADY.set(id, P); return id; }

/* ---------- Schmuckfarben ---------- */
/* SPX: Mischungen, die noch nicht im Dokument stehen */
const SPX = new Map(), SMIX = new Map(), inkDef = n => doc.inks?.find(q => q.n === n), PROC = ['Cyan', 'Magenta', 'Yellow', 'Black'], PROCDE = { Cyan: 'Cyan', Magenta: 'Magenta', Yellow: 'Gelb', Black: 'Schwarz' };
const spotOf = h => doc?.spots?.[h] || SPX.get(h);
/* '@Cyan:50' steht für einen Tonwert einer einzelnen Druckfarbe (Kontrollstreifen), REGCOL für alle Druckfarben */
function inkOf(h) { if (h[0] === '@') { const [n, t] = h.slice(1).split(/:(?=\d+$)/), i = PROC.indexOf(n); return i < 0 ? { c: [0, 0, 0, 0], s: { [n]: t / 100 } } : { c: [0, 1, 2, 3].map(k => k === i ? +t : 0), s: {} }; } h = h.toLowerCase(); const q = spotOf(h); return q ? { c: q.c || [0, 0, 0, 0], s: q.s } : { c: cmykOf(h), s: {} }; }
const addSpots = (c, s) => { c = c.slice(); for (const n in s) { const a = inkDef(n)?.c || [0, 0, 0, 100]; for (let i = 0; i < 4; i++) c[i] += a[i] * s[n]; } return c.map(v => Math.min(100, v)); };
const spotRgb = r => { let q = cmyk2rgb(r.c || [0, 0, 0, 0]); for (const n in r.s) { const d = inkDef(n), z = hex2rgb(d?.h || rgb2hex(cmyk2rgb(d?.c || [0, 0, 0, 100]))); q = q.map((v, i) => v * lerp(1, z[i] / 255, r.s[n])); } return q; };
const sameInk = (a, b) => { const k = Object.keys(a.s), l = Object.keys(b.s); return k.length === l.length && k.every(n => Math.abs((b.s[n] ?? -1) - a.s[n]) < .0005) && [0, 1, 2, 3].every(i => Math.abs((a.c?.[i] || 0) - (b.c?.[i] || 0)) < .05); };
/* Freier Hexwert für ein Rezept. hold: gleich ins Dokument eintragen */
function regInk(r, hex, hold) {
  const s = {}; for (const n in r.s) if (r.s[n] > .0005) s[n] = Math.round(r.s[n] * 1000) / 1000; const c = (r.c || [0, 0, 0, 0]).map(v => Math.round(v * 10) / 10); if (!Object.keys(s).length) return regCmyk(c, hex); r = { ...(c.some(v => v) ? { c } : {}), s };
  const b = hex2rgb(hex || rgb2hex(spotRgb(r))); for (let i = 0; i < 1000; i++) { const o = [Math.floor(i / 10) % 10, Math.floor(i / 100), i % 10], h = rgb2hex(b.map((v, k) => v > 127 ? v - o[k] : v + o[k])), q = spotOf(h); if (h === REGCOL || h === '#ffffff') continue; if (q ? !sameInk(q, r) : doc.cmyk?.[h] || CMEM.has(h) || last?.includes(h)) continue; if (hold) (doc.spots ||= {})[h] = r; else if (!q) { if (SPX.size > 6000) { SPX.clear(); SMIX.clear(); } SPX.set(h, r); } return h; } return rgb2hex(b);
}
function mixInk(a, b, t) { const k = a + b + t.toFixed(4); let h = SMIX.get(k); if (h) return h; if (t <= 0) return a; if (t >= 1) return b; const p = inkOf(a), q = inkOf(b), s = {}; for (const n of new Set([...Object.keys(p.s), ...Object.keys(q.s)])) s[n] = lerp(p.s[n] || 0, q.s[n] || 0, t); h = regInk({ c: p.c.map((v, i) => lerp(v, q.c[i], t)), s }); SMIX.set(k, h); return h; }
const holdInk = c => { if (c && SPX.has(c)) (doc.spots ||= {})[c] = SPX.get(c); };
const inkText = h => { const q = inkOf(h), L = Object.entries(q.s).map(([n, t]) => n + (t < .9995 ? ' ' + Math.round(t * 100) + ' %' : '')); if (!L.length) return cmykText(h); if (q.c.some(v => v)) L.push(q.c.map((v, i) => v ? 'CMYK'[i] + Math.round(v) : '').filter(Boolean).join(' ')); return L.join(' + '); };
/* Alle Hexwerte der Zeichnung, die dieses Rezept benutzen, neu bilden (Umbenennen, andere Farbe, zurück in CMYK) */
function rebuildInk(n, d) {
  dxUmbenannt(n, d?.n); const old = clone(doc.spots || {}), map = {}, i = (doc.inks || []).findIndex(q => q.n === n), was = doc.inks[i]; SPX.clear(); SMIX.clear(); if (d) doc.inks[i] = d; else doc.inks.splice(i, 1);
  for (const h in old) { if (!(n in old[h].s)) continue; const r = clone(old[h]), t = r.s[n]; delete r.s[n]; delete doc.spots[h]; if (d) r.s[d.n] = t; else { const c = r.c || [0, 0, 0, 0]; r.c = c.map((v, k) => Math.min(100, v + was.c[k] * t)); } map[h] = regInk(r, null, true); }
  if (Object.keys(map).length) { const sp = doc.spots, cm = doc.cmyk; delete doc.spots; delete doc.cmyk; doc = JSON.parse(ser().replace(/#[0-9a-f]{6}\b/gi, h => map[h.toLowerCase()] || h)); if (sp) doc.spots = sp; if (cm) doc.cmyk = cm; } MIXC.clear();
}
/* Schmuckfarbe anlegen oder ein Farbfeld umstellen */
async function inkDialog(i) {
  const s = doc.swatches[i], cu = s ? s.c : curColor() || '#e23b2e', q = inkOf(cu), one = Object.keys(q.s).length === 1 && !q.c.some(v => v) ? Object.keys(q.s)[0] : null, d = one && inkDef(one), c = (d ? d.c : cmykOf(cu)).map(v => Math.round(v * 10) / 10), h = d?.h || rgb2hex(cmyk2rgb(c)), h0 = s && !d ? s.c : h;
  let nm = d ? d.n : s && !/^#/.test(s.name) ? s.name : ''; const v = await form(s ? `Druckwerte für „${esc(s.name)}“` : 'Schmuckfarbe anlegen', [...(s ? [['art', 'Gedruckt wird die Farbe als', { p: 'Mischung aus CMYK', s: 'Schmuckfarbe mit eigener Druckplatte' }, d ? 's' : 'p']] : []), ['n', 'Name der Schmuckfarbe', 'text', nm || 'Schmuckfarbe ' + ((doc.inks?.length || 0) + 1)], ['h', 'Aussehen am Bildschirm', 'color', h0], ...['Cyan', 'Magenta', 'Gelb', 'Schwarz'].map((n, k) => ['c' + k, n + (s ? '' : ' im CMYK-Ersatz') + ' %', 'number', c[k]])], s ? 'Übernehmen' : 'Anlegen'); if (!v) return;
  let k = [0, 1, 2, 3].map(j => clamp(v['c' + j], 0, 100)), hx = v.h.toLowerCase(); const cEd = k.some((x, j) => Math.abs(x - c[j]) > .05), hEd = hx !== h0;
  if (s && v.art === 'p') { if (d) { const col = regCmyk(d.c); rebuildInk(d.n, null); void col; } const w = doc.swatches[i]; if (!d || cEd) swapColor(w.c, null, k); return commit(); }
  if (hEd && !cEd) k = rgb2cmyk(hex2rgb(hx)).map(x => Math.round(x)); if (cEd && !hEd) hx = rgb2hex(cmyk2rgb(k)); nm = v.n.trim().slice(0, 60) || 'Schmuckfarbe'; if (PROC.includes(nm) || ['All', 'None', 'Gelb', 'Schwarz'].includes(nm)) return toast('Dieser Name ist für eine Prozessfarbe reserviert'); const D = { n: nm, c: k, h: hx }, ex = inkDef(nm);
  if (d) { if (ex && ex !== d) return toast(`„${nm}“ gibt es schon`); rebuildInk(d.n, D); if (s.name === d.n || /^#/.test(s.name)) doc.swatches[i].name = nm; return commit(); }
  if (ex) return toast(`„${nm}“ gibt es schon`); (doc.inks ||= []).push(D);
  if (s) { const o = s.c, n = regInk({ s: { [nm]: 1 } }, null, true); swapColor(o, n); const w = doc.swatches[i]; w.name = nm; } else { const n = regInk({ s: { [nm]: 1 } }, null, true); doc.swatches.push({ name: nm, c: n }); if (S().length) return setColor(n); }
  commit();
}
