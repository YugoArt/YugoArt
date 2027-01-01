/* Formen wie in Fireworks: ein Objekttyp „shape“ mit gelben Anfassern, die sich auch später noch ziehen lassen.
   Alle Maße liegen im Kasten 0…w × 0…h, m setzt ihn ins Dokument. */
const CORNER = { cut: 'abgeflacht', round: 'rund', scoop: 'nach innen gewölbt' }, CNEXT = { cut: 'round', round: 'scoop', scoop: 'cut' };
const SHNAME = { corner: 'Rechteck mit Ecken', ring: 'Donut', smart: 'Intelligentes Polygon', pie: 'Torte', ell: 'L-Form', arrow: 'Pfeil', spiral: 'Spirale', star: 'Stern' };
const shName = it => it.kind === 'corner' ? { cut: 'Abgeflachtes Rechteck', round: 'Abgerundetes Rechteck', scoop: 'Schräges Rechteck' }[it.ct[0]] : SHNAME[it.kind];

/* ---------- Geometrie ---------- */
/* Pfeil mit Knick: bl Länge ab Schaftkante (negativ = nach oben), bw Breite des Endes, br Rundung, alles relativ */
const arrowBend = ({ w, h, hl, sh, dbl, bl, bw, br }) => {
  if (dbl || !bl) return null; const c = h / 2, s = c * clamp(sh, .02, 1), L = Math.min(hl * h, w), B = Math.abs(bl) * h, W = clamp((bw ?? sh) * h, Math.min(w - L, h * .02), Math.max(w - L, 0)), M = Math.max(0, Math.min(w - L, 2 * s + B)), R = clamp(br || 0, 0, 1) * M;
  return { c, s, L, W, B, M, R, r: clamp(R - Math.min(W, 2 * s), 0, Math.max(0, Math.min(w - L - W, B))), up: bl < 0 };
};
const SHGEO = {
  corner({ w, h, r, ct }) {
    const p = [], mx = Math.min(w, h) / 2; [[0, 0, 0, 1, 1, 0], [w, 0, -1, 0, 0, 1], [w, h, 0, -1, -1, 0], [0, h, 1, 0, 0, -1]].forEach(([x, y, ax, ay, bx, by], i) => {
      const q = clamp(r[i] || 0, 0, mx), t = ct[i], k = q * K; if (!q) return p.push(P(x, y));
      const o = t === 'round' ? [-ax * k, -ay * k] : t === 'scoop' ? [bx * k, by * k] : [0, 0], n = t === 'round' ? [-bx * k, -by * k] : t === 'scoop' ? [ax * k, ay * k] : [0, 0];
      p.push(P(x + ax * q, y + ay * q, 0, 0, ...o), P(x + bx * q, y + by * q, ...n));
    }); return [{ closed: true, pts: p }];
  },
  ring(it) {
    const { w, h, ri, a0, a1, cuts } = it, n = it.kind === 'smart' ? it.n : 0, X = w / 2, Y = h / 2, full = a1 - a0 >= 359.99, C = [...cuts].map(c => a0 + ((c - a0) % 360 + 360) % 360).filter(c => c > a0 + .01 && c < a1 - .01).sort((a, b) => a - b);
    const rim = (k, a, b) => n ? ngon(n, a, b).map(q => P(X + q.x * X * k, Y + q.y * Y * k)) : arcPts(X, Y, X * k, Y * k, a, b);
    const loop = k => { if (n) { const v = Array.from({ length: n }, (_, i) => { const a = (-90 + i * 360 / n) * D2R; return { x: X + X * k * Math.cos(a), y: Y + Y * k * Math.sin(a) }; }); return softPoly(v, () => it.round || 0); } const p = arcPts(X, Y, X * k, Y * k, 0, 360), l = p.pop(); p[0].ix = l.ix; p[0].iy = l.iy; return { closed: true, pts: p }; };
    if (full && !C.length && !(it.kind === 'pie' && cuts.length)) return ri > .001 ? [loop(1), revSub(loop(ri))] : [loop(1)];
    const E = full ? (C.length ? [...(cuts.some(c => Math.abs(((c - a0) % 360 + 360) % 360) < .01) ? [a0] : []), ...C] : [a0]) : [a0, ...C, a1]; if (full) E.push(E[0] + 360);
    return E.slice(1).map((b, i) => { const a = E[i], o = rim(1, a, b); if (!n) { o[0].s = o[o.length - 1].s = 0; } if (ri > .001) { const q = revSub({ closed: false, pts: rim(ri, a, b) }).pts; q[0].s = q[q.length - 1].s = 0; o.push(...q); } else o.push(P(X, Y)); return { closed: true, pts: o }; });
  },
  ell({ w, h, tx, ty, r }) {
    const x = w * clamp(tx, .02, 1), y = h * clamp(ty, .02, 1), R = clamp(r, 0, Math.min(w, h)), q = Math.min(Math.max(0, R - Math.min(x, y)), w - x, h - y), k = 1 - K, p = R ? [P(0, R, 0, 0, 0, -R * K), P(R, 0, -R * K, 0)] : [P(0, 0)];
    void k; p.push(P(w, 0), P(w, y)); q > .01 ? p.push(P(x + q, y, 0, 0, -q * K, 0), P(x, y + q, 0, -q * K)) : p.push(P(x, y)); p.push(P(x, h), P(0, h)); return [{ closed: true, pts: p }];
  },
  arrow(it) {
    const { w, h, hl, sh, bk, nt, dbl } = it, g = arrowBend(it); if (g) {
      const { c, s, L, W, B, R, r, up } = g, b = clamp(bk * h, -L, w - L), k = K, p = R > .01 ? [P(0, c - s + R, 0, 0, 0, -R * k), P(R, c - s, -R * k, 0)] : [P(0, c - s)];
      p.push(P(w - L, c - s), P(w - L - b, 0), P(w, c), P(w - L - b, h), P(w - L, c + s)); r > .01 ? p.push(P(W + r, c + s, 0, 0, -r * k, 0), P(W, c + s + r, 0, -r * k)) : p.push(P(W, c + s)); p.push(P(W, c + s + B), P(0, c + s + B));
      if (up) for (const q of p) { q.y = h - q.y; q.iy = -q.iy; q.oy = -q.oy; } return [{ closed: true, pts: p }];
    }
    const c = h / 2, s = c * clamp(sh, .02, 1), L = Math.min(hl * h, dbl ? w / 2 : w), b = clamp(bk * h, -L, dbl ? w / 2 - L : w - L), n = clamp(nt * h, -w, w - L), up = [], T = [[w - L, c - s], [w - L - b, 0]];
    if (dbl) up.push([0, c], [L + b, 0], [L, c - s]); else { up.push([n, c]); up.push([0, c - s]); } up.push(...T);
    const dn = up.slice(dbl || Math.abs(n) > .001 ? 1 : 0).map(([x, y]) => [x, h - y]).reverse(), all = [...(dbl || Math.abs(n) > .001 ? up : up.slice(1)), [w, c], ...(dbl || Math.abs(n) > .001 ? dn : dn.slice(0, -1))]; return [polySub(all.map(([x, y]) => ({ x, y })))];
  },
  spiral({ w, h, n, ri, gr }) {
    const N = Math.max(4, Math.ceil(n * 12)), g = gr || 1, W = n * 2 * Math.PI, at = t => { const a = t * W, r = ri + (1 - ri) * Math.pow(t, g); return [w / 2 * (1 + r * Math.cos(a)), h / 2 * (1 + r * Math.sin(a))]; }, e = 1e-4;
    return [{ closed: false, pts: Array.from({ length: N + 1 }, (_, i) => { const t = i / N, [x, y] = at(t), p = at(Math.max(0, t - e)), q = at(Math.min(1, t + e)), k = 1 / (Math.min(1, t + e) - Math.max(0, t - e)) / N / 3, dx = (q[0] - p[0]) * k, dy = (q[1] - p[1]) * k; return P(x, y, i ? -dx : 0, i ? -dy : 0, i < N && (i || g >= 1) ? dx : 0, i < N && (i || g >= 1) ? dy : 0, 1); }) }];
  },
  star({ w, h, n, ri, rt, rv }) { return [softPoly(starPts(w, h, n, ri), i => i % 2 ? rv : rt)]; }
};
SHGEO.pie = SHGEO.smart = SHGEO.ring;
const starPts = (w, h, n, ri) => Array.from({ length: n * 2 }, (_, i) => { const a = -Math.PI / 2 + i * Math.PI / n, k = i % 2 ? ri : 1; return { x: w / 2 * (1 + k * Math.cos(a)), y: h / 2 * (1 + k * Math.sin(a)) }; });
/* Randpunkte eines regelmäßigen Vielecks zwischen zwei Winkeln (Umkreis 1, erste Ecke oben) */
function ngon(n, a, b) { const st = 360 / n, at = d => { const f = (((d + 90) % st) + st) % st - st / 2, r = Math.cos(st / 2 * D2R) / Math.cos(f * D2R); return { x: r * Math.cos(d * D2R), y: r * Math.sin(d * D2R) }; }, p = [at(a)]; for (let k = Math.floor((a + 90) / st + 1e-6) + 1; -90 + k * st < b - 1e-4; k++) p.push(at(-90 + k * st)); p.push(at(b)); return p; }
function softPoly(v, f) {
  const c = v.length, p = []; v.forEach((b, i) => { const k = clamp(f(i) || 0, 0, 1); if (!k) return p.push(P(b.x, b.y)); const a = v[(i + c - 1) % c], d = v[(i + 1) % c], A = len(a, b) || 1, B = len(d, b) || 1, t = Math.min(A, B) / 2 * k, u = [(a.x - b.x) / A * t, (a.y - b.y) / A * t], w = [(d.x - b.x) / B * t, (d.y - b.y) / B * t]; p.push(P(b.x + u[0], b.y + u[1], 0, 0, -u[0] * .6, -u[1] * .6), P(b.x + w[0], b.y + w[1], -w[0] * .6, -w[1] * .6)); });
  return { closed: true, pts: p };
}
const shapeSubs = it => SHGEO[it.kind](it);

