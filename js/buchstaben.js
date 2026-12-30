'use strict';
/* Animation: Buchstaben, Teile einer Gruppe oder ganze Objekte einzeln. it.an.tx = { a, b, art }: von Sekunde a bis b kommt der Text Buchstabe für Buchstabe herein, it.an.tz ebenso hinaus, it.an.tw bewegt sie in dieser Zeit am Platz oder im Kreis. Dazu e (b Buchstabe oder Teil, w Wort, z Zeile, g ganzes Objekt), gr { i, B } bei mehreren Objekten nacheinander: Nummer und alle Rahmen, gemessen von der eigenen Mitte, o Reihenfolge, v Tempo, k Stärke und g Kreisgröße in Prozent, l Überlappung in Prozent, f Feineinstellung (EFFEIN). Die Arten stehen in buchstabenarten.js.
   Solange sie unterwegs sind, steht statt des Textes eine Gruppe aus Buchstaben im Dokument, davor und danach wieder der Text selbst */
const anBusy = (an, t) => !!an && (!!an.dr && t < an.dr.b - 1e-6 || !!an.tx && t < an.tx.b - 1e-6 || !!an.tz && t > an.tz.a + 1e-6 || !!an.tw && t > an.tw.a + 1e-6 && t < an.tw.b - 1e-6);
/* Text in Buchstaben zerlegen, in der Reihenfolge des Textes: Konturen, Attribute, Verlauf in Seitenkoordinaten */
function buSplit(r, id) {
  const it = { ...r, id }, h = headOf(it) || it, T1 = textLayout(it), R = new Map(); for (const p of T1.parts) { const at = partAttrs(h, p.color), all = tfSubs(it.m, p.subs), b = subsBounds(all); let o = 0; for (const [i, n] of p.gs || []) { const s = all.slice(o, o + n); o += n; if (!n) continue; const g = R.get(i) || R.set(i, []).get(i); g.push({ s, at, b }); } } const L = [...R].sort((a, b) => a[0] - b[0]), r2 = L.map(e => e[1]), Z = T1.lines || []; r2.ix = L.map(e => e[0]); r2.ze = r2.ix.map(i => Math.max(0, Z.findIndex(l => i >= l.a && i < l.b))); r2.wo = r2.ix.map(i => (h.text || '').slice(0, i + 1).trimStart().split(/\s+/).length); return r2;
}
/* Verlauf eines Textes liegt über dem ganzen Text. Für einen Buchstaben umrechnen, mit ihm bewegt */
const buAttr = (at, b, s, M) => { let q = null; return at.map(a => { if (!a.g || !b) return clone(a); q ||= subsBounds(s); if (!q) return clone(a); const f = (x, y) => { const p = ap(M, b.x + x * b.w, b.y + y * b.h); return [(p.x - q.x) / Math.max(q.w, 1e-6), (p.y - q.y) / Math.max(q.h, 1e-6)]; }; return { ...clone(a), g: [...f(a.g[0], a.g[1]), ...f(a.g[2], a.g[3])] }; }); };
/* Buchstaben zu Wörtern oder Zeilen zusammenfassen und die Maße dazu */
function buTeile(L, e) {
  let P = L, ze = L.ze, k = e === 'w' ? L.wo : e === 'z' ? L.ze : null; if (k) { const M = new Map(); L.forEach((p, i) => { const g = M.get(k[i]) || M.set(k[i], { p: [], z: L.ze[i] }).get(k[i]); g.p.push(...p); }); P = [...M.values()].map(g => g.p); ze = [...M.values()].map(g => g.z); }
  return { P, ...buMass(P.map(p => subsBounds(p.flatMap(q => q.s))), ze) };
}
function buMass(B, ze) {
  const n = B.length, T1 = B.reduce((a, b) => uni(a, b), null), LB = {}; B.forEach((b, i) => { LB[ze[i]] = uni(LB[ze[i]] || null, b); }); const g = rng(n * 31 + 5), mix = B.map((_, i) => i); for (let i = n - 1; i > 0; i--) { const j = Math.floor(g() * (i + 1)); [mix[i], mix[j]] = [mix[j], mix[i]]; } if (n > 1) mix.forEach((v, i) => { if (v === i) { const j = (i + 1) % n; [mix[i], mix[j]] = [mix[j], mix[i]]; } });
  return { n, B, T: T1, l: ze.map(z => LB[z]), ze, mix, all: B.map(b => ({ x: b.x + b.w / 2, y: b.y + b.h / 2 })), w: B.reduce((s, b) => s + b.w, 0) };
}
const buRang = (o, i, n, mix) => { const m = (n - 1) / 2; return { rueck: n - 1 - i, mitte: Math.abs(i - m), rand: m - Math.abs(i - m), zufall: mix[i], alle: 0 }[o] ?? i; }, buRmax = (o, n) => o === 'alle' ? 0 : o === 'mitte' || o === 'rand' ? Math.floor((n - 1) / 2) + (n % 2 ? 0 : .5) : n - 1;
const buTint = (at, [c, f]) => { if (!(f > .001)) return at; for (const a of at) { if (anHex(a.color)) a.color = mix(a.color, c, f); if (a.stops) a.stops.forEach(s => { if (anHex(s.c)) s.c = mix(s.c, c, f); }); } return at; };
/* Einen Buchstaben zur Zeit t: alle laufenden Arten zusammengenommen */
function buEins(Q, i, an, t, Z) {
  const n = Q.n, b = Q.B[i], x = b.x + b.w / 2, y = b.y + b.h / 2, base = { i, n, b, x, y, Z, T: Q.T, l: Q.l[i], all: Q.all, mix: Q.mix, t }, R = { M: [1, 0, 0, 1, 0, 0], op: 1 };
  const add = q => { if (q.m) R.M = mul(q.m, R.M); if (q.op !== undefined) R.op *= clamp(q.op, 0, 1); if (q.col && q.col[1] > .001) R.col = q.col; if (q.blur > .01) R.blur = Math.max(R.blur || 0, q.blur); if (q.clip) R.clip = q.clip; if (q.cut !== undefined && q.cut < 1) R.cut = q.cut; if (q.alt !== undefined) { R.wurf = q.alt; const L = Q.all.map((_, j) => j).filter(j => Q.ze[j] === Q.ze[i]); R.alt = L[Math.floor(q.alt * L.length)]; } };
  for (const [w, out] of [[an.tx, 0], [an.tz, 1]]) {
    if (!w || (out ? t <= w.a : t >= w.b)) continue; const [, fn, o = {}] = BUEIN[w.art] || BUEIN.ein, T1 = Math.max(1e-6, w.b - w.a), d = t - w.a, k = buRang(w.o, i, n, Q.mix), K = buRmax(w.o, n), s = w.l !== undefined ? 1 - w.l / 100 : o.ov ?? .3, f = w.f || o.f, q = T1 / (1 + K * s), v = o.tipp ? (d >= k * T1 / (K + 1) - 1e-6 ? 1 : 0) : clamp((d - k * s * q) / q, 0, 1), u = out ? 1 - v : v; add(fn({ ...base, u, o: 1 - (1 - u) ** 3, out: !!out })); if (f && u < 1) { const F = efFull(f); add(buFein(F, base, 1 - ANEASE[F.e][1](u), 1 - u)); }
  }
  const w = an.tw; if (w && t > w.a && t < w.b) { const d = t - w.a, D = w.b - w.a, K = buRmax(w.o, n); const c = { ...base, d, D, r: K ? buRang(w.o, i, n, Q.mix) / K : 0, e: clamp(Math.min(d, D - d) / .4, 0, 1), k: (w.k || 100) / 100, v: (w.v || 100) / 100, gr: (w.g || 100) / 100, R: Math.max(Q.w * 1.3 / (2 * Math.PI), Z * .9) }, A = BUDAU[w.art] || BUDAU.welle, f = w.f || A[2]?.f; add(A[1](c)); if (f) { const F = efFull(f), q = EFWF[F.wf][1](2 * Math.PI * d * c.v / 1.5 - i * F.ph * D2R); add(buFein(F, c, q * c.k * c.e, (q + 1) / 2 * c.e)); } }
  return R;
}
function buItem(Q, i, R) {
  let P1 = Q.P[i], M = R.M; if (R.alt !== undefined && R.alt !== i) { const a = Q.all[R.alt], s = Q.all[i]; P1 = Q.P[R.alt]; M = mul(M, mT(s.x - a.x, 0)); } const fx = R.blur ? [{ t: 'blur', blur: +R.blur.toFixed(2) }] : [];
  const L = P1.map((p, j) => { const s = tfSubs(M, p.s), at = buAttr(p.at, p.b, s, M), q = { ...mkPath(s, R.col ? buTint(at, R.col) : at, { fr: 'nonzero' }), id: 'b' + i + '-' + j }; return R.cut === undefined ? q : { ...anTrace(q, Math.max(.001, R.cut)), id: q.id }; });
  if (R.clip) { const c = R.clip, V = [[c.x, c.y], [c.x + c.w, c.y], [c.x + c.w, c.y + c.h], [c.x, c.y + c.h]].map(([x, y]) => ({ x, y, ix: 0, iy: 0, ox: 0, oy: 0 })); return { type: 'group', id: 'b' + i, items: L, clip: { ...mkPath([{ closed: true, pts: V }], []), id: 'bc' + i }, attrs: [], fx, op: R.op, bm: 'normal' }; }
  return L.length === 1 && L[0].type === 'path' ? { ...L[0], fx, op: R.op } : { type: 'group', id: 'b' + i, items: L, attrs: [], fx, op: R.op, bm: 'normal' };
}
/* ---------- Formen, Bilder, 3D-Körper und Gruppen ---------- */
/* Eine Gruppe, die nur aus einer Gruppe besteht, zählt wie diese */
const buKern = s => { while (s.type === 'group' && s.items.length === 1 && !s.clip && s.items[0].type === 'group') s = s.items[0]; return s; }, buTeil = s => { const k = buKern(s); return k.type === 'group' && k.items.length > 1 ? k.items : null; };
const buBox1 = s => { const b = bounds(s) || { x: 0, y: 0, w: 0, h: 0 }; if (!s.d3) return b; const c = anMid(s); return { x: c.x - b.w / 2, y: c.y - b.h / 2, w: b.w, h: b.h }; }, buC = b => ({ x: b.x + b.w / 2, y: b.y + b.h / 2 });
/* Reihenfolge von links nach rechts, bei hohen Gruppen von oben nach unten */
const buOrdn = B => { const T1 = B.reduce((a, b) => uni(a, b), null), q = T1.w >= T1.h * .8; return B.map((_, i) => i).sort((a, b) => { const p = buC(B[a]), r = buC(B[b]); return q ? p.x - r.x : p.y - r.y; }); }, BUORD = new WeakMap();
function buReihe(an, L) { const s = an.k?.[0]?.s, K = s && buTeil(s); if (!K || K.length !== L.length) return buOrdn(L.map(buBox1)); let o = BUORD.get(s); if (!o || o.length !== L.length) BUORD.set(s, o = buOrdn(K.map(buBox1))); return o; }
/* Maße wie bei Buchstaben, statt der Schriftgröße zählt die mittlere Größe der Teile */
const buObjQ = B => { const g = b => Math.max(b.w, b.h); return { ...buMass(B, B.map(() => 0)), l: B, w: B.reduce((s, b) => s + g(b), 0), Z: Math.max(4, B.reduce((s, b) => s + Math.max(g(b) * .25, Math.sqrt(b.w * b.h)), 0) / B.length) }; };
function buObj(Q, i, R, S1) {
  let c = clone(S1[i]), M = R.M; const id = c.id, p = Q.all[i]; if (R.wurf !== undefined) { if (R.alt !== i && S1[R.alt]) { const a = Q.all[R.alt]; c = clone(S1[R.alt]); M = mul(M, mT(p.x - a.x, p.y - a.y)); } else { const s = .75 + .5 * (R.wurf * 7 % 1); M = mul(M, mul(mR(90 * Math.floor(R.wurf * 4), p.x, p.y), mS(s, s, p.x, p.y))); } }
  xf(c, M, mScale(M)); if (R.cut !== undefined) c = { ...anTrace(c, Math.max(.001, R.cut)) }; c.id = id; c.op = (c.op ?? 1) * R.op;
  if (R.col) { const [f, a] = R.col, q = { t: 'glow', ...clone(FX.glow.d), color: f, alpha: Math.round(95 * a), blur: +clamp(Q.Z * .1, 3, 40).toFixed(1) }; for (const { it } of walk(c.ub ? [c, c.ub.it] : [c])) { if (it.type === 'image' || it.type === 'sym') it.fx = [...(it.fx || []), q]; else { buTint(it.attrs || [], R.col); it.runs?.forEach(r => { if (anHex(r.color)) r.color = mix(r.color, f, a); }); } } }
  if (R.blur) c.fx = [...(c.fx || []), { t: 'blur', blur: +R.blur.toFixed(2) }]; if (!R.clip) return c; const k = R.clip, V = [[k.x, k.y], [k.x + k.w, k.y], [k.x + k.w, k.y + k.h], [k.x, k.y + k.h]].map(([x, y]) => ({ x, y, ix: 0, iy: 0, ox: 0, oy: 0 })); return { type: 'group', id, items: [{ ...c, id: 'bi' + i }], clip: { ...mkPath([{ closed: true, pts: V }], []), id: 'bc' + i }, attrs: [], fx: [], op: 1, bm: 'normal' };
}
function buGanz(r, an, t, w) {
  const L = w.e === 'g' ? null : buTeil(r); if (L) { const o = buReihe(an, L), S1 = o.map(i => L[i]), Q = buObjQ(S1.map(buBox1)), N = []; o.forEach((k, i) => { N[k] = buObj(Q, i, buEins(Q, i, an, t, Q.Z), S1); }); buKern(r).items = N; return r; }
  const b = buBox1(r), c = buC(b), G = w.gr, i = G ? G.i : 0, B = G ? G.B.map(q => ({ x: c.x + q[0], y: c.y + q[1], w: q[2], h: q[3] })) : [b]; B[i] = b; const Q = buObjQ(B); return buObj(Q, i, buEins(Q, i, an, t, Q.Z), { [i]: r });
}
/* Die Angaben der Art, die gerade läuft */
const buLauf = (an, t) => an.tx && t < an.tx.b ? an.tx : an.tz && t > an.tz.a ? an.tz : an.tw || {};
function buPose(r, an, t, id) {
  if (!anBusy({ tx: an.tx, tz: an.tz, tw: an.tw }, t)) return r; const w = buLauf(an, t); if (r.type !== 'text' || w.e === 'g' || r.link || r.chain) return buGanz(r, an, t, w); const L = buSplit(r, id); if (!L.length) return r; const Q = buTeile(L, w.e || 'b'), Z = r.size * mScale(r.m), g = { type: 'group', items: Q.P.map((_, i) => buItem(Q, i, buEins(Q, i, an, t, Z))), attrs: [], fx: clone(r.fx || []), op: r.op, bm: r.bm }; for (const k of ['mask', 'wo', 'iso']) if (r[k] !== undefined) g[k] = clone(r[k]); return g;
}
/* Text, den ein Objekt gerade zeigt oder als Buchstaben in sich trägt */
const buText = it => it.type === 'text' ? it : it.an?.k.length ? (k => k.s.type === 'text' ? k.s : null)(it.an.k[anIdx(it.an.k, anT())]) : null;
const buAsk = () => efAsk('tx');
const loadAll = L => Promise.all(L.map(i => loadFonts(buText(i)).catch(() => { })));
function buSet(L, art, wo, d, o = {}) { if (!doc.anim) doc.anim = anDef(); const t0 = anT(), key = Object.hasOwn(BUDAU, art) ? 'tw' : wo === 'tw' ? 'tx' : wo; let end = 0, GR = null; if (o.e === 'g' && L.length > 1) { const B = L.map(i => buBox1(suState(i, t0))), O = buOrdn(B); GR = L.map((_, k) => { const c = buC(B[k]); return { i: O.indexOf(k), B: O.map(j => [B[j].x - c.x, B[j].y - c.y, B[j].w, B[j].h].map(v => +v.toFixed(2))) }; }); } for (const it of L) { if (!it.an) it.an = { k: [{ t: t0, s: anState(it), e: 'io' }] }; /* steht der Zeiger in derselben Bewegung, wird sie geändert und bleibt an ihrer Stelle */ const q = it.an[key], a = q && t0 >= q.a - 1e-6 && t0 <= q.b + 1e-6 ? q.a : t0; it.an[key] = { a, b: anSnap(a + d), art }; for (const k of ['e', 'o', 'v', 'k', 'g']) if (o[k] && o[k] !== { e: 'b', o: 'vor' }[k] && o[k] !== 100) it.an[key][k] = o[k]; if (o.l !== undefined) it.an[key].l = o.l; if (o.f) it.an[key].f = clone(o.f); if (GR) it.an[key].gr = GR[L.indexOf(it)]; end = Math.max(end, a + d); } doc.anim.d = Math.max(doc.anim.d, +end.toFixed(2)); anDone(L, t0); }
const BUK = ['tx', 'tz', 'tw'], anSpans = an => ['dr', ...BUK].map(k => an?.[k]).filter(Boolean);
