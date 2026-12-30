'use strict';
/* Schreiben als Photoshop-Datei (.psd). Das Dateiformat schreibt ag-psd (lib/agpsd.js, MIT).
   Zeichenebenen und Gruppen werden Ebenengruppen, jedes Objekt wird eine Ebene. Einfache Formen und einfacher Text bleiben bearbeitbar,
   alles andere kommt als Pixel. Das Gesamtbild liegt zusätzlich bei, Programme ohne Ebenen zeigen dieses. */
const PSW = { ebenen: 700, px: 260e6 }; /* mehr Ebenen oder Pixel verkraften Browser und Photoshop schlecht */
const PSBACK = Object.fromEntries(Object.entries(PSBM).filter(([k, v]) => !v[1] && k !== 'pass through').map(([k, v]) => [v[0], k]));
const psRgb = h => { const [r, g, b] = hex2rgb(h); return { r, g, b }; };
/* Pfad in Bildpunkten; Reihenfolge der Punkte: Griff davor, Anker, Griff danach */
const psPaths = (subs, eo, X, Y, k) => subs.map((s, i) => ({ open: !s.closed, operation: i ? undefined : 'combine', fillRule: eo ? 'even-odd' : 'non-zero', knots: s.pts.map(p => { const x = (p.x - X) * k, y = (p.y - Y) * k; return { linked: !!p.t, points: [x + p.ix * k, y + p.iy * k, x, y, x + p.ox * k, y + p.oy * k] }; }) }));
/* Einstellungsebene: Umkehrung von adjFx in photoshop.js. null = Photoshop kennt die Korrektur so nicht */
function psAdj(f) {
  switch (f.t) {
    case 'bricon': return { type: 'brightness/contrast', brightness: f.br, contrast: f.co, meanValue: 127, useLegacy: false, labColorOnly: false, auto: false };
    case 'levels': return { type: 'levels', channels: ['m', 'r', 'g', 'b'].map(c => c === f.ch ? { shadowInput: Math.round(f.b), highlightInput: Math.round(f.w), shadowOutput: Math.round(f.ob), highlightOutput: Math.round(f.ow), midtoneInput: f.g } : { shadowInput: 0, highlightInput: 255, shadowOutput: 0, highlightOutput: 255, midtoneInput: 1 }) };
    case 'curves': return { type: 'curves', channels: ['m', 'r', 'g', 'b'].map(c => (f.c[c] || LIN()).map(p => ({ input: Math.round(p[0]), output: Math.round(p[1]) }))) };
    case 'expo': return { type: 'exposure', exposure: f.ev, offset: f.ofs || 0, gamma: f.g };
    case 'vib': return { type: 'vibrance', vibrance: Math.round(f.vib), saturation: Math.round(f.sat) };
    case 'huesat': { const h = Math.round(f.h), v = { hue: f.col ? (h + 360) % 360 : h, saturation: Math.round(f.col ? (f.s + 100) / 2 : f.s), lightness: Math.round(f.l) }, z = { hue: 0, saturation: 0, lightness: 0 }, r = a => ({ a, b: a + 30, c: a + 60, d: a + 90, ...z }), w = a => { const q = r(a); for (const k of 'abcd') q[k] = (q[k] + 360) % 360; return q; }; return { type: 'hue/saturation', colorize: !!f.col, colorization: f.col ? v : { hue: 0, saturation: 25, lightness: 0 }, master: f.col ? z : v, reds: w(-45), yellows: w(15), greens: w(75), cyans: w(135), blues: w(195), magentas: w(255) }; }
    case 'balance': { const q = k => ({ cyanRed: Math.round(f[k + 1]), magentaGreen: Math.round(f[k + 2]), yellowBlue: Math.round(f[k + 3]) }); return { type: 'color balance', shadows: q('s'), midtones: q('m'), highlights: q('h'), preserveLuminosity: false }; }
    case 'negativ': return f.amt === 100 ? { type: 'invert' } : null;
    case 'poster': return { type: 'posterize', levels: Math.round(f.k) };
  } return null;
}
async function psdFile(A, o) {
  const X = await loadPsdLib(), S = rasterSize(A, o.dpi || 150), kx = S.w / A.w, ky = S.h / A.h, note = { merged: 0 }; let sum = 0, tick = 0;
  /* Bild eines SVG-Stücks, auf ganze Bildpunkte gelegt und auf den Bereich beschnitten */
  const shot = async (h, b) => {
    const x0 = Math.max(0, Math.floor((b.x - A.x) * kx) - 1), y0 = Math.max(0, Math.floor((b.y - A.y) * ky) - 1), x1 = Math.min(S.w, Math.ceil((b.x + b.w - A.x) * kx) + 1), y1 = Math.min(S.h, Math.ceil((b.y + b.h - A.y) * ky) + 1), w = x1 - x0, H = y1 - y0; if (!(w > 0 && H > 0)) return null;
    sum += w * H; if (++tick % 25 === 0) await new Promise(r => setTimeout(r)); return { left: x0, top: y0, right: x1, bottom: y1, canvas: await svgCanvas(svgDoc({ x: A.x + x0 / kx, y: A.y + y0 / ky, w: w / kx, h: H / ky }, { parts: [].concat(h), px: [w, H] }), w, H) };
  };
  const plain = it => ({ ...it, op: 1, bm: 'normal', hide: false }), html = (it, C) => mtSplit(renderItem(plain(it), C)).join(''), box = it => visBounds(it) || (bounds(it) && grow(bounds(it), 1)), fxOf = it => (it.fx || []).filter(f => !f.off);
  const base = (it, name) => ({ name: (it.name || spT(name || ebName(it))).slice(0, 200), opacity: clamp(it.op ?? 1, 0, 1), blendMode: PSBACK[it.bm] || 'normal', hidden: !!it.hide });
  const lensIn = it => !it.adjl && /"t":"lens"/.test(JSON.stringify(it.items ? it.items : it.attrs || []));
  const adjOf = it => { const F = fxOf(it); if (F.length !== 1 && (F.length === 0 || mkOn(it) || (it.op ?? 1) < .999 || it.bm && it.bm !== 'normal')) return null; const L = F.map(psAdj); return L.every(Boolean) ? L : null; };
  const isGrp = it => it.type === 'group' && !fxOf(it).length;
  /* kann die Gruppe als Ebenengruppe stehen bleiben? */
  const native = it => it.adjl ? !!adjOf(it) : isGrp(it) ? it.items.every(native) : !lensIn(it) && !(it.items && adjIn(it.items));
  const count = L => L.reduce((n, it) => n + (isGrp(it) && native(it) ? 1 + count(it.items) : 1), 0);
  const maskOf = async (it, cut) => { const m = mkOn(it), b = (m || cut) && box({ ...it, fx: [] }); if (!b) return null; const w = cut ? `<path d="${toD(geo(it))}" fill="#fff"/>` : `<rect x="${b.x - 4}" y="${b.y - 4}" width="${b.w + 8}" height="${b.h + 8}" fill="#fff"/>`, h = m ? maskWrap(w, m, b, it.id) : w, s = await shot(h, b); if (!s) return null; const g = s.canvas.getContext('2d'), d = g.getImageData(0, 0, s.canvas.width, s.canvas.height), q = d.data; for (let i = 0; i < q.length; i += 4) { q[i] = q[i + 1] = q[i + 2] = q[i + 3]; q[i + 3] = 255; } g.putImageData(d, 0, 0); return { ...s, defaultColor: 0 }; };
  const color = h => ({ type: 'color', color: psRgb(h) }), px = v => ({ units: 'Pixels', value: v });
  /* Form mit einer Farbe und höchstens einer einfachen Linie */
  const shapeOf = it => {
    if (it.type === 'text' || it.type === 'image' || !isLeaf(it) || fxOf(it).length) return null; const at = it.attrs.filter(a => a.on), f = at.filter(a => a.k === 'fill'), s = at.filter(a => a.k === 'stroke'); if (f.length > 1 || s.length > 1 || !at.length || f[0] && s[0] && at.indexOf(f[0]) > at.indexOf(s[0])) return null; if (f[0] && f[0].t !== 'solid' || s[0] && (s[0].t !== 'basic' || s[0].wp || s[0].as || s[0].ae || s[0].inn) || at.some(a => a.ovp)) return null; if (f[0] && s[0] && at.some(a => (a.alpha ?? 1) < 1)) return null;
    const G = geo(it); if (!G.length || G.reduce((n, q) => n + q.pts.length, 0) > 4000 || f[0] && !it.fo && G.some(q => !q.closed)) return null; const al = (f[0] || s[0]).alpha ?? 1, a = s[0], w = a ? a.width * kx : 1;
    return { al, vectorMask: { paths: psPaths(G, it.fr !== 'nonzero', A.x, A.y, kx) }, vectorFill: color(f[0]?.color || '#ffffff'), vectorStroke: { strokeEnabled: !!a, fillEnabled: !!f[0], lineWidth: px(w), lineDashOffset: px(0), miterLimit: a?.miter || 4, lineCapType: a?.cap || 'butt', lineJoinType: a?.join || 'miter', lineAlignment: 'center', scaleLock: false, strokeAdjust: false, lineDashSet: a ? String(a.dash || '').split(/[\s,]+/).filter(Boolean).map(v => ({ units: 'None', value: a.width ? v / a.width : 0 })) : [], blendMode: 'normal', opacity: 1, content: color(a?.color || '#000000'), resolution: S.dpi } };
  };
  const textOf = it => {
    if (it.type !== 'text' || it.path || it.shape || it.link || it.chain?.length || it.runs?.length || it.paras?.some(Boolean) || it.caps || it.shift || it.cols > 1 || fxOf(it).length || !it.text?.trim() || /\t/.test(it.text)) return null; const at = it.attrs.filter(a => a.on); if (at.length !== 1 || at[0].k !== 'fill' || at[0].t !== 'solid') return null;
    const e = pick(it.font, it.style), n = e.font?.names?.postScriptName, ps = n?.en || (n && Object.values(n)[0]) || it.font.replace(/ /g, '') + '-' + it.style, L = layoutText(it), m = it.m, bx = it.w ? [0, 0, it.w * kx, (it.h || L.box?.h || it.size * 1.5) * kx] : null;
    return { al: at[0].alpha ?? 1, text: { text: it.text, transform: [m[0], m[1], m[2], m[3], (m[4] - A.x) * kx, (m[5] - A.y) * ky], antiAlias: 'smooth', orientation: 'horizontal', style: { font: { name: ps }, fontSize: it.size * kx, fillColor: psRgb(at[0].color), tracking: Math.round(it.track || 0), horizontalScale: (it.hs || 100) / 100, verticalScale: 1, autoLeading: false, leading: (it.lead || 1.2) * it.size * kx, underline: !!it.ul, strikethrough: !!it.so }, paragraphStyle: { justification: { l: 'left', r: 'right', c: 'center', j: 'justify-left' }[it.align] || 'left', firstLineIndent: (it.ind || 0) * kx, startIndent: (it.ml || 0) * kx, endIndent: (it.mr || 0) * kx, spaceBefore: (it.sb || 0) * kx, spaceAfter: (it.sa || 0) * kx }, ...(bx ? { shapeType: 'box', boxBounds: bx } : { shapeType: 'point', pointBase: [0, 0] }) } };
  };
  const pixel = async (it, C, name) => { const b = box(it), s = b && await shot(html(it, C), b); return s && { ...base(it, name), ...s }; };
  const layerOf = async (it, C) => {
    const b = box(it); if (!b || !it.adjl && !hits(b, A)) return [];
    if (it.adjl) { const L = adjOf(it), g = bounds(it), full = g && g.x <= A.x + .5 && g.y <= A.y + .5 && g.x + g.w >= A.x + A.w - .5 && g.y + g.h >= A.y + A.h - .5, m = await maskOf(it, !full); return L.map((a, i) => ({ ...base(it, 'Korrektur'), adjustment: a, ...(m ? { mask: m } : {}) })); }
    if (isGrp(it) && native(it)) {
      const m = await maskOf(it), c = it.clip, kids = await layers(it.items, C); if (!kids.length && !c) return []; const g = { ...base(it, 'Gruppe'), opened: false, children: kids }; if (g.opacity > .999 && g.blendMode === 'normal' && !it.iso && !m) g.blendMode = 'pass through'; if (m) g.mask = m; if (!c) return [g];
      /* in Form eingefügt: Form als Vektormaske, ihre eigene Füllung und Linie als Ebenen darunter und darüber */
      const V = { paths: psPaths(geo(c), c.fr !== 'nonzero', A.x, A.y, kx) }, at = (c.attrs || []).filter(a => a.on), part = async k => { const L = at.filter(a => a.k === k), q = L.length && { ...c, attrs: L, fx: [], id: uid() }; return q ? layerOf(q, C) : []; }, dn = await part('fill'), up = await part('stroke');
      if (!dn.length && !up.length) { g.vectorMask = V; return [g]; } return [{ ...g, children: [...dn, { name: spT('Inhalt'), opacity: 1, blendMode: 'pass through', opened: false, children: kids, vectorMask: V }, ...up] }];
    }
    const T = textOf(it) || shapeOf(it), m = !fxOf(it).length && await maskOf(it), bare = m ? { ...it, mask: null } : it, l = await pixel(bare, C); if (!l) return []; if (m) l.mask = m; if (!T) return [l];
    const { al, ...v } = T; if (al < .999) { const at = clone(bare.attrs); at.forEach(a => { a.alpha = 1; }); const s = await pixel({ ...bare, attrs: at }, C); Object.assign(l, s, { opacity: l.opacity * al }); } return [{ ...l, ...v }];
  };
  const layers = async (L, C) => { const out = []; for (const it of L) out.push(...await layerOf(it, C)); return out; };

  const root = [], C0 = { below: [] };  if (o.bg) { const c = cvs(S.w, S.h); c.g.fillStyle = o.bg; c.g.fillRect(0, 0, S.w, S.h); root.push({ name: spT('Hintergrund'), left: 0, top: 0, right: S.w, bottom: S.h, canvas: c }); }
  for (const p of doc.pages) if (hits(p, A)) { const h = masterHtml(p, C0); if (h) { C0.below.push(h); const s = await shot(h, p); if (s) root.push({ name: spT('Musterseite'), ...s }); } }
  const LY = doc.layers.map(l => ({ l, L: l.items.filter(it => (!o.only || o.only.includes(it.id)) && (it.adjl || box(it) && hits(box(it), A))) })).filter(q => q.L.length && (q.l.vis || !o.only) && q.l.print), all = LY.reduce((n, q) => n + count(q.L), 0), tops = LY.reduce((n, q) => n + q.L.length, 0), lvl = all <= PSW.ebenen ? 0 : tops <= PSW.ebenen ? 1 : 2; if (lvl) note.merged = lvl;
  for (const { l, L } of LY) {
    const kids = [], C = l.vis ? C0 : { below: [] }; let pack = [];
    for (const it of L) {
      const h = l.vis && !it.hide ? mtSplit(renderItem(it, C)) : [], bake = !native(it); if (sum > PSW.px && !note.merged) note.merged = 1; const all1 = lvl === 2 || sum > PSW.px;
      if (bake) { await flush(); const p = await pixel(it, C, it.adjl ? 'Korrektur (eingerechnet)' : ''); if (p) kids.push(p); note.baked = 1; }
      else if (it.adjl) { await flush(); kids.push(...await layerOf(it, C)); }
      else if (all1) pack.push(...h); else if (lvl === 1) { const p = await pixel(it, C); if (p) kids.push(p); } else kids.push(...await layerOf(it, C));
      if (l.vis && !it.hide) { C0.below.push(...h); if (it.adjl) adjCol(it, C0.below); }
    }
    async function flush() { if (!pack.length) return; const s = await shot(pack, A); pack = []; if (s) kids.push({ name: l.name, ...s }); }
    await flush(); if (kids.length) root.push({ name: l.name || 'Ebene', opacity: 1, blendMode: 'pass through', opened: true, hidden: !l.vis, children: kids });
  }
  if (!root.length || !LY.length && root.length === (o.bg ? 1 : 0)) throw new Error('Es gibt nichts zu exportieren');
  const { c } = await rasterArea(A, o.dpi || 150, { bg: o.bg, only: o.only }), gd = (doc.guides || []).map(g => ({ direction: g.o === 'v' ? 'vertical' : 'horizontal', location: g.o === 'v' ? (g.p - A.x) * kx : (g.p - A.y) * ky })).filter(g => g.location >= 0 && g.location <= (g.direction === 'vertical' ? S.w : S.h));
  const u = X.writePsdUint8Array({ width: S.w, height: S.h, channels: 3, bitsPerChannel: 8, colorMode: 3, children: root, canvas: c, imageResources: { resolutionInfo: { horizontalResolution: S.dpi, horizontalResolutionUnit: 'PPI', widthUnit: 'Centimeters', verticalResolution: S.dpi, verticalResolutionUnit: 'PPI', heightUnit: 'Centimeters' }, ...(gd.length ? { gridAndGuidesInformation: { grid: { horizontal: 576, vertical: 576 }, guides: gd } } : {}) } }, { generateThumbnail: true, trimImageData: true, noBackground: !o.bg });
  let n = 0; (function f(L) { for (const l of L) { n++; if (l.children) f(l.children); } })(root);
  return { blob: new Blob([u], { type: 'image/vnd.adobe.photoshop' }), info: `${n} Ebenen · ${S.w} × ${S.h} px`, warn: [note.merged && 'Die Zeichnung ist sehr groß, darum sind Objekte zusammengefasst.', note.baked && 'Lupen und einige Korrekturen sind fest eingerechnet.'].filter(Boolean).join(' ') };
}
