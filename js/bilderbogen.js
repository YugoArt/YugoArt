'use strict';
/* Bilderbogen für Spiele (Sprite-Sheet): aus der Animation werden Einzelbilder, eng auf einen Bogen gepackt, dazu eine Datei mit Lage und Reihenfolge.
   doc.spiel = { v, clips: [{ n Name, a von, b bis, l wiederholen, f Kennung der Figur oder '' für alle }], aus: [Kennungen, die nicht mitkommen], o: Einstellungen, s: Skript, siehe js/spiel.js }
   Ablauf in drei Stufen, jede für sich benutzbar, auch für Skripte in Spielen:
     boRender  zeichnet die Figuren     { W, H, k, figs: [{ id, name, x, y, box, clips: [{ name, loop, fr, weg }] }], imgs: [{ c, x, y, w, h }] }
     boPack    verteilt sie auf Bögen   { sheets: [Leinwand], fr: [Bild mit Lage], cell }
     boFiles   schreibt die Dateien
   Der Teil meta.yugoart in der JSON-Datei beschreibt die Bühne unabhängig vom Spielprogramm: Größe, Figuren mit Namen, Ort, Drehpunkt, Bewegungen und Weg */
const BOZIEL = { web: 'Phaser, PixiJS und andere (JSON)', godot: 'Godot 4', unity: 'Unity', gm: 'GameMaker', css: 'Webseite (CSS)' }, BOLAY = { eng: 'Eng gepackt, kleinste Datei', raster: 'Je Figur ein Bogen, gleich große Felder', streifen: 'Je Bewegung ein Streifen' }, BOMAX = 1500;
const boOpt = () => ({ z: 'web', was: 'einzeln', lay: 'eng', k: 100, fps: 12, ort: 'bleibt', piv: 'fuss', gap: 2, ex: 1, pot: false, max: 4096 });
const boNew = () => ({ v: 1, clips: anAny() ? [{ n: spT('Bewegung'), a: 0, b: doc.anim.d, l: doc.anim.l !== false, f: '' }] : [], aus: [], o: boOpt() });
/* Angaben aus einer Datei prüfen */
function boCheck(s) {
  const D = boOpt(), o = { ...D }, q = s?.o || {}, num = (v, a, b, d) => typeof v === 'number' && isFinite(v) ? clamp(v, a, b) : d; for (const [k, S1] of [['z', BOZIEL], ['lay', BOLAY], ['was', { einzeln: 1, seite: 1, auswahl: 1 }], ['ort', { bleibt: 1, x: 1, xy: 1 }], ['piv', { fuss: 1, mitte: 1, ecke: 1 }]]) if (typeof q[k] === 'string' && Object.hasOwn(S1, q[k])) o[k] = q[k];
  o.k = num(q.k, 5, 1600, D.k); o.fps = Math.round(num(q.fps, 1, 60, D.fps)); o.gap = Math.round(num(q.gap, 0, 64, D.gap)); o.ex = Math.round(num(q.ex, 0, 8, D.ex)); o.max = [1024, 2048, 4096, 8192].includes(q.max) ? q.max : D.max; o.pot = !!q.pot; const d = doc.anim?.d || 5;
  return { v: 1, clips: (Array.isArray(s?.clips) ? s.clips : []).slice(0, 60).map(c => { const a = +num(c?.a, 0, d, 0).toFixed(3); return { n: String(c?.n || 'Bewegung').slice(0, 60), a, b: +Math.max(a, num(c?.b, 0, d, d)).toFixed(3), l: !!c?.l, f: typeof c?.f === 'string' ? c.f : '' }; }), aus: (Array.isArray(s?.aus) ? s.aus : []).filter(i => typeof i === 'string'), o, ...(s?.s ? { s: skCheck(s.s) } : {}) };
}
/* Name, den jedes Spielprogramm versteht: nur Buchstaben ohne Zeichen, Ziffern und Unterstrich */
const BOKYR = Object.fromEntries('а a б b в v г g д d ђ dj е e ж z з z и i ј j к k л l љ lj м m н n њ nj о o п p р r с s т t ћ c у u ф f х h ц c ч c џ dz ш s'.split(' ').reduce((r, c, i, L) => (i % 2 || r.push([c, L[i + 1]]), r), []));
const boSlug = (s, d = 'Figur') => { const r = String(s || '').replace(/ä/g, 'ae').replace(/ö/g, 'oe').replace(/ü/g, 'ue').replace(/Ä/g, 'Ae').replace(/Ö/g, 'Oe').replace(/Ü/g, 'Ue').replace(/ß/g, 'ss').replace(/đ/g, 'dj').replace(/Đ/g, 'Dj').replace(/[\u0400-\u04ff]/g, c => { const l = c.toLowerCase(), q = BOKYR[l] || ''; return c === l ? q : q.charAt(0).toUpperCase() + q.slice(1); }).normalize('NFD').replace(/[\u0300-\u036f]/g, '').replace(/[^A-Za-z0-9]+/g, '_').replace(/^_+|_+$/g, '').slice(0, 40); return !r ? d : /^\d/.test(r) ? '_' + r : r; };
const boUniq = () => { const S = new Set(); return n => { let r = n, i = 2; while (S.has(r.toLowerCase())) r = n + '_' + i++; S.add(r.toLowerCase()); return r; }; };

