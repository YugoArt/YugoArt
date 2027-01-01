'use strict';
/* Druckfarben: Auszüge rechnen, Druckvorschau mit Prüfung, direkt drucken.
   Für jeden Auszug wird die Zeichnung einmal in „Tinte“ statt in Farbe gezeichnet, drei Druckfarben je Durchgang in Rot, Grün und Blau.
   Deckkraft, Weichzeichnen und Mischmodi rechnet der Browser damit je Druckfarbe, wie in der Druckerei. */

const inkv = (h, n) => { if (h === REGCOL) return 1; const q = inkOf(h), i = PROC.indexOf(n); return i < 0 ? q.s[n] || 0 : q.c[i] / 100; };
const noInk = h => { if (h === REGCOL) return false; const q = inkOf(h); return !q.c.some(v => v > .05) && !Object.values(q.s).some(v => v > .0005); };
const pureK = h => { if (h === REGCOL) return false; const q = inkOf(h); return q.c[3] > 99.4 && q.c[0] + q.c[1] + q.c[2] < 1 && !Object.keys(q.s).length; };
const hexesIn = s => new Set((s.replace(/href="data:[^"]*"/g, '').match(/"(?:#[0-9a-f]{6}|@[^"]+:\d+)"/gi) || []).map(v => { const q = v.slice(1, -1); return q[0] === '@' ? q : q.toLowerCase(); }));
function spotsIn(s) { const r = new Set(dxInks(s)); if (doc.inks?.length) for (const h of hexesIn(s)) for (const n in inkOf(h).s) r.add(n); return (doc.inks || []).map(q => q.n).filter(n => r.has(n)); }

/* Diese Effekte und Mischmodi rechnen fest mit Bildschirmfarben: erst in RGB zeichnen, dann über das Farbprofil umwandeln */
const RGBFX = /feColorMatrix|feDiffuse|feSpecular|feTurbulence|feBlend|feTile|feFunc[RGB]/, RGBMIX = /mix-blend-mode:(?:difference|exclusion|hue|saturation|color|luminosity|color-dodge|color-burn|plus-lighter)\b|data-bx=/;
const svgNode = html => { const d = new DOMParser().parseFromString(`<svg xmlns="http://www.w3.org/2000/svg" xmlns:xlink="http://www.w3.org/1999/xlink">${html.replaceAll(' data-r data-b=', ' data-r="" data-b=')}</svg>`, 'image/svg+xml'); if (d.querySelector('parsererror')) throw new Error('Die Zeichnung konnte nicht umgewandelt werden'); return d.documentElement; };
const svgInner = root => { const x = new XMLSerializer(); return [...root.childNodes].map(n => x.serializeToString(n)).join(''); };
async function rgbFxParts(parts, dpi) {
  const out = []; for (const p of parts) { if (!RGBFX.test(p)) { out.push(p); continue; } const root = svgNode(p); for (const n of [...root.querySelectorAll('[data-r]')]) { if (!root.contains(n) || !RGBFX.test(n.outerHTML)) continue; const [x, y, w, h] = n.dataset ? n.dataset.b.split(',').map(Number) : n.getAttribute('data-b').split(',').map(Number); n.replaceWith(n.ownerDocument.importNode(svgNode(await shotLocal(n, { x, y, w, h }, dpi)).firstChild, true)); } out.push(svgInner(root)); }
  if (parts.bb) out.bb = parts.bb; if (parts.ly) out.ly = parts.ly; return out;
}

/* Bild als Tinte: je Druckfarbe ein Kanal */
const imgInk = new Map();
async function imgPlate(href, names) {
  const k = href.length + ':' + href.slice(-60) + (doc.icc || '') + names; let r = imgInk.get(k); if (r) return r; const dx = dxVon(href); if (dx) return dxPlate(dx, names); const I = await imgPixels(href), d = pixels(I.px, 'cmyk'), c = document.createElement('canvas'); c.width = I.w; c.height = I.h; const x = c.getContext('2d'), D = x.createImageData(I.w, I.h), ix = [0, 1, 2].map(i => PROC.indexOf(names[i] ?? names[0]));
  for (let i = 0, p = 0; i < I.w * I.h; i++, p += 4) { for (let j = 0; j < 3; j++) D.data[p + j] = ix[j] < 0 ? 255 : 255 - d[p + ix[j]]; D.data[p + 3] = I.px[p + 3]; } x.putImageData(D, 0, 0); r = c.toDataURL('image/png'); if (imgInk.size > 24) imgInk.clear(); imgInk.set(k, r); return r;
}
const COLAT = ['fill', 'stroke', 'stop-color', 'flood-color', 'lighting-color'];
/* Eine Zeichnung für ein bis drei Druckfarben umfärben. one: nur eine Farbe, dann lässt sich das Überdrucken genau rechnen */
async function inkMarkup(html, names, one, kop) {
  const root = svgNode(html), cache = new Map(), val = v => { v = v.toLowerCase() === '#fff' || v === 'white' ? '#ffffff' : v === '#000' || v === 'black' ? '#000000' : v; let r = cache.get(v); if (!r) { const q = [0, 1, 2].map(i => 255 * (1 - (i < names.length ? inkv(v, names[i]) : one ? inkv(v, names[0]) : 0))); cache.set(v, r = rgb2hex(q)); } return r; }, isC = v => v && /^(#|@|white$|black$)/.test(v);
  const imgs = []; for (const e of root.querySelectorAll('*')) {
    if (e.closest('mask')) continue; if (e.localName === 'image') { imgs.push(e); continue; }
    if (one && !e.closest('defs,filter')) { const o = !!e.closest('[data-op]'); for (const k of ['fill', 'stroke']) { const v = e.getAttribute(k); if (!v || v === 'none') continue; if (isC(v)) { if ((o || kop && pureK(v)) && !noInk(v) && inkv(v, names[0]) < .0005) e.setAttribute(k, 'none'); } else if (o) { const id = /#([^)"']+)/.exec(v)?.[1], g = id && root.querySelector('#' + CSS.escape(id)); if (g && [...g.querySelectorAll('stop')].length && [...g.querySelectorAll('stop')].every(s => inkv(s.getAttribute('stop-color'), names[0]) < .0005)) e.setAttribute(k, 'none'); } } }
    for (const k of COLAT) { const v = e.getAttribute(k); if (isC(v)) e.setAttribute(k, val(v)); }
  }
  for (const e of imgs) { const h = e.getAttribute('href') || e.getAttribute('xlink:href'); if (h) e.setAttribute('href', await imgPlate(h, names)); } return svgInner(root);
}
/* Auszüge eines Bereichs: {w, h, names, ch: je Farbe ein Feld 0 bis 255, al: Deckung oder null} */
async function plates(A, dpi, parts, o = {}) {
  parts = await rgbFxParts(parts, dpi); const bad = parts.findLastIndex(p => RGBMIX.test(p)); const s = o.px ? { w: o.px[0], h: o.px[1] } : rasterSize(A, dpi);
  if (bad >= 0) { const c = await svgCanvas(svgDoc(A, { parts: parts.slice(0, bad + 1), px: [s.w, s.h], bg: o.paper !== false && parts.some(p => p.includes('data-bx')) ? '#ffffff' : null }), s.w, s.h, o.paper === false ? null : '#ffffff'); parts = [`<image x="${A.x}" y="${A.y}" width="${A.w}" height="${A.h}" preserveAspectRatio="none" href="${c.toDataURL('image/png')}"/>`, ...parts.slice(bad + 1)]; }
  const all = parts.join('\n'), names = o.names || [...PROC, ...spotsIn(all)], one = / data-op="/.test(all) || !!o.kop && [...hexesIn(all)].some(pureK), N = s.w * s.h, ch = names.map(() => new Uint8Array(N)); let al = null, st = one ? 1 : 3;
  for (let i = 0; i < names.length; i += st) {
    const n = names.slice(i, i + st), c = await svgCanvas(svgDoc(A, { parts: [await inkMarkup(all, n, one, o.kop)], px: [s.w, s.h] }), s.w, s.h, o.paper === false ? null : '#ffffff'), px = c.getContext('2d').getImageData(0, 0, s.w, s.h).data;
    if (o.paper === false && !i) { al = new Uint8Array(N); for (let k = 0; k < N; k++) al[k] = px[k * 4 + 3]; }
    n.forEach((_, j) => { const t = ch[i + j]; for (let k = 0, p = j; k < N; k++, p += 4) t[k] = al && !al[k] ? 0 : 255 - px[p]; });
  } return { w: s.w, h: s.h, names, ch, al };
}
/* Schmuckfarben in ihren CMYK-Ersatz rechnen, Kanäle verschachtelt */
function platesCmyk(P) { const N = P.w * P.h, out = new Uint8Array(N * 4), sp = P.names.slice(4).map((n, i) => [P.ch[4 + i], inkDef(n)?.c || [0, 0, 0, 100]]); for (let k = 0; k < N; k++) for (let j = 0; j < 4; j++) { let v = P.ch[j][k]; for (const [c, a] of sp) v += c[k] * a[j] / 100; out[k * 4 + j] = v > 255 ? 255 : v; } return out; }
/* PL: flach gerechnete Stellen, die der PDF- oder EPS-Schreiber als Bild mit allen Druckfarben einsetzt */
const PL = new Map();
async function plateShot(list, b, A, o, paper) {
  const q = { x: Math.max(b.x, A.x), y: Math.max(b.y, A.y) }; q.w = Math.min(b.x + b.w, A.x + A.w) - q.x; q.h = Math.min(b.y + b.h, A.y + A.h) - q.y; if (q.w <= 0 || q.h <= 0) return ''; const k = 'data:,auszug-' + uid(); PL.set(k, await plates(q, o.dpi || 300, list, { paper, kop: o.kop })); return `<image x="${n3(q.x)}" y="${n3(q.y)}" width="${n3(q.w)}" height="${n3(q.h)}" preserveAspectRatio="none" href="${k}"/>`;
}
/* Rezept einer Umrechnung nach CMYK als PostScript-Funktion */
function tintFn(names) { const n = names.length, A = names.map(m => { const i = PROC.indexOf(m); return i < 0 ? (inkDef(m)?.c || [0, 0, 0, 100]).map(v => v / 100) : [0, 1, 2, 3].map(k => k === i ? 1 : 0); }); let s = ''; for (let j = 0; j < 4; j++) { s += '0 '; for (let i = 0; i < n; i++) if (A[i][j]) s += `${n - i + j} index ${n4(A[i][j])} mul add `; s += 'dup 1 gt {pop 1} if '; } return `{${s}${n + 4} 4 roll ${'pop '.repeat(n)}}`; }
const pdfName = n => '/' + [...TE.encode(n)].map(c => c > 32 && c < 127 && !'#/%()<>[]{}'.includes(String.fromCharCode(c)) ? String.fromCharCode(c) : '#' + c.toString(16).padStart(2, '0')).join('');
const psName = n => `(${[...n].map(c => { const k = c.charCodeAt(0); return '()\\'.includes(c) ? '\\' + c : k > 31 && k < 127 ? c : k > 159 && k < 256 ? '\\' + k.toString(8) : '_'; }).join('')}) cvn`;
const inkNames = hs => { const r = []; for (const n of [...PROC, ...(doc.inks || []).map(q => q.n)]) if (hs.some(h => inkv(h, n) > .0005)) r.push(n); return r; };

/* ---------- Passkreuze, Kontrollstreifen, Beschriftung ---------- */
async function pressMarks(T, bl, names, o, text) {
  const f = await loadFont('Inter', 'Regular'), x = T.x, y = T.y, r = x + T.w, b = y + T.h, g = bl + 3, cx = x + T.w / 2, cy = y + T.h / 2, X = (u, v) => `<path d="M${n3(u - 6)} ${n3(v)}H${n3(u + 6)}M${n3(u)} ${n3(v - 6)}V${n3(v + 6)}" fill="none" stroke="${REGCOL}" stroke-width=".25"/><circle cx="${n3(u)}" cy="${n3(v)}" r="3.5" fill="none" stroke="${REGCOL}" stroke-width=".25"/>`; let h = '';
  if (o.marks) h += [[x - g, y, x - g - 13, y], [x, y - g, x, y - g - 13], [r + g, y, r + g + 13, y], [r, y - g, r, y - g - 13], [x - g, b, x - g - 13, b], [x, b + g, x, b + g + 13], [r + g, b, r + g + 13, b], [r, b + g, r, b + g + 13]].map(q => `<path d="M${n3(q[0])} ${n3(q[1])}L${n3(q[2])} ${n3(q[3])}" fill="none" stroke="${REGCOL}" stroke-width=".25"/>`).join('');
  if (o.bars) {
    h += X(cx, y - g - 7) + X(cx, b + g + 7) + X(x - g - 7, cy) + X(r + g + 7, cy); const L = names.flatMap(n => [`@${n}:100`, `@${n}:50`]), z = Math.min(9, (T.w / 2 - 34) / L.length); if (z > 2) L.forEach((c, i) => { h += `<rect x="${n3(x + 16 + i * z)}" y="${n3(b + g + 14)}" width="${n3(z)}" height="9" fill="${c}"/>`; });
    let s = 6.5, d = f && f.getPath(text, x + 16, y - g - 15, s); const w = f?.getAdvanceWidth(text, s); if (w > T.w / 2 - 34) { s *= Math.max(.3, (T.w / 2 - 34) / w); d = f.getPath(text, x + 16, y - g - 15, s); } const p = d?.toPathData(3); if (p && s > 2) h += `<path d="${p}" fill="${o.lab || REGCOL}"/>`;
  } return h;
}

/* ---------- Druckdaten prüfen ---------- */
const natural = new Map();
async function preflight(p) {
  const L = [], on = doc.layers.filter(l => l.vis && l.print).flatMap(l => l.items).filter(i => { const b = visBounds(i); return !i.hide && b && hits(b, p); }), add = (s, ids, bad = true) => L.push({ s, ids: ids && [...new Set(ids)], bad }), low = [], thin = [], small = [], edge = [], bl = p.bleed || 0;
  for (const top of on) for (const { it } of walk([top])) {
    if (it.hide) continue; if (it.type === 'image' && assets[it.asset]) { let n = natural.get(it.asset); if (!n) { const im = new Image(); im.src = assets[it.asset]; try { await im.decode(); n = [im.naturalWidth, im.naturalHeight]; } catch { n = [1e6, 1e6]; } natural.set(it.asset, n); } const m = it.m, d = Math.min(n[0] / (Math.hypot(m[0], m[1]) * it.w), n[1] / (Math.hypot(m[2], m[3]) * it.h)) * 72; if (d < 200) low.push([top.id, d]); }
    for (const a of it.attrs || []) if (a.on && a.k === 'stroke' && a.t === 'basic' && a.width > 0 && a.width < .25) thin.push(top.id);
    if (it.type === 'text' && it.size * mScale(it.m) < 9) { const a = it.attrs?.find(q => q.on && q.k === 'fill' && q.t === 'solid'); if (a && inkNames([a.color]).length > 2) small.push(top.id); }
  }
  for (const i of on) { const b = visBounds(i), near = (d, e) => e > -.5 && d < bl - .5; if (near(p.x - b.x, p.x - b.x) || near(p.y - b.y, p.y - b.y) || near(b.x + b.w - p.x - p.w, b.x + b.w - p.x - p.w) || near(b.y + b.h - p.y - p.h, b.y + b.h - p.y - p.h) || !bl && (b.x <= p.x + .5 || b.y <= p.y + .5 || b.x + b.w >= p.x + p.w - .5 || b.y + b.h >= p.y + p.h - .5)) edge.push(i.id); }
  if (low.length) add(`${low.length === 1 ? 'Ein Bild hat' : low.length + ' Bilder haben'} weniger als 200 dpi (kleinster Wert ${Math.round(Math.min(...low.map(q => q[1])))} dpi) und kann unscharf werden.`, low.map(q => q[0]));
  if (thin.length) add('Linien unter 0,25 pt sind im Druck kaum zu sehen.', thin); if (small.length) add('Kleine Schrift aus mehr als zwei Druckfarben kann unscharf wirken.', small);
  if (edge.length) add(bl ? 'Manche Objekte berühren den Seitenrand, reichen aber nicht bis in den Beschnitt.' : 'Objekte reichen bis an den Seitenrand, aber es ist kein Beschnitt eingestellt. Üblich sind 3 mm.', edge);
  return L;
}

/* ---------- Druckvorschau ---------- */
const pvS = { off: new Set(), kop: false, tac: false, lim: 300, zoom: 1 };
function plateView(P, off, lim) {
  const N = P.w * P.h, I = new ImageData(P.w, P.h), D = I.data, Q = prof(), G = Q && grid4(Q), v = [0, 0, 0, 0], z = [], sp = P.names.slice(4).map((n, i) => [P.ch[4 + i], hex2rgb(inkDef(n)?.h || '#000000'), off.has(n)]), on = PROC.map(n => !off.has(n)), memo = new Map(), solo = P.names.filter(n => !off.has(n)); let over = 0, max = 0; const one = solo.length === 1 && solo[0] !== 'Black' ? P.names.indexOf(solo[0]) : -1;
  for (let k = 0, p = 0; k < N; k++, p += 4) {
    let t = 0; for (const c of P.ch) t += c[k]; t /= 2.55; if (t > max) max = t; const hot = lim && t > lim + 1; if (hot) over++;
    /* eine einzelne Druckfarbe wird als Graubild gezeigt, wie auf dem Film */
    if (one >= 0) { D[p] = D[p + 1] = D[p + 2] = 255 - P.ch[one][k]; D[p + 3] = 255; continue; }
    const key = (on[0] ? P.ch[0][k] : 0) * 16777216 + (on[1] ? P.ch[1][k] : 0) * 65536 + (on[2] ? P.ch[2][k] : 0) * 256 + (on[3] ? P.ch[3][k] : 0); let c = memo.get(key);
    if (!c) { for (let j = 0; j < 4; j++) v[j] = on[j] ? P.ch[j][k] / 255 : 0; if (G) { simplex(G, 13, 4, 3, v, z); c = [z[0], z[1], z[2]]; } else c = [0, 1, 2].map(j => 255 * (1 - v[j]) * (1 - v[3])); if (memo.size > 200000) memo.clear(); memo.set(key, c); }
    let r = c[0], g = c[1], b = c[2]; for (const [s, h, x] of sp) if (!x && s[k]) { const a = s[k] / 255; r *= 1 - a + a * h[0] / 255; g *= 1 - a + a * h[1] / 255; b *= 1 - a + a * h[2] / 255; }
    if (hot) { r = 255; g = 0; b = 160; } D[p] = r; D[p + 1] = g; D[p + 2] = b; D[p + 3] = 255;
  } return { img: I, over: over / N * 100, max };
}
async function printPreview() {
  if (tedId) endText(); finishPen(); dlgDone?.(null); let pi = ui.page, P = null, run = 0, R = null; const chipOf = n => n === 'Black' ? '#1c1c1e' : n === 'Cyan' ? '#009fe3' : n === 'Magenta' ? '#e5007e' : n === 'Yellow' ? '#ffe500' : inkDef(n)?.h || '#888';
  dlg.innerHTML = `<form method="dialog" id="pv"><h2>Druckvorschau</h2><div class="pvg"><div id="pvc"><canvas></canvas></div><div id="pvs"><label for="pv_p">Seite</label><select id="pv_p">${doc.pages.map((p, i) => `<option value="${i}"${i === pi ? ' selected' : ''}>${esc(p.name || 'Seite ' + (i + 1))}</option>`).join('')}</select><label for="pv_i">Farbprofil</label><select id="pv_i"></select><h3>Druckfarben</h3><div id="pvi"></div><label class="ck"><input type="checkbox" id="pv_k"${pvS.kop ? ' checked' : ''}><span>Schwarz überdrucken</span></label><label class="ck"><input type="checkbox" id="pv_t"${pvS.tac ? ' checked' : ''}><span>Zu viel Farbe zeigen, über</span><input type="number" id="pv_l" value="${pvS.lim}" min="100" max="400" step="10" aria-label="Grenze in Prozent"> %</label><p id="pvm" class="note">Mit der Maus über das Bild fahren, um die Werte zu sehen.</p><h3>Prüfung</h3><div id="pvf"></div></div></div><menu><button type="button" data-x>Schließen</button><button type="button" class="pri" id="pv_e">Druck-PDF …</button></menu></form>`;
  const cv = dlg.querySelector('canvas'), show = () => { if (!P) return; R = plateView(P, pvS.off, pvS.tac ? pvS.lim : 0); cv.width = P.w; cv.height = P.h; cv.getContext('2d').putImageData(R.img, 0, 0); }, profs = () => { $('#pv_i').innerHTML = Object.entries(profOpts()).map(([k, n]) => `<option value="${k}"${(doc.icc || '') === k ? ' selected' : ''}>${esc(n)}</option>`).join(''); };
  const inks = () => { $('#pvi').innerHTML = P.names.map((n, i) => { let s = 0; for (const v of P.ch[i]) s += v; const c = s / P.ch[i].length / 2.55; return `<label class="ck"><input type="checkbox" data-n="${esc(n)}"${pvS.off.has(n) ? '' : ' checked'}><i style="background:${chipOf(n)}"></i><span>${esc(PROCDE[n] || n)}</span><small>${c && c < .1 ? 'unter 0,1' : nf(Math.round(c * 10) / 10)} %</small></label>`; }).join(''); };
  const check = async () => { const L = await preflight(doc.pages[pi]); if (!P) return; let max = 0; const t = new Float32Array(P.w * P.h); for (const c of P.ch) for (let k = 0; k < t.length; k++) t[k] += c[k]; let ov = 0; for (const v of t) { const q = v / 2.55; if (q > max) max = q; if (q > pvS.lim + 1) ov++; } if (ov / t.length > .0002) L.push({ s: `An manchen Stellen liegen bis zu ${Math.round(max)} % Farbe übereinander, die Grenze ist ${pvS.lim} %.`, bad: true }); if (!prof()) L.push({ s: 'Es ist kein Farbprofil gewählt. Farben ohne feste CMYK-Werte werden nur grob umgerechnet.', bad: true }); const box = $('#pvf'); if (!box) return; const html = L.length ? L.map((q, i) => `<p class="${q.bad ? 'bad' : ''}">${esc(q.s)}${q.ids ? ` <button type="button" data-i="${i}">Zeigen</button>` : ''}</p>`).join('') : '<p>Keine Auffälligkeiten gefunden.</p>'; if (box._h !== html) box.innerHTML = box._h = html; box.onclick = e => { const q = L[e.target.dataset?.i]; if (!q?.ids) return; ui.page = pi; dlgDone?.(null); setTool('pointer'); ui.sel = q.ids.filter(id => find(id)); fit(doc.pages[pi]); refresh(); }; };
  const calc = async () => { const n = ++run; $('#pvm').textContent = 'Wird gerechnet …'; await new Promise(r => setTimeout(r, 30)); try { if (doc.icc) await loadProfile(doc.icc); await exportFonts(); const p = doc.pages[pi], dpi = clamp(1500 / Math.max(p.w, p.h) * 72, 36, 200), q = await plates(p, dpi, artHtml(p, { text: false }), { kop: pvS.kop }); if (n !== run || !$('#pvm')) return; P = q; inks(); show(); $('#pvm').textContent = 'Mit der Maus über das Bild fahren, um die Werte zu sehen. Ein Klick vergrößert.'; await check(); } catch (e) { console.error(e); if ($('#pvm')) $('#pvm').textContent = e.message; } };
  $('#pvs').onchange = async e => { const t = e.target; if (t.dataset.n) { t.checked ? pvS.off.delete(t.dataset.n) : pvS.off.add(t.dataset.n); return show(); } if (t.id === 'pv_p') { pi = +t.value; calc(); } if (t.id === 'pv_k') { pvS.kop = exS.kop = t.checked; calc(); } if (t.id === 'pv_t' || t.id === 'pv_l') { pvS.tac = $('#pv_t').checked; pvS.lim = clamp(+$('#pv_l').value || 300, 100, 400); show(); check(); } if (t.id === 'pv_i') { try { await chooseProfile(t.value); } catch (x) { toast(x.message); } profs(); calc(); } };
  cv.onpointermove = e => { if (!P) return; const r = cv.getBoundingClientRect(), x = Math.floor((e.clientX - r.left) / r.width * P.w), y = Math.floor((e.clientY - r.top) / r.height * P.h), k = y * P.w + x; if (x < 0 || y < 0 || x >= P.w || y >= P.h) return; const V = P.names.map((n, i) => [PROCDE[n] || n, Math.round(P.ch[i][k] / 2.55)]); $('#pvm').textContent = V.filter((q, i) => i < 4 || q[1]).map(q => q.join(' ')).join(' · ') + ' · Summe ' + V.reduce((s, q) => s + q[1], 0) + ' %'; };
  cv.onclick = e => { const b = $('#pvc'), r = cv.getBoundingClientRect(), u = (e.clientX - r.left) / r.width, v = (e.clientY - r.top) / r.height; b.classList.toggle('big'); b.scrollLeft = u * cv.clientWidth - b.clientWidth / 2; b.scrollTop = v * cv.clientHeight - b.clientHeight / 2; };
  dlgDone = () => { dlgDone = null; run++; dlg.close(); }; dlg.querySelector('[data-x]').onclick = () => dlgDone?.(); dlg.querySelector('form').onsubmit = e => e.preventDefault(); $('#pv_e').onclick = () => { ui.page = pi; pressDialog(false); }; pvS.off.clear(); profs(); dlg.showModal();
  if (doc.icc === undefined) { try { await useProfile('i3'); commit(); if (!$('#pvm')) return; profs(); } catch (e) { toast(e.message); } } if ($('#pvm')) calc();
}
async function chooseProfile(v) { if (v === 'own') { v = await ownProfile(); if (!v) return false; } await useProfile(v); commit(); return true; }

/* ---------- Direkt drucken ---------- */
const PAPERS = { page: null, a5: [148, 210], a4: [210, 297], a3: [297, 420], letter: [215.9, 279.4] }, prS = { what: 'page', paper: 'a4', size: 'fit', over: 10, marks: false };
async function printNow() {
  if (tedId) endText(); finishPen(); const v = await form('Drucken', [['what', 'Bereich', { page: 'Aktuelle Seite', ...(doc.pages.length > 1 ? { pages: 'Alle Seiten' } : {}), ...(ui.sel.length ? { sel: 'Nur die Auswahl' } : {}), all: 'Ganze Zeichnung' }, prS.what === 'sel' && !ui.sel.length ? 'page' : prS.what], ['paper', 'Papier', { a4: 'A4', a3: 'A3', a5: 'A5', letter: 'US Letter', page: 'So groß wie die Seite' }, prS.paper], ['size', 'Größe', { fit: 'An das Papier anpassen', orig: 'Originalgröße', tile: 'Originalgröße, auf mehrere Blätter verteilt' }, prS.size], ['over', 'Überlappung der Blätter (mm)', 'number', prS.over], ['marks', 'Schnittmarken', 'check', prS.marks]], 'Drucken …'); if (!v) return; Object.assign(prS, v); await exportFonts();
  const mm = 72 / 25.4, S = [], areas = exportAreas({ what: v.what, sel: [...ui.sel], page: page() }); if (!areas.length) return toast('Es gibt nichts zu drucken'); let box = $('#prt'); box?.remove(); box = document.createElement('div'); box.id = 'prt'; const urls = []; let PW = 210, PH = 297;
  for (const [ai, T] of areas.entries()) {
    const mg = v.marks ? (T.bleed || 0) + 17 : 0, A = grow(T, mg), mk1 = v.marks ? await pressMarks(T, T.bleed || 0, [], { marks: true }, '') : '', parts = artHtml(v.marks ? grow(T, T.bleed || 0) : T, { text: false, only: v.what === 'sel' ? ui.sel : null }), C = v.marks ? grow(T, T.bleed || 0) : A; const svg = svgDoc(A, { parts: [`<defs><clipPath id="blatt"><rect x="${n3(C.x)}" y="${n3(C.y)}" width="${n3(C.w)}" height="${n3(C.h)}"/></clipPath></defs><g clip-path="url(#blatt)">${parts.join('\n')}</g>`, mk1.replaceAll(REGCOL, '#000000')] }), u = URL.createObjectURL(new Blob([svg], { type: 'image/svg+xml' })); urls.push(u);
    const w = A.w / mm, h = A.h / mm; let [pw, ph] = PAPERS[v.paper] || [w, h]; if (v.paper !== 'page' && (w > h) !== (pw > ph)) [pw, ph] = [ph, pw]; if (!ai) [PW, PH] = [pw, ph]; else if ((pw > ph) !== (PW > PH)) [pw, ph] = [PW, PH]; const img = (x, y, W, H) => S.push(`<div class="sh" style="width:${n3(pw)}mm;height:${n3(ph)}mm"><img src="${u}" alt="" style="left:${n3(x)}mm;top:${n3(y)}mm;width:${n3(W)}mm;height:${n3(H)}mm"></div>`), rand = v.paper === 'page' ? 0 : 5;
    if (v.size === 'fit' || v.paper === 'page') { const k = v.paper === 'page' ? 1 : Math.min((pw - 2 * rand) / w, (ph - 2 * rand) / h); img((pw - w * k) / 2, (ph - h * k) / 2, w * k, h * k); }
    else if (v.size === 'orig') img((pw - w) / 2, (ph - h) / 2, w, h);
    else { const ov = clamp(v.over, 0, Math.min(pw, ph) / 3), uw = pw - 2 * rand, uh = ph - 2 * rand, nx = Math.max(1, Math.ceil((w - ov - .01) / (uw - ov))), ny = Math.max(1, Math.ceil((h - ov - .01) / (uh - ov))); if (nx * ny > 100) { urls.forEach(URL.revokeObjectURL); return toast(`Das wären ${nx * ny} Blätter. Bitte größeres Papier wählen.`); } for (let y = 0; y < ny; y++) for (let x = 0; x < nx; x++) S.push(`<div class="sh" style="width:${n3(pw)}mm;height:${n3(ph)}mm"><div style="left:${rand}mm;top:${rand}mm;width:${n3(uw)}mm;height:${n3(uh)}mm"><img src="${u}" alt="" style="left:${n3(-x * (uw - ov))}mm;top:${n3(-y * (uh - ov))}mm;width:${n3(w)}mm;height:${n3(h)}mm"></div></div>`); }
  }
  box.innerHTML = `<style>@page{size:${n3(PW)}mm ${n3(PH)}mm;margin:0}</style>${S.join('')}`; document.body.append(box); await Promise.all([...box.querySelectorAll('img')].map(i => i.decode().catch(() => { })));
  let ok = false; const b = () => { ok = true; }; addEventListener('beforeprint', b); try { window.print(); } catch { } await new Promise(r => setTimeout(r, 400)); removeEventListener('beforeprint', b); const clean = () => { box.remove(); urls.forEach(URL.revokeObjectURL); };
  if (ok) { setTimeout(clean, 60000); return; } clean();
  if (await form('Drucken geht in dieser Ansicht nicht', [], 'Als PDF speichern')) exportDialog('pdf'); else return;
}
