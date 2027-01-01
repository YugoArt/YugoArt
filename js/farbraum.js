'use strict';
/* Farbrechnung für gleichmäßige Übergänge: OKLab (Helligkeit, zwei Farbachsen) und OKLCh (Helligkeit, Buntheit, Farbton).
   Dazu der Malerfarbkreis, auf dem Rot und Grün, Gelb und Violett, Blau und Orange gegenüberliegen. */
const okAus = h => { const [r, g, b] = hex2rgb(h).map(v => lin(v / 255)), l = Math.cbrt(.4122214708 * r + .5363325363 * g + .0514459929 * b), m = Math.cbrt(.2119034982 * r + .6806995451 * g + .1073969566 * b), s = Math.cbrt(.0883024619 * r + .2817188376 * g + .6299787005 * b); return [.2104542553 * l + .793617785 * m - .0040720468 * s, 1.9779984951 * l - 2.428592205 * m + .4505937099 * s, .0259040371 * l + .7827717662 * m - .808675766 * s]; };
const okRoh = ([L, a, b]) => { const l = (L + .3963377774 * a + .2158037573 * b) ** 3, m = (L - .1055613458 * a - .0638541728 * b) ** 3, s = (L - .0894841775 * a - 1.291485548 * b) ** 3; return [4.0767416621 * l - 3.3077115913 * m + .2309699292 * s, -1.2684380046 * l + 2.6097574011 * m - .3413193965 * s, -.0041960863 * l - .7034186147 * m + 1.707614701 * s]; };
const okPasst = v => v.every(x => x > -.0005 && x < 1.0005);
/* Liegt die Farbe außerhalb dessen, was ein Bildschirm zeigt, wird sie blasser, nicht anders */
function okHex([L, a, b]) { L = clamp(L, 0, 1); let v = okRoh([L, a, b]); if (!okPasst(v)) { let u = 0, o = 1; for (let i = 0; i < 14; i++) { const m = (u + o) / 2; okPasst(okRoh([L, a * m, b * m])) ? u = m : o = m; } v = okRoh([L, a * u, b * u]); } return rgb2hex(v.map(x => unlin(x) * 255)); }
const okLch = ([L, a, b]) => [L, Math.hypot(a, b), Math.atan2(b, a)], lchOk = ([L, c, h]) => [L, c * Math.cos(h), c * Math.sin(h)];
const okGrau = h => { const [L, c] = okLch(okAus(h)); return c < .022 || L < .12; };
/* Zwischenfarbe. bunt: über den Farbkreis statt auf geradem Weg */
function okMix(a, b, t, bunt) {
  if (t <= 0) return a; if (t >= 1) return b; if (doc?.inks?.length && (spotOf(a) || spotOf(b))) return mixInk(a, b, t); const p = okAus(a), q = okAus(b); let h;
  if (bunt) { const u = okLch(p), v = okLch(q); if (u[1] < .02) u[2] = v[2]; if (v[1] < .02) v[2] = u[2]; let d = v[2] - u[2]; if (d > Math.PI) d -= 2 * Math.PI; if (d < -Math.PI) d += 2 * Math.PI; h = okHex(lchOk([lerp(u[0], v[0], t), lerp(u[1], v[1], t), u[2] + d * t])); } else h = okHex(p.map((v, i) => lerp(v, q[i], t)));
  /* feste Druckwerte der Enden: die Abweichung vom gerechneten Wert läuft mit, damit im Druck kein Sprung entsteht */
  const R = doc?.cmyk; if (R && (R[a] || R[b]) && !R[h]) { const f = c => { const z = rgb2cmyk(hex2rgb(c)); return cmykOf(c).map((v, i) => v - z[i]); }, x = f(a), y = f(b); if (MIXC.size > 5000) MIXC.clear(); MIXC.set(h, rgb2cmyk(hex2rgb(h)).map((v, i) => clamp(v + lerp(x[i], y[i], t), 0, 100))); } return h;
}
/* Verlauf mit genug Zwischenfarben, damit jedes Programm ihn richtig zeigt */
const IPN = { '': 'einfach', ok: 'weich, ohne graue Mitte', bunt: 'bunt, über den Farbkreis' };
function ipStops(s, ip) { const r = [], N = clamp(Math.floor(30 / Math.max(1, s.length - 1)), 2, 24); s.forEach((p, i) => { r.push(p); const q = s[i + 1]; if (q && q.o - p.o > .002 && p.c !== q.c) for (let k = 1; k < N; k++) { const t = k / N; r.push({ o: lerp(p.o, q.o, t), c: okMix(p.c, q.c, t, ip === 'bunt'), a: lerp(p.a, q.a, t) }); } }); return r; }
/* Feines Korn von etwa zwei Farbstufen löst sichtbare Streifen auf */
function kornHtml(h, b) { const i = nid(), B = grow(b, 1); return rgbaR(b, `<defs><filter id="${i}" filterUnits="userSpaceOnUse" x="${n3(B.x)}" y="${n3(B.y)}" width="${n3(B.w)}" height="${n3(B.h)}" color-interpolation-filters="sRGB"><feTurbulence type="fractalNoise" baseFrequency="1.13" numOctaves="2" seed="4" result="n"/><feColorMatrix in="n" values="1 0 0 0 0 1 0 0 0 0 1 0 0 0 0 0 0 0 0 1" result="g"/><feComposite in="SourceGraphic" in2="g" operator="arithmetic" k2="1" k3=".036" k4="-.018"/></filter></defs><g filter="url(#${i})">${h}</g>`); }