/* ---------- Welche Figuren gibt es? ---------- */
/* Alle Objekte, die irgendwann auf der Seite zu sehen sind, von hinten nach vorn */
function boItems(p = page()) {
  const d = doc.anim?.d || 0, auf = it => { const b = visBounds(it) || bounds(it); return b && hits(b, p); }; return doc.layers.filter(l => l.vis && l.print).flatMap(l => l.items).filter(it => { if (it.hide || it.adjl) return false; if (auf(it)) return true; if (!it.an) return false; for (let i = 0; i <= 12; i++) { const q = anPose(it, d * i / 12); q.id = it.id; if (auf(q)) return true; } return false; });
}
function boFigs(S, sel = ui.sel, p = page()) {
  const L = boItems(p), w = S.o.was; if (w === 'seite') return [{ id: '*', name: doc.name || 'Seite', its: L, all: true }]; if (w === 'auswahl') { const T1 = L.filter(i => sel.includes(i.id)); return T1.length ? [{ id: T1[0].id, name: T1.length === 1 ? ebName(T1[0]) : T1.find(i => i.name)?.name || ebName(T1[0]), its: T1 }] : []; }
  return L.map(it => ({ id: it.id, name: ebName(it), its: [it] }));
}
/* Benannte Bewegungen einer Figur: ihre eigenen und die für alle. Dazu kommt, was sie als Kopie mitbringt oder was ihr Namensvetter auf derselben Seite mit denselben Schlüsselbildern kann */
const boZeiten = it => it.an.k.map(k => +k.t.toFixed(2)).join();
function boClips(S, it) {
  const L = S.clips.filter(c => !c.f || c.f === it.id), da = new Set(L.map(c => c.n.toLowerCase())), auf = f => { for (const c of S.clips) if (c.f && c.f !== it.id && !da.has(c.n.toLowerCase()) && f(c)) { da.add(c.n.toLowerCase()); L.push(c); } }; if (!it.an) return L; if (it.ac) auf(c => c.f === it.ac);
  if (it.name) { const n = it.name.toLowerCase(), z = boZeiten(it); auf(c => { const o = find(c.f)?.it; return o?.an && (o.name || '').toLowerCase() === n && boZeiten(o) === z && doc.pages.some(p => onPage(o, p) && onPage(it, p)); }); } if (!L.length) auf(c => !find(c.f)); return L;
}
const boStill = it => { const j = JSON.stringify(it); return !it.an && !moving.test(j) && !fluMov(j) && !j.includes('"wo":'); }, boKb = () => doc.unit === 'pt' ? 1 : 4 / 3;
/* Zeiten der Bilder einer Bewegung. Läuft sie im Kreis, fehlt das letzte Bild, weil es dem ersten gleicht */
function boTimes(c, fps) { const n = Math.max(1, Math.round((c.b - c.a) * fps)); return Array.from({ length: c.l ? n : n + (c.b > c.a ? 1 : 0) }, (_, i) => c.a + (c.b - c.a) * i / n); }

