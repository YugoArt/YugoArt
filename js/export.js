'use strict';
/* Export: SVG, PDF, PNG, JPEG, WebP, GIF (auch animiert), TIFF, ZIP. CMYK-PDF und EPS stehen in print.js */
async function svgCanvas(svg, w, h, bg) {
  const u = URL.createObjectURL(new Blob([svg], { type: 'image/svg+xml' }));
  try { const im = new Image(); im.src = u; await im.decode().catch(() => new Promise((r, j) => { im.onload = r; im.onerror = () => j(new Error('SVG konnte nicht gerastert werden')); im.src = u; })); const c = document.createElement('canvas'); c.width = w; c.height = h; const x = c.getContext('2d', { willReadFrequently: true }); if (bg) { x.fillStyle = bg; x.fillRect(0, 0, w, h); } x.drawImage(im, 0, 0, w, h); return c; } finally { URL.revokeObjectURL(u); }
}
const MAXPX = 16000;
function rasterSize(area, dpi) { let k = dpi / 72; k = Math.min(k, MAXPX / area.w, MAXPX / area.h, Math.sqrt(120e6 / (area.w * area.h))); return { w: Math.max(1, Math.round(area.w * k)), h: Math.max(1, Math.round(area.h * k)), dpi: k * 72 }; }
/* Gerechnete Mischmodi brauchen den Hintergrund schon beim Zeichnen, siehe js/mischen.js */
async function rasterArea(area, dpi, o = {}) { const s = rasterSize(area, dpi); return { c: await svgCanvas(svgDoc(area, { ...o, bg: o.bg && bxHas(last) ? o.bg : null, px: [s.w, s.h] }), s.w, s.h, o.bg), dpi: s.dpi }; }
const toBlob = (c, type, q) => new Promise((r, j) => c.toBlob(b => b && (!type || b.type === type) ? r(b) : j(new Error('Dieser Browser kann das Format nicht schreiben, Safari zum Beispiel kein WebP. Bitte PNG oder JPEG nehmen')), type, q));

