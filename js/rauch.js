'use strict';
/* Rauch, Dampf, Nebel, Wolken, Regen, Schnee und Feuer für das Fenster „Fließende Farben“ (js/fluessig.js). Gerechnet wird in lib/fluid.js.
   Art: [Name, Grund, natürliche Farben, Richtung in Grad (0 oben, 90 rechts), Verblassen, Wirbel, Werte]
     Werte: q Quellen [x, y, Größe], em Dichte je Schritt, st Streuung der Quelle, warm Wärme, buoy Auftrieb, wind Zug, turb Unruhe, cool Abkühlung, stoss Anschub,
     field [Art, Nachwachsen], kind, dens, shade, dark Schattenfarbe, sky heller Horizont, drop 1 Regen 2 Schnee, deckt Himmel statt durchsichtig
   Rezept zusätzlich: ev [Schritt, 'w', Richtung, Tempo, Menge] und [Schritt, 'q', [[x, y, Größe], …]] */
const FLGAS = {
  wasser: ['Wasser', '#eaf4fa', ['#8fd6ee', '#0b5f9e'], 180, 0, 34, { liq: 1, wet: 1, q: [[.5, .06, 30]], shade: 1 }],
  fluss: ['Fluss von oben', '#d9c9a0', ['#7fd0cf', '#0c4a63'], 90, 12, 14, { bach: 1, wet: 1, shade: 1 }],
  rauch: ['Rauch', '#14161b', ['#eceef2', '#b9c0cb'], 0, 4, 16, { q: [[.5, .93, 9]], em: .6, st: .2, warm: .4, buoy: 190, wind: 12, turb: 12, stoss: 6, kind: 0, dens: 1.7, shade: .7, dark: [.42, .45, .52] }],
  dampf: ['Wasserdampf', '#23303a', ['#ffffff', '#e6eef4'], 0, 28, 10, { q: [[.5, .95, 38]], em: .3, st: .9, warm: .16, buoy: 170, soft: .1, wind: 10, turb: 26, stoss: 4, kind: 0, dens: 1.3, shade: .35, dark: [.7, .76, .82] }],
  dunst: ['Dunst', '#5f7d92', ['#f2f5f6', '#d5dee3'], 90, 0, 3, { field: [0, .5], wind: 5, turb: 5, kind: 0, dens: .7, shade: .12, dark: [.8, .85, .9], sky: .5 }],
  nebel: ['Nebel', '#3c4a55', ['#eef1f3', '#c6d0d7'], 90, 0, 4, { field: [1, .5], wind: 9, turb: 8, kind: 0, dens: .85, shade: .4, dark: [.62, .68, .75], sky: .35 }],
  wolken: ['Wolken', '#2f78c4', ['#ffffff', '#f4f6fa'], 90, 0, 2, { field: [2, .8], wind: 7, turb: 5, kind: 1, dens: 1.5, shade: 1, dark: [.5, .57, .69], sky: .75, deckt: 1 }],
  quell: ['Quellwolke', '#3f86cc', ['#ffffff', '#f6f8fb'], 0, 2, 14, { q: [[.36, .95, 60], [.62, .95, 72]], em: .6, st: 1.2, warm: .12, buoy: 85, soft: .12, wind: 3, turb: 16, stoss: 2, kind: 1, dens: 1.8, shade: 1, dark: [.56, .63, .75], sky: .75 }],
  regen: ['Regen', '#39444e', ['#dbe5ec', '#8f9ca6'], 190, 0, 3, { field: [1, .5], fm: .45, wind: 8, turb: 8, kind: 0, dens: .45, shade: .3, dark: [.6, .66, .73], sky: .4, drop: 1 }],
  schnee: ['Schnee', '#33475f', ['#ffffff', '#c3d1e0'], 195, 0, 3, { field: [0, .5], fm: .3, wind: 4, turb: 8, kind: 0, dens: .4, shade: .1, dark: [.7, .78, .88], sky: .4, drop: 2 }],
  feuer: ['Feuer', '#0b0706', ['#7a0f02', '#d93a00', '#ff8a12', '#ffc53d', '#fff3b8'], 0, 6, 14, { q: [[.5, .95, 52]], em: .7, st: 1.3, warm: .3, buoy: 260, wind: 14, turb: 42, stoss: 8, cool: 2.3, soft: .14, kind: 2, dens: .85, shade: 0, dark: [1, 1, 1] }]
};
for (const [k, g] of Object.entries(FLGAS)) FLLOOK[k] = [g[0], 3, g[1], g[4]];
/* Größe des Pinsels als Radius der Glocke */
const fluRad = r => .00012 + (r / 100) ** 2 * .02, fluDir = d => [Math.sin(d * Math.PI / 180), Math.cos(d * Math.PI / 180)];
/* Ein Zeitschritt: Wärme steigt in die Richtung, Wind trägt, Nebel und Wolken wachsen nach */
function gasSet(R) { const g = FLGAS[R.rz.look]; R.g = g[6]; R.fr = 0; R.w = [g[3], 1, 1]; R.q = R.g.q || []; R.off = [0, 0]; R.evo = 0; R.sd = (R.rz.seed || 1) % 997 / 10; R.pal = R.rz.cols.slice(0, 6).flatMap(fluRgb); while (R.pal.length < 18) R.pal.push(...R.pal.slice(-3)); R.np = Math.min(6, R.rz.cols.length); }
function gasOne(R) {
  if (R.g.liq) return nassOne(R); if (R.g.bach) return bachOne(R);
  const E = R.rz.ev, g = R.g, S = R.sim; while (R.i < E.length && E[R.i][0] <= R.n) { const e = E[R.i++]; if (e[1] === 'p') R.p = e.slice(2); else if (e[1] === 'w') R.w = e.slice(2); else if (e[1] === 'q') R.q = e[2]; else S.puff(e[1], e[2], e[3], e[4], fluCol(R.rz, e[5]), e[6], e[7] * .16, g.warm ? e[7] * .06 : 0); }
  const [deg, tempo, menge] = R.w, dir = fluDir(deg), t = R.n / 60, r = rng((R.rz.seed || 1) * 7 + R.n * 131), an = R.n < R.rz.n || R.ru;
  if (an) for (const [i, q] of R.q.entries()) { const w = r() * 6.283, l = Math.sqrt(r()), s = Math.sqrt(fluRad(q[2])) * (g.st || 0), k = Math.min(1, R.rz.ar), h = Math.max(1, R.rz.ar), z = .65 + .35 * Math.sin(t * 2.3 + i * 2) * Math.sin(t * 1.1 + i), fl = g.stoss * tempo * z; S.puff(q[0] + Math.cos(w) * l * s / R.rz.ar * k, q[1] + Math.sin(w) * l * s * .5 * k, dir[0] * fl, -dir[1] * fl, fluCol(R.rz, (Math.floor(R.n / 45) * .618034 + i * .37) % 1), fluRad(q[2]) * (.55 + .5 * r()), g.em * menge * z, g.warm * Math.min(1.5, .5 + menge / 2) * z); }
  const wind = [dir[0] * g.wind * tempo, dir[1] * g.wind * tempo], drop = g.drop ? [wind[0], 0] : wind;
  S.gasStep({ curl: R.p[0], diss: R.p[1], vdiss: .7, hdiss: .55, cool: g.cool || 0, buoy: g.buoy ? g.buoy * tempo * tempo : 0, turb: g.turb * (.3 + R.p[0] / 22) * (.4 + .6 * tempo), dir, soft: g.soft ?? (g.field ? .3 : .07), wind: drop, time: t, seed: R.sd });
  R.off[0] += drop[0] / 60 / 128; R.off[1] += drop[1] / 60 / 128; R.evo += (.012 + .0022 * R.p[0]) * tempo / 60; R.n++;
  if (g.field && ((R.n - 1) % 6 === 0)) S.grow({ kind: g.field[0], cover: menge * (g.fm || 1), off: [...R.off], evo: R.evo, seed: R.sd % 9, rate: R.n === 1 ? 1 : g.field[1] / 10, pal: R.pal, np: R.np });
}
/* Wasser: Quellen gießen in die eingestellte Richtung, die Schwerkraft zieht immer nach unten. Größe der Quelle = Breite des Strahls */
function nassOne(R) {
  const E = R.rz.ev, S = R.sim.S, G = R.sim.G, r = rng((R.rz.seed || 1) * 7 + R.n * 131); while (R.i < E.length && E[R.i][0] <= R.n) { const e = E[R.i++]; if (e[1] === 'p') R.p = e.slice(2); else if (e[1] === 'w') R.w = e.slice(2); else if (e[1] === 'q') R.q = e[2]; else { const X = e[1] * S.W, Y = e[2] * S.H, rr = Math.sqrt(e[6]) * G * 1.25, vx = e[3] * .7, vy = e[4] * .7; S.push(X, Y, vx, vy, rr * 1.8); for (let k = Math.round(e[7] * rr * 2.2); k > 0; k--) { const w = Math.sqrt(r()) * rr; let a = r() * 2 - 1, b = r() * 2 - 1; const l = Math.sqrt(a * a + b * b) || 1; S.add(X + a / l * w, Y + b / l * w, vx, vy, r(), 0); } } }
  const [deg, tempo, menge] = R.w, d = fluDir(deg).map(v => Math.round(v * 1e6) / 1e6), an = R.n < R.rz.n || R.ru, v0 = 95 * tempo;
  S.step({ g: 560, flip: .9 + Math.min(.09, R.p[0] * .0016), foam: 1, emit: dt => { if (!an) return; for (const q of R.q) { const b = q[2] / 100 * G * .22, X = q[0] * S.W, Y = q[1] * S.H; R.fr += 2 * b * Math.max(25, v0) * dt * 4 * menge; for (; R.fr >= 1; R.fr--) { const k = (r() * 2 - 1) * b, l = r() * Math.max(25, v0) * dt; S.add(X + d[1] * k + d[0] * l, Y + d[0] * k - d[1] * l, d[0] * v0 * (.96 + .08 * r()), -d[1] * v0 * (.96 + .08 * r()), r(), .02); } } } }); R.n++;
}
/* Fluss von oben: gleichmäßige Strömung, die Maus schiebt das Wasser und wirft Wellen auf */
function bachOne(R) {
  const E = R.rz.ev, S = R.sim; while (R.i < E.length && E[R.i][0] <= R.n) { const e = E[R.i++]; if (e[1] === 'p') R.p = e.slice(2); else if (e[1] === 'w') R.w = e.slice(2); else if (e[1] !== 'q') { S.puff(e[1], e[2], e[3], e[4], [1, 1, 1], e[6], e[7] * .1, 0); S.ring(e[1], e[2], Math.max(.0006, e[6] * .5), (e[7] ? .16 : .07) * Math.min(1, .3 + Math.hypot(e[3], e[4]) / 60)); } }
  const [deg, tempo, menge] = R.w, d = fluDir(deg), t = R.n / 60; S.flussStep({ curl: R.p[0] * .6, diss: .25 + R.p[1], turb: 10 + R.p[0] * 1.4, flow: [d[0] * 34 * tempo, d[1] * 34 * tempo], time: t, seed: R.sd % 9, foam: menge, rough: .5 + R.p[0] / 28, pal: R.pal }); R.n++;
}
/* Umriss der Hindernisse als Text: Breite, Höhe, dann Längen abwechselnd frei und fest */
const maskTxt = (d, w, h) => { const L = []; let v = 0, k = 0; for (let i = 0; i < d.length; i++) if (d[i] === v) k++; else { L.push(k); v ^= 1; k = 1; } L.push(k); return [w, h, ...L].map(n => n.toString(36)).join(' '); }, maskAus = s => { if (!s) return null; const [w, h, ...L] = s.split(' ').map(n => parseInt(n, 36)), d = new Uint8Array(w * h); let i = 0, v = 0; for (const k of L) { if (v) d.fill(1, i, i + k); i += k; v ^= 1; } return { w, h, d }; };
/* Schwaden sind weich, weniger Punkte sieht man nicht. Wolken haben feine Ränder und bleiben voll */
const gasFein = g => !g || g.kind === 1 ? 1 : g.bach ? .5 : .67;
const gasSim = (rz, res) => FLGAS[rz.look]?.[6].liq ? WASSERLIB.make({ ar: rz.ar, res, mask: maskAus(rz.mask), tub: rz.tub !== false }) : FLUIDLIB.make({ ar: rz.ar, res, gas: !!FLGAS[rz.look], fein: gasFein(FLGAS[rz.look]?.[6]), mask: maskAus(rz.mask) });
const gasShot = (R, w, h) => { const g = R.g, d = fluDir(R.w[0]); if (g.liq) return R.sim.draw(w, h, { back: fluRgb(R.rz.bg), hell: fluRgb(R.rz.cols[0]), tief: fluRgb(R.rz.cols[R.rz.cols.length - 1]), clear: R.rz.clear, shade: R.rz.shade ?? 1 }); if (g.bach) return R.sim.flussDraw(w, h, { shade: R.rz.shade ?? 1, clear: R.rz.clear ? 1 : 0, back: fluRgb(R.rz.bg), time: R.n / 60 + 40, seed: R.sd % 9, pal: R.pal.slice(0, 3 * R.np) .concat(R.pal.slice(3 * R.np - 3, 3 * R.np), R.pal.slice(3 * R.np - 3, 3 * R.np), R.pal.slice(3 * R.np - 3, 3 * R.np), R.pal.slice(3 * R.np - 3, 3 * R.np)).slice(0, 18) }); return R.sim.gasDraw(w, h, { kind: g.kind, dens: g.dens, shade: g.shade * (R.rz.shade ?? 1), dark: g.dark, sky: g.sky || 0, drop: g.drop || 0, amt: R.w[2], fall: d.map(v => v * Math.max(.15, R.w[1])), time: R.n / 60, seed: R.sd % 9, back: fluRgb(R.rz.bg), clear: R.rz.clear ? 1 : 0, pal: R.pal }); };