/* ---------- Zeichnen ---------- */
/* say(anteil, i, n) meldet den Stand und antwortet false, wenn abgebrochen werden soll. Dann kommt null zurück. mem merkt sich fertige Bilder für den nächsten Aufruf, solange die Zeichnung gleich bleibt. x: { namen: neue Namen je Kennung, wahl: ausgewählte Objekte, seite: andere Seite als die offene, gross: Map für unbewegte Figuren, die auf keinen Bogen passen. Sie kommen dort in Kacheln hinein statt ins Ergebnis } */
const boRender = (S, say = () => true, mem = new Map(), x = {}) => { const p = mtChain.then(() => boRender0(S, say, mem, x)); mtChain = p.catch(() => { }); return p; };
async function boRender0(S, say, mem, x) {
  if (!say(0, 0, 1)) return null; await exportFonts(); if (anHas3()) await an3Load(); const o = S.o, A = { ...(x.seite || page()) }, aus = new Set(S.aus), D0 = JSON.parse(ser()); D0.anim ||= anDef(); const k = o.k / 100 * boKb(), F = boFigs(S, x.wahl, A).filter(f => f.all || !aus.has(f.id)).map(f => ({ ...f, name: x.namen?.get(f.id) ?? f.name })), un = boUniq(), plan = [], cam = camOf(D0), d = D0.anim.d;
  const figs = F.map(f => { const name = un(boSlug(f.name)), still = f.its.every(boStill) && !(f.all && cam), uc = boUniq(), C = still ? [] : (f.all ? S.clips.filter(c => !c.f) : boClips(S, f.its[0])).map(c => ({ name: uc(boSlug(c.n, 'Bewegung')), loop: c.l, T: boTimes({ ...c, a: Math.min(c.a, d), b: Math.min(c.b, d) }, o.fps) })); const g = { id: f.id, name, its: f.its.map(i => i.id), all: f.all, clips: C.length ? C : [{ name: '', loop: false, T: [anT()] }] }; for (const c of g.clips) plan.push(...c.T.map((t, i) => ({ g, c, t, i }))); return g; });
  if (plan.length > BOMAX) throw new Error(`Das ergäbe ${plan.length} Bilder, höchstens ${BOMAX} gehen. Bitte weniger Bilder je Sekunde oder kürzere Bewegungen nehmen.`);
  const imgs = [], byKey = new Map(), src = new Map(D0.layers.flatMap(l => l.items).map(i => [i.id, i]));
  FLU.res = fluRes(Math.min(A.w, A.h) * k); FLU.vor = 0; mtMode = { v: 'img', k: Math.max(1, k) };
  try {
    for (let n = 0; n < plan.length; n++) {
      const { g, c, t } = plan[n];
      /* Bezugspunkt: Ort der Figur auf der Seite. Er wandert mit, wenn das Spiel sie selbst bewegen soll */
      const mid = t => { let x = 0, y = 0; for (const id of g.its) { const it = src.get(id), m = it.an && (it.an.p || it.an.k.length) ? anCentre(it, t) : anMid(it); x += m.x; y += m.y; } return { x: x / g.its.length, y: y / g.its.length }; };
      if (!g.o) { const m = g.q = g.all ? { x: A.x, y: A.y } : anWith(D0, () => mid(c.T[0])); /* auf ganze Pixel der Seite legen, sonst wird die Figur im Spiel unscharf */ g.o = { x: A.x + Math.round((m.x - A.x) * k) / k, y: A.y + Math.round((m.y - A.y) * k) / k }; }
      const q = g.all ? g.q : anWith(D0, () => mid(t)), at = g.all ? g.o : { x: g.o.x + (o.ort === 'bleibt' ? 0 : q.x - g.q.x), y: g.o.y + (o.ort === 'xy' ? q.y - g.q.y : 0) }; (c.weg ||= []).push([n3((at.x - g.o.x) * k), n3((at.y - g.o.y) * k)]);
      if (x.gross && !g.all && g.clips.length === 1 && !c.name && c.T.length === 1) {
        const mk1 = 'gross|' + [g.its.join(), t, k, n3(at.x), n3(at.y)].join('|'); let B1 = mem.get(mk1); if (B1 === undefined) {
          const b = anWith(D0, () => { let b = null; for (const l of doc.layers) for (const it of l.items) if (g.its.includes(it.id) && !it.hide) b = uni(b, visBounds(it) || bounds(it)); return b; }), X = b && Math.floor((b.x - at.x) * k) - 2, Y = b && Math.floor((b.y - at.y) * k) - 2, w = b && Math.ceil((b.x + b.w - at.x) * k) + 2 - X, h = b && Math.ceil((b.y + b.h - at.y) * k) + 2 - Y; B1 = null; if (b && (w > 4080 || h > 4080)) {
            if (w * h > 1.2e8 || w > 60000 || h > 60000) throw new Error(`„${g.name}“ wird mit ${w} × ${h} Pixeln zu groß. Bitte eine kleinere Größe wählen.`); const teile = [], Z = 2000; for (let v = 0; v < h; v += Z) for (let u = 0; u < w; u += Z) { if (!say(n / plan.length, n, plan.length)) return null; await ladePause(); /* zwei Pixel Überlappung, sonst blitzt eine Naht durch */ const tw = Math.min(Z + 2, w - u), th = Math.min(Z + 2, h - v), V = { x: at.x + (X + u) / k, y: at.y + (Y + v) / k, w: tw / k, h: th / k }, q = boTrim(await svgCanvas(await anShots(D0, t, k, () => { let P1 = artHtml(V, { only: g.its }); const I = P1.it; P1 = P1.filter((_, i) => I[i]); return svgDoc(V, { parts: P1, px: [tw, th] }); }), tw, th), X + u, Y + v); if (q) teile.push(q); }
            if (teile.length) { const x0 = Math.min(...teile.map(q => q.x)), y0 = Math.min(...teile.map(q => q.y)), x1 = Math.max(...teile.map(q => q.x + q.w)), y1 = Math.max(...teile.map(q => q.y + q.h)); B1 = { teile, x: x0, y: y0, w: x1 - x0, h: y1 - y0 }; }
          } mem.set(mk1, B1);
        } if (B1) { x.gross.set(g.id, { ...B1, ox: (g.o.x - A.x) * k, oy: (g.o.y - A.y) * k, pv: o.piv === 'ecke' ? [0, 0] : [Math.round(B1.w / 2), o.piv === 'fuss' ? B1.h : Math.round(B1.h / 2)] }); (c.fr ||= []).push(-1); continue; }
      }
      const mk0 = [g.its.join(), g.all ? 1 : 0, t, k, n3(at.x), n3(at.y)].join('|'); let im = mem.get(mk0); if (im === undefined) {
      if (!say(n / plan.length, n, plan.length)) return null; await ladePause(); const R = await anShots(D0, t, k, () => {
        let B, V; if (g.all) { V = cam ? camRect(camAt(t, D0, A), A) : A; B = [0, 0, Math.round(A.w * k), Math.round(A.h * k)]; }
        else { let b = null; for (const l of doc.layers) for (const it of l.items) if (g.its.includes(it.id) && !it.hide) b = uni(b, visBounds(it) || bounds(it)); if (!b) return null; const x0 = Math.floor((b.x - at.x) * k) - 2, y0 = Math.floor((b.y - at.y) * k) - 2, w = Math.ceil((b.x + b.w - at.x) * k) + 2 - x0, h = Math.ceil((b.y + b.h - at.y) * k) + 2 - y0; B = [x0, y0, w, h]; V = { x: at.x + x0 / k, y: at.y + y0 / k, w: w / k, h: h / k }; }
        if (B[2] > 8192 || B[3] > 8192 || B[2] * B[3] > 4e7) throw new Error(`„${g.name}“ wird mit ${B[2]} × ${B[3]} Pixeln zu groß. Bitte eine kleinere Größe wählen.`); let P1 = artHtml(V, g.all ? {} : { only: g.its }); if (!g.all) { const I = P1.it; P1 = P1.filter((_, i) => I[i]); } return { B, s: svgDoc(V, { parts: P1, px: [B[2], B[3]] }) };
      });
      im = R ? boTrim(await svgCanvas(R.s, R.B[2], R.B[3]), R.B[0], R.B[1]) : null; if (mem.size > 3000) mem.clear(); mem.set(mk0, im); }
      let id = -1; if (im) { im = { ...im }; const key = im.w + '|' + im.h, L = byKey.get(key) || byKey.set(key, []).get(key), same = L.filter(i => boGleich(imgs[i], im)), old = same.find(i => imgs[i].x === im.x && imgs[i].y === im.y); if (old !== undefined) id = old; else { if (same.length) im.of = imgs[same[0]].of ?? same[0]; id = imgs.length; imgs.push(im); L.push(id); } } (c.fr ||= []).push(id);
    }
  } finally { mtMode = null; for (const q of [...MTI.keys()]) if (/\|img/.test(q)) MTI.delete(q); mtStale(); redraw(); }
  const out = []; for (const g of figs) {
    let b = null; for (const c of g.clips) for (const i of c.fr) if (i >= 0) b = uni(b, imgs[i]); if (!b) continue; /* nie zu sehen */ if (g.all) b = { x: 0, y: 0, w: Math.round(A.w * k), h: Math.round(A.h * k) }; const pv = o.piv === 'ecke' ? { x: 0, y: 0 } : { x: Math.round(b.w / 2), y: o.piv === 'fuss' ? b.h : Math.round(b.h / 2) };
    out.push({ id: g.id, name: g.name, x: n3((g.o.x - A.x) * k + b.x + pv.x), y: n3((g.o.y - A.y) * k + b.y + pv.y), box: { x: b.x, y: b.y, w: b.w, h: b.h }, pv, clips: g.clips.map(c => ({ name: c.name, loop: c.loop, fr: c.fr, weg: c.weg.some(w => w[0] || w[1]) ? c.weg : null })) });
  } return { W: Math.round(A.w * k), H: Math.round(A.h * k), k, fps: o.fps, figs: out, imgs, n: plan.length };
}
/* Durchsichtigen Rand abschneiden. sig: mittlere Farbe, damit gleiche Bilder schnell zu finden sind */
function boTrim(c, ox, oy) {
  const w = c.width, h = c.height, D1 = c.getContext('2d').getImageData(0, 0, w, h).data, leer = i => D1[i * 4 + 3] < 3; let x0 = w, x1 = -1, y0 = -1, y1 = -1; for (let y = 0; y < h; y++) { const r = y * w; let a = 0; while (a < w && leer(r + a)) a++; if (a === w) continue; if (y0 < 0) y0 = y; y1 = y; let b = w - 1; while (leer(r + b)) b--; if (a < x0) x0 = a; if (b > x1) x1 = b; } if (y0 < 0) return null;
  const W = x1 - x0 + 1, H = y1 - y0 + 1, sig = [0, 0, 0, 0]; for (let y = y0; y <= y1; y++) for (let x = x0, i = (y * w + x0) * 4; x <= x1; x++, i += 4) { const a = D1[i + 3] / 255; sig[0] += D1[i] * a; sig[1] += D1[i + 1] * a; sig[2] += D1[i + 2] * a; sig[3] += D1[i + 3]; } const t = document.createElement('canvas'); t.width = W; t.height = H; t.getContext('2d', { willReadFrequently: true }).drawImage(c, -x0, -y0); return { c: t, x: ox + x0, y: oy + y0, w: W, h: H, sig: sig.map(v => v / W / H) };
}
/* Bis auf kaum messbare Rundungen dasselbe Bild? Dann kommt es nur einmal auf den Bogen */
function boGleich(a, b) { if (a.sig.some((v, i) => Math.abs(v - b.sig[i]) > .6)) return false; const [p, q] = [a, b].map(z => z.c.getContext('2d').getImageData(0, 0, z.w, z.h).data); for (let i = 0; i < p.length; i += 4) { if (Math.abs(p[i + 3] - q[i + 3]) > 3) return false; if (p[i + 3] > 24) for (let k = 0; k < 3; k++) if (Math.abs(p[i + k] - q[i + k]) > 5) return false; } return true; }

