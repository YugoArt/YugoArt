'use strict';
/* Nachbarbilder („Zwiebelhaut“): was kurz vorher und nachher zu sehen ist, scheint auf der Zeichenfläche durch.
   Dazu „Bild für Bild“: neue Objekte sind nur im jetzigen Bild zu sehen, wie im Trickfilm oder Daumenkino.
   Beides ist nur eine Hilfe beim Zeichnen und kommt in keinen Export */
const ZW = { on: false, v: 2, n: 1, w: 'bild', s: 1, a: 35, farb: true, vorn: false, fbf: false, h: 2, da: new Set(), key: '', memo: new Map() };
try { const q = JSON.parse(localStorage.getItem('freihand-zwiebel') || '{}'); for (const k of ['v', 'n', 'w', 's', 'a', 'farb', 'vorn', 'h']) if (typeof q[k] === typeof ZW[k]) ZW[k] = q[k]; } catch { }
const zwG = document.createElementNS('http://www.w3.org/2000/svg', 'g'); zwG.id = 'gZw'; zwG.style.pointerEvents = 'none'; vp.append(zwG);
const zwSichtbar = (it, t) => !(it.an && anOff(it, t));
/* Zeiten der Nachbarn: einzelne Bilder oder Schlüsselbilder */
function zwZeiten() {
  const t = anT(), f = doc.anim.f, d = doc.anim.d, R = []; if (ZW.w === 'key') { const K = new Set(); for (const it of anTop()) if (it.an) { it.an.k.forEach(k => K.add(k.t)); (it.an.sub || []).forEach(q => q.k.forEach(k => K.add(k.t))); if (it.an.i !== undefined) K.add(it.an.i); } const L = [...K].sort((a, b) => a - b), vor = L.filter(k => k < t - .4 / f).slice(-ZW.v).reverse(), nach = L.filter(k => k > t + .4 / f).slice(0, ZW.n); vor.forEach((q, i) => R.push([q, -1, i])); nach.forEach((q, i) => R.push([q, 1, i])); return R; }
  const st = (ZW.fbf ? ZW.h : Math.max(1, ZW.s)) / f; for (let i = 1; i <= ZW.v; i++) if (t - i * st > -1e-6) R.push([anSnap(t - i * st), -1, i - 1]); for (let i = 1; i <= ZW.n; i++) if (t + i * st < d + 1e-6) R.push([anSnap(t + i * st), 1, i - 1]); return R;
}
function zwMal() {
  const an = ZW.on && ANM.open && !ANM.play && doc?.anim; if (!an) { if (ZW.key) { ZW.key = ''; zwG.replaceChildren(); } return; } if (D && ZW.key) return;
  const key = last.length + '|' + anT() + '|' + [ZW.v, ZW.n, ZW.w, ZW.s, ZW.a, ZW.farb, ZW.fbf, ZW.h].join() + '|' + fontEpoch + '|' + TAB?.id; if (key === ZW.key && ZW.last === last) return; ZW.key = key; ZW.last = last; const t = anT(); let h = '';
  const js = (it, z) => zwSichtbar(it, z) ? JSON.stringify(anNorm(anPose(it, z))) : '', L = doc.layers.filter(l => l.vis).flatMap(l => l.items).filter(i => i.an && !i.hide), jetzt = new Map(L.map(i => [i.id, js(i, t)]));
  for (const [z, seite, i] of zwZeiten().reverse()) { let s = ''; const s0 = ANM.play; for (const it of L) { const q = js(it, z); if (!q || q === jetzt.get(it.id)) continue; try { const p = { ...anBake3(anPose(it, z), view.z), an: undefined }; s += renderItem(p, { noid: 1 }); } catch (e) { console.warn(e); } } void s0; if (s) h += `<g opacity="${n3(ZW.a / 100 * .72 ** i)}"${ZW.farb ? ` filter="url(#zw${seite < 0 ? 'v' : 'n'})"` : ''}>${s}</g>`; }
  const F = (id, r, g, b) => `<filter id="${id}" color-interpolation-filters="sRGB" x="-10%" y="-10%" width="120%" height="120%"><feColorMatrix values=".12 .24 .04 0 ${r} .12 .24 .04 0 ${g} .12 .24 .04 0 ${b} 0 0 0 1 0"/></filter>`;
  zwG.innerHTML = h ? `<defs>${F('zwv', .52, .08, .05)}${F('zwn', .02, .4, .14)}</defs>` + foBlob(h) : '';
}
/* Die Nachbarbilder liegen über dem festen Hintergrund, aber unter dem ersten bewegten Objekt, auf Wunsch über allem */
function zwOrt() { if (!zwG.firstChild) return; const e = !ZW.vorn && doc.layers.filter(l => l.vis).flatMap(l => l.items).find(i => i.an), n = e && nodes.get(e.id)?.el; n?.parentNode ? n.before(zwG) : vp.append(zwG); }
{ const d0 = draw; draw = () => { zwG.remove(); d0(); zwMal(); zwOrt(); }; }
const zwMerk = () => { try { localStorage.setItem('freihand-zwiebel', JSON.stringify(Object.fromEntries(['v', 'n', 'w', 's', 'a', 'farb', 'vorn', 'h'].map(k => [k, ZW[k]])))); } catch { } };
function zwTog(on = !ZW.on) { ZW.on = on; if (on && !ANM.open) anToggle(true); anUi(); redraw(); }
async function zwAsk() {
  const v = await form('Nachbarbilder', [['v', 'Bilder davor', 'range', ZW.v, 0, 6, 1], ['n', 'Bilder danach', 'range', ZW.n, 0, 6, 1], ['w', 'Gezeigt werden', { bild: 'einzelne Bilder', key: 'Schlüsselbilder' }, ZW.w], ['s', 'Abstand in Bildern', 'range', ZW.s, 1, 25, 1], ['a', 'Deckkraft %', 'range', ZW.a, 5, 90, 5], ['f', 'Einfärben: davor rot, danach grün', 'check', ZW.farb], ['o', 'Über der Zeichnung zeigen', 'check', ZW.vorn], ['h', 'Bild für Bild: jedes Bild bleibt so viele Filmbilder stehen', 'range', ZW.h, 1, 12, 1]]);
  if (!v) return; Object.assign(ZW, { v: v.v, n: v.n, w: v.w, s: v.s, a: v.a, farb: v.f, vorn: v.o, h: v.h }); zwMerk(); zwTog(true);
}

