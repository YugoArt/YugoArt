'use strict';
/* Kamera der Animation: ein Rahmen im Seitenverhältnis der Seite, der über die Zeichnung fährt und größer oder kleiner wird. Im Film ist nur zu sehen, was im Rahmen liegt. Ein Zustand ist { x, y, w }: Mitte und Breite */
const CAMID = '@kam'; let camDrag = null, camTo = null;
const camOf = (D1 = doc) => D1?.anim?.cam?.k?.length ? D1.anim.cam : null, camPage = (p = page()) => ({ x: p.x + p.w / 2, y: p.y + p.h / 2, w: p.w }), camRect = (s, p = page()) => { const h = s.w * p.h / p.w; return { x: s.x - s.w / 2, y: s.y - h / 2, w: s.w, h }; };
/* Fahrt und Zoom so verbunden, dass beim Zoomen ein Punkt stehen bleibt */
function camMix(a, b, u) { const q = b.w / a.w; if (Math.abs(q - 1) < 1e-3) return { x: lerp(a.x, b.x, u), y: lerp(a.y, b.y, u), w: lerp(a.w, b.w, u) }; const w = a.w * q ** u, v = (w - a.w) / (b.w - a.w); return { x: lerp(a.x, b.x, v), y: lerp(a.y, b.y, v), w }; }
/* Ausschnitt auf der Seite halten, wenn nichts anderes gewünscht ist (cam.frei) */
function camHalt(s, c, p) { if (c?.frei || !s) return s; const w = Math.min(s.w, p.w), h = w * p.h / p.w; return { x: clamp(s.x, p.x + w / 2, p.x + p.w - w / 2), y: clamp(s.y, p.y + h / 2, p.y + p.h - h / 2), w }; }
function camAt(t, D1 = doc, p = D1.pages[D1.pg] || D1.pages[0]) { const c = camOf(D1); if (!c) return null; const K = c.k, i = anIdx(K, t), a = K[i], b = K[i + 1]; return camHalt(!b || t <= a.t + 1e-6 ? a.s : camMix(a.s, b.s, anEase(a.e)((t - a.t) / (b.t - a.t))), c, p); }
/* Alles, was die Kamera im Film je sieht */
function camUnion(D1, A, N, f) { let u = null; for (let i = 0; i < N; i++) u = uni(u, camRect(camAt(i / f, D1, A), A)); return u; }
/* Zeile der Zeitleiste zu einer Kennung: Objekt oder Kamera */
const camRow = () => camOf() ? { id: CAMID, name: 'Kamera', type: 'cam', an: doc.anim.cam } : null, anFind = id => id === CAMID ? camRow() : id.startsWith(SUPRE) ? suFind(id) : anTop().find(i => i.id === id), anPick = id => { if (id === CAMID) { if (ui.sel.length) select([]); ANM.cam = true; ANM.key = null; refresh(); } else { ANM.cam = false; select([id.startsWith(SUPRE) ? suFind(id)?.part?.id : id]); } }, anPicked = id => id === CAMID ? ANM.cam : id.startsWith(SUPRE) ? ui.sel.includes(suFind(id)?.part?.id) : ui.sel.includes(id);
function camPut(s, t = anT()) { const c = doc.anim.cam ||= { k: [] }; if (ANM.whole && c.k.length) { const o = camAt(t), q = s.w / o.w; c.k.forEach(k => { k.s = { x: s.x + (k.s.x - o.x) * q, y: s.y + (k.s.y - o.y) * q, w: k.s.w * q }; }); } else anPut({ an: c }, t, s); ANM.key = { id: CAMID, t }; }
function camToggle() {
  if (!doc.anim) doc.anim = anDef(); ANM.open = true; if (camOf()) { if (ANM.cam) { ANM.cam = false; return refresh(); } anPick(CAMID); return; }
  camPut(camPage(), 0); const t = anT(); anRedo(t); anPick(CAMID); toast('Die Kamera ist da. Zeiger weiterstellen, dann den blauen Rahmen verschieben oder an den Ecken kleiner ziehen.');
}
const CAMPRE = { rein: 'Hineinzoomen', raus: 'Herauszoomen', rechts: 'Nach rechts fahren', links: 'Nach links fahren', ziel: 'Zum ausgewählten Objekt fahren', ganz: 'Zurück zur ganzen Seite' };
async function camAsk(id) { if (id === 'ziel' && !S().length) return toast('Bitte zuerst das Objekt auswählen, zu dem die Kamera fahren soll'); const v = await form(CAMPRE[id], [['d', 'Dauer in Sekunden', 'number', 2]], 'Einsetzen'); if (v) { camPreset(id, clamp(v.d || 2, .1, 120)); void anPlay(anT()); } }
function camPreset(id, d) {
  if (!doc.anim) doc.anim = anDef(); ANM.open = true; const t0 = anT(), t1 = +(t0 + d).toFixed(2), p = page(), P1 = camPage(p), now = camAt(t0) || P1, asp = p.w / p.h, c = doc.anim.cam ||= { k: [] }; let a = now, b;
  if (id === 'rein') b = { ...now, w: now.w * .5 }; else if (id === 'raus') { a = now.w > P1.w * .95 ? { ...now, w: P1.w * .5 } : now; b = P1; } else if (id === 'ganz') b = P1; else if (id === 'ziel') { const q = boundsAll(S()); b = { x: q.x + q.w / 2, y: q.y + q.h / 2, w: Math.max(q.w, q.h * asp, p.w * .04) * 1.35 }; }
  else { const w = Math.min(now.w, P1.w * .6), e = (P1.w - w) / 2, s = id === 'rechts' ? 1 : -1; a = { x: P1.x - s * e, y: now.w > P1.w * .95 ? P1.y : now.y, w }; b = { ...a, x: P1.x + s * e }; }
  c.k = c.k.filter(k => k.t <= t0 + 1e-4 || k.t >= t1 - 1e-4); anPut({ an: c }, t0, clone(a)); anPut({ an: c }, anSnap(t1), clone(b)); doc.anim.d = Math.max(doc.anim.d, t1); ANM.cam = true; ui.sel = []; ANM.key = null; anRedo(t0); ANM.cam = true; refresh();
}
/* Rahmen auf der Zeichenfläche */
function camOv() {
  const s = camTo || camAt(anT()); if (!s) return ''; const r = camRect(s), a = toS(r.x, r.y), w = r.w * view.z, h = r.h * view.z, q = `x="${n3(a.x)}" y="${n3(a.y)}" width="${n3(w)}" height="${n3(h)}"`; let o = '';
  if (ANM.cam) { const K = camOf()?.k || []; if (K.length > 1) o += `<polyline class="camp" points="${Array.from({ length: 41 }, (_, i) => { const c = camAt(lerp(K[0].t, K[K.length - 1].t, i / 40)), p = toS(c.x, c.y); return n3(p.x) + ',' + n3(p.y); }).join(' ')}"/>`; o += `<rect class="cam on" ${q}/>` + [[0, 0], [1, 0], [0, 1], [1, 1]].map(([x, y]) => `<rect class="camh" x="${n3(a.x + w * x - 5)}" y="${n3(a.y + h * y - 5)}" width="10" height="10"/>`).join(''); } else o = `<rect class="cam" ${q}/>`; return o;
}
/* Ist die Kamera gewählt, gehören ihr die Zeigerbewegungen: innen verschieben, an den Ecken zoomen, außen loslassen */
stage.addEventListener('pointerdown', e => {
  if (!ANM.open || !ANM.cam || e.button || spaceDown || ANM.play || !camOf() || T[ui.tool] === T.hand || T[ui.tool] === T.zoom) return; const b = stage.getBoundingClientRect(), [x, y] = vrEin(e.clientX - b.left, e.clientY - b.top), s = camAt(anT()), r = camRect(s), a = toS(r.x, r.y), z = toS(r.x + r.w, r.y + r.h), tol = e.pointerType === 'touch' ? 20 : 11; let c = null; for (const [i, X] of [a.x, z.x].entries()) for (const [j, Y] of [a.y, z.y].entries()) if (Math.abs(x - X) < tol && Math.abs(y - Y) < tol) c = [i, j];
  if (!c && !(x > a.x && x < z.x && y > a.y && y < z.y)) { ANM.cam = false; refresh(); return; } e.preventDefault(); e.stopImmediatePropagation(); document.activeElement?.blur?.(); closeMenus?.(); stage.setPointerCapture(e.pointerId); camDrag = { id: e.pointerId, x, y, s, r, c };
}, true);
stage.addEventListener('pointermove', e => {
  const g = camDrag; if (!g || g.id !== e.pointerId) return; e.stopImmediatePropagation(); const b = stage.getBoundingClientRect(), [x, y] = vrEin(e.clientX - b.left, e.clientY - b.top); if (!camTo && Math.hypot(x - g.x, y - g.y) < 3) return;
  if (!g.c) { let dx = (x - g.x) / view.z, dy = (y - g.y) / view.z; if (e.shiftKey) Math.abs(dx) > Math.abs(dy) ? dy = 0 : dx = 0; camTo = { ...g.s, x: g.s.x + dx, y: g.s.y + dy }; } else { const q = toW(x, y), mid = e.altKey, fx = mid ? g.s.x : g.r.x + (g.c[0] ? 0 : g.r.w), fy = mid ? g.s.y : g.r.y + (g.c[1] ? 0 : g.r.h), asp = g.r.w / g.r.h, w = clamp(Math.max(Math.abs(q.x - fx), Math.abs(q.y - fy) * asp) * (mid ? 2 : 1), 4, 1e5); camTo = mid ? { ...g.s, w } : { x: fx + (g.c[0] ? 1 : -1) * w / 2, y: fy + (g.c[1] ? 1 : -1) * w / asp / 2, w }; }
  if (!camOf().frei) { const p = page(), asp = p.w / p.h; if (!g.c) camTo = camHalt(camTo, null, p); else { /* beim Ziehen an der Ecke bleibt die andere Ecke stehen */ const x0 = camTo.x, y0 = camTo.y, mid = e.altKey, fx = x0 - (mid ? 0 : (g.c[0] ? 1 : -1) * camTo.w / 2), fy = y0 - (mid ? 0 : (g.c[1] ? 1 : -1) * camTo.w / asp / 2), l = fx - p.x, r = p.x + p.w - fx, o = fy - p.y, u = p.y + p.h - fy, w = Math.max(4, Math.min(camTo.w, mid ? 2 * Math.min(l, r, o * asp, u * asp) : Math.min(g.c[0] ? r : l, (g.c[1] ? u : o) * asp))); camTo = camHalt(mid ? { x: fx, y: fy, w } : { x: fx + (g.c[0] ? 1 : -1) * w / 2, y: fy + (g.c[1] ? 1 : -1) * w / asp / 2, w }, null, p); } }
  redraw();
}, true);
const camUp = e => { const g = camDrag; if (!g || g.id !== e.pointerId) return; e.stopImmediatePropagation(); camDrag = null; const s = camTo; camTo = null; if (s && e.type !== 'pointercancel') { const t = anT(); camPut(s, t); anRedo(t); ANM.key = { id: CAMID, t }; ANM.cam = true; } refresh(); };
stage.addEventListener('pointerup', camUp, true); stage.addEventListener('pointercancel', camUp, true);
/* Beim Abspielen durch die Kamera schauen: Ansicht folgt dem Rahmen, ringsum wird abgedeckt */
const camMask = document.createElement('div'); camMask.id = 'kam'; camMask.hidden = true; rotEl.append(camMask);
function camView(t, Q) { const s = ANM.thru !== false && camAt(t, Q.doc); if (!s) { camOff(Q); return; } Q.view ||= { ...view }; const r = camRect(s), z = Math.min(sz.w / r.w, sz.h / r.h) * .97; view.z = z; view.x = r.x - (sz.w / z - r.w) / 2; view.y = r.y - (sz.h / z - r.h) / 2; const a = toS(r.x, r.y); Object.assign(camMask.style, { left: a.x + 'px', top: a.y + 'px', width: r.w * z + 'px', height: r.h * z + 'px' }); camMask.hidden = false; }
function camOff(Q) { camMask.hidden = true; if (Q?.view) { Object.assign(view, Q.view); Q.view = null; } }