/* ---------- Packen ---------- */
/* Rechtecke [w, h] auf eine Breite W verteilen, höchstens M hoch. Merkt sich die Oberkante als Treppe und legt jedes Rechteck an die tiefste Stelle. null: passt nicht */
const BOSORT = [(a, b) => b[1] - a[1] || b[0] - a[0], (a, b) => b[0] - a[0] || b[1] - a[1], (a, b) => b[0] * b[1] - a[0] * a[1], (a, b) => Math.max(b[0], b[1]) - Math.max(a[0], a[1]) || b[0] * b[1] - a[0] * a[1]];
function boSky(R, W, M, by) {
  let S1 = [[0, 0, W]], H = 0, U = 0; const P1 = Array(R.length); for (const i of R.map((_, i) => i).sort((a, b) => by(R[a], R[b]) || a - b)) {
    const [w, h] = R[i]; let best = null; for (let j = 0; j < S1.length; j++) { const x = S1[j][0]; if (x + w > W) break; let y = 0, left = w, n = j; for (; left > 0; n++) { y = Math.max(y, S1[n][1]); left -= S1[n][2]; } if (y + h > M) continue; let v = 0, l = w; for (let q = j; q < n; q++) { v += (y - S1[q][1]) * Math.min(l, S1[q][2]); l -= S1[q][2]; } const s = y + h + v / w; if (!best || s < best.s) best = { x, y, s }; } if (!best) return null; const { x, y } = best; P1[i] = [x, y]; H = Math.max(H, y + h); U = Math.max(U, x + w);
    const N = []; let put = false; for (const [a, b, l] of S1) { const e = a + l; if (e <= x || a >= x + w) { if (a >= x + w && !put) { N.push([x, y + h, w]); put = true; } N.push([a, b, l]); continue; } if (a < x) N.push([a, b, x - a]); if (!put) { N.push([x, y + h, w]); put = true; } if (e > x + w) N.push([x + w, b, e - x - w]); } S1 = []; for (const s of N) { const z = S1[S1.length - 1]; if (z && z[1] === s[1]) z[2] += s[2]; else S1.push(s); }
  } return { P: P1, w: U, h: H };
}
const boPot = v => 2 ** Math.ceil(Math.log2(Math.max(1, v)));
/* Beste Breite suchen: wenig Fläche, nicht zu länglich */
function boFit(R, o, gap) {
  const M = o.max + gap, mw = Math.max(...R.map(r => r[0])), ar = R.reduce((s, r) => s + r[0] * r[1], 0), C = new Set(); if (mw > M || Math.max(...R.map(r => r[1])) > M || ar > M * M) return null; if (o.pot) for (let w = 16; w <= o.max; w *= 2) { if (w + gap >= mw) C.add(w + gap); } else { for (let f = .7; f < 2.2; f *= R.length > 400 ? 1.1 : 1.035) C.add(clamp(Math.ceil(Math.sqrt(ar) * f), mw, M)); for (let n = 1; mw * n <= M && n < 9; n++) C.add(mw * n); } C.add(M);
  let best = null; for (const W of C) for (const by of BOSORT) { const r = boSky(R, W, M, by); if (!r) continue; r.w -= gap; r.h -= gap; if (o.pot) { r.w = boPot(r.w); r.h = boPot(r.h); } if (r.w > o.max || r.h > o.max) continue; r.s = r.w * r.h * (1 + .04 * Math.max(r.w / r.h, r.h / r.w)); if (!best || r.s < best.s) best = r; } return best;
}
const boCvs = (w, h) => { const c = document.createElement('canvas'); c.width = w; c.height = h; return c; };
/* Bild einsetzen und seine Randpixel nach außen wiederholen, sonst blitzt im Spiel beim Vergrößern der Nachbar durch */
function boPut(g, im, x, y, e, sx = 0, sy = 0, sw = im.width, sh = im.height) {
  g.drawImage(im, sx, sy, sw, sh, x, y, sw, sh); if (!e) return; const D1 = (a, b, w, h, X, Y, W, H) => g.drawImage(im, sx + a, sy + b, w, h, X, Y, W, H); g.imageSmoothingEnabled = false;
  D1(0, 0, sw, 1, x, y - e, sw, e); D1(0, sh - 1, sw, 1, x, y + sh, sw, e); D1(0, 0, 1, sh, x - e, y, e, sh); D1(sw - 1, 0, 1, sh, x + sw, y, e, sh); D1(0, 0, 1, 1, x - e, y - e, e, e); D1(sw - 1, 0, 1, 1, x + sw, y - e, e, e); D1(0, sh - 1, 1, 1, x - e, y + sh, e, e); D1(sw - 1, sh - 1, 1, 1, x + sw, y + sh, e, e);
}
const boPad = (i, n) => String(i + 1).padStart(Math.max(2, String(n).length), '0');
/* Ergebnis: names Name je Bogen, cells Feldgröße je Bogen (nur bei gleich großen Feldern), fr = [{ key, s Bogen, x, y, w, h Ausschnitt, ox, oy Lage im vollen Bild, W, H volles Bild, px, py Drehpunkt, f Figur, c Bewegung, i }] */
function boPack(R, o) {
  const G = [], fr = [], un = boUniq(); for (const [fi, f] of R.figs.entries()) for (const [ci, c] of f.clips.entries()) { const nm = un(f.name + (c.name ? '_' + c.name : '')); c.key = nm; G.push({ f, c, fi, ci, nm, one: !c.name }); } const none = { sheets: [], names: [], fr, G }, base = boSlug(doc.name, 'Bilderbogen'); if (!G.length) return none;
  const key = (g, i) => g.one ? g.nm : g.nm + '_' + boPad(i, g.c.fr.length), big = (g, w, h) => { throw new Error(`„${g.f.name}“ passt mit ${w} × ${h} Pixeln nicht auf einen Bogen von ${o.max} × ${o.max}. Bitte eine kleinere Größe oder einen größeren Bogen wählen.`); };
  if (o.lay === 'eng') {
    const e = o.ex, gap = o.gap, rt = i => R.imgs[i].of ?? i, box = i => [R.imgs[i].w + 2 * e + gap, R.imgs[i].h + 2 * e + gap], pages = []; /* gleiche Bilder an anderer Stelle teilen sich den Platz */
    const own = G.map(g => [...new Set(g.c.fr.filter(i => i >= 0).map(rt))]); G.forEach((g, n) => own[n].forEach(i => { const [w, h] = box(i); if (w - gap > o.max || h - gap > o.max) big(g, w - gap, h - gap); }));
    const pass = L => boFit(L.map(box), o, gap); let all = [...new Set(own.flat())], q = all.length ? pass(all) : null; if (!all.length) return none; const home = new Map();
    if (q) { pages.push({ L: all, q }); G.forEach((g, n) => home.set(n, 0)); } else { /* mehrere Bögen: eine Bewegung bleibt möglichst beisammen */
      let cur = null; const auf = (L, n) => { const u = cur ? [...new Set([...cur.L, ...L])] : L, r = pass(u); if (r) { if (!cur) pages.push(cur = { L: u, q: r }); else { cur.L = u; cur.q = r; } if (n !== undefined) home.set(n, pages.length - 1); return true; } return false; };
      own.forEach((L, n) => { if (!L.length || auf(L, n)) return; cur = null; if (auf(L, n)) return; for (const i of L) if (!auf([i])) { cur = null; auf([i]); } });
    }
    const sheets = pages.map(p => { const c = boCvs(p.q.w, p.q.h), g = c.getContext('2d'); p.at = new Map(); p.L.forEach((i, j) => { const x = p.q.P[j][0] + e, y = p.q.P[j][1] + e; p.at.set(i, [x, y]); boPut(g, R.imgs[i].c, x, y, e); }); return c; });
    G.forEach((g, n) => g.c.fr.forEach((i, j) => { const b = g.f.box, z = { key: key(g, j), W: b.w, H: b.h, px: g.f.pv.x, py: g.f.pv.y, g, i: j }; if (i < 0) return fr.push({ ...z, s: home.get(n) ?? 0, x: 0, y: 0, w: 1, h: 1, ox: 0, oy: 0, leer: 1 }); const r = rt(i), s = home.has(n) ? home.get(n) : pages.findIndex(p => p.at.has(r)), im = R.imgs[i], [x, y] = pages[s].at.get(r); fr.push({ ...z, s, x, y, w: im.w, h: im.h, ox: im.x - b.x, oy: im.y - b.y }); }));
    /* Für leere Bilder braucht es ein durchsichtiges Pixel */
    for (const [s, c] of sheets.entries()) { const L = fr.filter(f => f.s === s && f.leer); if (!L.length) continue; const n = boCvs(c.width, o.pot ? c.height : c.height + 1), at = o.pot ? boFrei(c) : [0, c.height]; if (at && n.height <= o.max) { n.getContext('2d').drawImage(c, 0, 0); sheets[s] = n; for (const f of L) [f.x, f.y] = at; } } return { sheets, fr, G, names: sheets.length > 1 ? sheets.map((_, i) => `${base}-${i + 1}`) : [base] };
  }
  /* Felder: jedes Bild ganz in ein gleich großes Feld, der Drehpunkt immer an derselben Stelle */
  const strip = o.lay === 'streifen', cellOf = L => { let l = 0, r = 0, t = 0, b = 0; for (const f of L) { l = Math.max(l, f.pv.x); t = Math.max(t, f.pv.y); r = Math.max(r, f.box.w - f.pv.x); b = Math.max(b, f.box.h - f.pv.y); } return { w: l + r, h: t + b, x: l, y: t }; }, put = (cx, g, i, x, y, c) => { if (i < 0) return; const im = R.imgs[i]; cx.drawImage(im.c, x + c.x - g.f.pv.x + im.x - g.f.box.x, y + c.y - g.f.pv.y + im.y - g.f.box.y); };
  if (strip) { const sheets = []; for (const g of G) { const c = cellOf([g.f]), n = g.c.fr.length; if (c.h > o.max || c.w * n > Math.max(o.max, 16384)) big(g, c.w * n, c.h); const s = boCvs(c.w * n, c.h), cx = s.getContext('2d'); g.c.fr.forEach((i, j) => { put(cx, g, i, j * c.w, 0, c); fr.push({ key: key(g, j), s: sheets.length, x: j * c.w, y: 0, w: c.w, h: c.h, ox: 0, oy: 0, W: c.w, H: c.h, px: c.x, py: c.y, g, i: j }); }); sheets.push(s); } return { sheets, fr, G, strip: true, names: G.map(g => `${g.nm}_strip${g.c.fr.length}`), cells: G.map(g => ({ ...cellOf([g.f]), gap: 0, cols: g.c.fr.length })) }; }
  const sheets = [], names = [], cells = [], gap = o.gap, nu = boUniq(); nu(base); for (const f of R.figs) { /* je Bewegung eine Reihe, zu lange Reihen brechen um */
    const c = cellOf([f]), pw = c.w + gap, ph = c.h + gap, mc = Math.floor((o.max + gap) / pw), mr = Math.floor((o.max + gap) / ph), Q = G.filter(g => g.f === f), cols = Math.min(mc, Math.max(...Q.map(g => g.c.fr.length))), L = []; if (!mc || !mr) big(Q[0], c.w, c.h); let r = 0; for (const g of Q) { g.c.fr.forEach((i, j) => { if (j && !(j % cols)) r++; L.push([g, i, j, j % cols, r]); }); r++; }
    const N = Math.ceil(r / mr), s0 = sheets.length, nm = nu(f.name); for (let s = 0; s < N; s++) { let w = cols * pw - gap, h = Math.min(mr, r - s * mr) * ph - gap; if (o.pot) { w = boPot(w); h = boPot(h); } if (w > o.max || h > o.max) big(Q[0], c.w, c.h); sheets.push(boCvs(w, h)); names.push(N > 1 ? `${nm}-${s + 1}` : nm); cells.push({ ...c, gap, cols, f }); }
    for (const [g, i, j, a, b] of L) { const s = s0 + Math.floor(b / mr), X = a * pw, Y = (b % mr) * ph; put(sheets[s].getContext('2d'), g, i, X, Y, c); fr.push({ key: key(g, j), s, x: X, y: Y, w: c.w, h: c.h, ox: 0, oy: 0, W: c.w, H: c.h, px: c.x, py: c.y, g, i: j }); }
  } if (sheets.length === 1) names[0] = base; return { sheets, names, cells, fr, G };
}
function boFrei(c) { const w = c.width, D1 = c.getContext('2d').getImageData(0, 0, w, c.height).data; for (let i = D1.length / 4 - 1; i >= 0; i--) if (!D1[i * 4 + 3]) return [i % w, Math.floor(i / w)]; return null; }

