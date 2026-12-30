'use strict';
/* Retusche: Reparatur-Pinsel, Staub und Kratzer */
/* Unterschied am Rand weich nach innen verteilen: e hat auf dem Rand feste Werte (f = 1), innen wird geglättet */
function spreadIn(e, f, w, h, ch = 3, rhs = null) {
  if (Math.min(w, h) > 3) { const W = w + 1 >> 1, H = h + 1 >> 1, E = new Float32Array(W * H * ch), F = new Uint8Array(W * H), Q = rhs && new Float32Array(W * H * ch); for (let y = 0; y < H; y++) for (let x = 0; x < W; x++) { let n = 0; const o = y * W + x; for (let j = 0; j < 4; j++) { const X = 2 * x + (j & 1), Y = 2 * y + (j >> 1); if (X >= w || Y >= h) continue; const i = Y * w + X; if (Q) for (let c = 0; c < ch; c++) Q[o * ch + c] += rhs[i * ch + c]; if (f[i]) { n++; for (let c = 0; c < ch; c++) E[o * ch + c] += e[i * ch + c]; } } if (n) { F[o] = 1; for (let c = 0; c < ch; c++) E[o * ch + c] /= n; } } spreadIn(E, F, W, H, ch, Q); for (let y = 0; y < h; y++) for (let x = 0; x < w; x++) { const i = y * w + x; if (!f[i]) { const o = (y >> 1) * W + (x >> 1); for (let c = 0; c < ch; c++) e[i * ch + c] = E[o * ch + c]; } } }
  const T0 = []; for (let i = 0; i < f.length; i++) if (!f[i]) T0.push(i); for (let k = 0; k < 24; k++) for (let q = 0; q < T0.length; q++) { const i = T0[k & 1 ? T0.length - 1 - q : q], x = i % w, l = x ? i - 1 : i, r = x < w - 1 ? i + 1 : i, u = i >= w ? i - w : i, d = i + w < f.length ? i + w : i; for (let c = 0; c < ch; c++) { const a = e[i * ch + c]; e[i * ch + c] = a + 1.5 * ((e[l * ch + c] + e[r * ch + c] + e[u * ch + c] + e[d * ch + c] + (rhs ? rhs[i * ch + c] : 0)) / 4 - a); } }
}
/* Kopie von der Quelle einpassen: Struktur von dort, Farbe und Licht von hier */
function healBlend(L) {
  const { c, base, lay, off } = L, w = c.width, R0 = L.box && clipR(c, L.box.x - 2, L.box.y - 2, L.box.w + 4, L.box.h + 4); if (!R0) return; const { x: X, y: Y, w: W, h: H } = R0, l = lay.g.getImageData(X, Y, W, H).data, b = base.g.getImageData(X, Y, W, H).data, t = cvs(W, H, true); t.g.drawImage(L.src || base, off.x - X, off.y - Y); const s = t.g.getImageData(0, 0, W, H).data, N = W * H, e = new Float32Array(N * 3), f = new Uint8Array(N), k = new Float32Array(N);
  for (let i = 0; i < N; i++) { const q = L.sel ? L.sel.a[((i / W | 0) + Y) * w + i % W + X] / 255 : 1; k[i] = l[i * 4 + 3] / 255 * q; const j = i * 4, ok = b[j + 3] > 8 && s[j + 3] > 8; if (k[i] < .02 && ok) { f[i] = 1; for (let z = 0; z < 3; z++) e[i * 3 + z] = b[j + z] - s[j + z]; } }
  spreadIn(e, f, W, H); const I = new ImageData(W, H), d = I.data; for (let i = 0; i < N; i++) { const j = i * 4, a = Math.min(1, k[i] * 1.6) * L.op * (s[j + 3] / 255), z = lerp(b[j + 3], 255, a); for (let q = 0; q < 3; q++) { const u = clamp(s[j + q] + e[i * 3 + q], 0, 255); d[j + q] = z ? (b[j + q] * b[j + 3] * (1 - a) + u * 255 * a) / z : 0; } d[j + 3] = z; } c.g.putImageData(I, X, Y);
}

