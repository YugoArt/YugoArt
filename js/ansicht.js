'use strict';
/* Ansicht drehen und spiegeln, zählen, Notizen anheften */

/* ---------- Ansicht drehen ---------- */
/* Gedreht wird nur das Element #rot. Alle Werkzeuge rechnen weiter in ungedrehten Bildschirmpunkten (sx, sy), vrEin und vrAus rechnen um */
const vrOn = () => !!(view.rot || view.mir), vrCS = () => { const w = (view.rot || 0) * D2R; return [Math.cos(w), Math.sin(w), view.mir ? -1 : 1]; };
const vrDelta = (x, y) => { if (!vrOn()) return [x, y]; const [c, s, m] = vrCS(); return [(x * c + y * s) * m, y * c - x * s]; };
const vrEin = (x, y) => { if (!vrOn()) return [x, y]; const [a, b] = vrDelta(x - sz.w / 2, y - sz.h / 2); return [a + sz.w / 2, b + sz.h / 2]; };
const vrAus = (x, y, l = 0, t = 0) => { if (!vrOn()) return [x + l, y + t]; const [c, s, m] = vrCS(), a = (x - sz.w / 2) * m, b = y - sz.h / 2; return [a * c - b * s + sz.w / 2 + l, a * s + b * c + sz.h / 2 + t]; };
const vrRand = () => vrOn() ? Math.ceil((Math.hypot(sz.w, sz.h) - Math.min(sz.w, sz.h)) / 2) : 0;
const vrMass = b => { if (!vrOn()) return b; const [c, s] = vrCS(); return { w: Math.abs(b.w * c) + Math.abs(b.h * s), h: Math.abs(b.w * s) + Math.abs(b.h * c) }; };
const vrTed = b => { if (!vrOn()) return toS(b.x, b.y + b.h); const L = [[0, 0], [1, 0], [0, 1], [1, 1]].map(([u, v]) => { const p = toS(b.x + b.w * u, b.y + b.h * v); return vrAus(p.x, p.y); }); return { x: Math.min(...L.map(p => p[0])), y: Math.max(...L.map(p => p[1])) }; };
let vrAlt = '';
function vrSetz() { const t = vrOn() ? `rotate(${view.rot || 0}deg)${view.mir ? ' scaleX(-1)' : ''}` : ''; if (t === vrAlt) return; vrAlt = t; rotEl.style.transform = t; rotEl.classList.toggle('vr', !!t); ui.opt.vrA = Math.round(view.rot || 0); const i = $('#o_vrA'); if (i && document.activeElement !== i) i.value = ui.opt.vrA; }
const vrDreh = a => { a = ((+a || 0) + 180) % 360; view.rot = +((a < 0 ? a + 360 : a) - 180).toFixed(2); if (view.rot === -180) view.rot = 180; redraw(); };
Object.assign(ui.opt, { vrA: 0, zgA: 0, zgC: '#d6127e' });
T.drehan = { n: 'Ansicht drehen', key: '', opts: 'form', tip: 'Dreht nur die Ansicht wie ein Blatt Papier, nicht die Zeichnung. Umschalt dreht in Schritten von 15°, Doppelklick stellt gerade.',
  bar: n => n('Winkel °', 'vrA', -180, 180) + `<button data-bm="vrL">↺ 15°</button><button data-bm="vrR">↻ 15°</button><button data-bm="vrM">Spiegeln</button><button data-bm="vr0">Gerade stellen</button>`,
  w(e) { const [x, y] = vrAus(e.sx, e.sy); return Math.atan2(y - sz.h / 2, x - sz.w / 2) / D2R; }, down(e) { D = { a: this.w(e), r: view.rot || 0 }; }, drag(e) { let a = D.r + this.w(e) - D.a; if (e.sh) a = Math.round(a / 15) * 15; vrDreh(a); hint = nf(Math.round(view.rot)) + '°'; }, up() { D = null; }, dbl() { vrNull(); },
  overlay: () => D ? `<circle cx="${sz.w / 2}" cy="${sz.h / 2}" r="46" class="rub"/><path d="M${sz.w / 2} ${sz.h / 2 + 46}V${sz.h / 2 - 62}" class="rub"/>` : '' };