const CRC = Array.from({ length: 256 }, (_, n) => { for (let k = 0; k < 8; k++) n = n & 1 ? 0xEDB88320 ^ n >>> 1 : n >>> 1; return n >>> 0; });
const crc32 = (u, a = 0, b = u.length) => { let c = ~0; for (let i = a; i < b; i++) c = CRC[(c ^ u[i]) & 255] ^ c >>> 8; return ~c >>> 0; };
/* Auflösung in die Datei schreiben */
async function pngDpi(blob, dpi) { const u = new Uint8Array(await blob.arrayBuffer()), ch = new Uint8Array(21), v = new DataView(ch.buffer), ppm = Math.round(dpi / .0254); v.setUint32(0, 9); ch.set([112, 72, 89, 115], 4); v.setUint32(8, ppm); v.setUint32(12, ppm); ch[16] = 1; v.setUint32(17, crc32(ch, 4, 17)); return new Blob([u.slice(0, 33), ch, u.slice(33)], { type: 'image/png' }); }
async function jpgDpi(blob, dpi) { const u = new Uint8Array(await blob.arrayBuffer()); if (u[2] === 0xFF && u[3] === 0xE0) { const d = Math.round(dpi); u[13] = 1; u[14] = d >> 8; u[15] = d & 255; u[16] = d >> 8; u[17] = d & 255; } return new Blob([u], { type: 'image/jpeg' }); }
function tiff(c, dpi) {
  const w = c.width, h = c.height, px = c.getContext('2d').getImageData(0, 0, w, h).data, E = [[256, 4, 1, w], [257, 4, 1, h], [258, 3, 4, 'bps'], [259, 3, 1, 1], [262, 3, 1, 2], [273, 4, 1, 'data'], [277, 3, 1, 4], [278, 4, 1, h], [279, 4, 1, px.length], [282, 5, 1, 'res'], [283, 5, 1, 'res'], [284, 3, 1, 1], [296, 3, 1, 2], [338, 3, 1, 2]];
  return tiffPack(E, px, dpi);
}
function tiffPack(E, px, dpi, icc) {
  const ifd = 8, ext = ifd + 2 + E.length * 12 + 4, off = { bps: ext, res: ext + 8, data: ext + 16, icc: ext + 16 + px.length }, b = new ArrayBuffer(off.data + px.length + (icc?.length || 0)), v = new DataView(b); v.setUint16(0, 0x4949); v.setUint16(2, 42, true); v.setUint32(4, 8, true); v.setUint16(ifd, E.length, true);
  E.forEach(([t, ty, n, val], i) => { const o = ifd + 2 + i * 12; v.setUint16(o, t, true); v.setUint16(o + 2, ty, true); v.setUint32(o + 4, n, true); const x = off[val] ?? val; ty === 3 && n === 1 ? v.setUint16(o + 8, x, true) : v.setUint32(o + 8, x, true); });
  for (let i = 0; i < 4; i++) v.setUint16(off.bps + i * 2, 8, true); v.setUint32(off.res, Math.round(dpi * 100), true); v.setUint32(off.res + 4, 100, true); new Uint8Array(b).set(px, off.data); if (icc) new Uint8Array(b).set(icc, off.icc); return new Blob([b], { type: 'image/tiff' });
}
function zip(files) {
  const parts = [], cen = [], te = new TextEncoder(); let off = 0;
  for (const { name, data } of files) { const nm = te.encode(name), c = crc32(data), H = (sig, n) => { const b = new Uint8Array(n), v = new DataView(b.buffer); v.setUint32(0, sig, true); return [b, v]; }; const [l, a] = H(0x04034b50, 30); a.setUint16(4, 20, true); a.setUint16(6, 0x800, true); a.setUint16(12, 33, true); a.setUint32(14, c, true); a.setUint32(18, data.length, true); a.setUint32(22, data.length, true); a.setUint16(26, nm.length, true); const [d, e] = H(0x02014b50, 46); e.setUint16(4, 20, true); e.setUint16(6, 20, true); e.setUint16(8, 0x800, true); e.setUint16(14, 33, true); e.setUint32(16, c, true); e.setUint32(20, data.length, true); e.setUint32(24, data.length, true); e.setUint16(28, nm.length, true); e.setUint32(42, off, true); parts.push(l, nm, data); cen.push(d, nm); off += 30 + nm.length + data.length; }
  const cs = cen.reduce((s, p) => s + p.length, 0), e = new Uint8Array(22), v = new DataView(e.buffer); v.setUint32(0, 0x06054b50, true); v.setUint16(8, files.length, true); v.setUint16(10, files.length, true); v.setUint32(12, cs, true); v.setUint32(16, off, true); return new Blob([...parts, ...cen, e], { type: 'application/zip' });
}
function gifFrame(enc, c, o, delay) {
  const w = c.width, h = c.height, id = c.getContext('2d').getImageData(0, 0, w, h).data, tr = o.transparent;
  for (let i = 3; i < id.length; i += 4) { if (tr) { if (id[i] < 128) id[i - 3] = id[i - 2] = id[i - 1] = id[i] = 0; else id[i] = 255; } else id[i] = 255; }
  const fmt = tr ? 'rgba4444' : 'rgb565', pal = gifenc.quantize(id, o.colors || 256, { format: fmt, oneBitAlpha: tr }); let ix;
  if (o.dither) { const e = new Float32Array(id), cache = new Map(), P3 = pal; ix = new Uint8Array(w * h); const T = pal.findIndex(p => p.length > 3 && p[3] === 0);
    for (let y = 0; y < h; y++) for (let x = 0; x < w; x++) { const i = y * w + x, j = i * 4; if (tr && !id[j + 3]) { ix[i] = Math.max(0, T); continue; } const r = clamp(e[j], 0, 255), g = clamp(e[j + 1], 0, 255), b = clamp(e[j + 2], 0, 255), k = r >> 2 << 12 | g >> 2 << 6 | b >> 2; let q = cache.get(k); if (q === undefined) { let bd = 1e9; for (let n = 0; n < P3.length; n++) { if (n === T) continue; const p = P3[n], d = (p[0] - r) ** 2 + (p[1] - g) ** 2 + (p[2] - b) ** 2; if (d < bd) { bd = d; q = n; } } cache.set(k, q); } ix[i] = q; for (let ch = 0; ch < 3; ch++) { const er = [r, g, b][ch] - P3[q][ch]; if (x + 1 < w) e[j + 4 + ch] += er * 7 / 16; if (y + 1 < h) { if (x) e[j + w * 4 - 4 + ch] += er * 3 / 16; e[j + w * 4 + ch] += er * 5 / 16; if (x + 1 < w) e[j + w * 4 + 4 + ch] += er / 16; } } } }
  else ix = gifenc.applyPalette(id, pal, fmt);
  const ti = tr ? pal.findIndex(p => p[3] === 0) : -1; enc.writeFrame(ix, w, h, { palette: pal, delay, transparent: ti >= 0, transparentIndex: Math.max(0, ti), dispose: ti >= 0 ? 2 : -1, repeat: o.loop === false ? -1 : 0 });
}
/* Objekte eines Bereichs als SVG-Teile, in denen alles Nötige schon gerastert ist.
   flat(teil) entscheidet, ob ein Teil samt Untergrund flach gerechnet wird; ohne Angabe nur bei Mischmodi */
