'use strict';
/* Ebenenmasken wie in Photoshop. Eine Maske hängt an einem Objekt: it.mask = { a: Eintrag in assets (Graustufen), w, h, m: Lage,
   pw, ph: Pixel, bg: Wert außerhalb, den: Dichte, fth: weiche Kante, lk: bewegt sich mit, off, g: Verlauf }. Weiß zeigt, Schwarz verdeckt. */
const MKC = new Map(), MKMAX = 1600; let mkL = null, mkClip = null, mkCv = null, mkCvKey = '', mkTick = 0;
Object.assign(ui.opt, { mkV: 'hide', mkRed: false, mkGt: 'lin', mkAdd: false });
const mkTool = () => ui.tool.startsWith('mk_'), mkOn = it => it?.mask && !it.mask.off && assets[it.mask.a] ? it.mask : null;
const mkRect = (q, f) => `<rect x="${n3(q.x)}" y="${n3(q.y)}" width="${n3(q.w)}" height="${n3(q.h)}" fill="${f}"/>`;
/* Inhalt der Maske als SVG-Text. Ohne Farbfilter, damit CMYK und Schmuckfarben darunter erhalten bleiben */
function mkInner(k, B, id = '') {
  const f = k.fth || 0, G = grow(B, 3 * f + 1), j = nid(); let h; if (k.g) { const q = [...k.g.a, ...k.g.b].map(n3), t = `gradientUnits="userSpaceOnUse" gradientTransform="matrix(${k.m.map(v => +v.toFixed(5)).join(' ')})"`, st = '<stop offset="0" stop-color="#ffffff"/><stop offset="1" stop-color="#000000"/>', gi = nid(); h = (k.g.t === 'rad' ? `<radialGradient id="${gi}" ${t} cx="${q[0]}" cy="${q[1]}" r="${n3(Math.max(.1, Math.hypot(q[2] - q[0], q[3] - q[1])))}">${st}</radialGradient>` : `<linearGradient id="${gi}" ${t} x1="${q[0]}" y1="${q[1]}" x2="${q[2]}" y2="${q[3]}">${st}</linearGradient>`) + mkRect(G, `url(#${gi})`); } else h = mkRect(G, k.bg || '#ffffff') + `<image${id ? ` data-mk="${id}"` : ''} href="${assets[k.a]}" width="${n3(k.w)}" height="${n3(k.h)}" preserveAspectRatio="none" transform="matrix(${k.m.map(v => +v.toFixed(5)).join(' ')})"/>`;
  if (f) h = `<filter id="${j}" filterUnits="userSpaceOnUse" x="${n3(G.x)}" y="${n3(G.y)}" width="${n3(G.w)}" height="${n3(G.h)}" color-interpolation-filters="sRGB"><feGaussianBlur stdDeviation="${n3(f / 2)}"/></filter><g filter="url(#${j})">${h}</g>`;
  const d = k.den ?? 100; return d < 100 ? mkRect(B, '#ffffff') + `<g opacity="${n3(d / 100)}">${h}</g>` : h;
}
function maskWrap(h, k, b, id) { const B = grow(b, 2), i = nid(); return rgbaR(B, `<defs><mask id="${i}" maskUnits="userSpaceOnUse" x="${n3(B.x)}" y="${n3(B.y)}" width="${n3(B.w)}" height="${n3(B.h)}">${mkInner(k, B, id)}</mask></defs><g mask="url(#${i})">${h}</g>`); }
/* Schein, Schatten und Relief folgen der maskierten Form, alle anderen Effekte liegen unter der Maske */
const STYLEFX = new Set(['shadow', 'glow', 'inshadow', 'inglow', 'bevel']);