/* ---------- Bedienung im Fenster ---------- */
const GASMAUS = { gib: 'Rühren und dazugeben', wind: 'Nur verwehen', quelle: 'Quelle setzen' };
const gasBar = `<div id="fl_gas" hidden><div class="fgm" role="group" aria-label="Was die Maus macht">${Object.entries(GASMAUS).map(([k, v]) => `<button type="button" data-gm="${k}">${v}</button>`).join('')}</div><div class="fgr">${[['dir', 'Richtung', 0, 359], ['v', 'Tempo', 0, 300], ['m', 'Menge', 0, 300]].map(([k, l, a, b]) => `<div><label for="flv_${k}">${l}${k === 'dir' ? ' <svg id="fl_pf" viewBox="-10 -10 20 20" aria-hidden="true"><path d="M0 8V-7M-5 -2L0 -7L5 -2"/></svg>' : ''}</label><div class="rg"><input type="range" id="flv_${k}" data-v="${k}" min="${a}" max="${b}"><output data-roh></output></div></div>`).join('')}</div></div>`;
/* Was unter dem durchsichtigen Rauch liegt, damit die Quelle an die Kerze passt */
async function gasUnter(b, ar, weg) {
  const h = b.h, w = h * ar, q = { x: b.x + (b.w - w) / 2, y: b.y, w, h }, k = Math.min(1320 / w, 1000 / h), W = Math.max(1, Math.round(w * k)), H = Math.max(1, Math.round(h * k)), D = { ...doc, layers: doc.layers.map(l => ({ ...l, items: l.items.filter(i => !weg.has(i.id)) })) };
  await exportFonts(); return (await svgCanvas(anWith(D, () => svgDoc(q, { bg: '#ffffff', px: [W, H] })), W, H, '#ffffff')).toDataURL('image/jpeg', .85);
}

