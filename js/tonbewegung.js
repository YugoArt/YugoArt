'use strict';
/* Ton und Bewegung: Taktschläge erkennen (x.tk = { b Schläge je Minute, t: [Sekunden in der Datei] }), Objekte nach dem Ton bewegen, andere Töne unter einem Ton leiser machen */

/* ---------- Takt ---------- */
/* Schläge als Sekunden im Film */
function toTakte(x, B = TOB.get(x.a)?.b) {
  if (!B || !Array.isArray(x.tk?.t)) return []; const { a, b } = toSeg(x, B), ts = toTs(x), one = (b - a) / ts, L = toLen(x, B, doc.anim.d), R = []; if (!(one > .01)) return R;
  for (let r = 0; r * one < L && r < 400; r++) for (const t of x.tk.t) { if (typeof t !== 'number' || t < a || t > b) continue; const q = r * one + (x.rev ? b - t : t - a) / ts; if (q <= L + 1e-6) R.push(+(x.s + q).toFixed(4)); if (R.length > 5000) return R; } return R.sort((p, q) => p - q);
}
/* Dünne Striche in der Tonspur. X macht aus Sekunden im Stück Prozent */
function toTaktLinien(x, B, L) { const T = toTakte(x, B); if (!T.length || T.length > 1500) return ''; return `<svg class="tot" viewBox="0 0 100 20" preserveAspectRatio="none"><path d="${T.map(t => `M${n3((t - x.s) / L * 100)} 0V20`).join('')}"/></svg>`; }
/* Beim Ziehen in der Zeitleiste rasten Schlüsselbilder auf nahen Schlägen ein */
function toTaktNah(t) { const w = clamp(doc.anim.d * .008, .04, .15); let r = t, m = w; for (const x of toList()) if (x.tk && !x.mu) for (const q of toTakte(x)) { const e = Math.abs(q - t); if (e < m) { m = e; r = q; } } return r; }
async function toTaktSuch(x) { const B = await toBuf(x.a), L = tzLes(B), r = await tzRuf(tzKern, 'takt', tzMono(tzStereo(L)).map(c => c.slice()), TZSR); return r; }
async function toTakt(x = toCur() || (toList().length === 1 ? toList()[0] : null)) {
  if (!x) return toast('Bitte zuerst einen Ton in der Zeitleiste anklicken'); if (x.tk) { delete x.tk; tlRows = ''; commit(); return refresh(); } const t0 = TAB; toast('Der Takt wird gesucht …'); let r; try { r = await toTaktSuch(x); } catch (e) { console.warn(e); return toast('Dieser Ton lässt sich hier nicht abspielen'); } if (TAB !== t0 || !toList().includes(x)) return; if (!r) return toast('In diesem Ton ist kein gleichmäßiger Takt zu hören'); x.tk = r; ANM.snd = x.id; tlRows = ''; commit(); refresh(); toast(`${nf(r.b)} Schläge je Minute. Schlüsselbilder rasten beim Ziehen auf den Strichen ein.`);
}
function toNaechster(d = 1) { const T = toList().filter(x => !x.mu).flatMap(x => toTakte(x)).sort((a, b) => a - b), t = anT(), e = .6 / (doc.anim?.f || 25); if (!T.length) return toast('Zuerst einen Ton anklicken und „Takt erkennen“ wählen'); const q = d > 0 ? T.find(v => v > t + e) : T.filter(v => v < t - e).pop(); if (q === undefined) return toast('Hier kommt kein Schlag mehr'); anStop(true); anSeek(anSnap(q)); }

