'use strict';
/* Ebeneneffekte aus Photoshop-Dateien folgen dem Inhalt: Ändert sich eine Ebene, etwa der Text in ihrem Smart-Objekt, werden Relief,
   Schein, Schatten und Überlagerungen neu gerechnet. Der Leser (js/photoshop.js) hinterlässt dafür Kennzeichen:
   lst  an der Gruppe aus Ebene und Effektbildern: d = Beschreibung der Effekte (siehe lsStil), s = Punkt je Pixel, op = Deckkraft der Ebene, n = Namen der Bilder
   lsc  an der Gruppe einer Schnittmaske, deren Masken (lsm) aus der untersten Ebene kommen
   lsb  an der Ebene selbst, lse an jedem Effektbild, k = Fingerabdruck des Inhalts beim letzten Rechnen */
const lsHash = t => { let a = 0x811c9dc5, b = 7; for (let i = 0; i < t.length; i++) { const c = t.charCodeAt(i); a = Math.imul(a ^ c, 0x01000193); b = Math.imul(b, 31) + c | 0; } return (a >>> 0).toString(36) + (b >>> 0).toString(36); };
/* Weg von der Gruppe zur Ebene: [Kind, …, Ebene] */
function lsWeg(g) { for (const c of [...(g.clip ? [g.clip] : []), ...(g.items || [])]) { if (c.lsb) return [c]; if (c.lse) continue; const w = lsWeg(c); if (w) return [c, ...w]; } return null; }
/* Effektbilder dieser Gruppe, ohne die von Gruppen darin */
const lsBilder = (g, w) => [g, ...w.slice(0, -1)].flatMap(p => (p.items || []).filter(c => c.lse).map(c => ({ c, p })));
const lsMasken = g => { const r = [], go = L => L.forEach(c => { if (c.lsm && c.mask) r.push(c); else if (c.items && !c.lsc) go(c.items); }); go(g.items || []); return r; };
/* Lage beim Rechnen → Lage jetzt. Die Bilder und Masken sind bei jedem Verschieben, Drehen und Skalieren mitgegangen */
function lsLage(g, w) { if (g.lst) { const b = lsBilder(g, w)[0]?.c; return b && mul(b.m, inv(mT(b.lse.x, b.lse.y))); } const z = lsMasken(g)[0]; return z && mul(z.mask.m, inv(mT(...z.lsm))); }
/* Nur die Form der Ebene, zurück in die Lage beim Rechnen: ohne ihre Deckkraft, ihren Mischmodus und ihre Effekte */
function lsForm(g, w, T, O) {
  const b = clone(w[w.length - 1]); delete b.hide; b.op = 1; b.bm = 'normal'; b.fx = [];
  /* Gruppen mit eigenen Effekten darin: zur Form zählen nur Ebene und Kontur */ const rein = q => { if (!q.items) return; q.items = q.items.filter(c => !c.lse || c.lse.n === 'Kontur'); q.items.forEach(c => { if (c.lsb && c.hide) delete c.hide; rein(c); }); }; rein(b);
  if (O.live) for (const { it } of walk([b])) if (it.type === 'path' || it.type === 'text') { const f = it.attrs.filter(a => a.k === 'fill'); if (f.length) f.forEach(a => { a.alpha = 1; }); else if (!O.nf) it.attrs.push(solid('#000000')); }
  let c = b; for (let i = w.length - 2; i >= 0; i--) { const p = w[i]; c = mk('group', { items: [c], ...(p.clip && p.clip !== w[i + 1] ? { clip: clone(p.clip) } : {}) }, [], p.mask ? { mask: clone(p.mask) } : {}); } return xf(c, inv(T));
}
/* Fingerabdruck: Aufbau ohne Kennungen und Farben, dazu Zahlen für Lage und Punkte. of liefert ein Symbol zu seiner Kennung */
function lsKey(c, of, H = new Map()) {
  const text = (o, frei) => JSON.stringify(o, function (k, v) { if (k === 'id' || k === 'name' || k === 'k' && typeof v !== 'string' || k === 'lst' || k === 'lsc') return undefined; if (frei && (k === 'm' && Array.isArray(v) || k === 'pts')) return undefined; if (k === 'sym') return inhalt(v); if (typeof v === 'number') return +v.toFixed(2); if (typeof v === 'string' && /^#[0-9a-f]{6}$/i.test(v)) return '#'; return v; });
  const inhalt = id => { if (H.has(id)) return H.get(id); H.set(id, ''); const s = of(id), h = s ? lsHash(text(s.items)) : ''; H.set(id, h); return h; };
  let a = 0, b = 0, i = 0; const z = v => { i++; a += v * (1 + i * .618034 % 1); b += v * (1 + i * .414214 % 1); }; for (const { it } of walk([c])) { if (it.m) it.m.forEach((v, j) => z(j < 4 ? v * 100 : v)); if (it.mask) it.mask.m.forEach((v, j) => z(j < 4 ? v * 100 : v)); for (const s of it.subs || []) for (const p of s.pts) { z(p.x); z(p.y); z(p.ix); z(p.iy); z(p.ox); z(p.oy); } } return [lsHash(text(c, true)), +a.toFixed(4), +b.toFixed(4)];
}
const lsGleich = (a, b) => a[0] === b[0] && Math.abs(a[1] - b[1]) < .05 && Math.abs(a[2] - b[2]) < .05;
/* Alle Stellen eines Dokuments, innere zuerst */
function lsStellen(D) { const r = [], go = L => { for (const c of L) { if (c.items) go(c.items); if (c.lst) r.push([c, c.lst]); if (c.lsc) r.push([c, c.lsc]); } }; for (const s of D.symbols || []) go(s.items); for (const l of D.layers) go(l.items); return r; }
function lsJetzt(D, H = new Map()) { const M = new Map((D.symbols || []).map(s => [s.id, s])), of = id => M.get(id) || sym(id), r = []; for (const [g, o] of lsStellen(D)) { const w = lsWeg(g), T = w && lsLage(g, w); if (!T || !isFinite(T[0] + T[4]) || Math.abs(T[0] * T[3] - T[1] * T[2]) < 1e-9) continue; const c = lsForm(g, w, T, o); r.push({ g, o, w, T, c, k: lsKey(c, of, H) }); } return r; }
function lsKeys(D) { for (const q of lsJetzt(D)) q.o.k = q.k; }

/* ---------- Neu rechnen ---------- */
async function lsLaden(L) { for (const { it } of walk(L)) { if (it.type === 'text') await loadFonts(it).catch(() => { }); if (it.type === 'sym') await lsLaden(sym(it.sym)?.items || []); } }
/* Form als Bild in der Auflösung der Photoshop-Datei, auf das Sichtbare beschnitten */
async function lsDeckung(c, o, F) {
  await lsLaden([c]); const v = uni(visBounds(c), bounds(c)); if (!v) return null; const s = o.s, x0 = Math.max(-o.W, Math.floor(v.x / s) - 2), y0 = Math.max(-o.H, Math.floor(v.y / s) - 2), w = Math.min(2 * o.W, Math.ceil((v.x + v.w) / s) + 2) - x0, h = Math.min(2 * o.H, Math.ceil((v.y + v.h) / s) + 2) - y0; if (!(w > 0 && h > 0 && w * h < 1e8)) return null;
  /* Kopien, die nur um ganze Pixel versetzt sind, haben dieselbe Form */ xf(c, mT(-x0 * s, -y0 * s)); const id = JSON.stringify([c, s, w, h], (k, z) => k === 'id' || k === 'name' ? undefined : typeof z === 'number' ? +z.toFixed(4) : z), hit = F.get(id); if (hit !== undefined) return hit && { ...hit, b: { ...hit.b, x: x0 + hit.l, y: y0 + hit.t } }; F.set(id, null);
  const q = await svgCanvas(svgDoc({ x: 0, y: 0, w: w * s, h: h * s }, { px: [w, h], parts: [renderItem(c)] }), w, h), d = q.getContext('2d').getImageData(0, 0, w, h).data; let l = w, t = h, r = -1, b = -1; for (let y = 0, i = 3; y < h; y++) for (let x = 0; x < w; x++, i += 4) if (d[i] > 1) { if (x < l) l = x; if (x > r) r = x; if (y < t) t = y; b = y; } if (r < 0) return null;
  const a = cvs(r - l + 1, b - t + 1, true); a.g.drawImage(q, -l, -t); const f = { id, a, l, t, M: {}, b: { w: a.width, h: a.height } }; F.set(id, f); return { ...f, b: { ...f.b, x: x0 + l, y: y0 + t } };
}
async function lsMuster(d) { for (const [, a] of JSON.stringify(d).matchAll(/"pattern":\{"a":"([^"]+)"/g)) if (!LSP.has(a) && assets[a]) { const im = new Image(); im.src = assets[a]; await im.decode(); const c = cvs(im.width, im.height); c.g.drawImage(im, 0, 0); LSP.set(a, c); } return !JSON.stringify(d).match(/"pattern":\{"a":"([^"]+)"/g)?.some(q => !LSP.has(q.slice(16, -1))); }
let lsAn = false, lsUhr = 0;
function lsSoon() { if (lsAn || !last.includes('"lsb":1')) return; clearTimeout(lsUhr); lsUhr = setTimeout(() => void lsLauf(), 0); }
/* Rechnet alles neu, dessen Inhalt nicht mehr zum Fingerabdruck passt. Das Ergebnis gehört zum selben Schritt im Verlauf wie die Änderung */
async function lsLauf() {
  if (lsAn || LD || !last.includes('"lsb":1')) return; const t = TAB; /* Was innen noch zu rechnen ist, kommt vor der Gruppe darum */ const offen = () => { const L = lsJetzt(doc).filter(q => q.o.k && !lsGleich(q.k, q.o.k)), O = new Set(L.map(q => q.o)); return L.filter(q => ![...walk([q.w[q.w.length - 1]])].some(({ it }) => O.has(it.lst) || O.has(it.lsc))); }; let L = offen(); if (!L.length) return; lsAn = true; let nochmal = false;
  const da = () => TAB === t && ser() === last;
  try {
    ladeAuf({ name: doc.name }, false, 0, 1, 'Effekte werden neu gerechnet'); const F = new Map(), S = new Map();
    /* mehrere Durchgänge: Effekte auf einer Gruppe hängen von den Ebenen darin ab */
    for (let n = 0; n < 4 && L.length; n++) {
      const vor = last, neu = []; for (let i = 0; i < L.length; i++) {
        const q = L[i], o = q.o; await lade('Effekte werden neu gerechnet', (n + i / L.length) / (n + 1), `${i + 1} / ${L.length} · ${q.g.name || ''}`); const f = await lsDeckung(q.c, o, F); if (!f) { neu.push({ q }); continue; }
        if (q.g.lsc === o) { if (!f.M.u) { const c = cvs(f.b.w, f.b.h); c.g.drawImage(f.a, 0, 0); c.g.globalCompositeOperation = 'source-in'; c.g.fillStyle = '#fff'; c.g.fillRect(0, 0, c.width, c.height); c.g.globalCompositeOperation = 'destination-over'; c.g.fillStyle = '#000'; c.g.fillRect(0, 0, c.width, c.height); f.M.u = await canvasUrl(c); } neu.push({ q, f }); continue; }
        if (!await lsMuster(o.d)) { neu.push({ q }); continue; } const dj = JSON.stringify(o.d), sk = f.id + dj + (/"align":false|"pattern"/.test(dj) ? [f.b.x, f.b.y] : ''); if (!S.has(sk)) { const r = lsStil(o.d, f.a, f.b); for (const e of [...r.dn, ...r.up]) { e.url = await canvasUrl(e.c); e.voll = isOpaque(e.c.g ? e.c : Object.assign(e.c, { g: e.c.getContext('2d') })); } S.set(sk, r); } neu.push({ q, f, r: S.get(sk) });
      }
      if (last !== vor || !da()) { nochmal = true; break; } const A = new Map(), asset = u => { if (!A.has(u)) { const id = uid(); assets[id] = u; A.set(u, id); } return A.get(u); };
      for (const { q, f, r } of neu) if (r) lsSetz(q, f, r, asset); else if (f) for (const z of lsMasken(q.g)) { const x = f.b.x * q.o.s, y = f.b.y * q.o.s; Object.assign(z.mask, { a: asset(f.M.u), w: f.b.w * q.o.s, h: f.b.h * q.o.s, m: mul(q.T, mT(x, y)), pw: f.b.w, ph: f.b.h }); z.lsm = [x, y]; }
      for (const q of L) q.o.k = q.k; L = offen(); last = ser(); F.clear(); S.clear();
    }
    refresh(); autosave();
  } catch (e) {
    if (e.stopp || TAB === t && ser() === last) { if (TAB === t) { lsKeys(doc); last = ser(); autosave(); } } if (e.stopp) toast('Abgebrochen. Die Effekte bleiben, wie sie waren.'); else fail(e);
  } finally { ladeZu(); lsAn = false; } if (nochmal) lsSoon();
}
/* Neue Bilder an die Stelle der alten. Was an ihnen verstellt oder gelöscht wurde, bleibt so */
function lsSetz({ g, o, w, T }, f, r, asset) {
  const alt = new Map(), zahl = {}, name = e => { const k = e.lse.n; zahl[k] = (zahl[k] || 0) + 1; return k + zahl[k]; }; for (const { c, p } of lsBilder(g, w)) { alt.set(name(c), c); p.items.splice(p.items.indexOf(c), 1); }
  for (const k in zahl) delete zahl[k]; const kannte = new Map(); for (const n of o.n || []) kannte.set(n, (kannte.get(n) || 0) + 1);
  const bau = (e, op) => { const a = asset(e.url), it = lsPut(mk('image', { asset: a }, [], { name: spT(e.nm), op: +(e.op * op).toFixed(3), bm: e.bm }), e, f.b, o.s); it.m = mul(T, it.m); if (e.voll) it.opq = a; const k = name(it), q = alt.get(k); if (q) { for (const z of ['id', 'name', 'op', 'bm', ...EBK, 'fx', 'hide', 'lock', 'mask']) if (q[z] !== undefined) it[z] = q[z]; } else if (zahl[e.nm] <= (kannte.get(e.nm) || 0)) return null; return it; };
  const dn = r.dn.map(e => bau(e, o.op)).filter(Boolean), up = r.up.map(e => bau(e, o.inn ? 1 : o.op)).filter(Boolean), i = o.inn && w.length > 1 ? 1 : 0, p = i ? w[0] : g; p.items.splice(p.items.indexOf(w[i]) + 1, 0, ...up); g.items.splice(g.items.indexOf(w[0]), 0, ...dn); o.n = [...r.dn, ...r.up].map(e => e.nm);
}