/* ---------- Leinwand der Maske ---------- */
function mkKeep(id, c) { MKC.delete(id); MKC.set(id, c); while (MKC.size > 6) MKC.delete(MKC.keys().next().value); return c; }
async function mkGet(k) { if (MKC.has(k.a)) return MKC.get(k.a); const im = new Image(); im.src = assets[k.a]; await im.decode(); const c = cvs(k.pw || im.naturalWidth, k.ph || im.naturalHeight, true); c.g.drawImage(im, 0, 0, c.width, c.height); return mkKeep(k.a, c); }
const mkWarm = it => { if (it?.mask && !MKC.has(it.mask.a) && assets[it.mask.a]) void mkGet(it.mask).then(() => redraw(), () => { }); };
function mkStore(c) { const id = uid(); assets[id] = c.toDataURL('image/png'); mkKeep(id, c); BMLOG.push(id); return id; }
/* Lage und Auflösung einer neuen Maske: bei Bildern das Bild und zwei Pixel Rand (sonst blitzt die Kante durch), sonst der sichtbare Bereich */
function mkFrame(it) {
  if (it.type === 'image') { const c = BM.get(it.asset)?.c, W = c?.width || it.w / .75, H = c?.height || it.h / .75, k = Math.min(1, MKMAX / Math.max(W, H)); const pw = Math.max(8, Math.round(W * k)), ph = Math.max(8, Math.round(H * k)), x = it.w / pw * 2, y = it.h / ph * 2; return { m: mul(it.m, mT(-x, -y)), w: it.w + 2 * x, h: it.h + 2 * y, pw: pw + 4, ph: ph + 4 }; }
  const b = grow(visBounds(it) || bounds(it), 2), k = Math.min(3, MKMAX / Math.max(b.w, b.h)); return { m: mT(b.x, b.y), w: b.w, h: b.h, pw: Math.max(8, Math.round(b.w * k)), ph: Math.max(8, Math.round(b.h * k)) };
}
const mkFlat = (F, col) => { const c = cvs(F.pw, F.ph, true); c.g.fillStyle = col; c.g.fillRect(0, 0, c.width, c.height); return c; };
function mkSet(it, c, F, bg = '#ffffff', x = {}) { it.mask = { a: mkStore(c), w: F.w, h: F.h, m: F.m, pw: c.width, ph: c.height, bg, den: 100, fth: 0, lk: true, ...x }; }
const mkIt = k => ({ id: 'maske', type: 'image', asset: k.a, w: k.w, h: k.h, m: k.m });
/* Ein Objekt für die Maske: das ausgewählte oder das unter dem Zeiger */
function mkTarget(e) {
  let s = S(); if (s.length !== 1) { const h = e && hitTest(e); if (!h) { toast(s.length > 1 ? 'Bitte nur ein Objekt auswählen oder die Objekte zuerst gruppieren' : 'Bitte zuerst das Objekt anklicken, das eine Maske bekommen soll'); return null; } select([h.id]); s = S(); }
  if (s[0].type === 'conn') { toast('Verbindungslinien können keine Maske haben'); return null; } return s[0];
}
function mkBegin(e) {
  const it = mkTarget(e); if (!it) return null; let c; if (it.mask) { c = MKC.get(it.mask.a); if (!c) { mkWarm(it); toast('Die Maske wird noch geladen, bitte gleich noch einmal'); return null; } delete it.mask.off; if (it.mask.g) { it.mask = { ...it.mask }; delete it.mask.g; } draw(); }
  else { const F = mkFrame(it); c = mkFlat(F, '#ffffff'); mkSet(it, c, F); draw(); } const w = cvs(c.width, c.height, true); w.g.drawImage(c, 0, 0);
  return mkL = { id: it.id, it: mkIt(it.mask), b: { c: w }, c: w, base: c, sel: null, last: null, rest: 0, op: 1 };
}
/* Vorschau während des Ziehens: nur das Maskenbild in der Zeichnung austauschen */
function mkLive() {
  const L = mkL; if (!L) return; mkTick++; if (L.busy) { L.more = 1; return; } L.busy = 1; const k = Math.min(1, 900 / Math.max(L.c.width, L.c.height)); let c = L.c; if (k < 1) { c = cvs(Math.round(c.width * k), Math.round(c.height * k)); c.g.drawImage(L.c, 0, 0, c.width, c.height); }
  const u = c.toDataURL('image/png'), im = new Image(); im.src = u; im.decode().catch(() => { }).then(() => { L.busy = 0; if (mkL !== L) return; gLay.querySelectorAll(`[data-mk="${L.id}"]`).forEach(n => n.setAttribute('href', u)); if (L.more) { L.more = 0; mkLive(); } });
}
function mkDone(x) { const L = mkL; mkL = null; D = null; if (!L) return; const it = find(L.id)?.it; if (!it?.mask) return; it.mask.a = mkStore(L.c); delete it.mask.g; Object.assign(it.mask, x); commit(); bmTrim(); }
function mkAbort() { const L = mkL; mkL = null; if (L) nodes.delete(L.id); }

