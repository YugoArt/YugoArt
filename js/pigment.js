'use strict';
/* Farben mischen wie echte Farbe (Kubelka und Munk): Jede Farbe wird zu einem groben Spektrum aus 12 Bändern. Gemischt wird, was die Farbe schluckt,
   nicht das Licht. Darum ergeben Blau und Gelb Grün. Die Spektren stammen zusammengefasst aus spectral.js von Ronald van Wijnen (MIT-Lizenz) */
const PGB = [[1.0012, 1.0011, 1.0009, 1.0006, 1.0002, .9999, .9997, .9998, 1, 1.0002, 1.0004, 1.0005], [.9712, .9753, .9838, .9911, .9947, .9958, .9951, .9892, .9273, .3433, .0393, .0167], [.9905, .9889, .9795, .8834, .2758, .0404, .0208, .0307, .1446, .6799, .9367, .9687], [.0214, .0246, .042, .1657, .675, .9346, .975, .9844, .9866, .9864, .9855, .9849], [.0309, .0263, .0169, .009, .0053, .0041, .0048, .0107, .0721, .6573, .9612, .9835], [.0097, .0113, .021, .1189, .7256, .9593, .979, .9688, .8544, .3211, .064, .0318], [.9791, .976, .9588, .8362, .3249, .0648, .0247, .0155, .0135, .0138, .0148, .0156]].map(a => Float64Array.from(a));
const PGC = [[.0138, .0394, .0183, -.0501, -.1099, -.1756, -.1354, .0247, .2395, .392, .5231, .2198], [-.0122, -.0381, -.0312, .0259, .1024, .2223, .2977, .2645, .1629, .0488, -.0217, -.0212], [.0872, .3059, .4057, .2388, .0694, .0008, -.0279, -.0324, -.0249, -.0139, -.0079, -.0018]].map(a => Float64Array.from(a));
const PGL = Float64Array.from({ length: 256 }, (_, i) => { const v = i / 255; return v > .04045 ? ((v + .055) / 1.055) ** 2.4 : v / 12.92; }), PGZ = Float64Array.from({ length: 4097 }, (_, i) => { const v = i / 4096; return 255 * (v > .0031308 ? 1.055 * v ** (1 / 2.4) - .055 : v * 12.92); });
const pgLin = v => { v = v < 0 ? 0 : v > 255 ? 255 : v; const i = v | 0; return i > 254 ? PGL[255] : PGL[i] + (PGL[i + 1] - PGL[i]) * (v - i); }, pgRgb = v => { if (v <= 0) return 0; if (v >= 1) return 255; v *= 4096; const i = v | 0; return PGZ[i] + (PGZ[i + 1] - PGZ[i]) * (v - i); };
const PG1 = new Float64Array(12), PG2 = new Float64Array(12), PGO = new Float64Array(3);
/* Spektrum einer Farbe (linear), höchstens drei Grundspektren sind beteiligt */
function pgSpek(r, g, b, o) {
  const w = Math.min(r, g, b); r -= w; g -= w; b -= w; let A, B, a, e; if (r <= g && r <= b) { a = Math.min(g, b); A = PGB[1]; if (g > b) { e = g - b; B = PGB[5]; } else { e = b - g; B = PGB[6]; } } else if (g <= r && g <= b) { a = Math.min(r, b); A = PGB[2]; if (r > b) { e = r - b; B = PGB[4]; } else { e = b - r; B = PGB[6]; } } else { a = Math.min(r, g); A = PGB[3]; if (r > g) { e = r - g; B = PGB[4]; } else { e = g - r; B = PGB[5]; } }
  const W = PGB[0]; for (let i = 0; i < 12; i++) { const v = w * W[i] + a * A[i] + e * B[i]; o[i] = v < .002 ? .002 : v > 1 ? 1 : v; }
}
/* k Anteile von Farbe 2 in Farbe 1, das Ergebnis steht in PGO (0 bis 255) */
function pgMix(r1, g1, b1, r2, g2, b2, k) {
  if (k <= 0 || Math.abs(r1 - r2) + Math.abs(g1 - g2) + Math.abs(b1 - b2) < 5) { PGO[0] = r1 + (r2 - r1) * k; PGO[1] = g1 + (g2 - g1) * k; PGO[2] = b1 + (b2 - b1) * k; return PGO; } if (k >= 1) { PGO[0] = r2; PGO[1] = g2; PGO[2] = b2; return PGO; }
  const a1 = pgLin(r1), a2 = pgLin(g1), a3 = pgLin(b1), c1 = pgLin(r2), c2 = pgLin(g2), c3 = pgLin(b2); pgSpek(a1, a2, a3, PG1); pgSpek(c1, c2, c3, PG2);
  /* Dunkle Farbe färbt stärker, darum zählt die helle mehr. Sonst wäre jede Mischung fast schwarz */
  const l1 = .03 + .2126 * a1 + .7152 * a2 + .0722 * a3, l2 = .03 + .2126 * c1 + .7152 * c2 + .0722 * c3, u = k * l2 / (k * l2 + (1 - k) * l1); let R = 0, G = 0, B = 0, r0 = 0, g0 = 0, b0 = 0; const [X, Y, Z] = PGC;
  for (let i = 0; i < 12; i++) { const p = PG1[i], q = PG2[i], s = (1 - p) * (1 - p) / (2 * p) * (1 - u) + (1 - q) * (1 - q) / (2 * q) * u, v = 1 + s - Math.sqrt(s * s + 2 * s), z = p + (q - p) * k; R += v * X[i]; G += v * Y[i]; B += v * Z[i]; r0 += z * X[i]; g0 += z * Y[i]; b0 += z * Z[i]; }
  /* Der kleine Fehler der groben Bänder wird ausgeglichen, reine Farben bleiben genau erhalten */
  PGO[0] = pgRgb(R + a1 + (c1 - a1) * k - r0); PGO[1] = pgRgb(G + a2 + (c2 - a2) * k - g0); PGO[2] = pgRgb(B + a3 + (c3 - a3) * k - b0); return PGO;
}
const pgHex = (a, b, k) => rgb2hex([...pgMix(...hex2rgb(a), ...hex2rgb(b), k)].map(Math.round));
Object.assign(ui.opt, { pmEcht: true });
/* ---------- Fenster: zwei Farben mischen ---------- */
const PGM = { a: '#1f4fa8', b: '#ffd400', n: 7 };
function pgAsk() {
  finishPen(); if (tedId) endText(); dlgDone?.(null); const C = () => Array.from({ length: PGM.n }, (_, i) => pgHex(PGM.a, PGM.b, i / (PGM.n - 1))), L = () => Array.from({ length: PGM.n }, (_, i) => { const a = hex2rgb(PGM.a), b = hex2rgb(PGM.b); return rgb2hex(a.map((v, j) => Math.round(lerp(v, b[j], i / (PGM.n - 1))))); }); let w = -1;
  dlg.innerHTML = `<form method="dialog" id="pgm"><h2>Farben wie Farbe aus der Tube mischen</h2><div class="pg2"><label>Erste Farbe<input type="color" id="pg_a" value="${PGM.a}"></label><label>Zweite Farbe<input type="color" id="pg_b" value="${PGM.b}"></label></div><label for="pg_n">Anzahl Stufen</label><div class="rg"><input type="range" id="pg_n" min="3" max="15" value="${PGM.n}"><output>${PGM.n}</output></div><p class="mut">Wie echte Farbe (anklicken nimmt eine Farbe)</p><div class="pgs" id="pg_s"></div><p class="mut">Zum Vergleich: gewöhnlich gemischt</p><div class="pgs klein" id="pg_l"></div><menu><button type="button" data-x>Schließen</button><button type="button" id="pg_f">Alle in die Farbfelder</button><button class="pri">Farbe verwenden</button></menu></form>`;
  const zeig = () => { $('#pg_s').innerHTML = C().map((c, i) => `<button type="button" data-i="${i}" title="${c}" aria-label="${c}" class="${i === w ? 'on' : ''}" style="background:${c}"></button>`).join(''); $('#pg_l').innerHTML = L().map(c => `<i style="background:${c}"></i>`).join(''); };
  $('#pg_a').oninput = e => { PGM.a = e.target.value; zeig(); }; $('#pg_b').oninput = e => { PGM.b = e.target.value; zeig(); }; $('#pg_n').oninput = e => { PGM.n = +e.target.value; e.target.nextElementSibling.value = PGM.n; w = -1; zeig(); }; $('#pg_s').onclick = e => { const b = e.target.closest('[data-i]'); if (b) { w = +b.dataset.i; zeig(); } };
  const end = () => { dlgDone = null; dlg.close(); }; dlgDone = end; dlg.querySelector('[data-x]').onclick = end; $('#pg_f').onclick = () => { let n = 0; for (const c of C()) if (!doc.swatches.includes(c)) { doc.swatches.push(c); n++; } commit(); refresh(); toast(n ? 'Die Stufen liegen in den Farbfeldern' : 'Die Farben sind schon in den Farbfeldern'); };
  dlg.querySelector('form').onsubmit = e => { e.preventDefault(); const c = C()[w < 0 ? PGM.n >> 1 : w]; end(); setColor(c); refresh(); }; zeig(); dlg.showModal();
}