/* ---------- Andere Töne leiser ---------- */
/* Nur dieser eine Ton, so wie er im Film klingt */
const toAllein = x => toMix({ ...doc, anim: { ...doc.anim, snd: [{ ...x, mu: 0 }] } });
async function toDucken(x = toCur()) {
  if (!x) return toast('Bitte zuerst den Ton anklicken, der gut zu hören sein soll, zum Beispiel die Sprache'); const A = toList().filter(y => y !== x && !y.mu); if (!A.length) return toast('Es gibt noch keinen anderen Ton, der leiser werden könnte');
  const o = await form('Übrige Töne leiser', [['n', 'Solange dieser Ton zu hören ist, werden alle anderen leiser und danach wieder lauter.', 'note'], ['v', 'So laut bleiben die anderen (Prozent)', 'range', 25, 0, 90, 5], ['u', 'Übergang in Sekunden', 'range', .4, .05, 2, .05], ['p', 'Pausen bis zu so vielen Sekunden überbrücken', 'range', .8, 0, 5, .1]]); if (!o || !toList().includes(x)) return;
  const t0 = TAB; let M; try { await toLoad(); M = await toAllein(x); } catch (e) { console.warn(e); } if (TAB !== t0 || !toList().includes(x)) return; if (!M) return toast('Dieser Ton ist im Film nicht zu hören'); const F = 50, e = await tzRuf(tzKern, 'huelle', M, 48000, F, 'alles'); if (TAB !== t0 || !toList().includes(x)) return; const S1 = []; let c = null; e.forEach((v, i) => { const t = i / F; if (v < .06) return; if (c && t - c[1] <= o.p + 2 * o.u) c[1] = t + 1 / F; else S1.push(c = [t, t + 1 / F]); }); if (!S1.length) return toast('Dieser Ton ist im Film nicht zu hören');
  const u = Math.max(.02, o.u), v = o.v / 100, G = []; for (const [a, b] of S1.slice(0, 120)) G.push([a - u, 1], [a, v], [b, v], [b + u, 1]); const f = t => toLaut(G, t); let n = 0;
  for (const y of A) { const B = TOB.get(y.a)?.b; if (!B) continue; const L = toLen(y, B, doc.anim.d), K = toKurve(y.hk), T = new Set([0, L, ...K.map(q => q[0]), ...G.map(q => q[0] - y.s)]), N = [...T].filter(t => t >= 0 && t <= L + 1e-6).map(t => [t, toLaut(K, t) * f(t + y.s)]); if (!G.some(q => q[0] > y.s && q[0] < y.s + L) && f(y.s) === 1) continue; y.hk = toKurve(N); n++; }
  if (!n) return toast('Die anderen Töne laufen nicht gleichzeitig mit diesem'); tlRows = ''; commit(); refresh(); toast('Die Lautstärke der anderen Töne folgt jetzt diesem Ton. Die Punkte in der Tonspur lassen sich ziehen.');
}