/* ---------- Anfasser ---------- */
const pct = v => Math.round(v * 100) + ' %', dg = v => Math.round(((v % 360) + 360) % 360) + '°', rimPt = (it, a, k = 1) => { const s = it.kind === 'smart' ? ngon(it.n, a, a + 1e-3)[0] : { x: Math.cos(a * D2R), y: Math.sin(a * D2R) }; return { x: it.w / 2 * (1 + s.x * k), y: it.h / 2 * (1 + s.y * k) }; };
const angAt = (it, q) => Math.atan2((q.y / it.h - .5), (q.x / it.w - .5)) / D2R, radAt = (it, q) => Math.hypot(q.x / it.w - .5, q.y / it.h - .5) * 2, near360 = (a, b) => { let d = (a - b) % 360; if (d > 180) d -= 360; if (d < -180) d += 360; return d; };
const ringHandles = it => {
  const H = [], full = it.a1 - it.a0 >= 359.99, mid = full ? it.a0 + (it.kind === 'smart' ? 180 : 45) : (it.a0 + it.a1) / 2;
  if (it.kind === 'smart') { H.push({ id: 'n', ...rimPt(it, -90 + 360 / it.n), t: 'Zahl der Seiten: ' + it.n }); if (full && !it.cuts.length) H.push({ id: 'soft', ...rimPt(it, -90, 1 - .22 - it.round * .3), t: 'Ecken runden: ' + pct(it.round) }); }
  H.push({ id: 'ri', ...rimPt(it, mid, it.ri), t: it.ri > .001 ? 'Innenradius: ' + pct(it.ri) : 'Nach außen ziehen macht ein Loch' });
  if (!full || !it.cuts.length) H.push({ id: 'a0', ...rimPt(it, it.a0), t: full ? 'Ziehen öffnet die Form, Alt + Ziehen teilt sie' : 'Anfang: ' + dg(it.a0 + 90) + ' (Alt + Ziehen teilt)' }); if (!full) H.push({ id: 'a1', ...rimPt(it, it.a1), t: 'Ende: ' + dg(it.a1 + 90) + ' (Alt + Ziehen teilt)' });
  it.cuts.forEach((c, i) => H.push({ id: 'c' + i, ...rimPt(it, c), t: 'Teilung: ' + dg(c + 90) + ' (Alt + Ziehen teilt weiter, Alt + Klick entfernt)' })); return H;
};
const SHH = {
  corner: it => it.r.map((r, i) => { const q = clamp(r, 0, Math.min(it.w, it.h) / 2), d = Math.max(q, Math.min(9 / view.z, it.w / 2, it.h / 2)); return { id: 'r' + i, x: i === 1 || i === 2 ? it.w - d : d, y: i > 1 ? it.h - d : d, t: `Ecke ${CORNER[it.ct[i]]}, ${u2(q)} (Klick wechselt die Art, Alt nur diese Ecke)` }; }),
  ring: ringHandles, pie: ringHandles, smart: ringHandles,
  ell: it => [{ id: 't', x: it.w * it.tx, y: it.h * it.ty, t: `Stärke ${u2(it.w * it.tx)} / ${u2(it.h * it.ty)} (Umschalt: beide gleich)` }, { id: 'r', x: Math.min(it.w, it.h, it.r) * .3, y: Math.min(it.w, it.h, it.r) * .3, t: 'Rundung: ' + u2(it.r) }],
  arrow: it => { const L = Math.min(it.hl * it.h, it.dbl ? it.w / 2 : it.w), c = it.h / 2, g = arrowBend(it), fy = y => g?.up ? it.h - y : y, s = c * clamp(it.sh, .02, 1), bend = it.dbl ? [] : g ? [{ id: 'bcor', x: g.R * .3, y: fy(c - s + g.R * .3), t: 'Knick runden: ' + pct(it.br || 0) }, { id: 'bw', x: g.W, y: fy(c + s + g.B), t: 'Breite des Endes: ' + u2(g.W) }, { id: 'bend', x: g.W / 2, y: fy(c + s + g.B), t: `Knick: ${u2(g.B)} (Klick macht den Schaft wieder gerade)` }] : [{ id: 'bend', x: 0, y: c + s, t: 'Nach unten oder oben ziehen knickt den Schaft ab' }]; return [...bend, { id: 'neck', x: it.w - L, y: c - c * it.sh, t: `Spitze ${u2(L)}, Schaft ${pct(it.sh)}` }, { id: 'barb', x: it.w - L - clamp(it.bk * it.h, -L, it.w - L), y: 0, t: 'Widerhaken schräg stellen' }, ...(it.dbl || g ? [] : [{ id: 'tail', x: clamp(it.nt * it.h, -it.w, it.w - L), y: c, t: 'Ende einkerben' }]), { id: 'tip', x: it.w, y: c, t: it.dbl ? 'Klick: nur eine Spitze' : 'Ziehen ändert die Länge, Klick macht einen Doppelpfeil' }]; },
  spiral: it => { const at = t => { const a = t * it.n * 2 * Math.PI, r = it.ri + (1 - it.ri) * Math.pow(t, it.gr || 1); return { x: it.w / 2 * (1 + r * Math.cos(a)), y: it.h / 2 * (1 + r * Math.sin(a)) }; }; return [{ id: 'end', ...at(1), t: 'Windungen: ' + nf(it.n) }, { id: 'ri', ...at(0), t: 'Öffnung innen: ' + pct(it.ri) }, { id: 'gr', x: it.w / 2 * (1 + it.ri + (1 - it.ri) * Math.pow(Math.max(1, Math.round(it.n / 2)) / it.n, it.gr || 1)), y: it.h / 2, t: 'Nach außen weiter werden: ' + nf(it.gr || 1) }]; },
  star: it => { const v = starPts(it.w, it.h, it.n, it.ri), mv = (i, k) => ({ x: lerp(v[i].x, it.w / 2, k), y: lerp(v[i].y, it.h / 2, k) }), l = v.length - 1, o = (i, k) => ({ x: v[i].x + (v[i].x - it.w / 2) * k / Math.max(.2, it.ri), y: v[i].y + (v[i].y - it.h / 2) * k / Math.max(.2, it.ri) }); return [{ id: 'n', ...v[2], t: 'Zacken: ' + it.n }, { id: 'ri', ...v[1], t: 'Tiefe: ' + pct(1 - it.ri) }, { id: 'rt', ...mv(0, .1 + it.rt * .25), t: 'Spitzen runden: ' + pct(it.rt) }, { id: 'rv', ...o(l, .1 + it.rv * .25), t: 'Täler runden: ' + pct(it.rv) }]; }
};
/* it wird vom Ausgangszustand o her geändert, q ist der Mauspunkt im Kasten */
const ringDrag = (it, o, id, q, e, d) => {
  let a = angAt(o, q); if (e.sh) a = Math.round(a / 15) * 15; const span = o.a1 - o.a0, full = span >= 359.99;
  if (id === 'n') { const x = clamp(near360(angAt(o, q), -90) || 1, 0, 180), k = x < 1 ? 25 : clamp(Math.round(360 / x), 3, 25); if (e.p) it.n = k; return; }
  if (id === 'soft') { it.round = +clamp((1 - radAt(o, q) - .22) / .3, 0, 1).toFixed(3); return; }
  if (id === 'ri') { let k = radAt(o, q); if (it.kind === 'smart') { const f = rimPt(o, angAt(o, q)); k /= radAt(o, f) || 1; } it.ri = k < .04 ? 0 : +Math.min(.98, e.sh ? Math.round(k * 20) / 20 : k).toFixed(4); return; }
  if (d.split !== undefined) { it.cuts = [...o.cuts, a]; if (full && !o.cuts.length && it.kind !== 'pie') it.cuts.push(o.a0); return; }
  if (id[0] === 'c') { it.cuts = o.cuts.map((c, i) => i === +id.slice(1) ? a : c); return; }
  d.acc = (d.acc ?? 0) + near360(a, d.last ?? angAt(o, d.q0)); d.last = a; const st = id === 'a1' ? o.a1 : o.a0, t = e.sh ? Math.round((st + d.acc) / 15) * 15 : st + d.acc;
  if (full && !d.dir && Math.abs(d.acc) > .5) d.dir = d.acc > 0 ? 'a0' : 'a1'; const w = full ? d.dir : id; if (!w) return;
  if (w === 'a0') { const v = full ? o.a0 + (t - st) : t; it.a0 = clamp(v, o.a1 - 360, o.a1 - 1); it.a1 = o.a1; } else { const v = full ? o.a1 + (t - st) : t; it.a1 = clamp(v, o.a0 + 1, o.a0 + 360); it.a0 = o.a0; }
  if (it.a1 - it.a0 > 356) w === 'a0' ? it.a0 = it.a1 - 360 : it.a1 = it.a0 + 360;
};
const SHD = {
  corner(it, o, id, q, e) { const i = +id[1], x = i === 1 || i === 2 ? o.w - q.x : q.x, y = i > 1 ? o.h - q.y : q.y, r = clamp((x + y) / 2, 0, Math.min(o.w, o.h) / 2); it.r = e.alt ? o.r.map((v, j) => j === i ? r : v) : [r, r, r, r]; },
  ring: ringDrag, pie: ringDrag, smart: ringDrag,
  ell(it, o, id, q, e) { if (id === 'r') { it.r = clamp((q.x + q.y) / 2 / .3, 0, Math.min(o.w, o.h)); return; } let x = clamp(q.x, o.w * .02, o.w), y = clamp(q.y, o.h * .02, o.h); if (e.sh) x = y = Math.min(Math.max(x, y), o.w, o.h); it.tx = x / o.w; it.ty = y / o.h; },
  arrow(it, o, id, q) { const h = o.h, c = h / 2, L = Math.min(o.hl * h, o.dbl ? o.w / 2 : o.w); if (id === 'neck') { it.hl = clamp((o.w - q.x) / h, .02, (o.dbl ? .5 : 1) * o.w / h); it.sh = clamp((c - q.y) / c, .02, 1); } if (id === 'barb') it.bk = clamp(o.w - L - q.x, -L * .95, o.w - L) / h; if (id === 'tail') { const v = clamp(q.x, -o.w, o.w - L); it.nt = Math.abs(v * view.z) < 5 ? 0 : v / h; } if (id === 'tip') it.w = Math.max(1, L, q.x);
    const s = c * clamp(o.sh, .02, 1), g = arrowBend(o); if (id === 'bend') { const v = q.y > c + s ? q.y - c - s : q.y < c - s ? q.y - c + s : 0; it.bl = Math.abs(v * view.z) < 5 ? 0 : v / h; }
    if (id === 'bw') it.bw = clamp(q.x, Math.min(o.w - L, h * .02), Math.max(o.w - L, 0)) / h; if (id === 'bcor' && g) { const y = g.up ? h - q.y : q.y; it.br = +clamp((q.x + y - c + s) / 2 / .3 / (g.M || 1), 0, 1).toFixed(3); } },
  spiral(it, o, id, q, e, d) { if (id === 'end') { const a = angAt(o, q); d.acc = (d.acc ?? 0) + near360(a, d.last ?? angAt(o, d.q0)); d.last = a; it.n = clamp(o.n + d.acc / 360, .25, 60); if (e.sh) it.n = Math.max(.25, Math.round(it.n * 4) / 4); } if (id === 'ri') it.ri = +clamp(radAt(o, q), 0, .95).toFixed(3); if (id === 'gr') { const t = Math.max(1, Math.round(o.n / 2)) / o.n, k = (q.x / (o.w / 2) - 1 - o.ri) / (1 - o.ri); if (t < .98 && k > .01 && k < .99) it.gr = +clamp(Math.log(k) / Math.log(t), .3, 5).toFixed(2); } },
  star(it, o, id, q, e) { const R = radAt(o, q); if (id === 'n') { const x = clamp(near360(angAt(o, q), -90) || 1, 0, 180); it.n = x < 1 ? 25 : clamp(Math.round(360 / x), 3, 25); } if (id === 'ri') it.ri = +clamp(e.sh ? Math.round(R * 20) / 20 : R, .02, 1).toFixed(3); if (id === 'rt') it.rt = +clamp((1 - R - .1) / .25, 0, 1).toFixed(3); if (id === 'rv') it.rv = +clamp(((R - o.ri) / o.ri * Math.max(.2, o.ri) - .1) / .25, 0, 1).toFixed(3); }
};
const ARSEQ = ['tri', 'stealth', 'open', 'dot', 'dia', 'bar', ''];
function shapeClick(it, id, e) {
  if (it.type === 'path') { const a = it.attrs.find(q => q.k === 'stroke' && q.t === 'basic'), k = id === 'p0' ? 'as' : 'ae'; if (!a) return false; a[k] = ARSEQ[(ARSEQ.indexOf(a[k] || '') + 1) % ARSEQ.length]; cur = clone(it.attrs); return true; }
  if (it.kind === 'corner') { const i = +id[1], t = CNEXT[it.ct[i]]; it.ct = e.alt ? it.ct.map((c, j) => j === i ? t : c) : [t, t, t, t]; return true; }
  if (it.kind === 'arrow' && id === 'bend') { it.bl = it.bl ? 0 : .35; return true; }
  if (it.kind === 'arrow' && id === 'tip') { it.dbl = !it.dbl; return true; }
  if (id[0] === 'c' && it.cuts && e.alt) { it.cuts.splice(+id.slice(1), 1); return true; } return false;
}
/* Anfasser des einen ausgewählten Objekts, in Dokumentkoordinaten */
const isArrowLine = it => it.type === 'path' && it.al && it.subs.length === 1 && !it.subs[0].closed && it.subs[0].pts.length > 1;
function shapeHandles() {
  const s = S(); if (s.length !== 1 || s[0].lock) return []; const it = s[0]; if (it.type === 'live') return repHandles(it);
  if (it.type === 'shape') { const b = bounds(it); if (!b || Math.max(b.w, b.h) * view.z < 24) return []; return SHH[it.kind](it).map(h => ({ ...h, ...ap(it.m, h.x, h.y), id: h.id, t: h.t })); }
  if (isArrowLine(it)) { const p = it.subs[0].pts, a = it.attrs.find(q => q.k === 'stroke') || {}; return [['p0', p[0], a.as], ['p1', p[p.length - 1], a.ae]].map(([id, q, k]) => ({ id, x: q.x, y: q.y, t: `Spitze: ${ARROW[k || '']} (Klick wechselt, Ziehen verschiebt)` })); } return [];
}
let shHot = null;
const shapeHit = e => { let r = null, d = 8.5; for (const h of shapeHandles().reverse()) { const s = toS(h.x, h.y), l = Math.hypot(s.x - e.sx, s.y - e.sy); if (l < d - .5) { d = l; r = h; } } return r; };
const shapeOverlay = () => { const drag = D?.k === 'sh'; if (D && !drag) return ''; return repLines() + shapeHandles().map(h => { const s = toS(h.x, h.y), on = drag ? h.id === D.id : h.id === shHot; return `<path d="M${s.x} ${s.y - 6}L${s.x + 6} ${s.y}L${s.x} ${s.y + 6}L${s.x - 6} ${s.y}Z" class="shh${on ? ' on' : ''}"/>${on ? `<text x="${clamp(s.x + 12, 4, Math.max(4, sz.w - h.t.length * 6.6))}" y="${s.y - 12 < 14 ? s.y + 24 : s.y - 12}" class="sht">${esc(h.t)}</text>` : ''}`; }).join(''); };
function shapeDown(e) { const h = shapeHit(e); if (!h) return false; const it = S()[0]; D = { k: 'sh', id: h.id, o: clone(it), a: e.p, q0: it.m && ap(inv(it.m), e.p.x, e.p.y) }; if (e.alt && it.cuts && (h.id[0] === 'c' || h.id === 'a0' || h.id === 'a1')) D.split = 1; return true; }
function shapeDrag(e) {
  if (!D.on && len(D.a, e.p) * view.z < 3) return; D.on = 1; const it = S()[0], o = D.o; if (!it) return; setObj(it, o);
  if (it.type === 'path') { const P0 = it.subs[0].pts, i = D.id === 'p0' ? 0 : P0.length - 1, r = P0[i ? i - 1 : 1]; let q = e.sh ? snap45(r, e.p) : e.s; P0[i].x = q.x; P0[i].y = q.y; hint = u2(len(P0[0], P0[P0.length - 1])); }
  else if (it.type === 'live') repDrag(it, o, D.id, e);
  else { const q = ap(inv(o.m), e.p.x, e.p.y); SHD[it.kind](it, o, D.id, q, e, D); if (it.cuts) it.cuts = it.cuts.map(c => +c.toFixed(3)); hint = SHH[it.kind](it).find(h => h.id === D.id)?.t || ''; }
  redraw();
}
function shapeUp(e) { const d = D; D = null; const it = S()[0]; if (!it) return; if (d.on || shapeClick(it, d.id, e)) commit(); else redraw(); }

