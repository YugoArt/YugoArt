'use strict';
/* Deckkraft der Fläche, Mischen nach Helligkeit, Ebenenkompositionen */

/* ---------- Deckkraft der Fläche ---------- */
/* fo = Deckung des Inhalts. Schatten, Schein und Kante behalten ihre volle Stärke und entstehen aus der ganzen Form */
function flHtml(h, it, rf, ms, C, W) {
  const fo = clamp(it.fo, 0, 1), n = NEUT[it.bm], weich = q => `<g opacity="${n3(fo)}">${q}</g>`; if (C.nofx) { if (rf.length || ms) C.nofx.fx = (C.nofx.fx || 0) + 1; return weich(h); }
  let b = visBounds({ ...it, fx: (it.fx || []).filter(f => !rf.includes(f)), fo: undefined }); if (W && b) b = uni(b, warpBox(b, W)); if (!b) return weich(h);
  for (const f of rf) if (!STYLEFX.has(f.t)) [h, b] = rasterFx(h, f, b); if (ms) h = maskWrap(h, ms, b, it.id);
  /* Acht Mischmodi verblassen zum neutralen Ton hin statt durchsichtig zu werden */
  let mitte; if (n !== undefined && !C.sh && it.bm !== 'hard-mix') { const B = grow(b, 2), i = nid(); mitte = `<defs><filter id="${i}" filterUnits="userSpaceOnUse" x="${n3(B.x)}" y="${n3(B.y)}" width="${n3(B.w)}" height="${n3(B.h)}" color-interpolation-filters="sRGB"><feComponentTransfer>${['R', 'G', 'B'].map(c => `<feFunc${c} type="linear" slope="${n3(fo)}" intercept="${n3(n / 255 * (1 - fo))}"/>`).join('')}</feComponentTransfer></filter></defs><g filter="url(#${i})">${h}</g>`; } else mitte = rgbaR(grow(b, 1), weich(h));
  let dn = '', up = ''; for (const f of rf) if (STYLEFX.has(f.t) && !f.off) { const aus = f.t === 'shadow' || f.t === 'glow', q = rasterFx(h, f, b)[0].replace('<feMergeNode in="SourceGraphic"/>', '').replace('<feMerge>', aus ? '<feComposite in2="SourceAlpha" operator="out"/><feMerge>' : '<feMerge>'); if (aus) dn = q + dn; else up += q; } return dn + mitte + up;
}

/* ---------- Mischen nach Helligkeit ---------- */
/* bs = eigene Helligkeit, bu = Helligkeit darunter: [dunkel weg bis, weicher Übergang, hell weg ab, weicher Übergang], je 0 bis 255 */
const biTab = ([d, ds, l, ls]) => Array.from({ length: 256 }, (_, i) => +Math.min(i >= d + ds ? 1 : i < d ? 0 : (i - d + 1) / (ds + 1), i <= l - ls ? 1 : i > l ? 0 : (l - i + 1) / (ls + 1)).toFixed(3)).join(' ');
const biLeer = a => !a || a[0] <= 0 && a[1] <= 0 && a[2] >= 255 && a[3] <= 0, BILUM = '.3 .59 .11 0 0 ';
function biHtml(h, it, C, W) {
  const o = !biLeer(it.bs), u = !biLeer(it.bu) && C.below; if (!o && !u) return h; let b = visBounds(it); if (W && b) b = uni(b, warpBox(b, W)); if (!b) return h; b = grow(b, 2);
  const q = `x="${n3(b.x)}" y="${n3(b.y)}" width="${n3(b.w)}" height="${n3(b.h)}"`, flt = (i, s) => `<filter id="${i}" filterUnits="userSpaceOnUse" ${q} color-interpolation-filters="sRGB">${s}</filter>`;
  if (o) { const i = nid(); h = `<defs>${flt(i, `<feColorMatrix in="SourceGraphic" values="0 0 0 0 0 0 0 0 0 0 0 0 0 0 0 ${BILUM}"/><feComponentTransfer result="l"><feFuncA type="table" tableValues="${biTab(it.bs)}"/></feComponentTransfer><feComposite in="SourceGraphic" in2="l" operator="in"/>`)}</defs><g filter="url(#${i})">${h}</g>`; }
  if (u) { const i = nid(), m = nid(), t = ['R', 'G', 'B'].map(c => `<feFunc${c} type="table" tableValues="${biTab(it.bu)}"/>`).join(''); h = `<defs>${flt(i, `<feColorMatrix values="${BILUM.repeat(3)}0 0 0 1 0"/><feComponentTransfer>${t}</feComponentTransfer>`)}<mask id="${m}" maskUnits="userSpaceOnUse" ${q} style="mask-type:luminance"><g filter="url(#${i})"><rect ${q} fill="#fff"/>${belowOf(C.below).replace(/ data-id="[^"]*"/g, '')}</g></mask></defs><g mask="url(#${m})">${h}</g>`; }
  return rgbaR(b, h);
}
function biPanel(it) {
  const an = it.bs || it.bu, R = (k, l) => `<b class="bih">${l}</b>` + ['Dunkles weg bis', 'weich', 'Helles weg ab', 'weich'].map((n, i) => fRng(n, `${k}.${i}`, (it[k] || [0, 0, 255, 0])[i], 0, 255)).join('');
  return `<label class="ck"><input type="checkbox" data-act="bi" id="i_bi"${an ? ' checked' : ''}><span>Nach Helligkeit mischen</span></label>${an ? `<div class="ed">${R('bs', 'Dieses Objekt')}${R('bu', 'Was darunter liegt')}</div>` : ''}`;
}
const biSchalt = an => S().forEach(i => { if (i.adjl) return; if (an) { i.bs ||= [0, 0, 255, 0]; i.bu ||= [0, 0, 255, 0]; } else { delete i.bs; delete i.bu; } });