/* ---------- Bewegung nach dem Ton ---------- */
/* Antwort: Zustand s verändert um v (0 bis 1, beim Wackeln -1 bis 1). k Stärke 0 bis 1, c Mitte, b Umriss in Ruhe */
const TOBEW = {
  gross: ['Größer werden', (s, v, k, b) => toUm(s, b, mS(1 + k * v, 1 + k * v), .5)], mund: ['Mund öffnen (Höhe)', (s, v, k, b) => toUm(s, b, mS(1, Math.max(.04, 1 - k + k * v)), .5)], balken: ['Balken wie am Mischpult', (s, v, k, b) => toUm(s, b, mS(1, Math.max(.03, 1 - k + k * v)), 1)],
  hoch: ['Hüpfen', (s, v, k, b) => toUm(s, b, mT(0, -b.h * k * v), .5)], dreh: ['Drehen', (s, v, k, b) => toUm(s, b, mR(90 * k * v), .5)], wackel: ['Wackeln', (s, v, k, b) => toUm(s, b, mR(40 * k * v), .5)], deck: ['Heller und dunkler (Deckkraft)', (s, v, k) => { s.op = +((s.op ?? 1) * clamp(1 - k + k * v, 0, 1)).toFixed(4); }]
}, TOHOER = { alles: 'Alles', tief: 'Tiefe Töne (Bass, Pauke)', mitte: 'Mittlere Töne (Stimme)', hoch: 'Hohe Töne (Becken, Zischen)', takt: 'Nur die Taktschläge' };
function toUm(s, b, m, f) { const x = b.x + b.w / 2, y = b.y + b.h * f; xf(s, mul(mT(x, y), mul(m, mT(-x, -y)))); if (s.d3) s.neu = 1; }
/* Douglas-Peucker auf der Zeitachse: nur die Punkte behalten, die man sieht */
function toWenig(P, eps) { const keep = new Uint8Array(P.length); keep[0] = keep[P.length - 1] = 1; const st = [[0, P.length - 1]]; while (st.length) { const [a, b] = st.pop(); let m = eps, k = -1; for (let i = a + 1; i < b; i++) { const u = (i - a) / (b - a), d = Math.abs(P[i] - P[a] - (P[b] - P[a]) * u); if (d > m) { m = d; k = i; } } if (k > 0) { keep[k] = 1; st.push([a, k], [k, b]); } } return keep; }
const TOBEWL = { was: 'gross', auf: 'alles', k: 50, g: 30 };
async function toBewegen(x = toCur() || toList().find(q => !q.mu)) {
  const O = anSel(); if (!x) return toast('Noch kein Ton im Film. Zuerst mit „Ton hinzufügen“ eine Datei holen.'); if (!O.length) return toast('Bitte zuerst das Objekt auswählen, das sich nach dem Ton bewegen soll'); anStop(true); const t0 = TAB, ids = O.map(i => i.id);
  const o = await form('Bewegung nach dem Ton', [['n', 'Das gewählte Objekt bewegt sich so stark, wie der Ton laut ist. Es entstehen gewöhnliche Schlüsselbilder.', 'note'], ['x', 'Ton', Object.fromEntries(toList().map(q => [q.id, esc(q.n)])), x.id], ['was', 'Was soll geschehen', Object.fromEntries(Object.entries(TOBEW).map(([k, v]) => [k, v[0]])), TOBEWL.was], ['auf', 'Hört auf', TOHOER, TOBEWL.auf], ['k', 'Stärke in Prozent', 'range', TOBEWL.k, 5, 100, 5], ['g', 'Weicher (träger)', 'range', TOBEWL.g, 0, 100, 5]]); if (!o || TAB !== t0) return; x = toList().find(q => q.id === o.x); if (!x) return; Object.assign(TOBEWL, { was: o.was, auf: o.auf, k: o.k, g: o.g });
  let e; try { await toBuf(x.a); const M = await toAllein(x); if (!M) return toast('Dieser Ton ist im Film nicht zu hören'); const F = doc.anim.f, n = Math.ceil(doc.anim.d * F) + 1;
    if (o.auf === 'takt') { if (!x.tk) { const r = await toTaktSuch(x); if (!r) return toast('In diesem Ton ist kein gleichmäßiger Takt zu hören'); x.tk = r; } e = new Float32Array(n); for (const t of toTakte(x)) { const i = Math.round(t * F); if (i < n) e[i] = 1; } } else e = await tzRuf(tzKern, 'huelle', M, 48000, F, o.auf); } catch (q) { console.warn(q); return toast('Dieser Ton lässt sich hier nicht abspielen'); }
  if (TAB !== t0) return; const A = doc.anim, F = A.f, L = toLen(x, TOB.get(x.a).b, A.d), i0 = Math.round(x.s * F), i1 = Math.min(Math.round((x.s + L) * F), Math.round(A.d * F)); if (i1 - i0 < 2) return toast('Dieser Ton ist im Film nicht zu hören');
  /* Schnell hoch, langsam herunter */ const ab = Math.exp(-1 / (F * (.04 + o.g / 100 * .6))), an1 = Math.exp(-1 / (F * (.005 + o.g / 100 * .12))); let y = 0; const V = []; for (let i = i0; i <= i1; i++) { const v = e[i] || 0; y = o.auf === 'takt' && v ? 1 : v > y ? v + (y - v) * an1 : v + (y - v) * ab; V.push(y); } V[0] = Math.min(V[0], .02); V[V.length - 1] = 0; if (o.was === 'wackel') V.forEach((v, i) => { V[i] = v * Math.sin(i / F * 2 * Math.PI * 5.5); });
  let eps = .025, keep = toWenig(V, eps); while (keep.reduce((a, b) => a + b, 0) > 400) keep = toWenig(V, eps *= 1.4); const B0 = O.length, N = []; let aus = 0;
  for (const id of ids) {
    const it = anTop().find(i => i.id === id); if (!it) continue; const an = it.an; if (an?.p || an?.dr || anSpans(an || {}).length) { aus++; continue; } const ruhe = { id: it.id, an: { k: an?.k.length ? an.k : [{ t: 0, s: suState(it), e: 'io' }], ...(an?.sm ? { sm: 1 } : {}) } }, T = new Set(); keep.forEach((v, i) => { if (v) T.add(i0 + i); }); for (const k of an?.k || []) { const i = Math.round(k.t * F); if (i >= i0 && i <= i1) T.add(i); }
    const Z = [...T].sort((a, b) => a - b).map(i => { const s = anPose(ruhe, i / F), b = bounds(s); if (b) TOBEW[o.was][1](s, V[i - i0], o.k / 100, b); return { t: i / F, s, e: 'lin' }; }); Z[Z.length - 1].e = 'io'; const q = it.an ||= { k: [] }; q.k = [...q.k.filter(k => { const i = Math.round(k.t * F); return i < i0 || i > i1; }), ...Z].sort((a, b) => a.t - b.t); N.push(it);
  }
  if (!N.length) return toast('Dieses Objekt folgt schon einer Linie oder einem Effekt. Entferne das zuerst oder gruppiere das Objekt.'); ui.sel = N.map(i => i.id); tlRows = ''; anDone(N, anT()); toast(aus ? `Bei ${aus} Objekten ging es nicht, sie folgen schon einer Linie oder einem Effekt.` : 'Das Objekt bewegt sich jetzt nach dem Ton. Mit der Eingabetaste abspielen.');
}
ANMENU.splice(ANMENU.findIndex(m => m[0] === 'Ton am Zeiger teilen') + 1, 0, ['Tonstudio …', '', () => void tzAsk({ x: toCur() })], ['Ton aufnehmen (Mikrofon) …', '', () => void tzAsk({ tab: 'b', mic: true })], ['Eigenes Geräusch bauen …', '', () => void tzAsk({ tab: 'n' })], ['Fertige Geräusche …', '', () => void tzAsk({ tab: 'g' })], ['Musik bauen …', '', () => void tzAsk({ tab: 'm' })], ['Takt erkennen', '', () => void toTakt(), () => !!toCur()?.tk], ['Zum nächsten Taktschlag', '', () => toNaechster()], ['Bewegung nach dem Ton …', '', () => void toBewegen()], ['Übrige Töne leiser …', '', () => void toDucken()]);