/* ---------- Werkzeuge ---------- */
Object.assign(ui.opt, { shR: 14, starN: 5, starD: 45, spN: 5, ringI: 50, pieN: 3 });
const boxShape = (kind, props) => (b, a, q) => { const fx = q.x < a.x && (kind === 'arrow' || kind === 'ell'), fy = q.y < a.y && kind === 'ell'; return mk('shape', { kind, w: Math.max(b.w, .01), h: Math.max(b.h, .01), ...props(b), m: mul(mT(b.x + (fx ? b.w : 0), b.y + (fy ? b.h : 0)), mS(fx ? -1 : 1, fy ? -1 : 1)) }, curAttrs()); };
const cornerTool = (n, ct) => shapeTool(n, '', boxShape('corner', b => ({ r: Array(4).fill(Math.min(ui.opt.shR, Math.min(b.w, b.h) / 2)), ct: Array(4).fill(ct) })), { opts: 'shR', tip: 'Aufziehen, danach an den gelben Anfassern die Ecken ziehen. Klick auf einen Anfasser wechselt die Eckenart, mit Alt nur diese eine Ecke.' });
const ringTip = ' Gelbe Anfasser: Loch, Anfang und Ende. Alt + Ziehen am Rand teilt die Form in Stücke.';
Object.assign(T, {
  s_cut: cornerTool('Abgeflachtes Rechteck', 'cut'), s_round: cornerTool('Abgerundetes Rechteck', 'round'), s_scoop: cornerTool('Schräges Rechteck', 'scoop'),
  s_ring: shapeTool('Donut', '', boxShape('ring', () => ({ ri: clamp(ui.opt.ringI, 0, 98) / 100, a0: -90, a1: 270, cuts: [] })), { opts: 'ringI', tip: 'Aufziehen, Umschalt macht einen Kreis.' + ringTip }),
  s_smart: shapeTool('Intelligentes Polygon', '', boxShape('smart', () => ({ n: clamp(ui.opt.spN | 0, 3, 25), ri: 0, round: 0, a0: -90, a1: 270, cuts: [] })), { opts: 'spN', tip: 'Aufziehen. Am Anfasser auf der zweiten Ecke die Seitenzahl ziehen.' + ringTip }),
  s_ell: shapeTool('L-Form', '', boxShape('ell', b => { const t = Math.min(b.w, b.h) * .4; return { tx: t / Math.max(b.w, .01), ty: t / Math.max(b.h, .01), r: 0 }; }), { tip: 'Aufziehen, die Ecke liegt am Startpunkt. Gelbe Anfasser ändern Stärke und Rundung.' }),
  s_arrow: shapeTool('Pfeil', '', boxShape('arrow', b => ({ hl: Math.min(.75, .6 * b.w / Math.max(b.h, .01)), sh: .5, bk: 0, nt: 0, dbl: false })), { tip: 'Aufziehen, nach links gezogen zeigt der Pfeil nach links. Gelbe Anfasser ändern Spitze, Schaft und Ende. Klick auf die Spitze macht einen Doppelpfeil, der Anfasser unten am Ende knickt den Schaft ab.' }),
  s_abend: shapeTool('Pfeil mit Knick', '', boxShape('arrow', b => ({ hl: Math.min(1.16, .5 * b.w / Math.max(b.h, .01)), sh: .33, bk: 0, nt: 0, dbl: false, bl: .27 })), { tip: 'Aufziehen, nach links gezogen zeigt der Pfeil nach links. Gelbe Anfasser ändern Länge, Breite und Rundung des Knicks. Nach oben gezogen knickt der Schaft nach oben.' }),
  s_aline: shapeTool('Pfeillinie', '', (b, a, q) => mkPath([polySub([a, q], false)], openAttrs().map((s, i, L) => i === L.length - 1 && s.t === 'basic' ? { ...s, width: s.width < 1.5 ? 1.5 : s.width, ae: s.ae || 'tri' } : s), { al: 1 }), { free: 1, tip: 'Ziehen, Umschalt rastet in 45°-Schritten. Klick auf einen gelben Anfasser wechselt die Spitze, Ziehen verschiebt das Ende.' }),
  spiral: shapeTool('Spirale', '', (b, a, q) => { const n = ui.opt.spiral, R = Math.max(len(a, q), .01), t = Math.atan2(q.y - a.y, q.x - a.x) / D2R; return mk('shape', { kind: 'spiral', w: 2 * R, h: 2 * R, n, ri: 0, gr: 1, m: mul(mul(mT(a.x, a.y), mR(t - n * 360)), mT(-R, -R)) }, openAttrs()); }, { free: 1, opts: 'spiral', tip: 'Aus der Mitte aufziehen. Gelbe Anfasser ändern Windungen, Öffnung und Abstand.' }),
  s_star: shapeTool('Stern', '', boxShape('star', () => ({ n: clamp(ui.opt.starN | 0, 3, 25), ri: clamp(ui.opt.starD, 2, 100) / 100, rt: 0, rv: 0 })), { opts: 'starN', tip: 'Aufziehen, Umschalt hält die Proportionen. Gelbe Anfasser ändern Zacken, Tiefe und Rundung.' }),
  s_pie: shapeTool('Torte', '', boxShape('pie', () => ({ ri: 0, a0: -90, a1: 270, cuts: evenCuts(clamp(ui.opt.pieN | 0, 1, 60)) })), { opts: 'pieN', tip: 'Aufziehen, dann die gelben Anfasser am Rand ziehen. Alt + Ziehen teilt ein Stück, Alt + Klick entfernt eine Teilung.' })
});
const evenCuts = n => n < 2 ? [] : Array.from({ length: n }, (_, i) => -90 + i * 360 / n);
/* Reihenfolge wie im Formenmenü von Fireworks */
const SHAPES = ['rect', 'ellipse', 'polygon', '-', 's_cut', 's_round', 's_ring', 's_smart', 's_ell', 'dim', 's_arrow', 's_abend', 's_aline', 's_scoop', 'spiral', 's_star', 's_pie', 'conn'], SHMENU = { dim: 'Messwerkzeug (Bemaßung)' };
/* Gelbe Anfasser gelten beim Zeiger und bei allen Formwerkzeugen */
for (const k of ['pointer', ...SHAPES.filter(k => k !== '-' && k !== 'dim' && k !== 'conn')]) {
  const t = T[k], { down, drag, up, overlay } = t;
  t.down = function (e) { return shapeDown(e) || gradDown(e) || down.call(this, e); }; t.drag = function (e) { return D?.k === 'gr' ? gradDrag(e) : D?.k === 'sh' ? shapeDrag(e) : drag.call(this, e); }; t.up = function (e) { return D?.k === 'gr' ? gradUp() : D?.k === 'sh' ? shapeUp(e) : up.call(this, e); };
  t.move = e => { const h = shapeHit(e)?.id || null, q = h ? null : gradHit(e)?.h, g = q?.id || null; if (q) hint = q.t; if (h !== shHot || g !== grHot) { shHot = h; grHot = g; redraw(); } }; t.overlay = function () { return (overlay?.call(this) || '') + gradOverlay() + shapeOverlay(); }; const lv = t.leave; t.leave = function () { shHot = grHot = null; lv?.call(this); };
}

