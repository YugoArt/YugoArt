'use strict';
/* Mischmodi, die der Browser nicht kennt (linear abwedeln, lineares Licht, Lichtpunkt ...), aus denen gebaut, die er kennt.
   Das Objekt wird dafür ein- bis viermal mit umgerechneten Farben übereinandergelegt. B = Untergrund, S = Objekt, a = Deckung.
   Jede Folge ergibt auf deckendem Untergrund genau (1 - a) B + a f(B, S). Zum Beispiel linear abwedeln, f = min(1, B + S):
   erst abdunkeln mit 1 - S, dann S addieren. So läuft nichts über, auch nicht bei halber Deckkraft.
   Auf durchsichtigem Untergrund gibt es nichts zu mischen, dort steht der ähnlichste einfache Modus (alt). */
const bxAdd = (k, d) => [[-k, 1 - d, 'darken'], [k, d, 'plus-lighter']], bxSub = (k, d) => [[k, d, 'lighten'], [k, d, 'minus']];
/* Schritte: Farbe mal k plus d, dann der Mischmodus */
const BX = {
  'linear-dodge': { n: 'linear abwedeln (addieren)', alt: 'plus-lighter', s: bxAdd(1, 0) },
  'linear-burn': { n: 'linear nachbelichten', alt: 'multiply', s: bxSub(-1, 1) },
  'linear-light': { n: 'lineares Licht', alt: 'hard-light', s: [...bxSub(-2, 1), ...bxAdd(2, -1)] },
  'vivid-light': { n: 'strahlendes Licht', alt: 'hard-light', s: [[2, 0, 'color-burn'], [2, -1, 'color-dodge']] },
  'pin-light': { n: 'Lichtpunkt', alt: 'hard-light', s: [[2, 0, 'darken'], [2, -1, 'lighten']] },
  /* Deckkraft wirkt hier wie „Fläche“ in Photoshop: je kleiner, desto weicher der Übergang */
  'hard-mix': { n: 'hart mischen', alt: 'hard-light', s: [[-1, 1, 'flach'], [-1, 1, 'minus'], [0, 1, 'teilen']] },
  subtract: { n: 'subtrahieren', alt: 'difference', s: bxSub(1, 0) },
  divide: { n: 'dividieren', alt: 'color-dodge', s: [[-1, 1, 'color-dodge']] },
  dissolve: { n: 'sprenkeln', alt: 'normal' }
};
const bxHas = js => /"bm":"(linear-(dodge|burn|light)|vivid-light|pin-light|hard-mix|subtract|divide|dissolve)"/.test(js);
const bxMix = L => L.some(i => !i.hide && (i.bm && i.bm !== 'normal' || i.type === 'group' && !i.iso && !i.clip && bxMix(i.items)));
/* Deckt ein Objekt den Rahmen b ganz und undurchsichtig? */
const bxFull = (it, b) => {
  if (it.hide || it.adjl || (it.op ?? 1) < 1 || it.bm && it.bm !== 'normal' || mkOn(it) || (it.fx || []).some(f => !f.off)) return false; if (it.type === 'group') return !it.clip && it.items.some(c => bxFull(c, b));
  const m = it.m; if (it.type === 'sym') { const s = sym(it.sym); if (!s || !m || Math.abs(m[1]) + Math.abs(m[2]) > 1e-6 || !m[0] || !m[3]) return false; const p = ap(inv(m), b.x, b.y), q = ap(inv(m), b.x + b.w, b.y + b.h), c = { x: Math.min(p.x, q.x), y: Math.min(p.y, q.y), w: Math.abs(p.x - q.x), h: Math.abs(p.y - q.y) }; return s.items.some(i => bxFull(i, c)); }
  if (it.type === 'image' ? !(it.opq === it.asset || /^data:image\/jpe?g/.test(assets[it.asset] || '')) : it.type !== 'rect' || it.r?.some(v => v) || !it.attrs.some(a => a.on && a.k === 'fill' && a.t === 'solid' && (a.alpha ?? 1) >= 1)) return false;
  if (!m || Math.abs(m[1]) + Math.abs(m[2]) > 1e-6) return false; const g = bounds(it), t = .6; return g.x <= b.x + t && g.y <= b.y + t && g.x + g.w >= b.x + b.w - t && g.y + g.h >= b.y + b.h - t;
};
/* Was liegt unter dem Objekt? 'voll' = deckend, 'blatt' = bis hinunter zum Papier, 'frei' = kann durchsichtig sein */
let bxOf = '', bxMem = new Map();
function bxUnder(it) {
  if (bxOf !== last) { bxOf = last; bxMem.clear(); } let r = bxMem.get(it.id); if (r) return r; r = 'frei'; const f = find(it.id); let e = f && FINDM.get(it.id), b = f && visBounds(f.it); if (f && !(e && e.it === f.it && findOk(e))) { FINDM.clear(); for (const l of doc.layers) findAll(l.items, l, null); e = FINDM.get(it.id); }
  if (e && b) {
    const p = doc.pages.reduce((q, v) => uni(q, v), null), x = Math.max(b.x, p.x), y = Math.max(b.y, p.y), w = Math.min(b.x + b.w, p.x + p.w) - x, h = Math.min(b.y + b.h, p.y + p.h) - y; if (w > 0 && h > 0) b = { x, y, w, h };
    for (; e; e = e.up) {
      if (e.items && e.items.slice(0, e.i).some(c => bxFull(c, b))) { r = 'voll'; break; } const u = e.up?.it;
      if (!u) { r = doc.layers.slice(0, doc.layers.indexOf(e.layer)).some(l => l.vis && l.items.some(c => bxFull(c, b))) ? 'voll' : 'blatt'; break; }
      if (u.type === 'group' && u.clip?.attrs.some(a => a.on && a.k === 'fill' && a.t === 'solid' && (a.alpha ?? 1) >= 1)) { r = 'voll'; break; }
      if (u.type !== 'group' || u.clip || u.iso || (u.op ?? 1) < 1 || u.bm && u.bm !== 'normal' || mkOn(u) || (u.fx || []).some(q => !q.off)) break;
    }
  } bxMem.set(it.id, r); return r;
}
/* Für den Zeichenspeicher in app.js: ändert sich der Untergrund, muss neu gezeichnet werden */
const bxKey = it => [...walk([it])].filter(q => BX[q.it.bm]).map(q => bxUnder(q.it)).join();
/* C.paper: unter allem liegt deckendes Papier (Bildschirm, Ausgabe mit Hintergrund) */
function bxHtml(h, it, C, W) {
  const X = BX[it.bm], op = clamp(it.op ?? 1, 0, 1), id = C.noid ? '' : ` data-id="${it.id}"`, u = bxUnder(it); let b = visBounds(it); if (W && b) b = uni(b, warpBox(b, W)); h = h.replaceAll('<!--schnitt-->', ''); if (!b) return `<g${id}>${h}</g>`;
  const plain = `<g${id}${op < 1 ? ` opacity="${n3(op)}"` : ''} style="mix-blend-mode:${X.alt}">${h}</g>`; if (X.s && u !== 'voll' && !(u === 'blatt' && C.paper)) return plain; b = grow(b, 2);
  const j = nid(), flt = (i, s) => `<filter id="${i}" filterUnits="userSpaceOnUse" x="${n3(b.x)}" y="${n3(b.y)}" width="${n3(b.w)}" height="${n3(b.h)}" color-interpolation-filters="sRGB">${s}</filter>`, lin = (k, d) => ['R', 'G', 'B'].map(c => `<feFunc${c} type="linear" slope="${k}" intercept="${d}"/>`).join('');
  /* Sprenkeln: jeder Punkt ist ganz da oder ganz weg, je nach Deckung. Die Tabelle macht aus dem Rauschen gleichmäßig verteilte Werte */
  if (!X.s) return `<g${id} data-bx="1"><defs>${flt(j, `<feTurbulence type="fractalNoise" baseFrequency="1.37" numOctaves="1" seed="7" result="t"/><feColorMatrix in="t" values="0 0 0 0 0 0 0 0 0 0 0 0 0 0 0 0 0 0 1 0"/><feComponentTransfer result="n"><feFuncA type="table" tableValues="0 0 0 .02 .08 .22 .5 .78 .92 .98 1 1 1"/></feComponentTransfer><feComponentTransfer in="SourceGraphic" result="s"><feFuncA type="linear" slope="${n3(op)}"/></feComponentTransfer><feComposite in="s" in2="n" operator="arithmetic" k2="255" k3="-255" result="m"/><feComponentTransfer in="SourceGraphic"><feFuncA type="linear" slope="255"/></feComponentTransfer><feComposite in2="m" operator="in"/>`)}</defs><g filter="url(#${j})">${h}</g></g>`;
  let defs = '', body = ''; X.s.forEach(([k, d, m], n) => {
    const i = j + 'f' + n, flat = m === 'minus' || m === 'flach' || m === 'teilen', same = !flat && k === 1 && !d, a = flat || op >= 1 ? '' : ` opacity="${n3(op)}"`;
    /* minus: Differenz mit einer deckenden Farbe, in die die Deckung schon eingerechnet ist. Der Untergrund ist dort nie dunkler */
    if (!same) defs += flt(i, flat ? `<feComponentTransfer in="SourceGraphic" result="c">${lin(k, d)}<feFuncA type="linear" slope="${n3(op)}"/></feComponentTransfer><feComponentTransfer in="SourceAlpha" result="k"><feFuncA type="linear" slope="255"/></feComponentTransfer><feMerge><feMergeNode in="k"/><feMergeNode in="c"/></feMerge>` : `<feComponentTransfer>${lin(k, d)}</feComponentTransfer>`);
    const at = `${a}${same ? '' : ` filter="url(#${i})"`} style="mix-blend-mode:${{ minus: 'difference', flach: 'lighten', teilen: 'color-dodge' }[m] || m}"`; body += n ? `<use href="#${j}s"${at} pointer-events="none"/>` : `<g${at}>${X.s.length > 1 ? `<g id="${j}s">${h}</g>` : h}</g>`;
  }); return `<g${id} data-bx="1">${defs ? `<defs>${defs}</defs>` : ''}${body}</g>`;
}