/* ---------- Werkzeuge ---------- */
const mkRing = () => { if (!bmAt) return ''; const s = toS(bmAt.x, bmAt.y), r = ui.opt.bmS * .75 * view.z / 2; return r > 2 ? `<circle cx="${s.x}" cy="${s.y}" r="${r}" class="brw"/><circle cx="${s.x}" cy="${s.y}" r="${r}" class="brk"/>` : ''; };
const mkEnds = it => { const g = it?.mask?.g; return g ? [ap(it.mask.m, ...g.a), ap(it.mask.m, ...g.b)] : null; };
function mkGrad(L, a, b) {
  const g = L.c.g, p = toPix(L.it, L.c, a), q = toPix(L.it, L.c, b), G = L.gt === 'rad' ? g.createRadialGradient(p.x, p.y, 0, p.x, p.y, Math.max(1, Math.hypot(q.x - p.x, q.y - p.y))) : g.createLinearGradient(p.x, p.y, q.x, q.y);
  G.addColorStop(0, '#ffffff'); G.addColorStop(1, '#000000'); g.globalCompositeOperation = 'source-over'; if (L.add) g.drawImage(L.base, 0, 0); g.globalCompositeOperation = L.add ? 'multiply' : 'source-over'; g.fillStyle = G; g.fillRect(0, 0, L.c.width, L.c.height); g.globalCompositeOperation = 'source-over'; mkLive();
}
Object.assign(T, {
  mk_brush: { n: 'Maske malen', key: '', ring: true, opts: 'mkBrush', tip: 'Über ein Objekt malen: „verdecken“ blendet weich aus, „zeigen“ holt zurück. Alt vertauscht beides, solange gedrückt. Taste X wechselt. Das Objekt selbst bleibt unverändert.',
    move(e) { bmAt = e.p; redraw(); }, leave() { bmAt = null; },
    down(e) { bmAt = e.p; const L = mkBegin(e); if (!L) return; D = { k: 'mk' }; L.op = ui.opt.bmOp / 100; L.col = (ui.opt.mkV === 'show') !== !!e.alt ? '#ffffff' : '#000000'; L.lay = cvs(L.c.width, L.c.height); this.drag(e); },
    drag(e) { bmAt = e.p; const L = mkL; if (!L) return; let p = e.p; if (e.sh && L.p0) p = snap45(L.p0, p); L.p0 ||= p; layDab(L, toPix(L.it, L.c, p), e); mkLive(); redraw(); }, up() { mkL ? mkDone() : D = null; }, overlay: mkRing },
  mk_grad: { n: 'Verlaufsmaske', key: '', opts: 'mkGrad', tip: 'Über das Objekt ziehen: Am Anfang bleibt es sichtbar, zum Ende hin blendet es aus. Die beiden Punkte lassen sich danach verschieben. Umschalt rastet den Winkel ein.',
    down(e) { const it0 = S().length === 1 ? S()[0] : null, E = mkEnds(it0); let i = -1; const gt0 = it0?.mask?.g?.t; if (E) i = E.findIndex(p => len(p, e.p) * view.z < 9); const L = mkBegin(e); if (!L) return; L.gt = i >= 0 ? gt0 : ui.opt.mkGt; L.add = i < 0 && ui.opt.mkAdd; D = { k: 'mk', a: i === 0 ? E[1] : i === 1 ? E[0] : e.p, i, b: e.p }; },
    drag(e) { if (!D || !mkL) return; D.b = e.sh ? snap45(D.a, e.p) : e.p; D.on ||= len(D.a, D.b) * view.z > 3; if (D.on) mkGrad(mkL, ...(D.i === 0 ? [D.b, D.a] : [D.a, D.b])); redraw(); },
    up() { const d = D, L = mkL; if (!d || !L) { D = null; return; } if (!d.on) { mkAbort(); D = null; revert(); return refresh(); } const M = inv(L.it.m), [a, b] = d.i === 0 ? [d.b, d.a] : [d.a, d.b], P2 = p => { const q = ap(M, p.x, p.y); return [q.x, q.y]; }; mkDone(L.add ? {} : { g: { t: L.gt, a: P2(a), b: P2(b) } }); },
    overlay() { let E = null; if (D?.k === 'mk') { if (!D.on) return ''; E = D.i === 0 ? [D.b, D.a] : [D.a, D.b]; } else E = S().length === 1 ? mkEnds(S()[0]) : null; if (!E) return ''; const f = (p, c) => { const s = toS(p.x, p.y); return `<circle cx="${s.x}" cy="${s.y}" r="6" fill="${c}" stroke="#000" stroke-width="1"/><circle cx="${s.x}" cy="${s.y}" r="7.200" fill="none" stroke="#fff" stroke-width="1.200"/>`; }; return OL.line(...E, 'grw') + OL.line(...E, 'gr1') + f(E[0], '#fff') + f(E[1], '#000'); } }
});
/* Rote Anzeige der verdeckten Stellen, bei jedem Neuzeichnen mitgeführt */
function mkOverlay() {
  if (mkL && D?.k !== 'mk') { mkAbort(); redraw(); } const it = S().length === 1 ? S()[0] : null, k = it?.mask; if (!k || !mkTool() || !ui.opt.mkRed || k.off) { if (mkCv) mkCv.style.display = 'none'; return; }
  const c = mkL ? mkL.c : MKC.get(k.a); if (!c) return mkWarm(it); if (!mkCv) { mkCv = cvs(8, 8); mkCv.id = 'mkcv'; stage.insertBefore(mkCv, ov); } const key = k.a + (mkL ? ':' + mkTick : '');
  if (key !== mkCvKey) { mkCvKey = key; const z = Math.min(1, 700 / Math.max(c.width, c.height)); mkCv.width = Math.max(1, Math.round(c.width * z)); mkCv.height = Math.max(1, Math.round(c.height * z)); const g = mkCv.g; g.drawImage(c, 0, 0, mkCv.width, mkCv.height); const I = g.getImageData(0, 0, mkCv.width, mkCv.height), d = I.data; for (let i = 0; i < d.length; i += 4) { d[i + 3] = (255 - d[i]) * .55; d[i] = 230; d[i + 1] = 20; d[i + 2] = 40; } g.putImageData(I, 0, 0); }
  const m = mul([view.z, 0, 0, view.z, -view.x * view.z, -view.y * view.z], mul(k.m, mS(k.w / mkCv.width, k.h / mkCv.height))); mkCv.style.display = ''; mkCv.style.transform = `matrix(${m.join(',')})`;
}
/* Taste X wechselt, Größe wie bei den Bildpinseln */
function mkKey(k, e) {
  if (!mkTool() || e.ctrlKey || e.metaKey || e.altKey) return false; if (k === 'x') { ui.opt.mkV = ui.opt.mkV === 'hide' ? 'show' : 'hide'; refresh(); return true; }
  if (ui.tool === 'mk_brush' && ['+', '-', 'ü', 'ö'].includes(k)) { const up = k === '+' || k === 'ü'; ui.opt.bmS = clamp(Math.round(ui.opt.bmS * (up ? 1.2 : 1 / 1.2)) + (up ? 1 : -1) * (ui.opt.bmS < 6 ? 1 : 0), 1, 600); refresh(); return true; } return false;
}

