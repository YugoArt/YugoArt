/* Bereiche „Farben“ und „Ansicht“ unten in der Werkzeugleiste wie in Fireworks, dazu die Pipette.
   Die Pipette nimmt die Farbe auf, die an der Stelle zu sehen ist, und gibt sie dem aktiven Feld (Kontur oder Füllung) und der Auswahl.
   Ein Klick auf ein Farbfeld öffnet die Farbtafel; solange sie offen ist, holt ein Klick in die Zeichnung die Farbe von dort. */
const PIPN = { stroke: 'Konturfarbe', fill: 'Füllfarbe' }, PIPI = {
  std: 'M3 3H12V12H3ZM12 8H17V17H8V12', none: '', swap: 'M6 13V6H14M11.500 3L14.500 6L11.500 9M3.500 10.500L6 13.500L8.500 10.500',
  v1: 'M3 4H17V16H3ZM3 7H17M6 10H14V13.500H6Z', v2: 'M2.500 3.500H17.500V16.500H2.500ZM2.500 6.500H17.500', v3: 'M2.500 3.500H17.500V16.500H2.500Z'
};
Object.assign(ui.opt, { pipW: 'col' });
function pipHtml() {
  const t = k => `<button data-t="${k}" title="${T[k].n} (${T[k].key})" aria-label="${T[k].n}">${icoSvg(k)}</button>`, ic = (k, n) => `<button data-pip="${k}" title="${n}" aria-label="${n}"><svg viewBox="0 0 20 20">${k === 'none' ? '<path d="M3 3H17V17H3Z" fill="#fff"/><path d="M4 16L16 4" stroke="#e23b2e" stroke-width="2.4"/>' : `<path d="${PIPI[k]}"/>`}</svg></button>`;
  const w = (k, i) => `<div class="p2"><button data-pip="act:${k}" title="${PIPN[k]} wählen" aria-label="${PIPN[k]} wählen">${icoSvg(i)}</button><button data-pip="pop:${k}" class="pipw" title="${PIPN[k]}: Klick öffnet die Farbtafel" aria-label="${PIPN[k]}" aria-haspopup="dialog"><i></i></button></div>`;
  return `<div class="pipb"><section><b>Farben</b><div class="p2">${t('dropper')}${flyBtns('fuell')}</div>${w('stroke', 'pencil')}${w('fill', 'bucket')}<div class="p3">${ic('std', 'Standardfarben')}${ic('none', 'Keine Farbe')}${ic('swap', 'Farben tauschen')}</div></section><section><b>Ansicht</b><div class="p3">${ic('v1', 'Normale Ansicht')}${ic('v2', 'Vollbild mit Menüs')}${ic('v3', 'Vollbild, nur Zeichenfläche')}</div><div class="p2">${t('hand')}${t('zoom')}</div></section></div>`;
}
/* ---------- Farbe an einer Stelle ---------- */
const pipHex = s => { const m = /^rgba?\(([\d.]+),\s*([\d.]+),\s*([\d.]+)(?:,\s*([\d.]+))?\)$/.exec(s); return m && (m[4] === undefined || +m[4] === 1) ? rgb2hex([+m[1], +m[2], +m[3]]).toLowerCase() : null; };
/* Liefert null (nichts da), { c } oder { p, it }: dann muss die Stelle gezeichnet werden (Foto, Verlauf, Durchsichtiges, Effekte) */
function pipAt(cx, cy) {
  const L = [...gLay.children], pe = L.map(g => g.style.pointerEvents), key = vp.classList.contains('key'); L.forEach(g => g.style.pointerEvents = ''); if (key) vp.classList.remove('key');
  try {
    for (const [dx, dy] of [[0, 0], [3, 0], [-3, 0], [0, 3], [0, -3]]) for (const n of document.elementsFromPoint(cx + dx, cy + dy)) {
      if (!gLay.contains(n) && !gMast.contains(n)) continue; const r = stage.getBoundingClientRect(), id = n.closest('[data-id]')?.dataset.id, far = { p: toW(...vrEin(cx + dx - r.left, cy + dy - r.top)), it: id && find(id)?.it }, s = getComputedStyle(n); if (+s.opacity === 0) continue;
      if (!n.isPointInFill || last.includes('"adjl":')) return far; for (let e = n; e && e !== vp; e = e.parentNode) { const q = e === n ? s : getComputedStyle(e); if (+q.opacity < 1 || q.mixBlendMode !== 'normal' || q.filter !== 'none' || q.mask && !/^none/.test(q.mask) || e.hasAttribute('mask')) return far; }
      const m = n.getScreenCTM()?.inverse(); if (!m) return far; const q = art.createSVGPoint(); q.x = cx + dx; q.y = cy + dy; const l = q.matrixTransform(m), st = s.stroke !== 'none' && +s.strokeOpacity > 0 && n.isPointInStroke(l), c = pipHex(st ? s.stroke : s.fill); return c && +(st ? s.strokeOpacity : s.fillOpacity) === 1 ? { c } : far;
    }
  } finally { L.forEach((g, i) => g.style.pointerEvents = pe[i]); if (key) vp.classList.add('key'); }
  return null;
}
async function pipDraw({ p, it }) {
  await exportFonts(); const s = 3 / view.z, S1 = await bkShot({ x: p.x - s / 2, y: p.y - s / 2, w: s, h: s }, 9 / s), o = ((S1.H >> 1) * S1.W + (S1.W >> 1)) * 4, d = [S1.d[o], S1.d[o + 1], S1.d[o + 2]];
  /* Bis auf Rundung eine eigene Farbe des Objekts: diese nehmen, damit feste Druckwerte erhalten bleiben */
  for (const m of it ? JSON.stringify(it).matchAll(/"(?:color|c)":"(#[0-9a-f]{6})"/gi) : []) if (hex2rgb(m[1]).every((v, i) => Math.abs(v - d[i]) <= 2)) return m[1]; return rgb2hex(d).toLowerCase();
}
const pipCol = async (x, y) => { const q = pipAt(x, y); return q ? q.c || await pipDraw(q) : null; };
/* ---------- Farbprobe neben dem Zeiger ---------- */
const pipL = document.createElement('div'); pipL.id = 'pipl'; pipL.hidden = true; pipL.dataset.roh = ''; pipL.innerHTML = '<i></i><span></span>'; document.body.append(pipL);
let pipN = 0, pipT = 0; const pipOff = () => { pipN++; clearTimeout(pipT); pipL.hidden = true; };
function pipHover(x, y, touch) {
  const n = ++pipN; clearTimeout(pipT); const show = c => { pipL.hidden = !c; if (!c) return; pipL.firstChild.style.background = c; pipL.lastChild.textContent = c; pipL.style.left = clamp(x + 16, 4, innerWidth - 100) + 'px'; pipL.style.top = clamp(y + (touch ? -70 : 18), 4, innerHeight - 40) + 'px'; }, q = pipAt(x, y);
  if (!q || q.c) return show(q?.c); pipL.hidden = true; pipT = setTimeout(() => pipDraw(q).then(c => { if (n === pipN) show(c); }, () => { }), 90);
}
/* ---------- Farbe setzen ---------- */
const pipOwn = () => targets().filter(t => t.attrs && !(t.type === 'image' && !t.attrs.length)), pipA = k => { const a = (pipOwn()[0]?.attrs || cur).find(q => q.k === k && q.on); return a || null; };
const pipC = a => a.t === 'mesh' ? a.n[0].c : a.stops ? a.stops[0].c : a.color || '#888888', pipBm = k => k === 'stroke' && !!T[ui.tool].bm;
function pipPut(k, c) {
  ui.target = k; if (pipBm(k)) { if (!c) return toast('Das Malwerkzeug braucht eine Farbe'); return setColor(c); }
  if (!S().length || pipOwn().length) return setColor(c, false, true);
  /* Nur ein Foto oder Symbol gewählt: die Farbe gilt für das nächste Objekt */
  cur = cur.filter(a => a.k !== k || c); if (c) { const a = cur.find(q => q.k === k && q.on); if (a && !a.stops && a.t !== 'mesh' && a.t !== 'fluid' && a.t !== 'bild') a.color = c; else if (a) cur[cur.indexOf(a)] = k === 'fill' ? solid(c) : stroke(c, a.width || 1); else k === 'fill' ? cur.unshift(solid(c)) : cur.push(stroke(c, 1)); } refresh();
}
function pipEach(fn) { const L = pipOwn().filter(t => t.kind !== 'dim'); if (!tedId) textColor(null); if (L.length) { for (const t of L) fn(t.attrs, t); cur = clone(L[0].attrs); } else fn(cur); commit(); }
const pipStd = () => pipEach((A, t) => A.splice(0, A.length, ...t?.type === 'text' ? [solid('#1c1c1e')] : [solid('#2f7de1'), stroke('#1c1c1e', 1)]));
const pipSwap = () => pipEach(A => {
  const f = A.find(a => a.k === 'fill' && a.on), s = A.find(a => a.k === 'stroke' && a.on), cf = f && pipC(f), cs = s && pipC(s);
  if (f) cs ? A[A.indexOf(f)] = solid(cs) : A.splice(A.indexOf(f), 1); else if (cs) A.unshift(solid(cs));
  if (s) { if (!cf) A.splice(A.indexOf(s), 1); else if (s.stops || s.t === 'mesh') A[A.indexOf(s)] = stroke(cf, s.width || 1); else s.color = cf; } else if (cf) A.push(stroke(cf, 1));
});
/* ---------- Pipette ---------- */
let pipBusy = false;
async function pipTake(x, y, k, all) {
  if (pipBusy) return; pipBusy = true; const t = TAB, s0 = last; try {
    if (all) { const r = stage.getBoundingClientRect(), q = vrEin(x - r.left, y - r.top), h = hitTest({ sx: q[0], sy: q[1], p: toW(...q) }, true), src = h?.attrs; if (!src?.length) return toast('Hier ist keine Farbe'); cur = clone(src); for (const o of pipOwn()) if (o.id !== h.id) o.attrs = clone(src); commit(); return toast('Füllung und Kontur übernommen'); }
    const c = await pipCol(x, y); if (TAB !== t || last !== s0) return; if (!c) return toast('Hier ist keine Farbe'); pipPut(k, c); if (!pipBm(k)) ui.opt.bmCol = c;
  } finally { pipBusy = false; }
}
Object.assign(T.dropper, {
  opts: 'dropper', tip: 'Klick auf die Zeichnung nimmt die Farbe von dort für das aktive Feld (Kontur oder Füllung) und gibt sie der Auswahl. Umschalt übernimmt Füllung und Kontur zusammen.',
  down(e) { D = { pip: 1 }; this.at(e); }, drag(e) { this.at(e); }, move(e) { this.at(e); }, at(e) { const r = stage.getBoundingClientRect(); pipHover(...vrAus(e.sx, e.sy, r.left, r.top), touches.size > 0); },
  up(e) { D = null; const r = stage.getBoundingClientRect(); pipOff(); void pipTake(...vrAus(e.sx, e.sy, r.left, r.top), ui.target, e.sh !== (ui.opt.pipW === 'all')).catch(fail); }, leave: pipOff
});
stage.addEventListener('pointerleave', pipOff); stage.addEventListener('wheel', pipOff, { passive: true });
/* ---------- Farbtafel ---------- */
const pipP = document.createElement('div'); pipP.id = 'pipp'; pipP.hidden = true; pipP.setAttribute('role', 'dialog'); document.body.append(pipP); let pipK = null;
function pipUsed() { const M = new Map(); for (const m of JSON.stringify(doc.layers.map(l => l.items)).matchAll(/"(?:color|c)":"(#[0-9a-f]{6})"/gi)) { const c = m[1].toLowerCase(); M.set(c, (M.get(c) || 0) + 1); } return [...M].sort((a, b) => b[1] - a[1]).slice(0, 32).map(q => q[0]); }
function pipOpen(k) {
  if (pipK === k) return pipShut(); closeMenus(); ui.target = k; pipK = k; panels(); const a = pipA(k), c = pipBm(k) ? ui.opt.bmCol : a ? pipC(a) : '', sw = (q, n) => `<button data-pc="${q}" style="background:${q}" title="${esc(n)}" aria-label="${esc(n)}"></button>`, U = pipUsed();
  pipP.setAttribute('aria-label', PIPN[k]); pipP.innerHTML = `<h3>${PIPN[k]}</h3><p>Klick in die Zeichnung nimmt die Farbe von dort.</p><div class="ph"><i class="${c ? '' : 'none'}" style="${c ? 'background:' + c : ''}"></i><input id="piph" value="${c}" placeholder="keine" maxlength="7" aria-label="Hexwert" spellcheck="false"><button data-pc="">Keine Farbe</button></div>${U.length ? `<h4>Farben in der Zeichnung</h4><div class="sw" data-roh>${U.map(q => sw(q, q)).join('')}</div>` : ''}<h4>Farbfelder</h4><div class="sw" data-roh>${doc.swatches.map(s => sw(s.c, s.name)).join('')}</div><button data-pm>Farbmischer öffnen</button>${k === 'fill' ? '<button data-po>Fülloptionen …</button>' : ''}`;
  pipP.hidden = false; const b = $(`#tools [data-pip="pop:${k}"]`).getBoundingClientRect(); pipP.style.left = clamp(b.right + 10, 4, Math.max(4, innerWidth - pipP.offsetWidth - 4)) + 'px'; pipP.style.top = clamp(b.top - pipP.offsetHeight / 2, 4, Math.max(4, innerHeight - pipP.offsetHeight - 4)) + 'px'; stage.style.cursor = 'crosshair'; pipSync();
}
function pipShut() { if (!pipK) return; pipK = null; pipP.hidden = true; pipOff(); stage.style.cursor = ''; pipSync(); }
pipP.addEventListener('click', e => { const b = e.target.closest('button'); if (!b) return; const k = pipK; if (b.dataset.po !== undefined) { pipShut(); return foOeffne(); } if (b.dataset.pm !== undefined) { pipShut(); ui.target = k; ui.tabA = 'color'; $('#app').classList.add('dk'); return panels(); } pipShut(); pipPut(k, b.dataset.pc || null); });
pipP.addEventListener('change', e => { if (e.target.id !== 'piph' || !pipK) return; const m = /^#?([0-9a-f]{3}|[0-9a-f]{6})$/i.exec(e.target.value.trim()), k = pipK; if (!m) return toast('Bitte einen Hexwert wie #2f7de1 eingeben'); const h = m[1].toLowerCase(); pipShut(); pipPut(k, '#' + (h.length === 3 ? [...h].map(q => q + q).join('') : h)); });
addEventListener('pointerdown', e => {
  if (!pipK || pipP.contains(e.target) || e.target.closest?.('[data-pip^="pop:"]')) return; if (!stage.contains(e.target) || e.button) return pipShut();
  e.preventDefault(); e.stopPropagation(); const k = pipK, up = q => { removeEventListener('pointerup', up, true); removeEventListener('pointercancel', no, true); pipShut(); void pipTake(q.clientX, q.clientY, k).catch(fail); }, no = () => { removeEventListener('pointerup', up, true); removeEventListener('pointercancel', no, true); pipShut(); };
  addEventListener('pointerup', up, true); addEventListener('pointercancel', no, true);
}, true);
addEventListener('pointermove', e => { if (!pipK) return; if (stage.contains(e.target)) { e.stopPropagation(); stage.style.cursor = 'crosshair'; pipHover(e.clientX, e.clientY, e.pointerType === 'touch'); } else pipOff(); }, true);
addEventListener('keydown', e => { if (!pipK) return; if (e.key === 'Escape') { e.preventDefault(); e.stopPropagation(); pipShut(); } else if (!pipP.contains(e.target) && !['Tab', 'Enter', ' ', 'Shift'].includes(e.key)) pipShut(); }, true); addEventListener('resize', pipShut);
/* ---------- Ansicht ---------- */
async function pipView(n) { if (n === 1) { vbSetSolo(false); if (vbEl()) await vbToggle(); } else if (n === 2) { vbSetSolo(false); if (!vbEl()) await vbToggle(); } else { if (!vbEl() && vbCan()) await vbToggle(); vbSetSolo(true); } pipSync(); }
/* ---------- Anzeige ---------- */
function pipSync() {
  if (!$('.pipb')) return; for (const k of ['stroke', 'fill']) { const a = pipA(k), i = $(`#tools [data-pip="pop:${k}"] i`), st = pipBm(k) ? 'background:' + ui.opt.bmCol : a ? chip(a) : ''; i.className = st ? '' : 'none'; if (i.dataset.s !== st) { i.dataset.s = st; i.style.cssText = st; } const b = $(`#tools [data-pip="act:${k}"]`), on = ui.target === k; b.classList.toggle('on', on); b.setAttribute('aria-pressed', on); $(`#tools [data-pip="pop:${k}"]`).setAttribute('aria-expanded', pipK === k); }
  const v = typeof vbSolo === 'undefined' ? 1 : vbSolo() ? 3 : vbEl() ? 2 : 1; for (const n of [1, 2, 3]) { const b = $(`#tools [data-pip=v${n}]`); b.classList.toggle('on', v === n); b.setAttribute('aria-pressed', v === n); }
}
for (const n of ['fullscreenchange', 'webkitfullscreenchange']) document.addEventListener(n, () => pipSync());
$('#tools').addEventListener('click', e => {
  const b = e.target.closest('[data-pip]'); if (!b) return; e.stopPropagation(); const [a, k] = b.dataset.pip.split(':'); if (a === 'pop') return pipOpen(k); pipShut();
  if (a === 'act') { ui.target = k; return panels(); } if (a === 'std') return pipStd(); if (a === 'none') return pipPut(ui.target, null); if (a === 'swap') return pipSwap(); void pipView(+a[1]).catch(fail);
});