/* ---------- Palette „Objekt“ ---------- */
function shapePanel(it) {
  const b = (l, a) => btn(l, a); let h = '';
  if (it.kind === 'corner') h += `<div class="g2">${['↖', '↗', '↘', '↙'].map((q, i) => fNum('Ecke ' + q, 'r.' + i, it.r[i], { t: 'len', min: 0 })).join('')}</div>` + ['↖', '↗', '↘', '↙'].map((q, i) => fSel('Art ' + q, 'ct.' + i, it.ct[i], CORNER)).join('');
  if (it.kind === 'smart') h += fRng('Zahl der Seiten', 'n', it.n, 3, 25) + (it.cuts.length || it.a1 - it.a0 < 359.99 ? '' : fRng('Rundung %', 'round', it.round, 0, 100, 1, 100));
  if (it.cuts) h += fRng('Innenradius %', 'ri', it.ri, 0, 98, 1, 100) + fRng('Anfang °', 'a0', Math.round(it.a0), Math.round(it.a1 - 360), Math.round(it.a1 - 1)) + fRng('Ende °', 'a1', Math.round(it.a1), Math.round(it.a0 + 1), Math.round(it.a0 + 360)) + `<div class="bt">${b('Gleich große Stücke …', 'shcut')}${it.cuts.length ? b('Teilung entfernen', 'shnocut') : ''}${b('In einzelne Stücke zerlegen', 'shsplit')}</div>`;
  if (it.kind === 'ell') h += fRng('Breite senkrecht %', 'tx', it.tx, 2, 100, 1, 100) + fRng('Höhe waagerecht %', 'ty', it.ty, 2, 100, 1, 100) + fNum('Rundung', 'r', it.r, { t: 'len', min: 0 });
  if (it.kind === 'arrow') h += fRng('Spitze lang %', 'hl', it.hl, 2, 300, 1, 100) + fRng('Schaft dick %', 'sh', it.sh, 2, 100, 1, 100) + fRng('Widerhaken %', 'bk', it.bk, -100, 100, 1, 100) + (it.dbl ? '' : (it.bl ? '' : fRng('Kerbe %', 'nt', it.nt, -100, 100, 1, 100)) + fRng('Knick lang %', 'bl', it.bl || 0, -300, 300, 1, 100) + (it.bl ? fRng('Knick breit %', 'bw', it.bw ?? it.sh, 2, 200, 1, 100) + fRng('Knick runden %', 'br', it.br || 0, 0, 100, 1, 100) : '')) + fChk('Doppelpfeil', 'dbl', it.dbl);
  if (it.kind === 'spiral') h += fRng('Windungen', 'n', it.n, .25, 30, .25) + fRng('Öffnung innen %', 'ri', it.ri, 0, 95, 1, 100) + fRng('Weiter werden', 'gr', it.gr || 1, .3, 5, .1);
  if (it.kind === 'star') h += fRng('Zacken', 'n', it.n, 3, 25) + fRng('Innenradius %', 'ri', it.ri, 2, 100, 1, 100) + fRng('Spitzen runden %', 'rt', it.rt, 0, 100, 1, 100) + fRng('Täler runden %', 'rv', it.rv, 0, 100, 1, 100);
  return h + '<p class="note">Die gelben Anfasser auf der Zeichnung ändern die Form direkt.</p>';
}
const ringSel = () => { const it = S()[0]; return it?.cuts ? it : null; };
const SHACT = {
  shcut: () => { void (async () => { const v = await form('Gleich große Stücke', [['n', 'Anzahl', 'number', Math.max(2, ringSel()?.cuts.length || 4)]]), it = ringSel(); if (!v || !it) return; const n = clamp(v.n | 0, 1, 60), full = it.a1 - it.a0 >= 359.99, s = (it.a1 - it.a0) / n; it.cuts = n < 2 ? [] : Array.from({ length: full ? n : n - 1 }, (_, i) => it.a0 + (i + (full ? 0 : 1)) * s); commit(); })(); return 1; },
  shnocut: () => { const it = ringSel(); if (it) it.cuts = []; },
  shsplit: () => { const it = ringSel(); if (!it) return; const f = find(it.id), full = it.a1 - it.a0 >= 359.99, G = geo(it); if (full && !it.cuts.length) return void toast('Die Form ist noch nicht geteilt'); const L = G.map(s => mkPath([clone(s)], clone(it.attrs), mitEb({ fx: clone(it.fx || []), op: it.op, bm: it.bm }, it))); f.items.splice(f.items.indexOf(it), 1, ...L); ui.sel = L.map(l => l.id); }
};