/* ---------- Dateien ---------- */
/* Beschreibung der Bühne, unabhängig vom Spielprogramm. Orte in Pixeln, Ursprung links oben auf der Seite */
const boStage = (R, P1) => ({ version: 1, stage: { width: R.W, height: R.H }, fps: R.fps, figures: R.figs.map((f, z) => { const g = P1.G.filter(q => q.f === f), a = P1.fr.find(q => q.g.f === f); return { name: f.name, x: f.x, y: f.y, z, width: a.W, height: a.H, pivot: { x: a.px, y: a.py }, frame: a.key, clips: g.filter(q => !q.one).map(q => ({ name: q.c.name, animation: q.nm, frames: q.c.fr.length, fps: R.fps, loop: q.c.loop, ...(q.c.weg ? { path: q.c.weg } : {}) })) }; }) });
const boFr = f => ({ frame: { x: f.x, y: f.y, w: f.w, h: f.h }, rotated: false, trimmed: f.w !== f.W || f.h !== f.H, spriteSourceSize: { x: f.ox, y: f.oy, w: f.w, h: f.h }, sourceSize: { w: f.W, h: f.H }, anchor: { x: +(f.px / f.W).toFixed(5), y: +(f.py / f.H).toFixed(5) }, pivot: { x: +(f.px / f.W).toFixed(5), y: +(f.py / f.H).toFixed(5) } });
const BOAPP = { app: 'https://yugoart.github.io/YugoArt/', version: '1.0' };
/* Alle Bögen in einer Datei, so liest es Phaser (multiatlas) */
const boMulti = (R, P1, names) => ({ textures: P1.sheets.map((c, s) => ({ image: names[s] + '.png', format: 'RGBA8888', size: { w: c.width, h: c.height }, scale: 1, frames: P1.fr.filter(f => f.s === s).map(f => ({ filename: f.key, ...boFr(f), duration: Math.round(1000 / R.fps) })) })), animations: Object.fromEntries(P1.G.filter(g => !g.one).map(g => [g.nm, P1.fr.filter(f => f.g === g).map(f => f.key)])), meta: { ...BOAPP, yugoart: boStage(R, P1) } });
/* Ein Bogen, so lesen es PixiJS und Phaser (atlas) */
function boJson(R, P1, names, s) {
  const L = P1.fr.filter(f => f.s === s), an = {}; for (const g of P1.G) if (!g.one) { const q = P1.fr.filter(f => f.g === g); if (q[0]?.s === s) an[g.nm] = q.map(f => f.key); } const n = P1.sheets.length, c = P1.sheets[s];
  return { frames: Object.fromEntries(L.map(f => [f.key, { ...boFr(f), duration: Math.round(1000 / R.fps) }])), animations: an, meta: { ...BOAPP, image: names[s] + '.png', format: 'RGBA8888', size: { w: c.width, h: c.height }, scale: '1', ...(n > 1 && !s ? { related_multi_packs: names.slice(1).map(q => q + '.json') } : {}), ...(s ? {} : { yugoart: boStage(R, P1) }) } };
}
function boGodot(R, P1, f, names) {
  const L = P1.fr.filter(q => q.g.f === f), used = [...new Set(L.map(q => q.s))], sub = new Map(), S1 = [], id = q => { const k = [q.s, q.x, q.y, q.w, q.h, q.ox, q.oy].join(); let r = sub.get(k); if (!r) { sub.set(k, r = 'bild_' + (sub.size + 1)); S1.push(`[sub_resource type="AtlasTexture" id="${r}"]\natlas = ExtResource("${q.s + 1}")\nregion = Rect2(${q.x}, ${q.y}, ${q.w}, ${q.h})\n${q.w !== q.W || q.h !== q.H ? `margin = Rect2(${q.ox}, ${q.oy}, ${q.W - q.w}, ${q.H - q.h})\n` : ''}filter_clip = true\n`); } return r; };
  const an = P1.G.filter(g => g.f === f).map(g => `{\n"frames": [${L.filter(q => q.g === g).map(q => `{\n"duration": 1.0,\n"texture": SubResource("${id(q)}")\n}`).join(', ')}],\n"loop": ${!!g.c.loop},\n"name": &"${g.c.name || 'default'}",\n"speed": ${R.fps.toFixed(1)}\n}`).join(', '), ext = used.map(s => `[ext_resource type="Texture2D" path="${names[s]}.png" id="${s + 1}"]\n`).join('');
  return `[gd_resource type="SpriteFrames" load_steps=${used.length + S1.length + 1} format=3]\n\n${ext}\n${S1.join('\n')}\n[resource]\nanimations = [${an}]\n`;
}
/* Fertige Szene: die Figur mit Drehpunkt, auf Wunsch gleich mit der ersten Bewegung */
const boGodotTscn = (R, P1, f) => { const g = P1.G.filter(q => q.f === f), a = P1.fr.find(q => q.g.f === f); return `[gd_scene load_steps=2 format=3]\n\n[ext_resource type="SpriteFrames" path="${f.name}.tres" id="1"]\n\n[node name="${f.name}" type="AnimatedSprite2D"]\nsprite_frames = ExtResource("1")\nanimation = &"${g[0].c.name || 'default'}"\nautoplay = "${g[0].c.name || 'default'}"\ncentered = false\noffset = Vector2(${-a.px}, ${-a.py})\n`; };
function boCss(R, P1, names) {
  let s = ''; for (const f of R.figs) { const q = P1.fr.filter(z => z.g.f === f), a = q[0]; s += `.${f.name} { width: ${a.W}px; height: ${a.H}px; background: url("${names[a.s]}.png") -${a.x}px -${a.y}px no-repeat; }\n`; for (const g of P1.G.filter(z => z.f === f && !z.one)) { const L = q.filter(z => z.g === g), n = L.length; s += `.${f.name}.${g.c.name} { animation: ${g.nm} ${+(n / R.fps).toFixed(4)}s step-end ${g.c.loop ? 'infinite' : 'forwards'}; }\n@keyframes ${g.nm} {\n${L.map((z, i) => `  ${+(i / n * 100).toFixed(4)}%${i === n - 1 ? ', 100%' : ''} { background-position: -${z.x}px -${z.y}px;${P1.sheets.length > 1 ? ` background-image: url("${names[z.s]}.png");` : ''} }`).join('\n')}\n}\n`; } } return s;
}
/* Kleine Seite zum Anschauen: spielt alle Bewegungen ohne weitere Programme ab */
function boSchau(R, P1, names, titel) {
  const D1 = { fps: R.fps, bild: names.map(n => n + '.png'), figuren: [...R.figs].sort((a, b) => !!b.clips[0].name - !!a.clips[0].name).map(f => ({ name: f.name, b: P1.fr.find(q => q.g.f === f).W, h: P1.fr.find(q => q.g.f === f).H, clips: P1.G.filter(g => g.f === f).map(g => ({ name: g.c.name, loop: g.c.loop, fr: P1.fr.filter(q => q.g === g).map(q => q.leer ? null : [q.s, q.x, q.y, q.w, q.h, q.ox, q.oy]) })) })) };
  return `<!DOCTYPE html>\n<html lang="${LANG === 'sc' ? 'sr-Cyrl' : LANG === 'sr' ? 'sr-Latn' : LANG}"><meta charset="utf-8"><meta name="viewport" content="width=device-width,initial-scale=1"><title>${esc(titel)}</title>\n<style>body{margin:0;padding:24px;font:15px/1.4 system-ui,sans-serif;background:#e9eaee;color:#1c1c1e}main{display:flex;flex-wrap:wrap;gap:20px;align-items:flex-end}figure{margin:0;text-align:center}canvas{display:block;margin:auto;max-width:90vw;max-height:60vh;background:repeating-conic-gradient(#dfe1e6 0 25%,#fff 0 50%) 0/16px 16px;border-radius:4px}figcaption{margin:6px 0}button{font:inherit;padding:4px 10px;margin:2px;border:1px solid #9aa0ac;border-radius:4px;background:#fff;cursor:pointer}button.an{background:#1f5fd1;color:#fff}</style>\n<h1>${esc(titel)}</h1><main></main>\n<script>\nconst D = ${JSON.stringify(D1).replace(/</g, '\\u003c')};\nconst laden = src => new Promise((ok, no) => { const i = new Image(); i.onload = () => ok(i); i.onerror = no; i.src = src; });\nPromise.all(D.bild.map(laden)).then(B => {\n  for (const f of D.figuren) {\n    const r = document.createElement('figure'), c = document.createElement('canvas'), t = document.createElement('figcaption'), g = c.getContext('2d'); let clip = f.clips[0], t0 = performance.now(), alt = -1;\n    c.width = f.b; c.height = f.h; t.textContent = f.name; r.append(c, t); document.querySelector('main').append(r);\n    for (const q of f.clips) if (q.name) { const b = document.createElement('button'); b.textContent = q.name; b.className = q === clip ? 'an' : ''; b.onclick = () => { clip = q; t0 = performance.now(); alt = -1; for (const n of r.querySelectorAll('button')) n.className = n === b ? 'an' : ''; }; r.append(b); }\n    const mal = jetzt => { const n = clip.fr.length, i = Math.floor(Math.max(0, jetzt - t0) / 1000 * D.fps), k = clip.loop ? i % n : Math.min(i, n - 1); if (k !== alt) { alt = k; g.clearRect(0, 0, f.b, f.h); const z = clip.fr[k]; if (z) g.drawImage(B[z[0]], z[1], z[2], z[3], z[4], z[5], z[6], z[3], z[4]); } requestAnimationFrame(mal); }; requestAnimationFrame(mal);\n  }\n});\n<\/script></html>\n`;
}
function boLies(R, P1, o, base, names) {
  const g = [...P1.G].sort((a, b) => b.c.fr.length - a.c.fr.length)[0], f = g.f, L = [`${spT('Bilderbogen')}: ${doc.name}`, '', spT('Zum Anschauen „vorschau.html“ doppelklicken.'), ''], one = g.one, multi = P1.sheets.length > 1;
  if (o.z === 'web') L.push('Phaser 3:', multi ? `  this.load.multiatlas('${base}', '${base}.json');` : `  this.load.atlas('${base}', '${base}.png', '${base}.json');`, ...(one ? [`  this.add.sprite(${Math.round(f.x)}, ${Math.round(f.y)}, '${base}', '${g.nm}');`] : [`  this.anims.create({ key: '${g.nm}', frameRate: ${R.fps}, repeat: ${g.c.loop ? -1 : 0},`, `    frames: this.anims.generateFrameNames('${base}', { prefix: '${g.nm}_', start: 1, end: ${g.c.fr.length}, zeroPad: ${boPad(0, g.c.fr.length).length} }) });`, `  this.add.sprite(${Math.round(f.x)}, ${Math.round(f.y)}, '${base}').play('${g.nm}');`]), '', 'PixiJS 8:', `  const bogen = await Assets.load('${names[0]}.json');`, ...(one ? [`  const figur = new Sprite(bogen.textures['${g.nm}']);`] : [`  const figur = new AnimatedSprite(bogen.animations['${g.nm}']);`, `  figur.animationSpeed = ${R.fps} / 60; figur.loop = ${!!g.c.loop}; figur.play();`]), `  figur.position.set(${Math.round(f.x)}, ${Math.round(f.y)}); app.stage.addChild(figur);`);
  if (o.z === 'godot') L.push(spT('Den ganzen Ordner in dein Godot-Projekt kopieren. Zu jeder Figur gibt es eine Szene (.tscn), die du auf deine Bühne ziehst, und ihre Bilder (.tres).'), '', `  $${f.name}.play("${g.c.name || 'default'}")`);
  if (o.z === 'unity') L.push(spT('Das Bild in den Ordner „Assets“ ziehen. Im Inspector „Sprite Mode“ auf „Multiple“ stellen, dann im Sprite Editor „Slice“ mit „Grid By Cell Size“ und diesen Werten:'), '', ...P1.cells.flatMap((c, i) => c.f === P1.cells[i - 1]?.f || !c.f.clips[0].name ? [] : [`  ${P1.names[i]}.png`, `    Pixel Size: X ${c.w}, Y ${c.h}`, '    Offset: X 0, Y 0', `    Padding: X ${c.gap}, Y ${c.gap}`, `    Pivot: ${{ fuss: 'Bottom', mitte: 'Center', ecke: 'Top Left' }[o.piv]}`, `    ${spT('Reihen von oben nach unten')}: ${P1.G.filter(q => q.f === c.f).map(q => `${q.c.name} (${q.c.fr.length})`).join(', ')}`]), '', spT('Bilder ohne Bewegung brauchen kein Zerschneiden, dort bleibt „Single“ eingestellt.'));
  if (o.z === 'gm') L.push(spT('Die Bilder in GameMaker als Sprite importieren. An „_strip“ mit einer Zahl im Dateinamen erkennt GameMaker, wie viele Einzelbilder nebeneinander liegen.'), '', `  Origin: ${{ fuss: 'Bottom Centre', mitte: 'Middle Centre', ecke: 'Top Left' }[o.piv]}`, `  Speed: ${R.fps} fps`);
  if (o.z === 'css') L.push(`  <link rel="stylesheet" href="${base}.css">`, `  <div class="${f.name}${one ? '' : ' ' + g.c.name}"></div>`);
  return L.filter(q => q !== false && q !== undefined).join('\r\n') + '\r\n';
}
async function boFiles(R, P1, o) {
  const base = boSlug(doc.name, 'Bilderbogen'), { names } = P1, n = P1.sheets.length, te = new TextEncoder(), L = [], js = v => JSON.stringify(v, null, 1), t = (name, s) => L.push({ name, data: te.encode(s) });
  for (const [i, c] of P1.sheets.entries()) L.push({ name: names[i] + '.png', data: new Uint8Array(await (await toBlob(c, 'image/png')).arrayBuffer()) }); const px = L.reduce((s, f) => s + f.data.length, 0);
  if (o.z === 'godot') for (const f of R.figs) { t(f.name + '.tres', boGodot(R, P1, f, names)); t(f.name + '.tscn', boGodotTscn(R, P1, f)); } if (o.z === 'css') t(base + '.css', boCss(R, P1, names));
  if (n === 1 && !P1.strip) t(base + '.json', js(boJson(R, P1, names, 0))); else { t(base + '.json', js(boMulti(R, P1, names))); if (o.z === 'web') P1.sheets.forEach((_, i) => t(names[i] + '.json', js(boJson(R, P1, names, i)))); }
  t('vorschau.html', boSchau(R, P1, names, doc.name)); t('LIESMICH.txt', boLies(R, P1, o, base, names)); return { name: base + '-bilderbogen.zip', blob: zip(L), L, px };
}
/* Welche Anordnung zu welchem Spielprogramm passt */
const BOFEST = { web: ['eng', 'raster'], godot: ['eng', 'raster'], unity: ['raster'], gm: ['streifen'], css: ['raster'] };