/* ---------- Ausführen ---------- */
const later = () => new Promise(r => setTimeout(r));
Object.assign(T, {
  b_heal: pixTool('Reparatur-Pinsel', 'Alt + Klick setzt eine saubere Stelle als Quelle, danach über den Fehler malen. Anders als beim Stempel passen sich Farbe und Helligkeit beim Loslassen an.', { opts: 'bmStamp', alt: T.b_stamp.alt, over: T.b_stamp.over, start: e => { const L = T.b_stamp.start(e); if (L) L.finish = () => healBlend(L); return L; }, dab(L, q, e) { const r = dabR(L.it, L.b) + 4; L.box = uni(L.box, { x: Math.min(q.x, L.last?.x ?? q.x) - r, y: Math.min(q.y, L.last?.y ?? q.y) - r, w: Math.abs(q.x - (L.last?.x ?? q.x)) + 2 * r, h: Math.abs(q.y - (L.last?.y ?? q.y)) + 2 * r }); layDab(L, q, e); } }),
});

/* ---------- Staub und Kratzer ---------- */
const dustS = { r: 3, th: 40, what: 'all' };
/* Streifen y0 bis y1: Mittelwert der Umgebung (Median), wo der Punkt deutlich davon abweicht */
function dustRows(s, w, h, y0, y1, o, sel) {
  const { r, th, what } = o, Y0 = Math.max(0, y0 - 1), Y1 = Math.min(h, y1 + 1), n = Y1 - Y0, med = new Uint8Array(w * n * 3), H = new Uint16Array(256);
  for (let k = 0; k < 3; k++) for (let y = Y0; y < Y1; y++) {
    H.fill(0); const a = Math.max(0, y - r), b = Math.min(h - 1, y + r), rows = b - a + 1; let cnt = 0, m = 0, lt = 0; const col = (x, d) => { let i = (a * w + x) * 4 + k; for (let j = 0; j < rows; j++, i += w * 4) { const v = s[i]; H[v] += d; if (v < m) lt += d; } cnt += d * rows; };
    for (let x = 0; x < Math.min(w, r); x++) col(x, 1); for (let x = 0, q = (y - Y0) * w * 3 + k; x < w; x++, q += 3) { if (x + r < w) col(x + r, 1); if (x - r - 1 >= 0) col(x - r - 1, -1); const half = cnt >> 1; while (lt > half) lt -= H[--m]; while (lt + H[m] <= half) lt += H[m++]; med[q] = m; }
  }
  const K = new Float32Array(w * n), z = 1 / (th * .35 + 3); for (let i = 0, j = Y0 * w * 4; i < K.length; i++, j += 4) { let d = 0, sg = 0; for (let k = 0; k < 3; k++) { const e = s[j + k] - med[i * 3 + k]; sg += e; d = Math.max(d, Math.abs(e)); } K[i] = what === 'hi' && sg < 0 || what === 'lo' && sg > 0 ? 0 : clamp((d - th) * z, 0, 1); }
  const O = new ImageData(w, y1 - y0), d = O.data; for (let y = y0; y < y1; y++) for (let x = 0; x < w; x++) { const i = (y - Y0) * w + x, j = (y * w + x) * 4, q = ((y - y0) * w + x) * 4; let v = K[i]; for (let Y = Math.max(Y0, y - 1); Y <= Math.min(Y1 - 1, y + 1); Y++) for (let X = Math.max(0, x - 1); X <= Math.min(w - 1, x + 1); X++) v = Math.max(v, K[(Y - Y0) * w + X] * (X === x && Y === y ? 1 : .9)); if (sel) v *= sel.a[y * w + x] / 255; for (let k = 0; k < 3; k++) d[q + k] = o.mark ? lerp(s[j + k] * .6 + 60, k ? 40 : 255, v) : lerp(s[j + k], med[i * 3 + k], v); d[q + 3] = s[j + 3]; } return O;
}
async function dustDialog(it, b) {
  dlgDone?.(null); const c = b.c, w = c.width, h = c.height, s = c.g.getImageData(0, 0, w, h).data, P0 = pxFor(it, c), n = cvs(w, h, true), v = { ...dustS, mark: false }, as = it.asset; n.g.drawImage(c, 0, 0); let run = 0, pre = true;
  const R = (k, l, a, z) => `<label for="d_${k}">${l}</label><div class="rg"><input type="range" id="d_${k}" data-k="${k}" min="${a}" max="${z}" value="${v[k]}"><input type="number" data-k="${k}" aria-label="${l}" min="${a}" max="${z}" value="${v[k]}"></div>`;
  dlg.innerHTML = `<form method="dialog"><h2>Staub und Kratzer entfernen</h2>${R('r', 'Größe der Fehler in Bildpixeln', 1, 20)}${R('th', 'Schwelle (höher schont Einzelheiten)', 0, 128)}<label for="d_what">Entfernen</label><select id="d_what" data-k="what">${Object.entries({ all: 'helle und dunkle Stellen', hi: 'nur helle Stellen', lo: 'nur dunkle Stellen' }).map(([k, l]) => `<option value="${k}"${k === v.what ? ' selected' : ''}>${l}</option>`).join('')}</select><label class="ck"><input type="checkbox" id="d_mark"><span>Fundstellen rot zeigen</span></label><label class="ck"><input type="checkbox" id="d_pre" checked><span>Vorschau</span></label><p class="mut">${P0 ? 'Wirkt nur in der Pixelauswahl.' : 'Wirkt auf das ganze Bild. Mit einer Pixelauswahl lassen sich Augen oder Schrift aussparen.'}</p><menu><button type="button" data-x>Abbrechen</button><button class="pri">Anwenden</button></menu></form>`;
  { const q = visBounds(it), r = stage.getBoundingClientRect(); dlg.classList.add('side'); dlg.classList.toggle('lft', toS(q.x + q.w / 2, 0).x > r.width * .6); }
  /* sichtbare Streifen zuerst */
  const calc = async () => { const my = ++run, o = { ...v }, S0 = [], st = 48, M = inv(pixM(it, w, h)), r = stage.getBoundingClientRect(), mid = ap(M, view.x + r.width / 2 / view.z, view.y + r.height / 2 / view.z).y; for (let y = 0; y < h; y += st) S0.push(y); S0.sort((p, q) => Math.abs(p + st / 2 - mid) - Math.abs(q + st / 2 - mid)); let t = performance.now(); for (const y of S0) { n.g.putImageData(dustRows(s, w, h, y, Math.min(h, y + st), o, P0), 0, y); if (performance.now() - t > 40) { await later(); if (my !== run) return false; t = performance.now(); } } return true; };
  let job = calc(), wait = 0; const again = () => { clearTimeout(wait); run++; wait = setTimeout(() => { job = calc(); }, 60); }, show = () => bmShow(it, pre ? n : c); show();
  const F = dlg.querySelector('form'), end = async ok => { dlgDone = null; dlg.classList.remove('side'); dlg.close(); clearTimeout(wait); if (!ok) { run++; return bmHide(); } Object.assign(dustS, { r: v.r, th: v.th, what: v.what }); v.mark = false; if (w * h > 3e6) toast('Staub und Kratzer werden entfernt …'); if (!await calc()) return bmHide(); const q = find(it.id)?.it; if (!q || q.asset !== as) return bmHide(); bmShow(q, n); bmCommit(q, { c: n, opaque: b.opaque }, true); toast('Staub und Kratzer entfernt'); };
  dlgDone = ok => void end(ok).catch(fail); dlg.querySelector('[data-x]').onclick = () => dlgDone?.(0); F.onsubmit = e => { e.preventDefault(); dlgDone?.(1); };
  F.oninput = e => { const t = e.target, k = t.dataset.k; if (t.id === 'd_pre') { pre = t.checked; return show(); } if (t.id === 'd_mark') v.mark = t.checked; else if (k === 'what') v.what = t.value; else { const q = Math.round(+t.value); if (!isFinite(q) || t.value === '') return; v[k] = clamp(q, k === 'r' ? 1 : 0, k === 'r' ? 20 : 128); F.querySelectorAll(`[data-k="${k}"]`).forEach(o => o !== t && (o.value = v[k])); } again(); }; dlg.showModal();
}
Object.assign(BMCMD, {
  bmDust: () => withImg(dustDialog)
});
BMENU.push('-', { h: 'Retusche' }, ['Reparatur-Pinsel mit Quelle', '', () => setTool('b_heal')], ['Staub und Kratzer entfernen …', '', () => void BMCMD.bmDust()]);
BFLY.heal = { n: 'Retusche', L: ['b_heal'], at: 'b_heal' };