/* ---------- Bild für Bild ---------- */
function zwFbf(on = !ZW.fbf) { ZW.fbf = on; if (on) { if (!ANM.open) anToggle(true); ZW.on = true; zwNeu(); toast('Was du jetzt zeichnest, ist nur in diesem Bild zu sehen. Mit „Nächstes Bild“ geht es weiter, die Nachbarbilder scheinen durch.'); } anUi(); redraw(); }
const zwNeu = () => { ZW.da = new Set(doc ? anTop().map(i => i.id) : []); };
/* Anfang des jetzigen Bildes, wenn jedes h Filmbilder lang steht */
const zwA = t => Math.floor(Math.round(t * doc.anim.f) / ZW.h + 1e-6) * ZW.h / doc.anim.f;
{ const c0 = anCommit; anCommit = () => {
  if (ZW.fbf && ANM.open && doc.anim && !ANM.play) { const a = zwA(anT()), o = +(a + (ZW.h - 1) / doc.anim.f).toFixed(5); for (const it of anTop()) if (!it.an && !ZW.da.has(it.id)) { it.an = { k: [{ t: +a.toFixed(5), s: anState(it), e: 'halt' }], i: +a.toFixed(5), o }; if (doc.anim.d < o + 1 / doc.anim.f) doc.anim.d = +(o + 1 / doc.anim.f).toFixed(3); ANM.base.set(it.id, { js: anJs(it), s: anState(it) }); } } c0(); zwNeu(); };
  const r0 = anRebase; anRebase = () => { r0(); zwNeu(); }; }
function zwSchritt(r) { if (!doc.anim) return; const t = zwA(anT()) + r * ZW.h / doc.anim.f; if (t < -1e-6) return; if (t > doc.anim.d - .5 / doc.anim.f) { doc.anim.d = +(t + ZW.h / doc.anim.f).toFixed(3); anSeek(t); return commit(); } anSeek(t); }
/* Inhalt des vorigen Bildes in dieses übernehmen */
function zwKopie() {
  const t = zwA(anT()), v = t - ZW.h / doc.anim.f; if (v < -1e-6) return toast('Davor gibt es kein Bild'); const o = +(t + (ZW.h - 1) / doc.anim.f).toFixed(5), ids = []; for (const l of doc.layers) { const Q = l.items.filter(i => i.an && i.an.i !== undefined && i.an.o !== undefined && i.an.o - i.an.i <= (ZW.h + .5) / doc.anim.f && zwSichtbar(i, v)); for (const q of Q) { const n = dup({ ...q, an: undefined }); delete n.an; anRestore(n, anPose(q, v)); n.an = { k: [{ t: +t.toFixed(5), s: anState(n), e: 'halt' }], i: +t.toFixed(5), o }; l.items.push(n); ids.push(n.id); } }
  if (!ids.length) return toast('Im vorigen Bild liegt nichts, das nur dort zu sehen ist'); ui.sel = ids; anRebase(); commit();
}
Object.assign(ANIC, { zwie: 'M4 6H13V15H4ZM6.500 6V3.500H15.500V12.500H13M9 3.500V1.500H18V10H15.500', fbf: 'M3 3H17V17H3ZM6.500 3V17M13.500 3V17M3 6.500H6.500M3 10H6.500M3 13.500H6.500M13.500 6.500H17M13.500 10H17M13.500 13.500H17', bvor: 'M12 5L7 10L12 15M16 4V16', bnach: 'M8 5L13 10L8 15M4 4V16', bkop: 'M3 3H12V12H3ZM12 7.500H17V17H7.500V12' });
Object.assign(ANCMD, { zwie: () => zwTog(), zwein: () => void zwAsk(), fbf: () => zwFbf(), bvor: () => zwSchritt(-1), bnach: () => zwSchritt(1), bkop: () => zwKopie() });
const zwKnopf = () => anB('zwie', 'Nachbarbilder durchscheinen lassen', ZW.on) + (ZW.on ? '<button data-an="zwein" title="Nachbarbilder einstellen …">…</button>' : '') + anB('fbf', 'Bild für Bild zeichnen', ZW.fbf) + (ZW.fbf ? anB('bvor', 'Voriges Bild') + anB('bnach', 'Nächstes Bild') + anB('bkop', 'Voriges Bild hierher kopieren') : '');