/* Was das Wasser aufhält: bei einer gefüllten Form alles außerhalb, auf der Seite die gezeichneten Dinge (nicht der Hintergrund) */
async function gasMaske(T, b, ar, weg) {
  const h = b.h, w = h * ar, q = { x: b.x + (b.w - w) / 2, y: b.y, w, h }, k = 216 / Math.min(w, h), W = Math.max(2, Math.round(w * k)), H = Math.max(2, Math.round(h * k)); let c;
  if (T) { c = cvs(W, H, true); c.g.setTransform(W / w, 0, 0, H / h, -q.x * W / w, -q.y * H / h); c.g.fill(new Path2D(toD(geo(T).map(s => ({ ...s, closed: true })))), T.type === 'text' ? 'nonzero' : 'evenodd'); }
  else { const gross = i => { const z = bounds(i); return !z || Math.max(0, Math.min(z.x + z.w, q.x + w) - Math.max(z.x, q.x)) * Math.max(0, Math.min(z.y + z.h, q.y + h) - Math.max(z.y, q.y)) > .85 * w * h; }, D = { ...doc, layers: doc.layers.map(l => ({ ...l, items: l.items.filter(i => !weg.has(i.id) && !gross(i)) })) }; if (!D.layers.some(l => l.items.length)) return null; await exportFonts(); c = await svgCanvas(anWith(D, () => svgDoc(q, { px: [W, H] })), W, H); }
  const d = c.getContext('2d').getImageData(0, 0, W, H).data, m = new Uint8Array(W * H); let n = 0; for (let i = 0; i < m.length; i++) if (m[i] = (d[i * 4 + 3] > 127) !== !!T ? 1 : 0) n++; return n ? maskTxt(m, W, H) : null;
}
/* Freie Stelle für die erste Quelle: oben in der Mitte der Form */
function maskQuelle(s) { const m = maskAus(s); if (!m) return null; for (let y = 2; y < m.h; y++) for (let k = 0; k < m.w / 2 - 6; k++) for (const x of [(m.w >> 1) + k, (m.w >> 1) - k]) { let ok = true; for (const [a, b] of [[0, 0], [-5, 5], [5, 5], [0, 9]]) if (y + b >= m.h || m.d[(y + b) * m.w + x + a]) ok = false; if (ok) return [+(x / m.w).toFixed(4), +((y + 5) / m.h).toFixed(4)]; } return null; }