/* ---------- Ebenenkompositionen ---------- */
/* doc.comps: { id, n, w: was gemerkt wird, l: Ebenen, i: Objekte }. Nichts wird kopiert, nur Zustände der vorhandenen Objekte */
const KPL = ['op', 'bm', 'fo', 'bs', 'bu', 'fx'];
function kpNimm(w) {
  const l = {}, i = {}; for (const q of doc.layers) l[q.id] = q.vis ? 1 : 0;
  for (const q of doc.layers) for (const { it } of walk(q.items)) { const o = {}; if (w.s) o.h = it.hide ? 1 : 0; if (w.l) o.a = clone(Object.fromEntries(KPL.filter(k => it[k] !== undefined).map(k => [k, it[k]]))); if (w.p && q.items.includes(it)) { const b = bounds(it); if (b) o.p = [+b.x.toFixed(3), +b.y.toFixed(3)]; } i[it.id] = o; } return { l, i };
}
function kpSetz(c) {
  if (c.w.s) for (const q of doc.layers) if (c.l[q.id] !== undefined) q.vis = !!c.l[q.id];
  for (const q of doc.layers) for (const { it } of walk(q.items)) { const o = c.i[it.id]; if (!o) continue; if (c.w.s) { if (o.h) it.hide = true; else delete it.hide; } if (c.w.l && o.a) for (const k of KPL) if (o.a[k] !== undefined) it[k] = clone(o.a[k]); else if (k === 'op') it.op = 1; else if (k === 'fx') it.fx = []; else delete it[k]; if (c.w.p && o.p && q.items.includes(it)) { const b = bounds(it), dx = b && o.p[0] - b.x, dy = b && o.p[1] - b.y; if (b && Math.hypot(dx, dy) > .005) xf(it, mT(dx, dy)); } }
}
const kpWas = w => [['s', 'Sichtbarkeit'], ['p', 'Position'], ['l', 'Aussehen']].filter(q => w[q[0]]).map(q => spT(q[1])).join(', ');
function kpPanel() {
  const L = doc.comps || [], js = L.some(c => c.id === ui.kp) ? ui.kp : '';
  return `<div class="list">${L.map((c, i) => `<div class="row kp${c.id === js ? ' on' : ''}"><button data-a="kpgo:${c.id}" title="Diesen Stand zeigen" aria-label="Diesen Stand zeigen">▶</button><input data-act="kpn" data-i="${i}" id="kp${i}" value="${esc(c.n)}" aria-label="Name der Komposition"><button data-a="kpneu:${c.id}" title="Mit dem heutigen Stand überschreiben" aria-label="Mit dem heutigen Stand überschreiben">↻</button><button data-a="kpx:${c.id}" title="Komposition löschen" aria-label="Komposition löschen">×</button></div><p class="note kpw" data-roh>${kpWas(c.w)}</p>`).join('') || '<p class="note">Eine Komposition merkt sich, was sichtbar ist, wo es steht und wie es aussieht. So lassen sich mehrere Entwürfe in einer Datei halten und vergleichen.</p>'}</div><div class="bt">${btn('Neue Komposition …', 'kpadd')}${L.length > 1 ? btn('◀', 'kpv:-1', 'Vorige Komposition') + btn('▶', 'kpv:1', 'Nächste Komposition') : ''}${L.length ? btn('Alle exportieren …', 'kpex') : ''}</div>`;
}
const kpGeh = id => { const c = doc.comps?.find(q => q.id === id); if (!c) return 1; kpSetz(c); ui.kp = id; ui.sel = ui.sel.filter(i => find(i) && !find(i).it.hide); };
async function kpNeu() { const L = doc.comps || [], v = await form('Neue Komposition', [['n', 'Name', 'text', spT('Entwurf') + ' ' + (L.length + 1)], ['s', 'Sichtbarkeit merken', 'check', true], ['p', 'Position merken', 'check', true], ['l', 'Aussehen merken (Deckkraft, Mischen, Effekte)', 'check', true]], 'Anlegen'); if (!v) return; if (!v.s && !v.p && !v.l) return toast('Bitte mindestens eines auswählen'); const w = { s: +!!v.s, p: +!!v.p, l: +!!v.l }, id = uid(); (doc.comps ||= []).push({ id, n: v.n.trim() || spT('Entwurf'), w, ...kpNimm(w) }); ui.kp = id; ui.tabB = 'comp'; commit(); }
async function kpExport() {
  const v = await form('Kompositionen exportieren', [['f', 'Format', { png: 'PNG', jpg: 'JPEG', webp: 'WebP', svg: 'SVG', pdf: 'PDF' }, 'png'], ['d', 'Auflösung (dpi)', 'number', 150]], 'Exportieren'); if (!v) return; const s0 = last, Z = [], L = clone(doc.comps), used = new Set();
  const ok = await ladeTu('Kompositionen werden geschrieben', async () => { try { for (const [i, c] of L.entries()) { await lade('Kompositionen werden geschrieben', i / L.length, c.n); kpSetz(c); last = ser(); let n = fname(c.n), k = 2; const n0 = n; while (used.has(n.toLowerCase())) n = n0 + '-' + k++; used.add(n.toLowerCase()); const r = await makeExport({ ...exS, fmt: v.f, what: 'page', page: page(), sel: [], dpi: clamp(v.d || 150, 18, 1200), q: 90, transparent: false, bg: '#ffffff', anim: '', pcs: 'rgb', tcs: 'rgb', pw: '', pwo: '' }); Z.push({ name: n + '.' + v.f, data: new Uint8Array(await r.blob.arrayBuffer()) }); } return true; } finally { restoreDoc(s0); } });
  if (!ok) return; if (Z.length === 1) return saveBlob(Z[0].name, new Blob([Z[0].data])); saveBlob(fname(doc.name) + '-' + spT('Kompositionen') + '.zip', zip(Z));
}
const KPACT = {
  kpgo: id => kpGeh(id), kpadd: () => { void kpNeu().catch(fail); return 1; }, kpex: () => { void kpExport().catch(fail); return 1; }, kpx: id => { doc.comps = doc.comps.filter(c => c.id !== id); if (!doc.comps.length) delete doc.comps; },
  kpneu: id => { const c = doc.comps.find(q => q.id === id); Object.assign(c, kpNimm(c.w)); ui.kp = id; toast('Komposition aktualisiert'); }, kpv: d => { const L = doc.comps || [], i = L.findIndex(c => c.id === ui.kp); return kpGeh(L[(i < 0 ? (d > 0 ? 0 : L.length - 1) : i + +d + L.length) % L.length].id); }
};