/* ---------- Malerfarbkreis ---------- */
const MFK = [[0, 0], [60, 33], [120, 58], [180, 125], [240, 220], [300, 276], [360, 360]];
const mfkT = (x, i, j) => { x = (x % 360 + 360) % 360; for (let k = 1; k < MFK.length; k++) if (x <= MFK[k][i]) { const a = MFK[k - 1], b = MFK[k]; return lerp(a[j], b[j], (x - a[i]) / (b[i] - a[i])); } return 0; };
const mfkHue = w => mfkT(w, 0, 1), mfkW = h => mfkT(h, 1, 0);
/* Regeln: je Farbe Winkel auf dem Kreis, Faktor für Sättigung und für Helligkeit */
const HARM = {
  gegen: ['Gegenfarben', [[0, 1, 1], [0, .45, 1.15], [0, 1, .6], [180, 1, 1], [180, .5, 1.1]]],
  geteilt: ['Geteilte Gegenfarben', [[0, 1, 1], [0, .4, 1.15], [150, 1, 1], [210, 1, 1], [210, .5, .7]]],
  nachbar: ['Nachbarfarben', [[-40, 1, 1], [-20, .9, 1], [0, 1, 1], [20, .9, 1], [40, 1, 1]]],
  nachgegen: ['Nachbarfarben mit Akzent', [[-30, 1, 1], [0, 1, 1], [30, 1, 1], [30, .4, 1.15], [180, 1, 1]]],
  drei: ['Dreiklang', [[0, 1, 1], [0, .45, 1.15], [120, 1, 1], [240, 1, 1], [240, .5, .75]]],
  vier: ['Vierklang (Quadrat)', [[0, 1, 1], [90, 1, 1], [180, 1, 1], [270, 1, 1]]],
  recht: ['Vierklang (Rechteck)', [[0, 1, 1], [60, 1, 1], [180, 1, 1], [240, 1, 1]]],
  fuenf: ['Fünfklang', [[0, 1, 1], [72, 1, 1], [144, 1, 1], [216, 1, 1], [288, 1, 1]]],
  eine: ['Ein Farbton, hell bis dunkel', [[0, .25, 1.25], [0, .6, 1.1], [0, 1, 1], [0, 1, .7], [0, 1, .42]]],
  sanft: ['Sanfte Töne', [[0, .35, 1.2], [60, .3, 1.2], [130, .3, 1.2], [200, .35, 1.2], [280, .35, 1.2]]],
  tief: ['Dunkle Töne', [[0, 1, .45], [30, .9, .55], [170, .9, .45], [200, .8, .6], [0, .3, 1.2]]]
};
function harmFarben(k, c) { let [h, s, b] = rgb2hsb(hex2rgb(c)); if (s < 6) s = 0; const w = mfkW(h); return [...new Set(HARM[k][1].map(([d, f, g]) => rgb2hex(hsb2rgb([mfkHue(w + d), clamp(s * f, 0, 100), clamp(b * g, s ? 12 : 4, 100)]))))]; }
