'use strict';
/* Animation: Teile einer Gruppe bewegen sich für sich, etwa Arme, Räder oder Segel. it.an.sub = [{ ix, k, c }] sind Spuren: ix der Weg zum Teil (Nummern in items), k Schlüsselbilder { t, s: { m, o }, e, turn }, c der Drehpunkt.
   m verschiebt, dreht und streckt das Teil gegenüber der Ruhelage it.an.sr (Zustand der ganzen Gruppe). Fährt die Gruppe selbst, kommt das obendrauf, darum drehen sich Räder an einem fahrenden Wagen mit */
const SUPRE = '@t:', LOI = [1, 0, 0, 1, 0, 0], suPart = (s, ix) => ix.reduce((q, i) => q?.items?.[i], s), suIs1 = m => m.every((v, i) => Math.abs(v - LOI[i]) < 1e-9);
function suIx(top, id) { for (let i = 0; i < (top.items?.length || 0); i++) { const c = top.items[i]; if (c.id === id) return [i]; const q = suIx(c, id); if (q) return [i, ...q]; } return null; }
/* Ausgewählte Teile innerhalb von Gruppen */
const suSel = () => { const r = [], A = anTop(); for (const id of ui.sel) { if (A.some(i => i.id === id)) continue; for (const top of A) { const ix = top.items && !(top.an && anBusy(top.an, anT())) && suIx(top, id); if (ix) { r.push({ top, ix, part: suPart(top, ix) }); break; } } } return r; };
const suTrack = (top, ix) => top.an?.sub?.find(q => q.ix.join() === ix.join()), suRow = (top, tr) => { const p = suPart(top, tr.ix); return { id: SUPRE + top.id + ':' + tr.ix.join('.'), type: 'teil', part: p, top, an: tr, name: p ? ebName(p) : 'Teil', roh: !!p && (!!p.name || p.type === 'text') }; };
const suFind = id => { const [, a, b] = id.split(':'), top = anTop().find(i => i.id === a), tr = top?.an?.sub?.find(q => q.ix.join('.') === b); return tr ? suRow(top, tr) : null; }, suRows = () => suSel().map(q => { const tr = suTrack(q.top, q.ix); return tr && suRow(q.top, tr); }).filter(Boolean);
/* Ruhelage eines Teils: Mitte und Größe */
const suHome = (an, ix) => { const p = suPart(an.sr, ix), b = p && bounds(p); return b ? { x: b.x + b.w / 2, y: b.y + b.h / 2, r: Math.hypot(b.w, b.h) } : { x: 0, y: 0, r: 1 }; };
/* Stand einer Spur. Gedreht wird um den Punkt, der dabei stehen bleibt, so beschreibt ein Arm einen Bogen und schrumpft nicht */
function suAt(an, tr, t) {
  const K = tr.k, i = anIdx(K, t), a = K[i], b = K[i + 1]; if (!b || t <= a.t + 1e-6) return a.s; const u = ANEASE[a.e || 'io'][1]((t - a.t) / (b.t - a.t)); if (!u && !a.turn) return a.s;
  const R = mul(b.s.m, inv(a.s.m)), s = anSplit(R), H = suHome(an, tr.ix); let p = ap(a.s.m, tr.c?.[0] ?? H.x, tr.c?.[1] ?? H.y); if (Math.abs(s.w) > .03) { const [A, B, C, D1, e, f] = R, d = (1 - A) * (1 - D1) - B * C; if (Math.abs(d) > 1e-6) { const x = ((1 - D1) * e + C * f) / d, y = ((1 - A) * f + B * e) / d; if (Math.hypot(x - p.x, y - p.y) < 3 * H.r) p = { x, y }; } }
  const q = ap(R, p.x, p.y); return { m: mul(mT(lerp(p.x, q.x, u), lerp(p.y, q.y, u)), mul(anTurnM(s, u, a.turn || 0), mul(mT(-p.x, -p.y), a.s.m))), o: clamp(lerp(a.s.o, b.s.o, u), 0, 1) };
}
const suBy = (an, d) => [...(an.sub || [])].sort((a, b) => d * (a.ix.length - b.ix.length)), suCon = (G, m) => suIs1(G) ? m : mul(G, mul(m, inv(G)));
function suApply(r, an, t, G) { if (!an.sub?.length || !r.items) return r; G ||= anFit(an.sr, r); for (const tr of suBy(an, -1)) { const { m, o } = suAt(an, tr, t); for (const p of suAlle(r, tr.ix)) { if (!suIs1(m)) xf(p, suCon(G, m)); if (o < 1) p.op = (p.op ?? 1) * o; } } return r; }
/* Dasselbe Teil auch in den Fassungen, die gerade überblendet werden */
function suAlle(s, ix) { let L = [s]; for (const [n, i] of ix.entries()) { L = L.flatMap(q => q.ub && n < ix.length ? [q, q.ub.it] : [q]).map(q => q.items?.[i]).filter(Boolean); } return L; }
/* Bewegungen der Teile herausrechnen: übrig bleibt der Zustand der Gruppe */
function suUndo(an, s, t) { if (!an?.sub?.length || !s.items) return s; const G = anFit(suApply(clone(an.sr), an, t, LOI), s); for (const tr of suBy(an, 1)) { const p = suPart(s, tr.ix); if (!p) continue; const { m, o } = suAt(an, tr, t); if (!suIs1(m) && Math.abs(m[0] * m[3] - m[1] * m[2]) > 1e-9) xf(p, suCon(G, inv(m))); if (o < 1) p.op = o > .001 ? Math.min(1, p.op / o) : 1; } return s; }
/* Solange Buchstaben unterwegs sind oder eine Linie entsteht, zählt der Zustand dahinter und nicht das Zwischenbild */
const suState = (it, t = anT()) => anBusy(it.an, t) && it.an.k.length ? anPose({ id: it.id, an: { k: it.an.k, ...(it.an.sm ? { sm: 1 } : {}) } }, t) : suUndo(it.an, anState(it), t);
/* Welche Teile wurden verschoben, gedreht oder gestreckt? null: es ist etwas anderes passiert oder die ganze Gruppe bewegt */
function suNear(a, b, key, noOp) { if (a === b) return true; if (typeof a === 'number' && typeof b === 'number') return Math.abs(a - b) < (key === 'M' ? 1e-3 : .015); if (!a || !b || typeof a !== 'object' || typeof b !== 'object') return (a ?? 0) === (b ?? 0) || !a && !b; if (Array.isArray(a)) return Array.isArray(b) && a.length === b.length && a.every((v, i) => suNear(v, b[i], key === 'm' && i < 4 ? 'M' : key === 'items' ? 'items' : '')); for (const k of new Set([...Object.keys(a), ...Object.keys(b)])) if (!ANFIX.includes(k) && k !== 'ub' && !(noOp && k === 'op') && !suNear(a[k], b[k], k)) return false; return true; }
function suDiff(a, b, ix = []) {
  if (suNear(a, b)) return []; if (a.type !== b.type) return null; const M = anFit(a, b), fit = Math.abs(M[0] * M[3] - M[1] * M[2]) > 1e-9 && suNear(xf(clone(a), M), b, '', true); if (fit) return ix.length ? [{ ix, M, o: a.op > 0 ? (b.op ?? 1) / a.op : 1 }] : null;
  if (a.type !== 'group' || b.type !== 'group' || a.items.length !== b.items.length || !suNear({ ...a, items: 0 }, { ...b, items: 0 })) return null; const r = []; for (let i = 0; i < a.items.length; i++) { const q = suDiff(a.items[i], b.items[i], [...ix, i]); if (!q) return null; r.push(...q); } return r;
}
const suSig = s => s.items ? s.type + '(' + s.items.map(suSig).join() + ')' : s.type;
/* Lage, in der ein Teil gerade steht: Gruppe und übergeordnete Teile */
function suFrame(top, ix, t) { const an = top.an, G = anFit(suApply(clone(an.sr), an, t, LOI), anState(top)); let Q = G; for (const tr of suBy(an, 1)) if (tr.ix.length < ix.length && tr.ix.every((v, i) => v === ix[i])) Q = mul(Q, suAt(an, tr, t).m); return Q; }
function suNew(an, ix) { let tr = an.sub?.find(q => q.ix.join() === ix.join()); if (!tr) (an.sub ||= []).push(tr = { ix: [...ix], k: [{ t: 0, s: { m: [...LOI], o: 1 }, e: 'io' }] }); return tr; }
/* Verschobene Teile als Schlüsselbild ihrer Spur festhalten. o: Zustand der Gruppe davor */
function suRec(it, o, t) {
  const L = it.items && o.items && suDiff(o, it); if (!L?.length || t <= 0 && L.some(q => !suTrack(it, q.ix))) return null; if (!it.an) it.an = { k: [{ t: 0, s: clone(o), e: 'io' }] }; const an = it.an; if (!an.sub?.length) an.sr = suBase(an, o);
  const F = L.map(q => { const live = { ...o, an }; return suFrame(live, q.ix, t); }); L.forEach((q, i) => { const tr = suNew(an, q.ix), now = suAt(an, tr, t), X = mul(inv(F[i]), mul(q.M, F[i])); if (ANM.whole) tr.k.forEach(k => { k.s = { m: mul(X, k.s.m), o: clamp(k.s.o * q.o, 0, 1) }; }); else anPut({ an: tr }, t, { m: mul(X, now.m), o: clamp(now.o * q.o, 0, 1) }); }); return L;
}
const suBase = (an, o) => clone(an.k[0]?.s || o);
/* Teile gelöscht, dazugekommen oder umsortiert: Spuren mitnehmen und die Schlüsselbilder der Gruppe auf den neuen Aufbau bringen */
function suRemap(it, o, t) {
  const an = it.an, O = suUndo(an, clone(o), t), N = anState(it), G = anFit(suApply(clone(an.sr), an, t, LOI), o), K = an.sub.map(tr => { const p = suPart(o, tr.ix); return { tr, ix: p && suIx(it, p.id), now: suAt(an, tr, t) }; }).filter(q => q.ix).sort((a, b) => a.ix.length - b.ix.length);
  for (const { ix, now } of K) { const p = suPart(N, ix); if (!suIs1(now.m)) xf(p, suCon(G, inv(now.m))); if (now.o < 1) p.op = now.o > .001 ? Math.min(1, p.op / now.o) : 1; }
  for (const k of an.k) { const op = k.s.op; k.s = xf(clone(N), anFit(O, k.s)); k.s.op = op; } an.sr = xf(clone(N), anFit(O, an.sr)); an.sub = K.map(({ tr, ix }) => { tr.ix = ix; return tr; }); if (!an.sub.length) { delete an.sub; delete an.sr; }
}
/* Fertige Bewegung für ausgewählte Teile */
const SUPIV = { m: 'Mitte', u: 'Unten', o: 'Oben', l: 'Links', r: 'Rechts' }, SUTURN = ['dreh', 'wipp', 'puls', 'kipp', 'pop', 'weg'];
function suPreset(id, d, rep, piv, fein) {
  if (!doc.anim) doc.anim = anDef(); const [, art] = ANPRE[id], K = efK(id, fein), t0 = anT(), n = art === 'dauer' && rep ? Math.max(1, Math.floor((doc.anim.d - t0) / d + 1e-6)) : 1, L = suSel().filter(q => !q.part.lock);
  for (const { top, ix, part } of L) {
    if (!top.an) top.an = { k: [{ t: 0, s: anState(top), e: 'io' }] }; const an = top.an; if (!an.sub?.length) an.sr = suBase(an); const Q = suFrame(top, ix, t0), tr = suNew(an, ix), D0 = suAt(an, tr, t0), s0 = anState(part), b = bounds(part), pv = { x: b.x + b.w * ({ l: 0, r: 1 }[piv] ?? .5), y: b.y + b.h * ({ o: 0, u: 1 }[piv] ?? .5) }; tr.k = tr.k.filter(k => k.t <= t0 + 1e-6 || k.t >= t0 + n * d - 1e-6);
    if (piv && SUTURN.includes(id)) { const c = ap(inv(mul(Q, D0.m)), pv.x, pv.y); tr.c = [c.x, c.y]; }
    for (let r = 0; r < n; r++) for (const [f, fn, e, turn] of K) { if (r < n - 1 && f === 1) continue; const s = clone(s0); fn(s, s0); let X = anFit(s0, s); if (piv && SUTURN.includes(id)) X = mul(mT(pv.x, pv.y), mul([...X.slice(0, 4), 0, 0], mT(-pv.x, -pv.y))); const k = anPut({ an: tr }, anSnap(t0 + (r + f) * d), { m: mul(inv(Q), mul(X, mul(Q, D0.m))), o: clamp(D0.o * (s0.op > 0 ? s.op / s0.op : 1), 0, 1) }, e); if (turn) k.turn = turn; else if (f < 1) delete k.turn; }
  }
  doc.anim.d = Math.max(doc.anim.d, +(t0 + n * d).toFixed(2)); anDone(L.map(q => q.top), t0);
}
/* Spur ohne Schlüsselbilder entfernen, und die Bewegung der Gruppe gleich mit, wenn sonst nichts übrig ist */
function suDrop(top, tr) { const an = top.an; an.sub = an.sub.filter(q => q !== tr); if (!an.sub.length) { delete an.sub; delete an.sr; if (an.k.length < 2 && !anSpans(an).length && !an.p && an.i === undefined && an.o === undefined) { anRestore(top, an.k[0].s); delete top.an; } } }
function suClear() { const L = suRows(); if (!L.length) return false; for (const r of L) suDrop(r.top, r.an); ANM.key = null; ANM.seg = new WeakMap(); anRedo(); return true; }
function suSetKey() { const L = suSel(), t = anT(); if (!L.length) return false; if (!doc.anim) doc.anim = anDef(); ANM.open = true; let id = ''; for (const { top, ix } of L) { if (!top.an) top.an = { k: [{ t: 0, s: anState(top), e: 'io' }] }; if (!top.an.sub?.length) top.an.sr = suBase(top.an); const tr = suNew(top.an, ix); anPut({ an: tr }, t, clone(suAt(top.an, tr, t))); id = suRow(top, tr).id; } anRedo(t); ANM.key = { id, t }; anUi(); return true; }
/* Für „Nur Bewegungen“: Matrizen auf eine Gruppe mit anderer Lage beziehen */
const suMove = (tr, x, y) => ({ ix: [...tr.ix], ...(tr.c ? { c: [tr.c[0] + x, tr.c[1] + y] } : {}), k: tr.k.map(k => ({ ...clone(k), s: { m: mul(mT(x, y), mul(k.s.m, mT(-x, -y))), o: k.s.o } })) });
function suCheck(L, num) { if (!Array.isArray(L)) return null; const r = L.slice(0, 500).filter(q => Array.isArray(q?.ix) && q.ix.length && q.ix.length < 20 && Array.isArray(q.k) && q.k.length && q.k.length < 5000).map(q => ({ ix: q.ix.map(v => Math.round(num(v, 0, 1e5))), ...(Array.isArray(q.c) ? { c: [num(q.c[0], -1e5, 1e5), num(q.c[1], -1e5, 1e5)] } : {}), k: q.k.map(k => ({ t: num(k.t, 0, 600), e: ANEASE[k.e] ? k.e : 'io', ...(k.turn ? { turn: Math.round(num(k.turn, -50, 50)) } : {}), s: { m: LOI.map((_, i) => num(k.s?.m?.[i], -1e5, 1e5)), o: num(k.s?.o, 0, 1, 1) } })).sort((a, b) => a.t - b.t) })); return r.length ? r : null; }