const vrNull = () => { view.rot = 0; view.mir = false; redraw(); };
Object.assign(BMCMD, { vrL: () => vrDreh((view.rot || 0) - 15), vrR: () => vrDreh((view.rot || 0) + 15), vrM: () => { view.mir = !view.mir; redraw(); }, vr0: vrNull });
const VRMENU = () => [['Ansicht nach links drehen', '', () => BMCMD.vrL()], ['Ansicht nach rechts drehen', '', () => BMCMD.vrR()], ['Ansicht spiegeln', '', () => BMCMD.vrM(), () => !!view.mir], ['Ansicht gerade stellen', '', () => vrNull()], sep, ['Zählungen und Notizen zeigen', '', () => { ui.awAus = !ui.awAus; redraw(); }, () => !ui.awAus], sep];

/* ---------- Zählen ---------- */
/* doc.cnt: [{ n: Name, c: Farbe, p: [x, y, x, y …] }] */
const ZGF = ['#d6127e', '#1f7ae0', '#0a8a4a', '#e07b00', '#7a3fd1', '#c02020'], zgL = () => doc.cnt ||= [], zgI = () => clamp(+ui.opt.zgA || 0, 0, Math.max(0, (doc.cnt?.length || 1) - 1));
const zgNeu = () => { const L = zgL(), n = L.length; L.push({ n: spT('Zählung') + ' ' + (n + 1), c: ZGF[n % ZGF.length], p: [] }); ui.opt.zgA = n; };
const zgTreff = e => { const L = doc.cnt || []; for (let g = L.length - 1; g >= 0; g--) for (let i = L[g].p.length - 2; i >= 0; i -= 2) { const s = toS(L[g].p[i], L[g].p[i + 1]); if (Math.hypot(s.x - e.sx, s.y - e.sy) < 11) return { g, i }; } return null; };
T.zahl = { n: 'Zählen', key: '', opts: 'form', tip: 'Jeder Klick setzt eine Nummer. Ziehen verschiebt sie, Alt und Klick nimmt sie weg. Die Nummern werden nicht mitgedruckt.',
  bar: (n, s) => (doc.cnt?.length ? s('Zählung', 'zgA', Object.fromEntries(doc.cnt.map((q, i) => [i, `${q.n} (${q.p.length / 2})`]))) + `<button data-bm="zgNam">Umbenennen …</button>` : '') + `<button data-bm="zgPlus">Neue Zählung</button>` + (doc.cnt?.length ? `<button data-bm="zgWeg">Zählung löschen</button><button data-bm="zgTab">Als Tabelle sichern</button><button data-bm="zgText">In die Zeichnung setzen</button>` : ''),
  down(e) { ui.awAus = false; const h = zgTreff(e); if (h && e.alt) { doc.cnt[h.g].p.splice(h.i, 2); D = { weg: 1 }; return redraw(); } if (e.alt) return; if (h) { D = h; ui.opt.zgA = h.g; return; } if (!doc.cnt?.length) zgNeu(); const g = zgI(), p = doc.cnt[g].p; p.push(+e.p.x.toFixed(2), +e.p.y.toFixed(2)); D = { g, i: p.length - 2 }; redraw(); },
  drag(e) { if (!D || D.weg) return; const p = doc.cnt[D.g].p; p[D.i] = +e.p.x.toFixed(2); p[D.i + 1] = +e.p.y.toFixed(2); redraw(); }, up() { D = null; commit(); }, move(e) { const q = doc.cnt?.[zgI()]; if (q) hint = spT('Gezählt') + ': ' + q.p.length / 2; } };