async function flatParts(A, o, flat) {
  const host = document.createElement('div'); host.style.cssText = 'position:fixed;left:-99999px;top:0;width:10px;height:10px;overflow:hidden'; document.body.append(host);
  try {
    const pm = o.cs === 'cmyk', dpi = o.dpi || 300, AO = { ...o, text: false, paper: flat ? !!o.bg : true }, parts = pm ? await rgbFxParts(artHtml(A, AO), dpi) : artHtml(A, AO), shot = async (list, b, bg) => { if (pm) return plateShot(list, b, A, o, !!bg); const q = { x: Math.max(b.x, A.x), y: Math.max(b.y, A.y) }; q.w = Math.min(b.x + b.w, A.x + A.w) - q.x; q.h = Math.min(b.y + b.h, A.y + A.h) - q.y; if (q.w <= 0 || q.h <= 0) return ''; const s = rasterSize(q, dpi), c = await svgCanvas(svgDoc(q, { parts: list, px: [s.w, s.h], bg: bg && list.some(p => p.includes('data-bx')) ? bg : null }), s.w, s.h, bg); return `<image x="${n3(q.x)}" y="${n3(q.y)}" width="${n3(q.w)}" height="${n3(q.h)}" preserveAspectRatio="none" href="${bg && !o.cs ? c.toDataURL('image/jpeg', .94) : c.toDataURL('image/png')}"/>`; };
    const out = []; out.ly = []; out.it = [];
    for (const [i, p] of parts.entries()) {
      out.ly[out.length] = parts.ly[i]; out.it[out.length] = parts.it?.[i]; if (o.skip?.(parts.it?.[i])) { out.push(''); continue; }
      /* Mischmodus: nur den Ausschnitt des Objekts samt Untergrund flach rechnen */
      if (flat ? await flat(p) : p.includes('mix-blend-mode')) { out.push(await shot(parts.slice(0, i + 1), parts.bb[i], flat && !o.bg ? null : o.bg || '#ffffff')); continue; }
      if (!p.includes('data-r')) { out.push(p); continue; }
      host.innerHTML = `<svg xmlns="http://www.w3.org/2000/svg">${p}</svg>`; const root = host.firstChild;
      for (const n of [...root.querySelectorAll('[data-r]')]) { if (!n.isConnected || n.parentNode.closest('[data-r]')) continue; let tr = false; for (let q = n.parentNode; q && q !== root; q = q.parentNode) if (q.getAttribute('transform')) tr = true; void tr; const [x, y, w, h] = n.dataset.b.split(',').map(Number), t = document.createElement('div'); t.innerHTML = `<svg xmlns="http://www.w3.org/2000/svg">${tr ? pm ? await plateShot([n.outerHTML], { x, y, w, h }, { x, y, w, h }, o, false) : await shotLocal(n, { x, y, w, h }, dpi) : await shot([n.outerHTML], { x, y, w, h })}</svg>`; const im = t.firstChild.firstChild; im ? n.replaceWith(im) : n.remove(); }
      out.push(root.innerHTML);
    }
    return out;
  } finally { host.remove(); }
}
/* PDF: Vektoren bleiben Vektoren; nur Filter, Masken und Mischmodi werden gerastert */
async function pdfDoc(areas, o = {}) {
  const { jsPDF } = window.jspdf; let pdf = null; const host = document.createElement('div'); host.style.cssText = 'position:fixed;left:-99999px;top:0;width:10px;height:10px;overflow:hidden'; document.body.append(host);
  try {
    for (const A of areas) {
      const fm = [A.w, A.h], or = A.w > A.h ? 'l' : 'p'; if (!pdf) { pdf = new jsPDF({ unit: 'pt', format: fm, orientation: or, compress: true, putOnlyUsedFonts: true }); pdf.setProperties({ title: doc.name, creator: ANG.name }); } else pdf.addPage(fm, or);
      const out = await flatParts(A, o);
      host.innerHTML = svgDoc(A, { parts: out, bg: o.bg }); const s = host.querySelector('svg'); s.setAttribute('width', A.w); s.setAttribute('height', A.h);
      await pdf.svg(s, { x: 0, y: 0, width: A.w, height: A.h });
    }
    return pdf.output('blob');
  } finally { host.remove(); }
}
async function shotLocal(n, b, dpi) { const s = rasterSize(b, dpi), c = await svgCanvas(svgDoc(b, { parts: [n.outerHTML], px: [s.w, s.h] }), s.w, s.h); return `<image x="${b.x}" y="${b.y}" width="${b.w}" height="${b.h}" preserveAspectRatio="none" href="${c.toDataURL('image/png')}"/>`; }