/* ---------- Befehle ---------- */
const mkHas = () => { const s = S().filter(i => i.mask); if (!s.length) toast('Bitte ein Objekt mit Maske auswählen'); return s; };
const mkGrey = (c, inv1) => { const I = c.g.getImageData(0, 0, c.width, c.height), d = I.data; for (let i = 0; i < d.length; i += 4) { const v = (d[i] * .299 + d[i + 1] * .587 + d[i + 2] * .114) * d[i + 3] / 255; d[i] = d[i + 1] = d[i + 2] = inv1 ? 255 - v : v; d[i + 3] = 255; } c.g.putImageData(I, 0, 0); return c; };
const MKCMD = {
  add(col) { const s = S().filter(i => i.type !== 'conn'); if (!s.length) return toast('Bitte zuerst ein Objekt auswählen'); for (const it of s) { const F = mkFrame(it); mkSet(it, mkFlat(F, col), F, col); } commit(); if (s.length === 1) { ui.opt.mkV = col === '#000000' ? 'show' : 'hide'; setTool('mk_brush'); toast(col === '#000000' ? 'Alles verdeckt. Jetzt freimalen, was zu sehen sein soll.' : 'Maske angelegt. Jetzt übermalen, was verschwinden soll.'); } },
  fromPx() { const x = needPx(); if (!x) return; const { it, P: q } = x, k = Math.min(1, 2400 / Math.max(q.w, q.h)), c = cvs(Math.round(q.w * k), Math.round(q.h * k), true), t = cvs(q.w, q.h); t.g.fillStyle = '#fff'; t.g.fillRect(0, 0, q.w, q.h); t.g.globalCompositeOperation = 'destination-in'; t.g.drawImage(maskCv(q), 0, 0); c.g.fillStyle = '#000'; c.g.fillRect(0, 0, c.width, c.height); c.g.drawImage(t, 0, 0, c.width, c.height); mkSet(it, c, { m: [...it.m], w: it.w, h: it.h }, '#000000'); pxDrop(); commit(); toast('Nur die Auswahl ist noch zu sehen. Der Rest ist verdeckt, nicht gelöscht.'); },
  async fromTop() {
    const L = ordered(); if (L.length < 2) return toast('Bitte das Bild oder Objekt und obenauf die Form auswählen, die zur Maske werden soll'); const top = L[L.length - 1], soft = top.type === 'image' || JSON.stringify(top.attrs || top.items || '').includes('"stops"');
    const v = await form('Maske aus dem obersten Objekt', [['k', 'Was ist sichtbar?', { form: 'Wo das oberste Objekt liegt', hell: 'Wo es hell ist (Weiß zeigt, Schwarz verdeckt)', dunkel: 'Wo es dunkel ist' }, soft ? 'hell' : 'form'], ['fth', 'Weiche Kante', 'range', 0, 0, 100, 1]]); if (!v) return;
    const R = L.slice(0, -1), A = grow(R.reduce((r, i) => uni(r, visBounds(i)), null), 2), k = Math.min(3, 2000 / Math.max(A.w, A.h)), W = Math.max(8, Math.round(A.w * k)), H = Math.max(8, Math.round(A.h * k)), src = await svgCanvas(svgOf([{ ...top, hide: false }], A, { w: W, h: H }), W, H, null), c = cvs(W, H, true);
    if (v.k === 'form') { const t = cvs(W, H); t.g.drawImage(src, 0, 0); t.g.globalCompositeOperation = 'source-in'; t.g.fillStyle = '#fff'; t.g.fillRect(0, 0, W, H); c.g.fillStyle = '#000'; c.g.fillRect(0, 0, W, H); c.g.drawImage(t, 0, 0); } else { c.g.drawImage(src, 0, 0); if (v.k === 'hell') mkGrey(c); else { const d0 = c.g.getImageData(0, 0, W, H), d = d0.data; for (let i = 0; i < d.length; i += 4) { const q = (255 - (d[i] * .299 + d[i + 1] * .587 + d[i + 2] * .114)) * d[i + 3] / 255; d[i] = d[i + 1] = d[i + 2] = q; d[i + 3] = 255; } c.g.putImageData(d0, 0, 0); } }
    const t = R.length > 1 || R[0].mask ? mk('group', { items: R.map(clone) }, []) : clone(R[0]); mkSet(t, c, { m: mT(A.x, A.y), w: A.w, h: A.h }, '#000000', { fth: v.fth }); replaceWith(L, [t]);
  },
  async invert() { for (const it of mkHas()) { const k = it.mask, b = await mkGet(k), c = cvs(b.width, b.height, true); c.g.drawImage(b, 0, 0); c.g.globalCompositeOperation = 'difference'; c.g.fillStyle = '#fff'; c.g.fillRect(0, 0, c.width, c.height); c.g.globalCompositeOperation = 'source-over'; k.a = mkStore(c); k.bg = k.bg === '#000000' ? '#ffffff' : '#000000'; if (k.g?.t === 'lin') k.g = { t: 'lin', a: k.g.b, b: k.g.a }; else delete k.g; } commit(); },
  toggle() { const s = mkHas(); if (!s.length) return; const off = !s[0].mask.off; for (const i of s) if (off) i.mask.off = true; else delete i.mask.off; commit(); },
  del() { const s = mkHas(); if (!s.length) return; s.forEach(i => delete i.mask); commit(); toast('Maske gelöscht, das ganze Objekt ist wieder zu sehen'); },
  copy() { const it = mkHas()[0]; if (it) { mkClip = { k: clone(it.mask), b: bounds(it) }; toast('Maske kopiert'); } },
  paste() { const s = S().filter(i => i.type !== 'conn'); if (!mkClip) return toast('Es wurde noch keine Maske kopiert'); if (!s.length) return toast('Bitte zuerst ein Objekt auswählen'); for (const it of s) { const a = mkClip.b, b = bounds(it), k = clone(mkClip.k); k.m = mul([b.w / a.w, 0, 0, b.h / a.h, b.x - a.x * b.w / a.w, b.y - a.y * b.h / a.h], k.m); it.mask = k; } commit(); },
  /* Fest einrechnen: bei Bildern in die Pixel, sonst wird das Objekt zum Bild */
  async apply() {
    const it = mkHas()[0]; if (!it) return; if (it.type !== 'image') { ui.sel = [it.id]; return BMCMD.bmFlat(); } const b = await bmGet(it), W = b.c.width, H = b.c.height, B = { x: 0, y: 0, w: it.w, h: it.h }, k = { ...it.mask, m: mul(inv(it.m), it.mask.m), fth: (it.mask.fth || 0) / (mScale(it.m) || 1) };
    const M = mkGreyA(await svgCanvas(`<svg xmlns="http://www.w3.org/2000/svg" width="${W}" height="${H}" viewBox="0 0 ${it.w} ${it.h}" preserveAspectRatio="none">${mkInner(k, B)}</svg>`, W, H, '#ffffff')), c = cvs(W, H, true); c.g.drawImage(b.c, 0, 0); c.g.globalCompositeOperation = 'destination-in'; c.g.drawImage(M, 0, 0); c.g.globalCompositeOperation = 'source-over'; it.asset = bmStore({ c, opaque: false }); delete it.mask; commit(); toast('Die Maske ist jetzt fest im Bild');
  },
  paint(v) { if (v) ui.opt.mkV = v; setTool('mk_brush'); }, grad() { setTool('mk_grad'); }
};
const mkGreyA = src => { const c = cvs(src.width, src.height, true); c.g.drawImage(src, 0, 0); const I = c.g.getImageData(0, 0, c.width, c.height), d = I.data; for (let i = 0; i < d.length; i += 4) { d[i + 3] = d[i]; d[i] = d[i + 1] = d[i + 2] = 0; } c.g.putImageData(I, 0, 0); return c; };
/* Beim Auflösen einer Gruppe geht ihre Maske auf jeden Teil über */
const mkSpread = (g, ch) => g.mask ? ch.map(c => { const k = clone(g.mask); if (!c.mask) { c.mask = k; return c; } return mk('group', { items: [c] }, [], { mask: k }); }) : ch;
const mkRun = f => () => void Promise.resolve().then(f).catch(fail);
const MASKMENU = [{ h: 'Maske anlegen' }, ['Maske malen', '', () => MKCMD.paint('hide'), () => ui.tool === 'mk_brush'], ['Verlaufsmaske ziehen', '', () => MKCMD.grad(), () => ui.tool === 'mk_grad'], ['Aus der Pixelauswahl', '', () => MKCMD.fromPx()], ['Aus dem obersten Objekt …', '', mkRun(() => MKCMD.fromTop())], ['Leere Maske, alles sichtbar', '', () => MKCMD.add('#ffffff')], ['Leere Maske, alles verdeckt', '', () => MKCMD.add('#000000')], ['Scharf in Form einfügen', 'Strg ⇧ V', () => cmd.pasteIn()],
  { h: 'Maske ändern' }, ['Umkehren', '', mkRun(() => MKCMD.invert())], ['Ein- oder ausschalten', '', () => MKCMD.toggle()], ['Verdeckte Stellen rot zeigen', '', () => { ui.opt.mkRed = !ui.opt.mkRed; if (ui.opt.mkRed && !mkTool()) setTool('mk_brush'); refresh(); }, () => ui.opt.mkRed], ['Maske kopieren', '', () => MKCMD.copy()], ['Maske einfügen', '', () => MKCMD.paste()], ['Fest einrechnen', '', mkRun(() => MKCMD.apply())], ['Maske löschen', '', () => MKCMD.del()]];