const zgSum = () => (doc.cnt || []).filter(q => q.p.length);
Object.assign(BMCMD, {
  zgPlus: () => { zgNeu(); commit(); }, zgWeg: () => { const L = doc.cnt; if (!L) return; L.splice(zgI(), 1); ui.opt.zgA = 0; if (!L.length) delete doc.cnt; commit(); },
  zgNam: async () => { const q = doc.cnt?.[zgI()], v = q && await form('Zählung', [['n', 'Name', 'text', q.n], ['c', 'Farbe', 'color', q.c]]), z = v && doc.cnt?.[zgI()]; if (!z) return; z.n = v.n.trim() || z.n; z.c = v.c; commit(); },
  zgTab: () => { const L = zgSum(); if (!L.length) return toast('Es ist noch nichts gezählt'); const u = UNITS[doc.unit], g = page(), f = v => '"' + String(v).replace(/"/g, '""') + '"', R = [['Zählung', 'Nummer', `X (${doc.unit})`, `Y (${doc.unit})`].map(t => f(spT(t)))]; for (const q of L) for (let i = 0; i < q.p.length; i += 2) R.push([f(q.n), i / 2 + 1, nf((q.p[i] - g.x) / u), nf((q.p[i + 1] - g.y) / u)]); saveBlob(fname(doc.name) + '-' + spT('Zählung') + '.csv', new Blob(['\ufeff' + R.map(r => r.join(';')).join('\r\n')], { type: 'text/csv' })); },
  zgText: () => { const L = zgSum(); if (!L.length) return toast('Es ist noch nichts gezählt'); const k = 1 / view.z, I = []; for (const q of L) { const G = []; for (let i = 0; i < q.p.length; i += 2) { const t = String(i / 2 + 1), r = 9 * k; G.push(mk('ellipse', { w: 2 * r, h: 2 * r, m: mT(q.p[i] - r, q.p[i + 1] - r) }, [solid(q.c)])); const x = mk('text', { text: t, font: 'Inter', style: 'Bold', size: 10 * k, lead: 1.2, track: 0, align: 'l', hs: 100, m: mT(0, 0) }, [solid('#ffffff')]), b = bounds(x); x.m = mT(q.p[i] - b.x - b.w / 2, q.p[i + 1] - b.y - b.h / 2); G.push(x); } I.push(mk('group', { items: G, name: q.n }, [])); } I.forEach(g => addItem(g, false)); select(I.map(g => g.id)); commit(); toast('Die Nummern sind jetzt Teil der Zeichnung'); }
});

/* ---------- Notizen ---------- */
/* doc.notes: [{ x, y, t, c }] */
const ntTreff = e => (doc.notes || []).findLastIndex(q => { const s = toS(q.x, q.y); return Math.abs(s.x - e.sx) < 13 && Math.abs(s.y - e.sy) < 13; });
async function ntForm(i, neu) { const q = doc.notes?.[i]; if (!q) return; const v = await form('Notiz', [['t', 'Text', 'area', q.t], ['c', 'Farbe', 'color', q.c], ...(neu ? [] : [['w', 'Notiz löschen', 'check', false]])], 'Übernehmen'), z = doc.notes?.[i]; if (!z) return; if (!v) { if (neu) { revert(); refresh(); } return; } if (v.w || !v.t.trim()) { doc.notes.splice(i, 1); if (!doc.notes.length) delete doc.notes; } else { z.t = v.t.trim(); z.c = v.c; ui.ntC = v.c; } commit(); }
T.notiz = { n: 'Notiz', key: '', opts: 'form', tip: 'Klicken heftet eine Notiz an. Klick auf eine Notiz öffnet sie, Ziehen verschiebt sie. Notizen werden gespeichert, aber nicht gedruckt.',
  bar: () => doc.notes?.length ? `<button data-bm="ntWeg">Alle Notizen löschen</button><button data-bm="ntTxt">Notizen als Text sichern</button>` : '',
  down(e) { ui.awAus = false; const i = ntTreff(e); if (i >= 0) { D = { i, sx: e.sx, sy: e.sy }; return; } (doc.notes ||= []).push({ x: +e.p.x.toFixed(2), y: +e.p.y.toFixed(2), t: '', c: ui.ntC || '#ffd23f' }); D = { i: doc.notes.length - 1, neu: 1 }; redraw(); },
  drag(e) { const q = doc.notes?.[D.i]; if (!q || !D.neu && !D.mv && Math.hypot(e.sx - D.sx, e.sy - D.sy) < 4) return; D.mv = 1; q.x = +e.p.x.toFixed(2); q.y = +e.p.y.toFixed(2); redraw(); }, up() { const d = D; D = null; if (d.mv && !d.neu) return commit(); void ntForm(d.i, d.neu).catch(fail); }, move(e) { ntHot(ntTreff(e)); }, leave() { ntHot(-1); } };
let ntI = -1; const ntHot = i => { if (i !== ntI) { ntI = i; redraw(); } };
Object.assign(BMCMD, { ntWeg: () => { delete doc.notes; commit(); toast('Notizen gelöscht, Strg Z holt sie zurück'); }, ntTxt: () => saveBlob(fname(doc.name) + '-' + spT('Notizen') + '.txt', new Blob(['\ufeff' + doc.notes.map((q, i) => `${i + 1}. ${q.t}`).join('\r\n\r\n')], { type: 'text/plain' })) });
/* Über der Zeichnung, in gleicher Größe bei jedem Zoom, auch bei gedrehter Ansicht aufrecht */
function awOv() {
  if (ui.awAus || ANM.play || !doc.cnt && !doc.notes) return ''; const [c, s, m] = vrCS(), up = p => vrOn() ? `matrix(${n3(c * m)} ${n3(-s)} ${n3(s * m)} ${n3(c)} ${n3(p.x)} ${n3(p.y)})` : `translate(${n3(p.x)} ${n3(p.y)})`; let h = '';
  (doc.cnt || []).forEach((q, g) => { const an = ui.tool !== 'zahl' || g === zgI(); for (let i = 0; i < q.p.length; i += 2) h += `<g transform="${up(toS(q.p[i], q.p[i + 1]))}" class="zg${an ? '' : ' aus'}"><circle r="9" fill="${esc(q.c)}"/><text y="3.5">${i / 2 + 1}</text></g>`; });
  (doc.notes || []).forEach((q, i) => { let t = ''; if (i === ntI && ui.tool === 'notiz' && q.t) { const L = []; for (const z of q.t.split('\n')) { let r = ''; for (const w of z.split(' ')) { if (r && (r + ' ' + w).length > 34) { L.push(r); r = w; } else r = r ? r + ' ' + w : w; } L.push(r.slice(0, 60)); } if (L.length > 12) L.splice(11, L.length, '…'); const w = Math.max(...L.map(z => z.length)) * 7 + 18; t = `<rect x="16" y="-11" width="${w}" height="${L.length * 16 + 10}" rx="4" class="ntb"/>${L.map((z, k) => `<text x="25" y="${5 + k * 16}" class="ntt">${esc(z)}</text>`).join('')}`; } h += `<g transform="${up(toS(q.x, q.y))}" class="nt"><path d="M-10 -10H10V4L4 10H-10Z" fill="${esc(q.c)}"/><path d="M-6 -5H6M-6 -1H6M-6 3H1M4 10V4H10"/>${t}</g>`; }); return h;
}
$('#opts').addEventListener('change', e => { const k = e.target.dataset.o; if (k === 'vrA') vrDreh(ui.opt.vrA); if (k === 'zgA') redraw(); });
const AFLY = { ansicht: { n: 'Ansicht und Notizen', L: ['drehan', 'zahl', 'notiz'], at: 'drehan' } };
Object.assign(MKICON, { drehan: 'M4 7H14V17H4ZM8 3A9 9 0 0 1 17 11M17 11L14.500 8.500M17 11L19 8', zahl: 'M6 3A3.500 3.500 0 1 0 6.100 3M14 10A3.500 3.500 0 1 0 14.100 10M5 5.500L6.300 4.800V8.500M12.800 12.500C13.200 11.300 15.300 11.700 14.900 13L12.900 15.300H15.200', notiz: 'M3 3H17V12L12 17H3ZM17 12H12V17M6 7H14M6 10H11' });
