'use strict';
/* Animation: die Arten für „Buchstaben einzeln“. Jede Art ist [Name, Rechnung, Vorgaben].
   Herein und hinaus (BUEIN): c.u läuft je Buchstabe von 0 (weg) bis 1 (an seinem Platz), c.o dasselbe sanft gebremst, c.out sagt, ob es hinausgeht. Bei u = 1 darf sich nichts mehr verändern.
   Dauernd (BUDAU): c.d Sekunden seit Beginn, c.D Länge, c.e blendet am Anfang und Ende weich ein und aus, c.k Stärke, c.v Tempo, c.gr Größe des Kreises.
   x, y Mitte des Buchstabens, b sein Rahmen, l die Zeile, T der ganze Text, Z Schriftgröße, i Nummer von n, r Reihenfolge 0 bis 1.
   Antwort: m Matrix, op Deckkraft, col [Farbe, Anteil], blur Unschärfe, clip Ausschnitt, cut Linie bis hierher gezeichnet, alt anderer Buchstabe */
const buH = (a, b = 0) => rng(a * 131 + Math.floor(b) * 7919 + 7)(), buSm = u => u * u * (3 - 2 * u), buHue = h => rgb2hex(hsb2rgb([(h % 360 + 360) % 360, 88, 95])), buAn = (u, k = 3) => clamp(u * k, 0, 1), buOv = (c, e) => c.out ? c.o : ANEASE[e][1](c.u), buSk = (k, x, y) => mul(mT(x, y), mul([1, 0, k, 1, 0, 0], mT(-x, -y))), buBox = (x, y, w, h) => ({ x, y, w: Math.max(w, .001), h: Math.max(h, .001) });
const BUEIN = {
  eigen: ['Eigener Effekt', () => ({}), { f: { y: -150, w: -90, sx: 40, sy: 40, al: 0 } }],
  ruhig: ['Ruhiges Einblenden', c => ({ op: buSm(c.u) }), { ov: .12, d: 2.5 }],
  tipp: ['Tippen', c => ({ op: c.u > 0 ? 1 : 0 }), { tipp: 1 }],
  ein: ['Sanft einblenden', c => ({ op: c.u })],
  auf: ['Von unten auftauchen', c => ({ m: mT(0, c.Z * .9 * (1 - c.o)), op: buAn(c.u, 2) })],
  ab: ['Von oben herabgleiten', c => ({ m: mT(0, -c.Z * .9 * (1 - c.o)), op: buAn(c.u, 2) })],
  li: ['Von links hereingleiten', c => ({ m: mT(-c.Z * 1.6 * (1 - c.o), 0), op: buAn(c.u, 2) })],
  re: ['Von rechts hereingleiten', c => ({ m: mT(c.Z * 1.6 * (1 - c.o), 0), op: buAn(c.u, 2) })],
  steig: ['Aus der Zeile steigen', c => ({ m: mT(0, c.l.h * 1.15 * (1 - c.o)), op: c.u > 0 ? 1 : 0, clip: buBox(c.b.x - c.Z * .1, c.l.y - c.Z * .04, c.b.w + c.Z * .2, c.l.h + c.Z * .08) })],
  wisch: ['Freiwischen', c => ({ op: c.u > 0 ? 1 : 0, clip: buBox(c.b.x - c.Z * .05, c.b.y - c.Z * .1, (c.b.w + c.Z * .1) * c.u, c.b.h + c.Z * .2) }), { ov: .8 }],
  zeichn: ['Nachzeichnen', c => ({ op: c.u > 0 ? 1 : 0, cut: c.u }), { ov: .5, d: 1.6 }],
  scharf: ['Scharf werden', c => ({ op: buAn(c.u, 1.6), blur: c.Z * .35 * (1 - c.o) }), { ov: .2, d: 1.3 }],
  fall: ['Von oben fallen', c => ({ m: mT(0, -c.Z * 2.5 * (1 - buOv(c, 'bounce'))), op: buAn(c.u, 4) })],
  tropf: ['Herabtropfen', c => { if (c.out) return { m: mT(0, c.Z * 3 * (1 - c.u) ** 2), op: buAn(c.u, 2) }; const f = clamp(c.u / .45, 0, 1), q = clamp((c.u - .45) / .55, 0, 1), s = Math.sin(q * Math.PI * 3) * (1 - q) * .4, y = c.b.y + c.b.h; return { m: mul(mT(0, -c.Z * 3 * (1 - f * f)), mS(1 + s, 1 - s, c.x, y)), op: buAn(c.u, 5) }; }],
  huepf: ['Hereinhüpfen', c => ({ m: mT(-c.Z * 4 * (1 - c.u), -Math.abs(Math.sin(c.u * Math.PI * 3)) * c.Z * .9 * (1 - c.u * .6)), op: buAn(c.u, 5) })],
  pop: ['Aufploppen', c => { const s = Math.max(.01, buOv(c, 'back')); return { m: mS(s, s, c.x, c.y), op: c.u > 0 ? 1 : 0 }; }],
  gummi: ['Wie Gummi aufspringen', c => { const s = Math.max(.01, buOv(c, 'feder')); return { m: mS(Math.max(.01, 2 - s), s, c.x, c.b.y + c.b.h), op: buAn(c.u, 8) }; }, { ov: .2, d: 1.3 }],
  nah: ['Aus der Nähe heranzoomen', c => { const s = 1 + 4 * (1 - c.o); return { m: mS(s, s, c.x, c.y), op: buAn(c.u, 1.5) }; }],
  fern: ['Aus der Ferne kommen', c => { const s = Math.max(.01, buSm(c.u)), T = c.T; return { m: mul(mS(s, s, T.x + T.w / 2, T.y + T.h / 2), mS(1, 1, c.x, c.y)), op: buAn(c.u, 2) }; }],
  klapp: ['Aufklappen', c => ({ m: mS(Math.max(.01, buOv(c, 'back')), 1, c.x, c.y), op: buAn(c.u, 5) })],
  hoch: ['Hochwachsen', c => ({ m: mS(1, Math.max(.01, buOv(c, 'back')), c.x, c.b.y + c.b.h), op: buAn(c.u, 5) })],
  domino: ['Domino', c => ({ m: mR(-92 * (1 - buOv(c, 'bounce')), c.b.x, c.b.y + c.b.h), op: buAn(c.u, 4) })],
  pendel: ['Herabpendeln', c => { const y = c.b.y - c.Z * .3; return { m: mR(-95 * (1 - c.u) ** 1.6 * Math.cos(c.u * Math.PI * 3.5), c.x, y), op: buAn(c.u, 4) }; }, { ov: .2, d: 1.4 }],
  dreh: ['Hineindrehen', c => { const s = Math.max(.01, c.o); return { m: mul(mR(-200 * (1 - c.o), c.x, c.y), mS(s, s, c.x, c.y)), op: buAn(c.u, 2) }; }],
  roll: ['Hereinrollen', c => ({ m: mul(mT(-c.Z * 5 * (1 - c.o), 0), mR(-540 * (1 - c.o), c.x, c.y)), op: buAn(c.u, 3) })],
  schraeg: ['Schräg hereinrutschen', c => { const w = c.out ? (1 - c.o) * .9 : (1 - c.u) * .9 * Math.cos(c.u * Math.PI * 2); return { m: mul(mT(-c.Z * 3 * (1 - c.o), 0), buSk(w, c.x, c.b.y + c.b.h)), op: buAn(c.u, 3) }; }],
  spir: ['In Spiralen herein', c => { const a = (1 - c.o) * 2.2 * Math.PI + c.i, R = c.Z * 3.5 * (1 - c.o), s = lerp(.2, 1, c.o); return { m: mul(mT(Math.cos(a) * R, Math.sin(a) * R), mul(mR(360 * (1 - c.o), c.x, c.y), mS(s, s, c.x, c.y))), op: buAn(c.u, 2) }; }],
  wirbel: ['Wirbelwind', c => { const T = c.T, x = T.x + T.w / 2, y = T.y + T.h / 2, s = Math.max(.01, c.o); return { m: mul(mR(400 * (1 - c.o), x, y), mS(s, s, x, y)), op: buAn(c.u, 1.5) }; }, { ov: .12, d: 1.4 }],
  flieg: ['Von allen Seiten fliegen', c => { const g = rng(c.i * 7 + 3), a = g() * 2 * Math.PI, e = c.Z * (4 + 5 * g()), s = lerp(.4, 1, c.o); return { m: mul(mT(Math.cos(a) * e * (1 - c.o), Math.sin(a) * e * (1 - c.o)), mul(mR((g() - .5) * 360 * (1 - c.o), c.x, c.y), mS(s, s, c.x, c.y))), op: buAn(c.u) }; }],
  mitte: ['Aus der Mitte heraus', c => { const s = lerp(.1, 1, c.o), T = c.T; return { m: mul(mT((T.x + T.w / 2 - c.x) * (1 - c.o), (T.y + T.h / 2 - c.y) * (1 - c.o)), mS(s, s, c.x, c.y)), op: buAn(c.u) }; }, { ov: .1 }],
  weit: ['Zusammenrücken', c => ({ m: mT((c.x - c.T.x - c.T.w / 2) * 1.2 * (1 - c.o), 0), op: buSm(c.u) }), { ov: 0, d: 1.2 }],
  blatt: ['Wie Blätter herabsegeln', c => { const q = 1 - buSm(c.u), p = c.i * 1.7; return { m: mul(mT(Math.sin(q * 7 + p) * c.Z * .9 * q, -c.Z * 4 * q), mR(Math.sin(q * 6 + p) * 65 * q, c.x, c.y)), op: buAn(c.u) }; }, { ov: .15, d: 1.8 }],
  tausch: ['Durcheinander ordnet sich', c => { const p = c.all[c.mix[c.i]], u = 1 - buSm(c.u); return { m: mT((p.x - c.x) * u, (p.y - c.y) * u - Math.sin(Math.PI * buSm(c.u)) * c.Z * (c.i & 1 ? .8 : -.8)) }; }, { ov: .15, d: 1.3 }],
  wuerfel: ['Durcheinander würfeln', c => c.u >= 1 ? {} : { op: c.u > 0 ? 1 : 0, alt: buH(c.i, c.t * 14) }, { ov: .12, d: 1.2 }],
  farbe: ['Bunt erscheinen', c => { const s = lerp(.5, 1, c.o); return { m: mS(s, s, c.x, c.y), op: buAn(c.u, 2), col: [buHue(c.i / c.n * 330), 1 - buSm(c.u)] }; }, { ov: .2, d: 1.3 }],
  neon: ['Aufflackern wie Neon', c => ({ op: c.u <= 0 ? 0 : c.u >= 1 ? 1 : buH(c.i, c.t * 18) < .15 + c.u * .7 ? 1 : .12 }), { ov: .15, d: 1.2 }],
  stoer: ['Bildstörung', c => c.u >= 1 ? {} : c.u <= 0 ? { op: 0 } : { m: mul(mT((buH(c.i, c.t * 16) - .5) * c.Z * 1.2 * (1 - c.u), (buH(c.i + 50, c.t * 16) - .5) * c.Z * .5 * (1 - c.u)), buSk((buH(c.i + 99, c.t * 16) - .5) * 1.4 * (1 - c.u), c.x, c.y)), op: buH(c.i + 9, c.t * 16) < .25 ? .3 : 1, col: [['#00d5ff', '#ff2a7f', '#ffe600'][Math.floor(buH(c.i + 5, c.t * 16) * 3)], .9 * (1 - c.u)] }, { ov: .1 }]
};
/* Wer der Reihe nach drankommt: ganze Runden, damit am Ende jeder wieder ruhig steht. Antwort 0 bis 1 innerhalb des eigenen Auftritts */
const buRunde = (c, s = 2) => { const C1 = c.D / Math.max(1, Math.round(c.D * c.v / s)), p = c.d % C1 / C1; return clamp((p - c.r * .6) / .4, 0, 1); };
/* Im Kreis: von der Zeile in den Kreis und zurück. w Drehung des ganzen Kreises in Grad, am Anfang und Ende ganze Umdrehungen */
function buKreis(c, w, wob, sway) {
  const e = buSm(clamp(Math.min(c.d, c.D - c.d) / Math.min(1.2, c.D * .25), 0, 1)), T = c.T, x0 = T.x + T.w / 2, y0 = T.y + T.h / 2, g = 360 * c.i / c.n, st = g > 180 ? g - 360 : g, R = c.R * c.gr * (1 + wob), a = (g + w - 90) * D2R, x = x0 + Math.cos(a) * R, y = y0 + Math.sin(a) * R; return { m: mul(mT((x - c.x) * e, (y - c.y) * e), mR(st * e + w + sway * e, c.x, c.y)) };
}
const buWob = (c, s) => Math.sin(2 * Math.PI * c.d * c.v / s + c.i * 2 * Math.PI * Math.max(1, Math.round(c.n / 4)) / c.n) * c.k;
const BUDAU = {
  eigenw: ['Eigene Schwingung', () => ({}), { f: { y: -30, w: 12 } }],
  reigen: ['Rundtanz', c => buKreis(c, 360 * Math.max(1, Math.round(c.D * c.v / 5)) * c.d / c.D, .24 * buWob(c, 1.3), 24 * buWob(c, .9)), { kreis: 1, d: 6 }],
  reigen2: ['Rundtanz hin und her', c => { const N = Math.max(1, Math.round(c.D * c.v / 3)); return buKreis(c, 110 * Math.sin(2 * Math.PI * N * c.d / c.D), .2 * buWob(c, 1.5), 20 * buWob(c, 1)); }, { kreis: 1, d: 6 }],
  welle: ['Welle', c => ({ m: mT(0, -c.Z * .22 * c.k * c.e * Math.sin(2 * Math.PI * c.d * c.v / 1.2 - c.i * .55)) })],
  schlange: ['Schlange', c => { const p = 2 * Math.PI * c.d * c.v / 1.8 - c.i * .6; return { m: mul(mT(0, -c.Z * .4 * c.k * c.e * Math.sin(p)), mR(22 * c.k * c.e * Math.cos(p), c.x, c.y)) }; }],
  hops: ['Der Reihe nach hüpfen', c => { const w = buRunde(c), h = Math.sin(Math.PI * w); return { m: mT(0, -c.Z * .7 * c.k * h) }; }],
  laola: ['Größe läuft durch', c => { const s = 1 + .5 * c.k * Math.sin(Math.PI * buRunde(c)) ** 2; return { m: mS(s, s, c.x, c.b.y + c.b.h) }; }],
  drehl: ['Der Reihe nach drehen', c => ({ m: mR(360 * buSm(buRunde(c, 2.5)), c.x, c.y) })],
  klappl: ['Der Reihe nach umklappen', c => ({ m: mS(Math.max(.02, Math.abs(Math.cos(Math.PI * buSm(buRunde(c, 2.5))))), 1, c.x, c.y) })],
  kringel: ['Kleine Kreise', c => { const p = 2 * Math.PI * c.d * c.v / 1.6 - c.i * .7, R = c.Z * .2 * c.k * c.e; return { m: mT(Math.cos(p) * R, Math.sin(p) * R) }; }],
  schunkel: ['Schunkeln', c => ({ m: mR(14 * c.k * c.e * Math.sin(2 * Math.PI * c.d * c.v / 1.4 - c.i * .35), c.x, c.b.y + c.b.h) })],
  faden: ['An Fäden pendeln', c => ({ m: mR(16 * c.k * c.e * Math.sin(2 * Math.PI * c.d * c.v / 1.9 + c.i * 1.9), c.x, c.b.y - c.Z * .8) })],
  schwebl: ['Durcheinander schweben', c => { const g = rng(c.i * 7 + 3), a = g() * 6.3, b = g() * 6.3, w = 2 * Math.PI * c.d * c.v, q = c.Z * .16 * c.k * c.e; return { m: mul(mT(Math.sin(w / 2.7 + a) * q, Math.sin(w / 2.1 + b) * q * 1.3), mR(Math.sin(w / 3.1 + b) * 9 * c.k * c.e, c.x, c.y)) }; }],
  zitter: ['Zittern', c => { const s = c.d * c.v * 18, q = c.Z * .07 * c.k * c.e; return { m: mul(mT((buH(c.i, s) - .5) * 2 * q, (buH(c.i + 40, s) - .5) * 2 * q), mR((buH(c.i + 80, s) - .5) * 12 * c.k * c.e, c.x, c.y)) }; }],
  atmen: ['Atmen', c => { const p = Math.sin(Math.PI * Math.max(1, Math.round(c.D * c.v / 2.5)) * c.d / c.D) ** 2 * c.k; return { m: mT((c.x - c.T.x - c.T.w / 2) * .22 * p, 0) }; }],
  gelee: ['Wackelpudding', c => { const p = .16 * c.k * c.e * Math.sin(2 * Math.PI * c.d * c.v / .9 - c.i * .8); return { m: mS(1 + p, Math.max(.05, 1 - p), c.x, c.b.y + c.b.h) }; }],
  regen: ['Regenbogen', c => ({ col: [buHue(c.i / c.n * 360 - c.d * c.v * 120), clamp(c.e * c.k, 0, 1)] })],
  licht: ['Lichtschein läuft durch', c => { const h = Math.sin(Math.PI * buRunde(c)); return { col: ['#ffd84a', clamp(h * c.k, 0, 1)], m: mS(1 + .08 * h, 1 + .08 * h, c.x, c.y) }; }],
  flacker: ['Defekte Leuchtreklame', c => ({ op: 1 - .85 * clamp(c.k, 0, 1) * c.e * (buH(c.i, c.d * c.v * 2) < .3 && buH(c.i + 60, c.d * c.v * 16) < .55 ? 1 : 0) })],
  stoerl: ['Störungen', c => { const an = buH(1, c.d * c.v * 3) < .35 ? c.e * c.k : 0; if (!an) return {}; const s = c.d * c.v * 18; return { m: mul(mT((buH(c.i, s) - .5) * c.Z * .5 * an, (buH(c.i + 50, s) - .5) * c.Z * .15 * an), buSk((buH(c.i + 99, s) - .5) * .7 * an, c.x, c.y)), col: [buH(c.i + 5, s) < .5 ? '#00d5ff' : '#ff2a7f', clamp(an * .7, 0, 1)] }; }]
};
/* Beim Hinausgehen läuft dieselbe Art rückwärts und heißt anders */
const BUAUS = { ruhig: 'Ruhiges Ausblenden', tipp: 'Weglöschen', ein: 'Sanft ausblenden', auf: 'Nach unten abtauchen', ab: 'Nach oben weggleiten', li: 'Nach links weggleiten', re: 'Nach rechts weggleiten', steig: 'In die Zeile versinken', wisch: 'Wegwischen', zeichn: 'Linien verschwinden', scharf: 'Verschwimmen', fall: 'Nach oben wegziehen', tropf: 'Hinunterfallen', huepf: 'Davonhüpfen', pop: 'Wegschrumpfen', gummi: 'Flach drücken', nah: 'Auf dich zukommen', fern: 'In die Ferne verschwinden', klapp: 'Zuklappen', hoch: 'Zusammensinken', domino: 'Umfallen wie Domino', pendel: 'Wegpendeln', dreh: 'Hinausdrehen', roll: 'Davonrollen', schraeg: 'Schräg hinausrutschen', spir: 'In Spiralen hinaus', wirbel: 'Vom Wirbelwind verschluckt', flieg: 'In alle Richtungen fliegen', mitte: 'In die Mitte zusammenziehen', weit: 'Auseinanderziehen', blatt: 'Wie Blätter davonwehen', tausch: 'Durcheinander geraten', farbe: 'Bunt verschwinden', neon: 'Ausflackern' };
const BUART = Object.fromEntries([...Object.entries(BUEIN), ...Object.entries(BUDAU)].map(([k, v]) => [k, v[0]]));
const BUWER = { b: 'Jeder Buchstabe', w: 'Ganze Wörter', z: 'Ganze Zeilen', g: 'Ganzes Objekt' }, BUFOLG = { vor: 'Von vorn', rueck: 'Von hinten', mitte: 'Von der Mitte aus', rand: 'Von außen nach innen', zufall: 'Zufällig', alle: 'Alle zugleich' };
/* Angaben aus Dateien prüfen */
/* Fein einstellen: zusätzliche Verschiebung, Drehung, Größe, Farbe am Anfang (herein), am Ende (hinaus) oder am höchsten Punkt (dauernd). [Name, Vorgabe, von, bis, Schritt] */
const EFFEIN = { x: ['Waagerecht verschoben %', 0, -600, 600, 10], y: ['Senkrecht verschoben %', 0, -600, 600, 10], bo: ['Bogen in der Bahn %', 0, -400, 400, 10], w: ['Drehung °', 0, -720, 720, 5], sx: ['Breite %', 100, 0, 500, 5], sy: ['Höhe %', 100, 0, 500, 5], sk: ['Neigung %', 0, -200, 200, 5], al: ['Deckkraft %', 100, 0, 100, 5], bl: ['Unschärfe %', 0, 0, 100, 5], cf: ['Farbe beigemischt %', 0, 0, 100, 5], c: ['Farbe', '#ff2a7f'], e: ['Übergang', 'out'], ph: ['Versatz je Teil °', 40, 0, 180, 5], wf: ['Schwingung', 'sin'] };
const EFWF = { sin: ['Weich', p => Math.sin(p)], drei: ['Gleichmäßig', p => Math.asin(Math.sin(p)) * 2 / Math.PI], halt: ['Springend', p => Math.sin(p) >= 0 ? 1 : -1], huepf: ['Hüpfend', p => Math.abs(Math.sin(p / 2)) * 2 - 1] };
const efFull = f => Object.fromEntries(Object.entries(EFFEIN).map(([k, d]) => [k, f?.[k] ?? d[1]])), efLean = f => { const r = {}; for (const k in EFFEIN) if (f?.[k] !== undefined && f[k] !== EFFEIN[k][1]) r[k] = f[k]; return Object.keys(r).length ? r : null; };
function efPruef(f, num) { if (!f || typeof f !== 'object') return null; const r = {}; for (const [k, d] of Object.entries(EFFEIN)) { if (d.length > 2) { if (typeof f[k] === 'number') r[k] = num(f[k], d[2], d[3]); } else if (k === 'e' && Array.isArray(f.e)) { const e = anEOk(f.e); if (Array.isArray(e)) r.e = e; } else if (k === 'c' ? anHex(f.c) : Object.hasOwn(k === 'e' ? ANEASE : EFWF, f[k] || '')) r[k] = f[k]; } return efLean(r); }
/* q Anteil: 1 ganz verändert, 0 an seinem Platz, bei Schwingungen auch -1 */
const efM = (f, q, x, y, u) => mul(mT(f.x / 100 * u * q, f.y / 100 * u * q), mul(mR(f.w * q, x, y), mul(buSk(-f.sk / 100 * q, x, y), mS(Math.max(.01, 1 + (f.sx / 100 - 1) * q), Math.max(.01, 1 + (f.sy / 100 - 1) * q), x, y))));
function buFein(f, c, q, op = Math.abs(q)) { const u = Math.hypot(f.x, f.y), b = f.bo ? Math.sin(Math.PI * clamp(q, 0, 1)) * f.bo / 100 * c.Z : 0, m = efM(f, q, c.x, c.y, c.Z); return { m: b ? mul(mT(...(u ? [-f.y / u * b, f.x / u * b] : [0, -b])), m) : m, op: lerp(1, f.al / 100, clamp(op, 0, 1)), col: f.cf ? [f.c, f.cf / 100 * clamp(op, 0, 1)] : undefined, blur: f.bl / 100 * c.Z * clamp(op, 0, 1) }; }
const buSpan = (b, num, key) => { const T1 = key === 'tw' ? BUDAU : BUEIN, r = { a: num(b.a, 0, 600), b: num(b.b, 0, 600), art: Object.hasOwn(T1, b.art) ? b.art : key === 'tw' ? 'welle' : 'ein' }; if (b.e === 'w' || b.e === 'z' || b.e === 'g') r.e = b.e; if (r.e === 'g' && Array.isArray(b.gr?.B) && b.gr.B.length && b.gr.B.length <= 2000 && b.gr.B.every(q => Array.isArray(q) && q.length === 4)) r.gr = { i: Math.round(num(b.gr.i, 0, b.gr.B.length - 1)), B: b.gr.B.map(q => q.map((v, j) => num(v, j < 2 ? -1e5 : 0, 1e5))) }; if (b.o !== 'vor' && Object.hasOwn(BUFOLG, b.o || '')) r.o = b.o; for (const k of ['v', 'k', 'g']) if (typeof b[k] === 'number' && b[k] !== 100) r[k] = num(b[k], 5, 1000); if (typeof b.l === 'number') r.l = num(b.l, 0, 100); const f = efPruef(b.f, num); if (f) r.f = f; return r; };