const MKICON = { mk_brush: 'M2.500 3H17.500V17H2.500ZM10 6A4 4 0 1 0 10 14A4 4 0 1 0 10 6', mk_grad: 'M2.500 3H17.500V17H2.500ZM6 3V17M9 3V17M11.500 3V17M13.500 3V17M15 3V17M16.300 3V17' };
/* Abschnitt „Maske“ in der Palette Objekt */
function mkPanel(it) {
  if (it.type === 'conn') return ''; const k = it.mask, b = (l, a, t = '', c = '') => btn(l, a, t, c); let h = `<section><div class="hd2"><h3>Maske</h3>${k ? b(k.off ? '○' : '●', 'mk:toggle', 'Maske ein oder aus') + b('×', 'mk:del', 'Maske löschen') : ''}</div>`;
  if (!k) return h + `<div class="bt">${b('Maske malen', 'mk:paint')}${b('Verlaufsmaske', 'mk:grad')}${pxNow()?.it.id === it.id ? b('Aus Auswahl', 'mk:fromPx', 'Nur die Pixelauswahl bleibt sichtbar') : ''}</div></section>`;
  return h + `<div class="mkr"><img src="${assets[k.a] || ''}" alt="Vorschau der Maske: Weiß ist sichtbar, Schwarz verdeckt"><div class="bt">${b('Malen', 'mk:paint')}${b('Verlauf', 'mk:grad')}${b('Umkehren', 'mk:invert')}${b('Fest einrechnen', 'mk:apply')}</div></div>${fRng('Dichte %', 'mask.den', k.den ?? 100, 0, 100)}${fRng('Weiche Kante', 'mask.fth', k.fth || 0, 0, 100, .5)}${fChk('Maske bewegt sich mit', 'mask.lk', k.lk !== false)}</section>`;
}
const MKACT = { mk: k => { if (MKCMD[k]) mkRun(() => MKCMD[k]())(); return 1; } };