const FORMATS = { svg: 'SVG', pdf: 'PDF', png: 'PNG', jpg: 'JPEG', webp: 'WebP', gif: 'GIF', tif: 'TIFF', eps: 'EPS', ai: 'Illustrator', dxf: 'DXF', cdr: 'CorelDRAW', psd: 'Photoshop' };
function exportAreas(o) {
  if (o.what === 'pages') return doc.pages.map(p => ({ ...p })); if (o.what === 'out' && doc.out) return [{ ...doc.out, name: 'Ausgabebereich' }];
  if (o.what === 'sel') { const b = o.sel.map(id => find(id)).filter(Boolean).reduce((r, f) => uni(r, visBounds(f.it)), null); return b ? [{ ...b, name: 'Auswahl' }] : []; }
  if (o.what === 'all') { const b = doc.layers.filter(l => l.vis && l.print).flatMap(l => l.items).reduce((r, i) => uni(r, visBounds(i)), null); return b ? [{ ...b, name: 'Zeichnung' }] : []; }
  return [{ ...o.page }];
}
const fname = s => (s || 'Zeichnung').replace(/[\\/:*?"<>|\x00-\x1f]+/g, '_').trim().slice(0, 80) || 'Zeichnung';
const exportFonts = () => Promise.all(doc.layers.flatMap(l => [...walk(l.items)]).flatMap(r => [r.it, ...(r.it.an?.k || []).flatMap(k => [...walk([k.s])].map(w => w.it))]).filter(i => i.type === 'text').map(i => loadFonts(i)));
/* o: {fmt, what, dpi, q, transparent, bg, text, colors, dither, anim, delay, loop, sel, page} */
/* Materialien: als Pfade, als Bild in der Auflösung der Ausgabe, oder (DXF) nur die Umrisse */
let mtChain = Promise.resolve(); /* ein Export nach dem anderen, sonst verstellen sie sich gegenseitig mtMode */
const makeExport = o => { const p = mtChain.then(() => makeExport0(o)); mtChain = p.catch(() => { }); return p; };
async function makeExport0(o) {
  const vec = ['svg', 'pdf', 'eps', 'ai', 'cdr'].includes(o.fmt); mtMode = o.fmt === 'dxf' ? null : { v: vec && o.mat !== 'img' ? 'vec' : 'img', k: vec ? Math.max(4, (o.dpi || 300) / 72) : Math.max(1, (o.dpi || 72) / 72) };
  FLU.dxf = o.fmt === 'dxf'; MU.ex = ['svg', 'dxf', 'ai', 'cdr'].includes(o.fmt); const viZur = await viStill(); AHB = new WeakMap(); try { return await makeExport1(o); } finally { viZur(); AHB = null; FLU.dxf = MU.ex = false; mtMode = null; for (const k of [...MTI.keys()]) if (/\|img/.test(k)) MTI.delete(k); mtStale(); redraw(); }
}
async function makeExport1(o) {
  wetDry();
  await exportFonts(); await nzReady(); await mtReady(); await fluReady(doc, anT(), FLPRE); if (doc.icc) await loadProfile(doc.icc);
  const areas = exportAreas(o); if (!areas.length) throw new Error('Es gibt nichts zu exportieren'); const base = fname(doc.name), bg = o.transparent && !['jpg'].includes(o.fmt) ? null : o.bg || '#ffffff', only = o.what === 'sel' ? o.sel : null;
  if (o.fmt === 'pdf' && o.pcs === 'cmyk') { const x = o.sep || !doc.icc ? '' : o.pstd ?? '', [blob] = await printDoc(areas, { fmt: 'pdf', cs: 'cmyk', dpi: o.dpi, bg: null, only, bleed: o.bleed, marks: o.marks, bars: o.bars, kop: o.kop, x, sep: o.sep }); return { name: base + (o.sep ? '-Farbauszuege' : '') + '.pdf', blob, info: o.sep ? 'Farbauszüge: ' + blob.inks.map(n => PROCDE[n] || n).join(', ') : ({ x4: 'PDF/X-4', x1: 'PDF/X-1a' }[x] || 'CMYK') + (blob.inks.length ? ' mit ' + blob.inks.join(', ') : '') }; }
  if (o.fmt === 'pdf') { let b = await pdfDoc(areas, { dpi: o.dpi, bg: o.transparent ? null : o.bg, only }); const pw = o.pw || o.pwo; if (pw) b = await pdfSperr(b, o.pw, o.pwo, { druck: o.pwd, kopie: o.pwk, aendern: o.pwa }); return { name: base + '.pdf', blob: b, info: pw ? 'mit Passwort' : '' }; }
  if (o.fmt === 'gif' && o.anim) {
    const enc = gifenc.GIFEncoder(); let fr = []; const A = areas[0], S = rasterSize(A, o.dpi), L = doc.layers.filter(l => l.vis && l.print);
    if (o.anim === 'pages') fr = doc.pages.map(p => ({ a: { x: p.x, y: p.y, w: A.w, h: A.h } })); else if (o.anim === 'build') fr = L.map((l, i) => ({ a: A, layers: L.slice(0, i + 1).map(q => q.id) })); else fr = L.map(l => ({ a: A, layers: [l.id] }));
    for (const f of fr) gifFrame(enc, await svgCanvas(svgDoc(f.a, { layers: f.layers, only, px: [S.w, S.h] }), S.w, S.h, bg), { ...o, transparent: !bg }, o.delay || 200); enc.finish(); return { name: base + '.gif', blob: new Blob([enc.bytes()], { type: 'image/gif' }), info: fr.length + ' Bilder' };
  }
  const files = [];
  for (const A of areas) {
    let blob, info = '', warn = '', fonts; if (['ai', 'dxf', 'cdr'].includes(o.fmt)) ({ blob, info, warn } = await cadExport(A, { ...o, only })); else if (o.fmt === 'psd') ({ blob, info, warn, fonts } = await psdFile(A, { ...o, bg, only })); else if (o.fmt === 'svg') blob = new Blob([svgDoc(A, { text: o.text, bg: o.transparent ? null : bg, only, items: o.items, title: doc.name, named: true })], { type: 'image/svg+xml' });
    else if (o.fmt === 'eps') { blob = (await printDoc([A], { fmt: 'eps', cs: o.ecs, dpi: o.dpi, bg: o.transparent ? null : bg, only, bleed: o.bleed, marks: o.marks, bars: o.bars, kop: o.kop }))[0]; info = o.ecs === 'cmyk' ? 'CMYK' : 'RGB'; }
    else if (o.fmt === 'tif' && o.tcs === 'cmyk') { const r = await tiffCmyk(A, { ...o, only }); blob = r.blob; info = `${r.w} × ${r.h} px · CMYK`; }
    else { const { c, dpi } = await rasterArea(A, o.dpi, { bg, only, items: o.items }); info = `${c.width} × ${c.height} px`; if (o.fmt === 'png') blob = await pngDpi(await toBlob(c, 'image/png'), dpi); if (o.fmt === 'jpg') blob = await jpgDpi(await toBlob(c, 'image/jpeg', o.q / 100), dpi); if (o.fmt === 'webp') blob = await toBlob(c, 'image/webp', o.q / 100); if (o.fmt === 'tif') blob = tiff(c, dpi); if (o.fmt === 'gif') { const e = gifenc.GIFEncoder(); gifFrame(e, c, { ...o, transparent: !bg }, 0); e.finish(); blob = new Blob([e.bytes()], { type: 'image/gif' }); } }
    files.push({ name: (areas.length > 1 ? base + '-' + fname(A.name) : base) + '.' + (o.fmt === 'cdr' ? 'ai' : o.fmt), blob, info, warn, fonts });
  }
  if (files.length === 1) return files[0]; const used = new Set(), z = []; for (const f of files) { let n = f.name, k = 2; while (used.has(n)) n = f.name.replace(/(\.\w+)$/, '-' + k++ + '$1'); used.add(n); z.push({ name: n, data: new Uint8Array(await f.blob.arrayBuffer()) }); } return { name: base + '-' + o.fmt + '.zip', blob: zip(z), info: files.length + ' Dateien', warn: files.map(f => f.warn).find(Boolean), fonts: [...new Set(files.flatMap(f => f.fonts || []))] };
}
/* Datei an den Benutzer geben: im Artefakt über die Download-Funktion, lokal direkt */
let dl; const dlReady = (async () => { dl = window.claude?.use ? await window.claude.use('downloads') : null; })().catch(() => { });
async function saveBlob(name, blob) {
  /* EPS, DXF und Photoshop dürfen aus der Online-Ansicht nicht direkt gespeichert werden, darum als ZIP */
  if (window.claude?.use && /\.(eps|dxf|psd|stl|3mf|glb|js|jsx|md|ase|gpl)$/.test(name)) { blob = zip([{ name, data: new Uint8Array(await blob.arrayBuffer()) }]); name = name.replace(/\.(\w+)$/, '-$1.zip'); }
  if (window.claude?.use) { await Promise.race([dlReady, new Promise(r => setTimeout(r, 4000))]); if (!dl) throw new Error('Speichern ist in dieser Ansicht nicht möglich'); try { await dl.save({ filename: name, data: blob }); return true; } catch (e) { if (e.code === 'declined') return false; throw new Error({ rate_limited: 'Bitte kurz warten und noch einmal versuchen', too_large: 'Die Datei ist zu groß, bitte eine kleinere Auflösung wählen' }[e.code] || 'Speichern nicht möglich: ' + (e.message || e.code)); } }
  const a = document.createElement('a'); a.href = URL.createObjectURL(/\.ai$/.test(name) ? new Blob([blob], { type: 'application/octet-stream' }) : blob); /* sonst hängt mancher Browser .pdf oder .ps an */ a.download = name; document.body.append(a); a.click(); a.remove(); setTimeout(() => URL.revokeObjectURL(a.href), 30000); return true;
}

/* ---------- SVG-Import über paper.js ---------- */
/* Pixelmaße aus dem Kopf von PNG, GIF und JPEG */
function headSize(u) { try { const s = atob(u.slice(u.indexOf(',') + 1, u.indexOf(',') + 1 + 262144).replace(/\s/g, '').slice(0, 262144 - 262144 % 4)), b = i => s.charCodeAt(i), w = i => b(i) * 256 + b(i + 1); if (s.slice(1, 4) === 'PNG') return [w(18), w(22)]; if (s.slice(0, 3) === 'GIF') return [b(6) + b(7) * 256, b(8) + b(9) * 256]; if (b(0) === 255 && b(1) === 216) for (let i = 2; i < s.length - 9;) { if (b(i) !== 255) { i++; continue; } const m = b(i + 1); if (m >= 192 && m <= 207 && ![196, 200, 204].includes(m)) return [w(i + 7), w(i + 5)]; i += 2 + w(i + 2); } } catch { } return null; }
/* Bilder lädt paper.js verzögert und mit falscher Größe. Darum steht beim Einlesen ein Dreieck an ihrer Stelle, seine Ecken geben Lage und Größe an. */
function swapImages(d) {
  const R = new Map(); [...d.querySelectorAll('image')].forEach((n, j) => { const u = (n.getAttribute('href') || n.getAttributeNS('http://www.w3.org/1999/xlink', 'href') || '').trim(); if (!/^data:image\//i.test(u)) return n.remove(); const N = a => parseFloat(n.getAttribute(a) ?? n.style?.[a]) || 0, P0 = headSize(u); let x = N('x'), y = N('y'), w = N('width'), h = N('height'); if (!w && !h) [w, h] = P0 || [100, 100]; else if (!w) w = P0 ? h * P0[0] / P0[1] : h; else if (!h) h = P0 ? w * P0[1] / P0[0] : w;
    const pa = n.getAttribute('preserveAspectRatio') || 'xMidYMid meet'; if (P0 && !/none/.test(pa)) { const q = (/slice/.test(pa) ? Math.max : Math.min)(w / P0[0], h / P0[1]), W = P0[0] * q, H = P0[1] * q, al = (s, k) => new RegExp(s + 'Min').test(pa) ? 0 : new RegExp(s + 'Max').test(pa) ? k : k / 2; x += al('x', w - W); y += al('Y', h - H); w = W; h = H; }
    const p = d.createElementNS('http://www.w3.org/2000/svg', 'polygon'); for (const a of ['transform', 'opacity', 'style', 'clip-path', 'id']) if (n.hasAttribute(a)) p.setAttribute(a, n.getAttribute(a)); if (!p.id) p.id = 'fhbild' + j; p.setAttribute('points', `${x},${y} ${x + w},${y} ${x},${y + h}`); p.setAttribute('fill', '#000'); R.set(p.id, { u, w, h, own: !n.id }); n.replaceWith(p); }); return R;
}
function importSvg(text) {
  const d = new DOMParser().parseFromString(text, 'image/svg+xml'); if (d.querySelector('parsererror') || !d.documentElement.matches('svg')) throw new Error('Keine gültige SVG-Datei');
  d.querySelectorAll('script,foreignObject,iframe,animate,set,style').forEach(n => { if (n.localName !== 'style') n.remove(); }); d.querySelectorAll('*').forEach(n => { for (const a of [...n.attributes]) if (/^on/i.test(a.name) || /href$/i.test(a.name) && !/^(#|data:image\/)/i.test(a.value.trim())) n.removeAttribute(a.name); });
  /* einfache Klassenregeln in Attribute übernehmen */
  for (const st of d.querySelectorAll('style')) { try { const sh = new CSSStyleSheet(); sh.replaceSync(st.textContent.replace(/@import[^;]+;/g, '')); for (const r of sh.cssRules) if (r.selectorText) d.querySelectorAll(r.selectorText).forEach(n => { for (const p of r.style) if (!n.style.getPropertyValue(p)) n.style.setProperty(p, r.style.getPropertyValue(p)); }); } catch { } st.remove(); }
  /* nichts von außen nachladen: Verweise in url(), image-set() und mit CSS-Schreibweise \\ entfernen */
  const ext = v => /url\(\s*["']?(?!#|data:image\/)|image-set|src\(/i.test(v); d.querySelectorAll('*').forEach(n => { for (const a of [...n.attributes]) { if (a.name === 'style') { if (n.style) for (const p of [...n.style]) if (ext(n.style.getPropertyValue(p))) n.style.removeProperty(p); if (!n.style || /\\/.test(n.getAttribute('style') || '')) n.removeAttribute('style'); } else if (ext(a.value) || /\\/.test(a.value) && !/^(id|class|d|points)$|href$|name$|font-family$/.test(a.name)) n.removeAttribute(a.name); } });
  const s = d.documentElement, vb = (s.getAttribute('viewBox') || '').split(/[\s,]+/).map(Number), len = v => { const m = /^([\d.]+)\s*(px|pt|mm|cm|in)?$/.exec(v || ''); return m ? m[1] * (UNITS[m[2] || 'px']) : 0; }, W = len(s.getAttribute('width')), k = vb.length === 4 && vb[2] && W ? W / vb[2] : .75, vx = vb.length === 4 ? vb[0] : 0, vy = vb.length === 4 ? vb[1] : 0; for (const a of ['width', 'height', 'viewBox', 'x', 'y']) s.removeAttribute(a);
  const IMG = swapImages(d), root = paper.project.importSVG(s, { insert: false, expandShapes: true, applyMatrix: true }), op = c => c ? { color: '#' + c.toCSS(true).replace('#', ''), alpha: c.alpha } : null;
  const attrs = i => { const r = [], f = i.fillColor, b = i.bounds; if (f) { if (f.type === 'gradient' && f.gradient) { const st = f.gradient.stops.map((q, j, A) => [q.offset ?? j / (A.length - 1 || 1), q.color.toCSS(true), q.color.alpha]), n = p => [(p.x - b.x) / (b.width || 1), (p.y - b.y) / (b.height || 1)]; r.push(gradient(f.gradient.radial ? 'radial' : 'linear', st, [...n(f.origin), ...n(f.destination)])); } else { const q = op(f); r.push(solid(q.color, q.alpha)); } } if (i.strokeColor && i.strokeWidth) { const q = op(i.strokeColor.type === 'gradient' ? i.strokeColor.gradient.stops[0].color : i.strokeColor); r.push({ ...stroke(q.color, i.strokeWidth * k), alpha: q.alpha, cap: i.strokeCap || 'butt', join: i.strokeJoin || 'miter', dash: (i.dashArray || []).map(v => n3(v * k)).join(' ') }); } return r; };
  const M = mul(mS(k, k), mT(-vx, -vy)), conv = i => {
    const ex = { op: i.opacity, bm: i.blendMode || 'normal', ...(i.name ? { name: i.name } : {}) };
    const im = i instanceof paper.Path && !i.clipMask && i.name && i.segments.length === 3 && (IMG.get(i.name) || IMG.get(i.name.replace(/ \d+$/, ''))); if (im) { const [a, b, c] = i.segments.map(s => s.point), id = uid(); assets[id] = im.u; if (im.own) delete ex.name; return mk('image', { asset: id, w: im.w, h: im.h, m: mul(M, [(b.x - a.x) / im.w, (b.y - a.y) / im.w, (c.x - a.x) / im.h, (c.y - a.y) / im.h, a.x, a.y]) }, [], ex); }
    if (i instanceof paper.Path || i instanceof paper.CompoundPath) { if (i.clipMask) return null; const subs = fromPaper(i); return subs.length ? mkPath(tfSubs(M, subs), attrs(i), { ...ex, fr: i.fillRule, ...(i.fillColor && subs.some(s => !s.closed) ? { offen: 1 } : {}) }) : null; }
    if (i instanceof paper.Raster) { const src = i.source; if (!/^data:/.test(src || '')) return null; const id = uid(); assets[id] = src; const m = i.matrix, w = i.width || 100, h = i.height || 100; return mk('image', { asset: id, w, h, m: mul(M, mul([m.a, m.b, m.c, m.d, m.tx, m.ty], mT(-w / 2, -h / 2))) }, [], ex); }
    if (i instanceof paper.PointText) { const m = i.matrix; loadFont('Inter', 'Regular'); return xf(mk('text', { text: i.content, font: FONTS[i.fontFamily] ? i.fontFamily : 'Inter', style: /bold|[6-9]00/.test(i.fontWeight) ? 'Bold' : 'Regular', size: i.fontSize || 12, lead: 1.2, track: 0, align: { center: 'c', right: 'r' }[i.justification] || 'l', m: [m.a, m.b, m.c, m.d, m.tx, m.ty] }, attrs(i).map(a => a), ex), M); }
    if (i.children) { const cl = i.children.find(c => c.clipMask), items = i.children.map(conv).filter(Boolean); if (!items.length) return null; if (!cl && items.length === 1 && i.opacity === 1) return items[0]; return mk('group', { items, ...(cl ? { clip: mkPath(tfSubs(M, fromPaper(cl)), []) } : {}) }, [], ex); } return null;
  };
  const r = conv(root); if (!r) throw new Error('In der SVG-Datei wurde nichts Zeichenbares gefunden'); return r;
}
